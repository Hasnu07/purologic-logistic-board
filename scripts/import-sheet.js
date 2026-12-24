// Loads shipments, watches and costs from a prepared list (made from the owner's spreadsheet) into the board.
//
//   node scripts/import-sheet.js <list.json> --client CL-0002|own [--data DIR] [--dry] [--new-if-different] [--only-these] [--use-refs]
//
// One line of the list is one shipment. Its watches can go to different places and belong to different
// clients, so a shipment already spread over several shipments on the board is brought together into one:
// each watch keeps the client it had, and its destination from the list.
//
// Safe to run again: a shipment is found by its watch numbers or by its own reference, and is updated in
// place. Costs this script added before are replaced, never doubled; costs typed in by hand are left alone.
//
//   --client          who owns a watch that has no owner on the board. "own" means the company's own watches.
//                     A shipment or a watch on the list can also name its client with "owner": a client number
//                     (CL-0003) or a name. A name the board does not have yet is added as a client, by name only.
//                     That is for watches new to the board: a watch already there keeps the client it has.
//   --dry             do everything, report it, then undo it. Nothing is changed.
//   --new-if-different  a watch number on the list that belongs to a different watch on the board is added
//                     as a new watch instead of stopping (for the sample data, where the numbers mean other watches).
//   --only-these      afterwards, remove every shipment that is not on the list, with its pictures and papers.
//   --sheet-status    a shipment already on the board moves to the status the list gives it (On the way, Delivered),
//                     with a tracking update dated as on the list. Without it the board's own status is left alone.
//                     A shipment the board already shows as Delivered is never moved back.
//   --use-refs        the list's own shipment numbers (SHP-001) become the board's shipment numbers, and new
//                     shipments carry on from the highest one (SHP-006).  Asked for by the owner: their sheet's
//                     numbers are the ones they work with.
const path = require('path');
const fs = require('fs');

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf('--' + name); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const file = args.find((a) => !a.startsWith('-') && a !== flag('client') && a !== flag('data'));
const USAGE = 'Usage: node scripts/import-sheet.js <list.json> --client CL-0002|own [--data DIR] [--dry] [--new-if-different] [--only-these] [--use-refs] [--sheet-status]';
// A flag this script does not know stops it: a mistyped --dry must never turn into a real run.
const unknown = args.filter((a) => a.startsWith('-') && !['--client', '--data', '--dry', '--new-if-different', '--only-these', '--use-refs', '--sheet-status'].includes(a));
if (unknown.length) { console.error('Nothing was changed. Not a flag of this script: ' + unknown.join(' ') + '\n' + USAGE); process.exit(1); }
if (!file || !flag('client')) { console.error(USAGE); process.exit(1); }
if (flag('data')) process.env.DATA_DIR = path.resolve(String(flag('data')));
const dry = !!flag('dry');
const newIfDifferent = !!flag('new-if-different');
const onlyThese = !!flag('only-these');
const useRefs = !!flag('use-refs');
const sheetStatus = !!flag('sheet-status');

const D = require('../src/db');
const F = require('../src/format');
const { db } = D;
const BY = 'Sheet import';

// --client own: the watches are the company's own. They sit under one client of their own (D.ownClient), a client
// kept by name only, with no sign-in. It is made the first time it is needed and can be renamed on the Clients page.
const own = String(flag('client')).toLowerCase() === 'own';
let client = own ? null : db.prepare("SELECT * FROM users WHERE number = ? AND role = 'client'").get(String(flag('client')));
if (!own && !client) { console.error(`No client with number ${flag('client')}.`); process.exit(1); }
const list = JSON.parse(fs.readFileSync(file, 'utf8')).shipments;
// Every watch on the list gets every field, empty where the list has none.
for (const s of list) s.watches = s.watches.map((w) => ({ watch_no: '', stock_no: '', brand: '', watch: '', reference: '', serial: '', watch_date: '', value: null, destination: '', accessories: [], ...w }));

