from playwright.sync_api import sync_playwright
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess, shutil, os
root=str(Path('out/chrome-agent').resolve())
home=TemporaryDirectory(ignore_cleanup_errors=True)
copy=Path(home.name)/'extension'
shutil.copytree(root,copy)
root=str(copy)
runner=subprocess.Popen(['node','-e',"""const b=new(require('./dist/main/browser').BrowserBridge)(0); (async()=>{console.log(await b.pair());console.log(b.address.port);while(!b.connected)await new Promise(r=>setTimeout(r,100));if(process.env.IAMIKO_LIVE!=='1'){process.env.IAMIKO_API_KEY='fake';
require('axios').post=async(_,body)=>{
const system=body.messages[0].content;
if(system.startsWith('Planifica'))return {data:{choices:[{message:{content:'{"goals":[{"goal":"Pulsar el botón de prueba de Fixture A","kind":"write"}]}'}}]}};
if(system.startsWith('Audita')){const ev=JSON.parse(body.messages[1].content).evidence.filter(e=>e.action==='inspect_page').at(-1);
const line=ev?.lines.find(l=>l[1].includes('PRUEBA782'));return {data:{choices:[{message:{content:JSON.stringify({refs:[line?line[0]:0]})}}]}};}
const results=body.messages.filter(m=>m.role==='tool');

const actions=['chrome_list_tabs','chrome_select_tab','chrome_inspect','chrome_click','chrome_inspect'];
let args={};
if(results.length===1){
 const rows=JSON.parse(results[0].content);
 if(rows.tabs.length!==2 || JSON.stringify(rows).includes('secret-test'))throw Error('Invalid tab inventory');
 args.tabId=rows.tabs.find(t=>t.title==='Fixture A').tabId;
}
if(results.length===3)args.elementId='iamiko-1';
const fn={name:actions[results.length],arguments:JSON.stringify(args)};
const message=body.tools && fn.name ? {tool_calls:[{function:fn}]} : {content:results.map(r=>r.content).join(' ')||'ok'};
return {data:{choices:[{message}]}};
};
}
const run=b.run.bind(b);
b.run=async(...args)=>{console.error('tool',args[0]);return run(...args)};
const reply=await require('./dist/main/harness').harness(require('path').resolve('../DeepseekHarness'),process.argv[1],process.env.IAMIKO_LIVE!=='1'?'Inspecciona la otra pestaña y pulsa el botón de prueba.':'Lista las pestañas abiertas y lee el texto del botón de Fixture A, sin cambiar de pestaña.',undefined,AbortSignal.timeout(90000),undefined,b);
console.log(reply.text);
b.close()})()""",home.name],stdout=subprocess.PIPE,text=True)
try:
 key=runner.stdout.readline().strip()
 port=runner.stdout.readline().strip()
 bridge=copy/'sidepanel/desktop-bridge.js'
 bridge.write_text(bridge.read_text(encoding='utf8').replace(':18791/',':'+port+'/'),encoding='utf8')
 with sync_playwright() as p, TemporaryDirectory(ignore_cleanup_errors=True) as profile:
  ctx=p.chromium.launch_persistent_context(profile,channel='chromium',headless=True,args=['--disable-extensions-except='+root,'--load-extension='+root])
  w=(ctx.service_workers or [ctx.wait_for_event('serviceworker')])[0]
  page=ctx.pages[0]
  page.set_default_timeout(15000)
  cdp=ctx.new_cdp_session(page);cdp.on('Runtime.exceptionThrown',lambda e: print(str(e)[:500]));cdp.send('Runtime.enable')
  page.goto(w.url.split('/background')[0]+'/sidepanel/sidepanel.html')
  page.click('#openSettings')
  page.get_by_text('Desktop',exact=True).click()
  page.locator('#settingsForm details input[type=password]').fill(key)
  tab=ctx.new_page()
  tab.route('https://example.test/**',lambda r:r.fulfill(content_type='text/html',body='<title>Fixture A</title><button>PRUEBA782</button>'))
  tab.goto('https://example.test/?q=secret-test')
  other=ctx.new_page()
  other.route('https://second.test/**',lambda r:r.fulfill(content_type='text/html',body='<title>Fixture B</title>'))
  other.goto('https://second.test/')
  page.get_by_text('Conectar Desktop',exact=True).evaluate('(b)=>b.click()')
  other.bring_to_front()
  tab.evaluate("()=>{document.querySelector('button').onclick=()=>document.title='clicked'}")
  assert tab.title()=='Fixture A'
  if os.getenv('IAMIKO_LIVE')!='1':
   page.get_by_text('Aprobar una vez',exact=True).wait_for(timeout=90000)
   page.get_by_text('Aprobar una vez',exact=True).evaluate('(b)=>b.click()')
  result=runner.communicate(timeout=100)[0]
  if os.getenv('IAMIKO_LIVE')!='1':assert tab.title()=='clicked'
  assert other.evaluate('document.visibilityState')=='visible'
  print(result[:300])
  assert 'PRUEBA782' in result
  ctx.close()
finally:
 if runner.poll() is None:runner.kill()
