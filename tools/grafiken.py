#!/usr/bin/env python3
"""Erzeugt die Balken der Verteilungsgrafik (Forschungswerkzeuge) als SVG-Rechtecke.

Aufruf:  python3 tools/grafiken.py gross   oder   python3 tools/grafiken.py klein
Die Ausgabe steht fest im HTML; das Skript dient nur dazu, sie nachvollziehbar zu machen.
"""
import math
import sys


def balken(n, pitch, breite, hoehe, mitte_min, streuung):
    """Balken einer Glockenkurve, senkrecht zur Mitte gespiegelt (wie ein Violinplot)."""
    mitte = (n - 1) / 2
    teile = []
    for i in range(n):
        z = (i - mitte) / streuung
        # kleine, feste Unregelmäßigkeit, damit es nach gemessenen Daten aussieht
        zittern = 1 + 0.13 * math.sin(i * 2.4 + 0.7) * math.cos(i * 0.9)
        h = mitte_min + (hoehe - mitte_min - 4) * math.exp(-0.5 * z * z) * zittern
        h = max(mitte_min, min(hoehe - 2, h))
        x = i * pitch + (pitch - breite) / 2
        y = (hoehe - h) / 2
        teile.append(f'<rect x="{x:g}" y="{y:.1f}" width="{breite:g}" height="{h:.1f}" rx="{breite / 2:g}"/>')
    return ''.join(teile)


if __name__ == '__main__':
    art = sys.argv[1] if len(sys.argv) > 1 else 'gross'
    if art == 'klein':
        print(balken(27, 10, 5, 48, 4, 4.3))
    else:
        print(balken(33, 10, 5, 96, 8, 5.2))
