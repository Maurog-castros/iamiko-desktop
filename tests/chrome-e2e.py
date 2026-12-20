from playwright.sync_api import sync_playwright
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
root=str(Path('out/chrome-agent').resolve())
home=TemporaryDirectory(ignore_cleanup_errors=True)
runner=subprocess.Popen(['node','-e',"""const b=new(require('./dist/main/browser').BrowserBridge)(); (async()=>{console.log(await b.pair());while(!b.connected)await new Promise(r=>setTimeout(r,100));process.env.IAMIKO_API_KEY='fake';
require('axios').post=async(_,body)=>{
const system=body.messages[0].content;
if(system.startsWith('Planifica'))return {data:{choices:[{message:{content:'{"goals":[{"goal":"Pulsar el botón de prueba","kind":"write"}]}'}}]}};
if(system.startsWith('Audita')){const ev=JSON.parse(body.messages[1].content).evidence.filter(e=>e.action==='inspect_page').at(-1);
const line=ev?.lines.find(l=>l[1].includes('PRUEBA782'));return {data:{choices:[{message:{content:JSON.stringify({refs:[line?line[0]:0]})}}]}};}
const results=body.messages.filter(m=>m.role==='tool');
const fn=results.length===1?{name:'chrome_click',arguments:JSON.stringify({elementId:'iamiko-1'})}:{name:'chrome_inspect',arguments:'{}'};
const message=body.tools && results.length<3 ? {tool_calls:[{function:fn}]} : {content:results.map(r=>r.content).join(' ')||'ok'};
return {data:{choices:[{message}]}};
};
const reply=await require('./dist/main/harness').harness(require('path').resolve('../DeepseekHarness'),process.argv[1],'Inspecciona Chrome y pulsa el botón de prueba',undefined,AbortSignal.timeout(60000),undefined,b);
console.log(reply.text);
b.close()})()""",home.name],stdout=subprocess.PIPE,text=True)
try:
 key=runner.stdout.readline().strip()
 with sync_playwright() as p, TemporaryDirectory(ignore_cleanup_errors=True) as profile:
  ctx=p.chromium.launch_persistent_context(profile,channel='chromium',headless=True,args=['--disable-extensions-except='+root,'--load-extension='+root])
  w=(ctx.service_workers or [ctx.wait_for_event('serviceworker')])[0]
  page=ctx.pages[0]
  page.set_default_timeout(5000)
  cdp=ctx.new_cdp_session(page);cdp.on('Runtime.exceptionThrown',lambda e: print(str(e)[:500]));cdp.send('Runtime.enable')
  page.goto(w.url.split('/background')[0]+'/sidepanel/sidepanel.html')
  page.click('#openSettings')
  page.get_by_text('Desktop',exact=True).click()
  page.locator('#settingsForm details input[type=password]').fill(key)
  tab=ctx.new_page()
  tab.route('https://example.test/**',lambda r:r.fulfill(content_type='text/html',body='<button>PRUEBA782</button>'))
  tab.goto('https://example.test/')
  page.get_by_text('Conectar Desktop',exact=True).evaluate('(b)=>b.click()')
  tab.bring_to_front()
  tab.evaluate("()=>{document.querySelector('button').onclick=()=>document.title='clicked'}")
  page.get_by_text('Aprobar una vez',exact=True).wait_for(timeout=45000)
  page.get_by_text('Aprobar una vez',exact=True).evaluate('(b)=>b.click()')
  result=runner.communicate(timeout=35)[0]
  assert tab.title()=='clicked'
  print(result[:300])
  assert 'PRUEBA782' in result
  ctx.close()
finally:
 if runner.poll() is None:runner.kill()
