import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { hashPassword, verifyPassword, signJwt, verifyJwt, uuidFromHex, hmacHex } from '../src/common/crypto';

const S = 's'.repeat(40);

test('password hashing verifies and salts', async () => {
  const a = await hashPassword('hunter2-hunter2'), b = await hashPassword('hunter2-hunter2');
  assert.notEqual(a, b);
  assert.equal(await verifyPassword('hunter2-hunter2', a), true);
  assert.equal(await verifyPassword('wrong', a), false);
  assert.equal(await verifyPassword('x', 'bcrypt$nope'), false);
});

test('JWT: valid, expired, tampered, wrong secret and alg=none are all handled', () => {
  const now = Date.now();
  const t = signJwt({ sub: 'u1' }, S, 60, now);
  assert.equal(verifyJwt(t, S, now + 1000)?.sub, 'u1');
  assert.equal(verifyJwt(t, S, now + 61_000), null);
  assert.equal(verifyJwt(t, 'x'.repeat(40), now), null);
  const [h, b, s] = t.split('.');
  const forged = Buffer.from(JSON.stringify({ sub: 'admin', exp: 9e9 })).toString('base64url');
  assert.equal(verifyJwt(`${h}.${forged}.${s}`, S, now), null);
  const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${b}.`;
  assert.equal(verifyJwt(none, S, now), null);
  const hs512 = Buffer.from(JSON.stringify({ alg: 'HS512', typ: 'JWT' })).toString('base64url');
  const sig = createHmac('sha256', S).update(`${hs512}.${b}`).digest('base64url');
  assert.equal(verifyJwt(`${hs512}.${b}.${sig}`, S, now), null);
  assert.equal(verifyJwt('garbage', S, now), null);
});

test('deterministic uuid for retry-safe rotation', () => {
  const d = hmacHex(S, 'x');
  assert.equal(uuidFromHex(d), uuidFromHex(d));
  assert.match(uuidFromHex(d), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
