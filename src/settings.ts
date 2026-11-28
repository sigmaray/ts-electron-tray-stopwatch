import * as fs from 'fs';
import * as path from 'path';

export interface StopwatchSettings {
  elapsedMilliseconds: number;
}

export interface SettingsPaths {
  appPath: string;
  resourcesPath: string;
  userDataPath: string;
  overridePath?: string;
}

export function parseSettings(raw: unknown): StopwatchSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { elapsedMilliseconds: 0 };
  const value = (raw as Record<string, unknown>).elapsedMilliseconds;
  return {
    elapsedMilliseconds: typeof value === 'number' && Number.isFinite(value) && value >= 0
      ? Math.min(Math.trunc(value), Number.MAX_SAFE_INTEGER)
      : 0,
  };
}

/** Store settings beside the portable marker when possible, with migration and userData fallback. */
export function createSettingsStore(paths: SettingsPaths) {
  let fallbackPath: string | null = null;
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
          const defaults = { elapsedMilliseconds: 0 };
          this.save(defaults);
          return defaults;
        }
        return parseSettings(JSON.parse(fs.readFileSync(target, 'utf8')));
      } catch (error) {
        console.error(`[settings] Could not load ${target}`, error);
        return { elapsedMilliseconds: 0 };
      }
    },
    save(settings: StopwatchSettings): void {
      let target = getPath();
      migrateLegacy(target);
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, JSON.stringify(parseSettings(settings), null, 2), 'utf8');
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
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, JSON.stringify(parseSettings(settings), null, 2), 'utf8');
        } catch (fallbackError) {
          console.error(`[settings] Could not save ${target}`, fallbackError);
        }
      }
    },
  };
}
