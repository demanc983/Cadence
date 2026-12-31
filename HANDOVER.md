# Cadence — handover for a new working session

Read this before changing anything. The owner (Christopher) edits and tests
**only on an iPhone**, with Cadence installed as a Home Screen web app.

## What lives where
- `fitness_app.tsx` — **source of truth.** One React component (`App`).
- `index.html` — the deployed app: a standalone file. Since v4.15.0 the app is
  **precompiled** to plain JS at build time (`<script id="cadence-app">`), so the
  phone no longer downloads Babel or compiles on launch. Also holds the boot
  screen, a global error handler and a `cadence-build` id (hash of the source).
- `tools/test/` — data-free unit and browser tests (see its README).
- `.github/workflows/test.yml` — runs those tests on every push, and checks
  index.html was rebuilt from the current TSX (compares `cadence-build` ids).
  **Pages source is "GitHub Actions" (since 22 Dec 2026), so this workflow is
  the only thing that publishes: if a test fails, the live app stays on the
  last good version.** Check the run
  (`gh api repos/demanc983/Cadence/actions/runs?per_page=3`) after pushing.
- `tools/build.py` — rebuilds index.html from the TSX:
  `python3 tools/build.py fitness_app.tsx index.html index.html`
  Compiles with esbuild (PATH, `$ESBUILD`, or global npm folders; target
  Safari 15). If no esbuild is available it stops; add `--babel` to build the
  old way (TSX in a `text/babel` block, compiled on the phone by the pinned
  `@babel/standalone@7.26.4`). Either mode reads either kind of index.html.
  Checks script tags, the error handler and that no `export default` leaked.
- `sw.js` (cache name `cadence-v4`; Babel dropped from its library list), `manifest.json`, icons — change only when
  caching or icons change.
- Live at https://demanc983.github.io/Cadence/ (capital C; path is case-sensitive).
  GitHub Pages deploys `main` on push.

## How to ship a change
1. Edit `fitness_app.tsx`; bump `APP_VERSION` (currently **v4.24.1**).
2. Type-check it (e.g. `tsc --noEmit --jsx react-jsx --allowJs` with React types;
   errors like TS2304 "cannot find name" or syntax errors TS1xxx must be zero).
3. Check no React hook (`useState`/`useEffect`/`useRef`/`usePersist`) runs after
   an early `return` in any component — that has caused white screens before.
4. Run the committed tests (synthetic data only; see `tools/test/README.md`):
   `bash tools/test/build_test.sh && node tools/test/unit.cjs && python3 tools/test/ui.py && python3 tools/test/ui.py --dark`.
   Add a case to `unit.cjs` for any new migration. Then render the screens you touched in light and dark mode to check they don't
   crash (e.g. server-render with React 19, or Playwright on index.html).
   Seed with real data from the owner's backup .json if he attaches one.
5. Rebuild index.html with `tools/build.py`, commit both files, push, and confirm
   the "Test and deploy" run's `test` and `deploy` jobs both reach `success`.
6. Give the owner the updated `index.html` and `fitness_app.tsx` (and `sw.js`
   only if it changed). To pick up a new version he closes the app fully and reopens it.

## Data model (localStorage, all keys `logit_v1_*`)
- `logit_v1_sessions` — every session. Runs, walks, rides and swims are all
  `type:"run"`, told apart by label (predicates `IS_RUN`, `IS_WALK`, `IS_CYCLE`,
  `IS_SWIM`; `actCfg(s)` gives the display type). `type:"other"` = hand-logged
  other sports. **`type:"stats"` rows are imported daily figures, not
  activities — exclude them from any session count.** Imported Health workouts
  carry `startTime`, `distance` (km), `duration` "mm:ss", `calories`.
  Strength sessions from Train carry `durationSecs`.
  **Every logged workout carries its own exercise list, `ex`:**
  `[{g,n,s,r,w}]` = key used by `weights`/`reps`, name, sets, reps, planned kg.
  Read it with `sessionExercises(s, wks)`; never look names up by position in the
  current workout, which is what mislabelled lifts before v4.12.0.
- `logit_v1_custom_wk` — workouts the owner built. Cardio ones have `cardio`
  and `steps[]` instead of `sections[]` — code reading `wk.sections` must
  guard for that (it caused white screens twice).
