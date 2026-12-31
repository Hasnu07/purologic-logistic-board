// Checks every rule about money on a board of its own with made-up shipments: npm test. It never opens the real data.
// Everything is typed through the same forms people use, so the routes are checked too. Exits 1 when anything is wrong.
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-test-'));
process.env.DATA_DIR = dir;
process.env.PORT = process.env.TEST_PORT || '3189';
for (const k of ['SMTP_HOST', 'SMTP_URL', 'MAIL_FROM', 'RELEASE']) delete process.env[k];
const D = require('../src/db'), F = require('../src/format'), { hashPw } = require('../src/password');
const PW = 'only-for-tests-2026';
const user = (role, name, email) => D.createUser({ role, name, email, password: PW, pw_hash: hashPw(PW), must_change: 0 });
let bad = 0, n = 0;
const ok = (what, right, got = '') => { n++; if (!right) { bad++; console.log('WRONG:', what, got === '' ? '' : JSON.stringify(got)); } };
const is = (what, got, want) => ok(what, typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) < 0.005 : got === want, { got, want });
const B = `http://127.0.0.1:${process.env.PORT}`;
async function signIn(email) {
  const jar = {};
  const go = async (url, body) => {
    const r = await fetch(B + url, { redirect: 'manual', ...(body ? { method: 'POST', body: new URLSearchParams(body) } : {}), headers: { origin: B, cookie: Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ') } });
    for (const c of r.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); jar[k] = v.join('='); }
    r.html = (await r.text()).replace(/&#36;/g, '$').replace(/&#39;/g, "'");
    return r;
  };
  const r = await go('/login', { email, password: PW });
  if (r.status !== 302) throw new Error('Could not sign in as ' + email);
  return go;
}
const row = (id) => D.db.prepare('SELECT * FROM shipments WHERE id = ?').get(id), money = (id) => D.shipmentMoney(id, { expenses: true });

(async () => {
  require('../server');
  const mk = (role, name, mail) => { const u = user(role, name, mail); return typeof u === 'object' ? u.id : Number(u); };
  mk('admin', 'Boss', 'boss@test.test'); mk('staff', 'Team', 'team@test.test');
  const c1 = mk('client', 'Client One', 'one@test.test'), c2 = mk('client', 'Client Two', 'two@test.test');
  const a = await signIn('boss@test.test'), st = await signIn('team@test.test'), one = await signIn('one@test.test'), two = await signIn('two@test.test');
  // A new shipment through the form. Returns its id.
  const make = async (client, values, more = {}) => {
    const b = { client_id: client, watch_count: values.length, count: values.length, n: values.length, origin: 'Geneva', destination: 'Dubai', ...more };
    values.forEach((v, i) => { b['brand_' + i] = 'Rolex'; b['watch_' + i] = 'Model ' + i; b['reference_' + i] = 'R' + i; b['value_' + i] = v; });
    const r = await a('/admin/shipments', b), id = Number((/shipments\/(\d+)/.exec(r.headers.get('location') || '') || [])[1]);
    if (!id) throw new Error('No shipment was made: ' + r.status + ' ' + (/(?:flash-err|role="alert")[^>]*>([^<]*)/.exec(r.html) || [])[1]);
    return id;
  };
  const cost = (id, label, amount, currency = 'USD') => a(`/admin/shipments/${id}/expenses`, { kind: 'Other', label, amount, currency });
  const noBroker = (id) => a(`/admin/shipments/${id}/commission`, { none: '1' });
  const broker = (id, x) => a(`/admin/shipments/${id}/commission`, { bk_small: '', bk_small_unit: 'fix', bk_big: '0.9', bk_big_unit: 'pct', bk_line: '40000', ...x });
  const fee = (id) => D.shipmentCosts(id).clients.reduce((s, c) => s + c.commission, 0);
  const price = (id, list, more = {}) => a(`/admin/shipments/${id}/price`, { ...Object.fromEntries(D.watchesOf(id).map((w, i) => ['price_' + w.id, list[i] ?? ''])), ...more });
  const off = (id, value, unit = 'percent', more = {}, client = c1) => a(`/admin/clients/${client}/discount`, { shipment_id: id, value, unit, note: 'agreed by phone', ...more });
  const final = (id, reason = '', sure = '1') => a(`/admin/shipments/${id}/final`, { reason, sure });

  // ---- prices: the two shipments the rules were written from ----
  const s4 = await make(c1, [30000, 20000]); await noBroker(s4); await cost(s4, 'Delivery', '3040.70'); await price(s4, ['3000', '2735.70']);
  is('SHP-004 cost', money(s4).spent, 3040.70); is('SHP-004 client pays', money(s4).charged, 5735.70); is('SHP-004 profit', money(s4).profit, 2695);
  await off(s4, '10'); is('10% off takes', money(s4).discount, 573.57); is('10% off, client pays', money(s4).charged, 5162.13); is('10% off, profit', money(s4).profit, 2121.43);
  for (const [name, u] of [['Home', '/admin'], ['shipment', '/admin/shipments/' + s4], ['client', '/admin/clients/' + c1], ['What you made', '/admin/money'], ['Client payments', '/admin/costs']]) {
    const r = await a(u); const want = name === 'What you made' ? '2,121' : '5,162.13'; ok(name + ' shows ' + want, r.status === 200 && r.html.includes(want), r.status); ok(name + ' says Draft', /chip-amber dr/.test(r.html));
  }
  await off(s4, '0'); is('discount taken back', money(s4).charged, 5735.70);
  const s5 = await make(c1, [149000]); await cost(s5, 'Delivery', '450'); await cost(s5, 'Ferrari invoice', '681.59'); await broker(s5, { bk_big: '0.3' });
  is('SHP-005 broker', fee(s5), 447); is('SHP-005 cost', D.shipmentCosts(s5).total, 1578.59);
  const page5 = (await a(`/admin/shipments/${s5}`)).html; for (const t of ['0.30%', '0.46%', '1.06%']) ok('SHP-005 shows ' + t, page5.includes(t));
  await cost(s5, 'Insurance', '0.4', '%'); is('cost of 0.4% of the value', D.shipmentCosts(s5).total, 1578.59 + 596);
  // Rounding: shared costs always add up to the cent.
  const s3 = await make(c1, [10000, 10000, 10000]); D.giveWatches(s3, [D.watchesOf(s3)[2].id], c2); await noBroker(s3); await cost(s3, 'Courier', '100');
  is('shared cost adds up', D.shipmentCosts(s3).clients.reduce((x, c) => x + c.total, 0), 100); await price(s3, ['33.33', '33.33', '33.34']);
  is('shared: first client', D.partOf(row(s3), c1).cost, 66.66); is('shared: second client', D.partOf(row(s3), c2).cost, 33.34);

  // ---- percentages and amounts ----
  const s6 = await make(c1, [100000, 50000]), rate = () => row(s6).commission_rate;
  for (const v of ['0.01', '0.3', '1', '100', '1000']) { await broker(s6, { bk_big: v }); is(v + '% is taken', rate(), Number(v) / 100); is(v + '% of 150,000', fee(s6), 1500 * Number(v)); }
  await broker(s6, { bk_big: '0.9' });
  for (const v of ['0', '1000.01', '-1', '', 'abc']) { await broker(s6, { bk_big: v }); is(`broker "${v}%" is refused`, rate(), 0.009); }
  await broker(s6, { bk_big: '250', bk_big_unit: 'fix' }); is('fixed for the dear ones', fee(s6), 500);
  const [w0, w1] = D.watchesOf(s6); await broker(s6, { bk_big: '1', ['own_' + w0.id]: '75', ['unit_' + w0.id]: 'fix', ['own_' + w1.id]: '2', ['unit_' + w1.id]: 'pct' }); is('watch by watch', fee(s6), 1075);
  await noBroker(s6); await cost(s6, 'Courier', '-5'); await cost(s6, 'Courier', '-1', '%'); await cost(s6, 'Courier', '1000.01', '%'); is('negative costs are refused', money(s6).spent, 0);
  await cost(s6, 'Free of charge', '0'); await cost(s6, 'Taxi', '12.34'); await cost(s6, 'Large', '123456789.12'); is('0, decimals and very large', money(s6).spent, 123456801.46);
  await price(s6, ['100', '200']); await price(s6, ['-100', '200']); is('a negative price is refused', money(s6).charged, 300);
  const mark = (v, unit = 'pct') => a(`/admin/shipments/${s6}/markup`, { markup: v, unit });
  await mark('1.5'); is('cost plus 1.5%', money(s6).profit, 2250); await mark('1000.01'); await mark('0'); await mark('-2'); is('wrong rates are refused', row(s6).markup, 1.5);
  await mark('80', 'fix'); is('cost plus an amount for each watch', money(s6).profit, 160); await a(`/admin/shipments/${s6}/markup`, { off: '1' }); is('empty is not set', row(s6).markup, null);

  // ---- limits: just below, on, just above ----
  const s7 = await make(c1, [39999.99, 40000, 40000.01]); await broker(s7, { bk_small: '50', bk_big: '1' });
  const fees = () => D.shipmentCosts(s7).clients.flatMap((c) => c.watches).map((w) => w.commission_usd).join();
  is('around 40,000', fees(), '50,400,400'); await broker(s7, { bk_small: '50', bk_big: '1', bk_line: '40000.01' }); is('the limit moves', fees(), '50,50,400');
  await broker(s7, { bk_small: '1', bk_small_unit: 'pct', bk_big: '70', bk_big_unit: 'fix' }); is('both the other way round', fees(), '400,70,70');
  await broker(s7, {}); ok('no fee typed: an estimate', F.brokerWaiting(D.shipmentCosts(s7)) === 1 && (await a('/admin/shipments/' + s7)).html.includes('Estimate'));
  const terms = (x) => a(`/admin/clients/${c2}/terms`, { t_low: '1', t_low_kind: 'pct', t_high: '0.5', t_high_kind: 'pct', t_lim: '100000', t_off: '', t_off_kind: 'pct', ...x });
  await terms({}); for (const [v, want] of [[99999.99, 1000], [100000, 500], [100000.01, 500]]) { const id = await make(c2, [v]); is('client limit at ' + v, money(id).profit, want); }
  await terms({ t_lim: '' }); is('no limit anywhere: refused', D.termsOf(D.getUser(c2)).lim, 100000);

  // ---- discounts ----
  const s8 = await make(c1, [1000, 1000]); await noBroker(s8); await cost(s8, 'Courier', '100'); await price(s8, ['600', '400']);
  const [d0] = D.watchesOf(s8), less = () => money(s8).discount;
  await off(s8, '50', 'percent', { watch_id: d0.id }); is('50% off one watch', less(), 300); await off(s8, '10'); is('several: only the largest', less(), 300); await off(s8, '350', 'money'); is('the largest is now on the shipment', less(), 350);
  await off(s8, '100.01'); await off(s8, '1000.01', 'money'); await off(s8, '-5', 'money'); is('too much or negative is refused', less(), 350);
  await a(`/admin/clients/${c1}/discount`, { shipment_id: s8, value: '95', unit: 'percent' }); is('below our cost needs a reason', less(), 350);
  await off(s8, '100'); is('100% stops at the price', money(s8).charged, 0); await off(s8, '0', 'money', { all: '1' }); is('all taken back', less(), 0);
  await a(`/admin/clients/${c1}/terms`, { t_off: '5', t_off_kind: 'pct' }); const s9 = await make(c1, [1000]); await noBroker(s9); await price(s9, ['1000']); is('the client\u2019s own discount', money(s9).charged, 950);
  await a(`/admin/clients/${c1}/discount`, { shipment_id: s9, value: '6', unit: 'percent' }); is('above the approved one needs a reason', money(s9).discount, 50); await off(s9, '6'); is('with a reason', money(s9).discount, 60);

  // ---- the price list ----
  await a('/admin/quotation', { quote_base: '50', quote_per_watch: '25', quote_pct: '0.5', quote_min: '100' }); await a('/admin/quotation', { quote_base: '-1', quote_per_watch: '9', quote_pct: '0', quote_min: '0' }); is('a negative price list is refused whole', D.getSettings().quote_per_watch, '25');
  const s11 = await make(c1, [10000, 20000]); await noBroker(s11); await off(s11, '0'); await a(`/admin/shipments/${s11}/pricelist`, {}); is('from the price list', money(s11).gross, 250); is('spread over the watches', D.watchesOf(s11)[0].price, 83.33);

  // ---- from a client to paid, looking at every money page on the way ----
  const boardOf = () => D.moneyTotals(D.moneyBoard()), agree = async (when) => { const r = await fetch(B + '/healthz/totals'), t = await r.text(); ok('totals agree ' + when, r.status === 200, D.disagreements()); ok('the check says no figure', /^totals agree \w+$/.test(t)); };
  await agree('before'); const f0 = boardOf().final, id = s4;
  let v = (await one('/client/shipments/' + id)).html; ok('draft: no price for the client', !v.includes('5,735.70') && !v.includes('3,000'));
  await final(id); is('finalized', row(id).locked, 1); is('finalized amount', boardOf().final - f0, 5735.70); await agree('when finalized');
  v = (await one('/client/shipments/' + id)).html; ok('final: the client sees it', v.includes('5,735.70') && v.includes('Work finalized'));
  await price(id, ['1', '1']); is('a final price stands still', money(id).charged, 5735.70);
  await a('/admin/settings', { bk_small: '', bk_small_unit: 'fix', bk_big: '5', bk_big_unit: 'pct', bk_line: '30000', markup_default: '2', markup_kind_default: 'pct', rates_now: '1' });
  is('new default is kept', D.getSettings().commission_rate_default, '0.05'); is('a new rate leaves a final one alone', money(id).profit, 2695); ok('the change is in the history', D.rateLog().some((x) => x.what === 'Broker' && x.by_name === 'Boss'));
  const pay = (amount) => a(`/admin/clients/${c1}/payment`, { amount, method: 'Cash', shipment_id: id });
  await pay('5000'); is('part paid', D.paidByShipment(c1).get(id), 5000); ok('client sees what is left', (await one('/client/account')).html.includes('735.70')); await pay('735.70'); is('paid in full', D.paidByShipment(c1).get(id), 5735.70); await agree('when paid');
  await a(`/admin/shipments/${id}/reopen`, { reason: '' }); is('reopening needs a reason', row(id).locked, 1); await st(`/admin/shipments/${id}/reopen`, { reason: 'please' }); is('only admins reopen', row(id).locked, 1);
  await a(`/admin/shipments/${id}/reopen`, { reason: 'The invoice was corrected' }); is('reopened', row(id).locked, 0); ok('the reason is kept', D.finalsLog(id)[0].reason === 'The invoice was corrected'); is('off the account again', boardOf().final, f0); await agree('when reopened');
  await cost(id, 'Duty', '9000'); await final(id); is('below cost without a reason', row(id).locked, 0); await final(id, 'Good client'); is('below cost with a reason', row(id).locked, 1);
  // The euro: an invoice keeps the rate of the day it was saved.
  const s10 = await make(c1, [1000]); await noBroker(s10); D.saveInvoice(s10, { invoice_no: 'E1', currency: 'EUR', declared_total: 100 }, [{ description: 'Duty', amount_orig: 100, category: 'import' }], 'Boss');
  const e0 = D.shipmentCosts(s10).total; await a('/admin/spend/rates', { rate_EUR: '2' }); is('a new euro rate leaves old invoices alone', D.shipmentCosts(s10).total, e0); await a('/admin/spend/rates', { rate_EUR: '3', now: '1' }); is('on drafts only when asked', D.shipmentCosts(s10).total, e0);

  // ---- what a client must never see ----
  D.db.prepare('UPDATE watches SET admin_value = 77123.45 WHERE shipment_id = ?').run(s4);
  const seen = new Set(['/client']), todo = ['/client'];
  while (todo.length) {
    const url = todo.shift(), r = await one(url);
    for (const x of ['77,123.45', '77123.45', '12,040.70', '12040.7', 'commission', 'Actual cost', 'Declared', 'agreed by phone', 'Good client', 'invoice was corrected']) ok(`${url} hides "${x}"`, !r.html.replace(/<script[\s\S]*?<\/script>/g, (m) => (m.includes('src=') ? '' : m)).includes(x));
    for (const m of r.html.matchAll(/href="(\/client[^"#]*)/g)) { const u = m[1].replace(/&amp;/g, '&'); if (!seen.has(u) && seen.size < 60) { seen.add(u); todo.push(u); } }
  }
  ok('client pages were opened', seen.size > 5, seen.size);
  ok('another client\u2019s shipment stays closed', (await two('/client/shipments/' + s4)).status === 404);
  const team = (await st('/admin/shipments/' + s4)).html; ok('the team sees no Declared and no cost', !team.includes('77,123.45') && !team.includes('12,040.70'));
  ok('the team cannot finalize', (await st(`/admin/shipments/${s5}/final`, {})).status === 403);
  await agree('at the end');
})().catch((e) => { bad++; console.log('STOPPED:', e.stack); }).finally(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad ? `${bad} of ${n} checks are wrong` : `All ${n} checks are right`);
  process.exit(bad ? 1 : 0);
});
