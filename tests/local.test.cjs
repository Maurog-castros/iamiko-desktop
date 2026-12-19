const {test} = require('node:test');
const assert = require('node:assert/strict');
const {mkdtempSync, writeFileSync, unlinkSync, rmdirSync} = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {listing, runLocal, validateCommand} = require('../dist/main/local');

test('La confirmación requiere una línea visible y acotada', () => {
  for (const value of ['', 'Get-Date\nGet-Location', 'x'.repeat(501), 'abc\u202efoo'])
    assert.throws(()=>validateCommand(value));
});
test('PowerShell usa la carpeta elegida y omite la clave del entorno', {skip:process.platform!=='win32'},async t=>{
  const cwd=mkdtempSync(join(tmpdir(),'iamiko local '));
  const file=join(cwd,'prueba á.txt');
  writeFileSync(file,'hola');
  t.after(()=>{unlinkSync(file);rmdirSync(cwd)});
  const signal=new AbortController().signal;
  assert.match(await runLocal(cwd,listing,signal),/prueba á.txt/);
  assert.match(await runLocal(cwd,"Get-Content -LiteralPath './prueba á.txt'; Test-Path Env:IAMIKO_API_KEY",signal),/hola\s+False/);
  assert.match(await runLocal(cwd,'exit 7',signal),/salida: 7/);
});
test('Se puede detener un comando largo', {skip:process.platform!=='win32'},async ()=>{
  const output=await runLocal(tmpdir(),'Start-Sleep -Seconds 60',AbortSignal.timeout(900));
  assert.match(output,/Cancelado/);
});
