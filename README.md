# Grundlage für ein neues Projekt

- `js/verbindung.js`: Konten, Speicher (Firebase) und KI (Cloudflare), fertig zum Einbinden
- `firestore.rules`: Kopie der Regeln, die in Firebase eingetragen sind. Jeder kommt nur an seinen eigenen Bereich.
- `cloudflare/worker.js`: Kopie des Codes, der bei Cloudflare läuft (Worker `edu-ki`)

Nicht ändern, sonst muss etwas von Hand neu eingerichtet werden: Firebase-Projekt `edu-app-45a30`, Adresse des Workers und die Adresse dieser Seite. Der Worker nimmt nur Anfragen von `https://chicken1887.github.io` an.

Das frühere Projekt „Edu“ steht im Verlauf bis Commit `6278fdf`.
