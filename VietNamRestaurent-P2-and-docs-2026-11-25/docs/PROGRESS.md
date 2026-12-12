# Tiến độ dự án — Vietnamese Pixel Restaurant

> Cập nhật: 25/11/2026. Trạng thái dùng bốn mức: **Xong** (có mã/tài liệu và đã kiểm thử), **Một phần**, **Chưa làm**, **Chưa kiểm chứng** (đã viết nhưng chưa chạy được trong môi trường phát triển).
> Nguồn sự thật cho thiết kế: `docs/DECISION_LOG.md`, `docs/APPROVED_TABLES.md`. Chi tiết P2 và cách chạy: `P2/README.md`.

## 1. Tóm tắt

| Hạng mục | Trạng thái |
|---|---|
| Thiết kế và quyết định | Xong phần cốt lõi; còn vài mục mở (mục 6) |
| P1 prototype giao diện | Xong, đã duyệt, không sửa |
| P2 lõi quy tắc game (`P2/packages/game-core`) | Xong |
| P2 backend (`P2/apps/api`) | Một phần: nền tảng, kinh tế người chơi, phiên, quản trị đã xong; gameplay theo thời gian chưa làm |
| Game Admin Panel (`P2/apps/admin`) | Xong bản đầu (MVP) |
| Kiểm chứng trên PostgreSQL server thật | Chưa kiểm chứng |
| Mô phỏng kiểm chứng số liệu | Một phần: có một lần chạy thử, bộ đầy đủ chưa có |

## 2. Thiết kế và tài liệu

| Việc | Trạng thái |
|---|---|
| Nhật ký quyết định nguyên văn của người dùng (kể cả nhánh hội thoại bị bỏ) | Xong |
| Bảng số liệu đã duyệt (XP, nâng cấp, mở rộng, nội thất, món, lưu lượng, bảo mật…) | Xong |
| Hòa giải mâu thuẫn giữa các nhánh hội thoại (C-01 đến C-06) | Xong |
| Kinh tế E-47A (Xu khởi đầu, giá món, giá nội thất, hoàn tiền, nhịp tiến trình) | Xong, **giá thử**, cần xem lại sau mô phỏng |
| Lưu lượng khách H-45.2.1/H-45.2.2 | Xong |
| Đối chiếu từng dòng PDF đặc tả với quyết định mới | Chưa làm |

## 3. P1

| Việc | Trạng thái |
|---|---|
| Prototype giao diện (TypeScript, Canvas 2D) | Xong, đã duyệt |
| Test | Xong: 6/6 đạt (chạy trên bản `dist/` có sẵn) |
| Chạy lại `tsc`/`npm run build` | Chưa kiểm chứng |

## 4. P2

### 4.1 Lõi quy tắc game (`game-core`) — Xong
Cấu hình cân bằng có phiên bản (`balance.v1`), hệ số sao `0,70 + 0,15 × (R − 1)`, sao theo thời gian chờ và hạn 30 giây, làm mượt điểm sao, XP/level bằng điểm Xu giá gốc, giá nâng cấp Bếp/Phục vụ (+18% rồi +15%), mở rộng diện tích, giá nội thất và quầy thu ngân, số cửa tối đa, hoàn tiền khi bán, kiểm tra cấu hình, so sánh cấu hình, phân tích tác động kinh tế. 13 test, đối chiếu với các bảng đã duyệt.

**Chưa làm:** bảng Buff, mảnh và giá nâng cấp nhân viên, danh mục 70 nhân vật, xác suất Roll và pity trong cấu hình.

### 4.2 API người chơi (`/v1`)

| Việc | Trạng thái |
|---|---|
| Đăng ký khách, nhà hàng, bộ khởi đầu, 500 Xu qua sổ cái | Xong |
| Ví Xu/Premium theo sổ cái, số dư không âm, khóa theo người chơi | Xong |
| Mua/bán nội thất, mua cửa (tối đa 3), mở rộng diện tích, nâng cấp Bếp/Phục vụ | Xong, idempotent theo `requestKey` gắn với tham số, không âm quỹ khi mua song song |
| Danh mục món và nội thất lấy từ cấu hình đang áp dụng | Xong |
| Phiên: access token 15 phút, Refresh Token xoay vòng, cửa sổ thử lại 30 giây, phát hiện dùng lại, hết hạn 30 ngày, một thiết bị | Xong |
| Chế độ bảo trì chặn thao tác ghi | Xong |
| Hàm `settleSales` (cộng Xu/XP, cập nhật level, idempotent theo `sourceRef`) | Xong dưới dạng dịch vụ, **chưa có bộ tính doanh thu gọi nó** |
| Tính doanh thu theo thời gian (online tick, offline Lazy Simulation H-37B) | Chưa làm |
| Checkpoint và nhật ký sự kiện bền vững (A-02.5), khôi phục (A-02.6) | Chưa làm (mới có thông số 60 giây trong cấu hình) |
| Roll nhân viên, kho dự bị, pity, nâng bậc nhân viên, Sổ tay (R-*, H-23…H-33) | Chưa làm |
| Nhân viên và chế độ phục vụ, mô hình vận hành nhà hàng phía server | Chưa làm |
| Chỉnh bố cục (EDITING, đặt/xoay nội thất, kiểm tra đường đi, Seat Anchors H-44) | Chưa làm |
| Đăng nhập tài khoản thật, Google/Facebook, liên kết Guest (A-01) | Chưa làm |
| Realtime/WebSocket, thanh toán thật và Premium, kiểm thử tải H-43 | Chưa làm |

