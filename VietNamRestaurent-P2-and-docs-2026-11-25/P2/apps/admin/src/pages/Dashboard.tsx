import { api } from '../api';
import { ACTION_LABEL, FLAG_LABEL, fmtDate, fmtNum } from '../format';
import { ErrorBox, Loading, useAsync } from '../ui';
import { useAuth } from '../auth';

export function Dashboard() {
  const { can } = useAuth();
  const { data: d, error, loading } = useAsync(() => api('GET', '/dashboard'), []);
  if (loading && !d) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const maxLevel = Math.max(1, ...d.levelDistribution.map((l: any) => l.count));
  const flagsOn = d.flags.filter((f: any) => f.enabled);
  const maintenance = flagsOn.some((f: any) => f.key === 'maintenance_mode');
  return (
    <>
      <div className="page-head"><div><h1>Tổng quan</h1><div className="sub">Tình hình hiện tại của game và các việc đang chờ bạn.</div></div></div>

      <section className="block">
        <h2>Việc cần xử lý</h2>
        <ul className="queue">
          {d.pendingAdjustments > 0 && <li className="urgent"><span><b>{d.pendingAdjustments}</b> đề nghị điều chỉnh ví đang chờ người thứ hai duyệt</span><a href="#/adjustments">Xem danh sách</a></li>}
          {d.configsInReview > 0 && <li className="urgent"><span><b>{d.configsInReview}</b> bản cấu hình đang chờ duyệt</span>{can('config:read') && <a href="#/configs">Xem cấu hình</a>}</li>}
          {maintenance && <li className="urgent"><span>Chế độ bảo trì đang bật: người chơi không thể thực hiện thao tác ghi.</span>{can('flags:read') && <a href="#/ops">Mở vận hành</a>}</li>}
          {d.pendingAdjustments === 0 && d.configsInReview === 0 && !maintenance && <li className="empty">Không có việc nào đang chờ.</li>}
        </ul>
      </section>

      <section className="block">
        <h2>Số liệu hiện tại</h2>
        <div className="table-wrap"><table><tbody>
          <tr><th scope="row">Người chơi</th><td className="num">{fmtNum(d.players)}</td><th scope="row">Bị khóa</th><td className="num">{fmtNum(d.bannedPlayers)}</td></tr>
          <tr><th scope="row">Nhà hàng</th><td className="num">{fmtNum(d.restaurants)}</td><th scope="row">Cấu hình đang áp dụng</th><td className="num">{d.publishedConfig ? `v${d.publishedConfig.version}` : '–'}</td></tr>
          <tr><th scope="row">Tổng Xu trong ví</th><td className="num">{fmtNum(d.totalBalances.XU ?? 0)}</td><th scope="row">Tổng Premium</th><td className="num">{fmtNum(d.totalBalances.PREMIUM ?? 0)}</td></tr>
          <tr><th scope="row">Xu vào ví (24 giờ)</th><td className="num">{fmtNum(d.ledgerVolume24h.XU?.in ?? 0)}</td><th scope="row">Xu ra khỏi ví (24 giờ)</th><td className="num">{fmtNum(d.ledgerVolume24h.XU?.out ?? 0)}</td></tr>
        </tbody></table></div>
      </section>

      <section className="block">
        <h2>Phân bố cấp độ nhà hàng</h2>
        {d.levelDistribution.length === 0 ? <p className="muted">Chưa có nhà hàng nào.</p> : (
          <div className="bars" role="list">{d.levelDistribution.map((l: any) => (
            <div key={l.level} role="listitem"><span>Cấp {l.level}</span><i style={{ width: `${(l.count / maxLevel) * 100}%` }} /><span className="num">{fmtNum(l.count)}</span></div>
          ))}</div>
        )}
      </section>

      <section className="block">
        <h2>Công tắc tính năng</h2>
        <p>{d.flags.map((f: any) => <span key={f.key} style={{ marginRight: 16 }}>{FLAG_LABEL[f.key] ?? f.key}: <b>{f.enabled ? 'Bật' : 'Tắt'}</b></span>)}</p>
      </section>

      {can('audit:read') && (
        <section className="block">
          <h2>Hoạt động gần đây</h2>
          <div className="table-wrap"><table><thead><tr><th>Thời gian</th><th>Hành động</th><th>Người thực hiện</th></tr></thead><tbody>
            {d.recentAudit.map((e: any) => <tr key={e.id}><td>{fmtDate(e.createdAt)}</td><td>{ACTION_LABEL[e.action] ?? e.action}</td><td>{e.actorEmail ?? e.actorType}</td></tr>)}
          </tbody></table></div>
        </section>
      )}
    </>
  );
}
