// Run the stopwatch's Electron main process, including its windows, tray, and saved state.
import { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, dialog, screen } from 'electron';
import * as path from 'path';
import { createCanvas } from 'canvas';
import { createSettingsStore, DEFAULT_COLORS, normalizeHexColor, StopwatchColors } from './settings';

// Extend the app type with the isQuitting property
declare global {
  namespace Electron {
    interface App {
      isQuitting?: boolean;
    }
  }
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let settingsWindow: BrowserWindow | null = null;
let settingsStore: ReturnType<typeof createSettingsStore> | null = null;
let lastPersistedSecond = -1;
let appColors: StopwatchColors = { ...DEFAULT_COLORS };
let confirmQuit = true;

// Constant controlling whether only one app instance is allowed
const ALLOW_ONLY_ONE_INSTANCE = process.env.ALLOW_ONLY_ONE_INSTANCE !== 'false';

// Export tray for testing (development mode only)
if (process.env.NODE_ENV === 'test' || process.env.ELECTRON_DISABLE_SANDBOX) {
  (global as any).__tray__ = () => tray;
}

let stopwatchState: { elapsedSeconds: number; elapsedMilliseconds: number; isRunning: boolean; isPaused: boolean } = {
  elapsedSeconds: 0,
  elapsedMilliseconds: 0,
  isRunning: false,
  isPaused: false
};

// Stopwatch variables in the main process
let stopwatchInterval: NodeJS.Timeout | null = null;
let startTime: number = 0; // Time when the stopwatch started
let lastTrayUpdateSeconds: number = -1; // Last second value used to update the tray icon
let lastTrayState: { isRunning: boolean; isPaused: boolean } | null = null; // Last state used to track changes
let quitSavePending = false;

function updateTrayMenu(): void {
  if (!tray) return;
  const isVisible = mainWindow?.isVisible() ?? false;
  const toggleLabel = isVisible ? 'Minimize to Tray' : 'Show';

  const contextMenu = Menu.buildFromTemplate([
    {
      label: toggleLabel,
      click: () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          mainWindow.show();
          mainWindow.focus();
        }
        updateTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Settings',
      click: openSettingsWindow,
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => { void requestQuit(); },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

function createTextIcon(text: string): Electron.NativeImage {
  const size = 22; // Standard tray icon size
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  
  const bgColor = appColors.trayIconBackgroundColor;
  const textColor = '#FFFFFF';
  
  // Draw the background
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, size, size);
  
  // Draw the text
  ctx.fillStyle = textColor;
  ctx.font = 'bold 12px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, size / 2, size / 2);
  
  // Convert the canvas to a buffer
  const buffer = canvas.toBuffer('image/png');
  return nativeImage.createFromBuffer(buffer);
}

function formatTimeForTray(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  
  const mins = Math.floor(seconds / 60);
  if (mins < 60) {
    return `${mins}m`;
  }
  
  // Show larger values in hours with one decimal place
  const hours = seconds / 3600;
  return `${hours.toFixed(1)}h`;
}

function updateTrayIcon(): void {
  if (!tray) return;
  
  // Update the tray icon only when the second value or state changes
  // This prevents flicker from overly frequent updates
  const currentSeconds = stopwatchState.elapsedSeconds;
  const currentState = { isRunning: stopwatchState.isRunning, isPaused: stopwatchState.isPaused };
  
  const stateChanged = !lastTrayState || 
    lastTrayState.isRunning !== currentState.isRunning || 
    lastTrayState.isPaused !== currentState.isPaused;
  
  const secondsChanged = lastTrayUpdateSeconds !== currentSeconds;
  
  // Update only when the seconds or state change
  if (!stateChanged && !secondsChanged) return;
  
  lastTrayUpdateSeconds = currentSeconds;
  lastTrayState = { ...currentState };
  
  let icon: Electron.NativeImage;
  let tooltipText: string;
  
  if (stopwatchState.isPaused && stopwatchState.elapsedSeconds > 0) {
    // Stopwatch paused - show "p"
    icon = createTextIcon('p');
    tooltipText = `Stopwatch paused: ${formatTimeForTray(stopwatchState.elapsedSeconds)}`;
  } else if (stopwatchState.isRunning && stopwatchState.elapsedSeconds >= 0) {
    // Show elapsed seconds
    const text = formatTimeForTray(stopwatchState.elapsedSeconds);
    icon = createTextIcon(text);
    tooltipText = `Stopwatch: ${formatTimeForTray(stopwatchState.elapsedSeconds)}`;
  } else {
    // Show a dash when the stopwatch is stopped
    icon = createTextIcon('—');
    tooltipText = 'Stopwatch is stopped';
    lastTrayUpdateSeconds = -1;
  }
  
  tray.setImage(icon);
  tray.setToolTip(tooltipText);
}

function sendStopwatchUpdateToRenderer(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('stopwatch-update', {
      elapsedSeconds: stopwatchState.elapsedSeconds,
      elapsedMilliseconds: stopwatchState.elapsedMilliseconds,
      isRunning: stopwatchState.isRunning,
      isPaused: stopwatchState.isPaused
    });
  }
  
  updateTrayIcon();
}

function startStopwatch(): void {
  if (stopwatchInterval) {
    clearInterval(stopwatchInterval);
  }
  
  if (stopwatchState.isPaused) {
    // Resume from the paused position
    startTime = Date.now() - stopwatchState.elapsedMilliseconds;
  } else {
    // Start again
    stopwatchState.elapsedSeconds = 0;
    stopwatchState.elapsedMilliseconds = 0;
    startTime = Date.now();
    lastTrayUpdateSeconds = -1; // Reset the tray update counter
    lastTrayState = null; // Reset the state to force an update
  }
  
  stopwatchState.isRunning = true;
  stopwatchState.isPaused = false;
  
  stopwatchInterval = setInterval(() => {
    const currentTime = Date.now();
    const elapsedMs = currentTime - startTime;
    stopwatchState.elapsedMilliseconds = elapsedMs;
    stopwatchState.elapsedSeconds = Math.floor(elapsedMs / 1000);
    sendStopwatchUpdateToRenderer();
    if (stopwatchState.elapsedSeconds !== lastPersistedSecond) {
      persistStopwatchState();
    }
  }, 10); // Update every 10 ms for smooth hundredths display
  persistStopwatchState();
  sendStopwatchUpdateToRenderer();
}

function pauseStopwatch(): void {
  if (!stopwatchInterval || !stopwatchState.isRunning) return;
  
  clearInterval(stopwatchInterval);
  stopwatchInterval = null;

  stopwatchState.elapsedMilliseconds = Math.max(0, Date.now() - startTime);
  stopwatchState.elapsedSeconds = Math.floor(stopwatchState.elapsedMilliseconds / 1000);
  
  stopwatchState.isRunning = false;
  stopwatchState.isPaused = true;
  persistStopwatchState();
  sendStopwatchUpdateToRenderer();
}

function stopStopwatch(): void {
  if (stopwatchInterval) {
    clearInterval(stopwatchInterval);
    stopwatchInterval = null;
  }
  
  stopwatchState.elapsedSeconds = 0;
  stopwatchState.elapsedMilliseconds = 0;
  stopwatchState.isRunning = false;
  stopwatchState.isPaused = false;
  startTime = 0;
  lastTrayUpdateSeconds = -1; // Reset the tray update counter
  lastTrayState = null; // Reset the state to force an update
  persistStopwatchState();
  sendStopwatchUpdateToRenderer();
}

function persistStopwatchState(): Promise<void> {
  lastPersistedSecond = stopwatchState.elapsedSeconds;
  return settingsStore?.save({ elapsedMilliseconds: stopwatchState.elapsedMilliseconds, confirmQuit, ...appColors })
    ?? Promise.resolve();
}

function restoreStopwatchState(): void {
  settingsStore = createSettingsStore({
    appPath: app.getAppPath(),
    resourcesPath: process.resourcesPath,
    userDataPath: app.getPath('userData'),
    overridePath: process.env.STOPWATCH_SETTINGS_PATH,
  });
  const settings = settingsStore.load();
  confirmQuit = settings.confirmQuit;
  appColors = {
    windowBackgroundColor: settings.windowBackgroundColor,
    panelBackgroundColor: settings.panelBackgroundColor,
    contentTextColor: settings.contentTextColor,
    controlBackgroundColor: settings.controlBackgroundColor,
    controlTextColor: settings.controlTextColor,
    trayIconBackgroundColor: settings.trayIconBackgroundColor,
  };
  stopwatchState.elapsedMilliseconds = settings.elapsedMilliseconds;
  stopwatchState.elapsedSeconds = Math.floor(settings.elapsedMilliseconds / 1000);
  stopwatchState.isPaused = settings.elapsedMilliseconds > 0;
  lastPersistedSecond = stopwatchState.elapsedSeconds;
}

function createAppIcon(): Electron.NativeImage {
  const size = 256; // Large app icon size
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  
  // Gradient background (green for the stopwatch)
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, '#10b981');
  gradient.addColorStop(1, '#059669');
  
  // Draw a rounded rectangle
  const radius = size * 0.15;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(size - radius, 0);
  ctx.quadraticCurveTo(size, 0, size, radius);
  ctx.lineTo(size, size - radius);
  ctx.quadraticCurveTo(size, size, size - radius, size);
  ctx.lineTo(radius, size);
  ctx.quadraticCurveTo(0, size, 0, size - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.fill();
  
  // Draw the stopwatch icon (a circle with a dot in the center)
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = size * 0.03;
  
  // Outer circle
  const centerX = size / 2;
  const centerY = size / 2;
  const circleRadius = size * 0.3;
  
  ctx.beginPath();
  ctx.arc(centerX, centerY, circleRadius, 0, 2 * Math.PI);
  ctx.stroke();
  
  // Center dot
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.05, 0, 2 * Math.PI);
  ctx.fill();
  
  // Convert the canvas to a buffer
  const buffer = canvas.toBuffer('image/png');
  return nativeImage.createFromBuffer(buffer);
}

function createWindow(): void {
  const appIcon = createAppIcon();
  
  // Get the primary display
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;
  const { x, y } = primaryDisplay.workArea;
  
  // Calculate the position to center the window on the primary display
  const windowWidth = 600;
  const windowHeight = 700;
  const windowX = x + Math.floor((width - windowWidth) / 2);
  const windowY = y + Math.floor((height - windowHeight) / 2);
  
  mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    x: windowX,
    y: windowY,
    icon: appIcon,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    show: false, // Always launch the app minimized
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.webContents.once('did-finish-load', () => {
    mainWindow?.webContents.send('app-colors-updated', appColors);
    sendStopwatchUpdateToRenderer();
  });

  // Hide the window after loading
  mainWindow.once('ready-to-show', () => {
    if (mainWindow) {
      mainWindow.hide();
    }
  });

  // Handle window close by minimizing to the tray
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('minimize', () => {
    mainWindow?.hide();
  });

  mainWindow.on('show', updateTrayMenu);
  mainWindow.on('hide', updateTrayMenu);
}

function openSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }

  const workArea = screen.getPrimaryDisplay().workArea;
  const width = 520;
  const height = Math.min(680, workArea.height);
  settingsWindow = new BrowserWindow({
    width,
    height,
    x: workArea.x + Math.round((workArea.width - width) / 2),
    y: workArea.y + Math.round((workArea.height - height) / 2),
    resizable: true,
    show: false,
    title: 'Settings',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  settingsWindow.loadFile(path.join(__dirname, 'settings.html'));
  settingsWindow.once('ready-to-show', () => settingsWindow?.show());
  settingsWindow.on('closed', () => { settingsWindow = null; });
}

async function requestQuit(): Promise<void> {
  if (confirmQuit) {
    const result = await dialog.showMessageBox(mainWindow || null as any, {
      type: 'question',
      buttons: ['Cancel', 'Close'],
      defaultId: 0,
      cancelId: 0,
      title: 'Confirmation',
      message: 'Are you sure you want to close the app?',
    });
    if (result.response !== 1) return;
  }
  app.isQuitting = true;
  app.quit();
}

function createTray(): void {
  // Initial icon with a dash
  tray = new Tray(createTextIcon('—'));

  updateTrayMenu();
  updateTrayIcon();

  // Left-click the icon to show or hide the window
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
    updateTrayMenu();
  });

  // Double-clicking the icon also shows the window
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
    updateTrayMenu();
  });
}

