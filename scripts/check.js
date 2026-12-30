// `npm run check`: signs in like a person would, as every role, in a real Chrome window, and opens every page.
// Runs on fresh sample data in a temporary folder, so it never touches ./data or the live site.
// Fails on: a sign-in that does not work, a page error, a broken picture, a script error, a page that scrolls
// sideways on a phone, or a client reaching something that is not theirs. SHOTS=folder also saves a picture of each page.
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purologic-check-'));
const PORT = process.env.CHECK_PORT || '3177', B = 'http://127.0.0.1:' + PORT;
process.env.DATA_DIR = dir; process.env.PORT = PORT;
const { chromium } = require('playwright-core');
const D = require('../src/db');
require('./seed')();
require('../server');
const PW = fs.readFileSync(path.join(__dirname, 'seed.js'), 'utf8').match(/DEMO_PASSWORD = '([^']+)'/)[1];
const ROLES = [['admin', 'admin@demo.test'], ['staff', 'staff@demo.test'], ['courier', 'courier@demo.test'], ['client', 'alvarez@demo.test'], ['client2', 'costa@demo.test']];
const SKIP = /logout|\/files\/|\/print|\.(csv|xlsx|zip|pdf)|export|[?&](month|m|cal|day|date)=/;
const bad = [];
const fail = (who, what) => { bad.push(who + ': ' + what); console.log('FAIL ' + who + ': ' + what); };

async function role(browser, [who, email]) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, colorScheme: 'light' });
  await ctx.addInitScript((t) => { try { localStorage.setItem('theme', t); } catch (e) { /* no storage yet */ } }, process.env.THEME || 'light');
  const page = await ctx.newPage(); let at = '';
  page.on('pageerror', (e) => fail(who, at + ' script error: ' + e.message));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(B) && at) fail(who, at + ' got ' + r.status() + ' for ' + r.url().slice(B.length)); });

  await page.goto(B + '/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  if (!page.url().includes('/login')) fail(who, 'a wrong password was let in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PW);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForLoadState('load');
  at = '/';
  if (page.url().includes('/login')) { fail(who, 'could not sign in'); return ctx.close(); }

  const city = (D.db.prepare('SELECT city FROM users WHERE email = ?').get(email) || {}).city; // on their own Home
  const secret = D.db.prepare('SELECT shipment_no, courier, awb, destination, addr_lines FROM shipments').all().flatMap((x) => [x.shipment_no, x.courier, x.awb, x.destination, x.addr_lines.split('\n')[0]])
    .concat(D.db.prepare("SELECT DISTINCT location FROM events WHERE location <> ''").all().map((x) => x.location)).filter((x) => x && x.length > 3 && !(city && (x.includes(city) || city.includes(x))));
  const seen = new Set([new URL(page.url()).pathname]), todo = [...seen], shape = new Map(); let pages = 0;
  while (todo.length) {
    at = todo.shift();
    // Pages that differ only in a number are the same page: three of each kind are enough.
    const kind = at.replace(/\d+/g, 'N').replace(/stage=\w+/, 'stage=N').replace(/tab=\w+&stage/, 'tab=N&stage'); shape.set(kind, (shape.get(kind) || 0) + 1); if (shape.get(kind) > 3) continue;
    await page.goto(B + at, { waitUntil: 'load' }); pages++;
    const r = await page.evaluate(() => ({
      html: document.documentElement.outerHTML,
      odd: (document.body.innerText.match(/.{0,30}(undefined|NaN|\[object Object\]).{0,20}/) || [])[0],
      broken: [...document.images].filter((i) => i.complete && i.loading !== 'lazy' && !i.naturalWidth).length,
      links: [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href').split('#')[0]),
      noName: [...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea')].filter((e) => e.offsetParent && !((e.textContent || '').trim() || e.getAttribute('aria-label') || e.title || (e.labels && e.labels.length) || e.querySelector('img[alt]'))).length
    }));
    if (r.odd) fail(who, at + ' shows "' + r.odd + '"');
    // A client is told their own number and never the route: not ours, not a place, a courier or a tracking number.
    // Their own address in a form they fill in themselves, and the example in the guide, are no secret.
    if (who.startsWith('client') && at.startsWith('/client') && !at.startsWith('/client/shipments/new')) for (const x of secret) if (r.html.includes(x)) fail(who, at + ' gives away "' + x + '"');
    if (r.broken) fail(who, at + ' has ' + r.broken + ' broken pictures');
    if (r.noName) fail(who, at + ' has ' + r.noName + ' buttons or fields without a name');
    const file = process.env.SHOTS && !at.includes('?') && shape.get(kind) === 1 && path.join(process.env.SHOTS, who + kind.replace(/[^\w]+/g, '_').slice(0, 70));
    if (file) await page.screenshot({ path: file + '.png', fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 1) fail(who, at + ' scrolls sideways on a phone by ' + wide);
    if (file) await page.screenshot({ path: file + '-phone.png', fullPage: true });
    await page.setViewportSize({ width: 1360, height: 860 });
    for (const u of r.links) if (!SKIP.test(u) && !seen.has(u)) { seen.add(u); todo.push(u); }
  }

  if (who.startsWith('client')) {
    const me = D.db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
    // Worked out straight from the tables, not with the board's own rule, so a mistake in that rule shows up here.
    const mine = new Set(D.db.prepare('SELECT s.id FROM shipments s LEFT JOIN watches w ON w.shipment_id = s.id WHERE COALESCE(w.client_id, s.client_id) = ?').all(me).map((x) => x.id));
    for (const { id } of D.db.prepare('SELECT id FROM shipments').all()) {
      const s = (await ctx.request.get(B + '/client/shipments/' + id)).status();
      if ((s === 200) !== mine.has(id)) fail(who, 'shipment ' + id + (mine.has(id) ? ' is theirs but does not open' : ' is not theirs but opens'));
    }
    // The price is there when the shipment is locked, and nowhere on the page when it is not.
    for (const id of mine) {
      const cost = D.shipmentCosts(id).clients.find((c) => c.id === me), part = D.partOf(D.db.prepare('SELECT * FROM shipments WHERE id = ?').get(id), me), locked = D.db.prepare('SELECT locked FROM shipments WHERE id = ?').get(id).locked;
      const html = (await (await ctx.request.get(B + '/client/shipments/' + id)).text()).replace(/&#36;/g, '$'), F = require('../src/format'), cur = D.getSettings().currency;
      if (part.cost !== null && html.includes(F.money(part.cost, cur)) !== !!locked) fail(who, 'shipment ' + id + (locked ? ' is locked but does not show its price' : ' is not locked but shows its price'));
      if (cost && cost.total && cost.total !== part.cost && html.includes(F.money(cost.total, cur))) fail(who, 'shipment ' + id + ' shows what it cost us');
    }
    const team = await ctx.request.get(B + '/admin', { maxRedirects: 0 }); if (team.status() === 200) fail(who, 'can open the team pages');
  }
  at = 'sign out';
  await page.locator('.side-out').click(); await page.waitForLoadState('load');
  await page.goto(B + '/'); if (!page.url().includes('/login')) fail(who, 'is still signed in after signing out');
  console.log(who + ': signed in, ' + pages + ' pages opened on computer and phone, signed out');
  await ctx.close();
}

(async () => {
  if (process.env.SHOTS) fs.mkdirSync(process.env.SHOTS, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  try { await Promise.all(ROLES.map((r) => role(browser, r))); } catch (e) { fail('check', e.stack); }
  await browser.close();
  D.db.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad.length ? bad.length + ' problems' : 'All good'); process.exit(bad.length ? 1 : 0);
})();
