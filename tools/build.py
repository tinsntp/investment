#!/usr/bin/env python3
"""Inline assets/*.css and assets/app.js into index.html and recent.html (single-file, works in html-preview.github.io).
Edit sources: shell.html, assets/app-1.css, assets/app-2.css, assets/app.js  ->  run: python3 tools/build.py"""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / "shell.html").read_text(encoding="utf-8")
html = re.sub(r'<link rel="stylesheet" href="(assets/[^"?]+)[^"]*">',
              lambda m: "<style>\n" + (root / m.group(1)).read_text(encoding="utf-8") + "</style>", html)
html = re.sub(r'<script src="(assets/proxy\.js)[^"]*"></script>', lambda m: "<script>\n" + (root / m.group(1)).read_text(encoding="utf-8") + "</script>", html)
js = (root / "assets/app.js").read_text(encoding="utf-8").replace("</script>", "<\\/script>")
html = re.sub(r'<script src="assets/app\.js[^"]*"></script>', lambda m: "<script>\n" + js + "</script>", html)
for name in ("index.html", "recent.html"):
    (root / name).write_text(html, encoding="utf-8")
print("built", len(html), "bytes")
