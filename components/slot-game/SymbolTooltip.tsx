"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  SYMBOL_DEFINITIONS,
  SYNERGY_RULES,
  SymbolId,
  SymbolRarity,
} from "@/lib/game-types";
import {
  RELIC_MAP,
  RelicId,
  RelicRarity,
  getDiceMinRoll,
  getSymbolBaseValueForRelics,
  getSymbolSpawnPercent,
  getSynergyRewardForRelics,
  getWeightMultiplierForRelics,
  hasRelic,
  hasRoyalFlush,
} from "@/lib/relics";
import { SymbolIcon } from "./SymbolIcon";

export type TooltipState =
  | {
      kind: "symbol";
      symbolId: SymbolId;
      anchorEl: HTMLElement;
      pinned: boolean;
    }
  | {
      kind: "relic";
      relicId: RelicId;
      anchorEl: HTMLElement;
      pinned: boolean;
    };

interface SymbolTooltipProps {
  tooltip: TooltipState | null;
  relics: RelicId[];
  onClose: () => void;
}

const RARITY_STYLES: Record<
  SymbolRarity | RelicRarity,
  { border: string; badgeBg: string; badgeText: string; label: string }
> = {
  common: {
    border: "border-[#A8A29E]",
    badgeBg: "bg-[#292524]",
    badgeText: "text-[#D6D3D1]",
    label: "일반",
  },
  rare: {
    border: "border-[#38BDF8]",
    badgeBg: "bg-[#0C4A6E]",
    badgeText: "text-[#7DD3FC]",
    label: "레어",
  },
  legendary: {
    border: "border-[#FACC15]",
    badgeBg: "bg-[#422006]",
    badgeText: "text-[#FDE047]",
    label: "전설",
  },
  trump: {
    border: "border-[#EF4444]",
    badgeBg: "bg-[#450A0A]",
    badgeText: "text-[#FCA5A5]",
    label: "트럼프",
  },
  mythic: {
    border: "border-[#A855F7]",
    badgeBg: "bg-[#3B0764]",
    badgeText: "text-[#E9D5FF]",
    label: "신화",
  },
};

