// Calendar feeds for the current season: calendar/league.ics (lineup locks and playoff rounds) and calendar/<owner>.ics (that owner's matchup each week plus lineup locks).
// Subscribe in Google Calendar, Apple Calendar or Outlook with the file's URL; calendar apps re-read it on their own schedule, and a weekly workflow rebuilds it.
// Dates follow the site's season calendar: week 1 is the Thursday after Labor Day, lineups lock at 8:15 pm ET on Thursdays.
// usage: node tools/build_calendar.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { loadEngine } from './engine_node.mjs';

const BASE = 'https://bhcampbell03.github.io/Wofford-League/';
const E = loadEngine('.'), run = E.run;
const year = run('Math.max(...Object.keys(FULL_SCHEDULE).map(Number))');
const sched = JSON.parse(run(`JSON.stringify(FULL_SCHEDULE[${year}])`));
const teams = JSON.parse(run(`JSON.stringify((function(){ const m = {}; Object.keys(SEASONS).forEach(y=>(SEASONS[y]||[]).forEach(t=>{ if(t.owner!=='rm2') m[t.team] = t.owner; })); return m; })())`));
const latestName = JSON.parse(run(`JSON.stringify((function(){ const m = {}; Object.keys(SEASONS).sort().forEach(y=>(SEASONS[y]||[]).forEach(t=>{ m[t.owner] = t.team; })); return m; })())`));
const opener = () => { const d = new Date(Date.UTC(year, 8, 1)); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1); d.setUTCDate(d.getUTCDate() + 3); return d; };
const kick = w => { const d = opener(); d.setUTCDate(d.getUTCDate() + 7 * (w - 1)); return d; };
const etOff = d => { const nth = (m, n) => { const x = new Date(Date.UTC(year, m, 1)); while (x.getUTCDay() !== 0) x.setUTCDate(x.getUTCDate() + 1); x.setUTCDate(x.getUTCDate() + 7 * (n - 1)); return x; }; return d >= nth(2, 2) && d < nth(10, 1) ? 4 : 5; };
const lock = w => { const k = kick(w), t = new Date(Date.parse(k.toISOString().slice(0, 10) + 'T00:00:00Z') + ((20 + etOff(k)) * 60 + 15) * 60000); return t; };
const stamp = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const day = d => d.toISOString().slice(0, 10).replace(/-/g, '');
const esc = s => String(s).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
const fold = l => { const out = []; while (l.length > 74) { out.push(l.slice(0, 74)); l = ' ' + l.slice(74); } out.push(l); return out.join('\r\n'); };
const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const cal = (name, events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wofford League//Season Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${esc(name)}`, 'X-WR-TIMEZONE:America/New_York', 'REFRESH-INTERVAL;VALUE=DURATION:PT12H', ...events.flat(), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
const timed = (uid, title, start, mins, desc) => ['BEGIN:VEVENT', `UID:${uid}@wofford-league`, `DTSTAMP:${now}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + mins * 60000))}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc || '')}`, `URL:${BASE}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'TRIGGER:-PT2H', 'END:VALARM', 'END:VEVENT'];
const allDay = (uid, title, d, desc) => { const e = new Date(d); e.setUTCDate(e.getUTCDate() + 1); return ['BEGIN:VEVENT', `UID:${uid}@wofford-league`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${day(d)}`, `DTEND;VALUE=DATE:${day(e)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc || '')}`, `URL:${BASE}`, 'END:VEVENT']; };
const reg = sched.filter(w => !w.playoff), last = reg.length ? reg[reg.length - 1].w : 14;
const lockEv = w => timed(`${year}-lock-${w}`, w > last ? `Playoff round ${w - last}: lineups lock` : `Week ${w}: lineups lock`, lock(w), 30, 'Thursday Night Football kickoff. Set your lineup before this.');
mkdirSync('calendar', { recursive: true });
writeFileSync('calendar/league.ics', cal(`Wofford League ${year}`, sched.map(w => lockEv(w.w))));
const owners = Object.keys(latestName).filter(o => o !== 'rm2');
for (const o of owners) {
  const ev = [];
  for (const w of sched) {
    ev.push(lockEv(w.w));
    const g = (w.g || []).find(([a, b]) => teams[a] === o || teams[b] === o);
    if (g) { const opp = teams[g[0]] === o ? g[1] : g[0]; ev.push(allDay(`${year}-${o}-wk${w.w}`, `Week ${w.w}: vs ${opp}`, kick(w.w), `${latestName[o]} against ${opp}.`)); }
    else if (w.playoff) ev.push(allDay(`${year}-${o}-po${w.w}`, `Playoff round ${w.w - last}: if you are in the field`, kick(w.w), 'Playoff matchups are set after the regular season ends.'));
  }
  writeFileSync(`calendar/${o}.ics`, cal(`${latestName[o]} ${year}`, ev));
}
writeFileSync('calendar/index.json', JSON.stringify({ year, league: BASE + 'calendar/league.ics', owners: Object.fromEntries(owners.map(o => [o, { team: latestName[o], url: `${BASE}calendar/${o}.ics` }])) }, null, 1) + '\n');
console.log(`${year}: league feed and ${owners.length} owner feeds`);
