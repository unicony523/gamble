import {
  BOARD_SIZE,
  BoardGrid,
  CellCoord,
  FruitComboEvent,
  SYMBOL_LIST,
  SYNERGY_RULES,
  SymbolDefinition,
  SymbolId,
  TriggeredPattern,
  TriggeredSynergy,
} from "./game-types";
import {
  RelicId,
  getLineBonusExtraForRelics,
  getSymbolBaseValueForRelics,
  getSynergyRewardForRelics,
} from "./relics";

const DIRECTIONS_8: ReadonlyArray<[number, number]> = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const LINE_DIRS: ReadonlyArray<[number, number]> = [
  [0, 1], // horizontal
  [1, 0], // vertical
  [1, 1], // diagonal down-right
  [-1, 1], // diagonal up-right
];

function coordKey(c: CellCoord): string {
  return `${c.row},${c.col}`;
}

export const INITIAL_BOARD: BoardGrid = [
  ["bear", "honey", "apple", "cherry", "rabbit"],
  ["carrot", "vampire", "cherry", "honey", "apple"],
  ["blood", "rabbit", "bear", "carrot", "cherry"],
  ["apple", "blood", "rabbit", "honey", "vampire"],
  ["cherry", "carrot", "apple", "bear", "blood"],
];

export const INITIAL_REEL_STRIPS: SymbolId[][] = [
  ["bear", "carrot", "blood", "apple", "cherry", "honey", "vampire", "rabbit", "apple", "cherry"],
  ["honey", "vampire", "rabbit", "blood", "carrot", "bear", "cherry", "apple", "honey", "blood"],
  ["apple", "cherry", "bear", "rabbit", "apple", "carrot", "vampire", "honey", "cherry", "bear"],
  ["cherry", "honey", "carrot", "honey", "bear", "blood", "rabbit", "apple", "vampire", "carrot"],
  ["rabbit", "apple", "cherry", "vampire", "blood", "bear", "honey", "carrot", "apple", "cherry"],
];

export type WeightMultiplierFn = (symbol: SymbolDefinition) => number;

const DEFAULT_WEIGHT_MULTIPLIER: WeightMultiplierFn = () => 1;

/**
 * 가중치 기반 심볼 랜덤 추첨
 * 추후 유물 효과(예: 술 확률 2배, 희귀 확률 2배)를 getWeightMultiplier로 손쉽게 연결할 수 있습니다.
 */
export function randomSymbol(
  getWeightMultiplier: WeightMultiplierFn = DEFAULT_WEIGHT_MULTIPLIER
): SymbolId {
  const weights = SYMBOL_LIST.map((sym) =>
    Math.max(0, sym.baseWeight * getWeightMultiplier(sym))
  );
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  if (totalWeight <= 0) {
    return SYMBOL_LIST[Math.floor(Math.random() * SYMBOL_LIST.length)].id;
  }

  let roll = Math.random() * totalWeight;
  for (let i = 0; i < SYMBOL_LIST.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      return SYMBOL_LIST[i].id;
    }
  }
  return SYMBOL_LIST[SYMBOL_LIST.length - 1].id;
}

export function generateRandomBoard(
  getWeightMultiplier: WeightMultiplierFn = DEFAULT_WEIGHT_MULTIPLIER
): BoardGrid {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => randomSymbol(getWeightMultiplier))
  );
}

export function cloneBoard(board: BoardGrid): BoardGrid {
  return board.map((row) => [...row]);
}

/**
 * 2단계: 섭취 시너지 탐색 (다 먹기 허용)
 * - 포식자(🐻, 🧛, 🐰)는 인접 8방향의 모든 먹이를 남김없이 섭취합니다.
 * - 이미 다른 포식자에게 먹힌 먹이만 eatenSet으로 중복 섭취를 방지합니다.
 * - 같은 포식자가 2번째 이상 먹이를 먹을 때마다 +2G 연속 섭취 콤보 보너스를 지급합니다.
 */
