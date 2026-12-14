import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  NERIS_EQUIPMENT_WARNING,
  appendNerisEquipmentContent,
  buildNerisEquipmentElement,
  createNerisEquipmentContent,
  escapeNerisEquipmentSql,
  groupNerisDepartmentEquipment,
  hasNerisEquipmentContent,
  queryAllNerisDepartmentEquipment
} from '../src/neris-equipment.js';

class FakeNode {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.attributes = {}; this.textContent = ''; this.className = ''; }
  append(...children) { this.children.push(...children); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
}
const fakeDocument = { createElement: tag => new FakeNode(tag) };
const walk = node => [node, ...node.children.flatMap(child => child instanceof FakeNode ? walk(child) : [])];
const textOf = node => walk(node).map(item => item.textContent).filter(Boolean).join(' | ');
class FakeCustomContent { constructor(properties) { Object.assign(this, properties); this.type = 'custom'; } }

const equipment = [
  { attributes:{ neris_id:'U3', cad_designation_1:'Truck 3', type:'Ladder/Quint', dedicated_staffing:4, station_neris_id:'S2', station_name:'Station Two', department_neris_id:'D1', department_name:'Metro Fire' } },
  { attributes:{ neris_id:'U1', cad_designation_1:'Engine 1', type:'Engine/Structural', dedicated_staffing:3, station_neris_id:'S1', station_name:'Station One', department_neris_id:'D1', department_name:'Metro Fire' } },
  { attributes:{ neris_id:'U2', cad_designation_1:'Medic 1', cad_designation_2:'Reserve', type:'ALS Ambulance', dedicated_staffing:2, station_neris_id:'S1', station_name:'Station One', department_neris_id:'D1', department_name:'Metro Fire' } }
];

test('groups all department equipment by related station and puts the selected station first', () => {
  const groups = groupNerisDepartmentEquipment(equipment, 's2');
  assert.deepEqual(groups.map(group => [group.stationName, group.selected, group.units.length]), [
    ['Station Two', true, 1],
    ['Station One', false, 2]
  ]);
  assert.deepEqual(groups[1].units.map(unit => unit.designation), ['Medic 1 / Reserve', 'Engine 1']);
});

test('renders a Facilities-style safe equipment section with every unit and the operational warning', () => {
  const malicious = '<img src=x onerror=alert(1)>';
  const root = buildNerisEquipmentElement([...equipment, { attributes:{ ...equipment[0].attributes, neris_id:'U4', cad_designation_1:malicious } }], { documentRef:fakeDocument, selectedStationId:'S1', departmentName:'Metro Fire' });
  const text = textOf(root);
  assert.match(text, /4 reported units across 2 related stations · Metro Fire/);
  for (const expected of ['Station One','selected station','Station Two','Engine 1','Medic 1 / Reserve','Truck 3',malicious,NERIS_EQUIPMENT_WARNING]) assert.match(text, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.equal(walk(root).some(node => node.tagName === 'IMG' && node.textContent.includes(malicious)), false);
  const icons=walk(root).filter(node=>node.tagName==='IMG');
  assert.ok(icons.length>0);assert.ok(icons.every(node=>/width:24px!important/.test(node.attributes.style)));
  assert.equal(walk(root).filter(node=>node.tagName==='DETAILS').length,2);
  assert.equal(root.attributes['data-neris-equipment'], 'true');
});

test('queries every related Unit record by escaped department id in bounded chunks', async () => {
  const queried = [];
  const layer = {
    createQuery: () => ({}),
    async queryObjectIds(query) { queried.push({ ids:true, ...query }); return Array.from({ length:1001 }, (_, index) => index + 1); },
    async queryFeatures(query) { queried.push({ ...query, objectIds:[...query.objectIds], outFields:[...query.outFields] }); return { features:query.objectIds.map(id => ({ attributes:{ neris_id:`U${id}`, department_neris_id:"D'1" } })) }; }
  };
  const rows = await queryAllNerisDepartmentEquipment(layer, "D'1", 500);
  assert.equal(rows.length, 1001);
  assert.equal(queried[0].where, "department_neris_id = 'D''1'");
  assert.deepEqual(queried.slice(1).map(query => query.objectIds.length), [500,500,1]);
  assert.equal(queried.slice(1).every(query => query.returnGeometry === false && query.outFields.includes('station_name') && query.outFields.includes('type')), true);
  assert.equal(escapeNerisEquipmentSql("O'Brien"), "O''Brien");
});

test('custom popup content resolves by department, caches repeat opens, and appends only once', async () => {
  let idCalls = 0;
  const layer = {
    createQuery: () => ({}),
    async queryObjectIds() { idCalls++; return [1,2,3]; },
    async queryFeatures() { return { features:equipment }; }
  };
  const content = createNerisEquipmentContent({ CustomContent:FakeCustomContent, unitLayer:layer, documentRef:fakeDocument, now:()=>0 });
  const input = { graphic:{ attributes:{ neris_id:'S1', department_neris_id:'D1', department_name:'Metro Fire' } } };
  const first = await content.creator(input);
  const second = await content.creator(input);
  assert.match(textOf(first), /3 reported units across 2 related stations/);
  assert.match(textOf(second), /3 reported units across 2 related stations/);
  assert.equal(idCalls, 1);
  const template = { content:[{ type:'fields' }] };
  appendNerisEquipmentContent(template, content);
  appendNerisEquipmentContent(template, content);
  assert.equal(template.content.length, 2);
  assert.equal(hasNerisEquipmentContent(template), true);
});

test('static integration attaches department-wide equipment to every NERIS station popup', async () => {
  const [neris, reference, styles, index] = await Promise.all([
    readFile(new URL('../src/neris.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/neris-reference.js', import.meta.url), 'utf8'),
    readFile(new URL('../styles/app.css', import.meta.url), 'utf8'),
    readFile(new URL('../index.html', import.meta.url), 'utf8')
  ]);
  assert.match(neris, /createNerisEquipmentContent\(\{CustomContent,unitLayer:unitsLayer\}\)/);
  assert.match(neris, /stationEquipmentContent/);
  assert.match(neris, /popupContent\.push\(sdk\.stationEquipmentContent\)/);
  assert.match(reference, /stationPopupTemplate\(contactContent, equipmentContent, pdfContent\)/);
  assert.match(reference, /stationPopupTemplate\(stationContactContent, stationEquipmentContent, stationPdfContent\)/);
  assert.match(styles, /\.neris-equipment__station--selected/);
  assert.match(styles, /\.neris-equipment__unit/);
  assert.match(index, /styles\/app\.css\?v=\d{8}-\d+/);
  assert.match(index, /src\/app\.js\?v=\d{8}-\d+/);
});
