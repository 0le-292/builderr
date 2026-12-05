# Fachliche Doku

Wie die Skills die fachliche Doku dieses Repos nutzen. Das Repo hat **einen** Fachbereich: ein `GLOSSARY.md` im Hauptordner und die ADRs in `docs/adr/`.

## Vor dem Erkunden lesen

- **[GLOSSARY.md](../../GLOSSARY.md)**: verbindliche Begriffe. Im Code die englischen Begriffe genau so verwenden (`Entry`, nicht `Entity`/`Article`).
- **[docs/adr/](../adr/)**: die ADRs lesen, die den Bereich berühren, an dem gearbeitet wird.
- **[docs/ROADMAP.md](../ROADMAP.md)**: Stand und Umfang des aktuellen Meilensteins.

`docs/archiv/` ist nur Ideensammlung und **nicht** verbindlich.

## Aufbau

```
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-desktop-programm-mit-spaeterem-server-modus.md
│   └── …
└── src/
```

## Begriffe aus dem Glossar verwenden

Wenn ein Ergebnis einen Fachbegriff nennt (Issue-Titel, Umbauvorschlag, Vermutung, Testname), den Begriff aus `GLOSSARY.md` nehmen. Keine Wörter verwenden, die dort unter _Avoid_ stehen.

Fehlt ein Begriff im Glossar, ist das ein Signal: Entweder wird gerade eine Sprache erfunden, die das Projekt nicht spricht (überdenken), oder es gibt eine echte Lücke. Neue Begriffe kommen laut CLAUDE.md **sofort** ins Glossar.

## Widersprüche zu ADRs offen ansprechen

Widerspricht ein Ergebnis einem ADR, das ausdrücklich sagen statt still abzuweichen:

> _Widerspricht ADR 0006 (Verweisfelder sind Verbindungen), sollte aber neu bewertet werden, weil …_

Neue ADRs nur, wenn eine Entscheidung schwer umkehrbar, ohne Kontext überraschend und das Ergebnis einer echten Abwägung ist. ADRs sind auf Deutsch.
