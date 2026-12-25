# Builderr Server in Portainer

1. Ermittle auf dem VPS die Tailscale-IPv4 mit `tailscale ip -4`.
2. Lege die Host-Ordner für Daten und Sicherungen an. Der Container läuft als UID/GID 1000. Gib dieser Kennung Schreibrechte für beide Ordner. Für die Standardpfade geht das mit `sudo install -d -o 1000 -g 1000 /srv/builderr/data /srv/builderr/backups`.
3. Lege in Portainer unter **Stacks → Add stack** einen Stack namens `builderr` an. Füge [docker-compose.yml](docker-compose.yml) im Web-Editor ein. Ersetze `100.x.y.z` durch die Tailscale-IP und passe bei Bedarf Port und Host-Ordner an. Wähle **Deploy the stack**.
4. Öffne von einem Gerät im Tailscale-Netz `http://<Tailscale-IP>:8787/api/version`. Die Antwort enthält die Schnittstellen-Nummer in `interfaceVersion` und die Kennzeichnung `testServer: false`.

Damit Portainer das Image ohne Registry-Anmeldung ziehen kann, muss das Paket `builderr-server` auf GitHub öffentlich sein. Falls GitHub das Paket bei der ersten Veröffentlichung privat anlegt, stellt der Paketbesitzer in den Paketeinstellungen die Sichtbarkeit einmalig auf **Public**.

Die Stack-Vorlagen sind für einen Docker-Standalone-Endpunkt in Portainer gedacht. Das erste registrierte Konto wird Server Admin.

## Updates

Watchtower prüft täglich um 02:00 Uhr (Europe/Berlin) nur den Builderr-Dienst dieses Stacks. Für Updates per Hand setze das Label `com.centurylinklabs.watchtower.enable` bei `builderr` auf `"false"`. Du kannst den Watchtower-Dienst auch ganz aus der Vorlage entfernen.

Für ein sofortiges Update öffne den Stack in Portainer, wähle **Pull and redeploy** im Menü des Stacks oder aktiviere im Editor beim erneuten Bereitstellen **Re-pull image**. Der Start mit einer anderen Version sichert die vorhandenen Daten, bevor die Welt-Dateien umgebaut werden. Schlägt die Sicherung fehl, erscheint ein Fehler im Container-Log und der Server stoppt vor dem Umbau.

## Test-Server

Lege einen zweiten Stack `builderr-test` mit [docker-compose.test.yml](docker-compose.test.yml) an. Ersetze die Tailscale-Adresse und `pr-NUMMER` durch den Tag des gewünschten Pull Requests, etwa `pr-123`. Verwende eigene Host-Ordner mit Schreibrechten für UID/GID 1000. Der Test-Server antwortet standardmäßig auf Port 8788 mit `testServer: true`. Aktualisiere das Test-Image bei neuen Änderungen im PR per **Pull and redeploy**.

## Sicherungen

- `/data` enthält die laufenden Daten. Unter `worlds/<Weltordner>` liegen die Welt-Datei und die Bilder. Die Server-Datenbank liegt als `server.sqlite` daneben.
- `/backups` entspricht im Hauptstack standardmäßig `/srv/builderr/backups`. Jede fertige Sicherung hat einen Ordner mit Datum und Uhrzeit in UTC und enthält die gesicherten Weltordner samt Originalbildern und Vorschauen sowie die Server-Datenbank.
- `BACKUP_SCHEDULE` verwendet fünf numerische Cron-Felder in der Zeitzone aus `TZ`. `BACKUP_KEEP` legt fest, wie viele automatische Sicherungen der Server behält, also die nach Zeitplan und die vor einem Update. Standard sind 03:00 Uhr und 14 Sicherungen. Der Container meldet Erfolg und Fehler im Log.
- **Back up now** in den Server Settings legt sofort eine Sicherung an. Ihr Ordner endet auf `-manual`. Sie zählt nicht zu `BACKUP_KEEP`, der Server behält davon die letzten drei.
- Eine gelöschte Welt kommt weiter in jede neue Sicherung, bis der Server sie nach 30 Tagen endgültig entfernt. In den älteren Sicherungen bleibt sie.
- Lässt sich eine Welt-Datei nicht lesen, schlägt die ganze Sicherung fehl. Das ist Absicht, damit es auffällt. Spiele die Welt dann zurück oder lösche sie. Danach laufen die Sicherungen wieder.
- **Das VPS-Backup um 04:00 Uhr muss den Host-Ordner für die Sicherungen mitnehmen.** Nimm auch den Datenordner in das VPS-Backup auf. Die konsistenten SQLite-Kopien findest du im Sicherungsordner.

