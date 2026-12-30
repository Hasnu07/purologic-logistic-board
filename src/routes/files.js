// Photos and documents are private: staff can open any, a client only those of their own shipments.
// They are never served from the browser's own copy without asking first (no-cache): a picture's number can be
// handed to a new picture after the old one is removed, and whoever is signed in must be checked every time.
const express = require('express');
const path = require('path');
const D = require('../db');
const { db } = D;
const A = require('../auth');
const T = require('../thumbs');
const Bills = require('../bills');
const F = require('../format');

const r = express.Router();
r.use(A.requireUser);

function send(table) {
  return async (req, res, next) => {
    const row = db.prepare(`SELECT f.*, s.client_id, s.locked FROM ${table} f JOIN shipments s ON s.id = f.shipment_id WHERE f.id = ?`).get(req.params.id);
    // A picture or paper of one watch is for that watch's owner. A paper or picture of the whole shipment is for a client who owns all of it.
    // A paper marked as ours alone, or one that tells the route, is not there at all for a client; the others only once the shipment is locked.
    if (!row || (req.user.role === 'client' && (row.internal || (table === 'docs' && !F.docForClient(row, row)) || !D.clientSees(req.user.id, row.shipment_id, row.watch_id || null)))) return next();
    const headers = { 'Content-Type': row.mime, 'Cache-Control': 'private, no-cache' };
    if (table === 'docs') {
      const ext = path.extname(row.filename);
      const safe = row.name.replace(/[^\w .()-]+/g, '_');
      headers['Content-Disposition'] = `${row.mime === 'application/pdf' ? 'inline' : 'attachment'}; filename="${safe}${safe.toLowerCase().endsWith(ext) ? '' : ext}"`;
    }
    // ?w=200 or ?w=640 asks for a small copy of a picture.
    const mini = table === 'photos' && req.query.w ? await T.small(row.filename, Number(req.query.w)) : null;
    if (mini) return res.sendFile(mini, { root: T.DIR, headers: { ...headers, 'Content-Type': 'image/webp' } }, (err) => { if (err && !res.headersSent) next(); });
    res.sendFile(row.filename, { root: D.UPLOADS, headers }, (err) => { if (err && !res.headersSent) next(); });
  };
}
r.get('/photo/:id', send('photos'));
r.get('/doc/:id', send('docs'));

// Pictures attached to a request, before it has become a shipment.
r.get('/reqphoto/:id', (req, res, next) => {
  const row = db.prepare('SELECT p.*, q.client_id FROM request_photos p JOIN requests q ON q.id = p.request_id WHERE p.id = ?').get(req.params.id);
  if (!row || (req.user.role === 'client' && row.client_id !== req.user.id)) return next();
  res.sendFile(row.filename, { root: D.UPLOADS, headers: { 'Content-Type': row.mime, 'Cache-Control': 'private, no-cache' } },
    (err) => { if (err && !res.headersSent) next(); });
});

// An invoice behind one of our costs. Admin only: a client must never see what we paid.
r.get('/expense/:id', (req, res, next) => {
  if (req.user.role !== 'admin') return next();
  const row = db.prepare('SELECT * FROM expenses WHERE id = ?').get(Number(req.params.id));
  if (!row || !row.filename) return next();
  const safe = (row.label || 'invoice').replace(/[^\w .()-]+/g, '_');
  res.sendFile(row.filename, {
    root: D.UPLOADS,
    headers: {
      'Content-Type': row.mime,
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `${row.mime === 'application/pdf' ? 'inline' : 'attachment'}; filename="${safe}${path.extname(row.filename)}"`
    }
  }, (err) => { if (err && !res.headersSent) next(); });
});

// A file kept with a cost. Admin only.
r.get('/cost/:id', (req, res, next) => {
  if (req.user.role !== 'admin') return next();
  const row = db.prepare('SELECT * FROM cost_files WHERE id = ?').get(Number(req.params.id));
  if (!row) return next();
  const safe = (row.name || 'file').replace(/[^\w .()-]+/g, '_');
  const ext = path.extname(row.filename);
  res.sendFile(row.filename, {
    root: D.UPLOADS,
    headers: {
      'Content-Type': row.mime,
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `${row.mime === 'application/pdf' ? 'inline' : 'attachment'}; filename="${safe}${safe.toLowerCase().endsWith(ext) ? '' : ext}"`
    }
  }, (err) => { if (err && !res.headersSent) next(); });
});

// The invoice we made for a client. Theirs alone, and only while it stands; admins can open any.
r.get('/bill/:id', async (req, res, next) => {
  const b = Bills.get(Number(req.params.id)), role = req.user.role;
  if (!b || !(role === 'admin' || (role === 'client' && b.client_id === req.user.id && !b.void && Bills.open(b)))) return next();
  res.set({ 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store', 'Content-Disposition': `inline; filename="Invoice ${b.bill_no.replace(/[^\w-]+/g, '_')}.pdf"` });
  res.send(await Bills.pdf(b));
});

// An invoice PDF attached to a shipment. Admin only.
r.get('/invoice/:id', (req, res, next) => {
  if (req.user.role !== 'admin') return next();
  const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(Number(req.params.id));
  if (!row || !row.filename) return next();
  const safe = (row.invoice_no || 'invoice').replace(/[^\w .()-]+/g, '_');
  res.sendFile(row.filename, {
    root: D.UPLOADS,
    headers: {
      'Content-Type': row.mime,
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `${row.mime === 'application/pdf' ? 'inline' : 'attachment'}; filename="${safe}${path.extname(row.filename)}"`
    }
  }, (err) => { if (err && !res.headersSent) next(); });
});

module.exports = r;
