#!/usr/bin/env python3
"""Rebuild Cadence index.html from fitness_app.tsx.

Usage (from the repo root):
    python3 tools/build.py fitness_app.tsx index.html index.html

The current index.html is its own template: everything outside the app code
(boot screen, error handler, Babel pin, head tags) is kept, the app code is
replaced with fitness_app.tsx, and the build id is re-stamped.
"""
import sys, re, hashlib
tsx_path, tpl_path, out_path = sys.argv[1], sys.argv[2], sys.argv[3]
tpl = open(tpl_path).read(); tsx = open(tsx_path).read()
CDATA = "//<![CDATA[\n"
MARK  = 'const _root = ReactDOM.createRoot(document.getElementById("root"));'
i = tpl.index(CDATA) + len(CDATA); j = tpl.index(MARK)
prefix, suffix = tpl[:i], tpl[j:]
body = tsx
body = body.replace('import { useState, useEffect, useRef } from "react";',
                    'const { useState, useEffect, useRef } = React;', 1)
body = body.replace('export default function App() {', 'function App() {', 1)
html = prefix + body.rstrip("\n") + "\n" + suffix
bid = hashlib.sha1(body.encode("utf-8")).hexdigest()[:10]
html = re.sub(r'(name="cadence-build" content=")[^"]*(")', r'\g<1>' + bid + r'\g<2>', html)
assert html.count("<script") == 5, "script open tags: %d" % html.count("<script")
assert html.count("</script>") == 5, "script close tags: %d" % html.count("</script>")
assert "@babel/standalone@7.26.4" in html, "Babel pin missing"
assert "addEventListener" in html, "error handler missing"
assert "export default" not in html, "export default leaked"
open(out_path, "w").write(html)
print("OK  wrote %s  (5/5 script tags, Babel pin + error handler intact, build %s)" % (out_path, bid))