## Sicherung zurückspielen

Eine gelöschte Welt holst du in den ersten 30 Tagen ohne Sicherung zurück: in Builderr unter **Recently deleted → Restore**. Die Anleitungen hier sind für den Fall, dass Inhalte in der Welt oder der ganze Server auf einen früheren Stand sollen.

Der heutige Stand kommt dabei in einen Ordner `vorher-…` neben `data`. Lösche ihn erst, wenn alles stimmt. Führe die Befehle auf dem VPS aus (SSH), nicht in der Container-Konsole. Liegen deine Host-Ordner woanders, passe die erste Zeile an, beim Test-Server auf `/srv/builderr-test`.

Die Befehle kopieren zuerst die Sicherung und tauschen erst am Ende. Am Schluss steht **Fertig**. Steht es nicht da, ist in `data` noch alles wie vorher, und du kannst den Server wieder starten. Meistens stimmt dann der Name der Sicherung oder die Kennung nicht, oder der Platz reicht nicht (`df -h /srv/builderr`, frei sein muss so viel, wie die Sicherung groß ist). Einen halb kopierten Ordner `vorher-…` kannst du danach löschen.

Vorher in beiden Fällen:

1. Alle schließen die Welten in Builderr. Was danach noch geschrieben wird, geht verloren.
2. Zeige die Sicherungen mit `ls /srv/builderr/backups` an und kopiere den Namen der gewünschten. Die Uhrzeit im Namen ist UTC, im Winter eine Stunde und im Sommer zwei Stunden früher als bei uns.
3. Wähle in Portainer **Containers → builderr → Stop** und warte, bis der Container steht.

### Eine einzelne Welt zurückspielen

Inhalt und Bilder der Welt kommen aus der Sicherung. Konten, Owner und Members bleiben, wie sie heute sind. Die Kennung der Welt steht im Container-Log unter **Server worlds** neben ihrem Namen. Die Liste entsteht beim Start des Servers, für eine neuere Welt starte ihn vorher einmal neu. Bei einer beschädigten Welt fehlt der Name, neben der Kennung steht **World Mirror failed**.

Trage in den ersten Zeilen Sicherung und Kennung ein:

```sh
cd /srv/builderr
BACKUP="2026-12-25T02-00-00.000Z-kennung"
WORLD="kennung-der-welt"
ALT="vorher-$(date +%F-%H%M%S)"

sudo test -f "backups/$BACKUP/worlds/$WORLD/world.sqlite" \
  && sudo test -d "data/worlds/$WORLD" \
  && sudo mkdir "$ALT" \
  && sudo cp -a "backups/$BACKUP/worlds/$WORLD" "$ALT/neu" \
  && sudo chown -R 1000:1000 "$ALT/neu" \
  && sudo mv "data/worlds/$WORLD" "$ALT/" \
  && sudo mv "$ALT/neu" "data/worlds/$WORLD" \
  && echo "Fertig. Der vorherige Stand liegt in $ALT"
```

Erscheint **Fertig**, wähle in Portainer **Start** und prüfe die Welt in Builderr.

Hat der Server die Welt schon endgültig entfernt, kennt er sie nicht mehr, und dieser Weg geht nicht. Steckt sie noch in einer Sicherung, kopiere ihren Ordner aus `backups/<Sicherung>/worlds/` auf deinen Rechner. Öffne ihn in Builderr mit **Open world folder** und lade die Welt über **Upload to server…** neu hoch. Members fügst du danach neu hinzu.

### Den ganzen Server zurückspielen

Alle Welten, Konten, Rechte und Members kommen aus der Sicherung. Es gelten auch wieder die Passwörter von damals. **Ein Konto, das du seitdem deaktiviert hast, ist wieder aktiv, und ein seitdem entzogener Zugriff gilt wieder.** Auch beendete Anmeldungen von damals gelten wieder. Prüfe Konten und Rechte nach dem Start in den Server Settings, und setze bei einem Konto, dem du nicht mehr traust, das Passwort zurück. Das beendet alle seine Anmeldungen. Konten und Welten, die erst nach der Sicherung entstanden sind, fehlen.

Stand eine Welt in der Sicherung schon als gelöscht und sind ihre 30 Tage inzwischen vorbei, entfernt der Server sie gleich beim Start. In der Sicherung selbst bleibt sie. Brauchst du sie, hol sie wie oben beschrieben mit **Open world folder** aus dem Ordner der Sicherung.

