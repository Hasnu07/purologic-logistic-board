// Loads shipments, watches and costs from a prepared list (made from the owner's spreadsheet) into the board.
//
//   node scripts/import-sheet.js <list.json> --client CL-0002|own [--data ./data-demo] [--dry] [--new-if-different]
//
// Safe to run again: a shipment already on the board is found by its watch numbers or by its own
// reference and destination, and is updated in place; the costs this script added before are replaced,
// never doubled. Costs typed in by hand are left alone. --dry shows what would happen and changes nothing.
//
// A watch number on the list (WT-00017) must belong to the same watch on the board: if the serial and the
// reference both differ, the script stops rather than write over a different watch. --new-if-different makes
// it add the listed watches as new ones instead (used on the sample data, where the numbers mean other watches).
const path = require('path');
const fs = require('fs');

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf('--' + name); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const file = args.find((a) => !a.startsWith('--') && a !== flag('client') && a !== flag('data'));
if (!file || !flag('client')) { console.error('Usage: node scripts/import-sheet.js <list.json> --client CL-0002 [--data DIR] [--dry]'); process.exit(1); }
if (flag('data')) process.env.DATA_DIR = path.resolve(String(flag('data')));
const dry = !!flag('dry');
const newIfDifferent = !!flag('new-if-different');
const same = (a, b) => String(a || '').replace(/[^a-z0-9]/gi, '').toLowerCase() === String(b || '').replace(/[^a-z0-9]/gi, '').toLowerCase();

const D = require('../src/db');
const F = require('../src/format');
const { db } = D;
const BY = 'Sheet import';

// --client own: the watches are the company's own. They sit under one owner named Own watches, an account
// nobody can sign in to (it is suspended and its password is thrown away). It is made the first time it is needed.
const OWN_EMAIL = 'own-watches@board.local';
const ownClient = () => {
  const have = db.prepare('SELECT * FROM users WHERE email = ?').get(OWN_EMAIL);
  if (have) return have;
  const u = D.createUser({ role: 'client', name: 'Own watches', email: OWN_EMAIL, password: require('crypto').randomBytes(24).toString('hex') });
  db.prepare("UPDATE users SET status = 'suspended' WHERE id = ?").run(u.id);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(u.id);
};
const own = String(flag('client')).toLowerCase() === 'own';
let client = own ? null : db.prepare("SELECT * FROM users WHERE number = ? AND role = 'client'").get(String(flag('client')));
if (!own && !client) { console.error(`No client with number ${flag('client')}.`); process.exit(1); }
const list = JSON.parse(fs.readFileSync(file, 'utf8')).shipments;

const accessories = (w) => {
  const labels = F.accessoriesFor(w.brand);
  if (w.accessories === 'ALL') return labels.map((label) => ({ label, ok: true, checked: true }));
  const have = w.accessories || [];
  return labels.map((label) => ({ label, ok: have.includes(label), checked: have.length > 0 }));
};
const findWatch = (w, shipmentId) => (w.watch_no && db.prepare('SELECT * FROM watches WHERE watch_no = ?').get(w.watch_no))
  || (shipmentId && w.stock_no && db.prepare('SELECT * FROM watches WHERE shipment_id = ? AND stock_no = ?').get(shipmentId, w.stock_no))
  || (shipmentId && w.serial && db.prepare('SELECT * FROM watches WHERE shipment_id = ? AND lower(serial) = lower(?)').get(shipmentId, w.serial))
  || null;

