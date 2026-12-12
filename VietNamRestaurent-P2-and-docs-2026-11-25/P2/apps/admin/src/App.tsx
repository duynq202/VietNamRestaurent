import { useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import { useAuth } from './auth';
import { ROLE_LABEL } from './format';
import { useRoute } from './router';
import { Button, Field, ErrorBox } from './ui';
import { Dashboard } from './pages/Dashboard';
import { ConfigList, ConfigDetail } from './pages/Configs';
import { PlayerList, PlayerDetail } from './pages/Players';
import { Adjustments } from './pages/Adjustments';
import { AuditPage } from './pages/Audit';
import { Ops } from './pages/Ops';

function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<unknown>(null);
  return (
    <div className="login">
      <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(null); try { await login(email, password); } catch (x) { setErr(x); } finally { setBusy(false); } }}>
        <h1>Quản trị Quán Cơm Nhà</h1>
        <p className="muted">Đăng nhập bằng tài khoản quản trị. Mọi thao tác đều được ghi vào nhật ký kiểm toán.</p>
        {!!err && <ErrorBox error={err} />}
        <Field label="Email"><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></Field>
        <Field label="Mật khẩu"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
        <Button type="submit" variant="primary" busy={busy}>Đăng nhập</Button>
      </form>
    </div>
  );
}

const NAV: { to: string; label: string; perm: string; badge?: 'adj' | 'cfg' }[] = [
  { to: '/', label: 'Tổng quan', perm: 'dashboard:read' },
  { to: '/configs', label: 'Cấu hình cân bằng', perm: 'config:read', badge: 'cfg' },
  { to: '/players', label: 'Người chơi', perm: 'player:read' },
  { to: '/adjustments', label: 'Điều chỉnh ví', perm: 'player:read', badge: 'adj' },
  { to: '/audit', label: 'Nhật ký kiểm toán', perm: 'audit:read' },
  { to: '/ops', label: 'Vận hành', perm: 'flags:read' },
];

function Shell({ children, path }: { children: ReactNode; path: string }) {
  const { admin, logout, can } = useAuth();
  const [counts, setCounts] = useState<{ adj: number; cfg: number }>({ adj: 0, cfg: 0 });
  useEffect(() => {
    if (!can('dashboard:read')) return;
    api('GET', '/dashboard').then((d) => setCounts({ adj: d.pendingAdjustments, cfg: d.configsInReview })).catch(() => {});
  }, [path, can]);
  const active = (to: string) => (to === '/' ? path === '/' : path.startsWith(to));
  return (
    <div className="shell">
      <aside className="rail">
        <div className="brand">Quán Cơm Nhà<small>Bảng điều khiển vận hành</small></div>
        <nav aria-label="Điều hướng chính">
          {NAV.filter((n) => can(n.perm)).map((n) => {
            const c = n.badge ? counts[n.badge] : 0;
            return <a key={n.to} href={`#${n.to}`} aria-current={active(n.to) ? 'page' : undefined}><span>{n.label}</span>{c > 0 && <span className="count" aria-label={`${c} mục chờ`}>{c}</span>}</a>;
          })}
        </nav>
        <div className="who"><b>{admin?.displayName}</b>{admin && ROLE_LABEL[admin.role]}<div><Button small onClick={logout}>Đăng xuất</Button></div></div>
      </aside>
      <main>{children}</main>
    </div>
  );
}

export function App() {
  const { admin, loading } = useAuth();
  const route = useRoute();
  if (loading) return <p className="muted" style={{ padding: 24 }}>Đang tải…</p>;
  if (!admin) return <Login />;
  const [a, b] = route.parts;
  let page: ReactNode;
  if (!a) page = <Dashboard />;
  else if (a === 'configs') page = b ? <ConfigDetail id={b} /> : <ConfigList />;
  else if (a === 'players') page = b ? <PlayerDetail id={b} /> : <PlayerList />;
  else if (a === 'adjustments') page = <Adjustments />;
  else if (a === 'audit') page = <AuditPage />;
  else if (a === 'ops') page = <Ops />;
  else page = <><h1>Không tìm thấy trang</h1><p><a href="#/">Về tổng quan</a></p></>;
  return <Shell path={route.path}>{page}</Shell>;
}
