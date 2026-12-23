import { appPageUrl } from "./teams-child.js";

const STORAGE_KEY = 'asset-management-guided-tour-v1';
const MAIN_URL = './index.html?tour=1';
const SETTINGS_URL = './settings.html?tour=1#demo-video-guide';

const steps = [
  { page:'main', target:'.brand', title:'Welcome to Asset Management', text:'This guided walkthrough demonstrates the complete inventory, map, NERIS, reporting, request, and settings workflow. Cyan and white highlighting marks the control for the current step. The tour does not save edits, geocode locations, run routes, or consume credits.' },
  { page:'main', target:'.operational-nav', title:'Application navigation', text:'Inventory map keeps you in this app. Resource Request opens the companion request workflow in a new tab. The gear opens Settings, Configuration, Help & How-to, and this guided tour.' },
  { page:'main', target:'.header-report-group', title:'Reports', text:'Choose a report, then PDF. Reports use the active Resource filters and can include summaries, facility resources, available resources, and inventory gap analysis.' },
  { page:'main', target:'.tabs', title:'Inventory tabs', text:'The main workspace contains Resources, NERIS, and Resource Facilities. The next steps open each tab and demonstrate its list and detail behavior.' },
  { page:'main', target:'#resourceTab', title:'Open Resources', text:'Resources shows operational inventory cards with category, department, facility, quantity, status, and source.', action:'resources' },
  { page:'main', target:['#resourceRows tr[data-record-id]','#resourceRows'], title:'Select a Resource list item', text:'The walkthrough selects the first available Resource row. If operational data is unavailable, it uses clearly labeled invented demo records. Selecting a row opens its detail drawer and synchronizes the mapped feature or popup.', action:'resourceList' },
  { page:'main', target:['#detailPanel[aria-hidden="false"]','#detailPanel'], title:'Resource details and editing boundary', text:'The detail drawer displays the selected record, location information, and capability-gated edit action. Nothing is saved until an authorized operator explicitly chooses Save.', action:'resourceList' },
  { page:'main', target:'.map-panel', title:'Mapped selection and popup', text:'A list selection is linked to the map. When the record has geometry, the app navigates to it and displays its popup while preserving the previous viewpoint for later restoration.' },
  { page:'main', target:'#bulkToggle', title:'Filters and bulk assignment', text:'Expand this control to search and filter Resources by source, facility, city, and ZIP. Selected assets can be assigned to a validated facility only after the explicit Apply action.', action:'bulk' },
  { page:'main', target:'.map-panel', title:'Operational map controls', text:'The map shows resources, facilities, imported previews, NERIS references, and discovery context. Native controls provide search, zoom, home, basemaps, layers, legend, and bookmarks.', action:'closeDetail' },
  { page:'main', target:'#nerisTab', title:'Open NERIS', text:'NERIS is a read-only reference and mutual-aid discovery workspace. It never adds NERIS apparatus to editable Resources and never writes to the NERIS service.', action:'neris' },
  { page:'main', target:'#nerisOrigin', title:'Set the incident origin', text:'Enter an incident address or ZIP, then choose Locate. Geocoding occurs only when you explicitly choose Locate and may consume ArcGIS credits. The guide does not run it automatically.', action:'nerisFilters' },
  { page:'main', target:'#nerisMyLocation', title:'Use My Location', text:'My Location can use the browser location permission as the incident origin. If location access is unavailable or denied, enter an address or ZIP instead.' },
  { page:'main', target:['#nerisApparatusType','#nerisPanel'], title:'Filter by apparatus type', text:'Search the published apparatus types and select one or more entries. Multiple types can be selected. Leave the selection empty to switch Discover into all-stations mode.' },
  { page:'main', target:'#nerisRingChoices', title:'Choose distance rings', text:'Checked rings define the discovery context. In all-stations mode, stations are limited to the outermost checked ring and receive straight-line distance labels.' },
  { page:'main', target:'#nerisDiscover', title:'Run drive-time discovery', text:'After locating an origin and selecting apparatus types, choose Discover. The app solves one route per station, ranks matching units by drive time, and keeps unroutable stations afterward using straight-line fallback. Routing is never started automatically by this tour and may consume credits.' },
  { page:'main', target:'#nerisCandidateList', title:'Review drive-time candidates', text:'The result cards show unit, apparatus type, station, department, route time and distance or fallback distance, ring, ranking method, and the availability warning.' },
  { page:'main', target:['#nerisCandidateList .neris-candidate','#nerisCandidateList'], title:'Select a drive-time result', text:'If discovery results exist, the walkthrough selects the first candidate. Selecting a candidate draws its route or fallback context, zooms to the incident and station, and opens the station popup.', action:'firstCandidate' },
  { page:'main', target:'.map-panel', title:'NERIS station popup', text:'The popup combines station fields, authoritative department contact information, the gold printable PDF action, and compact department equipment grouped into collapsible station sections. The selected station opens first.' },
  { page:'main', target:'#nerisFiltersToggle', title:'Show and hide NERIS filters', text:'After a successful discovery, filters collapse automatically so the result list has more room. Use the highlighted + control to expand them and − to collapse them. The walkthrough reopens them for this step.', action:'nerisFilters' },
  { page:'main', target:'#facilityTab', title:'Open Resource Facilities', text:'Resource Facilities contains facility records and current resource-assignment summaries.', action:'facilities' },
  { page:'main', target:['#facilityRows tr[data-record-id]','#facilityRows'], title:'Select a Facility list item', text:'The walkthrough selects the first available Facility row. The detail drawer displays its address, geometry, available-resource breakdown, and capability-gated actions.', action:'facilityList' },
  { page:'main', target:['#detailPanel[aria-hidden="false"]','#detailPanel'], title:'Facility details and popup', text:'Facility selection links the list, detail drawer, and mapped popup. Add, update, and remove remain explicit, permission-gated operations; removal never deletes or reassigns Resources.', action:'facilityList' },
  { page:'main', target:'#settingsLink', title:'Continue to Settings', text:'Next, the walkthrough moves to Settings. The current tour position is stored only in this browser so the tour can continue across the page change.', action:'closeDetail' },
  { page:'settings', target:'.settings-tabs', title:'Settings sections', text:'Settings contains browser-local presentation and import tools. Configuration contains public connection settings. Help & How-to is the operating guide. Demo & Tour contains this walkthrough and the hosted video.', action:'settingsTab' },
  { page:'settings', target:'#settingsImportForm', title:'CSV import workflow', text:'Choose a CSV, review the detected header and field mapping, inspect the preview, then stage normalized rows. Geocoding requires separate operator approval and an ArcGIS-credit warning.', action:'settingsTab' },
  { page:'settings', target:'#configurationTab', title:'Configuration', text:'Public portal, OAuth, Web Map, Feature Service, layer, map, and import settings can be overridden locally. Secrets are never accepted. NERIS and header destinations remain deployment-managed.', action:'configurationTab' },
  { page:'settings', target:'#helpTab', title:'Help & How-to', text:'The guide documents navigation, inventory, NERIS, filters, editing, reports, imports, locations, settings, PDF behavior, and troubleshooting. It can be downloaded as a branded PDF.', action:'helpTab' },
  { page:'settings', target:'#videoTab', title:'Demo and guided tour', text:'Return here whenever you want to restart this walkthrough or open the hosted demonstration video.', action:'videoTab' },
  { page:'settings', target:'#startInteractiveDemo', title:'Walkthrough complete', text:'You reached the end of the interactive workflow tour. Select Finish to close the guide, or Back to revisit any step.' }
];

