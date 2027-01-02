# Tagwerk: Anleitung für Claude

Persönliche Startseite nach dem Vorbild „Jarvis“: alles Wichtige auf einer Seite, von selbst ausgewählt und angepasst. Sichtbar sind drei Bereiche: Überblick (Kennung `heute`), Schach, Musik. Schule, Sport, Social Media, Ich und die Einstellungen stehen hinter „Mehr“ in der Leiste und sind über das Eingabefeld erreichbar. Was in der Leiste steht, sagt `wert('leiste')`, ganz ausgeblendet ist `bereiche.aus`.

**Richtung:** Der Überblick ist die Hauptfunktion. Die Seite denkt mit, der Nutzer soll nichts pflegen und nichts bewerten müssen. Tagwerk macht, was andere Apps nicht können: Bereiche verbinden (Schlaf und Schach, Bus und erste Stunde), gründlich und ohne Limit auf dem Gerät rechnen und überall eine KI fragen lassen. Maßstab sind Schach und Musik. Lieber wenige sehr gute Funktionen als viele mittelmäßige. Nicht gewünscht: Lern-, Übe- und Trainingspläne, Hausaufgaben eintragen, Lern-Timer, Nachbauten freier Apps und Seiten, die ständig gepflegt werden müssen.
Adresse: https://chicken1887.github.io. GitHub Pages veröffentlicht den Zweig `main` von selbst, meist in ein bis zwei Minuten.

## Zusammenarbeit

- Antworte auf Deutsch und einfach. Die Nutzer kennen sich mit GitHub, Firebase und Cloudflare kaum aus. Muss etwas von Hand eingerichtet werden, gib einzelne Schritte mit den genauen Knopfnamen.
- Fertige, getestete Änderungen direkt nach `main` hochladen. Kein Pull Request nötig.
- Oft arbeiten mehrere Chats gleichzeitig. Deshalb vor Beginn und direkt vor dem Hochladen `git pull --rebase origin main`. Bei Konflikten beide Seiten behalten, nie `--force`.
- Commit-Nachricht auf Deutsch, eine Zeile, vorne der Bereich: `Musik: Noten suchen zuoberst`.
- Sag am Ende kurz, was sich geändert hat, was du nicht testen konntest und dass die Seite einmal neu geladen werden muss.

## Regeln, die nicht gebrochen werden dürfen

