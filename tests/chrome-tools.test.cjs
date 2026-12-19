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
  t.mock.method(require('axios'),'post',async (_,body)=>{
    let message={content:'OK'};
    if(body.tools){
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
  assert.equal(tools.length,5);
  assert.equal(runs,1);
  assert.ok(seen);
  assert.equal(reply.text,'OK');
});
