// Emails: the news to a client, a forgotten password, and the morning list for the team.
// Nothing is ever sent unless a sending service is set up (SMTP_URL and MAIL_FROM in the environment, see README) and an admin
// switched emails on in Team and settings. A client's email says what tell.js says: their own watches, never a price or a cost.
const crypto = require('crypto');
const D = require('./db');
const { db } = D;
const F = require('./format');
const T = require('./tell');
const I = require('./i18n');

const WAIT_MS = 3 * 60000; // an update posted by mistake can be taken back before anybody is told
const RESET_MS = 3600000;
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

const isSet = () => !!(process.env.SMTP_URL && process.env.MAIL_FROM);
const site = () => D.getSettings().site_url;
const isOn = () => isSet() && D.getSettings().mail_on === '1' && !!site();
// Clients added by name only have a made-up address, and sample accounts have none either.
const canMail = (u) => !!u && u.status === 'active' && /^\S+@\S+\.\S+$/.test(u.email) && !/\.(invalid|test|example|localhost)$/i.test(u.email);

let transport = null;
const post = (mail) => {
  transport = transport || require('nodemailer').createTransport({ url: process.env.SMTP_URL, connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 30000, disableFileAccess: true, disableUrlAccess: true });
  return transport.sendMail(mail);
};
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function page(text, button, foot) {
  const lines = esc(text).split('\n').map((l) => l || '&nbsp;').join('<br>');
  return `<div style="background:#f6f5f8;padding:24px 12px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1a20"><div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
<div style="font-weight:700;font-size:18px;margin-bottom:18px">${esc(F.APP_NAME)}</div><div style="font-size:16px;line-height:1.55">${lines}</div>
${button ? `<p style="margin:24px 0 4px"><a href="${esc(button.href)}" style="display:inline-block;background:#d0111f;color:#fff;text-decoration:none;font-weight:600;font-size:16px;padding:13px 22px;border-radius:12px">${esc(button.text)}</a></p>` : ''}
${foot ? `<p style="font-size:13px;color:#6b6672;margin:22px 0 0">${esc(foot)}</p>` : ''}</div></div>`;
}
// Sends one email and keeps a line about it, so an admin can see what went out. Tried twice, then it is noted as not sent.
async function send(u, kind, subject, text, button, foot) {
  const t = (x) => I.tr(u.role === 'client' ? u.lang : '', x);
  subject = t(subject); text = text.split('\n').map(t).join('\n'); foot = foot ? t(foot) : ''; if (button) button = { ...button, text: t(button.text) };
  const mail = { from: process.env.MAIL_FROM, to: { name: u.name, address: u.email }, subject, text: [text, button ? '\n' + button.text + ': ' + button.href : '', foot ? '\n' + foot : ''].filter(Boolean).join('\n'), html: page(text, button, foot) };
  let error = '';
  for (let go = 0; go < 2; go++) {
    try { await post(mail); error = ''; break; } catch (e) { error = String((e && e.message) || e).slice(0, 200); if (!go) await new Promise((ok) => setTimeout(ok, Number(process.env.MAIL_RETRY_MS) || 20000).unref()); }
  }
  db.prepare('INSERT INTO mails(user_id, kind, subject, error, created_at) VALUES(?,?,?,?,?)').run(u.id, kind, subject, error, D.now());
  return !error;
}

