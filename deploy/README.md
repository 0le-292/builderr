# Builderr Server in Portainer

1. Ermittle auf dem VPS die Tailscale-IPv4 mit `tailscale ip -4`.
2. Lege die Host-Ordner für Daten und Sicherungen an. Der Container läuft als UID/GID 1000. Gib dieser Kennung Schreibrechte für beide Ordner. Für die Standardpfade geht das mit `sudo install -d -o 1000 -g 1000 /srv/builderr/data /srv/builderr/backups`.
3. Lege in Portainer unter **Stacks → Add stack** einen Stack namens `builderr` an. Füge [docker-compose.yml](docker-compose.yml) im Web-Editor ein. Ersetze `100.x.y.z` durch die Tailscale-IP und passe bei Bedarf Port und Host-Ordner an. Wähle **Deploy the stack**.
4. Öffne von einem Gerät im Tailscale-Netz `http://<Tailscale-IP>:8787/api/version`. Die Antwort enthält die Schnittstellen-Nummer in `apiVersion` und die Kennzeichnung `testServer: false`.

Damit Portainer das Image ohne Registry-Anmeldung ziehen kann, muss das Paket `builderr-server` auf GitHub öffentlich sein. Falls GitHub das Paket bei der ersten Veröffentlichung privat anlegt, stellt der Paketbesitzer in den Paketeinstellungen die Sichtbarkeit einmalig auf **Public**.

Die Stack-Vorlagen sind für einen Docker-Standalone-Endpunkt in Portainer gedacht. Bis M6.2 verfügbar ist, dient die Schnittstellen-Abfrage zur Inbetriebnahme. Konten und der Zugriff auf Server-Welten kommen mit M6.2.

## Updates

Watchtower prüft täglich um 02:00 Uhr (Europe/Berlin) nur den Builderr-Dienst dieses Stacks. Für Updates per Hand setze das Label `com.centurylinklabs.watchtower.enable` bei `builderr` auf `"false"`. Du kannst den Watchtower-Dienst auch ganz aus der Vorlage entfernen.

Für ein sofortiges Update öffne den Stack in Portainer, wähle **Pull and redeploy** im Menü des Stacks oder aktiviere im Editor beim erneuten Bereitstellen **Re-pull image**. Der Start mit einer anderen Version sichert die vorhandenen Daten, bevor die Welt-Dateien umgebaut werden. Schlägt die Sicherung fehl, erscheint ein Fehler im Container-Log und der Server stoppt vor dem Umbau.

## Test-Server

Lege einen zweiten Stack `builderr-test` mit [docker-compose.test.yml](docker-compose.test.yml) an. Ersetze die Tailscale-Adresse und `pr-NUMMER` durch den Tag des gewünschten Pull Requests, etwa `pr-123`. Verwende eigene Host-Ordner mit Schreibrechten für UID/GID 1000. Der Test-Server antwortet standardmäßig auf Port 8788 mit `testServer: true`. Aktualisiere das Test-Image bei neuen Änderungen im PR per **Pull and redeploy**.

## Sicherungen

- `/data` enthält die laufenden Daten. Unter `worlds/<Weltordner>` liegen die Welt-Datei und die Bilder. Die Server-Datenbank liegt als `server.sqlite` daneben, sobald M6.2 sie anlegt.
- `/backups` entspricht im Hauptstack standardmäßig `/srv/builderr/backups`. Jede fertige Sicherung hat einen Ordner mit Datum und Uhrzeit in UTC und enthält die gesicherten Weltordner samt Originalbildern und Vorschauen sowie die Server-Datenbank, sofern vorhanden.
- `BACKUP_SCHEDULE` verwendet fünf numerische Cron-Felder in der Zeitzone aus `TZ`. `BACKUP_KEEP` legt fest, wie viele fertige Sicherungen der Server behält. Standard sind 03:00 Uhr und 14 Sicherungen. Der Container meldet Erfolg und Fehler im Log.
- **Das VPS-Backup um 04:00 Uhr muss den Host-Ordner für die Sicherungen mitnehmen.** Nimm auch den Datenordner in das VPS-Backup auf. Die konsistenten SQLite-Kopien findest du im Sicherungsordner.

## Passwort zurücksetzen

Sobald M6.2 im Image enthalten ist, öffne für den Builderr-Container **Console** in Portainer und führe `builderr reset-password <E-Mail>` aus. Der Befehl zeigt ein Einmal-Passwort an. Gib es nur an den betreffenden Autor weiter.
