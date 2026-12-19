import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

// Replace only the one-shot runner. The profile still owns all server registrations.
const inspector = `
export const name = 'iamiko-mcp-inspector';
export function apply(ctx) {
  const exit = ctx.get('appExit');
  async function inspect() {
    await ctx.get('loader').await();
    const manager = ctx.get('mcpManager');
    if (manager) await manager.whenSettled(AbortSignal.timeout(8000));
    const rows = manager ? manager.list().map(({name, status}) =>
      ({ name, state: status.state, tools: status.toolCount })) : null;
    console.log('IAMIKO_MCP=' + JSON.stringify(rows));
    exit(0);
  }
  inspect().catch(() => exit(1));
}
`;

export function readSnapshot(stdout: string) {
  const line = stdout.split(/\r?\n/).find(s => s.startsWith('IAMIKO_MCP='));
  if (!line) throw new Error('Sin resultado de MCP.');
  const rows = JSON.parse(line.slice('IAMIKO_MCP='.length));
  if (rows === null) return null;
  if (!Array.isArray(rows)) throw new Error('Lista MCP inválida.');
  return rows.map(row => {
    if (typeof row?.name !== 'string' || typeof row.state !== 'string')
      throw new Error('Servidor MCP inválido.');
    return {
      name: String(row.name),
      state: String(row.state),
      tools: Number.isSafeInteger(row.tools) ? Number(row.tools) : undefined,
    };
  });
}

export async function listMcp(root: string, home: string, signal: AbortSignal) {
  const cwd = join(home, 'workspace');
  await mkdir(cwd, {recursive:true});
  const dir = await mkdtemp(join(tmpdir(), 'iamiko-mcp-'));
  try {
    const plugin = join(dir, 'inspect.mjs');
    const patch = join(dir, 'inspect.yml');
    await writeFile(plugin, inspector);
    await writeFile(patch, JSON.stringify([
      {id:'headless-runner', disabled:true},
      {insert:[{id:'iamiko-mcp-inspector',name:pathToFileURL(plugin).href}]}
    ]));
    const loader = pathToFileURL(require.resolve('tsx/esm',{paths:[root]})).href;
    const {Path,SystemRoot,USERPROFILE,TEMP,LOCALAPPDATA,APPDATA} = process.env;
    const {stdout} = await promisify(execFile)(process.env.IAMIKO_NODE || 'node', [
      '--import',loader,join(root,'apps/cli/src/bin.ts'),'headless','--patch',patch,
      '--json','--permission-mode','read-only','--approval-policy','never','MCP'
    ], {
      cwd, signal, windowsHide:true, timeout:60000,
      env:{Path,SystemRoot,USERPROFILE,TEMP,LOCALAPPDATA,APPDATA,
        TSX_TSCONFIG_PATH:join(root,'tsconfig.json'),DSH_HOME:home,
        DEEPSEEK_API_KEY:'local-inspection', DEEPSEEK_BASE_URL:'http://127.0.0.1:1'}
    });
    return readSnapshot(stdout);
  } finally {
    await rm(dir,{recursive:true,force:true});
  }
}
