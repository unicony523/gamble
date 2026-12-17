import {
  SYMBOL_DEFINITIONS,
  SYMBOL_LIST,
  SynergyRule,
  SymbolDefinition,
  SymbolId,
} from "./game-types";

export const MAX_RELIC_SLOTS = 3;
export const MYTHIC_PITY_INTERVAL = 10;

export type RelicRarity = "common" | "rare" | "trump" | "mythic";
export type CapsuleColorType = "common" | "rare" | "trump" | "mythic" | "gold";

export type RelicId =
  | "fruit_basket"
  | "happy_hour"
  | "black_pepper"
  | "magnet"
  | "golden_lemon"
  | "golden_carrot"
  | "four_leaf_clover"
  | "loaded_dice"
  | "ace_spades"
  | "ace_clubs"
  | "ace_hearts"
  | "golden_telescope";

export interface RelicDefinition {
  id: RelicId;
  name: string;
  icon: string;
  rarity: RelicRarity;
  shortDesc: string;
  detailDesc: string;
}

export const RELIC_DEFINITIONS: RelicDefinition[] = [
  {
    id: "fruit_basket",
    name: "과일 바구니",
    icon: "🍎",
    rarity: "common",
    shortDesc: "사과·체리 +2G / 과일 시너지 +3G",
    detailDesc:
      "사과, 체리 기본값 +2G (1G→3G), 사과+체리 인접 시너지 보너스 +3G 추가 (+3G→+6G).",
  },
  {
    id: "happy_hour",
    name: "해피 아워 티켓",
    icon: "🍺",
    rarity: "common",
    shortDesc: "술 확률 2배 / 술 시너지 +4G",
    detailDesc:
      "술(🍺) 등장 가중치 2배, 주정뱅이+술 섭취 보너스 +4G 추가 (+6G→+10G).",
  },
  {
    id: "black_pepper",
    name: "흑후추 통",
    icon: "🌶️",
    rarity: "common",
    shortDesc: "소모 심볼당 +3G 추가",
    detailDesc:
      "먹히거나 열려서 사라지는 모든 심볼(꿀, 피, 당근, 술, 보물상자) 1개당 +3G 추가.",
  },
  {
    id: "magnet",
    name: "자석",
    icon: "🧲",
    rarity: "common",
    shortDesc: "동전 +2G / 열쇠·상자 1.4배",
    detailDesc:
      "동전(🪙) 기본값 +2G (1G→3G), 열쇠·보물상자 등장 가중치 1.4배.",
  },
  {
    id: "golden_lemon",
    name: "황금 레몬",
    icon: "🍋",
    rarity: "common",
    shortDesc: "과일 +2G / 4개 이상 과일펀치 +20G",
    detailDesc:
      "사과·체리 등장 시 개당 +2G 추가. 보드에 사과+체리 총합 4개 이상이면 '과일 펀치!' +20G.",
  },
  {
    id: "golden_carrot",
    name: "황금 당근",
    icon: "🥕",
    rarity: "rare",
    shortDesc: "토끼·당근 +2G / 시너지 1.5배 / 희귀 2배",
    detailDesc:
      "토끼·당근 기본값 +2G, 토끼+당근 보너스 1.5배 (+4G→+6G), 희귀/전설 심볼 가중치 2배.",
  },
  {
    id: "four_leaf_clover",
    name: "네잎클로버",
    icon: "🍀",
    rarity: "rare",
    shortDesc: "매 스핀 +15G / 라인 보너스 +5G",
    detailDesc:
      "매 스핀 무조건 +15G 지급, 라인 보너스(3·4·5연속) 발동 시 +5G 추가.",
  },
  {
    id: "loaded_dice",
    name: "사기 주사위",
    icon: "🎲",
    rarity: "rare",
    shortDesc: "주사위 최소 눈금 3~6G",
    detailDesc: "주사위(🎲) 최소 눈금을 3G로 상향 (0~6G → 3~6G, 꽝 제거).",
  },
  {
    id: "ace_spades",
    name: "스페이드 에이스",
    icon: "♠️",
    rarity: "trump",
    shortDesc: "매 스핀 +8G / 라인 보너스 +10G",
    detailDesc:
      "매 스핀 +8G 지급, 라인 보너스(3·4·5연속) 발동 시마다 추가 +10G. (트럼프 세트 1/3)",
  },
  {
    id: "ace_clubs",
    name: "클로버 에이스",
    icon: "♣️",
    rarity: "trump",
    shortDesc: "매 스핀 +8G / 희귀·전설 1.5배",
    detailDesc:
      "매 스핀 +8G 지급, 희귀/전설 심볼(열쇠, 상자, 다이아) 가중치 1.5배. (트럼프 세트 2/3)",
  },
  {
    id: "ace_hearts",
    name: "하트 에이스",
    icon: "♥️",
    rarity: "trump",
    shortDesc: "매 스핀 +8G / 섭취·열기 +3G",
    detailDesc:
      "매 스핀 +8G 지급, 먹기/열기 시너지 발동 시 개당 추가 +3G. (트럼프 세트 3/3)",
  },
  {
    id: "golden_telescope",
    name: "황금 망원경",
    icon: "🔭",
    rarity: "mythic",
    shortDesc: "3스핀마다 보드 전체 인접 취급",
    detailDesc:
      "3스핀마다 1번씩 보드 전체 25칸을 서로 인접한 것으로 취급하여 화면 반대편 먹이·상자까지 모두 섭취/개방!",
  },
];

