// Photos and documents are private: staff can open any, a client only those of their own shipments.
// They are never served from the browser's own copy without asking first (no-cache): a picture's number can be
// handed to a new picture after the old one is removed, and whoever is signed in must be checked every time.
const express = require('express');
const path = require('path');
const D = require('../db');
const { db } = D;
const A = require('../auth');

const r = express.Router();
r.use(A.requireUser);

function send(table) {
  return (req, res, next) => {
    const row = db.prepare(`SELECT f.*, s.client_id FROM ${table} f JOIN shipments s ON s.id = f.shipment_id WHERE f.id = ?`).get(req.params.id);
    // A picture or paper of one watch is for that watch's owner. A paper or picture of the whole shipment is for a client who owns all of it.
    let allowed = !row;
    if (row && req.user.role === 'client') {
      let sees = D.clientSees(req.user.id, row.shipment_id, row.watch_id || null);
      if (!sees && table === 'docs') {
        const linked = db.prepare('SELECT 1 FROM doc_watches dw JOIN watches w ON w.id = dw.watch_id WHERE dw.doc_id = ? AND w.client_id = ? LIMIT 1').get(row.id, req.user.id);
        if (linked) sees = true;
      }
      if (!sees) return next();
    }
    if (allowed) return next();
    const headers = { 'Content-Type': row.mime, 'Cache-Control': 'private, no-cache' };
    if (table === 'docs') {
      const ext = path.extname(row.filename);
      const safe = row.name.replace(/[^\w .()-]+/g, '_');
      headers['Content-Disposition'] = `${row.mime === 'application/pdf' ? 'inline' : 'attachment'}; filename="${safe}${safe.toLowerCase().endsWith(ext) ? '' : ext}"`;
    }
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
