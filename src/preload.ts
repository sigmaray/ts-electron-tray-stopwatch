import { contextBridge, ipcRenderer } from 'electron';

export interface StopwatchPreferences {
  confirmQuit: boolean;
  windowBackgroundColor: string;
  panelBackgroundColor: string;
  contentTextColor: string;
  controlBackgroundColor: string;
  controlTextColor: string;
  trayIconBackgroundColor: string;
}

export type StopwatchColors = Omit<StopwatchPreferences, 'confirmQuit'>;

// Expose a secure API to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  minimizeWindow: () => {
    ipcRenderer.send('minimize-window');
  },
  closeApp: () => {
    ipcRenderer.send('close-app');
  },
  openSettingsWindow: () => ipcRenderer.send('settings-window-open'),
  getAppPreferences: () => ipcRenderer.invoke('get-app-preferences') as Promise<StopwatchPreferences>,
  saveAppPreferences: (preferences: StopwatchPreferences) => ipcRenderer.invoke('save-app-preferences', preferences) as Promise<{ ok: boolean; error?: string }>,
  onAppColorsUpdated: (callback: (colors: StopwatchColors) => void) => {
    ipcRenderer.on('app-colors-updated', (_event, colors) => callback(colors));
  },
  // Stopwatch commands
  startStopwatch: () => {
    ipcRenderer.send('stopwatch-start');
  },
  stopStopwatch: () => {
    ipcRenderer.send('stopwatch-stop');
  },
  pauseStopwatch: () => {
    ipcRenderer.send('stopwatch-pause');
  },
  // Event listeners from the main process
  onStopwatchUpdate: (callback: (state: { elapsedSeconds: number; elapsedMilliseconds: number; isRunning: boolean; isPaused: boolean }) => void) => {
    ipcRenderer.on('stopwatch-update', (_event, state) => callback(state));
  },
  // Remove listeners
  removeStopwatchUpdateListener: () => {
    ipcRenderer.removeAllListeners('stopwatch-update');
  }
});

