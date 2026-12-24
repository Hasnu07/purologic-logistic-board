const assert = require('node:assert/strict');
const C = require('../src/calc');

const settings = { fx_eur_to_usd: 1.07, commission_rate_default: 0.003 };

function mkWatches(clientId, name, dest, prices) {
  return prices.map((p, i) => ({
    id: `${clientId}-${i + 1}`,
    client_id: clientId,
    client_name: name,
    destination: dest,
    price_usd: p
  }));
}

function mkInv(no, lines) {
  return { invoice_no: no, currency: 'EUR', lines };
}

const fixtures = [
  {
    shipment: { id: 'SHP-001', leg1_usd: 450, commission_rate: 0 },
    watches: mkWatches(1, 'Alesar GmbH', 'Germany', [6000, 6500, 6900, 10000, 6000, 9000, 8700, 11900]),
    invoices: [mkInv('VK 202616925', [
      { amount_eur: 35, category: 'import' },
      { amount_eur: 75, category: 'import' },
      { amount_eur: 150, category: 'import' },
      { amount_eur: 250, category: 'export', destination: 'Germany' }
    ])]
  },
  {
    shipment: { id: 'SHP-002', leg1_usd: 450 },
    watches: mkWatches(2, 'Lifestyle Germany', 'Germany', [22000, 50000, 59000, 13000, 11500, 54000]),
    invoices: [mkInv('VK 202617578', [
      { amount_eur: 35, category: 'import' },
      { amount_eur: 75, category: 'import' },
      { amount_eur: 150, category: 'import' },
      { amount_eur: 50, category: 'import' }
    ])]
  },
  {
    shipment: { id: 'SHP-003', leg1_usd: 450 },
    watches: [
      ...mkWatches(2, 'Lifestyle Germany', 'Kaufbeuren', [18000, 11000, 15000, 70000]),
      ...mkWatches(3, 'Salva', 'Valencia', [50000])
    ],
    invoices: [mkInv('VK 202617599', [
      { amount_eur: 35, category: 'import' },
      { amount_eur: 75, category: 'import' },
      { amount_eur: 150, category: 'import' },
      { amount_eur: 350, category: 'export', destination: 'Kaufbeuren' },
      { amount_eur: 200, category: 'export', destination: 'Valencia' }
    ])]
  },
  {
    shipment: { id: 'SHP-004', leg1_usd: 450 },
    watches: [
      ...mkWatches(4, 'Carmelo', 'Marcianise', [40000, 21000, 32000, 21000, 26000, 26000, 23000, 32000, 69000, 91000]),
      ...mkWatches(5, 'Manuel', 'Marcianise', [28000]),
      ...mkWatches(3, 'Salva', 'Valencia', [130000])
    ],
    invoices: [mkInv('VK 202617616', [
      { amount_eur: 35, category: 'import' },
      { amount_eur: 75, category: 'import' },
      { amount_eur: 150, category: 'import' },
      { amount_eur: 400, category: 'export', destination: 'Marcianise' },
      { amount_eur: 250, category: 'export', destination: 'Valencia' }
    ])]
  },
  {
    shipment: { id: 'SHP-005', leg1_usd: 450 },
    watches: mkWatches(6, 'Robin', 'Germany', [120000, 29000]),
    invoices: [mkInv('VK 202617623', [
      { amount_eur: 35, category: 'import' },
      { amount_eur: 75, category: 'import' },
      { amount_eur: 150, category: 'import' },
      { amount_eur: 327, category: 'import', description: 'EXW Dubai' },
      { amount_eur: 50, category: 'import' }
    ])]
  }
];

