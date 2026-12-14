import { browserLocationSupport, LOCATION_MESSAGES, requestBrowserPosition } from "./browser-location.js?v=20261214-1";
import { createNerisContactContent, createNerisContactResolver } from "./neris-contact.js?v=20261214-1";
import { createNerisDepartmentContent } from "./neris-department-popup.js?v=20261214-1";
import { createNerisEquipmentContent } from "./neris-equipment.js?v=20261214-9";
import { createNerisPopupPdfContent } from "./neris-popup-pdf.js?v=20261214-4";
import { applyNerisStationRoutes, buildNerisCandidates, candidateRankMethod, capNerisCandidates, DEFAULT_NERIS_RINGS_MILES, DEFAULT_SELECTED_NERIS_RINGS_MILES, NERIS_AVAILABILITY, haversineMiles, rankByDrivingTime, snapshotIncidentOrigin, sqlIn, uniqueNerisStations, unitLabel, withTimeout } from "./neris-discovery.js";
import { filterNerisApparatusTypes, reconcileNerisApparatusSelection } from "./neris-filter.js";
import { addNerisReferenceLayers, configureCombinedMapSearch, createNerisDepartmentLayer, createNerisStationLayer, NERIS_DEPARTMENT_TITLE, NERIS_STATION_TITLE } from "./neris-reference.js?v=20261214-2";
import { nerisStationSymbol } from "./neris-symbols.js";

const byId = id => document.getElementById(id);
const state = { ready:false, config:null, map:null, view:null, origin:null, discoveryContext:null, types:[], selectedTypes:new Set(), candidates:[], selected:null, showingAllStations:false, allStationCount:0 };
let sdk = null;

function setStatus(message, error = false) { const node = byId("nerisStatus"); if (!node) return; node.textContent = message; node.dataset.tone = error ? "error" : "neutral"; }
function setNerisFiltersExpanded(expanded) {
  const toggle=byId("nerisFiltersToggle"), content=byId("nerisFilterContent");
  if (!toggle || !content) return;
  toggle.setAttribute("aria-expanded",String(expanded)); content.hidden=!expanded;
  const action=expanded?"Collapse NERIS discovery filters":"Expand NERIS discovery filters"; toggle.setAttribute("aria-label",action); toggle.title=action;
  const icon=toggle.querySelector(".neris-filter-toggle-icon"); if (icon) icon.textContent=expanded?"−":"+";
}
function checkedRings() { return [...document.querySelectorAll('#nerisRingChoices input:checked')].map(input => Number(input.value)).filter(Number.isFinite).sort((a,b)=>a-b); }
function selectedOptions() { return [...byId("nerisApparatusType").selectedOptions].map(option => option.value); }
function preserveSelection() { const select = byId("nerisApparatusType"); state.selectedTypes = reconcileNerisApparatusSelection(state.selectedTypes, [...select.options].map(option => option.value), selectedOptions()); updateTypeCount(); }
function matchingTypes() { return filterNerisApparatusTypes(state.types, byId("nerisApparatusSearch").value); }
function updateTypeCount() { byId("nerisApparatusCounts").textContent = `${state.selectedTypes.size} selected · ${matchingTypes().length} matching`; }
function renderTypeOptions() { const select = byId("nerisApparatusType"); select.replaceChildren(...matchingTypes().map(type => { const option = new Option(type, type); option.selected = state.selectedTypes.has(type); return option; })); updateTypeCount(); }
function formatMetric(value, suffix, places = 0) { const number = Number(value); return Number.isFinite(number) ? `${number.toFixed(places)} ${suffix}` : "Not available"; }
function candidateKey(candidate) { return `${candidate?.stationId || ""}::${candidate?.unitId || ""}`; }

