import { Inject, Injectable } from '@nestjs/common';
import { BALANCE_V1, BalanceConfig, diffConfigs, economySummary, levelTable, validateBalanceConfig } from '@vpr/game-core';
import { PRISMA, Db } from '../prisma/prisma.module';
import { AuditService, Actor } from '../admin/audit.service';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';

export interface AdminRef { id: string; email: string }
const actorOf = (a: AdminRef): Actor => ({ type: 'ADMIN', id: a.id, email: a.email });

export const DEFAULT_FLAGS: { key: string; description: string }[] = [
  { key: 'checkout_enabled', description: 'Enable real-money checkout (independent of gameplay; SRS 6.3). Off until PSP sign-off.' },
  { key: 'multiplayer_enabled', description: 'Enable realtime co-presence rooms.' },
  { key: 'maintenance_mode', description: 'Reject player write requests with 503 while on.' },
];

@Injectable()
export class BalanceService {
  private cache: { id: string; version: number; config: BalanceConfig } | null = null;

  constructor(@Inject(PRISMA) private readonly db: Db, private readonly audit: AuditService) {}

  /** Seeds balance v1 and default feature flags on a fresh database. */
  async ensureBootstrap() {
    const count = await this.db.balanceConfigVersion.count();
    if (count === 0) {
      await this.db.balanceConfigVersion.create({
        data: { version: 1, label: BALANCE_V1.label, status: 'PUBLISHED', payload: BALANCE_V1 as any, createdByAdminId: 'system',
          publishedAt: new Date(), notes: 'Seeded from docs/APPROVED_TABLES.md (decisions up to 13/11/2026).' },
      });
      await this.audit.record({ actor: { type: 'SYSTEM' }, action: 'config.bootstrap', targetType: 'balance_config', targetId: '1' });
    }
    for (const f of DEFAULT_FLAGS) {
      await this.db.featureFlag.upsert({ where: { key: f.key }, update: {}, create: { key: f.key, enabled: false, description: f.description } });
    }
  }

  invalidate() { this.cache = null; }

  async getPublished() {
    if (this.cache) return this.cache;
    let row = await this.db.balanceConfigVersion.findFirst({ where: { status: 'PUBLISHED' } });
    if (!row) { await this.ensureBootstrap(); row = await this.db.balanceConfigVersion.findFirst({ where: { status: 'PUBLISHED' } }); }
    if (!row) throw new Error('no published balance config');
    this.cache = { id: row.id, version: row.version, config: row.payload as unknown as BalanceConfig };
    return this.cache;
  }

  list() {
    return this.db.balanceConfigVersion.findMany({
      orderBy: { version: 'desc' },
      select: { id: true, version: true, label: true, status: true, notes: true, createdByAdminId: true, submittedAt: true,
        reviewedByAdminId: true, reviewedAt: true, reviewNote: true, publishedAt: true, createdAt: true, updatedAt: true },
    });
  }

  async get(id: string) {
    const row = await this.db.balanceConfigVersion.findUnique({ where: { id } });
    if (!row) throw notFound('CONFIG_NOT_FOUND', 'balance config version not found');
    return row;
  }

  async createDraft(admin: AdminRef, input: { baseId?: string; label?: string; notes?: string }) {
    const base = input.baseId ? await this.get(input.baseId) : await this.get((await this.getPublished()).id);
    const max = await this.db.balanceConfigVersion.aggregate({ _max: { version: true } });
    const version = (max._max.version ?? 0) + 1;
    let row;
    try {
      row = await this.db.balanceConfigVersion.create({
        data: { version, label: input.label?.trim() || `${(base.payload as any).label ?? 'balance'} (draft v${version})`,
          status: 'DRAFT', payload: JSON.parse(JSON.stringify(base.payload)), baseVersionId: base.id,
          createdByAdminId: admin.id, notes: input.notes },
      });
    } catch (e: any) {
      if (e?.code === 'P2002') throw conflict('VERSION_CONFLICT', 'another draft was created at the same time, retry');
      throw e;
    }
    await this.audit.record({ actor: actorOf(admin), action: 'config.draft_created', targetType: 'balance_config', targetId: row.id, metadata: { version, baseVersionId: base.id } });
    return row;
  }

