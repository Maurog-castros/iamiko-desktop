import { contextBridge, ipcRenderer } from 'electron';

const api = {
  status: (): Promise<{ key: boolean; harness: boolean }> =>
    ipcRenderer.invoke('status'),
  reset: (): Promise<void> => ipcRenderer.invoke('reset'),
  cancel: (): Promise<void> => ipcRenderer.invoke('cancel'),
  send: (
    mode: string,
    text: string
  ): Promise<
    | { text: string; model: string; error?: never }
    | { error: string; text?: never; model?: never }
  > => ipcRenderer.invoke('send', mode, text),
};
contextBridge.exposeInMainWorld('iamiko', api);
export type DesktopAPI = typeof api;
