import { createHash, createHmac, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, keylen: number, opts: object) => Promise<Buffer>;
const N = 16384, R = 8, P = 1, KEYLEN = 32;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const dk = await scrypt(password, salt, KEYLEN, { N, r: R, p: P });
  return `scrypt$${N}$${salt.toString('hex')}$${dk.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, saltHex, hashHex] = stored.split('$');
  if (alg !== 'scrypt') return false;
  const dk = await scrypt(password, Buffer.from(saltHex, 'hex'), KEYLEN, { N: Number(n), r: R, p: P });
  const expected = Buffer.from(hashHex, 'hex');
  return dk.length === expected.length && timingSafeEqual(dk, expected);
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64url');

/** Minimal HS256 JWT (no external dependency). */
export function signJwt(payload: Record<string, unknown>, secret: string, ttlSeconds: number, now = Date.now()): string {
  const header = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const iat = Math.floor(now / 1000);
  const body = b64u(JSON.stringify({ ...payload, iat, exp: iat + ttlSeconds }));
  const sig = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyJwt<T = Record<string, any>>(token: string, secret: string, now = Date.now()): T | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, b, s] = parts;
  let header: any;
  try { header = JSON.parse(Buffer.from(h, 'base64url').toString()); } catch { return null; }
  if (header.alg !== 'HS256') return null;                       // refuse alg=none and others
  const expected = createHmac('sha256', secret).update(`${h}.${b}`).digest();
  const given = Buffer.from(s, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let payload: any;
  try { payload = JSON.parse(Buffer.from(b, 'base64url').toString()); } catch { return null; }
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now) return null;
  return payload as T;
}

export const randomHex = (bytes = 32) => randomBytes(bytes).toString('hex');
export const sha256Hex = (s: string) => createHash('sha256').update(s).digest('hex');
export const hmacHex = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('hex');

/** Deterministic UUID-shaped id from a hex digest (used for retry-safe refresh token rotation). */
export function uuidFromHex(hex: string): string {
  const h = hex.slice(0, 32).split('');
  h[12] = '4'; h[16] = '89ab'[parseInt(h[16], 16) % 4];
  const s = h.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}
