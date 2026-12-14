function text(value) {
  return value == null ? '' : String(value).trim();
}

function count(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function humanize(value) {
  return text(value).replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

function element(documentRef, tag, className, value) {
  const node = documentRef.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = String(value);
  return node;
}

function metric(documentRef, label, value) {
  const card = element(documentRef, 'div', 'neris-department__metric');
  card.append(element(documentRef, 'strong', '', value == null ? '—' : value));
  card.append(element(documentRef, 'span', '', label));
  return card;
}

function staffingCard(documentRef, title, rows) {
  if (!rows.some(([, value]) => count(value) > 0)) return null;
  const card = element(documentRef, 'section', 'neris-department__staff-card');
  card.append(element(documentRef, 'h4', '', title));
  const list = element(documentRef, 'dl', 'neris-department__staff-list');
  for (const [label, value] of rows) {
    const row = element(documentRef, 'div', 'neris-department__staff-row');
    row.append(element(documentRef, 'dt', '', label));
    row.append(element(documentRef, 'dd', '', count(value) ?? 0));
    list.append(row);
  }
  card.append(list);
  return card;
}

function serviceItems(value) {
  const source = text(value);
  if (!source || source === '0') return [];
  return source.split(/[,;|\n]+/).map(item => item.trim()).filter(Boolean);
}

function addSectionHeading(documentRef, target, title, subtitle = '') {
  const heading = element(documentRef, 'div', 'neris-department__section-heading');
  heading.append(element(documentRef, 'h3', '', title));
  if (subtitle) heading.append(element(documentRef, 'p', '', subtitle));
  target.append(heading);
}

export function buildNerisDepartmentContent(attributes = {}, documentRef = document) {
  const root = element(documentRef, 'div', 'neris-department');
  root.dataset.nerisDepartmentSummary = 'true';

  const hero = element(documentRef, 'section', 'neris-department__hero');
  const identity = element(documentRef, 'div', 'neris-department__identity');
  identity.append(element(documentRef, 'p', 'neris-department__eyebrow', 'NERIS department profile'));
  identity.append(element(documentRef, 'h2', '', text(attributes.name) || 'Fire department'));
  const detail = [humanize(attributes.department_type), text(attributes.neris_id)].filter(Boolean).join(' · ');
  if (detail) identity.append(element(documentRef, 'p', 'neris-department__identity-detail', detail));
  hero.append(identity);

  const metrics = element(documentRef, 'div', 'neris-department__metrics');
  metrics.append(metric(documentRef, 'Stations', count(attributes.station_count)));
  metrics.append(metric(documentRef, 'Reported units', count(attributes.unit_count)));
  metrics.append(metric(documentRef, 'Shifts', count(attributes.shift_count)));
  hero.append(metrics);
  root.append(hero);

  const staffing = element(documentRef, 'section', 'neris-department__section');
  addSectionHeading(documentRef, staffing, 'Published staffing', 'Reported personnel counts by workforce category');
  const staffingGrid = element(documentRef, 'div', 'neris-department__staff-grid');
  const groups = [
    staffingCard(documentRef, 'Firefighters', [
      ['Full-time career', attributes.firefighters_career_ft],
      ['Part-time career', attributes.firefighters_career_pt],
      ['Volunteer', attributes.firefighters_volunteer]
    ]),
    staffingCard(documentRef, 'EMS-only personnel', [
      ['Full-time career', attributes.ems_only_career_ft],
      ['Part-time career', attributes.ems_only_career_pt],
      ['Volunteer', attributes.ems_only_volunteer]
    ]),
    staffingCard(documentRef, 'Civilian personnel', [
      ['Full-time career', attributes.civilians_career_ft],
      ['Part-time career', attributes.civilians_career_pt],
      ['Volunteer', attributes.civilians_volunteer]
    ])
  ].filter(Boolean);
  for (const group of groups) staffingGrid.append(group);
  if (groups.length) {
    staffing.append(staffingGrid);
    root.append(staffing);
  }

  const serviceGroups = [
    ['Fire', serviceItems(attributes.fire_services)],
    ['EMS', serviceItems(attributes.ems_services)],
    ['Investigation', serviceItems(attributes.investigation_services)]
  ].filter(([, items]) => items.length);
  if (serviceGroups.length) {
    const services = element(documentRef, 'section', 'neris-department__section');
    addSectionHeading(documentRef, services, 'Services provided');
    const serviceGrid = element(documentRef, 'div', 'neris-department__service-grid');
    for (const [label, items] of serviceGroups) {
      const card = element(documentRef, 'div', 'neris-department__service-card');
      card.append(element(documentRef, 'h4', '', label));
      const tags = element(documentRef, 'div', 'neris-department__tags');
      for (const item of items) tags.append(element(documentRef, 'span', '', humanize(item)));
      card.append(tags);
      serviceGrid.append(card);
    }
    services.append(serviceGrid);
    root.append(services);
  }

  const credentials = [];
  if (Number(attributes.assessment_cpse_accredited) === 1) credentials.push('CPSE accredited');
  if (Number(attributes.assessment_caas_accredited) === 1) credentials.push('CAAS accredited');
  if (credentials.length) {
    const accreditation = element(documentRef, 'section', 'neris-department__accreditation');
    accreditation.append(element(documentRef, 'strong', '', 'Accreditation'));
    for (const item of credentials) accreditation.append(element(documentRef, 'span', '', item));
    root.append(accreditation);
  }

  root.append(element(documentRef, 'p', 'neris-department__caveat', 'Published NERIS profile data supports planning and discovery only. Confirm current staffing, availability, readiness, and dispatch authority with the department.'));
  return root;
}

export function createNerisDepartmentContent({ CustomContent, documentRef = document } = {}) {
  if (!CustomContent) throw new Error('CustomContent is required.');
  return new CustomContent({
    outFields: ['*'],
    creator: event => buildNerisDepartmentContent(event?.graphic?.attributes || {}, documentRef)
  });
}
