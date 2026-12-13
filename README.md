# Notebook Multitool — Joplin plugin

**English** · [Deutsch](README.de.md)

**Your notebook order, favorites and colors — synced to every device.**

- **Synced custom order:** drag notebooks into any order. The order is stored with the notebook and
  syncs like your notes. Similar plugins sort by name or keep a custom order on one computer only.
- **Synced favorites and colors:** favorites appear on top with their path; a color is inherited by the
  sub-notebooks. Both sync too.
- **Safe:** moving a notebook into another one asks first, every change can be undone, and a sync in
  between cannot break the tree.

![Notebook Multitool panel with custom order, colors and favorites](images/screenshot-tree.png)

## Features

- **Notebook tree** in a panel next to the editor (*View → Toggle Notebook Multitool panel*)
- **Drag and drop:** drop on the upper or lower edge of a notebook to place it before or after,
  on the middle to move it inside
- **Keyboard:** arrow keys move and open/close, Enter opens, **Alt+Up/Down** reorders, **Shift+F10** opens the menu
- **Favorites and colors** by right click; colors are inherited by sub-notebooks
- **Undo** (↶ in the panel) for every change
- **Ask before moving** a notebook into another one (can be turned off under *Tools → Options → Notebook Multitool*)
- **Shared notebooks are protected:** moving a notebook into or out of a shared notebook is refused
- Updates by itself after a sync or a change in Joplin's sidebar
- **Remove all plugin data** with one command (*Tools → Remove Notebook Multitool data from all notebooks…*);
  notebooks and notes are not touched
- English and German, following Joplin's language

![Right click menu with favorites and colors](images/screenshot-menu.png)

## How the sync works

The order, favorite flag and color are stored as plugin data on each notebook (Joplin's *user data*).
They travel with the notebook through every sync target Joplin supports. A drop writes only the notebook
you moved, so two devices rarely change the same notebook. Joplin's own sidebar keeps sorting by name;
the custom order shows in the plugin's panel.

## Installation

In Joplin: *Tools → Options → Plugins*, search for **Notebook Multitool**, install, restart Joplin.
Then open the panel with *View → Toggle Notebook Multitool panel*.

Install the plugin on every device whose panel should show the order. Desktop only for now; Joplin 3.7 or newer.
Tested on Linux with Joplin 3.7.24; Windows and macOS are not tested yet.

## Development

```bash
npm install
npm test           # unit tests
npm run typecheck
npm run dist       # builds publish/io.github.notdirk.notebook-multitool.jpl
```

## Support

Please open an [issue](https://github.com/notDIRK/joplin-plugin-notebook-multitool/issues).

## Author

**notDIRK** – [notdirk.de](https://notdirk.de) · GitHub [@notDIRK](https://github.com/notDIRK)

## How I work

This plugin was written with the help of an AI coding assistant (Claude). Every change is reviewed
and tested by me before it is released. Tests are written before the code.

## Disclaimer

This is an independent community plugin. It is not affiliated with or endorsed by the Joplin project.
Use at your own risk.

## License

[MIT](LICENSE)
