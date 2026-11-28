// Set development flags and launch the local Electron app without shell-specific syntax.
const { spawn } = require('node:child_process');
const electronPath = require('electron');

process.env.ELECTRON_DISABLE_SANDBOX = '1';
if (process.argv.includes('--multiple')) process.env.ALLOW_ONLY_ONE_INSTANCE = 'false';

const child = spawn(electronPath, ['--no-sandbox', '.'], { stdio: 'inherit', env: process.env });
child.on('error', error => {
  console.error('Could not launch Electron:', error);
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  if (signal) console.error(`Electron exited after receiving ${signal}.`);
  process.exitCode = code ?? 1;
});