export function SymbolTooltip({
  tooltip,
  relics,
  onClose,
}: SymbolTooltipProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    side: "right" | "left";
    arrowTop: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!tooltip) return;

    const updatePosition = () => {
      const anchor = tooltip.anchorEl;
      if (!anchor || !document.body.contains(anchor)) {
        onClose();
        return;
      }

      const rect = anchor.getBoundingClientRect();
      const cardEl = cardRef.current;
      const cardWidth = cardEl?.offsetWidth ?? 236;
      const cardHeight = cardEl?.offsetHeight ?? 156;
      const gap = 10;
      const margin = 12;

      const fitsRight =
        rect.right + gap + cardWidth <= window.innerWidth - margin;
      const side: "right" | "left" = fitsRight ? "right" : "left";

      let left =
        side === "right"
          ? rect.right + gap
          : rect.left - gap - cardWidth;
      left = Math.max(
        margin,
        Math.min(window.innerWidth - cardWidth - margin, left)
      );

      const anchorCenterY = rect.top + rect.height / 2;
      const rawTop = anchorCenterY - cardHeight / 2;
      const top = Math.max(
        margin,
        Math.min(window.innerHeight - cardHeight - margin, rawTop)
      );

      const arrowTop = Math.max(
        14,
        Math.min(cardHeight - 14, anchorCenterY - top)
      );

      setCoords({ top, left, side, arrowTop });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [tooltip, onClose]);

  useEffect(() => {
    if (!tooltip?.pinned) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (cardRef.current?.contains(target)) return;
      if (tooltip.anchorEl.contains(target)) return;
      onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [tooltip, onClose]);

  if (!tooltip || typeof document === "undefined") return null;

  // 유물 툴팁 렌더링
  if (tooltip.kind === "relic") {
    const relicDef = RELIC_MAP[tooltip.relicId];
    const rarityStyle = RARITY_STYLES[relicDef.rarity];
    const isRoyalFlush =
      relicDef.rarity === "trump" && hasRoyalFlush(relics);

    return createPortal(
      <div
        ref={cardRef}
        role="tooltip"
        style={{
          position: "fixed",
          top: coords ? `${coords.top}px` : "-9999px",
          left: coords ? `${coords.left}px` : "-9999px",
        }}
        className={`z-50 w-[236px] bg-[#0A0908]/95 border-2 ${rarityStyle.border} rounded-md p-3 shadow-[4px_4px_0_rgba(0,0,0,0.85)] text-[#F5EFE6] ${
          tooltip.pinned ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
        {coords && (
          <span
            style={{ top: `${coords.arrowTop}px` }}
            className={`absolute -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-[#0A0908] ${
              coords.side === "right"
                ? `-left-[6px] border-l-2 border-b-2 ${rarityStyle.border}`
                : `-right-[6px] border-r-2 border-t-2 ${rarityStyle.border}`
            }`}
          />
        )}

        <div className="flex items-center justify-between gap-2 border-b border-[#292524] pb-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xl leading-none">{relicDef.icon}</span>
            <span className="text-sm font-bold text-white">{relicDef.name}</span>
          </div>
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${rarityStyle.badgeBg} ${rarityStyle.badgeText}`}
          >
            {rarityStyle.label}
          </span>
        </div>

        <p className="text-[11px] text-[#D6D3D1] leading-relaxed">
          {relicDef.detailDesc}
        </p>

        {isRoyalFlush && (
          <div className="mt-2 pt-2 border-t border-[#292524] text-[10px] text-[#FACC15] font-bold">
            👑 ROYAL FLUSH 세트 활성 중! (총 획득 골드 ×1.5배)
          </div>
        )}
      </div>,
      document.body
    );
  }

  // 심볼 툴팁 렌더링 (유물 배율/기본값/시너지 실시간 반영)
  const def = SYMBOL_DEFINITIONS[tooltip.symbolId];
  const rarityStyle = RARITY_STYLES[def.rarity];
  const getMult = getWeightMultiplierForRelics(relics);
  const multiplier = getMult(def);
  const spawnPercent = getSymbolSpawnPercent(def.id, relics);
  const effectiveBase = getSymbolBaseValueForRelics(relics, def.id);
  const diceMin = getDiceMinRoll(relics);

  const asEater = SYNERGY_RULES.filter((r) => r.eater === def.id);
  const asTarget = SYNERGY_RULES.filter((r) => r.target === def.id);

  return createPortal(
    <div
      ref={cardRef}
      role="tooltip"
      style={{
        position: "fixed",
        top: coords ? `${coords.top}px` : "-9999px",
        left: coords ? `${coords.left}px` : "-9999px",
      }}
      className={`z-50 w-[236px] bg-[#0A0908]/95 border-2 ${rarityStyle.border} rounded-md p-3 shadow-[4px_4px_0_rgba(0,0,0,0.85)] text-[#F5EFE6] ${
        tooltip.pinned ? "pointer-events-auto" : "pointer-events-none"
      }`}
    >
      {coords && (
        <span
          style={{ top: `${coords.arrowTop}px` }}
          className={`absolute -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-[#0A0908] ${
            coords.side === "right"
              ? `-left-[6px] border-l-2 border-b-2 ${rarityStyle.border}`
              : `-right-[6px] border-r-2 border-t-2 ${rarityStyle.border}`
          }`}
        />
      )}

      <div className="flex items-center justify-between gap-2 border-b border-[#292524] pb-2 mb-2">
        <div className="flex items-center gap-2">
          <SymbolIcon id={def.id} className="text-xl" />
          <span className="text-sm font-bold text-white">{def.name}</span>
        </div>
        <div className="flex items-center gap-1">
          {tooltip.pinned && (
            <span className="font-pixel-en text-[8px] px-1 py-0.5 rounded bg-[#FACC15] text-[#1A110C]">
              PIN
            </span>
          )}
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${rarityStyle.badgeBg} ${rarityStyle.badgeText}`}
          >
            {rarityStyle.label}
          </span>
        </div>
      </div>

      <div className="text-xs flex items-center justify-between mb-1.5">
        <span className="text-[#D6D3D1]">기본 지급</span>
        <span className="font-pixel-en text-[11px] text-[#FACC15]">
          {def.id === "dice"
            ? `${diceMin}~6G (${hasRelic(relics, "loaded_dice") ? "유물" : "랜덤"})`
            : `+${effectiveBase}G`}
        </span>
      </div>

      <div className="space-y-1.5 text-[11px] text-[#D6D3D1] border-t border-[#292524] pt-2">
        {asEater.map((rule) => {
          const liveReward = getSynergyRewardForRelics(relics, rule);
          return (
            <div key={rule.id} className="leading-snug">
              <div className="flex items-center justify-between text-white">
                <span className="flex items-center gap-1">
                  <span>인접</span>
                  <SymbolIcon id={rule.target} className="text-sm" />
                  <span>{SYMBOL_DEFINITIONS[rule.target].name}</span>
                </span>
                <span className="font-pixel-en text-[10px] text-[#FACC15]">
                  +{liveReward}G
                </span>
              </div>
              <p className="text-[10px] text-[#A8A29E] mt-0.5">
                {rule.consumesTarget
                  ? "8방향 전부 섭취·제거 (연속 2개+ 시 +2G COMBO!)"
                  : "8방향 인접 개수만큼 보너스 (유지)"}
              </p>
            </div>
          );
        })}

        {asTarget.map((rule) => {
          const liveReward = getSynergyRewardForRelics(relics, rule);
          return (
            <div key={rule.id} className="leading-snug">
              <div className="flex items-center justify-between text-white">
                <span className="flex items-center gap-1">
                  <SymbolIcon id={rule.eater} className="text-sm" />
                  <span>{SYMBOL_DEFINITIONS[rule.eater].name}와 인접</span>
                </span>
                <span className="font-pixel-en text-[10px] text-[#FACC15]">
                  +{liveReward}G
                </span>
              </div>
              <p className="text-[10px] text-[#A8A29E] mt-0.5">
                {rule.consumesTarget
                  ? `${SYMBOL_DEFINITIONS[rule.eater].name}에게 흡수되어 사라짐`
                  : `${SYMBOL_DEFINITIONS[rule.eater].name} 옆에서 과일 콤보 발동`}
              </p>
            </div>
          );
        })}

        {def.id === "diamond" && (
          <p className="text-[10px] text-[#FDE047] leading-snug">
            단독 잭팟! 보드에 등장만 해도 즉시{" "}
            <span className="font-pixel-en">+12G</span>를 지급합니다.
          </p>
        )}

        {def.id === "dice" && (
          <p className="text-[10px] text-[#D6D3D1] leading-snug">
            매 스핀 정산 시{" "}
            <span className="text-[#FACC15]">{diceMin}~6G</span> 중 무작위
            골드를 굴려 지급합니다.
          </p>
        )}

        {def.id === "coin" && (
          <p className="text-[10px] text-[#A8A29E] leading-snug">
            별도 시너지 없이 기본 골드만 지급하는 일반 심볼입니다.
          </p>
        )}
      </div>

      <div className="mt-2 pt-1.5 border-t border-[#292524] flex items-center justify-between text-[10px] text-[#A8A29E]">
        <span>출현 확률</span>
        <span className="font-pixel-en text-[9px] text-[#D6D3D1]">
          {spawnPercent}%
          {multiplier !== 1 ? ` (x${Math.round(multiplier * 100) / 100})` : ""}
        </span>
      </div>
    </div>,
    document.body
  );
}
