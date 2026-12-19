import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { completeTeamsStorageDiagnostic, describeTeamsStorageFailure, runTeamsStorageDiagnostic } from "../src/teams-storage-diagnostic.js";

function createStorage() {
  const records = new Map();
  return {
    records,
    setItem(key, value) { records.set(key, value); },
    getItem(key) { return records.get(key) ?? null; },
    removeItem(key) { records.delete(key); }
  };
}

test("Teams popup reads the temporary record and confirms the same attempt", async () => {
  const storage = createStorage();
  let observed = false;
  const teams = {
    authentication: {
      async authenticate({ url }) {
        const [record] = storage.records.values();
        const data = JSON.parse(record);
        assert.deepEqual(Object.keys(data).sort(), ["attemptId", "timestamp"]);
        assert.equal(new URL(url).hash, `#${data.attemptId}`);
        observed = true;
        let result;
        await completeTeamsStorageDiagnostic({
          authentication: { notifySuccess(value) { result = value; } }
        }, storage, new URL(url).hash);
        return result;
      }
    }
  };

  await runTeamsStorageDiagnostic(teams, storage, webcrypto);
  assert.equal(observed, true);
  assert.equal(storage.records.size, 0);
});

test("parent removes the record when the popup fails or returns a different confirmation", async () => {
  for (const authenticate of [
    async () => { throw new Error("cancelled"); },
    async () => "unexpected"
  ]) {
    const storage = createStorage();
    await assert.rejects(runTeamsStorageDiagnostic({ authentication: { authenticate } }, storage, webcrypto));
    assert.equal(storage.records.size, 0);
  }
});

test("popup rejects missing and expired records without confirming", async () => {
  const storage = createStorage();
  const attemptId = "a".repeat(32);
  const key = `asset-management-teams-storage-test-${attemptId}`;
  let confirmed = false;
  const teams = { authentication: { notifySuccess() { confirmed = true; } } };

  await assert.rejects(completeTeamsStorageDiagnostic(teams, storage, `#${attemptId}`));
  storage.setItem(key, JSON.stringify({ attemptId, timestamp: Date.now() - 300001 }));
  await assert.rejects(completeTeamsStorageDiagnostic(teams, storage, `#${attemptId}`));
  assert.equal(confirmed, false);
});

test("storage failure descriptions classify known errors without exposing unknown messages", () => {
  assert.match(describeTeamsStorageFailure(new Error("FailedToOpenWindow")), /could not open/);
  assert.match(describeTeamsStorageFailure(new Error("CancelledByUser")), /closed without returning/);
  assert.match(describeTeamsStorageFailure(new Error("TEAMS_STORAGE_TEST_FAILED")), /popup reported/);
  assert.match(describeTeamsStorageFailure(new Error("TEAMS_STORAGE_TEST_RECORD_FAILED")), /could not read or validate/);
  assert.match(describeTeamsStorageFailure(new Error("TEAMS_STORAGE_TEST_CONFIRMATION_FAILED")), /read the test record/);
  assert.match(describeTeamsStorageFailure(new Error("Teams storage test timed out.")), /timed out/);
  assert.match(describeTeamsStorageFailure(new Error("Unexpected Teams storage test confirmation.")), /unexpected confirmation/);
  assert.equal(describeTeamsStorageFailure(new Error("sensitive unexpected message")), "The diagnostic failed for an unclassified reason.");
});

test("popup reports record verification before attempting Teams confirmation", async () => {
  const storage = createStorage();
  const attemptId = "a".repeat(32);
  const key = `asset-management-teams-storage-test-${attemptId}`;
  let verified = false;
  const teams = { authentication: { notifySuccess() { throw new Error("confirmation failed"); } } };

  await assert.rejects(completeTeamsStorageDiagnostic(teams, storage, `#${attemptId}`, () => { verified = true; }));
  assert.equal(verified, false);

  storage.setItem(key, JSON.stringify({ attemptId, timestamp: Date.now() }));
  await assert.rejects(completeTeamsStorageDiagnostic(teams, storage, `#${attemptId}`, () => { verified = true; }), /confirmation failed/);
  assert.equal(verified, true);
  assert.equal(storage.records.size, 0);
});
