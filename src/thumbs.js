// Small copies of the watch pictures, so a list of thirty watches does not download thirty full-size photos.
// Made the first time one is asked for and kept in thumbs/ next to uploads/. They can be deleted at any time: they are made again.
// Who may see a picture is decided in src/routes/files.js, before this is asked.
const fs = require('fs'), path = require('path');
const { DATA_DIR, UPLOADS } = require('./db');
let sharp = null;
try { sharp = require('sharp'); sharp.concurrency(1); sharp.cache(false); } catch (e) { console.error('No small pictures, the full ones are used:', e.message); }

const DIR = path.join(DATA_DIR, 'thumbs'), SIZES = [200, 640];
const nameOf = (filename, w) => `${path.basename(filename)}-${w}.webp`;
const making = new Map();
let line = Promise.resolve(); // one picture at a time: the server is small

// The name of the small copy in DIR, or null when there is none to give (then the full picture is sent).
async function small(filename, w) {
  if (!sharp || !SIZES.includes(w)) return null;
  const name = nameOf(filename, w), out = path.join(DIR, name);
  if (fs.existsSync(out)) return name;
  if (!making.has(name)) {
    const job = line.then(async () => {
      fs.mkdirSync(DIR, { recursive: true });
      await sharp(path.join(UPLOADS, path.basename(filename))).rotate().resize({ width: w, height: w, fit: 'outside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(out + '.part');
      // Removed while it was being made: a picture that is gone leaves no copy behind.
      if (!fs.existsSync(path.join(UPLOADS, path.basename(filename)))) { fs.rmSync(out + '.part', { force: true }); return null; }
      fs.renameSync(out + '.part', out);
      return name;
    }).catch(() => null).finally(() => making.delete(name));
    line = job; making.set(name, job);
  }
  return making.get(name);
}
const drop = (filename) => SIZES.forEach((w) => fs.unlink(path.join(DIR, nameOf(filename, w)), () => {}));

module.exports = { small, drop, DIR };
