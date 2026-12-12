import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, newPlayer, authz } from './harness';
import { PlayerAuthService } from '../src/auth/player-auth.service';

const refresh = (t: any, refreshToken: string) => t.http().post('/v1/auth/refresh').send({ refreshToken });

test('refresh rotates the token; the old one is only valid inside the safe-retry window (A-03.3)', async () => {
  const t = await createApp();
  try {
    const p = await newPlayer(t);
    const r1 = await refresh(t, p.refreshToken);
    assert.equal(r1.status, 200); assert.notEqual(r1.body.refreshToken, p.refreshToken);
    assert.equal((await t.http().get('/v1/wallet').set(authz(r1.body.accessToken))).status, 200);
    const retry = await refresh(t, p.refreshToken);
    assert.equal(retry.status, 200); assert.equal(retry.body.refreshToken, r1.body.refreshToken);
    const r2 = await refresh(t, r1.body.refreshToken);
    assert.equal(r2.status, 200);
    const [oldId] = p.refreshToken.split('.');
    await t.prisma.refreshToken.update({ where: { id: oldId }, data: { rotatedAt: new Date(Date.now() - 60_000) } });
    const replay = await refresh(t, p.refreshToken);
    assert.equal(replay.status, 401); assert.equal(replay.body.code, 'REFRESH_REUSED');
    assert.equal((await refresh(t, r2.body.refreshToken)).status, 401);
  } finally { await t.close(); }
});

test('invalid, expired-idle and revoked refresh tokens are rejected', async () => {
  const t = await createApp();
  try {
    const p = await newPlayer(t);
    assert.equal((await refresh(t, 'nonsense')).status, 401);
    const [id, secret] = p.refreshToken.split('.');
    assert.equal((await refresh(t, `${id}.${secret}x`)).status, 401);
    await t.prisma.refreshToken.update({ where: { id }, data: { lastUsedAt: new Date(Date.now() - 31 * 86_400_000) } });
    const idle = await refresh(t, p.refreshToken);
    assert.equal(idle.status, 401); assert.equal(idle.body.code, 'REFRESH_EXPIRED');
    const q = await newPlayer(t, 'Q');
    await t.http().post('/v1/auth/logout').send({ refreshToken: q.refreshToken });
    assert.equal((await refresh(t, q.refreshToken)).status, 401);
  } finally { await t.close(); }
});

test('one active device per account: a new session revokes the previous one (A-02.3)', async () => {
  const t = await createApp();
  try {
    const p = await newPlayer(t);
    const svc = t.get<PlayerAuthService>(PlayerAuthService);
    const acc = await t.prisma.playerProfile.findUniqueOrThrow({ where: { id: p.playerId } });
    const second = await svc.startSession({ accountId: acc.accountId, playerId: p.playerId });
    assert.equal((await refresh(t, p.refreshToken)).status, 401);
    assert.equal((await refresh(t, second.refreshToken)).status, 200);
  } finally { await t.close(); }
});

test('access tokens: tampered and expired tokens are refused', async () => {
  const t = await createApp({ accessTtlSeconds: -10 });
  try {
    const p = await newPlayer(t);
    assert.equal((await t.http().get('/v1/wallet').set(p.auth)).status, 401);
    assert.equal((await t.http().get('/v1/wallet').set(authz('a.b.c'))).status, 401);
  } finally { await t.close(); }
});
