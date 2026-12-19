const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readSnapshot} = require('../dist/main/mcp');
test('Distingue gestor ausente, lista vacía y consulta incompleta',()=>{
  assert.equal(readSnapshot('IAMIKO_MCP=null'),null);
  assert.deepEqual(readSnapshot('IAMIKO_MCP=[]'),[]);
  assert.throws(()=>readSnapshot(''));
  assert.throws(()=>readSnapshot('IAMIKO_MCP=[{}]'));
});
test('Solo expone nombre, estado y cantidad de herramientas',()=>{
  const row={name:'local',state:'connected',tools:2,authorization:'privado',lastError:'privado'};
  assert.deepEqual(readSnapshot('inicio\nIAMIKO_MCP='+JSON.stringify([row])+'\r\n'),[
    {name:'local',state:'connected',tools:2}
  ]);
});
