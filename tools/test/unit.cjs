// Unit tests for Cadence's pure helpers and migrations. Synthetic data only.
// Run: bash tools/test/build_test.sh && node tools/test/unit.cjs
const store = {};
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const L = require("./out/lib.cjs");
let pass = 0, fail = 0;
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) pass++; else { fail++; console.log("FAIL", name, "\n   got ", g, "\n   want", w); }
};

// Exercise kinds and targets
eq("kind reps", L.exKind("12").kind, "reps");
eq("kind time", L.exKind("30 sec").kind, "time");
eq("kind time side", L.exKind("20 sec / side").each, "side");
eq("kind timeReps", L.exKind("40 sec + reps").kind, "timeReps");
eq("kind repsHold", L.exKind("4 / side, 3s hold").kind, "repsHold");
eq("round trip", L.targetString(L.kindFields("4 / side, 3s hold")), "4 / side, 3s hold");
eq("minutes", L.targetString(L.kindFields("120 sec")), "2 min");
eq("\"sec\" in the name moves to the target", L.fixTarget("Plank sec", "30", "strength"), { name: "Plank", reps: "30 sec", moved: true });
eq("carry becomes timed", L.fixTarget("Single Farmer Carry", "walk", "strength").reps, "30 sec / side");
eq("bird dog holds", L.exKind(L.fixTarget("Bird Dog", "8", "strength").reps).kind, "repsHold");

// Knee & Back Reset (v4.24.0): in the Mobility folder, holds timed per side
const kr = L.WORKOUTS.kneereset, krEx = kr.sections.flatMap(x => x.exercises);
eq("kneereset folder", kr.group, "mobility");
eq("kneereset size", [kr.sections.length, krEx.length], [2, 9]);
eq("kneereset kinds", krEx.map(e => L.exKind(e.reps).kind),
  ["reps", "reps", "time", "time", "reps", "reps", "reps", "time", "reps"]);
eq("kneereset per-side holds", krEx.filter(e => L.exKind(e.reps).each === "side").map(e => e.name),
  ["Hip Flexor Stretch", "Side Plank"]);

// Names
eq("DB = Dumbbell", L.normExercise("Dumbbell Row"), L.normExercise("DB Row"));
eq("plural", L.normExercise("Push-ups"), L.normExercise("Push-Up"));
eq("best name", L.bestExerciseName(["Dumbbell Rows", "DB Row", "DB Row"]), "DB Row");

// Text plan parsing (Add from screenshot)
const secs = L.buildWkSections("Warm Up:\nCat Cow\nMain:\nLat Pulldown 3x10 68kg");
eq("sections", secs.map(s => s.title), ["Warm Up", "Main"]);
eq("parsed lift", [secs[1].exercises[0].sets, secs[1].exercises[0].reps, +secs[1].exercises[0].weight], [3, "10", 68]);

// Distance unit
L.setDistUnit("mi"); eq("miles in", +L.distIn("1"), 1.61); L.setDistUnit("km");
eq("km in", +L.distIn("5"), 5);

