import { useState, useEffect, useRef } from "react";
/* ============================================================
   HEALTH DATA  — Apple Health export Mar 1 - Jun 6 2026
   142 sessions: runs, strength, walks
============================================================ */
const HEALTH_SESSIONS = []; // baked history removed — users import their own

/* ============================================================
   USER-LOGGED SESSIONS — baked in so they survive app updates
   (sessions logged via the app on 7-9 June 2026)
============================================================ */
const USER_LOGGED = []; // sample logged sessions removed

/* ============================================================
   DESIGN TOKENS
============================================================ */
const LIGHT = {
  canvas:"#F8F7F4", surface:"#FFFFFF", surfaceAlt:"#F2F0EC", mist:"#EAE9E4",
  sage:"#7A9E82", sageDark:"#4E7257", sageDeep:"#2E5235",
  sageLight:"#B4CEB8", sagePale:"#DDE9DF", sageFog:"#EFF5F0",
  ink:"#1A2420", inkMid:"#3D5245", inkSoft:"#7A9284", inkMuted:"#B0BEB3",
  line:"#E2E8E3", lineSoft:"#EDF1EE",
  terracotta:"#B86B4E", gold:"#A07830", sky:"#5B8FAF",
  white:"#FFFFFF", shadow:"rgba(30,50,35,0.07)", shadowMd:"rgba(30,50,35,0.12)",
  healthGreen:"#30B050", heartRed:"#E8454A",
};
const DARK = {
  canvas:"#12150F", surface:"#1C211A", surfaceAlt:"#252B23", mist:"#2E352B",
  sage:"#8FB897", sageDark:"#A6CBAC", sageDeep:"#C2DEC6",
  sageLight:"#3E5742", sagePale:"#2A3A2E", sageFog:"#222A23",
  ink:"#ECF1EC", inkMid:"#C4D0C6", inkSoft:"#93A595", inkMuted:"#6B7C6E",
  line:"#313A30", lineSoft:"#262E25",
  terracotta:"#D38A6E", gold:"#C6A258", sky:"#7FB0CE",
  white:"#FFFFFF", shadow:"rgba(0,0,0,0.30)", shadowMd:"rgba(0,0,0,0.45)",
  healthGreen:"#4BC56A", heartRed:"#F0686C",
};
// C is mutated in place on theme change; inline styles re-read it each render.
// Colour schemes (#scheme): each overlays the sage* accent family on top of the
// neutral LIGHT/DARK base, so the whole UI re-tints with no per-component changes.
const SCHEMES = {
  green: {
    light:{ sage:"#7A9E82",sageDark:"#4E7257",sageDeep:"#2E5235",sageLight:"#B4CEB8",sagePale:"#DDE9DF",sageFog:"#EFF5F0" },
    dark: { sage:"#8FB897",sageDark:"#A6CBAC",sageDeep:"#C2DEC6",sageLight:"#3E5742",sagePale:"#2A3A2E",sageFog:"#222A23" },
  },
  blue: {
    light:{ sage:"#6E96B8",sageDark:"#45698C",sageDeep:"#2C4866",sageLight:"#AEC8DD",sagePale:"#D8E4EF",sageFog:"#EDF3F8" },
    dark: { sage:"#86B0D2",sageDark:"#A2C6E0",sageDeep:"#C0DAEE",sageLight:"#3A4F63",sagePale:"#283440",sageFog:"#1F262E" },
  },
  red: {
    light:{ sage:"#C96B6B",sageDark:"#A24545",sageDeep:"#6E2C2C",sageLight:"#E6B0B0",sagePale:"#F3D8D8",sageFog:"#FBEFEF" },
    dark: { sage:"#D98E8E",sageDark:"#E8B0B0",sageDeep:"#F0D0D0",sageLight:"#5C3636",sagePale:"#402727",sageFog:"#2C1E1E" },
  },
};
const SCHEME_META = [
  { id:"green", label:"Sage", swatch:"#7A9E82" },
  { id:"blue",  label:"Ocean", swatch:"#6E96B8" },
  { id:"red",   label:"Rose",  swatch:"#C96B6B" },
];
const C = { ...LIGHT, ...SCHEMES.green.light };
function applyTheme(dark, scheme) {
  const key = (dark ? "d" : "l") + ":" + (scheme || "green");
  if (applyTheme._cur === key) return;   // no-op if unchanged — avoids mid-render churn
  applyTheme._cur = key;
  Object.assign(C, dark ? DARK : LIGHT);
  Object.assign(C, (SCHEMES[scheme] || SCHEMES.green)[dark ? "dark" : "light"]);
}

/* Type scale (#v4.8.0). Eleven px is the floor — Apple's minimum, and below it
   a label on a phone is decoration rather than information. Every size in the
   app snaps to one of these fourteen steps; before this there were 37, which is
   what happens when each card is styled on its own. Keep to the scale. */
const TYPE = [11, 12, 13, 15, 17, 20, 24, 28, 34, 40, 48, 56, 64, 110];
// Onboarding fields nobody needs to answer to start using the app (#v4.8.1)
const OPTIONAL_FIELDS = /weight|height/i;

/* What each derived figure means, and where it comes from (#v4.8.0).
   Two afternoons went on "why is my pace 7.2" and "why is VO2 max blank",
   and both answers already existed — in the code, where nobody can read
   them. Every figure that is calculated rather than logged gets an entry
   here, and `how` says plainly whether it was measured or worked out.
   measured  — a number your Watch recorded, imported as it stands
   derived   — arithmetic on sessions you logged; no guesswork
   estimated — a model with assumptions in it; treat it as a guide */
const EXPLAIN = {
  pace: { title: "Average pace", how: "derived",
    body: "Total time divided by total distance across every run of 3km or more in "
        + "the selected range — so a long run counts for more than a parkrun. Walks, "
        + "rides and swims are excluded. A run faster than 2:36/km is treated as bad "
        + "data and dropped." },
  bestPace: { title: "Fastest pace", how: "derived",
    body: "The quickest average pace over a whole run of 3km or more. Cadence stores "
        + "a session's total distance and time, never per-kilometre splits, so this is "
        + "not your quickest kilometre inside a longer run." },
  records: { title: "Personal records", how: "derived",
    body: "The quickest time at each distance in the range chosen at the top of Stats, "
        + "with your all-time best shown underneath when it's quicker. From every run logged or "
        + "imported. A run counts for a distance only if it covers the full distance: "
        + "a 5K record needs 4.8-6.2km, so a 4.5km run can never set one. The 1K is the "
        + "exception for 1K, 5K and 10K once export.zip is imported: they're your quickest "
        + "stretch of that distance inside any GPS run, ignoring stretches that drop more than "
        + "5m per km." },
  vo2: { title: "VO2 max", how: "measured",
    body: "Read from your Apple Health export, exactly as your Watch recorded it. "
        + "Cadence does not estimate it when a real reading exists. If this is empty, "
        + "no export has been imported yet." },
  vo2est: { title: "VO2 max (estimated)", how: "estimated",
    body: "Worked out from your resting heart rate and age, because no measured reading "
        + "has been imported. It is a rough model and routinely differs from your Watch "
        + "by several points. Import a Health export to replace it with the real figure." },
  restingHR: { title: "Resting heart rate", how: "measured",
    body: "Read from your Apple Health export as your Watch recorded it." },
  bmi: { title: "BMI", how: "estimated",
    body: "Weight divided by height squared. It takes no account of muscle, build or "
        + "body composition, so for anyone who trains it reads high. A crude screening "
        + "number, not a measure of fitness." },
  tdee: { title: "Daily calories", how: "estimated",
    body: "A resting-calorie estimate from your age, sex, height and weight, multiplied "
        + "by an activity factor from your last 28 days. Two estimates stacked on each "
        + "other: useful for spotting a trend, not for counting calories against." },
  tdeeMeasured: { title: "Daily calories", how: "measured",
    body: "Your Watch's own resting and active calories from Apple Health, averaged over "
        + "your most recent 30 days in the data (days the Watch was off for part of the day "
        + "are left out). Resting is what you burn doing nothing; daily is resting plus "
        + "active, which is roughly what you need to eat to stay the same weight. Apple "
        + "works these out from your heart rate and movement, so they are estimates too, "
        + "but they are yours rather than a formula's." },
  speed: { title: "Average speed", how: "derived",
    body: "Total distance over total moving time for rides in the range. An average "
        + "across whole rides — there is no top speed in the data, and no splits." },
  load: { title: "Weekly load", how: "derived",
    body: "Total minutes of logged activity per week. It counts time, not intensity, so "
        + "an easy hour and a hard hour weigh the same." },
};
const HOW_LABEL = { measured: "Measured", derived: "Calculated", estimated: "Estimated" };

const FONT = {
  display:"'DM Serif Display', Georgia, serif",
  ui:"'Outfit', system-ui, sans-serif",
};

// Light haptic tap — works on Android/supported browsers, graceful no-op on iOS Safari.
function haptic(ms) {
  try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {}
}


/* ============================================================
   WORKOUT DATA
============================================================ */
const WORKOUTS = {
  upper:{id:"upper",label:"Upper Body",emoji:"💪",tag:"Workout 1",group:"upper",hue:C.sage,
    sections:[
      {title:"Warm Up",rounds:"2 rounds",type:"warmup",collapsed:true,exercises:[
        {name:"Arm Circles",sets:2,reps:"20 sec",weight:null},
        {name:"Shoulder Rolls",sets:2,reps:"15 reps",weight:null},
        {name:"March in Place",sets:2,reps:"60 sec",weight:null},
        {name:"Push-ups",sets:2,reps:"10 reps",weight:null},
      ]},
      {title:"Strength",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"Seated DB Overhead Press",sets:3,reps:"12 reps",weight:10},
        {name:"Dumbbell Rows",sets:3,reps:"12 / arm",weight:15},
        {name:"DB Chest Press 30-45 deg",sets:3,reps:"12 reps",weight:15},
        {name:"DB Lateral Raises",sets:3,reps:"12 reps",weight:5},
        {name:"Biceps Curl to Press",sets:3,reps:"12 reps",weight:10},
      ]},
      {title:"Core Finisher",rounds:"3 rounds",type:"core",collapsed:false,exercises:[
        {name:"Farmer Carries",sets:3,reps:"30 sec",weight:15},
        {name:"Side Planks",sets:3,reps:"20-30 sec",weight:null},
      ]},
      {title:"Cool Down",rounds:null,type:"cooldown",collapsed:true,exercises:[
        {name:"Shoulder Stretch",sets:2,reps:"20-30 sec",weight:null},
        {name:"Standing Chest Stretch",sets:2,reps:"20-30 sec",weight:null},
      ]},
    ]},
  lower:{id:"lower",label:"Lower Body",emoji:"🦵",tag:"Workout 2",group:"lower",hue:C.sageDark,
    sections:[
      {title:"Warm Up",rounds:"2 rounds",type:"warmup",collapsed:true,exercises:[
        {name:"March in Place",sets:2,reps:"60 sec",weight:null},
        {name:"Hip Circles",sets:2,reps:"10 each",weight:null},
        {name:"Bodyweight Squats",sets:2,reps:"10-12",weight:null},
        {name:"Reverse Lunges",sets:2,reps:"8 / leg",weight:null},
      ]},
      {title:"Strength",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"Goblet Squats",sets:3,reps:"10 reps",weight:15},
        {name:"Romanian Deadlift",sets:3,reps:"10 reps",weight:15},
        {name:"Reverse Lunges",sets:3,reps:"8 / leg",weight:10},
        {name:"Step-ups",sets:3,reps:"10 / leg",weight:10},
        {name:"Calf Raises",sets:3,reps:"15-20",weight:10},
      ]},
      {title:"Carries Finisher",rounds:"3 rounds",type:"core",collapsed:false,exercises:[
        {name:"Farmer Carry",sets:3,reps:"30-40 sec",weight:12},
      ]},
      {title:"Cool Down",rounds:null,type:"cooldown",collapsed:true,exercises:[
        {name:"Quad Stretch",sets:2,reps:"20-30 sec / leg",weight:null},
        {name:"Hamstring Stretch",sets:2,reps:"20-30 sec / leg",weight:null},
      ]},
    ]},
  core:{id:"core",label:"Core & Mobility",emoji:"🧘",tag:"Workout 3",group:"mobility",hue:C.sageDeep,
    sections:[
      {title:"Warm Up",rounds:"2 rounds",type:"warmup",collapsed:true,exercises:[
        {name:"Cat-Cow",sets:2,reps:"8 reps",weight:null},
        {name:"90/90 Hip Rotations",sets:2,reps:"6 / side",weight:null},
      ]},
      {title:"Mobility",rounds:"3 rounds",type:"mobility",collapsed:false,exercises:[
        {name:"Hip Flexor Stretch",sets:3,reps:"20 sec / side",weight:null},
        {name:"Seated Hamstring Stretch",sets:3,reps:"20-30 sec",weight:null},
        {name:"Glute Bridge March",sets:3,reps:"10 reps",weight:null},
      ]},
      {title:"Core Circuit",rounds:"3 rounds",type:"core",collapsed:false,exercises:[
        {name:"Bird Dog",sets:3,reps:"4 / side",weight:null},
        {name:"Side Plank Turns",sets:3,reps:"4 / side",weight:null},
        {name:"Single Farmer Carry",sets:3,reps:"walk",weight:15},
        {name:"Dead Bugs",sets:3,reps:"10 / side",weight:null},
      ]},
      {title:"Finish",rounds:null,type:"finish",collapsed:false,exercises:[
        {name:"Shoulder Taps",sets:1,reps:"10 / side",weight:null},
        {name:"Passive Bar Hang",sets:3,reps:"25-30 sec",weight:null},
      ]},
    ]},
  superset:{id:"superset",label:"Full Body Supersets",emoji:"🔥",tag:"Workout 4",group:"full",hue:"#B86B4E",
    sections:[
      {title:"Warm Up",rounds:"3 mins",type:"warmup",collapsed:true,exercises:[
        {name:"Arm Circles (fwd & back)",  sets:1, reps:"60 sec", weight:null},
        {name:"High Plank to Downward Dog", sets:1, reps:"60 sec", weight:null},
        {name:"Walkouts (2s pause)",        sets:1, reps:"60 sec", weight:null},
      ]},
      {title:"Superset 1",rounds:"3 rounds · 60s rest after B",type:"strength",collapsed:false,exercises:[
        {name:"1A. Incline Bench Press",  sets:3, reps:"10-12", weight:15},
        {name:"1B. Reverse Lunges",       sets:3, reps:"10 / leg", weight:15},
      ]},
      {title:"Superset 2",rounds:"3 rounds · 60s rest after B",type:"strength",collapsed:false,exercises:[
        {name:"2A. Arnold Press",   sets:3, reps:"8-10",  weight:12},
        {name:"2B. Rear Delt Flyes",sets:3, reps:"12",    weight:8},
      ]},
      {title:"Superset 3",rounds:"3 rounds · 60s rest after B",type:"strength",collapsed:false,exercises:[
        {name:"3A. DB Chest Flyes",  sets:3, reps:"10-12",    weight:10},
        {name:"3B. Russian Twists",  sets:3, reps:"15 / side", weight:15},
      ]},
      {title:"Superset 4",rounds:"2 rounds · 60s rest after B",type:"strength",collapsed:false,exercises:[
        {name:"4A. DB Pullovers",  sets:2, reps:"10-12", weight:17.5},
        {name:"4B. Upright Rows",  sets:2, reps:"10-12", weight:15},
      ]},
      {title:"Superset 5",rounds:"2 rounds · 60s rest after B",type:"strength",collapsed:false,exercises:[
        {name:"5A. Close-Grip Press", sets:2, reps:"10-12", weight:15},
        {name:"5B. Front Raises",     sets:2, reps:"10",    weight:8},
      ]},
    ]},
  ptfull:{id:"ptfull",label:"Full Body Strength",emoji:"🏋️",tag:"Workout 5",group:"full",hue:"#A07830",
    sections:[
      {title:"Warm Up",rounds:"1 round",type:"warmup",collapsed:true,exercises:[
        {name:"Cat Cow",             sets:1, reps:"-",     weight:null},
        {name:"Bird Dog",            sets:1, reps:"-",     weight:null},
        {name:"Walkouts to Press Up",sets:1, reps:"-",     weight:null},
        {name:"Walking Lunges",      sets:1, reps:"-",     weight:null},
        {name:"Side Skips",          sets:1, reps:"-",     weight:null},
        {name:"One Legged Hops",     sets:1, reps:"-",     weight:null},
        {name:"Assault Bike",        sets:1, reps:"5 min", weight:null},
      ]},
      {title:"Superset 1",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"1A. Overcoming Isometric Leg Extension", sets:3, reps:"-", weight:null},
        {name:"1B. Depth Drops",                        sets:3, reps:"-", weight:null},
      ]},
      {title:"Superset 2",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"2A. Weighted Calf Raises", sets:3, reps:"-", weight:null},
        {name:"2B. Lat Pulldown",         sets:3, reps:"-", weight:68},
      ]},
      {title:"Superset 3",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"3A. Incline Chest Press", sets:3, reps:"-", weight:20},
        {name:"3B. Single Leg RDLs",     sets:3, reps:"-", weight:18},
      ]},
      {title:"Superset 4",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"4A. Lateral Raises",          sets:3, reps:"-", weight:8},
        {name:"4B. Single Leg Press Machine",sets:3, reps:"-", weight:35},
        {name:"4C. Tricep Extensions",       sets:3, reps:"-", weight:8},
      ]},
    ]},

  /* ── Starter templates (#5) — example routines for new users. Tagged
     "Starter" and flagged so they read as examples, not a personal plan.
     New ids, so they never collide with hide/restore state. Hideable like
     any default workout. ── */
  starter_bw:{id:"starter_bw",label:"Full Body · Bodyweight",emoji:"🤸",tag:"Starter",starter:true,group:"full",hue:C.sage,
    sections:[
      {title:"Warm Up",rounds:"1 round",type:"warmup",collapsed:true,exercises:[
        {name:"March in Place",sets:1,reps:"60 sec",weight:null},
        {name:"Arm Circles",sets:1,reps:"30 sec",weight:null},
        {name:"Bodyweight Squats",sets:1,reps:"10 reps",weight:null},
      ]},
      {title:"Circuit",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"Push-ups (or knee push-ups)",sets:3,reps:"8-12",weight:null},
        {name:"Bodyweight Squats",sets:3,reps:"12-15",weight:null},
        {name:"Glute Bridges",sets:3,reps:"12-15",weight:null},
        {name:"Reverse Lunges",sets:3,reps:"8 / leg",weight:null},
        {name:"Plank",sets:3,reps:"20-40 sec",weight:null},
      ]},
      {title:"Cool Down",rounds:null,type:"cooldown",collapsed:true,exercises:[
        {name:"Hamstring Stretch",sets:1,reps:"30 sec / leg",weight:null},
        {name:"Chest Stretch",sets:1,reps:"30 sec",weight:null},
      ]},
    ]},
  starter_db:{id:"starter_db",label:"Full Body · Dumbbells",emoji:"🏋️",tag:"Starter",starter:true,group:"full",hue:C.sageDark,
    sections:[
      {title:"Warm Up",rounds:"1 round",type:"warmup",collapsed:true,exercises:[
        {name:"Arm Circles",sets:1,reps:"30 sec",weight:null},
        {name:"Bodyweight Squats",sets:1,reps:"10 reps",weight:null},
        {name:"Shoulder Rolls",sets:1,reps:"15 reps",weight:null},
      ]},
      {title:"Strength",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"DB Goblet Squat",sets:3,reps:"10-12",weight:10},
        {name:"DB Row",sets:3,reps:"10 / arm",weight:10},
        {name:"DB Floor / Bench Press",sets:3,reps:"10-12",weight:10},
        {name:"DB Romanian Deadlift (RDL)",sets:3,reps:"10-12",weight:10},
        {name:"DB Shoulder Press",sets:3,reps:"10",weight:7.5},
      ]},
      {title:"Cool Down",rounds:null,type:"cooldown",collapsed:true,exercises:[
        {name:"Quad Stretch",sets:1,reps:"30 sec / leg",weight:null},
        {name:"Shoulder Stretch",sets:1,reps:"30 sec / side",weight:null},
      ]},
    ]},
  starter_express:{id:"starter_express",label:"15-Minute Express",emoji:"⚡",tag:"Starter",starter:true,group:"full",hue:"#A07830",
    sections:[
      {title:"Quick Circuit",rounds:"2-3 rounds · minimal rest",type:"strength",collapsed:false,exercises:[
        {name:"Bodyweight Squats",sets:3,reps:"15",weight:null},
        {name:"Push-ups",sets:3,reps:"10",weight:null},
        {name:"Reverse Lunges",sets:3,reps:"8 / leg",weight:null},
        {name:"Plank",sets:3,reps:"30 sec",weight:null},
        {name:"Mountain Climbers",sets:3,reps:"30 sec",weight:null},
      ]},
    ]},

  /* ── Pre-built HIIT & Mobility library workouts. Circuits use sets = rounds
     and rest = the off-interval, so the in-workout rest timer drives work/rest. ── */
  hiit20:{id:"hiit20",label:"HIIT · 20 Minute",emoji:"⏱️",tag:"HIIT",group:"hiit",hue:"#C2563C",
    sections:[
      {title:"Warm Up",rounds:"1 round",type:"warmup",collapsed:true,exercises:[
        {name:"Jumping Jacks",sets:1,reps:"45 sec",weight:null},
        {name:"Arm Circles",sets:1,reps:"30 sec",weight:null},
        {name:"Bodyweight Squats",sets:1,reps:"30 sec",weight:null},
        {name:"High Knees",sets:1,reps:"30 sec",weight:null},
        {name:"Hip Openers",sets:1,reps:"30 sec / side",weight:null},
      ]},
      {title:"Circuit · 40s on / 20s off",rounds:"3 rounds each",type:"strength",collapsed:false,exercises:[
        {name:"Burpees",sets:3,reps:"40 sec",weight:null,rest:20},
        {name:"Mountain Climbers",sets:3,reps:"40 sec",weight:null,rest:20},
        {name:"Squat Jumps",sets:3,reps:"40 sec",weight:null,rest:20},
        {name:"Plank Shoulder Taps",sets:3,reps:"40 sec",weight:null,rest:20},
      ]},
      {title:"Cool Down",rounds:"1 round",type:"cooldown",collapsed:true,exercises:[
        {name:"Standing Forward Fold",sets:1,reps:"45 sec",weight:null},
        {name:"Quad Stretch",sets:1,reps:"30 sec / side",weight:null},
        {name:"Chest Opener",sets:1,reps:"30 sec",weight:null},
        {name:"Child's Pose",sets:1,reps:"45 sec",weight:null},
      ]},
    ]},
  hiit30:{id:"hiit30",label:"HIIT · 30 Minute",emoji:"⏱️",tag:"HIIT",group:"hiit",hue:"#C2563C",
    sections:[
      {title:"Warm Up",rounds:"1 round",type:"warmup",collapsed:true,exercises:[
        {name:"Jumping Jacks",sets:1,reps:"45 sec",weight:null},
        {name:"Leg Swings",sets:1,reps:"30 sec / side",weight:null},
        {name:"Inchworms",sets:1,reps:"45 sec",weight:null},
        {name:"High Knees",sets:1,reps:"30 sec",weight:null},
        {name:"Bodyweight Squats",sets:1,reps:"30 sec",weight:null},
      ]},
      {title:"Circuit A · 40s on / 20s off",rounds:"3 rounds each",type:"strength",collapsed:false,exercises:[
        {name:"Burpees",sets:3,reps:"40 sec",weight:null,rest:20},
        {name:"Jump Squats",sets:3,reps:"40 sec",weight:null,rest:20},
        {name:"Push-ups",sets:3,reps:"40 sec",weight:null,rest:20},
        {name:"Mountain Climbers",sets:3,reps:"40 sec",weight:null,rest:20},
        {name:"Plank Jacks",sets:3,reps:"40 sec",weight:null,rest:20},
      ]},
      {title:"Finisher · 30s on / 15s off",rounds:"2 rounds each",type:"finish",collapsed:false,exercises:[
        {name:"High Knees",sets:2,reps:"30 sec",weight:null,rest:15},
        {name:"Skater Hops",sets:2,reps:"30 sec",weight:null,rest:15},
        {name:"Burpees",sets:2,reps:"30 sec",weight:null,rest:15},
      ]},
      {title:"Cool Down",rounds:"1 round",type:"cooldown",collapsed:true,exercises:[
        {name:"Standing Forward Fold",sets:1,reps:"45 sec",weight:null},
        {name:"Pigeon Pose",sets:1,reps:"45 sec / side",weight:null},
        {name:"Chest Opener",sets:1,reps:"30 sec",weight:null},
        {name:"Child's Pose",sets:1,reps:"60 sec",weight:null},
      ]},
    ]},
  mob20:{id:"mob20",label:"Mobility · 20 Minute",emoji:"🧘",tag:"Mobility",group:"mobility",hue:"#B86B4E",
    sections:[
      {title:"Wake Up",rounds:"1 round",type:"warmup",collapsed:true,exercises:[
        {name:"Cat–Cow",sets:1,reps:"60 sec",weight:null},
        {name:"Neck Rolls",sets:1,reps:"30 sec",weight:null},
        {name:"Shoulder Rolls",sets:1,reps:"30 sec",weight:null},
      ]},
      {title:"Mobility Flow",rounds:"hold each",type:"mobility",collapsed:false,exercises:[
        {name:"World's Greatest Stretch",sets:1,reps:"45 sec / side",weight:null},
        {name:"Hip Flexor Stretch",sets:1,reps:"45 sec / side",weight:null},
        {name:"Pigeon Pose",sets:1,reps:"45 sec / side",weight:null},
        {name:"Thoracic Rotations",sets:1,reps:"45 sec / side",weight:null},
        {name:"Hamstring Stretch",sets:1,reps:"45 sec / side",weight:null},
        {name:"Figure-4 Glute Stretch",sets:1,reps:"45 sec / side",weight:null},
        {name:"Deep Squat Hold",sets:1,reps:"60 sec",weight:null},
      ]},
      {title:"Unwind",rounds:"1 round",type:"cooldown",collapsed:true,exercises:[
        {name:"Seated Spinal Twist",sets:1,reps:"45 sec / side",weight:null},
        {name:"Supine Twist",sets:1,reps:"45 sec / side",weight:null},
        {name:"Child's Pose",sets:1,reps:"60 sec",weight:null},
        {name:"Box Breathing",sets:1,reps:"60 sec",weight:null},
      ]},
    ]},
  mob30:{id:"mob30",label:"Mobility · 30 Minute",emoji:"🧘",tag:"Mobility",group:"mobility",hue:"#B86B4E",
    sections:[
      {title:"Wake Up",rounds:"1 round",type:"warmup",collapsed:true,exercises:[
        {name:"Cat–Cow",sets:1,reps:"60 sec",weight:null},
        {name:"Neck Rolls",sets:1,reps:"30 sec",weight:null},
        {name:"Shoulder Rolls",sets:1,reps:"30 sec",weight:null},
        {name:"Standing Side Bend",sets:1,reps:"30 sec / side",weight:null},
      ]},
      {title:"Lower Body Flow",rounds:"hold each",type:"mobility",collapsed:false,exercises:[
        {name:"World's Greatest Stretch",sets:1,reps:"45 sec / side",weight:null},
        {name:"Hip Flexor Stretch",sets:1,reps:"45 sec / side",weight:null},
        {name:"Pigeon Pose",sets:1,reps:"60 sec / side",weight:null},
        {name:"Figure-4 Glute Stretch",sets:1,reps:"45 sec / side",weight:null},
        {name:"Hamstring Stretch",sets:1,reps:"45 sec / side",weight:null},
        {name:"Deep Squat Hold",sets:1,reps:"60 sec",weight:null},
        {name:"Frog Stretch",sets:1,reps:"60 sec",weight:null},
      ]},
      {title:"Upper Body & Spine",rounds:"hold each",type:"mobility",collapsed:false,exercises:[
        {name:"Thoracic Rotations",sets:1,reps:"45 sec / side",weight:null},
        {name:"Thread the Needle",sets:1,reps:"45 sec / side",weight:null},
        {name:"Doorway Chest Stretch",sets:1,reps:"45 sec",weight:null},
        {name:"Sphinx Pose",sets:1,reps:"45 sec",weight:null},
        {name:"Seated Spinal Twist",sets:1,reps:"45 sec / side",weight:null},
      ]},
      {title:"Unwind",rounds:"1 round",type:"cooldown",collapsed:true,exercises:[
        {name:"Supine Twist",sets:1,reps:"60 sec / side",weight:null},
        {name:"Happy Baby",sets:1,reps:"45 sec",weight:null},
        {name:"Child's Pose",sets:1,reps:"60 sec",weight:null},
        {name:"Box Breathing",sets:1,reps:"90 sec",weight:null},
      ]},
    ]},
  /* ── Daily knee and lower-back routine (#v4.24.0): loosen the hips and back,
     then strengthen the outer hip. For the outside-knee soreness that follows
     running on tired hips. ── */
  kneereset:{id:"kneereset",label:"Knee & Back Reset",emoji:"🧘",tag:"Mobility",group:"mobility",hue:"#B86B4E",
    sections:[
      {title:"Loosen",rounds:"1 round",type:"mobility",collapsed:false,exercises:[
        {name:"Cat-Cow",sets:1,reps:"10 reps",weight:null},
        {name:"Lying Knee Rolls",sets:1,reps:"10 / side",weight:null},
        {name:"Knees-to-Chest Hold",sets:2,reps:"30 sec",weight:null},
        {name:"Hip Flexor Stretch",sets:2,reps:"30 sec / side",weight:null},
      ]},
      {title:"Hip Strength",rounds:"2 rounds",type:"core",collapsed:false,exercises:[
        {name:"Glute Bridges",sets:2,reps:"12 reps",weight:null},
        {name:"Clamshell",sets:2,reps:"12 / side",weight:null},
        {name:"Side-Lying Leg Raise",sets:2,reps:"12 / side",weight:null},
        {name:"Side Plank",sets:2,reps:"30 sec / side",weight:null},
        {name:"Slow Step-Downs",sets:2,reps:"8 / side",weight:null},
      ]},
    ]},

  /* ── Superset strength workouts (~35 min). Within each pair the first move
     has a short rest (move straight to the second), the second a longer rest
     (recover before the next round) — the rest timer follows ex.rest. ── */
  upperss:{id:"upperss",label:"Upper Body Supersets · 35 Minute",emoji:"💪",tag:"Upper · Supersets",group:"upper",hue:C.sage,
    sections:[
      {title:"Warm Up",rounds:"1 round",type:"warmup",collapsed:true,exercises:[
        {name:"Arm Circles",sets:1,reps:"30 sec",weight:null},
        {name:"Band Pull-Aparts",sets:1,reps:"15 reps",weight:null},
        {name:"Push-ups",sets:1,reps:"10 reps",weight:null},
      ]},
      {title:"Superset 1 · Chest & Back",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"1A. DB Bench Press",sets:3,reps:"10-12",weight:15,rest:15},
        {name:"1B. DB Bent-Over Row",sets:3,reps:"10-12",weight:15,rest:90},
      ]},
      {title:"Superset 2 · Shoulders & Lats",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"2A. DB Shoulder Press",sets:3,reps:"10",weight:10,rest:15},
        {name:"2B. DB Pullover",sets:3,reps:"12",weight:12.5,rest:90},
      ]},
      {title:"Superset 3 · Arms",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"3A. DB Bicep Curl",sets:3,reps:"12",weight:8,rest:15},
        {name:"3B. Overhead Tricep Extension",sets:3,reps:"12",weight:8,rest:90},
      ]},
      {title:"Cool Down",rounds:"1 round",type:"cooldown",collapsed:true,exercises:[
        {name:"Doorway Chest Stretch",sets:1,reps:"30 sec / side",weight:null},
        {name:"Cross-Body Shoulder Stretch",sets:1,reps:"30 sec / side",weight:null},
        {name:"Overhead Tricep Stretch",sets:1,reps:"30 sec / side",weight:null},
      ]},
    ]},
  lowerss:{id:"lowerss",label:"Lower Body Supersets · 35 Minute",emoji:"🦵",tag:"Lower · Supersets",group:"lower",hue:C.sageDark,
    sections:[
      {title:"Warm Up",rounds:"1 round",type:"warmup",collapsed:true,exercises:[
        {name:"Leg Swings",sets:1,reps:"30 sec / side",weight:null},
        {name:"Bodyweight Squats",sets:1,reps:"15 reps",weight:null},
        {name:"Glute Bridges",sets:1,reps:"15 reps",weight:null},
      ]},
      {title:"Superset 1 · Quads & Hamstrings",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"1A. DB Goblet Squat",sets:3,reps:"10-12",weight:15,rest:15},
        {name:"1B. DB Romanian Deadlift",sets:3,reps:"10-12",weight:15,rest:90},
      ]},
      {title:"Superset 2 · Lunges & Glutes",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"2A. DB Reverse Lunge",sets:3,reps:"10 / leg",weight:10,rest:15},
        {name:"2B. DB Hip Thrust",sets:3,reps:"12",weight:20,rest:90},
      ]},
      {title:"Superset 3 · Calves & Core",rounds:"3 rounds",type:"strength",collapsed:false,exercises:[
        {name:"3A. Standing Calf Raise",sets:3,reps:"15",weight:10,rest:15},
        {name:"3B. Plank",sets:3,reps:"45 sec",weight:null,rest:75},
      ]},
      {title:"Cool Down",rounds:"1 round",type:"cooldown",collapsed:true,exercises:[
        {name:"Quad Stretch",sets:1,reps:"30 sec / side",weight:null},
        {name:"Hamstring Stretch",sets:1,reps:"30 sec / side",weight:null},
        {name:"Pigeon Pose",sets:1,reps:"30 sec / side",weight:null},
      ]},
    ]},
};

/* ============================================================
   EXERCISE LIBRARY — searchable, tagged by equipment + muscle
   equip: db | machine | bodyweight | yoga
   timed: true => default to a time/hold rather than reps
============================================================ */
const EXERCISE_LIBRARY = [
  // ---- DUMBBELL ----
  { name:"DB Bench Press", equip:"db", muscle:"Chest" },
  { name:"DB Incline Bench Press", equip:"db", muscle:"Chest" },
  { name:"DB Chest Fly", equip:"db", muscle:"Chest" },
  { name:"DB Pullover", equip:"db", muscle:"Chest" },
  { name:"DB Shoulder Press", equip:"db", muscle:"Shoulders" },
  { name:"Arnold Press", equip:"db", muscle:"Shoulders" },
  { name:"DB Lateral Raise", equip:"db", muscle:"Shoulders" },
  { name:"DB Front Raise", equip:"db", muscle:"Shoulders" },
  { name:"DB Rear Delt Fly", equip:"db", muscle:"Shoulders" },
  { name:"DB Upright Row", equip:"db", muscle:"Shoulders" },
  { name:"DB Row", equip:"db", muscle:"Back" },
  { name:"DB Single-Arm Row", equip:"db", muscle:"Back" },
  { name:"DB Romanian Deadlift (RDL)", equip:"db", muscle:"Hamstrings" },
  { name:"DB Single-Leg RDL", equip:"db", muscle:"Hamstrings" },
  { name:"DB Bicep Curl", equip:"db", muscle:"Biceps" },
  { name:"DB Hammer Curl", equip:"db", muscle:"Biceps" },
  { name:"DB Concentration Curl", equip:"db", muscle:"Biceps" },
  { name:"DB Tricep Extension", equip:"db", muscle:"Triceps" },
  { name:"DB Skull Crusher", equip:"db", muscle:"Triceps" },
  { name:"DB Tricep Kickback", equip:"db", muscle:"Triceps" },
  { name:"DB Goblet Squat", equip:"db", muscle:"Legs" },
  { name:"DB Lunge", equip:"db", muscle:"Legs" },
  { name:"DB Reverse Lunge", equip:"db", muscle:"Legs" },
  { name:"DB Bulgarian Split Squat", equip:"db", muscle:"Legs" },
  { name:"DB Step-Up", equip:"db", muscle:"Legs" },
  { name:"DB Calf Raise", equip:"db", muscle:"Calves" },
  { name:"DB Farmer Carry", equip:"db", muscle:"Core", timed:true },
  { name:"DB Russian Twist", equip:"db", muscle:"Core" },
  { name:"DB Thruster", equip:"db", muscle:"Full Body" },
  { name:"DB Renegade Row", equip:"db", muscle:"Full Body" },
  { name:"DB Shrug", equip:"db", muscle:"Traps" },
  { name:"DB Wrist Curl", equip:"db", muscle:"Forearms" },
  // ---- BARBELL ----
  { name:"Barbell Back Squat", equip:"barbell", muscle:"Legs" },
  { name:"Barbell Front Squat", equip:"barbell", muscle:"Legs" },
  { name:"Barbell Deadlift", equip:"barbell", muscle:"Back" },
  { name:"Barbell Romanian Deadlift (RDL)", equip:"barbell", muscle:"Hamstrings" },
  { name:"Barbell Sumo Deadlift", equip:"barbell", muscle:"Legs" },
  { name:"Barbell Bench Press", equip:"barbell", muscle:"Chest" },
  { name:"Barbell Incline Bench Press", equip:"barbell", muscle:"Chest" },
  { name:"Barbell Overhead Press", equip:"barbell", muscle:"Shoulders" },
  { name:"Barbell Push Press", equip:"barbell", muscle:"Shoulders" },
  { name:"Barbell Bent-Over Row", equip:"barbell", muscle:"Back" },
  { name:"Barbell Pendlay Row", equip:"barbell", muscle:"Back" },
  { name:"Barbell Hip Thrust", equip:"barbell", muscle:"Glutes" },
  { name:"Barbell Glute Bridge", equip:"barbell", muscle:"Glutes" },
  { name:"Barbell Lunge", equip:"barbell", muscle:"Legs" },
  { name:"Barbell Bulgarian Split Squat", equip:"barbell", muscle:"Legs" },
  { name:"Barbell Good Morning", equip:"barbell", muscle:"Hamstrings" },
  { name:"Barbell Bicep Curl", equip:"barbell", muscle:"Biceps" },
  { name:"Barbell Skull Crusher", equip:"barbell", muscle:"Triceps" },
  { name:"Barbell Shrug", equip:"barbell", muscle:"Traps" },
  { name:"Barbell Calf Raise", equip:"barbell", muscle:"Calves" },
  { name:"Barbell Clean", equip:"barbell", muscle:"Full Body" },
  { name:"Barbell Clean & Press", equip:"barbell", muscle:"Full Body" },
  { name:"Barbell Power Clean", equip:"barbell", muscle:"Full Body" },
  { name:"Barbell Snatch", equip:"barbell", muscle:"Full Body" },
  { name:"Barbell Thruster", equip:"barbell", muscle:"Full Body" },
  // ---- KETTLEBELL ----
  { name:"KB Swing", equip:"kettlebell", muscle:"Full Body" },
  { name:"KB Goblet Squat", equip:"kettlebell", muscle:"Legs" },
  { name:"KB Clean", equip:"kettlebell", muscle:"Full Body" },
  { name:"KB Clean & Press", equip:"kettlebell", muscle:"Full Body" },
  { name:"KB Snatch", equip:"kettlebell", muscle:"Full Body" },
  { name:"KB Turkish Get-Up", equip:"kettlebell", muscle:"Full Body" },
  { name:"KB Romanian Deadlift (RDL)", equip:"kettlebell", muscle:"Hamstrings" },
  { name:"KB Single-Arm Row", equip:"kettlebell", muscle:"Back" },
  { name:"KB Overhead Press", equip:"kettlebell", muscle:"Shoulders" },
  { name:"KB Front Rack Lunge", equip:"kettlebell", muscle:"Legs" },
  { name:"KB Halo", equip:"kettlebell", muscle:"Shoulders" },
  { name:"KB Windmill", equip:"kettlebell", muscle:"Core" },
  { name:"KB Farmer Carry", equip:"kettlebell", muscle:"Core", timed:true },
  { name:"KB Figure-8", equip:"kettlebell", muscle:"Core" },
  { name:"KB Russian Twist", equip:"kettlebell", muscle:"Core" },
  // ---- RESISTANCE BAND ----
  { name:"Band Pull-Apart", equip:"band", muscle:"Back" },
  { name:"Band Face Pull", equip:"band", muscle:"Shoulders" },
  { name:"Band Lateral Raise", equip:"band", muscle:"Shoulders" },
  { name:"Band Overhead Press", equip:"band", muscle:"Shoulders" },
  { name:"Band Bicep Curl", equip:"band", muscle:"Biceps" },
  { name:"Band Tricep Pushdown", equip:"band", muscle:"Triceps" },
  { name:"Band Row", equip:"band", muscle:"Back" },
  { name:"Band Lat Pulldown", equip:"band", muscle:"Back" },
  { name:"Band Chest Press", equip:"band", muscle:"Chest" },
  { name:"Band Squat", equip:"band", muscle:"Legs" },
  { name:"Band Romanian Deadlift (RDL)", equip:"band", muscle:"Hamstrings" },
  { name:"Band Glute Kickback", equip:"band", muscle:"Glutes" },
  { name:"Band Lateral Walk", equip:"band", muscle:"Glutes" },
  { name:"Band Monster Walk", equip:"band", muscle:"Glutes" },
  { name:"Band Clamshell", equip:"band", muscle:"Glutes" },
  { name:"Band Good Morning", equip:"band", muscle:"Hamstrings" },
  { name:"Band Pallof Press", equip:"band", muscle:"Core" },
  { name:"Band Woodchopper", equip:"band", muscle:"Core" },
  // ---- CARDIO / CONDITIONING ----
  { name:"Rowing Machine", equip:"cardio", muscle:"Full Body", timed:true },
  { name:"Assault Bike", equip:"cardio", muscle:"Full Body", timed:true },
  { name:"Ski Erg", equip:"cardio", muscle:"Full Body", timed:true },
  { name:"Treadmill Run", equip:"cardio", muscle:"Cardio", timed:true },
  { name:"Stationary Bike", equip:"cardio", muscle:"Cardio", timed:true },
  { name:"Stair Climber", equip:"cardio", muscle:"Cardio", timed:true },
  { name:"Elliptical", equip:"cardio", muscle:"Cardio", timed:true },
  { name:"Jump Rope", equip:"cardio", muscle:"Cardio", timed:true },
  { name:"Box Jump", equip:"cardio", muscle:"Legs" },
  { name:"Burpee", equip:"cardio", muscle:"Full Body" },
  { name:"Mountain Climbers", equip:"cardio", muscle:"Core", timed:true },
  { name:"High Knees", equip:"cardio", muscle:"Cardio", timed:true },
  { name:"Battle Ropes", equip:"cardio", muscle:"Full Body", timed:true },
  { name:"Sled Push", equip:"cardio", muscle:"Full Body" },
  { name:"Sled Pull", equip:"cardio", muscle:"Full Body" },
  { name:"Shuttle Run", equip:"cardio", muscle:"Cardio", timed:true },
  { name:"Tuck Jump", equip:"cardio", muscle:"Legs" },
  { name:"Broad Jump", equip:"cardio", muscle:"Legs" },
  // ---- MACHINE / CABLE ----
  { name:"Lat Pulldown", equip:"machine", muscle:"Back" },
  { name:"Seated Cable Row", equip:"machine", muscle:"Back" },
  { name:"Chest Press Machine", equip:"machine", muscle:"Chest" },
  { name:"Incline Chest Press Machine", equip:"machine", muscle:"Chest" },
  { name:"Pec Deck Fly", equip:"machine", muscle:"Chest" },
  { name:"Cable Crossover", equip:"machine", muscle:"Chest" },
  { name:"Shoulder Press Machine", equip:"machine", muscle:"Shoulders" },
  { name:"Cable Lateral Raise", equip:"machine", muscle:"Shoulders" },
  { name:"Cable Face Pull", equip:"machine", muscle:"Shoulders" },
  { name:"Leg Press", equip:"machine", muscle:"Legs" },
  { name:"Single-Leg Press", equip:"machine", muscle:"Legs" },
  { name:"Leg Extension", equip:"machine", muscle:"Quads" },
  { name:"Leg Curl", equip:"machine", muscle:"Hamstrings" },
  { name:"Hip Abduction Machine", equip:"machine", muscle:"Glutes" },
  { name:"Hip Adduction Machine", equip:"machine", muscle:"Legs" },
  { name:"Hip Thrust Machine", equip:"machine", muscle:"Glutes" },
  { name:"Calf Raise Machine", equip:"machine", muscle:"Calves" },
  { name:"Seated Calf Raise", equip:"machine", muscle:"Calves" },
  { name:"Cable Bicep Curl", equip:"machine", muscle:"Biceps" },
  { name:"Cable Tricep Pushdown", equip:"machine", muscle:"Triceps" },
  { name:"Cable Overhead Tricep Extension", equip:"machine", muscle:"Triceps" },
  { name:"Assisted Pull-Up Machine", equip:"machine", muscle:"Back" },
  { name:"Assisted Dip Machine", equip:"machine", muscle:"Triceps" },
  { name:"Cable Woodchopper", equip:"machine", muscle:"Core" },
  { name:"Cable Crunch", equip:"machine", muscle:"Core" },
  { name:"Smith Machine Squat", equip:"machine", muscle:"Legs" },
  { name:"Rowing Machine", equip:"machine", muscle:"Cardio", timed:true },
  { name:"Assault Bike", equip:"machine", muscle:"Cardio", timed:true },
  // ---- BODYWEIGHT ----
  { name:"Push-Up", equip:"bodyweight", muscle:"Chest" },
  { name:"Incline Push-Up", equip:"bodyweight", muscle:"Chest" },
  { name:"Diamond Push-Up", equip:"bodyweight", muscle:"Triceps" },
  { name:"Pike Push-Up", equip:"bodyweight", muscle:"Shoulders" },
  { name:"Pull-Up", equip:"bodyweight", muscle:"Back" },
  { name:"Chin-Up", equip:"bodyweight", muscle:"Biceps" },
  { name:"Inverted Row", equip:"bodyweight", muscle:"Back" },
  { name:"Dip", equip:"bodyweight", muscle:"Triceps" },
  { name:"Bodyweight Squat", equip:"bodyweight", muscle:"Legs" },
  { name:"Jump Squat", equip:"bodyweight", muscle:"Legs" },
  { name:"Pistol Squat", equip:"bodyweight", muscle:"Legs" },
  { name:"Walking Lunge", equip:"bodyweight", muscle:"Legs" },
  { name:"Reverse Lunge", equip:"bodyweight", muscle:"Legs" },
  { name:"Bulgarian Split Squat", equip:"bodyweight", muscle:"Legs" },
  { name:"Glute Bridge", equip:"bodyweight", muscle:"Glutes" },
  { name:"Single-Leg Glute Bridge", equip:"bodyweight", muscle:"Glutes" },
  { name:"Calf Raise", equip:"bodyweight", muscle:"Calves" },
  { name:"Box Jump", equip:"bodyweight", muscle:"Legs" },
  { name:"Depth Drop", equip:"bodyweight", muscle:"Legs" },
  { name:"Burpee", equip:"bodyweight", muscle:"Full Body" },
  { name:"Mountain Climbers", equip:"bodyweight", muscle:"Core", timed:true },
  { name:"Shoulder Taps", equip:"bodyweight", muscle:"Core" },
  { name:"Sit-Up", equip:"bodyweight", muscle:"Core" },
  { name:"Plank Rotation", equip:"bodyweight", muscle:"Core", timed:true },
  { name:"Plank Up-Down", equip:"bodyweight", muscle:"Core", timed:true },
  { name:"Plank Jack", equip:"bodyweight", muscle:"Core", timed:true },
  { name:"Reverse Crunch", equip:"bodyweight", muscle:"Core" },
  { name:"V-Up", equip:"bodyweight", muscle:"Core" },
  { name:"Toe Touch", equip:"bodyweight", muscle:"Core" },
  { name:"Heel Tap", equip:"bodyweight", muscle:"Core" },
  { name:"Superman", equip:"bodyweight", muscle:"Core", timed:true },
  { name:"Bear Crawl", equip:"bodyweight", muscle:"Full Body", timed:true },
  { name:"Wall Sit", equip:"bodyweight", muscle:"Legs", timed:true },
  { name:"Step-Up", equip:"bodyweight", muscle:"Legs" },
  { name:"Lateral Lunge", equip:"bodyweight", muscle:"Legs" },
  { name:"Curtsy Lunge", equip:"bodyweight", muscle:"Legs" },
  { name:"Jumping Lunge", equip:"bodyweight", muscle:"Legs" },
  { name:"Squat Hold", equip:"bodyweight", muscle:"Legs", timed:true },
  { name:"Donkey Kick", equip:"bodyweight", muscle:"Glutes" },
  { name:"Fire Hydrant", equip:"bodyweight", muscle:"Glutes" },
  { name:"Clamshell", equip:"bodyweight", muscle:"Glutes" },
  { name:"Wide Push-Up", equip:"bodyweight", muscle:"Chest" },
  { name:"Decline Push-Up", equip:"bodyweight", muscle:"Chest" },
  { name:"Knee Push-Up", equip:"bodyweight", muscle:"Chest" },
  { name:"Bench Dip", equip:"bodyweight", muscle:"Triceps" },
  { name:"Handstand Hold", equip:"bodyweight", muscle:"Shoulders", timed:true },
  { name:"Hanging Knee Raise", equip:"bodyweight", muscle:"Core" },
  { name:"High Knees", equip:"bodyweight", muscle:"Cardio", timed:true },
  { name:"Jumping Jacks", equip:"bodyweight", muscle:"Cardio", timed:true },
  { name:"Side Skips", equip:"bodyweight", muscle:"Cardio", timed:true },
  { name:"One-Legged Hops", equip:"bodyweight", muscle:"Legs", timed:true },
  // ---- YOGA / CORE / MOBILITY ----
  { name:"Plank", equip:"bodyweight", muscle:"Core", timed:true },
  { name:"Side Plank", equip:"bodyweight", muscle:"Core", timed:true },
  { name:"Forearm Plank", equip:"bodyweight", muscle:"Core", timed:true },
  { name:"Hollow Body Hold", equip:"bodyweight", muscle:"Core", timed:true },
  { name:"Dead Bug", equip:"bodyweight", muscle:"Core" },
  { name:"Bird Dog", equip:"bodyweight", muscle:"Core" },
  { name:"Cat-Cow", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Crunch", equip:"bodyweight", muscle:"Core" },
  { name:"Bicycle Crunch", equip:"bodyweight", muscle:"Core" },
  { name:"Leg Raise", equip:"bodyweight", muscle:"Core" },
  { name:"Flutter Kicks", equip:"bodyweight", muscle:"Core", timed:true },
  { name:"Russian Twist", equip:"bodyweight", muscle:"Core" },
  { name:"Mountain Pose", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Downward Dog", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Upward Dog", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Child's Pose", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Cobra Pose", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Pigeon Pose", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Warrior I", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Warrior II", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Triangle Pose", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Tree Pose", equip:"yoga", muscle:"Balance", timed:true },
  { name:"Bridge Pose", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Seated Forward Fold", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Thread the Needle", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Hip Flexor Stretch", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Hamstring Stretch", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Shoulder Stretch", equip:"yoga", muscle:"Mobility", timed:true },
  { name:"Walkout to Push-Up", equip:"yoga", muscle:"Mobility" },
  // ---- WARM-UP ----
  { name:"Arm Circles", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Chest Spreads", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Shoulder Rolls", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Neck Rolls", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Bodyweight Squats", equip:"warmup", muscle:"Warm-Up" },
  { name:"Walkouts", equip:"warmup", muscle:"Warm-Up" },
  { name:"Jogging on the Spot", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Lunge with Twist", equip:"warmup", muscle:"Warm-Up" },
  { name:"Walking Lunges", equip:"warmup", muscle:"Warm-Up" },
  { name:"High Knees", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Butt Kicks", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Jumping Jacks", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Leg Swings", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Hip Circles", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Torso Twists", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Side Bends", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Inchworm", equip:"warmup", muscle:"Warm-Up" },
  { name:"World's Greatest Stretch", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Cat-Cow", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Ankle Bounces", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Wrist Circles", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Side Skips", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Skater Hops", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Knee Hugs", equip:"warmup", muscle:"Warm-Up" },
  { name:"Standing Quad Stretch", equip:"warmup", muscle:"Warm-Up", timed:true },
  { name:"Dynamic Hamstring Kicks", equip:"warmup", muscle:"Warm-Up", timed:true },
];
const EQUIP_META = {
  warmup:     { label:"Warm-Up",    short:"Warm-Up", emoji:"🔥" },
  barbell:    { label:"Barbell",    short:"Barbell", emoji:"🏋🏽" },
  db:         { label:"Dumbbell",   short:"DB",      emoji:"🏋️" },
  kettlebell: { label:"Kettlebell", short:"KB",      emoji:"🔔" },
  machine:    { label:"Machine",    short:"Machine", emoji:"⚙️" },
  bodyweight: { label:"Bodyweight", short:"Body",    emoji:"🤸" },
  band:       { label:"Band",       short:"Band",    emoji:"🎗️" },
  cardio:     { label:"Cardio",     short:"Cardio",  emoji:"💨" },
  yoga:       { label:"Yoga & Core",short:"Yoga",    emoji:"🧘" },
};

/* ============================================================
   WORKOUT FOLDERS — group workouts by body focus
============================================================ */
/* Train is three disciplines now (#v4.9.0). It had grown into a list of
   five gym folders with no shape to it; a session you are looking for is
   found faster by what kind of training it is than by scrolling. */
const SECTIONS = [
  { id:"cardio",   label:"Cardio",   kind:"run"      },
  { id:"strength", label:"Strength", kind:"strength" },
  { id:"mobility", label:"Mobility", kind:"mobility" },
  { id:"other",    label:"Other",    kind:"other"    },   // #v4.9.8
];
const FOLDERS = [
  // Cardio
  { id:"run",      label:"Running",          emoji:"🏃", hue:C.sky,      section:"cardio", cardio:"run"   },
  { id:"cycle",    label:"Cycling",          emoji:"🚲", hue:"#7C6BAF",  section:"cardio", cardio:"cycle" },
  { id:"swim",     label:"Swimming",         emoji:"🏊", hue:"#3E8E9C",  section:"cardio", cardio:"swim"  },
  // Strength — HIIT sits here as conditioning; say the word to move it to Cardio
  { id:"upper",    label:"Upper Body",       emoji:"💪", hue:C.sage,     section:"strength" },
  { id:"lower",    label:"Lower Body",       emoji:"🦵", hue:C.sageDark, section:"strength" },
  { id:"full",     label:"Full Body",        emoji:"🏋️", hue:"#A07830",  section:"strength" },
  { id:"hiit",     label:"HIIT",             emoji:"⏱️", hue:"#C2563C",  section:"strength" },
  // Mobility
  { id:"mobility", label:"Mobility & Core",  emoji:"🧘", hue:"#B86B4E",  section:"mobility" },
  // Anything else — rowing, skiing, a racket game. Planned as steps, same as
  // a run, because that is what those sessions are. (#v4.9.8)
  { id:"other",    label:"Other",            emoji:"✨", hue:"#C9A227",  section:"other", cardio:"other" },
];
const FOLDER_IDS = FOLDERS.map(f => f.id);
const CARDIO_IDS = FOLDERS.filter(f => f.cardio).map(f => f.id);
// Any workout without a recognised group falls into "full"
function workoutGroup(wk) {
  return (wk.group && FOLDER_IDS.includes(wk.group)) ? wk.group : "full";
}
// Maps a workout to the calendar activity-icon kind so icons are consistent app-wide
function workoutIconKind(wk) {
  if (wk.hiit || wk.group === "hiit") return "hiit";
  if (CARDIO_IDS.includes(wk.group)) return wk.group;   // run | cycle | swim

  if (workoutGroup(wk) === "mobility") return "mobility";
  if (workoutGroup(wk) === "lower") return "legs";
  if (workoutGroup(wk) === "upper") return "upper";
  if (workoutGroup(wk) === "full") return "full";
  return "strength";
}
// Maps a folder id to the calendar activity-icon kind
function folderIconKind(folderId) {
  if (CARDIO_IDS.includes(folderId)) return folderId;   // run | cycle | swim
  if (folderId === "hiit") return "hiit";
  if (folderId === "mobility") return "mobility";
  if (folderId === "lower") return "legs";
  if (folderId === "upper") return "upper";
  if (folderId === "full") return "full";
  return "strength";
}
// Returns folders in order, each with its workouts; skips empty folders
function groupWorkouts(wks) {
  const byGroup = {};
  Object.values(wks).forEach(wk => {
    const g = workoutGroup(wk);
    (byGroup[g] = byGroup[g] || []).push(wk);
  });
  return FOLDERS.map(f => ({ ...f, workouts: byGroup[f.id] || [] }))
    .filter(f => f.workouts.length > 0);
}


/* ============================================================
   ACTIVITY COLOUR CONFIG
============================================================ */
const ACT = {
  workout:  {col:"#7A9E82", label:"Workout"},
  strength: {col:"#2E5235", label:"Strength"},
  core:     {col:"#B86B4E", label:"Mobility"},
  run:      {col:"#5B8FAF", label:"Run"},
  walk:     {col:"#9CC4A4", label:"Walk"},
  cycle:    {col:"#7C6BAF", label:"Cycle"},
  swim:     {col:"#3E8E9C", label:"Swim"},     // #v4.8.0
  other:    {col:"#C9A227", label:"Other"},    // #v4.8.2 — ski, row, racket…
  hiit:     {col:"#C2563C", label:"HIIT"},
  stats:    {col:"#A07830", label:"Stats"},
};
/* Sports with no category of their own (#v4.8.2). Rowing, skiing, a racket
   game and the rest arrive from Health as the generic "workout" and used to
   show the dumbbell, so a day on the slopes looked like a day in the gym.
   An allowlist rather than a catch-all: workouts you build in Train are also
   type "workout" and must stay Strength. */
const OTHER_SPORT = new RegExp([
  "row(ing)?", "ski(ing|s)?", "snowboard", "skat(e|ing)", "surf", "paddle",
  "kayak", "canoe", "sail", "climb(ing)?", "boulder", "basketball", "football",
  "soccer", "rugby", "cricket", "hockey", "volleyball", "baseball", "netball",
  "tennis", "badminton", "squash", "pickleball", "padel", "table tennis",
  "golf", "box(ing)?", "martial", "karate", "judo", "fenc(e|ing)", "danc(e|ing)",
  "cardio dance", "mixed cardio", "elliptical", "stair", "ski machine",
  "horse", "equestrian", "archery", "bowling", "curling", "lacrosse",
  "handball", "water polo", "wrestl", "other workout",
].join("|"), "i");

/* Workouts in the Mobility & Core folder count as mobility, not strength
   (#v4.24.1). Before, only the one with id "core" did, so a new mobility
   routine such as Knee & Back Reset showed and counted as a strength session.
   The App refreshes this from every workout, custom ones included. */
let MOBILITY_WK = new Set(["core"]);
function setMobilityWorkouts(all) {
  const ids = Object.values(all || {}).filter(w => w && w.group === "mobility").map(w => w.id);
  MOBILITY_WK = new Set(["core", ...ids]);
}
const isMobilityWorkout = s => s.type === "workout" && MOBILITY_WK.has(s.workoutId);

function actCfg(s) {
  // Maps a session to its activity colour/label — identical to calendar dots
  const label = (s.label || "").toLowerCase();
  if (s.hiit || s.mode === "emom" || s.mode === "amrap" || s.mode === "tabata") return ACT.hiit;
  if (s.type === "other") return ACT.other;              // logged by hand (#v4.8.4)
  const isCore = isMobilityWorkout(s) ||
    (s.type === "strength" && /core|yoga|mobility|pilates|stretch|flexibility|cooldown/.test(label));
  if (isCore) return ACT.core;
  if (OTHER_SPORT.test(label)) return ACT.other;          // #v4.8.2
  if (s.type === "workout" || s.type === "strength") return ACT.strength;
  if (s.type === "run") {
    if (/cycle|cycling|bike|ride/.test(label)) return ACT.cycle;
    if (/swim/.test(label)) return ACT.swim;              // #v4.8.0
    return label.includes("walk") ? ACT.walk : ACT.run;
  }
  if (s.type === "stats") return ACT.stats;
  return ACT.workout;
}

/* ============================================================
   UTILITIES
============================================================ */
const pad2      = n  => String(n).padStart(2, "0");
// Local calendar date as YYYY-MM-DD (NOT UTC — toISOString shifts the day near midnight)
const localISO  = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const todayISO  = () => localISO(new Date());
const fmtDate   = iso => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", {day:"numeric", month:"short", year:"numeric"});
const fmtTime   = s  => Math.floor(s / 60) + ":" + pad2(s % 60);
const fmtMins   = m  => Math.round(m) + "m";

// Unit conversions for the profile (kg<->lb, cm<->ft/in)
const kgToLb = kg => kg * 2.2046226218;
const lbToKg = lb => lb / 2.2046226218;
const cmToIn = cm => cm / 2.54;
const inToCm = inch => inch * 2.54;
const cmToFtIn = cm => { const t = Math.round(cmToIn(cm)); return { ft: Math.floor(t / 12), in: t % 12 }; };

/* Distance unit (#v4.11.0). Everything is STORED in km, min/km and km/h — labels
   included — and only converted on the way to the screen or out of a text box,
   so switching back and forth never touches a session. Set from the profile at
   the top of App's render, the same way applyTheme works.
   Swims are the exception: they stay in metres and km either way. */
const KM_PER_MI = 1.609344;
let DIST_UNIT = "km";
function setDistUnit(u) { DIST_UNIT = u === "mi" ? "mi" : "km"; }
const isMi     = () => DIST_UNIT === "mi";
const paceUnit = () => "/" + DIST_UNIT;
const speedUnit = () => (isMi() ? "mph" : "km/h");
const distOut  = km => (isMi() ? km / KM_PER_MI : km);             // km, or km/h -> shown
const distNum  = km => (isMi() ? +(km / KM_PER_MI).toFixed(2) : km); // tidy figure for one session
const distIn   = v  => (isMi() ? +(v * KM_PER_MI).toFixed(2) : v);   // typed -> km
const isSwimName = t => /swim/i.test(t || "");
// "5.2km" / "3.23mi" for one session
const sessDist = (s, gap = "") => isSwimName(s.label) ? s.distance + gap + "km"
  : distNum(s.distance) + gap + DIST_UNIT;
// Stored labels lead with the distance in km ("5.2km run"); show it in the chosen unit
function sessLabel(s) {
  const l = s.label || "";
  if (!isMi() || isSwimName(l) || (s.type !== "run" && s.type !== "other")) return l;
  return l.replace(/^(\d+(?:\.\d+)?)\s*km\b/i, (_, n) => distNum(+(s.distance || n)) + "mi");
}
// Total for a planned session; swims in metres
const planDist = (km, disc) => disc === "swim" ? Math.round(km * 1000) + "m"
  : distOut(km).toFixed(2) + DIST_UNIT;
const clockOf = secs => { const t = Math.round(secs); return Math.floor(t / 60) + ":" + pad2(t % 60); };
// Pace string for a session, in the chosen unit, from its stored "m:ss/km"
function sessPace(s) {
  const stored = s.pace || (s.distance && s.duration ? calcPace(s.distance, s.duration) : null);
  if (!stored || !isMi()) return stored;
  const secs = durToSeconds(s.duration);
  const perKm = secs && s.distance ? secs / s.distance
    : durToSeconds(String(stored).replace(/\/km$/, ""));
  return perKm ? clockOf(perKm * KM_PER_MI) + "/mi" : null;
}
// Rewrites the km figures inside an explanatory sentence
function distText(t) {
  if (!isMi()) return t;
  const f = n => (+n / KM_PER_MI).toFixed(1);
  return t.replace(/(\d+):(\d\d)\/km/g, (_, m, x) => clockOf((+m * 60 + +x) * KM_PER_MI) + "/mi")
    .replace(/([\d.]+)-([\d.]+)km/g, (_, a, b) => f(a) + "-" + f(b) + "mi")
    .replace(/([\d.]+)km/g, (_, a) => f(a) + "mi");
}
// Map a BMI value to a category label + colour on a red→amber→green→amber→red scale.
// Healthy range sits in green; moving away in either direction shifts toward amber then red.
function bmiInfo(bmi) {
  // pos: 0..1 across the scale bar (covers ~15 to ~40 BMI)
  const pos = Math.max(0, Math.min(1, (bmi - 15) / (40 - 15)));
  if (bmi < 16)            return { label:"Underweight",       short:"Very low",      col:"#D14B3D", pos };
  if (bmi < 18.5)          return { label:"Below healthy",     short:"Below average", col:"#E0903A", pos };
  if (bmi < 25)            return { label:"Healthy weight",    short:"Healthy",       col:"#4E9E5B", pos };
  if (bmi < 30)            return { label:"Above healthy",     short:"Above average", col:"#E0903A", pos };
  if (bmi < 35)            return { label:"Obese",             short:"High",          col:"#D14B3D", pos };
  return                          { label:"Very high",         short:"Very high",     col:"#B3382B", pos };
}
const ftInToCm = (ft, inch) => inToCm((+ft || 0) * 12 + (+inch || 0));

// Resting calorie burn (BMR) via Mifflin-St Jeor, and daily needs (TDEE).
// Needs weight (kg), height (cm), age. Sex refines it; if unknown we use a
// neutral midpoint between the male/female constants.
function energyInfo({ weightKg, heightCm, age, sex, weeklyActiveDays }) {
  if (!weightKg || !heightCm || !age) return null;
  const sConst = sex === "male" ? 5 : sex === "female" ? -161 : -78; // neutral average
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + sConst;
  // Activity factor scaled by how many days/week the person trains (from logs).
  // 0 days→1.3 (lightly active), up to ~6+ days→1.6 (very active).
  const d = Math.max(0, Math.min(7, weeklyActiveDays || 0));
  const factor = 1.3 + (d / 7) * 0.35;
  return {
    bmr: Math.round(bmr),
    tdee: Math.round(bmr * factor),
    estimatedSex: !sex || sex === "na",
  };
}

// Parse a duration string ("44:11" or "1:02:30" or minutes number) to total seconds
function durToSeconds(d) {
  if (d == null) return null;
  if (typeof d === "number") return Math.round(d * 60); // assume minutes
  const s = String(d).trim();
  if (/^\d{1,3}:\d{2}:\d{2}$/.test(s)) {
    const [h, m, sec] = s.split(":").map(Number); return h*3600 + m*60 + sec;
  }
  if (/^\d{1,4}:\d{2}$/.test(s)) {
    const [m, sec] = s.split(":").map(Number); return m*60 + sec;
  }
  const n = parseFloat(s); return isNaN(n) ? null : Math.round(n * 60);
}
// Compute pace string (m:ss/km) from distance (km) and a duration value
function calcPace(distanceKm, duration) {
  const secs = durToSeconds(duration);
  if (!secs || !distanceKm || distanceKm <= 0) return null;
  return clockOf(secs / distanceKm) + "/km";
}
// Estimate calories from MET, body weight (kg) and duration.
// kcal = MET * 3.5 * kg / 200 * minutes  (standard ACSM approximation)
function estimateCalories({ kind, distanceKm, duration, weightKg }) {
  const secs = durToSeconds(duration);
  if (!secs || !weightKg) return null;
  const minutes = secs / 60;
  let met;
  if (kind === "run" && distanceKm) {
    // MET scales with speed (km/h). Tuned to land close to watch HR-based figures.
    const kmh = distanceKm / (secs / 3600);
    met = kmh <= 0 ? 8 : Math.max(5.5, Math.min(18, 0.85 * kmh + 2.0));
  } else if (kind === "walk" && distanceKm) {
    const kmh = distanceKm / (secs / 3600);
    met = kmh < 4 ? 2.8 : kmh < 5.5 ? 3.5 : kmh < 6.5 ? 5.0 : 6.3;
  } else if (kind === "cycle" && distanceKm) {
    // Cycling MET rises steeply with speed (ACSM bands: <16 easy … >32 racing).
    const kmh = distanceKm / (secs / 3600);
    met = kmh < 16 ? 4.0 : kmh < 19 ? 6.8 : kmh < 22.5 ? 8.0
        : kmh < 26 ? 10.0 : kmh < 32 ? 12.0 : 15.8;
  } else if (kind === "run")      met = 9.0;
  else if (kind === "walk")       met = 3.5;
  else if (kind === "strength")   met = 5.0;
  else if (kind === "core" || kind === "yoga") met = 3.0;
  else if (kind === "cycle")      met = 7.5;
  else if (kind === "swim")       met = 7.0;
  else                            met = 5.0;
  return Math.round(met * 3.5 * weightKg / 200 * minutes);
}

/* Every write goes through here (#v4.12.0). A failed one (storage full, or
   blocked) used to vanish into an empty catch; now the value is held in UNSAVED,
   so a backup still contains it, and the app is told so it can say so. */
const UNSAVED = {};
function storeJSON(key, val) {
  let ok = true;
  try { localStorage.setItem(key, JSON.stringify(val)); delete UNSAVED[key]; }
  catch (e) { ok = false; UNSAVED[key] = val; }
  try { window.dispatchEvent(new Event("cadence-save")); } catch (e) {}
  return ok;
}
function usePersist(key, init) {
  // Loads from artifact persistent storage (survives app updates),
  // falling back to localStorage; saves to both. Merges by id on load
  // so a session logged while loading can never be wiped.
  const [val, setVal] = useState(() => {
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : init; }
    catch { return init; }
  });
  const ready = useRef(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (window.storage && window.storage.get) {
          const res = await window.storage.get(key);
          if (!cancelled && res && res.value) {
            const stored = JSON.parse(res.value);
            setVal(cur => {
              if (Array.isArray(stored) && Array.isArray(cur)) {
                const ids = new Set(stored.map(x => x && x.id));
                return [...stored, ...cur.filter(x => x && !ids.has(x.id))];
              }
              return stored;
            });
          }
        }
      } catch (e) { /* key not present yet */ }
      ready.current = true;
    })();
    return () => { cancelled = true; };
  }, [key]);
  useEffect(() => {
    if (!ready.current) return;
    storeJSON(key, val);
    (async () => {
      try {
        if (window.storage && window.storage.set) {
          await window.storage.set(key, JSON.stringify(val));
        }
      } catch (e) {}
    })();
  }, [key, val]);
  return [val, setVal];
}

/* ============================================================
   SCHEMA VERSIONING  (#10)
   A data-shape stamp kept in localStorage. Keys stay logit_v1_*
   forever — this versions the *shape* of what's inside them, so a
   future update can migrate old data in place instead of silently
   breaking it. Today there are no migrations (current shape = 1);
   the guard simply stamps the version. When a stored shape changes,
   bump SCHEMA_VERSION and add an entry to MIGRATIONS.
============================================================ */
// App version, shown in Settings → About.
const APP_VERSION = "v4.24.1";

// Detects tablet vs phone and tracks orientation so the layout can adapt.
// iPadOS 13+ reports itself as "Macintosh" with touch support, so we sniff that
// too rather than trusting the UA string alone. Width is the final arbiter.
function useDevice() {
  const read = () => {
    const w = typeof window !== "undefined" ? window.innerWidth : 430;
    const h = typeof window !== "undefined" ? window.innerHeight : 900;
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const touch = typeof navigator !== "undefined" && navigator.maxTouchPoints > 1;
    const iPadUA = /iPad/.test(ua) || (/Macintosh/.test(ua) && touch);
    const shortest = Math.min(w, h);
    // Treat anything with a short edge of 700px+ as a tablet-class layout.
    const tablet = iPadUA || shortest >= 700;
    return { w, h, tablet, landscape: w > h, compactH: h < 500 };
  };
  const [d, setD] = useState(read);
  useEffect(() => {
    let raf = null;
    const on = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setD(read()));   // wait for iOS to settle after rotate
    };
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("orientationchange", on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return d;
}

const SCHEMA_VERSION = 11;
const SCHEMA_KEY = "logit_v1_schema";
// MIGRATIONS[n] upgrades localStorage from shape (n-1) -> n. Add as needed.
const MIGRATIONS = {
  /* 11 — put back the weekly targets of weeks before 21 Dec 2026 (#v4.22.0).
     Up to v4.21.0, changing the targets in the first recorded week rewrote
     that only record, so every earlier week was judged by the new targets
     (5 Other for a skiing week) and the streak dropped to zero. The targets in
     use before then were 3 strength, 2 runs, 3 walks (the 21 Dec backup).
     Only touches a history whose first record is that week. */
  11: (ls) => {
    let h; try { h = JSON.parse(ls.getItem("logit_v1_goal_hist") || "null"); } catch (e) { h = null; }
    if (!h) return;
    const ks = Object.keys(h).sort();
    if (!ks.length || ks[0] !== "2026-12-21") return;
    h["0000-00-00"] = { strength: 3, runs: 2, walks: 3, mobility: 0, other: 0 };
    ls.setItem("logit_v1_goal_hist", JSON.stringify(h));
  },
  /* 10 — drop the "last Health sync" record (#v4.16.0): written on every
     import since the shortcut sync was removed in v4.4.0, and never read. */
  10: (ls) => { ls.removeItem(HEALTH_SYNC_KEY); },
  /* 9 — one spelling per exercise (#v4.15.0). Names the app already treats as
     the same exercise ("Cat Cow"/"Cat-Cow", "DB Pullover"/"DB Pullovers",
     "Dumbbell Rows / arm"/"DB Row") take the spelling the records show, in
     saved workouts and history. Superset tags ("A1.") are kept; a name with a
     note in brackets ("Arm Circles (fwd & back)") is left as it is. */
  9: (ls) => {
    const cw = JSON.parse(ls.getItem("logit_v1_custom_wk") || "{}") || {};
    const list = JSON.parse(ls.getItem("logit_v1_sessions") || "[]");
    const TAG = /^\s*(?:[A-Z]?\d+[A-Z]?|[A-Z]\d*)[.)]\s+/;
    const split = n => { const m = String(n || "").match(TAG); return m ? [m[0], n.slice(m[0].length)] : ["", String(n || "")]; };
    const groups = {};
    const see = n => { const b = split(n)[1], k = normExercise(n);
      if (k && !/[()]/.test(b)) (groups[k] = groups[k] || new Set()).add(b); };
    Object.values(cw).forEach(w => ((w && w.sections) || []).forEach(sec => (sec.exercises || []).forEach(e => see(e.name))));
    (Array.isArray(list) ? list : []).forEach(s => ((s && s.ex) || []).forEach(e => see(e.n)));
    const canon = {};
    Object.keys(groups).forEach(k => { if (groups[k].size > 1) canon[k] = bestExerciseName([...groups[k]]); });
    if (!Object.keys(canon).length) return;
    const fix = n => { const [t, b] = split(n), c = canon[normExercise(n)];
      return c && !/[()]/.test(b) && c !== b ? t + c : n; };
    let a = 0;
    Object.values(cw).forEach(w => ((w && w.sections) || []).forEach(sec => (sec.exercises || []).forEach(e => {
      const f = fix(e.name); if (f !== e.name) { e.name = f; a++; } })));
    if (a) ls.setItem("logit_v1_custom_wk", JSON.stringify(cw));
    if (!Array.isArray(list)) return;
    let b = 0;
    const out = list.map(s => {
      if (!s || !Array.isArray(s.ex)) return s;
      let hit = false;
      const ex = s.ex.map(e => { const f = fix(e.n); if (f === e.n) return e; hit = true; return { ...e, n: f }; });
      if (!hit) return s;
      b++;
      return { ...s, ex };
    });
    if (b) ls.setItem("logit_v1_sessions", JSON.stringify(out));
  },
  /* 8 — say which exercises are timed (#v4.13.0). Saved workouts get the same
     fixes as the built-ins (fixTarget). In history, an exercise whose name
     carried "sec" had seconds typed or filled into its reps; those were never
     reps, and how long was held wasn't recorded, so they are cleared. */
  8: (ls) => {
    const cw = JSON.parse(ls.getItem("logit_v1_custom_wk") || "{}") || {};
    let n = 0;
    Object.values(cw).forEach(w => ((w && w.sections) || []).forEach(sec => (sec.exercises || []).forEach(e => {
      const f = fixTarget(e.name, e.reps, sec.type);
      if (f.name !== e.name || f.reps !== String(e.reps)) { e.name = f.name; e.reps = f.reps; n++; }
    })));
    if (n) ls.setItem("logit_v1_custom_wk", JSON.stringify(cw));
    const list = JSON.parse(ls.getItem("logit_v1_sessions") || "[]");
    if (!Array.isArray(list)) return;
    let m = 0;
    const out = list.map(s => {
      if (!s || !Array.isArray(s.ex)) return s;
      let reps = s.reps, touched = false;
      const ex = s.ex.map(e => {
        const f = fixTarget(e.n, e.r, "", { history: true });
        if (f.name === e.n && f.reps === String(e.r)) return e;
        touched = true;
        if (f.moved && reps) {
          reps = { ...reps };
          for (let i = 0; i < (e.s || 1); i++) delete reps[e.g + "-" + i];
          delete reps[e.g];
        }
        return { ...e, n: f.name, r: f.reps };
      });
      if (!touched) return s;
      m++;
      return { ...s, ex, reps };
    });
    if (m) ls.setItem("logit_v1_sessions", JSON.stringify(out));
  },
  /* 7 — write the exercise names into every logged workout (#v4.12.0).
     Weights are keyed by an exercise's position, and names used to be looked up
     in the workout as it is NOW, so inserting an exercise re-labelled every
     older lift below it. See labelPastWorkouts. */
  7: (ls) => {
    const list = JSON.parse(ls.getItem("logit_v1_sessions") || "[]");
    if (!Array.isArray(list) || !list.length) return;
    const custom = JSON.parse(ls.getItem("logit_v1_custom_wk") || "{}") || {};
    const out = labelPastWorkouts(list, custom);
    if (out !== list) ls.setItem("logit_v1_sessions", JSON.stringify(out));
  },
  /* 6 — cardio sessions saved by v4.9.0/v4.9.1 have a name but no label
     (#v4.9.5). The rest of the app reads label, so those rows rendered with
     no title at all. Copy name across; nothing else touches them. */
  6: (ls) => {
    const raw = ls.getItem("logit_v1_custom_wk");
    if (!raw) return;
    try {
      const wks = JSON.parse(raw);
      if (!wks || typeof wks !== "object") return;
      let fixed = 0;
      Object.keys(wks).forEach(k => {
        const w = wks[k];
        if (w && w.cardio && !w.label && w.name) { w.label = w.name; fixed++; }
      });
      if (fixed) ls.setItem("logit_v1_custom_wk", JSON.stringify(wks));
    } catch (e) {}
  },
  /* 5 — swims become a type of their own (#v4.8.0).
     Imported swims were stored as type "workout", so actCfg filed them under
     Strength: 49 pool sessions counted as gym sessions. They carry a distance,
     so they belong with the other distance activities on type "run", which is
     how the calendar colours them. IS_RUN excludes them, so nothing lands in
     a running figure. */
  5: (ls) => {
    const raw = ls.getItem("logit_v1_sessions");
    if (!raw) return;
    try {
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return;
      let moved = 0;
      const out = list.map(s => {
        if (!s || s.type === "run") return s;
        if (!/swim/i.test(s.label || "")) return s;
        moved++;
        return { ...s, type: "run" };
      });
      if (moved) ls.setItem("logit_v1_sessions", JSON.stringify(out));
    } catch (e) {}
  },
  /* 2 — collapse duplicated Health imports (#v451).
     v4.4.0 changed the imported-session id from "hs:<ISO instant>" to
     "hx:<local time +offset>". The two never matched, so anyone who had
     imported a history file and then an export.xml ended up with every
     session stored twice, roughly doubling distance totals. Rebuild the
     list through the canonical key, keeping the first copy of each. */
  2: (ls) => {
    const raw = ls.getItem("logit_v1_sessions");
    if (!raw) return;
    const list = JSON.parse(raw);
    if (!Array.isArray(list) || !list.length) return;
    const cleaned = dedupeSessions(list);
    if (cleaned.length < list.length) ls.setItem("logit_v1_sessions", JSON.stringify(cleaned));
  },
  /* 3 — the v2 pass matched on the instant a workout started, which the two
     importers disagree about when one side's timestamps carry no UTC offset.
     Re-run with the timestamp-free content key as well. */
  3: (ls) => {
    const raw = ls.getItem("logit_v1_sessions");
    if (!raw) return;
    const list = JSON.parse(raw);
    if (!Array.isArray(list) || !list.length) return;
    const cleaned = dedupeSessions(list);
    if (cleaned.length < list.length) ls.setItem("logit_v1_sessions", JSON.stringify(cleaned));
  },
  /* 4 — also drop the activities Apple Health already holds that were logged
     by hand or pulled in by an older import. Up to now that pass had to be run
     by hand from Settings; totals should simply be right on their own. */
  4: (ls) => {
    const raw = ls.getItem("logit_v1_sessions");
    if (!raw) return;
    const list = JSON.parse(raw);
    if (!Array.isArray(list) || !list.length) return;
    const cleaned = cleanSessions(list);
    if (cleaned.length < list.length) ls.setItem("logit_v1_sessions", JSON.stringify(cleaned));
  },
};
function runMigrations() {
  try {
    let from = parseInt(localStorage.getItem(SCHEMA_KEY) || "1", 10);
    if (isNaN(from)) from = 1;
    for (let v = from + 1; v <= SCHEMA_VERSION; v++) {
      const m = MIGRATIONS[v];
      if (typeof m === "function") { try { m(localStorage); } catch (e) {} }
    }
    localStorage.setItem(SCHEMA_KEY, String(SCHEMA_VERSION));
  } catch (e) { /* private mode / no storage — ignore */ }
}
// Called just above App: once at load, before any usePersist initializer reads
// storage, but after every const the migrations lean on exists.

/* ============================================================
   FULL BACKUP & RESTORE  (#3)
   Snapshots EVERY logit_v1_* key to a single JSON file the user
   can save off-device, and restores it. This is the safety net:
   clearing Safari "Website Data" wipes localStorage, so a file
   backup is the only thing that survives that.
============================================================ */
function collectBackup(extra) {
  const data = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf("logit_v1_") === 0) {
        if (k === LIVE_KEY) continue;                 // a half-done workout belongs to this phone
        const raw = localStorage.getItem(k);
        try { data[k] = JSON.parse(raw); } catch (e) { data[k] = raw; }
      }
    }
  } catch (e) {}
  Object.assign(data, UNSAVED, extra || {});          // include anything storage refused
  delete data[LIVE_KEY];
  return { app: "cadence", schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data };
}
function downloadBackup(extra) {
  haptic(10);
  const payload = JSON.stringify(collectBackup(extra), null, 1);
  const stamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "cadence-backup-" + stamp + ".json";
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Validate + write a parsed backup object back into storage. Returns key count.
// Caller is expected to reload the page afterwards so every hook re-reads.
async function applyRestore(obj) {
  if (!obj || obj.app !== "cadence" || !obj.data || typeof obj.data !== "object")
    throw new Error("This doesn't look like a Cadence backup file.");
  const keys = Object.keys(obj.data).filter(k => k.indexOf("logit_v1_") === 0);
  if (keys.length === 0) throw new Error("That backup contains no Cadence data.");
  for (const k of keys) {
    const v = JSON.stringify(obj.data[k]);
    try { localStorage.setItem(k, v); } catch (e) {}
    try { if (window.storage && window.storage.set) await window.storage.set(k, v); } catch (e) {}
  }
  return keys.length;
}

/* ── WORKOUT IN PROGRESS (#v4.12.0) ─────────────────────────────────────────
   iOS drops a backgrounded web app without warning, which used to take every
   ticked set with it. The live screen is written here as it changes, along with
   the workout as it stood, so it can be picked up where it was left. */
const LIVE_KEY = "logit_v1_live";
function readLive() {
  try {
    const d = JSON.parse(localStorage.getItem(LIVE_KEY) || "null");
    return d && d.wk && Array.isArray(d.wk.sections) && d.state ? d : null;
  } catch (e) { return null; }
}
function clearLive() {
  delete UNSAVED[LIVE_KEY];
  try { localStorage.removeItem(LIVE_KEY); } catch (e) {}
}

/* ── WHAT WAS ACTUALLY LIFTED (#v4.12.0) ────────────────────────────────────
   Each logged workout carries its own exercise list, `ex`:
     [{ g: position key used by weights/reps, n: name, s: sets, r: reps, w: planned kg }]
   so editing, reordering or deleting the workout later can't change its history. */
const planExercises = wk => {
  let g = 0;
  return ((wk && wk.sections) || []).flatMap(sec => (sec.exercises || []).map(e =>
    ({ g: g++, n: e.name, s: e.sets || 1, r: e.reps != null ? e.reps : "-", w: e.weight != null ? +e.weight : null })));
};
// A plan as one session performed it: extra sets, and exercises added on the day
function performedFrom(plan, s) {
  const extra = s.setsAdded || {};
  const live = (s.addedExercises || []).map(a =>
    ({ g: a.gi, n: a.name, s: a.sets || 1, r: a.reps != null ? a.reps : "-", w: a.weight != null ? +a.weight : null }));
  return [...plan, ...live].map(e => extra[e.g] ? { ...e, s: Math.max(1, e.s + extra[e.g]) } : e);
}
function sessionExercises(s, wks) {
  if (Array.isArray(s.ex)) return s.ex;
  const wk = wks && wks[s.workoutId];
  return wk && wk.sections ? performedFrom(planExercises(wk), s) : [];
}
function stampExercises(s, wks) {
  if (!s || s.type !== "workout" || s.ex) return s;
  const ex = sessionExercises(s, wks);
  return ex.length ? { ...s, ex } : s;
}
/* Could `plan` be what this session was logged against? null if not; otherwise
   how many sets are unaccounted for (0 = exact). Two things were stored at the
   time and can't have shifted: records, by name, and the total number of sets. */
function planFit(plan, s) {
  const top = {};
  for (const [k, v] of Object.entries(s.weights || {})) {
    if (v == null || v === "") continue;
    const g = +String(k).split("-")[0];
    if (g < 10000 && g >= plan.length) return null;
    top[g] = Math.max(top[g] != null ? top[g] : -Infinity, +v);
  }
  const done = performedFrom(plan, s);
  const names = {};
  done.forEach(e => { names[e.g] = normExercise(e.n); });
  for (const [n, kg] of Object.entries(s.pbs || {})) {
    if (!Object.keys(top).some(g => top[g] === +kg && names[g] === normExercise(n))) return null;
  }
  const slack = done.reduce((a, e) => a + e.s, 0) - (s.totalSets || 0);
  return slack < 0 ? null : slack;       // sets can be dropped on the day, never conjured
}
/* Name the exercises in sessions logged before v4.12.0. Normally that is the
   workout as it stands. Where the evidence rules that out, look for the version
   it came from: the current list without one or two later additions, or the
   built-in it replaced. An exercise that used to be added by hand on the day is
   the likeliest later addition. */
function labelPastWorkouts(list, custom) {
  const byWk = {};
  list.forEach(s => {
    if (s && s.type === "workout" && s.workoutId && !s.ex) (byWk[s.workoutId] = byWk[s.workoutId] || []).push(s);
  });
  const label = new Map();
  Object.keys(byWk).forEach(id => {
    const now = planExercises(custom[id] || WORKOUTS[id]);
    if (!now.length) return;
    const without = drop => now.filter((_, i) => !drop.includes(i)).map((e, i) => ({ ...e, g: i }));
    const odd = byWk[id].filter(s => planFit(now, s) == null);
    const plans = [now];
    if (odd.length) {
      let best = null;
      const consider = drop => {
        const p = without(drop), fits = odd.map(s => planFit(p, s));
        const score = [
          fits.filter(f => f != null).length,
          odd.reduce((a, s) => a + drop.filter(i => (s.addedExercises || [])
            .some(x => normExercise(x.name) === normExercise(now[i].n))).length, 0),
          -fits.reduce((a, f) => a + (f || 0), 0), -drop.length];
        const d = best ? score.map((v, i) => v - best.score[i]).find(v => v !== 0) || 0 : 1;
        if (score[0] > 0 && d > 0) best = { p, score };
      };
      now.forEach((_, i) => { consider([i]); for (let j = i + 1; j < now.length; j++) consider([i, j]); });
      if (best) plans.push(best.p);
      if (custom[id] && WORKOUTS[id]) plans.push(planExercises(WORKOUTS[id]));
    }
    byWk[id].forEach(s => {
      let pick = now, least = Infinity;
      plans.forEach(p => { const f = planFit(p, s); if (f != null && f < least) { least = f; pick = p; } });
      label.set(s, performedFrom(pick, s));
    });
  });
  return label.size ? list.map(s => label.has(s) ? { ...s, ex: label.get(s) } : s) : list;
}

function useStopwatch(running, from) {
  const [elapsed, setElapsed] = useState(from || 0);
  const ref = useRef(null);
  useEffect(() => {
    if (running) ref.current = setInterval(() => setElapsed(e => e + 1), 1000);
    else clearInterval(ref.current);
    return () => clearInterval(ref.current);
  }, [running]);
  return [elapsed, setElapsed];
}

/* ============================================================
   GLOBAL STYLES
============================================================ */
function GS() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Outfit:wght@300;400;500;600;700&display=swap');
      *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
      input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;}
      ::-webkit-scrollbar{display:none;}
      input,textarea,button,select{font-family:inherit;}
      @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
      @keyframes slideUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
      @keyframes popIn{0%{transform:scale(0.7);opacity:0}65%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}
      @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.4}}
      @keyframes hpulse{0%{box-shadow:0 0 0 0 rgba(48,176,80,0.4)}70%{box-shadow:0 0 0 10px rgba(48,176,80,0)}100%{box-shadow:0 0 0 0 rgba(48,176,80,0)}}
      .fu{animation:fadeUp 0.38s cubic-bezier(.2,.8,.4,1) both;}
      .pi{animation:popIn 0.35s cubic-bezier(.2,1.4,.4,1) both;}
      .hp{animation:hpulse 1.5s ease-in-out 3;}
      /* Accessibility (#8): honour the OS "Reduce Motion" setting — neutralise
         transitions/animations without disabling any functionality. */
      @media (prefers-reduced-motion: reduce){
        *,*::before,*::after{
          animation-duration:0.001ms !important;
          animation-iteration-count:1 !important;
          transition-duration:0.001ms !important;
          scroll-behavior:auto !important;
        }
      }
    `}</style>
  );
}

/* ============================================================
   ICON SYSTEM
============================================================ */
const IP = {
  home:     "M3 9.5L12 3l9 6.5V20a1 1 0 01-1 1h-5v-5H9v5H4a1 1 0 01-1-1V9.5z",
  calendar: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  chart:    "M3 18l4-8 4 5 4-9 4 12",
  check:    "M4 12l5 5L20 6",
  back:     "M19 12H5m6-6l-6 6 6 6",
  timer:    "M12 8v4l2.5 2.5M12 2a10 10 0 110 20A10 10 0 0112 2z",
  fire:     "M12 2c0 0-5 5-5 10a5 5 0 0010 0c0-3-2-5-2-5s-1 3-3 3-2-2-2-2 2-6 2-6z",
  x:        "M18 6L6 18M6 6l12 12",
  chevron:  "M6 9l6 6 6-6",
  star:     "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z",
  body:     "M12 2a3 3 0 100 6 3 3 0 000-6zM5 22v-2a7 7 0 0114 0v2",
  run:      "M13 4a1 1 0 100-2 1 1 0 000 2zm-4.5 6.5l1.5-4 2.5 2 2 3m0 0l2.5-2m-2.5 2l1 4.5M3 18l3.5-1",
  // Same bicycle as ActIcon, flattened to one path for section headings (#v4.6.5)
  cycle:    "M2 17a3.5 3.5 0 107 0 3.5 3.5 0 10-7 0M15 17a3.5 3.5 0 107 0 3.5 3.5 0 10-7 0M5.5 17l4-8h5M9.5 9l4.5 8M14.5 9l1.5-3h2",
  steps:    "M22 12h-4l-3 9L9 3l-3 9H2",
  dumbbell: "M6.5 6.5h.01M17.5 6.5h.01M4 9.5v5M20 9.5v5M7 6.5v11M17 6.5v11M7 12h10",
  heart:    "M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z",
  note:     "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z",
  trophy:   "M8 21h8m-4-4v4M5 3h14l-1 8a5 5 0 01-10 0L5 3zM3 3h3m15 0h-3",
  hr:       "M3 12h4l3-8 4 16 3-8h4",
  settings: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1.08-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1.08 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z",
  user:     "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z",
  mail:     "M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6",
  dots:     "M12 13a1 1 0 100-2 1 1 0 000 2zM12 6a1 1 0 100-2 1 1 0 000 2zM12 20a1 1 0 100-2 1 1 0 000 2z",
  share:    "M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8M16 6l-4-4-4 4M12 2v13",
  edit:     "M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z",
  trash:    "M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2",
  copy:     "M20 9h-9a2 2 0 00-2 2v9a2 2 0 002 2h9a2 2 0 002-2v-9a2 2 0 00-2-2zM5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1",
};
function Ic({ n, sz=20, col=C.ink, sw=1.8, fill=false }) {
  if (fill) {
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill={col}>
        <path d={IP[n] || ""} />
      </svg>
    );
  }
  return (
    <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
      stroke={col} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      <path d={IP[n] || ""} />
    </svg>
  );
}

/* ============================================================
   ACTIVITY ICONS — run / walk / strength / mobility for the calendar,
   legend and session cards. Each is a small SVG drawn in the activity's
   colour. Run is a stroke runner (treadmill icon with the machine removed);
   walk is enlarged footprints; strength & mobility are stroke icons.
============================================================ */
const RUN_PATHS = ["M10 3a1 1 0 1 0 2 0a1 1 0 0 0 -2 0","M3 14l4 1l.5 -.5","M12 18v-3l-3 -2.923l.75 -5.077","M6 10v-2l4 -1l2.5 2.5l2.5 .5"];
const WALK_FILL = "M9 12.2c-1.1 0-1.9 1-1.9 2.5s.6 3 1.9 3 1.7-1.3 1.7-2.8-.6-2.7-1.7-2.7zM8.4 9.6c.8 0 1.3.6 1.3 1.4s-.6 1.2-1.3 1.2-1.2-.5-1.2-1.3.5-1.3 1.2-1.3zM15.6 4.5c-1.1 0-1.9 1-1.9 2.5s.6 3 1.9 3 1.7-1.3 1.7-2.8-.6-2.7-1.7-2.7zM15 1.9c.8 0 1.3.6 1.3 1.4s-.6 1.2-1.3 1.2-1.2-.5-1.2-1.3.5-1.3 1.2-1.3z";
const WALK_TF = "translate(1.85 -2.63) translate(12 12) scale(1.2) rotate(220) translate(-12 -12)";
// activity codes: strength | mobility | run | walk
// Each activity has ONE canonical colour (matching the calendar legend),
// used everywhere unless a colour is explicitly passed.
const ACT_ICON_COL = {
  strength: "#2E5235", // ACT.strength
  upper:    "#2E5235", // Upper body — strength family
  legs:     "#2E5235", // Lower body — strength family
  full:     "#A07830", // Full body
  mobility: "#B86B4E", // ACT.core
  run:      "#5B8FAF", // ACT.run
  walk:     "#9CC4A4", // ACT.walk
  cycle:    "#7C6BAF", // ACT.cycle
  hiit:     "#C2563C", // HIIT — timer
  swim:     "#3E8E9C", // ACT.swim
  other:    "#C9A227", // ACT.other — anything without a category
};
function ActIcon({ kind, sz = 12, col }) {
  const c = col || ACT_ICON_COL[kind] || C.ink;
  if (kind === "run") {
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
        stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {RUN_PATHS.map((d, i) => <path key={i} d={d} />)}
      </svg>
    );
  }
  if (kind === "walk") {
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill={c}>
        <g transform={WALK_TF}><path d={WALK_FILL} /></g>
      </svg>
    );
  }
  if (kind === "cycle") {
    // bicycle: two wheels, crank, frame and handlebars
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
        stroke={c} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="5.5" cy="17" r="3.5" />
        <circle cx="18.5" cy="17" r="3.5" />
        <path d="M5.5 17l4-8h5" />
        <path d="M9.5 9l4.5 8" />
        <path d="M14.5 9l1.5-3h2" />
        <circle cx="12" cy="17" r="0.6" fill={c} stroke="none" />
      </svg>
    );
  }
  if (kind === "strength") {
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
        stroke={c} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round">
        <path d="M6.5 6.5h.01M17.5 6.5h.01M4 9.5v5M20 9.5v5M7 6.5v11M17 6.5v11M7 12h10" />
      </svg>
    );
  }
  if (kind === "hiit") {
    // stopwatch: top button + body circle + hands
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
        stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 2h4" />
        <path d="M12 4v3" />
        <circle cx="12" cy="14" r="8" />
        <path d="M12 14v-3.5M12 14l2.5 1.5" />
      </svg>
    );
  }
  if (kind === "legs") {
    // two legs from a near-common origin, splaying down (lower body)
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
        stroke={c} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round">
        <path d="M11.4 6L6.72 17.59" />
        <path d="M12.6 6L17.28 17.59" />
      </svg>
    );
  }
  if (kind === "upper") {
    // head + torso + straight arms out to the sides (upper body)
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
        stroke={c} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="4.5" r="2" />
        <path d="M12 7v7M5 9h14" />
      </svg>
    );
  }
  if (kind === "full") {
    // whole body, spread star pose (full body)
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
        stroke={c} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="4" r="2" />
        <path d="M12 6v6M12 8L6 10M12 8l6 2M12 12l-3.5 8M12 12l3.5 8" />
      </svg>
    );
  }
  // mobility
  // Swimmer: head, outstretched arm, and the water under them (#v4.8.2)
  if (kind === "swim") {
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
        stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="15.5" cy="7" r="1.9" fill={c} stroke="none" />
        <path d="M4 11.5l5.5-2.2 4 3.2" />
        <path d="M2.5 17.2c1.6 0 1.6 1.4 3.2 1.4s1.6-1.4 3.2-1.4 1.6 1.4 3.2 1.4 1.6-1.4 3.2-1.4 1.6 1.4 3.2 1.4 1.6-1.4 3.2-1.4" />
      </svg>
    );
  }
  /* Anything without a category of its own (#v4.8.2) — a four-point spark.
     Deliberately not a sport: it stands for "something else", and reads
     differently from every other glyph in the legend at 9.5px. */
  if (kind === "other") {
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
        stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3.2c0 4 1.6 5.6 5.6 5.6-4 0-5.6 1.6-5.6 5.6 0-4-1.6-5.6-5.6-5.6 4 0 5.6-1.6 5.6-5.6Z" />
        <path d="M17.8 15.2c0 2.3.9 3.2 3.2 3.2-2.3 0-3.2.9-3.2 3.2 0-2.3-.9-3.2-3.2-3.2 2.3 0 3.2-.9 3.2-3.2Z" />
      </svg>
    );
  }
  return (
    <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
      stroke={c} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2a3 3 0 100 6 3 3 0 000-6zM5 22v-2a7 7 0 0114 0v2" />
    </svg>
  );
}

/* Equipment line-icons — match the calendar icon style, replace the emoji
   in the exercise library filters and rows. */
const EQUIP_PATHS = {
  warmup:     "M12 2.5 C12.5 6 15 8 16.3 10.5 C17 11.8 17 13 17 14 C17 17 14.8 19 12 19 C9.2 19 7 17 7 14 C7 11.5 8.7 9.5 10.3 8 C10.5 9.5 11 10.3 12 10.5 C12.5 8 12.3 5 12 2.5 Z",
  barbell:    "M2 9v6M5 7.5v9M19 7.5v9M22 9v6M5 12h14",
  db:         "M6.5 6.5h.01M17.5 6.5h.01M4 9.5v5M20 9.5v5M7 6.5v11M17 6.5v11M7 12h10",
  kettlebell: "M10 8 C10 6.3 10.9 5 12 5 C13.1 5 14 6.3 14 8 C14 9 14.6 9.6 15.3 10.3 C16.4 11.3 17.5 12.6 17.5 15 C17.5 17.5 15 19.5 12 19.5 C9 19.5 6.5 17.5 6.5 15 C6.5 12.6 7.6 11.3 8.7 10.3 C9.4 9.6 10 9 10 8 Z",
  machine:    "__GEAR__",
  bodyweight: "__FIGURE__",
  band:       "M6 6v12M18 6v12M6 7c4.5 3.2 7.5 3.2 12 0M6 17c4.5-3.2 7.5-3.2 12 0",
  cardio:     "M12 19.5 C8 16 5 13.2 5 9.8 C5 7.6 6.7 6 8.7 6 C10 6 11.2 6.8 12 8 C12.8 6.8 14 6 15.3 6 C17.3 6 19 7.6 19 9.8 C19 13.2 16 16 12 19.5 Z",
  yoga:       "__LOTUS__",
};
const EQUIP_COL = {
  warmup:"#C2563C", barbell:"#2E5235", db:"#2E5235", kettlebell:"#2E5235",
  machine:"#5B7C8A", bodyweight:"#4E7257", band:"#7A9E82", cardio:"#C2563C", yoga:"#B86B4E",
};
function EquipIcon({ kind, sz = 18, col }) {
  const c = col || EQUIP_COL[kind] || C.inkSoft;
  const stroke = { fill:"none", stroke:c, strokeWidth:2, strokeLinecap:"round", strokeLinejoin:"round" };
  if (kind === "machine") {
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" />
      </svg>
    );
  }
  if (kind === "bodyweight") {
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="4.5" r="2" />
        <path d="M12 6.8v6M12 9.2l-4 2M12 9.2l4 2M12 12.8l-3.2 6.7M12 12.8l3.2 6.7" />
      </svg>
    );
  }
  if (kind === "yoga") {
    return (
      <svg width={sz} height={sz} viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="4.8" r="2" />
        <path d="M12 7v4.5M12 11.5c-3.2 0-6 1.6-7 4.5M12 11.5c3.2 0 6 1.6 7 4.5M6.5 18.5h11" />
      </svg>
    );
  }
  const d = EQUIP_PATHS[kind];
  if (!d || d.startsWith("__")) return null;
  return (
    <svg width={sz} height={sz} viewBox="0 0 24 24" {...stroke}>
      <path d={d} />
    </svg>
  );
}

function Tag({ children, bg=C.sageFog, col=C.sage }) {
  return (
    <span style={{display:"inline-flex",alignItems:"center",background:bg,color:col,
      fontSize:11,fontWeight:600,letterSpacing:"0.08em",textTransform:"uppercase",
      padding:"3px 9px",borderRadius:100}}>
      {children}
    </span>
  );
}

function Btn({ label, onClick, primary, small, full, icon, health, disabled, style:sx={} }) {
  const bg = health ? "linear-gradient(135deg,#30B050,#228B3C)"
           : primary ? ("linear-gradient(135deg," + C.sage + "," + C.sageDark + ")")
           : C.surfaceAlt;
  const textCol = (primary || health) ? C.white : C.inkMid;
  return (
    <button onClick={onClick} disabled={disabled} style={{
      display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6,
      background:bg, color:textCol, border:"none", borderRadius:100,
      padding:small ? "8px 18px" : "13px 26px",
      fontSize:small ? 12 : 14, fontWeight:600,
      cursor:disabled ? "default" : "pointer",
      opacity:disabled ? 0.45 : 1,
      width:full ? "100%" : "auto",
      boxShadow:health ? "0 4px 16px rgba(48,176,80,0.35)" : primary ? ("0 4px 16px " + C.sageLight + "99") : "none",
      transition:"transform 0.12s", letterSpacing:"0.01em", ...sx,
    }}
      onMouseDown={e => { if (!disabled) e.currentTarget.style.transform = "scale(0.96)"; }}
      onMouseUp={e => { e.currentTarget.style.transform = "scale(1)"; }}
      onTouchStart={e => { if (!disabled) e.currentTarget.style.transform = "scale(0.96)"; }}
      onTouchEnd={e => { e.currentTarget.style.transform = "scale(1)"; }}
    >
      {icon && <Ic n={icon} sz={15} col={textCol} />}
      {label}
    </button>
  );
}

/* The Cadence mark (#v4.9.9). Same geometry as icon.svg, inline so it costs
   no request and stays sharp at any size. Fixed brand colours on purpose —
   it is the logo, not themed furniture. */
function Mark({ sz = 34, radius, bare }) {
  /* `bare` drops the tile and sits the ring straight on the page, in the
     theme's own greens rather than the icon's fixed ones — on a near-black
     canvas the icon's dark ring is invisible, and on cream its bright green
     has nothing to sit against. The tiled version keeps the brand colours,
     because that is the app icon. (#v4.10.2)
     The rounding lives on a wrapper either way: border-radius on an <svg>
     does not reliably clip its own painted content. */
  const back = bare ? C.sageLight : "#1D5A43";
  const main = bare ? C.sageDark  : "#9BEA6B";
  const dot  = bare ? C.canvas    : "#F8F7F4";
  return (
    <div style={{width:sz, height:sz, flexShrink:0,
      overflow:bare ? "visible" : "hidden",
      borderRadius:bare ? 0 : (radius == null ? sz * 0.28 : radius), lineHeight:0}}>
    <svg width={sz} height={sz} viewBox="0 0 1024 1024" style={{display:"block"}}>
      {!bare && <rect width="1024" height="1024" fill="#0E3B2C" />}
      <path d="M 702.9 702.9 A 270 270 0 1 1 702.9 321.1" fill="none"
        stroke={back} strokeWidth="120" strokeLinecap="round" />
      <path d="M 702.9 702.9 A 270 270 0 1 1 374.6 279.6" fill="none"
        stroke={main} strokeWidth="120" strokeLinecap="round" />
      <circle cx="374.6" cy="279.6" r="30" fill={dot} />
    </svg>
    </div>
  );
}

function Card({ children, style:sx={}, onClick }) {
  return (
    <div onClick={onClick} style={{
      background:C.surface, borderRadius:18,
      border:"1px solid " + C.lineSoft,
      boxShadow:"0 2px 12px " + C.shadow,
      overflow:"hidden",
      cursor:onClick ? "pointer" : "default",
      ...sx,
    }}>
      {children}
    </div>
  );
}

function Field({ label, type="text", value, onChange, placeholder, unit }) {
  return (
    <div style={{marginBottom:16}}>
      <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,
        textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:6}}>
        {label}
      </div>
      <div style={{display:"flex",alignItems:"center",gap:8}}>
        <input type={type} value={value} onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          style={{flex:1,background:C.surfaceAlt,border:"1.5px solid " + C.line,
            borderRadius:12,padding:"11px 14px",fontSize:15,color:C.ink,outline:"none"}}
          onFocus={e => { e.target.style.borderColor = C.sage; }}
          onBlur={e => { e.target.style.borderColor = C.line; }}
        />
        {unit && <span style={{fontSize:12,color:C.inkMuted,minWidth:28}}>{unit}</span>}
      </div>
    </div>
  );
}

/* ============================================================
   BOTTOM SHEET
============================================================ */
function Sheet({ open, onClose, title, children }) {
  const [dy, setDy] = useState(0);          // current downward drag offset
  const startY = useRef(null);
  const dragging = useRef(false);
  const atTop = useRef(true);               // was the scroll area at the top when the drag began?
  const scroller = useRef(null);
  const CLOSE_AT = 100;                       // drag past this (px) to dismiss

  // Reset position whenever the sheet (re)opens
  useEffect(() => { if (open) setDy(0); }, [open]);

  if (!open) return null;

  function clientY(e) {
    return e.touches && e.touches.length ? e.touches[0].clientY : e.clientY;
  }
  function onStart(e) {
    startY.current = clientY(e);
    dragging.current = true;
    // A downward drag only dismisses when the content is scrolled to the very top;
    // otherwise the gesture scrolls the content as normal.
    atTop.current = !scroller.current || scroller.current.scrollTop <= 0;
  }
  function onMove(e) {
    if (!dragging.current || startY.current == null) return;
    const delta = clientY(e) - startY.current;
    if (delta > 0 && atTop.current) {
      setDy(delta);                           // dragging the sheet down to dismiss
    } else if (dy !== 0) {
      setDy(0);                               // let the content scroll instead
    }
  }
  function onEnd() {
    if (!dragging.current) return;
    dragging.current = false;
    if (dy > CLOSE_AT) { onClose(); }
    else { setDy(0); }   // snap back
  }

  return (
    <div style={{position:"fixed",inset:0,zIndex:200}}>
      <div onClick={onClose} style={{position:"absolute",inset:0,
        background:"rgba(26,36,32,0.3)",backdropFilter:"blur(3px)",
        opacity: Math.max(0, 1 - dy / 400)}} />
      <div ref={scroller}
        onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd}
        onMouseDown={onStart} onMouseMove={onMove} onMouseUp={onEnd} onMouseLeave={onEnd}
        style={{position:"absolute",bottom:0,left:0,right:0,margin:"0 auto",
        width:"100%",maxWidth:720,
        background:C.canvas,borderRadius:"24px 24px 0 0",
        padding:"0 22px calc(28px + env(safe-area-inset-bottom,0px))",
        maxHeight:"88dvh",overflowY:"auto",overscrollBehaviorY:"contain",
        boxShadow:"0 -12px 48px " + C.shadowMd,
        transform: dy > 0 ? "translateY(" + dy + "px)" : undefined,
        transition: dragging.current ? "none" : "transform 0.28s cubic-bezier(.32,1.1,.5,1)",
        animation: "slideUp 0.3s cubic-bezier(.32,1.1,.5,1)"}}>
        {/* Grab handle + title. The whole sheet is draggable; this just signals it. */}
        <div style={{cursor:"grab"}}>
          <div style={{display:"flex",justifyContent:"center",padding:"12px 0 18px"}}>
            <div style={{width:36,height:4,background:C.line,borderRadius:2}} />
          </div>
          {title && (
            <div style={{fontFamily:FONT.display,fontSize:24,color:C.ink,
              marginBottom:22,lineHeight:1.2}}>
              {title}
            </div>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

/* ============================================================
   SESSION LIST SHEET
============================================================ */
function SessionListSheet({ open, onClose, title, sessions }) {
  const sorted = [...sessions].sort((a, b) => (b.date < a.date ? -1 : 1));

  function statLine(s) {
    const parts = [];
    if (s.type === "strength" || s.type === "workout") {
      if (s.duration)      parts.push(fmtMins(s.duration));
      if (s.calories)      parts.push(s.calories + " kcal");
      if (s.avgHR)         parts.push("HR " + s.avgHR);
      if (s.setsCompleted) parts.push(s.setsCompleted + "/" + s.totalSets + " sets");
    } else if (s.type === "run") {
      if (s.distance) parts.push(sessDist(s, " "));
      if (s.duration) parts.push(fmtMins(s.duration));
      if (s.calories) parts.push(s.calories + " kcal");
      if (s.avgHR)    parts.push("HR " + s.avgHR);
    } else if (s.type === "stats") {
      if (s.steps)    parts.push(Number(s.steps).toLocaleString() + " steps");
      if (s.calories) parts.push(s.calories + " kcal");
      if (s.sleepMin) parts.push(Math.floor(s.sleepMin / 60) + "h " + pad2(s.sleepMin % 60) + "m sleep");
      if (s.vo2max)   parts.push("VO₂max " + s.vo2max);
    }
    return parts.join(" · ") || null;
  }

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div style={{display:"grid",gridTemplateColumns:"72px 1fr auto",gap:"0 10px",
        padding:"0 2px 8px",borderBottom:"1px solid " + C.line,marginBottom:4}}>
        {["Date","Activity","Time"].map(h => (
          <div key={h} style={{fontSize:11,fontWeight:700,color:C.inkMuted,
            textTransform:"uppercase",letterSpacing:"0.1em"}}>{h}</div>
        ))}
      </div>
      {sorted.length === 0 && (
        <div style={{textAlign:"center",padding:"32px 0",color:C.inkMuted,fontSize:13}}>
          No sessions yet
        </div>
      )}
      <div style={{maxHeight:"60vh",overflowY:"auto"}}>
        {sorted.map((s, i) => {
          const col = actCfg(s).col;
          const stats = statLine(s);
          const isAlt = i % 2 === 1;
          return (
            <div key={s.id} style={{display:"grid",gridTemplateColumns:"72px 1fr auto",
              gap:"0 10px",padding:"9px 6px",alignItems:"center",
              background:isAlt ? C.surfaceAlt : C.surface,
              borderRadius:10,marginBottom:2}}>
              <div style={{fontSize:11,color:C.inkSoft,whiteSpace:"nowrap"}}>
                {new Date(s.date + "T12:00:00").toLocaleDateString("en-GB", {day:"numeric",month:"short"})}
              </div>
              <div>
                <div style={{display:"flex",alignItems:"center",gap:5}}>
                  <div style={{width:6,height:6,borderRadius:"50%",background:col,flexShrink:0}} />
                  <span style={{fontSize:12,fontWeight:600,color:C.ink,lineHeight:1.2}}>
                    {sessLabel(s)}
                  </span>
                  {s.fromHealth && (
                    <span style={{fontSize:11,color:C.healthGreen,fontWeight:700}}>H</span>
                  )}
                </div>
                {stats && (
                  <div style={{fontSize:11,color:C.inkMuted,marginTop:2,paddingLeft:11}}>
                    {stats}
                  </div>
                )}
              </div>
              <div style={{textAlign:"right"}}>
                {(s.duration || s.durationSecs) && (
                  <span style={{fontSize:11,fontWeight:600,color:col,
                    background:col + "15",padding:"2px 7px",borderRadius:100,whiteSpace:"nowrap"}}>
                    {s.duration ? fmtMins(s.duration) : fmtTime(s.durationSecs)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{marginTop:14,paddingTop:12,borderTop:"1px solid " + C.line,
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontSize:11,color:C.inkMuted}}>
          {sorted.length} session{sorted.length !== 1 ? "s" : ""}
        </span>
        <span style={{fontSize:11,color:C.inkMuted}}>
          {sorted.filter(s => s.calories).reduce((a, s) => a + (s.calories || 0), 0).toLocaleString()} kcal
        </span>
      </div>
    </Sheet>
  );
}

/* ============================================================
   SESSION CARD — rich stat chips for health-imported sessions
============================================================ */
/* ============================================================
   SWIPE TO DELETE — drag a row left to reveal a red delete action
============================================================ */
function SwipeToDelete({ children, onDelete, marginBottom = 8 }) {
  const [dx, setDx] = useState(0);          // current horizontal offset (negative = left)
  const startX = useRef(null);
  const startDx = useRef(0);
  const dragging = useRef(false);
  const moved = useRef(false);              // did a real horizontal swipe happen?
  const REVEAL = 78;                          // width of the red delete zone
  const TRIGGER = 150;                        // drag past this = delete immediately

  function clientX(e) {
    return e.touches && e.touches.length ? e.touches[0].clientX : e.clientX;
  }
  function fireDelete() { haptic(20); onDelete(); }
  function onStart(e) {
    startX.current = clientX(e);
    startDx.current = dx;
    dragging.current = true;
    moved.current = false;
  }
  function onMove(e) {
    if (!dragging.current || startX.current == null) return;
    const delta = clientX(e) - startX.current;
    if (Math.abs(delta) > 6) moved.current = true;
    let next = startDx.current + delta;
    if (next > 0) next = 0;                    // only allow leftward
    if (next < -TRIGGER - 30) next = -TRIGGER - 30;
    setDx(next);
  }
  function onEnd() {
    if (!dragging.current) return;
    dragging.current = false;
    if (dx <= -TRIGGER) { fireDelete(); return; }              // full swipe = delete
    if (dx <= -REVEAL / 2) { setDx(-REVEAL); }                  // snap open
    else { setDx(0); }                                         // snap closed
  }
  // If a swipe moved the row, swallow the click so a tappable child
  // (e.g. a run opening its detail popup) doesn't also fire.
  function onClickCapture(e) {
    if (moved.current || dx !== 0) {
      e.stopPropagation(); e.preventDefault();
      moved.current = false;
    }
  }

  return (
    <div style={{position:"relative",marginBottom,overflow:"hidden",borderRadius:16}}>
      {/* Red delete layer behind the card */}
      <div onClick={fireDelete}
        style={{position:"absolute",top:0,right:0,bottom:0,width:Math.max(REVEAL, -dx),
          background:C.terracotta,display:"flex",alignItems:"center",
          justifyContent:"center",cursor:"pointer"}}>
        <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:3,
          color:C.white,paddingRight:6,opacity:-dx > 16 ? 1 : 0,transition:"opacity 0.15s"}}>
          <Ic n="trash" sz={18} col={C.white} />
          <span style={{fontSize:11,fontWeight:700}}>Delete</span>
        </div>
      </div>
      {/* The swipeable card */}
      <div
        onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd}
        onMouseDown={onStart} onMouseMove={onMove} onMouseUp={onEnd}
        onMouseLeave={onEnd} onClickCapture={onClickCapture}
        style={{transform:"translateX(" + dx + "px)",
          transition:dragging.current ? "none" : "transform 0.25s ease",
          position:"relative",touchAction:"pan-y"}}>
        {children}
      </div>
    </div>
  );
}

function SessionCard({ s, onDelete, onEdit, onOpen, isPB, noMargin }) {
  const cfg       = actCfg(s);
  const accentCol = cfg.col;
  const isStrength = s.type === "strength";
  const isRun      = s.type === "run";   // any run/walk/cardio entry, even if distance is missing

  // Normalise fields — scanner saves avg_hr, health saves avgHR; duration may be string "14:02" or number (mins)
  const avgHR   = s.avgHR || s.avg_hr || null;
  const durDisplay = (() => {
    if (!s.duration) return null;
    if (typeof s.duration === "string") return s.duration; // already "14:02"
    return fmtMins(s.duration); // number in minutes
  })();

  const StatChip = ({ icon, value, label, bg, col }) => (
    <div style={{flex:1,background:bg,borderRadius:10,padding:"7px 10px",textAlign:"center"}}>
      <Ic n={icon} sz={12} col={col} />
      <div style={{fontSize:13,fontWeight:700,color:col,marginTop:2}}>{value}</div>
      <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",letterSpacing:"0.07em"}}>
        {label}
      </div>
    </div>
  );

  // Runs get a compact quick-view (distance + time) and open a detail popup on tap.
  const runClickable = isRun && onOpen;

  return (
    <Card style={{padding:"13px 15px",marginBottom:noMargin ? 0 : 8,borderLeft:"3px solid " + accentCol,
      cursor:runClickable ? "pointer" : "default"}}
      onClick={runClickable ? () => onOpen(s) : undefined}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",
        marginBottom:(isStrength || isRun) ? 10 : 0}}>
        <div style={{flex:1}}>
          <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:4,flexWrap:"wrap"}}>
            <Tag bg={accentCol + "16"} col={accentCol}>{cfg.label}</Tag>
            {isPB && (
              <span style={{fontSize:11,color:C.gold,fontWeight:700,letterSpacing:"0.05em",
                display:"inline-flex",alignItems:"center",gap:3}}>
                {"🏆"} BEST
              </span>
            )}
            {s.fromHealth && (
              <span style={{fontSize:11,color:C.healthGreen,fontWeight:600,letterSpacing:"0.06em"}}>
                HEALTH
              </span>
            )}
          </div>
          <div style={{fontSize:13,fontWeight:600,color:C.ink}}>{sessLabel(s)}</div>
          {!s.fromHealth && s.type === "workout" && (
            <div style={{fontSize:11,color:C.inkMuted,marginTop:2}}>
              {s.setsCompleted}/{s.totalSets} sets
              {s.durationSecs ? " · " + fmtTime(s.durationSecs) : ""}
            </div>
          )}
          {s.note && s.note !== "Via Shortcut" && (
            <div style={{fontSize:11,color:C.inkMuted,marginTop:3,fontStyle:"italic"}}>
              "{s.note}"
            </div>
          )}
        </div>
        <div style={{display:"flex",gap:2,flexShrink:0,alignItems:"center"}}>
          {onEdit && (
            <button onClick={(e) => { e.stopPropagation(); onEdit(s); }}
              style={{background:"none",border:"none",cursor:"pointer",padding:2,color:C.inkMuted}}
              aria-label="Edit session">
              <Ic n="note" sz={13} col={C.inkMuted} />
            </button>
          )}
          <button onClick={(e) => { e.stopPropagation(); onDelete(s.id); }}
            style={{background:"none",border:"none",cursor:"pointer",padding:2,color:C.inkMuted}}
            aria-label="Delete session">
            <Ic n="x" sz={14} col={C.inkMuted} />
          </button>
        </div>
      </div>

      {/* RUN quick view: distance + time only, with a tap hint */}
      {isRun && (
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          {s.distance
            ? <StatChip icon="run" value={sessDist(s)} label="Dist" bg={C.sageFog} col={C.sky} />
            : <StatChip icon="run" value={"—"} label="Dist" bg={C.sageFog} col={C.inkMuted} />}
          {durDisplay
            ? <StatChip icon="timer" value={durDisplay} label="Time" bg={C.sageFog} col={C.sageDark} />
            : <StatChip icon="timer" value={"—"} label="Time" bg={C.sageFog} col={C.inkMuted} />}
          {onOpen && (
            <div style={{display:"flex",flexDirection:"column",alignItems:"center",
              justifyContent:"center",color:C.sageLight,minWidth:30}}>
              <Ic n="chevron" sz={18} col={C.sageLight} />
              <span style={{fontSize:11,color:C.inkMuted,marginTop:1}}>details</span>
            </div>
          )}
        </div>
      )}

      {/* STRENGTH keeps its inline chips */}
      {isStrength && (durDisplay || s.calories || avgHR) && (
        <div style={{display:"flex",gap:8}}>
          {durDisplay && (
            <StatChip icon="timer" value={durDisplay} label="Time" bg={C.sageFog} col={C.sageDark} />
          )}
          {s.calories && (
            <StatChip icon="fire"  value={s.calories}  label="Kcal" bg={C.sageFog} col={C.terracotta} />
          )}
          {avgHR && (
            <StatChip icon="hr"    value={avgHR}     label="BPM"  bg={C.sageFog} col={C.heartRed} />
          )}
        </div>
      )}
    </Card>
  );
}

/* ============================================================
   RUN DETAIL — full stats popup (pace auto-derived, calories est.)
============================================================ */
function RunDetailSheet({ s, profile, onClose, onEdit, onDelete }) {
  if (!s) return null;
  const isWalk  = /walk/i.test(s.label || "");
  const isCycle = /cycle|cycling|bike|ride/i.test(s.label || "");
  const isSwim  = /swim/i.test(s.label || "");                      // #v4.8.0
  const kindKey = isCycle ? "cycle" : isSwim ? "swim" : isWalk ? "walk" : "run";
  const avgHR  = s.avgHR || s.avg_hr || null;
  const durDisplay = typeof s.duration === "string" ? s.duration
    : (s.duration ? fmtMins(s.duration) : null);
  // Pace (run/walk) or average speed (cycle) from distance + duration
  // Swimming is paced per 100m, not per km — a 2:00/km swim means nothing.
  const pace = (isCycle || isSwim) ? null
    : sessPace(s);
  const swimPace = isSwim && s.distance && durToSeconds(s.duration)
    ? (durToSeconds(s.duration) / 60) / (s.distance * 10) : null;
  const speed = isCycle
    ? (s.speed || (s.distance && durToSeconds(s.duration)
        ? +(s.distance / (durToSeconds(s.duration) / 3600)).toFixed(1) : null))
    : null;
  // Calories: use stored; if none, estimate from profile weight
  let calories = s.calories || null;
  let calEst = s.caloriesEstimated || false;
  if (!calories) {
    const est = estimateCalories({
      kind: kindKey, distanceKm: s.distance,
      duration: s.duration, weightKg: profile && profile.weightKg,
    });
    if (est) { calories = est; calEst = true; }
  }

  const Big = ({ label, value, sub, col }) => (
    <div style={{flex:1,background:C.surfaceAlt,borderRadius:14,padding:"14px 12px",
      textAlign:"center"}}>
      <div style={{fontFamily:FONT.display,fontSize:24,color:col || C.ink,lineHeight:1}}>
        {value}
      </div>
      <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
        letterSpacing:"0.08em",marginTop:5}}>{label}</div>
      {sub && <div style={{fontSize:11,color:C.inkMuted,marginTop:2}}>{sub}</div>}
    </div>
  );

  return (
    <Sheet open={!!s} onClose={onClose} title={isCycle ? "Cycle details" : isSwim ? "Swim details"
                                              : isWalk ? "Walk details" : "Run details"}>
      <div style={{display:"flex",alignItems:"center",gap:11,marginBottom:16}}>
        <div style={{width:46,height:46,borderRadius:13,background:C.sageFog,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <ActIcon kind={kindKey} sz={24} />
        </div>
        <div style={{flex:1}}>
          <div style={{fontFamily:FONT.display,fontSize:20,color:C.ink,lineHeight:1.1}}>
            {sessLabel(s)}
          </div>
          <div style={{fontSize:11,color:C.inkMuted,marginTop:2}}>{fmtDate(s.date)}</div>
        </div>
      </div>

      {/* Primary stats */}
      <div style={{display:"flex",gap:8,marginBottom:8}}>
        {s.distance && <Big label="Distance" value={sessDist(s)} col={C.sky} />}
        {durDisplay && <Big label="Moving time" value={durDisplay} col={C.sageDark} />}
        {pace && <Big label="Avg pace" value={pace.replace(paceUnit(),"")} sub={paceUnit()} col={C.sageDeep} />}
        {swimPace != null && <Big label="Avg pace"
          value={Math.floor(swimPace) + ":" + pad2(Math.round((swimPace % 1) * 60))}
          sub="/100m" col={C.sageDeep} />}
        {speed && <Big label="Avg speed" value={isMi() ? (speed / KM_PER_MI).toFixed(1) : speed} sub={speedUnit()} col={C.sageDeep} />}
      </div>

      {/* Secondary stats */}
      <div style={{display:"flex",gap:8}}>
        {calories && <Big label="Calories" value={calEst ? "~" + calories : calories}
          sub={calEst ? "estimated" : null} col={C.terracotta} />}
        {avgHR && <Big label="Avg HR" value={avgHR} sub="bpm" col={C.heartRed} />}
        {s.elevation != null && <Big label="Elevation" value={s.elevation + "m"} col={C.gold} />}
      </div>

      {((pace && !s.pace) || (speed && !s.speed)) && (
        <div style={{fontSize:11,color:C.inkMuted,marginTop:10,lineHeight:1.4}}>
          {speed ? "Average speed" : "Pace"} calculated from distance and moving time.
        </div>
      )}
      {(!s.distance || !s.duration) && (
        <div style={{fontSize:11,color:C.inkMid,marginTop:12,lineHeight:1.5,
          background:C.sageFog,borderRadius:10,padding:"10px 12px"}}>
          Some details weren't captured for this run{!s.distance ? " (distance" : " (time"}
          {!s.distance && !s.duration ? " and time)" : ")"}. Tap <strong>Edit</strong> below to add
          them — pace and calories will then calculate automatically.
        </div>
      )}
      {calEst && (
        <div style={{fontSize:11,color:C.inkMuted,marginTop:6,lineHeight:1.4}}>
          {profile && profile.weightKg
            ? "Calories estimated from your weight, pace and distance."
            : "Add your weight in Settings for a calorie estimate."}
        </div>
      )}
      {s.note && s.note !== "Via Shortcut" && (
        <div style={{fontSize:12,color:C.inkMid,marginTop:12,fontStyle:"italic",
          background:C.sageFog,borderRadius:10,padding:"10px 12px"}}>
          "{s.note}"
        </div>
      )}

      <div style={{display:"flex",gap:10,marginTop:18}}>
        {onEdit && <Btn label="Edit" onClick={() => { onClose(); onEdit(s); }} style={{flex:1}} icon="note" />}
        {onDelete && <Btn label="Delete" onClick={() => { onClose(); onDelete(s.id); }} style={{flex:1}} />}
      </div>
    </Sheet>
  );
}

/* ============================================================
   REST TIMER
============================================================ */
function RestTimer({ open, onClose }) {
  const [dur,     setDur]     = useState(60);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const ref = useRef(null);
  const buzzed = useRef(false);

  useEffect(() => {
    if (running) ref.current = setInterval(() => setElapsed(e => e + 1), 1000);
    else clearInterval(ref.current);
    return () => clearInterval(ref.current);
  }, [running]);

  const remaining = Math.max(0, dur - elapsed);
  const done = remaining === 0;
  const R = 56, circ = 2 * Math.PI * R;

  // Buzz once when the countdown reaches zero
  useEffect(() => {
    if (running && done && !buzzed.current) {
      buzzed.current = true;
      haptic([60, 50, 60, 50, 120]);
      setRunning(false);
    }
    if (!done) buzzed.current = false;
  }, [done, running]);

  function reset() { setElapsed(0); setRunning(false); buzzed.current = false; }
  function pick(s) { setDur(s); setElapsed(0); buzzed.current = false; setRunning(true); haptic(8); }

  return (
    <Sheet open={open} onClose={() => { reset(); onClose(); }} title="Rest Timer">
      <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:24}}>
        <div style={{position:"relative",width:160,height:160,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <svg width={160} height={160}
            style={{position:"absolute",top:0,left:0,transform:"rotate(-90deg)"}}>
            <circle cx={80} cy={80} r={R} fill="none" stroke={C.sagePale} strokeWidth={7} />
            <circle cx={80} cy={80} r={R} fill="none"
              stroke={done ? C.terracotta : C.sage} strokeWidth={7}
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - Math.max(0, remaining) / dur)}
              strokeLinecap="round"
              style={{transition:"stroke-dashoffset 0.9s linear,stroke 0.3s"}} />
          </svg>
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:FONT.display,fontSize:40,
              color:done ? C.terracotta : C.ink,lineHeight:1}}>
              {done ? "Go!" : fmtTime(remaining)}
            </div>
            {!done && (
              <div style={{fontSize:11,color:C.inkMuted,marginTop:4}}>remaining</div>
            )}
          </div>
        </div>
        <div style={{display:"flex",gap:8}}>
          {[30, 45, 60, 90].map(s => (
            <button key={s} onClick={() => pick(s)}
              style={{background:dur===s ? C.sagePale : C.surfaceAlt,
                color:dur===s ? C.sageDark : C.inkSoft,
                border:"1.5px solid " + (dur===s ? C.sageLight : "transparent"),
                borderRadius:100,padding:"7px 16px",fontSize:13,fontWeight:600,
                cursor:"pointer",fontFamily:FONT.ui}}>
              {s}s
            </button>
          ))}
        </div>
        <div style={{display:"flex",gap:10,width:"100%"}}>
          <Btn label="Reset" onClick={reset} style={{flex:1}} />
          <Btn label={running ? "Pause" : "Start"} onClick={() => setRunning(r => !r)}
            primary style={{flex:2}} />
        </div>
      </div>
    </Sheet>
  );
}

/* ============================================================
   SET BUTTON — animated tap
============================================================ */
function SetBtn({ num, done, hue, onClick }) {
  const [pop, setPop] = useState(false);
  function tap() {
    if (!done) { setPop(true); haptic(10); setTimeout(() => setPop(false), 300); }
    onClick();
  }
  return (
    <button onClick={tap} style={{width:40,height:40,borderRadius:12,
      background:done ? hue : C.surfaceAlt,
      border:"1.5px solid " + (done ? hue : C.line),
      color:done ? C.white : C.inkSoft,
      fontSize:12,fontWeight:700,cursor:"pointer",
      display:"flex",alignItems:"center",justifyContent:"center",
      transform:pop ? "scale(1.3)" : "scale(1)",
      transition:"transform 0.25s cubic-bezier(.2,1.4,.4,1),background 0.18s",
      boxShadow:done ? ("0 3px 10px " + hue + "55") : "none"}}>
      {done ? <Ic n="check" sz={14} col={C.white} sw={2.8} /> : num}
    </button>
  );
}

/* ============================================================
   COMPLETION SCREEN
============================================================ */
function CompletionScreen({ workout, elapsed, done, total, pbs, onDone }) {
  const hasPBs = pbs && Object.keys(pbs).length > 0;
  return (
    <div style={{position:"fixed",inset:0,background:C.canvas,zIndex:300,
      display:"flex",flexDirection:"column",alignItems:"center",
      justifyContent:"center",padding:32}}>
      <div className="pi" style={{marginBottom:18,width:96,height:96,borderRadius:30,
        background:ACT_ICON_COL[workoutIconKind(workout)] + "1A",
        display:"flex",alignItems:"center",justifyContent:"center"}}>
        <ActIcon kind={workoutIconKind(workout)} sz={46} />
      </div>
      <div className="fu" style={{fontFamily:FONT.display,fontSize:34,color:C.ink,
        textAlign:"center",lineHeight:1.15,marginBottom:8,animationDelay:"0.1s"}}>
        Well done!
      </div>
      <div className="fu" style={{fontSize:15,color:C.inkSoft,textAlign:"center",
        marginBottom:32,animationDelay:"0.15s"}}>
        {workout.label} complete
      </div>
      <div className="fu" style={{display:"flex",gap:12,marginBottom:28,
        animationDelay:"0.2s",width:"100%"}}>
        {[{l:"Time",v:fmtTime(elapsed)},{l:"Sets",v:done+"/"+total}].map(s => (
          <Card key={s.l} style={{flex:1,padding:"16px 12px",textAlign:"center"}}>
            <div style={{fontFamily:FONT.display,fontSize:28,color:C.sageDark,lineHeight:1}}>
              {s.v}
            </div>
            <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
              letterSpacing:"0.08em",marginTop:4}}>
              {s.l}
            </div>
          </Card>
        ))}
      </div>
      {hasPBs && (
        <div className="fu" style={{width:"100%",marginBottom:24,animationDelay:"0.25s"}}>
          <div style={{fontSize:11,fontWeight:600,color:C.gold,
            textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:8}}>
            New Personal Records
          </div>
          {Object.entries(pbs).map(([n, kg]) => (
            <div key={n} style={{background:C.surface,borderRadius:12,
              padding:"10px 14px",marginBottom:6,
              border:"1px solid " + C.lineSoft,
              display:"flex",justifyContent:"space-between"}}>
              <span style={{fontSize:13,color:C.ink}}>{n}</span>
              <span style={{fontSize:13,fontWeight:700,color:C.gold}}>{kg} kg</span>
            </div>
          ))}
        </div>
      )}
      <div className="fu" style={{width:"100%",animationDelay:"0.3s"}}>
        <Btn label="Finish & Save" onClick={onDone} primary full />
      </div>
    </div>
  );
}

/* ============================================================
   WORKOUT SCREEN
============================================================ */
// Weight stepper increment: 0.5 kg up to 10 kg, 2.5 kg at/above 10 kg.
function stepWeight(w, dir) {
  const v = +w || 0;
  const next = dir > 0 ? (v < 10 ? v + 0.5 : v + 2.5)
                       : (v <= 10 ? v - 0.5 : v - 2.5);
  return Math.max(0, Math.round(next * 10) / 10);
}

function ExercisePickerSheet({ open, onClose, onPick }) {
  const [query, setQuery] = useState("");
  const [equip, setEquip] = useState("all");
  const equips = ["all", ...Array.from(new Set(EXERCISE_LIBRARY.map(e => e.equip)))];
  const results = EXERCISE_LIBRARY.filter(ex => {
    if (equip !== "all" && ex.equip !== equip) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return ex.name.toLowerCase().includes(q) || (ex.muscle || "").toLowerCase().includes(q);
    }
    return true;
  });
  const pick = (ex) => { onPick(ex); setQuery(""); setEquip("all"); };
  return (
    <Sheet open={open} onClose={onClose} title="Add exercise">
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search exercises…"
        style={{width:"100%",background:C.surfaceAlt,border:"1px solid " + C.line,borderRadius:11,
          padding:"11px 13px",fontSize:17,color:C.ink,fontFamily:FONT.ui,outline:"none",
          boxSizing:"border-box",marginBottom:11}} />
      <div style={{display:"flex",gap:6,overflowX:"auto",marginBottom:12,paddingBottom:2}}>
        {equips.map(eq => (
          <button key={eq} onClick={() => setEquip(eq)}
            style={{flexShrink:0,padding:"6px 12px",borderRadius:100,textTransform:"capitalize",
              border:"1px solid " + (equip === eq ? C.sage : C.line),
              background:equip === eq ? C.sageFog : "transparent",
              color:equip === eq ? C.sageDark : C.inkMuted,fontSize:12,fontWeight:600,
              cursor:"pointer",fontFamily:FONT.ui}}>{eq}</button>
        ))}
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:6,maxHeight:"46vh",overflowY:"auto"}}>
        {results.slice(0, 80).map(ex => (
          <button key={ex.name + "|" + ex.equip} onClick={() => pick(ex)}
            style={{display:"flex",alignItems:"center",gap:10,padding:"10px 12px",background:C.surface,
              border:"1px solid " + C.lineSoft,borderRadius:11,cursor:"pointer",textAlign:"left",
              fontFamily:FONT.ui}}>
            <div style={{flex:1}}>
              <div style={{fontSize:13,fontWeight:600,color:C.ink}}>{ex.name}</div>
              <div style={{fontSize:11,color:C.inkMuted,marginTop:1,textTransform:"capitalize"}}>
                {ex.muscle} {"\u00B7"} {ex.equip}
              </div>
            </div>
            <span style={{color:C.sage,fontSize:17,fontWeight:700}}>+</span>
          </button>
        ))}
        {results.length === 0 && (
          <div style={{fontSize:12,color:C.inkMuted,textAlign:"center",padding:"20px"}}>
            No exercises found
          </div>
        )}
      </div>
    </Sheet>
  );
}

function WorkoutScreen({ workoutId, onFinish, onBack, wks, history, onSaveAsNew, live }) {
  // The workout is fixed for the session: as it stood when a resumed one was started
  const [w] = useState(() => (live && live.wk) || wks[workoutId]);
  const L = (live && live.state) || {};
  const [startedOn] = useState(() => (live && live.date) || todayISO());
  const [removed, setRemoved] = useState(L.removed || {});   // gi -> true: removed for this session
  const [setsAdd, setSetsAdd] = useState(L.setsAdd || {});   // gi -> extra sets added live (#live)
  const [addedEx, setAddedEx] = useState(L.addedEx || []);   // exercises added live: {gi, si, name, sets, reps, weight, rest}
  const [picker,  setPicker]  = useState(null); // section index to add an exercise to, or null
  const [orderOv, setOrderOv] = useState(L.orderOv || {});   // si -> [gi,…] live reorder override (#reorder)
  const [secOv,   setSecOv]   = useState(L.secOv || {});   // gi -> section index, when moved between blocks
  const [secOrder, setSecOrder] = useState(L.secOrder || null); // display order of sections (original indices)
  const [saveAs,  setSaveAs]  = useState(false);// "save as new workout" sheet open
  const [newName, setNewName] = useState("");
  const [savedAs, setSavedAs] = useState(false);
  const addGi = useRef(Math.max(9999, ...(L.addedEx || []).map(a => a.gi)) + 1);                  // unique gi source for live-added exercises
  const removeExercise = (gi) => { haptic(14); setRemoved(r => ({ ...r, [gi]: true })); };
  // Effective set count: prescribed + live adjustment, never below 1.
  const exSets = (ex) => Math.max(1, (ex.sets || 1) + (setsAdd[ex.gi] || 0));
  const addSetToEx = (gi) => { haptic(8); setSetsAdd(s => ({ ...s, [gi]: (s[gi] || 0) + 1 })); };
  const removeAddedSet = (gi, cursets) => {
    if (cursets <= 1) return;            // always keep at least one set
    haptic(6);
    const drop = gi + "-" + (cursets - 1);   // the set index being removed
    setChecked(c => { const n = { ...c }; delete n[drop]; return n; });
    setWeights(ws => { const n = { ...ws }; delete n[drop]; return n; });
    setRepsLog(r => { const n = { ...r }; delete n[drop]; return n; });
    setSetsAdd(s => ({ ...s, [gi]: (s[gi] || 0) - 1 }));
  };
  const addExerciseFromPicker = (ex) => {
    const gi = addGi.current++;
    const bw = ex.equip === "bodyweight" || ex.equip === "none";
    const dw = (typeof defaultWeightFor === "function") ? defaultWeightFor(ex.equip) : 20;
    setAddedEx(a => [...a, {
      gi, si: picker, name: ex.name, sets: 3,
      reps: libTarget(ex),
      weight: bw ? null : (+dw > 0 ? +dw : 20), rest: null, added: true,
    }]);
    setPicker(null);
  };
  let cur = 0;
  // Every exercise gets a stable gi from the workout's own order (so logging keys
  // never shift), then is placed into whichever section it currently lives in —
  // secOv lets an exercise move to a different block during the session.
  /* A cardio session has steps, not sections. Guard with a local rather than an
     early return: this is component body, between hooks, and bailing out here
     would skip the hooks below — React's "rendered more hooks than during the
     previous render", which is a white screen of its own. */
  const wSecs = Array.isArray(w && w.sections) ? w.sections : [];
  const natural = wSecs.map(sec => sec.exercises.map(ex => ({ ...ex, gi: cur++ })));
  const bucket = wSecs.map(() => []);
  natural.forEach((list, si) => list.forEach(e => {
    const t = secOv[e.gi] != null ? secOv[e.gi] : si;
    bucket[Math.max(0, Math.min(bucket.length - 1, t))].push(e);
  }));
  addedEx.forEach(a => {
    const t = secOv[a.gi] != null ? secOv[a.gi] : a.si;
    bucket[Math.max(0, Math.min(bucket.length - 1, t))].push(a);
  });
  const built = w.sections.map((sec, si) => {
    const base = bucket[si];
    const ord = orderOv[si];
    if (!ord) return { ...sec, si, exercises: base };
    const byGi = new Map(base.map(e => [e.gi, e]));
    const sorted = [];
    ord.forEach(gi => { if (byGi.has(gi)) { sorted.push(byGi.get(gi)); byGi.delete(gi); } });
    byGi.forEach(e => sorted.push(e));   // anything new keeps trailing
    return { ...sec, si, exercises: sorted };
  });
  // Sections themselves can be reordered (see moveEx); secOrder holds display order
  // as a list of original section indices, so si/collapsed/orderOv keys stay stable.
  const order = (() => {
    const base = secOrder || built.map((_, i) => i);
    const seen = new Set(base);
    return [...base.filter(i => i < built.length),
            ...built.map((_, i) => i).filter(i => !seen.has(i))];
  })();
  const sections = order.map(i => built[i]);

  // A section whose title is just the name of its single exercise is really that
  // exercise's own heading — moving the exercise should carry the header with it.
  const isSelfTitled = (sec) => {
    const vis = sec.exercises.filter(e => !removed[e.gi]);
    if (vis.length !== 1) return false;
    const t = String(sec.title || "").trim().toLowerCase();
    return !!t && t === String(vis[0].name || "").trim().toLowerCase();
  };
  // Reorder whole sections by display position.
  const moveSection = (dispIdx, dir) => {
    const j = dispIdx + dir;
    if (j < 0 || j >= order.length) return;
    haptic(10);
    const arr = [...order];
    const tmp = arr[dispIdx]; arr[dispIdx] = arr[j]; arr[j] = tmp;
    setSecOrder(arr);
  };
  // Move an exercise up/down. Within a section it swaps with its neighbour; at a
  // section edge it hops into the adjacent section so the whole running order is
  // reorderable. If the section is titled after this one exercise, the entire
  // section moves instead. Session-only — the saved workout is untouched.
  const moveEx = (dispIdx, gi, dir) => {
    const sec = sections[dispIdx];
    if (!sec) return;
    if (isSelfTitled(sec)) { moveSection(dispIdx, dir); return; }
    const si = sec.si;
    const secEx = sec.exercises;
    const vis = secEx.filter(e => !removed[e.gi]);
    const idx = vis.findIndex(e => e.gi === gi);
    if (idx < 0) return;
    const j = idx + dir;
    const hidden = secEx.filter(e => removed[e.gi]).map(e => e.gi);
    if (j >= 0 && j < vis.length) {              // simple swap inside this section
      haptic(8);
      const arr = vis.map(e => e.gi);
      const tmp = arr[idx]; arr[idx] = arr[j]; arr[j] = tmp;
      setOrderOv(o => ({ ...o, [si]: [...arr, ...hidden] }));
      return;
    }
    const destDisp = dispIdx + dir;               // crossing into the next/previous block
    if (destDisp < 0 || destDisp >= sections.length) return;
    const destSec = sections[destDisp];
    // Don't dump an exercise into a block that belongs to a single named exercise —
    // step the whole section past it instead, keeping that heading intact.
    if (isSelfTitled(destSec)) { moveSection(dispIdx, dir); return; }
    const target = destSec.si;
    haptic(10);
    const destEx = destSec.exercises;
    const destVis = destEx.filter(e => !removed[e.gi]).map(e => e.gi);
    const destHidden = destEx.filter(e => removed[e.gi]).map(e => e.gi);
    const stay = vis.filter(e => e.gi !== gi).map(e => e.gi);
    const newDest = dir < 0 ? [...destVis, gi] : [gi, ...destVis];
    setSecOv(s => ({ ...s, [gi]: target }));
    setCollapsed(c => ({ ...c, [target]: false }));   // make sure it's visible where it lands
    setOrderOv(o => ({ ...o,
      [si]: [...stay, ...hidden],
      [target]: [...newDest, ...destHidden] }));
  };
  const allEx    = sections.flatMap(s => s.exercises).filter(e => !removed[e.gi]);
  const totalSets = allEx.reduce((a, e) => a + exSets(e), 0);

  // ── Progressive overload: what each exercise was last lifted at in this workout ──
  const lastLifts = (() => {
    const map = {};
    (history || [])
      .filter(s => s.type === "workout" && s.workoutId === workoutId && s.weights)
      .sort((a, b) => (a.date < b.date ? 1 : -1))      // newest first; the newest wins
      .forEach(sess => {
        const here = {};
        sessionExercises(sess, wks).forEach(e => {
          const sets = Array.from({ length: e.s }, (_, i) => {
            const v = sess.weights[e.g + "-" + i], r = sess.reps && sess.reps[e.g + "-" + i];
            return { kg: v != null && v !== "" ? +v : null, reps: r != null && r !== "" ? +r : null };
          });
          const old = sess.weights[e.g];                // pre-per-set logs: one weight for the lot
          const kgs = sets.map(x => x.kg).concat(old != null && old !== "" ? +old : null).filter(v => v != null);
          if (!kgs.length) return;
          const key = normExercise(e.n), kg = Math.max(...kgs);
          if (!here[key] || kg > here[key].weight) here[key] = { weight: kg, date: sess.date, sets };
        });
        Object.keys(here).forEach(k => { if (!map[k]) map[k] = here[k]; });
      });
    return map;
  })();
  const lastFor = ex => lastLifts[normExercise(ex.name)];
  // Longest hold for each exercise, any workout (#v4.13.0)
  const bestHolds = (() => {
    const map = {};
    (history || []).forEach(sess => {
      if (sess.type !== "workout" || !sess.holds) return;
      sessionExercises(sess, wks).forEach(e => {
        for (let i = 0; i < e.s; i++) {
          const v = +sess.holds[e.g + "-" + i];
          const k = normExercise(e.n);
          if (v > 0 && !(map[k] >= v)) map[k] = v;
        }
      });
    });
    return map;
  })();
  /* Ready for more (#v4.12.0): last time every prescribed set was done at the
     top weight for the full reps — the top of the range, where there is one. */
  const nextWeight = ex => {
    const last = lastFor(ex);
    if (!last || !(last.weight > 0) || ex.weight === null || parseRepsNum(ex.reps) == null
        || /\bsecs?\b/i.test(ex.name)) return null;
    const goal = Math.max(...(String(ex.reps).split("/")[0].match(/\d+/g) || [0]).map(Number));
    if (!goal || last.sets.length < (ex.sets || 1)) return null;
    return last.sets.every(x => x.kg === last.weight && x.reps >= goal) ? stepWeight(last.weight, 1) : null;
  };

  const [checked,   setChecked]    = useState(L.checked || {});
  const [weights,   setWeights]    = useState(L.weights || {});
  const [collapsed, setCollapsed]  = useState(() => L.collapsed ||
    Object.fromEntries((w.sections || []).map((s, i) => [i, !!s.collapsed]))
  );
  const [showTimer, setShowTimer]  = useState(false);
  const [showDone,  setShowDone]   = useState(false);
  const [note,      setNote]       = useState(L.note || "");
  const [active,    setActive]     = useState(true);
  const [elapsed]                  = useStopwatch(active, L.elapsed);

  // Auto rest timer (#5): persisted default duration; counts down after each set.
  const [restDur, setRestDur] = useState(() => {
    try { const v = localStorage.getItem("logit_v1_rest"); return v != null ? +v : 60; }
    catch (e) { return 60; }
  });
  const cycleRest = () => {
    const seq = [0, 30, 45, 60, 90, 120];
    const nv = seq[(seq.indexOf(restDur) + 1) % seq.length];
    setRestDur(nv);
    try { localStorage.setItem("logit_v1_rest", String(nv)); } catch (e) {}
    haptic(6);
  };
  const [restLeft, setRestLeft] = useState(0);
  // Manual rest: start a countdown now using the chosen length (falls back to 60s).
  const startRest = () => { setRestLeft(restDur > 0 ? restDur : 60); haptic(8); };
  const [repsLog,  setRepsLog]  = useState(L.repsLog || {});   // "gi-si" -> actual reps logged (#3)

  const [tried, setTried] = useState(L.tried || {});   // "gi-si" -> weight put there by "Try"

  /* ── Hold timer (#v4.13.0). One at a time; worked out from timestamps, so it
     is right again the moment the app comes back from the background. A 3s
     get-ready, a pip for each of the last 3s, then the set ticks itself. A
     plain hold keeps counting past the target until tapped; a per-side one
     runs side two after a 5s switch and logs the shorter side. */
  const [holds, setHolds] = useState(L.holds || {});   // "gi-si" -> seconds held
  const [clock, setClock] = useState(null);
  const clockRef = useRef(null); clockRef.current = clock;
  const pipRef = useRef("");
  const [, setTick] = useState(0);
  const holdDone = (key, secs, rest) => {
    setHolds(h => ({ ...h, [key]: Math.max(1, Math.round(secs)) }));
    setChecked(c => (c[key] ? c : { ...c, [key]: true }));
    if (rest != null && +rest > 0) setRestLeft(+rest);
  };
  useEffect(() => {
    if (!clock) { keepAwake(false); return; }
    keepAwake(true);
    const id = setInterval(() => {
      setTick(t => t + 1);
      const c = clockRef.current; if (!c) return;
      const now = Date.now(), el = (now - c.t0) / 1000;
      const pip = (tag, f, d) => { if (pipRef.current !== tag) { pipRef.current = tag; beep(f, d); } };
      if (el < 0) { pip(c.side + "r" + Math.ceil(-el), 520, 0.07); return; }
      if (c.over) { if (el > c.target + 180) setClock(null); return; }
      if (el < 1) pip(c.side + "go", 990, 0.2);
      const left = c.target - el;
      if (left > 0 && left <= 3) pip(c.side + "e" + Math.ceil(left), 660, 0.07);
      if (left <= 0) {
        beep(990, 0.5);
        if (c.each && c.side === 1) setClock({ ...c, side: 2, first: c.target, t0: now + 5000 });
        else if (c.each) { holdDone(c.key, Math.min(c.first, c.target), c.rest); setClock(null); }
        else { holdDone(c.key, c.target, c.rest); setClock({ ...c, over: true }); }
      }
    }, 200);
    return () => clearInterval(id);
  }, [!!clock]);
  useEffect(() => () => keepAwake(false), []);
  function tapHold(ex, key, kd) {
    const c = clockRef.current, now = Date.now();
    if (c && c.key === key) {
      const el = (now - c.t0) / 1000;
      if (c.over) setHolds(h => ({ ...h, [key]: Math.round(el) }));         // stopped after the target
      else if (el < 0 && c.side === 1) {}                                    // cancelled while getting ready
      else if (c.each && c.side === 1) { setClock({ ...c, side: 2, first: Math.max(1, el), t0: now + 5000 }); return; }
      else if (c.each) holdDone(key, Math.min(c.first, el > 0 ? el : c.first), ex.rest);
      else holdDone(key, el, ex.rest);                                       // stopped early: log what was held
      setClock(null); return;
    }
    haptic(10); beep(440, 0.01, 0.0001);                                     // a tap unlocks sound on iOS
    pipRef.current = "";
    setClock({ key, target: kd.secs || 30, each: kd.each || "", side: 1, first: null,
      t0: now + 3000, over: false, rest: ex.rest });
  }
  function holdPill(ex, key, kd, ac) {
    const c = clock && clock.key === key ? clock : null;
    const el = c ? (Date.now() - c.t0) / 1000 : 0;
    const tgt = kd.secs || 30;
    let tone = "idle", text = tgt + "s" + (kd.each ? " / " + kd.each : ""), pct = 0, lbl = "Start the " + tgt + " second timer";
    if (c && el < 0) { tone = "run"; text = (c.side === 2 ? "Switch " : "Ready ") + Math.ceil(-el); lbl = "Cancel"; }
    else if (c && c.over) { tone = "done"; text = clockOf(el) + " held"; pct = 1; lbl = "Stop the timer"; }
    else if (c) { tone = "run"; pct = Math.min(1, el / c.target);
      text = (kd.each ? (c.side === 1 ? "1st " : "2nd ") : "") + clockOf(el) + " / " + clockOf(c.target); lbl = "Stop the timer"; }
    else if (holds[key] != null) { tone = "done"; text = holds[key] + "s" + (kd.each ? " each" : " held"); lbl = "Time this set again"; }
    const col = tone === "done" ? C.sageDark : tone === "run" ? ac : C.inkMid;
    return (
      <button onClick={() => tapHold(ex, key, kd)} aria-label={lbl}
        style={{minWidth:108,height:34,display:"flex",alignItems:"center",justifyContent:"center",gap:6,
          padding:"0 10px",borderRadius:17,cursor:"pointer",fontFamily:FONT.ui,fontSize:13,fontWeight:700,
          fontVariantNumeric:"tabular-nums",color:col,
          border:"1px solid " + (tone === "done" ? C.sagePale : tone === "run" ? ac : C.line),
          background:tone === "done" ? C.sageFog
            : tone === "run" ? "linear-gradient(90deg," + ac + "2E " + pct * 100 + "%," + ac + "12 " + pct * 100 + "%)"
            : C.surfaceAlt}}>
        {tone === "idle" && <svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true"><path d="M0 0L9 5L0 10Z" fill={col} /></svg>}
        {tone === "run" && !(c && el < 0) && <span aria-hidden="true" style={{width:8,height:8,borderRadius:2,background:col}} />}
        {tone === "done" && <Ic n="check" sz={12} col={col} sw={2.5} />}
        {text}
      </button>
    );
  }

  // Keep the session safe as it goes; the clock alone is worth a write every 15s
  const finished = useRef(false);
  useEffect(() => {
    if (finished.current) return;
    const begun = Object.values(checked).some(Boolean) || Object.keys(weights).length > 0
      || Object.values(repsLog).some(Boolean) || addedEx.length > 0 || !!note.trim();
    if (!begun) { clearLive(); return; }
    storeJSON(LIVE_KEY, { workoutId, wk: w, date: startedOn, at: new Date().toISOString(),
      state: { removed, setsAdd, addedEx, orderOv, secOv, secOrder, checked, weights,
               repsLog, note, collapsed, elapsed, tried, holds } });
  }, [removed, setsAdd, addedEx, orderOv, secOv, secOrder, checked, weights, repsLog, note,
      collapsed, holds, Math.floor(elapsed / 15)]);

  // Snapshot the workout as it stands right now — including live add/remove/reorder,
  // added sets, and the weights actually used — as a new saveable workout (#saveas).
  function buildCurrentSections() {
    return sections.map(sec => ({
      title: sec.title,
      type: sec.type || "strength",
      rounds: sec.rounds || null,
      collapsed: !!sec.collapsed,
      exercises: sec.exercises.filter(e => !removed[e.gi]).map(ex => {
        const w1 = weights[ex.gi + "-0"];
        return {
          name: ex.name,
          sets: exSets(ex),
          reps: ex.reps != null ? ex.reps : "-",
          weight: ex.weight === null ? null
                : (w1 != null && w1 !== "" ? +w1 : (ex.weight != null ? +ex.weight : null)),
          rest: ex.rest != null ? ex.rest : null,
        };
      }),
    })).filter(s => s.exercises.length > 0);
  }
  function saveAsNewWorkout() {
    const secs = buildCurrentSections();
    if (!newName.trim() || !secs.length || !onSaveAsNew) return;
    onSaveAsNew({
      id: "custom_" + Date.now(),
      label: newName.trim(),
      emoji: w.emoji || "\uD83D\uDCAA",
      tag: "Custom",
      group: w.group || "full",
      hue: w.hue,
      sections: secs,
    });
    setSavedAs(true);
    setTimeout(() => { setSaveAs(false); setSavedAs(false); }, 1400);
  }
  const restActive = restLeft > 0;
  useEffect(() => {
    if (!restActive) return;
    const id = setInterval(() => setRestLeft(s => {
      if (s <= 1) { try { haptic([40, 60, 40]); } catch (e) {} return 0; }
      return s - 1;
    }), 1000);
    return () => clearInterval(id);
  }, [restActive]);
  // Toggle a set. On completion: default its reps box to target, and start a rest
  // countdown ONLY when this exercise has its own built-in Rest value. Otherwise no
  // automatic rest — the user starts one with the Rest button when they want it.
  function toggleSet(key, exRest, target) {
    const wasChecked = !!checked[key];
    setChecked(c => ({ ...c, [key]: !c[key] }));
    if (!wasChecked) {
      if (target != null) {
        setRepsLog(r => (r[key] === undefined || r[key] === "") ? { ...r, [key]: String(target) } : r);
      }
      if (exRest != null && +exRest > 0) setRestLeft(+exRest);
    }
  }

  const doneSets = allEx.reduce((a, e) =>
    a + Array.from({ length: exSets(e) }).filter((_, i) => checked[e.gi + "-" + i]).length, 0);
  const pct = totalSets > 0 ? doneSets / totalSets : 0;

  const stc = {
    warmup:C.sky, strength:w.hue, mobility:C.sage,
    core:w.hue, finish:C.terracotta, cooldown:C.inkMuted,
  };

  // The weight showing for a set (#perset): its own, else last time's, else the plan's
  const setWeight = (ex, i) => {
    const k = ex.gi + "-" + i;
    if (weights[k] !== undefined) return weights[k];
    const last = lastFor(ex);
    return last ? last.weight : (ex.weight || 0);
  };
  /* What gets logged. A set ticked at the weight already showing counts as lifted
     at that weight (#v4.12.0) — it used to be saved only if you had changed it. */
  const loggedWeights = (() => {
    const out = { ...weights };
    allEx.forEach(ex => {
      if (ex.weight === null) return;
      for (let i = 0; i < exSets(ex); i++) {
        const k = ex.gi + "-" + i, v = setWeight(ex, i);
        if (checked[k] && out[k] === undefined && +v > 0) out[k] = +v;
        if (!checked[k] && tried[k] !== undefined && tried[k] === out[k]) delete out[k];  // suggested, never lifted
      }
    });
    return out;
  })();
  // Heaviest weight logged across an exercise's sets (per-set model).
  const maxSetWeight = (ex) => {
    let mx = null;
    for (let i = 0; i < exSets(ex); i++) {
      const v = loggedWeights[ex.gi + "-" + i];
      if (v != null && v !== "" && (mx == null || +v > mx)) mx = +v;
    }
    return mx;
  };
  function handleSave() {
    finished.current = true;
    const pbs = {};
    allEx.forEach(ex => {
      const logged = maxSetWeight(ex);
      if (logged != null && ex.weight !== null && logged > ex.weight) {
        pbs[ex.name] = logged;
      }
    });
    onFinish({
      id:Date.now(), type:"workout", workoutId,
      label:w.label, date:startedOn,
      setsCompleted:doneSets, totalSets,
      durationSecs:elapsed, note, weights:loggedWeights, reps:repsLog, pbs,
      ...(Object.keys(holds).length ? { holds } : {}),
      ex: allEx.map(e => ({ g: e.gi, n: e.name, s: exSets(e),
        r: e.reps != null ? e.reps : "-", w: e.weight != null ? +e.weight : null })),
      addedExercises: addedEx.map(a => ({ name: a.name, si: a.si, gi: a.gi, sets: a.sets, reps: a.reps, weight: a.weight })),
      setsAdded: setsAdd,
    });
  }

  return (
    <div style={{display:"flex",flexDirection:"column",height:"100%",background:C.canvas}}>
      {showDone && (
        <CompletionScreen
          workout={w} elapsed={elapsed} done={doneSets} total={totalSets}
          pbs={(() => {
            const p = {};
            allEx.forEach(ex => {
              const lg = maxSetWeight(ex);
              if (lg != null && ex.weight !== null && lg > ex.weight) p[ex.name] = lg;
            });
            return p;
          })()}
          onDone={() => { setActive(false); handleSave(); }}
        />
      )}
      <RestTimer open={showTimer} onClose={() => setShowTimer(false)} />
      <ExercisePickerSheet open={picker !== null} onClose={() => setPicker(null)}
        onPick={addExerciseFromPicker} />

      <Sheet open={saveAs} onClose={() => setSaveAs(false)} title="Save as new workout">
        {savedAs ? (
          <div className="pi" style={{textAlign:"center",padding:"26px 0"}}>
            <div style={{margin:"0 auto 14px",width:66,height:66,borderRadius:22,background:C.sageFog,
              display:"flex",alignItems:"center",justifyContent:"center"}}>
              <Ic n="check" sz={31} col={C.sageDark} sw={2.6} />
            </div>
            <div style={{fontFamily:FONT.display,fontSize:24,color:C.sageDark}}>Workout saved</div>
            <div style={{fontSize:12,color:C.inkMuted,marginTop:6}}>
              You'll find it in Train, in the {(FOLDERS.find(f => f.id === (w.group || "full")) || {}).label} folder.
            </div>
          </div>
        ) : (
          <>
            <div style={{fontSize:12,color:C.inkMuted,lineHeight:1.5,marginTop:-8,marginBottom:14}}>
              Saves this workout exactly as it stands now — including any exercises you've
              added, removed or reordered, extra sets, and the weights you've used — as a new
              workout. Your original is left untouched.
            </div>
            <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Workout name"
              style={{width:"100%",background:C.surfaceAlt,border:"1px solid " + C.line,borderRadius:11,
                padding:"12px 13px",fontSize:17,color:C.ink,fontFamily:FONT.ui,outline:"none",
                boxSizing:"border-box",marginBottom:14}} />
            <button onClick={saveAsNewWorkout} disabled={!newName.trim()}
              style={{width:"100%",padding:"14px 0",border:"none",borderRadius:14,
                fontFamily:FONT.ui,fontSize:15,fontWeight:700,color:C.white,
                cursor:newName.trim() ? "pointer" : "default",
                background:newName.trim() ? C.sage : C.sageLight}}>
              Save workout
            </button>
          </>
        )}
      </Sheet>

      <div style={{background:C.surface,padding:"16px 20px 14px",
        borderBottom:"1px solid " + C.lineSoft,flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
          <button onClick={onBack} style={{background:C.surfaceAlt,border:"none",
            borderRadius:10,padding:"8px 10px",cursor:"pointer"}}>
            <Ic n="back" sz={18} col={C.inkMid} />
          </button>
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:FONT.display,fontSize:17,color:C.ink,lineHeight:1}}>
              {w.label}
            </div>
            <div style={{fontSize:11,color:C.inkMuted,marginTop:3}}>
              {fmtTime(elapsed)} elapsed
            </div>
          </div>
          <button onClick={() => setShowTimer(true)}
            style={{background:C.sageFog,border:"none",borderRadius:10,padding:"8px 10px",cursor:"pointer"}}>
            <Ic n="timer" sz={18} col={C.sage} />
          </button>
        </div>
        <div style={{background:C.surfaceAlt,borderRadius:100,height:6,overflow:"hidden"}}>
          <div style={{background:"linear-gradient(90deg," + C.sageLight + "," + w.hue + ")",
            height:"100%",borderRadius:100,width:(pct*100)+"%",
            transition:"width 0.5s"}} />
        </div>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:5}}>
          <span style={{fontSize:11,color:C.inkMuted}}>
            {doneSets} of {totalSets} sets · {Math.round(pct*100)}%
          </span>
          <div style={{display:"flex",alignItems:"center",gap:7}}>
            <button onClick={cycleRest} aria-label="Rest length"
              style={{background:"transparent",border:"1px solid " + C.line,
                borderRadius:100,padding:"3px 9px",cursor:"pointer",fontFamily:FONT.ui,
                fontSize:11,fontWeight:600,color:C.inkMuted}}>
              {restDur ? restDur + "s" : "off"}
            </button>
            <button onClick={startRest}
              style={{background:C.sage,border:"none",borderRadius:100,padding:"4px 12px",
                cursor:"pointer",fontFamily:FONT.ui,fontSize:11,fontWeight:700,color:C.white,
                display:"flex",alignItems:"center",gap:4}}>
              <Ic n="timer" sz={11} col={C.white} />
              Rest
            </button>
          </div>
        </div>
      </div>

      <div style={{flex:1,overflowY:"auto",padding:"14px 16px 0"}}>
        {sections.map((sec, di) => {
          const si = sec.si;                 // original index — keeps state keys stable
          const open = !collapsed[si];
          const ac = stc[sec.type] || w.hue;
          const vis = sec.exercises.filter(ex => !removed[ex.gi]);
          // Sections stay visible even when emptied, so you can add/swap exercises live.
          return (
            <div key={si} style={{marginBottom:8}}>
              <button onClick={() => setCollapsed(c => ({...c, [si]:!c[si]}))}
                style={{width:"100%",display:"flex",alignItems:"center",
                  justifyContent:"space-between",background:"none",border:"none",
                  cursor:"pointer",padding:"8px 4px",gap:8}}>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <div style={{width:3,height:16,borderRadius:2,background:ac}} />
                  <span style={{fontSize:12,fontWeight:600,color:C.inkMid,
                    textTransform:"uppercase",letterSpacing:"0.07em"}}>
                    {sec.title}
                  </span>
                  {sec.rounds && (
                    <Tag bg={C.sageFog} col={C.sage}>{sec.rounds}</Tag>
                  )}
                </div>
                <div style={{transform:"rotate(" + (open ? 180 : 0) + "deg)",transition:"transform 0.22s"}}>
                  <Ic n="chevron" sz={14} col={C.inkMuted} />
                </div>
              </button>
              {open && (<>{vis.map((ex, vi) => {
                const last = lastFor(ex);
                const next = nextWeight(ex);
                const canStep = next != null && Array.from({length:exSets(ex)})
                  .some((_, i) => !checked[ex.gi+"-"+i] && +setWeight(ex, i) < next);
                const allDone = Array.from({length:exSets(ex)}).every((_, i) => checked[ex.gi+"-"+i]);
                const setW = (si) => setWeight(ex, si);
                return (
                  <SwipeToDelete key={ex.gi} onDelete={() => removeExercise(ex.gi)}>
                  <Card style={{marginBottom:0,padding:"13px 14px",
                    border:"1px solid " + (allDone ? C.sagePale : C.lineSoft),
                    background:allDone ? C.sageFog : C.surface,
                    transition:"background 0.25s"}}>
                    <div style={{display:"flex",justifyContent:"space-between",
                      alignItems:"flex-start",marginBottom:11}}>
                      <div style={{flex:1,paddingRight:8}}>
                        <div style={{fontSize:13,fontWeight:600,
                          color:allDone ? C.sageDark : C.ink,
                          display:"flex",alignItems:"center",gap:5}}>
                          {allDone && <Ic n="check" sz={12} col={C.sageDark} sw={2.5} />}
                          {ex.name}
                        </div>
                        <div style={{fontSize:11,color:C.inkMuted,marginTop:2,
                          display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                          <TargetText reps={ex.reps} />
                          {bestHolds[normExercise(ex.name)] && isTimeKind(exKind(ex.reps).kind) && (
                            <span style={{color:C.inkSoft}}>{"\u00B7"} best {bestHolds[normExercise(ex.name)]}s</span>
                          )}
                          {last && ex.weight !== null && (
                            <span style={{color:C.inkSoft}}>
                              {"\u00B7"} last {last.weight}kg
                            </span>
                          )}
                          {canStep && (
                            <button onClick={() => {
                                haptic(10);
                                const up = {};
                                for (let i = 0; i < exSets(ex); i++) {
                                  if (!checked[ex.gi + "-" + i]) up[ex.gi + "-" + i] = next;
                                }
                                setWeights(ws => ({ ...ws, ...up }));
                                setTried(t => ({ ...t, ...up }));
                              }}
                              aria-label={"Use " + next + " kilograms for " + ex.name}
                              style={{background:C.sageFog,border:"1px solid " + C.sagePale,
                                borderRadius:100,padding:"4px 10px",cursor:"pointer",
                                fontFamily:FONT.ui,fontSize:11,fontWeight:700,color:C.sageDark}}>
                              {"\u2191"} Try {next}kg
                            </button>
                          )}
                        </div>
                      </div>
                      <div style={{display:"flex",gap:1,flexShrink:0}}>
                        {(() => {
                          const whole  = isSelfTitled(sec);   // moving this moves its heading too
                          const upOff   = whole ? di === 0
                                                : (vi === 0 && di === 0);
                          const downOff = whole ? di === sections.length - 1
                                                : (vi === vis.length - 1 && di === sections.length - 1);
                          return (<>
                            <button onClick={() => moveEx(di, ex.gi, -1)} aria-label="Move up"
                              disabled={upOff}
                              style={{background:"none",border:"none",padding:"3px 6px",
                                cursor:upOff ? "default" : "pointer",fontSize:15,lineHeight:1,
                                color:upOff ? C.line : C.inkSoft}}>{"\u2191"}</button>
                            <button onClick={() => moveEx(di, ex.gi, 1)} aria-label="Move down"
                              disabled={downOff}
                              style={{background:"none",border:"none",padding:"3px 6px",
                                cursor:downOff ? "default" : "pointer",fontSize:15,
                                lineHeight:1,color:downOff ? C.line : C.inkSoft}}>{"\u2193"}</button>
                          </>);
                        })()}
                      </div>
                    </div>
                    <div style={{display:"flex",flexDirection:"column",gap:6}}>
                      {Array.from({length:exSets(ex)}).map((_, si2) => {
                        const key = ex.gi + "-" + si2;
                        const kd = exKind(ex.reps);
                        const isTimed = isTimeKind(kd.kind);
                        const target = isTimed ? null : parseRepsNum(ex.reps);
                        const sw = setW(si2);
                        return (
                          <div key={si2} style={{display:"flex",alignItems:"center",gap:8,
                            padding:"2px 0"}}>
                            <span style={{width:38,fontSize:11,fontWeight:600,color:C.inkMuted,
                              flexShrink:0}}>Set {si2+1}</span>
                            {ex.weight !== null && (
                              <div style={{display:"flex",alignItems:"center",gap:5,
                                background:C.surfaceAlt,borderRadius:9,padding:"4px 8px"}}>
                                <button onClick={() => setWeights(ws => ({...ws,[key]:stepWeight(sw,-1)}))}
                                  aria-label="Less weight"
                                  style={{background:"none",border:"none",cursor:"pointer",
                                    color:C.inkSoft,fontSize:17,lineHeight:1,padding:0}}>-</button>
                                <span style={{fontSize:15,fontWeight:700,color:w.hue,
                                  minWidth:34,textAlign:"center"}}>{sw}</span>
                                <button onClick={() => setWeights(ws => ({...ws,[key]:stepWeight(sw,1)}))}
                                  aria-label="More weight"
                                  style={{background:"none",border:"none",cursor:"pointer",
                                    color:C.inkSoft,fontSize:17,lineHeight:1,padding:0}}>+</button>
                                <span style={{fontSize:11,color:C.inkMuted}}>kg</span>
                              </div>
                            )}
                            {isTimed && holdPill(ex, key, kd, ac)}
                            {kd.kind !== "time" && (
                              <input value={repsLog[key] != null ? repsLog[key] : ""}
                                placeholder={target != null ? String(target) : kd.kind === "timeReps" ? "#" : "reps"} inputMode="numeric"
                                aria-label={"Reps, set " + (si2+1)}
                                onFocus={e => e.target.select()}
                                onChange={e => {
                                  const v = e.target.value.replace(/[^0-9]/g, "");
                                  setRepsLog(r => ({ ...r, [key]: v }));
                                }}
                                style={{width:46,textAlign:"center",fontSize:17,fontWeight:700,
                                  border:"1px solid " + (checked[key] ? ac : C.line),borderRadius:8,
                                  padding:"5px 0",background:checked[key] ? ac + "18" : C.surfaceAlt,
                                  color:checked[key] ? ac : C.inkMid,fontFamily:FONT.ui,outline:"none",
                                  MozAppearance:"textfield"}} />
                            )}
                            {kd.kind !== "time" && <span style={{fontSize:11,color:C.inkMuted}}>{kd.kind === "timeReps" ? "done" : "reps"}</span>}
                            <div style={{marginLeft:"auto"}}>
                              <SetBtn num={si2+1} done={!!checked[key]} hue={ac}
                                onClick={() => toggleSet(key, ex.rest, isTimed ? null : target)} />
                            </div>
                          </div>
                        );
                      })}
                      <div style={{display:"flex",alignItems:"center",gap:14,paddingLeft:38,marginTop:1}}>
                        <button onClick={() => addSetToEx(ex.gi)}
                          style={{background:"none",border:"none",cursor:"pointer",color:C.sage,
                            fontSize:12,fontWeight:700,fontFamily:FONT.ui,padding:"2px 0"}}>
                          + Add set
                        </button>
                        {exSets(ex) > 1 && (
                          <button onClick={() => removeAddedSet(ex.gi, exSets(ex))}
                            style={{background:"none",border:"none",cursor:"pointer",color:C.inkMuted,
                              fontSize:12,fontWeight:600,fontFamily:FONT.ui,padding:"2px 0"}}>
                            {"\u2212"} Remove set
                          </button>
                        )}
                      </div>
                    </div>
                  </Card>
                  </SwipeToDelete>
                );
              })}
              <button onClick={() => { haptic(8); setPicker(si); }}
                style={{width:"100%",background:"none",border:"1px dashed " + C.line,
                  borderRadius:12,padding:"10px",cursor:"pointer",color:C.sage,fontSize:13,
                  fontWeight:700,fontFamily:FONT.ui,marginTop:2}}>
                + Add exercise
              </button>
              </>)}
            </div>
          );
        })}

        <Card style={{margin:"4px 0 12px",padding:"13px 14px"}}>
          <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,
            textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:7,
            display:"flex",alignItems:"center",gap:5}}>
            <Ic n="note" sz={12} col={C.inkSoft} />
            Session Note
          </div>
          <textarea value={note} onChange={e => setNote(e.target.value)}
            placeholder="How did it feel?"
            style={{width:"100%",background:"none",border:"none",color:C.ink,
              fontSize:17,resize:"none",minHeight:52,outline:"none",
              fontFamily:FONT.ui,lineHeight:1.5}} />
        </Card>

        {onSaveAsNew && (
          <button onClick={() => { haptic(8); setNewName(w.label + " (my version)"); setSaveAs(true); }}
            style={{width:"100%",margin:"0 0 10px",background:"none",
              border:"1px solid " + C.line,borderRadius:14,padding:"12px",
              fontFamily:FONT.ui,fontSize:13,fontWeight:600,color:C.sageDark,cursor:"pointer",
              display:"flex",alignItems:"center",justifyContent:"center",gap:7}}>
            <Ic n="copy" sz={14} col={C.sageDark} />
            Save as new workout
          </button>
        )}

        <button onClick={() => { setActive(false); setShowDone(true); }}
          style={{width:"100%",margin:"0 0 32px",
            background:"linear-gradient(135deg," + C.sage + "," + C.sageDeep + ")",
            color:C.white,border:"none",borderRadius:16,padding:"16px",
            fontFamily:FONT.display,fontSize:17,cursor:"pointer",
            boxShadow:"0 6px 20px " + C.sage + "55"}}>
          Finish Workout
        </button>
      </div>

      {/* Auto-rest countdown pill (#5) */}
      {restActive && (
        <div style={{position:"fixed",left:0,right:0,bottom:0,zIndex:120,
          display:"flex",justifyContent:"center",pointerEvents:"none",
          paddingBottom:"calc(18px + env(safe-area-inset-bottom))"}}>
          <div style={{maxWidth:430,width:"100%",margin:"0 16px",pointerEvents:"auto",
            background:C.sageDark,color:C.white,borderRadius:14,
            padding:"10px 12px 10px 16px",display:"flex",alignItems:"center",
            justifyContent:"space-between",gap:10,boxShadow:"0 8px 24px rgba(0,0,0,0.25)"}}>
            <div style={{display:"flex",alignItems:"center",gap:10}}>
              <Ic n="timer" sz={17} col={C.white} />
              <span style={{fontFamily:FONT.display,fontSize:20,lineHeight:1,minWidth:42}}>
                {fmtTime(restLeft)}
              </span>
              <span style={{fontSize:11,opacity:0.85}}>rest</span>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <button onClick={() => setRestLeft(s => s + 15)}
                style={{background:"rgba(255,255,255,0.16)",color:C.white,border:"none",
                  borderRadius:9,padding:"7px 11px",fontSize:12,fontWeight:700,cursor:"pointer",
                  fontFamily:FONT.ui}}>
                +15s
              </button>
              <button onClick={() => setRestLeft(0)}
                style={{background:C.white,color:C.sageDark,border:"none",
                  borderRadius:9,padding:"7px 13px",fontSize:12,fontWeight:700,cursor:"pointer",
                  fontFamily:FONT.ui}}>
                Skip
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


/* ============================================================
   WORKOUT SCREENSHOTS (#v4.21.0)
   A screenshot of a workout in Apple's Fitness app (or Strava, or similar)
   is read on the phone by Tesseract, the open-source text reader, and the
   text turned into a session. Nothing is uploaded: the reader is fetched
   once from jsDelivr (about 5 MB) into the "cadence-ocr" cache, and works
   offline after that. iOS gives a web app no text recognition of its own.
   Pasted text (Live Text → Copy in Photos) goes through the same parser, so
   it is also the fallback when the reader can't be fetched.
============================================================ */
const OCR_FILES = {
  lib:    "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js",
  worker: "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js",
  core:   "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core-simd-lstm.wasm.js",
  core0:  "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core-lstm.wasm.js",
  lang:   "https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int",
};
const OCR_CACHE = "cadence-ocr";
const MONTHS = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
// Words on these screens that are never the workout's name
const OCR_NOT_TITLE = /^(summary|workout details?|fitness\+?|sharing|workout|effort|add effort|heart rate|splits|route|activity|map|kudos|results|stats|analysis|segments|today|yesterday)$/i;
const OCR_LABELS = [
  ["duration", /\b(workout time|moving time|elapsed time|total time|duration)\b/i],
  ["active",   /\bactive (calories|kilocalories|energy)\b/i],
  ["total",    /\btotal (calories|kilocalories|energy)\b/i],
  ["hr",       /\bav(?:g|erage)\.? heart rate\b|\bavg hr\b/i],
  ["distance", /\bdistance\b/i],
  ["calories", /\bcalories\b/i],
  ["pace",     /\bav(?:g|erage)\.? pace\b|\bpace\b/i],
  ["elev",     /\belev(?:ation)?(?: gain)?\b/i],
  ["cadence",  /\bav(?:g|erage)\.? cadence\b/i],
  ["speed",    /\bav(?:g|erage)\.? speed\b/i],
];
// Words that make a line a workout's name rather than a place or a heading
const OCR_SPORT = /\b(run|running|walk|walking|hike|hiking|cycl\w*|ride|bike|swim\w*|ski\w*|snowboard\w*|row\w*|yoga|pilates|strength|training|hiit|interval\w*|core|cooldown|dance|elliptical|stair\w*|climb\w*|skat\w*|surf\w*|paddl\w*|kayak\w*|tennis|golf|squash|badminton|padel|football|soccer|basketball|rugby|cricket|hockey|boxing|kickboxing|martial|barre|tai chi|flexibility|cardio|workout|activity)\b/i;
// One value as it appears on screen: a clock time, or a number with a unit
const OCR_VALUE = /(\d{1,2}:\d{2}:\d{2}|\d{1,3}:\d{2}(?!\d)|\d{1,2}'\d{1,2}"?(?:\s*\/\s*(?:km|mi))?|\d[\d,]*(?:\.\d+)?\s*(?:kcal|cal|bpm|km\/h|kph|mph|km|mi|spm|ft|m|w)?)(?![a-z])/gi;

function ocrNum(s) { const n = parseFloat(String(s).replace(/,/g, "")); return isNaN(n) ? null : n; }
function ocrSecs(s) {
  const p = String(s).split(":").map(Number);
  if (p.some(isNaN)) return null;
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
}
function ocrDistance(s) {
  const m = /(\d[\d,]*(?:\.\d+)?)\s*(km|mi|m)\b/i.exec(String(s).replace(/(\d)\s*[kK]\s*[mM]+/, "$1km"));
  if (!m) return null;
  const v = ocrNum(m[1]), u = m[2].toLowerCase();
  if (v == null) return null;
  return u === "km" ? v : u === "mi" ? +(v * 1.60934).toFixed(3) : v / 1000;   // metres: pool swims
}

/* Text (OCR'd or pasted) → { title, date, start, durSecs, km, kcal, kcalTotal, hr }.
   `today` resolves "Today" / "Yesterday" and years the screen leaves out. */
function parseWorkoutText(text, today) {
  const raw = String(text || "").replace(/[–—−]/g, "-").replace(/[|]/g, " ").replace(/\u00A0/g, " ");
  const lines = raw.split(/\r?\n/).map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const out = { title: null, date: null, start: null, durSecs: null, km: null, kcal: null, kcalTotal: null, hr: null };
  const ref = today || todayISO();

  // Date and start time: "23 December 2026, 10:45-11:45", "Tue 23 Dec", "Today, 10:45"
  let dateLine = -1;
  lines.forEach((l, i) => {
    if (out.date) return;
    const m = /(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s*(\d{4})?/.exec(l)
           || /([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?/.exec(l);
    let iso = null;
    if (m) {
      const first = /^\d/.test(m[1]);
      const day = +(first ? m[1] : m[2]), mon = MONTHS.indexOf((first ? m[2] : m[1]).slice(0, 3).toLowerCase());
      if (mon >= 0 && day >= 1 && day <= 31) {
        let y = m[3] ? +m[3] : +ref.slice(0, 4);
        iso = y + "-" + pad2(mon + 1) + "-" + pad2(day);
        if (!m[3] && iso > ref) iso = (y - 1) + iso.slice(4);      // "23 Dec" seen in January
      }
    } else if (/\btoday\b/i.test(l)) iso = ref;
    else if (/\byesterday\b/i.test(l)) iso = localISO(new Date(new Date(ref + "T12:00:00").getTime() - 86400000));
    if (iso) {
      out.date = iso; dateLine = i;
      const t = /(\d{1,2}):(\d{2})\s*(?:-\s*(\d{1,2}):(\d{2}))?/.exec(l);
      if (t) {
        out.start = pad2(+t[1]) + ":" + t[2];
        if (t[3] != null) {
          let d = (+t[3] * 60 + +t[4]) - (+t[1] * 60 + +t[2]);
          if (d <= 0) d += 1440;
          out.rangeSecs = d * 60;
        }
      }
    }
  });

  // Labels on one line, their values on the next (Fitness); or "Label value" on one line
  const found = {};
  const put = (k, v) => { if (found[k] == null && v != null && String(v).trim()) found[k] = String(v).trim(); };
  const labelsIn = l => {
    const hits = [];
    OCR_LABELS.forEach(([k, re]) => {
      const m = re.exec(l);
      if (!m) return;
      if (k === "calories" && /active|total/i.test(l.slice(Math.max(0, m.index - 8), m.index))) return;
      if (k === "pace" && hits.some(h => h.k === "pace")) return;
      if (hits.some(h => m.index >= h.at && m.index < h.end)) return;
      hits.push({ k, at: m.index, end: m.index + m[0].length });
    });
    return hits.sort((x, y) => x.at - y.at);
  };
  const valuesIn = l => (l.match(OCR_VALUE) || []).filter(v => /\d/.test(v));
  for (let i = 0; i < lines.length; i++) {
    let hits = labelsIn(lines[i]);
    if (!hits.length) continue;
    const rest = lines[i].slice(hits[hits.length - 1].end);
    if (hits.length === 1 && valuesIn(rest).length) { put(hits[0].k, valuesIn(rest)[0]); continue; }
    /* Labels on one or more lines, then their values on the lines after —
       Fitness puts two of each side by side; Live Text copies them one per line */
    let j = i + 1;
    while (j < lines.length && labelsIn(lines[j]).length && !valuesIn(lines[j]).length) hits = hits.concat(labelsIn(lines[j++]));
    let vals = [];
    while (j < lines.length && vals.length < hits.length && !labelsIn(lines[j]).length && valuesIn(lines[j]).length) vals = vals.concat(valuesIn(lines[j++]));
    i = Math.max(i, j - 1);
    if (vals.length === hits.length) hits.forEach((h, k) => put(h.k, vals[k]));
    else if (vals.length) {
      // Unequal counts: give each label the first value of a fitting shape
      const pool = vals.slice();
      hits.forEach(h => {
        const want = h.k === "duration" ? /:/ : h.k === "hr" ? /bpm/i
          : (h.k === "active" || h.k === "total" || h.k === "calories") ? /cal/i
          : h.k === "distance" ? /\d\s*(km|mi|m)\b/i : null;
        const at = want ? pool.findIndex(v => want.test(v)) : -1;
        if (at >= 0) put(h.k, pool.splice(at, 1)[0]);
      });
    }
  }

  if (found.duration) out.durSecs = ocrSecs((/\d+(?::\d{2}){1,2}/.exec(found.duration) || [])[0] || "");
  if (found.distance) out.km = ocrDistance(found.distance);
  if (found.active || found.calories) out.kcal = ocrNum((/\d[\d,]*/.exec(found.active || found.calories) || [])[0]);
  if (found.total) out.kcalTotal = ocrNum((/\d[\d,]*/.exec(found.total) || [])[0]);
  if (found.hr) out.hr = ocrNum((/\d{2,3}/.exec(found.hr) || [])[0]);

  // Fallbacks when a label was misread: first value of each shape anywhere
  const all = raw;
  if (out.kcal == null) { const m = /(\d[\d,]*)\s*k?cal\b/i.exec(all); if (m) out.kcal = ocrNum(m[1]); }
  if (out.hr == null)   { const m = /(\d{2,3})\s*bpm\b/i.exec(all);  if (m) out.hr = +m[1]; }
  if (out.km == null)   out.km = ocrDistance(lines.find(l => /\d\s*[kK]\s*[mM]|\d\s*mi\b/.test(l)) || "");
  if (out.durSecs == null) {
    const m = lines.filter((l, i) => i !== dateLine).join(" ").match(/\b\d{1,2}:\d{2}:\d{2}\b/);
    if (m) out.durSecs = ocrSecs(m[0]);
    else if (out.rangeSecs) out.durSecs = out.rangeSecs;
  }

  /* The workout's name: the plain line nearest above the date (or the first
     label), preferring one that names a sport. Fitness shows the place above
     the name ("Farnham, England" / "Outdoor Walk"), so lines with a comma and
     anything further up only count when nothing better is found (#v4.23.1). */
  const firstLabel = lines.findIndex(l => OCR_LABELS.some(([, re]) => re.test(l)));
  const stop = dateLine >= 0 ? dateLine : firstLabel >= 0 ? firstLabel : lines.length;
  const cands = [];
  for (let i = stop - 1; i >= 0; i--) {
    if (/^\d/.test(lines[i]) || /\d\s*(km|mi)\b/i.test(lines[i])) continue;
    const l = lines[i].replace(/[^A-Za-z +&'-]/g, "").replace(/\s+/g, " ").trim();
    if (l.length < 3 || !/[a-z]{2}/.test(l) || OCR_NOT_TITLE.test(l) || l.split(" ").length > 5) continue;
    cands.push({ l, comma: lines[i].includes(","), sport: OCR_SPORT.test(l) });
  }
  const best = cands.find(c => c.sport) || cands.find(c => !c.comma) || cands[0];
  if (best) out.title = best.l.replace(/\b([a-z])/g, (m, c, at) => (at === 0 || best.l[at - 1] === " ") ? c.toUpperCase() : c);
  delete out.rangeSecs;
  return out;
}

// Fill the gaps in one reading of a screenshot from a second one
function mergeParsed(a, b) {
  const out = { ...a };
  Object.keys(b).forEach(k => { if (out[k] == null && b[k] != null) out[k] = b[k]; });
  if (out.kcal != null && out.kcal < 20 && b.kcal >= 20) out.kcal = b.kcal;      // "392" misread as "2"
  if (a.title && !OCR_SPORT.test(a.title) && b.title && OCR_SPORT.test(b.title)) out.title = b.title;
  return out;
}

/* A parsed screenshot → a session, shaped exactly as a Health import would
   shape the same workout (so the next import recognises and replaces it). */
function screenshotSession(p, hint) {
  const title = (p.title || "").trim();
  const camel = title.replace(/\b(\w)/g, c => c.toUpperCase()).replace(/\s+/g, "");
  let kind = title ? healthTypeToKind(camel) : "workout";
  if (kind === "workout") {
    if (/\brun\b|jog/i.test(title)) kind = "run";           // Fitness: "Outdoor Run", "Pool Swim"…
    else if (/swim/i.test(title)) kind = "swim";
    else if (/\bwalk|\bhike/i.test(title)) kind = "walk";
    else if (/\bride\b|bike|cycle/i.test(title)) kind = "cycle";
    else if (!title && hint) kind = hint;
  }
  const s = kindToSession(kind, { date: p.date, distance: p.km, durationMin: p.durSecs ? p.durSecs / 60 : null,
    calories: p.kcal != null ? p.kcal : p.kcalTotal, avgHR: p.hr }, 0);
  const pretty = title || (kind.charAt(0).toUpperCase() + kind.slice(1));
  if (kind === "cycle") s.label = (p.km ? (+p.km).toFixed(2) + "km " : "") + "cycle";
  if (kind === "swim")  s.label = (p.km ? (+p.km).toFixed(2) + "km " : "") + "swim";
  if (/interval|hiit/i.test(title)) s.hiit = true;
  if (kind === "core") s.label = pretty;
  if (kind === "strength" && !s.hiit) s.label = pretty.replace(/\s*Training$/i, "") + " workout";
  if (s.hiit) s.label = "HIIT workout";
  /* Any other sport is filed the way the Other form files it — type "other",
     "3.00km Downhill Skiing" — so its card shows time and distance. The
     duplicate check treats "other" and Health's "Skiing workout" as one kind,
     so the Health import still replaces it later. */
  if (kind === "workout") {
    s.type = "other";
    s.label = (p.km ? (+p.km).toFixed(2) + "km " : "") + pretty;
  }
  if (kind === "run" || kind === "walk") s.pace = p.km && s.duration ? calcPace(p.km, s.duration) : null;
  s.id = Date.now();
  s.note = "From a screenshot";
  if (title) s.healthType = title;
  if (p.start) s.startClock = p.start;
  return s;
}

/* The text reader, fetched once and kept in the "cadence-ocr" cache. The
   library, its worker and the wasm core are joined into one same-origin blob
   so nothing is loaded from a cross-origin worker script (which browsers
   refuse) and nothing depends on the service worker seeing a worker's
   requests. The language data is cached by the reader itself (IndexedDB). */
let ocrWorkerP = null;
async function ocrCachedText(url) {
  let c = null;
  try { c = await caches.open(OCR_CACHE); } catch (e) { /* private mode: no Cache API */ }
  let r = c ? await c.match(url) : null;
  if (!r) {
    r = await fetch(url, { mode: "cors" });
    if (!r.ok) throw new Error("Download failed (" + r.status + ")");
    if (c) { try { await c.put(url, r.clone()); } catch (e) { /* storage full: still usable now */ } }
  }
  return r.text();
}
function wasmSimd() {
  try {
    return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));
  } catch (e) { return false; }
}
async function ocrIsCached() {
  try { const c = await caches.open(OCR_CACHE); return !!(await c.match(OCR_FILES.worker)); }
  catch (e) { return false; }
}
function ocrWorker(onStatus) {
  if (ocrWorkerP) return ocrWorkerP;
  ocrWorkerP = (async () => {
    const [lib, wk, core] = await Promise.all([
      ocrCachedText(OCR_FILES.lib), ocrCachedText(OCR_FILES.worker),
      ocrCachedText(wasmSimd() ? OCR_FILES.core : OCR_FILES.core0)]);
    if (!window.Tesseract) {
      await new Promise((res, rej) => {
        const el = document.createElement("script");
        el.src = URL.createObjectURL(new Blob([lib], { type: "application/javascript" }));
        el.onload = res; el.onerror = () => rej(new Error("Text reader failed to load"));
        document.head.appendChild(el);
      });
    }
    const workerPath = URL.createObjectURL(new Blob([core, "\n;\n", wk], { type: "application/javascript" }));
    return window.Tesseract.createWorker("eng", 1, {
      workerPath, corePath: OCR_FILES.core, langPath: OCR_FILES.lang, workerBlobURL: true,
      logger: m => {
        if (!onStatus.current) return;
        if (/language/i.test(m.status)) onStatus.current("Getting the English text model ready", m.progress);
        else if (/recogni/i.test(m.status)) onStatus.current("Reading the screenshot", m.progress);
      },
    });
  })();
  ocrWorkerP.catch(() => { ocrWorkerP = null; });
  return ocrWorkerP;
}
function ocrRelease() {
  const p = ocrWorkerP; ocrWorkerP = null;
  if (p) p.then(w => w.terminate()).catch(() => {});
}
/* The sheet: pick one or more screenshots → each is read in turn → check the
   list → save them all (#v4.23.0: several at once, for the same or different
   days). Each screenshot keeps its own date; one without a date takes the
   day that was tapped. `hint` is the kind the person started from (run,
   walk, cycle…), used only when a screenshot doesn't say. `existing` is the
   session list, to flag a workout that's already logged. */
let shotSeq = 0;
function shotForm(p, day, hint) {
  const swim = /swim/i.test(p.title || "") || hint === "swim";
  const d = p.durSecs;
  return {
    title: p.title || "", date: p.date || day || todayISO(), start: p.start || null,
    dur: d ? (d >= 3600 ? Math.floor(d / 3600) + ":" + pad2(Math.floor(d % 3600 / 60)) : String(Math.floor(d / 60))) + ":" + pad2(d % 60) : "",
    dist: p.km != null ? String(+(swim ? p.km : distOut(p.km)).toFixed(2)) : "",
    kcal: p.kcal != null ? String(p.kcal) : p.kcalTotal != null ? String(p.kcalTotal) : "",
    hr: p.hr != null ? String(p.hr) : "", swim, noDate: !p.date, otherDay: !!p.date && p.date !== day,
  };
}
function shotParsed(f) {
  return { title: f.title.trim(), date: f.date, start: f.start,
    durSecs: f.dur ? durToSeconds(f.dur) : null,
    km: +f.dist ? (f.swim ? +f.dist : distIn(+f.dist)) : null,
    kcal: f.kcal !== "" ? +f.kcal : null, hr: f.hr !== "" ? +f.hr : null };
}
const shotReady = f => !!(f && f.date && ((f.dur && durToSeconds(f.dur)) || +f.dist));
// Same workout? Same day and kind, time within 2% and distance within 1.5% (where both have them)
function sameWorkout(a, b) {
  if (!a || !b || a.date !== b.date || sessionKindOf(a) !== sessionKindOf(b)) return false;
  const ta = durToSeconds(a.duration), tb = durToSeconds(b.duration);
  const timeOk = ta && tb ? Math.abs(ta - tb) <= 0.02 * Math.max(ta, tb) : null;
  const distOk = a.distance && b.distance ? Math.abs(a.distance - b.distance) <= 0.015 * Math.max(a.distance, b.distance) : null;
  if (timeOk == null && distOk == null) return false;
  return timeOk !== false && distOk !== false;      // every figure both have must agree
}
function ScreenshotLogSheet({ open, onClose, day, hint, onSave, existing }) {
  const [phase, setPhase]   = useState("pick");       // pick | reading | review | paste
  const [items, setItems]   = useState([]);         // {id, preview, f, err, include, open}
  const [status, setStatus] = useState({ msg: "", p: 0, n: 0, of: 0 });
  const [cached, setCached] = useState(true);
  const [err, setErr]       = useState(null);
  const [paste, setPaste]   = useState("");
  const fileRef = useRef(null);
  const statusRef = useRef(null);
  const busy = useRef(false);
  statusRef.current = (msg, p) => setStatus(s => ({ ...s, msg, p: p || 0 }));

  useEffect(() => {
    if (open) { setPhase("pick"); setItems([]); setErr(null); setPaste(""); ocrIsCached().then(setCached); }
    else ocrRelease();
  }, [open]);

  const dayOf = day || todayISO();
  // Flag repeats: one already in Cadence, or the same workout twice in this batch
  function flagged(list) {
    return list.map((it, i) => {
      if (!it.f || it.err) return it;
      const s = screenshotSession(shotParsed(it.f), hint);
      const dupLogged = (existing || []).some(x => sameWorkout(x, s));
      const dupBatch = list.slice(0, i).some(o => o.f && !o.err && sameWorkout(screenshotSession(shotParsed(o.f), hint), s));
      const why = dupLogged ? "Already in Cadence" : dupBatch ? "Same workout as another screenshot" : null;
      return it.why === undefined || it.autoWhy !== why
        ? { ...it, why, autoWhy: why, include: why ? false : it.include !== false } : it;
    });
  }
  function addParsed(list, p, preview) {
    const it = { id: ++shotSeq, preview, include: true, open: false };
    if (p.durSecs == null && p.kcal == null && p.km == null) {
      return [...list, { ...it, f: shotForm({}, dayOf, hint), err: "Couldn't find workout figures in this one", include: false, open: true }];
    }
    return [...list, { ...it, f: shotForm(p, dayOf, hint) }];
  }
  async function readFiles(files) {
    files = [...(files || [])].filter(Boolean);
    if (!files.length || busy.current) return;
    busy.current = true; setErr(null); setPhase("reading");
    let list = items;
    try {
      setStatus({ msg: cached ? "Reading" : "Downloading the text reader (first time only, about 5 MB)", p: 0, n: 1, of: files.length });
      const w = await ocrWorker(statusRef);
      setCached(true);
      for (let i = 0; i < files.length; i++) {
        setStatus({ msg: "Reading", p: 0, n: i + 1, of: files.length });
        const preview = URL.createObjectURL(files[i]);
        try {
          // Tesseract.js reads as one block by default; if a figure is missing,
          // a second read with automatic layout often finds it (#v4.23.1)
          await w.setParameters({ tessedit_pageseg_mode: "6" });
          const { data } = await w.recognize(files[i]);   // as it is — see the note on ocrWorker
          let p = parseWorkoutText(data.text, dayOf);
          if ([p.durSecs, p.kcal, p.hr, p.km].some(v => v == null)) {
            await w.setParameters({ tessedit_pageseg_mode: "3" });
            p = mergeParsed(p, parseWorkoutText((await w.recognize(files[i])).data.text, dayOf));
          }
          list = addParsed(list, p, preview);
        } catch (e) {
          list = [...list, { id: ++shotSeq, preview, f: shotForm({}, dayOf, hint), include: false, open: true,
            err: "Couldn't read this one" }];
        }
      }
      setItems(flagged(list)); setPhase("review");
    } catch (e) {
      setErr((navigator.onLine === false && !cached)
        ? "The text reader needs the internet the first time. Paste the text instead, or try again once you're online."
        : "Couldn't start the text reader (" + (e && e.message || "error") + "). Paste the text instead:");
      setPhase("paste");
    } finally { busy.current = false; }
  }
  function usePaste() {
    const list = flagged(addParsed(items, parseWorkoutText(paste, dayOf), null));
    setItems(list); setPaste(""); setErr(null); setPhase("review");
  }
  const updItem = (id, ch) => setItems(l => flagged(l.map(it => it.id === id ? { ...it, ...ch } : it)));
  const updF = (id, k, v) => setItems(l => flagged(l.map(it => it.id === id
    ? { ...it, f: { ...it.f, [k]: v, ...(k === "date" ? { otherDay: false, noDate: false } : {}) } } : it)));
  const chosen = items.filter(it => it.include && shotReady(it.f));
  const kindOf = t => actCfg(screenshotSession({ title: t, date: "2000-01-01" }, hint)).label;
  const pick = () => fileRef.current && fileRef.current.click();
  function saveAll() {
    if (!chosen.length) return;
    haptic([10, 30, 12]);
    const base = Date.now();
    onSave(chosen.map((it, i) => ({ ...screenshotSession(shotParsed(it.f), hint), id: base + i })));
  }

  return (
    <Sheet open={open} onClose={onClose} title={items.length > 1 ? "Add " + items.length + " workouts" : "Add from a screenshot"}>
      <input ref={fileRef} type="file" accept="image/*" multiple style={{display:"none"}}
        onChange={e => { const fl = e.target.files ? [...e.target.files] : []; e.target.value = ""; readFiles(fl); }} />

      {phase === "pick" && (
        <div>
          <div style={{fontSize:13,color:C.inkMid,lineHeight:1.55,marginBottom:14}}>
            Pick one or more screenshots of workout summaries, from Apple Fitness, Strava or similar. They can be from
            different days. Each is read on this phone and filled in for you to check.
          </div>
          <Btn label="Choose screenshots" primary full icon="plus" onClick={() => { haptic(8); pick(); }} />
          {!cached && (
            <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginTop:10,textAlign:"center"}}>
              The first time, the text reader downloads (about 5 MB). After that it works offline.
            </div>
          )}
          <button onClick={() => { setPhase("paste"); setErr(null); }}
            style={{display:"block",margin:"14px auto 0",background:"none",border:"none",color:C.sageDark,
              fontFamily:FONT.ui,fontSize:12,fontWeight:600,cursor:"pointer"}}>
            Paste the text instead
          </button>
        </div>
      )}

      {phase === "reading" && (
        <div role="status" aria-live="polite" style={{textAlign:"center",padding:"6px 0 10px"}}>
          <div style={{fontSize:13,color:C.inkMid,marginBottom:10}}>
            {status.msg}{status.of > 1 && status.msg === "Reading" ? " " + status.n + " of " + status.of : ""}…
          </div>
          <div style={{height:6,borderRadius:3,background:C.surfaceAlt,overflow:"hidden"}}>
            <div style={{height:"100%",background:C.sage,transition:"width 0.3s",
              width:Math.max(6, Math.round(((status.n - 1) + (status.p || 0)) / Math.max(1, status.of) * 100)) + "%"}} />
          </div>
        </div>
      )}

      {phase === "paste" && (
        <div>
          {err && <div style={{fontSize:12,color:C.terracotta,lineHeight:1.5,marginBottom:10}}>{err}</div>}
          <div style={{fontSize:12,color:C.inkSoft,lineHeight:1.55,marginBottom:8}}>
            In Photos, open the screenshot, press and hold on its text, tap <strong>Select All</strong> then
            <strong> Copy</strong>, and paste it here. One workout at a time.
          </div>
          <textarea value={paste} onChange={e => setPaste(e.target.value)} rows={6}
            placeholder={"Downhill Skiing\n23 December 2026, 10:45-11:45\nWorkout Time  Active Calories\n1:00:00  364CAL"}
            style={{width:"100%",boxSizing:"border-box",background:C.surfaceAlt,border:"1.5px solid " + C.line,
              borderRadius:12,padding:"10px 12px",fontSize:13,color:C.ink,fontFamily:FONT.ui,marginBottom:10}} />
          <div style={{display:"flex",gap:10}}>
            <Btn label={items.length ? "Back to list" : "Choose screenshots"} style={{flex:1}}
              onClick={() => items.length ? setPhase("review") : pick()} />
            <Btn label="Use this text" primary disabled={!paste.trim()} style={{flex:1}} onClick={usePaste} />
          </div>
        </div>
      )}

      {phase === "review" && (
        <div>
          {items.map(it => {
            const f = it.f, ready = shotReady(f);
            const sum = [f.title || kindOf(f.title), f.date ? fmtDate(f.date) : null, f.dur || null,
              f.dist ? f.dist + (f.swim ? "km" : DIST_UNIT) : null, f.kcal ? f.kcal + " kcal" : null].filter(Boolean).join(" \u00B7 ");
            const note = it.err || it.why || (f.noDate ? "No date on the screenshot: using " + fmtDate(f.date)
              : f.otherDay ? "Date from the screenshot" : null);
            return (
              <div key={it.id} style={{border:"1px solid " + (it.include && ready ? C.sageLight : C.line),borderRadius:13,
                marginBottom:10,background:it.include && ready ? C.surface : C.surfaceAlt,overflow:"hidden"}}>
                <div style={{display:"flex",alignItems:"center",gap:10,padding:"10px 12px"}}>
                  <button aria-label={(it.include ? "Don't add " : "Add ") + (f.title || "this workout")}
                    aria-pressed={it.include} disabled={!ready}
                    onClick={() => { haptic(6); updItem(it.id, { include: !it.include }); }}
                    style={{width:26,height:26,flexShrink:0,borderRadius:8,cursor:ready ? "pointer" : "default",
                      border:"1.5px solid " + (it.include && ready ? C.sageDark : C.line),
                      background:it.include && ready ? C.sageDark : "transparent",color:C.surface,
                      fontSize:15,fontWeight:700,lineHeight:"22px",padding:0}}>
                    {it.include && ready ? "\u2713" : ""}
                  </button>
                  {it.preview && <img src={it.preview} alt="" style={{width:34,height:52,objectFit:"cover",borderRadius:6,flexShrink:0}} />}
                  <button onClick={() => updItem(it.id, { open: !it.open })} aria-expanded={it.open}
                    style={{flex:1,minWidth:0,textAlign:"left",background:"none",border:"none",padding:0,cursor:"pointer",fontFamily:FONT.ui}}>
                    <div style={{fontSize:13,fontWeight:600,color:C.ink,lineHeight:1.35}}>{sum}</div>
                    {note && <div style={{fontSize:11,color:it.err || it.why ? C.terracotta : C.inkMuted,marginTop:2}}>{note}</div>}
                  </button>
                  <span aria-hidden="true" style={{color:C.inkMuted,fontSize:14,flexShrink:0}}>{it.open ? "\u2303" : "\u203A"}</span>
                </div>
                {it.open && (
                  <div style={{padding:"4px 12px 2px",borderTop:"1px solid " + C.lineSoft}}>
                    <div style={{height:10}} />
                    <Field label="Activity" value={f.title} onChange={v => updF(it.id, "title", v)} placeholder="Downhill Skiing, Outdoor Run…" />
                    <div style={{fontSize:11,color:C.inkMuted,margin:"-8px 0 12px"}}>
                      Saved as <strong style={{color:C.inkMid}}>{kindOf(f.title)}</strong>
                    </div>
                    <Field label="Date" type="date" value={f.date} onChange={v => updF(it.id, "date", v)} />
                    <Field label="Duration" value={f.dur} onChange={v => updF(it.id, "dur", v)} placeholder="1:00:00" />
                    <Field label="Distance" type="number" value={f.dist} onChange={v => updF(it.id, "dist", v)}
                      placeholder="optional" unit={f.swim ? "km" : DIST_UNIT} />
                    <Field label="Active calories" type="number" value={f.kcal} onChange={v => updF(it.id, "kcal", v)} unit="kcal" />
                    <Field label="Avg heart rate" type="number" value={f.hr} onChange={v => updF(it.id, "hr", v)} unit="bpm" placeholder="optional" />
                    <button onClick={() => setItems(l => flagged(l.filter(x => x.id !== it.id)))}
                      style={{display:"block",margin:"0 0 12px auto",background:"none",border:"none",color:C.terracotta,
                        fontFamily:FONT.ui,fontSize:12,fontWeight:600,cursor:"pointer"}}>
                      Remove from list
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          <div style={{display:"flex",gap:14,justifyContent:"center",margin:"4px 0 14px"}}>
            <button onClick={pick} style={{background:"none",border:"none",color:C.sageDark,fontFamily:FONT.ui,fontSize:12,fontWeight:600,cursor:"pointer"}}>
              + Add more screenshots
            </button>
            <button onClick={() => setPhase("paste")} style={{background:"none",border:"none",color:C.sageDark,fontFamily:FONT.ui,fontSize:12,fontWeight:600,cursor:"pointer"}}>
              Paste text
            </button>
          </div>
          <Btn label={chosen.length > 1 ? "Save " + chosen.length + " workouts" : chosen.length ? "Save workout" : "Nothing to save"}
            primary full icon="check" disabled={!chosen.length} onClick={saveAll} />
        </div>
      )}
    </Sheet>
  );
}

/* ============================================================
   LIVE WORKOUT BUILDER — search the library, set params, group supersets
============================================================ */
/* ============================================================
   HIIT MULTI-MODE TIMER — EMOM, AMRAP, Tabata
   Builds an interval sequence from the workout's hiit config and
   runs it with vibration + beep + on-screen cues.
============================================================ */
// Short beep via Web Audio (no asset needed). freq/dur tuned per cue.
function beep(freq = 880, dur = 0.12, vol = 0.25) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!beep._ctx) beep._ctx = new AC();
    const ctx = beep._ctx;
    if (ctx.state === "suspended") ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    osc.type = "sine";
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + dur);
  } catch (e) {}
}

// Build a flat list of phases [{kind:"work"|"rest"|"prep", sec, label, exercise, round, totalRounds}]
function buildHiitPhases(cfg) {
  const ex = cfg.exercises && cfg.exercises.length ? cfg.exercises : [{ name: "Work" }];
  const phases = [];
  phases.push({ kind: "prep", sec: 10, label: "Get ready" });
  const exName = i => ex[i % ex.length].name;

  if (cfg.mode === "tabata") {
    const rounds = cfg.rounds || 8;
    const work = cfg.workSec || 20, rest = cfg.restSec || 10;
    const sets = cfg.sets || 1;
    for (let s = 0; s < sets; s++) {
      for (let r = 0; r < rounds; r++) {
        phases.push({ kind: "work", sec: work, label: exName(r), round: r + 1, totalRounds: rounds, set: s + 1, totalSets: sets });
        if (r < rounds - 1 || s < sets - 1)
          phases.push({ kind: "rest", sec: rest, label: "Rest", round: r + 1, totalRounds: rounds });
      }
      if (s < sets - 1 && cfg.setRestSec)
        phases.push({ kind: "rest", sec: cfg.setRestSec, label: "Set rest", round: 0, totalRounds: rounds });
    }
  } else if (cfg.mode === "emom") {
    // Every Minute on the Minute: each round is one interval (default 60s),
    // one exercise per round, cycling through the list.
    const rounds = cfg.rounds || ex.length || 10;
    const interval = cfg.workSec || 60;
    for (let r = 0; r < rounds; r++) {
      phases.push({ kind: "work", sec: interval, label: exName(r), round: r + 1, totalRounds: rounds, emom: true });
    }
  } else {
    // AMRAP: one long capped block; exercises listed as a checklist to cycle.
    const cap = (cfg.workSec || (cfg.rounds || 10) * 60); // total seconds
    phases.push({ kind: "work", sec: cap, label: "AMRAP", amrap: true, round: 1, totalRounds: 1 });
  }
  return phases;
}

function HiitTimer({ open, workout, onClose, onComplete }) {
  const cfg = workout && workout.hiit ? workout : null;
  const phases = useRef([]);
  const [idx, setIdx]       = useState(0);
  const [remain, setRemain] = useState(0);
  const [running, setRunning] = useState(false);
  const [done, setDone]     = useState(false);
  const tickRef = useRef(null);

  // (Re)build phases whenever opened
  useEffect(() => {
    if (open && cfg) {
      phases.current = buildHiitPhases(cfg);
      setIdx(0);
      setRemain(phases.current[0] ? phases.current[0].sec : 0);
      setRunning(true);
      setDone(false);
      beep(660, 0.1);
    }
    if (!open) { setRunning(false); }
  }, [open]);

  // Countdown loop
  useEffect(() => {
    if (!running || done) return;
    tickRef.current = setInterval(() => {
      setRemain(r => {
        if (r > 1) {
          if (r <= 4) beep(700, 0.07, 0.18); // final-seconds ticks
          return r - 1;
        }
        // phase boundary
        const next = phases.current[idx + 1];
        if (next) {
          // signal: work→rest lower tone, →work higher tone
          if (next.kind === "work") { beep(990, 0.18, 0.3); haptic([40, 30, 40]); }
          else { beep(440, 0.18, 0.3); haptic(60); }
          setIdx(idx + 1);
          return next.sec;
        } else {
          // finished
          beep(880, 0.5, 0.32); haptic([60, 40, 60, 40, 120]);
          setRunning(false); setDone(true);
          return 0;
        }
      });
    }, 1000);
    return () => clearInterval(tickRef.current);
  }, [running, idx, done]);

  if (!open || !cfg) return null;

  const cur = phases.current[idx] || { kind: "prep", sec: 0, label: "" };
  const workPhases = phases.current.filter(p => p.kind === "work").length;
  const mm = Math.floor(remain / 60), ss = remain % 60;
  const timeStr = (cfg.mode === "amrap" || remain >= 60)
    ? mm + ":" + pad2(ss) : String(ss);

  const phaseColor = cur.kind === "work" ? "#C2563C"
    : cur.kind === "rest" ? "#4E7257"
    : C.gold;
  const phaseBg = cur.kind === "work" ? "#3A1E16"
    : cur.kind === "rest" ? "#16261C"
    : "#1A2420";

  const modeLabel = { emom:"EMOM", amrap:"AMRAP", tabata:"Tabata" }[cfg.mode] || "HIIT";

  return (
    <div style={{position:"fixed",inset:0,zIndex:300,background:phaseBg,
      display:"flex",flexDirection:"column",
      transition:"background 0.4s",fontFamily:FONT.ui}}>
      {/* header */}
      <div style={{padding:"20px 22px 0",display:"flex",justifyContent:"space-between",
        alignItems:"center"}}>
        <div>
          <div style={{fontSize:11,color:"rgba(255,255,255,0.55)",fontWeight:700,
            textTransform:"uppercase",letterSpacing:"0.14em"}}>{modeLabel}</div>
          <div style={{fontSize:15,color:"rgba(255,255,255,0.9)",fontWeight:600,marginTop:2}}>
            {workout.label}
          </div>
        </div>
        <button onClick={() => { setRunning(false); onClose(); }}
          style={{background:"rgba(255,255,255,0.12)",border:"none",borderRadius:10,
            width:36,height:36,color:"#fff",fontSize:17,cursor:"pointer"}}>{"\u00D7"}</button>
      </div>

      {/* main */}
      <div style={{flex:1,display:"flex",flexDirection:"column",
        alignItems:"center",justifyContent:"center",padding:"0 24px"}}>
        {done ? (
          <div style={{textAlign:"center"}}>
            <div style={{fontSize:64,marginBottom:14}}>{"\uD83D\uDD25"}</div>
            <div style={{fontFamily:FONT.display,fontSize:34,color:"#fff",marginBottom:8}}>
              Workout complete!
            </div>
            <div style={{fontSize:15,color:"rgba(255,255,255,0.6)",marginBottom:28}}>
              {workPhases} {workPhases === 1 ? "round" : "rounds"} done · nice work
            </div>
            <button onClick={() => { onComplete && onComplete(workout); onClose(); }}
              style={{background:"#fff",border:"none",borderRadius:14,padding:"14px 32px",
                fontSize:15,fontWeight:700,color:phaseBg,cursor:"pointer",fontFamily:FONT.ui}}>
              Log this workout
            </button>
            <div style={{marginTop:14}}>
              <button onClick={onClose}
                style={{background:"none",border:"none",color:"rgba(255,255,255,0.5)",
                  fontSize:13,cursor:"pointer",fontFamily:FONT.ui}}>Close without logging</button>
            </div>
          </div>
        ) : (
          <>
            <div style={{fontSize:13,color:"rgba(255,255,255,0.55)",fontWeight:700,
              textTransform:"uppercase",letterSpacing:"0.16em",marginBottom:6}}>
              {cur.kind === "prep" ? "Get ready" : cur.kind === "rest" ? "Rest" : "Work"}
            </div>
            {/* big countdown */}
            <div style={{fontFamily:FONT.display,fontSize:110,lineHeight:1,
              color:phaseColor,fontVariantNumeric:"tabular-nums"}}>
              {timeStr}
            </div>
            {/* current exercise / round info */}
            <div style={{fontSize:20,color:"#fff",fontWeight:600,marginTop:14,
              textAlign:"center",minHeight:26}}>
              {cur.kind === "work" && !cur.amrap ? cur.label : ""}
              {cur.amrap ? "As many rounds as possible" : ""}
            </div>
            {cur.round && cur.totalRounds && !cur.amrap && (
              <div style={{fontSize:13,color:"rgba(255,255,255,0.6)",marginTop:8}}>
                Round {cur.round} / {cur.totalRounds}
                {cur.totalSets && cur.totalSets > 1 ? "  ·  Set " + cur.set + "/" + cur.totalSets : ""}
              </div>
            )}
            {/* AMRAP: show exercise checklist to cycle */}
            {cur.amrap && cfg.exercises && (
              <div style={{marginTop:18,width:"100%",maxWidth:320}}>
                {cfg.exercises.map((e, i) => (
                  <div key={i} style={{display:"flex",justifyContent:"space-between",
                    padding:"8px 14px",background:"rgba(255,255,255,0.08)",borderRadius:10,
                    marginBottom:6,color:"#fff",fontSize:13}}>
                    <span>{e.name}</span>
                    <span style={{color:"rgba(255,255,255,0.6)"}}>
                      {e.reps ? fmtTarget(e.reps) + (e.weight ? " · " + e.weight + "kg" : "") : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* footer controls + progress */}
      {!done && (
        <div style={{padding:"0 22px 36px"}}>
          {/* progress bar */}
          <div style={{display:"flex",gap:3,marginBottom:18}}>
            {phases.current.map((p, i) => (
              <div key={i} style={{flex:p.sec,height:4,borderRadius:2,
                background: i < idx ? "rgba(255,255,255,0.5)"
                  : i === idx ? phaseColor : "rgba(255,255,255,0.15)"}} />
            ))}
          </div>
          <div style={{display:"flex",gap:12,justifyContent:"center"}}>
            <button onClick={() => { setRunning(r => !r); beep(600, 0.08); }}
              style={{flex:1,maxWidth:160,background:running ? "rgba(255,255,255,0.15)" : "#fff",
                border:"none",borderRadius:14,padding:"15px 0",fontSize:15,fontWeight:700,
                color:running ? "#fff" : phaseBg,cursor:"pointer",fontFamily:FONT.ui}}>
              {running ? "Pause" : "Resume"}
            </button>
            <button onClick={() => {
              // skip to next phase
              const next = phases.current[idx + 1];
              if (next) { setIdx(idx + 1); setRemain(next.sec); beep(700, 0.08); }
              else { setDone(true); setRunning(false); }
            }}
              style={{background:"rgba(255,255,255,0.15)",border:"none",borderRadius:14,
                padding:"15px 20px",fontSize:15,fontWeight:700,color:"#fff",cursor:"pointer",
                fontFamily:FONT.ui}}>
              Skip {"\u203A"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   HIIT BUILDER — design an EMOM / AMRAP / Tabata workout
============================================================ */
/* ── APPLE WATCH .workout EXPORT (#v4.9.1) ─────────────────────────────────
   A running session written here can be sent to the Watch as a real custom
   workout. The .workout file is a WorkoutKit WorkoutPlan serialised as binary
   protobuf. Apple publishes no schema; the field map was reverse-engineered
   from real exports by github.com/ayaanh03/workoutgen (MIT), and this is a
   port of it. Every one of that project's six fixtures — real exports from
   the Workout app — rebuilds byte-for-byte through the code below.

   Running and outdoor only: no other activity type has been mapped from a
   real export, so a ride or a swim is refused rather than guessed at. */
const WK_ACTIVITY_RUNNING = 37, WK_LOCATION_OUTDOOR = 3;
const WK_WORK = 1, WK_RECOVERY = 2;
const WK_GOAL_TIME = 1, WK_GOAL_DISTANCE = 3, WK_GOAL_OPEN = 4;
const WK_TIME_UNIT = { s: 1, min: 2 };
const WK_DIST_UNIT = { m: 1, km: 2, mi: 5 };

function wkVarint(n) {
  const out = [];
  for (;;) { const b = n & 0x7f; n = Math.floor(n / 128);
    if (n) out.push(b | 0x80); else { out.push(b); return Uint8Array.from(out); } }
}
function wkCat() {
  const parts = Array.prototype.slice.call(arguments);
  let n = 0; parts.forEach(p => { n += p.length; });
  const out = new Uint8Array(n); let i = 0;
  parts.forEach(p => { out.set(p, i); i += p.length; });
  return out;
}
const wkF  = (f, n) => wkCat(wkVarint(f << 3), wkVarint(n));
function wkFD(f, x) {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, x, true);
  return wkCat(wkVarint((f << 3) | 1), b);
}
function wkFB(f, b) {
  if (typeof b === "string") b = new TextEncoder().encode(b);
  return wkCat(wkVarint((f << 3) | 2), wkVarint(b.length), b);
}
const wkQty = (unit, value) => wkCat(wkF(1, unit), wkFD(2, value));

function wkGoal(g) {
  if (g.kind === "open") return wkF(1, WK_GOAL_OPEN);
  if (g.kind === "time") return wkCat(wkF(1, WK_GOAL_TIME), wkFB(2, wkQty(g.unit, g.value)));
  return wkCat(wkF(1, WK_GOAL_DISTANCE), wkFB(4, wkQty(g.unit, g.value)));
}
// Pace alerts only — that is all a Cadence step can carry. Speed in m/s.
function wkPaceValue(ms) {
  return wkCat(wkFB(1, wkQty(WK_DIST_UNIT.m, ms)), wkFB(2, wkQty(WK_TIME_UNIT.s, 1.0)));
}
function wkAlert(a) {           // { values:[m/s] } — average pace, single target
  return wkCat(wkF(1, 1), wkF(2, 1), wkFB(4, wkFB(1, wkPaceValue(a.values[0]))));
}
function wkStep(st) {
  let out = wkFB(1, wkGoal(st.goal));
  if (st.alert) out = wkCat(out, wkFB(2, wkAlert(st.alert)));
  return out;
}
function wkBody(plan) {
  let w = wkCat(wkF(1, WK_ACTIVITY_RUNNING), wkF(2, WK_LOCATION_OUTDOOR), wkFB(3, plan.name));
  if (plan.warmup) w = wkCat(w, wkFB(4, wkStep(plan.warmup)));
  plan.blocks.forEach(block => {
    let b = new Uint8Array(0);
    block.steps.forEach(st => {
      b = wkCat(b, wkFB(1, wkCat(wkF(1, st.purpose), wkFB(2, wkStep(st)))));
    });
    b = wkCat(b, wkF(2, block.iterations));
    w = wkCat(w, wkFB(5, b));
  });
  if (plan.cooldown) w = wkCat(w, wkFB(6, wkStep(plan.cooldown)));
  return w;
}
const wkWrap = (body, uuid) =>
  wkCat(wkFB(9, uuid.toUpperCase()), wkFB(11, body), wkF(1000, 1), wkF(1002, 5));

/* A Cadence cardio session -> the plan shape above. Returns null with a
   reason when it cannot be expressed, rather than writing a file the Watch
   will refuse. */
function cardioToWorkoutPlan(wk) {
  if (!wk || wk.cardio !== "run") return { error: "Only running sessions can go to the Watch." };
  const steps = wk.steps || [];
  const toGoal = (st) => {
    if (st.mode === "distance") {
      const km = +st.value;
      if (!km || km <= 0) return null;
      return { kind: "distance", value: km, unit: WK_DIST_UNIT.km };
    }
    const sec = durToSeconds(st.value);
    if (!sec) return null;
    return { kind: "time", value: sec, unit: WK_TIME_UNIT.s };
  };
  // "4:30" in the target box means 4:30 per km.
  const toAlert = (st) => {
    const m = String(st.target || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const sec = +m[1] * 60 + +m[2];
    return sec > 0 ? { values: [1000 / sec] } : null;
  };
  const plan = { name: (wk.name || wk.label || "Cadence session").slice(0, 60), blocks: [] };
  let unusable = 0;
  steps.forEach(st => {
    const goal = toGoal(st);
    if (!goal) { unusable++; return; }
    const step = { goal };
    const alert = toAlert(st);
    if (alert) step.alert = alert;
    const reps = Math.max(1, Math.min(99, +st.reps || 1));
    if (st.kind === "warmup" && !plan.warmup && reps === 1) { plan.warmup = step; return; }
    if (st.kind === "cooldown" && !plan.cooldown && reps === 1) { plan.cooldown = step; return; }
    step.purpose = st.kind === "recovery" ? WK_RECOVERY : WK_WORK;
    /* Consecutive steps that share a rep count belong in ONE block, so the
       Watch alternates them. "6 x 400m" then "6 x 90s" means six hard efforts
       each followed by a rest, not six efforts and then six rests — which is
       what separate blocks would give. */
    const prev = plan.blocks[plan.blocks.length - 1];
    if (prev && prev.iterations === reps && reps > 1
        && prev.steps[prev.steps.length - 1].purpose !== step.purpose) {
      prev.steps.push(step);
    } else {
      plan.blocks.push({ steps: [step], iterations: reps });
    }
  });
  if (!plan.blocks.length) return { error: "Add at least one work or recovery step first." };
  return { plan, skipped: unusable };
}

/* uuid5 over the body, so the same session always makes the same file —
   re-sending it replaces the old one on the Watch rather than stacking up.
   SubtleCrypto is async and https-only; a random id is a fine fallback. */
const WK_UUID_NS = "6f0d3c1e-2b9a-4c55-9a4e-5f0b8f6a7c21";
async function wkPlanUuid(body) {
  try {
    const hex = Array.from(body).map(b => b.toString(16).padStart(2, "0")).join("");
    const ns = new Uint8Array(16);
    WK_UUID_NS.replace(/-/g, "").match(/.{2}/g).forEach((h, i) => { ns[i] = parseInt(h, 16); });
    const name = new TextEncoder().encode(hex);
    const buf = new Uint8Array(ns.length + name.length);
    buf.set(ns, 0); buf.set(name, ns.length);
    const d = new Uint8Array(await crypto.subtle.digest("SHA-1", buf)).slice(0, 16);
    d[6] = (d[6] & 0x0f) | 0x50;
    d[8] = (d[8] & 0x3f) | 0x80;
    const x = Array.from(d).map(b => b.toString(16).padStart(2, "0")).join("");
    return [x.slice(0,8),x.slice(8,12),x.slice(12,16),x.slice(16,20),x.slice(20,32)].join("-");
  } catch (e) {
    return (crypto.randomUUID ? crypto.randomUUID()
      : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
          const r = Math.random() * 16 | 0;
          return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16); }));
  }
}

async function downloadWorkoutFile(wk) {
  const built = cardioToWorkoutPlan(wk);
  if (built.error) return built;
  const body = wkBody(built.plan);
  const file = wkWrap(body, await wkPlanUuid(body));
  const safe = (wk.name || "session").replace(/[^A-Za-z0-9 _-]/g, "").trim() || "session";
  const blob = new Blob([file], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = safe + ".workout";
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, bytes: file.length, skipped: built.skipped };
}

/* ── CARDIO SESSION BUILDER (#v4.9.0) ───────────────────────────────────────
   A run, ride or swim written down as steps. Deliberately a plan, not a
   player: iOS gives a web app no background location and no reliable wake
   lock in a Home Screen app, so Cadence cannot be the thing strapped to you
   while you run. It is where the session is written and kept; the Watch
   measures it, and the two meet when the Health export comes in.
   Steps are time or distance, so "20 minutes easy" and "6 x 400m" are both
   sayable, and a step can carry a target pace to aim at. */
const CARDIO_STEP_KINDS = [
  { id:"warmup",   label:"Warm-up",  col:"#A07830" },
  { id:"work",     label:"Work",     col:"#C2563C" },
  { id:"recovery", label:"Recovery", col:"#5B8FAF" },
  { id:"steady",   label:"Steady",   col:"#4E7257" },
  { id:"cooldown", label:"Cool-down",col:"#B86B4E" },
];
/* Type 4-3-0, get 4:30 (#v4.9.8). Digits only, with the colon dropped in
   before the last two as soon as there are three — so a pace or a duration
   can be typed straight through without reaching for the colon. Under three
   digits it is left alone, so "4" on the way to "4:30" isn't mangled. */
function maskClock(v) {
  const d = String(v == null ? "" : v).replace(/\D/g, "").slice(0, 4);
  if (d.length <= 2) return d;
  return d.slice(0, d.length - 2) + ":" + d.slice(-2);
}
/* Exercise names come from however they were typed, so the same movement
   appears several times in Personal records: "C2. DB Pullover" from a
   superset, "DB Pullover" on its own, "DB Lateral Raises reps" with a unit
   stuck on the end. This reduces a name to what it actually is, so the best
   lift wins across all of its spellings. (#v4.9.9)
   Deliberately conservative: it strips superset tags, bracketed asides, unit
   annotations and plurals, and nothing else. "Side Plank" must not become
   "Plank", and "Bench Press" must not become "Bench Pres". */
/* Superset / circuit tags in front of a name (#v4.10.13 widened): "C2. ",
   "1A. ", "2b) ", "A1 ", "1. ", "B: ". A letter-and-number tag may end in
   punctuation or a space; a lone letter or number needs . : or ) — so
   "1-Arm Row" and "T-Bar Row" keep their names. */
const EX_TAG = /^\s*(?:(?:[a-h]\s?\d{1,2}|\d{1,2}\s?[a-h])(?:\s*[.):\-\u2013]\s*|\s+)|(?:[a-h]|\d{1,2})\s*[.):]\s*)/i;
function stripExTag(name) {
  return String(name || "").replace(/^\s*d\.b\.?(?=\s)/i, "DB")   // "D.B. Row" is not tag "D."
    .replace(EX_TAG, "");
}
function normExercise(name) {
  let n = stripExTag(name).toLowerCase();
  /* "DB", "D.B." and "Dumbbell(s)" are one piece of kit (#v4.11.0). Wherever it
     sits in the name it moves to the front, so "Dumbbell Rows / arm", "Row (DB)"
     and "DB Row" share a key. No kit named means no kit assumed: a plain
     "Tricep Extensions" could be a cable, so it stays its own record. */
  const DB_WORD = /\b(?:dum+b*[\s-]?bel+s?|d\.?b\.?s?)(?![a-z0-9])/g;
  const isDb = n.search(DB_WORD) >= 0;
  if (isDb) n = n.replace(DB_WORD, " ");
  n = n.replace(/(?:\/|\b(?:per|each)\b)\s*(?:arm|leg|side|hand)\b/g, " ");   // "/ arm"
  n = n.replace(/\([^)]*\)/g, " ");                            // "(out to in)"
  n = n.replace(/[^a-z0-9]+/g, " ").trim();
  n = n.replace(/\b(reps?|secs?|seconds?|mins?|minutes?)\b/g, " ");
  n = n.replace(/\b\d+(\s*\d+)*\s*(deg|degrees?)?\b/g, " ");   // "30 45 deg"
  n = n.split(/\s+/).filter(Boolean)
       .map(w => (w.length >= 3 && w.charAt(w.length - 1) === "s"
                  && w.slice(-2) !== "ss") ? w.slice(0, -1) : w)
       .join(" ");
  n = n.trim();
  return isDb ? ("db " + n).trim() : n;
}
/* Tidy a name for display without rewriting it: the superset tag it was
   typed under and a trailing unit word are bookkeeping, but "(out to in)"
   and "30-45 deg" say which movement it is, so they stay. Capitalisation is
   left exactly as typed. */
function prettyExercise(name) {
  return stripExTag(name)
    .replace(/[\s,;-]*\b(reps?|secs?|seconds?|mins?|minutes?)\s*$/i, "")
    .trim() || String(name || "").trim();
}
// Of the spellings seen, the one to show: no superset tag, no trailing unit,
// then the shortest — then tidied.
function bestExerciseName(variants) {
  const clean = variants.filter(v => !EX_TAG.test(v)
    && !/\b(reps?|secs?|seconds?)\s*$/i.test(v));
  const pool = clean.length ? clean : variants;
  return prettyExercise(pool.slice().sort((a, b) => a.length - b.length || (a < b ? -1 : 1))[0]);
}
const cardioStepCfg = k => CARDIO_STEP_KINDS.find(x => x.id === k) || CARDIO_STEP_KINDS[1];
// "6 x 400m @ 4:30" / "20:00 easy" — one readable line per step
function cardioStepText(st, disc) {
  const mi = isMi() && disc !== "swim";
  const amount = st.mode === "distance"
    ? (disc === "swim" ? Math.round((+st.value || 0) * 1000) + "m"
      : (mi && st.mi && st.mi.value ? +st.mi.value
        : distNum(st.mi ? +(+st.value || 0).toFixed(2) : +st.value || 0)) + DIST_UNIT)
    : (st.value || "0:00");
  const reps = (+st.reps > 1) ? st.reps + " \u00D7 " : "";
  let target = st.target || "";
  if (target && mi) target = (st.mi && st.mi.target) || stepTarget(target, disc, KM_PER_MI);
  return reps + amount + (target ? " @ " + target
    + (mi ? (disc === "cycle" ? "mph" : "/mi") : "") : "");
}
// A step's target scaled between units: a pace multiplies, a speed divides
function stepTarget(t, disc, f) {
  if (disc === "cycle") return +t ? String(+(+t / f).toFixed(1)) : t;
  const m = String(t).trim().match(/^(\d{1,2}):(\d{2})$/);
  return m ? clockOf((+m[1] * 60 + +m[2]) * f) : t;
}
/* A step typed in miles is stored in km like everything else, with what was
   typed kept beside it so "1mi @ 8:00" never comes back as 7:59. (#v4.11.0) */
function stepToKm(st, disc) {
  if (!isMi() || disc === "swim") return st;
  const out = { ...st, mi: { value: st.mode === "distance" ? st.value : null, target: st.target || "" } };
  if (st.mode === "distance") out.value = String(+((+st.value || 0) * KM_PER_MI).toFixed(4));
  if (st.target) out.target = stepTarget(st.target, disc, 1 / KM_PER_MI);
  return out;
}
function cardioTotal(steps, disc) {
  let km = 0, mins = 0;
  (steps || []).forEach(st => {
    const n = Math.max(1, +st.reps || 1);
    if (st.mode === "distance") km += (+st.value || 0) * n;
    else { const t = durToSeconds(st.value); if (t) mins += (t / 60) * n; }
  });
  return { km, mins };
}

function CardioBuilderSheet({ open, onClose, onSaveWorkout, discipline }) {
  const [disc, setDisc] = useState(discipline || "run");
  useEffect(() => { if (open) setDisc(discipline || "run"); }, [open, discipline]);
  const [name, setName]   = useState("");
  const [steps, setSteps] = useState([]);
  useEffect(() => { if (open) { setName(""); setSteps([
    { kind:"warmup", mode:"time", value:"10:00", reps:1, target:"" },
  ]); } }, [open, disc]);
  const upd = (i, k, v) => setSteps(p => p.map((st, j) => j === i ? { ...st, [k]: v } : st));
  const addStep = (kind) => { haptic(8); setSteps(p => [...p,
    { kind, mode: kind === "work" ? "distance" : "time",
      value: kind === "work" ? dStart : "2:00", reps:1, target:"" }]); };
  const del = i => { haptic(8); setSteps(p => p.filter((_, j) => j !== i)); };
  const tot = cardioTotal(steps.map(st => stepToKm(st, disc)), disc);
  const dUnit = disc === "swim" ? "km" : DIST_UNIT;
  const dStart = disc === "swim" ? "0.1" : isMi() ? "0.25" : "0.4";   // 100m, or about 400m
  const discLabel = disc === "cycle" ? "ride" : disc === "swim" ? "swim"
                  : disc === "other" ? "session" : "run";

  return (
    <Sheet open={open} onClose={onClose} title={"Build a " + discLabel}>
      {/* No discipline to pick in the Other section — the name says what it is */}
      {disc !== "other" && (
      <div style={{display:"flex",gap:7,marginBottom:16}}>
        {[["run","Run"],["cycle","Ride"],["swim","Swim"]].map(([d, l]) => (
          <button key={d} onClick={() => { haptic(6); setDisc(d); }}
            style={{flex:1,padding:"10px 0",borderRadius:11,cursor:"pointer",fontFamily:FONT.ui,
              fontSize:13,fontWeight:disc === d ? 700 : 500,
              border:"1px solid " + (disc === d ? C.sagePale : C.line),
              background:disc === d ? C.sageFog : C.surface,
              color:disc === d ? C.sageDark : C.inkMid,
              display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
            <ActIcon kind={d} sz={15} />{l}
          </button>
        ))}
      </div>
      )}
      <Field label="Name" value={name} onChange={setName}
        placeholder={disc === "run" ? "Tuesday intervals" : disc === "cycle" ? "Hill repeats"
          : disc === "other" ? "Rowing intervals" : "Endurance set"} />

      {steps.map((st, i) => {
        const cfg = cardioStepCfg(st.kind);
        return (
          <Card key={i} style={{padding:"11px 13px",marginBottom:8}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:9}}>
              <span style={{width:7,height:7,borderRadius:4,background:cfg.col,flexShrink:0}} />
              <span style={{fontSize:12,fontWeight:700,color:C.ink,flex:1}}>{cfg.label}</span>
              <button onClick={() => del(i)} style={{background:"none",border:"none",
                cursor:"pointer",color:C.inkMuted,fontSize:17,padding:"0 2px"}}>{"\u00D7"}</button>
            </div>
            <div style={{display:"flex",gap:7,marginBottom:8}}>
              {[["time","Time"],["distance","Distance"]].map(([m, l]) => (
                <button key={m} onClick={() => { haptic(6); upd(i,"mode",m);
                    upd(i,"value", m === "time" ? "2:00" : dStart); }}
                  style={{flex:1,padding:"8px 0",borderRadius:9,cursor:"pointer",fontFamily:FONT.ui,
                    fontSize:12,fontWeight:600,border:"1px solid " + (st.mode === m ? C.sagePale : C.line),
                    background:st.mode === m ? C.sageFog : C.surface,
                    color:st.mode === m ? C.sageDark : C.inkMuted}}>{l}</button>
              ))}
            </div>
            <div style={{display:"flex",gap:7}}>
              <input value={st.value}
                inputMode={st.mode === "time" ? "numeric" : "decimal"}
                onChange={e => upd(i, "value",
                  st.mode === "time" ? maskClock(e.target.value) : e.target.value)}
                placeholder={st.mode === "time" ? "MM:SS" : dStart}
                style={{flex:1,minWidth:0,background:C.surface,border:"1px solid " + C.line,borderRadius:9,
                  padding:"9px 11px",fontSize:13,color:C.ink,fontFamily:FONT.ui,outline:"none"}} />
              <input value={st.reps} onChange={e => upd(i,"reps",e.target.value.replace(/[^0-9]/g,""))}
                placeholder="1" inputMode="numeric"
                style={{width:58,background:C.surface,border:"1px solid " + C.line,borderRadius:9,
                  padding:"9px 11px",fontSize:13,color:C.ink,fontFamily:FONT.ui,outline:"none",textAlign:"center"}} />
              <input value={st.target} inputMode={disc === "cycle" ? "decimal" : "numeric"}
                onChange={e => upd(i, "target",
                  disc === "cycle" ? e.target.value : maskClock(e.target.value))}
                placeholder={disc === "cycle" ? speedUnit() : "MM:SS"}
                style={{width:76,background:C.surface,border:"1px solid " + C.line,borderRadius:9,
                  padding:"9px 11px",fontSize:13,color:C.ink,fontFamily:FONT.ui,outline:"none"}} />
            </div>
            <div style={{fontSize:11,color:C.inkMuted,marginTop:7}}>
              {st.mode === "time" ? "MM:SS" : (disc === "swim" ? "km (0.1 = 100m)" : dUnit)}
              {"  \u00B7  reps  \u00B7  "}
              {disc === "cycle" ? "target " + speedUnit() : "target pace /" + dUnit}{" (optional)"}
            </div>
          </Card>
        );
      })}

      <div style={{display:"flex",flexWrap:"wrap",gap:7,margin:"4px 0 16px"}}>
        {CARDIO_STEP_KINDS.map(k => (
          <button key={k.id} onClick={() => addStep(k.id)}
            style={{background:C.surface,border:"1px dashed " + C.line,borderRadius:999,
              padding:"8px 13px",cursor:"pointer",fontFamily:FONT.ui,fontSize:12,color:C.inkMid}}>
            + {k.label}
          </button>
        ))}
      </div>

      {steps.length > 0 && (
        <div style={{fontSize:12,color:C.inkMuted,marginBottom:14,textAlign:"center"}}>
          {tot.km ? planDist(tot.km, disc) : ""}
          {tot.km && tot.mins ? "  \u00B7  " : ""}
          {tot.mins ? Math.round(tot.mins) + " min" : ""}
          {!tot.km && !tot.mins ? "Add a step to get started" : ""}
        </div>
      )}

      <Btn label="Save session" primary full
        onClick={() => {
          if (!name.trim() || !steps.length) return;
          onSaveWorkout({ id: "cardio_" + Date.now(), name: name.trim(),
            label: name.trim(),          // everything else in the app reads label
            group: disc, cardio: disc, steps: steps.map(st => stepToKm(st, disc)), created: todayISO() });
          onClose();
        }} />
      {(!name.trim() || !steps.length) && (
        <div style={{fontSize:11,color:C.inkMuted,textAlign:"center",marginTop:10}}>
          A name and at least one step are needed.
        </div>
      )}
    </Sheet>
  );
}

function HiitBuilderSheet({ open, onClose, onSaveWorkout, onStartPreview }) {
  const [mode,  setMode]  = useState("tabata"); // tabata | emom | amrap
  const [name,  setName]  = useState("");
  const [picked, setPicked] = useState([]);     // [{name,equip,weightMode,weight,reps}]
  const [adding, setAdding] = useState(false);
  const [query,  setQuery]  = useState("");
  const [equip,  setEquip]  = useState("all");
  const [saved,  setSaved]  = useState(false);

  // Mode params with sensible defaults
  const [rounds,  setRounds]  = useState(8);   // tabata rounds / emom minutes / amrap minutes
  const [workSec, setWorkSec] = useState(20);  // work seconds (tabata/emom interval)
  const [restSec, setRestSec] = useState(10);  // rest seconds (tabata)
  const [sets,    setSets]    = useState(1);    // tabata sets (groups of rounds)

  function reset() {
    setMode("tabata"); setName(""); setPicked([]); setAdding(false);
    setQuery(""); setEquip("all"); setSaved(false);
    setRounds(8); setWorkSec(20); setRestSec(10); setSets(1);
  }
  function handleClose() { reset(); onClose(); }

  // When switching mode, set good defaults for that mode
  function pickMode(m) {
    haptic(6); setMode(m);
    if (m === "tabata") { setRounds(8); setWorkSec(20); setRestSec(10); setSets(1); }
    if (m === "emom")   { setRounds(10); setWorkSec(60); }
    if (m === "amrap")  { setRounds(12); }
  }

  const results = EXERCISE_LIBRARY.filter(ex => {
    if (ex.equip === "warmup") return false; // HIIT movements, not warmups
    if (equip !== "all" && ex.equip !== equip) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return ex.name.toLowerCase().includes(q) || ex.muscle.toLowerCase().includes(q);
    }
    return true;
  });

  function addExercise(ex) {
    haptic(8);
    setPicked(p => [...p, {
      name: ex.name, equip: ex.equip,
      weightMode: ["db","machine","barbell","kettlebell","band"].includes(ex.equip) ? "weight" : "bodyweight",
      weight: ex.equip === "barbell" ? "40" : ex.equip === "machine" ? "20" : ex.equip === "kettlebell" ? "16" : ex.equip === "db" ? "10" : "",
      reps: "",
    }]);
    setAdding(false); setQuery("");
  }
  const updateEx = (i, k, v) => setPicked(p => p.map((e, idx) => idx === i ? {...e, [k]: v} : e));
  const removeEx = i => { haptic(12); setPicked(p => p.filter((_, idx) => idx !== i)); };

  // Build the HIIT workout object
  function buildWorkout() {
    const folder = FOLDERS.find(f => f.id === "hiit");
    const exercises = picked.map(e => ({
      name: e.name, equip: e.equip,
      weight: e.weightMode === "weight" && e.weight !== "" ? +e.weight : null,
      reps: e.reps ? e.reps + (/^\d+$/.test(e.reps) ? " reps" : "") : null,
    }));
    return {
      id: "hiit_" + Date.now(),
      label: name.trim() || (mode.toUpperCase() + " Workout"),
      emoji: "⏱️", tag: "HIIT", group: "hiit", hue: folder.hue,
      hiit: true, mode,
      rounds: +rounds || 8,
      workSec: +workSec || (mode === "emom" ? 60 : 20),
      restSec: +restSec || 10,
      sets: +sets || 1,
      exercises,
      // Build display sections so it still renders in lists / logs
      sections: [{
        title: mode.toUpperCase() + (mode === "tabata" ? " · " + rounds + "×" + workSec + "/" + restSec + "s"
          : mode === "emom" ? " · " + rounds + " min" : " · " + rounds + " min cap"),
        rounds: null, type: "hiit", collapsed: false,
        exercises: exercises.map(e => ({
          name: e.name, sets: 1,
          reps: e.reps || (mode === "tabata" ? workSec + "s work" : "—"),
          weight: e.weight,
        })),
      }],
    };
  }

  function handleSave(thenStart) {
    if (picked.length === 0) return;
    const wk = buildWorkout();
    onSaveWorkout(wk);
    if (thenStart && onStartPreview) { reset(); onClose(); onStartPreview(wk); return; }
    setSaved(true);
    setTimeout(() => { reset(); onClose(); }, 1200);
  }

  // Small stepper control
  function Stepper({ label, value, set, min, max, step, unit }) {
    return (
      <div style={{flex:1}}>
        <div style={{fontSize:11,color:C.inkSoft,fontWeight:600,marginBottom:6,
          textAlign:"center"}}>{label}</div>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
          <button onClick={() => { haptic(5); set(Math.max(min, value - step)); }}
            style={{width:30,height:30,borderRadius:8,border:"none",background:C.surfaceAlt,
              color:C.ink,fontSize:17,cursor:"pointer",fontFamily:FONT.ui,lineHeight:1}}>−</button>
          <div style={{minWidth:46,textAlign:"center"}}>
            <span style={{fontFamily:FONT.display,fontSize:24,color:C.ink}}>{value}</span>
            {unit && <span style={{fontSize:11,color:C.inkMuted,marginLeft:2}}>{unit}</span>}
          </div>
          <button onClick={() => { haptic(5); set(Math.min(max, value + step)); }}
            style={{width:30,height:30,borderRadius:8,border:"none",background:C.surfaceAlt,
              color:C.ink,fontSize:17,cursor:"pointer",fontFamily:FONT.ui,lineHeight:1}}>+</button>
        </div>
      </div>
    );
  }

  // Live summary of total time
  const totalSec = (() => {
    if (mode === "tabata") return ((workSec + restSec) * rounds * sets);
    if (mode === "emom")   return (workSec * rounds);
    return (rounds * 60); // amrap cap
  })();
  const totMin = Math.floor(totalSec / 60), totS = totalSec % 60;

  return (
    <Sheet open={open} onClose={handleClose}
      title={saved ? "" : "Build a HIIT workout"}>
      {saved ? (
        <div className="pi" style={{textAlign:"center",padding:"32px 0"}}>
          <div style={{fontSize:56,marginBottom:12}}>{"\u23F1\uFE0F"}</div>
          <div style={{fontFamily:FONT.display,fontSize:24,color:C.sageDark}}>HIIT saved!</div>
          <div style={{fontSize:12,color:C.inkMuted,marginTop:6}}>Find it in the HIIT folder on Train</div>
        </div>
      ) : (
        <div>
          {/* Mode selector */}
          <div style={{fontSize:11,color:C.inkSoft,fontWeight:700,textTransform:"uppercase",
            letterSpacing:"0.1em",marginBottom:8}}>Timer mode</div>
          <div style={{display:"flex",gap:8,marginBottom:6}}>
            {[
              {id:"tabata", name:"Tabata", desc:"Work / rest intervals"},
              {id:"emom",   name:"EMOM",   desc:"Every min on the min"},
              {id:"amrap",  name:"AMRAP",  desc:"As many rounds as poss."},
            ].map(m => (
              <button key={m.id} onClick={() => pickMode(m.id)}
                style={{flex:1,padding:"12px 8px",borderRadius:12,cursor:"pointer",
                  fontFamily:FONT.ui,textAlign:"center",
                  background: mode === m.id ? "#C2563C" : C.surfaceAlt,
                  border:"1.5px solid " + (mode === m.id ? "#C2563C" : "transparent")}}>
                <div style={{fontSize:13,fontWeight:700,
                  color: mode === m.id ? "#fff" : C.ink}}>{m.name}</div>
                <div style={{fontSize:11,marginTop:3,lineHeight:1.3,
                  color: mode === m.id ? "rgba(255,255,255,0.8)" : C.inkMuted}}>{m.desc}</div>
              </button>
            ))}
          </div>

          {/* Mode params */}
          <div style={{background:C.surface,border:"1px solid " + C.line,borderRadius:14,
            padding:"14px 14px 16px",margin:"14px 0 18px"}}>
            {mode === "tabata" && (
              <div>
                <div style={{display:"flex",gap:10,marginBottom:14}}>
                  <Stepper label="Rounds" value={rounds} set={setRounds} min={1} max={20} step={1} />
                  <Stepper label="Work" value={workSec} set={setWorkSec} min={5} max={120} step={5} unit="s" />
                </div>
                <div style={{display:"flex",gap:10}}>
                  <Stepper label="Rest" value={restSec} set={setRestSec} min={0} max={120} step={5} unit="s" />
                  <Stepper label="Sets" value={sets} set={setSets} min={1} max={10} step={1} />
                </div>
              </div>
            )}
            {mode === "emom" && (
              <div style={{display:"flex",gap:10}}>
                <Stepper label="Minutes" value={rounds} set={setRounds} min={1} max={40} step={1} />
                <Stepper label="Interval" value={workSec} set={setWorkSec} min={20} max={300} step={10} unit="s" />
              </div>
            )}
            {mode === "amrap" && (
              <div style={{display:"flex",gap:10,justifyContent:"center"}}>
                <Stepper label="Time cap" value={rounds} set={setRounds} min={1} max={60} step={1} unit="min" />
              </div>
            )}
            <div style={{textAlign:"center",marginTop:14,fontSize:11,color:C.inkSoft}}>
              Total: <strong style={{color:C.sageDark}}>
                {totMin > 0 ? totMin + "m " : ""}{totS > 0 ? totS + "s" : (totMin > 0 ? "" : "0s")}
              </strong>
              {mode === "emom" && " · " + (picked.length || 1) + " exercise" + ((picked.length || 1) > 1 ? "s cycling" : "")}
            </div>
          </div>

          {/* Exercises */}
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
            <span style={{fontSize:11,color:C.inkSoft,fontWeight:700,textTransform:"uppercase",
              letterSpacing:"0.1em"}}>
              Exercises {picked.length > 0 && "(" + picked.length + ")"}
            </span>
            {mode === "emom" && (
              <span style={{fontSize:11,color:C.inkMuted}}>one per minute, in order</span>
            )}
          </div>

          {picked.map((ex, i) => (
            <div key={i} style={{background:C.surface,border:"1px solid " + C.lineSoft,
              borderRadius:12,padding:"10px 12px",marginBottom:8}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
                marginBottom:8}}>
                <span style={{display:"flex",alignItems:"center",gap:7,fontSize:13,fontWeight:600,color:C.ink}}>
                  {EQUIP_META[ex.equip] && <EquipIcon kind={ex.equip} sz={17} />}
                  <span>{ex.name}</span>
                </span>
                <button onClick={() => removeEx(i)}
                  style={{background:"none",border:"none",color:C.terracotta,fontSize:17,
                    cursor:"pointer",padding:"0 4px"}}>{"\u00D7"}</button>
              </div>
              <div style={{display:"flex",gap:8,alignItems:"center"}}>
                {/* bodyweight / weighted toggle */}
                <div style={{display:"flex",gap:3,background:C.surfaceAlt,borderRadius:8,padding:3}}>
                  {[["bodyweight","Body"],["weight","Weight"]].map(([mv, lbl]) => (
                    <button key={mv} onClick={() => updateEx(i, "weightMode", mv)}
                      style={{padding:"5px 9px",border:"none",borderRadius:6,cursor:"pointer",
                        fontFamily:FONT.ui,fontSize:11,fontWeight:600,
                        background: ex.weightMode === mv ? C.surface : "transparent",
                        color: ex.weightMode === mv ? C.ink : C.inkMuted,
                        boxShadow: ex.weightMode === mv ? "0 1px 3px " + C.shadow : "none"}}>
                      {lbl}
                    </button>
                  ))}
                </div>
                {ex.weightMode === "weight" && (
                  <input type="number" value={ex.weight} onChange={e => updateEx(i, "weight", e.target.value)}
                    placeholder="kg" style={{width:54,background:C.surfaceAlt,border:"none",
                      borderRadius:8,padding:"7px 8px",fontSize:12,color:C.ink,outline:"none",
                      fontFamily:FONT.ui,boxSizing:"border-box"}} />
                )}
                <input value={ex.reps} onChange={e => updateEx(i, "reps", e.target.value)}
                  placeholder={mode === "amrap" ? "reps (e.g. 10)" : "target reps"}
                  style={{flex:1,background:C.surfaceAlt,border:"none",borderRadius:8,
                    padding:"7px 9px",fontSize:12,color:C.ink,outline:"none",
                    fontFamily:FONT.ui,boxSizing:"border-box"}} />
              </div>
            </div>
          ))}

          {/* Add exercise */}
          {adding ? (
            <div style={{marginTop:4,marginBottom:8}}>
              <input autoFocus value={query} onChange={e => setQuery(e.target.value)}
                placeholder="Search exercises…"
                style={{width:"100%",background:C.surfaceAlt,border:"1.5px solid #C2563C",
                  borderRadius:12,padding:"11px 13px",fontSize:15,color:C.ink,outline:"none",
                  fontFamily:FONT.ui,boxSizing:"border-box",marginBottom:10}} />
              <div style={{display:"flex",gap:6,marginBottom:10,flexWrap:"wrap"}}>
                {[["all","All"],["barbell","Barbell"],["db","DB"],["kettlebell","KB"],
                  ["machine","Machine"],["bodyweight","Body"],["band","Band"],
                  ["cardio","Cardio"],["yoga","Yoga"]].map(([id, lbl]) => (
                  <button key={id} onClick={() => setEquip(id)}
                    style={{display:"flex",alignItems:"center",gap:5,
                      background:equip===id ? "#FBEEE9" : C.surfaceAlt,
                      color:equip===id ? "#C2563C" : C.inkSoft,
                      border:"1.5px solid " + (equip===id ? "#E8B4A4" : "transparent"),
                      borderRadius:100,padding:"6px 11px",fontSize:11,fontWeight:600,
                      cursor:"pointer",fontFamily:FONT.ui}}>
                    {id !== "all" && <EquipIcon kind={id} sz={14} col={equip===id ? "#C2563C" : C.inkSoft} />}
                    {lbl}
                  </button>
                ))}
              </div>
              <div style={{maxHeight:200,overflowY:"auto"}}>
                {results.slice(0, 40).map((ex, i) => (
                  <button key={i} onClick={() => addExercise(ex)}
                    style={{width:"100%",display:"flex",justifyContent:"space-between",
                      alignItems:"center",padding:"10px 12px",background:C.surface,
                      border:"1px solid " + C.lineSoft,borderRadius:10,marginBottom:6,
                      cursor:"pointer",fontFamily:FONT.ui,textAlign:"left"}}>
                    <span style={{display:"flex",alignItems:"center",gap:7,fontSize:13,color:C.ink}}>
                      {EQUIP_META[ex.equip] && <EquipIcon kind={ex.equip} sz={16} />}
                      <span>{ex.name}</span>
                    </span>
                    <span style={{fontSize:11,color:C.inkMuted}}>{ex.muscle}</span>
                  </button>
                ))}
              </div>
              <button onClick={() => { setAdding(false); setQuery(""); }}
                style={{width:"100%",background:"none",border:"none",color:C.inkMuted,
                  fontSize:12,cursor:"pointer",fontFamily:FONT.ui,padding:"8px"}}>Cancel</button>
            </div>
          ) : (
            <button onClick={() => setAdding(true)}
              style={{width:"100%",background:C.sageFog,border:"1.5px dashed #E8B4A4",
                borderRadius:12,padding:"12px",color:"#C2563C",fontSize:13,fontWeight:700,
                cursor:"pointer",fontFamily:FONT.ui,marginBottom:14}}>
              + Add exercise
            </button>
          )}

          {/* Name + save */}
          <input value={name} onChange={e => setName(e.target.value)}
            placeholder="Workout name (optional)"
            style={{width:"100%",background:C.surfaceAlt,border:"1.5px solid " + C.line,
              borderRadius:12,padding:"12px 13px",fontSize:15,color:C.ink,outline:"none",
              fontFamily:FONT.ui,boxSizing:"border-box",marginBottom:12}} />
          <div style={{display:"flex",gap:10}}>
            <Btn label="Save" onClick={() => handleSave(false)}
              disabled={picked.length === 0} style={{flex:1}} />
            <Btn label="Save & start" primary icon="play" onClick={() => handleSave(true)}
              disabled={picked.length === 0} style={{flex:1.3}} />
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* "Build from exercise library" (#v4.15.0): the same editor as Edit, started
   on a blank workout, so there is one builder to keep right rather than two. */
function LiveBuilderSheet({ open, onClose, onSaveWorkout }) {
  const [blank, setBlank] = useState(null);
  useEffect(() => {
    setBlank(open ? { _new: Date.now(), id: null, label: "", group: "full", emoji: "\uD83D\uDCAA",
      tag: "Custom", sections: [{ title: "Main", type: "strength", exercises: [] }] } : null);
  }, [open]);
  return <WorkoutEditorSheet open={open} onClose={onClose} editWorkout={blank} onSaveWorkout={onSaveWorkout} />;
}
function defaultWeightFor(equip) {
  return equip === "barbell" ? "40" : equip === "machine" ? "20"
    : equip === "kettlebell" ? "16" : equip === "db" ? "10" : "";
}
function WorkoutEditorSheet({ open, onClose, editWorkout, onSaveWorkout, onDeleteWorkout }) {
  const [name,   setName]   = useState("");
  const [group,  setGroup]  = useState("full");
  const [secs,   setSecs]   = useState([]);
  const [seeded, setSeeded] = useState(null);
  const [saved,  setSaved]  = useState(false);
  const [pick,   setPick]   = useState(null);  // {mode:"add",si} | {mode:"replace",si,xi}
  const [query,  setQuery]  = useState("");
  const [equip,  setEquip]  = useState("all");
  const [confirmDel, setConfirmDel] = useState(false);
  const isNew = !!(editWorkout && editWorkout._new);
  const seedKey = editWorkout ? (isNew ? "new" + editWorkout._new : editWorkout.id) : null;
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteVal,  setPasteVal]  = useState("");
  const [pasteErr,  setPasteErr]  = useState(false);
  function importCode() {
    const wk = decodeWorkout(pasteVal);
    if (!wk) { setPasteErr(true); return; }
    onSaveWorkout(wk);
    setPasteOpen(false); setPasteVal("");
    setSaved(true);
    setTimeout(() => { setSaved(false); setSeeded(null); onClose(); }, 1100);
  }

  useEffect(() => {
    if (open && editWorkout && seeded !== seedKey) {
      setName(editWorkout.label || "");
      setGroup(editWorkout.group || "full");
      setSecs((editWorkout.sections || []).map(s => ({
        title: s.title || "", type: s.type || "strength", rounds: s.rounds || null,
        collapsed: !!s.collapsed,
        exercises: (s.exercises || []).map(e => {
          return {
            name: e.name || "",
            sets: e.sets != null ? String(e.sets) : "3",
            ...kindFields(e.reps),                 // kind, time, each, hold, reps (#v4.13.0)
            weight: e.weight != null ? String(e.weight) : "",
            rest: e.rest != null ? String(e.rest) : "",
          };
        }),
      })));
      setSeeded(seedKey); setSaved(false); setPick(null); setConfirmDel(false);
      setPasteOpen(false); setPasteVal(""); setPasteErr(false);
    }
    if (open && !editWorkout && seeded !== null) setSeeded(null);
  }, [open, editWorkout]);

  const results = EXERCISE_LIBRARY.filter(ex => {
    if (equip !== "all" && ex.equip !== equip) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return ex.name.toLowerCase().includes(q) || ex.muscle.toLowerCase().includes(q);
    }
    return true;
  });

  const setExField = (si, xi, k, v) => setSecs(s => s.map((sec, i) =>
    i !== si ? sec : { ...sec, exercises: sec.exercises.map((e, j) => j === xi ? { ...e, [k]: v } : e) }));
  const moveEx = (si, xi, dir) => setSecs(s => s.map((sec, i) => {
    if (i !== si) return sec;
    const j = xi + dir; if (j < 0 || j >= sec.exercises.length) return sec;
    const ex = [...sec.exercises]; [ex[xi], ex[j]] = [ex[j], ex[xi]];
    return { ...sec, exercises: ex };
  }));
  const removeEx = (si, xi) => { haptic(10); setSecs(s => s.map((sec, i) =>
    i !== si ? sec : { ...sec, exercises: sec.exercises.filter((_, j) => j !== xi) })); };
  const setSecTitle = (si, v) => setSecs(s => s.map((sec, i) => i === si ? { ...sec, title: v } : sec));
  const addSection = () => { haptic(8); setSecs(s => [...s,
    { title: "New section", type: "strength", rounds: null, collapsed: false, exercises: [] }]); };

  function onPick(ex) {
    haptic(8);
    if (!pick) return;
    if (pick.mode === "add") {
      const ne = { name: ex.name, sets: "3",
        ...kindFields(libTarget(ex)),
        weight: defaultWeightFor(ex.equip), rest: "60" };
      setSecs(s => s.map((sec, i) => i === pick.si ? { ...sec, exercises: [...sec.exercises, ne] } : sec));
    } else if (pick.mode === "replace") {
      setSecs(s => s.map((sec, i) => i === pick.si
        ? { ...sec, exercises: sec.exercises.map((e, j) => j === pick.xi ? { ...e, name: ex.name } : e) }
        : sec));
    }
    setPick(null); setQuery(""); setEquip("all");
  }

  function handleSave() {
    const clean = secs
      .map(s => ({ ...s, exercises: s.exercises.filter(e => e.name && e.name.trim()) }))
      .filter(s => s.exercises.length > 0)
      .map(s => ({
        title: (s.title || "").trim() || s.exercises[0].name,
        type: s.type || "strength",
        rounds: s.rounds || null,
        collapsed: !!s.collapsed,
        exercises: s.exercises.map(e => ({
          name: e.name.trim(),
          sets: parseInt(e.sets, 10) > 0 ? parseInt(e.sets, 10) : 1,
          reps: targetString(e),
          weight: (e.weight === "" || e.weight == null) ? null : +e.weight,
          rest: (e.rest === "" || e.rest == null) ? null : (parseInt(e.rest, 10) || null),
        })),
      }));
    if (clean.length === 0 || !name.trim() || !editWorkout) return;
    const folder = FOLDERS.find(f => f.id === group) || FOLDERS[2];
    const { _new, ...base } = editWorkout;
    onSaveWorkout({
      ...base,
      id: isNew ? "custom_" + Date.now() : editWorkout.id,
      label: name.trim(),
      group, hue: folder.hue,
      tag: editWorkout.tag || "Custom",
      sections: clean,
    });
    setSaved(true);
    setTimeout(() => { setSaved(false); setSeeded(null); onClose(); }, 1100);
  }

  const numIn = (val, on, w, ph) => (
    <input value={val} onChange={e => on(e.target.value.replace(/[^0-9.]/g, ""))}
      inputMode="decimal" placeholder={ph || ""}
      style={{width:w,background:C.surfaceAlt,border:"1px solid " + C.line,borderRadius:8,
        padding:"7px 4px",fontSize:13,color:C.ink,outline:"none",fontFamily:FONT.ui,
        boxSizing:"border-box",textAlign:"center"}} />
  );
  const fldLbl = (t) => (
    <span style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
      letterSpacing:"0.05em",fontWeight:600,marginBottom:3,display:"block",textAlign:"center"}}>{t}</span>
  );

  return (
    <Sheet open={open} onClose={() => { setSeeded(null); onClose(); }}
      title={saved ? "" : pick ? "Choose exercise" : isNew ? "Build a Workout" : "Edit Workout"}>
      {!editWorkout ? null : saved ? (
        <div className="pi" style={{textAlign:"center",padding:"32px 0"}}>
          <div style={{margin:"0 auto 14px",width:72,height:72,borderRadius:24,background:C.sageFog,
            display:"flex",alignItems:"center",justifyContent:"center"}}>
            <Ic n="check" sz={34} col={C.sageDark} sw={2.6} />
          </div>
          <div style={{fontFamily:FONT.display,fontSize:24,color:C.sageDark}}>{isNew ? "Workout saved!" : "Workout updated!"}</div>
          {isNew && <div style={{fontSize:12,color:C.inkMuted,marginTop:6}}>It now appears on your Train tab</div>}
        </div>
      ) : pick ? (
        /* ── Library search for add / replace ── */
        <div>
          <input autoFocus value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Search exercises or muscles…"
            style={{width:"100%",background:C.surfaceAlt,border:"1.5px solid " + C.sage,
              borderRadius:12,padding:"11px 13px",fontSize:15,color:C.ink,outline:"none",
              fontFamily:FONT.ui,boxSizing:"border-box",marginBottom:10}} />
          <div style={{display:"flex",gap:6,marginBottom:10,flexWrap:"wrap"}}>
            {[["all","All"],["warmup","Warm-Up"],["barbell","Barbell"],["db","DB"],
              ["kettlebell","KB"],["machine","Machine"],["bodyweight","Body"],
              ["band","Band"],["cardio","Cardio"],["yoga","Yoga"]].map(([id, lbl]) => (
              <button key={id} onClick={() => setEquip(id)}
                style={{display:"flex",alignItems:"center",gap:5,
                  background:equip===id ? C.sageFog : C.surfaceAlt,
                  color:equip===id ? C.sageDark : C.inkSoft,
                  border:"1.5px solid " + (equip===id ? C.sageLight : "transparent"),
                  borderRadius:100,padding:"6px 11px",fontSize:11,fontWeight:600,
                  cursor:"pointer",fontFamily:FONT.ui}}>
                {id !== "all" && <EquipIcon kind={id} sz={14} col={equip===id ? C.sageDark : C.inkSoft} />}
                {lbl}
              </button>
            ))}
          </div>
          <div style={{maxHeight:"42vh",overflowY:"auto",border:"1px solid " + C.lineSoft,borderRadius:12}}>
            {results.length === 0 ? (
              <div style={{padding:"20px",textAlign:"center",fontSize:12,color:C.inkMuted}}>No matches.</div>
            ) : results.map((ex, i) => (
              <button key={ex.name + "|" + ex.equip} onClick={() => onPick(ex)}
                style={{width:"100%",display:"flex",alignItems:"center",gap:10,padding:"10px 13px",
                  background:"none",cursor:"pointer",textAlign:"left",
                  border:"none",borderBottom:i < results.length-1 ? "1px solid " + C.lineSoft : "none",
                  fontFamily:FONT.ui}}>
                <span style={{width:24,display:"flex",justifyContent:"center",flexShrink:0}}>
                  <EquipIcon kind={ex.equip} sz={18} />
                </span>
                <div style={{flex:1}}>
                  <div style={{fontSize:13,fontWeight:600,color:C.ink}}>{ex.name}</div>
                  <div style={{fontSize:11,color:C.inkMuted}}>
                    {EQUIP_META[ex.equip] ? EQUIP_META[ex.equip].label : ex.equip} {"\u00B7"} {ex.muscle}
                  </div>
                </div>
                <span style={{fontSize:20,color:C.sage,fontWeight:300}}>
                  {pick.mode === "replace" ? "\u21C4" : "+"}
                </span>
              </button>
            ))}
          </div>
          <Btn label="Cancel" onClick={() => { setPick(null); setQuery(""); setEquip("all"); }}
            style={{marginTop:10,width:"100%"}} />
        </div>
      ) : (
        /* ── Editor ── */
        <div>
          {/* A shared workout code, instead of building one (new workouts only) */}
          {isNew && secs.every(sc => sc.exercises.length === 0) && (
            <div style={{marginBottom:14}}>
              {pasteOpen ? (
                <div>
                  <textarea value={pasteVal}
                    onChange={e => { setPasteVal(e.target.value); setPasteErr(false); }}
                    placeholder="Paste a CADENCE-WK code here…"
                    style={{width:"100%",minHeight:70,background:C.surfaceAlt,
                      border:"1.5px solid " + (pasteErr ? C.terracotta : C.line),
                      borderRadius:12,padding:"10px 12px",fontSize:11,fontFamily:"monospace",
                      color:C.ink,boxSizing:"border-box",outline:"none",resize:"none"}} />
                  {pasteErr && (
                    <div style={{fontSize:11,color:C.terracotta,marginTop:5}}>
                      That code wasn't recognised. Check you copied all of it.
                    </div>
                  )}
                  <div style={{display:"flex",gap:8,marginTop:8}}>
                    <Btn label="Cancel" onClick={() => { setPasteOpen(false); setPasteVal(""); setPasteErr(false); }}
                      style={{flex:1}} />
                    <Btn label="Add workout" primary onClick={importCode}
                      disabled={!pasteVal.trim()} style={{flex:1.4}} icon="check" />
                  </div>
                </div>
              ) : (
                <button onClick={() => setPasteOpen(true)}
                  style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"center",
                    gap:7,background:"transparent",border:"1px solid " + C.line,borderRadius:12,
                    padding:"11px",cursor:"pointer",fontFamily:FONT.ui}}>
                  <Ic n="copy" sz={14} col={C.inkSoft} />
                  <span style={{fontSize:12,fontWeight:600,color:C.inkSoft}}>Paste a shared workout code</span>
                </button>
              )}
            </div>
          )}
          <Field label="Workout name" value={name} onChange={setName} placeholder={isNew ? "e.g. Push Day" : "Workout name"} />
          <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,textTransform:"uppercase",
            letterSpacing:"0.09em",marginBottom:8}}>Folder</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:7,marginBottom:16}}>
            {FOLDERS.map(f => (
              <button key={f.id} onClick={() => setGroup(f.id)} aria-pressed={group === f.id}
                style={{display:"flex",alignItems:"center",gap:8,padding:"9px 11px",
                  borderRadius:11,cursor:"pointer",fontFamily:FONT.ui,textAlign:"left",
                  background:group === f.id ? f.hue + "1A" : C.surfaceAlt,
                  border:"1.5px solid " + (group === f.id ? f.hue : C.line)}}>
                <ActIcon kind={folderIconKind(f.id)} sz={16} />
                <span style={{fontSize:12,fontWeight:600,color:group === f.id ? C.ink : C.inkSoft}}>{f.label}</span>
              </button>
            ))}
          </div>

          {secs.map((sec, si) => (
            <div key={si} style={{marginBottom:14}}>
              <input value={sec.title} onChange={e => setSecTitle(si, e.target.value)}
                placeholder="Section"
                style={{width:"100%",background:"none",border:"none",borderBottom:"1px solid " + C.lineSoft,
                  fontSize:11,fontWeight:700,color:C.sage,textTransform:"uppercase",
                  letterSpacing:"0.08em",padding:"0 0 5px",marginBottom:8,outline:"none",fontFamily:FONT.ui}} />
              {sec.exercises.map((ex, xi) => (
                <SwipeToDelete key={xi} onDelete={() => removeEx(si, xi)} marginBottom={7}>
                <Card style={{marginBottom:0,padding:"10px 11px"}}>
                  <div style={{display:"flex",alignItems:"flex-start",gap:8,marginBottom:9}}>
                    <div style={{flex:1,fontSize:13,fontWeight:600,color:C.ink,lineHeight:1.25}}>{ex.name}</div>
                    <div style={{display:"flex",gap:2,flexShrink:0}}>
                      <button onClick={() => moveEx(si, xi, -1)} aria-label="Move up"
                        style={{background:"none",border:"none",cursor:"pointer",padding:"2px 4px",
                          color:xi === 0 ? C.line : C.inkSoft,fontSize:15}}>{"\u2191"}</button>
                      <button onClick={() => moveEx(si, xi, 1)} aria-label="Move down"
                        style={{background:"none",border:"none",cursor:"pointer",padding:"2px 4px",
                          color:xi === sec.exercises.length-1 ? C.line : C.inkSoft,fontSize:15}}>{"\u2193"}</button>
                      <button onClick={() => removeEx(si, xi)} aria-label="Remove"
                        style={{background:"none",border:"none",cursor:"pointer",padding:"2px 4px",
                          color:C.terracotta,fontSize:15}}>{"\u00D7"}</button>
                    </div>
                  </div>
                  <div style={{display:"flex",gap:7,alignItems:"flex-end",flexWrap:"wrap"}}>
                    <KindPicker kind={ex.kind} onChange={k => setExField(si, xi, "kind", k)} />
                    <div>{fldLbl("Sets")}{numIn(ex.sets, v => setExField(si, xi, "sets", v), 40)}</div>
                    {isTimeKind(ex.kind) ? (<>
                      <div>{fldLbl("Time (s)")}{numIn(ex.time, v => setExField(si, xi, "time", v), 58, "30")}</div>
                      <div>{fldLbl("\u00A0")}<SideChip each={ex.each} onChange={v => setExField(si, xi, "each", v)} /></div>
                    </>) : (
                      <div>{fldLbl("Reps")}
                        <input value={ex.reps} onChange={e => setExField(si, xi, "reps", e.target.value)}
                          placeholder="-"
                          style={{width:72,background:C.surfaceAlt,border:"1px solid " + C.line,borderRadius:8,
                            padding:"7px 8px",fontSize:13,color:C.ink,outline:"none",fontFamily:FONT.ui,
                            boxSizing:"border-box",textAlign:"center"}} />
                      </div>
                    )}
                    {ex.kind === "repsHold" && (
                      <div>{fldLbl("Hold s")}{numIn(ex.hold, v => setExField(si, xi, "hold", v), 46, "3")}</div>
                    )}
                    <div>{fldLbl("kg")}{numIn(ex.weight, v => setExField(si, xi, "weight", v), 52, "\u2013")}</div>
                    <div>{fldLbl("Rest s")}{numIn(ex.rest, v => setExField(si, xi, "rest", v), 52, "def")}</div>
                    <button onClick={() => setPick({ mode: "replace", si, xi })}
                      style={{marginLeft:"auto",background:"none",border:"none",cursor:"pointer",
                        color:C.sage,fontSize:11,fontWeight:600,fontFamily:FONT.ui,padding:"7px 2px"}}>
                      Replace
                    </button>
                  </div>
                </Card>
                </SwipeToDelete>
              ))}
              <button onClick={() => setPick({ mode: "add", si })}
                style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"center",gap:7,
                  background:C.sageFog,border:"1.5px dashed " + C.sageLight,borderRadius:11,
                  padding:"10px",cursor:"pointer",fontFamily:FONT.ui}}>
                <span style={{fontSize:17,color:C.sageDark}}>+</span>
                <span style={{fontSize:12,fontWeight:600,color:C.sageDark}}>Add exercise</span>
              </button>
            </div>
          ))}

          <button onClick={addSection}
            style={{width:"100%",background:"none",border:"1px dashed " + C.line,borderRadius:11,
              padding:"9px",cursor:"pointer",fontFamily:FONT.ui,fontSize:12,fontWeight:600,
              color:C.inkSoft,marginBottom:6}}>
            + Add section
          </button>
          <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginBottom:14}}>
            For a superset, put its exercises in their own section and name it, e.g. "Superset A".
          </div>

          <div style={{display:"flex",gap:10,marginBottom:10}}>
            <Btn label={isNew ? "Save workout" : "Save changes"} primary onClick={handleSave}
              disabled={!name.trim() || secs.every(sc => sc.exercises.length === 0)} style={{flex:2}} />
          </div>
          {onDeleteWorkout && (confirmDel ? (
            <div style={{display:"flex",gap:8}}>
              <Btn label="Delete this workout" onClick={() => { onDeleteWorkout(editWorkout.id); setSeeded(null); onClose(); }}
                style={{flex:1,background:C.terracotta,color:C.white,border:"none"}} />
              <Btn label="Cancel" onClick={() => setConfirmDel(false)} style={{flex:1}} />
            </div>
          ) : (
            <button onClick={() => setConfirmDel(true)}
              style={{width:"100%",background:"none",border:"none",cursor:"pointer",
                color:C.terracotta,fontSize:12,fontWeight:600,fontFamily:FONT.ui,padding:"6px"}}>
              Delete workout
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

/* ============================================================
   WORKOUT BUILDER — screenshot + typed plan -> new workout
============================================================ */
function parseWkLine(raw) {
  let line = raw.replace(/^[\s\-\u2013\u2014\u2022*]+/, "").trim();
  if (!line) return null;
  if (/:$/.test(line)) return { section: line.replace(/:$/, "").trim() };
  let sets = 3, reps = "-", weight = null, name = line;
  const wM = name.match(/\(?\s*@?\s*([0-9]+(?:\.[0-9]+)?)\s*kg[^)]*\)?/i);
  if (wM) { weight = parseFloat(wM[1]); name = name.replace(wM[0], " "); }
  const srM = name.match(/([0-9]+)\s*[xX]\s*([0-9]+(?:\s*-\s*[0-9]+)?)/);
  if (srM) {
    sets = parseInt(srM[1]);
    reps = srM[2].replace(/\s/g, "");
    name = name.replace(srM[0], " ");
  }
  name = name.replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ")
             .replace(/[\s\-\u2013\u2014:]+$/, "").trim();
  if (!name) return null;
  return { ex: { name, sets, reps, weight } };
}
function buildWkSections(text) {
  const secs = []; let cur = null;
  (text || "").split("\n").forEach(l => {
    const p = parseWkLine(l); if (!p) return;
    if (p.section) {
      cur = { title:p.section, rounds:null, type:"strength", collapsed:false, exercises:[] };
      secs.push(cur);
    } else {
      if (!cur) {
        cur = { title:"Main Workout", rounds:null, type:"strength", collapsed:false, exercises:[] };
        secs.push(cur);
      }
      cur.exercises.push(p.ex);
    }
  });
  return secs.filter(s => s.exercises.length > 0);
}


// A clean human-readable plan to send to someone WITHOUT the app (message/email/etc)
function workoutToShareText(wk) {
  const lines = [];
  const title = wk.name || wk.label || "Workout";
  /* A cardio session has steps, not sections of exercises. Sharing one used
     to read wk.sections and take the whole screen down with it. (#v4.9.2) */
  if (wk.cardio) {
    const t = cardioTotal(wk.steps, wk.cardio);
    lines.push(title);
    lines.push([t.km ? planDist(t.km, wk.cardio) : null,
                t.mins ? Math.round(t.mins) + " min" : null,
                "via Cadence"].filter(Boolean).join(" \u00B7 "));
    lines.push("");
    (wk.steps || []).forEach(st => {
      lines.push(cardioStepCfg(st.kind).label.toUpperCase().padEnd(10) + " " + cardioStepText(st, wk.cardio));
    });
    return lines.join("\n");
  }
  lines.push(wk.emoji ? wk.emoji + " " + title : title);
  const total = (wk.sections || []).reduce((a, s) => a + s.exercises.length, 0);
  lines.push(total + " exercises \u00B7 via Cadence");
  lines.push("");
  (wk.sections || []).forEach(sec => {
    lines.push(sec.title.toUpperCase());
    sec.exercises.forEach(ex => {
      let l = "  \u2022 " + ex.name;
      const bits = [];
      if (ex.sets) bits.push(ex.sets + (ex.sets > 1 ? " sets" : " set"));
      if (ex.reps && ex.reps !== "-") bits.push(fmtTarget(ex.reps));
      if (ex.weight != null) bits.push(ex.weight + "kg");
      if (bits.length) l += " \u2014 " + bits.join(", ");
      lines.push(l);
    });
    lines.push("");
  });
  return lines.join("\n").trim();
}

// Encode a workout to a compact share CODE for app-to-app transfer.
// Uses base64 of JSON; prefixed so we can recognise it on paste/import.
function encodeWorkout(wk) {
  try {
    const slim = {
      label: wk.name || wk.label, emoji: wk.emoji, group: wk.group || "full",
      ...(wk.cardio ? { cardio: wk.cardio, steps: wk.steps || [] } : {}),
      sections: (wk.sections || []).map(s => ({
        title: s.title, rounds: s.rounds || null, type: s.type || "strength",
        exercises: s.exercises.map(e => ({
          name: e.name, sets: e.sets, reps: e.reps, weight: e.weight ?? null,
        })),
      })),
    };
    const json = JSON.stringify(slim);
    // encodeURIComponent handles unicode (emoji) before base64
    return "CADENCE-WK:" + btoa(unescape(encodeURIComponent(json)));
  } catch (e) { return ""; }
}
function decodeWorkout(code) {
  try {
    const raw = (code || "").trim();
    const b64 = raw.startsWith("CADENCE-WK:") ? raw.slice("CADENCE-WK:".length) : raw;
    const json = decodeURIComponent(escape(atob(b64)));
    const obj = JSON.parse(json);
    if (!obj.label) return null;
    const folder = FOLDERS.find(f => f.id === obj.group) || FOLDERS.find(f => f.id === "full");
    if (obj.cardio && Array.isArray(obj.steps)) {
      return { id: "cardio_" + Date.now(), name: obj.label, label: obj.label,
        tag: "Shared", group: obj.cardio, cardio: obj.cardio, hue: folder.hue,
        steps: obj.steps, created: todayISO() };
    }
    if (!Array.isArray(obj.sections)) return null;
    return {
      id: "custom_" + Date.now(),
      label: obj.label, emoji: obj.emoji || "💪",
      tag: "Shared", group: obj.group || "full", hue: folder.hue,
      sections: obj.sections.map(s => ({
        title: s.title || "Workout", rounds: s.rounds || null,
        type: s.type || "strength", collapsed: false,
        exercises: (s.exercises || []).map(e => ({
          name: e.name, sets: e.sets || 1, reps: e.reps || "-", weight: e.weight ?? null,
        })),
      })),
    };
  } catch (e) { return null; }
}

/* "Add from screenshot" (#v4.16.0): type the plan with the screenshot in
   view, then it opens in the workout editor to name, file and check — the
   same editor as Build and Edit, so there is one set of controls. */
function WorkoutBuilderSheet({ open, onClose, onSaveWorkout }) {
  const [preview, setPreview] = useState(null);
  const [text,    setText]    = useState("");
  const [review,  setReview]  = useState(null);     // the parsed workout, in the editor
  const fileRef = useRef(null);
  useEffect(() => { if (!open) { setPreview(null); setText(""); setReview(null); } }, [open]);

  const secs  = buildWkSections(text);
  const exCnt = secs.reduce((a, s) => a + s.exercises.length, 0);

  function handleFile(file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = e => setPreview(e.target.result);
    r.readAsDataURL(file);
  }
  function toEditor() {
    if (!exCnt) return;
    haptic(8);
    setReview({ _new: Date.now(), id: null, label: "", group: "full", emoji: "\uD83D\uDCAA", tag: "Custom",
      sections: secs.map(sec => ({ ...sec, exercises: sec.exercises.map(e => {
        const f = fixTarget(e.name, e.reps, sec.type);           // timed / held / counted, as everywhere
        return { ...e, name: f.name, reps: f.reps === "-" ? "" : f.reps };   // "-" = not typed
      }) })) });
  }

  if (review) {
    return <WorkoutEditorSheet open={open} onClose={onClose} editWorkout={review} onSaveWorkout={onSaveWorkout} />;
  }
  return (
    <Sheet open={open} onClose={onClose} title="Add from a screenshot">
      <div>
        {/* Screenshot — stays visible while you type */}
        <div onClick={() => fileRef.current && fileRef.current.click()}
          style={{border:"2px dashed " + (preview ? C.sky : C.line),
            borderRadius:14,padding:preview ? "6px" : "16px",
            textAlign:"center",cursor:"pointer",
            background:preview ? C.surfaceAlt : C.surfaceAlt,marginBottom:14,
            display:"flex",alignItems:"center",justifyContent:"center",minHeight:56}}>
          {preview
            ? <img src={preview} alt="plan"
                style={{maxWidth:"100%",maxHeight:190,borderRadius:9,objectFit:"contain"}} />
            : <div style={{fontSize:12,color:C.inkSoft}}>
                <strong>Add a screenshot of your plan</strong> (optional)
                <div style={{fontSize:11,color:C.inkMuted,marginTop:3}}>
                  It stays on screen while you type the exercises below
                </div>
              </div>}
        </div>
        <input ref={fileRef} type="file" accept="image/*" style={{display:"none"}}
          onChange={e => e.target.files && e.target.files[0] && handleFile(e.target.files[0])} />

        <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,
          textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:5}}>
          Exercises {"\u00B7"} one per line
        </div>
        <div style={{background:C.surfaceAlt,borderRadius:10,padding:"8px 12px",
          marginBottom:8,fontSize:11,color:C.inkMuted,lineHeight:1.7,
          fontFamily:"monospace",whiteSpace:"pre"}}>
{"Warm Up:\nCat Cow\nSuperset 1:\nLat Pulldown 3x10 68kg\nPlank 3x30 sec"}
        </div>
        <textarea value={text} onChange={e => setText(e.target.value)}
          placeholder={"Section name:\nExercise  sets x reps  weight kg"}
          style={{width:"100%",background:C.surfaceAlt,
            border:"1.5px solid " + (exCnt ? C.sage : C.line),
            borderRadius:13,padding:"11px 13px",fontSize:13,color:C.ink,
            resize:"vertical",minHeight:140,outline:"none",
            fontFamily:"monospace",lineHeight:1.7,boxSizing:"border-box",
            marginBottom:10}} />
        <div style={{fontSize:12,color:exCnt ? C.sageDark : C.inkMuted,marginBottom:14}}>
          {exCnt ? exCnt + " exercise" + (exCnt === 1 ? "" : "s") + " in " + secs.length
            + " section" + (secs.length === 1 ? "" : "s") + ". Next, name it and check each one."
            : "Nothing read yet."}
        </div>
        <div style={{display:"flex",gap:10}}>
          <Btn label="Cancel" onClick={onClose} style={{flex:1}} />
          <Btn label={"Review \u2192"} onClick={toEditor} primary disabled={!exCnt} style={{flex:2}} />
        </div>
      </div>
    </Sheet>
  );
}

/* ============================================================
   GOAL RING — weekly target progress
============================================================ */
/* Default weekly goals (#6) — overridable per-user via profile.goals. */
/* "other" is the catch-all weekly target (#v4.9.9): rides, swims, HIIT and
   anything logged as Other — everything the four named rings don't count.
   It defaults to 0, meaning off, so a fifth ring only appears once asked for;
   the others have a floor of 1 and cannot be switched off this way. */
const DEFAULT_GOALS = { strength: 3, runs: 2, walks: 2, mobility: 2, other: 0 };
/* Every target can be 0, which hides its ring (#v4.10.4). Read with an
   explicit "was it set" check: the old `+g.x || DEFAULT` treated a stored 0
   as missing and quietly put the default back. */
function getGoals(profile) {
  const g = (profile && profile.goals) || {};
  const pick = k => {
    const n = (g[k] === undefined || g[k] === null || g[k] === "") ? DEFAULT_GOALS[k] : +g[k];
    return Math.max(0, Math.min(14, isNaN(n) ? DEFAULT_GOALS[k] : n));
  };
  return { strength: pick("strength"), runs: pick("runs"), walks: pick("walks"),
           mobility: pick("mobility"), other: pick("other") };
}

/* What each Home ring counts, for any list of sessions (#v4.14.0). Home's
   rings and the Stats streak both use this, so they can never disagree. */
const isCoreSession = s =>
  isMobilityWorkout(s) ||
  (s.type === "strength" && /core|yoga|mobility|pilates|stretch/i.test(s.label || ""));
function goalCounts(list) {
  const RING_ACTS = [ACT.strength, ACT.run, ACT.walk, ACT.core];
  return {
    // Imported sports (type "workout", e.g. "Rowing workout") are Other, not strength (#v4.21.0)
    strength: list.filter(s => (s.type === "workout" || s.type === "strength") && !isCoreSession(s)
                              && actCfg(s) !== ACT.other).length,
    runs:     list.filter(s => s.type === "run" && !/walk|cycle|swim/i.test(s.label || "")).length,
    walks:    list.filter(s => s.type === "run" && /walk/i.test(s.label || "")).length,
    mobility: list.filter(isCoreSession).length,
    other:    list.filter(s => s.type !== "stats" && RING_ACTS.indexOf(actCfg(s)) < 0).length,
  };
}
const GOAL_KEYS = ["strength", "runs", "walks", "mobility", "other"];
/* Weekly targets as they stood each week (#v4.15.0): { "Monday ISO": goals }.
   Written whenever the targets are seen or changed, so editing a goal only
   moves the bar from that week on. Weeks before the first entry use it. */
const GOAL_HIST_KEY = "logit_v1_goal_hist";
function readGoalHist() {
  try { return JSON.parse(localStorage.getItem(GOAL_HIST_KEY) || "{}") || {}; } catch (e) { return {}; }
}
function recordGoals(goals) {
  const h = readGoalHist(), k = weekStartISO(todayISO());
  if (JSON.stringify(h[k]) !== JSON.stringify(goals)) {
    /* Changing this week's targets must not rewrite the weeks before it
       (#v4.22.0). If nothing older is on record, what this week held until
       now becomes the baseline for every earlier week ("0000-00-00" sorts first). */
    if (h[k] && !Object.keys(h).some(x => x < k)) h["0000-00-00"] = h[k];
    h[k] = goals; storeJSON(GOAL_HIST_KEY, h);
  }
}
function goalsForWeek(hist, wk, fallback) {
  const ks = Object.keys(hist || {}).sort();
  let pick = null;
  for (const k of ks) { if (k <= wk) pick = k; else break; }
  return pick ? hist[pick] : ks.length ? hist[ks[0]] : fallback;
}
const weekHit = (c, goals) => GOAL_KEYS.every(k => !(goals[k] > 0) || c[k] >= goals[k]);
/* Weeks (Mon-Sun) with every ring closed, each against that week's targets.
   The week in progress counts once it's hit and doesn't break a streak while
   it's still open; a week with every target off is skipped. */
function goalStreak(sessions, goals, hist) {
  if (!GOAL_KEYS.some(k => goals[k] > 0)) return null;
  const byWeek = {};
  sessions.forEach(s => { if (s.date && s.type !== "stats") (byWeek[weekStartISO(s.date)] = byWeek[weekStartISO(s.date)] || []).push(s); });
  const firsts = Object.keys(byWeek).sort();
  if (!firsts.length) return null;
  const thisWk = weekStartISO(todayISO());
  const weeks = [];
  for (let d = new Date(firsts[0] + "T12:00:00"); localISO(d) <= thisWk; d.setDate(d.getDate() + 7)) {
    const k = localISO(d), c = goalCounts(byWeek[k] || []);
    const g = k === thisWk ? goals : goalsForWeek(hist, k, goals);
    const off = !GOAL_KEYS.some(x => g[x] > 0);
    weeks.push({ k, c, g, off, hit: !off && weekHit(c, g), open: k === thisWk });
  }
  let best = 0, run = 0;
  weeks.forEach(w => { if (w.hit) { run++; best = Math.max(best, run); } else if (!w.open && !w.off) run = 0; });
  let cur = 0;
  for (let i = weeks.length - 1; i >= 0; i--) {
    const w = weeks[i];
    if (w.hit) cur++; else if (w.open || w.off) continue; else break;
  }
  const done = weeks.filter(w => !w.open && !w.off).slice(-52);   // the last year, not since 2014 imports
  return { cur, best, weeks, hitCount: done.filter(w => w.hit).length, total: done.length,
    open: weeks[weeks.length - 1] };
}

function GoalRing({ value, target, col, label }) {
  const pct  = target > 0 ? Math.min(1, value / target) : 0;
  const R    = 22, circ = 2 * Math.PI * R;
  const done = value >= target;
  return (
    <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
      <div style={{position:"relative",width:54,height:54,
        display:"flex",alignItems:"center",justifyContent:"center"}}>
        <svg width={54} height={54}
          style={{position:"absolute",top:0,left:0,transform:"rotate(-90deg)"}}>
          <circle cx={27} cy={27} r={R} fill="none" stroke={C.sagePale} strokeWidth={4.5} />
          <circle cx={27} cy={27} r={R} fill="none" stroke={col} strokeWidth={4.5}
            strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)}
            strokeLinecap="round" style={{transition:"stroke-dashoffset 0.6s"}} />
        </svg>
        <div style={{textAlign:"center"}}>
          <span style={{fontFamily:FONT.display,fontSize:15,
            color:done ? col : C.ink,lineHeight:1}}>{value}</span>
          <span style={{fontSize:11,color:C.inkMuted}}>/{target}</span>
        </div>
      </div>
      {/* Tight tracking and no wrap: at the 11px floor "STRENGTH ✓" would
         otherwise break to a second line and knock the rings out of line. */}
      <div style={{fontSize:11,color:done ? col : C.inkMuted,fontWeight:600,
        textTransform:"uppercase",letterSpacing:"0.01em",whiteSpace:"nowrap"}}>
        {done ? label + " \u2713" : label}
      </div>
    </div>
  );
}

function HomeScreen({ sessions, onAddSession, onDeleteSession, onEditSession, onStart, onAddWorkout, profile, wks }) {
  const [sel,        setSel]        = useState(null);   // selected day ISO — opens day sheet
  const [modal,      setModal]      = useState(null);   // null | workout | run | stats
  const [logKind,    setLogKind]    = useState("run");  // run | walk — which the run sheet logs
  const [wkFilter,   setWkFilter]   = useState(null);   // strength | mobility — filters the workout picker
  const [scan, setScan] = useState(null);           // screenshot sheet: null | {hint} (#v4.21.0)
  const [showUpload, setShowUpload] = useState(false);
  const [showLive,   setShowLive]   = useState(false);   // build-from-library sheet
  const [showHiit,   setShowHiit]   = useState(false);   // build-a-HIIT sheet
  const [hiitPreview, setHiitPreview] = useState(null);  // HIIT workout to run in timer
  const [editing,    setEditing]    = useState(null);   // session being edited
  const [runDetail,  setRunDetail]  = useState(null);   // run whose details popup is open
  const [calMonth,   setCalMonth]   = useState(() => {
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() };
  });

  // Best run distance — for the 🏆 BEST badge
  const bestRunDist = (() => {
    const ds = sessions.filter(s => s.type === "run" && s.distance
      && !/walk/i.test(s.label || "")).map(s => s.distance);
    return ds.length ? Math.max(...ds) : null;
  })();

  const hr       = new Date().getHours();
  const greetingBase = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
  const greetingName = profile && profile.firstName ? profile.firstName : "";

  // ── Weekly goals (Mon-Sun week) ──
  const wkStart = (() => {
    const d = new Date(); const dow = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - dow);
    return localISO(d);
  })();
  const wkSess  = sessions.filter(s => s.date >= wkStart);
  const wkC = goalCounts(wkSess);
  const wkStrengthN = wkC.strength, wkRunsN = wkC.runs, wkWalksN = wkC.walks, wkCoreN = wkC.mobility;
  /* Everything the four rings above don't count: rides, swims, HIIT and
     anything logged as Other. Asked of actCfg — the same function that
     colours the calendar — rather than re-deriving it, so the ring can't
     disagree with the dots, and a new activity type is counted here the
     day it is added instead of quietly going missing. */
  const wkOtherN = wkC.other;
  const goals = getGoals(profile);   // user-settable weekly targets (#6)
  /* Last week's result, Monday to Wednesday until dismissed (#v4.15.0) */
  const [lastSeen, setLastSeen] = usePersist("logit_v1_lastwk_seen", "");
  const lastWeek = (() => {
    const dow = (new Date().getDay() + 6) % 7;
    if (dow > 2 || lastSeen === wkStart) return null;
    const st = goalStreak(sessions, goals, readGoalHist());
    const w = st && st.weeks.length > 1 ? st.weeks[st.weeks.length - 2] : null;
    if (!w || w.off || w.k !== weekStartISO(localISO(new Date(Date.now() - 7 * 864e5)))) return null;
    const NAME = { strength: ["strength session", "strength sessions"], runs: ["run", "runs"],
      walks: ["walk", "walks"], mobility: ["mobility session", "mobility sessions"], other: ["other", "others"] };
    const short = GOAL_KEYS.filter(k => w.g[k] > 0 && w.c[k] < w.g[k])
      .map(k => { const n = w.g[k] - w.c[k]; return n + " " + NAME[k][n > 1 ? 1 : 0]; });
    let run = 0;
    for (let i = st.weeks.length - 2; i >= 0 && (st.weeks[i].hit || st.weeks[i].off); i--) if (st.weeks[i].hit) run++;
    return { hit: w.hit, short, run };
  })();

  const sm = {};
  sessions.forEach(s => { if (!sm[s.date]) sm[s.date] = []; sm[s.date].push(s); });

  const { y, m } = calMonth;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const firstDOW    = (new Date(y, m, 1).getDay() + 6) % 7;
  const isoFor = d => y + "-" + pad2(m + 1) + "-" + pad2(d);
  const todayStr = todayISO();
  /* Six-row months take the height of five (#v4.11.0), so Home still fits one
     screen. Weeks wholly ahead of today with nothing logged give up the space
     first; what is left is shared evenly. Heights are multiples of cell width. */
  const rowOf = d => Math.floor((firstDOW + d - 1) / 7);
  const cellH = (() => {
    const FULL = 1.3, rows = rowOf(daysInMonth) + 1;
    if (rows < 6) return () => FULL;
    const spare = Array(rows).fill(true);
    for (let d = 1; d <= daysInMonth; d++) {
      if (isoFor(d) <= todayStr || sm[isoFor(d)]) spare[rowOf(d)] = false;
    }
    const n = spare.filter(Boolean).length, budget = FULL * 5 - 0.04;   // less one row gap
    const low  = n ? Math.max(0.7, (budget - FULL * (rows - n)) / n) : 0;
    const high = n < rows ? (budget - low * n) / (rows - n) : 0;
    return d => (spare[rowOf(d)] ? low : high);
  })();
  const firstSessionDate = sessions.length
    ? sessions.reduce((min, s) => (s.date && s.date < min ? s.date : min), "9999")
    : todayStr;
  const selS = sel ? (sm[sel] || []) : [];

  function add(s) { onAddSession(s); setModal(null); }

  /* "Add from a screenshot" (#v4.21.0) — in the day sheet and at the top of
     each log form; `hint` is that form's kind, used if the screenshot doesn't say */
  function ScanButton({ hint, big }) {
    return (
      <>
        <button onClick={() => { haptic(8); setScan({ hint }); }}
          style={{width:"100%",display:"flex",alignItems:"center",gap:11,padding:"13px 14px",
            background:C.sageFog,border:"1.5px dashed " + C.sageLight,borderRadius:13,
            cursor:"pointer",fontFamily:FONT.ui,marginBottom:big ? 12 : 14}}>
          <span aria-hidden="true" style={{fontSize:17}}>{"\uD83D\uDCF7"}</span>
          <div style={{textAlign:"left"}}>
            <div style={{fontSize:13,fontWeight:700,color:C.sageDark}}>Add from a screenshot</div>
            <div style={{fontSize:11,color:C.inkMuted}}>One or several, any days — Apple Fitness, Strava or similar</div>
          </div>
        </button>
        {!big && (
          <div style={{textAlign:"center",fontSize:11,color:C.inkMuted,
            textTransform:"uppercase",letterSpacing:"0.1em",margin:"0 0 12px"}}>
            or enter manually
          </div>
        )}
      </>
    );
  }

  /* Anything without a button of its own (#v4.8.4) — skiing, rowing, a racket
     game, a class. Duration is what every activity has, so that is the required
     field and distance is optional: there is no distance in a game of squash.
     The session is stored with type "other" rather than relying on the sport
     list to recognise whatever gets typed in. */
  function LogOtherForm() {
    const [f, setF] = useState({name:"", date: sel || todayISO(), duration:"", distance:"", calories:""});
    const upd = (k, v) => setF(p => ({...p, [k]:v}));
    const name = f.name.trim();
    const swim = isSwimName(name);                     // swims stay metric
    const km = !+f.distance ? null : swim ? +f.distance : distIn(+f.distance);
    const estCal = (!f.calories && f.duration)
      ? estimateCalories({ kind: "other", distanceKm: km,
          duration: f.duration, weightKg: profile && profile.weightKg })
      : null;
    const SUGGEST = ["Swim", "Rowing", "Skiing", "Tennis", "Football", "Climbing", "Golf", "Boxing"];
    return (
      <div>
        <ScanButton hint="workout" />
        <Field label="Activity" value={f.name} onChange={v=>upd("name",v)}
          placeholder="Skiing, rowing, tennis…" />
        <div style={{display:"flex",flexWrap:"wrap",gap:6,margin:"-6px 0 14px"}}>
          {SUGGEST.map(x => (
            <button key={x} onClick={() => { haptic(6); upd("name", x); }}
              style={{background:f.name === x ? C.sageFog : C.surface,
                border:"1px solid " + (f.name === x ? C.sagePale : C.line),
                borderRadius:999,padding:"6px 12px",cursor:"pointer",
                fontFamily:FONT.ui,fontSize:12,color:f.name === x ? C.sageDark : C.inkMid}}>
              {x}
            </button>
          ))}
        </div>
        <Field label="Date" type="date" value={f.date} onChange={v=>upd("date",v)} />
        <Field label="Duration" value={f.duration} onChange={v=>upd("duration",v)}
          placeholder="45:00" />
        <Field label="Distance" type="number" value={f.distance}
          onChange={v=>upd("distance",v)} placeholder="optional" unit={swim ? "km" : DIST_UNIT} />
        <Field label="Calories" type="number" value={f.calories}
          onChange={v=>upd("calories",v)} placeholder="auto" unit="kcal" />
        {estCal && (
          <div style={{display:"flex",alignItems:"center",gap:7,margin:"-4px 0 14px",
            padding:"9px 12px",background:C.sageFog,borderRadius:10}}>
            <Ic n="fire" sz={13} col={C.terracotta} />
            <span style={{fontSize:12,color:C.inkMid}}>
              Estimated <strong style={{color:C.terracotta}}>~{estCal} kcal</strong>
              {profile && profile.weightKg ? "" : " — add your weight in Settings for a closer figure"}
            </span>
          </div>
        )}
        <Btn label="Save activity" primary full
          onClick={() => {
            if (!name || !f.duration) return;
            let cal = +f.calories || 0, calEst = false;
            if (!cal) {
              const est = estimateCalories({ kind: "other", distanceKm: km,
                duration: f.duration, weightKg: profile && profile.weightKg });
              if (est) { cal = est; calEst = true; }
            }
            /* If what they typed IS a first-class activity, file it there —
               a swim logged here should join the swims, not sit in Other,
               and should get min/100m pacing like an imported one. Stored in
               the same shape the importer uses, so dedupe sees them alike. */
            const KNOWN = [[/swim/i, "swim"], [/cycl|bike|ride/i, "cycle"],
                           [/\bwalk/i, "walk"], [/\brun|jog/i, "run"]];
            const hit = KNOWN.find(([re]) => re.test(name));
            const kind = hit ? hit[1] : null;
            add(kind
              ? { id: Date.now(), type: "run",
                  label: (km ? km.toFixed(2) + "km " : "") + kind,
                  date: f.date, duration: f.duration,
                  distance: km,
                  pace: (kind !== "cycle" && km && f.duration)
                        ? calcPace(km, f.duration) : null,
                  calories: cal || null, caloriesEstimated: calEst }
              : { id: Date.now(), type: "other",
                  label: (km ? km.toFixed(2) + "km " : "") + name,
                  date: f.date, duration: f.duration,
                  distance: km,
                  calories: cal || null, caloriesEstimated: calEst });
          }} />
        {(!name || !f.duration) && (
          <div style={{fontSize:11,color:C.inkMuted,textAlign:"center",marginTop:10}}>
            An activity name and a duration are needed.
          </div>
        )}
      </div>
    );
  }

  function LogRunForm() {
    const isWalk  = logKind === "walk";
    const isCycle = logKind === "cycle";
    const verb    = isCycle ? "cycle" : isWalk ? "walk" : "run";
    const noun    = isCycle ? "Cycle" : isWalk ? "Walk" : "Run";
    const [f, setF] = useState({date: sel || todayISO(), distance:"", duration:"", calories:""});
    const upd = (k, v) => setF(p => ({...p, [k]:v}));
    const km = f.distance ? distIn(+f.distance) : 0;
    // Live calorie preview so it's clear they're calculated for you.
    const estCal = (!f.calories && f.distance && f.duration)
      ? estimateCalories({ kind: verb, distanceKm: km,
          duration: f.duration, weightKg: profile && profile.weightKg })
      : null;
    return (
      <div>
        <ScanButton hint={logKind} />
        <Field label="Date" type="date" value={f.date} onChange={v=>upd("date",v)} />
        <Field label="Distance" type="number" value={f.distance}
          onChange={v=>upd("distance",v)} placeholder={isMi() ? (isCycle ? "11.5" : "3.2") : (isCycle ? "18.5" : "5.2")} unit={DIST_UNIT} />
        <Field label="Duration" value={f.duration} onChange={v=>upd("duration",v)}
          placeholder={isCycle ? "45:00" : "28:30"} />
        <Field label="Calories" type="number" value={f.calories}
          onChange={v=>upd("calories",v)} placeholder="auto" unit="kcal" />
        {estCal && (
          <div style={{display:"flex",alignItems:"center",gap:7,margin:"-4px 0 14px",
            padding:"9px 12px",background:C.sageFog,borderRadius:10}}>
            <Ic n="fire" sz={13} col={C.terracotta} />
            <span style={{fontSize:12,color:C.inkMid}}>
              Estimated <strong style={{color:C.terracotta}}>~{estCal} kcal</strong>
              {profile && profile.weightKg ? "" : " — add your weight in Settings for a closer figure"}
            </span>
          </div>
        )}
        <Btn label={"Save " + noun} primary full onClick={() => {
          if (!f.distance) return;
          let cal = +f.calories || 0;
          let calEst = false;
          if (!cal) {
            const est = estimateCalories({ kind: verb, distanceKm: km,
              duration: f.duration, weightKg: profile && profile.weightKg });
            if (est) { cal = est; calEst = true; }
          }
          add({id:Date.now(), type:"run", label:(isMi() ? km : f.distance)+"km "+verb,
            date:f.date, distance:km, duration:f.duration,
            pace: (!isCycle && f.duration) ? calcPace(km, f.duration) : null,
            speed: (isCycle && f.duration && durToSeconds(f.duration))
              ? +(km / (durToSeconds(f.duration)/3600)).toFixed(1) : null,
            calories:cal, caloriesEstimated:calEst});
        }} />
      </div>
    );
  }

  function LogStatsForm() {
    const [f, setF] = useState({date: sel || todayISO(), steps:"", calories:""});
    const upd = (k, v) => setF(p => ({...p, [k]:v}));
    return (
      <div>
        <Field label="Date" type="date" value={f.date} onChange={v=>upd("date",v)} />
        <Field label="Steps" type="number" value={f.steps}
          onChange={v=>upd("steps",v)} placeholder="8500" />
        <Field label="Calories" type="number" value={f.calories}
          onChange={v=>upd("calories",v)} placeholder="2100" unit="kcal" />
        <Btn label="Save Stats" primary full onClick={() => {
          add({id:Date.now(), type:"stats", label:"Daily stats",
            date:f.date, steps:+f.steps||0, calories:+f.calories||0});
        }} />
      </div>
    );
  }

  return (
    <div style={{padding:"14px 18px 10px",overflowY:"auto"}}>
      {/* ── Log modals ── */}
      <Sheet open={modal==="run"}   onClose={() => setModal(null)} title={logKind === "cycle" ? "Log a Cycle" : logKind === "walk" ? "Log a Walk" : "Log a Run"}>
        <LogRunForm />
      </Sheet>
      <Sheet open={modal==="other"} onClose={() => setModal(null)} title="Log an Activity">
        <LogOtherForm />
      </Sheet>
      <Sheet open={modal==="stats"} onClose={() => setModal(null)} title="Log Daily Stats">
        <LogStatsForm />
      </Sheet>
      <ScreenshotLogSheet open={!!scan} onClose={() => setScan(null)} day={sel || todayISO()}
        hint={scan && scan.hint} existing={sessions}
        onSave={list => { list.forEach(s => onAddSession(s)); setScan(null); setModal(null); }} />
      <WorkoutBuilderSheet open={showUpload} onClose={() => setShowUpload(false)} onSaveWorkout={onAddWorkout} />
      <LiveBuilderSheet open={showLive} onClose={() => setShowLive(false)} onSaveWorkout={onAddWorkout} />
      <HiitBuilderSheet open={showHiit} onClose={() => setShowHiit(false)}
        onSaveWorkout={onAddWorkout} onStartPreview={wk => setHiitPreview(wk)} />
      <HiitTimer open={!!hiitPreview} workout={hiitPreview}
        onClose={() => setHiitPreview(null)}
        onComplete={wk => {
          onAddSession({
            id: Date.now(), type: "workout", workoutId: wk.id,
            label: wk.label, date: sel || todayISO(),
            setsCompleted: (wk.exercises || []).length || 1,
            totalSets: (wk.exercises || []).length || 1,
            hiit: true, mode: wk.mode, note: "HIIT · " + (wk.mode || "").toUpperCase(),
          });
        }} />

      {/* ── Edit session sheet ── */}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Edit session">
        {editing && (() => {
          const e = editing;
          const set = (k, v) => setEditing(p => ({ ...p, [k]: v }));
          const isRun = e.type === "run";
          return (
            <div>
              <div style={{fontSize:13,fontWeight:600,color:C.ink,marginBottom:14}}>
                {sessLabel(e)}
              </div>
              <Field label="Date" type="date" value={e.date}
                onChange={v => set("date", v)} />
              {isRun && (
                <div>
                  {/* What is typed is held as typed; distance beside it is always km */}
                  <Field label={"Distance (" + (isSwimName(e.label) ? "km" : DIST_UNIT) + ")"} type="number"
                    value={e.distTyped != null ? e.distTyped
                      : !e.distance ? "" : isSwimName(e.label) ? e.distance : distNum(e.distance)}
                    onChange={v => setEditing(p => ({ ...p, distTyped: v,
                      distance: v === "" ? null : isSwimName(p.label) ? +v : distIn(+v) }))}
                    placeholder={isMi() ? "3.2" : "5.2"} />
                  <Field label="Duration" value={e.duration || ""}
                    onChange={v => set("duration", v)} placeholder="28:30" />
                  <Field label="Calories" type="number" value={e.calories || ""}
                    onChange={v => set("calories", v === "" ? 0 : +v)} placeholder="320" />
                  <Field label="Avg HR" type="number" value={e.avgHR || e.avg_hr || ""}
                    onChange={v => set("avgHR", v === "" ? null : +v)} placeholder="150" />
                </div>
              )}
              {(e.type === "stats") && (
                <div>
                  <Field label="Steps" type="number" value={e.steps || ""}
                    onChange={v => set("steps", v === "" ? 0 : +v)} placeholder="8500" />
                  <Field label="Calories" type="number" value={e.calories || ""}
                    onChange={v => set("calories", v === "" ? 0 : +v)} placeholder="2100" />
                </div>
              )}
              <Field label="Note" value={e.note && e.note !== "Quick-logged" ? e.note : ""}
                onChange={v => set("note", v)} placeholder="How did it feel?" />
              <div style={{display:"flex",gap:10,marginTop:6}}>
                <Btn label="Delete" onClick={() => { onDeleteSession(e.id); setEditing(null); }}
                  style={{flex:1}} />
                <Btn label="Save changes" primary onClick={() => {
                  const { distTyped, ...out } = e;
                  if (isRun && out.distance) {
                    // A ride or swim keeps its kind — this used to turn both into runs
                    const kind = IS_CYCLE(out) ? "cycle" : IS_SWIM(out) ? "swim" : IS_WALK(out) ? "walk" : "run";
                    out.label = out.distance + "km " + kind;
                    // Pace and speed follow the corrected figures
                    const was = sessions.find(x => x.id === out.id) || {};
                    if (was.distance !== out.distance || was.duration !== out.duration) {
                      out.speed = null;
                      out.pace = (kind === "run" || kind === "walk") ? calcPace(out.distance, out.duration) : null;
                    }
                  }
                  onEditSession(out); setEditing(null);
                }} style={{flex:2}} icon="check" />
              </div>
            </div>
          );
        })()}
      </Sheet>

      {/* ── Quick-log workout sheet ── */}
      <Sheet open={modal === "workout"} onClose={() => { setModal(null); setWkFilter(null); }}
        title={(wkFilter === "mobility" ? "Log Mobility - " : wkFilter === "hiit" ? "Log HIIT - " : "Log Strength - ") + new Date((sel||todayISO()) + "T12:00:00").toLocaleDateString("en-GB", {weekday:"short", day:"numeric", month:"short"})}>
        <div style={{marginBottom:8,fontSize:12,color:C.inkSoft,lineHeight:1.5}}>
          Tap a workout to log it as completed on this date.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:16,marginTop:14}}>
          {groupWorkouts(wks)
            .filter(folder => wkFilter === "mobility" ? folder.id === "mobility"
              : wkFilter === "hiit" ? folder.id === "hiit"
              : (folder.id !== "mobility" && folder.id !== "hiit"))
            .map(folder => (
            <div key={folder.id}>
              {/* Folder header — mirrors the Train page */}
              <div style={{display:"flex",alignItems:"center",gap:9,marginBottom:8,padding:"0 2px"}}>
                <div style={{width:26,height:26,borderRadius:8,
                  background:ACT_ICON_COL[folderIconKind(folder.id)] + "1A",
                  display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                  <ActIcon kind={folderIconKind(folder.id)} sz={15} />
                </div>
                <span style={{fontSize:13,fontWeight:700,color:C.ink}}>{folder.label}</span>
                <span style={{fontSize:11,color:C.inkMuted}}>{folder.workouts.length}</span>
              </div>
              <div style={{display:"flex",flexDirection:"column",gap:8}}>
                {folder.workouts.map(wk => (
                  <button key={wk.id}
                    onClick={() => {
                      add({
                        id: Date.now(), type: "workout", workoutId: wk.id,
                        label: wk.label, date: sel || todayISO(),
                        setsCompleted: (wk.sections || []).reduce((a,s) => a + s.exercises.reduce((b,e) => b + e.sets, 0), 0),
                        totalSets:     (wk.sections || []).reduce((a,s) => a + s.exercises.reduce((b,e) => b + e.sets, 0), 0),
                        quickLogged: true, note: "Quick-logged",
                      });
                      setWkFilter(null);
                    }}
                    style={{display:"flex",alignItems:"center",gap:14,padding:"13px 15px",
                      background:C.surface,border:"1px solid "+C.lineSoft,
                      borderRadius:14,cursor:"pointer",textAlign:"left",fontFamily:FONT.ui}}>
                    <div style={{width:42,height:42,borderRadius:12,
                      background:ACT_ICON_COL[workoutIconKind(wk)] + "1A",
                      display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                      <ActIcon kind={workoutIconKind(wk)} sz={21} />
                    </div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:15,fontWeight:600,color:C.ink}}>{wk.name || wk.label}</div>
                      <div style={{fontSize:11,color:C.inkMuted,marginTop:2}}>
                        {wk.cardio
                          ? (wk.steps || []).length + " steps"
                          : (wk.sections || []).reduce((a,s) => a + s.exercises.length, 0) + " exercises"}
                      </div>
                    </div>
                    <div style={{color:C.sageLight,fontSize:17}}>{"\u203A"}</div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        {/* Build options live inside the entry flow */}
        <div style={{display:"flex",flexDirection:"column",gap:8,marginTop:14}}>
          <button onClick={() => {
              const f = wkFilter; setModal(null); setWkFilter(null);
              if (f === "hiit") setShowHiit(true); else setShowLive(true);
            }}
            style={{width:"100%",display:"flex",alignItems:"center",gap:11,padding:"13px 14px",
              background:C.sageFog,border:"1.5px dashed " + C.sageLight,borderRadius:13,
              cursor:"pointer",fontFamily:FONT.ui}}>
            <span style={{fontSize:17}}>{"🏗️"}</span>
            <div style={{textAlign:"left"}}>
              <div style={{fontSize:13,fontWeight:700,color:C.sageDark}}>
                Build a {wkFilter === "hiit" ? "HIIT workout" : "workout"}
              </div>
              <div style={{fontSize:11,color:C.inkMuted}}>
                {wkFilter === "hiit" ? "Design an EMOM, AMRAP or Tabata" : "Pick exercises, sets, reps and rest"}
              </div>
            </div>
          </button>
          {wkFilter !== "hiit" && (
            <button onClick={() => { setModal(null); setShowUpload(true); }}
              style={{width:"100%",display:"flex",alignItems:"center",gap:11,padding:"13px 14px",
                background:C.surface,border:"1px solid " + C.line,borderRadius:13,
                cursor:"pointer",fontFamily:FONT.ui}}>
              <span style={{fontSize:17}}>{"📷"}</span>
              <div style={{textAlign:"left"}}>
                <div style={{fontSize:13,fontWeight:700,color:C.ink}}>Build from a screenshot</div>
                <div style={{fontSize:11,color:C.inkMuted}}>Add a new workout from a plan photo</div>
              </div>
            </button>
          )}
        </div>
      </Sheet>
      <Sheet open={!!sel && modal===null && !scan && !showUpload && !showLive && !showHiit && !hiitPreview && !editing && !runDetail}
        onClose={() => setSel(null)}
        title={sel ? new Date(sel + "T12:00:00").toLocaleDateString("en-GB", {weekday:"long", day:"numeric", month:"long"}) : ""}>
        <ScanButton big />
        {/* Add buttons — match the legend: Run, Walk, Strength, Mobility, HIIT */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:16}}>
          {[
            {kind:"run",      label:"Run",      onClick:() => { setLogKind("run");  setModal("run"); }},
            {kind:"walk",     label:"Walk",     onClick:() => { setLogKind("walk"); setModal("run"); }},
            {kind:"cycle",    label:"Cycle",    onClick:() => { setLogKind("cycle"); setModal("run"); }},
            {kind:"strength", label:"Strength", onClick:() => { setWkFilter("strength"); setModal("workout"); }},
            {kind:"mobility", label:"Mobility", onClick:() => { setWkFilter("mobility"); setModal("workout"); }},
            {kind:"hiit",     label:"HIIT",     onClick:() => { setWkFilter("hiit"); setModal("workout"); }},
            {kind:"other",    label:"Other",    span:true, onClick:() => { setModal("other"); }},
          ].map(b => (
            <button key={b.kind} onClick={b.onClick}
              style={{display:"flex",alignItems:"center",gap:10,padding:"12px 14px",
                gridColumn: b.span ? "1 / -1" : "auto",
                background:C.surface,border:"1px solid " + C.line,borderRadius:13,
                cursor:"pointer",fontFamily:FONT.ui,textAlign:"left"}}>
              <div style={{width:32,height:32,borderRadius:9,
                background:ACT_ICON_COL[b.kind] + "1A",
                display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                <ActIcon kind={b.kind} sz={18} />
              </div>
              <span style={{fontSize:13,fontWeight:600,color:C.ink}}>{b.label}</span>
            </button>
          ))}
        </div>

        {/* Day sessions */}
        {selS.length === 0 ? (
          <div style={{textAlign:"center",padding:"20px 0 8px"}}>
            <div style={{fontSize:28,marginBottom:6}}>{"🌿"}</div>
            <div style={{fontSize:13,color:C.inkMuted}}>No activity logged this day</div>
          </div>
        ) : (
          <div style={{maxHeight:"45vh",overflowY:"auto"}}>
            {selS.map(s => (
              <SwipeToDelete key={s.id} onDelete={() => onDeleteSession(s.id)}>
                <SessionCard s={s} onDelete={onDeleteSession}
                  onEdit={() => setEditing(s)}
                  onOpen={() => setRunDetail(s)}
                  noMargin
                  isPB={s.type === "run" && s.distance && bestRunDist
                    && s.distance === bestRunDist && !/walk/i.test(s.label || "")} />
              </SwipeToDelete>
            ))}
          </div>
        )}
      </Sheet>

      {/* ── Run detail popup ── */}
      <RunDetailSheet s={runDetail} profile={profile}
        onClose={() => setRunDetail(null)}
        onEdit={(sess) => { setRunDetail(null); setEditing(sess); }}
        onDelete={(id) => { setRunDetail(null); onDeleteSession(id); }} />

      {/* ── Wordmark + greeting ── */}
      {/* Mark and greeting on one line across the top (#v4.10.2) */}
      <div className="fu" style={{marginBottom:8,display:"flex",
        alignItems:"center",justifyContent:"space-between",gap:11}}>
        <Mark sz={38} bare />
        <div style={{fontSize:17,lineHeight:1.2,fontFamily:FONT.ui,textAlign:"right",
          minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
          <span style={{color:C.inkSoft,fontWeight:500}}>{greetingBase}</span>
          {greetingName && (
            <span style={{color:C.sage,fontWeight:700,letterSpacing:"-0.01em"}}>
              {", " + greetingName}
            </span>
          )}
        </div>
      </div>

      {/* ── Weekly goal rings — one per target above zero (#v4.10.4) ── */}
      {(goals.strength + goals.runs + goals.walks + goals.mobility + goals.other) > 0 && (
      <Card className="fu" style={{padding:"11px 16px 9px",marginBottom:10,animationDelay:"0.06s"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:7}}>
          <span style={{fontSize:11,fontWeight:600,color:C.inkSoft,
            textTransform:"uppercase",letterSpacing:"0.1em"}}>
            This Week's Goals
          </span>
        </div>
        <div style={{display:"flex",gap:8}}>
          {goals.strength > 0 && <GoalRing value={wkStrengthN} target={goals.strength} col={ACT.strength.col} label="Strength" />}
          {goals.runs     > 0 && <GoalRing value={wkRunsN}     target={goals.runs}     col={ACT.run.col}      label="Runs" />}
          {goals.walks    > 0 && <GoalRing value={wkWalksN}    target={goals.walks}    col={ACT.walk.col}     label="Walks" />}
          {goals.mobility > 0 && <GoalRing value={wkCoreN}     target={goals.mobility} col={ACT.core.col}     label="Mobility" />}
          {goals.other    > 0 && <GoalRing value={wkOtherN}    target={goals.other}    col={ACT.other.col}    label="Other" />}
        </div>
        {lastWeek && (
          <div role="status" style={{display:"flex",alignItems:"center",gap:8,marginTop:8,paddingTop:7,
            borderTop:"1px solid " + C.lineSoft}}>
            <Ic n={lastWeek.hit ? "trophy" : "note"} sz={13} col={lastWeek.hit ? C.gold : C.inkMuted} />
            <span style={{flex:1,minWidth:0,fontSize:12,color:C.inkMid,lineHeight:1.35}}>
              {lastWeek.hit
                ? "Last week: every ring closed" + (lastWeek.run > 1 ? " \u00B7 " + lastWeek.run + "-week streak" : "")
                : "Last week: " + lastWeek.short.join(", ") + " short"}
            </span>
            <button onClick={() => { haptic(6); setLastSeen(wkStart); }} aria-label="Dismiss"
              style={{background:"none",border:"none",cursor:"pointer",padding:"2px 2px 2px 6px",display:"flex"}}>
              <Ic n="x" sz={13} col={C.inkMuted} />
            </button>
          </div>
        )}
      </Card>
      )}

      {/* ── Interactive Calendar — tap any day to view & log ── */}
      <Card className="fu" style={{padding:"10px 14px 11px",marginBottom:0,animationDelay:"0.08s"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:7}}>
          <button
            onClick={() => setCalMonth(({ y, m }) => m === 0 ? {y:y-1,m:11} : {y,m:m-1})}
            style={{background:"none",border:"none",cursor:"pointer",
              fontSize:20,color:C.inkSoft,padding:"0 6px",fontFamily:FONT.ui,lineHeight:1}}>
            {"\u2039"}
          </button>
          <div style={{fontSize:13,fontWeight:600,letterSpacing:"-0.01em"}}>
            <span style={{color:C.ink}}>{new Date(y, m).toLocaleDateString("en-GB", {month:"long"})}</span>
            {" "}<span style={{color:C.sage}}>{y}</span>
          </div>
          <button
            onClick={() => setCalMonth(({ y, m }) => m === 11 ? {y:y+1,m:0} : {y,m:m+1})}
            style={{background:"none",border:"none",cursor:"pointer",
              fontSize:20,color:C.inkSoft,padding:"0 6px",fontFamily:FONT.ui,lineHeight:1}}>
            {"\u203A"}
          </button>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",marginBottom:5}}>
          {["M","T","W","T","F","S","S"].map((d, i) => (
            <div key={i} style={{textAlign:"center",fontSize:11,fontWeight:700,color:C.inkMuted}}>
              {d}
            </div>
          ))}
        </div>

        <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:"2px 2px"}}>
          {Array.from({length:firstDOW}).map((_, i) => <div key={"e"+i} />)}
          {Array.from({length:daysInMonth}).map((_, i) => {
            const d   = i + 1;
            const iso = isoFor(d);
            const isToday = iso === todayStr;
            const daySessions = sm[iso] || [];
            const hasHiit     = daySessions.some(s => s.hiit || s.mode === "tabata" || s.mode === "emom" || s.mode === "amrap");
            const hasCore     = daySessions.some(s => isCoreSession(s) && !s.hiit);
            const hasStrength = daySessions.some(s =>
              (s.type === "strength" || s.type === "workout") && !isCoreSession(s) && !s.hiit
              && actCfg(s) !== ACT.other);
            const hasRun      = daySessions.some(s => actCfg(s) === ACT.run);
            const hasWalk     = daySessions.some(s => actCfg(s) === ACT.walk);
            const hasCycle    = daySessions.some(s => actCfg(s) === ACT.cycle);
            const hasSwim     = daySessions.some(s => actCfg(s) === ACT.swim);   // #v4.8.0
            const hasOther    = daySessions.some(s => actCfg(s) === ACT.other);  // #v4.8.2
            const active      = daySessions.length > 0;
            return (
              <button key={d} onClick={() => setSel(iso)}
                style={{aspectRatio:"1 / " + cellH(d),borderRadius:7,border:isToday ? "none" : active ? "1px solid " + C.sagePale : "1px solid transparent",
                  background:isToday ? C.sage : active ? C.sageFog : "transparent",
                  display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
                  cursor:"pointer",padding:0,fontFamily:FONT.ui}}>
                <div style={{fontSize:11,
                  fontWeight:isToday ? 700 : active ? 600 : 400,
                  color:isToday ? C.white : active ? C.sageDark : C.inkMuted,
                  lineHeight:1}}>
                  {d}
                </div>
                {active && (
                  <div style={{display:"flex",gap:1.5,marginTop:2.5,
                    justifyContent:"center",alignItems:"center",flexWrap:"wrap"}}>
                    {[
                      hasStrength && "strength",
                      hasHiit     && "hiit",
                      hasCore     && "mobility",
                      hasRun      && "run",
                      hasWalk     && "walk",
                      hasCycle    && "cycle",
                      hasSwim     && "swim",
                      hasOther    && "other",
                    ].filter(Boolean).map((kind, di) => (
                      <ActIcon key={di} kind={kind} sz={9.5}
                        col={isToday ? "#FFFFFF" : undefined} />
                    ))}
                  </div>
                )}
                {!active && !isToday && iso < todayStr && iso >= firstSessionDate && (
                  <div style={{fontSize:11,fontWeight:700,color:C.sageLight,
                    letterSpacing:"0.08em",marginTop:2,lineHeight:1}}>
                    REST
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div style={{marginTop:8,paddingTop:8,borderTop:"1px solid " + C.lineSoft}}>
          {/* Eight entries no longer fit one row at the 11px floor, so they
             wrap and centre instead of being squeezed. (#v4.8.2) */}
          <div style={{display:"flex",flexWrap:"wrap",justifyContent:"center",
            alignItems:"center",gap:"7px 13px"}}>
            {[
              {kind:"strength", label:"Strength"},
              {kind:"hiit",     label:"HIIT"},
              {kind:"mobility", label:"Mobility"},
              {kind:"run",      label:"Run"},
              {kind:"walk",     label:"Walk"},
              {kind:"cycle",    label:"Cycle"},
              {kind:"swim",     label:"Swim"},
              {kind:"other",    label:"Other"},
            ].map(item => (
              <div key={item.label} style={{display:"flex",alignItems:"center",gap:4}}>
                <ActIcon kind={item.kind} sz={13} />
                <span style={{fontSize:11,color:C.inkMuted,fontWeight:500}}>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Month in review (#v4.10.6, compact 4-up #v4.10.7) — follows the month the calendar shows */}
      {(() => {
        const pre = y + "-" + pad2(m + 1);
        const ms = sessions.filter(s => s.type !== "stats" && (s.date || "").startsWith(pre));
        const runKm = ms.filter(s => actCfg(s) === ACT.run)
          .reduce((a, s) => a + (+s.distance || 0), 0);
        const strMin = Math.round(ms.filter(s => actCfg(s) === ACT.strength)
          .reduce((a, s) => a + (s.durationSecs ? s.durationSecs : (durToSeconds(s.duration) || 0)), 0) / 60);
        // Active calories: whatever each session carries — Watch figure on imports,
        // the app's estimate on hand-logged runs. Sessions with none add nothing.
        const kcal = Math.round(ms.reduce((a, s) => a + (+s.calories || 0), 0));
        const nowD = new Date();
        const isNow = y === nowD.getFullYear() && m === nowD.getMonth();
        const mName = new Date(y, m).toLocaleDateString("en-GB", {month:"long"});
        const title = isNow ? "This month" : mName + (y !== nowD.getFullYear() ? " " + y : "");
        const tiles = [
          { k:"sessions", label:"Sessions", val:ms.length.toLocaleString("en-GB"), unit:"", col:C.sage,
            icon:<span style={{width:7,height:7,borderRadius:4,background:C.sage,flexShrink:0}} /> },
          { k:"run", label:"Run", val:distOut(runKm) >= 100 ? String(Math.round(distOut(runKm))) : distOut(runKm).toFixed(1), unit:DIST_UNIT, col:ACT.run.col,
            icon:<ActIcon kind="run" sz={11} /> },
          { k:"strength", label:"Strength", val:strMin.toLocaleString("en-GB"), unit:"min", col:ACT.strength.col,
            icon:<ActIcon kind="strength" sz={11} /> },
          { k:"kcal", label:"Active", val:kcal >= 10000 ? (kcal / 1000).toFixed(1) + "k" : kcal.toLocaleString("en-GB"), unit:"kcal", col:C.terracotta,
            icon:<Ic n="fire" sz={11} col={C.terracotta} sw={2} /> },
        ];
        return (
          <div className="fu" style={{marginTop:8}}>
            <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",
              margin:"0 2px 5px"}}>
              <span style={{fontSize:TYPE[0],fontWeight:600,color:C.inkSoft,
                textTransform:"uppercase",letterSpacing:"0.09em"}}>{title}</span>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4, minmax(0, 1fr))",gap:6}}>
              {tiles.map(t => (
                <div key={t.k} style={{background:C.surface,borderRadius:14,
                  border:"1px solid " + C.lineSoft,boxShadow:"0 2px 10px " + C.shadow,
                  padding:"9px 3px 9px 9px",display:"flex",flexDirection:"column",gap:7,
                  position:"relative",overflow:"hidden",minWidth:0}}>
                  <div style={{position:"absolute",left:0,top:0,bottom:0,width:3,background:t.col}} />
                  <div style={{display:"flex",alignItems:"center",gap:3,minWidth:0}}>
                    {t.icon}
                    <span style={{fontSize:TYPE[0],fontWeight:600,color:C.inkMuted,
                      whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{t.label}</span>
                  </div>
                  <div style={{display:"flex",alignItems:"baseline",gap:2,minWidth:0,whiteSpace:"nowrap"}}>
                    <span style={{fontFamily:FONT.display,fontSize:t.val.length >= 6 ? TYPE[3] : t.val.length >= 5 ? TYPE[4] : TYPE[5],
                      lineHeight:1,color:C.ink}}>{t.val}</span>
                    {t.unit && <span style={{fontSize:TYPE[0],color:C.inkSoft,fontWeight:500}}>{t.unit}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

    </div>
  );
}

/* ============================================================
   SHARE WORKOUT — app-to-app code, or a one-page plan to send anywhere
============================================================ */
function ShareWorkoutSheet({ wk, onClose }) {
  const [tab, setTab] = useState("anyone"); // anyone | app
  const [copied, setCopied] = useState("");
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  // All hooks must run every render, in the same order, BEFORE any early return.
  const aliveRef = useRef(true);
  useEffect(() => () => { aliveRef.current = false; }, []);
  if (!wk) return null;

  const shareText = workoutToShareText(wk);
  const code = encodeWorkout(wk);
  // Tap-to-open share link (#9): the app reads #w= on load and offers to add it.
  const shareBase = (typeof location !== "undefined") ? (location.origin + location.pathname) : "";
  const shareUrl = shareBase + "#w=" + encodeURIComponent(code);

  function copy(textToCopy, which) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(textToCopy).catch(() => {});
      } else {
        const ta = document.createElement("textarea");
        ta.value = textToCopy; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.focus(); ta.select();
        try { document.execCommand("copy"); } catch (e) {}
        document.body.removeChild(ta);
      }
      try { haptic(10); } catch (e) {}
      if (aliveRef.current) {
        setCopied(which);
        setTimeout(() => { if (aliveRef.current) setCopied(""); }, 1800);
      }
    } catch (e) { /* never let copy crash the app */ }
  }

  function nativeShare(textToShare, which) {
    // navigator.share must be called directly from the tap. Do NOT vibrate first
    // (breaks the iOS gesture), and do NOT vibrate in .then() (can throw on a
    // backgrounded page and crash the app). Guard everything.
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        const p = navigator.share({ text: textToShare });
        if (p && typeof p.catch === "function") {
          p.catch(err => {
            // AbortError = user dismissed the sheet on purpose; do nothing.
            if (err && err.name !== "AbortError") {
              try { copy(textToShare, which); } catch (e) {}
            }
          });
        }
      } else {
        copy(textToShare, which);
      }
    } catch (e) {
      // Synchronous throw (rare) — fall back to copying
      try { copy(textToShare, which); } catch (e2) {}
    }
  }

  return (
    <Sheet open={!!wk} onClose={onClose} title="Share workout">
      {/* Tabs */}
      <div style={{display:"flex",gap:6,background:C.surfaceAlt,borderRadius:11,
        padding:4,marginBottom:16}}>
        {[["anyone","📤 To anyone"],["app","🔗 To a Cadence user"]].map(([id, lbl]) => (
          <button key={id} onClick={() => setTab(id)}
            style={{flex:1,padding:"8px 0",border:"none",cursor:"pointer",borderRadius:8,
              fontFamily:FONT.ui,fontSize:12,fontWeight:600,
              background:tab === id ? C.surface : "transparent",
              color:tab === id ? C.ink : C.inkMuted,
              boxShadow:tab === id ? "0 1px 4px " + C.shadow : "none"}}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === "anyone" ? (
        <div>
          {/* One-page visual plan to screenshot */}
          <div id="share-card" style={{background:C.surface,
            border:"1px solid " + C.line,borderRadius:16,padding:"20px 18px",marginBottom:14}}>
            <div style={{display:"flex",alignItems:"center",gap:11,marginBottom:14,
              paddingBottom:13,borderBottom:"1px solid " + C.lineSoft}}>
              <div style={{width:46,height:46,borderRadius:13,
                background:ACT_ICON_COL[workoutIconKind(wk)] + "1A",
                display:"flex",alignItems:"center",justifyContent:"center"}}>
                <ActIcon kind={workoutIconKind(wk)} sz={22} />
              </div>
              <div style={{flex:1}}>
                <div style={{fontFamily:FONT.display,fontSize:20,color:C.ink,lineHeight:1.1}}>
                  {wk.name || wk.label}
                </div>
                <div style={{fontSize:11,color:C.inkMuted,marginTop:2}}>
                  {wk.cardio
                    ? (() => { const t = cardioTotal(wk.steps, wk.cardio);
                        return [t.km ? planDist(t.km, wk.cardio) : null,
                                t.mins ? Math.round(t.mins)+" min" : null].filter(Boolean).join(" \u00B7 "); })()
                    : (wk.sections || []).reduce((a, s) => a + s.exercises.length, 0) + " exercises"}
                  {" \u00B7 via Cadence"}
                </div>
              </div>
            </div>
            {wk.cardio && (wk.steps || []).map((st, si) => {
              const cfg = cardioStepCfg(st.kind);
              return (
                <div key={si} style={{display:"flex",alignItems:"center",gap:10,
                  padding:"6px 0",borderBottom:"1px solid " + C.lineSoft}}>
                  <span style={{width:7,height:7,borderRadius:4,background:cfg.col,flexShrink:0}} />
                  <span style={{fontSize:11,color:C.inkMuted,width:70,flexShrink:0}}>{cfg.label}</span>
                  <span style={{fontSize:13,color:C.ink,fontWeight:600}}>
                    {cardioStepText(st, wk.cardio)}
                  </span>
                </div>
              );
            })}
            {!wk.cardio && (wk.sections || []).map((sec, si) => (
              <div key={si} style={{marginBottom:13}}>
                <div style={{fontSize:11,fontWeight:700,color:C.sage,
                  textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:6}}>
                  {sec.title}
                </div>
                {sec.exercises.map((ex, ei) => (
                  <div key={ei} style={{display:"flex",justifyContent:"space-between",
                    alignItems:"baseline",padding:"4px 0",gap:10}}>
                    <span style={{fontSize:13,color:C.ink}}>{ex.name}</span>
                    <span style={{fontSize:11,color:C.inkSoft,whiteSpace:"nowrap",flexShrink:0}}>
                      {isTimeKind(exKind(ex.reps).kind) && <Ic n="timer" sz={10} col={C.inkSoft} sw={2} />}{" "}
                      {[ex.sets ? ex.sets + (ex.sets>1?" sets":" set") : null,
                        ex.reps && ex.reps !== "-" ? fmtTarget(ex.reps) : null,
                        ex.weight != null ? ex.weight + "kg" : null]
                        .filter(Boolean).join(" \u00B7 ")}
                    </span>
                  </div>
                ))}
              </div>
            ))}
            <div style={{textAlign:"center",fontSize:11,color:C.inkMuted,
              marginTop:6,paddingTop:10,borderTop:"1px solid " + C.lineSoft,
              letterSpacing:"0.15em",textTransform:"uppercase"}}>
              Cadence
            </div>
          </div>

          <div style={{display:"flex",gap:10}}>
            <Btn label={copied === "text" ? "Copied!" : "Copy as text"}
              onClick={() => copy(shareText, "text")} style={{flex:1}}
              icon={copied === "text" ? "check" : "copy"} />
            <Btn label="Share" primary onClick={() => nativeShare(shareText, "text")}
              style={{flex:1}} icon="share" />
          </div>
          <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginTop:12}}>
            {canShare
              ? <span><strong>Tip:</strong> "Share" opens your phone's share menu (Messages, WhatsApp, email…). To send the card above as an image, screenshot it.</span>
              : <span><strong>Note:</strong> your browser doesn't support the share menu, so "Share" copies the plan to your clipboard — paste it into any app. To send the card above as an image, screenshot it.</span>}
          </div>
        </div>
      ) : (
        <div>
          {/* Share link (#9) — opening it offers to add this workout, no paste needed */}
          <div style={{fontSize:13,color:C.inkMid,lineHeight:1.6,marginBottom:10}}>
            Send a link. When another Cadence user opens it, the app offers to add this
            workout — no copying or pasting.
          </div>
          <div onClick={() => copy(shareUrl, "link")}
            style={{background:C.surfaceAlt,border:"1.5px solid " + C.sageLight,
              borderRadius:12,padding:"12px 14px",marginBottom:10,cursor:"pointer",
              wordBreak:"break-all",fontSize:11,color:C.sageDark,lineHeight:1.5,
              maxHeight:84,overflowY:"auto"}}>
            {shareUrl}
          </div>
          <div style={{display:"flex",gap:10,marginBottom:18}}>
            <Btn label={copied === "link" ? "Copied!" : "Copy link"}
              onClick={() => copy(shareUrl, "link")} style={{flex:1}}
              icon={copied === "link" ? "check" : "copy"} />
            <Btn label="Share link" primary onClick={() => nativeShare(shareUrl, "link")}
              style={{flex:1}} icon="share" />
          </div>

          <div style={{height:1,background:C.line,margin:"0 0 16px"}} />

          <div style={{fontSize:13,color:C.inkMid,lineHeight:1.6,marginBottom:14}}>
            Or send the raw code — they paste it into
            <strong> Add {"\u2192"} Build {"\u2192"} paste code</strong> for an exact copy.
          </div>
          <div onClick={() => copy(code, "code")}
            style={{background:C.surfaceAlt,border:"1.5px dashed " + C.sageLight,
              borderRadius:12,padding:"13px 14px",marginBottom:12,cursor:"pointer",
              wordBreak:"break-all",fontSize:11,fontFamily:"monospace",
              color:C.inkMid,lineHeight:1.5,maxHeight:120,overflowY:"auto"}}>
            {code}
          </div>
          <div style={{display:"flex",gap:10}}>
            <Btn label={copied === "code" ? "Copied!" : "Copy code"}
              onClick={() => copy(code, "code")} style={{flex:1}}
              icon={copied === "code" ? "check" : "copy"} />
            <Btn label="Share" primary onClick={() => nativeShare(code, "code")}
              style={{flex:1}} icon="share" />
          </div>
          <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginTop:12}}>
            The code contains the full workout (exercises, sets, reps, weights). No account needed.
          </div>
        </div>
      )}
    </Sheet>
  );
}

function WorkoutLibrarySheet({ open, onClose, hidden, onAdd }) {
  const hiddenSet = new Set(hidden || []);
  const groups = FOLDERS.map(f => ({
    folder: f,
    items: Object.values(WORKOUTS).filter(wk => (wk.group || "full") === f.id),
  })).filter(g => g.items.length);
  return (
    <Sheet open={open} onClose={onClose} title="Ready-made workouts">
      <div style={{fontSize:12,color:C.inkMuted,lineHeight:1.5,marginBottom:16,marginTop:-8}}>
        Built-in workouts you can add to your list. Anything you've removed can be added back here.
      </div>
      {groups.map(({ folder, items }) => (
        <div key={folder.id} style={{marginBottom:18}}>
          <div style={{fontSize:12,fontWeight:700,color:folder.hue,textTransform:"uppercase",
            letterSpacing:"0.06em",marginBottom:9}}>{folder.label}</div>
          {items.map(wk => {
            const inList = !hiddenSet.has(wk.id);
            const exN = (wk.sections || []).reduce((a, s) => a + s.exercises.length, 0);
            return (
              <div key={wk.id} style={{display:"flex",alignItems:"center",gap:11,padding:"10px 12px",
                background:C.surface,border:"1px solid " + C.lineSoft,borderRadius:12,marginBottom:8}}>
                <div style={{width:34,height:34,borderRadius:10,background:C.sageFog,flexShrink:0,
                  display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <ActIcon kind={workoutIconKind(wk)} sz={17} />
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:13,fontWeight:600,color:C.ink}}>{wk.label}</div>
                  <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>{exN} exercises</div>
                </div>
                {inList ? (
                  <span style={{fontSize:11,fontWeight:600,color:C.sageDark,display:"flex",
                    alignItems:"center",gap:3,flexShrink:0}}>
                    <Ic n="check" sz={12} col={C.sageDark} sw={2.5} /> In list
                  </span>
                ) : (
                  <button onClick={() => { haptic(10); onAdd && onAdd(wk.id); }}
                    style={{background:C.sage,color:C.white,border:"none",borderRadius:9,
                      padding:"7px 15px",fontSize:12,fontWeight:700,cursor:"pointer",
                      fontFamily:FONT.ui,flexShrink:0}}>Add</button>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </Sheet>
  );
}

function TrainScreen({ onStart, sessions, onAddWorkout, onDeleteWorkout, wks, hiddenCount, onRestore, onLogSession, onAddFromLibrary, hiddenWorkouts }) {
  const [showBuilder, setShowBuilder] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showLive,    setShowLive]    = useState(false);
  const [showHiit,    setShowHiit]    = useState(false);
  const [hiitPreview, setHiitPreview] = useState(null); // a HIIT workout to run in the timer
  const [addMenu,     setAddMenu]     = useState(false);
  const [shareWk,     setShareWk]     = useState(null);
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState({}); // folders start collapsed — tap to expand
  const [section, setSection] = useState(null);            // nothing until chosen (#v4.9.8)
  const [cardioBuild, setCardioBuild] = useState(null);    // discipline being built
  const [planWk, setPlanWk] = useState(null);              // cardio plan being viewed
  const [wkSend, setWkSend] = useState(null);              // .workout export result
  const workoutSessions = sessions.filter(s => s.type === "workout");
  // Show all folders that have workouts, but always keep HIIT visible (even empty)
  // so users can discover and build their first HIIT workout there.
  const folders = (() => {
    const grouped = groupWorkouts(wks);
    const byId = {};
    grouped.forEach(f => { byId[f.id] = f; });
    /* Every folder in the chosen section, whether or not it holds anything
       (#v4.9.0): an empty Running folder is how you discover you can put a
       session in it. Before this, empty folders were hidden and HIIT needed
       a special case to stay visible. */
    if (!section) return [];
    return FOLDERS.filter(f => f.section === section)
      .map(f => byId[f.id] || { ...f, workouts: [] });
  })();

  function WorkoutRow({ wk }) {
    const cnt  = workoutSessions.filter(s => s.workoutId === wk.id).length;
    const last = workoutSessions.filter(s => s.workoutId === wk.id).slice(-1)[0];
    const [menu, setMenu] = useState(false);
    const [confirmDel, setConfirmDel] = useState(false);
    const [rowSend, setRowSend] = useState("");       // .workout result (#v4.9.5)
    return (
      <Card style={{marginBottom:8}}
        onClick={wk.cardio ? () => { haptic(8); setPlanWk(wk); } : undefined}>
        <div style={{padding:"13px 15px",display:"flex",alignItems:"center",
          justifyContent:"space-between",gap:10}}>
          <div style={{display:"flex",alignItems:"center",gap:12,flex:1,minWidth:0}}>
            <div style={{width:44,height:44,borderRadius:13,
              background:ACT_ICON_COL[workoutIconKind(wk)] + "1A",
              display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
              <ActIcon kind={workoutIconKind(wk)} sz={22} />
            </div>
            <div style={{minWidth:0}}>
              <div style={{fontFamily:FONT.display,fontSize:17,color:C.ink,lineHeight:1.1,
                display:"flex",alignItems:"center",gap:7,flexWrap:"wrap"}}>
                {wk.name || wk.label}
                {wk.starter && (
                  <span style={{fontFamily:FONT.ui,fontSize:11,fontWeight:700,
                    textTransform:"uppercase",letterSpacing:"0.06em",color:C.sageDark,
                    background:C.sageFog,borderRadius:6,padding:"2px 6px",lineHeight:1.2}}>
                    Starter
                  </span>
                )}
              </div>
              {/* A cardio row says what the session IS — how far, how long.
                 The step count and whether it has been done yet are bookkeeping
                 and were crowding out the thing you pick a session by. (#v4.9.6) */}
              <div style={{fontSize:11,color:C.inkMuted,marginTop:2}}>
                {wk.cardio ? (() => {
                    const t = cardioTotal(wk.steps, wk.cardio);
                    const dist = t.km
                      ? planDist(t.km, wk.cardio)
                      : null;
                    const time = t.mins ? Math.round(t.mins) + " min" : null;
                    return [dist, time].filter(Boolean).join(" \u00B7 ") || "No steps yet";
                  })()
                  : (wk.sections || []).reduce((a, s) => a + s.exercises.length, 0) + " exercises"
                    + (cnt > 0 ? " \u00B7 " + cnt + "x done" : " \u00B7 New")
                    + (last ? " \u00B7 last " + fmtDate(last.date) : "")}
              </div>
            </div>
          </div>
          <button onClick={(e) => { e.stopPropagation(); setMenu(m => !m); setConfirmDel(false); }}
            style={{background:menu ? C.sageFog : "transparent",border:"none",borderRadius:9,
              padding:"6px 6px",cursor:"pointer",flexShrink:0}}
            aria-label="Workout options">
            <Ic n="dots" sz={18} col={C.inkSoft} fill />
          </button>
          {/* Cardio opens the plan rather than a player — Cadence can't be
             strapped to you while you run, so "Start" would be a promise it
             cannot keep. (#v4.9.0) */}
          <button onClick={(e) => { e.stopPropagation(); haptic(10);
            if (wk.cardio) setPlanWk(wk);
            else if (wk.hiit) setHiitPreview(wk); else onStart(wk.id); }}
            style={{background:wk.cardio ? ACT_ICON_COL[wk.cardio] : wk.hiit ? "#C2563C" : C.sage,
              color:C.white,border:"none",borderRadius:100,
              padding:"9px 18px",fontSize:13,fontWeight:700,cursor:"pointer",
              fontFamily:FONT.ui,flexShrink:0,
              boxShadow:"0 2px 8px " + (wk.cardio ? ACT_ICON_COL[wk.cardio] : wk.hiit ? "#C2563C" : C.sage) + "55"}}>
            {wk.cardio ? "View" : "Start"}
          </button>
        </div>

        {rowSend && (
          <div style={{padding:"0 13px 12px"}}>
            <div style={{fontSize:11,lineHeight:1.5,padding:"9px 11px",borderRadius:10,
              background:C.sageFog,color:C.inkMid}}>{rowSend}</div>
          </div>
        )}

        {/* Three-dot action menu */}
        {menu && !confirmDel && (
          <div style={{padding:"0 13px 12px",display:"flex",gap:8}}>
            {wk.cardio ? (
              wk.cardio === "run" ? (
                <button onClick={async (e) => {
                    e.stopPropagation(); setMenu(false); haptic(10);
                    const r = await downloadWorkoutFile(wk);
                    setRowSend(r && r.error ? r.error
                      : "Saved. Open the file on your iPhone to add it to your Watch.");
                  }}
                  style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4,
                    background:C.surfaceAlt,border:"1px solid " + C.line,borderRadius:11,
                    padding:"10px 4px",cursor:"pointer",fontFamily:FONT.ui}}>
                  <Ic n="heart" sz={16} col={C.sageDark} />
                  <span style={{fontSize:11,fontWeight:600,color:C.inkMid}}>Watch</span>
                </button>
              ) : null
            ) : (
            <button onClick={(e) => { e.stopPropagation(); setMenu(false); setEditing(wk); }}
              style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4,
                background:C.surfaceAlt,border:"1px solid " + C.line,borderRadius:11,
                padding:"10px 4px",cursor:"pointer",fontFamily:FONT.ui}}>
              <Ic n="edit" sz={16} col={C.sageDark} />
              <span style={{fontSize:11,fontWeight:600,color:C.inkMid}}>Edit</span>
            </button>
            )}
            <button onClick={(e) => { e.stopPropagation(); setMenu(false); setShareWk(wk); }}
              style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4,
                background:C.surfaceAlt,border:"1px solid " + C.line,borderRadius:11,
                padding:"10px 4px",cursor:"pointer",fontFamily:FONT.ui}}>
              <Ic n="share" sz={16} col={C.sky} />
              <span style={{fontSize:11,fontWeight:600,color:C.inkMid}}>Share</span>
            </button>
            <button onClick={(e) => { e.stopPropagation(); setConfirmDel(true); }}
              style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4,
                background:C.surfaceAlt,border:"1px solid " + C.line,borderRadius:11,
                padding:"10px 4px",cursor:"pointer",fontFamily:FONT.ui}}>
              <Ic n="trash" sz={16} col={C.terracotta} />
              <span style={{fontSize:11,fontWeight:600,color:C.inkMid}}>Delete</span>
            </button>
          </div>
        )}

        {confirmDel && (
          <div style={{padding:"0 15px 13px",display:"flex",alignItems:"center",gap:8}}>
            <span style={{flex:1,fontSize:12,color:C.inkMid}}>
              Delete "{wk.name || wk.label}"?
            </span>
            <button onClick={(e) => { e.stopPropagation(); setConfirmDel(false); setMenu(false); }}
              style={{background:C.surfaceAlt,border:"none",borderRadius:8,
                padding:"7px 13px",fontSize:11,fontWeight:600,color:C.inkSoft,
                cursor:"pointer",fontFamily:FONT.ui}}>
              Cancel
            </button>
            <button onClick={(e) => { e.stopPropagation(); onDeleteWorkout(wk.id); }}
              style={{background:C.terracotta,border:"none",borderRadius:8,
                padding:"7px 13px",fontSize:11,fontWeight:700,color:C.white,
                cursor:"pointer",fontFamily:FONT.ui}}>
              Delete
            </button>
          </div>
        )}
        {cnt > 0 && !confirmDel && !menu && (
          <div style={{height:3,background:C.sagePale}}>
            <div style={{height:"100%",
              background:"linear-gradient(90deg," + C.sageLight + "," + wk.hue + ")",
              width:Math.min(100, cnt * 20) + "%"}} />
          </div>
        )}
      </Card>
    );
  }

  return (
    <div style={{padding:"28px 20px 28px",overflowY:"auto"}}>
      <WorkoutBuilderSheet open={showBuilder} onClose={() => setShowBuilder(false)}
        onSaveWorkout={onAddWorkout} />
      <WorkoutEditorSheet open={!!editing} onClose={() => setEditing(null)}
        onSaveWorkout={onAddWorkout} editWorkout={editing} onDeleteWorkout={onDeleteWorkout} />
      <LiveBuilderSheet open={showLive} onClose={() => setShowLive(false)}
        onSaveWorkout={onAddWorkout} />
      <HiitBuilderSheet open={showHiit} onClose={() => setShowHiit(false)}
        onSaveWorkout={onAddWorkout}
        onStartPreview={wk => setHiitPreview(wk)} />
      <HiitTimer open={!!hiitPreview} workout={hiitPreview}
        onClose={() => setHiitPreview(null)}
        onComplete={wk => {
          if (onLogSession) onLogSession({
            id: Date.now(), type: "workout", workoutId: wk.id,
            label: wk.label, date: todayISO(),
            setsCompleted: (wk.exercises || []).length || 1,
            totalSets: (wk.exercises || []).length || 1,
            hiit: true, mode: wk.mode, note: "HIIT · " + (wk.mode || "").toUpperCase(),
          });
        }} />
      <ShareWorkoutSheet wk={shareWk} onClose={() => setShareWk(null)} />

      {/* Add-method picker */}
      <Sheet open={addMenu} onClose={() => setAddMenu(false)} title="Add a Workout">
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          <button onClick={() => { setAddMenu(false); setShowLibrary(true); }}
            style={{display:"flex",alignItems:"center",gap:14,padding:"16px 16px",
              background:C.surface,border:"1px solid " + C.line,borderRadius:14,
              cursor:"pointer",textAlign:"left",fontFamily:FONT.ui}}>
            <div style={{width:46,height:46,borderRadius:13,background:C.sageFog,
              display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
              <Ic n="dumbbell" sz={22} col={C.sageDark} />
            </div>
            <div style={{flex:1}}>
              <div style={{fontSize:15,fontWeight:700,color:C.ink}}>Ready-made workouts</div>
              <div style={{fontSize:11,color:C.inkMuted,marginTop:2,lineHeight:1.4}}>
                Browse the built-in library and add any to your list
              </div>
            </div>
            <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
          </button>
          <button onClick={() => { setAddMenu(false); setShowLive(true); }}
            style={{display:"flex",alignItems:"center",gap:14,padding:"16px 16px",
              background:C.surface,border:"1px solid " + C.line,borderRadius:14,
              cursor:"pointer",textAlign:"left",fontFamily:FONT.ui}}>
            <div style={{width:46,height:46,borderRadius:13,background:C.sageFog,
              display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,flexShrink:0}}>
              {"🏗️"}
            </div>
            <div style={{flex:1}}>
              <div style={{fontSize:15,fontWeight:700,color:C.ink}}>Build from exercise library</div>
              <div style={{fontSize:11,color:C.inkMuted,marginTop:2,lineHeight:1.4}}>
                Search exercises, set reps, weight, rest and supersets
              </div>
            </div>
            <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
          </button>
          <button onClick={() => { setAddMenu(false); setShowHiit(true); }}
            style={{display:"flex",alignItems:"center",gap:14,padding:"16px 16px",
              background:C.surface,border:"1px solid " + C.line,borderRadius:14,
              cursor:"pointer",textAlign:"left",fontFamily:FONT.ui}}>
            <div style={{width:46,height:46,borderRadius:13,background:"#FBEEE9",
              display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
              <ActIcon kind="hiit" sz={24} />
            </div>
            <div style={{flex:1}}>
              <div style={{fontSize:15,fontWeight:700,color:C.ink}}>HIIT workout</div>
              <div style={{fontSize:11,color:C.inkMuted,marginTop:2,lineHeight:1.4}}>
                EMOM, AMRAP or Tabata with a built-in interval timer
              </div>
            </div>
            <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
          </button>
          <button onClick={() => { setAddMenu(false); setShowBuilder(true); }}
            style={{display:"flex",alignItems:"center",gap:14,padding:"16px 16px",
              background:C.surface,border:"1px solid " + C.line,borderRadius:14,
              cursor:"pointer",textAlign:"left",fontFamily:FONT.ui}}>
            <div style={{width:46,height:46,borderRadius:13,background:C.sageFog,
              display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,flexShrink:0}}>
              {"📸"}
            </div>
            <div style={{flex:1}}>
              <div style={{fontSize:15,fontWeight:700,color:C.ink}}>Add from screenshot</div>
              <div style={{fontSize:11,color:C.inkMuted,marginTop:2,lineHeight:1.4}}>
                Upload a plan photo and type the exercises
              </div>
            </div>
            <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
          </button>
        </div>
      </Sheet>

      <CardioBuilderSheet open={!!cardioBuild} discipline={cardioBuild}
        onClose={() => setCardioBuild(null)} onSaveWorkout={onAddWorkout} />

      {/* The plan, written out (#v4.9.0) */}
      <Sheet open={!!planWk} onClose={() => { setPlanWk(null); setWkSend(null); }}
        title={planWk ? planWk.name || planWk.label : ""}>
        {planWk && (() => {
          const t = cardioTotal(planWk.steps, planWk.cardio);
          return (
            <div>
              <div style={{fontSize:12,color:C.inkMuted,marginTop:-6,marginBottom:14}}>
                {[t.km ? planDist(t.km, planWk.cardio) : null,
                  t.mins ? Math.round(t.mins) + " min" : null].filter(Boolean).join("  \u00B7  ")}
              </div>
              {(planWk.steps || []).map((st, i) => {
                const cfg = cardioStepCfg(st.kind);
                return (
                  <div key={i} style={{display:"flex",alignItems:"center",gap:11,padding:"11px 0",
                    borderBottom:"1px solid " + C.lineSoft}}>
                    <span style={{width:8,height:8,borderRadius:4,background:cfg.col,flexShrink:0}} />
                    <span style={{fontSize:12,color:C.inkMuted,width:76,flexShrink:0}}>{cfg.label}</span>
                    <span style={{fontSize:14,color:C.ink,fontWeight:600,flex:1}}>
                      {cardioStepText(st, planWk.cardio)}
                    </span>
                  </div>
                );
              })}
              <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.55,margin:"14px 0 4px"}}>
                Cadence keeps the plan; your Watch measures the session. Log it here
                when you are done, or let the next Health import bring it in.
              </div>
              {/* Two different things, so two buttons (#v4.9.2): one puts the
                 session on your wrist, the other sends it to a person. */}
              {planWk.cardio === "run" && (
                <>
                  <Btn label="Send to Apple Watch" full icon="heart"
                    style={{marginBottom:9}}
                    onClick={async () => {
                      haptic(10);
                      const r = await downloadWorkoutFile(planWk);
                      setWkSend(r && r.error ? { error: r.error }
                        : { ok: true, skipped: (r && r.skipped) || 0 });
                    }} />
                  <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginBottom:14}}>
                    Saves a .workout file. Open it on your iPhone and the Workout
                    app imports it to your Watch as a custom workout.
                  </div>
                </>
              )}
              {wkSend && (
                <div style={{fontSize:12,lineHeight:1.55,marginBottom:14,padding:"10px 12px",
                  borderRadius:10,background:wkSend.error ? ACT.hiit.col + "1A" : C.sageFog,
                  color:wkSend.error ? C.ink : C.inkMid}}>
                  {wkSend.error ? wkSend.error
                    : "Saved. Open the file on your iPhone to add it to your Watch."
                      + (wkSend.skipped ? " " + wkSend.skipped + " step(s) had no time or distance and were left out." : "")}
                </div>
              )}
              <Btn label="Share with someone" full icon="share"
                style={{marginBottom:9}}
                onClick={() => { const w = planWk; haptic(8);
                  setPlanWk(null); setWkSend(null); setShareWk(w); }} />
              <Btn label="Log this as done" primary full icon="check"
                onClick={() => {
                  const w = planWk; setPlanWk(null);
                  if (!onLogSession) return;
                  const t = cardioTotal(w.steps, w.cardio);
                  const mins = Math.round(t.mins);
                  // Stored like any run/ride/swim, so it lands in the right
                  // totals and the dedupe can match it to the imported one.
                  onLogSession({
                    id: Date.now(), type: "run", workoutId: w.id,
                    label: (t.km ? t.km.toFixed(2) + "km " : "") + w.cardio,
                    date: todayISO(),
                    distance: t.km ? +t.km.toFixed(2) : null,
                    duration: mins ? mins + ":00" : null,
                    pace: (w.cardio !== "cycle" && t.km && mins)
                          ? calcPace(t.km, mins + ":00") : null,
                    note: "Planned: " + (w.name || w.label),
                  });
                }} />
            </div>
          );
        })()}
      </Sheet>

      <WorkoutLibrarySheet open={showLibrary} onClose={() => setShowLibrary(false)}
        hidden={hiddenWorkouts || []} onAdd={onAddFromLibrary}
        onStart={id => { setShowLibrary(false); onStart(id); }} />

      <div className="fu" style={{marginBottom:18}}>
        <div style={{fontFamily:FONT.display,fontSize:28,color:C.ink,letterSpacing:"-0.01em"}}>
          Train
        </div>
        <div style={{fontSize:12,color:C.inkSoft,marginTop:3}}>
          Start a session or design a new one.
        </div>
      </div>

      {/* Discipline first, folders second (#v4.9.0). The chosen one is filled
         in its own colour: a tinted background on a dark surface is almost
         invisible, and this is the control the whole screen hangs off. */}
      <div className="fu" style={{display:"flex",gap:7,marginBottom:18}}>
        {SECTIONS.map(sec => {
          const on = section === sec.id;
          const col = ACT_ICON_COL[sec.kind] || C.sage;
          return (
            <button key={sec.id} onClick={() => { haptic(8); setSection(on ? null : sec.id); }}
              style={{flex:1,padding:"12px 4px",borderRadius:13,cursor:"pointer",
                fontFamily:FONT.ui,display:"flex",flexDirection:"column",
                alignItems:"center",gap:6,
                border:"1.5px solid " + (on ? col : C.lineSoft),
                background:on ? col : C.surface,
                boxShadow:on ? "0 3px 12px " + col + "55" : "none",
                transform:on ? "translateY(-1px)" : "none",
                transition:"background 0.15s, transform 0.15s"}}>
              <ActIcon kind={sec.kind} sz={19} col={on ? C.white : undefined} />
              <span style={{fontSize:12,fontWeight:on ? 700 : 500,
                color:on ? C.white : C.inkMid}}>{sec.label}</span>
            </button>
          );
        })}
      </div>

      {/* New workout button — existing workouts are listed below in folders */}
      {section && (
      <button className="fu" onClick={() => {
          if (section === "cardio") { haptic(8); setCardioBuild("run"); }
          else if (section === "other") { haptic(8); setCardioBuild("other"); }
          else setAddMenu(true);
        }}
        style={{width:"100%",display:"flex",alignItems:"center",gap:13,
          padding:"14px 16px",cursor:"pointer",fontFamily:FONT.ui,textAlign:"left",
          borderRadius:16,border:"none",marginBottom:20,
          background:"linear-gradient(135deg," + C.sage + "," + C.sageDeep + ")",
          boxShadow:"0 6px 18px " + C.sage + "44"}}>
        <div style={{width:42,height:42,borderRadius:12,
          background:"rgba(255,255,255,0.18)",display:"flex",alignItems:"center",
          justifyContent:"center",fontSize:20,flexShrink:0}}>{"✨"}</div>
        <div style={{flex:1}}>
          <div style={{fontSize:17,fontWeight:700,color:C.white}}>
            {(section === "cardio" || section === "other") ? "New Session" : "New Workout"}
          </div>
          <div style={{fontSize:11,color:"rgba(255,255,255,0.85)",marginTop:1}}>
            {section === "cardio" ? "Write a run, ride or swim as steps"
              : section === "other" ? "Write any other session as steps"
              : "Build from the library or scan a screenshot"}
          </div>
        </div>
        <div style={{color:"rgba(255,255,255,0.9)",fontSize:24,flexShrink:0}}>{"\u203A"}</div>
      </button>
      )}

      {/* Nothing chosen yet — the chips above are the next thing to do. */}
      {!section && (
        <div className="fu" style={{textAlign:"center",padding:"34px 20px 10px"}}>
          <div style={{fontSize:28,marginBottom:10}}>{"\u2728"}</div>
          <div style={{fontFamily:FONT.display,fontSize:20,color:C.ink,marginBottom:6}}>
            What are you training?
          </div>
          <div style={{fontSize:13,color:C.inkMuted,lineHeight:1.55}}>
            Pick one above to see your sessions.
          </div>
        </div>
      )}

      {folders.map((folder, fi) => {
        const isOpen = open[folder.id];
        return (
          <div key={folder.id} className="fu"
            style={{marginBottom:isOpen ? 14 : 8,animationDelay:(fi*0.05)+"s"}}>
            {/* Folder header */}
            <button onClick={() => setOpen(o => ({...o, [folder.id]: !o[folder.id]}))}
              style={{width:"100%",display:"flex",alignItems:"center",gap:11,
                background:isOpen ? "transparent" : C.surface,
                border:isOpen ? "none" : "1px solid " + C.lineSoft,
                borderRadius:isOpen ? 0 : 12,cursor:"pointer",
                padding:isOpen ? "4px 2px 10px" : "11px 13px",fontFamily:FONT.ui}}>
              <div style={{width:30,height:30,borderRadius:9,
                background:ACT_ICON_COL[folderIconKind(folder.id)] + "1E",
                display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                <ActIcon kind={folderIconKind(folder.id)} sz={17} />
              </div>
              <div style={{flex:1,textAlign:"left"}}>
                <div style={{fontSize:13,fontWeight:700,color:C.ink,
                  textTransform:"uppercase",letterSpacing:"0.08em"}}>
                  {folder.label}
                </div>
              </div>
              <span style={{fontSize:11,color:C.inkMuted,fontWeight:600}}>
                {folder.workouts.length}
              </span>
              <div style={{transform:isOpen ? "rotate(0deg)" : "rotate(-90deg)",
                transition:"transform 0.2s",display:"flex"}}>
                <Ic n="chevron" sz={16} col={C.inkMuted} />
              </div>
            </button>
            {/* Workouts in folder */}
            {isOpen && (
              <div style={{paddingLeft:2}}>
                {folder.workouts.length > 0
                  ? folder.workouts.map(wk => <WorkoutRow key={wk.id} wk={wk} />)
                  : (
                    <button onClick={() => { if (folder.id === "hiit") setShowHiit(true); else setShowLive(true); }}
                      style={{width:"100%",background:C.surface,
                        border:"1.5px dashed " + (folder.id === "hiit" ? "#E8B4A4" : C.sageLight),
                        borderRadius:13,padding:"16px 14px",cursor:"pointer",fontFamily:FONT.ui,
                        display:"flex",alignItems:"center",gap:11,textAlign:"left"}}>
                      <div style={{width:34,height:34,borderRadius:10,
                        background:ACT_ICON_COL[folderIconKind(folder.id)] + "1A",
                        display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                        <ActIcon kind={folderIconKind(folder.id)} sz={19} />
                      </div>
                      <div>
                        <div style={{fontSize:13,fontWeight:700,
                          color:folder.id === "hiit" ? "#C2563C" : C.sageDark}}>
                          {folder.id === "hiit" ? "Build your first HIIT workout" : "Build a workout"}
                        </div>
                        <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>
                          {folder.id === "hiit"
                            ? "EMOM, AMRAP or Tabata with a timer"
                            : "No workouts here yet — tap to add one"}
                        </div>
                      </div>
                    </button>
                  )}
              </div>
            )}
          </div>
        );
      })}

      {hiddenCount > 0 && (
        <div style={{textAlign:"center",marginTop:8}}>
          <button onClick={onRestore}
            style={{background:"none",border:"none",color:C.sage,fontSize:12,
              fontWeight:600,cursor:"pointer",fontFamily:FONT.ui,padding:"8px"}}>
            {"\u21BA"} Restore {hiddenCount} deleted default {hiddenCount === 1 ? "workout" : "workouts"}
          </button>
        </div>
      )}
    </div>
  );
}

/* Run/Walk this-month vs last-month comparison card: count, distance, time. */
/* A compact trend line for a measured series ([{date,v}]). Shows the latest
   reading, the change across the window and, optionally, a target line — so a
   number like VO2 max reads as a direction of travel rather than a bare digit. */
/* `value` / `deltaValue` let the caller supply the headline figure instead of
   using the newest point. Use them when each point is a separate effort rather
   than a running measurement: the newest run's pace is in every range, so it
   never changes when you switch range, while the range average does. `fmt`
   formats both the headline and the delta (e.g. minutes as m:ss). (#v4.6.3) */
function Trend({ series, label, col, target, decimals = 0, lowerBetter,
                 value, deltaValue, fmt, note, onWhy }) {
  if (!series || series.length < 2) return null;
  const vals = series.map(p => p.v);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (target != null) { lo = Math.min(lo, target); hi = Math.max(hi, target); }
  if (hi - lo < 0.001) { hi = lo + 1; }
  const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const W = 300, H = 56;
  const x = i => (series.length === 1 ? W / 2 : (i / (series.length - 1)) * W);
  const y = v => H - ((v - lo) / (hi - lo)) * H;
  const pts = series.map((p, i) => x(i).toFixed(1) + "," + y(p.v).toFixed(1)).join(" ");
  const first = vals[0], last = vals[vals.length - 1];
  const shown = value != null ? value : last;
  const rawDelta = deltaValue != null ? deltaValue : last - first;
  const delta = +rawDelta.toFixed(decimals);
  const good = lowerBetter ? delta < 0 : delta > 0;
  const fmtV = fmt || (v => v.toFixed(decimals));
  // A delta in m:ss needs its own sign; fmtPace would swallow the minus.
  const fmtD = d => (d > 0 ? "+" : d < 0 ? "\u2212" : "") + fmtV(Math.abs(d));
  return (
    <Card style={{padding:"13px 15px",marginBottom:8}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:8}}>
        <span style={{fontSize:11,fontWeight:600,color:C.inkSoft,
          textTransform:"uppercase",letterSpacing:"0.08em"}}>{label}</span>
        <span style={{display:"flex",alignItems:"baseline",gap:7}}>
          <span style={{fontFamily:FONT.display,fontSize:20,color:col}}>{fmtV(shown)}</span>
          {delta !== 0 && (
            <span style={{fontSize:11,fontWeight:700,
              color:good ? C.sageDark : C.inkMuted}}>
              {fmtD(delta)}
            </span>
          )}
        </span>
      </div>
      {note && (
        <div onClick={onWhy} style={{fontSize:11,color:C.inkMuted,marginTop:-4,
          marginBottom:8,cursor:onWhy ? "pointer" : "default"}}>
          {note}{onWhy && <span style={{color:C.sageLight}}>{" \u24D8"}</span>}
        </div>
      )}
      <svg width="100%" height={H} viewBox={"0 0 " + W + " " + H} preserveAspectRatio="none"
        style={{display:"block",overflow:"visible"}}>
        {target != null && (
          <line x1="0" y1={y(target)} x2={W} y2={y(target)} stroke={C.sageLight}
            strokeWidth="1.5" strokeDasharray="4 4" />
        )}
        <polyline points={pts} fill="none" stroke={col} strokeWidth="2"
          strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(series.length - 1)} cy={y(last)} r="3" fill={col} />
      </svg>
      <div style={{display:"flex",justifyContent:"space-between",fontSize:11,
        color:C.inkMuted,marginTop:6}}>
        <span>{fmtDate(series[0].date)}</span>
        {target != null && (
          <span style={{color:C.sage,fontWeight:600}}>target {fmt ? fmtV(target) : target}</span>
        )}
        <span>{fmtDate(series[series.length - 1].date)}</span>
      </div>
    </Card>
  );
}

function MonthCompare({ title, kind, thisM, lastM, thisLabel, lastLabel, fmtDur }) {
  const col = ACT_ICON_COL[kind];
  const rows = [
    { label: "Activities", a: thisM.count, b: lastM.count,
      fmt: v => String(v), unit: kind === "walk" ? "walks" : kind === "cycle" ? "rides" : "runs" },
    { label: "Distance",   a: thisM.km,    b: lastM.km,
      fmt: v => distOut(v).toFixed(1), unit: DIST_UNIT },
    { label: "Time",       a: thisM.min,   b: lastM.min,
      fmt: v => fmtDur(v), unit: "" },
  ];
  const pctDelta = (a, b) => b > 0 ? Math.round((a - b) / b * 100) : (a > 0 ? 100 : null);
  if (thisM.count === 0 && lastM.count === 0) return null;
  return (
    <Card style={{padding:"14px 16px",marginBottom:8}}>
      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
        <div style={{width:28,height:28,borderRadius:8,background:col + "1A",
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <ActIcon kind={kind} sz={16} />
        </div>
        <span style={{fontSize:13,fontWeight:700,color:C.ink}}>{title}</span>
        <span style={{fontSize:11,color:C.inkMuted,marginLeft:"auto"}}>
          {thisLabel} vs {lastLabel}
        </span>
      </div>
      {rows.map(r => {
        const mx = Math.max(r.a, r.b, 0.001);
        const d = pctDelta(r.a, r.b);
        return (
          <div key={r.label} style={{marginBottom:11}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
              <span style={{fontSize:11,color:C.inkSoft}}>{r.label}</span>
              {d !== null && (
                <span style={{fontSize:11,fontWeight:700,
                  color: d >= 0 ? C.sageDark : C.terracotta}}>
                  {d >= 0 ? "+" : ""}{d}%
                </span>
              )}
            </div>
            {/* this month bar */}
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
              <span style={{fontSize:11,color:C.inkMuted,width:30,flexShrink:0}}>{thisLabel}</span>
              <div style={{flex:1,background:C.surfaceAlt,borderRadius:100,height:7}}>
                <div style={{background:col,height:"100%",borderRadius:100,
                  width:Math.max(2,(r.a/mx)*100)+"%",transition:"width 0.6s"}} />
              </div>
              <span style={{fontSize:11,fontWeight:700,color:C.ink,
                width:54,textAlign:"right",flexShrink:0}}>
                {r.fmt(r.a)}{r.unit && " " + r.unit}
              </span>
            </div>
            {/* last month bar */}
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <span style={{fontSize:11,color:C.inkMuted,width:30,flexShrink:0}}>{lastLabel}</span>
              <div style={{flex:1,background:C.surfaceAlt,borderRadius:100,height:7}}>
                <div style={{background:C.sageLight,height:"100%",borderRadius:100,
                  width:Math.max(2,(r.b/mx)*100)+"%",transition:"width 0.6s"}} />
              </div>
              <span style={{fontSize:11,fontWeight:600,color:C.inkSoft,
                width:54,textAlign:"right",flexShrink:0}}>
                {r.fmt(r.b)}{r.unit && " " + r.unit}
              </span>
            </div>
          </div>
        );
      })}
    </Card>
  );
}

/* ============================================================
   TRAINING ANALYTICS HELPERS (#1 balance, #2 volume, #3 progress)
============================================================ */
// Coarse muscle bucket from a free-text exercise name. Keyword-based so it works
// on both built-in and custom workout names (which don't match the library's
// canonical names). Approximate by design — good enough for a balance nudge.
const MUSCLE_ORDER = ["Chest", "Back", "Shoulders", "Arms", "Legs", "Core"];
const MUSCLE_COL = {
  Chest:"#C2563C", Back:"#4E7C8A", Shoulders:"#D69A3C",
  Arms:"#9A6FB0", Legs:"#4E9E5B", Core:"#B86B4E",
};
function classifyMuscle(name) {
  const n = (name || "").toLowerCase();
  const has = (...ks) => ks.some(k => n.includes(k));
  if (has("calf")) return "Legs";
  if (has("leg extension", "leg curl", "leg press")) return "Legs";
  if (has("squat","lunge","step-up","step up","glute","hip thrust","bridge","rdl",
          "romanian","deadlift","hamstring","quad","split squat","goblet","good morning",
          "hyperextension")) return "Legs";
  if (has("lateral raise","front raise","rear delt","delt","arnold","overhead press",
          "shoulder press","upright row","push press","shrug","ohp")) return "Shoulders";
  if (has("shoulder")) return "Shoulders";
  if (has("curl","bicep","tricep","skull","kickback","pushdown")) return "Arms";
  if (has("row","pull","lat ","pulldown","chin","face pull")) return "Back";
  if (has("extension")) return "Arms";            // tricep/arm extensions (legs handled above)
  if (has("bench","chest","fly","flye","pullover","dip","push-up","pushup","push up")) return "Chest";
  if (has("press")) return "Chest";               // remaining presses → chest
  if (has("plank","ab ","abs","core","twist","carry","carries","farmer","dead bug","deadbug","bird dog",
          "hollow","sit-up","situp","crunch","mountain climber","woodchop","russian",
          "side plank","shoulder tap")) return "Core";
  return "Other";
}
// Numeric reps from a reps string ("12 reps", "10-12", "8 / leg" → number; time/effort → null)
function parseRepsNum(reps) {
  if (typeof reps === "number") return reps;
  const s = String(reps || "").replace(HOLD_RE, "").toLowerCase();
  if (/sec|min|hold|walk|amrap|max|emom|tabata/.test(s)) return null;
  const m = s.match(/(\d+)\s*(?:-\s*(\d+))?/);
  if (!m) return null;
  const lo = +m[1], hi = m[2] ? +m[2] : null;
  return hi ? Math.round((lo + hi) / 2) : lo;
}
// Detect a time-based prescription ("30 sec", "20-30 sec / side", "5 min") and pull
// out the duration in seconds (upper bound of a range) and any per-side qualifier.
function parseTimed(reps) {
  const s = String(reps || "").replace(HOLD_RE, "");
  const isMin = !/\bsec\b/i.test(s) && /\d\s*min\b/i.test(s);
  if (!/\bsec\b/i.test(s) && !isMin) return { timed: false, time: "", each: "" };
  const nums = s.replace(/\+\s*reps\b.*/i, "").match(/\d+/g) || [];
  const time = nums.length ? String(+nums[nums.length - 1] * (isMin ? 60 : 1)) : "30";
  const each = /\/\s*side/i.test(s) ? "side" : /\/\s*leg/i.test(s) ? "leg"
             : /\/\s*arm/i.test(s) ? "arm" : "";
  return { timed: true, time, each };
}
/* ── WHAT AN EXERCISE ASKS FOR (#v4.13.0) ───────────────────────────────────
   The target string says it all, so lists, history and exports stay readable:
     "12" / "10 / side"        reps
     "30 sec" / "30 sec / side" time: a hold or a timed effort, with a timer
     "40 sec + reps"            time + reps: timed, then note how many you did
     "4 / side, 3s hold"        reps + hold: count reps, pausing on each one  */
const HOLD_RE = /,?\s*(\d+)\s*s(?:ec)?\s+hold\b\s*$/i;
const EX_KINDS = [["reps", "Reps"], ["time", "Time"], ["timeReps", "Time + reps"], ["repsHold", "Reps + hold"]];
function exKind(reps) {
  const s = String(reps == null ? "" : reps).trim();
  const h = s.match(HOLD_RE);
  if (h) return { kind: "repsHold", hold: +h[1], base: s.replace(HOLD_RE, "").trim() || "10" };
  const t = parseTimed(s);
  if (t.timed) return { kind: /\+\s*reps\b/i.test(s) ? "timeReps" : "time", secs: +t.time || 30, each: t.each };
  return { kind: "reps" };
}
const isTimeKind = k => k === "time" || k === "timeReps";
// Shown wherever a prescription is listed
function fmtTarget(reps) {
  const s = String(reps == null ? "" : reps).trim(), k = exKind(s);
  if (k.kind === "timeReps") return s.replace(/\s*\+\s*reps\b/i, "") + ", count reps";
  if (k.kind === "repsHold") return k.base + ", hold " + k.hold + "s each rep";
  return s;
}
// The builder's fields back into a target string
function targetString(k) {
  const secs = parseInt(k.time, 10) > 0 ? parseInt(k.time, 10) : 30;
  const t = (secs >= 120 && secs % 60 === 0 ? secs / 60 + " min" : secs + " sec") + (k.each ? " / " + k.each : "");
  const r = k.reps == null || String(k.reps).trim() === "" ? "-" : String(k.reps).trim();
  if (k.kind === "time") return t;
  if (k.kind === "timeReps") return t + " + reps";
  if (k.kind === "repsHold") return (r === "-" ? "10" : r) + ", "
    + (parseInt(k.hold, 10) > 0 ? parseInt(k.hold, 10) : 3) + "s hold";
  return r;
}
// Builder fields from a target string
function kindFields(reps) {
  const k = exKind(reps);
  return { kind: k.kind, time: k.secs ? String(k.secs) : "30", each: k.each || "",
    hold: k.hold ? String(k.hold) : "3",
    reps: k.kind === "repsHold" ? k.base : isTimeKind(k.kind) ? "10" : (reps == null ? "-" : String(reps)) };
}
// A library exercise's default kind and target
const libKind = ex => ex.hold ? "repsHold" : ex.timed ? (ex.count ? "timeReps" : "time") : "reps";
const libTarget = ex => targetString({ kind: libKind(ex), reps: "10", time: "30", hold: ex.hold });

/* Which exercises are timed, counted or paused, decided once from the name
   where the target doesn't already say (#v4.13.0). Applied to the built-in
   workouts at load and, by migration 8, to workouts already saved. */
const COUNT_RE = /burpee|mountain climber|jumping jack|star jump|high knee|squat jump|jump squat|tuck jump|push-?ups?\b|plank jack|shoulder tap|skater|jump rope|skipping/i;
function fixTarget(name, reps, secType, opts) {
  let n = String(name || ""), r = reps == null ? "-" : String(reps).trim(), moved = false;
  const suf = n.match(/\s+(secs?|reps)$/i);              // "Side Planks sec" (an old import)
  if (suf) {
    n = n.slice(0, suf.index);
    if (/^sec/i.test(suf[1]) && !/\b(sec|min)\b/i.test(r) && /\d/.test(r)) { r = r + " sec"; moved = true; }
  }
  if (/^(-|walk)?$/i.test(r)) {
    if (/farmer|carr(y|ies)/i.test(n)) r = "30 sec" + (/single|one.?arm/i.test(n) ? " / side" : "");
    else if (/isometric/i.test(n)) r = "10 sec";
    else if (/bird.?dog/i.test(n)) r = "4 / side";
  }
  if (!HOLD_RE.test(r) && !/\b(sec|min)\b/i.test(r) && /\d/.test(r)) {
    if (/bird.?dog/i.test(n)) r += ", 3s hold";
    else if (/dead.?bugs?\b/i.test(n)) r += ", 2s hold";
  }
  if (!(opts && opts.history) && exKind(r).kind === "time" && COUNT_RE.test(n)
      && !/warm|cool|mobil/i.test(secType || "")) r += " + reps";
  return { name: n, reps: r, moved };
}
function fixBuiltIns() {
  Object.values(WORKOUTS).forEach(w => (w.sections || []).forEach(sec => (sec.exercises || []).forEach(e => {
    const f = fixTarget(e.name, e.reps, sec.type); e.name = f.name; e.reps = f.reps;
  })));
  EXERCISE_LIBRARY.forEach(e => {
    if (/bird dog/i.test(e.name)) e.hold = 3;
    else if (/dead bug/i.test(e.name)) e.hold = 2;
    if (e.timed && COUNT_RE.test(e.name)) e.count = true;
  });
}

/* The hold timer uses beep() from the HIIT timer. iOS plays sound only after a
   tap, the silent switch mutes it, and a web app cannot vibrate. */
// Keep the screen on while a hold runs, where the browser allows it
let WAKE = null;
function keepAwake(on) {
  try {
    if (on && !WAKE && navigator.wakeLock) {
      navigator.wakeLock.request("screen").then(l => { WAKE = l; }).catch(() => {});
    } else if (!on && WAKE) { WAKE.release().catch(() => {}); WAKE = null; }
  } catch (e) {}
}
// The prescription with a timer mark on anything timed
function TargetText({ reps, col }) {
  const k = exKind(reps);
  return (
    <span style={{display:"inline-flex",alignItems:"center",gap:3,color:col}}>
      {isTimeKind(k.kind) && <Ic n="timer" sz={11} col={col || C.inkMuted} sw={2} />}
      {fmtTarget(reps)}
    </span>
  );
}
// Four-way choice of what an exercise asks for, used by both builders
function KindPicker({ kind, onChange }) {
  return (
    <div role="group" aria-label="Exercise type" style={{display:"flex",gap:3,background:C.surfaceAlt,
      borderRadius:9,padding:3,width:"100%",boxSizing:"border-box"}}>
      {EX_KINDS.map(([k, lbl]) => (
        <button key={k} onClick={() => { haptic(6); onChange(k); }} aria-pressed={kind === k}
          style={{flex:1,padding:"6px 0",border:"none",cursor:"pointer",borderRadius:7,
            fontFamily:FONT.ui,fontSize:11,fontWeight:600,whiteSpace:"nowrap",
            background:kind === k ? C.surface : "transparent",
            color:kind === k ? C.ink : C.inkMuted,
            boxShadow:kind === k ? "0 1px 3px " + C.shadow : "none"}}>{lbl}</button>
      ))}
    </div>
  );
}
function SideChip({ each, onChange }) {
  return (
    <button onClick={() => onChange(each ? "" : "side")} aria-pressed={!!each}
      style={{height:33,padding:"0 9px",borderRadius:8,cursor:"pointer",whiteSpace:"nowrap",
        border:"1px solid " + (each ? C.sageLight : C.line),background:each ? C.sageFog : C.surfaceAlt,
        color:each ? C.sageDark : C.inkSoft,fontFamily:FONT.ui,fontSize:11,fontWeight:600}}>
      {each ? "Per " + each : "Per side?"}
    </button>
  );
}

// Monday-based ISO week start for a YYYY-MM-DD date
function weekStartISO(dateISO) {
  const d = new Date(dateISO + "T12:00:00");
  if (isNaN(d)) return dateISO;
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return localISO(d);
}

/* Rides, walks and runs all share type:"run" so the calendar can colour them,
   which means every run statistic has to exclude the others explicitly. Mixing
   them is what produced a 3:05/km "best pace" from a gentle bike ride. */
const IS_WALK  = s => s.type === "run" && /walk/i.test(s.label || "");
const IS_CYCLE = s => s.type === "run" && /cycle|cycling|bike|ride/i.test(s.label || "");
const IS_SWIM  = s => s.type === "run" && /swim/i.test(s.label || "");   // #v4.8.0
// Walks, rides and swims all ride on type "run" so the calendar can colour
// them; every one of them has to be excluded here or it lands in your pace.
const IS_RUN   = s => s.type === "run" && !IS_WALK(s) && !IS_CYCLE(s) && !IS_SWIM(s);

function StatsScreen({ sessions, bodyWeights, setBodyWeights, profile, setProfile, wks, firstUse,
                       healthSeries, kmSplits }) {
  const [rangeId,    setRangeId]    = useState("3m");      // 4w | 3m | 1y | all (#v45)
  const [statTab,    setStatTab]    = useState("overview"); // overview | running | cycling | training | body
  const [showRecords, setShowRecords] = useState(false);
  const [prOpen, setPrOpen] = useState({});   // which body-part folders are open in Personal Records (#v4.10.14)
  const [showRideRecords, setShowRideRecords] = useState(false);  // #v4.6.5
  const [why, setWhy] = useState(null);                           // #v4.8.0
  const [showYear, setShowYear] = useState(false);                // #v4.8.1
  const [raceId, setRaceId] = useState("5k");                     // 5k | 10k progress chart
  const [volPart, setVolPart] = useState("all");                  // Weekly volume body part (#v4.16.0) (#v4.12.0)
  const [editGoals,  setEditGoals]  = useState(false);
  const workouts  = sessions.filter(s => s.type === "workout");
  const cyclesAll = sessions.filter(IS_CYCLE);
  const runsOnly  = sessions.filter(s => IS_RUN(s) && s.distance);

  const durMin = d => {
    if (typeof d === "number") return d;
    if (typeof d === "string" && /^\d{1,4}:\d{2}(:\d{2})?$/.test(d.trim())) {
      const p = d.trim().split(":").map(Number);
      return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p[0] + p[1] / 60;
    }
    return null;
  };
  const fmtDur = mins => {
    if (!mins) return "0m";
    const h = Math.floor(mins / 60), m = Math.round(mins % 60);
    return h ? h + "h " + m + "m" : m + "m";
  };

  // ── Date range: earlier of first-use and earliest synced/logged session ──
  const earliestSession = sessions.reduce((min, s) =>
    (s.date && (!min || s.date < min)) ? s.date : min, null);
  const rangeStart = [firstUse, earliestSession].filter(Boolean).sort()[0] || todayISO();
  const rangeLabel = new Date(rangeStart + "T12:00:00")
    .toLocaleDateString("en-GB", { month: "short", year: "numeric" });

  // ── Month helpers ──
  const monthISO     = todayISO().slice(0, 7);
  const lastMonthISO = (() => { const d = new Date(); d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7); })();
  const isRun   = s => IS_RUN(s) && s.distance;
  const isWalk  = IS_WALK;
  const isCycle = IS_CYCLE;

  // Per-month run/walk aggregates (count, distance, time)
  function agg(filterFn, mISO) {
    const items = sessions.filter(s => (s.date || "").startsWith(mISO) && filterFn(s));
    return {
      count: items.length,
      km:    items.reduce((a, s) => a + (s.distance || 0), 0),
      min:   items.reduce((a, s) => a + (durMin(s.duration) || 0), 0),
    };
  }
  const runThis = agg(isRun,  monthISO),  runLast = agg(isRun,  lastMonthISO);
  const walkThis = agg(isWalk, monthISO), walkLast = agg(isWalk, lastMonthISO);

  const monthName     = new Date().toLocaleDateString("en-GB", { month: "long" });
  const lastMonthName = (() => { const d = new Date(); d.setMonth(d.getMonth() - 1);
    return d.toLocaleDateString("en-GB", { month: "short" }); })();
  const thisMonthShort = new Date().toLocaleDateString("en-GB", { month: "short" });

  // This month at a glance
  // Activities only, as everywhere on this screen — daily-stats rows are not sessions
  const monthSessions = sessions.filter(s => s.type !== "stats" && (s.date || "").startsWith(monthISO));
  const monthSummary = {
    sessions: monthSessions.length,
    workouts: monthSessions.filter(s => s.type === "workout" || s.type === "strength").length,
    runs:     monthSessions.filter(isRun).length,
    km:       runThis.km,
  };

  // ── Fitness metrics ──
  /* Heart rate: one number blended across every activity and every year says
     nothing (walks sit near 87, runs near 154). Scope it to runs in range. */
  const hrOf = s => s.avgHR || s.avg_hr || null;

  const lastBW = bodyWeights.length > 0 ? bodyWeights[bodyWeights.length - 1] : null;
  const profileKg = profile && profile.weightKg ? +(+profile.weightKg).toFixed(1) : null;
  const weightVal = lastBW ? lastBW.weight : (profileKg != null ? profileKg : null);
  const weightFromProfile = !lastBW && profileKg != null;

  /* VO2 max — prefer what the Watch actually measured. The Daniels formula is a
     RACE predictor; run over every training session and maxed across all time it
     latches onto the single fastest effort ever and never moves again. It is now
     only a fallback, is clearly labelled as an estimate, and only considers
     efforts of 3km+ in the selected range. */
  const vo2Series = (healthSeries && healthSeries.vo2) || [];
  const vo2Measured = vo2Series.length ? vo2Series[vo2Series.length - 1] : null;
  const rhrSeries = (healthSeries && healthSeries.restingHR) || [];
  const restingHR = rhrSeries.length ? rhrSeries[rhrSeries.length - 1] : null;

  function vo2EstimateFrom(runs) {
    let best = null;
    for (const r of runs) {
      const t = durMin(r.duration);
      if (!t || t < 12 || !r.distance || r.distance < 3) continue;   // needs a real effort
      const v    = (r.distance * 1000) / t;
      if (v > 400) continue;                                          // >24km/h is not a run
      const vo2  = -4.6 + 0.182258 * v + 0.000104 * v * v;
      const pct  = 0.8 + 0.1894393 * Math.exp(-0.012778 * t)
                       + 0.2989558 * Math.exp(-0.1932605 * t);
      const est  = vo2 / pct;
      if (est > 20 && est < 80 && (!best || est > best)) best = est;
    }
    return best ? Math.round(best * 10) / 10 : null;
  }

  /* ── Selected range (#v45) ─────────────────────────────────────────────
     Everything below reads from the chosen window rather than all time. A
     fastest-ever number can only ratchet up, so it stops moving and stops
     meaning anything; "best in the last 90 days" responds to training. */
  /* The year range is the calendar year so far, not the last 365 days
     (#v4.10.5). As a rolling year it disagreed with Year in Review for no
     reason a person could see — "Year" read 561 sessions against 2026's 551,
     the difference being last December. Now it is labelled with the year
     itself and counts exactly what Year in Review counts. */
  const thisYear = new Date().getFullYear();
  const ytdDays = Math.max(1, Math.floor((Date.now() - new Date(thisYear, 0, 1).getTime()) / 86400000) + 1);
  const RANGES = [
    { id: "4w",  label: "4 weeks",          days: 28,      phrase: "last 4 weeks" },
    { id: "3m",  label: "3 months",         days: 91,      phrase: "last 3 months" },
    { id: "1y",  label: String(thisYear),   days: ytdDays, phrase: thisYear + " so far",
      from: thisYear + "-01-01" },
    { id: "all", label: "All",              days: null,    phrase: "all time" },
  ];
  const range = RANGES.find(r => r.id === rangeId) || RANGES[1];
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const rangeFrom = range.from
    || (range.days ? localISO(new Date(Date.now() - range.days * 86400000)) : "0000-01-01");
  const inRange = s => (s.date || "") >= rangeFrom;
  /* Activities only (#v4.10.5). Imported daily figures — steps, energy —
     are stored as sessions of type "stats" so the calendar can show them,
     but they are not things you did. Counting them put 317 extra "sessions"
     into this year and pushed Sessions / wk to 14. Year in Review already
     left them out; now everything on this screen does. */
  const rSessions = sessions.filter(s => s.type !== "stats" && inRange(s));
  const rRuns     = runsOnly.filter(inRange);
  const rCycles   = cyclesAll.filter(inRange);

  const rangeDays = range.days || (() => {
    const first = sessions.reduce((m, s) => (s.date && (!m || s.date < m)) ? s.date : m, null);
    if (!first) return 1;
    return Math.max(1, Math.round((Date.now() - new Date(first + "T12:00:00").getTime()) / 86400000));
  })();
  const perWeek = n => rangeDays ? +(n / (rangeDays / 7)).toFixed(1) : null;

  // Heart rate, scoped to runs in range — a meaningful training number
  const runHRs = rRuns.map(hrOf).filter(Boolean);
  const avgRunHR = runHRs.length
    ? Math.round(runHRs.reduce((a, b) => a + b, 0) / runHRs.length) : null;

  const vo2InRange = vo2Series.filter(x => x.date >= rangeFrom);
  const vo2Est = vo2Measured ? null : vo2EstimateFrom(rRuns);

  /* ── Targets (#v45) — what the numbers are actually for.
     Stored on the profile so they survive a backup/restore. */
  const TARGET_DEFAULTS = { fiveK: 21, tenK: 45, vo2: 55 };
  const targets = { ...TARGET_DEFAULTS, ...((profile && profile.targets) || {}) };
  const setTarget = (k, v) => setProfile(p => ({
    ...p, targets: { ...((p && p.targets) || {}), [k]: v },
  }));

  /* ── Personal bests by distance ────────────────────────────────────────
     A raw "fastest pace" is always won by the shortest effort, so it says
     little. Best 5k / 10k / half is how the distance is actually raced, and
     each bucket demands the full distance before it counts.
     1K is sheet-only (#v4.6.4): four tiles don't fit the phone row, and it is
     the weakest of the four as a record — Cadence stores a session's total
     distance and time, never per-kilometre splits, so a 1K here means a run
     that was about a kilometre end to end. Those are warm-ups, not time
     trials, which is why it can read slower than the 5K pace. */
  const PB_BUCKETS = [
    { id: "1k",   label: "1K",   min: 0.9,  max: 1.15, tile: false },
    { id: "5k",   label: "5K",   min: 4.8,  max: 6.2,  tile: true  },
    { id: "10k",  label: "10K",  min: 9.6,  max: 11.5, tile: true  },
    { id: "half", label: "Half", min: 20.5, max: 22.5, tile: true  },
  ];
  const MIN_PACE = 2.6;   // 2:36/km — faster than this in logged data is an error, not a run
  function bestAt(runs, b) {
    let best = null;
    for (const r of runs) {
      if (!r.distance || r.distance < b.min || r.distance > b.max) continue;
      const t = durMin(r.duration);
      if (!t) continue;
      const pace = t / r.distance;
      if (pace < MIN_PACE) continue;                 // guard against bad data
      if (!best || t < best.mins) best = { mins: t, pace, run: r };
    }
    return best;
  }
  /* Fastest 1K / 5K / 10K inside a run, read from its GPS track at import
     (#v4.10.11, 5K and 10K #v4.10.12). A stretch only counts if it loses no
     more than 5m of height per km, so a downhill can't set it. Competes with
     whole runs of about that distance. */
  const hasKmSplits = !!(kmSplits && Object.keys(kmSplits).length);
  const hasLongSplits = hasKmSplits && Object.keys(kmSplits).some(k => { const v = kmSplits[k]; return v && v.t == null; });
  const bestSplitIn = (runs, id) => {
    if (!hasKmSplits) return null;
    let best = null;
    for (const r of runs) {
      const e = splitEfforts(kmSplits[startKey(r.startTime)]);
      const k = e && e[id];
      if (!k || !k.t) continue;
      const km = (SPLIT_DISTS.find(D => D.id === id) || { m: 1000 }).m / 1000;
      const mins = k.t / 60;
      if (!best || mins < best.mins) best = { mins, pace: mins / km, run: r, split: k, km };
    }
    return best;
  };
  const quicker = (a, b) => (!a ? b : !b ? a : (b.mins < a.mins ? b : a));
  const pbs = PB_BUCKETS.map(b => ({
    ...b,
    inRange: quicker(bestAt(rRuns, b), bestSplitIn(rRuns, b.id)),
    allTime: quicker(bestAt(runsOnly, b), bestSplitIn(runsOnly, b.id)),
  }));
  // What sits under a record: pace, or for a kilometre taken from a longer run, which run.
  const pbSub = x => (x.split
    ? (x.km > 1 ? fmtPace(x.pace) + paceUnit() + " \u00B7 " : "") + "in a " + distOut(+x.run.distance).toFixed(1) + DIST_UNIT + " run"
    : fmtPace(x.pace) + paceUnit()) + " \u00B7 " + fmtDate(x.run.date);
  const fmtClock = mins => {
    if (mins == null) return "-";
    const total = Math.round(mins * 60);
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
    return h ? h + ":" + pad2(m) + ":" + pad2(sec) : m + ":" + pad2(sec);
  };
  const fmtPace = p => {              // takes min/km, shows the chosen unit
    if (p == null) return "-";
    if (isMi()) p *= KM_PER_MI;
    let m = Math.floor(p), sec = Math.round((p - m) * 60);
    if (sec === 60) { m += 1; sec = 0; }
    return m + ":" + pad2(sec);
  };
  // Fastest pace over a sensible distance, within range
  const bestPaceObj = (() => {
    let best = null;
    for (const r of rRuns) {
      if (!r.distance || r.distance < 3) continue;
      const t = durMin(r.duration); if (!t) continue;
      const pace = t / r.distance;
      if (pace < MIN_PACE) continue;
      if (!best || pace < best.pace) best = { pace, run: r };
    }
    return best;
  })();
  const bestPace = bestPaceObj ? fmtPace(bestPaceObj.pace) : null;

  const longestRun = rRuns.length
    ? Math.max(...rRuns.map(r => r.distance || 0)) : null;
  const runsPerWk = rRuns.length ? perWeek(rRuns.length) : null;
  const rangeKm      = +rRuns.reduce((a, r) => a + (r.distance || 0), 0).toFixed(1);
  const rangeCycleKm = +rCycles.reduce((a, r) => a + (r.distance || 0), 0).toFixed(1);
  const rangeMins    = rSessions.reduce((a, s) => a + (durMin(s.duration) || 0), 0);

  /* ── Cycling (#v4.6.5) ─────────────────────────────────────────────────
     Rides are measured by speed, not pace, so the cycling tab mirrors the
     running one with km/h in place of min/km. Bests use the same distance
     buckets as running: a ride is the same length whichever sport it is. */
  const MAX_SPEED = 60;   // km/h average — above this is bad data, not a ride
  const speedOf = r => {
    const t = durMin(r.duration);
    if (!t || !r.distance) return null;
    const s = r.distance / (t / 60);
    return s > 0 && s <= MAX_SPEED ? s : null;
  };
  const fmtSpeed = s => (s == null ? "-" : distOut(s).toFixed(1));   // takes km/h
  // Best time at a distance, for rides. Same shape as bestAt, speed instead of pace.
  function bestRideAt(rides, b) {
    let best = null;
    for (const r of rides) {
      if (!r.distance || r.distance < b.min || r.distance > b.max) continue;
      const t = durMin(r.duration), sp = speedOf(r);
      if (!t || sp == null) continue;
      if (!best || t < best.mins) best = { mins: t, speed: sp, run: r };
    }
    return best;
  }
  /* A bike ladder, not the running one: 20K is the short-ride benchmark where
     a half marathon is the running one. An empty bucket reads "-", the same as
     Half did before the first half marathon was logged. */
  const CYCLE_BUCKETS = [
    { id: "c5k",  label: "5K",  min: 4.8,  max: 6.2,  tile: true },
    { id: "c10k", label: "10K", min: 9.6,  max: 11.5, tile: true },
    { id: "c20k", label: "20K", min: 19,   max: 22,   tile: true },
  ];
  const cyclePbs = CYCLE_BUCKETS.map(b => ({
    ...b, inRange: bestRideAt(rCycles, b), allTime: bestRideAt(cyclesAll, b),
  }));
  // Fastest average speed over a ride long enough to mean something.
  const MIN_RIDE_KM = 5;
  const bestSpeedObj = (() => {
    let best = null;
    for (const r of rCycles) {
      if (!r.distance || r.distance < MIN_RIDE_KM) continue;
      const sp = speedOf(r);
      if (sp == null) continue;
      if (!best || sp > best.speed) best = { speed: sp, run: r };
    }
    return best;
  })();
  const longestRide = rCycles.length
    ? Math.max(...rCycles.map(r => r.distance || 0)) : null;
  const ridesPerWk = rCycles.length ? perWeek(rCycles.length) : null;

  // ── Health metrics (BMI + BMR/TDEE) ──
  const hCm = profile && profile.heightCm ? +profile.heightCm : null;
  const bmi = (weightVal && hCm) ? weightVal / Math.pow(hCm / 100, 2) : null;
  const bmiI = bmi ? bmiInfo(bmi) : null;
  const weeklyActiveDays = (() => {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 28);
    const cutISO = localISO(cutoff);
    const days = new Set(sessions.filter(s => s.date >= cutISO && s.type !== "stats").map(s => s.date));
    return days.size / 4;
  })();
  const energy = energyInfo({ weightKg: weightVal, heightCm: hCm,
    age: profile && +profile.age, sex: profile && profile.sex, weeklyActiveDays });
  /* Measured daily calories (#v4.19.1): the Watch's resting + active energy from
     Health imports, and from the old daily sync (stats sessions, to Nov 2026).
     The most recent 30 days in the data, if the latest is under 90 days old;
     part-days (Watch off a while) dropped so they don't drag the average. */
  const measuredEnergy = (() => {
    const by = {};
    sessions.forEach(s => { if (s.type === "stats" && +s.restingKcal > 0)
      by[s.date] = { b: +s.restingKcal, a: +(s.activeKcal || 0) }; });
    ((healthSeries && healthSeries.basal) || []).forEach(x => { (by[x.date] || (by[x.date] = { b: 0, a: 0 })).b = +x.v; });
    ((healthSeries && healthSeries.active) || []).forEach(x => { (by[x.date] || (by[x.date] = { b: 0, a: 0 })).a = +x.v; });
    const today = todayISO();
    const daysBetween = (x, y) => Math.round((new Date(y + "T12:00:00") - new Date(x + "T12:00:00")) / 86400000);
    const dates = Object.keys(by).filter(d => d < today && by[d].b > 0).sort();
    if (!dates.length) return null;
    const to = dates[dates.length - 1];
    if (daysBetween(to, today) > 90) return null;
    const start = localISO(new Date(new Date(to + "T12:00:00").getTime() - 29 * 86400000));
    let win = dates.filter(d => d >= start);
    const bs = win.map(d => by[d].b).sort((x, y) => x - y);
    const med = bs[Math.floor(bs.length / 2)];
    win = win.filter(d => by[d].b >= med * 0.6);
    if (win.length < 7) return null;
    const avg = f => Math.round(win.reduce((t, d) => t + f(by[d]), 0) / win.length);
    return { bmr: avg(x => x.b), tdee: avg(x => x.b + x.a), n: win.length, to,
             stale: daysBetween(to, today) > 14 };
  })();

  // ── Workout breakdown data ──
  // Counts follow the selected range, like everything else on this screen
  const mobilityN = rSessions.filter(s => actCfg(s) === ACT.core).length;

  /* Best lift per exercise, grouped across spellings (#v4.9.9). */
  const prDates = {};
  const prs = (() => {
    const byKey = {};    // normalised name -> { kg, variants:Set }
    workouts.forEach(wk => {
      const names = {};      // from the session itself, so later edits can't relabel it (#v4.12.0)
      sessionExercises(wk, wks).forEach(e => { names[e.g] = e.n; });
      Object.entries(wk.weights || {}).forEach(([k, kg]) => {
        const gi = +String(k).split("-")[0];        // "gi" or "gi-si" -> gi
        const name = names[gi];
        if (!name || kg == null || kg === "") return;
        const key = normExercise(name);
        if (!key) return;
        const rec = byKey[key] || (byKey[key] = { kg: -Infinity, variants: [], date: null });
        if (rec.variants.indexOf(name) < 0) rec.variants.push(name);
        // First time the top weight was lifted (#v4.16.0)
        if (+kg > rec.kg || (+kg === rec.kg && wk.date < rec.date)) { rec.kg = +kg; rec.date = wk.date; }
      });
    });
    const out = {};
    Object.keys(byKey).forEach(key => {
      const rec = byKey[key];
      if (rec.kg > -Infinity) { const n = bestExerciseName(rec.variants); out[n] = rec.kg; prDates[n] = rec.date; }
    });
    return out;
  })();
  // Longest timed holds, from the timer (#v4.13.0)
  const holdPrs = (() => {
    const byKey = {};
    workouts.forEach(wk => {
      if (!wk.holds) return;
      const names = {};
      sessionExercises(wk, wks).forEach(e => { names[e.g] = e.n; });
      Object.entries(wk.holds).forEach(([k, v]) => {
        const name = names[+String(k).split("-")[0]], key = name && normExercise(name);
        if (!key || !(+v > 0)) return;
        const rec = byKey[key] || (byKey[key] = { s: 0, variants: [], date: null });
        if (rec.variants.indexOf(name) < 0) rec.variants.push(name);
        if (+v > rec.s || (+v === rec.s && wk.date < rec.date)) { rec.s = +v; rec.date = wk.date; }
      });
    });
    return Object.values(byKey).map(r => [bestExerciseName(r.variants), r.s, r.date]).sort((a, b) => b[1] - a[1]);
  })();

  // ── Last 7 days: which activity kinds happened each day (for in-bar icons) ──
  const last7 = Array.from({length:7}).map((_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const iso = localISO(d);
    const ds = sessions.filter(s => s.date === iso);
    const kinds = [];
    if (ds.some(s => actCfg(s) === ACT.strength)) kinds.push("strength");
    if (ds.some(s => actCfg(s) === ACT.core))     kinds.push("mobility");
    if (ds.some(isRun))                            kinds.push("run");
    if (ds.some(isWalk))                           kinds.push("walk");
    return {
      label: d.toLocaleDateString("en", {weekday:"short"}).slice(0, 1),
      kinds, count: ds.length,
    };
  });

  // ── Year in review: this calendar year so far vs prior years ──
  const curYear = new Date().getFullYear();
  /* Fixed order and colour for the activity split, so a category sits in the
     same place and colour in every year's bar and can be compared at a glance. */
  const KIND_ORDER = [
    { key: "run",      label: "Run",      col: ACT.run.col },
    { key: "walk",     label: "Walk",     col: ACT.walk.col },
    { key: "cycle",    label: "Cycle",    col: ACT.cycle.col },
    { key: "swim",     label: "Swim",     col: ACT.swim.col },
    { key: "other",    label: "Other",    col: ACT.other.col },
    { key: "strength", label: "Strength", col: ACT.strength.col },
    { key: "hiit",     label: "HIIT",     col: ACT.hiit.col },
    { key: "core",     label: "Mobility", col: ACT.core.col },
  ];
  const actKeyOf = s => {
    const a = actCfg(s);
    if (a === ACT.run) return "run";
    if (a === ACT.walk) return "walk";
    if (a === ACT.cycle) return "cycle";
    if (a === ACT.swim) return "swim";
    if (a === ACT.other) return "other";
    if (a === ACT.hiit) return "hiit";
    if (a === ACT.core) return "core";
    return "strength";
  };
  function yearStats(y) {
    const ys = sessions.filter(s => (s.date || "").startsWith(y + "-"));
    const real = ys.filter(s => s.type !== "stats");   // daily figures aren't activities
    const r  = ys.filter(isRun), w = ys.filter(isWalk);
    const counts = {};
    real.forEach(s => { const k = actKeyOf(s); counts[k] = (counts[k] || 0) + 1; });
    return {
      year: y,
      sessions: real.length,
      runs: r.length,
      runKm: r.reduce((a, s) => a + (s.distance || 0), 0),
      walks: w.length,
      walkKm: w.reduce((a, s) => a + (s.distance || 0), 0),
      workouts: ys.filter(s => s.type === "workout" || s.type === "strength").length,
      activeDays: new Set(ys.map(s => s.date)).size,
      byKind: KIND_ORDER.map(k => ({ ...k, n: counts[k.key] || 0 })).filter(k => k.n > 0),
    };
  }
  const yearsPresent = Array.from(new Set(sessions.map(s => (s.date || "").slice(0, 4))
    .filter(Boolean))).sort().reverse();
  const reviewYears = yearsPresent.slice(0, 4).map(y => yearStats(+y));

  const [listSheet,  setListSheet]  = useState(null);
  const [showBW,     setShowBW]     = useState(false);
  const [bwVal,      setBwVal]      = useState("");
  const [exPick,     setExPick]     = useState(null);  // selected exercise for progress chart (#3)

  // ── Training analytics (#1 balance, #2 volume, #3 progress) ──
  // Every exercise a session held, with the key its weights and reps are stored under.
  const eachExercise = (s, fn) => sessionExercises(s, wks).forEach(e =>
    fn({ name: e.n, sets: e.s, reps: e.r, weight: e.w }, e.g));

  // #1 — muscle balance across the selected range, counted in sets
  const muscleBalance = (() => {
    const since = rangeFrom;
    const counts = {}; MUSCLE_ORDER.forEach(m => counts[m] = 0);
    let any = false;
    workouts.filter(s => s.date >= since).forEach(s => {
      eachExercise(s, (ex) => {
        const mg = classifyMuscle(ex.name);
        if (counts[mg] === undefined) return;       // "Other" ignored
        counts[mg] += (ex.sets || 1); any = true;
      });
    });
    return any ? counts : null;
  })();

  // #2 — weighted volume (Σ sets × reps × kg) per week, last 10 weeks
  const volumeWeeks = (() => {
    const byWeek = {}, byPart = {};       // byPart: muscle -> week -> kg (#v4.16.0)
    workouts.forEach(s => {
      let vol = 0;
      eachExercise(s, (ex, gi) => {
        const planned = ex.weight != null ? +ex.weight : null;
        // Per-set: use each set's own logged weight/reps; fall back to the old
        // per-exercise key, then the planned values.
        const exWeight = s.weights && s.weights[gi] != null && s.weights[gi] !== "" ? +s.weights[gi] : null;
        let exVol = 0, any = false;
        for (let si = 0; si < (ex.sets || 1); si++) {
          const rk = gi + "-" + si;
          const swRaw = s.weights && s.weights[rk] != null && s.weights[rk] !== "" ? +s.weights[rk]
                      : (exWeight != null ? exWeight : planned);
          const rv = s.reps && s.reps[rk] != null && s.reps[rk] !== "" ? +s.reps[rk] : parseRepsNum(ex.reps);
          if (swRaw && swRaw > 0 && rv) { exVol += rv * swRaw; any = true; }
        }
        if (any) {
          vol += exVol;
          const mg = classifyMuscle(ex.name), wkk = weekStartISO(s.date);
          const pm = byPart[mg] || (byPart[mg] = {});
          pm[wkk] = (pm[wkk] || 0) + exVol;
        }
      });
      if (vol > 0) { const k = weekStartISO(s.date); byWeek[k] = (byWeek[k] || 0) + vol; }
    });
    // build the last 10 Monday buckets up to this week
    const out = [];
    const cur = new Date(weekStartISO(todayISO()) + "T12:00:00");
    for (let i = 9; i >= 0; i--) {
      const d = new Date(cur); d.setDate(d.getDate() - i * 7);
      const k = localISO(d);
      const parts = {};
      MUSCLE_ORDER.forEach(m => { parts[m] = Math.round((byPart[m] || {})[k] || 0); });
      out.push({ week: k, vol: Math.round(byWeek[k] || 0), parts });
    }
    return out.some(w => w.vol > 0) ? out : null;
  })();

  // #3 — per-exercise logged-weight series (only exercises with ≥2 logged points)
  const exerciseSeries = (() => {
    const map = {};
    [...workouts].sort((a, b) => (a.date < b.date ? -1 : 1)).forEach(s => {
      eachExercise(s, (ex, gi) => {
        let mx = null;
        for (let si = 0; si < (ex.sets || 1); si++) {
          const v = s.weights ? s.weights[gi + "-" + si] : null;
          if (v != null && v !== "" && (mx == null || +v > mx)) mx = +v;
        }
        if (mx == null && s.weights && s.weights[gi] != null && s.weights[gi] !== "") mx = +s.weights[gi];
        if (mx && mx > 0) {
          // Same grouping as Personal Records, so spellings share one line (#v4.11.0)
          const key = normExercise(ex.name) || ex.name;
          const rec = map[key] || (map[key] = { names: [], pts: [] });
          if (rec.names.indexOf(ex.name) < 0) rec.names.push(ex.name);
          const last = rec.pts[rec.pts.length - 1];
          if (last && last.sid === s.id) last.weight = Math.max(last.weight, mx);
          else rec.pts.push({ date: s.date, weight: mx, sid: s.id });
        }
      });
    });
    const out = {};
    Object.keys(map).forEach(k => {
      if (map[k].pts.length >= 2) out[bestExerciseName(map[k].names)] = map[k].pts;
    });
    return out;
  })();
  const exerciseNames = Object.keys(exerciseSeries)
    .sort((a, b) => exerciseSeries[b].length - exerciseSeries[a].length);
  const exSel = (exPick && exerciseSeries[exPick]) ? exPick : (exerciseNames[0] || null);

  const weekSessions = sessions.filter(s =>
    (new Date() - new Date(s.date + "T00:00:00")) / 86400000 < 7);

  /* `why` keys into EXPLAIN: the label becomes tappable and carries a dot
     saying whether the figure was measured, calculated or estimated. An
     estimate that looks identical to a measurement is the thing that makes
     people trust the wrong number. (#v4.8.0) */
  function StatCard({ label, value, icon, col, sub, why }) {
    const ex = why && EXPLAIN[why];
    const dot = ex && ex.how === "estimated" ? ACT.hiit.col
              : ex && ex.how === "measured"  ? C.sage : null;
    return (
      <Card style={{flex:1,padding:"13px 8px",textAlign:"center"}}
        onClick={ex ? () => { haptic(8); setWhy(why); } : undefined}>
        <Ic n={icon} sz={15} col={col || C.sage} />
        <div style={{fontFamily:FONT.display,fontSize:24,color:C.ink,
          marginTop:5,lineHeight:1}}>
          {value}
        </div>
        <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
          letterSpacing:"0.08em",marginTop:2,display:"flex",alignItems:"center",
          justifyContent:"center",gap:4}}>
          {dot && <span style={{width:5,height:5,borderRadius:3,background:dot,
            display:"inline-block",flexShrink:0}} />}
          {label}
          {ex && <span style={{color:C.sageLight,fontSize:11}}>{"\u24D8"}</span>}
        </div>
        {sub && <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>{sub}</div>}
      </Card>
    );
  }

  function SecHead({ icon, label, first }) {
    return (
      <div style={{display:"flex",alignItems:"center",gap:8,
        margin:(first ? "4px" : "28px") + " 0 12px"}}>
        <div style={{width:26,height:26,borderRadius:9,background:C.sageFog,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <Ic n={icon} sz={13} col={C.sageDark} />
        </div>
        <span style={{fontSize:12,fontWeight:700,color:C.ink,
          textTransform:"uppercase",letterSpacing:"0.12em"}}>{label}</span>
        <div style={{flex:1,height:1,background:C.line}} />
      </div>
    );
  }

  return (
    <div style={{padding:"28px 20px 36px",overflowY:"auto",height:"100%"}}>
      <SessionListSheet open={!!listSheet} onClose={() => setListSheet(null)}
        title={listSheet ? listSheet.title : ""}
        sessions={listSheet ? listSheet.sessions : []} />

      {/* ════ RECORDS (#v45) — all-time bests, out of the main scroll ════ */}
      <Sheet open={showRecords} onClose={() => setShowRecords(false)}
        title={"Personal records \u00B7 " + (range.days ? range.label : "All time")}>
        <div style={{fontSize:12,color:C.inkMuted,lineHeight:1.5,marginTop:-8,marginBottom:14}}>
          {range.days
            ? "Your best at each distance, and your longest run, for " + range.phrase.replace(/^last /, "the last ")
              + ". Change the range at the top of Stats; where your all-time best is quicker, it's shown underneath."
            : "Best ever at each distance, plus your longest run, from everything logged or imported."}
          {" "}Rides and walks are kept separate so they can't flatter a running time.
        </div>
        {pbs.map(b => (
          <div key={b.id} style={{display:"flex",alignItems:"center",gap:12,padding:"11px 0",
            borderBottom:"1px solid " + C.lineSoft}}>
            <div style={{width:40,fontFamily:FONT.display,fontSize:15,color:C.sageDark}}>{b.label}</div>
            <div style={{flex:1}}>
              <div style={{fontFamily:FONT.display,fontSize:17,color:C.ink,lineHeight:1}}>
                {b.inRange ? fmtClock(b.inRange.mins) : "-"}
              </div>
              <div style={{fontSize:11,color:C.inkMuted,marginTop:3}}>
                {b.inRange ? pbSub(b.inRange)
                           : "no full " + b.label + " " + (range.days ? "in this range" : "logged yet")}
              </div>
              {/* Range-scoped since v4.10.10 — keep the all-time best in view when it's quicker */}
              {range.days && b.allTime && (!b.inRange || b.allTime.mins < b.inRange.mins) && (
                <div style={{fontSize:11,color:C.sageDark,marginTop:2}}>
                  All-time {fmtClock(b.allTime.mins) + " \u00B7 " + fmtDate(b.allTime.run.date)}
                </div>
              )}
            </div>
          </div>
        ))}
        {/* Longest run sits with the distance records rather than in the plain
           rows below — it is a record in the same sense, so it gets the same
           treatment: the figure, then pace and date underneath. (#v4.6.4) */}
        {(() => {
          let far = null;
          for (const r of rRuns) {
            if (!r.distance) continue;
            if (!far || r.distance > far.distance) far = r;
          }
          if (!far) return null;
          const t = durMin(far.duration);
          return (
            <div style={{display:"flex",alignItems:"center",gap:12,padding:"11px 0",
              borderBottom:"1px solid " + C.lineSoft}}>
              <div style={{width:40,fontFamily:FONT.display,fontSize:15,color:C.sageDark}}>Long</div>
              <div style={{flex:1}}>
                <div style={{fontFamily:FONT.display,fontSize:17,color:C.ink,lineHeight:1}}>
                  {distOut(far.distance).toFixed(2)} {DIST_UNIT}
                </div>
                <div style={{fontSize:11,color:C.inkMuted,marginTop:3}}>
                  {(t ? fmtPace(t / far.distance) + paceUnit() + " \u00B7 " : "") + fmtDate(far.date)}
                </div>
              </div>
            </div>
          );
        })()}
        <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginTop:12,marginBottom:4}}>
          {hasLongSplits
            ? "1K, 5K and 10K are your quickest stretch of that distance anywhere inside a run, "
              + "timed from the GPS track. A stretch only counts if it loses no more than 5m of "
              + "height per km from start to finish (25m over 5K, 50m over 10K), so a downhill "
              + "can't set it. Runs without a track (treadmill, hand-logged) still count as whole "
              + "runs of about that distance. Half is whole runs only."
            : hasKmSplits
            ? "1K is your quickest kilometre anywhere inside a run, timed from the GPS track. "
              + "Only kilometres that lose 5m of height or less from start to finish count, "
              + "so a downhill can't set it. Import export.zip again to add 5K and 10K "
              + "from inside longer runs too."
            : "1K is the best standalone run of about a kilometre. To find your quickest "
              + "kilometre inside longer runs, import export.zip from Settings — it holds "
              + "each run's GPS track, which export.xml doesn't."}
        </div>
        {(() => {
          // Ride rows moved to the cycling records sheet in v4.6.5.
          const rows = [
            // Runs only (#v4.10.10). "Total sessions" counted everything — lifting,
            // walks, rides and imported daily-stats rows — so it never squared with
            // the run km beside it. It went; this sheet is about running.
            ["Runs", rRuns.length.toLocaleString("en-GB")],
            ["Run " + DIST_UNIT, Math.round(distOut(rRuns.reduce((a, r) => a + (r.distance || 0), 0))).toLocaleString("en-GB")],
            // These two are measured by the Watch, not worked out from sessions,
            // so an empty row means no export has been imported — say that
            // rather than showing a dash that reads like a broken stat. (#v4.6.6)
            ["Highest VO2 max", !vo2Series.length ? "not imported"
              : vo2InRange.length ? Math.max(...vo2InRange.map(v => v.v)).toFixed(1) : "-"],
            ["Lowest resting HR", !rhrSeries.length ? "not imported"
              : (() => { const r = rhrSeries.filter(x => x.date >= rangeFrom);
                         return r.length ? String(Math.min(...r.map(v => v.v))) : "-"; })()],
          ];
          return rows.map(([l, v]) => (
            <div key={l} style={{display:"flex",justifyContent:"space-between",
              padding:"9px 0",borderBottom:"1px solid " + C.lineSoft}}>
              <span style={{fontSize:13,color:C.inkMid}}>{l}</span>
              <span style={{fontSize:13,fontWeight:700,
                color:v === "not imported" ? C.inkMuted : C.ink}}>{v}</span>
            </div>
          ));
        })()}
        {!vo2Series.length && !rhrSeries.length && (
          <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginTop:12}}>
            VO2 max and resting heart rate are read straight from an Apple Health
            export — Cadence never estimates them here. Import export.xml from
            Settings and both fill in, along with your weigh-ins.
          </div>
        )}
      </Sheet>

      {/* ════ YEAR IN REVIEW (#v4.8.1) ════ */}
      <Sheet open={showYear} onClose={() => setShowYear(false)} title={curYear + " in review"}>
{reviewYears.length > 0 && (
        <div>
          <SecHead icon="trophy" label={curYear + " in Review"} />
          {/* Current-year headline tiles */}
          {(() => {
            const cur = reviewYears.find(y => y.year === curYear) || reviewYears[0];
            return (
              <Card style={{padding:"16px 18px",marginBottom:8,
                background:"linear-gradient(135deg," + C.sageFog + "," + C.surface + ")",
                border:"1px solid " + C.sagePale}}>
                <div style={{display:"flex",justifyContent:"space-between",
                  alignItems:"baseline",marginBottom:14}}>
                  <span style={{fontFamily:FONT.display,fontSize:20,color:C.ink}}>{cur.year}</span>
                  <span style={{fontSize:11,color:C.sage,fontWeight:700,
                    textTransform:"uppercase",letterSpacing:"0.1em"}}>So far</span>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",textAlign:"center"}}>
                  {[
                    { v: cur.activeDays, l: "Active days" },
                    { v: cur.sessions,   l: "Sessions" },
                    { v: distOut(cur.runKm).toFixed(0), l: cap(DIST_UNIT) + " run" },
                    { v: distOut(cur.walkKm).toFixed(0), l: cap(DIST_UNIT) + " walk" },
                  ].map(item => (
                    <div key={item.l} style={{flex:1}}>
                      <div style={{fontFamily:FONT.display,fontSize:24,color:C.sageDark,lineHeight:1}}>
                        {item.v}
                      </div>
                      <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
                        letterSpacing:"0.06em",marginTop:4}}>{item.l}</div>
                    </div>
                  ))}
                </div>
                {/* What those sessions were (#v46) */}
                {cur.byKind.length > 0 && (
                  <div style={{marginTop:16}}>
                    <div style={{display:"flex",height:9,borderRadius:5,overflow:"hidden",
                      background:C.surfaceAlt}}>
                      {cur.byKind.map(k => (
                        <div key={k.key} style={{width:(k.n / cur.sessions * 100) + "%",
                          background:k.col}} />
                      ))}
                    </div>
                    <div style={{display:"flex",flexWrap:"wrap",gap:"6px 13px",marginTop:9}}>
                      {cur.byKind.map(k => (
                        <span key={k.key} style={{fontSize:11,color:C.inkMid,
                          display:"flex",alignItems:"center",gap:4}}>
                          <span style={{width:7,height:7,borderRadius:"50%",background:k.col,
                            display:"inline-block"}} />
                          {k.label} <strong style={{color:C.ink}}>{k.n}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            );
          })()}
          {/* Prior-year comparison rows */}
          {reviewYears.length > 1 && (
            <Card style={{padding:"14px 16px",marginBottom:8}}>
              <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,
                textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:12}}>
                Year on year
              </div>
              {(() => {
                const maxKm = Math.max(...reviewYears.map(y => y.runKm + y.walkKm), 1);
                return reviewYears.map(y => (
                  <div key={y.year} style={{marginBottom:12}}>
                    <div style={{display:"flex",justifyContent:"space-between",
                      alignItems:"baseline",marginBottom:5}}>
                      <span style={{fontSize:12,fontWeight:700,color:C.ink}}>
                        {y.year}{y.year === curYear ? " (so far)" : ""}
                      </span>
                      <span style={{fontSize:11,color:C.inkSoft}}>
                        {y.activeDays} active days · {y.workouts} workouts
                      </span>
                    </div>
                    <div style={{display:"flex",height:9,borderRadius:5,overflow:"hidden",
                      background:C.surfaceAlt}}>
                      <div style={{width:((y.runKm)/maxKm*100)+"%",background:C.sky}} />
                      <div style={{width:((y.walkKm)/maxKm*100)+"%",background:ACT.walk.col}} />
                    </div>
                    <div style={{display:"flex",gap:12,marginTop:4}}>
                      <span style={{fontSize:11,color:C.sky}}>
                        {"\u25CF"} {distOut(y.runKm).toFixed(0)} {DIST_UNIT} run
                      </span>
                      <span style={{fontSize:11,color:ACT.walk.col}}>
                        {"\u25CF"} {distOut(y.walkKm).toFixed(0)} {DIST_UNIT} walk
                      </span>
                    </div>
                    {/* Session mix for the year, same colours and order every row
                        so the shape of a year can be compared down the column. */}
                    {y.byKind.length > 0 && (
                      <>
                        <div style={{display:"flex",height:6,borderRadius:4,overflow:"hidden",
                          background:C.surfaceAlt,marginTop:7}}>
                          {y.byKind.map(k => (
                            <div key={k.key} style={{width:(k.n / y.sessions * 100) + "%",
                              background:k.col}} />
                          ))}
                        </div>
                        <div style={{display:"flex",flexWrap:"wrap",gap:"3px 10px",marginTop:4}}>
                          {y.byKind.map(k => (
                            <span key={k.key} style={{fontSize:11,color:C.inkMuted}}>
                              {k.label} <strong style={{color:C.inkMid}}>{k.n}</strong>
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                ));
              })()}
            </Card>
          )}
        </div>
      )}
      </Sheet>

      {/* ════ WHAT THIS FIGURE MEANS (#v4.8.0) ════ */}
      <Sheet open={!!why} onClose={() => setWhy(null)}
        title={(why && EXPLAIN[why] && EXPLAIN[why].title) || "About this figure"}>
        {why && EXPLAIN[why] && (
          <div>
            <div style={{display:"inline-flex",alignItems:"center",gap:6,
              background:EXPLAIN[why].how === "estimated" ? ACT.hiit.col + "1A" : C.sageFog,
              borderRadius:999,padding:"5px 11px",marginTop:-4,marginBottom:12}}>
              <span style={{width:6,height:6,borderRadius:3,flexShrink:0,
                background:EXPLAIN[why].how === "estimated" ? ACT.hiit.col : C.sage}} />
              <span style={{fontSize:11,fontWeight:700,color:C.ink,
                textTransform:"uppercase",letterSpacing:"0.06em"}}>
                {HOW_LABEL[EXPLAIN[why].how]}
              </span>
            </div>
            <div style={{fontSize:13,color:C.inkMid,lineHeight:1.65}}>
              {distText(EXPLAIN[why].body)}
            </div>
          </div>
        )}
      </Sheet>

      {/* ════ CYCLING RECORDS (#v4.6.5) — the ride equivalent of the above ════ */}
      <Sheet open={showRideRecords} onClose={() => setShowRideRecords(false)}
        title={"Cycling records \u00B7 " + (range.days ? range.label : "All time")}>
        <div style={{fontSize:12,color:C.inkMuted,lineHeight:1.5,marginTop:-8,marginBottom:14}}>
          {range.days ? "Your best on the bike for " + range.phrase.replace(/^last /, "the last ") + ", with your all-time best underneath where it's quicker."
                      : "Best ever on the bike, from every ride logged or imported."}
          {" "}Runs and walks are kept out, so nothing here is a running time in disguise.
        </div>
        {cyclePbs.map(b => (
          <div key={b.id} style={{display:"flex",alignItems:"center",gap:12,padding:"11px 0",
            borderBottom:"1px solid " + C.lineSoft}}>
            <div style={{width:40,fontFamily:FONT.display,fontSize:15,color:C.sageDark}}>{b.label}</div>
            <div style={{flex:1}}>
              <div style={{fontFamily:FONT.display,fontSize:17,color:C.ink,lineHeight:1}}>
                {b.inRange ? fmtClock(b.inRange.mins) : "-"}
              </div>
              <div style={{fontSize:11,color:C.inkMuted,marginTop:3}}>
                {b.inRange ? fmtSpeed(b.inRange.speed) + " " + speedUnit() + " \u00B7 " + fmtDate(b.inRange.run.date)
                           : "no full " + b.label + " ride " + (range.days ? "in this range" : "logged yet")}
              </div>
              {range.days && b.allTime && (!b.inRange || b.allTime.mins < b.inRange.mins) && (
                <div style={{fontSize:11,color:C.sageDark,marginTop:2}}>
                  All-time {fmtClock(b.allTime.mins) + " \u00B7 " + fmtDate(b.allTime.run.date)}
                </div>
              )}
            </div>
          </div>
        ))}
        {(() => {
          let far = null, quick = null;
          for (const r of rCycles) {
            if (!r.distance) continue;
            if (!far || r.distance > far.distance) far = r;
            if (r.distance >= MIN_RIDE_KM) {
              const sp = speedOf(r);
              if (sp != null && (!quick || sp > quick.sp)) quick = { sp, run: r };
            }
          }
          const big = [];
          if (far) {
            const sp = speedOf(far);
            big.push(["Long", distOut(far.distance).toFixed(2) + " " + DIST_UNIT,
              (sp != null ? fmtSpeed(sp) + " " + speedUnit() + " \u00B7 " : "") + fmtDate(far.date)]);
          }
          if (quick) {
            big.push(["Fast", fmtSpeed(quick.sp) + " " + speedUnit(),
              distOut(quick.run.distance).toFixed(2) + " " + DIST_UNIT + " \u00B7 " + fmtDate(quick.run.date)]);
          }
          return big.map(([lab, val, sub]) => (
            <div key={lab} style={{display:"flex",alignItems:"center",gap:12,padding:"11px 0",
              borderBottom:"1px solid " + C.lineSoft}}>
              <div style={{width:40,fontFamily:FONT.display,fontSize:15,color:C.sageDark}}>{lab}</div>
              <div style={{flex:1}}>
                <div style={{fontFamily:FONT.display,fontSize:17,color:C.ink,lineHeight:1}}>{val}</div>
                <div style={{fontSize:11,color:C.inkMuted,marginTop:3}}>{sub}</div>
              </div>
            </div>
          ));
        })()}
        <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginTop:12,marginBottom:4}}>
          Fastest is an average over a whole ride of {distText(MIN_RIDE_KM + "km")} or more — Cadence has no
          per-kilometre splits, so it can't find your quickest stretch inside a ride,
          and top speed isn't in the data at all.
        </div>
        {(() => {
          const km = rCycles.reduce((a, r) => a + (r.distance || 0), 0);
          const mins = rCycles.reduce((a, r) => a + (durMin(r.duration) || 0), 0);
          const rows = [
            ["Rides", String(rCycles.length)],
            ["Ride " + DIST_UNIT, distOut(km).toFixed(0)],
            ["Total time", fmtDur(mins)],
            ["Average speed", mins > 0 ? fmtSpeed(km / (mins / 60)) + " " + speedUnit() : "-"],
          ];
          return rows.map(([l, v]) => (
            <div key={l} style={{display:"flex",justifyContent:"space-between",
              padding:"9px 0",borderBottom:"1px solid " + C.lineSoft}}>
              <span style={{fontSize:13,color:C.inkMid}}>{l}</span>
              <span style={{fontSize:13,fontWeight:700,color:C.ink}}>{v}</span>
            </div>
          ));
        })()}
      </Sheet>

      <div style={{fontFamily:FONT.display,fontSize:28,color:C.ink}}>
        Your Stats
      </div>
      <div style={{fontSize:11,color:C.inkMuted,marginBottom:14}}>
        {range.days ? cap(range.phrase) : rangeLabel + " \u2013 present"}
      </div>

      {/* ════ RANGE (#v45) — drives every number below ════ */}
      <div style={{display:"flex",gap:5,background:C.surfaceAlt,borderRadius:11,
        padding:4,marginBottom:12}}>
        {RANGES.map(r => (
          <button key={r.id} onClick={() => { haptic(6); setRangeId(r.id); }}
            style={{flex:1,padding:"8px 0",border:"none",cursor:"pointer",borderRadius:8,
              fontFamily:FONT.ui,fontSize:12,fontWeight:600,
              background:rangeId === r.id ? C.surface : "transparent",
              color:rangeId === r.id ? C.ink : C.inkMuted,
              boxShadow:rangeId === r.id ? "0 1px 4px " + C.shadow : "none"}}>
            {r.label}
          </button>
        ))}
      </div>

      {/* ════ TABS ════ */}
      <div style={{display:"flex",gap:16,borderBottom:"1px solid " + C.lineSoft,
        marginBottom:16,overflowX:"auto"}}>
        {[["overview","Overview"],["running","Running"],
          ...(cyclesAll.length ? [["cycling","Cycling"]] : []),
          ["training","Training"],["body","Body"]].map(([id,lbl]) => (
          <button key={id} onClick={() => { haptic(6); setStatTab(id); }}
            style={{background:"none",border:"none",cursor:"pointer",padding:"0 0 9px",
              fontFamily:FONT.ui,fontSize:13,whiteSpace:"nowrap",
              fontWeight:statTab === id ? 700 : 500,
              color:statTab === id ? C.sageDark : C.inkMuted,
              borderBottom:"2px solid " + (statTab === id ? C.sage : "transparent"),
              marginBottom:-1}}>
            {lbl}
          </button>
        ))}
      </div>

      {statTab === "overview" && (<>

      {/* ════ WEEKLY GOAL STREAK (#v4.14.0) ════ */}
      {(() => {
        const st = goalStreak(sessions, getGoals(profile), readGoalHist());
        if (!st) return null;
        const recent = st.weeks.slice(-12);
        const g = getGoals(profile);
        const left = GOAL_KEYS.filter(k => g[k] > 0 && st.open.c[k] < g[k])
          .map(k => (g[k] - st.open.c[k]) + " " + ({ strength: "strength", runs: "run", walks: "walk",
            mobility: "mobility", other: "other" })[k] + ((g[k] - st.open.c[k]) > 1 && k !== "strength" && k !== "mobility" && k !== "other" ? "s" : ""));
        return (
          <Card style={{padding:"15px 17px",marginBottom:8}}>
            <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:10}}>
              <span style={{fontFamily:FONT.display,fontSize:17,color:C.ink}}>Weekly goals streak</span>
              <span style={{fontSize:11,color:C.inkMuted}}>best {st.best} {st.best === 1 ? "week" : "weeks"}</span>
            </div>
            <div style={{display:"flex",alignItems:"baseline",gap:7,marginTop:8}}>
              <span style={{fontFamily:FONT.display,fontSize:40,lineHeight:1,
                color:st.cur ? C.sageDark : C.inkMuted}}>{st.cur}</span>
              <span style={{fontSize:13,color:C.inkMid}}>
                {st.cur === 1 ? "week" : "weeks"} in a row with every ring closed
              </span>
            </div>
            <div aria-label={"Last " + recent.length + " weeks: " + recent.filter(w => w.hit).length + " hit"}
              style={{display:"flex",gap:4,marginTop:12}}>
              {recent.map(w => (
                <div key={w.k} title={fmtDate(w.k)} style={{flex:1,height:10,borderRadius:3,
                  background:w.hit ? C.sage : w.open ? "transparent" : C.surfaceAlt,
                  border:w.open && !w.hit ? "1.5px dashed " + C.sageLight : "none",
                  boxSizing:"border-box"}} />
              ))}
            </div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.inkMuted,marginTop:4}}>
              <span>{recent.length} weeks ago</span><span>this week</span>
            </div>
            <div style={{fontSize:12,color:C.inkMid,lineHeight:1.5,marginTop:10}}>
              {st.open.hit ? "This week is done. "
                : "This week: " + left.join(", ") + " to go. "}
              {st.hitCount} of the last {st.total} weeks hit.
            </div>
            <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.45,marginTop:4}}>
              Each week is judged against the targets you had that week.
              {(() => {
                // "0000-00-00" is the baseline for weeks before the first record (#v4.22.0)
                const h = readGoalHist(), real = Object.keys(h).filter(k => k > "0000-00-00").sort();
                return h["0000-00-00"] || !real.length ? null
                  : " Weeks before " + fmtDate(real[0]) + " use the earliest saved ones.";
              })()}
            </div>
          </Card>
        );
      })()}

      {/* ════ WEEKLY GOALS (#v4.22.0) — this week against the targets in Settings ════ */}
      {(() => {
        const wg = getGoals(profile), on = GOAL_KEYS.filter(k => wg[k] > 0);
        if (!on.length) return null;
        const wc = goalCounts(sessions.filter(s => s.date >= weekStartISO(todayISO())));
        const META = { strength: ["Strength", ACT.strength.col], runs: ["Runs", ACT.run.col],
          walks: ["Walks", ACT.walk.col], mobility: ["Mobility", ACT.core.col], other: ["Other", ACT.other.col] };
        const closed = on.filter(k => wc[k] >= wg[k]).length;
        return (
          <Card style={{padding:"15px 17px",marginBottom:8}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:12}}>
              <span style={{fontFamily:FONT.display,fontSize:17,color:C.ink}}>This week's goals</span>
              <span style={{fontSize:11,color:closed === on.length ? C.sageDark : C.inkMuted,fontWeight:600}}>
                {closed} of {on.length} done
              </span>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:11}}>
              {on.map(k => {
                const [l, col] = META[k], now = wc[k] || 0, goal = wg[k], hit = now >= goal;
                return (
                  <div key={k}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:5}}>
                      <span style={{fontSize:13,color:C.inkMid}}>{l}</span>
                      <span style={{fontSize:12,color:hit ? C.sageDark : C.inkSoft,fontWeight:hit ? 700 : 500}}>
                        {now}{" / "}{goal}{hit ? " \u2713" : ""}
                      </span>
                    </div>
                    <div style={{background:C.surfaceAlt,borderRadius:100,height:5,overflow:"hidden"}}>
                      <div style={{height:"100%",borderRadius:100,width:Math.max(4, Math.min(100, now / goal * 100)) + "%",
                        background:col,opacity:hit ? 1 : 0.7,transition:"width 0.4s"}} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginTop:11}}>
              Monday to Sunday. Change the targets in Settings {"\u2192"} Weekly goals; earlier weeks keep the targets they had.
            </div>
          </Card>
        );
      })()}

      {/* ════ THIS RANGE AT A GLANCE ════ */}
      <Card style={{padding:"15px 17px",marginBottom:8}}>
        <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,textTransform:"uppercase",
          letterSpacing:"0.09em",marginBottom:12}}>
          {cap(range.phrase)}
        </div>
        <div style={{display:"flex",justifyContent:"space-between",textAlign:"center"}}>
          {[
            { v: rSessions.length, l: "Sessions" },
            { v: fmtDur(rangeMins), l: "Time" },
            { v: distOut(rangeKm).toFixed(0), l: "Run " + DIST_UNIT },
            { v: distOut(rangeCycleKm).toFixed(0), l: "Ride " + DIST_UNIT },
          ].map(item => (
            <div key={item.l} style={{flex:1}}>
              <div style={{fontFamily:FONT.display,fontSize:20,color:C.sageDark,lineHeight:1}}>
                {item.v}
              </div>
              <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
                letterSpacing:"0.07em",marginTop:4}}>{item.l}</div>
            </div>
          ))}
        </div>
      </Card>

      {monthSummary.sessions > 0 && (
        <Card style={{padding:"16px 18px",marginBottom:8,
          background:"linear-gradient(135deg," + C.sageFog + "," + C.surface + ")",
          border:"1px solid " + C.sagePale}}>
          <div style={{display:"flex",justifyContent:"space-between",
            alignItems:"baseline",marginBottom:14}}>
            <span style={{fontFamily:FONT.display,fontSize:20,color:C.ink}}>
              {monthName}
            </span>
            <span style={{fontSize:11,color:C.sage,fontWeight:700,
              textTransform:"uppercase",letterSpacing:"0.1em"}}>
              This month
            </span>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",textAlign:"center"}}>
            {[
              { v: monthSummary.sessions, l: "Sessions" },
              { v: monthSummary.workouts, l: "Workouts" },
              { v: monthSummary.runs,     l: "Runs" },
              { v: distOut(monthSummary.km).toFixed(1), l: cap(DIST_UNIT) },
            ].map(item => (
              <div key={item.l} style={{flex:1}}>
                <div style={{fontFamily:FONT.display,fontSize:24,color:C.sageDark,lineHeight:1}}>
                  {item.v}
                </div>
                <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
                  letterSpacing:"0.07em",marginTop:4}}>{item.l}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      </>)}

      {statTab === "body" && (<>
      <SecHead icon="body" label="Health" first />
      {/* Weight — tap to update (auto-syncs to Settings) */}
      <Card style={{padding:"14px 16px",marginBottom:8}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <button onClick={() => setShowBW(v => !v)}
            style={{display:"flex",alignItems:"center",gap:12,background:"none",
              border:"none",cursor:"pointer",fontFamily:FONT.ui,textAlign:"left",padding:0}}>
            <div style={{width:40,height:40,borderRadius:11,background:C.sageFog,
              display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
              <Ic n="body" sz={18} col={C.sage} />
            </div>
            <div>
              <div style={{fontSize:17,fontWeight:700,color:C.ink}}>
                {weightVal != null ? weightVal + " kg" : "Add weight"}
              </div>
              <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>
                {lastBW ? "Logged " + fmtDate(lastBW.date)
                  : weightFromProfile ? "From profile · tap to update"
                  : "Tap to log your weight"}
              </div>
            </div>
          </button>
          <div onClick={() => setShowBW(v => !v)}
            style={{color:C.sageLight,fontSize:20,cursor:"pointer"}}>
            {showBW ? "\u00D7" : "\u270E"}
          </div>
        </div>
        {showBW && (
          <div style={{marginTop:12,display:"flex",gap:10,alignItems:"flex-end"}}>
            <div style={{flex:1}}>
              <Field label="Weight (kg)" type="number" value={bwVal}
                onChange={setBwVal} placeholder={weightVal != null ? String(weightVal) : "72.5"} />
            </div>
            <div style={{marginBottom:16}}>
              <Btn label="Save" primary small onClick={() => {
                if (!bwVal) return;
                setBodyWeights(bw => [...bw, {date:todayISO(), weight:+bwVal}]);
                if (setProfile) setProfile(p => ({...p, weightKg:+bwVal}));
                setBwVal(""); setShowBW(false);
              }} />
            </div>
          </div>
        )}
        {bodyWeights.length > 1 && (() => {
          const sw = [...bodyWeights].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-12);
          const ws = sw.map(w => w.weight);
          const mn = Math.min(...ws), mx = Math.max(...ws);
          const padY = Math.max(0.4, (mx - mn) * 0.2);
          const lo = mn - padY, hi = mx + padY;
          const W = 280, H = 56;
          const xy = sw.map((w, i) => [
            sw.length === 1 ? W / 2 : (i / (sw.length - 1)) * W,
            H - ((w.weight - lo) / (hi - lo)) * H,
          ]);
          const pts = xy.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
          return (
            <div style={{marginTop:12,paddingTop:10,borderTop:"1px solid " + C.lineSoft}}>
              <svg width="100%" height={H} viewBox={"0 0 " + W + " " + H}
                preserveAspectRatio="none" style={{display:"block"}}>
                <polyline points={pts} fill="none" stroke={C.sage}
                  strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                {xy.map((p, i) => (
                  <circle key={i} cx={p[0]} cy={p[1]} r={i === xy.length - 1 ? 3.2 : 2.2}
                    fill={i === xy.length - 1 ? C.sageDark : C.sage} />
                ))}
              </svg>
              <div style={{display:"flex",justifyContent:"space-between",
                fontSize:11,color:C.inkMuted,marginTop:4}}>
                <span>{fmtDate(sw[0].date)}</span>
                <span style={{color:C.inkSoft}}>{mn} - {mx} kg</span>
                <span>{fmtDate(sw[sw.length - 1].date)}</span>
              </div>
            </div>
          );
        })()}
      </Card>

      {/* BMI with category + colour scale */}
      {bmi && bmiI && (
        <Card style={{padding:"13px 15px",marginBottom:8}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
            marginBottom:10}}>
            <span onClick={() => { haptic(8); setWhy("bmi"); }}
              style={{fontSize:12,color:C.inkSoft,cursor:"pointer",display:"flex",
                alignItems:"center",gap:5}}>
              <span style={{width:5,height:5,borderRadius:3,background:ACT.hiit.col,
                display:"inline-block"}} />
              Body mass index
              <span style={{color:C.sageLight}}>{"\u24D8"}</span>
            </span>
            <span style={{display:"flex",alignItems:"baseline",gap:8}}>
              <span style={{fontSize:17,fontWeight:700,color:bmiI.col}}>{bmi.toFixed(1)}</span>
              <span style={{fontSize:11,fontWeight:700,color:bmiI.col,
                background:bmiI.col + "1A",borderRadius:6,padding:"2px 7px"}}>
                {bmiI.label}
              </span>
            </span>
          </div>
          <div style={{position:"relative",height:8,borderRadius:4,
            background:"linear-gradient(90deg,#D14B3D 0%,#E0903A 22%,#4E9E5B 42%,#4E9E5B 58%,#E0903A 78%,#D14B3D 100%)"}}>
            <div style={{position:"absolute",top:"50%",left:(bmiI.pos*100)+"%",
              width:14,height:14,borderRadius:"50%",background:C.surface,
              border:"2.5px solid " + bmiI.col,transform:"translate(-50%,-50%)",
              boxShadow:"0 1px 3px rgba(0,0,0,0.2)"}} />
          </div>
          <div style={{display:"flex",justifyContent:"space-between",marginTop:6}}>
            <span style={{fontSize:11,color:C.inkMuted}}>Under</span>
            <span style={{fontSize:11,color:C.inkMuted}}>Healthy</span>
            <span style={{fontSize:11,color:C.inkMuted}}>Over</span>
          </div>
        </Card>
      )}

      {/* BMR + TDEE — measured where the Watch's data allows (#v4.19.1) */}
      {(energy || measuredEnergy) && (() => { const en = measuredEnergy || energy; return (
        <Card style={{padding:"13px 15px",marginBottom:8}}>
          <div style={{display:"flex",gap:10}}>
            <div style={{flex:1,textAlign:"center",padding:"6px 4px",
              background:C.sageFog,borderRadius:10}}>
              <div style={{fontSize:20,fontWeight:700,color:C.sageDeep}}>{en.bmr.toLocaleString()}</div>
              <div style={{fontSize:11,color:C.inkSoft,marginTop:1}}>Resting burn</div>
              <div style={{fontSize:11,color:C.inkMuted}}>kcal/day at rest</div>
            </div>
            <div style={{flex:1,textAlign:"center",padding:"6px 4px",
              background:C.sageFog,borderRadius:10}}>
              <div style={{fontSize:20,fontWeight:700,color:C.sageDeep}}>{en.tdee.toLocaleString()}</div>
              <div onClick={() => { haptic(8); setWhy(measuredEnergy ? "tdeeMeasured" : "tdee"); }}
                style={{fontSize:11,color:C.inkSoft,marginTop:1,cursor:"pointer",
                  display:"flex",alignItems:"center",gap:5}}>
                <span style={{width:5,height:5,borderRadius:3,background:ACT.hiit.col,
                  display:"inline-block"}} />
                Daily needs <span style={{color:C.sageLight}}>{"\u24D8"}</span>
              </div>
              <div style={{fontSize:11,color:C.inkMuted}}>kcal/day incl. activity</div>
            </div>
          </div>
          {measuredEnergy ? (
            <div style={{fontSize:11,color:C.inkMuted,marginTop:9,lineHeight:1.5}}>
              <strong style={{color:C.sageDark,fontWeight:600}}>Measured</strong> by your Watch {"\u00B7"} average
              of {measuredEnergy.n} days to {fmtDate(measuredEnergy.to)}.
              {energy && " The formula would say " + energy.bmr.toLocaleString() + " and "
                + energy.tdee.toLocaleString() + "."}
              {measuredEnergy.stale && " Import a new Health export to bring it up to date."}
            </div>
          ) : energy.estimatedSex ? (
            <div style={{fontSize:11,color:C.inkMuted,marginTop:9,lineHeight:1.5}}>
              Set your sex in Settings for a more accurate resting-calorie estimate.
            </div>
          ) : (
            <div style={{fontSize:11,color:C.inkMuted,marginTop:9,lineHeight:1.5}}>
              Estimated from your profile. Import a Health export to use your Watch's own figures.
            </div>
          )}
        </Card>
      ); })()}
      {!bmi && !energy && !measuredEnergy && (
        <Card style={{padding:"14px 16px",marginBottom:8}}>
          <div style={{fontSize:12,color:C.inkMuted,lineHeight:1.5}}>
            Add your height{!weightVal ? " and weight" : ""} in Settings to see BMI and
            resting-calorie estimates here.
          </div>
        </Card>
      )}

      {/* ════ CARDIO FITNESS — measured, not guessed (#v45) ════ */}
      <SecHead icon="hr" label="Cardio fitness" />
      <div style={{display:"flex",gap:8,marginBottom:8}}>
        <StatCard label="VO2 max"
          value={vo2Measured ? vo2Measured.v : (vo2Est || "-")}
          icon="hr" col={C.sky}
          sub={vo2Measured ? "Apple Health" : (vo2Est ? "estimated" : "no data")}
          why={vo2Measured ? "vo2" : "vo2est"} />
        <StatCard label="Resting HR" value={restingHR ? restingHR.v : "-"}
          icon="hr" col={C.heartRed} sub={restingHR ? "bpm" : "no data"}
          why={restingHR ? "restingHR" : null} />
        <StatCard label="Run HR" value={avgRunHR || "-"} icon="hr" col={C.terracotta}
          sub={avgRunHR ? "avg, runs" : "no runs"} />
      </div>
      {vo2Measured && (
        <Trend series={vo2InRange.length > 1 ? vo2InRange : vo2Series}
          label="VO2 max" target={targets.vo2} col={C.sky} decimals={1} />
      )}
      {rhrSeries.length > 1 && (
        <Trend series={rhrSeries.filter(x => x.date >= rangeFrom).length > 1
          ? rhrSeries.filter(x => x.date >= rangeFrom) : rhrSeries}
          label="Resting heart rate" col={C.heartRed} decimals={0} lowerBetter />
      )}
      <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,margin:"6px 2px 14px"}}>
        {vo2Measured
          ? "VO2 max and resting heart rate as measured by your watch, imported from Apple Health."
          : "Import a Health export to show the VO2 max your watch measured — the figure above is estimated from run times and will read high."}
      </div>
      </>)}

      {statTab === "training" && (<>
      <SecHead icon="dumbbell" label="Workouts" first />
      <div style={{display:"flex",gap:8,marginBottom:8}}>
        <Card onClick={() => setListSheet({
            title: (range.days ? cap(range.phrase) : "All sessions")
                   + " (" + rSessions.length + ")",
            sessions: rSessions })}
          style={{flex:1,padding:"13px 8px",textAlign:"center",cursor:"pointer",
            border:"1px solid " + C.sagePale}}>
          <Ic n="chart" sz={15} col={C.sage} />
          <div style={{fontFamily:FONT.display,fontSize:24,color:C.ink,marginTop:5,lineHeight:1}}>
            {rSessions.length}
          </div>
          <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
            letterSpacing:"0.08em",marginTop:2}}>Sessions</div>
          <div style={{fontSize:11,color:C.sageLight,marginTop:1}}>{"tap \u203A"}</div>
        </Card>
        <Card onClick={() => setListSheet({title:"This Week (" + weekSessions.length + ")", sessions:weekSessions})}
          style={{flex:1,padding:"13px 8px",textAlign:"center",cursor:"pointer",
            border:"1px solid " + C.sagePale}}>
          <Ic n="trophy" sz={15} col={C.sage} />
          <div style={{fontFamily:FONT.display,fontSize:24,color:C.ink,marginTop:5,lineHeight:1}}>
            {weekSessions.length}
          </div>
          <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
            letterSpacing:"0.08em",marginTop:2}}>This week</div>
          <div style={{fontSize:11,color:C.sageLight,marginTop:1}}>{"tap \u203A"}</div>
        </Card>
        <StatCard label="Mobility" value={mobilityN} icon="body" col={ACT.core.col} />
      </div>

      <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,
        textTransform:"uppercase",letterSpacing:"0.1em",margin:"10px 0 12px"}}>
        Workout Breakdown
      </div>
      {/* Only workouts actually done in this range (#v4.9.9). It listed every
         workout you own, so the breakdown was mostly 0x bars for sessions you
         have never run, burying the handful you actually use. */}
      {/* Deleted workouts keep their row, under the name they were logged with (#v4.12.0) */}
      {[...Object.values(wks), ...Object.values(workouts.reduce((a, s) => {
          if (s.workoutId && !wks[s.workoutId]) a[s.workoutId] = { id: s.workoutId, label: s.label, hue: C.sage };
          return a;
        }, {}))]
        .map(wk => ({ wk, cnt: workouts.filter(s => s.workoutId === wk.id).length }))
        .filter(x => x.cnt > 0)
        .sort((a, b) => b.cnt - a.cnt)
        .map(({ wk, cnt }) => {
        const pct = workouts.length > 0 ? cnt / workouts.length : 0;
        return (
          <Card key={wk.id} style={{padding:"12px 15px",marginBottom:8}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:7}}>
              <div style={{fontSize:13,fontWeight:600,color:C.ink}}>
                {wk.name || wk.label}
              </div>
              <div style={{fontSize:13,fontWeight:700,color:wk.hue}}>{cnt}x</div>
            </div>
            <div style={{background:C.surfaceAlt,borderRadius:100,height:5}}>
              <div style={{background:"linear-gradient(90deg,"+C.sageLight+","+wk.hue+")",
                height:"100%",borderRadius:100,width:(pct*100)+"%",
                transition:"width 0.6s"}} />
            </div>
          </Card>
        );
      })}

      {(Object.keys(prs).length > 0 || holdPrs.length > 0) && (
        <div>
          <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,
            textTransform:"uppercase",letterSpacing:"0.1em",
            margin:"20px 0 12px",display:"flex",alignItems:"center",gap:6}}>
            <Ic n="star" sz={13} col={C.gold} />
            Personal Records
          </div>
          {/* Grouped into body-part folders (#v4.10.14), using the same buckets as
             the Muscle focus chart so the two always agree. Heaviest first. */}
          {(() => {
            const groups = {};
            Object.entries(prs).forEach(([n, kg]) => {
              const g = classifyMuscle(n);
              (groups[g] || (groups[g] = [])).push([n, kg]);
            });
            return [...MUSCLE_ORDER, "Other"].filter(g => groups[g]).map(g => {
              const rows = groups[g].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
              const open = !!prOpen[g];
              const col = MUSCLE_COL[g] || C.inkMuted;
              return (
                <Card key={g} style={{padding:0,marginBottom:6,overflow:"hidden"}}>
                  <button onClick={() => { haptic(6); setPrOpen(o => ({ ...o, [g]: !o[g] })); }}
                    style={{width:"100%",background:"none",border:"none",cursor:"pointer",
                      fontFamily:FONT.ui,padding:"12px 15px",display:"flex",alignItems:"center",
                      gap:10,textAlign:"left"}}>
                    <span style={{width:9,height:9,borderRadius:5,background:col,flexShrink:0}} />
                    <span style={{flex:1,minWidth:0}}>
                      <span style={{display:"block",fontSize:14,fontWeight:600,color:C.ink}}>{g}</span>
                      <span style={{display:"block",fontSize:11,color:C.inkMuted,marginTop:1}}>
                        {rows.length} {rows.length === 1 ? "exercise" : "exercises"}
                        {!open && " \u00B7 top " + rows[0][1] + " kg"}
                      </span>
                    </span>
                    <span style={{transform:"rotate(" + (open ? 180 : 0) + "deg)",transition:"transform 0.22s",
                      display:"flex"}}>
                      <Ic n="chevron" sz={14} col={C.inkMuted} />
                    </span>
                  </button>
                  {open && rows.map(([n, kg]) => (
                    <div key={n} style={{display:"flex",justifyContent:"space-between",alignItems:"center",
                      gap:10,padding:"10px 15px 10px 34px",borderTop:"1px solid " + C.lineSoft}}>
                      <span style={{minWidth:0}}>
                        <span style={{display:"block",fontSize:13,color:C.ink}}>{n}</span>
                        {prDates[n] && <span style={{display:"block",fontSize:11,color:C.inkMuted,marginTop:1}}>
                          set {fmtDate(prDates[n])}</span>}
                      </span>
                      <span style={{fontSize:13,fontWeight:700,color:C.gold,whiteSpace:"nowrap"}}>{kg} kg</span>
                    </div>
                  ))}
                </Card>
              );
            });
          })()}
          {holdPrs.length > 0 && (
            <Card style={{padding:0,marginBottom:6,overflow:"hidden"}}>
              <button onClick={() => { haptic(6); setPrOpen(o => ({ ...o, __holds: !o.__holds })); }}
                style={{width:"100%",background:"none",border:"none",cursor:"pointer",
                  fontFamily:FONT.ui,padding:"12px 15px",display:"flex",alignItems:"center",
                  gap:10,textAlign:"left"}}>
                <Ic n="timer" sz={12} col={C.sky} sw={2} />
                <span style={{flex:1,minWidth:0}}>
                  <span style={{display:"block",fontSize:14,fontWeight:600,color:C.ink}}>Longest holds</span>
                  <span style={{display:"block",fontSize:11,color:C.inkMuted,marginTop:1}}>
                    {holdPrs.length} {holdPrs.length === 1 ? "exercise" : "exercises"}, timed in the app
                    {!prOpen.__holds && " \u00B7 top " + holdPrs[0][1] + "s"}
                  </span>
                </span>
                <span style={{transform:"rotate(" + (prOpen.__holds ? 180 : 0) + "deg)",transition:"transform 0.22s",
                  display:"flex"}}>
                  <Ic n="chevron" sz={14} col={C.inkMuted} />
                </span>
              </button>
              {prOpen.__holds && holdPrs.map(([n, v, d]) => (
                <div key={n} style={{display:"flex",justifyContent:"space-between",alignItems:"center",
                  gap:10,padding:"10px 15px 10px 34px",borderTop:"1px solid " + C.lineSoft}}>
                  <span style={{minWidth:0}}>
                    <span style={{display:"block",fontSize:13,color:C.ink}}>{n}</span>
                    {d && <span style={{display:"block",fontSize:11,color:C.inkMuted,marginTop:1}}>set {fmtDate(d)}</span>}
                  </span>
                  <span style={{fontSize:13,fontWeight:700,color:C.sky,whiteSpace:"nowrap"}}>
                    {v >= 60 ? clockOf(v) : v + "s"}
                  </span>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* ════ TRAINING INSIGHTS (#1 #2 #3) ════ */}
      {(muscleBalance || volumeWeeks || exSel) && (
        <SecHead icon="chart" label="Training insights" />
      )}

      {/* #1 — Muscle focus across the selected range, by sets */}
      {muscleBalance && (() => {
        const max = Math.max(1, ...MUSCLE_ORDER.map(m => muscleBalance[m]));
        const total = MUSCLE_ORDER.reduce((a, m) => a + muscleBalance[m], 0);
        const trained = MUSCLE_ORDER.filter(m => muscleBalance[m] > 0);
        const least = [...MUSCLE_ORDER].sort((a, b) => muscleBalance[a] - muscleBalance[b])[0];
        // Tap a body part to see its weekly volume (#v4.17.0) — only parts with weighted lifts
        const hasVol = m => !!volumeWeeks && volumeWeeks.some(w => w.parts[m] > 0);
        const anyVol = MUSCLE_ORDER.some(hasVol);
        const toVolume = m => {
          haptic(6); setVolPart(m);
          setTimeout(() => { const el = document.getElementById("cad-volume");
            if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 30);
        };
        return (
          <Card style={{padding:"14px 16px",marginBottom:8}}>
            <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,textTransform:"uppercase",
              letterSpacing:"0.09em",marginBottom:12}}>Muscle focus · {range.phrase}</div>
            {MUSCLE_ORDER.map(m => {
              const tap = hasVol(m);
              return (
              <div key={m} role={tap ? "button" : undefined} tabIndex={tap ? 0 : undefined}
                aria-label={tap ? m + ", " + muscleBalance[m] + " sets. Show weekly volume" : undefined}
                onClick={tap ? () => toVolume(m) : undefined}
                onKeyDown={tap ? e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toVolume(m); } } : undefined}
                style={{display:"flex",alignItems:"center",gap:10,marginBottom:8,cursor:tap ? "pointer" : "default"}}>
                <span style={{fontSize:11,color:C.inkMid,width:64,flexShrink:0}}>{m}</span>
                <div style={{flex:1,height:8,background:C.surfaceAlt,borderRadius:4,overflow:"hidden"}}>
                  <div style={{height:"100%",borderRadius:4,
                    width:(muscleBalance[m] / max * 100) + "%",
                    background:MUSCLE_COL[m],transition:"width 0.5s"}} />
                </div>
                <span style={{fontSize:11,color:C.inkMuted,minWidth:46,textAlign:"right",flexShrink:0,whiteSpace:"nowrap"}}>
                  {muscleBalance[m]} set{muscleBalance[m] === 1 ? "" : "s"}
                </span>
                <span aria-hidden="true" style={{fontSize:12,color:tap ? C.inkMuted : "transparent",width:8,flexShrink:0}}>{"\u203A"}</span>
              </div>
              );
            })}
            {total > 0 && trained.length < MUSCLE_ORDER.length && (
              <div style={{fontSize:11,color:C.inkMid,lineHeight:1.5,marginTop:6,
                background:C.surfaceAlt,borderRadius:9,padding:"8px 11px"}}>
                Lightest area lately: <strong style={{color:MUSCLE_COL[least]}}>{least}</strong>.
                A session that hits it would even things out.
              </div>
            )}
            <div style={{fontSize:11,color:C.inkMuted,marginTop:8,lineHeight:1.4}}>
              Estimated from each workout's exercises — a rough guide, not a precise count.
              {anyVol && " Tap a body part to see its weekly volume."}
            </div>
          </Card>
        );
      })()}

      {/* #2 — Weekly volume (weighted tonnage) */}
      {volumeWeeks && (() => {
        const parts = MUSCLE_ORDER.filter(m => volumeWeeks.some(w => w.parts[m] > 0));
        const part = parts.includes(volPart) ? volPart : "all";
        const vals = volumeWeeks.map(w => part === "all" ? w.vol : w.parts[part]);
        const barCol = part === "all" ? C.sageDark : MUSCLE_COL[part];
        const max = Math.max(1, ...vals);
        const latest = vals[vals.length - 1], prev = vals[vals.length - 2] || 0;
        const delta = latest - prev;
        const fmtVol = v => v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + "k" : String(v);
        return (
          <div id="cad-volume" style={{scrollMarginTop:12}}>
          <Card style={{padding:"14px 16px",marginBottom:8}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:4}}>
              <span style={{fontSize:11,fontWeight:600,color:C.inkSoft,textTransform:"uppercase",
                letterSpacing:"0.09em"}}>Weekly volume</span>
              <span style={{fontSize:11,color:C.inkMuted}}>kg lifted / week</span>
            </div>
            {parts.length > 1 && (
              <div role="group" aria-label="Body part" style={{display:"flex",gap:5,flexWrap:"wrap",margin:"6px 0 8px"}}>
                {["all", ...parts].map(p => (
                  <button key={p} onClick={() => { haptic(6); setVolPart(p); }} aria-pressed={part === p}
                    style={{border:"1px solid " + (part === p ? (p === "all" ? C.sageDark : MUSCLE_COL[p]) : C.line),
                      background:part === p ? (p === "all" ? C.sageDark : MUSCLE_COL[p]) + "22" : "transparent",
                      color:part === p ? C.ink : C.inkMuted,borderRadius:100,padding:"4px 10px",
                      fontFamily:FONT.ui,fontSize:11,fontWeight:600,cursor:"pointer"}}>
                    {p === "all" ? "All" : p}
                  </button>
                ))}
              </div>
            )}
            <div style={{display:"flex",alignItems:"baseline",gap:8,marginBottom:12}}>
              <span style={{fontFamily:FONT.display,fontSize:24,color:C.ink}}>{fmtVol(latest)}</span>
              <span style={{fontSize:11,color:C.inkMuted}}>this week</span>
              {prev > 0 && (
                <span style={{fontSize:11,fontWeight:600,
                  color:delta >= 0 ? C.sageDark : C.terracotta}}>
                  {delta >= 0 ? "▲ " : "▼ "}{fmtVol(Math.abs(delta))}
                </span>
              )}
            </div>
            <div style={{display:"flex",alignItems:"flex-end",gap:4,height:64}}>
              {volumeWeeks.map((wk, i) => (
                <div key={wk.week} style={{flex:1,display:"flex",flexDirection:"column",
                  justifyContent:"flex-end",height:"100%"}}>
                  <div style={{height:Math.max(2, vals[i] / max * 100) + "%",
                    background:barCol,opacity:i === volumeWeeks.length - 1 ? 1 : 0.45,
                    borderRadius:"4px 4px 2px 2px",transition:"height 0.5s",minHeight:2}} />
                </div>
              ))}
            </div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.inkMuted,marginTop:5}}>
              <span>{fmtDate(volumeWeeks[0].week)}</span>
              <span>this week</span>
            </div>
            <div style={{fontSize:11,color:C.inkMuted,marginTop:7,lineHeight:1.4}}>
              Sets × reps × weight. Bodyweight moves aren't counted.
              {part !== "all" && " Only exercises counted as " + part + "."}
            </div>
          </Card>
          </div>
        );
      })()}

      {/* #3 — Per-exercise progress */}
      {exSel && (() => {
        const series = exerciseSeries[exSel].slice(-12);
        const ws = series.map(p => p.weight);
        const mn = Math.min(...ws), mx = Math.max(...ws);
        const padY = Math.max(0.5, (mx - mn) * 0.2);
        const lo = mn - padY, hi = mx + padY;
        const W = 280, H = 60;
        const xy = series.map((p, i) => [
          series.length === 1 ? W / 2 : (i / (series.length - 1)) * W,
          H - ((p.weight - lo) / (hi - lo || 1)) * H,
        ]);
        const pts = xy.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
        const first = ws[0], last = ws[ws.length - 1], chg = +(last - first).toFixed(1);
        return (
          <Card style={{padding:"14px 16px",marginBottom:8}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
              gap:10,marginBottom:10}}>
              <span style={{fontSize:11,fontWeight:600,color:C.inkSoft,textTransform:"uppercase",
                letterSpacing:"0.09em"}}>Exercise progress</span>
              <select value={exSel} onChange={e => setExPick(e.target.value)}
                style={{maxWidth:160,fontSize:12,fontFamily:FONT.ui,color:C.ink,
                  background:C.surfaceAlt,border:"1px solid " + C.line,borderRadius:8,
                  padding:"5px 8px",outline:"none"}}>
                {exerciseNames.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div style={{display:"flex",alignItems:"baseline",gap:8,marginBottom:8}}>
              <span style={{fontFamily:FONT.display,fontSize:24,color:C.ink}}>{last}<span style={{fontSize:12,color:C.inkMuted}}> kg</span></span>
              {chg !== 0 && (
                <span style={{fontSize:11,fontWeight:600,color:chg > 0 ? C.sageDark : C.terracotta}}>
                  {chg > 0 ? "▲ +" : "▼ "}{chg} kg since start
                </span>
              )}
            </div>
            <svg width="100%" height={H} viewBox={"0 0 " + W + " " + H}
              preserveAspectRatio="none" style={{display:"block"}}>
              <polyline points={pts} fill="none" stroke={C.sage}
                strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {xy.map((p, i) => (
                <circle key={i} cx={p[0]} cy={p[1]} r={i === xy.length - 1 ? 3.2 : 2.2}
                  fill={i === xy.length - 1 ? C.sageDark : C.sage} />
              ))}
            </svg>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.inkMuted,marginTop:4}}>
              <span>{fmtDate(series[0].date)}</span>
              <span>{series.length} logged</span>
              <span>{fmtDate(series[series.length - 1].date)}</span>
            </div>
          </Card>
        );
      })()}

      </>)}

      {statTab === "running" && (<>
      {/* ════ RUNNING GOALS (#v45; moved here from Overview in v4.22.0) ════ */}
      <Card style={{padding:"15px 17px",marginBottom:8}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
          <span style={{fontFamily:FONT.display,fontSize:17,color:C.ink}}>Running goals</span>
          <button onClick={() => setEditGoals(v => !v)}
            style={{background:"none",border:"none",cursor:"pointer",color:C.sage,
              fontSize:11,fontWeight:700,fontFamily:FONT.ui}}>
            {editGoals ? "Done" : "Edit"}
          </button>
        </div>
        {editGoals ? (
          <div>
            {[["fiveK","5K target (min)",10,60],["tenK","10K target (min)",20,120],
              ["vo2","VO2 max target",30,80]].map(([k,lbl,mn,mx]) => (
              <div key={k} style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                padding:"8px 0",borderBottom:"1px solid " + C.lineSoft}}>
                <span style={{fontSize:13,color:C.inkMid}}>{lbl}</span>
                <div style={{display:"flex",alignItems:"center",gap:10}}>
                  <button onClick={() => setTarget(k, Math.max(mn, targets[k] - (k === "fiveK" || k === "tenK" ? 0.5 : 1)))}
                    style={{width:30,height:30,borderRadius:9,border:"1px solid " + C.line,
                      background:C.surfaceAlt,cursor:"pointer",fontSize:17,color:C.inkMid}}>{"\u2212"}</button>
                  <span style={{fontFamily:FONT.display,fontSize:17,minWidth:46,textAlign:"center"}}>
                    {k === "fiveK" || k === "tenK" ? fmtClock(targets[k]) : targets[k]}
                  </span>
                  <button onClick={() => setTarget(k, Math.min(mx, targets[k] + (k === "fiveK" || k === "tenK" ? 0.5 : 1)))}
                    style={{width:30,height:30,borderRadius:9,border:"1px solid " + C.line,
                      background:C.surfaceAlt,cursor:"pointer",fontSize:17,color:C.inkMid}}>+</button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{display:"flex",flexDirection:"column",gap:11}}>
            {(() => {
              // By id, not position — PB_BUCKETS gained a 1K entry in v4.6.4.
              const byId = id => (pbs.find(b => b.id === id) || {}).allTime || null;
              const pb5 = byId("5k"), pb10 = byId("10k");
              const rows = [
                { l: "5K",  now: pb5 ? pb5.mins : null,  goal: targets.fiveK, fmt: fmtClock, lower: true },
                { l: "10K", now: pb10 ? pb10.mins : null, goal: targets.tenK, fmt: fmtClock, lower: true },
                { l: "VO2 max", now: vo2Measured ? vo2Measured.v : null, goal: targets.vo2,
                  fmt: v => (v == null ? "-" : v.toFixed(1)), lower: false },
              ];
              return rows.map(r => {
                const has = r.now != null;
                const pct = !has ? 0 : Math.max(0.04, Math.min(1,
                  r.lower ? r.goal / r.now : r.now / r.goal));
                const hit = has && (r.lower ? r.now <= r.goal : r.now >= r.goal);
                return (
                  <div key={r.l}>
                    <div style={{display:"flex",justifyContent:"space-between",
                      alignItems:"baseline",marginBottom:4}}>
                      <span style={{fontSize:12,color:C.inkMid}}>{r.l}</span>
                      <span style={{fontSize:12,color:C.inkMuted}}>
                        <strong style={{color:hit ? C.sageDark : C.ink,fontSize:13}}>{r.fmt(r.now)}</strong>
                        {" / "}{r.fmt(r.goal)}
                      </span>
                    </div>
                    <div style={{background:C.surfaceAlt,borderRadius:100,height:5,overflow:"hidden"}}>
                      <div style={{height:"100%",borderRadius:100,width:(pct*100)+"%",
                        background:hit ? C.sageDark : C.sage,transition:"width 0.4s"}} />
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        )}
        {!editGoals && (
          <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginTop:11}}>
            5K and 10K are your best ever at the full distance. VO2 max is your watch's latest reading.
          </div>
        )}
      </Card>


      {/* ════ PERSONAL BESTS BY DISTANCE (#v45) ════ */}
      <SecHead icon="trophy" label="Bests by distance" first />
      <div style={{display:"flex",gap:8,marginBottom:8}}>
        {pbs.filter(b => b.tile).map(b => (
          <Card key={b.id} style={{flex:1,padding:"13px 6px",textAlign:"center"}}>
            <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
              letterSpacing:"0.08em"}}>{b.label}</div>
            <div style={{fontFamily:FONT.display,fontSize:20,color:b.inRange ? C.sky : C.inkMuted,
              marginTop:5,lineHeight:1}}>
              {b.inRange ? fmtClock(b.inRange.mins) : "-"}
            </div>
            <div style={{fontSize:11,color:C.inkMuted,marginTop:4}}>
              {b.inRange ? fmtPace(b.inRange.pace) + paceUnit() : "none in range"}
            </div>
            {b.allTime && (!b.inRange || b.allTime.mins < b.inRange.mins - 0.01) && (
              <div style={{fontSize:11,color:C.sageLight,marginTop:3}}>
                PB {fmtClock(b.allTime.mins)}
              </div>
            )}
          </Card>
        ))}
      </div>

      {/* Records live in a sheet rather than cluttering the scroll. They sit with
         the running stats (#v4.6.2) — every record in the sheet is a run. */}
      <button onClick={() => { haptic(8); setShowRecords(true); }}
        style={{width:"100%",background:C.surface,border:"1px solid " + C.line,borderRadius:13,
          padding:"13px 16px",cursor:"pointer",fontFamily:FONT.ui,display:"flex",
          alignItems:"center",gap:12,textAlign:"left",marginBottom:8}}>
        <div style={{width:34,height:34,borderRadius:10,background:C.sageFog,flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <Ic n="trophy" sz={15} col={C.sageDark} />
        </div>
        <div style={{flex:1}}>
          <div style={{fontSize:13,fontWeight:600,color:C.ink}}>Personal records</div>
          <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>{range.days ? "Best at every distance \u00B7 " + range.phrase : "Best ever at every distance"}</div>
        </div>
        <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
      </button>

      <div style={{display:"flex",gap:8,marginBottom:8}}>
        <StatCard label="Runs / wk" value={runsPerWk || "-"} icon="chart" col={C.sage}
          sub={range.days ? "in range" : "all time"} />
        <StatCard label="Fastest" value={bestPace || "-"} icon="run" col={C.sky} why="bestPace"
          sub={bestPace ? paceUnit() + ", " + distText("3km") + "+" : "no runs"} />
        <StatCard label="Longest" value={longestRun ? distOut(longestRun).toFixed(1) : "-"}
          icon="run" col={C.sky} sub={longestRun ? DIST_UNIT : null} />
      </div>

      {/* Best 5K / 10K month by month against the target (#v4.12.0). Same rules as
         the records, one best per month. Short ranges widen to a year: a month
         of monthly bests is a single dot. */}
      <SecHead icon="chart" label="5K and 10K progress" />
      {(() => {
        const b = PB_BUCKETS.find(x => x.id === raceId);
        const d = new Date();
        const from = rangeId === "all" || rangeId === "1y" ? rangeFrom
          : localISO(new Date(d.getFullYear(), d.getMonth() - 11, 1));
        const months = {};
        runsOnly.forEach(r => { if ((r.date || "") >= from)
          (months[r.date.slice(0, 7)] = months[r.date.slice(0, 7)] || []).push(r); });
        const series = Object.keys(months).sort()
          .map(k => quicker(bestAt(months[k], b), bestSplitIn(months[k], b.id)))
          .filter(Boolean).map(x => ({ date: x.run.date, v: x.mins }));
        const goal = raceId === "5k" ? targets.fiveK : targets.tenK;
        const span = rangeId === "all" ? "all time" : rangeId === "1y" ? thisYear : "last 12 months";
        return (<>
          <div style={{display:"flex",gap:5,background:C.surfaceAlt,borderRadius:11,padding:4,marginBottom:8}}>
            {["5k","10k"].map(id => (
              <button key={id} onClick={() => { haptic(6); setRaceId(id); }} aria-pressed={raceId === id}
                style={{flex:1,padding:"8px 0",border:"none",cursor:"pointer",borderRadius:8,
                  fontFamily:FONT.ui,fontSize:12,fontWeight:600,
                  background:raceId === id ? C.surface : "transparent",
                  color:raceId === id ? C.ink : C.inkMuted,
                  boxShadow:raceId === id ? "0 1px 4px " + C.shadow : "none"}}>{id.toUpperCase()}</button>
            ))}
          </div>
          {series.length > 1
            ? <Trend series={series} target={goal} fmt={fmtClock} decimals={2} lowerBetter col={C.sky}
                value={Math.min(...series.map(x => x.v))} deltaValue={0}
                label={"Monthly best " + b.label}
                note={"Your best each month, " + span + ". The figure is the quickest; a lower line is faster."} />
            : <Card style={{padding:"14px 16px",marginBottom:8}}>
                <div style={{fontSize:12,color:C.inkMid,lineHeight:1.55}}>
                  {"This needs a " + b.label + " in at least two different months. "
                    + (series.length ? "There is one so far" : "There are none") + " in " 
                    + (rangeId === "all" ? "your history." : rangeId === "1y" ? thisYear + "." : "the last 12 months.")}
                </div>
              </Card>}
        </>);
      })()}

      {/* Pace trend at the distances actually run. The headline is the range's
         average pace — total time over total distance, so a long run counts for
         more than a short one — not the newest run, which sits in every range
         and so never changed when you switched range. The delta compares the
         newer half of the range with the older half. (#v4.6.3) */}
      {(() => {
        const runs = rRuns.filter(r => r.distance >= 3 && durMin(r.duration))
          .map(r => ({ date: r.date, km: r.distance, mins: durMin(r.duration),
                       v: +(durMin(r.duration) / r.distance).toFixed(2) }))
          .filter(p => p.v >= MIN_PACE && p.v < 12)
          .sort((a, b) => (a.date < b.date ? -1 : 1));
        if (runs.length < 2) return null;
        const paceOf = list => {
          const km = list.reduce((a, r) => a + r.km, 0);
          return km > 0 ? list.reduce((a, r) => a + r.mins, 0) / km : null;
        };
        const avg = paceOf(runs);
        // Half-on-half only once there are enough runs for it to mean anything.
        let d = null;
        if (runs.length >= 6) {
          const cut = Math.floor(runs.length / 2);
          const older = paceOf(runs.slice(0, cut)), newer = paceOf(runs.slice(cut));
          if (older != null && newer != null) d = newer - older;
        }
        return <Trend series={runs.map(r => ({ date: r.date, v: r.v }))}
          label={"Avg pace " + paceUnit() + " \u00b7 " + range.phrase}
          note={runs.length + " runs of " + distText("3km") + "+" + (d == null ? "" : " \u00b7 newer half vs older")}
          col={C.sageDark} decimals={2} lowerBetter
          value={avg} deltaValue={d == null ? 0 : d} fmt={fmtPace}
          onWhy={() => { haptic(8); setWhy("pace"); }} />;
      })()}

      <SecHead icon="run" label="Activity" />
      <Card style={{padding:"14px 16px",marginBottom:8}}>
        <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,
          textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:4}}>
          Last 7 Days
        </div>
        <div style={{fontSize:11,color:C.inkMuted,marginBottom:10,lineHeight:1.4}}>
          Each bar is a day; icons show what you did.
        </div>
        <div style={{display:"flex",gap:6,alignItems:"flex-end"}}>
          {last7.map((d, i) => (
            <div key={i} style={{flex:1,display:"flex",flexDirection:"column",
              alignItems:"center",gap:4}}>
              <div style={{width:"100%",minHeight:30,borderRadius:7,
                background:d.count ? C.sageFog : C.surfaceAlt,
                border:"1px solid " + (d.count ? C.sagePale : C.lineSoft),
                display:"flex",flexDirection:"column",alignItems:"center",
                justifyContent:"center",gap:2,padding:"6px 0"}}>
                {d.kinds.length > 0
                  ? d.kinds.map((k, ki) => <ActIcon key={ki} kind={k} sz={14} />)
                  : <div style={{width:5,height:5,borderRadius:"50%",background:C.mist}} />}
              </div>
              <div style={{fontSize:11,color:C.inkMuted,fontWeight:600}}>{d.label}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* Running — this month vs last month */}
      <MonthCompare title="Running" kind="run"
        thisM={runThis} lastM={runLast}
        thisLabel={thisMonthShort} lastLabel={lastMonthName}
        fmtDur={fmtDur} />
      {/* Walking — this month vs last month */}
      <MonthCompare title="Walking" kind="walk"
        thisM={walkThis} lastM={walkLast}
        thisLabel={thisMonthShort} lastLabel={lastMonthName}
        fmtDur={fmtDur} />
      {/* Cycling moved to its own tab in v4.6.5 */}

      </>)}

      {/* ════ CYCLING (#v4.6.5) — the running tab's shape, in km/h ════ */}
      {statTab === "cycling" && (<>

      {/* Nothing in range: a row of dashes tells you less than a sentence does.
         The records sheet below still has every all-time ride in it. */}
      {rCycles.length === 0 && (
        <Card style={{padding:"16px 18px",marginBottom:8,marginTop:4}}>
          <div style={{fontSize:13,color:C.inkMid,lineHeight:1.55}}>
            {cyclesAll.length
              ? "No rides in " + range.phrase.replace(/^last /, "the last ") + ". Your "
                + cyclesAll.length + " logged rides sit further back \u2014 widen the range "
                + "above, or open the records below."
              : "No rides logged yet."}
          </div>
        </Card>
      )}

      {rCycles.length > 0 && (<>
      <SecHead icon="trophy" label="Bests by distance" first />
      <div style={{display:"flex",gap:8,marginBottom:8}}>
        {cyclePbs.filter(b => b.tile).map(b => (
          <Card key={b.id} style={{flex:1,padding:"13px 6px",textAlign:"center"}}>
            <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
              letterSpacing:"0.08em"}}>{b.label}</div>
            <div style={{fontFamily:FONT.display,fontSize:20,
              color:b.inRange ? ACT.cycle.col : C.inkMuted,marginTop:5,lineHeight:1}}>
              {b.inRange ? fmtClock(b.inRange.mins) : "-"}
            </div>
            <div style={{fontSize:11,color:C.inkMuted,marginTop:4}}>
              {b.inRange ? fmtSpeed(b.inRange.speed) + " " + speedUnit() : "none in range"}
            </div>
            {b.allTime && (!b.inRange || b.allTime.mins < b.inRange.mins - 0.01) && (
              <div style={{fontSize:11,color:C.sageLight,marginTop:3}}>
                PB {fmtClock(b.allTime.mins)}
              </div>
            )}
          </Card>
        ))}
      </div>
      </>)}

      {/* Always shown, even when the range holds no ride; the sheet follows the range (#v4.10.10). */}
      <button onClick={() => { haptic(8); setShowRideRecords(true); }}
        style={{width:"100%",background:C.surface,border:"1px solid " + C.line,borderRadius:13,
          padding:"13px 16px",cursor:"pointer",fontFamily:FONT.ui,display:"flex",
          alignItems:"center",gap:12,textAlign:"left",marginBottom:8}}>
        <div style={{width:34,height:34,borderRadius:10,background:ACT.cycle.col + "1A",flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <ActIcon kind="cycle" sz={17} />
        </div>
        <div style={{flex:1}}>
          <div style={{fontSize:13,fontWeight:600,color:C.ink}}>Cycling records</div>
          <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>Longest, fastest and totals{range.days ? " \u00B7 " + range.phrase : ""}</div>
        </div>
        <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
      </button>

      {rCycles.length > 0 && (<>
      <div style={{display:"flex",gap:8,marginBottom:8}}>
        <StatCard label="Rides / wk" value={ridesPerWk || "-"} icon="chart" col={C.sage}
          sub={range.days ? "in range" : "all time"} />
        <StatCard label="Fastest" value={bestSpeedObj ? fmtSpeed(bestSpeedObj.speed) : "-"} why="speed"
          icon="cycle" col={ACT.cycle.col}
          sub={bestSpeedObj ? speedUnit() + ", " + distText(MIN_RIDE_KM + "km") + "+" : "no rides"} />
        <StatCard label="Longest" value={longestRide ? distOut(longestRide).toFixed(1) : "-"}
          icon="cycle" col={ACT.cycle.col} sub={longestRide ? DIST_UNIT : null} />
      </div>

      {/* Speed over the range. Higher is better here, so no lowerBetter. */}
      {(() => {
        const rides = rCycles.filter(r => r.distance >= 2 && speedOf(r) != null)
          .map(r => ({ date: r.date, km: r.distance, mins: durMin(r.duration),
                       v: +speedOf(r).toFixed(1) }))
          .sort((a, b) => (a.date < b.date ? -1 : 1));
        if (rides.length < 2) return null;
        const spOf = list => {
          const km = list.reduce((a, r) => a + r.km, 0);
          return km > 0 ? km / (list.reduce((a, r) => a + r.mins, 0) / 60) : null;
        };
        let d = null;
        if (rides.length >= 6) {
          const cut = Math.floor(rides.length / 2);
          const older = spOf(rides.slice(0, cut)), newer = spOf(rides.slice(cut));
          if (older != null && newer != null) d = newer - older;
        }
        return <Trend series={rides.map(r => ({ date: r.date, v: r.v }))}
          label={"Avg speed " + speedUnit() + " \u00b7 " + range.phrase}
          note={rides.length + " rides of " + distText("2km") + "+" + (d == null ? "" : " \u00b7 newer half vs older")}
          col={ACT.cycle.col} decimals={1}
          value={spOf(rides)} deltaValue={d == null ? 0 : d} fmt={fmtSpeed}
          onWhy={() => { haptic(8); setWhy("speed"); }} />;
      })()}

      <SecHead icon="cycle" label="Activity" />
      <MonthCompare title="Cycling" kind="cycle"
        thisM={agg(isCycle, monthISO)} lastM={agg(isCycle, lastMonthISO)}
        thisLabel={thisMonthShort} lastLabel={lastMonthName}
        fmtDur={fmtDur} />
      </>)}

      </>)}

      {statTab === "overview" && reviewYears.length > 0 && (
        /* Year in Review moved into a sheet (#v4.8.1). It is the longest thing
           on the screen and it is a once-a-year read, so it was pushing the
           figures people check weekly below the fold. */
        <button onClick={() => { haptic(8); setShowYear(true); }}
          style={{width:"100%",background:"linear-gradient(135deg," + C.sageFog + "," + C.surface + ")",
            border:"1px solid " + C.sagePale,borderRadius:13,padding:"14px 16px",
            cursor:"pointer",fontFamily:FONT.ui,display:"flex",alignItems:"center",
            gap:12,textAlign:"left",marginTop:20}}>
          <div style={{width:34,height:34,borderRadius:10,background:C.surface,flexShrink:0,
            display:"flex",alignItems:"center",justifyContent:"center"}}>
            <Ic n="trophy" sz={15} col={C.sageDark} />
          </div>
          <div style={{flex:1}}>
            <div style={{fontSize:13,fontWeight:600,color:C.ink}}>{curYear} in review</div>
            <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>
              Your year so far, and how it compares
            </div>
          </div>
          <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
        </button>
      )}

      {sessions.length === 0 && (
        <div style={{textAlign:"center",paddingTop:48}}>
          <div style={{fontSize:40,marginBottom:10}}>{"\ud83c\udf31"}</div>
          <div style={{fontFamily:FONT.display,fontSize:20,color:C.ink,marginBottom:6}}>
            Nothing yet
          </div>
          <div style={{fontSize:13,color:C.inkMuted}}>
            Complete your first session to see stats.
          </div>
        </div>
      )}
    </div>
  );
}
/* ============================================================
   HEALTH FILE IMPORT — parse Apple Health export.xml or CSV
============================================================ */
// Map Apple Health workout type strings to our activity kinds
function healthTypeToKind(t) {
  const l = (t || "").toLowerCase();
  if (/running/.test(l))                           return "run";
  if (/walking|hiking/.test(l))                    return "walk";
  if (/cycling/.test(l))                           return "cycle";
  if (/swimming/.test(l))                          return "swim";
  if (/yoga|pilates|flexibility|mindandbody|cooldown/.test(l)) return "core";
  if (/strength|functional|traditional|crosstraining|hiit|coretraining|highintensity|interval/.test(l)) return "strength";
  return "workout";
}
/* The two Health importers stamp ids in different shapes — the history file
   uses an ISO instant ("hs:2026-06-11T06:14:03.000Z|run") and an export.xml
   uses Apple's local-with-offset form ("hx:2026-06-11 07:14:03 +0100|run").
   They describe the same workout, so dedupe has to compare the INSTANT, not
   the string. Without this, importing both sources doubles every session. */
function healthInstant(raw) {
  if (!raw) return null;
  const str = String(raw).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?\s*([+-])(\d{2}):?(\d{2})$/.exec(str);
  if (m) {
    const off = (+m[8]) * 3600000 + (+m[9]) * 60000;
    const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    return m[7] === "-" ? utc + off : utc - off;
  }
  const t = Date.parse(str);
  return isNaN(t) ? null : t;
}
// A stable identity for any session, so the same workout never lands twice.
function sessionKey(s) {
  if (!s) return "?";
  const id = typeof s.id === "string" ? s.id : "";
  if (/^h[xs]:/.test(id)) {
    const kind = id.slice(id.lastIndexOf("|") + 1);
    const t = healthInstant(s.startTime) || healthInstant(id.slice(3, id.lastIndexOf("|")));
    if (t != null) return "h:" + Math.round(t / 60000) + "|" + kind;
    return "h:" + s.date + "|" + kind + "|" + (s.distance || 0) + "|" + (s.duration || "");
  }
  return s.date + "|" + s.type + "|" + (s.label || "");
}
/* A second, timestamp-free identity for imported sessions.
   The history importer runs new Date(w.start): with no UTC offset in the
   string that resolves against whatever timezone the phone is in, while an
   export.xml carries an explicit offset. The same workout therefore lands on
   two different instants and matching on time alone misses it. What cannot
   drift is the workout itself — same day, same kind, same distance, same
   duration is the same session. */
function sessionContentKey(s) {
  if (!s || s.source !== "health" || !s.date) return null;
  const id = typeof s.id === "string" ? s.id : "";
  const kind = /^h[xs]:/.test(id) ? id.slice(id.lastIndexOf("|") + 1) : (s.type || "");
  const dist = s.distance != null ? (+s.distance).toFixed(2) : "";
  return "c:" + s.date + "|" + kind + "|" + dist + "|" + (s.duration || "");
}
/* Everything the app does to keep one activity counted once: collapse exact
   copies, then drop a hand-logged or older-imported session that Apple Health
   already holds. Used by the schema migration and after every import, so the
   totals stay right without anyone having to tidy up. */
function cleanSessions(list) {
  const base = dedupeSessions(list);
  const drop = crossSourceDuplicates(base);
  if (!drop.length) { base.removed = (list || []).length - base.length; return base; }
  const set = new Set(drop);
  const out = base.filter(s => !set.has(s));
  out.removed = (list || []).length - out.length;
  return out;
}

/* The same real activity can reach the app twice by different routes: logged by
   hand (or pulled in by an older import) and again from Apple Health. Those are
   not byte-identical — a hand-typed "10km run" against Health's 10.02km — so the
   keys above never match them, and the distance is counted twice.

   Health is the watch's own record and is complete for anything it tracked, so a
   non-Health session is treated as a re-recording when, on the same day and of
   the same kind, Health holds either a session close to it or a set of sessions
   summing to it (one hand-logged 8km against a 5.5km + 2.5km split).

   This removes entries the user may have typed, so it is never automatic: it
   runs only from Settings, behind a confirmation that says what will go. */
function isHealthImported(s) {
  return !!s && typeof s.id === "string" && /^h[xs]:/.test(s.id);
}
function sessionKindOf(s) {
  if (!s) return "";
  if (s.type === "other") return "workout";      // hand-logged sport ~ Health's "Skiing workout" (#v4.21.0)
  if (s.type !== "run") return s.type || "";
  const l = (s.label || "").toLowerCase();
  if (/walk/.test(l)) return "walk";
  if (/cycle|cycling|bike|ride/.test(l)) return "cycle";
  return "run";
}
function sessionMins(s) {
  const secs = durToSeconds(s && s.duration);
  return secs ? secs / 60 : null;
}
function crossSourceDuplicates(list) {
  const health = [], others = [];
  (list || []).forEach(s => {
    if (!s || s.type === "stats") return;
    (isHealthImported(s) ? health : others).push(s);
  });
  const idx = {};
  health.forEach(h => {
    const k = (h.date || "") + "|" + sessionKindOf(h);
    (idx[k] = idx[k] || []).push(h);
  });
  const dupes = [];
  others.forEach(o => {
    const peers = idx[(o.date || "") + "|" + sessionKindOf(o)];
    if (!peers || !peers.length) return;
    const od = o.distance, om = sessionMins(o);
    // (a) one Health session close to this one
    const one = peers.some(h => {
      if (od != null && h.distance != null
          && Math.abs(h.distance - od) <= Math.max(0.05, od * 0.015)) return true;
      const hm = sessionMins(h);
      if (om != null && hm != null && om > 0
          && Math.abs(hm - om) <= Math.max(1, om * 0.02)) return true;
      return false;
    });
    // (b) the day's Health sessions sum to this one
    let sum = false;
    if (!one && od != null && peers.length) {
      const tot = peers.reduce((a, h) => a + (h.distance || 0), 0);
      if (tot > 0 && Math.abs(tot - od) <= Math.max(0.3, tot * 0.04)) sum = true;
    }
    if (one || sum) dupes.push(o);
  });
  return dupes;
}

/* Collapse duplicates, keeping the earliest copy (which carries any edits).
   Returns the kept list; read .removed for how many went. */
function dedupeSessions(list) {
  const seen = new Set(), out = [];
  (list || []).forEach(s => {
    const k = sessionKey(s), c = sessionContentKey(s);
    if (seen.has(k) || (c && seen.has(c))) return;
    seen.add(k); if (c) seen.add(c);
    out.push(s);
  });
  out.removed = (list || []).length - out.length;
  return out;
}

// Merge two [{date,v}] series, one entry per day, newest import winning.
function mergeSeries(a, b) {
  const by = {};
  (a || []).forEach(x => { if (x && x.date) by[x.date] = x.v; });
  (b || []).forEach(x => { if (x && x.date) by[x.date] = x.v; });
  return Object.keys(by).sort().map(d => ({ date: d, v: by[d] }));
}

/* ── HEALTH ARCHIVE (#v4.7.0) ──────────────────────────────────────────────
   Every measured reading an import reads is kept here, and re-applied on
   each launch. One import is still needed to seed it — iOS gives a web app
   no way to read Health itself, or to re-open a file it has already seen —
   but after that the readings are the app's own, and nothing short of a
   restore from an older backup can lose them.

   The archive also records WHICH record types the importer understood when
   it ran. That is how the app knows a later version could read more from an
   export than the last import did, instead of the extra data going missing
   without a word, which is exactly what happened between v4.4.0 and v4.5.0.

   Stored as [date, value] pairs rather than {date, v} objects: same data,
   roughly half the characters, and localStorage is a few MB in Safari. */
const HEALTH_ARCHIVE_KEY = "logit_v1_health_archive";
const packSeries   = list => (list || []).map(x => [x.date, x.v]);
const unpackSeries = list => (list || [])
  .filter(p => Array.isArray(p) && p.length === 2 && p[0])
  .map(p => ({ date: p[0], v: p[1] }));
// What this build's importer can read. Compared against the archive's own
// list, so adding a record type is enough — there is no version to bump.
const healthRecordKeys = () => [...HEALTH_RECORDS, ...HEALTH_ENERGY].map(r => r.key).sort();
// Record types this build understands that the last import did not.
function archiveGaps(archive) {
  const had = new Set((archive && archive.keys) || []);
  return healthRecordKeys().filter(k => !had.has(k));
}
function kindToSession(kind, { date, distance, durationMin, calories, avgHR }, idx) {
  const isRunLike = kind === "run" || kind === "walk";
  const isCycle   = kind === "cycle";
  const isSwim    = kind === "swim";                      // #v4.8.0
  // Cycles must carry type:"run" with "cycle" in the label — that's how actCfg
  // (and the calendar) tell a ride from a gym session. Without it they'd all
  // land as Strength.
  const distanced = isRunLike || isCycle || isSwim;
  const nice = kind.charAt(0).toUpperCase() + kind.slice(1);
  const label = distanced && distance
    ? (+distance).toFixed(2) + "km " + (kind === "walk" ? "walk" : kind === "cycle" ? "cycle"
                                        : kind === "swim" ? "swim" : "run")
    : nice + " workout";
  // duration: store mm:ss-ish string when we have minutes
  let duration = null;
  if (durationMin != null && !isNaN(durationMin)) {
    const m = Math.floor(durationMin), s = Math.round((durationMin - m) * 60);
    duration = m + ":" + pad2(s);
  }
  return {
    id: Date.now() + idx,
    type: distanced ? "run" : (kind === "core" ? "strength" : kind === "strength" ? "strength" : "workout"),
    label, date,
    distance: distance ? +(+distance).toFixed(2) : null,
    duration,
    calories: calories ? Math.round(calories) : 0,
    avgHR: avgHR ? Math.round(avgHR) : null,
    note: "Imported",
  };
}

/* ============================================================
   APPLE HEALTH HISTORY FILE  (#11)
   Shortcuts automations on iPhone can't read Health data, so the old
   live-sync route was dropped in v4.4.0. What remains is the file
   importer: a Cadence health-history JSON, which carries daily figures
   as well as workouts. Payload:
     { source:"health", date:"YYYY-MM-DD", steps, activeKcal, restingKcal,
       vo2max, hrr1min,
       workouts:[{type:"Running", dur:"34 min", kcal:"388 kcal", dist:"6.1 km", start:"ISO"}],
       sleep:[{v:"Asleep Core", dur:"3 hr 12 min"}, ...] }
   Workout/sleep fields arrive as Shortcuts' locale-formatted strings, so
   everything is parsed leniently. Imported sessions carry source:"health"
   and a stable id (start time + type), so re-running the shortcut updates
   rather than duplicates, and a deleted import stays deleted.
============================================================ */
const HEALTH_SYNC_KEY = "logit_v1_health_sync";
function hsNum(v) {
  if (typeof v === "number" && isFinite(v)) return v;
  if (typeof v === "string" && v.trim() && !isNaN(+v.replace(/,/g, ""))) return +v.replace(/,/g, "");
  return null;
}
// "34 min" | "1 hr 12 min" | "0:34:12" | "34:12" | "2052 s" | 34.5  -> minutes
function hsDurationMin(raw) {
  if (typeof raw === "number") return raw > 1000 ? raw / 60 : raw;
  if (typeof raw !== "string" || !raw.trim()) return null;
  const s = raw.replace(/,/g, "").trim().toLowerCase();
  const hms = s.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (hms) return hms[3] ? +hms[1] * 60 + +hms[2] + +hms[3] / 60 : +hms[1] + +hms[2] / 60;
  let min = 0, hit = false, m;
  if ((m = s.match(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours)\b/)))          { min += +m[1] * 60; hit = true; }
  if ((m = s.match(/(\d+(?:\.\d+)?)\s*(m|min|mins|minute|minutes)\b/)))    { min += +m[1];      hit = true; }
  if ((m = s.match(/(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds)\b/)))    { min += +m[1] / 60; hit = true; }
  if (hit) return min;
  const n = parseFloat(s); return isNaN(n) ? null : (n > 1000 ? n / 60 : n);
}
// "388 kcal" | "1,604 kJ" -> kcal
function hsKcal(raw) {
  if (typeof raw === "number") return raw;
  if (typeof raw !== "string") return null;
  const n = parseFloat(raw.replace(/,/g, "")); if (isNaN(n)) return null;
  return /kj/i.test(raw) ? n / 4.184 : n;
}
// "6.1 km" | "3.8 mi" | "6100 m" -> km
function hsKm(raw) {
  if (typeof raw === "number") return raw || null;
  if (typeof raw !== "string") return null;
  const n = parseFloat(raw.replace(/,/g, "")); if (isNaN(n) || n === 0) return null;
  if (/\bmi\b|mile/i.test(raw)) return n * 1.609344;
  if (/\bm\b/i.test(raw) && !/km/i.test(raw)) return n / 1000;
  return n;
}
// Accepts base64, percent-encoded or raw JSON. Returns a normalised payload or null.
function parseHealthSyncPayload(raw) {
  try {
    let text = String(raw || "").trim();
    if (!text) return null;
    try { text = decodeURIComponent(text); } catch (e) {}
    const json = /^[A-Za-z0-9+/=]+$/.test(text) ? atob(text) : text;
    const o = JSON.parse(json);
    if (!o || o.source !== "health") return null;
    const isDay = d => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date || "");
    // Single-day payload (the nightly shortcut) or a multi-day backfill ({ days:[...] })
    const dayObjs = Array.isArray(o.days) ? o.days.filter(isDay) : (isDay(o) ? [o] : []);
    if (!dayObjs.length && !(Array.isArray(o.workouts) && o.workouts.length)) return null;
    const workouts = (Array.isArray(o.workouts) ? o.workouts : []).map(w => {
      const type = String((w && w.type) || "").trim();
      const durationMin = hsDurationMin(w && (w.dur != null ? w.dur : w.min));
      if (!type || durationMin == null || durationMin <= 0) return null;
      const startOk = w && typeof w.start === "string" && !isNaN(Date.parse(w.start));
      const fallbackDate = (dayObjs[0] && dayObjs[0].date) || todayISO();
      const start = startOk ? new Date(w.start) : new Date(fallbackDate + "T12:00:00");
      return { type, start: start.toISOString(), date: localISO(start), durationMin,
               kcal: hsKcal(w.kcal), km: hsKm(w.dist != null ? w.dist : w.km),
               avgHR: hsNum(w.avgHR) };
    }).filter(Boolean);
    const days = dayObjs.map(d => {
      let sleepMin = hsNum(d.sleepMin), inBedMin = hsNum(d.inBedMin);
      (Array.isArray(d.sleep) ? d.sleep : []).forEach(seg => {
        const m = hsDurationMin(seg && seg.dur); if (m == null) return;
        const v = String((seg && seg.v) || "").toLowerCase();
        if (v.indexOf("in bed") >= 0)      inBedMin = (inBedMin || 0) + m;
        else if (v.indexOf("asleep") >= 0) sleepMin = (sleepMin || 0) + m;   // Core / Deep / REM / unspecified
      });
      return {
        date: d.date,
        steps: hsNum(d.steps) != null ? Math.round(hsNum(d.steps)) : null,
        activeKcal: hsNum(d.activeKcal), restingKcal: hsNum(d.restingKcal),
        vo2max: hsNum(d.vo2max), hrr1min: hsNum(d.hrr1min),
        sleepMin: sleepMin != null ? Math.round(sleepMin) : null,
        inBedMin: inBedMin != null ? Math.round(inBedMin) : null,
      };
    });
    const first = days[0] || null;
    return {
      // single-day fields kept for the banner/last-sync display
      date: first ? first.date : (workouts.length ? workouts[workouts.length - 1].date : todayISO()),
      steps: first ? first.steps : null, sleepMin: first ? first.sleepMin : null,
      days, workouts, multi: Array.isArray(o.days),
    };
  } catch (e) { return null; }
}
// "TraditionalStrengthTraining" -> "Traditional Strength Training"
function hsPrettyType(t) {
  return String(t || "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\s+/g, " ").trim();
}
// Payload -> Cadence sessions (one per workout, plus one "stats" session for the day).
function healthSyncToSessions(p) {
  const out = [];
  p.workouts.forEach((w, i) => {
    const kind = healthTypeToKind(w.type.replace(/\s+/g, ""));
    const s = kindToSession(kind, { date: w.date, distance: w.km, durationMin: w.durationMin,
                                    calories: w.kcal, avgHR: w.avgHR }, i);
    const pretty = hsPrettyType(w.type);
    s.id = "hs:" + w.start + "|" + kind;
    s.note = "Via Apple Health";
    s.source = "health";
    s.healthType = pretty;
    s.startTime = w.start;
    if (kind === "cycle") s.label = (w.km ? (+w.km).toFixed(2) + "km " : "") + "cycle";
    if (kind === "swim")  s.label = (w.km ? (+w.km).toFixed(2) + "km " : "") + "swim";
    if (/interval|hiit/i.test(w.type)) s.hiit = true;
    if (kind === "core") s.label = pretty;           // "Yoga", "Pilates" — keeps the Mobility colour
    if (kind === "strength" && !s.hiit) s.label = pretty.replace(/\s*Training$/i, "") + " workout";
    if (s.hiit) s.label = "HIIT workout";
    out.push(s);
  });
  (p.days || []).forEach(d => {
    const hasStats = d.steps != null || d.activeKcal != null || d.restingKcal != null
      || d.vo2max != null || d.hrr1min != null || d.sleepMin != null;
    if (!hasStats) return;
    const total = (d.activeKcal || 0) + (d.restingKcal || 0);
    out.push({
      id: "hs:stats:" + d.date, type: "stats", label: "Daily stats", date: d.date,
      steps: d.steps || 0, calories: total ? Math.round(total) : 0,
      activeKcal: d.activeKcal != null ? Math.round(d.activeKcal) : null,
      restingKcal: d.restingKcal != null ? Math.round(d.restingKcal) : null,
      vo2max: d.vo2max != null ? Math.round(d.vo2max * 10) / 10 : null,
      hrr1min: d.hrr1min != null ? Math.round(d.hrr1min) : null,
      sleepMin: d.sleepMin, inBedMin: d.inBedMin,
      note: "Via Apple Health", source: "health",
    });
  });
  return out;
}
// Merge incoming Health sessions into the live list. Rules:
//  - same id already present and still Health-owned -> refresh it in place
//  - same id present but edited by hand (source cleared on edit) -> leave alone
//  - id in deletedIds -> stay deleted
//  - a hand-logged session that clearly matches (same day, same activity,
//    ~same distance) -> don't add a duplicate
//  - a hand-logged "stats" entry for that day -> Health doesn't override it
function mergeHealthSessions(prev, incoming, deletedIds) {
  const out = prev.slice();
  let added = 0, updated = 0, skipped = 0;
  const near = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 0.3);
  const deleted = new Set(deletedIds || []);
  const byId = new Map(); out.forEach((x, i) => byId.set(x.id, i));
  const manualByDate = new Map();   // date -> hand-logged sessions (dup check scales to big backfills)
  out.forEach(x => { if (x.source !== "health") {
    if (!manualByDate.has(x.date)) manualByDate.set(x.date, []);
    manualByDate.get(x.date).push(x);
  }});
  incoming.forEach(s => {
    if (deleted.has(s.id)) { skipped++; return; }
    const idx = byId.get(s.id);
    if (idx != null) {
      if (out[idx].source === "health") { out[idx] = { ...out[idx], ...s }; updated++; }
      else skipped++;
      return;
    }
    const manual = manualByDate.get(s.date) || [];
    if (s.type === "stats") {
      if (manual.some(x => x.type === "stats")) { skipped++; return; }
    } else {
      const dup = manual.some(x => x.type === s.type
        && actCfg(x).label === actCfg(s).label && (s.type !== "run" || near(x.distance, s.distance)));
      if (dup) { skipped++; return; }
    }
    byId.set(s.id, out.length); out.push(s); added++;
  });
  return { sessions: out, added, updated, skipped };
}

/* Apple Health changed the shape of <Workout> around iOS 16: the totals moved
   off the tag and into <WorkoutStatistics> children —
     <Workout duration="44.11" durationUnit="min" ...>
       <WorkoutStatistics type="...ActiveEnergyBurned"        sum="512"  unit="kcal"/>
       <WorkoutStatistics type="...DistanceWalkingRunning"    sum="8.21" unit="km"/>
       <WorkoutStatistics type="...HeartRate" average="152" unit="count/min"/>
     </Workout>
   Older exports still carry totalDistance / totalEnergyBurned as attributes, so
   we read both and let whichever is present win. */
function hkWorkoutStats(block) {
  const out = { distanceKm: null, kcal: null, avgHR: null };
  if (block.indexOf("<WorkoutStatistics") < 0) return out;
  const re = /<WorkoutStatistics\b([^>]*)>/g;
  let m;
  while ((m = re.exec(block)) !== null) {
    const a = m[1];
    const at = n => { const r = new RegExp(n + '="([^"]*)"').exec(a); return r ? r[1] : null; };
    const type = at("type") || "";
    const unit = (at("unit") || "").toLowerCase();
    const sum  = parseFloat(at("sum"));
    const avg  = parseFloat(at("average"));
    if (/Distance/i.test(type) && !isNaN(sum)) {
      let km = sum;
      if (unit === "mi" || unit.indexOf("mile") === 0) km = sum * 1.609344;
      else if (unit === "m")  km = sum / 1000;
      else if (unit === "yd") km = sum * 0.0009144;
      else if (unit === "ft") km = sum * 0.0003048;
      // several distance stats can appear (e.g. swim strokes + distance) — keep the largest
      if (out.distanceKm == null || km > out.distanceKm) out.distanceKm = km;
    } else if (/ActiveEnergyBurned/i.test(type) && !isNaN(sum)) {
      // A workout can carry per-segment energy stats plus one covering the whole
      // session. The whole-session figure is always the largest, so take the max —
      // adding them up would double-count. ("Cal" is HealthKit's large calorie = kcal.)
      const k = unit.indexOf("kj") === 0 ? sum / 4.184 : sum;
      if (out.kcal == null || k > out.kcal) out.kcal = k;
    } else if (/HeartRate/i.test(type) && !isNaN(avg)) {
      out.avgHR = avg;
    }
  }
  return out;
}

// One complete <Workout …>…</Workout> block (or self-closing tag) -> a session
function workoutBlockToSession(block, idx) {
  const gt  = block.indexOf(">");
  const tag = gt >= 0 ? block.slice(0, gt + 1) : block;
  const attr = name => {
    const r = new RegExp(name + '="([^"]*)"').exec(tag);
    return r ? r[1] : null;
  };
  const type = attr("workoutActivityType");
  const durRaw  = parseFloat(attr("duration"));
  const durUnit = (attr("durationUnit") || "min").toLowerCase();
  const durationMin = isNaN(durRaw) ? null
    : (durUnit.charAt(0) === "s" ? durRaw / 60 : durUnit.charAt(0) === "h" ? durRaw * 60 : durRaw);
  // Legacy attributes (pre-iOS 16 exports)
  let distance = null;
  const dist = parseFloat(attr("totalDistance"));
  if (!isNaN(dist)) {
    const u = (attr("totalDistanceUnit") || "km").toLowerCase();
    distance = (u === "mi" || u.indexOf("mile") === 0) ? dist * 1.609344 : (u === "m" ? dist / 1000 : dist);
  }
  let calories = null;
  const cal = parseFloat(attr("totalEnergyBurned"));
  if (!isNaN(cal)) {
    const u = (attr("totalEnergyBurnedUnit") || "kcal").toLowerCase();
    calories = u.indexOf("kj") === 0 ? cal / 4.184 : cal;
  }
  // Modern <WorkoutStatistics> children fill in whatever the attributes didn't
  let avgHR = null;
  const st = hkWorkoutStats(block);
  if (distance == null && st.distanceKm != null) distance = st.distanceKm;
  if (calories == null && st.kcal != null)       calories = st.kcal;
  if (st.avgHR != null)                          avgHR = st.avgHR;

  const startDate = attr("startDate");            // "2026-06-11 07:14:03 +0100"
  const date = startDate ? startDate.slice(0, 10) : todayISO();
  const kind = healthTypeToKind(type);
  const s = kindToSession(kind, { date, distance, durationMin, calories, avgHR }, idx);
  // A stable id from the workout's own start time. Without it, two sessions of
  // the same kind on one day collapse into one on import (6% of a real export),
  // and re-importing the same file duplicates everything.
  if (startDate) {
    s.id = "hx:" + startDate + "|" + kind;
    s.startTime = startDate;
  }
  s.note = "Via Apple Health";
  s.source = "health";
  // The GPS track's file name inside export.zip — used during import only (#v4.10.11)
  const fr = /<FileReference\s+path="([^"]+)"/.exec(block);
  if (fr) s.routeFile = fr[1];
  // Give it the same polish the health-history importer applies, so an export
  // lands with real names instead of "Workout workout" — and so interval
  // sessions keep their HIIT identity rather than reading as plain strength.
  const pretty = hsPrettyType(String(type || "").replace(/^HKWorkoutActivityType/, ""));
  if (/HighIntensityInterval|Interval/i.test(type || "")) {
    s.hiit = true; s.label = "HIIT workout";
  } else if (kind === "cycle") {
    s.label = (distance ? (+distance).toFixed(2) + "km " : "") + "cycle";
  } else if (kind === "swim") {
    s.label = (distance ? (+distance).toFixed(2) + "km " : "") + "swim";
  } else if (kind === "core") {
    s.label = pretty || "Mobility";                       // "Yoga", "Pilates"…
  } else if (kind === "strength") {
    // "Traditional Strength Training" -> "Traditional Strength workout", but
    // leave "Cross Training" alone so it doesn't become "Cross workout"
    const base = /Strength\s+Training$/i.test(pretty) ? pretty.replace(/\s+Training$/i, "") : pretty;
    s.label = (base || "Strength") + " workout";
  } else if (kind === "workout" && pretty) {
    s.label = pretty + " workout";                        // Rowing, Elliptical…
  }
  s.healthType = pretty;
  return s;
}

/* Pull every complete <Workout> block out of `buf`, parse each one straight
   into a session (so the XML string is never retained), and return whatever
   tail couldn't be completed yet so the next chunk can finish it. */
function harvestWorkouts(buf, sessions) {
  let i = 0;
  for (;;) {
    const start = buf.indexOf("<Workout", i);
    if (start < 0) {
      // nothing left worth keeping — hold a short tail in case "<Workou" was split
      return buf.slice(Math.max(i, buf.length - 16));
    }
    // skip <WorkoutStatistics/<WorkoutEvent/<WorkoutRoute appearing at top level
    const after = buf.charAt(start + 8);
    if (after && /[A-Za-z]/.test(after)) { i = start + 8; continue; }
    const gt = buf.indexOf(">", start);
    if (gt < 0) return buf.slice(start);                 // open tag spans the chunk
    const openTag = buf.slice(start, gt + 1);
    if (openTag.charAt(openTag.length - 2) === "/") {    // self-closing
      sessions.push(workoutBlockToSession(openTag, sessions.length));
      i = gt + 1; continue;
    }
    const close = buf.indexOf("</Workout>", gt + 1);
    if (close < 0) return buf.slice(start);              // block spans the chunk
    sessions.push(workoutBlockToSession(buf.slice(start, close + 10), sessions.length));
    i = close + 10;
  }
}

// The Health export's other XML file is HL7 clinical records — never workouts.
function looksLikeCDA(text) {
  return /<\s*ClinicalDocument\b/i.test(text) || /urn:hl7-org:v3/i.test(text);
}
const CDA_MESSAGE = "That's export_cda.xml — your clinical records (GP visits, lab results), "
  + "which contains no workouts. Pick export.xml from the same folder instead.";

/* Measured health records worth lifting out of an export. Apple groups <Record>
   elements by type, so each of these sits in a contiguous run of the file —
   finding one chunk that mentions the type is enough to collect the lot.
   These are MEASURED values: a real VO2 max from the Watch beats anything we
   could estimate from run times. */
const HEALTH_RECORDS = [
  { key: "vo2",       id: "HKQuantityTypeIdentifierVO2Max",           tag: "VO2Max",           min: 15, max: 90  },
  { key: "restingHR", id: "HKQuantityTypeIdentifierRestingHeartRate", tag: "RestingHeartRate", min: 25, max: 120 },
  { key: "weight",    id: "HKQuantityTypeIdentifierBodyMass",         tag: "BodyMass",         min: 25, max: 300 },
];
/* Daily energy (#v4.19.1): resting (basal) and active calories, which arrive as
   thousands of short readings a day. They are SUMMED per day, so two rules
   matter that don't for VO2 max:
   - a reading must be counted once, even where the stream window overlaps;
   - the Watch and the iPhone (and apps like Strava) can all cover the same
     minutes. The Health app shows one source per moment; the raw export holds
     them all. So Watch readings count in full, and any other source counts only
     for the share of its minutes the Watch didn't cover that day. */
const HEALTH_ENERGY = [
  { key: "basal",  id: "HKQuantityTypeIdentifierBasalEnergyBurned",  tag: "BasalEnergyBurned"  },
  { key: "active", id: "HKQuantityTypeIdentifierActiveEnergyBurned", tag: "ActiveEnergyBurned" },
];
const newEnergyAcc = () => ({ watch: {}, cover: {}, other: {} });
const ENERGY_TIME = /(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})/;
function addEnergyRecord(a, acc) {
  const v = /\bvalue="([0-9.]+)"/.exec(a), sd = /startDate="([^"]+)"/.exec(a), ed = /endDate="([^"]+)"/.exec(a);
  if (!v || !sd) return;
  const st = ENERGY_TIME.exec(sd[1]); if (!st) return;
  let kcal = parseFloat(v[1]);
  if (!(kcal >= 0) || kcal > 5000) return;
  const u = /\bunit="([^"]+)"/.exec(a);
  if (u && /kJ/i.test(u[1])) kcal /= 4.184;
  const day = st[1], s0 = +st[2] * 60 + +st[3];
  const en = ed ? ENERGY_TIME.exec(ed[1]) : null;
  let e0 = en ? (en[1] === day ? +en[2] * 60 + +en[3] : 1440) : s0 + 1;
  if (e0 <= s0) e0 = s0 + 1;
  if (e0 > 1440) e0 = 1440;
  if (/sourceName="[^"]*Watch/.test(a)) {
    acc.watch[day] = (acc.watch[day] || 0) + kcal;
    const c = acc.cover[day] || (acc.cover[day] = new Uint8Array(1440));
    for (let i = s0; i < e0; i++) c[i] = 1;
  } else {
    (acc.other[day] || (acc.other[day] = [])).push([s0, e0, kcal]);
  }
}
function energySeries(acc) {
  const days = new Set([...Object.keys(acc.watch), ...Object.keys(acc.other)]);
  return [...days].sort().map(d => {
    let t = acc.watch[d] || 0;
    const c = acc.cover[d];
    (acc.other[d] || []).forEach(([s0, e0, k]) => {
      let free = e0 - s0;
      if (c) { free = 0; for (let i = s0; i < e0; i++) if (!c[i]) free++; }
      t += k * free / (e0 - s0);
    });
    return { date: d, v: Math.round(t) };
  }).filter(x => x.v > 0);
}

/* Pull <Record> values of one type out of a decoded chunk, keeping the latest
   reading per day (a Watch writes VO2 max several times a day). Records ending
   at or before `from` were already read with the previous window. */
function collectRecords(text, spec, into, from) {
  const re = /<Record\b([^>]*)\/?>/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (from && re.lastIndex <= from) continue;
    const a = m[1];
    if (spec.energy) { if (a.indexOf(spec.id) >= 0) addEnergyRecord(a, into); continue; }
    if (a.indexOf(spec.id) < 0) continue;
    const d = /startDate="(\d{4}-\d{2}-\d{2})/.exec(a);
    const v = /value="([0-9.]+)"/.exec(a);
    if (!d || !v) continue;
    const num = parseFloat(v[1]);
    if (isNaN(num) || num < spec.min || num > spec.max) continue;
    into[d[1]] = num;                     // later record on the same day wins
  }
}

/* Read a Health export without ever holding it as one JavaScript string — that
   is what kills the tab on an iPhone, where a real export.xml runs to several GB.

   One streaming pass: each slice is decoded (TextDecoder stitches characters
   split across slice boundaries), measured records are picked up with native
   String.indexOf, and complete <Workout> blocks are parsed straight into
   sessions. Only the unfinished tail is kept, so peak memory stays flat no
   matter how large the export is.

   Scanning raw bytes in a JS loop was measured 3x slower over a 3GB file than
   decoding and letting the engine's native indexOf do the searching. */
function parseHealthXMLStreamed(file, onProgress, chunkSource) {
  return (async () => {
    const CHUNK = 4 * 1024 * 1024;   // smaller slices keep transient strings small on a phone
    let dec;
    try { dec = new TextDecoder("utf-8"); }
    catch (e) { return { error: "This browser is too old to read a file this large." }; }

    // Where the bytes come from: the picked file itself, or (#v4.10.11) one
    // entry inside export.zip, inflated as it streams.
    const src = chunkSource || (() => {
      let at = 0; const size = file.size;
      return {
        next: async () => {
          if (at >= size) return null;
          const b = file.slice(at, Math.min(at + CHUNK, size));
          at += CHUNK;
          return new Uint8Array(await readBlobBuffer(b));
        },
        progress: () => Math.min(1, at / size),
      };
    })();

    const sessions = [];
    const series = {};
    HEALTH_RECORDS.forEach(r => { series[r.key] = {}; });
    HEALTH_ENERGY.forEach(r => { series[r.key] = newEnergyAcc(); });
    const seriesOut = () => {
      const out = {};
      HEALTH_RECORDS.forEach(r => {
        out[r.key] = Object.keys(series[r.key]).sort()
          .map(d => ({ date: d, v: Math.round(series[r.key][d] * 10) / 10 }));
      });
      HEALTH_ENERGY.forEach(r => { out[r.key] = energySeries(series[r.key]); });
      return out;
    };

    let carry = "", recTail = "", checkedHead = false, sawHealthData = false;
    for (;;) {
      let bytes;
      try { bytes = await src.next(); }
      catch (e) {
        return { error: chunkSource
          ? "Couldn't unpack that zip. Try exporting from Health again, or pick export.xml instead."
          : "Couldn't read that file. If it's in iCloud Drive, "
            + "open it in the Files app first so it downloads to the phone, then try again." };
      }
      if (!bytes) break;
      let text = "";
      try { text = dec.decode(bytes, { stream: true }); }
      catch (e) { return { error: "Couldn't decode that file as text." }; }
      if (!checkedHead) {
        checkedHead = true;
        const head = text.slice(0, 4096);
        if (looksLikeCDA(head)) return { error: CDA_MESSAGE };
        sawHealthData = /<\s*HealthData/i.test(head);
      }
      // Measured records: the indexOf guard keeps the regex off the ~99% of
      // chunks that hold none. recTail carries a record across the boundary.
      const win = recTail + text, from = recTail.length;
      for (let i = 0; i < HEALTH_RECORDS.length; i++) {
        const r = HEALTH_RECORDS[i];
        if (win.indexOf(r.tag) >= 0) collectRecords(win, r, series[r.key], from);
      }
      for (let i = 0; i < HEALTH_ENERGY.length; i++) {
        const r = HEALTH_ENERGY[i];
        if (win.indexOf(r.tag) >= 0) collectRecords(win, { ...r, energy: true }, series[r.key], from);
      }
      // Longer than any one <Record> (a full one runs ~450 characters), so a
      // record cut by the slice boundary is whole in the next window.
      recTail = win.length > 2000 ? win.slice(win.length - 2000) : win;

      carry = harvestWorkouts(carry + text, sessions);
      if (onProgress) onProgress(src.progress());
      await new Promise(r => setTimeout(r, 0));   // yield so the UI can paint
    }
    try { carry += dec.decode(); } catch (e) {}
    harvestWorkouts(carry, sessions);
    // Route files ride along only as far as here: kept for the zip pass, never stored.
    const routes = {};
    sessions.forEach(s => {
      if (s.routeFile) { const k = startKey(s.startTime); if (k && IS_RUN(s)) routes[k] = { p: s.routeFile, km: +s.distance || 0 }; delete s.routeFile; }
    });
    return { sessions, series: seriesOut(), sawHealthData, routes };
  })();
}
function readBlobBuffer(b) {
  if (b.arrayBuffer) return b.arrayBuffer();
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error);
    fr.readAsArrayBuffer(b);
  });
}

/* ============================================================
   EXPORT.ZIP (#v4.10.11) — the whole Health export, untouched.
   export.xml only has each workout's totals. The GPS track of every outdoor
   run sits beside it in workout-routes/*.gpx, one point a second with time
   and height — and that is where a fastest kilometre lives. The zip is read
   from its central directory with File.slice, so only the parts needed are
   ever touched, and each entry is inflated as a stream.
============================================================ */
function zipSupported() { return typeof DecompressionStream === "function"; }
async function readZipIndex(file) {
  const u32 = (dv, o) => dv.getUint32(o, true), u16 = (dv, o) => dv.getUint16(o, true);
  const u64 = (dv, o) => dv.getUint32(o, true) + dv.getUint32(o + 4, true) * 4294967296;
  const tailLen = Math.min(file.size, 65557 + 20);
  const tail = new DataView(await readBlobBuffer(file.slice(file.size - tailLen)));
  let e = -1;
  for (let o = tail.byteLength - 22; o >= 0; o--) if (u32(tail, o) === 0x06054b50) { e = o; break; }
  if (e < 0) throw new Error("not a zip");
  let count = u16(tail, e + 10), cdSize = u32(tail, e + 12), cdOff = u32(tail, e + 16);
  if (count === 0xFFFF || cdSize === 0xFFFFFFFF || cdOff === 0xFFFFFFFF) {
    if (e < 20 || u32(tail, e - 20) !== 0x07064b50) throw new Error("zip64 locator missing");
    const z64 = u64(tail, e - 12);
    const z = new DataView(await readBlobBuffer(file.slice(z64, z64 + 56)));
    if (u32(z, 0) !== 0x06064b50) throw new Error("zip64 record missing");
    count = u64(z, 32); cdSize = u64(z, 40); cdOff = u64(z, 48);
  }
  const cd = new DataView(await readBlobBuffer(file.slice(cdOff, cdOff + cdSize)));
  const dec = new TextDecoder("utf-8");
  const entries = {};
  let o = 0;
  for (let n = 0; n < count && o + 46 <= cd.byteLength; n++) {
    if (u32(cd, o) !== 0x02014b50) break;
    const method = u16(cd, o + 10);
    let csize = u32(cd, o + 20), usize = u32(cd, o + 24), off = u32(cd, o + 42);
    const nl = u16(cd, o + 28), xl = u16(cd, o + 30), cl = u16(cd, o + 32);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + o + 46, nl));
    // Zip64 extra field: only the values that overflowed are present, in order
    let x = o + 46 + nl;
    const xEnd = x + xl;
    while (x + 4 <= xEnd) {
      const id = u16(cd, x), len = u16(cd, x + 2);
      if (id === 0x0001) {
        let p = x + 4;
        if (usize === 0xFFFFFFFF) { usize = u64(cd, p); p += 8; }
        if (csize === 0xFFFFFFFF) { csize = u64(cd, p); p += 8; }
        if (off === 0xFFFFFFFF)   { off = u64(cd, p); p += 8; }
      }
      x += 4 + len;
    }
    entries[name] = { name, method, csize, usize, off };
    o += 46 + nl + xl + cl;
  }
  return entries;
}
async function zipEntryStream(file, ent) {
  const h = new DataView(await readBlobBuffer(file.slice(ent.off, ent.off + 30)));
  if (h.getUint32(0, true) !== 0x04034b50) throw new Error("bad local header");
  const start = ent.off + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  const raw = file.slice(start, start + ent.csize).stream();
  if (ent.method === 0) return raw;
  if (ent.method !== 8) throw new Error("unsupported compression");
  return raw.pipeThrough(new DecompressionStream("deflate-raw"));
}
// Inflated bytes, gathered into ~4MB batches so a 3GB export isn't handled
// in tens of thousands of tiny pieces.
async function zipEntryChunks(file, ent) {
  const reader = (await zipEntryStream(file, ent)).getReader();
  const BATCH = 4 * 1024 * 1024;
  let got = 0, finished = false;
  return {
    next: async () => {
      if (finished) return null;
      const parts = []; let n = 0;
      while (n < BATCH) {
        const r = await reader.read();
        if (r.done) { finished = true; break; }
        parts.push(r.value); n += r.value.byteLength;
      }
      if (!n) return null;
      got += n;
      if (parts.length === 1) return parts[0];
      const out = new Uint8Array(n); let p = 0;
      parts.forEach(a => { out.set(a, p); p += a.byteLength; });
      return out;
    },
    progress: () => ent.usize ? Math.min(1, got / ent.usize) : 0,
  };
}
async function zipEntryText(file, ent) {
  return await new Response(await zipEntryStream(file, ent)).text();
}

/* Fastest kilometre inside a run, from its GPS track (#v4.10.11).
   Every window of exactly 1000m is timed (the end is interpolated between
   points), and the quickest wins — but only among kilometres that lose 5m of
   height or less from start to end, so a downhill can't set the record.
   Cleaning, all checked against a real export and Strava's own 1K bests:
     • points with horizontal accuracy worse than 15m are dropped
     • a jump faster than 7.5 m/s (2:13/km) is GPS noise, not running
     • a gap of over 10s is the Watch paused: it adds no distance and no time
     • the track is scaled to the Watch's distance for the run (within 5%)   */
const SPLIT_MAX_DROP_M = 5;   // per kilometre: 5m over 1K, 25m over 5K, 50m over 10K (0.5% average)
// Distances timed inside each run (#v4.10.12 added 5K and 10K). Keys match PB_BUCKETS ids.
const SPLIT_DISTS = [ { id:"1k", m:1000 }, { id:"5k", m:5000 }, { id:"10k", m:10000 } ];
// Older imports stored only the 1K as {t,d,at}; newer ones store {"1k":{…},"5k":{…},…}.
function splitEfforts(v) { return !v ? null : (v.t != null ? { "1k": v } : v); }
/* One key for a run's start, whichever importer wrote it: export.xml gives
   "2024-01-04 10:05:59 +0100", the health-history file "2024-01-04T09:05:59.000Z".
   Both become epoch seconds, so a split finds its run either way. */
function startKey(st) {
  if (!st) return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(String(st).trim());
  if (!m) return null;
  let tz = m[3] || "Z";
  if (/^[+-]\d{4}$/.test(tz)) tz = tz.slice(0, 3) + ":" + tz.slice(3);
  const t = Date.parse(m[1] + "T" + m[2] + tz);
  return isNaN(t) ? null : String(Math.round(t / 1000));
}
function bestKmFromGpx(text, watchKm) {
  const re = /<trkpt lon="([-\d.]+)" lat="([-\d.]+)">\s*<ele>([-\d.]+)<\/ele>\s*<time>([^<]+)<\/time>(?:\s*<extensions>[\s\S]*?<hAcc>([\d.]+)<\/hAcc>)?/g;
  const lon = [], lat = [], ele = [], tm = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m[5] != null && parseFloat(m[5]) > 15) continue;
    const t = Date.parse(m[4]) / 1000;
    if (isNaN(t)) continue;
    lon.push(+m[1]); lat.push(+m[2]); ele.push(+m[3]); tm.push(t);
  }
  if (tm.length < 60) return null;
  const rad = Math.PI / 180;
  // T is active time: a recording hole of over 10s is the Watch paused, so it
  // adds neither distance nor time — exactly how the run's own duration is kept.
  const cum = [0], T = [0], E = [ele[0]];
  let trackM = 0;   // track distance the Watch would have counted, for the comparison
  for (let k = 1; k < tm.length; k++) {
    const dt = tm[k] - tm[k - 1];
    if (dt <= 0) continue;
    const p1 = lat[k - 1] * rad, p2 = lat[k] * rad;
    const a = Math.sin((p2 - p1) / 2) ** 2
      + Math.cos(p1) * Math.cos(p2) * Math.sin((lon[k] - lon[k - 1]) * rad / 2) ** 2;
    let dd = 2 * 6371000 * Math.asin(Math.sqrt(a));
    const gap = dt > 10;
    // A hole where you barely moved is the Watch paused: it's out of the Watch's
    // distance too. A hole where you kept moving is a GPS dropout the Watch still
    // counted, so it stays in the comparison and can't be stretched back in.
    if (!gap ? dd / dt <= 7.5 : (dd / dt >= 1.5 && dd / dt <= 7.5)) trackM += dd;
    if (gap || dd / dt > 7.5) dd = 0;
    cum.push(cum[cum.length - 1] + dd); T.push(T[T.length - 1] + (gap ? 0 : dt)); E.push(ele[k]);
  }
  // Point-to-point GPS cuts corners, so a track reads a little short of the
  // Watch (9.84-9.99km for runs it logged as 10.0). Scale it to the Watch's own
  // distance for the run, as long as the two are within 5% of each other.
  // Compared on what the Watch counted (dropouts in, pauses out), so distance
  // lost in a dropout isn't made up by stretching the rest — which would flatter a time.
  const gpsM = trackM;
  if (watchKm > 0 && gpsM > 0) {
    const f = watchKm * 1000 / gpsM;
    if (f > 0.95 && f < 1.05) for (let k = 0; k < cum.length; k++) cum[k] *= f;
  }
  // Same sliding window for each distance; the height cap scales with it.
  const out = {};
  for (const D of SPLIT_DISTS) {
    if (cum[cum.length - 1] < D.m) break;
    const km = D.m / 1000, cap = SPLIT_MAX_DROP_M * km;
    let best = null, j = 0;
    for (let i = 0; i < cum.length; i++) {
      while (j < cum.length && cum[j] - cum[i] < D.m) j++;
      if (j >= cum.length) break;
      const f = (cum[i] + D.m - cum[j - 1]) / Math.max(1e-9, cum[j] - cum[j - 1]);
      const dur = T[j - 1] + f * (T[j] - T[j - 1]) - T[i];
      const drop = E[i] - (E[j - 1] + f * (E[j] - E[j - 1]));
      if (drop > cap || dur < 150 * km) continue;           // downhill, or impossible
      if (!best || dur < best.t) best = { t: Math.round(dur * 10) / 10,
        d: Math.round(-drop * 10) / 10, at: Math.round(cum[i] / 10) / 100 };
    }
    if (best) out[D.id] = best;
  }
  return Object.keys(out).length ? out : null;
}
// Read every running route the export points at. Returns { startKey: {"1k":{t,d,at}, "5k":…, "10k":…} }.
async function bestKmsFromZip(file, entries, routes, onProgress) {
  const byTail = {};
  Object.keys(entries).forEach(n => { const i = n.indexOf("workout-routes/"); if (i >= 0) byTail[n.slice(i)] = entries[n]; });
  const keys = Object.keys(routes);
  const out = {};
  for (let i = 0; i < keys.length; i++) {
    const rt = routes[keys[i]];
    const p = typeof rt === "string" ? rt : rt.p;
    const at = p.indexOf("workout-routes/");
    const ent = at >= 0 ? byTail[p.slice(at)] : null;
    if (ent) {
      try { const b = bestKmFromGpx(await zipEntryText(file, ent), rt.km); if (b) out[keys[i]] = b; }
      catch (e) { /* one unreadable route shouldn't sink the import */ }
    }
    if (onProgress && (i % 8 === 7 || i === keys.length - 1)) {
      onProgress((i + 1) / keys.length);
      await new Promise(r => setTimeout(r, 0));
    }
  }
  return out;
}

// Returns { sessions:[...], summary:{counts} } or { error }
function parseHealthFile(text, filename) {
  try {
    const isXML = /\.xml$/i.test(filename || "") || /<\s*HealthData/i.test(text)
      || /<\s*Workout\b/i.test(text) || looksLikeCDA(text);
    const sessions = [];
    if (isXML) {
      // The clinical-records half of the export holds no workouts at all
      if (looksLikeCDA(text)) return { error: CDA_MESSAGE };
      // Apple Health export.xml — read whole <Workout> blocks so the modern
      // <WorkoutStatistics> children (distance, calories, HR) come through too
      harvestWorkouts(text, sessions);
      sessions.forEach(x => { delete x.routeFile; });
    } else {
      // CSV — find header, map common column names
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 2) return { error: "File looks empty." };
      const head = lines[0].split(",").map(h => h.trim().toLowerCase());
      const col = (...names) => {
        for (const n of names) { const idx = head.indexOf(n); if (idx >= 0) return idx; }
        return -1;
      };
      const ci = {
        type: col("type","activity","activity type","workout","workout type","name"),
        date: col("date","start","start date","start time","day"),
        dist: col("distance","distance (km)","distance_km","km","distance (mi)","miles"),
        dur:  col("duration","duration (min)","time","duration_minutes","minutes","elapsed time"),
        cal:  col("calories","kcal","energy","active energy","calories (kcal)"),
        hr:   col("avg hr","average heart rate","heart rate","avg_hr","hr"),
      };
      const distIsMiles = ci.dist >= 0 && /mi|mile/.test(head[ci.dist]);
      for (let r = 1; r < lines.length; r++) {
        // naive CSV split (handles simple comma files)
        const cells = lines[r].split(",");
        const get = idx => idx >= 0 && idx < cells.length ? cells[idx].trim() : "";
        const typeRaw = get(ci.type);
        let dateRaw = get(ci.date);
        if (!dateRaw && !typeRaw) continue;
        // normalise date to YYYY-MM-DD
        let date = todayISO();
        const iso = dateRaw.match(/\d{4}-\d{2}-\d{2}/);
        if (iso) date = iso[0];
        else {
          const d = new Date(dateRaw);
          if (!isNaN(d.getTime())) date = localISO(d);
        }
        let distance = parseFloat(get(ci.dist));
        if (isNaN(distance)) distance = null;
        else if (distIsMiles) distance = distance * 1.60934;
        // duration may be "44:11", "44", or "44 min"
        let durationMin = null;
        const durRaw = get(ci.dur);
        if (/^\d{1,4}:\d{2}/.test(durRaw)) {
          const p = durRaw.split(":").map(Number);
          durationMin = p[0] + p[1] / 60;
        } else if (durRaw) {
          const f = parseFloat(durRaw); if (!isNaN(f)) durationMin = f;
        }
        const cal = parseFloat(get(ci.cal));
        const hr = parseFloat(get(ci.hr));
        sessions.push(kindToSession(healthTypeToKind(typeRaw || "workout"), {
          date, distance, durationMin,
          calories: isNaN(cal) ? null : cal, avgHR: isNaN(hr) ? null : hr,
        }, r));
      }
    }
    if (sessions.length === 0) return { error: "No workouts found in that file. From a Health export, pick export.xml (not export_cda.xml). A CSV needs one workout per row." };
    // summary counts by kind
    const counts = {};
    sessions.forEach(s => {
      const k = actCfg(s).label;
      counts[k] = (counts[k] || 0) + 1;
    });
    return { sessions, counts };
  } catch (e) {
    return { error: "Couldn't read that file. " + (e.message || "") };
  }
}

/* ============================================================
   SETTINGS SCREEN — profile, theme, backup, export
============================================================ */
const settingsInput = {
  width:"100%", background:C.surfaceAlt, border:"1.5px solid " + C.line,
  borderRadius:11, padding:"10px 12px", fontSize:15, color:C.ink, outline:"none",
  fontFamily:FONT.ui, boxSizing:"border-box",
};
function SettingsRow({ label, children }) {
  return (
    <div style={{marginBottom:14}}>
      <div style={{fontSize:11,color:C.inkMuted,textTransform:"uppercase",
        letterSpacing:"0.08em",marginBottom:5,fontWeight:600}}>{label}</div>
      {children}
    </div>
  );
}
function SettingsSecHead({ icon, label, first, action }) {
  return (
    <div style={{display:"flex",alignItems:"center",gap:8,
      margin:(first ? "4px" : "28px") + " 0 14px"}}>
      <div style={{width:26,height:26,borderRadius:9,background:C.sageFog,
        display:"flex",alignItems:"center",justifyContent:"center"}}>
        <Ic n={icon} sz={13} col={C.sageDark} />
      </div>
      <span style={{fontSize:12,fontWeight:700,color:C.ink,
        textTransform:"uppercase",letterSpacing:"0.12em"}}>{label}</span>
      <div style={{flex:1,height:1,background:C.line}} />
      {action}
    </div>
  );
}

// Fully self-contained text field. Holds its own value in local state so that
// typing NEVER calls up into a parent (no parent re-render = iOS keyboard stays
// up and autofill works). Persists upward only on blur. `seed` sets the initial
// value; it is re-seeded only when `seedKey` changes (e.g. switching units).
function ProfileInput({ seedKey, seed, onCommit, type="text", placeholder, width, email }) {
  const [v, setV] = useState(seed == null ? "" : String(seed));
  const lastSeedKey = useRef(seedKey);
  // Re-seed only when the source identity changes (unit switch), not on every render
  if (seedKey !== lastSeedKey.current) {
    lastSeedKey.current = seedKey;
    if (String(seed ?? "") !== v) setV(seed == null ? "" : String(seed));
  }
  return (
    <input
      type={type}
      value={v}
      inputMode={type === "number" ? "decimal" : undefined}
      autoCapitalize={email ? "none" : undefined}
      autoCorrect={email ? "off" : undefined}
      autoComplete={email ? "email" : "on"}
      placeholder={placeholder}
      onChange={e => setV(e.target.value)}
      onBlur={() => onCommit(v)}
      style={{...settingsInput, ...(width ? { width } : {})}}
    />
  );
}

function SettingsScreen({ profile, setProfile, themeMode, setThemeMode, scheme, setScheme,
                          liveSessions, customWorkouts, bodyWeights, allSessions, onImport, onResetAll,
                          healthArchive, onHealthFile, lastBackup, onBackup }) {
  const units = profile.units || "metric";   // "metric" | "imperial"
  const [showBackup, setShowBackup] = useState(false);
  const [importState, setImportState] = useState(null); // null | {parsing} | {result} | {error}
  const [fromDate, setFromDate] = useState(""); // optional 'import only on/after' date
  const [resetConfirm, setResetConfirm] = useState(false);
  const importRef = useRef(null);
  const restoreRef = useRef(null);               // hidden <input type=file> for restore (#3)
  const [restoreState, setRestoreState] = useState(null); // null | {error} | {confirm,obj,count}
  const set = (k, v) => setProfile(p => ({ ...p, [k]: v }));
  const [editProfile, setEditProfile] = useState(false);  // personal details: read-only until Edit (#v4.18.0)

  // Share Cadence: native share sheet (Mail / WhatsApp / Messages…) with the app
  // link; falls back to copying the link where the share sheet isn't available.
  const [shared, setShared] = useState(false);
  function shareCadence() {
    const url = (typeof location !== "undefined") ? (location.origin + location.pathname) : "";
    const text = "Try Cadence — a calm, private workout tracker. Plan, log and track your training, all on your device:";
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        navigator.share({ title: "Cadence", text, url }).catch(() => {});
        return;
      }
    } catch (e) {}
    try {
      navigator.clipboard.writeText(text + " " + url);
      setShared(true); setTimeout(() => setShared(false), 2200);
    } catch (e) {}
  }

  // Restore (#3): read a chosen backup file, validate, then ask to confirm before
  // it overwrites what's on this device. Applying it reloads so all hooks re-read.
  function onRestoreFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";                 // allow re-picking the same file later
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(reader.result);
        if (!obj || obj.app !== "cadence" || !obj.data)
          throw new Error("Not a Cadence backup file.");
        const count = Object.keys(obj.data).filter(k => k.indexOf("logit_v1_") === 0).length;
        if (count === 0) throw new Error("That backup contains no Cadence data.");
        setRestoreState({ confirm: true, obj, count });
      } catch (err) {
        setRestoreState({ error: err.message || "Couldn't read that file." });
      }
    };
    reader.onerror = () => setRestoreState({ error: "Couldn't read that file." });
    reader.readAsText(file);
  }
  async function confirmRestore() {
    try {
      await applyRestore(restoreState.obj);
      haptic([10, 40, 18]);
      location.reload();                  // re-read every key from storage
    } catch (err) {
      setRestoreState({ error: err.message || "Restore failed." });
    }
  }

  // Weight is stored canonically in kg; height canonically in cm.
  const wKg = profile.weightKg || null;
  const hCm = profile.heightCm || null;

  function setWeight(val) {
    if (val === "" || val == null) { set("weightKg", null); return; }
    const n = parseFloat(val); if (isNaN(n)) return;
    set("weightKg", units === "metric" ? n : lbToKg(n));
  }
  function setHeightMetric(val) {
    if (val === "") { set("heightCm", null); return; }
    const n = parseFloat(val); if (!isNaN(n)) set("heightCm", n);
  }
  function setHeightFt(ft) { set("heightCm", ftInToCm(ft, ftInObj().in)); }
  function setHeightIn(inch) { set("heightCm", ftInToCm(ftInObj().ft, inch)); }
  function ftInObj() { return hCm ? cmToFtIn(hCm) : { ft: "", in: "" }; }

  const wDisplay = wKg == null ? "" : (units === "metric" ? +wKg.toFixed(1) : +kgToLb(wKg).toFixed(1));
  const hMetricDisplay = hCm == null ? "" : Math.round(hCm);
  const ftIn = ftInObj();

  function switchUnits(u) { haptic(8); set("units", u); }

  // Build export text (CSV of all sessions)
  function buildCSV() {
    const rows = [["date","type","label","distance_km","duration","calories","avg_hr","steps","sets","note"]];
    allSessions.forEach(s => {
      rows.push([
        s.date || "", s.type || "", (s.label || "").replace(/,/g, " "),
        s.distance || "", typeof s.duration === "string" ? s.duration : (s.duration || ""),
        s.calories || "", s.avgHR || s.avg_hr || "", s.steps || "",
        s.setsCompleted != null ? s.setsCompleted + "/" + (s.totalSets || "") : "",
        (s.note || "").replace(/,/g, " "),
      ].join(","));
    });
    return rows.join("\n");
  }

  function exportEmail() {
    haptic(10);
    const csv = buildCSV();
    const to = profile.email || "";
    const subject = "Cadence stats export";
    const intro = "Your Cadence activity export is below. Copy this into a spreadsheet, or save it as a .csv file.\n\n";
    // mailto has length limits; keep body reasonable, else download instead
    const body = intro + csv;
    if (body.length < 1800) {
      window.location.href = "mailto:" + encodeURIComponent(to)
        + "?subject=" + encodeURIComponent(subject)
        + "&body=" + encodeURIComponent(body);
    } else {
      // too big for mailto — download a file the user can attach
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "cadence-stats.csv";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
      // then open mail so they can attach
      setTimeout(() => {
        window.location.href = "mailto:" + encodeURIComponent(to)
          + "?subject=" + encodeURIComponent(subject)
          + "&body=" + encodeURIComponent("Your stats file (cadence-stats.csv) has been downloaded — attach it to this email.");
      }, 600);
    }
  }

  /* One door for every kind of import file. Routes by what the file actually is:
       • Apple Health export.xml        -> streamed, so size can't take the tab down
       • export_cda.xml                 -> named and refused with a useful message
       • a Cadence health-history JSON  -> handed to the health-history importer
       • CSV / small text               -> read whole and parsed as before          */
  async function handleImportFile(file) {
    if (!file) return;
    const name = file.name || "";
    const mb = file.size / (1024 * 1024);
    setImportState({ parsing: true, name, pct: 0 });

    // Peek at the first 64KB to identify the file without loading all of it
    let head = "";
    try { head = await file.slice(0, 65536).text(); }
    catch (e) { /* older engine — fall through to the whole-file read below */ }

    if (looksLikeCDA(head)) { setImportState({ error: CDA_MESSAGE }); return; }

    // A Cadence health-history file (the JSON built from a Health export)
    if (/^\s*[{[]/.test(head) && /"source"\s*:\s*"health"/.test(head)) {
      if (onHealthFile) { onHealthFile(file); setImportState(null); }
      else setImportState({ error: "Couldn't read that health-history file." });
      return;
    }

    /* The whole Health export as Apple hands it over (#v4.10.11). Same workouts
       and readings as export.xml, plus every run's GPS track — which is what
       the fastest-kilometre record is read from. */
    const isZip = /\.zip$/i.test(name) || head.slice(0, 4) === "PK\u0003\u0004";
    if (isZip) {
      if (!zipSupported()) {
        setImportState({ error: "This version of iOS can't unpack a zip inside the app. "
          + "Update iOS, or open the zip in Files and pick export.xml from inside it." });
        return;
      }
      let entries;
      try { entries = await readZipIndex(file); }
      catch (e) { setImportState({ error: "Couldn't open that zip. If it's in iCloud Drive, open it in Files first so it downloads, then try again." }); return; }
      const xmlName = Object.keys(entries).find(n => /(^|\/)export\.xml$/i.test(n));
      if (!xmlName) { setImportState({ error: "That zip has no export.xml inside, so it isn't a Health export." }); return; }
      let src;
      try { src = await zipEntryChunks(file, entries[xmlName]); }
      catch (e) { setImportState({ error: "Couldn't unpack export.xml from that zip." }); return; }
      const res = await parseHealthXMLStreamed(null,
        pct => setImportState({ parsing: true, name, pct: pct * 0.85, stage: "Reading workouts" }), src);
      if (res.error) { setImportState({ error: res.error }); return; }
      const nRoutes = Object.keys(res.routes || {}).length;
      res.splits = nRoutes ? await bestKmsFromZip(file, entries, res.routes,
        f => setImportState({ parsing: true, name, pct: 0.85 + 0.15 * f, stage: "Finding your fastest 1K, 5K and 10K" })) : {};
      finishXmlImport(res);
      return;
    }

    const isXML = /\.xml$/i.test(name) || /<\s*HealthData/i.test(head) || /<\s*Workout\b/i.test(head);
    if (isXML) {
      const res = await parseHealthXMLStreamed(file, pct => setImportState({ parsing: true, name, pct }));
      if (res.error) { setImportState({ error: res.error }); return; }
      finishXmlImport(res);
      return;
    }
    handleImportFileRest(file, name, mb);
  }
  function finishXmlImport(res) {
      /* A file with readings but no workouts used to be refused (#v4.7.0).
         Now that measured VO2 max, resting heart rate and weigh-ins matter,
         a measurements-only export is a perfectly good import: it carries no
         sessions, so it is always merged and can't disturb your history. */
      const measured = res.series
        ? healthRecordKeys().reduce((n, k) => n + ((res.series[k] || []).length), 0) : 0;
      if (!res.sessions.length && !measured) {
        setImportState({ error: res.sawHealthData
          ? "That is a Health export, but it contains no workouts or measurements Cadence can use."
          : "No workouts found in that file. From a Health export, pick export.xml (not export_cda.xml)." });
        return;
      }
      const counts = {};
      res.sessions.forEach(s => { const k = actCfg(s).label; counts[k] = (counts[k] || 0) + 1; });
      setImportState({ result: { sessions: res.sessions, counts, series: res.series,
                                 measured, readingsOnly: !res.sessions.length,
                                 splits: res.splits || null } });
  }
  async function handleImportFileRest(file, name, mb) {
    // Everything else is small enough to read in one go
    if (mb > 64) {
      setImportState({ error: "That file is " + mb.toFixed(0) + "MB and isn't XML — too big to read safely." });
      return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      const res = parseHealthFile(String(e.target.result || ""), name);
      if (res.error) setImportState({ error: res.error });
      else setImportState({ result: res });
    };
    reader.onerror = () => setImportState({ error: "Couldn't read the file." });
    reader.readAsText(file);
  }
  function doImport(mode) {
    if (importState && importState.result) {
      let sessions = importState.result.sessions;
      if (fromDate) sessions = sessions.filter(s => s.date >= fromDate);
      const receipt = onImport(sessions, mode, importState.result.series, importState.result.splits);
      setImportState({ done: true, count: sessions.length, mode, receipt });
      setFromDate("");
      // No auto-dismiss: the receipt is the point, and it needs reading.
    }
  }
  // How many sessions would survive the current date filter (for the live count)
  function filteredCount() {
    if (!importState || !importState.result) return 0;
    if (!fromDate) return importState.result.sessions.length;
    return importState.result.sessions.filter(s => s.date >= fromDate).length;
  }


  return (
    <div style={{padding:"28px 20px 36px",overflowY:"auto",height:"100%"}}>
      <Sheet open={showBackup} onClose={() => setShowBackup(false)} title="Back up logged data">
        {/* ── File backup & restore (#3): the safety net before any update ── */}
        <div style={{fontSize:12,color:C.inkMid,lineHeight:1.6,marginBottom:10}}>
          Save a complete backup of <strong>everything</strong> on this device — sessions,
          custom workouts, body weights, profile and settings — to a single file you can
          keep or move to another phone. Do this before clearing Safari data.
          <div style={{marginTop:6,color:C.inkMuted}}>
            {lastBackup ? "Last backup: " + fmtDate(lastBackup) : "No backup recorded yet."}
          </div>
        </div>
        <input ref={restoreRef} type="file" accept="application/json,.json"
          onChange={onRestoreFile} style={{display:"none"}} />
        <div style={{display:"flex",gap:8,marginBottom:8}}>
          <button onClick={onBackup}
            style={{flex:1,padding:"12px 0",border:"none",cursor:"pointer",borderRadius:11,
              fontFamily:FONT.ui,fontSize:13,fontWeight:600,background:C.sageDark,
              color:C.white,boxShadow:"0 1px 4px " + C.shadow}}>
            {"\u2193"} Download backup
          </button>
          <button onClick={() => { setRestoreState(null); restoreRef.current && restoreRef.current.click(); }}
            style={{flex:1,padding:"12px 0",cursor:"pointer",borderRadius:11,
              fontFamily:FONT.ui,fontSize:13,fontWeight:600,background:C.surfaceAlt,
              color:C.ink,border:"1.5px solid " + C.line}}>
            {"\u2191"} Restore from file
          </button>
        </div>
        {restoreState && restoreState.error && (
          <div style={{fontSize:12,color:C.terracotta,background:C.surfaceAlt,
            border:"1px solid " + C.line,borderRadius:10,padding:"9px 11px",marginBottom:8,lineHeight:1.5}}>
            {restoreState.error}
          </div>
        )}
        {restoreState && restoreState.confirm && (
          <div style={{background:C.surfaceAlt,border:"1.5px solid " + C.terracotta,
            borderRadius:11,padding:"11px 12px",marginBottom:8}}>
            <div style={{fontSize:12,color:C.inkMid,lineHeight:1.55,marginBottom:9}}>
              This will <strong>replace</strong> the data on this device with the backup
              ({restoreState.count} item{restoreState.count === 1 ? "" : "s"}) and reload the app.
              Current data here will be overwritten.
            </div>
            <div style={{display:"flex",gap:8}}>
              <button onClick={confirmRestore}
                style={{flex:1,padding:"10px 0",border:"none",cursor:"pointer",borderRadius:10,
                  fontFamily:FONT.ui,fontSize:12,fontWeight:700,background:C.terracotta,color:C.white}}>
                Replace &amp; reload
              </button>
              <button onClick={() => setRestoreState(null)}
                style={{flex:1,padding:"10px 0",cursor:"pointer",borderRadius:10,
                  fontFamily:FONT.ui,fontSize:12,fontWeight:600,background:"transparent",
                  color:C.inkMid,border:"1.5px solid " + C.line}}>
                Cancel
              </button>
            </div>
          </div>
        )}

        <div style={{height:1,background:C.line,margin:"14px 0 12px"}} />

        {/* ── Existing copy-to-Claude text backup (kept) ── */}
        <div style={{fontSize:12,color:C.inkMid,lineHeight:1.6,marginBottom:12}}>
          Or copy just your logged sessions and custom workouts as text — paste it to
          Claude and ask to bake it into the app so it survives every future update.
        </div>
        <textarea readOnly
          value={(liveSessions || []).length === 0 && Object.keys(customWorkouts || {}).length === 0
            ? "No app-logged sessions or custom workouts yet on this device."
            : JSON.stringify({sessions: liveSessions || [], customWorkouts: customWorkouts || {}, bodyWeights: bodyWeights || []}, null, 1)}
          onFocus={e => e.target.select()}
          style={{width:"100%",minHeight:170,background:C.surfaceAlt,
            border:"1.5px solid " + C.line,borderRadius:12,padding:"10px 12px",
            fontSize:11,fontFamily:"monospace",color:C.inkMid,
            boxSizing:"border-box",lineHeight:1.5,resize:"none",outline:"none"}} />
        <div style={{fontSize:11,color:C.inkMuted,marginTop:8}}>
          Tap inside the box to select all, then copy.
        </div>
      </Sheet>

      <div style={{fontFamily:FONT.display,fontSize:28,color:C.ink,marginBottom:4}}>
        Settings
      </div>
      <div style={{fontSize:11,color:C.inkMuted,marginBottom:22}}>
        Your profile, appearance and data
      </div>

      {/* ════ PROFILE ════ */}
      <SettingsSecHead icon="user" label="Profile" first action={
        <button onClick={() => {
            haptic(8);
            // Commit a field still being typed in before leaving edit mode
            if (editProfile && document.activeElement && document.activeElement.blur) document.activeElement.blur();
            setTimeout(() => setEditProfile(e => !e), 0);
          }}
          aria-label={editProfile ? "Done editing profile" : "Edit profile"}
          style={{border:"none",background:editProfile ? C.sageDark : "transparent",
            color:editProfile ? C.surface : C.sageDark,borderRadius:100,padding:editProfile ? "5px 14px" : "5px 4px",
            fontFamily:FONT.ui,fontSize:13,fontWeight:600,cursor:"pointer",flexShrink:0}}>
          {editProfile ? "Done" : "Edit"}
        </button>
      } />
      {!editProfile && (() => {
        const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
        const sexL = { female: "Female", male: "Male" }[profile.sex] || "";
        const wTxt = wKg == null ? "" : units === "metric" ? wKg.toFixed(1) + " kg" : kgToLb(wKg).toFixed(1) + " lb";
        const hTxt = hCm == null ? "" : units === "metric" ? Math.round(hCm) + " cm"
          : cmToFtIn(hCm).ft + "\u2032" + cmToFtIn(hCm).in + "\u2033";
        const rows = [["Name", name], ["Email", profile.email || ""], ["Age", profile.age ? String(profile.age) : ""],
          ["Sex", sexL], ["Weight", wTxt], ["Height", hTxt]];
        if (!rows.some(r => r[1])) {
          return (
            <Card style={{padding:"16px",marginBottom:14}}>
              <div style={{fontSize:13,color:C.inkMid,lineHeight:1.5,marginBottom:10}}>
                Add your name, age, weight and height. They're used for calorie and BMI estimates and never leave this phone.
              </div>
              <Btn label="Add details" primary onClick={() => { haptic(8); setEditProfile(true); }} />
            </Card>
          );
        }
        return (
          <Card style={{padding:"2px 16px",marginBottom:14}}>
            {rows.map(([l, v], i) => (
              <div key={l} style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",gap:14,
                padding:"12px 0",borderTop:i ? "1px solid " + C.lineSoft : "none"}}>
                <span style={{fontSize:13,color:C.inkSoft,flexShrink:0}}>{l}</span>
                <span style={{fontSize:14,color:v ? C.ink : C.inkMuted,textAlign:"right",
                  overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",minWidth:0}}>
                  {v || "Not set"}
                </span>
              </div>
            ))}
          </Card>
        );
      })()}
      {editProfile && (<>
      <div style={{display:"flex",gap:10}}>
        <div style={{flex:1}}>
          <SettingsRow label="First name">
            <ProfileInput seedKey={"firstName-" + (profile.firstName || "")} seed={profile.firstName || ""}
              onCommit={v => set("firstName", v)} placeholder="Chris" />
          </SettingsRow>
        </div>
        <div style={{flex:1}}>
          <SettingsRow label="Surname">
            <ProfileInput seedKey={"lastName-" + (profile.lastName || "")} seed={profile.lastName || ""}
              onCommit={v => set("lastName", v)} placeholder="Smith" />
          </SettingsRow>
        </div>
      </div>
      <SettingsRow label="Email">
        <ProfileInput seedKey={"email-" + (profile.email || "")} email seed={profile.email || ""}
          onCommit={v => set("email", v)} placeholder="you@example.com" />
      </SettingsRow>
      <SettingsRow label="Age">
        <ProfileInput seedKey={"age-" + (profile.age || "")} type="number" width={120} seed={profile.age || ""}
          onCommit={v => set("age", v)} placeholder="30" />
      </SettingsRow>
      <SettingsRow label="Sex">
        <div style={{display:"flex",gap:6,background:C.surfaceAlt,borderRadius:11,padding:4}}>
          {[["female","Female"],["male","Male"],["na","—"]].map(([s, lbl]) => (
            <button key={s} onClick={() => { haptic(6); set("sex", s); }}
              style={{flex:s === "na" ? 0.5 : 1,padding:"8px 0",border:"none",cursor:"pointer",
                borderRadius:8,fontFamily:FONT.ui,fontSize:12,fontWeight:600,
                background:(profile.sex || "na") === s ? C.surface : "transparent",
                color:(profile.sex || "na") === s ? C.ink : C.inkMuted,
                boxShadow:(profile.sex || "na") === s ? "0 1px 4px " + C.shadow : "none"}}>
              {lbl}
            </button>
          ))}
        </div>
        <div style={{fontSize:11,color:C.inkMuted,marginTop:6,lineHeight:1.4}}>
          Optional — used only to improve the resting-calorie estimate in Stats.
        </div>
      </SettingsRow>
      </>)}

      {editProfile && (<>
      {/* Weight */}
      <SettingsRow label={"Weight (" + (units === "metric" ? "kg" : "lb") + ")"}>
        <ProfileInput seedKey={"weight-" + units + "-" + (wKg == null ? "" : wKg.toFixed(2))} type="number" width={140}
          seed={wDisplay}
          onCommit={setWeight}
          placeholder={units === "metric" ? "72.5" : "160"} />
        {wKg != null && (
          <span style={{fontSize:11,color:C.inkMuted,marginLeft:10}}>
            = {units === "metric" ? kgToLb(wKg).toFixed(1) + " lb" : wKg.toFixed(1) + " kg"}
          </span>
        )}
      </SettingsRow>

      {/* Height */}
      <SettingsRow label={"Height (" + (units === "metric" ? "cm" : "ft / in") + ")"}>
        {units === "metric" ? (
          <span>
            <ProfileInput seedKey="height-cm" type="number" width={140}
              seed={hMetricDisplay}
              onCommit={setHeightMetric} placeholder="178" />
            {hCm != null && (
              <span style={{fontSize:11,color:C.inkMuted,marginLeft:10}}>
                = {cmToFtIn(hCm).ft}′{cmToFtIn(hCm).in}″
              </span>
            )}
          </span>
        ) : (
          <span style={{display:"flex",gap:10,alignItems:"center"}}>
            <span style={{display:"flex",alignItems:"center",gap:5}}>
              <ProfileInput seedKey="height-ft" type="number" width={70}
                seed={ftIn.ft}
                onCommit={setHeightFt} placeholder="5" />
              <span style={{fontSize:13,color:C.inkSoft}}>ft</span>
            </span>
            <span style={{display:"flex",alignItems:"center",gap:5}}>
              <ProfileInput seedKey="height-in" type="number" width={70}
                seed={ftIn.in}
                onCommit={setHeightIn} placeholder="10" />
              <span style={{fontSize:13,color:C.inkSoft}}>in</span>
            </span>
            {hCm != null && (
              <span style={{fontSize:11,color:C.inkMuted}}>= {Math.round(hCm)} cm</span>
            )}
          </span>
        )}
      </SettingsRow>

      </>)}

      {/* Units toggle */}
      <SettingsRow label="Units">
        <div style={{display:"flex",gap:6,background:C.surfaceAlt,borderRadius:11,padding:4}}>
          {[["metric","Metric (kg, cm)"],["imperial","Imperial (lb, ft)"]].map(([u, lbl]) => (
            <button key={u} onClick={() => switchUnits(u)}
              style={{flex:1,padding:"8px 0",border:"none",cursor:"pointer",borderRadius:8,
                fontFamily:FONT.ui,fontSize:12,fontWeight:600,
                background:units === u ? C.surface : "transparent",
                color:units === u ? C.ink : C.inkMuted,
                boxShadow:units === u ? "0 1px 4px " + C.shadow : "none"}}>
              {lbl}
            </button>
          ))}
        </div>
      </SettingsRow>

      {/* Distance is its own choice (#v4.11.0): plenty of people weigh in kg and run in miles */}
      <SettingsRow label="Distance">
        <div style={{display:"flex",gap:6,background:C.surfaceAlt,borderRadius:11,padding:4}}>
          {[["km","Kilometres"],["mi","Miles"]].map(([u, lbl]) => {
            const on = (profile.distUnit === "mi" ? "mi" : "km") === u;
            return (
              <button key={u} onClick={() => { haptic(8); set("distUnit", u); }} aria-pressed={on}
                style={{flex:1,padding:"8px 0",border:"none",cursor:"pointer",borderRadius:8,
                  fontFamily:FONT.ui,fontSize:12,fontWeight:600,
                  background:on ? C.surface : "transparent",
                  color:on ? C.ink : C.inkMuted,
                  boxShadow:on ? "0 1px 4px " + C.shadow : "none"}}>
                {lbl}
              </button>
            );
          })}
        </div>
        <div style={{fontSize:11,color:C.inkMuted,marginTop:6,lineHeight:1.4}}>
          Changes distances, pace and speed everywhere. Swims stay metric, and
          records keep their race distances (5K, 10K, half).
        </div>
      </SettingsRow>

      {/* BMI and resting-calorie estimates now live in the Stats → Health section */}
      {editProfile && wKg && hCm && (
        <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,
          padding:"4px 2px 2px",marginBottom:4}}>
          See your BMI and resting-calorie estimates in the <strong>Stats</strong> tab,
          under Health.
        </div>
      )}

      {/* ════ WEEKLY GOALS (#6) ════ */}
      <SettingsSecHead icon="chart" label="Weekly goals" />
      <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginBottom:10}}>
        The targets for the rings on your Home screen. Set them to whatever fits your week.
      </div>
      {[["strength","Strength sessions"],["runs","Runs"],["walks","Walks"],
        ["mobility","Mobility / core"],["other","Other"]].map(([k, lbl]) => {
        const g = getGoals(profile);
        const v = g[k];
        // Any target can be 0 — that is how you turn its ring off (#v4.10.4)
        const setGoal = (nv) => set("goals", { ...g, [k]: Math.max(0, Math.min(14, nv)) });
        return (
          <SettingsRow key={k} label={lbl}>
            <div style={{display:"flex",alignItems:"center",gap:12}}>
              <button onClick={() => { haptic(6); setGoal(v - 1); }} aria-label={"Decrease " + lbl}
                style={{width:38,height:38,borderRadius:11,border:"1.5px solid " + C.line,
                  background:C.surfaceAlt,cursor:"pointer",fontSize:20,fontWeight:600,
                  color:C.inkMid,lineHeight:1,display:"flex",alignItems:"center",justifyContent:"center"}}>
                {"\u2212"}
              </button>
              <span style={{fontFamily:FONT.display,fontSize:24,color:C.ink,minWidth:28,textAlign:"center"}}>{v}</span>
              <button onClick={() => { haptic(6); setGoal(v + 1); }} aria-label={"Increase " + lbl}
                style={{width:38,height:38,borderRadius:11,border:"1.5px solid " + C.line,
                  background:C.surfaceAlt,cursor:"pointer",fontSize:20,fontWeight:600,
                  color:C.inkMid,lineHeight:1,display:"flex",alignItems:"center",justifyContent:"center"}}>
                +
              </button>
              <span style={{fontSize:11,color:C.inkMuted,marginLeft:2}}>
                {v === 0 ? "off" : "/ week"}
              </span>
            </div>
          </SettingsRow>
        );
      })}
      <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.55,margin:"-4px 2px 4px"}}>
        Set any target to zero to hide its ring. Other counts rides, swims, HIIT
        and anything logged as Other — everything the four rings above don't.
      </div>

      {/* ════ APPEARANCE ════ */}
      <SettingsSecHead icon="settings" label="Appearance" />
      <SettingsRow label="Theme">
        <div style={{display:"flex",gap:6,background:C.surfaceAlt,borderRadius:11,padding:4}}>
          {[["light","☀️ Light"],["dark","🌙 Dark"],["auto","Auto"]].map(([m, lbl]) => (
            <button key={m} onClick={() => { haptic(8); setThemeMode(m); }}
              style={{flex:1,padding:"9px 0",border:"none",cursor:"pointer",borderRadius:8,
                fontFamily:FONT.ui,fontSize:12,fontWeight:600,
                background:themeMode === m ? C.surface : "transparent",
                color:themeMode === m ? C.ink : C.inkMuted,
                boxShadow:themeMode === m ? "0 1px 4px " + C.shadow : "none"}}>
              {lbl}
            </button>
          ))}
        </div>
        <div style={{fontSize:11,color:C.inkMuted,marginTop:7,lineHeight:1.5}}>
          Auto follows your phone's appearance setting and switches automatically at sunset if your phone is set to do so.
        </div>
      </SettingsRow>

      <SettingsRow label="Colour">
        <div style={{display:"flex",gap:9}}>
          {SCHEME_META.map(s => {
            const active = (scheme || "green") === s.id;
            return (
              <button key={s.id} onClick={() => { haptic(8); setScheme(s.id); }}
                style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:7,
                  background:active ? C.sageFog : C.surfaceAlt,cursor:"pointer",
                  border:"1.5px solid " + (active ? C.sage : C.line),borderRadius:13,
                  padding:"12px 0 10px",fontFamily:FONT.ui}}>
                <span style={{width:30,height:30,borderRadius:"50%",background:s.swatch,
                  boxShadow:active ? "0 0 0 3px " + C.surface + ", 0 0 0 4.5px " + s.swatch : "none"}} />
                <span style={{fontSize:12,fontWeight:600,
                  color:active ? C.sageDark : C.inkSoft}}>{s.label}</span>
              </button>
            );
          })}
        </div>
        <div style={{fontSize:11,color:C.inkMuted,marginTop:7,lineHeight:1.5}}>
          Sets the app's accent colour. Each works in both light and dark.
        </div>
      </SettingsRow>

      {/* ════ DATA ════ */}
      <SettingsSecHead icon="settings" label="Share" />
      <button onClick={shareCadence}
        style={{width:"100%",background:C.surface,border:"1px solid " + C.line,
          borderRadius:13,padding:"14px 16px",cursor:"pointer",fontFamily:FONT.ui,
          display:"flex",alignItems:"center",gap:13,marginBottom:18,textAlign:"left"}}>
        <div style={{width:38,height:38,borderRadius:11,background:C.sageFog,
          display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
          <Ic n="share" sz={16} col={C.sageDark} />
        </div>
        <div style={{flex:1}}>
          <div style={{fontSize:13,fontWeight:600,color:C.ink}}>Share Cadence</div>
          <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>
            {shared ? "Link copied to clipboard" : "Send a friend a link to start using the app"}
          </div>
        </div>
        <div style={{color:shared ? C.sageDark : C.sageLight,fontSize:shared ? 15 : 20,fontWeight:shared ? 700 : 400}}>
          {shared ? "\u2713" : "\u203A"}
        </div>
      </button>

      <SettingsSecHead icon="chart" label="Data" />
      <button onClick={() => setShowBackup(true)}
        style={{width:"100%",background:C.surface,border:"1px solid " + C.line,
          borderRadius:13,padding:"14px 16px",cursor:"pointer",fontFamily:FONT.ui,
          display:"flex",alignItems:"center",gap:13,marginBottom:10,textAlign:"left"}}>
        <div style={{width:38,height:38,borderRadius:11,background:C.sageFog,
          display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
          <Ic n="note" sz={16} col={C.sageDark} />
        </div>
        <div style={{flex:1}}>
          <div style={{fontSize:13,fontWeight:600,color:C.ink}}>Back up &amp; restore</div>
          <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>
            Save everything to a file, restore it, or copy to Claude
          </div>
        </div>
        <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
      </button>

      <button onClick={exportEmail}
        style={{width:"100%",background:C.surface,border:"1px solid " + C.line,
          borderRadius:13,padding:"14px 16px",cursor:"pointer",fontFamily:FONT.ui,
          display:"flex",alignItems:"center",gap:13,textAlign:"left"}}>
        <div style={{width:38,height:38,borderRadius:11,background:C.sageFog,
          display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
          <Ic n="mail" sz={16} col={C.sageDark} />
        </div>
        <div style={{flex:1}}>
          <div style={{fontSize:13,fontWeight:600,color:C.ink}}>Email my stats</div>
          <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>
            {profile.email ? "Send a CSV to " + profile.email : "Export all sessions as a CSV file"}
          </div>
        </div>
        <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
      </button>

      {/* Import workout history from a Health export. No accept filter: iOS greys
          out files handed over from the Files app when one is set. */}
      <input ref={importRef} type="file" style={{display:"none"}}
        onChange={e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) handleImportFile(f); }} />
      <button onClick={() => { haptic(8); importRef.current && importRef.current.click(); }}
        style={{width:"100%",background:C.surface,border:"1px solid " + C.line,
          borderRadius:13,padding:"14px 16px",cursor:"pointer",fontFamily:FONT.ui,
          display:"flex",alignItems:"center",gap:13,textAlign:"left",marginTop:10}}>
        <div style={{width:38,height:38,borderRadius:11,background:C.sageFog,
          display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
          <Ic n="heart" sz={16} col={C.sageDark} />
        </div>
        <div style={{flex:1}}>
          <div style={{fontSize:13,fontWeight:600,color:C.ink}}>Import from Apple Health</div>
          <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>
            Pick export.zip from a Health export — or export.xml, or a CSV
          </div>
        </div>
        <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
      </button>

      {/* What the last import couldn't read (#v4.7.0). Between v4.4.0 and v4.5.0
         the importer learned to read VO2 max, resting heart rate and weigh-ins,
         and nothing said so — the readings were in the export and went in the
         bin. An import only ever reads a file once, so the app compares what
         this build understands against what the archive says was read, and
         asks when the two differ. */}
      {(() => {
        const gaps = archiveGaps(healthArchive);
        if (!gaps.length) return null;
        const seeded = healthArchive && healthArchive.at;
        // Don't nag someone who has never imported anything — there is no
        // export of theirs for the app to be missing readings from.
        if (!seeded && !(liveSessions || []).some(isHealthImported)) return null;
        const names = { vo2: "VO2 max", restingHR: "resting heart rate", weight: "weigh-ins",
          basal: "resting calories", active: "active calories" };
        const list = gaps.map(k => names[k] || k);
        const phrase = list.length > 1
          ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1]
          : list[0];
        return (
          <button onClick={() => { haptic(8); importRef.current && importRef.current.click(); }}
            style={{width:"100%",background:C.sageFog,border:"1px solid " + C.sagePale,
              borderRadius:13,padding:"13px 16px",cursor:"pointer",fontFamily:FONT.ui,
              display:"flex",alignItems:"center",gap:13,textAlign:"left",marginTop:10}}>
            <div style={{width:38,height:38,borderRadius:11,background:C.surface,
              display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
              <Ic n="hr" sz={16} col={C.sageDark} />
            </div>
            <div style={{flex:1}}>
              <div style={{fontSize:13,fontWeight:600,color:C.ink}}>
                {seeded ? "This version reads more" : "Measurements not imported yet"}
              </div>
              <div style={{fontSize:11,color:C.inkMid,marginTop:2,lineHeight:1.45}}>
                {(seeded
                  ? "Your last import didn't pick up " + phrase + ". "
                  : "Your " + phrase + " are in a Health export, but haven't been read in. ")
                  + "Import export.xml once and Cadence keeps them from then on."}
              </div>
            </div>
            <div style={{color:C.sageLight,fontSize:20}}>{"\u203A"}</div>
          </button>
        );
      })()}

      {/* Reset all data */}
      <div style={{marginTop:8}}>
        {!resetConfirm ? (
          <button onClick={() => setResetConfirm(true)}
            style={{width:"100%",display:"flex",alignItems:"center",gap:13,
              background:C.surface,border:"1px solid " + C.line,borderRadius:14,
              padding:"13px 15px",cursor:"pointer",fontFamily:FONT.ui,textAlign:"left"}}>
            <div style={{width:38,height:38,borderRadius:11,background:"#FCEDE8",
              display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
              <Ic n="trash" sz={17} col={C.terracotta} />
            </div>
            <div style={{flex:1}}>
              <div style={{fontSize:13,fontWeight:600,color:C.terracotta}}>Reset all my data</div>
              <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>
                Erase everything logged on this device
              </div>
            </div>
          </button>
        ) : (
          <div style={{background:"#FFF5F2",border:"1px solid #F5C5B8",borderRadius:14,
            padding:"14px 15px"}}>
            <div style={{fontSize:13,fontWeight:700,color:C.terracotta,marginBottom:4}}>
              Erase everything?
            </div>
            <div style={{fontSize:12,color:C.inkMid,lineHeight:1.5,marginBottom:12}}>
              This permanently deletes all your logged sessions, custom workouts, body-weight
              history and profile from this device. This can't be undone. Consider using
              <strong> Back up data</strong> first.
            </div>
            <div style={{display:"flex",gap:10}}>
              <Btn label="Cancel" onClick={() => setResetConfirm(false)} style={{flex:1}} />
              <button onClick={() => { onResetAll(); setResetConfirm(false); }}
                style={{flex:1,background:C.terracotta,color:C.white,border:"none",
                  borderRadius:12,padding:"11px",fontSize:13,fontWeight:700,
                  cursor:"pointer",fontFamily:FONT.ui}}>
                Erase everything
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Import result sheet */}
      <Sheet open={!!importState} onClose={() => setImportState(null)} title="Import workout history">
        {importState && importState.parsing && (
          <div style={{textAlign:"center",padding:"28px 0"}}>
            <div style={{fontSize:13,color:C.inkSoft}}>{importState.stage ? importState.stage + "…" : "Reading " + importState.name + "…"}</div>
            {importState.pct > 0 && (
              <>
                <div style={{background:C.surfaceAlt,borderRadius:100,height:6,overflow:"hidden",
                  margin:"14px auto 0",maxWidth:240}}>
                  <div style={{background:C.sage,height:"100%",borderRadius:100,
                    width:Math.round(importState.pct * 100) + "%",transition:"width 0.2s"}} />
                </div>
                <div style={{fontSize:11,color:C.inkMuted,marginTop:7}}>
                  {Math.round(importState.pct * 100)}% · large exports take a moment
                </div>
              </>
            )}
          </div>
        )}
        {importState && importState.error && (
          <div>
            <div style={{background:"#FFF5F2",border:"1px solid #F5C5B8",borderRadius:12,
              padding:"12px 14px",fontSize:13,color:C.terracotta,lineHeight:1.5,marginBottom:14}}>
              {importState.error}
            </div>
            <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.6}}>
              <strong>Apple Health:</strong> open Health → tap your profile photo → Export All
              Health Data → save it to Files and pick <em>export.zip</em> (or unzip it and pick <em>export.xml</em>, which skips run splits).<br/><br/>
              <strong>CSV:</strong> any file with one workout per row and columns like type, date,
              distance, duration, calories.
            </div>
            <Btn label="Close" onClick={() => setImportState(null)} style={{marginTop:16,width:"100%"}} />
          </div>
        )}
        {importState && importState.done && (() => {
          /* The receipt (#v4.8.1). An import used to flash a tick and vanish,
             which is how a file whose readings this build couldn't parse looked
             exactly like one that worked. Now it says what came in, what was
             already there, and what the file didn't carry. */
          const r = importState.receipt || {};
          const names = { vo2:"VO2 max", restingHR:"Resting heart rate", weight:"Weigh-ins",
            basal:"Resting energy (days)", active:"Active energy (days)" };
          const got = Object.keys(r.readings || {});
          const missing = healthRecordKeys().filter(k => !(r.readings || {})[k]);
          const kinds = Object.entries(r.kinds || {}).sort((a,b) => b[1] - a[1]);
          const Row = ({ l, v, dim }) => (
            <div style={{display:"flex",justifyContent:"space-between",padding:"7px 0",
              borderBottom:"1px solid " + C.lineSoft}}>
              <span style={{fontSize:12,color:dim ? C.inkMuted : C.inkMid}}>{l}</span>
              <span style={{fontSize:12,fontWeight:700,color:dim ? C.inkMuted : C.ink}}>{v}</span>
            </div>
          );
          return (
            <div className="pi">
              <div style={{textAlign:"center",padding:"8px 0 18px"}}>
                <div style={{fontSize:40,marginBottom:8}}>{"✅"}</div>
                <div style={{fontFamily:FONT.display,fontSize:24,color:C.sageDark}}>
                  {importState.count === 0 ? "Readings added"
                    : importState.mode === "replace" ? "History replaced" : "Import complete"}
                </div>
              </div>
              {!!r.found && <Row l="Workouts in the file" v={r.found} />}
              {!!r.found && <Row l="Added to your history" v={r.added} />}
              {!!r.collapsed && <Row l="Already had / duplicates" v={r.collapsed} dim />}
              {kinds.slice(0, 6).map(([k, n]) => <Row key={k} l={"\u00A0\u00A0" + k} v={n} dim />)}
              {got.map(k => <Row key={k} l={names[k] || k} v={r.readings[k] + " days"} />)}
              {missing.map(k => <Row key={k} l={names[k] || k} v="not in this file" dim />)}
              <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.55,marginTop:12}}>
                Readings are kept and re-applied each time Cadence opens, so this
                file only needs importing once.
              </div>
              <Btn label="Done" primary icon="check" style={{width:"100%",marginTop:14}}
                onClick={() => { haptic(8); setImportState(null); }} />
            </div>
          );
        })()}
        {importState && importState.result && importState.result.readingsOnly && (
          <div>
            {/* Readings with no workouts (#v4.7.0): nothing to replace, so one
               button, and no date filter — a measurement's date is the point. */}
            <div style={{fontSize:13,color:C.inkMid,lineHeight:1.6,marginBottom:14}}>
              No workouts in this file, but it carries{" "}
              <strong>{importState.result.measured} measured readings</strong> —
              VO2 max, resting heart rate and weigh-ins. Your logged sessions are
              left exactly as they are.
            </div>
            <Btn label="Add readings" primary icon="check"
              onClick={() => doImport("merge")} style={{width:"100%"}} />
          </div>
        )}
        {importState && importState.result && !importState.result.readingsOnly && (
          <div>
            <div style={{fontSize:13,color:C.inkMid,lineHeight:1.6,marginBottom:14}}>
              Found <strong>{importState.result.sessions.length} workouts</strong> in this file:
            </div>
            {importState.result.splits && (
              <div style={{fontSize:12,color:C.inkMid,lineHeight:1.5,marginTop:-8,marginBottom:12}}>
                {Object.keys(importState.result.splits).length
                  ? "Fastest 1K, 5K and 10K found inside " + Object.keys(importState.result.splits).length.toLocaleString("en-GB") + " GPS runs."
                  : "No GPS run tracks in this export, so no split times."}
              </div>
            )}
            <div style={{background:C.sageFog,border:"1px solid " + C.sagePale,borderRadius:12,
              padding:"12px 16px",marginBottom:16}}>
              {Object.entries(importState.result.counts).map(([kind, n]) => (
                <div key={kind} style={{display:"flex",justifyContent:"space-between",
                  padding:"4px 0",fontSize:13,color:C.ink}}>
                  <span>{kind}</span>
                  <span style={{fontWeight:700,color:C.sageDark}}>{n}</span>
                </div>
              ))}
            </div>

            {/* Optional start-date filter */}
            <div style={{border:"1px solid " + C.line,borderRadius:12,padding:"12px 14px",
              marginBottom:16}}>
              <div style={{fontSize:12,fontWeight:600,color:C.ink,marginBottom:3}}>
                Only import from a certain date?
              </div>
              <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginBottom:9}}>
                Health exports can go back years. Pick a start date to skip everything older —
                no need to edit the file.
              </div>
              <div style={{display:"flex",gap:8,alignItems:"center"}}>
                <input type="date" value={fromDate}
                  onChange={e => setFromDate(e.target.value)}
                  style={{flex:1,background:C.surfaceAlt,border:"1.5px solid " + C.line,
                    borderRadius:10,padding:"8px 10px",fontSize:13,color:C.ink,outline:"none",
                    fontFamily:FONT.ui,boxSizing:"border-box"}} />
                {fromDate && (
                  <button onClick={() => setFromDate("")}
                    style={{background:C.surfaceAlt,border:"none",borderRadius:9,
                      padding:"8px 12px",fontSize:11,fontWeight:600,color:C.inkSoft,
                      cursor:"pointer",fontFamily:FONT.ui}}>Clear</button>
                )}
              </div>
              {fromDate && (
                <div style={{fontSize:11,color:C.sageDark,fontWeight:600,marginTop:8}}>
                  {filteredCount()} of {importState.result.sessions.length} workouts are on or after {fromDate}
                </div>
              )}
            </div>

            <div style={{fontSize:11,color:C.inkMuted,lineHeight:1.5,marginBottom:14}}>
              <strong>Add</strong> keeps your existing logged sessions and merges these in
              (duplicates are skipped). <strong>Replace</strong> swaps all your app-logged
              sessions for this file.
            </div>
            <div style={{display:"flex",gap:10}}>
              <Btn label="Replace all" onClick={() => doImport("replace")}
                disabled={fromDate && filteredCount() === 0} style={{flex:1}} />
              <Btn label={"Add " + filteredCount() + " workouts"} primary onClick={() => doImport("merge")}
                disabled={fromDate && filteredCount() === 0} style={{flex:1.4}} icon="check" />
            </div>
          </div>
        )}
      </Sheet>

      <SettingsSecHead icon="settings" label="About" />
      <div style={{background:C.surface,border:"1px solid " + C.line,borderRadius:13,
        padding:"14px 16px",display:"flex",alignItems:"center",gap:13,marginBottom:18}}>
        <div style={{width:38,height:38,borderRadius:11,background:C.sageFog,flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <Ic n="star" sz={16} col={C.sageDark} />
        </div>
        <div style={{flex:1}}>
          <div style={{fontSize:13,fontWeight:600,color:C.ink}}>Version</div>
          <div style={{fontSize:11,color:C.inkMuted,marginTop:1}}>Cadence for iPhone</div>
        </div>
        <div style={{fontFamily:FONT.display,fontSize:17,color:C.sageDark}}>{APP_VERSION}</div>
      </div>

      <div style={{textAlign:"center",fontSize:11,color:C.inkMuted,marginTop:28,lineHeight:1.6}}>
        Cadence {APP_VERSION} · your data stays on this device<br/>
        Use Back up before updating the app
      </div>
    </div>
  );
}

/* ============================================================
   NAV BAR
============================================================ */
function NavBar({ tab, setTab, compact }) {
  const items = [
    {id:"home",     icon:"home",     label:"Home"},
    {id:"train",    icon:"dumbbell", label:"Train"},
    {id:"stats",    icon:"chart",    label:"Stats"},
    {id:"settings", icon:"settings", label:"Settings"},
  ];
  return (
    <div style={{display:"flex",background:C.surface,
      borderTop:"1px solid "+C.lineSoft,
      boxShadow:"0 -4px 20px "+C.shadow,
      flexShrink:0,
      // Labels may sit in the top of the home-indicator zone, as native tab bars do (#v4.10.8)
      paddingBottom:"max(calc(env(safe-area-inset-bottom,0px) - 14px), 4px)"}}>
      {items.map(item => {
        const active = tab === item.id;
        return (
          <button key={item.id} onClick={() => setTab(item.id)}
            style={{flex:1,background:"none",border:"none",cursor:"pointer",
              padding:compact ? "5px 0 6px" : "6px 0 4px",
              display:"flex",flexDirection:compact ? "row" : "column",
              alignItems:"center",justifyContent:"center",gap:compact ? 6 : 1}}>
            <div style={{width:compact ? 26 : 30,height:compact ? 26 : 28,borderRadius:9,
              background:active ? C.sageFog : "transparent",
              display:"flex",alignItems:"center",justifyContent:"center",
              transition:"background 0.2s"}}>
              <Ic n={item.icon} sz={compact ? 15 : 18} col={active ? C.sage : C.inkMuted} />
            </div>
            <span style={{fontSize:11,fontWeight:active?700:500,
              color:active ? C.sage : C.inkMuted,
              letterSpacing:"0.05em",textTransform:"uppercase"}}>
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================
   ROOT APP
============================================================ */
/* ============================================================
   ONBOARDING  (#1) — first-run form, welcome, and optional tour
============================================================ */
function Onboarding({ onDone, scheme, setScheme }) {
  const [step,   setStep]   = useState("form");   // form | welcome
  const [name,   setName]   = useState("");
  const [units,  setUnits]  = useState("metric");
  const [weight, setWeight] = useState("");
  const [hCm,    setHCm]    = useState("");        // metric height
  const [hFt,    setHFt]    = useState("");        // imperial height
  const [hIn,    setHIn]    = useState("");
  const [goals,  setGoals]  = useState({ ...DEFAULT_GOALS });  // weekly targets
  const sc = scheme || "green";

  const lbl = (t) => (
    <div style={{fontSize:11,fontWeight:600,color:C.inkSoft,textTransform:"uppercase",
      letterSpacing:"0.08em",marginBottom:8}}>{t}
      {OPTIONAL_FIELDS.test(t) && (
        <span style={{color:C.inkMuted,fontWeight:400,letterSpacing:"0.02em",
          textTransform:"none"}}> {"\u00B7"} optional</span>
      )}
    </div>
  );
  const inStyle = {
    background:C.surface,border:"1.5px solid " + C.line,borderRadius:12,
    padding:"13px 15px",fontSize:15,color:C.ink,fontFamily:FONT.ui,outline:"none",boxSizing:"border-box",
  };

  function buildPatch() {
    const wKg = weight ? (units === "imperial" ? +(+weight * 0.453592).toFixed(1) : +(+weight).toFixed(1)) : null;
    let heightCm = null;
    if (units === "imperial") {
      if (hFt || hIn) heightCm = Math.round(((+hFt || 0) * 12 + (+hIn || 0)) * 2.54);
    } else if (hCm) heightCm = Math.round(+hCm);
    return {
      firstName: name.trim(), units, goals,
      ...(wKg ? { weightKg: wKg } : {}),
      ...(heightCm ? { heightCm } : {}),
    };
  }

  if (step === "welcome") {
    return (
      <div style={{position:"fixed",inset:0,zIndex:400,background:C.canvas,
        display:"flex",flexDirection:"column",fontFamily:FONT.ui,color:C.ink,padding:"0 28px",
        alignItems:"center",justifyContent:"center",textAlign:"center"}}>
        <div className="pi" style={{width:"100%",maxWidth:360}}>
          <div style={{width:74,height:74,borderRadius:24,margin:"0 auto 22px",background:C.sageFog,
            display:"flex",alignItems:"center",justifyContent:"center"}}>
            <Ic n="check" sz={36} col={C.sageDark} sw={2.6} />
          </div>
          <div style={{fontFamily:FONT.display,fontSize:34,lineHeight:1.1,color:C.ink}}>
            {name.trim() || "Hello"}
          </div>
          <div style={{fontFamily:FONT.display,fontSize:24,color:C.sageDark,marginBottom:14}}>
            Welcome to Cadence
          </div>
          <div style={{fontSize:13,color:C.inkMid,lineHeight:1.55,marginBottom:30}}>
            You're all set up. Would you like a quick tour to find your way around?
          </div>
          <button onClick={() => { haptic(12); onDone(buildPatch(), true); }}
            style={{width:"100%",padding:"15px 0",border:"none",cursor:"pointer",borderRadius:14,
              fontFamily:FONT.ui,fontSize:15,fontWeight:700,background:C.sage,color:C.white,
              boxShadow:"0 3px 12px " + C.sage + "66",marginBottom:11}}>
            Yes, show me around
          </button>
          <button onClick={() => { haptic(8); onDone(buildPatch(), false); }}
            style={{width:"100%",padding:"13px 0",cursor:"pointer",borderRadius:14,
              fontFamily:FONT.ui,fontSize:13,fontWeight:600,background:"transparent",
              color:C.inkMid,border:"1.5px solid " + C.line}}>
            No thanks, I'll explore
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{position:"fixed",inset:0,zIndex:400,background:C.canvas,
      display:"flex",flexDirection:"column",fontFamily:FONT.ui,color:C.ink,
      padding:"0 24px",overflowY:"auto"}}>
      <div style={{margin:"auto 0",paddingTop:44,paddingBottom:32,width:"100%",maxWidth:380,
        marginLeft:"auto",marginRight:"auto"}}>
        <div style={{fontFamily:FONT.display,fontSize:40,lineHeight:1.05,marginBottom:6}}>Cadence</div>
        <div style={{fontSize:13,color:C.inkMid,lineHeight:1.55,marginBottom:26}}>
          Let's set things up. Only your first name is needed — the rest helps tailor your stats and you can change it anytime.
        </div>

        {lbl("First name")}
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Your first name"
          style={{ ...inStyle, width:"100%", marginBottom:22 }} />

        {lbl("Units")}
        <div style={{display:"flex",gap:6,background:C.surfaceAlt,borderRadius:12,padding:4,marginBottom:22}}>
          {[["metric","Metric (kg, cm)"],["imperial","Imperial (lb, ft)"]].map(([u, l]) => (
            <button key={u} onClick={() => { haptic(6); setUnits(u); }}
              style={{flex:1,padding:"11px 0",border:"none",cursor:"pointer",borderRadius:9,
                fontFamily:FONT.ui,fontSize:13,fontWeight:600,
                background:units === u ? C.surface : "transparent",
                color:units === u ? C.ink : C.inkMuted,
                boxShadow:units === u ? "0 1px 4px " + C.shadow : "none"}}>{l}</button>
          ))}
        </div>

        {lbl("Weight (if known)")}
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:22}}>
          <input value={weight} inputMode="decimal"
            onChange={e => setWeight(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="optional" style={{ ...inStyle, flex:1 }} />
          <span style={{fontSize:13,color:C.inkMuted,width:24}}>{units === "imperial" ? "lb" : "kg"}</span>
        </div>

        {lbl("Height (if known)")}
        {units === "imperial" ? (
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:26}}>
            <input value={hFt} inputMode="numeric" onChange={e => setHFt(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="ft" style={{ ...inStyle, flex:1 }} />
            <span style={{fontSize:13,color:C.inkMuted}}>ft</span>
            <input value={hIn} inputMode="numeric" onChange={e => setHIn(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="in" style={{ ...inStyle, flex:1 }} />
            <span style={{fontSize:13,color:C.inkMuted}}>in</span>
          </div>
        ) : (
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:26}}>
            <input value={hCm} inputMode="numeric" onChange={e => setHCm(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="optional" style={{ ...inStyle, flex:1 }} />
            <span style={{fontSize:13,color:C.inkMuted,width:24}}>cm</span>
          </div>
        )}

        {lbl("Theme colour")}
        <div style={{display:"flex",gap:9,marginBottom:30}}>
          {SCHEME_META.map(s => {
            const active = sc === s.id;
            return (
              <button key={s.id} onClick={() => { haptic(6); setScheme && setScheme(s.id); }}
                style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:7,
                  background:active ? C.sageFog : C.surfaceAlt,cursor:"pointer",
                  border:"1.5px solid " + (active ? C.sage : C.line),borderRadius:13,
                  padding:"12px 0 10px",fontFamily:FONT.ui}}>
                <span style={{width:28,height:28,borderRadius:"50%",background:s.swatch}} />
                <span style={{fontSize:11,fontWeight:600,color:active ? C.sageDark : C.inkSoft}}>{s.label}</span>
              </button>
            );
          })}
        </div>

        {lbl("Weekly goals")}
        <div style={{fontSize:12,color:C.inkMuted,lineHeight:1.5,marginTop:-3,marginBottom:10}}>
          How many of each you'd like to aim for each week. These set your Home rings — change them anytime.
        </div>
        <div style={{marginBottom:30}}>
          {[["strength","Strength"],["runs","Runs"],["walks","Walks"],["mobility","Mobility"]].map(([k, l]) => (
            <div key={k} style={{display:"flex",alignItems:"center",justifyContent:"space-between",
              padding:"9px 0",borderBottom:"1px solid " + C.lineSoft}}>
              <span style={{fontSize:13,color:C.ink}}>{l}</span>
              <div style={{display:"flex",alignItems:"center",gap:11}}>
                <button onClick={() => { haptic(6); setGoals(g => ({ ...g, [k]: Math.max(1, (g[k] || 1) - 1) })); }}
                  style={{width:34,height:34,borderRadius:10,border:"1.5px solid " + C.line,
                    background:C.surfaceAlt,cursor:"pointer",fontSize:17,fontWeight:600,color:C.inkMid,
                    lineHeight:1,display:"flex",alignItems:"center",justifyContent:"center"}}>{"\u2212"}</button>
                <span style={{fontFamily:FONT.display,fontSize:20,color:C.ink,minWidth:22,textAlign:"center"}}>{goals[k]}</span>
                <button onClick={() => { haptic(6); setGoals(g => ({ ...g, [k]: Math.min(14, (g[k] || 1) + 1) })); }}
                  style={{width:34,height:34,borderRadius:10,border:"1.5px solid " + C.line,
                    background:C.surfaceAlt,cursor:"pointer",fontSize:17,fontWeight:600,color:C.inkMid,
                    lineHeight:1,display:"flex",alignItems:"center",justifyContent:"center"}}>+</button>
                <span style={{fontSize:11,color:C.inkMuted,width:26}}>/ wk</span>
              </div>
            </div>
          ))}
        </div>

        <button disabled={!name.trim()}
          onClick={() => { if (!name.trim()) return; haptic(12); setStep("welcome"); }}
          style={{width:"100%",padding:"15px 0",border:"none",borderRadius:14,
            fontFamily:FONT.ui,fontSize:15,fontWeight:700,color:C.white,
            cursor:name.trim() ? "pointer" : "default",
            background:name.trim() ? C.sage : C.sageLight,
            boxShadow:name.trim() ? "0 3px 12px " + C.sage + "66" : "none"}}>
          Continue
        </button>
        {/* Let people in (#v4.8.1). Five fields before you have seen anything
           is a lot to ask on trust; weight and height are only needed by the
           Body tab, which can ask for them when it has something to show. */}
        <button onClick={() => { haptic(8); onDone({ firstName: "", units: "metric",
            goals: { ...DEFAULT_GOALS } }); }}
          style={{width:"100%",padding:"13px 0",marginTop:10,border:"none",
            background:"transparent",fontFamily:FONT.ui,fontSize:13,
            color:C.inkMuted,cursor:"pointer"}}>
          Skip — I'll fill this in later
        </button>
      </div>
    </div>
  );
}

/* ============================================================
   TUTORIAL — guided first-run tour of the key areas
============================================================ */
function Tutorial({ firstName, setTab, onClose }) {
  const STEPS = [
    { tab:"home", title:"Home", body:"Your week at a glance. The rings up top track your weekly goals, and the calendar below shows every day you trained." },
    { tab:"train", title:"Train", body:"All your workouts, grouped in folders by type. Tap a workout to view it, then Start. Build your own or edit any workout exercise-by-exercise." },
    { tab:"train", title:"During a workout", body:"When you start, tick each set as you go, type the reps you actually hit in the little box, and a rest timer counts down automatically between sets." },
    { tab:"stats", title:"Stats", body:"Everything you log becomes insight here \u2014 weekly volume, muscle balance, and your progress on each exercise over time." },
    { tab:"settings", title:"Settings", body:"Set your weekly goals, switch colour and light/dark, and \u2014 most importantly \u2014 back up your data to a file so it's never lost." },
  ];
  const [i, setI] = useState(0);
  const s = STEPS[i];
  useEffect(() => { setTab(s.tab); }, [i]);
  const last = i === STEPS.length - 1;

  return (
    <div style={{position:"fixed",inset:0,zIndex:500,background:"rgba(0,0,0,0.34)",
      display:"flex",flexDirection:"column",justifyContent:"flex-end",fontFamily:FONT.ui}}>
      <div className="fu" style={{background:C.surface,borderRadius:"22px 22px 0 0",
        padding:"22px 22px calc(26px + env(safe-area-inset-bottom))",
        boxShadow:"0 -10px 40px rgba(0,0,0,0.25)"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
          <div style={{display:"flex",gap:5}}>
            {STEPS.map((_, n) => (
              <span key={n} style={{width:n === i ? 18 : 6,height:6,borderRadius:3,
                background:n === i ? C.sage : C.line,transition:"all 0.3s"}} />
            ))}
          </div>
          <button onClick={onClose}
            style={{background:"none",border:"none",cursor:"pointer",color:C.inkMuted,
              fontSize:13,fontWeight:600,fontFamily:FONT.ui}}>Skip</button>
        </div>
        <div style={{fontFamily:FONT.display,fontSize:24,color:C.ink,marginBottom:9}}>
          {i === 0 && firstName ? firstName + " \u2014 " : ""}{s.title}
        </div>
        <div style={{fontSize:13,color:C.inkMid,lineHeight:1.6,marginBottom:22,minHeight:66}}>
          {s.body}
        </div>
        <div style={{display:"flex",gap:10}}>
          {i > 0 && (
            <button onClick={() => setI(i - 1)}
              style={{flex:1,padding:"13px 0",cursor:"pointer",borderRadius:13,fontFamily:FONT.ui,
                fontSize:15,fontWeight:600,background:C.surfaceAlt,color:C.inkMid,
                border:"1.5px solid " + C.line}}>Back</button>
          )}
          <button onClick={() => { haptic(8); last ? onClose() : setI(i + 1); }}
            style={{flex:2,padding:"13px 0",border:"none",cursor:"pointer",borderRadius:13,
              fontFamily:FONT.ui,fontSize:15,fontWeight:700,background:C.sage,color:C.white,
              boxShadow:"0 2px 10px " + C.sage + "55"}}>
            {last ? "Start using Cadence" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}

fixBuiltIns();
runMigrations();
// The monthly reminder counts from the last backup, or from the first launch that could record one
const BACKUP_KEY = "logit_v1_backup";
try { if (!localStorage.getItem(BACKUP_KEY)) storeJSON(BACKUP_KEY, { since: todayISO() }); } catch (e) {}

export default function App() {
  const [tab,          setTab]          = useState("home");
  const [activeWkId,   setActiveWkId]   = useState(null);
  const [userSessions,   setUserSessions]   = usePersist("logit_v1_sessions",  []);
  const [deletedIds,     setDeletedIds]     = usePersist("logit_v1_deleted_sessions", []);
  const [bodyWeights,    setBodyWeights]    = usePersist("logit_v1_bw",        []);
  const [healthSeries,   setHealthSeries]   = usePersist("logit_v1_health_series", null); // measured VO2 / resting HR (#v45)
  const [healthArchive,  setHealthArchive]  = usePersist(HEALTH_ARCHIVE_KEY, null); // kept readings, re-applied each launch (#v4.7.0)
  // Fastest kilometre inside each GPS run, keyed by startKey() of the run's start (#v4.10.11).
  // Kept apart from sessions so a merge can't drop it and a re-import just refreshes it.
  const [kmSplits,       setKmSplits]       = usePersist("logit_v1_km_splits", {});
  const [customWorkouts, setCustomWorkouts] = usePersist("logit_v1_custom_wk", {});
  const [hiddenWorkouts, setHiddenWorkouts] = usePersist("logit_v1_hidden_wk", []);
  const [themeMode,    setThemeMode]    = usePersist("logit_v1_theme", "auto"); // light | dark | auto
  const [scheme,       setScheme]       = usePersist("logit_v1_scheme", "green"); // green | blue | red
  const [profile,      setProfile]      = usePersist("logit_v1_profile", {});
  const [firstUse]     = usePersist("logit_v1_first_use", todayISO()); // app start date (set once)
  const [onboarded,   setOnboarded]   = usePersist("logit_v1_onboarded", false); // first-run flow (#1)
  const [a2hsDismissed, setA2hsDismissed] = usePersist("logit_v1_a2hs", false); // home-screen hint
  const [healthToast,  setHealthToast]  = useState(null);  // transient "Health synced" banner
  const [backupInfo,   setBackupInfo]   = usePersist(BACKUP_KEY, { since: todayISO() }); // {at, since, snooze}
  const [live,         setLive]         = useState(readLive);   // unfinished workout, if any (#v4.12.0)
  const [resuming,     setResuming]     = useState(null);       // the one being picked up again
  const [askLive,      setAskLive]      = useState(null);       // id wanted while another is unfinished
  const [undo,         setUndo]         = useState(null);       // last deleted session, briefly
  const [saveFailed,   setSaveFailed]   = useState(false);
  const sessionsRef = useRef([]);  // latest sessions/deletions for the hash handler
  const deletedRef  = useRef([]);
  const [showTour, setShowTour] = useState(false);  // first-run guided tour
  const [, forceRender] = useState(0);
  const [incomingWk,  setIncomingWk]  = useState(null);   // shared workout awaiting confirm (#9)
  const [incomingErr, setIncomingErr] = useState(false);
  const [updateAvail, setUpdateAvail] = useState(false);  // newer build deployed (refresh banner)
  const buildRef = useRef(null);  // this app's build id
  const seenRef  = useRef(null);  // newest build we've already surfaced (avoids re-nagging)
  // All workouts = built-ins + customs, minus any the user has deleted/hidden
  const ALLWK = (() => {
    const merged = {...WORKOUTS, ...customWorkouts};
    hiddenWorkouts.forEach(id => { delete merged[id]; });
    return merged;
  })();

  // Resolve theme: in auto mode, follow the OS (iPhone) dark-mode setting
  const prefersDark = typeof window !== "undefined" && window.matchMedia
    && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = themeMode === "dark" || (themeMode === "auto" && prefersDark);

  // Onboarding (#1): only for a genuinely fresh install. Anyone who already has
  // data (sessions, workouts, weights, or a profile) is treated as onboarded and
  // never sees it — and gets stamped so it can't appear later.
  const hasData = userSessions.length > 0 || Object.keys(customWorkouts).length > 0
    || bodyWeights.length > 0 || Object.keys(profile).length > 0;
  const showOnboarding = !onboarded && !hasData;
  useEffect(() => { if (!onboarded && hasData) setOnboarded(true); }, []);

  /* Re-apply the health archive on launch (#v4.7.0). Measured readings are the
     one thing the app cannot work out for itself, so once an import has put
     them in the archive they are re-applied every time the app opens: a schema
     bump, a cleared series or a later build that reads the archive differently
     can no longer leave VO2 max and resting heart rate blank.

     Idempotent by construction — mergeSeries is keyed by date — and it writes
     only when something is actually missing, so a normal launch is a no-op. */
  useEffect(() => {
    const A = healthArchive;
    if (!A || !A.s) return;
    const SERIES_KEYS = ["vo2", "restingHR", "basal", "active"];
    const arc = {};
    SERIES_KEYS.forEach(k => { arc[k] = unpackSeries(A.s[k]); });
    if (SERIES_KEYS.some(k => arc[k].length)) {
      setHealthSeries(p => {
        const out = { ...(p || {}) };
        let same = !!p;
        SERIES_KEYS.forEach(k => {
          out[k] = mergeSeries(p && p[k], arc[k]);
          if (!p || (p[k] || []).length !== out[k].length) same = false;
        });
        return same ? p : out;
      });
    }
    const arcW = unpackSeries(A.s.weight);
    if (arcW.length) {
      setBodyWeights(p => {
        const byDate = {};
        (p || []).forEach(w => { if (w && w.date) byDate[w.date] = w; });
        let added = 0;
        // A weigh-in typed by hand still wins for its day.
        arcW.forEach(w => { if (!byDate[w.date]) { byDate[w.date] = { date: w.date, weight: w.v }; added++; } });
        return added ? Object.keys(byDate).sort().map(d => byDate[d]) : p;
      });
    }
  }, []);

  // "Add to Home Screen" hint (polish): iOS Safari, not already installed, not dismissed.
  const isIOS = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent || "");
  const isStandalone = (typeof navigator !== "undefined" && navigator.standalone === true)
    || (typeof window !== "undefined" && window.matchMedia
        && window.matchMedia("(display-mode: standalone)").matches);
  const showA2HS = isIOS && !isStandalone && !a2hsDismissed && !showOnboarding && !activeWkId;

  // Apply theme synchronously before paint so colours are correct on first render
  applyTheme(isDark, scheme);
  setDistUnit(profile.distUnit);      // km | mi (#v4.11.0)
  setMobilityWorkouts(ALLWK);         // Mobility & Core folder → mobility (#v4.24.1)
  useEffect(() => { recordGoals(getGoals(profile)); },
    [JSON.stringify(getGoals(profile))]);                               // (#v4.15.0)
  useEffect(() => { applyTheme(isDark, scheme); forceRender(n => n + 1); }, [isDark, scheme]);

  // Offline support (#4): register the service worker once. After the first
  // online load it caches the app shell + libraries, so the app boots with no
  // network. Silently no-ops where service workers aren't supported.
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }, []);

  // Incoming shared workout (#9): read ?w= / #w= once on load, then strip it so a
  // refresh doesn't re-prompt. A valid code opens an "add this workout?" sheet.
  useEffect(() => {
    try {
      const src = (location.hash || "") + "&" + (location.search || "");
      const m = src.match(/[#?&]w=([^&]+)/);
      if (!m) return;
      try {
        const clean = location.pathname
          + (location.search ? location.search.replace(/([?&])w=[^&]+/, "$1").replace(/[?&]$/, "") : "");
        history.replaceState(null, "", clean);
      } catch (e) {}
      const decoded = decodeWorkout(decodeURIComponent(m[1]));
      if (decoded) setIncomingWk(decoded); else setIncomingErr(true);
    } catch (e) {}
  }, []);

  // Apple Health history (#11): a Cadence health-history JSON picked from
  // Settings -> Import from Apple Health. Merges by stable id, so re-importing
  // updates rather than duplicates and a deleted entry stays deleted.
  sessionsRef.current = userSessions;
  deletedRef.current  = deletedIds;
  function applyHealthSync(payload, via) {
    const p = parseHealthSyncPayload(payload);
    if (!p) { setHealthToast({ error: true, text: "Couldn't read that Health data" }); return false; }
    const incoming = healthSyncToSessions(p);
    const r = mergeHealthSessions(sessionsRef.current, incoming, deletedRef.current);
    if (r.added || r.updated) setUserSessions(r.sessions);
    const wk = incoming.filter(s => s.type !== "stats").length;
    const bits = [];
    if (p.multi) {
      bits.push(r.added.toLocaleString() + " added");
      if (r.updated) bits.push(r.updated.toLocaleString() + " updated");
      bits.push(p.days.length.toLocaleString() + " days");
      if (wk) bits.push(wk.toLocaleString() + " workouts");
    } else {
      if (wk) bits.push(wk + " workout" + (wk === 1 ? "" : "s"));
      if (p.steps) bits.push(p.steps.toLocaleString() + " steps");
      if (p.sleepMin) bits.push(Math.floor(p.sleepMin / 60) + "h " + pad2(p.sleepMin % 60) + "m sleep");
    }
    setHealthToast({ text: (p.multi ? "Health history imported" : "Health synced")
      + (bits.length ? " · " + bits.join(" · ") : "")
      + (r.added || r.updated ? "" : " (nothing new)") });
    haptic([10, 30, 12]);
    return true;
  }
  useEffect(() => {
    if (!healthToast) return;
    const t = setTimeout(() => setHealthToast(null), healthToast.error ? 5000 : 4000);
    return () => clearTimeout(t);
  }, [healthToast]);
  function importHealthFromFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => applyHealthSync(String(e.target.result || ""), "file");
    reader.onerror = () => setHealthToast({ error: true, text: "Couldn’t read that file" });
    reader.readAsText(file);
  }

  // Update banner: read this app's build id, then quietly check for a newer one
  // (on resume + every few minutes). If the deployed index.html has a different
  // build, offer a one-tap refresh. No version numbers to maintain — the build
  // id is a content hash stamped at generation time.
  useEffect(() => {
    try {
      const meta = document.querySelector('meta[name="cadence-build"]');
      buildRef.current = meta ? meta.getAttribute("content") : null;
    } catch (e) {}
    if (!buildRef.current) return;  // older deploy without a marker — skip
    let timer;
    const check = async () => {
      try {
        const res = await fetch("./index.html", { cache: "no-store" });
        if (!res.ok) return;
        const text = await res.text();
        const m = text.match(/name="cadence-build"\s+content="([^"]+)"/);
        const latest = m ? m[1] : null;
        if (latest && latest !== buildRef.current && latest !== seenRef.current) {
          seenRef.current = latest;
          setUpdateAvail(true);
        }
      } catch (e) {}
    };
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    const t0 = setTimeout(check, 8000);            // shortly after load
    timer = setInterval(check, 5 * 60 * 1000);     // and every 5 min while open
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(t0); clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  // React live to OS theme changes while in auto mode
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => { if (themeMode === "auto") forceRender(n => n + 1); };
    mq.addEventListener ? mq.addEventListener("change", handler) : mq.addListener(handler);
    return () => { mq.removeEventListener ? mq.removeEventListener("change", handler) : mq.removeListener(handler); };
  }, [themeMode]);

  // Merge baked data with live-logged sessions, deduping any localStorage
  // copies of the baked USER_LOGGED entries (same date + type + label)
  const liveOnly = userSessions.filter(u =>
    !USER_LOGGED.some(b => b.date === u.date && b.type === u.type && b.label === u.label)
  );
  const allSessions = [...HEALTH_SESSIONS, ...USER_LOGGED, ...liveOnly]
    .filter(s => !deletedIds.includes(s.id))   // honour deletions of baked OR live sessions
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  // Told by storeJSON whenever a write fails, or later goes through
  useEffect(() => {
    const on = () => setSaveFailed(Object.keys(UNSAVED).length > 0);
    on();
    window.addEventListener("cadence-save", on);
    return () => window.removeEventListener("cadence-save", on);
  }, []);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(t);
  }, [undo]);
  function doBackup() {
    const next = { since: (backupInfo && backupInfo.since) || todayISO(), at: todayISO() };
    setBackupInfo(next);
    downloadBackup({ [BACKUP_KEY]: next });
  }
  const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return localISO(d); };
  const backupDue = userSessions.length > 0 && !!backupInfo
    && (backupInfo.at || backupInfo.since || todayISO()) <= daysAgo(30)
    && !(backupInfo.snooze && backupInfo.snooze > todayISO());

  // Start a workout, unless one is waiting to be finished
  function startWorkout(id) {
    const d = readLive();
    if (d) { setLive(d); setAskLive(id); return; }
    setResuming(null); setActiveWkId(id);
  }
  function resumeWorkout() {
    const d = readLive();
    setAskLive(null); setLive(d);
    if (d) { haptic(10); setResuming(d); setActiveWkId(d.workoutId); }
  }
  function discardLive(thenStart) {
    clearLive(); setLive(null); setAskLive(null); setResuming(null);
    if (thenStart) setActiveWkId(thenStart);
  }
  function finishWorkout(log) {
    haptic([10, 40, 18]);
    clearLive(); setLive(null); setResuming(null);
    setUserSessions(s => [...s, log]);
    setActiveWkId(null);
    setTab("home");
  }
  function addSession(s)     { haptic(12); setUserSessions(p => [...p, stampExercises(s, ALLWK)]); }
  function deleteSession(id) {
    haptic(20);
    const at = userSessions.findIndex(x => x.id === id);
    const gone = at >= 0 ? userSessions[at] : allSessions.find(x => x.id === id);
    if (gone) setUndo({ s: gone, at, listed: deletedIds.includes(id) });
    setUserSessions(p => p.filter(x => x.id !== id));   // remove if it's a live entry
    setDeletedIds(p => p.includes(id) ? p : [...p, id]); // also suppress baked entries
  }
  function undoDelete() {
    if (!undo) return;
    haptic(12);
    const { s, at, listed } = undo;
    if (!listed) setDeletedIds(p => p.filter(x => x !== s.id));
    if (at >= 0) setUserSessions(p => p.some(x => x.id === s.id) ? p
      : [...p.slice(0, at), s, ...p.slice(at)]);
    setUndo(null);
  }
  function editSession(updated) {
    // a hand-edited Health import becomes the user's own — later syncs leave it alone
    if (updated && updated.source === "health") updated = { ...updated, source: "manual" };
    // baked sessions (USER_LOGGED / HEALTH_SESSIONS) are copied into userSessions on edit
    setUserSessions(p => {
      const exists = p.some(x => x.id === updated.id);
      return exists ? p.map(x => x.id === updated.id ? updated : x) : [...p, updated];
    });
  }
  function addWorkout(w)     { haptic(12); setCustomWorkouts(p => ({...p, [w.id]: w})); }
  function deleteWorkout(id) {
    haptic(20);
    if (WORKOUTS[id]) {
      // built-in: hide it (recoverable via restore) rather than mutate baked data
      setHiddenWorkouts(h => h.includes(id) ? h : [...h, id]);
    } else {
      // custom: remove entirely
      setCustomWorkouts(p => { const n = {...p}; delete n[id]; return n; });
    }
  }
  function restoreWorkouts() { haptic(12); setHiddenWorkouts([]); }
  // Bulk import from a Health/CSV file — either merge with or replace existing logged data
  function importSessions(newOnes, mode, series, splits) {
    haptic([10, 30, 12]);
    if (splits && Object.keys(splits).length) setKmSplits(p => ({ ...(p || {}), ...splits }));
    // Measured readings from the export (#v45): VO2 max and resting heart rate
    // the Watch actually recorded, plus real weigh-ins. These beat anything the
    // app could estimate, so they replace the estimate wherever they exist.
    if (series) {
      if (["vo2", "restingHR", "basal", "active"].some(k => series[k] && series[k].length)) {
        setHealthSeries(p => ({
          ...(p || {}),
          vo2:       mergeSeries(p && p.vo2, series.vo2),
          restingHR: mergeSeries(p && p.restingHR, series.restingHR),
          basal:     mergeSeries(p && p.basal, series.basal),     // daily resting kcal (#v4.19.1)
          active:    mergeSeries(p && p.active, series.active),   // daily active kcal
        }));
      }
      /* Keep every reading this import could see, merged with whatever earlier
         imports left, so the app can re-apply them on its own from now on.
         Weight goes in too: the archive is the record of what was READ, while
         bodyWeights is what is SHOWN, where a hand-typed weigh-in wins. */
      setHealthArchive(p => {
        const out = { v: 1, at: todayISO(), keys: healthRecordKeys(), s: {} };
        healthRecordKeys().forEach(k => {
          out.s[k] = packSeries(mergeSeries(
            unpackSeries(p && p.s && p.s[k]), series[k]));
        });
        return out;
      });
      if (series.weight && series.weight.length) {
        setBodyWeights(p => {
          const byDate = {};
          (p || []).forEach(w => { if (w && w.date) byDate[w.date] = w; });
          // a weigh-in typed by hand wins over the imported one for that day
          series.weight.forEach(w => { if (!byDate[w.date]) byDate[w.date] = { date: w.date, weight: w.v }; });
          return Object.keys(byDate).sort().map(d => byDate[d]);
        });
      }
    }
    /* A receipt of what actually landed (#v4.8.1). "3,924 workouts found"
       is not the same as "3,924 added": dedupe collapses copies you already
       had. Reporting only the first number is how an import can look like it
       worked while changing nothing. */
    const receipt = { found: newOnes.length, added: 0, collapsed: 0, kinds: {}, readings: {} };
    if (series) {
      healthRecordKeys().forEach(k => {
        const n = (series[k] || []).length;
        if (n) receipt.readings[k] = n;
      });
    }
    newOnes.forEach(s2 => { const k = actCfg(s2).label; receipt.kinds[k] = (receipt.kinds[k] || 0) + 1; });
    const before = sessionsRef.current || userSessions || [];
    if (mode === "replace") {
      const out = cleanSessions(newOnes);
      receipt.added = out.length;
      receipt.collapsed = newOnes.length - out.length;
      setUserSessions(out);
    } else {
      // Clean the COMBINED list, not just the incoming one: that collapses
      // copies already in the store from an earlier import, and drops the
      // hand-logged version of anything Health now covers.
      const out = cleanSessions([...before, ...newOnes]);
      receipt.added = out.length - before.length;
      receipt.collapsed = newOnes.length - receipt.added;
      setUserSessions(out);
    }
    return receipt;
  }
  // Wipe all of THIS user's data on this device (sessions, custom workouts,
  // body weights, hidden/deleted lists, profile). Does not touch other users.
  function resetAllData() {
    haptic([12, 40, 18]);
    setUserSessions([]);
    setDeletedIds([]);
    setCustomWorkouts({});
    setHiddenWorkouts([]);
    setBodyWeights([]);
    setProfile({});
  }

  const dev = useDevice();
  // Phone keeps the familiar 430px column; tablets get a roomier one, and landscape
  // widens further so the extra space is used rather than left as empty margins.
  const shellMax = dev.tablet ? (dev.landscape ? 900 : 740) : (dev.landscape ? 820 : 430);

  return (
    <div style={{width:"100%",maxWidth:shellMax,margin:"0 auto",
      height:"100dvh",background:C.canvas,
      display:"flex",flexDirection:"column",
      fontFamily:FONT.ui,color:C.ink,overflow:"hidden",
      paddingLeft:"env(safe-area-inset-left)",
      paddingRight:"env(safe-area-inset-right)",
      boxSizing:"border-box",
      transition:"background 0.3s",
      WebkitFontSmoothing:"antialiased",MozOsxFontSmoothing:"grayscale"}}>
      <GS />

      {healthToast && (
        <div style={{position:"fixed",top:0,left:0,right:0,zIndex:351,
          display:"flex",justifyContent:"center",pointerEvents:"none"}}>
          <div onClick={() => setHealthToast(null)}
            style={{maxWidth:shellMax,width:"100%",margin:"8px 12px",pointerEvents:"auto",
            background:healthToast.error ? "#8A3B2B" : C.sageDark,color:C.white,borderRadius:13,
            padding:"11px 15px",display:"flex",alignItems:"center",gap:10,
            boxShadow:"0 6px 20px rgba(0,0,0,0.22)",cursor:"pointer",
            paddingTop:"calc(11px + env(safe-area-inset-top))"}}>
            <Ic n="heart" sz={15} col={C.white} />
            <span style={{fontSize:13,fontWeight:600,lineHeight:1.3,flex:1}}>{healthToast.text}</span>
          </div>
        </div>
      )}
      {updateAvail && (
        <div style={{position:"fixed",top:0,left:0,right:0,zIndex:350,
          display:"flex",justifyContent:"center",pointerEvents:"none"}}>
          <div style={{maxWidth:shellMax,width:"100%",margin:"8px 12px",pointerEvents:"auto",
            background:C.sageDark,color:C.white,borderRadius:13,
            padding:"10px 12px 10px 15px",display:"flex",alignItems:"center",
            justifyContent:"space-between",gap:10,
            boxShadow:"0 6px 20px rgba(0,0,0,0.22)",
            paddingTop:"calc(10px + env(safe-area-inset-top))"}}>
            <span style={{fontSize:13,fontWeight:600,lineHeight:1.3}}>
              New version available
            </span>
            <div style={{display:"flex",alignItems:"center",gap:6,flexShrink:0}}>
              <button onClick={() => location.reload()}
                style={{background:C.white,color:C.sageDark,border:"none",borderRadius:9,
                  padding:"7px 14px",fontSize:13,fontWeight:700,cursor:"pointer",
                  fontFamily:FONT.ui}}>
                Refresh
              </button>
              <button onClick={() => setUpdateAvail(false)} aria-label="Dismiss"
                style={{background:"transparent",border:"none",color:C.white,opacity:0.8,
                  cursor:"pointer",fontSize:17,lineHeight:1,padding:"4px 6px"}}>
                {"\u00D7"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showOnboarding && (
        <Onboarding scheme={scheme} setScheme={setScheme}
          onDone={(patch, wantsTour) => {
            setProfile(p => ({ ...p, ...patch }));
            if (patch.weightKg) setBodyWeights(bw => [...bw, { date: todayISO(), weight: patch.weightKg }]);
            setOnboarded(true);
            if (wantsTour) { setTab("home"); setShowTour(true); }
          }} />
      )}
      {showTour && (
        <Tutorial firstName={profile.firstName} setTab={setTab} onClose={() => setShowTour(false)} />
      )}

      {/* Shared-workout import prompt (#9) */}
      <Sheet open={!!incomingWk} onClose={() => setIncomingWk(null)} title="Add shared workout?">
        {incomingWk && (
          <div>
            <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:14}}>
              <div style={{width:46,height:46,borderRadius:13,flexShrink:0,
                background:ACT_ICON_COL[workoutIconKind(incomingWk)] + "1A",
                display:"flex",alignItems:"center",justifyContent:"center"}}>
                <ActIcon kind={workoutIconKind(incomingWk)} sz={22} />
              </div>
              <div>
                <div style={{fontFamily:FONT.display,fontSize:20,color:C.ink,lineHeight:1.1}}>
                  {incomingWk.label}
                </div>
                <div style={{fontSize:12,color:C.inkMuted,marginTop:3}}>
                  {incomingWk.cardio
                    ? (incomingWk.steps || []).length + " steps \u00B7 "
                      + (incomingWk.cardio === "cycle" ? "ride" : incomingWk.cardio)
                    : (incomingWk.sections || []).reduce((a, s) => a + s.exercises.length, 0) + " exercises"
                      + " \u00B7 " + (incomingWk.sections || []).length
                      + " section" + ((incomingWk.sections || []).length === 1 ? "" : "s")}
                </div>
              </div>
            </div>
            <div style={{fontSize:12,color:C.inkMid,lineHeight:1.6,marginBottom:16}}>
              Someone shared this workout with you. Add it to your workouts? It'll appear under
              its folder on the Train screen — you can edit or remove it anytime.
            </div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={() => setIncomingWk(null)}
                style={{flex:1,padding:"13px 0",cursor:"pointer",borderRadius:12,
                  fontFamily:FONT.ui,fontSize:13,fontWeight:600,background:C.surfaceAlt,
                  color:C.inkMid,border:"1.5px solid " + C.line}}>
                Not now
              </button>
              <button onClick={() => { addWorkout(incomingWk); setIncomingWk(null); setTab("train"); }}
                style={{flex:1,padding:"13px 0",border:"none",cursor:"pointer",borderRadius:12,
                  fontFamily:FONT.ui,fontSize:13,fontWeight:700,background:C.sage,color:C.white,
                  boxShadow:"0 2px 8px " + C.sage + "55"}}>
                Add workout
              </button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={incomingErr} onClose={() => setIncomingErr(false)} title="Couldn't read that link">
        <div style={{fontSize:13,color:C.inkMid,lineHeight:1.6,marginBottom:16}}>
          That share link looks incomplete or was damaged in transit. Ask the sender to share
          it again, or to send the raw workout code instead.
        </div>
        <button onClick={() => setIncomingErr(false)}
          style={{width:"100%",padding:"13px 0",border:"none",cursor:"pointer",borderRadius:12,
            fontFamily:FONT.ui,fontSize:13,fontWeight:700,background:C.sage,color:C.white}}>
          OK
        </button>
      </Sheet>

      {/* Unfinished workout in the way of a new one, or about to be thrown away (#v4.12.0) */}
      <Sheet open={!!askLive && !!live} onClose={() => setAskLive(null)}
        title={askLive === "discard" ? "Discard this workout?" : "You have an unfinished workout"}>
        {live && (
          <div>
            <div style={{fontSize:13,color:C.inkMid,lineHeight:1.6,marginBottom:16}}>
              <strong>{live.wk.label}</strong>, started {fmtDate(live.date || todayISO())}, has{" "}
              {Object.values(live.state.checked || {}).filter(Boolean).length} sets ticked that
              haven't been logged. {askLive === "discard" ? "Discarding" : "Starting another workout"} deletes them.
            </div>
            <Btn label="Resume it" primary full onClick={resumeWorkout} />
            <Btn label={askLive === "discard" ? "Discard it" : "Discard it and start the new one"} full
              style={{marginTop:9}}
              onClick={() => discardLive(askLive === "discard" ? null : askLive)} />
          </div>
        )}
      </Sheet>

      {undo && (
        <div style={{position:"fixed",left:0,right:0,zIndex:360,
          bottom:"calc(" + (saveFailed || live || backupDue ? 146 : 72) + "px + env(safe-area-inset-bottom,0px))",
          display:"flex",justifyContent:"center",pointerEvents:"none"}}>
          <div role="status" style={{maxWidth:400,width:"100%",margin:"0 16px",pointerEvents:"auto",
            background:"#1F2A22",color:"#FFFFFF",borderRadius:13,padding:"8px 8px 8px 15px",
            display:"flex",alignItems:"center",gap:10,boxShadow:"0 6px 22px rgba(0,0,0,0.35)"}}>
            <span style={{flex:1,minWidth:0,fontSize:13,overflow:"hidden",textOverflow:"ellipsis",
              whiteSpace:"nowrap"}}>Deleted {sessLabel(undo.s)}</span>
            <button onClick={undoDelete} style={{background:"rgba(255,255,255,0.16)",border:"none",
              borderRadius:9,color:"#FFFFFF",fontFamily:FONT.ui,fontSize:13,fontWeight:700,
              padding:"10px 16px",cursor:"pointer"}}>Undo</button>
          </div>
        </div>
      )}

      {activeWkId ? (
        <WorkoutScreen
          workoutId={activeWkId}
          onFinish={finishWorkout}
          onBack={() => { setActiveWkId(null); setResuming(null); setLive(readLive()); }}
          wks={ALLWK}
          live={resuming}
          history={allSessions}
          onSaveAsNew={addWorkout} />
      ) : (
        <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
          <div style={{flex:1,overflowY:"auto",overscrollBehavior:"contain"}}>
            {tab === "home" && (
              <HomeScreen
                sessions={allSessions}
                onAddSession={addSession}
                onDeleteSession={deleteSession}
                onEditSession={editSession}
                onStart={startWorkout}
                onAddWorkout={addWorkout}
                profile={profile}
                wks={ALLWK} />
            )}
            {tab === "train" && (
              <TrainScreen onStart={startWorkout} sessions={allSessions} onAddWorkout={addWorkout} onDeleteWorkout={deleteWorkout} wks={ALLWK} hiddenCount={hiddenWorkouts.length} onRestore={restoreWorkouts} onLogSession={addSession} hiddenWorkouts={hiddenWorkouts} onAddFromLibrary={(id) => setHiddenWorkouts(h => h.filter(x => x !== id))} />
            )}
            {tab === "stats" && (
              <StatsScreen sessions={allSessions} bodyWeights={bodyWeights} setBodyWeights={setBodyWeights} profile={profile} setProfile={setProfile} wks={ALLWK} firstUse={firstUse} healthSeries={healthSeries} kmSplits={kmSplits} />
            )}
            {tab === "settings" && (
              <SettingsScreen
                profile={profile} setProfile={setProfile}
                themeMode={themeMode} setThemeMode={setThemeMode}
                scheme={scheme} setScheme={setScheme}
                liveSessions={userSessions} customWorkouts={customWorkouts}
                bodyWeights={bodyWeights} allSessions={allSessions}
                onImport={importSessions} onResetAll={resetAllData}
               
                healthArchive={healthArchive}
                lastBackup={backupInfo && backupInfo.at} onBackup={doBackup}
                onHealthFile={importHealthFromFile} />
            )}
          </div>
          {/* One notice at a time, most urgent first (#v4.12.0) */}
          {(() => {
            const n = saveFailed ? { col: C.terracotta, icon: "note", title: "Your last change couldn't be saved",
                body: "This phone's storage for Cadence may be full. Back up now so nothing is lost.",
                go: "Back up", onGo: doBackup }
              : live ? { col: C.sage, icon: "dumbbell", title: "Unfinished: " + live.wk.label,
                body: Object.values(live.state.checked || {}).filter(Boolean).length + " sets done \u00B7 "
                  + fmtDate(live.date || todayISO()),
                go: "Resume", onGo: resumeWorkout, no: "Discard", onNo: () => setAskLive("discard") }
              : backupDue ? { col: C.gold, icon: "note",
                title: backupInfo.at ? "Last backup: " + fmtDate(backupInfo.at) : "Time for a backup",
                body: "Your history lives only on this phone.",
                go: "Back up", onGo: doBackup,
                no: "Later", onNo: () => setBackupInfo(p => ({ ...p, snooze: daysAgo(-7) })) }
              : null;
            if (!n) return null;
            const btn = { border: "none", borderRadius: 100, cursor: "pointer", fontFamily: FONT.ui,
              fontSize: 12, fontWeight: 700, padding: "9px 13px", flexShrink: 0 };
            return (
              <div role="status" style={{display:"flex",alignItems:"center",gap:9,flexShrink:0,
                background:C.surface,borderTop:"1px solid " + C.lineSoft,
                borderLeft:"3px solid " + n.col,padding:"9px 12px 9px 13px"}}>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:13,fontWeight:700,color:C.ink,lineHeight:1.25,overflow:"hidden",
                    textOverflow:"ellipsis",whiteSpace:saveFailed ? "normal" : "nowrap"}}>{n.title}</div>
                  <div style={{fontSize:11,color:C.inkSoft,marginTop:2,lineHeight:1.35}}>{n.body}</div>
                </div>
                {n.no && <button onClick={n.onNo} style={{...btn,background:"transparent",color:C.inkMid}}>{n.no}</button>}
                <button onClick={n.onGo} style={{...btn,background:C.sageDark,
                  color:isDark ? "#12160F" : "#FFFFFF"}}>{n.go}</button>
              </div>
            );
          })()}
          <NavBar tab={tab} setTab={setTab} compact={dev.compactH} />
        </div>
      )}

      {showA2HS && (
        <div style={{position:"fixed",left:0,right:0,zIndex:140,
          bottom:"calc(58px + max(calc(env(safe-area-inset-bottom,0px) - 14px), 4px))",
          display:"flex",justifyContent:"center",pointerEvents:"none"}}>
          <div style={{maxWidth:shellMax,width:"100%",margin:"0 12px",pointerEvents:"auto",
            background:C.surface,border:"1px solid " + C.line,borderRadius:13,
            padding:"11px 12px 11px 14px",display:"flex",alignItems:"center",gap:11,
            boxShadow:"0 6px 22px " + C.shadow}}>
            <Ic n="share" sz={18} col={C.sage} />
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontSize:13,fontWeight:600,color:C.ink,lineHeight:1.25}}>
                Add Cadence to your Home Screen
              </div>
              <div style={{fontSize:11,color:C.inkMuted,marginTop:2,lineHeight:1.35}}>
                Tap Share, then “Add to Home Screen” for the full-screen app.
              </div>
            </div>
            <button onClick={() => setA2hsDismissed(true)} aria-label="Dismiss"
              style={{background:"transparent",border:"none",color:C.inkMuted,
                cursor:"pointer",fontSize:17,lineHeight:1,padding:"4px 6px",flexShrink:0}}>
              {"\u00D7"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
