#!/usr/bin/env python3
# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""tools/build_mauril_extension.py — builds the word-translation browser extension (Mauril and, by its button, any site) (extensions/mauril/README.md).

The extension's own files (extensions/mauril/) plus the reading proxy's translation panel (proxy-assets/translate.js),
its offline dictionary (proxy-assets/dict-worker.js, dict/fr-uk.json with dict/NOTICE) and the app's icons go into
build/mauril-extension/ (Chrome: «Load unpacked» this folder), packed as build/mauril-extension.zip (the same files,
for Chrome or for signing at addons.mozilla.org) and build/mauril-extension.xpi (Firefox). The copies are not kept in
git: translate.js has one source, shared with the proxy.

    python3 tools/build_mauril_extension.py
"""
import json
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'extensions' / 'mauril'
OUT = ROOT / 'build' / 'mauril-extension'
FILES = {   # where in the extension ← where in the repository
    'manifest.json': SRC / 'manifest.json',
    'bridge.js': SRC / 'bridge.js',
    'captions.js': SRC / 'captions.js',
    'background.js': SRC / 'background.js',
    'popup.html': SRC / 'popup.html',
    'popup.js': SRC / 'popup.js',
    'popup.css': SRC / 'popup.css',
    'translate.js': ROOT / 'proxy-assets' / 'translate.js',
    'dict-worker.js': ROOT / 'proxy-assets' / 'dict-worker.js',
    'dict/fr-uk.json': ROOT / 'dict' / 'fr-uk.json',
    'dict/NOTICE': ROOT / 'dict' / 'NOTICE',
    'LICENSE': ROOT / 'LICENSE',
    'icons/icon-192.png': ROOT / 'icons' / 'icon-192.png',
    'icons/icon-512.png': ROOT / 'icons' / 'icon-512.png',
}


def build():
    manifest = json.loads((SRC / 'manifest.json').read_text(encoding='utf-8'))
    for script in manifest['content_scripts'][0]['js'] + manifest['background']['scripts'] + [manifest['background']['service_worker'], manifest['action']['default_popup']]:
        assert script in FILES, f'manifest names {script}, which the build does not copy'
    if OUT.exists():
        shutil.rmtree(OUT)
    for name, source in FILES.items():
        target = OUT / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    packs = []
    for ext in ('zip', 'xpi'):
        pack = OUT.parent / f'mauril-extension.{ext}'
        with zipfile.ZipFile(pack, 'w', zipfile.ZIP_DEFLATED) as z:
            for name in sorted(FILES):   # manifest.json at the root of the archive, as both stores require
                z.write(OUT / name, name)
        packs.append(pack)
    print(f'Built version {manifest["version"]}:')
    print(f'  folder (Chrome «Load unpacked»): {OUT}')
    for pack in packs:
        print(f'  {pack} ({pack.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    sys.exit(build())
