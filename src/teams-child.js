import { teamsOAuth } from "./teams-oauth.js?v=20261219-6";

const portal = `${teamsOAuth.portalUrl}/sharing/rest`;
const base = new URL("../", import.meta.url);
const paths = ["index.html", "settings.html"].map((name) => new URL(name, base).pathname);
const credentialRequestType = "arcgis:auth:requestCredential";
const credentialType = "arcgis:auth:credential";
const credentialErrorType = "arcgis:auth:error";

export function isHostedPage() {
  const params = new URLSearchParams(location.search);
  return window.parent !== window &&
    params.get("arcgis-auth-origin") === location.origin &&
    params.get("arcgis-auth-portal") === portal;
}

export function assertHostedConfig(config) {
  if (isHostedPage() && (config.portalUrl.replace(/\/+$/, "") !== teamsOAuth.portalUrl ||
      !config.oauth?.enabled || config.oauth.clientId !== teamsOAuth.clientId)) {
    throw new Error("The browser's portal or OAuth settings do not match the Teams registration.");
  }
}

export function notifyHostSignOut() {
  if (!isHostedPage()) return false;
  window.parent.postMessage({ type: "asset-management:sign-out" }, location.origin);
  return true;
}

export function createHostedOAuthResponse(credential, { portalUrl, clientId }) {
  const expectedPortal = portalUrl.replace(/\/+$/, "");
  if (
    typeof credential?.token !== "string" ||
    !credential.token ||
    !Number.isFinite(credential.expires) ||
    credential.expires <= Date.now() + 30000
  ) {
    throw new Error("The Teams host returned a missing or expired ArcGIS credential.");
  }
  return {
    type: "ARCGIS_OAUTH_CREDENTIAL",
    version: 1,
    portalUrl: expectedPortal,
    clientId,
    accessToken: credential.token,
    expiresAt: credential.expires
  };
}

export function requestHostCredential({ targetWindow = window, origin = location.origin, timeoutMs = 10000 } = {}) {
  if (!targetWindow.parent || targetWindow.parent === targetWindow) {
    return Promise.reject(new Error("The Teams host is unavailable."));
  }

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      targetWindow.removeEventListener("message", handleMessage);
    };
    const finish = (callback, value) => {
      cleanup();
      callback(value);
    };
    const handleMessage = (event) => {
      if (event.origin !== origin || event.source !== targetWindow.parent) return;
      if (event.data?.type === credentialType) {
        finish(resolve, event.data.credential);
      } else if (event.data?.type === credentialErrorType) {
        finish(reject, new Error(event.data.error?.message || "The Teams host could not provide an ArcGIS credential."));
      }
    };
    const timer = setTimeout(
      () => finish(reject, new Error("Timed out waiting for the Teams host ArcGIS credential.")),
      timeoutMs
    );

    targetWindow.addEventListener("message", handleMessage);
    try {
      targetWindow.parent.postMessage({ type: credentialRequestType }, origin);
    } catch (error) {
      finish(reject, error);
    }
  });
}

export function appPageUrl(target) {
  const url = new URL(target, location.href);
  if (isHostedPage() && url.origin === location.origin && paths.includes(url.pathname)) {
    url.searchParams.set("arcgis-auth-origin", location.origin);
    url.searchParams.set("arcgis-auth-portal", portal);
    const loadId = new URLSearchParams(location.search).get("teams-app-load");
    if (/^\d{13}$/.test(loadId || "")) url.searchParams.set("teams-app-load", loadId);
  }
  return url.href;
}

if (isHostedPage()) {
  document.addEventListener("click", (event) => {
    const anchor = event.target.closest?.("a[href]");
    if (!anchor) return;
    anchor.href = appPageUrl(anchor.href);
  }, true);
}
