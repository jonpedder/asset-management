const STORAGE_KEY = 'asset-management-guided-tour-v1';
const MAIN_URL = './index.html?tour=1';
const SETTINGS_URL = './settings.html?tour=1#demo-video-guide';

const steps = [
  { page:'main', target:'.brand', title:'Welcome to Asset Management', text:'This guided walkthrough explains the complete inventory, map, NERIS, reporting, request, and settings workflow. It does not save edits, geocode locations, run routes, or consume credits.' },
  { page:'main', target:'.operational-nav', title:'Application navigation', text:'Inventory map keeps you in this app. Resource Request opens the companion request workflow in a new tab. The gear opens Settings, Configuration, Help & How-to, and this guided tour.' },
  { page:'main', target:'.header-report-group', title:'Reports', text:'Choose a report, then PDF. Reports use the active Resource filters and can include summaries, facility resources, available resources, and inventory gap analysis.' },
  { page:'main', target:'.tabs', title:'Inventory workspaces', text:'Use Resources for inventory, NERIS for read-only mutual-aid discovery, and Resource Facilities for facility records and their assigned resources.' },
  { page:'main', target:'#resourceTab', title:'Resources', text:'Resource cards show category, department, facility, quantity, status, and source. Select a row for details or use checkboxes for explicit bulk facility assignment.', action:'resources' },
  { page:'main', target:'#bulkToggle', title:'Filters and bulk assignment', text:'Expand this control to search and filter Resources by source, facility, city, and ZIP. Selected assets can be assigned to a validated facility only after the explicit Apply action.', action:'bulk' },
  { page:'main', target:'.map-panel', title:'Operational map', text:'The map shows resources, facilities, imported previews, NERIS references, and discovery context. Native controls provide search, zoom, home, basemaps, layers, legend, and bookmarks.' },
  { page:'main', target:'#nerisTab', title:'NERIS discovery', text:'Set an address, ZIP, or My Location; choose rings; optionally choose apparatus types; then select Discover. Leaving apparatus types empty shows all stations inside the outermost ring.', action:'neris' },
  { page:'main', target:'#nerisFiltersToggle', title:'NERIS filter visibility', text:'Discovery filters collapse after results load so the candidate list has more room. Use + to expand the filters and − to collapse them.', action:'nerisFilters' },
  { page:'main', target:'#nerisCandidateList', title:'NERIS results and popups', text:'Candidates are ranked by routed travel when available and straight-line fallback otherwise. Popups include department contact, grouped equipment, operational cautions, and a complete printable PDF.' },
  { page:'main', target:'#facilityTab', title:'Resource Facilities', text:'Facilities support browsing, resource summaries, and permission-gated add, update, and confirmed remove actions. Removing a facility never deletes or reassigns resources.', action:'facilities' },
  { page:'main', target:'#settingsLink', title:'Continue to Settings', text:'Next, the walkthrough moves to Settings. Your current tour position is stored only in this browser so the tour can continue across the page change.' },
  { page:'settings', target:'.settings-tabs', title:'Settings sections', text:'Settings contains browser-local presentation and import tools. Configuration contains public connection settings. Help & How-to is the complete operating guide. Demo & Tour contains this walkthrough and the demonstration video.', action:'settingsTab' },
  { page:'settings', target:'#settingsImportForm', title:'CSV import workflow', text:'Choose a CSV, review the detected header and field mapping, inspect the preview, then stage normalized rows. Geocoding requires separate operator approval and an ArcGIS-credit warning.', action:'settingsTab' },
  { page:'settings', target:'#configurationTab', title:'Configuration', text:'Public portal, OAuth, Web Map, Feature Service, layer, map, and import settings can be overridden locally. Secrets are never accepted. NERIS and header destinations remain deployment-managed.', action:'configurationTab' },
  { page:'settings', target:'#helpTab', title:'Help & How-to', text:'The operating guide documents navigation, inventory, NERIS, filters, editing, reports, imports, locations, settings, PDF behavior, and troubleshooting. It can be downloaded as a branded PDF.', action:'helpTab' },
  { page:'settings', target:'#videoTab', title:'Demo and guided tour', text:'Return here whenever you want to restart the guided walkthrough or open the hosted demonstration video.', action:'videoTab' },
  { page:'settings', target:'#startInteractiveDemo', title:'Walkthrough complete', text:'You have reached the end of the interactive workflow tour. Select Finish to close the guide, or Back to revisit any step.' }
];

