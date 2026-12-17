"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Castle,
  Crown,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { GACHA_COST } from "@/lib/game-types";
import {
  CAPSULE_META,
  CapsuleColorType,
  MAX_RELIC_SLOTS,
  MYTHIC_PITY_INTERVAL,
  RELIC_DEFINITIONS,
  RELIC_MAP,
  RelicDefinition,
  RelicId,
  hasRoyalFlush,
  pickRelicForCapsule,
  rollCapsuleColorType,
} from "@/lib/relics";
import { soundManager } from "@/lib/sound-manager";
import { INSIDE_GACHA_LINES, ReaperDialogueOverlay } from "./ReaperTutorial";

interface CapsuleBody {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  angularVel: number;
  colorType: CapsuleColorType;
  state: "FREE" | "GRABBED" | "DROPPING_OUT" | "OPENED";
}

type ClawState =
  | "IDLE"
  | "INSERT_COIN"
  | "DESCENDING"
  | "GRABBING"
  | "ASCENDING"
  | "MOVING_TO_OUT"
  | "DROPPING"
  | "OPENING";

interface GachaResult {
  colorType: CapsuleColorType;
  kind: "gold" | "relic_equipped" | "relic_duplicate" | "relic_full";
  goldBonus?: number;
  relic?: RelicDefinition;
}

interface GachaRoomProps {
  gold: number;
  relics: RelicId[];
  gachaPullCount: number;
  muted: boolean;
  showTutorialTalk?: boolean;
  onFinishTutorialTalk?: () => void;
  onExit: () => void;
  onSpendGold: (amount: number) => void;
  onAddGold: (amount: number) => void;
  onEquipRelic: (id: RelicId) => void;
  onReplaceRelic: (oldIndex: number, newId: RelicId) => void;
  onDiscardRelic: (index: number) => void;
  onIncrementPullCount: () => void;
  onRoyalFlushTriggered: () => void;
}

const CANVAS_W = 560;
const CANVAS_H = 380;
const OUT_BOX = { x: 16, y: 288, w: 88, h: 86 };
const CAPSULE_RADIUS = 20;
const CLAW_MIN_X = 62;
const CLAW_MAX_X = CANVAS_W - 46;
const CLAW_TOP_Y = 66;

const SPARKLE_OFFSETS = [
  { sx: "-20px", sy: "-18px" },
  { sx: "18px", sy: "-20px" },
  { sx: "-24px", sy: "0px" },
  { sx: "24px", sy: "2px" },
  { sx: "-18px", sy: "18px" },
  { sx: "20px", sy: "16px" },
];

function randomCapsuleVisualColor(): CapsuleColorType {
  const r = Math.random() * 100;
  if (r < 32) return "common";
  if (r < 58) return "rare";
  if (r < 78) return "trump";
  if (r < 90) return "mythic";
  return "gold";
}

function createInitialCapsules(count: number, startId: number): CapsuleBody[] {
  const list: CapsuleBody[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % 7;
    const row = Math.floor(i / 7);
    list.push({
      id: startId + i,
      x: 135 + col * 58 + (Math.random() * 14 - 7),
      y: -30 - row * 50 - Math.random() * 30,
      vx: Math.random() * 40 - 20,
      vy: Math.random() * 30,
      r: CAPSULE_RADIUS,
      angle: Math.random() * Math.PI * 2,
      angularVel: Math.random() * 3 - 1.5,
      colorType: randomCapsuleVisualColor(),
      state: "FREE",
    });
  }
  return list;
}

