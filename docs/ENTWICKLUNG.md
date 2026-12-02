# Entwicklung

Kurzer Überblick für Coding-Agenten und Neugierige. Begriffe siehe [GLOSSARY.md](../GLOSSARY.md).

## Aufbau

| Ordner | Was drin ist |
|---|---|
| `src/server/` | Der interne Server (ADR 0001). Kein Electron-Code, läuft auch in reinem Node und später auf dem VPS. |
| `src/server/db/` | Welt-Datei öffnen, Struktur-Versionen (`migrations.ts`). |
| `src/server/entry-store.ts` | Einträge: anlegen, umbenennen, Zweitnamen, Papierkorb, Favoriten. |
| `src/main/` | Electron: startet den Server, öffnet das Fenster, nativer Ordner-Dialog. |
| `src/preload/` | Schmale Brücke Fenster ↔ Desktop (nur Ordner wählen/zeigen). |
| `src/renderer/` | Die Oberfläche (React). Holt alle Daten über den Server. |
| `src/shared/` | Was beide Seiten brauchen: Datentypen, Prüfregeln, Fehlercodes. |
| `design/tokens.json` | Export aus dem Design System. `npm run tokens` macht daraus `styles/tokens.css`. |
| `test/` | Schnelle Logik-Tests (unter 1 Sekunde). |
| `scripts/screenshots.mjs` | Startet das echte Programm in der Cloud, klickt alles durch und macht Screenshots. |

## Wichtige Entscheidungen im Code

- **Die Oberfläche wird vom internen Server ausgeliefert**, nicht als Datei geladen. Das Fenster öffnet `http://127.0.0.1:<Port>`. Im Server-Modus öffnet der Browser später dieselbe Adresse auf dem VPS.
- **Zugriff nur für das Programm:** Der Server hört nur auf `127.0.0.1`, auf einem zufälligen Port, und verlangt bei jeder Anfrage ein Geheimnis, das Electron selbst anhängt. Andere Programme und Webseiten auf dem PC kommen nicht an die Daten.
- **SQLite aus Node selbst** (`node:sqlite`), kein Zusatzpaket. Damit muss für Windows nichts nachkompiliert werden, und Tests, Programm und späterer Server nutzen exakt dasselbe.
- **Klassisches Journal statt WAL:** Nach jedem Speichern steht alles in der einen `world.sqlite`. Wichtig, weil der Welt-Ordner zwischen den Autoren weitergegeben wird (Handover).
- **Welt-Datei zu neu:** Hat eine Welt eine höhere Struktur-Version, als das Programm kennt, öffnet es sie nicht, statt sie zu beschädigen. Der andere Autor muss dann erst updaten.
- **Fehler als Codes:** Der Server schickt nur Codes (`world_folder_exists`), die Oberfläche holt den Text aus der Sprachdatei.
- **Typen stehen in der Welt-Datei** (Tabelle `entry_type`, ADR 0005). Die zwölf Grundtypen werden beim Anlegen der Struktur eingetragen, ohne eigenen Namen; ihr Name kommt aus der Sprachdatei. Eigene Typen (M1.3) sind weitere Zeilen mit Namen.
- **Papierkorb heißt nur „markiert“:** Ein Eintrag im Papierkorb behält alles (Name, Zweitnamen, später Text). Gesetzt werden nur `trashed_at`/`trashed_by`. Rückgängig direkt nach dem Löschen geht schon, die Papierkorb-Ansicht kommt in M5.
- **„Zuletzt geändert von“** wird nur bei echten Änderungen gesetzt. Speichern ohne Unterschied und Favoriten zählen nicht.
- **Favoriten liegen in der Welt-Datei, je Autor-Name.** So wandern sie mit dem Welt-Ordner (Handover) und funktionieren später im Server-Modus genauso. Folge: Wer seinen Namen ändert, sieht seine alten Favoriten nicht mehr.
- **Zwei Einträge dürfen gleich heißen** (z. B. zwei „John“), weil Links über die ID gehen (ADR 0004). Zweitnamen dürfen innerhalb eines Eintrags nicht doppelt sein und nicht dem Namen entsprechen.
- **Ein-/ausgeklappte Seitenleisten** merkt sich die Installation (`settings.json`), nicht die Welt: Das ist Geschmack des Autors.
- **Jahreszahlen** sind auf ±250 Millionen begrenzt. Grund: ADR 0003 speichert Sekunden seit Jahr 0 als eine Zahl, und JavaScript rechnet ganze Zahlen nur bis etwa 285 Millionen Jahre exakt.

## Befehle (nur in der Cloud-Umgebung)

```
npm ci                 # Pakete installieren
npm test               # Logik-Tests
npm run typecheck      # Typen prüfen
npm run build          # Programm bauen (nach out/)
xvfb-run -a npm run screenshots   # echtes Programm durchklicken, Bilder nach screenshots/
```

Das Windows-Installationsprogramm baut GitHub (`.github/workflows/windows-installer.yml`). Der neueste Stand von `main` liegt immer unter [Releases → latest](https://github.com/0le-292/worldbuilding/releases/tag/latest).
