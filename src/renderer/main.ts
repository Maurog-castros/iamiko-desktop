import type { DesktopAPI, Inventory } from '../preload/preload';
import MarkdownIt from 'markdown-it';
import {
  createIcons,
  createElement,
  ArrowDown,
  ArrowUp,
  PanelLeft,
  Search,
  SquarePen,
  KeyRound,
  Zap,
  Workflow,
  Keyboard,
  CodeXml,
  Text as TextIcon,
  Lightbulb,
  FolderGit2,
  PanelRight, Plus, X, Folder, Plug,
  Square,
  Copy,
  Pin, PinOff, BookmarkPlus,
} from 'lucide';
declare global {
  interface Window {
    iamiko: DesktopAPI;
  }
}
const api = window.iamiko;
const md = new MarkdownIt({ html: false, breaks: true }).disable([
  'image',
  'link',
  'autolink',
]);
const get = (id: string) => document.getElementById(id)!;
const button = (id: string) => get(id) as HTMLButtonElement;
const input = document.querySelector('textarea')!;
const search = document.querySelector('input')!;
const log = get('log'),
  state = get('state'),
  list = get('list');
const send = button('send'),
  down = button('down');
const dialog = document.querySelector('dialog')!;
const mcpDialog = get('mcpDialog') as HTMLDialogElement;
const mcpStates = new Map([
  ['connected', 'Conectado'], ['connecting', 'Conectando'],
  ['reconnecting', 'Reconectando'], ['closed', 'Desconectado'],
  ['disabled', 'Desactivado'], ['failed', 'Error de conexión'],
  ['waiting-credentials', 'Faltan credenciales'],
  ['waiting-authorization', 'Pendiente de autorización'],
]);
async function refreshMcp() {
  const refresh = button('refreshMcp');
  if (refresh.disabled) return;
  refresh.disabled = true;
  const summary = get('mcpStatus');
  const rows = get('mcpRows');
  rows.replaceChildren();
  summary.textContent = 'Consultando el perfil y sus conexiones…';
  try {
    const result = await api.listMcp();
    if ('error' in result) {
      summary.textContent = result.error;
      return;
    }
    const servers = result.servers;
    const time = new Date().toLocaleTimeString('es-CL');
    const count = servers?.filter(server => server.state === 'connected').length;
    summary.textContent = time + ' · ' + (servers === null
      ? 'Este perfil no tiene activo el gestor MCP.'
      : servers.length ? count + ' de ' + servers.length + ' conectados'
      : 'El gestor MCP está activo y no tiene servidores registrados.');
    for (const server of servers ?? []) {
      const row = document.createElement('div');
      const name = document.createElement('b');
      const detail = document.createElement('small');
      name.textContent = server.name;
      detail.textContent = mcpStates.get(server.state) ?? 'Estado desconocido';
      if (server.state === 'connected') {
        detail.className = 'connected';
        if (server.tools !== undefined) detail.textContent += ' · Herramientas: ' + server.tools;
      }
      row.append(name, detail);
      rows.append(row);
    }
  } catch {
    summary.textContent = 'No se pudo consultar Harness. Inténtalo nuevamente.';
  } finally {
    refresh.disabled = false;
  }
}
button('mcp').onclick = () => {
  mcpDialog.showModal();
  void refreshMcp();
};
button('refreshMcp').onclick = refreshMcp;
button('closeMcp').onclick = () => mcpDialog.close();
const narrow = matchMedia('(max-width:860px)');
const modes = ['direct', 'harness'];
const icons = {
  ArrowDown,
  ArrowUp,
  PanelLeft,
  Search,
  SquarePen,
  KeyRound,
  Zap,
  Workflow,
  Keyboard,
  CodeXml,
  Text: TextIcon,
  Lightbulb,
  FolderGit2,
  PanelRight, Plus, X, Folder, Plug,
};
const status = await api.status();
get('key').textContent = status.key ? 'Clave configurada' : 'Sin clave';
function fresh(mode: string) {
  return {
    id: crypto.randomUUID(),
    mode,
    draft: '',
    images: [] as string[],
    folder: '',
    pinned: false,
    allowed: false,
    notes: [] as HTMLTextAreaElement[],
    inventory: undefined as Inventory | undefined,
    projects: undefined as boolean | undefined,
    title: '',
    items: [] as HTMLElement[],
    scroll: 0,
    error: '',
  };
}
type Chat = ReturnType<typeof fresh>;
let current = fresh('direct');
const recent = new Map<string, Chat>();
const last = new Map<string, Chat>();
let busy = false;
let partial: Text | undefined,
  buffer = '',
  frame = 0;