// Goals streak: the three weeks before this one each hit a 2-run goal, the one before that
// had a single run, and this (open) week has one so far — relative to today, so it never dates
const goals = { ...L.getGoals({}), strength: 0, runs: 2, walks: 0, mobility: 0, other: 0 };
const S = []; let id = 1;
const mon0 = new Date(L.weekStartISO(L.todayISO()) + "T12:00:00");
const dayISO = n => { const x = new Date(mon0); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
[-28, -21, -19, -14, -12, -7, -5, 0].forEach(n =>
  S.push({ id: id++, date: dayISO(n), type: "run", label: "5.00km run", distance: 5, duration: "25:00" }));
const st = L.goalStreak(S, goals);
eq("streak", st.cur, 3);

// Migrations: each runs on synthetic data without throwing and is idempotent
const seedStore = () => {
  for (const k in store) delete store[k];
  store.logit_v1_sessions = JSON.stringify([
    { id: 1, date: "2026-12-01", type: "workout", workoutId: "custom_t", label: "Test", weights: { "0-0": 20 }, reps: { "0-0": "10" } },
  ]);
  store.logit_v1_custom_wk = JSON.stringify({ custom_t: { id: "custom_t", label: "Test", group: "upper", sections: [
    { title: "Main", type: "strength", exercises: [{ name: "Dumbbell Rows / arm", sets: 3, reps: "10", weight: 20 },
      { name: "DB Row", sets: 3, reps: "10", weight: 20 },
      { name: "Side Plank sec", sets: 3, reps: "20", weight: null }] }] } });
  store.logit_v1_health_sync = JSON.stringify({ at: "x" });
};
seedStore();
const keys = Object.keys(L.MIGRATIONS).map(Number).sort((a, b) => a - b);
eq("schema matches last migration", keys[keys.length - 1], L.SCHEMA_VERSION);
let ok = true;
for (const k of keys) { try { L.MIGRATIONS[k](localStorage); } catch (e) { ok = false; console.log("migration", k, "threw", e.message); } }
eq("migrations run", ok, true);
const once = JSON.stringify(store);
for (const k of keys) L.MIGRATIONS[k](localStorage);
eq("migrations idempotent", JSON.stringify(store), once);
eq("health sync record removed", store.logit_v1_health_sync, undefined);
const ex = JSON.parse(store.logit_v1_custom_wk).custom_t.sections[0].exercises;
eq("names tidied", ex[0].name, "DB Row");
eq("sec suffix moved", [ex[2].name, ex[2].reps], ["Side Plank", "20 sec"]);

// Mobility & Core folder workouts count as mobility, not strength (Knee & Back Reset)
{
  const wks = { ...L.WORKOUTS, custom_m: { id: "custom_m", label: "My Stretch", group: "mobility", sections: [] } };
  L.setMobilityWorkouts(wks);
  const knee = { type: "workout", workoutId: "kneereset", label: "Knee & Back Reset", date: "2026-12-31" };
  const upper = { type: "workout", workoutId: "upper", label: "Upper Body", date: "2026-12-31" };
  const mine = { type: "workout", workoutId: "custom_m", label: "My Stretch", date: "2026-12-31" };
  eq("knee reset is mobility", [L.actCfg(knee) === L.ACT.core, L.actCfg(upper) === L.ACT.strength, L.actCfg(mine) === L.ACT.core], [true, true, true]);
  const c = L.goalCounts([knee, upper, mine]);
  eq("rings: 1 strength, 2 mobility", [c.strength, c.mobility], [1, 2]);
}

// Weekly targets: a change this week keeps earlier weeks' targets; migration 11 restores them
{
  const usual = { strength: 3, runs: 2, walks: 3, mobility: 0, other: 0 }, ski = { strength: 0, runs: 0, walks: 0, mobility: 0, other: 5 };
  for (const k in store) delete store[k];
  const wk = L.weekStartISO(L.todayISO());
  store.logit_v1_goal_hist = JSON.stringify({ [wk]: usual });
  L.recordGoals(ski);
  const h = L.readGoalHist();
  eq("target change keeps a baseline", [h["0000-00-00"], h[wk]], [usual, ski]);
  eq("earlier weeks use the baseline", L.goalsForWeek(h, "2026-01-05", ski), usual);
  L.recordGoals(usual);
  eq("second change leaves the baseline", L.readGoalHist()["0000-00-00"], usual);
  // A history whose only record is the overwritten week of 21 Dec 2026
  store.logit_v1_goal_hist = JSON.stringify({ "2026-12-21": ski });
  L.MIGRATIONS[11](localStorage);
  const m = JSON.parse(store.logit_v1_goal_hist);
  eq("migration 11 restores", [m["0000-00-00"], m["2026-12-21"]], [usual, ski]);
  store.logit_v1_goal_hist = JSON.stringify({ "2026-12-14": usual, "2026-12-21": ski });
  L.MIGRATIONS[11](localStorage);
  eq("migration 11 leaves other histories", JSON.parse(store.logit_v1_goal_hist)["0000-00-00"], undefined);
  // Streak: three hit weeks under the usual targets, then a skiing week judged on Other
  const S = []; let id = 1;
  const add = (d, type, label) => S.push({ id: id++, date: d, type, label, duration: "30:00" });
  ["2026-11-30", "2026-12-07", "2026-12-14"].forEach(mon => {
    const d0 = new Date(mon + "T12:00:00");
    const day = n => { const x = new Date(d0); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
    [0, 1, 2].forEach(n => add(day(n), "workout", "Upper Body"));
    [3, 4].forEach(n => add(day(n), "run", "5.00km run"));
    [4, 5, 6].forEach(n => add(day(n), "run", "3.00km walk"));
  });
  ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"].forEach(d => add(d, "other", "3.00km Skiing"));
  const hist = { "0000-00-00": usual, "2026-12-21": ski };
  const weeks = L.goalStreak(S, ski, hist).weeks.filter(w => w.k >= "2026-11-30" && w.k <= "2026-12-21");
  eq("weeks judged by their own targets", weeks.map(w => w.hit), [true, true, true, true]);
}

// Workout screenshots: OCR'd / pasted text -> session (made-up figures)
{
  const fit = "9:41 ..ll ? 80\nOutdoor Run\n5.21KmM\n14 March 2026, 07:02-07:31 Q\nWorkout Details >\n" +
    "Workout Time Distance\n0:28:42 5.21KM\nActive Kilocalories Total Kilocalories\nS412KCAL 470KCAL\n" +
    "Elevation Gain Avg. Heart Rate\n31M 151BPM\nAvg. Cadence Avg. Pace\n170SPM 5'30\"/KM\nSummary Fitness+ Workout Sharing";
  const p = L.parseWorkoutText(fit, "2026-12-23");
  eq("fitness: fields", [p.title, p.date, p.start, p.durSecs, p.km, p.kcal, p.kcalTotal, p.hr],
     ["Outdoor Run", "2026-03-14", "07:02", 1722, 5.21, 412, 470, 151]);
  const s1 = L.screenshotSession(p);
  eq("fitness: run session", [s1.type, s1.label, s1.duration, s1.distance, s1.calories, s1.avgHR, !!s1.pace],
     ["run", "5.21km run", "28:42", 5.21, 412, 151, true]);
  // Live Text copies labels and values one per line
  const live = "Downhill Skiing\n3.00KM\nToday, 10:45-11:45\nWorkout Time\nActive Calories\n1:00:00\n364CAL\n" +
    "Total Calories\nAvg Heart Rate\n400CAL\n96BPM";
  const q = L.parseWorkoutText(live, "2026-12-23");
  eq("pasted: fields", [q.title, q.date, q.durSecs, q.km, q.kcal, q.hr], ["Downhill Skiing", "2026-12-23", 3600, 3, 364, 96]);
  const s2 = L.screenshotSession(q);
  eq("pasted: sport session", [s2.type, s2.label], ["other", "3.00km Downhill Skiing"]);
  // Strava-style "Label value" lines; title from the hint's form
  const strava = "Morning Ride\nYesterday at 08:15\nDistance 32.4 km\nMoving Time 1:12:09\nElevation Gain 410 m\nCalories 845";
  const r = L.parseWorkoutText(strava, "2026-12-23");
  eq("strava: fields", [r.title, r.date, r.durSecs, r.km, r.kcal], ["Morning Ride", "2026-12-22", 4329, 32.4, 845]);
  eq("strava: cycle", L.screenshotSession(r).label, "32.40km cycle");
  // Pool swim in metres; a year-less date in the future means last year
  const sw = "Pool Swim\n15 Dec\nWorkout Time Distance\n35:10 1,500M";
  const w = L.parseWorkoutText(sw, "2026-01-05");
  eq("swim: metres and year", [w.date, w.km, L.screenshotSession(w).label], ["2025-12-15", 1.5, "1.50km swim"]);
  // What the reader returned for tools/test/ocr/fitness-dark.png in Chromium
  const ocr = "Outdoor Cycle\n18.40KM\n\n4 November 2026, 17:05-17:52\nWorkout Details >\n\nWorkout Time Active Calories\n" +
    "0:47:12 412CAL\nTotal Calories Avg Heart Rate\n468CAL 138BPM\nDistance\n\n18.40KM\n";
  const o = L.parseWorkoutText(ocr, "2026-12-23"), os = L.screenshotSession(o);
  eq("ocr page: session", [os.label, os.date, os.duration, os.calories, os.avgHR], ["18.40km cycle", "2026-11-04", "47:12", 412, 138]);
  // Fitness puts the place above the name: the name must win (made-up figures)
  const place = "18:13 9 al\n@ Kendal, England\nOutdoor Walk\n3.40KM\n2 January 2026, 09:10-09:52\nOApple Watch\n" +
    "Workout Details >\nWorkout Time Elapsed Time\n41:05 41:30\nDistance Active Calories\n3.40KM 210CAL\n" +
    "Total Calories Elevation Gain\n281CAL 14M\nAvg Pace Avg Heart Rate\n12'05\"/KM 98BPM";
  const pl = L.parseWorkoutText(place, "2026-12-28"), ps = L.screenshotSession(pl);
  eq("place line skipped", [pl.title, ps.type, ps.label, ps.duration, ps.calories, ps.avgHR], ["Outdoor Walk", "run", "3.40km walk", "41:05", 210, 98]);
  eq("place only: still used", L.parseWorkoutText("Kendal, England\n2 January 2026\nWorkout Time\n20:00", "2026-12-28").title, "Kendal England");
  // A second reading fills gaps and replaces a misread calorie figure
  eq("merge readings", L.mergeParsed({ title: "Farnham England", km: null, kcal: 2, hr: 154 }, { title: "Outdoor Run", km: 5.08, kcal: 392, hr: 150 }),
     { title: "Outdoor Run", km: 5.08, kcal: 392, hr: 154 });
  eq("strength label", L.screenshotSession({ title: "Traditional Strength Training", date: "2026-12-01", durSecs: 2400 }).label,
     "Traditional Strength workout");
}

// Health import: daily resting / active calories (synthetic export)
(async () => {
  const rec = (type, src, dev, d, s, e, v, unit = "kcal") =>
    `<Record type="HKQuantityTypeIdentifier${type}" sourceName="${src}" sourceVersion="11.0" device="&lt;&lt;HKDevice: 0x283a, name:${dev}, manufacturer:Apple Inc., model:${dev}, hardware:x, software:11.0&gt;" unit="${unit}" creationDate="${d} ${e} +0000" startDate="${d} ${s} +0000" endDate="${d} ${e} +0000" value="${v}"/>\n`;
  let xml = '<?xml version="1.0"?>\n<HealthData locale="en_GB">\n';
  // 2026-12-01: Watch resting all day (24 x 60 kcal), Watch active 08:00-09:00 300 kcal,
  // iPhone active 08:30-09:30 200 kcal (half overlaps the Watch -> 100 counts),
  // Strava active 08:00-09:00 250 kcal (fully covered -> 0)
  for (let h = 0; h < 24; h++) xml += rec("BasalEnergyBurned", "Chris’s Apple Watch", "Watch", "2026-12-01",
    String(h).padStart(2, "0") + ":00:00", (h === 23 ? "23:59:00" : String(h + 1).padStart(2, "0") + ":00:00"), 60);
  xml += rec("ActiveEnergyBurned", "Chris’s Apple Watch", "Watch", "2026-12-01", "08:00:00", "09:00:00", 300);
  xml += rec("ActiveEnergyBurned", "Chris’s iPhone", "iPhone", "2026-12-01", "08:30:00", "09:30:00", 200);
  xml += rec("ActiveEnergyBurned", "Strava", "iPhone", "2026-12-01", "08:00:00", "09:00:00", 250);
  // 2026-12-02: iPhone only, in kJ
  xml += rec("ActiveEnergyBurned", "Chris’s iPhone", "iPhone", "2026-12-02", "10:00:00", "11:00:00", 418.4, "kJ");
  xml += "</HealthData>\n";
  const bytes = new TextEncoder().encode(xml);
  for (const size of [1 << 20, 997, 333]) {            // one slice, and slices that cut records
    let at = 0;
    const src = { next: async () => at >= bytes.length ? null : bytes.slice(at, at += size), progress: () => 1 };
    const res = await L.parseHealthXMLStreamed(null, null, src);
    eq("energy basal, slice " + size, res.series.basal, [{ date: "2026-12-01", v: 1440 }]);
    eq("energy active, slice " + size, res.series.active, [{ date: "2026-12-01", v: 400 }, { date: "2026-12-02", v: 100 }]);
  }
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
