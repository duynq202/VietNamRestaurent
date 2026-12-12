import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { FLAG_LABEL, ROLE_LABEL, fmtDate } from '../format';
import { AskDialog, Button, Chip, ErrorBox, Field, Loading, useAsync, useToast } from '../ui';

const ROLES = Object.keys(ROLE_LABEL) as (keyof typeof ROLE_LABEL)[];

function Flags() {
  const { can } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api('GET', '/flags'), []);
  const [ask, setAsk] = useState<{ key: string; enabled: boolean } | null>(null);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <>
      <div className="table-wrap"><table>
        <thead><tr><th>Tính năng</th><th>Mô tả</th><th>Trạng thái</th><th>Cập nhật</th><th /></tr></thead>
        <tbody>{data.map((f: any) => (
          <tr key={f.key}>
            <td><b>{FLAG_LABEL[f.key] ?? f.key}</b><br /><span className="muted mono">{f.key}</span></td><td>{f.description}</td>
            <td>{f.enabled ? <Chip tone="live">Bật</Chip> : <Chip tone="muted">Tắt</Chip>}</td><td>{fmtDate(f.updatedAt)}</td>
            <td>{can('flags:write') && <Button small variant={f.enabled ? 'default' : 'primary'} onClick={() => setAsk({ key: f.key, enabled: !f.enabled })}>{f.enabled ? 'Tắt' : 'Bật'}</Button>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <AskDialog open={!!ask} title={`${ask?.enabled ? 'Bật' : 'Tắt'} “${FLAG_LABEL[ask?.key ?? ''] ?? ask?.key}”`} tone={ask?.key === 'maintenance_mode' && ask.enabled ? 'danger' : 'primary'} confirmLabel="Xác nhận"
        description={ask?.key === 'maintenance_mode' && ask.enabled ? 'Người chơi sẽ không thể thực hiện thao tác ghi (mua, nâng cấp, bán…) cho tới khi tắt chế độ này.' : 'Thay đổi có hiệu lực ngay và được ghi vào nhật ký kiểm toán.'}
        onClose={() => setAsk(null)}
        onConfirm={async () => { await api('PUT', `/flags/${ask!.key}`, { enabled: ask!.enabled }); setAsk(null); toast('Đã cập nhật công tắc.', 'ok'); reload(); }} />
    </>
  );
}

function Admins() {
  const { admin: me } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api('GET', '/admins'), []);
  const [f, setF] = useState({ email: '', displayName: '', role: 'SUPPORT', password: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const patch = async (id: string, body: object) => { try { await api('PATCH', `/admins/${id}`, body); toast('Đã cập nhật tài khoản quản trị.', 'ok'); reload(); } catch (e: any) { toast(e.message, 'bad'); } };
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api('POST', '/admins', f); toast('Đã tạo tài khoản quản trị.', 'ok'); setF({ email: '', displayName: '', role: 'SUPPORT', password: '' }); reload(); }
    catch (x) { setErr(x); } finally { setBusy(false); }
  };
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <>
      <div className="table-wrap"><table>
        <thead><tr><th>Tên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th>Đăng nhập gần nhất</th></tr></thead>
        <tbody>{data.map((a: any) => (
          <tr key={a.id}>
            <td>{a.displayName}{a.id === me?.id && <span className="muted"> (bạn)</span>}</td><td>{a.email}</td>
            <td><select aria-label={`Vai trò của ${a.email}`} value={a.role} onChange={(e) => patch(a.id, { role: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></td>
            <td><Button small variant={a.status === 'ACTIVE' ? 'default' : 'primary'} onClick={() => patch(a.id, { status: a.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' })}>{a.status === 'ACTIVE' ? 'Đang hoạt động — vô hiệu hóa' : 'Đã vô hiệu — bật lại'}</Button></td>
            <td>{fmtDate(a.lastLoginAt)}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <h3 style={{ marginTop: 20 }}>Thêm quản trị viên</h3>
      <form onSubmit={create} className="fields" style={{ alignItems: 'end' }}>
        <Field label="Email"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
        <Field label="Tên hiển thị"><input value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></Field>
        <Field label="Vai trò"><select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
        <Field label="Mật khẩu tạm" hint="ít nhất 12 ký tự"><input type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={12} /></Field>
        <div><Button type="submit" variant="primary" busy={busy}>Tạo tài khoản</Button></div>
        {!!err && <div style={{ gridColumn: '1 / -1' }}><ErrorBox error={err} /></div>}
      </form>
    </>
  );
}

export function Ops() {
  const { can } = useAuth();
  return (
    <>
      <div className="page-head"><div><h1>Vận hành</h1><div className="sub">Công tắc tính năng và tài khoản quản trị.</div></div></div>
      <section className="block"><h2>Công tắc tính năng</h2><Flags /></section>
      {can('admin:manage') && <section className="block"><h2>Tài khoản quản trị</h2><Admins /></section>}
    </>
  );
}
