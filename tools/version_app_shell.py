# Copyright (c) 2026 Zavoritnii Ihor. All rights reserved. Proprietary software, see LICENSE.
# Copying, modification, distribution or commercial use without written permission is prohibited.
"""Update content-versioned classic script URLs and the matching offline shell."""
import hashlib
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
html_path, sw_path = root / 'index.html', root / 'sw.js'
html, sw = html_path.read_text(), sw_path.read_text()
# Module workers (js/*.mjs) are not in index.html: the classic script that starts one names it as 'js/x.mjs?v=…'.
# Version those references first, so the starting script's own hash below already includes the worker's version.
for worker in sorted((root / 'js').glob('*.mjs')):
    name = worker.relative_to(root).as_posix()
    version = hashlib.sha256(worker.read_bytes()).hexdigest()[:12]
    for path in sorted((root / 'js').glob('*.js')):
        text = path.read_text()
        updated = re.sub(re.escape(name) + r"(?:\?v=[a-f0-9]+)?(?=')", name + '?v=' + version, text)
        if updated != text:
            path.write_text(updated)
    # ...and in the offline shell (sw.js), so the worker also starts without the network
    sw = re.sub(re.escape(name) + r"(?:\?v=[a-f0-9]+)?(?=')", name + '?v=' + version, sw)
for path in sorted((root / 'js').glob('*.js')):
    name = path.relative_to(root).as_posix()
    version = hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    html = re.sub(re.escape(name) + r'(?:\?v=[a-f0-9]+)?(?=")', name + '?v=' + version, html)
    sw = re.sub(re.escape(name) + r"(?:\?v=[a-f0-9]+)?(?=')", name + '?v=' + version, sw)
shell_version = hashlib.sha256(html.encode()).hexdigest()[:12]
sw = re.sub(r"const CACHE_NAME = '[^']+';", "const CACHE_NAME = 'ai-reader-shell-" + shell_version + "';", sw)
html_path.write_text(html)
sw_path.write_text(sw)
