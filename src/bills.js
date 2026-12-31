// The invoice a client gets from us. Not to be confused with `invoices`, which are the ones we have to pay.
// It is made from that client's own part of a shipment, so it never carries another client's watch or anything we paid. What it
// says is written down when it is made: a price changed later does not change an invoice that was already handed over.
const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const D = require('./db');
const { db } = D;
const F = require('./format');

// The client's own number and no route, also on an invoice made before those rules. The amounts are always the ones written down.
const read = (b) => (b ? { ...b, ...JSON.parse(b.data), shipment_no: D.clientNo(b.client_id, b.shipment_id), way: '' } : null);
const get = (id) => read(db.prepare('SELECT * FROM bills WHERE id = ?').get(id));
const rowOf = (clientId, shipmentId) => { const u = D.getUser(clientId); return u && u.role === 'client' ? { u, x: D.clientShipments(u).find((y) => y.id === shipmentId) || null } : { u: null, x: null }; };
const ready = (x) => !!x && F.isBillable({ ...x, cost: x.part.cost }) && x.part.cost > 0;

// A new one takes the place of the one before it for the same client and shipment.
function make(clientId, shipmentId, byName) {
  const { u, x } = rowOf(clientId, shipmentId);
  if (!ready(x)) return null;
  const set = D.getSettings();
  const lines = x.part.mine.filter((w) => w.price !== null && w.price !== undefined)
    .map((w) => ({ text: [w.brand === 'Other' ? '' : w.brand, w.watch].filter(Boolean).join(' '), sub: [w.watch_no, w.reference && 'ref. ' + w.reference, w.serial && 'serial ' + w.serial].filter(Boolean).join(', '), amount: w.price }));
  if (x.part.extra !== null && x.part.extra !== undefined) lines.push({ text: x.price_extra_label || 'For the whole shipment', sub: '', amount: x.part.extra });
  // The four figures of the client's own page, as they were on the day it was made.
  const { total, discount, writeoff, paid, left, credit } = x.four, sums = [['Total cost', total], ...(discount ? [['Discount', -discount]] : []), ...(writeoff ? [['Rounded off', -writeoff]] : []), ['Paid', -paid], ...(credit ? [['Of it in your credit', credit]] : [])];
  const data = { shipment_no: x.shipment_no, lines, sums, left,
    to: { name: u.name, no: u.number, address: u.address || (x.part.holder !== false ? x.addr_lines : '') || '', city: u.city || '' },
    from: { name: set.company_name, address: set.sender_address }, note: set.bill_note };
  return D.tx(() => {
    db.prepare('UPDATE bills SET void = 1 WHERE client_id = ? AND shipment_id = ?').run(u.id, x.id);
    const id = Number(db.prepare('INSERT INTO bills(bill_no, client_id, shipment_id, data, total, currency, by_name, created_at) VALUES(?,?,?,?,?,?,?,?)')
      .run(D.nextNumber('bill'), u.id, x.id, JSON.stringify(data), x.part.cost, set.currency, byName, D.now()).lastInsertRowid);
    return get(id);
  });
}
// Everyone on a shipment who has a price they agreed to, with their invoice when there is one.
function forShipment(shipmentId) {
  const ids = db.prepare('SELECT DISTINCT COALESCE(w.client_id, s.client_id) id FROM shipments s LEFT JOIN watches w ON w.shipment_id = s.id WHERE s.id = ?').all(shipmentId);
  return ids.map(({ id }) => ({ ...rowOf(id, shipmentId), bill: read(db.prepare('SELECT * FROM bills WHERE client_id = ? AND shipment_id = ? AND void = 0').get(id, shipmentId)) }))
    .filter((o) => o.u && (ready(o.x) || o.bill))
    .map((o) => ({ client: { id: o.u.id, name: o.u.name }, total: o.x ? o.x.part.cost : null, ready: ready(o.x), bill: o.bill, old: !!o.bill && (!ready(o.x) || Math.abs(o.bill.total - o.x.part.cost) > 0.004) }));
}
// Theirs to see only while the work is finalized, like the price itself.
const open = (b) => !!(db.prepare('SELECT locked FROM shipments WHERE id = ?').get(b.shipment_id) || {}).locked;
const forClient = (clientId) => db.prepare('SELECT b.* FROM bills b JOIN shipments s ON s.id = b.shipment_id WHERE b.client_id = ? AND b.void = 0 AND s.locked = 1 ORDER BY b.id DESC').all(clientId).map(read);

