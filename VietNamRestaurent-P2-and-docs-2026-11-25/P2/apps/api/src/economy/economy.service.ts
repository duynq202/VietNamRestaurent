import { Inject, Injectable } from '@nestjs/common';
import {
  BalanceConfig, RuleError, doorPurchasePrice, expansionAt, findFurniture, furniturePurchasePrice, levelFromPoints,
  sellRefund, staffCap, upgradeCost, UpgradeKind, cumulativeUpgradeCost,
} from '@vpr/game-core';
import { PRISMA, Db, Tx } from '../prisma/prisma.module';
import { BalanceService } from '../balance/balance.service';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { randomHex } from '../common/crypto';

export const XU = 'XU';
export const PREMIUM = 'PREMIUM';
export const num = (b: bigint | number) => Number(b);

export const REASONS = {
  STARTER_GRANT: 'STARTER_GRANT', UPGRADE_PURCHASE: 'UPGRADE_PURCHASE', EXPANSION_PURCHASE: 'EXPANSION_PURCHASE',
  FURNITURE_PURCHASE: 'FURNITURE_PURCHASE', FURNITURE_SELL: 'FURNITURE_SELL', DOOR_PURCHASE: 'DOOR_PURCHASE',
  SALES_SETTLEMENT: 'SALES_SETTLEMENT', ADMIN_ADJUSTMENT: 'ADMIN_ADJUSTMENT',
} as const;

function mapRuleError(e: unknown): never {
  if (e instanceof RuleError) throw badRequest(e.code, e.message);
  throw e;
}

@Injectable()
export class EconomyService {
  constructor(@Inject(PRISMA) private readonly db: Db, private readonly balance: BalanceService) {}

  // ---------------------------------------------------------------- wallet primitives
  /** Locks the wallet row of a player (serialises all economic writes of that player). */
  async lockWallet(tx: Tx, playerId: string, currency = XU) {
    const rows = await tx.$queryRaw<{ balance: bigint }[]>`SELECT "balance" FROM "currency_balances" WHERE "playerId" = ${playerId} AND "currency" = ${currency} FOR UPDATE`;
    if (rows.length === 0) throw notFound('WALLET_NOT_FOUND', `no ${currency} wallet for player`);
    return rows[0].balance;
  }

  /** Atomic ledger write: lock, check non-negative, update balance, append the ledger row. */
  async applyDelta(tx: Tx, p: { playerId: string; currency: string; delta: number; reason: string; sourceRef?: string; actorAdminId?: string }) {
    if (!Number.isInteger(p.delta) || p.delta === 0) throw badRequest('BAD_DELTA', 'delta must be a non-zero integer');
    const before = await this.lockWallet(tx, p.playerId, p.currency);
    const after = before + BigInt(p.delta);
    if (after < 0n) throw conflict('INSUFFICIENT_FUNDS', `need ${-p.delta} ${p.currency}, have ${before}`, { balance: num(before), required: -p.delta });
    await tx.currencyBalance.update({ where: { playerId_currency: { playerId: p.playerId, currency: p.currency } }, data: { balance: after, version: { increment: 1 } } });
    return tx.walletLedger.create({
      data: { playerId: p.playerId, currency: p.currency, delta: BigInt(p.delta), balanceAfter: after, reason: p.reason, sourceRef: p.sourceRef, actorAdminId: p.actorAdminId },
    });
  }

  /** Replays the stored response for the same requestKey; the key is bound to the operation AND its parameters. */
  private async idempotent<T extends object>(tx: Tx, playerId: string, requestKey: string, endpoint: string, run: () => Promise<T>): Promise<T & { replayed?: boolean }> {
    if (!requestKey || requestKey.length < 8 || requestKey.length > 100) throw badRequest('BAD_REQUEST_KEY', 'requestKey must be 8..100 characters');
    const existing = await tx.idempotencyRecord.findUnique({ where: { playerId_requestKey: { playerId, requestKey } } });
    if (existing) {
      if (existing.endpoint !== endpoint) throw conflict('IDEMPOTENCY_KEY_REUSED', 'requestKey was already used for a different operation or different parameters');
      return { ...(existing.responseJson as object as T), replayed: true };
    }
    const value = await run();
    await tx.idempotencyRecord.create({ data: { playerId, requestKey, endpoint, responseJson: value as any } });
    return value;
  }

