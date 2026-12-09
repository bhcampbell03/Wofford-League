// Season calendar shared by the automation jobs. The site has the same logic in index.html
// (seasonPhase / seasonEvents); keep the two in step if the dates change.
//   node tools/season_calendar.mjs            prints the current phase and the next events as JSON
// Exports: nflOpener(year), weekKickoff(year, week), phaseFor(now, state)
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function nflOpener(y) { const d = new Date(Date.UTC(y, 8, 1)); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1); d.setUTCDate(d.getUTCDate() + 3); return d; }
export function weekKickoff(y, w) { const d = new Date(nflOpener(y)); d.setUTCDate(d.getUTCDate() + 7 * (w - 1)); return d; }

// state: { latestYear, inProgressYear (or null), regularWeeks, playedRegular }
export function phaseFor(now, st) {
  if (st.inProgressYear) {
    const y = st.inProgressYear;
    if (st.playedRegular < st.regularWeeks) return { key: 'regular', year: y, week: st.playedRegular + 1, label: `Week ${st.playedRegular + 1} of ${st.regularWeeks}` };
    return { key: 'playoffs', year: y, week: st.playedRegular + 1, label: 'Playoffs' };
  }
  const next = st.latestYear + 1;
  if (now.getTime() < Date.UTC(next, 7, 1)) return { key: 'offseason', year: next, label: 'Offseason' };
  if (now.getTime() < nflOpener(next).getTime()) return { key: 'preseason', year: next, label: 'Preseason' };
  return { key: 'regular', year: next, week: 1, label: 'Week 1' };
}

export function readState(file = 'data.js') {
  const sb = {}; vm.createContext(sb);
  vm.runInContext(readFileSync(file, 'utf8') + '\n;this.M=MATCHUPS;this.F=FULL_SCHEDULE;this.S=(typeof SEASONS!=="undefined")?SEASONS:{};', sb);
  const years = Object.keys(sb.M).map(Number).sort((a, b) => a - b), latest = years[years.length - 1];
  const regularWeeks = (sb.F[latest] || []).filter(w => !w.playoff).length;
  const playedRegular = (sb.M[latest] || []).filter(w => !w.playoff).length;
  // SEASONS (final standings) lives in index.html; a season with an entry there is finished.
  let finished = false;
  try {
    const html = readFileSync('index.html', 'utf8'); const i = html.indexOf('const SEASONS = {');
    if (i >= 0) { const j = html.indexOf('\nconst ', i + 10); finished = new RegExp('\\b' + latest + '\\s*:\\s*\\[').test(html.slice(i, j > 0 ? j : i + 60000)); }
  } catch { /* no index.html next to the data: treat the season as in progress */ }
  return { latestYear: latest, inProgressYear: finished ? null : latest, regularWeeks, playedRegular, schedule: sb.F, matchups: sb.M };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const st = readState(); const now = new Date();
  console.log(JSON.stringify({ at: now.toISOString(), phase: phaseFor(now, st), opener: nflOpener((phaseFor(now, st)).year).toISOString().slice(0, 10) }, null, 1));
}
