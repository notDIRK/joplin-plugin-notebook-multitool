# Notebook Multitool — Joplin-Plugin

[English](README.md) · **Deutsch**

**Deine Notizbuch-Reihenfolge, Favoriten und Farben — synchronisiert auf jedem Gerät.**

- **Eigene Reihenfolge, synchronisiert:** Notizbücher per Ziehen in jede Reihenfolge bringen. Die
  Reihenfolge wird am Notizbuch gespeichert und synchronisiert wie die Notizen. Ähnliche Plugins
  sortieren nach Namen oder speichern eine eigene Reihenfolge nur auf einem Rechner.
- **Favoriten, Farben und Symbole, synchronisiert:** Favoriten stehen oben mit ihrem Pfad; eine Farbe
  erben die Unternotizbücher; ein Emoji-Symbol kennzeichnet ein Notizbuch. Alles synchronisiert ebenfalls.
- **Unterseiten — Notizen unter Notizen (neu in 0.4):** im Panel Tab auf einer Notiz drücken, oder eine
  Notiz auf eine andere ziehen und *Als Unterseite einfügen* wählen. Unterseiten klappen auf und zu wie
  Notizbücher und wandern mit ihrer Notiz. Die Gliederung liegt am Notizbuch, nicht in der Notiz, und
  synchronisiert daher ohne Konfliktkopien.
- **Notizen, Schlagwörter und virtuelle Notizbücher in einem Baum:** ein Notizbuch aufklappen zeigt seine
  Notizen, eine Notiz auf ein Notizbuch ziehen verschiebt sie, auf eine andere Notiz ziehen kombiniert
  beide, Schlagwörter erscheinen als Baum („projekt/alpha“ unter „projekt“), und Suchen lassen sich als
  virtuelle Notizbücher speichern, die auf alle Geräte synchronisieren, z. B. alle Notizen mit den
  Schlagwörtern *projekt* **und** *offen*. Ein Filter findet alles davon.
- **Statt Joplins Seitenleiste (optional):** ein Schalter blendet Joplins Seitenleiste aus und macht das
  Panel zur Seitenleiste, mit Papierkorb, neuem Notizbuch und Synchronisieren. Einmal nach links legen,
  Joplin merkt es sich.
- **Sicher:** Vor dem Verschieben in ein anderes Notizbuch wird gefragt, jede Änderung lässt sich
  rückgängig machen, und ein Sync dazwischen kann den Baum nicht beschädigen.
- **notDIRK-Stil (optional):** eine dunkle und eine helle Farbschicht für Joplin — fast Schwarz, Cyan
  und Magenta. Folgt Joplins Thema ohne Neustart, und die Notiz bekommt die Farbe ihres Notizbuchs.
- **Zeitstempel (optional, Desktop und Handy):** einen eigenen Stempel mit beliebigem Datumsformat,
  deinem Namen, Notiz oder Notizbuch einfügen — per Knopf in der Werkzeugleiste oder Strg+Alt+D.

Jeder Teil lässt sich unter *Werkzeuge → Optionen → Notebook Multitool* einzeln ein- und ausschalten.

![Notebook Multitool statt Joplins Seitenleiste: eigene Reihenfolge, Farben, Symbole, Favoriten, Notizen, ein virtuelles Notizbuch und Schlagwörter](images/screenshot-sidebar.png)

![Unterseiten im Panel: Kick-off notes mit Action items und Agenda darunter; eine auf eine andere gezogene Notiz bietet Als Unterseite einfügen, Kombinieren oder Abbrechen; das Schlagwort zeigt den Pfad einer Unterseite](images/screenshot-subpages.png)

## Funktionen

### Notizbuch-Baum (ab Werk an, Desktop)

- **Notizbuch-Baum** in einem Panel neben dem Editor (*Ansicht → Notebook-Multitool-Panel ein/aus*)
- **Ziehen und Ablegen:** auf den oberen oder unteren Rand eines Notizbuchs = davor oder dahinter,
  auf die Mitte = hinein
- **Tastatur:** Pfeiltasten bewegen und klappen auf/zu, Enter öffnet, **Alt+Hoch/Runter** sortiert um,
  **Umschalt+F10** öffnet das Menü
- **Favoriten, Farben und Symbole** per Rechtsklick; Unternotizbücher erben die Farbe
- **Notizen im Baum** (abschaltbar): ein aufgeklapptes Notizbuch zeigt seine Notizen, sortiert wie Joplins
  Notizliste; Klick öffnet, Ziehen auf ein Notizbuch verschiebt (mit Nachfrage, rückgängig machbar)
