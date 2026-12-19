const { spawn } = require('node:child_process');
delete process.env.ELECTRON_RUN_AS_NODE;
process.env.IAMIKO_NODE = process.execPath;
const child = spawn(require('electron'), ['.'], { stdio: 'inherit' });
child.on('exit', (code) => (process.exitCode = code ?? 1));
