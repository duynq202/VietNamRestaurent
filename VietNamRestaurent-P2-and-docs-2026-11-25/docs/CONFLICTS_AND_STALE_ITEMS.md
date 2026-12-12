# CONFLICTS AND STALE ITEMS — mâu thuẫn và mục lỗi thời

> Cập nhật: 05/11/2026. Đối chiếu `docs/CODEX_MASTER_PROMPT.md`, `docs/FIRST_TASK.md`, `README.md`, `docs/MIGRATION_CHECKLIST.md` (bản trước đợt cập nhật này) với toàn bộ tin nhắn người dùng trong cuộc trò chuyện ChatGPT gốc (`docs/DECISION_LOG.md`).
> Theo quy tắc của dự án: **không tự chọn cách hòa giải khi chưa có quyết định**. Cột "Đề xuất xử lý" chỉ là gợi ý để người dùng chọn; mục nào ghi "đã ghi chú" nghĩa là tài liệu cũ vẫn giữ nguyên chữ, chỉ được gắn chú thích `[CẬP NHẬT 2026-11-05]`.

## A0. Kết quả giải quyết (người dùng chốt 09–12/11/2026)

| ID | Kết quả | Chi tiết |
|---|---|---|
| C-01 | **Đã chốt:** 0,70× đến 1,30×, công thức `0,70 + 0,15 × (R − 1)` | `APPROVED_TABLES.md` §8.1 |
| C-02 | **Đã chốt:** giữ bảng 459.000 Xu làm giá tạm, xem lại khi cân bằng | §4 và §8.8 |
| C-03 | **Đã chốt:** bộ giá 10/12/16/20/25/30 Xu làm giá thử; cả 6 món mở từ Level 1 | §8.3 |
| C-04 | **Đã chốt:** giá cấp 2 Bếp 200 / Phục vụ 160 Xu, +2% công suất mỗi cấp (tuyến tính), giữ giá +18%/+15% mỗi cấp | §8.6 |
| C-05 | **Đã chốt:** XP 1 trên 20 Xu giá gốc, đường cong là XP mỗi bước, lưu theo điểm Xu giá gốc | §8.7 |
| C-06 | **Đã chốt (E-47A):** 500 Xu khởi đầu, giá 19 mẫu nội thất, hoàn 50% giá đã trả khi bán, mốc nhịp tiến trình 1/6/30/80/285 giờ | §8.2, §8.4, §8.5, §8.9 |

Các hệ quả Claude đã nêu cho người dùng trước khi chốt (chưa phải quyết định) nằm ở `APPROVED_TABLES.md` §8.13: lượng khách phẳng từ Level 20 nên ghế dư không tăng doanh thu; tổng nâng cấp 4,61 triệu Xu vượt tổng doanh thu tới Level 50; mọi ước lượng chưa được mô phỏng.

## A. Bảng gốc (giữ để truy vết, đã giải quyết ở A0)