const readState = () => { try { const state=JSON.parse(localStorage.getItem(STORAGE_KEY)); return state?.active ? state : null; } catch { return null; } };
const writeState = state => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
const clearState = () => localStorage.removeItem(STORAGE_KEY);

export function startGuidedTour() { writeState({active:true,index:0}); location.assign(appPageUrl(MAIN_URL)); }

function click(id) { document.getElementById(id)?.click(); }
function ensureInventedDemo() {
  if (document.querySelector('#resourceRows tr[data-record-id]')) return;
  const demo=document.getElementById('demoButton'); if (demo && !demo.hidden) demo.click();
}
function clickFirst(selector) { const node=document.querySelector(selector); if (node) node.click(); return node; }
function runAction(action) {
  if (action === 'closeDetail') click('detailClose');
  if (action === 'resources') { click('detailClose'); click('resourceTab'); }
  if (action === 'resourceList') { click('resourceTab'); ensureInventedDemo(); if (document.getElementById('detailPanel')?.getAttribute('aria-hidden') !== 'false') clickFirst('#resourceRows tr[data-record-id]'); }
  if (action === 'bulk') { click('detailClose'); click('resourceTab'); const toggle=document.getElementById('bulkToggle'); if (toggle?.getAttribute('aria-expanded') !== 'true') toggle.click(); }
  if (action === 'neris') { click('detailClose'); click('nerisTab'); }
  if (action === 'nerisFilters') { click('detailClose'); click('nerisTab'); const toggle=document.getElementById('nerisFiltersToggle'); if (toggle?.getAttribute('aria-expanded') !== 'true') toggle.click(); }
  if (action === 'firstCandidate') { click('nerisTab'); clickFirst('#nerisCandidateList .neris-candidate'); }
  if (action === 'facilities') { click('detailClose'); click('facilityTab'); }
  if (action === 'facilityList') { click('facilityTab'); ensureInventedDemo(); if (document.getElementById('detailPanel')?.getAttribute('aria-hidden') !== 'false') clickFirst('#facilityRows tr[data-record-id]'); }
  if (['settingsTab','configurationTab','helpTab','videoTab'].includes(action)) click(action);
}

