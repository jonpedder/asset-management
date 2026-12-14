import { queryAllNerisDepartmentEquipment, NERIS_EQUIPMENT_WARNING } from './neris-equipment.js?v=20261214-9';
import { buildNerisPopupReportPdf } from './neris-report-pdf.js?v=20261214-2';

const value = input => input == null ? '' : String(input).trim();
const number = input => Number.isFinite(Number(input)) ? Number(input) : '';
const humanize = input => value(input).replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
const first = (attributes, names) => names.map(name => value(attributes?.[name])).find(Boolean) || '';

function address(attributes, prefix = '') {
  const street = [value(attributes?.[`${prefix}address_line_1`]), value(attributes?.[`${prefix}address_line_2`])].filter(Boolean).join(', ');
  const locality = [value(attributes?.[`${prefix}city`]), value(attributes?.[`${prefix}state`]), value(attributes?.[`${prefix}zip_code`])].filter(Boolean).join(', ');
  return [street, locality].filter(Boolean).join(', ');
}

function services(attributes) {
  return [['Fire', attributes.fire_services], ['EMS', attributes.ems_services], ['Investigation', attributes.investigation_services]]
    .map(([label, items]) => [label, value(items).split(/[,;|\n]+/).map(humanize).filter(Boolean).join(', ')])
    .filter(([, items]) => items);
}

export function buildNerisPopupReport({ station = {}, department = {}, equipment = [], generatedAt = new Date() } = {}) {
  const stationName = first(station, ['station_name', 'Station', 'name']) || 'NERIS station';
  const departmentName = first(department, ['name']) || first(station, ['department_name', 'Department']) || 'Department not published';
  const sections = [];
  const stationRows = [
    ['Station', stationName], ['NERIS station ID', first(station, ['neris_id', 'StationId'])],
    ['Address', address(station) || first(station, ['address', 'Address'])], ['Department', departmentName],
    ['Apparatus / selected unit', first(station, ['Unit'])], ['Apparatus type', first(station, ['Type'])],
    ['Route / distance', first(station, ['Route'])]
  ].filter(([, item]) => item);
  if (stationRows.length) sections.push({ title: 'Station and popup details', columns: ['Field', 'Value'], rows: stationRows });

  const profileRows = [
    ['NERIS department ID', first(department, ['neris_id']) || first(station, ['department_neris_id'])],
    ['Department type', humanize(department.department_type)], ['Stations', number(department.station_count)],
    ['Reported units', number(department.unit_count)], ['Shifts', number(department.shift_count)],
    ['Accreditation', [Number(department.assessment_cpse_accredited) === 1 && 'CPSE accredited', Number(department.assessment_caas_accredited) === 1 && 'CAAS accredited'].filter(Boolean).join(', ')]
  ].filter(([, item]) => item !== '');
  sections.push({ title: 'Department profile', columns: ['Field', 'Published value'], rows: profileRows });

  const physical = address(department), mailing = address(department, 'mail_');
  const contactRows = [
    ['Physical / HQ address', physical], ['Mailing address', mailing && mailing.toLocaleLowerCase() !== physical.toLocaleLowerCase() ? mailing : ''],
    ['Website', value(department.website)], ['Phone', first(department, ['phone', 'phone_number', 'telephone', 'contact_phone'])],
    ['Email', first(department, ['email', 'email_address', 'contact_email'])]
  ].filter(([, item]) => item);
  sections.push({ title: 'Department contact', columns: ['Field', 'Published value'], rows: contactRows });

  const staffingRows = [
    ['Firefighters', number(department.firefighters_career_ft), number(department.firefighters_career_pt), number(department.firefighters_volunteer)],
    ['EMS-only personnel', number(department.ems_only_career_ft), number(department.ems_only_career_pt), number(department.ems_only_volunteer)],
    ['Civilian personnel', number(department.civilians_career_ft), number(department.civilians_career_pt), number(department.civilians_volunteer)]
  ];
  sections.push({ title: 'Published staffing', columns: ['Category', 'Full-time', 'Part-time', 'Volunteer'], rows: staffingRows });
  const serviceRows = services(department);
  if (serviceRows.length) sections.push({ title: 'Services provided', columns: ['Service group', 'Published services'], rows: serviceRows });

  const selectedStationId = first(station, ['neris_id', 'StationId']).toLocaleLowerCase();
  const equipmentRows = equipment.map(feature => feature?.attributes || feature || {}).map(attributes => {
    const selected = selectedStationId && value(attributes.station_neris_id).toLocaleLowerCase() === selectedStationId;
    return [
      `${value(attributes.station_name) || 'Station name not published'}${selected ? ' (selected)' : ''}`,
      [value(attributes.cad_designation_1), value(attributes.cad_designation_2)].filter(Boolean).join(' / ') || value(attributes.neris_id) || 'Unnamed unit',
      humanize(attributes.type) || 'Type not published', number(attributes.dedicated_staffing), selected
    ];
  }).sort((a, b) => Number(b[4]) - Number(a[4]) || String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1]))).map(row => row.slice(0, 4));
  sections.push({ title: 'Department equipment', columns: ['Station', 'Unit', 'Type', 'Staffing'], rows: equipmentRows });
  sections.push({ title: 'Operational notice', columns: ['Notice', 'Details'], rows: [['NERIS planning reference', NERIS_EQUIPMENT_WARNING], ['Generated', generatedAt.toLocaleString()]] });
  return { title: `${stationName} — complete NERIS popup report`, scopeLabel: `${departmentName} | live public NERIS reference data`, sections };
}

