export const LOCATION_MESSAGES = Object.freeze({
  denied: 'Location access is blocked. Allow location for this site in your browser site settings, then retry, or enter an address or ZIP.',
  timeout: 'The location request timed out. Check your device location signal and retry, or enter an address or ZIP.',
  unavailable: 'Your current location is unavailable. Turn on device location services and retry, or enter an address or ZIP.',
  unsupported: 'My Location is not supported by this browser. Enter an address or ZIP instead.',
  insecure: 'My Location requires a secure HTTPS connection. Open this app over HTTPS, or enter an address or ZIP.',
  unknown: 'Your location could not be determined. Check browser location settings and retry, or enter an address or ZIP.'
});

export class BrowserLocationError extends Error {
  constructor(reason) {
    super(LOCATION_MESSAGES[reason] || LOCATION_MESSAGES.unknown);
    this.name = 'BrowserLocationError';
    this.reason = LOCATION_MESSAGES[reason] ? reason : 'unknown';
  }
}

export function browserLocationSupport(environment = globalThis) {
  if (environment.isSecureContext === false) return { available: false, reason: 'insecure' };
  if (!environment.navigator?.geolocation?.getCurrentPosition) return { available: false, reason: 'unsupported' };
  return { available: true, reason: null };
}

function geolocationReason(error) {
  if (error?.code === 1) return 'denied';
  if (error?.code === 2) return 'unavailable';
  if (error?.code === 3) return 'timeout';
  return 'unknown';
}

export async function requestBrowserPosition(environment = globalThis, options = {}) {
  const support = browserLocationSupport(environment);
  if (!support.available) throw new BrowserLocationError(support.reason);

  const permissions = environment.navigator.permissions;
  if (permissions?.query) {
    try {
      const permission = await permissions.query({ name: 'geolocation' });
      if (permission?.state === 'denied') throw new BrowserLocationError('denied');
    } catch (error) {
      if (error instanceof BrowserLocationError) throw error;
      // Some browsers expose Permissions API without supporting geolocation queries.
    }
  }

  const settings = { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000, ...options };
  return new Promise((resolve, reject) => {
    environment.navigator.geolocation.getCurrentPosition(
      resolve,
      error => reject(new BrowserLocationError(geolocationReason(error))),
      settings
    );
  });
}
