// Display helpers. Everything exported here is available inside the views.

// The life of a shipment, in order. These are the statuses staff can post.
// A shipment opened before the watches have reached us (an accepted request) waits here until they do.
const ACCEPTED = 'Request accepted';
// Receiving and inspecting are one step: the inspection starts the moment the watches arrive.
const RECEIVED = 'Received, inspecting';
// Posted as two separate steps before they were joined. Still shown on older shipments, never offered again.
const INSPECTING = 'Inspecting';
const OLD_RECEIVED = 'Received';
// After the inspection the client is shown what we found and accepts or declines it.
const AWAIT_CONF = 'Awaiting confirmation';
const CONFIRMED = 'Confirmed by client';
const DECLINED = 'Declined by client';
const PACKING = 'Packing/Creating shipment';
const IN_ROUTE = 'In route to delivery address';
const DELIVERED = 'Delivered';
const STATUSES = [RECEIVED, AWAIT_CONF, PACKING, IN_ROUTE, DELIVERED];
// Statuses posted before the flow above. They are never offered again, but old shipments still read correctly.
const LEGACY_STATUSES = ['Collected', 'Packed', 'Handed to courier', 'In transit', 'Customs hold', 'Out for delivery', 'Returned to sender'];
// Confirmed and Declined are posted by the client's own answer, never picked by staff.
const ALL_STATUSES = [ACCEPTED, ...STATUSES, CONFIRMED, DECLINED, OLD_RECEIVED, INSPECTING, ...LEGACY_STATUSES];
const isAwaiting = (status) => status === ACCEPTED;
// Short, everyday names for the statuses. Only what is shown changes; what is stored stays as it is.
const PLAIN = {
  [ACCEPTED]: 'Accepted', [RECEIVED]: 'Checking the watches', [INSPECTING]: 'Checking the watches', [AWAIT_CONF]: 'Waiting for the client',
  [CONFIRMED]: 'Client approved', [DECLINED]: 'Client said no', [PACKING]: 'Packing', [IN_ROUTE]: 'On the way'
};
const say = (status) => PLAIN[status] || status;
// The same names said to the client: it is their turn, their yes and their no. On a box shared with others nobody approves here.
const sayYou = (status) => ({ [AWAIT_CONF]: 'Waiting for you', [CONFIRMED]: 'You approved', [DECLINED]: 'You said no' }[status] || say(status));
const sayShared = (status) => ({ [AWAIT_CONF]: 'Being confirmed', [CONFIRMED]: 'Confirmed', [DECLINED]: 'Being confirmed' }[status] || say(status));
const CLOSED = [DELIVERED, 'Returned to sender'];
const isClosed = (status) => CLOSED.includes(status);
// One colour for each stage of the journey, the same on every page: violet is coming, amber is being checked, pink waits for the
// client, cyan is being packed, blue is on the way, green is delivered, coral is a problem. The colours themselves are in app.css.
const TONE = {
  [ACCEPTED]: 'c-violet', [RECEIVED]: 'c-amber', [OLD_RECEIVED]: 'c-amber', [INSPECTING]: 'c-amber', [AWAIT_CONF]: 'c-pink', [DECLINED]: 'c-coral',
  [CONFIRMED]: 'c-cyan', [PACKING]: 'c-cyan', [IN_ROUTE]: 'c-blue', [DELIVERED]: 'c-green',
  'Collected': 'c-amber', 'Packed': 'c-cyan', 'Handed to courier': 'c-blue', 'In transit': 'c-blue', 'Out for delivery': 'c-blue', 'Customs hold': 'c-coral', 'Returned to sender': 'c-coral'
};
const stageTone = (status) => TONE[status] || '';
// A delivered shipment also says whether its clients paid for it. `pay` comes from D.payStates(); empty where there is nothing to pay.
const PAY = { paid: ['Paid', 'c-green'], part: ['Partially paid', 'c-amber'], none: ['Not paid', 'c-coral'], noprice: ['No price yet', ''] };
const payOf = (cost, paid) => (cost !== null && cost !== undefined && paid >= cost - 0.005 ? 'paid' : paid > 0 ? 'part' : 'none');
const sayPaid = (status, pay) => (status === DELIVERED && PAY[pay] ? 'Delivered - ' + PAY[pay][0] : say(status));
const chipPaid = (status, pay) => (status === DELIVERED && PAY[pay] ? ('chip ' + PAY[pay][1]).trim() : chipClass(status));
const chipClass = (status) => ('chip ' + stageTone(status)).trim();
const toneClass = (status) => ('note ' + stageTone(status)).trim();
// The same colours for the six steps of the tracker and for the places a watch can be, with an icon for each.
const STEP_TONES = ['c-violet', 'c-amber', 'c-pink', 'c-cyan', 'c-blue', 'c-green'];
const PLACE = { incoming: ['c-violet', 'inbox'], received: ['c-amber', 'inspect'], stock: ['c-pink', 'ask'], ready: ['c-cyan', 'briefcase'], moving: ['c-blue', 'truck'], delivered: ['c-green', 'checked'] };
const placeTone = (key) => (PLACE[key] || [''])[0];
const placeIcon = (key) => (PLACE[key] || ['', 'watch'])[1];
// A shipment's way as a line of stops: the places, the last one reached (-1 before the watches are with us), and whether it is moving
// on from there. Where it stands comes from the step; the place typed on the newest update only counts when it is one of the stops.
function journey(s) {
  const low = (x) => x.toLowerCase();
  const stops = [s.origin, s.via, s.goes || s.destination].map((x) => String(x || '').trim()).filter((x, i, a) => x && a.findIndex((y) => low(y) === low(x)) === i);
  const last = stops.length - 1, here = stops.findIndex((x) => low(x) === low(String(s.last_location || '').trim()));
  if (s.status === DELIVERED) return { stops, at: last, moving: false, done: true };
  if (isAwaiting(s.status)) return { stops, at: -1, moving: false, done: false };
  const at = isMoving(s.status) ? Math.max(0, here) : 0;
  return { stops, at, moving: isMoving(s.status) && s.status !== 'Customs hold' && at < last, done: false };
}
// Where a client's watches are, in one plain sentence said to that client (wants a row of D.clientShipments). Never the place: a client is not told the route.
function clientLine(s) {
  const n = s.part && s.part.mine.length ? s.part.mine.length : s.watch_count || 1, one = n === 1, whole = !s.part || s.part.whole;
  const w = one ? 'Your watch' : 'Your ' + n + ' watches', are = one ? 'is' : 'are', w2 = w.replace('Your', 'your');
  if (s.status === DELIVERED) return w + (one ? ' has' : ' have') + ' arrived';
  if (s.status === 'Returned to sender') return w + (one ? ' was' : ' were') + ' sent back';
  if (s.status === 'Customs hold') return w + ' ' + are + ' held at customs';
  if (isMoving(s.status)) return w + ' ' + are + ' on the way';
  if (isAwaiting(s.status)) return 'We are waiting for ' + w2 + ' to reach us';
  if (s.status === AWAIT_CONF) return whole ? 'We have checked ' + w2 : w + ' ' + are + ' being confirmed';
  if (s.status === DECLINED) return whole ? 'We are looking into what you told us' : w + ' ' + are + ' being confirmed';
  if (s.status === CONFIRMED) return 'We are getting ' + w2 + ' ready to pack';
  if (stepIndex(s.status) === 3) return 'We are packing ' + w2;
  return 'We are checking ' + w2;
}
// Every page of the menu has its own icon and colour. Money going out is amber, money coming in is green.
const AREA = {
  overview: ['home', 'c-brand'], requests: ['inbox', 'c-violet'], shipments: ['truck', 'c-blue'], watches: ['watch', 'c-cyan'], clients: ['users', 'c-pink'],
  made: ['trend', 'c-green'], spend: ['wallet', 'c-amber'], costs: ['coins', 'c-green'], quotation: ['tag', 'c-green'], account: ['receipt', 'c-amber'], wallet: ['wallet', 'c-green'], docs: ['doc', 'c-violet'],
  scan: ['scan', 'c-cyan'], reports: ['chart', ''], update: ['pin', ''], users: ['gear', ''], help: ['help', ''], me: ['user', '']
};
const areaTone = (key) => (AREA[key] || ['', ''])[1];
const areaIcon = (key) => (AREA[key] || ['grid'])[0];
const areaBadge = (key) => `<span class="area ${areaTone(key)}" aria-hidden="true">${icon(areaIcon(key), 24, 2)}</span>`;
// What kind of cost it is: its colour and icon, in the cost list and in the bars.
const KIND = { 'Delivery cost': ['c-blue', 'truck'], Invoice: ['c-violet', 'receipt'], 'Courier invoice': ['c-violet', 'receipt'], Commission: ['c-pink', 'broker'], 'Customs and duties': ['c-cyan', 'doc'], Insurance: ['c-green', 'check'] };
const kindTone = (kind) => (KIND[kind] || [''])[0];
const kindIcon = (kind) => (KIND[kind] || ['', 'cost'])[1];
const MOVING = [IN_ROUTE, 'Handed to courier', 'In transit', 'Customs hold', 'Out for delivery'];
const isMoving = (status) => MOVING.includes(status);
// Needs a look: held at customs, the client turned the inspection down, no cost yet, or a quote they have not answered.
const needsAttention = (s) => !isClosed(s.status) && (s.status === 'Customs hold' || s.status === DECLINED || s.cost === null || s.quote_status === 'sent');
const STEP = {
  [ACCEPTED]: 0, [RECEIVED]: 2, [OLD_RECEIVED]: 1, [INSPECTING]: 2, [AWAIT_CONF]: 2.5, [DECLINED]: 2.5, [CONFIRMED]: 2.8, [PACKING]: 3, [IN_ROUTE]: 4, [DELIVERED]: 5,
  'Collected': 1, 'Packed': 3, 'Handed to courier': 4, 'In transit': 4, 'Customs hold': 4, 'Out for delivery': 4, 'Returned to sender': 5
};
const stepOf = (status) => STEP[status] ?? 1;
// The same journey as six plain steps, for the tracker at the top of a shipment.
const STEPS = ['Accepted', 'Checking', 'Client approves', 'Packing', 'On the way', 'Delivered'];
const stepIndex = (status) => (status === ACCEPTED ? 0
  : status === AWAIT_CONF || status === DECLINED ? 2
  : status === CONFIRMED || status === PACKING || status === 'Packed' ? 3
  : MOVING.includes(status) ? 4
  : CLOSED.includes(status) ? 5 : 1);
