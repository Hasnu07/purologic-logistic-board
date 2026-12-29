// Sign in / out, first-run setup, and "my account".
const express = require('express');
const D = require('../db');
const { db } = D;
const A = require('../auth');
const P = require('../password');
const Mail = require('../mail');
const I = require('../i18n');

const r = express.Router();
const s = (v) => (typeof v === 'string' ? v.trim() : '');

// Slows down password guessing: 10 failed attempts per address per 15 minutes.
const attempts = new Map();
function blocked(ip) {
  const a = attempts.get(ip);
  if (!a || Date.now() - a.since > 15 * 60000) return false;
  return a.count >= 10;
}
function failed(ip) {
  const a = attempts.get(ip);
  if (!a || Date.now() - a.since > 15 * 60000) attempts.set(ip, { count: 1, since: Date.now() });
  else a.count++;
}

r.get('/', (req, res) => {
  if (!D.userCount()) return res.redirect('/setup');
  res.redirect(req.user ? A.homeFor(req.user) : '/login');
});

// First run only: create the owner admin account.
r.get('/setup', (req, res) => {
  if (D.userCount()) return res.redirect('/login');
  res.render('setup', { title: 'Set up', error: null, v: {} });
});
r.post('/setup', (req, res) => {
  if (D.userCount()) return res.redirect('/login');
  const v = { name: s(req.body.name), email: s(req.body.email), company: s(req.body.company) };
  const pw = String(req.body.password || '');
  let error = null;
  if (!v.name || !/^\S+@\S+\.\S+$/.test(v.email)) error = 'Enter your name and a valid email.';
  else if (pw.length < 8) error = 'Choose a password of at least 8 characters.';
  else if (pw !== req.body.password2) error = 'The two passwords do not match.';
  if (error) return res.status(400).render('setup', { title: 'Set up', error, v });
  if (v.company) D.setSetting('company_name', v.company);
  const user = D.createUser({ role: 'admin', name: v.name, email: v.email, password: pw });
  A.createSession(req, res, user, false);
  res.redirect('/admin');
});

