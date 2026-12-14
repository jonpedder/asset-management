import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildNerisDepartmentContent, createNerisDepartmentContent } from '../src/neris-department-popup.js';

class FakeElement {
  constructor(tag) { this.tagName=tag; this.className=''; this.textContent=''; this.children=[]; this.dataset={}; }
  append(...children) { this.children.push(...children); }
  get allText() { return [this.textContent,...this.children.map(child=>child.allText||child.textContent||'')].join(' '); }
}
class FakeDocument { createElement(tag) { return new FakeElement(tag); } }
class FakeCustomContent { constructor(options) { Object.assign(this,options); this.type='custom'; } }

const here=path.dirname(fileURLToPath(import.meta.url));
const app=fs.readFileSync(path.join(here,'../src/app.js'),'utf8');
const reference=fs.readFileSync(path.join(here,'../src/neris-reference.js'),'utf8');
const css=fs.readFileSync(path.join(here,'../styles/app.css'),'utf8');

const sample={name:'Alhambra Fire Department',neris_id:'FD06000001',department_type:'COMBINATION',station_count:4,unit_count:12,shift_count:3,firefighters_career_ft:63,firefighters_career_pt:0,firefighters_volunteer:16,civilians_career_ft:9,civilians_career_pt:0,civilians_volunteer:35,ems_only_career_ft:0,ems_only_career_pt:0,ems_only_volunteer:0,fire_services:'STRUCTURAL_FIRE; WILDLAND_FIRE',assessment_cpse_accredited:1};

test('builds a compact department profile with metrics, staffing cards, services, and caveat',()=>{
  const root=buildNerisDepartmentContent(sample,new FakeDocument());
  assert.equal(root.dataset.nerisDepartmentSummary,'true');
  assert.match(root.allText,/Alhambra Fire Department/);
  assert.match(root.allText,/Stations\s+4|4\s+Stations/);
  assert.match(root.allText,/Firefighters/);
  assert.match(root.allText,/Full-time career\s+63/);
  assert.match(root.allText,/Civilian personnel/);
  assert.doesNotMatch(root.allText,/EMS-only personnel/);
  assert.match(root.allText,/CPSE accredited/);
  assert.match(root.allText,/Confirm current staffing/);
});

test('creates ArcGIS CustomContent requesting all profile fields',()=>{
  const content=createNerisDepartmentContent({CustomContent:FakeCustomContent,documentRef:new FakeDocument()});
  assert.deepEqual(content.outFields,['*']);
  assert.match(content.creator({graphic:{attributes:sample}}).allText,/Published staffing/);
});

test('uses styled department content in reference-layer popups',()=>{
  assert.match(reference,/summaryContent/);
  assert.match(reference,/departmentPopupTemplate/);
  assert.match(css,/\.neris-department__hero/);
  assert.match(css,/\.neris-department__staff-grid/);
  assert.match(css,/var\(--app-accent/);
});