function renderCandidates() {
  const list = byId("nerisCandidateList"); list.replaceChildren(); byId("nerisCandidateCount").textContent = state.showingAllStations ? state.allStationCount : state.candidates.length;
  state.candidates.forEach((candidate, index) => {
    const selected = candidateKey(candidate) === candidateKey(state.selected);
    const button = document.createElement("button"); button.type = "button"; button.className = `neris-candidate${selected ? " selected" : ""}`; button.setAttribute("aria-pressed", String(selected));
    const method = candidateRankMethod(candidate), route = method === "drive-time" ? `${formatMetric(candidate.driveTimeMinutes,"min")} · ${formatMetric(candidate.driveDistanceMiles,"mi",1)}` : `${formatMetric(candidate.distanceMiles,"mi",1)} straight-line`;
    const heading = document.createElement("span"); heading.className = "neris-candidate-heading"; heading.textContent = `${index + 1}. ${unitLabel(candidate.unit)}`;
    const type = document.createElement("span"); type.className = "neris-candidate-type"; type.textContent = candidate.apparatusType || "Type not listed";
    const meta = document.createElement("span"); meta.className = "neris-candidate-meta"; meta.textContent = `${candidate.stationName} · ${candidate.departmentName || "Owning agency not listed"}\n${route} · ${candidate.ringMiles}-mile ring · ranked by ${method}`;
    const warning = document.createElement("span"); warning.className = "neris-warning"; warning.textContent = NERIS_AVAILABILITY;
    button.append(heading, type, meta, warning); button.addEventListener("click", () => selectCandidate(candidate)); list.append(button);
  });
  if (!state.candidates.length) { const empty = document.createElement("p"); empty.className = "neris-empty"; empty.textContent = state.showingAllStations ? `${state.allStationCount} NERIS station${state.allStationCount===1?" is":"s are"} shown on the map within the selected range rings.` : "No NERIS candidates have been ranked."; list.append(empty); }
}
function drawContext(origin = state.origin, rings = checkedRings()) {
  if (!sdk || !origin) return null;
  sdk.contextLayer.removeAll();
  for (const miles of rings) sdk.contextLayer.add(new sdk.Graphic({ geometry:new sdk.Circle({ center:origin.geometry, radius:miles, radiusUnit:"miles", geodesic:true }), symbol:{ type:"simple-fill", color:[242,169,0,.025], outline:{ color:[242,169,0,.65], width:1, style:"short-dot" } }, attributes:{ Ring:`${miles} miles` } }));
  const originGraphic = new sdk.Graphic({
    geometry:origin.geometry,
    symbol:{ type:"simple-marker", style:"diamond", color:"#d9364f", size:12, outline:{color:"#fff",width:2} },
    attributes:{ Name:origin.address, Source:origin.source || "Entered address or ZIP" },
    popupTemplate:{ title:"Incident origin", content:[{type:"fields",fieldInfos:[{fieldName:"Name",label:"Location"},{fieldName:"Source",label:"Origin source"}]}] }
  });
  sdk.contextLayer.add(originGraphic);
  return originGraphic;
}
async function selectCandidate(candidate) {
  state.selected = candidate; sdk.selectionLayer.removeAll();
  const context = state.discoveryContext;
  drawContext(context?.origin || state.origin, context?.rings || checkedRings());
  const attributes = { Unit:unitLabel(candidate.unit), Type:candidate.apparatusType, Station:candidate.stationName, Department:candidate.departmentName, Route:Number.isFinite(Number(candidate.driveTimeMinutes)) ? `${Number(candidate.driveDistanceMiles).toFixed(1)} miles / ${Number(candidate.driveTimeMinutes).toFixed(0)} minutes` : `${candidate.distanceMiles.toFixed(1)} miles straight-line`, Availability:NERIS_AVAILABILITY, neris_id:candidate.stationId, station_name:candidate.stationName, department_neris_id:candidate.departmentId, department_name:candidate.departmentName };
  if (candidate.routeGraphic?.geometry) sdk.selectionLayer.add(new sdk.Graphic({ geometry:candidate.routeGraphic.geometry, symbol:{ type:"simple-line", color:"#f2a900", width:5 }, attributes }));
  const popupContent = [{type:"fields",fieldInfos:[{fieldName:"Type",label:"Apparatus type"},{fieldName:"Station",label:"Station"},{fieldName:"Department",label:"Department"},{fieldName:"Route",label:"Route / fallback"},{fieldName:"Availability",label:"Availability"}]}];
  if (sdk.stationContactContent) popupContent.push(sdk.stationContactContent);
  if (sdk.stationPdfContent) popupContent.push(sdk.stationPdfContent);
  if (sdk.stationEquipmentContent) popupContent.push(sdk.stationEquipmentContent);
  const stationGraphic = new sdk.Graphic({ geometry:candidate.geometry, symbol:nerisStationSymbol(30), attributes, popupTemplate:{ title:"NERIS apparatus: {Unit}", content:popupContent, outFields:["*"] } });
  sdk.selectionLayer.add(stationGraphic); renderCandidates();
  const targets = [candidate.routeGraphic?.geometry, candidate.geometry, context?.origin?.geometry || state.origin?.geometry].filter(Boolean);
  await state.view.goTo(targets, { padding:70, duration:500 }).catch(()=>{});
  try { await state.view.openPopup({ features:[stationGraphic], location:candidate.geometry }); } catch { /* Selection remains visible when popup is unavailable. */ }
}
async function portalHelpers(portalUrl) {
  const response = await fetch(`${portalUrl.replace(/\/$/,"")}/sharing/rest/portals/self?f=json`, { cache:"no-store" });
  if (!response.ok) throw new Error(`Portal helper services HTTP ${response.status}.`);
  const json = await response.json(); if (json.error) throw new Error(json.error.message);
  return { geocodeUrl:json.helperServices?.geocode?.[0]?.url || "", routeUrl:json.helperServices?.route?.url || "" };
}
async function locateAddress() {
  const input = byId("nerisOrigin"), address = input.value.trim(); if (!address) throw new Error("Enter an incident address or ZIP.");
  if (!sdk.geocodeUrl) throw new Error("The portal geocoding helper service is unavailable.");
  const matches = await sdk.locator.addressToLocations(sdk.geocodeUrl, { address:{ SingleLine:address }, outFields:["*"], maxLocations:1, forStorage:false });
  if (!matches.length) throw new Error("No incident location was found.");
  state.origin = { address:matches[0].address || address, geometry:matches[0].location, source:"Geocoded address or ZIP" }; input.value = state.origin.address;
  const originGraphic = drawContext(); await state.view.goTo(sdk.contextLayer.graphics,{padding:55,duration:500}).catch(()=>{});
  if (originGraphic) await state.view.openPopup({features:[originGraphic],location:state.origin.geometry}).catch(()=>{});
  setStatus(`Incident origin set: ${state.origin.address}`);
}
async function useMyLocation() {
  const button = byId("nerisMyLocation");
  button.setAttribute("aria-busy","true"); button.disabled = true; setStatus("Requesting your browser location…");
  try {
    const position = await requestBrowserPosition(window), geometry = new sdk.Point({ longitude:position.coords.longitude, latitude:position.coords.latitude, spatialReference:{wkid:4326} });
    let address = "My Location"; if (sdk.geocodeUrl) try { address = (await sdk.locator.locationToAddress(sdk.geocodeUrl,{location:geometry})).address || address; } catch { /* Coordinates remain usable. */ }
    state.origin = { address, geometry, source:"Browser location" }; byId("nerisOrigin").value = address;
    const originGraphic = drawContext(); await state.view.goTo(sdk.contextLayer.graphics,{padding:55,duration:500}).catch(()=>{});
    if (originGraphic) await state.view.openPopup({features:[originGraphic],location:geometry}).catch(()=>{});
    setStatus(`Incident origin set from browser location: ${address}`);
  } finally {
    button.removeAttribute("aria-busy"); button.disabled = !browserLocationSupport(window).available;
  }
}
async function queryByIds(layer, query, chunkSize = 500) {
  const ids = await layer.queryObjectIds(query), rows = [];
  for (let index=0; index<ids.length; index+=chunkSize) { const part = query.clone(); part.objectIds = ids.slice(index,index+chunkSize); rows.push(...(await layer.queryFeatures(part)).features); }
  return rows;
}
async function solveRoute(candidate, origin) {
  if (!sdk.routeUrl) throw new Error("Route helper unavailable.");
  const stops = new sdk.FeatureSet({ features:[new sdk.Graphic({geometry:candidate.geometry}),new sdk.Graphic({geometry:origin.geometry})] });
  const result = await sdk.route.solve(sdk.routeUrl, new sdk.RouteParameters({ stops, returnRoutes:true, returnDirections:true, outSpatialReference:{wkid:4326} }));
  const routeResult = result.routeResults?.[0], attributes = routeResult?.route?.attributes || {}, directions = routeResult?.directions;
  if (!routeResult?.route) throw new Error("No drivable route returned.");
  const driveTimeMinutes = Number(attributes.Total_TravelTime ?? attributes.Total_Minutes ?? directions?.totalTime), driveDistanceMiles = Number(attributes.Total_Miles ?? directions?.totalLength);
  if (![driveTimeMinutes,driveDistanceMiles].every(Number.isFinite)) throw new Error("Route totals unavailable.");
  return { ...candidate, driveTimeMinutes, driveDistanceMiles, routeGraphic:routeResult.route };
}
function lockDiscoveryControls() {
  const controls = [...document.querySelectorAll("#nerisPanel input, #nerisPanel select, #nerisPanel button")];
  const previous = controls.map(control => [control, control.disabled]);
  controls.forEach(control => { control.disabled = true; });
  return () => previous.forEach(([control, disabled]) => { control.disabled = disabled; });
}
async function discover() {
  const restoreControls = lockDiscoveryControls();
  try {
    preserveSelection();
    const origin = snapshotIncidentOrigin(state.origin); if (!origin) throw new Error("Set the incident origin with an address/ZIP or My Location.");
    const apparatusTypes = [...state.selectedTypes], rings = checkedRings();
    const showAllStations = byId("nerisShowAllStations").checked;
    if (!apparatusTypes.length && !showAllStations) throw new Error("Choose at least one apparatus type, or enable Show all stations.");
    if (!rings.length) throw new Error("Choose at least one discovery ring.");
    state.discoveryContext = { origin, rings:[...rings] };
    state.selected = null; sdk.selectionLayer.removeAll(); sdk.stationDistanceLayer.removeAll(); drawContext(origin, rings); setStatus("Finding stations within the selected range rings…");
    const query = sdk.stationLayer.createQuery(); query.geometry=origin.geometry; query.distance=Math.max(...rings); query.units="miles"; query.spatialRelationship="intersects"; query.outFields=["neris_id","station_name","address_line_1","city","state","zip_code","department_neris_id","department_name"]; query.returnGeometry=true; query.outSpatialReference={wkid:4326};
    const allStations = await queryByIds(sdk.stationLayer, query); if (!allStations.length) throw new Error("No NERIS stations were found in the selected rings.");
    if (!apparatusTypes.length) {
      state.showingAllStations=true; state.allStationCount=allStations.length; state.candidates=[]; state.candidateTotal=0; state.truncated=false;
      sdk.stationLayer.definitionExpression="1=1";
      sdk.stationLayerView.filter={geometry:origin.geometry,distance:Math.max(...rings),units:"miles",spatialRelationship:"intersects"};
      for (const feature of allStations) {
        const distance=haversineMiles(origin.geometry,feature.geometry);
        sdk.stationDistanceLayer.add(new sdk.Graphic({geometry:feature.geometry,attributes:{DistanceMiles:distance},symbol:{type:"text",text:`${distance.toFixed(1)} mi`,color:"#f4f7f9",haloColor:"#071824",haloSize:1.5,yoffset:-22,font:{size:9,weight:"bold"}}}));
      }
      sdk.stationLayer.visible=true; renderCandidates(); setNerisFiltersExpanded(false);
      await state.view.goTo(sdk.contextLayer.graphics,{padding:55}).catch(()=>{});
      setStatus(`Showing ${allStations.length} NERIS station${allStations.length===1?"":"s"} within the outermost selected range ring. Stations outside that ring are hidden. Distances are straight-line miles from the incident origin. Select a station for details. ${NERIS_AVAILABILITY}`);
      return;
    }
    state.showingAllStations=false; state.allStationCount=0; sdk.stationLayerView.filter=null;
    const maxCandidates = Number(state.config.maxCandidates || 200);
    const stations = [...allStations].sort((a,b) => haversineMiles(origin.geometry,a.geometry) - haversineMiles(origin.geometry,b.geometry)).slice(0, maxCandidates);
    const stationSearchTruncated = allStations.length > stations.length;
    const stationIds = [...new Set(stations.map(feature => String(feature.attributes.neris_id || "").trim()).filter(Boolean))], units=[];
    for (let index=0; index<stationIds.length; index+=150) { const unitQuery=sdk.unitsLayer.createQuery(); unitQuery.where=`${sqlIn("type",apparatusTypes)} AND ${sqlIn("station_neris_id",stationIds.slice(index,index+150))}`; unitQuery.outFields=["neris_id","cad_designation_1","cad_designation_2","type","station_neris_id","station_name","department_neris_id","department_name"]; unitQuery.returnGeometry=false; units.push(...await queryByIds(sdk.unitsLayer, unitQuery)); }
    const raw = buildNerisCandidates({ stations, units, origin:origin.geometry, apparatusTypes, rings }); if (!raw.length) throw new Error("No matching NERIS apparatus units were found in the selected rings.");
    const routeStations = uniqueNerisStations(raw, Number(state.config.maxRouteStations || 12)), routed=[]; setStatus(`Ranking ${routeStations.length} unique stations by driving time; failed solves will use straight-line distance…`);
    for (const candidate of routeStations) try { routed.push(await solveRoute(candidate, origin)); } catch (error) { console.warn(`NERIS route fallback for ${candidate.stationId}: ${error.message}`); }
    const capped = capNerisCandidates(rankByDrivingTime(applyNerisStationRoutes(raw, routed)), maxCandidates);
    state.candidates = capped.candidates; state.candidateTotal = capped.total; state.truncated = capped.truncated || stationSearchTruncated;
    const matchingStationIds = [...new Set(state.candidates.map(candidate => candidate.stationId).filter(Boolean))];
    sdk.stationLayer.definitionExpression = sqlIn("neris_id", matchingStationIds); sdk.stationLayer.visible = true; renderCandidates(); setNerisFiltersExpanded(false);
    await state.view.goTo(sdk.contextLayer.graphics, { padding:55 }).catch(()=>{});
    const fallbackCount = state.candidates.filter(candidate => candidateRankMethod(candidate) !== "drive-time").length;
    const truncation = state.truncated ? ` Results were capped at ${maxCandidates}; narrow the rings or apparatus types for a more complete ranking.` : "";
    setStatus(`Ranked ${state.candidates.length} apparatus units. Routes were solved once per station; ${fallbackCount} candidate${fallbackCount===1?"":"s"} use straight-line fallback.${truncation} ${NERIS_AVAILABILITY}`);
  } catch (error) {
    state.candidates=[]; state.showingAllStations=false; state.allStationCount=0;
    if (sdk?.stationLayerView) sdk.stationLayerView.filter=null;
    sdk?.stationDistanceLayer?.removeAll(); renderCandidates(); setStatus(error.message || "NERIS discovery failed.", true);
  } finally { restoreControls(); }
}