// The PDF's built-in letters are Western ones. Anything else is shown as "?" rather than failing the whole invoice.
const clean = (font, t) => { t = String(t || '').replace(/\s+/g, ' ').trim(); try { font.widthOfTextAtSize(t, 10); return t; } catch { return [...t].map((c) => { try { font.widthOfTextAtSize(c, 10); return c; } catch { return '?'; } }).join(''); } };
function wrap(font, text, size, width) {
  const out = [];
  let line = '';
  for (let word of clean(font, text).split(' ')) {
    while (font.widthOfTextAtSize(word, size) > width) { let n = word.length - 1; while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--; if (line) { out.push(line); line = ''; } out.push(word.slice(0, n)); word = word.slice(n); }
    const next = line ? line + ' ' + word : word;
    if (font.widthOfTextAtSize(next, size) > width) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}
async function pdf(b) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice ${b.bill_no}`); doc.setAuthor(b.from.name); doc.setCreator(F.APP_NAME);
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(fs.readFileSync(path.join(__dirname, '..', 'public', 'icons', 'icon-192.png')));
  const W = 595.28, L = 48, R = W - 48, ink = rgb(0.09, 0.08, 0.1), soft = rgb(0.4, 0.38, 0.43), rule = rgb(0.86, 0.85, 0.88);
  let page, y;
  const put = (t, x, { f = font, size = 10, color = ink, right = false } = {}) => { t = clean(f, t); page.drawText(t, { x: right ? x - f.widthOfTextAtSize(t, size) : x, y, size, font: f, color }); };
  const line = () => page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.8, color: rule });
  const fresh = () => { page = doc.addPage([W, 841.89]); y = 780; };
  const need = (h) => { if (y - h < 56) { fresh(); } };
  fresh();
  page.drawImage(logo, { x: L, y: y - 18, width: 44, height: 44 });
  y += 4; put(b.from.name, L + 56, { f: bold, size: 16 });
  put('Invoice', R, { f: bold, size: 24, right: true });
  y -= 18; put(b.bill_no, R, { f: bold, size: 12, right: true });
  y -= 15; put(F.fmtDate(b.created_at), R, { color: soft, right: true });
  if (b.void) { y -= 16; put('Cancelled', R, { f: bold, size: 12, color: rgb(0.75, 0.1, 0.12), right: true }); }
  y = 712;
  const from = String(b.from.address || '').split(/\r?\n/).filter((x) => x.trim()), to = [b.to.name, 'Client number ' + b.to.no, ...String(b.to.address || b.to.city || '').split(/\r?\n/).filter((x) => x.trim())];
  const col = (head, rows, x) => { y = 712; put(head, x, { f: bold, size: 9, color: soft }); y -= 16; rows.slice(0, 9).forEach((t, i) => { for (const l of wrap(i ? font : bold, t, 10.5, 230)) { put(l, x, { f: i ? font : bold, size: 10.5 }); y -= 14; } }); return y; };
  y = Math.min(col('To', to, L), col('From', [b.from.name, ...from], 315)) - 18;
  put(b.shipment_no, L, { f: bold, size: 12 });
  y -= 14; line(); y -= 17;
  put('What it is for', L, { size: 9, f: bold, color: soft }); put('Amount', R, { size: 9, f: bold, color: soft, right: true });
  y -= 9; line();
  for (const l of b.lines) {
    const rows = wrap(font, l.text, 11, 380), subs = l.sub ? wrap(font, l.sub, 9, 380) : [];
    need(rows.length * 14 + subs.length * 12 + 24);
    y -= 19; put(F.money(l.amount, b.currency), R, { size: 11, right: true });
    rows.forEach((t, i) => { if (i) y -= 14; put(t, L, { size: 11 }); });
    for (const t of subs) { y -= 13; put(t, L, { size: 9, color: soft }); }
    y -= 10; line();
  }
  // An invoice from before these figures shows its total only.
  need(60 + (b.sums || []).length * 18); y -= 28;
  for (const [k, v] of b.sums || []) { put(k, L, { size: 11 }); put((v < 0 ? '-' : '') + F.money(Math.abs(v), b.currency), R, { size: 11, right: true }); y -= 18; }
  if (b.sums) y -= 6;
  put(b.sums ? 'Remaining' : 'Total to pay', L, { f: bold, size: 13 }); put(F.money(b.sums ? b.left : b.total, b.currency), R, { f: bold, size: 16, right: true });
  const how = String(b.note || '').split(/\r?\n/).filter((x) => x.trim());
  if (how.length) {
    need(how.length * 15 + 60); y -= 42; put('How to pay', L, { f: bold, size: 9, color: soft });
    y -= 4; for (const t of how) for (const l of wrap(font, t, 10.5, R - L)) { need(16); y -= 15; put(l, L, { size: 10.5 }); }
  }
  return Buffer.from(await doc.save());
}

module.exports = { make, get, open, forShipment, forClient, pdf };
