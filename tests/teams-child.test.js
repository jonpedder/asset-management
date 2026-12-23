import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const basePath = new URL("../index.html", import.meta.url).pathname;
const origin = "https://example.test";
const portal = "https://publicsafety.maps.arcgis.com/sharing/rest";
const parent = { messages: [], postMessage(...args) { this.messages.push(args); } };
globalThis.location = new URL(`${origin}${basePath}?arcgis-auth-origin=${encodeURIComponent(origin)}&arcgis-auth-portal=${encodeURIComponent(portal)}&teams-app-load=1797872014182`);
globalThis.window = { parent };
globalThis.document = { addEventListener() {} };
const { appPageUrl, assertHostedConfig, createHostedOAuthResponse, isHostedPage, notifyHostSignOut, requestHostCredential } = await import("../src/teams-child.js");
const appSource = await readFile(new URL("../src/app.js", import.meta.url), "utf8");

function createMessageWindow(onPostMessage) {
  const listeners = new Set();
  const parentWindow = {
    postMessage: (message, targetOrigin) => onPostMessage(message, targetOrigin, parentWindow, listeners)
  };
  return {
    parent: parentWindow,
    addEventListener: (type, listener) => { if (type === "message") listeners.add(listener); },
    removeEventListener: (type, listener) => { if (type === "message") listeners.delete(listener); },
    listeners
  };
}

test("hosted navigation retains authentication parameters and existing query and hash", () => {
  assert.equal(isHostedPage(), true);
  const url = new URL(appPageUrl("./settings.html?tour=1#demo-video-guide"));
  assert.equal(url.searchParams.get("tour"), "1");
  assert.equal(url.searchParams.get("arcgis-auth-origin"), origin);
  assert.equal(url.searchParams.get("arcgis-auth-portal"), portal);
  assert.equal(url.searchParams.get("teams-app-load"), "1797872014182");
  assert.equal(url.hash, "#demo-video-guide");
  assert.equal(new URL(appPageUrl("https://other.test/")).search, "");
  assert.equal(notifyHostSignOut(), true);
  assert.deepEqual(parent.messages[0], [{ type: "asset-management:sign-out" }, origin]);
  assert.doesNotThrow(() => assertHostedConfig({ portalUrl: portal.replace("/sharing/rest", ""), oauth: { enabled: true, clientId: "2eURPxapfMdaZiS7" } }));
  assert.throws(() => assertHostedConfig({ portalUrl: portal.replace("/sharing/rest", ""), oauth: { enabled: true, clientId: "other-client" } }), /do not match/);
});

test("standalone navigation does not add host parameters or notify a parent", () => {
  globalThis.window.parent = globalThis.window;
  assert.equal(isHostedPage(), false);
  assert.equal(new URL(appPageUrl("./settings.html?tour=1")).searchParams.has("arcgis-auth-origin"), false);
  assert.equal(notifyHostSignOut(), false);
});

test("hosted pages request credentials only from their same-origin parent", async () => {
  const credential = { server: `${portal.replace("/sharing/rest", "")}/sharing/rest`, ssl: true, expires: Date.now() + 60000, token: "host-token" };
  let request;
  const targetWindow = createMessageWindow((message, targetOrigin, parentWindow, listeners) => {
    request = [message, targetOrigin];
    queueMicrotask(() => {
      for (const listener of listeners) {
        listener({ origin: "https://other.test", source: parentWindow, data: { type: "arcgis:auth:credential", credential } });
        listener({ origin, source: {}, data: { type: "arcgis:auth:credential", credential } });
        listener({ origin, source: parentWindow, data: { type: "arcgis:auth:credential", credential } });
      }
    });
  });

  assert.deepEqual(await requestHostCredential({ targetWindow, origin, timeoutMs: 100 }), credential);
  assert.deepEqual(request, [{ type: "arcgis:auth:requestCredential" }, origin]);
  assert.equal(targetWindow.listeners.size, 0);
});

test("hosted credential requests reject host errors and time out", async () => {
  const rejectingWindow = createMessageWindow((_, __, parentWindow, listeners) => {
    queueMicrotask(() => {
      for (const listener of listeners) {
        listener({ origin, source: parentWindow, data: { type: "arcgis:auth:error", error: { message: "Sign in again." } } });
      }
    });
  });
  await assert.rejects(requestHostCredential({ targetWindow: rejectingWindow, origin, timeoutMs: 100 }), /Sign in again/);

  const silentWindow = createMessageWindow(() => {});
  await assert.rejects(requestHostCredential({ targetWindow: silentWindow, origin, timeoutMs: 5 }), /Timed out/);
});

test("host credentials are registered against configured portal rather than SDK server metadata", () => {
  const expires = Date.now() + 60000;
  assert.deepEqual(createHostedOAuthResponse({
    token: "host-token",
    expires,
    server: `${origin}/sharing`,
    ssl: true
  }, { portalUrl: portal.replace("/sharing/rest", "/"), clientId: "test-client" }), {
    type: "ARCGIS_OAUTH_CREDENTIAL",
    version: 1,
    portalUrl: portal.replace("/sharing/rest", ""),
    clientId: "test-client",
    accessToken: "host-token",
    expiresAt: expires
  });
  assert.throws(() => createHostedOAuthResponse({
    token: "host-token",
    expires: Date.now() + 1000
  }, { portalUrl: origin, clientId: "test-client" }), /missing or expired/);
});

test("hosted app registers the parent credential instead of starting another OAuth flow", () => {
  assert.match(appSource, /async function registerHostedCredential\(\)[\s\S]*?await registerTeamsCredential\(/);
  assert.match(appSource, /if \(isHostedPage\(\) && !state\.signedIn\) \{\s*await registerHostedCredential\(\);\s*\}/);
});