export async function initializeNeris({ config, map, view }) {
  if (!config?.enabled) { byId("nerisTab").hidden=true; return null; }
  state.config=config; state.map=map; state.view=view;
  const [FeatureLayer, GraphicsLayer, Graphic, Point, Circle, FeatureSet, RouteParameters, locator, route, CustomContent, PopupTemplate] = await $arcgis.import(["@arcgis/core/layers/FeatureLayer.js","@arcgis/core/layers/GraphicsLayer.js","@arcgis/core/Graphic.js","@arcgis/core/geometry/Point.js","@arcgis/core/geometry/Circle.js","@arcgis/core/rest/support/FeatureSet.js","@arcgis/core/rest/support/RouteParameters.js","@arcgis/core/rest/locator.js","@arcgis/core/rest/route.js","@arcgis/core/popup/content/CustomContent.js","@arcgis/core/PopupTemplate.js"]);
  const helpers = await portalHelpers(config.portalUrl);
  const departmentLayer=createNerisDepartmentLayer(FeatureLayer,config);
  const unitsLayer=new FeatureLayer({url:`${config.serviceUrl.replace(/\/$/,"")}/${Number(config.unitTableId)}`,outFields:["*"]});
  const contactResolver=createNerisContactResolver({departmentLayer});
  const departmentContactContent=createNerisContactContent({CustomContent,resolver:contactResolver,mode:"department"});
  const stationContactContent=createNerisContactContent({CustomContent,resolver:contactResolver,mode:"station"});
  const stationEquipmentContent=createNerisEquipmentContent({CustomContent,unitLayer:unitsLayer});
  const stationPdfContent=createNerisPopupPdfContent({CustomContent,departmentResolver:contactResolver,unitLayer:unitsLayer,mode:"station",branding:config.branding});
  const departmentPdfContent=createNerisPopupPdfContent({CustomContent,departmentResolver:contactResolver,unitLayer:unitsLayer,mode:"department",branding:config.branding});
  const departmentSummaryContent=createNerisDepartmentContent({CustomContent});
  departmentLayer.popupTemplate=new PopupTemplate({title:"NERIS Fire Department: {name}",content:[departmentSummaryContent,departmentContactContent,departmentPdfContent],outFields:["*"]});
  const stationLayer=createNerisStationLayer(FeatureLayer,config,stationContactContent,stationEquipmentContent,stationPdfContent);
  stationLayer.popupTemplate=new PopupTemplate({title:"NERIS Fire Station: {station_name}",content:[{type:"fields",fieldInfos:[{fieldName:"neris_id",label:"NERIS station ID"},{fieldName:"address_line_1",label:"Address"},{fieldName:"city",label:"City"},{fieldName:"state",label:"State"},{fieldName:"zip_code",label:"ZIP code"}]},stationContactContent,stationPdfContent,stationEquipmentContent],outFields:["*"]});
  addNerisReferenceLayers(map,departmentLayer,stationLayer);
  await withTimeout(Promise.all([departmentLayer.load(),stationLayer.load(),unitsLayer.load()]), 15000, "NERIS reference layers timed out while loading.");
  const stationLayerView=await withTimeout(view.whenLayerView(stationLayer),15000,"NERIS station map view timed out while loading.");
  const contextLayer=new GraphicsLayer({title:"NERIS discovery rings",listMode:"hide"});
  const stationDistanceLayer=new GraphicsLayer({title:"NERIS station distances",listMode:"hide"});
  const selectionLayer=new GraphicsLayer({title:"Selected NERIS candidate",listMode:"hide"});
  map.addMany([contextLayer,stationDistanceLayer,selectionLayer]);
  sdk={FeatureLayer,GraphicsLayer,Graphic,Point,Circle,FeatureSet,RouteParameters,locator,route,...helpers,departmentLayer,stationLayer,stationLayerView,unitsLayer,contextLayer,stationDistanceLayer,selectionLayer,stationContactContent,stationEquipmentContent,stationPdfContent};
  window.__esriLayers[NERIS_DEPARTMENT_TITLE]=departmentLayer; window.__esriLayers[NERIS_STATION_TITLE]=stationLayer;
  const search=byId("combinedMapSearch");
  try { await search?.componentOnReady?.(); configureCombinedMapSearch(search,departmentLayer,stationLayer,{departmentSummaryContent,departmentContactContent,departmentPdfContent,stationContactContent,stationEquipmentContent,stationPdfContent}); }
  catch (error) { console.warn("Combined NERIS map search unavailable",error); }
  const rings=(config.ringsMiles || DEFAULT_NERIS_RINGS_MILES).map(Number); byId("nerisRingChoices").replaceChildren(...rings.map(miles=>{const label=document.createElement("label"),input=document.createElement("input");input.type="checkbox";input.value=String(miles);input.checked=DEFAULT_SELECTED_NERIS_RINGS_MILES.includes(miles);label.append(input,document.createTextNode(`${miles} mi`));return label;}));
  const typeQuery=unitsLayer.createQuery(); typeQuery.where="type IS NOT NULL"; typeQuery.outFields=["type"]; typeQuery.returnDistinctValues=true; typeQuery.returnGeometry=false; typeQuery.orderByFields=["type"];
  const typeResult = await withTimeout(unitsLayer.queryFeatures(typeQuery), 15000, "NERIS apparatus types timed out while loading.");
  state.types=[...new Set(typeResult.features.map(feature=>String(feature.attributes.type||"").trim()).filter(Boolean))].sort(); renderTypeOptions(); renderCandidates();
  byId("nerisApparatusSearch").addEventListener("input",()=>{preserveSelection();renderTypeOptions();}); byId("nerisApparatusType").addEventListener("change",preserveSelection); byId("nerisLocate").addEventListener("click",()=>locateAddress().catch(error=>setStatus(error.message,true))); byId("nerisMyLocation").addEventListener("click",()=>useMyLocation().catch(error=>setStatus(error.message,true))); byId("nerisDiscover").addEventListener("click",discover);
  byId("nerisFiltersToggle").addEventListener("click",()=>setNerisFiltersExpanded(byId("nerisFiltersToggle").getAttribute("aria-expanded")!=="true"));
  const support=browserLocationSupport(window); byId("nerisMyLocation").disabled=!support.available; if(!support.available)byId("nerisMyLocation").title=LOCATION_MESSAGES[support.reason];
  state.ready=true; setStatus(`Ready. NERIS reference layers are read-only. ${NERIS_AVAILABILITY}`); return { departmentLayer,stationLayer,setVisible:setNerisVisible };
}
export function setNerisVisible(visible) { if (!sdk) return; sdk.contextLayer.visible=visible; sdk.stationDistanceLayer.visible=visible; sdk.selectionLayer.visible=visible; sdk.stationLayer.visible=visible && (state.showingAllStations || state.candidates.length>0); }
export function getNerisState() { return { ready:state.ready, origin:state.origin, selectedTypes:new Set(state.selectedTypes), candidates:[...state.candidates], candidateTotal:state.candidateTotal, truncated:state.truncated, selected:state.selected, showingAllStations:state.showingAllStations, allStationCount:state.allStationCount }; }
