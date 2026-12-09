// Exploratory decode of the Recent Activity feed (lm-api-communication). Writes activity_decode.md with a few full topics per message type.
// Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID, SEASON (default current)
import { writeFileSync } from 'node:fs';
const env = process.env, LEAGUE = env.ESPN_LEAGUE_ID, Y = Number(env.SEASON) || 2026;
const filt = { topics: { filterDateRange: { value: Date.UTC(Y, 6, 1), additionalValue: Date.UTC(Y + 1, 2, 1) }, filterExcludeMessageTypeIds: { value: [106, 202, 232, 184, 183, 229, 228, 227, 230, 231, 286, 188] }, filterIncludeMessageTypeIds: null, filterMessageToAndFromIds: null, filterType: { value: ['ACTIVITY_TRANSACTIONS'] }, limit: 5000, limitPerMessageSet: { value: 5000 }, offset: 0, sortFor: { sortPriority: 2, sortAsc: false }, sortMessageDate: { sortPriority: 1, sortAsc: false } } };
const res = await fetch(`https://lm-api-communication.fantasy.espn.com/apis/v3/games/ffl/seasons/${Y}/segments/0/leagues/${LEAGUE}/communication/?view=kona_league_communication`, { headers: { Cookie: `espn_s2=${env.ESPN_S2}; SWID=${env.ESPN_SWID}`, Accept: 'application/json', 'x-fantasy-filter': JSON.stringify(filt), 'x-fantasy-platform': 'espn-fantasy-web', 'x-fantasy-source': 'kona' } });
const j = await res.json(); const topics = j.topics || [];
const c = m => { const o = { t: m.messageTypeId, id: m.targetId, from: m.from, to: m.to, for: m.for, d: new Date(m.date).toISOString().slice(0, 16) }; Object.keys(o).forEach(k => o[k] === undefined && delete o[k]); return o; };
const out = ['# Activity feed decode', '', `${Y}: ${topics.length} topics (ACTIVITY_TRANSACTIONS only), ${topics.reduce((a, t) => a + (t.messages || []).length, 0)} messages`, ''];
const sizes = {}; topics.forEach(t => { const k = (t.messages || []).map(m => m.messageTypeId).sort().join('+'); sizes[k] = (sizes[k] || 0) + 1; });
out.push('Topic shapes (message types in one topic): ' + JSON.stringify(sizes), '');
const seen = {}; topics.forEach(t => { const k = (t.messages || []).map(m => m.messageTypeId).sort().join('+'); seen[k] = (seen[k] || 0) + 1; if (seen[k] <= 3) out.push(`- shape ${k}: topic keys ${Object.keys(t).filter(x => !/creationInfo|lastUpdateInfo|author/.test(x)).join(',')}; ${JSON.stringify((t.messages || []).map(c))}`); });
writeFileSync('activity_decode.md', out.join('\n') + '\n'); console.log(out.join('\n').slice(0, 3000));
