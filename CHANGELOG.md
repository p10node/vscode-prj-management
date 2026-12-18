# Changelog

## 0.3.0

- *Saved* view grouped by tag: opening or closing a tag, or *Expand All* / *Collapse All*, now applies to every window: the windows already open follow at once, and new windows open with the same tags open instead of every tag. *Expand All* / *Collapse All* also set the state of tags created later. The state is kept in `tag-state.json` in the extension's global storage.

## 0.2.1

- Maintenance release: the release workflow now uses GitHub Actions that run on Node 24. No changes to the extension itself.

## 0.2.0

- *Saved* view title shows the number of saved projects, e.g. *Saved (12)*.
- *Saved* view grouped by tag: *Expand All* and *Collapse All* buttons in the title bar.
- *Detected (Git)* view starts collapsed. Existing installs keep the state they already have.

## 0.1.1

- Store listing: fuller description and more search keywords; Q&A now points to GitHub issues.

## 0.1.0

- Save the current folder or `.code-workspace` as a project; switch with `Cmd+Alt+P` (`Shift+Alt+P` on Windows/Linux).
- Projects open in a new window by default (`p10.openIn`); *Open in Current Window* replaces the open one.
- Sidebar with *Saved* (as a list or grouped by tag) and *Detected (Git)* views.
- Tags, filter by tag, and sorting by name, path, saved order or last opened.
- Git repositories auto-detected under `p10.git.baseFolders`.
- Status bar item with the current project.
- Plain `projects.json` storage, reloaded on external edits; never overwritten while it has a syntax error.
