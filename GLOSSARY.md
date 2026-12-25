# Builderr

Ein Werkzeug, mit dem zwei Autoren eine Welt für ihre Geschichte festhalten und alles darin miteinander verbinden: Personen, Orte, Organisationen, Ereignisse und die Zeit, in der sie existieren.

Die Begriffe sind englisch, weil Oberfläche und Code englisch sind. Die deutsche Übersetzung steht in Klammern.

## Grundbausteine

**World** (Welt):
Ein abgeschlossener Bestand an **Entries** mit eigenem **Calendar**. Liegt als ein Ordner auf der Platte oder auf einem Server.
_Avoid_: Projekt, Universum, Datenbank

**Entry** (Eintrag):
Alles, was es in einer **World** gibt und worüber man schreibt: eine Person, ein Planet, eine Firma, eine Schlacht, eine Idee. Hat genau einen **Entry Type**, einen Namen, Text und **Fields**.
_Avoid_: Entity, Artikel, Seite, Node, Objekt

**Alias** (Zweitname):
Ein weiterer Name, unter dem ein **Entry** gefunden und verlinkt werden kann.
_Avoid_: Spitzname-Feld, Tag

**Family Name** (Familienname):
Das letzte Wort im Namen eines Characters, dessen Name aus mindestens zwei Wörtern besteht, z. B. „Varos“ in „Kael Varos“ (bei „van der Berg“ nur „Berg“). Kein eigenes Feld. Wird es beim Umbenennen geändert, bietet das Programm an, den **Family Name** bei Verwandten mitzuändern, die über **Relations** der **Relation Group** Family erreichbar sind und denselben **Family Name** tragen.
_Avoid_: Nachname-Feld, Haus, Sippe

**Note** (Notiz):
Ein **Entry** für lose Gedanken, Plot-Ideen und alles, was (noch) kein Ding in der Welt ist.

**Canon Status** (Kanon-Stand):
Wie weit die Autoren einen **Entry** entschieden haben: Idea, Draft, Canon oder **Discarded**. Feste Eigenschaft jedes **Entry** wie der Name, kein **Field**. Neue **Entries** starten mit dem Startwert der **World** (Standard Draft). Lässt sich pro **World** abschalten, dann bleiben die Werte gespeichert, sind aber unsichtbar, und neue **Entries** werden Canon. Nicht verwechseln mit der **Certainty** einer **Relation**: Die sagt, wie sicher etwas *in der Welt* gilt.
_Avoid_: Status (allein), Tag, Kanon-Feld, Certainty

**Discarded** (verworfen):
**Canon Status** eines verworfenen **Entry**, der zum Nachlesen bleibt. Fehlt in den Spezialansichten und in **Needs Work**, steht in Listen grau oder gar nicht. Kein **Trash**: Ein **Discarded**-**Entry** bleibt offen und bearbeitbar. Öffnet man ihn direkt, steht er in seinen eigenen Ansichten (Network, Family Tree, Structure, Place Overview) weiter in der Mitte, nur andere **Discarded**-**Entries** fehlen dort. **World Mirror** und **AI Access** zeigen ihn mit seinem **Canon Status**.
_Avoid_: Archiv, gelöscht, Rejected

**Entry Image** (Eintragsbild):
Das eine Bild eines **Entry**, oben in der rechten Spalte der Eintragsseite, z. B. ein Porträt, ein Planet oder ein Wappen.
_Avoid_: Cover, Banner, Avatar, Thumbnail

**Inline Image** (Bild im Text):
Ein Bild, das im Text eines **Entry** steht, mit optionaler Bildunterschrift.

**Image File** (Bilddatei):
Die Datei hinter einem **Entry Image** oder **Inline Image**. Liegt im Welt-Ordner und bleibt dort, auch wenn kein **Entry** sie mehr benutzt.

## Typen und Felder

**Base Type** (Grundtyp):
Eine der fest eingebauten Arten von **Entries**: Character, Life Form, Place, Organization, State, Event, Vehicle, Item, Technology, Culture, Concept, Note. Ansichten wie der **Family Tree** verlassen sich darauf.
_Avoid_: Klasse, Kategorie

**Entry Type** (Typ):
Die Art eines **Entry**. Entweder ein **Base Type** selbst oder ein eigener Typ, der auf einem **Base Type** aufbaut (z. B. „Raumschiffklasse“ auf Vehicle).
_Avoid_: Kategorie, Klasse

**Template** (Vorlage):
Die Liste der **Fields**, die jeder **Entry** eines **Entry Type** angezeigt bekommt. Jede neue **World** bringt für die **Base Types** Start-Vorlagen mit; ein eigener Typ startet mit einer Kopie der Vorlage seines **Base Type**.
_Avoid_: Schema, Formular

**Field** (Feld):
Eine benannte Angabe an einem **Entry**, z. B. „Schwerkraft“ oder „Staatsform“. Kommt aus dem **Template** oder ist ein **Extra Field**.
_Avoid_: Attribut, Property, Variable

**Field Kind** (Feldart):
Was ein **Field** aufnimmt: Text, Number (mit optionaler Einheit), Yes/No, Choice oder Reference. Wird beim Anlegen festgelegt und danach nicht mehr geändert.
_Avoid_: Datentyp, Feldtyp

**Choice List** (Auswahlliste):
Die **Options**, aus denen ein Choice-**Field** wählt. **Place Kinds** und **Organization Categories** sind gemeinsame Listen der ganzen **World**; jedes andere Choice-**Field** hat seine eigene Liste.
_Avoid_: Enum, Dropdown

**Option** (Auswahlwert):
Ein Eintrag einer **Choice List**, z. B. „Planet“. Einträge merken sich die **Option**, nicht ihren Text, deshalb ist Umbenennen sicher.

**Extra Field** (Zusatzfeld):
Ein **Field**, das nur an einem einzelnen **Entry** hängt und nicht im **Template** steht.
_Avoid_: Custom Field