  // ---------------------------------------------------------------- players
  async createPlayer(displayName?: string, kind: 'GUEST' | 'REGISTERED' = 'GUEST', credentials?: { email: string; passwordHash: string }) {
    const { id: cfgId, config } = await this.balance.getPublished();
    const name = displayName?.trim() || `Guest-${randomHex(2)}`;
    return this.db.$transaction(async (tx) => {
      const account = await tx.account.create({ data: { kind, email: credentials?.email, passwordHash: credentials?.passwordHash } });
      const profile = await tx.playerProfile.create({ data: { accountId: account.id, displayName: name } });
      const restaurant = await tx.restaurant.create({ data: { ownerPlayerId: profile.id, name: `Quán của ${name}`, size: config.expansions[0].size, doors: config.starterKit.doors } });
      await tx.restaurantProgress.create({ data: { restaurantId: restaurant.id, rating: config.rating.startingRating, configVersionId: cfgId } });
      await tx.upgradeState.createMany({ data: [{ restaurantId: restaurant.id, upgradeId: 'kitchen' }, { restaurantId: restaurant.id, upgradeId: 'service' }] });
      for (const modelId of config.starterKit.furnitureIds) {
        await tx.furnitureInstance.create({ data: { restaurantId: restaurant.id, modelId, pricePaid: 0, state: 'PLACED' } });
      }
      await tx.currencyBalance.createMany({ data: [{ playerId: profile.id, currency: XU }, { playerId: profile.id, currency: PREMIUM }] });
      if (config.economy.startingSoft > 0) {
        await this.applyDelta(tx, { playerId: profile.id, currency: XU, delta: config.economy.startingSoft, reason: REASONS.STARTER_GRANT, sourceRef: `starter:${profile.id}` });
      }
      return { accountId: account.id, playerId: profile.id, restaurantId: restaurant.id, displayName: name };
    });
  }

  // ---------------------------------------------------------------- reads
  async wallet(playerId: string) {
    const rows = await this.db.currencyBalance.findMany({ where: { playerId } });
    return Object.fromEntries(rows.map((r) => [r.currency, num(r.balance)]));
  }

