// Fills in ESPN player ids for lineup rows that lack them (2024-25 rows in data.js carry names only), using the
// names and ids in the scraped box scores. Writes player_ids.js: PLAYER_IDS["Name|POS"] = espnId, and D/ST by team nickname.
//   node tools/build_player_ids.mjs
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const sb = {}; vm.createContext(sb);
for (const f of ['data.js', 'history_lineups.js']) if (existsSync(f)) vm.runInContext(readFileSync(f, 'utf8') + '\n;', sb, { filename: f });
const PS = vm.runInContext("typeof PLAYER_SCORES==='undefined'?{}:PLAYER_SCORES", sb), HL = vm.runInContext("typeof HISTORY_LINEUPS==='undefined'?{}:HISTORY_LINEUPS", sb);
const norm = s => String(s).toLowerCase().replace(/\./g, '').replace(/'/g, '').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim();
// box score names -> candidates {id,pos}
const cand = {};
for (const y of readdirSync('data/nfl').filter(d => /^\d{4}$/.test(d))) for (const f of readdirSync(`data/nfl/${y}`).filter(f => /^w\d+\.json$/.test(f)))
  for (const g of JSON.parse(readFileSync(`data/nfl/${y}/${f}`, 'utf8')).data) for (const t of g.players) for (const p of t.players) {
    const k = norm(p.name); const a = cand[k] ||= {}; a[p.id] = a[p.id] || { id: p.id, pos: p.pos || '' }; if (p.pos) a[p.id].pos = p.pos; }
const out = {}, miss = new Set();
const NICK = { Falcons: 1, Bills: 2, Bears: 3, Bengals: 4, Browns: 5, Cowboys: 6, Broncos: 7, Lions: 8, Packers: 9, Titans: 10, Colts: 11, Chiefs: 12, Raiders: 13, Rams: 14, Dolphins: 15, Vikings: 16, Patriots: 17, Saints: 18, Giants: 19, Jets: 20, Eagles: 21, Cardinals: 22, Steelers: 23, Chargers: 24, '49ers': 25, Seahawks: 26, Buccaneers: 27, Commanders: 28, Washington: 28, Panthers: 29, Jaguars: 30, Ravens: 33, Texans: 34 };
const rows = [];
for (const src of [PS, HL]) for (const y of Object.values(src)) for (const w of Object.values(y)) for (const t of Object.values(w)) for (const p of t) if ((p.i ?? p.id) == null) rows.push(p);
for (const p of rows) {
  const key = `${p.name}|${p.pos}`; if (key in out || miss.has(key)) continue;
  if (p.pos === 'D/ST') { const nick = String(p.name).replace(/\s*D\/ST.*/, '').trim(), id = NICK[nick] || NICK[nick.split(' ').pop()]; if (id) out[key] = -(16000 + id); else miss.add(key); continue; }
  const c = Object.values(cand[norm(p.name)] || {}), pick = c.find(x => x.pos === p.pos) || (c.length === 1 ? c[0] : null);
  if (pick) out[key] = +pick.id; else miss.add(key);
}
writeFileSync('player_ids.js', '// Written by tools/build_player_ids.mjs: ESPN ids for lineup rows that only carry names.\nconst PLAYER_IDS = ' + JSON.stringify(out) + ';\n');
console.log(`${rows.length} rows without ids; ${Object.keys(out).length} names matched, ${miss.size} not matched${miss.size ? ' (e.g. ' + [...miss].slice(0, 6).join(', ') + ')' : ''}`);
