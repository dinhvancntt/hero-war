// All game data lives here: what can be built, in which order, what it costs, and the hero evolution tiers.
// Positions are world units: x = left/right, z = up(-)/down(+) on screen. The play area is x -8.4..8.4, z -12.6..12.5.

export type ItemType = 'fish' | 'steak' | 'sushi' | 'shrimp' | 'tempura' | 'cash';
export interface Vec2 { x: number; z: number }

export const ITEM_PRICE: Partial<Record<ItemType, number>> = { steak: 5, sushi: 15, tempura: 30 };
export const ITEM_ICON: Record<ItemType, string> = { fish: '🐟', steak: '🥩', sushi: '🍣', shrimp: '🦐', tempura: '🍤', cash: '💵' };
/** Height of one item when stacked. */
export const ITEM_HEIGHT: Record<ItemType, number> = { fish: 0.22, steak: 0.12, sushi: 0.18, shrimp: 0.15, tempura: 0.14, cash: 0.075 };

interface Base { id: string; name: string; icon: string; cost: number; requires: string[]; padPos?: Vec2 }
/** Machines can be upgraded (level 1..MAX_LEVEL) on a small pad at `upPos`. */
interface Upgradable { upPos: Vec2 }
export interface SourceDef extends Base, Upgradable {
  kind: 'source'; pos: Vec2; output: ItemType; interval: number; capacity: number; barrel?: boolean;
  /** 'pond' sources sit on land; their pickup zone is at `outPos`. */
  style?: 'dock' | 'pond'; outPos?: Vec2;
}
export interface ProcessorDef extends Base, Upgradable {
  kind: 'processor'; pos: Vec2; inPos: Vec2; outPos: Vec2; input: ItemType; output: ItemType;
  interval: number; capacity: number; style: 'cutter' | 'sushi' | 'fryer';
}
export interface CounterDef extends Base, Upgradable {
  kind: 'counter'; pos: Vec2; dropPos: Vec2; cashPos: Vec2; queuePos: Vec2; item: ItemType; accent: number;
}
/** A helper NPC that carries items from one station's output to another station's input. */
export interface WorkerDef extends Base { kind: 'worker'; from: string; to: string; color: number }
export interface AltarDef extends Base { kind: 'altar'; pos: Vec2; evolvePos: Vec2 }
/** Opens the land south of the fence (z 13..26). */
export interface LandDef extends Base { kind: 'land'; padPos: Vec2 }
export type BuildDef = SourceDef | ProcessorDef | CounterDef | WorkerDef | AltarDef | LandDef;
export type MachineDef = SourceDef | ProcessorDef | CounterDef;
export const isMachine = (d: BuildDef): d is MachineDef => d.kind === 'source' || d.kind === 'processor' || d.kind === 'counter';

// ------------------------------------------------------------------ machine levels
export const MAX_LEVEL = 5;
/** Work speed multiplier per level (index = level - 1). */
export const LEVEL_SPEED = [1, 1.5, 2, 2.6, 3.3];
/** Counter: price multiplier per level. */
export const LEVEL_PRICE = [1, 1.2, 1.4, 1.6, 1.9];
const LEVEL_COST = [1.2, 3, 6, 11];
/** Cost to go from `level` to `level + 1`. */
export function upgradeCost(def: MachineDef, level: number) {
  const base = Math.max(90, def.cost * 0.7);
  return Math.round((base * LEVEL_COST[level - 1]) / 10) * 10;
}

/** Map edges the hero can walk to (maxZ grows when the south land is bought). */
export const BOUNDS_BASE = { minX: -8.4, maxX: 8.4, minZ: -12.6, maxZ: 12.5 };
export const LAND_MAX_Z = 25.4;

/** Customers walk in along this lane (between the queues and the right fence). */
export const CUSTOMER_LANE_X = 7.4;
export const CUSTOMER_SPAWN_Z = 18;
/** Spawn point once the south land is open (customers walk in through it). */
export const CUSTOMER_SPAWN_Z_LAND = 30;
export const lane = { spawnZ: CUSTOMER_SPAWN_Z };

// ------------------------------------------------------------------ boosts / ads
/** Rewarded ad: income multiplier and how long it lasts. */
export const AD_BOOST = { mult: 2, seconds: 180 };
/** Offline earnings: fraction of the estimated per-second income, capped. */
export const OFFLINE = { maxHours: 2, minSeconds: 60, fraction: 0.5 };

