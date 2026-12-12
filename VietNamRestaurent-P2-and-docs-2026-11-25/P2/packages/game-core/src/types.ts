/**
 * Data-driven balance configuration (SRS FR-17 / ACC-17: change dishes, upgrades and items by data,
 * never by editing core logic). Every number here comes from docs/APPROVED_TABLES.md and is
 * versioned/published through the Admin Panel. Values marked "provisional" in the docs stay editable.
 */
export type FurnitureKind =
  | 'table' | 'chair' | 'kitchen' | 'cashier' | 'toilet' | 'partition' | 'floor_decor' | 'wall_decor';

export interface DishConfig {
  id: string;
  nameVi: string;
  /** Sale price in Xu. No production cost exists (user decision 12/11/2026). */
  price: number;
  unlockLevel: number;
  cookSeconds: number;
}

export interface FurnitureConfig {
  id: string;
  nameVi: string;
  kind: FurnitureKind;
  /** Footprint in cells (wall decor uses wall segments as w). */
  w: number;
  h: number;
  price: number;
  buyable: boolean;
}

export interface UpgradeKindConfig {
  /** Cost of reaching level 2. */
  level2Cost: number;
}

export interface GrowthStep { upToLevel: number; rate: number }
export interface ExpansionStep { level: number; size: number; cost: number }
export interface TrafficBand { fromLevel: number; toLevel: number; pedsPerMin: number }
export interface StarThreshold { maxWaitSeconds: number; stars: number }

export interface BalanceConfig {
  schemaVersion: 1;
  label: string;
  rating: {
    base: number;            // multiplier at 1 star
    perStar: number;         // added per additional star
    minStars: number;
    maxStars: number;
    smoothingOld: number;    // R_new = old*R + new*S
    smoothingNew: number;
    deadlineSeconds: number; // wait above this = walk-out
    walkoutStars: number;
    thresholds: StarThreshold[]; // ascending by maxWaitSeconds
    startingRating: number;  // ASSUMPTION: not fixed by the spec (simulation used 3.0)
  };
  economy: {
    startingSoft: number;
    sellRefundFraction: number; // of the price actually paid, floor
    maxIncomeBuff: number;      // total income buff cap (H-16A)
    maxSpeedBuff: number;       // per employee (H-16A)
  };
  dishes: DishConfig[];
  furniture: FurnitureConfig[];
  starterKit: { furnitureIds: string[]; doors: number };
  upgrades: {
    maxLevel: number;
    kitchen: UpgradeKindConfig;
    service: UpgradeKindConfig;
    growth: GrowthStep[];         // rate applied when reaching a level <= upToLevel
    capacityPerLevel: number;     // linear, provisional
  };
  expansions: ExpansionStep[];
  xp: { coefficient: number; exponent: number; pointsPerXp: number; maxLevel: number };
  traffic: { interestAtThreeStars: number; bands: TrafficBand[] };
  doors: { max: number; extraPrice: number };
  cashier: { extraPrice: number };
  staffCaps: { level: number; cap: number }[];
  timings: {
    doorPassSeconds: number; cookSeconds: number; eatSeconds: number; paySeconds: number;
    cleanSeconds: number; cashierMaxWaitSeconds: number;
  };
  security: { refreshRetryWindowSeconds: number; checkpointSeconds: number };
  pacingTargets: { level: number; cumulativeHours: number }[]; // informational targets (E-47A.4)
}
