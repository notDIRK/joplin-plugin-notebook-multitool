# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.0] - 2026-12-14

### Added
- Subpages — notes below notes (can be turned off): Tab / Shift+Tab on a note in the panel, *Insert as subpage*
  when a note is dropped on another note (or *Combine…*, as before), *New subpage* and *Move up one level* in the
  menu of a note. Subpages open and close like notebooks; the filter shows the notes above a match, and the open
  note's parents open by themselves. A note moved in the panel takes its subpages along (the question says how
  many; undo brings all back). Loops are refused. A note in the trash lets its subpages move up; restored, it
  gets them back. Every step can be undone; *Remove Notebook Multitool data* removes the hierarchy too.
- *Make subpage of…* in the menu of a note: pick the parent from the notes of the same notebook (not the note
  itself or its own subpages), or the top level.
- Tags, virtual notebooks and *All notes* show the notes above a subpage as its path ("Plan › Budget").
- The hierarchy is stored with the notebook (user data key `h`, `{v:1, p:{child: parent}}`), not with the note,
  so changing it never changes a note and cannot cause conflict copies. Entries of notes that left the notebook
  are ignored and dropped on the next write. Joplin's own note list stays flat.

## [0.3.2] - 2026-12-14

### Added
- *All notes* at the top of the panel: the notes of every notebook in Joplin's sort order, loaded 100 at a
  time (*Show more*), only while open; the filter narrows it. Plugins cannot switch Joplin's own note list
  to all notes, so this completes the panel as a replacement for Joplin's sidebar.

## [0.3.1] - 2026-12-14

### Added
- Panel instead of Joplin's sidebar (off by default): *View → Notebook Multitool instead of the sidebar* or
  the switch in the options hides Joplin's sidebar; the panel then offers **+** (new notebook), the trash and
  a sync button. As plugins cannot place their panel, the first time the plugin opens Joplin's layout mode
  with a short explanation; Joplin keeps the layout. Switching off brings the sidebar back.

## [0.3.0] - 2026-12-14

### Added
- Notes in the tree (can be turned off): an expanded notebook lists its notes below its sub-notebooks,
  sorted like Joplin's note list; click opens, drag onto a notebook moves (asks first, can be undone).
  Only notes of expanded notebooks are loaded.
- Filter above the tree for notebooks, loaded notes, tags and virtual notebooks; accents and case do not matter.
- Icons: an emoji per notebook, synced like order and color. Notebooks with an icon store their data as
  version 2, so a device still on 0.2 leaves them unchanged instead of dropping the icon.
- Tags as a tree (can be turned off): "project/alpha" below "project"; click opens the tag in Joplin,
  expanding lists its notes in the panel.
- Virtual notebooks: saved searches in Joplin's search syntax (e.g. `tag:a tag:b` for notes with both tags),
  up to 100 notes each; add, edit, delete, or create one from a tag. They sync: each one is a tag without
  notes (Joplin lists only tags with notes) holding the search as plugin user data. One tag per virtual
  notebook, because sync keeps the newer copy of an item as a whole.
- Combine notes: drag a note onto another note, or right click *Combine with the open note*. A new note in
  the target's notebook holds both texts below their titles; tags are merged; the originals stay or go to
  the trash. Undo trashes the new note and restores the originals. HTML notes are refused.
- *Remove Notebook Multitool data* also deletes the virtual notebooks.
- The panel takes the notDIRK colours when the notDIRK style is on.

## [0.2.0] - 2026-12-14

### Added
- notDIRK style (optional, off by default, desktop): a dark and a light colour layer over Joplin's theme for
  sidebar, note list, title, toolbars, both editors and the rendered note. Follows Joplin's light or dark theme
  and changes without a restart; *View → notDIRK style on/off*. Headings and the title line take the colour of
  the note's notebook (can be turned off). Printing and PDF export stay black on white.
- Timestamp (optional, off by default, desktop and mobile): the stamp of Insert Timestamp 1.1.0 built in —
  toolbar button, Ctrl+Alt+D, template editor with live preview. Own command and setting names, so it does not
  clash with an installed Insert Timestamp (uninstall that one before switching this on).
- Every part can be switched on or off under *Tools → Options → Notebook Multitool*.

### Changed
- The plugin now also runs on mobile; there only the timestamp is available.

## [0.1.1] - 2026-12-13

### Changed
- First release built and published by GitHub Actions (npm Trusted Publishing with provenance). No functional changes.

### Fixed
- Changelog: release date of 0.1.0 is 2026-12-13.

## [0.1.0] - 2026-12-13

### Added
- Notebook tree panel with drag and drop and keyboard control.
- Custom notebook order, favorites and colors, stored as notebook user data and synced to all devices.
- Colors are inherited by sub-notebooks; favorites are listed on top with their path.
- Undo for every change; confirmation before moving a notebook into another one (setting).
- Moves into or out of shared notebooks are refused; drops are checked against fresh data.
- Refresh after sync and after changes in Joplin's sidebar.
- Command to remove all plugin data from all notebooks.
- English and German.
