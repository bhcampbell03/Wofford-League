#!/usr/bin/env python3
"""Merge a Wofford League ESPN scrape (tools/espn_fetch.mjs or the bookmarklet) into data.js.

Usage:  python3 tools/merge_scrape.py scrape.json [--data data.js] [--force] [--ids-only]

What it rewrites in data.js (the lines marked "@auto"):
  * MATCHUPS[year]          <- scrape["schedule"][year]      (scores, played weeks, playoff rounds,
                                                              title-game flag, bracket tiers)
  * FULL_SCHEDULE[year]     <- scrape["fullSchedule"][year]  (pairings, all weeks)
  * PLAYER_SCORES[year]     <- scrape["playerScores"][year]  (box scores, with ESPN player id as "i")
  * ESPN_PROJECTIONS[year]  <- scrape["projections"][year]   (merged week by week)
  * TRADES_AUTO[year]       <- scrape["trades"][year]        (executed trades, by team name)
  * TEAM_IDS[year]          <- scrape["teamIds"][year]       (ESPN team id -> team name)
Everything else in data.js (PRIMETIME_SCHEDULE, other years) is left alone.
A scrape is the whole season so far, so each run replaces that year's lines.
It refuses to shrink a year (fewer weeks than data.js already has) unless --force.

--ids-only: only attach ESPN player ids ("i") to box-score entries already in data.js
(matched by week + player name). Scores, team names and everything else stay untouched.
Use it to backfill ids for seasons whose data was hand-cleaned.
"""
import json, re, subprocess, sys, shutil

def clean(n):                      # ESPN sometimes doubles spaces in team names
    return re.sub(r'\s+', ' ', n).strip()

def js(o):
    return json.dumps(o, separators=(',', ':'), ensure_ascii=False)

def week_entry_matchup(w):
    g = [[clean(r[0]), r[1], clean(r[2]), r[3]] + list(r[4:]) for r in w['g']]
    parts = ['w:%d' % w['w']]
    if w.get('playoff'): parts.append('playoff:%s' % js(w['playoff']))
    if w.get('tiers'): parts.append('tiers:%s' % js(w['tiers']))
    if w.get('champ_game'): parts.append('champ_game:true')
    parts.append('g:' + js(g))
    return '{' + ','.join(parts) + '}'

def week_entry_schedule(w):
    g = [[clean(a), clean(b)] for a, b in w['g']]
    parts = ['w:%d' % w['w']]
    if w.get('playoff'): parts.append('playoff:%s' % js(w['playoff']))
    parts.append('g:' + js(g))
    return '{' + ','.join(parts) + '}'

def add_year(text, block_start_pat, new):
    s = text.index(block_start_pat)
    e = text.index('\n};', s)
    block = text[s:e].rstrip()
    if not block.endswith((',', '{')): block += ','
    return text[:s] + block + '\n' + new + text[e:]

def replace_year_line(text, marker, year, body, block_start_pat):
    """Replace the line after '// @auto <marker>-<year>' ; if absent, append a new
    year to the end of the block that starts with block_start_pat."""
    mark = '  // @auto %s-%s' % (marker, year)
    pat = re.compile(r'^' + re.escape(mark) + r'[^\n]*\n  (\d{4}):(.*?)(,?)$', re.M)
    m = pat.search(text)
    new = '%s (rewritten by tools/merge_scrape.py)\n  %s:%s' % (mark, year, body)
    if m:
        return text[:m.start()] + new + m.group(3) + text[m.end():]
    return add_year(text, block_start_pat, new)

def read_year_line(text, marker, year):
    mark = '  // @auto %s-%s' % (marker, year)
    pat = re.compile(r'^' + re.escape(mark) + r'[^\n]*\n  (\d{4}):(.*?)(,?)$', re.M)
    m = pat.search(text)
    return json.loads(m.group(2)) if m else None

def played_weeks(text, const, year):
    s = text.index('const %s = {' % const)
    e = text.index('\n};', s)
    m = re.search(r'^  %s:\[(.*)\],?$' % year, text[s:e], re.M)
    return len(re.findall(r'\{w:\d+', m.group(1))) if m else 0