- **Unterseiten** (abschaltbar): **Tab** hängt eine Notiz unter die Notiz darüber, **Umschalt+Tab** holt sie
  eine Ebene höher. Eine Notiz auf eine andere ziehen und *Als Unterseite einfügen* (oder *Kombinieren …*)
  wählen. Rechtsklick auf eine Notiz: *Neue Unterseite*, *Unterseite von …*, *Eine Ebene höher*. Schlagwörter,
  virtuelle Notizbücher und *Alle Notizen* zeigen über einer Unterseite den Pfad der Notizen darüber. Wird eine Notiz in ein anderes
  Notizbuch gezogen, nimmt sie ihre Unterseiten mit (mit Nachfrage, rückgängig machbar). Joplins eigene
  Notizliste bleibt flach; die Gliederung zeigt das Panel. Kommt eine Notiz in den Papierkorb, rücken ihre
  Unterseiten eine Ebene hoch und kehren beim Wiederherstellen unter sie zurück. Wird eine Notiz in Joplin
  selbst verschoben, steht sie im neuen Notizbuch oben; verloren geht nichts.
- **Notizen kombinieren:** eine Notiz auf eine andere ziehen (oder Rechtsklick auf eine Notiz: *Mit der
  geöffneten Notiz kombinieren*). Eine neue Notiz im Notizbuch des Ziels bekommt beide Texte, jeweils unter
  dem Titel als Überschrift; Schlagwörter werden zusammengeführt, Anhänge bleiben verknüpft. Die Originale
  bleiben, oder sie kommen per Häkchen in den Papierkorb. Rückgängig legt die neue Notiz in den Papierkorb
  und holt die Originale zurück. Nur Markdown-Notizen.
- **Filter** über dem Baum: Notizbücher, aufgeklappte Notizen, Schlagwörter und virtuelle Notizbücher nach Namen
- **Schlagwörter als Baum** (abschaltbar): „projekt/alpha“ steht unter „projekt“; ein Klick zeigt die
  Notizen in Joplins Notizliste, Aufklappen zeigt sie im Panel
- **Virtuelle Notizbücher:** ein Name und eine Suche in Joplins Suchsprache, z. B. `tag:projekt tag:offen`
  (Notizen mit beiden Schlagwörtern) oder `notebook:Arbeit type:todo iscompleted:0`; *+* legt an,
  Rechtsklick bearbeitet oder löscht, ein Rechtsklick auf ein Schlagwort macht daraus eines. Sie
  synchronisieren auf alle Geräte: jedes wird als Schlagwort ohne Notizen gespeichert, das Joplin nirgends
  anzeigt.
- Das Panel übernimmt die notDIRK-Farben, wenn der notDIRK-Stil an ist
- **Rückgängig** (↶ im Panel) für jede Änderung
- **Nachfrage vor dem Verschieben** in ein anderes Notizbuch (abschaltbar unter *Werkzeuge → Optionen → Notebook Multitool*)
- **Geteilte Notizbücher sind geschützt:** Verschieben in ein geteiltes Notizbuch hinein oder heraus wird abgelehnt
- Aktualisiert sich selbst nach einem Sync oder einer Änderung in Joplins Seitenleiste
- **Alle Plugin-Daten entfernen** mit einem Befehl (*Werkzeuge → Notebook-Multitool-Daten aus allen Notizbüchern entfernen …*);
  Notizbücher und Notizen bleiben unberührt
- Deutsch und Englisch, nach Joplins Spracheinstellung

![Rechtsklick-Menü mit Favoriten und Farben](images/screenshot-menu.png)

![Panel mit Notizen, einem virtuellen Notizbuch und dem Schlagwort-Baum](images/screenshot-panel-0.3.png)

### Statt Joplins Seitenleiste (ab Werk aus, Desktop)

*Ansicht → Notebook Multitool statt Seitenleiste* (oder der Schalter unter *Werkzeuge → Optionen → Notebook
Multitool*) blendet Joplins Seitenleiste aus und ergänzt, was das Panel als Ersatz braucht: **+** für ein
neues Notizbuch, den Papierkorb und einen Knopf zum Synchronisieren. **Alle Notizen** oben im Panel (immer
da, ab Werk zugeklappt) listet die Notizen aller Notizbücher in Joplins Sortierung, je 100 mit *Mehr
anzeigen*; Plugins können Joplins eigene Notizliste nicht auf alle Notizen umschalten, deshalb steht die
Liste im Panel. Plugins können ihr Panel nicht selbst
platzieren; beim ersten Mal öffnet das Plugin Joplins Layout-Modus und bittet darum, beim Panel so oft auf
den Pfeil nach links zu klicken, bis es die Spalte ganz links ist (unterwegs steht es manchmal über oder
unter einer Nachbarspalte; einfach weiterklicken), dann Escape. Joplin merkt sich das Layout. Ausschalten
holt Joplins Seitenleiste zurück; das Panel bleibt, wo es ist.

