import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { GameCanvas } from './components/GameCanvas';
import {
  AllClearOverlay,
  StageClearOverlay,
  TitleOverlay,
} from './components/GameOverlays';
import { TiltIndicator } from './components/TiltIndicator';
import { soundEngine, triggerHaptic } from './game/audio';
import {
  advanceStage,
  createInitialGameState,
  formatTime,
  retryStage,
  selectStage,
  startGame,
  tickGame,
} from './game/gameLogic';
import { STAGES } from './game/stages';
import { loadBestTimes, saveBestTime, type BestTimesMap } from './game/storage';
import type { GameState, GameStatus } from './game/types';
import { useTiltInput } from './game/useTiltInput';

const WOOD_BOARD_TEXTURE = '/src/assets/images/wood_board_maple_1797664576069.jpg';
const DESK_WALNUT_TEXTURE = '/src/assets/images/workshop_desk_walnut_1797664574569.jpg';

interface HudSnapshot {
  status: GameStatus;
  stageIndex: number;
  elapsedMs: number;
  falls: number;
  stageFalls: number;
  stageTimesMs: (number | null)[];
}

function toHudSnapshot(state: GameState): HudSnapshot {
  return {
    status: state.status,
    stageIndex: state.stageIndex,
    elapsedMs: state.elapsedMs,
    falls: state.falls,
    stageFalls: state.stageFalls,
    stageTimesMs: state.stageTimesMs,
  };
}

