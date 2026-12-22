#!/usr/bin/env python3
"""Rebuild Cadence index.html from fitness_app.tsx.

Usage (from the repo root):
    python3 tools/build.py fitness_app.tsx index.html index.html            # compiled (default)
    python3 tools/build.py fitness_app.tsx index.html index.html --babel    # old in-browser mode

The current index.html is its own template: everything outside the app code
(head tags, boot screen, error handler, React tags) is kept, the app code is
replaced from fitness_app.tsx, and the build id is re-stamped.

Compiled mode (v4.15.0): the JSX is turned into plain JavaScript here with
esbuild, so the phone runs the app straight away. No 3 MB Babel download and
no compile on every launch. Needs an esbuild binary (found on PATH, in
$ESBUILD, or in the usual global npm folders). If there isn't one, the build
stops and says so; --babel builds the old way, where the phone compiles the
JSX itself with Babel standalone, which still works but loads more slowly.
"""
import sys, re, hashlib, os, shutil, subprocess, glob

args = [a for a in sys.argv[1:] if not a.startswith("--")]
BABEL = "--babel" in sys.argv
tsx_path, tpl_path, out_path = args
tpl = open(tpl_path).read(); tsx = open(tsx_path).read()

BABEL_TAG = '  <script src="https://unpkg.com/@babel/standalone@7.26.4/babel.min.js"></script>\n'
REACT_DOM = 'react-dom.production.min.js"></script>\n'
TAIL = ('const _root = ReactDOM.createRoot(document.getElementById("root"));\n'
        '_root.render(<App />);\n'
        'const _boot = document.getElementById("boot");\n'
        'if (_boot) _boot.remove();\n')

# The app's script block, in either of the two forms this script writes
m = re.search(r'[ \t]*<script (?:type="text/babel"[^>]*|id="cadence-app"[^>]*)>.*?</script>\n?', tpl, re.S)
assert m, "app script block not found in template"
head, foot = tpl[:m.start()], tpl[m.end():]
head = head.replace(BABEL_TAG, "")
head = re.sub(r'<!-- React 18[^>]*-->', "<!-- React 18 -->", head)

body = tsx
body = body.replace('import { useState, useEffect, useRef } from "react";',
                    'const { useState, useEffect, useRef } = React;', 1)
body = body.replace('export default function App() {', 'function App() {', 1)
src = body.rstrip("\n") + "\n" + TAIL
bid = hashlib.sha1(body.encode("utf-8")).hexdigest()[:10]

def find_esbuild():
    cands = [os.environ.get("ESBUILD"), shutil.which("esbuild"),
             "/opt/npm-tools/node_modules/@esbuild/linux-x64/bin/esbuild"]
    try:
        root = subprocess.run(["npm", "root", "-g"], capture_output=True, text=True).stdout.strip()
        cands += glob.glob(os.path.join(root, "**/@esbuild/*/bin/esbuild"), recursive=True)
        cands += glob.glob(os.path.join(root, "esbuild/bin/esbuild"))
    except Exception:
        pass
    for c in cands:
        if c and os.path.isfile(c) and os.access(c, os.X_OK):
            return c
    return None

if BABEL:
    head = head.replace(REACT_DOM, REACT_DOM + BABEL_TAG, 1)
    head = head.replace("<!-- React 18 -->", "<!-- React 18 + Babel (in-browser JSX compile) -->")
    block = ('  <script type="text/babel" data-presets="react">\n//<![CDATA[\n'
             + src + "//]]>\n  </script>\n")
else:
    esb = find_esbuild()
    if not esb:
        sys.exit("No esbuild found. Install it, set $ESBUILD, or rebuild with --babel.")
    r = subprocess.run([esb, "--loader=tsx", "--jsx=transform",
                        "--jsx-factory=React.createElement", "--jsx-fragment=React.Fragment",
                        "--target=safari15", "--charset=utf8", "--legal-comments=none",
                        "--minify-whitespace", "--minify-syntax", "--log-level=error"],
                       input=src, capture_output=True, text=True)
    if r.returncode:
        sys.exit("esbuild failed:\n" + r.stderr)
    js = r.stdout.replace("</script", "<\\/script")
    block = ('  <script id="cadence-app" data-build="compiled">\n' + js.rstrip("\n") + "\n  </script>\n")

html = head + block + foot
html = re.sub(r'(name="cadence-build" content=")[^"]*(")', r'\g<1>' + bid + r'\g<2>', html)
n = 5 if BABEL else 4
assert html.count("<script") == n, "script open tags: %d" % html.count("<script")
assert html.count("</script>") == n, "script close tags: %d" % html.count("</script>")
assert ("@babel/standalone@7.26.4" in html) == BABEL, "Babel tag wrong for this mode"
assert "addEventListener" in html, "error handler missing"
assert "export default" not in html, "export default leaked"
assert "react-dom.production.min.js" in html, "React tags missing"
open(out_path, "w").write(html)
print("OK  wrote %s  (%s, %d script tags, error handler intact, build %s, %d KB)"
      % (out_path, "Babel in browser" if BABEL else "precompiled", n, bid, len(html.encode()) // 1024))
