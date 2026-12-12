export type ModuleId = 'huffman' | 'hamming' | 'fano' | 'sql';
export type Progress = { solved: Record<string, ModuleId>; last: ModuleId; theme: 'light' | 'dark' };
const key = 'codelab.v1';
export const modules: ModuleId[] = ['huffman', 'hamming', 'fano', 'sql'];
export const defaults: Progress = { solved: {}, last: 'huffman', theme: 'light' };

export function restore(storage: Pick<Storage, 'getItem'>): Progress {
  try {
    const saved = JSON.parse(storage.getItem(key) ?? 'null');
    if (!saved || typeof saved !== 'object') return defaults;
    return {
      solved: Object.fromEntries(Object.entries(saved.solved ?? {}).filter(([, value]) => modules.includes(value as ModuleId))) as Progress['solved'],
      last: modules.includes(saved.last) ? saved.last : 'huffman',
      theme: saved.theme === 'dark' ? 'dark' : 'light'
    };
  } catch { return defaults; }
}

export function save(storage: Pick<Storage, 'setItem'>, value: Progress) {
  try { storage.setItem(key, JSON.stringify(value)); } catch { /* Continue without persistence. */ }
}

export function seeded(seed: string) {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.codePointAt(0)!, 16777619);
  return (upper: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * upper);
  };
}
