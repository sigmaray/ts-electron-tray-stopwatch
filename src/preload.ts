import { contextBridge, ipcRenderer } from 'electron';

// Expose a secure API to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  minimizeWindow: () => {
    ipcRenderer.send('minimize-window');
  },
  closeApp: () => {
    ipcRenderer.send('close-app');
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

