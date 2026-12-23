import test from "node:test";
import assert from "node:assert/strict";
import { createHostedAppUrl, createHostMessageHandler } from "../src/teams-host-bridge.js";

function setup({ renew } = {}) {
  const messages = [];
  const child = { location: { pathname: "/test/index.html" }, postMessage: (...args) => messages.push(args) };
  const frame = { contentWindow: child };
  let credential = { token: "test-token", server: "https://example.test/sharing/rest", ssl: true, expires: Date.now() + 60000, userId: "test-user" };
  let sessionId = 1;
  const signOuts = [];
  // Like the real host, signing out starts a new session.
  const signOut = (reason) => { signOuts.push(reason); sessionId++; };
  const handle = createHostMessageHandler({
    frame, origin: "https://example.test", allowedPaths: ["/test/index.html", "/test/settings.html"],
    getCredential: () => credential.expires > Date.now() + 30000 || !renew ? credential : renew(),
    getSessionId: () => sessionId,
    signOut
  });
  return {
    child, frame, messages, signOuts, handle, signOut,
    event: { origin: "https://example.test", source: child, data: { type: "arcgis:auth:requestCredential" } },
    expire: () => { credential = { ...credential, expires: Date.now() }; },
    newSession: () => { sessionId++; }
  };
}

test("host app URL includes auth context and a per-load cache key", () => {
  const first = createHostedAppUrl({
    base: "https://example.test/test/",
    origin: "https://example.test",
    portalUrl: "https://publicsafety.maps.arcgis.com",
    loadId: 123
  });
  const second = createHostedAppUrl({
    base: "https://example.test/test/",
    origin: "https://example.test",
    portalUrl: "https://publicsafety.maps.arcgis.com",
    loadId: 456
  });
  assert.equal(first.pathname, "/test/index.html");
  assert.equal(first.searchParams.get("arcgis-auth-origin"), "https://example.test");
  assert.equal(first.searchParams.get("arcgis-auth-portal"), "https://publicsafety.maps.arcgis.com/sharing/rest");
  assert.equal(first.searchParams.get("teams-app-load"), "123");
  assert.notEqual(first.href, second.href);
});

test("host only shares a credential with its approved frame and pages", async () => {
  const s = setup();
  await s.handle(s.event);
  assert.equal(s.messages.length, 1);
  assert.equal(s.messages[0][0].type, "arcgis:auth:credential");
  assert.equal(s.messages[0][0].credential.token, "test-token");
  assert.equal(s.messages[0][1], "https://example.test");
  s.messages.length = 0;
  await s.handle({ ...s.event, origin: "https://other.test" });
  await s.handle({ ...s.event, source: { location: s.child.location } });
  s.child.location.pathname = "/other/index.html";
  await s.handle(s.event);
  s.child.location.pathname = "/test/index.html";
  await s.handle({ ...s.event, data: null });
  assert.equal(s.messages.length, 0);
});

test("expired credentials close the host and sign-out is restricted to the approved frame", async () => {
  const s = setup();
  s.expire();
  await s.handle(s.event);
  assert.equal(s.messages[0][0].type, "arcgis:auth:error");
  assert.deepEqual(s.signOuts, ["expired"]);
  await s.handle({ ...s.event, origin: "https://other.test", data: { type: "asset-management:sign-out" } });
  await s.handle({ ...s.event, data: { type: "asset-management:sign-out" } });
  assert.deepEqual(s.signOuts, ["expired", undefined]);
});

test("an expired-credential request is answered with a renewed credential instead of signing out", async () => {
  const s = setup({ renew: async () => ({ token: "renewed-token", server: "https://example.test/sharing/rest", ssl: true, expires: Date.now() + 1800000, userId: "test-user" }) });
  s.expire();
  await s.handle(s.event);
  assert.equal(s.messages.length, 1);
  assert.equal(s.messages[0][0].type, "arcgis:auth:credential");
  assert.equal(s.messages[0][0].credential.token, "renewed-token");
  assert.deepEqual(s.signOuts, []);
});

test("a late renewal result after the session changed is ignored without signing out the new session", async () => {
  let s;
  s = setup({ renew: async () => {
    s.newSession();
    return null;
  } });
  s.expire();
  await s.handle(s.event);
  assert.equal(s.messages.length, 0);
  assert.deepEqual(s.signOuts, []);
});

test("the host signs out only once when ArcGIS refuses renewal", async () => {
  let s;
  s = setup({ renew: async () => {
    s.signOut("expired");
    return null;
  } });
  s.expire();
  await s.handle(s.event);
  assert.deepEqual(s.signOuts, ["expired"]);
  assert.equal(s.messages.length, 0);
});

test("the session is kept when renewal cannot reach ArcGIS", async () => {
  const s = setup({ renew: async () => { throw new Error("network"); } });
  s.expire();
  await s.handle(s.event);
  assert.equal(s.messages.length, 1);
  assert.equal(s.messages[0][0].type, "arcgis:auth:error");
  assert.equal(s.messages[0][0].error.name, "CredentialUnavailable");
  assert.deepEqual(s.signOuts, []);
});
