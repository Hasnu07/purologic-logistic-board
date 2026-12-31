// Admin portal. Roles: admin = everything; staff = shipments, watches, updates, files;
// courier = the update portal, plus read-only shipments and watches.
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');
const D = require('../db');
const { db } = D;
const A = require('../auth');
const F = require('../format');
const E = require('../export');
const P = require('../password');
const B = require('../board');
const Mail = require('../mail');
const Backup = require('../backup');
const Bills = require('../bills');
const History = require('../history');
const { watchName, canFollow, tellText, tellAll } = require('../tell');

const r = express.Router();
r.use(A.requireRole('admin', 'staff', 'courier'));
const editor = A.requireRole('admin', 'staff');
const admin = A.requireRole('admin');

const s = (v) => (typeof v === 'string' ? v.trim() : '');
const num = (v) => {
  const t = s(v).replace(/,/g, '');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const sum = (rows, f) => rows.reduce((a, x) => a + f(x), 0);
const ms = (iso) => new Date(iso).getTime();
const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); };
const dayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const monthName = () => new Date().toLocaleString('en-GB', { month: 'long' });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' };
function uploader(types) {
  return multer({
    storage: multer.diskStorage({
      destination: D.UPLOADS,
      filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + EXT[file.mimetype])
    }),
    limits: { fileSize: 15 * 1024 * 1024, files: 12 },
    fileFilter: (req, file, cb) => cb(null, types.includes(file.mimetype))
  });
}
const photoUpload = uploader(['image/jpeg', 'image/png', 'image/webp']);
const docUpload = uploader(Object.keys(EXT));
const removeFile = (filename) => { fs.unlink(path.join(D.UPLOADS, path.basename(filename)), () => {}); require('../thumbs').drop(filename); };

// Where a small form came from, when it says so. Only ever a page of this board.
const backTo = (req, otherwise) => (/^\/admin\/[\w\/?=&#-]*$/.test(s(req.body.back)) ? s(req.body.back) : otherwise);
const getShipment = (req) => db.prepare('SELECT * FROM shipments WHERE id = ?').get(Number(req.params.id));

// The cost names offered on the shipment screen. Editable, and anything typed is kept for next time.
// Currency rates, and a cost's worth in the board's currency.
// The euro has one rate on the whole board: the one the invoices are counted with (Team and settings, or the Costs tab).
const rates = () => {
  const set = D.getSettings();
  let t = JSON.parse(D.DEFAULTS.rates);
  try { t = { ...t, ...JSON.parse(set.rates) }; } catch { /* the defaults do */ }
  t.EUR = (Number(set.fx_eur_to_usd) || 1.07) * (Number(t.USD) || 1);
  return t;
};
const inBoardCurrency = (amount, currency, cur) => (!currency || currency === cur ? amount : Math.round(amount * ((rates()[currency] || 1) / (rates()[cur] || 1)) * 100) / 100);
const costLabels = () => D.getSettings().cost_labels.split(',').map((x) => x.trim()).filter(Boolean);
function rememberLabel(label) {
  const list = costLabels();
  if (label && list.length < 40 && !list.some((x) => x.toLowerCase() === label.toLowerCase())) {
    D.setSetting('cost_labels', [...list, label].join(', '));
  }
}

// What needs attention, in words, for the cards on the right of several screens.
function attentionCards(rows, boss) {
  // Prices are an admin's job, so nobody else is asked for one.
  return rows.filter((x) => F.needsAttention(x) && (boss || x.status === F.DECLINED || x.status === 'Customs hold')).map((x) => {
    if (x.status === F.DECLINED) {
      return { tone: 'note-coral', title: `${x.shipment_no} was declined by the client`, sub: `${x.watch_label}. Read their reason on the shipment, put it right and ask again.`, link: `/admin/shipments/${x.id}`, action: 'Open the shipment' };
    }
    if (x.status === 'Customs hold') {
      return { tone: 'note-coral', title: `${x.shipment_no} on customs hold`, sub: `${x.watch_label}${x.destination ? ', ' + x.destination : ''}.`, link: `/admin/shipments/${x.id}`, action: 'Post an update' };
    }
    if (x.quote_status === F.QUOTE_SENT) {
      return { tone: 'note-amber', title: `${x.shipment_no} is waiting for the client`, sub: `The price has gone to them for approval. Nothing moves past the inspection until they answer.`, link: `/admin/shipments/${x.id}#price`, action: 'Open the price' };
    }
    return { tone: 'note-amber', title: `${x.shipment_no} has no price yet`, sub: `${x.watch_label}, ${F.say(x.status).toLowerCase()} since ${F.fmtDay(x.collected_at)}. The client cannot see a total yet.`, link: `/admin/shipments/${x.id}#price`, action: 'Set the price' };
  });
}

// Whatever was just saved (a cost, a value, a rate), prices that are the cost plus a percentage follow it before the page is shown again.
// A price a client already paid on stands still. When a save would have changed it, the message says so.
r.use((req, res, next) => {
  if (req.method !== 'POST' || req.user.role !== 'admin') return next();
  const waiting = () => new Map([...new Set([...D.holds()].map((k) => Number(k.split(':')[1])))].map((id) => [id, D.priceWaiting(id)]).filter((x) => x[1]));
  const was = waiting(), go = res.redirect.bind(res), flash = res.flash;
  let said = null;
  res.flash = (text, type) => { said = [text, type]; flash(text, type); };
  res.redirect = (...a) => {
    D.reprice();
    for (const [id, w] of waiting()) {
      if ((was.get(id) || { next: w.now }).next === w.next || !said || said[1] === 'err') continue;
      const { shipment_no } = db.prepare('SELECT shipment_no FROM shipments WHERE id = ?').get(id);
      flash(`${said[0]} The price of ${shipment_no} stays at ${F.money(w.now, res.locals.cur)}, because ${F.listOf(w.names)} already paid on it. To charge ${F.money(w.next, res.locals.cur)}, open its Cost tab and press Use the new price.`);
    }
    go(...a);
  };
  next();
});
// Working on one client's part of a shipment, a saved form comes back to that part and not to the whole box.
r.use((req, res, next) => {
  const seen = req.method === 'POST' && String(req.get('referer') || '').match(/\/admin\/shipments\/(\d+)\?client=(\d+)/);
  if (seen) {
    const go = res.redirect.bind(res), at = '/admin/shipments/' + seen[1];
    res.redirect = (to) => go(typeof to === 'string' && (to === at || to.startsWith(at + '#')) ? at + '?client=' + seen[2] + to.slice(at.length) : to);
  }
  next();
});

// The bell in the header shows a dot when something needs attention.
r.use((req, res, next) => {
  res.locals.alerts = req.user.role === 'courier' ? 0 : db.prepare(
    "SELECT COUNT(*) n FROM shipments WHERE status NOT IN ('Delivered','Returned to sender') AND (status = 'Customs hold' OR cost IS NULL)").get().n;
  res.locals.openRequests = req.user.role === 'courier' ? 0 : db.prepare("SELECT COUNT(*) n FROM requests WHERE status = 'open'").get().n;
  // Two figures beside the name in the top bar: what is open, and what is waiting on someone.
  const active = db.prepare("SELECT COUNT(*) n FROM shipments WHERE status NOT IN ('Delivered','Returned to sender')").get().n;
  const today = db.prepare('SELECT COUNT(*) n FROM shipments WHERE created_at >= ?').get(dayStart().toISOString()).n;
  const waiting = db.prepare('SELECT COUNT(*) n FROM shipments WHERE status = ?').get(F.AWAIT_CONF).n;
  res.locals.bar = [
    { label: 'Active', note: today ? '+' + today + ' today' : '', value: active + ' shipment' + (active === 1 ? '' : 's'), href: '/admin/shipments?tab=active' },
    req.user.role === 'courier'
      ? { label: 'With the client', value: waiting + ' to confirm', href: '/admin/shipments?tab=active' }
      : { label: 'Needs you', note: res.locals.alerts ? String(res.locals.alerts) : '', tone: 'bad', value: res.locals.alerts ? 'Attention' : 'All clear', href: '/admin/shipments?tab=attention' }
  ];
  next();
});

r.get('/help', (req, res) => res.render('help', { title: 'How to use it', nav: 'help', site: siteOf(req) }));

// ---------- where the watches are, for Home and the Watches page ----------
// Where a watch stands, in the four places it can be while it is ours to look after, then the two after.
const placeOf = (x) => (F.isClosed(x.status) ? 'delivered' : F.isMoving(x.status) ? 'moving' : F.isAwaiting(x.status) ? 'incoming'
  : x.status === F.PACKING || x.status === 'Packed' || (x.status === F.CONFIRMED && x.quote_status === F.QUOTE_OK) ? 'ready'
  : F.stepIndex(x.status) === 1 ? 'received' : 'stock');
// Spelling of a place is matched loosely: "Dubai" and "dubai " are one place.
const placeKey = (x) => (x.destination || '').trim().toLowerCase() || '-';
// How many watches go to each delivery location: still to deliver, ready to go now, and in all.
function deliveryPlaces(watches) {
  const by = new Map();
  for (const x of watches) {
    const k = placeKey(x);
    if (!by.has(k)) by.set(k, { key: k, name: (x.destination || '').trim() || 'No delivery location yet', total: 0, toDeliver: 0, ready: 0, value: 0 });
    const l = by.get(k);
    l.total++;
    if (!F.isClosed(x.status)) { l.toDeliver++; l.value += x.value || 0; }
    if (placeOf(x) === 'ready') l.ready++;
  }
  return [...by.values()].sort((a, b) => b.toDeliver - a.toDeliver || a.name.localeCompare(b.name));
}
// One picture per watch for its card: its own first, or else one of the whole shipment.
function watchPictures(watches) {
  const thumbs = new Map();
  if (!watches.length) return thumbs;
  const ids = [...new Set(watches.map((x) => x.id))];
  const pics = db.prepare(`SELECT id, shipment_id, watch_id, label = ? AS catalogue FROM photos WHERE accessory = '' AND shipment_id IN (${ids.map(() => '?').join(',')}) ORDER BY label = ?, id`).all(F.CATALOGUE_TAG, ...ids, F.CATALOGUE_TAG);
  for (const x of watches) {
    const p = pics.find((p) => p.watch_id === x.watch_row_id) || pics.find((p) => p.shipment_id === x.id && !p.watch_id);
    if (p) thumbs.set(x.watch_row_id, p);
  }
  return thumbs;
}

// The pictures of the watches on each shipment, for the lists: shipment id -> pictures, each once.
function shipPictures(watches = D.listWatches()) {
  const pics = watchPictures(watches), by = new Map();
  for (const w of watches) {
    const p = pics.get(w.watch_row_id), on = by.get(w.id) || [];
    if (p && !on.some((x) => x.id === p.id)) on.push(p);
    by.set(w.id, on);
  }
  return by;
}

// ---------- a message to a client, ready to send (the words are in src/tell.js) ----------
// WhatsApp opens the right chat only for a number with its country code. Without one it asks who to send it to: better than a stranger.
const waNumber = (phone) => { const t = s(phone).replace(/[\s().-]/g, ''), m = /^(?:\+|00)([1-9]\d{7,14})$/.exec(t); return m ? m[1] : ''; };
const tell = (u, text) => ({ id: u.id, name: u.name, phone: waNumber(u.phone) ? u.phone : '', href: 'https://wa.me/' + waNumber(u.phone) + '?text=' + encodeURIComponent(text), text });
const siteOf = (req) => req.protocol + '://' + req.get('host');

// ---------- overview ----------
// After this many days on the way we ask whether it arrived.
const LATE_DAYS = 7;
const many = (n, one, more) => n + ' ' + (n === 1 ? one : more || one + 's');
const daysSince = (iso) => Math.max(0, Math.round((dayStart() - new Date(iso).setHours(0, 0, 0, 0)) / 86400000));

// What waits on the person looking, most urgent first, each with one button. Prices and costs are an admin's job.
function todoList(open, all, requests, boss) {
  const out = [], page = (x) => '/admin/shipments/' + x.id, is = (...st) => open.filter((x) => st.includes(x.status));
  const add = (tone, icon, title, sub, link, action) => out.push({ tone, icon, title, sub, link, action });
  const to = (x) => many(x.watch_count, 'watch', 'watches') + (x.goes || x.destination ? ' to ' + (x.goes || x.destination) : '');
  for (const x of is('Customs hold')) add('bad', 'lock', `${x.shipment_no} is held at customs`, `${to(x)}, for ${many(x.days, 'day')}. Post an update when it moves.`, page(x), 'Open');
  for (const x of open.filter((x) => x.status === F.DECLINED || x.quote_status === F.QUOTE_NO)) add('bad', 'cross', `${x.shipment_no}: the client said no`, 'Read their reason, put it right and ask again.', page(x), 'See why');
  for (const x of open.filter((x) => x.late)) add('bad', 'truck', `${x.shipment_no}: did it arrive?`, `${to(x)}, on the way for ${x.days} days. If it arrived, press Delivered.`, page(x), 'Check it');
  // Delivered and nothing charged: money we have not asked for. Our own watches are nobody's bill, so a shipment with only those needs no price.
  const ours = Number(D.getSettings().own_client) || 0, free = boss ? all.filter((x) => x.cost === null && !F.isAwaiting(x.status) && D.watchesOf(x.id).some((w) => w.owner_id !== ours)) : [];
  for (const x of free.filter((x) => x.status === F.DELIVERED)) add('bad', 'tag', `${x.shipment_no} is delivered and has no price`, `It cost you ${F.money(D.shipmentCosts(x.id).total, D.getSettings().currency)}. Type what the client pays.`, `/admin/spend?open=${x.id}#made`, 'Set the price');
  if (requests.length) add('wait', 'inbox', requests.length === 1 ? `${requests[0].client_name} asks for a shipment` : requests.length + ' clients ask for a shipment', 'Open the request and turn it into a shipment.', '/admin/requests', 'See requests');
  for (const x of is(F.RECEIVED, F.OLD_RECEIVED, 'Collected', F.INSPECTING)) add('wait', 'watch', `${x.shipment_no}: check the watches`, `${many(x.watch_count, 'watch', 'watches')}. Tick what came with them, note the condition, add pictures.`, page(x), 'Check them');
  for (const x of open.filter((x) => placeOf(x) === 'ready')) add('wait', 'briefcase', `${x.shipment_no}: pack it and send it`, `${to(x)}. The client approved.`, page(x), 'Open');
  for (const x of open.filter((x) => (x.status === F.AWAIT_CONF || x.quote_status === F.QUOTE_SENT) && x.days >= 2)) add('wait', 'clock', `${x.shipment_no}: no answer from the client yet`, `Asked ${x.days} days ago. Call or message them.`, page(x), 'Open');
  for (const x of open.filter((x) => F.isAwaiting(x.status) && x.days >= 2)) add('wait', 'clock', `${x.shipment_no}: are the watches here?`, `Accepted ${x.days} days ago, not received yet.`, page(x), 'Open');
  if (!boss) return out;
  const bare0 = free.filter((x) => x.status !== F.DELIVERED);
  if (bare0.length === 1) add('', 'tag', `${bare0[0].shipment_no} has no price yet`, 'Type what the client pays, then you see what you made.', `/admin/spend?open=${bare0[0].id}#made`, 'Set the price');
  if (bare0.length > 1) add('', 'tag', bare0.length + ' shipments have no price yet', `Type what the clients pay, then you see what you made: ${bare0.slice(0, 3).map((x) => x.shipment_no).join(', ')}${bare0.length > 3 ? ' and ' + (bare0.length - 3) + ' more' : ''}.`, '/admin/costs#prices', 'Set the prices');
  const costs = all.map((x) => ({ x, c: D.shipmentCosts(x.id) }));
  const bk = costs.filter((o) => F.brokerWaiting(o.c));
  if (bk.length) add('', 'broker', `Type what the broker gets for ${many(sum(bk, (o) => F.brokerWaiting(o.c)), 'watch', 'watches')}`, `Until then it is an estimate. On ${bk.map((o) => o.x.shipment_no).slice(0, 4).join(', ')}${bk.length > 4 ? ' and ' + (bk.length - 4) + ' more' : ''}.`, `/admin/spend?open=${bk[0].x.id}#broker`, 'Type it');
  for (const x of all.filter((x) => x.cost !== null && !x.locked && (x.quote_status === F.QUOTE_OK || F.needsApproval(x.status))).slice(0, 4)) add('', 'check', `${x.shipment_no}: press Work finalized when the charges are final`, 'Until then it is a draft: the client does not see what they pay, and it is not on their account.', `/admin/shipments/${x.id}#final`, 'Open');
  const unpaid = costs.filter((o) => o.c.unpaid);
  if (unpaid.length) add('', 'wallet', `${F.money(sum(unpaid, (o) => o.c.total - o.c.paid), D.getSettings().currency)} of costs not marked as paid`, `On ${many(unpaid.length, 'shipment')}. Press Mark as paid on each one you paid.`, '/admin/spend?show=topay', 'Open costs');
  const bare = costs.map((o) => ({ ...o, miss: D.noInvoice(o.c) })).filter((o) => o.miss.length);
  if (bare.length) add('', 'clip', `${many(sum(bare, (o) => o.miss.length), 'cost')} without an invoice`, bare.slice(0, 3).map((o) => o.x.shipment_no + ': ' + o.miss.map((m) => m.title).join(', ')).join('. ') + (bare.length > 3 ? `. And ${bare.length - 3} more shipments` : '') + '.', '/admin/spend?show=nofile', 'Attach');
  return out;
}

// Every shipment that is still open, with how long it has stood at its step. Home shows it, the morning email is made from it.
function standing() {
  const all = D.listShipments(), watches = D.listWatches(), requests = D.openRequests();
  // When each shipment came to the step it is at now. On the way counts from the day it left, not from the last update.
  const since = new Map();
  for (const e of db.prepare('SELECT shipment_id sid, status, created_at at FROM events ORDER BY created_at, id').all()) {
    const was = since.get(e.sid);
    if (!was || (was.status !== e.status && !(F.isMoving(was.status) && F.isMoving(e.status)))) since.set(e.sid, { status: e.status, at: e.at });
  }
  const thumbs = watchPictures(watches.filter((w) => !F.isClosed(w.status)));
  const open = withNames(all.filter((x) => !F.isClosed(x.status))).map((x) => {
    const mine = watches.filter((w) => w.id === x.id), days = daysSince((since.get(x.id) || { at: x.collected_at }).at);
    return { ...x, days, late: F.isMoving(x.status) && days >= LATE_DAYS, worth: sum(mine, (w) => w.value || 0), pics: [...new Set(mine.map((w) => thumbs.get(w.watch_row_id)).filter(Boolean).map((p) => p.id))] };
  }).sort((a, b) => b.late - a.late || b.days - a.days);
  return { all, watches, requests, open, thumbs };
}
r.todoFor = (boss) => { const x = standing(); return todoList(x.open, x.all, x.requests, boss); };

r.get('/', (req, res) => {
  const boss = req.user.role === 'admin', month = monthStart(), { all, watches, requests, open, thumbs } = standing();
  const places = [['incoming', 'Incoming', 'coming to you'], ['received', 'Received', 'being checked'], ['stock', 'In stock', 'client to answer'], ['ready', 'Ready to deliver', 'pack and send'], ['moving', 'On the way', 'left you'], ['delivered', 'Delivered', 'handed over']]
    .map(([key, name, short]) => { const on = watches.filter((w) => placeOf(w) === key); return { key, name, short, n: on.length, worth: sum(on, (w) => w.value || 0) }; });
  const care = places.filter((p) => !['incoming', 'delivered'].includes(p.key));
  // Who still waits for a watch of theirs.
  const who = new Map();
  for (const w of watches.filter((w) => !F.isClosed(w.status))) {
    const c = who.get(w.client_id) || { id: w.client_id, name: w.client_name, no: w.client_no, n: 0, worth: 0 };
    c.n++; c.worth += w.value || 0; who.set(w.client_id, c);
  }
  // What the shipments cost us, and what is left of what we charged. Admins only.
  let purse = null;
  if (boss) {
    const board = D.moneyBoard(), totals = D.clientTotals(), t = D.moneyTotals(board);
    const owing = [...totals.price].map(([id, c]) => c - (totals.paid.get(id) || 0)).filter((x) => x > 0.004);
    purse = { biz: D.businessFigures(), spent: sum(board, (x) => x.spent), spentMonth: sum(board.filter((x) => new Date(x.collected_at) >= month), (x) => x.spent),
      toPay: sum(board, (x) => { const c = D.shipmentCosts(x.id); return c.total - c.paid; }), owed: sum(owing, (x) => x), owing: owing.length,
      priced: t.priced, ships: t.ships, profit: t.made, drafts: t.drafts, draft: t.draft, final: t.final, madeDraft: t.madeDraft, paidMonth: D.paidIn(new Date().toISOString().slice(0, 7)) };
  }
  // The business in short, on top of Home. The cost is the same D.shipmentCosts as everywhere, split three ways.
  const stages = Object.keys(F.STAGES).map((key) => ({ key, name: F.STAGES[key], n: all.filter((x) => F.stageOf(x.status) === key).length }));
  let costly = null;
  if (boss) {
    const rows = all.map((x) => ({ x, c: D.shipmentCosts(x.id) })), split = D.clientTotals().spent, top = (list) => list.filter((o) => o.total).sort((a, b) => b.total - a.total);
    const names = new Map(db.prepare("SELECT id, name FROM users WHERE role = 'client'").all().map((u) => [u.id, u.name]));
    const perShip = top(withNames(rows.map((o) => ({ ...o.x, total: o.c.total }))).map((o) => ({ href: '/admin/shipments/' + o.id + '#money', name: o.shipment_no, sub: o.names.map((n) => n.name).join(', '), total: o.total })));
    const perClient = top([...split].map(([id, total]) => ({ href: '/admin/clients/' + id, name: names.get(id) || 'No client', sub: '', total })));
    const perWatch = top(watches.map((w) => ({ href: '/admin/shipments/' + w.id + '#watch-' + w.watch_row_id, name: watchName(w), sub: w.shipment_no + ', ' + w.client_name, total: D.shipmentCosts(w.id).watchCost.get(w.watch_row_id) || 0 })));
    const total = sum(rows, (o) => o.c.total), paid = sum(rows, (o) => o.c.paid);
    costly = { total, paid, left: total - paid, ships: rows.length, parts: [['shipment', 'Shipments', perShip, '/admin/spend'], ['client', 'Clients', perClient, '/admin/spend?by=client'], ['watch', 'Watches', perWatch, '/admin/shipments?tab=watches']] };
  }
  const latest = db.prepare('SELECT e.status, e.location, e.created_at, s.id AS sid, s.shipment_no FROM events e JOIN shipments s ON s.id = e.shipment_id ORDER BY e.created_at DESC, e.id DESC LIMIT 6').all()
    .map((e) => { const d = daysSince(e.created_at); return { ...e, when: d === 0 ? 'today ' + F.fmtTime(e.created_at) : d === 1 ? 'yesterday' : F.fmtDay(e.created_at) }; });
  res.render('admin/dashboard', {
    title: 'Home', nav: 'overview', todo: req.user.role === 'courier' ? [] : todoList(open, all, requests, boss), rows: open.slice().sort((a, b) => b.id - a.id).slice(0, 6), openCount: open.length, places, purse, latest, stages, costly,
    care: { n: sum(care, (p) => p.n), worth: sum(care, (p) => p.worth) }, locations: deliveryPlaces(watches).filter((l) => l.toDeliver).slice(0, 6).map((l) => {
      const seen = new Set();
      return { ...l, pics: watches.filter((w) => !F.isClosed(w.status) && placeKey(w) === l.key).map((w) => thumbs.get(w.watch_row_id)).filter((p) => p && !seen.has(p.id) && seen.add(p.id)) };
    }),
    waitingClients: [...who.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)), month: monthName(), cal: B.calendar(all, requests, req.query.m), calOpen: !!req.query.m
  });
});

// ---------- shipments list ----------
// The watches on these shipments. A search for a client or a watch leaves only the ones it is about; one for a shipment number keeps the whole box.
function watchHits(rows, q) {
  const on = new Set(rows.map((x) => x.id)), all = D.listWatches().filter((w) => on.has(w.id));
  const low = q.toLowerCase(), whole = new Set(rows.filter((x) => [x.shipment_no, x.ext_ref].some((t) => String(t || '').toLowerCase().includes(low))).map((x) => x.id));
  if (!q) return all;
  const hits = all.filter((w) => whole.has(w.id) || [w.client_name, w.client_no, w.watch_no, w.stock_no, w.brand + ' ' + w.watch, w.reference, w.serial].some((t) => String(t || '').toLowerCase().includes(low)));
  return hits.length ? hits : all;
}
function filterShipments(query) {
  const q = s(query.q);
  let rows = D.listShipments({ q });
  const courier = s(query.courier), route = s(query.route), from = s(query.from), to = s(query.to);
  // Who of the delivered ones was paid for, for the three buttons under Delivered.
  const pays = D.payStates();
  for (const x of rows) x.pay = pays.get(x.id) || '';
  const stage = Object.hasOwn(F.STAGES, s(query.stage)) ? s(query.stage) : '';
  if (stage) rows = rows.filter((x) => F.stageOf(x.status) === stage);
  if (courier) rows = rows.filter((x) => x.courier === courier);
  if (route) rows = rows.filter((x) => F.route(x) === route);
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) rows = rows.filter((x) => F.toLocalInput(x.collected_at).slice(0, 10) >= from);
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) rows = rows.filter((x) => F.toLocalInput(x.collected_at).slice(0, 10) <= to);
  const tabs = {
    active: rows.filter((x) => !F.isClosed(x.status)), delivered: rows.filter((x) => x.status === 'Delivered'),
    history: rows, attention: rows.filter(F.needsAttention), watches: watchHits(rows, q)
  };
  const tab = Object.hasOwn(tabs, s(query.tab)) ? query.tab : stage ? 'history' : 'active';
  const payCount = Object.fromEntries(Object.keys(F.PAY).map((k) => [k, tabs.delivered.filter((x) => x.pay === k).length]));
  const paid = tab === 'delivered' && Object.hasOwn(F.PAY, s(query.paid)) ? query.paid : '';
  return { q, courier, route, from, to, stage, tabs, tab, paid, payCount, rows: tab === 'watches' ? rows : paid ? tabs.delivered.filter((x) => x.pay === paid) : tabs[tab] };
}

