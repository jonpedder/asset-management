import { appendNerisContactContent } from "./neris-contact.js?v=20261214-1";
import { appendNerisEquipmentContent } from "./neris-equipment.js?v=20261214-1";
import { nerisDepartmentRenderer, nerisDepartmentSymbol, nerisStationRenderer, nerisStationSymbol } from "./neris-symbols.js";

export const NERIS_DEPARTMENT_TITLE = "NERIS Fire Departments";
export const NERIS_STATION_TITLE = "NERIS Fire Stations";
export const NERIS_STATION_RESULTS_TITLE = "NERIS Matching Stations";
export const NERIS_DEPARTMENT_SEARCH_FIELDS = Object.freeze(["name", "neris_id", "city", "state", "zip_code"]);
export const NERIS_STATION_SEARCH_FIELDS = Object.freeze(["station_name", "neris_id", "address_line_1", "city", "state", "zip_code"]);

function departmentPopupTemplate(summaryContent, contactContent, pdfContent) {
  const template = {
    title:"NERIS Fire Department: {name}",
    content: summaryContent ? [summaryContent] : [{ type:"fields", fieldInfos:[
      {fieldName:"neris_id",label:"NERIS department ID"}, {fieldName:"city",label:"City"},
      {fieldName:"state",label:"State"}, {fieldName:"zip_code",label:"ZIP code"}
    ] }],
    outFields:["*"]
  };
  appendNerisContactContent(template, contactContent);
  if (pdfContent) template.content = [...template.content, pdfContent];
  return template;
}

function stationPopupTemplate(contactContent, equipmentContent, pdfContent) {
  const template = {
    title:"NERIS Fire Station: {station_name}",
    content:[{ type:"fields", fieldInfos:[
      {fieldName:"neris_id",label:"NERIS station ID"}, {fieldName:"address_line_1",label:"Address"},
      {fieldName:"city",label:"City"}, {fieldName:"state",label:"State"}, {fieldName:"zip_code",label:"ZIP code"}
    ] }],
    outFields:["*"]
  };
  appendNerisContactContent(template, contactContent);
  if (pdfContent) template.content = [...template.content, pdfContent];
  appendNerisEquipmentContent(template, equipmentContent);
  return template;
}

export function createNerisDepartmentLayer(FeatureLayer, config) {
  return new FeatureLayer({
    portalItem:{ id:config.itemId }, layerId:Number(config.departmentLayerId), title:NERIS_DEPARTMENT_TITLE,
    visible:false, listMode:"show", legendEnabled:true, popupEnabled:true,
    renderer:nerisDepartmentRenderer(), popupTemplate:departmentPopupTemplate()
  });
}

export function createNerisStationLayer(FeatureLayer, config, contactContent, equipmentContent, pdfContent) {
  return new FeatureLayer({
    url:`${config.serviceUrl.replace(/\/$/, "")}/${Number(config.stationLayerId)}`, outFields:["*"],
    title:NERIS_STATION_TITLE, visible:false, listMode:"show", legendEnabled:true, popupEnabled:true,
    renderer:nerisStationRenderer(), popupTemplate:stationPopupTemplate(contactContent, equipmentContent, pdfContent)
  });
}

export function addNerisReferenceLayers(map, departmentLayer, stationLayer) { map.addMany([departmentLayer, stationLayer], 0); }

export function configureCombinedMapSearch(search, departmentLayer, stationLayer, { departmentSummaryContent, departmentContactContent, departmentPdfContent, stationContactContent, stationEquipmentContent, stationPdfContent } = {}) {
  if (!search) return null;
  search.includeDefaultSourcesDisabled = false;
  search.searchAllDisabled = false;
  search.sources = [
    {
      layer:departmentLayer, name:NERIS_DEPARTMENT_TITLE, placeholder:"Department name, NERIS ID, city, state, or ZIP",
      searchFields:[...NERIS_DEPARTMENT_SEARCH_FIELDS], displayField:"name", outFields:["*"], exactMatch:false,
      suggestionsEnabled:true, minSuggestCharacters:2, zoomScale:50000, resultSymbol:nerisDepartmentSymbol(28),
      popupTemplate:departmentPopupTemplate(departmentSummaryContent, departmentContactContent, departmentPdfContent)
    },
    {
      layer:stationLayer, name:NERIS_STATION_TITLE, placeholder:"Station name, NERIS ID, address, city, state, or ZIP",
      searchFields:[...NERIS_STATION_SEARCH_FIELDS], displayField:"station_name", outFields:["*"], exactMatch:false,
      suggestionsEnabled:true, minSuggestCharacters:2, zoomScale:24000, resultSymbol:nerisStationSymbol(28),
      popupTemplate:stationPopupTemplate(stationContactContent, stationEquipmentContent, stationPdfContent)
    }
  ];
  return search;
}
