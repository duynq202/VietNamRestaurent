import { Inject, Injectable } from '@nestjs/common';
import { PRISMA, Db } from '../prisma/prisma.module';
import { AuditService } from './audit.service';
import { AdminPrincipal } from './admin-auth.service';
import { hashPassword } from '../common/crypto';
import { badRequest, conflict, notFound } from '../common/errors';
import { num } from '../economy/economy.service';

const actor = (a: AdminPrincipal) => ({ type: 'ADMIN' as const, id: a.id, email: a.email });
const ROLES = ['SUPER_ADMIN', 'ECONOMY_ADMIN', 'SUPPORT', 'AUDITOR'];

@Injectable()
export class AdminOpsService {
  constructor(@Inject(PRISMA) private readonly db: Db, private readonly audit: AuditService) {}

  async dashboard() {
    const since = new Date(Date.now() - 24 * 3600 * 1000);
    const [players, banned, restaurants, balances, vol, pendingAdj, inReview, published, flags, recent] = await Promise.all([
      this.db.playerProfile.count(), this.db.account.count({ where: { status: 'BANNED' } }), this.db.restaurant.count(),
      this.db.currencyBalance.groupBy({ by: ['currency'], _sum: { balance: true } }),
      this.db.walletLedger.findMany({ where: { createdAt: { gte: since } }, select: { delta: true, currency: true } }),
      this.db.adjustmentRequest.count({ where: { status: 'PENDING' } }), this.db.balanceConfigVersion.count({ where: { status: 'IN_REVIEW' } }),
      this.db.balanceConfigVersion.findFirst({ where: { status: 'PUBLISHED' }, select: { id: true, version: true, label: true, publishedAt: true } }),
      this.db.featureFlag.findMany({ orderBy: { key: 'asc' } }),
      this.db.auditEvent.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 8 }),
    ]);
    const levels = await this.db.restaurant.groupBy({ by: ['level'], _count: { _all: true }, orderBy: { level: 'asc' } });
    const vol24: Record<string, { in: number; out: number }> = {};
    for (const r of vol) { const v = (vol24[r.currency] ??= { in: 0, out: 0 }); const d = num(r.delta); if (d > 0) v.in += d; else v.out += -d; }
    return {
      players, bannedPlayers: banned, restaurants,
      totalBalances: Object.fromEntries(balances.map((b) => [b.currency, num(b._sum.balance ?? 0n)])),
      ledgerVolume24h: vol24, pendingAdjustments: pendingAdj, configsInReview: inReview, publishedConfig: published,
      levelDistribution: levels.map((l) => ({ level: l.level, count: l._count._all })),
      flags: flags.map((f) => ({ key: f.key, enabled: f.enabled })), recentAudit: recent,
    };
  }

  async auditList(q: { actorId?: string; action?: string; targetType?: string; targetId?: string; from?: string; to?: string; limit?: number; before?: string }) {
    const limit = Math.min(Math.max(q.limit ?? 50, 1), 200);
    const cursor = q.before ? await this.db.auditEvent.findUnique({ where: { id: q.before } }) : null;
    const where: any = {
      actorId: q.actorId || undefined, action: q.action ? { contains: q.action } : undefined, targetType: q.targetType || undefined, targetId: q.targetId || undefined,
      createdAt: { gte: q.from ? new Date(q.from) : undefined, lte: q.to ? new Date(q.to) : undefined },
      ...(cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] } : {}),
    };
    const rows = await this.db.auditEvent.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit + 1 });
    const items = rows.slice(0, limit);
    return { items, nextCursor: rows.length > limit ? items[items.length - 1].id : null };
  }

  flags() { return this.db.featureFlag.findMany({ orderBy: { key: 'asc' } }); }

  async setFlag(admin: AdminPrincipal, key: string, enabled: boolean, requestId?: string) {
    if (typeof enabled !== 'boolean') throw badRequest('BAD_INPUT', 'enabled must be a boolean');
    const f = await this.db.featureFlag.findUnique({ where: { key } });
    if (!f) throw notFound('FLAG_NOT_FOUND', 'unknown feature flag');
    const updated = await this.db.featureFlag.update({ where: { key }, data: { enabled, updatedByAdminId: admin.id, updatedAt: new Date() } });
    await this.audit.record({ actor: actor(admin), action: 'flag.changed', targetType: 'feature_flag', targetId: key, requestId, metadata: { from: f.enabled, to: enabled } });
    return updated;
  }

  async listAdmins() {
    const rows = await this.db.adminUser.findMany({ orderBy: { createdAt: 'asc' } });
    return rows.map(({ passwordHash, ...r }) => { void passwordHash; return r; });
  }

  async createAdmin(admin: AdminPrincipal, b: { email?: string; displayName?: string; role?: string; password?: string }, requestId?: string) {
    if (!b.email || !/^\S+@\S+\.\S+$/.test(b.email)) throw badRequest('BAD_EMAIL', 'a valid email is required');
    if (!b.role || !ROLES.includes(b.role)) throw badRequest('BAD_ROLE', `role must be one of ${ROLES.join(', ')}`);
    if (!b.password || b.password.length < 12) throw badRequest('WEAK_PASSWORD', 'password must be at least 12 characters');
    if (await this.db.adminUser.findUnique({ where: { email: b.email.toLowerCase() } })) throw conflict('EMAIL_TAKEN', 'an admin with this email exists');
    const u = await this.db.adminUser.create({ data: { email: b.email.toLowerCase(), displayName: b.displayName?.trim() || b.email, role: b.role as any, passwordHash: await hashPassword(b.password) } });
    await this.audit.record({ actor: actor(admin), action: 'admin.created', targetType: 'admin_user', targetId: u.id, requestId, metadata: { email: u.email, role: u.role } });
    const { passwordHash, ...safe } = u; void passwordHash; return safe;
  }

  async updateAdmin(admin: AdminPrincipal, id: string, b: { role?: string; status?: string; password?: string }, requestId?: string) {
    const u = await this.db.adminUser.findUnique({ where: { id } });
    if (!u) throw notFound('ADMIN_NOT_FOUND', 'admin not found');
    const data: any = {};
    if (b.role) { if (!ROLES.includes(b.role)) throw badRequest('BAD_ROLE', 'invalid role'); data.role = b.role; }
    if (b.status) { if (b.status !== 'ACTIVE' && b.status !== 'DISABLED') throw badRequest('BAD_STATUS', 'invalid status'); data.status = b.status; }
    if (b.password) { if (b.password.length < 12) throw badRequest('WEAK_PASSWORD', 'password must be at least 12 characters'); data.passwordHash = await hashPassword(b.password); }
    const losesSuper = u.role === 'SUPER_ADMIN' && ((data.role && data.role !== 'SUPER_ADMIN') || data.status === 'DISABLED');
    if (losesSuper && (await this.db.adminUser.count({ where: { role: 'SUPER_ADMIN', status: 'ACTIVE' } })) <= 1) throw conflict('LAST_SUPER_ADMIN', 'cannot demote or disable the last active SUPER_ADMIN');
    const updated = await this.db.adminUser.update({ where: { id }, data: { ...data, ...(Object.keys(data).length ? { tokenVersion: { increment: 1 } } : {}) } });
    await this.audit.record({ actor: actor(admin), action: 'admin.updated', targetType: 'admin_user', targetId: id, requestId, metadata: { role: b.role, status: b.status, passwordChanged: !!b.password } });
    const { passwordHash, ...safe } = updated; void passwordHash; return safe;
  }
}
