import { createParser } from 'eventsource-parser';
import type { Readable } from 'node:stream';
import axios from 'axios';

export type Message = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};
export const model = 'auto-vscode';

export async function complete(
  messages: Message[],
  signal: AbortSignal,
  delta?: (text: string) => void
) {
  const key = process.env.IAMIKO_API_KEY?.trim();
  if (!key)
    throw new Error('Configura IAMIKO_API_KEY y reinicia la aplicación.');
  const response = await axios
    .post(
      'https://ia.iamiko.cl/v1/chat/completions',
      { model, messages, stream: Boolean(delta) },
      {
        signal,
        timeout: 90000,
        responseType: delta ? 'stream' : 'json',
        maxRedirects: 0,
        headers: { Authorization: 'Bearer ' + key },
      }
    )
    .catch((error) => {
      const code = error.response?.status;
      if (code === 401 || code === 403)
        throw new Error('IAmiko rechazó la clave. Revisa IAMIKO_API_KEY.');
      throw new Error(
        code
          ? 'IAmiko respondió HTTP ' + code
          : 'No hubo respuesta de IAmiko. Revisa la conexión.'
      );
    });
  if (delta) {
    if (
      !String(response.headers['content-type']).includes('text/event-stream')
    ) {
      response.data.destroy();
      throw new Error('IAmiko no devolvió una respuesta en tiempo real.');
    }
    return readEvents(response.data, delta);
  }
  const text = response.data?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim())
    throw new Error('IAmiko no devolvió texto.');
  return {
    text,
    model: String(response.data.model || model),
    usage: response.data.usage,
  };
}

export async function readEvents(
  source: Readable,
  delta: (text: string) => void
) {
  let text = '',
    reported = model,
    done = false;
  let usage: { prompt_tokens?: number; completion_tokens?: number } | undefined;
  const parser = createParser({
    onEvent({ data }) {
      if (done) return;
      if (data === '[DONE]') {
        done = true;
        return;
      }
      const part = JSON.parse(data);
      if (part.error) throw new Error('IAmiko interrumpió la respuesta.');
      const chunk = part.choices?.[0]?.delta?.content;
      if (typeof chunk === 'string' && chunk) {
        text += chunk;
        delta(chunk);
      }
      if (typeof part.model === 'string') reported = part.model;
      if (part.usage) usage = part.usage;
    },
  });
  for await (const part of source.setEncoding('utf8')) {
    parser.feed(part);
    if (done) break;
  }
  if (!done || !text.trim())
    throw new Error('Respuesta incompleta. Inténtalo de nuevo.');
  return { text, model: reported, usage };
}
