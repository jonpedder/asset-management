import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildNerisPopupReport } from '../src/neris-popup-pdf.js';
import { buildNerisPopupReportPdf } from '../src/neris-report-pdf.js';

const root = new URL('../', import.meta.url);

test('builds a complete printable NERIS popup report', () => {
  const report = buildNerisPopupReport({
    station: { neris_id: 'ST-1', station_name: 'Station One', address_line_1: '100 Main St', city: 'Demo', state: 'CA', zip_code: '90000', department_neris_id: 'D-1' },
    department: { neris_id: 'D-1', name: 'Demo Fire', department_type: 'career', station_count: 2, unit_count: 3, shift_count: 4, firefighters_career_ft: 20, website: 'https://example.com', phone: '555-0100', fire_services: 'STRUCTURE_FIRE, WILDLAND' },
    equipment: [{ attributes: { station_neris_id: 'ST-1', station_name: 'Station One', cad_designation_1: 'E1', type: 'ENGINE', dedicated_staffing: 4 } }],
    generatedAt: new Date('2026-12-14T12:00:00Z')
  });
  assert.match(report.title, /Station One/);
  assert.deepEqual(report.sections.map(section => section.title), ['Station and popup details', 'Department profile', 'Department contact', 'Published staffing', 'Services provided', 'Department equipment', 'Operational notice']);
  assert.match(report.sections.find(section => section.title === 'Department equipment').rows[0][0], /selected/);
  assert.match(report.sections.find(section => section.title === 'Operational notice').rows[0][1], /availability/i);
});

test('renders the NERIS report in a readable landscape layout with repeated equipment headings', async () => {
  const equipment = Array.from({ length: 120 }, (_, index) => ({ attributes: { station_neris_id: index < 3 ? 'ST-1' : `ST-${Math.floor(index / 4)}`, station_name: index < 3 ? 'Selected Station' : `Station ${Math.floor(index / 4)}`, cad_designation_1: `Unit ${index + 1}`, type: index % 2 ? 'CHIEF_STAFF_COMMAND' : 'ENGINE_STRUCT', dedicated_staffing: 1 } }));
  const report = buildNerisPopupReport({ station: { neris_id: 'ST-1', station_name: 'Selected Station', department_neris_id: 'D-1' }, department: { neris_id: 'D-1', name: 'Readable Fire Department' }, equipment, generatedAt: new Date('2026-12-14T12:00:00Z') });
  const blob = buildNerisPopupReportPdf(report, new Date('2026-12-14T12:00:00Z'));
  const pdf = await blob.text();
  assert.equal(blob.type, 'application/pdf');
  assert.match(pdf, /MediaBox \[0 0 792 612\]/);
  assert.match(pdf, /DEPARTMENT EQUIPMENT/);
  assert.match(pdf, /120 reported units/);
  assert.match(pdf, /\\\(selected\\\)/);
  assert.match(pdf, /%%EOF$/);
});

test('static integration adds an accessible PDF action to NERIS popups and the build', async () => {
  const [app, neris, reference, moduleSource, css, build] = await Promise.all(['src/app.js', 'src/neris.js', 'src/neris-reference.js', 'src/neris-popup-pdf.js', 'styles/app.css', 'scripts/build.mjs'].map(path => readFile(new URL(path, root), 'utf8')));
  assert.match(app, /branding: state\.config\.branding/);
  assert.match(neris, /createNerisPopupPdfContent/);
  assert.match(neris, /stationPdfContent/);
  assert.match(neris, /departmentPdfContent/);
  assert.match(reference, /stationPdfContent/);
  assert.match(neris, /stationContactContent,stationPdfContent,stationEquipmentContent/);
  assert.match(reference, /appendNerisContactContent\(template, contactContent\);[\s\S]*if \(pdfContent\)[\s\S]*appendNerisEquipmentContent\(template, equipmentContent\);/);
  assert.match(moduleSource, /Download complete popup PDF/);
  assert.match(moduleSource, /aria-busy/);
  assert.match(moduleSource, /buildNerisPopupReportPdf/);
  assert.match(css, /\.neris-popup-pdf__button/);
  assert.match(build, /src\/neris-popup-pdf\.js/);
  assert.match(build, /src\/neris-report-pdf\.js/);
});