**Reference Field** (Verweisfeld):
Ein **Field** der Feldart Reference, z. B. „Species“ oder „Capital“. Hält einen oder mehrere andere **Entries** und ist in Wahrheit eine **Relation** eines festen **Relation Type** in fester Richtung. Beim Gegenüber erscheint dieselbe **Relation** in der Liste der Verbindungen.
_Avoid_: Link-Feld, Fremdschlüssel

## Verbindungen

**Relation** (Verbindung):
Eine fachliche Beziehung zwischen zwei **Entries** von einem bestimmten **Relation Type**, mit **Certainty**, optional mit **Role** und **Time Span**. Zwischen denselben zwei **Entries** darf es dieselbe **Relation Type** mehrmals geben, wenn sich ihre **Time Spans** nicht überschneiden (ausgetreten und später wieder eingetreten). Ohne **Time Span** gibt es sie nur einmal.
_Avoid_: Link, Kante, Edge, Beziehung (im Code)

**Connection** (Listeneintrag unter „Relations“):
Ein Listeneintrag auf der Eintragsseite. Zeigt eine gespeicherte **Relation** oder ein abgeleitetes **Sibling** aus Sicht des geöffneten **Entry**.
In der Oberfläche heißt sie „relation“. „Connection“ ist dem Code vorbehalten.

**Relation Type** (Beziehungsart):
Die Art einer **Relation**, z. B. „parent of / child of“ oder „allied with“. Ist entweder **gerichtet** (zwei Beschriftungen, je eine pro Seite) oder **beidseitig** (eine Beschriftung, keine Richtung); in Code und Oberfläche „directed“ bzw. „one-way“ / „two-way“, die Beschriftungen heißen im Code `forward` (aus Sicht der **Source**) und `backward` (aus Sicht des **Target**). Legt außerdem fest, welche **Base Types** auf jeder Seite erlaubt sind (eigene **Entry Types** zählen als ihr **Base Type**), ob Kreise verboten sind und ob ein **Entry** nur ein Ziel gleichzeitig haben darf (ein **State** hat zu jeder Zeit genau eine Hauptstadt, nacheinander aber mehrere).

**Source** / **Target** (Quelle / Ziel):
Die beiden Enden einer **Relation**. In „Mara parent of Kira“ ist Mara die Quelle, Kira das Ziel. Bei beidseitigen **Relation Types** ist die Reihenfolge ohne Bedeutung. Ein **Reference Field** legt fest, welches Ende sein **Entry** ist.
_Avoid_: From/To, Start/Ende (im Code)

**Relation Group** (Beziehungsgruppe):
Eine benannte Sammlung von **Relation Types**, z. B. Family, Personal, Diplomacy. Ordnet die Verbindungen auf der Eintragsseite und dient als Filter im **Network**. Wie die **Relation Types** selbst in den Einstellungen änderbar.
_Avoid_: Kategorie (Verwechslung mit **Organization Category**)

**Sibling** (Geschwister):
Characters mit mindestens einem gemeinsamen Elternteil über „parent of“. Geschwister werden aus den bekannten Eltern außerhalb des Papierkorbs abgeleitet. Haben beide dieselben bekannten Eltern, sind sie Geschwister, auch wenn nur ein Elternteil bekannt ist. Sie sind Halbgeschwister, wenn einer von beiden einen bekannten Elternteil hat, den der andere nicht hat. Die **Relation** „sibling of“ legt man nur an, wenn die Eltern unbekannt sind.

**Role** (Rolle):
Kurzer Text an einer **Relation**, der sagt, was der **Entry** in dieser Beziehung ist, z. B. „Commander“ an „member of“. Etwas anderes als das Feld „Title“ eines Characters, das unabhängig von einer Beziehung gilt.
_Avoid_: Position, Rang, Funktion

**Mention** (Erwähnung):
Ein Verweis auf einen **Entry** im Fließtext. Zählt als eigene, schwächere Form der Verbindung und erzeugt die Liste „mentioned in“. Zeigt den aktuellen Namen des **Entry** oder einen eigenen **Mention Text**.
_Avoid_: Wikilink, Backlink

**Mention Text** (Text einer Erwähnung):
Das Wort, das eine **Mention** statt des Namens zeigt, z. B. „Baron“ für Kael Varos. Bleibt stehen, wenn der **Entry** umbenannt wird. Ohne **Mention Text** folgt die **Mention** jedem neuen Namen.
_Avoid_: Label, Linktext (das wäre der Text eines **Web Link**)

**Link Suggestion** (Linkvorschlag):
Eine Stelle im Text, an der ein Name, ein **Alias** oder der Vorname eines anderen **Entry** steht, ohne eine **Mention** zu sein. Wird im Text markiert und beim genannten **Entry** unter „Not linked“ gezählt. Ist nur ein Hinweis: Erst der Klick eines **Author** macht daraus eine **Mention**, nie das Programm von selbst. Lässt sich pro Name und **Entry** ausblenden (im Code `ignored`) und pro **Author** ganz abschalten. Verglichen wird ohne Akzente, aber mit Groß- und Kleinschreibung; die Vergleichsform eines Namens liefert im Code `linkNameForm`.
_Avoid_: Unlinked Mention (eine **Mention** ist immer verlinkt), Auto-Link, Suggestion (allein, Verwechslung mit **Suggestion List**)

**Web Link** (Weblink):
Ein Verweis im Text auf eine Webseite, mit eigenem angezeigtem Text. Öffnet sich im normalen Browser. Ist keine **Mention** und keine **Relation**.
_Avoid_: Link (allein), URL-Feld

**Suggestion List** (Vorschlagsliste):
Die Liste, die nach `@` oder `[[` im Text aufgeht: **Entries** nach Name und **Alias**, als letzte Zeile „neu anlegen“. Eine Wahl erzeugt eine **Mention**.
_Avoid_: Autocomplete, Dropdown

**Block Menu** (Blockmenü):
Die Liste nach `/` im Text: Überschrift, Liste, Zitat, Trennlinie, Tabelle.
_Avoid_: Slash-Command, Befehlsmenü

