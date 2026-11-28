let elapsedSeconds: number = 0;
let elapsedMilliseconds: number = 0;
let isRunning: boolean = false;
let isPaused: boolean = false;

// Types for electronAPI
interface StopwatchColors {
  windowBackgroundColor: string;
  panelBackgroundColor: string;
  contentTextColor: string;
  controlBackgroundColor: string;
  controlTextColor: string;
  trayIconBackgroundColor: string;
}

interface ElectronAPI {
  minimizeWindow: () => void;
  closeApp: () => void;
  openSettingsWindow: () => void;
  startStopwatch: () => void;
  stopStopwatch: () => void;
  pauseStopwatch: () => void;
  onStopwatchUpdate: (callback: (state: { elapsedSeconds: number; elapsedMilliseconds: number; isRunning: boolean; isPaused: boolean }) => void) => void;
  removeStopwatchUpdateListener: () => void;
  getAppColors: () => Promise<StopwatchColors>;
  onAppColorsUpdated: (callback: (colors: StopwatchColors) => void) => void;
}

function applyAppColors(colors: StopwatchColors): void {
  const root = document.documentElement;
  root.style.setProperty('--window-background-color', colors.windowBackgroundColor);
  root.style.setProperty('--panel-background-color', colors.panelBackgroundColor);
  root.style.setProperty('--content-text-color', colors.contentTextColor);
  root.style.setProperty('--control-background-color', colors.controlBackgroundColor);
  root.style.setProperty('--control-text-color', colors.controlTextColor);
}

function formatTime(milliseconds: number): string {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const ms = Math.floor((milliseconds % 1000) / 10); // Display hundredths of a second (00-99)
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

function updateDisplay(): void {
  const display = document.getElementById('stopwatchDisplay');
  if (display) {
    display.textContent = formatTime(elapsedMilliseconds);
  }
}

function updateButtons(): void {
  const startBtn = document.getElementById('startBtn') as HTMLButtonElement;
  const pauseBtn = document.getElementById('pauseBtn') as HTMLButtonElement;
  const stopBtn = document.getElementById('stopBtn') as HTMLButtonElement;
  const status = document.getElementById('status');
  
  if (startBtn) {
    // The "Start" button is enabled when stopped or paused
    startBtn.disabled = isRunning && !isPaused;
    startBtn.textContent = isPaused ? 'Resume' : 'Start';
  }
  
  if (pauseBtn) {
    // The "Pause" button is enabled only while running
    pauseBtn.disabled = !isRunning || isPaused;
    pauseBtn.textContent = 'Pause';
  }
  
  if (stopBtn) {
    // The "Stop" button is enabled while running or paused
    stopBtn.disabled = !isRunning && !isPaused;
  }
  
  if (status) {
    if (isPaused) {
      status.textContent = 'Stopwatch paused';
    } else if (isRunning) {
      status.textContent = 'Stopwatch running...';
    } else {
      status.textContent = 'Stopwatch stopped';
    }
  }
}

function startStopwatch(): void {
  const electronAPI = (window as any).electronAPI as ElectronAPI | undefined;
  if (electronAPI) {
    electronAPI.startStopwatch();
  }
}

function pauseStopwatch(): void {
  const electronAPI = (window as any).electronAPI as ElectronAPI | undefined;
  if (electronAPI) {
    electronAPI.pauseStopwatch();
  }
}

function stopStopwatch(): void {
  const electronAPI = (window as any).electronAPI as ElectronAPI | undefined;
  if (electronAPI) {
    electronAPI.stopStopwatch();
  }
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
  // Subscribe to updates from the main process
  const electronAPI = (window as any).electronAPI as ElectronAPI | undefined;
  if (electronAPI) {
    // Listen for stopwatch updates
    electronAPI.onStopwatchUpdate((state) => {
      elapsedSeconds = state.elapsedSeconds;
      elapsedMilliseconds = state.elapsedMilliseconds;
      isRunning = state.isRunning;
      isPaused = state.isPaused;
      
      updateDisplay();
      updateButtons();
    });
  }

  // Attach button handlers
  const startBtn = document.getElementById('startBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const stopBtn = document.getElementById('stopBtn');
  const minimizeBtn = document.getElementById('minimizeBtn');
  const closeBtn = document.getElementById('closeBtn');
  const settingsBtn = document.getElementById('settingsBtn');

  if (startBtn) {
    startBtn.addEventListener('click', startStopwatch);
  }

  if (pauseBtn) {
    pauseBtn.addEventListener('click', pauseStopwatch);
  }

  if (stopBtn) {
    stopBtn.addEventListener('click', stopStopwatch);
  }

  if (minimizeBtn) {
    minimizeBtn.addEventListener('click', () => {
      const electronAPI = (window as any).electronAPI as ElectronAPI | undefined;
      if (electronAPI) {
        electronAPI.minimizeWindow();
      }
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      const confirmed = confirm('Are you sure you want to close the app?');
      if (confirmed) {
        const electronAPI = (window as any).electronAPI as ElectronAPI | undefined;
        if (electronAPI) {
          electronAPI.closeApp();
        }
      }
    });
  }

  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => electronAPI?.openSettingsWindow());
  }

  if (electronAPI) {
    electronAPI.onAppColorsUpdated(applyAppColors);
    void electronAPI.getAppColors().then(applyAppColors);
  }
  
  // Initialize state
  updateDisplay();
  updateButtons();
});