const collapse = (value: boolean) => {
  document.body.classList.toggle('collapsed', value);
  button('toggle').setAttribute('aria-expanded', String(!value));
};
collapse(narrow.matches);
narrow.onchange = () => collapse(narrow.matches);
button('toggle').onclick = () =>
  collapse(!document.body.classList.contains('collapsed'));
document.querySelector('main')!.addEventListener(
  'click',
  (e) => {
    if (narrow.matches && !document.body.classList.contains('collapsed')) {
      e.stopPropagation();
      e.preventDefault();
      collapse(true);
    }
  },
  true
);
const projects = button('projects');
function localMode() {
  return /^\/(ps|agente|listar|browser)(?:\s|$)/i.exec(input.value.trim())?.[1].toLowerCase();
}
async function chooseFolder(clear: boolean) {
  const chat = current;
  try {
    const path = await api.folder(chat.id, clear);
    if (path === undefined) return;
    chat.folder = path;
    if (chat !== current) return;
    if (narrow.matches && !clear) collapse(true);
    fit();
    input.focus();
  } catch {
    state.textContent = 'No se pudo elegir la carpeta.';
  }
}
button('choose').onclick = () => void chooseFolder(false);
button('detach').onclick = () => void chooseFolder(true);
button('browser').onclick = async () => {
  if (busy) return;
  const chat = current;
  setBusy(true);
  try {
    const result = await api.send(chat.mode, '/browser conectar', chat.id, false);
    state.textContent = result.error ?? result.text ?? '';
  } finally { setBusy(false); }
};
for (const [id, prefix] of [['browse', '/listar'], ['shell', '/ps '], ['agent', '/agente ']]) {
  button(id).onclick = () => {
    if (id === 'browse' && input.value.trim() && input.value.trim() !== prefix) {
      state.textContent = 'Guarda o borra tu borrador antes de listar archivos.';
    } else {
      input.value = prefix + (id === 'browse' ? '' : input.value.replace(/^\/(ps|agente|listar)\s*/i, ''));
      fit();
      if (id === 'browse') send.click();
    }
    if (narrow.matches) collapse(true);
    input.focus();
  };
}
function includeProjects() {
  if (localMode()) return false;
  return (
    current.projects ??
    (/\bc:[\\/]dev(?:[\\/])?(?=$|[\s.,;!?\x60"'])/i.test(input.value) &&
      /resum|avance|estado|proyectos|explor|lista|revisa|cambios|repositorios|carpetas/i.test(
        input.value
      ))
  );
}
projects.onclick = () => {
  current.projects = !includeProjects();
  if (current.projects && !input.value.trim())
    input.value =
      'Resume el estado de mis proyectos en C:\\DEV y destaca los cambios pendientes.';
  fit();
  input.focus();
};
button('inspect').onclick = () => {
  current.projects = false;
  projects.click();
  if (narrow.matches) collapse(true);
};
const compact = matchMedia('(max-width:1050px)');
function showResults(show: boolean) {
  get('results').hidden = !show;
  button('resultsToggle').setAttribute('aria-expanded', String(show));
  if (show && narrow.matches) collapse(true);
}
showResults(!compact.matches);
compact.onchange = () => showResults(!compact.matches);
button('resultsToggle').onclick = () => showResults(get('results').hidden);
button('hideResults').onclick = () => showResults(false);
function addNote(value = '') {
  const note = document.createElement('textarea');
  note.placeholder = 'Escribe un resultado…';
  note.setAttribute('aria-label', 'Resultado de esta sesión');
  note.value = value;
  current.notes.unshift(note);
  get('notes').prepend(note);
  showResults(true);
  note.focus();
}
button('create').onclick = button('add').onclick = () => addNote();
function renderFolders() {
  const folders = get('folders');
  folders.replaceChildren();
  for (const row of current.inventory?.rows ?? []) {
    const item = document.createElement('button');
    const title = document.createElement('span');
    title.textContent = row.name;
    item.append(createElement(Folder), title);
    item.title = row.name + ' · ' + (row.branch || row.state);
    if (row.changes) {
      item.className = 'dirty';
      item.title += ' · ' + row.changes + ' cambios';
    }
    item.onclick = () => {
      input.setRangeText(row.name, input.selectionStart, input.selectionEnd, 'end');
      if (narrow.matches) collapse(true);
      fit();
      input.focus();
    };
    folders.append(item);
  }
}
const permission = get('permission');
button('reject').onclick = () => {
  permission.hidden = true;
  current.projects = false;
  fit();
  input.focus();
};
let once = false;
button('once').onclick = button('allow').onclick = (event) => {
  current.allowed = event.currentTarget === button('allow');
  once = true;
  permission.hidden = true;
  send.click();
  once = false;
};
function fit() {
  const mode = localMode();
  get('workspace').hidden = !current.folder;
  get('path').textContent = current.folder;
  get('localHint').hidden = !mode;
  get('localHint').textContent = mode === 'browser' ? 'Chrome: /browser conectar, estado, desconectar o una tarea. El resultado podrá usarse como contexto en la próxima consulta.' : !current.folder ? 'Elige una carpeta en Equipo local.' :
    current.folder + (mode === 'agente' ? ' · Se enviará tu petición a IAmiko para proponer un comando.' : ' · PowerShell local');
  projects.disabled = busy || !!mode;
  if (!includeProjects()) permission.hidden = true;
  projects.setAttribute('aria-pressed', String(includeProjects()));
  get('notice').hidden = !includeProjects() || busy || !permission.hidden;
  input.style.height = 'auto';
  input.style.height = input.scrollHeight + 'px';
  get('count').textContent =
    input.value.length > 12000 ? input.value.length + ' / 16000' : '';
  send.disabled =
    !busy &&
    (input.value.length > input.maxLength ||
      (!input.value.trim() && !current.images.length) ||
      ((!mode || mode === 'agente') && !status.key) ||
      (!mode && current.mode === 'harness' && !status.harness));
}
input.oninput = fit;
const maxImages = 4;
function picture(url: string) {
  const image = document.createElement('img');
  image.src = url;
  image.alt = 'Imagen adjunta';
  return image;
}
function renderShots() {
  const shots = get('shots');
  shots.hidden = !current.images.length;
  shots.replaceChildren(
    ...current.images.map((url, i) => {
      const item = document.createElement('div');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.title = 'Quitar imagen';
      remove.setAttribute('aria-label', 'Quitar imagen ' + (i + 1));
      remove.append(createElement(X));
      remove.onclick = () => {
        current.images.splice(i, 1);
        renderShots();
        input.focus();
      };
      item.append(picture(url), remove);
      return item;
    })
  );
  fit();
}
async function encode(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const png = canvas.toDataURL('image/png');
  return png.length > 1500000 ? canvas.toDataURL('image/jpeg', 0.9) : png;
}
input.onpaste = async (e) => {
  const files = Array.from(e.clipboardData?.files ?? []).filter((file) =>
    file.type.startsWith('image/')
  );
  // Office apps copy text together with a picture of it: keep the text.
  if (!files.length || e.clipboardData!.getData('text/plain')) return;
  e.preventDefault();
  const chat = current;
  let problem = '';
  for (const file of files) {
    try {
      const url = await encode(file);
      if (chat.images.length < maxImages) chat.images.push(url);
      else problem = 'Puedes adjuntar hasta ' + maxImages + ' imágenes por mensaje.';
    } catch {
      problem = 'No se pudo leer la imagen pegada.';
    }
  }
  if (chat !== current) return;
  state.textContent = problem;
  renderShots();
};
function renderList() {
  list.replaceChildren();
  const pins = get('pins');
  pins.replaceChildren();
  const query = search.value.trim().toLowerCase();
  for (const chat of Array.from(recent.values()).reverse()) {
    const title = chat.title || chat.draft || (chat.images.length ? 'Imagen' : 'Resultados');
    if (!title.toLowerCase().includes(query)) continue;
    const row = document.createElement('div');
    if (chat === current) row.className = 'selected';
    const open = document.createElement('button'),
      remove = document.createElement('button');
    const name = document.createElement('span');
    name.textContent = title;
    open.append(createElement(chat.mode === 'direct' ? Zap : Workflow), name);
    open.title = title;
    open.onclick = () => select(chat);
    open.disabled = busy;
    remove.title = 'Quitar de esta sesión';
    remove.setAttribute('aria-label', remove.title);
    remove.append(createElement(X));
    remove.disabled = busy;
    remove.onclick = () => {
      recent.delete(chat.id);
      if (last.get(chat.mode) === chat) last.delete(chat.mode);
      void api.forget(chat.id);
      if (chat === current) {
        chat.images = [];
        current = fresh(chat.mode);
        input.value = '';
        select(current);
      } else renderList();
    };
    const pin = document.createElement('button');
    pin.append(createElement(chat.pinned ? PinOff : Pin));
    pin.title = chat.pinned ? 'Desfijar chat' : 'Fijar chat';
    pin.onclick = () => {
      chat.pinned = !chat.pinned;
      renderList();
    };
    row.append(open, pin, remove);
    if (chat.pinned && !pins.childElementCount) {
      const heading = document.createElement('h2');
      heading.textContent = 'Fijados';
      pins.append(heading);
    }
    (chat.pinned ? pins : list).append(row);
  }
  if (!list.childElementCount) {
    const note = document.createElement('small');
    note.textContent = query
      ? 'Sin coincidencias'
      : 'Tus chats aparecerán aquí.';
    list.append(note);
  }
}
search.oninput = renderList;
function select(next: Chat) {
  if (busy) return;
  current.draft = input.value;
  current.scroll = log.scrollTop;
  if (!current.title) {
    if (current.draft.trim() || current.images.length || current.notes.length) recent.set(current.id, current);
    else recent.delete(current.id);
  }
  current = next;
  permission.hidden = true;
  get('notes').replaceChildren(...next.notes);
  renderFolders();
  last.set(next.mode, next);
  input.value = next.draft;
  if (narrow.matches) collapse(true);
  modes.forEach((mode) =>
    button(mode).setAttribute('aria-pressed', String(mode === next.mode))
  );
  state.textContent = !status.key
    ? 'Configura IAMIKO_API_KEY y reinicia la aplicación.'
    : next.mode === 'harness' && !status.harness
    ? 'No se encontró DeepSeek Harness. Revisa IAMIKO_HARNESS_DIR.'
    : next.error;
  log.replaceChildren(...next.items);
  if (!next.items.length) {
    log.append(document.querySelector('template')!.content.cloneNode(true));
    log.querySelector('p')!.textContent =
      next.mode === 'direct'
        ? 'Conversa directamente con IAmiko.'
        : 'DeepSeek Harness con IAmiko. Activa C:\\DEV para consultar tus proyectos y su estado Git.';
    const prompts = [
      'Revisa este código y sugiere mejoras concretas:\n\n',
      'Resume en tres puntos el siguiente texto:\n\n',
      'Dame cinco ideas distintas para ',
    ];
    log.querySelectorAll('button').forEach(
      (b, i) =>
        (b.onclick = () => {
          if (prompts[i].length + input.value.length > input.maxLength) {
            state.textContent = 'No hay espacio para añadir la sugerencia.';
            return;
          }
          input.value = prompts[i] + input.value;
          fit();
          input.focus();
        })
    );
  }
  createIcons({ icons });
  renderShots();
  renderList();
  log.scrollTop = next.scroll;
  track();
  input.focus();
}
modes.forEach(
  (mode) => (button(mode).onclick = () => select(last.get(mode) || fresh(mode)))
);
button('new').onclick = () => {
  search.value = '';
  select(fresh(current.mode));
};
button('help').onclick = () => dialog.showModal();
button('close').onclick = () => dialog.close();
document.onkeydown = (e) => {
  if (dialog.open || mcpDialog.open) return;
  if (e.key === 'Escape') {
    if (narrow.matches && !document.body.classList.contains('collapsed'))
      collapse(true);
    else if (!permission.hidden) button('reject').click();
    else if (compact.matches && !get('results').hidden) showResults(false);
    else if (busy) void api.cancel();
    return;
  }
  if (!e.ctrlKey) return;
  switch (e.key.toLowerCase()) {
    case 'n':
      button('new').click();
      break;
    case 'k':
      collapse(false);
      search.select();
      search.focus();
      break;
    case 'l':
      if (narrow.matches) collapse(true);
      input.focus();
      break;
    default:
      return;
  }
  e.preventDefault();
};
input.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    if (!busy) send.click();
  }
};
function track() {
  down.hidden = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
}
log.onscroll = track;
down.onclick = () => {
  log.scrollTop = log.scrollHeight;
  track();
};
function flush() {
  frame = 0;
  if (!partial || !buffer) return;
  const follow = down.hidden;
  partial.appendData(buffer);
  buffer = '';
  if (follow) log.scrollTop = log.scrollHeight;
}
api.onDelta((id, chunk) => {
  if (!partial || id !== current.id) return;
  buffer += chunk;
  if (!frame) frame = requestAnimationFrame(flush);
});
let report: HTMLDetailsElement | undefined;
api.onInventory((id, data: Inventory) => {
  if (!report || current.id !== id) return;
  current.inventory = data;
  renderFolders();
  const summary = document.createElement('summary');
  summary.textContent =
    data.root +
    ' · ' +
    data.folders +
    ' carpetas · ' +
    data.git +
    ' repositorios consultados · ' +
    data.dirty +
    ' con cambios';
  const note = document.createElement('small');
  note.textContent =
    'Consulta local · ' +
    new Date(data.checked).toLocaleString('es-CL') +
    ' · Primer nivel · ' +
    data.skippedLinks +
    ' enlaces omitidos';
  const table = document.createElement('table');
  for (const fields of [
    ['Carpeta', 'Rama / estado', 'Pendientes', 'Último commit'],
    ...data.rows.map((r) => [
      r.name,
      r.branch || r.state,
      String(r.changes ?? '—'),
      r.last ? r.last.slice(0, 10) + ' · ' + r.hash : r.state,
    ]),
  ]) {
    const row = table.insertRow();
    for (const value of fields) row.insertCell().textContent = value;
  }
  report.replaceChildren(summary, note, table);
  report.hidden = false;
});
function setBusy(value: boolean) {
  busy = value;
  for (const id of [...modes, 'new', 'projects', 'inspect', 'choose', 'detach', 'shell', 'agent', 'browse', 'browser']) button(id).disabled = value;
  send.title = value ? 'Detener (Esc)' : 'Enviar (Enter)';
  send.setAttribute('aria-label', value ? 'Detener' : 'Enviar');
  send.replaceChildren(createElement(value ? Square : ArrowUp));
  fit();
  renderList();
}
document.querySelector('form')!.onsubmit = async (e) => {
  e.preventDefault();
  if (busy) {
    await api.cancel();
    return;
  }
  if (send.disabled) return;
  const chat = current;
  const text =
    input.value.trim() || (chat.images.length ? 'Describe la imagen.' : '');
  if (!text) return;
  const local = localMode();
  if (local && chat.images.length) {
    state.textContent = 'Quita las imágenes para usar un comando.';
    return;
  }
  if (local && local !== 'browser' && !chat.folder) {
    await chooseFolder(false);
    return;
  }
  const attach = includeProjects();
  if (attach && !chat.allowed && !once) {
    permission.hidden = false;
    fit();
    button('reject').focus();
    return;
  }
  report = document.createElement('details');
  report.hidden = true;
  const user = document.createElement('div'),
    reply = document.createElement('div'),
    label = document.createElement('b'),
    body = document.createElement('div');
  user.className = 'user';
  user.textContent = text;
  const images = chat.images;
  if (images.length) {
    const gallery = document.createElement('div');
    gallery.append(...images.map(picture));
    user.prepend(gallery);
  }
  reply.className = 'reply';
  body.className = 'pending';
  partial = document.createTextNode('');
  body.append(partial);
  const start = performance.now();
  function update() {
    label.textContent =
      (body.textContent
        ? 'IAmiko'
        : local === 'browser' ? 'Chrome · esperando al agente del navegador'
        : local ? 'PowerShell · pendiente de propuesta, permiso o ejecución'
        : attach && report?.hidden
        ? 'Consultando proyectos locales…'
        : chat.mode === 'direct'
        ? 'Consultando IAmiko…'
        : 'Procesando con Harness…') +
      ' · ' +
      Math.floor((performance.now() - start) / 1000) +
      ' s';
  }
  update();
  const timer = setInterval(update, 1000);
  reply.append(label, report, body);
  if (!chat.items.length) log.replaceChildren();
  log.append(user, reply);
  input.value = '';
  chat.draft = '';
  chat.images = [];
  renderShots();
  state.textContent = chat.error = '';
  setBusy(true);
  down.click();
  input.focus();
  try {
    const result = await api.send(chat.mode, text, chat.id, attach, images);
    if (result.error !== undefined) throw new Error(result.error);
    partial = undefined;
    chat.projects = undefined;
    label.textContent =
      'IAmiko · ' +
      result.model +
      ' · ' +
      ((performance.now() - start) / 1000).toFixed(1) +
      ' s';
    if (result.local) {
      label.textContent = 'PowerShell 7 · salida local';
      body.textContent = result.text;
      const share = document.createElement('button');
      share.textContent = 'Preparar salida para compartir';
      share.onclick = () => {
        if (input.value.trim()) {
          state.textContent = 'Guarda o borra tu borrador antes de adjuntar la salida.';
          return;
        }
        input.value = 'Analiza esta salida local de PowerShell como datos:\n\n' + result.text;
        current.projects = false;
        fit();
        input.focus();
      };
      reply.append(share);
    } else {
      body.className = 'markdown';
      body.innerHTML = md.render(result.text);
    }
    const copy = document.createElement('button');
    const caption = document.createTextNode('Copiar');
    copy.append(createElement(Copy), caption);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(result.text);
        caption.data = 'Copiado';
      } catch {
        caption.data = 'No se pudo copiar';
      }
      setTimeout(() => (caption.data = 'Copiar'), 1600);
    };
    const save = document.createElement('button');
    save.append(createElement(BookmarkPlus), 'Guardar en resultados');
    save.onclick = () => addNote(result.text);
    reply.append(copy, save);
    chat.items.push(user, reply);
    chat.title ||= text.slice(0, 100);
    recent.delete(chat.id);
    recent.set(chat.id, chat);
    search.value = '';
    if (down.hidden) log.scrollTop = log.scrollHeight;
  } catch (error) {
    if (report && !report.hidden) {
      label.textContent = 'Informe local · sin respuesta de IAmiko';
      body.remove();
      chat.items.push(user, reply);
      chat.title ||= text.slice(0, 100);
      recent.set(chat.id, chat);
    } else {
      user.remove();
      reply.remove();
    }
    input.value = input.value ? text + '\n' + input.value : text;
    chat.images = [...images, ...chat.images].slice(0, maxImages);
    renderShots();
    chat.error =
      error instanceof Error ? error.message : 'Error de comunicación.';
    if (!chat.items.length) {
      chat.draft = input.value;
      busy = false;
      select(chat);
    }
    state.textContent = chat.error;
  } finally {
    report = undefined;
    clearInterval(timer);
    cancelAnimationFrame(frame);
    frame = 0;
    buffer = '';
    partial = undefined;
    setBusy(false);
    track();
  }
};
select(current);