// ------------------------------------------------------------------ difficulty
/** Customer patience (seconds once they reach their queue spot): base + per wanted item. */
export const PATIENCE = { base: 16, perItem: 4, refundPerItem: 2.5 };
/** Rush hour: every `every` seconds (±jitter) a wave of customers for `seconds`. */
export const RUSH = {
  firstAfter: 150, every: 170, jitter: 40, seconds: 30,
  spawnMult: 2.6, extraQueue: 2, extraLive: 8, patienceMult: 0.75, priceMult: 1.5,
  /** Needs this many things built before rushes start (gentle first minutes). */
  minBuilt: 4,
};
/** VIP order: big order, gold bubble, short timer, big pay. */
export const VIP = { chance: 0.1, minWant: 7, maxWant: 11, patience: 40, priceMult: 3, cooldown: 45, minLevelBuilds: 6 };

/**
 * Build order. Items with cost 0 exist from the start. Everything else shows up as an unlock pad
 * once all of its `requires` are built. Workers must come after the stations they reference.
 */
export const BUILDS: BuildDef[] = [
  { kind: 'source', id: 'dock1', name: 'Fishing Dock', icon: '🐟', cost: 0, requires: [], barrel: true,
    pos: { x: 3.5, z: -10.2 }, output: 'fish', interval: 1.0, capacity: 24, upPos: { x: 6.6, z: -9.6 } },
  { kind: 'processor', id: 'cutter1', name: 'Cutting Table', icon: '🔪', cost: 0, requires: [],
    pos: { x: -4.6, z: -9.8 }, inPos: { x: -1.9, z: -9.8 }, outPos: { x: -4.6, z: -7.3 },
    input: 'fish', output: 'steak', interval: 0.8, capacity: 30, style: 'cutter', upPos: { x: -7.4, z: -9.8 } },
  { kind: 'counter', id: 'counter1', name: 'Steak Stall', icon: '🥩', cost: 0, requires: [], accent: 0xe74c3c,
    pos: { x: 3.8, z: -2 }, dropPos: { x: 1.5, z: -2 }, cashPos: { x: 3.8, z: -4.6 }, queuePos: { x: 5.7, z: -2 }, item: 'steak',
    upPos: { x: 3.8, z: 0.5 } },

  { kind: 'altar', id: 'altar', name: 'Hero Altar', icon: '⭐', cost: 50, requires: [],
    pos: { x: -4.6, z: 9.6 }, evolvePos: { x: -1.6, z: 9.6 } },
  { kind: 'worker', id: 'worker_fish', name: 'Fish Carrier', icon: '👷', cost: 120, requires: [],
    padPos: { x: 1.2, z: -6.4 }, from: 'dock1', to: 'cutter1', color: 0xe67e22 },
  { kind: 'processor', id: 'cutter2', name: 'Cutting Table 2', icon: '🔪', cost: 160, requires: [],
    pos: { x: -4.6, z: -3.6 }, inPos: { x: -1.9, z: -3.6 }, outPos: { x: -4.6, z: -1.1 },
    input: 'fish', output: 'steak', interval: 0.8, capacity: 30, style: 'cutter', upPos: { x: -7.4, z: -3.6 } },
  { kind: 'worker', id: 'worker_steak', name: 'Steak Seller', icon: '👷', cost: 240, requires: ['worker_fish'],
    padPos: { x: 1.2, z: 0.9 }, from: 'cutter1', to: 'counter1', color: 0x16a085 },
  { kind: 'source', id: 'dock2', name: 'Fishing Dock 2', icon: '🐟', cost: 300, requires: ['cutter2'],
    pos: { x: 0.4, z: -11.2 }, output: 'fish', interval: 1.0, capacity: 24, upPos: { x: 0.4, z: -8.6 } },
  { kind: 'processor', id: 'sushi', name: 'Sushi Bar', icon: '🍣', cost: 380, requires: ['cutter2'],
    pos: { x: -4.6, z: 3.0 }, inPos: { x: -1.9, z: 3.0 }, outPos: { x: -4.6, z: 5.5 },
    input: 'steak', output: 'sushi', interval: 1.4, capacity: 30, style: 'sushi', upPos: { x: -7.4, z: 3.0 } },
  { kind: 'counter', id: 'counter2', name: 'Sushi Stall', icon: '🍣', cost: 450, requires: ['sushi'], accent: 0x8e44ad,
    pos: { x: 3.8, z: 5.6 }, dropPos: { x: 1.5, z: 5.6 }, cashPos: { x: 3.8, z: 3.2 }, queuePos: { x: 5.7, z: 5.6 }, item: 'sushi',
    upPos: { x: 3.8, z: 8.1 } },
  { kind: 'worker', id: 'worker_sushi', name: 'Sushi Prep', icon: '👷', cost: 600, requires: ['counter2'],
    padPos: { x: 1.2, z: 9.4 }, from: 'cutter2', to: 'sushi', color: 0x2980b9 },
  { kind: 'worker', id: 'worker_sell2', name: 'Sushi Seller', icon: '👷', cost: 800, requires: ['worker_sushi'],
    padPos: { x: 4.2, z: 10.4 }, from: 'sushi', to: 'counter2', color: 0xc0392b },
  { kind: 'worker', id: 'worker_fish2', name: 'Fish Carrier 2', icon: '👷', cost: 900, requires: ['worker_sushi', 'dock2'],
    padPos: { x: -1.4, z: -6.4 }, from: 'dock2', to: 'cutter2', color: 0xd35400 },

  // ---- south land: shrimp pond → fryer → tempura stall
  { kind: 'land', id: 'land2', name: 'New Land', icon: '🗺️', cost: 1500, requires: ['worker_sell2'],
    padPos: { x: 1.5, z: 12.0 } },
  { kind: 'source', id: 'pond', name: 'Shrimp Pond', icon: '🦐', cost: 400, requires: ['land2'], style: 'pond',
    pos: { x: -5.4, z: 22.6 }, outPos: { x: -2.2, z: 22.6 }, output: 'shrimp', interval: 1.1, capacity: 24,
    upPos: { x: -7.6, z: 19.4 } },
  { kind: 'processor', id: 'fryer', name: 'Tempura Fryer', icon: '🍳', cost: 700, requires: ['pond'],
    pos: { x: -4.6, z: 16.2 }, inPos: { x: -1.9, z: 16.2 }, outPos: { x: -4.6, z: 18.7 },
    input: 'shrimp', output: 'tempura', interval: 1.2, capacity: 30, style: 'fryer', upPos: { x: -7.4, z: 16.2 } },
  { kind: 'counter', id: 'counter3', name: 'Tempura Stall', icon: '🍤', cost: 900, requires: ['fryer'], accent: 0xf39c12,
    pos: { x: 3.8, z: 17.6 }, dropPos: { x: 1.5, z: 17.6 }, cashPos: { x: 3.8, z: 15.0 }, queuePos: { x: 5.7, z: 17.6 },
    item: 'tempura', upPos: { x: 3.8, z: 20.1 } },
  { kind: 'worker', id: 'worker_shrimp', name: 'Shrimp Carrier', icon: '👷', cost: 1200, requires: ['counter3'],
    padPos: { x: 0.6, z: 22.9 }, from: 'pond', to: 'fryer', color: 0xe84393 },
  { kind: 'worker', id: 'worker_tempura', name: 'Tempura Seller', icon: '👷', cost: 1600, requires: ['worker_shrimp'],
    padPos: { x: 0.6, z: 20.0 }, from: 'fryer', to: 'counter3', color: 0xf1c40f },
];

