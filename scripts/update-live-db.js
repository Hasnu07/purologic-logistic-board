// Updates the live uploaded DB in-place for SHP-001..SHP-005 and adds SHP-006 (Leg 1 only).
const D = require('../src/db');
const { db } = D;
const C = require('../src/calc');

D.setSetting('fx_eur_to_usd', '1.07');
D.setSetting('commission_rate_default', '0.003');
D.setSetting('currency', 'USD');

function findOrCreateClient(name, city = '') {
  const row = db.prepare("SELECT * FROM users WHERE role = 'client' AND LOWER(name) = LOWER(?)").get(name);
  if (row) return row;
  return D.addClientByName(name, city);
}

D.tx(() => {
  const alesar = findOrCreateClient('Alesar GmbH', 'Germany');
  const lifestyle = findOrCreateClient('Lifestyle Germany', 'Germany');
  const salva = findOrCreateClient('Salva', 'Spain');
  const carmelo = findOrCreateClient('Carmello', 'Italy');
  const manuel = db.prepare("SELECT * FROM users WHERE id = 4").get() || findOrCreateClient('Manuel', 'Italy');
  const robin = findOrCreateClient('Robin', 'Belgium');
  const aron = findOrCreateClient('Aron', 'Belgium');
  const arben = findOrCreateClient('Arben', 'Belgium');
  const daniel = findOrCreateClient('Daniel González Fabelo', 'Belgium');

  // Update watch owners & destinations in-place (preserving watch IDs, photos, docs)
  const setWatch = db.prepare('UPDATE watches SET client_id = ?, destination = ? WHERE id = ?');

  // SHP-001 (id=10)
  for (let id = 24; id <= 31; id++) setWatch.run(alesar.id, 'Germany', id);
  db.prepare('UPDATE shipments SET client_id = ?, leg1_usd = 450, commission_rate = 0 WHERE id = 10').run(alesar.id);

  // SHP-002 (id=11)
  for (let id = 32; id <= 37; id++) setWatch.run(lifestyle.id, 'Germany', id);
  db.prepare('UPDATE shipments SET client_id = ?, leg1_usd = 450, commission_rate = 0.003 WHERE id = 11').run(lifestyle.id);

  // SHP-003 (id=12)
  for (let id = 38; id <= 41; id++) setWatch.run(lifestyle.id, 'Kaufbeuren', id);
  setWatch.run(salva.id, 'Valencia', 42);
  db.prepare('UPDATE shipments SET client_id = ?, leg1_usd = 450, commission_rate = 0.003 WHERE id = 12').run(lifestyle.id);

  // SHP-004 (id=7)
  for (let id = 11; id <= 20; id++) setWatch.run(carmelo.id, 'Marcianise', id);
  setWatch.run(manuel.id, 'Marcianise', 21);
  setWatch.run(salva.id, 'Valencia', 22);
  db.prepare('UPDATE shipments SET client_id = ?, leg1_usd = 450, commission_rate = 0.003 WHERE id = 7').run(carmelo.id);

  // SHP-005 (id=13)
  setWatch.run(robin.id, 'Belgium', 43);
  setWatch.run(robin.id, 'Belgium', 44);
  db.prepare('UPDATE shipments SET client_id = ?, leg1_usd = 450, commission_rate = 0.003 WHERE id = 13').run(robin.id);

  // Ensure Leg 1 & invoices exist for SHP-001..SHP-005
  db.prepare("UPDATE expenses SET category = 'ignored' WHERE shipment_id IN (7, 10, 11, 12, 13)").run();
  const invoicesSpec = [
    {
      sid: 10, date: '2026-11-30', no: 'VK 202616925', total: 510,
      lines: [
        { description: 'Import fee 1', amount_orig: 35, category: 'import' },
        { description: 'Import fee 2', amount_orig: 75, category: 'import' },
        { description: 'Import fee 3', amount_orig: 150, category: 'import' },
        { description: 'Export Germany', amount_orig: 250, category: 'export', destination: 'Germany' }
      ]
    },
    {
      sid: 11, date: '2026-02-12', no: 'VK 202617578', total: 310,
      lines: [
        { description: 'Import fee 1', amount_orig: 35, category: 'import' },
        { description: 'Import fee 2', amount_orig: 75, category: 'import' },
        { description: 'Import fee 3', amount_orig: 150, category: 'import' },
        { description: 'Import fee 4', amount_orig: 50, category: 'import' }
      ]
    },
    {
      sid: 12, date: '2026-12-08', no: 'VK 202617599', total: 810,
      lines: [
        { description: 'Import fee 1', amount_orig: 35, category: 'import' },
        { description: 'Import fee 2', amount_orig: 75, category: 'import' },
        { description: 'Import fee 3', amount_orig: 150, category: 'import' },
        { description: 'Export Kaufbeuren', amount_orig: 350, category: 'export', destination: 'Kaufbeuren' },
        { description: 'Export Valencia', amount_orig: 200, category: 'export', destination: 'Valencia' }
      ]
    },
    {
      sid: 7, date: '2026-12-15', no: 'VK 202617616', total: 910,
      lines: [
        { description: 'Import fee 1', amount_orig: 35, category: 'import' },
        { description: 'Import fee 2', amount_orig: 75, category: 'import' },
        { description: 'Import fee 3', amount_orig: 150, category: 'import' },
        { description: 'Export Marcianise', amount_orig: 400, category: 'export', destination: 'Marcianise' },
        { description: 'Export Valencia', amount_orig: 250, category: 'export', destination: 'Valencia' }
      ]
    },
    {
      sid: 13, date: '2026-12-17', no: 'VK 202617623', total: 637,
      lines: [
        { description: 'Import fee 1', amount_orig: 35, category: 'import' },
        { description: 'Import fee 2', amount_orig: 75, category: 'import' },
        { description: 'Import fee 3', amount_orig: 150, category: 'import' },
        { description: 'EXW Dubai', amount_orig: 327, category: 'import' },
        { description: 'Import fee 4', amount_orig: 50, category: 'import' }
      ]
    }
  ];

  for (const spec of invoicesSpec) {
    if (!D.legsOf(spec.sid).length) {
      D.saveLeg(spec.sid, { pos: 1, from_loc: 'Dubai', to_loc: 'Belgium', mode: 'Hand-carried', note: 'Leg 1 (Dubai -> Belgium)' });
    }
    const existingInv = D.invoicesOf(spec.sid).find((i) => i.invoice_no === spec.no);
    if (!existingInv) {
      D.saveInvoice(spec.sid, {
        invoice_no: spec.no,
        issuer: 'Ferrari Group',
        inv_date: spec.date,
        currency: 'EUR',
        declared_total: spec.total
      }, spec.lines, 'Admin');
    }
  }

  // Add SHP-006 (Leg 1 only) if not already present
  const existing6 = db.prepare("SELECT id FROM shipments WHERE shipment_no = 'SHP-006'").get();
  if (!existing6) {
    const dt6 = '2026-12-28T10:00:00.000Z';
    const shp6Watches = [
      [aron.id, 'Patek Philippe', 'Nautilus', '7118/1300R-001', '7957266/6928091', 130000],
      [arben.id, 'Rolex', 'Cosmograph Daytona', '116519LN', 'K6437658', 40000],
      [arben.id, 'Rolex', 'Datejust 31', '278278', '97R221J2', 40000],
      [arben.id, 'Patek Philippe', 'Cubitus', '5821/1A-001', '7687810/6689645', 80000],
      [arben.id, 'Patek Philippe', 'Nautilus', '5711/1A-014', '5711A014', 130000],
      [arben.id, 'Rolex', 'Explorer 40', '224270', '111321Z5', 8000],
      [arben.id, 'Rolex', 'Datejust 36', '126234', 'D59771G9', 9500],
      [arben.id, 'Rolex', 'Oyster Perpetual 36', '126000', 'G445E992', 7000],
      [lifestyle.id, 'Rolex', 'Cosmograph Daytona', '126500LN', '523P86H8', 27000],
      [daniel.id, 'Rolex', 'Datejust', '126200', 'IU1131V3', 35000]
    ];
    const id6 = D.createShipment({
      client_id: arben.id,
      origin: 'Dubai',
      destination: 'Belgium',
      collected_at: dt6,
      watches: shp6Watches.map(([client_id, brand, watch, reference, serial, value]) => ({
        client_id, brand, watch, reference, serial, value, destination: 'Belgium'
      }))
    }, 'Admin', dt6);
    db.prepare("UPDATE shipments SET shipment_no = 'SHP-006', leg1_usd = NULL, commission_rate = 0.003 WHERE id = ?").run(id6);
    D.addEvent(id6, { status: 'In route to delivery address', location: 'Dubai -> Belgium', note: 'Leg 1 in transit' }, 'Admin', dt6);
    D.saveLeg(id6, { pos: 1, from_loc: 'Dubai', to_loc: 'Belgium', mode: 'Hand-carried', note: 'Leg 1 only' });
  }
});

let grand1to5 = 0;
for (const row of db.prepare('SELECT id, shipment_no FROM shipments ORDER BY shipment_no').all()) {
  const calc = D.shipmentCalc(row.id);
  if (row.shipment_no !== 'SHP-006') grand1to5 = C.round2(grand1to5 + calc.total_cost);
  console.log(`=== ${row.shipment_no} (id=${row.id}) | Watch Val: ${calc.total_watch_value} | Warnings: ${calc.warnings.join(', ') || 'None'} ===`);
  for (const c of calc.clients) {
    console.log(`  ${c.client_name.padEnd(24)} | Leg1: ${String(c.leg1_usd.toFixed(2)).padStart(6)} | Imp: ${c.import_usd.toFixed(2).padStart(6)} | Exp: ${c.export_usd.toFixed(2).padStart(6)} | Comm: ${c.commission_usd.toFixed(2).padStart(7)} | Total: ${c.total_usd.toFixed(2).padStart(7)}`);
  }
}
console.log('SHP-001..SHP-005 Grand Total:', grand1to5.toFixed(2));
