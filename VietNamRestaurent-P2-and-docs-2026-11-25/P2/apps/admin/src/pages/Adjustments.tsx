import { useState } from 'react';
import { api, qs } from '../api';
import { useAuth } from '../auth';
import { ADJ_STATUS, fmtDate, fmtNum, shortId } from '../format';
import { AskDialog, Button, Chip, Empty, ErrorBox, Field, Loading, useAsync, useToast } from '../ui';

export function Adjustments() {
  const { admin, can } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState('PENDING');
  const { data, error, loading, reload } = useAsync(() => api('GET', `/adjustments${qs({ status })}`), [status]);
  const [dlg, setDlg] = useState<{ id: string; approve: boolean } | null>(null);
  return (
    <>
      <div className="page-head"><div><h1>Điều chỉnh ví</h1><div className="sub">Người đề nghị không được tự duyệt. Khi duyệt, số dư được ghi vào sổ cái và nhật ký kiểm toán.</div></div></div>
      <div style={{ maxWidth: 260, marginBottom: 14 }}>
        <Field label="Trạng thái"><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="PENDING">Chờ duyệt</option><option value="APPROVED">Đã duyệt</option><option value="REJECTED">Từ chối</option><option value="">Tất cả</option></select></Field>
      </div>
      {error ? <ErrorBox error={error} /> : loading && !data ? <Loading /> : data.length === 0 ? <Empty>Không có đề nghị nào.</Empty> : (
        <div className="table-wrap"><table>
          <thead><tr><th>Gửi lúc</th><th>Người chơi</th><th className="num">Số lượng</th><th>Lý do</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{data.map((a: any) => {
            const mine = a.requestedByAdminId === admin?.id;
            return (
              <tr key={a.id}>
                <td>{fmtDate(a.createdAt)}<br /><span className="muted mono">bởi {shortId(a.requestedByAdminId)}</span></td>
                <td><a href={`#/players/${a.playerId}`} className="mono">{shortId(a.playerId)}</a></td>
                <td className="num"><b>{a.delta > 0 ? '+' : '−'}{fmtNum(Math.abs(a.delta))}</b> {a.currency === 'XU' ? 'Xu' : 'Premium'}</td>
                <td>{a.reason}{a.decisionNote && <><br /><span className="muted">Ghi chú: {a.decisionNote}</span></>}</td>
                <td><Chip tone={ADJ_STATUS[a.status].tone}>{ADJ_STATUS[a.status].label}</Chip></td>
                <td>{a.status === 'PENDING' && can('wallet:approve') && (mine ? <span className="muted">Đề nghị của bạn</span> : (
                  <span className="bar"><Button small variant="ok" onClick={() => setDlg({ id: a.id, approve: true })}>Duyệt</Button><Button small variant="danger" onClick={() => setDlg({ id: a.id, approve: false })}>Từ chối</Button></span>
                ))}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
      <AskDialog open={!!dlg} title={dlg?.approve ? 'Duyệt điều chỉnh ví' : 'Từ chối điều chỉnh ví'} tone={dlg?.approve ? 'ok' : 'danger'} confirmLabel={dlg?.approve ? 'Duyệt và ghi vào ví' : 'Từ chối'}
        label="Ghi chú" required={!dlg?.approve} onClose={() => setDlg(null)}
        onConfirm={async (note) => { await api('POST', `/adjustments/${dlg!.id}/${dlg!.approve ? 'approve' : 'reject'}`, { note }); setDlg(null); toast(dlg!.approve ? 'Đã duyệt và ghi vào ví.' : 'Đã từ chối.', 'ok'); reload(); }} />
    </>
  );
}
