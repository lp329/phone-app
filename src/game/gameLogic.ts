/**
 * Pure game logic & physics engine for the Wooden Labyrinth game.
 *
 * Contains:
 * - Rolling-ball physics (gravity from tilt, friction, wall/bound collisions, hole funnels)
 * - Game state transitions (start, retry, respawn, stage select/advance, fixed-step tick)
 * - Derived visual transform helpers (fall spiral, board impact shake, drag tilt mapping)
 * - Time formatting
 *
 * Zero DOM, Canvas, or React dependencies — copy this file alongside
 * `types.ts` and `stages.ts` directly into a React Native (Expo) project.
 */

import { STAGES } from './stages';
import type {
  BallRenderTransform,
  BallState,
  GameState,
  Hole,
  PhysicsEvent,
  StageConfig,
  TiltReading,
  Vec2,
  WallRect,
} from './types';

export const PHYSICS = {
  /** Gravity acceleration when board is fully tilted (px/s^2) */
  gravity: 860,
  /** Rolling friction damping per second (exponential decay) */
  friction: 0.96,
  /** Minimum bounce restitution off wooden walls */
  wallRestitution: 0.34,
  /** Hard speed cap to prevent tunneling (px/s) */
  maxSpeed: 540,
  /** Subtle edge funnel pull when ball rolls onto the bevel of a hole */
  holeFunnelFactor: 1.28,
  holeFunnelStrength: 420,
  /** Distance ratio (dist / hole.r) required to drop into trap hole */
  trapCaptureRatio: 0.62,
  /** Slightly more forgiving capture ratio for the goal hole */
  goalCaptureRatio: 0.72,
  /** Sub-steps per frame for rock-solid collision stability */
  subSteps: 3,
} as const;

const FALL_DURATION_SEC = 0.58;
const GOAL_FALL_DURATION_SEC = 0.55;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// ---------------------------------------------------------------------------
// Physics: Collision & Stepping
// ---------------------------------------------------------------------------

function resolveCircleVsRect(
  ball: BallState,
  rect: WallRect,
  restitution: number
): number {
  const closestX = clamp(ball.x, rect.x, rect.x + rect.w);
  const closestY = clamp(ball.y, rect.y, rect.y + rect.h);

  const dx = ball.x - closestX;
  const dy = ball.y - closestY;
  const distSq = dx * dx + dy * dy;
  const r = ball.radius;

  if (distSq >= r * r) {
    return 0;
  }

  let nx = 0;
  let ny = 0;
  let overlap = 0;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    ny = dy / dist;
    overlap = r - dist;
  } else {
    // Ball center is inside the rectangle; push out via the shallowest axis
    const leftPen = ball.x - rect.x;
    const rightPen = rect.x + rect.w - ball.x;
    const topPen = ball.y - rect.y;
    const bottomPen = rect.y + rect.h - ball.y;
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

    if (minPen === leftPen) {
      nx = -1;
      overlap = leftPen + r;
    } else if (minPen === rightPen) {
      nx = 1;
      overlap = rightPen + r;
    } else if (minPen === topPen) {
      ny = -1;
      overlap = topPen + r;
    } else {
      ny = 1;
      overlap = bottomPen + r;
    }
  }

  ball.x += nx * overlap;
  ball.y += ny * overlap;

  const velAlongNormal = ball.vx * nx + ball.vy * ny;
  if (velAlongNormal < 0) {
    const impactSpeed = -velAlongNormal;
    // Soften bounce on very tiny resting taps to prevent jitter
    const effectiveRestitution = impactSpeed < 35 ? 0 : restitution;
    ball.vx -= (1 + effectiveRestitution) * velAlongNormal * nx;
    ball.vy -= (1 + effectiveRestitution) * velAlongNormal * ny;
    return impactSpeed;
  }

  return 0;
}

