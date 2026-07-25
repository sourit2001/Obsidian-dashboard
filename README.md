# Obsidian Card Dashboard

A visual, customizable dashboard plugin for Obsidian desktop and mobile.

## Features

- Responsive card-based dashboard with configurable navigation targets
- Customizable banner title, subtitle, typography, colors, size, and alignment
- Banner image selection, positioning, and crop controls
- Calendar and analog/digital clock widgets
- Tomato-shaped Pomodoro timer with focus and rest modes
- Reorderable, resizable, and hideable widgets
- Mobile-safe light dashboard styling

## Install manually

1. Download `main.js`, `manifest.json`, and `styles.css`.
2. Create `<your-vault>/.obsidian/plugins/card-dashboard/`.
3. Copy the three files into that folder.
4. Restart Obsidian.
5. Enable **Card Dashboard** under **Settings → Community plugins**.

Plugin preferences are stored locally in `data.json`; that file is intentionally
not included in this repository.

## Development

This repository contains the ready-to-run plugin bundle. Validate the JavaScript
before publishing:

```bash
node --check main.js
```
