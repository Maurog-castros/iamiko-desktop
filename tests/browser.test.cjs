const {test} = require('node:test');
const assert = require('node:assert/strict');
const {BrowserBridge} = require('../dist/main/browser');

async function setup(t) {
  const bridge = new BrowserBridge(0);
  t.after(()=>bridge.close());
  const secret = await bridge.pair();
  const url = 'http://127.0.0.1:' + bridge.address.port + '/v1/browser';
  const call = async (route, body, key=secret, headers={}) => {
    const response = await fetch(url+route,{method:'POST',headers:{
      Authorization:'Bearer '+key,'Content-Type':'application/json',...headers
    },body:JSON.stringify(body)});
    return {status:response.status,body:await response.json()};
  };
  return {bridge,secret,call};
}

test('El puente requiere código y rechaza orígenes web',async t=>{
  const {bridge,call} = await setup(t);
  assert.equal(bridge.address.address,'127.0.0.1');
  assert.equal((await call('/poll',{busy:false},'wrong')).status,403);
  assert.equal((await call('/poll',{busy:false},undefined,{Origin:'https://example.com'})).status,403);
  assert.equal(bridge.connected,false);
  assert.equal((await call('/poll',{busy:true})).status,200);
  assert.equal(bridge.connected,true);
});

test('Delegación de una tarea, no duplicación y respuesta correlacionada',async t=>{
  const {bridge,call} = await setup(t);
  await call('/poll',{busy:false});
  const pending=bridge.run('Resume la página',new AbortController().signal);
  assert.equal((await call('/poll',{busy:true})).body.waiting,true);
  const {job}= (await call('/poll',{busy:false})).body;
  assert.equal(job.prompt,'Resume la página');
  assert.equal((await call('/poll',{busy:false})).body.waiting,true);
  assert.equal((await call('/result',{jobId:'other',ok:true,text:'fake'})).status,409);
  assert.equal((await call('/result',{jobId:job.id,ok:true,text:'Resultado real'})).status,200);
  assert.equal(await pending,'Resultado real');
  assert.equal((await call('/result',{jobId:job.id,ok:true,text:'repetido'})).status,409);
});

test('Cancelación y rotación del código invalidan resultados anteriores',async t=>{
  const {bridge,call,secret}=await setup(t);
  await call('/poll',{busy:false});
  const controller=new AbortController();
  const pending=bridge.run('Navegar',controller.signal);
  const rejection=assert.rejects(pending,/cancelada/);
  const {job}=(await call('/poll',{busy:false})).body;
  controller.abort();
  await rejection;
  assert.equal((await call('/poll',{busy:true,jobId:job.id})).body.cancelled,true);
  assert.equal((await call('/result',{jobId:job.id,ok:true,text:'late'})).status,409);
  const fresh=await bridge.pair();
  assert.notEqual(fresh,secret);
  assert.equal((await call('/poll',{busy:false},secret)).status,403);
  assert.equal((await call('/poll',{busy:false},fresh)).status,200);
});

test('Sin conexión no se acepta una tarea; error de Chrome llega al solicitante',async t=>{
  const {bridge,call}=await setup(t);
  assert.throws(()=>bridge.run('test',new AbortController().signal),/Conecta/);
  await call('/poll',{busy:false});
  const pending=bridge.run('test',new AbortController().signal);
  const rejection=assert.rejects(pending,/Chrome: permiso rechazado/);
  const {job}=(await call('/poll',{busy:false})).body;
  assert.equal((await call('/result',{jobId:job.id,ok:false,text:'permiso rechazado'})).status,200);
  await rejection;
});