**Certainty** (Gewissheit):
Wie sicher eine **Relation** in der Welt gilt: confirmed, rumor oder disputed. Etwas anderes als der **Canon Status** eines **Entry**.
_Avoid_: Status, Confidence

**Married to** (verheiratet mit):
Ein **Relation Type** aus der Startliste für eine Ehe. Wird mit dem Ring-Icon gezeigt. Sein **Time Span** ist die Dauer der Ehe; eine Scheidung ist einfach das Ende dieses Zeitraums. Daneben gibt es „partner of“ für eine Beziehung ohne Ehe, ohne Ring.
_Avoid_: Spouse-Feld, Ehestatus

**Parentage** (Abstammungsart):
Eigenschaft einer „parent of“-**Relation**: biological, adopted, step oder foster. Wird als Wort an der Linie gezeigt, nie als Linienart, denn die Linienart zeigt die **Certainty**. Ein Kind hängt immer an seinen tatsächlichen Eltern, auch wenn nur ein Elternteil bekannt ist.
_Avoid_: Adoptiert-Haken am Eintrag

## Welt-spezifische Typen

**Life Form** (Lebensform):
Eine Art von Lebewesen, intelligent oder nicht: Spezies, Tier, Pflanze.
_Avoid_: Species (als Typname), Rasse, Kreatur

**Place** (Ort):
Ein Ort jeder Größe, von Galaxie bis Gebäude. Seine Größe steht in der **Place Kind**, seine Lage über die **Relation** „located in“.
_Avoid_: Location, Region (als Typname)

**Place Kind** (Ortsart):
Die Größenordnung eines **Place**: Galaxy, Sector, System, Star, Planet, Moon, Station, Region, City, District, Building. Erweiterbar.

**Organization** (Organisation):
Eine Gruppe mit gemeinsamem Zweck, die kein **State** ist: Konzern, Rebellion, Gang, Behörde, Rennclub. Hat beliebig viele **Organization Categories**.
_Avoid_: Fraktion, Gruppe, Faction

**Organization Category** (Organisationskategorie):
Eine Rolle, die eine **Organization** ausfüllt, z. B. Producer, Government, Rebellion, Private Army. Mehrere gleichzeitig möglich.

**State** (Staat):
Ein Gemeinwesen mit Gebiet und Staatsform, das aus **Organizations** besteht und Teil eines anderen **State** sein kann.
_Avoid_: Nation, Reich, Fraktion

**Succession** (Nachfolge):
Wenn aus einem **Entry** ein anderer hervorgeht (eine Rebellion wird ein **State**), entsteht ein neuer **Entry**, verbunden über „successor of“. Der alte **Entry** wechselt nie den Typ.

## Zeit

**Calendar** (Kalender):
Die Zeitrechnung einer **World**: Monate, Tage und Stunden wie auf der Erde und eine eigene Jahreszählung mit **Era Suffix**. Die Jahre reichen von -250000000 bis 250000000 und schließen das Jahr 0 ein. Jahre vor dem Nullpunkt sind negativ (-3000000 GZ).

**Era Suffix** (Ära-Kürzel):
Die Bezeichnung hinter der Jahreszahl, z. B. „GZ“ in „50214 GZ“. Jahre stehen immer ohne Tausenderpunkt, sonst wären sie mit einem Datum verwechselbar.

**Present** (Gegenwart):
Das **World Date**, an dem die Geschichte der **World** gerade steht, z. B. 3.50214 GZ. Welt-Einstellung neben dem **Era Suffix**, mit der Feinheit Jahr, Monat oder Tag. Offene Grenzen („today“) enden hier, und die **Timeline** zeigt an dieser Stelle eine Linie.
_Avoid_: heute (als Datum des Rechners), Now

**World Date** (Weltdatum):
Ein Zeitpunkt im **Calendar** einer **World** mit einer **Date Precision**. So fein angegeben, wie er bekannt ist: nur Jahr, Monat, Tag oder mit Uhrzeit.
_Avoid_: Timestamp, Datum (ohne Präzision)

**Date Precision** (Datumsgenauigkeit):
Wie genau ein **World Date** bekannt ist: exact, circa, between, before oder after. Hat etwas gar kein Datum, ist es **Undated**.

**Date Granularity** (Feinheit) bezeichnet die kleinste angegebene Einheit eines **World Date**. Sie ist Jahr, Monat, Tag oder Minute. Auch ein ungenaues Datum wie „c. 12.3.50214“ hat die Feinheit Tag.

**Time Span** (Zeitraum):
Anfang und Ende einer **Relation**, eines **Event**, einer **Lifespan** oder einer **Existence**. Der Anfang ist ein **World Date** oder **unknown**, nie **open**: Alles hat einmal angefangen. Das Ende ist ein **World Date**, **open** oder **unknown**. Ein **Event** ohne Ende ist ein einzelner Zeitpunkt.

Eine **Boundary** (Grenze) ist der Anfang oder das Ende eines **Time Span**.

Der **Reference Value** (Bezugswert) ist die Zahl einer datierten **Boundary** für Sortierung und Vergleiche. Bei between ist das die Zahl des ersten Datums.

Die **Date Range** (Bereich) ist das Intervall, in dem eine datierte **Boundary** nach ihrer **Date Precision** liegt. Die **Timeline** nutzt es zum Zeichnen. Before und after lassen jeweils eine Seite offen.

**Open** (offen):
Ein Ende, das es noch nicht gibt: Das Bündnis besteht bis zur **Present**. In der Oberfläche „today“.
_Avoid_: unbekannt

**Unknown** (unbekannt):
Eine Grenze, die es gibt, deren Zeitpunkt aber niemand kennt.
_Avoid_: offen, leer

**Ended** (beendet) bezeichnet eine **Relation** mit unbekanntem Ende oder einem datierten Ende vor der **Present**. Der Vergleich verwendet die gröbere **Date Granularity** von Ende und **Present**. Im Code `relationHasEnded`.

