import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

test('interactive demo covers the complete app workflow without auto-running billable or write actions', async () => {
  const source = await readFile(new URL('src/guided-tour.js', root), 'utf8');
  for (const topic of ['Application navigation','Reports','Inventory tabs','Resources','Filters and bulk assignment','Operational map','Open NERIS','Show and hide NERIS filters','NERIS station popup','Resource Facilities','CSV import workflow','Configuration','Help & How-to','Demo and guided tour']) assert.match(source, new RegExp(topic.replace(/[&]/g, '\\&')));
  assert.match(source, /does not save edits, geocode locations, run routes, or consume credits/);
  assert.match(source, /asset-management-guided-tour-v1/);
  assert.match(source, /localStorage/);
  assert.match(source, /Step \$\{index\+1\} of \$\{steps\.length\}/);
  assert.match(source, /Exit tour/); assert.match(source, /Back/); assert.match(source, /Finish/);
  assert.match(source, /Select a Resource list item/); assert.match(source, /Select a Facility list item/); assert.match(source, /Run drive-time discovery/); assert.match(source, /Select a drive-time result/); assert.match(source, /firstCandidate/); assert.match(source, /resourceList/); assert.match(source, /facilityList/);
  assert.doesNotMatch(source, /applyEdits|addressToLocations|solve\(/);
});

test('Settings and Inventory wire the durable cross-page guided tour', async () => {
  const [html, settings, app, css, build] = await Promise.all(['settings.html','src/settings.js','src/app.js','styles/app.css','scripts/build.mjs'].map(path => readFile(new URL(path, root), 'utf8')));
  assert.match(html, /id="startInteractiveDemo"/); assert.match(html, /Demo &amp; Tour/);
  assert.match(settings, /startInteractiveDemo"\)\.addEventListener\("click", startGuidedTour\)/);
  assert.match(settings, /initializeGuidedTour\(\{ page:"settings" \}\)/);
  assert.match(app, /initializeGuidedTour\(\{ page:"main" \}\)/);
  assert.match(css, /\.guided-tour-target/); assert.match(css, /\.guided-tour__controls/); assert.match(css, /var\(--app-focus\)/); assert.match(css, /outline:4px solid #fff/); assert.match(css, /guided-tour-pulse/); assert.match(css, /guided-tour-active::before/);
  assert.match(build, /src\/guided-tour\.js/);
});
