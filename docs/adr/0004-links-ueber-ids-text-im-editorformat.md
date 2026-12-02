# Links zeigen auf IDs, Text wird im Editorformat gespeichert, nicht als Markdown

Eine **Mention** im Text speichert die feste ID des **Entry** und zeigt beim Anzeigen dessen aktuellen Namen. Umbenennen bricht dadurch keinen Link. Der Text wird deshalb im JSON-Format des Editors (TipTap) gespeichert, dazu eine reine Textfassung für die Suche. Obsidian-Kompatibilität ist ausdrücklich kein Ziel.

## Considered Options

- **Markdown mit `[[Name]]`** wie Obsidian/Tracerr: Links brechen beim Umbenennen.
- **Editor.js** wie Tracerr: vertraut, hat aber keine Vorschlagsliste für Links im Fließtext. Die müsste komplett selbst gebaut werden, und genau das ist hier die Kernfunktion. TipTap bringt sie mit.