- `logit_v1_km_splits` — fastest 1K/5K/10K inside each GPS run, keyed by
  `startKey(startTime)` (epoch seconds): `{ "1k":{t,d,at}, "5k":…, "10k":… }`
  (`t` seconds, `d` net height change m, `at` start km). Old 1K-only entries
  are `{t,d,at}`; `splitEfforts()` reads both.
- `logit_v1_health_archive` — VO2 max / resting HR / weight readings kept and
  re-applied on launch.
- `logit_v1_profile.distUnit` — `"km"` (default) or `"mi"`. **Display only:**
  distances, labels, paces and speeds are always stored in km. Show them through
  `distOut` / `sessDist` / `sessLabel` / `sessPace` / `planDist`, and convert typed
  figures with `distIn`. Swims stay metric. Cardio steps typed in miles are stored
  in km with the typed figures kept in `step.mi`.
- `logit_v1_live` — a workout in progress (`readLive`/`clearLive`); left out of backups.
- `logit_v1_backup` — `{since, at, snooze}` for the monthly backup reminder.
- Write through `storeJSON()`: it records failed writes in `UNSAVED`, which drives
  the "couldn't be saved" notice and is folded into backups.
- Schema version 11 (migrations in the app; 11 = weekly-target baseline). 10 deletes `logit_v1_health_sync`
  (a "last sync" record nothing read). History-file import still uses
  `applyHealthSync` — keep it.