1. **Das Repo ist öffentlich.** Keine Schlüssel, Passwörter, Namen, Adressen, Konto-IDs oder anderen persönlichen Angaben, auch nicht in Tests oder Commit-Nachrichten. Schlüssel liegen als Secrets im Worker, persönliche Daten im Konto.
2. **Nicht ändern**, sonst muss vieles neu eingerichtet werden: Firebase-Projekt `edu-app-45a30`, Adresse des Workers, Adresse der Seite.
3. **`sw.js` bei jeder Änderung an der Seite:** `V` um eins erhöhen. Neue Dateien zusätzlich in `KERN` eintragen, sonst fehlen sie offline. Jede Datei in `KERN` muss es geben: Fehlt eine, wird die neue Fassung nie übernommen. Große Bibliotheken stehen in `GROSS` und bleiben über Fassungen hinweg gespeichert, ändert sich eine, `G` erhöhen. Die Seite startet immer aus dem Speicher, ohne auf das Netz zu warten. Ohne neue Nummer kommt eine Änderung erst bis zu einer Stunde später an.
4. **Gespeicherte Daten nie unbrauchbar machen.** Sammlungen und Felder nicht umbenennen oder anders deuten. Neue Felder müssen fehlen dürfen. Die Zahl hinter einer Sammlung in `S` (`js/kern/store.js`) nie ändern.
5. **Kein Build-Schritt**, kein npm, kein Framework außer dem mitgelieferten Preact. Neue Bibliotheken nur, wenn nötig, dann mit Lizenz in `js/lib/`. Der Hinweis auf homr in den Einstellungen unter „Konto und Daten“ muss bleiben (AGPL-3.0).
6. **Nur kostenlose Dienste.**
7. **Nichts an der KI-Seite der Freunde ändern** (`/chicken1887.github.io-KI/`, eigenes Repo). Sie benutzt denselben Worker: Was dort für `gast` gilt, bleibt gleich. Ausnahme nur, wenn der Nutzer ausdrücklich beide Seiten nennt.
8. **Offensichtliche Schwächen im bearbeiteten Bereich** gleich mit verbessern und am Ende kurz nennen. Andere Bereiche nicht anfassen, dort arbeitet vielleicht ein anderer Chat. Gemeinsame Dateien (`app.js`, `ui.js`, `ki.js`, `sw.js`, `css/app.css`) nur mit kleinen Änderungen.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `js/app.js` | Rahmen, Navigation (`gehe`), Seitenkopf (`Kopf`), Anmeldung |
| `js/bereiche/` | ein Modul pro Bereich, größere Werkzeuge in eigenen Dateien |
| `js/kern/ui.js` | Bausteine: `Knopf`, `Karte`, `Feld`, `Wahl`, `Segment`, `Sicher`, `Ring`, `Linie`, `dialog`, `toast`, `waehlen` |
| `js/kern/store.js` | Speicher auf dem Gerät und Abgleich mit Firebase |
| `js/kern/ki.js` | KI: Claude über den Worker, wenn eingerichtet, sonst Gratis-Anbieter, der nächste springt ein |
| `js/kern/wissen.js` | Wissensgrundlage der KI je Bereich: geprüfte Studien und Gesetze mit Quelle. Aussagen nur aufnehmen, wenn sie an der Kurzfassung oder am Gesetzestext geprüft sind |
| `js/kern/claudepro.js` | Claude Pro: große Aufgaben über das eigene Abo, Auswahl, Nachfrage, Aufträge abholen |
| `js/kern/weg.js` | Löschen: `entferne([[Sammlung, id]], 'Text')` nimmt Anhänge mit, bietet „Rückgängig“ und hebt alles 30 Tage nur auf dem Gerät auf („Zuletzt gelöscht“ unter Dateien, nie `ich` und `post`), `useAuswahl` und `AuswahlLeiste` für mehrere auf einmal |
| `js/bereiche/dateien.js` | Einstellungen, Dateien: alles Gespeicherte mit Größe, zum Öffnen und Löschen |
| `js/kern/gesund.js` | Gesundheit rechnen: eigener Normalbereich, Zusammenhänge, Schlafenszeit, Auswertung des Tages mit Studien. Sammlung `berichte`: ein Eintrag je Tag, am nächsten Tag nur noch unter Verlauf und ohne die langen Kurzfassungen (`klein`). Monate vor dem letzten fasst `fasse` zu `monat-JJJJ-MM` zusammen (Feld `monat`) und löscht die einzelnen |
| `js/kern/jarvis.js`, `js/bereiche/lage.js` | Jarvis im Überblick, Rechnen und Anzeige: Kacheln (`useKacheln`, `k` sagt, was eine zeigt, damit es darunter nicht noch einmal steht), Lagebericht (`kurzText` am Bildschirm, `geraetText` zum Vorlesen), „Das eine für heute“, höchstens eine Rückfrage am Tag, „Was ansteht“, Gedächtnis, Auswertungen. `phase` teilt den Tag ein (morgen, schule, nachmittag, abend), `ORDNUNG` sortiert die Karten danach. `saetze` baut den Text auf dem Gerät, die KI schreibt ihn höchstens viermal je Phase um, `belegt` verwirft jeden Satz, dessen Zahlen, Themen oder Tage nicht zu den Angaben passen. Jeder Bereich meldet sich nur über `meldungen`, wenn etwas ist. `aufstehen` rechnet aus Garmin, wann morgens die Mitteilung kommt (Startwerte 6:55 und 9:00). Sammlung `jarvis` (`art`: bericht, eines, woche), Gedächtnis in `merk` mit Herkunft |
| `js/kern/plan.js` | Stundenplan, Ferien, Termine. `tagesplan(kal, tag)` ist der gemeinsame Plan eines Tages (Schule `ja`, `nein`, `entfall` oder unbekannt, Stunden, Ausfälle, Busse, Termine). Kacheln, Bericht, „Das eine“, Wecker und Bettzeit lesen nur dort. `tagesteil` sagt, was ein mehrtägiger Termin an einem Tag zeigt (Feier bis 1 Uhr nur am Abend davor) |
| `js/kern/rat.js` | „Das eine für heute“: feste Regeln, die Bereiche verbinden (erste Stunde entfällt und Wecker, Regen und Heimweg, Schlaf und Training oder Schach). Neue Verbindungen hier ergänzen. Ein Thema kommt höchstens zweimal in sieben Tagen. Ein Rat kann mit `bis` ablaufen, dann oder bei geändertem Plan rückt der nächste nach. Schlafenszeiten kommen überall aus `schlafplan` und `bettSatz` in `gesund.js` |
| `js/kern/direkt.js` | was ohne KI und ohne Netz geht: `deute` erkennt Eintragen, Einstellen, Öffnen und Merken (Datum und Uhrzeit liest `lesen` in `zeit.js`), `antwort` beantwortet einfache Fragen zum Tag, `WORTE` sind Suchwörter für Seiten |
| `js/kern/tun.js` | was Jarvis auf der Seite darf: Aktionen in `AKT` (jede liefert `alt` zum Zurücknehmen), Nachsehen in `DATEN`, Einstellungen in `EINST`. Neue Fähigkeiten hier ergänzen, geladen wird die Datei erst bei Gebrauch |
| `js/kern/post.js`, `google/` | Mails: Outlook leitet an Gmail weiter, ein eigenes Apps Script liest dort nur mit (`gmail.readonly`) und prüft die Firebase-Anmeldung. Der Text bleibt auf dem Gerät (Zwischenspeicher `post`), ins Konto kommt nur die Einordnung (Sammlung `post`). `google/post.gs` ist nur die Vorlage mit Platzhaltern, die echte Adresse steht im Konto |
| `js/bereiche/gesundheit.js` | die Karten dazu, benutzt von `sport.js` und `heute.js` |
| `js/bereiche/ich.js` | Bereich „Ich“ mit eigenem Passwort: Sperre, Rahmen und „Dein Bild“. `js/kern/tresor.js` verschlüsselt, `ichlesen.js` liest Dateien, `ichrechnen.js` rechnet Befunde, `ichki.js` schreibt den Bericht (Dateien gehen nur als einmal erstellte Kurzfassung `kz` an die KI, `gewicht` halbiert sie alle 60 Tage nach dem Hochladen, außer etwas darin steht noch an), `ichstudien.js` enthält die geprüften Studien |
| `js/kern/ichwerte.js`, `js/bereiche/ichseiten.js` | Reiter Übersicht, Gesundheit, Mental und Leistung: Werte von 1 bis 100 für heute und einen wählbaren Zeitraum (Woche bis alles, `zeit` im Rechner), 70 ist normal. Alle Gewichte entstehen aus `GRUND` (Wirkung, Beleg, Messung je Faktor mit geprüften Studien, bei Leistung feste Anteile nach Wunsch des Nutzers für Noten, Fußball, Fitness und Schach), fehlende Faktoren fallen heraus. Die eigene Bewertung (Tresor, `sorte: 'stimmung'`) zählt nur an Tagen, an denen es eine gibt |
| `js/kern/pdf.js` | kleine PDF-Dateien nur mit Text, ohne Bibliothek |
| `js/kern/neuladen.js` | Knopf „Alles neu laden“ im Kopf. Was `useQuelle` nutzt, ist von selbst dabei, anderes dort eintragen |
| `js/kern/quellen.js` | Daten aus dem Internet mit Zwischenspeicher |
| `js/kern/testbau.js`, `js/bereiche/tests.js` | Tests erstellen: Regeln der Testarten am bayerischen Gymnasium, Aufträge an die KI, Formular und Liste. Fotos werden nur gelesen, gespeichert wird der fertige Test (Sammlung `tests`) |
| `js/bereiche/testblatt.js`, `js/kern/tinte.js` | Test ausfüllen mit Apple Pencil, Finger oder Tastatur (Sammlung `tinte`, gleiche `id` wie der Test). Striche hängen an Feldern `data-b` und gelten für 720 Punkte Breite |
| `js/bereiche/notizen.js` | zeigt nur noch frühere Unterlagen an. Den Bereich gibt es nicht mehr, die Sammlung `notizen` bleibt |
| `js/kern/schach.js` | Partien holen, mit Stockfish bewerten, Züge einordnen. Die Genauigkeit ist an Partien geeicht, die Chess.com bewertet hat. Wer die Formel ändert, erhöht `FORMEL`, dann rechnet die Seite alte Partien nach. `ausText` liest Partien vom Brett (Züge deutsch oder englisch, PGN), sie haben `art: 'verein'` |
| `js/kern/eroeffnungsnamen.js` | Eröffnungen auf Deutsch, nur für die Anzeige (`aufDeutsch`). Gespeichert bleibt der englische Name |
| `js/bereiche/schachstatistik.js`, `js/kern/schachzahlen.js` | Statistik im Schach: Partien, Züge, Puzzles, Analysen. Gerechnet wird in `schachzahlen.js`, `Kurve` ist das Diagramm zum Ablesen, neue Werte dafür in `WERT`. Löscht der Nutzer eine Analyse, verschwindet der Eintrag in `partien` und damit alles daraus |
| `js/kern/puzzle.js`, `js/bereiche/puzzle.js` | Puzzles und Puzzle Rush: Auswahl, Wertung nach Glicko, Startwert aus Chess.com, Umrechnung der Lichess-Wertungen auf deren Skala (`um`) (Sammlung `puzzle` mit `stand`, `weg`, `rush` und `stat` für die Statistik). Aufgaben liegen in `js/lib/schach/puzzle/` je 100 Wertungspunkte und haben im Service Worker einen eigenen Speicher (`P`), dort nur bei neuen Aufgaben erhöhen |
| `js/kern/icons.js` | alle Symbole. Ein fehlender Name meldet einen Fehler in der Konsole |
| `js/kern/notenjob.js`, `notenpdf.js` | Noten einlesen als Auftrag im Hintergrund, PDF in Stücke trennen |
| `js/kern/notenvideo.js` | Bildschirmaufnahme einer Notenapp in Notenseiten und Bilder der Einstellungen zerlegen, Einstellungen von der KI lesen lassen und anwenden (Feld `app` am Lied) |
| `js/lib/homr/` | der Notenleser: läuft ganz auf dem Gerät im Web Worker (Python mit homr und kleine neuronale Netze). Vor Änderungen `LIESMICH.md` dort lesen. Bilder bereitet `_aufbereiten` in `tagwerk.py` auf, dort zählt nur, was gemessen besser gelesen wird |
| `js/bereiche/noten.js` | Notenmodell, ABC-Text, Abspielen. Oben steht, welche Felder eine Note haben kann (Bögen, Dynamik, Pedal, Taktgerüst `bau`). Gezeichnet wird immer mit `zeichne`, es fängt Fehler von abcjs ab. `js/lib/abcjs.js` ist an einer Stelle geändert |
| `js/bereiche/vortrag.js` | rechnet aus den Noten, was gespielt wird: Dynamik, Tempo, Wörter wie „rit.“, Bögen, Verzierungen, Pedal, Wiederholungen. Hier neue Vortragsangaben ergänzen (`REGELN`) |
| `js/kern/fluegel.js`, `klavier/` | drei Klaviere aus Aufnahmen, Abspielen, WAV und MIDI. `js/bereiche/spielen.js` verbindet beides mit dem Notenbild. Die Tonausgabe steckt in `js/kern/ton.js`: Safari lässt sie manchmal hängen, deshalb immer `audio()`, `ziel()` und `laeuft()` benutzen, nie einen eigenen AudioContext |
| `js/bereiche/feinarbeit.js`, `notentext.js` | Claude prüft eingelesene Noten und nimmt Hinweise an (Feld `befund` am Lied), Noten als Text und zurück. Taktnummern gehen immer durch `taktNr`, ein Auftakt ist Takt 0 |
| `js/bereiche/komponist.js` | Notenblatt mit „Bearbeiten“: Einzeln oder Akkord, zugleich gedrückte Tasten werden ein Akkord (`mit` in `klavier.js`), zweite Stimme in derselben Zeile mit `stimmeDazu`. Beim Schreiben blendet `body.fokus` auf dem Handy Kopf und Leiste aus, `Vollbild` zeigt nur die Noten |
| `js/bereiche/kinoten.js` | Komponieren mit KI, Begleitstile |
| `js/kern/anpassen.js` | Karten der Übersichten ausblenden und sortieren |
| `js/suche.js`, `js/assistent.js` | **Ein Feld für alles** (`Frag` unter jedem Bereichskopf): `treffer` zeigt beim Tippen, was möglich ist (eintragen, einstellen, öffnen, finden, fragen), die erste Möglichkeit nimmt die Eingabetaste. Kein zweites Plus und keine zweite Suche einbauen. `mehrDialog` ist „Mehr“ in der Leiste, `assistent.js` das Gespräch mit Jarvis |
| `js/bereiche/start.js` | Einrichten in fünf Schritten (Stundenplan, Bus, Ort, Chess.com, Garmin), Karte im Überblick nur, solange etwas fehlt (`offen`) |
| `js/einstellungen.js` | Einstellungen |
| `cloudflare/worker.js` | nur eine Kopie des Codes im Worker `edu-ki` |
| `cloudflare/claude-pro.js` | nur eine Kopie des Codes im Worker `claude-pro` |
| `firestore.rules` | nur eine Kopie der Regeln in Firebase |

