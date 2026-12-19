/**
 * High-craft 2D Canvas renderer for the Wooden Labyrinth board.
 * Renders warm maple wood grain, recessed walnut frame with brass screws,
 * dynamic tilt-aware shadows, beveled holes with realistic depth,
 * and a photorealistic steel ball bearing.
 */

import { computeBallTransform, computeBoardShakeOffset } from './gameLogic';
import type { GameState, Hole, StageConfig, TiltReading, WallRect } from './types';

export const FRAME_THICKNESS = 20;

interface RenderAssets {
  woodImage: HTMLImageElement | null;
  proceduralGrain: HTMLCanvasElement;
}

function createProceduralWoodGrain(width: number, height: number): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, '#e2be8f');
  base.addColorStop(0.5, '#d5ab77');
  base.addColorStop(1, '#c89a64');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  // Fine organic vertical wood grain lines
  for (let i = 0; i < 95; i++) {
    const x = (i / 95) * width;
    const alpha = 0.04 + (i % 7) * 0.011;
    ctx.strokeStyle = i % 2 === 0 ? `rgba(116, 74, 38, ${alpha})` : `rgba(255, 232, 196, ${alpha * 0.7})`;
    ctx.lineWidth = 1 + (i % 3) * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= height; y += 24) {
      const wave = Math.sin(y * 0.014 + i * 0.55) * 3.2;
      ctx.lineTo(x + wave, y);
    }
    ctx.stroke();
  }

  return off;
}

