# Pending decisions (NOT APPROVED)

> Cập nhật theo phiên làm việc 09–12/11/2026. Quyết định đã chốt nằm ở `docs/DECISION_LOG.md` (Phụ lục E) và `docs/APPROVED_TABLES.md` §8.
> Không diễn giải mục tiêu, ví dụ hay giả thuyết thành thông số đã duyệt. Mỗi lần chỉ đề xuất một quyết định, dừng chờ APPROVED / REVISION.

## 1. Còn mở

1. **Mô phỏng kiểm chứng.** Người dùng đã cho phép (13/11/2026). Một lần chạy thử cho thấy cấu hình đầu game (4 ghế, 1 đầu bếp, 1 phục vụ, 20 người đi đường/phút) cho khoảng 3,5 khách phục vụ/phút, khoảng 16% khách quay đi, sao trung bình khoảng 3,2★ và đạt Level 5 sau khoảng 63 phút, gần với ước lượng tay (3,7 khách/phút, 3,5★, 59 phút). Bộ thí nghiệm đầy đủ theo từng chặng Level **chưa có kết quả** (mã mô phỏng bị mất khi môi trường làm việc đặt lại) và cần chạy lại.
2. **Cấu hình đăng nhập Google/Facebook:** để tới lúc bắt đầu lập trình.
3. **Chống gian lận:** các chi tiết còn lại ngoài quy tắc đã duyệt (A-02.2, A-02.4, A-03.3).
4. **Ngưỡng hiệu suất H-43** chỉ là mục tiêu sơ bộ; chỉ khóa sức chứa sau benchmark.
5. **Thanh toán thật / Premium, PSP, rà soát pháp lý:** vẫn OPEN theo SRS v1.0.
6. **Cách cân bằng hàng chờ khi có nhiều cửa:** F-31B đã chốt lưu lượng riêng mỗi cửa; ở lưu lượng đã chọn một cửa chỉ bận khoảng 24 đến 35% (ước lượng tay), chưa kiểm chứng bằng mô phỏng.
7. **Mọi tham số không có trong đặc tả đã khóa** vẫn là TBD, không phải quyền tự chọn.

## 1b. Quyết định kỹ thuật tạm thời của P2 (cần duyệt)
Chín lựa chọn kỹ thuật chưa có trong đặc tả (đăng nhập quản trị, vai trò, dual control, làm tròn giá nâng cấp, sao ban đầu 3,0, ranh giới chặng lưu lượng, tọa độ nội thất khởi đầu, phạm vi chưa làm, nơi lưu token quản trị) nằm ở `P2/README.md` mục "Quyết định kỹ thuật tạm thời".

## 2. Giá thử cần xem lại khi cân bằng
Giá món, giá 19 mẫu nội thất, giá cấp 2 và công suất mỗi cấp của Bếp/Phục vụ, chi phí mở rộng 459.000 Xu, Xu khởi đầu 500: tất cả là **giá thử**, xem lại sau khi có mô phỏng. Tổng nâng cấp Bếp và Phục vụ (4,61 triệu Xu) gấp khoảng 2,8 lần tổng doanh thu giá gốc tới Level 50 (1,66 triệu Xu); người dùng đã chọn giữ.

---

## Đã giải quyết (giữ để truy vết)

| Mục | Kết quả | Nguồn |
|---|---|---|
| Giá trị của mở rộng diện tích và ghế dư | Giữ nguyên: chủ yếu cho bố cục, không tăng người đi đường theo quy mô | Phụ lục E |
| Xác suất khách chọn món | Khách chọn đều giữa 6 món (giá trung bình 18,83 Xu) | Phụ lục E |
| Chi phí món ăn | Món ăn không có chi phí sản xuất; thu nhập = giá bán nhân Buff | Phụ lục E |
| H-45.2.1 lượng khách đầu game | 20 người đi đường/phút, 20% muốn ghé tại 3★, mục tiêu sao khởi đầu ~3,5★ | Phụ lục E |
| H-45.2.2 lượng khách theo Level | 20 / 21 / 27 / 28 / 28 người đi đường/phút theo chặng | Phụ lục E |
| H-45.2 hệ số sao | 0,70 + 0,15 × (R − 1) (C-01) | Phụ lục E |
| Số cửa tối đa | 3 cửa (1 cửa đầu + 2 cửa mua, 1.500 Xu/cửa) | Phụ lục E |
| E-47A cân bằng kinh tế | 500 Xu khởi đầu, giá 19 mẫu, hoàn 50%, giá món, mốc 1/6/30/80/285 giờ | Phụ lục E |
| Thông số bảo mật còn trống | Thử lại Refresh Token 30 s, checkpoint 60 s | Phụ lục E |
| Ghép bàn–ghế xác định | H-44(A): tự liên kết theo Seat Anchors khi xác nhận bố cục; bàn 2 vị trí A/B; ghế chỉ phục vụ 1 khách; chỗ không có ghế hợp lệ bị vô hiệu | #532 |
| Kiểm tra đường đi | H-39B(A): lỗi cấu trúc / cửa bị chặn thì không áp dụng; nội thất riêng lẻ không tiếp cận được thì cảnh báo, vô hiệu hóa, vẫn cho RUNNING | #392 |
| Liên kết Guest ↔ tài khoản | A-01(A): chỉ liên kết với tài khoản chưa có tiến trình; không tự gộp/ghi đè | #480 |
| UX phiên bị thu hồi / thiết bị mới | A-02.3(A) | #496 |
| UX nhận thu nhập offline | A-02.1(A) + A-02.2(A) | #484, #492 |
| Anti-cheat (một phần) | A-02.4, A-02.5, A-02.6, A-03.3 | #499–#520 |