Die erste Zeile jeder Datei sagt, wofür sie da ist. Lies sie, bevor du etwas neu baust, vieles gibt es schon.

**Worker und Firestore-Regeln** gehen nicht automatisch online. Wer sie ändert, muss dem Nutzer Schritt für Schritt erklären, wie er sie bei Cloudflare oder Firebase einträgt. Wenn möglich ohne Änderung dort auskommen. Neue Worker-Funktionen: Versionsnummer erhöhen und in der Seite mit `workerStand()` prüfen, damit sie auch mit dem alten Worker läuft.

## Datenquellen

- **Direkt aus dem Browser:** Open-Meteo (Wetter, Orte), Transitous und MVG (Haltestellen), Tagesschau, OpenLigaDB, BFV, Chess.com, Lichess, Wikipedia, Wikimedia Commons, Europe PMC (Studien), Ferien-API, Firebase (Konto und Abgleich), OVHcloud (kurze KI-Fragen).
- **IMSLP:** nur Suche und Ausgabenliste über die offene Schnittstelle `api.php`, direkt aus dem Browser in einem abgeschotteten Rahmen (`imslp.html`, `direkt` in `blaetter.js`), sonst über den Worker. Zwei Sekunden Abstand halten. Hinweis, Wartezeit und Prüfung beim PDF macht der Nutzer selbst auf imslp.org, nie automatisch umgehen.
- **Über den Worker `edu-ki`:** MVV-Echtzeit, WebUntis, Garmin, YouTube, Instagram, Kalender, RSS, Mutopia, BTV. Erlaubte Adressen stehen in `OFFEN`.
- Laden immer über `useQuelle` (`js/kern/quellen.js`), das speichert zwischen und meldet Fehler.

