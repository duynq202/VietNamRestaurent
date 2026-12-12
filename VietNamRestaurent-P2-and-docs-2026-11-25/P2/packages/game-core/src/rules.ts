import type { BalanceConfig, FurnitureConfig, DishConfig } from './types';

export class RuleError extends Error {
  constructor(public readonly code: string, message: string) { super(message); this.name = 'RuleError'; }
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** C-01: multiplier = base + perStar * (R - 1), R clamped to [min,max]. */
export function ratingMultiplier(cfg: BalanceConfig, rating: number): number {
  const r = clamp(rating, cfg.rating.minStars, cfg.rating.maxStars);
  return cfg.rating.base + cfg.rating.perStar * (r - cfg.rating.minStars);
}

/** Star for a delivered dish by waiting time (arrival -> delivery). Over the deadline = walk-out. */
export function starFromWait(cfg: BalanceConfig, waitSeconds: number): number {
  if (waitSeconds > cfg.rating.deadlineSeconds) return cfg.rating.walkoutStars;
  for (const t of cfg.rating.thresholds) if (waitSeconds <= t.maxWaitSeconds) return t.stars;
  return cfg.rating.walkoutStars;
}

export function smoothRating(cfg: BalanceConfig, current: number, review: number): number {
  return cfg.rating.smoothingOld * current + cfg.rating.smoothingNew * review;
}

/** Probability that a passer-by wants to enter (20% at 3 stars, scaled by the rating multiplier). */
export function interestProbability(cfg: BalanceConfig, rating: number): number {
  return clamp(cfg.traffic.interestAtThreeStars * ratingMultiplier(cfg, rating), 0, 1);
}

export function pedsPerMin(cfg: BalanceConfig, level: number): number {
  const b = cfg.traffic.bands.find((x) => level >= x.fromLevel && level <= x.toLevel);
  if (!b) throw new RuleError('NO_TRAFFIC_BAND', `no traffic band for level ${level}`);
  return b.pedsPerMin;
}

/** C-05: XP is kept as integer "base-Xu points" (1 XP = pointsPerXp points). */
export function pointsForSale(dishPrice: number): number { return dishPrice; }

export function xpToAdvance(cfg: BalanceConfig, level: number): number {
  return Math.ceil(cfg.xp.coefficient * Math.pow(level, cfg.xp.exponent));
}

/** Base-Xu points needed to REACH `level` from level 1. */
export function pointsToReach(cfg: BalanceConfig, level: number): number {
  let xp = 0;
  for (let k = 1; k < level; k++) xp += xpToAdvance(cfg, k);
  return xp * cfg.xp.pointsPerXp;
}

export function levelFromPoints(cfg: BalanceConfig, points: number): number {
  let level = 1;
  while (level < cfg.xp.maxLevel && points >= pointsToReach(cfg, level + 1)) level++;
  return level;
}

/** Income of one sold dish: sale price x (1 + total income buff, capped). No production cost. */
export function saleIncome(cfg: BalanceConfig, dishPrice: number, incomeBuff = 0): number {
  const buff = clamp(incomeBuff, 0, cfg.economy.maxIncomeBuff);
  return Math.round(dishPrice * (1 + buff));
}

export type UpgradeKind = 'kitchen' | 'service';

function growthRate(cfg: BalanceConfig, level: number): number {
  const step = cfg.upgrades.growth.find((g) => level <= g.upToLevel);
  return step ? step.rate : cfg.upgrades.growth[cfg.upgrades.growth.length - 1].rate;
}

/**
 * Cost to reach `toLevel` (2..maxLevel). cost(2)=level2Cost; each later level multiplies the previous
 * UNROUNDED cost by (1+rate). ASSUMPTION: rounded to the nearest integer at the end (rounding is not in the spec).
 */
export function upgradeCost(cfg: BalanceConfig, kind: UpgradeKind, toLevel: number): number {
  if (toLevel < 2 || toLevel > cfg.upgrades.maxLevel) throw new RuleError('BAD_LEVEL', `upgrade level ${toLevel} out of range`);
  let c = cfg.upgrades[kind].level2Cost;
  for (let l = 3; l <= toLevel; l++) c *= 1 + growthRate(cfg, l);
  return Math.round(c);
}

export function cumulativeUpgradeCost(cfg: BalanceConfig, kind: UpgradeKind, toLevel = cfg.upgrades.maxLevel): number {
  let total = 0;
  for (let l = 2; l <= toLevel; l++) total += upgradeCost(cfg, kind, l);
  return total;
}

/** Linear capacity multiplier at `level` (provisional +2%/level). */
export function capacityMultiplier(cfg: BalanceConfig, level: number): number {
  return 1 + cfg.upgrades.capacityPerLevel * (level - 1);
}

export function expansionAt(cfg: BalanceConfig, size: number) {
  const idx = cfg.expansions.findIndex((e) => e.size === size);
  if (idx < 0) throw new RuleError('BAD_SIZE', `size ${size} is not in the expansion table`);
  return { current: cfg.expansions[idx], next: cfg.expansions[idx + 1] ?? null };
}

export function staffCap(cfg: BalanceConfig, level: number): number {
  let cap = cfg.staffCaps[0]?.cap ?? 0;
  for (const s of cfg.staffCaps) if (level >= s.level) cap = s.cap;
  return cap;
}

export function findFurniture(cfg: BalanceConfig, id: string): FurnitureConfig {
  const m = cfg.furniture.find((x) => x.id === id);
  if (!m) throw new RuleError('UNKNOWN_FURNITURE', `unknown furniture model ${id}`);
  return m;
}
export function findDish(cfg: BalanceConfig, id: string): DishConfig {
  const d = cfg.dishes.find((x) => x.id === id);
  if (!d) throw new RuleError('UNKNOWN_DISH', `unknown dish ${id}`);
  return d;
}

/** Furniture purchase price. The first cashier counter is free (already in the starter kit); later ones cost cashier.extraPrice. */
export function furniturePurchasePrice(cfg: BalanceConfig, modelId: string, ownedCashiers: number): number {
  const m = findFurniture(cfg, modelId);
  if (!m.buyable) throw new RuleError('NOT_BUYABLE', `${modelId} is not buyable`);
  if (m.kind === 'cashier') return ownedCashiers >= 1 ? cfg.cashier.extraPrice : 0;
  return m.price;
}

/** E-47A.3: refund = floor(fraction x price actually paid for THIS item instance); starter items paid 0. */
export function sellRefund(cfg: BalanceConfig, pricePaid: number): number {
  return Math.floor(pricePaid * cfg.economy.sellRefundFraction);
}

export function doorPurchasePrice(cfg: BalanceConfig, ownedDoors: number): number {
  if (ownedDoors >= cfg.doors.max) throw new RuleError('DOOR_LIMIT', `at most ${cfg.doors.max} doors`);
  return cfg.doors.extraPrice;
}