export const RELIC_MAP: Record<RelicId, RelicDefinition> = Object.fromEntries(
  RELIC_DEFINITIONS.map((r) => [r.id, r])
) as Record<RelicId, RelicDefinition>;

export const CAPSULE_META: Record<
  CapsuleColorType,
  {
    label: string;
    rate: number;
    topColor: string;
    highlightColor: string;
    desc: string;
  }
> = {
  common: {
    label: "은색 캡슐 (일반)",
    rate: 40,
    topColor: "#CBD5E1",
    highlightColor: "#F8FAFC",
    desc: "일반 등급 유물 5종 중 1종 획득",
  },
  rare: {
    label: "하늘색 캡슐 (레어)",
    rate: 22,
    topColor: "#38BDF8",
    highlightColor: "#BAE6FD",
    desc: "레어 등급 유물 3종 중 1종 획득",
  },
  trump: {
    label: "빨간색 캡슐 (트럼프)",
    rate: 20,
    topColor: "#EF4444",
    highlightColor: "#FCA5A5",
    desc: "트럼프 에이스 3종 중 1종 획득 (미보유 우선)",
  },
  mythic: {
    label: "보라색 캡슐 (신화)",
    rate: 8,
    topColor: "#A855F7",
    highlightColor: "#E9D5FF",
    desc: "신화 유물 '황금 망원경' 획득 (10회 천장 보정)",
  },
  gold: {
    label: "노란색 캡슐 (골드)",
    rate: 10,
    topColor: "#FACC15",
    highlightColor: "#FEF08A",
    desc: "코인 잭팟 +100G 즉시 지급!",
  },
};

export function hasRelic(relics: RelicId[], id: RelicId): boolean {
  return relics.includes(id);
}

export function hasRoyalFlush(relics: RelicId[]): boolean {
  return (
    relics.includes("ace_spades") &&
    relics.includes("ace_clubs") &&
    relics.includes("ace_hearts")
  );
}

/**
 * 장착 유물에 따른 심볼 출현 가중치 배율 계산
 */
export function getWeightMultiplierForRelics(
  relics: RelicId[]
): (symbol: SymbolDefinition) => number {
  return (symbol: SymbolDefinition) => {
    let mult = 1;

    if (hasRelic(relics, "happy_hour") && symbol.id === "beer") {
      mult *= 2;
    }
    if (
      hasRelic(relics, "magnet") &&
      (symbol.id === "key" || symbol.id === "chest")
    ) {
      mult *= 1.4;
    }
    if (
      hasRelic(relics, "golden_carrot") &&
      (symbol.rarity === "rare" || symbol.rarity === "legendary")
    ) {
      mult *= 2;
    }
    if (
      hasRelic(relics, "ace_clubs") &&
      (symbol.rarity === "rare" || symbol.rarity === "legendary")
    ) {
      mult *= 1.5;
    }

    return mult;
  };
}

/**
 * 특정 심볼의 현재 출현 확률(%) 계산 (툴팁 실시간 표시용)
 */
export function getSymbolSpawnPercent(
  symbolId: SymbolId,
  relics: RelicId[]
): number {
  const getMult = getWeightMultiplierForRelics(relics);
  let total = 0;
  let target = 0;
  for (const sym of SYMBOL_LIST) {
    const w = sym.baseWeight * getMult(sym);
    total += w;
    if (sym.id === symbolId) {
      target = w;
    }
  }
  if (total <= 0) return 0;
  return Math.round((target / total) * 1000) / 10;
}

/**
 * 장착 유물을 반영한 심볼 기본 지급 골드 계산
 */