export function GachaRoom({
  gold,
  relics,
  gachaPullCount,
  muted,
  showTutorialTalk = false,
  onFinishTutorialTalk,
  onExit,
  onSpendGold,
  onAddGold,
  onEquipRelic,
  onReplaceRelic,
  onDiscardRelic,
  onIncrementPullCount,
  onRoyalFlushTriggered,
}: GachaRoomProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const capsulesRef = useRef<CapsuleBody[]>(createInitialCapsules(28, 1));
  const nextCapsuleIdRef = useRef(29);

  // 크레인 물리 상태 Ref (60fps 애니메이션 루프용)
  const clawRef = useRef({
    x: CANVAS_W / 2,
    y: CLAW_TOP_Y,
    targetX: CANVAS_W / 2,
    openAmount: 0.35, // 0(닫힘) ~ 1(열림)
    grabbedId: null as number | null,
    state: "IDLE" as ClawState,
    stateTimer: 0,
    moveDir: 0, // -1, 0, 1
  });

  const [clawStateUI, setClawStateUI] = useState<ClawState>("IDLE");
  const [coinAnim, setCoinAnim] = useState(false);
  const [showSparkles, setShowSparkles] = useState(false);
  const [shakeGrabBtn, setShakeGrabBtn] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // 모달 상태
  const [showMythicModal, setShowMythicModal] = useState(false);
  const [showRelicDexModal, setShowRelicDexModal] = useState(false);
  const [gachaResult, setGachaResult] = useState<GachaResult | null>(null);
  const [showRoyalFlushModal, setShowRoyalFlushModal] = useState(false);

  // 최신 props를 애니메이션 루프에서 참조하기 위한 Refs
  const gachaPullCountRef = useRef(gachaPullCount);
  const relicsRef = useRef(relics);
  useEffect(() => {
    gachaPullCountRef.current = gachaPullCount;
  }, [gachaPullCount]);
  useEffect(() => {
    relicsRef.current = relics;
  }, [relics]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  // 캡슐 뽑기방 배경음악 (tatamusic-game-game-music-599001.mp3) 재생 및 정리
  useEffect(() => {
    const audio = new Audio("/tatamusic-game-game-music-599001.mp3");
    audio.loop = true;
    audio.volume = 0.12;
    audio.muted = muted;
    bgmRef.current = audio;

    void audio.play().catch(() => {
      // 브라우저 자동재생 정책으로 차단된 경우 첫 클릭 시 재생
    });

    const resumeOnInteract = () => {
      if (bgmRef.current && bgmRef.current.paused) {
        void bgmRef.current.play().catch(() => {});
      }
    };
    window.addEventListener("pointerdown", resumeOnInteract, { once: true });

    return () => {
      window.removeEventListener("pointerdown", resumeOnInteract);
      audio.pause();
      audio.currentTime = 0;
      bgmRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (bgmRef.current) {
      bgmRef.current.muted = muted;
      if (showTutorialTalk) {
        bgmRef.current.pause();
      } else {
        void bgmRef.current.play().catch(() => {});
      }
    }
  }, [muted, showTutorialTalk]);

  // 키보드 좌우 화살표 연동
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (clawRef.current.state !== "IDLE") return;
      if (e.key === "ArrowLeft") {
        clawRef.current.moveDir = -1;
      } else if (e.key === "ArrowRight") {
        clawRef.current.moveDir = 1;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && clawRef.current.moveDir === -1) {
        clawRef.current.moveDir = 0;
      } else if (e.key === "ArrowRight" && clawRef.current.moveDir === 1) {
        clawRef.current.moveDir = 0;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  // 캡슐 결과 처리 콜백
  const handleCapsuleOpened = useCallback(
    (capsuleColor: CapsuleColorType) => {
      // 실제 보상 색상 결정 (10회 천장 보정 반영)
      const rolledColor = rollCapsuleColorType(gachaPullCountRef.current);
      // 시각적 색상과 실제 보상이 자연스럽게 일치하도록 보정 (천장이 아닐 땐 잡은 캡슐 색상 우선)
      const finalColor =
        (gachaPullCountRef.current + 1) % MYTHIC_PITY_INTERVAL === 0
          ? "mythic"
          : capsuleColor || rolledColor;

      onIncrementPullCount();

      if (finalColor === "gold") {
        onAddGold(100);
        soundManager.playGachaOpen(true);
        setGachaResult({
          colorType: "gold",
          kind: "gold",
          goldBonus: 100,
        });
        return;
      }

      const picked = pickRelicForCapsule(finalColor, relicsRef.current);
      if (relicsRef.current.includes(picked.id)) {
        onAddGold(10);
        soundManager.playGachaOpen(false);
        setGachaResult({
          colorType: finalColor,
          kind: "relic_duplicate",
          goldBonus: 10,
          relic: picked,
        });
        return;
      }

      if (relicsRef.current.length < MAX_RELIC_SLOTS) {
        const nextRelics = [...relicsRef.current, picked.id];
        onEquipRelic(picked.id);
        soundManager.playGachaOpen(finalColor === "mythic");
        setGachaResult({
          colorType: finalColor,
          kind: "relic_equipped",
          relic: picked,
        });

        if (hasRoyalFlush(nextRelics)) {
          setTimeout(() => {
            soundManager.playRoyalFlush();
            onRoyalFlushTriggered();
            setShowRoyalFlushModal(true);
          }, 420);
        }
        return;
      }

      // 3칸 가득 참 -> 교체 모달 표시
      soundManager.playGachaOpen(finalColor === "mythic");
      setGachaResult({
        colorType: finalColor,
        kind: "relic_full",
        relic: picked,
      });
    },
    [
      onAddGold,
      onEquipRelic,
      onIncrementPullCount,
      onRoyalFlushTriggered,
    ]
  );

  // 2D Canvas 물리 & 크레인 애니메이션 루프
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frameId = 0;
    let lastTime = performance.now();
    let lastMoveSoundTime = 0;
    let lastUfoSoundTime = 0;

    const step = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      const claw = clawRef.current;
      const capsules = capsulesRef.current;

      // 1. 크레인 상태 머신 업데이트
      if (claw.state === "IDLE") {
        if (claw.moveDir !== 0 && now - lastMoveSoundTime > 75) {
          soundManager.playClawMoveBuzz();
          lastMoveSoundTime = now;
        }
        claw.x += claw.moveDir * 210 * dt;
        claw.x = Math.max(CLAW_MIN_X, Math.min(CLAW_MAX_X, claw.x));
        claw.openAmount += (0.35 - claw.openAmount) * 0.15;
      } else if (claw.state === "DESCENDING") {
        if (now - lastUfoSoundTime > 220) {
          soundManager.playCraneUfoPulse();
          lastUfoSoundTime = now;
        }
        claw.openAmount += (0.92 - claw.openAmount) * 0.18;
        claw.y += 230 * dt;

        // 내려가는 범위에서 가장 가까운 FREE 캡슐 찾기
        const freeCaps = capsules.filter((c) => c.state === "FREE");
        let hitCap: CapsuleBody | null = null;
        let minDist = Infinity;
        for (const c of freeCaps) {
          const dx = c.x - claw.x;
          const dy = c.y - (claw.y + 22);
          const d = Math.hypot(dx, dy);
          if (d < c.r + 16 && d < minDist) {
            minDist = d;
            hitCap = c;
          }
        }

        if (hitCap || claw.y >= CANVAS_H - 58) {
          // 헛손질 방지: 가장 가까운 캡슐로 살짝 스냅해 확보
          if (!hitCap && freeCaps.length > 0) {
            let best = freeCaps[0];
            let bestD = Infinity;
            for (const c of freeCaps) {
              const d = Math.hypot(c.x - claw.x, c.y - claw.y);
              if (d < bestD) {
                bestD = d;
                best = c;
              }
            }
            hitCap = best;
            claw.x = hitCap.x;
          }

          if (hitCap) {
            hitCap.state = "GRABBED";
            hitCap.vx = 0;
            hitCap.vy = 0;
            claw.grabbedId = hitCap.id;
          }
          claw.state = "GRABBING";
          claw.stateTimer = 0;
          setClawStateUI("GRABBING");
          soundManager.playClawGrab();
        }
      } else if (claw.state === "GRABBING") {
        claw.openAmount += (0.12 - claw.openAmount) * 0.25;
        claw.stateTimer += dt;
        if (claw.stateTimer >= 0.28) {
          claw.state = "ASCENDING";
          setClawStateUI("ASCENDING");
        }
      } else if (claw.state === "ASCENDING") {
        claw.y -= 210 * dt;
        if (claw.y <= CLAW_TOP_Y) {
          claw.y = CLAW_TOP_Y;
          claw.state = "MOVING_TO_OUT";
          claw.targetX = OUT_BOX.x + OUT_BOX.w / 2;
          setClawStateUI("MOVING_TO_OUT");
        }
      } else if (claw.state === "MOVING_TO_OUT") {
        const dx = claw.targetX - claw.x;
        if (Math.abs(dx) <= 4) {
          claw.x = claw.targetX;
          claw.state = "DROPPING";
          claw.stateTimer = 0;
          setClawStateUI("DROPPING");

          if (claw.grabbedId !== null) {
            const cap = capsules.find((c) => c.id === claw.grabbedId);
            if (cap) {
              cap.state = "DROPPING_OUT";
              cap.vx = 0;
              cap.vy = 40;
            }
          }
        } else {
          claw.x += Math.sign(dx) * 195 * dt;
        }
      } else if (claw.state === "DROPPING") {
        claw.openAmount += (0.95 - claw.openAmount) * 0.25;
        claw.stateTimer += dt;
        const cap = capsules.find((c) => c.id === claw.grabbedId);
        if (cap && cap.y >= OUT_BOX.y + OUT_BOX.h - cap.r - 8 && claw.stateTimer > 0.55) {
          const openedColor = cap.colorType;
          cap.state = "OPENED";
          claw.grabbedId = null;
          claw.state = "OPENING";
          setClawStateUI("OPENING");
          handleCapsuleOpened(openedColor);
        }
      }

      // 잡힌 캡슐 위치 동기화
      if (claw.grabbedId !== null) {
        const grabbed = capsules.find((c) => c.id === claw.grabbedId);
        if (grabbed && grabbed.state === "GRABBED") {
          grabbed.x = claw.x;
          grabbed.y = claw.y + 28;
          grabbed.angle += (0 - grabbed.angle) * 0.1;
        }
      }

      // 2. 2D 원형 강체 물리 업데이트
      const gravity = 820;
      const damping = 0.992;

      for (const c of capsules) {
        if (c.state === "FREE" || c.state === "DROPPING_OUT") {
          c.vy += gravity * dt;
          c.vx *= damping;
          c.vy *= damping;
          c.x += c.vx * dt;
          c.y += c.vy * dt;

          // 수평 속도를 각속도에 반영해 데굴데굴 구르기
          c.angularVel = c.angularVel * 0.94 + (c.vx / c.r) * 0.06;
          c.angle += c.angularVel * dt;
        }
      }

      // 4회 충돌 해소 반복 (안정적 쌓기)
      for (let iter = 0; iter < 4; iter++) {
        // 벽 / 바닥 / OUT 박스 경계 충돌
        for (const c of capsules) {
          if (c.state === "FREE") {
            // 좌우 벽
            if (c.x - c.r < 12) {
              c.x = 12 + c.r;
              c.vx = Math.abs(c.vx) * 0.35;
            } else if (c.x + c.r > CANVAS_W - 12) {
              c.x = CANVAS_W - 12 - c.r;
              c.vx = -Math.abs(c.vx) * 0.35;
            }

            // 바닥
            if (c.y + c.r > CANVAS_H - 8) {
              if (iter === 0 && Math.abs(c.vy) > 95) {
                soundManager.playCapsuleClack(Math.min(1, Math.abs(c.vy) / 380));
              }
              c.y = CANVAS_H - 8 - c.r;
              c.vy = -Math.abs(c.vy) * 0.28;
              c.vx *= 0.88;
              c.angularVel = c.vx / c.r;
            }

            // OUT 배출구 상단/우측 벽 보호 (FREE 캡슐이 OUT 안으로 굴러 들어가지 않게)
            if (
              c.x - c.r < OUT_BOX.x + OUT_BOX.w + 4 &&
              c.y + c.r > OUT_BOX.y
            ) {
              const overlapTop = c.y + c.r - OUT_BOX.y;
              const overlapRight = OUT_BOX.x + OUT_BOX.w + 4 - (c.x - c.r);
              if (overlapTop < overlapRight) {
                c.y = OUT_BOX.y - c.r;
                c.vy = -Math.abs(c.vy) * 0.25;
                c.vx += 45 * dt; // 오른쪽으로 살짝 굴러 떨어지도록 유도
              } else {
                c.x = OUT_BOX.x + OUT_BOX.w + 4 + c.r;
                c.vx = Math.abs(c.vx) * 0.35;
              }
            }
          } else if (c.state === "DROPPING_OUT") {
            // OUT 박스 내부 바닥/벽 충돌
            if (c.y + c.r > OUT_BOX.y + OUT_BOX.h - 4) {
              if (iter === 0 && Math.abs(c.vy) > 95) {
                soundManager.playCapsuleClack(Math.min(1, Math.abs(c.vy) / 350));
              }
              c.y = OUT_BOX.y + OUT_BOX.h - 4 - c.r;
              c.vy = -Math.abs(c.vy) * 0.42;
            }
            if (c.x - c.r < OUT_BOX.x + 4) {
              c.x = OUT_BOX.x + 4 + c.r;
              c.vx = Math.abs(c.vx) * 0.3;
            } else if (c.x + c.r > OUT_BOX.x + OUT_BOX.w - 4) {
              c.x = OUT_BOX.x + OUT_BOX.w - 4 - c.r;
              c.vx = -Math.abs(c.vx) * 0.3;
            }
          }
        }

        // 원-원 충돌 해소 (FREE 캡슐끼리)
        for (let i = 0; i < capsules.length; i++) {
          const a = capsules[i];
          if (a.state !== "FREE") continue;
          for (let j = i + 1; j < capsules.length; j++) {
            const b = capsules[j];
            if (b.state !== "FREE") continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            const minDist = a.r + b.r;

            if (dist > 0.0001 && dist < minDist) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) * 0.5;

              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;

              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const velAlongNormal = rvx * nx + rvy * ny;

              if (velAlongNormal < 0) {
                if (iter === 0 && Math.abs(velAlongNormal) > 85) {
                  soundManager.playCapsuleClack(
                    Math.min(1, Math.abs(velAlongNormal) / 340)
                  );
                }
                const restitution = 0.25;
                const jImpulse = (-(1 + restitution) * velAlongNormal) * 0.5;
                a.vx -= jImpulse * nx;
                a.vy -= jImpulse * ny;
                b.vx += jImpulse * nx;
                b.vy += jImpulse * ny;

                // 접선 속도 -> 마찰 및 구르기 회전 반영
                const tx = -ny;
                const ty = nx;
                const vt = rvx * tx + rvy * ty;
                const friction = 0.14;
                a.vx += vt * friction * tx;
                a.vy += vt * friction * ty;
                b.vx -= vt * friction * tx;
                b.vy -= vt * friction * ty;

                a.angularVel += (vt / a.r) * 0.25;
                b.angularVel -= (vt / b.r) * 0.25;
              }
            }
          }
        }
      }

      // 남은 FREE 캡슐 10개 이하이면 위에서 자동 리필
      const remainingFree = capsules.filter((c) => c.state === "FREE").length;
      if (remainingFree <= 10) {
        const refill = createInitialCapsules(18, nextCapsuleIdRef.current);
        nextCapsuleIdRef.current += 18;
        capsulesRef.current = [
          ...capsules.filter((c) => c.state !== "OPENED"),
          ...refill,
        ];
      }

      // 3. Canvas 렌더링
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      // 배경 딥 블루
      ctx.fillStyle = "#15387A";
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // 미세 픽셀 격자
      ctx.strokeStyle = "rgba(255,255,255,0.035)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx < CANVAS_W; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, CANVAS_H);
        ctx.stroke();
      }
      for (let gy = 0; gy < CANVAS_H; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(CANVAS_W, gy);
        ctx.stroke();
      }

      // 상단 좌/우 노란 조명 바
      ctx.fillStyle = "#FACC15";
      ctx.shadowColor = "#FACC15";
      ctx.shadowBlur = 10;
      ctx.fillRect(22, 14, 72, 12);
      ctx.fillRect(CANVAS_W - 94, 14, 72, 12);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#1A110C";
      ctx.lineWidth = 2;
      ctx.strokeRect(22, 14, 72, 12);
      ctx.strokeRect(CANVAS_W - 94, 14, 72, 12);

      // OUT 배출구 박스
      ctx.save();
      ctx.fillStyle = "rgba(34, 211, 238, 0.14)";
      ctx.strokeStyle = "#22D3EE";
      ctx.lineWidth = 3;
      ctx.shadowColor = "#22D3EE";
      ctx.shadowBlur = 12;
      ctx.fillRect(OUT_BOX.x, OUT_BOX.y, OUT_BOX.w, OUT_BOX.h);
      ctx.strokeRect(OUT_BOX.x, OUT_BOX.y, OUT_BOX.w, OUT_BOX.h);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#E0F2FE";
      ctx.font = 'bold 13px "Press Start 2P", monospace';
      ctx.textAlign = "center";
      ctx.fillText("OUT", OUT_BOX.x + OUT_BOX.w / 2, OUT_BOX.y + 46);
      ctx.restore();

      // 투톤 캡슐 그리기
      for (const c of capsulesRef.current) {
        if (c.state === "OPENED") continue;
        const meta = CAPSULE_META[c.colorType];

        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angle);

        // 아랫면 흰색 반원
        ctx.beginPath();
        ctx.arc(0, 0, c.r, 0, Math.PI, false);
        ctx.closePath();
        ctx.fillStyle = "#F8FAFC";
        ctx.fill();

        // 윗면 컬러 반원
        ctx.beginPath();
        ctx.arc(0, 0, c.r, Math.PI, 0, false);
        ctx.closePath();
        ctx.fillStyle = meta.topColor;
        ctx.fill();

        // 하이라이트 반짝임
        ctx.beginPath();
        ctx.arc(-c.r * 0.35, -c.r * 0.38, c.r * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = meta.highlightColor;
        ctx.fill();

        // 중앙 분할선 + 검은 픽셀 외곽선
        ctx.beginPath();
        ctx.moveTo(-c.r, 0);
        ctx.lineTo(c.r, 0);
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, c.r, 0, Math.PI * 2);
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.restore();
      }

      // 크레인 헤드 + 은색 봉 + 집게 그리기
      ctx.save();
      // 상단 노란 헤드
      ctx.fillStyle = "#FACC15";
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 2.5;
      ctx.fillRect(claw.x - 22, 6, 44, 22);
      ctx.strokeRect(claw.x - 22, 6, 44, 22);
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      ctx.moveTo(claw.x - 5, 14);
      ctx.lineTo(claw.x + 5, 14);
      ctx.lineTo(claw.x, 21);
      ctx.closePath();
      ctx.fill();

      // 은색 금속 케이블 봉
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(claw.x - 3, 28, 6, claw.y - 28);
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 2;
      ctx.strokeRect(claw.x - 3, 28, 6, claw.y - 28);

      // 집게 연결부
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(claw.x - 9, claw.y - 6, 18, 10);
      ctx.strokeRect(claw.x - 9, claw.y - 6, 18, 10);

      // 좌/우 픽셀 집게 발
      const spread = 8 + claw.openAmount * 18;
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      // 왼쪽 발
      ctx.beginPath();
      ctx.moveTo(claw.x - 6, claw.y + 4);
      ctx.lineTo(claw.x - spread, claw.y + 20);
      ctx.lineTo(claw.x - spread * 0.45, claw.y + 34);
      ctx.stroke();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 3;
      ctx.stroke();

      // 오른쪽 발
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(claw.x + 6, claw.y + 4);
      ctx.lineTo(claw.x + spread, claw.y + 20);
      ctx.lineTo(claw.x + spread * 0.45, claw.y + 34);
      ctx.stroke();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [handleCapsuleOpened]);

  const handleGrab = useCallback(() => {
    if (clawRef.current.state !== "IDLE") return;

    if (gold < GACHA_COST) {
      soundManager.playErrorBuzz();
      setShakeGrabBtn(true);
      showToast(`골드가 부족합니다! (${GACHA_COST}G 필요)`);
      setTimeout(() => setShakeGrabBtn(false), 400);
      return;
    }

    soundManager.playButtonPop();
    onSpendGold(GACHA_COST);
    clawRef.current.state = "INSERT_COIN";
    setClawStateUI("INSERT_COIN");
    setCoinAnim(true);
    setTimeout(() => soundManager.playCoinInsert(), 70);

    setTimeout(() => setShowSparkles(true), 180);
    setTimeout(() => {
      setCoinAnim(false);
      setShowSparkles(false);
      clawRef.current.state = "DESCENDING";
      setClawStateUI("DESCENDING");
    }, 380);
  }, [gold, onSpendGold, showToast]);

  // 스페이스바로 뽑기 실행
  useEffect(() => {
    const onSpaceKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      if (e.repeat) return;
      if (
        showTutorialTalk ||
        showMythicModal ||
        showRelicDexModal ||
        gachaResult ||
        showRoyalFlushModal
      ) {
        return;
      }
      e.preventDefault();
      handleGrab();
    };
    window.addEventListener("keydown", onSpaceKeyDown);
    return () => window.removeEventListener("keydown", onSpaceKeyDown);
  }, [
    handleGrab,
    showTutorialTalk,
    showMythicModal,
    showRelicDexModal,
    gachaResult,
    showRoyalFlushModal,
  ]);

  const resetClawToIdle = () => {
    clawRef.current.y = CLAW_TOP_Y;
    clawRef.current.state = "IDLE";
    setClawStateUI("IDLE");
    setGachaResult(null);
  };

  const isRoyalFlush = hasRoyalFlush(relics);
  const pullsToPity = MYTHIC_PITY_INTERVAL - (gachaPullCount % MYTHIC_PITY_INTERVAL);

  return (
    <div className="min-h-screen w-full bg-[#1B1536] flex items-center justify-center p-3 sm:p-5 select-none">
      {showTutorialTalk && (
        <ReaperDialogueOverlay
          lines={INSIDE_GACHA_LINES}
          onComplete={() => onFinishTutorialTalk?.()}
        />
      )}
      {/* 메인 퍼플 아케이드 기기 프레임 */}
      <div className="w-full max-w-[920px] bg-[#4A2470] border-4 border-[#8B5CF6] rounded-xl p-3 sm:p-4 shadow-[0_14px_0_#110B29,0_22px_44px_rgba(0,0,0,0.75)] relative">
        {/* 상단 헤더 바 (5개 버튼) */}
        <header className="grid grid-cols-5 gap-2 mb-3">
          <button
            type="button"
            disabled={clawStateUI !== "IDLE"}
            onClick={onExit}
            className="bg-[#3B1B5C] hover:bg-[#522880] disabled:opacity-50 border-2 border-[#7C3AED] text-white rounded px-2 py-2 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer active:translate-y-0.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>나가기</span>
          </button>

          <div className="bg-[#3B1B5C] border-2 border-[#7C3AED] text-[#FACC15] rounded px-2 py-2 flex flex-col items-center justify-center leading-tight">
            <span className="font-pixel-en text-xs">X1</span>
            <span className="text-[10px] text-[#DDD6FE]">1회 뽑기</span>
          </div>

          <button
            type="button"
            onClick={() => setShowMythicModal(true)}
            className="bg-[#3B1B5C] hover:bg-[#522880] border-2 border-[#7C3AED] text-white rounded px-2 py-2 text-xs font-bold cursor-pointer active:translate-y-0.5"
          >
            신화 캡슐
          </button>

          <div className="bg-[#3B1B5C] border-2 border-[#FACC15] text-[#FACC15] rounded px-2 py-2 text-xs font-bold flex items-center justify-center shadow-[0_0_10px_rgba(250,204,21,0.3)]">
            골드 뽑기
          </div>

          <button
            type="button"
            onClick={() => setShowRelicDexModal(true)}
            className="bg-[#3B1B5C] hover:bg-[#522880] border-2 border-[#7C3AED] text-white rounded px-2 py-2 text-xs font-bold cursor-pointer active:translate-y-0.5"
          >
            유물 ({relics.length}/{MAX_RELIC_SLOTS})
          </button>
        </header>

        {/* 본문: 좌측 기둥 + 중앙 유리 뽑기 공간 + 우측 기둥 */}
        <div className="grid grid-cols-[44px_1fr_44px] sm:grid-cols-[64px_1fr_64px] gap-2.5 items-stretch">
          {/* 좌측 기둥 (격자 패턴 + 노란 램프 + 픽셀 성 배지) */}
          <div
            className="bg-[#2D1448] border-2 border-[#6D28D9] rounded flex flex-col items-center py-3 justify-between"
            style={{
              backgroundImage:
                "linear-gradient(rgba(139,92,246,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(139,92,246,0.16) 1px, transparent 1px)",
              backgroundSize: "12px 12px",
            }}
          >
            <div className="w-8 sm:w-10 h-3 bg-[#FACC15] border border-[#1A110C] rounded-sm shadow-[0_0_10px_#FACC15]" />
            <div className="w-9 sm:w-11 h-16 bg-[#4C1D95] border-2 border-[#FACC15] rounded flex items-center justify-center shadow-[0_0_10px_rgba(250,204,21,0.35)]">
              <Castle className="w-5 h-5 text-[#FACC15]" />
            </div>
            <div className="w-6 h-2 bg-[#6D28D9] rounded-full opacity-60" />
          </div>

          {/* 중앙 유리 뽑기 공간 */}
          <div className="relative bg-[#15387A] border-4 border-[#2E1065] rounded overflow-hidden shadow-[inset_0_0_24px_rgba(0,0,0,0.65)]">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="w-full h-auto block"
            />

            {/* 토스트 알림 */}
            {toastMsg && (
              <div className="absolute top-12 left-1/2 -translate-x-1/2 bg-[#EF4444] text-white border-2 border-[#FCA5A5] px-4 py-1.5 rounded text-xs font-bold shadow-[0_4px_0_#7F1D1D] z-20 animate-bounce">
                {toastMsg}
              </div>
            )}
          </div>

          {/* 우측 기둥 (격자 패턴 + 시안 네온 튜브 조명) */}
          <div
            className="bg-[#2D1448] border-2 border-[#6D28D9] rounded flex items-center justify-center py-6"
            style={{
              backgroundImage:
                "linear-gradient(rgba(139,92,246,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(139,92,246,0.16) 1px, transparent 1px)",
              backgroundSize: "12px 12px",
            }}
          >
            <div className="w-2.5 h-full max-h-[260px] bg-[#22D3EE] rounded-full border border-[#CFFAFE] shadow-[0_0_16px_#22D3EE,0_0_30px_#06B6D4]" />
          </div>
        </div>

        {/* 하단 컨트롤 패널 */}
        <footer className="mt-3 bg-[#321752] border-2 border-[#6D28D9] rounded-lg p-2.5 sm:p-3 grid grid-cols-1 sm:grid-cols-[175px_1fr_175px_150px] gap-2.5 items-center">
          {/* 좌측: 코인 투입구 (50G 투입) */}
          <div className="bg-[#1F0E36] border-2 border-[#FACC15]/80 rounded px-2.5 py-2 flex items-center justify-between relative">
            <div className="flex items-center gap-2">
              <div
                className={`w-6 h-6 rounded-full bg-[#FACC15] border-2 border-[#854D0E] flex items-center justify-center font-pixel-en text-[8px] text-[#713F12] font-bold ${
                  coinAnim ? "animate-coin-insert" : ""
                }`}
              >
                G
              </div>
              <div>
                <div className="font-pixel-en text-[9px] text-[#FACC15]">
                  INSERT
                </div>
                <div className="text-[11px] text-[#E9D5FF]">
                  {GACHA_COST}G 투입
                </div>
              </div>
            </div>
            <div className="relative w-2.5 h-8 bg-[#0B0614] border border-[#FACC15] rounded-sm flex items-center justify-center">
              <div className="w-0.5 h-5 bg-[#2E1065]" />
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
                    className="absolute w-1.5 h-1.5 bg-white animate-pixel-sparkle pointer-events-none"
                  />
                ))}
            </div>
          </div>

          {/* 중앙 좌측: 빨간 조이스틱 + ← → 이동 버튼 */}
          <div className="bg-[#1F0E36] border-2 border-[#6D28D9] rounded px-3 py-1.5 flex items-center justify-center gap-3">
            {/* 빨간 조이스틱 아이콘 */}
            <div className="flex flex-col items-center">
              <div className="w-4 h-4 rounded-full bg-[#EF4444] border border-[#FCA5A5] shadow-[0_2px_0_#7F1D1D]" />
              <div className="w-1 h-3 bg-[#CBD5E1]" />
            </div>

            <button
              type="button"
              disabled={clawStateUI !== "IDLE"}
              onMouseDown={() => (clawRef.current.moveDir = -1)}
              onMouseUp={() => (clawRef.current.moveDir = 0)}
              onMouseLeave={() => (clawRef.current.moveDir = 0)}
              onTouchStart={() => (clawRef.current.moveDir = -1)}
              onTouchEnd={() => (clawRef.current.moveDir = 0)}
              className="w-10 h-9 bg-[#4C1D95] hover:bg-[#6D28D9] disabled:opacity-50 border-2 border-[#A78BFA] border-b-4 rounded flex items-center justify-center text-white cursor-pointer active:translate-y-0.5"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={clawStateUI !== "IDLE"}
              onMouseDown={() => (clawRef.current.moveDir = 1)}
              onMouseUp={() => (clawRef.current.moveDir = 0)}
              onMouseLeave={() => (clawRef.current.moveDir = 0)}
              onTouchStart={() => (clawRef.current.moveDir = 1)}
              onTouchEnd={() => (clawRef.current.moveDir = 0)}
              className="w-10 h-9 bg-[#4C1D95] hover:bg-[#6D28D9] disabled:opacity-50 border-2 border-[#A78BFA] border-b-4 rounded flex items-center justify-center text-white cursor-pointer active:translate-y-0.5"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* 중앙 우측: 큰 빨간색 GRAB! 뽑기 버튼 */}
          <button
            type="button"
            disabled={clawStateUI !== "IDLE"}
            onClick={handleGrab}
            className={`w-full py-2.5 rounded-lg border-2 border-[#FCA5A5] border-b-[5px] border-b-[#991B1B] bg-[#EF4444] hover:bg-[#F87171] disabled:opacity-60 text-[#FACC15] font-bold flex items-center justify-center gap-1.5 cursor-pointer active:translate-y-[3px] active:border-b-2 shadow-[0_4px_0_#450A0A] ${
              shakeGrabBtn ? "animate-bounce" : ""
            }`}
          >
            <span className="font-pixel-en text-sm">GRAB!</span>
            <span className="text-sm text-white">뽑기</span>
          </button>

          {/* 우측: 보유 골드 & 장착 유물 수 */}
          <div className="bg-[#1F0E36] border-2 border-[#6D28D9] rounded px-3 py-2 flex items-center justify-around">
            <div className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-full bg-[#FACC15] inline-block" />
              <span className="font-pixel-en text-xs text-[#FACC15]">
                {gold}G
              </span>
            </div>
            <div className="w-px h-5 bg-[#6D28D9]" />
            <div className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-full bg-[#38BDF8] inline-block" />
              <span className="font-pixel-en text-xs text-white">
                {relics.length}/{MAX_RELIC_SLOTS}
              </span>
            </div>
          </div>
        </footer>
      </div>

      {/* 1. 신화 캡슐 확률표 & 천장 모달 */}
      {showMythicModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#2D1448] border-4 border-[#A855F7] rounded-lg max-w-md w-full p-5 shadow-[0_10px_0_#110B29]">
            <div className="flex items-center justify-between border-b border-[#6D28D9] pb-2.5 mb-3">
              <h3 className="text-base font-bold text-[#E9D5FF]">
                캡슐 등급 &amp; 신화 천장
              </h3>
              <button
                type="button"
                onClick={() => setShowMythicModal(false)}
                className="text-[#C4B5FD] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#1B0D2E] border border-[#A855F7] rounded p-3 mb-3 text-xs">
              <div className="flex items-center justify-between text-[#E9D5FF] mb-1">
                <span>신화 천장 게이지 (10회마다 확정 보정)</span>
                <span className="font-pixel-en text-[#FACC15]">
                  {gachaPullCount % MYTHIC_PITY_INTERVAL}/{MYTHIC_PITY_INTERVAL}
                </span>
              </div>
              <div className="w-full h-2.5 bg-[#3B1B5C] rounded overflow-hidden">
                <div
                  className="h-full bg-[#A855F7] transition-all"
                  style={{
                    width: `${
                      ((gachaPullCount % MYTHIC_PITY_INTERVAL) /
                        MYTHIC_PITY_INTERVAL) *
                      100
                    }%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-[#C4B5FD] mt-1.5">
                {pullsToPity === 1
                  ? "다음 뽑기는 보라색 신화 캡슐 확정!"
                  : `보라색 신화 천장까지 ${pullsToPity}회 남음`}
              </p>
            </div>

            <ul className="space-y-2 text-xs">
              {(Object.keys(CAPSULE_META) as CapsuleColorType[]).map((key) => {
                const meta = CAPSULE_META[key];
                return (
                  <li
                    key={key}
                    className="flex items-center justify-between bg-[#1F0E36] border border-[#5B21B6] rounded px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-4 h-4 rounded-full border-2 border-black inline-block"
                        style={{ backgroundColor: meta.topColor }}
                      />
                      <div>
                        <div className="font-bold text-white">{meta.label}</div>
                        <div className="text-[10px] text-[#C4B5FD]">
                          {meta.desc}
                        </div>
                      </div>
                    </div>
                    <span className="font-pixel-en text-[#FACC15]">
                      {meta.rate}%
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* 2. 유물 관리 & 12종 도감 모달 */}
      {showRelicDexModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#2D1448] border-4 border-[#38BDF8] rounded-lg max-w-2xl w-full max-h-[88vh] flex flex-col p-5 shadow-[0_10px_0_#110B29]">
            <div className="flex items-center justify-between border-b border-[#6D28D9] pb-2.5 mb-3">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-[#BAE6FD]">
                  유물 관리 ({relics.length}/{MAX_RELIC_SLOTS}) &amp; 12종 도감
                </h3>
                {isRoyalFlush && (
                  <span className="font-pixel-en text-[9px] bg-[#FACC15] text-[#1A110C] px-2 py-0.5 rounded">
                    ROYAL FLUSH x1.5
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowRelicDexModal(false)}
                className="text-[#C4B5FD] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 현재 장착 유물 3칸 */}
            <div className="grid grid-cols-3 gap-2 mb-4">
              {Array.from({ length: MAX_RELIC_SLOTS }).map((_, idx) => {
                const rId = relics[idx];
                const def = rId ? RELIC_MAP[rId] : null;
                return (
                  <div
                    key={idx}
                    className={`rounded border-2 p-2.5 flex flex-col justify-between ${
                      def
                        ? "bg-[#1F0E36] border-[#FACC15]"
                        : "bg-[#170A29] border-dashed border-[#5B21B6]"
                    }`}
                  >
                    {def ? (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-2xl">{def.icon}</span>
                          <button
                            type="button"
                            onClick={() => onDiscardRelic(idx)}
                            title="유물 버리기"
                            className="text-[#EF4444] hover:text-[#FCA5A5] p-1 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="mt-1">
                          <div className="text-xs font-bold text-white">
                            {def.name}
                          </div>
                          <div className="text-[10px] text-[#C4B5FD] leading-tight mt-0.5">
                            {def.shortDesc}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="h-16 flex items-center justify-center text-xs text-[#7C3AED]">
                        빈 슬롯
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 전체 12종 유물 도감 */}
            <div className="overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {RELIC_DEFINITIONS.map((def) => {
                const owned = relics.includes(def.id);
                return (
                  <div
                    key={def.id}
                    className={`rounded border p-2.5 flex items-start gap-2.5 ${
                      owned
                        ? "bg-[#1E3A5F] border-[#FACC15]"
                        : "bg-[#1B0D2E] border-[#4C1D95]"
                    }`}
                  >
                    <span className="text-2xl shrink-0">{def.icon}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white">
                          {def.name}
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#3B1B5C] text-[#DDD6FE]">
                          {def.rarity.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#C4B5FD] leading-snug mt-1">
                        {def.detailDesc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. 캡슐 오픈 결과 모달 */}
      {gachaResult && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#2D1448] border-4 border-[#FACC15] rounded-lg max-w-md w-full p-5 shadow-[0_12px_0_#110B29] text-center">
            <div className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-[#1F0E36] border border-[#8B5CF6] text-[#FACC15] mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{CAPSULE_META[gachaResult.colorType].label}</span>
            </div>

            {gachaResult.kind === "gold" && (
              <>
                <div className="text-5xl mb-2">🪙</div>
                <h3 className="text-xl font-bold text-[#FACC15] mb-1">
                  코인 잭팟! +{gachaResult.goldBonus}G
                </h3>
                <p className="text-xs text-[#DDD6FE] mb-5">
                  보유 골드에 100G가 즉시 추가되었습니다!
                </p>
                <button
                  type="button"
                  onClick={resetClawToIdle}
                  className="w-full bg-[#FACC15] hover:bg-[#FDE047] text-[#1A110C] font-bold py-2.5 rounded border-b-4 border-[#CA8A04] cursor-pointer"
                >
                  확인
                </button>
              </>
            )}

            {gachaResult.kind === "relic_equipped" && gachaResult.relic && (
              <>
                <div className="text-5xl mb-2">{gachaResult.relic.icon}</div>
                <h3 className="text-lg font-bold text-white mb-1">
                  {gachaResult.relic.name} 획득!
                </h3>
                <p className="text-xs text-[#BAE6FD] mb-5 leading-relaxed">
                  {gachaResult.relic.detailDesc}
                </p>
                <button
                  type="button"
                  onClick={resetClawToIdle}
                  className="w-full bg-[#FACC15] hover:bg-[#FDE047] text-[#1A110C] font-bold py-2.5 rounded border-b-4 border-[#CA8A04] cursor-pointer"
                >
                  장착 완료!
                </button>
              </>
            )}

            {gachaResult.kind === "relic_duplicate" && gachaResult.relic && (
              <>
                <div className="text-5xl mb-2">{gachaResult.relic.icon}</div>
                <h3 className="text-lg font-bold text-[#FACC15] mb-1">
                  이미 보유 중인 유물! +{gachaResult.goldBonus}G 환급
                </h3>
                <p className="text-xs text-[#DDD6FE] mb-5">
                  {gachaResult.relic.name} 중복으로 {gachaResult.goldBonus}G를 돌려받았습니다.
                </p>
                <button
                  type="button"
                  onClick={resetClawToIdle}
                  className="w-full bg-[#FACC15] hover:bg-[#FDE047] text-[#1A110C] font-bold py-2.5 rounded border-b-4 border-[#CA8A04] cursor-pointer"
                >
                  확인
                </button>
              </>
            )}

            {gachaResult.kind === "relic_full" && gachaResult.relic && (
              <>
                <div className="text-4xl mb-1">{gachaResult.relic.icon}</div>
                <h3 className="text-base font-bold text-[#FACC15] mb-1">
                  [유물 칸이 가득 찼습니다 ({MAX_RELIC_SLOTS}/{MAX_RELIC_SLOTS})]
                </h3>
                <p className="text-xs text-white font-bold mb-1">
                  신규: {gachaResult.relic.name}
                </p>
                <p className="text-[11px] text-[#C4B5FD] mb-3">
                  {gachaResult.relic.shortDesc} — 교체할 기존 유물을 클릭하세요.
                </p>

                <div className="grid grid-cols-3 gap-2 mb-4">
                  {relics.map((rId, idx) => {
                    const eq = RELIC_MAP[rId];
                    return (
                      <button
                        key={rId}
                        type="button"
                        onClick={() => {
                          const newId = gachaResult.relic!.id;
                          const nextRelics = relics.map((id, i) =>
                            i === idx ? newId : id
                          );
                          onReplaceRelic(idx, newId);
                          resetClawToIdle();
                          if (hasRoyalFlush(nextRelics)) {
                            soundManager.playRoyalFlush();
                            onRoyalFlushTriggered();
                            setShowRoyalFlushModal(true);
                          }
                        }}
                        className="bg-[#1F0E36] hover:bg-[#3B1B5C] border-2 border-[#A78BFA] hover:border-[#FACC15] rounded p-2 flex flex-col items-center cursor-pointer"
                      >
                        <span className="text-2xl">{eq.icon}</span>
                        <span className="text-[11px] text-white font-bold mt-1">
                          {eq.name}
                        </span>
                        <span className="text-[9px] text-[#EF4444] mt-0.5">
                          버리고 교체
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onAddGold(10);
                    resetClawToIdle();
                  }}
                  className="w-full bg-[#4C1D95] hover:bg-[#6D28D9] text-[#FACC15] border border-[#A78BFA] font-bold py-2 rounded text-xs cursor-pointer"
                >
                  새 유물 포기하고 +10G 환급
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 4. ROYAL FLUSH! 세트 완성 축하 모달 */}
      {showRoyalFlushModal && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-gradient-to-b from-[#422006] to-[#1B1536] border-4 border-[#FACC15] rounded-xl max-w-md w-full p-6 shadow-[0_0_40px_rgba(250,204,21,0.6)] text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#FACC15] text-[#1A110C] mb-3 animate-bounce">
              <Crown className="w-8 h-8" />
            </div>
            <div className="font-pixel-en text-xl text-[#FACC15] mb-1">
              ROYAL FLUSH!
            </div>
            <h3 className="text-base font-bold text-white mb-2">
              트럼프 3종 완성! (♠️ + ♣️ + ♥️)
            </h3>
            <p className="text-xs text-[#FDE047] leading-relaxed mb-5">
              즉시 효과: 현재 스테이지 남은 스핀 +1회 추가!
              <br />
              지속 효과: 매 스핀 최종 정산 총 획득 골드 ×1.5배!
            </p>
            <button
              type="button"
              onClick={() => setShowRoyalFlushModal(false)}
              className="w-full bg-[#FACC15] hover:bg-[#FDE047] text-[#1A110C] font-bold py-3 rounded border-b-4 border-[#CA8A04] cursor-pointer"
            >
              대박! 확인
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