**Applies at Present** (gilt bei der Present) heißt, dass eine **Relation** zeitlos ist oder spätestens bei der **Present** angefangen hat und ihr Ende frühestens bei der **Present** liegt. Ein unbekannter Anfang zählt als früher, ein offenes Ende als später. Für jede datierte Grenze gilt die gröbere **Date Granularity** der Grenze und der **Present**. Im Code `relationAppliesAtPresent`.

**Lifespan** (Lebensspanne):
Der **Time Span** eines Characters von Geburt bis Tod („Born – Died“). Gehört fest zum **Base Type** Character und ist kein **Field**.
_Avoid_: Lebensdauer. Wie alt eine **Life Form** typischerweise wird, heißt „Life expectancy“.

**Existence** (Bestehen):
Der **Time Span** einer **Organization** oder eines **State** von Gründung bis Auflösung („Founded – Dissolved“). Gehört fest zum **Base Type** und ist kein **Field**. Sagt nur, wann; wer gegründet hat, sagt die **Relation** „founded by“.
_Avoid_: Lebensdauer, Gründungsdatum-Feld

**Undated** (undatiert):
Ein Character, Event, Organization oder State ohne Zeitangabe. Steht auf der **Timeline** im Bereich „Undated“. Eine **Relation** ohne **Time Span** heißt nicht undated, sondern zeitlos und erscheint nicht auf der **Timeline**.

**Event** (Ereignis):
Ein **Entry**, der zu einem **World Date** oder in einem **Time Span** passiert. Die Zeitangabe gehört fest zum **Base Type** Event und ist kein **Field**.

## Ansichten

**Timeline** (Zeitleiste):
Ansicht aller **Events**, **Lifespans**, **Existences** und **Relations** mit **Time Span** auf einer Zeitachse, in einklappbaren Gruppen.

**Highlight** (Hervorhebung):
Ein **Entry** auf der **Timeline** in der Akzentfarbe, dazu die **Events**, an denen er laut „took part in“ teilnahm, und seine **Relations** mit **Time Span**. Entsteht über „Show on timeline“, wird nicht gespeichert.

**Family Tree** (Stammbaum):
Ansicht der Familien-**Relations** („parent of“, „married to“, „partner of“, „sibling of“) um einen Character, mit getrennt einstellbarer Zahl an Generationen: „Ancestors“ (nach oben) und „Descendants“ (nach unten). Jede Person erscheint höchstens einmal, ein Kind hängt an seinen tatsächlichen Eltern. Wie beim **Network** merkt sich die Installation Tiefe und Schalter pro Start-Person.
_Avoid_: Familienansicht, Genealogie

**Generation** (Generation):
Eine Zeile im **Family Tree**. Die Start-Person steht in Generation 0. Vorfahren stehen darüber, Nachkommen darunter, und Partner und Geschwister stehen nach Möglichkeit nebeneinander.

**Other parent unknown** (weiterer Elternteil unbekannt):
Hinweis an einer Linie im **Family Tree**, wenn genau ein Elternteil bekannt ist. Bei aktivem „Hide uncertain“ zählen nur bestätigte **Relations**.

**Center on…** (Mittelpunkt wechseln):
Öffnet die Suche nach einer anderen Start-Person für den **Family Tree** oder nach einem anderen **State** oder einer **Organization** für die **Structure**. Die Auswahl öffnet die Ansicht als eigenen Schritt im **History**.

**Place Tree** (Ortsbaum):
Die Rangfolge aller **Places** über das „located in“, das bei der **Present** gilt. Steht in der Seitenleiste in der Gruppe „Places“.

**Place Overview** (Ortsübersicht):
Abschnitt auf der Seite eines **Place**, berechnet aus **Relations**: „Inside“ (alle **Places** darin, auch tiefer), „Life forms from here“ („comes from“, auch aus tieferen **Places**) und „Controlled by“ („controls“). Kontrolle wird von übergeordneten **Places** geerbt und mit „via …“ gezeigt; direkte Kontrolle steht darüber und blendet geerbte nie aus.
_Avoid_: Planetenseite, Ortsseite

**Map** (Karte):
Ein Bild, das zu genau einem **Place** gehört, z. B. die Sternenkarte eines Sektors oder der Stadtplan einer City. Jeder **Place** hat höchstens eine **Map**. Das Bild ist eine **Image File** und lässt sich austauschen.
_Avoid_: Karten-Eintrag, Layer, Plan

**Map Version** (Kartenfassung):
Verkleinerte Fassung der **Image File** einer **Map**, höchstens 8192 Pixel an der längsten Seite, im Welt-Ordner unter `images/map/`. Der **Atlas** zeigt sie ab etwa Bildschirmgröße, darunter die kleinere Vorschau. Das Original bleibt unverändert. Fehlt sie (z. B. in einer älteren Kopie), erzeugt der Server sie beim ersten Abruf neu.
_Avoid_: Kachel, Zoomstufe

**Marker** (Markierung):
Ein Punkt auf einer **Map**, der auf einen **Entry** zeigt. Ein **Marker** sagt nur, wo der **Entry** im Bild liegt. Er ist keine **Relation** und legt nie eine an. Seine Lage gilt relativ zum Bild und bleibt beim Austausch des Bildes erhalten. Zeigt er auf einen **Place** mit eigener **Map**, führt er zu dieser **Map**.
_Avoid_: Pin, Pinnadel, Wegpunkt

**Atlas** (Atlas):
Ansicht, die eine **Map** über die ganze Fläche zeigt, mit Zoom, dem Pfad der übergeordneten **Places** mit eigener **Map** und einer Auswahl aller **Maps** der **World**. Erreichbar über die Seitenleiste und über „Map“ auf der Seite eines **Place**.
_Avoid_: Kartenansicht, Map Viewer, Weltkarte

**Show on map** (auf Karte zeigen):
Aktion auf der Eintragsseite und im **Context Menu** eines **Entry**. Öffnet die **Map** mit dem **Marker** und hebt ihn hervor. Bei mehreren Treffern gewinnt die tiefste **Map** im **Place Tree**, bei gleicher Tiefe der zuletzt geänderte **Marker**.

