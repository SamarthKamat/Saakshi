import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { TaskPack } from '../src/engine/types';
import { PACKS } from '../src/taskpacks';
import type { PhotoFn } from '../src/demo/runner';
import { loadImage, prepare } from '../src/vision/node';
import { readOnDevice } from '../src/vision/ondevice';

export const FIXTURES = fileURLToPath(new URL('../public/fixtures/', import.meta.url));
export const manifest: Record<string, { req: string; truth: Record<string, string | number>; note: string }> = JSON.parse(readFileSync(FIXTURES + 'manifest.json', 'utf8'));

export const pack = (id: string): TaskPack => {
  const p = PACKS.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};

const cache = new Map<string, ReturnType<typeof prepare>>();
export function fixture(name: string) {
  let c = cache.get(name);
  if (!c) { c = prepare(loadImage(FIXTURES + name)); cache.set(name, c); }
  return c;
}

export const nodePhoto = (pk: TaskPack): PhotoFn => async (name, req) => {
  const f = fixture(name);
  return { sha256: f.sha256, dhash: f.dhash, quality: f.quality, read: () => readOnDevice(f.gray, req, pk) };
};
