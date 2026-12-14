# Notebook Multitool — Joplin plugin

**English** · [Deutsch](README.de.md)

**Your notebook order, favorites and colors — synced to every device.**

- **Synced custom order:** drag notebooks into any order. The order is stored with the notebook and
  syncs like your notes. Similar plugins sort by name or keep a custom order on one computer only.
- **Synced favorites, colors and icons:** favorites appear on top with their path; a color is inherited
  by the sub-notebooks; an emoji icon marks a notebook. All of it syncs too.
- **Subpages — notes below notes (new in 0.4):** press Tab on a note in the panel, or drag a note onto
  another one and pick *Insert as subpage*. Subpages open and close like notebooks and move with their
  note. The hierarchy is stored with the notebook, not in the note, so it syncs without conflict copies.
- **Notes, tags and virtual notebooks in one tree:** open a notebook to see its notes, drag a note onto
  a notebook to move it or onto another note to combine both, browse tags as a tree ("project/alpha"
  below "project") and save searches as virtual notebooks that sync to all your devices, e.g. all notes
  with the tags *project* **and** *open*. A filter finds any of it.
- **Instead of Joplin's sidebar (optional):** one switch hides Joplin's sidebar and turns the panel into
  your sidebar, with trash, new notebook and sync. Place it on the left once and Joplin keeps it there.
- **Safe:** moving a notebook into another one asks first, every change can be undone, and a sync in
  between cannot break the tree.
- **notDIRK style (optional):** a dark and a light colour layer for Joplin — near-black, cyan and
  magenta. It follows Joplin's theme without a restart, and the note takes the colour of its notebook.
- **Timestamp (optional, desktop and mobile):** insert your own stamp with any date format, your name,
  note or notebook — toolbar button or Ctrl+Alt+D.

Every part can be switched on or off on its own under *Tools → Options → Notebook Multitool*.

