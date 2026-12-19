import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { complete } from './iamiko';

export const listing = 'Get-ChildItem -LiteralPath . | Select-Object Mode,Length,Name | Format-Table -Wrap';

export function validateCommand(command: string) {
  if (!command.trim() || command.length > 500 || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(command))
    throw new Error('Usa un comando visible de una línea y hasta 500 caracteres.');
  return command;
}

export async function propose(task: string, signal: AbortSignal) {
  if (!task) throw new Error('Describe qué quieres hacer en la carpeta.');
  const reply = await complete([
    {role:'system', content:'Propón un único comando de PowerShell 7 para Windows en la carpeta actual. Devuelve solo el comando en una línea de hasta 500 caracteres, sin Markdown. Usa rutas relativas y operaciones de lectura salvo petición explícita. No uses scripts externos, ejecución dinámica, red, elevación ni comandos codificados. Si no es posible responde exactamente RECHAZADO.'},
    {role:'user', content:task},
  ],signal);
  const command = reply.text.trim();
  if (command === 'RECHAZADO' || command.includes('~~~') || command.includes(String.fromCharCode(96,96,96)))
    throw new Error('No se obtuvo una propuesta ejecutable. Prueba con /ps.');
  return validateCommand(command);
}

export function runLocal(cwd: string, command: string, signal: AbortSignal) {
  signal.throwIfAborted();
  validateCommand(command);
  const {SystemRoot, ProgramFiles, ProgramW6432, USERPROFILE, TEMP, TMP, LOCALAPPDATA, APPDATA, Path, PATHEXT, ComSpec} = process.env;
  const exe = join(ProgramW6432 || ProgramFiles!, 'PowerShell','7','pwsh.exe');
  return new Promise<string>((resolve,reject)=>{
    const child = spawn(exe,['-NoLogo','-NoProfile','-NonInteractive','-Command',"[Console]::OutputEncoding=[Text.Encoding]::UTF8; $PSStyle.OutputRendering='PlainText'; "+command],{
      cwd, windowsHide:true, stdio:['ignore','pipe','pipe'],
      env:{SystemRoot,ProgramFiles,ProgramW6432,USERPROFILE,TEMP,TMP,LOCALAPPDATA,APPDATA,Path,PATHEXT,ComSpec},
    });
    let output = '', reason = '';
    function stop(message: string) {
      if (reason) return;
      reason = message;
      if (child.pid && child.exitCode === null) {
        const killer = spawn(join(SystemRoot!,'System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
        killer.on('error',()=>child.kill());
        killer.on('exit',code=>{if(code) child.kill();});
      }
      child.stdout.destroy();
      child.stderr.destroy();
    }
    const cancel = ()=>stop('Cancelado');
    signal.addEventListener('abort',cancel,{once:true});
    const timer = setTimeout(()=>stop('Tiempo agotado'),30000);
    for (const pipe of [child.stdout,child.stderr]) {
      pipe.setEncoding('utf8').on('data',(chunk:string)=>{
        output += chunk.slice(0,12001-output.length);
        if(output.length>12000) stop('Salida truncada');
      });
    }
    child.on('error',()=>reject(new Error('No se pudo iniciar PowerShell 7. Comprueba la instalación y la carpeta.')));
    child.on('close',code=>{
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      resolve((reason ? reason + '. Puede haber cambios parciales.' : 'Código de salida: '+code)+'\n'+output.slice(0,12000));
    });
  });
}
