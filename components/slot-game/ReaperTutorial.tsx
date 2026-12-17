"use client";

import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { soundManager } from "@/lib/sound-manager";

export type ReaperTutorialStep =
  | "IDLE"
  | "INTRO_TALK"
  | "POINT_TO_GACHA"
  | "INSIDE_GACHA_TALK"
  | "DONE";

export const INTRO_TALK_LINES = [
  "자네... 도박으로 빚이 쌓였는데 또 도박으로 돈을 갚으려는겐가?",
  "한참 멀었군.. 이대로면 주인장에게 잡혀가겠는걸?",
  "더 큰 수익을 원하지 않는가? 내가 가르쳐주지....",
];

export const INSIDE_GACHA_LINES = [
  "이곳이 바로 캡슐 뽑기방이다. 집게로 캡슐을 뽑아 강력한 유물을 얻어보게!",
  "트럼프 에이스 3종을 모으거나 유물 시너지를 맞추면 목표 금액도 금방 모을 수 있을 걸세.",
];

/**
 * 사신 같은 로브를 두른 픽셀 남자 (???) - 28x28 인라인 픽셀 아트 SVG
 */
export function ReaperPortrait({ isSpeaking = false }: { isSpeaking?: boolean }) {
  return (
    <div
      className={`w-24 h-24 sm:w-28 sm:h-28 shrink-0 select-none ${
        isSpeaking ? "animate-reaper-bob" : ""
      }`}
    >
      <svg
        viewBox="0 0 28 28"
        shapeRendering="crispEdges"
        className="w-full h-full drop-shadow-[4px_4px_0_rgba(0,0,0,0.85)]"
        aria-label="???"
      >
        {/* 후드 외곽선 (어두운 먹색/짙은 보라) */}
        <rect x="9" y="2" width="10" height="2" fill="#1E132B" />
        <rect x="7" y="4" width="14" height="2" fill="#2A1B3D" />
        <rect x="6" y="6" width="16" height="3" fill="#2A1B3D" />
        <rect x="5" y="9" width="18" height="5" fill="#1E132B" />

        {/* 후드 하이라이트 */}
        <rect x="10" y="3" width="6" height="1" fill="#4C3370" />
        <rect x="7" y="5" width="3" height="2" fill="#3D2859" />
        <rect x="18" y="5" width="3" height="2" fill="#3D2859" />

        {/* 짙은 그림자 속 얼굴 */}
        <rect x="8" y="6" width="12" height="8" fill="#07050A" />
        <rect x="9" y="5" width="10" height="2" fill="#0E0A14" />

        {/* 은은하게 빛나는 작은 픽셀 눈 */}
        <rect x="10" y="10" width="2" height="2" fill="#67E8F9" />
        <rect x="16" y="10" width="2" height="2" fill="#67E8F9" />
        <rect x="10" y="10" width="1" height="1" fill="#ECFEFF" />
        <rect x="16" y="10" width="1" height="1" fill="#ECFEFF" />

        {/* 낡은 망토 깃 & 어깨 */}
        <rect x="6" y="14" width="16" height="2" fill="#3D2859" />
        <rect x="4" y="16" width="20" height="3" fill="#2A1B3D" />
        <rect x="8" y="15" width="12" height="2" fill="#170E24" />
        <rect x="11" y="16" width="6" height="2" fill="#4C3370" />

        {/* 로브 몸통 & 낡은 주름 */}
        <rect x="3" y="19" width="22" height="7" fill="#1E132B" />
        <rect x="5" y="19" width="4" height="7" fill="#2A1B3D" />
        <rect x="12" y="19" width="4" height="7" fill="#140D1E" />
        <rect x="19" y="19" width="4" height="7" fill="#2A1B3D" />

        {/* 하단 너덜너덜한 망토 끝단 */}
        <rect x="3" y="26" width="4" height="2" fill="#140D1E" />
        <rect x="9" y="26" width="4" height="2" fill="#140D1E" />
        <rect x="15" y="26" width="4" height="2" fill="#140D1E" />
        <rect x="21" y="26" width="4" height="2" fill="#140D1E" />
      </svg>
    </div>
  );
}

interface ReaperDialogueOverlayProps {
  lines: string[];
  showUnlockBannerOnFinish?: boolean;
  onComplete: () => void;
}