**Not on map yet** (noch nicht auf der Karte):
Liste im **Atlas** mit den **Places**, die bei der **Present** direkt „located in“ dem **Place** der geöffneten **Map** liegen, aber dort noch keinen **Marker** haben. Tiefer liegende **Places** gehören auf die tieferen **Maps**.

**Inside** (Orte darin):
Teil der **Place Overview**. Gruppiert alle enthaltenen Orte nach **Place Kind**. Orte ohne Ortsart stehen unter „Other“. Bei einem tiefer liegenden Ort nennt „in …“ seinen direkten übergeordneten Ort.

**Life forms from here** (Lebensformen von hier):
Teil der **Place Overview** für **Life Forms** mit „comes from“. „from …“ nennt den tiefer liegenden Herkunftsort. Auch beendete Herkunftsverbindungen bleiben sichtbar.

**Controlled by** (kontrolliert von):
Teil der **Place Overview** für „controls“-Verbindungen von **States** und **Organizations**, mit **Time Span** und **Certainty**. „via …“ nennt den übergeordneten Ort, von dem die Kontrolle geerbt wird.

**Structure** (Aufbau):
Ansicht um einen **State** oder eine **Organization** über „part of“ und „vassal of“. Jeder **Entry** erscheint einmal und kann mehrere übergeordnete Verbindungen haben. Jedes Kästchen zeigt die **Existence**, **Organization Categories** und die Leitung bei der **Present**. Die Installation merkt sich pro Start-**Entry** die Tiefe nach oben („Above“) und unten („Below“) sowie den Schalter „Hide uncertain“.
_Avoid_: Hierarchy, Org chart, Organigramm (im Code)

**Members** (Mitglieder):
Abschnitt im Seitenteil der **Structure** für Characters mit „leads“, „member of“ oder „works for“. Die Verbindungen stehen mit **Time Span** und **Certainty** unter ihrer **Role** oder, falls sie keine haben, unter ihrer Beziehungsart. Frühere Mitglieder und Leiter bleiben sichtbar.

**Territory** (Gebiet):
Abschnitt im Seitenteil der **Structure** für ausgehende „controls“-Verbindungen des ausgewählten **Entry**.

**Products** (Produkte):
Abschnitt im Seitenteil der **Structure** für ausgehende „produces“-Verbindungen des ausgewählten **Entry**.

**Show relations** (Verbindungen zeigen):
Aktion im Seitenteil der **Structure**. Öffnet das **Network** des ausgewählten **Entry** mit den Gruppen Diplomacy und Economy. Die Gruppenauswahl wird für dieses Netz gespeichert.

**Network** (Netz):
Ansicht eines **Entry** und seiner Nachbarn über **Relations** als Graph. Ein Klick auf einen Nachbarn holt dessen Nachbarn dazu (**Unfold**), „+“ und „−“ eine ganze Ebene (**Level**). Aufgeklappte **Entries**, Schalter und Anordnung merkt sich die Installation pro Start-**Entry**, sie überstehen einen Neustart; „Reset“ klappt alles ein und ordnet neu an. Nicht Teil der **World**: Der andere Autor hat sein eigenes Netz.
_Avoid_: Diplomacy Web, Mindmap

**Level** (Ebene):
Ein Ring im **Network**: alle **Entries** gleich viele Schritte vom Start-**Entry** entfernt. Level 1 zeigt die direkten Nachbarn. „+“ klappt jeden gezeigten **Entry** auf (ein Ring mehr), „−“ klappt die äußersten aufgeklappten **Entries** wieder ein. Im Code `shownLevel`, `unfoldLevel`, `foldLevel`.
_Avoid_: Tiefe, Depth, Stufe

**Neighborhood** (Nachbarschaft):
Ein **Entry**, die **Entries**, die über **Relations** (auf Wunsch auch **Mentions**) direkt mit ihm verbunden sind, und alle **Relations** und **Mentions** zwischen diesen. Das liefert der Server für das **Network**.

**Unfold** (aufklappen):
Ein Klick auf einen **Entry** im **Network** holt seine **Neighborhood** dazu.
_Avoid_: expandieren, Knoten öffnen

**Line** (Linie):
Was eine Ansicht wie das **Network** für eine **Relation** oder eine **Mention** zeichnet. Die Linienart zeigt nur die **Certainty**. Im Code `NetworkLine`.
_Avoid_: Link, Kante, Edge

**Quick Switcher** (Schnellwechsler):
Das Fenster nach `Ctrl+K` oder Klick auf „Search“ in der Seitenleiste: Name oder **Alias** tippen, Enter öffnet den **Entry**. Die letzte Zeile führt zur **Search**.
_Avoid_: Command Palette, Befehlspalette, Spotlight

**Search** (Suche):
Die Seite, die Namen, **Aliases**, Feldwerte (Text- und Auswahlfelder) und den Text aller **Entries** durchsucht und die Treffer nach **Entry Type** gruppiert, mit einem Ausschnitt aus dem Text oder dem gefundenen Feld.
_Avoid_: Filter, Volltextsuche (im Code)

**History** (Verlauf):
Die Folge der Seiten (**Entry**, **Dashboard**, **Search** mit ihren Suchwörtern, Einstellungen, **Trash**, **Network**, **Timeline**, **Family Tree**, **Structure** und **Changes**), die nacheinander geöffnet wurden. **Back** und **Forward** gehen darin zurück und vor, über die Knöpfe in der **Title Bar**, die Seitentasten der Maus oder das **Context Menu**. Gilt pro geöffneter **World** und beginnt beim Öffnen neu.
_Avoid_: Navigation Stack, Browserverlauf

**Context Menu** (Rechtsklick-Menü):
Das Menü, das ein Rechtsklick öffnet. Sein Inhalt hängt davon ab, worauf geklickt wurde: Text, **Entry**, **Web Link** oder leere Fläche.
_Avoid_: Popup, Kontextmenü (im Code)

