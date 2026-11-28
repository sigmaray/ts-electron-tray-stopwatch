// Exercise the stopwatch UI, settings window, persistence, and quit behavior in Electron.
import { test, expect, _electron as electron } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const settingsPath = path.join(os.tmpdir(), `stopwatch-e2e-${process.pid}.json`);

test.describe('Stopwatch Application', () => {
  let electronApp: any;
  let window: any;

  test.beforeAll(async () => {
    // Launch the actual Electron app
    try { fs.unlinkSync(settingsPath); } catch { /* No previous test settings exist. */ }
    const electronPath = require('electron');
    const mainPath = path.join(__dirname, '../../dist/main.js');
    
    electronApp = await electron.launch({
      executablePath: electronPath,
      args: ['--no-sandbox', mainPath],
      env: {
        ...process.env,
        ELECTRON_DISABLE_SANDBOX: '1',
        ALLOW_ONLY_ONE_INSTANCE: 'false',
        STOPWATCH_SETTINGS_PATH: settingsPath,
      },
    });

    // Get the first app window
    window = await electronApp.firstWindow();
    
    // Wait for the app to load
    await window.waitForLoadState('domcontentloaded');
    
    // Wait for the main elements to appear
    await window.waitForSelector('#stopwatchDisplay', { timeout: 10000 });
    
    // Wait for the app to initialize
    await window.waitForTimeout(1000);
  });

  test.afterAll(async () => {
    // Close the Electron app after all tests
    if (electronApp) {
      await electronApp.evaluate(({ app }: any) => {
        if ((globalThis as any).__originalQuit) app.quit = (globalThis as any).__originalQuit;
      }).catch(() => undefined);
      await electronApp.close();
    }
    try { fs.unlinkSync(settingsPath); } catch { /* The temporary settings file may not exist. */ }
  });

  test.beforeEach(async () => {
    // Ensure the window is visible before each test
    if (window) {
      await window.bringToFront();
      
      // Reset the stopwatch if it is running
      const stopBtn = window.locator('#stopBtn');
      const isStopEnabled = await stopBtn.isEnabled().catch(() => false);
      if (isStopEnabled) {
        await stopBtn.click();
        await window.waitForTimeout(300);
      }
    }
  });

  test('should display the initial state', async () => {
    // Check that the stopwatch displays 00:00.00
    await expect(window.locator('#stopwatchDisplay')).toHaveText('00:00.00');
    
    // Check that the Start button is enabled
    await expect(window.locator('#startBtn')).toBeEnabled();
    
    // Check that the Pause and Stop buttons are disabled
    await expect(window.locator('#pauseBtn')).toBeDisabled();
    await expect(window.locator('#stopBtn')).toBeDisabled();
  });

  test('should start the stopwatch', async () => {
    // Start the stopwatch
    await window.click('#startBtn');
    
    // Wait for the UI to update
    await window.waitForTimeout(300);
    
    // Check that the Start button is disabled
    await expect(window.locator('#startBtn')).toBeDisabled();
    
    // Check that the Pause and Stop buttons are enabled
    await expect(window.locator('#pauseBtn')).toBeEnabled();
    await expect(window.locator('#stopBtn')).toBeEnabled();
    
    // Check that the stopwatch has started counting (not 00:00.00)
    await window.waitForTimeout(500);
    const timerText = await window.locator('#stopwatchDisplay').textContent();
    expect(timerText).not.toBe('00:00.00');
    
    // Check the time format (it should include hundredths of a second)
    expect(timerText).toMatch(/\d{2}:\d{2}\.\d{2}/);
  });

  test('should stop the stopwatch', async () => {
    // Start the stopwatch
    await window.click('#startBtn');
    
    // Wait for the UI to update
    await window.waitForTimeout(500);
    
    // Stop the stopwatch
    await window.click('#stopBtn');
    
    // Wait for the UI to update
    await window.waitForTimeout(300);
    
    // Check that the stopwatch has stopped
    await expect(window.locator('#stopwatchDisplay')).toHaveText('00:00.00');
    
    // Check that the Start button is enabled
    await expect(window.locator('#startBtn')).toBeEnabled();
    
    // Check that the Pause and Stop buttons are disabled
    await expect(window.locator('#pauseBtn')).toBeDisabled();
    await expect(window.locator('#stopBtn')).toBeDisabled();
  });

  test('should pause and resume the stopwatch', async () => {
    // Start the stopwatch
    await window.click('#startBtn');
    
    // Wait for the UI to update
    await window.waitForTimeout(500);
    
    // Pause
    await window.click('#pauseBtn');
    
    // Wait for the UI to update
    await window.waitForTimeout(300);
    
    // Check that the button displays "Pause" (it should be disabled)
    await expect(window.locator('#pauseBtn')).toBeDisabled();
    
    // Check that the Start button displays "Resume"
    await expect(window.locator('#startBtn')).toHaveText('Resume');
    await expect(window.locator('#startBtn')).toBeEnabled();
    
    // Save the paused time
    const pausedTime = await window.locator('#stopwatchDisplay').textContent();
    
    // Wait briefly; the time should not change
    await window.waitForTimeout(1000);
    await expect(window.locator('#stopwatchDisplay')).toHaveText(pausedTime!);
    
    // Resume using the Start button
    await window.click('#startBtn');
    
    // Wait for the UI to update
    await window.waitForTimeout(300);
    
    // Check that the button displays "Start" and is disabled
    await expect(window.locator('#startBtn')).toHaveText('Start');
    await expect(window.locator('#startBtn')).toBeDisabled();
    
    // Check that the Pause button is enabled
    await expect(window.locator('#pauseBtn')).toBeEnabled();
    
    // Wait briefly; the time should change
    await window.waitForTimeout(1500);
    const resumedTime = await window.locator('#stopwatchDisplay').textContent();
    expect(resumedTime).not.toBe(pausedTime);
  });

  test('should display the stopwatch status', async () => {
    const status = window.locator('#status');
    
    // Check the initial status
    await expect(status).toContainText('Stopwatch stopped');
    
    // Start the stopwatch
    await window.click('#startBtn');
    await window.waitForTimeout(300);
    await expect(status).toContainText('Stopwatch running');
    
    // Pause
    await window.click('#pauseBtn');
    await window.waitForTimeout(300);
    await expect(status).toContainText('Stopwatch paused');
    
    // Stop
    await window.click('#stopBtn');
    await window.waitForTimeout(300);
    await expect(status).toContainText('Stopwatch stopped');
  });

  test('should display time with hundredths of a second', async () => {
    // Start the stopwatch
    await window.click('#startBtn');
    
    // Wait for the UI to update
    await window.waitForTimeout(500);
    
    // Check the time format (MM:SS.mm)
    const timerText = await window.locator('#stopwatchDisplay').textContent();
    expect(timerText).toMatch(/^\d{2}:\d{2}\.\d{2}$/);
    
    // Wait a little longer and check that the time has changed
    await window.waitForTimeout(500);
    const newTimerText = await window.locator('#stopwatchDisplay').textContent();
    expect(newTimerText).not.toBe(timerText);
  });

  test('should keep counting when the window is minimized', async () => {
    // Start the stopwatch
    await window.click('#startBtn');
    await window.waitForTimeout(500);
    
    // Save the time
    const timeBefore = await window.locator('#stopwatchDisplay').textContent();
    
    // Minimize to the tray
    await window.evaluate(() => {
      (window as any).electronAPI.minimizeWindow();
    });
    await window.waitForTimeout(1000);
    
    // Show the window again
    await electronApp.evaluate(() => {
      const getTray = (global as any).__tray__;
      if (getTray) {
        const tray = getTray();
        if (tray) {
          tray.emit('click');
        }
      }
    });
    await window.waitForTimeout(500);
    
    // Wait for the elements to load
    await window.waitForSelector('#stopwatchDisplay', { timeout: 5000 });
    
    // Check that the time has changed (the stopwatch kept running)
    const timeAfter = await window.locator('#stopwatchDisplay').textContent();
    expect(timeAfter).not.toBe(timeBefore);
    
    // Stop
    await window.click('#stopBtn');
  });

  test('should minimize the window to the tray', async () => {
    // Check that the window is initially visible
    const isVisibleBefore = await electronApp.evaluate(({ BrowserWindow }) => {
      const windows = BrowserWindow.getAllWindows();
      return windows.length > 0 && windows[0].isVisible();
    });
    expect(isVisibleBefore).toBe(true);

    // Simulate a click on the tray icon to hide the window
    await electronApp.evaluate(() => {
      const getTray = (global as any).__tray__;
      if (getTray) {
        const tray = getTray();
        if (tray) {
          tray.emit('click');
        }
      }
    });

    // Wait for the window to hide
    await window.waitForTimeout(500);

    // Check that the window is hidden
    const isVisibleAfter = await electronApp.evaluate(({ BrowserWindow }) => {
      const windows = BrowserWindow.getAllWindows();
      return windows.length > 0 && windows[0].isVisible();
    });
    expect(isVisibleAfter).toBe(false);
  });

  test('should show the window from the tray', async () => {
    // First minimize the window to the tray
    await window.evaluate(() => {
      (window as any).electronAPI.minimizeWindow();
    });
    await window.waitForTimeout(500);

    // Check that the window is hidden
    const isVisibleBefore = await electronApp.evaluate(({ BrowserWindow }) => {
      const windows = BrowserWindow.getAllWindows();
      return windows.length > 0 && windows[0].isVisible();
    });
    expect(isVisibleBefore).toBe(false);

    // Simulate a click on the tray icon
    await electronApp.evaluate(() => {
      const getTray = (global as any).__tray__;
      if (getTray) {
        const tray = getTray();
        if (tray) {
          tray.emit('click');
        }
      }
    });

    // Wait for the window to appear
    await window.waitForTimeout(500);

    // Check that the window is visible again
    const isVisibleAfter = await electronApp.evaluate(({ BrowserWindow }) => {
      const windows = BrowserWindow.getAllWindows();
      return windows.length > 0 && windows[0].isVisible();
    });
    expect(isVisibleAfter).toBe(true);

    // Ensure the UI elements are available
    await window.waitForSelector('#stopwatchDisplay', { timeout: 5000 });
  });

  test('should preserve state when minimizing and restoring', async () => {
    // Start the stopwatch
    await window.click('#startBtn');
    await window.waitForTimeout(500);

    // Save the stopwatch state
    const timerTextBefore = await window.locator('#stopwatchDisplay').textContent();
    const isRunningBefore = await window.locator('#startBtn').isDisabled();

    // Minimize to the tray
    await electronApp.evaluate(() => {
      const getTray = (global as any).__tray__;
      if (getTray) {
        const tray = getTray();
        if (tray) {
          tray.emit('click');
        }
      }
    });
    await window.waitForTimeout(1000);

    // Show the window again
    await electronApp.evaluate(() => {
      const getTray = (global as any).__tray__;
      if (getTray) {
        const tray = getTray();
        if (tray) {
          tray.emit('click');
        }
      }
    });
    await window.waitForTimeout(500);

    // Wait for the elements to load
    await window.waitForSelector('#stopwatchDisplay', { timeout: 5000 });

    // Check that the stopwatch continues running
    const timerTextAfter = await window.locator('#stopwatchDisplay').textContent();
    const isRunningAfter = await window.locator('#startBtn').isDisabled();

    // The stopwatch should keep running (the time should change)
    expect(isRunningAfter).toBe(true);
    expect(timerTextAfter).not.toBe(timerTextBefore);

    // Stop the stopwatch
    await window.click('#stopBtn');
  });

  test('should handle pausing and resuming with the Start button correctly', async () => {
    // Start the stopwatch
    await window.click('#startBtn');
    await window.waitForTimeout(500);
    
    // Pause
    await window.click('#pauseBtn');
    await window.waitForTimeout(300);
    
    // Save the paused time
    const pausedTime = await window.locator('#stopwatchDisplay').textContent();
    
    // Resume using the Start button (which should display "Resume")
    await window.click('#startBtn');
    await window.waitForTimeout(500);
    
    // Check that the time continued from where it paused
    const resumedTime = await window.locator('#stopwatchDisplay').textContent();
    // The time should be greater than the paused time
    expect(resumedTime).not.toBe(pausedTime);
    
    // Stop
    await window.click('#stopBtn');
  });

  test('color settings synchronize HEX and picker inputs, validate values, and apply colors', async () => {
    const settingsPromise = electronApp.waitForEvent('window');
    await window.getByRole('button', { name: 'Settings' }).click();
    const settingsWindow = await settingsPromise;
    await settingsWindow.waitForLoadState('domcontentloaded');

    const windowColorHex = settingsWindow.locator('#windowBackgroundColorHex');
    const windowColorPicker = settingsWindow.locator('#windowBackgroundColor');
    await windowColorHex.fill('#223344');
    await expect(windowColorPicker).toHaveValue('#223344');

    const panelColorHex = settingsWindow.locator('#panelBackgroundColorHex');
    await settingsWindow.locator('#panelBackgroundColor').evaluate((input: HTMLInputElement) => {
      input.value = '#a1b2c3';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(panelColorHex).toHaveValue('#a1b2c3');

    const invalidHex = settingsWindow.locator('#controlTextColorHex');
    const savedBeforeInvalidInput = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    await invalidHex.fill('#12');
    expect(await invalidHex.evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(false);
    await settingsWindow.locator('#settingsApply').click();
    await expect(invalidHex).toBeFocused();
    expect(JSON.parse(fs.readFileSync(settingsPath, 'utf8'))).toEqual(savedBeforeInvalidInput);

    await invalidHex.fill('#f0e0d0');
    await expect(settingsWindow.locator('#controlTextColor')).toHaveValue('#f0e0d0');
    await settingsWindow.locator('#settingsApply').click();
    await expect(settingsWindow.locator('#settingsStatus')).toHaveText('Settings applied.');
    expect(JSON.parse(fs.readFileSync(settingsPath, 'utf8'))).toMatchObject({
      windowBackgroundColor: '#223344',
      panelBackgroundColor: '#a1b2c3',
      controlTextColor: '#f0e0d0',
    });
    await expect.poll(() => window.evaluate(() => ({
      background: document.documentElement.style.getPropertyValue('--window-background-color'),
      panel: document.documentElement.style.getPropertyValue('--panel-background-color'),
      controlText: document.documentElement.style.getPropertyValue('--control-text-color'),
    }))).toEqual({ background: '#223344', panel: '#a1b2c3', controlText: '#f0e0d0' });

    await settingsWindow.locator('#settingsSave').click();
    await expect.poll(() => settingsWindow.isClosed()).toBe(true);
    const reopenedPromise = electronApp.waitForEvent('window');
    await window.getByRole('button', { name: 'Settings' }).click();
    const reopenedSettings = await reopenedPromise;
    await reopenedSettings.waitForLoadState('domcontentloaded');
    await expect(reopenedSettings.locator('#windowBackgroundColorHex')).toHaveValue('#223344');
    await expect(reopenedSettings.locator('#panelBackgroundColorHex')).toHaveValue('#a1b2c3');
    await expect(reopenedSettings.locator('#controlTextColorHex')).toHaveValue('#f0e0d0');
    await reopenedSettings.locator('#settingsClose').click();
    await expect.poll(() => reopenedSettings.isClosed()).toBe(true);
  });

  test('quit confirmation follows the saved setting', async () => {
    const settingsPromise = electronApp.waitForEvent('window');
    await window.getByRole('button', { name: 'Settings' }).click();
    const settingsWindow = await settingsPromise;
    await settingsWindow.waitForLoadState('domcontentloaded');

    await settingsWindow.locator('#confirmQuit').uncheck();
    await settingsWindow.locator('#settingsApply').click();
    await expect(settingsWindow.locator('#settingsStatus')).toHaveText('Settings applied.');
    expect(JSON.parse(fs.readFileSync(settingsPath, 'utf8')).confirmQuit).toBe(false);
    await settingsWindow.locator('#settingsClose').click();

    await electronApp.evaluate(({ app, dialog }: any) => {
      (globalThis as any).__quitChecks = { dialogCalls: 0, quitCalls: 0 };
      (globalThis as any).__originalQuit = app.quit;
      dialog.showMessageBox = async () => {
        (globalThis as any).__quitChecks.dialogCalls += 1;
        return { response: 0 };
      };
      app.quit = () => { (globalThis as any).__quitChecks.quitCalls += 1; };
    });
    await window.locator('#closeBtn').click();
    await expect.poll(() => electronApp.evaluate(() => (globalThis as any).__quitChecks)).toEqual({
      dialogCalls: 0,
      quitCalls: 1,
    });

    const reopenSettingsPromise = electronApp.waitForEvent('window');
    await window.getByRole('button', { name: 'Settings' }).click();
    const reopenedSettings = await reopenSettingsPromise;
    await reopenedSettings.waitForLoadState('domcontentloaded');
    await reopenedSettings.locator('#confirmQuit').check();
    await reopenedSettings.locator('#settingsApply').click();
    await reopenedSettings.locator('#settingsClose').click();
    await window.locator('#closeBtn').click();
    await expect.poll(() => electronApp.evaluate(() => (globalThis as any).__quitChecks)).toEqual({
      dialogCalls: 1,
      quitCalls: 1,
    });
    await expect.poll(() => JSON.parse(fs.readFileSync(settingsPath, 'utf8')).confirmQuit).toBe(true);
    await electronApp.evaluate(({ app }: any) => {
      if ((globalThis as any).__originalQuit) app.quit = (globalThis as any).__originalQuit;
      delete (globalThis as any).__originalQuit;
    });
  });

  test('restores the saved elapsed time as paused after an application restart', async () => {
    await window.click('#startBtn');
    await window.waitForTimeout(700);
    await window.click('#pauseBtn');
    const savedTime = await window.locator('#stopwatchDisplay').textContent();
    expect(JSON.parse(fs.readFileSync(settingsPath, 'utf8')).elapsedMilliseconds).toBeGreaterThan(0);

    await electronApp.close();
    const electronPath = require('electron');
    const mainPath = path.join(__dirname, '../../dist/main.js');
    electronApp = await electron.launch({
      executablePath: electronPath,
      args: ['--no-sandbox', mainPath],
      env: {
        ...process.env,
        ELECTRON_DISABLE_SANDBOX: '1',
        ALLOW_ONLY_ONE_INSTANCE: 'false',
        STOPWATCH_SETTINGS_PATH: settingsPath,
      },
    });
    window = await electronApp.firstWindow();
    await window.waitForLoadState('domcontentloaded');
    await window.waitForSelector('#stopwatchDisplay', { timeout: 10000 });
    await expect(window.locator('#stopwatchDisplay')).toHaveText(savedTime!);
    await expect(window.locator('#status')).toContainText('Stopwatch paused');
    await expect.poll(() => window.evaluate(() => ({
      background: document.documentElement.style.getPropertyValue('--window-background-color'),
      panel: document.documentElement.style.getPropertyValue('--panel-background-color'),
      controlText: document.documentElement.style.getPropertyValue('--control-text-color'),
    }))).toEqual({ background: '#223344', panel: '#a1b2c3', controlText: '#f0e0d0' });
  });
});

