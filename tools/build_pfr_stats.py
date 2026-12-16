#!/usr/bin/env python3
"""Writes pfr_stats.js from Pro Football Reference "Fantasy" season tables (saved as .xls, really HTML).
   python3 tools/build_pfr_stats.py <dir with NNNN_Fantasy_Data.xls files>
Keys are "Name|POS" using the league's spelling (ALIAS below); FB counts as RB. Fields follow PFR_COLS."""
import sys, re, glob, json, pandas as pd
ALIAS = {'Marquise Brown':'Hollywood Brown','Josh Palmer':'Joshua Palmer','Zonovan Knight':'Bam Knight',
         'Kenneth Gainwell':'Kenny Gainwell','Robbie Chosen':'Robbie Anderson'}
COLS = ['tm','age','g','gs','cmp','patt','pyds','ptd','int','ratt','ryds','rtd','tgt','rec','recyds','rectd','fl','pm2','ppr','vbd','posrank','ovrank']
SRC = {'tm':'Tm','age':'Age','g':'Games_G','gs':'Games_GS','cmp':'Passing_Cmp','patt':'Passing_Att','pyds':'Passing_Yds','ptd':'Passing_TD','int':'Passing_Int',
 'ratt':'Rushing_Att','ryds':'Rushing_Yds','rtd':'Rushing_TD','tgt':'Receiving_Tgt','rec':'Receiving_Rec','recyds':'Receiving_Yds','rectd':'Receiving_TD',
 'fl':'Fumbles_FL','pm2':'Scoring_2PM','ppr':'Fantasy_PPR','vbd':'Fantasy_VBD','posrank':'Fantasy_PosRank','ovrank':'Fantasy_OvRank'}
def num(v):
    try: x = float(v)
    except Exception: return 0
    return 0 if x != x else (int(x) if x == int(x) else round(x, 2))
out = {}
for f in sorted(glob.glob(sys.argv[1].rstrip('/') + '/*Fantasy_Data.xls')):
    yr = re.search(r'(\d{4})_Fantasy', f).group(1)
    df = pd.read_html(f)[0]
    df.columns = ['_'.join(c) if not c[0].startswith('Unnamed') else c[1] for c in df.columns]
    df = df[df['Rk'] != 'Rk']
    for _, r in df.iterrows():
        name = re.sub(r'[*+]+$', '', str(r['Player'])).strip(); name = ALIAS.get(name, name)
        pos = 'RB' if r['FantPos'] == 'FB' else r['FantPos']
        row = [str(r['Tm']) if c == 'tm' else num(r[SRC[c]]) for c in COLS]
        out.setdefault(name + '|' + pos, {})[yr] = row
with open('pfr_stats.js', 'w') as fh:
    fh.write('// Written by tools/build_pfr_stats.py from Pro Football Reference fantasy tables (full NFL seasons, regular season, PPR).\n')
    fh.write('const PFR_COLS = ' + json.dumps(COLS) + ';\nconst PFR_STATS = ' + json.dumps(out, separators=(',', ':')) + ';\n')
print(len(out), 'players')
