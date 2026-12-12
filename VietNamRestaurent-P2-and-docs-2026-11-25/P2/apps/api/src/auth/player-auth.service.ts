import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PRISMA, Db } from '../prisma/prisma.module';
import { EconomyService } from '../economy/economy.service';
import { BalanceService } from '../balance/balance.service';
import { SETTINGS, Settings } from '../common/settings';
import { hmacHex, randomHex, sha256Hex, signJwt, uuidFromHex, verifyJwt } from '../common/crypto';
import { forbidden, unauthorized } from '../common/errors';

export interface PlayerPrincipal { accountId: string; playerId: string }
export interface TokenPair { accessToken: string; refreshToken: string; expiresIn: number }

/**
 * Session design (A-03): 15 min access JWT, rotating refresh token, 30 days idle expiry, safe-retry window,
 * reuse detection, and one active device per account (a new login revokes the old sessions).
 */
@Injectable()
export class PlayerAuthService {
  constructor(@Inject(PRISMA) private readonly db: Db, @Inject(SETTINGS) private readonly s: Settings,
    private readonly economy: EconomyService, private readonly balance: BalanceService) {}

  private access(p: PlayerPrincipal) {
    return signJwt({ typ: 'player', sub: p.accountId, pid: p.playerId }, this.s.playerJwtSecret, this.s.accessTtlSeconds);
  }

  async guest(displayName?: string) {
    const p = await this.economy.createPlayer(displayName, 'GUEST');
    const tokens = await this.startSession({ accountId: p.accountId, playerId: p.playerId });
    return { ...tokens, player: { playerId: p.playerId, displayName: p.displayName, restaurantId: p.restaurantId } };
  }

  /** Starts a new session family; every other session of the account is revoked immediately (A-02.3). */
  async startSession(p: PlayerPrincipal): Promise<TokenPair> {
    const now = new Date();
    await this.db.refreshToken.updateMany({ where: { accountId: p.accountId, revokedAt: null }, data: { revokedAt: now } });
    const id = randomUUID(), secret = randomHex(32);
    await this.db.refreshToken.create({ data: { id, accountId: p.accountId, familyId: randomUUID(), secretHash: sha256Hex(secret), createdAt: now, lastUsedAt: now } });
    return { accessToken: this.access(p), refreshToken: `${id}.${secret}`, expiresIn: this.s.accessTtlSeconds };
  }

  private child(parentId: string, parentSecret: string) {
    const d = hmacHex(this.s.refreshSecret, `${parentId}:${parentSecret}`);
    return { id: uuidFromHex(d), secret: hmacHex(this.s.refreshSecret, `${d}:secret`) };
  }

  async refresh(token: string): Promise<TokenPair> {
    const [id, secret] = (token ?? '').split('.');
    if (!id || !secret) throw unauthorized('INVALID_REFRESH', 'invalid refresh token');
    const row = await this.db.refreshToken.findUnique({ where: { id } });
    if (!row || sha256Hex(secret) !== row.secretHash) throw unauthorized('INVALID_REFRESH', 'invalid refresh token');
    const account = await this.db.account.findUnique({ where: { id: row.accountId }, include: { profile: true } });
    if (!account?.profile) throw unauthorized('INVALID_REFRESH', 'invalid refresh token');
    if (account.status === 'BANNED') throw forbidden('ACCOUNT_BANNED', 'this account is banned');
    if (row.revokedAt) throw unauthorized('REFRESH_REVOKED', 'session was revoked');
    const now = Date.now();
    if (now - row.lastUsedAt.getTime() > this.s.refreshIdleDays * 86_400_000) {
      await this.db.refreshToken.updateMany({ where: { familyId: row.familyId }, data: { revokedAt: new Date() } });
      throw unauthorized('REFRESH_EXPIRED', 'session expired after being idle');
    }
    const principal = { accountId: account.id, playerId: account.profile.id };
    const next = this.child(row.id, secret);
    const reply = () => ({ accessToken: this.access(principal), refreshToken: `${next.id}.${next.secret}`, expiresIn: this.s.accessTtlSeconds });

    if (!row.rotatedAt) {
      const won = await this.db.$transaction(async (tx) => {
        const r = await tx.refreshToken.updateMany({ where: { id: row.id, rotatedAt: null }, data: { rotatedAt: new Date(now), lastUsedAt: new Date(now) } });
        if (r.count === 0) return false;
        await tx.refreshToken.create({ data: { id: next.id, accountId: row.accountId, familyId: row.familyId, secretHash: sha256Hex(next.secret), parentId: row.id, createdAt: new Date(now), lastUsedAt: new Date(now) } });
        await tx.account.update({ where: { id: row.accountId }, data: { lastSeenAt: new Date(now) } });
        return true;
      });
      if (won) return reply();
      return this.retryOrReuse(row.familyId, (await this.db.refreshToken.findUniqueOrThrow({ where: { id } })).rotatedAt!, now, reply);
    }
    return this.retryOrReuse(row.familyId, row.rotatedAt, now, reply);
  }

  /** Safe retry: inside the window the SAME next token is returned; outside it, replay of a rotated token revokes the family. */
  private async retryOrReuse(familyId: string, rotatedAt: Date, now: number, reply: () => TokenPair): Promise<TokenPair> {
    const { config } = await this.balance.getPublished();
    if (now - rotatedAt.getTime() <= config.security.refreshRetryWindowSeconds * 1000) return reply();
    await this.db.refreshToken.updateMany({ where: { familyId }, data: { revokedAt: new Date() } });
    throw unauthorized('REFRESH_REUSED', 'refresh token reuse detected; the session was revoked');
  }

  async logout(token: string) {
    const [id, secret] = (token ?? '').split('.');
    const row = id ? await this.db.refreshToken.findUnique({ where: { id } }) : null;
    if (row && secret && sha256Hex(secret) === row.secretHash) {
      await this.db.refreshToken.updateMany({ where: { familyId: row.familyId }, data: { revokedAt: new Date() } });
    }
  }

  async verifyAccess(token: string): Promise<PlayerPrincipal> {
    const p = verifyJwt<{ typ: string; sub: string; pid: string }>(token, this.s.playerJwtSecret);
    if (!p || p.typ !== 'player') throw unauthorized('INVALID_TOKEN', 'invalid or expired access token');
    const account = await this.db.account.findUnique({ where: { id: p.sub } });
    if (!account) throw unauthorized('INVALID_TOKEN', 'invalid or expired access token');
    if (account.status === 'BANNED') throw forbidden('ACCOUNT_BANNED', 'this account is banned');
    return { accountId: p.sub, playerId: p.pid };
  }
}
