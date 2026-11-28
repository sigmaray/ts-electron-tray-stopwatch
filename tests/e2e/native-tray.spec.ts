// Verify that real X11 clicks on the system tray icon control the stopwatch window.
import { test, expect, _electron as electron } from '@playwright/test';
import * as os from 'os';
import * as path from 'path';
import { execFileSync } from 'child_process';

test('real X11 clicks on the tray icon show and hide the stopwatch window', async () => {
  test.skip(process.platform !== 'linux' || process.env.E2E_NATIVE_TRAY !== '1',
    'This test requires the Xfce tray test environment.');

  const helperSource = path.join(__dirname, 'helpers/native-x11-input.c');
  const helperBinary = path.join(os.tmpdir(), `native-x11-input-${process.pid}`);
  const settingsPath = path.join(os.tmpdir(), `stopwatch-native-tray-${process.pid}.json`);
  execFileSync('gcc', [helperSource, '-o', helperBinary, '-lXtst', '-lX11']);

  const app = await electron.launch({
    executablePath: require('electron'),
    args: ['--no-sandbox', path.join(__dirname, '../../dist/main.js')],
    env: { ...process.env, ELECTRON_DISABLE_SANDBOX: '1', ALLOW_ONLY_ONE_INSTANCE: 'false', STOPWATCH_SETTINGS_PATH: settingsPath },
  });

  const isWindowVisible = () => app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.isVisible() ?? false);
  const clickTrayIcon = () => execFileSync(helperBinary, ['click', '16', '18', '1']);

  try {
    await expect.poll(() => app.windows().length).toBeGreaterThan(0);
    await expect.poll(isWindowVisible).toBe(false);

    clickTrayIcon();
    await expect.poll(isWindowVisible).toBe(true);

    clickTrayIcon();
    await expect.poll(isWindowVisible).toBe(false);

    clickTrayIcon();
    await expect.poll(isWindowVisible).toBe(true);
    await expect(app.windows()[0].locator('#stopwatchDisplay')).toBeVisible();
  } finally {
    await app.close();
    try { require('fs').unlinkSync(helperBinary); } catch { /* The temporary helper may already be gone. */ }
    try { require('fs').unlinkSync(settingsPath); } catch { /* The temporary settings file may not exist. */ }
  }
});
