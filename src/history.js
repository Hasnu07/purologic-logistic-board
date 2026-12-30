// The history of one watch: every time it was with us, with its pictures and papers. The same watch is known by its serial number.
// No price, value or cost is ever on it, so it can be handed to a buyer.
const D = require('./db');
const { db } = D;
const F = require('./format');

const plain = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const brand = (w) => { const b = String(w.brand || '').trim().toLowerCase(); return b === 'other' ? '' : b; };
// Four letters or numbers at least: a serial like "1" or "n/a" would tie strangers together. Two known brands must agree.
const same = (a, b) => a.id === b.id || (plain(a.serial).length >= 4 && plain(a.serial) === plain(b.serial) && (!brand(a) || !brand(b) || brand(a) === brand(b)));

// Each step once, at the time it was first reached. What was typed on an update is not told here.
function steps(events) {
  const out = [];
  for (const e of events.filter((x) => x.status !== F.DECLINED)) if (!out.length || out[out.length - 1].status !== e.status) out.push({ status: e.status, at: e.created_at });
  return out;
}
const byTime = (a, b) => a.at.localeCompare(b.at);

// `row` is the shipment as this person may see it, `whole` whether everything on it is theirs to see, `open` whether the check is done for them.
function trip(row, w, { whole, open }) {
  const files = (table, extra = '') => db.prepare(`SELECT * FROM ${table} WHERE shipment_id = ? AND (watch_id = ?${whole ? ' OR watch_id IS NULL' : ''}) ${extra} ORDER BY id`).all(row.id, w.id);
  return { sid: row.id, shipment_no: row.shipment_no, status: row.status, from: row.origin, to: w.dest || row.destination, courier: row.courier, awb: row.awb,
    signed_by: whole ? row.signed_by : '', delivered_at: row.delivered_at, at: row.collected_at || row.created_at, watch: w,
    steps: steps(db.prepare('SELECT status, created_at FROM events WHERE shipment_id = ? ORDER BY created_at, id').all(row.id)),
    photos: open ? files('photos') : [], docs: files('docs') };
}
function done(trips, id) {
  if (!trips.length) return null;
  trips.sort((a, b) => -byTime(a, b));
  const w = (trips.find((t) => t.watch.id === id) || trips[0]).watch, all = trips.flatMap((t) => t.photos);
  return { w, trips, cover: all.find((p) => !p.accessory && p.watch_id) || all.find((p) => !p.accessory) || null };
}
function forTeam(id) {
  const me = db.prepare('SELECT * FROM watches WHERE id = ?').get(id);
  if (!me) return null;
  const trips = [];
  for (const r of db.prepare("SELECT id, shipment_id, serial, brand FROM watches WHERE id = ? OR serial <> ''").all(id).filter((x) => same(me, x))) {
    const w = D.watchesOf(r.shipment_id).find((x) => x.id === r.id), row = db.prepare('SELECT * FROM shipments WHERE id = ?').get(r.shipment_id);
    trips.push(trip(row, w, { whole: D.watchesOf(r.shipment_id).length === 1, open: true }));
  }
  return done(trips, id);
}
// Only from the client's own shipments and their own watches in them, as asShown() gives them (wants req.ships).
function forClient(ships, id) {
  const mine = ships.flatMap((x) => x.part.mine.map((w) => ({ x, w }))), me = mine.find((o) => o.w.id === id);
  if (!me) return null;
  return done(mine.filter((o) => same(me.w, o.w)).map(({ x, w }) => {
    const t = trip(x, w, { whole: x.part.whole, open: F.seesInspection(x.status) });
    // With several watches of theirs in one box, a paper of the whole box still belongs on each one's page.
    return { ...t, docs: t.docs.filter((d) => F.docForClient(d, x)), watch: F.seesInspection(x.status) ? w : { ...w, condition: '', condition_note: '', check_note: '', accessories: [] } };
  }), id);
}

module.exports = { forTeam, forClient };
