# How index.html is made

`index.html` is one self-contained file, but it is built from the pieces in `src/`:

- `01-head`, `02-styles`, `03-body`: page head, CSS, markup
- `10-data`, `11-finders`: data tables, derived helpers, game/streak/trade finders
- `20`-`23`: navigation and Home, History/Records/Analytics, Awards/Draft/Trades, ESPN/Odds/Storylines
- `30`-`33`: games, Bylaws and Hall of Fame, the Ask bot and its data, Playoffs/Almanac/Map/Calendar
- `40`-`44`: Weekly Report, Odds/Dashboard, fun facts, Team Reports, interactions and boot
- `80-theme`, `90-tail`: theme CSS and closing scripts

Edit a piece in `src/`, then run `node tools/build.mjs`. If something edits `index.html` directly,
run `node tools/build.mjs --extract` to copy the change back into `src/`. `node tools/build.mjs --check`
(run by CI) fails if the two disagree. Pieces are joined in file-name order, so load order and
function hoisting are the same as before the split.