**Writing Mode** (Schreibmodus):
Ansicht der Eintragsseite ohne Seitenleiste und rechte Spalte. In der **Title Bar** bleiben nur der Knopf zum Verlassen des Schreibmodus und die Fensterknöpfe sichtbar.
_Avoid_: Fokusmodus, Zen-Modus

**Dashboard** (Übersicht):
Die Startseite einer **World**. Erscheint beim Öffnen der **World** und steht ganz oben in der Seitenleiste. Zeigt, was in der **World** zuletzt passiert ist und wie aktiv die **Authors** waren.
_Avoid_: Home, Startseite, Übersichtsseite

**Activity Calendar** (Aktivitätskalender):
Teil des **Dashboard**: Kästchen pro Tag in echter Zeit (nicht in Weltzeit). Ein Tag ist für einen **Author** aktiv, wenn er an mindestens einem **Entry** etwas geändert hat (laut **Change Log**, ohne Welt-Einstellungen). Die Färbung zeigt, wie viele verschiedene **Entries** an diesem Tag bearbeitet wurden, alle **Authors** zusammen.
_Avoid_: Heatmap, Contribution Graph

**Needs Work** (Lücken):
Teil des **Dashboard**: **Entries** außerhalb des **Trash**, die nicht **Discarded** sind und deren Text leer ist oder die unverbunden sind, also keine **Relation** in irgendeiner Richtung haben, nirgends erwähnt werden und selbst nichts erwähnen. **Notes** gelten nie als unverbunden. Jede Zeile nennt den Grund.
_Avoid_: Waisen, Orphans, To-do

**Not canon yet** (noch nicht Kanon):
Teil des **Dashboard**: **Entries** mit **Canon Status** Idea oder Draft, zuletzt geänderte zuerst. Fehlt, wenn der **Canon Status** in der **World** abgeschaltet ist.

**Who's Here** (Wer ist da):
Teil des **Dashboard** einer **Server World**: die anderen **Authors**, deren Programm die **World** gerade offen hat, und der **Entry**, auf dem sie eine **Edit Lock** halten.
_Avoid_: Presence, Online-Liste

**Theme** (Farbthema):
Ein fester Satz aller Farben des Programms: Graphite, Zinc, Ink, Ember, Paper oder Chalk (Paper und Chalk sind hell). Jeder **Author** wählt sein **Theme** in seinem Programm; die **World** merkt es sich nicht.
_Avoid_: Preset, Skin, Design-Preset

**Accent Color** (Akzentfarbe):
Die eine Farbe für Hervorhebungen: Hauptknopf, Fokus, Auswahl in Listen. Jeder **Author** wählt sie in seinem Programm: „Theme default“ (die Akzentfarbe, die sein **Theme** mitbringt, z. B. Orange bei Ember), einen der Vorschläge oder frei; alle davon abgeleiteten Töne berechnet das Programm so, dass Text lesbar bleibt.
_Avoid_: Primärfarbe, Highlight-Farbe (Verwechslung mit **Highlight**)

**Title Bar** (Titelleiste):
Die oberste Zeile des Programmfensters mit eigenen Fensterknöpfen. Bei geöffneter **World** enthält sie auch das Welt-Menü, die Suche und die Knöpfe für den Verlauf. Ihre Farben folgen dem **Theme** und der **Accent Color**.
_Avoid_: Kopfzeile (das ist die Zeile über einer Seite)

## Programm

**App Update** (Programm-Update):
Eine neuere Version des Programms, die das Programm selbst findet, herunterlädt und beim Neustart installiert. Betrifft nur das Programm, nie eine **World**.
_Avoid_: Upgrade, Patch

**Auto-Update** (automatische Updates):
Einstellung des Programms: Ist sie an, sucht es bei jedem Start einmal nach einem **App Update** und lädt es still herunter. Installiert wird erst beim nächsten Neustart.

**Release** (Release):
Eine veröffentlichte Version des Programms auf der Releases-Seite des Repos, mit Versionsnummer `0.<Meilenstein>.<Laufnummer>` (z. B. `v0.5.17`), Installer und Release-Notiz (Titel der Pull Requests seit dem vorigen Release). Entsteht aus jedem Merge auf `main`. „Version“ meint hier immer die Programmversion, nie eine **Revision** eines Texts. Ein **Mac Build** ist kein Release.

**Mac Build** (Mac-Version):
Ein normales Builderr für einen Intel-Mac, das bei jedem Merge auf `main` entsteht, nur als Download auf der Seite des Workflow-Laufs (Artifact `Builderr-Mac-x64`). Unsigniert, ohne **Release** und ohne **App Updates**: Neue Versionen lädt man von Hand. Kein offizieller Mac-Support. Seine Versionsnummer zählt die Mac-Läufe, getrennt von Windows.

**Test Build** (Testversion):
Ein Installer aus einem Pull Request, gedacht für eine Abnahme (auf dem Mac eine gepackte App statt eines Installers). Installiert sich als eigenes Programm „Builderr Test“ neben der normalen Installation und sucht keine **App Updates**.

**AI Access** (KI-Zugriff):
Ein Zugang, über den eine KI des **Author** die geöffnete **World** als Sparringspartner **nur lesen** kann, solange sein Programm läuft. Jeder **Author** schaltet ihn in seinem Programm ein (Standard: aus). Der **Owner** einer **Server World** kann ihn für alle **Members** dieser **World** verbieten.
_Avoid_: MCP (nur im Code und in der Einrichtungsanleitung), KI-Integration, Assistent

## Zusammenarbeit

**Author** (Autor):
Eine Person, die an einer **World** schreibt. Hat eine feste Kennung. Jede Änderung merkt sich die Kennung, angezeigt wird der Name aus der **Author List** der **World** (ADR 0008).

**Author List** (Autorenliste):
Die Liste in jeder **World**, welcher Kennung welcher Name gehört. In einer **Server World** steht dort der **Writer Name**, in einer **Local World** der Name aus den Programmeinstellungen. „Change name“ ändert ihn auch bei bereits gespeicherten Angaben dieses Autors.
_Avoid_: Benutzertabelle