![Notebook Multitool instead of Joplin's sidebar: custom order, colors, icons, favorites, notes, a virtual notebook and tags](images/screenshot-sidebar.png)

![Subpages in the panel: Kick-off notes with Action items and Agenda below it; a note dropped onto another one offers Insert as subpage, Combine or Cancel; the tag shows the path of a subpage](images/screenshot-subpages.png)

## Features

### Notebook tree (on by default, desktop)

- **Notebook tree** in a panel next to the editor (*View → Toggle Notebook Multitool panel*)
- **Drag and drop:** drop on the upper or lower edge of a notebook to place it before or after,
  on the middle to move it inside
- **Keyboard:** arrow keys move and open/close, Enter opens, **Alt+Up/Down** reorders, **Shift+F10** opens the menu
- **Favorites, colors and icons** by right click; colors are inherited by sub-notebooks
- **Notes in the tree** (can be turned off): an open notebook lists its notes, sorted like Joplin's note
  list; click to open, drag onto a notebook to move (asks first, can be undone)
- **Subpages** (can be turned off): **Tab** puts a note below the note above it, **Shift+Tab** moves it one
  level up. Drag a note onto another note and pick *Insert as subpage* (or *Combine…*). Right click a note:
  *New subpage*, *Make subpage of…*, *Move up one level*. Tags, virtual notebooks and *All notes* show the
  notes above a subpage as its path. A note dragged into another notebook takes its subpages along (asks
  first, can be undone). Joplin's own note list stays flat; the hierarchy shows in the panel. If a note
  goes to the trash, its subpages move up one level and return below it when it is restored. A note
  moved in Joplin itself lands on the top level of its new notebook; nothing is lost.
- **Combine notes:** drag a note onto another note (or right click a note: *Combine with the open note*).
  A new note in the target's notebook gets both texts, each below its title as a heading; tags are
  merged, attachments stay linked. The originals stay, or go to the trash if you tick the box. Undo
  puts the new note in the trash and brings the originals back. Markdown notes only.
- **Filter** above the tree: notebooks, open notes, tags and virtual notebooks by name
- **Tags as a tree** (can be turned off): "project/alpha" appears below "project"; click a tag to list its
  notes in Joplin, or open it in the panel
- **Virtual notebooks:** a name and a search in Joplin's search syntax, e.g. `tag:project tag:open`
  (notes with both tags) or `notebook:Work type:todo iscompleted:0`; *+* to add, right click to edit or
  delete, or right click a tag to turn it into one. They sync to all your devices: each one is stored
  as a tag without notes, which Joplin does not list anywhere.
- The panel takes the notDIRK colours when the notDIRK style is on
- **Undo** (↶ in the panel) for every change
- **Ask before moving** a notebook into another one (can be turned off under *Tools → Options → Notebook Multitool*)
- **Shared notebooks are protected:** moving a notebook into or out of a shared notebook is refused
- Updates by itself after a sync or a change in Joplin's sidebar
- **Remove all plugin data** with one command (*Tools → Remove Notebook Multitool data from all notebooks…*);
  notebooks and notes are not touched
- English and German, following Joplin's language

### Instead of Joplin's sidebar (off by default, desktop)

*View → Notebook Multitool instead of the sidebar* (or the switch under *Tools → Options → Notebook Multitool*)
hides Joplin's sidebar and adds what the panel needs to replace it: **+** for a new notebook, the trash and
a sync button. **All notes** at the top of the panel (always there, closed by default) lists the notes of
every notebook in Joplin's sort order, 100 at a time with *Show more*; plugins cannot switch Joplin's own
note list to all notes, so the list is in the panel. Plugins cannot place their panel themselves; the first time, the plugin opens Joplin's
layout mode and asks you to click the left arrow on the panel until it is the leftmost column (on the way
it sometimes sits above or below a neighbour; keep clicking), then press Escape. Joplin keeps that layout.
Switching off brings Joplin's sidebar back; the panel stays where you put it.

![Panel with custom order, colors and favorites next to Joplin's sidebar](images/screenshot-tree.png)

![Right click menu with favorites and colors](images/screenshot-menu.png)

![Panel with notes, a virtual notebook and the tag tree](images/screenshot-panel-0.3.png)

### notDIRK style (off by default, desktop)

- Colours sidebar, note list, title, toolbars, Markdown editor, Rich Text editor and the rendered note
- **Follows Joplin:** dark style on a dark Joplin theme, light style on a light one. To follow the
  system, turn on Joplin's *Appearance → Automatically switch theme to match system theme*.
- **Changes at once**, no restart: switch it on or off with *View → notDIRK style on/off*
- **Notebook accent:** the title line and headings take the colour of the note's notebook
  (set in the notebook tree; can be turned off)
- Printing and PDF export stay black on white
- Do not combine it with other theme plugins or a custom `userchrome.css` that colours the same areas

![notDIRK style, dark](images/screenshot-style-dark.png)

### Timestamp (off by default, desktop and mobile)

The stamp of the plugin [Insert Timestamp](https://github.com/notDIRK/joplin-plugin-insert-timestamp),
built in. Switch it on and restart Joplin. **If Insert Timestamp is installed, uninstall it first:**
both would add a button and use Ctrl+Alt+D.

- Insert with the **toolbar button**, **Ctrl+Alt+D** or *Edit → Insert timestamp*
- **Template** with placeholders: any date format such as `{YYYY-MM-DD HH:mm}`, `{user}`, `{note}`,
  `{notebook}`, `{path}`, `{notelink}`, `{iso}`, `{br}`, `{b}bold{/b}` and more
- *Tools → Edit timestamp template…* opens an editor with a live preview and the list of placeholders
- Default: `*** {YYYY-MM-DD HH:mm:ss} ***`. Settings of Insert Timestamp are not taken over.

## How the sync works

The order, favorite flag, color, icon and the subpages of its notes are stored as plugin data on each
notebook (Joplin's *user data*). Subpages are stored with the notebook on purpose: data on the note would
change the note, and editing it on two devices at once would make Joplin create a conflict copy.
They travel with the notebook through every sync target Joplin supports. A drop writes only the notebook
you moved, so two devices rarely change the same notebook. Joplin's own sidebar keeps sorting by name;
the custom order shows in the plugin's panel.

## Installation

In Joplin: *Tools → Options → Plugins*, search for **Notebook Multitool**, install, restart Joplin.
Then open the panel with *View → Toggle Notebook Multitool panel*.

Install the plugin on every device whose panel should show the order. Joplin 3.7 or newer.
On mobile only the timestamp works (the tree and the style need the desktop app).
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
