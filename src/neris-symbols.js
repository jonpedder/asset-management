export const NERIS_DEPARTMENT_ICON_URL = new URL("../assets/map-icons/neris-fire-department.svg", import.meta.url).href;
export const NERIS_STATION_ICON_URL = new URL("../assets/map-icons/neris-fire-station.svg", import.meta.url).href;
export function nerisDepartmentSymbol(size = 22) { return { type:"picture-marker", url:NERIS_DEPARTMENT_ICON_URL, width:size, height:size }; }
export function nerisStationSymbol(size = 24) { return { type:"picture-marker", url:NERIS_STATION_ICON_URL, width:size, height:size }; }
export function nerisDepartmentRenderer() { return { type:"simple", label:"NERIS fire department / headquarters", symbol:nerisDepartmentSymbol(), visualVariables:[{ type:"size", valueExpression:"$view.scale", legendOptions:{ showLegend:false }, stops:[{value:30000000,size:3},{value:8000000,size:6},{value:2000000,size:10},{value:250000,size:18},{value:30000,size:24}] }] }; }
export function nerisStationRenderer() { return { type:"simple", label:"NERIS fire station", symbol:nerisStationSymbol(22) }; }
