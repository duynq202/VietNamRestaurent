const BASE = ((import.meta as any).env?.VITE_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const KEY = 'vpr_admin_token';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}

let token: string | null = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(KEY) : null;
let onUnauthorized: (() => void) | null = null;

export const getToken = () => token;
export function setToken(t: string | null) {
  token = t;
  if (typeof sessionStorage === 'undefined') return;
  if (t) sessionStorage.setItem(KEY, t); else sessionStorage.removeItem(KEY);
}
export function onSessionExpired(fn: () => void) { onUnauthorized = fn; }

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/admin/v1${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Không kết nối được máy chủ. Kiểm tra mạng hoặc địa chỉ API rồi thử lại.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.code ?? data?.message?.code ?? 'ERROR';
    const message = typeof data?.message === 'string' ? data.message : data?.message?.message ?? 'Yêu cầu không thành công.';
    if (res.status === 401 && path !== '/auth/login') onUnauthorized?.();
    throw new ApiError(res.status, code, message, data?.details);
  }
  return data as T;
}

export const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
  return p.length ? `?${p.join('&')}` : '';
};

export type Role = 'SUPER_ADMIN' | 'ECONOMY_ADMIN' | 'SUPPORT' | 'AUDITOR';
export interface Admin { id: string; email: string; displayName: string; role: Role; permissions: string[] }
