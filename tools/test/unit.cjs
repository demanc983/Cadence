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

// Goals streak: three full weeks then a missed one, judged against a 2-run goal
const goals = { ...L.getGoals({}), strength: 0, runs: 2, walks: 0, mobility: 0, other: 0 };
const S = []; let id = 1;
["2026-11-30", "2026-12-02", "2026-12-07", "2026-12-09", "2026-12-14", "2026-12-16", "2026-12-21"].forEach(d =>
  S.push({ id: id++, date: d, type: "run", label: "5.00km run", distance: 5, duration: "25:00" }));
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
