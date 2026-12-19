import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import { authenticateTeamsOAuth, consumeTeamsOAuthResult, createTeamsSessionRecovery, getTeamsAuthorizeUrl, prepareTeamsOAuthPopup, teamsOAuth } from "../src/teams-oauth.js";
import { checkExistingTeamsCredential, initializeAuth, registerTeamsCredential, setTeamsMode } from "../src/auth.js";

function createStorage() {
  const records = new Map();
  return {
    records,
    setItem(key, value) { records.set(key, value); },
    getItem(key) { return records.get(key) ?? null; },
    removeItem(key) { records.delete(key); }
  };
}

function dependencies(storage, authenticate, fetcher = async () => { throw new Error("Unexpected exchange."); }) {
  return {
    teams: { authentication: { authenticate } },
    storage,
    crypto: webcrypto,
    fetcher,
    origin: new URL(teamsOAuth.redirectUri).origin
  };
}

function completePopup(url, code) {
  const popupStorage = createStorage();
  const state = prepareTeamsOAuthPopup(popupStorage, new URL(url).hash);
  return consumeTeamsOAuthResult(popupStorage, new URLSearchParams({ state, code }).toString());
}

test("PKCE code handoff keeps the verifier and tokens out of storage and returns only the access credential", async () => {
  const storage = createStorage();
  const popupStorage = createStorage();
  const fakeCode = "test-authorization-code";
  const fakeAccessToken = "test-access-token";
  const fakeRefreshToken = "test-refresh-token";
  let state;
  let challenge;
  let startUrl;
  const authenticate = async ({ url }) => {
    startUrl = url;
    state = prepareTeamsOAuthPopup(popupStorage, new URL(url).hash);
    const authorize = new URL(getTeamsAuthorizeUrl(popupStorage, state));
    challenge = authorize.searchParams.get("code_challenge");
    assert.equal(authorize.searchParams.get("client_id"), teamsOAuth.clientId);
    assert.equal(authorize.searchParams.get("redirect_uri"), teamsOAuth.redirectUri);
    const [record] = storage.records.values();
    assert.deepEqual(Object.keys(JSON.parse(record)).sort(), ["challenge", "createdAt", "state"]);
    assert.doesNotMatch(record, /test-access-token|test-refresh-token/);
    assert.deepEqual([...popupStorage.records.values()], [record]);
    const handoff = consumeTeamsOAuthResult(popupStorage, new URLSearchParams({ state, code: fakeCode }).toString());
    assert.deepEqual(JSON.parse(handoff), { type: "ARCGIS_OAUTH_CODE", version: 1, state, code: fakeCode });
    assert.equal(popupStorage.records.size, 0);
    assert.equal(storage.records.size, 1);
    return handoff;
  };
  const fetcher = async (url, options) => {
    assert.equal(url, `${teamsOAuth.portalUrl}/sharing/rest/oauth2/token`);
    assert.equal(options.body.get("code"), fakeCode);
    assert.equal(options.body.get("redirect_uri"), teamsOAuth.redirectUri);
    const verifier = options.body.get("code_verifier");
    assert.equal(startUrl.includes(verifier), false);
    const digest = await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    assert.equal(Buffer.from(digest).toString("base64url"), challenge);
    assert.equal([...storage.records.values()].some((record) => record.includes(verifier)), false);
    return { ok: true, json: async () => ({ access_token: fakeAccessToken, refresh_token: fakeRefreshToken, expires_in: 3600 }) };
  };

  const credential = await authenticateTeamsOAuth(dependencies(storage, authenticate, fetcher));
  assert.equal(credential.accessToken, fakeAccessToken);
  assert.equal(credential.clientId, teamsOAuth.clientId);
  assert.equal("refreshToken" in credential, false);
  assert.equal(storage.records.size, 0);
});

test("cancellation, malformed responses, and mismatched state never exchange a code and clean up", async () => {
  for (const authenticate of [
    async () => { throw new Error("cancelled"); },
    async () => "{",
    async () => JSON.stringify({ type: "ARCGIS_OAUTH_CODE", version: 1, state: "a".repeat(43), code: "fake" })
  ]) {
    const storage = createStorage();
    await assert.rejects(authenticateTeamsOAuth(dependencies(storage, authenticate)));
    assert.equal(storage.records.size, 0);
  }
});

