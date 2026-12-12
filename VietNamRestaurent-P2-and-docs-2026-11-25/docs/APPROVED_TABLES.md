# APPROVED TABLES — bảng số liệu đã được người dùng duyệt (P2, chỉ thiết kế)

> Cập nhật: 05/11/2026, từ cuộc trò chuyện ChatGPT "Lập trình prototype nhà hàng" (23–27/10/2026).
> Mỗi bảng dưới đây xuất hiện lần đầu trong tin nhắn của trợ lý, rồi được **người dùng duyệt bằng tin nhắn riêng** (xem `docs/DECISION_LOG.md`, số `#N`). Nếu một bảng chưa có tin nhắn duyệt của người dùng thì **không** nằm ở đây.
> Giá trị DEMO của P1 không phải thông số production.
> P2 đã bắt đầu lập trình ngày 17/11/2026 (xem `P2/README.md`); các bảng ở đây là nguồn dữ liệu của `P2/packages/game-core/src/balance.v1.ts`.

## 1. Nhân viên: mảnh nâng cấp và giá Xu

### H-23C — Mảnh nhận khi Roll trùng và mảnh cần để nâng bậc (người dùng duyệt ở #289; bản chốt do trợ lý nêu lại)
Mảnh thuộc về đúng nhân viên được Roll trùng. Cần 4 lần Roll trùng đúng nhân viên để có đủ mảnh lên bậc 5, áp dụng cho mọi độ hiếm.

| Độ hiếm | Mảnh mỗi lần Roll trùng | Bậc 1→2 | Bậc 2→3 | Bậc 3→4 | Bậc 4→5 | Tổng |
|---|---:|---:|---:|---:|---:|---:|
| Common | 20 | 10 | 10 | 20 | 40 | 80 |
| Uncommon | 40 | 20 | 20 | 40 | 80 | 160 |
| Rare | 80 | 40 | 40 | 80 | 160 | 320 |
| Epic | 100 | 50 | 50 | 100 | 200 | 400 |
| Legendary | 160 | 80 | 80 | 160 | 320 | 640 |

Nghỉ việc: hoàn 100% mảnh đã tiêu, không hoàn Xu, tuyển lại bắt đầu bậc 1 (H-24B). Nâng bậc thủ công từng bậc, server nâng một bậc mỗi giao dịch, không tự nâng khi Roll trùng (H-32D).

### H-23D — Giá Xu nâng cấp nhân viên (duyệt #255)

| Độ hiếm | Bậc 1→2 | Bậc 2→3 | Bậc 3→4 | Bậc 4→5 |
|---|---:|---:|---:|---:|
| Common | 100 | 200 | 400 | 800 |
| Uncommon | 250 | 500 | 1.000 | 2.000 |
| Rare | 750 | 1.500 | 3.000 | 6.000 |
| Epic | 2.500 | 5.000 | 10.000 | 20.000 |
| Legendary | 8.000 | 16.000 | 32.000 | 64.000 |

## 2. Buff nhân viên

