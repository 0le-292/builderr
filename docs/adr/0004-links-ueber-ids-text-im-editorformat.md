# Links zeigen auf IDs, Text wird im Editorformat gespeichert, nicht als Markdown

Eine **Mention** im Text speichert die feste ID des **Entry** und zeigt beim Anzeigen dessen aktuellen Namen. Umbenennen bricht dadurch keinen Link. Der Text wird deshalb im JSON-Format des Editors (TipTap) gespeichert, dazu eine reine Textfassung für die Suche. Obsidian-Kompatibilität ist ausdrücklich kein Ziel.

## Considered Options

- **Markdown mit `[[Name]]`** wie Obsidian/Tracerr: Links brechen beim Umbenennen.
- **Editor.js** wie Tracerr: vertraut, hat aber keine Vorschlagsliste für Links im Fließtext. Die müsste komplett selbst gebaut werden, und genau das ist hier die Kernfunktion. TipTap bringt sie mit.

## Ergänzung vom 23.12.2026 (M11): Mention Text

Eine **Mention** darf statt des aktuellen Namens einen eigenen **Mention Text** zeigen, z. B. „Baron“ für Kael Varos. Sie zeigt weiter über die feste ID auf den **Entry**, der Link bricht also nie. Nur folgt der eigene Text einer Umbenennung nicht mehr. Ohne eigenen Text gilt alles wie oben.

Der Grund: Mit den **Link Suggestions** werden Wörter in fertigen Sätzen verlinkt. Würde dort immer der volle Name erscheinen, stünde aus „Der Baron schwieg“ plötzlich „Der Kael Varos schwieg“.

Verworfen:

- **Immer der aktuelle Name:** einheitlich, zerstört aber Sätze, die einen **Alias**, einen Vornamen oder einen Genitiv benutzen.
- **Mention Text beim Umbenennen mitändern:** Das Programm müsste raten, ob „Baron“ oder „Kaels“ noch passt, und würde fertige Texte ungefragt umschreiben.