- Schema 9 note: 9 gave each exercise one spelling
  (records' choice) in saved workouts and history; bracketed notes left alone.
- Schema version 8 note: 8 classified saved exercises and
  cleared reps logged against old "… sec" exercises (they were auto-filled seconds).
- Schema version 7 note: 7 added `ex` to past sessions, using
  stored records and set counts to work out which version of a workout each one
  was logged against (`labelPastWorkouts`). `runMigrations()` is called just above
  `App`, so migrations can use any const in the file.

## Features worth knowing
- **Home:** bare logo + one-line right-aligned greeting; weekly goal rings (a
  target of 0 hides its ring; all 0 hides the card); calendar; compact
  4-tile "This month" strip (sessions, run km, strength min, active kcal)
  following the month shown on the calendar. Tab bar slimmed so Home fits
  one screen; 6-row months are squeezed to the height of five (`cellH`),
  empty future weeks first.
- **Stats:** range picker (4 weeks / 3 months / current year / All) scopes
  everything, including the running and cycling Personal records sheets
  (all-time best shown under a range best when quicker).
- **Health import (Settings):** accepts `export.zip` (preferred) or
  `export.xml`. The zip is read via its central directory with
  `File.slice` + `DecompressionStream("deflate-raw")`; export.xml (~3.4 GB
  unzipped) is streamed. Each run's GPS track (`workout-routes/*.gpx`) gives
  the fastest 1K/5K/10K: track scaled to the Watch distance (within 5%),
  recording gaps >10s treated as pauses (no time, no distance), stretches
  losing more than 5m height per km ignored. Validated against the owner's
  real export and Strava (Strava reads slower because it counts paused time).
- **Training stats:** strength Personal Records grouped into body-part folders
  with `classifyMuscle()` — the same rules as the Muscle focus chart.
  `normExercise()` / `stripExTag()` merge near-duplicates and strip superset
  tags ("2B.", "C2.", "A1 "). "DB" and "Dumbbell" are one key; a name with no
  equipment ("Tricep Extensions") is deliberately not assumed to be dumbbells
  (owner confirmed: keep separate).
  The exercise progress chart groups the same way.
- **Live workout:** saved as it goes and offered back via the notice above the tab
  bar. A set ticked at the weight showing is logged at that weight. "Try Xkg"
  appears when every prescribed set hit the top of the rep range last time;
  a suggested weight on an unticked set is not logged.
- **Exercise types** (v4.13.0): the target string says what an exercise asks for —
  `"12"` reps, `"30 sec[ / side]"` time, `"40 sec + reps"` time then a count,
  `"4 / side, 3s hold"` reps with a pause. Read it with `exKind()`, show it with
  `fmtTarget()`/`<TargetText>`, build it with `targetString()`. Both builders have
  a four-way `KindPicker`. `fixTarget()` decides unclear ones by name; it runs on
  the built-ins at load and migration 8 applied it to saved workouts.
- **Hold timer**: time exercises get a start button per set (3s get-ready, pips,
  auto-tick, keeps counting past the target until tapped; per-side runs side two
  after a 5s switch and logs the shorter side). Seconds go in `session.holds`
  (`"gi-si" -> s`); Stats shows Longest holds. iOS: sound only after a tap and
  muted by the silent switch; no vibration; wake lock where supported.
- **Weekly goals streak** (Stats → Overview, v4.14.0): weeks (Mon–Sun) with every
  non-zero ring closed, via `goalCounts()` — the same counter the Home rings use —
  and `goalStreak()`. Each week uses its own targets from `logit_v1_goal_hist`
  (`{monday: goals}`, recorded by `recordGoals()` whenever targets are seen or
  changed, from v4.15.0); weeks before the first entry use the earliest one.
- **Last week on Home** (v4.15.0): Mon–Wed, one line under the rings (hit, or
  what fell short), dismissed per week via `logit_v1_lastwk_seen`.
- **One workout builder** (v4.15.0): "Build from exercise library" opens
  `WorkoutEditorSheet` on a blank workout (`_new`), with folder picker and
  share-code paste. Supersets are sections. The old LiveBuilder code is gone.
- **Add from a screenshot (v4.21.0):** day sheet, and the top of the Run/Walk/
  Cycle and Other forms (`ScanButton` → `ScreenshotLogSheet`; the old
  `StravaScanner`, which only showed the picture, is gone). Tesseract.js 5.1.1
  runs on the phone: `ocrWorker()` fetches the library, worker and wasm core
  (SIMD-LSTM, or LSTM if no SIMD) into Cache API "cadence-ocr" and joins core +
  worker into one blob (cross-origin workers are refused; no reliance on the
  service worker). English model from @tesseract.js-data/eng@1.0.0
  4.0.0_best_int, cached by Tesseract in IndexedDB. ~5 MB first time, offline
  after. sw.js keeps "cadence-ocr" on activate and doesn't double-cache
  tesseract URLs. The screenshot is passed unaltered (greyscale/invert lost the
  red calorie figures on dark screens). `parseWorkoutText()` handles Fitness
  (labels on one line, values on the next), Live Text pastes (one per line) and
  Strava ("Label value"); `screenshotSession()` shapes it like a Health import
  (sports become type "other", e.g. "3.00km Downhill Skiing"), note
  "From a screenshot". Paste-text fallback when offline or unreadable.
  `tools/test/ocr/` is a live check page (made-up screenshots, generated by
  `make_page.py` from the app's loader): open
  https://demanc983.github.io/Cadence/tools/test/ocr/ after changing the loader.
- **Knee & Back Reset (v4.24.0):** built-in `kneereset` in Mobility & Core, a
  12-minute daily routine (loosen, then outer-hip strength) the owner asked for
  after ski-week knee soreness. Plain data in `WORKOUTS`; no migration.
- **Mobility workouts (v4.24.1):** any workout in the Mobility & Core folder
  (group "mobility", built-in or custom) counts as mobility — calendar icon,
  Mobility ring, stats — via `MOBILITY_WK` / `isMobilityWorkout()`, which the
  App refreshes from ALLWK each render (`setMobilityWorkouts`). Before, only
  workout id "core" did, so Knee & Back Reset showed as a second strength
  session.
- **Screenshot fixes (v4.23.1):** Fitness shows the place ("Farnham, England")
  above the workout name; the name is now the nearest plain line above the
  date, preferring one with a sport word (`OCR_SPORT`), lines with a comma
  last. Tesseract.js reads as one block (PSM 6, which reads the red calorie
  figures best); if any of time, calories, heart rate or distance is missing
  it reads again with automatic layout (PSM 3) and `mergeParsed()` fills the
  gaps (and replaces a calorie figure under 20).
- **Several screenshots at once (v4.23.0):** the picker takes multiple images,
  read one after another by the same reader; the sheet then lists them (tick
  to include, tap to edit, "Remove from list", "+ Add more screenshots",
  "Paste text" adds one). Each keeps its own date; one without a date takes
  the tapped day and says so. `sameWorkout()` (same day and kind; time within
  2% and distance within 1.5% where both have them) unticks a repeat in the
  batch ("Same workout as another screenshot") or one already in Cadence
  ("Already in Cadence"); ticking it back is allowed. Saved with ids
  Date.now()+i.
- **Weekly goals (v4.22.0):** Stats → Overview has "This week's goals" (a row
  per active target); the 5K/10K/VO2 targets are "Running goals" at the top of
  Stats → Running. `recordGoals` keeps a baseline: when this week's targets
  change and no earlier week is on record, the old targets are saved under
  "0000-00-00", which `goalsForWeek` uses for every earlier week. Migration 11
  restored that baseline (3 strength, 2 runs, 3 walks) for a history whose
  first record is the week of 21 Dec 2026 — before the fix, changing that
  week's targets had rewritten every earlier week and zeroed the streak.
- **Rings:** imported sports (type "workout" whose `actCfg` is Other, e.g.
  "Rowing workout") no longer count towards Strength as well as Other.
- Duplicate check: `sessionKindOf` treats type "other" as "workout", so a
  hand-logged or screenshot sport is replaced by the Health import of it.
- **Daily calories (Stats → Body):** the Health import reads
  `BasalEnergyBurned` / `ActiveEnergyBurned` (`HEALTH_ENERGY`, `addEnergyRecord`,
  `energySeries`) into daily totals, stored as `healthSeries.basal/active` and
  in the archive. Watch readings count in full; other sources (iPhone, Strava)
  only for minutes the Watch didn't cover that day. Summed values must be read
  once: `collectRecords(..., from)` skips records already read in the previous
  window, and the carried tail is 2,000 chars. The card uses the most recent 30
  days of data (plus old `type:"stats"` sessions from the retired sync, to
  1 Nov 2026) if the latest is under 90 days old, dropping part-days (<60% of
  the median resting value); otherwise the Mifflin–St Jeor formula. Activity
  days for the formula no longer count `stats` sessions.
- **Duplicates:** no Settings button since v4.19.0. `cleanSessions()` (exact
  copies + hand-logged sessions Health already holds) runs on every Health
  import over the whole list, and in the schema migrations.
- **Settings → Profile:** read-only summary card (name, email, age, sex,
  weight, height); the header's Edit / Done (`editProfile`) shows the fields.
  Units and Distance toggles stay visible below. Done blurs the focused field
  first so its value commits.
- **Add from screenshot** (`WorkoutBuilderSheet`): screenshot + typed lines
  (`buildWkSections`, then `fixTarget`), then "Review →" opens the same
  `WorkoutEditorSheet` with a `_new` workout to name, file and check. It no
  longer edits existing workouts (`workoutToText` is gone).
- **Stats Goals card:** 5K, 10K, VO2 max targets plus "Rings this week"
  (closed / active weekly goals from Settings). The old Sessions / week target
  was removed; `profile.targets.perWeek` may linger in old data, unused.
- **Personal records** show the date each was first set (`prDates`; holds carry
  a third tuple element).
- **Weekly volume** (Stats, Training) filters by body part (`classifyMuscle`;
  chips only for parts with volume in the 10 weeks shown). Tapping a Muscle
  focus row with weighted volume selects that part and scrolls to the chart
  (`#cad-volume`).
- **5K and 10K progress** (Stats, Running): best per month vs target, same rules
  as the records.
- **Train:** Cardio / Strength / Mobility / Other sections, none selected on
  arrival. Running sessions can be built and sent to Apple Watch as a
  `.workout` file (WorkoutKit protobuf; untested on a device).

## Open offers the owner hasn't decided on
- Move DB Pullover from Back to Chest.
- Accessibility pass (deferred by the owner; dark-mode button contrast belongs here).

## Rules
- **Never commit Health exports or anything derived from them**
  (export.zip, export.xml, cadence-health.xml, cadence-measurements.xml,
  backups). This repo is public.
- Before building something, flag any limitation that stops it working as
  asked and check with the owner first.
