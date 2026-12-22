# Cadence tests

Synthetic data only. Never add a real backup, Health export or anything from the live app to this folder.

```
bash tools/test/build_test.sh      # builds out/ (git-ignored): app.html, app.js, lib.cjs
node tools/test/unit.cjs           # helpers + every migration (runs, idempotent)
python3 tools/test/ui.py           # browser smoke test, light
python3 tools/test/ui.py --dark    # same, dark mode
```

Needs esbuild, react + react-dom 18+ on `NODE_PATH` (`npm i -g react react-dom`), and Python Playwright with Chromium.
`ui.py` blocks all network traffic and fixes the clock at 21 Dec 2026.

When adding a migration, add a case for it in `unit.cjs` (the schema check fails if `SCHEMA_VERSION` and the last migration disagree).
Run both before publishing; also check the real-data paths by hand with a backup kept outside the repo.
