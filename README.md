# Notebook Multitool — Joplin plugin

**Work in progress (0.1, not released yet).** A notebook tree whose **order, favorites and colors sync to
all your devices**. Other notebook plugins keep a custom order only on one computer.

## Why this plugin

- **Synced order:** drag notebooks into any order. The order is stored with the notebook itself
  (Joplin user data) and syncs like your notes. Each drop writes only the notebook you moved, so
  devices rarely conflict.
- **Synced favorites and colors:** mark notebooks as favorites (shown on top, with their path) and give
  them a color that their sub-notebooks inherit. Both sync too.
- **Safe moves:** moving a notebook into another one asks first (can be turned off), every change can
  be undone, and moves into or out of shared notebooks are refused. A drop is checked against the
  current data first, so a sync in between cannot create a broken tree.

## Use

- Panel: *View → Toggle Notebook Multitool panel*.
- Drag a notebook onto the upper or lower edge of another to place it before or after, onto the middle
  to move it inside.
- Keyboard: arrow keys move and open or close branches, Enter opens, **Alt+Up/Down** reorders,
  **Shift+F10** opens the menu (favorite, color).
- Right click: favorite and color. **↶** in the panel undoes the last change.
- *Tools → Remove Notebook Multitool data from all notebooks…* removes everything this plugin stored.
  Notebooks and notes are not touched.

Desktop only for now. English and German, following Joplin's language.

## Development

```bash
npm install
npm test          # unit tests (jest)
npm run dist      # builds publish/io.github.notdirk.notebook-multitool.jpl
```

## License

MIT, © notDIRK — [notdirk.de](https://notdirk.de)