// ---- news to the clients ----
const NEWS = [F.RECEIVED, F.AWAIT_CONF, F.IN_ROUTE, F.DELIVERED];
// Everything that happened to one shipment since the last look becomes one email about how it stands now.
function news(cut = new Date(Date.now() - WAIT_MS).toISOString()) {
  const out = [];
  for (const { sid } of db.prepare('SELECT DISTINCT shipment_id sid FROM events WHERE mailed = 0').all()) {
    const all = db.prepare('SELECT id, status, mailed, created_at FROM events WHERE shipment_id = ? ORDER BY created_at, id').all(sid);
    const fresh = all.filter((e) => !e.mailed);
    if (fresh.some((e) => e.created_at > cut && Date.parse(e.created_at) <= Date.now())) continue; // still warm
    const before = all.filter((e) => e.mailed).pop(), last = all[all.length - 1];
    db.prepare(`UPDATE events SET mailed = 1 WHERE id IN (${fresh.map(() => '?').join(',')})`).run(...fresh.map((e) => e.id));
    if (NEWS.includes(last.status) && !last.mailed && (!before || before.status !== last.status)) out.push(sid);
  }
  // The price on its own, sent after they had approved the watches.
  for (const x of db.prepare("SELECT id, status, quote_sent_at at FROM shipments WHERE quote_status = 'sent' AND quote_sent_at IS NOT NULL AND quote_sent_at <> quote_mailed AND quote_sent_at <= ?").all(cut)) {
    db.prepare('UPDATE shipments SET quote_mailed = ? WHERE id = ?').run(x.at, x.id);
    if (x.status === F.CONFIRMED) out.push(x.id);
  }
  return [...new Set(out)];
}
// Emails were off until now: what happened before is not news.
const forget = () => db.exec("UPDATE events SET mailed = 1; UPDATE shipments SET quote_mailed = COALESCE(quote_sent_at, '')");
async function tellClients(ids) {
  for (const id of ids) {
    for (const u of db.prepare(`SELECT DISTINCT u.* FROM users u WHERE u.role = 'client' AND u.mail_ok = 1 AND u.id IN
      (SELECT COALESCE(w.client_id, s.client_id) FROM shipments s LEFT JOIN watches w ON w.shipment_id = s.id WHERE s.id = ?)`).all(id)) {
      const x = canMail(u) && D.clientShipments(u).find((y) => y.id === id);
      if (!x) continue;
      const price = x.part.whole && x.quote_status === F.QUOTE_SENT && x.status === F.CONFIRMED;
      const text = price ? [`Hello ${u.name},`, '', 'The price for your shipment is ready. Please look at it and tell us if it is right.'].join('\n') : T.tellText(u, x, site()).replace(/\n\nSee it here: \S+$/, '');
      await send(u, 'news', `News about ${x.shipment_no}`, text, { href: site() + '/client/shipments/' + id, text: 'Open the shipment' }, 'You can switch these emails off on your account page.');
    }
  }
}

// ---- the morning list ----
async function morning(todo) {
  const day = F.toLocalInput(new Date().toISOString()), set = D.getSettings();
  if (Number(day.slice(11, 13)) < 8 || set.digest_day === day.slice(0, 10)) return;
  D.setSetting('digest_day', day.slice(0, 10));
  for (const u of db.prepare("SELECT * FROM users WHERE digest = 1 AND role IN ('admin', 'staff')").all()) {
    const jobs = canMail(u) ? todo(u.role === 'admin') : [];
    if (!jobs.length) continue;
    const lines = jobs.slice(0, 15).map((x, i) => `${i + 1}. ${x.title}\n${x.sub}\n`);
    await send(u, 'morning', jobs.length === 1 ? '1 thing to do today' : jobs.length + ' things to do today', [`Good morning ${u.name},`, '', ...lines, ...(jobs.length > 15 ? ['And ' + (jobs.length - 15) + ' more.'] : [])].join('\n'), { href: site() + '/admin', text: 'Open the board' }, 'You asked for this list each morning. Switch it off on your account page.');
  }
}

// ---- a forgotten password ----
// The link holds a secret; only its fingerprint is kept here. It works once and for an hour. The address in it is the one an
// admin saved, never the one the request came in on.
function askReset(email) {
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!isOn() || !canMail(u)) return;
  db.prepare('DELETE FROM resets WHERE expires_at <= ?').run(D.now());
  if (db.prepare('SELECT COUNT(*) n FROM resets WHERE user_id = ?').get(u.id).n >= 3) return;
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO resets(token_hash, user_id, created_at, expires_at) VALUES(?,?,?,?)').run(sha(token), u.id, D.now(), new Date(Date.now() + RESET_MS).toISOString());
  send(u, 'password', 'Choose a new password', [`Hello ${u.name},`, '', 'Somebody asked for a new password for your account. If it was you, press the button. It works once, for one hour.'].join('\n'),
    { href: site() + '/reset/' + token, text: 'Choose a new password' }, 'If it was not you, do nothing. Your password stays as it is.').catch(console.error);
}
const resetUser = (token) => db.prepare("SELECT u.* FROM resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.expires_at > ? AND u.status = 'active'").get(sha(String(token)), D.now());

let busy = false;
async function tick(todo) {
  if (busy || !isOn()) return;
  busy = true;
  try { await tellClients(news()); await morning(todo); } catch (e) { console.error('Emails:', e); } finally { busy = false; }
}

module.exports = { isSet, isOn, canMail, send, news, forget, tellClients, morning, askReset, resetUser, tick };
