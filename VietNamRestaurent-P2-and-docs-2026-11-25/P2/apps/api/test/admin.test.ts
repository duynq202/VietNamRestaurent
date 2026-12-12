import test from 'node:test';
import assert from 'node:assert/strict';
import { BALANCE_V1 } from '@vpr/game-core';
import { createApp, adminLogin, authz, makeAdmin, newPlayer, key, ADMIN_EMAIL, ADMIN_PASSWORD, TestApp } from './harness';

async function setup() {
  const t = await createApp();
  const root = (await adminLogin(t)).token;
  const editor = await makeAdmin(t, root, 'editor@example.test', 'ECONOMY_ADMIN');
  const support = await makeAdmin(t, root, 'support@example.test', 'SUPPORT');
  const auditor = await makeAdmin(t, root, 'auditor@example.test', 'AUDITOR');
  return { t, root, editor, support, auditor };
}
const auditActions = async (t: TestApp) => (await t.prisma.auditEvent.findMany({ orderBy: { createdAt: 'asc' } })).map((e) => e.action);

test('admin login: bootstrap admin, bad credentials audited, lockout after repeated failures', async () => {
  const t = await createApp({ loginMaxFailures: 3 });
  try {
    const ok = await adminLogin(t);
    assert.equal(ok.status, 200); assert.equal(ok.body.admin.role, 'SUPER_ADMIN');
    const me = await t.http().get('/admin/v1/me').set(authz(ok.token));
    assert.equal(me.body.email, ADMIN_EMAIL); assert.ok(me.body.permissions.includes('config:approve'));
    for (let i = 0; i < 3; i++) assert.equal((await adminLogin(t, ADMIN_EMAIL, 'wrong-password-x')).status, 401);
    assert.equal((await adminLogin(t, ADMIN_EMAIL, ADMIN_PASSWORD)).status, 429);
    assert.equal((await adminLogin(t, 'nobody@example.test', 'whatever-whatever')).status, 401);
    const acts = await auditActions(t);
    assert.equal(acts.filter((a) => a === 'admin.login_failed').length >= 3, true);
    assert.ok(acts.includes('admin.bootstrap'));
    assert.ok(!JSON.stringify(await t.prisma.auditEvent.findMany()).includes(ADMIN_PASSWORD));
    assert.equal((await t.http().get('/admin/v1/dashboard')).status, 401);
    assert.equal((await t.http().get('/admin/v1/dashboard').set({ Authorization: `Bearer ${ok.token}x` })).status, 401);
    const p = await newPlayer(t);
    assert.equal((await t.http().get('/admin/v1/dashboard').set(p.auth)).status, 401);
  } finally { await t.close(); }
});

test('RBAC: each role only gets its permissions; logout and role changes revoke sessions', async () => {
  const { t, root, editor, support, auditor } = await setup();
  try {
    assert.equal((await t.http().get('/admin/v1/dashboard').set(authz(auditor.token))).status, 200);
    assert.equal((await t.http().get('/admin/v1/audit').set(authz(auditor.token))).status, 200);
    assert.equal((await t.http().get('/admin/v1/audit').set(authz(support.token))).status, 403);
    assert.equal((await t.http().post('/admin/v1/configs').set(authz(auditor.token)).send({})).status, 403);
    assert.equal((await t.http().post('/admin/v1/configs').set(authz(support.token)).send({})).status, 403);
    assert.equal((await t.http().post('/admin/v1/configs').set(authz(editor.token)).send({})).status, 201);
    assert.equal((await t.http().get('/admin/v1/admins').set(authz(editor.token))).status, 403);
    assert.equal((await t.http().get('/admin/v1/admins').set(authz(root))).status, 200);
    assert.equal((await t.http().put('/admin/v1/flags/maintenance_mode').set(authz(editor.token)).send({ enabled: true })).status, 403);
    assert.equal((await t.http().patch(`/admin/v1/admins/${support.id}`).set(authz(root)).send({ role: 'AUDITOR' })).status, 200);
    assert.equal((await t.http().get('/admin/v1/dashboard').set(authz(support.token))).status, 401);
    assert.equal((await t.http().post('/admin/v1/auth/logout').set(authz(auditor.token))).status, 204);
    assert.equal((await t.http().get('/admin/v1/dashboard').set(authz(auditor.token))).status, 401);
    const me = (await t.http().get('/admin/v1/me').set(authz(root))).body;
    assert.equal((await t.http().patch(`/admin/v1/admins/${me.id}`).set(authz(root)).send({ role: 'SUPPORT' })).status, 409);
    assert.equal((await t.http().patch(`/admin/v1/admins/${me.id}`).set(authz(root)).send({ status: 'DISABLED' })).status, 409);
    assert.equal((await t.http().post('/admin/v1/admins').set(authz(root)).send({ email: 'x@example.test', role: 'SUPPORT', password: 'short' })).status, 400);
  } finally { await t.close(); }
});

