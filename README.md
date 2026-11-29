# ILVARUM · Website

Die Seite von ILVARUM, dem Studio hinter Ordinum und weiteren Projekten: <https://ilvarum.de>

Reines HTML, CSS und JavaScript, ohne Bauschritt und ohne fremde Bibliotheken.
GitHub Pages liefert die Dateien so aus, wie sie hier liegen.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `index.html` | Startseite |
| `impressum/`, `datenschutz/` | Rechtstexte, für Suchmaschinen gesperrt (`noindex`) |
| `404.html` | Seite für Adressen, die es nicht gibt |
| `assets/css/site.css` | Gestaltung, Schriften, Bewegung |
| `assets/js/boot.js` | läuft vor dem ersten Zeichnen (merkt sich, ob Skripte laufen und ob weniger Bewegung gewünscht ist) |
| `assets/js/chrome.js` | das Chromband im Kopfbereich (WebGL) |
| `assets/js/site.js` | Einblenden, Lichtreflex, magnetische Knöpfe, Leiste |
| `assets/js/enc.js` | macht Name und Anschrift in den Rechtstexten lesbar |
| `assets/fonts/` | Schriften Lexend, Lexend Exa und Geist Mono samt Lizenzen (SIL Open Font License) |
| `assets/img/` | Bildschirmfotos von Ordinum, das stehende Bild des Chrombands, das Vorschaubild für geteilte Links |
| `tools/grafiken.py` | erzeugt die Balken der Verteilungsgrafik, die fest im HTML stehen |
| `tools/rechtsangaben.py` | setzt Name und Anschrift verschlüsselt in Impressum und Datenschutz ein |
| `tests/run.mjs` | prüft alle Seiten im Browser |
| `CNAME`, `robots.txt`, `sitemap.xml` | Domain und Hinweise für Suchmaschinen |

## Lokal ansehen

```sh
python3 -m http.server 8000
```

Danach <http://localhost:8000> öffnen.

## Prüfen

```sh
node tests/run.mjs           # alle Seiten, Links, Suchmaschinen-Regeln, Name und Anschrift
node tests/run.mjs --start   # vor dem Start: Platzhalter gelten dann als Fehler
```

Braucht das npm-Paket `playwright` mit Chromium.

## Name und Anschrift

Impressum und Datenschutzerklärung enthalten Name und Anschrift nicht im Klartext. `tools/rechtsangaben.py`
liest sie aus `tools/rechtsangaben.json` (steht in `.gitignore`, Aufbau wie `tools/rechtsangaben.beispiel.json`)
und schreibt sie verschlüsselt in die Seiten. Im Browser macht `assets/js/enc.js` daraus normalen Text, ohne
JavaScript erscheinen dieselben Zeichen als Grafik. Beide Seiten tragen `noindex` und fehlen in der Sitemap;
`robots.txt` darf sie nicht sperren, sonst sieht die Suchmaschine das `noindex` nicht.

```sh
pip install fonttools brotli
python3 tools/rechtsangaben.py
```

## Regeln

- Keine Inline-Skripte und keine `style`-Attribute: Die Seite setzt eine strenge Content-Security-Policy.
- Schriften, Bilder und Skripte liegen im Repository. Die Seite lädt nichts von fremden Servern.
- Keine Statistik, keine Cookies.
- Der Name der Inhaberin oder des Inhabers steht nur verschlüsselt in den Rechtstexten, sonst nirgends: nicht in Texten, Metadaten, Bildern oder Commits.
- Ohne JavaScript und ohne WebGL bleibt alles lesbar. Dann steht `assets/img/chromband.webp` an der Stelle des bewegten Bands.
- Wer weniger Bewegung eingestellt hat (`prefers-reduced-motion`), bekommt eine ruhige Seite.
- Der Name ILVARUM steht immer in Versalien.
