import { nerisApparatusSymbol } from './neris-apparatus-symbols.js?v=20261115-1';

export const NERIS_EQUIPMENT_CACHE_TTL_MS = 5 * 60 * 1000;
export const NERIS_EQUIPMENT_WARNING = 'NERIS identifies reported apparatus; current availability, readiness, staffing, and dispatch authority must be confirmed with the owning department.';
const EQUIPMENT_MARKER = Symbol('neris-equipment-content');
const equipmentContentInstances = new WeakSet();

const value = input => input == null ? '' : String(input).trim();
export const escapeNerisEquipmentSql = input => value(input).replace(/'/g, "''");

function popupAttributes(input) {
  return input?.graphic?.attributes || input?.attributes || input || {};
}

function identity(attributes = {}) {
  return {
    departmentId: value(attributes.department_neris_id || attributes.DepartmentId || attributes.NERISDepartmentId),
    departmentName: value(attributes.department_name || attributes.DepartmentName || attributes.NERISDepartmentName),
    stationId: value(attributes.neris_id || attributes.StationId || attributes.NERISStationId)
  };
}

function designation(attributes = {}) {
  const labels = [value(attributes.cad_designation_1), value(attributes.cad_designation_2)].filter(Boolean);
  return labels.join(' / ') || value(attributes.neris_id) || 'Unnamed unit';
}

export function groupNerisDepartmentEquipment(features = [], selectedStationId = '') {
  const groups = new Map();
  for (const feature of features) {
    const attributes = feature?.attributes || feature || {};
    const stationId = value(attributes.station_neris_id);
    const stationName = value(attributes.station_name) || 'Station name not published';
    const key = stationId || `name:${stationName.toLocaleLowerCase()}`;
    if (!groups.has(key)) groups.set(key, { stationId, stationName, selected: stationId && stationId.toLocaleLowerCase() === value(selectedStationId).toLocaleLowerCase(), units: [] });
    groups.get(key).units.push({
      id: value(attributes.neris_id),
      designation: designation(attributes),
      type: value(attributes.type) || 'Apparatus type not published',
      staffing: Number.isFinite(Number(attributes.dedicated_staffing)) ? Number(attributes.dedicated_staffing) : null
    });
  }
  const rows = [...groups.values()];
  for (const group of rows) group.units.sort((a, b) => a.type.localeCompare(b.type) || a.designation.localeCompare(b.designation));
  return rows.sort((a, b) => Number(b.selected) - Number(a.selected) || a.stationName.localeCompare(b.stationName));
}

function appendText(documentRef, parent, tag, className, text) {
  const node = documentRef.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  parent.append(node);
  return node;
}

function message(documentRef, text) {
  const root = documentRef.createElement('section');
  root.className = 'neris-equipment neris-equipment--unavailable';
  root.setAttribute('data-neris-equipment', 'true');
  appendText(documentRef, root, 'h3', 'neris-equipment__heading', 'Department equipment available');
  appendText(documentRef, root, 'p', 'neris-equipment__muted', text);
  return root;
}

export function buildNerisEquipmentElement(features, { documentRef = globalThis.document, selectedStationId = '', departmentName = '' } = {}) {
  if (!documentRef?.createElement) throw new TypeError('A DOM document is required.');
  const groups = groupNerisDepartmentEquipment(features, selectedStationId);
  if (!groups.length) return message(documentRef, 'No related equipment records are currently published for this department.');
  const root = documentRef.createElement('section');
  root.className = 'neris-equipment';
  root.setAttribute('data-neris-equipment', 'true');
  appendText(documentRef, root, 'h3', 'neris-equipment__heading', 'Department equipment available');
  const count = groups.reduce((total, group) => total + group.units.length, 0);
  appendText(documentRef, root, 'p', 'neris-equipment__summary', `${count.toLocaleString()} reported unit${count === 1 ? '' : 's'} across ${groups.length.toLocaleString()} related station${groups.length === 1 ? '' : 's'}${departmentName ? ` · ${departmentName}` : ''}`);
  for (const group of groups) {
    const section = documentRef.createElement('section');
    section.className = `neris-equipment__station${group.selected ? ' neris-equipment__station--selected' : ''}`;
    const header = documentRef.createElement('div');
    header.className = 'neris-equipment__station-header';
    appendText(documentRef, header, 'strong', '', group.stationName);
    appendText(documentRef, header, 'span', '', `${group.units.length} unit${group.units.length === 1 ? '' : 's'}${group.selected ? ' · selected station' : ''}`);
    section.append(header);
    const list = documentRef.createElement('ul');
    list.className = 'neris-equipment__list';
    for (const unit of group.units) {
      const item = documentRef.createElement('li');
      item.className = 'neris-equipment__unit';
      const symbol = nerisApparatusSymbol(unit.type);
      const image = documentRef.createElement('img');
      image.className = 'neris-equipment__icon';
      image.src = symbol.url;
      image.alt = '';
      image.setAttribute('aria-hidden', 'true');
      const copy = documentRef.createElement('span');
      copy.className = 'neris-equipment__copy';
      appendText(documentRef, copy, 'strong', '', unit.designation);
      const staffing = unit.staffing == null ? '' : ` · Dedicated staffing ${unit.staffing}`;
      const typeLabel = symbol.label === 'Generic NERIS apparatus' ? unit.type.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()) : symbol.label;
      appendText(documentRef, copy, 'span', '', `${typeLabel}${staffing}`);
      item.append(image, copy);
      list.append(item);
    }
    section.append(list);
    root.append(section);
  }
  appendText(documentRef, root, 'p', 'neris-equipment__warning', NERIS_EQUIPMENT_WARNING);
  return root;
}

