# AI Access einrichten

Öffne eine Welt in Builderr. Wähle im Weltmenü **Settings → App → AI Access** und schalte **AI Access** ein. Beim ersten Einschalten entsteht dein persönlicher Zugangsschlüssel. Lass Builderr während des Gesprächs geöffnet.

Die KI kann Einträge suchen und lesen, Verbindungen verfolgen und Fragen zu Zeitpunkten und Zeiträumen beantworten. Sie kann nichts ändern. Papierkorb, Bilder, Änderungsverlauf, Anwesenheit und Mitgliederliste bleiben ausgeblendet. Wenn du die Welt wechselst, beziehen sich neue Abfragen auf die **jetzt geöffnete Welt**. Bereits übermittelte Inhalte können im Chat oder beim Anbieter bleiben.

Unter **Settings → World → General → Allow AI Access** kannst du den Zugang für die Welt mit **Save changes** sperren oder wieder erlauben. Das dürfen bei einer Server-Welt nur Owner und Server Admin. Die Einstellung ist eine Abmachung. Wer die Welt lesen darf, kann Texte weiterhin von Hand kopieren.

## Canon Status

Nutzt die Welt den Canon Status (Welt-Einstellung „Use Canon Status“), liefert die KI zu jedem Eintrag das Feld `canonStatus` mit:

- `idea`: eine Idee, noch nicht entschieden
- `draft`: ein Entwurf, noch nicht entschieden
- `canon`: von den Autoren beschlossen, gilt in der Welt
- `discarded`: verworfen, bleibt nur zum Nachlesen. Gilt nicht in der Welt.

Die Suche `search_entries` kann mit `canon_status` auf einen der vier Werte eingeschränkt werden. `world_overview` zählt die Einträge je Wert. Verworfene Einträge liefert die KI weiterhin, damit sie sie als verworfen erkennen kann. Ist der Canon Status in der Welt ausgeschaltet, fehlen Feld, Zählung und Filter.

## Claude Desktop auf demselben PC

1. Klicke in Builderr auf **Copy for Claude Desktop**. Die Zwischenablage enthält die vollständige Konfiguration einschließlich Schlüssel. Bewahre sie vertraulich auf.
2. Öffne in Claude Desktop **Settings → Developer → Edit Config**. Unter Windows liegt die Datei unter `%APPDATA%\Claude\claude_desktop_config.json`.
3. Ist die Datei leer oder enthält sie nur `{}`, ersetze den Inhalt durch die Zwischenablage. Bei einer vorhandenen Konfiguration übernimm nur den Eintrag `"builderr"` samt Wert in das vorhandene Objekt `"mcpServers"`. Trenne mehrere Einträge mit Kommas. Fehlt das Objekt, ergänze es auf der obersten Ebene. Speichere die Datei.
4. Beende Claude Desktop vollständig, auch im Infobereich der Taskleiste. Starte es erneut. Claude Desktop startet selbst das mitgelieferte Hilfsprogramm. Du brauchst weder Node.js noch npx zu installieren.
5. Frage in einem neuen Chat „Nutze Builderr und nenne mir den Namen und das aktuelle Datum der geöffneten Welt.“ Erlaube die Abfrage `world_overview`. Vergleiche die Antwort mit deiner Welt.

Der lokale Weg nutzt MCP über die Standardein- und -ausgabe des Hilfsprogramms. Die Webseiten und die Cloud-Connectors der Apps von ChatGPT und Claude können den lokalen Zugang auf deinem PC nicht erreichen. Verwende in Claude Desktop die Datei oben. Gib den Port nicht im Internet frei.

## Claude Code

Kopiere mit **Copy for Claude Desktop** dieselbe Konfiguration in eine lokale, private JSON-Datei außerhalb deines Projekts. Starte Claude Code aus dem Ordner mit dieser Datei oder gib den vollständigen Dateipfad an.

```sh
claude --mcp-config builderr.json
```

Prüfe mit `/mcp`, ob Builderr verbunden ist. Alternativ unterstützt Claude Code direktes HTTP mit der unten beschriebenen Adresse und dem Header `Authorization: Bearer <Schlüssel>`.

## Codex im Terminal

Klicke auf **Copy key**. Lies den Schlüssel in PowerShell aus der Zwischenablage in die aktuelle Sitzung ein. Verwende für die URL die Adresse aus **Copy address**. Bei unverändertem Port passt dieser Befehl.

```powershell
$env:BUILDERR_KEY = (Get-Clipboard -Raw).Trim()
codex mcp add builderr --url http://127.0.0.1:47821/mcp --bearer-token-env-var BUILDERR_KEY
codex
```

Prüfe die Verbindung mit `/mcp`. Das Hinzufügen ist einmalig. Setze vor dem nächsten Start in einer neuen Sitzung die Variable erneut. So steht der Schlüssel nicht im Befehlsverlauf.

## Lokale Modelle mit LM Studio

Wähle ein Modell mit Werkzeugunterstützung. Öffne über **Program → Install → Edit mcp.json** die MCP-Konfiguration. Auf demselben PC kannst du die Konfiguration aus **Copy for Claude Desktop** wie oben einfügen. Für eine direkte Verbindung über Streamable HTTP verwende stattdessen **Copy address** und **Copy key**. Ersetze den Platzhalter hinter `Bearer` und passe bei Bedarf die URL an.

```json
{
  "mcpServers": {
    "builderr": {
      "url": "http://127.0.0.1:47821/mcp",
      "headers": { "Authorization": "Bearer <Schlüssel>" }
    }
  }
}
```

Speichere die Datei und aktiviere Builderr in den Werkzeugen des Chats. Stelle die Testfrage aus Schritt 5.

## Anderes Gerät und Fehlerbehebung

- **Anderes Gerät im Tailnet** – Aktiviere **Allow from other devices**. Ersetze in der HTTP-Adresse `127.0.0.1` durch die Tailscale-Adresse des Builderr-PCs (beginnt mit `100.`). Builderr nimmt dann nur Verbindungen an, die über Tailscale (oder von diesem PC) kommen. Über die normale Heimnetz- oder WLAN-Adresse bleibt der Zugang zu, denn dort ginge der Schlüssel unverschlüsselt durchs Netz. Tailscale verschlüsselt die Verbindung selbst.
- **Port belegt** – Wähle einen freien Port und klicke **Apply port**. Aktualisiere die Adresse in allen Clients oder kopiere die Konfiguration erneut. Starte die Clients neu.
- **Schlüssel verloren oder weitergegeben** – Wähle **Regenerate key** und bestätige. Der bisherige Schlüssel wird sofort ungültig. Ersetze ihn in allen Clients. Auch nach einem Wechsel des Installationsorts musst du die Konfiguration für Claude Desktop neu kopieren.
- **Keine Daten oder „Cannot reach Builderr“** – Prüfe, ob Builderr läuft, eine Welt geöffnet ist und beide Schalter für App und Welt eingeschaltet sind. Ist **AI Access** in den App-Einstellungen aus, ist der Port geschlossen: Die KI bekommt dann nur einen Verbindungsfehler, Claude Desktop meldet „Cannot reach Builderr“. Für den Zugriff auf demselben PC bleibt **Allow from other devices** aus.
