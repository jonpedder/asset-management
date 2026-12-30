import { appPageUrl } from "./teams-child.js";
import { GUIDED_TOUR_TARGET_WAIT_MS, waitForTarget } from "./guided-tour-target.js";
import { cancelGuidedTourNarration, createGuidedTourNarration } from "./guided-tour-narration.js";

const STORAGE_KEY = 'asset-management-guided-tour-v1';
const MAIN_URL = './index.html?tour=1';
const SETTINGS_URL = './settings.html?tour=1#demo-video-guide';

const brandingCardTarget = () => [...document.querySelectorAll('#settingsPanel details')]
  .find(card => card.querySelector('summary')?.textContent.trim() === 'Agency branding');

export const guidedTourSteps = [
  { page:'main', chapter:'Context & safeguards', video:'00:00', target:'.brand', title:'Welcome and demonstration boundary', text:'The video begins with the source and Asset Tracking and Inventory Systems context. This interactive tour demonstrates the current app without saving edits, opening a file picker, generating a report, geocoding, solving routes, or consuming credits. All operational, billable, and commit actions remain manual and operator-triggered.', narration:"Welcome. This tour shows how Asset Management supports inventory work without changing data. Saving, reporting, location services, and other operational actions stay in your hands." },
  { page:'main', chapter:'Workspace', video:'01:30', target:'.operational-nav', title:'Application navigation', text:'Inventory map keeps you in Asset Management, Resource Request opens its companion workflow, and the gear opens Settings, Configuration, Help & How-to, and Demo & Tour.', narration:"Use the main navigation to stay with inventory, open the related resource-request workflow, or reach settings and help. We'll remain inside the safe guided experience." },
  { page:'main', chapter:'Workspace', video:'01:30', target:'.tabs', title:'Inventory and map workspace', text:'The workspace pairs the inventory list with the CONUS map. Resources, NERIS, and Resource Facilities provide focused views without leaving the map context.', narration:"The inventory list and map work together. Switch among resources, reference information, and facilities while keeping the same geographic context." },
  { page:'main', chapter:'Workspace', video:'02:00', target:'.header-report-group', title:'Reports menu', text:'The Reports menu offers filtered PDF outputs. The tour only points out the menu; report generation remains an explicit operator action.', narration:"Reports create filtered PDF outputs when you choose one. This tour only identifies the menu, so nothing is generated automatically." },
  { page:'main', chapter:'Resources', video:'02:30', target:['#resourceRows tr[data-record-id]','#resourceRows'], title:'Resources list', text:'Resources presents inventory cards with category, department, facility, quantity, status, and source. The tour may use an already-present record or a clearly labeled invented demo record.', narration:"Start with the Resources list. Each card summarizes the asset's category, department, facility, quantity, status, and source so you can scan the inventory quickly.", action:'resourceList' },
  { page:'main', chapter:'Resources', video:'03:00', target:['#detailPanel[aria-hidden="false"]','#detailPanel'], title:'Selected resource detail', text:'Selecting a list item opens its detail drawer. Review record and location fields here; nothing is saved unless an authorized operator later chooses an explicit edit and Save action.', narration:"Select a resource to review its details and location. The drawer is for inspection here; an authorized operator must deliberately choose Edit and Save to change anything.", action:'resourceList' },
  { page:'main', chapter:'Resources', video:'03:30', target:'.map-panel', title:'List, map, and popup linkage', text:'The selected record stays linked across its list card, map feature, and popup. When geometry exists, the app navigates to it while retaining the prior viewpoint for restoration.', narration:"The selected resource stays connected across the list, map, and popup. If it has a location, the map can move to it and later restore your previous view." },
  { page:'main', chapter:'Resources', video:'04:00', target:['#detailPanel[aria-hidden="false"]','.map-panel'], title:'Fields and related map context', text:'Use the drawer and surrounding map to understand the selected asset in context. Editing, location lookup, and persistence are outside this demonstration and remain capability-gated operator actions.', narration:"Use the detail drawer with the map to understand this asset in context. Editing and location lookup remain separate, permission-aware actions outside the tour." },
  { page:'main', chapter:'Facilities', video:'05:00', target:['#facilityRows tr[data-record-id]','#facilityRows'], title:'Resource Facilities list', text:'Resource Facilities shows facility records and current resource-assignment summaries. The tour selects an existing or invented demo facility only.', narration:"The Facilities view combines facility records with a summary of currently assigned resources. The tour may select an existing facility or a clearly marked demo record.", action:'facilityList' },
  { page:'main', chapter:'Facilities', video:'05:30', target:['#detailPanel[aria-hidden="false"]','#detailPanel'], title:'Selected facility detail', text:'Facility selection links the list, detail drawer, address, available-resource summary, geometry, and popup. Add, update, remove, and reassignment remain explicit permission-gated operations.', narration:"A facility selection links its list entry, address, resource summary, map feature, and popup. Reassigning resources or changing the facility still requires an explicit authorized action.", action:'facilityList' },
  { page:'main', chapter:'Filter & navigate', video:'06:30', target:'#bulkToggle', title:'Filters and bulk assignment controls', text:'Expand Bulk facility assignment to search and filter by source, facility, city, and ZIP. Assignment is a preview until an authorized operator deliberately selects valid records, a facility, and Apply.', narration:"Expand bulk assignment to search and filter resources before reviewing a possible facility assignment. Nothing is applied until an authorized operator makes valid selections and confirms the change.", action:'bulk' },
  { page:'main', chapter:'Filter & navigate', video:'07:00', target:['#resourceRows tr[data-record-id]','#resourceRows'], title:'Filtered list and map linkage', text:'The shown Resources and mapped context respond together to the active filters. Selecting a visible row still links its drawer and map feature; this tour does not apply a facility assignment.', narration:"Filters update the visible resource list and its mapped context together. You can inspect a filtered record, but this tour won't apply a facility assignment.", action:'resources' },
  { page:'main', chapter:'Filter & navigate', video:'07:30', target:'.map-panel', title:'Map navigation', text:'Use search, zoom, home, basemaps, layers, legend, and bookmarks to navigate. The tour highlights the map but does not pan or run a service operation for you.', narration:"Use the map's search, zoom, home, basemap, layer, legend, and bookmark tools when you need them. The tour points to the workspace without running a service operation.", action:'closeDetail' },
  { page:'main', chapter:'Reference', target:'#nerisTab', title:'NERIS read-only reference', text:'NERIS is a current-app read-only mutual-aid reference. At a high level, an operator can set an origin, choose apparatus and rings, and start discovery. This tour does not geocode, solve routes, select candidates, write to NERIS, or add NERIS apparatus to editable Resources.', narration:"The NERIS view is a read-only mutual-aid reference. Operators can define an origin and discovery choices, but this tour won't geocode, route, select candidates, or write records.", action:'neris' },
  { page:'main', chapter:'Settings & import', video:'08:00', target:'#settingsLink', title:'Open Settings & Help', text:'The video returns to navigation before import. Next, the tour continues on Settings; its position is stored only in this browser so it can resume across the page change.', narration:"Next we'll continue in Settings and Help. The tour stores only its position in this browser so the same step can resume after the page changes.", action:'closeDetail' },
  { page:'settings', chapter:'Settings & import', video:'08:00', target:'.settings-tabs', title:'Settings sections', text:'Settings contains browser-local import and presentation controls. Configuration holds public connection settings, Help & How-to is the operating guide, and Demo & Tour contains this walkthrough and the hosted video.', narration:"Settings organizes local import and presentation controls, public connection configuration, operating guidance, and the demo area. We'll review each section without saving changes.", action:'settingsTab' },
  { page:'settings', chapter:'Settings & import', video:'08:30', target:['#settingsCsvFile','#settingsImportForm'], title:'Choose a CSV', text:'An operator may choose a local CSV to begin import. The tour never opens the file picker or stages a file; parsing and review begin only after manual selection.', narration:"An operator can choose a local CSV to begin an import. The tour won't open the file picker or stage a file, so your local data remains untouched.", action:'settingsTab' },
  { page:'settings', chapter:'Settings & import', video:'09:00', target:['#fieldMappingRegion','#settingsImportForm'], title:'Field mapping and preview', text:'After manual file selection, review detected columns, map required fields, and inspect the mapped preview. Staging and any separately confirmed geocoding remain manual; geocoding may consume ArcGIS credits.', narration:"After a file is chosen manually, map the required columns and inspect the preview before staging. Any optional geocoding is also a separate confirmation because it may use credits.", action:'settingsTab' },
  { page:'settings', chapter:'Presentation', video:'09:30', target:brandingCardTarget, title:'Presentation and agency branding', text:'Agency branding, labels, symbols, colors, and operator defaults are browser-local presentation controls. Preview carefully; Save & reload is always an explicit operator action.', narration:"Presentation controls adjust agency branding, labels, symbols, colors, and operator defaults in this browser. Preview first, then save and reload only when you intend to apply changes.", action:'settingsTab', before:async () => { const target=await waitForTarget(brandingCardTarget); target?.setAttribute('open',''); } },
  { page:'settings', chapter:'Configuration', video:'10:00', target:['#configurationPanel .cfg-card','#configurationTab'], title:'Configuration and connections', text:'Configuration contains public portal, OAuth, Web Map, Feature Service, layer, map, and import settings. It does not accept secrets, and this tour does not save or reconnect anything.', narration:"Configuration holds public portal, map, service, layer, and import settings. It isn't a place for secrets, and the tour won't save settings or reconnect services.", action:'configurationTab' },
  { page:'settings', chapter:'Guidance', video:'10:30', target:['#helpPanel .help-nav','#helpTab'], title:'Help & How-to', text:'Help documents navigation, inventory, NERIS, filtering, editing boundaries, reports, imports, locations, settings, PDF behavior, safeguards, and troubleshooting.', narration:"Help and How-to explains daily navigation, inventory work, reference tools, filtering, reports, imports, safeguards, and troubleshooting. All guidance remains available as visible text without narration.", action:'helpTab' },
  { page:'settings', chapter:'Guidance', video:'10:50', target:['#demo-video-guide','#videoTab'], title:'Demo & Tour', text:'Return here to restart the interactive walkthrough or open the SharePoint-hosted Asset Management (Part1) video. Opening the external video is always manual.', narration:"Return to Demo and Tour whenever you'd like to restart this walkthrough or open the hosted reference video. Opening that external video is always your choice.", action:'videoTab' },
  { page:'settings', chapter:'Complete', video:'11:00', target:['#openInventoryMap','.brand-link'], title:'Tour complete — return to the map', text:'The demonstrated sequence ends back at the main map. Select Finish to close the guide, or use Back to revisit a step. Returning to Inventory map remains your explicit choice.', narration:"You've reached the end of the guided sequence. Finish to close the tour, go Back to review a step, or return to the inventory map when you're ready." }
];