// The stage the update form offers by default after each status.
const NEXT_STATUS = {
  [ACCEPTED]: RECEIVED, [RECEIVED]: AWAIT_CONF, [OLD_RECEIVED]: AWAIT_CONF, [INSPECTING]: AWAIT_CONF, [AWAIT_CONF]: PACKING, [CONFIRMED]: PACKING, [DECLINED]: AWAIT_CONF, [PACKING]: IN_ROUTE, [IN_ROUTE]: DELIVERED,
  'Collected': AWAIT_CONF, 'Packed': IN_ROUTE, 'Handed to courier': IN_ROUTE, 'In transit': IN_ROUTE,
  'Customs hold': IN_ROUTE, 'Out for delivery': DELIVERED
};
// The client sees what the inspection found once the watches are packed, not before.
// The "Received" date of a shipment, or a plain "Not yet" while we are still waiting for the watches.
const fmtReceived = (s, fmt) => (isAwaiting(s.status) ? 'Not yet' : (fmt || fmtDT)(s.collected_at));
const seesInspection = (status) => stepOf(status) >= STEP[AWAIT_CONF];
// Pictures taken at the inspection are filed under this tag instead of an accessory's name.
const INSPECTION_TAG = '@inspection';
// One accessory on a watch: received, not received, or not checked yet.
const accState = (a) => (a.ok ? 'yes' : a.checked ? 'no' : 'open');

