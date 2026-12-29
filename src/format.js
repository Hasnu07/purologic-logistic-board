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
const CHIP = {
  [ACCEPTED]: 'chip-soft2', [RECEIVED]: 'chip-amber', [OLD_RECEIVED]: 'chip-amber', [INSPECTING]: 'chip-amber', [AWAIT_CONF]: 'chip-amber', [CONFIRMED]: 'chip-soft2', [DECLINED]: 'chip-coral', [PACKING]: '', [IN_ROUTE]: 'chip-blue', [DELIVERED]: 'chip-teal',
  'Collected': 'chip-amber', 'Packed': '', 'Handed to courier': 'chip-amber', 'In transit': 'chip-blue',
  'Out for delivery': 'chip-blue', 'Customs hold': 'chip-coral', 'Returned to sender': 'chip-coral-soft'
};
const chipClass = (status) => ('chip ' + (CHIP[status] || '')).trim();
// Colour of a tracking entry: coral when the watches arrive or are held, amber while we handle them, teal while moving.
const TONE = {
  [ACCEPTED]: 'note-plain', [RECEIVED]: 'note-coral', [OLD_RECEIVED]: 'note-coral', [INSPECTING]: 'note-amber', [AWAIT_CONF]: 'note-amber', [DECLINED]: 'note-coral', [PACKING]: 'note-plain',
  'Collected': 'note-coral', 'Customs hold': 'note-coral', 'Returned to sender': 'note-coral', 'Handed to courier': 'note-amber', 'Packed': 'note-plain'
};
const toneClass = (status) => ('note ' + (TONE[status] || '')).trim();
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
// A price typed while we still check the watches is a draft: nobody but us sees it, and nobody owes it, until it is sent to
// the client or the shipment is being packed.
const priceHeld = (s) => (!s.quote_status || s.quote_status === QUOTE_NONE) && !!s.status && stepIndex(s.status) <= 3 && s.status !== PACKING && s.status !== 'Packed';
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
const DOC_TYPES = ['Air waybill', 'Transport document', 'Authority letter', 'Proforma invoice', 'Real invoice', 'Insurance', 'Customs paper', 'Other'];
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
const avClass = (id) => 'av ' + ['', 'av-coral', 'av-amber', 'av-teal'][Number(id) % 4];
const fmtDay = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

const ICONS = {
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.3a2.7 2.7 0 1 1 3.8 2.5c-.8.4-1.2.9-1.2 1.9"/><path d="M12 17h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  truck: '<path d="M3 7h11v8H3z"/><path d="M14 10h4l3 3v2h-7z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 15.5a5 5 0 0 1 5.5 4.5"/>',
  cost: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5a2.5 2.5 0 0 0-5 0c0 2.5 5 1.5 5 4a2.5 2.5 0 0 1-5 0M12 6v1.5M12 16.5V18"/>',
  watch: '<circle cx="12" cy="12" r="6"/><path d="M12 9v3l2 1M9 6.5 9.5 3h5l.5 3.5M9 17.5l.5 3.5h5l.5-3.5"/>',
  print: '<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7"/>',
  logout: '<path d="M10 17l5-5-5-5M15 12H3M13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m21 16-5-5-8 8"/>',
  doc: '<path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14" r="1.25"/>',
  pin: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  tick: '<path d="M5 12l5 5 9-10"/>',
  cross: '<path d="M6 6l12 12M18 6L6 18"/>',
  arrow: '<path d="M7 17 17 7M9 7h8v8"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  pencil: '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="m13 7 4 4"/>',
  down: '<path d="m6 9 6 6 6-6"/>', left: '<path d="m15 6-6 6 6 6"/>', right: '<path d="m9 6 6 6-6 6"/>',
  briefcase: '<path d="M20 7H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10M10 20v-6h4v6"/>',
  inbox: '<path d="M4 13 6.5 5h11L20 13v6H4z"/><path d="M4 13h5l1.5 2.5h3L15 13h5"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.25"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  clip: '<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>'
};
function icon(name, size = 18, stroke = 2) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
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
const brokerWaiting = ({ calc, clients }) => (calc.commission_small !== null || (!calc.commission_rate && !calc.watch_commissions) ? 0
  : clients.flatMap((c) => c.watches).filter((w) => w.price_usd < BROKER_LINE && w.commission_fixed === null).length);
// The broker's pay on a shipment in a few words (wants the calculation and the currency).
const brokerText = (calc, cur) => {
  const p = pct(calc.commission_rate) + '% of ', line = money(BROKER_LINE, cur);
  if (calc.watch_commissions) return 'Set watch by watch';
  return calc.commission_small === null ? p + 'what the watches are worth' : money(calc.commission_small, cur) + ' for a watch under ' + line + ', ' + p + 'the others';
};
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
  STATUSES, ALL_STATUSES, LEGACY_STATUSES, CLOSED, isClosed, chipClass, toneClass, isMoving, needsAttention, avClass, fmtDay, stepOf, NEXT_STATUS,
  ACCEPTED, RECEIVED, INSPECTING, PACKING, IN_ROUTE, DELIVERED, seesInspection, isAwaiting, fmtReceived, OLD_RECEIVED, INSPECTION_TAG, say, STEPS, stepIndex, AWAIT_CONF, CONFIRMED, DECLINED, accState,
  STEP, needsApproval, QUOTE_NONE, QUOTE_SENT, QUOTE_OK, QUOTE_NO, QUOTE_LABEL, quoteLabel, quoteChip, isBillable, priceHeld, courierNote, clientNote, sayYou, sayShared, EXPENSE_KINDS, EXPENSE_KINDS_ALL, DOC_TYPES, stops, PAY_METHODS,
  BROKER_LINE, brokerText, brokerWaiting, quoteRates, quoteFor, quotesOn,
  STD_ACCESSORIES, BRANDS, BRAND_ACCESSORIES, accessoriesFor, CONDITIONS, PAID_FROM, COURIERS, CURRENCIES, ROLE_LABEL, NO_LOGIN, noLogin, userState,
  money, fmtDate, fmtTime, fmtDT, toLocalInput, dur, fileSize, initials, route, icon, code39
};
