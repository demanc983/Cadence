"""Browser smoke test for Cadence, on synthetic data only (no personal data).
Run: bash tools/test/build_test.sh && python3 tools/test/ui.py [--dark]
Needs Python Playwright with Chromium. Clock is fixed at 21 Dec 2026, noon."""
import json, re, sys, os, datetime as dt
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
TODAY = dt.date(2026, 12, 21)
fails = []
def check(name, ok, extra=""):
    print(("ok   " if ok else "FAIL ") + name + (" " + str(extra) if extra and not ok else ""))
    if not ok: fails.append(name)

def seed():
    """Two years of made-up runs, walks, rides and two dumbbell workouts."""
    S, i, d = [], 1, dt.date(2025, 1, 3)
    while d <= TODAY:
        k, iso = (d - dt.date(2025, 1, 1)).days, d.isoformat()
        def add(**x):
            nonlocal i; S.append(dict(id=i, date=iso, **x)); i += 1
        if k % 3 == 0: add(type="run", label="5.20km run", distance=5.2, duration="26:%02d" % (k % 60), pace="5:05/km", calories=400)
        if k % 7 == 1: add(type="run", label="10.10km run", distance=10.1, duration="55:30", pace="5:30/km", calories=800)
        if k % 5 == 2: add(type="run", label="3.10km walk", distance=3.1, duration="35:00", calories=120)
        if k % 6 == 4: add(type="run", label="20.50km cycle", distance=20.5, duration="50:00", calories=500)
        if k % 4 == 1:
            wid = "custom_a" if k % 8 == 1 else "custom_b"
            add(type="workout", workoutId=wid, label="Push", setsCompleted=6, totalSets=6, durationSecs=2400,
                weights={"0-0": 10 + k // 40, "0-1": 10 + k // 40, "1-0": 20 + k // 60, "1-1": 20 + k // 60})
        d += dt.timedelta(1)
    def wk(id, names):
        return {"id": id, "label": id, "group": "upper", "tag": "Custom", "sections": [{"title": "Main", "type": "strength",
                "exercises": [{"name": n, "sets": 2, "reps": "10", "weight": 10} for n in names]}]}
    return {"logit_v1_sessions": S, "logit_v1_onboarded": True, "logit_v1_a2hs": True, "logit_v1_schema": 6,
            "logit_v1_profile": {"firstName": "Test", "weightKg": 75, "heightCm": 180, "age": 40},
            "logit_v1_custom_wk": {"custom_a": wk("custom_a", ["DB Lateral Raise", "DB Row"]),
                                   "custom_b": wk("custom_b", ["Dumbbell Lateral Raises", "Dumbbell Rows / arm"])}}

with sync_playwright() as pw:
    b = pw.chromium.launch()
    c = b.new_context(viewport={"width": 393, "height": 793}, device_scale_factor=2,
                      color_scheme="dark" if "--dark" in sys.argv else "light", has_touch=True)
    p = c.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.route(re.compile(r"^https?://"), lambda r: r.abort())          # offline: no fonts, no CDN
    p.clock.set_fixed_time(dt.datetime(2026, 12, 21, 12))
    p.add_init_script("if(!localStorage.getItem('seeded')){const d=%s;for(const k in d)localStorage.setItem(k,JSON.stringify(d[k]));localStorage.setItem('seeded','1')}" % json.dumps(seed()))
    p.goto("file://" + HERE + "/out/app.html"); p.wait_for_selector("text=Home")
    p.evaluate("document.getElementById('boot')?.remove()")
    W = lambda t=350: p.wait_for_timeout(t)
    txt = lambda: p.inner_text("#root")
    ls = lambda k: json.loads(p.evaluate("k=>localStorage.getItem(k)", k) or "null")
    tab = lambda t: (p.locator("button", has_text=t).last.click(), W())

    check("migrations ran", ls("logit_v1_schema") == int(re.search(r"SCHEMA_VERSION = (\d+)", open(HERE + "/../../fitness_app.tsx").read())[1]))
    names = {e["name"] for w in ls("logit_v1_custom_wk").values() for s in w["sections"] for e in s["exercises"]}
    check("duplicate names tidied", "Dumbbell Rows / arm" not in names and "DB Row" in names, names)
    for t in ("Train", "Stats", "Settings", "Home"): tab(t)
    check("all tabs render", not errs, errs)

    # Add from screenshot → review in the editor → save
    tab("Train"); p.get_by_role("button", name="Strength", exact=True).first.click(); W()
    p.get_by_text("New Workout").click(); W(); p.get_by_text("Add from screenshot").click(); W(500)
    p.locator("textarea").fill("Main:\nLat Pulldown 3x10 60kg\nPlank 3x30 sec\nBird Dog 3x8")
    p.get_by_role("button", name="Review →").click(); W(600)
    check("opens the editor", "Build a Workout" in txt())
    p.get_by_placeholder("e.g. Push Day").fill("Smoke Test"); p.get_by_role("button", name="Save workout").click(); W(1500)
    saved = [w for w in ls("logit_v1_custom_wk").values() if w.get("label") == "Smoke Test"]
    got = saved and [(e["name"], e["sets"], e["reps"]) for e in saved[0]["sections"][0]["exercises"]]
    check("screenshot workout saved", got == [("Lat Pulldown", 3, "10"), ("Plank", 3, "30 sec"), ("Bird Dog", 3, "8, 3s hold")], got)

    # Add from a screenshot, by pasted text (the reader itself needs the network; ui.py runs offline).
    # Two workouts on different days, plus the first one again, which must be flagged and left out.
    tab("Home"); p.get_by_role("button", name="15", exact=True).first.click(); W()
    p.get_by_text("Add from a screenshot").first.click(); W()
    ski = "Downhill Skiing\n3.00KM\n15 December 2026, 10:45-11:45\nWorkout Time Active Calories\n1:00:00 364CAL\nTotal Calories Avg Heart Rate\n400CAL 96BPM"
    run = "Outdoor Run\n5.10KM\n16 December 2026, 07:00-07:28\nWorkout Time Distance\n0:27:40 5.10KM\nActive Calories Total Calories\n401CAL 450CAL"
    for t in (ski, run, ski):
        p.get_by_text(re.compile("^(Paste the text instead|Paste text)$")).first.click(); W()
        p.locator("textarea").fill(t); p.get_by_role("button", name="Use this text").click(); W()
    check("repeat flagged", "Same workout as another screenshot" in txt())
    check("save count", p.get_by_role("button", name="Save 2 workouts").count() == 1)
    p.get_by_role("button", name="Save 2 workouts").click(); W(800)
    got = sorted([(s["date"], s["label"], s["calories"]) for s in ls("logit_v1_sessions") or [] if s.get("note") == "From a screenshot"])
    check("screenshot sessions saved", got == [("2026-12-15", "3.00km Downhill Skiing", 364), ("2026-12-16", "5.10km run", 401)], got)
    p.mouse.click(196, 40); W(500)          # tap the dimmed backdrop to close the day sheet
    # Adding the same screenshot again is flagged as already logged
    p.get_by_role("button", name="15", exact=True).first.click(); W()
    p.get_by_text("Add from a screenshot").first.click(); W()
    p.get_by_text("Paste the text instead").click(); W()
    p.locator("textarea").fill(ski); p.get_by_role("button", name="Use this text").click(); W()
    check("already logged flagged", "Already in Cadence" in txt() and p.get_by_role("button", name="Nothing to save").count() == 1)
    p.mouse.click(196, 40); W(500); p.mouse.click(196, 40); W(500)

    # Stats
    tab("Stats"); t = txt()
    check("weekly goals card", "This week's goals" in t and "Running goals" not in t and "Sessions / wk" not in t)
    check("streak card", "Weekly goals streak" in t and "Invalid Date" not in t)
    p.get_by_role("button", name="Running", exact=True).click(); W()
    check("running goals moved", "Running goals" in txt() and "This week's goals" not in txt())
    p.get_by_role("button", name="Training", exact=True).click(); W()
    for g in ("Shoulders", "Back"):
        q = p.locator("button", has_text=re.compile("^" + g + r"\s*\d+ exercise"))
        if q.count(): q.first.click()
    W(); t = txt()
    check("record dates", bool(re.search(r"\nset \d+ \w{3} \d{4}\n", t)))
    check("volume by body part", p.get_by_role("group", name="Body part").count() == 1)
    p.get_by_role("group", name="Body part").get_by_role("button", name="Back").click(); W()
    check("body part filter", "Only exercises counted as Back" in txt())
    p.get_by_role("button", name=re.compile(r"^Shoulders, \d+ sets\. Show weekly volume")).click(); W(600)
    check("muscle focus opens volume", "Only exercises counted as Shoulders" in txt()
          and p.evaluate("(()=>{const r=document.getElementById('cad-volume').getBoundingClientRect();return r.top<innerHeight&&r.bottom>0})()"))

    # Settings
    tab("Settings"); check("settings shows version", re.search(r"v\d+\.\d+\.\d+", txt()) is not None)
    check("profile is read-only until Edit", p.get_by_placeholder("you@example.com").count() == 0 and "Test" in txt())
    p.get_by_role("button", name="Edit profile").click(); W()
    p.get_by_placeholder("you@example.com").fill("test@example.com")
    p.get_by_role("button", name="Done editing profile").click(); W(600)
    check("profile edit saves", (ls("logit_v1_profile") or {}).get("email") == "test@example.com" and "test@example.com" in txt())
    check("no page errors", not errs, errs)
    b.close()
print(("%d failed" % len(fails)) if fails else "all passed")
sys.exit(1 if fails else 0)
