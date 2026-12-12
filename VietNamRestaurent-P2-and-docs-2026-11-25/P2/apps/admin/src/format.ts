import type { Role } from './api';

export const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? '–' : new Intl.NumberFormat('vi-VN').format(n));
export const fmtPct = (n: number, d = 0) => `${(n * 100).toFixed(d)}%`;
export const fmtDate = (v: string | Date | null | undefined) =>
  v ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(v)) : '–';
export const shortId = (id?: string | null) => (id ? id.slice(0, 8) : '–');

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: 'Quản trị tối cao', ECONOMY_ADMIN: 'Quản lý kinh tế', SUPPORT: 'Hỗ trợ người chơi', AUDITOR: 'Kiểm toán',
};
export const CONFIG_STATUS: Record<string, { label: string; tone: 'draft' | 'review' | 'live' | 'muted' | 'bad' }> = {
  DRAFT: { label: 'Bản nháp', tone: 'draft' }, IN_REVIEW: { label: 'Chờ duyệt', tone: 'review' },
  PUBLISHED: { label: 'Đang áp dụng', tone: 'live' }, ARCHIVED: { label: 'Đã lưu trữ', tone: 'muted' }, REJECTED: { label: 'Bị từ chối', tone: 'bad' },
};
export const ADJ_STATUS: Record<string, { label: string; tone: 'review' | 'live' | 'bad' }> = {
  PENDING: { label: 'Chờ duyệt', tone: 'review' }, APPROVED: { label: 'Đã duyệt', tone: 'live' }, REJECTED: { label: 'Từ chối', tone: 'bad' },
};
export const LEDGER_REASON: Record<string, string> = {
  STARTER_GRANT: 'Quà khởi đầu', UPGRADE_PURCHASE: 'Nâng cấp', EXPANSION_PURCHASE: 'Mở rộng diện tích', FURNITURE_PURCHASE: 'Mua nội thất',
  FURNITURE_SELL: 'Bán nội thất', DOOR_PURCHASE: 'Mua cửa', SALES_SETTLEMENT: 'Doanh thu bán món', ADMIN_ADJUSTMENT: 'Điều chỉnh của quản trị',
};
export const ACTION_LABEL: Record<string, string> = {
  'admin.login': 'Đăng nhập quản trị', 'admin.login_failed': 'Đăng nhập thất bại', 'admin.logout': 'Đăng xuất', 'admin.bootstrap': 'Tạo quản trị đầu tiên',
  'admin.created': 'Tạo tài khoản quản trị', 'admin.updated': 'Sửa tài khoản quản trị',
  'config.bootstrap': 'Khởi tạo cấu hình', 'config.draft_created': 'Tạo bản nháp cấu hình', 'config.draft_updated': 'Sửa bản nháp cấu hình',
  'config.submitted': 'Gửi duyệt cấu hình', 'config.published': 'Áp dụng cấu hình', 'config.rejected': 'Từ chối cấu hình',
  'wallet.adjustment_requested': 'Đề nghị điều chỉnh ví', 'wallet.adjustment_applied': 'Áp dụng điều chỉnh ví', 'wallet.adjustment_rejected': 'Từ chối điều chỉnh ví',
  'player.viewed': 'Xem hồ sơ người chơi', 'player.banned': 'Khóa người chơi', 'player.unbanned': 'Mở khóa người chơi', 'flag.changed': 'Đổi công tắc tính năng',
};
export const FLAG_LABEL: Record<string, string> = {
  checkout_enabled: 'Thanh toán tiền thật', multiplayer_enabled: 'Nhiều người cùng quán', maintenance_mode: 'Chế độ bảo trì',
};

export function getPath(obj: any, path: string): any { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj); }
export function setPath<T>(obj: T, path: string, value: unknown): T {
  const clone: any = Array.isArray(obj) ? [...(obj as any)] : { ...(obj as any) };
  const [head, ...rest] = path.split('.');
  clone[head] = rest.length ? setPath(clone[head] ?? {}, rest.join('.'), value) : value;
  return clone;
}