Quy tắc chung (H-16A, duyệt #217): Legendary có đồng thời Buff thu nhập và tốc độ; Common–Epic chỉ có một trong hai. Giới hạn: tổng Buff thu nhập toàn nhà hàng tối đa **+30%**; Buff tốc độ tối đa **+40% riêng mỗi nhân viên**. Buff không đổi tốc độ đi bộ, thời gian Thu ngân hoặc thời gian dọn bàn.

H-28A (duyệt #296): Buff cố định theo mã nhân vật; Common–Epic chia đều 50% thu nhập / 50% tốc độ trong từng nghề và độ hiếm; nhân vật cùng nghề và cùng độ hiếm có xác suất Roll bằng nhau.

### H-27A — Buff tốc độ theo bậc (duyệt #278, tăng tuyến tính)

| Độ hiếm | Bậc 1 | Bậc 2 | Bậc 3 | Bậc 4 | Bậc 5 |
|---|---:|---:|---:|---:|---:|
| Common | 2% | 2,25% | 2,5% | 2,75% | 3% |
| Uncommon | 4% | 4,75% | 5,5% | 6,25% | 7% |
| Rare | 8% | 9% | 10% | 11% | 12% |
| Epic | 14% | 15,5% | 17% | 18,5% | 20% |
| Legendary | 25% | 27,5% | 30% | 32,5% | 35% |

### H-27B — Buff thu nhập theo bậc (cùng quyết định #278)

| Độ hiếm | Bậc 1 | Bậc 2 | Bậc 3 | Bậc 4 | Bậc 5 |
|---|---:|---:|---:|---:|---:|
| Common | 1% | 1,25% | 1,5% | 1,75% | 2% |
| Uncommon | 2% | 2,5% | 3% | 3,5% | 4% |
| Rare | 4% | 4,5% | 5% | 5,5% | 6% |
| Epic | 7% | 7,5% | 8% | 8,5% | 9% |
| Legendary | 10% | 10,5% | 11% | 11,5% | 12% |

Công thức: B(r) = B_min + (r−1)/4 × (B_max − B_min), r = bậc 1..5.

## 3. Danh mục nhân vật (H-26A, duyệt #274)

| Độ hiếm | Đầu bếp | Phục vụ | Tổng |
|---|---:|---:|---:|
| Common | 12 | 12 | 24 |
| Uncommon | 10 | 10 | 20 |
| Rare | 8 | 8 | 16 |
| Epic | 4 | 4 | 8 |
| Legendary | 1 | 1 | 2 |
| **Tổng** | **35** | **35** | **70** |

Sổ tay nhân viên (H-30B–E, duyệt #322): 70 ô, bộ lọc nghề/độ hiếm/trạng thái, lưu lịch sử khám phá vĩnh viễn, không có thưởng. Chỉ tính khám phá khi nhân viên thực sự được nhận (H-30A).

## 4. Mở rộng diện tích (F-06/F-07, duyệt #112; lộ trình H-41 duyệt #415)

| Level yêu cầu | Diện tích | Chi phí (F-06) |
|---|---|---:|
| 1 | 10×10 | miễn phí |
| 5 | 12×12 | 1.000 Xu |
| 10 | 14×14 | 4.000 Xu |
| 15 | 16×16 | 9.000 Xu |
| 20 | 18×18 | 20.000 Xu |
| 30 | 20×20 | 55.000 Xu |
| 40 | 22×22 | 120.000 Xu |
| 50 | 24×24 | 250.000 Xu |
| Tổng | | **459.000 Xu** |

Mở rộng về phía phải và xuống dưới; tường trái giáp đường phố giữ nguyên. Đạt Level chỉ mở quyền; người chơi chủ động mở rộng trong EDITING và xác nhận lưu; có thể lên thẳng kích thước cao nhất đã mở khóa.
> **Cập nhật (09–12/11/2026):** tin nhắn H-41 (#415) từng ghi "chưa quy định chi phí Xu vì E-47A tạm hoãn". Người dùng đã chốt (C-02, phương án A): **giữ bảng 459.000 Xu làm giá tạm**, xem lại ở bước cân bằng doanh thu. Xem §8.

## 5. Danh mục 19 mẫu nội thất (H-42E.8 duyệt #465; kích thước và điểm tương tác H-42E.9–11 duyệt #469)

Xoay 4 hướng (0°, 90°, 180°, 270°) cho nội thất sàn; kích thước và điểm tương tác xoay cùng vật phẩm. Mỗi vật phẩm tham chiếu tới mẫu chung; điểm tương tác định sẵn theo mẫu và hướng, cache theo phiên bản bố cục (H-42E.7).

| Mã | Mẫu | Ô chiếm | Điểm tương tác / ghi chú |
|---|---|---|---|
| T01 | Bàn ăn nhỏ | 1×1 | Hai vị trí ăn A/B |
| T02 | Bàn ăn dài | 2×1 | Hai vị trí ăn A/B ở hai phía cạnh dài |
| C01 | Ghế gỗ | 1×1 | Một vị trí ngồi |
| C02 | Ghế dài | 2×1 | Một vị trí ngồi, không tăng sức chứa |
| K01 | Bếp nhỏ | 1×1 | Điểm Đầu bếp + điểm nhận món |
| K02 | Bếp lớn | 2×1 | Điểm Đầu bếp + điểm nhận món; không tự tăng tốc |
| R01 | Quầy Thu ngân nhỏ | 1×1 | Điểm nhân viên + điểm khách |
| R02 | Quầy Thu ngân dài | 2×1 | Điểm nhân viên + điểm khách; một giao dịch/lần |
| WC01 | Bồn cầu cơ bản | 1×1 | Khách ngồi trực tiếp |
| WC02 | Bồn cầu kiểu khác | 2×1 | Một vị trí ngồi, một khách/lần |
| P01 | Vách ngăn thẳng | 1×1 | Chặn đường, không tương tác |
| P02 | Vách ngăn góc | 1×1 | Chặn đường |
| P03 | Vách ngăn đầu đoạn | 1×1 | Chặn đường |
| F01 | Chậu cây | 1×1 sàn | Cản đường |
| F02 | Kệ trang trí | 2×1 sàn | Cản đường |
| F03 | Bình trang trí | 1×1 sàn | Cản đường |
| D01 | Tranh treo tường | 1 đoạn tường | Không cản đường |
| D02 | Đồng hồ treo tường | 1 đoạn tường | Không cản đường |
| D03 | Bảng trang trí | 2 đoạn tường liền | Không cản đường |

Giá mua 19 mẫu và quy tắc hoàn Xu khi bán đã được chốt làm giá thử ở §8.4–§8.5 (E-47A.2, E-47A.3). Bàn 200 Xu / ghế 100 Xu theo F-08 (#120). Quầy Thu ngân bổ sung 5.000 Xu (E-20A); cửa bổ sung 1.500 Xu (F-30A).
Gắn đồ treo (H-42E.11–13, #469/#473/#477): gắn được lên tường bao và hai mặt hợp lệ của vách ngăn, mỗi mặt quản lý riêng; không treo chồng; bảng dài cần hai đoạn tường liền cùng mặt phẳng; đồ treo di chuyển/xoay theo vách nếu hợp lệ, không hợp lệ thì cảnh báo và vào kho khi xác nhận lưu.

## 6. Thông số vận hành đã duyệt (tổng hợp từ các quyết định)

| Thông số | Giá trị | Nguồn |
|---|---|---|
| Thời gian ăn | 15 s | #75, #78 |
| Hạn giao món | ≤30 s từ lúc khách đến tới lúc nhận món; đúng 30 s vẫn hợp lệ | #78, #364 |
| Nấu cơ bản | 8 s/món (7,5 món/phút/đầu bếp) | #206 |
| Thanh toán | 3 s/khách; chờ Thu ngân tối đa 60 s | #187, #376 |
| Dọn bàn | 4 s/bàn cơ bản (Service L1); giảm 2%/cấp Phục vụ; dọn 1 phần 2 s, 2 phần 4 s | #187, #380 |
| Tốc độ di chuyển | khách 2 ô/s, nhân viên 3 ô/s, qua cửa 2 s/lượt | #166 |
| WC | 20% khách đã thanh toán dùng; 6 s; 1 khách/WC; không hàng chờ | #446 |
| Ưu tiên phục vụ | giao món gần hạn 30 s; thanh toán chờ ≥12 s và bàn bẩn ≥8 s tăng ưu tiên; luôn có ≥1 Phục vụ Tự động | #201 |
| Hàng đợi Bếp | FIFO; khách quá 30 s bỏ đi thì hủy cả món đang nấu | #357, #361 |
| Thu ngân | 1 quầy miễn phí, mỗi quầy thêm 5.000 Xu; một hàng chờ FIFO chung | #191, #368 |
| Nâng cấp Bếp/Phục vụ | tối đa cấp 50; giá +18%/cấp đến cấp 30, +15%/cấp từ cấp 31–50 | #85, #224 |
| XP | 1 XP / 20 Xu giá gốc món bán (không tính Buff); đường cong ceil(12 × Level^1.5) | #82, #89 |
| Giá Roll | Vé Thường 1.000 Xu; Vé Đặc Biệt nhận từ Level (40 vé từ Level 5 đến 50) | #68 |
| Kho dự bị | 50 nhân viên (thay cho mức 20 ở #68) | #242 |
| Offline | tối đa 8 giờ, 100% thu nhập, Lazy Offline Simulation | #40, #364, #488 |
| Phiên | Access Token 15 phút; Refresh Token và phiên Guest hết hạn sau 30 ngày không hoạt động | #516 |

## 7. Thưởng Vé Đặc Biệt theo Level (R-04, duyệt #68 "theo bảng")

| Level đạt được | Vé nhận | Tổng tích lũy |
|---|---:|---:|
| 5 | 10 | 10 |
| 10 | 3 | 13 |
| 15 | 3 | 16 |
| 20 | 4 | 20 |
| 25 | 2 | 22 |
| 30 | 4 | 26 |
| 35 | 2 | 28 |
| 40 | 4 | 32 |
| 45 | 3 | 35 |
| 50 | 5 | 40 |

Cấp một lần mỗi mốc, backend xác minh; nếu lên nhiều Level cùng lúc phải cấp đủ các mốc đã vượt; không nhận trùng khi đăng nhập lại hoặc gửi yêu cầu nhiều lần. P2 chưa mua Vé Đặc Biệt bằng Premium (R-02, #60).
> Phần "vé không hết hạn, không bán/chuyển" và thiết kế bảng dữ liệu trong tin nhắn trợ lý trước #68 là đề xuất của trợ lý; người dùng chỉ nêu duyệt tổng số vé và mốc Level 5, nên hai điểm đó chưa được coi là đã khóa.

## 8. Quyết định kinh tế, lưu lượng và bảo mật chốt trong phiên 09–12/11/2026

> Nguồn: phiên làm việc với Claude; người dùng trả lời bằng nút chọn (nguyên văn ở `docs/DECISION_LOG.md` Phụ lục E). **"Giá thử"** = dùng để mô phỏng/kiểm thử và xem lại khi cân bằng, chưa phải giá cuối. Các con số ghi **"ước lượng tay"** do Claude tính bằng công thức đơn giản (hàng chờ Erlang-B, mỗi ghế bận khoảng 33 giây), **chưa chạy mô phỏng nào**. Người dùng đã ủy quyền lập trình P2 ngày 17/11/2026.

### 8.1 Hệ số thu hút khách theo sao (C-01, phương án A)
`hệ số = 0,70 + 0,15 × (R − 1)`, R giới hạn từ 1 đến 5.

| R | 1★ | 2★ | 3★ | 3,5★ | 4★ | 5★ |
|---|---:|---:|---:|---:|---:|---:|
| Hệ số | 0,70 | 0,85 | 1,00 | 1,075 | 1,15 | 1,30 |

### 8.2 Xu khởi đầu (E-47A.1, phương án A)
500 Xu, cộng với bộ khởi đầu G-02 (1 Chef Common, 1 Server Common Auto, T01×1, C01×2, K01×1, R01×1, bố cục dựng sẵn). Đủ mua thêm 1 bàn + 2 ghế (400 Xu).

### 8.3 Món ăn (C-03 + E-47A.5, giá thử)
Cả 6 món mở từ Level 1, không thu phí mở khóa. **Món ăn không có chi phí sản xuất hay chi phí nguyên liệu** (người dùng chốt ngày 12/11/2026): mỗi món bán ra thu đúng giá bán, **thu nhập = giá bán nhân Buff thu nhập** (tổng Buff thu nhập tối đa +30%, H-16A), không trừ khoản nào. XP vẫn tính theo giá gốc, không tính Buff (§8.7).

| Món | Giá (Xu) |
|---|---:|
| Phở bò | 10 |
| Bánh mì | 12 |
| Bún chả | 16 |
| Cơm tấm | 20 |
| Bánh xèo | 25 |
| Bún bò Huế | 30 |

**Khách chọn đều giữa 6 món** (người dùng chốt ngày 13/11/2026), nên giá trung bình là 18,83 Xu mỗi khách và mọi ước lượng ở §8.9 dùng giá trị này.

### 8.4 Giá mua 19 mẫu nội thất (E-47A.2, giá thử)

| Mẫu | Giá (Xu) | Ghi chú |
|---|---:|---|
| T01 Bàn nhỏ | 200 | đã khóa (F-08) |
| T02 Bàn dài | 300 | |
| C01 Ghế gỗ | 100 | đã khóa (F-08) |
| C02 Ghế dài | 150 | |
| K01 Bếp nhỏ | 300 | bếp thêm; cái trong bộ khởi đầu miễn phí |
| K02 Bếp lớn | 500 | |
| R01 / R02 Quầy Thu ngân | 5.000 | từ quầy thứ hai (E-20A); quầy đầu miễn phí |
| WC01 Bồn cầu cơ bản | 400 | |
| WC02 Bồn cầu kiểu khác | 600 | |
| P01 / P02 / P03 Vách ngăn | 60 mỗi mẫu | |
| F01 Chậu cây | 80 | |
| F02 Kệ trang trí | 150 | |
| F03 Bình trang trí | 60 | |
| D01 Tranh treo tường | 50 | |
| D02 Đồng hồ treo tường | 70 | |
| D03 Bảng trang trí | 100 | |

Cửa bổ sung 1.500 Xu/cửa (F-30A); **tối đa 3 cửa** gồm 1 cửa đầu và 2 cửa mua (§8.10).

### 8.5 Hoàn Xu khi bán nội thất trong kho (E-47A.3, phương án A; cơ chế bán theo H-42C)
Hoàn **50% giá đã trả của chính vật phẩm đó**, làm tròn xuống. Đồ trong bộ khởi đầu có giá đã trả bằng 0 nên hoàn 0. Phải lưu giá đã trả theo từng vật phẩm (mã sở hữu riêng).

### 8.6 Nâng cấp Bếp và Phục vụ (C-04 + E-47A.6, giá thử)
- Cấp tối đa 50.
- Giá lên cấp 2: Bếp 200 Xu, Phục vụ 160 Xu.
- Giá tăng +18% mỗi cấp đến cấp 30, +15% mỗi cấp từ cấp 31 đến 50 (giữ đúng quyết định #85/#224).
- Công suất +2% mỗi cấp, cộng dồn tuyến tính (cấp 50 gấp khoảng 1,98 lần cấp 1).
- Ước lượng tay: tổng tới cấp 50 khoảng 2,56 triệu Xu (Bếp) + 2,05 triệu Xu (Phục vụ) = 4,61 triệu Xu; bước nâng cuối của Bếp khoảng 337.000 Xu.
- Không áp dụng: "Bàn ghế thêm 2 chỗ mỗi cấp" và "phục vụ mất 6 giây/món" (thuộc nhánh hội thoại bị bỏ).

### 8.7 XP và Level (C-05, phương án A)
- 1 XP trên 20 Xu giá gốc món bán, không tính Buff.
- XP cần để lên từ Level L sang L+1: `ceil(12 × L^1.5)`.
- Server lưu XP bằng số nguyên "điểm Xu giá gốc" (1 XP = 20 điểm); hiển thị làm tròn xuống.

| Level | XP cần để lên bước kế | Tổng XP để đạt Level | Doanh thu giá gốc tương đương |
|---|---:|---:|---:|
| 2 | 34 | 12 | 240 |
| 5 | 135 | 205 | 4.100 |
| 10 | 380 | 1.336 | 26.720 |
| 20 | 1.074 | 8.064 | 161.280 |
| 30 | 1.972 | 22.695 | 453.900 |
| 50 | 4.243 | 82.761 | 1.655.220 |

### 8.8 Chi phí mở rộng diện tích (C-02, phương án A)
Giữ bảng 459.000 Xu ở §4 làm **giá tạm**, xem lại ở bước cân bằng doanh thu.

### 8.9 Nhịp tiến trình và lưu lượng khách (E-47A.4 bản sửa, H-45.2.1, H-45.2.2)
Thời gian tính theo **giờ nhà hàng vận hành** (gồm offline, tối đa 8 giờ mỗi chu kỳ). Mốc nhịp tiến trình **1 / 6 / 30 / 80 / 285 giờ** tới Level 5 / 10 / 20 / 30 / 50 thay cho mốc 2 / 8 / 40 / 100 / 250 giờ đã chọn trước đó (xem §8.12).

| Chặng Level | Mốc giờ tích lũy | Khách phục vụ/phút (ước lượng tay) | Người đi đường/phút | Số ghế đủ dùng (ước lượng tay, quay đi ≤15%) |
|---|---:|---:|---:|---:|
| 1 đến 5 | 1 | 3,6 | 20 | 4 |
| 5 đến 10 | 6 | 4,0 | 21 | 5 |
| 10 đến 20 | 30 | 5,0 | 27 | 5 |
| 20 đến 30 | 80 | 5,2 | 28 | 5 |
| 30 đến 50 | 285 | 5,2 | 28 | 5 |

- 20 người đi đường/phút (cách nhau khoảng 3 giây); 20% muốn ghé tại 3★, nhân hệ số sao ở §8.1.
- Hết chỗ thì khách quay đi, không tạo đánh giá (H-45.1(C)).
- Mục tiêu sao khởi đầu khoảng **3,5★** (không phải 4,0★); khoảng 4★ khi có thêm 1 đầu bếp hoặc nâng cấp (E-31A).
- Ước lượng tay cho cấu hình đầu game ở 3,5★: khoảng 2,35 khách phục vụ/phút với 2 ghế, khoảng 3,72 với 4 ghế (người chơi dùng 500 Xu khởi đầu để mua thêm bàn thứ hai).

### 8.10 Số cửa tối đa (phương án A)
Tối đa **3 cửa** trên tường trái: 1 cửa đầu + 2 cửa mua (1.500 Xu/cửa). Luôn giữ ít nhất 1 cửa hoạt động (đã có).

### 8.11 Bảo mật (phương án A)
- Cửa sổ thử lại an toàn của Refresh Token (A-03.3): **30 giây**.
- Chu kỳ checkpoint (A-02.5): **60 giây** khi đang chạy, cộng lưu ngay khi có giao dịch quan trọng và khi kết thúc phiên.
- Cấu hình đăng nhập Google/Facebook: để tới lúc bắt đầu lập trình.

### 8.12 Quyết định bị thay thế
- E-47A.4 lần đầu (mốc 2 / 8 / 40 / 100 / 250 giờ): bị thay bởi mốc 1 / 6 / 30 / 80 / 285 giờ khi người dùng chọn giữ nhà hàng đầy (~3,6 khách/phút) thay vì giảm lượng khách đầu game.

### 8.13 Hệ quả đã nêu cho người dùng (chưa phải quyết định)
- Lượng khách chững lại quanh 5,2/phút từ Level 20, nên ghế và diện tích vượt khoảng 5 ghế không tăng doanh thu mà chỉ giảm số khách quay đi. **Người dùng đã chốt ngày 13/11/2026 (phương án A): giữ nguyên.** Mở rộng diện tích và ghế dư chủ yếu phục vụ bố cục, trang trí và giảm khách quay đi; số người đi đường không tăng theo quy mô nhà hàng.
- Tổng nâng cấp Bếp và Phục vụ (4,61 triệu Xu) gấp khoảng 2,8 lần tổng doanh thu giá gốc tới Level 50 (1,66 triệu Xu); người chơi giữ giá này làm đích tiêu Xu rất dài hạn.
- Mọi ước lượng ở §8 là phép tính tay; cần mô phỏng xác định (có seed) để kiểm chứng khi người dùng cho phép.
