import type { BalanceConfig, FurnitureConfig, FurnitureKind } from './types';

const f = (id: string, nameVi: string, kind: FurnitureKind, w: number, h: number, price: number): FurnitureConfig =>
  ({ id, nameVi, kind, w, h, price, buyable: true });

/** Balance v1: every approved decision up to 13/11/2026. Prices marked provisional in the docs. */
export const BALANCE_V1: BalanceConfig = {
  schemaVersion: 1,
  label: 'balance-v1 (2026-11-13)',
  rating: {
    base: 0.70, perStar: 0.15, minStars: 1, maxStars: 5,
    smoothingOld: 0.95, smoothingNew: 0.05,
    deadlineSeconds: 30, walkoutStars: 1,
    thresholds: [
      { maxWaitSeconds: 8, stars: 5 }, { maxWaitSeconds: 15, stars: 4 },
      { maxWaitSeconds: 23, stars: 3 }, { maxWaitSeconds: 30, stars: 2 },
    ],
    startingRating: 3.0,
  },
  economy: { startingSoft: 500, sellRefundFraction: 0.5, maxIncomeBuff: 0.30, maxSpeedBuff: 0.40 },
  dishes: [
    { id: 'pho_bo', nameVi: 'Phở bò', price: 10, unlockLevel: 1, cookSeconds: 8 },
    { id: 'banh_mi', nameVi: 'Bánh mì', price: 12, unlockLevel: 1, cookSeconds: 8 },
    { id: 'bun_cha', nameVi: 'Bún chả', price: 16, unlockLevel: 1, cookSeconds: 8 },
    { id: 'com_tam', nameVi: 'Cơm tấm', price: 20, unlockLevel: 1, cookSeconds: 8 },
    { id: 'banh_xeo', nameVi: 'Bánh xèo', price: 25, unlockLevel: 1, cookSeconds: 8 },
    { id: 'bun_bo_hue', nameVi: 'Bún bò Huế', price: 30, unlockLevel: 1, cookSeconds: 8 },
  ],
  furniture: [
    f('T01', 'Bàn ăn nhỏ', 'table', 1, 1, 200), f('T02', 'Bàn ăn dài', 'table', 2, 1, 300),
    f('C01', 'Ghế gỗ', 'chair', 1, 1, 100), f('C02', 'Ghế dài', 'chair', 2, 1, 150),
    f('K01', 'Bếp nhỏ', 'kitchen', 1, 1, 300), f('K02', 'Bếp lớn', 'kitchen', 2, 1, 500),
    f('R01', 'Quầy Thu ngân nhỏ', 'cashier', 1, 1, 5000), f('R02', 'Quầy Thu ngân dài', 'cashier', 2, 1, 5000),
    f('WC01', 'Bồn cầu cơ bản', 'toilet', 1, 1, 400), f('WC02', 'Bồn cầu kiểu khác', 'toilet', 2, 1, 600),
    f('P01', 'Vách ngăn thẳng', 'partition', 1, 1, 60), f('P02', 'Vách ngăn góc', 'partition', 1, 1, 60),
    f('P03', 'Vách ngăn đầu đoạn', 'partition', 1, 1, 60),
    f('F01', 'Chậu cây', 'floor_decor', 1, 1, 80), f('F02', 'Kệ trang trí', 'floor_decor', 2, 1, 150),
    f('F03', 'Bình trang trí', 'floor_decor', 1, 1, 60),
    f('D01', 'Tranh treo tường', 'wall_decor', 1, 1, 50), f('D02', 'Đồng hồ treo tường', 'wall_decor', 1, 1, 70),
    f('D03', 'Bảng trang trí', 'wall_decor', 2, 1, 100),
  ],
  starterKit: { furnitureIds: ['T01', 'C01', 'C01', 'K01', 'R01'], doors: 1 },
  upgrades: {
    maxLevel: 50,
    kitchen: { level2Cost: 200 }, service: { level2Cost: 160 },
    growth: [{ upToLevel: 30, rate: 0.18 }, { upToLevel: 50, rate: 0.15 }],
    capacityPerLevel: 0.02,
  },
  expansions: [
    { level: 1, size: 10, cost: 0 }, { level: 5, size: 12, cost: 1000 }, { level: 10, size: 14, cost: 4000 },
    { level: 15, size: 16, cost: 9000 }, { level: 20, size: 18, cost: 20000 }, { level: 30, size: 20, cost: 55000 },
    { level: 40, size: 22, cost: 120000 }, { level: 50, size: 24, cost: 250000 },
  ],
  xp: { coefficient: 12, exponent: 1.5, pointsPerXp: 20, maxLevel: 50 },
  traffic: {
    interestAtThreeStars: 0.20,
    bands: [
      // "Chặng Level 1 -> 5" = the time spent while the CURRENT level is 1..4 (reaching 5 starts the next band).
      { fromLevel: 1, toLevel: 4, pedsPerMin: 20 }, { fromLevel: 5, toLevel: 9, pedsPerMin: 21 },
      { fromLevel: 10, toLevel: 19, pedsPerMin: 27 }, { fromLevel: 20, toLevel: 29, pedsPerMin: 28 },
      { fromLevel: 30, toLevel: 50, pedsPerMin: 28 },
    ],
  },
  doors: { max: 3, extraPrice: 1500 },
  cashier: { extraPrice: 5000 },
  staffCaps: [
    { level: 1, cap: 2 }, { level: 4, cap: 3 }, { level: 6, cap: 4 }, { level: 8, cap: 5 },
    { level: 10, cap: 5 }, { level: 15, cap: 6 }, { level: 20, cap: 7 }, { level: 30, cap: 8 },
    { level: 40, cap: 9 }, { level: 50, cap: 10 },
  ],
  timings: {
    doorPassSeconds: 2, cookSeconds: 8, eatSeconds: 15, paySeconds: 3, cleanSeconds: 4, cashierMaxWaitSeconds: 60,
  },
  security: { refreshRetryWindowSeconds: 30, checkpointSeconds: 60 },
  pacingTargets: [
    { level: 5, cumulativeHours: 1 }, { level: 10, cumulativeHours: 6 }, { level: 20, cumulativeHours: 30 },
    { level: 30, cumulativeHours: 80 }, { level: 50, cumulativeHours: 285 },
  ],
};
