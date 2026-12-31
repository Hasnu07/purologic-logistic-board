// The figures of "PuroLogic pricing and discount fixes", step by step, on an empty board of its own: part of npm test. It never opens the real data.
// Every step is typed through the forms people use. After each one all totals have to agree: watches, clients, shipments and the business.
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-steps-'));
process.env.DATA_DIR = dir;
process.env.PORT = process.env.TEST_PORT || '3189';
for (const k of ['SMTP_HOST', 'SMTP_URL', 'MAIL_FROM', 'RELEASE']) delete process.env[k];
const D = require('../src/db'), F = require('../src/format'), Excel = require('exceljs'), { hashPw } = require('../src/password');
const PW = 'only-for-tests-2026', B = `http://127.0.0.1:${process.env.PORT}`;
const user = (role, name, email) => D.createUser({ role, name, email, password: PW, pw_hash: hashPw(PW), must_change: 0 });
let bad = 0, n = 0;
const ok = (what, right, got = '') => { n++; if (!right) { bad++; console.log('WRONG:', what, got === '' ? '' : JSON.stringify(got)); } };
const is = (what, got, want) => ok(what, typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) < 0.005 : got === want, { got, want });
async function signIn(email) {
  const jar = {};
  const go = async (url, body, raw) => {
    const r = await fetch(B + url, { redirect: 'manual', ...(body ? { method: 'POST', body: new URLSearchParams(body) } : {}), headers: { origin: B, cookie: Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ') } });
    for (const c of r.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); jar[k] = v.join('='); }
    if (raw) return Buffer.from(await r.arrayBuffer());
    r.html = (await r.text()).replace(/&#36;/g, '$').replace(/&#39;/g, "'").replace(/&minus;/g, '\u2212');
    return r;
  };
  if ((await go('/login', { email, password: PW })).status !== 302) throw new Error('Could not sign in as ' + email);
  return go;
}
const words = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

(async () => {
  require('../server');
  await new Promise((r) => setTimeout(r, 300));
  user('admin', 'Boss', 'boss@test.invalid');
  const a = await signIn('boss@test.invalid');
  const agree = (when) => { const d = D.disagreements(); ok('all totals agree ' + when, !d.length, d); };
  await a('/admin/settings', { bk_small: '', bk_small_unit: 'fix', bk_big: '0.9', bk_big_unit: 'pct', bk_line: '40000' });
  const client = async (name, email, terms) => { const u = user('client', name, email), id = typeof u === 'object' ? u.id : Number(u); if (terms) await a(`/admin/clients/${id}/terms`, terms); return id; };
  const make = async (owner, list, of = {}) => {
    const b = { client_id: owner, origin: 'Dubai', destination: 'Belgium', watch_count: list.length };
    list.forEach(([name, value], i) => { Object.assign(b, { ['brand_' + i]: 'Rolex', ['watch_' + i]: name, ['reference_' + i]: 'R' + name, ['value_' + i]: value, ['owner_' + i]: of[name] || '' }); });
    await a('/admin/shipments', b); return D.db.prepare('SELECT MAX(id) AS id FROM shipments').get().id;
  };
  const watch = (id, name) => D.billedWatches(id).find((w) => w.watch === name);
  const at = (what, id, cost, billed) => { const f = D.shipFigures(id); is(what + ': cost', f.cost, cost); is(what + ': billed', f.billed, billed); agree('after ' + what); return f; };
  const pay = (c, id, amount) => a(`/admin/clients/${c}/payment`, { amount, shipment_id: id, method: 'Cash' });
  const off = (c, id, w, value, note = 'agreed by phone') => a(`/admin/clients/${c}/discount`, { shipment_id: id, watch_id: w || '', value, unit: 'money', note });
  const extra = (id, amount) => a(`/admin/shipments/${id}/expenses`, { kind: 'Other', label: 'Extra', amount, currency: 'USD' });
  const T = { t_low: '0.5', t_low_kind: 'pct', t_off: '', t_off_kind: 'pct' };

  // ---- the first table: the price follows the cost where the admin says so ----
  const A0 = await client('Table Alpha', 'ta@test.invalid', { ...T, t_off: '10' }), B0 = await client('Table Bravo', 'tb@test.invalid', T);
  const t = await make(A0, [['A1', 40000], ['A2', 60000]]);
  at('Alpha\u2019s two watches', t, 900, 1260);
  await a(`/admin/shipments/${t}/calc-settings`, { leg1_usd: '400' }); at('first trip', t, 1300, 1620);
  const old = D.watchesOf(t), sh = D.db.prepare('SELECT * FROM shipments WHERE id = ?').get(t);
  const edit = { client_id: A0, origin: 'Dubai', destination: 'Belgium', collected_at: F.toLocalInput(sh.collected_at), watch_count: 3 };
  [...old, { watch: 'B1', value: 100000, owner: B0 }].forEach((w, i) => Object.assign(edit, { ['watch_id_' + i]: w.id || '', ['brand_' + i]: 'Rolex', ['watch_' + i]: w.watch, ['reference_' + i]: 'R' + w.watch, ['value_' + i]: w.value, ['owner_' + i]: w.owner || '' }));
  await a(`/admin/shipments/${t}/edit`, edit);
  const f3 = at('Bravo\u2019s watch', t, 2200, 3040); is('the discount is on Alpha only', f3.offs.map((o) => o.name + o.amount).join(), 'Table Alpha160');
  await pay(A0, t, 1440); await pay(B0, t, 500); at('payments', t, 2200, 3040);
  const a1 = watch(t, 'A1').id;
  await off(A0, t, a1, 100); at('$100 off the first watch, 10% is larger', t, 2200, 3040);
  await off(A0, t, a1, 200); at('$200 off the first watch', t, 2200, 3000);
  await extra(t, 200); at('a $200 cost after payment leaves the price', t, 2400, 3000);
  is('what it would be', D.priceWaiting(t).next, 3200);
  ok('the page says the price stays', words((await a('/admin/shipments/' + t)).html).includes('The price stays at $3,000'));
  is('Alpha keeps the $40 credit', D.shipFigures(t, A0).credit, 40);
  await a(`/admin/shipments/${t}/follow`, {}); at('the new price, once confirmed', t, 2400, 3200);
  await a(`/admin/clients/${A0}/discount`, { shipment_id: t, value: 0, all: 1 }); at('discount taken back', t, 2400, 3230);
  await a(`/admin/clients/${A0}/discount`, { shipment_id: t, value: 0, all: 1, none: 1 }); at('no discount at all', t, 2400, 3400);
  await a(`/admin/clients/${A0}/discount`, { shipment_id: t, value: 0 }); at('the usual discount again', t, 2400, 3230);
  await a(`/admin/clients/${B0}/writeoff`, { shipment_id: t }); const wb = D.shipFigures(t, B0); ok('a write-off is not a discount', wb.writeoff > 0 && !wb.discount && !wb.left, wb); agree('after a write-off');
  await a(`/admin/clients/${B0}/writeoff`, { shipment_id: t, undo: 1 }); is('the write-off is taken back', D.shipFigures(t, B0).writeoff, 0);
  await a(`/admin/shipments/${t}/delete`, { confirm: sh.shipment_no }); const gone = !D.db.prepare('SELECT 1 FROM shipments WHERE id = ?').get(t);
  if (!gone) for (const q of ['payments', 'expenses', 'watch_discounts', 'discounts', 'price_holds', 'shipment_terms', 'events', 'watches']) try { D.db.exec(`DELETE FROM ${q}`); } catch { /* another shape */ }
  if (!gone) D.db.prepare('DELETE FROM shipments').run();
  else D.db.exec('DELETE FROM payments');

  // ---- the full module test ----
  const A = await client('TEST Alpha', 'alpha@test.invalid', { ...T, t_off: '10' }), Br = await client('TEST Bravo', 'bravo@test.invalid', T);
  const list = words((await a('/admin/clients')).html); ok('1. terms on both', list.includes('10% off') || (list.match(/0\.5/g) || []).length >= 2, list.slice(0, 300));
  const id = await make(A, [['A1', 40000], ['A2', 60000], ['B1', 100000]], { B1: Br });
  at('2. shipment', id, 1800, 2660);
  await a(`/admin/shipments/${id}/calc-settings`, { leg1_usd: '400' }); at('3. first trip', id, 2200, 3040);
  const com = words((await a('/admin/commission')).html); ok('4. broker $1,800, $900 each', com.includes('$1,800') && (com.match(/\$900/g) || []).length >= 2);
  ok('4. the rule is told', words((await a('/admin/shipments/' + id)).html).includes(D.brokerRule(id)));
  for (const [w, d, b] of [['A1', 64, 576], ['A2', 96, 864], ['B1', 0, 1600]]) { const x = watch(id, w); is(`5. ${w} discount`, x.off, d); is(`5. ${w} billed`, x.billed, b);
    const p = words((await a(`/admin/watches?w=${x.watch_no}`)).html); ok(`5. the panel of ${w} shows ${b}`, p.includes(F.money(b, 'USD')) && !p.includes('$3,040'), [x.watch_no, p.split('Full price')[1] || p.slice(-900)]); }
  await pay(A, id, 1440); await pay(Br, id, 500); await a(`/admin/shipments/${id}/cost-paid`, { item: 'leg1' });
  const f6 = D.shipFigures(id); is('6. owed', f6.left, 1100); is('6. profit', f6.profit, 840); is('6. cash now', f6.cashNow, 1540);
  await off(A, id, watch(id, 'A1').id, 200); const f7 = D.shipFigures(id, A); is('7. Alpha billed', f7.billed, 1400); is('7. credit', f7.credit, 40); is('7. paid', f7.paid, 1440); is('7. Bravo unchanged', D.shipFigures(id, Br).billed, 1600); agree('after 7');
  await a(`/admin/clients/${A}/discount`, { shipment_id: id, value: 0, all: 1 }); const f8 = D.shipFigures(id, A); is('8. Alpha billed', f8.billed, 1440); is('8. the 10% is back', f8.discount, 160); is('8. credit', f8.credit, 0);
  await extra(id, 200); is('9. profit', at('9. price stands still', id, 2400, 3040).profit, 640);
  const no = await a(`/admin/shipments/${id}/final`, { reason: '' }); ok('10. not without a yes', no.status === 302 && D.shipFigures(id).draft);
  ok('10. missing invoices are listed', /invoice/i.test(words((await a('/admin/shipments/' + id)).html).split('Still missing')[1] || ''));
  await a(`/admin/shipments/${id}/final`, { reason: '', sure: '1' }); ok('10. finalized', !D.shipFigures(id).draft); at('10. finalized', id, 2400, 3040);

  // 11. each client: their own four figures and nothing of ours
  // Two of them are also real amounts of Alpha's: $1,600 is their full price, $640 the full price of A1.
  const hidden = ['commission', 'Actual cost', 'profit', 'supplier', '$2,400', '$640', '$2,200', '$3,040', '$1,800', 'agreed by phone'];
  for (const [email, own, other, four] of [['alpha@test.invalid', 'A1', ['B1', 'Bravo', '$1,600'], ['Total cost $1,600', 'Discount \u2212 $160', 'Paid $1,440', 'Remaining $0']], ['bravo@test.invalid', 'B1', ['A1', 'A2', 'Alpha', '$1,440'], ['Total cost $1,600', 'Discount $0', 'Paid $500', 'Remaining $1,100']]]) {
    const go = await signIn(email), seen = new Set(['/client']), todo = ['/client'];
    while (todo.length) {
      const url = todo.shift(), html = (await go(url)).html, w = words(html);
      for (const x of [...hidden.filter((h) => !(h === '$640' && own === 'A1')), ...other.filter((o) => !(o === '$1,600' && own === 'A1'))]) ok(`11. ${email} ${url} hides ${x}`, !w.toLowerCase().includes(x.toLowerCase()));
      if (url === '/client/account' || url === '/client/shipments/' + id) for (const x of four) ok(`11. ${email} ${url} says ${x}`, w.replace(/\u2212\s*/g, '\u2212 ').replace(/\.00\b/g, '').includes(x), w.slice(0, 900));
      for (const m of html.matchAll(/href="(\/client[^"#]*)/g)) { const u = m[1].replace(/&amp;/g, '&'); if (!seen.has(u) && seen.size < 40) { seen.add(u); todo.push(u); } }
    }
    ok(`11. ${email} sees their watch`, words((await go('/client/shipments/' + id)).html).includes(own)); ok('11. pages were opened', seen.size > 3, seen.size);
  }
  // 12 and 13
  const C = await client('TEST Charlie', 'charlie@test.invalid'), c1 = await make(C, [['C1', 50000]]);
  const deliver = (x) => a('/admin/shipments/deliver-all', { ids: x });
  await deliver(c1); is('12. delivered', D.db.prepare('SELECT status FROM shipments WHERE id = ?').get(c1).status, 'Delivered');
  let b = D.businessFigures(); is('12. unpriced cost', b.unpricedCost, 450); is('12. profit', b.profit, 640);
  ok('12. No price yet', words((await a('/admin/shipments?tab=delivered')).html).includes('No price yet')); is('12. pay state', D.payStates().get(c1), 'noprice');
  await deliver(id); is('13. partly paid', D.payStates().get(id), 'part'); at('13. delivered', id, 2400, 3040);

  b = D.businessFigures();
  const want = { cost: 2850, billed: 3040, paid: 1940, left: 1100, profit: 640, unpricedCost: 450, supplierPaid: 400, supplierLeft: 2450, cashNow: 1540, position: -910 };
  for (const [k, v] of Object.entries(want)) is('final ' + k, b[k], v);
  const m = (v) => (v < 0 ? '\u2212' : '') + F.money(Math.abs(v), 'USD'), on = { '/admin': Object.keys(want), '/admin/costs': Object.keys(want).filter((k) => k !== 'x'), '/admin/money': ['cost', 'billed', 'profit', 'unpricedCost', 'supplierPaid', 'supplierLeft', 'cashNow', 'position'].filter((k) => k !== 'cost'), '/admin/reports': ['cost', 'billed', 'paid', 'profit', 'unpricedCost', 'supplierPaid', 'supplierLeft', 'cashNow', 'position'], '/admin/spend': ['cost', 'supplierPaid', 'supplierLeft'] };
  for (const [url, keys] of Object.entries(on)) { const w = words((await a(url)).html); for (const k of keys) ok(`${url} shows ${k} ${m(want[k])}`, w.includes(m(want[k])), w.slice(300, 1500)); }

  // the downloads
  const wb1 = new Excel.Workbook(); await wb1.xlsx.load(await a('/admin/shipments/export.xlsx', null, true)); const sums = {}; wb1.getWorksheet('Summary').eachRow((r) => { sums[r.getCell(1).value] = r.getCell(2).value; });
  for (const [k, v] of [['Total cost', 2850], ['Billed', 3040], ['Received from clients', 1940], ['Clients owe', 1100], ['Profit on priced shipments', 640], ['Cost with no price yet', 450], ['Paid to suppliers', 400], ['Not paid to suppliers yet', 2450], ['Cash now', 1540], ['Position if all costs paid', -910]]) is('Excel: ' + k, sums[k], v);
  for (const s of wb1.worksheets) { const head = s.getRow(1).values || [], i = head.indexOf('Billed'); if (i < 0) continue; let sum = 0; s.eachRow((r, no) => { const v = r.getCell(i).value; if (no > 1 && typeof v === 'number') sum += v; }); is(`Excel, ${s.name}: billed adds up`, sum, 3040); }
  ok('PDF opens', (await a('/admin/shipments/export.pdf', null, true)).subarray(0, 4).toString() === '%PDF');
  // WhatsApp carries the four figures of that client only
  const T2 = require('../src/tell'), u = D.db.prepare('SELECT * FROM users WHERE id = ?').get(A), mine = D.clientShipments(u).map(D.asShown)[0], text = T2.tellText(u, mine, 'http://x', 'USD');
  ok('WhatsApp says the four figures', ['Total cost: $1,600', 'Paid: $1,440', 'Remaining: $0'].every((x) => text.includes(x)) && !/3,040|2,400|640\b.*profit|B1/.test(text), text);
  ok('an email says no amount', !T2.tellText(u, mine, 'http://x').includes('$'));
  agree('at the end');
})().catch((e) => { bad++; console.log('STOPPED:', e.stack); }).finally(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad ? `${bad} of ${n} checks are wrong` : `All ${n} step checks are right`);
  process.exit(bad ? 1 : 0);
});
