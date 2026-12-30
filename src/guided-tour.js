import { appPageUrl } from "./teams-child.js";
import { GUIDED_TOUR_TARGET_WAIT_MS, waitForTarget } from "./guided-tour-target.js";

const STORAGE_KEY = 'asset-management-guided-tour-v1';
const MAIN_URL = './index.html?tour=1';
const SETTINGS_URL = './settings.html?tour=1#demo-video-guide';

const brandingCardTarget = () => [...document.querySelectorAll('#settingsPanel details')]
  .find(card => card.querySelector('summary')?.textContent.trim() === 'Agency branding');

export const guidedTourSteps = [
  { page:'main', chapter:'Context & safeguards', video:'00:00', target:'.brand', title:'Welcome and demonstration boundary', text:'The video begins with the source and Asset Tracking and Inventory Systems context. This interactive tour demonstrates the current app without saving edits, opening a file picker, generating a report, geocoding, solving routes, or consuming credits. All operational, billable, and commit actions remain manual and operator-triggered.' },
  { page:'main', chapter:'Workspace', video:'01:30', target:'.operational-nav', title:'Application navigation', text:'Inventory map keeps you in Asset Management, Resource Request opens its companion workflow, and the gear opens Settings, Configuration, Help & How-to, and Demo & Tour.' },
  { page:'main', chapter:'Workspace', video:'01:30', target:'.tabs', title:'Inventory and map workspace', text:'The workspace pairs the inventory list with the CONUS map. Resources, NERIS, and Resource Facilities provide focused views without leaving the map context.' },
  { page:'main', chapter:'Workspace', video:'02:00', target:'.header-report-group', title:'Reports menu', text:'The Reports menu offers filtered PDF outputs. The tour only points out the menu; report generation remains an explicit operator action.' },
  { page:'main', chapter:'Resources', video:'02:30', target:['#resourceRows tr[data-record-id]','#resourceRows'], title:'Resources list', text:'Resources presents inventory cards with category, department, facility, quantity, status, and source. The tour may use an already-present record or a clearly labeled invented demo record.', action:'resourceList' },
  { page:'main', chapter:'Resources', video:'03:00', target:['#detailPanel[aria-hidden="false"]','#detailPanel'], title:'Selected resource detail', text:'Selecting a list item opens its detail drawer. Review record and location fields here; nothing is saved unless an authorized operator later chooses an explicit edit and Save action.', action:'resourceList' },
  { page:'main', chapter:'Resources', video:'03:30', target:'.map-panel', title:'List, map, and popup linkage', text:'The selected record stays linked across its list card, map feature, and popup. When geometry exists, the app navigates to it while retaining the prior viewpoint for restoration.' },
  { page:'main', chapter:'Resources', video:'04:00', target:['#detailPanel[aria-hidden="false"]','.map-panel'], title:'Fields and related map context', text:'Use the drawer and surrounding map to understand the selected asset in context. Editing, location lookup, and persistence are outside this demonstration and remain capability-gated operator actions.' },
  { page:'main', chapter:'Facilities', video:'05:00', target:['#facilityRows tr[data-record-id]','#facilityRows'], title:'Resource Facilities list', text:'Resource Facilities shows facility records and current resource-assignment summaries. The tour selects an existing or invented demo facility only.', action:'facilityList' },
  { page:'main', chapter:'Facilities', video:'05:30', target:['#detailPanel[aria-hidden="false"]','#detailPanel'], title:'Selected facility detail', text:'Facility selection links the list, detail drawer, address, available-resource summary, geometry, and popup. Add, update, remove, and reassignment remain explicit permission-gated operations.', action:'facilityList' },
  { page:'main', chapter:'Filter & navigate', video:'06:30', target:'#bulkToggle', title:'Filters and bulk assignment controls', text:'Expand Bulk facility assignment to search and filter by source, facility, city, and ZIP. Assignment is a preview until an authorized operator deliberately selects valid records, a facility, and Apply.', action:'bulk' },
  { page:'main', chapter:'Filter & navigate', video:'07:00', target:['#resourceRows tr[data-record-id]','#resourceRows'], title:'Filtered list and map linkage', text:'The shown Resources and mapped context respond together to the active filters. Selecting a visible row still links its drawer and map feature; this tour does not apply a facility assignment.', action:'resources' },
  { page:'main', chapter:'Filter & navigate', video:'07:30', target:'.map-panel', title:'Map navigation', text:'Use search, zoom, home, basemaps, layers, legend, and bookmarks to navigate. The tour highlights the map but does not pan or run a service operation for you.', action:'closeDetail' },
  { page:'main', chapter:'Reference', target:'#nerisTab', title:'NERIS read-only reference', text:'NERIS is a current-app read-only mutual-aid reference. At a high level, an operator can set an origin, choose apparatus and rings, and start discovery. This tour does not geocode, solve routes, select candidates, write to NERIS, or add NERIS apparatus to editable Resources.', action:'neris' },
  { page:'main', chapter:'Settings & import', video:'08:00', target:'#settingsLink', title:'Open Settings & Help', text:'The video returns to navigation before import. Next, the tour continues on Settings; its position is stored only in this browser so it can resume across the page change.', action:'closeDetail' },
  { page:'settings', chapter:'Settings & import', video:'08:00', target:'.settings-tabs', title:'Settings sections', text:'Settings contains browser-local import and presentation controls. Configuration holds public connection settings, Help & How-to is the operating guide, and Demo & Tour contains this walkthrough and the hosted video.', action:'settingsTab' },
  { page:'settings', chapter:'Settings & import', video:'08:30', target:['#settingsCsvFile','#settingsImportForm'], title:'Choose a CSV', text:'An operator may choose a local CSV to begin import. The tour never opens the file picker or stages a file; parsing and review begin only after manual selection.', action:'settingsTab' },
  { page:'settings', chapter:'Settings & import', video:'09:00', target:['#fieldMappingRegion','#settingsImportForm'], title:'Field mapping and preview', text:'After manual file selection, review detected columns, map required fields, and inspect the mapped preview. Staging and any separately confirmed geocoding remain manual; geocoding may consume ArcGIS credits.', action:'settingsTab' },
  { page:'settings', chapter:'Presentation', video:'09:30', target:brandingCardTarget, title:'Presentation and agency branding', text:'Agency branding, labels, symbols, colors, and operator defaults are browser-local presentation controls. Preview carefully; Save & reload is always an explicit operator action.', action:'settingsTab', before:async () => { const target=await waitForTarget(brandingCardTarget); target?.setAttribute('open',''); } },
  { page:'settings', chapter:'Configuration', video:'10:00', target:['#configurationPanel .cfg-card','#configurationTab'], title:'Configuration and connections', text:'Configuration contains public portal, OAuth, Web Map, Feature Service, layer, map, and import settings. It does not accept secrets, and this tour does not save or reconnect anything.', action:'configurationTab' },
  { page:'settings', chapter:'Guidance', video:'10:30', target:['#helpPanel .help-nav','#helpTab'], title:'Help & How-to', text:'Help documents navigation, inventory, NERIS, filtering, editing boundaries, reports, imports, locations, settings, PDF behavior, safeguards, and troubleshooting.', action:'helpTab' },
  { page:'settings', chapter:'Guidance', video:'10:50', target:['#demo-video-guide','#videoTab'], title:'Demo & Tour', text:'Return here to restart the interactive walkthrough or open the SharePoint-hosted Asset Management (Part1) video. Opening the external video is always manual.', action:'videoTab' },
  { page:'settings', chapter:'Complete', video:'11:00', target:['#openInventoryMap','.brand-link'], title:'Tour complete — return to the map', text:'The demonstrated sequence ends back at the main map. Select Finish to close the guide, or use Back to revisit a step. Returning to Inventory map remains your explicit choice.' }
];

