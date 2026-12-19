const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const cache = 'dist/.desktop-build';
function digest() {
  const hash = createHash('sha256');
  for (const file of [
    'package.json',
    'package-lock.json',
    'vite.config.ts',
    'tsconfig.json',
    ...fs
      .readdirSync('src', { recursive: true })
      .sort()
      .map((f) => path.join('src', f)),
  ]) {
    if (fs.statSync(file).isFile())
      hash.update(file).update(fs.readFileSync(file));
  }
  return hash.digest('hex');
}
function run(command) {
  const result = spawnSync(command, { stdio: 'inherit', shell: true });
  if (result.status !== 0) process.exit(result.status || 1);
}
if (
  ![
    'electron',
    'lucide',
    'markdown-it',
    'eventsource-parser',
    '@types/markdown-it',
  ].every((name) => fs.existsSync('node_modules/' + name + '/package.json')) ||
  !fs.existsSync('node_modules/electron/dist/electron.exe')
)
  run('npm ci');
const fingerprint = digest();
if (
  !fs.existsSync(cache) ||
  fs.readFileSync(cache, 'utf8') !== fingerprint ||
  ![
    'main/main.js',
    'preload/preload.js',
    'renderer/index.html',
    'renderer/assets',
  ].every((file) => fs.existsSync('dist/' + file))
) {
  run('npm run build');
  fs.writeFileSync(cache, fingerprint);
}
if (!process.argv.includes('--build-only')) require('./start.cjs');
