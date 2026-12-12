import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { createTestDb } from './db';
import { PRISMA } from '../src/prisma/prisma.module';
import { SETTINGS, Settings } from '../src/common/settings';
import { BOOTSTRAP, Bootstrap, CONTROLLERS, CORE_PROVIDERS, requestIdMiddleware } from '../src/app.module';

export const ADMIN_EMAIL = 'root@example.test';
export const ADMIN_PASSWORD = 'correct-horse-battery-staple';

export const TEST_SETTINGS: Settings = {
  playerJwtSecret: 'p'.repeat(40), adminJwtSecret: 'a'.repeat(40), refreshSecret: 'r'.repeat(40),
  accessTtlSeconds: 900, refreshIdleDays: 30, adminTtlSeconds: 3600, adjustmentAutoApplyLimit: 0,
  loginMaxFailures: 5, loginWindowSeconds: 900, bootstrapAdminEmail: ADMIN_EMAIL, bootstrapAdminPassword: ADMIN_PASSWORD,
};

export async function createApp(overrides: Partial<Settings> = {}) {
  const db = await createTestDb();
  const mod = await Test.createTestingModule({
    controllers: CONTROLLERS,
    providers: [{ provide: PRISMA, useValue: db.prisma }, { provide: SETTINGS, useValue: { ...TEST_SETTINGS, ...overrides } }, ...CORE_PROVIDERS, BOOTSTRAP],
  }).compile();
  const app: INestApplication = mod.createNestApplication();
  app.use(requestIdMiddleware);
  await app.init();
  await mod.get(Bootstrap).run();
  const http = () => request(app.getHttpServer());
  return {
    app, db, prisma: db.prisma, http, get: <T>(t: any) => mod.get<T>(t),
    close: async () => { await app.close(); await db.close(); },
  };
}
export type TestApp = Awaited<ReturnType<typeof createApp>>;

export async function adminLogin(t: TestApp, email = ADMIN_EMAIL, password = ADMIN_PASSWORD) {
  const r = await t.http().post('/admin/v1/auth/login').send({ email, password });
  return { status: r.status, token: r.body.token as string, body: r.body };
}
export const authz = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Creates an admin through the API as the bootstrap super admin and returns a logged-in token. */
export async function makeAdmin(t: TestApp, root: string, email: string, role: string, password = 'another-long-password-1') {
  const c = await t.http().post('/admin/v1/admins').set(authz(root)).send({ email, role, password, displayName: email });
  if (c.status !== 201) throw new Error(`admin create failed ${c.status} ${JSON.stringify(c.body)}`);
  return { id: c.body.id as string, token: (await adminLogin(t, email, password)).token };
}

export async function newPlayer(t: TestApp, name = 'Tester') {
  const r = await t.http().post('/v1/auth/guest').send({ displayName: name });
  if (r.status !== 201) throw new Error(`guest failed ${r.status} ${JSON.stringify(r.body)}`);
  return { ...r.body, auth: authz(r.body.accessToken) as Record<string, string>, playerId: r.body.player.playerId as string };
}
let k = 0;
export const key = () => `req-${Date.now()}-${++k}-${Math.random().toString(36).slice(2, 8)}`;