const readStoredState = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null; } catch { return null; } };
const readState = () => { const state=readStoredState(); return state?.active ? state : null; };
const writeState = state => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
const updateState = patch => writeState({...readStoredState(),...patch});
const clearState = () => localStorage.removeItem(STORAGE_KEY);

export function startGuidedTour() {
  const launcherId=document.activeElement?.id || 'startInteractiveDemo';
  writeState({active:true,index:0,launcherId});
  location.assign(appPageUrl(MAIN_URL));
}

function click(id) { document.getElementById(id)?.click(); }
function ensureInventedDemo() {
  if (document.querySelector('#resourceRows tr[data-record-id]')) return;
  const demo=document.getElementById('demoButton');
  if (demo && !demo.hidden) demo.click();
}
function clickFirst(selector) { const node=document.querySelector(selector); if (node) node.click(); return node; }

const safeActions = {
  closeDetail: async () => click('detailClose'),
  resources: async () => { click('detailClose'); click('resourceTab'); },
  resourceList: async () => { click('resourceTab'); ensureInventedDemo(); if (document.getElementById('detailPanel')?.getAttribute('aria-hidden') !== 'false') clickFirst('#resourceRows tr[data-record-id]'); },
  bulk: async () => { click('detailClose'); click('resourceTab'); const toggle=document.getElementById('bulkToggle'); if (toggle?.getAttribute('aria-expanded') !== 'true') toggle.click(); },
  neris: async () => { click('detailClose'); click('nerisTab'); },
  facilityList: async () => { click('facilityTab'); ensureInventedDemo(); if (document.getElementById('detailPanel')?.getAttribute('aria-hidden') !== 'false') clickFirst('#facilityRows tr[data-record-id]'); },
  settingsTab: async () => click('settingsTab'),
  configurationTab: async () => click('configurationTab'),
  helpTab: async () => click('helpTab'),
  videoTab: async () => click('videoTab')
};

