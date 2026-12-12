import { Inject, Injectable } from '@nestjs/common';
import { AdminRole } from '../generated/prisma/enums';
import { PRISMA, Db } from '../prisma/prisma.module';
import { SETTINGS, Settings } from '../common/settings';
import { hashPassword, signJwt, verifyJwt, verifyPassword } from '../common/crypto';
import { AppError, unauthorized } from '../common/errors';
import { AuditService } from './audit.service';

export interface AdminPrincipal { id: string; email: string; role: AdminRole; displayName: string }

@Injectable()
export class AdminAuthService {
  private attempts = new Map<string, { count: number; first: number }>();
  private dummyHash?: Promise<string>;

  constructor(@Inject(PRISMA) private readonly db: Db, @Inject(SETTINGS) private readonly s: Settings, private readonly audit: AuditService) {}

  /** First start only: create the initial SUPER_ADMIN from env. There is no default credential. */
  async bootstrapAdmin() {
    if (!this.s.bootstrapAdminEmail || !this.s.bootstrapAdminPassword) return;
    if ((await this.db.adminUser.count()) > 0) return;
    if (this.s.bootstrapAdminPassword.length < 12) throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters');
    const u = await this.db.adminUser.create({
      data: { email: this.s.bootstrapAdminEmail.toLowerCase(), displayName: 'Super Admin', role: 'SUPER_ADMIN', passwordHash: await hashPassword(this.s.bootstrapAdminPassword) },
    });
    await this.audit.record({ actor: { type: 'SYSTEM' }, action: 'admin.bootstrap', targetType: 'admin_user', targetId: u.id });
  }

  private throttle(email: string) {
    const now = Date.now(), w = this.s.loginWindowSeconds * 1000;
    const a = this.attempts.get(email);
    if (a && now - a.first > w) this.attempts.delete(email);
    const cur = this.attempts.get(email);
    if (cur && cur.count >= this.s.loginMaxFailures) throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'too many failed sign-in attempts, try again later');
  }
  private fail(email: string) {
    const a = this.attempts.get(email) ?? { count: 0, first: Date.now() };
    a.count++; this.attempts.set(email, a);
  }

  async login(emailRaw: string, password: string, requestId?: string) {
    const email = (emailRaw ?? '').toLowerCase().trim();
    this.throttle(email);
    const user = await this.db.adminUser.findUnique({ where: { email } });
    this.dummyHash ??= hashPassword('dummy-password-for-timing');
    const ok = user ? await verifyPassword(password ?? '', user.passwordHash) : (await verifyPassword(password ?? '', await this.dummyHash), false);
    if (!user || !ok || user.status !== 'ACTIVE') {
      this.fail(email);
      await this.audit.record({ actor: { type: 'ADMIN', email }, action: 'admin.login_failed', requestId });
      throw unauthorized('BAD_CREDENTIALS', 'invalid email or password');
    }
    this.attempts.delete(email);
    await this.db.adminUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.audit.record({ actor: { type: 'ADMIN', id: user.id, email: user.email }, action: 'admin.login', requestId });
    const token = signJwt({ typ: 'admin', sub: user.id, role: user.role, tv: user.tokenVersion }, this.s.adminJwtSecret, this.s.adminTtlSeconds);
    return { token, expiresIn: this.s.adminTtlSeconds, admin: { id: user.id, email: user.email, displayName: user.displayName, role: user.role } };
  }

  async verify(token: string): Promise<AdminPrincipal> {
    const p = verifyJwt<{ typ: string; sub: string; tv: number }>(token, this.s.adminJwtSecret);
    if (!p || p.typ !== 'admin') throw unauthorized('INVALID_TOKEN', 'invalid or expired admin token');
    const u = await this.db.adminUser.findUnique({ where: { id: p.sub } });
    if (!u || u.status !== 'ACTIVE' || u.tokenVersion !== p.tv) throw unauthorized('SESSION_REVOKED', 'admin session is no longer valid');
    return { id: u.id, email: u.email, role: u.role, displayName: u.displayName };
  }

  async logout(admin: AdminPrincipal, requestId?: string) {
    await this.db.adminUser.update({ where: { id: admin.id }, data: { tokenVersion: { increment: 1 } } });
    await this.audit.record({ actor: { type: 'ADMIN', id: admin.id, email: admin.email }, action: 'admin.logout', requestId });
  }
}