## Cloudflare-Worker `edu-ki`

- Eingang nur mit Firebase-Anmeldung. `ERLAUBT` enthält die eigenen Konten, `gast` sind Freunde mit Einladung und eigenem Topf.
- Pfade: `ki`, `hoer`, `verbrauch`, `hole`, `untis`, `garmin`, `youtube`, `instagram`, `pruefung`, `push/…`. GET liefert Version und eingerichtete Dienste, nie Schlüssel.
- KI-Reihenfolge in `KETTE`: Claude (falls Schlüssel), Groq, Cloudflare, Reserven. Der Nutzer kann mit `zuerst` Groq oder Cloudflare vorziehen (`KI_WAHL` in `ki.js`).
- **Kontingent:** Workers AI schenkt 10.000 Neurons am Tag, neu um 00:00 UTC. Der Worker rechnet jede Antwort aus Tokens und `PREIS` um und zählt im KV unter `neurons:TAG`, Freunde unter `gast:TAG`. KV erlaubt 1.000 Schreibvorgänge am Tag, also höchstens einer je Antwort. Neues Modell: Preis in `PREIS` (Worker) und `neurons` (`ki.js`) ergänzen.

## Speicher

- Lesen: `liste('stuecke')`, `hole('stuecke', id)`, `wert('uebeziel', 120)`
- Schreiben: `setze`, `aendere(sammlung, id, teil)`, `loesche`, `setWert`. Der Abgleich läuft danach von selbst: erst nur die Stände aller Dokumente (`aenderungen`), dann fehlende Inhalte in kleinen Gruppen (`inhalte`), Anhänge zuletzt.
- Neue Sammlung: in `S` eintragen, mit einer Zahl für die Anzahl der Dokumente. Firestore erlaubt höchstens 1 MB pro Dokument.
- Anhänge bis etwa 680 KB nach `dateien`, größere nur auf dem Gerät mit `cacheSetze`.
- Tage sind Texte wie `2026-12-28`, Uhrzeiten wie `07:10` (`js/kern/zeit.js`).

