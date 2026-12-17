"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Lock, Volume2, VolumeX, RotateCcw, Sparkles } from "lucide-react";
import {
  BOARD_SIZE,
  BoardGrid,
  CellCoord,
  FruitComboEvent,
  SPIN_COST,
  STAGES,
  SYMBOL_DEFINITIONS,
  SYNERGY_RULES,
  SymbolId,
  SynergyId,
  TOTAL_PASSIVE_SLOTS,
  TriggeredPattern,
  TriggeredSynergy,
} from "@/lib/game-types";
import {
  RELIC_MAP,
  RelicId,
  getDiceMinRoll,
  getPerSpinFlatBonus,
  getSynergyRewardForRelics,
  getWeightMultiplierForRelics,
  hasRelic,
  hasRoyalFlush,
} from "@/lib/relics";
import {
  INITIAL_BOARD,
  INITIAL_REEL_STRIPS,
  calculateBaseGold,
  cloneBoard,
  findConsumptionSynergies,
  findDiamondCells,
  findFruitCells,
  findFruitCombos,
  findTriggeredPatterns,
  generateRandomBoard,
  randomSymbol,
  rollDiceCells,
} from "@/lib/settlement";
import { soundManager } from "@/lib/sound-manager";
import { FlyingGoldItem, FlyingGoldOverlay } from "./FlyingGoldOverlay";
import { GachaRoom } from "./GachaRoom";
import { IntroOverlay, IntroPhase } from "./IntroOverlay";
import {
  GachaSpotlightOverlay,
  INTRO_TALK_LINES,
  ReaperDialogueOverlay,
  ReaperTutorialStep,
} from "./ReaperTutorial";
import { SymbolIcon } from "./SymbolIcon";
import { SymbolTooltip, TooltipState } from "./SymbolTooltip";

type GamePhase =
  | "idle"
  | "coin_insert"
  | "spinning"
  | "settling"
  | "stage_clear"
  | "game_over"
  | "victory";

const SPARKLE_OFFSETS = [
  { sx: "-22px", sy: "-20px" },
  { sx: "20px", sy: "-22px" },
  { sx: "-28px", sy: "-2px" },
  { sx: "26px", sy: "0px" },
  { sx: "-20px", sy: "20px" },
  { sx: "22px", sy: "18px" },
  { sx: "0px", sy: "-26px" },
  { sx: "4px", sy: "24px" },
];