### 4.3 API quản trị (`/admin/v1`) — Xong bản đầu

Đăng nhập email + mật khẩu (scrypt, JWT, khóa tạm khi sai nhiều lần), 4 vai trò và ma trận quyền, quản lý cấu hình có phiên bản với dual control (người soạn không tự duyệt), điều chỉnh ví cần người thứ hai, tìm kiếm và xem hồ sơ người chơi (che email với vai trò không có quyền), khóa/mở khóa, nhật ký kiểm toán chỉ ghi thêm (trigger chặn sửa/xóa, che mật khẩu/token), công tắc tính năng, quản lý quản trị viên (bảo vệ SUPER_ADMIN cuối cùng), tổng quan.

**Chưa làm:** xác thực hai yếu tố, đặt lại mật khẩu qua giao diện (API có sẵn), giới hạn tốc độ theo IP, cookie HttpOnly thay `sessionStorage`.

### 4.4 Game Admin Panel (`P2/apps/admin`) — Xong bản đầu

Trang: Tổng quan, Cấu hình cân bằng (form theo nhóm và JSON, kiểm tra, so sánh, phân tích tác động, gửi duyệt, duyệt/từ chối, con dấu "ĐÃ DUYỆT"), Người chơi (sổ cái dạng cuộn hóa đơn), Điều chỉnh ví, Nhật ký kiểm toán, Vận hành. Giao diện tiếng Việt, phông Be Vietnam Pro.

**Chưa làm:** quản lý danh mục nhân viên và Roll, xem bố cục nhà hàng, biểu đồ doanh thu theo thời gian, xuất CSV, đặt lại mật khẩu quản trị, kiểm thử trên trình duyệt thật (mới chạy trong jsdom), kiểm tra khả năng truy cập bằng công cụ chuyên dụng.

## 5. Kiểm chứng

| Phần | Kết quả | Ghi chú |
|---|---|---|
| `game-core` | 13/13 test đạt | |
| `api` | 25/25 test đạt | Trên PostgreSQL thật chạy bằng WASM (PGlite) với migration của dự án |
| `admin` | `tsc` + `vite build` sạch; 10/10 bước đầu-cuối đạt | Bản build chạy trong jsdom, thao tác trên API thật |
| Cài và chạy lại từ bản clone sạch + patch | Đạt | Ngày 17/11/2026 |
| PostgreSQL server thật qua `@prisma/adapter-pg` | **Chưa kiểm chứng** | Môi trường phát triển không có PostgreSQL |
| `prisma migrate diff` / `migrate deploy` | **Chưa kiểm chứng** | `migration.sql` viết tay, test so khớp tên bảng/cột với `schema.prisma`, chưa so kiểu dữ liệu |
| Docker Compose, trình duyệt thật | **Chưa kiểm chứng** | |
| Mô phỏng số liệu | Một phần | Lần chạy thử đầu game: ~3,5 khách/phút, ~16% quay đi, ~3,2★, Level 5 sau ~63 phút (ước lượng tay: 3,7; 3,5★; 59 phút). Bộ đầy đủ theo từng chặng Level bị mất khi môi trường đặt lại, cần chạy lại |

## 6. Việc còn mở cần người dùng quyết định

Chi tiết ở `docs/OPEN_DECISIONS.md`. Tóm tắt:
- Chín lựa chọn kỹ thuật tạm thời của P2 (`P2/README.md`, mục "Quyết định kỹ thuật tạm thời"): đăng nhập quản trị, vai trò, dual control, làm tròn giá nâng cấp, sao ban đầu 3,0, ranh giới chặng lưu lượng, tọa độ nội thất khởi đầu, phạm vi chưa làm, nơi lưu token.
- Cấu hình đăng nhập Google/Facebook (để lúc lập trình), chi tiết chống gian lận, ngưỡng hiệu suất H-43 (chỉ khóa sau benchmark), thanh toán thật/Premium, cân bằng hàng chờ nhiều cửa.
- Mọi giá ghi "giá thử" (món, nội thất, nâng cấp, Xu khởi đầu, mở rộng) cần xem lại sau khi có mô phỏng đầy đủ.

## 7. Thứ tự làm tiếp đề xuất

1. Chạy `prisma migrate diff` và `migrate deploy` trên PostgreSQL thật; sửa nếu lệch.
2. Mô phỏng xác định đầy đủ, đưa mã mô phỏng vào repo để kiểm chứng các số liệu đã chốt.
3. Dịch vụ giải quyết doanh thu online/offline (dùng `settleSales`), kèm checkpoint và nhật ký sự kiện.
4. Roll nhân viên, kho dự bị, pity, nâng bậc; thêm danh mục 70 nhân vật và các bảng Buff vào cấu hình và Admin Panel.
5. Đăng nhập tài khoản thật và liên kết Guest.
6. Chỉnh bố cục và kiểm tra đường đi phía server.
