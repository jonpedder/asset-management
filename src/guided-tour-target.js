export const GUIDED_TOUR_TARGET_WAIT_MS = 10000;
const TARGET_POLL_MS = 125;

function isAvailableTarget(node) {
  if (node?.nodeType !== 1 || node.isConnected === false || node.hidden) return false;
  if (node.getAttribute?.('aria-hidden') === 'true') return false;
  return !node.closest?.('[hidden]');
}

async function resolveTarget(target, documentRef) {
  const value=typeof target === 'function' ? await target() : target;
  const candidates=Array.isArray(value) ? value : [value];
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (Array.isArray(candidate) || typeof candidate === 'function') {
      const nested=await resolveTarget(candidate,documentRef);
      if (nested) return nested;
    } else if (typeof candidate === 'string') {
      const node=documentRef?.querySelector(candidate);
      if (isAvailableTarget(node)) return node;
    } else if (isAvailableTarget(candidate)) return candidate;
  }
  return null;
}

export async function waitForTarget(target, {timeoutMs=GUIDED_TOUR_TARGET_WAIT_MS, pollMs=TARGET_POLL_MS, documentRef=globalThis.document}={}) {
  const boundedTimeout=Math.max(0,Math.min(12000,timeoutMs));
  const deadline=Date.now()+boundedTimeout;
  do {
    const node=await resolveTarget(target,documentRef);
    if (node) return node;
    if (Date.now() >= deadline) break;
    await new Promise(resolve => setTimeout(resolve,pollMs));
  } while (true);
  return null;
}
