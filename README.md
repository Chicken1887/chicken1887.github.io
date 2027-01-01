# Tagwerk

Persönliche Startseite mit einem Assistenten („Jarvis“), der den Tag auf einer Seite zusammenfasst. Sichtbar sind Überblick, Schach und Musik, dazu gibt es Schule, Sport, Social Media und Ich. Läuft auf GitHub Pages, ohne Build-Schritt.

https://chicken1887.github.io

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `index.html`, `js/app.js` | Rahmen, Navigation, Anmeldung |
| `js/bereiche/` | ein Modul pro Bereich, größere Werkzeuge in eigenen Dateien |
| `js/kern/` | Speicher und Abgleich, Konto, KI, Datenquellen, Zeit, Klang, Bausteine |
| `js/assistent.js`, `js/suche.js`, `js/einstellungen.js` | KI-Assistent, Suche, Einstellungen |
| `cloudflare/worker.js` | Kopie des Codes, der bei Cloudflare im Worker `edu-ki` läuft |
| `cloudflare/wrangler.jsonc` | nur für den Fall, dass Cloudflare den Worker automatisch aus GitHub holen soll |
| `google/` | Vorlage für das kleine Skript, das Mails aus dem eigenen Gmail liest. Jeder legt es in seinem Google-Konto an |
| `firestore.rules` | Regeln für Firebase, ENTWICKLER_ID wird beim Eintragen durch die eigene Konto-ID ersetzt |
| `js/lib/` | mitgelieferte Bibliotheken (Preact, abcjs, Leaflet, jsPDF, pdf-lib, PDF.js, Garmin FIT SDK, Basic Pitch von Spotify unter Apache 2.0) |
| `js/lib/homr/` | Notenleser. Uses homr (https://github.com/liebharc/homr), licensed under AGPL-3.0. Modelle unter CC BY-SA 4.0, alles Weitere in `LIESMICH.md` dort |

## Regeln

- Keine Schlüssel, Passwörter oder persönlichen Angaben in dieses Repository. Schlüssel liegen als Secrets im Worker, persönliche Daten im Konto.
- Nicht ändern, sonst muss etwas von Hand neu eingerichtet werden: Firebase-Projekt `edu-app-45a30`, Adresse des Workers, Adresse dieser Seite.
- Neue Datei angelegt? In `sw.js` eintragen und dort `V` erhöhen, damit die App offline startet.

Das frühere Projekt „Edu“ steht im Verlauf bis Commit `6278fdf`.
