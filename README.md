# Electron Stopwatch

An Electron stopwatch application built with TypeScript and a system tray.

**Important:** The app always starts minimized to the system tray. After launch, find its tray icon and click it to open the window.

## Features

### Core features

- **Stopwatch** with hundredth-of-a-second precision
- **Controls:** Start, Pause, and Stop
- **Time display** in `MM:SS.CC` format (minutes:seconds.hundredths), or `HH:MM:SS.CC` for longer durations
- **Starts in the tray:** the app always launches minimized to the system tray

### System tray

- **Tray icon** displays the stopwatch status:
  - `—` when the stopwatch is stopped
  - `Xs` when running for less than 60 seconds
  - `Xm` when the elapsed time is less than 60 minutes
  - `X.Xh` when the elapsed time is at least one hour
  - `p` when the stopwatch is paused
- **Tooltip** shows the current status and time on hover
- **Left-click** the tray icon to show or hide the app window
- **Double-click** the tray icon to show the app window
- **Tray context menu:**
  - "Show" / "Minimize to Tray" toggles window visibility
  - "Quit" closes the app after confirmation, unless confirmation is disabled in Settings

### Window controls

- Closing the window minimizes the app to the tray
- The app window has a "Minimize to Tray" button
- The app window has a "Close" button to quit the app after confirmation

## Installation

```bash
npm install
```

## Run

```bash
npm start
```

or

```bash
npm run dev
```

**Note:** After launch, the app automatically minimizes to the system tray and its window is not shown. To open it, find the stopwatch icon in the tray and click it.

## Build

```bash
npm run build
```

## Package the app

To create an executable:

```bash
npm run build:electron
```

The packaged app will be in the `release/` directory.

## Portable mode

Packaged builds include a `portable-mode` marker. When the marker's directory is writable, the stopwatch stores its elapsed time in `settings.json` beside the marker. On the next launch, the saved time is restored in a paused state. If the directory is read-only, settings are stored in Electron's per-user `userData` directory instead. Remove the marker from the packaged resources to always use `userData`.

For E2E runs, set `STOPWATCH_SETTINGS_PATH` to use an isolated settings file.

## Tests

The project includes Playwright E2E tests:

```bash
# Run tests
npm run test:e2e

# Run tests with the UI
npm run test:e2e:ui

# Run tests in headed mode
npm run test:e2e:headed
```

Open **Settings** from the main window or tray menu to control quit confirmation and customize the window, stopwatch panel, controls, and tray icon colors. Enter a `#RRGGBB` HEX value or use the color picker, then choose Apply or Save.

## Project structure

- `src/main.ts` - Electron main process, including stopwatch and tray logic
- `src/renderer.ts` - renderer process UI logic
- `src/preload.ts` - secure communication bridge between processes
- `src/index.html` - app HTML interface
- `tests/e2e/` - Playwright E2E tests