// Every client with a watch on it, not only the one the shipment is opened for.
function withNames(rows) {
  const onIt = new Map();
  for (const w of db.prepare('SELECT w.shipment_id sid, u.name, COUNT(*) n FROM watches w JOIN shipments x ON x.id = w.shipment_id JOIN users u ON u.id = COALESCE(w.client_id, x.client_id) GROUP BY w.shipment_id, u.id ORDER BY n DESC').all()) {
    onIt.has(w.sid) ? onIt.get(w.sid).push(w) : onIt.set(w.sid, [w]);
  }
  for (const x of rows) { x.names = onIt.get(x.id) || [{ name: x.client_name, n: 0 }]; x.way = F.route(x); }
  return rows;
}

r.get('/shipments', (req, res) => {
  const f = filterShipments(req.query);
  const text = (x, y) => String(x || '').localeCompare(String(y || ''), undefined, { numeric: true, sensitivity: 'base' });
  // Newest is the one added last, so the highest number stands on top whatever date its watches came in.
  const SORTS = {
    newest: (a, b) => b.id - a.id, oldest: (a, b) => a.id - b.id,
    number: (a, b) => text(a.shipment_no, b.shipment_no), client: (a, b) => text(a.client_name, b.client_name), watches: (a, b) => b.watch_count - a.watch_count
  };
  const sort = Object.hasOwn(SORTS, s(req.query.sort)) ? s(req.query.sort) : 'newest';
  f.rows.sort(SORTS[sort]);
  withNames(f.rows);
  const pics = shipPictures();
  for (const x of f.rows) x.pics = pics.get(x.id) || [];
  // What it cost, what the clients pay and what is left for us, side by side. Admins only.
  if (req.user.role === 'admin') for (const x of f.rows) { const f = D.shipFigures(x.id); x.actual = f.cost; x.made = f.profit; x.figs = f; }
  if (req.user.role === 'courier') for (const x of f.rows) x.pay = '';
  const watchRows = f.tab === 'watches' ? f.tabs.watches : [], thumbs = watchPictures(watchRows), boss = req.user.role === 'admin';
  const WSORTS = { newest: SORTS.newest, oldest: SORTS.oldest, number: SORTS.number, client: SORTS.client, watches: () => 0 };
  watchRows.sort(WSORTS[sort]);
  for (const w of watchRows) { w.pic = thumbs.get(w.watch_row_id) || null; w.actual = boss ? D.shipmentCosts(w.id).watchCost.get(w.watch_row_id) || 0 : null; if (boss) w.fig = D.billedWatches(w.id).find((x) => x.id === w.watch_row_id); }
  const all = D.listShipments();
  const active = all.filter((x) => !F.isClosed(x.status));
  const filters = new URLSearchParams(Object.entries({ q: f.q, stage: f.stage, courier: f.courier, route: f.route, from: f.from, to: f.to }).filter(([, v]) => v)).toString();
  const qs = [filters, sort === 'newest' ? '' : 'sort=' + sort].filter(Boolean).join('&');
  res.render('admin/shipments', {
    title: 'Shipments', nav: 'shipments', ...f, watchRows, arriving: active, qs, sort, filtered: !!filters,
    couriers: [...new Set(all.map((x) => x.courier).filter(Boolean))].sort(),
    routes: [...new Set(all.map((x) => F.route(x)).filter((x) => x !== '—'))].sort(),
    collectedToday: all.filter((x) => !F.isAwaiting(x.status) && new Date(x.collected_at) >= dayStart()).length,
    outForDelivery: active.filter((x) => x.status === F.IN_ROUTE || x.status === 'Out for delivery').length,
    cards: attentionCards(active, req.user.role === 'admin').slice(0, 3)
  });
});

r.get('/shipments.csv', editor, (req, res) => {
  const f = filterShipments(req.query);
  const withCost = req.user.role === 'admin';
  const esc = (v) => {
    let t = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@]/.test(t)) t = "'" + t; // keeps spreadsheet apps from reading text as a formula
    return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  const head = ['Shipment', 'Watches on shipment', 'Watch no.', 'Brand', 'Watch', 'Reference', 'Serial', 'Declared value',
    'Condition', 'Condition notes', 'Accessories received', 'Missing', 'Client no.', 'Client',
    'Received', 'From', 'To', 'Status', 'Courier', 'AWB', 'Delivered'];
  if (withCost) head.push('Our cost', 'Full price', 'Discount', 'Written off', 'Billed', 'Shipment billed', 'Shipment paid', 'Shipment still to pay', 'Client credit', 'Paid from');
  const lines = [head.join(',')];
  for (const x of f.rows) {
    // One line per watch: the shipment columns repeat, so a box of three watches reads as three lines.
    const figs = withCost ? D.shipFigures(x.id) : null;
    for (const w of withCost ? D.billedWatches(x.id) : D.watchesOf(x.id)) {
      const acc = D.parseAcc(w.accessories);
      const row = [x.shipment_no, x.watch_count, w.watch_no, w.brand, w.watch, w.reference, w.serial, w.value,
        w.condition, w.condition_note,
        acc.filter((a) => a.ok).map((a) => a.label).join(' | '), acc.filter((a) => !a.ok).map((a) => a.label).join(' | '),
        w.owner_no || x.client_no, w.owner_name || x.client_name,
        F.toLocalInput(x.collected_at).replace('T', ' '), x.origin, x.destination, x.status, x.courier, x.awb,
        x.delivered_at ? F.toLocalInput(x.delivered_at).replace('T', ' ') : ''];
      if (withCost) row.push(D.shipmentCosts(x.id).watchCost.get(w.id) || 0, w.price, w.off, w.let, w.billed, figs.billed, figs.paid, figs.left, figs.credit, x.paid_from);
      lines.push(row.map(esc).join(','));
    }
  }
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="shipments-${f.tab}.csv"` });
  res.send('﻿' + lines.join('\r\n'));
});

// ---------- create / edit ----------
// The form repeats the watch block, so the fields are numbered: watch_0, reference_0, acc_0 ...
function readWatchBlocks(body) {
  const out = [];
  for (let i = 0; i < 50; i++) {
    if (body['watch_' + i] === undefined) continue;
    const brand = F.BRANDS.includes(body['brand_' + i]) ? body['brand_' + i] : '';
    const std = list(body['acc_' + i]);
    const accessories = F.accessoriesFor(brand).map((label) => ({ label, ok: std.includes(label), checked: std.includes(label) }));
    // Anything ticked that is not on the brand's list is kept too, so changing brand loses nothing.
    for (const extra of std) if (!accessories.some((a) => a.label === extra)) accessories.push({ label: extra, ok: true, checked: true });
    for (const extra of s(body['acc_other_' + i]).split(',').map((x) => x.trim()).filter(Boolean)) {
      if (!accessories.some((a) => a.label === extra)) accessories.push({ label: extra, ok: true, checked: true });
    }
    out.push({
      id: Number(body['watch_id_' + i]) || 0, brand,
      stock_no: s(body['stock_no_' + i]).slice(0, 40),
      client_id: Number(body['owner_' + i]) || null, destination: s(body['dest_' + i]).slice(0, 80),
      watch: s(body['watch_' + i]), reference: s(body['reference_' + i]), serial: s(body['serial_' + i]),
      watch_date: s(body['watch_date_' + i]), value: num(body['value_' + i]),
      // What we declare for the shipment, which is not the client's declared value and is never shown to them.
      admin_value: num(body['admin_value_' + i]),
      insurance: s(body['insurance_' + i]), accessories,
      condition: F.CONDITIONS.includes(body['condition_' + i]) ? body['condition_' + i] : '',
      condition_note: s(body['condition_note_' + i]).slice(0, 300)
    });
  }
  // A block left completely blank is simply not a watch.
  return out.filter((w) => w.watch || w.reference || w.serial || w.watch_date || w.insurance || (w.value !== null && !Number.isNaN(w.value)));
}

function readShipmentForm(body) {
  const watches = readWatchBlocks(body);
  const collected = s(body.collected_at) ? new Date(s(body.collected_at)) : new Date();
  return {
    client_id: Number(body.client_id) || 0,
    watches,
    origin: s(body.origin), via: s(body.via).slice(0, 80), destination: s(body.destination), ext_ref: s(body.ext_ref).slice(0, 60),
    addr_name: s(body.addr_name), addr_lines: s(body.addr_lines), addr_phone: s(body.addr_phone), addr_note: s(body.addr_note),
    collected_at: Number.isNaN(collected.getTime()) ? D.now() : collected.toISOString(),
    collected_from: s(body.collected_from), eta_note: s(body.eta_note),
    courier: s(body.courier), awb: s(body.awb), cost: num(body.cost),
    paid_from: F.PAID_FROM.includes(body.paid_from) ? body.paid_from : '', request_id: Number(body.request_id) || 0,
    awaiting: body.awaiting === '1'
  };
}
function validateShipment(v) {
  const client = v.client_id && D.getUser(v.client_id);
  if (!client || client.role !== 'client') return 'Choose the client these watches belong to.';
  if (!v.watches.length) return 'Add at least one watch (brand and model).';
  if (v.watches.some((w) => !w.watch)) return 'Every watch needs its brand and model.';
  if (v.watches.some((w) => wrong(w.admin_value))) return 'Declared has to be a number of 0 or more.';
  if (v.watches.some((w) => wrong(w.value))) return 'Value has to be a number of 0 or more.';
  if (wrong(v.cost)) return 'What the client pays has to be 0 or more.';
  // A watch can belong to another client, and only to a client. The shipment itself stays with someone who has a watch on it.
  for (const w of v.watches) {
    const o = w.client_id && D.getUser(w.client_id);
    if (w.client_id && (!o || o.role !== 'client')) return 'Choose a client as the owner of each watch.';
  }
  if (!v.watches.some((w) => !w.client_id || w.client_id === v.client_id)) {
    return 'At least one watch must belong to the client the shipment is for. To hand the whole shipment to someone else, change the Client box.';
  }
  return null;
}
// What to tell the admin when a shipment passed to another client (see D.settleOwners).
const handOverText = (h) => (!h || !h.moved ? '' : ` The shipment is now ${h.toName}'s.`
  + (h.addressSet ? ' Its delivery address was changed to theirs: check it.' : '')
  + (h.askAgain ? ' The earlier approval was cleared, so ask them to approve.' : '')
  + (h.fromWallet ? ' It is no longer marked as paid from a wallet.' : '')
  + (h.docs || h.notes ? ` ${h.docs} document${h.docs === 1 ? '' : 's'} and ${h.notes} tracking note${h.notes === 1 ? '' : 's'} stay on it, and they can now see them.` : '')
  + (h.payments ? ` ${h.payments} payment${h.payments === 1 ? '' : 's'} recorded against it stay${h.payments === 1 ? 's' : ''} with the earlier client.` : ''));
function shipmentForm(res, { sh, v, error }, status = 200) {
  const clients = db.prepare("SELECT id, name, number, city FROM users WHERE role = 'client' ORDER BY name").all();
  res.status(status).render('admin/shipment_form', { title: sh ? 'Edit watch' : 'New shipment', nav: 'shipments', sh, v, error, clients, numbering: D.numbering() });
}

r.get('/shipments/new', editor, (req, res) => {
  const v = { watches: [{ ...D.EMPTY_WATCH }], client_id: Number(req.query.client) || 0, collected_at: D.now() };
  const rq = Number(req.query.request) && db.prepare("SELECT * FROM requests WHERE id = ? AND status = 'open'").get(Number(req.query.request));
  if (rq) {
    const full = D.getRequest(rq.id);
    Object.assign(v, {
      client_id: full.client_id, collected_at: full.preferred_at, request_id: full.id, awaiting: true,
      collected_from: full.kind === 'dropoff' ? 'Sent in by the client' : (full.address || '').split('\n')[0],
      destination: full.d_city || '',
      addr_name: full.d_name, addr_lines: full.delivery_lines.join('\n'), addr_phone: full.d_phone, addr_note: full.note,
      // The accessories the client ticked come through already ticked, so the list we check
      // against is in front of us instead of an empty grid.
      watches: full.watch_items.length
        ? full.watch_items.map((w) => {
            const sending = Array.isArray(w.sending) ? w.sending : [];
            return { ...D.EMPTY_WATCH, brand: w.brand || '', watch: w.watch, reference: w.reference || '',
              serial: w.serial || '', watch_date: w.watch_date || '',
              value: w.value === null || w.value === undefined ? null : Number(w.value),
              sending,
              accessories: F.accessoriesFor(w.brand || '').map((label) => ({ label, ok: sending.includes(label) })) };
          })
        : [{ ...D.EMPTY_WATCH }]
    });
  }
  shipmentForm(res, { sh: null, v, error: null });
});
r.post('/shipments', editor, (req, res) => {
  const v = readShipmentForm(req.body);
  if (req.user.role !== 'admin') for (const w of v.watches) w.admin_value = null;
  const bk = req.user.role === 'admin' ? brokerForm(req.body) : undefined;
  const error = validateShipment(v) || (bk === null ? BAD_BROKER : null);
  if (error) return shipmentForm(res, { sh: null, v, error }, 400);
  const id = D.createShipment(v, req.user.name);
  D.settleOwners(id);
  db.prepare('UPDATE shipments SET via = ?, ext_ref = ? WHERE id = ?').run(v.via, v.ext_ref, id);
  const cost = req.user.role === 'admin' ? v.cost : null; // only admins set costs
  // A cost typed here is the price for the whole box, kept as a line of its own so the total always adds up from its lines.
  db.prepare('UPDATE shipments SET courier = ?, awb = ?, price_extra = ?, price_extra_label = ?, paid_from = ? WHERE id = ?')
    .run(v.courier, v.awb, cost, cost === null ? '' : 'Shipping', cost === null ? '' : v.paid_from, id);
  if (bk) D.setBroker(id, bk);
  D.syncShipmentCost(id);
  D.applyTerms(id, { rates: cost === null });
  if (v.request_id) {
    const rq = D.getRequest(v.request_id);
    if (rq && rq.client_id === v.client_id) {
      // Each picture the client attached follows its watch onto the shipment.
      const made = D.watchesOf(id);
      for (const p of rq.photos) {
        const on = made[p.pos];
        db.prepare('INSERT INTO photos(shipment_id, watch_id, label, filename, mime, created_at) VALUES(?,?,?,?,?,?)')
          .run(id, on ? on.id : null, 'Sent by the client', p.filename, p.mime, D.now());
      }
      // What the client said they were sending is kept beside each accessory, for us to check against.
      made.forEach((w, i) => {
        const sending = rq.watch_items[i] && rq.watch_items[i].sending;
        if (!Array.isArray(sending)) return;
        db.prepare('UPDATE watches SET accessories = ? WHERE id = ?')
          .run(JSON.stringify(w.accessories.map((a) => ({ ...a, sent: sending.includes(a.label) }))), w.id);
      });
      db.prepare('DELETE FROM request_photos WHERE request_id = ?').run(rq.id);
      db.prepare("UPDATE requests SET status = 'done', shipment_id = ? WHERE id = ?").run(id, rq.id);
    }
  }
  res.flash(`Shipment created with ${v.watches.length} watch${v.watches.length === 1 ? '' : 'es'}. The numbers have been issued.`
    + (v.awaiting ? ' It shows as Request accepted until you post Received.' : ''));
  res.redirect(`/admin/shipments/${id}`);
});