def player_entry(p):
    d = {'name': p['name'], 'pos': p['pos'], 'pts': p['pts'],
         'slotId': p.get('slotId'), 'bench': p['bench']}
    if p.get('id') is not None: d['i'] = p['id']
    return d

def player_score_line(text, year):
    return re.search(r'^(  "%s":)(\{.*\})(,?)$' % year, text, re.M)

def attach_ids(text, scrape, report):
    for year, wks in scrape['playerScores'].items():
        m = player_score_line(text, year)
        if not m:
            report.append('%s: no box scores in data.js, skipped' % year); continue
        cur = json.loads(m.group(2))
        by_week, by_name = {}, {}
        for wk, teams in wks.items():
            for plist in teams.values():
                for p in plist:
                    if p.get('id') is None: continue
                    by_week.setdefault(wk, {}).setdefault(p['name'], set()).add(p['id'])
                    by_name.setdefault(p['name'], set()).add(p['id'])
        done = miss = 0
        for wk, teams in cur.items():
            for plist in teams.values():
                for p in plist:
                    if p.get('i') is not None: continue
                    ids = by_week.get(wk, {}).get(p['name']) or by_name.get(p['name'])
                    if ids and len(ids) == 1: p['i'] = next(iter(ids)); done += 1
                    else: miss += 1
        text = text[:m.start()] + m.group(1) + js(cur) + m.group(3) + text[m.end():]
        report.append('%s ids attached: %d entries (%d unmatched)' % (year, done, miss))
    return text

def merge_projections(text, projections, report):
    for year, weeks in projections.items():
        if not weeks: continue
        cur = read_year_line(text, 'projections', year) or {}
        for wk, v in weeks.items():
            old = cur.get(str(wk), {})
            if 'slots' in old and 'slots' not in v: v['slots'] = old['slots']   # keep hand-entered notes
            cur[str(wk)] = v
        text = replace_year_line(text, 'projections', year, js(cur), 'const ESPN_PROJECTIONS = {')
        report.append('%s projections: week(s) %s' % (year, ','.join(sorted(weeks, key=int))))
    return text

def merge_trades(text, trades, report):
    if 'const TRADES_AUTO = {' not in text:
        text = text.replace('\nconst ESPN_PROJECTIONS = {', '\nconst TRADES_AUTO = {\n};\n\nconst ESPN_PROJECTIONS = {', 1)
    for year, lst in trades.items():
        text = replace_year_line(text, 'trades', year, js(lst), 'const TRADES_AUTO = {')
        report.append('%s trades: %d executed' % (year, len(lst)))
    return text

def merge_team_ids(text, team_ids, report):
    if 'const TEAM_IDS = {' not in text:
        text = text.replace('\nconst TRADES_AUTO = {', '\nconst TEAM_IDS = {\n};\n\nconst TRADES_AUTO = {', 1)
    for year, names in team_ids.items():
        text = replace_year_line(text, 'team-ids', year, js({str(k): clean(v) for k, v in names.items()}), 'const TEAM_IDS = {')
        report.append('%s team names: %d' % (year, len(names)))
    return text

