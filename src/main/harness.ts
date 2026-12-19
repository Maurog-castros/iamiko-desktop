import { createServer, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { complete, Message } from './iamiko';

type Content = string | { type: string; text?: string }[];
function plain(content: Content) {
  if (typeof content === 'string') return content;
  return content
    .map((block) => {
      if (block.type !== 'text' || typeof block.text !== 'string')
        throw new Error('Este modo solo admite texto.');
      return block.text;
    })
    .join('\n');
}

export function translate(body: {
  system?: Content;
  messages: { role: Message['role']; content: Content }[];
}) {
  const messages: Message[] = body.messages.map((m) => ({
    role: m.role,
    content: plain(m.content),
  }));
  if (body.system)
    messages.unshift({ role: 'system', content: plain(body.system) });
  return messages;
}

// DSH consumes Messages SSE. Only text is forwarded, never tool requests.
function stream(
  res: ServerResponse,
  model: string,
  reply: Awaited<ReturnType<typeof complete>>
) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  function emit(type: string, data: object = {}) {
    res.write(
      'event: ' + type + '\ndata: ' + JSON.stringify({ type, ...data }) + '\n\n'
    );
  }
  emit('message_start', {
    message: {
      id: 'msg_' + randomUUID(),
      type: 'message',
      role: 'assistant',
      model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: {
        input_tokens: reply.usage?.prompt_tokens ?? 0,
        output_tokens: 0,
      },
    },
  });
  emit('content_block_start', {
    index: 0,
    content_block: { type: 'text', text: '' },
  });
  emit('content_block_delta', {
    index: 0,
    delta: { type: 'text_delta', text: reply.text },
  });
  emit('content_block_stop', { index: 0 });
  emit('message_delta', {
    delta: { stop_reason: 'end_turn', stop_sequence: null },
    usage: { output_tokens: reply.usage?.completion_tokens ?? 0 },
  });
  emit('message_stop');
  res.end();
}

export async function harness(
  root: string,
  home: string,
  prompt: string,
  session: string | undefined,
  signal: AbortSignal
) {
  const token = randomUUID();
  let failure: Error | undefined;
  let model = '';
  const server = createServer(async (req, res) => {
    if (
      req.method !== 'POST' ||
      req.url !== '/v1/messages' ||
      req.headers['x-api-key'] !== token
    ) {
      res.writeHead(403).end();
      return;
    }
    try {
      let data = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 4000000)
          throw new Error('Conversación demasiado larga.');
      }
      const body = JSON.parse(data);
      const reply = await complete(translate(body), signal);
      if (body.tools?.length || !model) model = reply.model;
      stream(res, body.model, reply);
    } catch (e) {
      failure = e instanceof Error ? e : new Error('Error del adaptador.');
      res.writeHead(400).end('{}');
    }
  });
  const cwd = join(home, 'workspace');
  mkdirSync(cwd, { recursive: true });
  const loader = pathToFileURL(
    require.resolve('tsx/esm', { paths: [root] })
  ).href;
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('No se pudo iniciar el adaptador.');
    const { Path, SystemRoot, USERPROFILE, TEMP, LOCALAPPDATA, APPDATA } =
      process.env;
    const args = [
      '--import',
      loader,
      join(root, 'apps/cli/src/bin.ts'),
      'headless',
      '--json',
      '--permission-mode',
      'read-only',
      '--approval-policy',
      'never',
      ...(session ? ['--session-id', session] : []),
      '-',
    ];
    const output = await new Promise<string>((resolve, reject) => {
      const child = spawn(process.env.IAMIKO_NODE || 'node', args, {
        cwd,
        signal,
        windowsHide: true,
        env: {
          Path,
          SystemRoot,
          USERPROFILE,
          TEMP,
          LOCALAPPDATA,
          APPDATA,
          TSX_TSCONFIG_PATH: join(root, 'tsconfig.json'),
          DSH_HOME: home,
          DEEPSEEK_API_KEY: token,
          DEEPSEEK_BASE_URL: 'http://127.0.0.1:' + address.port,
        },
      });
      let stdout = '';
      child.stdout.setEncoding('utf8').on('data', (chunk) => (stdout += chunk));
      child.stderr.resume();
      child.on('error', reject);
      child.stdin.on('error', reject);
      child.stdin.end(prompt);
      child.on('close', (code) =>
        code === 0
          ? resolve(stdout)
          : reject(
              failure ||
                new Error(
                  'Harness terminó con código ' +
                    code +
                    '. Revisa Node y las dependencias de DSH.'
                )
            )
      );
    });
    const final = JSON.parse(output.trim().split('\n').at(-1)!);
    if (
      final.type !== 'final' ||
      final.reason?.kind !== 'completed' ||
      !final.text ||
      !model
    )
      throw new Error('Harness no completó la respuesta.');
    return {
      text: String(final.text),
      session: String(final.sessionId),
      model,
    };
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
