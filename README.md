# ILVARUM · Website

Die Seite von ILVARUM, dem Studio hinter Ordinum und weiteren Projekten: <https://ilvarum.de>

Reines HTML, CSS und JavaScript, ohne Bauschritt und ohne fremde Bibliotheken.
GitHub Pages liefert die Dateien so aus, wie sie hier liegen.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `index.html` | Startseite |
| `assets/css/site.css` | Gestaltung, Schriften, Bewegung |
| `assets/js/boot.js` | läuft vor dem ersten Zeichnen (merkt sich, ob Skripte laufen und ob weniger Bewegung gewünscht ist) |
| `assets/js/chrome.js` | das Chromband im Kopfbereich (WebGL) |
| `assets/js/site.js` | Einblenden, Lichtreflex, magnetische Knöpfe, Leiste |
| `assets/fonts/` | Schriften Lexend, Lexend Exa und Geist Mono samt Lizenzen (SIL Open Font License) |
| `assets/img/` | Bildschirmfotos von Ordinum und das stehende Bild des Chrombands |
| `tools/grafiken.py` | erzeugt die Balken der Verteilungsgrafik, die fest im HTML stehen |

## Lokal ansehen

```sh
python3 -m http.server 8000
```

Danach <http://localhost:8000> öffnen.

## Regeln

- Keine Inline-Skripte und keine `style`-Attribute: Die Seite setzt eine strenge Content-Security-Policy.
- Schriften, Bilder und Skripte liegen im Repository. Die Seite lädt nichts von fremden Servern.
- Keine Statistik, keine Cookies.
- Ohne JavaScript und ohne WebGL bleibt alles lesbar. Dann steht `assets/img/chromband.webp` an der Stelle des bewegten Bands.
- Wer weniger Bewegung eingestellt hat (`prefers-reduced-motion`), bekommt eine ruhige Seite.
- Der Name ILVARUM steht immer in Versalien.
