# P2 — Backend, game-core và Game Admin Panel

Trạng thái: **đã bắt đầu lập trình** theo ủy quyền của chủ dự án (xem `../docs/DECISION_LOG.md` Phụ lục E). P1 (prototype giao diện) không bị sửa.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `packages/game-core` | Quy tắc game thuần TypeScript, không phụ thuộc framework: cấu hình cân bằng có phiên bản (`balance.v1`), hệ số sao, XP/level, giá nâng cấp, hoàn tiền khi bán, kiểm tra cấu hình, so sánh cấu hình, phân tích tác động. Mọi con số lấy từ `../docs/APPROVED_TABLES.md`. |
| `apps/api` | NestJS + Prisma 7 + PostgreSQL. API người chơi (`/v1`) và API quản trị (`/admin/v1`). |
| `apps/admin` | Game Admin Panel (React + Vite, tiếng Việt). |

## Chạy thử

Yêu cầu Node ≥ 22.12 và PostgreSQL 16 (có `docker-compose.yml`).

```bash
cd P2
npm install
docker compose up -d db                         # hoặc dùng PostgreSQL có sẵn
cp apps/api/.env.example apps/api/.env          # điền 3 secret (≥32 ký tự) và tài khoản quản trị đầu tiên
cd apps/api && npx prisma migrate deploy && cd ../..
npm run build:core && npm run build:api
export $(grep -v '^#' apps/api/.env | xargs) && npm run start -w @vpr/api    # API :3000
cp apps/admin/.env.example apps/admin/.env && npm run dev -w @vpr/admin       # Admin Panel :5173
```

Lần đầu khởi động API tự tạo cấu hình `balance-v1`, ba công tắc tính năng (đều tắt) và, nếu chưa có quản trị viên nào, tài khoản `SUPER_ADMIN` từ `BOOTSTRAP_ADMIN_*`. Không có mật khẩu mặc định.

## Kiểm tra

```bash
npm run check                 # build + test game-core và API
npm run e2e -w @vpr/admin     # Admin Panel thật chạy trong jsdom, thao tác trên API thật
```

Kết quả khi viết tài liệu này (ngày 17/11/2026, môi trường không có PostgreSQL và không tải được engine Prisma):
- `game-core`: 13 test đạt (khớp các bảng đã duyệt: XP, tổng mở rộng 459.000 Xu, tổng nâng cấp, hoàn tiền…).
- `api`: 25 test đạt trên PostgreSQL thật chạy bằng WASM (PGlite) với migration của dự án: ràng buộc DB (nhật ký kiểm toán chỉ ghi thêm, số dư không âm, chỉ một cấu hình đang áp dụng), kinh tế người chơi (idempotent, không âm quỹ khi mua song song), phiên (xoay Refresh Token, cửa sổ thử lại, phát hiện dùng lại, một thiết bị), quản trị (RBAC, dual control, nhật ký, khóa tài khoản, bảo trì).
- `admin`: build sạch (`tsc` + `vite build`) và 10 bước đầu-cuối đạt (đăng nhập, soạn cấu hình, gửi duyệt, người thứ hai duyệt, điều chỉnh ví 2 người, nhật ký).

**Chưa được kiểm chứng trong môi trường này:** chạy với PostgreSQL server thật qua `@prisma/adapter-pg`, `prisma migrate deploy`/`migrate diff` (môi trường không tải được engine), Docker, trình duyệt thật. `migration.sql` được viết tay; test so khớp tên bảng/cột với `schema.prisma` nhưng nên chạy `npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script` để xác nhận không lệch kiểu dữ liệu.

## Game Admin Panel

