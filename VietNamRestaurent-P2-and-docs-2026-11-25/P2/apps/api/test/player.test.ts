import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, newPlayer, key, authz, TestApp } from './harness';
import { EconomyService } from '../src/economy/economy.service';

async function ledgerSum(t: TestApp, playerId: string) {
  const rows = await t.prisma.walletLedger.findMany({ where: { playerId, currency: 'XU' } });
  return rows.reduce((s, r) => s + Number(r.delta), 0);
}

test('guest signup builds the restaurant, starter kit and 500 Xu through the ledger', async () => {
  const t = await createApp();
  try {
    const p = await newPlayer(t);
    const w = await t.http().get('/v1/wallet').set(p.auth);
    assert.equal(w.body.XU, 500); assert.equal(w.body.PREMIUM, 0);
    const r = (await t.http().get('/v1/restaurant').set(p.auth)).body;
    assert.equal(r.level, 1); assert.equal(r.size, 10); assert.equal(r.doors, 1);
    assert.equal(r.furniture.length, 5);
    assert.deepEqual(r.furniture.map((f: any) => f.modelId).sort(), ['C01', 'C01', 'K01', 'R01', 'T01']);
    assert.ok(r.furniture.every((f: any) => f.pricePaid === 0));
    assert.equal(r.upgrades.kitchen.nextCost, 200); assert.equal(r.upgrades.service.nextCost, 160);
    assert.equal(r.nextExpansion.size, 12);
    const led = (await t.http().get('/v1/wallet/transactions').set(p.auth)).body;
    assert.equal(led.items.length, 1); assert.equal(led.items[0].reason, 'STARTER_GRANT');
    assert.equal((await t.http().get('/v1/wallet')).status, 401);
  } finally { await t.close(); }
});

test('buy furniture: server-priced, idempotent, never overdraws', async () => {
  const t = await createApp();
  try {
    const p = await newPlayer(t);
    const k1 = key();
    const a = await t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'T01', requestKey: k1 });
    assert.equal(a.status, 200); assert.equal(a.body.price, 200); assert.equal(a.body.balance, 300);
    const replay = await t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'T01', requestKey: k1 });
    assert.equal(replay.status, 200); assert.equal(replay.body.replayed, true); assert.equal(replay.body.instanceId, a.body.instanceId);
    assert.equal((await t.http().get('/v1/wallet').set(p.auth)).body.XU, 300);
    const reuse = await t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'C01', requestKey: k1 });
    assert.equal(reuse.status, 409); assert.equal(reuse.body.code, 'IDEMPOTENCY_KEY_REUSED');
    const poor = await t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'R02', requestKey: key() });
    assert.equal(poor.status, 409);
    assert.equal((await t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'NOPE', requestKey: key() })).status, 400);
    assert.equal((await t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'T01', requestKey: 'x' })).status, 400);
    assert.equal(await ledgerSum(t, p.playerId), 300);
  } finally { await t.close(); }
});

test('parallel purchases cannot overdraw the wallet', async () => {
  const t = await createApp();
  try {
    const p = await newPlayer(t);
    const rs = await Promise.all(Array.from({ length: 6 }, () => t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'T01', requestKey: key() })));
    assert.equal(rs.filter((r) => r.status === 200).length, 2);
    assert.equal(rs.filter((r) => r.status === 409).length, 4);
    assert.equal((await t.http().get('/v1/wallet').set(p.auth)).body.XU, 100);
    assert.equal(await ledgerSum(t, p.playerId), 100);
  } finally { await t.close(); }
});

test('sell: only stored furniture, refund floor(50% of price paid), starter items refund 0', async () => {
  const t = await createApp();
  try {
    const p = await newPlayer(t);
    const bought = (await t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'C02', requestKey: key() })).body;
    assert.equal(bought.price, 150);
    const sold = await t.http().post(`/v1/furniture/${bought.instanceId}/sell`).set(p.auth).send({ requestKey: key() });
    assert.equal(sold.status, 200); assert.equal(sold.body.refund, 75);
    assert.equal((await t.http().get('/v1/wallet').set(p.auth)).body.XU, 500 - 150 + 75);
    assert.equal((await t.http().post(`/v1/furniture/${bought.instanceId}/sell`).set(p.auth).send({ requestKey: key() })).status, 409);
    const view = (await t.http().get('/v1/restaurant').set(p.auth)).body;
    const starter = view.furniture.find((f: any) => f.modelId === 'T01');
    assert.equal((await t.http().post(`/v1/furniture/${starter.id}/sell`).set(p.auth).send({ requestKey: key() })).status, 409);
    const other = await newPlayer(t, 'Other');
    assert.equal((await t.http().post(`/v1/furniture/${starter.id}/sell`).set(other.auth).send({ requestKey: key() })).status, 404);
    await t.prisma.furnitureInstance.update({ where: { id: starter.id }, data: { state: 'STORED' } });
    assert.equal((await t.http().post(`/v1/furniture/${starter.id}/sell`).set(p.auth).send({ requestKey: key() })).body.refund, 0);
  } finally { await t.close(); }
});

