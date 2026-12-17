"use client";

import React, { useEffect, useState } from "react";

export interface FlyingGoldItem {
  id: string;
  amount: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  durationMs: number;
}

interface FlyingGoldOverlayProps {
  items: FlyingGoldItem[];
}

function FlyingGoldParticle({ item }: { item: FlyingGoldItem }) {
  const [pos, setPos] = useState({
    x: item.startX,
    y: item.startY,
    scale: 1,
    opacity: 1,
  });

  useEffect(() => {
    let frameId = 0;
    const startTime = performance.now();

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / item.durationMs);
      // easeInOutCubic
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      const x = item.startX + (item.endX - item.startX) * ease;
      // 포물선 아크 (위로 솟았다가 골드 박스로 착지)
      const arcHeight = Math.min(110, Math.abs(item.startY - item.endY) * 0.45 + 45);
      const y =
        item.startY +
        (item.endY - item.startY) * ease -
        Math.sin(t * Math.PI) * arcHeight;

      const scale = t < 0.2 ? 0.9 + t * 1.5 : 1.2 - t * 0.35;
      const opacity = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1;

      setPos({ x, y, scale, opacity });

      if (t < 1) {
        frameId = requestAnimationFrame(animate);
      }
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [item]);

  return (
    <div
      className="fixed z-50 pointer-events-none select-none flex items-center gap-1"
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        transform: `translate(-50%, -50%) scale(${pos.scale})`,
        opacity: pos.opacity,
      }}
    >
      <span className="inline-block w-3.5 h-3.5 rounded-full bg-[#FACC15] border-2 border-[#713F12] shadow-[1px_1px_0_#000]" />
      <span className="font-pixel-en text-sm sm:text-base font-bold text-[#FACC15] drop-shadow-[2px_2px_0_#000]">
        +{item.amount}G
      </span>
    </div>
  );
}

export function FlyingGoldOverlay({ items }: FlyingGoldOverlayProps) {
  if (items.length === 0) return null;

  return (
    <>
      {items.map((item) => (
        <FlyingGoldParticle key={item.id} item={item} />
      ))}
    </>
  );
}