test("the initiating tab rejects an expired or missing attempt after a valid popup response", async () => {
  for (const changeAttempt of [
    (storage, key, record) => storage.setItem(key, JSON.stringify({ ...record, createdAt: Date.now() - 300001 })),
    (storage, key) => storage.removeItem(key)
  ]) {
    const storage = createStorage();
    const authenticate = async ({ url }) => {
      const response = completePopup(url, "fake");
      const [key, value] = storage.records.entries().next().value;
      changeAttempt(storage, key, JSON.parse(value));
      return response;
    };
    await assert.rejects(authenticateTeamsOAuth(dependencies(storage, authenticate)), /missing or expired/);
    assert.equal(storage.records.size, 0);
  }
});

test("callback rejects missing, duplicate, or expired state and malformed authorization responses", () => {
  const storage = createStorage();
  const state = "a".repeat(43);
  const key = `asset-management-teams-oauth-v1-${state}`;
  const put = (createdAt) => storage.setItem(key, JSON.stringify({ state, challenge: "b".repeat(43), createdAt }));
  put(Date.now());
  assert.throws(() => consumeTeamsOAuthResult(storage, `state=${state}&state=${state}&code=fake`));
  assert.throws(() => consumeTeamsOAuthResult(storage, `state=${state}&code=fake&code=other`));
  assert.equal(storage.records.size, 0);
  put(Date.now());
  assert.throws(() => consumeTeamsOAuthResult(storage, `state=${state}&error=access_denied`));
  assert.equal(storage.records.size, 0);
  put(Date.now() - 300001);
  assert.throws(() => getTeamsAuthorizeUrl(storage, state));
  assert.throws(() => consumeTeamsOAuthResult(storage, `state=${state}&code=fake`));
  assert.equal(storage.records.size, 0);
  storage.removeItem(key);
  assert.throws(() => consumeTeamsOAuthResult(storage, `state=${state}&code=fake`));
});

test("a popup callback can be consumed only once", () => {
  const storage = createStorage();
  const state = "a".repeat(43);
  prepareTeamsOAuthPopup(storage, `#${state}.${"b".repeat(43)}.${Date.now()}`);
  const query = `state=${state}&code=fake`;
  assert.equal(JSON.parse(consumeTeamsOAuthResult(storage, query)).state, state);
  assert.throws(() => consumeTeamsOAuthResult(storage, query), /missing or expired/);
});

test("popup rejects malformed, expired, or future handoffs without storing them", () => {
  const storage = createStorage();
  const state = "a".repeat(43);
  const challenge = "b".repeat(43);
  for (const hash of [
    `#${state}`,
    `#${state}.${challenge}.bad`,
    `#${state}.${challenge}.${Date.now() - 300001}`,
    `#${state}.${challenge}.${Date.now() + 60000}`,
    `#${state}.${challenge}.${Date.now()}.extra`
  ]) {
    assert.throws(() => prepareTeamsOAuthPopup(storage, hash));
    assert.equal(storage.records.size, 0);
  }
});

test("popup pages clear URLs and use popup-local session storage", async () => {
  const start = await readFile(new URL("../teams-oauth-start.html", import.meta.url), "utf8");
  const callback = await readFile(new URL("../teams-oauth-callback.html", import.meta.url), "utf8");
  assert.ok(start.indexOf("history.replaceState") < start.indexOf("prepareTeamsOAuthPopup(window.sessionStorage"));
  assert.ok(callback.indexOf("history.replaceState") < callback.indexOf("consumeTeamsOAuthResult(window.sessionStorage"));
  assert.doesNotMatch(start + callback, /window\.localStorage/);
});

test("popup timeout removes the attempt without exchanging a code", async (t) => {
  t.mock.method(globalThis, "setTimeout", (callback, delay) => {
    assert.equal(delay, 300000);
    queueMicrotask(callback);
    return 0;
  });
  const storage = createStorage();
  const pending = authenticateTeamsOAuth(dependencies(storage, () => new Promise(() => {})));
  await assert.rejects(pending, /timed out/);
  assert.equal(storage.records.size, 0);
});