export default function App() {
  const gameStateRef = useRef<GameState>(createInitialGameState(0));
  const [hud, setHud] = useState<HudSnapshot>(() => toHudSnapshot(gameStateRef.current));
  const [bestTimes, setBestTimes] = useState<BestTimesMap>(() => loadBestTimes());
  const [isNewBest, setIsNewBest] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [fallNotice, setFallNotice] = useState(false);
  const lastHudSyncRef = useRef(0);
  const fallNoticeTimerRef = useRef<number | null>(null);

  const {
    tiltRef,
    activeSource,
    sensorStatus,
    requestSensorPermission,
    calibrateNow,
    setDragTilt,
    clearDragTilt,
  } = useTiltInput();

  const currentStage = STAGES[hud.stageIndex];

  const syncHudImmediate = useCallback((next: GameState) => {
    setHud(toHudSnapshot(next));
    lastHudSyncRef.current = performance.now();
  }, []);

  const clearFallNotice = useCallback(() => {
    if (fallNoticeTimerRef.current !== null) {
      window.clearTimeout(fallNoticeTimerRef.current);
      fallNoticeTimerRef.current = null;
    }
    setFallNotice(false);
  }, []);

  const handleFrame = useCallback(
    (dt: number) => {
      const prev = gameStateRef.current;
      const { state: next, events } = tickGame(prev, tiltRef.current, dt);
      gameStateRef.current = next;

      for (const evt of events) {
        if (evt.type === 'wall_hit') {
          soundEngine.playWallHit(evt.intensity);
        } else if (evt.type === 'hole_fall') {
          soundEngine.playHoleFall();
          triggerHaptic([35, 30, 50]);
          setFallNotice(true);
          if (fallNoticeTimerRef.current !== null) {
            window.clearTimeout(fallNoticeTimerRef.current);
          }
          fallNoticeTimerRef.current = window.setTimeout(() => {
            setFallNotice(false);
          }, 900);
        } else if (evt.type === 'goal_enter') {
          soundEngine.playGoalClear();
          triggerHaptic([40, 25, 70]);
        } else if (evt.type === 'fall_complete') {
          soundEngine.playRespawn();
        } else if (evt.type === 'goal_complete') {
          const clearedStage = STAGES[next.stageIndex];
          const clearTime = next.stageTimesMs[next.stageIndex];
          if (clearTime !== null) {
            const previousBest = loadBestTimes()[clearedStage.id];
            const brokeRecord = previousBest === undefined || clearTime < previousBest;
            setIsNewBest(brokeRecord);
            setBestTimes(saveBestTime(clearedStage.id, clearTime));
          }
        }
      }

      // Always sync immediately on status transitions; throttle timer display to ~20Hz
      const now = performance.now();
      if (next.status !== prev.status || next.stageFalls !== prev.stageFalls) {
        syncHudImmediate(next);
      } else if (next.status === 'playing' && now - lastHudSyncRef.current >= 50) {
        lastHudSyncRef.current = now;
        setHud(toHudSnapshot(next));
      }
    },
    [tiltRef, syncHudImmediate]
  );

  useEffect(() => {
    return () => {
      if (fallNoticeTimerRef.current !== null) {
        window.clearTimeout(fallNoticeTimerRef.current);
      }
    };
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEngine.setEnabled(next);
      if (next) soundEngine.unlock();
      return next;
    });
  }, []);

  const handleStartWithSensor = useCallback(async () => {
    soundEngine.unlock();
    await requestSensorPermission();
    setIsNewBest(false);
    clearFallNotice();
    const next = startGame(gameStateRef.current, 0);
    gameStateRef.current = next;
    syncHudImmediate(next);
  }, [requestSensorPermission, clearFallNotice, syncHudImmediate]);

  const handleStartWithoutSensor = useCallback(() => {
    soundEngine.unlock();
    setIsNewBest(false);
    clearFallNotice();
    const next = startGame(gameStateRef.current, 0);
    gameStateRef.current = next;
    syncHudImmediate(next);
  }, [clearFallNotice, syncHudImmediate]);

  const handleRetryStage = useCallback(() => {
    soundEngine.unlock();
    setIsNewBest(false);
    clearFallNotice();
    const next = retryStage(gameStateRef.current);
    gameStateRef.current = next;
    syncHudImmediate(next);
  }, [clearFallNotice, syncHudImmediate]);

  const handleSelectStage = useCallback(
    (index: number) => {
      soundEngine.unlock();
      setIsNewBest(false);
      clearFallNotice();
      const next = selectStage(gameStateRef.current, index);
      gameStateRef.current = next;
      syncHudImmediate(next);
    },
    [clearFallNotice, syncHudImmediate]
  );

  const handleNextStage = useCallback(() => {
    soundEngine.unlock();
    setIsNewBest(false);
    clearFallNotice();
    const next = advanceStage(gameStateRef.current);
    gameStateRef.current = next;
    syncHudImmediate(next);
  }, [clearFallNotice, syncHudImmediate]);

  const handlePlayAgain = useCallback(() => {
    soundEngine.unlock();
    setIsNewBest(false);
    clearFallNotice();
    const next = startGame(gameStateRef.current, 0);
    gameStateRef.current = next;
    syncHudImmediate(next);
  }, [clearFallNotice, syncHudImmediate]);

  const handleUserInteract = useCallback(() => {
    soundEngine.unlock();
  }, []);

  const currentBestMs = bestTimes[currentStage.id];
  const activeInputLabel =
    activeSource === 'sensor'
      ? '傾きセンサー'
      : activeSource === 'keyboard'
        ? '矢印 / WASD'
        : activeSource === 'drag'
          ? 'ドラッグ操作'
          : sensorStatus === 'active'
            ? '傾きセンサー'
            : '自動待機';

  return (
    <div
      className="relative flex min-h-dvh w-full flex-col bg-[#1e140e] text-[#f5ede0]"
      style={{
        backgroundImage: `radial-gradient(circle at 50% 30%, rgba(56, 36, 22, 0.35), rgba(14, 9, 6, 0.88)), url("${DESK_WALNUT_TEXTURE}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Mobile-compact single-row top bar (height <= 54px, under 15% mobile viewport cap) */}
      <header className="flex h-[52px] w-full shrink-0 items-center justify-between border-b border-[#d9be93]/14 bg-[#19100b]/70 px-4 backdrop-blur-md lg:hidden">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <span className="font-display whitespace-nowrap text-base font-bold text-[#fbf3e6]">
            第{currentStage.id}面
          </span>
          <span className="font-mono whitespace-nowrap text-base font-semibold text-[#e6c483] tabular-nums">
            {formatTime(hud.elapsedMs)}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {sensorStatus === 'active' && (
            <button
              type="button"
              onClick={calibrateNow}
              className="flex h-11 min-w-[44px] items-center justify-center whitespace-nowrap rounded-lg px-2 text-xs font-medium text-[#e7d4b6] transition-colors hover:bg-[#3a2618]"
              aria-label="基準角度をリセット"
              title="現在の角度を水平にする"
            >
              <Compass className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleRetryStage}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-[#e7d4b6] transition-colors hover:bg-[#3a2618]"
            aria-label="ステージをやり直す"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleToggleSound}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-[#e7d4b6] transition-colors hover:bg-[#3a2618]"
            aria-label={soundEnabled ? '音を消す' : '音を出す'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main workspace: centered board on mobile, balanced board + craftsman side panel on desktop */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-3 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-center lg:gap-14 lg:py-8">
        {/* Dominant visual anchor: tactile wooden maze board */}
        <section className="relative flex w-full flex-1 flex-col items-center justify-center lg:flex-initial">
          <div className="relative aspect-[360/520] h-[min(78dvh,640px)] max-h-[calc(100dvh-132px)] max-w-full lg:h-[min(86dvh,720px)] lg:max-h-[86dvh]">
            <GameCanvas
              gameStateRef={gameStateRef}
              stage={currentStage}
              tiltRef={tiltRef}
              woodTextureUrl={WOOD_BOARD_TEXTURE}
              onFrame={handleFrame}
              onDragTilt={setDragTilt}
              onClearDragTilt={clearDragTilt}
              onUserInteract={handleUserInteract}
            />

            {/* Brief non-blocking fall notice */}
            {fallNotice && hud.status === 'falling' && (
              <div className="pointer-events-none absolute bottom-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#1c1008]/88 px-4 py-1.5 text-xs font-medium text-[#f4d7b2] shadow-lg">
                落下 — スタートからやり直し
              </div>
            )}

            {/* State overlays */}
            {hud.status === 'title' && (
              <TitleOverlay
                sensorStatus={sensorStatus}
                onStartWithSensor={handleStartWithSensor}
                onStartWithoutSensor={handleStartWithoutSensor}
              />
            )}

            {hud.status === 'stage_clear' && (
              <StageClearOverlay
                stageIndex={hud.stageIndex}
                clearTimeMs={hud.stageTimesMs[hud.stageIndex] ?? hud.elapsedMs}
                stageFalls={hud.stageFalls}
                bestTimeMs={currentBestMs}
                isNewBest={isNewBest}
                onNextStage={handleNextStage}
                onRetryStage={handleRetryStage}
              />
            )}

            {hud.status === 'all_clear' && (
              <AllClearOverlay
                stageTimesMs={hud.stageTimesMs}
                totalFalls={hud.falls}
                bestTimes={bestTimes}
                onPlayAgain={handlePlayAgain}
              />
            )}
          </div>
        </section>

        {/* Desktop companion control column */}
        <aside className="hidden w-[290px] shrink-0 flex-col lg:flex">
          <div className="border-b border-[#d9be93]/18 pb-6">
            <p className="text-xs tracking-[0.2em] text-[#d8b06c]">木工玉転がし迷路</p>
            <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#fbf3e6]">
              木製ラビリンス
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#cbb89e]">
              盤面を傾けて金属の球を転がし、落とし穴を避けて金色の穴へ入れてください。
            </p>
          </div>

          {/* Live timer, falls, and spirit level */}
          <div className="flex items-center justify-between border-b border-[#d9be93]/18 py-6">
            <div>
              <p className="text-xs text-[#bfa98d]">クリアタイム</p>
              <p className="font-mono mt-1 text-3xl font-semibold text-[#f8e6be] tabular-nums">
                {formatTime(hud.elapsedMs)}
              </p>
              <p className="mt-1.5 text-xs text-[#bfa98d] tabular-nums">
                落下 {hud.stageFalls}回
                {currentBestMs !== undefined && (
                  <span> · 最速 {formatTime(currentBestMs)}</span>
                )}
              </p>
            </div>
            <TiltIndicator tiltRef={tiltRef} size={64} />
          </div>

          {/* Stage selection */}
          <div className="border-b border-[#d9be93]/18 py-6">
            <p className="mb-3 text-xs text-[#bfa98d]">ステージ選択</p>
            <div className="flex flex-col gap-1.5">
              {STAGES.map((stage, idx) => {
                const isActive = idx === hud.stageIndex;
                const best = bestTimes[stage.id];
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => handleSelectStage(idx)}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-sm transition-colors duration-150 ${
                      isActive
                        ? 'bg-[#d4a14c] font-bold text-[#1e130b]'
                        : 'text-[#e9dbc5] hover:bg-[#322116]'
                    }`}
                  >
                    <span className="truncate whitespace-nowrap">{stage.title}</span>
                    <span
                      className={`font-mono ml-2 shrink-0 text-xs tabular-nums ${
                        isActive ? 'text-[#2c1a0c]' : 'text-[#bda78b]'
                      }`}
                    >
                      {best !== undefined ? formatTime(best) : `穴${stage.traps.length}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controls & Utility actions */}
          <div className="flex flex-col gap-4 pt-6">
            <div className="flex items-center justify-between text-xs text-[#cbb89e]">
              <span>操作方法</span>
              <span className="text-[#ead5b2]">{activeInputLabel}</span>
            </div>
            <p className="text-xs leading-relaxed text-[#b8a286]">
              スマホ実機は傾きセンサー、PCブラウザでは矢印キー / WASD、または盤面ドラッグで傾けられます。
            </p>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleRetryStage}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#d9be93]/28 bg-[#281a11]/85 px-3 py-2 text-xs font-medium text-[#f0e3ce] transition-colors hover:bg-[#3a2619]"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>やり直す</span>
              </button>
              <button
                type="button"
                onClick={handleToggleSound}
                className="flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#d9be93]/28 bg-[#281a11]/85 px-3.5 py-2 text-xs font-medium text-[#f0e3ce] transition-colors hover:bg-[#3a2619]"
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="h-3.5 w-3.5 shrink-0" />
                    <span>音あり</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-3.5 w-3.5 shrink-0" />
                    <span>消音</span>
                  </>
                )}
              </button>
            </div>

            {sensorStatus === 'needs_permission' && (
              <button
                type="button"
                onClick={handleStartWithSensor}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#d4a14c]/20 px-4 py-2 text-xs font-medium text-[#f0d295] transition-colors hover:bg-[#d4a14c]/30"
              >
                <Compass className="h-4 w-4 shrink-0" />
                <span>センサーを許可</span>
              </button>
            )}
          </div>
        </aside>
      </main>

      {/* Mobile bottom bar: stage switcher + live tilt bubble */}
      <footer className="flex w-full shrink-0 items-center justify-between gap-3 border-t border-[#d9be93]/14 bg-[#19100b]/72 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-1.5">
          {STAGES.map((stage, idx) => {
            const isActive = idx === hud.stageIndex;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => handleSelectStage(idx)}
                className={`flex h-10 min-w-[44px] items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-xs font-bold transition-colors ${
                  isActive
                    ? 'bg-[#d4a14c] text-[#1e130b]'
                    : 'bg-[#2a1c13] text-[#d9c7ad] hover:bg-[#3a271b]'
                }`}
                aria-label={`${stage.title}を選択`}
              >
                第{stage.id}面
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="text-right text-[11px] leading-tight text-[#cbb89e]">
            <div>{activeInputLabel}</div>
            <div className="font-mono text-[#e5d2b3] tabular-nums">
              落下 {hud.stageFalls}
            </div>
          </div>
          <TiltIndicator tiltRef={tiltRef} size={40} />
        </div>
      </footer>
    </div>
  );
}
