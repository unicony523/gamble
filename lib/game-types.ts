export const GACHA_COST = 10;
export const SPIN_COST = 10;
export const BOARD_SIZE = 5;
export const TOTAL_PASSIVE_SLOTS = 3;

export type SymbolRarity = "common" | "rare" | "legendary";

export type SymbolId =
  | "bear"
  | "honey"
  | "vampire"
  | "blood"
  | "rabbit"
  | "carrot"
  | "apple"
  | "cherry"
  | "coin"
  | "beer"
  | "drunk"
  | "dice"
  | "chest"
  | "key"
  | "diamond";

export interface SymbolDefinition {
  id: SymbolId;
  name: string;
  icon: string;
  baseValue: number;
  baseWeight: number;
  rarity: SymbolRarity;
}

/**
 * 15종 심볼 단일 정의 (보드 & 좌측 시너지 조합표 공통 사용, 총 가중치 100)
 */
export const SYMBOL_DEFINITIONS: Record<SymbolId, SymbolDefinition> = {
  honey: {
    id: "honey",
    name: "꿀",
    icon: "🍯",
    baseValue: 1,
    baseWeight: 8,
    rarity: "common",
  },
  carrot: {
    id: "carrot",
    name: "당근",
    icon: "🥕",
    baseValue: 1,
    baseWeight: 8,
    rarity: "common",
  },
  cherry: {
    id: "cherry",
    name: "체리",
    icon: "🍒",
    baseValue: 1,
    baseWeight: 8,
    rarity: "common",
  },
  apple: {
    id: "apple",
    name: "사과",
    icon: "🍎",
    baseValue: 1,
    baseWeight: 8,
    rarity: "common",
  },
  blood: {
    id: "blood",
    name: "피",
    icon: "🩸",
    baseValue: 1,
    baseWeight: 7,
    rarity: "common",
  },
  bear: {
    id: "bear",
    name: "곰",
    icon: "🐻",
    baseValue: 1,
    baseWeight: 6,
    rarity: "common",
  },
  rabbit: {
    id: "rabbit",
    name: "토끼",
    icon: "🐰",
    baseValue: 1,
    baseWeight: 6,
    rarity: "common",
  },
  vampire: {
    id: "vampire",
    name: "뱀파이어",
    icon: "🧛",
    baseValue: 1,
    baseWeight: 5,
    rarity: "common",
  },
  coin: {
    id: "coin",
    name: "동전",
    icon: "🪙",
    baseValue: 1,
    baseWeight: 12,
    rarity: "common",
  },
  beer: {
    id: "beer",
    name: "술",
    icon: "🍺",
    baseValue: 1,
    baseWeight: 10,
    rarity: "common",
  },
  drunk: {
    id: "drunk",
    name: "주정뱅이",
    icon: "🥴",
    baseValue: 1,
    baseWeight: 6,
    rarity: "common",
  },
  dice: {
    id: "dice",
    name: "주사위",
    icon: "🎲",
    baseValue: 0, // 0G ~ 6G 랜덤
    baseWeight: 6,
    rarity: "common",
  },
  chest: {
    id: "chest",
    name: "보물상자",
    icon: "🧰",
    baseValue: 1,
    baseWeight: 4,
    rarity: "rare",
  },
  key: {
    id: "key",
    name: "열쇠",
    icon: "🗝️",
    baseValue: 1,
    baseWeight: 4,
    rarity: "rare",
  },
  diamond: {
    id: "diamond",
    name: "다이아몬드",
    icon: "💎",
    baseValue: 12,
    baseWeight: 2,
    rarity: "legendary",
  },
};

export const SYMBOL_LIST: SymbolDefinition[] = Object.values(SYMBOL_DEFINITIONS);

export type SynergyId =
  | "bear_honey"
  | "vampire_blood"
  | "rabbit_carrot"
  | "apple_cherry"
  | "drunk_beer"
  | "key_chest";

export interface SynergyRule {
  id: SynergyId;
  eater: SymbolId;
  target: SymbolId;
  reward: number;
  consumesTarget: boolean;
  label: string;
}

export const SYNERGY_RULES: SynergyRule[] = [
  {
    id: "bear_honey",
    eater: "bear",
    target: "honey",
    reward: 5,
    consumesTarget: true,
    label: "곰이 꿀을 먹음",
  },
  {
    id: "vampire_blood",
    eater: "vampire",
    target: "blood",
    reward: 6,
    consumesTarget: true,
    label: "뱀파이어가 피를 마심",
  },
  {
    id: "rabbit_carrot",
    eater: "rabbit",
    target: "carrot",
    reward: 4,
    consumesTarget: true,
    label: "토끼가 당근을 먹음",
  },
  {
    id: "apple_cherry",
    eater: "apple",
    target: "cherry",
    reward: 3,
    consumesTarget: false,
    label: "과일 콤보",
  },
  {
    id: "drunk_beer",
    eater: "drunk",
    target: "beer",
    reward: 6,
    consumesTarget: true,
    label: "주정뱅이가 술을 마심",
  },
  {
    id: "key_chest",
    eater: "key",
    target: "chest",
    reward: 15,
    consumesTarget: true,
    label: "열쇠로 보물상자 열기",
  },
];

export interface StageConfig {
  stage: number;
  totalSpins: number;
  debt: number;
  startingGold?: number;
  memo: string;
}

export const STAGES: StageConfig[] = [
  {
    stage: 1,
    totalSpins: 5,
    debt: 180,
    startingGold: 30,
    memo: '"미션: 5번 안에 180G 채우시오 -주인장"',
  },
  {
    stage: 2,
    totalSpins: 7,
    debt: 350,
    memo: '"미션: 7번 안에 350G 채우시오 -주인장"',
  },
  {
    stage: 3,
    totalSpins: 10,
    debt: 700,
    memo: '"미션: 10번 안에 700G 채우시오 -주인장"',
  },
];

export type CellValue = SymbolId | null;
export type BoardGrid = CellValue[][]; // [row][col]

export interface CellCoord {
  row: number;
  col: number;
}

export interface TriggeredSynergy {
  rule: SynergyRule;
  eaterCell: CellCoord;
  targetCell: CellCoord;
  /** 이번 섭취에서 실제 지급되는 골드 (콤보 보너스 포함) */
  reward: number;
  /** 같은 포식자의 몇 번째 연속 섭취인지 (1부터 시작, 2 이상이면 COMBO!) */
  eatOrder: number;
}

export interface FruitComboEvent {
  rule: SynergyRule;
  appleCell: CellCoord;
  cherryCells: CellCoord[];
  reward: number;
}

export type PatternKind =
  | "line_5"
  | "line_4"
  | "line_3"
  | "cluster_l_tri";

export interface TriggeredPattern {
  kind: PatternKind;
  symbol: SymbolId;
  cells: CellCoord[];
  reward: number;
  label: string;
}

export interface PassiveRelic {
  id: string;
  name: string;
  emoji: string;
  level: number;
}
