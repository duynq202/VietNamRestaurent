import { CanActivate, ExecutionContext, Injectable, SetMetadata, createParamDecorator } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminAuthService, AdminPrincipal } from './admin-auth.service';
import { Permission, hasPermission } from './permissions';
import { forbidden, unauthorized } from '../common/errors';

export const PERMISSION_KEY = 'vpr:permission';
/** Route requires the given permission (every admin route must declare one). */
export const RequirePermission = (p: Permission) => SetMetadata(PERMISSION_KEY, p);
/** Route only needs a valid admin session (e.g. /me, /logout). */
export const AnyAdmin = () => SetMetadata(PERMISSION_KEY, '*');

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly auth: AdminAuthService, private readonly reflector: Reflector) {}
  async canActivate(ctx: ExecutionContext) {
    const need = this.reflector.getAllAndOverride<Permission | '*' | undefined>(PERMISSION_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!need) throw forbidden('NO_PERMISSION_DECLARED', 'admin route without a declared permission');   // fail closed
    const req = ctx.switchToHttp().getRequest();
    const h: string = req.headers['authorization'] ?? '';
    if (!h.startsWith('Bearer ')) throw unauthorized('NO_TOKEN', 'missing bearer token');
    const admin = await this.auth.verify(h.slice(7));
    if (need !== '*' && !hasPermission(admin.role, need)) throw forbidden('FORBIDDEN', `role ${admin.role} lacks permission ${need}`);
    req.admin = admin;
    return true;
  }
}

export const CurrentAdmin = createParamDecorator((_d: unknown, ctx: ExecutionContext): AdminPrincipal => ctx.switchToHttp().getRequest().admin);
export const RequestId = createParamDecorator((_d: unknown, ctx: ExecutionContext): string | undefined => ctx.switchToHttp().getRequest().headers['x-request-id']);
