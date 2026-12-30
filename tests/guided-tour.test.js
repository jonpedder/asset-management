import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { waitForTarget } from '../src/guided-tour-target.js';

const root = new URL('../', import.meta.url);

const expectedTitles = [
  'Welcome and demonstration boundary',
  'Application navigation',
  'Inventory and map workspace',
  'Reports menu',
  'Resources list',
  'Selected resource detail',
  'List, map, and popup linkage',
  'Fields and related map context',
  'Resource Facilities list',
  'Selected facility detail',
  'Filters and bulk assignment controls',
  'Filtered list and map linkage',
  'Map navigation',
  'NERIS read-only reference',
  'Open Settings & Help',
  'Settings sections',
  'Choose a CSV',
  'Field mapping and preview',
  'Presentation and agency branding',
  'Configuration and connections',
  'Help & How-to',
  'Demo & Tour',
  'Tour complete — return to the map'
];

test('tour follows the concise video-aligned chapter order', async () => {
  const source = await readFile(new URL('src/guided-tour.js', root), 'utf8');
  const titles=[...source.matchAll(/title:'([^']+)'/g)].map(match => match[1]);
  const timestamps=[...source.matchAll(/video:'([^']+)'/g)].map(match => match[1]);
  assert.equal(titles.length, 23);
  assert.deepEqual(titles, expectedTitles);
  assert.deepEqual(timestamps, [
    '00:00','01:30','01:30','02:00','02:30','03:00','03:30','04:00','05:00','05:30',
    '06:30','07:00','07:30','08:00','08:00','08:30','09:00','09:30','10:00','10:30','10:50','11:00'
  ]);
  assert.match(source, /chapter:'Reference', target:'#nerisTab'/);
});

