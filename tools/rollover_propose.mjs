// Opens (once) an issue that proposes a season rollover and waits for the owner's approval.
// Reads rollover.json from tools/rollover_check.mjs. Nothing runs until the repository owner comments
// the single word  approve  on the issue (see .github/workflows/rollover-approve.yml).
// Env: GITHUB_TOKEN, GITHUB_REPOSITORY, ROLLOVER (path, default rollover.json)
import { readFileSync } from 'node:fs';

const TOKEN = process.env.GITHUB_TOKEN, REPO = process.env.GITHUB_REPOSITORY;
if (!TOKEN || !REPO) { console.error('GITHUB_TOKEN and GITHUB_REPOSITORY are required.'); process.exit(1); }
const r = JSON.parse(readFileSync(process.env.ROLLOVER || 'rollover.json', 'utf8'));
if (!r.action) { console.log('No rollover to propose.'); process.exit(0); }

const api = async (path, method = 'GET', body) => {
  const res = await fetch(`${process.env.GITHUB_API || "https://api.github.com"}/repos/${REPO}${path}`, { method, headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok && res.status !== 422) throw new Error(`${method} ${path} -> HTTP ${res.status} ${await res.text()}`);
  return res.json();
};
await api('/labels', 'POST', { name: 'rollover', color: '0e8a16', description: 'Season rollover waiting for approval' }).catch(() => {});

const title = r.action === 'close' ? `Season rollover: close out ${r.season_to_act_on}` : `Season rollover: set up ${r.season_to_act_on}`;
const existing = (await api(`/issues?state=all&labels=rollover&per_page=50`)).find(i => !i.pull_request && i.title === title);
if (existing) { console.log(`Already proposed in #${existing.number} (${existing.state}).`); process.exit(0); }

const what = r.action === 'close'
  ? `Approving runs **Close out season** for ${r.season_to_act_on}:\n- reads the final standings, champion and playoff field from ESPN\n- writes them into \`index.html\` (SEASONS, CHAMPIONS, PLAYOFF_QUALIFIERS)\n- adds ${r.season_to_act_on} to LOCKED_SEASONS in \`data.js\` so the weekly refresh stops touching it\n- commits the result to main\n\nThe commit is one revert away from undone (Actions run log links to it).`
  : `Approving runs **New season setup** for ${r.season_to_act_on}. It reads the new league from ESPN and posts, as a comment here, the divisions, playoff size, team names and a SEASONS starter block to paste into \`index.html\`. It commits nothing.`;
const body = `${r.reason}\n\n${what}\n\n**To approve, comment \`approve\` on this issue.** Only the repository owner's comment counts. To skip it, close this issue.\n\n_Checked ${r.at}._`;
const n = await api('/issues', 'POST', { title, body, labels: ['rollover'] });
console.log(`Opened #${n.number}: ${title}`);
