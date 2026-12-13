# Notebook Multitool — Joplin-Plugin

[English](README.md) · **Deutsch**

**Deine Notizbuch-Reihenfolge, Favoriten und Farben — synchronisiert auf jedem Gerät.**

- **Eigene Reihenfolge, synchronisiert:** Notizbücher per Ziehen in jede Reihenfolge bringen. Die
  Reihenfolge wird am Notizbuch gespeichert und synchronisiert wie die Notizen. Ähnliche Plugins
  sortieren nach Namen oder speichern eine eigene Reihenfolge nur auf einem Rechner.
- **Favoriten und Farben, synchronisiert:** Favoriten stehen oben mit ihrem Pfad; eine Farbe erben die
  Unternotizbücher. Beides synchronisiert ebenfalls.
- **Sicher:** Vor dem Verschieben in ein anderes Notizbuch wird gefragt, jede Änderung lässt sich
  rückgängig machen, und ein Sync dazwischen kann den Baum nicht beschädigen.

![Notebook-Multitool-Panel mit eigener Reihenfolge, Farben und Favoriten](images/screenshot-tree.png)

## Funktionen

- **Notizbuch-Baum** in einem Panel neben dem Editor (*Ansicht → Notebook-Multitool-Panel ein/aus*)
- **Ziehen und Ablegen:** auf den oberen oder unteren Rand eines Notizbuchs = davor oder dahinter,
  auf die Mitte = hinein
- **Tastatur:** Pfeiltasten bewegen und klappen auf/zu, Enter öffnet, **Alt+Hoch/Runter** sortiert um,
  **Umschalt+F10** öffnet das Menü
- **Favoriten und Farben** per Rechtsklick; Unternotizbücher erben die Farbe
- **Rückgängig** (↶ im Panel) für jede Änderung
- **Nachfrage vor dem Verschieben** in ein anderes Notizbuch (abschaltbar unter *Werkzeuge → Optionen → Notebook Multitool*)
- **Geteilte Notizbücher sind geschützt:** Verschieben in ein geteiltes Notizbuch hinein oder heraus wird abgelehnt
- Aktualisiert sich selbst nach einem Sync oder einer Änderung in Joplins Seitenleiste
- **Alle Plugin-Daten entfernen** mit einem Befehl (*Werkzeuge → Notebook-Multitool-Daten aus allen Notizbüchern entfernen …*);
  Notizbücher und Notizen bleiben unberührt
- Deutsch und Englisch, nach Joplins Spracheinstellung

![Rechtsklick-Menü mit Favoriten und Farben](images/screenshot-menu.png)

## So funktioniert die Synchronisation

Reihenfolge, Favorit und Farbe werden als Plugin-Daten am jeweiligen Notizbuch gespeichert (Joplins
*user data*). Sie reisen mit dem Notizbuch über jedes Sync-Ziel, das Joplin unterstützt. Beim Ablegen wird
nur das verschobene Notizbuch geschrieben, zwei Geräte ändern also selten dasselbe Notizbuch. Joplins eigene
Seitenleiste sortiert weiter nach Namen; die eigene Reihenfolge zeigt das Panel des Plugins.

## Installation

In Joplin: *Werkzeuge → Optionen → Plugins*, nach **Notebook Multitool** suchen, installieren, Joplin neu starten.
Dann das Panel über *Ansicht → Notebook-Multitool-Panel ein/aus* öffnen.

Das Plugin auf jedem Gerät installieren, dessen Panel die Reihenfolge zeigen soll. Vorerst nur Desktop; Joplin 3.7 oder neuer.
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
