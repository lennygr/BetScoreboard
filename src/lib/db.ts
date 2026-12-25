import { openDB } from 'idb';
import { DEFAULT_SETTINGS, type Movimento, type Settings } from './types';

const db = () =>
  openDB('scoreboard', 1, {
    upgrade(d) {
      d.createObjectStore('movimenti', { keyPath: 'id' });
      d.createObjectStore('kv');
    },
  });

export async function load(): Promise<{ movs: Movimento[]; settings: Settings }> {
  const d = await db();
  const [movs, s] = await Promise.all([d.getAll('movimenti'), d.get('kv', 'settings')]);
  navigator.storage?.persist?.().catch(() => undefined);
  return { movs, settings: { ...DEFAULT_SETTINGS, ...s } };
}
export async function putMovs(list: Movimento[]): Promise<void> {
  const tx = (await db()).transaction('movimenti', 'readwrite');
  for (const m of list) void tx.store.put(m);
  await tx.done;
}
export async function delMov(id: string): Promise<void> {
  await (await db()).delete('movimenti', id);
}
export async function putSettings(s: Settings): Promise<void> {
  await (await db()).put('kv', s, 'settings');
}
export async function replaceAll(movs: Movimento[], s: Settings): Promise<void> {
  const tx = (await db()).transaction(['movimenti', 'kv'], 'readwrite');
  void tx.objectStore('movimenti').clear();
  for (const m of movs) void tx.objectStore('movimenti').put(m);
  void tx.objectStore('kv').put(s, 'settings');
  await tx.done;
}
