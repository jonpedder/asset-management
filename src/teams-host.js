import { initializeAuth, registerTeamsCredential, setTeamsMode, getAuthenticatedUser, checkExistingTeamsCredential } from "./auth.js?v=20261220-1";
import { authenticateTeamsOAuth, clearTeamsIdentity, clearTeamsRefreshSession, hasTeamsIdentity, hasTeamsRefreshSession, restoreTeamsIdentity, restoreTeamsOAuthSession, revokeTeamsOAuthSession, saveTeamsIdentity, storeTeamsRefreshSession, teamsOAuth } from "./teams-oauth.js?v=20261223-1";
import { loadConfig } from "./config.js?v=20261214-4";
import { createHostedAppUrl, createHostMessageHandler } from "./teams-host-bridge.js?v=20261223-2";

const gate = document.getElementById("authGate");
const frame = document.getElementById("appFrame");
const button = document.getElementById("signIn");
const error = document.getElementById("gateError");
const message = document.getElementById("gateMessage");
const signInMessage = message.textContent;
const base = new URL("../", import.meta.url);
const paths = ["index.html", "settings.html"].map((name) => new URL(name, base).pathname);
let identityManager;
let expiryTimer;
let sessionRecoveryEnabled = false;
let sessionGeneration = 0;
let renewal = null;
const renewalLead = 5 * 60 * 1000;
const renewalRetryDelay = 60 * 1000;

function setRestoring(restoring) {
  message.textContent = restoring ? "Restoring your ArcGIS session..." : signInMessage;
  button.hidden = restoring;
}

try {
  // Earlier versions kept the refresh token in sessionStorage; it now lives in localStorage.
  clearTeamsRefreshSession(window.sessionStorage);
} catch {
  // Storage may be unavailable.
}

try {
  if (hasTeamsIdentity(window.localStorage) || hasTeamsRefreshSession(window.localStorage)) setRestoring(true);
} catch {
  // Storage may be unavailable; fall back to the normal sign-in prompt.
}

function currentCredential() {
  return identityManager.findCredential(`${teamsOAuth.portalUrl}/sharing`);
}

function saveIdentity() {
  try {
    saveTeamsIdentity(window.localStorage, identityManager);
  } catch {
    error.textContent = "Signed in, but the session could not be saved. Switching Teams tabs may require signing in again.";
  }
}

async function renewCredential(generation) {
  const userId = currentCredential()?.userId;
  const renewed = await restoreTeamsOAuthSession({
    storage: window.localStorage,
    fetcher: window.fetch.bind(window)
  });
  if (!renewed || generation !== sessionGeneration) return null;
  if (userId) {
    // Swap the token in place; a failed profile check must not destroy the working session.
    identityManager.registerToken({
      server: `${teamsOAuth.portalUrl}/sharing/rest`,
      token: renewed.accessToken,
      expires: renewed.expiresAt,
      ssl: true
    });
  } else {
    await registerTeamsCredential(renewed);
  }
  const credential = currentCredential();
  if (!credential || credential.token !== renewed.accessToken) throw new Error("ArcGIS credential renewal failed.");
  if (!credential.userId) {
    const user = userId ? { username: userId } : await getAuthenticatedUser();
    if (generation !== sessionGeneration) return null;
    if (user?.username) credential.userId = user.username;
  }
  saveIdentity();
  return credential;
}

function canRenew() {
  try {
    return sessionRecoveryEnabled && hasTeamsRefreshSession(window.localStorage);
  } catch {
    return false;
  }
}

function hasUsableCredential(credential) {
  return Boolean(credential?.token) && Number.isFinite(credential.expires) && credential.expires > Date.now() + 30000;
}

// Shares one refresh request between the renewal timer, visibility checks and app credential requests.
function renewSession() {
  if (!renewal) {
    renewal = renewCredential(sessionGeneration).finally(() => { renewal = null; });
  }
  return renewal;
}

// Browsers can delay or freeze timers in background tabs, so an expired token is renewed before signing out.
async function recoverExpiredSession() {
  const generation = sessionGeneration;
  let credential;
  try {
    credential = await renewSession();
  } catch (failure) {
    // ArcGIS could not be reached; keep the refresh token and try again shortly.
    if (generation === sessionGeneration) {
      clearTimeout(expiryTimer);
      expiryTimer = setTimeout(() => scheduleSession(), renewalRetryDelay);
    }
    throw failure;
  }
  if (generation !== sessionGeneration) return null;
  if (credential) return scheduleSession() ? credential : null;
  signOut("expired");
  return null;
}

function getSessionCredential() {
  const credential = currentCredential();
  if (hasUsableCredential(credential)) return credential;
  return canRenew() ? recoverExpiredSession() : null;
}

function scheduleSession(retryDelay = 0) {
  clearTimeout(expiryTimer);
  const credential = currentCredential();
  const remaining = (credential?.expires ?? 0) - Date.now() - 30000;
  if (!credential || !(remaining > 0)) {
    if (canRenew()) {
      recoverExpiredSession().catch(() => {});
      return true;
    }
    signOut("expired");
    return false;
  }
  const renewIn = canRenew() ? Math.max(retryDelay, remaining + 30000 - renewalLead) : Infinity;
  if (renewIn >= remaining) {
    expiryTimer = setTimeout(() => scheduleSession(), Math.min(remaining, 2147483647));
    return true;
  }
  const generation = sessionGeneration;
  expiryTimer = setTimeout(async () => {
    let renewed;
    try {
      renewed = await renewSession();
    } catch {
      if (generation === sessionGeneration) scheduleSession(renewalRetryDelay);
      return;
    }
    if (generation === sessionGeneration) scheduleSession(renewed ? 0 : Infinity);
  }, Math.min(renewIn, 2147483647));
  return true;
}

