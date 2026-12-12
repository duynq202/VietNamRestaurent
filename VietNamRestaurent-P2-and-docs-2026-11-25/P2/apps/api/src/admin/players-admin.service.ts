import { Inject, Injectable } from '@nestjs/common';
import { PRISMA, Db } from '../prisma/prisma.module';
import { EconomyService, REASONS, num } from '../economy/economy.service';
import { AuditService } from './audit.service';
import { AdminPrincipal } from './admin-auth.service';
import { hasPermission } from './permissions';
import { SETTINGS, Settings } from '../common/settings';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';

const maskEmail = (e?: string | null) => (e ? e.replace(/^(.).*(@.*)$/, '$1***$2') : null);
const actor = (a: AdminPrincipal) => ({ type: 'ADMIN' as const, id: a.id, email: a.email });
const CURRENCIES = ['XU', 'PREMIUM'];

@Injectable()
export class PlayersAdminService {
  constructor(@Inject(PRISMA) private readonly db: Db, @Inject(SETTINGS) private readonly s: Settings,
    private readonly economy: EconomyService, private readonly audit: AuditService) {}

  async search(admin: AdminPrincipal, q: { query?: string; page?: number; pageSize?: number }) {
    const pageSize = Math.min(Math.max(q.pageSize ?? 25, 1), 100), page = Math.max(q.page ?? 1, 1);
    const term = q.query?.trim();
    const pii = hasPermission(admin.role, 'player:read_pii');
    const where: any = term ? { OR: [
      { id: term }, { accountId: term }, { displayName: { contains: term, mode: 'insensitive' } },
      ...(pii ? [{ account: { email: { contains: term, mode: 'insensitive' } } }] : []),
    ] } : {};
    const [total, rows] = await Promise.all([
      this.db.playerProfile.count({ where }),
      this.db.playerProfile.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize,
        include: { account: true, restaurant: true, balances: true } }),
    ]);
    return {
      total, page, pageSize,
      items: rows.map((r) => ({
        playerId: r.id, accountId: r.accountId, displayName: r.displayName, kind: r.account.kind, status: r.account.status,
        email: pii ? r.account.email : maskEmail(r.account.email), level: r.restaurant?.level ?? null,
        xu: num(r.balances.find((b) => b.currency === 'XU')?.balance ?? 0n), createdAt: r.createdAt,
      })),
    };
  }

  async detail(admin: AdminPrincipal, playerId: string, requestId?: string) {
    const p = await this.db.playerProfile.findUnique({ where: { id: playerId }, include: { account: true } });
    if (!p) throw notFound('PLAYER_NOT_FOUND', 'player not found');
    const pii = hasPermission(admin.role, 'player:read_pii');
    const [restaurant, wallet, pending] = await Promise.all([
      this.economy.restaurantView(playerId), this.economy.wallet(playerId),
      this.db.adjustmentRequest.findMany({ where: { playerId, status: 'PENDING' }, orderBy: { createdAt: 'desc' } }),
    ]);
    await this.audit.record({ actor: actor(admin), action: 'player.viewed', targetType: 'player', targetId: playerId, requestId });
    return {
      player: { playerId: p.id, accountId: p.accountId, displayName: p.displayName, kind: p.account.kind, status: p.account.status, banReason: p.account.banReason,
        email: pii ? p.account.email : maskEmail(p.account.email), createdAt: p.createdAt, lastSeenAt: p.account.lastSeenAt },
      restaurant, wallet, pendingAdjustments: pending.map((a) => ({ ...a, delta: num(a.delta) })),
    };
  }

  ledger(playerId: string, q: { currency?: string; limit?: number; before?: string }) { return this.economy.ledger(playerId, q); }

  async requestAdjustment(admin: AdminPrincipal, playerId: string, b: { currency?: string; delta?: number; reason?: string }, requestId?: string) {
    const currency = b.currency ?? 'XU';
    if (!CURRENCIES.includes(currency)) throw badRequest('BAD_CURRENCY', 'currency must be XU or PREMIUM');
    if (currency === 'PREMIUM' && !hasPermission(admin.role, 'wallet:adjust_premium')) throw forbidden('FORBIDDEN', 'PREMIUM adjustments need wallet:adjust_premium');
    if (!Number.isInteger(b.delta) || b.delta === 0 || Math.abs(b.delta!) > 1_000_000_000) throw badRequest('BAD_DELTA', 'delta must be a non-zero integer (|delta| <= 1e9)');
    if (typeof b.reason !== 'string' || b.reason.trim().length < 5) throw badRequest('BAD_REASON', 'a reason of at least 5 characters is required');
    if (!(await this.db.playerProfile.findUnique({ where: { id: playerId } }))) throw notFound('PLAYER_NOT_FOUND', 'player not found');
    const req = await this.db.adjustmentRequest.create({ data: { playerId, currency, delta: BigInt(b.delta!), reason: b.reason.trim(), requestedByAdminId: admin.id } });
    await this.audit.record({ actor: actor(admin), action: 'wallet.adjustment_requested', targetType: 'player', targetId: playerId, requestId,
      metadata: { adjustmentId: req.id, currency, delta: b.delta, reason: b.reason } });
    // Optional configured fast path; the default limit 0 means every adjustment needs a second admin.
    if (this.s.adjustmentAutoApplyLimit > 0 && Math.abs(b.delta!) <= this.s.adjustmentAutoApplyLimit && hasPermission(admin.role, 'wallet:approve')) {
      return this.apply(admin, req.id, 'auto-applied (within configured limit)', requestId);
    }
    return { ...req, delta: num(req.delta) };
  }

  private async apply(admin: AdminPrincipal, id: string, note: string | undefined, requestId?: string) {
    const req = await this.db.adjustmentRequest.findUnique({ where: { id } });
    if (!req) throw notFound('ADJUSTMENT_NOT_FOUND', 'adjustment request not found');
    const result = await this.db.$transaction(async (tx) => {
      const claimed = await tx.adjustmentRequest.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'APPROVED', decidedByAdminId: admin.id, decidedAt: new Date(), decisionNote: note } });
      if (claimed.count === 0) throw conflict('NOT_PENDING', 'adjustment request is not pending');
      const entry = await this.economy.applyDelta(tx, { playerId: req.playerId, currency: req.currency, delta: num(req.delta), reason: REASONS.ADMIN_ADJUSTMENT, sourceRef: id, actorAdminId: admin.id });
      const updated = await tx.adjustmentRequest.update({ where: { id }, data: { ledgerId: entry.id } });
      await this.audit.record({ actor: actor(admin), action: 'wallet.adjustment_applied', targetType: 'player', targetId: req.playerId, requestId,
        metadata: { adjustmentId: id, currency: req.currency, delta: num(req.delta), balanceAfter: num(entry.balanceAfter) } }, tx);
      return updated;
    });
    return { ...result, delta: num(result.delta) };
  }

  async decide(admin: AdminPrincipal, id: string, approve: boolean, note?: string, requestId?: string) {
    const req = await this.db.adjustmentRequest.findUnique({ where: { id } });
    if (!req) throw notFound('ADJUSTMENT_NOT_FOUND', 'adjustment request not found');
    if (req.status !== 'PENDING') throw conflict('NOT_PENDING', `adjustment request is ${req.status}`);
    if (req.requestedByAdminId === admin.id) throw forbidden('SELF_APPROVAL_FORBIDDEN', 'the requester cannot decide their own adjustment (dual control)');
    if (req.currency === 'PREMIUM' && !hasPermission(admin.role, 'wallet:adjust_premium')) throw forbidden('FORBIDDEN', 'PREMIUM adjustments need wallet:adjust_premium');
    if (approve) return this.apply(admin, id, note, requestId);
    const updated = await this.db.adjustmentRequest.update({ where: { id }, data: { status: 'REJECTED', decidedByAdminId: admin.id, decidedAt: new Date(), decisionNote: note } });
    await this.audit.record({ actor: actor(admin), action: 'wallet.adjustment_rejected', targetType: 'player', targetId: req.playerId, requestId, metadata: { adjustmentId: id, note } });
    return { ...updated, delta: num(updated.delta) };
  }

  async listAdjustments(status?: string) {
    const rows = await this.db.adjustmentRequest.findMany({ where: status ? { status: status as any } : {}, orderBy: { createdAt: 'desc' }, take: 200 });
    return rows.map((r) => ({ ...r, delta: num(r.delta) }));
  }

  async setStatus(admin: AdminPrincipal, playerId: string, b: { status?: string; reason?: string }, requestId?: string) {
    if (b.status !== 'ACTIVE' && b.status !== 'BANNED') throw badRequest('BAD_STATUS', 'status must be ACTIVE or BANNED');
    if (typeof b.reason !== 'string' || b.reason.trim().length < 5) throw badRequest('BAD_REASON', 'a reason of at least 5 characters is required');
    const p = await this.db.playerProfile.findUnique({ where: { id: playerId } });
    if (!p) throw notFound('PLAYER_NOT_FOUND', 'player not found');
    await this.db.$transaction(async (tx) => {
      await tx.account.update({ where: { id: p.accountId }, data: { status: b.status as any, banReason: b.status === 'BANNED' ? b.reason!.trim() : null } });
      if (b.status === 'BANNED') await tx.refreshToken.updateMany({ where: { accountId: p.accountId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.record({ actor: actor(admin), action: b.status === 'BANNED' ? 'player.banned' : 'player.unbanned', targetType: 'player', targetId: playerId, requestId, metadata: { reason: b.reason } }, tx);
    });
    return { playerId, status: b.status };
  }
}
