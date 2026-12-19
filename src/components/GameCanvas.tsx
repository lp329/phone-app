/**
 * Thin React wrapper around the Canvas 2D renderer and fixed-delta game loop.
 * Handles high-DPI scaling and direct pointer-drag virtual tilting.
 */

import React, { useEffect, useRef } from 'react';
import {
  createRenderAssets,
  FRAME_THICKNESS,
  renderBoard,
} from '../game/boardRenderer';
import { computeDragTilt } from '../game/gameLogic';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../game/stages';
import type { GameState, StageConfig, TiltReading } from '../game/types';

interface GameCanvasProps {
  gameStateRef: React.MutableRefObject<GameState>;
  stage: StageConfig;
  tiltRef: React.MutableRefObject<TiltReading>;
  woodTextureUrl: string;
  onFrame: (dt: number) => void;
  onDragTilt: (x: number, y: number) => void;
  onClearDragTilt: () => void;
  onUserInteract: () => void;
}

const LOGICAL_TOTAL_W = BOARD_WIDTH + FRAME_THICKNESS * 2;
const LOGICAL_TOTAL_H = BOARD_HEIGHT + FRAME_THICKNESS * 2;
const MAX_DRAG_DISTANCE = 68;

export const GameCanvas: React.FC<GameCanvasProps> = ({
  gameStateRef,
  stage,
  tiltRef,
  woodTextureUrl,
  onFrame,
  onDragTilt,
  onClearDragTilt,
  onUserInteract,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const assetsRef = useRef<ReturnType<typeof createRenderAssets> | null>(null);
  const stageRef = useRef(stage);
  const onFrameRef = useRef(onFrame);
  const dragPointerIdRef = useRef<number | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  stageRef.current = stage;
  onFrameRef.current = onFrame;

  useEffect(() => {
    assetsRef.current = createRenderAssets(woodTextureUrl);
  }, [woodTextureUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(LOGICAL_TOTAL_W * dpr);
    canvas.height = Math.round(LOGICAL_TOTAL_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      onFrameRef.current(dt);

      if (assetsRef.current) {
        renderBoard(
          ctx,
          gameStateRef.current,
          stageRef.current,
          tiltRef.current,
          assetsRef.current,
          now / 1000,
          dragOriginRef.current
        );
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [gameStateRef, tiltRef]);

  const toBoardLocal = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_TOTAL_W / rect.width;
    const scaleY = LOGICAL_TOTAL_H / rect.height;
    return {
      x: (clientX - rect.left) * scaleX - FRAME_THICKNESS,
      y: (clientY - rect.top) * scaleY - FRAME_THICKNESS,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    onUserInteract();
    if (gameStateRef.current.status !== 'playing') return;
    dragPointerIdRef.current = e.pointerId;
    dragOriginRef.current = toBoardLocal(e.clientX, e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);
    onDragTilt(0, 0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragPointerIdRef.current !== e.pointerId || !dragOriginRef.current) return;
    const curr = toBoardLocal(e.clientX, e.clientY);
    const tilt = computeDragTilt(dragOriginRef.current, curr, MAX_DRAG_DISTANCE);
    onDragTilt(tilt.x, tilt.y);
  };

  const endDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    dragPointerIdRef.current = null;
    dragOriginRef.current = null;
    onClearDragTilt();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className="game-touch-surface block h-full w-full cursor-grab active:cursor-grabbing"
      aria-label="木製ラビリンス迷路ボード"
    />
  );
};
