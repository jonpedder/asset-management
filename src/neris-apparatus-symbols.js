export const NERIS_GENERIC_APPARATUS_ICON_URL = new URL('../assets/map-icons/neris-fire-station.svg', import.meta.url).href;

export function nerisApparatusSymbol(value) {
  const type = value == null ? '' : String(value).trim();
  return {
    url: NERIS_GENERIC_APPARATUS_ICON_URL,
    label: type ? type.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()) : 'Generic NERIS apparatus'
  };
}
