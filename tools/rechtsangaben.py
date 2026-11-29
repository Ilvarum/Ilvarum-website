#!/usr/bin/env python3
"""Setzt Name und Anschrift in Impressum und Datenschutzerklärung ein.

Die Angaben stehen danach nicht als Klartext im Quelltext:
- mit JavaScript entschlüsselt assets/js/enc.js sie zu normalem, lesbarem Text,
- ohne JavaScript zeigt die Seite dieselben Zeichen als Vektorgrafik (Umrisse der Schrift Lexend).

Aufruf:  python3 tools/rechtsangaben.py [angaben.json]
Ohne Argument gilt tools/rechtsangaben.json; fehlt sie, tools/rechtsangaben.beispiel.json (Platzhalter).
Die echte Datei tools/rechtsangaben.json steht in .gitignore und kommt nie ins Repo.
Benötigt: pip install fonttools brotli
"""
import base64
import json
import re
import secrets
import string
import sys
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
PAGES = [ROOT / "impressum" / "index.html", ROOT / "datenschutz" / "index.html"]
FONT = ROOT / "assets" / "fonts" / "lexend-latin.woff2"
MARK = re.compile(r"<!--enc:([a-z]+)-->.*?<!--/enc-->", re.S)

font = TTFont(FONT)
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()
hmtx = font["hmtx"]
UPM = font["head"].unitsPerEm
ASC, DESC = 960, -260  # Ausschnitt etwas größer als die Buchstaben, damit nichts abgeschnitten wird


def outline(text):
    """Umrisse des Textes als ein SVG-Pfad (Schriftgewicht 400, ohne Unterschneidung)."""
    pen = SVGPathPen(glyphs, ntos=lambda v: ("%.1f" % v).rstrip("0").rstrip("."))
    x = 0
    for ch in text:
        gid = cmap.get(ord(ch)) or cmap.get(ord("?"))
        # y nach unten, wie in SVG üblich
        glyphs[gid].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
        x += hmtx[gid][0]
    return pen.getCommands(), x


def entities(text):
    return "".join("&#%d;" % ord(c) for c in text)


def block(text):
    key = "".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(12))
    raw = text.encode("utf-8")
    enc = base64.b64encode(bytes(b ^ ord(key[i % len(key)]) for i, b in enumerate(raw))).decode("ascii")
    d, width = outline(text)
    h = ASC - DESC
    w_em = width / UPM
    h_em = h / UPM
    return (
        '<!--enc:{name}--><span class="enc" data-enc="{enc}" data-k="{key}">'
        '<svg class="enc-svg" viewBox="0 {top} {w} {h}" width="{wem:.3f}em" height="{hem:.3f}em" '
        'role="img" aria-label="{label}" focusable="false"><path d="{d}"/></svg></span><!--/enc-->'
    ).format(name="{name}", enc=enc, key=key, top=-ASC, w=width, h=h, wem=w_em, hem=h_em,
             label=entities(text), d=d)


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "tools" / "rechtsangaben.json"
    if not src.exists():
        src = ROOT / "tools" / "rechtsangaben.beispiel.json"
    data = json.loads(src.read_text(encoding="utf-8"))
    for page in PAGES:
        html = page.read_text(encoding="utf-8")
        missing = set()

        def repl(m):
            name = m.group(1)
            if name not in data:
                missing.add(name)
                return m.group(0)
            return block(data[name]).replace("{name}", name)

        out = MARK.sub(repl, html)
        if missing:
            sys.exit("Fehlende Angaben in %s: %s" % (src.name, ", ".join(sorted(missing))))
        page.write_text(out, encoding="utf-8")
        print("gesetzt:", page.relative_to(ROOT), "aus", src.name)


if __name__ == "__main__":
    main()