r.get('/shipments/:id', (req, res, next) => {
  const d = D.shipmentDetail(Number(req.params.id));
  if (!d) return next();
  d.watches = D.billedWatches(d.sh.id, d.watches);
  // ?client=ID, the way in from a client's page: only that client's watches, pictures and papers.
  const who = Number(req.query.client) || 0;
  const part = who ? D.partOf(d.sh, who, d.watches) : null;
  // What the client pays is not for couriers, also not in the notes on the tracking.
  if (req.user.role === 'courier') d.events = d.events.map((e) => ({ ...e, note: F.courierNote(e.note) }));
  if (part && !part.whole && part.mine.length) {
    const ids = new Set(part.mine.map((w) => w.id));
    const f = D.shipFigures(d.sh.id, who);
    d.focus = { id: who, name: part.mine[0].owner_name, no: part.mine[0].owner_no, all: d.watches.length, price: part.cost, extra: part.extra, extraOff: part.each.get(0) || null, discount: part.discount, writeoff: part.writeoff, paid: f.paid, spent: f.cost };
    d.watches = part.mine.map((w) => ({ ...d.watches.find((x) => x.id === w.id), off: w.off, let: w.let, billed: w.billed }));
    d.photos = d.photos.filter((p) => ids.has(p.watch_id));
    d.docs = d.docs.filter((x) => ids.has(x.watch_id));
    d.totalValue = part.mine.some((w) => w.value !== null) ? sum(part.mine, (w) => w.value || 0) : null;
    d.adminValue = part.mine.some((w) => w.admin_value !== null) ? sum(part.mine, (w) => w.admin_value || 0) : null;
  }
  const figs = req.user.role === 'admin' ? D.shipFigures(d.sh.id, d.focus ? who : null) : null;
  // One ready-written message for each client on it, except for our own stock.
  const ours = Number(D.getSettings().own_client) || 0;
  const tells = req.user.role === 'courier' ? [] : [...new Set(d.watches.length ? d.watches.map((w) => w.owner_id) : [d.sh.client_id])].filter((id) => id !== ours).map((id) => {
    const u = D.getUser(id), x = u && D.clientShipments(u).map(D.asShown).find((y) => y.id === d.sh.id);
    return x ? tell(u, tellText(u, x, siteOf(req), res.locals.cur)) : null;
  }).filter(Boolean);
  const boss = req.user.role === 'admin' && !d.focus;
  // Who is on it, with their money for an admin only.
  const people = d.focus ? [] : D.clientsOn(d.sh.id).map((c) => (boss ? c : { ...c, list: null, total: null, paid: null, missing: null }));
  res.render('shipment', { title: d.sh.watch_label, nav: 'shipments', ...d, figs, waiting: boss ? D.priceWaiting(d.sh.id) : null, pay: req.user.role === 'courier' ? '' : d.focus ? (d.sh.status !== F.DELIVERED ? '' : d.focus.price === null ? 'noprice' : F.payOf(d.focus.price, d.focus.paid)) : D.payStates().get(d.sh.id) || '', people, said: d.focus ? D.clientNo(who, d.sh.id) : '', finals: boss ? D.finalsLog(d.sh.id) : [], checks: boss ? D.finalChecks(d.sh.id) : [], terms: req.user.role === 'admin' ? D.termsOn(d.sh.id).filter((x) => !d.focus || x.id === who) : [], bills: boss ? Bills.forShipment(d.sh.id) : [], usual: boss ? D.usualFor(d.sh.id) : [], tells, staffView: true, tally: deleteTally(d.sh.id), labels: costLabels() });
});

r.get('/shipments/:id/edit', editor, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  shipmentForm(res, { sh, v: { ...sh, watches: D.watchesOf(sh.id) }, error: null });
});
r.post('/shipments/:id/edit', editor, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const v = readShipmentForm(req.body);
  // What we declare is for admins: anybody else leaves it as it is.
  if (req.user.role !== 'admin') for (const w of v.watches) w.admin_value = (D.watchesOf(sh.id).find((x) => x.id === w.id) || { admin_value: null }).admin_value;
  const error = validateShipment(v);
  if (error) return shipmentForm(res, { sh, v, error }, 400);
  const old = db.prepare('SELECT client_id, addr_name, addr_lines, addr_phone FROM shipments WHERE id = ?').get(sh.id);
  // An address typed in this very save is meant for the new client. One left as it was belonged to the earlier client.
  const typedAddress = ['addr_name', 'addr_lines', 'addr_phone'].some((k) => (v[k] || '') !== (old[k] || ''));
  const before = D.whoseWatches(sh.id);
  const hand = D.tx(() => {
    db.prepare(`UPDATE shipments SET client_id=?, origin=?, destination=?, addr_name=?, addr_lines=?, addr_phone=?, addr_note=?,
      collected_at=?, eta_note=? WHERE id=?`).run(
      v.client_id, v.origin, v.destination, v.addr_name, v.addr_lines, v.addr_phone, v.addr_note, v.collected_at, v.eta_note, sh.id);
    D.saveShipmentWatches(sh.id, v.watches);
    const out = D.settleOwners(sh.id, { was: old.client_id, keepAddress: typedAddress });
    db.prepare('UPDATE shipments SET via = ?, ext_ref = ? WHERE id = ?').run(v.via, v.ext_ref, sh.id);
    // Keep the first tracking entry in step with the collection date.
    const first = db.prepare('SELECT id FROM events WHERE shipment_id = ? ORDER BY created_at, id LIMIT 1').get(sh.id);
    if (first) db.prepare('UPDATE events SET created_at = ? WHERE id = ?').run(v.collected_at, first.id);
    return out;
  });
  // Other watches, or other owners: what each client pays is open again.
  const opened = !!db.prepare('SELECT locked FROM shipments WHERE id = ?').get(sh.id).locked && D.whoseWatches(sh.id) !== before;
  if (opened) D.unlock(sh.id, req.user.name, 'Its watches changed');
  res.flash((v.watches.length > 1 ? 'Shipment and its watches saved.' : 'Watch details saved.') + handOverText(hand) + (opened ? ' The shipment is open again, because its watches changed. Check the charges, then press Work finalized.' : ''));
  res.redirect(`/admin/shipments/${sh.id}`);
});

// ---------- tracking updates ----------
// A signature drawn on the phone arrives as text. It is read and drawn again here, so what is kept is always a plain picture.
async function inkFile(text) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]{100,900000})$/.exec(typeof text === 'string' ? text : '');
  if (!m) return null;
  const filename = crypto.randomBytes(16).toString('hex') + '.png';
  try {
    const info = await sharp(Buffer.from(m[1], 'base64'), { limitInputPixels: 6e6 }).flatten({ background: '#ffffff' }).resize({ width: 900, withoutEnlargement: true }).png().toFile(path.join(D.UPLOADS, filename));
    return { filename, mimetype: 'image/png', size: info.size, originalname: 'signature', proof: 'Signature' };
  } catch { return null; }
}
r.post('/shipments/:id/events', docUpload.fields([{ name: 'files', maxCount: 6 }, { name: 'handover', maxCount: 2 }]), async (req, res, next) => {
  const sent = req.files || {}, signer = s(req.body.signed_by), ink = s(req.body.status) === F.DELIVERED ? await inkFile(req.body.signature) : null;
  const sh = getShipment(req);
  const files = [...(sent.files || []), ...(sent.handover || []).map((f) => ({ ...f, proof: 'Picture of the handover' })), ...(ink ? [{ ...ink, proof: signer ? 'Signature of ' + signer.slice(0, 80) : 'Signature' }] : [])];
  if (!sh) { files.forEach((f) => removeFile(f.filename)); return next(); }
  const status = s(req.body.status);
  const fromPortal = s(req.body.back) === 'update';
  const fromCard = s(req.body.back) === 'overview';
  // Pressed twice, or sent again after a slow page: the very same update inside two minutes is not added again.
  const last = db.prepare('SELECT status, location, note, created_at FROM events WHERE shipment_id = ? ORDER BY created_at DESC, id DESC LIMIT 1').get(sh.id);
  const repeat = last && last.status === status && last.location === s(req.body.location) && last.note === s(req.body.note)
    && Date.now() - new Date(last.created_at).getTime() < 120000;
  // Packing and everything after it wait on the client approving what the shipment will cost.
  const blocked = F.STATUSES.includes(status) && F.needsApproval(status) && !F.needsApproval(sh.status) && sh.quote_status !== F.QUOTE_OK;
  if (!F.STATUSES.includes(status)) {
    files.forEach((f) => removeFile(f.filename));
    res.flash('Choose a status.', 'err');
  } else if (repeat) {
    files.forEach((f) => removeFile(f.filename));
    res.flash(`${sh.shipment_no} was already set to ${F.say(status)} a moment ago. Nothing was added twice.`);
  } else if (blocked) {
    files.forEach((f) => removeFile(f.filename));
    res.flash(sh.quote_status === F.QUOTE_SENT
      ? `${sh.shipment_no} is waiting for the client to approve the costs. It cannot move on to ${F.say(status)} yet.`
      : `Add the costs for ${sh.shipment_no} and send them to the client. ${F.say(status)} comes after they approve.`, 'err');
  } else {
    const eventId = D.addEvent(sh.id, { status, location: s(req.body.location), note: s(req.body.note), signed_by: s(req.body.signed_by) }, req.user.name);
    // Anything attached is kept with this update and listed with the shipment's documents.
    for (const f of files) {
      db.prepare('INSERT INTO docs(shipment_id, event_id, name, filename, mime, size, doc_type, created_at) VALUES(?,?,?,?,?,?,?,?)')
        .run(sh.id, eventId, f.proof || path.parse(f.originalname).name.slice(0, 120) || status, f.filename, f.mimetype, f.size, f.proof ? F.PROOF : 'Other', D.now());
    }
    const n = files.length;
    res.flash(`Done: ${sh.shipment_no} is now ${F.say(status)}${n ? `, with ${n} file${n === 1 ? '' : 's'} attached` : ''}. The client can see it.`);
  }
  res.redirect(fromPortal ? '/admin/update' : fromCard ? '/admin' : `/admin/shipments/${sh.id}`);
});
// Several shipments have arrived: one press for all the ticked ones. A shipment that is already closed is left alone.
r.post('/shipments/deliver-all', admin, (req, res) => {
  const ids = list(req.body.ids).map(Number).filter(Boolean), done = [];
  for (const sh of D.listShipments().filter((x) => ids.includes(x.id) && !F.isClosed(x.status))) {
    D.addEvent(sh.id, { status: F.DELIVERED }, req.user.name);
    done.push(sh.shipment_no);
  }
  res.flash(done.length ? `Delivered: ${done.join(', ')}. Posted by mistake? Open the shipment and press Remove the latest update.` : 'Nothing was changed. Tick the shipments that have arrived first.', done.length ? 'ok' : 'err');
  res.redirect('/admin/shipments?tab=delivered');
});
// One press after the check: the client is asked to approve what we found and, when there is one, the price.
r.post('/shipments/:id/ask', editor, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const back = `/admin/shipments/${sh.id}`;
  if (F.isClosed(sh.status) || F.stepIndex(sh.status) > 3 || sh.status === F.PACKING) {
    res.flash(`${sh.shipment_no} is already past the client's approval.`, 'err');
    return res.redirect(back);
  }
  const m = D.shipmentMoney(sh.id);
  const isAdmin = req.user.role === 'admin';
  if (isAdmin && !m.hasPrice) {
    res.flash('Set the price the client pays first. Then ask them to approve.', 'err');
    return res.redirect(back + '#price');
  }
  const askCheck = sh.status !== F.AWAIT_CONF && sh.status !== F.CONFIRMED;
  // A price goes out only when the work is finalized. Before that the client is asked about the watches alone.
  const sendPrice = isAdmin && m.hasPrice && !!sh.locked && sh.quote_status !== F.QUOTE_OK && sh.quote_status !== F.QUOTE_SENT;
  if (askCheck) D.addEvent(sh.id, { status: F.AWAIT_CONF, note: '' }, req.user.name);
  if (sendPrice) {
    db.prepare("UPDATE shipments SET quote_status = 'sent', quote_sent_at = ?, quote_decided_at = NULL, quote_by = '' WHERE id = ?").run(D.now(), sh.id);
  }
  const several = new Set(D.watchesOf(sh.id).map((w) => w.owner_id)).size > 1;
  res.flash(several ? `Checked. Now ask each client of ${sh.shipment_no}, by phone or message.` : askCheck || sendPrice
    ? `Sent to the client${sendPrice ? ' with the price, ' + F.money(m.charged, res.locals.cur) : ''}. ${sh.shipment_no} waits for their answer.${isAdmin && !sh.locked ? ' They do not see the price until the work is finalized.' : ''}`
    : `${sh.shipment_no} is already with the client. Nothing new was sent.`);
  res.redirect(back);
});

// The client said yes by phone or message: an admin records it, for the check and for the price together.
r.post('/shipments/:id/approved', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const back = `/admin/shipments/${sh.id}`;
  const m = D.shipmentMoney(sh.id);
  if (!m.hasPrice) { res.flash('Set the price the client pays first.', 'err'); return res.redirect(back + '#price'); }
  if (sh.quote_status !== F.QUOTE_OK) {
    db.prepare("UPDATE shipments SET quote_status = 'accepted', quote_decided_at = ?, quote_by = ? WHERE id = ?")
      .run(D.now(), `${req.user.name}, for the client`, sh.id);
  }
  const note = `Approved for the client by ${req.user.name}: ${F.money(m.charged, res.locals.cur)}.`;
  D.addEvent(sh.id, { status: [F.AWAIT_CONF, F.DECLINED].includes(sh.status) ? F.CONFIRMED : sh.status, note }, req.user.name);
  res.flash(`Recorded as approved. ${sh.shipment_no} is ready to pack.`);
  res.redirect(back);
});

r.post('/shipments/:id/events/undo', editor, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const undone = D.undoLastEvent(sh.id);
  if (undone) undone.files.forEach(removeFile);
  res.flash(undone ? 'Last update removed.' : 'There is no update to remove.');
  res.redirect(`/admin/shipments/${sh.id}`);
});

r.get('/scan', (req, res) => res.render('admin/scan', { title: 'Scan a label', nav: 'scan' }));

// Phone-sized update portal for couriers and staff on the move.
r.get('/update', (req, res) => {
  const w = s(req.query.w);
  const hits = w ? D.listShipments({ q: w }) : [], found = hits.find((x) => x.shipment_no.toLowerCase() === w.toLowerCase()) || hits[0] || null;
  const recent = db.prepare(`SELECT e.*, s.watch_no, s.id AS sid FROM events e JOIN shipments s ON s.id = e.shipment_id
    WHERE e.by_name = ? ORDER BY e.created_at DESC, e.id DESC LIMIT 6`).all(req.user.name);
  res.render('admin/update', { title: 'Post an update', nav: 'update', w, found, recent });
});

// ---------- photos and documents ----------
r.post('/shipments/:id/photos', editor, photoUpload.array('photos', 12), (req, res, next) => {
  const sh = getShipment(req);
  const files = req.files || [];
  if (!sh) { files.forEach((f) => removeFile(f.filename)); return next(); }
  const onWatch = D.watchesOf(sh.id).find((w) => w.id === Number(req.body.watch_id));
  // A picture of one accessory: only for a label that is really on that watch's list.
  const tag = s(req.body.accessory);
  const accessory = onWatch && (tag === F.INSPECTION_TAG || onWatch.accessories.some((a) => a.label === tag)) ? tag : '';
  for (const f of files) {
    db.prepare('INSERT INTO photos(shipment_id, watch_id, accessory, label, filename, mime, created_at) VALUES(?,?,?,?,?,?,?)')
      .run(sh.id, onWatch ? onWatch.id : null, accessory, s(req.body.label).slice(0, 80) || (accessory === F.INSPECTION_TAG ? '' : accessory), f.filename, f.mimetype, D.now());
  }
  res.flash(files.length ? 'Picture added.' : 'No picture added. Use JPG, PNG or WebP images.', files.length ? 'ok' : 'err');
  res.redirect(`/admin/shipments/${sh.id}${onWatch ? '#watch-' + onWatch.id : ''}`);
});
// The inspection of one watch: condition, notes and what was checked. Staff only.
r.post('/watches/:id/inspection', editor, (req, res, next) => {
  const w = db.prepare('SELECT * FROM watches WHERE id = ?').get(Number(req.params.id));
  if (!w) return next();
  const condition = F.CONDITIONS.includes(req.body.condition) ? req.body.condition : '';
  db.prepare('UPDATE watches SET condition = ?, condition_note = ?, check_note = ? WHERE id = ?')
    .run(condition, s(req.body.condition_note).slice(0, 300), s(req.body.check_note).slice(0, 1000), w.id);
  res.flash(`Inspection saved for ${w.watch_no}. The client sees it when you ask them to confirm.`);
  res.redirect(`/admin/shipments/${w.shipment_id}#inspection-${w.id}`);
});
// The check-in: each accessory of a watch is marked received, not received, or left open.
r.post('/watches/:id/check', editor, (req, res, next) => {
  const w = db.prepare('SELECT * FROM watches WHERE id = ?').get(Number(req.params.id));
  if (!w) return next();
  const acc = D.parseAcc(w.accessories).map((a, n) => {
    const v = req.body.all === 'yes' ? 'yes' : s(req.body['a_' + n]);
    return ['yes', 'no', 'open'].includes(v) ? { ...a, ok: v === 'yes', checked: v !== 'open' } : a;
  });
  D.tx(() => {
    db.prepare('UPDATE watches SET accessories = ? WHERE id = ?').run(JSON.stringify(acc), w.id);
    D.syncShipmentWatches(w.shipment_id);
  });
  const open = acc.filter((a) => F.accState(a) === 'open').length;
  res.flash(`Check saved for ${w.watch_no}: ${acc.filter((a) => a.ok).length} received, ${acc.filter((a) => F.accState(a) === 'no').length} not received${open ? ', ' + open + ' still to check' : ''}.`);
  res.redirect(`/admin/shipments/${w.shipment_id}#watch-${w.id}`);
});
r.post('/photos/:id/delete', editor, (req, res, next) => {
  const p = db.prepare('SELECT * FROM photos WHERE id = ?').get(Number(req.params.id));
  if (!p) return next();
  db.prepare('DELETE FROM photos WHERE id = ?').run(p.id);
  removeFile(p.filename);
  res.flash('Picture removed.');
  res.redirect(`/admin/shipments/${p.shipment_id}${p.watch_id ? '#watch-' + p.watch_id : ''}`);
});
// Papers for a shipment, one of its watches or one of its legs. Several can be added at once.
function addDocs(req, res, shipmentId, watchId, legId) {
  const files = req.files || [];
  const type = F.DOC_TYPES.includes(req.body.doc_type) ? req.body.doc_type : 'Other';
  const typed = s(req.body.name).slice(0, 120);
  const internal = req.body.internal === '1' ? 1 : 0;
  files.forEach((f, i) => {
    const own = path.parse(Buffer.from(f.originalname, 'latin1').toString('utf8')).name.slice(0, 120);
    const name = typed ? typed + (files.length > 1 ? ' ' + (i + 1) : '') : type !== 'Other' && files.length === 1 ? type : own;
    db.prepare('INSERT INTO docs(shipment_id, watch_id, leg_id, name, filename, mime, size, created_at, doc_type, internal) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(shipmentId, watchId, legId, name, f.filename, f.mimetype, f.size, D.now(), type, internal);
  });
  res.flash(files.length ? `${files.length === 1 ? 'File added' : files.length + ' files added'}${internal ? '. Only your team can see ' + (files.length === 1 ? 'it' : 'them') : ''}.` : 'Nothing was added. Choose a PDF or a picture first.', files.length ? 'ok' : 'err');
}
const docFiles = docUpload.array('doc', 12);
r.post('/shipments/:id/docs', editor, docFiles, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) { (req.files || []).forEach((f) => removeFile(f.filename)); return next(); }
  const [kind, id] = s(req.body.to).split(':');
  addDocs(req, res, sh.id, onShipment('watches', kind === 'watch' ? id : req.body.watch_id, sh.id), onShipment('legs', kind === 'leg' ? id : req.body.leg_id, sh.id));
  res.redirect(`/admin/shipments/${sh.id}#docs`);
});
// The same from a client's page: "watch:ID", or "shipment:ID" for a shipment that is all theirs.
r.post('/clients/:id/files', admin, docFiles, (req, res, next) => {
  const u = D.getUser(Number(req.params.id));
  const drop = () => (req.files || []).forEach((f) => removeFile(f.filename));
  if (!u || u.role !== 'client') { drop(); return next(); }
  const [kind, id] = s(req.body.to).split(':');
  const part = D.clientShipments(u).find((x) => (kind === 'watch' ? x.part.mine.some((w) => w.id === Number(id)) : x.part.whole && x.id === Number(id)));
  if (!part) { drop(); res.flash('Choose which watch or shipment the file belongs to.', 'err'); } else addDocs(req, res, part.id, kind === 'watch' ? Number(id) : null, null);
  res.redirect(`/admin/clients/${u.id}?tab=files`);
});
r.post('/docs/:id/delete', editor, (req, res, next) => {
  const d = db.prepare('SELECT * FROM docs WHERE id = ?').get(Number(req.params.id));
  if (!d) return next();
  db.prepare('DELETE FROM docs WHERE id = ?').run(d.id);
  removeFile(d.filename);
  res.flash('Document removed.');
  res.redirect(backTo(req, `/admin/shipments/${d.shipment_id}#docs`));
});