```sh
cd /srv/builderr
BACKUP="2026-12-25T02-00-00.000Z-kennung"
ALT="vorher-$(date +%F-%H%M%S)"

sudo test -f "backups/$BACKUP/server.sqlite" \
  && sudo cp -a "backups/$BACKUP" "$ALT-neu" \
  && { sudo test ! -d data/views || sudo cp -a data/views "$ALT-neu/views"; } \
  && sudo chown -R 1000:1000 "$ALT-neu" \
  && sudo mv data "$ALT" \
  && sudo mv "$ALT-neu" data \
  && echo "Fertig. Der vorherige Stand liegt in $ALT"
```

Erscheint **Fertig**, wähle in Portainer **Start**. Beim ersten Start legt der Server von selbst noch eine Sicherung an. Die Anordnung in Network, Family Tree und Structure steht nicht in den Sicherungen, deshalb übernehmen die Befehle sie aus dem bisherigen Stand.

Nach dem Zurückspielen schreibt auch der World Mirror den älteren Stand auf GitHub.

## Passwort zurücksetzen

Öffne für den Builderr-Container **Console** in Portainer und führe `builderr reset-password <E-Mail>` aus. Der Befehl zeigt ein neues Passwort an und beendet alle bisherigen Anmeldungen dieses Kontos. Gib das neue Passwort nur an den betreffenden Autor weiter. Es reicht nur zum Anmelden: Danach verlangt Builderr ein eigenes Passwort, vorher lässt sich keine Welt öffnen. Ein deaktiviertes Konto bleibt auch mit neuem Passwort deaktiviert.

## World Mirror einrichten

Der Server schreibt ausgewählte Welten als Markdown auf GitHub. **Verwende ein eigenes privates Repo nur für den Spiegel.** Builderr löscht auf dem Zielbranch alle Dateien, die es nicht selbst erzeugt. Bearbeite die Welt ausschließlich in Builderr. Einträge im Papierkorb, Bilder und Karten fehlen im Spiegel. Frühere Inhalte bleiben in der Git-Historie erhalten, auch wenn du den Zugriff abschaltest. Behalte deine Sicherungen.

### Erst am Test-Server ausprobieren

1. Klicke auf GitHub oben rechts auf **+ → New repository**. Wähle den Besitzer, gib als **Repository name** etwa `worldbuilding-stand-test` ein und wähle **Private**. Lass README, .gitignore und Lizenz aus. Klicke auf **Create repository**.
2. Öffne dein Profilbild → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**. Vergib einen Namen, etwa `Builderr Test`. Wähle unter **Expiration** den Wert **No expiration** und unter **Resource owner** den Besitzer des Repos. Wähle bei **Repository access → Only select repositories** ausschließlich das neue Repo. Klicke auf **Permissions → Add permissions → Repository → Contents** und stelle **Read and write** ein. Lass die übrigen Rechte unverändert. Klicke auf **Generate token**, bestätige und kopiere den Token. Gib ihn keiner KI.
3. Öffne in Portainer **Stacks → builderr-test → Editor**. Füge unter **Environment variables → Add an environment variable** den Namen `MIRROR_TOKEN` und als Wert den kopierten Token ein. Entferne im Dienst `builderr-test` unter `environment` das Kommentarzeichen vor `MIRROR_REPO` und `MIRROR_TOKEN` wie in der [Testvorlage](docker-compose.test.yml). Ersetze `besitzer` und den Repo-Namen. Lass `${MIRROR_TOKEN}` im Editor stehen. Klicke auf **Update the stack → Update**. Bis die Kennungen eingetragen sind, bleibt der Spiegel aus.
4. Öffne **Containers → builderr-test → Logs**. Kopiere unter **Server worlds** die ganze Kennung neben Kethra Reach. Öffne wieder **Stacks → builderr-test → Editor**. Aktiviere die Zeile `MIRROR_WORLDS` und ersetze den Beispielwert durch die Kennung. Trenne mehrere Kennungen mit Kommas. Klicke auf **Update the stack → Update**. Öffne erneut **Containers → builderr-test → Logs** und prüfe den Status **mirrored**. Bei **AI Access off** kann der Owner in Builderr über **Settings → World → General → Allow AI Access → Save changes** die Welt freigeben. Die Änderung wird automatisch beim nächsten Lauf berücksichtigt. **not listed** bedeutet, dass die Welt nicht ausgewählt oder der Spiegel aus ist. **deleted** steht bei einer gelöschten Welt. Sie verschwindet aus dem Spiegel und kommt nach dem Zurückholen wieder. In der Git-Historie bleibt sie lesbar.
5. Öffne nach ein bis zwei Minuten das Repo auf GitHub. Beim leeren Repo legt GitHub zuerst die Datei `.builderr-mirror` in einem eigenen Commit an. Der erste Datenlauf schreibt die README und die Weltordner. Standardmäßig gilt der Standardbranch. Mit `MIRROR_BRANCH` kannst du einen anderen Branch wählen. Trage dafür den Namen schon beim ersten Start ein. Dann bleibt auf dem Standardbranch nur das Kennzeichen. Bei einem bereits eingerichteten Repo lege den neuen Branch zuerst auf GitHub über die Branch-Auswahl aus dem Spiegelbranch an. Andere Branches bleiben auf ihrem alten Stand.
6. Folge in der README dem Link zur Welt. Prüfe bei Kethra IV die Links auf andere Einträge. Ändere einen Satz in Builderr und prüfe nach spätestens sechs Minuten den neuen Commit. Bei laufender Arbeit bündelt der Server Änderungen bis zu 30 Minuten. Ohne inhaltliche Änderung bleibt der Zeitstempel des letzten veröffentlichten Stands erhalten. Teste auch Papierkorb, Wiederherstellen und das Abschalten von **Allow AI Access**. Beim nächsten Lauf verschwindet dann der ganze Weltordner.
7. Wiederhole die Schritte für **builderr** mit dem [Hauptstack](docker-compose.yml), einem eigenen privaten Repo wie `worldbuilding-stand`, einem neuen Token und den Kennungen aus dessen Log. Teile niemals Repo oder Token zwischen Test und Produktion.