function resolveBounds(
  ball: BallState,
  width: number,
  height: number,
  restitution: number
): number {
  let maxImpact = 0;
  const r = ball.radius;

  if (ball.x - r < 0) {
    ball.x = r;
    if (ball.vx < 0) {
      maxImpact = Math.max(maxImpact, -ball.vx);
      ball.vx = Math.abs(ball.vx) < 35 ? 0 : -ball.vx * restitution;
    }
  } else if (ball.x + r > width) {
    ball.x = width - r;
    if (ball.vx > 0) {
      maxImpact = Math.max(maxImpact, ball.vx);
      ball.vx = Math.abs(ball.vx) < 35 ? 0 : -ball.vx * restitution;
    }
  }

  if (ball.y - r < 0) {
    ball.y = r;
    if (ball.vy < 0) {
      maxImpact = Math.max(maxImpact, -ball.vy);
      ball.vy = Math.abs(ball.vy) < 35 ? 0 : -ball.vy * restitution;
    }
  } else if (ball.y + r > height) {
    ball.y = height - r;
    if (ball.vy > 0) {
      maxImpact = Math.max(maxImpact, ball.vy);
      ball.vy = Math.abs(ball.vy) < 35 ? 0 : -ball.vy * restitution;
    }
  }

  return maxImpact;
}

function applyHoleFunnel(ball: BallState, hole: Hole, dt: number): number {
  const dx = hole.x - ball.x;
  const dy = hole.y - ball.y;
  const dist = Math.hypot(dx, dy);
  const rimRadius = hole.r * PHYSICS.holeFunnelFactor;

  if (dist < rimRadius && dist > 1e-4) {
    const pull = (1 - dist / rimRadius) * PHYSICS.holeFunnelStrength;
    ball.vx += (dx / dist) * pull * dt;
    ball.vy += (dy / dist) * pull * dt;
  }

  return dist;
}

export interface StepPhysicsResult {
  ball: BallState;
  events: PhysicsEvent[];
}

/**
 * Advances the rolling ball by `dt` seconds under normalized tilt `(tiltX, tiltY)`.
 * Returns a fresh BallState and any emitted gameplay events.
 */
export function stepPhysics(
  currentBall: BallState,
  tiltX: number,
  tiltY: number,
  dt: number,
  stage: StageConfig
): StepPhysicsResult {
  const clampedDt = clamp(dt, 0, 0.05);
  const subDt = clampedDt / PHYSICS.subSteps;
  const tx = clamp(tiltX, -1, 1);
  const ty = clamp(tiltY, -1, 1);

  const ball: BallState = { ...currentBall };
  const events: PhysicsEvent[] = [];
  let strongestImpact = 0;

  for (let i = 0; i < PHYSICS.subSteps; i++) {
    // Tilt gravity
    ball.vx += tx * PHYSICS.gravity * subDt;
    ball.vy += ty * PHYSICS.gravity * subDt;

    // Smooth rolling friction
    const damping = Math.exp(-PHYSICS.friction * subDt);
    ball.vx *= damping;
    ball.vy *= damping;

    // Subtle funnel attraction on hole rims
    const goalDist = applyHoleFunnel(ball, stage.goal, subDt);
    if (goalDist < stage.goal.r * PHYSICS.goalCaptureRatio) {
      events.push({ type: 'goal_enter', hole: stage.goal });
      return { ball, events };
    }

    for (const trap of stage.traps) {
      const trapDist = applyHoleFunnel(ball, trap, subDt);
      if (trapDist < trap.r * PHYSICS.trapCaptureRatio) {
        events.push({ type: 'hole_fall', hole: trap });
        return { ball, events };
      }
    }

    // Clamp max velocity
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > PHYSICS.maxSpeed) {
      const scale = PHYSICS.maxSpeed / speed;
      ball.vx *= scale;
      ball.vy *= scale;
    }

    // Integrate position
    const dx = ball.vx * subDt;
    const dy = ball.vy * subDt;
    ball.x += dx;
    ball.y += dy;

    // Accumulate rolling phase for metallic sheen/reflection cue
    ball.rollX += dx / ball.radius;
    ball.rollY += dy / ball.radius;

    // Resolve wooden outer frame
    strongestImpact = Math.max(
      strongestImpact,
      resolveBounds(ball, stage.boardWidth, stage.boardHeight, PHYSICS.wallRestitution)
    );

    // Resolve inner wooden maze walls
    for (const wall of stage.walls) {
      strongestImpact = Math.max(
        strongestImpact,
        resolveCircleVsRect(ball, wall, PHYSICS.wallRestitution)
      );
    }
  }

  if (strongestImpact > 55) {
    events.push({
      type: 'wall_hit',
      intensity: clamp((strongestImpact - 55) / 280, 0.1, 1),
    });
  }

  return { ball, events };
}

// ---------------------------------------------------------------------------
// Game State Management
// ---------------------------------------------------------------------------