// ---------- money: what we charge the client, and what the shipment costs us ----------
// What the client is charged: one figure per watch, plus one that covers the whole box.
// It is ours to set, it is usually not the full cost, and it can be changed until they approve it.
r.post('/shipments/:id/price', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const back = s(req.body.back) === 'costs' ? `/admin/spend?open=${sh.id}#made` : `/admin/shipments/${sh.id}#price`;
  if (F.priceFixed(sh)) {
    res.flash(F.FIXED(sh), 'err');
    return res.redirect(back);
  }
  const watches = D.watchesOf(sh.id);
  const bad = watches.some((w) => wrong(num(req.body['price_' + w.id]))) || wrong(num(req.body.extra));
  if (bad) { res.flash('A price has to be 0 or more. Nothing was changed.', 'err'); return res.redirect(back); }
  D.tx(() => {
    // A price typed over the worked-out one: from now on this shipment's prices are typed.
    const typed = watches.filter((w) => (num(req.body['price_' + w.id]) ?? null) !== (w.price ?? null));
    if (typed.length) D.typePrices(sh.id, [...new Set(typed.map((w) => w.owner_id))]);
    for (const w of watches) {
      db.prepare('UPDATE watches SET price = ? WHERE id = ?').run(num(req.body['price_' + w.id]), w.id);
    }
    db.prepare('UPDATE shipments SET price_extra = ?, price_extra_label = ? WHERE id = ?')
      .run(num(req.body.extra), s(req.body.extra_label).slice(0, 120), sh.id);
    D.syncShipmentCost(sh.id);
  });
  const m = D.shipmentMoney(sh.id, { expenses: true });
  res.flash(m.hasPrice
    ? s(req.body.back) === 'costs' ? `Saved. You ${m.profit < 0 ? 'lost' : 'made'} ${F.money(Math.abs(m.profit), res.locals.cur)} on ${sh.shipment_no}.`
      : `Price saved: ${F.money(m.charged, res.locals.cur)} for ${sh.shipment_no}. It is a draft: the client sees it when the work is finalized.`
    : 'Price cleared. The client has no total to approve yet.');
  res.redirect(back);
});

// The price as the cost plus a percentage of what each watch is worth. Empty goes back to prices typed by hand, as they stand.
r.post('/shipments/:id/markup', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const back = `/admin/shipments/${sh.id}#price`, off = s(req.body.off) === '1', kind = req.body.unit === 'fix' ? 'fix' : 'pct', pct = off ? null : (kind === 'fix' ? num : readPct)(req.body.markup), cur = res.locals.cur;
  if (F.priceFixed(sh)) { res.flash(F.FIXED(sh), 'err'); return res.redirect(back); }
  if (!off && (pct === null || wrong(pct))) { res.flash('Type an amount of 0 or more, or a percentage from 0.01 to 1000.', 'err'); return res.redirect(back); }
  D.typePrices(sh.id);
  db.prepare('UPDATE shipments SET markup = ?, markup_kind = ? WHERE id = ?').run(pct, kind, sh.id);
  D.reprice(sh.id, { force: true });
  const say = (v, k) => (v === null ? 'Prices typed by hand' : 'Our cost + ' + F.sayRate(v, k, cur));
  D.logRate(sh.id, 'Client pays', say(sh.markup, sh.markup_kind), say(pct, kind), req.user.name);
  res.flash(pct === null ? 'You type the prices yourself now. They stay as they were until you change them.' : `Each price is now our cost plus ${F.sayRate(pct, kind, cur)}: ${F.money(D.shipmentMoney(sh.id).charged, res.locals.cur)} in all. It follows the costs until the work is finalized.`);
  res.redirect(back);
});

// The price list on a shipment: each client pays what the list says for their watches, spread over them by value. Typed prices from then on.
r.post('/shipments/:id/pricelist', admin, (req, res, next) => {
  const sh = getShipment(req), set = D.getSettings();
  if (!sh) return next();
  const back = `/admin/shipments/${sh.id}#price`;
  if (F.priceFixed(sh)) { res.flash(F.FIXED(sh), 'err'); return res.redirect(back); }
  if (!F.quotesOn(set)) { res.flash('The price list is empty. Fill it in under Price list first.', 'err'); return res.redirect(back); }
  const by = new Map();
  for (const w of D.watchesOf(sh.id)) by.set(w.owner_id, [...(by.get(w.owner_id) || []), w]);
  D.tx(() => {
    D.typePrices(sh.id);
    db.prepare("UPDATE shipments SET price_extra = NULL, price_extra_label = '' WHERE id = ?").run(sh.id);
    for (const mine of by.values()) {
      const value = sum(mine, (w) => w.value || 0), total = F.quoteFor(set, mine.length, value), even = mine.some((w) => !w.value);
      let left = Math.round(total * 100);
      mine.forEach((w, i) => { const part = i === mine.length - 1 ? left : Math.round(total * 100 * (even ? 1 / mine.length : w.value / value)); left -= part; db.prepare('UPDATE watches SET price = ? WHERE id = ?').run(part / 100, w.id); });
    }
    D.syncShipmentCost(sh.id);
    D.logRate(sh.id, 'Client pays', 'Before the price list', 'From the price list', req.user.name);
  });
  res.flash(`Prices set from the price list: ${F.money(D.shipmentMoney(sh.id).charged, res.locals.cur)} in all. You can still change them.`);
  res.redirect(back);
});

// Each client's own terms, as they are now, on this shipment.
r.post('/shipments/:id/terms', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const done = D.applyTerms(sh.id, { force: true });
  res.flash(done ? `Prices now follow each client\u2019s own terms: ${F.money(D.shipmentMoney(sh.id).charged, res.locals.cur)} in all.` : 'The price of this shipment is final. Open it again first.', done ? undefined : 'err');
  res.redirect(`/admin/shipments/${sh.id}#price`);
});

// A price a client already paid on only changes here, when an admin says so.
r.post('/shipments/:id/follow', admin, (req, res, next) => {
  const sh = getShipment(req), w = sh && D.priceWaiting(sh.id);
  if (!sh) return next();
  if (w) { D.reprice(sh.id, { force: true }); D.logRate(sh.id, 'Client pays', F.money(w.now, res.locals.cur), F.money(w.next, res.locals.cur) + ', after they had paid', req.user.name); }
  res.flash(w ? `The price of ${sh.shipment_no} is now ${F.money(D.shipmentMoney(sh.id).charged, res.locals.cur)}.` : 'The price already follows the costs.');
  res.redirect(s(req.body.back) === 'costs' ? `/admin/spend?open=${sh.id}` : `/admin/shipments/${sh.id}#price`);
});

// Work finalized: the charges are final, and from now on each client sees what they pay. Reopening hides it again and wants a reason.
// One rule for every way a price becomes final: it has to be there, and below our cost only with a reason.
function finalize(req, sh) {
  D.reprice(sh.id);
  const m = D.shipmentMoney(sh.id, { expenses: true }), reason = s(req.body.reason).slice(0, 200);
  if (!m.hasPrice) return 'Set what the client pays first. Then press Work finalized.';
  if (m.profit < 0 && reason.length < 3) return `The client pays ${F.money(-m.profit, D.getSettings().currency)} less than it cost you. Type why, then press Work finalized.`;
  // Something is missing: it is listed, and only a tick finalizes without it.
  const open = D.finalChecks(sh.id);
  if (open.length && s(req.body.sure) !== '1') return `Not finalized yet. ${open.join('. ')}. Tick "Finalize without these" to go on anyway.`;
  D.lock(sh.id, req.user.name, reason);
  return '';
}
r.post('/shipments/:id/final', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  if (sh.locked) res.flash(`The work on ${sh.shipment_no} is already finalized.`);
  else {
    const no = finalize(req, sh);
    if (no) res.flash(no, 'err'); else res.flash(`Work finalized: ${sh.shipment_no}, ${F.money(D.shipmentMoney(sh.id).charged, res.locals.cur)}. Each client can now see what they pay.`);
  }
  res.redirect(`/admin/shipments/${sh.id}#final`);
});
r.post(['/shipments/:id/reopen', '/shipments/:id/quote/reopen'], admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const reason = s(req.body.reason).slice(0, 200);
  if (reason.length < 3) { res.flash('Type why you open it again. It is kept in the history.', 'err'); return res.redirect(`/admin/shipments/${sh.id}#final`); }
  D.tx(() => {
    D.unlock(sh.id, req.user.name, reason);
    db.prepare("UPDATE shipments SET quote_status = 'none', quote_sent_at = NULL, quote_decided_at = NULL, quote_by = '' WHERE id = ?").run(sh.id);
    D.reprice(sh.id);
  });
  res.flash(`${sh.shipment_no} is open again. Clients see only their watches and the status, and the charge is off their account until the work is finalized.`);
  res.redirect(`/admin/shipments/${sh.id}#final`);
});

// The names offered when putting a cost on a shipment, kept in one place and added to as you work.
r.post('/cost-labels', admin, (req, res) => {
  const add = s(req.body.add).slice(0, 60);
  const drop = s(req.body.remove);
  let list = costLabels();
  if (drop) list = list.filter((x) => x.toLowerCase() !== drop.toLowerCase());
  if (add && !list.some((x) => x.toLowerCase() === add.toLowerCase())) list.push(add);
  D.setSetting('cost_labels', list.join(', '));
  res.flash(add ? `"${add}" is now in the list.` : drop ? `"${drop}" removed from the list.` : 'Nothing changed.');
  res.redirect(backTo(req, '/admin/spend#labels'));
});

// Sends the costs to the client. Nothing past the inspection moves until they answer.
r.post('/shipments/:id/quote/send', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const back = `/admin/shipments/${sh.id}#money`;
  const m = D.shipmentMoney(sh.id);
  if (!m.hasPrice) { res.flash('Set what the client pays before sending it to them.', 'err'); return res.redirect(back); }
  // They can only answer a price they can see, and that is a final one.
  const no = sh.locked ? '' : finalize(req, sh);
  if (no) { res.flash(no, 'err'); return res.redirect(`/admin/shipments/${sh.id}#final`); }
  db.prepare("UPDATE shipments SET quote_status = 'sent', quote_sent_at = ?, quote_decided_at = NULL, quote_note = ?, quote_by = '' WHERE id = ?")
    .run(D.now(), s(req.body.note).slice(0, 300), sh.id);
  res.flash(`Work finalized and sent to the client: ${F.money(D.shipmentMoney(sh.id).charged, res.locals.cur)} for ${sh.shipment_no}. Nothing moves on until they approve it.`);
  res.redirect(back);
});

// The client may approve by phone or on WhatsApp; an admin can record that for them.
r.post('/shipments/:id/quote/accept', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const m = D.shipmentMoney(sh.id);
  const back = `/admin/shipments/${sh.id}#money`;
  if (!m.hasPrice) { res.flash('There is no price for them to approve yet.', 'err'); return res.redirect(back); }
  db.prepare("UPDATE shipments SET quote_status = 'accepted', quote_decided_at = ?, quote_by = ? WHERE id = ?")
    .run(D.now(), `${req.user.name}, for the client`, sh.id);
  D.addEvent(sh.id, { status: sh.status, note: `Costs approved for the client by ${req.user.name}: ${F.money(m.charged, res.locals.cur)}.` }, req.user.name);
  res.flash(`Approved on the client's behalf. ${sh.shipment_no} can move on.`);
  res.redirect(back);
});

// What the shipment cost us: the courier invoice, anything extra, and commissions we paid.
// These never reach the client; they are what the profit is worked out from.
r.post('/shipments/:id/expenses', admin, docUpload.array('invoice', 12), (req, res, next) => {
  const sh = getShipment(req);
  const files = req.files || [], first = files[0];
  if (!sh) { files.forEach((f) => removeFile(f.filename)); return next(); }
  // The same form sits on the shipment page and on the Costs tab; each goes back to where it came from.
  const back = costBack(req, sh.id);
  // An amount, or a percentage of what the watches are worth.
  const part = req.body.currency === '%', amount = part ? readPct(req.body.amount) : num(req.body.amount);
  const label = s(req.body.label).slice(0, 140);
  if (amount === null || wrong(amount) || !label) {
    files.forEach((f) => removeFile(f.filename));
    res.flash(part ? 'A percentage has to be from 0.01 to 1000.' : 'Say what the cost is for and how much it was: 0 or more.', 'err');
    return res.redirect(back);
  }
  const kind = F.EXPENSE_KINDS_ALL.includes(req.body.kind) ? req.body.kind : 'Other';
  const paid = req.body.paid === '1' ? 1 : 0;
  const currency = F.CURRENCIES.includes(req.body.currency) && req.body.currency !== res.locals.cur ? req.body.currency : '';
  const fxRate = num(req.body.fx_rate);
  const worth = part ? 0 : fxRate !== null && fxRate > 0 ? Math.round(amount * fxRate * 100) / 100 : inBoardCurrency(amount, currency, res.locals.cur);
  const legId = onShipment('legs', req.body.leg_id, sh.id);
  const watchId = onShipment('watches', req.body.watch_id, sh.id);
  const category = ['import', 'export', 'other', 'ignored'].includes(req.body.category) ? req.body.category : 'other';
  const destination = s(req.body.destination).slice(0, 80);
  rememberLabel(label);
  const made = db.prepare(`INSERT INTO expenses(shipment_id, kind, label, payee, amount, note, filename, mime, size, by_name, created_at, invoice_no, paid, paid_at, currency, amount_orig, leg_id, watch_id, fx_rate, category, destination)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    sh.id, kind, label, s(req.body.payee).slice(0, 120), worth, s(req.body.note).slice(0, 300),
    first ? first.filename : '', first ? first.mimetype : '', first ? first.size : 0, req.user.name, D.now(),
    s(req.body.invoice_no).slice(0, 60), paid, paid ? D.now() : null, currency || (fxRate ? req.body.currency : ''), (currency || fxRate) ? amount : null,
    legId, watchId, fxRate, category, destination);
  if (part) db.prepare("UPDATE expenses SET calc_type = 'percent', rate_value = ?, amount_orig = NULL, currency = '', fx_rate = NULL WHERE id = ?").run(amount, made.lastInsertRowid);
  keepCostFiles(sh.id, 'expense:' + made.lastInsertRowid, files.slice(1), req.user.name);
  res.flash(`${label}, ${part ? amount + '% of the value (' + F.money(D.expensesOf(sh.id).find((e) => e.id === Number(made.lastInsertRowid)).amount, res.locals.cur) + ')' : currency ? F.money(amount, currency) + ' (' + F.money(worth, res.locals.cur) + ')' : F.money(amount, res.locals.cur)}, added to ${sh.shipment_no}${files.length ? ', with ' + (files.length === 1 ? 'its file' : files.length + ' files') + ' attached' : ''}.`);
  res.redirect(back);
});

const costBack = (req, shipmentId) => (s(req.body.back) === 'costs' ? `/admin/spend?open=${shipmentId}` : s(req.body.back) === 'commission' ? `/admin/commission#ship-${shipmentId}` : `/admin/shipments/${shipmentId}#spend`);
const expenseBack = (req, e) => costBack(req, e.shipment_id);
function keepCostFiles(shipmentId, item, files, by) {
  for (const f of files) {
    db.prepare('INSERT INTO cost_files(shipment_id, item, name, filename, mime, size, by_name, created_at) VALUES(?,?,?,?,?,?,?,?)')
      .run(shipmentId, item, Buffer.from(f.originalname, 'latin1').toString('utf8').slice(0, 120), f.filename, f.mimetype, f.size, by, D.now());
  }
}
// When a cost goes, its files and its paid mark go with it.
function dropCostFiles(shipmentId, item) {
  for (const f of db.prepare('SELECT * FROM cost_files WHERE shipment_id = ? AND item = ?').all(shipmentId, item)) removeFile(f.filename);
  db.prepare('DELETE FROM cost_files WHERE shipment_id = ? AND item = ?').run(shipmentId, item);
  db.prepare('DELETE FROM cost_marks WHERE shipment_id = ? AND item = ?').run(shipmentId, item);
}
// Any cost of a shipment can carry files and be marked paid: the first leg, an invoice, a further leg, a cost added by hand, the commission.
const costItem = (shipmentId, item) => { const c = D.shipmentCosts(shipmentId); return c ? c.items.find((x) => x.item === item) : null; };
r.post('/shipments/:id/cost-files', admin, docUpload.array('files', 12), (req, res, next) => {
  const sh = getShipment(req);
  const files = req.files || [];
  const it = sh && costItem(sh.id, s(req.body.item));
  if (!it) { files.forEach((f) => removeFile(f.filename)); return next(); }
  keepCostFiles(sh.id, it.item, files, req.user.name);
  res.flash(files.length ? `${files.length === 1 ? 'File' : files.length + ' files'} attached to ${it.title}.` : 'Nothing was attached. Choose a PDF or a picture.', files.length ? 'ok' : 'err');
  res.redirect(costBack(req, sh.id));
});
r.post('/cost-files/:id/delete', admin, (req, res, next) => {
  const f = db.prepare('SELECT * FROM cost_files WHERE id = ?').get(Number(req.params.id));
  if (!f) return next();
  db.prepare('DELETE FROM cost_files WHERE id = ?').run(f.id);
  removeFile(f.filename);
  res.flash('File removed.');
  res.redirect(costBack(req, f.shipment_id));
});
r.post('/shipments/:id/cost-paid', admin, (req, res, next) => {
  const sh = getShipment(req);
  const it = sh && costItem(sh.id, s(req.body.item));
  if (!it) return next();
  const paid = it.paid ? 0 : 1;
  if (it.row) db.prepare('UPDATE expenses SET paid = ?, paid_at = ? WHERE id = ?').run(paid, paid ? D.now() : null, it.row.id);
  else db.prepare('INSERT INTO cost_marks(shipment_id, item, paid, paid_at) VALUES(?,?,?,?) ON CONFLICT(shipment_id, item) DO UPDATE SET paid = excluded.paid, paid_at = excluded.paid_at').run(sh.id, it.item, paid, paid ? D.now() : null);
  res.flash(`${it.title}: ${paid ? 'paid' : 'still to pay'}.`);
  res.redirect(costBack(req, sh.id));
});
r.post('/expenses/:id/delete', admin, (req, res, next) => {
  const e = db.prepare('SELECT * FROM expenses WHERE id = ?').get(Number(req.params.id));
  if (!e) return next();
  db.prepare('DELETE FROM expenses WHERE id = ?').run(e.id);
  dropCostFiles(e.shipment_id, 'expense:' + e.id);
  if (e.filename) removeFile(e.filename);
  res.flash('Cost removed.');
  res.redirect(expenseBack(req, e));
});

// What the first trip cost, in US dollars
r.post('/shipments/:id/calc-settings', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const leg1 = s(req.body.leg1_usd) === '' ? null : num(req.body.leg1_usd);
  if (Number.isNaN(leg1)) { res.flash('Type a number, or leave the box empty.', 'err'); return res.redirect(costBack(req, sh.id)); }
  if (wrong(leg1)) { res.flash('The first trip has to be 0 or more. Nothing was changed.', 'err'); return res.redirect(costBack(req, sh.id)); }
  const was = sh.leg1_usd ?? null, it = costItem(sh.id, 'leg1'), usd = (v) => (v === null ? 'no amount' : F.money(v, 'USD'));
  db.prepare('UPDATE shipments SET leg1_usd = ? WHERE id = ?').run(leg1, sh.id);
  res.flash((was === leg1 ? `The first trip stays at ${usd(leg1)}.` : was === null ? `First trip saved: ${usd(leg1)}.` : `First trip changed from ${usd(was)} to ${usd(leg1)}.`)
    + (it && it.paid && was !== leg1 && leg1 ? ' It is still marked as paid. If you have not paid the difference yet, press Paid to undo it.' : ''));
  res.redirect(costBack(req, sh.id));
});

// What we pay the broker, from views/partials/brokerset.ejs: under and from the limit, each an amount or a percentage of the value.
// Returns what D.setBroker() takes, or null when something is wrong. Without the fields on the form: undefined.
function brokerForm(b) {
  if (b.bk_big === undefined) return undefined;
  const pctSmall = b.bk_small_unit === 'pct', pctBig = b.bk_big_unit !== 'fix', small = (pctSmall ? readPct : num)(b.bk_small), big = (pctBig ? readPct : num)(b.bk_big), line = num(b.bk_line);
  if (wrong(small) || wrong(big) || wrong(line) || big === null) return null;
  return { small: pctSmall ? null : small, small_rate: pctSmall && small !== null ? small / 100 : null, big: pctBig ? null : big, rate: pctBig ? big / 100 : Number(D.getSettings().commission_rate_default), line };
}
const BAD_BROKER = 'An amount has to be 0 or more, a percentage from 0.01 to 1000, and what a watch from the limit up pays cannot be empty. Nothing was changed.';
// [rate, amount] of one watch that differs, from views/partials/brokerget.ejs. Empty: the same as the shipment. Not on the form: as it was.
const brokerOf = (body, w) => {
  const v = body['own_' + w.id];
  if (v === undefined) return [w.commission_rate, w.commission_fixed];
  if (s(v) === '') return [null, null];
  return body['unit_' + w.id] === 'pct' ? [readPct(v) / 100, null] : [null, num(v)];
};
// A percentage as people type it: 0.01 to 1000, empty is not set.
const readPct = (v) => { const n = num(v); return n === null ? null : n >= 0.01 && n <= 1000 ? n : NaN; };
const wrong = (v) => Number.isNaN(v) || (v !== null && v !== undefined && v < 0);
r.post('/shipments/:id/commission', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const back = s(req.body.back) === 'costs' ? `/admin/spend?open=${sh.id}#broker` : `/admin/shipments/${sh.id}#broker`;
  const none = s(req.body.none) === '1', set = none ? { rate: 0, small: 0, small_rate: null, big: null, line: sh.broker_line } : brokerForm(req.body);
  const rows = D.watchesOf(sh.id).map((w) => [...(none ? [null, null] : brokerOf(req.body, w)), w.id]);
  if (!set || rows.some((x) => wrong(x[0]) || wrong(x[1]))) { res.flash(BAD_BROKER, 'err'); return res.redirect(back); }
  const say = () => { const x = D.shipmentCosts(sh.id); return `${F.brokerText(x.calc, res.locals.cur)}: ${F.money(x.clients.reduce((a, y) => a + y.commission, 0), res.locals.cur)}`; }, was = say();
  D.tx(() => {
    D.setBroker(sh.id, set);
    for (const row of rows) db.prepare('UPDATE watches SET commission_rate = ?, commission_fixed = ? WHERE id = ?').run(...row);
  });
  D.logRate(sh.id, 'Broker', was, say(), req.user.name);
  const c = D.shipmentCosts(sh.id);
  res.flash(`Saved. The broker commission on ${sh.shipment_no} is ${F.money(c.clients.reduce((a, x) => a + x.commission, 0), res.locals.cur)}.`);
  res.redirect(back);
});

// A watch or leg picked in a form, only when it is on this shipment.
const onShipment = (table, id, shipmentId) => (Number(id) && db.prepare(`SELECT id FROM ${table} WHERE id = ? AND shipment_id = ?`).get(Number(id), shipmentId) ? Number(id) : null);

// Multi-leg routing on a shipment. A leg carries a cost, so it is for admins.
r.post('/shipments/:id/legs', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const rawIds = req.body.watch_ids;
  const watchIds = Array.isArray(rawIds) ? rawIds : (rawIds ? [rawIds] : []);
  const amount = s(req.body.amount_orig) === '' ? null : num(req.body.amount_orig);
  const legFx = s(req.body.fx_rate) === '' ? null : num(req.body.fx_rate);
  D.saveLeg(sh.id, {
    from_loc: s(req.body.from_loc),
    to_loc: s(req.body.to_loc),
    mode: s(req.body.mode),
    carrier_or_person: s(req.body.carrier_or_person),
    awb: s(req.body.awb),
    amount_orig: amount,
    currency: s(req.body.currency) || 'USD',
    fx_rate: legFx > 0 ? legFx : null,
    note: s(req.body.note),
    watch_ids: watchIds.map((id) => onShipment('watches', id, sh.id)).filter(Boolean)
  });
  res.flash('Trip added.');
  res.redirect(`/admin/shipments/${sh.id}#calc`);
});
r.post('/legs/:id/delete', admin, (req, res, next) => {
  const leg = db.prepare('SELECT * FROM legs WHERE id = ?').get(Number(req.params.id));
  if (!leg) return next();
  D.deleteLeg(leg.id, leg.shipment_id);
  dropCostFiles(leg.shipment_id, 'leg:' + leg.id);
  res.flash('Trip removed.');
  res.redirect(`/admin/shipments/${leg.shipment_id}#calc`);
});

