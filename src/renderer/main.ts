import type { DesktopAPI } from '../preload/preload';
declare global {
  interface Window {
    iamiko: DesktopAPI;
  }
}

const api = window.iamiko;
const log = document.querySelector('section')!;
const state = document.querySelector('#state')!;
const input = document.querySelector('textarea')!;
const send = document.querySelector<HTMLButtonElement>('#send')!;
const reset = document.querySelector<HTMLButtonElement>('#new')!;
const buttons = Array.from(document.querySelectorAll('nav button'));
const drafts = new Map<string, string>();
const chats = new Map<string, HTMLElement[]>();
let mode = 'direct';
let busy = false;
const status = await api.status();
function show() {
  buttons.forEach((b) => b.setAttribute('aria-pressed', String(mode === b.id)));
  log.replaceChildren(...(chats.get(mode) || []));
  if (!log.childElementCount) {
    const intro = document.createElement('article');
    const title = document.createElement('h1');
    title.textContent =
      mode === 'direct' ? '¿En qué te ayudo?' : 'Prueba DeepSeek Harness';
    intro.append(
      title,
      mode === 'direct'
        ? 'Conversa directamente con IAmiko.'
        : 'DSH procesa la conversación y usa IAmiko para responder. Solo texto, sin herramientas. Las sesiones se guardan en este equipo.'
    );
    log.append(intro);
  }
  state.textContent = !status.key
    ? 'Falta IAMIKO_API_KEY. Configúrala y reinicia la app.'
    : mode === 'harness' && !status.harness
    ? 'No se encontró DeepSeek Harness. Revisa IAMIKO_HARNESS_DIR.'
    : '';
  send.disabled = !!state.textContent;
  log.scrollTop = log.scrollHeight;
  input.focus();
}
function append(name: string, text: string) {
  const item = document.createElement('div');
  const label = document.createElement('b');
  label.textContent = name;
  item.append(label, text);
  const items = chats.get(mode) || [];
  if (!items.length) log.replaceChildren();
  items.push(item);
  chats.set(mode, items);
  log.append(item);
  log.scrollTop = log.scrollHeight;
}
buttons.forEach((b) =>
  b.addEventListener('click', () => {
    if (!busy) {
      drafts.set(mode, input.value);
      mode = b.id;
      input.value = drafts.get(mode) || '';
      show();
    }
  })
);
reset.onclick = async () => {
  await api.reset();
  drafts.clear();
  chats.clear();
  input.value = '';
  show();
};
input.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    if (!busy && !send.disabled) send.click();
  }
};
document.querySelector('form')!.onsubmit = async (e) => {
  e.preventDefault();
  if (busy) {
    await api.cancel();
    return;
  }
  const text = input.value.trim();
  if (!text) return;
  append('Tú', text);
  input.value = '';
  busy = reset.disabled = true;
  buttons.forEach((b) => b.setAttribute('disabled', ''));
  send.textContent = 'Detener';
  state.textContent =
    mode === 'direct'
      ? 'Consultando IAmiko…'
      : 'Procesando con DeepSeek Harness e IAmiko…';
  try {
    const reply = await api.send(mode, text);
    if (reply.error !== undefined) throw new Error(reply.error);
    append(
      'IAmiko · ' + reply.model + (mode === 'harness' ? ' · DSH' : ''),
      reply.text
    );
    state.textContent = '';
  } catch (error) {
    state.textContent =
      error instanceof Error ? error.message : 'Error de comunicación.';
    if (!input.value) input.value = text;
    chats.get(mode)?.pop()?.remove();
  } finally {
    busy = reset.disabled = false;
    buttons.forEach((b) => b.removeAttribute('disabled'));
    send.textContent = 'Enviar ↑';
    input.focus();
  }
};
show();