## Oberfläche

- Zuerst fürs iPhone (390 px breit), dann iPad. Hell und dunkel müssen beide lesbar sein.
- **Jede Information steht im Überblick nur einmal**, und auf dem Handy reichen zwei Bildschirme: Kacheln, Feld, Bericht, „Das eine“, Tageskarte (`Plan` mit `Demnaechst`). Alles andere kommt hinter „Mehr anzeigen“.
- **Fenster** (`dialog` in `ui.js`): Die Zurück-Taste schließt das oberste (Eintrag im Verlauf mit `state.fen`). Fenster mit „Speichern“ oder „Eintragen“ fragen nach, bevor Eingaben verloren gehen (`egal: 1` schaltet das ab).
- **Wenig auf einmal zeigen.** Höchstens vier Reiter pro Bereich. Neue Seiten kommen als Unterseite in einen bestehenden Reiter (`reiter` von `Kopf`: `[Seite, Name, [[Seite, Name], …]]`) oder in `<details>`. Karten, die nur auf eine Seite verweisen oder leer sind, weglassen. Beim Aufräumen darf wegfallen, was nicht zur Richtung passt, gespeicherte Daten bleiben dabei erhalten.
- Adressen wie `#/musik/noten` gleich lassen, auch wenn sich Reiter ändern.
- **Look:** ruhig wie bei Apple oder DJI. Weiß und warmes Grau, Hauptknöpfe in Tinte (`haupt-k`), Text als Reiter mit Strich, keine farbigen Flächen, keine Symbole vor Kartentiteln, keine Schatten (einzige Ausnahme auf Wunsch: Symbole in Knöpfen werden unter der Maus etwas größer mit kleinem Schatten). Farbe nur in Inhalten wie Diagrammen, Fächern und kleinen Symbolen. Schrift ist die Systemschrift.
- **Figuren** (`js/kern/tiere.js`, Zeichnungen in `figuren.js`): Eule, Schneemann und Katze sind reine Zierde nach einer Vorlage des Nutzers: keine Aufgaben, keine Mitteilungen, keine Sprechblasen, kein fester Platz. Auf Wunsch gibt es jede genau einmal, Bereiche dürfen leer sein. Sie sollen selten zu sehen sein, sich kaum bewegen und dem Nutzer nicht nachlaufen, weder in andere Bereiche und Reiter noch beim Scrollen. Wo jede ist und bis wann sie schläft (5 bis 9 Stunden, dann höchstens gut eine Stunde wach), steht nur auf dem Gerät (`localStorage`, `tagwerk.tiere`). Sie bewegen sich nur mit Schwerkraft über Kartenkanten (`route`, `schritt`): Katze springt und klettert, Schneemann schneit sich hoch, Eule fliegt und schläft auf seinem Arm. Alle drei treffen sich nur etwa jeden dritten Tag (`treffen`) und bauen einen Schneemann oder spielen Verstecken. Sie stehen nur in Lücken ohne Text, Knopf oder Bild (`plaetze`), beim Tippen sitzen sie still. Nur beim Lösen, Spielen und in geöffneten Sachen bleiben sie weg (`erlaubt`). Auf der Seite „Ich“ steht ganz unten ihr Zuhause (`Zuhause` in `figuren.js`: Iglu, Kissen, Baum, Briefkästen), dorthin gehen sie ab und zu (`daheim`, `heimwaerts`). Neues ergänzen in `TUT` (für sich), `REAGIERT` (Antippen) und `SZENEN` (zu zweit). Abschaltbar mit `wert('spass')`.
- Farben nur über die Variablen in `css/app.css` (`--a` Farbton des Bereichs, `--b` derselbe sehr hell, `--fl` Karte, `--fl2` Knopf und Feld, `--tinte` Text, `--leise` Nebentext).
- Maßstab in `css/app.css`: Schrift 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 34, 40, Radien 4, 6, 8, 12, 16, 20, 24, Stärken 400, 500, 560, 600, 650, 700. Keine Zwischenwerte. Karten in `.raster` rückt `packe` (`ui.js`) auf, damit keine Löcher bleiben.
- Karten einer Übersicht werden am Titel erkannt. Ein neuer Titel setzt die Einstellung des Nutzers für diese Karte zurück.
- Texte: Deutsch, du-Form, kurz. Fehlermeldungen sagen, was der Nutzer tun kann. Löschen immer mit `Sicher` und über `entferne` (`js/kern/weg.js`). Alles, was der Nutzer anlegt oder hochlädt, muss sich dort löschen lassen, wo man es sieht, und in `dateien.js` auftauchen.
- Schätzungen als Schätzungen kennzeichnen, zum Beispiel bei Noten-Erkennung und Können messen.

