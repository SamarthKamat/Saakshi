import type { TaskPack } from '../engine/types';
import smartMeter from './smart-meter.json';
import rooftopSolar from './rooftop-solar.json';

export const PACKS: TaskPack[] = [smartMeter as unknown as TaskPack, rooftopSolar as unknown as TaskPack];
export const packById = (id: string) => PACKS.find((p) => p.id === id);
