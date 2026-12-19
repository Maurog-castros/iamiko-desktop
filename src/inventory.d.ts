export type Row = {
  name: string;
  state: string;
  branch?: string;
  changes?: number;
  last?: string;
  hash?: string;
  tracking?: string;
};
export type Inventory = {
  root: string;
  checked: string;
  folders: number;
  git: number;
  dirty: number;
  skippedLinks: number;
  rows: Row[];
};