const REEL_STOP_DELAYS_MS = [1700, 1900, 2100, 2300, 2500];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function SlotMachineGame() {
  const [stageIdx, setStageIdx] = useState(0);
  const currentStage = STAGES[stageIdx];

  const [gold, setGold] = useState<number>(STAGES[0].startingGold ?? 30);
  const [spinsLeft, setSpinsLeft] = useState<number>(STAGES[0].totalSpins);
  const [lastWin, setLastWin] = useState<number>(0);
  const [board, setBoard] = useState<BoardGrid>(() => cloneBoard(INITIAL_BOARD));
  const [phase, setPhase] = useState<GamePhase>("idle");

  // 화면 전환 (메인 슬롯 <-> 캡슐 뽑기방) & 패시브 유물 상태 (상위 상태로 유지)
  const [viewMode, setViewMode] = useState<"slot" | "gacha">("slot");
  const [relics, setRelics] = useState<RelicId[]>([]);
  const [gachaPullCount, setGachaPullCount] = useState(0);
  const [telescopeSpinCount, setTelescopeSpinCount] = useState(0);
  const [royalFlushSpinUsedInStage, setRoyalFlushSpinUsedInStage] =
    useState(false);

  // 인트로 시퀀스 상태 ('NARRATION' -> 'DEBT_NOTICE' -> 'PLAYING')
  const [introPhase, setIntroPhase] = useState<IntroPhase>("NARRATION");
  const [audioUnlocked, setAudioUnlocked] = useState(false);

  // 캡슐 뽑기방 Stage 2 해금 & ??? NPC 튜토리얼 시퀀스
  const [isGachaUnlocked, setIsGachaUnlocked] = useState(false);
  const [reaperTutorialStep, setReaperTutorialStep] =
    useState<ReaperTutorialStep>("IDLE");
  const [gachaLockedShake, setGachaLockedShake] = useState(false);
  const [gachaLockedToast, setGachaLockedToast] = useState(false);
  const gachaBtnRef = useRef<HTMLButtonElement | null>(null);

  // 오디오 음소거 상태
  const [muted, setMuted] = useState(false);

  // 동전 투입 연출 상태
  const [coinAnimating, setCoinAnimating] = useState(false);
  const [showSparkles, setShowSparkles] = useState(false);

  // 열별 스핀 및 착지 상태
  const [colSpinning, setColSpinning] = useState<boolean[]>([
    false,
    false,
    false,
    false,
    false,
  ]);
  const [colLanded, setColLanded] = useState<boolean[]>([
    false,
    false,
    false,
    false,
    false,
  ]);

  // 스핀 중 보여줄 임시 스크롤 심볼 스트립 (열별 10개)
  const [reelStrips, setReelStrips] = useState<SymbolId[][]>(
    () => INITIAL_REEL_STRIPS.map((strip) => [...strip])
  );

  // 시너지 및 패턴 연출 상태
  const [activeSynergy, setActiveSynergy] = useState<TriggeredSynergy | null>(
    null
  );
  const [activeFruitCombo, setActiveFruitCombo] =
    useState<FruitComboEvent | null>(null);
  const [activeSynergyRuleId, setActiveSynergyRuleId] =
    useState<SynergyId | null>(null);
  const [activePattern, setActivePattern] = useState<TriggeredPattern | null>(
    null
  );
  const [activeDiamondCell, setActiveDiamondCell] = useState<CellCoord | null>(
    null
  );
  const [activeDice, setActiveDice] = useState<{
    cell: CellCoord;
    displayValue: number;
    confirmed: boolean;
  } | null>(null);
  const [highlightedSpecial, setHighlightedSpecial] = useState<
    "diamond" | "dice" | null
  >(null);
  const [statusMessage, setStatusMessage] = useState<string>("SYNERGY READY");
  const [settlementNotice, setSettlementNotice] = useState<string | null>(null);

  // 골드 날아가기 & 골드 박스 팝 효과
  const [flyingGolds, setFlyingGolds] = useState<FlyingGoldItem[]>([]);
  const [goldPopKey, setGoldPopKey] = useState(0);

  // 아이콘 설명 툴팁 상태 (호버 + 클릭 고정)
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // DOM 좌표 계산용 Refs
  const goldBoxRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const cellRefs = useRef<(HTMLDivElement | null)[][]>(
    Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null))
  );

  // 재시작 시 진행 중인 비동기 스핀/정산 중단용 Run ID
  const runIdRef = useRef(0);
  const mainBgmRef = useRef<HTMLAudioElement | null>(null);

  // 메인 게임 화면 BGM (/main-bgm.mp3) 재생/일시정지 및 음소거 연동
  useEffect(() => {
    const audio = new Audio("/main-bgm.mp3");
    audio.loop = true;
    audio.volume = 0.1;
    mainBgmRef.current = audio;

    return () => {
      audio.pause();
      audio.currentTime = 0;
      mainBgmRef.current = null;
    };
  }, []);

  useEffect(() => {
    const audio = mainBgmRef.current;
    if (!audio) return;

    audio.muted = muted;
    const isReaperTalking =
      reaperTutorialStep === "INTRO_TALK" ||
      reaperTutorialStep === "INSIDE_GACHA_TALK";

    if (viewMode === "slot" && audioUnlocked && !isReaperTalking) {
      void audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [viewMode, muted, audioUnlocked, reaperTutorialStep]);

  const isBusy =
    phase === "coin_insert" || phase === "spinning" || phase === "settling";

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundManager.setMuted(next);
  };

  const closeTooltip = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setTooltip(null);
  }, []);

  const getTooltipHandlers = useCallback(
    (symbolId: SymbolId) => ({
      onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
        if (isBusy) return;
        const anchorEl = e.currentTarget;
        if (hoverTimerRef.current) {
          clearTimeout(hoverTimerRef.current);
        }
        hoverTimerRef.current = setTimeout(() => {
          setTooltip((prev) => {
            if (prev?.pinned) return prev;
            return { kind: "symbol", symbolId, anchorEl, pinned: false };
          });
        }, 70);
      },
      onMouseLeave: () => {
        if (hoverTimerRef.current) {
          clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = null;
        }
        setTooltip((prev) => (prev?.pinned ? prev : null));
      },
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        if (isBusy) return;
        e.stopPropagation();
        if (hoverTimerRef.current) {
          clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = null;
        }
        const anchorEl = e.currentTarget;
        setTooltip((prev) => {
          if (prev?.pinned && prev.anchorEl === anchorEl) {
            return null;
          }
          return { kind: "symbol", symbolId, anchorEl, pinned: true };
        });
      },
    }),
    [isBusy]
  );

  const getRelicTooltipHandlers = useCallback(
    (relicId: RelicId) => ({
      onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
        if (isBusy) return;
        const anchorEl = e.currentTarget;
        if (hoverTimerRef.current) {
          clearTimeout(hoverTimerRef.current);
        }
        hoverTimerRef.current = setTimeout(() => {
          setTooltip((prev) => {
            if (prev?.pinned) return prev;
            return { kind: "relic", relicId, anchorEl, pinned: false };
          });
        }, 70);
      },
      onMouseLeave: () => {
        if (hoverTimerRef.current) {
          clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = null;
        }
        setTooltip((prev) => (prev?.pinned ? prev : null));
      },
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        if (isBusy) return;
        e.stopPropagation();
        if (hoverTimerRef.current) {
          clearTimeout(hoverTimerRef.current);
          hoverTimerRef.current = null;
        }
        const anchorEl = e.currentTarget;
        setTooltip((prev) => {
          if (prev?.pinned && prev.anchorEl === anchorEl) {
            return null;
          }
          return { kind: "relic", relicId, anchorEl, pinned: true };
        });
      },
    }),
    [isBusy]
  );

  const spawnFlyingGold = useCallback(
    (amount: number, fromX: number, fromY: number, durationMs = 520) => {
      const targetRect = goldBoxRef.current?.getBoundingClientRect();
      const endX = targetRect
        ? targetRect.left + targetRect.width * 0.5
        : window.innerWidth * 0.5;
      const endY = targetRect
        ? targetRect.top + targetRect.height * 0.55
        : 60;

      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: FlyingGoldItem = {
        id,
        amount,
        startX: fromX,
        startY: fromY,
        endX,
        endY,
        durationMs,
      };

      setFlyingGolds((prev) => [...prev, item]);

      setTimeout(() => {
        setFlyingGolds((prev) => prev.filter((g) => g.id !== id));
      }, durationMs + 60);
    },
    []
  );

  const addGoldWithDing = useCallback((amount: number) => {
    if (amount <= 0) return;
    setGold((prev) => prev + amount);
    setGoldPopKey((k) => k + 1);
    soundManager.playGoldDing();
  }, []);

  const getCellCenter = (row: number, col: number) => {
    const el = cellRefs.current[row]?.[col];
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const rect = el.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  };

  const handleRestart = () => {
    runIdRef.current += 1;
    setStageIdx(0);
    setGold(STAGES[0].startingGold ?? 30);
    setSpinsLeft(STAGES[0].totalSpins);
    setLastWin(0);
    setBoard(generateRandomBoard());
    setPhase("idle");
    setRelics([]);
    setGachaPullCount(0);
    setTelescopeSpinCount(0);
    setRoyalFlushSpinUsedInStage(false);
    setIsGachaUnlocked(false);
    setReaperTutorialStep("IDLE");
    setViewMode("slot");
    setIntroPhase("DEBT_NOTICE");
    setCoinAnimating(false);
    setShowSparkles(false);
    setColSpinning([false, false, false, false, false]);
    setColLanded([false, false, false, false, false]);
    setActiveSynergy(null);
    setActiveFruitCombo(null);
    setActiveSynergyRuleId(null);
    setActivePattern(null);
    setActiveDiamondCell(null);
    setActiveDice(null);
    setHighlightedSpecial(null);
    setStatusMessage("SYNERGY READY");
    setSettlementNotice(null);
    setFlyingGolds([]);
  };

  const handleNextStage = () => {
    const nextIdx = stageIdx + 1;
    if (nextIdx >= STAGES.length) {
      setPhase("victory");
      return;
    }
    const nextStage = STAGES[nextIdx];
    setStageIdx(nextIdx);
    setSpinsLeft(nextStage.totalSpins);
    setRoyalFlushSpinUsedInStage(false);
    setLastWin(0);
    setBoard(generateRandomBoard());
    setPhase("idle");
    setActiveSynergy(null);
    setActiveFruitCombo(null);
    setActiveSynergyRuleId(null);
    setActivePattern(null);
    setActiveDiamondCell(null);
    setActiveDice(null);
    setHighlightedSpecial(null);
    setStatusMessage("SYNERGY READY");
    setSettlementNotice(null);
    setIntroPhase("DEBT_NOTICE");
  };

  const handleConfirmDebtNotice = useCallback(() => {
    setAudioUnlocked(true);
    if (!muted) {
      soundManager.playSpinStart();
    }
    setTimeout(() => {
      setIntroPhase("PLAYING");
      if (stageIdx === 1 && !isGachaUnlocked) {
        setIsGachaUnlocked(true);
        setReaperTutorialStep("INTRO_TALK");
      }
    }, 450);
  }, [muted, stageIdx, isGachaUnlocked]);

  const handleSpin = async () => {
    if (isBusy || spinsLeft <= 0 || phase !== "idle") return;

    // 스핀 시작 시 열려있거나 고정된 툴팁 즉시 닫기
    closeTooltip();

    // SPIN 버튼 클릭 즉시 '띠-롱!' 효과음 재생
    soundManager.playSpinStart();

    const currentRun = ++runIdRef.current;
    const isCancelled = () => runIdRef.current !== currentRun;

    // 스핀 비용 차감 (10G 미만일 경우 외상/무료 스핀 허용)
    const spinCostPaid = gold >= SPIN_COST ? SPIN_COST : 0;
    const goldAfterCost = gold - spinCostPaid;
    setGold(goldAfterCost);
    const nextSpinsLeft = spinsLeft - 1;
    setSpinsLeft(nextSpinsLeft);
    setLastWin(0);
    setActiveSynergy(null);
    setActiveFruitCombo(null);
    setActiveSynergyRuleId(null);
    setActivePattern(null);
    setActiveDiamondCell(null);
    setActiveDice(null);
    setHighlightedSpecial(null);
    setSettlementNotice(
      spinCostPaid === 0 ? "외상 스핀 발동! (0G)" : null
    );

    // 1. 동전 투입 연출 (0 ~ 0.4초)
    setPhase("coin_insert");
    setStatusMessage("INSERT COIN...");
    setCoinAnimating(true);
    soundManager.playCoinInsert();

    await sleep(220);
    if (isCancelled()) return;
    setShowSparkles(true);

    await sleep(200);
    if (isCancelled()) return;
    setCoinAnimating(false);
    setShowSparkles(false);

    // 2. 2.5초 룰렛 스핀 애니메이션 (유물 가중치 반영)
    setPhase("spinning");
    setStatusMessage("SPINNING...");
    const weightMult = getWeightMultiplierForRelics(relics);
    const targetBoard = generateRandomBoard(weightMult);
    setReelStrips(
      Array.from({ length: BOARD_SIZE }, () =>
        Array.from({ length: 10 }, () => randomSymbol(weightMult))
      )
    );
    setColSpinning([true, true, true, true, true]);
    setColLanded([false, false, false, false, false]);

    // 회전 중 틱틱 효과음 타이머
    const tickInterval = setInterval(() => {
      if (!isCancelled()) {
        soundManager.playSpinTick();
      }
    }, 110);

    // 1열부터 5열까지 순차 정지 (1.7s, 1.9s, 2.1s, 2.3s, 2.5s)
    const stopPromises = REEL_STOP_DELAYS_MS.map(
      (delay, col) =>
        new Promise<void>((resolve) => {
          setTimeout(() => {
            if (isCancelled()) {
              resolve();
              return;
            }
            setBoard((prev) => {
              const next = cloneBoard(prev);
              for (let r = 0; r < BOARD_SIZE; r++) {
                next[r][col] = targetBoard[r][col];
              }
              return next;
            });
            setColSpinning((prev) => {
              const next = [...prev];
              next[col] = false;
              return next;
            });
            setColLanded((prev) => {
              const next = [...prev];
              next[col] = true;
              return next;
            });
            soundManager.playReelStop(col);
            resolve();
          }, delay);
        })
    );

    await Promise.all(stopPromises);
    clearInterval(tickInterval);
    if (isCancelled()) return;

    await sleep(240);
    if (isCancelled()) return;
    setColLanded([false, false, false, false, false]);

    // 3. 정산 단계 (3단계 정산 순서 + 유물 효과 반영)
    setPhase("settling");
    let workingBoard = cloneBoard(targetBoard);
    let totalEarnedThisSpin = 0;

    // 황금 망원경 3스핀마다 전체 인접 판정
    const nextTelescopeCount = telescopeSpinCount + 1;
    setTelescopeSpinCount(nextTelescopeCount);
    const isTelescopeActive =
      hasRelic(relics, "golden_telescope") && nextTelescopeCount % 3 === 0;

    // 3-0. 유물 고정 보너스 (🍀 +15G, ♠️/♣️/♥️ 각 +8G)
    const perSpinFlat = getPerSpinFlatBonus(relics);
    if (perSpinFlat > 0) {
      if (isCancelled()) return;
      setStatusMessage("RELIC BONUS!");
      setSettlementNotice(`패시브 유물 고정 보너스 +${perSpinFlat}G`);

      const boardRect = boardRef.current?.getBoundingClientRect();
      const cx = boardRect
        ? boardRect.left + boardRect.width / 2
        : window.innerWidth / 2;
      const cy = boardRect ? boardRect.top + 30 : window.innerHeight / 3;
      spawnFlyingGold(perSpinFlat, cx, cy, 420);
      await sleep(420);
      if (isCancelled()) return;
      addGoldWithDing(perSpinFlat);
      totalEarnedThisSpin += perSpinFlat;
      setLastWin(totalEarnedThisSpin);
      await sleep(120);
    }

    // 3-1. 기본 점수 + 특수 심볼(다이아/주사위) + 황금 레몬 과일펀치 + 라인/도형 패턴 보너스 (초기 보드 스냅샷 기준)
    const baseGold = calculateBaseGold(targetBoard, relics);
    if (baseGold > 0) {
      if (isCancelled()) return;
      setStatusMessage("BASE GOLD");
      setSettlementNotice(`기본 심볼 정산 +${baseGold}G`);

      const boardRect = boardRef.current?.getBoundingClientRect();
      const centerX = boardRect
        ? boardRect.left + boardRect.width / 2
        : window.innerWidth / 2;
      const centerY = boardRect
        ? boardRect.top + boardRect.height / 2
        : window.innerHeight / 2;

      const flyDur = 440;
      spawnFlyingGold(baseGold, centerX, centerY, flyDur);

      await sleep(flyDur);
      if (isCancelled()) return;

      addGoldWithDing(baseGold);
      totalEarnedThisSpin += baseGold;
      setLastWin(totalEarnedThisSpin);
      await sleep(140);
    }

    // 💎 다이아몬드 단독 잭팟 (+12G)
    const diamondCells = findDiamondCells(targetBoard);
    for (const dCell of diamondCells) {
      if (isCancelled()) return;
      const diamondReward = SYMBOL_DEFINITIONS.diamond.baseValue;
      setStatusMessage("DIAMOND!");
      setActiveDiamondCell(dCell);
      setHighlightedSpecial("diamond");
      setSettlementNotice(`💎 다이아몬드 잭팟! +${diamondReward}G`);
      soundManager.playGoldDing();

      await sleep(460);
      if (isCancelled()) return;

      const center = getCellCenter(dCell.row, dCell.col);
      const flyDur = 500;
      spawnFlyingGold(diamondReward, center.x, center.y, flyDur);

      await sleep(flyDur);
      if (isCancelled()) return;

      addGoldWithDing(diamondReward);
      totalEarnedThisSpin += diamondReward;
      setLastWin(totalEarnedThisSpin);
      setActiveDiamondCell(null);
      setHighlightedSpecial(null);
      await sleep(120);
    }

    // 🎲 주사위 랜덤 도박 (사기 주사위 장착 시 3~6G, 미장착 시 0~6G)
    const diceMinRoll = getDiceMinRoll(relics);
    const diceRolls = rollDiceCells(targetBoard, diceMinRoll);
    for (const dice of diceRolls) {
      if (isCancelled()) return;
      setStatusMessage("DICE ROLL!");
      setHighlightedSpecial("dice");
      setSettlementNotice("🎲 주사위 굴리는 중...");

      for (let step = 0; step < 5; step++) {
        if (isCancelled()) return;
        setActiveDice({
          cell: dice.cell,
          displayValue: Math.floor(Math.random() * 7),
          confirmed: false,
        });
        soundManager.playSpinTick();
        await sleep(60);
      }
      if (isCancelled()) return;

      setActiveDice({
        cell: dice.cell,
        displayValue: dice.value,
        confirmed: true,
      });
      setSettlementNotice(
        dice.value > 0
          ? `🎲 주사위 결과: +${dice.value}G!`
          : "🎲 주사위 결과: 0G... 꽝!"
      );

      await sleep(340);
      if (isCancelled()) return;

      if (dice.value > 0) {
        const center = getCellCenter(dice.cell.row, dice.cell.col);
        const flyDur = 480;
        spawnFlyingGold(dice.value, center.x, center.y, flyDur);

        await sleep(flyDur);
        if (isCancelled()) return;

        addGoldWithDing(dice.value);
        totalEarnedThisSpin += dice.value;
        setLastWin(totalEarnedThisSpin);
      }

      setActiveDice(null);
      setHighlightedSpecial(null);
      await sleep(120);
    }

    // 🍋 황금 레몬 유물: 사과 + 체리 4개 이상 시 '과일 펀치!' +20G
    if (hasRelic(relics, "golden_lemon")) {
      const fruitCells = findFruitCells(targetBoard);
      if (fruitCells.length >= 4) {
        if (isCancelled()) return;
        setStatusMessage("FRUIT PUNCH!");
        setSettlementNotice("🍋 과일 펀치! (사과+체리 4개+) +20G");
        soundManager.playGoldDing();

        const boardRect = boardRef.current?.getBoundingClientRect();
        const cx = boardRect
          ? boardRect.left + boardRect.width / 2
          : window.innerWidth / 2;
        const cy = boardRect
          ? boardRect.top + boardRect.height / 2
          : window.innerHeight / 2;
        await sleep(340);
        if (isCancelled()) return;
        spawnFlyingGold(20, cx, cy, 480);
        await sleep(480);
        if (isCancelled()) return;
        addGoldWithDing(20);
        totalEarnedThisSpin += 20;
        setLastWin(totalEarnedThisSpin);
        await sleep(140);
      }
    }

    const patterns = findTriggeredPatterns(targetBoard, relics);
    if (patterns.length > 0) {
      setStatusMessage("PATTERN BONUS!");
    }

    for (const pat of patterns) {
      if (isCancelled()) return;

      setActivePattern(pat);
      setSettlementNotice(
        `${SYMBOL_DEFINITIONS[pat.symbol].icon} ${pat.label}! +${pat.reward}G`
      );

      const centers = pat.cells.map((cell) =>
        getCellCenter(cell.row, cell.col)
      );
      const avgX =
        centers.reduce((acc, p) => acc + p.x, 0) / centers.length;
      const avgY =
        centers.reduce((acc, p) => acc + p.y, 0) / centers.length;

      await sleep(420);
      if (isCancelled()) return;

      const flyDur = 520;
      spawnFlyingGold(pat.reward, avgX, avgY, flyDur);

      await sleep(flyDur);
      if (isCancelled()) return;

      addGoldWithDing(pat.reward);
      totalEarnedThisSpin += pat.reward;
      setLastWin(totalEarnedThisSpin);
      setActivePattern(null);
      await sleep(150);
    }

    // 3-2. 섭취 / 열기 시너지 (포식자/열쇠 1개가 인접한 모든 먹이/상자를 순차 처리 + 연속 콤보)
    if (isTelescopeActive) {
      setStatusMessage("TELESCOPE!");
      setSettlementNotice("🔭 망원경 발동! 전체 인접!");
      soundManager.playGachaOpen(true);
      await sleep(550);
      if (isCancelled()) return;
    }

    const consumptions = findConsumptionSynergies(
      workingBoard,
      relics,
      isTelescopeActive
    );
    if (consumptions.length > 0) {
      setStatusMessage("SYNERGY!");
    }

    for (const syn of consumptions) {
      if (isCancelled()) return;

      setActiveSynergy(syn);
      setActiveSynergyRuleId(syn.rule.id);
      const isCombo = syn.eatOrder >= 2;
      setSettlementNotice(
        isCombo
          ? `${syn.rule.label} COMBO! +${syn.reward}G`
          : `${syn.rule.label}! +${syn.reward}G`
      );

      if (syn.rule.id === "drunk_beer") {
        soundManager.playGulp(syn.eatOrder - 1);
      } else if (syn.rule.id === "rabbit_carrot") {
        soundManager.playCrunch(syn.eatOrder - 1);
      } else if (syn.rule.id === "key_chest") {
        soundManager.playChestOpen(syn.eatOrder - 1);
      } else {
        soundManager.playEat(syn.eatOrder - 1);
      }

      // 0.5초간 먹는/흡수 애니메이션
      await sleep(520);
      if (isCancelled()) return;

      // 먹힌 대상 제거
      workingBoard = cloneBoard(workingBoard);
      workingBoard[syn.targetCell.row][syn.targetCell.col] = null;
      setBoard(workingBoard);

      // 두 칸의 중앙에서 골드 박스까지 포물선 비행
      const c1 = getCellCenter(syn.eaterCell.row, syn.eaterCell.col);
      const c2 = getCellCenter(syn.targetCell.row, syn.targetCell.col);
      const midX = (c1.x + c2.x) / 2;
      const midY = (c1.y + c2.y) / 2;

      const flyDur = 500;
      spawnFlyingGold(syn.reward, midX, midY, flyDur);

      await sleep(flyDur);
      if (isCancelled()) return;

      addGoldWithDing(syn.reward);
      totalEarnedThisSpin += syn.reward;
      setLastWin(totalEarnedThisSpin);

      setActiveSynergy(null);
      setActiveSynergyRuleId(null);
      await sleep(130);
    }

    // 3-3. 비파괴 인접 시너지 (🍎사과 + 인접 🍒체리 개수 × 보상)
    const fruitCombos = findFruitCombos(
      workingBoard,
      relics,
      isTelescopeActive
    );
    if (fruitCombos.length > 0) {
      setStatusMessage("FRUIT COMBO!");
    }

    for (const combo of fruitCombos) {
      if (isCancelled()) return;

      setActiveFruitCombo(combo);
      setActiveSynergyRuleId(combo.rule.id);
      setSettlementNotice(
        `🍎+🍒×${combo.cherryCells.length} 과일 콤보! +${combo.reward}G`
      );
      soundManager.playGoldDing();

      await sleep(460);
      if (isCancelled()) return;

      const appleCenter = getCellCenter(
        combo.appleCell.row,
        combo.appleCell.col
      );
      const flyDur = 500;
      spawnFlyingGold(combo.reward, appleCenter.x, appleCenter.y, flyDur);

      await sleep(flyDur);
      if (isCancelled()) return;

      addGoldWithDing(combo.reward);
      totalEarnedThisSpin += combo.reward;
      setLastWin(totalEarnedThisSpin);

      setActiveFruitCombo(null);
      setActiveSynergyRuleId(null);
      await sleep(140);
    }

    if (isCancelled()) return;

    // 3-4. ROYAL FLUSH! x1.5배 최종 정산 보너스
    if (hasRoyalFlush(relics) && totalEarnedThisSpin > 0) {
      const rfExtra = Math.round(totalEarnedThisSpin * 0.5);
      if (rfExtra > 0) {
        setStatusMessage("ROYAL FLUSH!");
        setSettlementNotice(`👑 ROYAL FLUSH x1.5! +${rfExtra}G`);
        soundManager.playRoyalFlush();

        const boardRect = boardRef.current?.getBoundingClientRect();
        const cx = boardRect
          ? boardRect.left + boardRect.width / 2
          : window.innerWidth / 2;
        const cy = boardRect
          ? boardRect.top + boardRect.height / 2
          : window.innerHeight / 2;
        await sleep(420);
        if (isCancelled()) return;
        spawnFlyingGold(rfExtra, cx, cy, 500);
        await sleep(500);
        if (isCancelled()) return;
        addGoldWithDing(rfExtra);
        totalEarnedThisSpin += rfExtra;
        setLastWin(totalEarnedThisSpin);
        await sleep(160);
      }
    }

    const finalGold = goldAfterCost + totalEarnedThisSpin;
    setSettlementNotice(null);
    setStatusMessage("SYNERGY READY");

    // 4. 스핀 소진 시 클리어/게임오버 판정
    if (nextSpinsLeft <= 0) {
      if (finalGold >= currentStage.debt) {
        // 목표 상환 금액 차감
        setGold(finalGold - currentStage.debt);
        soundManager.playStageClear();
        if (stageIdx === STAGES.length - 1) {
          setPhase("victory");
        } else {
          setPhase("stage_clear");
        }
      } else {
        soundManager.playGameOver();
        setPhase("game_over");
      }
    } else {
      setPhase("idle");
    }
  };

  // 언마운트 시 진행 중인 타이머 무효화
  useEffect(() => {
    const ref = runIdRef;
    return () => {
      ref.current += 1;
    };
  }, []);

  // 현재 활성화된 시너지의 음식 흡수 방향 벡터 계산 (px)
  const absorbVector = useMemo(() => {
    if (!activeSynergy || !activeSynergy.rule.consumesTarget) {
      return { dx: "0px", dy: "0px" };
    }
    const dc = activeSynergy.eaterCell.col - activeSynergy.targetCell.col;
    const dr = activeSynergy.eaterCell.row - activeSynergy.targetCell.row;
    return {
      dx: `${dc * 72}px`,
      dy: `${dr * 72}px`,
    };
  }, [activeSynergy]);

  const isRoyalFlushActive = hasRoyalFlush(relics);

  if (viewMode === "gacha") {
    return (
      <GachaRoom
        gold={gold}
        relics={relics}
        gachaPullCount={gachaPullCount}
        muted={muted}
        showTutorialTalk={reaperTutorialStep === "INSIDE_GACHA_TALK"}
        onFinishTutorialTalk={() => setReaperTutorialStep("DONE")}
        onExit={() => setViewMode("slot")}
        onSpendGold={(amount) => setGold((prev) => Math.max(0, prev - amount))}
        onAddGold={(amount) => setGold((prev) => prev + amount)}
        onEquipRelic={(id) =>
          setRelics((prev) =>
            prev.length < TOTAL_PASSIVE_SLOTS && !prev.includes(id)
              ? [...prev, id]
              : prev
          )
        }
        onReplaceRelic={(oldIdx, newId) =>
          setRelics((prev) => prev.map((id, i) => (i === oldIdx ? newId : id)))
        }
        onDiscardRelic={(idx) =>
          setRelics((prev) => prev.filter((_, i) => i !== idx))
        }
        onIncrementPullCount={() => setGachaPullCount((c) => c + 1)}
        onRoyalFlushTriggered={() => {
          if (!royalFlushSpinUsedInStage) {
            setRoyalFlushSpinUsedInStage(true);
            setSpinsLeft((s) => s + 1);
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#1A110C] flex items-center justify-center p-3 sm:p-6">
      <IntroOverlay
        introPhase={introPhase}
        stage={currentStage}
        onFinishNarration={() => setIntroPhase("DEBT_NOTICE")}
        onConfirmDebtNotice={handleConfirmDebtNotice}
      />
      {introPhase === "PLAYING" && reaperTutorialStep === "INTRO_TALK" && (
        <ReaperDialogueOverlay
          lines={INTRO_TALK_LINES}
          showUnlockBannerOnFinish
          onComplete={() => setReaperTutorialStep("POINT_TO_GACHA")}
        />
      )}
      {introPhase === "PLAYING" && reaperTutorialStep === "POINT_TO_GACHA" && (
        <GachaSpotlightOverlay targetRef={gachaBtnRef} />
      )}
      {gachaLockedToast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 bg-[#0A0908] border-2 border-[#EF4444] text-[#FCA5A5] px-4 py-2 rounded text-xs font-bold shadow-[4px_4px_0_#000] animate-bounce">
          🔒 2스테이지에서 해금됩니다!
        </div>
      )}
      <FlyingGoldOverlay items={flyingGolds} />
      <SymbolTooltip tooltip={tooltip} relics={relics} onClose={closeTooltip} />

      {/* 메인 아케이드 캐비닛 프레임 */}
      <div
        className={`w-full max-w-[1160px] bg-[#241711] border-4 border-[#4A3222] rounded-xl p-3 sm:p-5 shadow-[0_14px_0_#0D0805,0_22px_40px_rgba(0,0,0,0.7)] relative ${
          introPhase !== "PLAYING" ? "pointer-events-none" : ""
        }`}
      >
        {/* 우측 상단 음소거 토글 */}
        <button
          type="button"
          onClick={toggleMute}
          title={muted ? "효과음 켜기" : "효과음 끄기"}
          className="absolute -top-3 right-4 z-20 flex items-center gap-1.5 bg-[#2A1C15] hover:bg-[#3A271D] border-2 border-[#6B4A35] text-[#E5D5C5] px-2.5 py-1 rounded text-xs cursor-pointer shadow-[0_3px_0_#0D0805] active:translate-y-0.5"
        >
          {muted ? (
            <>
              <VolumeX className="w-3.5 h-3.5 text-[#EF4444]" />
              <span>음소거</span>
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5 text-[#FACC15]" />
              <span>효과음 ON</span>
            </>
          )}
        </button>

        {/* 1. 상단 헤더 바 (5개 요소) */}
        <header className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3 mb-4">
          {/* 현재 스테이지 */}
          <div className="bg-[#2E1E16] border-2 border-[#4F3829] rounded-md px-3 py-2 flex flex-col justify-between shadow-[inset_0_2px_0_rgba(255,255,255,0.05)]">
            <span className="text-[11px] text-[#C8B6A6]">현재 스테이지</span>
            <div className="font-pixel-en text-sm sm:text-base text-white leading-tight mt-1">
              STAGE
              <br />
              {currentStage.stage}/{STAGES.length}
            </div>
          </div>

          {/* 남은 스핀 */}
          <div className="bg-[#2E1E16] border-2 border-[#4F3829] rounded-md px-3 py-2 flex flex-col justify-between shadow-[inset_0_2px_0_rgba(255,255,255,0.05)]">
            <span className="text-[11px] text-[#C8B6A6]">남은 스핀</span>
            <div className="font-pixel-en text-lg sm:text-xl text-white mt-1">
              {spinsLeft}/{currentStage.totalSpins}
            </div>
          </div>

          {/* 현재 보유 골드 */}
          <div
            ref={goldBoxRef}
            className="bg-[#2E1E16] border-2 border-[#FACC15] rounded-md px-3 py-2 flex flex-col justify-between shadow-[0_0_10px_rgba(250,204,21,0.15)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[#C8B6A6]">현재 보유 골드</span>
              <span className="font-pixel-en text-[10px] text-[#FACC15]">
                GOLD
              </span>
            </div>
            <div
              key={goldPopKey}
              className="font-pixel-en text-xl sm:text-2xl text-[#FACC15] mt-1 animate-gold-pop"
            >
              {gold}G
            </div>
          </div>

          {/* 목표 상환 금액 */}
          <div className="bg-[#2E1E16] border-2 border-[#EF4444] rounded-md px-3 py-2 flex flex-col justify-between shadow-[0_0_10px_rgba(239,68,68,0.15)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[#C8B6A6]">목표 상환 금액</span>
              <span className="font-pixel-en text-[10px] text-[#EF4444]">
                DEBT
              </span>
            </div>
            <div className="font-pixel-en text-xl sm:text-2xl text-white mt-1">
              {currentStage.debt}G
            </div>
          </div>

          {/* 캡슐 뽑기방 버튼 */}
          <button
            ref={gachaBtnRef}
            type="button"
            disabled={isBusy}
            onClick={() => {
              if (!isGachaUnlocked) {
                soundManager.playErrorBuzz();
                setGachaLockedShake(true);
                setGachaLockedToast(true);
                setTimeout(() => setGachaLockedShake(false), 380);
                setTimeout(() => setGachaLockedToast(false), 1800);
                return;
              }
              closeTooltip();
              if (reaperTutorialStep === "POINT_TO_GACHA") {
                setReaperTutorialStep("INSIDE_GACHA_TALK");
              }
              setViewMode("gacha");
            }}
            className={`col-span-2 sm:col-span-1 rounded-md px-3 py-2 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform ${
              !isGachaUnlocked
                ? `bg-[#3A2E28] border-2 border-[#5C4A3E] border-b-[5px] border-b-[#241B17] text-[#A8A29E] opacity-80 ${
                    gachaLockedShake ? "animate-bounce" : ""
                  }`
                : "bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-60 text-[#1A110C] border-2 border-[#FEF08A] border-b-[5px] border-b-[#CA8A04] active:translate-y-[3px] active:border-b-2"
            }`}
          >
            {isGachaUnlocked ? (
              <>
                <Box className="w-5 h-5 stroke-[2.5]" />
                <span className="text-sm font-bold tracking-tight">
                  캡슐 뽑기방
                </span>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1">
                  <Lock className="w-4 h-4 text-[#FCA5A5]" />
                  <span className="text-xs font-bold">캡슐 뽑기방</span>
                </div>
                <span className="font-pixel-en text-[8px] px-1.5 py-0.5 rounded bg-[#1C120D] text-[#FACC15]">
                  STAGE 2 해금
                </span>
              </>
            )}
          </button>
        </header>

        {/* 2. 본문 3단 레이아웃 */}
        <div className="grid grid-cols-1 lg:grid-cols-[235px_1fr_245px] gap-4 items-stretch">
          {/* 좌측 패널: 시너지 조합표 + 패시브 유물 */}
          <aside className="flex flex-col gap-4">
            {/* 시너지 조합표 */}
            <section className="bg-[#0B3B24] border-2 border-[#2E7D52] rounded-lg p-2.5 shadow-[inset_0_2px_10px_rgba(0,0,0,0.4)]">
              <div className="flex items-center justify-between border-b border-[#1E5B3A] pb-1.5 mb-2">
                <h2 className="text-xs font-bold text-[#FACC15]">
                  시너지 조합표
                </h2>
                <span className="font-pixel-en text-[9px] text-[#86EFAC]">
                  SYNERGY
                </span>
              </div>

              <ul className="space-y-1">
                {SYNERGY_RULES.map((rule) => {
                  const isHighlighted = activeSynergyRuleId === rule.id;
                  return (
                    <li
                      key={rule.id}
                      className={`flex items-center justify-between px-2 py-1 rounded border-2 transition-all duration-150 ${
                        isHighlighted
                          ? "bg-[#165B39] border-[#FACC15] shadow-[0_0_12px_rgba(250,204,21,0.55)] scale-[1.03]"
                          : "bg-[#10472C] border-[#1F6340]"
                      }`}
                    >
                      <span className="flex items-center">
                        <span
                          {...getTooltipHandlers(rule.eater)}
                          className="cursor-help rounded hover:bg-white/10 p-0.5 transition-colors"
                        >
                          <SymbolIcon id={rule.eater} className="text-sm" />
                        </span>
                        <span className="text-[10px] text-[#A7F3D0] mx-0.5">
                          +
                        </span>
                        <span
                          {...getTooltipHandlers(rule.target)}
                          className="cursor-help rounded hover:bg-white/10 p-0.5 transition-colors"
                        >
                          <SymbolIcon id={rule.target} className="text-sm" />
                        </span>
                      </span>
                      <span className="font-pixel-en text-[11px] text-[#FACC15]">
                        +{getSynergyRewardForRelics(relics, rule)}G
                      </span>
                    </li>
                  );
                })}
              </ul>

              {/* 특수/단독 심볼 미니 안내 줄 */}
              <div className="border-t border-[#1E5B3A] pt-2 mt-2 grid grid-cols-3 gap-1">
                <div
                  {...getTooltipHandlers("diamond")}
                  className={`flex items-center justify-center gap-1 px-1 py-1 rounded border text-[10px] transition-all cursor-help ${
                    highlightedSpecial === "diamond"
                      ? "bg-[#165B39] border-[#FACC15] shadow-[0_0_8px_rgba(250,204,21,0.55)]"
                      : "bg-[#10472C] border-[#1F6340] hover:border-[#FACC15]/70"
                  }`}
                >
                  <SymbolIcon id="diamond" className="text-xs" />
                  <span className="font-pixel-en text-[8px] text-[#FACC15]">
                    12G
                  </span>
                </div>
                <div
                  {...getTooltipHandlers("dice")}
                  className={`flex items-center justify-center gap-1 px-1 py-1 rounded border text-[10px] transition-all cursor-help ${
                    highlightedSpecial === "dice"
                      ? "bg-[#165B39] border-[#FACC15] shadow-[0_0_8px_rgba(250,204,21,0.55)]"
                      : "bg-[#10472C] border-[#1F6340] hover:border-[#FACC15]/70"
                  }`}
                >
                  <SymbolIcon id="dice" className="text-xs" />
                  <span className="font-pixel-en text-[8px] text-[#A7F3D0]">
                    0~6G
                  </span>
                </div>
                <div
                  {...getTooltipHandlers("coin")}
                  className="flex items-center justify-center gap-1 px-1 py-1 rounded border bg-[#10472C] border-[#1F6340] hover:border-[#A8A29E]/70 text-[10px] cursor-help"
                >
                  <SymbolIcon id="coin" className="text-xs" />
                  <span className="font-pixel-en text-[8px] text-[#E5D5C5]">
                    1G
                  </span>
                </div>
              </div>
            </section>

            {/* 패시브 유물 (0/3) */}
            <section
              className={`bg-[#2A1C15] border-2 rounded-lg p-3 flex-1 flex flex-col transition-all ${
                isRoyalFlushActive
                  ? "border-[#FACC15] shadow-[0_0_16px_rgba(250,204,21,0.45)]"
                  : "border-[#4F3829]"
              }`}
            >
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-xs font-bold text-[#E5D5C5]">패시브 유물</h2>
                <div className="flex items-center gap-1.5">
                  {isRoyalFlushActive && (
                    <span className="font-pixel-en text-[8px] px-1.5 py-0.5 rounded bg-gradient-to-r from-[#FACC15] via-[#F472B6] to-[#38BDF8] text-[#1A110C] font-bold">
                      ROYAL FLUSH x1.5
                    </span>
                  )}
                  <span className="font-pixel-en text-[10px] text-[#C8B6A6]">
                    {relics.length}/{TOTAL_PASSIVE_SLOTS}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 flex-1 items-center">
                {Array.from({ length: TOTAL_PASSIVE_SLOTS }).map((_, idx) => {
                  const rId = relics[idx];
                  const relicDef = rId ? RELIC_MAP[rId] : null;
                  return (
                    <div
                      key={idx}
                      {...(rId ? getRelicTooltipHandlers(rId) : {})}
                      className={`aspect-square rounded-md flex flex-col items-center justify-center p-1 transition-all ${
                        relicDef
                          ? isRoyalFlushActive
                            ? "bg-[#1C120D] border-2 border-[#FACC15] shadow-[0_0_10px_rgba(250,204,21,0.5)] cursor-help"
                            : "bg-[#1C120D] border-2 border-[#FACC15]/80 hover:border-[#FACC15] cursor-help"
                          : "bg-[#1C120D] border-2 border-dashed border-[#4E3929]"
                      }`}
                    >
                      {relicDef ? (
                        <>
                          <span className="text-3xl leading-none">
                            {relicDef.icon}
                          </span>
                          <span className="text-[9px] text-[#FDE047] mt-1 truncate max-w-full px-0.5">
                            {relicDef.name}
                          </span>
                        </>
                      ) : (
                        <Lock className="w-5 h-5 text-[#6B5344]" />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </aside>

          {/* 중앙 패널: 5X5 SLOT BOARD */}
          <main className="bg-[#0B3B24] border-[3px] border-[#EAB308] rounded-lg p-3 sm:p-4 shadow-[0_0_20px_rgba(0,0,0,0.5),inset_0_3px_14px_rgba(0,0,0,0.45)] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h1 className="font-pixel-en text-xs sm:text-sm text-[#FACC15] tracking-wider">
                5X5 SLOT BOARD
              </h1>
              <span className="bg-[#FACC15] text-[#1A110C] font-pixel-en text-[9px] px-2 py-1 rounded font-bold shadow-[0_2px_0_#A16207]">
                {statusMessage}
              </span>
            </div>

            {/* 5x5 슬롯 그리드 (열 단위 렌더링으로 홀수/짝수 열 반대방향 스크롤 구현) */}
            <div
              ref={boardRef}
              className="relative grid grid-cols-5 gap-2 sm:gap-2.5 flex-1"
            >
              {Array.from({ length: BOARD_SIZE }).map((_, col) => {
                const isSpinningCol = colSpinning[col];
                const isLandedCol = colLanded[col];
                const isOddCol = col % 2 === 0; // 0, 2, 4 -> 1, 3, 5열

                return (
                  <div
                    key={col}
                    className={`flex flex-col gap-2 sm:gap-2.5 relative ${
                      isLandedCol ? "animate-reel-land" : ""
                    }`}
                  >
                    {isSpinningCol ? (
                      /* 스핀 중: 5칸 고정 높이를 유지한 채 내부에서만 위/아래 스크롤 */
                      <>
                        {Array.from({ length: BOARD_SIZE }).map((__, row) => (
                          <div
                            key={`spacer-${row}`}
                            aria-hidden="true"
                            className="aspect-square invisible pointer-events-none"
                          />
                        ))}
                        <div className="absolute inset-0 overflow-hidden rounded bg-[#10472C]/70 border border-[#1E6843]">
                          <div
                            className={`flex flex-col gap-2 sm:gap-2.5 ${
                              isOddCol
                                ? "animate-reel-down"
                                : "animate-reel-up"
                            }`}
                          >
                            {[...reelStrips[col], ...reelStrips[col]].map(
                              (symId, idx) => (
                                <div
                                  key={idx}
                                  className="aspect-square w-full bg-[#134E32] border border-[#257A4F] rounded flex items-center justify-center opacity-90 blur-[0.4px]"
                                >
                                  <SymbolIcon
                                    id={symId}
                                    className="text-3xl sm:text-4xl"
                                  />
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      </>
                    ) : (
                      /* 정지 / 정산 상태: 5개 칸 렌더링 */
                      Array.from({ length: BOARD_SIZE }).map((__, row) => {
                        const cellSym = board[row][col];

                        const isEater =
                          activeSynergy?.eaterCell.row === row &&
                          activeSynergy?.eaterCell.col === col;
                        const isTarget =
                          activeSynergy?.targetCell.row === row &&
                          activeSynergy?.targetCell.col === col;
                        const isFruitApple =
                          activeFruitCombo?.appleCell.row === row &&
                          activeFruitCombo?.appleCell.col === col;
                        const isFruitCherry =
                          activeFruitCombo?.cherryCells.some(
                            (c) => c.row === row && c.col === col
                          ) ?? false;
                        const isPatternCell = activePattern?.cells.some(
                          (c) => c.row === row && c.col === col
                        );

                        const isFruitCombo = isFruitApple || isFruitCherry;
                        const isConsumedTarget =
                          isTarget && activeSynergy?.rule.consumesTarget;
                        const isChestOpening =
                          isConsumedTarget &&
                          activeSynergy?.rule.id === "key_chest";
                        const isDiamondActive =
                          activeDiamondCell?.row === row &&
                          activeDiamondCell?.col === col;
                        const isDiceActive =
                          activeDice?.cell.row === row &&
                          activeDice?.cell.col === col;

                        return (
                          <div
                            key={`${row}-${col}`}
                            ref={(el) => {
                              cellRefs.current[row][col] = el;
                            }}
                            {...(cellSym ? getTooltipHandlers(cellSym) : {})}
                            className={`aspect-square relative rounded flex items-center justify-center transition-all duration-150 select-none ${
                              cellSym && !isBusy ? "cursor-help" : ""
                            } ${
                              isEater ||
                              isTarget ||
                              isFruitCombo ||
                              isDiamondActive ||
                              isDiceActive
                                ? "bg-[#1A6B44] border-[3px] border-[#FACC15] shadow-[0_0_14px_rgba(250,204,21,0.65)] z-10"
                                : isPatternCell
                                ? "bg-[#1A6B44] border-[3px] border-[#38BDF8] shadow-[0_0_14px_rgba(56,189,248,0.65)] z-10"
                                : "bg-[#134E32] border-2 border-[#216E48] shadow-[inset_0_2px_0_rgba(255,255,255,0.06)]"
                            }`}
                          >
                            {/* 시너지 보상 팝업 배지 (연속 섭취 시 COMBO! 표시) */}
                            {isEater && activeSynergy && (
                              <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#FACC15] text-[#1A110C] font-pixel-en text-[9px] px-1.5 py-0.5 rounded shadow-[0_2px_0_#713F12] z-20 whitespace-nowrap animate-gold-popup">
                                {activeSynergy.eatOrder >= 2 ? "COMBO! " : ""}+
                                {activeSynergy.reward}G
                              </span>
                            )}

                            {/* 과일 콤보 보상 팝업 배지 */}
                            {isFruitApple && activeFruitCombo && (
                              <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#FACC15] text-[#1A110C] font-pixel-en text-[9px] px-1.5 py-0.5 rounded shadow-[0_2px_0_#713F12] z-20 whitespace-nowrap animate-gold-popup">
                                +{activeFruitCombo.reward}G
                              </span>
                            )}

                            {/* 다이아몬드 잭팟 팝업 배지 */}
                            {isDiamondActive && (
                              <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#FACC15] text-[#1A110C] font-pixel-en text-[9px] px-1.5 py-0.5 rounded shadow-[0_2px_0_#713F12] z-20 whitespace-nowrap animate-gold-popup">
                                +{SYMBOL_DEFINITIONS.diamond.baseValue}G
                              </span>
                            )}

                            {/* 주사위 셔플 / 확정 팝업 배지 */}
                            {isDiceActive && activeDice && (
                              <span
                                className={`absolute -top-3 left-1/2 -translate-x-1/2 font-pixel-en text-[9px] px-1.5 py-0.5 rounded shadow-[0_2px_0_#000] z-20 whitespace-nowrap ${
                                  activeDice.confirmed
                                    ? activeDice.displayValue > 0
                                      ? "bg-[#FACC15] text-[#1A110C] animate-gold-popup"
                                      : "bg-[#6B7280] text-white"
                                    : "bg-white text-[#1A110C]"
                                }`}
                              >
                                {activeDice.confirmed
                                  ? `${
                                      activeDice.displayValue > 0 ? "+" : ""
                                    }${activeDice.displayValue}G`
                                  : `${activeDice.displayValue}?`}
                              </span>
                            )}

                            {cellSym ? (
                              <SymbolIcon
                                id={cellSym}
                                style={
                                  isConsumedTarget && !isChestOpening
                                    ? ({
                                        "--dx": absorbVector.dx,
                                        "--dy": absorbVector.dy,
                                      } as React.CSSProperties)
                                    : undefined
                                }
                                className={`text-3xl sm:text-4xl drop-shadow-[0_2px_0_rgba(0,0,0,0.4)] ${
                                  isDiamondActive
                                    ? "animate-diamond-sparkle"
                                    : isFruitCombo
                                    ? "animate-fruit-pulse"
                                    : isEater
                                    ? "animate-chomp-eat"
                                    : isChestOpening
                                    ? "animate-chest-open"
                                    : isConsumedTarget
                                    ? "animate-food-absorb"
                                    : ""
                                }`}
                              />
                            ) : (
                              <span className="w-2 h-2 rounded-full bg-[#0B3B24]/60" />
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>

            {/* 보드 하단 정산 알림 바 */}
            <div className="mt-2.5 h-6 flex items-center justify-center">
              {settlementNotice ? (
                <div className="flex items-center gap-1.5 text-xs text-[#FEF08A] bg-[#10472C] border border-[#FACC15]/60 px-3 py-0.5 rounded-full">
                  <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                  <span>{settlementNotice}</span>
                </div>
              ) : (
                <span className="text-[11px] text-[#6EE7B7]/60">
                  8방향 인접 시너지 &amp; 3/4/5줄·L자 패턴 보너스 적용
                </span>
              )}
            </div>
          </main>

          {/* 우측 패널: 슬롯 레버 + 주인장 메모 */}
          <aside className="flex flex-col gap-4">
            {/* 슬롯 레버 */}
            <section className="bg-[#2A1C15] border-2 border-[#4F3829] rounded-lg p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[#E5D5C5]">슬롯 레버</h2>
                <span className="font-pixel-en text-[9px] text-[#FACC15]">
                  {gold >= SPIN_COST ? `1 SPIN = ${SPIN_COST}G` : "외상 스핀 0G"}
                </span>
              </div>

              {/* 동전 투입구 (INSERT COIN) */}
              <div className="bg-[#1C120D] border-2 border-[#4E3929] rounded-md px-3 py-2.5 flex items-center justify-between relative overflow-visible">
                <div>
                  <div className="font-pixel-en text-[9px] text-[#FACC15]">
                    INSERT COIN
                  </div>
                  <div className="text-xs text-[#C8B6A6] mt-0.5">
                    동전 투입구 ({gold >= SPIN_COST ? `-${SPIN_COST}G` : "외상 0G"})
                  </div>
                </div>

                {/* 픽셀 골드 코인 + 세로 투입구 슬롯 + 스파클 파티클 */}
                <div className="flex items-center gap-2 relative">
                  {/* 픽셀 골드 코인 */}
                  <div
                    className={`w-7 h-7 rounded-full bg-[#FACC15] border-2 border-[#854D0E] shadow-[inset_-2px_-2px_0_#CA8A04,0_2px_0_#000] flex items-center justify-center font-pixel-en text-[9px] text-[#713F12] font-bold ${
                      coinAnimating ? "animate-coin-insert" : ""
                    }`}
                  >
                    G
                  </div>

                  {/* 세로 동전 투입구 */}
                  <div className="relative w-3.5 h-10 bg-[#0B0604] border-2 border-[#CA8A04] rounded-sm flex items-center justify-center shadow-[inset_0_0_6px_#000]">
                    <div className="w-1 h-7 bg-[#1A110C] rounded-full" />

                    {/* 하얀색 픽셀 반짝이 가루 8개 */}
                    {showSparkles &&
                      SPARKLE_OFFSETS.map((sp, i) => (
                        <span
                          key={i}
                          style={
                            {
                              "--sx": sp.sx,
                              "--sy": sp.sy,
                            } as React.CSSProperties
                          }
                          className="absolute w-1.5 h-1.5 bg-white shadow-[0_0_4px_#fff] animate-pixel-sparkle pointer-events-none"
                        />
                      ))}
                  </div>
                </div>
              </div>

              {/* 거대한 빨간색 SPIN 버튼 */}
              <button
                type="button"
                disabled={isBusy || spinsLeft <= 0 || phase !== "idle"}
                onClick={() => void handleSpin()}
                className={`w-full py-5 rounded-lg border-2 border-[#FCA5A5] border-b-[7px] border-b-[#991B1B] flex flex-col items-center justify-center gap-1 transition-all select-none ${
                  isBusy || spinsLeft <= 0 || phase !== "idle"
                    ? "bg-[#7F1D1D] opacity-60 cursor-not-allowed translate-y-[2px] border-b-[4px]"
                    : "bg-[#EF4444] hover:bg-[#F87171] cursor-pointer shadow-[0_6px_0_#450A0A] active:translate-y-[5px] active:border-b-2 active:shadow-[0_1px_0_#450A0A]"
                }`}
              >
                <span className="font-pixel-en text-2xl text-white tracking-widest drop-shadow-[2px_2px_0_#7F1D1D]">
                  SPIN
                </span>
                <span className="text-xs text-[#FEE2E2]">
                  {isBusy ? "(진행 중...)" : "(스핀)"}
                </span>
              </button>

              {/* 직전 획득 박스 */}
              <div className="bg-[#1C120D] border-2 border-[#4E3929] rounded-md px-3 py-2 flex items-center justify-between">
                <span className="text-xs text-[#C8B6A6]">직전 획득</span>
                <span className="font-pixel-en text-sm text-[#FACC15]">
                  +{lastWin}G
                </span>
              </div>
            </section>

            {/* 노란색 포스트잇 (주인장 메모) */}
            <section className="bg-[#FDE047] text-[#1A110C] p-3.5 rounded-sm shadow-[4px_6px_0_rgba(0,0,0,0.45)] -rotate-1 border-t-4 border-[#FEF08A] flex-1 flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-[#CA8A04]/40 pb-1.5 mb-2">
                <span className="text-xs font-bold">📌 주인장 메모</span>
                <span className="text-[10px] text-[#854D0E]">STAGE {currentStage.stage}</span>
              </div>
              <p className="text-sm font-bold leading-relaxed break-keep">
                {`\"미션: ${currentStage.totalSpins}번 안에 ${currentStage.debt}G 채우시오 -주인장\"`}
              </p>
              <div className="text-[11px] text-[#854D0E] mt-2 text-right">
                ※ {SPIN_COST}G 미만일 땐 외상 스핀 가능
              </div>
            </section>
          </aside>
        </div>
      </div>

      {/* 스테이지 클리어 모달 */}
      {phase === "stage_clear" && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0B3B24] border-4 border-[#FACC15] rounded-lg max-w-md w-full p-6 shadow-[0_12px_0_#051F13] text-center">
            <div className="font-pixel-en text-xl text-[#FACC15] mb-2">
              STAGE {currentStage.stage} CLEAR!
            </div>
            <p className="text-sm text-[#D1FAE5] mb-4">
              목표 상환 금액{" "}
              <span className="font-pixel-en text-[#FACC15]">
                {currentStage.debt}G
              </span>
              를 성공적으로 갚았습니다!
            </p>
            <div className="bg-[#134E32] border border-[#2E7D52] rounded p-3 mb-5 text-sm">
              남은 이월 골드:{" "}
              <span className="font-pixel-en text-[#FACC15]">{gold}G</span>
            </div>
            <button
              type="button"
              onClick={handleNextStage}
              className="w-full bg-[#FACC15] hover:bg-[#FDE047] text-[#1A110C] font-bold py-3 rounded border-b-4 border-[#CA8A04] cursor-pointer active:translate-y-0.5"
            >
              다음 스테이지로 (STAGE {currentStage.stage + 1}/{STAGES.length})
            </button>
          </div>
        </div>
      )}

      {/* 최종 클리어 모달 */}
      {phase === "victory" && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-[#0B3B24] border-4 border-[#FACC15] rounded-lg max-w-md w-full p-6 shadow-[0_12px_0_#051F13] text-center">
            <div className="font-pixel-en text-2xl text-[#FACC15] mb-2">
              ALL DEBT PAID!
            </div>
            <p className="text-base text-white mb-2">
              축하합니다! 모든 도박 빚을 갚고 자유를 되찾았습니다!
            </p>
            <p className="text-sm text-[#A7F3D0] mb-5">
              최종 잔여 골드:{" "}
              <span className="font-pixel-en text-[#FACC15]">{gold}G</span>
            </p>
            <button
              type="button"
              onClick={handleRestart}
              className="w-full bg-[#FACC15] hover:bg-[#FDE047] text-[#1A110C] font-bold py-3 rounded border-b-4 border-[#CA8A04] cursor-pointer flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>처음부터 다시하기</span>
            </button>
          </div>
        </div>
      )}

      {/* 게임 오버 모달 */}
      {phase === "game_over" && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-[#2A1C15] border-4 border-[#EF4444] rounded-lg max-w-md w-full p-6 shadow-[0_12px_0_#0D0805] text-center">
            <div className="font-pixel-en text-xl text-[#EF4444] mb-3">
              GAME OVER
            </div>
            <p className="text-base font-bold text-white mb-2">
              &quot;빚 상환 실패! 탈락입니다 -주인장&quot;
            </p>
            <p className="text-sm text-[#C8B6A6] mb-5">
              보유 골드 {gold}G / 목표 금액 {currentStage.debt}G
            </p>
            <button
              type="button"
              onClick={handleRestart}
              className="w-full bg-[#EF4444] hover:bg-[#F87171] text-white font-bold py-3 rounded border-b-4 border-[#991B1B] cursor-pointer flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>다시 도전하기</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
