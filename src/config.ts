// All game data lives here: what can be built, in which order, what it costs, and the hero evolution tiers.
// Positions are world units: x = left/right, z = up(-)/down(+) on screen. The play area is x -8.4..8.4, z -12.6..12.5.

export type ItemType = 'fish' | 'steak' | 'sushi' | 'cash';
export interface Vec2 { x: number; z: number }

export const ITEM_PRICE: Partial<Record<ItemType, number>> = { steak: 5, sushi: 15 };
export const ITEM_ICON: Record<ItemType, string> = { fish: '🐟', steak: '🥩', sushi: '🍣', cash: '💵' };
/** Height of one item when stacked. */
export const ITEM_HEIGHT: Record<ItemType, number> = { fish: 0.22, steak: 0.12, sushi: 0.18, cash: 0.075 };

interface Base { id: string; name: string; icon: string; cost: number; requires: string[]; padPos?: Vec2 }
export interface SourceDef extends Base {
  kind: 'source'; pos: Vec2; output: ItemType; interval: number; capacity: number; barrel?: boolean;
}
export interface ProcessorDef extends Base {
  kind: 'processor'; pos: Vec2; inPos: Vec2; outPos: Vec2; input: ItemType; output: ItemType;
  interval: number; capacity: number; style: 'cutter' | 'sushi';
}
export interface CounterDef extends Base {
  kind: 'counter'; pos: Vec2; dropPos: Vec2; cashPos: Vec2; queuePos: Vec2; item: ItemType; accent: number;
}
/** A helper NPC that carries items from one station's output to another station's input. */
export interface WorkerDef extends Base { kind: 'worker'; from: string; to: string; color: number }
export interface AltarDef extends Base { kind: 'altar'; pos: Vec2; evolvePos: Vec2 }
export type BuildDef = SourceDef | ProcessorDef | CounterDef | WorkerDef | AltarDef;

/** Customers walk in along this lane (between the queues and the right fence). */
export const CUSTOMER_LANE_X = 7.4;
export const CUSTOMER_SPAWN_Z = 18;

/**
 * Build order. Items with cost 0 exist from the start. Everything else shows up as an unlock pad
 * once all of its `requires` are built. Workers must come after the stations they reference.
 */