// Nothing moves past the inspection until the client has approved what the shipment will cost.
const needsApproval = (status) => stepOf(status) >= STEP[PACKING];
// Where the costs stand: nothing quoted yet, waiting on the client, approved, or sent back to us.
const QUOTE_NONE = 'none', QUOTE_SENT = 'sent', QUOTE_OK = 'accepted', QUOTE_NO = 'declined';
const QUOTE_LABEL = {
  [QUOTE_NONE]: 'Not quoted yet', [QUOTE_SENT]: 'Waiting for the client',
  [QUOTE_OK]: 'Approved by the client', [QUOTE_NO]: 'Declined by the client'
};
const QUOTE_CHIP = { [QUOTE_NONE]: 'chip', [QUOTE_SENT]: 'chip chip-amber', [QUOTE_OK]: 'chip chip-teal', [QUOTE_NO]: 'chip chip-coral' };
const quoteLabel = (q) => QUOTE_LABEL[q] || QUOTE_LABEL[QUOTE_NONE];
const quoteChip = (q) => QUOTE_CHIP[q] || 'chip';
// A shipment counts against the client's account once they have approved it, or when we entered
// the cost straight away without a quote. A quote still out, or turned down, is not billed.
// A price is a draft until an admin presses Work finalized (`locked` in the tables): nobody but us sees it and nobody owes it.
const priceHeld = (s) => !s.locked;
// A price nobody can type over: the client agreed to it, or the work is finalized.
const FIXED = (s) => (s.locked ? 'The work on this shipment is finalized. Reopen it first if the charges have to change.' : 'The client has approved this price. Reopen it first if it has to change.');
// The word beside an amount that is not final yet, for the team.
// "Discount −$200, TEST Alpha": the same tag wherever a discount counts. Without a name on the client's own pages.
const offTag = (amount, cur, name = '') => (amount ? ` <span class="chip off-tag">Discount −${money(amount, cur)}${name ? ', ' + String(name).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';') : ''}</span>` : '');
const draftTag = (on) => (on ? ' <span class="chip chip-amber dr">Draft</span>' : '');
const priceFixed = (s) => !!s.locked || s.quote_status === QUOTE_OK;
// The rule before there was a lock. Only the one-time upgrade in db.js asks it, to lock what clients could already see.
const heldBeforeLocks = (s) => (!s.quote_status || s.quote_status === QUOTE_NONE) && !!s.status && stepIndex(s.status) <= 3 && s.status !== PACKING && s.status !== 'Packed';
// Notes the board writes about the price: a courier reads them without the amount, a client reads them as said to them.
const PRICE_NOTE = /^(Approved by the client|Approved for the client by|Costs approved by the client)\b/;
const NO_NOTE = /^The client did not approve the costs/;
const courierNote = (note) => (PRICE_NOTE.test(note) ? 'Approved by the client.' : NO_NOTE.test(note) ? 'The client did not approve the price.' : note);
const clientNote = (note) => String(note || '').replace(/^Approved by the client, with/, 'You approved, with').replace(/^Costs approved by the client/, 'You approved the price').replace(/^The client did not approve the costs/, 'You did not approve the price');
const isBillable = (s) => !priceHeld(s) && s.cost !== null && s.cost !== undefined && (s.quote_status === QUOTE_OK || !s.quote_status || s.quote_status === QUOTE_NONE);

