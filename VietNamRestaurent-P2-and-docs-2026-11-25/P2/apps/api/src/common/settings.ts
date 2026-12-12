export const SETTINGS = 'SETTINGS';

export interface Settings {
  playerJwtSecret: string;
  adminJwtSecret: string;
  refreshSecret: string;
  accessTtlSeconds: number;
  refreshIdleDays: number;
  adminTtlSeconds: number;
  /** |delta| up to this value by an admin who may approve is applied without a second approver. Default 0 = always dual control. */
  adjustmentAutoApplyLimit: number;
  loginMaxFailures: number;
  loginWindowSeconds: number;
  bootstrapAdminEmail?: string;
  bootstrapAdminPassword?: string;
}

export function settingsFromEnv(env: NodeJS.ProcessEnv = process.env): Settings {
  const need = (k: string) => {
    const v = env[k];
    if (!v || v.length < 32) throw new Error(`${k} must be set to a random secret of at least 32 characters`);
    return v;
  };
  return {
    playerJwtSecret: need('PLAYER_JWT_SECRET'),
    adminJwtSecret: need('ADMIN_JWT_SECRET'),
    refreshSecret: need('REFRESH_TOKEN_SECRET'),
    accessTtlSeconds: Number(env.ACCESS_TTL_SECONDS ?? 900),            // A-03.1: 15 minutes
    refreshIdleDays: Number(env.REFRESH_IDLE_DAYS ?? 30),               // A-03.1: 30 days idle
    adminTtlSeconds: Number(env.ADMIN_TTL_SECONDS ?? 8 * 3600),
    adjustmentAutoApplyLimit: Number(env.ADJUSTMENT_AUTO_APPLY_LIMIT ?? 0),
    loginMaxFailures: Number(env.ADMIN_LOGIN_MAX_FAILURES ?? 5),
    loginWindowSeconds: Number(env.ADMIN_LOGIN_WINDOW_SECONDS ?? 900),
    bootstrapAdminEmail: env.BOOTSTRAP_ADMIN_EMAIL,
    bootstrapAdminPassword: env.BOOTSTRAP_ADMIN_PASSWORD,
  };
}
