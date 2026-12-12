import type { BalanceConfig } from './types';
import { cumulativeUpgradeCost, pedsPerMin, pointsToReach, upgradeCost, xpToAdvance } from './rules';

export interface LevelRow { level: number; xpToAdvance: number; xpToReach: number; baseXuToReach: number; pedsPerMin: number }

/** Per-level table shown in the Admin Panel "impact preview". */
export function levelTable(cfg: BalanceConfig): LevelRow[] {
  const rows: LevelRow[] = [];
  for (let l = 1; l <= cfg.xp.maxLevel; l++) {
    const pts = pointsToReach(cfg, l);
    rows.push({ level: l, xpToAdvance: l < cfg.xp.maxLevel ? xpToAdvance(cfg, l) : 0,
      xpToReach: pts / cfg.xp.pointsPerXp, baseXuToReach: pts, pedsPerMin: pedsPerMin(cfg, l) });
  }
  return rows;
}

export interface EconomySummary {
  averageDishPrice: number;
  lifetimeBaseIncomeToMaxLevel: number;
  upgrades: { kitchenTotal: number; serviceTotal: number; total: number; kitchenLastStep: number; ratioToLifetimeIncome: number };
  expansionTotal: number;
  /** Implied base Xu/min and customers/min per pacing band (informational targets from the config). */
  pacing: { toLevel: number; cumulativeHours: number; baseXuPerMin: number; customersPerMin: number }[];
}

export function economySummary(cfg: BalanceConfig): EconomySummary {
  const avg = cfg.dishes.reduce((s, d) => s + d.price, 0) / cfg.dishes.length;
  const lifetime = pointsToReach(cfg, cfg.xp.maxLevel);
  const kitchenTotal = cumulativeUpgradeCost(cfg, 'kitchen');
  const serviceTotal = cumulativeUpgradeCost(cfg, 'service');
  const pacing: EconomySummary['pacing'] = [];
  let prevLevel = 1, prevHours = 0;
  for (const p of cfg.pacingTargets) {
    const xu = pointsToReach(cfg, p.level) - pointsToReach(cfg, prevLevel);
    const minutes = (p.cumulativeHours - prevHours) * 60;
    const rate = minutes > 0 ? xu / minutes : 0;
    pacing.push({ toLevel: p.level, cumulativeHours: p.cumulativeHours, baseXuPerMin: rate, customersPerMin: rate / avg });
    prevLevel = p.level; prevHours = p.cumulativeHours;
  }
  return {
    averageDishPrice: avg,
    lifetimeBaseIncomeToMaxLevel: lifetime,
    upgrades: { kitchenTotal, serviceTotal, total: kitchenTotal + serviceTotal,
      kitchenLastStep: upgradeCost(cfg, 'kitchen', cfg.upgrades.maxLevel),
      ratioToLifetimeIncome: (kitchenTotal + serviceTotal) / lifetime },
    expansionTotal: cfg.expansions.reduce((s, e) => s + e.cost, 0),
    pacing,
  };
}

export interface DiffEntry { path: string; before: unknown; after: unknown; kind: 'added' | 'removed' | 'changed' }

/** Structural diff of two configs; arrays of objects with an `id` are matched by id, others by index. */
export function diffConfigs(a: unknown, b: unknown, path = '$', out: DiffEntry[] = []): DiffEntry[] {
  if (Array.isArray(a) && Array.isArray(b)) {
    const keyed = (arr: unknown[]) => arr.every((x) => x && typeof x === 'object' && 'id' in (x as object));
    if (keyed(a) && keyed(b)) {
      const ma = new Map(a.map((x: any) => [x.id, x])), mb = new Map(b.map((x: any) => [x.id, x]));
      for (const [id, v] of ma) { if (!mb.has(id)) out.push({ path: `${path}[id=${id}]`, before: v, after: undefined, kind: 'removed' }); else diffConfigs(v, mb.get(id), `${path}[id=${id}]`, out); }
      for (const [id, v] of mb) if (!ma.has(id)) out.push({ path: `${path}[id=${id}]`, before: undefined, after: v, kind: 'added' });
    } else {
      const n = Math.max(a.length, b.length);
      for (let i = 0; i < n; i++) {
        if (i >= a.length) out.push({ path: `${path}[${i}]`, before: undefined, after: b[i], kind: 'added' });
        else if (i >= b.length) out.push({ path: `${path}[${i}]`, before: a[i], after: undefined, kind: 'removed' });
        else diffConfigs(a[i], b[i], `${path}[${i}]`, out);
      }
    }
    return out;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
    for (const k of [...keys].sort()) {
      const av = (a as any)[k], bv = (b as any)[k];
      if (!(k in (a as object))) out.push({ path: `${path}.${k}`, before: undefined, after: bv, kind: 'added' });
      else if (!(k in (b as object))) out.push({ path: `${path}.${k}`, before: av, after: undefined, kind: 'removed' });
      else diffConfigs(av, bv, `${path}.${k}`, out);
    }
    return out;
  }
  if (a !== b) out.push({ path, before: a, after: b, kind: 'changed' });
  return out;
}