// What a shipment costs us, broken down the way the invoices arrive.
// The kinds of cost we pay on a shipment. 'Courier invoice' is the older name for a delivery cost and is still shown on old lines.
const EXPENSE_KINDS = ['Delivery cost', 'Commission', 'Customs and duties', 'Insurance', 'Supplementary charge', 'Other'];
const EXPENSE_KINDS_ALL = [...EXPENSE_KINDS, 'Courier invoice'];
// The kinds of paper kept with a shipment.
const DOC_TYPES = ['Air waybill', 'Transport document', 'Authority letter', 'Proforma invoice', 'Real invoice', 'Insurance', 'Customs paper', 'Proof of delivery', 'Other'];
const PROOF = 'Proof of delivery';
// The papers a client may open, and only once the work is finalized. The others tell the route or what we paid.
const CLIENT_DOCS = ['Insurance', PROOF, 'Other'];
const docForClient = (d, s) => !!s.locked && !d.internal && CLIENT_DOCS.includes(d.doc_type || 'Other');
// The three stages the owner counts: just started, delivery under way, delivered.
const STAGES = { booked: 'Booked', moving: 'In progress', done: 'Done' };
const stageOf = (status) => (isClosed(status) ? 'done' : isMoving(status) ? 'moving' : 'booked');
// A shipment's journey, each stop once: Dubai, Belgium, Germany.
const stops = (s) => [s.origin, s.via, s.destination].map((x) => (x || '').trim()).filter((x, i, a) => x && a.indexOf(x) === i);
// The quotation a client is shown before we have inspected anything. The rates are ours to set
// on the Quotation screen; the figure is worked out from what the client typed, nothing else.
function quoteRates(settings) {
  const n = (v) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? x : 0; };
  return {
    base: n(settings.quote_base), per: n(settings.quote_per_watch), pct: n(settings.quote_pct),
    min: n(settings.quote_min), note: settings.quote_note || ''
  };
}
// base + a fee for each watch + a slice of what they declared, never below the minimum.
function quoteFor(settings, watchCount, declared) {
  const r = quoteRates(settings);
  const raw = r.base + r.per * Math.max(0, watchCount) + (r.pct / 100) * Math.max(0, declared || 0);
  return Math.max(r.min, Math.round(raw * 100) / 100);
}
// True once the rates say something; with everything at zero there is no quotation to show.
const quotesOn = (settings) => { const r = quoteRates(settings); return r.base > 0 || r.per > 0 || r.pct > 0 || r.min > 0; };

