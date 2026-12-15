# Changelog

## 0.2.1 (2026-12-15)

Update if you use the WP-CLI scripts: the first three fixes protect page data.

- Two saves in the same second no longer overwrite the first backup.
- A restore checks the file and backs up the current page first.
- On Windows, arguments such as `/wp-content` reach WP-CLI unchanged. Git Bash used
  to turn them into `C:/Program Files/Git/wp-content`.
- Captures wait for backgrounds that Elementor loads during the scroll.
- A spec with a key the tool does not know stops with an error instead of passing.

## 0.2.0 (2026-12-15)

Renamed from `figma-elementor-fidelity` to `elementor-from-figma`. If you installed
0.1.0, remove the old name and install the new one.

## 0.1.0 (2026-12-15)

First public version.
