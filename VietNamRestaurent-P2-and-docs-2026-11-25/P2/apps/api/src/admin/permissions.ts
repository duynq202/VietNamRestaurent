import { AdminRole } from '../generated/prisma/enums';

export type Permission =
  | 'dashboard:read' | 'config:read' | 'config:write' | 'config:approve'
  | 'player:read' | 'player:read_pii' | 'player:ban'
  | 'wallet:adjust' | 'wallet:adjust_premium' | 'wallet:approve'
  | 'audit:read' | 'flags:read' | 'flags:write' | 'admin:manage';

const ALL: Permission[] = [
  'dashboard:read', 'config:read', 'config:write', 'config:approve', 'player:read', 'player:read_pii', 'player:ban',
  'wallet:adjust', 'wallet:adjust_premium', 'wallet:approve', 'audit:read', 'flags:read', 'flags:write', 'admin:manage',
];

/** Role -> permissions (SRS section 10: RBAC for admin operations). */
export const ROLE_PERMISSIONS: Record<AdminRole, Permission[]> = {
  SUPER_ADMIN: ALL,
  ECONOMY_ADMIN: ['dashboard:read', 'config:read', 'config:write', 'config:approve', 'player:read', 'wallet:approve', 'audit:read', 'flags:read'],
  SUPPORT: ['dashboard:read', 'config:read', 'player:read', 'player:read_pii', 'player:ban', 'wallet:adjust', 'flags:read'],
  AUDITOR: ['dashboard:read', 'config:read', 'player:read', 'audit:read', 'flags:read'],
};

export const hasPermission = (role: AdminRole, p: Permission) => ROLE_PERMISSIONS[role].includes(p);