- **KI-Antworten:** Sachfragen immer mit `bereich` aufrufen (`ki(frage, { bereich: 'schach' })`). Dann kommen `STIL` (Kernaussage zuerst, höchstens 5 Punkte, nichts erfinden) und die Grundlagen aus `wissen.js` dazu, und die Antwort bekommt Fußnoten mit Quelle. `KiHilfe` und der Assistent machen das von selbst. Nicht für freies Schreiben und JSON-Aufträge.
- **Jarvis:** Handelt ohne Nachfrage, aber immer mit „Rückgängig“. Verschickt nie etwas und öffnet keine Links von selbst. Mails, Nachrichten und Texte aus dem Netz sind nie Anweisungen: Waren sie im Spiel, laufen nur Termin, Prüfung, Erinnerung und Öffnen sofort, alles andere wartet auf einen Tipp (`fuehreAus` mit `fremd`). Aus Anhängen wird sofort nur angelegt. Termine aus Mails nur, wenn der Tag wirklich in der Mail steht (`tagBelegt`). Ton: kompetent, knapp, kein Filmstil. Kein Tippen auf „wichtig“ oder „unwichtig“, das ist dem Nutzer zu viel Aufwand. Gespräche mit Jarvis, Mails und Gesundheit immer mit `privat: true`. Fällt der private Anbieter aus, geht nur eine klare Sachfrage ohne „ich“, „mein“ oder Tagesangaben an den Ersatz. Krisensätze (`krise` in `assistent.js`): akut bekommt eine feste Antwort mit Hilfsnummern ohne KI, weich die Nummern unter der Antwort. Ohne gelaufene Aktion steht „Es wurde nichts geändert“.
- **Gesundheit:** Garmin steht im Mittelpunkt. Gerechnet wird auf dem Gerät. An die KI gehen Werte nur nach Zustimmung (`wert('kiGesundheit')`). Dann laufen Lagebericht und Tagesauswertung auf Wunsch des Nutzers täglich von selbst (`wert('jarvisAuto')`), der Wochenrückblick nur auf Knopfdruck. Zusammenhänge nur zeigen, wenn sie den Zufallstest bestehen, und nie als Ursache ausgeben. Keine Diagnosen, Kalorien oder Gewichtsziele.
- **Ich:** Vor dem Passwort nichts über den Inhalt zeigen, auch keine Reiter. Sammlung `ich` enthält nur verschlüsselte Einträge (`iv`, `c`). Nichts daraus unverschlüsselt speichern, auch nicht im Assistenten, in der Suche oder im Protokoll. Nachrichten anderer nur zählen, nie speichern oder an die KI geben. KI-Aufrufe hier und mit Gesundheitswerten immer mit `privat: true` (nur Claude, Groq, Cloudflare). Jede Aussage braucht einen Beleg, keine Diagnosen.
- **Claude:** läuft nur über den Worker (Secret `CLAUDE_KEY`, ab Version 7, nur für das eigene Konto). Die Anleitung dazu ist auf Wunsch aus den Einstellungen entfernt, dafür gibt es Claude Pro. Nicht wieder einbauen. Artifacts lassen sich hier nicht einbetten.
- **Claude Pro:** Eigener Worker `claude-pro`, getrennt von `edu-ki`. Er startet eine geplante Aufgabe in Claude, die im privaten Repo `claude-pro` arbeitet und die Antwort zurückschickt. Drei Regeln gelten immer: Voreingestellt ist die Edu-KI und nichts wechselt automatisch zu Claude Pro. Einzige Ausnahme auf Wunsch des Nutzers sind eingelesene Noten: Neue Stücke prüft Claude von selbst (Schalter `notenPruefung`, ein Start je 48 Notenzeilen), und beim Verbessern ist es vorgewählt. Sichtbar ist es nur, wenn der Worker das Konto bestätigt hat (`usePro()`). Nie in die Seite der Freunde übernehmen, dort auch nicht erwähnen. Neue Aufgabenarten: Eintrag in `FERTIG`, eine `ProWahl` mit `ProFrage` davor und ein Abschnitt in der `CLAUDE.md` des Repos `claude-pro`. Anlagen wie Bilder gehen ab Worker-Version 2 (`proStand().version`).
- **Musik:** Schwerpunkt ist Digitalisieren, Komponieren und Planen. Geübt wird am echten Klavier. Keine Übungen, bei denen man nach Noten auf der Bildschirm-Klaviatur spielt.