// Steeper price curve: each later build costs a bit more than its listed price
// (first items stay cheap, the last ones end up ~2.5x).
BUILDS.forEach((b, i) => {
  if (b.cost > 0) b.cost = Math.round((b.cost * (1 + i * 0.07)) / 10) * 10;
});

export interface HeroTier {
  name: string; cost: number; speed: number; capacity: number; income: number; scale: number;
  shirt: number; pants: number; hair: number; accent: number; extras: string[];
}

/** Hero evolution: each tier is bought at the Hero Altar. Higher tiers move faster, carry more and earn more per sale. */
export const HERO_TIERS: HeroTier[] = [
  { name: 'Rookie', cost: 0, speed: 5.2, capacity: 6, income: 1, scale: 1,
    shirt: 0x2f7bff, pants: 0x1d3f8f, hair: 0x2a5bff, accent: 0xffffff, extras: [] },
  { name: 'Warrior', cost: 200, speed: 5.8, capacity: 9, income: 1.15, scale: 1.08,
    shirt: 0x27ae60, pants: 0x1e5631, hair: 0x2a5bff, accent: 0xe74c3c, extras: ['helmet'] },
  { name: 'Knight', cost: 750, speed: 6.4, capacity: 13, income: 1.3, scale: 1.16,
    shirt: 0x8e44ad, pants: 0x3b1d52, hair: 0x6c3483, accent: 0xc0392b, extras: ['helmet', 'cape'] },
  { name: 'Champion', cost: 2200, speed: 7.0, capacity: 18, income: 1.5, scale: 1.24,
    shirt: 0xd35400, pants: 0x5d2a06, hair: 0xc0392b, accent: 0x2c3e50, extras: ['helmet', 'cape', 'sword'] },
  { name: 'Legend', cost: 5500, speed: 7.8, capacity: 26, income: 1.8, scale: 1.32,
    shirt: 0xf1c40f, pants: 0x7d6608, hair: 0xffffff, accent: 0x8e44ad, extras: ['crown', 'cape', 'wings', 'aura', 'sword'] },
  { name: 'Mythic', cost: 13000, speed: 8.6, capacity: 36, income: 2.2, scale: 1.4,
    shirt: 0x1abc9c, pants: 0x0e6655, hair: 0xf1c40f, accent: 0xe74c3c, extras: ['crown', 'cape', 'wings', 'aura', 'sword'] },
];
