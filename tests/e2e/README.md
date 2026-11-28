# E2E Tests

E2E tests for the Electron Stopwatch app, written with Playwright.

## Installation

Install dependencies before running the tests:

```bash
npm install
```

You also need to install the Playwright browsers:

```bash
npx playwright install
```

## Running tests

### All tests

```bash
npm run test:e2e
```

### With the UI

```bash
npm run test:e2e:ui
```

### In headed mode (with a visible browser)

```bash
npm run test:e2e:headed
```

## Test structure

Tests are in the file `stopwatch.spec.ts` and cover the following scenarios:

- Display the initial state
- Start the stopwatch
- Stop the stopwatch
- Pause and resume the stopwatch
- Display time with hundredths of a second
- Display stopwatch status
- Minimize and restore the window
- Preserve state when minimized
- Synchronize settings color pickers and HEX inputs, validate values, and persist colors across restart

## Notes

The tests launch the Electron app through the webServer configured in Playwright.
The app opens as a local file using the `file://` protocol.

The app must be built for the tests to run (`npm run build`).