export async function queryAllNerisDepartmentEquipment(unitLayer, departmentId, chunkSize = 500) {
  if (!unitLayer?.createQuery || !unitLayer?.queryObjectIds || !unitLayer?.queryFeatures) throw new TypeError('A queryable NERIS Unit layer is required.');
  const query = unitLayer.createQuery();
  query.where = `department_neris_id = '${escapeNerisEquipmentSql(departmentId)}'`;
  query.returnGeometry = false;
  const objectIds = await unitLayer.queryObjectIds(query);
  const features = [];
  for (let index = 0; index < objectIds.length; index += chunkSize) {
    const part = unitLayer.createQuery();
    part.objectIds = objectIds.slice(index, index + chunkSize);
    part.outFields = ['neris_id', 'cad_designation_1', 'cad_designation_2', 'type', 'dedicated_staffing', 'station_neris_id', 'station_name', 'department_neris_id', 'department_name'];
    part.returnGeometry = false;
    features.push(...(await unitLayer.queryFeatures(part)).features);
  }
  return features;
}

function mark(content) {
  equipmentContentInstances.add(content);
  try { Object.defineProperty(content, EQUIPMENT_MARKER, { value: true }); } catch { /* ArcGIS Accessors may reject expandos. */ }
  return content;
}

function isEquipmentContent(content) {
  return Boolean(content && (equipmentContentInstances.has(content) || content[EQUIPMENT_MARKER] === true));
}

export function createNerisEquipmentContent({ CustomContent, unitLayer, documentRef = globalThis.document, now = () => Date.now(), cacheTtlMs = NERIS_EQUIPMENT_CACHE_TTL_MS, maxEntries = 64 } = {}) {
  if (typeof CustomContent !== 'function') throw new TypeError('The ArcGIS CustomContent constructor is required.');
  const cache = new Map();
  const resolve = departmentId => {
    const key = value(departmentId).toLocaleLowerCase();
    const current = cache.get(key);
    if (current && now() - current.createdAt < cacheTtlMs) return current.promise;
    const promise = queryAllNerisDepartmentEquipment(unitLayer, departmentId).catch(error => { cache.delete(key); throw error; });
    cache.set(key, { createdAt: now(), promise });
    while (cache.size > maxEntries) cache.delete(cache.keys().next().value);
    return promise;
  };
  const creator = async input => {
    const station = identity(popupAttributes(input));
    if (!station.departmentId) return message(documentRef, 'Equipment lookup unavailable: this station does not identify its department.');
    try {
      const features = await resolve(station.departmentId);
      return buildNerisEquipmentElement(features, { documentRef, selectedStationId: station.stationId, departmentName: station.departmentName });
    } catch {
      return message(documentRef, 'Equipment lookup is temporarily unavailable. Other station details remain available.');
    }
  };
  return mark(new CustomContent({ outFields: ['*'], creator }));
}

export function appendNerisEquipmentContent(popupTemplate, equipmentContent) {
  if (!popupTemplate || !equipmentContent || typeof equipmentContent.creator !== 'function') return popupTemplate;
  if (!isEquipmentContent(equipmentContent)) mark(equipmentContent);
  const existing = popupTemplate.content?.toArray ? popupTemplate.content.toArray() : Array.isArray(popupTemplate.content) ? [...popupTemplate.content] : popupTemplate.content == null ? [] : [popupTemplate.content];
  if (!existing.some(isEquipmentContent)) popupTemplate.content = [...existing, equipmentContent];
  return popupTemplate;
}

export function hasNerisEquipmentContent(popupTemplate) {
  const content = popupTemplate?.content?.toArray ? popupTemplate.content.toArray() : Array.isArray(popupTemplate?.content) ? popupTemplate.content : [popupTemplate?.content];
  return content.some(isEquipmentContent);
}