function navigateToStep(index) { const step=steps[index]; writeState({active:true,index}); location.assign(appPageUrl(step.page === 'main' ? MAIN_URL : SETTINGS_URL)); }
function resolveTarget(target) { const selectors=Array.isArray(target)?target:[target]; for (const selector of selectors) { const node=document.querySelector(selector); if (node) return node; } return null; }

export function initializeGuidedTour({page}) {
  const state=readState(); if(!state)return null;
  let index=Math.max(0,Math.min(steps.length-1,Number(state.index)||0));
  if(steps[index].page!==page){navigateToStep(index);return null;}
  document.getElementById('guidedTour')?.remove(); document.body.classList.add('guided-tour-active');
  const root=document.createElement('section'); root.id='guidedTour'; root.className='guided-tour'; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','false'); root.setAttribute('aria-labelledby','guidedTourTitle');
  const progress=document.createElement('p'); progress.className='guided-tour__progress';
  const title=document.createElement('h2'); title.id='guidedTourTitle';
  const copy=document.createElement('p'); copy.className='guided-tour__copy';
  const hint=document.createElement('p'); hint.className='guided-tour__hint'; hint.textContent='Cyan and white outline = current control';
  const controls=document.createElement('div'); controls.className='guided-tour__controls';
  const exit=document.createElement('button'); exit.type='button'; exit.className='btn btn-quiet'; exit.textContent='Exit tour';
  const back=document.createElement('button'); back.type='button'; back.className='btn btn-quiet'; back.textContent='Back';
  const next=document.createElement('button'); next.type='button'; next.className='btn btn-primary';
  controls.append(exit,back,next); root.append(progress,title,copy,hint,controls); document.body.append(root);
  let highlighted=null;
  const cleanupHighlight=()=>{if(highlighted){highlighted.classList.remove('guided-tour-target');highlighted=null;}};
  const render=()=>{
    const step=steps[index]; if(step.page!==page){navigateToStep(index);return;}
    cleanupHighlight(); runAction(step.action);
    progress.textContent=`Guided tour · Step ${index+1} of ${steps.length}`; title.textContent=step.title; copy.textContent=step.text; back.disabled=index===0; next.textContent=index===steps.length-1?'Finish':'Next';
    highlighted=resolveTarget(step.target); if(highlighted){highlighted.classList.add('guided-tour-target');highlighted.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});}
    writeState({active:true,index}); setTimeout(()=>next.focus(),180);
  };
  const stop=()=>{cleanupHighlight();clearState();document.body.classList.remove('guided-tour-active');root.remove();};
  exit.addEventListener('click',stop); back.addEventListener('click',()=>{if(index>0){index--;render();}}); next.addEventListener('click',()=>{if(index===steps.length-1){stop();return;}index++;render();});
  const keydown=event=>{if(!document.getElementById('guidedTour')){window.removeEventListener('keydown',keydown);return;}if(event.key==='Escape')exit.click();if(event.key==='ArrowRight'&&event.altKey)next.click();if(event.key==='ArrowLeft'&&event.altKey)back.click();};
  window.addEventListener('keydown',keydown); render();
  return {stop,next:()=>next.click(),back:()=>back.click()};
}