export const BUILDS: BuildDef[] = [
  { kind: 'source', id: 'dock1', name: 'Fishing Dock', icon: '🐟', cost: 0, requires: [], barrel: true,
    pos: { x: 3.5, z: -10.2 }, output: 'fish', interval: 1.0, capacity: 24 },
  { kind: 'processor', id: 'cutter1', name: 'Cutting Table', icon: '🔪', cost: 0, requires: [],
    pos: { x: -4.6, z: -9.8 }, inPos: { x: -1.9, z: -9.8 }, outPos: { x: -4.6, z: -7.3 },
    input: 'fish', output: 'steak', interval: 0.8, capacity: 30, style: 'cutter' },
  { kind: 'counter', id: 'counter1', name: 'Steak Stall', icon: '🥩', cost: 0, requires: [], accent: 0xe74c3c,
    pos: { x: 3.8, z: -2 }, dropPos: { x: 1.5, z: -2 }, cashPos: { x: 3.8, z: -4.6 }, queuePos: { x: 5.7, z: -2 }, item: 'steak' },

  { kind: 'altar', id: 'altar', name: 'Hero Altar', icon: '⭐', cost: 50, requires: [],
    pos: { x: -4.6, z: 9.6 }, evolvePos: { x: -1.6, z: 9.6 } },
  { kind: 'worker', id: 'worker_fish', name: 'Fish Carrier', icon: '👷', cost: 120, requires: [],
    padPos: { x: 1.2, z: -6.4 }, from: 'dock1', to: 'cutter1', color: 0xe67e22 },
  { kind: 'processor', id: 'cutter2', name: 'Cutting Table 2', icon: '🔪', cost: 160, requires: [],
    pos: { x: -4.6, z: -3.6 }, inPos: { x: -1.9, z: -3.6 }, outPos: { x: -4.6, z: -1.1 },
    input: 'fish', output: 'steak', interval: 0.8, capacity: 30, style: 'cutter' },
  { kind: 'worker', id: 'worker_steak', name: 'Steak Seller', icon: '👷', cost: 240, requires: ['worker_fish'],
    padPos: { x: 1.2, z: 0.9 }, from: 'cutter1', to: 'counter1', color: 0x16a085 },
  { kind: 'source', id: 'dock2', name: 'Fishing Dock 2', icon: '🐟', cost: 300, requires: ['cutter2'],
    pos: { x: 0.4, z: -11.2 }, output: 'fish', interval: 1.0, capacity: 24 },
  { kind: 'processor', id: 'sushi', name: 'Sushi Bar', icon: '🍣', cost: 380, requires: ['cutter2'],
    pos: { x: -4.6, z: 3.0 }, inPos: { x: -1.9, z: 3.0 }, outPos: { x: -4.6, z: 5.5 },
    input: 'steak', output: 'sushi', interval: 1.4, capacity: 30, style: 'sushi' },
  { kind: 'counter', id: 'counter2', name: 'Sushi Stall', icon: '🍣', cost: 450, requires: ['sushi'], accent: 0x8e44ad,
    pos: { x: 3.8, z: 5.6 }, dropPos: { x: 1.5, z: 5.6 }, cashPos: { x: 3.8, z: 3.2 }, queuePos: { x: 5.7, z: 5.6 }, item: 'sushi' },
  { kind: 'worker', id: 'worker_sushi', name: 'Sushi Prep', icon: '👷', cost: 600, requires: ['counter2'],
    padPos: { x: 1.2, z: 9.4 }, from: 'cutter2', to: 'sushi', color: 0x2980b9 },
  { kind: 'worker', id: 'worker_sell2', name: 'Sushi Seller', icon: '👷', cost: 800, requires: ['worker_sushi'],
    padPos: { x: 4.2, z: 10.4 }, from: 'sushi', to: 'counter2', color: 0xc0392b },
  { kind: 'worker', id: 'worker_fish2', name: 'Fish Carrier 2', icon: '👷', cost: 900, requires: ['worker_sushi', 'dock2'],
    padPos: { x: -1.4, z: -6.4 }, from: 'dock2', to: 'cutter2', color: 0xd35400 },
];

export interface HeroTier {
  name: string; cost: number; speed: number; capacity: number; income: number; scale: number;
  shirt: number; pants: number; hair: number; accent: number; extras: string[];
}

/** Hero evolution: each tier is bought at the Hero Altar. Higher tiers move faster, carry more and earn more per sale. */
export const HERO_TIERS: HeroTier[] = [
  { name: 'Rookie', cost: 0, speed: 5.2, capacity: 6, income: 1, scale: 1,
    shirt: 0x2f7bff, pants: 0x1d3f8f, hair: 0x2a5bff, accent: 0xffffff, extras: [] },
  { name: 'Warrior', cost: 150, speed: 5.8, capacity: 9, income: 1.15, scale: 1.08,
    shirt: 0x27ae60, pants: 0x1e5631, hair: 0x2a5bff, accent: 0xe74c3c, extras: ['helmet'] },
  { name: 'Knight', cost: 450, speed: 6.4, capacity: 13, income: 1.3, scale: 1.16,
    shirt: 0x8e44ad, pants: 0x3b1d52, hair: 0x6c3483, accent: 0xc0392b, extras: ['helmet', 'cape'] },
  { name: 'Champion', cost: 1100, speed: 7.0, capacity: 18, income: 1.5, scale: 1.24,
    shirt: 0xd35400, pants: 0x5d2a06, hair: 0xc0392b, accent: 0x2c3e50, extras: ['helmet', 'cape', 'sword'] },
  { name: 'Legend', cost: 2600, speed: 7.8, capacity: 26, income: 1.8, scale: 1.32,
    shirt: 0xf1c40f, pants: 0x7d6608, hair: 0xffffff, accent: 0x8e44ad, extras: ['crown', 'cape', 'wings', 'aura', 'sword'] },
];
