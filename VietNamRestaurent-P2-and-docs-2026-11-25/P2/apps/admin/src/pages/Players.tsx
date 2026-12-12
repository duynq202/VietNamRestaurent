import { useEffect, useState } from 'react';
import { api, qs } from '../api';
import { useAuth } from '../auth';
import { ADJ_STATUS, LEDGER_REASON, fmtDate, fmtNum } from '../format';
import { navigate } from '../router';
import { AskDialog, Button, Chip, Empty, ErrorBox, Field, Loading, useAsync, useToast } from '../ui';

export function PlayerList() {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setQuery(text); setPage(1); }, 300); return () => clearTimeout(t); }, [text]);
  const { data, error, loading } = useAsync(() => api('GET', `/players${qs({ query, page })}`), [query, page]);
  const { can } = useAuth();
  return (
    <>
      <div className="page-head"><div><h1>Người chơi</h1><div className="sub">Tìm theo tên hiển thị{can('player:read_pii') ? ', email' : ''} hoặc mã người chơi.</div></div></div>
      <Field label="Tìm người chơi"><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Tên, email hoặc mã" autoFocus /></Field>
      <div style={{ marginTop: 14 }}>
        {error ? <ErrorBox error={error} /> : loading && !data ? <Loading /> : data.items.length === 0 ? <Empty>Không tìm thấy người chơi nào.</Empty> : (
          <>
            <div className="table-wrap"><table>
              <thead><tr><th>Tên</th><th>Loại</th><th>Trạng thái</th><th>Email</th><th className="num">Cấp</th><th className="num">Xu</th><th>Tạo lúc</th></tr></thead>
              <tbody>{data.items.map((p: any) => (
                <tr key={p.playerId} className="click" onClick={() => navigate(`/players/${p.playerId}`)}>
                  <td><a href={`#/players/${p.playerId}`} onClick={(e) => e.stopPropagation()}>{p.displayName}</a></td><td>{p.kind === 'GUEST' ? 'Khách' : 'Đã đăng ký'}</td>
                  <td>{p.status === 'BANNED' ? <Chip tone="bad">Bị khóa</Chip> : <Chip tone="live">Hoạt động</Chip>}</td><td>{p.email ?? '–'}</td>
                  <td className="num">{p.level ?? '–'}</td><td className="num">{fmtNum(p.xu)}</td><td>{fmtDate(p.createdAt)}</td>
                </tr>
              ))}</tbody>
            </table></div>
            <div className="bar" style={{ marginTop: 10 }}>
              <span className="muted">{fmtNum(data.total)} người chơi · trang {data.page}</span>
              <Button small disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</Button>
              <Button small disabled={page * data.pageSize >= data.total} onClick={() => setPage(page + 1)}>Sau</Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function Tape({ playerId, refreshKey }: { playerId: string; refreshKey: number }) {
  const [items, setItems] = useState<any[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const load = async (before?: string) => {
    setBusy(true);
    try {
      const r = await api('GET', `/players/${playerId}/ledger${qs({ limit: 20, before })}`);
      setItems((cur) => (before ? [...cur, ...r.items] : r.items)); setNext(r.nextCursor); setErr(null);
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [playerId, refreshKey]);
  return (
    <div className="tape">
      <h2>Sổ cái ví</h2>
      {!!err && <ErrorBox error={err} />}
      {items.length === 0 && !busy && <Empty>Chưa có giao dịch nào.</Empty>}
      {items.map((e) => (
        <div className="row" key={e.id}>
          <span>{LEDGER_REASON[e.reason] ?? e.reason} <span className="muted">({e.currency})</span></span>
          <span className={`amt ${e.delta > 0 ? 'in' : 'out'}`}>{e.delta > 0 ? '+' : '−'}{fmtNum(Math.abs(e.delta))}</span>
          <small>{fmtDate(e.createdAt)}{e.actorAdminId ? ' · do quản trị thực hiện' : ''}</small>
          <span className="bal">còn {fmtNum(e.balanceAfter)}</span>
        </div>
      ))}
      {next && <p style={{ textAlign: 'center', marginTop: 12 }}><Button small onClick={() => load(next)} busy={busy}>Tải thêm</Button></p>}
    </div>
  );
}

export function PlayerDetail({ id }: { id: string }) {
  const { can } = useAuth();
  const toast = useToast();
  const { data: d, error, loading, reload } = useAsync(() => api('GET', `/players/${id}`), [id]);
  const [tapeKey, setTapeKey] = useState(0);
  const [banDlg, setBanDlg] = useState(false);
  const [adj, setAdj] = useState({ currency: 'XU', delta: '', reason: '' });
  const [adjBusy, setAdjBusy] = useState(false);
  const [adjErr, setAdjErr] = useState<unknown>(null);
  if (loading && !d) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  if (!d) return null;
  const p = d.player, r = d.restaurant;
  const banned = p.status === 'BANNED';
  const byModel = r.furniture.reduce((m: Record<string, number>, f: any) => { const k = `${f.modelId}|${f.state}`; m[k] = (m[k] ?? 0) + 1; return m; }, {});

  const submitAdj = async (e: React.FormEvent) => {
    e.preventDefault(); setAdjBusy(true); setAdjErr(null);
    try {
      await api('POST', `/players/${id}/adjustments`, { currency: adj.currency, delta: Number(adj.delta), reason: adj.reason });
      toast('Đã gửi đề nghị điều chỉnh. Cần người khác duyệt.', 'ok'); setAdj({ currency: 'XU', delta: '', reason: '' }); reload(); setTapeKey((k) => k + 1);
    } catch (x) { setAdjErr(x); } finally { setAdjBusy(false); }
  };

  return (
    <>
      <p><a href="#/players">← Danh sách người chơi</a></p>
      <div className="page-head">
        <div><h1>{p.displayName}</h1><div className="sub">{banned ? <Chip tone="bad">Bị khóa</Chip> : <Chip tone="live">Hoạt động</Chip>} · {p.kind === 'GUEST' ? 'Tài khoản khách' : 'Tài khoản đã đăng ký'} · tạo {fmtDate(p.createdAt)}</div></div>
        {can('player:ban') && <Button variant={banned ? 'default' : 'danger'} onClick={() => setBanDlg(true)}>{banned ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}</Button>}
      </div>
      {banned && p.banReason && <div className="notice bad">Lý do khóa: {p.banReason}</div>}

      <section className="block">
        <h2>Hồ sơ</h2>
        <dl className="kv">
          <dt>Mã người chơi</dt><dd className="mono">{p.playerId}</dd>
          <dt>Email</dt><dd>{p.email ?? '–'}</dd>
          <dt>Hoạt động gần nhất</dt><dd>{fmtDate(p.lastSeenAt)}</dd>
          <dt>Ví Xu</dt><dd>{fmtNum(d.wallet.XU ?? 0)}</dd>
          <dt>Ví Premium</dt><dd>{fmtNum(d.wallet.PREMIUM ?? 0)}</dd>
        </dl>
      </section>

      <section className="block">
        <h2>Nhà hàng “{r.name}”</h2>
        <dl className="kv">
          <dt>Cấp</dt><dd>{r.level} (XP điểm {fmtNum(r.xpPoints)})</dd>
          <dt>Diện tích</dt><dd>{r.size}×{r.size}, {r.doors} cửa</dd>
          <dt>Điểm sao</dt><dd>{r.rating.toFixed(2)}★</dd>
          <dt>Nâng cấp Bếp</dt><dd>cấp {r.upgrades.kitchen.level}{r.upgrades.kitchen.nextCost ? ` (cấp kế ${fmtNum(r.upgrades.kitchen.nextCost)} Xu)` : ' (tối đa)'}</dd>
          <dt>Nâng cấp Phục vụ</dt><dd>cấp {r.upgrades.service.level}{r.upgrades.service.nextCost ? ` (cấp kế ${fmtNum(r.upgrades.service.nextCost)} Xu)` : ' (tối đa)'}</dd>
        </dl>
        <h3 style={{ marginTop: 14 }}>Nội thất</h3>
        <div className="table-wrap"><table><thead><tr><th>Mẫu</th><th>Trạng thái</th><th className="num">Số lượng</th></tr></thead><tbody>
          {Object.entries(byModel).map(([k, n]) => { const [m, s] = k.split('|'); return <tr key={k}><td>{m}</td><td>{s === 'PLACED' ? 'Đang đặt' : 'Trong kho'}</td><td className="num">{n as number}</td></tr>; })}
        </tbody></table></div>
      </section>

      <section className="block">
        <h2>Điều chỉnh ví</h2>
        {d.pendingAdjustments.length > 0 && (
          <div className="notice">Có {d.pendingAdjustments.length} đề nghị đang chờ duyệt: {d.pendingAdjustments.map((a: any) => <span key={a.id} style={{ marginRight: 10 }}>{a.delta > 0 ? '+' : '−'}{fmtNum(Math.abs(a.delta))} {a.currency} <Chip tone={ADJ_STATUS[a.status].tone}>{ADJ_STATUS[a.status].label}</Chip></span>)}<a href="#/adjustments">Mở danh sách duyệt</a></div>
        )}
        {can('wallet:adjust') ? (
          <form onSubmit={submitAdj} className="fields" style={{ alignItems: 'end' }}>
            <Field label="Loại tiền"><select value={adj.currency} onChange={(e) => setAdj({ ...adj, currency: e.target.value })}><option value="XU">Xu</option>{can('wallet:adjust_premium') && <option value="PREMIUM">Premium</option>}</select></Field>
            <Field label="Số lượng" hint="âm để trừ"><input type="number" step="1" value={adj.delta} onChange={(e) => setAdj({ ...adj, delta: e.target.value })} required /></Field>
            <Field label="Lý do" hint="ít nhất 5 ký tự"><input value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} required minLength={5} /></Field>
            <div><Button type="submit" variant="primary" busy={adjBusy}>Gửi đề nghị</Button></div>
            {!!adjErr && <div style={{ gridColumn: '1 / -1' }}><ErrorBox error={adjErr} /></div>}
          </form>
        ) : <p className="muted">Vai trò của bạn không có quyền đề nghị điều chỉnh ví.</p>}
        <p className="muted" style={{ marginTop: 8 }}>Mọi điều chỉnh cần một quản trị viên khác duyệt trước khi ghi vào ví.</p>
      </section>

      <section className="block"><Tape playerId={id} refreshKey={tapeKey} /></section>

      <AskDialog open={banDlg} title={banned ? 'Mở khóa tài khoản' : 'Khóa tài khoản'} tone={banned ? 'primary' : 'danger'} confirmLabel={banned ? 'Mở khóa' : 'Khóa tài khoản'} label="Lý do" required
        description={banned ? 'Người chơi sẽ đăng nhập lại được.' : 'Người chơi bị đăng xuất ngay và không dùng được tài khoản.'} onClose={() => setBanDlg(false)}
        onConfirm={async (reason) => { await api('POST', `/players/${id}/status`, { status: banned ? 'ACTIVE' : 'BANNED', reason }); setBanDlg(false); toast(banned ? 'Đã mở khóa.' : 'Đã khóa tài khoản.', 'ok'); reload(); }} />
    </>
  );
}