| Trang | Việc làm được | Quyền |
|---|---|---|
| Tổng quan | hàng việc cần xử lý, số liệu, phân bố cấp độ, hoạt động gần đây | `dashboard:read` |
| Cấu hình cân bằng | tạo bản nháp, sửa món/nội thất/giá/nâng cấp/lưu lượng bằng form hoặc JSON, kiểm tra, so sánh, xem tác động kinh tế, gửi duyệt, duyệt/từ chối bởi người thứ hai, khôi phục bằng bản nháp mới từ bản cũ | `config:read/write/approve` |
| Người chơi | tìm kiếm, hồ sơ, nhà hàng, nội thất, sổ cái ví dạng cuộn hóa đơn, khóa/mở khóa | `player:read`, `player:ban` |
| Điều chỉnh ví | đề nghị cộng/trừ Xu hoặc Premium, duyệt/từ chối bởi người thứ hai | `wallet:adjust`, `wallet:approve` |
| Nhật ký kiểm toán | lọc, xem chi tiết; chỉ ghi thêm (có trigger chặn sửa/xóa) | `audit:read` |
| Vận hành | công tắc `checkout_enabled`, `multiplayer_enabled`, `maintenance_mode`; quản lý tài khoản quản trị | `flags:*`, `admin:manage` |

Vai trò: `SUPER_ADMIN` (mọi quyền), `ECONOMY_ADMIN` (soạn và duyệt cấu hình, duyệt điều chỉnh ví), `SUPPORT` (xem email, đề nghị điều chỉnh, khóa người chơi), `AUDITOR` (chỉ đọc, email bị che).

## Quyết định kỹ thuật tạm thời — cần chủ dự án duyệt

Đây là lựa chọn của người lập trình khi đặc tả chưa nói rõ, không phải quyết định thiết kế đã duyệt.

1. Đăng nhập quản trị bằng email + mật khẩu (scrypt), JWT HS256 sống 8 giờ, đăng xuất hoặc đổi vai trò làm mất hiệu lực ngay; khóa tạm sau 5 lần sai trong 15 phút.
2. Bốn vai trò quản trị và ma trận quyền ở `apps/api/src/admin/permissions.ts`.
3. Dual control: mọi điều chỉnh ví và mọi lần áp dụng cấu hình cần người thứ hai. Có thể nới cho khoản nhỏ bằng `ADJUSTMENT_AUTO_APPLY_LIMIT` (mặc định 0 = luôn cần người thứ hai).
4. Giá nâng cấp được làm tròn về số nguyên gần nhất ở bước cuối (đặc tả chưa quy định cách làm tròn).
5. Sao ban đầu của nhà hàng là 3,0 (đặc tả chưa quy định; mô phỏng dùng 3,0).
6. Chặng lưu lượng khách tính theo **cấp hiện tại**: 1–4, 5–9, 10–19, 20–29, 30–50.
7. Tọa độ đặt nội thất khởi đầu chưa có trong đặc tả nên để trống (`x`, `y` rỗng, trạng thái `PLACED`).
8. Khách chọn đơn (đăng nhập Google/Facebook), ví Premium mua bằng tiền thật, Roll nhân viên/pity, mô phỏng offline và realtime **chưa làm**.
9. Token quản trị lưu trong `sessionStorage` của trình duyệt (mất khi đóng tab). Nếu cần an toàn hơn có thể chuyển sang cookie `HttpOnly` kèm bảo vệ CSRF.

## Việc kế tiếp đề xuất

1. Chạy `migrate diff` và `migrate deploy` trên PostgreSQL thật; sửa nếu lệch.
2. Dịch vụ giải quyết doanh thu (online tick và offline Lazy Simulation, A-02/H-37B) dùng `EconomyService.settleSales` đã có và idempotent theo `sourceRef`.
3. Roll nhân viên, kho dự bị, pity (R-03, H-23…H-33) với bảng ở `../docs/APPROVED_TABLES.md`; thêm danh mục 70 nhân vật vào cấu hình.
4. Đăng nhập tài khoản thật và liên kết Guest (A-01); giới hạn một thiết bị đã có.
5. Mô phỏng xác định để kiểm chứng các ước lượng tay ở `../docs/APPROVED_TABLES.md` §8.