const key = (x) => String(x || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
// Serial and reference are sometimes typed into each other's box ("67-01" against "RM 67-01"), so either may match either.
const sameWatch = (row, w) => [row.serial, row.reference].map(key).filter((k) => k.length >= 3)
  .some((k) => [w.serial, w.reference, w.watch].map(key).some((x) => x && (x === k || x.includes(k) || k.includes(x))));
const accessories = (w) => {
  const labels = F.accessoriesFor(w.brand);
  if (w.accessories === 'ALL') return labels.map((label) => ({ label, ok: true, checked: true }));
  const have = w.accessories || [];
  return labels.map((label) => ({ label, ok: have.includes(label), checked: have.length > 0 }));
};
const brandOf = (w) => (F.BRANDS.includes(w.brand) ? w.brand : 'Other');
// The list knows two states: delivered, or still on the way.
const statusOf = (s) => (s.status === 'Delivered' ? F.DELIVERED : F.IN_ROUTE);
// The client a line of the list names, by number or by name. A name the board does not know becomes a new client.
const clientsAdded = [];
const named = new Map();
const ownerNamed = (text) => {
  const t = String(text || '').trim().replace(/\s+/g, ' ');
  if (!t) return null;
  if (named.has(t.toLowerCase())) return named.get(t.toLowerCase());
  let u = db.prepare("SELECT * FROM users WHERE role = 'client' AND number = ? COLLATE NOCASE").get(t) || null;
  if (!u) {
    const prefix = D.getSettings().prefix_client.toLowerCase();
    if (prefix && t.toLowerCase().startsWith(prefix) && /^\d+$/.test(t.slice(prefix.length))) throw new Error(`No client with number ${t}.`);
    const same = D.clientsNamed(t);
    if (same.length > 1) throw new Error(`${same.length} clients are called ${t}: name the one you mean by its number (${same.map((x) => x.number).join(', ')}).`);
    u = same[0] || null;
  }
  if (!u) { u = D.addClientByName(t); clientsAdded.push(u.number + ' ' + u.name); }
  named.set(t.toLowerCase(), u);
  return u;
};
const removeFiles = [];
// Deletes a shipment and remembers its uploaded files, which are removed from disk once everything is saved.
const dropShipment = (id) => {
  for (const t of ['photos', 'docs', 'expenses']) for (const r of db.prepare(`SELECT filename FROM ${t} WHERE shipment_id = ?`).all(id)) if (r.filename) removeFiles.push(r.filename);
  db.prepare('DELETE FROM shipments WHERE id = ?').run(id);
};

const report = [];
const removed = [];
let requestsRemoved = 0;
const DRY = new Error('dry run');
try {
  D.tx(() => {
    if (own) client = D.ownClient();
    const kept = new Set();
    for (const s of list) {
      const line = { ref: s.ref, to: [...new Set(s.watches.map((w) => w.destination).filter(Boolean))].join(' + ') };
      const destOf = (w) => (w.destination && w.destination !== s.destination ? w.destination : '');
      // Who a watch new to the board belongs to: the client its line names, else the shipment's, else the one given with --client.
      const whoOf = (w) => ownerNamed(w.owner) || ownerNamed(s.owner) || client;

      // 1. Which of its watches are on the board already, and is each really the same watch?
      let known = s.watches.map((w) => (w.watch_no ? { w, row: db.prepare('SELECT * FROM watches WHERE watch_no = ?').get(w.watch_no) } : null)).filter((k) => k && k.row);
      const wrong = known.filter(({ w, row }) => (row.serial || row.reference) && !sameWatch(row, w));
      if (wrong.length && !newIfDifferent) {
        throw new Error(s.ref + ': ' + wrong.map(({ w, row }) => w.watch_no + ' is ' + [row.watch, row.reference, row.serial].filter(Boolean).join(' ') + ' on the board but ' + [w.watch, w.reference, w.serial].filter(Boolean).join(' ') + ' on the list').join('; '));
      }
      if (wrong.length) { known = []; s.watches.forEach((w) => { w.watch_no = ''; }); line.note = 'watch numbers belong to other watches here; added as new'; }

      // 2. The shipment to work on: the one holding most of those watches, or the one with this reference, or a new one.
      const tally = new Map();
      known.forEach(({ row }) => tally.set(row.shipment_id, (tally.get(row.shipment_id) || 0) + 1));
      let id = [...tally.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0])[0] || null;
      if (!id) { const ex = db.prepare('SELECT id FROM shipments WHERE ext_ref = ? ORDER BY id LIMIT 1').get(s.ref); if (ex) id = ex.id; }

      if (!id) {
        // The shipment is opened for the client with the most watches on it; the other clients' watches carry their own name.
        const who = s.watches.map((w) => whoOf(w).id);
        const main = [...new Set(who)].sort((a, b) => who.filter((x) => x === b).length - who.filter((x) => x === a).length)[0] || client.id;
        id = D.createShipment({
          client_id: main, origin: s.origin, destination: s.destination, collected_at: s.date,
          watches: s.watches.map((w, i) => ({ client_id: who[i] === main ? null : who[i], stock_no: w.stock_no, destination: destOf(w), brand: brandOf(w), watch: w.watch,
            reference: w.reference, serial: w.serial, watch_date: w.watch_date, value: w.value, accessories: accessories(w) }))
        }, BY, s.date);
        db.prepare('UPDATE watches SET admin_value = value WHERE shipment_id = ?').run(id);
        db.prepare('UPDATE shipments SET via = ?, ext_ref = ?, courier = ? WHERE id = ?').run(s.via, s.ref, s.courier || '', id);
        D.addEvent(id, { status: statusOf(s), location: s.status === 'Delivered' ? s.destination : s.via, note: 'From the shipments sheet.' }, BY, s.date);
        line.did = 'created';
      } else {
        const target = db.prepare('SELECT * FROM shipments WHERE id = ?').get(id);
        let updated = 0, moved = 0, added = 0;
        const emptied = new Set();
        for (const w of s.watches) {
          const row = (w.watch_no && db.prepare('SELECT * FROM watches WHERE watch_no = ?').get(w.watch_no))
            || (w.stock_no && db.prepare('SELECT * FROM watches WHERE shipment_id = ? AND stock_no = ?').get(id, w.stock_no))
            || (w.serial && db.prepare('SELECT * FROM watches WHERE shipment_id = ? AND lower(serial) = lower(?)').get(id, w.serial)) || null;
          if (!row) {
            // On the list but not on the board: add it to this shipment.
            const who = whoOf(w);
            D.saveShipmentWatches(id, [...D.watchesOf(id), { client_id: who.id === target.client_id ? null : who.id, stock_no: w.stock_no, destination: destOf(w), brand: brandOf(w), watch: w.watch, reference: w.reference,
              serial: w.serial, watch_date: w.watch_date, value: w.value, admin_value: w.value, accessories: accessories(w) }]);
            added++; continue;
          }
          let owner = row.client_id;
          if (row.shipment_id !== id) {
            // It sits in another shipment: bring it over, with its pictures and its price lines, and keep its client.
            const from = db.prepare('SELECT * FROM shipments WHERE id = ?').get(row.shipment_id);
            owner = row.client_id || from.client_id;
            db.prepare('UPDATE watches SET shipment_id = ? WHERE id = ?').run(id, row.id);
            db.prepare('UPDATE photos SET shipment_id = ? WHERE watch_id = ?').run(id, row.id);
            db.prepare('UPDATE charges SET shipment_id = ? WHERE watch_id = ?').run(id, row.id);
            emptied.add(from.id); moved++;
          }
          db.prepare(`UPDATE watches SET client_id = ?, destination = ?, stock_no = CASE WHEN ? <> '' THEN ? ELSE stock_no END, brand = ?, watch = ?,
              reference = ?, serial = ?, watch_date = CASE WHEN ? <> '' THEN ? ELSE watch_date END, admin_value = ?, value = COALESCE(value, ?) WHERE id = ?`)
            .run(owner && owner !== target.client_id ? owner : null, destOf(w), w.stock_no, w.stock_no, brandOf(w), w.watch, w.reference, w.serial,
              w.watch_date, w.watch_date, w.value, w.value, row.id);
          updated++;
        }
        // A shipment left with no watches has given everything to this one: its papers and costs follow, then it goes.
        for (const old of emptied) {
          // A shipment that keeps some watches is put back in step with what is left on it.
          if (db.prepare('SELECT COUNT(*) n FROM watches WHERE shipment_id = ?').get(old).n) { D.syncShipmentWatches(old); D.syncShipmentCost(old); continue; }
          for (const t of ['docs', 'expenses', 'charges', 'photos']) db.prepare(`UPDATE ${t} SET shipment_id = ? WHERE shipment_id = ?`).run(id, old);
          db.prepare('UPDATE payments SET shipment_id = ? WHERE shipment_id = ?').run(id, old);
          (line.joined = line.joined || []).push(db.prepare('SELECT shipment_no FROM shipments WHERE id = ?').get(old).shipment_no);
          db.prepare('DELETE FROM shipments WHERE id = ?').run(old);
        }
        // Route details are filled in where the board has none; anything already typed there is kept.
        db.prepare(`UPDATE shipments SET ext_ref = ?, via = CASE WHEN via = '' THEN ? ELSE via END, origin = CASE WHEN origin = '' THEN ? ELSE origin END,
            destination = CASE WHEN trim(destination) = '' THEN ? ELSE destination END WHERE id = ?`).run(s.ref, s.via, s.origin, s.destination, id);
        const pos = new Map(s.watches.map((w, i) => [w.watch_no || w.stock_no || w.serial, i]));
        for (const r of db.prepare('SELECT id, watch_no, stock_no, serial FROM watches WHERE shipment_id = ?').all(id)) {
          const p = pos.get(r.watch_no) ?? pos.get(r.stock_no) ?? pos.get(r.serial);
          if (p !== undefined) db.prepare('UPDATE watches SET pos = ? WHERE id = ?').run(p, r.id);
        }
        D.syncShipmentWatches(id);
        if (moved) D.syncShipmentCost(id);
        D.settleOwners(id);
        if (sheetStatus && target.status !== statusOf(s) && target.status !== F.DELIVERED) {
          // Dated as on the list, unless the board already has a later update: then it is dated now, so it stays the latest.
          const last = db.prepare('SELECT MAX(created_at) m FROM events WHERE shipment_id = ?').get(id).m;
          const late = last && new Date(last) >= new Date(s.date);
          D.addEvent(id, { status: statusOf(s), location: s.status === 'Delivered' ? s.destination : s.via,
            note: 'From the shipments sheet' + (late ? ', dated ' + String(s.date).slice(0, 10) + ' there.' : '.') }, BY, late ? D.now() : s.date);
          line.statusWas = target.status;
        }
        line.did = `updated ${updated} of ${s.watches.length} watches` + (moved ? `, ${moved} brought in from another shipment` : '') + (added ? `, ${added} added` : '');
      }

      // 3. The costs from the sheet, replacing whatever this script put there last time.
      const byHand = db.prepare('SELECT COUNT(*) n FROM expenses WHERE shipment_id = ? AND by_name <> ?').get(id, BY).n;
      db.prepare('DELETE FROM expenses WHERE shipment_id = ? AND by_name = ? AND filename = ?').run(id, BY, '');
      // An earlier line that has had its invoice attached stays as it is, and is not added a second time.
      const stays = db.prepare('SELECT label FROM expenses WHERE shipment_id = ? AND by_name = ?').all(id, BY).map((r) => r.label);
      for (const c of s.costs) {
        if (stays.includes(c.label)) continue;
        db.prepare(`INSERT INTO expenses(shipment_id, kind, label, payee, amount, note, by_name, created_at, invoice_no, paid, paid_at)
          VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(id, c.kind, c.label, c.payee || '', c.amount, c.note || '', BY, s.date, c.invoice_no || '', c.paid ? 1 : 0, c.paid ? s.date : null);
      }
      if (kept.has(id)) throw new Error(s.ref + ' lands on a shipment another line of the list already used.');
      kept.add(id);
      s.boardId = id;
      const sh = db.prepare('SELECT shipment_no, status FROM shipments WHERE id = ?').get(id);
      const owners = [...new Set(D.watchesOf(id).map((w) => w.owner_name))];
      Object.assign(line, { board: sh.shipment_no, status: sh.status, watches: db.prepare('SELECT COUNT(*) n FROM watches WHERE shipment_id = ?').get(id).n, owners,
        costs: s.costs.length, total: Math.round(s.costs.reduce((a, c) => a + c.amount, 0) * 100) / 100, costsTypedByHand: byHand });
      report.push(line);
    }

    // The list's own numbers become the shipment numbers, and the counter carries on after the highest.
    if (useRefs) {
      const parts = list.map((s) => /^(.*?)(\d+)$/.exec(s.ref)).filter(Boolean);
      if (parts.length !== list.length) throw new Error('Every reference must end in a number to be used as a shipment number.');
      const prefix = parts[0][1];
      if (parts.some((p) => p[1] !== prefix)) throw new Error('The references do not share one prefix.');
      for (const s of list) {
        const id = s.boardId;
        const clash = db.prepare('SELECT id FROM shipments WHERE shipment_no = ? AND id <> ?').get(s.ref, id);
        if (clash) throw new Error(`${s.ref} is already the number of another shipment.`);
        db.prepare('UPDATE shipments SET shipment_no = ? WHERE id = ?').run(s.ref, id);
      }
      D.setSetting('prefix_shipment', prefix);
      D.setSetting('pad_shipment', String(Math.max(...parts.map((p) => p[2].length))));
      // The counter never goes back: it carries on after the highest number on the list or already on the board.
      const onBoard = db.prepare('SELECT shipment_no FROM shipments').all().map((r) => (r.shipment_no.startsWith(prefix) ? Number(r.shipment_no.slice(prefix.length)) || 0 : 0));
      db.prepare("INSERT INTO counters(key, value) VALUES('shipment', ?) ON CONFLICT(key) DO UPDATE SET value = ?").run(...Array(2).fill(Math.max(...parts.map((p) => Number(p[2])), ...onBoard)));
      for (const r of report) r.board = r.ref;
    }

    // 4. Only the list: everything else on the board goes.
    if (onlyThese) {
      for (const r of db.prepare('SELECT id, shipment_no FROM shipments ORDER BY id').all()) {
        if (kept.has(r.id)) continue;
        removed.push(r.shipment_no);
        dropShipment(r.id);
      }
      // Collection requests that are finished go too, with their pictures. One still open is a client waiting: it stays.
      for (const p of db.prepare("SELECT p.filename FROM request_photos p JOIN requests r ON r.id = p.request_id WHERE r.status <> 'open'").all()) removeFiles.push(p.filename);
      requestsRemoved = db.prepare("DELETE FROM requests WHERE status <> 'open'").run().changes;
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
if (!dry) for (const f of removeFiles) fs.unlink(path.join(D.UPLOADS, path.basename(f)), () => {});
console.log(JSON.stringify({ dry, owner: client.number + ' ' + client.name, clientsAdded, shipments: report, removed, requestsRemoved,
  watches: report.reduce((a, r) => a + r.watches, 0), costTotal: Math.round(report.reduce((a, r) => a + r.total, 0) * 100) / 100 }, null, 1));
