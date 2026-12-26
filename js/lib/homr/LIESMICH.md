# Notenleser

Liest gedruckte Noten auf dem Gerät. Aufgerufen wird er nur über `js/kern/notenpdf.js` (`leser`).

Uses homr (https://github.com/liebharc/homr), licensed under AGPL-3.0

| Datei | Inhalt | Lizenz |
| --- | --- | --- |
| `homr.zip` | homr 1.0.0 als Python-Quelltext, unverändert | AGPL-3.0 mit Zusatz, siehe `LICENSE` und `LICENSE_EXCEPTION.md` |
| `arbeiter.js`, `ort.js`, `tagwerk.py`, `zeichen.py`, `zeichen.npz` | Verbindung zu Tagwerk, dazu Gabeln, Bögen, Pedal, Vortragsangaben und Doppelkreuze | AGPL-3.0 mit demselben Zusatz |
| `modelle/` | homr model weights by the homr contributors, https://github.com/liebharc/homr. Geändert: in halber Genauigkeit gespeichert, `arbeiter.js` rechnet sie zurück | CC BY-SA 4.0 |
| `modelle/woerter.bin` | Worterkennung `crnn_mobilenet_v3_small` aus docTR (https://github.com/mindee/doctr, Mindee). Geändert: in halber Genauigkeit gespeichert | Apache-2.0 |
| `python/` | Pyodide 314.0.8, NumPy, OpenCV, Pillow | MPL-2.0, BSD-3-Clause, Apache-2.0, MIT-CMU |
| `ort/` | onnxruntime-web 1.18.0, Fassung ohne Threads | MIT |

## Ablauf

1. `finden`: Seite aufbereiten (`_aufbereiten`: Schatten und Vergilbung heraus, Körnung glätten, Kontrast strecken, ersetzt `apply_clahe` von homr), Notenlinien und Systeme suchen, Zeilen geradeziehen (Modell `segnet`), Gabeln, Bögen, Pedal und Wörter mit `zeichen.py` (Modell `woerter`). Meldet `aufrecht()`, dass kein Schlüssel am Zeilenanfang steht, dreht `notenjob.js` die Seite.
2. `zeile`: jede Notenzeile lesen (Modelle `encoder` und `decoder`), Zahlen im Takt mit `zahlen`.
3. `stueck`: aus den Systemen ein Lied im Format von `js/bereiche/noten.js` bauen. Bögen haben zwei Quellen, das Netz und das Bild, `_verbinde` legt sie zusammen. Geht ein Takt nicht auf, sucht `_loesen` nach Lücken ohne gedruckte Pause.

## Zu beachten

- Alles in `modelle/`, `python/` und `ort/` liegt beim Nutzer im Speicher `noten-1`. Ändert sich dort etwas, die Nummer in `sw.js`, `arbeiter.js` und `notenpdf.js` erhöhen.
- Liest der Leser anders, in `js/kern/notenjob.js` `RECHNER` ändern, sonst gelten alte Zwischenstände weiter.
- Vor dem Leser prüft `lage` in `js/kern/notenpdf.js`, ob eine Seite leer ist oder quer liegt. Was dort durchfällt, kommt hier nie an.
- Änderungen an `_aufbereiten` und `doppelkreuze` messen: bekannte Noten zeichnen, blass, schattig, vergilbt, klein und als schiefes Foto verschlechtern, lesen und Ton für Ton vergleichen. Das Bild dabei auch ansehen.
- onnxruntime bei 1.18.0 lassen: Neuere Fassungen brauchen geteilten Speicher und stürzen auf iPad und iPhone oft ab.