// The address in the square code on a label. It opens the shipment for whoever may see it. A client gets the same answer for
// a number that is not theirs as for one that does not exist.
r.get('/s', (req, res) => res.redirect('/s/' + (s(req.query.no).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) || '-')));
r.get('/s/:no', (req, res) => {
  const no = String(req.params.no).toUpperCase();
  if (!/^[A-Z0-9-]{1,24}$/.test(no)) return res.redirect('/');
  if (!req.user) {
    res.cookie('to', '/s/' + no, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/', maxAge: 900000 });
    return res.redirect('/login');
  }
  if (req.user.must_change) return res.redirect('/account');
  const sh = db.prepare('SELECT id FROM shipments WHERE upper(shipment_no) = ? UNION SELECT shipment_id FROM watches WHERE upper(watch_no) = ? LIMIT 1').get(no, no);
  const role = req.user.role, open = sh && (role !== 'client' || D.clientShipments(req.user).some((x) => x.id === sh.id));
  if (!open) return res.status(404).render('error', { title: 'Not found', message: role === 'client' ? 'None of your shipments has the number ' + no + '.' : 'No shipment has the number ' + no + '. Check it on the label.' });
  res.redirect(role === 'client' ? '/client/shipments/' + sh.id : role === 'courier' ? '/admin/update?w=' + encodeURIComponent(no) : '/admin/shipments/' + sh.id);
});

// The language of a client's pages. Kept with the account, and in the browser for the pages before signing in.
r.post('/lang', (req, res) => {
  const lang = I.known(s(req.body.lang)) ? s(req.body.lang) : '';
  res.cookie('lang', lang, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/', maxAge: 365 * 86400000 });
  if (req.user && req.user.role === 'client') db.prepare('UPDATE users SET lang = ? WHERE id = ?').run(lang, req.user.id);
  const back = s(req.body.back);
  res.redirect(/^\/(?!\/)[\w\/?=&%.-]*$/.test(back) ? back : '/');
});

// How a client uses the board. Open to anyone with the link, so it holds nothing but the steps.
r.get('/guide', (req, res) => res.render('guide', { title: 'How to follow your watches' }));

// Where the code on the computer leads a phone: how to put the app on it. Open to anyone, like the guide.
r.get('/app', (req, res) => res.render('getapp', { title: 'Get the phone app' }));

r.get('/login', (req, res) => {
  if (!D.userCount()) return res.redirect('/setup');
  if (req.user) return res.redirect(A.homeFor(req.user));
  res.render('login', { title: 'Sign in', error: null, email: '', mailOn: Mail.isOn() });
});
r.post('/login', (req, res) => {
  const email = s(req.body.email);
  const fail = (msg, code = 401) => res.status(code).render('login', { title: 'Sign in', error: msg, email, mailOn: Mail.isOn() });
  if (blocked(req.ip)) return fail('Too many attempts. Please wait 15 minutes and try again.', 429);
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !P.checkPw(String(req.body.password || ''), user.pw_hash)) {
    failed(req.ip);
    return fail('Email or password is not correct.');
  }
  if (user.status !== 'active') return fail('This account is suspended. Please contact us.', 403);
  A.createSession(req, res, user, req.body.remember === 'on');
  // Chosen on the sign-in page before the account had a language of its own.
  const lang = A.parseCookies(req).lang;
  if (user.role === 'client' && !user.lang && I.known(lang)) db.prepare('UPDATE users SET lang = ? WHERE id = ?').run(lang, user.id);
  // Somebody who scanned a label before signing in goes on to that shipment.
  const to = A.parseCookies(req).to;
  if (to) res.clearCookie('to', { path: '/' });
  res.redirect(user.must_change ? '/account' : /^\/s\/[A-Z0-9-]{1,24}$/.test(to || '') ? to : A.homeFor(user));
});
r.post('/logout', (req, res) => {
  A.destroySession(req, res);
  res.redirect('/login');
});

// A forgotten password. Whoever asks gets the same answer, so nobody learns from it who has an account here.
const asked = new Map();
r.get('/forgot', (req, res) => res.render('forgot', { title: 'New password', step: Mail.isOn() ? 'ask' : 'off', error: null }));
r.post('/forgot', (req, res) => {
  const a = asked.get(req.ip), fresh = a && Date.now() - a.since < 15 * 60000;
  if (fresh && a.count >= 5) return res.status(429).render('forgot', { title: 'New password', step: 'ask', error: 'Too many tries. Please wait 15 minutes and try again.' });
  asked.set(req.ip, fresh ? { count: a.count + 1, since: a.since } : { count: 1, since: Date.now() });
  Mail.askReset(s(req.body.email));
  res.render('forgot', { title: 'New password', step: Mail.isOn() ? 'sent' : 'off', error: null });
});
// The address of this page is a secret, so it is not passed on to anything the page opens and not kept by the browser.
r.use('/reset', (req, res, next) => { res.set({ 'Referrer-Policy': 'same-origin', 'Cache-Control': 'no-store' }); next(); });
r.get('/reset/:token', (req, res) => {
  const u = Mail.resetUser(req.params.token);
  res.status(u ? 200 : 410).render('forgot', { title: 'New password', step: u ? 'choose' : 'old', error: null });
});
r.post('/reset/:token', (req, res) => {
  const u = Mail.resetUser(req.params.token), pw = String(req.body.password || '');
  if (!u) return res.status(410).render('forgot', { title: 'New password', step: 'old', error: null });
  const error = pw.length < 8 ? 'Choose a password of at least 8 characters.' : pw !== req.body.password2 ? 'The two passwords do not match.' : null;
  if (error) return res.status(400).render('forgot', { title: 'New password', step: 'choose', error });
  D.tx(() => {
    db.prepare('UPDATE users SET pw_hash = ?, must_change = 0 WHERE id = ?').run(P.hashPw(pw), u.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    db.prepare('DELETE FROM resets WHERE user_id = ?').run(u.id);
  });
  res.flash('Your new password is saved. Sign in with it.');
  res.redirect('/login');
});

// My account: change password, see and end my own sessions.
function accountView(req, res, error = null, status = 200) {
  const sessions = db.prepare('SELECT id, device, created_at, last_seen FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen DESC')
    .all(req.user.id, D.now());
  res.status(status).render('account', { title: 'My account', nav: 'me', error, mailOn: Mail.isOn(), sessions, currentSession: req.sessionId });
}
r.get('/account', A.requireUser, (req, res) => accountView(req, res));
r.post('/account/mail', A.requireUser, (req, res) => {
  const on = req.body.on === '1' ? 1 : 0;
  if (req.user.role === 'client') db.prepare('UPDATE users SET mail_ok = ? WHERE id = ?').run(on, req.user.id);
  else if (req.user.role !== 'courier') db.prepare('UPDATE users SET digest = ? WHERE id = ?').run(on, req.user.id);
  res.flash('Saved.');
  res.redirect('/account');
});
r.post('/account/password', A.requireUser, (req, res) => {
  const current = String(req.body.current || '');
  const pw = String(req.body.password || '');
  if (!P.checkPw(current, req.user.pw_hash)) return accountView(req, res, 'Your current password is not correct.', 400);
  if (pw.length < 8) return accountView(req, res, 'Choose a new password of at least 8 characters.', 400);
  if (pw !== req.body.password2) return accountView(req, res, 'The two new passwords do not match.', 400);
  if (pw === current) return accountView(req, res, 'The new password must be different from the current one.', 400);
  db.prepare('UPDATE users SET pw_hash = ?, must_change = 0 WHERE id = ?').run(P.hashPw(pw), req.user.id);
  // Changing the password signs out every other device.
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').run(req.user.id, req.sessionId);
  res.flash('Password changed. Other devices were signed out.');
  res.redirect(A.homeFor(req.user));
});
r.post('/account/sessions/:id/end', A.requireUser, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (req.params.id === req.sessionId) return res.redirect('/login');
  res.flash('Session ended.');
  res.redirect('/account');
});

module.exports = r;