export function ReaperDialogueOverlay({
  lines,
  showUnlockBannerOnFinish = false,
  onComplete,
}: ReaperDialogueOverlayProps) {
  const [lineIdx, setLineIdx] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [unlockBannerVisible, setUnlockBannerVisible] = useState(false);

  const currentLine = lines[lineIdx] ?? "";
  const isLineComplete = charCount >= currentLine.length;

  // ??? NPC 등장 동안 음산한 BGM 재생
  useEffect(() => {
    if (!unlockBannerVisible) {
      soundManager.startEerieBgm();
    } else {
      soundManager.stopEerieBgm();
    }
    return () => {
      soundManager.stopEerieBgm();
    };
  }, [unlockBannerVisible]);

  useEffect(() => {
    if (unlockBannerVisible) return;
    if (charCount >= currentLine.length) return;

    const timer = setTimeout(() => {
      const nextCount = charCount + 1;
      setCharCount(nextCount);
      if (nextCount % 3 === 1) {
        soundManager.playReaperMumble();
      }
    }, 35);
    return () => clearTimeout(timer);
  }, [charCount, currentLine, unlockBannerVisible]);

  const handleAdvance = useCallback(() => {
    if (unlockBannerVisible) return;
    soundManager.playDialogueNext();

    if (!isLineComplete) {
      setCharCount(currentLine.length);
      return;
    }

    if (lineIdx < lines.length - 1) {
      setLineIdx((i) => i + 1);
      setCharCount(0);
    } else if (showUnlockBannerOnFinish) {
      setUnlockBannerVisible(true);
      soundManager.playUnlockChime();
      setTimeout(() => {
        onComplete();
      }, 1500);
    } else {
      onComplete();
    }
  }, [
    unlockBannerVisible,
    isLineComplete,
    currentLine.length,
    lineIdx,
    lines.length,
    showUnlockBannerOnFinish,
    onComplete,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " " && e.code !== "Space") return;
      if (e.repeat) return;
      e.preventDefault();
      handleAdvance();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleAdvance]);

  return (
    <div
      onClick={handleAdvance}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex flex-col justify-end items-center p-4 sm:p-8 pb-8 sm:pb-12 cursor-pointer select-none"
    >
      {/* 해금 알림 배너 (3번째 대사 완료 후 1.5초 표시) */}
      {unlockBannerVisible && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[60] bg-[#0A0908] border-4 border-[#FACC15] px-6 py-3 rounded-md shadow-[6px_6px_0_rgba(0,0,0,0.9)] animate-bounce">
          <p className="text-sm sm:text-base font-bold text-[#FACC15] whitespace-nowrap">
            🔓 캡슐 뽑기방이 해금되었습니다!
          </p>
        </div>
      )}

      {/* ??? 캐릭터 초상화 + 대화 상자 */}
      {!unlockBannerVisible && (
        <div className="w-full max-w-[720px] flex flex-col sm:flex-row items-start sm:items-end gap-3">
          <div className="ml-2 sm:ml-0">
            <ReaperPortrait isSpeaking={!isLineComplete} />
          </div>

          <div className="flex-1 w-full bg-[#0A0908]/95 border-[3px] border-[#E5E7EB] outline outline-2 outline-[#A855F7] rounded-sm p-5 shadow-[6px_6px_0_rgba(0,0,0,0.9)] relative">
            {/* ??? 이름표 */}
            <div className="absolute -top-4 left-3 bg-[#0A0908] border-2 border-[#A855F7] px-3 py-0.5 font-pixel-en text-xs text-[#67E8F9] shadow-[2px_2px_0_#000]">
              ???
            </div>

            <p className="text-sm sm:text-base text-[#F5EFE6] leading-relaxed min-h-[3.2rem] break-keep mt-1">
              {currentLine.slice(0, charCount)}
            </p>

            <div className="flex items-center justify-between mt-2">
              <span className="text-[11px] text-[#78716C]">
                클릭 또는 Space / Enter로 진행 ({lineIdx + 1}/{lines.length})
              </span>
              <span
                className={`font-pixel-en text-xs text-[#67E8F9] ${
                  isLineComplete ? "animate-bounce" : "opacity-30"
                }`}
              >
                ▼
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface GachaSpotlightOverlayProps {
  targetRef: React.RefObject<HTMLButtonElement | null>;
}

/**
 * 4조각 어두운 오버레이로 캡슐 뽑기방 버튼 영역만 뚫어두고 나머지 클릭을 물리적으로 차단
 */
export function GachaSpotlightOverlay({
  targetRef,
}: GachaSpotlightOverlayProps) {
  const [rect, setRect] = useState<DOMRect | null>(null);

  useLayoutEffect(() => {
    const update = () => {
      if (targetRef.current) {
        setRect(targetRef.current.getBoundingClientRect());
      }
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [targetRef]);

  if (!rect) return null;

  const pad = 4;
  const top = Math.max(0, rect.top - pad);
  const left = Math.max(0, rect.left - pad);
  const right = rect.right + pad;
  const bottom = rect.bottom + pad;
  const width = right - left;
  const height = bottom - top;

  return (
    <>
      {/* 상단 차단막 */}
      <div
        className="fixed left-0 right-0 top-0 bg-black/75 z-[50] pointer-events-auto"
        style={{ height: `${top}px` }}
      />
      {/* 하단 차단막 */}
      <div
        className="fixed left-0 right-0 bottom-0 bg-black/75 z-[50] pointer-events-auto"
        style={{ top: `${bottom}px` }}
      />
      {/* 좌측 차단막 */}
      <div
        className="fixed left-0 bg-black/75 z-[50] pointer-events-auto"
        style={{
          top: `${top}px`,
          height: `${height}px`,
          width: `${left}px`,
        }}
      />
      {/* 우측 차단막 */}
      <div
        className="fixed right-0 bg-black/75 z-[50] pointer-events-auto"
        style={{
          top: `${top}px`,
          height: `${height}px`,
          left: `${right}px`,
        }}
      />

      {/* 뚫린 버튼 주위 강조 링 + 클릭 유도 안내 */}
      <div
        className="fixed z-[55] pointer-events-none rounded-md border-[3px] border-[#FACC15] shadow-[0_0_20px_rgba(250,204,21,0.85)] animate-pulse"
        style={{
          top: `${top}px`,
          left: `${left}px`,
          width: `${width}px`,
          height: `${height}px`,
        }}
      />
      <div
        className="fixed z-[55] pointer-events-none -translate-x-1/2 mt-2 bg-[#0A0908] border-2 border-[#FACC15] text-[#FACC15] px-3 py-1.5 rounded text-xs font-bold shadow-[4px_4px_0_#000] whitespace-nowrap animate-bounce"
        style={{
          top: `${bottom + 6}px`,
          left: `${left + width / 2}px`,
        }}
      >
        ▲ 여기를 클릭해 캡슐 뽑기방에 들어가세요!
      </div>
    </>
  );
}
