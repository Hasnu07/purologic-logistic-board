const express = require('express');
const path = require('path');
const D = require('./src/db');
const A = require('./src/auth');
const F = require('./src/format');
const qr = require('./src/qr');
const I = require('./src/i18n');

const app = express();
if (process.env.TRUST_PROXY) app.set('trust proxy', 1); // set when running behind an HTTPS reverse proxy
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
Object.assign(app.locals, F, { qr, rateLog: (id) => D.rateLog(id), brokerRule: (id) => D.brokerRule(id) });

app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin' });
  next();
});
// Asked after a new version went live: which version it is, and whether the totals of all pages agree. It only reads, and never says a figure.
app.get('/healthz/totals', (req, res) => {
  const bad = D.disagreements();
  if (bad.length) console.error('Totals do not agree:', bad.join(', '));
  res.set('Cache-Control', 'no-store').status(bad.length ? 500 : 200).type('text').send(`${bad.length ? 'totals differ' : 'totals agree'} ${(process.env.RELEASE || 'local').slice(0, 12)}`);
});
app.get('/healthz', (req, res) => res.type('text').send('ok')); // used by the host to check the app is up
// Styles and scripts are asked for with ?v= and a mark of what is in them, so a browser can keep them for good: a new
// version has a new address. Fonts never change. While working on the board locally everything is asked for again.
const keep = process.env.NODE_ENV === 'production';
app.get('/static/jsqr.js', (req, res) => res.sendFile(require.resolve('jsqr'), { headers: { 'Cache-Control': 'public, max-age=604800' } }));
app.use('/static', express.static(path.join(__dirname, 'public'), { setHeaders: (res, file) => {
  if (keep && (res.req.query.v === F.ASSET_V || file.endsWith('.woff2'))) res.set('Cache-Control', 'public, max-age=31536000, immutable');
} }));
app.use(express.urlencoded({ extended: false }));
// A form with no fields at all sends no body; every route can still read req.body.
app.use((req, res, next) => { if (!req.body) req.body = {}; next(); });

// Forms may only be submitted from this site's own pages.
app.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const source = req.get('origin') || req.get('referer');
  let ok = false;
  try { ok = !!source && new URL(source).host === req.get('host'); } catch { ok = false; }
  if (!ok) return res.status(403).send('Request blocked: it did not come from this site.');
  next();
});

app.use(A.load);

// One-off messages shown on the next page ("Cost saved", "Update posted", ...).
app.use((req, res, next) => {
  res.flash = (text, type = 'ok') => res.cookie('flash', JSON.stringify({ text, type }), { httpOnly: true, sameSite: 'lax', path: '/' });
  res.locals.flash = null;
  const raw = A.parseCookies(req).flash;
  if (raw) {
    try { res.locals.flash = JSON.parse(raw); } catch { /* ignore */ }
    res.clearCookie('flash', { path: '/' });
  }
  res.locals.settings = D.getSettings();
  res.locals.cur = res.locals.settings.currency;
  res.locals.nav = '';
  res.locals.site = req.protocol + '://' + req.get('host');
  next();
});

// The pages of a client, and the ones before signing in, in the language they chose. The team's pages stay English.
app.use((req, res, next) => {
  const cookie = A.parseCookies(req).lang, lang = req.user ? (req.user.role === 'client' ? req.user.lang : '') : cookie;
  res.locals.lang = I.known(lang) ? lang : '';
  res.locals.LANGS = I.LANGS;
  res.locals.here = req.originalUrl;
  if (!res.locals.lang) return next();
  res.locals.words = I.forScripts(lang);
  const render = res.render.bind(res);
  res.render = (view, data, done) => render(view, data, done || ((err, html) => (err ? next(err) : res.send(I.page(lang, html)))));
  next();
});

app.use(require('./src/routes/auth'));
app.use('/files', require('./src/routes/files'));
app.use('/admin', require('./src/routes/admin'));
app.use('/client', require('./src/routes/client'));

app.use((req, res) => res.status(404).render('error', { title: 'Not found', message: 'That page does not exist.' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const upload = err && err.name === 'MulterError';
  if (!upload) console.error(err);
  res.status(upload ? 400 : 500).render('error', {
    title: upload ? 'Upload problem' : 'Something went wrong',
    message: upload ? 'The file could not be uploaded (limit 15 MB per file).' : 'The action could not be completed. Please go back and try again.'
  });
});

A.purgeExpired();
setInterval(A.purgeExpired, 3600 * 1000).unref();

// Once a minute: emails that are due, when emails are on. Once an hour: the copy of the day, when there is none yet.
const Mail = require('./src/mail'), Backup = require('./src/backup');
const nightly = () => { try { Backup.nightly(); } catch (e) { console.error('Backup:', e); } };
setInterval(() => Mail.tick(require('./src/routes/admin').todoFor), Number(process.env.MAIL_EVERY_MS) || 60000).unref();
setTimeout(nightly, 20000).unref();
setInterval(nightly, 3600 * 1000).unref();

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`Logistic Board running at http://localhost:${port}`));