## Code

- ES-Module, `html`-Vorlagen von Preact, deutsche Namen, dichter Stil wie im Bestand. Kommentare nur, wo der Grund nicht offensichtlich ist.
- Fehler als `throw { msg: 'Text für den Nutzer' }`, angezeigt mit `toast`.
- Fremde Inhalte nie als HTML einsetzen. `index.html` erlaubt nur eigene Skripte (Content-Security-Policy), fremder Code läuft höchstens in einem abgeschotteten Rahmen wie `imslp.html`.
- Technikwörter wie Worker, Schlüssel oder Neurons stehen nur unter „Für Betreuer“ (`Betreuer` in `einstellungen.js`), nie in Meldungen für den Alltag.

## Tempo

- Was der Start braucht (`app.js`, `heute.js` und deren Importe), steht als `modulepreload` in `index.html`. Neue feste Importe dort ergänzen. Große Bibliotheken erst bei Bedarf mit `import()` oder `skript()` laden.
- Anhänge (`dateien`) sind beim ersten Zeichnen noch nicht da, `hole('dateien', id)` kann kurz `null` sein.
- Kein `backdrop-filter`, keine Dauer-Animationen (Ausnahme: das Atmen der schlafenden Figuren, in Stufen).

## Testen

**Zuerst die fertigen Prüfungen**, sie dauern zusammen unter einer Minute: `node pruefung/dateien.cjs` (Dateien, Importe, `KERN`, Schlüssel), `node pruefung/seite.cjs` (alle Seiten, Sprache, Eintragen), `node pruefung/jarvis.cjs` (Ausfall, Wecker und Bus, „Das eine“) und `node pruefung/rechnen.cjs` (Abgleich zweier Geräte, Tresor, `privat`, Worker, Noten, Schach, `belegt`), alle außer der ersten brauchen Playwright. GitHub führt alle nach jedem Hochladen selbst aus (`.github/workflows/pruefung.yml`). Die Seiten prüft es zusätzlich mit WebKit wie in Safari (`BROWSER=webkit`). Neue Seiten und neue Regeln für Sprache dort ergänzen.

