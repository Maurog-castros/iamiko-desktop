import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { stat } from 'node:fs/promises';
import type { BrowserBridge } from './browser';

export function videoRequest(prompt: string) {
  const text = prompt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if (/^\/|\b(no descarg|no guard|como puedo|como se |explicame|solo dime)/.test(text.trim()) ||
      !/transcri|transcrib/.test(text) || !/descarg|guard|deje|baja|mp4/.test(text)) return [];
  const sites = [];
  if (/tik\s*tok/.test(text)) sites.push('TikTok');
  if (/instagram/.test(text)) sites.push('Instagram');
  return sites;
}

export async function saveVideos(browser: BrowserBridge, sites:string[], signal:AbortSignal, delta:(s:string)=>void) {
  if (!browser.connected) throw new Error('Abre el panel de Chrome y vincúlalo con Conectar Chrome.');
  const result = JSON.parse(await browser.run('video_sources',signal,{name:'video_sources',args:{sites}}));
  if (!Array.isArray(result.posts)) throw new Error('Recarga la extensión de IAmiko y vuelve a conectarla.');
  const summary:string[]=[];
  for (const site of sites) {
    const pattern = site==='TikTok' ? /^https:\/\/www\.tiktok\.com\/@[\w.-]+\/video\/(\d{10,24})\/?$/ :
      /^https:\/\/www\.instagram\.com\/(?:reels?|p)\/([\w-]{5,32})\/?$/;
    const matches = [...new Set<string>(result.posts.filter((url:unknown)=>typeof url==='string' && pattern.test(url)))];
    if (matches.length!==1) {
      summary.push(site + ': ' + (matches.length?'hay varias publicaciones. Deja abierta solo la elegida.':'abre el enlace individual del video.'));
      continue;
    }
    const url=matches[0];
    const id=pattern.exec(url)![1];
    delta('Procesando '+site+' '+id+'…\n');
    try {
      const {IAMIKO_API_KEY,DEEPSEEK_API_KEY,IAMIKO_TOKEN,...env}=process.env;
      const {stdout}=await promisify(execFile)('python',['-I',join(__dirname,'../../scripts/video_task.py'),url],
        {env,signal,windowsHide:true,timeout:1200000,maxBuffer:1024*1024});
      const files=JSON.parse(stdout.trim().split('\n').at(-1)!);
      const expected=['mp4','txt','srt'].map(ext=>join('C:\\DEV\\videos',site+'-'+id+'.'+ext));
      if(JSON.stringify(files)!==JSON.stringify(expected)) throw Error();
      for(const path of expected) if(!(await stat(path)).size) throw Error();
      summary.push(site+' · archivos verificados\n'+expected.map(p=>'- `'+p+'`').join('\n'));
    } catch(e) {
      signal.throwIfAborted();
      const detail=String((e as {stderr?:string}).stderr||'');
      summary.push(site+': '+(/Ya existe otro/.test(detail)?'ya existe otro archivo. No se sobrescribió.':
        /No module named/.test(detail)?'faltan dependencias locales de video.':'no pude verificar la descarga y transcripción. Revisa el acceso público al video, FFmpeg y Whisper.'));
    }
  }
  return summary.join('\n\n');
}
