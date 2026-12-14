export const DEFAULT_NERIS_RINGS_MILES = Object.freeze([10, 25, 50, 100, 200]);
export const DEFAULT_SELECTED_NERIS_RINGS_MILES = Object.freeze([10]);
export const NERIS_AVAILABILITY = "Availability unverified — contact the owning agency.";
const text = value => value == null ? "" : String(value).trim();
const number = value => value === "" || value == null ? NaN : Number(value);

export function normalizeRings(input = DEFAULT_NERIS_RINGS_MILES) {
  const rings = [...new Set((Array.isArray(input) ? input : []).map(Number).filter(value => Number.isFinite(value) && value > 0))].sort((a, b) => a - b);
  return rings.length ? rings : [...DEFAULT_NERIS_RINGS_MILES];
}
export function normalizeApparatusTypes(input = []) { return [...new Set((Array.isArray(input) ? input : [input]).map(text).filter(Boolean))]; }
export function escapeSqlLiteral(input) { return text(input).replace(/'/g, "''"); }
export function sqlIn(field, values) {
  const distinct = normalizeApparatusTypes(values);
  return distinct.length ? `${field} IN (${distinct.map(value => `'${escapeSqlLiteral(value)}'`).join(",")})` : "1=0";
}
export function haversineMiles(a, b) {
  const lon1 = number(a?.longitude ?? a?.x), lat1 = number(a?.latitude ?? a?.y), lon2 = number(b?.longitude ?? b?.x), lat2 = number(b?.latitude ?? b?.y);
  if (![lon1, lat1, lon2, lat2].every(Number.isFinite)) return NaN;
  const radians = degrees => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1), dLon = radians(lon2 - lon1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 3958.7613 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
export function discoveryRing(distanceMiles, rings = DEFAULT_NERIS_RINGS_MILES) { return normalizeRings(rings).find(ring => Number(distanceMiles) <= ring) ?? null; }
export function unitLabel(attributes = {}) { return [attributes.cad_designation_1, attributes.cad_designation_2].map(text).filter(Boolean).join(" / ") || text(attributes.type) || "Apparatus"; }
export function stationAddress(attributes = {}) { return [attributes.address_line_1, attributes.city, attributes.state, attributes.zip_code].map(text).filter(Boolean).join(", "); }

export function buildNerisCandidates({ stations = [], units = [], origin, apparatusTypes = [], rings = DEFAULT_NERIS_RINGS_MILES } = {}) {
  const requested = new Set(normalizeApparatusTypes(apparatusTypes).map(value => value.toLowerCase()));
  const unitsByStation = new Map();
  for (const feature of units) {
    const unit = feature.attributes || feature;
    if (requested.size && !requested.has(text(unit.type).toLowerCase())) continue;
    const stationId = text(unit.station_neris_id);
    if (!stationId) continue;
    const rows = unitsByStation.get(stationId) || [];
    rows.push(unit); unitsByStation.set(stationId, rows);
  }
  const candidates = [], seen = new Set();
  for (const feature of stations) {
    const station = feature.attributes || feature, stationId = text(station.neris_id);
    if (!stationId || seen.has(stationId) || !unitsByStation.has(stationId)) continue;
    const distanceMiles = haversineMiles(origin, feature.geometry), ringMiles = discoveryRing(distanceMiles, rings);
    if (!Number.isFinite(distanceMiles) || ringMiles == null) continue;
    seen.add(stationId);
    for (const unit of unitsByStation.get(stationId)) candidates.push({
      stationId, stationName: text(station.station_name) || text(unit.station_name) || "Unnamed station",
      stationAddress: stationAddress(station), departmentId: text(station.department_neris_id) || text(unit.department_neris_id),
      departmentName: text(unit.department_name) || text(station.department_name), apparatusType: text(unit.type), unit,
      unitId: text(unit.neris_id), cadDesignation: unitLabel(unit), geometry: feature.geometry, distanceMiles, ringMiles,
      availability: NERIS_AVAILABILITY
    });
  }
  return candidates.sort((a, b) => a.distanceMiles - b.distanceMiles || a.stationName.localeCompare(b.stationName) || a.cadDesignation.localeCompare(b.cadDesignation));
}
export function uniqueNerisStations(candidates = [], limit = Infinity) {
  const rows = [], seen = new Set();
  for (const candidate of candidates) { if (!candidate?.stationId || seen.has(candidate.stationId)) continue; seen.add(candidate.stationId); rows.push(candidate); if (rows.length >= limit) break; }
  return rows;
}
export function applyNerisStationRoutes(candidates = [], routedStations = []) {
  const routes = new Map(routedStations.map(candidate => [candidate.stationId, candidate]));
  return candidates.map(candidate => { const route = routes.get(candidate.stationId); return route ? { ...candidate, driveTimeMinutes: route.driveTimeMinutes, driveDistanceMiles: route.driveDistanceMiles, routeGraphic: route.routeGraphic } : candidate; });
}
export function rankByDrivingTime(candidates = []) {
  return [...candidates].sort((a, b) => {
    const at = Number.isFinite(Number(a.driveTimeMinutes)) ? Number(a.driveTimeMinutes) : Infinity;
    const bt = Number.isFinite(Number(b.driveTimeMinutes)) ? Number(b.driveTimeMinutes) : Infinity;
    return at - bt || a.distanceMiles - b.distanceMiles || a.stationName.localeCompare(b.stationName) || a.cadDesignation.localeCompare(b.cadDesignation);
  });
}
export function candidateRankMethod(candidate) { return Number.isFinite(Number(candidate?.driveTimeMinutes)) ? "drive-time" : "straight-line fallback"; }
export function capNerisCandidates(candidates = [], limit = 200) {
  const bounded = Math.max(1, Math.floor(Number(limit) || 200));
  return { candidates: candidates.slice(0, bounded), truncated: candidates.length > bounded, total: candidates.length, limit: bounded };
}
export function snapshotIncidentOrigin(origin) {
  if (!origin?.geometry) return null;
  const geometry = typeof origin.geometry.clone === "function" ? origin.geometry.clone() : { ...origin.geometry };
  return Object.freeze({ address: text(origin.address) || "Incident origin", geometry });
}
export function withTimeout(promise, timeoutMs, message = "Operation timed out.", timers = globalThis) {
  const delay = Math.max(1, Number(timeoutMs) || 1);
  let timer;
  const timeout = new Promise((_, reject) => { timer = timers.setTimeout(() => reject(new Error(message)), delay); });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => timers.clearTimeout(timer));
}