**Local World** (lokale Welt):
Eine **World** als Ordner auf dem eigenen Rechner. Es gilt der **Handover**. Nach „Upload to server“ öffnet sie sich nur noch zum Lesen, mit dem Hinweis, auf welchem Server sie jetzt liegt.

**Server World** (Server-Welt):
Eine **World** auf einem Server im **Server Mode**, mit einem **Owner** und **Members**. „Download as ZIP“ ergibt eine **Local World** als Kopie, das Original bleibt auf dem Server.

**World Mirror** (Welt-Spiegel):
Eine lesbare Fassung einer **Server World** als Markdown-Dateien in einem privaten GitHub-Repo, damit KIs in der Cloud den Stand der **World** lesen können. Der Server schreibt sie selbst und überschreibt sie jedes Mal. Niemand bearbeitet sie von Hand, und nichts fließt von dort zurück. Es gilt immer die **World** in Builderr. Kein Ersatz für die Sicherung: Bilder, **Trash**, **Revisions** und **Change Log** fehlen.
_Avoid_: Backup, Export, Snapshot, Kopie

**Moved World** (verschobene Welt):
Eine **Local World**, deren Original nach dem Hochladen die **Server World** ist. Die lokale Welt-Datei merkt den Server und öffnet sich auch nach dem Kopieren nur noch zum Lesen. Solange der Server den Umzug nicht bestätigt hat, lässt er sich mit „Cancel move“ abbrechen.

**Test Server** (Test-Server):
Ein zweiter Server nur für Abnahmen, mit eigenen Daten. Nur ein **Test Build** verbindet sich dorthin, und ein **Test Build** nie zu einem echten Server.

**Handover** (Staffelstab):
Die Regel vor dem **Server Mode**: Es schreibt immer nur der **Author**, der gerade den Welt-Ordner hat.

**Server Mode** (Server-Modus):
Die **World** liegt auf einem Server, und alle **Authors** arbeiten gleichzeitig darauf. Ohne Verbindung zum Server kann man an ihr nicht weiterarbeiten.

**Interface Version** (Schnittstellen-Nummer):
Eine Zahl, die der Server ohne Anmeldung nennt. Sie ändert sich nur, wenn Programm und Server nicht mehr zusammenpassen.
_Avoid_: Version (das ist die Programmversion eines **Release**)

**Account** (Konto):
Die Anmeldung eines **Author** auf einem Server, mit **Writer Name**, E-Mail und Passwort. Die E-Mail dient nur zum Anmelden. „Can create worlds“ sagt, ob er **Worlds** auf dem Server anlegen und hochladen darf. Ein **Server Admin** darf es immer.
_Avoid_: User, Benutzer, Login (als Ding)

**Sign-in** (Anmeldung):
Ein angemeldetes Programm eines **Account**. Gilt, bis man sich abmeldet, das Passwort zurückgesetzt oder an einem anderen Programm geändert wird oder der **Account** deaktiviert wird. Im Code `session`, nicht zu verwechseln mit der **Writing Session**.

**Writer Name** (Autorenname):
Der Name, unter dem ein **Account** überall angezeigt wird, z. B. bei „zuletzt geändert von“. Ändert man ihn, ändern sich alle Angaben mit.
_Avoid_: Username, Anzeigename

**Server Admin** (Server-Admin):
Ein **Account**, der alles auf diesem Server darf und die **Server Settings** sieht. Der erste **Account** auf einem frischen Server wird es von selbst, weitere lassen sich ernennen. Mindestens einer bleibt immer.
_Avoid_: Superuser, Root

**Owner** (Besitzer):
Der **Account**, dem eine **World** auf dem Server gehört: wer sie angelegt oder hochgeladen hat oder an wen sie übergeben wurde. Nur der **Owner** und ein **Server Admin** verwalten ihre **Members**, übergeben und löschen sie.

**Member** (Mitglied):
Ein **Account**, der eine **World** auf dem Server öffnen darf, ohne ihr **Owner** zu sein. Was er darin darf, sagt sein **World Access**.
_Avoid_: Teilnehmer, Gast

**World Access** (Weltzugriff):
Was ein **Member** in einer **World** darf: „Can edit“ (alles schreiben) oder „Can read“ (alles sehen, nichts ändern, nicht herunterladen). Eigene **Favorites** und Ansichten gehen immer.
_Avoid_: Rolle (allein, denn **Role** steht an einer **Relation**), Viewer, Permission

**Server Settings** (Server-Verwaltung):
Seite für **Server Admins** mit allen Welten, **Accounts** und Sicherungen eines Servers. Geöffnet vom Start-Bildschirm. Dort lässt sich auch die Registrierung abschalten: Dann nimmt der Server keine neuen **Accounts** mehr an, Anmelden geht weiter.
_Avoid_: Admin Panel, Admin-Bereich

**Deleted World** (gelöschte Welt):
Eine **Server World**, die ihr **Owner** oder ein **Server Admin** gelöscht hat. Niemand kann sie öffnen. 30 Tage lang lässt sie sich mit ihren **Members** zurückholen, danach entfernt der Server sie endgültig. Ist ihr **Owner** inzwischen ein **Deactivated Account**, gehört sie dem **Server Admin**, der sie zurückholt.
_Avoid_: Trash (der gehört zu den **Entries** einer **World** und leert sich nie von selbst)

**Backup** (Sicherung):
Eine vollständige Kopie der Server-Datenbank und aller **Server Worlds** mit ihren Bildern, auch der **Deleted Worlds**. Der Server legt sie nach Zeitplan und vor jedem Update an, ein **Server Admin** mit „Back up now“ von Hand (im Code `manual`). Beide Arten zählen getrennt. Zurückgespielt wird sie auf dem Server nach Anleitung, nicht im Programm.
_Avoid_: Snapshot, Export, **World Mirror** (der ist kein Ersatz)

