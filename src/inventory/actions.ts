import type * as THREE from 'three';

export interface ActionDef { id: string; name: string; key: string }
export interface ModelEntry { id: string; name: string; category: string; file: string; actions?: Record<string, string> }
export interface Manifest {
  models: ModelEntry[];
  animations: { id: string; file: string; hips: number }[];
  actions?: ActionDef[]; // custom actions
}

const def = (id: string, name: string, key = ''): ActionDef => ({ id, name, key });
const DEFAULTS = [
  def('idle', 'Idle'), def('walk', 'Walk'), def('run', 'Sprint', 'ShiftLeft'), def('jump', 'Jump', 'Space'),
  def('attack', 'Attack', 'KeyF'), def('block', 'Block (hold)', 'KeyQ'), def('meditate', 'Meditate', 'KeyC'),
  def('death', 'Death', 'KeyK'), def('door', 'Door open/close', 'KeyE')
];
const PLAYER_CLIPS: Record<string, string> = {
  idle: 'Idle', walk: 'Slow_Run', run: 'Run', jump: 'Jump', attack: 'Attack',
  block: 'Block', meditate: 'Meditate', death: 'Death', door: 'door'
};
const STORE = 'donghua-keys';

export const sharedClips = new Map<string, THREE.AnimationClip>();
export const actionList = (m: Manifest): ActionDef[] => [...DEFAULTS, ...(m.actions ?? [])];
export const clipsFor = (model: ModelEntry): Record<string, string> =>
  model.actions ?? (model.category === 'player' ? { ...PLAYER_CLIPS } : {});

export function savedKeys(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(STORE) ?? '{}'); } catch { return {}; }
}
export const keyFor = (a: ActionDef): string => savedKeys()[a.id] ?? a.key;
export function setKey(id: string, code: string): void {
  try { localStorage.setItem(STORE, JSON.stringify({ ...savedKeys(), [id]: code })); } catch { /* storage blocked */ }
}

let pending: Promise<Manifest> | undefined;
export const loadManifest = (): Promise<Manifest> =>
  (pending ??= fetch(`${import.meta.env.BASE_URL}assets/inventory.json`, { cache: 'no-store' }).then((r) => r.json()));