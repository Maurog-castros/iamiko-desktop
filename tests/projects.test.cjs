const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { execFileSync } = require('node:child_process');
const { inventory, withInventory } = require('../dist/main/projects');
function folder(t) {
  const path = mkdtempSync(join(tmpdir(), 'iamiko-inventory-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}
test('Distingue carpeta vacía, inexistente y error de lectura', async (t) => {
  const root = folder(t),
    signal = new AbortController().signal;
  assert.equal((await inventory(root, signal)).folders, 0);
  await assert.rejects(inventory(join(root, 'ausente'), signal), /No existe/);
  writeFileSync(join(root, 'archivo'), '');
  await assert.rejects(
    inventory(join(root, 'archivo'), signal),
    /No se pudo leer/
  );
});
test('Actualiza Git sin enviar archivos, mensajes de commit ni datos de repositorios dañados', async (t) => {
  const root = folder(t),
    signal = new AbortController().signal;
  const cwd = join(root, 'proyecto');
  mkdirSync(cwd);
  const git = (...args) =>
    execFileSync('git', args, { cwd, windowsHide: true });
  git('init', '-q', '-b', 'main');
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.com',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'privado',
    '--allow-empty'
  );
  mkdirSync(join(root, 'sin git'));
  mkdirSync(join(root, 'roto', '.git'), { recursive: true });
  const first = await inventory(root, signal);
  assert.equal(first.folders, 3);
  assert.equal(first.git, 1);
  assert.equal(first.dirty, 0);
  assert.equal(first.rows[0].branch, 'main');
  assert.ok(first.rows[0].last);
  assert.match(first.rows.find((r) => r.name === 'roto').state, /Error/);
  writeFileSync(join(cwd, 'confidencial.txt'), 'secreto');
  const second = await inventory(root, signal);
  assert.equal(second.dirty, 1);
  assert.doesNotMatch(
    withInventory('Resumen', second),
    /secreto|privado|confidencial/
  );
});
test('La cancelación interrumpe la consulta antes de enumerar carpetas', async (t) => {
  await assert.rejects(inventory(folder(t), AbortSignal.abort()), {
    name: 'AbortError',
  });
});
