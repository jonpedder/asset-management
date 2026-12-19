const keyPrefix = "asset-management-teams-storage-test-";
const confirmationPrefix = "TEAMS_STORAGE_TEST_OK:";
const maxAgeMs = 5 * 60 * 1000;

export function describeTeamsStorageFailure(error) {
  const reason = typeof error === "string" ? error : error?.message;
  switch (reason) {
    case "FailedToOpenWindow":
      return "Teams could not open the diagnostic popup.";
    case "CancelledByUser":
      return "The diagnostic popup closed without returning a result.";
    case "TEAMS_STORAGE_TEST_FAILED":
      return "The diagnostic popup reported it could not read or confirm the test record.";
    case "TEAMS_STORAGE_TEST_RECORD_FAILED":
      return "The diagnostic popup could not read or validate the test record.";
    case "TEAMS_STORAGE_TEST_CONFIRMATION_FAILED":
      return "The diagnostic popup read the test record but could not confirm it with Teams.";
    case "Teams storage test timed out.":
      return "The diagnostic timed out waiting for the popup.";
    case "Unexpected Teams storage test confirmation.":
      return "The diagnostic popup returned an unexpected confirmation.";
    default:
      return "The diagnostic failed for an unclassified reason.";
  }
}

export async function runTeamsStorageDiagnostic(teams, storage, crypto) {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const attemptId = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const key = `${keyPrefix}${attemptId}`;
  const popupUrl = new URL("../teams-storage-diagnostic.html", import.meta.url);
  popupUrl.searchParams.set("v", "20261219-2");
  popupUrl.hash = attemptId;
  let timer;

  try {
    storage.setItem(key, JSON.stringify({ attemptId, timestamp: Date.now() }));
    const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Teams storage test timed out.")), 120000);
    });
    const result = await Promise.race([
      teams.authentication.authenticate({
        url: popupUrl.href,
        width: 600,
        height: 535
      }),
      timeout
    ]);
    if (result !== `${confirmationPrefix}${attemptId}`) {
      throw new Error("Unexpected Teams storage test confirmation.");
    }
  } finally {
    clearTimeout(timer);
    storage.removeItem(key);
  }
}

export async function completeTeamsStorageDiagnostic(teams, storage, hash, onRecordVerified) {
  const attemptId = hash.startsWith("#") ? hash.slice(1) : "";
  if (!/^[0-9a-f]{32}$/.test(attemptId)) {
    throw new Error("Invalid Teams storage test attempt.");
  }
  const key = `${keyPrefix}${attemptId}`;
  const record = JSON.parse(storage.getItem(key));
  const age = Date.now() - record?.timestamp;
  if (record?.attemptId !== attemptId || !Number.isFinite(age) || age < 0 || age > maxAgeMs) {
    throw new Error("Teams storage test record unavailable or expired.");
  }

  storage.removeItem(key);
  onRecordVerified?.();
  await teams.authentication.notifySuccess(`${confirmationPrefix}${attemptId}`);
}
