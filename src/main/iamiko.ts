import axios from 'axios';

export type Message = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};
export const model = 'auto-vscode';

export async function complete(messages: Message[], signal: AbortSignal) {
  const key = process.env.IAMIKO_API_KEY?.trim();
  if (!key)
    throw new Error('Configura IAMIKO_API_KEY y reinicia la aplicación.');
  const response = await axios
    .post(
      'https://ia.iamiko.cl/v1/chat/completions',
      { model, messages, stream: false },
      {
        signal,
        timeout: 90000,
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
  const text = response.data?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim())
    throw new Error('IAmiko no devolvió texto.');
  return {
    text,
    model: String(response.data.model || model),
    usage: response.data.usage,
  };
}
