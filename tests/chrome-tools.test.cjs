const {test}=require('node:test');
const assert=require('node:assert/strict');
const {resolve,join}=require('node:path');
const fs=require('node:fs');
const {harness}=require('../dist/main/harness');
const {chromeCall}=require('../dist/main/chrome-tools');
const root=resolve('../DeepseekHarness');
test('Chrome bloquea esquemas y argumentos ajenos',()=>{
  assert.throws(()=>chromeCall('chrome_navigate',{url:'javascript:alert(1)'}));
  assert.throws(()=>chromeCall('chrome_inspect',{script:'x'}));
  assert.throws(()=>chromeCall('shell',{}));
});
test('DSH real selecciona Chrome y recibe su resultado con proveedor simulado',{skip:!fs.existsSync(join(root,'node_modules/tsx'))},async t=>{
  const home=fs.mkdtempSync(join(require('node:os').tmpdir(),'dsh-browser-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const key=process.env.IAMIKO_API_KEY;
  process.env.IAMIKO_API_KEY='fake';
  t.after(()=>{if(key===undefined)delete process.env.IAMIKO_API_KEY;else process.env.IAMIKO_API_KEY=key});
  let seen=false,tools=[],runs=0;
  let planned=0,audited=0;
  t.mock.method(require('axios'),'post',async (_,body)=>{
    let message={content:'OK'};
    const system=body.messages[0].content;
    if(system.startsWith('Planifica')){planned++;message={content:'{"goals":[{"goal":"Resumir la pestaña","kind":"read"}]}'};}
    else if(system.startsWith('Audita')){audited++;message={content:'{"refs":[1]}'};}
    else if(body.tools){
      assert.match(system,/Objetivos del turno:\nPendiente: Resumir la pestaña/);
      tools=body.tools.map(x=>x.function.name);
      const result=body.messages.find(m=>m.role==='tool');
      if(result){seen=result.content.includes('LUNA732');if(!seen)console.log(result.content.slice(0,300))}
      else message={tool_calls:[{function:{name:'chrome_inspect',arguments:'{}'}}]};
    }
    return {data:{choices:[{message}]}};
  });
  const reply=await harness(root,home,'Resume mi pestaña de Chrome',undefined,AbortSignal.timeout(60000),undefined,{
    connected:true,run:async(name)=>{runs++;assert.equal(name,'chrome_inspect');return JSON.stringify({ok:true,text:'LUNA732'})}
  });
  assert.equal(tools.filter(n=>n.startsWith('chrome_')).length,7);
  assert.ok(tools.includes('read'));
  assert.ok(tools.includes('chrome_list_tabs') && tools.includes('chrome_select_tab'));
  assert.equal(runs,1);
  assert.ok(seen);
  assert.equal(reply.text,'OK');
  assert.equal(planned,1);
  assert.equal(audited,1);
});

test('La selección requiere un ID de pestaña válido',()=>{
  for (const tabId of ['-1','0','1.2','x','']) assert.throws(()=>chromeCall('chrome_select_tab',{tabId}));
  assert.equal(chromeCall('chrome_select_tab',{tabId:42}).args.tabId,'42');
  assert.throws(()=>chromeCall('chrome_list_tabs',{incognito:true}));
});

const {Readable}=require('node:stream');
const {chat}=require('../dist/main/completion');
const {compactInspections}=require('../dist/main/chrome-tools');
const {applyProof,observe}=require('../dist/main/goals');
const sse=(...frames)=>frames.map(f=>'data: '+(typeof f==='string'?f:JSON.stringify(f))+'\n\n').join('');
function withKey(t){const key=process.env.IAMIKO_API_KEY;process.env.IAMIKO_API_KEY='fake';t.after(()=>{if(key===undefined)delete process.env.IAMIKO_API_KEY;else process.env.IAMIKO_API_KEY=key});}

test('Streaming termina con finish_reason sin esperar el cierre y une tool_calls',async t=>{
  withKey(t);
  const stream=new Readable({read(){}});
  stream.push(':keepalive\n\n');
  stream.push(sse({choices:[{delta:{tool_calls:[{index:0,id:'c1',function:{name:'chrome_',arguments:'{"url"'}}]}}]},
    {choices:[{delta:{tool_calls:[{index:0,function:{name:'navigate',arguments:':"https://a.cl"}'}}]},finish_reason:'tool_calls'}]}));
  t.mock.method(require('axios'),'post',async()=>({data:stream}));
  const reply=await chat({},AbortSignal.timeout(5000));
  assert.equal(reply.tool_calls[0].function.name,'chrome_navigate');
  assert.equal(reply.tool_calls[0].function.arguments,'{"url":"https://a.cl"}');
});
test('Streaming corta tras inactividad y rechaza finish_reason incompleto',async t=>{
  withKey(t);
  const idle=new Readable({read(){}});
  idle.push(sse({choices:[{delta:{content:'a'}}]}));
  t.mock.method(require('axios'),'post',async()=>({data:idle}));
  await assert.rejects(chat({},AbortSignal.timeout(5000),undefined,100),/dejó de responder/);
  t.mock.restoreAll();
  t.mock.method(require('axios'),'post',async()=>({data:Readable.from([sse({choices:[{delta:{content:'a'},finish_reason:'length'}]})])}));
  await assert.rejects(chat({},AbortSignal.timeout(5000)),/interrumpió/);
});
test('Conserva solo las tres últimas inspecciones completas',()=>{
  const tool=n=>({role:'tool',content:JSON.stringify({ok:true,n,elements:[{id:'iamiko-1'}]})});
  const out=compactInspections([tool(1),tool(2),{role:'tool',content:'{"ok":true}'},tool(3),tool(4)]);
  assert.deepEqual(JSON.parse(out[0].content),{ok:true,previousInspection:true});
  for(const i of [1,3,4])assert.ok(JSON.parse(out[i].content).elements);
});
test('Un borrado exige evidencia posterior a la acción',()=>{
  const turn={request:'x',goals:[{goal:'Borrar',kind:'write',done:false}]};
  observe(turn,'inspect_page',{ok:true},{ok:true,url:'u',text:'Conversación movida a la papelera'});
  applyProof(turn,{checks:[{index:0,complete:true,id:1,quote:'movida a la papelera'}]});
  assert.equal(turn.goals[0].done,false);
  observe(turn,'click',{ok:true},null);
  observe(turn,'inspect_page',{ok:true},{ok:true,url:'u',text:'Conversación movida a la papelera.'});
  applyProof(turn,{checks:[{index:0,complete:true,id:2,quote:'movida a la papelera'}]});
  assert.equal(turn.goals[0].done,true);
});
test('Un segundo clic de borrado bloqueado termina el turno sin consultar al modelo',{skip:!fs.existsSync(join(root,'node_modules/tsx'))},async t=>{
  const home=fs.mkdtempSync(join(require('node:os').tmpdir(),'dsh-browser-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  withKey(t);
  let calls=0;
  t.mock.method(require('axios'),'post',async (_,body)=>{
    const system=body.messages[0].content;
    if(system.startsWith('Planifica'))return {data:{choices:[{message:{content:'{"goals":[{"goal":"Borrar","kind":"write"}]}'}}]}};
    if(!body.tools)return {data:{choices:[{message:{content:"Título"}}]}};
    calls++;
    return {data:{choices:[{message:{tool_calls:[{function:{name:'chrome_click',arguments:'{"elementId":"iamiko-3"}'}}]}}]}};
  });
  const reply=await harness(root,home,'Borra el correo',undefined,AbortSignal.timeout(60000),undefined,{
    connected:true,run:async()=>JSON.stringify({ok:false,repeatBlocked:true})
  });
  assert.equal(calls,1);
  assert.match(reply.text,/Detuve el segundo clic en Borrar/);
});

test('Las herramientas de archivo solo aceptan argumentos de lectura válidos',()=>{
  const {fileCall}=require('../dist/main/chrome-tools');
  assert.equal(fileCall('read',{file_path:'C:\\DEV\\x\\README.md',limit:5}).name,'read');
  assert.throws(()=>fileCall('read',{}));
  assert.throws(()=>fileCall('glob',{pattern:'*',recursive:true}));
  assert.throws(()=>fileCall('read',{file_path:'a',limit:-1}));
  assert.throws(()=>fileCall('write',{file_path:'a',content:'x'}));
});
test('Sin Chrome, Harness inspecciona una carpeta con read/glob de DSH',{skip:!fs.existsSync(join(root,'node_modules/tsx'))},async t=>{
  const home=fs.mkdtempSync(join(require('node:os').tmpdir(),'dsh-files-'));
  const repo=fs.mkdtempSync(join(require('node:os').tmpdir(),'repo-'));
  fs.writeFileSync(join(repo,'README.md'),'SOL481 proyecto de prueba');
  t.after(()=>{fs.rmSync(home,{recursive:true,force:true});fs.rmSync(repo,{recursive:true,force:true})});
  withKey(t);
  let offered=[];
  t.mock.method(require('axios'),'post',async (_,body)=>{
    if(!body.tools)return {data:{choices:[{message:{content:'Título'}}]}};
    offered=body.tools.map(x=>x.function.name);
    assert.match(body.messages[0].content,/inspecciónalo tú mismo/);
    const results=body.messages.filter(m=>m.role==='tool');
    if(!results.length)return {data:{choices:[{message:{tool_calls:[{id:'r1',function:{name:'read',arguments:JSON.stringify({file_path:join(repo,'README.md')})}}]}}]}};
    return {data:{choices:[{message:{content:results[0].content}}]}};
  });
  const reply=await harness(root,home,'revisa el repo '+repo,undefined,AbortSignal.timeout(60000));
  assert.deepEqual(offered.sort(),['glob','grep','read']);
  assert.match(reply.text,/SOL481/);
});
