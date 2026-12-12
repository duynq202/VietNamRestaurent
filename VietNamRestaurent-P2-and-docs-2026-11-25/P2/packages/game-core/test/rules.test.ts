import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALANCE_V1 as C, ratingMultiplier, starFromWait, smoothRating, interestProbability, pedsPerMin,
  pointsToReach, levelFromPoints, xpToAdvance, upgradeCost, cumulativeUpgradeCost, sellRefund,
  furniturePurchasePrice, doorPurchasePrice, saleIncome, expansionAt, RuleError,
} from '../src';

test('C-01 rating multiplier is linear 0.70..1.30', () => {
  assert.equal(ratingMultiplier(C, 1), 0.70);
  assert.ok(Math.abs(ratingMultiplier(C, 2) - 0.85) < 1e-12);
  assert.equal(ratingMultiplier(C, 3), 1.0);
  assert.ok(Math.abs(ratingMultiplier(C, 3.5) - 1.075) < 1e-12);
  assert.ok(Math.abs(ratingMultiplier(C, 5) - 1.30) < 1e-12);
  assert.equal(ratingMultiplier(C, 9), ratingMultiplier(C, 5));
  assert.ok(Math.abs(interestProbability(C, 3) - 0.20) < 1e-12);
});

test('stars follow the wait thresholds and the 30 s deadline (exactly 30 s is valid)', () => {
  assert.equal(starFromWait(C, 8), 5); assert.equal(starFromWait(C, 8.01), 4); assert.equal(starFromWait(C, 15), 4);
  assert.equal(starFromWait(C, 23), 3); assert.equal(starFromWait(C, 30), 2); assert.equal(starFromWait(C, 30.01), 1);
  assert.ok(Math.abs(smoothRating(C, 3, 5) - 3.1) < 1e-12);
});

test('traffic bands are by CURRENT level', () => {
  assert.equal(pedsPerMin(C, 1), 20); assert.equal(pedsPerMin(C, 4), 20);
  assert.equal(pedsPerMin(C, 5), 21); assert.equal(pedsPerMin(C, 9), 21);
  assert.equal(pedsPerMin(C, 10), 27); assert.equal(pedsPerMin(C, 19), 27);
  assert.equal(pedsPerMin(C, 20), 28); assert.equal(pedsPerMin(C, 50), 28);
});

test('C-05 XP curve matches the approved table', () => {
  assert.equal(xpToAdvance(C, 1), 12); assert.equal(xpToAdvance(C, 2), 34);
  assert.equal(pointsToReach(C, 2) / 20, 12); assert.equal(pointsToReach(C, 5) / 20, 205); assert.equal(pointsToReach(C, 5), 4100);
  assert.equal(pointsToReach(C, 10) / 20, 1336); assert.equal(pointsToReach(C, 20) / 20, 8064);
  assert.equal(pointsToReach(C, 30) / 20, 22695); assert.equal(pointsToReach(C, 50) / 20, 82761); assert.equal(pointsToReach(C, 50), 1655220);
  assert.equal(levelFromPoints(C, 0), 1); assert.equal(levelFromPoints(C, 239), 1); assert.equal(levelFromPoints(C, 240), 2);
  assert.equal(levelFromPoints(C, 4099), 4); assert.equal(levelFromPoints(C, 4100), 5); assert.equal(levelFromPoints(C, 10_000_000), 50);
});

test('C-04 upgrade costs: 200/160 at level 2, +18% to level 30 then +15%, rounded', () => {
  assert.equal(upgradeCost(C, 'kitchen', 2), 200); assert.equal(upgradeCost(C, 'service', 2), 160); assert.equal(upgradeCost(C, 'kitchen', 3), 236);
  const k30 = upgradeCost(C, 'kitchen', 30), k31 = upgradeCost(C, 'kitchen', 31);
  assert.ok(Math.abs(k31 / k30 - 1.15) < 0.001);
  const kTotal = cumulativeUpgradeCost(C, 'kitchen'), sTotal = cumulativeUpgradeCost(C, 'service');
  assert.ok(Math.abs(kTotal - 2_560_000) < 5_000, `kitchen total ${kTotal}`);
  assert.ok(Math.abs(sTotal - 2_048_000) < 5_000, `service total ${sTotal}`);
  assert.ok(Math.abs(upgradeCost(C, 'kitchen', 50) - 337_041) < 10);
  assert.throws(() => upgradeCost(C, 'kitchen', 1), RuleError); assert.throws(() => upgradeCost(C, 'kitchen', 51), RuleError);
});

test('furniture, cashier, doors and refunds', () => {
  assert.equal(furniturePurchasePrice(C, 'T01', 1), 200); assert.equal(furniturePurchasePrice(C, 'C01', 1), 100);
  assert.equal(furniturePurchasePrice(C, 'R01', 0), 0); assert.equal(furniturePurchasePrice(C, 'R02', 1), 5000);
  assert.throws(() => furniturePurchasePrice(C, 'NOPE', 1), RuleError);
  assert.equal(doorPurchasePrice(C, 1), 1500); assert.equal(doorPurchasePrice(C, 2), 1500); assert.throws(() => doorPurchasePrice(C, 3), RuleError);
  assert.equal(sellRefund(C, 200), 100); assert.equal(sellRefund(C, 150), 75); assert.equal(sellRefund(C, 5), 2); assert.equal(sellRefund(C, 0), 0);
});

test('income has no production cost and respects the buff cap', () => {
  assert.equal(saleIncome(C, 20), 20); assert.equal(saleIncome(C, 20, 0.1), 22); assert.equal(saleIncome(C, 20, 5), 26);
});

test('expansion table totals 459,000 Xu', () => {
  assert.equal(C.expansions.reduce((s, e) => s + e.cost, 0), 459000);
  assert.equal(expansionAt(C, 10).next?.cost, 1000); assert.equal(expansionAt(C, 24).next, null);
});