test('config workflow: draft -> validate -> submit -> second admin approves -> published; ACC-17 add a dish by data', async () => {
  const { t, root, editor } = await setup();
  try {
    const player = await newPlayer(t);
    const pub = (await t.http().get('/admin/v1/configs/published').set(authz(root))).body;
    assert.equal(pub.version, 1); assert.equal(pub.config.dishes.length, 6);
    const draft = (await t.http().post('/admin/v1/configs').set(authz(editor.token)).send({ label: 'add goi cuon' })).body;
    assert.equal(draft.status, 'DRAFT'); assert.equal(draft.version, 2);
    const payload = JSON.parse(JSON.stringify(draft.payload));
    payload.dishes.push({ id: 'goi_cuon', nameVi: 'Gỏi cuốn', price: 14, unlockLevel: 1, cookSeconds: 8 });
    assert.equal((await t.http().put(`/admin/v1/configs/${draft.id}`).set(authz(editor.token)).send({ payload })).status, 200);
    const diff = (await t.http().get(`/admin/v1/configs/${draft.id}/diff`).set(authz(editor.token))).body;
    assert.equal(diff.changes.length, 1); assert.equal(diff.changes[0].kind, 'added');
    assert.equal((await t.http().post(`/admin/v1/configs/${draft.id}/validate`).set(authz(editor.token))).body.ok, true);
    const an = (await t.http().get(`/admin/v1/configs/${draft.id}/analytics`).set(authz(editor.token))).body;
    assert.equal(an.levels.length, 50);
    assert.ok(Math.abs(an.summary.averageDishPrice - 127 / 7) < 1e-9);       // (113 + 14) / 7
    assert.equal((await t.http().get('/v1/catalog/dishes').set(player.auth)).body.dishes.length, 6);
    assert.equal((await t.http().post(`/admin/v1/configs/${draft.id}/approve`).set(authz(editor.token)).send({})).status, 409);
    assert.equal((await t.http().post(`/admin/v1/configs/${draft.id}/submit`).set(authz(editor.token))).status, 200);
    assert.equal((await t.http().put(`/admin/v1/configs/${draft.id}`).set(authz(editor.token)).send({ label: 'x' })).status, 409);
    const self = await t.http().post(`/admin/v1/configs/${draft.id}/approve`).set(authz(editor.token)).send({});
    assert.equal(self.status, 403); assert.equal(self.body.code, 'SELF_APPROVAL_FORBIDDEN');
    const done = await t.http().post(`/admin/v1/configs/${draft.id}/approve`).set(authz(root)).send({ note: 'ok' });
    assert.equal(done.status, 200); assert.equal(done.body.status, 'PUBLISHED');
    const list = (await t.http().get('/admin/v1/configs').set(authz(root))).body;
    assert.equal(list.find((c: any) => c.version === 1).status, 'ARCHIVED');
    assert.equal(list.filter((c: any) => c.status === 'PUBLISHED').length, 1);
    assert.equal((await t.http().get('/v1/catalog/dishes').set(player.auth)).body.dishes.length, 7);
    const back = (await t.http().post('/admin/v1/configs').set(authz(editor.token)).send({ baseId: list.find((c: any) => c.version === 1).id })).body;
    assert.equal(back.version, 3); assert.equal(back.payload.dishes.length, 6);
    const acts = await auditActions(t);
    for (const a of ['config.draft_created', 'config.draft_updated', 'config.submitted', 'config.published']) assert.ok(acts.includes(a), a);
  } finally { await t.close(); }
});

