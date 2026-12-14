export const NERIS_CONTACT_CACHE_TTL_MS = 5 * 60 * 1000;
export const NERIS_CONTACT_CACHE_MAX_ENTRIES = 100;

const value = input => input == null ? '' : String(input).trim();
const CONTACT_MARKER = '__nerisContactContent';
const contactContentInstances = typeof WeakSet === 'function' ? new WeakSet() : new Set();
const PHONE_FIELDS = Object.freeze(['phone', 'phone_number', 'telephone', 'contact_phone']);
const EMAIL_FIELDS = Object.freeze(['email', 'email_address', 'contact_email']);

export function escapeSqlLiteral(input) {
  return value(input).replace(/'/g, "''");
}

export function normalizeWebsite(input) {
  const raw = value(input);
  if (!raw || /[\u0000-\u001f\u007f\s]/.test(raw)) return null;
  if (/^(?:javascript|data|file):/i.test(raw)) return null;
  let candidate = raw;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#].*)?$/i.test(candidate)) return null;
    candidate = `https://${candidate}`;
  }
  try {
    const url = new URL(candidate);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function normalizeEmail(input) {
  const email = value(input);
  if (!email || email.length > 254 || /[\u0000-\u0020\u007f]/.test(email)) return null;
  if (!/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i.test(email)) return null;
  return email;
}

export function normalizePhone(input) {
  const phone = value(input);
  if (!phone || !/^\+?[0-9(). -]+$/.test(phone)) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return { label: phone, href: `tel:${phone.startsWith('+') ? '+' : ''}${digits}` };
}

function firstValue(attributes, names) {
  for (const name of names) {
    const result = value(attributes?.[name]);
    if (result) return result;
  }
  return '';
}

function cacheKey(departmentId, departmentName) {
  const id = value(departmentId);
  return id ? `id:${id}` : `name:${value(departmentName).toLocaleLowerCase()}`;
}

function queryOne(layer, field, fieldValue) {
  const query = layer.createQuery();
  query.where = `${field} = '${escapeSqlLiteral(fieldValue)}'`;
  query.outFields = ['*'];
  query.returnGeometry = false;
  query.num = 1;
  return layer.queryFeatures(query).then(result => result.features?.[0] || null);
}

export function createNerisContactResolver({ departmentLayer, ttlMs = NERIS_CONTACT_CACHE_TTL_MS, maxEntries = NERIS_CONTACT_CACHE_MAX_ENTRIES, now = () => Date.now() } = {}) {
  if (!departmentLayer?.createQuery || !departmentLayer?.queryFeatures) throw new TypeError('A queryable NERIS Department layer is required.');
  const cache = new Map();
  const resolve = ({ departmentId, departmentName } = {}) => {
    const id = value(departmentId), name = value(departmentName);
    if (!id && !name) return Promise.resolve(null);
    const key = cacheKey(id, name), current = now(), cached = cache.get(key);
    if (cached && current - cached.createdAt < ttlMs) return cached.promise;
    if (cached) cache.delete(key);
    const promise = (async () => {
      if (id) {
        const byId = await queryOne(departmentLayer, 'neris_id', id);
        if (byId || !name) return byId;
      }
      return queryOne(departmentLayer, 'name', name);
    })();
    cache.set(key, { createdAt: current, promise });
    while (cache.size > maxEntries) cache.delete(cache.keys().next().value);
    promise.catch(() => {
      if (cache.get(key)?.promise === promise) cache.delete(key);
    });
    return promise;
  };
  resolve.cache = cache;
  resolve.clear = () => cache.clear();
  return resolve;
}

function popupAttributes(input) {
  return input?.graphic?.attributes || input?.attributes || input || {};
}

function identityFromAttributes(attributes, mode) {
  if (mode === 'department') return {
    departmentId: firstValue(attributes, ['neris_id', 'DepartmentId', 'department_neris_id']),
    departmentName: firstValue(attributes, ['name', 'DepartmentName', 'department_name'])
  };
  return {
    departmentId: firstValue(attributes, ['department_neris_id', 'DepartmentId', 'departmentId', 'NERISDepartmentId']),
    departmentName: firstValue(attributes, ['department_name', 'DepartmentName', 'departmentName', 'NERISDepartmentName'])
  };
}

function address(attributes, prefix = '') {
  const names = prefix ? {
    line1: [`${prefix}address_line_1`], line2: [`${prefix}address_line_2`], city: [`${prefix}city`], state: [`${prefix}state`], zip: [`${prefix}zip_code`]
  } : {
    line1: ['address_line_1'], line2: ['address_line_2'], city: ['city'], state: ['state'], zip: ['zip_code']
  };
  const street = [firstValue(attributes, names.line1), firstValue(attributes, names.line2)].filter(Boolean).join(', ');
  const locality = [firstValue(attributes, names.city), firstValue(attributes, names.state), firstValue(attributes, names.zip)].filter(Boolean).join(', ');
  return [street, locality].filter(Boolean).join('\n');
}

function appendText(documentRef, parent, tag, className, text) {
  const node = documentRef.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  parent.append(node);
  return node;
}

function appendSafeLink(documentRef, parent, { label, href, className = '' }) {
  const link = documentRef.createElement('a');
  link.className = className;
  link.textContent = label;
  link.href = href;
  if (/^https?:/i.test(href)) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  parent.append(link);
  return link;
}

export function buildNerisContactElement(attributes, { documentRef = globalThis.document, refreshedAt = new Date() } = {}) {
  if (!documentRef?.createElement) throw new TypeError('A DOM document is required.');
  const root = documentRef.createElement('section');
  root.className = 'neris-contact';
  root.setAttribute('data-neris-contact', 'true');
  appendText(documentRef, root, 'h3', 'neris-contact__heading', 'Department contact');
  appendText(documentRef, root, 'p', 'neris-contact__name', firstValue(attributes, ['name']) || 'Department name not published');
  const physical = address(attributes);
  if (physical) {
    appendText(documentRef, root, 'span', 'neris-contact__label', 'Physical / HQ address');
    appendText(documentRef, root, 'p', 'neris-contact__address', physical);
  }
  const mailing = address(attributes, 'mail_');
  if (mailing && mailing.toLocaleLowerCase() !== physical.toLocaleLowerCase()) {
    appendText(documentRef, root, 'span', 'neris-contact__label', 'Mailing address');
    appendText(documentRef, root, 'p', 'neris-contact__address', mailing);
  }
  const website = normalizeWebsite(firstValue(attributes, ['website']));
  if (website) appendSafeLink(documentRef, root, { label: 'Open official department website', href: website, className: 'neris-contact__link' });
  const phone = normalizePhone(firstValue(attributes, PHONE_FIELDS));
  const email = normalizeEmail(firstValue(attributes, EMAIL_FIELDS));
  if (phone) appendSafeLink(documentRef, root, { label: phone.label, href: phone.href, className: 'neris-contact__link' });
  if (email) appendSafeLink(documentRef, root, { label: email, href: `mailto:${email}`, className: 'neris-contact__link' });
  if (!phone && !email) appendText(documentRef, root, 'p', 'neris-contact__muted', 'NERIS does not publish phone/email for this record.');
  appendText(documentRef, root, 'p', 'neris-contact__source', `Contact details read live from the authoritative NERIS department record · refreshed ${refreshedAt.toLocaleString()}. Operational availability remains unverified.`);
  return root;
}

function buildMessage(documentRef, message) {
  const root = documentRef.createElement('section');
  root.className = 'neris-contact neris-contact--unavailable';
  root.setAttribute('data-neris-contact', 'true');
  appendText(documentRef, root, 'h3', 'neris-contact__heading', 'Department contact');
  appendText(documentRef, root, 'p', 'neris-contact__muted', message);
  return root;
}

function markNerisContactContent(content) {
  contactContentInstances.add(content);
  for (const target of [content, content.creator]) {
    try {
      Object.defineProperty(target, CONTACT_MARKER, { value: true, configurable: false, enumerable: false });
    } catch {
      // ArcGIS Accessor instances can reject expando properties; the WeakSet/Set remains authoritative.
    }
  }
  return content;
}

function isNerisContactContent(content) {
  if (!content || (typeof content !== 'object' && typeof content !== 'function')) return false;
  return contactContentInstances.has(content) || content[CONTACT_MARKER] === true || content.creator?.[CONTACT_MARKER] === true;
}

function isCustomContentInstance(content) {
  return Boolean(content && typeof content === 'object' && typeof content.creator === 'function');
}

export function createNerisContactContent({ CustomContent, resolver, mode = 'station', documentRef = globalThis.document, now = () => new Date() } = {}) {
  if (typeof CustomContent !== 'function') throw new TypeError('The ArcGIS CustomContent constructor is required.');
  if (typeof resolver !== 'function') throw new TypeError('A NERIS contact resolver is required.');
  const creator = async input => {
    const identity = identityFromAttributes(popupAttributes(input), mode);
    if (!identity.departmentId && !identity.departmentName) return buildMessage(documentRef, 'Contact lookup unavailable: this record does not identify a department.');
    try {
      const feature = await resolver(identity);
      if (!feature) return buildMessage(documentRef, 'No authoritative NERIS department contact record was found.');
      return buildNerisContactElement(feature.attributes || feature, { documentRef, refreshedAt: now() });
    } catch {
      return buildMessage(documentRef, 'Contact lookup unavailable. Other popup details remain available.');
    }
  };
  return markNerisContactContent(new CustomContent({ outFields: ['*'], creator }));
}

export function appendNerisContactContent(popupTemplate, contactContent) {
  if (!popupTemplate || !isCustomContentInstance(contactContent)) return popupTemplate;
  if (!isNerisContactContent(contactContent)) markNerisContactContent(contactContent);
  const existing = popupTemplate.content?.toArray ? popupTemplate.content.toArray() : Array.isArray(popupTemplate.content) ? [...popupTemplate.content] : popupTemplate.content == null ? [] : [popupTemplate.content];
  if (!existing.some(isNerisContactContent)) popupTemplate.content = [...existing, contactContent];
  return popupTemplate;
}

export function hasNerisContactContent(popupTemplate) {
  const content = popupTemplate?.content?.toArray ? popupTemplate.content.toArray() : Array.isArray(popupTemplate?.content) ? popupTemplate.content : [popupTemplate?.content];
  return content.some(isNerisContactContent);
}
