import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { CONFIG_STATUS, fmtDate, fmtNum, fmtPct, getPath, setPath, shortId } from '../format';
import { navigate } from '../router';
import { AskDialog, Button, Chip, Empty, ErrorBox, Field, Loading, useAsync, useSeal, useToast } from '../ui';

// ------------------------------------------------------------------ list
export function ConfigList() {
  const { can } = useAuth();
  const toast = useToast();
  const { data, error, loading } = useAsync(() => api('GET', '/configs'), []);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try { const d = await api('POST', '/configs', {}); toast(`Đã tạo bản nháp v${d.version}.`, 'ok'); navigate(`/configs/${d.id}`); }
    catch (e: any) { toast(e.message, 'bad'); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="page-head">
        <div><h1>Cấu hình cân bằng</h1><div className="sub">Món ăn, giá nội thất, nâng cấp, lưu lượng khách… đều là dữ liệu có phiên bản. Một bản mới cần người thứ hai duyệt mới có hiệu lực.</div></div>
        {can('config:write') && <Button variant="primary" busy={busy} onClick={create}>Tạo bản nháp từ bản đang áp dụng</Button>}
      </div>
      {loading && !data ? <Loading /> : error ? <ErrorBox error={error} /> : (
        <div className="table-wrap"><table>
          <thead><tr><th>Phiên bản</th><th>Tên</th><th>Trạng thái</th><th>Người soạn</th><th>Cập nhật</th></tr></thead>
          <tbody>{data.map((c: any) => (
            <tr key={c.id} className="click" onClick={() => navigate(`/configs/${c.id}`)}>
              <td><a href={`#/configs/${c.id}`} onClick={(e) => e.stopPropagation()}>v{c.version}</a></td><td>{c.label}</td>
              <td><Chip tone={CONFIG_STATUS[c.status].tone}>{CONFIG_STATUS[c.status].label}</Chip></td>
              <td className="mono">{shortId(c.createdByAdminId)}</td><td>{fmtDate(c.updatedAt)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}

// ------------------------------------------------------------------ editors
type Col = { key: string; label: string; type?: 'text' | 'number' | 'bool' | 'select'; options?: string[]; step?: number };
type Section =
  | { id: string; title: string; hint?: string; kind: 'object'; path: string; fields: Record<string, string> }
  | { id: string; title: string; hint?: string; kind: 'table'; path: string; cols: Col[]; blank: Record<string, unknown> };

const KINDS = ['table', 'chair', 'kitchen', 'cashier', 'toilet', 'partition', 'floor_decor', 'wall_decor'];
const SECTIONS: Section[] = [
  { id: 'economy', title: 'Kinh tế chung', kind: 'object', path: 'economy', fields: { startingSoft: 'Xu khởi đầu', sellRefundFraction: 'Tỉ lệ hoàn khi bán (0–1)', maxIncomeBuff: 'Trần Buff thu nhập', maxSpeedBuff: 'Trần Buff tốc độ mỗi nhân viên' } },
  { id: 'dishes', title: 'Món ăn', hint: 'Thêm món mới chỉ cần thêm một dòng. Món ăn không có chi phí sản xuất.', kind: 'table', path: 'dishes',
    cols: [{ key: 'id', label: 'Mã (a-z, 0-9, _)' }, { key: 'nameVi', label: 'Tên' }, { key: 'price', label: 'Giá (Xu)', type: 'number' }, { key: 'unlockLevel', label: 'Mở ở cấp', type: 'number' }, { key: 'cookSeconds', label: 'Nấu (giây)', type: 'number' }],
    blank: { id: 'mon_moi', nameVi: 'Món mới', price: 10, unlockLevel: 1, cookSeconds: 8 } },
  { id: 'furniture', title: 'Nội thất', kind: 'table', path: 'furniture',
    cols: [{ key: 'id', label: 'Mã' }, { key: 'nameVi', label: 'Tên' }, { key: 'kind', label: 'Loại', type: 'select', options: KINDS }, { key: 'w', label: 'Rộng', type: 'number' }, { key: 'h', label: 'Cao', type: 'number' }, { key: 'price', label: 'Giá (Xu)', type: 'number' }, { key: 'buyable', label: 'Bán', type: 'bool' }],
    blank: { id: 'X01', nameVi: 'Mẫu mới', kind: 'floor_decor', w: 1, h: 1, price: 100, buyable: true } },
  { id: 'rating', title: 'Đánh giá sao', kind: 'object', path: 'rating', fields: { base: 'Hệ số thu hút ở 1★', perStar: 'Tăng mỗi sao', minStars: 'Sao tối thiểu', maxStars: 'Sao tối đa', smoothingOld: 'Trọng số điểm cũ', smoothingNew: 'Trọng số đánh giá mới', deadlineSeconds: 'Hạn giao món (giây)', walkoutStars: 'Sao khi khách bỏ đi', startingRating: 'Sao ban đầu (giả định)' } },
  { id: 'thresholds', title: 'Ngưỡng sao theo thời gian chờ', kind: 'table', path: 'rating.thresholds', cols: [{ key: 'maxWaitSeconds', label: 'Chờ tối đa (giây)', type: 'number' }, { key: 'stars', label: 'Sao', type: 'number' }], blank: { maxWaitSeconds: 30, stars: 2 } },
  { id: 'upgrades', title: 'Nâng cấp Bếp / Phục vụ', kind: 'object', path: 'upgrades', fields: { maxLevel: 'Cấp tối đa', 'kitchen.level2Cost': 'Giá lên cấp 2 — Bếp (Xu)', 'service.level2Cost': 'Giá lên cấp 2 — Phục vụ (Xu)', capacityPerLevel: 'Công suất thêm mỗi cấp' } },
  { id: 'growth', title: 'Hệ số tăng giá nâng cấp', kind: 'table', path: 'upgrades.growth', cols: [{ key: 'upToLevel', label: 'Đến cấp', type: 'number' }, { key: 'rate', label: 'Tăng mỗi cấp (0–1)', type: 'number', step: 0.01 }], blank: { upToLevel: 50, rate: 0.15 } },
  { id: 'expansions', title: 'Mở rộng diện tích', kind: 'table', path: 'expansions', cols: [{ key: 'level', label: 'Cấp yêu cầu', type: 'number' }, { key: 'size', label: 'Kích thước', type: 'number' }, { key: 'cost', label: 'Giá (Xu)', type: 'number' }], blank: { level: 60, size: 26, cost: 0 } },
  { id: 'xp', title: 'Kinh nghiệm và cấp độ', kind: 'object', path: 'xp', fields: { coefficient: 'Hệ số', exponent: 'Số mũ', pointsPerXp: 'Điểm Xu giá gốc cho 1 XP', maxLevel: 'Cấp tối đa' } },
  { id: 'traffic', title: 'Lưu lượng khách', kind: 'object', path: 'traffic', fields: { interestAtThreeStars: 'Xác suất muốn ghé ở 3★ (0–1)' } },
  { id: 'bands', title: 'Người đi đường theo cấp hiện tại', kind: 'table', path: 'traffic.bands', cols: [{ key: 'fromLevel', label: 'Từ cấp', type: 'number' }, { key: 'toLevel', label: 'Đến cấp', type: 'number' }, { key: 'pedsPerMin', label: 'Người/phút', type: 'number' }], blank: { fromLevel: 51, toLevel: 60, pedsPerMin: 28 } },
  { id: 'doors', title: 'Cửa và quầy thu ngân', kind: 'object', path: '', fields: { 'doors.max': 'Số cửa tối đa', 'doors.extraPrice': 'Giá mỗi cửa thêm (Xu)', 'cashier.extraPrice': 'Giá quầy thu ngân thứ hai trở đi (Xu)' } },
  { id: 'staff', title: 'Giới hạn nhân viên theo cấp', kind: 'table', path: 'staffCaps', cols: [{ key: 'level', label: 'Từ cấp', type: 'number' }, { key: 'cap', label: 'Tối đa', type: 'number' }], blank: { level: 60, cap: 10 } },
  { id: 'timings', title: 'Thời gian vận hành (giây)', kind: 'object', path: 'timings', fields: { doorPassSeconds: 'Qua cửa', cookSeconds: 'Nấu', eatSeconds: 'Ăn', paySeconds: 'Thanh toán', cleanSeconds: 'Dọn bàn', cashierMaxWaitSeconds: 'Chờ thu ngân tối đa' } },
  { id: 'security', title: 'Bảo mật phiên', kind: 'object', path: 'security', fields: { refreshRetryWindowSeconds: 'Cửa sổ thử lại Refresh Token (giây)', checkpointSeconds: 'Chu kỳ checkpoint (giây)' } },
  { id: 'pacing', title: 'Mục tiêu nhịp tiến trình (chỉ để tham khảo)', kind: 'table', path: 'pacingTargets', cols: [{ key: 'level', label: 'Tới cấp', type: 'number' }, { key: 'cumulativeHours', label: 'Tổng giờ vận hành', type: 'number' }], blank: { level: 60, cumulativeHours: 400 } },
];

function Cell({ col, value, readOnly, onChange }: { col: Col; value: any; readOnly: boolean; onChange: (v: any) => void }) {
  const label = col.label;
  if (col.type === 'bool') return <input type="checkbox" aria-label={label} checked={!!value} disabled={readOnly} onChange={(e) => onChange(e.target.checked)} />;
  if (col.type === 'select') return <select aria-label={label} value={value ?? ''} disabled={readOnly} onChange={(e) => onChange(e.target.value)}>{col.options!.map((o) => <option key={o}>{o}</option>)}</select>;
  if (col.type === 'number') return <input type="number" aria-label={label} step={col.step ?? 'any'} value={Number.isFinite(value) ? value : ''} readOnly={readOnly} onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))} />;
  return <input aria-label={label} value={value ?? ''} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />;
}

function SectionEditor({ s, cfg, readOnly, onChange }: { s: Section; cfg: any; readOnly: boolean; onChange: (c: any) => void }) {
  if (s.kind === 'object') {
    return (
      <div className="fields">{Object.entries(s.fields).map(([k, label]) => {
        const full = s.path ? `${s.path}.${k}` : k;
        const v = getPath(cfg, full);
        return <Field key={full} label={label}><input type="number" step="any" value={Number.isFinite(v) ? v : ''} readOnly={readOnly} onChange={(e) => onChange(setPath(cfg, full, e.target.value === '' ? NaN : Number(e.target.value)))} /></Field>;
      })}</div>
    );
  }
  const rows: any[] = getPath(cfg, s.path) ?? [];
  const set = (next: any[]) => onChange(setPath(cfg, s.path, next));
  return (
    <>
      <div className="table-wrap"><table>
        <thead><tr>{s.cols.map((c) => <th key={c.key}>{c.label}</th>)}{!readOnly && <th><span className="sr-only">Xóa</span></th>}</tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i}>{s.cols.map((c) => <td key={c.key}><Cell col={c} value={r[c.key]} readOnly={readOnly} onChange={(v) => set(rows.map((x, j) => (j === i ? { ...x, [c.key]: v } : x)))} /></td>)}
            {!readOnly && <td><Button small variant="danger" onClick={() => set(rows.filter((_, j) => j !== i))} aria-label={`Xóa dòng ${i + 1}`}>Xóa</Button></td>}</tr>
        ))}</tbody>
      </table></div>
      {!readOnly && <p style={{ marginTop: 8 }}><Button small onClick={() => set([...rows, { ...s.blank }])}>Thêm dòng</Button></p>}
    </>
  );
}

