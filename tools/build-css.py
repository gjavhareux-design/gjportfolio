#!/usr/bin/env python3
"""Rebuild assets/home/tailwind.css from the classes used in index.html.

Needs Node: installs Tailwind 3.4 into a temporary folder the first time.
Run from the repo root:  python3 tools/build-css.py
"""
import os, subprocess, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cache = os.path.join(os.path.expanduser('~'), '.cache', 'gj-tailwind')
bin_ = os.path.join(cache, 'node_modules', '.bin', 'tailwindcss')
if not os.path.exists(bin_):
    os.makedirs(cache, exist_ok=True)
    subprocess.check_call(['npm', 'install', '--silent', '--prefix', cache, 'tailwindcss@3.4.17'])
subprocess.check_call([bin_, '-c', 'tools/tailwind/tailwind.config.js', '-i', 'tools/tailwind/input.css',
                       '-o', 'assets/home/tailwind.css', '--minify'], cwd=root)
print('assets/home/tailwind.css:', os.path.getsize(os.path.join(root, 'assets/home/tailwind.css')) // 1024, 'KB')