const readState = () => {
  try { const state = JSON.parse(localStorage.getItem(STORAGE_KEY)); return state?.active ? state : null; } catch { return null; }
};
const writeState = state => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
const clearState = () => localStorage.removeItem(STORAGE_KEY);

export function startGuidedTour() {
  writeState({ active:true, index:0 });
  location.assign(MAIN_URL);
}

function runAction(action) {
  const click = id => document.getElementById(id)?.click();
  if (action === 'resources') click('resourceTab');
  if (action === 'bulk') { click('resourceTab'); const toggle=document.getElementById('bulkToggle'); if (toggle?.getAttribute('aria-expanded') !== 'true') toggle.click(); }
  if (action === 'neris') click('nerisTab');
  if (action === 'nerisFilters') { click('nerisTab'); const toggle=document.getElementById('nerisFiltersToggle'); if (toggle?.getAttribute('aria-expanded') !== 'true') toggle.click(); }
  if (action === 'facilities') click('facilityTab');
  if (action === 'settingsTab' || action === 'configurationTab' || action === 'helpTab' || action === 'videoTab') click(action);
}

function navigateToStep(index) {
  const step = steps[index]; writeState({ active:true, index });
  location.assign(step.page === 'main' ? MAIN_URL : SETTINGS_URL);
}

export function initializeGuidedTour({ page }) {
  const state = readState();
  if (!state) return null;
  let index = Math.max(0, Math.min(steps.length - 1, Number(state.index) || 0));
  if (steps[index].page !== page) { navigateToStep(index); return null; }

  document.getElementById('guidedTour')?.remove();
  const root=document.createElement('section'); root.id='guidedTour'; root.className='guided-tour'; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','false'); root.setAttribute('aria-labelledby','guidedTourTitle');
  const progress=document.createElement('p'); progress.className='guided-tour__progress';
  const title=document.createElement('h2'); title.id='guidedTourTitle';
  const copy=document.createElement('p'); copy.className='guided-tour__copy';
  const controls=document.createElement('div'); controls.className='guided-tour__controls';
  const exit=document.createElement('button'); exit.type='button'; exit.className='btn btn-quiet'; exit.textContent='Exit tour';
  const back=document.createElement('button'); back.type='button'; back.className='btn btn-quiet'; back.textContent='Back';
  const next=document.createElement('button'); next.type='button'; next.className='btn btn-primary';
  controls.append(exit,back,next); root.append(progress,title,copy,controls); document.body.append(root);
  let highlighted=null;

  const cleanupHighlight=()=>{ if(highlighted){highlighted.classList.remove('guided-tour-target'); highlighted=null;} };
  const render=()=>{
    const step=steps[index];
    if(step.page!==page){navigateToStep(index);return;}
    cleanupHighlight(); runAction(step.action);
    progress.textContent=`Guided tour · Step ${index+1} of ${steps.length}`; title.textContent=step.title; copy.textContent=step.text; back.disabled=index===0; next.textContent=index===steps.length-1?'Finish':'Next';
    highlighted=document.querySelector(step.target);
    if(highlighted){highlighted.classList.add('guided-tour-target'); highlighted.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});}
    writeState({active:true,index}); setTimeout(()=>next.focus(),180);
  };
  exit.addEventListener('click',()=>{cleanupHighlight();clearState();root.remove();});
  back.addEventListener('click',()=>{if(index>0){index--;render();}});
  next.addEventListener('click',()=>{if(index===steps.length-1){cleanupHighlight();clearState();root.remove();return;}index++;render();});
  const keydown=event=>{if(!document.getElementById('guidedTour')){window.removeEventListener('keydown',keydown);return;}if(event.key==='Escape')exit.click();if(event.key==='ArrowRight'&&event.altKey)next.click();if(event.key==='ArrowLeft'&&event.altKey)back.click();};
  window.addEventListener('keydown',keydown); render();
  return { stop:()=>exit.click(), next:()=>next.click(), back:()=>back.click() };
}