const readStoredState = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null; } catch { return null; } };
const readState = () => { const state=readStoredState(); return state?.active ? state : null; };
const writeState = state => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
const updateState = patch => writeState({...readStoredState(),...patch});
const clearState = () => localStorage.removeItem(STORAGE_KEY);

export function startGuidedTour() {
  cancelGuidedTourNarration();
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

function navigateToStep(index, narration) {
  narration?.cancel();
  cancelGuidedTourNarration();
  const step=guidedTourSteps[index];
  updateState({active:true,index});
  location.assign(appPageUrl(step.page === 'main' ? MAIN_URL : SETTINGS_URL));
}

export function initializeGuidedTour({page}) {
  const state=readState(); if(!state)return null;
  let index=Math.max(0,Math.min(guidedTourSteps.length-1,Number(state.index)||0));
  const narration=createGuidedTourNarration();
  if(guidedTourSteps[index].page!==page){narration.destroy();navigateToStep(index);return null;}
  document.getElementById('guidedTour')?.remove(); document.body.classList.add('guided-tour-active');
  const root=document.createElement('section'); root.id='guidedTour'; root.className='guided-tour'; root.setAttribute('role','dialog'); root.setAttribute('aria-modal','false'); root.setAttribute('aria-labelledby','guidedTourTitle');
  const progress=document.createElement('p'); progress.className='guided-tour__progress';
  const video=document.createElement('p'); video.className='guided-tour__video';
  const title=document.createElement('h2'); title.id='guidedTourTitle';
  const copy=document.createElement('p'); copy.className='guided-tour__copy';
  const hint=document.createElement('p'); hint.className='guided-tour__hint'; hint.setAttribute('aria-live','polite');
  const narrationRegion=document.createElement('div'); narrationRegion.className='guided-tour__narration'; narrationRegion.setAttribute('aria-label','Spoken narration controls');
  const narrationRow=document.createElement('div'); narrationRow.className='guided-tour__narration-row';
  const narrationToggle=document.createElement('button'); narrationToggle.type='button'; narrationToggle.className='btn btn-quiet guided-tour__narration-toggle';
  const replay=document.createElement('button'); replay.type='button'; replay.className='btn btn-quiet'; replay.textContent='Replay current step'; replay.setAttribute('aria-label','Replay narration for the current tour step');
  const voiceLabel=document.createElement('label'); voiceLabel.className='guided-tour__voice-label'; voiceLabel.textContent='Voice';
  const voiceSelect=document.createElement('select'); voiceSelect.className='guided-tour__voice-select'; voiceSelect.setAttribute('aria-label','Narration voice'); voiceLabel.append(voiceSelect);
  const preview=document.createElement('button'); preview.type='button'; preview.className='btn btn-quiet'; preview.textContent='Preview voice';
  const narrationStatus=document.createElement('p'); narrationStatus.className='guided-tour__narration-status'; narrationStatus.setAttribute('role','status'); narrationStatus.setAttribute('aria-live','polite');
  narrationRow.append(narrationToggle,replay); narrationRegion.append(narrationRow,voiceLabel,preview,narrationStatus);
  const controls=document.createElement('div'); controls.className='guided-tour__controls';
  const exit=document.createElement('button'); exit.type='button'; exit.className='btn btn-quiet'; exit.textContent='Exit tour';
  const back=document.createElement('button'); back.type='button'; back.className='btn btn-quiet'; back.textContent='Back';
  const next=document.createElement('button'); next.type='button'; next.className='btn btn-primary';
  controls.append(exit,back,next); root.append(progress,video,title,copy,hint,narrationRegion,controls); document.body.append(root);
  let highlighted=null; let renderVersion=0; let narrationActivated=false;
  const cleanupHighlight=()=>{if(highlighted){highlighted.classList.remove('guided-tour-target');highlighted=null;}};
  const currentNarration=()=>guidedTourSteps[index].narration || guidedTourSteps[index].title+'. '+guidedTourSteps[index].text;
  const updateNarrationControls=()=>{
    const preferences=narration.getPreferences();
    narrationToggle.textContent=preferences.enabled?'Narration: On':'Narration: Off';
    narrationToggle.setAttribute('aria-pressed',String(preferences.enabled));
    narrationToggle.setAttribute('aria-label',preferences.enabled?'Turn narration off':'Turn narration on');
    replay.disabled=!narration.supported || !preferences.enabled;
    voiceSelect.disabled=!narration.supported;
    preview.disabled=!narration.supported || voiceSelect.options.length===0;
    if(!narration.supported){
      narrationToggle.disabled=true;
      narrationStatus.textContent='Spoken narration is not supported by this browser. All tour instructions remain available on screen.';
    }
  };
  const populateVoices=voices=>{
    const preferences=narration.getPreferences();
    const selected=narration.selectVoice();
    voiceSelect.replaceChildren();
    voices.forEach((voice,voiceIndex)=>{
      const option=document.createElement('option'); option.value=String(voiceIndex); option.textContent=voice.name+' ('+(voice.lang || 'language unavailable')+')';
      option.selected=voice===selected || (voice.name===preferences.voiceName && voice.lang===preferences.language);
      voiceSelect.append(option);
    });
    if(!voices.length){
      const option=document.createElement('option'); option.textContent='No browser voices available'; option.value=''; voiceSelect.append(option);
    }
    updateNarrationControls();
  };
  const unsubscribeVoices=narration.subscribeVoices(populateVoices);
  updateNarrationControls();
  if(narration.supported) narrationStatus.textContent=narration.getPreferences().enabled
    ? 'Narration is on. Select Replay current step if your browser requires another click after page navigation.'
    : 'Narration is off. Turn it on to hear each step; visible instructions stay complete.';
  const render=async({speak=false}={})=>{
    narration.cancel();
    const version=++renderVersion;
    const step=guidedTourSteps[index]; if(step.page!==page){navigateToStep(index,narration);return;}
    cleanupHighlight();
    progress.textContent=step.chapter+' · Step '+(index+1)+' of '+guidedTourSteps.length;
    video.textContent=step.video ? 'Video reference · '+step.video : '';
    video.hidden=!step.video;
    title.textContent=step.title; copy.textContent=step.text; back.disabled=index===0; next.textContent=index===guidedTourSteps.length-1?'Finish':'Next';
    hint.textContent='Preparing highlighted control…';
    if(speak && narrationActivated && narration.getPreferences().enabled){
      narration.speak(currentNarration());
      narrationStatus.textContent='Speaking the current step. You can turn narration off at any time.';
    }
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
  const beforeUnload=()=>narration.cancel();
  window.addEventListener('beforeunload',beforeUnload);
  const stop=()=>{
    renderVersion++; cleanupHighlight(); narration.cancel(); narration.destroy(); unsubscribeVoices();
    const launcherId=readStoredState()?.launcherId;
    clearState(); document.body.classList.remove('guided-tour-active'); root.remove(); window.removeEventListener('keydown',keydown); window.removeEventListener('beforeunload',beforeUnload);
    const restore=document.getElementById(launcherId) || document.getElementById('startInteractiveDemo') || document.getElementById('settingsLink');
    restore?.focus();
  };
  narrationToggle.addEventListener('click',event=>{
    if(event.isTrusted===false)return;
    narration.cancel();
    const enabled=!narration.getPreferences().enabled;
    narration.setEnabled(enabled); narrationActivated=enabled; updateNarrationControls();
    if(enabled){
      narration.speak(currentNarration());
      narrationStatus.textContent='Narration is on and speaking the current step.';
    } else narrationStatus.textContent='Narration is off. Visible instructions remain available.';
  });
  replay.addEventListener('click',event=>{
    if(event.isTrusted===false)return;
    narration.cancel(); narrationActivated=true;
    if(narration.speak(currentNarration())) narrationStatus.textContent='Replaying the current step.';
    else narrationStatus.textContent='Speech could not begin. Try Replay again or continue with the visible instructions.';
  });
  preview.addEventListener('click',event=>{
    if(event.isTrusted===false)return;
    narration.cancel(); narrationActivated=true;
    if(narration.speak('This is the selected voice for Asset Management tour narration.',{force:true})) narrationStatus.textContent='Previewing the selected voice.';
  });
  voiceSelect.addEventListener('change',()=>{
    narration.cancel();
    const voice=narration.getVoices()[Number(voiceSelect.value)];
    if(voice){narration.setPreferences({voiceName:voice.name,language:voice.lang});narrationStatus.textContent='Selected '+voice.name+' ('+voice.lang+'). Select Preview voice to listen.';}
  });
  exit.addEventListener('click',()=>{narration.cancel();stop();});
  back.addEventListener('click',event=>{narration.cancel();if(event.isTrusted!==false)narrationActivated=narration.getPreferences().enabled;if(index>0){index--;void render({speak:true});}});
  next.addEventListener('click',event=>{narration.cancel();if(event.isTrusted!==false)narrationActivated=narration.getPreferences().enabled;if(index===guidedTourSteps.length-1){stop();return;}index++;void render({speak:true});});
  const keydown=event=>{
    if(!document.getElementById('guidedTour')){window.removeEventListener('keydown',keydown);return;}
    if(event.key==='Escape'){event.preventDefault();exit.click();}
    if(event.key==='ArrowRight'&&event.altKey){event.preventDefault();narrationActivated=narration.getPreferences().enabled;next.click();}
    if(event.key==='ArrowLeft'&&event.altKey){event.preventDefault();narrationActivated=narration.getPreferences().enabled;back.click();}
  };
  window.addEventListener('keydown',keydown); void render();
  return {stop,next:()=>next.click(),back:()=>back.click(),replay:()=>replay.click()};
}
