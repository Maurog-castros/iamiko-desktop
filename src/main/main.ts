import { app, BrowserWindow, ipcMain } from 'electron';
import { join, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { complete, Message } from './iamiko';
import { harness } from './harness';

const root =
  process.env.IAMIKO_HARNESS_DIR ||
  resolve(__dirname, '../../../DeepseekHarness');
const ready = () =>
  existsSync(join(root, 'apps/cli/src/bin.ts')) &&
  existsSync(join(root, 'node_modules/tsx'));
let active: AbortController | undefined;
let session: string | undefined;
let history: Message[] = [];

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1080,
    height: 790,
    minWidth: 500,
    minHeight: 500,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('did-start-loading', () => {
    active?.abort();
    session = undefined;
    history = [];
  });
  win.on('closed', () => active?.abort());
  ipcMain.handle('status', () => ({
    key: Boolean(process.env.IAMIKO_API_KEY?.trim()),
    harness: ready(),
  }));
  ipcMain.handle('cancel', () => active?.abort());
  ipcMain.handle('reset', () => {
    if (!active) {
      session = undefined;
      history = [];
    }
  });
  ipcMain.handle('send', async (event, mode, prompt) => {
    if (
      event.senderFrame !== win.webContents.mainFrame ||
      active ||
      typeof prompt !== 'string' ||
      !prompt.trim() ||
      prompt.length > 16000 ||
      !['direct', 'harness'].includes(mode)
    )
      return { error: 'Solicitud inválida o en curso.' };
    const controller = (active = new AbortController());
    const timer = setTimeout(() => controller.abort('timeout'), 120000);
    try {
      if (mode === 'harness') {
        if (!ready())
          throw new Error(
            'Revisa IAMIKO_HARNESS_DIR e instala las dependencias con pnpm install.'
          );
        const result = await harness(
          root,
          join(app.getPath('userData'), 'dsh'),
          prompt,
          session,
          controller.signal
        );
        controller.signal.throwIfAborted();
        session = result.session;
        return { text: result.text, model: result.model };
      }
      const messages: Message[] = [
        ...history,
        { role: 'user', content: prompt },
      ];
      const result = await complete(messages, controller.signal);
      controller.signal.throwIfAborted();
      history = [...messages, { role: 'assistant', content: result.text }];
      return { text: result.text, model: result.model };
    } catch (error) {
      if (controller.signal.aborted)
        return {
          error:
            controller.signal.reason === 'timeout'
              ? 'Se agotó el tiempo de espera.'
              : 'Solicitud detenida.',
        };
      return {
        error:
          error instanceof Error
            ? error.message
            : 'No se pudo completar la solicitud.',
      };
    } finally {
      clearTimeout(timer);
      active = undefined;
    }
  });
  void win.loadFile(join(__dirname, '../renderer/index.html'));
});
app.on('window-all-closed', () => app.quit());