test("failed or invalid token exchanges remove the pending attempt", async () => {
  for (const fetcher of [
    async () => ({ ok: false }),
    async () => ({ ok: true, json: async () => ({ error: { code: 400 } }) }),
    async () => ({ ok: true, json: async () => ({ access_token: "test-access-token", expires_in: 30 }) }),
    async () => { throw new Error("Network failure."); }
  ]) {
    const storage = createStorage();
    const authenticate = async ({ url }) => completePopup(url, "fake");
    await assert.rejects(authenticateTeamsOAuth(dependencies(storage, authenticate, fetcher)));
    assert.equal(storage.records.size, 0);
  }
});

test("opt-in diagnostic reports only sanitized handoff and cleanup observations", async () => {
  const storage = createStorage();
  const observations = {};
  const authenticate = async ({ url }) => completePopup(url, "test-code");
  const fetcher = async () => ({
    ok: true,
    json: async () => ({ access_token: "test-access-token", refresh_token: "test-refresh-token", expires_in: 3600 })
  });
  const deps = dependencies(storage, authenticate, fetcher);
  deps.onDiagnostic = (name, value) => { observations[name] = value; };

  await authenticateTeamsOAuth(deps);
  assert.deepEqual(observations, {
    attemptRecordFieldsExpected: true,
    attemptRecordExcludesVerifier: true,
    popupFieldsExpected: true,
    exchangeUrlExcludesCredentials: true,
    tokenResponseObserved: true,
    popupExcludesTokens: true,
    attemptRecordExcludesTokens: true,
    attemptRecordRemoved: true
  });
  assert.equal(Object.values(observations).every((value) => typeof value === "boolean"), true);
  assert.doesNotMatch(JSON.stringify(observations), /test-code|test-access-token|test-refresh-token/);
});

test("diagnostic reports unexpected popup fields and cleanup on failure", async () => {
  const storage = createStorage();
  const observations = {};
  const deps = dependencies(storage, async () => JSON.stringify({ type: "wrong", accessToken: "test-access-token" }));
  deps.onDiagnostic = (name, value) => { observations[name] = value; };

  await assert.rejects(authenticateTeamsOAuth(deps));
  assert.equal(observations.popupFieldsExpected, false);
  assert.equal(observations.attemptRecordRemoved, true);
  assert.equal("attemptRecordExcludesTokens" in observations, false);
  assert.doesNotMatch(JSON.stringify(observations), /test-access-token/);
});

test("previous-session flag enables an explicit retry and is cleared on sign-out", async () => {
  const storage = createStorage();
  let authenticateCalls = 0;
  const options = {
    storage,
    checkCredential: async () => true,
    authenticate: async () => { authenticateCalls++; return true; }
  };
  const firstPage = createTeamsSessionRecovery(options);
  assert.equal(firstPage.hasPrevious(), false);
  await assert.rejects(firstPage.retry(), /No previous/);
  firstPage.remember();
  assert.deepEqual([...storage.records.values()], ["1"]);

  const reloadedPage = createTeamsSessionRecovery(options);
  assert.equal(reloadedPage.hasPrevious(), true);
  assert.equal(await reloadedPage.retry(), "existing");
  assert.equal(authenticateCalls, 0);
  reloadedPage.clear();
  assert.equal(reloadedPage.hasPrevious(), false);
  assert.equal(storage.records.size, 0);
});

test("recovery uses one explicit PKCE attempt at a time and permits retry after failure", async () => {
  const storage = createStorage();
  let calls = 0;
  let finish;
  const recovery = createTeamsSessionRecovery({
    storage,
    checkCredential: async () => false,
    authenticate: () => { calls++; return new Promise((resolve) => { finish = resolve; }); }
  });
  recovery.remember();
  const first = recovery.retry();
  await assert.rejects(recovery.retry(), /already in progress/);
  await Promise.resolve();
  assert.equal(calls, 1);
  finish(false);
  await assert.rejects(first, /did not complete/);
  assert.equal(recovery.hasPrevious(), true);
  const second = recovery.retry();
  await Promise.resolve();
  assert.equal(calls, 2);
  finish(true);
  assert.equal(await second, "reauthenticated");
});

