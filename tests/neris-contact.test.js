import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  NERIS_CONTACT_CACHE_TTL_MS,
  appendNerisContactContent,
  buildNerisContactElement,
  createNerisContactContent,
  createNerisContactResolver,
  escapeSqlLiteral,
  hasNerisContactContent,
  normalizeEmail,
  normalizePhone,
  normalizeWebsite
} from '../src/neris-contact.js';

class FakeNode {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.attributes = {}; this.textContent = ''; }
  append(...children) { this.children.push(...children); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
}
const fakeDocument = { createElement: tag => new FakeNode(tag) };
class FakeCustomContent {
  constructor(properties) { Object.assign(this, properties); this.type = 'custom'; }
}
const walk = node => [node, ...node.children.flatMap(child => child instanceof FakeNode ? walk(child) : [])];
const textOf = node => walk(node).map(item => item.textContent).filter(Boolean).join(' | ');

function queryLayer(handler) {
  const queries = [];
  return {
    queries,
    createQuery() { return {}; },
    async queryFeatures(query) { queries.push({ ...query, outFields:[...query.outFields] }); return handler(query, queries.length); }
  };
}

test('queries exact department ID first, then exact escaped name fallback with bounded query settings', async () => {
  const layer = queryLayer(query => ({ features: query.where.startsWith('neris_id') ? [] : [{ attributes:{ name:"Chief's Department" } }] }));
  const resolve = createNerisContactResolver({ departmentLayer:layer });
  const result = await resolve({ departmentId:"D'1", departmentName:"Chief's Department" });
  assert.equal(result.attributes.name, "Chief's Department");
  assert.deepEqual(layer.queries.map(query => query.where), ["neris_id = 'D''1'", "name = 'Chief''s Department'"]);
  for (const query of layer.queries) {
    assert.deepEqual(query.outFields, ['*']);
    assert.equal(query.returnGeometry, false);
    assert.equal(query.num, 1);
  }
  assert.equal(escapeSqlLiteral("O'Brien"), "O''Brien");
});

test('promise cache reuses live requests, expires at five minutes, stays bounded, and failures do not poison it', async () => {
  let now = 0, calls = 0, fail = true;
  const layer = queryLayer(async () => {
    calls++;
    if (fail) throw new Error('offline');
    return { features:[{ attributes:{ neris_id:'D1' } }] };
  });
  const resolve = createNerisContactResolver({ departmentLayer:layer, now:()=>now, maxEntries:2 });
  await assert.rejects(resolve({ departmentId:'D1' }), /offline/);
  assert.equal(resolve.cache.size, 0);
  fail = false;
  const first = resolve({ departmentId:'D1' });
  assert.equal(first, resolve({ departmentId:'D1' }));
  await first;
  assert.equal(calls, 2);
  now = NERIS_CONTACT_CACHE_TTL_MS - 1;
  await resolve({ departmentId:'D1' });
  assert.equal(calls, 2);
  now = NERIS_CONTACT_CACHE_TTL_MS + 1;
  await resolve({ departmentId:'D1' });
  assert.equal(calls, 3);
  await resolve({ departmentId:'D2' });
  await resolve({ departmentId:'D3' });
  assert.equal(resolve.cache.size, 2);
});

test('accepts only safe website, email, and phone targets', () => {
  assert.equal(normalizeWebsite('fire.example.gov'), 'https://fire.example.gov/');
  assert.equal(normalizeWebsite('https://fire.example.gov/contact'), 'https://fire.example.gov/contact');
  for (const value of ['javascript:alert(1)','data:text/html,x','file:///tmp/x','not a host','https://user:pass@example.gov']) assert.equal(normalizeWebsite(value), null);
  assert.equal(normalizeEmail('dispatch@example.gov'), 'dispatch@example.gov');
  for (const value of ['bad address@example.gov','x@localhost','a\nb@example.gov']) assert.equal(normalizeEmail(value), null);
  assert.deepEqual(normalizePhone('+1 (916) 555-0123'), { label:'+1 (916) 555-0123', href:'tel:+19165550123' });
  for (const value of ['911','555-CALL-NOW','+1234567890123456']) assert.equal(normalizePhone(value), null);
});

test('builds contact DOM with text only, secure official link, differing mailing address, and honest phone/email fallback', () => {
  const malicious = '<img src=x onerror=alert(1)>';
  const root = buildNerisContactElement({
    name:malicious,
    address_line_1:'1 Main St', city:'Sacramento', state:'CA', zip_code:'95814',
    mail_address_line_1:'PO Box 1', mail_city:'Sacramento', mail_state:'CA', mail_zip_code:'95812',
    website:'fire.example.gov'
  }, { documentRef:fakeDocument, refreshedAt:new Date('2026-11-13T12:00:00Z') });
  const nodes = walk(root), links = nodes.filter(node => node.tagName === 'A');
  assert.match(textOf(root), /Department contact/);
  assert.match(textOf(root), /<img src=x onerror=alert\(1\)>/);
  assert.match(textOf(root), /Physical \/ HQ address/);
  assert.match(textOf(root), /Mailing address/);
  assert.match(textOf(root), /NERIS does not publish phone\/email for this record/);
  assert.match(textOf(root), /Operational availability remains unverified/);
  assert.equal(links.length, 1);
  assert.equal(links[0].textContent, 'Open official department website');
  assert.equal(links[0].href, 'https://fire.example.gov/');
  assert.equal(links[0].target, '_blank');
  assert.equal(links[0].rel, 'noopener noreferrer');
  assert.equal(nodes.some(node => Object.hasOwn(node, 'innerHTML')), false);
});