function StarterKit({ cfg, readOnly, onChange }: { cfg: any; readOnly: boolean; onChange: (c: any) => void }) {
  return (
    <div className="fields">
      <Field label="Nội thất khởi đầu" hint="mã cách nhau bằng dấu phẩy"><input value={(cfg.starterKit?.furnitureIds ?? []).join(', ')} readOnly={readOnly} onChange={(e) => onChange(setPath(cfg, 'starterKit.furnitureIds', e.target.value.split(',').map((x) => x.trim()).filter(Boolean)))} /></Field>
      <Field label="Số cửa khởi đầu"><input type="number" value={cfg.starterKit?.doors ?? ''} readOnly={readOnly} onChange={(e) => onChange(setPath(cfg, 'starterKit.doors', Number(e.target.value)))} /></Field>
    </div>
  );
}

// ------------------------------------------------------------------ detail
export function ConfigDetail({ id }: { id: string }) {
  const { admin, can } = useAuth();
  const toast = useToast();
  const seal = useSeal();
  const { data: row, error, loading, reload } = useAsync(() => api('GET', `/configs/${id}`), [id]);
  const [draft, setDraft] = useState<any>(null);
  const [tab, setTab] = useState<'edit' | 'diff' | 'analytics' | 'json'>('edit');
  const [issues, setIssues] = useState<{ path: string; message: string }[] | null>(null);
  const [busy, setBusy] = useState('');
  const [dlg, setDlg] = useState<'approve' | 'reject' | null>(null);
  const [jsonText, setJsonText] = useState('');
  const [jsonErr, setJsonErr] = useState('');

  useEffect(() => { if (row) { setDraft(JSON.parse(JSON.stringify(row.payload))); setIssues(null); } }, [row]);
  useEffect(() => { if (tab === 'json' && draft) setJsonText(JSON.stringify(draft, null, 2)); }, [tab, draft]);
  const dirty = useMemo(() => !!row && !!draft && JSON.stringify(row.payload) !== JSON.stringify(draft), [row, draft]);

  if (loading && !row) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  if (!row || !draft) return null;
  const status = CONFIG_STATUS[row.status];
  const editable = row.status === 'DRAFT' && can('config:write');
  const isAuthor = row.createdByAdminId === admin?.id;

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try { await fn(); } catch (e: any) { toast(e.message, 'bad'); if (Array.isArray(e.details)) setIssues(e.details); } finally { setBusy(''); }
  };
  const save = () => run('save', async () => { await api('PUT', `/configs/${id}`, { payload: draft }); toast('Đã lưu bản nháp.', 'ok'); reload(); });
  const validate = () => run('validate', async () => {
    const r = await api('POST', `/configs/${id}/validate`);
    setIssues(r.issues); toast(r.ok ? 'Cấu hình hợp lệ.' : `Có ${r.issues.length} lỗi cần sửa.`, r.ok ? 'ok' : 'bad');
  });
  const submit = () => run('submit', async () => {
    if (dirty) await api('PUT', `/configs/${id}`, { payload: draft });
    await api('POST', `/configs/${id}/submit`); toast('Đã gửi duyệt. Cần người khác duyệt để áp dụng.', 'ok'); reload();
  });
  const fork = () => run('fork', async () => { const d = await api('POST', '/configs', { baseId: id }); toast(`Đã tạo bản nháp v${d.version}.`, 'ok'); navigate(`/configs/${d.id}`); });
  const applyJson = () => { try { setDraft(JSON.parse(jsonText)); setJsonErr(''); toast('Đã nạp JSON vào bản nháp (chưa lưu).', 'ok'); } catch (e: any) { setJsonErr(`JSON không hợp lệ: ${e.message}`); } };

  return (
    <>
      <p><a href="#/configs">← Danh sách cấu hình</a></p>
      <div className="page-head">
        <div>
          <h1>v{row.version} · {row.label}</h1>
          <div className="sub"><Chip tone={status.tone}>{status.label}</Chip> {row.publishedAt && <>Áp dụng lúc {fmtDate(row.publishedAt)} · </>}Người soạn <span className="mono">{shortId(row.createdByAdminId)}</span>{row.reviewNote && <> · Ghi chú duyệt: {row.reviewNote}</>}</div>
        </div>
        <div className="bar">
          {editable && <><Button onClick={save} busy={busy === 'save'} disabled={!dirty}>Lưu bản nháp</Button><Button onClick={validate} busy={busy === 'validate'}>Kiểm tra</Button><Button variant="primary" onClick={submit} busy={busy === 'submit'}>Gửi duyệt</Button></>}
          {row.status === 'IN_REVIEW' && can('config:approve') && (
            <>
              <Button variant="ok" disabled={isAuthor} onClick={() => setDlg('approve')} title={isAuthor ? 'Người soạn không được tự duyệt' : undefined}>Duyệt và áp dụng</Button>
              <Button variant="danger" disabled={isAuthor} onClick={() => setDlg('reject')}>Từ chối</Button>
            </>
          )}
          {row.status !== 'DRAFT' && row.status !== 'IN_REVIEW' && can('config:write') && <Button onClick={fork} busy={busy === 'fork'}>Tạo bản nháp từ bản này</Button>}
        </div>
      </div>
      {row.status === 'IN_REVIEW' && isAuthor && <div className="notice warn">Bạn là người soạn bản này nên không thể tự duyệt. Hãy nhờ một quản trị viên khác có quyền duyệt.</div>}
      {dirty && editable && <div className="notice warn">Có thay đổi chưa lưu.</div>}
      {issues && issues.length > 0 && <div className="notice bad" role="alert"><b>Cần sửa {issues.length} lỗi:</b><ul>{issues.map((i, k) => <li key={k}><code>{i.path}</code>: {i.message}</li>)}</ul></div>}
      {issues && issues.length === 0 && <div className="notice">Cấu hình hợp lệ.</div>}

      <div className="tabs" role="tablist">
        {([['edit', 'Chỉnh sửa'], ['diff', 'So sánh'], ['analytics', 'Phân tích tác động'], ['json', 'JSON nâng cao']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'edit' && (
        <>
          <Field label="Tên bản cấu hình"><input value={draft.label ?? ''} readOnly={!editable} onChange={(e) => setDraft(setPath(draft, 'label', e.target.value))} /></Field>
          {SECTIONS.slice(0, 1).concat(SECTIONS.slice(1)).map((s) => (
            <details key={s.id} open={['economy', 'dishes'].includes(s.id)} style={{ margin: '16px 0' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600, marginBottom: 8 }}>{s.title}</summary>
              {s.hint && <p className="muted">{s.hint}</p>}
              <SectionEditor s={s} cfg={draft} readOnly={!editable} onChange={setDraft} />
            </details>
          ))}
          <details style={{ margin: '16px 0' }}><summary style={{ cursor: 'pointer', fontWeight: 600, marginBottom: 8 }}>Bộ khởi đầu</summary><StarterKit cfg={draft} readOnly={!editable} onChange={setDraft} /></details>
        </>
      )}
      {tab === 'diff' && <DiffTab id={id} />}
      {tab === 'analytics' && <Analytics id={id} dirty={dirty} />}
      {tab === 'json' && (
        <>
          <p className="muted">Dành cho người rành dữ liệu. Sau khi nạp JSON, hãy bấm “Lưu bản nháp” rồi “Kiểm tra”.</p>
          {jsonErr && <div className="notice bad" role="alert">{jsonErr}</div>}
          <textarea className="mono" style={{ minHeight: 360 }} value={jsonText} readOnly={!editable} onChange={(e) => setJsonText(e.target.value)} aria-label="JSON cấu hình" />
          {editable && <p style={{ marginTop: 8 }}><Button onClick={applyJson}>Nạp JSON vào bản nháp</Button></p>}
        </>
      )}

      <AskDialog open={dlg === 'approve'} title={`Duyệt và áp dụng v${row.version}`} tone="ok" confirmLabel="Duyệt và áp dụng" label="Ghi chú duyệt" description="Bản này sẽ thay bản đang áp dụng ngay lập tức. Người chơi sẽ thấy giá và danh mục mới." onClose={() => setDlg(null)}
        onConfirm={async (note) => { await api('POST', `/configs/${id}/approve`, { note }); setDlg(null); seal(`v${row.version}`); toast(`Đã áp dụng cấu hình v${row.version}.`, 'ok'); reload(); }} />
      <AskDialog open={dlg === 'reject'} title={`Từ chối v${row.version}`} tone="danger" confirmLabel="Từ chối" label="Lý do từ chối" required onClose={() => setDlg(null)}
        onConfirm={async (note) => { await api('POST', `/configs/${id}/reject`, { note }); setDlg(null); toast('Đã từ chối bản cấu hình.', 'ok'); reload(); }} />
    </>
  );
}

const show = (v: unknown) => (v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function DiffTab({ id }: { id: string }) {
  const { data, error, loading } = useAsync(() => api('GET', `/configs/${id}/diff`), [id]);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <>
      <p className="muted">So với v{data.from.version}.</p>
      {data.changes.length === 0 ? <Empty>Không có thay đổi.</Empty> : (
        <div className="table-wrap"><table><thead><tr><th>Mục</th><th>Trước</th><th>Sau</th><th>Loại</th></tr></thead><tbody>
          {data.changes.map((c: any, i: number) => (
            <tr key={i}><td><code>{c.path}</code></td><td className="mono">{show(c.before)}</td><td className="mono">{show(c.after)}</td>
              <td><Chip tone={c.kind === 'added' ? 'live' : c.kind === 'removed' ? 'bad' : 'review'}>{c.kind === 'added' ? 'Thêm' : c.kind === 'removed' ? 'Xóa' : 'Sửa'}</Chip></td></tr>
          ))}
        </tbody></table></div>
      )}
    </>
  );
}

function Analytics({ id, dirty }: { id: string; dirty: boolean }) {
  const { data, error, loading } = useAsync(() => api('GET', `/configs/${id}/analytics`), [id]);
  const [all, setAll] = useState(false);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const s = data.summary;
  return (
    <>
      {dirty && <div className="notice warn">Phân tích dựa trên bản đã lưu. Hãy lưu bản nháp để cập nhật.</div>}
      <h2>Tổng quan kinh tế</h2>
      <div className="table-wrap"><table><tbody>
        <tr><th scope="row">Giá món trung bình</th><td className="num">{s.averageDishPrice.toFixed(2)} Xu</td><th scope="row">Doanh thu giá gốc để đạt cấp tối đa</th><td className="num">{fmtNum(s.lifetimeBaseIncomeToMaxLevel)} Xu</td></tr>
        <tr><th scope="row">Tổng nâng cấp Bếp</th><td className="num">{fmtNum(s.upgrades.kitchenTotal)} Xu</td><th scope="row">Tổng nâng cấp Phục vụ</th><td className="num">{fmtNum(s.upgrades.serviceTotal)} Xu</td></tr>
        <tr><th scope="row">Tổng nâng cấp / doanh thu đến cấp tối đa</th><td className="num">{fmtPct(s.upgrades.ratioToLifetimeIncome)}</td><th scope="row">Tổng chi phí mở rộng</th><td className="num">{fmtNum(s.expansionTotal)} Xu</td></tr>
      </tbody></table></div>
      <h2 style={{ marginTop: 22 }}>Nhịp tiến trình ngụ ý</h2>
      <div className="table-wrap"><table><thead><tr><th>Tới cấp</th><th className="num">Tổng giờ vận hành</th><th className="num">Xu giá gốc cần/phút</th><th className="num">Khách phục vụ/phút</th></tr></thead><tbody>
        {s.pacing.map((p: any) => <tr key={p.toLevel}><td>{p.toLevel}</td><td className="num">{p.cumulativeHours}</td><td className="num">{p.baseXuPerMin.toFixed(1)}</td><td className="num">{p.customersPerMin.toFixed(2)}</td></tr>)}
      </tbody></table></div>
      <p className="muted" style={{ marginTop: 8 }}>Đây là phép tính từ cấu hình, chưa phải kết quả mô phỏng.</p>
      <h2 style={{ marginTop: 22 }}>Bảng cấp độ</h2>
      <div className="table-wrap"><table><thead><tr><th>Cấp</th><th className="num">XP để lên cấp kế</th><th className="num">XP tích lũy để đạt</th><th className="num">Xu giá gốc tương đương</th><th className="num">Người đi đường/phút</th></tr></thead><tbody>
        {(all ? data.levels : data.levels.slice(0, 12)).map((l: any) => <tr key={l.level}><td>{l.level}</td><td className="num">{fmtNum(l.xpToAdvance)}</td><td className="num">{fmtNum(l.xpToReach)}</td><td className="num">{fmtNum(l.baseXuToReach)}</td><td className="num">{l.pedsPerMin}</td></tr>)}
      </tbody></table></div>
      <p style={{ marginTop: 8 }}><Button small onClick={() => setAll(!all)}>{all ? 'Thu gọn' : 'Xem đủ 50 cấp'}</Button></p>
    </>
  );
}
