// A task pack edited in the studio, kept on this device so "Try this pack" survives a reload.
import { packOk } from '../engine/packs';
import type { TaskPack } from '../engine/types';

const KEY = 'saakshi.studio.v1';

export function getStudioPack(): TaskPack | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as TaskPack;
    return packOk(p) ? p : null;
  } catch {
    return null;
  }
}

export function getStudioDraft(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(KEY + '.draft');
}

export function setStudioDraft(text: string) {
  if (typeof localStorage !== 'undefined') localStorage.setItem(KEY + '.draft', text);
}

export function setStudioPack(p: TaskPack) {
  if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(p));
}