**Deactivated Account** (deaktiviertes Konto):
Ein **Account**, der sich nicht mehr anmelden kann. Sein **Writer Name** bleibt an allem stehen, was er geschrieben hat. Lässt sich wieder aktivieren.
_Avoid_: gelöschtes Konto, gesperrtes Konto (gesperrt sind **Entries** mit **Edit Lock**)

**Edit Lock** (Bearbeitungssperre):
Im **Server Mode** sperrt ein **Author** einen **Entry**, sobald er daran etwas ändert (Text, **Fields**, **Aliases**, **Entry Image**, **Canon Status**), bis er die Seite verlässt. Wer eine **Link Suggestion** in einem fremden Text verlinkt oder in **Changes** einen Text wiederherstellt, sperrt den **Entry** nur für diesen Moment. Lesen sperrt nie. **Relations** und Einstellungen werden nicht gesperrt. Hat sein Programm 2 Minuten lang keine Verbindung zum Server, endet die Sperre von selbst. Verliert er das Recht zu schreiben oder endet seine Anmeldung, endet sie sofort.

**Take Over** (Übernehmen):
Jemand anderes mit Schreibrecht beendet eine fremde **Edit Lock** und sperrt den **Entry** selbst. Was der bisherige **Author** geschrieben hat, bleibt gespeichert; seine Seite wechselt auf nur lesen.
_Avoid_: Sperre aufbrechen, Kick

**Sync Status** (Speicherstatus):
Anzeige unten links in einer **World** auf dem Server: „Saved“, „Saving…“ oder „No connection“.
_Avoid_: Sync (es wird nichts abgeglichen, siehe ADR 0001)

**Live Connection** (Live-Verbindung):
Die dauerhafte Verbindung zwischen Programm und Server, solange eine **World** auf dem Server offen ist. Darüber meldet der Server, was andere geändert haben und wer welche **Edit Lock** hält. Alle 30 Sekunden schickt das Programm ein Lebenszeichen (im Code `ping`); bleibt es 2 Minuten aus, enden die **Edit Locks** dieses Programms. Ändert sich der **World Access**, meldet der Server das hier sofort. Verliert der **Account** den Zugriff oder endet seine Anmeldung, beendet der Server die Verbindung und nennt den Grund. Im Code heißt ein laufendes Programm `client`, wer eine Sperre hält `LockHolder`.
_Avoid_: Socket, Sync

**Change Log** (Änderungsprotokoll):
Diese Liste hält für jede Änderung einer **World** fest, wer sie wann und gegebenenfalls an welchem **Entry** vorgenommen hat. Sie erfasst Anlegen, Umbenennen, Text, **Fields**, **Aliases**, Bilder, **Maps** und **Markers** (beim **Place**, dem die **Map** gehört), **Relations**, **Canon Status**, Verschieben in den **Trash**, Wiederherstellen, **Delete Forever** und Welt-Einstellungen. Bei Namen, **Aliases**, **Fields**, Zeitangaben, **Relations** und **Canon Status** stehen der alte und der neue Wert dabei (vor M11 nur beim **Canon Status**). Sie ist die Grundlage für „zuletzt bearbeitet“, den Aktivitätskalender und **Changes**.
_Avoid_: History (das ist der Verlauf der geöffneten Seiten), Audit-Log

**Revision** (Fassung):
Ein gespeicherter früherer Stand des Textes eines **Entry**. Entsteht still beim Speichern, eine pro **Writing Session**. „Restore“ in **Changes** legt immer eine eigene an, und wer danach weiterschreibt, beginnt eine neue. Im **Server Mode** entsteht eine eigene **Revision** auch aus Text, der nie über fremden Text geschrieben werden darf: Text, der nach einem **Take Over** noch unterwegs war, ohne Verbindung geschrieben wurde, während jemand anderes den **Entry** geändert hat, oder ankam, nachdem der **Entry** in den **Trash** kam. Eine solche **Revision** ist **Not applied**.
_Avoid_: Version, Snapshot, Backup

**Not applied** (nicht übernommen):
Kennzeichen einer **Revision**, die nie der Text des **Entry** war, weil der Server sie nur gerettet hat. Lässt sich in **Changes** lesen und wiederherstellen.
_Avoid_: Konflikt, verworfen (Verwechslung mit **Discarded**)

**Changes** (Änderungen):
Seite eines **Entry** mit allem, was das **Change Log** und die **Revisions** über ihn wissen: wer wann was geändert hat, mit altem und neuem Wert, und bei Texten der Vergleich zweier Fassungen. „Restore“ macht einen früheren Text zum aktuellen und lässt den bisherigen als **Revision** stehen. Andere Werte lassen sich dort nur nachlesen.
_Avoid_: History (das ist der Verlauf der geöffneten Seiten), Versions, Audit-Log

**Writing Session** (Schreibsitzung):
Zeit, in der ein **Author** an einem **Entry** schreibt, ohne mehr als 10 Minuten Pause. Alles, was er darin speichert, ergibt normalerweise eine **Revision**. „Restore“ und das Weiterschreiben danach beginnen je eine eigene.

**Trash** (Papierkorb):
Wo gelöschte **Entries** liegen, bis man sie wiederherstellt oder endgültig löscht. **Relations** und **Mentions** zu einem **Entry** im Papierkorb sind ausgeblendet und kommen beim Wiederherstellen zurück. Nichts verlässt den Papierkorb von selbst.

**Delete Forever** (endgültig löschen):
Entfernt einen **Entry** aus dem **Trash** samt seinen **Relations**. **Mentions** in anderen Texten bleiben als Name ohne Link stehen, seine **Image Files** bleiben im Welt-Ordner.

**Empty Trash** (Papierkorb leeren):
**Delete Forever** für alle **Entries** im **Trash** in einem Schritt.

**Favorite** (Favorit):
Ein **Entry**, den ein **Author** mit dem Stern markiert hat. Steht für diesen Autor oben in der Seitenleiste unter „Favorites“. Jeder Autor hat seine eigenen Favoriten.
_Avoid_: Lesezeichen, Pin
