import test from 'node:test';
import assert from 'node:assert/strict';
import { BALANCE_V1 as C, validateBalanceConfig, diffConfigs, economySummary, levelTable } from '../src';

const clone = () => JSON.parse(JSON.stringify(C));

test('balance v1 is valid', () => {
  const v = validateBalanceConfig(C);
  assert.deepEqual(v.issues, []); assert.equal(v.ok, true);
});

test('validator catches broken configs', () => {
  const a = clone(); a.dishes.push({ ...a.dishes[0] });
  assert.ok(validateBalanceConfig(a).issues.some((i) => i.message.includes('duplicate')));
  const b = clone(); b.rating.smoothingOld = 0.9;
  assert.ok(validateBalanceConfig(b).issues.some((i) => i.path === 'rating.smoothing'));
  const c = clone(); c.traffic.bands[1].fromLevel = 7;
  assert.ok(validateBalanceConfig(c).issues.some((i) => i.path.startsWith('traffic.bands')));
  const d = clone(); d.starterKit.furnitureIds.push('ZZZ');
  assert.ok(validateBalanceConfig(d).issues.some((i) => i.message.includes('unknown furniture')));
  const e = clone(); e.economy.sellRefundFraction = 1.5;
  assert.equal(validateBalanceConfig(e).ok, false); assert.equal(validateBalanceConfig(null).ok, false); assert.equal(validateBalanceConfig({}).ok, false);
});

test('adding a dish is a pure data change (ACC-17)', () => {
  const a = clone(); a.dishes.push({ id: 'goi_cuon', nameVi: 'Gỏi cuốn', price: 14, unlockLevel: 1, cookSeconds: 8 });
  assert.equal(validateBalanceConfig(a).ok, true);
  const d = diffConfigs(C, a);
  assert.equal(d.length, 1); assert.equal(d[0].kind, 'added'); assert.ok(d[0].path.includes('goi_cuon'));
});

test('diff reports changed scalars by path', () => {
  const a = clone(); a.economy.startingSoft = 800; a.dishes[0].price = 11;
  assert.deepEqual(diffConfigs(C, a).map((x) => x.path).sort(), ['$.dishes[id=pho_bo].price', '$.economy.startingSoft']);
});

test('analytics: totals and pacing preview', () => {
  const s = economySummary(C);
  assert.ok(Math.abs(s.averageDishPrice - 18.8333) < 0.001);
  assert.equal(s.lifetimeBaseIncomeToMaxLevel, 1655220); assert.equal(s.expansionTotal, 459000);
  assert.ok(Math.abs(s.upgrades.total - 4_608_000) < 10_000);
  assert.ok(s.upgrades.ratioToLifetimeIncome > 2.7 && s.upgrades.ratioToLifetimeIncome < 2.9);
  assert.equal(s.pacing[0].toLevel, 5); assert.ok(Math.abs(s.pacing[0].customersPerMin - 3.6) < 0.05);
  assert.ok(s.pacing[4].customersPerMin > 5.1 && s.pacing[4].customersPerMin < 5.3);
  assert.equal(levelTable(C).length, 50);
});
