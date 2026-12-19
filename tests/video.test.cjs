const {test}=require('node:test');
const assert=require('node:assert/strict');
const {videoRequest,saveVideos}=require('../dist/main/video');
const {chromeCompletion}=require('../dist/main/chrome-tools');

test('Solicitudes de video de ambas capturas y consultas sin descarga',()=>{
  assert.deepEqual(videoRequest('hay un video que esta en tiktok quiero que me dejes la transcripcion y el video en formato .mp4'),['TikTok']);
  assert.deepEqual(videoRequest('hay 2 videos en tik tok y en instagram quiero que los descargues y los transcribas'),['TikTok','Instagram']);
  assert.deepEqual(videoRequest('¿Qué pestañas tengo abiertas en Instagram?'),[]);
  assert.deepEqual(videoRequest('No descargues este TikTok ni lo transcribas'),[]);
});
test('No acepta una publicación inyectada ni elige entre dos videos',async()=>{
  const browser={connected:true,run:async()=>JSON.stringify({posts:['https://www.tiktok.com.evil/@x/video/12345678901','https://www.instagram.com/reel/123456/','https://www.instagram.com/reel/234567/']})};
  const message=await saveVideos(browser,['TikTok','Instagram'],new AbortController().signal,()=>{});
  assert.match(message,/abre el enlace/);
  assert.match(message,/varias publicaciones/);
});
test('Recupera lectura XML de Chrome y rechaza bash simulado',async t=>{
  const prior=process.env.IAMIKO_API_KEY;
  process.env.IAMIKO_API_KEY='mock';
  t.after(()=>{if(prior===undefined) delete process.env.IAMIKO_API_KEY; else process.env.IAMIKO_API_KEY=prior});
  let content='<tool_call>\n<function=chrome_list_tabs>\n</function>\n</tool_call>';
  t.mock.method(require('axios'),'post',async()=>({data:{choices:[{message:{content}}]}}));
  const run=()=>chromeCompletion({messages:[],tools:[{name:'chrome_list_tabs'}]},new AbortController().signal,true);
  assert.equal((await run()).call.name,'chrome_list_tabs');
  content='**Tool Use: bash**';
  await assert.rejects(run(),/simulación/);
});