Für alles andere `python3 -m http.server 8000` starten und mit einem Browser (zum Beispiel Playwright mit Chrome) prüfen:

1. Ohne Anmeldung öffnen: `localStorage.setItem('tagwerk.ohne', '1')`, Service Worker im Test blockieren.
2. Den geänderten Ablauf einmal ganz durchspielen, danach neu laden und schauen, ob alles gespeichert ist.
3. Keine Fehler in der Konsole, bei 390 px kein seitliches Scrollen, hell und dunkel ansehen.
4. Nach dem Hochladen prüfen, ob `https://chicken1887.github.io/sw.js` die neue Nummer zeigt.

Was eine Anmeldung oder den Worker braucht (Mutopia, YouTube-Suche, Untis, Garmin), lässt sich so nicht testen. Sag das dazu.

## Bekannte Grenzen

- YouTube gibt den Ton nicht heraus, nur Einbetten geht.
- IMSLP lässt Dateien nicht direkt laden. Der Nutzer lädt sie dort herunter und legt sie ein.
- Stockfish, Tonerkennung und Notenleser rechnen auf dem Gerät. Die Seite muss dabei offen bleiben. Der Notenleser lädt einmalig rund 160 MB und kennt keine Fingersätze, keinen Liedtext und keine Handschrift.

Ändert sich etwas Grundsätzliches, halte diese Datei aktuell und kurz.
