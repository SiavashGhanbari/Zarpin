"""Refresh the ?v= cache-busting stamps on app.css / app.js in index.html.

Run after every change to app.css or app.js (before committing):
    python3 tools/bump.py
GitHub Pages caches files for ~10 minutes; a new stamp makes browsers fetch the new version right away.
Files in assets/ never need this: their names already contain a content hash.
"""
import hashlib, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
index = root / 'index.html'
html = index.read_text(encoding='utf-8')
for name in ('app.css', 'app.js'):
    stamp = hashlib.sha1((root / name).read_bytes()).hexdigest()[:8]
    html, n = re.subn(rf'{re.escape(name)}\?v=\w+', f'{name}?v={stamp}', html)
    assert n == 1, f'{name}: expected one reference in index.html, found {n}'
    print(f'{name} → v={stamp}')
index.write_text(html, encoding='utf-8')
