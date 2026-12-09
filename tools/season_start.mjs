// Season-start checklist. In the first days of September it opens one GitHub issue, "Season YYYY start
// checklist", and keeps it current: items that can be checked from the repo are ticked by this job; the
// rest are yours to tick. When everything is ticked the job comments and closes the issue.
// Runs daily from Sept 1 to 10 (season-start.yml); does nothing outside that window unless FORCE=1.
// Env: GITHUB_TOKEN, GITHUB_REPOSITORY (set by Actions). DRY=1 prints the issue body and changes nothing.
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { nflOpener, readState } from './season_calendar.mjs';

const now = new Date(), FORCE = process.env.FORCE === '1', DRY = process.env.DRY === '1';
const inWindow = now.getUTCMonth() === 8 && now.getUTCDate() <= 10;
if (!inWindow && !FORCE) { console.log('Outside the season-start window; nothing to do.'); process.exit(0); }
const year = FORCE && process.env.SEASON ? Number(process.env.SEASON) : now.getUTCFullYear();
const title = `Season ${year} start checklist`;
const read = f => existsSync(f) ? readFileSync(f, 'utf8') : '';
const evalConst = (file, name) => { try { const sb = {}; vm.createContext(sb); vm.runInContext(read(file) + `\n;this.V=${name};`, sb); return sb.V; } catch { return null; } };

const st = readState();
const sched = evalConst('data.js', 'FULL_SCHEDULE') || {};
const league = evalConst('espn_league.js', 'ESPN_LEAGUE') || {};
const drafts = evalConst('drafts_extra.js', 'DRAFTS_EXTRA') || {};
const html = read('index.html');
const L = league[year] || league[String(year)];
const hasSchedule = !!sched[year] && sched[year].length > 0;
const teamsFresh = !!(L && (L.teams || L.team || L.members) && L.asOf && L.asOf.startsWith(String(year)));
const hasOrder = !!(drafts[year] && drafts[year].order && drafts[year].order.length);
const hasPicks = !!(drafts[year] && drafts[year].picks && drafts[year].picks.length);
const closedPrev = new RegExp('\\b' + (year - 1) + '\\s*:\\s*\\[').test(html.slice(html.indexOf('const SEASONS = {'), html.indexOf('const SEASONS = {') + 60000));
const opener = nflOpener(year).toISOString().slice(0, 10);

const auto = [
  [closedPrev, `${year - 1} is closed out (final standings are in the site)`],
  [hasSchedule, `New season setup has run: ${year} schedule is in data.js`],
  [teamsFresh, `ESPN team names, logos and owners for ${year} have been pulled (espn_league.js)`],
  [hasOrder, `Draft order for ${year} is on file (set by the March Madness pool, Article VII)`],
  [hasPicks, `Draft picks for ${year} are loaded (drafts workflow ran after the draft)`],
];
const manual = [
  'League settings on ESPN match the bylaws (roster slots, playoff teams, schedule length)',
  'Bylaw changes for the new season are in BYLAW_AMENDMENTS (index.html)',
  'ESPN cookies still work (the daily health check is green)',
  'Owner display names and team names look right on the Franchise page',
  'The weekly Gazette task points at gazette.md',
];
const box = (ok, t) => `- [${ok ? 'x' : ' '}] ${t}`;
const body = [`NFL kickoff is ${opener}. This list is refreshed each morning until it is complete.`, '', '**Checked by the job**', ...auto.map(([ok, t]) => box(ok, t)), '', '**Yours to tick**', ...manual.map(t => box(false, t)), '',
  `_Last checked ${now.toISOString().slice(0, 16)}Z. Items in the first group tick themselves; tick the second group by hand._`].join('\n');
if (DRY) { console.log(title + '\n\n' + body); process.exit(0); }

const TOKEN = process.env.GITHUB_TOKEN, REPO = process.env.GITHUB_REPOSITORY;
if (!TOKEN || !REPO) { console.error('GITHUB_TOKEN and GITHUB_REPOSITORY are required.'); process.exit(1); }
const api = async (path, method = 'GET', b) => {
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, { method, headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
  if (!r.ok && r.status !== 422) throw new Error(`${method} ${path} -> HTTP ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json();
};
await api('/labels', 'POST', { name: 'season-start', color: '0e8a16', description: 'Season-start checklist' }).catch(() => {});
const found = (await api(`/issues?state=all&labels=season-start&per_page=30`)).filter(i => !i.pull_request && i.title === title)[0];
if (!found) { const n = await api('/issues', 'POST', { title, body, labels: ['season-start'] }); console.log(`opened #${n.number}`); }
else if (found.state === 'open') {
  // keep the owner's own ticks: a manual box ticked in the issue stays ticked
  const ticked = new Set((found.body || '').split('\n').filter(l => l.startsWith('- [x] ')).map(l => l.slice(6)));
  const merged = body.split('\n').map(l => { const m = l.match(/^- \[ \] (.*)$/); return m && ticked.has(m[1]) ? `- [x] ${m[1]}` : l; }).join('\n');
  await api(`/issues/${found.number}`, 'PATCH', { body: merged });
  const open = merged.split('\n').some(l => l.startsWith('- [ ] '));
  if (!open) { await api(`/issues/${found.number}/comments`, 'POST', { body: `Everything is ticked. ${year} is ready to go. Closing.` }); await api(`/issues/${found.number}`, 'PATCH', { state: 'closed', state_reason: 'completed' }); console.log(`closed #${found.number}`); }
  else console.log(`updated #${found.number}`);
} else console.log(`#${found.number} already closed; nothing to do`);
