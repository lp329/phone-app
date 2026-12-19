/**
 * Clean walnut-and-brass overlays rendered over the labyrinth board
 * for Title, Stage Clear, and All Clear states.
 */

import React from 'react';
import { Compass, Play, RotateCcw, ArrowRight } from 'lucide-react';
import { formatTime } from '../game/gameLogic';
import { STAGES } from '../game/stages';
import type { BestTimesMap } from '../game/storage';
import type { SensorStatus } from '../game/useTiltInput';

interface TitleOverlayProps {
  sensorStatus: SensorStatus;
  onStartWithSensor: () => void;
  onStartWithoutSensor: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  sensorStatus,
  onStartWithSensor,
  onStartWithoutSensor,
}) => {
  const needsPermission = sensorStatus === 'needs_permission';

  return (
    <div className="animate-soft-fade absolute inset-0 z-20 flex flex-col items-center justify-center rounded-[14px] bg-[#1b110b]/78 p-6 text-center backdrop-blur-[3px]">
      <p className="text-xs tracking-[0.22em] text-[#e0b873]">全三面・木製迷路</p>
      <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#fbf3e6] [text-wrap:balance]">
        木製ラビリンス
      </h1>
      <p className="mt-3 max-w-[230px] text-sm leading-relaxed text-[#dfd1bc]">
        盤を傾けて金属の球を落とし穴から避け、金色の穴へ導きましょう。
      </p>

      <div className="mt-7 flex w-full max-w-[240px] flex-col gap-2.5">
        {needsPermission ? (
          <>
            <button
              type="button"
              onClick={onStartWithSensor}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#d4a14c] px-4 py-3 text-sm font-bold text-[#1e130b] transition-transform duration-150 hover:bg-[#e1b160] active:scale-[0.98]"
            >
              <Compass className="h-4 w-4 shrink-0" />
              <span>センサーを許可してスタート</span>
            </button>
            <button
              type="button"
              onClick={onStartWithoutSensor}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#d9be93]/30 bg-[#2b1d14]/80 px-4 py-2.5 text-sm font-medium text-[#efe2ce] transition-colors duration-150 hover:bg-[#3a271b]"
            >
              <span>ドラッグ・キーで遊ぶ</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onStartWithoutSensor}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#d4a14c] px-5 py-3 text-sm font-bold text-[#1e130b] transition-transform duration-150 hover:bg-[#e1b160] active:scale-[0.98]"
          >
            <Play className="h-4 w-4 shrink-0 fill-current" />
            <span>ゲームを始める</span>
          </button>
        )}
      </div>

      {sensorStatus === 'denied' && (
        <p className="mt-4 max-w-[230px] text-xs text-[#e8b89b]">
          傾きセンサーが許可されていません。画面のドラッグや矢印キーで操作できます。
        </p>
      )}

      <p className="mt-6 text-xs text-[#cbb89e]/85">
        スマホの傾き · 矢印 / WASD · 画面ドラッグ
      </p>
    </div>
  );
};

interface StageClearOverlayProps {
  stageIndex: number;
  clearTimeMs: number;
  stageFalls: number;
  bestTimeMs: number | undefined;
  isNewBest: boolean;
  onNextStage: () => void;
  onRetryStage: () => void;
}

