// Turns health.json into GitHub issues. One open issue per problem type (cookies, selftest, stale):
//   problem present, no open issue  -> open one (GitHub emails the repo owner)
//   problem present, issue open     -> add a comment at most once a day so the issue shows it is still true
//   problem gone, issue open        -> comment "recovered" and close it
// Env: GITHUB_TOKEN, GITHUB_REPOSITORY (set by Actions), HEALTH (path, default health.json)
import { readFileSync } from 'node:fs';

const TOKEN = process.env.GITHUB_TOKEN, REPO = process.env.GITHUB_REPOSITORY;
if (!TOKEN || !REPO) { console.error('GITHUB_TOKEN and GITHUB_REPOSITORY are required.'); process.exit(1); }
const report = JSON.parse(readFileSync(process.env.HEALTH || 'health.json', 'utf8'));
const LABEL = 'health-alert';
const KINDS = { cookies: 'ESPN cookies', selftest: 'ESPN endpoint check', stale: 'Stale site data' };

const api = async (path, method = 'GET', body) => {
  const res = await fetch(`${process.env.GITHUB_API || "https://api.github.com"}/repos/${REPO}${path}`, { method, headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok && res.status !== 422) throw new Error(`${method} ${path} -> HTTP ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
};
await api('/labels', 'POST', { name: LABEL, color: 'd93f0b', description: 'Raised by the daily health check' }).catch(() => {});
const open = (await api(`/issues?state=open&labels=${LABEL}&per_page=50`)).filter(i => !i.pull_request);
const titleOf = k => `Health check: ${KINDS[k]}`;
const runUrl = process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${REPO}/actions/runs/${process.env.GITHUB_RUN_ID}` : null;

for (const kind of Object.keys(KINDS)) {
  const issue = open.find(i => i.title === titleOf(kind));
  const probs = report.problems.filter(p => p.id === kind);
  if (probs.length) {
    const body = probs.map(p => `**${p.title}**\n\n${p.detail}`).join('\n\n---\n\n') + `\n\nChecked ${report.at}${runUrl ? ` ([run log](${runUrl}))` : ''}. This issue closes itself when the check passes again.`;
    if (!issue) { const n = await api('/issues', 'POST', { title: titleOf(kind), body, labels: [LABEL] }); console.log(`opened #${n.number}: ${titleOf(kind)}`); }
    else {
      const last = (await api(`/issues/${issue.number}/comments?per_page=1&sort=created&direction=desc`))[0];
      const lastAt = new Date(last ? last.created_at : issue.created_at).getTime();
      if (Date.now() - lastAt > 20 * 3600 * 1000) { await api(`/issues/${issue.number}/comments`, 'POST', { body: `Still failing as of ${report.at}.\n\n${probs.map(p => p.detail).join('\n\n')}` }); console.log(`commented on #${issue.number}`); }
      else console.log(`#${issue.number} already open and recently updated`);
    }
  } else if (issue) {
    await api(`/issues/${issue.number}/comments`, 'POST', { body: `Recovered: this check passed on ${report.at}${runUrl ? ` ([run log](${runUrl}))` : ''}. Closing.` });
    await api(`/issues/${issue.number}`, 'PATCH', { state: 'closed', state_reason: 'completed' });
    console.log(`closed #${issue.number}`);
  }
}
