import { contextBridge, ipcRenderer } from 'electron';

import type { Inventory } from '../inventory';
export type { Inventory };
const api = {
  listMcp: (): Promise<
    { servers: { name: string; state: string; tools?: number }[] | null } | { error: string }
  > => ipcRenderer.invoke('mcp-list'),
  folder: (id: string, clear = false): Promise<string | undefined> =>
    ipcRenderer.invoke('folder', id, clear),
  onInventory: (fn: (id: string, data: Inventory) => void) => {
    ipcRenderer.on('inventory', (_, id, data) => fn(id, data));
  },
  status: (): Promise<{ key: boolean; harness: boolean }> =>
    ipcRenderer.invoke('status'),
  forget: (id: string): Promise<void> => ipcRenderer.invoke('forget', id),
  onDelta: (fn: (id: string, chunk: string) => void) => {
    ipcRenderer.on('delta', (_, id, chunk) => fn(id, chunk));
  },
  cancel: (): Promise<void> => ipcRenderer.invoke('cancel'),
  send: (
    mode: string,
    text: string,
    id: string,
    includeProjects: boolean,
    images: string[] = []
  ): Promise<
    | { text: string; model: string; local?: boolean; error?: never }
    | { error: string; text?: never; model?: never }
  > => ipcRenderer.invoke('send', mode, text, id, includeProjects, images),
};
contextBridge.exposeInMainWorld('iamiko', api);
export type DesktopAPI = typeof api;