### KIs lesen lassen

- **ChatGPT** → Profil → **Settings → Apps → GitHub → Connect** bzw. **Manage**. Öffne die GitHub-Konfiguration und füge bei **Only select repositories** das Spiegel-Repo hinzu. Speichere mit **Save**.
- **Claude** → **Projects** → Projekt öffnen → **Add content → GitHub**. Verbinde GitHub und wähle Repo und Dateien aus. Aktualisiere die Projektdateien bei Bedarf über **Sync**.
- **Codex Cloud** → GitHub → Profilbild → **Settings → Applications → Installed GitHub Apps** → bei der Codex-Verbindung **Configure**. Nimm das Spiegel-Repo in **Only select repositories** auf und klicke **Save**.

Teste mit „Lies im Repo worldbuilding-stand die README und nenne mir die Present der Welt.“ Alle mit Repo-Zugriff können alle gespiegelten Welten und frühere Commits lesen.

### Fehler im Container-Log

| Meldung | Was du tun kannst |
|---|---|
| World Mirror off | Prüfe alle drei Pflichtvariablen und den Token-Wert in Portainer. |
| repository must be private | Stoppe die Einrichtung und prüfe den Repo-Namen. Wähle ein privates Ziel. |
| 401/403/404 | Prüfe Besitzer, Repo, Token und Contents-Schreibrecht. Ersetze einen ungültigen Token in Portainer. |
| Target is not a World Mirror | Prüfe Repo und Branch. Wähle ein neues leeres Repo oder einen Spiegel mit Kennzeichen. Füge das Kennzeichen niemals von Hand in ein fremdes Repo ein. |
| World Mirror failed | Prüfe die Welt mit der angegebenen Kennung und die Serverversion. Kann der Server eine Welt nicht lesen, bleibt ihr zuletzt veröffentlichter Stand erhalten. Andere Welten werden weiter aktualisiert. |
| unknown world | Kopiere die Kennung erneut aus dem Log dieses Servers. Wurde die Welt nach 30 Tagen endgültig entfernt, nimm ihre Kennung aus `MIRROR_WORLDS`. |
| GitHub unreachable / rate limit | Prüfe Netz und DNS oder warte auf das nächste GitHub-Zeitfenster. |
| branch changed again | Prüfe, ob ein zweiter Server oder eine andere Person auf denselben Branch schreibt. |

Nach einem Fehler versucht es der Server bei der nächsten Änderung oder spätestens nach 30 Minuten erneut. Fehlt eine Pflichtvariable, stoppt die Übertragung. Bereits veröffentlichte Dateien bleiben dann bestehen.
