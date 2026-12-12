import type { BalanceConfig } from './types';

const KINDS = ['table', 'chair', 'kitchen', 'cashier', 'toilet', 'partition', 'floor_decor', 'wall_decor'];
const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export interface ValidationIssue { path: string; message: string }

/** Structural + invariant validation. Used by the Admin Panel before a draft can be submitted. */
export function validateBalanceConfig(input: unknown): { ok: boolean; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  const bad = (path: string, message: string) => issues.push({ path, message });
  if (typeof input !== 'object' || input === null) return { ok: false, issues: [{ path: '$', message: 'config must be an object' }] };
  const c = input as Partial<BalanceConfig> & Record<string, any>;
  if (c.schemaVersion !== 1) bad('schemaVersion', 'must be 1');
  if (typeof c.label !== 'string' || !c.label.trim()) bad('label', 'required');

  const r = c.rating;
  if (!r) bad('rating', 'required'); else {
    for (const k of ['base', 'perStar', 'smoothingOld', 'smoothingNew', 'startingRating'] as const) if (!isNum(r[k])) bad(`rating.${k}`, 'must be a number');
    if (isNum(r.base) && r.base <= 0) bad('rating.base', 'must be > 0');
    if (isNum(r.smoothingOld) && isNum(r.smoothingNew) && Math.abs(r.smoothingOld + r.smoothingNew - 1) > 1e-9) bad('rating.smoothing', 'smoothingOld + smoothingNew must equal 1');
    if (!isInt(r.deadlineSeconds) || r.deadlineSeconds <= 0) bad('rating.deadlineSeconds', 'must be a positive integer');
    if (!Array.isArray(r.thresholds) || r.thresholds.length === 0) bad('rating.thresholds', 'must be a non-empty array');
    else {
      let prev = -Infinity;
      r.thresholds.forEach((t, i) => {
        if (!isNum(t.maxWaitSeconds) || t.maxWaitSeconds <= prev) bad(`rating.thresholds[${i}]`, 'maxWaitSeconds must be strictly ascending');
        else prev = t.maxWaitSeconds;
        if (!isInt(t.stars) || t.stars < 1 || t.stars > 5) bad(`rating.thresholds[${i}].stars`, 'stars must be 1..5');
      });
      if (isNum(r.deadlineSeconds) && prev > r.deadlineSeconds) bad('rating.thresholds', 'last threshold must not exceed deadlineSeconds');
    }
  }
  const e = c.economy;
  if (!e) bad('economy', 'required'); else {
    if (!isInt(e.startingSoft) || e.startingSoft < 0) bad('economy.startingSoft', 'must be an integer >= 0');
    if (!isNum(e.sellRefundFraction) || e.sellRefundFraction < 0 || e.sellRefundFraction > 1) bad('economy.sellRefundFraction', 'must be within 0..1');
    if (!isNum(e.maxIncomeBuff) || e.maxIncomeBuff < 0) bad('economy.maxIncomeBuff', 'must be >= 0');
    if (!isNum(e.maxSpeedBuff) || e.maxSpeedBuff < 0) bad('economy.maxSpeedBuff', 'must be >= 0');
  }
  if (!Array.isArray(c.dishes) || c.dishes.length === 0) bad('dishes', 'must be a non-empty array');
  else {
    const ids = new Set<string>();
    c.dishes.forEach((d, i) => {
      if (typeof d.id !== 'string' || !/^[a-z0-9_]+$/.test(d.id)) bad(`dishes[${i}].id`, 'must match [a-z0-9_]+');
      else if (ids.has(d.id)) bad(`dishes[${i}].id`, `duplicate id ${d.id}`); else ids.add(d.id);
      if (!isInt(d.price) || d.price <= 0) bad(`dishes[${i}].price`, 'must be a positive integer');
      if (!isInt(d.unlockLevel) || d.unlockLevel < 1) bad(`dishes[${i}].unlockLevel`, 'must be an integer >= 1');
      if (!isNum(d.cookSeconds) || d.cookSeconds <= 0) bad(`dishes[${i}].cookSeconds`, 'must be > 0');
      if (typeof d.nameVi !== 'string' || !d.nameVi.trim()) bad(`dishes[${i}].nameVi`, 'required');
    });
    if (!c.dishes.some((d) => d.unlockLevel === 1)) bad('dishes', 'at least one dish must be unlocked at level 1');
  }
  const furnIds = new Set<string>();
  if (!Array.isArray(c.furniture) || c.furniture.length === 0) bad('furniture', 'must be a non-empty array');
  else c.furniture.forEach((m, i) => {
    if (typeof m.id !== 'string' || !m.id) bad(`furniture[${i}].id`, 'required');
    else if (furnIds.has(m.id)) bad(`furniture[${i}].id`, `duplicate id ${m.id}`); else furnIds.add(m.id);
    if (!KINDS.includes(m.kind)) bad(`furniture[${i}].kind`, `must be one of ${KINDS.join(', ')}`);
    if (!isInt(m.w) || !isInt(m.h) || m.w < 1 || m.h < 1) bad(`furniture[${i}].size`, 'w and h must be integers >= 1');
    if (!isInt(m.price) || m.price < 0) bad(`furniture[${i}].price`, 'must be an integer >= 0');
  });
  const sk = c.starterKit;
  if (!sk) bad('starterKit', 'required'); else {
    (sk.furnitureIds ?? []).forEach((id, i) => { if (!furnIds.has(id)) bad(`starterKit.furnitureIds[${i}]`, `unknown furniture ${id}`); });
    if (!isInt(sk.doors) || sk.doors < 1) bad('starterKit.doors', 'must be an integer >= 1');
  }
  const u = c.upgrades;
  if (!u) bad('upgrades', 'required'); else {
    if (!isInt(u.maxLevel) || u.maxLevel < 2) bad('upgrades.maxLevel', 'must be an integer >= 2');
    for (const k of ['kitchen', 'service'] as const) if (!u[k] || !isInt(u[k].level2Cost) || u[k].level2Cost <= 0) bad(`upgrades.${k}.level2Cost`, 'must be a positive integer');
    if (!Array.isArray(u.growth) || u.growth.length === 0) bad('upgrades.growth', 'must be a non-empty array');
    else {
      let prev = 0;
      u.growth.forEach((g, i) => {
        if (!isInt(g.upToLevel) || g.upToLevel <= prev) bad(`upgrades.growth[${i}].upToLevel`, 'must be strictly ascending'); else prev = g.upToLevel;
        if (!isNum(g.rate) || g.rate <= 0 || g.rate >= 1) bad(`upgrades.growth[${i}].rate`, 'must be within (0,1)');
      });
      if (isInt(u.maxLevel) && prev < u.maxLevel) bad('upgrades.growth', 'last upToLevel must cover maxLevel');
    }
    if (!isNum(u.capacityPerLevel) || u.capacityPerLevel < 0) bad('upgrades.capacityPerLevel', 'must be >= 0');
  }
  if (!Array.isArray(c.expansions) || c.expansions.length === 0) bad('expansions', 'must be a non-empty array');
  else {
    let pl = 0, ps = 0;
    c.expansions.forEach((x, i) => {
      if (!isInt(x.level) || x.level <= pl) bad(`expansions[${i}].level`, 'levels must be strictly ascending'); else pl = x.level;
      if (!isInt(x.size) || x.size <= ps) bad(`expansions[${i}].size`, 'sizes must be strictly ascending'); else ps = x.size;
      if (!isInt(x.cost) || x.cost < 0) bad(`expansions[${i}].cost`, 'must be an integer >= 0');
    });
    if (c.expansions[0] && c.expansions[0].level !== 1) bad('expansions[0].level', 'first step must be level 1');
  }
  const x = c.xp;
  if (!x) bad('xp', 'required'); else {
    if (!isNum(x.coefficient) || x.coefficient <= 0) bad('xp.coefficient', 'must be > 0');
    if (!isNum(x.exponent) || x.exponent <= 0) bad('xp.exponent', 'must be > 0');
    if (!isInt(x.pointsPerXp) || x.pointsPerXp < 1) bad('xp.pointsPerXp', 'must be an integer >= 1');
    if (!isInt(x.maxLevel) || x.maxLevel < 2) bad('xp.maxLevel', 'must be an integer >= 2');
  }
  const t = c.traffic;
  if (!t) bad('traffic', 'required'); else {
    if (!isNum(t.interestAtThreeStars) || t.interestAtThreeStars <= 0 || t.interestAtThreeStars > 1) bad('traffic.interestAtThreeStars', 'must be within (0,1]');
    if (!Array.isArray(t.bands) || t.bands.length === 0) bad('traffic.bands', 'must be a non-empty array');
    else {
      let expect = 1;
      t.bands.forEach((b, i) => {
        if (b.fromLevel !== expect) bad(`traffic.bands[${i}].fromLevel`, `must be ${expect} (bands must be contiguous from level 1)`);
        if (!isInt(b.toLevel) || b.toLevel < b.fromLevel) bad(`traffic.bands[${i}].toLevel`, 'must be >= fromLevel'); else expect = b.toLevel + 1;
        if (!isNum(b.pedsPerMin) || b.pedsPerMin <= 0) bad(`traffic.bands[${i}].pedsPerMin`, 'must be > 0');
      });
      if (x && isInt(x.maxLevel) && expect - 1 < x.maxLevel) bad('traffic.bands', `bands must cover up to level ${x.maxLevel}`);
    }
  }
  if (!c.doors || !isInt(c.doors.max) || c.doors.max < 1) bad('doors.max', 'must be an integer >= 1');
  if (!c.doors || !isInt(c.doors.extraPrice) || c.doors.extraPrice < 0) bad('doors.extraPrice', 'must be an integer >= 0');
  if (!c.cashier || !isInt(c.cashier.extraPrice) || c.cashier.extraPrice < 0) bad('cashier.extraPrice', 'must be an integer >= 0');
  if (!Array.isArray(c.staffCaps) || c.staffCaps.length === 0) bad('staffCaps', 'must be a non-empty array');
  if (!c.timings) bad('timings', 'required');
  if (!c.security || !isInt(c.security.refreshRetryWindowSeconds) || c.security.refreshRetryWindowSeconds <= 0) bad('security.refreshRetryWindowSeconds', 'must be a positive integer');
  if (!c.security || !isInt(c.security.checkpointSeconds) || c.security.checkpointSeconds <= 0) bad('security.checkpointSeconds', 'must be a positive integer');
  return { ok: issues.length === 0, issues };
}