const expected = [
  ['SHP-001', 'Alesar GmbH', 450.00, 278.20, 267.50, 0.00, 995.70],
  ['SHP-002', 'Lifestyle Germany', 450.00, 331.70, 0.00, 628.50, 1410.20],
  ['SHP-003', 'Lifestyle Germany', 312.80, 193.38, 374.50, 342.00, 1222.68],
  ['SHP-003', 'Salva', 137.20, 84.82, 214.00, 150.00, 586.02],
  ['SHP-004', 'Carmelo', 318.09, 196.65, 398.70, 1143.00, 2056.44],
  ['SHP-004', 'Manuel', 23.38, 14.45, 29.30, 84.00, 151.13],
  ['SHP-004', 'Salva', 108.53, 67.10, 267.50, 390.00, 833.13],
  ['SHP-005', 'Robin', 450.00, 681.59, 0.00, 447.00, 1578.59]
];

// Test 1 & 2: Exact match to cent & client totals sum to shipment total
const rows = [];
let grandTotal = 0;
for (const f of fixtures) {
  const res = C.calculateShipment({ ...f, settings });
  const sumClients = C.round2(res.clients.reduce((a, c) => a + c.total_usd, 0));
  assert.equal(sumClients, res.total_cost, `${f.shipment.id}: client totals must equal shipment total`);
  grandTotal = C.round2(grandTotal + res.total_cost);
  for (const c of res.clients) {
    rows.push([f.shipment.id, c.client_name, c.leg1_usd, c.import_usd, c.export_usd, c.commission_usd, c.total_usd]);
  }
}
assert.deepEqual(rows, expected, 'Acceptance table mismatch');
assert.equal(grandTotal, 8833.89, 'Grand total must be 8833.89');

// Test 3: Changing FX to 1.10 recalculates every total
const resFx110 = C.calculateShipment({ ...fixtures[0], settings: { fx_eur_to_usd: 1.10, commission_rate_default: 0.003 } });
assert.equal(resFx110.import_usd, 286.00);
assert.equal(resFx110.export_usd, 275.00);
assert.equal(resFx110.total_cost, 1011.00);

// Test 4: Invoice EUR line sum validation rejects mismatch
const badInv = C.validateInvoiceLines(500, [{ amount_orig: 200 }, { amount_orig: 250 }]);
assert.equal(badInv.ok, false);
assert.equal(badInv.diff, 50);
const goodInv = C.validateInvoiceLines(450, [{ amount_orig: 200 }, { amount_orig: 250 }]);
assert.equal(goodInv.ok, true);

// Test 5: Shipment with no Leg 1 shows warning and excludes Leg 1
const noLeg1 = C.calculateShipment({
  shipment: { id: 'SHP-PENDING', leg1_usd: null },
  watches: mkWatches(1, 'Alesar GmbH', 'Germany', [10000]),
  invoices: [],
  settings
});
assert.equal(noLeg1.leg1_pending, true);
assert.equal(noLeg1.leg1_usd, 0);
assert.ok(noLeg1.warnings.includes('Leg 1 pending'));

// Test 6: Multi-currency (USD no conversion), per-watch expense, and multi-leg expense
const flex = C.calculateShipment({
  shipment: { id: 'SHP-FLEX', leg1_usd: 0, commission_rate: 0 },
  watches: [
    { id: 10, client_id: 1, client_name: 'Carmelo', destination: 'Madrid', price_usd: 25000 },
    { id: 11, client_id: 2, client_name: 'Salva', destination: 'Valencia', price_usd: 50000 }
  ],
  legs: [
    { id: 1, from_loc: 'Dubai', to_loc: 'Belgium', amount_orig: 300, currency: 'USD', watch_ids: [10, 11] },
    { id: 2, from_loc: 'Belgium', to_loc: 'Valencia', amount_orig: 120, currency: 'USD', watch_ids: [11] }
  ],
  expenses: [
    { description: 'Special strap', watch_id: 10, amount_orig: 50, currency: 'USD' }
  ],
  settings
});
assert.equal(flex.clients[0].other_usd, 150.00); // 100 from leg1 (25k/75k * 300) + 50 watch-specific
assert.equal(flex.clients[1].other_usd, 320.00); // 200 from leg1 + 120 from leg2
assert.equal(flex.total_cost, 470.00);

console.log('ALL CALCULATION TESTS PASSED!');
