import axios from 'axios';
import type { Readable } from 'node:stream';
import { idleWatchdog, TimeoutReason } from './watchdog';
import { model as defaultModel } from './iamiko';

export type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };
export type Reply = {
  content: string;
  tool_calls?: ToolCall[];
  model: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};
export const IDLE_MS = 25000;
const ENDPOINT = 'https://ia.iamiko.cl/v1/chat/completions';

export function mergeToolCallDelta(target: ToolCall[], delta: any[]) {
  for (const part of delta || []) {
    const index = part.index || 0;
    target[index] ||= { id: '', type: 'function', function: { name: '', arguments: '' } };
    if (part.id) target[index].id = part.id;
    if (part.function?.name) target[index].function.name += part.function.name;
    if (part.function?.arguments) target[index].function.arguments += part.function.arguments;
  }
  return target;
}

// Streams one IAmiko completion. Ends on [DONE] or finish_reason without waiting
// for the HTTP close, and aborts after IDLE_MS without data (SSE comments excluded).
export async function chat(body: object, signal: AbortSignal, onText?: (text: string) => void, idleMs = IDLE_MS): Promise<Reply> {
  const key = process.env.IAMIKO_API_KEY?.trim();
  if (!key) throw new Error('Configura IAMIKO_API_KEY.');
  const guard = idleWatchdog(signal, idleMs, 'IAMIKO_IDLE');
  let source: Readable | undefined;
  try {
    const response = await guard.next({
      next: () => axios.post(ENDPOINT, { ...body, stream: true }, {
        signal: guard.signal, maxRedirects: 0, responseType: 'stream',
        headers: { Authorization: 'Bearer ' + key },
      }),
    });
    const data = response.data;
    if (!data || typeof data.on !== 'function') {
      // Provider answered without streaming.
      const message = data?.choices?.[0]?.message;
      return { content: message?.content || '', tool_calls: message?.tool_calls, model: data?.model || defaultModel, usage: data?.usage };
    }
    source = data as Readable;
    const iterator = source.setEncoding('utf8')[Symbol.asyncIterator]();
    let buffer = '', content = '', finished = false, model = defaultModel;
    let usage: Reply['usage'];
    const calls: ToolCall[] = [];
    const chunks = {
      next: async () => {
        while (true) {
          const chunk = await iterator.next();
          if (chunk.done || buffer || !/^(:[^\n]*\r?\n)+\s*$/.test(chunk.value)) return chunk;
        }
      },
    };
    while (!finished) {
      const { value, done } = await guard.next(chunks);
      buffer += value || '';
      const lines = buffer.split('\n');
      buffer = done ? '' : lines.pop()!;
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        if (payload === '[DONE]') { finished = true; break; }
        let frame: any;
        try { frame = JSON.parse(payload); }
        catch { throw new Error('La API devolvió datos incompletos.'); }
        if (frame.error) throw new Error('IAmiko informó un error al generar la respuesta.');
        if (typeof frame.model === 'string') model = frame.model;
        if (frame.usage) usage = frame.usage;
        const choice = frame.choices?.[0];
        if (!choice) continue;
        if (choice.delta?.content) {
          content += choice.delta.content;
          onText?.(choice.delta.content);
        }
        if (choice.delta?.tool_calls) mergeToolCallDelta(calls, choice.delta.tool_calls);
        if (choice.finish_reason) {
          if (!['stop', 'tool_calls'].includes(choice.finish_reason))
            throw new Error('La respuesta se interrumpió antes de terminar.');
          finished = true;
          break;
        }
      }
      if (done && !finished) throw new Error('Se perdió la conexión antes de terminar la respuesta.');
    }
    return { content, tool_calls: calls.length ? calls : undefined, model, usage };
  } catch (error) {
    if (guard.signal.reason instanceof TimeoutReason)
      throw new Error('IAmiko dejó de responder. Revisa la página antes de volver a intentarlo.');
    if (axios.isAxiosError(error) && !signal.aborted) {
      const code = error.response?.status;
      if (code === 401 || code === 403) throw new Error('IAmiko rechazó la clave. Revisa IAMIKO_API_KEY.');
      throw new Error(code ? 'IAmiko respondió HTTP ' + code : 'No hubo respuesta de IAmiko. Revisa la conexión.');
    }
    throw error;
  } finally {
    guard.dispose();
    source?.destroy();
  }
}