| ID | Vấn đề | Tài liệu cũ | Quyết định/tin nhắn người dùng | Đề xuất xử lý |
|---|---|---|---|---|
| C-01 | Hệ số thu hút khách theo sao, mốc 1★ | `CODEX_MASTER_PROMPT.md` §5 và `FIRST_TASK.md`: 0,75× ở 1★ đến 1,30× ở 5★ | **Hai nguồn đều do người dùng viết, ở hai nhánh khác nhau.** Nhánh hiện hành #82: "0,7×–1,3×" (1★ 0,70; 2★ 0,85; 3★ 1,00; 4★ 1,15; 5★ 1,30). Nhánh bị bỏ (24/10 05:12): "C-06: hệ số sao 0,75–1,30" (Phụ lục D của `DECISION_LOG.md`). ChatGPT dùng 0,75× ở #547/#551 (kể cả 2★ = 0,875×) dù nhánh hiện hành ghi 0,7× | Người dùng chọn 0,70× hay 0,75×. Gợi ý nội suy tuyến tính một công thức duy nhất |
| C-02 | Chi phí mở rộng diện tích | `CODEX_MASTER_PROMPT.md` §8: L30 40.000, L40 80.000, L50 160.000 (cộng với các mốc trước = 314.000 Xu) | #112 duyệt F-06/F-07 "tổng 459.000 Xu" với L30 55.000, L40 120.000, L50 250.000 (xem `APPROVED_TABLES.md` §4). Nhưng #415 (H-41) ghi "chưa quy định chi phí Xu vì E-47A tạm hoãn" | Xác nhận bảng 459.000 Xu vẫn có hiệu lực hay phải chốt lại tại E-47A |
| C-03 | Giá món ăn | `CODEX_MASTER_PROMPT.md` §7: 10/12/16/20/25/30 Xu | Bộ giá này là "CB-03 phương án B" do người dùng chọn ở **nhánh bị bỏ** (24/10 05:28). Nhánh hiện hành **không có** quyết định giá món: chỉ có bảng đề xuất 20/26/34/42/54/70 Xu (#84, ghi là chưa duyệt); #231 nhận xét doanh thu quá cao, #239 hoãn (E-47A) | Quyết định bộ giá khi chốt E-47A; hiện không coi bộ nào là khóa |
| C-04 | Nâng cấp Bếp/Phục vụ: +2%/cấp, giá cấp 2 | `CODEX_MASTER_PROMPT.md` §6: cấp 2 Bếp 200 Xu, Phục vụ 160 Xu; +2% công suất mỗi cấp | Nhánh hiện hành duyệt: tối đa cấp 50, giá +18%/cấp đến cấp 30 rồi +15% (#85, #224); #85 chỉ nêu "công suất tăng có giới hạn"; U-03 (#116) bỏ nâng cấp Bàn ghế; "2% mỗi cấp" chỉ nêu cho dọn bàn (#187). "+2% công suất mỗi cấp" và "Bàn ghế thêm 2 chỗ/cấp" là của **nhánh bị bỏ** (CB-01/02, 24/10 05:21, kèm "phục vụ mất 6 giây/món"). Giá 200/160 Xu chỉ thấy trong bảng ví dụ của trợ lý (#47) | Xác nhận hệ số công suất/cấp và giá cấp 2 khi chốt E-47A |
| C-05 | Công thức XP | `CODEX_MASTER_PROMPT.md` §3: "5 XP per completed cashier payment" | Nhánh bị bỏ (24/10 05:03, L-02): "5 XP mỗi món bán thành công, thêm 1 XP nếu đánh giá 4–5 sao", và baseline ceil(100 × level^1.5). Nhánh hiện hành: #82 (L-02) 1 XP trên 20 Xu giá gốc món bán, không tính Buff; #89 (L-03) `ceil(12 × Level^1.5)`. Cách hiểu "XP mỗi level hay cộng dồn" suy ra từ bảng so sánh của trợ lý (#88), không do người dùng nêu | Xác nhận nhánh hiện hành; làm rõ cách hiểu đường cong |
| C-06 | Xu khởi đầu, giá nội thất, giá bán lại | — | E-47A tạm hoãn (#239, #528, #420, #425) | Chốt tại E-47A cùng cân bằng doanh thu |

## B. Tài liệu cũ đã lỗi thời so với quyết định của người dùng (đã ghi chú trong master prompt)

| ID | Tài liệu cũ nói | Quyết định sau cùng |
|---|---|---|
| S-01 | Duplicate = 20 mảnh; nâng bậc 20/20/40/40 mảnh (120 tổng) | H-23C chốt lại: mảnh mỗi lần Roll trùng theo độ hiếm 20/40/80/100/160; mảnh cần theo bậc ở `APPROVED_TABLES.md` §1; 4 lần Roll trùng để lên bậc 5 (#285, #289) |
| S-02 | Buff Legendary tốc độ +20–25% | H-16A/H-27A: Legendary tốc độ 25–35%, thu nhập 10–12% (`APPROVED_TABLES.md` §2). Trần tốc độ +40%/nhân viên |
| S-03 | "Other pity-reset behavior unspecified" | R-03A (#64) và H-29A–D (#300): hai bộ đếm theo loại vé, dùng chung hai nghề, đổi nghề không mất tiến trình; Roll độ hiếm trước rồi nâng kết quả dưới ngưỡng; Roll trùng vẫn tính và reset khi đạt ngưỡng; kết quả ở ô chờ vẫn là Roll hoàn tất |
| S-04 | Cửa bổ sung: giá TBD | F-30A (#153): 1.500 Xu/cửa. Số cửa tối đa vẫn chưa chốt |
| S-05 | Kho dự bị 20 (#68) | 50 (#242) |
| S-06 | Đề cập "nhóm nâng cấp Bàn ghế" (U-01) | Bỏ ở U-03 (#116), thay bằng mua/đặt nội thất và mở rộng diện tích |
| S-07 | `README.md`, `AGENTS.md`, `MIGRATION_CHECKLIST.md`: mã nguồn P1 chưa có trong repo | `P1_CODEX_PACKAGE/` đã có mã nguồn, HTML demo, test (xem `MIGRATION_CHECKLIST.md`) |
| S-08 | `MIGRATION_CHECKLIST.md`: repo private | Người dùng đã chuyển public (05/11/2026) |
| S-09 | `FIRST_TASK.md`: chưa có đề xuất H-45.2.1 | ChatGPT đã đưa ba cấu hình A/B/C (khuyến nghị A) ở cuối chat; người dùng **chưa** phản hồi APPROVED/REVISION. Đề xuất đó là chưa duyệt, xem `OPEN_DECISIONS.md` mục 1 |
| S-10 | H-31B và H-36A | Có hai phương án liên tiếp: H-31B A (#317) bị thay bởi B (#319); H-36A A (#355) bị thay bởi B (#357). Bản hiệu lực: H-31B(B) chỉ khóa khi người chơi chủ động; H-36A(B) hàng đợi Bếp FIFO |
| S-11 | `SOURCE_PRECEDENCE_AND_DIFF.md` và `CODEX_MASTER_PROMPT.md` §12: PDF gốc chưa được commit | PDF đã có tại `docs/Dac_ta_...v1.0.pdf`, SHA256 khớp bản gốc (kiểm tra 05/11/2026) |

## C. Việc chưa thể xác minh từ export

- Ảnh tham chiếu game Restaurant Streets ở #135 không có trong export (chỉ có con trỏ ảnh).
- File PDF đặc tả gốc đã có trong `docs/` (SHA256 khớp), nhưng chưa được đối chiếu từng dòng với các quyết định mới; `docs/SOURCE_PRECEDENCE_AND_DIFF.md` mới liệt kê các khác biệt đã biết.

## D. Nguyên nhân gốc: nhánh hội thoại bị bỏ

File export `chat.html` giữ cả các nhánh bị bỏ (46 nút). Các giá trị trong `CODEX_MASTER_PROMPT.md` bản gốc (0,75×, giá món 10–30 Xu, 5 XP, +2%/cấp) khớp với nhánh bị bỏ ngày 24/10 05:00–05:29, trong khi nhánh hiện hành (từ 24/10 06:38) dùng giá trị khác. Bản tổng hợp gốc có lẫn hai nhánh. **Quy tắc tạm dùng:** nhánh hiện hành thắng, vì là lần chốt sau cùng; người dùng cần xác nhận lại từng mục C-01, C-03, C-04, C-05. Danh sách tin nhắn nhánh bị bỏ: Phụ lục D của `DECISION_LOG.md`.

> **Đính chính (05/11/2026):** bản đầu của file này viết "không tìm thấy tin nhắn người dùng duyệt 0,75×/bộ giá/5 XP" — điều đó sai vì khi đó mới chỉ đọc nhánh hiện hành.