test('invalid configs cannot be submitted or approved', async () => {
  const { t, editor } = await setup();
  try {
    const draft = (await t.http().post('/admin/v1/configs').set(authz(editor.token)).send({})).body;
    const bad = JSON.parse(JSON.stringify(BALANCE_V1));
    bad.dishes[0].price = -5; bad.rating.smoothingOld = 0.5;
    assert.equal((await t.http().put(`/admin/v1/configs/${draft.id}`).set(authz(editor.token)).send({ payload: bad })).status, 200);
    const v = (await t.http().post(`/admin/v1/configs/${draft.id}/validate`).set(authz(editor.token))).body;
    assert.equal(v.ok, false); assert.ok(v.issues.length >= 2);
    const sub = await t.http().post(`/admin/v1/configs/${draft.id}/submit`).set(authz(editor.token));
    assert.equal(sub.status, 400); assert.equal(sub.body.code, 'CONFIG_INVALID');
  } finally { await t.close(); }
});

test('wallet adjustments need a second admin, are ledgered and audited; premium is super-admin only', async () => {
  const { t, root, editor, support } = await setup();
  try {
    const p = await newPlayer(t);
    const req = await t.http().post(`/admin/v1/players/${p.playerId}/adjustments`).set(authz(support.token)).send({ currency: 'XU', delta: 1000, reason: 'compensation for lost progress' });
    assert.equal(req.status, 201); assert.equal(req.body.status, 'PENDING');
    assert.equal((await t.http().get('/v1/wallet').set(p.auth)).body.XU, 500);
    assert.equal((await t.http().post(`/admin/v1/adjustments/${req.body.id}/approve`).set(authz(support.token)).send({})).status, 403);
    const approved = await t.http().post(`/admin/v1/adjustments/${req.body.id}/approve`).set(authz(editor.token)).send({ note: 'checked ticket' });
    assert.equal(approved.status, 200); assert.equal(approved.body.status, 'APPROVED');
    assert.equal((await t.http().get('/v1/wallet').set(p.auth)).body.XU, 1500);
    const led = (await t.http().get(`/admin/v1/players/${p.playerId}/ledger`).set(authz(root))).body.items;
    assert.equal(led[0].reason, 'ADMIN_ADJUSTMENT'); assert.equal(led[0].delta, 1000); assert.ok(led[0].actorAdminId);
    assert.equal((await t.http().post(`/admin/v1/adjustments/${req.body.id}/approve`).set(authz(editor.token)).send({})).status, 409);
    const r2 = await t.http().post(`/admin/v1/players/${p.playerId}/adjustments`).set(authz(root)).send({ currency: 'XU', delta: -200, reason: 'fraud clawback' });
    assert.equal((await t.http().post(`/admin/v1/adjustments/${r2.body.id}/approve`).set(authz(root)).send({})).body.code, 'SELF_APPROVAL_FORBIDDEN');
    assert.equal((await t.http().post(`/admin/v1/adjustments/${r2.body.id}/reject`).set(authz(editor.token)).send({ note: 'not justified' })).body.status, 'REJECTED');
    const r3 = await t.http().post(`/admin/v1/players/${p.playerId}/adjustments`).set(authz(support.token)).send({ currency: 'XU', delta: -999999, reason: 'too large clawback' });
    const fail = await t.http().post(`/admin/v1/adjustments/${r3.body.id}/approve`).set(authz(editor.token)).send({});
    assert.equal(fail.status, 409); assert.equal(fail.body.code, 'INSUFFICIENT_FUNDS');
    assert.equal((await t.prisma.adjustmentRequest.findUniqueOrThrow({ where: { id: r3.body.id } })).status, 'PENDING');
    const base = `/admin/v1/players/${p.playerId}/adjustments`;
    assert.equal((await t.http().post(base).set(authz(support.token)).send({ currency: 'XU', delta: 0, reason: 'zero delta' })).status, 400);
    assert.equal((await t.http().post(base).set(authz(support.token)).send({ currency: 'XU', delta: 5, reason: 'x' })).status, 400);
    assert.equal((await t.http().post(base).set(authz(support.token)).send({ currency: 'GOLD', delta: 5, reason: 'unknown currency' })).status, 400);
    assert.equal((await t.http().post(base).set(authz(support.token)).send({ currency: 'PREMIUM', delta: 5, reason: 'premium by support' })).status, 403);
    assert.equal((await t.http().post(base).set(authz(root)).send({ currency: 'PREMIUM', delta: 5, reason: 'premium by super admin' })).status, 201);
    const acts = await auditActions(t);
    for (const a of ['wallet.adjustment_requested', 'wallet.adjustment_applied', 'wallet.adjustment_rejected']) assert.ok(acts.includes(a), a);
  } finally { await t.close(); }
});

