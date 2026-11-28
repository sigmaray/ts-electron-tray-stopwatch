// Copy the HTML pages into the compiled app directory using Node APIs on every OS.
const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.join(__dirname, '..');
const outputDirectory = path.join(projectRoot, 'dist');

for (const fileName of ['index.html', 'settings.html']) {
  fs.copyFileSync(path.join(projectRoot, 'src', fileName), path.join(outputDirectory, fileName));
}
