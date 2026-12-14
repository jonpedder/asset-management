import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { configureCombinedMapSearch, createNerisDepartmentLayer, createNerisStationLayer, NERIS_DEPARTMENT_TITLE, NERIS_STATION_TITLE } from "../src/neris-reference.js";
class Layer { constructor(options){Object.assign(this,options);this.options=options;} }
test("uses exact public NERIS item and layer configuration", async()=>{
  const config=JSON.parse(await readFile(new URL("../config/app.json",import.meta.url),"utf8"));
  assert.deepEqual(config.neris,{enabled:true,itemId:"0ac459746be44023a1b33ba00bb5f628",departmentLayerId:0,serviceUrl:"https://services5.arcgis.com/lPbcyJOcoLyZmvo6/arcgis/rest/services/NERIS%20Public%20Fire%20Departments/FeatureServer",stationLayerId:1,unitTableId:3,ringsMiles:[10,25,50,100,200],maxRouteStations:12,maxCandidates:200});
  assert.equal(config.labels.facilitiesTab,"Resource Facilities");
  const departments=createNerisDepartmentLayer(Layer,config.neris),stations=createNerisStationLayer(Layer,config.neris);
  assert.deepEqual(departments.portalItem,{id:config.neris.itemId}); assert.equal(departments.layerId,0); assert.equal(departments.title,NERIS_DEPARTMENT_TITLE); assert.equal(departments.visible,false);
  assert.equal(stations.url,`${config.neris.serviceUrl}/1`); assert.equal(stations.title,NERIS_STATION_TITLE); assert.equal(stations.visible,false);
});
test("configures one SDK 5.1 map-component search with default places and NERIS sources",()=>{
  const search={};const departments={},stations={};configureCombinedMapSearch(search,departments,stations);
  assert.equal(search.includeDefaultSourcesDisabled,false);assert.equal(search.searchAllDisabled,false);assert.equal(search.sources.length,2);assert.equal(search.sources[0].layer,departments);assert.equal(search.sources[1].layer,stations);
});
test("NERIS integration remains outside editable Resources and uses 5.1 imports",async()=>{
  const [app,neris,html]=await Promise.all([readFile(new URL("../src/app.js",import.meta.url),"utf8"),readFile(new URL("../src/neris.js",import.meta.url),"utf8"),readFile(new URL("../index.html",import.meta.url),"utf8")]);
  assert.match(html,/id="nerisTab"/);assert.match(html,/id="combinedMapSearch"/);assert.match(html,/routing credits/);assert.match(neris,/\$arcgis\.import/);assert.match(neris,/aria-pressed/);assert.doesNotMatch(neris,/applyEdits|addFeatures|updateFeatures|deleteFeatures/);assert.doesNotMatch(app,/state\.resources\.push\([^)]*neris/i);
  assert.match(app,/initializeNeris[\s\S]*?\.then/);assert.match(app,/ArrowLeft/);assert.match(app,/tabIndex = active \? 0 : -1/);
  assert.equal((neris.match(/goTo\(sdk\.contextLayer\.graphics,\{padding:55,duration:500\}\)/g)||[]).length,2);
  assert.ok(html.indexOf('id="resourceTab"') < html.indexOf('id="nerisTab"'));
  assert.ok(html.indexOf('id="nerisTab"') < html.indexOf('id="facilityTab"'));
  assert.match(html,/Resource Facilities/);
  assert.match(html,/id="nerisShowAllStations"/);
  assert.match(html,/id="nerisFiltersToggle"[^>]*aria-expanded="true"[^>]*aria-controls="nerisFilterContent"/);
  assert.match(neris,/setNerisFiltersExpanded\(false\)/);assert.match(neris,/neris-filter-toggle-icon/);assert.match(neris,/expanded\?"−":"\+"/);assert.match(neris,/Collapse NERIS discovery filters/);assert.match(neris,/Expand NERIS discovery filters/);
  assert.match(neris,/stationLayerView\.filter=\{geometry:origin\.geometry,distance:Math\.max\(\.\.\.rings\)/);
  assert.match(neris,/text:`\$\{distance\.toFixed\(1\)\} mi`/);
  assert.match(neris,/Stations outside that ring are hidden/);
});
