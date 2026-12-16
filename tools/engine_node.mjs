// Runs the site's projection engine (src/45-projections.js) in Node against the repo's data files, so jobs
// that tune the model use exactly the code the browser runs. Used by tools/refit_model.mjs.
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

export function loadEngine(dir = '.') {
  const noop = () => {};
  const el = () => ({ addEventListener: noop, style: {}, classList: { add: noop, remove: noop }, appendChild: noop });
  const sb = { console, window: { addEventListener: noop, document: {} },
    document: { addEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el },
    localStorage: { getItem: () => null, setItem: noop }, navigator: {} };
  vm.createContext(sb);
  for (const f of ['data.js', 'history_lineups.js', 'player_ids.js', 'src/10-data.js', 'model_params.js', 'nfl_model.js', 'nfl_hist.js', 'espn_proj.js', 'src/45-projections.js']) {
    const path = `${dir}/${f}`; if (!existsSync(path)) continue;
    vm.runInContext(readFileSync(path, 'utf8') + '\n;', sb, { filename: f });
  }
  return { sb, run: code => vm.runInContext(code, sb) };
}
