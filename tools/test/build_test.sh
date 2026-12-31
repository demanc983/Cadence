#!/usr/bin/env bash
# Builds test copies of the app into tools/test/out/ (git-ignored):
#   app.html + app.js  — the real page with a development React bundle, for ui.py
#   lib.cjs            — the app's internals as a Node module, for unit.cjs
# Needs esbuild and react/react-dom 18+ on NODE_PATH (npm i -g react react-dom).
set -e
cd "$(dirname "$0")"; ROOT=../..; OUT=out; mkdir -p $OUT
ESB=${ESBUILD:-$(command -v esbuild || echo /opt/npm-tools/node_modules/@esbuild/linux-x64/bin/esbuild)}
export NODE_PATH=${NODE_PATH:-$(npm root -g)}
cp $ROOT/fitness_app.tsx $OUT/app.tsx
cat >> $OUT/app.tsx <<'X'
export { normExercise, bestExerciseName, setDistUnit, distText, distIn, distNum, exKind, fmtTarget,
  targetString, kindFields, fixTarget, fixBuiltIns, MIGRATIONS, SCHEMA_VERSION, goalStreak, getGoals,
  goalsForWeek, parseRepsNum, sessionExercises, buildWkSections, WORKOUTS, APP_VERSION, parseHealthXMLStreamed, parseWorkoutText, screenshotSession, mergeParsed, setMobilityWorkouts, actCfg, ACT, goalCounts, recordGoals, readGoalHist, weekStartISO, todayISO };
X
echo "import {createRoot} from 'react-dom/client';import App from './app.tsx';createRoot(document.getElementById('root')).render(<App/>);" > $OUT/main.tsx
$ESB $OUT/main.tsx --bundle --jsx=automatic --define:process.env.NODE_ENV='"development"' --outfile=$OUT/app.js --log-level=error
$ESB $OUT/app.tsx --bundle --jsx=automatic --format=cjs --platform=node --outfile=$OUT/lib.cjs --log-level=error
python3 - <<'X'
import re
h=open('../../index.html').read()
h=re.sub(r'<script crossorigin.*?</script>|<script src="https://unpkg.*?</script>','',h)
m=re.search(r'<script (?:type="text/babel"|id="cadence-app")[^>]*>.*?</script>',h,re.S)
h=h[:m.start()]+'<script src="app.js"></script>'+h[m.end():]
h=re.sub(r'<link rel="(preconnect|manifest|icon|apple|stylesheet).*?>','',h)
open('out/app.html','w').write(h)
X
echo "built tools/test/out (app.html, lib.cjs)"