# Team names ESPN returns in a different case than the site uses.
NAME_FIX = {'BED BATH AND BIJAN': 'Bed Bath and Bijan'}
def fix_names(o):
    if isinstance(o, str): return NAME_FIX.get(o, o)
    if isinstance(o, list): return [fix_names(x) for x in o]
    if isinstance(o, dict): return {fix_names(k): fix_names(v) for k, v in o.items()}
    return o

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    force = '--force' in sys.argv
    ids_only = '--ids-only' in sys.argv
    data_path = 'data.js'
    if '--data' in sys.argv: data_path = sys.argv[sys.argv.index('--data') + 1]; args.remove(data_path)
    if not args: sys.exit(__doc__)
    scrape = fix_names(json.load(open(args[0])))
    if 'playerScores' not in scrape: sys.exit('Scrape is missing "playerScores" -- is this the right file?')
    text = open(data_path, encoding='utf-8').read()
    # A closed season is frozen: tools/close_season.mjs lists it in LOCKED_SEASONS, and the weekly
    # refresh leaves it alone (--force overrides, for a deliberate correction).
    lm = re.search(r'const LOCKED_SEASONS = \[([^\]]*)\]', text)
    locked = {s.strip() for s in lm.group(1).split(',') if s.strip()} if lm else set()
    if locked and not force:
        skipped = [y for y in list(scrape.get('schedule', {})) + list(scrape.get('playerScores', {})) if str(y) in locked]
        if skipped:
            for k in ('schedule', 'fullSchedule', 'playerScores', 'projections', 'trades', 'teamIds'):
                if isinstance(scrape.get(k), dict):
                    for y in list(scrape[k]):
                        if str(y) in locked: del scrape[k][y]
            print('Locked season(s) left untouched: %s (use --force to override)' % ', '.join(sorted(set(map(str, skipped)))))
            if not any(scrape.get(k) for k in ('schedule', 'playerScores')): return
    shutil.copyfile(data_path, data_path + '.bak')
    report = []

    if ids_only:
        text = attach_ids(text, scrape, report)
    else:
        for k in ('schedule', 'fullSchedule'):
            if k not in scrape: sys.exit('Scrape is missing "%s" -- is this the right file?' % k)
        for year in sorted(scrape['schedule']):
            weeks = sorted(scrape['schedule'][year], key=lambda w: w['w'])
            if not weeks: continue
            have = played_weeks(text, 'MATCHUPS', year)
            if len(weeks) < have and not force:
                sys.exit('Refusing: scrape has %d weeks of %s but data.js already has %d. Use --force to override.' % (len(weeks), year, have))
            bad = [w['w'] for w in weeks if len(w['g']) != 6 and not w.get('playoff')]
            if bad: print('WARNING: weeks %s do not have 6 games' % bad)
            text = replace_year_line(text, 'matchups', year,
                '[' + ','.join(week_entry_matchup(w) for w in weeks) + ']', 'const MATCHUPS = {')
            if year in scrape['fullSchedule']:
                fs = sorted(scrape['fullSchedule'][year], key=lambda w: w['w'])
                text = replace_year_line(text, 'full-schedule', year,
                    '[' + ','.join(week_entry_schedule(w) for w in fs) + ']', 'const FULL_SCHEDULE = {')
            report.append('%s: %d played weeks (was %d)' % (year, len(weeks), have))
        for year, wks in scrape['playerScores'].items():
            out = {}
            for wk in sorted(wks, key=int):
                out[wk] = {clean(team): [player_entry(p) for p in pl] for team, pl in wks[wk].items()}
            mark = '  // @auto player-scores-%s' % year
            pat = re.compile(r'^' + re.escape(mark) + r'[^\n]*\n  "%s":.*?(,?)$' % year, re.M)
            body = '%s (rewritten by tools/merge_scrape.py)\n  "%s":%s' % (mark, year, js(out))
            m = pat.search(text)
            if m: text = text[:m.start()] + body + m.group(1) + text[m.end():]
            else: text = add_year(text, 'const PLAYER_SCORES = {', body)
            report.append('%s box scores: %d weeks' % (year, len(out)))
        if scrape.get('projections'): text = merge_projections(text, scrape['projections'], report)
        if scrape.get('trades'): text = merge_trades(text, scrape['trades'], report)
        if scrape.get('teamIds'): text = merge_team_ids(text, scrape['teamIds'], report)

    open(data_path, 'w', encoding='utf-8').write(text)
    # sanity check: data.js must still parse and define the constants the site needs
    try:
        chk = ("const vm=require('vm'),fs=require('fs');const c={};vm.createContext(c);"
               "vm.runInContext(fs.readFileSync(process.argv[1],'utf8')+';this.o={m:MATCHUPS,f:FULL_SCHEDULE,p:PLAYER_SCORES,t:PRIMETIME_SCHEDULE,e:ESPN_PROJECTIONS}',c);"
               "console.log('data.js parses OK')")
        subprocess.run(['node', '-e', chk, data_path], check=True)
    except FileNotFoundError:
        print('(node not found; skipped syntax check)')
    except subprocess.CalledProcessError:
        shutil.copyfile(data_path + '.bak', data_path)
        sys.exit('data.js failed to parse after merge -- restored the previous version.')
    print('\n'.join(report))
    print('Reminder: PRIMETIME_SCHEDULE in data.js is hand-edited (not in the scrape).')

if __name__ == '__main__':
    main()
