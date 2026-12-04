#!/usr/bin/env python3
"""Rebuild sitemap.xml from the site's pages.

Run from the repo root after adding, removing or changing a page:

    python3 tools/update-sitemap.py

It lists every .html page outside archive/ and tools/, skips pages that ask not to be indexed
(<meta name="robots" content="noindex...">) and the Google Search Console verification file,
and dates each page by its last git commit (today, if it has uncommitted changes).
Folder index pages are listed by their folder URL (projects/otherworks-gallery/).
"""
import datetime
import pathlib
import re
import subprocess

SITE = "https://www.gjuxdesign.in/"
ROOT = pathlib.Path(__file__).resolve().parent.parent
SKIP_DIRS = {"archive", "tools", ".git", "node_modules"}


def last_modified(path):
    changed = subprocess.run(["git", "status", "--porcelain", "--", str(path)], cwd=ROOT,
                             capture_output=True, text=True).stdout.strip()
    if changed:
        return datetime.date.today().isoformat()
    out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", str(path)], cwd=ROOT,
                         capture_output=True, text=True).stdout.strip()
    return out or datetime.date.today().isoformat()


def is_indexable(path):
    if re.fullmatch(r"google[0-9a-f]+\.html", path.name):
        return False
    head = path.read_text(encoding="utf-8", errors="ignore")[:6000].lower()
    return not re.search(r'<meta[^>]+name=["\']robots["\'][^>]+noindex', head)


def url_for(rel):
    if rel == "index.html":
        return SITE
    if rel.endswith("/index.html"):
        return SITE + rel[: -len("index.html")]
    return SITE + rel


pages = []
for path in sorted(ROOT.rglob("*.html")):
    rel = path.relative_to(ROOT).as_posix()
    if set(rel.split("/")[:-1]) & SKIP_DIRS or not is_indexable(path):
        continue
    pages.append((rel, url_for(rel), last_modified(path)))

pages.sort(key=lambda p: (p[0] != "index.html", p[0].count("/"), p[0]))
lines = ['<?xml version="1.0" encoding="UTF-8"?>',
         '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
for _, url, mod in pages:
    lines += ["  <url>", f"    <loc>{url}</loc>", f"    <lastmod>{mod}</lastmod>", "  </url>"]
lines.append("</urlset>")
(ROOT / "sitemap.xml").write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"sitemap.xml: {len(pages)} pages")
for rel, url, mod in pages:
    print(f"  {mod}  {url}")