// App initialization function
function initializeApp(): void {
  restoreStopwatchState();
  createWindow();
  createTray();

  ipcMain.on('settings-window-open', openSettingsWindow);
  ipcMain.handle('get-app-preferences', () => ({ ...appColors, confirmQuit }));
  ipcMain.handle('save-app-preferences', async (_event, candidate: unknown) => {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      return { ok: false, error: 'Invalid color settings.' };
    }
    const source = candidate as Record<string, unknown>;
    if (typeof source.confirmQuit !== 'boolean') {
      return { ok: false, error: 'Invalid settings.' };
    }
    const normalized: StopwatchColors = { ...DEFAULT_COLORS };
    for (const key of Object.keys(DEFAULT_COLORS) as (keyof StopwatchColors)[]) {
      const color = normalizeHexColor(source[key]);
      if (!color) return { ok: false, error: 'Enter each color in #RRGGBB format.' };
      normalized[key] = color;
    }
    confirmQuit = source.confirmQuit;
    appColors = normalized;
    await persistStopwatchState();
    lastTrayUpdateSeconds = -1;
    lastTrayState = null;
    updateTrayIcon();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app-colors-updated', appColors);
    }
    return { ok: true };
  });

  // Handle stopwatch commands from the renderer
  ipcMain.on('stopwatch-start', () => {
    startStopwatch();
  });

  ipcMain.on('stopwatch-stop', () => {
    stopStopwatch();
  });

  ipcMain.on('stopwatch-pause', () => {
    pauseStopwatch();
  });

  // Handle minimizing the window to the tray
  ipcMain.on('minimize-window', () => {
    if (mainWindow) {
      mainWindow.hide();
      updateTrayMenu();
    }
  });

  // Handle app close
  ipcMain.on('close-app', () => {
    void requestQuit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      mainWindow?.show();
      mainWindow?.focus();
    }
  });
}

// Ensure that only one app instance can run (when enabled)
if (ALLOW_ONLY_ONE_INSTANCE) {
  const gotTheLock = app.requestSingleInstanceLock();

  if (!gotTheLock) {
    // If another instance is already running, close this one
    app.quit();
  } else {
    // Handle an attempt to launch a second instance
    app.on('second-instance', () => {
      // If the user tries to launch a second instance, show the existing window
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    });

    app.whenReady().then(() => {
      initializeApp();
    });
  }
} else {
  // If multiple instances are allowed, launch without checking the lock
  app.whenReady().then(() => {
    initializeApp();
  });
}

app.on('window-all-closed', () => {
  // Keep the app running when all windows are closed
  // It will continue running in the tray
});

app.on('before-quit', (event) => {
  if (quitSavePending) return;
  event.preventDefault();
  quitSavePending = true;
  if (stopwatchState.isRunning) {
    stopwatchState.elapsedMilliseconds = Math.max(0, Date.now() - startTime);
    stopwatchState.elapsedSeconds = Math.floor(stopwatchState.elapsedMilliseconds / 1000);
  }
  void persistStopwatchState().finally(() => app.quit());
  app.isQuitting = true;
});