export function createBallAtStart(stage: StageConfig): BallState {
  return {
    x: stage.start.x,
    y: stage.start.y,
    vx: 0,
    vy: 0,
    radius: stage.ballRadius,
    rollX: 0,
    rollY: 0,
  };
}

export function createInitialGameState(stageIndex = 0): GameState {
  const safeIndex = clamp(stageIndex, 0, STAGES.length - 1);
  const stage = STAGES[safeIndex];
  return {
    status: 'title',
    stageIndex: safeIndex,
    ball: createBallAtStart(stage),
    elapsedMs: 0,
    stageTimesMs: STAGES.map(() => null),
    falls: 0,
    stageFalls: 0,
    fallAnim: null,
    impactFlash: 0,
  };
}

export function startGame(state: GameState, stageIndex = 0): GameState {
  const safeIndex = clamp(stageIndex, 0, STAGES.length - 1);
  const stage = STAGES[safeIndex];
  return {
    ...state,
    status: 'playing',
    stageIndex: safeIndex,
    ball: createBallAtStart(stage),
    elapsedMs: 0,
    stageFalls: 0,
    fallAnim: null,
    impactFlash: 0,
    ...(safeIndex === 0 ? { falls: 0, stageTimesMs: STAGES.map(() => null) } : {}),
  };
}

export function retryStage(state: GameState): GameState {
  const stage = STAGES[state.stageIndex];
  return {
    ...state,
    status: 'playing',
    ball: createBallAtStart(stage),
    elapsedMs: 0,
    stageFalls: 0,
    fallAnim: null,
    impactFlash: 0,
  };
}

export function respawnBallAfterFall(state: GameState): GameState {
  const stage = STAGES[state.stageIndex];
  return {
    ...state,
    status: 'playing',
    ball: createBallAtStart(stage),
    fallAnim: null,
  };
}

export function selectStage(state: GameState, stageIndex: number): GameState {
  const safeIndex = clamp(stageIndex, 0, STAGES.length - 1);
  const stage = STAGES[safeIndex];
  return {
    ...state,
    status: 'playing',
    stageIndex: safeIndex,
    ball: createBallAtStart(stage),
    elapsedMs: 0,
    stageFalls: 0,
    fallAnim: null,
    impactFlash: 0,
  };
}

export function advanceStage(state: GameState): GameState {
  const nextIndex = state.stageIndex + 1;
  if (nextIndex >= STAGES.length) {
    return startGame(state, 0);
  }
  const stage = STAGES[nextIndex];
  return {
    ...state,
    status: 'playing',
    stageIndex: nextIndex,
    ball: createBallAtStart(stage),
    elapsedMs: 0,
    stageFalls: 0,
    fallAnim: null,
    impactFlash: 0,
  };
}

