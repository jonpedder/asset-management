export const teamsOAuth = Object.freeze({
  portalUrl: "https://publicsafety.maps.arcgis.com",
  clientId: "2eURPxapfMdaZiS7",
  redirectUri: "https://jonpedder.github.io/asset-management/teams-oauth-callback.html"
});

const attemptPrefix = "asset-management-teams-oauth-v1-";
const attemptLifetime = 5 * 60 * 1000;
const previousTeamsAuthKey = "asset-management-previous-teams-auth-v1";

export function createTeamsSessionRecovery({ storage, checkCredential, authenticate }) {
  let pending = false;
  const hasPrevious = () => storage.getItem(previousTeamsAuthKey) === "1";
  return {
    hasPrevious,
    remember: () => storage.setItem(previousTeamsAuthKey, "1"),
    clear: () => storage.removeItem(previousTeamsAuthKey),
    async retry() {
      if (pending) throw new Error("Teams session recovery is already in progress.");
      if (!hasPrevious()) throw new Error("No previous Teams session is available to retry.");
      pending = true;
      try {
        if (await checkCredential()) return "existing";
        if (!await authenticate()) throw new Error("Teams session recovery did not complete.");
        return "reauthenticated";
      } finally {
        pending = false;
      }
    }
  };
}

function randomBase64Url(crypto) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function validateAttempt(state, attempt) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(state || "")) throw new Error("Invalid OAuth state.");
  const age = Date.now() - attempt?.createdAt;
  if (
    attempt?.state !== state ||
    !/^[A-Za-z0-9_-]{43}$/.test(attempt?.challenge || "") ||
    !Number.isSafeInteger(attempt?.createdAt) || !Number.isFinite(age) || age < 0 || age > attemptLifetime
  ) throw new Error("OAuth attempt is missing or expired.");
}

function readAttempt(storage, state) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(state || "")) throw new Error("Invalid OAuth state.");
  const attempt = JSON.parse(storage.getItem(`${attemptPrefix}${state}`));
  validateAttempt(state, attempt);
  return attempt;
}

export function prepareTeamsOAuthPopup(storage, hash) {
  const match = /^#([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})\.([0-9]{1,16})$/.exec(hash);
  if (!match) throw new Error("Invalid Teams OAuth popup handoff.");
  const [, state, challenge, createdAt] = match;
  const attempt = { state, challenge, createdAt: Number(createdAt) };
  validateAttempt(state, attempt);
  storage.setItem(`${attemptPrefix}${state}`, JSON.stringify(attempt));
  return state;
}

export function getTeamsAuthorizeUrl(storage, state) {
  const attempt = readAttempt(storage, state);
  const url = new URL(`${teamsOAuth.portalUrl}/sharing/rest/oauth2/authorize`);
  const params = {
    client_id: teamsOAuth.clientId,
    response_type: "code",
    redirect_uri: teamsOAuth.redirectUri,
    code_challenge: attempt.challenge,
    code_challenge_method: "S256",
    state
  };
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.href;
}

export function consumeTeamsOAuthResult(storage, query) {
  const params = new URLSearchParams(query);
  const states = params.getAll("state");
  if (states.length !== 1) throw new Error("Invalid OAuth state.");
  const state = states[0];
  if (!/^[A-Za-z0-9_-]{43}$/.test(state)) throw new Error("Invalid OAuth state.");
  try {
    readAttempt(storage, state);
    const codes = params.getAll("code");
    if (params.has("error") || codes.length !== 1 || !codes[0] || codes[0].length > 4096) {
      throw new Error("ArcGIS authorization was denied or returned an invalid response.");
    }
    return JSON.stringify({ type: "ARCGIS_OAUTH_CODE", version: 1, state, code: codes[0] });
  } finally {
    storage.removeItem(`${attemptPrefix}${state}`);
  }
}