export function findConsumptionSynergies(
  board: BoardGrid,
  relics: RelicId[] = [],
  globalAdjacent = false
): TriggeredSynergy[] {
  const results: TriggeredSynergy[] = [];
  const eatenSet = new Set<string>();
  const consumingRules = SYNERGY_RULES.filter((r) => r.consumesTarget);

  for (const rule of consumingRules) {
    const baseReward = getSynergyRewardForRelics(relics, rule);

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (board[r][c] !== rule.eater) continue;

        let eatOrder = 0;
        if (globalAdjacent) {
          // 황금 망원경 발동: 보드 전체 25칸을 서로 인접한 것으로 취급
          for (let nr = 0; nr < BOARD_SIZE; nr++) {
            for (let nc = 0; nc < BOARD_SIZE; nc++) {
              if (nr === r && nc === c) continue;
              if (board[nr][nc] !== rule.target) continue;

              const targetKey = `${nr},${nc}`;
              if (eatenSet.has(targetKey)) continue;

              eatenSet.add(targetKey);
              eatOrder += 1;
              const comboBonus = eatOrder >= 2 ? 2 : 0;

              results.push({
                rule,
                eaterCell: { row: r, col: c },
                targetCell: { row: nr, col: nc },
                reward: baseReward + comboBonus,
                eatOrder,
              });
            }
          }
        } else {
          for (const [dr, dc] of DIRECTIONS_8) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE)
              continue;
            if (board[nr][nc] !== rule.target) continue;

            const targetKey = `${nr},${nc}`;
            if (eatenSet.has(targetKey)) continue;

            eatenSet.add(targetKey);
            eatOrder += 1;
            const comboBonus = eatOrder >= 2 ? 2 : 0;

            results.push({
              rule,
              eaterCell: { row: r, col: c },
              targetCell: { row: nr, col: nc },
              reward: baseReward + comboBonus,
              eatOrder,
            });
          }
        }
      }
    }
  }

  return results;
}

/**
 * 3단계: 비파괴 인접 시너지 (🍎사과 + 🍒체리)
 * 보드의 모든 🍎마다 인접 8칸(또는 망원경 발동 시 전체) 안의 🍒 개수 × 보상 지급
 */
export function findFruitCombos(
  board: BoardGrid,
  relics: RelicId[] = [],
  globalAdjacent = false
): FruitComboEvent[] {
  const fruitRule = SYNERGY_RULES.find((r) => r.id === "apple_cherry");
  if (!fruitRule) return [];

  const perCherryReward = getSynergyRewardForRelics(relics, fruitRule);
  const events: FruitComboEvent[] = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] !== fruitRule.eater) continue;

      const cherryCells: CellCoord[] = [];
      if (globalAdjacent) {
        for (let nr = 0; nr < BOARD_SIZE; nr++) {
          for (let nc = 0; nc < BOARD_SIZE; nc++) {
            if (board[nr][nc] === fruitRule.target) {
              cherryCells.push({ row: nr, col: nc });
            }
          }
        }
      } else {
        for (const [dr, dc] of DIRECTIONS_8) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE)
            continue;
          if (board[nr][nc] === fruitRule.target) {
            cherryCells.push({ row: nr, col: nc });
          }
        }
      }

      if (cherryCells.length > 0) {
        events.push({
          rule: fruitRule,
          appleCell: { row: r, col: c },
          cherryCells,
          reward: cherryCells.length * perCherryReward,
        });
      }
    }
  }

  return events;
}

/**
 * 시너지 이후 남은 보드에서 라인(3/4/5) 및 삼각형/L자 클러스터 보너스 탐색
 * 중복 카운트 방지를 위해 가장 높은 보너스 패턴을 우선 적용합니다.
 */
