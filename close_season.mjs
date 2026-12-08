name: Weekly data refresh

# Pulls the season from ESPN and rewrites data.js, then commits it (which republishes
# the site). Runs Tuesday and Wednesday mornings (Monday Night Football is final and
# ESPN's stat corrections have landed) and Thursday before the newsletter. Run it by
# hand any time from the Actions tab: Weekly data refresh > Run workflow.
#
# Manual options:
#   season    pull a past season instead (blank = season in progress)
#   ids_only  only attach ESPN player ids to box scores already in data.js. Use once per
#             past season (2022-2025) to backfill ids without touching scores or names.
on:
  schedule:
    - cron: '17 10 * * 2'   # Tue 10:17 UTC (about 6am ET)
    - cron: '17 10 * * 3'   # Wed, picks up late stat corrections
    - cron: '17 12 * * 4'   # Thu, before the Gazette
  workflow_dispatch:
    inputs:
      season:
        description: 'Season year (blank = season in progress)'
        required: false
      ids_only:
        description: 'Only attach player ids to existing box scores'
        type: boolean
        default: false

permissions:
  contents: write

concurrency:
  group: data-refresh
  cancel-in-progress: false

jobs:
  refresh:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'

      - name: Pull from ESPN
        env:
          ESPN_LEAGUE_ID: ${{ secrets.ESPN_LEAGUE_ID }}
          ESPN_S2: ${{ secrets.ESPN_S2 }}
          ESPN_SWID: ${{ secrets.ESPN_SWID }}
          SEASON: ${{ github.event.inputs.season }}
          OUT: scrape.json
        run: node tools/espn_fetch.mjs

      - name: Merge into data.js
        run: |
          if [ "${{ github.event.inputs.ids_only }}" = "true" ]; then
            python3 tools/merge_scrape.py scrape.json --ids-only
          else
            python3 tools/merge_scrape.py scrape.json
          fi
          rm -f data.js.bak scrape.json

      - name: Commit
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add data.js
          if git diff --cached --quiet; then echo "No new data."; exit 0; fi
          git commit -m "Weekly data refresh"
          git push
