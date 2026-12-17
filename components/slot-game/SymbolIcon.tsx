"use client";

import React from "react";
import { SYMBOL_DEFINITIONS, SymbolId } from "@/lib/game-types";

interface SymbolIconProps {
  id: SymbolId;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * 보드와 좌측 시너지 조합표가 100% 동일한 심볼 아이콘을 렌더링하기 위한 공통 컴포넌트
 */
export function SymbolIcon({ id, className = "", style }: SymbolIconProps) {
  const def = SYMBOL_DEFINITIONS[id];
  return (
    <span
      role="img"
      aria-label={def.name}
      style={style}
      className={`inline-flex items-center justify-center leading-none select-none ${className}`}
    >
      {def.icon}
    </span>
  );
}