test('upgrades: cost grows, balance checked, max level enforced', async () => {
  const t = await createApp();
  try {
    const p = await newPlayer(t);
    const k = await t.http().post('/v1/restaurant/upgrades').set(p.auth).send({ kind: 'kitchen', requestKey: key() });
    assert.equal(k.status, 200); assert.equal(k.body.level, 2); assert.equal(k.body.cost, 200); assert.equal(k.body.balance, 300);
    const s = await t.http().post('/v1/restaurant/upgrades').set(p.auth).send({ kind: 'service', requestKey: key() });
    assert.equal(s.body.cost, 160); assert.equal(s.body.balance, 140);
    assert.equal((await t.http().post('/v1/restaurant/upgrades').set(p.auth).send({ kind: 'kitchen', requestKey: key() })).status, 409);
    assert.equal((await t.http().post('/v1/restaurant/upgrades').set(p.auth).send({ kind: 'tables', requestKey: key() })).status, 400);
    const view = (await t.http().get('/v1/restaurant').set(p.auth)).body;
    assert.equal(view.upgrades.kitchen.level, 2); assert.equal(view.upgrades.kitchen.nextCost, 236);
    await t.prisma.upgradeState.update({ where: { restaurantId_upgradeId: { restaurantId: view.id, upgradeId: 'kitchen' } }, data: { level: 50 } });
    await t.prisma.currencyBalance.update({ where: { playerId_currency: { playerId: p.playerId, currency: 'XU' } }, data: { balance: 10_000_000n } });
    assert.equal((await t.http().post('/v1/restaurant/upgrades').set(p.auth).send({ kind: 'kitchen', requestKey: key() })).status, 409);
  } finally { await t.close(); }
});

test('sales settlement drives XP/level; expansion and doors respect level, price and caps', async () => {
  const t = await createApp();
  try {
    const eco = t.get<EconomyService>(EconomyService);
    const p = await newPlayer(t);
    assert.equal((await t.http().post('/v1/restaurant/expand').set(p.auth).send({ requestKey: key() })).status, 403);
    const s1 = await eco.settleSales(p.playerId, { xu: 4000, points: 4100, sourceRef: 'tick:1' });
    assert.equal((s1 as any).level, 5);
    assert.equal(((await eco.settleSales(p.playerId, { xu: 4000, points: 4100, sourceRef: 'tick:1' })) as any).replayed, true);
    assert.equal((await t.http().get('/v1/wallet').set(p.auth)).body.XU, 4500);
    const ex = await t.http().post('/v1/restaurant/expand').set(p.auth).send({ requestKey: key() });
    assert.equal(ex.status, 200); assert.equal(ex.body.size, 12); assert.equal(ex.body.cost, 1000);
    assert.equal((await t.http().post('/v1/restaurant/expand').set(p.auth).send({ requestKey: key() })).status, 403);
    const d1 = await t.http().post('/v1/restaurant/doors').set(p.auth).send({ requestKey: key() });
    const d2 = await t.http().post('/v1/restaurant/doors').set(p.auth).send({ requestKey: key() });
    assert.equal(d1.body.doors, 2); assert.equal(d2.body.doors, 3); assert.equal(d2.body.cost, 1500);
    assert.equal((await t.http().post('/v1/restaurant/doors').set(p.auth).send({ requestKey: key() })).status, 400);
    assert.equal(await ledgerSum(t, p.playerId), 4500 - 1000 - 1500 - 1500);
  } finally { await t.close(); }
});

test('catalog is served from the published config', async () => {
  const t = await createApp();
  try {
    const p = await newPlayer(t);
    const d = (await t.http().get('/v1/catalog/dishes').set(p.auth)).body;
    assert.equal(d.dishes.length, 6); assert.equal(d.dishes[0].price, 10);
    const i = (await t.http().get('/v1/catalog/items').set(p.auth)).body;
    assert.equal(i.items.length, 19); assert.equal(i.doors.max, 3);
    void authz;
  } finally { await t.close(); }
});