export function findTriggeredPatterns(
  board: BoardGrid,
  relics: RelicId[] = []
): TriggeredPattern[] {
  const candidates: TriggeredPattern[] = [];
  const lineExtra = getLineBonusExtraForRelics(relics);

  // 1. 가로/세로/대각선 연속 라인 (3, 4, 5)
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const sym = board[r][c];
      if (!sym) continue;

      for (const [dr, dc] of LINE_DIRS) {
        const prevR = r - dr;
        const prevC = c - dc;
        // maximal run의 시작점인지 확인
        if (
          prevR >= 0 &&
          prevR < BOARD_SIZE &&
          prevC >= 0 &&
          prevC < BOARD_SIZE &&
          board[prevR][prevC] === sym
        ) {
          continue;
        }

        const cells: CellCoord[] = [{ row: r, col: c }];
        let nr = r + dr;
        let nc = c + dc;
        while (
          nr >= 0 &&
          nr < BOARD_SIZE &&
          nc >= 0 &&
          nc >= BOARD_SIZE &&
          board[nr][nc] === sym
        ) {
          cells.push({ row: nr, col: nc });
          nr += dr;
          nc += dc;
        }

        if (cells.length >= 5) {
          candidates.push({
            kind: "line_5",
            symbol: sym,
            cells: cells.slice(0, 5),
            reward: 30 + lineExtra,
            label: "잭팟 5연속 라인",
          });
        } else if (cells.length === 4) {
          candidates.push({
            kind: "line_4",
            symbol: sym,
            cells,
            reward: 12 + lineExtra,
            label: "4연속 라인",
          });
        } else if (cells.length === 3) {
          candidates.push({
            kind: "line_3",
            symbol: sym,
            cells,
            reward: 5 + lineExtra,
            label: "3연속 라인",
          });
        }
      }
    }
  }

  // 2. 2x2 영역 내 삼각형 / L자 클러스터 (같은 심볼 3개 이상 직각 배치)
  for (let r = 0; r < BOARD_SIZE - 1; r++) {
    for (let c = 0; c < BOARD_SIZE - 1; c++) {
      const box: CellCoord[] = [
        { row: r, col: c },
        { row: r, col: c + 1 },
        { row: r + 1, col: c },
        { row: r + 1, col: c + 1 },
      ];
      const counts = new Map<SymbolId, CellCoord[]>();
      for (const cell of box) {
        const sym = board[cell.row][cell.col];
        if (!sym) continue;
        const list = counts.get(sym) ?? [];
        list.push(cell);
        counts.set(sym, list);
      }
      for (const [sym, cells] of counts.entries()) {
        if (cells.length >= 3) {
          candidates.push({
            kind: "cluster_l_tri",
            symbol: sym,
            cells,
            reward: 4,
            label: "삼각형/L자 클러스터",
          });
        }
      }
    }
  }

  // 보상 높은 순 정렬 후, 이미 사용된 칸과 겹치지 않는 패턴만 채택
  candidates.sort((a, b) => b.reward - a.reward);
  const claimedBySymbol = new Set<string>();
  const accepted: TriggeredPattern[] = [];

  for (const pat of candidates) {
    const keys = pat.cells.map((cell) => `${pat.symbol}:${coordKey(cell)}`);
    if (keys.some((k) => claimedBySymbol.has(k))) continue;
    keys.forEach((k) => claimedBySymbol.add(k));
    accepted.push(pat);
  }

  return accepted;
}

/**
 * 보드의 일반 심볼 기본 골드 합산 (단독 특수 연출이 있는 다이아몬드/주사위 제외)
 */
export function calculateBaseGold(
  board: BoardGrid,
  relics: RelicId[] = []
): number {
  let total = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const sym = board[r][c];
      if (!sym || sym === "diamond" || sym === "dice") continue;
      total += getSymbolBaseValueForRelics(relics, sym);
    }
  }
  return total;
}

/**
 * 황금 레몬 유물: 사과 + 체리 총합 4개 이상 시 '과일 펀치!' (+20G) 판정
 */
export function findFruitCells(board: BoardGrid): CellCoord[] {
  const cells: CellCoord[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const sym = board[r][c];
      if (sym === "apple" || sym === "cherry") {
        cells.push({ row: r, col: c });
      }
    }
  }
  return cells;
}

/**
 * 보드 내 다이아몬드(💎) 위치 목록 반환
 */
export function findDiamondCells(board: BoardGrid): CellCoord[] {
  const cells: CellCoord[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === "diamond") {
        cells.push({ row: r, col: c });
      }
    }
  }
  return cells;
}

export interface DiceRollResult {
  cell: CellCoord;
  value: number; // 0 ~ 6
}

/**
 * 보드 내 주사위(🎲) 위치 및 0~6 랜덤 굴림 결과 반환
 */
export function rollDiceCells(
  board: BoardGrid,
  minRoll = 0
): DiceRollResult[] {
  const results: DiceRollResult[] = [];
  const span = 6 - minRoll + 1;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === "dice") {
        results.push({
          cell: { row: r, col: c },
          value: minRoll + Math.floor(Math.random() * span),
        });
      }
    }
  }
  return results;
}