test('interactive demo preserves safe manual-operation boundaries', async () => {
  const source = await readFile(new URL('src/guided-tour.js', root), 'utf8');
  assert.match(source, /All operational, billable, and commit actions remain manual and operator-triggered/);
  assert.match(source, /does not geocode, solve routes, select candidates, write to NERIS/);
  assert.doesNotMatch(source, /applyEdits|addressToLocations|route\.solve|showOpenFilePicker|\.requestSubmit\(/);
  assert.doesNotMatch(source, /click\(['"](?:stageImport|geocodeConfirm|applyBulk|save|reportPdf|downloadHelpPdf)['"]\)/);
  for (const action of ['resourceList','facilityList','bulk','neris','settingsTab','configurationTab','helpTab','videoTab']) {
    assert.match(source, new RegExp(`${action}: async`));
  }
});

test('target resolution supports functions and fallback arrays with a bounded wait', async () => {
  const priorDocument = globalThis.document;
  const expected = { nodeType: 1 };
  let attempts = 0;
  globalThis.document = { querySelector(selector) { attempts++; return selector === '#ready' && attempts > 2 ? expected : null; } };
  try {
    assert.equal(await waitForTarget(() => ['#missing','#ready'], {timeoutMs:50,pollMs:1}), expected);
    assert.equal(await waitForTarget(['#missing-a','#missing-b'], {timeoutMs:3,pollMs:1}), null);
  } finally {
    globalThis.document = priorDocument;
  }
  const [source,targetSource] = await Promise.all([
    readFile(new URL('src/guided-tour.js', root), 'utf8'),
    readFile(new URL('src/guided-tour-target.js', root), 'utf8')
  ]);
  assert.match(targetSource, /GUIDED_TOUR_TARGET_WAIT_MS = 10000/);
  assert.match(targetSource, /Math\.min\(12000,timeoutMs\)/);
  assert.match(source, /await runHook\(step\.action/);
  assert.match(source, /await runHook\(step\.before/);
  assert.match(source, /This control is not available in the current data or layout/);
});

test('tour keeps cross-page persistence and accessible keyboard behavior', async () => {
  const source = await readFile(new URL('src/guided-tour.js', root), 'utf8');
  assert.match(source, /asset-management-guided-tour-v1/);
  assert.match(source, /localStorage/);
  assert.match(source, /aria-modal','false'/);
  assert.match(source, /event\.key==='Escape'/);
  assert.match(source, /event\.key==='ArrowRight'&&event\.altKey/);
  assert.match(source, /event\.key==='ArrowLeft'&&event\.altKey/);
  assert.match(source, /launcherId/);
  assert.match(source, /restore\?\.focus\(\)/);
  assert.match(source, /prefers-reduced-motion: reduce/);
  assert.match(source, /'Video reference · '\+step\.video/);
  assert.match(source, /step\.chapter\+' · Step '\+\(index\+1\)\+' of '/);
});

test('Settings and Inventory wire the durable cross-page guided tour and responsive styles', async () => {
  const [html, settings, app, css, build, docs] = await Promise.all([
    'settings.html','src/settings.js','src/app.js','styles/app.css','scripts/build.mjs','docs/ASSET-MANAGEMENT-VIDEO-TOUR.md'
  ].map(path => readFile(new URL(path, root), 'utf8')));
  assert.match(html, /id="startInteractiveDemo"/); assert.match(html, /Demo &amp; Tour/);
  assert.match(settings, /startInteractiveDemo"\)\.addEventListener\("click", startGuidedTour\)/);
  assert.match(settings, /initializeGuidedTour\(\{ page:"settings" \}\)/);
  assert.match(app, /initializeGuidedTour\(\{ page:"main" \}\)/);
  assert.match(css, /\.guided-tour-target/); assert.match(css, /\.guided-tour__video/);
  assert.match(css, /outline:4px solid #fff/); assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /max-height:calc\(100vh - 40px\)/); assert.match(css, /max-width:520px/);
  assert.match(build, /src\/guided-tour\.js/); assert.match(build, /src\/guided-tour-target\.js/); assert.match(build, /src\/guided-tour-narration\.js/);
  assert.match(docs, /no captions or transcript/i);
  assert.match(docs, /visual at approximately 30-second intervals/i);
  assert.match(docs, /defaults to \*\*off\*\*/i);
  assert.match(docs, /Web Speech API/);
});

test('all 23 steps provide concise custom narration without replacing visible copy', async () => {
  const source = await readFile(new URL('src/guided-tour.js', root), 'utf8');
  const narrations = [...source.matchAll(/narration:"([^"]+)"/g)].map(match => match[1]);
  assert.equal(narrations.length, 23);
  for (const narration of narrations) {
    const words = narration.trim().split(/\s+/);
    assert.ok(words.length >= 15 && words.length <= 55, `narration should remain conversational and bounded: ${words.length} words`);
    assert.doesNotMatch(narration, /#[A-Za-z]|https?:|\b\d{1,2}:\d{2}\b/);
  }
  assert.match(source, /copy\.textContent=step\.text/);
  assert.match(source, /currentNarration=.*\.narration/);
});

test('tour narration cancels for step controls, navigation, exit, finish, off, and unload', async () => {
  const source = await readFile(new URL('src/guided-tour.js', root), 'utf8');
  assert.match(source, /function navigateToStep\(index, narration\)[\s\S]*narration\?\.cancel\(\)/);
  assert.match(source, /const render=async[\s\S]*narration\.cancel\(\)/);
  assert.match(source, /narrationToggle\.addEventListener\('click',[\s\S]*narration\.cancel\(\)/);
  assert.match(source, /back\.addEventListener\('click',[\s\S]*narration\.cancel\(\)/);
  assert.match(source, /next\.addEventListener\('click',[\s\S]*narration\.cancel\(\)/);
  assert.match(source, /exit\.addEventListener\('click',[\s\S]*narration\.cancel\(\)/);
  assert.match(source, /beforeUnload=\(\)=>narration\.cancel\(\)/);
  assert.match(source, /narrationActivated=false/);
  assert.match(source, /narrationToggle\.addEventListener\('click',event=>[\s\S]*event\.isTrusted===false/);
  assert.match(source, /Narration is on\. Select Replay current step/);
  assert.match(source, /aria-modal','false'/);
});