function identity(attributes = {}, mode = 'station') {
  if (mode === 'department') return { departmentId: first(attributes, ['neris_id', 'department_neris_id']), departmentName: first(attributes, ['name', 'department_name']) };
  return { departmentId: first(attributes, ['department_neris_id', 'DepartmentId']), departmentName: first(attributes, ['department_name', 'Department']) };
}

function safeFilename(valueInput) {
  return (value(valueInput) || 'neris-popup').toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'neris-popup';
}

export function createNerisPopupPdfContent({ CustomContent, departmentResolver, unitLayer, mode = 'station', branding = {}, documentRef = globalThis.document, now = () => new Date() } = {}) {
  if (typeof CustomContent !== 'function') throw new TypeError('The ArcGIS CustomContent constructor is required.');
  if (typeof departmentResolver !== 'function') throw new TypeError('A NERIS department resolver is required.');
  const creator = input => {
    const station = input?.graphic?.attributes || input?.attributes || input || {};
    const root = documentRef.createElement('section'); root.className = 'neris-popup-pdf'; root.setAttribute('data-neris-popup-pdf', 'true'); root.setAttribute('style', 'display:grid;gap:4px;margin-top:10px;padding-top:10px;border-top:1px solid rgba(175,195,207,.25);');
    const button = documentRef.createElement('button'); button.type = 'button'; button.className = 'neris-popup-pdf__button'; button.textContent = 'Download complete popup PDF'; button.setAttribute('style', 'width:100%;min-height:34px;border:1px solid #f2a900;background:#f2a900;color:#071824;font:inherit;font-size:12px;font-weight:800;cursor:pointer;padding:7px 10px;');
    const status = documentRef.createElement('p'); status.className = 'neris-popup-pdf__status'; status.setAttribute('role', 'status'); status.setAttribute('style', 'margin:6px 0 0;color:#afc3cf;font-size:11px;line-height:1.4;'); status.textContent = 'Includes station details, department profile, contact, staffing, services, equipment, and operational notices.';
    button.addEventListener('click', async () => {
      button.disabled = true; button.setAttribute('aria-busy', 'true'); button.textContent = 'Building PDF…'; status.textContent = 'Reading the latest NERIS popup details…';
      try {
        const departmentIdentity = identity(station, mode);
        const departmentFeature = await departmentResolver(departmentIdentity);
        const department = departmentFeature?.attributes || departmentFeature || {};
        const departmentId = departmentIdentity.departmentId || value(department.neris_id);
        const equipment = departmentId ? await queryAllNerisDepartmentEquipment(unitLayer, departmentId) : [];
        const generatedAt = now(); const report = buildNerisPopupReport({ station, department, equipment, generatedAt });
        const blob = buildNerisPopupReportPdf(report, generatedAt, { ...branding, subtitle: branding.subtitle || 'Complete NERIS popup report' });
        const url = URL.createObjectURL(blob); const link = documentRef.createElement('a'); link.href = url; link.download = `${safeFilename(first(station, ['station_name', 'name', 'Station']) || departmentIdentity.departmentName)}-neris-popup.pdf`; documentRef.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        status.textContent = 'PDF downloaded.';
      } catch (error) {
        status.textContent = error?.message || 'The popup PDF could not be created.';
      } finally {
        button.disabled = false; button.removeAttribute('aria-busy'); button.textContent = 'Download complete popup PDF';
      }
    });
    root.append(button, status); return root;
  };
  return new CustomContent({ outFields: ['*'], creator });
}