  async updateDraft(admin: AdminRef, id: string, input: { payload?: unknown; label?: string; notes?: string }) {
    const row = await this.get(id);
    if (row.status !== 'DRAFT') throw conflict('NOT_A_DRAFT', `only DRAFT versions are editable (status ${row.status})`);
    const changes = input.payload === undefined ? 0 : diffConfigs(row.payload, input.payload).length;
    const updated = await this.db.balanceConfigVersion.update({
      where: { id },
      data: { payload: input.payload === undefined ? undefined : (input.payload as any), label: input.label, notes: input.notes, updatedAt: new Date() },
    });
    await this.audit.record({ actor: actorOf(admin), action: 'config.draft_updated', targetType: 'balance_config', targetId: id, metadata: { changedPaths: changes } });
    return updated;
  }

  async validate(id: string) {
    const row = await this.get(id);
    return validateBalanceConfig(row.payload);
  }

  async submit(admin: AdminRef, id: string) {
    const row = await this.get(id);
    if (row.status !== 'DRAFT') throw conflict('NOT_A_DRAFT', `only DRAFT versions can be submitted (status ${row.status})`);
    const v = validateBalanceConfig(row.payload);
    if (!v.ok) throw badRequest('CONFIG_INVALID', 'config has validation errors', v.issues);
    const updated = await this.db.balanceConfigVersion.update({ where: { id }, data: { status: 'IN_REVIEW', submittedAt: new Date(), updatedAt: new Date() } });
    await this.audit.record({ actor: actorOf(admin), action: 'config.submitted', targetType: 'balance_config', targetId: id });
    return updated;
  }

  /** Maker-checker: the approver must differ from the author. Publishing archives the previous PUBLISHED version. */
  async approve(admin: AdminRef, id: string, note?: string) {
    const row = await this.get(id);
    if (row.status !== 'IN_REVIEW') throw conflict('NOT_IN_REVIEW', `only IN_REVIEW versions can be approved (status ${row.status})`);
    if (row.createdByAdminId === admin.id) throw forbidden('SELF_APPROVAL_FORBIDDEN', 'the author cannot approve their own config (dual control)');
    const v = validateBalanceConfig(row.payload);
    if (!v.ok) throw badRequest('CONFIG_INVALID', 'config has validation errors', v.issues);
    const published = await this.db.$transaction(async (tx) => {
      await tx.balanceConfigVersion.updateMany({ where: { status: 'PUBLISHED' }, data: { status: 'ARCHIVED' } });
      return tx.balanceConfigVersion.update({
        where: { id }, data: { status: 'PUBLISHED', reviewedByAdminId: admin.id, reviewedAt: new Date(), reviewNote: note, publishedAt: new Date(), updatedAt: new Date() },
      });
    });
    this.invalidate();
    await this.audit.record({ actor: actorOf(admin), action: 'config.published', targetType: 'balance_config', targetId: id, metadata: { version: published.version, note } });
    return published;
  }

  async reject(admin: AdminRef, id: string, note?: string) {
    const row = await this.get(id);
    if (row.status !== 'IN_REVIEW') throw conflict('NOT_IN_REVIEW', `only IN_REVIEW versions can be rejected (status ${row.status})`);
    if (row.createdByAdminId === admin.id) throw forbidden('SELF_APPROVAL_FORBIDDEN', 'the author cannot review their own config');
    const updated = await this.db.balanceConfigVersion.update({ where: { id }, data: { status: 'REJECTED', reviewedByAdminId: admin.id, reviewedAt: new Date(), reviewNote: note, updatedAt: new Date() } });
    await this.audit.record({ actor: actorOf(admin), action: 'config.rejected', targetType: 'balance_config', targetId: id, metadata: { note } });
    return updated;
  }

  async diff(id: string, againstId?: string) {
    const row = await this.get(id);
    const other = await this.get(againstId ?? row.baseVersionId ?? (await this.getPublished()).id);
    return { from: { id: other.id, version: other.version }, to: { id: row.id, version: row.version }, changes: diffConfigs(other.payload, row.payload) };
  }

  async analytics(id: string) {
    const row = await this.get(id);
    const v = validateBalanceConfig(row.payload);
    if (!v.ok) throw badRequest('CONFIG_INVALID', 'analytics need a valid config', v.issues);
    const cfg = row.payload as unknown as BalanceConfig;
    return { summary: economySummary(cfg), levels: levelTable(cfg) };
  }
}
