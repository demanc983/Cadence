"""Rebuilds tools/test/ocr/index.html from the reader code in fitness_app.tsx.
Run after changing the OCR loader:  python3 tools/test/ocr/make_page.py
Then open https://demanc983.github.io/Cadence/tools/test/ocr/ (made-up screenshots only)."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "..", "..", "..", "fitness_app.tsx")).read()
i = src.index("const OCR_FILES = {"); j = src.index('const OCR_CACHE = "cadence-ocr";') + len('const OCR_CACHE = "cadence-ocr";')
files = src[i:j]
i = src.index("let ocrWorkerP = null;"); j = src.index("function ocrRelease()")
loader = src[i:j]
html = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Cadence OCR check</title>
<style>body{font:14px system-ui;margin:16px}pre{white-space:pre-wrap;background:#f3f3f3;padding:8px}</style></head>
<body>
<h1>Screenshot reader check</h1>
<p>Loads the text reader exactly as Cadence does (generated from fitness_app.tsx by make_page.py)
and reads two made-up screenshots. No personal data.</p>
<div id="log"></div>
<script>
""" + files + "\n" + loader + """
const log = (t) => { const p = document.createElement("pre"); p.textContent = t; document.getElementById("log").appendChild(p); return p; };
(async () => {
  const st = log("status: starting");
  const status = { current: (m, p) => { st.textContent = "status: " + m + " " + Math.round((p || 0) * 100) + "%"; } };
  try {
    const cachedBefore = await ocrIsCached();
    const t0 = performance.now();
    const w = await ocrWorker(status);
    log("cached before: " + cachedBefore + " | simd: " + wasmSimd() + " | ready in " + Math.round(performance.now() - t0) + " ms");
    for (const f of ["fitness-dark.png", "fitness-light.png"]) {
      const blob = await (await fetch(f)).blob();
      const a = performance.now();
      const { data } = await w.recognize(blob);
      log("== " + f + " (" + Math.round(performance.now() - a) + " ms)\\n" + data.text);
    }
    log("cached after: " + (await ocrIsCached()));
    st.textContent = "status: DONE";
  } catch (e) { st.textContent = "status: ERROR " + (e && e.message || e); }
})();
</script></body></html>
"""
open(os.path.join(HERE, "index.html"), "w").write(html)
print("wrote tools/test/ocr/index.html")
