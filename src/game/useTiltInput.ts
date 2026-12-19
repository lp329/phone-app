/**
 * Unified tilt input hook supporting:
 *  1) Mobile DeviceOrientationEvent (with iOS 13+ requestPermission flow)
 *  2) Mobile DeviceMotionEvent gravity fallback
 *  3) PC keyboard fallback (Arrow keys / WASD)
 *  4) Pointer drag virtual tilt fallback
 *
 * When porting to React Native (Expo), replace only this hook with
 * `expo-sensors` (Accelerometer / DeviceMotion) returning the same TiltReading.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { InputSource, TiltReading } from './types';

export type SensorStatus =
  | 'idle'
  | 'needs_permission'
  | 'active'
  | 'denied'
  | 'unavailable';

interface DeviceOrientationEventWithPermission extends EventTarget {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface DeviceMotionEventWithPermission extends EventTarget {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

const MAX_TILT_DEG = 24;
const DEAD_ZONE = 0.035;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function applyDeadZone(value: number): number {
  if (Math.abs(value) < DEAD_ZONE) return 0;
  const sign = Math.sign(value);
  return sign * ((Math.abs(value) - DEAD_ZONE) / (1 - DEAD_ZONE));
}

function detectInitialSensorStatus(): SensorStatus {
  if (typeof window === 'undefined') return 'unavailable';
  const hasOrientation = 'DeviceOrientationEvent' in window;
  const hasMotion = 'DeviceMotionEvent' in window;
  if (!hasOrientation && !hasMotion) return 'unavailable';

  const ori = window.DeviceOrientationEvent as unknown as
    | DeviceOrientationEventWithPermission
    | undefined;
  if (ori && typeof ori.requestPermission === 'function') {
    return 'needs_permission';
  }
  return 'idle';
}

export function useTiltInput() {
  const [sensorStatus, setSensorStatus] = useState<SensorStatus>(() =>
    detectInitialSensorStatus()
  );
  const [activeSource, setActiveSource] = useState<InputSource>('none');
  const [isCalibrated, setIsCalibrated] = useState(false);

  // High-frequency refs read directly by the 60fps canvas loop
  const tiltRef = useRef<TiltReading>({ x: 0, y: 0, source: 'none' });
  const sensorEnabledRef = useRef(false);
  const receivedOrientationRef = useRef(false);
  const rawSensorRef = useRef<{ beta: number; gamma: number } | null>(null);
  const neutralRef = useRef<{ beta: number; gamma: number } | null>(null);
  const smoothSensorRef = useRef({ x: 0, y: 0 });
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const dragTiltRef = useRef<{ x: number; y: number } | null>(null);

  const calibrateNow = useCallback(() => {
    if (rawSensorRef.current) {
      neutralRef.current = {
        beta: rawSensorRef.current.beta,
        gamma: rawSensorRef.current.gamma,
      };
      setIsCalibrated(true);
    } else {
      neutralRef.current = null;
      setIsCalibrated(false);
    }
  }, []);

  const attachSensorListeners = useCallback(() => {
    if (typeof window === 'undefined') return () => {};

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null) return;
      receivedOrientationRef.current = true;

      const beta = event.beta;
      const gamma = event.gamma;
      rawSensorRef.current = { beta, gamma };

      // Capture the user's comfortable initial holding angle on first reading
      if (!neutralRef.current) {
        neutralRef.current = {
          beta: clamp(beta, -25, 55),
          gamma: clamp(gamma, -15, 15),
        };
        setIsCalibrated(true);
      }

      const relX = (gamma - neutralRef.current.gamma) / MAX_TILT_DEG;
      const relY = (beta - neutralRef.current.beta) / MAX_TILT_DEG;

      const targetX = applyDeadZone(clamp(relX, -1, 1));
      const targetY = applyDeadZone(clamp(relY, -1, 1));

      smoothSensorRef.current.x += (targetX - smoothSensorRef.current.x) * 0.28;
      smoothSensorRef.current.y += (targetY - smoothSensorRef.current.y) * 0.28;

      if (dragTiltRef.current === null && pressedKeysRef.current.size === 0) {
        tiltRef.current = {
          x: smoothSensorRef.current.x,
          y: smoothSensorRef.current.y,
          source: 'sensor',
        };
      }
      setSensorStatus((prev) => (prev === 'active' ? prev : 'active'));
    };

    const handleMotion = (event: DeviceMotionEvent) => {
      // Only use DeviceMotion as a fallback if DeviceOrientation doesn't emit
      if (receivedOrientationRef.current) return;
      const g = event.accelerationIncludingGravity;
      if (!g || g.x === null || g.y === null) return;

      const normX = applyDeadZone(clamp(g.x / 6.2, -1, 1));
      const normY = applyDeadZone(clamp(-g.y / 6.2, -1, 1));

      smoothSensorRef.current.x += (normX - smoothSensorRef.current.x) * 0.25;
      smoothSensorRef.current.y += (normY - smoothSensorRef.current.y) * 0.25;

      if (dragTiltRef.current === null && pressedKeysRef.current.size === 0) {
        tiltRef.current = {
          x: smoothSensorRef.current.x,
          y: smoothSensorRef.current.y,
          source: 'sensor',
        };
      }
      setSensorStatus((prev) => (prev === 'active' ? prev : 'active'));
    };

    window.addEventListener('deviceorientation', handleOrientation, true);
    window.addEventListener('devicemotion', handleMotion, true);

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true);
      window.removeEventListener('devicemotion', handleMotion, true);
    };
  }, []);

  const requestSensorPermission = useCallback(async (): Promise<SensorStatus> => {
    if (typeof window === 'undefined') return 'unavailable';

    const oriCtor = window.DeviceOrientationEvent as unknown as
      | DeviceOrientationEventWithPermission
      | undefined;
    const motCtor = window.DeviceMotionEvent as unknown as
      | DeviceMotionEventWithPermission
      | undefined;

    try {
      if (oriCtor && typeof oriCtor.requestPermission === 'function') {
        const result = await oriCtor.requestPermission();
        if (result !== 'granted') {
          setSensorStatus('denied');
          return 'denied';
        }
        if (motCtor && typeof motCtor.requestPermission === 'function') {
          await motCtor.requestPermission().catch(() => 'denied');
        }
      }

      // Reset neutral baseline so the next sample calibrates cleanly
      neutralRef.current = null;
      sensorEnabledRef.current = true;
      setSensorStatus('active');
      setActiveSource('sensor');
      return 'active';
    } catch {
      setSensorStatus('denied');
      return 'denied';
    }
  }, []);

  // Attach sensor listeners whenever sensorEnabledRef turns active
  useEffect(() => {
    if (sensorStatus !== 'active' && sensorStatus !== 'idle') return;
    if (sensorStatus === 'idle') {
      // On non-iOS devices (e.g. Android Chrome), try listening passively right away
      const cleanup = attachSensorListeners();
      return cleanup;
    }
    return attachSensorListeners();
  }, [sensorStatus, attachSensorListeners]);

  // Keyboard fallback (Arrow keys + WASD)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const controlKeys = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
    ]);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!controlKeys.has(e.code)) return;
      e.preventDefault();
      pressedKeysRef.current.add(e.code);
      setActiveSource((prev) => (prev === 'keyboard' ? prev : 'keyboard'));
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (!controlKeys.has(e.code)) return;
      pressedKeysRef.current.delete(e.code);
    };

    const handleBlur = () => {
      pressedKeysRef.current.clear();
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    // Smooth keyboard tilt sampler (independent of React renders)
    let rafId = 0;
    const keyTilt = { x: 0, y: 0 };
    const sampleKeyboard = () => {
      if (dragTiltRef.current !== null) {
        tiltRef.current = {
          x: dragTiltRef.current.x,
          y: dragTiltRef.current.y,
          source: 'drag',
        };
      } else if (pressedKeysRef.current.size > 0) {
        const keys = pressedKeysRef.current;
        const targetX =
          (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) -
          (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
        const targetY =
          (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) -
          (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);

        const len = Math.hypot(targetX, targetY);
        const nx = len > 0 ? targetX / len : 0;
        const ny = len > 0 ? targetY / len : 0;

        keyTilt.x += (nx - keyTilt.x) * 0.22;
        keyTilt.y += (ny - keyTilt.y) * 0.22;

        tiltRef.current = {
          x: clamp(keyTilt.x, -1, 1),
          y: clamp(keyTilt.y, -1, 1),
          source: 'keyboard',
        };
      } else if (tiltRef.current.source === 'keyboard') {
        keyTilt.x *= 0.82;
        keyTilt.y *= 0.82;
        if (Math.abs(keyTilt.x) < 0.01 && Math.abs(keyTilt.y) < 0.01) {
          keyTilt.x = 0;
          keyTilt.y = 0;
          tiltRef.current = sensorEnabledRef.current
            ? {
                x: smoothSensorRef.current.x,
                y: smoothSensorRef.current.y,
                source: 'sensor',
              }
            : { x: 0, y: 0, source: 'none' };
        } else {
          tiltRef.current = { x: keyTilt.x, y: keyTilt.y, source: 'keyboard' };
        }
      } else if (sensorEnabledRef.current || receivedOrientationRef.current) {
        tiltRef.current = {
          x: smoothSensorRef.current.x,
          y: smoothSensorRef.current.y,
          source: 'sensor',
        };
      }
      rafId = window.requestAnimationFrame(sampleKeyboard);
    };
    rafId = window.requestAnimationFrame(sampleKeyboard);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  const setDragTilt = useCallback((x: number, y: number) => {
    dragTiltRef.current = {
      x: clamp(x, -1, 1),
      y: clamp(y, -1, 1),
    };
    tiltRef.current = {
      x: dragTiltRef.current.x,
      y: dragTiltRef.current.y,
      source: 'drag',
    };
    setActiveSource((prev) => (prev === 'drag' ? prev : 'drag'));
  }, []);

  const clearDragTilt = useCallback(() => {
    dragTiltRef.current = null;
    if (sensorEnabledRef.current || receivedOrientationRef.current) {
      tiltRef.current = {
        x: smoothSensorRef.current.x,
        y: smoothSensorRef.current.y,
        source: 'sensor',
      };
      setActiveSource('sensor');
    } else {
      tiltRef.current = { x: 0, y: 0, source: 'none' };
    }
  }, []);

  return {
    tiltRef,
    activeSource,
    sensorStatus,
    isCalibrated,
    requestSensorPermission,
    calibrateNow,
    setDragTilt,
    clearDragTilt,
  };
}
