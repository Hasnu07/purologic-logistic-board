// Copies of the board. Every night the database is copied into DATA_DIR/backups and the last 14 are kept: that puts back
// what somebody deleted or changed by mistake. Those copies sit on the same disk as the board, so an admin can also
// download everything, pictures and papers included, and keep it somewhere else.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { ZipArchive } = require('archiver');
const D = require('./db');
const F = require('./format');

const DIR = path.join(D.DATA_DIR, 'backups'), KEEP = 14, NAME = /^board-\d{4}-\d{2}-\d{2}\.db$/;
const today = () => F.toLocalInput(new Date().toISOString()).slice(0, 10);

// SQLite writes the copy itself, so it is whole even while somebody is saving.
function copyTo(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = file + '.part';
  fs.rmSync(part, { force: true });
  D.db.exec(`VACUUM INTO '${part.replace(/'/g, "''")}'`);
  fs.renameSync(part, file);
}
function list() {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => NAME.test(f)).sort().reverse()
    .map((f) => { const at = fs.statSync(path.join(DIR, f)); return { name: f, day: f.slice(6, 16), size: at.size, at: at.mtime.toISOString() }; });
}
// Asked every hour: makes the copy of the day once, then lets the oldest ones go.
function nightly() {
  const file = path.join(DIR, `board-${today()}.db`);
  if (fs.existsSync(file) || !D.userCount()) return false;
  copyTo(file);
  for (const old of list().slice(KEEP)) fs.rmSync(path.join(DIR, old.name), { force: true });
  return true;
}

const HOW = `This is a full copy of your PuroLogic board.

purologic.db   everything typed on the board: clients, watches, shipments, costs and prices
uploads        every picture and paper

Keep it somewhere safe and private: it holds your clients' details and what you pay.

To put it back: stop the board, put purologic.db and the uploads folder in the board's data folder in place of the ones
that are there (remove purologic.db-wal and purologic.db-shm if you see them), and start it again. Everyone signs in again
with the same password as before.
`;
async function download(res, byName) {
  const file = path.join(DIR, `download-${process.pid}-${Date.now()}.db`);
  copyTo(file);
  // Who is signed in right now does not belong in a file that leaves the board.
  const copy = new DatabaseSync(file);
  copy.exec('PRAGMA journal_mode = DELETE; DELETE FROM sessions; DELETE FROM resets; VACUUM;');
  copy.close();
  const gone = () => fs.rmSync(file, { force: true });
  res.on('close', gone);
  res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="purologic-backup-${today()}.zip"`, 'Cache-Control': 'private, no-store' });
  const zip = new ZipArchive({ zlib: { level: 6 } });
  zip.on('error', (e) => { console.error(e); res.destroy(); });
  zip.pipe(res);
  zip.append(HOW, { name: 'READ ME.txt' });
  zip.file(file, { name: 'purologic.db' });
  // Pictures are small already, so they are only put in, not squeezed.
  for (const f of fs.readdirSync(D.UPLOADS)) zip.file(path.join(D.UPLOADS, f), { name: 'uploads/' + f, store: true });
  await zip.finalize();
  D.setSetting('backup_taken', JSON.stringify({ at: D.now(), by: byName }));
}

module.exports = { DIR, KEEP, list, nightly, download };
