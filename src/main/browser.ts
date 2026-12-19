import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

export const BROWSER_PORT = 18791;
const MAX_BODY = 128 * 1024;
type Job = {
  id: string;
  prompt: string;
  tool?: object;
  claimed: boolean;
  resolve: (text: string) => void;
  reject: (error: Error) => void;
};

function json(res: ServerResponse, code: number, value: object) {
  if (!res.destroyed) res.writeHead(code, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  }).end(JSON.stringify(value));
}
async function body(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > MAX_BODY) throw new Error('Solicitud demasiado grande.');
    chunks.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new Error('Solicitud inválida.');
  return data;
}

/** A one-job, opt-in bridge. No browser credentials or API keys enter Desktop. */
export class BrowserBridge {
  private server?: Server;
  private secret = '';
  private job?: Job;
  private lastSeen = 0;

  constructor(private readonly port = BROWSER_PORT) {}

  async pair() {
    if (!this.server) {
      const server = createServer((req, res) => {
        void this.handle(req, res).catch(() => json(res, 400, { error: 'Solicitud inválida.' }));
      });
      server.requestTimeout = 10000;
      server.headersTimeout = 5000;
      server.keepAliveTimeout = 1000;
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(this.port, '127.0.0.1', () => {
          server.removeListener('error', reject);
          resolve();
        });
      });
      this.server = server;
    }
    this.job?.reject(new Error('Código de conexión renovado.'));
    this.secret = randomBytes(32).toString('hex');
    this.lastSeen = 0;
    return this.secret;
  }

  get connected() { return Boolean(this.server && Date.now() - this.lastSeen < 6000); }
  get enabled() { return Boolean(this.server); }
  get address() { return this.server?.address(); }

  close() {
    this.job?.reject(new Error('Puente desconectado.'));
    this.secret = '';
    this.lastSeen = 0;
    this.server?.close();
    this.server?.closeAllConnections();
    this.server = undefined;
  }

  run(prompt: string, signal: AbortSignal, tool?: object): Promise<string> {
    signal.throwIfAborted();
    if (!this.connected) throw new Error('Conecta la extensión y deja abierto su panel lateral.');
    if (this.job) throw new Error('Ya hay una tarea de navegador en curso.');
    if (!prompt.trim() || prompt.length > 16000) throw new Error('Tarea inválida.');
    return new Promise<string>((resolve, reject) => {
      const id = randomUUID();
      const finish = (error?: Error, text?: string) => {
        clearInterval(watchdog);
        signal.removeEventListener('abort', abort);
        if (this.job?.id === id) this.job = undefined;
        if (error) reject(error); else resolve(text!);
      };
      const abort = () => finish(new Error('Tarea de navegador cancelada. Comprueba si alguna acción ya tuvo efecto.'));
      const watchdog = setInterval(() => {
        if (Date.now() - this.lastSeen > 15000)
          finish(new Error('Se perdió la conexión con Chrome. Comprueba si alguna acción ya tuvo efecto.'));
      }, 1000);
      this.job = { id, prompt, tool, claimed: false, resolve: text => finish(undefined, text), reject: finish };
      signal.addEventListener('abort', abort, { once: true });
    });
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const supplied = Buffer.from(String(req.headers.authorization || ''));
    const expected = Buffer.from('Bearer ' + this.secret);
    const origin = req.headers.origin;
    if (!this.secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)
        || (origin && !/^chrome-extension:\/\/[a-p]{32}$/.test(origin))) {
      json(res, 403, { error: 'No autorizado.' });
      return;
    }
    if (req.method !== 'POST') { json(res, 405, { error: 'Método inválido.' }); return; }
    if (req.url !== '/v1/browser/poll' && req.url !== '/v1/browser/result') {
      json(res, 404, { error: 'Ruta inválida.' }); return;
    }
    const data = await body(req);
    // Recheck after reading: a request from a revoked connection cannot claim a job.
    if ('Bearer ' + this.secret !== supplied.toString()) { json(res, 403, { error: 'No autorizado.' }); return; }
    this.lastSeen = Date.now();
    const job = this.job;
    if (req.url === '/v1/browser/poll') {
      if (typeof data.busy !== 'boolean') { json(res, 400, { error: 'Estado inválido.' }); return; }
      if (typeof data.jobId === 'string' && data.jobId !== job?.id) {
        json(res, 200, { cancelled: true }); return;
      }
      if (job && !job.claimed && !data.busy) {
        job.claimed = true;
        json(res, 200, { job: { id: job.id, prompt: job.prompt, tool: job.tool } }); return;
      }
      json(res, 200, { waiting: true }); return;
    }
    if (!job || !job.claimed || data.jobId !== job.id) {
      json(res, 409, { error: 'Tarea no disponible.' }); return;
    }
    if (typeof data.ok !== 'boolean' || typeof data.text !== 'string' || !data.text.trim() || data.text.length > 32000) {
      json(res, 400, { error: 'Resultado inválido.' }); return;
    }
    json(res, 200, { accepted: true });
    if (data.ok) job.resolve(data.text);
    else job.reject(new Error('Chrome: ' + data.text.slice(0, 1000)));
  }
}