// Invoices with categorized EUR/USD line items + PDF upload
r.post('/shipments/:id/invoices', admin, docUpload.single('pdf'), (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) { if (req.file) removeFile(req.file.filename); return next(); }
  const arr = (v) => (Array.isArray(v) ? v : (v !== undefined && v !== '' ? [v] : []));
  const descs = arr(req.body.line_desc);
  const amts = arr(req.body.line_amount);
  const cats = arr(req.body.line_category);
  const dests = arr(req.body.line_dest);
  const wids = arr(req.body.line_watch_id);
  const lids = arr(req.body.line_leg_id);
  const lines = [];
  for (let i = 0; i < Math.max(descs.length, amts.length); i++) {
    const amt = num(amts[i]);
    if (amt === null || Number.isNaN(amt)) continue;
    lines.push({
      description: s(descs[i]),
      amount_orig: amt,
      category: s(cats[i]) || 'import',
      destination: s(dests[i]),
      watch_id: onShipment('watches', wids[i], sh.id),
      leg_id: onShipment('legs', lids[i], sh.id)
    });
  }
  const declared = num(req.body.declared_total);
  if (declared === null || !lines.length) {
    if (req.file) removeFile(req.file.filename);
    res.flash('Enter the invoice total and at least one line item.', 'err');
    return res.redirect(`/admin/shipments/${sh.id}#calc`);
  }
  try {
    D.saveInvoice(sh.id, {
      id: req.body.invoice_id ? Number(req.body.invoice_id) : null,
      invoice_no: s(req.body.invoice_no),
      issuer: s(req.body.issuer),
      consignee: s(req.body.consignee),
      inv_date: s(req.body.inv_date),
      currency: s(req.body.currency) || 'EUR',
      fx_rate: num(req.body.fx_rate) > 0 ? num(req.body.fx_rate) : null,
      declared_total: declared,
      filename: req.file ? req.file.filename : '',
      mime: req.file ? req.file.mimetype : '',
      size: req.file ? req.file.size : 0
    }, lines, req.user.name);
    res.flash('Invoice saved.');
  } catch (err) {
    if (req.file) removeFile(req.file.filename);
    res.flash(err.message || 'Invoice lines do not match declared total.', 'err');
  }
  res.redirect(`/admin/shipments/${sh.id}#calc`);
});

// Exports: XLSX, PDF, and organized ZIP (single shipment & all shipments)
const exportShipmentIds = () => db.prepare('SELECT id FROM shipments ORDER BY id').all().map((r) => r.id);

r.get('/shipments/export.xlsx', admin, async (req, res, next) => {
  try {
    const buf = await E.buildXlsx(exportShipmentIds(), true);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="all_shipments.xlsx"');
    res.send(Buffer.from(buf));
  } catch (err) { next(err); }
});
r.get('/shipments/export.pdf', admin, async (req, res, next) => {
  try {
    const bytes = await E.buildPdf(exportShipmentIds(), true);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="all_shipments.pdf"');
    res.send(Buffer.from(bytes));
  } catch (err) { next(err); }
});
r.get('/shipments/export.zip', admin, async (req, res, next) => {
  try {
    await E.streamZip(res, exportShipmentIds(), `all_shipments_${new Date().toISOString().slice(0, 10)}.zip`, true);
  } catch (err) { next(err); }
});

r.get('/shipments/:id/export.xlsx', admin, async (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  try {
    const buf = await E.buildXlsx([sh.id]);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${sh.shipment_no}.xlsx"`);
    res.send(Buffer.from(buf));
  } catch (err) { next(err); }
});
r.get('/shipments/:id/export.pdf', admin, async (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  try {
    const bytes = await E.buildPdf([sh.id]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${sh.shipment_no}.pdf"`);
    res.send(Buffer.from(bytes));
  } catch (err) { next(err); }
});
r.get('/shipments/:id/export.zip', admin, async (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  try {
    await E.streamZip(res, [sh.id], `${sh.shipment_no}.zip`);
  } catch (err) { next(err); }
});
r.post('/invoices/:id/delete', admin, (req, res, next) => {
  const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(Number(req.params.id));
  if (!inv) return next();
  D.deleteInvoice(inv.id, inv.shipment_id);
  dropCostFiles(inv.shipment_id, 'invoice:' + inv.id);
  if (inv.filename) removeFile(inv.filename);
  res.flash('Invoice removed.');
  res.redirect(`/admin/shipments/${inv.shipment_id}#calc`);
});
// The figure stays as typed; only the currency it is read in changes, and its worth is worked out again.
r.post('/expenses/:id/currency', admin, (req, res, next) => {
  const e = db.prepare('SELECT * FROM expenses WHERE id = ?').get(Number(req.params.id));
  if (!e) return next();
  const cur = res.locals.cur;
  const to = F.CURRENCIES.includes(req.body.currency) ? req.body.currency : cur;
  const typed = e.currency ? e.amount_orig : e.amount;
  const worth = inBoardCurrency(typed, to === cur ? '' : to, cur);
  db.prepare('UPDATE expenses SET currency = ?, amount_orig = ?, amount = ? WHERE id = ?').run(to === cur ? '' : to, to === cur ? null : typed, worth, e.id);
  res.flash(`${e.label}: ${F.money(typed, to)}${to === cur ? '' : ', which is ' + F.money(worth, cur)}.`);
  res.redirect(expenseBack(req, e));
});
// The rates used to turn a cost in another currency into the board's own. Changing one works every such cost out again.
r.post('/spend/rates', admin, (req, res) => {
  const cur = res.locals.cur, now = rates(), asWas = rates(), drafts = req.body.now === '1';
  // The table is kept against one fixed base. What is typed here is "one unit in the board's currency", so it is
  // turned back to that base, and the board currency's own rate is left as it is.
  const base = now[cur] || 1;
  for (const c of F.CURRENCIES) { const v = num(req.body['rate_' + c]); if (c !== cur && v !== null && !Number.isNaN(v) && v > 0) now[c] = v * base; }
  let n = 0;
  D.tx(() => {
    const move = D.pinRates();
    D.setSetting('rates', JSON.stringify(now));
    D.setSetting('fx_eur_to_usd', String(Math.round((now.EUR / (now.USD || 1)) * 1e6) / 1e6));
    for (const c of F.CURRENCIES) if (c !== cur) { const say = (t) => String(Math.round((t[c] / (t[cur] || 1)) * 1e6) / 1e6) + ' ' + cur; D.logRate(null, '1 ' + c, say(asWas), say(now), req.user.name); }
    if (!drafts) return;
    move();
    for (const e of db.prepare("SELECT e.* FROM expenses e JOIN shipments x ON x.id = e.shipment_id WHERE e.currency <> '' AND x.locked = 0 AND x.quote_status <> 'accepted'").all()) {
      db.prepare('UPDATE expenses SET amount = ? WHERE id = ?').run(inBoardCurrency(e.amount_orig, e.currency, cur), e.id); n++;
    }
  });
  res.flash(drafts ? 'Rates saved, and used on the drafts too. Finalized shipments keep theirs.' : 'Rates saved. They count for costs you add from now on.');
  res.redirect('/admin/spend');
});
// Paid or still to pay, switched with one press.
r.post('/expenses/:id/paid', admin, (req, res, next) => {
  const e = db.prepare('SELECT * FROM expenses WHERE id = ?').get(Number(req.params.id));
  if (!e) return next();
  const paid = e.paid ? 0 : 1;
  db.prepare('UPDATE expenses SET paid = ?, paid_at = ? WHERE id = ?').run(paid, paid ? D.now() : null, e.id);
  res.flash(`${e.label}: marked as ${paid ? 'paid' : 'still to pay'}.`);
  res.redirect(expenseBack(req, e));
});
// The invoice can arrive after the cost is written down: attach it, or replace the one that is there.
r.post('/expenses/:id/invoice', admin, docUpload.single('invoice'), (req, res, next) => {
  const e = db.prepare('SELECT * FROM expenses WHERE id = ?').get(Number(req.params.id));
  if (!e) { if (req.file) removeFile(req.file.filename); return next(); }
  if (!req.file) { res.flash('No file added. Use a PDF or an image.', 'err'); return res.redirect(expenseBack(req, e)); }
  db.prepare('UPDATE expenses SET filename = ?, mime = ?, size = ? WHERE id = ?').run(req.file.filename, req.file.mimetype, req.file.size, e.id);
  if (e.filename) removeFile(e.filename);
  res.flash(`Invoice attached to ${e.label}.`);
  res.redirect(expenseBack(req, e));
});

// ---------- deleting a shipment (admin only) ----------
// What a delete takes with it, so the page can say it plainly before anything happens.
function deleteTally(shipmentId) {
  const n = (sql) => db.prepare(sql).get(shipmentId).n;
  return {
    watches: n('SELECT COUNT(*) n FROM watches WHERE shipment_id = ?'),
    events: n('SELECT COUNT(*) n FROM events WHERE shipment_id = ?'),
    photos: n('SELECT COUNT(*) n FROM photos WHERE shipment_id = ?'),
    docs: n('SELECT COUNT(*) n FROM docs WHERE shipment_id = ?')
  };
}

r.post('/shipments/:id/delete', admin, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  // The shipment number has to be typed back, so this cannot happen by a stray click.
  if (s(req.body.confirm).toUpperCase() !== sh.shipment_no.toUpperCase()) {
    res.flash(`Nothing was deleted. Type ${sh.shipment_no} exactly to delete it.`, 'err');
    return res.redirect(`/admin/shipments/${sh.id}#danger`);
  }
  const tally = deleteTally(sh.id);
  // Read the filenames first: the rows go with the shipment.
  const files = [
    ...db.prepare('SELECT filename FROM photos WHERE shipment_id = ?').all(sh.id),
    ...db.prepare('SELECT filename FROM docs WHERE shipment_id = ?').all(sh.id),
    ...db.prepare("SELECT filename FROM expenses WHERE shipment_id = ? AND filename <> ''").all(sh.id),
    ...db.prepare("SELECT filename FROM invoices WHERE shipment_id = ? AND filename <> ''").all(sh.id),
    ...db.prepare('SELECT filename FROM cost_files WHERE shipment_id = ?').all(sh.id)
  ].map((f) => f.filename);
  // watches, events, photos and docs all hang off the shipment and go with it.
  D.tx(() => {
    db.prepare('DELETE FROM requests WHERE shipment_id = ?').run(sh.id);
    db.prepare('DELETE FROM shipments WHERE id = ?').run(sh.id);
  });
  files.forEach(removeFile);
  res.flash(`${sh.shipment_no} deleted, with ${tally.watches} watch${tally.watches === 1 ? '' : 'es'}, `
    + `${tally.events} update${tally.events === 1 ? '' : 's'}, ${tally.photos} picture${tally.photos === 1 ? '' : 's'} `
    + `and ${tally.docs} document${tally.docs === 1 ? '' : 's'}. The numbers it used are never issued again.`);
  res.redirect('/admin/shipments');
});

r.get('/shipments/:id/print', (req, res, next) => {
  const d = D.shipmentDetail(Number(req.params.id));
  if (!d) return next();
  res.render('print', { title: `Print ${d.sh.shipment_no}`, ...d, watches: D.billedWatches(d.sh.id, d.watches), first: d.events[d.events.length - 1], auto: req.query.auto === '1' });
});

// ---------- watches ----------
r.get('/watches/:id', (req, res, next) => {
  const h = History.forTeam(Number(req.params.id));
  if (!h) return next();
  res.render('watch', { title: 'History of ' + h.w.watch, nav: 'watches', staffView: true, ...h });
});
r.get('/watches', (req, res) => {
  const q = s(req.query.q);
  const allRows = D.listWatches({ q });
  const destKey = placeKey;
  const dest = s(req.query.dest).toLowerCase();
  const rows = dest ? allRows.filter((x) => destKey(x) === dest) : allRows;
  // Cards are the usual way to look at the watches; the table is one click away.
  const view = req.query.view === 'list' ? 'list' : 'cards';
  const place = placeOf;
  const locations = deliveryPlaces(allRows);
  const groups = [
    ['ready', 'Ready to deliver', 'Approved by the client, packed or being packed.'],
    ['incoming', 'Incoming', 'Accepted, on their way to you.'],
    ['received', 'Received', 'Arrived and being checked.'],
    ['stock', 'In stock', 'Checked and with you, waiting on the client.'],
    ['moving', 'On the way', 'Left you, not delivered yet.'],
    ['delivered', 'Delivered', 'Handed over.']
  ].map(([key, name, hint]) => ({ key, name, hint, rows: rows.filter((x) => place(x) === key) }));
  const thumbs = watchPictures(rows);
  // The list has the same sections as the cards, as tabs, with All in front.
  const tabs = { all: rows };
  for (const g of groups) tabs[g.key] = g.rows;
  const tab = tabs[req.query.tab] ? req.query.tab : 'all';
  const placeName = new Map(groups.flatMap((g) => g.rows.map((x) => [x.watch_row_id, g.name])));
  const w = s(req.query.w);
  // The search finds every watch of the shipment it is on, so the one asked for is taken by its own number.
  const hits = w ? D.listWatches({ q: w }) : rows, watch = hits.find((x) => x.watch_no.toLowerCase() === w.toLowerCase()) || hits[0];
  let detail = null;
  if (watch) {
    const d = D.shipmentDetail(watch.id);
    const acc = D.parseAcc(watch.accessories);
    detail = {
      photos: d.photos.filter((p) => !p.watch_id || p.watch_id === watch.watch_row_id).slice(0, 3),
      money: req.user.role === 'courier' ? null : D.billedWatches(watch.id).find((x) => x.id === watch.watch_row_id), cost: req.user.role === 'admin' ? d.costs.watchCost.get(watch.watch_row_id) || 0 : null, draft: watch.cost !== null && !F.isBillable(watch),
      accOk: acc.filter((a) => a.ok).length, accAll: acc.length, siblings: d.watches.length - 1
    };
  }
  res.render('admin/watches', { title: 'Watches', nav: 'watches', q, w, tab, tabs, rows: tabs[tab], watch, detail, numbering: D.numbering(), view, groups, thumbs, placeName, dest, locations,
    toDeliverAll: allRows.filter((x) => !F.isClosed(x.status)).length });
});