![Panel mit eigener Reihenfolge, Farben und Favoriten neben Joplins Seitenleiste](images/screenshot-tree.png)

### notDIRK-Stil (ab Werk aus, Desktop)

- Färbt Seitenleiste, Notizliste, Titel, Werkzeugleisten, Markdown-Editor, Rich-Text-Editor und die angezeigte Notiz
- **Folgt Joplin:** dunkler Stil bei dunklem Joplin-Thema, heller Stil bei hellem. Damit er dem System
  folgt, in Joplin unter *Erscheinungsbild* „Automatisch das Erscheinungsbild ändern, damit es mit dem
  Systemthema übereinstimmt“ einschalten.
- **Wirkt sofort**, ohne Neustart: ein- und ausschalten über *Ansicht → notDIRK-Stil ein/aus*
- **Notizbuch-Akzent:** Titelzeile und Überschriften bekommen die Farbe des Notizbuchs der Notiz
  (im Notizbuch-Baum gesetzt; abschaltbar)
- Drucken und PDF-Export bleiben schwarz auf weiß
- Nicht mit anderen Theme-Plugins oder einer eigenen `userchrome.css` kombinieren, die dieselben Bereiche färbt

![notDIRK-Stil, dunkel](images/screenshot-style-dark.png)

### Zeitstempel (ab Werk aus, Desktop und Handy)

Der Stempel aus dem Plugin [Insert Timestamp](https://github.com/notDIRK/joplin-plugin-insert-timestamp),
eingebaut. Einschalten und Joplin neu starten. **Ist Insert Timestamp installiert, vorher deinstallieren:**
beide würden einen Knopf hinzufügen und Strg+Alt+D belegen.

- Einfügen per **Knopf in der Werkzeugleiste**, **Strg+Alt+D** oder *Bearbeiten → Zeitstempel einfügen*
- **Vorlage** mit Platzhaltern: jedes Datumsformat wie `{YYYY-MM-DD HH:mm}`, `{user}`, `{note}`,
  `{notebook}`, `{path}`, `{notelink}`, `{iso}`, `{br}`, `{b}fett{/b}` und mehr
- *Werkzeuge → Zeitstempel-Vorlage bearbeiten…* öffnet einen Editor mit Live-Vorschau und allen Platzhaltern
- Standard: `*** {YYYY-MM-DD HH:mm:ss} ***`. Einstellungen aus Insert Timestamp werden nicht übernommen.

## So funktioniert die Synchronisation

Reihenfolge, Favorit und Farbe werden als Plugin-Daten am jeweiligen Notizbuch gespeichert (Joplins
*user data*). Sie reisen mit dem Notizbuch über jedes Sync-Ziel, das Joplin unterstützt. Beim Ablegen wird
nur das verschobene Notizbuch geschrieben, zwei Geräte ändern also selten dasselbe Notizbuch. Joplins eigene
Seitenleiste sortiert weiter nach Namen; die eigene Reihenfolge zeigt das Panel des Plugins.

## Installation

In Joplin: *Werkzeuge → Optionen → Plugins*, nach **Notebook Multitool** suchen, installieren, Joplin neu starten.
Dann das Panel über *Ansicht → Notebook-Multitool-Panel ein/aus* öffnen.

Das Plugin auf jedem Gerät installieren, dessen Panel die Reihenfolge zeigen soll. Joplin 3.7 oder neuer.
Auf dem Handy läuft nur der Zeitstempel (Baum und Stil brauchen die Desktop-App).
Getestet unter Linux mit Joplin 3.7.24; Windows und macOS sind noch nicht getestet.

## Entwicklung

```bash
npm install
npm test           # Unit-Tests
npm run typecheck
npm run dist       # baut publish/io.github.notdirk.notebook-multitool.jpl
```

## Support

Bitte ein [Issue](https://github.com/notDIRK/joplin-plugin-notebook-multitool/issues) anlegen.

## Autor

**notDIRK** – [notdirk.de](https://notdirk.de) · GitHub [@notDIRK](https://github.com/notDIRK)

## Wie ich arbeite

Dieses Plugin ist mit Hilfe eines KI-Programmierassistenten (Claude) entstanden. Jede Änderung wird von mir
geprüft und getestet, bevor sie veröffentlicht wird. Tests entstehen vor dem Code.

## Haftungsausschluss

Dies ist ein unabhängiges Community-Plugin. Es steht in keiner Verbindung zum Joplin-Projekt und wird von
diesem nicht unterstützt. Nutzung auf eigene Gefahr.

## Lizenz

[MIT](LICENSE)