  async ledger(playerId: string, opts: { currency?: string; limit?: number; before?: string } = {}) {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
    const cursor = opts.before ? await this.db.walletLedger.findUnique({ where: { id: opts.before } }) : null;
    const rows = await this.db.walletLedger.findMany({
      where: { playerId, currency: opts.currency, ...(cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit + 1,
    });
    const page = rows.slice(0, limit);
    return {
      items: page.map((r) => ({ id: r.id, currency: r.currency, delta: num(r.delta), balanceAfter: num(r.balanceAfter), reason: r.reason, sourceRef: r.sourceRef, actorAdminId: r.actorAdminId, createdAt: r.createdAt })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  async restaurantView(playerId: string) {
    const { config } = await this.balance.getPublished();
    const r = await this.db.restaurant.findUnique({ where: { ownerPlayerId: playerId }, include: { progress: true, upgrades: true, furniture: { where: { state: { not: 'SOLD' } }, orderBy: { createdAt: 'asc' } } } });
    if (!r || !r.progress) throw notFound('RESTAURANT_NOT_FOUND', 'restaurant not found');
    const up = Object.fromEntries(r.upgrades.map((u) => [u.upgradeId, u.level]));
    const next = (kind: UpgradeKind) => (up[kind] < config.upgrades.maxLevel ? upgradeCost(config, kind, up[kind] + 1) : null);
    const exp = expansionAt(config, r.size);
    return {
      id: r.id, name: r.name, level: r.level, size: r.size, doors: r.doors, version: r.version,
      xpPoints: r.progress.xpPoints, rating: r.progress.rating, state: r.progress.state, staffCap: staffCap(config, r.level),
      upgrades: { kitchen: { level: up.kitchen, nextCost: next('kitchen') }, service: { level: up.service, nextCost: next('service') } },
      nextExpansion: exp.next ? { level: exp.next.level, size: exp.next.size, cost: exp.next.cost, unlocked: r.level >= exp.next.level } : null,
      furniture: r.furniture.map((f) => ({ id: f.id, modelId: f.modelId, pricePaid: f.pricePaid, state: f.state, x: f.x, y: f.y, rotation: f.rotation })),
    };
  }

  async catalog() {
    const { version, config } = await this.balance.getPublished();
    return { version, dishes: config.dishes, items: config.furniture.filter((f) => f.buyable), doors: config.doors, cashier: config.cashier };
  }

  // ---------------------------------------------------------------- player writes (all idempotent, atomic, server-priced)
  private async ctx(playerId: string) {
    const r = await this.db.restaurant.findUnique({ where: { ownerPlayerId: playerId }, include: { progress: true } });
    if (!r || !r.progress) throw notFound('RESTAURANT_NOT_FOUND', 'restaurant not found');
    return { restaurant: r, ...(await this.balance.getPublished()) };
  }

  async buyUpgrade(playerId: string, kind: UpgradeKind, requestKey: string) {
    if (kind !== 'kitchen' && kind !== 'service') throw badRequest('BAD_UPGRADE', 'upgrade must be kitchen or service');
    const { restaurant, config } = await this.ctx(playerId);
    return this.db.$transaction(async (tx) => {
      await this.lockWallet(tx, playerId);
      return this.idempotent(tx, playerId, requestKey, `upgrade:${kind}`, async () => {
        const st = await tx.upgradeState.findUniqueOrThrow({ where: { restaurantId_upgradeId: { restaurantId: restaurant.id, upgradeId: kind } } });
        if (st.level >= config.upgrades.maxLevel) throw conflict('MAX_LEVEL', `${kind} is already at level ${st.level}`);
        let cost: number;
        try { cost = upgradeCost(config, kind, st.level + 1); } catch (e) { mapRuleError(e); }
        const entry = await this.applyDelta(tx, { playerId, currency: XU, delta: -cost, reason: REASONS.UPGRADE_PURCHASE, sourceRef: `${restaurant.id}:${kind}:${st.level + 1}` });
        await tx.upgradeState.update({ where: { restaurantId_upgradeId: { restaurantId: restaurant.id, upgradeId: kind } }, data: { level: st.level + 1 } });
        return { kind, level: st.level + 1, cost, balance: num(entry.balanceAfter) };
      });
    });
  }

  async expand(playerId: string, requestKey: string) {
    const { restaurant, config } = await this.ctx(playerId);
    return this.db.$transaction(async (tx) => {
      await this.lockWallet(tx, playerId);
      return this.idempotent(tx, playerId, requestKey, 'expand', async () => {
        const cur = await tx.restaurant.findUniqueOrThrow({ where: { id: restaurant.id } });
        let next; try { next = expansionAt(config, cur.size).next; } catch (e) { mapRuleError(e); }
        if (!next) throw conflict('MAX_SIZE', 'the restaurant is already at the maximum size');
        if (cur.level < next.level) throw forbidden('LEVEL_TOO_LOW', `expansion to ${next.size}x${next.size} needs level ${next.level}`);
        const entry = next.cost > 0 ? await this.applyDelta(tx, { playerId, currency: XU, delta: -next.cost, reason: REASONS.EXPANSION_PURCHASE, sourceRef: `${restaurant.id}:size:${next.size}` }) : null;
        await tx.restaurant.update({ where: { id: restaurant.id }, data: { size: next.size, version: { increment: 1 } } });
        return { size: next.size, cost: next.cost, balance: entry ? num(entry.balanceAfter) : num(await this.lockWallet(tx, playerId)) };
      });
    });
  }

  async buyDoor(playerId: string, requestKey: string) {
    const { restaurant, config } = await this.ctx(playerId);
    return this.db.$transaction(async (tx) => {
      await this.lockWallet(tx, playerId);
      return this.idempotent(tx, playerId, requestKey, 'door', async () => {
        const cur = await tx.restaurant.findUniqueOrThrow({ where: { id: restaurant.id } });
        let price: number; try { price = doorPurchasePrice(config, cur.doors); } catch (e) { mapRuleError(e); }
        const entry = await this.applyDelta(tx, { playerId, currency: XU, delta: -price, reason: REASONS.DOOR_PURCHASE, sourceRef: `${restaurant.id}:door:${cur.doors + 1}` });
        await tx.restaurant.update({ where: { id: restaurant.id }, data: { doors: cur.doors + 1, version: { increment: 1 } } });
        return { doors: cur.doors + 1, cost: price, balance: num(entry.balanceAfter) };
      });
    });
  }

  async buyFurniture(playerId: string, modelId: string, requestKey: string) {
    const { restaurant, config } = await this.ctx(playerId);
    return this.db.$transaction(async (tx) => {
      await this.lockWallet(tx, playerId);
      return this.idempotent(tx, playerId, requestKey, `furniture_buy:${modelId}`, async () => {
        let model; try { model = findFurniture(config, modelId); } catch (e) { mapRuleError(e); }
        const owned = await tx.furnitureInstance.findMany({ where: { restaurantId: restaurant.id, state: { not: 'SOLD' } }, select: { modelId: true } });
        const cashiers = owned.filter((o) => config.furniture.find((f) => f.id === o.modelId)?.kind === 'cashier').length;
        let price: number; try { price = furniturePurchasePrice(config, modelId, cashiers); } catch (e) { mapRuleError(e); }
        const instance = await tx.furnitureInstance.create({ data: { restaurantId: restaurant.id, modelId, pricePaid: price, state: 'STORED' } });
        let balance: number;
        if (price > 0) balance = num((await this.applyDelta(tx, { playerId, currency: XU, delta: -price, reason: REASONS.FURNITURE_PURCHASE, sourceRef: instance.id })).balanceAfter);
        else balance = num(await this.lockWallet(tx, playerId));
        return { instanceId: instance.id, modelId, kind: model.kind, price, balance };
      });
    });
  }

  /** H-42C: only furniture in storage can be sold; refund = floor(50% of the price actually paid). */
  async sellFurniture(playerId: string, instanceId: string, requestKey: string) {
    const { restaurant, config } = await this.ctx(playerId);
    return this.db.$transaction(async (tx) => {
      await this.lockWallet(tx, playerId);
      return this.idempotent(tx, playerId, requestKey, `furniture_sell:${instanceId}`, async () => {
        const inst = await tx.furnitureInstance.findUnique({ where: { id: instanceId } });
        if (!inst || inst.restaurantId !== restaurant.id) throw notFound('FURNITURE_NOT_FOUND', 'furniture not found');
        if (inst.state !== 'STORED') throw conflict('NOT_IN_STORAGE', `only stored furniture can be sold (state ${inst.state})`);
        const refund = sellRefund(config, inst.pricePaid);
        await tx.furnitureInstance.update({ where: { id: inst.id }, data: { state: 'SOLD', soldAt: new Date() } });
        const balance = refund > 0
          ? num((await this.applyDelta(tx, { playerId, currency: XU, delta: refund, reason: REASONS.FURNITURE_SELL, sourceRef: inst.id })).balanceAfter)
          : num(await this.lockWallet(tx, playerId));
        return { instanceId: inst.id, refund, balance };
      });
    });
  }

  /**
   * Settles simulated sales (online ticks or offline catch-up): credits Xu and adds XP points, then re-derives the level.
   * `sourceRef` makes the settlement idempotent (unique ledger reason+sourceRef).
   */
  async settleSales(playerId: string, p: { xu: number; points: number; sourceRef: string }) {
    const { restaurant, config } = await this.ctx(playerId);
    if (p.xu < 0 || p.points < 0 || !Number.isInteger(p.xu) || !Number.isInteger(p.points)) throw badRequest('BAD_SETTLEMENT', 'xu and points must be non-negative integers');
    return this.db.$transaction(async (tx) => {
      await this.lockWallet(tx, playerId);
      const dup = await tx.walletLedger.findFirst({ where: { reason: REASONS.SALES_SETTLEMENT, sourceRef: p.sourceRef } });
      if (dup) return { replayed: true as const };
      const entry = p.xu > 0 ? await this.applyDelta(tx, { playerId, currency: XU, delta: p.xu, reason: REASONS.SALES_SETTLEMENT, sourceRef: p.sourceRef }) : null;
      const prog = await tx.restaurantProgress.findUniqueOrThrow({ where: { restaurantId: restaurant.id } });
      const points = prog.xpPoints + p.points;
      const level = levelFromPoints(config, points);
      await tx.restaurantProgress.update({ where: { restaurantId: restaurant.id }, data: { xpPoints: points, lastSimulatedAt: new Date() } });
      await tx.restaurant.update({ where: { id: restaurant.id }, data: { level, version: { increment: 1 } } });
      return { replayed: false as const, level, xpPoints: points, balance: entry ? num(entry.balanceAfter) : undefined };
    });
  }

  totalUpgradeCost(config: BalanceConfig, kind: UpgradeKind) { return cumulativeUpgradeCost(config, kind); }
}