// ---------- clients (admin) ----------
function clientRows() {
  const all = D.listShipments();
  const parts = D.partsByClient();
  return db.prepare("SELECT * FROM users WHERE role = 'client' ORDER BY id").all().map((u) => {
    // A client's shipments are the ones carrying a watch of theirs. On a shipment shared with others only their own watches count.
    const part = parts.get(u.id) || new Map();
    const mine = all.filter((x) => part.has(x.id)), cash = D.clientMoney(u.id, parts);
    return {
      ...u, cash, price: cash.price, made: cash.made, wallet: D.wallet(u.id, parts),
      active: mine.filter((x) => !F.isClosed(x.status)).length,
      delivered: mine.filter((x) => x.status === 'Delivered').length,
      spent: cash.spent, // what their watches cost us, the same figure as on their own page
      paid: cash.paid, owed: cash.left, // money received, and what is still open, also where the price is a draft
      state: F.userState(u)
    };
  });
}
const cleanName = (v) => s(v).replace(/\s+/g, ' ').slice(0, 80);
r.get('/clients', admin, (req, res) => {
  const q = s(req.query.q).toLowerCase();
  const everyone = clientRows();
  // A shipment shared by several clients is one shipment here, however many of them have a watch on it.
  const ships = D.listShipments();
  const open = ships.filter((x) => !F.isClosed(x.status));
  const found = everyone.filter((u) => !q || [u.name, F.noLogin(u) ? '' : u.email, u.number, u.city].some((x) => x.toLowerCase().includes(q)));
  const tabs = { all: found, active: found.filter((u) => u.active > 0), low: found.filter((u) => u.wallet.available < 0) };
  const tab = tabs[req.query.tab] ? req.query.tab : 'all';
  const top = everyone.filter((u) => u.spent > 0).sort((a, b) => b.spent - a.spent).slice(0, 4);
  res.render('admin/clients', {
    title: 'Clients', nav: 'clients', view: req.query.view === 'list' ? 'list' : 'cards', q: s(req.query.q), tab, tabs, rows: tabs[tab].slice().sort((a, b) => b.active - a.active || b.delivered - a.delivered || a.id - b.id), top, topMax: top.length ? top[0].spent : 1,
    low: everyone.filter((u) => u.wallet.available < 0), numbering: D.numbering(),
    kpi: {
      clients: everyone.length, withActive: everyone.filter((u) => u.active > 0).length, moving: sum(open, (x) => x.watch_count),
      low: everyone.filter((u) => u.wallet.available < 0).length, spent: sum(everyone, (u) => u.spent), shipments: open.length + ships.filter((x) => x.status === 'Delivered').length
    }
  });
});

// A client by name alone: enough to put watches under. The name can be changed, and a sign-in given, on their page.
// The terms typed in views/partials/terms.ejs. An empty box is not set. Percentages go from 0.01 to 1000, a discount stops at 100. Null when something is wrong, with why.
function readTerms(b) {
  const t = {};
  for (const [k, name] of [['low', 'What you add'], ['high', 'The rate for big shipments'], ['off', 'The discount']]) {
    const v = num(b['t_' + k]) ?? null, kind = b[`t_${k}_kind`] === 'fix' ? 'fix' : 'pct';
    if (wrong(v)) return { bad: `${name} has to be a number of 0 or more.` };
    if (v !== null && kind === 'pct' && (v < 0.01 || v > (k === 'off' ? 100 : 1000))) return { bad: `${name} goes from 0.01% to ${k === 'off' ? 100 : 1000}%. Leave it empty for none.` };
    t[k] = v; t[k + '_kind'] = kind;
  }
  t.lim = num(b.t_lim) ?? null;
  if (wrong(t.lim)) return { bad: 'The value for big shipments has to be a number of 0 or more.' };
  if (t.lim !== null && t.high === null) return { bad: 'For big shipments, type the rate too, or leave the value empty.' };
  if (t.high !== null && t.lim === null && !D.getSettings().big_limit_default) return { bad: 'For big shipments, type the value it starts from. There is no usual one in the settings.' };
  return { t };
}
r.post('/clients/:id/terms', admin, (req, res, next) => {
  const u = D.getUser(Number(req.params.id));
  if (!u || u.role !== 'client') return next();
  const { t, bad } = readTerms(req.body), back = req.body.back === 'user' ? `/admin/users/${u.id}#terms` : `/admin/clients/${u.id}#terms`;
  if (bad) { res.flash(bad + ' Nothing was changed.', 'err'); return res.redirect(back); }
  const every = req.body.now === '1' ? D.openPrices(u.id) : [], held = every.filter((x) => D.holds().has(u.id + ':' + x.id)), open = every.filter((x) => !held.includes(x));
  D.tx(() => { D.saveTerms(u.id, t, req.user.name); for (const sh of open) D.applyTerms(sh.id, { only: u.id }); });
  const text = F.termsText(t, res.locals.cur);
  res.flash((text ? `Saved for ${u.name}: ${text}. New shipments follow it.` : `${u.name} has no terms of their own now. You type their prices.`) + (open.length ? ` Also used on ${open.map((x) => x.shipment_no).join(', ')}.` : '')
    + (held.length ? ` ${held.map((x) => x.shipment_no).join(', ')} ${held.length === 1 ? 'keeps its price' : 'keep their prices'}: ${u.name} already paid on ${held.length === 1 ? 'it' : 'them'}.` : ''));
  res.redirect(back);
});
r.post('/clients', admin, (req, res) => {
  const name = cleanName(req.body.name);
  const same = name && D.clientsNamed(name)[0];
  if (!name) res.flash('Type the client\u2019s name.', 'err');
  else if (same) res.flash(`There is already a client called ${same.name}, ${same.number}.`, 'err');
  else if (readTerms(req.body).bad) res.flash(readTerms(req.body).bad + ' The client was not added.', 'err');
  else {
    const u = D.addClientByName(name, { city: s(req.body.city).slice(0, 60) }), { t } = readTerms(req.body);
    D.saveTerms(u.id, t, req.user.name);
    res.flash(`${u.name} added as ${u.number}.` + (F.termsText(t, res.locals.cur) ? ` ${F.termsText(t, res.locals.cur)}.` : ''));
    return res.redirect('/admin/clients/' + u.id);
  }
  res.redirect('/admin/clients');
});

// One client: their own shipments, watches, files and money. Of a shipment shared with other clients only their part is here,
// built from the same rows the client gets in their portal (D.clientShipments).
r.get('/clients/:id', admin, (req, res, next) => {
  const u = D.getUser(Number(req.params.id));
  if (!u || u.role !== 'client') return next();
  const ships = D.realNumbers(D.clientShipments(u)).map((x) => { const c = D.shipmentCosts(x.id).clients.find((y) => y.id === u.id) || { total: 0 }, f = D.shipFigures(x.id, u.id), paid = f.paid; return { ...x, spent: c.total, figs: f, byWatch: D.shipmentCosts(x.id).watchCost, worth: sum(x.part.mine, (w) => w.value ?? w.admin_value ?? 0), paid, left: x.part.cost === null ? 0 : Math.max(0, Math.round((x.part.cost - paid) * 100) / 100) }; });
  const watches = ships.flatMap((x) => x.part.mine.map((w) => ({ ...w, sid: x.id, shipment_no: x.shipment_no, status: x.status, origin: x.origin })));
  const ids = new Set(watches.map((w) => w.id)), whole = new Map(ships.filter((x) => x.part.whole).map((x) => [x.id, x]));
  const byShip = new Map(ships.map((x) => [x.id, x]));
  const onShips = (table) => (ships.length ? db.prepare(`SELECT * FROM ${table} WHERE shipment_id IN (${ships.map(() => '?').join(',')}) ORDER BY id DESC`).all(...ships.map((x) => x.id)) : [])
    .filter((x) => (x.watch_id ? ids.has(x.watch_id) : whole.has(x.shipment_id)))
    .map((x) => ({ ...x, shipment_no: byShip.get(x.shipment_id).shipment_no, watch_no: (watches.find((w) => w.id === x.watch_id) || { watch_no: '' }).watch_no }));
  const docs = onShips('docs'), photos = onShips('photos');
  for (const w of watches) { const own = photos.filter((p) => p.watch_id === w.id && !p.accessory); w.thumb = own.find((p) => p.label !== F.CATALOGUE_TAG) || own[0] || null; }
  for (const x of ships) { const seen = new Set(); x.pics = watches.filter((w) => w.sid === x.id && w.thumb && !seen.has(w.thumb.id) && seen.add(w.thumb.id)).map((w) => w.thumb); }
  const account = D.accountFor(u.id, ships), said = tellAll(u, D.clientShipments(u).map(D.asShown), siteOf(req), res.locals.cur);
  ships.sort((a, b) => b.id - a.id); // newest on top
  const tab = ['shipments', 'watches', 'cost', 'files', 'money'].includes(req.query.tab) ? req.query.tab : 'shipments';
  res.render('admin/client', { title: u.name, nav: 'clients', u, bills: tab === 'money' ? ships.flatMap((x) => Bills.forShipment(x.id).filter((o) => o.client.id === u.id).map((o) => ({ ...o, sid: x.id, no: x.shipment_no }))) : [], tell: said ? tell(u, said) : null, tab, ships, watches, docs, photos, account, cash: D.clientMoney(u.id), figs: D.clientFigures(u.id), terms: D.termsOf(u), termsLog: D.termsLog(u.id), openPrices: D.openPrices(u.id), wallet: D.wallet(u.id),
    active: ships.filter((x) => !F.isClosed(x.status)).length, moving: watches.filter((w) => !F.isClosed(w.status)).length, spent: sum(ships, (x) => x.spent), shared: ships.some((x) => !x.part.whole) });
});

// Whose watches: one watch, or every watch a client has on this shipment, goes to another client (an existing one or a new name).
r.post('/shipments/:id/owner', admin, (req, res, next) => {
  const sh = db.prepare('SELECT id FROM shipments WHERE id = ?').get(Number(req.params.id));
  if (!sh) return next();
  const back = `/admin/spend?open=${sh.id}#who`;
  const fail = (text) => { res.flash(text, 'err'); res.redirect(back); };
  if (db.prepare('SELECT locked FROM shipments WHERE id = ?').get(sh.id).locked) return fail('The work on this shipment is finalized. Reopen it first, then move the watches.');
  const one = Number(req.body.watch) || 0, from = Number(req.body.from) || 0;
  if (!one && !from) return fail('Choose which watches to move.');
  const moving = D.watchesOf(sh.id).filter((w) => (one ? w.id === one : w.owner_id === from));
  if (!moving.length) return fail('Those watches are no longer on this shipment.');
  const name = cleanName(req.body.new_name);
  const same = name && D.clientsNamed(name)[0];
  if (same) return fail(`There is already a client called ${same.name}, ${same.number}. Pick them from the list.`);
  const picked = name ? null : D.getUser(Number(req.body.to) || 0);
  if (!name && (!picked || picked.role !== 'client')) return fail('Choose a client, or type a new client\u2019s name.');
  const { to, hand } = D.tx(() => {
    const client = name ? D.addClientByName(name) : picked;
    return { to: client, hand: D.giveWatches(sh.id, moving.map((w) => w.id), client.id) };
  });
  res.flash(`${moving.length === 1 ? 'That watch now belongs' : moving.length + ' watches now belong'} to ${to.name}${name ? ', added as ' + to.number : ''}.` + handOverText(hand));
  res.redirect(back);
});

// ---------- what shipments cost us (admin) ----------
// Every figure here is D.shipmentCosts: the same total as on the shipment, the overview, the Money page and the client's page.
// Every client with what their watches cost us, shipment by shipment, from the rows of the Costs page. Totals are D.clientTotals,
// the same figures as under Client payments.
function costsByClient(ships) {
  const totals = D.clientTotals(), prices = D.partsByClient(), people = new Map();
  for (const ship of ships) for (const o of ship.owners) {
    if (!people.has(o.id)) people.set(o.id, { id: o.id, name: o.name || 'No client', no: o.no, ships: [], count: 0 });
    const p = people.get(o.id), part = (prices.get(o.id) || new Map()).get(ship.id), c = o.cost;
    const price = part && part.cost !== null && part.cost !== undefined ? part.cost : null, billable = F.isBillable({ ...ship, cost: price });
    p.ships.push({ ship, watches: o.watches, cost: c, price, billable, made: price === null ? null : (price || 0) - (c ? c.total : 0), fig: part ? D.shipFigures(ship.id, o.id) : null,
      parts: c ? [['First trip', c.leg1], ['Import', c.import], ['Export', c.export], ['Other costs', c.other], ['Broker commission', c.commission]].filter((x) => x[1]).map(([kind, total]) => ({ kind, total })) : [] });
    p.count += o.watches.length;
  }
  for (const p of people.values()) {
    p.spent = totals.spent.get(p.id) || 0; p.charged = totals.price.get(p.id) || 0; p.draft = totals.draft.get(p.id) || 0; p.profit = totals.made.get(p.id) || 0;
    p.owed = p.charged - (totals.paid.get(p.id) || 0); p.figs = D.clientFigures(p.id); p.unpriced = p.ships.filter((x) => x.price === null).length;
    p.find = [p.name, p.no, ...p.ships.flatMap((x) => [x.ship.shipment_no, ...x.watches.flatMap((w) => [w.watch_no, w.stock_no, w.brand === 'Other' ? '' : w.brand, w.watch, w.reference, w.serial])])].filter(Boolean).join(' ').toLowerCase();
  }
  return [...people.values()].sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name));
}
r.get('/spend', admin, (req, res) => {
  const q = s(req.query.q).slice(0, 80);
  // The same place typed with other capitals is one place.
  const uniq = (list) => list.filter((x, i, a) => x && a.findIndex((y) => String(y).toLowerCase() === String(x).toLowerCase()) === i);
  const every = D.listWatches(), thumbs = watchPictures(every), shipPics = shipPictures(every);
  const ships = D.listShipments().map((sh) => {
    const costs = D.shipmentCosts(sh.id);
    const watches = D.watchesOf(sh.id).map((w) => ({ ...w, share: costs.watchCost.get(w.id) || 0, pic: thumbs.get(w.id) || null }));
    // A shipment can end in more than one place and belong to more than one client: both are read off its watches.
    const dests = uniq(watches.map((w) => w.dest)).length ? uniq(watches.map((w) => w.dest)) : uniq([(sh.destination || '').trim()]);
    const owners = [];
    for (const w of watches) {
      let o = owners.find((x) => x.id === w.owner_id);
      if (!o) owners.push(o = { id: w.owner_id, name: w.owner_name, no: w.owner_no, watches: [], cost: costs.clients.find((c) => c.id === w.owner_id) || null });
      o.watches.push(w);
    }
    if (!owners.length) owners.push({ id: sh.client_id, name: sh.client_name, no: sh.client_no, watches: [], cost: null });
    for (const o of owners) o.dests = uniq(o.watches.map((w) => w.dest));
    // Everything the search box can find this shipment by: its numbers, its clients, its watches, its costs, its places.
    const find = [sh.shipment_no, sh.ext_ref, sh.origin, sh.via, sh.destination, ...dests, F.say(sh.status), ...owners.flatMap((o) => [o.name, o.no]),
      ...watches.flatMap((w) => [w.watch_no, w.stock_no, w.brand === 'Other' ? '' : w.brand, w.watch, w.reference, w.serial]),
      ...costs.items.flatMap((e) => [e.kind, e.title, e.sub])].map((x) => String(x || '').trim()).filter(Boolean).join(' ').toLowerCase();
    return { ...sh, figs: D.shipFigures(sh.id), costs, watches, owners, dests, find, pics: shipPics.get(sh.id) || [], stops: uniq([...F.stops({ origin: sh.origin, via: sh.via, destination: '' }), dests.join(' / ')].filter(Boolean)) };
  }).sort((a, b) => b.shipment_no.localeCompare(a.shipment_no, undefined, { numeric: true }));
  const places = [];
  for (const x of ships) for (const name of x.dests) {
    const p = places.find((y) => y.key === name.toLowerCase());
    p ? p.n++ : places.push({ key: name.toLowerCase(), name, n: 1 });
  }
  const loc = places.some((p) => p.key === s(req.query.loc).toLowerCase()) ? s(req.query.loc).toLowerCase() : '';
  const show = ['topay', 'nofile'].includes(req.query.show) ? req.query.show : '';
  const rows = ships.filter((x) => (!loc || x.dests.some((d) => d.toLowerCase() === loc)) && (show !== 'topay' || x.costs.unpaid) && (show !== 'nofile' || x.costs.noFile));
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  for (const x of rows) x.hit = words.every((w) => x.find.includes(w));
  const hits = rows.filter((x) => x.hit);
  // A press opens one shipment on a page of its own; so does a search that leaves exactly one.
  const open = ships.find((x) => x.id === Number(req.query.open)) || (words.length && hits.length === 1 && req.query.open !== '0' ? hits[0] : null);
  const at = open ? ships.indexOf(open) : -1;
  // The same costs, read client by client. A press opens one client; so does a search that leaves exactly one.
  const byClient = !open && (req.query.by === 'client' || !!Number(req.query.client));
  const people = byClient ? costsByClient(ships) : [];
  for (const p of people) p.hit = words.every((w) => p.find.includes(w));
  const found = people.filter((p) => p.hit);
  const who = people.find((p) => p.id === Number(req.query.client)) || (words.length && found.length === 1 ? found[0] : null);
  if (byClient && Number(req.query.client) && !who) return res.redirect('/admin/spend?by=client');
  const kinds = [];
  for (const e of who ? who.ships.flatMap((x) => x.parts.map((p) => ({ kind: p.kind, amount: p.total }))) : (open ? [open] : byClient ? ships : hits).flatMap((x) => x.costs.items)) {
    const k = kinds.find((y) => y.kind === e.kind) || kinds[kinds.push({ kind: e.kind, n: 0, total: 0 }) - 1];
    k.n++; k.total += e.amount;
  }
  kinds.sort((a, b) => b.total - a.total);
  const all = sum(kinds, (k) => k.total);
  for (const k of kinds) k.pct = all ? Math.round((k.total / all) * 100) : 0;
  const total = sum(ships, (x) => x.costs.total), paid = sum(ships, (x) => x.costs.paid);
  res.render('admin/spend', { title: open ? 'Costs of ' + open.shipment_no : who ? 'Costs of ' + who.name : 'Costs', nav: 'spend', pay: open ? D.payStates().get(open.id) || '' : '', q, byClient, people, found: found.length, who, editing: who ? (who.ships.find((x) => x.ship.id === Number(req.query.edit) && x.watches.length) || { ship: { id: 0 } }).ship.id : 0, peopleCount: new Set(ships.flatMap((x) => x.owners.map((o) => o.id))).size, loc, show, places, rows, hits: hits.length, open, kinds, labels: costLabels(), rates: rates(),
    figs: open ? D.shipFigures(open.id) : who ? D.clientFigures(who.id) : null, waiting: open ? D.priceWaiting(open.id) : null,
    bill: open ? D.shipmentMoney(open.id, { expenses: true }) : null, bills: open ? Bills.forShipment(open.id) : [], usual: open ? D.usualFor(open.id) : [],
    newer: at > 0 ? ships[at - 1] : null, older: at >= 0 ? ships[at + 1] || null : null,
    clients: db.prepare("SELECT id, name, number FROM users WHERE role = 'client' ORDER BY name COLLATE NOCASE").all(),
    totals: { total, paid, left: total - paid, ships: ships.length, topay: ships.filter((x) => x.costs.unpaid).length, nofile: ships.filter((x) => x.costs.noFile).length } });
});

// ---------- invoices for the clients ----------
r.post('/bills', admin, (req, res) => {
  const b = Bills.make(Number(req.body.client_id), Number(req.body.shipment_id), req.user.name);
  res.flash(b ? `Invoice ${b.bill_no} is ready. ${b.to.name} can see it.` : 'There is no agreed price to make an invoice from yet.', b ? 'ok' : 'err');
  res.redirect(backTo(req, '/admin/costs'));
});
r.post('/bills/:id/cancel', admin, (req, res, next) => {
  const b = Bills.get(Number(req.params.id));
  if (!b) return next();
  db.prepare('UPDATE bills SET void = 1 WHERE id = ?').run(b.id);
  res.flash(`Invoice ${b.bill_no} is cancelled. The client does not see it any more.`);
  res.redirect(backTo(req, '/admin/costs'));
});

// Edit on a client's costs page: what their own watches on one shipment are worth, what the broker gets, and what they pay.
// Watches of anyone else in the box are never touched. All or nothing.
r.post('/spend/client/:uid/:id', admin, (req, res, next) => {
  const sh = getShipment(req), uid = Number(req.params.uid);
  const mine = sh ? D.watchesOf(sh.id).filter((w) => w.owner_id === uid) : [];
  if (!mine.length) return next();
  const back = `/admin/spend?client=${uid}`, fixed = F.priceFixed(sh), rows = [];
  let bad = false, repriced = false;
  for (const w of mine) {
    const has = (k) => req.body[k + w.id] !== undefined, n = (k) => num(req.body[k + w.id]);
    const value = has('value_') ? n('value_') : w.value, price = !fixed && has('price_') ? n('price_') : w.price;
    const [rate, amount] = brokerOf(req.body, w);
    if ([value, price, rate, amount].some(wrong)) bad = true;
    if ((price ?? null) !== (w.price ?? null)) repriced = true;
    rows.push([value ?? null, price ?? null, rate ?? null, amount ?? null, w.id]);
  }
  if (bad) { res.flash('Type amounts of 0 or more, and percentages from 0.01 to 1000. Nothing was changed.', 'err'); return res.redirect(`${back}&edit=${sh.id}#ship-${sh.id}`); }
  D.tx(() => {
    for (const row of rows) db.prepare('UPDATE watches SET value = ?, price = ?, commission_rate = ?, commission_fixed = ? WHERE id = ?').run(...row);
    if (!repriced) return;
    // Typed by hand from here on, as on the shipment itself.
    D.typePrices(sh.id, [uid]);
    D.syncShipmentCost(sh.id);
  });
  const c = D.shipmentCosts(sh.id).clients.find((x) => x.id === uid);
  res.flash(`Saved. ${mine[0].owner_name}\u2019s ${mine.length === 1 ? 'watch' : 'watches'} on ${sh.shipment_no} cost you ${F.money(c ? c.total : 0, res.locals.cur)}.`);
  res.redirect(`${back}#ship-${sh.id}`);
});

