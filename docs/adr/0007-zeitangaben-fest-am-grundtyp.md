# Zeitangaben gehören fest zum Grundtyp, nicht in eine Feldart „Date“

**Lifespan** (Character), **Existence** (Organization, State) und die Zeitangabe eines **Event** sind feste Teile ihres **Base Type** und keine **Fields**. Die **Timeline** muss sicher wissen, welches Datum „geboren“ oder „gegründet“ bedeutet. Bei einem frei anlegbaren Datumsfeld müsste man das irgendwo einstellen, und ein Feld „Founded“ würde neben der **Relation** „founded by“ eine zweite Wahrheit aufmachen (vgl. ADR 0006).

## Considered Options

- **Feldart „Date“ in den Vorlagen**: flexibler, aber die **Timeline** bräuchte eine Zuordnung „dieses Feld ist die Geburt“, und die Feld-Tabelle müsste erneut umgebaut werden. Kann nach dem MVP als Zusatz kommen, falls einfache Daten ohne Timeline gebraucht werden.