// How a client settled what they owe.
const PAY_METHODS = ['Bank transfer', 'Card', 'Cash', 'Wallet top up', 'Cheque', 'Crypto', 'Other'];

// What comes with a watch depends on the brand. Picking the brand picks the list.
const STD_ACCESSORIES = ['Original box', 'Warranty card', 'Extra links', 'Hang tag', 'Travel pouch', 'Booklets'];
const BRAND_ACCESSORIES = {
  'Rolex': ['Watch', 'Box', 'Warranty Card', 'Green Tag', 'White Tag', 'Tool', 'Strap', 'Booklet'],
  'Patek Philippe': ['Watch', 'Warranty Sheet', 'Booklet', 'Pouch', 'Box General', 'Box Cubitus', 'Box Special', 'Tools', 'Winder'],
  'Audemars Piguet': ['Watch', 'Booklet', 'Warranty Card', 'Booklet Box'],
  'Richard Mille': ['Watch', 'Booklet', 'Box', 'Warranty Sheet'],
  'Cartier': ['Watch', 'Booklet', 'Box', 'Tool']
};
const BRANDS = [...Object.keys(BRAND_ACCESSORIES), 'Other'];
const accessoriesFor = (brand) => BRAND_ACCESSORIES[brand] || STD_ACCESSORIES;

// How a watch arrived, recorded at the inspection.
const CONDITIONS = ['Unworn', 'Worn', 'Scratches'];
const PAID_FROM = ['Wallet', 'Card', 'Invoice', 'Cash'];
const COURIERS = ['Ferrari Group', "Brink's", 'Malca-Amit', 'DHL Express', 'FedEx'];
const CURRENCIES = ['USD', 'AED', 'EUR', 'GBP', 'CHF', 'HKD'];
const ROLE_LABEL = { admin: 'Admin', staff: 'Staff', courier: 'Courier', client: 'Client' };
// A client can be kept by name alone: a number and a name on the board, and no way to sign in until an email is added.
const NO_LOGIN = 'nologin';
const noLogin = (u) => !!u && u.status === NO_LOGIN;
const userState = (u) => (noLogin(u) ? 'No sign-in' : u.status === 'suspended' ? 'Suspended' : u.last_login ? 'Active' : 'Invited');

function money(n, currency = 'USD') {
  if (n === null || n === undefined || n === '') return '—';
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(n);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n) => String(n).padStart(2, '0');
function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
function fmtTime(iso) {
  const d = new Date(iso);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}