// ---------- add an invoice ----------
// Two presses on a phone: which shipment, then the picture or the PDF. It goes onto a cost that still misses its paper, or becomes a new cost.
// The files are sent to the same addresses the cost list uses.
r.get('/snap', admin, (req, res) => {
  const pics = shipPictures();
  const ships = withNames(D.listShipments()).map((x) => ({ ...x, costs: D.shipmentCosts(x.id), pics: pics.get(x.id) || [] }))
    .sort((a, b) => b.shipment_no.localeCompare(a.shipment_no, undefined, { numeric: true }));
  const ship = ships.find((x) => x.id === Number(req.query.s)) || null;
  res.render('admin/snap', { title: 'Add an invoice', nav: 'spend', ships, ship, labels: costLabels() });
});

// ---------- what we made: by month, by client, by route ----------
r.get('/money', admin, (req, res) => {
  const board = D.moneyBoard(), totals = D.clientTotals(), parts = D.partsByClient(), ours = Number(D.getSettings().own_client) || 0;
  const monthOf = (x) => F.toLocalInput(x.collected_at).slice(0, 7), today = new Date(), months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1), key = F.toLocalInput(d.toISOString()).slice(0, 7);
    const on = board.filter((x) => monthOf(x) === key), t = D.moneyTotals(on);
    months.push({ key, name: d.toLocaleString('en-GB', { month: 'long', year: 'numeric' }), short: d.toLocaleString('en-GB', { month: 'short' }).slice(0, 3), ships: t.ships, priced: t.priced, drafts: t.drafts,
      charged: t.price, spent: t.spent, made: t.made });
  }
  // The chart starts at the first month with a shipment in it, and never shows fewer than six.
  while (months.length > 6 && !months[0].ships) months.shift();
  const over = D.moneyTotals;
  const year = String(today.getFullYear());
  const clients = db.prepare("SELECT id, name, number FROM users WHERE role = 'client' ORDER BY name").all().filter((u) => parts.has(u.id)).map((u) => {
    const mine = [...parts.get(u.id)], charged = totals.price.get(u.id) || 0, spent = totals.spent.get(u.id) || 0;
    return { ...u, own: u.id === ours, charged, draft: totals.draft.get(u.id) || 0, spent, made: totals.made.get(u.id) || 0, watches: sum(mine, ([, p]) => p.watches), ships: mine.length,
      priced: mine.filter(([, p]) => p.cost !== null).length };
  }).sort((a, b) => !!b.charged - !!a.charged || (a.charged ? b.made - a.made : b.spent - a.spent));
  // What a watch costs to move, by where it goes. Each watch carries its own share of its shipment.
  const routes = new Map();
  for (const x of board) {
    const share = D.shipmentCosts(x.id).watchCost;
    for (const w of D.watchesOf(x.id)) {
      const from = s(x.origin) || 'No start yet', to = s(w.dest) || 'No place yet', k = (from + '>' + to).toLowerCase();
      const o = routes.get(k) || { from, to, watches: 0, total: 0, worth: 0, on: new Set() };
      o.watches++; o.total += share.get(w.id) || 0; o.worth += w.value ?? 0; o.on.add(x.id); routes.set(k, o);
    }
  }
  const ways = [...routes.values()].map((o) => ({ ...o, ships: o.on.size, each: o.total / o.watches, part: o.worth ? o.total / o.worth : null })).sort((a, b) => b.each - a.each);
  res.render('admin/money', { title: 'What you made', nav: 'made', months, clients, ways, all: over(board), biz: D.businessFigures(), year: { name: year, ...over(board.filter((x) => monthOf(x).startsWith(year))) },
    month: { name: monthName(), ...over(board.filter((x) => monthOf(x) === F.toLocalInput(today.toISOString()).slice(0, 7))) }, unpriced: board.filter((x) => x.cost === null).length });
});

// ---------- costs (admin) ----------
r.get('/costs', admin, (req, res) => {
  const board = D.moneyBoard();
  const month = monthStart();
  const inMonth = (x) => new Date(x.collected_at) >= month;
  const t = D.moneyTotals(board), monthly = D.moneyTotals(board.filter(inMonth));
  const totals = D.clientTotals(), parts = D.partsByClient();
  const clients = db.prepare("SELECT * FROM users WHERE role = 'client' ORDER BY name").all().map((u) => {
    const c = totals.price.get(u.id) || 0, sp = totals.spent.get(u.id) || 0, pd = totals.paid.get(u.id) || 0;
    return { ...u, charged: c, draft: totals.draft.get(u.id) || 0, spent: sp, profit: totals.made.get(u.id) || 0, paid: pd, credit: Math.max(0, Math.round((pd - c - (totals.draft.get(u.id) || 0)) * 100) / 100), balance: Math.round((c - pd) * 100) / 100, shipments: (parts.get(u.id) || new Map()).size, figs: D.clientFigures(u.id) };
  }).filter((u) => u.shipments || u.charged || u.paid);
  const payments = db.prepare(`SELECT p.*, u.name AS client_name, u.number AS client_no, s.shipment_no
    FROM payments p JOIN users u ON u.id = p.client_id LEFT JOIN shipments s ON s.id = p.shipment_id
    ORDER BY p.received_at DESC, p.id DESC LIMIT 12`).all();
  const pick = Number(req.query.s) || null;
  const all = D.listShipments();
  res.render('admin/costs', {
    title: 'Money', nav: 'costs', month: monthName(), pick,
    board: withNames(board.filter((x) => x.cost !== null || x.spent > 0).slice(0, 14)), all: D.businessFigures(), boardCount: board.filter((x) => x.cost !== null || x.spent > 0).length,
    clients, payments,
    waiting: withNames(board.filter((x) => x.cost === null)),
    pendingQuotes: withNames(board.filter((x) => x.quote_status === F.QUOTE_SENT)),
    labels: costLabels(), paid: D.paidByMonth(12), thisMonth: D.paidIn(new Date().toISOString().slice(0, 7)),
    kpi: {
      ...t, monthBilled: monthly.price, monthDraft: monthly.draft,
      paid: sum(clients, (x) => x.paid), owed: sum(clients, (x) => Math.max(0, x.balance))
    },
    clientList: db.prepare("SELECT id, name, number FROM users WHERE role = 'client' ORDER BY name").all(),
    options: all.filter((x) => !F.isClosed(x.status) || x.cost === null || x.id === pick)
      .sort((a, b) => (a.cost === null ? 0 : 1) - (b.cost === null ? 0 : 1))
  });
});

// Who carries it and the tracking number. Nothing here touches a price, so it works at any step, also after the client approved.
r.post('/shipments/:id/booking', editor, (req, res, next) => {
  const sh = getShipment(req);
  if (!sh) return next();
  const courier = s(req.body.courier).slice(0, 80), awb = s(req.body.awb).slice(0, 80);
  const paid = req.user.role === 'admin' && ['', ...F.PAID_FROM].includes(req.body.paid_from) ? req.body.paid_from : sh.paid_from;
  db.prepare('UPDATE shipments SET courier = ?, awb = ?, paid_from = ? WHERE id = ?').run(courier, awb, paid, sh.id);
  res.flash(courier || awb ? `Saved: ${[courier, awb].filter(Boolean).join(', ')}. Only your team sees it.` : 'Saved. No courier is chosen yet.');
  res.redirect(`/admin/shipments/${sh.id}`);
});
r.post('/cost', admin, (req, res) => {
  const sh = db.prepare('SELECT * FROM shipments WHERE id = ?').get(Number(req.body.shipment_id));
  const cost = num(req.body.cost);
  const back = s(req.body.back) === 'shipment' && sh ? `/admin/shipments/${sh.id}#money` : '/admin/costs';
  if (!sh || cost === null || wrong(cost)) {
    res.flash('Choose a shipment and enter a valid cost.', 'err');
    return res.redirect(back);
  }
  if (F.priceFixed(sh)) {
    res.flash(F.FIXED(sh), 'err');
    return res.redirect(back);
  }
  // The quick rows send only the amount, so courier and AWB stay as they were unless given.
  const keep = (field) => (req.body[field] === undefined ? sh[field] : s(req.body[field]));
  const paid = F.PAID_FROM.includes(req.body.paid_from) ? req.body.paid_from : sh.paid_from;
  // One flat amount is the price for the whole box, with no price on any single watch.
  D.tx(() => {
    db.prepare('UPDATE watches SET price = NULL WHERE shipment_id = ?').run(sh.id);
    D.typePrices(sh.id);
    db.prepare("UPDATE shipments SET markup = NULL, price_extra = ?, price_extra_label = 'Shipping', courier = ?, awb = ?, paid_from = ? WHERE id = ?")
      .run(cost, keep('courier'), keep('awb'), paid, sh.id);
    D.syncShipmentCost(sh.id);
  });
  const total = D.shipmentMoney(sh.id).charged;
  res.flash(`Price saved: ${sh.shipment_no}, ${F.money(total, res.locals.cur)} for the client.`);
  res.redirect(back);
});

// ---------- what the broker gets, on every shipment ----------
r.get('/commission', admin, (req, res) => {
  const by = new Map();
  const rows = D.listShipments().sort((a, b) => b.id - a.id).map((x) => {
    const c = D.shipmentCosts(x.id), items = c.items.filter((i) => i.kind === 'Commission'), rate = c.calc.total_commission ? (items.find((i) => i.item === 'commission') || { amount: 0 }).amount / c.calc.total_commission : 0;
    return { id: x.id, shipment_no: x.shipment_no, items, typed: items.filter((i) => i.item !== 'commission'), each: rate > 0, total: sum(items, (i) => i.amount), paidSum: sum(items.filter((i) => i.paid), (i) => i.amount), paid: items.every((i) => i.paid),
      clients: c.clients.map((k) => ({ ...k, watches: k.watches.map((w) => ({ ...w, gets: Math.round((w.commission_usd || 0) * rate * 100) / 100 })) })) };
  }).filter((x) => x.total > 0);
  for (const x of rows) for (const c of x.clients) if (c.broker) { const o = by.get(c.id) || { id: c.id, name: c.name, total: 0 }; o.total += c.broker; by.set(c.id, o); }
  res.render('admin/commission', { title: 'Broker commission', nav: 'spend', moneytab: 'broker', rows, total: sum(rows, (x) => x.total), paid: sum(rows, (x) => x.paidSum), byClient: [...by.values()].sort((a, b) => b.total - a.total) });
});

// ---------- payments received from a client ----------
r.post('/clients/:id/payment', admin, (req, res, next) => {
  const u = D.getUser(Number(req.params.id));
  if (!u || u.role !== 'client') return next();
  const back = `/admin/clients/${u.id}?tab=money`;
  const amount = num(req.body.amount);
  if (amount === null || Number.isNaN(amount) || amount === 0) {
    res.flash('Enter the amount received.', 'err');
    return res.redirect(backTo(req, back));
  }
  const method = F.PAY_METHODS.includes(req.body.method) ? req.body.method : 'Other';
  const when = s(req.body.received_at) ? new Date(s(req.body.received_at)) : new Date();
  const ship = Number(req.body.shipment_id) || null;
  // A payment can be set against any shipment the client has a watch on.
  const shipRow = ship ? db.prepare('SELECT id, client_id, cost, price_extra FROM shipments WHERE id = ?').get(ship) : null;
  const against = shipRow && D.partOf(shipRow, u.id) ? ship : null;
  db.prepare(`INSERT INTO payments(client_id, shipment_id, amount, method, reference, note, received_at, by_name, created_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(u.id, against, amount, method, s(req.body.reference).slice(0, 80), s(req.body.note).slice(0, 300),
    Number.isNaN(when.getTime()) ? D.now() : when.toISOString(), req.user.name, D.now());
  D.holdPaid(u.id);
  const left = D.clientMoney(u.id), drafts = D.clientFigures(u.id).list.filter((x) => x.draft && x.paid > 0 && (!against || x.sid === against));
  const warn = drafts.length ? ` Careful: the price of ${F.listOf(drafts.map((x) => x.shipment_no))} is still a draft, so ${u.name} cannot see it yet. It stands still from now on, also when a cost is added.` : '';
  res.flash(`${F.money(amount, res.locals.cur)} from ${u.name} recorded, paid by ${method.toLowerCase()}. `
    + (left.left > 0 ? `${F.money(left.left, res.locals.cur)} is left to pay.` : left.unpriced && !left.priced ? 'They have no price yet.' : 'Nothing is left to pay.') + (left.credit > 0 ? ` ${F.money(left.credit, res.locals.cur)} is client credit.` : '') + warn);
  res.redirect(backTo(req, back));
});

// The last cents of a bill let go. Not a discount: it has its own line, and it can be asked for again.
r.post('/clients/:id/writeoff', admin, (req, res, next) => {
  const u = D.getUser(Number(req.params.id)), sh = db.prepare('SELECT * FROM shipments WHERE id = ?').get(Number(req.body.shipment_id) || 0), cur = res.locals.cur;
  if (!u || u.role !== 'client') return next();
  const back = `/admin/clients/${u.id}#money`, part = sh && D.partOf(sh, u.id), undo = s(req.body.undo) === '1';
  if (!part || part.cost === null) { res.flash('Choose a shipment with a price.', 'err'); return res.redirect(back); }
  const left = Math.max(0, Math.round((part.cost - (D.paidByShipment(u.id).get(sh.id) || 0)) * 100) / 100), amount = undo ? 0 : Math.round((part.writeoff + left) * 100) / 100;
  if (!undo && !left) { res.flash(`Nothing is left to pay on ${sh.shipment_no}.`, 'err'); return res.redirect(back); }
  D.setWriteOff(u.id, sh.id, amount, req.user.name);
  res.flash(undo ? `${u.name} owes the ${F.money(part.writeoff, cur)} on ${sh.shipment_no} again.` : `${F.money(left, cur)} on ${sh.shipment_no} is written off. It is not counted as a discount.`);
  res.redirect(back);
});

// A discount for one client on one shipment: an amount or a percentage of their price. 0 takes it back, and the discount from their terms counts again.
r.post('/clients/:id/discount', admin, (req, res, next) => {
  const u = D.getUser(Number(req.params.id)), sh = db.prepare('SELECT * FROM shipments WHERE id = ?').get(Number(req.body.shipment_id) || 0);
  if (!u || u.role !== 'client') return next();
  const back = `/admin/clients/${u.id}`, fail = (text) => { res.flash(text, 'err'); res.redirect(back + '#discount'); };
  const part = sh && D.partOf(sh, u.id), v = num(req.body.value), cur = res.locals.cur;
  if (!part) return fail('Choose the shipment the discount is for.');
  if (part.cost === null) return fail(`${sh.shipment_no} has no price yet. Set the price first.`);
  const none = s(req.body.none) === '1', share = req.body.unit === 'percent' && v !== 0;
  if (v === null || wrong(v)) return fail('Type how much you take off.');
  if (share && !(v >= 0.01 && v <= 100)) return fail('A discount goes from 0.01% to 100%.');
  // On one of their watches instead of on the whole shipment.
  const single = Number(req.body.watch_id) ? part.mine.find((w) => w.id === Number(req.body.watch_id)) : null;
  if (Number(req.body.watch_id) && !single) return fail('That watch is not theirs on this shipment.');
  if (single && (single.price === null || single.price === undefined)) return fail('That watch has no price of its own. Give the discount on the whole shipment.');
  const amount = Math.round((share ? ((single ? single.price : part.gross) * v) / 100 : v) * 100) / 100, top = single ? single.price : part.gross;
  if (amount > top + 0.004) return fail(`The price is ${F.money(top, cur)}. A discount cannot be more than that.`);
  // More than the discount in their terms needs a reason.
  const own = D.termsOf(u), most = own.off ? F.termAmount(own.off, own.off_kind, part.gross) : null, note = s(req.body.note).slice(0, 120);
  if (most !== null && amount > most + 0.004 && !s(req.body.note)) return fail(`Their discount is ${F.sayRate(own.off, own.off_kind, cur, ['', ''])}, ${F.money(most, cur)} here. To give more, type why.`);
  // Below what it cost us only with a reason, as on Work finalized. What it comes to is tried first and taken back when it needs one.
  const put = () => (single ? D.setWatchDiscount(single.id, share ? v : amount, share ? 'pct' : 'fix', note, req.user.name) : D.setDiscount(u.id, sh.id, amount, note, req.user.name, share ? v : null, none));
  if (s(req.body.all) === '1') for (const w of part.mine) D.setWatchDiscount(w.id, 0, 'fix', '', req.user.name);
  let low = 0;
  try { D.tx(() => { put(); const m = D.shipmentMoney(sh.id, { expenses: true }); if (amount > 0 && note.length < 3 && m.profit < 0) { low = -m.profit; throw new Error('low'); } }); } catch (e) { if (!low) throw e; }
  if (low) return fail(`With this discount the shipment pays ${F.money(low, cur)} less than it cost you. To give it, type why.`);
  const now = D.partOf(getShipment({ params: { id: sh.id } }), u.id), cash = D.clientMoney(u.id), old = Bills.forShipment(sh.id).some((o) => o.client.id === u.id && o.old);
  const kept = D.discountOn(u.id, sh.id);
  const usual = now.given === 'terms';
  res.flash((amount > 0 ? `${F.money(amount, cur)} off ${single ? single.watch_no : sh.shipment_no}. ` + (Math.abs(kept - amount) > 0.004 ? `Discounts do not add up. The larger one counts: ${F.money(kept, cur)}${usual ? ' from their terms' : ''}. ` : '')
    : kept ? `Taken back. ${usual ? 'The discount from their terms counts again' : 'Another discount still counts'}: ${F.money(kept, cur)}. ` : `No discount on ${sh.shipment_no} any more. `) + `${u.name} pays ${F.money(now.cost, cur)} for it. `
    + (cash.left > 0 ? `${F.money(cash.left, cur)} is left to pay.` : 'Nothing is left to pay.') + (cash.credit > 0 ? ` ${F.money(cash.credit, cur)} is client credit.` : '') + (old ? ' Their invoice still has the old price: make a new one under Payments.' : ''));
  res.redirect(back + '#money');
});

r.post('/payments/:id/delete', admin, (req, res, next) => {
  const pay = db.prepare('SELECT * FROM payments WHERE id = ?').get(Number(req.params.id));
  if (!pay) return next();
  db.prepare('DELETE FROM payments WHERE id = ?').run(pay.id);
  D.holdPaid(pay.client_id);
  res.flash('Payment removed.');
  res.redirect(backTo(req, '/admin/costs'));
});

// ---------- the quotation a client is shown before anything is inspected ----------
r.get('/quotation', admin, (req, res) => {
  const set = D.getSettings();
  const rates = F.quoteRates(set);
  // A few shapes of shipment, priced by the rates as they stand, so the effect is visible.
  const examples = [[1, 5000], [1, 25000], [2, 60000], [3, 120000], [5, 400000]]
    .map(([n, value]) => ({ n, value, total: F.quoteFor(set, n, value) }));
  const waiting = D.requestsFor({ status: 'open' }).map((q) => ({ ...q, quote: F.quoteFor(set, q.watch_items.length, q.declared || 0) }));
  res.render('admin/quotation', {
    title: 'Quotation', nav: 'quotation', rates, on: F.quotesOn(set), examples, waiting,
    note: set.quote_note
  });
});

r.post('/quotation', admin, (req, res) => {
  const fields = { quote_base: 'base fee', quote_per_watch: 'fee per watch', quote_pct: 'percentage', quote_min: 'minimum' };
  for (const key of Object.keys(fields)) {
    const v = num(req.body[key]);
    // 0 or empty switches a part off; a percentage goes from 0.01 to 1000.
    if (wrong(v) || (key === 'quote_pct' && v && Number.isNaN(readPct(v)))) {
      res.flash(key === 'quote_pct' ? 'The percentage goes from 0.01 to 1000. Leave it empty for none.' : `The ${fields[key]} has to be 0 or more.`, 'err');
      return res.redirect('/admin/quotation');
    }
  }
  const before = D.getSettings();
  const say = (x) => { const q = F.quoteRates(x), m = (n) => F.money(n, res.locals.cur); return `${m(q.base)} + ${m(q.per)} a watch + ${q.pct}% of the value, at least ${m(q.min)}`; };
  for (const key of Object.keys(fields)) D.setSetting(key, num(req.body[key]) ?? 0);
  D.logRate(null, 'Price list', say(before), say(D.getSettings()), req.user.name);
  D.setSetting('quote_note', s(req.body.quote_note).slice(0, 400));
  const set = D.getSettings();
  res.flash(F.quotesOn(set)
    ? `Quotation rates saved. A shipment of 2 watches worth ${F.money(60000, res.locals.cur)} now quotes ${F.money(F.quoteFor(set, 2, 60000), res.locals.cur)}.`
    : 'Quotation rates cleared. Clients will not be shown an estimate.');
  res.redirect('/admin/quotation');
});

// ---------- reports ----------
r.get('/reports', editor, (req, res) => {
  const everything = D.listShipments();
  const months = [...new Set(everything.map((x) => F.toLocalInput(x.collected_at).slice(0, 7)))].sort().reverse();
  const period = months.includes(req.query.m) ? req.query.m : 'all';
  const rows = period === 'all' ? everything : everything.filter((x) => F.toLocalInput(x.collected_at).slice(0, 7) === period);
  const ids = new Set(rows.map((x) => x.id));
  const events = db.prepare('SELECT shipment_id, status, created_at FROM events ORDER BY shipment_id, created_at, id').all().filter((e) => ids.has(e.shipment_id));

  const STAGES = [
    ['Accepted to received', [F.ACCEPTED]],
    ['Receiving and inspection', [F.RECEIVED, F.OLD_RECEIVED, 'Collected', F.INSPECTING, F.DECLINED]],
    ['Waiting for the client to confirm', [F.AWAIT_CONF]],
    ['Packing the shipment', [F.CONFIRMED, F.PACKING, 'Packed']],
    ['On the way to the address', [F.IN_ROUTE, 'Handed to courier', 'In transit', 'Customs hold', 'Out for delivery']]
  ];
  const total = {}, count = {};
  const held = new Set();
  events.forEach((e, i) => {
    if (e.status === 'Customs hold') held.add(e.shipment_id);
    const nx = events[i + 1];
    if (!nx || nx.shipment_id !== e.shipment_id) return;
    const stage = STAGES.find(([, st]) => st.includes(e.status));
    if (!stage) return;
    total[stage[0]] = (total[stage[0]] || 0) + (ms(nx.created_at) - ms(e.created_at));
    count[stage[0]] = (count[stage[0]] || 0) + 1;
  });
  const stages = STAGES.map(([name]) => ({ name, avg: count[name] ? total[name] / count[name] : 0 }));
  const stageMax = Math.max(...stages.map((x) => x.avg), 1);

  const delivered = rows.filter((x) => x.status === 'Delivered' && x.delivered_at).map((x) => ({ ...x, took: ms(x.delivered_at) - ms(x.collected_at) }));
  // Shipments loaded from the sheet carry one date for both ends. That is a missing time, not a delivery in 0 minutes.
  const timed = delivered.filter((x) => x.took >= 3600 * 1000);
  // The delivered ones the average leaves out, and why.
  const untimed = rows.filter((x) => x.status === 'Delivered' && !timed.some((y) => y.id === x.id)).map((x) => ({ id: x.id, shipment_no: x.shipment_no, why: x.delivered_at ? 'the same date for both' : 'no delivery date' }));
  const fastest = timed.slice().sort((a, b) => a.took - b.took)[0];
  const open = everything.filter((x) => !F.isClosed(x.status)).map((x) => {
    const last = db.prepare('SELECT status, location, created_at FROM events WHERE shipment_id = ? ORDER BY created_at DESC, id DESC LIMIT 1').get(x.id);
    return { ...x, stuck: Date.now() - ms(last.created_at), open: Date.now() - ms(x.collected_at), where: last.location };
  });
  const byCourier = {};
  for (const x of rows) {
    const c = byCourier[x.courier || 'Not booked'] ||= { n: 0, took: [], holds: 0, costs: [] };
    c.n++;
    if (held.has(x.id)) c.holds++;
    if (x.cost !== null) c.costs.push(x.cost);
    const d = timed.find((y) => y.id === x.id);
    if (d) c.took.push(d.took);
  }
  const avgOf = (a) => (a.length ? sum(a, (x) => x) / a.length : null);
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = dayStart(); d.setDate(d.getDate() - i);
    const e = new Date(d); e.setDate(e.getDate() + 1);
    week.push({ label: d.toLocaleDateString('en-GB', { weekday: 'short' }), n: everything.filter((x) => new Date(x.collected_at) >= d && new Date(x.collected_at) < e).length, today: i === 0 });
  }
  res.render('admin/reports', {
    title: 'Reports', nav: 'reports', biz: D.businessFigures(), offs: rows.flatMap((x) => D.shipFigures(x.id).clients.filter((c) => c.discount).map((c) => ({ id: x.id, no: x.shipment_no, name: c.name, amount: c.discount }))), months, period, stages, stageMax, week, weekMax: Math.max(...week.map((x) => x.n), 1),
    kpi: {
      avg: timed.length ? F.dur(avgOf(timed.map((x) => x.took))) : '—', deliveredCount: timed.length, untimed, fastest,
      longest: open.slice().sort((a, b) => b.open - a.open)[0], total: rows.length,
      money: D.moneyTotals(D.moneyBoard().filter((x) => ids.has(x.id))), holds: rows.filter((x) => held.has(x.id)).length
    },
    couriers: Object.entries(byCourier).map(([name, c]) => ({ name, n: c.n, avg: avgOf(c.took), holds: c.holds, cost: avgOf(c.costs), priced: c.costs.length })).sort((a, b) => b.n - a.n),
    slowest: open.sort((a, b) => b.stuck - a.stuck).slice(0, 3)
  });
});

