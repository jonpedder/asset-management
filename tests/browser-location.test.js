import test from 'node:test';
import assert from 'node:assert/strict';
import { BrowserLocationError, browserLocationSupport, requestBrowserPosition } from '../src/browser-location.js';

const environment = ({ secure = true, permission = 'prompt', error, position = { coords: { longitude: -118, latitude: 34 } } } = {}) => ({
  isSecureContext: secure,
  navigator: {
    permissions: { query: async ({ name }) => { assert.equal(name, 'geolocation'); return { state: permission }; } },
    geolocation: { getCurrentPosition: (resolve, reject) => error ? reject(error) : resolve(position) }
  }
});

test('detects unsupported and insecure browser location without attempting permission bypasses', () => {
  assert.deepEqual(browserLocationSupport({ isSecureContext: false, navigator: {} }), { available: false, reason: 'insecure' });
  assert.deepEqual(browserLocationSupport({ isSecureContext: true, navigator: {} }), { available: false, reason: 'unsupported' });
});

test('checks geolocation permission and returns actionable denied guidance', async () => {
  let requested = false;
  const env = environment({ permission: 'denied' });
  env.navigator.geolocation.getCurrentPosition = () => { requested = true; };
  await assert.rejects(requestBrowserPosition(env), error => {
    assert.ok(error instanceof BrowserLocationError);
    assert.equal(error.reason, 'denied');
    assert.match(error.message, /browser site settings/);
    assert.match(error.message, /address or ZIP/);
    return true;
  });
  assert.equal(requested, false);
});

test('distinguishes timeout, unavailable, and unknown geolocation failures', async () => {
  for (const [code, reason, phrase] of [[3, 'timeout', 'timed out'], [2, 'unavailable', 'unavailable'], [99, 'unknown', 'could not be determined']]) {
    await assert.rejects(requestBrowserPosition(environment({ error: { code } })), error => error.reason === reason && error.message.includes(phrase));
  }
});

test('continues when Permissions API geolocation queries are unavailable and allows retryable success', async () => {
  const expected = { coords: { longitude: -117, latitude: 35 } };
  const env = environment({ position: expected });
  env.navigator.permissions.query = async () => { throw new TypeError('unsupported permission name'); };
  assert.equal(await requestBrowserPosition(env), expected);
});
