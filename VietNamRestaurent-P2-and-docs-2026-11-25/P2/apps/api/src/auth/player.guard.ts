import { CanActivate, ExecutionContext, Inject, Injectable, createParamDecorator } from '@nestjs/common';
import { PlayerAuthService, PlayerPrincipal } from './player-auth.service';
import { PRISMA, Db } from '../prisma/prisma.module';
import { unauthorized, unavailable } from '../common/errors';

@Injectable()
export class PlayerGuard implements CanActivate {
  constructor(private readonly auth: PlayerAuthService, @Inject(PRISMA) private readonly db: Db) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const h: string = req.headers['authorization'] ?? '';
    if (!h.startsWith('Bearer ')) throw unauthorized('NO_TOKEN', 'missing bearer token');
    req.player = await this.auth.verifyAccess(h.slice(7));
    if (req.method !== 'GET') {
      const flag = await this.db.featureFlag.findUnique({ where: { key: 'maintenance_mode' } });
      if (flag?.enabled) throw unavailable('MAINTENANCE', 'the game is in maintenance mode');
    }
    return true;
  }
}

export const CurrentPlayer = createParamDecorator((_d: unknown, ctx: ExecutionContext): PlayerPrincipal => ctx.switchToHttp().getRequest().player);