const report = [];
const DRY = new Error('dry run');
try {
  D.tx(() => {
  if (own) client = ownClient();
  for (const s of list) {
    const line = { ref: s.ref, to: s.destination };
    // 1. Is it on the board already?
    let known = s.watches.map((w) => (w.watch_no ? { w, row: db.prepare('SELECT * FROM watches WHERE watch_no = ?').get(w.watch_no) } : null)).filter((k) => k && k.row);
    // The same number has to mean the same watch. A watch on the board with no serial or reference yet is taken on trust.
    // Serial and reference are sometimes typed into each other's box ("67-01" against "RM 67-01"), so either may match either.
    const key = (x) => String(x || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
    const overlap = (row, w) => [row.serial, row.reference].map(key).filter((k) => k.length >= 3)
      .some((k) => [w.serial, w.reference, w.watch].map(key).some((x) => x && (x === k || x.includes(k) || k.includes(x))));
    const wrong = known.filter(({ w, row }) => (row.serial || row.reference) && !overlap(row, w));
    if (wrong.length && !newIfDifferent) {
      throw new Error(s.ref + ': ' + wrong.map(({ w, row }) => w.watch_no + ' is ' + [row.watch, row.reference, row.serial].filter(Boolean).join(' ') + ' on the board but ' + [w.watch, w.reference, w.serial].filter(Boolean).join(' ') + ' on the list').join('; '));
    }
    if (wrong.length) { known = []; s.watches.forEach((w) => { w.watch_no = ''; }); line.note = 'watch numbers belong to other watches here; added as new'; }
    let id = known.length ? known[0].row.shipment_id : null;
    if (!id) {
      const ex = db.prepare('SELECT id FROM shipments WHERE ext_ref = ? AND lower(trim(destination)) = lower(?)').get(s.ref, s.destination);
      if (ex) id = ex.id;
    }

    if (!id) {
      // 2. New to the board: make the shipment with all its watches, dated as on the sheet.
      id = D.createShipment({
        client_id: client.id, origin: s.origin, destination: s.destination, collected_at: s.date,
        watches: s.watches.map((w) => ({ stock_no: w.stock_no, brand: F.BRANDS.includes(w.brand) ? w.brand : 'Other', watch: w.watch,
          reference: w.reference, serial: w.serial, watch_date: w.watch_date, value: w.value, admin_value: w.value, accessories: accessories(w) }))
      }, BY, s.date);
      db.prepare('UPDATE watches SET admin_value = value WHERE shipment_id = ?').run(id);
      db.prepare('UPDATE shipments SET via = ?, ext_ref = ?, courier = ? WHERE id = ?').run(s.via, s.ref, s.courier || '', id);
      D.addEvent(id, { status: s.status === 'Delivered' ? F.DELIVERED : F.IN_ROUTE, location: s.status === 'Delivered' ? s.destination : s.via, note: 'From the shipments sheet.' }, BY, s.date);
      line.did = 'created';
    } else {
      // 3. Already here: bring the watch details in line with the sheet, and leave its status and destination as they are.
      let n = 0;
      for (const w of s.watches) {
        const row = findWatch(w, id);
        if (!row) { (line.missing = line.missing || []).push(w.watch_no || w.stock_no || w.serial); continue; }
        db.prepare(`UPDATE watches SET stock_no = CASE WHEN ? <> '' THEN ? ELSE stock_no END, brand = ?, watch = ?, reference = ?, serial = ?,
            watch_date = CASE WHEN ? <> '' THEN ? ELSE watch_date END, admin_value = ?, value = COALESCE(value, ?) WHERE id = ?`)
          .run(w.stock_no, w.stock_no, F.BRANDS.includes(w.brand) ? w.brand : 'Other', w.watch, w.reference, w.serial, w.watch_date, w.watch_date, w.value, w.value, row.id);
        n++;
      }
      // Route details are filled in where the board has none; anything already typed there is kept.
      db.prepare(`UPDATE shipments SET ext_ref = ?, via = CASE WHEN via = '' THEN ? ELSE via END, origin = CASE WHEN origin = '' THEN ? ELSE origin END,
          destination = CASE WHEN trim(destination) = '' THEN ? ELSE destination END WHERE id = ?`)
        .run(s.ref, s.via, s.origin, s.destination, id);
      D.syncShipmentWatches(id);
      line.did = `updated ${n} of ${s.watches.length} watches`;
    }

    // 4. The costs from the sheet, replacing whatever this script put there last time.
    const byHand = db.prepare('SELECT COUNT(*) n FROM expenses WHERE shipment_id = ? AND by_name <> ?').get(id, BY).n;
    db.prepare('DELETE FROM expenses WHERE shipment_id = ? AND by_name = ? AND filename = ?').run(id, BY, '');
    for (const c of s.costs) {
      db.prepare(`INSERT INTO expenses(shipment_id, kind, label, payee, amount, note, by_name, created_at, invoice_no, paid, paid_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(id, c.kind, c.label, c.payee || '', c.amount, c.note || '', BY, s.date, c.invoice_no || '', c.paid ? 1 : 0, c.paid ? s.date : null);
    }
    const sh = db.prepare('SELECT shipment_no, status FROM shipments WHERE id = ?').get(id);
    Object.assign(line, { board: sh.shipment_no, status: sh.status, watches: s.watches.length, costs: s.costs.length,
      total: Math.round(s.costs.reduce((a, c) => a + c.amount, 0) * 100) / 100, costsTypedByHand: byHand });
    report.push(line);
  }
  // A dry run does all the work, reads back the result, then undoes it.
  if (dry) throw DRY;
  });
} catch (e) {
  if (e !== DRY) {
  console.error('Nothing was changed. ' + e.message);
  process.exit(1);
  }
}
console.log(JSON.stringify({ dry, client: client.number + ' ' + client.name, shipments: report,
  watches: report.reduce((a, r) => a + r.watches, 0), costTotal: Math.round(report.reduce((a, r) => a + r.total, 0) * 100) / 100 }, null, 1));