export const StageClearOverlay: React.FC<StageClearOverlayProps> = ({
  stageIndex,
  clearTimeMs,
  stageFalls,
  bestTimeMs,
  isNewBest,
  onNextStage,
  onRetryStage,
}) => {
  const stage = STAGES[stageIndex];

  return (
    <div className="animate-soft-fade absolute inset-0 z-20 flex flex-col items-center justify-center rounded-[14px] bg-[#17100b]/82 p-6 text-center backdrop-blur-[3px]">
      <p className="text-xs tracking-[0.18em] text-[#e0b873]">{stage.title}</p>
      <h2 className="font-display mt-1.5 text-3xl font-bold text-[#fbf3e6]">
        クリア
      </h2>

      <div className="mt-5 flex w-full max-w-[240px] flex-col gap-3 border-y border-[#d9be93]/20 py-4">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-[#cbb89e]">クリアタイム</span>
          <span className="font-mono text-2xl font-semibold text-[#f8ecd8] tabular-nums">
            {formatTime(clearTimeMs)}
          </span>
        </div>

        <div className="flex items-baseline justify-between text-xs text-[#cbb89e]">
          <span>自己ベスト</span>
          <span className="font-mono text-sm text-[#e8cf9b] tabular-nums">
            {isNewBest ? '新記録 · ' : ''}
            {formatTime(bestTimeMs ?? clearTimeMs)}
          </span>
        </div>

        <div className="flex items-baseline justify-between text-xs text-[#cbb89e]">
          <span>落下回数</span>
          <span className="font-mono text-sm text-[#f3e7d3] tabular-nums">
            {stageFalls}回
          </span>
        </div>
      </div>

      <div className="mt-6 flex w-full max-w-[240px] flex-col gap-2.5">
        <button
          type="button"
          onClick={onNextStage}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#d4a14c] px-5 py-3 text-sm font-bold text-[#1e130b] transition-transform duration-150 hover:bg-[#e1b160] active:scale-[0.98]"
        >
          <span>次のステージへ</span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </button>
        <button
          type="button"
          onClick={onRetryStage}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#d9be93]/30 bg-[#2b1d14]/80 px-4 py-2.5 text-sm font-medium text-[#efe2ce] transition-colors duration-150 hover:bg-[#3a271b]"
        >
          <RotateCcw className="h-4 w-4 shrink-0" />
          <span>もう一度挑戦</span>
        </button>
      </div>
    </div>
  );
};

interface AllClearOverlayProps {
  stageTimesMs: (number | null)[];
  totalFalls: number;
  bestTimes: BestTimesMap;
  onPlayAgain: () => void;
}

export const AllClearOverlay: React.FC<AllClearOverlayProps> = ({
  stageTimesMs,
  totalFalls,
  bestTimes,
  onPlayAgain,
}) => {
  const totalTimeMs = stageTimesMs.reduce<number>(
    (acc, t) => acc + (t ?? 0),
    0
  );

  return (
    <div className="animate-soft-fade absolute inset-0 z-20 flex flex-col items-center justify-center rounded-[14px] bg-[#160f0a]/86 p-6 text-center backdrop-blur-[4px]">
      <p className="text-xs tracking-[0.2em] text-[#e0b873]">全三面 制覇</p>
      <h2 className="font-display mt-1.5 text-3xl font-bold text-[#fbf3e6]">
        見事クリア
      </h2>

      <div className="mt-5 w-full max-w-[250px] border-y border-[#d9be93]/20 py-4 text-left">
        <div className="flex items-baseline justify-between pb-3">
          <span className="text-xs text-[#cbb89e]">合計タイム</span>
          <span className="font-mono text-2xl font-semibold text-[#f8e2b2] tabular-nums">
            {formatTime(totalTimeMs)}
          </span>
        </div>

        <div className="flex flex-col gap-1.5 border-t border-[#d9be93]/12 pt-3 text-xs">
          {STAGES.map((stage, idx) => {
            const runTime = stageTimesMs[idx];
            const best = bestTimes[stage.id];
            return (
              <div key={stage.id} className="flex items-baseline justify-between">
                <span className="text-[#d6c5ad]">第{stage.id}面</span>
                <span className="font-mono text-[#f3e7d3] tabular-nums">
                  {runTime !== null ? formatTime(runTime) : '—'}
                  {best !== undefined && (
                    <span className="ml-2 text-[#bda88b]">(最速 {formatTime(best)})</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-baseline justify-between border-t border-[#d9be93]/12 pt-2.5 text-xs text-[#cbb89e]">
          <span>合計落下回数</span>
          <span className="font-mono text-sm text-[#f3e7d3] tabular-nums">
            {totalFalls}回
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onPlayAgain}
        className="mt-6 flex min-h-[48px] w-full max-w-[250px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#d4a14c] px-5 py-3 text-sm font-bold text-[#1e130b] transition-transform duration-150 hover:bg-[#e1b160] active:scale-[0.98]"
      >
        <RotateCcw className="h-4 w-4 shrink-0" />
        <span>最初から遊ぶ</span>
      </button>
    </div>
  );
};
