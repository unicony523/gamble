"use client";

import React, { useCallback, useEffect, useState } from "react";
import { STAGES, StageConfig } from "@/lib/game-types";
import { soundManager } from "@/lib/sound-manager";

export type IntroPhase = "NARRATION" | "DEBT_NOTICE" | "PLAYING";

const NARRATION_LINES = [
  "도박으로 인해 빚이 쌓이고 말았어...",
  "정해진 스핀 안에 못 갚으면 여기서 끝이야.",
  "어떻게든... 갚아나가야 해.",
];

interface IntroOverlayProps {
  introPhase: IntroPhase;
  stage: StageConfig;
  onFinishNarration: () => void;
  onConfirmDebtNotice: () => void;
}

export function IntroOverlay({
  introPhase,
  stage,
  onFinishNarration,
  onConfirmDebtNotice,
}: IntroOverlayProps) {
  const [lineIdx, setLineIdx] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);

  const currentLine = NARRATION_LINES[lineIdx] ?? "";
  const isLineComplete = charCount >= currentLine.length;

  // 타자 효과 (35ms 간격, 효과음 없음)
  useEffect(() => {
    if (introPhase !== "NARRATION") return;
    if (charCount >= currentLine.length) return;

    const timer = setTimeout(() => {
      setCharCount((c) => c + 1);
    }, 35);
    return () => clearTimeout(timer);
  }, [introPhase, charCount, currentLine]);

  const handleAdvanceNarration = useCallback(() => {
    if (introPhase !== "NARRATION") return;
    soundManager.playDialogueNext();
    if (!isLineComplete) {
      setCharCount(currentLine.length);
      return;
    }
    if (lineIdx < NARRATION_LINES.length - 1) {
      setLineIdx((i) => i + 1);
      setCharCount(0);
    } else {
      onFinishNarration();
    }
  }, [
    introPhase,
    isLineComplete,
    currentLine.length,
    lineIdx,
    onFinishNarration,
  ]);

  const handleOkClick = useCallback(() => {
    if (introPhase !== "DEBT_NOTICE" || fadingOut) return;
    setFadingOut(true);
    onConfirmDebtNotice();
    setTimeout(() => {
      setFadingOut(false);
    }, 460);
  }, [introPhase, fadingOut, onConfirmDebtNotice]);

  // Space / Enter 키 지원
  useEffect(() => {
    if (introPhase === "PLAYING") return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " " && e.code !== "Space") return;
      if (e.repeat) return;
      e.preventDefault();
      if (introPhase === "NARRATION") {
        handleAdvanceNarration();
      } else if (introPhase === "DEBT_NOTICE") {
        handleOkClick();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [introPhase, handleAdvanceNarration, handleOkClick]);

  if (introPhase === "PLAYING") return null;

  return (
    <div
      className={`fixed inset-0 z-50 transition-all duration-500 ${
        fadingOut
          ? "opacity-0 backdrop-blur-none bg-black/0 pointer-events-none"
          : introPhase === "NARRATION"
          ? "opacity-100 bg-black/65 backdrop-blur-md"
          : "opacity-100 bg-black/90 backdrop-blur-lg"
      }`}
    >
      {/* 1단계: 스토리 나레이션 */}
      {introPhase === "NARRATION" && (
        <div
          onClick={handleAdvanceNarration}
          className="w-full h-full flex flex-col justify-end items-center p-4 sm:p-8 pb-8 sm:pb-14 cursor-pointer relative select-none"
        >
          {/* 우측 상단 SKIP >> 버튼 */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              soundManager.playDialogueNext();
              onFinishNarration();
            }}
            className="absolute top-4 right-5 text-xs font-pixel-en text-[#A8A29E] hover:text-[#FACC15] px-2.5 py-1 rounded border border-[#44403C] hover:border-[#FACC15]/70 bg-[#0A0908]/80 transition-colors cursor-pointer"
          >
            SKIP &gt;&gt;
          </button>

          {/* 레트로 RPG 검은 대화 상자 */}
          <div className="w-full max-w-[680px] bg-[#0A0908]/95 border-[3px] border-[#E5E7EB] outline outline-2 outline-[#FACC15] rounded-sm p-5 sm:p-6 shadow-[6px_6px_0_rgba(0,0,0,0.9)] relative">
            <div className="flex items-center justify-between text-[10px] text-[#A8A29E] mb-2">
              <span className="font-pixel-en text-[#FACC15]">STORY</span>
              <span className="font-pixel-en">
                {lineIdx + 1} / {NARRATION_LINES.length}
              </span>
            </div>

            <p className="text-base sm:text-lg text-[#F5EFE6] leading-relaxed min-h-[3.2rem] break-keep">
              {currentLine.slice(0, charCount)}
            </p>

            <div className="flex items-center justify-between mt-2">
              <span className="text-[11px] text-[#78716C]">
                클릭 또는 Space / Enter로 진행
              </span>
              <span
                className={`font-pixel-en text-xs text-[#FACC15] ${
                  isLineComplete ? "animate-bounce" : "opacity-30"
                }`}
              >
                ▼
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 2단계: 검은 안내 화면 & 주인장 메시지 */}
      {introPhase === "DEBT_NOTICE" && (
        <div className="w-full h-full flex items-center justify-center p-4 select-none">
          <div className="w-full max-w-[460px] bg-[#0A0908] border-y-4 border-y-[#FACC15] border-x-2 border-x-[#EF4444] rounded-md p-6 sm:p-7 shadow-[8px_8px_0_rgba(0,0,0,0.95)] text-center">
            <div className="inline-block font-pixel-en text-xs px-3 py-1 rounded bg-[#1C1917] border border-[#EF4444] text-[#FCA5A5] mb-4">
              STAGE {stage.stage} / {STAGES.length}
            </div>

            <p className="text-sm text-[#D6D3D1] mb-2">
              다음 스핀까지 내야하는 돈:
            </p>

            <div className="font-pixel-en text-4xl sm:text-5xl font-bold text-[#FACC15] drop-shadow-[3px_3px_0_#713F12] my-2">
              {stage.debt}G
            </div>

            <p className="text-xs text-[#A8A29E] mb-5">
              (제한 스핀: {stage.totalSpins}회)
            </p>

            <div className="border-t border-b border-[#292524] py-4 mb-5">
              <p className="text-sm text-[#F5EFE6] leading-relaxed break-keep">
                &quot;그 안에 꼭 갚으시길 바랍니다. 안 그러시면 미션
                실패입니다.&quot;
              </p>
              <p className="text-xs font-bold text-[#EF4444] text-right mt-2.5">
                -주인장-
              </p>
            </div>

            <button
              type="button"
              onClick={handleOkClick}
              className="w-full bg-[#FACC15] hover:bg-[#FDE047] text-[#1A110C] font-pixel-en text-base font-bold py-3.5 rounded border-2 border-[#FEF08A] border-b-[5px] border-b-[#CA8A04] cursor-pointer active:translate-y-[3px] active:border-b-2 shadow-[0_4px_0_#422006]"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