test("recovery surfaces storage and credential-check errors without opening a popup", async () => {
  let calls = 0;
  const recovery = createTeamsSessionRecovery({
    storage: {
      getItem() { throw new Error("Storage blocked"); },
      setItem() { throw new Error("Storage blocked"); },
      removeItem() { throw new Error("Storage blocked"); }
    },
    checkCredential: async () => true,
    authenticate: async () => { calls++; return true; }
  });
  assert.throws(() => recovery.remember(), /Storage blocked/);
  assert.throws(() => recovery.clear(), /Storage blocked/);
  await assert.rejects(recovery.retry(), /Storage blocked/);

  const storage = createStorage();
  const unavailable = createTeamsSessionRecovery({
    storage,
    checkCredential: async () => { throw new Error("Verification unavailable"); },
    authenticate: async () => { calls++; return true; }
  });
  unavailable.remember();
  await assert.rejects(unavailable.retry(), /Verification unavailable/);
  assert.equal(calls, 0);
});

test("IdentityManager registers only the expected portal and client credential", async () => {
  const previousWindow = globalThis.window;
  const previousArcgis = globalThis.$arcgis;
  let registered;
  let rejectCredential = false;
  let sdkStatusCalls = 0;
  const fetcher = async (url, options) => {
    assert.equal(url, `${teamsOAuth.portalUrl}/sharing/rest/community/self`);
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer test-access-token");
    assert.equal(options.redirect, "error");
    return {
      ok: true,
      json: async () => rejectCredential ? { error: { code: 498 } } : { username: "test-user" }
    };
  };
  const manager = {
    registerOAuthInfos() {},
    async checkSignInStatus() {
      sdkStatusCalls++;
      if (!registered || rejectCredential) throw new Error("Not signed in.");
      return registered;
    },
    registerToken(value) {
      registered = { ...value, destroy() { registered = undefined; } };
    },
    findCredential() { return registered; }
  };
  class OAuthInfo {
    constructor(properties) { Object.assign(this, properties); }
  }
  globalThis.window = { self: {}, top: {} };
  globalThis.$arcgis = { import: async () => [OAuthInfo, manager] };
  try {
    setTeamsMode(true);
    await initializeAuth({ portalUrl: teamsOAuth.portalUrl, oauth: { enabled: true, clientId: "browser-client" } });
    assert.equal(sdkStatusCalls, 0);
    assert.equal(await checkExistingTeamsCredential(fetcher), false);
    const response = {
      type: "ARCGIS_OAUTH_CREDENTIAL",
      version: 1,
      portalUrl: teamsOAuth.portalUrl,
      clientId: teamsOAuth.clientId,
      accessToken: "test-access-token",
      expiresAt: Date.now() + 60000
    };
    await assert.rejects(registerTeamsCredential({ ...response, clientId: "wrong-client" }));
    await assert.rejects(registerTeamsCredential({ ...response, expiresAt: Date.now() }));
    assert.deepEqual(await registerTeamsCredential(response, fetcher), { registered: true, expiresAt: response.expiresAt });
    assert.equal(registered.server, `${teamsOAuth.portalUrl}/sharing/rest`);
    assert.equal(registered.token, response.accessToken);
    assert.equal(await checkExistingTeamsCredential(fetcher), true);
    await assert.rejects(checkExistingTeamsCredential(async () => { throw new Error("Network failure."); }), /Network failure/);
    await assert.rejects(checkExistingTeamsCredential(async () => ({ ok: true, json: async () => ({}) })), /response was invalid/);
    registered.expires = Date.now();
    assert.equal(await checkExistingTeamsCredential(fetcher), false);
    registered.expires = response.expiresAt;
    rejectCredential = true;
    assert.equal(await checkExistingTeamsCredential(fetcher), false);
    await assert.rejects(registerTeamsCredential(response, fetcher), /could not be verified/);
    assert.equal(registered, undefined);
  } finally {
    setTeamsMode(false);
    globalThis.window = previousWindow;
    globalThis.$arcgis = previousArcgis;
  }
});