test('configured auto-apply limit lets an approver apply small adjustments directly', async () => {
  const t = await createApp({ adjustmentAutoApplyLimit: 100 });
  try {
    const root = (await adminLogin(t)).token;
    const p = await newPlayer(t);
    const small = await t.http().post(`/admin/v1/players/${p.playerId}/adjustments`).set(authz(root)).send({ currency: 'XU', delta: 50, reason: 'small goodwill gift' });
    assert.equal(small.body.status, 'APPROVED');
    const big = await t.http().post(`/admin/v1/players/${p.playerId}/adjustments`).set(authz(root)).send({ currency: 'XU', delta: 5000, reason: 'big goodwill gift' });
    assert.equal(big.body.status, 'PENDING');
  } finally { await t.close(); }
});

test('player search, detail (audited, PII masked for non-PII roles) and ban', async () => {
  const { t, root, support, auditor } = await setup();
  try {
    const p = await newPlayer(t, 'Lan Anh');
    await t.prisma.account.update({ where: { id: (await t.prisma.playerProfile.findUniqueOrThrow({ where: { id: p.playerId } })).accountId }, data: { email: 'lananh@example.test' } });
    const s = (await t.http().get('/admin/v1/players?query=lan').set(authz(support.token))).body;
    assert.equal(s.total, 1); assert.equal(s.items[0].email, 'lananh@example.test');
    const sa = (await t.http().get('/admin/v1/players?query=lan').set(authz(auditor.token))).body;
    assert.equal(sa.items[0].email, 'l***@example.test');
    assert.equal((await t.http().get('/admin/v1/players?query=lananh@').set(authz(auditor.token))).body.total, 0);
    assert.equal((await t.http().get(`/admin/v1/players?query=${p.playerId}`).set(authz(root))).body.total, 1);
    const d = (await t.http().get(`/admin/v1/players/${p.playerId}`).set(authz(auditor.token))).body;
    assert.equal(d.player.email, 'l***@example.test'); assert.equal(d.wallet.XU, 500); assert.equal(d.restaurant.furniture.length, 5);
    assert.ok((await auditActions(t)).includes('player.viewed'));
    assert.equal((await t.http().get('/admin/v1/players/does-not-exist').set(authz(root))).status, 404);
    assert.equal((await t.http().post(`/admin/v1/players/${p.playerId}/status`).set(authz(auditor.token)).send({ status: 'BANNED', reason: 'cheating suspected' })).status, 403);
    assert.equal((await t.http().post(`/admin/v1/players/${p.playerId}/status`).set(authz(support.token)).send({ status: 'BANNED', reason: 'x' })).status, 400);
    assert.equal((await t.http().post(`/admin/v1/players/${p.playerId}/status`).set(authz(support.token)).send({ status: 'BANNED', reason: 'cheating suspected' })).status, 200);
    assert.equal((await t.http().get('/v1/wallet').set(p.auth)).status, 403);
    const rf = await t.http().post('/v1/auth/refresh').send({ refreshToken: p.refreshToken });
    assert.equal(rf.status, 403); assert.equal(rf.body.code, 'ACCOUNT_BANNED');
    assert.equal((await t.http().post(`/admin/v1/players/${p.playerId}/status`).set(authz(support.token)).send({ status: 'ACTIVE', reason: 'appeal accepted' })).status, 200);
    assert.equal((await t.http().get('/v1/wallet').set(p.auth)).status, 200);
  } finally { await t.close(); }
});

