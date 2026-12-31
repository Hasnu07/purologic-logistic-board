// Database: schema, unique numbering, and the queries shared by admin and client pages.
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { hashPw } = require('./password');
const F = require('./format');
const C = require('./calc');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const UPLOADS = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

const isNew = !fs.existsSync(path.join(DATA_DIR, 'purologic.db'));
const db = new DatabaseSync(path.join(DATA_DIR, 'purologic.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

// A new version of the board (RELEASE, set by the workflow) first makes a copy of everything typed so far, before it touches the tables.
if (process.env.RELEASE && !isNew) {
  const dir = path.join(DATA_DIR, 'backups'), file = path.join(dir, `before-${process.env.RELEASE.replace(/\W/g, '').slice(0, 12)}.db`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(file)) {
      fs.rmSync(file + '.part', { force: true });
      db.exec(`VACUUM INTO '${(file + '.part').replace(/'/g, "''")}'`);
      fs.renameSync(file + '.part', file);
      const all = fs.readdirSync(dir).filter((f) => /^before-\w+\.db$/.test(f)).map((f) => ({ f, at: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.at - a.at);
      for (const old of all.slice(5)) fs.rmSync(path.join(dir, old.f), { force: true });
    }
  } catch (e) { console.error('No copy was made before this version:', e.message); }
}

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  role TEXT NOT NULL,
  number TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pw_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  must_change INTEGER NOT NULL DEFAULT 0,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_login TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS counters (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shipments (
  id INTEGER PRIMARY KEY,
  shipment_no TEXT NOT NULL UNIQUE,
  watch_no TEXT NOT NULL UNIQUE,
  client_id INTEGER NOT NULL REFERENCES users(id),
  watch TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  serial TEXT NOT NULL DEFAULT '',
  watch_date TEXT NOT NULL DEFAULT '',
  value REAL,
  insurance TEXT NOT NULL DEFAULT '',
  accessories TEXT NOT NULL DEFAULT '[]',
  origin TEXT NOT NULL DEFAULT '',
  destination TEXT NOT NULL DEFAULT '',
  addr_name TEXT NOT NULL DEFAULT '',
  addr_lines TEXT NOT NULL DEFAULT '',
  addr_phone TEXT NOT NULL DEFAULT '',
  addr_note TEXT NOT NULL DEFAULT '',
  collected_at TEXT NOT NULL,
  status TEXT NOT NULL,
  courier TEXT NOT NULL DEFAULT '',
  awb TEXT NOT NULL DEFAULT '',
  cost REAL,
  paid_from TEXT NOT NULL DEFAULT '',
  eta_note TEXT NOT NULL DEFAULT '',
  delivered_at TEXT,
  signed_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS shipments_client ON shipments(client_id);
CREATE TABLE IF NOT EXISTS watches (
  id INTEGER PRIMARY KEY,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  watch_no TEXT NOT NULL UNIQUE,
  watch TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  serial TEXT NOT NULL DEFAULT '',
  watch_date TEXT NOT NULL DEFAULT '',
  value REAL,
  insurance TEXT NOT NULL DEFAULT '',
  accessories TEXT NOT NULL DEFAULT '[]',
  pos INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS watches_shipment ON watches(shipment_id, pos, id);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_shipment ON events(shipment_id);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS docs (
  id INTEGER PRIMARY KEY,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES users(id),
  watch TEXT NOT NULL,
  preferred_at TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS topups (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES users(id),
  amount REAL NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
`);

// Schema upgrades are additive: a column is added only when the live database has not got it yet.
function addColumn(table, col, decl) {
  const has = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);
  if (!has) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${decl}`);
}
addColumn('photos', 'watch_id', 'INTEGER REFERENCES watches(id) ON DELETE SET NULL');
addColumn('requests', 'watches', "TEXT NOT NULL DEFAULT '[]'");
// How the watches reach us: 'collection' = we collect from the client, 'dropoff' = the client sends them to us.
addColumn('requests', 'kind', "TEXT NOT NULL DEFAULT 'collection'");
addColumn('requests', 'contact_name', "TEXT NOT NULL DEFAULT ''");
for (const c of ['d_name', 'd_line1', 'd_line2', 'd_post', 'd_city', 'd_country', 'd_phone']) {
  addColumn('requests', c, "TEXT NOT NULL DEFAULT ''");
}
addColumn('requests', 'total_value', 'REAL');
// A watch's brand picks its accessory list; the condition is what the inspection found.
addColumn('watches', 'brand', "TEXT NOT NULL DEFAULT ''");
addColumn('watches', 'condition', "TEXT NOT NULL DEFAULT ''");
addColumn('watches', 'condition_note', "TEXT NOT NULL DEFAULT ''");
// The shipment a request became, so that deleting the shipment takes the request with it.
addColumn('requests', 'shipment_id', 'INTEGER');
addColumn('requests', 'brand', "TEXT NOT NULL DEFAULT ''");
// A document can be attached to one tracking update. If that update is removed, the document stays on the shipment.
addColumn('docs', 'event_id', 'INTEGER REFERENCES events(id) ON DELETE SET NULL');
// A picture can show one accessory of a watch (its box, its card), named by the accessory's label.
addColumn('photos', 'accessory', "TEXT NOT NULL DEFAULT ''");
// What staff checked on the watch at the inspection, in their own words. The client reads it, never writes it.
addColumn('watches', 'check_note', "TEXT NOT NULL DEFAULT ''");
// Money. Three separate things, kept apart on purpose:
//   charges  - what we bill the client, per watch or for the whole box. The client sees these.
//   expenses - what the shipment cost us (courier invoice, commissions). Admin only, never shown to a client.
//   payments - what the client has actually sent us, and how.
db.exec(`CREATE TABLE IF NOT EXISTS charges (
  id INTEGER PRIMARY KEY,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  watch_id INTEGER REFERENCES watches(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL,
  by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS charges_shipment ON charges(shipment_id);
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  payee TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  filename TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS expenses_shipment ON expenses(shipment_id);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shipment_id INTEGER REFERENCES shipments(id) ON DELETE SET NULL,
  amount REAL NOT NULL,
  method TEXT NOT NULL DEFAULT '',
  reference TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  received_at TEXT NOT NULL,
  by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS payments_client ON payments(client_id);
CREATE TABLE IF NOT EXISTS discounts (
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  PRIMARY KEY (client_id, shipment_id)
);`);
// Two declared values. `value` is what the client declared and is all they ever see.
// `admin_value` is what we declare for the shipment itself, and is ours alone.
addColumn('watches', 'admin_value', 'REAL');
// Our own stock number for a watch (the one on the tag and in the stock book), beside the board's watch number.
addColumn('watches', 'stock_no', "TEXT NOT NULL DEFAULT ''");
// A shipment can pass through a place on the way: Dubai, via Belgium, to Germany. And it can carry our own reference.
addColumn('shipments', 'via', "TEXT NOT NULL DEFAULT ''");
// One shipment can carry watches of several clients, going to different places. A watch with no owner of its
// own belongs to the shipment's client, and one with no destination of its own goes where the shipment goes.
addColumn('watches', 'client_id', 'INTEGER REFERENCES users(id) ON DELETE SET NULL');
addColumn('watches', 'destination', "TEXT NOT NULL DEFAULT ''");
addColumn('shipments', 'ext_ref', "TEXT NOT NULL DEFAULT ''");
// A cost we paid: the invoice number on it, whether it is paid yet, and when.
addColumn('expenses', 'invoice_no', "TEXT NOT NULL DEFAULT ''");
addColumn('expenses', 'paid', 'INTEGER NOT NULL DEFAULT 0');
addColumn('expenses', 'paid_at', 'TEXT');
addColumn('expenses', 'spent_on', 'TEXT');
// A cost can be typed in the currency of its invoice. `amount` is always its worth in the board's own currency,
// so every total keeps adding up; `amount_orig` and `currency` keep what was typed.
addColumn('expenses', 'currency', "TEXT NOT NULL DEFAULT ''");
addColumn('expenses', 'amount_orig', 'REAL');
// What the client is charged for this watch. Set by us, usually not what the shipment cost us.
addColumn('watches', 'price', 'REAL');
// One more line on the price, covering the whole box rather than any one watch.
addColumn('shipments', 'price_extra', 'REAL');
addColumn('shipments', 'price_extra_label', "TEXT NOT NULL DEFAULT ''");
// The approval the client gives on the costs, before we pack the shipment.
addColumn('shipments', 'quote_status', "TEXT NOT NULL DEFAULT 'none'");
addColumn('shipments', 'quote_sent_at', 'TEXT');
addColumn('shipments', 'quote_decided_at', 'TEXT');
addColumn('shipments', 'quote_note', "TEXT NOT NULL DEFAULT ''");
addColumn('shipments', 'quote_by', "TEXT NOT NULL DEFAULT ''");
addColumn('shipments', 'leg1_usd', 'REAL');
addColumn('shipments', 'commission_rate', 'REAL');
// The broker's commission of one watch when it differs from the rest of the shipment: its own rate, or a fixed amount
// in the board's currency. Both empty follows shipments.commission_rate, and that empty follows `commission_rate_default`.
addColumn('watches', 'commission_rate', 'REAL');
addColumn('watches', 'commission_fixed', 'REAL');
// The fixed amount for every watch under C.BROKER_LINE on the shipment. Empty: not typed yet, those watches are counted by percentage.
addColumn('shipments', 'commission_small', 'REAL');

addColumn('expenses', 'leg_id', 'INTEGER REFERENCES legs(id) ON DELETE SET NULL');
addColumn('expenses', 'watch_id', 'INTEGER REFERENCES watches(id) ON DELETE SET NULL');
addColumn('expenses', 'invoice_id', 'INTEGER REFERENCES invoices(id) ON DELETE SET NULL');
addColumn('expenses', 'fx_rate', 'REAL');
addColumn('expenses', 'category', "TEXT NOT NULL DEFAULT 'other'");
addColumn('expenses', 'destination', "TEXT NOT NULL DEFAULT ''");
addColumn('expenses', 'calc_type', "TEXT NOT NULL DEFAULT 'fixed'");
addColumn('expenses', 'rate_value', 'REAL');

addColumn('docs', 'watch_id', 'INTEGER REFERENCES watches(id) ON DELETE SET NULL');
addColumn('docs', 'leg_id', 'INTEGER REFERENCES legs(id) ON DELETE SET NULL');
addColumn('docs', 'invoice_id', 'INTEGER REFERENCES invoices(id) ON DELETE SET NULL');
addColumn('docs', 'doc_type', "TEXT NOT NULL DEFAULT 'Other'");
// A paper only our own team can open. Clients are never told it is there.
addColumn('docs', 'internal', 'INTEGER NOT NULL DEFAULT 0');

// Emails. An update is told to a client once: `mailed` is set when that was done, or when it needed none. `quote_mailed`
// is the time stamp of the last price they were told about. `lang` is the language of a client's pages, empty is English.
addColumn('events', 'mailed', 'INTEGER NOT NULL DEFAULT 0');
addColumn('shipments', 'quote_mailed', "TEXT NOT NULL DEFAULT ''");
addColumn('users', 'lang', "TEXT NOT NULL DEFAULT ''");
addColumn('users', 'mail_ok', 'INTEGER NOT NULL DEFAULT 1');
addColumn('users', 'digest', 'INTEGER NOT NULL DEFAULT 0');
// A client's terms: what we add to our cost (`low`, and `high` when their watches on one shipment are worth `lim` or more) and
// the discount they get (`off`). Each is a percentage ('pct') or an amount ('fix'); empty is not set. A shipment keeps a copy
// (shipment_terms), so a change on the client does not touch the shipments they already have.
const TERM_COLS = ['low', 'low_kind', 'high', 'high_kind', 'lim', 'off', 'off_kind'];
for (const c of TERM_COLS) addColumn('users', 't_' + c, c.endsWith('_kind') ? "TEXT NOT NULL DEFAULT 'pct'" : 'REAL');
db.exec(`CREATE TABLE IF NOT EXISTS shipment_terms (
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  low REAL, low_kind TEXT NOT NULL DEFAULT 'pct', high REAL, high_kind TEXT NOT NULL DEFAULT 'pct', lim REAL,
  off REAL, off_kind TEXT NOT NULL DEFAULT 'pct',
  PRIMARY KEY (shipment_id, client_id)
);
CREATE TABLE IF NOT EXISTS terms_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  was TEXT NOT NULL DEFAULT '', became TEXT NOT NULL DEFAULT '', by_name TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);`);
// When the work on a shipment was finalized and when it was opened again, with the reason. For admins; a client is never told why.
db.exec(`CREATE TABLE IF NOT EXISTS finals_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  what TEXT NOT NULL, amount REAL, reason TEXT NOT NULL DEFAULT '', by_name TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);`);
// The other way round of both broker rates: a percentage for the cheaper watches, an amount for the dearer ones, and the limit between them (empty: C.BROKER_LINE).
addColumn('shipments', 'commission_small_rate', 'REAL');
addColumn('shipments', 'commission_big', 'REAL');
addColumn('shipments', 'broker_line', 'REAL');
// What is added to our cost with `markup`: a percentage of the value ('pct') or an amount for each watch ('fix').
addColumn('shipments', 'markup_kind', "TEXT NOT NULL DEFAULT 'pct'");
// A discount typed as a percentage keeps it here and follows the price; `amount` is then not used.
addColumn('discounts', 'rate', 'REAL');
// Who changed which rate, from what to what. Without a shipment it is the default in the settings.
db.exec(`CREATE TABLE IF NOT EXISTS rate_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_id INTEGER REFERENCES shipments(id) ON DELETE CASCADE,
  what TEXT NOT NULL, was TEXT NOT NULL DEFAULT '', became TEXT NOT NULL DEFAULT '', by_name TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS watch_discounts (
  watch_id INTEGER PRIMARY KEY REFERENCES watches(id) ON DELETE CASCADE,
  amount REAL NOT NULL, kind TEXT NOT NULL DEFAULT 'fix', note TEXT NOT NULL DEFAULT '', by_name TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);`);
// The last cents of a client's bill let go: not a discount. And the draft prices a client already paid on, which stand still.
db.exec(`CREATE TABLE IF NOT EXISTS write_offs (
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  amount REAL NOT NULL, by_name TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, PRIMARY KEY (client_id, shipment_id)
);
CREATE TABLE IF NOT EXISTS price_holds (
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL, PRIMARY KEY (client_id, shipment_id)
);`);
db.exec(`CREATE TABLE IF NOT EXISTS mails (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  subject TEXT NOT NULL,
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS resets (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bills (
  id INTEGER PRIMARY KEY,
  bill_no TEXT NOT NULL UNIQUE,
  client_id INTEGER NOT NULL REFERENCES users(id),
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  total REAL NOT NULL,
  currency TEXT NOT NULL,
  void INTEGER NOT NULL DEFAULT 0,
  by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS bills_client ON bills(client_id);`);

// Files kept with one cost of a shipment, as many as needed. `item` names the cost: leg1, commission, leg:ID, invoice:ID or
// expense:ID. Admin only, like the costs themselves.
db.exec(`CREATE TABLE IF NOT EXISTS cost_files (
  id INTEGER PRIMARY KEY,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  item TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  filename TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cost_files_ship ON cost_files(shipment_id);
CREATE TABLE IF NOT EXISTS cost_marks (
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  item TEXT NOT NULL,
  paid INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT,
  PRIMARY KEY (shipment_id, item)
);`);

db.exec(`CREATE TABLE IF NOT EXISTS legs (
  id INTEGER PRIMARY KEY,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  pos INTEGER NOT NULL DEFAULT 1,
  from_loc TEXT NOT NULL DEFAULT '',
  to_loc TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT '',
  carrier_or_person TEXT NOT NULL DEFAULT '',
  awb TEXT NOT NULL DEFAULT '',
  amount_orig REAL,
  currency TEXT NOT NULL DEFAULT 'USD',
  fx_rate REAL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS legs_shipment ON legs(shipment_id, pos, id);
CREATE TABLE IF NOT EXISTS leg_watches (
  leg_id INTEGER NOT NULL REFERENCES legs(id) ON DELETE CASCADE,
  watch_id INTEGER NOT NULL REFERENCES watches(id) ON DELETE CASCADE,
  PRIMARY KEY (leg_id, watch_id)
);
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  invoice_no TEXT NOT NULL DEFAULT '',
  issuer TEXT NOT NULL DEFAULT '',
  consignee TEXT NOT NULL DEFAULT '',
  inv_date TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'EUR',
  fx_rate REAL,
  declared_total REAL NOT NULL DEFAULT 0,
  filename TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS invoices_shipment ON invoices(shipment_id);
CREATE TABLE IF NOT EXISTS invoice_lines (
  id INTEGER PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL DEFAULT '',
  amount_orig REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT '',
  fx_rate REAL,
  category TEXT NOT NULL DEFAULT 'import',
  destination TEXT NOT NULL DEFAULT '',
  leg_id INTEGER REFERENCES legs(id) ON DELETE SET NULL,
  watch_id INTEGER REFERENCES watches(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS invoice_lines_inv ON invoice_lines(invoice_id);`);

db.exec(`CREATE TABLE IF NOT EXISTS request_photos (
  id INTEGER PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  pos INTEGER NOT NULL DEFAULT 0,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS request_photos_req ON request_photos(request_id, pos);`);

// Locked: the charges are final. Only then does a client see what they pay. `markup` is the percentage of a watch's value the
// client pays on top of the cost; empty means the prices are typed by hand.
addColumn('shipments', 'locked', 'INTEGER NOT NULL DEFAULT 0');
addColumn('shipments', 'locked_at', 'TEXT');
addColumn('shipments', 'locked_by', "TEXT NOT NULL DEFAULT ''");
addColumn('shipments', 'markup', 'REAL');
// A client counts their own shipments from 1 and never sees our number.
db.exec(`CREATE TABLE IF NOT EXISTS client_numbers (
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  PRIMARY KEY (client_id, shipment_id), UNIQUE (client_id, n)
)`);

// Every shipment made before watches had their own table keeps its watch, as the first one on the shipment.
db.exec(`INSERT INTO watches(shipment_id, watch_no, watch, reference, serial, watch_date, value, insurance, accessories, pos, created_at)
  SELECT s.id, s.watch_no, s.watch, s.reference, s.serial, s.watch_date, s.value, s.insurance, s.accessories, 0, s.created_at
  FROM shipments s WHERE NOT EXISTS (SELECT 1 FROM watches w WHERE w.shipment_id = s.id)`);

// ---- upgrades of old rows, done once ----
// Each of these moved rows written by an older version into the shape used now. They run once for a database and
// never again: the number of the last one done is kept in the database file itself (user_version).
// They used to run at every start, over rows written since. A price set per watch was then read as an old cost with
// no line of its own, and the whole total was added again as a line for the whole box: the client's price doubled
// the next time the server started. A start must never change a price, so each statement also says exactly which
// old rows it is for.
if (db.prepare('PRAGMA user_version').get().user_version < 1) {
  db.exec('BEGIN IMMEDIATE');
  try {
    // A cost entered before charges existed becomes the shipment's one charge line. Only where nothing prices the
    // shipment yet: no price on a watch, no line for the box.
    db.exec(`INSERT INTO charges(shipment_id, watch_id, label, amount, by_name, created_at)
      SELECT s.id, NULL, 'Shipping', s.cost, '', s.created_at FROM shipments s
      WHERE s.cost IS NOT NULL AND s.price_extra IS NULL
        AND NOT EXISTS (SELECT 1 FROM charges c WHERE c.shipment_id = s.id)
        AND NOT EXISTS (SELECT 1 FROM watches w WHERE w.shipment_id = s.id AND w.price IS NOT NULL)`);
    // Shipments that were already packed or on their way when approvals arrived are not sent back for one.
    db.exec(`UPDATE shipments SET quote_status = 'accepted', quote_decided_at = COALESCE(quote_decided_at, created_at),
      quote_by = CASE WHEN quote_by = '' THEN 'Approved before this was asked for' ELSE quote_by END
      WHERE quote_status = 'none' AND status IN ('Packing/Creating shipment', 'In route to delivery address', 'Delivered',
        'Packed', 'Handed to courier', 'In transit', 'Customs hold', 'Out for delivery', 'Returned to sender')`);
    // Before the price was separate from our costs, a charge line was both. Each one becomes the client's price:
    // the line for the box first, and only on a shipment where no watch has a price of its own; then each watch's.
    db.exec(`UPDATE shipments SET price_extra = (SELECT SUM(c.amount) FROM charges c WHERE c.shipment_id = shipments.id AND c.watch_id IS NULL)
      WHERE price_extra IS NULL AND EXISTS (SELECT 1 FROM charges c WHERE c.shipment_id = shipments.id AND c.watch_id IS NULL)
        AND NOT EXISTS (SELECT 1 FROM watches w WHERE w.shipment_id = shipments.id AND w.price IS NOT NULL);
    UPDATE watches SET price = (SELECT SUM(c.amount) FROM charges c WHERE c.watch_id = watches.id)
      WHERE price IS NULL AND EXISTS (SELECT 1 FROM charges c WHERE c.watch_id = watches.id);
    UPDATE shipments SET price_extra_label = 'For the whole shipment' WHERE price_extra IS NOT NULL AND price_extra_label = '';`);
    db.exec('PRAGMA user_version = 1');
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// Prices became visible only on a locked shipment. What a client could already see or already owed is locked, so no account changes.
if (db.prepare('PRAGMA user_version').get().user_version < 2) {
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const s of db.prepare('SELECT id, status, quote_status FROM shipments WHERE cost IS NOT NULL').all()) {
      if (!F.heldBeforeLocks(s)) db.prepare("UPDATE shipments SET locked = 1, locked_at = ?, locked_by = 'the update' WHERE id = ?").run(new Date().toISOString(), s.id);
    }
    db.exec('PRAGMA user_version = 2');
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// An amount for the broker typed on a watch used to be ignored from the limit up. Now it always counts, so the ignored ones go: no cost changes.
if (db.prepare('PRAGMA user_version').get().user_version < 3) {
  db.exec(`BEGIN IMMEDIATE; UPDATE watches SET commission_fixed = NULL WHERE commission_fixed IS NOT NULL AND COALESCE(value, 0) >= ${C.BROKER_LINE}; PRAGMA user_version = 3; COMMIT;`);
}

const now = () => new Date().toISOString();
// Changes whenever anything was written, so an answer worked out from the tables can be kept until then.
// Work that was taken back again counts too: the count of changes does not go back with it.
let undone = 0;
const stamp = () => undone + '/' + db.prepare('SELECT total_changes() n').get().n + '/' + db.prepare('PRAGMA data_version').get().data_version;

// One transaction at a time. A piece of work that is already inside one simply joins it, so the whole
// thing is saved together or not at all.
let txOpen = false;
function tx(fn) {
  if (txOpen) return fn();
  db.exec('BEGIN IMMEDIATE');
  txOpen = true;
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK'); undone++;
    throw e;
  } finally {
    txOpen = false;
  }
}

// ---- settings ----
const DEFAULTS = {
  // The rates a client's quotation is worked out from, before anything is inspected.
  quote_base: '0', quote_per_watch: '0', quote_pct: '0', quote_min: '0',
  quote_note: 'This is an estimate from the values you entered. We confirm the cost after the watches are inspected.',
  // The names offered when putting a cost on a shipment. Editable on the Money screen.
  cost_labels: 'Freight, Insurance, Customs and duties, Packing, Collection, Handling',
  company_name: 'PuroLogic',
  prefix_client: 'CL-',
  prefix_watch: 'WT-',
  prefix_shipment: 'SH-',
  prefix_bill: 'INV-',
  // How many digits a shipment number has: 4 gives SH-0001, 3 gives SHP-001.
  pad_shipment: '4',
  currency: 'USD',
  fx_eur_to_usd: '1.07',
  commission_rate_default: '0.009',
  commission_small_default: '', // the fixed amount a new shipment starts with
  commission_small_rate_default: '', commission_big_default: '', broker_line: '40000', // the same two the other way round, and the limit between them
  big_limit_default: '', // from which value of their watches a client's rate for big shipments counts, when the client has no limit of their own
  markup_kind_default: 'pct',
  markup_default: '', // the percentage of a watch's value a new shipment starts with; empty: prices are typed by hand
  // The client the company's own watches sit under (its id), once there is one.
  own_client: '',
  // What one unit of each currency is worth in the board's currency. Changed on the Costs tab.
  rates: JSON.stringify({ USD: 1, AED: 0.272294, EUR: 1.082575, GBP: 1.297845, CHF: 1.178222, HKD: 0.128 }),
  sender_address: '',
  bill_note: '', // how to pay, printed at the bottom of an invoice
  // Emails go out only when a sending service is set up (src/mail.js) and an admin switched them on here.
  mail_on: '0', site_url: '', digest_day: '',
  backup_taken: '', // when a copy was last downloaded, and by whom
  receiving_address: 'Recipient: Ummay Abbas\nBuilding: Grand Address\nApartment: 3902, Creek Harbour, Tower 1\nCity/Country: Dubai/UAE'
};
function getSettings() {
  const out = { ...DEFAULTS };
  for (const row of db.prepare('SELECT key, value FROM settings').all()) out[row.key] = row.value;
  return out;
}
function setSetting(key, value) {
  if (!(key in DEFAULTS)) return;
  db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

// ---- unique numbering: issued from a counter that only ever goes up, so numbers are never reused ----
const PAD = { client: 4, watch: 5, shipment: 4, bill: 4, admin: 2, staff: 2, courier: 2 };
const FIXED_PREFIX = { admin: 'AD-', staff: 'ST-', courier: 'CR-' };
function formatNumber(kind, n) {
  const prefix = FIXED_PREFIX[kind] || getSettings()['prefix_' + kind];
  const width = Number(getSettings()['pad_' + kind]) || PAD[kind];
  return prefix + String(n).padStart(width, '0');
}
function nextNumber(kind) {
  db.prepare('INSERT INTO counters(key, value) VALUES(?, 1) ON CONFLICT(key) DO UPDATE SET value = value + 1').run(kind);
  return formatNumber(kind, db.prepare('SELECT value FROM counters WHERE key = ?').get(kind).value);
}
function numbering() {
  const out = {};
  for (const kind of ['client', 'watch', 'shipment']) {
    const row = db.prepare('SELECT value FROM counters WHERE key = ?').get(kind);
    const issued = row ? row.value : 0;
    out[kind] = { issued, next: formatNumber(kind, issued + 1) };
  }
  return out;
}

// ---- users ----
function createUser({ role, name, email, password, mustChange = false, phone = '', address = '', city = '' }) {
  return tx(() => {
    const number = nextNumber(role);
    const info = db.prepare(
      'INSERT INTO users(role, number, name, email, pw_hash, must_change, phone, address, city, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)'
    ).run(role, number, name, email, hashPw(password), mustChange ? 1 : 0, phone, address, city, now());
    return db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  });
}
const getUser = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
const userCount = () => db.prepare('SELECT COUNT(*) n FROM users').get().n;

// A client kept by name only. They get their number straight away and no sign-in: the email column has to hold
// something unique, so it holds a made-up address no mail can reach, and the password is thrown away.
// An email typed on their page later turns this into an ordinary account.
function addClientByName(name, { city = '', phone = '', address = '' } = {}) {
  return tx(() => {
    const u = createUser({ role: 'client', name: String(name).trim().replace(/\s+/g, ' '), email: `no-sign-in-${crypto.randomBytes(8).toString('hex')}@clients.invalid`,
      password: crypto.randomBytes(24).toString('hex'), city, phone, address });
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(F.NO_LOGIN, u.id);
    return getUser(u.id);
  });
}
// Clients with exactly this name, however it is capitalised or spaced.
const plainName = (x) => String(x || '').trim().replace(/\s+/g, ' ').toLowerCase();
const clientsNamed = (name) => db.prepare("SELECT * FROM users WHERE role = 'client' ORDER BY id").all().filter((u) => plainName(u.name) === plainName(name));
// The company's own watches sit under one client of their own, made the first time it is needed.
// It is found again by its id, so it can be renamed like any other client.
function ownClient() {
  return tx(() => {
    const id = Number(getSettings().own_client) || 0;
    let u = id ? db.prepare("SELECT * FROM users WHERE id = ? AND role = 'client'").get(id) : null;
    if (!u) { u = addClientByName('Own watches'); setSetting('own_client', u.id); }
    return u;
  });
}

// ---- shipments ----
// A shipment carries one or more watches. Each watch keeps its own number for life; the shipment
// has one number for the whole box. The watch columns on `shipments` mirror the first watch so
// that a shipment row still reads on its own.
const EMPTY_WATCH = { stock_no: '', brand: '', watch: '', reference: '', serial: '', watch_date: '', value: null, insurance: '', accessories: [], condition: '', condition_note: '' };

function insertWatch(shipmentId, w, pos) {
  db.prepare(`INSERT INTO watches(shipment_id, watch_no, client_id, destination, stock_no, brand, watch, reference, serial, watch_date, value, admin_value, insurance, accessories,
      condition, condition_note, pos, created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    shipmentId, nextNumber('watch'), w.client_id || null, (w.destination || '').trim(), w.stock_no || '', w.brand || '', w.watch, w.reference || '', w.serial || '', w.watch_date || '',
    w.value ?? null, w.admin_value ?? null, w.insurance || '', JSON.stringify(w.accessories || []), w.condition || '', w.condition_note || '', pos, now());
}

function updateWatch(id, w, pos) {
  // The form only knows ticked or not. Keep what the client said they sent, and whether we had already checked the item.
  const old = db.prepare('SELECT accessories FROM watches WHERE id = ?').get(id);
  const prev = new Map(parseAcc(old && old.accessories).map((a) => [a.label, a]));
  const accessories = (w.accessories || []).map((a) => {
    const p = prev.get(a.label);
    const out = { label: a.label, ok: !!a.ok, checked: !!a.ok || !!(p && (p.checked || p.ok)) };
    if (p && p.sent !== undefined) out.sent = p.sent;
    return out;
  });
  db.prepare(`UPDATE watches SET client_id=?, destination=?, stock_no=?, brand=?, watch=?, reference=?, serial=?, watch_date=?, value=?, admin_value=?, insurance=?, accessories=?,
      condition=?, condition_note=?, pos=? WHERE id=?`)
    .run(w.client_id || null, (w.destination || '').trim(), w.stock_no || '', w.brand || '', w.watch, w.reference || '', w.serial || '', w.watch_date || '', w.value ?? null, w.admin_value ?? null,
      w.insurance || '', JSON.stringify(accessories), w.condition || '', w.condition_note || '', pos, id);
}

// Keeps the shipment row in step with its watches: first watch on the row, declared value the total.
function syncShipmentWatches(shipmentId) {
  const rows = db.prepare('SELECT * FROM watches WHERE shipment_id = ? ORDER BY pos, id').all(shipmentId);
  if (!rows.length) return;
  const total = rows.reduce((a, w) => a + (w.value || 0), 0);
  db.prepare('UPDATE shipments SET watch_no=?, watch=?, reference=?, serial=?, watch_date=?, value=?, insurance=?, accessories=? WHERE id=?')
    .run(rows[0].watch_no, rows[0].watch, rows[0].reference, rows[0].serial, rows[0].watch_date,
      rows.some((w) => w.value !== null) ? total : null, rows[0].insurance, rows[0].accessories, shipmentId);
}

// Applies the watch list from a form: rows with an id are kept (their number never changes),
// rows without one are new, and anything left out is removed from the shipment.
function saveShipmentWatches(shipmentId, watches) {
  const existing = db.prepare('SELECT id FROM watches WHERE shipment_id = ?').all(shipmentId).map((w) => w.id);
  const kept = new Set();
  watches.forEach((w, i) => {
    if (w.id && existing.includes(w.id)) { updateWatch(w.id, w, i); kept.add(w.id); }
    else insertWatch(shipmentId, w, i);
  });
  for (const id of existing) if (!kept.has(id)) db.prepare('DELETE FROM watches WHERE id = ?').run(id);
  syncShipmentWatches(shipmentId);
}

function createShipment(d, byName, at) {
  return tx(() => {
    const client = getUser(d.client_id);
    // Opened before the watches are here: it starts as an accepted request, dated now, and becomes Received when they arrive.
    const first = d.awaiting ? F.ACCEPTED : F.RECEIVED;
    const collectedAt = d.awaiting ? (at || now()) : (d.collected_at || at || now());
    // A caller may still pass a single watch as flat fields; it becomes the shipment's one watch.
    const watches = (d.watches && d.watches.length ? d.watches : [{
      brand: d.brand, watch: d.watch, reference: d.reference, serial: d.serial, watch_date: d.watch_date,
      value: d.value, admin_value: d.admin_value, insurance: d.insurance, accessories: d.accessories || [],
      condition: d.condition, condition_note: d.condition_note
    }]);
    const info = db.prepare(`INSERT INTO shipments
      (shipment_no, watch_no, client_id, watch, reference, serial, watch_date, value, insurance, accessories,
       origin, destination, addr_name, addr_lines, addr_phone, addr_note, collected_at, status, eta_note, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      nextNumber('shipment'), 'pending', client.id, watches[0].watch, '', '', '',
      null, '', '[]',
      d.origin || '', d.destination || '',
      d.addr_name || client.name, d.addr_lines || client.address, d.addr_phone || client.phone, d.addr_note || '',
      collectedAt, first, d.eta_note || '', now());
    const id = Number(info.lastInsertRowid), set = getSettings();
    setBroker(id, brokerDefaults(set));
    if (set.markup_default !== '') db.prepare('UPDATE shipments SET markup = ?, markup_kind = ? WHERE id = ?').run(Number(set.markup_default), set.markup_kind_default, id);
    watches.forEach((w, i) => insertWatch(id, w, i));
    syncShipmentWatches(id);
    db.prepare('INSERT INTO events(shipment_id, status, location, note, by_name, created_at) VALUES(?,?,?,?,?,?)')
      .run(id, first, d.awaiting ? '' : (d.collected_from || d.origin || ''), d.collected_note || '', byName, collectedAt);
    return id;
  });
}

function addEvent(shipmentId, { status, location = '', note = '', signed_by = '' }, byName, at) {
  const when = at || now();
  return tx(() => {
    const info = db.prepare('INSERT INTO events(shipment_id, status, location, note, by_name, created_at) VALUES(?,?,?,?,?,?)')
      .run(shipmentId, status, location, note, byName, when);
    const was = db.prepare('SELECT status FROM shipments WHERE id = ?').get(shipmentId);
    db.prepare('UPDATE shipments SET status = ?, delivered_at = ?, signed_by = ? WHERE id = ?')
      .run(status, status === 'Delivered' ? when : null, status === 'Delivered' ? signed_by : '', shipmentId);
    // The watches have arrived: this is the moment the shipment was received.
    if (was && F.isAwaiting(was.status) && !F.isAwaiting(status)) db.prepare('UPDATE shipments SET collected_at = ? WHERE id = ?').run(when, shipmentId);
    return Number(info.lastInsertRowid);
  });
}

// Removes the latest update (posted by mistake) and puts the shipment back on the one before it.
function undoLastEvent(shipmentId) {
  return tx(() => {
    const evs = db.prepare('SELECT * FROM events WHERE shipment_id = ? ORDER BY created_at DESC, id DESC LIMIT 2').all(shipmentId);
    if (evs.length < 2) return false;
    // A signature or a picture of the handover belongs to that update alone and goes with it. Other files stay with the shipment.
    const files = db.prepare('SELECT filename FROM docs WHERE event_id = ? AND doc_type = ?').all(evs[0].id, F.PROOF).map((d) => d.filename);
    db.prepare('DELETE FROM docs WHERE event_id = ? AND doc_type = ?').run(evs[0].id, F.PROOF);
    db.prepare('DELETE FROM events WHERE id = ?').run(evs[0].id);
    const prev = evs[1];
    db.prepare('UPDATE shipments SET status = ?, delivered_at = ?, signed_by = ? WHERE id = ?')
      .run(prev.status, prev.status === 'Delivered' ? prev.created_at : null, '', shipmentId);
    return { files };
  });
}

const SHIP_SELECT = `SELECT s.*, u.name AS client_name, u.number AS client_no, u.city AS client_city,
  (SELECT location FROM events e WHERE e.shipment_id = s.id ORDER BY e.created_at DESC, e.id DESC LIMIT 1) AS last_location,
  (SELECT COUNT(*) FROM photos p WHERE p.shipment_id = s.id) AS photo_count,
  (SELECT COUNT(*) FROM watches w WHERE w.shipment_id = s.id) AS watch_count,
  (SELECT GROUP_CONCAT(x.watch_no, ', ') FROM (SELECT watch_no FROM watches WHERE shipment_id = s.id ORDER BY pos, id) x) AS watch_nos,
  (SELECT GROUP_CONCAT(y.d, ', ') FROM (SELECT DISTINCT COALESCE(NULLIF(TRIM(w.destination), ''), s.destination) AS d FROM watches w WHERE w.shipment_id = s.id) y WHERE y.d <> '') AS goes
  FROM shipments s JOIN users u ON u.id = s.client_id`;

// `watch` and `watch_no` on a shipment row are the first watch. These two read well when there are several.
function label(row) {
  const extra = (row.watch_count || 1) - 1;
  row.watch_label = extra > 0 ? `${row.watch} + ${extra} more` : row.watch;
  row.watch_no_label = extra > 0 ? `${row.watch_no} +${extra}` : row.watch_no;
  return row;
}

function listShipments({ q = '', clientId = null } = {}) {
  const where = [];
  const args = [];
  // A client's shipments: the ones opened for them, and any that carries a watch of theirs.
  if (clientId) { where.push('(s.client_id = ? OR EXISTS (SELECT 1 FROM watches cw WHERE cw.shipment_id = s.id AND cw.client_id = ?))'); args.push(clientId, clientId); }
  if (q && clientId) {
    // Asked for one client, a search answers only for that client's own watches: never for another client's watch
    // on the same shipment, another client's name, or our own stock numbers and references.
    const like = '%' + q.replace(/[%_]/g, '') + '%';
    clientNumbers();
    where.push(`(EXISTS (SELECT 1 FROM client_numbers cn WHERE cn.shipment_id = s.id AND cn.client_id = ? AND 'shipment ' || cn.n LIKE ?) OR EXISTS
      (SELECT 1 FROM watches w WHERE w.shipment_id = s.id AND COALESCE(w.client_id, s.client_id) = ? AND
        (w.watch_no LIKE ? OR w.serial LIKE ? OR w.reference LIKE ? OR w.watch LIKE ?)))`);
    args.push(clientId, like, clientId, like, like, like, like);
  } else if (q) {
    const like = '%' + q.replace(/[%_]/g, '') + '%';
    // "Alvarez shipment 2" is the number that client sees; "shipment 2" alone finds every client's second one.
    const own = /^(.*?)\s*\bshipment\s*#?\s*(\d{1,6})$/i.exec(q.trim());
    clientNumbers();
    where.push(`(s.shipment_no LIKE ? OR u.number LIKE ? OR u.name LIKE ? OR EXISTS
      (SELECT 1 FROM watches w LEFT JOIN users o ON o.id = w.client_id WHERE w.shipment_id = s.id AND
        (w.watch_no LIKE ? OR w.serial LIKE ? OR w.reference LIKE ? OR w.brand || ' ' || w.watch LIKE ? OR w.stock_no LIKE ? OR o.name LIKE ? OR o.number LIKE ?)) OR s.ext_ref LIKE ?
      ${own ? "OR EXISTS (SELECT 1 FROM client_numbers cn JOIN users cu ON cu.id = cn.client_id WHERE cn.shipment_id = s.id AND cn.n = ? AND (cu.name LIKE ? OR cu.number LIKE ?))" : ''})`);
    args.push(like, like, like, like, like, like, like, like, like, like, like);
    if (own) { const name = '%' + own[1].replace(/[%_]/g, '').replace(/['’]s$/, '').trim() + '%'; args.push(Number(own[2]), name, name); }
  }
  const sql = SHIP_SELECT + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY s.collected_at DESC, s.id DESC';
  return db.prepare(sql).all(...args).map(label);
}

// Every watch on its own row, for the Watches screen and the CSV export.
function listWatches({ q = '', clientId = null } = {}) {
  const ships = listShipments({ q, clientId });
  const byId = new Map(ships.map((s) => [s.id, s]));
  if (!ships.length) return [];
  const rows = db.prepare(`SELECT w.*, o.name AS o_name, o.number AS o_no, o.city AS o_city FROM watches w LEFT JOIN users o ON o.id = w.client_id
    WHERE w.shipment_id IN (${ships.map(() => '?').join(',')}) ORDER BY w.pos, w.id`).all(...ships.map((s) => s.id));
  return rows.map((w) => {
    const s = byId.get(w.shipment_id);
    // The watch's own owner and destination win over the shipment's.
    return { ...s, ...w, id: s.id, watch_row_id: w.id, created_at: s.created_at, pos: w.pos,
      client_id: w.client_id || s.client_id, client_name: w.o_name || s.client_name, client_no: w.o_no || s.client_no,
      client_city: w.client_id ? (w.o_city || '') : s.client_city, destination: (w.destination || '').trim() || s.destination };
  }).filter((w) => !clientId || w.client_id === clientId).sort((a, b) => b.collected_at.localeCompare(a.collected_at) || a.pos - b.pos);
}

// Collection requests sent in by clients and not yet handled.
function openRequests(clientId = null) {
  return db.prepare(`SELECT r.*, u.name AS client_name, u.number AS client_no FROM requests r JOIN users u ON u.id = r.client_id
    WHERE r.status = 'open' ${clientId ? 'AND r.client_id = ?' : ''} ORDER BY r.preferred_at`).all(...(clientId ? [clientId] : []))
    .map(readRequest);
}

// A request's watches were plain names at first and are full records now; both read the same way here.
function readRequest(rq) {
  const raw = parseAcc(rq.watches);
  rq.watch_items = (raw.length ? raw : [rq.watch].filter(Boolean))
    .map((w) => (typeof w === 'string' ? { brand: '', watch: w, reference: '', serial: '', watch_date: '', value: null } : w))
    .filter((w) => w.watch);
  rq.watch_list = rq.watch_items.map((w) => w.watch);
  rq.watch_label = rq.watch_list.length > 1 ? `${rq.watch_list[0]} + ${rq.watch_list.length - 1} more` : (rq.watch_list[0] || rq.watch);
  rq.declared = rq.total_value !== null && rq.total_value !== undefined
    ? rq.total_value
    : (rq.watch_items.some((w) => w.value !== null) ? rq.watch_items.reduce((a, w) => a + (Number(w.value) || 0), 0) : null);
  rq.photos = db.prepare('SELECT * FROM request_photos WHERE request_id = ? ORDER BY pos, id').all(rq.id);
  // The structured delivery address, as the printed label will read.
  rq.delivery_lines = [rq.d_line1, rq.d_line2, [rq.d_post, rq.d_city].filter(Boolean).join(' '), rq.d_country].filter(Boolean);
  return rq;
}

// Every request a client has sent, newest first, whatever became of it.
function requestsFor({ clientId = null, status = null } = {}) {
  const where = [];
  const args = [];
  if (clientId) { where.push('r.client_id = ?'); args.push(clientId); }
  if (status) { where.push('r.status = ?'); args.push(status); }
  return db.prepare(`SELECT r.*, u.name AS client_name, u.number AS client_no FROM requests r JOIN users u ON u.id = r.client_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY r.created_at DESC, r.id DESC`).all(...args).map(readRequest);
}

function getRequest(id) {
  const rq = db.prepare('SELECT r.*, u.name AS client_name, u.number AS client_no FROM requests r JOIN users u ON u.id = r.client_id WHERE r.id = ?').get(id);
  return rq ? readRequest(rq) : null;
}

function parseAcc(text) {
  try { const a = JSON.parse(text); return Array.isArray(a) ? a : []; } catch { return []; }
}

// Each watch comes back with who owns it and where it goes, worked out from its own fields or the shipment's.
function watchesOf(shipmentId) {
  const sh = db.prepare('SELECT s.client_id, s.destination, u.name, u.number FROM shipments s LEFT JOIN users u ON u.id = s.client_id WHERE s.id = ?').get(shipmentId) || {};
  return db.prepare(`SELECT w.*, o.name AS o_name, o.number AS o_no FROM watches w LEFT JOIN users o ON o.id = w.client_id
    WHERE w.shipment_id = ? ORDER BY w.pos, w.id`).all(shipmentId)
    .map((w) => ({ ...w, accessories: parseAcc(w.accessories), owner_id: w.client_id || sh.client_id, owner_name: w.o_name || sh.name || '',
      owner_no: w.o_no || sh.number || '', dest: (w.destination || '').trim() || (sh.destination || '').trim() }));
}
// ---- whose watch is whose ----
// A shipment is opened for one client, and a watch on it can belong to another. The shipment stays with a client who
// has a watch on it: its own client while they have one, otherwise the client with the most watches.
const mainOwner = (clientId, owners) => {
  if (!owners.length || owners.includes(clientId)) return clientId;
  const count = (id) => owners.filter((x) => x === id).length;
  return [...new Set(owners)].sort((a, b) => count(b) - count(a))[0];
};
// After owners change this tidies both sides: the shipment moves to its main owner, and only the watches of the other
// clients carry an owner of their own. `was` is the client the shipment had before the change being saved, for a
// caller that has already rewritten it. Returns what happened, so the admin can be told.
function settleOwners(shipmentId, { was = null, keepAddress = false } = {}) {
  return tx(() => {
    const sh = db.prepare('SELECT id, client_id FROM shipments WHERE id = ?').get(shipmentId);
    if (!sh) return { moved: false };
    const ws = db.prepare('SELECT id, client_id FROM watches WHERE shipment_id = ? ORDER BY pos, id').all(shipmentId);
    const owners = ws.map((w) => w.client_id || sh.client_id);
    const main = mainOwner(sh.client_id, owners);
    if (main !== sh.client_id) db.prepare('UPDATE shipments SET client_id = ? WHERE id = ?').run(main, sh.id);
    ws.forEach((w, i) => {
      const own = owners[i] === main ? null : owners[i];
      if (own !== w.client_id) db.prepare('UPDATE watches SET client_id = ? WHERE id = ?').run(own, w.id);
    });
    // A discount goes with a client, so whose watches these are changes what is charged.
    if (db.prepare('SELECT 1 FROM discounts WHERE shipment_id = ?').get(sh.id)) syncShipmentCost(sh.id);
    // A client who joins a shipment that is priced by its clients' terms brings their own.
    if (db.prepare('SELECT 1 FROM shipment_terms WHERE shipment_id = ?').get(sh.id)) {
      for (const cid of new Set(owners)) if (!termRows().get(cid + ':' + sh.id)) applyTerms(sh.id, { only: cid });
    }
    const before = was || sh.client_id;
    return main === before ? { moved: false } : handOver(sh.id, before, main, { keepAddress });
  });
}
// A shipment that passes to another client leaves the first client's details behind. The delivery address becomes the
// new client's own (unless one was typed for them in the same save), an answer the first client gave about the price
// is not carried over as the new client's, and nothing is taken from a wallet until someone says so.
// Its papers and tracking notes stay on it and its new client can see them, so the admin is told how many there are.
function handOver(shipmentId, fromId, toId, { keepAddress = false } = {}) {
  const sh = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId);
  const to = getUser(toId) || {};
  if (!keepAddress) {
    db.prepare("UPDATE shipments SET addr_name = ?, addr_lines = ?, addr_phone = ?, addr_note = '' WHERE id = ?")
      .run(to.name || '', to.address || '', to.phone || '', shipmentId);
  }
  // Still before packing: the new client is asked. From packing on the shipment is already moving, so the approval
  // stands, without the first client's name on it.
  const askAgain = !F.needsApproval(sh.status) && sh.quote_status !== F.QUOTE_NONE;
  if (askAgain) {
    db.prepare("UPDATE shipments SET quote_status = 'none', quote_sent_at = NULL, quote_decided_at = NULL, quote_by = '', quote_note = '' WHERE id = ?").run(shipmentId);
  } else {
    db.prepare("UPDATE shipments SET quote_by = CASE WHEN quote_status = 'accepted' THEN ? ELSE '' END, quote_note = '' WHERE id = ?")
      .run('Approved before the shipment changed client', shipmentId);
  }
  const fromWallet = sh.paid_from === 'Wallet';
  if (fromWallet) db.prepare("UPDATE shipments SET paid_from = '' WHERE id = ?").run(shipmentId);
  const n = (sql, ...a) => db.prepare(sql).get(...a).n;
  return {
    moved: true, from: fromId, to: toId, toName: to.name || '', addressSet: !keepAddress, askAgain, fromWallet,
    docs: n('SELECT COUNT(*) n FROM docs WHERE shipment_id = ?', shipmentId),
    notes: n("SELECT COUNT(*) n FROM events WHERE shipment_id = ? AND note <> ''", shipmentId),
    payments: n('SELECT COUNT(*) n FROM payments WHERE shipment_id = ? AND client_id = ?', shipmentId, fromId)
  };
}
// Gives watches of one shipment to a client. Only ids that really are on that shipment are touched.
// Returns how many moved and, when the shipment itself changed hands, what that changed (see handOver).
function giveWatches(shipmentId, watchIds, clientId) {
  return tx(() => {
    const ids = db.prepare('SELECT id FROM watches WHERE shipment_id = ?').all(shipmentId).map((w) => w.id).filter((id) => watchIds.includes(id));
    for (const id of ids) db.prepare('UPDATE watches SET client_id = ? WHERE id = ?').run(clientId, id);
    return { ...settleOwners(shipmentId), count: ids.length };
  });
}

// ---- one client's part of a shipment ----
// The one place that says what each client has on a shipment. Every client screen, and every figure worked out per
// client, is built from this, so a shipment shared by several clients reads the same everywhere:
//   whole   every watch on it is theirs. Only then do they see the shipment as a whole (its papers, the notes and files
//           on its tracking updates, who signed for it) and answer for it (accept or decline, approve the price).
//   holder  the shipment is opened for them: its delivery address is theirs, and the line for the whole box is on their bill.
//   cost    what they are charged for it: their own watches' prices, plus the whole-box line when they hold the shipment.
//   weight  the part of what the shipment cost us that falls on their watches: by value, or equally when values are missing.
// `sh` needs client_id, cost and price_extra; each watch needs owner_id, price, value and admin_value.
//   gross, discount, writeoff   the full price, what was taken off it, and what was let go. `cost` is always what is billed: gross - discount - writeoff.
//   each    Map(watch id -> { price, off, let, billed }): the same three figures for every watch of theirs. They add up to the client.
//   given   where the discount comes from: 'watch', 'shipment' or 'terms'. Empty without one.
let discountCache = { at: '', by: new Map() }, watchOffCache = { at: '', by: new Map() }, writeCache = { at: '', by: new Map() }, holdCache = { at: '', by: new Set() }, termCache = { at: '', by: new Map() };
function termRows() {
  if (termCache.at !== stamp()) termCache = { at: stamp(), by: new Map(db.prepare('SELECT * FROM shipment_terms').all().map((t) => [t.client_id + ':' + t.shipment_id, t])) };
  return termCache.by;
}
function discounts() {
  if (discountCache.at !== stamp()) discountCache = { at: stamp(), by: new Map(db.prepare('SELECT * FROM discounts').all().map((d) => [d.client_id + ':' + d.shipment_id, d])) };
  return discountCache.by;
}
function watchOffs() {
  if (watchOffCache.at !== stamp()) watchOffCache = { at: stamp(), by: new Map(db.prepare('SELECT * FROM watch_discounts').all().map((d) => [d.watch_id, d])) };
  return watchOffCache.by;
}
// What was let go on one client's part because it was not worth asking for. Not a discount: it has its own line everywhere.
function writeOffs() {
  if (writeCache.at !== stamp()) writeCache = { at: stamp(), by: new Map(db.prepare('SELECT * FROM write_offs').all().map((d) => [d.client_id + ':' + d.shipment_id, d])) };
  return writeCache.by;
}
// The draft prices that stand still because the client paid on them: 'client:shipment'.
function holds() {
  if (holdCache.at !== stamp()) holdCache = { at: stamp(), by: new Set(db.prepare('SELECT client_id c, shipment_id s FROM price_holds').all().map((d) => d.c + ':' + d.s)) };
  return holdCache.by;
}
function shares(sh, ws) {
  const out = new Map();
  const has = (v) => v !== null && v !== undefined;
  const cost = has(sh.cost) ? sh.cost : null;
  if (!ws.length) {
    out.set(sh.client_id, { watches: 0, of: 0, whole: true, holder: true, price: null, extra: has(sh.price_extra) ? sh.price_extra : cost, cost, weight: 1 });
    return takeOff(sh, out);
  }
  const holder = mainOwner(sh.client_id, ws.map((w) => w.owner_id));
  // The line for the whole box. A cost typed before prices existed has no line of its own, and counts as one.
  const extra = has(sh.price_extra) ? sh.price_extra : (!ws.some((w) => has(w.price)) ? cost : null);
  const val = (w) => w.admin_value ?? w.value ?? 0;
  const worth = ws.reduce((a, w) => a + val(w), 0);
  const byValue = worth > 0 && ws.every((w) => val(w) > 0);
  for (const w of ws) {
    let p = out.get(w.owner_id);
    if (!p) out.set(w.owner_id, p = { watches: 0, of: ws.length, whole: false, holder: w.owner_id === holder, price: null, extra: null, cost: null, weight: 0 });
    p.watches++;
    if (has(w.price)) p.price = (p.price || 0) + w.price;
    p.weight += byValue ? val(w) / worth : 1 / ws.length;
  }
  for (const p of out.values()) {
    p.whole = p.watches === p.of;
    if (p.holder) p.extra = extra;
    p.cost = p.whole ? cost : (p.price === null && p.extra === null ? null : (p.price || 0) + (p.extra || 0));
  }
  return takeOff(sh, out, ws);
}
// The discount a client got on this shipment: the one given on it, otherwise the one from their terms. Never more than their price.
function takeOff(sh, out, ws = []) {
  const has = (v) => v !== null && v !== undefined;
  for (const [cid, p] of out) {
    const given = discounts().get(cid + ':' + sh.id), t = termRows().get(cid + ':' + sh.id), full = p.price === null && p.extra === null ? null : C.round2((p.price || 0) + (p.extra || 0));
    // Of the discounts on single watches and the one on the whole shipment only the larger counts.
    const whole = given ? { amount: given.rate === null ? given.amount : F.termAmount(given.rate, 'pct', full || 0), note: given.note, given: 'shipment' } : t && t.off ? { amount: F.termAmount(t.off, t.off_kind, full || 0), note: '', given: 'terms' } : null;
    const mine = ws.filter((w) => w.owner_id === cid && has(w.price));
    const single = mine.filter((w) => watchOffs().has(w.id)).map((w) => { const o = watchOffs().get(w.id); return { id: w.id, amount: C.round2(Math.min(w.price, F.termAmount(o.amount, o.kind, w.price))), note: o.note }; });
    const each = single.length ? { amount: C.round2(sumRows(single, (x) => x.amount)), note: [...new Set(single.map((x) => x.note).filter(Boolean))].join(', '), given: 'watch' } : null;
    const d = each && (!whole || each.amount > whole.amount) ? each : whole, w = writeOffs().get(cid + ':' + sh.id);
    p.offers = { whole: whole ? C.round2(whole.amount) : 0, from: whole ? whole.given : '', terms: t && t.off ? C.round2(F.termAmount(t.off, t.off_kind, full || 0)) : 0, single: each ? each.amount : 0, byWatch: new Map(single.map((x) => [x.id, x.amount])) };
    p.gross = full === null ? p.cost : full; p.discount = d && full !== null ? C.round2(Math.min(d.amount, full)) : 0; p.discount_note = d ? d.note : ''; p.given = p.discount ? d.given : '';
    p.writeoff = w && full !== null ? C.round2(Math.min(w.amount, full - p.discount)) : 0;
    if (p.discount || p.writeoff) p.cost = C.round2(full - p.discount - p.writeoff);
    // The same for every watch. The line for the whole box carries its part too, and the last watch with a price takes what is left over in cents.
    const lines = [...(p.extra ? [{ id: 0, price: p.extra }] : []), ...mine.filter((x) => !x.price), ...mine.filter((x) => x.price)], byPrice = lines.map((x) => x.price);
    const offs = p.given === 'watch' ? lines.map((x) => (single.find((y) => y.id === x.id) || { amount: 0 }).amount) : p.discount ? C.allocateByWeight(p.discount, byPrice) : byPrice.map(() => 0);
    const lets = p.writeoff ? C.allocateByWeight(p.writeoff, byPrice.map((v, i) => v - offs[i])) : byPrice.map(() => 0);
    p.each = new Map(lines.map((x, i) => [x.id, { price: x.price, off: offs[i], let: lets[i], billed: C.round2(x.price - offs[i] - lets[i]) }]));
  }
  return out;
}
// A price from before prices had lines is written down as the line for the whole box, so there is something to take a discount off.
const priceLine = (shipmentId) => db.prepare(`UPDATE shipments SET price_extra = cost WHERE id = ? AND price_extra IS NULL AND cost IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM watches w WHERE w.shipment_id = shipments.id AND w.price IS NOT NULL)`).run(shipmentId);
// Gives a client a discount on one shipment. It also works on a locked or approved price: it only ever makes it lower.
// `rate` makes it a percentage that follows the price. 0 takes it back: the discount from their terms counts again, if they have one.
// `none` keeps that one off this shipment too.
function setDiscount(clientId, shipmentId, amount, note, byName, rate = null, none = false) {
  return tx(() => {
    priceLine(shipmentId);
    if (amount > 0 || none) db.prepare(`INSERT INTO discounts(client_id, shipment_id, amount, note, by_name, created_at, rate) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(client_id, shipment_id) DO UPDATE SET amount = excluded.amount, note = excluded.note, by_name = excluded.by_name, created_at = excluded.created_at, rate = excluded.rate`).run(clientId, shipmentId, amount, note, byName, now(), rate);
    else db.prepare('DELETE FROM discounts WHERE client_id = ? AND shipment_id = ?').run(clientId, shipmentId);
    syncShipmentCost(shipmentId);
  });
}
// The last cents of a bill let go, or asked for again (0).
function setWriteOff(clientId, shipmentId, amount, byName) {
  return tx(() => {
    priceLine(shipmentId);
    db.prepare('DELETE FROM write_offs WHERE client_id = ? AND shipment_id = ?').run(clientId, shipmentId);
    if (amount > 0) db.prepare('INSERT INTO write_offs(client_id, shipment_id, amount, by_name, created_at) VALUES(?,?,?,?,?)').run(clientId, shipmentId, amount, byName, now());
    syncShipmentCost(shipmentId);
  });
}
// A discount on one watch, as an amount or a percentage of its price. 0 takes it away.
function setWatchDiscount(watchId, amount, kind, note, byName) {
  return tx(() => {
    db.prepare('DELETE FROM watch_discounts WHERE watch_id = ?').run(watchId);
    if (amount > 0) db.prepare('INSERT INTO watch_discounts(watch_id, amount, kind, note, by_name, created_at) VALUES(?,?,?,?,?,?)').run(watchId, amount, kind, note, byName, now());
    syncShipmentCost(db.prepare('SELECT shipment_id sid FROM watches WHERE id = ?').get(watchId).sid);
  });
}
// A watch with its own discount and what is billed for it: `off`, `let` and `billed` (null without a price).
const withOff = (w, p) => { const e = p && p.each.get(w.id); return { ...w, off: e ? e.off : 0, let: e ? e.let : 0, billed: e ? e.billed : null }; };
function billedWatches(shipmentId, watches = null) {
  const sh = db.prepare('SELECT id, client_id, cost, price_extra FROM shipments WHERE id = ?').get(shipmentId), ws = watches || watchesOf(shipmentId), by = shares(sh, watchesOf(shipmentId));
  return ws.map((w) => withOff(w, by.get(w.owner_id)));
}
// One client's part of one shipment, with their watches. Null when nothing on it is theirs.
function partOf(sh, clientId, watches = null) {
  const ws = watches || watchesOf(sh.id);
  const p = shares(sh, ws).get(clientId);
  return p ? { ...p, mine: ws.filter((w) => w.owner_id === clientId).map((w) => withOff(w, p)) } : null;
}
// Every client's part in every shipment: Map(client id -> Map(shipment id -> part)), without the watches themselves.
function partsByClient() {
  const byShip = new Map();
  for (const w of db.prepare(`SELECT w.id, w.shipment_id AS sid, COALESCE(w.client_id, s.client_id) AS owner_id, w.price, w.value, w.admin_value
      FROM watches w JOIN shipments s ON s.id = w.shipment_id ORDER BY w.pos, w.id`).all()) {
    if (!byShip.has(w.sid)) byShip.set(w.sid, []);
    byShip.get(w.sid).push(w);
  }
  const out = new Map();
  for (const sh of db.prepare('SELECT id, client_id, cost, price_extra FROM shipments').all()) {
    for (const [owner, p] of shares(sh, byShip.get(sh.id) || [])) {
      if (!out.has(owner)) out.set(owner, new Map());
      out.get(owner).set(sh.id, p);
    }
  }
  return out;
}
// The name and the delivery address on a shipment are those of the client it is opened for. A client is shown them
// only when that is them; anyone else gets their own name and the address on their own account.
const asOwn = (sh, user) => (sh.client_id === user.id ? sh : {
  ...sh, client_id: user.id, client_name: user.name, client_no: user.number, client_city: user.city || '',
  addr_name: user.name, addr_lines: user.address || '', addr_phone: user.phone || '', addr_note: ''
});
// The row a client is given for a shipment that is only partly theirs. It is built up from nothing, so a field of the
// shipment reaches them only if it is named here: the route, the courier and where it stands are for everyone on it;
// the watch details, the value, the price and the address are their own; anything said to or by another client
// (the price note, who approved, who signed, the expected-delivery note, our own reference) is left out.
function partRow(sh, part, user) {
  const mine = part.mine;
  const first = mine[0];
  const own = asOwn(sh, user);
  return {
    id: sh.id, shipment_no: sh.shipment_no, locked: sh.locked, locked_at: sh.locked_at, created_at: sh.created_at, collected_at: sh.collected_at, delivered_at: sh.delivered_at,
    // Another client saying no is not this client's news: to them the shipment is still being confirmed.
    status: sh.status === F.DECLINED ? F.AWAIT_CONF : sh.status,
    origin: sh.origin, via: sh.via, destination: first.dest, goes: [...new Set(mine.map((w) => (w.dest || '').trim()).filter(Boolean))].join(', '), courier: sh.courier, awb: sh.awb,
    // The place on the newest update is told only when it is a stop on this client's own way; any other place could be someone else's address.
    last_location: [sh.origin, sh.via, first.dest].find((x) => x && x.trim() && x.trim().toLowerCase() === (sh.last_location || '').trim().toLowerCase()) || '',
    client_id: user.id, client_name: user.name, client_no: user.number, client_city: user.city || '',
    watch_no: first.watch_no, watch: first.watch, reference: first.reference, serial: first.serial, watch_date: first.watch_date,
    insurance: first.insurance, accessories: JSON.stringify(first.accessories),
    value: mine.some((w) => w.value !== null) ? mine.reduce((a, w) => a + (w.value || 0), 0) : null,
    watch_count: mine.length, watch_nos: mine.map((w) => w.watch_no).join(', '),
    watch_label: mine.length > 1 ? `${first.watch} + ${mine.length - 1} more` : first.watch,
    watch_no_label: mine.length > 1 ? `${first.watch_no} +${mine.length - 1}` : first.watch_no,
    addr_name: own.addr_name, addr_lines: own.addr_lines, addr_phone: own.addr_phone, addr_note: own.addr_note,
    cost: part.cost, price_extra: part.extra, price_extra_label: part.holder ? sh.price_extra_label : '', paid_from: sh.paid_from,
    quote_status: sh.quote_status === F.QUOTE_NO ? F.QUOTE_SENT : sh.quote_status, quote_sent_at: sh.quote_sent_at, quote_decided_at: sh.quote_decided_at,
    quote_note: '', quote_by: '', eta_note: '', signed_by: '', ext_ref: '', photo_count: 0, part, shared: !part.whole
  };
}
// A client's shipments, as that client may see them: whole where every watch is theirs, and only their own part of a
// shipment shared with other clients. Every row carries its `part`.
// The number each client knows a shipment by: their first one is 1, the next one 2. Given once, in the order the shipments were
// made, and never used again, so a shipment that passes to somebody else does not move the others. Map('client:shipment' -> n).
let numberCache = { at: '', by: new Map() };
function clientNumbers() {
  if (numberCache.at === stamp()) return numberCache.by;
  const missing = db.prepare(`SELECT DISTINCT COALESCE(w.client_id, s.client_id) cid, s.id sid FROM shipments s LEFT JOIN watches w ON w.shipment_id = s.id
    WHERE NOT EXISTS (SELECT 1 FROM client_numbers c WHERE c.shipment_id = s.id AND c.client_id = COALESCE(w.client_id, s.client_id)) ORDER BY s.id`).all();
  if (missing.length) tx(() => {
    for (const m of missing) {
      const key = 'client_shipment_' + m.cid;
      db.prepare('INSERT INTO counters(key, value) VALUES(?, 1) ON CONFLICT(key) DO UPDATE SET value = value + 1').run(key);
      db.prepare('INSERT INTO client_numbers(client_id, shipment_id, n) VALUES(?,?,?)').run(m.cid, m.sid, db.prepare('SELECT value FROM counters WHERE key = ?').get(key).value);
    }
  });
  const by = new Map(db.prepare('SELECT * FROM client_numbers').all().map((c) => [c.client_id + ':' + c.shipment_id, c.n]));
  numberCache = { at: stamp(), by };
  return by;
}
const clientNo = (clientId, shipmentId) => { const n = clientNumbers().get(clientId + ':' + shipmentId); return n ? 'Shipment ' + n : 'Shipment'; };
// A client never gets the route: not the places, the courier, the tracking number or the address, locked or not.
const NO_ROUTE = { origin: '', via: '', destination: '', goes: '', courier: '', awb: '', last_location: '', addr_name: '', addr_lines: '', addr_phone: '', addr_note: '', ext_ref: '' };
// A row as the client may see it. Until the shipment is locked that is their own watches and how far they are, and nothing else.
function asShown(row) {
  const held = F.priceHeld(row);
  const mine = row.part.mine.map((w) => ({ ...w, dest: '', destination: '', stock_no: '', admin_value: null, commission_rate: null, commission_fixed: null, price: held ? null : w.price, off: held ? 0 : w.off, let: held ? 0 : w.let, billed: held ? null : w.billed }));
  const out = { ...row, ...NO_ROUTE, commission_rate: null, commission_small: null, commission_small_rate: null, commission_big: null, broker_line: null, leg1_usd: null, markup: null, markup_kind: '', locked_by: '', part: { ...row.part, discount_note: '', given: '', each: null, offers: null, mine } };
  if (!held) return out;
  return { ...out, four: null, cost: null, price_extra: null, price_extra_label: '', quote_status: F.QUOTE_NONE, quote_note: '', quote_by: '', quote_sent_at: null, quote_decided_at: null,
    paid_from: '', signed_by: '', eta_note: '', part: { ...out.part, cost: null, extra: null, gross: null, discount: 0, writeoff: 0 } };
}
// What a client sees of the money on one shipment: total cost (their price before a discount), discount, paid and remaining. Nothing else of ours.
function fourOf(shipmentId, clientId) {
  const f = shipFigures(shipmentId, clientId);
  return f.billed === null ? null : { total: f.gross, discount: f.discount, writeoff: f.writeoff, paid: f.paid, left: f.left, credit: f.credit };
}
function clientShipments(user, { q = '' } = {}) {
  const out = [];
  for (const row of listShipments({ clientId: user.id, q })) {
    const part = partOf(row, user.id);
    // Told by their own number. A team page that lists these rows puts ours back (realNumbers).
    const four = part && part.cost !== null ? fourOf(row.id, user.id) : null;
    if (part) out.push({ four, ...(part.whole ? { ...asOwn(row, user), part } : partRow(row, part, user)), shipment_no: clientNo(user.id, row.id) });
  }
  return out;
}
// The same rows for a page of the team: our number, with the one the client knows beside it.
const realNumbers = (rows) => rows.map((x) => ({ ...x, client_said: x.shipment_no, shipment_no: db.prepare('SELECT shipment_no FROM shipments WHERE id = ?').get(x.id).shipment_no }));
// The picture of each of a client's own watches, for their lists (wants rows of clientShipments): the first photo of the watch itself, or
// else the product picture. A picture of the whole box stands in only where every watch in it is theirs. As on the shipment page,
// nothing is shown before the check is done. Adds `pic` to each watch and `pics` to each row.
function withClientPictures(ships) {
  const ids = ships.filter((x) => F.seesInspection(x.status)).map((x) => x.id);
  const all = ids.length ? db.prepare(`SELECT id, shipment_id, watch_id, label = ? AS catalogue FROM photos WHERE accessory = '' AND shipment_id IN (${ids.map(() => '?').join(',')}) ORDER BY label = ?, id`).all(F.CATALOGUE_TAG, ...ids, F.CATALOGUE_TAG) : [];
  return ships.map((x) => {
    const box = x.part.whole ? all.find((p) => p.shipment_id === x.id && !p.watch_id) || null : null;
    const mine = x.part.mine.map((w) => ({ ...w, pic: all.find((p) => p.watch_id === w.id) || box }));
    const seen = new Set();
    return { ...x, part: { ...x.part, mine }, pics: mine.map((w) => w.pic).filter((p) => p && !seen.has(p.id) && seen.add(p.id)) };
  });
}
// What a client may open: a watch that is theirs, and anything of the shipment as a whole only when every watch in it is theirs.
function clientSees(userId, shipmentId, watchId = null) {
  const ws = watchesOf(shipmentId);
  if (watchId) { const w = ws.find((x) => x.id === watchId); return !!w && w.owner_id === userId; }
  if (!ws.length) { const s = db.prepare('SELECT client_id FROM shipments WHERE id = ?').get(shipmentId); return !!s && s.client_id === userId; }
  return ws.every((w) => w.owner_id === userId);
}

function shipmentDetail(id) {
  const sh = db.prepare(SHIP_SELECT + ' WHERE s.id = ?').get(id);
  if (!sh) return null;
  label(sh);
  const events = db.prepare('SELECT * FROM events WHERE shipment_id = ? ORDER BY created_at DESC, id DESC').all(id);
  const closed = F.isClosed(sh.status);
  const t = (e) => new Date(e.created_at).getTime();
  events.forEach((e, i) => {
    if (i === 0) e.dur = closed ? '' : 'here ' + F.dur(Date.now() - t(e));
    else e.dur = F.dur(t(events[i - 1]) - t(e));
  });
  const end = closed && events[0] ? t(events[0]) : Date.now();
  const watches = watchesOf(id);
  const byWatch = new Map(watches.map((w) => [w.id, w]));
  const docs = db.prepare('SELECT * FROM docs WHERE shipment_id = ? ORDER BY id DESC').all(id)
    .map((d) => ({ ...d, watch_no: d.watch_id && byWatch.has(d.watch_id) ? byWatch.get(d.watch_id).watch_no : '' }));
  const bill = shipmentMoney(id, { watches, expenses: true });
  const legs = legsOf(id);
  const invoices = invoicesOf(id);
  const calc = shipmentCalc(id, { sh, watches, legs, invoices });
  // Files attached to a tracking update are shown on that update.
  events.forEach((e) => { e.files = docs.filter((d) => d.event_id === e.id).reverse(); });
  return {
    sh, events, watches, bill, legs, invoices, calc, costs: shipmentCosts(id), accessories: watches.length ? watches[0].accessories : parseAcc(sh.accessories),
    totalValue: watches.some((w) => w.value !== null) ? watches.reduce((a, w) => a + (w.value || 0), 0) : null,
    // What we declare for the shipment ourselves. Admin only, and never the client's figure.
    adminValue: watches.some((w) => w.admin_value !== null) ? watches.reduce((a, w) => a + (w.admin_value || 0), 0) : null,
    elapsed: F.dur(end - new Date(sh.collected_at).getTime()),
    photos: db.prepare('SELECT * FROM photos WHERE shipment_id = ? ORDER BY id').all(id)
      .map((p) => ({ ...p, watch_no: p.watch_id && byWatch.has(p.watch_id) ? byWatch.get(p.watch_id).watch_no : '' })),
    docs
  };
}

// ---- money: charges to the client, expenses to us, payments received ----

// Charge lines on a shipment, the per-watch ones first in watch order, then the ones for the whole box.
function chargesOf(shipmentId) {
  return db.prepare(`SELECT c.*, w.watch_no, w.watch, w.brand, w.pos FROM charges c
    LEFT JOIN watches w ON w.id = c.watch_id
    WHERE c.shipment_id = ? ORDER BY (c.watch_id IS NULL), w.pos, w.id, c.id`).all(shipmentId);
}
// A cost typed as a percentage of what the watches are worth (of one watch, when it is for one) follows that value; every other one is its amount.
function expensesOf(shipmentId) {
  const rows = db.prepare('SELECT * FROM expenses WHERE shipment_id = ? ORDER BY id').all(shipmentId);
  if (!rows.some((e) => e.calc_type === 'percent')) return rows;
  const ws = watchesOf(shipmentId);
  return rows.map((e) => (e.calc_type === 'percent' ? { ...e, amount: C.round2((sumRows(e.watch_id ? ws.filter((w) => w.id === e.watch_id) : ws, (w) => w.value || 0) * e.rate_value) / 100) } : e));
}

function legsOf(shipmentId) {
  const rows = db.prepare('SELECT * FROM legs WHERE shipment_id = ? ORDER BY pos, id').all(shipmentId);
  const links = db.prepare(`SELECT lw.leg_id, lw.watch_id FROM leg_watches lw
    JOIN legs l ON l.id = lw.leg_id WHERE l.shipment_id = ?`).all(shipmentId);
  const byLeg = new Map();
  for (const l of links) {
    if (!byLeg.has(l.leg_id)) byLeg.set(l.leg_id, []);
    byLeg.get(l.leg_id).push(l.watch_id);
  }
  return rows.map((r) => ({ ...r, watch_ids: byLeg.get(r.id) || [] }));
}

function saveLeg(shipmentId, d) {
  return tx(() => {
    const pos = Number(d.pos) || (db.prepare('SELECT COALESCE(MAX(pos), 0) m FROM legs WHERE shipment_id = ?').get(shipmentId).m + 1);
    const amt = d.amount_orig === '' || d.amount_orig === null || d.amount_orig === undefined ? null : Number(d.amount_orig);
    const fx = orNull(d.fx_rate) ?? ((d.currency || 'USD') === 'USD' ? null : usdRate(d.currency));
    let id = d.id ? Number(d.id) : null;
    if (id) {
      db.prepare(`UPDATE legs SET pos=?, from_loc=?, to_loc=?, mode=?, carrier_or_person=?, awb=?, amount_orig=?, currency=?, fx_rate=?, note=?
        WHERE id=? AND shipment_id=?`).run(
        pos, d.from_loc || '', d.to_loc || '', d.mode || '', d.carrier_or_person || '', d.awb || '',
        amt, d.currency || 'USD', fx, d.note || '', id, shipmentId
      );
      db.prepare('DELETE FROM leg_watches WHERE leg_id = ?').run(id);
    } else {
      const info = db.prepare(`INSERT INTO legs(shipment_id, pos, from_loc, to_loc, mode, carrier_or_person, awb, amount_orig, currency, fx_rate, note, created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        shipmentId, pos, d.from_loc || '', d.to_loc || '', d.mode || '', d.carrier_or_person || '', d.awb || '',
        amt, d.currency || 'USD', fx, d.note || '', now()
      );
      id = Number(info.lastInsertRowid);
    }
    const ins = db.prepare('INSERT OR IGNORE INTO leg_watches(leg_id, watch_id) VALUES(?, ?)');
    for (const wid of (d.watch_ids || [])) ins.run(id, Number(wid));
    return id;
  });
}

function deleteLeg(id, shipmentId) {
  db.prepare('DELETE FROM legs WHERE id = ? AND shipment_id = ?').run(id, shipmentId);
}

function invoicesOf(shipmentId) {
  const invs = db.prepare('SELECT * FROM invoices WHERE shipment_id = ? ORDER BY id DESC').all(shipmentId);
  const lines = db.prepare(`SELECT l.* FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id
    WHERE i.shipment_id = ? ORDER BY l.id`).all(shipmentId);
  const byInv = new Map();
  for (const l of lines) {
    if (!byInv.has(l.invoice_id)) byInv.set(l.invoice_id, []);
    byInv.get(l.invoice_id).push(l);
  }
  const s = getSettings();
  // fx_rate is what was typed, empty for the default. fx_used is the rate the sums are made with.
  return invs.map((i) => ({ ...i, fx_used: i.fx_rate ?? usdRate(i.currency, s), lines: byInv.get(i.id) || [] }));
}

function saveInvoice(shipmentId, d, lines = [], byName = '') {
  const check = C.validateInvoiceLines(d.declared_total, lines);
  if (!check.ok) {
    const err = new Error(`Invoice total (${check.declared.toFixed(2)}) does not match sum of lines (${check.sum.toFixed(2)}), diff: ${check.diff.toFixed(2)}`);
    err.validation = check;
    throw err;
  }
  return tx(() => {
    // Without a rate of its own it keeps the one of today, so a later change of the rate leaves it alone.
    const fx = orNull(d.fx_rate) ?? ((d.currency || 'EUR') === 'USD' ? null : usdRate(d.currency || 'EUR'));
    let id = d.id ? Number(d.id) : null;
    if (id && !db.prepare('SELECT 1 FROM invoices WHERE id = ? AND shipment_id = ?').get(id, shipmentId)) throw new Error('That invoice is no longer on this shipment.');
    if (id) {
      db.prepare(`UPDATE invoices SET invoice_no=?, issuer=?, consignee=?, inv_date=?, currency=?, fx_rate=?, declared_total=?
        WHERE id=? AND shipment_id=?`).run(
        d.invoice_no || '', d.issuer || '', d.consignee || '', d.inv_date || '', d.currency || 'EUR', fx, check.declared, id, shipmentId
      );
      if (d.filename) {
        db.prepare('UPDATE invoices SET filename=?, mime=?, size=? WHERE id=?').run(d.filename, d.mime || '', d.size || 0, id);
      }
      db.prepare('DELETE FROM invoice_lines WHERE invoice_id = ?').run(id);
    } else {
      const info = db.prepare(`INSERT INTO invoices(shipment_id, invoice_no, issuer, consignee, inv_date, currency, fx_rate, declared_total, filename, mime, size, by_name, created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        shipmentId, d.invoice_no || '', d.issuer || '', d.consignee || '', d.inv_date || '', d.currency || 'EUR', fx, check.declared,
        d.filename || '', d.mime || '', d.size || 0, byName, now()
      );
      id = Number(info.lastInsertRowid);
    }
    const ins = db.prepare(`INSERT INTO invoice_lines(invoice_id, description, amount_orig, currency, fx_rate, category, destination, leg_id, watch_id)
      VALUES(?,?,?,?,?,?,?,?,?)`);
    for (const l of lines) {
      ins.run(
        id, l.description || '', Number(l.amount_orig ?? l.amount_eur ?? 0), l.currency || '',
        l.fx_rate === '' || l.fx_rate === null || l.fx_rate === undefined ? null : Number(l.fx_rate),
        l.category || 'import', l.destination || '',
        l.leg_id ? Number(l.leg_id) : null, l.watch_id ? Number(l.watch_id) : null
      );
    }
    return id;
  });
}

function deleteInvoice(id, shipmentId) {
  db.prepare('DELETE FROM invoices WHERE id = ? AND shipment_id = ?').run(id, shipmentId);
}

// What one unit of a currency is worth in USD: the EUR rate set for invoices, and the Costs tab's rates for the rest.
function usdRate(currency, s = getSettings()) {
  const cur = String(currency || 'USD').toUpperCase();
  if (cur === 'USD') return 1;
  if (cur === 'EUR') return Number(s.fx_eur_to_usd) || 1.07;
  let r = JSON.parse(DEFAULTS.rates);
  try { r = { ...r, ...JSON.parse(s.rates) }; } catch { /* the defaults do */ }
  return (Number(r[cur]) || 1) / (Number(r.USD) || 1);
}

function shipmentCalc(shipmentId, preloaded = {}) {
  const sh = preloaded.sh || db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId);
  if (!sh) return null;
  const s = getSettings();
  const watches = (preloaded.watches || watchesOf(shipmentId)).map((w) => ({
    ...w,
    client_id: w.owner_id || sh.client_id,
    client_name: w.owner_name || '',
    destination: w.dest || sh.destination || '',
    price_usd: w.value ?? 0,
    commission_fixed_usd: w.commission_fixed === null || w.commission_fixed === undefined ? null : w.commission_fixed * usdRate(s.currency, s)
  }));
  const legs = (preloaded.legs || legsOf(shipmentId)).map((l) => ({ ...l, fx_rate: l.fx_rate ?? usdRate(l.currency, s) }));
  const invoices = (preloaded.invoices || invoicesOf(shipmentId)).map((i) => ({ ...i, fx_rate: i.fx_used }));
  // A cost's `amount` is already its worth in the board's currency, the figure the Costs tab adds up.
  const board = usdRate(s.currency, s);
  const expenses = (preloaded.expenses || expensesOf(shipmentId)).map((e) => ({ ...e, calc_type: 'fixed', amount_orig: e.amount, currency: 'USD', fx_rate: board }));
  // A commission written down as a cost of its own is the commission: the automatic one is not added on top of it.
  const typed = sh.commission_rate === null && expenses.some((e) => e.kind === 'Commission' && e.category !== 'ignored');
  return C.calculateShipment({
    shipment: typed ? { ...sh, commission_rate: 0, commission_small: 0, commission_small_usd: 0, commission_small_rate: null, commission_big: null, commission_big_usd: null } : { ...sh, commission_small_usd: sh.commission_small === null ? null : sh.commission_small * board, commission_big_usd: sh.commission_big === null ? null : sh.commission_big * board },
    watches,
    invoices,
    expenses,
    legs,
    settings: {
      fx_eur_to_usd: Number(s.fx_eur_to_usd || 1.07),
      commission_rate_default: Number(s.commission_rate_default || 0.009)
    }
  });
}

// ---- the rates: what the broker gets, and the euro ----
// { rate, small, small_rate, big, line }: percentages as a fraction, amounts in the board's currency, null is not set.
const orNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
const brokerDefaults = (set = getSettings()) => ({ rate: null, small: orNull(set.commission_small_default), small_rate: orNull(set.commission_small_rate_default), big: orNull(set.commission_big_default), line: orNull(set.broker_line) });
const setBroker = (id, b) => db.prepare('UPDATE shipments SET commission_rate = ?, commission_small = ?, commission_small_rate = ?, commission_big = ?, broker_line = ? WHERE id = ?').run(b.rate, b.small, b.small_rate, b.big, b.line, id);
const logRate = (shipmentId, what, was, became, byName) => { if (was !== became) db.prepare('INSERT INTO rate_log(shipment_id, what, was, became, by_name, created_at) VALUES(?,?,?,?,?,?)').run(shipmentId, what, was, became, byName, now()); };
const draftShips = () => db.prepare("SELECT * FROM shipments WHERE locked = 0 AND quote_status <> 'accepted'").all();
const discountOn = (clientId, shipmentId) => { const p = partOf(db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId), clientId); return p ? p.discount : 0; };
// Which rule the broker's pay on a shipment comes from, in words.
function brokerRule(shipmentId) {
  const sh = db.prepare('SELECT commission_rate, commission_big FROM shipments WHERE id = ?').get(shipmentId), c = shipmentCosts(shipmentId), set = c.calc.watch_commissions;
  const last = db.prepare("SELECT by_name, created_at FROM rate_log WHERE shipment_id = ? AND what = 'Broker' ORDER BY id DESC LIMIT 1").get(shipmentId), when = last ? `Typed on this shipment by ${last.by_name || 'an admin'}, ${F.fmtDate(last.created_at)}` : '';
  if (set) return `${set === 1 ? '1 watch has a rate' : set + ' watches have rates'} of its own`.replace('rates of its', 'rates of their') + (when ? '. ' + when : '');
  if (when) return when;
  if (sh.commission_rate === 0 && !sh.commission_big) return 'No broker on this shipment';
  const now = F.brokerText(c.calc, 'USD'), std = F.brokerText(F.brokerUsual(getSettings()), 'USD');
  return now === std ? `${now}: the standard rate in Team and settings` : `${now}: the standard rate from when this shipment was made. The standard is now ${std}`;
}
const rateLog = (shipmentId = null) => db.prepare('SELECT * FROM rate_log WHERE shipment_id IS ? ORDER BY id DESC LIMIT 30').all(shipmentId);
// Invoices and trips keep the exchange rate they were counted with. Run before a rate changes; `then` moves the drafts that used it to the new one.
function pinRates() {
  const set = getSettings();
  for (const t of ['invoices', 'legs']) for (const { c } of db.prepare(`SELECT DISTINCT currency c FROM ${t} WHERE fx_rate IS NULL`).all()) if (c && c !== 'USD') db.prepare(`UPDATE ${t} SET fx_rate = ? WHERE fx_rate IS NULL AND currency = ?`).run(usdRate(c, set), c);
  const was = new Map(['invoices', 'legs'].flatMap((t) => db.prepare(`SELECT DISTINCT currency c FROM ${t}`).all()).map(({ c }) => [c, usdRate(c, set)]));
  return () => { for (const t of ['invoices', 'legs']) for (const [c, old] of was) if (c !== 'USD') db.prepare(`UPDATE ${t} SET fx_rate = ? WHERE currency = ? AND fx_rate = ? AND shipment_id IN (SELECT id FROM shipments WHERE locked = 0 AND quote_status <> 'accepted')`).run(usdRate(c), c, old); };
}
// ---- what a shipment costs us: one answer, used by every screen ----
// The costs of one shipment as a list a person can read: the first leg, every invoice, further legs, anything added by
// hand, and the commission. They add up to `total`, which is the figure of the calculation (src/calc.js), and `clients`
// is how that total falls on the clients. All in the board's currency. Lines marked 'ignored' were replaced by an
// itemised invoice: they are kept in `old`, and never counted.
let costCache = { at: '', by: new Map() };
function shipmentCosts(shipmentId) {
  // Worked out again only after something was written to the database.
  const at = stamp();
  if (costCache.at !== at) costCache = { at, by: new Map() };
  const id = Number(shipmentId);
  if (costCache.by.has(id)) return costCache.by.get(id);
  const sh = db.prepare('SELECT * FROM shipments WHERE id = ?').get(id);
  if (!sh) return null;
  const s = getSettings();
  const board = usdRate(s.currency, s);
  const own = (usd) => C.round2(usd / board);
  const watches = watchesOf(id), legs = legsOf(id), invoices = invoicesOf(id), all = expensesOf(id);
  const calc = shipmentCalc(id, { sh, watches, legs, invoices, expenses: all });
  const old = all.filter((e) => e.category === 'ignored'), extra = all.filter((e) => e.category !== 'ignored');
  const marks = new Map(db.prepare('SELECT item, paid FROM cost_marks WHERE shipment_id = ?').all(id).map((m) => [m.item, !!m.paid]));
  const files = db.prepare('SELECT * FROM cost_files WHERE shipment_id = ? ORDER BY id').all(id);
  const filesOf = (item, row) => [
    ...(row && row.filename ? [{ href: `/files/${item.split(':')[0]}/${row.id}`, name: row.invoice_no || row.label || 'Invoice', mime: row.mime, main: true }] : []),
    ...files.filter((f) => f.item === item).map((f) => ({ id: f.id, href: '/files/cost/' + f.id, name: f.name, mime: f.mime }))];
  // An invoice counts as paid when it is marked so, or when the line it replaced was.
  const wasPaid = (no) => !!no && old.some((e) => e.invoice_no === no && e.paid);
  const leg1 = legs.find((l) => l.amount_orig === null) || null;
  const items = [];
  if (!calc.leg1_pending) {
    items.push({ item: 'leg1', kind: 'Delivery cost', title: 'First trip' + (leg1 && leg1.from_loc ? ', ' + leg1.from_loc + ' to ' + leg1.to_loc : ''), sub: leg1 ? [leg1.mode, leg1.carrier_or_person].filter(Boolean).join(', ') : '',
      amount: own(calc.leg1_usd), paid: marks.get('leg1') || false, files: filesOf('leg1') });
  }
  for (const i of invoices.slice().reverse()) {
    const lines = i.lines.map((l) => ({ ...l, cur: l.currency || i.currency, worth: l.category === 'ignored' ? 0 : own(C.convertAmount(l.amount_orig, l.fx_rate ?? i.fx_used)) }));
    items.push({ item: 'invoice:' + i.id, id: i.id, kind: 'Invoice', title: [i.issuer, i.invoice_no].filter(Boolean).join(' ') || 'Invoice', sub: i.inv_date || '', lines,
      amount: C.round2(sumRows(lines, (l) => l.worth)), orig: i.declared_total, currency: i.currency, paid: marks.get('invoice:' + i.id) ?? wasPaid(i.invoice_no), files: filesOf('invoice:' + i.id, i) });
  }
  for (const l of legs.filter((x) => Number(x.amount_orig))) {
    items.push({ item: 'leg:' + l.id, id: l.id, kind: 'Delivery cost', title: `Trip, ${l.from_loc} to ${l.to_loc}`, sub: [l.mode, l.carrier_or_person, l.awb].filter(Boolean).join(', '),
      amount: own(C.convertAmount(l.amount_orig, l.fx_rate ?? usdRate(l.currency, s))), orig: l.amount_orig, currency: l.currency, paid: marks.get('leg:' + l.id) || false, files: filesOf('leg:' + l.id) });
  }
  for (const e of extra) {
    items.push({ item: 'expense:' + e.id, id: e.id, kind: e.kind || 'Other', title: e.label, sub: [e.calc_type === 'percent' ? F.sayRate(e.rate_value, 'pct', s.currency) : '', e.payee ? 'Paid to ' + e.payee : '', e.invoice_no ? 'Invoice ' + e.invoice_no : '', e.note].filter(Boolean).join(', '),
      amount: C.round2(e.amount), orig: e.currency ? e.amount_orig : null, currency: e.currency, paid: !!e.paid, files: filesOf('expense:' + e.id, e), row: e });
  }
  if (calc.total_commission) {
    items.push({ item: 'commission', kind: 'Commission', title: 'Broker commission', sub: F.brokerText(calc, s.currency),
      amount: own(calc.total_commission), paid: marks.get('commission') || false, files: filesOf('commission') });
  }
  const total = C.round2(sumRows(items, (x) => x.amount));
  // Each client's part, and inside it each watch's, by value.
  const clients = calc.clients.map((c) => ({ id: c.client_id, name: c.client_name, value: c.watch_value, watches: c.watches, leg1: own(c.leg1_usd), import: own(c.import_usd), export: own(c.export_usd),
    other: own(c.other_usd), commission: own(c.commission_usd), total: own(c.total_usd) }));
  const byWatch = new Map();
  // What the broker gets for each client's watches: the automatic commission, and one written down as a cost of its own, split by value like it.
  const typedFee = items.filter((x) => x.kind === 'Commission' && x.item !== 'commission').reduce((a, x) => a + x.amount, 0), worth = clients.reduce((a, c) => a + c.value, 0);
  for (const c of clients) c.broker = C.round2(c.commission + typedFee * (worth > 0 ? c.value / worth : 1 / clients.length));
  for (const c of clients) for (const w of c.watches) byWatch.set(w.id, (c.total - c.commission) * (c.value > 0 ? w.price_usd / c.value : 1 / c.watches.length) + own(w.commission_usd));
  // The same in whole cents: the watches add up to the client, and the clients to the shipment.
  const watchCost = new Map(clients.flatMap((c) => { const each = C.allocateByWeight(c.total, c.watches.map((w) => byWatch.get(w.id))); return c.watches.map((w, i) => [w.id, each[i]]); }));
  // While the price follows the costs, a higher cost is a higher price and the profit stays.
  const follows = !F.priceFixed(sh) && !clients.some((c) => holds().has(c.id + ':' + id)) && (sh.markup !== null || [...termRows().values()].some((t) => t.shipment_id === id && hasRate(t)));
  const out = { shipment_id: id, follows, calc, items, old, total, value: C.round2(worth), paid: C.round2(sumRows(items.filter((x) => x.paid), (x) => x.amount)), unpaid: items.filter((x) => !x.paid).length,
    noFile: noInvoice({ items }).length, leg1Pending: calc.leg1_pending, clients, byWatch, watchCost };
  costCache.by.set(id, out);
  return out;
}

// `shipments.cost` is always the sum of the charge lines. Every older screen reads that column,
// so keeping it in step means nothing else has to change.
function syncShipmentCost(shipmentId) {
  const w = db.prepare('SELECT COUNT(price) n, COALESCE(SUM(price), 0) total FROM watches WHERE shipment_id = ?').get(shipmentId);
  const sh = db.prepare('SELECT id, client_id, price_extra FROM shipments WHERE id = ?').get(shipmentId);
  const extra = sh && sh.price_extra !== null ? sh.price_extra : null;
  const any = w.n > 0 || extra !== null;
  // Less what clients got off.
  const off = any ? sumRows([...shares({ ...sh, cost: w.total + (extra || 0) }, watchesOf(shipmentId)).values()], (p) => p.discount + p.writeoff) : 0;
  const total = off ? C.round2(w.total + (extra || 0) - off) : w.total + (extra || 0);
  db.prepare('UPDATE shipments SET cost = ? WHERE id = ?').run(any ? total : null, shipmentId);
  return any ? total : null;
}

// ---- cost plus a percentage, and work finalized ----
// The terms of the client himself, and those on a shipment that has a copy.
// A rate for big shipments without a limit of its own starts from the limit in the settings (`lim_usual` says so).
function termsOf(u) {
  const t = Object.fromEntries(TERM_COLS.map((c) => [c, u['t_' + c]])), usual = orNull(getSettings().big_limit_default);
  return t.high !== null && t.lim === null && usual !== null ? { ...t, lim: usual, lim_usual: true } : t;
}
const hasRate = (t) => t.low !== null || t.high !== null;
const priceOpen = (sh) => !!sh && !F.priceFixed(sh);
// Puts the clients' terms as they are now on a shipment whose price is still open: of all its clients, or of `only` one. `rates` false takes the
// discount alone, for a shipment whose price was typed. A percentage the shipment had for everybody stays for the clients without a rate.
function applyTerms(shipmentId, { only = null, rates = true, force = false } = {}) {
  return tx(() => {
    const sh = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId);
    if (!priceOpen(sh)) return false;
    const people = [...new Set(watchesOf(sh.id).map((w) => w.owner_id))].map(getUser).filter(Boolean).map((u) => ({ id: u.id, t: termsOf(u) }));
    const theirs = people.filter((p) => !only || p.id === only), own = rates && theirs.some((p) => hasRate(p.t));
    const rows = own && sh.markup !== null ? people : theirs;
    for (const { id, t } of rows) {
      const mine = theirs.some((p) => p.id === id), old = termRows().get(id + ':' + sh.id), row = mine ? { ...t } : old ? { ...old } : { ...t, off: null, low: null, high: null, lim: null };
      if (!own || !hasRate(t) || !mine) Object.assign(row, { low: own && sh.markup !== null ? sh.markup : null, low_kind: sh.markup_kind, high: null, lim: null });
      if (!hasRate(row) && !row.off) { if (mine) db.prepare('DELETE FROM shipment_terms WHERE shipment_id = ? AND client_id = ?').run(sh.id, id); continue; }
      db.prepare(`INSERT OR REPLACE INTO shipment_terms(shipment_id, client_id, ${TERM_COLS.join(', ')}) VALUES(?,?,${TERM_COLS.map(() => '?').join(',')})`).run(sh.id, id, ...TERM_COLS.map((c) => row[c]));
    }
    if (own) db.prepare('UPDATE shipments SET markup = NULL WHERE id = ?').run(sh.id);
    // One flat price for the whole box gives way to the prices worked out here.
    const flat = own && theirs.some((p) => p.id === sh.client_id && hasRate(p.t)) && !watchesOf(sh.id).some((w) => w.price !== null);
    if (flat) db.prepare("UPDATE shipments SET price_extra = NULL, price_extra_label = '', cost = NULL WHERE id = ?").run(sh.id); else priceLine(sh.id);
    reprice(sh.id, { force }); syncShipmentCost(sh.id);
    return true;
  });
}
// A price typed by hand: from now on that client's prices on it are typed. Without a client: everybody's. Their discount stays.
function typePrices(shipmentId, clientIds = null) {
  db.prepare('UPDATE shipments SET markup = NULL WHERE id = ?').run(shipmentId);
  const ids = clientIds || db.prepare('SELECT client_id id FROM shipment_terms WHERE shipment_id = ?').all(shipmentId).map((x) => x.id);
  for (const id of ids) db.prepare('UPDATE shipment_terms SET low = NULL, high = NULL, lim = NULL WHERE shipment_id = ? AND client_id = ?').run(shipmentId, id);
}
// Why the price is what it is, client by client: their terms on this shipment, and whether they have terms that are not used here.
function termsOn(shipmentId) {
  const ws = watchesOf(shipmentId), by = new Map();
  for (const w of ws) by.set(w.owner_id, [...(by.get(w.owner_id) || []), w]);
  return [...by].map(([id, mine]) => {
    const t = termRows().get(id + ':' + shipmentId) || null, value = mine.reduce((a, w) => a + (w.value || 0), 0), u = getUser(id);
    return { id, name: mine[0].owner_name, value, rate: t ? F.termRate(t, value) : null, t, noValue: mine.filter((w) => !w.value).length, waiting: !!u && hasRate(termsOf(u)) && !(t && hasRate(t)) };
  });
}
// The shipments of a client that would follow new terms: the price is still open.
const openPrices = (clientId, parts = null) => [...((parts || partsByClient()).get(clientId) || new Map()).keys()].map((id) => db.prepare('SELECT id, shipment_no, locked, quote_status FROM shipments WHERE id = ?').get(id)).filter(priceOpen);
function saveTerms(clientId, t, byName) {
  return tx(() => {
    const cur = getSettings().currency, was = F.termsText(termsOf(getUser(clientId)), cur), became = F.termsText(t, cur);
    db.prepare(`UPDATE users SET ${TERM_COLS.map((c) => 't_' + c + ' = ?').join(', ')} WHERE id = ?`).run(...TERM_COLS.map((c) => t[c]), clientId);
    if (was !== became) db.prepare('INSERT INTO terms_log(client_id, was, became, by_name, created_at) VALUES(?,?,?,?,?)').run(clientId, was, became, byName, now());
  });
}
const termsLog = (clientId) => db.prepare('SELECT * FROM terms_log WHERE client_id = ? ORDER BY id DESC LIMIT 10').all(clientId);

// Where a shipment has a percentage, or its clients have terms, each client price is what the watch costs us plus that share of its value. It follows the costs until
// the shipment is locked, the client has agreed to the price, or the client paid on it (`holds()`); after that it stands still until an admin says so (`force`). Never run at a start of the server.
const nextPrices = (sh) => {
  const costs = shipmentCosts(sh.id), next = [];
  for (const c of costs.clients) {
    const t = termRows().get(c.id + ':' + sh.id), rate = sh.markup !== null ? { rate: sh.markup, kind: sh.markup_kind } : t ? F.termRate(t, c.watches.reduce((a, w) => a + (w.value || 0), 0)) : null;
    if (!rate) continue;
    for (const w of c.watches) {
      const price = C.round2((costs.byWatch.get(w.id) || 0) + (rate.kind === 'fix' ? rate.rate : ((w.value || 0) * rate.rate) / 100));
      if ((price || null) !== (w.price ?? null)) next.push({ id: w.id, who: c.id, name: c.name, was: w.price ?? null, price: price || null, held: w.price !== null && w.price !== undefined && holds().has(c.id + ':' + sh.id) });
    }
  }
  return next;
};
function reprice(shipmentId = null, { force = false } = {}) {
  const rows = db.prepare(`SELECT id, markup, markup_kind FROM shipments WHERE (markup IS NOT NULL OR id IN (SELECT shipment_id FROM shipment_terms WHERE low IS NOT NULL OR high IS NOT NULL)) AND locked = 0 AND quote_status <> 'accepted' ${shipmentId ? 'AND id = ?' : ''}`).all(...(shipmentId ? [shipmentId] : []));
  for (const sh of rows) {
    const next = nextPrices(sh).filter((x) => force || !x.held);
    if (!next.length) continue;
    tx(() => { for (const x of next) db.prepare('UPDATE watches SET price = ? WHERE id = ?').run(x.price, x.id); syncShipmentCost(sh.id); });
  }
}
// What the held prices of a shipment would be if they followed the costs again: { now, next, names }, both as billed. Null when they would not change.
function priceWaiting(shipmentId) {
  const sh = db.prepare('SELECT id, client_id, cost, price_extra, markup, markup_kind, locked, quote_status FROM shipments WHERE id = ?').get(shipmentId);
  if (!sh || F.priceFixed(sh)) return null;
  const held = nextPrices(sh).filter((x) => x.held), to = new Map(held.map((x) => [x.id, x.price]));
  if (!held.length) return null;
  const ws = watchesOf(shipmentId), then = ws.map((w) => (to.has(w.id) ? { ...w, price: to.get(w.id) } : w)), full = sumRows(then, (w) => w.price || 0) + (sh.price_extra || 0);
  const names = new Map(held.map((x) => [x.who, x.name])), after = shares({ ...sh, cost: C.round2(full) }, then);
  return { now: sh.cost, next: C.round2(sumRows([...after.values()], (p) => p.cost || 0)), names: [...names.values()] };
}
// After money came in or was taken away: a price that was paid on stands still, one that nobody paid on any more follows the costs again.
function holdPaid(clientId) {
  return tx(() => {
    const paid = paidByShipment(clientId);
    for (const { id } of db.prepare('SELECT id FROM shipments').all()) {
      const on = holds().has(clientId + ':' + id), has = (paid.get(id) || 0) > 0;
      if (has && !on) db.prepare('INSERT INTO price_holds(client_id, shipment_id, created_at) VALUES(?,?,?)').run(clientId, id, now());
      if (!has && on) db.prepare('DELETE FROM price_holds WHERE client_id = ? AND shipment_id = ?').run(clientId, id);
    }
  });
}
// "Work finalized" on the pages: `locked` is the name in the tables. `reason` is wanted when the price is below what it cost us.
const logFinal = (id, what, reason, byName) => db.prepare('INSERT INTO finals_log(shipment_id, what, amount, reason, by_name, created_at) SELECT id, ?, cost, ?, ?, ? FROM shipments WHERE id = ?').run(what, reason, byName, now(), id);
const finalsLog = (shipmentId) => db.prepare('SELECT * FROM finals_log WHERE shipment_id = ? ORDER BY id DESC').all(shipmentId);
function lock(shipmentId, byName, reason = '') {
  reprice(shipmentId);
  db.prepare('UPDATE shipments SET locked = 1, locked_at = ?, locked_by = ? WHERE id = ?').run(now(), byName, shipmentId);
  logFinal(shipmentId, 'finalized', reason, byName);
}
// What an admin should know before the charges are final. Empty: nothing stands out.
function finalChecks(shipmentId) {
  const m = shipmentMoney(shipmentId, { expenses: true }), c = shipmentCosts(shipmentId), out = [], bare = noInvoice(c), wait = F.brokerWaiting(c), n = m.unpriced.length;
  if (n && m.extra === null) out.push(n === 1 ? '1 watch has no price' : n + ' watches have no price');
  if (c.leg1Pending) out.push('The first trip has no amount yet');
  if (wait) out.push(`The broker\u2019s fee is an estimate for ${wait === 1 ? '1 watch' : wait + ' watches'}`);
  if (bare.length) out.push('No invoice attached for: ' + bare.map((x) => x.title).join('; '));
  return out;
}
// The costs of a shipment that have no invoice attached. The commission worked out by the board needs none.
const noInvoice = (costs) => costs.items.filter((x) => !x.files.length && x.item !== 'commission');
// Open again: the client no longer sees a price, so one that waits for their answer comes back too.
function unlock(shipmentId, byName, reason) {
  if (db.prepare('SELECT locked FROM shipments WHERE id = ?').get(shipmentId).locked) logFinal(shipmentId, 'reopened', reason, byName);
  db.prepare(`UPDATE shipments SET locked = 0, locked_at = NULL, locked_by = '',
    quote_sent_at = CASE WHEN quote_status = 'accepted' THEN quote_sent_at END, quote_status = CASE WHEN quote_status = 'accepted' THEN 'accepted' ELSE 'none' END WHERE id = ?`).run(shipmentId);
  reprice(shipmentId);
}
// Which watches are on a shipment and whose they are. When this changes on a locked shipment, its charges are not final any more.
const whoseWatches = (shipmentId) => watchesOf(shipmentId).map((w) => w.id + ':' + w.owner_id).sort().join();

// What a client has paid on each of their shipments: Map(shipment id -> amount). A payment made for one shipment counts there; the rest
// of their money goes to the oldest shipments they owe for, then to those with a price that is a draft. Together never more than they paid.
function paidByShipment(clientId, parts = null) {
  const mine = (parts || partsByClient()).get(clientId) || new Map(), out = new Map();
  const ships = db.prepare('SELECT id, status, quote_status, locked FROM shipments ORDER BY collected_at, id').all().filter((s) => mine.has(s.id));
  let loose = db.prepare('SELECT COALESCE(SUM(amount), 0) n FROM topups WHERE client_id = ?').get(clientId).n;
  for (const p of db.prepare('SELECT shipment_id sid, SUM(amount) t FROM payments WHERE client_id = ? GROUP BY shipment_id').all(clientId)) {
    const room = p.sid && mine.has(p.sid) ? Math.max(0, mine.get(p.sid).cost || 0) : 0, here = p.t < 0 ? 0 : Math.min(p.t, room);
    if (here) out.set(p.sid, here);
    loose += p.t - here;
  }
  const owes = (s) => F.isBillable({ ...s, cost: mine.get(s.id).cost });
  for (const s of [...ships.filter(owes), ...ships.filter((x) => !owes(x))]) {
    const cost = mine.get(s.id).cost, had = out.get(s.id) || 0;
    if (loose <= 0 || cost === null || cost <= had) continue;
    const here = Math.min(loose, cost - had);
    out.set(s.id, C.round2(had + here)); loose -= here;
  }
  return out;
}
// Everything about one client's money for the team: the price of every shipment that has one, locked or not, what was taken off, what they
// paid, what is left, what it cost us and what we make. The cost of shipments without a price is in `spent` and `unpricedCost`, not in `made`.
function clientMoney(clientId) {
  const mine = allFigures().byClient.get(clientId) || [], add = (k, list = mine) => C.round2(sumRows(list, (x) => x[k] || 0)), priced = mine.filter((x) => x.billed !== null);
  const o = { gross: add('gross'), discount: add('discount'), writeoff: add('writeoff'), price: add('billed'), spent: add('cost'), broker: add('broker'), made: add('profit'), value: add('value'), watches: sumRows(mine, (x) => x.count), ships: mine.length,
    pricedCost: add('cost', priced), unpricedCost: add('cost', mine.filter((x) => x.billed === null)), priced: priced.length, unpriced: mine.length - priced.length, open: priced.filter((x) => !x.locked).length,
    supplierPaid: add('supplierPaid'), offs: priced.filter((x) => x.discount).map((x) => ({ no: x.shipment_no, amount: x.discount })) };
  o.paid = receivedFrom(clientId); o.left = Math.max(0, C.round2(o.price - o.paid)); o.credit = Math.max(0, C.round2(o.paid - o.price));
  o.costPct = o.value > 0 ? (o.spent / o.value) * 100 : null;
  return o;
}
const receivedFrom = (clientId) => C.round2(db.prepare('SELECT (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE client_id = ?) + (SELECT COALESCE(SUM(amount), 0) FROM topups WHERE client_id = ?) n').get(clientId, clientId).n);
// ---- the money figures, worked out once for every screen ----
//   gross      full price: the watch prices before a discount          billed   gross - discount - writeoff, null without a price
//   paid       what the client paid on it, credit included             left     billed - paid, never below 0
//   credit     what they paid above it, shown on its own               profit   billed - cost, null without a price
// A client's lines are their watches, a shipment's lines are its clients, and the business is its shipments: each level is the sum of the one below.
let figCache = { at: '', value: null };
function allFigures() {
  if (figCache.at === stamp()) return figCache.value;
  const parts = partsByClient(), byClient = new Map(), byShip = new Map(), ships = new Map(db.prepare('SELECT id, shipment_no, locked, status, quote_status FROM shipments').all().map((s) => [s.id, s]));
  for (const [cid, mine] of parts) {
    const paid = paidByShipment(cid, parts), extra = creditOn(cid, mine, paid), u = getUser(cid);
    for (const [sid, p] of mine) {
      const s = ships.get(sid), costs = shipmentCosts(sid), c = costs.clients.find((x) => x.id === cid) || { total: 0, broker: 0, value: 0 }, credit = extra.get(sid) || 0, on = C.round2((paid.get(sid) || 0) + credit);
      const f = { id: cid, sid, name: u ? u.name : 'No client', shipment_no: s.shipment_no, locked: !!s.locked, draft: p.cost !== null && !F.isBillable({ ...s, cost: p.cost }), count: p.watches || 0, value: C.round2(c.value || 0), cost: c.total, broker: c.broker,
        gross: p.gross, discount: p.discount, given: p.given, note: p.discount_note, writeoff: p.writeoff, billed: p.cost === null ? null : C.round2(p.cost), paid: on, credit, left: p.cost === null ? 0 : Math.max(0, C.round2(p.cost - on)), profit: p.cost === null ? null : C.round2(p.cost - c.total) };
      f.costPct = f.value > 0 ? (f.cost / f.value) * 100 : null;
      byClient.set(cid, [...(byClient.get(cid) || []), f]); byShip.set(sid, [...(byShip.get(sid) || []), f]);
    }
  }
  // What we paid the suppliers, over the clients by what each costs.
  for (const [sid, list] of byShip) C.allocateByWeight(shipmentCosts(sid).paid, list.map((x) => x.cost)).forEach((v, i) => { list[i].supplierPaid = v; });
  figCache = { at: stamp(), value: { byClient, byShip } };
  return figCache.value;
}
// Money a client paid above their prices, put on the shipment it was paid for, otherwise on their newest one: Map(shipment id -> amount).
function creditOn(clientId, mine, paid) {
  let rest = C.round2(receivedFrom(clientId) - sumRows([...paid.values()], (x) => x));
  const out = new Map(), put = (sid, v) => { const n = C.round2(Math.min(rest, v)); if (n > 0) { out.set(sid, C.round2((out.get(sid) || 0) + n)); rest = C.round2(rest - n); } };
  for (const x of db.prepare('SELECT shipment_id sid, SUM(amount) t FROM payments WHERE client_id = ? AND shipment_id IS NOT NULL GROUP BY shipment_id ORDER BY shipment_id DESC').all(clientId)) if (mine.has(x.sid)) put(x.sid, x.t - (paid.get(x.sid) || 0));
  const ids = [...mine.keys()].sort((a, b) => b - a), last = ids.find((id) => paid.get(id)) ?? ids.find((id) => mine.get(id).cost !== null) ?? ids[0];
  if (last !== undefined) put(last, rest);
  return out;
}
const addUp = (list) => {
  const add = (k, of = list) => C.round2(sumRows(of, (x) => x[k] || 0)), priced = list.filter((x) => x.billed !== null), value = add('value'), cost = add('cost');
  return { count: sumRows(list, (x) => x.count), value, cost, costPct: value > 0 ? (cost / value) * 100 : null, gross: priced.length ? add('gross') : null, discount: add('discount'), writeoff: add('writeoff'), billed: priced.length ? add('billed') : null,
    paid: add('paid'), left: add('left'), credit: add('credit'), profit: priced.length ? add('profit') : null, pricedCost: add('cost', priced), unpricedCost: add('cost', list.filter((x) => x.billed === null)), draft: priced.some((x) => x.draft),
    supplierPaid: add('supplierPaid'), supplierLeft: C.round2(cost - add('supplierPaid')), cashNow: C.round2(add('paid') - add('supplierPaid')), position: C.round2(add('paid') - cost), offs: list.filter((x) => x.discount).map((x) => ({ name: x.name, no: x.shipment_no, amount: x.discount })) };
};
// The figures of one shipment (with `clients`), of one client on it, of a client everywhere, and of the business.
function shipFigures(shipmentId, clientId = null) {
  const clients = (allFigures().byShip.get(Number(shipmentId)) || []).filter((x) => !clientId || x.id === clientId), no = db.prepare('SELECT shipment_no FROM shipments WHERE id = ?').get(shipmentId);
  return { no: no ? no.shipment_no : '', clients, ...addUp(clients) };
}
const clientFigures = (clientId) => { const list = allFigures().byClient.get(clientId) || [], c = clientMoney(clientId), f = addUp(list); return { ships: list.length, list, ...f, paid: c.paid, left: c.left, credit: c.credit, cashNow: C.round2(c.paid - f.supplierPaid), position: C.round2(c.paid - f.cost) }; };
function businessFigures() {
  const rows = [...allFigures().byShip.values()].map(addUp), sum = (k) => C.round2(sumRows(rows, (x) => x[k] || 0)), people = db.prepare("SELECT id FROM users WHERE role = 'client'").all().map((u) => clientMoney(u.id)), all = (k) => C.round2(sumRows(people, (x) => x[k]));
  const cost = C.round2(sumRows(db.prepare('SELECT id FROM shipments').all(), (s) => shipmentCosts(s.id).total)), supplierPaid = C.round2(sumRows(db.prepare('SELECT id FROM shipments').all(), (s) => shipmentCosts(s.id).paid)), paid = all('paid');
  const list = [...allFigures().byShip.values()].flat().filter((x) => x.billed === null && x.cost > 0);
  return { value: sum('value'), cost, gross: sum('gross'), discount: sum('discount'), writeoff: sum('writeoff'), billed: sum('billed'), paid, left: all('left'), credit: all('credit'), profit: sum('profit'), unpricedCost: C.round2(cost - sum('pricedCost')), pricedCost: sum('pricedCost'),
    noPrice: [...new Set(list.map((x) => x.shipment_no))], supplierPaid, supplierLeft: C.round2(cost - supplierPaid), cashNow: C.round2(paid - supplierPaid), position: C.round2(paid - cost), costPct: sum('value') > 0 ? (cost / sum('value')) * 100 : null };
}
// Whether the clients of each delivered shipment paid for it: Map(shipment id -> 'paid', 'part', 'none' or 'noprice'). 'noprice': nobody on it has a
// price yet, so there is nothing to pay. It is partly paid when money was written down for that very shipment. A box with only our own watches has nothing to pay and is not in it.
function payStates() {
  const parts = partsByClient(), ours = Number(getSettings().own_client) || 0, due = new Map(), out = new Map();
  for (const [cid, mine] of parts) {
    const paid = paidByShipment(cid, parts);
    for (const [sid, p] of mine) {
      if (cid === ours && p.cost === null) continue;
      const o = due.get(sid) || { cost: 0, paid: 0, open: false, priced: false };
      if (p.cost === null) o.open = true; else { o.cost += p.cost; o.priced = true; }
      o.paid += paid.get(sid) || 0; due.set(sid, o);
    }
  }
  const named = new Map(db.prepare('SELECT shipment_id sid, SUM(amount) t FROM payments WHERE shipment_id IS NOT NULL GROUP BY shipment_id').all().map((x) => [x.sid, x.t]));
  for (const s of db.prepare("SELECT id FROM shipments WHERE status = 'Delivered'").all()) {
    const o = due.get(s.id);
    if (!o) continue;
    const pay = F.payOf(o.open ? null : o.cost, Math.max(o.paid, named.get(s.id) || 0));
    out.set(s.id, pay === 'none' && !o.priced ? 'noprice' : pay);
  }
  return out;
}
// Every client on one shipment with both sides of their money, for the shipment page: what we pay for their watches (list cost), what they are
// charged (total), what they paid and what is missing.
function clientsOn(shipmentId) {
  const sh = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId), ws = watchesOf(shipmentId);
  return [...shares(sh, ws)].map(([id, p]) => {
    const u = getUser(id), f = shipFigures(shipmentId).clients.find((x) => x.id === id);
    return { id, name: u.name, no: u.number, said: clientNo(id, shipmentId), watches: ws.filter((w) => w.owner_id === id).map((w) => withOff(w, p)), list: f.cost, total: f.billed, paid: f.paid, missing: f.billed === null ? null : f.left, f };
  }).sort((a, b) => b.watches.length - a.watches.length || a.name.localeCompare(b.name));
}

// The whole money picture for one shipment. Two sides that are deliberately not the same number:
//   our cost  - what the shipment costs us, line by line and watch by watch. Ours alone.
//   the price - what the client is charged. We set it, it is usually less than the full cost,
//               and it is the only figure a client ever sees.
// Expenses (the courier's invoice, commissions) are left out unless asked for.
function shipmentMoney(shipmentId, { watches = null, expenses = false } = {}) {
  const charges = chargesOf(shipmentId);
  const ws = watches || watchesOf(shipmentId);
  const sh = db.prepare('SELECT id, client_id, cost, price_extra, price_extra_label FROM shipments WHERE id = ?').get(shipmentId) || {};
  const perWatch = ws.map((w) => {
    const lines = charges.filter((c) => c.watch_id === w.id);
    return { ...w, lines, cost: lines.reduce((a, c) => a + c.amount, 0), price: w.price };
  });
  const general = charges.filter((c) => !c.watch_id);
  const ourCost = charges.reduce((a, c) => a + c.amount, 0);
  const extra = sh.price_extra === null || sh.price_extra === undefined ? null : sh.price_extra;
  const priced = perWatch.filter((w) => w.price !== null && w.price !== undefined);
  const parts = sh.id ? [...shares(sh, ws).values()] : [], discount = C.round2(sumRows(parts, (p) => p.discount)), writeoff = C.round2(sumRows(parts, (p) => p.writeoff)), gross = C.round2(priced.reduce((a, w) => a + w.price, 0) + (extra || 0));
  const charged = C.round2(gross - discount - writeoff);
  const hasPrice = priced.length > 0 || extra !== null;
  const out = {
    charges, perWatch, general, lines: charges.length,
    ourCost, generalCost: general.reduce((a, c) => a + c.amount, 0),
    extra, extraOff: extra === null || !sh.id ? null : (parts.map((p) => p.each.get(0)).find(Boolean) || null), extraLabel: sh.price_extra_label || 'For the whole shipment',
    hasPrice, charged: hasPrice ? charged : 0, gross, discount, writeoff,
    // Every watch priced, so the client is not shown a part of the total.
    allPriced: ws.length > 0 && priced.length === ws.length,
    unpriced: perWatch.filter((w) => w.price === null || w.price === undefined),
    margin: hasPrice && charged > 0 ? (charged - ourCost) / charged : null
  };
  if (!expenses) return out;
  const costs = shipmentCosts(shipmentId);
  const rows = costs.items;
  const spent = costs.total;
  // What we make is worked out on the clients with a price. The cost of the others is told apart: `unpricedCost`.
  const without = sh.id ? [...shares(sh, ws)].filter(([, p]) => p.cost === null).map(([id]) => id) : [];
  const pricedCost = hasPrice ? C.round2(spent - sumRows(costs.clients.filter((c) => without.includes(c.id)), (c) => c.total)) : 0;
  const byKind = {};
  for (const e of rows) byKind[e.kind || 'Other'] = (byKind[e.kind || 'Other'] || 0) + e.amount;
  return { ...out, expenses: rows, spent, profit: C.round2((hasPrice ? charged : 0) - pricedCost), pricedCost, unpricedCost: C.round2(spent - pricedCost), byKind,
    realMargin: hasPrice && charged > 0 ? (charged - pricedCost) / charged : null };
}

const sumRows = (rows, f) => rows.reduce((a, x) => a + f(x), 0);

// One client's account: what they have been billed, what they have sent us, and what is left.
// Wallet top ups count as money received, so the two ledgers never double count.
function accountFor(clientId, rows = null) {
  // Their own part of every shipment: on one shared with other clients, their watches' prices and nothing of anyone else's.
  const user = rows ? null : getUser(clientId);
  const ships = rows || (user ? clientShipments(user) : []);
  const billable = ships.filter(F.isBillable);
  const billed = C.round2(sumRows(billable, (x) => x.cost)), off = (k) => C.round2(sumRows(billable, (x) => x.part[k] || 0));
  // Only a shipment that is all theirs waits for their own answer.
  const awaiting = ships.filter((x) => x.part.whole && x.quote_status === 'sent');
  const payments = db.prepare('SELECT p.*, s.shipment_no FROM payments p LEFT JOIN shipments s ON s.id = p.shipment_id WHERE p.client_id = ? ORDER BY p.received_at DESC, p.id DESC').all(clientId)
    .map((p) => ({ ...p, shipment_no: p.shipment_id ? clientNo(clientId, p.shipment_id) : '' }));
  const topups = db.prepare('SELECT * FROM topups WHERE client_id = ? ORDER BY created_at DESC, id DESC').all(clientId);
  const paid = C.round2(sumRows(payments, (x) => x.amount) + sumRows(topups, (x) => x.amount));
  return {
    shipments: ships, billable, billed, payments, topups, paid,
    balance: C.round2(billed - paid),
    owed: Math.max(0, C.round2(billed - paid)),
    credit: Math.max(0, C.round2(paid - billed)),
    four: { total: C.round2(billed + off('discount') + off('writeoff')), discount: off('discount'), writeoff: off('writeoff'), paid, left: Math.max(0, C.round2(billed - paid)), credit: Math.max(0, C.round2(paid - billed)) },
    awaiting, awaitingTotal: sumRows(awaiting, (x) => x.cost || 0),
    watchCount: sumRows(ships, (x) => x.part.watches || 1)
  };
}

// Every shipment a client has, priced, for the costs screen in their portal.
// Our own cost lines are stripped out here: a client is only ever shown the price.
function breakdownFor(clientId, rows = null) {
  const user = rows ? null : getUser(clientId);
  return (rows || (user ? clientShipments(user) : [])).map((row) => ({
    ...row, billable: F.isBillable(row),
    charged: row.part.cost || 0, gross: row.part.gross || 0, discount: row.part.discount || 0, writeoff: row.part.writeoff || 0, hasPrice: row.part.cost !== null, extra: row.part.extra, extraLabel: row.price_extra_label || 'For the whole shipment',
    perWatch: row.part.mine.map((w) => ({ id: w.id, watch_no: w.watch_no, watch: w.watch, brand: w.brand, price: w.price, off: w.off, billed: w.billed }))
  }));
}

// Money in, month by month: payments and wallet top ups together, newest month first.
function paidByMonth(limit = 24) {
  const rows = db.prepare(`SELECT substr(received_at, 1, 7) AS m, SUM(amount) AS total, COUNT(*) AS n FROM payments GROUP BY m
    UNION ALL SELECT substr(created_at, 1, 7) AS m, SUM(amount) AS total, COUNT(*) AS n FROM topups GROUP BY m`).all();
  const by = new Map();
  for (const r of rows) {
    const cur = by.get(r.m) || { month: r.m, total: 0, n: 0 };
    cur.total += r.total; cur.n += r.n;
    by.set(r.m, cur);
  }
  const months = [...by.values()].sort((a, b) => b.month.localeCompare(a.month)).slice(0, limit);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  for (const m of months) m.label = MONTHS[Number(m.month.slice(5, 7)) - 1] + ' ' + m.month.slice(0, 4);
  const years = new Map();
  for (const m of by.values()) years.set(m.month.slice(0, 4), (years.get(m.month.slice(0, 4)) || 0) + m.total);
  return { months, years: [...years.entries()].map(([year, total]) => ({ year, total })).sort((a, b) => b.year.localeCompare(a.year)) };
}

// Everything received inside one calendar month, payments and top ups alike.
function paidIn(yearMonth) {
  const a = db.prepare("SELECT COALESCE(SUM(amount), 0) t FROM payments WHERE substr(received_at, 1, 7) = ?").get(yearMonth).t;
  const b = db.prepare("SELECT COALESCE(SUM(amount), 0) t FROM topups WHERE substr(created_at, 1, 7) = ?").get(yearMonth).t;
  return a + b;
}

// Totals per client for the admin money screen: charged, spent, paid, and what is left.
// `charged` is what they owe for (final), `draft` the prices that are not final yet, `price` both together. `made` is `price` less what those
// same shipments cost us; `spent` is the cost of all of them, also the ones without a price.
function clientTotals() {
  const charged = new Map(), spent = new Map(), paid = new Map(), draft = new Map(), price = new Map(), made = new Map();
  const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  // A shipment shared by several clients is split between them: each is charged their own part, and carries the part
  // of what it cost us that falls on their watches. The parts always add up to the shipment.
  const quote = new Map(db.prepare('SELECT id, quote_status, status, locked FROM shipments').all().map((s) => [s.id, s]));
  for (const [cid, parts] of partsByClient()) {
    for (const [sid, p] of parts) {
      if (p.cost === null) continue;
      add(F.isBillable({ ...quote.get(sid), cost: p.cost }) ? charged : draft, cid, p.cost); add(price, cid, p.cost);
      add(made, cid, p.cost - (shipmentCosts(sid).clients.find((c) => c.id === cid) || { total: 0 }).total);
    }
  }
  for (const sid of quote.keys()) for (const c of shipmentCosts(sid).clients) if (c.total) add(spent, c.id, c.total);
  for (const r of db.prepare('SELECT client_id cid, SUM(amount) t FROM payments GROUP BY client_id').all()) add(paid, r.cid, r.t);
  for (const r of db.prepare('SELECT client_id cid, SUM(amount) t FROM topups GROUP BY client_id').all()) add(paid, r.cid, r.t);
  return { charged, draft, price, made, spent, paid };
}

// What a watch usually cost us on each way a shipment goes, and what clients usually paid for it, worked out from the other
// shipments whose costs are complete. `empty` names the watches here that have no price yet. For admins, beside the price boxes.
function usualFor(shipmentId) {
  const here = db.prepare('SELECT id, origin FROM shipments WHERE id = ?').get(shipmentId), ways = new Map();
  const key = (from, to) => ((from || '').trim() + '>' + (to || '').trim()).toLowerCase();
  for (const w of watchesOf(shipmentId)) {
    const from = (here.origin || '').trim(), to = (w.dest || '').trim();
    if (!from || !to) continue;
    const k = key(from, to), o = ways.get(k) || { from, to, n: 0, cost: 0, paidN: 0, paid: 0, on: new Set(), empty: [] };
    if (w.price === null || w.price === undefined) o.empty.push(w.id);
    ways.set(k, o);
  }
  if (!ways.size) return [];
  for (const s of db.prepare('SELECT id, origin, status, quote_status, locked FROM shipments WHERE id <> ?').all(shipmentId)) {
    const mine = watchesOf(s.id).filter((w) => ways.has(key(s.origin, w.dest)));
    if (!mine.length) continue;
    const c = shipmentCosts(s.id);
    for (const w of mine) {
      const o = ways.get(key(s.origin, w.dest));
      if (c.total > 0 && !c.leg1Pending) { o.n++; o.cost += c.byWatch.get(w.id) || 0; o.on.add(s.id); }
      if (w.price > 0 && !F.priceHeld(s)) { o.paidN++; o.paid += w.price; }
    }
  }
  return [...ways.values()].filter((o) => o.n).map((o) => ({ from: o.from, to: o.to, ships: o.on.size, cost: o.cost / o.n, pays: o.paidN ? o.paid / o.paidN : null, empty: o.empty }));
}

// Every shipment with both sides of its money, for the admin money screen.
function moneyBoard() {
  const ours = new Map();
  for (const r of db.prepare('SELECT shipment_id sid, SUM(amount) t FROM charges GROUP BY shipment_id').all()) ours.set(r.sid, r.t);
  return listShipments().map((s) => {
    const c = shipmentCosts(s.id), f = shipFigures(s.id);
    return {
      ...s, charged: s.cost, billable: F.isBillable(s), ourCost: ours.get(s.id) || 0,
      spent: c.total, expenseCount: c.items.length, figs: f, gross: f.gross || 0, discount: f.discount, writeoff: f.writeoff, pricedCost: f.pricedCost, unpricedCost: f.unpricedCost,
      profit: s.cost === null ? -c.total : f.profit || 0, priced: s.cost !== null, draft: s.cost !== null && !F.isBillable(s)
    };
  });
}
// The totals of some rows of the money board, for every page that shows one. A price counts from the moment it is typed; `draft` is the part of
// it that is not final yet. What we made is worked out on the shipments with a price only.
function moneyTotals(rows) {
  const priced = rows.filter((x) => x.priced), draft = priced.filter((x) => x.draft), add = (list, k) => C.round2(sumRows(list, (x) => x[k]));
  const price = add(priced, 'cost'), made = add(priced, 'profit');
  return { ships: rows.length, priced: priced.length, drafts: draft.length, price, draft: add(draft, 'cost'), final: C.round2(price - add(draft, 'cost')),
    gross: add(priced, 'gross'), discount: add(priced, 'discount'), writeoff: add(priced, 'writeoff'), unpricedCost: add(rows, 'unpricedCost'), pricedCost: add(rows, 'pricedCost'),
    spent: add(rows, 'spent'), made, madeDraft: add(draft, 'profit'), avg: priced.length ? price / priced.length : null, margin: price > 0 ? made / price : null };
}

// Whether every page would say the same: the parts of a shipment add up to it, and the clients' totals to the board's. Only reads.
// Returns the shipments and totals that do not agree, without a figure. Empty: all is well.
let agreeCache = { at: '', bad: [] };
function disagreements() {
  if (agreeCache.at === stamp()) return agreeCache.bad;
  const bad = [], near = (a, b) => Math.abs(a - b) < 0.011, board = moneyBoard(), parts = partsByClient(), sum = (m) => [...m.values()].reduce((a, v) => a + v, 0);
  for (const s of board) {
    const c = shipmentCosts(s.id), m = shipmentMoney(s.id, { expenses: true }), theirs = [...parts.values()].map((x) => x.get(s.id)).filter(Boolean);
    if (!near(sumRows(c.items, (x) => x.amount), c.total) || (c.clients.length && !near(sumRows(c.clients, (x) => x.total), c.total))) bad.push(s.shipment_no + ' cost');
    if (s.cost !== null && (!near(sumRows(theirs, (p) => p.cost || 0), s.cost) || !near(m.charged, s.cost) || !near(m.profit, s.cost - m.pricedCost))) bad.push(s.shipment_no + ' price');
  }
  for (const s of board) {
    const f = s.figs;
    for (const [cid, x] of parts) { const p = x.get(s.id); if (p && p.cost !== null && p.watches && !near(sumRows([...p.each.values()], (e) => e.billed), p.cost)) bad.push(s.shipment_no + ' watches of client ' + cid); }
    if (s.cost !== null && (!near(f.billed, s.cost) || !near(f.gross - f.discount - f.writeoff, f.billed) || !near(f.billed - f.paid, f.left - f.credit))) bad.push(s.shipment_no + ' figures');
    if (!near(f.cost, shipmentCosts(s.id).total)) bad.push(s.shipment_no + ' cost of its clients');
  }
  const t = moneyTotals(board), k = clientTotals(), all = businessFigures();
  if (!near(all.billed, t.price) || !near(all.cost, t.spent) || !near(all.profit, t.made) || !near(all.billed - all.paid, all.left - all.credit)) bad.push('the business');
  if (!near(sum(k.charged), t.final)) bad.push('finalized');
  if (!near(sum(k.draft), t.draft)) bad.push('drafts');
  if (!near(sum(k.price), t.price)) bad.push('prices');
  agreeCache = { at: stamp(), bad };
  return bad;
}

// ---- wallet: top-ups minus shipping costs marked "Wallet". Costs on shipments still moving count as pending. ----
function wallet(clientId, everyPart = null) {
  const topups = db.prepare('SELECT COALESCE(SUM(amount), 0) n FROM topups WHERE client_id = ?').get(clientId).n;
  // Of a shipment shared with other clients, only this client's own part comes out of their wallet.
  const parts = (everyPart || partsByClient()).get(clientId) || new Map();
  let charged = 0;
  const pendingItems = [];
  for (const r of db.prepare("SELECT id, status, locked, quote_status FROM shipments WHERE paid_from = 'Wallet' ORDER BY id").all()) {
    const p = parts.get(r.id);
    if (!p || p.cost === null || F.priceHeld(r)) continue;
    if (F.isClosed(r.status)) charged += p.cost;
    else pendingItems.push({ status: r.status, cost: p.cost, shipment_no: clientNo(clientId, r.id) });
  }
  const pending = pendingItems.reduce((a, r) => a + r.cost, 0);
  const balance = topups - charged;
  return { topups, charged, pending, pendingItems, balance, available: balance - pending };
}

// Prices of drafts that a client had already paid on when this rule arrived stand still from now on. No price changes here.
if (db.prepare('PRAGMA user_version').get().user_version < 4) tx(() => {
  for (const { id } of db.prepare("SELECT id FROM users WHERE role = 'client'").all()) holdPaid(id);
  db.exec('PRAGMA user_version = 4');
});

module.exports = {
  db, tx, now, DATA_DIR, UPLOADS,
  getSettings, setSetting, DEFAULTS, nextNumber, numbering,
  createUser, getUser, userCount, addClientByName, clientsNamed, ownClient, settleOwners, giveWatches, partsByClient, shares, partOf, partRow, asShown, clientShipments, realNumbers, clientNo, clientNumbers, reprice, lock, unlock, whoseWatches, paidByShipment, setDiscount, setWriteOff, writeOffs, holds, holdPaid, priceWaiting, billedWatches, shipFigures, clientFigures, businessFigures, brokerRule, fourOf, termsOf, applyTerms, typePrices, termsOn, openPrices, saveTerms, termsLog, clientMoney, payStates, clientsOn, setWatchDiscount, watchOffs, brokerDefaults, setBroker, logRate, rateLog, draftShips, discountOn, pinRates, finalsLog, finalChecks, noInvoice, moneyTotals, disagreements, withClientPictures, asOwn,
  createShipment, addEvent, undoLastEvent, listShipments, listWatches, openRequests, requestsFor, getRequest, shipmentDetail, wallet,
  saveShipmentWatches, syncShipmentWatches, watchesOf, parseAcc, label, EMPTY_WATCH,
  clientSees, chargesOf, expensesOf, legsOf, saveLeg, deleteLeg, invoicesOf, saveInvoice, deleteInvoice, shipmentCalc, shipmentCosts, syncShipmentCost, shipmentMoney, accountFor, breakdownFor, clientTotals, moneyBoard, usualFor, paidByMonth, paidIn
};
