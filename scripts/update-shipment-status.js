#!/usr/bin/env node
// Update shipment statuses and add cost data
const D = require('../src/db.js');

// Shipments 1-5: completed with cost
// Shipment 6: in progress with cost
const updates = [
  { id: 1, status: 'Completed', cost: 545.70 },   // leg1_usd 450 + 95.70 other
  { id: 2, status: 'Completed', cost: 545.70 },
  { id: 3, status: 'Completed', cost: 545.70 },
  { id: 4, status: 'Completed', cost: 545.70 },
  { id: 5, status: 'Completed', cost: 545.70 },
  { id: 6, status: 'In Progress', cost: 0 }       // 6th is in progress, no cost yet or partial
];

const stmt = D.db.prepare('UPDATE shipments SET status = ?, cost = ? WHERE id = ?');

updates.forEach(u => {
  stmt.run(u.status, u.cost, u.id);
  console.log(`✓ SHP-${String(u.id).padStart(3,'0')}: status="${u.status}", cost=${u.cost}`);
});

console.log('\nVerifying updates:');
const result = D.db.prepare('SELECT id, shipment_no, status, cost FROM shipments WHERE id BETWEEN 1 AND 6 ORDER BY id').all();
result.forEach(s => {
  console.log(`  SHP-${String(s.id).padStart(3,'0')}: status="${s.status}", cost=${s.cost}`);
});