export async function authenticateTeamsOAuth({ teams, storage, crypto, fetcher, origin, onDiagnostic }) {
  if (origin !== new URL(teamsOAuth.redirectUri).origin) throw new Error("Teams OAuth requires the configured application origin.");
  const verifier = randomBase64Url(crypto);
  const state = randomBase64Url(crypto);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const key = `${attemptPrefix}${state}`;
  const startUrl = new URL("../teams-oauth-start.html", import.meta.url);
  const createdAt = Date.now();
  startUrl.searchParams.set("v", "20261219-4");
  startUrl.hash = `${state}.${challenge}.${createdAt}`;
  const report = (name, value) => onDiagnostic?.(name, value);
  let timer;
  let attemptCreated = false;

  try {
    storage.setItem(key, JSON.stringify({ state, challenge, createdAt }));
    attemptCreated = true;
    if (onDiagnostic) {
      const record = storage.getItem(key);
      const fields = record === null ? [] : Object.keys(JSON.parse(record)).sort();
      report("attemptRecordFieldsExpected", fields.join(",") === "challenge,createdAt,state");
      report("attemptRecordExcludesVerifier", record !== null && !record.includes(verifier));
    }
    const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Teams OAuth timed out.")), attemptLifetime);
    });
    const result = await Promise.race([
      teams.authentication.authenticate({ url: startUrl.href, width: 600, height: 535 }),
      timeout
    ]);
    clearTimeout(timer);
    let response;
    try {
      response = JSON.parse(result);
    } catch {
      throw new Error("Invalid Teams OAuth response.");
    }
    if (onDiagnostic) {
      const fields = response && typeof response === "object" ? Object.keys(response).sort() : [];
      report("popupFieldsExpected", fields.join(",") === "code,state,type,version");
    }
    if (
      response?.type !== "ARCGIS_OAUTH_CODE" || response.version !== 1 ||
      response.state !== state || typeof response.code !== "string" ||
      !response.code || response.code.length > 4096
    ) throw new Error("Unexpected Teams OAuth response.");
    readAttempt(storage, state);

    const body = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: teamsOAuth.clientId,
      code: response.code,
      redirect_uri: teamsOAuth.redirectUri,
      code_verifier: verifier,
      f: "json"
    });
    const controller = new AbortController();
    const exchangeTimer = setTimeout(() => controller.abort(), 30000);
    let tokenResponse;
    try {
      const exchangeUrl = `${teamsOAuth.portalUrl}/sharing/rest/oauth2/token`;
      tokenResponse = await fetcher(exchangeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal
      });
      if (!tokenResponse.ok) throw new Error("ArcGIS token exchange failed.");
      const payload = await tokenResponse.json();
      if (onDiagnostic) {
        const record = storage.getItem(key);
        const secrets = [response.code, verifier, payload?.access_token, payload?.refresh_token]
          .filter((value) => typeof value === "string" && value.length > 0);
        report("exchangeUrlExcludesCredentials", secrets.every((value) => !exchangeUrl.includes(value) && !exchangeUrl.includes(encodeURIComponent(value))));
        const tokens = [payload?.access_token, payload?.refresh_token]
          .filter((value) => typeof value === "string" && value.length > 0);
        report("tokenResponseObserved", tokens.length > 0);
        if (tokens.length) {
          report("popupExcludesTokens", tokens.every((value) => !result.includes(value) && !result.includes(JSON.stringify(value).slice(1, -1))));
          report("attemptRecordExcludesTokens", record !== null && tokens.every((value) => !record.includes(value)));
        }
      }
      const lifetime = Number(payload?.expires_in);
      if (payload?.error || typeof payload?.access_token !== "string" || !payload.access_token || !Number.isFinite(lifetime) || lifetime <= 30) {
        throw new Error("ArcGIS token response is invalid or expired.");
      }
      const expiresAt = Date.now() + lifetime * 1000;
      if (!Number.isFinite(expiresAt)) throw new Error("ArcGIS token expiration is invalid.");
      return {
        type: "ARCGIS_OAUTH_CREDENTIAL",
        version: 1,
        portalUrl: teamsOAuth.portalUrl,
        clientId: teamsOAuth.clientId,
        accessToken: payload.access_token,
        expiresAt
      };
    } finally {
      clearTimeout(exchangeTimer);
    }
  } finally {
    clearTimeout(timer);
    storage.removeItem(key);
    if (onDiagnostic && attemptCreated) report("attemptRecordRemoved", storage.getItem(key) === null);
  }
}
