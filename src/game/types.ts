/**
 * Pure TypeScript domain types for the Wooden Labyrinth game.
 * No DOM or browser APIs are referenced so this module can be
 * copied directly into a React Native (Expo) project.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Hole {
  x: number;
  y: number;
  r: number;
}

export interface StageConfig {
  id: number;
  title: string;
  subtitle: string;
  parSeconds: number;
  boardWidth: number;
  boardHeight: number;
  ballRadius: number;
  start: Vec2;
  goal: Hole;
  walls: WallRect[];
  traps: Hole[];
}

export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** Roll rotation accumulated for visual realism */
  rollX: number;
  rollY: number;
}

export type GameStatus =
  | 'title'
  | 'playing'
  | 'falling'
  | 'goal_falling'
  | 'stage_clear'
  | 'all_clear';

export type PhysicsEvent =
  | { type: 'wall_hit'; intensity: number }
  | { type: 'hole_fall'; hole: Hole }
  | { type: 'goal_enter'; hole: Hole }
  | { type: 'fall_complete' }
  | { type: 'goal_complete' };

export interface FallAnimation {
  hole: Hole;
  progress: number; // 0..1
  startX: number;
  startY: number;
}

export interface GameState {
  status: GameStatus;
  stageIndex: number;
  ball: BallState;
  elapsedMs: number;
  stageTimesMs: (number | null)[];
  falls: number;
  stageFalls: number;
  fallAnim: FallAnimation | null;
  /** Visual ripple or impact pulse when hitting a wall (0..1) */
  impactFlash: number;
}

export type InputSource = 'sensor' | 'keyboard' | 'drag' | 'none';

export interface TiltReading {
  /** Normalized horizontal tilt in [-1, 1] (+1 = right) */
  x: number;
  /** Normalized vertical tilt in [-1, 1] (+1 = down) */
  y: number;
  source: InputSource;
}

export interface BallRenderTransform {
  x: number;
  y: number;
  fallProgress: number;
  isGoalFall: boolean;
  clipToHole: Hole | null;
}
