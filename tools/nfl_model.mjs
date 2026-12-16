// Scoring and defense projection for the Wofford League, built on NFL box scores.
//   fantasyPoints(line)     scores one player's box-score line with the league's ESPN scoring settings
//   projectDefense(input)   expected D/ST points for one game, adjusted for how high scoring the opponent is
// Pure functions with no I/O, so the projection builder and the tests can both use them.

// ---- League scoring (from the league's ESPN scoring settings) ----
export const SCORING = {
  passYd: 0.04, passTd: 4, int: -2, rushYd: 0.1, rushTd: 6, recYd: 0.1, rec: 1, recTd: 6,
  fumLost: -2, retTd: 6, xp: 1, fgMiss: -1, fg: [[0, 39, 3], [40, 49, 4], [50, 59, 5], [60, 999, 6]],
  sack: 1, takeaway: 2, safety: 2, blockedKick: 2, defTd: 6,
};
// Rows the settings page does not list (18-27 points allowed, 300-349 yards allowed) score 0.
export const PA_TIERS = [[0, 0, 5], [1, 6, 4], [7, 13, 3], [14, 17, 1], [18, 27, 0], [28, 34, -1], [35, 45, -3], [46, 999, -5]];
export const YA_TIERS = [[0, 99, 5], [100, 199, 3], [200, 299, 2], [300, 349, 0], [350, 399, -1], [400, 449, -3], [450, 499, -5], [500, 549, -6], [550, 9999, -7]];

const n = v => (Number.isFinite(+v) ? +v : 0);
const tier = (tiers, x) => { for (const [lo, hi, pts] of tiers) if (x >= lo && x <= hi) return pts; return 0; };

// Points for one player's line. Field names match the scraper output (data/nfl/*.json). Two-point
// conversions are not in the box score and are not counted.
export function fantasyPoints(p) {
  const S = SCORING;
  let pts = n(p.pass_yds) * S.passYd + n(p.pass_td) * S.passTd + n(p.pass_int) * S.int
    + n(p.rush_yds) * S.rushYd + n(p.rush_td) * S.rushTd
    + n(p.rec) * S.rec + n(p.rec_yds) * S.recYd + n(p.rec_td) * S.recTd
    + n(p.fum_lost) * S.fumLost + (n(p.kr_td) + n(p.pr_td)) * S.retTd
    + n(p.xp_made) * S.xp + Math.max(0, n(p.fg_att) - n(p.fg_made)) * S.fgMiss;
  for (const d of p.fg_dists || []) pts += tier(S.fg, d);
  return Math.round(pts * 100) / 100;
}

// Points for a team defense from its game line: {pa, ya, sacks, ints, fr, def_td, safeties, blocks}.
export function defensePoints(d) {
  const S = SCORING;
  return tier(PA_TIERS, n(d.pa)) + tier(YA_TIERS, n(d.ya)) + n(d.sacks) * S.sack
    + (n(d.ints) + n(d.fr)) * S.takeaway + n(d.def_td) * S.defTd + n(d.safeties) * S.safety + n(d.blocks) * S.blockedKick;
}

// ---- Defense projection ----
// Expected tier points: spread an expected total over a bell curve (integers, floored at 0) and weight each
// value by the league's tier for it.
const cdf = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
export function expectedTierPoints(tiers, mean, sd) {
  let total = 0, mass = 0;
  for (const [lo, hi, pts] of tiers) {
    const a = lo <= 0 ? -Infinity : lo - 0.5, b = hi >= 9000 ? Infinity : hi + 0.5;
    const pr = cdf((b - mean) / sd) - cdf((a - mean) / sd);
    total += pr * pts; mass += pr;
  }
  return mass > 0 ? total / mass : 0;
}

export const LEAGUE = { points: 22.5, yards: 330, sacks: 2.6, takeaways: 1.4, defTd: 0.16, safeties: 0.03, blocks: 0.05 };
const SD = { points: 9.6, yards: 75 };
const shrink = (g, k) => g / (g + k);

// Expected points the opponent scores against this defense.
//   opp.pf = the opponent offense's points per game, def.pa = this defense's points allowed per game.
//   Each is pulled toward the league average by sample size, then added to the league average. When a
//   betting line is available, its implied total counts for lineWeight of the answer.
export function expectedOppPoints({ opp, def, league = LEAGUE, implied = null, lineWeight = 0.6, k = 6 }) {
  const model = league.points + shrink(opp.games || 0, k) * (n(opp.pf) - league.points) + shrink(def.games || 0, k) * (n(def.pa) - league.points);
  const m = Math.max(6, model);
  return implied == null ? m : lineWeight * implied + (1 - lineWeight) * m;
}
export function expectedOppYards({ opp, def, league = LEAGUE, k = 6 }) {
  return Math.max(150, league.yards + shrink(opp.games || 0, k) * (n(opp.ypg) - league.yards) + shrink(def.games || 0, k) * (n(def.ya) - league.yards));
}

// opp = {pf, ypg, sacksAllowed, turnovers, games}  (the offense this defense faces, per game)
// def = {pa, ya, sacks, takeaways, defTd, games}   (this defense, per game)
// implied = betting-line implied points for the opponent (optional)
export function projectDefense({ opp, def, league = LEAGUE, implied = null, lineWeight = 0.6 }) {
  const oppPoints = expectedOppPoints({ opp, def, league, implied, lineWeight });
  const oppYards = expectedOppYards({ opp, def, league });
  const s = shrink(def.games || 0, 6);
  // Rates move halfway toward the opponent's tendency (a team that gives up many sacks hands out more of them).
  const adj = (rate, base, oppRate, oppBase) => (base + s * (n(rate) - base)) * Math.pow(Math.max(0.6, Math.min(1.6, n(oppRate) / oppBase)) || 1, 0.5);
  const sacks = adj(def.sacks, league.sacks, opp.sacksAllowed ?? league.sacks, league.sacks);
  const takeaways = adj(def.takeaways, league.takeaways, opp.turnovers ?? league.takeaways, league.takeaways);
  const defTd = league.defTd + s * (n(def.defTd) - league.defTd) * 0.5;
  const parts = {
    pointsAllowed: expectedTierPoints(PA_TIERS, oppPoints, SD.points),
    yardsAllowed: expectedTierPoints(YA_TIERS, oppYards, SD.yards),
    sacks: sacks * SCORING.sack,
    takeaways: takeaways * SCORING.takeaway,
    touchdowns: defTd * SCORING.defTd,
    other: league.safeties * SCORING.safety + league.blocks * SCORING.blockedKick,
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  const r = x => Math.round(x * 100) / 100;
  return { oppPoints: r(oppPoints), oppYards: Math.round(oppYards), parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, r(v)])), total: r(total) };
}

// Implied team totals from a line: favorite abbreviation + spread + over/under.
export function impliedTotals({ home, away, favorite, spread, overUnder }) {
  if (overUnder == null) return null;
  const s = Math.abs(n(spread));
  const fav = overUnder / 2 + s / 2, dog = overUnder / 2 - s / 2;
  if (favorite === home) return { home: fav, away: dog };
  if (favorite === away) return { home: dog, away: fav };
  return { home: overUnder / 2, away: overUnder / 2 };
}
