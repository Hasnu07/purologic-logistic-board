// Clears old shipment/client data and imports the exact PUROSANGUE addendum seed data.
const D = require('../src/db');
const { db } = D;
const C = require('../src/calc');

D.setSetting('fx_eur_to_usd', '1.07');
D.setSetting('commission_rate_default', '0.003');
D.setSetting('currency', 'USD');

const parseDate = (dmy) => {
  const [d, m, y] = dmy.split('/');
  return `${y}-${m}-${d}T10:00:00.000Z`;
};

D.tx(() => {
  // Remove old operational data while keeping admin/staff users
  db.exec(`
    DELETE FROM invoice_lines;
    DELETE FROM invoices;
    DELETE FROM leg_watches;
    DELETE FROM legs;
    DELETE FROM expenses;
    DELETE FROM charges;
    DELETE FROM docs;
    DELETE FROM photos;
    DELETE FROM events;
    DELETE FROM watches;
    DELETE FROM shipments;
    DELETE FROM requests;
    DELETE FROM topups;
    DELETE FROM payments;
    DELETE FROM users WHERE role = 'client';
    DELETE FROM counters WHERE key IN ('client', 'watch', 'shipment');
  `);

  const clients = {
    'Alesar GmbH': D.addClientByName('Alesar GmbH', 'Germany'),
    'Lifestyle Germany': D.addClientByName('Lifestyle Germany', 'Germany'),
    'Salva': D.addClientByName('Salva', 'Spain'),
    'Carmelo': D.addClientByName('Carmelo', 'Italy'),
    'Manuel': D.addClientByName('Manuel', 'Italy'),
    'Robin': D.addClientByName('Robin', 'Belgium')
  };

  const shipmentsData = [
    {
      no: 'SHP-001', date: '30/11/2026', origin: 'Dubai', dest: 'Germany', commRate: 0,
      watches: [
        ['Alesar GmbH', '1298', 'Rolex', 'Daydate (grey roman)', '278274 (grey roman)', 6000, 'Germany'],
        ['Alesar GmbH', '1576', 'Rolex', 'Daydate (grey)', '278274 (grey)', 6500, 'Germany'],
        ['Alesar GmbH', '1577', 'Rolex', 'Daydate (aubergine)', '278274 (aubergine)', 6900, 'Germany'],
        ['Alesar GmbH', '1498', 'Rolex', 'Daydate (MOP)', '278273 (MOP)', 10000, 'Germany'],
        ['Alesar GmbH', '1418', 'Rolex', 'Oyster Perpetual (pista)', '126000 (pista)', 6000, 'Germany'],
        ['Alesar GmbH', '1555', 'Rolex', 'Submariner', '126610LN', 9000, 'Germany'],
        ['Alesar GmbH', '1684', 'Rolex', 'Submariner', '126610LN', 8700, 'Germany'],
        ['Alesar GmbH', '1618', 'Rolex', 'GMT Master 2', '126710BLNR', 11900, 'Germany']
      ],
      invoice: {
        no: 'VK 202616925', total: 510,
        lines: [
          { description: 'Import fee 1', amount_orig: 35, category: 'import' },
          { description: 'Import fee 2', amount_orig: 75, category: 'import' },
          { description: 'Import fee 3', amount_orig: 150, category: 'import' },
          { description: 'Export Germany', amount_orig: 250, category: 'export', destination: 'Germany' }
        ]
      }
    },
    {
      no: 'SHP-002', date: '12/02/2026', origin: 'Dubai', dest: 'hand delivery', commRate: 0.003,
      watches: [
        ['Lifestyle Germany', '1382', 'Rolex', 'Daytona', '126500LN', 22000, 'Germany'],
        ['Lifestyle Germany', '1583', 'Rolex', 'Daytona', '126515LN', 50000, 'Germany'],
        ['Lifestyle Germany', '1719', 'Rolex', 'Daytona Tiffany', '126518LN Tiffany', 59000, 'Germany'],
        ['Lifestyle Germany', '1602', 'Rolex', 'Sky Dweller (blue)', '336934 blue', 13000, 'Germany'],
        ['Lifestyle Germany', '1392', 'Rolex', 'GMT Master 2', '126711CHNR', 11500, 'Germany'],
        ['Lifestyle Germany', '1560', 'Rolex', 'Daytona', '126508', 54000, 'Germany']
      ],
      invoice: {
        no: 'VK 202617578', total: 310,
        lines: [
          { description: 'Import fee 1', amount_orig: 35, category: 'import' },
          { description: 'Import fee 2', amount_orig: 75, category: 'import' },
          { description: 'Import fee 3', amount_orig: 150, category: 'import' },
          { description: 'Import fee 4', amount_orig: 50, category: 'import' }
        ]
      }
    },
    {
      no: 'SHP-003', date: '08/12/2026', origin: 'Dubai', dest: 'Germany / Spain', commRate: 0.003,
      watches: [
        ['Lifestyle Germany', '1489', 'Rolex', 'DeepSea', '126067 deepsea', 18000, 'Kaufbeuren'],
        ['Lifestyle Germany', '1730', 'Rolex', 'GMT Master 2', '126720VTNR', 11000, 'Kaufbeuren'],
        ['Lifestyle Germany', '1381', 'Rolex', 'Sky Dweller', '336934', 15000, 'Kaufbeuren'],
        ['Lifestyle Germany', '1762', 'Rolex', 'Daytona (Baguette)', '126506 (Baguette)', 70000, 'Kaufbeuren'],
        ['Salva', '1842', 'Rolex', 'Daytona Tiffany', '126518LN', 50000, 'Valencia']
      ],
      invoice: {
        no: 'VK 202617599', total: 810,
        lines: [
          { description: 'Import fee 1', amount_orig: 35, category: 'import' },
          { description: 'Import fee 2', amount_orig: 75, category: 'import' },
          { description: 'Import fee 3', amount_orig: 150, category: 'import' },
          { description: 'Export Kaufbeuren', amount_orig: 350, category: 'export', destination: 'Kaufbeuren' },
          { description: 'Export Valencia', amount_orig: 200, category: 'export', destination: 'Valencia' }
        ]
      }
    },
    {
      no: 'SHP-004', date: '15/12/2026', origin: 'Dubai', dest: 'Italy / Spain', commRate: 0.003,
      watches: [
        ['Carmelo', 'WT-00017', 'Rolex', 'Daytona Rainbow Everose', '116505', 40000, 'Marcianise'],
        ['Carmelo', 'WT-00018', 'Rolex', 'Yacht-Master 40 Everose', '116655', 21000, 'Marcianise'],
        ['Carmelo', 'WT-00019', 'Rolex', 'Daytona Everose Oysterflex', '116515LN', 32000, 'Marcianise'],
        ['Carmelo', 'WT-00020', 'Rolex', 'Daytona White Gold Black Diamond Dial', '116519', 21000, 'Marcianise'],
        ['Carmelo', 'WT-00021', 'Rolex', 'Daytona Panda Black', '126500LN', 26000, 'Marcianise'],
        ['Carmelo', 'WT-00022', 'Rolex', 'Daytona Panda Black', '126500LN', 26000, 'Marcianise'],
        ['Carmelo', 'WT-00023', 'Rolex', 'Day-Date 36 Platinum Diamond Dial', '118206', 23000, 'Marcianise'],
        ['Carmelo', 'WT-00024', 'Audemars Piguet', 'Royal Oak 41 Silver Dial', '15400ST', 32000, 'Marcianise'],
        ['Carmelo', 'WT-00025', 'Patek Philippe', 'Nautilus Annual Calendar Moon Phase', '5726', 69000, 'Marcianise'],
        ['Carmelo', 'WT-00026', 'Patek Philippe', 'Nautilus Chronograph', '5980', 91000, 'Marcianise'],
        ['Manuel', 'WT-00027', 'Rolex', 'Daytona White Gold Blue Dial', '116509', 28000, 'Marcianise'],
        ['Salva', 'WT-00028', 'Richard Mille', 'RM 67-01', 'RM 67-01', 130000, 'Valencia']
      ],
      invoice: {
        no: 'VK 202617616', total: 910,
        lines: [
          { description: 'Import fee 1', amount_orig: 35, category: 'import' },
          { description: 'Import fee 2', amount_orig: 75, category: 'import' },
          { description: 'Import fee 3', amount_orig: 150, category: 'import' },
          { description: 'Export Marcianise', amount_orig: 400, category: 'export', destination: 'Marcianise' },
          { description: 'Export Valencia', amount_orig: 250, category: 'export', destination: 'Valencia' }
        ]
      }
    },
    {
      no: 'SHP-005', date: '17/12/2026', origin: 'Dubai', dest: 'hand carry', commRate: 0.003,
      watches: [
        ['Robin', '1834', 'Audemars Piguet', 'Royal Oak Selfwinding', '15550ST.OO.1356ST.06', 120000, 'Belgium'],
        ['Robin', '1524', 'Audemars Piguet', 'Royal Oak Double Balance', '15407ST.OO.1220ST.02', 29000, 'Belgium']
      ],
      invoice: {
        no: 'VK 202617623', total: 637,
        lines: [
          { description: 'Import fee 1', amount_orig: 35, category: 'import' },
          { description: 'Import fee 2', amount_orig: 75, category: 'import' },
          { description: 'Import fee 3', amount_orig: 150, category: 'import' },
          { description: 'EXW Dubai', amount_orig: 327, category: 'import' },
          { description: 'Import fee 4', amount_orig: 50, category: 'import' }
        ]
      }
    }
  ];

  for (const s of shipmentsData) {
    const dt = parseDate(s.date);
    const firstClient = clients[s.watches[0][0]];
    const id = D.createShipment({
      client_id: firstClient.id,
      origin: s.origin,
      destination: s.dest,
      collected_at: dt,
      watches: s.watches.map(([cName, stockNo, brand, model, ref, price, dest]) => ({
        client_id: clients[cName].id,
        stock_no: stockNo,
        brand,
        watch: model,
        reference: ref,
        value: price,
        destination: dest
      }))
    }, 'Admin', dt);

    db.prepare('UPDATE shipments SET shipment_no = ?, leg1_usd = 450, commission_rate = ? WHERE id = ?')
      .run(s.no, s.commRate, id);

    D.saveLeg(id, {
      pos: 1,
      from_loc: 'Dubai',
      to_loc: 'Belgium',
      mode: 'Hand-carried',
      note: 'Leg 1 (Dubai -> Belgium)'
    });

    D.saveInvoice(id, {
      invoice_no: s.invoice.no,
      issuer: 'Ferrari Group',
      inv_date: dt.slice(0, 10),
      currency: 'EUR',
      declared_total: s.invoice.total
    }, s.invoice.lines, 'Admin');
  }
});

let grandTotal = 0;
let totalWatchValue = 0;
let totalWatches = 0;
for (const row of db.prepare('SELECT id, shipment_no FROM shipments ORDER BY id').all()) {
  const calc = D.shipmentCalc(row.id);
  grandTotal = C.round2(grandTotal + calc.total_cost);
  totalWatchValue = C.round2(totalWatchValue + calc.total_watch_value);
  for (const c of calc.clients) {
    totalWatches += c.watches.length;
    console.log(`${row.shipment_no} | ${c.client_name.padEnd(18)} | Leg1: ${c.leg1_usd.toFixed(2).padStart(6)} | Imp: ${c.import_usd.toFixed(2).padStart(6)} | Exp: ${c.export_usd.toFixed(2).padStart(6)} | Comm: ${c.commission_usd.toFixed(2).padStart(7)} | Total: ${c.total_usd.toFixed(2).padStart(7)}`);
  }
}
console.log(`Watches: ${totalWatches} | Watch Value: ${totalWatchValue} | Grand Total: ${grandTotal.toFixed(2)}`);
