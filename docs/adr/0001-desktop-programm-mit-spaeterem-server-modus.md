# Desktop-Programm mit lokalem Welt-Ordner, später Server-Modus statt Sync

Die App ist ein Electron-Programm. Eine **World** ist ein Ordner mit einer SQLite-Datei und den Bildern. Im Programm läuft ein kleiner Server, und die Oberfläche spricht nur über ihn mit den Daten. Später läuft derselbe Server auf einem echten Server (VPS), und alle **Authors** verbinden sich dorthin. Es gibt zu jeder Zeit genau eine Quelle der Wahrheit, entweder den lokalen Ordner oder den Server. Abgleichen zweier Kopien (Sync) gibt es bewusst nicht. Bis zum **Server Mode** gilt der **Handover**.

## Considered Options

- **Docker + PostgreSQL** (Antigravity-Stand und Architektur v1.3): Für zwei Leute zu schwer zu betreiben. Der Nutzer will ausdrücklich weg von Docker.
- **Desktop-App mit späterem Sync**: Offline-Änderungen zweier Leute zusammenzuführen ist der schwierigste Teil überhaupt und für zwei Autoren nicht nötig.
- **Tauri statt Electron**: kleiner, aber das Backend wäre Rust. Mit Electron gibt es eine Sprache (TypeScript) für alles.

## Consequences

Offline an einer Server-Welt weiterschreiben geht nicht. Die SQLite-Datenbank und alle Datumswerte müssen ohne PostgreSQL-Sonderfunktionen auskommen.