export function tickGame(
  state: GameState,
  tilt: TiltReading,
  dt: number
): { state: GameState; events: PhysicsEvent[] } {
  const stage = STAGES[state.stageIndex];
  const clampedDt = clamp(dt, 0, 0.05);
  const nextFlash = Math.max(0, state.impactFlash - clampedDt * 4.5);

  if (state.status === 'falling' && state.fallAnim) {
    const progress = Math.min(1, state.fallAnim.progress + clampedDt / FALL_DURATION_SEC);
    if (progress >= 1) {
      return {
        state: {
          ...respawnBallAfterFall(state),
          impactFlash: 0,
        },
        events: [{ type: 'fall_complete' }],
      };
    }
    return {
      state: {
        ...state,
        elapsedMs: state.elapsedMs + clampedDt * 1000,
        fallAnim: { ...state.fallAnim, progress },
        impactFlash: nextFlash,
      },
      events: [],
    };
  }

  if (state.status === 'goal_falling' && state.fallAnim) {
    const progress = Math.min(1, state.fallAnim.progress + clampedDt / GOAL_FALL_DURATION_SEC);
    if (progress >= 1) {
      const updatedTimes = [...state.stageTimesMs];
      updatedTimes[state.stageIndex] = state.elapsedMs;
      const isLastStage = state.stageIndex >= STAGES.length - 1;
      return {
        state: {
          ...state,
          status: isLastStage ? 'all_clear' : 'stage_clear',
          stageTimesMs: updatedTimes,
          fallAnim: null,
          impactFlash: 0,
        },
        events: [{ type: 'goal_complete' }],
      };
    }
    return {
      state: {
        ...state,
        fallAnim: { ...state.fallAnim, progress },
        impactFlash: nextFlash,
      },
      events: [],
    };
  }

  if (state.status !== 'playing') {
    if (nextFlash !== state.impactFlash) {
      return { state: { ...state, impactFlash: nextFlash }, events: [] };
    }
    return { state, events: [] };
  }

  const { ball, events } = stepPhysics(state.ball, tilt.x, tilt.y, clampedDt, stage);

  const fellEvent = events.find((e) => e.type === 'hole_fall');
  if (fellEvent && fellEvent.type === 'hole_fall') {
    return {
      state: {
        ...state,
        status: 'falling',
        ball,
        elapsedMs: state.elapsedMs + clampedDt * 1000,
        falls: state.falls + 1,
        stageFalls: state.stageFalls + 1,
        fallAnim: {
          hole: fellEvent.hole,
          progress: 0,
          startX: ball.x,
          startY: ball.y,
        },
        impactFlash: 0.75,
      },
      events,
    };
  }

  const goalEvent = events.find((e) => e.type === 'goal_enter');
  if (goalEvent && goalEvent.type === 'goal_enter') {
    return {
      state: {
        ...state,
        status: 'goal_falling',
        ball,
        elapsedMs: state.elapsedMs + clampedDt * 1000,
        fallAnim: {
          hole: goalEvent.hole,
          progress: 0,
          startX: ball.x,
          startY: ball.y,
        },
        impactFlash: 0,
      },
      events,
    };
  }

  const wallEvent = events.find((e) => e.type === 'wall_hit');
  const wallFlash =
    wallEvent && wallEvent.type === 'wall_hit'
      ? Math.max(nextFlash, wallEvent.intensity * 0.45)
      : nextFlash;

  return {
    state: {
      ...state,
      ball,
      elapsedMs: state.elapsedMs + clampedDt * 1000,
      impactFlash: wallFlash,
    },
    events,
  };
}

// ---------------------------------------------------------------------------
// Derived Visual & Input Helpers (shared between Web Canvas and React Native)
// ---------------------------------------------------------------------------

/**
 * Computes the rendered ball coordinates and spiral-in-hole progress
 * so UI renderers only draw the resulting transform.
 */
export function computeBallTransform(state: GameState): BallRenderTransform {
  const isGoalFall = state.status === 'goal_falling';
  if ((state.status === 'falling' || state.status === 'goal_falling') && state.fallAnim) {
    const { hole, progress, startX, startY } = state.fallAnim;
    const pullEase = 1 - Math.pow(1 - progress, 3);
    const spiralAngle = progress * Math.PI * 1.4;
    const spiralRadius = (1 - pullEase) * 4;
    return {
      x: startX + (hole.x - startX) * pullEase + Math.cos(spiralAngle) * spiralRadius,
      y: startY + (hole.y - startY) * pullEase + Math.sin(spiralAngle) * spiralRadius,
      fallProgress: progress,
      isGoalFall,
      clipToHole: progress > 0.14 ? hole : null,
    };
  }

  return {
    x: state.ball.x,
    y: state.ball.y,
    fallProgress: 0,
    isGoalFall: false,
    clipToHole: null,
  };
}

/**
 * Computes the subtle board shake offset on strong wall knock / hole drop.
 */
export function computeBoardShakeOffset(impactFlash: number, timeSec: number): Vec2 {
  const shakeMag = impactFlash > 0.25 ? (impactFlash - 0.25) * 3.5 : 0;
  if (shakeMag <= 0) {
    return { x: 0, y: 0 };
  }
  return {
    x: Math.sin(timeSec * 85) * shakeMag,
    y: Math.cos(timeSec * 97) * shakeMag,
  };
}

/**
 * Converts a pointer/pan drag offset into normalized tilt vector in [-1, 1].
 */
export function computeDragTilt(
  origin: Vec2,
  current: Vec2,
  maxDragDistance = 68
): Vec2 {
  return {
    x: clamp((current.x - origin.x) / maxDragDistance, -1, 1),
    y: clamp((current.y - origin.y) / maxDragDistance, -1, 1),
  };
}

export function formatTime(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const hundredths = Math.floor((safeMs % 1000) / 10);
  const secStr = String(seconds).padStart(2, '0');
  const hunStr = String(hundredths).padStart(2, '0');
  return minutes > 0 ? `${minutes}:${secStr}.${hunStr}` : `${secStr}.${hunStr}`;
}