function checkSessionOnReturn() {
  if (identityManager && !frame.hidden && frame.getAttribute("src")) scheduleSession();
}

async function signOut(reason) {
  sessionGeneration += 1;
  clearTimeout(expiryTimer);
  frame.hidden = true;
  frame.removeAttribute("src");
  identityManager.destroyCredentials();
  gate.hidden = false;
  button.disabled = reason !== "expired";
  error.textContent = reason === "expired" ? "Your session expired. Select Sign in to continue." : "";
  try {
    clearTeamsIdentity(window.localStorage);
  } catch {
    error.textContent = "Signed out of this tab, but the saved ArcGIS session could not be cleared from browser storage.";
  }
  if (reason === "expired" && sessionRecoveryEnabled) {
    button.disabled = false;
    return;
  }
  if (!sessionRecoveryEnabled) {
    try {
      clearTeamsRefreshSession(window.localStorage);
    } catch {
      error.textContent = "Signed out of this tab, but saved session data could not be cleared.";
    }
    button.disabled = false;
    return;
  }
  try {
    await revokeTeamsOAuthSession({ storage: window.localStorage, fetcher: window.fetch.bind(window) });
  } catch {
    error.textContent = "You are signed out of this tab, but ArcGIS token revocation could not be confirmed.";
  } finally {
    button.disabled = false;
  }
}

function openApp() {
  if (!scheduleSession()) return;
  const url = createHostedAppUrl({
    base,
    origin: location.origin,
    portalUrl: teamsOAuth.portalUrl,
    loadId: Date.now()
  });
  frame.src = url.href;
  gate.hidden = true;
  frame.hidden = false;
}

button.addEventListener("click", async () => {
  button.disabled = true;
  error.textContent = "";
  try {
    const result = await authenticateTeamsOAuth({
      teams: window.microsoftTeams, storage: window.localStorage, crypto: window.crypto,
      fetcher: window.fetch.bind(window), origin: window.location.origin
    });
    await registerTeamsCredential(result);
    if (sessionRecoveryEnabled) {
      try {
        if (!storeTeamsRefreshSession(window.localStorage, result)) {
          throw new Error("ArcGIS did not provide a usable refresh credential.");
        }
      } catch (failure) {
        identityManager.destroyCredentials();
        throw failure;
      }
    }
    const credential = identityManager.findCredential(`${teamsOAuth.portalUrl}/sharing`);
    if (!credential) throw new Error("ArcGIS credential registration failed.");
    const user = await getAuthenticatedUser();
    if (user?.username) credential.userId = user.username;
    saveIdentity();
    openApp(credential);
  } catch {
    error.textContent = "Sign-in failed or was cancelled. Please try again.";
  } finally {
    button.disabled = false;
  }
});

async function initialize() {
  if (!window.microsoftTeams?.app) throw new Error("Microsoft Teams could not be loaded.");
  await window.microsoftTeams.app.initialize();
  const config = await loadConfig("./config/app.json");
  if (config.portalUrl.replace(/\/+$/, "") !== teamsOAuth.portalUrl ||
      !config.oauth?.enabled || config.oauth.clientId !== teamsOAuth.clientId) {
    throw new Error("The configured portal or OAuth client does not match the Teams registration.");
  }
  sessionRecoveryEnabled = config.teamsSessionRecovery?.enabled === true;
  setTeamsMode(true);
  await initializeAuth(config);
  [identityManager] = await $arcgis.import(["@arcgis/core/identity/IdentityManager.js"]);
  window.addEventListener("message", createHostMessageHandler({
    frame, origin: location.origin, allowedPaths: paths,
    getCredential: getSessionCredential, getSessionId: () => sessionGeneration, signOut
  }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkSessionOnReturn();
  });
  let restored = false;
  try {
    const credential = await restoreTeamsIdentity({
      storage: window.localStorage,
      identityManager,
      verify: () => checkExistingTeamsCredential(window.fetch.bind(window))
    });
    if (credential) {
      const user = await getAuthenticatedUser();
      if (user?.username) credential.userId = user.username;
      openApp(credential);
      restored = true;
    }
  } catch {
    error.textContent = "The saved ArcGIS session could not be verified. Select Sign in or reload to retry.";
  }
  if (sessionRecoveryEnabled && !restored) {
    try {
      const credential = await restoreTeamsOAuthSession({
        storage: window.localStorage,
        fetcher: window.fetch.bind(window)
      });
      if (credential) {
        await registerTeamsCredential(credential);
        const user = await getAuthenticatedUser();
        const registered = identityManager.findCredential(`${teamsOAuth.portalUrl}/sharing`);
        if (registered && user?.username) registered.userId = user.username;
        if (registered) {
          saveIdentity();
          openApp(registered);
        }
      }
    } catch {
      error.textContent = "The saved ArcGIS session could not be restored. Select Sign in to authenticate again.";
    }
  }
  setRestoring(false);
  button.disabled = false;
}

initialize().catch((failure) => {
  setRestoring(false);
  console.error("Teams host initialization failed", failure);
  error.textContent = "Unable to initialize the Teams application. Check the portal configuration and reload.";
});