export function getSymbolBaseValueForRelics(
  relics: RelicId[],
  symbolId: SymbolId
): number {
  let val = SYMBOL_DEFINITIONS[symbolId].baseValue;

  if (
    hasRelic(relics, "fruit_basket") &&
    (symbolId === "apple" || symbolId === "cherry")
  ) {
    val += 2;
  }
  if (
    hasRelic(relics, "golden_lemon") &&
    (symbolId === "apple" || symbolId === "cherry")
  ) {
    val += 2;
  }
  if (hasRelic(relics, "magnet") && symbolId === "coin") {
    val += 2;
  }
  if (
    hasRelic(relics, "golden_carrot") &&
    (symbolId === "rabbit" || symbolId === "carrot")
  ) {
    val += 2;
  }

  return val;
}

/**
 * 장착 유물을 반영한 시너지 1회당 기본 보상 계산 (연속 콤보 제외)
 */
export function getSynergyRewardForRelics(
  relics: RelicId[],
  rule: SynergyRule
): number {
  let reward = rule.reward;

  if (rule.id === "apple_cherry" && hasRelic(relics, "fruit_basket")) {
    reward += 3;
  }
  if (rule.id === "drunk_beer" && hasRelic(relics, "happy_hour")) {
    reward += 4;
  }
  if (rule.id === "rabbit_carrot" && hasRelic(relics, "golden_carrot")) {
    reward = Math.round(reward * 1.5);
  }
  if (rule.consumesTarget) {
    if (hasRelic(relics, "black_pepper")) {
      reward += 3;
    }
    if (hasRelic(relics, "ace_hearts")) {
      reward += 3;
    }
  }

  return reward;
}

/**
 * 라인 보너스(3·4·5연속) 추가 골드
 */
export function getLineBonusExtraForRelics(relics: RelicId[]): number {
  let extra = 0;
  if (hasRelic(relics, "four_leaf_clover")) extra += 5;
  if (hasRelic(relics, "ace_spades")) extra += 10;
  return extra;
}

/**
 * 매 스핀 고정 지급 골드 합계
 */
export function getPerSpinFlatBonus(relics: RelicId[]): number {
  let bonus = 0;
  if (hasRelic(relics, "four_leaf_clover")) bonus += 15;
  if (hasRelic(relics, "ace_spades")) bonus += 8;
  if (hasRelic(relics, "ace_clubs")) bonus += 8;
  if (hasRelic(relics, "ace_hearts")) bonus += 8;
  return bonus;
}

/**
 * 주사위 최소 눈금 (사기 주사위 장착 시 3, 미장착 시 0)
 */
export function getDiceMinRoll(relics: RelicId[]): number {
  return hasRelic(relics, "loaded_dice") ? 3 : 0;
}

/**
 * 캡슐 색상에 따른 보상 추첨 (미보유 트럼프 우선 가중치 적용)
 */
export function pickRelicForCapsule(
  colorType: Exclude<CapsuleColorType, "gold">,
  ownedRelics: RelicId[]
): RelicDefinition {
  if (colorType === "mythic") {
    return RELIC_MAP.golden_telescope;
  }

  const pool = RELIC_DEFINITIONS.filter((r) => r.rarity === colorType);
  if (colorType === "trump") {
    const unowned = pool.filter((r) => !ownedRelics.includes(r.id));
    if (unowned.length > 0 && Math.random() < 0.85) {
      return unowned[Math.floor(Math.random() * unowned.length)];
    }
  }

  return pool[Math.floor(Math.random() * pool.length)];
}

export function rollCapsuleColorType(
  gachaPullCount: number
): CapsuleColorType {
  // 10회 뽑기마다 보라색 신화 캡슐 확률 대폭 상승 (천장 보정)
  const isPityTurn = (gachaPullCount + 1) % MYTHIC_PITY_INTERVAL === 0;
  if (isPityTurn) {
    return "mythic";
  }

  const entries: Array<[CapsuleColorType, number]> = [
    ["common", CAPSULE_META.common.rate],
    ["rare", CAPSULE_META.rare.rate],
    ["trump", CAPSULE_META.trump.rate],
    ["mythic", CAPSULE_META.mythic.rate],
    ["gold", CAPSULE_META.gold.rate],
  ];
  const total = entries.reduce((acc, [, w]) => acc + w, 0);
  let roll = Math.random() * total;
  for (const [type, w] of entries) {
    roll -= w;
    if (roll <= 0) return type;
  }
  return "common";
}