async function runHook(hook, context={}) {
  if (!hook) return;
  const action=typeof hook === 'string' ? safeActions[hook] : hook;
  if (typeof action === 'function') await action(context);
}

function navigateToStep(index) {
  const step=guidedTourSteps[index];
  updateState({active:true,index});
  location.assign(appPageUrl(step.page === 'main' ? MAIN_URL : SETTINGS_URL));
}

export function initializeGuidedTour({page}) {
  const state=readState(); if(!state)return null;
  let index=Math.max(0,Math.min(guidedTourSteps.length-1,Number(state.index)||0));
  if(guidedTourSteps[index].page!==page){navigateToStep(index);return null;}
  document.getElementById('guidedTour')?.remove(); document.body.classList.add('guided-tour-active');
  const root=document.createElement('section'); root.id='guidedTour'; root.className='guided-tour'; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','false'); root.setAttribute('aria-labelledby','guidedTourTitle');
  const progress=document.createElement('p'); progress.className='guided-tour__progress';
  const video=document.createElement('p'); video.className='guided-tour__video';
  const title=document.createElement('h2'); title.id='guidedTourTitle';
  const copy=document.createElement('p'); copy.className='guided-tour__copy';
  const hint=document.createElement('p'); hint.className='guided-tour__hint'; hint.setAttribute('aria-live','polite');
  const controls=document.createElement('div'); controls.className='guided-tour__controls';
  const exit=document.createElement('button'); exit.type='button'; exit.className='btn btn-quiet'; exit.textContent='Exit tour';
  const back=document.createElement('button'); back.type='button'; back.className='btn btn-quiet'; back.textContent='Back';
  const next=document.createElement('button'); next.type='button'; next.className='btn btn-primary';
  controls.append(exit,back,next); root.append(progress,video,title,copy,hint,controls); document.body.append(root);
  let highlighted=null; let renderVersion=0;
  const cleanupHighlight=()=>{if(highlighted){highlighted.classList.remove('guided-tour-target');highlighted=null;}};
  const render=async()=>{
    const version=++renderVersion;
    const step=guidedTourSteps[index]; if(step.page!==page){navigateToStep(index);return;}
    cleanupHighlight();
    progress.textContent=`${step.chapter} · Step ${index+1} of ${guidedTourSteps.length}`;
    video.textContent=step.video ? `Video reference · ${step.video}` : '';
    video.hidden=!step.video;
    title.textContent=step.title; copy.textContent=step.text; back.disabled=index===0; next.textContent=index===guidedTourSteps.length-1?'Finish':'Next';
    hint.textContent='Preparing highlighted control…';
    await runHook(step.action,{step,index});
    await runHook(step.before,{step,index});
    const target=await waitForTarget(step.target,{timeoutMs:GUIDED_TOUR_TARGET_WAIT_MS});
    if(version!==renderVersion)return;
    highlighted=target;
    if(highlighted){
      highlighted.classList.add('guided-tour-target');
      const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      highlighted.scrollIntoView({behavior:reduced?'auto':'smooth',block:'center',inline:'nearest'});
      hint.textContent='Cyan and white outline = current control';
    } else {
      hint.textContent='This control is not available in the current data or layout. You can continue safely.';
    }
    updateState({active:true,index});
    setTimeout(()=>{if(version===renderVersion)next.focus();},180);
  };
  const stop=()=>{
    renderVersion++; cleanupHighlight();
    const launcherId=readStoredState()?.launcherId;
    clearState(); document.body.classList.remove('guided-tour-active'); root.remove(); window.removeEventListener('keydown',keydown);
    const restore=document.getElementById(launcherId) || document.getElementById('startInteractiveDemo') || document.getElementById('settingsLink');
    restore?.focus();
  };
  exit.addEventListener('click',stop);
  back.addEventListener('click',()=>{if(index>0){index--;void render();}});
  next.addEventListener('click',()=>{if(index===guidedTourSteps.length-1){stop();return;}index++;void render();});
  const keydown=event=>{
    if(!document.getElementById('guidedTour')){window.removeEventListener('keydown',keydown);return;}
    if(event.key==='Escape'){event.preventDefault();exit.click();}
    if(event.key==='ArrowRight'&&event.altKey){event.preventDefault();next.click();}
    if(event.key==='ArrowLeft'&&event.altKey){event.preventDefault();back.click();}
  };
  window.addEventListener('keydown',keydown); void render();
  return {stop,next:()=>next.click(),back:()=>back.click()};
}
