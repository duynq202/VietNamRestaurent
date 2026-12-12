import { Fragment, useEffect, useState } from 'react';
import { api, qs } from '../api';
import { ACTION_LABEL, fmtDate } from '../format';
import { Button, Empty, ErrorBox, Field, Loading } from '../ui';

export function AuditPage() {
  const [f, setF] = useState({ action: '', targetId: '', actorId: '' });
  const [applied, setApplied] = useState(f);
  const [items, setItems] = useState<any[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(true);
  const [open, setOpen] = useState<string | null>(null);

  const load = async (before?: string) => {
    setBusy(true);
    try {
      const r = await api('GET', `/audit${qs({ ...applied, limit: 40, before })}`);
      setItems((c) => (before ? [...c, ...r.items] : r.items)); setNext(r.nextCursor); setErr(null);
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [applied]);

  return (
    <>
      <div className="page-head"><div><h1>Nhật ký kiểm toán</h1><div className="sub">Chỉ ghi thêm, không sửa hay xóa được. Mật khẩu và token luôn được che.</div></div></div>
      <form className="fields" style={{ alignItems: 'end', marginBottom: 14 }} onSubmit={(e) => { e.preventDefault(); setApplied(f); }}>
        <Field label="Hành động chứa" hint="ví dụ config.published"><input value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })} /></Field>
        <Field label="Mã đối tượng"><input value={f.targetId} onChange={(e) => setF({ ...f, targetId: e.target.value })} /></Field>
        <Field label="Mã quản trị viên"><input value={f.actorId} onChange={(e) => setF({ ...f, actorId: e.target.value })} /></Field>
        <div><Button type="submit" variant="primary">Lọc</Button></div>
      </form>
      {!!err && <ErrorBox error={err} />}
      {busy && items.length === 0 ? <Loading /> : items.length === 0 ? <Empty>Không có sự kiện nào khớp.</Empty> : (
        <div className="table-wrap"><table>
          <thead><tr><th>Thời gian</th><th>Hành động</th><th>Người thực hiện</th><th>Đối tượng</th><th /></tr></thead>
          <tbody>{items.map((e) => (
            <Fragment key={e.id}>
              <tr>
                <td>{fmtDate(e.createdAt)}</td><td>{ACTION_LABEL[e.action] ?? e.action}<br /><span className="muted mono">{e.action}</span></td>
                <td>{e.actorEmail ?? e.actorType}</td><td className="mono">{e.targetType ? `${e.targetType}:${(e.targetId ?? '').slice(0, 8)}` : '–'}</td>
                <td>{e.metadata && <Button small onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id}>Chi tiết</Button>}</td>
              </tr>
              {open === e.id && <tr><td colSpan={5}><pre className="mono" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(e.metadata, null, 2)}</pre><span className="muted mono">request {e.requestId ?? '–'}</span></td></tr>}
            </Fragment>
          ))}</tbody>
        </table></div>
      )}
      {next && <p style={{ marginTop: 12 }}><Button onClick={() => load(next)} busy={busy}>Tải thêm</Button></p>}
    </>
  );
}