test('feature flags: maintenance mode blocks player writes only; changes are audited', async () => {
  const { t, root } = await setup();
  try {
    const p = await newPlayer(t);
    const flags = (await t.http().get('/admin/v1/flags').set(authz(root))).body;
    assert.deepEqual(flags.map((f: any) => f.key).sort(), ['checkout_enabled', 'maintenance_mode', 'multiplayer_enabled']);
    assert.ok(flags.every((f: any) => f.enabled === false));
    assert.equal((await t.http().put('/admin/v1/flags/maintenance_mode').set(authz(root)).send({ enabled: true })).status, 200);
    assert.equal((await t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'T01', requestKey: key() })).status, 503);
    assert.equal((await t.http().get('/v1/wallet').set(p.auth)).status, 200);
    assert.equal((await t.http().put('/admin/v1/flags/nope').set(authz(root)).send({ enabled: true })).status, 404);
    assert.equal((await t.http().put('/admin/v1/flags/maintenance_mode').set(authz(root)).send({ enabled: 'yes' })).status, 400);
    await t.http().put('/admin/v1/flags/maintenance_mode').set(authz(root)).send({ enabled: false });
    assert.equal((await t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'T01', requestKey: key() })).status, 200);
    assert.ok((await auditActions(t)).includes('flag.changed'));
  } finally { await t.close(); }
});

test('dashboard and audit log queries; the audit log cannot be altered', async () => {
  const { t, root, auditor } = await setup();
  try {
    const p = await newPlayer(t);
    await t.http().post('/v1/furniture/buy').set(p.auth).send({ modelId: 'T01', requestKey: key() });
    const d = (await t.http().get('/admin/v1/dashboard').set(authz(root))).body;
    assert.equal(d.players, 1); assert.equal(d.restaurants, 1); assert.equal(d.totalBalances.XU, 300);
    assert.equal(d.publishedConfig.version, 1); assert.equal(d.ledgerVolume24h.XU.in, 500); assert.equal(d.ledgerVolume24h.XU.out, 200);
    assert.equal(d.levelDistribution[0].level, 1);
    const a1 = (await t.http().get('/admin/v1/audit?limit=2').set(authz(auditor.token))).body;
    assert.equal(a1.items.length, 2); assert.ok(a1.nextCursor);
    const a2 = (await t.http().get(`/admin/v1/audit?limit=200&before=${a1.nextCursor}`).set(authz(auditor.token))).body;
    assert.ok(a2.items.every((e: any) => !a1.items.some((x: any) => x.id === e.id)));
    const logins = (await t.http().get('/admin/v1/audit?action=admin.login').set(authz(auditor.token))).body.items;
    assert.ok(logins.length >= 3 && logins.every((e: any) => e.action.includes('admin.login')));
    await assert.rejects(t.prisma.auditEvent.deleteMany({}));
  } finally { await t.close(); }
});
