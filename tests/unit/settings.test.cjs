const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSettingsStore, DEFAULT_COLORS, parseSettings } = require('../../dist/settings.js');
const defaultSettings = { elapsedMilliseconds: 0, ...DEFAULT_COLORS };

function makePaths(t, markerLocation = 'resources') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'stopwatch-settings-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appPath = path.join(root, 'app');
  const resourcesPath = path.join(root, 'resources');
  const userDataPath = path.join(root, 'user-data');
  fs.mkdirSync(appPath, { recursive: true });
  fs.mkdirSync(resourcesPath, { recursive: true });
  fs.mkdirSync(userDataPath, { recursive: true });
  if (markerLocation) {
    fs.writeFileSync(path.join(markerLocation === 'app' ? appPath : resourcesPath, 'portable-mode'), '');
  }
  return { root, appPath, resourcesPath, userDataPath };
}

test('parseSettings accepts only a finite non-negative elapsed time', () => {
  assert.deepEqual(parseSettings(null), defaultSettings);
  assert.deepEqual(parseSettings({ elapsedMilliseconds: 1234.9 }), { ...defaultSettings, elapsedMilliseconds: 1234 });
  assert.deepEqual(parseSettings({ elapsedMilliseconds: -1 }), defaultSettings);
  assert.deepEqual(parseSettings({ elapsedMilliseconds: '1234' }), defaultSettings);
});

test('portable mode stores stopwatch settings beside the marker', (t) => {
  const paths = makePaths(t);
  const store = createSettingsStore(paths);
  const portableFile = path.join(paths.resourcesPath, 'settings.json');
  assert.equal(store.getPath(), portableFile);
  assert.deepEqual(store.load(), defaultSettings);
  store.save({ elapsedMilliseconds: 3210 });
  assert.deepEqual(JSON.parse(fs.readFileSync(portableFile, 'utf8')), { ...defaultSettings, elapsedMilliseconds: 3210 });
  assert.equal(fs.existsSync(path.join(paths.userDataPath, 'settings.json')), false);
});

test('portable mode recognizes a marker in the app directory', (t) => {
  const paths = makePaths(t, 'app');
  const store = createSettingsStore(paths);
  assert.equal(store.getPath(), path.join(paths.appPath, 'settings.json'));
});

test('portable mode migrates existing userData settings beside its marker', (t) => {
  const paths = makePaths(t);
  const previousFile = path.join(paths.userDataPath, 'settings.json');
  fs.writeFileSync(previousFile, JSON.stringify({ elapsedMilliseconds: 7654 }));
  const store = createSettingsStore(paths);
  assert.deepEqual(store.load(), { ...defaultSettings, elapsedMilliseconds: 7654 });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(paths.resourcesPath, 'settings.json'), 'utf8')),
    { ...defaultSettings, elapsedMilliseconds: 7654 });
});

test('legacy app-directory settings migrate to userData when portable mode is disabled', (t) => {
  const paths = makePaths(t, null);
  fs.writeFileSync(path.join(paths.appPath, 'settings.json'), JSON.stringify({ elapsedMilliseconds: 9876 }));
  const store = createSettingsStore(paths);
  assert.deepEqual(store.load(), { ...defaultSettings, elapsedMilliseconds: 9876 });
  assert.equal(fs.existsSync(path.join(paths.userDataPath, 'settings.json')), true);
});

test('an explicit settings path takes precedence over portable storage', (t) => {
  const paths = makePaths(t);
  const overridePath = path.join(paths.root, 'isolated', 'settings.json');
  const store = createSettingsStore({ ...paths, overridePath });
  store.save({ elapsedMilliseconds: 2222 });
  assert.equal(store.getPath(), overridePath);
  assert.equal(fs.existsSync(path.join(paths.resourcesPath, 'settings.json')), false);
});

test('portable writes fall back to userData when the portable target cannot be written', (t) => {
  const paths = makePaths(t);
  fs.mkdirSync(path.join(paths.resourcesPath, 'settings.json'));
  const store = createSettingsStore(paths);
  store.save({ elapsedMilliseconds: 4321 });
  assert.equal(store.getPath(), path.join(paths.userDataPath, 'settings.json'));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(paths.userDataPath, 'settings.json'), 'utf8')),
    { ...defaultSettings, elapsedMilliseconds: 4321 });
});
