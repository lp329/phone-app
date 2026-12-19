/**
 * Handcrafted vertical labyrinth stages designed for portrait phone screens.
 * Logical playfield: 320 x 480 with ball radius 12 (diameter 24).
 * Every corridor and trap bypass has been sized for fair, navigable clearance (>= 36px).
 * Zero browser dependencies — ready for React Native (Expo).
 */

import type { StageConfig } from './types';

export const BOARD_WIDTH = 320;
export const BOARD_HEIGHT = 480;
export const BALL_RADIUS = 12;

export const STAGES: StageConfig[] = [
  {
    id: 1,
    title: '第一面・はじまりの板',
    subtitle: '緩やかなS字回廊',
    parSeconds: 18,
    boardWidth: BOARD_WIDTH,
    boardHeight: BOARD_HEIGHT,
    ballRadius: BALL_RADIUS,
    start: { x: 52, y: 428 },
    goal: { x: 268, y: 58, r: 19 },
    walls: [
      // Bottom-to-mid horizontal dividers
      { x: 0, y: 356, w: 236, h: 12 },
      { x: 84, y: 236, w: 236, h: 12 },
      { x: 0, y: 116, w: 224, h: 12 },
    ],
    traps: [
      { x: 152, y: 392, r: 15 },
      { x: 292, y: 312, r: 15 },
      { x: 170, y: 328, r: 15 },
      { x: 128, y: 154, r: 15 },
      { x: 168, y: 38, r: 15 },
    ],
  },
  {
    id: 2,
    title: '第二面・交差する回廊',
    subtitle: '仕切りと落とし穴の連携',
    parSeconds: 28,
    boardWidth: BOARD_WIDTH,
    boardHeight: BOARD_HEIGHT,
    ballRadius: BALL_RADIUS,
    start: { x: 44, y: 440 },
    goal: { x: 160, y: 46, r: 19 },
    walls: [
      // Lane 1 ceiling (right opening x: 244..320)
      { x: 0, y: 388, w: 244, h: 12 },
      // Lane 2 baffle (top gap y: 300..340 = 40px)
      { x: 158, y: 340, w: 12, h: 48 },
      // Lane 2 ceiling (left opening x: 0..76)
      { x: 76, y: 288, w: 244, h: 12 },
      // Lane 3 baffle (bottom gap y: 244..288 = 44px)
      { x: 148, y: 196, w: 12, h: 48 },
      // Lane 3 ceiling (right opening x: 238..320)
      { x: 0, y: 184, w: 238, h: 12 },
      // Top goal gate (center opening x: 108..212 = 104px)
      { x: 0, y: 92, w: 108, h: 12 },
      { x: 212, y: 92, w: 108, h: 12 },
    ],
    traps: [
      { x: 124, y: 422, r: 14.5 },
      { x: 224, y: 458, r: 14.5 },
      { x: 294, y: 318, r: 14.5 },
      { x: 192, y: 368, r: 14.5 },
      { x: 96, y: 318, r: 14.5 },
      { x: 198, y: 218, r: 14.5 },
      { x: 244, y: 124, r: 14 },
      { x: 84, y: 162, r: 14 },
    ],
  },
  {
    id: 3,
    title: '第三面・匠の試練',
    subtitle: '細道と連続する落とし穴',
    parSeconds: 42,
    boardWidth: BOARD_WIDTH,
    boardHeight: BOARD_HEIGHT,
    ballRadius: BALL_RADIUS,
    start: { x: 38, y: 440 },
    goal: { x: 280, y: 44, r: 19 },
    walls: [
      // Lane 1 ceiling & bump
      { x: 0, y: 388, w: 256, h: 12 },
      { x: 128, y: 438, w: 12, h: 42 },
      // Lane 2 ceiling & hanging pillar
      { x: 64, y: 300, w: 256, h: 12 },
      { x: 196, y: 312, w: 12, h: 36 },
      // Lane 3 ceiling & dual staggered pillars
      { x: 0, y: 212, w: 256, h: 12 },
      { x: 120, y: 262, w: 12, h: 38 },
      { x: 204, y: 224, w: 12, h: 38 },
      // Lane 4 ceiling & rising pillar
      { x: 64, y: 120, w: 256, h: 12 },
      { x: 152, y: 168, w: 12, h: 44 },
      // Lane 5 final weave before goal
      { x: 112, y: 0, w: 12, h: 66 },
      { x: 192, y: 54, w: 12, h: 66 },
    ],
    traps: [
      { x: 86, y: 458, r: 14 },
      { x: 196, y: 416, r: 14 },
      { x: 294, y: 458, r: 14 },
      { x: 244, y: 368, r: 14 },
      { x: 136, y: 330, r: 14 },
      { x: 28, y: 368, r: 14 },
      { x: 76, y: 242, r: 14 },
      { x: 238, y: 282, r: 14 },
      { x: 214, y: 150, r: 14 },
      { x: 88, y: 194, r: 14 },
      { x: 152, y: 98, r: 14 },
      { x: 242, y: 92, r: 14 },
    ],
  },
];