// ---------- shipment requests sent in by clients ----------
r.get('/requests', editor, (req, res) => {
  const all = D.requestsFor();
  const tabs = {
    open: all.filter((x) => x.status === 'open'),
    done: all.filter((x) => x.status === 'done'),
    all
  };
  const tab = tabs[req.query.tab] ? req.query.tab : 'open';
  const waiting = tabs.open;
  res.render('admin/requests', {
    title: 'Requests', nav: 'requests', tab, tabs, rows: tabs[tab],
    kpi: {
      open: waiting.length,
      watches: waiting.reduce((a, x) => a + x.watch_items.length, 0),
      declared: waiting.reduce((a, x) => a + (x.declared || 0), 0),
      collections: waiting.filter((x) => x.kind !== 'dropoff').length,
      next: waiting.filter((x) => x.kind !== 'dropoff').sort((a, b) => a.preferred_at.localeCompare(b.preferred_at))[0]
    }
  });
});

r.post('/requests/:id/dismiss', editor, (req, res) => {
  db.prepare("UPDATE requests SET status = 'dismissed' WHERE id = ? AND status = 'open'").run(Number(req.params.id));
  res.flash('Request closed.');
  res.redirect(s(req.body.back) === 'requests' ? '/admin/requests' : '/admin');
});

// ---------- users, sessions, numbering (admin only) ----------
function usersView(req, res, extra = {}, status = 200) {
  const role = ['admin', 'staff', 'courier', 'client'].includes(req.query.role) ? req.query.role : 'all';
  const q = s(req.query.q);
  const everyone = db.prepare(`SELECT u.*, (SELECT COUNT(*) FROM sessions x WHERE x.user_id = u.id AND x.expires_at > ?) AS session_count
    FROM users u ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'staff' THEN 1 WHEN 'courier' THEN 2 ELSE 3 END, u.id`).all(D.now());
  const counts = { all: everyone.length, admin: 0, staff: 0, courier: 0, client: 0 };
  for (const u of everyone) counts[u.role]++;
  const ql = q.toLowerCase();
  const rows = everyone.filter((u) => (role === 'all' || u.role === role) && (!q || [u.name, F.noLogin(u) ? '' : u.email, u.number].some((x) => x.toLowerCase().includes(ql))));
  const sessions = A.activeSessions();
  res.status(status).render('admin/users', {
    title: 'Team and settings', nav: 'users', role, q, rows, counts, sessions, currentSession: req.sessionId,
    online: new Set(sessions.filter((x) => A.isOnline(x.last_seen)).map((x) => x.user_id)).size,
    mail: { set: Mail.isSet(), on: Mail.isOn(), from: process.env.MAIL_FROM || '', last: db.prepare('SELECT m.*, u.name FROM mails m LEFT JOIN users u ON u.id = m.user_id ORDER BY m.id DESC LIMIT 8').all() },
    copies: Backup.list(), rateLog: D.rateLog(), draftCount: D.draftShips().length, taken: (() => { try { return JSON.parse(D.getSettings().backup_taken); } catch { return null; } })(),
    numbering: D.numbering(), error: null, v: { role: s(req.query.add) }, ...extra
  });
}
r.get('/users', admin, (req, res) => usersView(req, res));

r.post('/users', admin, (req, res) => {
  const v = { name: s(req.body.name), email: s(req.body.email), role: s(req.body.role), phone: s(req.body.phone), city: s(req.body.city), address: s(req.body.address) };
  let error = null;
  if (!v.name || !/^\S+@\S+\.\S+$/.test(v.email)) error = 'Enter a name and a valid email.';
  else if (!F.ROLE_LABEL[v.role]) error = 'Choose a role.';
  else if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(v.email)) error = 'An account with this email already exists.';
  if (error) return usersView(req, res, { error, v }, 400);
  const temp = P.tempPassword();
  const user = D.createUser({ ...v, password: temp, mustChange: true });
  userView(res, user.id, { temp });
});

function userView(res, id, extra = {}, status = 200) {
  const u = D.getUser(id);
  const topups = u.role === 'client' ? db.prepare('SELECT * FROM topups WHERE client_id = ? ORDER BY id DESC').all(u.id) : [];
  res.status(status).render('admin/user_edit', {
    title: u.name, nav: u.role === 'client' ? 'clients' : 'users', u, topups, terms: u.role === 'client' ? D.termsOf(u) : null, wallet: u.role === 'client' ? D.wallet(u.id) : null,
    shipments: u.role === 'client' ? D.realNumbers(D.clientShipments(u).slice(0, 8)) : [],
    sessions: A.activeSessions().filter((x) => x.user_id === u.id), temp: null, error: null, ...extra
  });
}
const adminCount = () => db.prepare("SELECT COUNT(*) n FROM users WHERE role = 'admin' AND status = 'active'").get().n;

r.get('/users/:id', admin, (req, res, next) => {
  if (!D.getUser(Number(req.params.id))) return next();
  userView(res, Number(req.params.id));
});
r.post('/users/:id', admin, (req, res, next) => {
  const u = D.getUser(Number(req.params.id));
  if (!u) return next();
  const v = { name: s(req.body.name), email: s(req.body.email), phone: s(req.body.phone), city: s(req.body.city), address: s(req.body.address) };
  // A client kept by name only has no email to check: without one they stay as they are, and typing one gives them a sign-in.
  const bare = F.noLogin(u);
  if (bare && !v.email) {
    if (!v.name) return userView(res, u.id, { error: 'Enter a name.' }, 400);
    db.prepare('UPDATE users SET name=?, phone=?, city=?, address=? WHERE id=?').run(v.name, v.phone, v.city, v.address, u.id);
    res.flash('Client saved.');
    return res.redirect(`/admin/users/${u.id}`);
  }
  const status = !bare && req.body.status === 'suspended' ? 'suspended' : 'active';
  let error = null;
  if (!v.name || !/^\S+@\S+\.\S+$/.test(v.email)) error = 'Enter a name and a valid email.';
  else if (db.prepare('SELECT 1 FROM users WHERE email = ? AND id <> ?').get(v.email, u.id)) error = 'Another account already uses this email.';
  else if (status === 'suspended' && u.id === req.user.id) error = 'You cannot suspend your own account.';
  else if (status === 'suspended' && u.role === 'admin' && u.status === 'active' && adminCount() <= 1) error = 'At least one active admin is required.';
  if (error) return userView(res, u.id, { error }, 400);
  if (bare) {
    // Their first sign-in: a temporary password, shown once, that they must change.
    const temp = P.tempPassword();
    db.prepare('UPDATE users SET name=?, email=?, phone=?, city=?, address=?, status=?, pw_hash=?, must_change=1 WHERE id=?')
      .run(v.name, v.email, v.phone, v.city, v.address, 'active', P.hashPw(temp), u.id);
    return userView(res, u.id, { temp });
  }
  db.prepare('UPDATE users SET name=?, email=?, phone=?, city=?, address=?, status=? WHERE id=?').run(v.name, v.email, v.phone, v.city, v.address, status, u.id);
  if (status === 'suspended') db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  res.flash('User saved.');
  res.redirect(`/admin/users/${u.id}`);
});
r.post('/users/:id/reset', admin, (req, res, next) => {
  const u = D.getUser(Number(req.params.id));
  if (!u) return next();
  if (F.noLogin(u)) { res.flash('This client has no sign-in yet. Add their email first.', 'err'); return res.redirect(`/admin/users/${u.id}`); }
  const temp = P.tempPassword();
  db.prepare('UPDATE users SET pw_hash = ?, must_change = 1 WHERE id = ?').run(P.hashPw(temp), u.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').run(u.id, req.sessionId);
  userView(res, u.id, { temp });
});
r.post('/users/:id/topup', admin, (req, res, next) => {
  const u = D.getUser(Number(req.params.id));
  if (!u || u.role !== 'client') return next();
  const amount = Number(s(req.body.amount).replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount === 0) {
    res.flash('Enter a top-up amount (use a negative amount to correct a mistake).', 'err');
  } else {
    db.prepare('INSERT INTO topups(client_id, amount, note, by_name, created_at) VALUES(?,?,?,?,?)').run(u.id, amount, s(req.body.note), req.user.name, D.now());
    D.holdPaid(u.id);
    res.flash(`Wallet updated: ${F.money(amount, res.locals.cur)}.`);
  }
  res.redirect(`/admin/users/${u.id}#wallet`);
});

r.post('/sessions/:id/end', admin, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(req.params.id);
  if (req.params.id === req.sessionId) return res.redirect('/login');
  res.flash('Session ended. That device is signed out.');
  res.redirect(s(req.body.back).startsWith('/admin/users/') ? s(req.body.back) : '/admin/users');
});

// ---------- a copy of everything, and emails (admin only) ----------
// "export" is in the address on purpose: pages never load such a link ahead of time.
r.get('/backup/export.zip', admin, (req, res, next) => { Backup.download(res, req.user.name).catch(next); });

r.post('/mail', admin, (req, res) => {
  const on = req.body.on === '1';
  if (on && !Mail.isSet()) { res.flash('Emails are not set up yet.', 'err'); return res.redirect('/admin/users#emails'); }
  if (on) { Mail.forget(); D.setSetting('site_url', res.locals.site); }
  D.setSetting('mail_on', on ? '1' : '0');
  res.flash(on ? 'Emails are on. Clients hear about the next step of their watches.' : 'Emails are off. Nothing is sent.');
  res.redirect('/admin/users#emails');
});
r.post('/mail/test', admin, async (req, res) => {
  if (!Mail.isSet() || !Mail.canMail(req.user)) res.flash('That needs a working email address on your own account.', 'err');
  else if (await Mail.send(req.user, 'test', 'A test from your board', 'Hello ' + req.user.name + ',\n\nEmails from your board work.')) res.flash('Sent to ' + req.user.email + '. Look in your inbox, and in spam.');
  else res.flash('It could not be sent. The reason is in the list below.', 'err');
  res.redirect('/admin/users#emails');
});

r.post('/settings', admin, (req, res) => {
  const prefix = (v, fallback) => s(v).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 6) || fallback;
  D.setSetting('prefix_client', prefix(req.body.prefix_client, 'CL-'));
  D.setSetting('prefix_watch', prefix(req.body.prefix_watch, 'WT-'));
  D.setSetting('prefix_shipment', prefix(req.body.prefix_shipment, 'SH-'));
  if (F.CURRENCIES.includes(req.body.currency)) D.setSetting('currency', req.body.currency);
  if (s(req.body.company_name)) D.setSetting('company_name', s(req.body.company_name).slice(0, 60));
  D.setSetting('sender_address', s(req.body.sender_address).slice(0, 400));
  if (req.body.bill_note !== undefined) D.setSetting('bill_note', s(req.body.bill_note).slice(0, 600));
  if (req.body.receiving_address !== undefined) D.setSetting('receiving_address', s(req.body.receiving_address).slice(0, 400));
  const fxEur = num(req.body.fx_eur_to_usd), cur = D.getSettings().currency, was = D.getSettings(), drafts = req.body.rates_now === '1', bad = [];
  D.tx(() => {
    if (fxEur !== null && fxEur > 0 && fxEur !== Number(was.fx_eur_to_usd)) { const move = D.pinRates(); D.setSetting('fx_eur_to_usd', String(fxEur)); if (drafts) move(); D.logRate(null, '1 EUR', was.fx_eur_to_usd, String(fxEur), req.user.name); }
    if (req.body.markup_default !== undefined) {
      const kind = req.body.markup_kind_default === 'fix' ? 'fix' : 'pct', v = (kind === 'fix' ? num : readPct)(req.body.markup_default), say = (x) => (x.markup_default === '' ? 'Not set' : 'Our cost + ' + F.sayRate(Number(x.markup_default), x.markup_kind_default, cur));
      if (wrong(v)) bad.push('what clients pay on top');
      else {
        D.setSetting('markup_default', v === null ? '' : String(v)); D.setSetting('markup_kind_default', kind);
        D.logRate(null, 'Clients pay on top', say(was), say(D.getSettings()), req.user.name);
        if (drafts && v !== null) for (const x of D.draftShips()) if (x.markup !== null) { db.prepare('UPDATE shipments SET markup = ?, markup_kind = ? WHERE id = ?').run(v, kind, x.id); D.reprice(x.id); }
      }
    }
    if (req.body.big_limit_default !== undefined) {
      const v = num(req.body.big_limit_default), say = (x) => (x === '' ? 'Not set' : F.money(Number(x), cur));
      if (wrong(v)) bad.push('the value a big shipment starts from'); else { D.setSetting('big_limit_default', v === null ? '' : String(v)); D.logRate(null, 'A big shipment starts from', say(was.big_limit_default), say(D.getSettings().big_limit_default), req.user.name); }
    }
    const bk = brokerForm(req.body);
    if (bk === null) bad.push('what the broker gets');
    if (bk) {
      const text = (x) => F.brokerText(F.brokerUsual(x), cur), put = (k, v) => D.setSetting(k, v === null ? '' : String(v)), rate = bk.big === null ? bk.rate : Number(was.commission_rate_default);
      // The new rates are for shipments made from now on: the ones that followed the old percentage keep it. A shipment with
      // a commission typed as a cost of its own has no automatic one, and stays that way.
      const auto = "NOT EXISTS (SELECT 1 FROM expenses e WHERE e.shipment_id = shipments.id AND e.kind = 'Commission' AND e.category <> 'ignored')";
      if (rate !== Number(was.commission_rate_default)) db.prepare(`UPDATE shipments SET commission_rate = ? WHERE commission_rate IS NULL AND ${auto}`).run(Number(was.commission_rate_default));
      put('commission_rate_default', rate); put('commission_small_default', bk.small); put('commission_small_rate_default', bk.small_rate); put('commission_big_default', bk.big); put('broker_line', bk.line);
      D.logRate(null, 'Broker', text(was), text(D.getSettings()), req.user.name);
      // A shipment set to no broker stays without one.
      if (drafts) for (const x of D.draftShips()) if (!(x.commission_rate === 0 && !x.commission_big) && db.prepare(`SELECT 1 FROM shipments WHERE id = ? AND ${auto}`).get(x.id)) { D.setBroker(x.id, { ...bk, rate }); D.reprice(x.id); }
    }
  });
  if (bad.length) { res.flash(`Not saved: ${bad.join(', ')}. An amount has to be 0 or more, a percentage from 0.01 to 1000. The rest is saved.`, 'err'); return res.redirect('/admin/users#settings'); }
  res.flash('Settings saved. New prefixes apply to numbers issued from now on.');
  res.redirect('/admin/users#settings');
});

module.exports = r;
