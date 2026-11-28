const fs = require('node:fs');
const path = require('node:path');

const markerContents = [
  'Presence of this file in the packaged resources enables portable settings storage.',
  'Settings are stored beside this marker when that directory is writable.',
  '',
].join('\n');

for (const markerPath of [path.join(__dirname, '..', 'portable-mode'), path.join(__dirname, '..', 'dist', 'portable-mode')]) {
  fs.mkdirSync(path.dirname(markerPath), { recursive: true });
  fs.writeFileSync(markerPath, markerContents, 'utf8');
}