export function createRenderAssets(woodTextureUrl?: string): RenderAssets {
  const assets: RenderAssets = {
    woodImage: null,
    proceduralGrain: createProceduralWoodGrain(320, 480),
  };

  if (woodTextureUrl && typeof Image !== 'undefined') {
    const img = new Image();
    img.src = woodTextureUrl;
    img.onload = () => {
      assets.woodImage = img;
    };
  }

  return assets;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBrassScrew(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);

  // Subtle recessed hole shadow
  ctx.beginPath();
  ctx.arc(0, 0.5, r + 1.1, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(18, 10, 5, 0.65)';
  ctx.fill();

  // Brass cap
  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#f2d89b');
  grad.addColorStop(0.55, '#b88b43');
  grad.addColorStop(1, '#5d4218');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Screw slot
  ctx.rotate(angle);
  ctx.strokeStyle = 'rgba(54, 34, 12, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, 0);
  ctx.lineTo(r * 0.72, 0);
  ctx.stroke();

  ctx.restore();
}

function drawOuterFrame(
  ctx: CanvasRenderingContext2D,
  boardW: number,
  boardH: number,
  tilt: TiltReading
): void {
  const f = FRAME_THICKNESS;
  const totalW = boardW + f * 2;
  const totalH = boardH + f * 2;

  ctx.save();
  // Outer drop shadow on workbench
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = tilt.x * 5;
  ctx.shadowOffsetY = 12 + tilt.y * 5;

  const frameGrad = ctx.createLinearGradient(0, 0, totalW, totalH);
  frameGrad.addColorStop(0, '#6a4429');
  frameGrad.addColorStop(0.35, '#4b2f1c');
  frameGrad.addColorStop(0.7, '#3d2515');
  frameGrad.addColorStop(1, '#2b180d');

  drawRoundedRect(ctx, 0, 0, totalW, totalH, 16);
  ctx.fillStyle = frameGrad;
  ctx.fill();
  ctx.restore();

  // Subtle top/left satin rim highlight
  ctx.save();
  drawRoundedRect(ctx, 1, 1, totalW - 2, totalH - 2, 15);
  ctx.strokeStyle = 'rgba(244, 208, 160, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Inner carved lip around the playfield
  ctx.save();
  drawRoundedRect(ctx, f - 2, f - 2, boardW + 4, boardH + 4, 5);
  ctx.strokeStyle = 'rgba(20, 10, 4, 0.7)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Corner brass screws
  const inset = f * 0.5;
  drawBrassScrew(ctx, inset, inset, 4.4, 0.55);
  drawBrassScrew(ctx, totalW - inset, inset, 4.4, -0.7);
  drawBrassScrew(ctx, inset, totalH - inset, 4.4, -0.35);
  drawBrassScrew(ctx, totalW - inset, totalH - inset, 4.4, 1.05);
}

function drawPlayfieldFloor(
  ctx: CanvasRenderingContext2D,
  boardW: number,
  boardH: number,
  assets: RenderAssets,
  tilt: TiltReading,
  impactFlash: number
): void {
  ctx.save();
  drawRoundedRect(ctx, 0, 0, boardW, boardH, 4);
  ctx.clip();

  if (assets.woodImage) {
    ctx.drawImage(assets.woodImage, 0, 0, boardW, boardH);
  } else {
    ctx.drawImage(assets.proceduralGrain, 0, 0, boardW, boardH);
  }

  // Warm honey varnish glaze + subtle dynamic tilt sheen
  const sheenX = boardW * (0.5 - tilt.x * 0.35);
  const sheenY = boardH * (0.38 - tilt.y * 0.32);
  const sheen = ctx.createRadialGradient(sheenX, sheenY, 20, boardW / 2, boardH / 2, boardH * 0.75);
  sheen.addColorStop(0, 'rgba(255, 240, 212, 0.16)');
  sheen.addColorStop(0.55, 'rgba(180, 125, 65, 0.04)');
  sheen.addColorStop(1, 'rgba(72, 42, 18, 0.24)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, boardW, boardH);

  // Inner wall cast shadow from the outer frame
  ctx.shadowColor = 'rgba(25, 13, 4, 0.45)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(35, 18, 6, 0.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(-3, -3, boardW + 6, boardH + 6);

  // Brief subtle warm amber shake vignette on heavy wall knock / hole drop
  if (impactFlash > 0.02) {
    ctx.fillStyle = `rgba(48, 22, 10, ${impactFlash * 0.14})`;
    ctx.fillRect(0, 0, boardW, boardH);
  }

  ctx.restore();
}

function drawStartPad(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(92, 58, 28, 0.16)';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(130, 86, 36, 0.55)';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, 11.5, 0, Math.PI * 2);
  ctx.setLineDash([2.5, 2.5]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(105, 66, 26, 0.45)';
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(90, 52, 22, 0.72)';
  ctx.font = '700 8px "Zen Kaku Gothic New", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', x, y + 0.5);
  ctx.restore();
}

function drawTrapHole(ctx: CanvasRenderingContext2D, hole: Hole): void {
  ctx.save();
  const { x, y, r } = hole;

  // Chamfered wood bevel lip around pit
  const lipGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  lipGrad.addColorStop(0, 'rgba(65, 38, 16, 0.75)');
  lipGrad.addColorStop(0.55, 'rgba(128, 86, 48, 0.25)');
  lipGrad.addColorStop(1, 'rgba(255, 232, 198, 0.55)');
  ctx.beginPath();
  ctx.arc(x, y, r + 2.6, 0, Math.PI * 2);
  ctx.fillStyle = lipGrad;
  ctx.fill();

  // Deep abyssal interior (shifted slightly to convey drilled thickness)
  const depthGrad = ctx.createRadialGradient(x - r * 0.12, y - r * 0.16, r * 0.1, x, y, r);
  depthGrad.addColorStop(0, '#040302');
  depthGrad.addColorStop(0.58, '#0c0907');
  depthGrad.addColorStop(0.84, '#241811');
  depthGrad.addColorStop(1, '#3d281a');

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = depthGrad;
  ctx.fill();

  // Inner dark shadow crescent along upper wall of drilled wood hole
  ctx.beginPath();
  ctx.arc(x, y + 1.5, r - 0.8, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Subtle recessed wood-edge rim crescent on bottom edge
  ctx.beginPath();
  ctx.arc(x, y - 0.5, r - 0.5, Math.PI * 0.18, Math.PI * 0.82);
  ctx.strokeStyle = 'rgba(148, 102, 58, 0.36)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.restore();
}

function drawGoalHole(ctx: CanvasRenderingContext2D, hole: Hole, timeSec: number): void {
  ctx.save();
  const { x, y, r } = hole;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.1);

  // Warm ambient brass glow halo around goal
  const halo = ctx.createRadialGradient(x, y, r * 0.75, x, y, r + 14 + pulse * 3);
  halo.addColorStop(0, `rgba(222, 178, 86, ${0.42 + pulse * 0.14})`);
  halo.addColorStop(0.55, 'rgba(196, 146, 56, 0.14)');
  halo.addColorStop(1, 'rgba(196, 146, 56, 0)');
  ctx.beginPath();
  ctx.arc(x, y, r + 16, 0, Math.PI * 2);
  ctx.fillStyle = halo;
  ctx.fill();

  // Machined brushed-brass ring bezel
  const rimGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  rimGrad.addColorStop(0, '#fae4a8');
  rimGrad.addColorStop(0.35, '#d19e45');
  rimGrad.addColorStop(0.7, '#9c6e26');
  rimGrad.addColorStop(1, '#f0d188');

  ctx.beginPath();
  ctx.arc(x, y, r + 4.5, 0, Math.PI * 2);
  ctx.fillStyle = rimGrad;
  ctx.fill();

  // Outer bezel hairline
  ctx.beginPath();
  ctx.arc(x, y, r + 4.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(72, 46, 12, 0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Deep emerald-charcoal goal recess (clear contrast against black trap holes)
  const pitGrad = ctx.createRadialGradient(x, y, r * 0.12, x, y, r);
  pitGrad.addColorStop(0, '#091f17');
  pitGrad.addColorStop(0.65, '#133a2c');
  pitGrad.addColorStop(1, '#081711');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = pitGrad;
  ctx.fill();

  // Crisp concentric target rings (shape-based affordance, not hue-only)
  ctx.beginPath();
  ctx.arc(x, y, r * 0.66, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(240, 206, 128, 0.68)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Tiny centered diamond / goal emblem
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = `rgba(248, 224, 152, ${0.78 + pulse * 0.2})`;
  ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
  ctx.restore();

  ctx.restore();
}

function drawWall(ctx: CanvasRenderingContext2D, wall: WallRect, tilt: TiltReading): void {
  const { x, y, w, h } = wall;
  const r = 3;

  // Dynamic soft shadow shifting subtly with board tilt
  ctx.save();
  const sx = 3 + tilt.x * 3.2;
  const sy = 4 + tilt.y * 3.2;
  drawRoundedRect(ctx, x + sx, y + sy, w, h, r);
  ctx.fillStyle = 'rgba(38, 20, 7, 0.34)';
  ctx.fill();
  ctx.restore();

  // Raised walnut/cherry hardwood bar
  ctx.save();
  const bodyGrad = ctx.createLinearGradient(x, y, x + (w < h ? w : 0), y + (w >= h ? h : 0));
  bodyGrad.addColorStop(0, '#9e6b3f');
  bodyGrad.addColorStop(0.28, '#81512b');
  bodyGrad.addColorStop(0.82, '#623a1c');
  bodyGrad.addColorStop(1, '#472812');

  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Subtle top bevel highlight
  ctx.strokeStyle = 'rgba(248, 212, 166, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + r, y + 0.8);
  ctx.lineTo(x + w - r, y + 0.8);
  ctx.moveTo(x + 0.8, y + r);
  ctx.lineTo(x + 0.8, y + h - r);
  ctx.stroke();

  // Lower-right edge dark shadow line
  ctx.strokeStyle = 'rgba(28, 14, 5, 0.52)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + r, y + h - 0.6);
  ctx.lineTo(x + w - r, y + h - 0.6);
  ctx.moveTo(x + w - 0.6, y + r);
  ctx.lineTo(x + w - 0.6, y + h - r);
  ctx.stroke();

  ctx.restore();
}

function drawMetallicBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  tilt: TiltReading,
  rollX: number,
  rollY: number,
  fallProgress: number,
  isGoalFall: boolean
): void {
  const ease = fallProgress * fallProgress;
  const scale = fallProgress > 0 ? Math.max(0.18, 1 - ease * 0.78) : 1;
  const drawR = radius * scale;
  const darken = fallProgress > 0 ? Math.min(0.88, ease * (isGoalFall ? 0.45 : 0.92)) : 0;

  ctx.save();

  // Realistic grounded shadow underneath ball (fades as ball drops into pit)
  if (fallProgress < 0.7) {
    const shadowAlpha = (1 - fallProgress / 0.7) * 0.48;
    const sx = x + 3.5 + tilt.x * 4.5;
    const sy = y + 4.8 + tilt.y * 4.5;
    const sGrad = ctx.createRadialGradient(sx, sy, drawR * 0.15, sx, sy, drawR * 1.32);
    sGrad.addColorStop(0, `rgba(22, 12, 4, ${shadowAlpha})`);
    sGrad.addColorStop(0.65, `rgba(22, 12, 4, ${shadowAlpha * 0.45})`);
    sGrad.addColorStop(1, 'rgba(22, 12, 4, 0)');
    ctx.beginPath();
    ctx.arc(sx, sy, drawR * 1.32, 0, Math.PI * 2);
    ctx.fillStyle = sGrad;
    ctx.fill();
  }

  // Polished steel bearing main sphere
  const specOffsetX = -drawR * 0.34 + Math.sin(rollX * 0.45) * drawR * 0.06;
  const specOffsetY = -drawR * 0.36 + Math.sin(rollY * 0.45) * drawR * 0.06;

  const sphereGrad = ctx.createRadialGradient(
    x + specOffsetX,
    y + specOffsetY,
    drawR * 0.08,
    x,
    y,
    drawR
  );
  sphereGrad.addColorStop(0, '#ffffff');
  sphereGrad.addColorStop(0.16, '#eef3f7');
  sphereGrad.addColorStop(0.42, '#b0bcc7');
  sphereGrad.addColorStop(0.72, '#5a6673');
  sphereGrad.addColorStop(0.92, '#2d3640');
  sphereGrad.addColorStop(1, '#1e242b');

  ctx.beginPath();
  ctx.arc(x, y, drawR, 0, Math.PI * 2);
  ctx.fillStyle = sphereGrad;
  ctx.fill();

  // Warm wood reflection bouncing onto lower-right hemisphere
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, drawR, 0, Math.PI * 2);
  ctx.clip();
  const bounceGrad = ctx.createRadialGradient(
    x + drawR * 0.45,
    y + drawR * 0.55,
    drawR * 0.1,
    x + drawR * 0.35,
    y + drawR * 0.5,
    drawR * 0.9
  );
  bounceGrad.addColorStop(0, 'rgba(222, 174, 112, 0.42)');
  bounceGrad.addColorStop(1, 'rgba(222, 174, 112, 0)');
  ctx.fillStyle = bounceGrad;
  ctx.fillRect(x - drawR, y - drawR, drawR * 2, drawR * 2);
  ctx.restore();

  // Crisp secondary studio specular dot
  ctx.beginPath();
  ctx.ellipse(
    x + specOffsetX * 0.92,
    y + specOffsetY * 0.92,
    drawR * 0.24,
    drawR * 0.16,
    -Math.PI / 5,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = `rgba(255, 255, 255, ${0.86 * (1 - darken * 0.7)})`;
  ctx.fill();

  // Darken sphere as it drops deep into the hole
  if (darken > 0) {
    ctx.beginPath();
    ctx.arc(x, y, drawR, 0, Math.PI * 2);
    ctx.fillStyle = isGoalFall
      ? `rgba(235, 198, 108, ${darken * 0.35})`
      : `rgba(8, 5, 3, ${darken})`;
    ctx.fill();
  }

  // Subtle metallic contour edge
  ctx.beginPath();
  ctx.arc(x, y, drawR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(20, 24, 30, 0.32)';
  ctx.lineWidth = 0.75;
  ctx.stroke();

  ctx.restore();
}

function drawDragGuide(
  ctx: CanvasRenderingContext2D,
  dragOrigin: { x: number; y: number },
  tilt: TiltReading
): void {
  if (tilt.source !== 'drag') return;
  const maxLen = 58;
  const tx = dragOrigin.x + tilt.x * maxLen;
  const ty = dragOrigin.y + tilt.y * maxLen;

  ctx.save();
  // Anchor ring
  ctx.beginPath();
  ctx.arc(dragOrigin.x, dragOrigin.y, 12, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(56, 34, 14, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Directional line
  ctx.beginPath();
  ctx.moveTo(dragOrigin.x, dragOrigin.y);
  ctx.lineTo(tx, ty);
  ctx.strokeStyle = 'rgba(56, 34, 14, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brass thumb indicator
  ctx.beginPath();
  ctx.arc(tx, ty, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(218, 174, 92, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 34, 14, 0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

export function renderBoard(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  stage: StageConfig,
  tilt: TiltReading,
  assets: RenderAssets,
  timeSec: number,
  dragOrigin: { x: number; y: number } | null
): void {
  const { boardWidth: bw, boardHeight: bh } = stage;
  const totalW = bw + FRAME_THICKNESS * 2;
  const totalH = bh + FRAME_THICKNESS * 2;

  ctx.clearRect(0, 0, totalW, totalH);

  // Small subtle micro-shift when knocking walls heavily
  const shake = computeBoardShakeOffset(state.impactFlash, timeSec);

  ctx.save();
  ctx.translate(shake.x, shake.y);

  // 1. Recessed walnut frame
  drawOuterFrame(ctx, bw, bh, tilt);

  // 2. Playfield coordinate space inside frame
  ctx.save();
  ctx.translate(FRAME_THICKNESS, FRAME_THICKNESS);

  drawPlayfieldFloor(ctx, bw, bh, assets, tilt, state.impactFlash);
  drawStartPad(ctx, stage.start.x, stage.start.y);

  // Holes underneath ball
  for (const trap of stage.traps) {
    drawTrapHole(ctx, trap);
  }
  drawGoalHole(ctx, stage.goal, timeSec);

  // Walls cast shadows onto floor
  for (const wall of stage.walls) {
    drawWall(ctx, wall, tilt);
  }

  // Ball position / fall animation (computed by pure gameLogic module)
  const ballTransform = computeBallTransform(state);

  if (ballTransform.clipToHole) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(ballTransform.clipToHole.x, ballTransform.clipToHole.y, ballTransform.clipToHole.r + 2, 0, Math.PI * 2);
    ctx.clip();
    drawMetallicBall(
      ctx,
      ballTransform.x,
      ballTransform.y,
      state.ball.radius,
      tilt,
      state.ball.rollX,
      state.ball.rollY,
      ballTransform.fallProgress,
      ballTransform.isGoalFall
    );
    ctx.restore();
  } else {
    drawMetallicBall(
      ctx,
      ballTransform.x,
      ballTransform.y,
      state.ball.radius,
      tilt,
      state.ball.rollX,
      state.ball.rollY,
      ballTransform.fallProgress,
      ballTransform.isGoalFall
    );
  }

  // Subtle brass ripple ring on goal capture
  if (ballTransform.isGoalFall && state.fallAnim) {
    const { hole, progress } = state.fallAnim;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.r + progress * 22, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(248, 218, 128, ${(1 - progress) * 0.78})`;
    ctx.lineWidth = 2.4 * (1 - progress * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle drag guide when user tilts via mouse/touch drag
  if (dragOrigin && state.status === 'playing') {
    drawDragGuide(ctx, dragOrigin, tilt);
  }

  ctx.restore();
  ctx.restore();
}
