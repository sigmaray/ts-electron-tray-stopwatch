// Validate, load, migrate, and save the stopwatch preferences and elapsed time.
import * as fs from 'fs';
import * as fsp from 'fs/promises';
import * as path from 'path';

export interface StopwatchSettings {
  elapsedMilliseconds: number;
  confirmQuit: boolean;
  windowBackgroundColor: string;
  panelBackgroundColor: string;
  contentTextColor: string;
  controlBackgroundColor: string;
  controlTextColor: string;
  trayIconBackgroundColor: string;
}

export type StopwatchColors = Omit<StopwatchSettings, 'elapsedMilliseconds' | 'confirmQuit'>;

export const DEFAULT_COLORS: StopwatchColors = {
  windowBackgroundColor: '#10b981',
  panelBackgroundColor: '#ffffff',
  contentTextColor: '#ffffff',
  controlBackgroundColor: '#ffffff',
  controlTextColor: '#059669',
  trayIconBackgroundColor: '#10b981',
};

export function normalizeHexColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : null;
}

export interface SettingsPaths {
  appPath: string;
  resourcesPath: string;
  userDataPath: string;
  overridePath?: string;
}

export function parseSettings(raw: unknown): StopwatchSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { elapsedMilliseconds: 0, confirmQuit: true, ...DEFAULT_COLORS };
  }
  const settings = raw as Record<string, unknown>;
  const value = settings.elapsedMilliseconds;
  return {
    elapsedMilliseconds: typeof value === 'number' && Number.isFinite(value) && value >= 0
      ? Math.min(Math.trunc(value), Number.MAX_SAFE_INTEGER)
      : 0,
    confirmQuit: typeof settings.confirmQuit === 'boolean' ? settings.confirmQuit : true,
    windowBackgroundColor: normalizeHexColor(settings.windowBackgroundColor) ?? DEFAULT_COLORS.windowBackgroundColor,
    panelBackgroundColor: normalizeHexColor(settings.panelBackgroundColor) ?? DEFAULT_COLORS.panelBackgroundColor,
    contentTextColor: normalizeHexColor(settings.contentTextColor) ?? DEFAULT_COLORS.contentTextColor,
    controlBackgroundColor: normalizeHexColor(settings.controlBackgroundColor) ?? DEFAULT_COLORS.controlBackgroundColor,
    controlTextColor: normalizeHexColor(settings.controlTextColor) ?? DEFAULT_COLORS.controlTextColor,
    trayIconBackgroundColor: normalizeHexColor(settings.trayIconBackgroundColor) ?? DEFAULT_COLORS.trayIconBackgroundColor,
  };
}

/** Store settings beside the portable marker when possible, with migration and userData fallback. */
export function createSettingsStore(paths: SettingsPaths) {
  let fallbackPath: string | null = null;
  let saveQueue: Promise<void> = Promise.resolve();
  const userDataFile = path.join(paths.userDataPath, 'settings.json');

  const getPath = (): string => {
    if (paths.overridePath) return paths.overridePath;
    if (fallbackPath) return fallbackPath;
    const marker = [path.join(paths.resourcesPath, 'portable-mode'), path.join(paths.appPath, 'portable-mode')]
      .find(candidate => fs.existsSync(candidate));
    if (marker) {
      const directory = path.dirname(marker);
      try {
        fs.accessSync(directory, fs.constants.W_OK);
        const portableFile = path.join(directory, 'settings.json');
        if (!fs.existsSync(portableFile) && fs.existsSync(userDataFile)) {
          fs.mkdirSync(directory, { recursive: true });
          fs.copyFileSync(userDataFile, portableFile);
        }
        return portableFile;
      } catch {
        return userDataFile;
      }
    }
    return userDataFile;
  };

  const migrateLegacy = (destination: string): void => {
    if (paths.overridePath || fs.existsSync(destination)) return;
    const legacyFiles = [path.join(paths.appPath, 'settings.json'), path.join(paths.appPath, 'dist', 'settings.json')];
    for (const legacyFile of legacyFiles) {
      if (legacyFile === destination || !fs.existsSync(legacyFile)) continue;
      try {
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(legacyFile, destination);
        return;
      } catch (error) {
        console.warn(`[settings] Could not migrate settings from ${legacyFile}`, error);
      }
    }
  };

  return {
    getPath,
    load(): StopwatchSettings {
      const target = getPath();
      migrateLegacy(target);
      try {
        if (!fs.existsSync(target)) {
          const defaults = { elapsedMilliseconds: 0, confirmQuit: true, ...DEFAULT_COLORS };
          this.save(defaults);
          return defaults;
        }
        return parseSettings(JSON.parse(fs.readFileSync(target, 'utf8')));
      } catch (error) {
        console.error(`[settings] Could not load ${target}`, error);
        return { elapsedMilliseconds: 0, confirmQuit: true, ...DEFAULT_COLORS };
      }
    },
    save(settings: StopwatchSettings): Promise<void> {
      const snapshot = parseSettings(settings);
      const write = async (target: string): Promise<void> => {
        await fsp.mkdir(path.dirname(target), { recursive: true });
        const temporaryPath = `${target}.${process.pid}.${Date.now()}.tmp`;
        try {
          await fsp.writeFile(temporaryPath, JSON.stringify(snapshot, null, 2), 'utf8');
          await fsp.rename(temporaryPath, target);
        } catch (error) {
          await fsp.rm(temporaryPath, { force: true }).catch(() => undefined);
          throw error;
        }
      };

      const operation = saveQueue.then(async () => {
        let target = getPath();
        migrateLegacy(target);
        try {
          await write(target);
        } catch (error) {
          const hasPortableMarker = !paths.overridePath && target !== userDataFile
            && [path.join(paths.resourcesPath, 'portable-mode'), path.join(paths.appPath, 'portable-mode')]
              .some(marker => fs.existsSync(marker));
          if (!hasPortableMarker) {
            console.error(`[settings] Could not save ${target}`, error);
            return;
          }
          console.warn(`[settings] Could not save portable settings at ${target}; using ${userDataFile}`, error);
          fallbackPath = userDataFile;
          target = userDataFile;
          try {
            await write(target);
          } catch (fallbackError) {
            console.error(`[settings] Could not save ${target}`, fallbackError);
          }
        }
      });
      saveQueue = operation.catch(error => {
        console.error('[settings] Unexpected error while saving settings', error);
      });
      return saveQueue;
    },
  };
}