test('renders future allowlisted phone/email safely and omits duplicate mailing address', () => {
  const root = buildNerisContactElement({ name:'Department', address_line_1:'1 Main', mail_address_line_1:'1 Main', phone_number:'916-555-0123', email_address:'ops@example.gov' }, { documentRef:fakeDocument });
  const links = walk(root).filter(node => node.tagName === 'A');
  assert.deepEqual(links.map(link => link.href), ['tel:9165550123','mailto:ops@example.gov']);
  assert.doesNotMatch(textOf(root), /Mailing address/);
  assert.doesNotMatch(textOf(root), /does not publish phone\/email/);
});

test('popup content uses station department ID, department own ID, and non-blocking unavailable messages', async () => {
  const identities = [];
  const resolver = async identity => { identities.push(identity); return { attributes:{ name:'Resolved Department' } }; };
  const station = createNerisContactContent({ CustomContent:FakeCustomContent, resolver, mode:'station', documentRef:fakeDocument, now:()=>new Date(0) });
  const department = createNerisContactContent({ CustomContent:FakeCustomContent, resolver, mode:'department', documentRef:fakeDocument, now:()=>new Date(0) });
  assert.ok(station instanceof FakeCustomContent);
  assert.deepEqual(station.outFields, ['*']);
  assert.equal(typeof station.creator, 'function');
  await station.creator({ graphic:{ attributes:{ department_neris_id:'D1', department_name:'Name' } } });
  await department.creator({ attributes:{ neris_id:'D2', name:'Other' } });
  assert.deepEqual(identities, [{departmentId:'D1',departmentName:'Name'},{departmentId:'D2',departmentName:'Other'}]);
  const failed = createNerisContactContent({ CustomContent:FakeCustomContent, resolver:async()=>{ throw new Error('offline'); }, documentRef:fakeDocument });
  assert.match(textOf(await failed.creator({ attributes:{ DepartmentId:'D1' } })), /Contact lookup unavailable/);
  assert.match(textOf(await station.creator({ attributes:{} })), /does not identify a department/);
});

test('appends a CustomContent instance once, preserves saved content, and rejects raw function entries', () => {
  const saved = { title:'Saved title', content:[{type:'text',text:'Saved authoritative content'}] };
  const contact = createNerisContactContent({ CustomContent:FakeCustomContent, resolver:async()=>null, documentRef:fakeDocument });
  const rawFunction = async () => fakeDocument.createElement('section');
  appendNerisContactContent(saved, rawFunction);
  assert.equal(saved.content.length, 1);
  appendNerisContactContent(saved, contact);
  appendNerisContactContent(saved, contact);
  assert.equal(saved.title, 'Saved title');
  assert.equal(saved.content[0].text, 'Saved authoritative content');
  assert.equal(saved.content.length, 2);
  assert.ok(saved.content[1] instanceof FakeCustomContent);
  assert.equal(typeof saved.content[1].creator, 'function');
  assert.deepEqual(saved.content[1].outFields, ['*']);
  assert.equal(saved.content.some(item => typeof item === 'function'), false);
  assert.equal(hasNerisContactContent(saved), true);
});

test('static integration covers NERIS popup contacts, department ID propagation, safe DOM, CSS, and cache versions', async () => {
  const root = new URL('../', import.meta.url);
  const [neris, reference, discovery, moduleSource, css, index] = await Promise.all([
    readFile(new URL('src/neris.js',root),'utf8'), readFile(new URL('src/neris-reference.js',root),'utf8'),
    readFile(new URL('src/neris-discovery.js',root),'utf8'), readFile(new URL('src/neris-contact.js',root),'utf8'),
    readFile(new URL('styles/app.css',root),'utf8'), readFile(new URL('index.html',root),'utf8')
  ]);
  assert.equal((neris.match(/createNerisContactContent\(/g) || []).length, 2);
  assert.match(neris, /content:\[departmentSummaryContent,departmentContactContent,departmentPdfContent\]/);
  assert.match(neris, /stationContactContent/);
  assert.match(reference, /popupTemplate:stationPopupTemplate\(contactContent, equipmentContent, pdfContent\)/);
  assert.match(discovery, /departmentId: text\(station\.department_neris_id\)/);
  assert.match(neris, /department_neris_id:candidate\.departmentId/);
  assert.doesNotMatch(moduleSource, /innerHTML/);
  assert.match(moduleSource, /textContent = text/);
  assert.match(css, /\.neris-contact__link:focus-visible/);
  assert.match(index, /app\.js\?v=\d{8}-\d+/);
  assert.match(index, /app\.css\?v=\d{8}-\d+/);
  assert.match(neris, /neris-contact\.js\?v=20261214-1/);
  assert.match(reference, /neris-contact\.js\?v=20261214-1/);
});
