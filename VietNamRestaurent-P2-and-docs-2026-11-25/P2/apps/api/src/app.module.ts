import { Inject, MiddlewareConsumer, Module, NestModule, OnModuleInit, Provider } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaModule } from './prisma/prisma.module';
import { SETTINGS, settingsFromEnv } from './common/settings';
import { AuditService } from './admin/audit.service';
import { BalanceService } from './balance/balance.service';
import { EconomyService } from './economy/economy.service';
import { PlayerAuthService } from './auth/player-auth.service';
import { PlayerController } from './auth/player.controller';
import { PlayerGuard } from './auth/player.guard';
import { AdminAuthService } from './admin/admin-auth.service';
import { AdminGuard } from './admin/admin.guard';
import { AdminOpsService } from './admin/admin-ops.service';
import { PlayersAdminService } from './admin/players-admin.service';
import { AdminAuthController, AdminController } from './admin/admin.controller';

export const CORE_PROVIDERS: Provider[] = [
  AuditService, BalanceService, EconomyService, PlayerAuthService, PlayerGuard, AdminAuthService, AdminGuard, AdminOpsService, PlayersAdminService,
];
export const CONTROLLERS = [PlayerController, AdminAuthController, AdminController];

/** Seeds the balance config / feature flags and the first SUPER_ADMIN (from env) on startup. */
export class Bootstrap {
  constructor(private readonly balance: BalanceService, private readonly admins: AdminAuthService) {}
  async run() { await this.balance.ensureBootstrap(); await this.admins.bootstrapAdmin(); }
}
export const BOOTSTRAP: Provider = {
  provide: Bootstrap, useFactory: (b: BalanceService, a: AdminAuthService) => new Bootstrap(b, a), inject: [BalanceService, AdminAuthService],
};

export function requestIdMiddleware(req: any, res: any, next: () => void) {
  req.headers['x-request-id'] ??= randomUUID();
  res.setHeader('x-request-id', req.headers['x-request-id']);
  next();
}

@Module({
  imports: [PrismaModule],
  controllers: CONTROLLERS,
  providers: [{ provide: SETTINGS, useFactory: () => settingsFromEnv() }, ...CORE_PROVIDERS, BOOTSTRAP],
})
export class AppModule implements NestModule, OnModuleInit {
  constructor(@Inject(Bootstrap) private readonly boot: Bootstrap) {}
  async onModuleInit() { await this.boot.run(); }
  configure(c: MiddlewareConsumer) { c.apply(requestIdMiddleware).forRoutes('*'); }
}
