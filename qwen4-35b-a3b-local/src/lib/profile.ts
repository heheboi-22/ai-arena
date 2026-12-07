/** A rendering budget picked once at startup from what the device says about itself. */
export interface DeviceProfile {
  compact: boolean;
  maxPixelRatio: number;
  shadowMapSize: number;
  rainDrops: number;
  grassTufts: number;
}

export function detectProfile(): DeviceProfile {
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 700;
  const cores = navigator.hardwareConcurrency ?? 8;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const compact = coarsePointer || smallScreen || cores <= 4 || memory <= 4;
  return {
    compact,
    maxPixelRatio: compact ? 1.5 : 2,
    shadowMapSize: compact ? 1024 : 2048,
    rainDrops: compact ? 700 : 1400,
    grassTufts: compact ? 200 : 420,
  };
}

export function reducedMotionQuery(): MediaQueryList {
  return window.matchMedia('(prefers-reduced-motion: reduce)');
}