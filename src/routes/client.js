// Client portal: a client only ever sees their own shipments.
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const D = require('../db');
const { db } = D;
const A = require('../auth');
const F = require('../format');
const Bills = require('../bills');
const History = require('../history');
const B = require('../board');

const r = express.Router();
r.use(A.requireRole('client'));
// Two figures beside the name in the top bar: what is open, and what is waiting on the client.
r.use((req, res, next) => {
  // The board speaks to the client here: "Waiting for you", not "Waiting for the client".
  res.locals.say = F.sayYou;
  res.locals.STEPS = F.STEPS.map((x) => (x === 'Client approves' ? 'You approve' : x));
  // Every client page starts from the same rows: the client's shipments as they may see them (D.clientShipments).
  const ships = req.ships = D.clientShipments(req.user).map(D.asShown);
  const active = ships.filter((x) => !F.isClosed(x.status)).length;
  // Only a shipment that is all theirs waits for their answer. One shared with other clients is confirmed with them directly.
  const confirm = ships.filter((x) => x.part.whole && x.status === F.AWAIT_CONF).length;
  // The Costs tab carries a number while a shipment is waiting for the client to approve what it costs.
  const toApprove = ships.filter((x) => x.part.whole && x.quote_status === F.QUOTE_SENT).length;
  res.locals.toApproveCount = toApprove;
  const waiting = confirm + toApprove;
  res.locals.bar = [
    { label: 'Active', value: active + ' shipment' + (active === 1 ? '' : 's'), href: '/client/shipments' },
    { label: 'Needs you', note: waiting ? String(waiting) : '', tone: 'bad',
      value: confirm ? 'To confirm' : toApprove ? 'Costs to approve' : 'Nothing',
      href: toApprove && !confirm ? '/client/account' : '/client/shipments' }
  ];
  next();
});
const s = (v) => (typeof v === 'string' ? v.trim() : '');
const money = (v) => {
  const t = s(v).replace(/,/g, '');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

// One optional picture per watch on the request. They move onto the watches when it becomes a shipment.
const PHOTO_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const photoUpload = multer({
  storage: multer.diskStorage({
    destination: D.UPLOADS,
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + PHOTO_EXT[file.mimetype])
  }),
  limits: { fileSize: 15 * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => cb(null, Object.keys(PHOTO_EXT).includes(file.mimetype))
}).any();
const removeFile = (filename) => fs.unlink(path.join(D.UPLOADS, path.basename(filename)), () => {});
const sum = (rows, f) => rows.reduce((a, x) => a + f(x), 0);

// A shipment's papers cover all of its watches, so they are listed only for a client who owns every watch on it
// (the same rule the file route applies when one is opened).
const docsFor = (ships) => {
  const whole = new Map(ships.filter((x) => x.part.whole).map((x) => [x.id, x]));
  if (!whole.size) return [];
  return db.prepare(`SELECT * FROM docs WHERE internal = 0 AND shipment_id IN (${[...whole.keys()].map(() => '?').join(',')}) ORDER BY id DESC`).all(...whole.keys())
    .filter((d) => F.docForClient(d, whole.get(d.shipment_id)))
    .map((d) => { const x = whole.get(d.shipment_id); return { ...d, sid: x.id, shipment_no: x.shipment_no, watch: x.watch, watch_label: x.watch_label }; });
};

r.get('/', (req, res) => {
  const all = D.withClientPictures(req.ships);
  const active = all.filter((x) => !F.isClosed(x.status));
  const delivered = all.filter((x) => x.status === 'Delivered');
  // Only what the client has approved, or what we billed straight away, counts as spent.
  const costed = all.filter(F.isBillable);
  const requests = D.openRequests(req.user.id);
  // The shipment closest to arriving gets the big tile.
  const nearest = active.slice().sort((a, b) => F.stepOf(b.status) - F.stepOf(a.status))[0];
  const account = D.accountFor(req.user.id, all);
  res.render('client/dashboard', {
    title: 'Overview', nav: 'overview', toConfirm: active.filter((x) => x.part.whole && x.status === F.AWAIT_CONF), active, delivered, costed,
    total: sum(costed, (x) => x.cost), nearest, account,
    toApprove: all.filter((x) => x.part.whole && x.quote_status === F.QUOTE_SENT),
    newest: active.slice().sort((a, b) => b.collected_at.localeCompare(a.collected_at))[0],
    docs: docsFor(all).slice(0, 4), wallet: D.wallet(req.user.id), owed: account.owed, spark: B.spark(all),
    cal: B.calendar(all, requests, req.query.m), todayItems: B.today(req.user.id, requests, '/client', all)
  });
});

r.get('/shipments', (req, res) => {
  const q = s(req.query.q);
  const rows = D.withClientPictures(q ? D.clientShipments(req.user, { q }).map(D.asShown) : req.ships).slice().sort((a, b) => b.id - a.id);
  const tabs = { active: rows.filter((x) => !F.isClosed(x.status)), delivered: rows.filter((x) => F.isClosed(x.status)), all: rows };
  const tab = tabs[req.query.tab] ? req.query.tab : 'active';
  res.render('client/shipments', {
    title: 'My shipments', nav: 'shipments', q, tab, tabs, rows: tabs[tab],
    requests: D.requestsFor({ clientId: req.user.id }), error: null, v: {}
  });
});

function requestForm(res, { v, error }, status = 200) {
  res.status(status).render('client/request', { title: 'New shipment', nav: 'shipments', v, error });
}

r.get('/shipments/new', (req, res) => {
  const u = req.user;
  requestForm(res, {
    error: null,
    v: {
      kind: 'collection', address: u.address, contact_name: u.name, note: '',
      d_name: u.name, d_line1: '', d_line2: '', d_post: '', d_city: u.city || '', d_country: '', d_phone: u.phone || '',
      watches: [{ brand: '', watch: '', reference: '', serial: '', watch_date: '', value: '', sending: [] }]
    }
  });
});

// Reads the whole request: how it reaches us, where it goes, and every watch on it.
function readRequestForm(body) {
  const watches = [];
  for (let i = 0; i < 50; i++) {
    if (body['watch_' + i] === undefined) continue;
    const w = {
      pos: i, brand: F.BRANDS.includes(body['brand_' + i]) ? body['brand_' + i] : '',
      watch: s(body['watch_' + i]).slice(0, 120), reference: s(body['reference_' + i]).slice(0, 80),
      serial: s(body['serial_' + i]).slice(0, 80), watch_date: s(body['watch_date_' + i]).slice(0, 60),
      value: money(body['value_' + i])
    };
    // What the client says is in the box with this watch, from the brand's own list.
    const ticked = [].concat(body['sending_' + i] || []).map(s);
    w.sending = F.accessoriesFor(w.brand).filter((a) => ticked.includes(a));
    if (w.watch || w.reference || w.serial || w.watch_date || (w.value !== null && !Number.isNaN(w.value))) watches.push(w);
  }
  return {
    kind: body.kind === 'dropoff' ? 'dropoff' : 'collection',
    address: s(body.address).slice(0, 300), contact_name: s(body.contact_name).slice(0, 120),
    preferred_at: s(body.preferred_at), note: s(body.note).slice(0, 300),
    d_name: s(body.d_name).slice(0, 120), d_line1: s(body.d_line1).slice(0, 160), d_line2: s(body.d_line2).slice(0, 160),
    d_post: s(body.d_post).slice(0, 30), d_city: s(body.d_city).slice(0, 80), d_country: s(body.d_country).slice(0, 80),
    d_phone: s(body.d_phone).slice(0, 40),
    watches
  };
}

function validateRequest(v) {
  if (v.kind === 'collection') {
    if (!v.address) return 'Tell us the address we should collect from.';
    if (!v.contact_name) return 'Tell us who we should ask for at the collection.';
    if (Number.isNaN(new Date(v.preferred_at).getTime()) || !v.preferred_at) return 'Choose the date and time for the collection.';
  }
  if (!v.d_name) return 'The delivery address needs a name or company.';
  if (!v.d_line1) return 'The delivery address needs address line 1.';
  if (!v.d_city) return 'The delivery address needs a city.';
  if (!v.d_country) return 'The delivery address needs a country.';
  if (!v.d_phone) return 'The delivery address needs a phone number.';
  if (!v.watches.length) return 'Add at least one watch to the shipment.';
  for (const w of v.watches) {
    if (!w.watch) return 'Every watch needs its model.';
    if (!w.reference) return `Watch ${w.pos + 1} needs its reference.`;
    if (w.value === null || Number.isNaN(w.value)) return `Watch ${w.pos + 1} needs a value.`;
  }
  return null;
}

r.post('/shipments/new', photoUpload, (req, res) => {
  const v = readRequestForm(req.body);
  const files = req.files || [];
  const error = validateRequest(v);
  if (error) { files.forEach((f) => removeFile(f.filename)); return requestForm(res, { v, error }, 400); }
  const total = v.watches.reduce((a, w) => a + w.value, 0);
  const at = v.kind === 'collection' ? new Date(v.preferred_at).toISOString() : D.now();
  const id = D.tx(() => {
    const info = db.prepare(`INSERT INTO requests
      (client_id, watch, watches, kind, contact_name, preferred_at, address, note, total_value,
       d_name, d_line1, d_line2, d_post, d_city, d_country, d_phone, created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      req.user.id, v.watches[0].watch, JSON.stringify(v.watches), v.kind, v.contact_name, at,
      v.kind === 'collection' ? v.address : '', v.note, total,
      v.d_name, v.d_line1, v.d_line2, v.d_post, v.d_city, v.d_country, v.d_phone, D.now());
    const rid = Number(info.lastInsertRowid);
    for (const f of files) {
      const m = /^photo_(\d+)$/.exec(f.fieldname);
      if (!m) { removeFile(f.filename); continue; }
      db.prepare('INSERT INTO request_photos(request_id, pos, filename, mime, created_at) VALUES(?,?,?,?,?)')
        .run(rid, Number(m[1]), f.filename, f.mimetype, D.now());
    }
    return rid;
  });
  res.flash(`Shipment request sent: ${v.watches.length} watch${v.watches.length === 1 ? '' : 'es'}, ${F.money(total, res.locals.cur)} in all. We will confirm it shortly.`);
  res.redirect('/client/shipments?tab=requests#r' + id);
});

r.post('/requests/:id/cancel', (req, res) => {
  db.prepare("UPDATE requests SET status = 'dismissed' WHERE id = ? AND client_id = ? AND status = 'open'").run(Number(req.params.id), req.user.id);
  res.flash('Request cancelled.');
  res.redirect('/client/shipments?tab=requests');
});

// The client's answer to "Awaiting confirmation": accept what we found, or decline with a reason.
// Only the client who owns every watch on a shipment answers for it. One shared by several clients is confirmed with
// each of them directly and recorded by the admin, so nobody answers for another client's watches or price.
const ownWhole = (req) => {
  const id = Number(req.params.id);
  return D.clientSees(req.user.id, id) ? db.prepare('SELECT * FROM shipments WHERE id = ?').get(id) : null;
};
const awaitingAnswer = (req) => {
  const sh = ownWhole(req);
  return sh && sh.status === F.AWAIT_CONF ? sh : null;
};
r.post('/shipments/:id/confirm', (req, res, next) => {
  const sh = awaitingAnswer(req);
  if (!sh) return next();
  D.addEvent(sh.id, { status: F.CONFIRMED, note: '' }, req.user.name);
  // The costs are a separate answer. If one is still waiting, say so instead of promising to pack.
  const waitingOnCosts = sh.quote_status === F.QUOTE_SENT;
  res.flash(waitingOnCosts
    ? 'Thank you. You confirmed what we received. One thing is left: approve what the shipment costs.'
    : 'Thank you. You confirmed what we received, and we will pack the shipment now.');
  res.redirect(`/client/shipments/${sh.id}${waitingOnCosts ? '#money' : ''}`);
});
// One answer for everything that is waiting on the client: what we received, and the price.
r.post('/shipments/:id/approve', (req, res, next) => {
  const sh = ownWhole(req);
  if (!sh) return next();
  const back = `/client/shipments/${sh.id}`;
  const price = sh.quote_status === F.QUOTE_SENT;
  const check = sh.status === F.AWAIT_CONF;
  if (!price && !check) { res.flash('There is nothing waiting for your approval on this shipment.', 'err'); return res.redirect(back); }
  const m = D.shipmentMoney(sh.id);
  if (price) {
    db.prepare('UPDATE shipments SET quote_status = ?, quote_decided_at = ?, quote_by = ? WHERE id = ?').run(F.QUOTE_OK, D.now(), req.user.name, sh.id);
  }
  D.addEvent(sh.id, {
    status: check ? F.CONFIRMED : sh.status,
    note: price ? `Approved by the client, with the price of ${F.money(m.charged, res.locals.cur)}.` : ''
  }, req.user.name);
  res.flash(sh.quote_status === F.QUOTE_OK || price || !m.hasPrice
    ? 'Thank you, approved. We will pack your shipment and send it on.'
    : 'Thank you. We will send you the price to approve before we pack.');
  res.redirect(back);
});
r.post('/shipments/:id/decline', (req, res, next) => {
  const sh = awaitingAnswer(req);
  if (!sh) return next();
  const reason = s(req.body.reason).slice(0, 300);
  if (reason.length < 3) {
    res.flash('Tell us what is missing or wrong, so we can put it right.', 'err');
    return res.redirect(`/client/shipments/${sh.id}#confirm`);
  }
  // A price that went out with it comes back too: it is sent again together with the next question.
  if (sh.quote_status === F.QUOTE_SENT) D.unlock(sh.id, req.user.name, 'The client said something is wrong with the watches');
  D.addEvent(sh.id, { status: F.DECLINED, note: reason }, req.user.name);
  res.flash('We have your reason and will look into it. You will be asked to confirm again.');
  res.redirect(`/client/shipments/${sh.id}`);
});

// The price as a client is shown it: their own watches' prices and, for the client the shipment is opened for, the
// line for the whole box. Nothing of what the shipment costs us, and nothing of another client's.
const billFor = (sh, part, clientId) => ({
  perWatch: part.mine.map((w) => ({ id: w.id, watch_no: w.watch_no, watch: w.watch, brand: w.brand, price: w.price })),
  extra: part.extra, extraLabel: sh.price_extra_label || 'For the whole shipment', discount: part.discount || 0, four: part.cost === null ? null : D.fourOf(sh.id, clientId), hasPrice: part.cost !== null, charged: part.cost || 0
});

r.get('/shipments/:id', (req, res, next) => {
  const d = D.shipmentDetail(Number(req.params.id));
  if (!d) return next();
  // A shipment can carry other clients' watches too. This client gets only their own watches, and the things that
  // belong to the whole shipment (its papers, the notes and files on its updates, who signed) only when every watch is theirs.
  const full = D.partOf(d.sh, req.user.id, d.watches);
  const shown = full && D.asShown({ ...D.asOwn(d.sh, req.user), shipment_no: D.clientNo(req.user.id, d.sh.id), part: full });
  const part = shown && shown.part;
  if (!part || (d.watches.length && !part.mine.length)) return next();
  const mine = part.mine.map((w) => ({ ...w, admin_value: null }));
  if (!part.whole) {
    const ids = new Set(mine.map((w) => w.id));
    // Their page is put together piece by piece, so nothing of the whole shipment comes along by accident.
    // The updates keep the step and the time. What was typed on them (place, note, files, who) is for the whole shipment,
    // and another client's "no" is not shown at all.
    const steps = d.events.filter((e) => e.status !== F.DECLINED).filter((e, i, a) => i === a.length - 1 || a[i + 1].status !== e.status)
      .map((e) => ({ id: e.id, status: e.status, created_at: e.created_at, dur: e.dur, location: '', note: '', by_name: '', files: [] }));
    return res.render('shipment', {
      title: mine[0].watch, nav: 'shipments', staffView: false, partOwner: true, say: F.sayShared, STEPS: F.STEPS.map((x) => (x === 'Client approves' ? 'Confirmed' : x)), part, adminValue: null,
      sh: D.partRow(shown, part, req.user), watches: mine, events: steps, elapsed: d.elapsed,
      accessories: mine[0].accessories, photos: d.photos.filter((p) => p.watch_id && ids.has(p.watch_id)), docs: [],
      totalValue: mine.some((w) => w.value !== null) ? mine.reduce((a, w) => a + (w.value || 0), 0) : null,
      bill: billFor(d.sh, part, req.user.id)
    });
  }
  // What the shipment costs us, and the value we declare for it, are ours alone. The client's
  // copy is rebuilt without the cost lines and without our declared value.
  // Until the work is finalized they get the steps with their times. Then the notes and the papers meant for them as well, never the place.
  const docs = d.docs.filter((x) => F.docForClient(x, d.sh)), ok = new Set(docs.map((x) => x.id));
  res.render('shipment', { title: d.sh.watch_label, nav: 'shipments', ...d, calc: null, costs: null, legs: [], invoices: [], docs, staffView: false, part,
    events: d.events.map((e) => ({ ...e, location: '', by_name: '', note: d.sh.locked || e.status === F.DECLINED ? F.clientNote(e.note) : '', files: e.files.filter((x) => ok.has(x.id)) })), sh: shown, adminValue: null, watches: mine, bill: billFor(d.sh, part, req.user.id) });
});

// One watch of theirs: every time it was with us.
r.get('/watches/:id', (req, res, next) => {
  const h = History.forClient(req.ships, Number(req.params.id));
  if (!h) return next();
  res.render('watch', { title: 'History of ' + h.w.watch, nav: 'shipments', staffView: false, ...h });
});

// ---- approving the costs ----
// Nothing moves past the inspection until the client has answered this.
function decide(req, res, next, accept) {
  const sh = ownWhole(req);
  if (!sh) return next();
  const back = `/client/shipments/${sh.id}#money`;
  if (sh.quote_status !== F.QUOTE_SENT) {
    res.flash('There is nothing waiting for your approval on this shipment.', 'err');
    return res.redirect(back);
  }
  const m = D.shipmentMoney(sh.id);
  const note = s(req.body.note).slice(0, 300);
  db.prepare('UPDATE shipments SET quote_status = ?, quote_decided_at = ?, quote_by = ?, quote_note = ? WHERE id = ?')
    .run(accept ? F.QUOTE_OK : F.QUOTE_NO, D.now(), req.user.name, accept ? sh.quote_note : note, sh.id);
  D.addEvent(sh.id, {
    status: sh.status,
    note: accept
      ? `Costs approved by the client: ${F.money(m.charged, res.locals.cur)}.`
      : `The client did not approve the costs${note ? ': ' + note : '.'}`
  }, req.user.name);
  res.flash(accept
    ? `Thank you. ${F.money(m.charged, res.locals.cur)} approved for ${D.clientNo(req.user.id, sh.id)}. We will pack it and send it on.`
    : `We have been told you do not approve the costs for ${D.clientNo(req.user.id, sh.id)}. We will come back to you.`);
  res.redirect(back);
}
r.post('/shipments/:id/costs/approve', (req, res, next) => decide(req, res, next, true));
r.post('/shipments/:id/costs/decline', (req, res, next) => decide(req, res, next, false));

// ---- costs and payments ----
r.get('/account', (req, res) => {
  const account = D.accountFor(req.user.id, req.ships);
  const rows = D.breakdownFor(req.user.id, req.ships);
  const billedRows = rows.filter((x) => x.billable);
  // Every watch on its own line, so a client can see what each one cost to move.
  const watchLines = [];
  for (const s0 of rows) {
    for (const w of s0.perWatch) {
      watchLines.push({ shipment_no: s0.shipment_no, sid: s0.id, collected_at: s0.collected_at, status: s0.status,
        watch_no: w.watch_no, watch: [w.brand, w.watch].filter(Boolean).join(' '), price: w.price, off: w.off, billed: w.billed, hasPrice: s0.hasPrice,
        quote_status: s0.quote_status });
    }
  }
  const ledger = [
    ...account.topups.map((t) => ({ at: t.created_at, what: 'Wallet top up' + (t.note ? ', ' + t.note : ''), method: 'Wallet top up', ref: '', amount: t.amount })),
    ...account.payments.map((p) => ({ at: p.received_at, what: 'Payment received' + (p.note ? ', ' + p.note : ''), method: p.method, ref: p.reference || p.shipment_no || '', amount: p.amount }))
  ].sort((a, b) => b.at.localeCompare(a.at));
  res.render('client/account', {
    title: 'Costs and payments', nav: 'account', bills: Bills.forClient(req.user.id), account, rows, billedRows, watchLines, ledger,
    awaiting: rows.filter((x) => x.part.whole && x.quote_status === F.QUOTE_SENT),
    wallet: D.wallet(req.user.id),
    byMethod: Object.entries(ledger.reduce((m, l) => { m[l.method] = (m[l.method] || 0) + l.amount; return m; }, {})).sort((a, b) => b[1] - a[1])
  });
});

r.get('/help', (req, res) => res.render('help', { title: 'How to use it', nav: 'help' }));

r.get('/docs', (req, res) => {
  const groups = [];
  for (const d of docsFor(req.ships)) {
    let g = groups.find((x) => x.sid === d.sid);
    if (!g) groups.push(g = { sid: d.sid, shipment_no: d.shipment_no, watch: d.watch_label, docs: [] });
    g.docs.push(d);
  }
  res.render('client/docs', { title: 'Documents', nav: 'docs', groups });
});

r.get('/wallet', (req, res) => {
  const lines = [];
  for (const t of db.prepare('SELECT * FROM topups WHERE client_id = ?').all(req.user.id)) {
    lines.push({ at: t.created_at, what: 'Top up' + (t.note ? ', ' + t.note : ''), ref: 'Wallet', amount: t.amount, pending: false });
  }
  const all = req.ships;
  for (const sh of all) {
    if (sh.cost === null || sh.paid_from !== 'Wallet') continue;
    const pending = !F.isClosed(sh.status);
    lines.push({ at: sh.delivered_at || sh.collected_at, what: (pending ? 'Pending: shipping, ' : 'Shipping, ') + sh.watch_label, ref: sh.shipment_no, amount: -sh.cost, pending });
  }
  lines.sort((a, b) => a.at.localeCompare(b.at));
  let running = 0;
  for (const l of lines) { running += l.amount; l.balance = running; }
  const costed = all.filter(F.isBillable);
  res.render('client/wallet', { title: 'Shipment wallet', nav: 'wallet', owed: D.accountFor(req.user.id, all).owed, lines: lines.reverse(), wallet: D.wallet(req.user.id), spent: sum(costed, (x) => x.cost), count: costed.length });
});

module.exports = r;
