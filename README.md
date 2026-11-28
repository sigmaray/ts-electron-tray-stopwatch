# Electron Stopwatch

A desktop stopwatch built with Electron and TypeScript. It runs in the system tray, so the main window stays out of the way until you open it.

## Run the app

Install the dependencies and start the app. These commands work in PowerShell, Command Prompt, and POSIX shells:

```bash
npm ci
npm start
```

The app starts hidden in the system tray. Click its tray icon to open the stopwatch. Click the icon again, or choose **Minimize to Tray**, to hide the window.

## Use the stopwatch

- **Start** begins counting. If the stopwatch is paused, this button resumes it.
- **Pause** pauses the current time.
- **Stop** resets the time to zero.
- The display shows hundredths of a second: `MM:SS.CC`. For times over an hour, it shows `HH:MM:SS.CC`.

The tray icon shows a dash when stopped, elapsed seconds or minutes while running, hours for times over an hour, and `p` while paused. Hover over the icon to see the current time and status.

Closing the window with its title-bar close button hides it in the tray. Use **Close** in the window or **Quit** in the tray menu to exit the app. By default, the app asks you to confirm before quitting.

## Settings

Open **Settings** from the main window or the tray menu. You can:

- Turn quit confirmation on or off.
- Change the window background, stopwatch panel, text, control buttons, and tray icon colors.
- Choose colors with the picker or enter a HEX value in `#RRGGBB` format.

Choose **Apply** to save and apply settings while leaving the Settings window open. Choose **Save** to save and close it. **Reset colors to defaults** changes the form values; click Apply or Save to keep them.

## Saved settings and portable mode

The packaged app includes a `portable-mode` marker. When the marker's directory is writable, the app stores settings in `settings.json` beside it. The saved stopwatch time is restored as paused the next time the app starts. If that directory is read-only, settings are stored in Electron's per-user `userData` directory instead.

To use `userData` even when the portable directory is writable, remove `portable-mode` from the packaged resources. The marker is generated during the build and is not tracked in this repository.

For tests, set `STOPWATCH_SETTINGS_PATH` to use a separate settings file.

## Build and package

Compile the app:

```bash
npm run build
```

Create a packaged app for the current platform:

```bash
npm run build:electron
```

Build artifacts are written to `release/`.

## Checks

Run the type check, build, unit tests, and Playwright E2E tests:

```bash
npm run typecheck
npm run build
npm run test:unit
npm run test:e2e
```

The E2E tests launch the actual Electron app. On Linux, they need a display server; use Xvfb in a headless environment. The test for real tray clicks runs in the XFCE Docker environment:

```bash
docker build --file tests/native-tray/Dockerfile --tag stopwatch-native-tray-test .
docker run --rm --shm-size=2g stopwatch-native-tray-test
```

## Project layout

- `src/main.ts` — Electron main process, stopwatch logic, and tray menu
- `src/renderer.ts` — stopwatch window behavior
- `src/preload.ts` — secure API between the main process and windows
- `src/settings.html` — settings window
- `src/settings.ts` — settings validation and storage
- `tests/e2e/` — Playwright end-to-end tests
- `tests/unit/` — settings storage tests
