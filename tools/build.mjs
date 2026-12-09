// Builds index.html from the pieces in src/ (and back).
//   node tools/build.mjs            src/*  -> index.html   (pieces joined in file-name order)
//   node tools/build.mjs --check    exit 1 if index.html is not exactly what src/ builds (CI uses this)
//   node tools/build.mjs --extract  index.html -> src/*     (run after anything edits index.html directly)
// index.html stays one self-contained file; the site and the other tools read it as before.
// Each piece starts, inside index.html, with a marker line carrying its file name, e.g.
//   //@@ src/20-nav-home.js        (JavaScript pieces)     <!--@@ src/01-head.html -->  (HTML pieces)
// The marker is what lets --extract cut the file apart again without a separate list.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';

const SRC = 'src', OUT = process.env.OUT || 'index.html';
const mode = process.argv[2] || '';
const marker = f => f.endsWith('.js') ? `//@@ ${SRC}/${f}\n` : `<!--@@ ${SRC}/${f} -->\n`;
const MARK_RE = /^(?:\/\/@@ |<!--@@ )src\/(\S+?)(?: -->)?$/;

function build() {
  const files = readdirSync(SRC).filter(f => /^\d\d-.+\.(js|html)$/.test(f)).sort();
  if (!files.length) throw new Error('src/ has no pieces');
  return files.map(f => marker(f) + readFileSync(`${SRC}/${f}`, 'utf8')).join('');
}

function extract() {
  const lines = readFileSync(OUT, 'utf8').split('\n');
  const pieces = []; let cur = null;
  lines.forEach((ln, i) => {
    const m = MARK_RE.exec(ln);
    if (m) { cur = { name: m[1], body: [] }; pieces.push(cur); }
    else if (cur) cur.body.push(ln);
    else if (ln !== '') throw new Error(`index.html line ${i + 1} sits before the first marker`);
  });
  if (!pieces.length) throw new Error('index.html has no //@@ markers; nothing to extract');
  if (existsSync(SRC)) for (const f of readdirSync(SRC)) if (/^\d\d-.+\.(js|html)$/.test(f)) rmSync(`${SRC}/${f}`);
  mkdirSync(SRC, { recursive: true });
  pieces.forEach(p => writeFileSync(`${SRC}/${p.name}`, p.body.join('\n') + (p === pieces.at(-1) ? '' : '\n')));
  return pieces.length;
}

if (mode === '--extract') console.log(`Extracted ${extract()} pieces into ${SRC}/`);
else if (mode === '--check') {
  const built = build(), cur = readFileSync(OUT, 'utf8');
  if (built !== cur) { console.error(`${OUT} does not match what ${SRC}/ builds. Run "node tools/build.mjs" (edited src/) or "node tools/build.mjs --extract" (edited ${OUT} directly).`); process.exit(1); }
  console.log(`${OUT} matches ${SRC}/`);
} else { writeFileSync(OUT, build()); console.log(`Built ${OUT} (${(readFileSync(OUT).length / 1024).toFixed(0)} KB)`); }