function fmtDT(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const year = d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear();
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year} · ${fmtTime(iso)}`;
}
function toLocalInput(iso) {
  const d = iso ? new Date(iso) : new Date();
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}
function dur(ms) {
  const mins = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
}
function fileSize(bytes) {
  if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}
const initials = (name) => String(name).split(/[\s.()]+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
// `goes` is where the watches on it really go, which can be more than one place; the shipment's own destination is only a fallback.
const route = (s) => [s.origin, s.goes || s.destination].filter(Boolean).join(' to ') || '—';
const avClass = (id) => 'av ' + ['c-violet', 'c-blue', 'c-cyan', 'c-green', 'c-amber', 'c-pink'][Number(id) % 6];
const fmtDay = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

// Line icons from Lucide (lucide.dev, ISC licence, see THIRD-PARTY.md).
const ICONS = {
  mail: '<path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/><rect x="2" y="4" width="20" height="16" rx="2"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
  pen: '<path d="m21 17-2.156-1.868A.5.5 0 0 0 18 15.5v.5a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1c0-2.545-3.991-3.97-8.5-4a1 1 0 0 0 0 5c4.153 0 4.745-11.295 5.708-13.5a2.5 2.5 0 1 1 3.31 3.284"/><path d="M3 21h18"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  globe: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  safe: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 12a9 3 0 0 0 5 2.69"/><path d="M21 9.3V5"/><path d="M3 5v14a9 3 0 0 0 6.47 2.88"/><path d="M12 12v4h4"/><path d="M13 20a5 5 0 0 0 9-3 4.5 4.5 0 0 0-4.5-4.5c-1.33 0-2.54.54-3.41 1.41L12 16"/>',
  send: '<path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/><path d="M20.7 3.3 9.34 14.66"/>',
  camera: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  chat: '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>',
  trend: '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2" ry="2"/><path d="M12 18h.01"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5"/><path d="M12 17h.01"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="m16 9-5.5 5.5L8 12"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
  cost: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>',
  watch: '<path d="M12 10v2.2l1.6 1"/><path d="m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05"/><path d="m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05"/><circle cx="12" cy="12" r="6"/>',
  print: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  logout: '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  doc: '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  tick: '<path d="M20 6 9 17l-5-5"/>',
  cross: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  arrow: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
  bell: '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  briefcase: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
  checked: '<path d="M12 22V12"/><path d="m16 17 2 2 4-4"/><path d="M21 11.127V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l1.32-.753"/><path d="M3.29 7 12 12l8.71-5"/><path d="m7.5 4.27 8.997 5.148"/>',
  inspect: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/><path d="m16 16-1.9-1.9"/>',
  ask: '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/><path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5"/><path d="M12 17h.01"/>',
  coins: '<path d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17"/><path d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9"/><path d="m2 16 6 6"/><circle cx="16" cy="9" r="2.9"/><circle cx="6" cy="5" r="3"/>',
  receipt: '<path d="M13 16H8"/><path d="M14 8H8"/><path d="M16 12H8"/><path d="M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z"/>',
  broker: '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>',
  download: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  side: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
  menu: '<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>',
  clip: '<path d="m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551"/>',
  upload: '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  gear: '<path d="M14 17H5"/><path d="M19 7h-9"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
  unlock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
  moon: '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'
};
function icon(name, size = 18, stroke = 2) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${Math.round(stroke * 87.5) / 100}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

// Code 39 barcode. Each character is 9 elements (bar, space, bar, ...), N = narrow, W = wide.
const C39 = {
  '0': 'NNNWWNWNN', '1': 'WNNWNNNNW', '2': 'NNWWNNNNW', '3': 'WNWWNNNNN', '4': 'NNNWWNNNW', '5': 'WNNWWNNNN',
  '6': 'NNWWWNNNN', '7': 'NNNWNNWNW', '8': 'WNNWNNWNN', '9': 'NNWWNNWNN', 'A': 'WNNNNWNNW', 'B': 'NNWNNWNNW',
  'C': 'WNWNNWNNN', 'D': 'NNNNWWNNW', 'E': 'WNNNWWNNN', 'F': 'NNWNWWNNN', 'G': 'NNNNNWWNW', 'H': 'WNNNNWWNN',
  'I': 'NNWNNWWNN', 'J': 'NNNNWWWNN', 'K': 'WNNNNNNWW', 'L': 'NNWNNNNWW', 'M': 'WNWNNNNWN', 'N': 'NNNNWNNWW',
  'O': 'WNNNWNNWN', 'P': 'NNWNWNNWN', 'Q': 'NNNNNNWWW', 'R': 'WNNNNNWWN', 'S': 'NNWNNNWWN', 'T': 'NNNNWNWWN',
  'U': 'WWNNNNNNW', 'V': 'NWWNNNNNW', 'W': 'WWWNNNNNN', 'X': 'NWNNWNNNW', 'Y': 'WWNNWNNNN', 'Z': 'NWWNWNNNN',
  '-': 'NWNNNNWNW', '.': 'WWNNNNWNN', ' ': 'NWWNNNWNN', '*': 'NWNNWNWNN'
};
function code39(text, height = 56) {
  const clean = String(text).toUpperCase().split('').filter((c) => c !== '*' && C39[c]).join('');
  let x = 0;
  let rects = '';
  for (const ch of '*' + clean + '*') {
    const pattern = C39[ch];
    for (let i = 0; i < 9; i++) {
      const w = pattern[i] === 'W' ? 3 : 1;
      if (i % 2 === 0) rects += `<rect x="${x}" y="0" width="${w}" height="${height}"/>`;
      x += w;
    }
    x += 1;
  }
  return `<svg class="barcode" viewBox="0 0 ${x} ${height}" preserveAspectRatio="none" role="img" aria-label="Barcode ${clean}" fill="#111">${rects}</svg>`;
}

// The name of the app itself. The company name in the settings is the sender printed on labels.
const APP_NAME = 'PuroLogic';
// A rate as people write it: 0.009 is "0.9".
const { BROKER_LINE } = require('./calc');
// How many watches still wait for the fixed amount we pay the broker (wants what D.shipmentCosts returns).
const brokerWaiting = ({ calc, clients }) => (calc.commission_small !== null || calc.commission_small_rate !== null || (!calc.commission_rate && !calc.watch_commissions) ? 0
  : clients.flatMap((c) => c.watches).filter((w) => w.price_usd < calc.broker_line && w.commission_fixed === null && w.commission_rate === null).length);
// ---- a client's terms (see TERM_COLS in db.js) ----
const plainNum = (v) => String(Math.round(v * 1e4) / 1e4);
// What a rate comes to: a percentage of `of`, or the amount itself.
const termAmount = (v, kind, of) => (kind === 'fix' ? v : Math.round(of * v) / 100);
// The rate that counts for watches worth `value` together. Exactly on the limit counts as above. Null: not set, prices are typed.
function termRate(t, value) {
  const above = t.lim !== null && value >= t.lim && t.high !== null;
  return above ? { rate: t.high, kind: t.high_kind, above } : t.low !== null ? { rate: t.low, kind: t.low_kind, above: false } : null;
}
// Names in a row: "Alpha, Bravo and Charlie".
const listOf = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
// A share as a percentage, for the cost beside the value: "1.35%".
const share = (v) => (v === null || v === undefined ? '' : Number(v.toFixed(2)) + '%');
const sayRate = (v, kind, cur, tail = ['of the value', 'a watch']) => (kind === 'fix' ? money(v, cur) + ' ' + tail[1] : plainNum(v) + '% ' + tail[0]).trim();
function termsText(t, cur) {
  const big = t.high !== null && t.lim !== null ? `${sayRate(t.high, t.high_kind, cur)} from ${money(t.lim, cur)} up` : '';
  return [t.low !== null ? 'Our cost + ' + sayRate(t.low, t.low_kind, cur) + (big ? ', ' + big : '') : big ? 'Our cost + ' + big : '', t.off ? sayRate(t.off, t.off_kind, cur, ['discount', 'discount']) : ''].filter(Boolean).join(', ');
}
// The broker's pay on a shipment in a few words (wants the calculation and the currency).
const brokerText = (calc, cur) => {
  if (calc.watch_commissions) return 'Set watch by watch';
  const say = (fix, rate) => (fix !== null ? money(fix, cur) + ' a watch' : pct(rate) + '% of the value'), small = calc.commission_small !== null || calc.commission_small_rate !== null;
  const big = say(calc.commission_big, calc.commission_rate);
  return !small ? big : say(calc.commission_small, calc.commission_small_rate) + ' under ' + money(calc.broker_line, cur) + ', ' + big + ' from there up';
};
// The defaults in the settings, in the shape of a calculation.
const brokerUsual = (set) => { const n = (v) => (v === '' || v === undefined || v === null ? null : Number(v)); return { watch_commissions: 0, commission_rate: Number(set.commission_rate_default), commission_small: n(set.commission_small_default), commission_small_rate: n(set.commission_small_rate_default), commission_big: n(set.commission_big_default), broker_line: n(set.broker_line) ?? BROKER_LINE }; };
// The same as fields of a form (wants a calculation, or the defaults turned into one). A shipment without a broker shows empty boxes.
const brokerBox = (c) => ({ small: c.commission_small !== null ? c.commission_small : c.commission_small_rate !== null ? pct(c.commission_small_rate) : '', smallUnit: c.commission_small_rate !== null && c.commission_small === null ? 'pct' : 'fix',
  big: c.commission_big !== null ? c.commission_big : c.commission_rate ? pct(c.commission_rate) : '', bigUnit: c.commission_big !== null ? 'fix' : 'pct', line: c.broker_line });
const pct = (rate) => String(Math.round(Number(rate || 0) * 1e5) / 1e3);
// The name to greet someone by. "M. Alvarez" has no first name to use, so all of it is said.
const hello = (name) => { const first = String(name || '').trim().split(/\s+/)[0]; return /^.\.?$/.test(first) ? String(name).trim() : first; };

// The caption of a product picture used until there is a photo of the watch itself. A real photo always goes before it.
const CATALOGUE_TAG = 'Catalogue picture, not this exact watch';

// A mark of what is in public/: it changes when a style or script does, and with it the address the browser asks for.
const ASSET_V = (() => {
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '../public'), h = require('crypto').createHash('sha1');
  for (const f of fs.readdirSync(dir).filter((x) => /\.(css|js)$/.test(x)).sort()) h.update(fs.readFileSync(path.join(dir, f)));
  return h.digest('hex').slice(0, 10);
})();

module.exports = {
  ASSET_V,
  CATALOGUE_TAG, APP_NAME, pct, hello,
  STATUSES, ALL_STATUSES, LEGACY_STATUSES, CLOSED, isClosed, chipClass, toneClass, stageTone, STEP_TONES, placeTone, placeIcon, areaTone, areaIcon, areaBadge, journey, clientLine, kindTone, kindIcon, isMoving, needsAttention, avClass, fmtDay, stepOf, NEXT_STATUS,
  ACCEPTED, RECEIVED, INSPECTING, PACKING, IN_ROUTE, DELIVERED, seesInspection, isAwaiting, fmtReceived, OLD_RECEIVED, INSPECTION_TAG, say, STEPS, stepIndex, AWAIT_CONF, CONFIRMED, DECLINED, accState,
  STEP, needsApproval, QUOTE_NONE, QUOTE_SENT, QUOTE_OK, QUOTE_NO, QUOTE_LABEL, quoteLabel, quoteChip, isBillable, listOf, share, PAY, payOf, sayPaid, chipPaid, priceHeld, priceFixed, FIXED, draftTag, offTag, heldBeforeLocks, CLIENT_DOCS, docForClient, STAGES, stageOf, courierNote, clientNote, sayYou, sayShared, EXPENSE_KINDS, EXPENSE_KINDS_ALL, DOC_TYPES, PROOF, stops, PAY_METHODS,
  termAmount, termRate, sayRate, termsText, BROKER_LINE, brokerText, brokerBox, brokerUsual, brokerWaiting, quoteRates, quoteFor, quotesOn,
  STD_ACCESSORIES, BRANDS, BRAND_ACCESSORIES, accessoriesFor, CONDITIONS, PAID_FROM, COURIERS, CURRENCIES, ROLE_LABEL, NO_LOGIN, noLogin, userState,
  money, fmtDate, fmtTime, fmtDT, toLocalInput, dur, fileSize, initials, route, icon, code39
};
