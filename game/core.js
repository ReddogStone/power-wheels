const SAVE_KEY = "powerwheels.phase1.save";

const MICRO = 1_000_000n;
const MS_PER_SEC = 1000n;

const BALANCE = {
  baseWheelRateMicroPerSec: MICRO,
  robotBoostNumerator: 1n,
  robotBoostDenominator: 5n, // 0.2
  spinDurationMs: 5000,
  compactifyRatio: 20,
  tierPowerMultiplier: 20n,
  tierCostMultiplier: 75n,
  wheelBaseCostMicro: 18n * MICRO,
  wheelGrowthNumerator: 29n,
  wheelGrowthDenominator: 25n, // 1.16
  robotBaseCostMicro: 120n * MICRO,
  robotGrowthNumerator: 127n,
  robotGrowthDenominator: 100n, // 1.27
};

function powBigInt(base, exp) {
  let result = 1n;
  let b = base;
  let e = BigInt(exp);
  while (e > 0n) {
    if (e & 1n) result *= b;
    b *= b;
    e >>= 1n;
  }
  return result;
}

function wheelCostMicro(wheels, wheelTier) {
  const n = powBigInt(BALANCE.wheelGrowthNumerator, wheels);
  const d = powBigInt(BALANCE.wheelGrowthDenominator, wheels);
  const tierMultiplier = powBigInt(BALANCE.tierCostMultiplier, wheelTier);
  return ((BALANCE.wheelBaseCostMicro * n) / d) * tierMultiplier;
}

function robotCostMicro(robots) {
  const n = powBigInt(BALANCE.robotGrowthNumerator, robots);
  const d = powBigInt(BALANCE.robotGrowthDenominator, robots);
  return (BALANCE.robotBaseCostMicro * n) / d;
}

function rateMicroPerSec(wheels, robots, wheelTier) {
  const tierMultiplier = powBigInt(BALANCE.tierPowerMultiplier, wheelTier);
  const base = BALANCE.baseWheelRateMicroPerSec * BigInt(wheels) * tierMultiplier;
  if (robots <= 0) return base;
  const robotBoostNum = BigInt(robots) * BALANCE.robotBoostNumerator;
  return (base * robotBoostNum) / BALANCE.robotBoostDenominator;
}

function toNumber(microBigInt) {
  return Number(microBigInt) / Number(MICRO);
}

function getStorage() {
  if (typeof localStorage === "undefined") return null;
  if (!localStorage || typeof localStorage.getItem !== "function") return null;
  if (typeof localStorage.setItem !== "function") return null;
  return localStorage;
}

export function createGameCore() {
  const state = {};

  function resetInMemoryState() {
    state.clockMs = 0;
    state.events = [];
    state.eventCursor = 0;
    state.powerMicro = 0n;
    state.powerRemainder = 0n;
    state.wheels = 1;
    state.wheelTier = 0;
    state.robots = 0;
    state.spinEndMs = 0;
  }

  resetInMemoryState();

  function isSpinning() {
    return state.robots > 0 || state.spinEndMs > state.clockMs;
  }

  function addProductionForTimeRange(elapsedMs) {
    if (elapsedMs <= 0) return;

    const activeMs = state.robots > 0
      ? elapsedMs
      : Math.max(0, Math.min(elapsedMs, state.spinEndMs - state.clockMs));
    if (activeMs <= 0) return;

    const rate = rateMicroPerSec(state.wheels, state.robots, state.wheelTier);
    const produced = rate * BigInt(activeMs) + state.powerRemainder;
    state.powerMicro += produced / MS_PER_SEC;
    state.powerRemainder = produced % MS_PER_SEC;
  }

  function startSpinNow() {
    state.spinEndMs = state.clockMs + BALANCE.spinDurationMs;
  }

  function resolveSystemTimeWithoutManualEvents(targetMs) {
    if (targetMs <= state.clockMs) return;
    const elapsedMs = targetMs - state.clockMs;
    addProductionForTimeRange(elapsedMs);
    state.clockMs = targetMs;
  }

  function applyEvent(event) {
    if (event.type === "SPIN_START") {
      if (state.robots === 0 && event.atMs >= state.spinEndMs) {
        startSpinNow();
      }
      return;
    }

    if (event.type === "BUY_WHEEL") {
      state.powerMicro -= event.costMicro;
      state.wheels += 1;
      return;
    }

    if (event.type === "COMPACTIFY_WHEELS") {
      state.wheels = Math.floor(state.wheels / BALANCE.compactifyRatio);
      state.wheelTier += 1;
      return;
    }

    if (event.type === "BUY_ROBOT") {
      state.powerMicro -= event.costMicro;
      state.robots += 1;
    }
  }

  function resolveStateAtTimestamp(targetMs) {
    if (targetMs < state.clockMs) return;

    while (state.eventCursor < state.events.length && state.events[state.eventCursor].atMs <= targetMs) {
      const event = state.events[state.eventCursor];
      resolveSystemTimeWithoutManualEvents(event.atMs);
      applyEvent(event);
      state.eventCursor += 1;
    }

    resolveSystemTimeWithoutManualEvents(targetMs);
  }

  function snapshot() {
    const spinning = isSpinning();
    const dPowerMicro = spinning ? rateMicroPerSec(state.wheels, state.robots, state.wheelTier) : 0n;
    const wheelCost = wheelCostMicro(state.wheels, state.wheelTier);
    const robotCost = robotCostMicro(state.robots);
    const canCompactify = state.wheels >= BALANCE.compactifyRatio;
    const compactifyResult = canCompactify ? Math.floor(state.wheels / BALANCE.compactifyRatio) : 0;

    return {
      power: toNumber(state.powerMicro),
      dPower: toNumber(dPowerMicro),
      wheels: state.wheels,
      wheelTier: state.wheelTier,
      robots: state.robots,
      totalTime: state.clockMs / 1000,
      isSpinning: spinning,
      isAutomated: state.robots > 0,
      spinRemaining: state.robots > 0
        ? 0
        : (spinning ? (state.spinEndMs - state.clockMs) / 1000 : 0),
      wheelCost: toNumber(wheelCost),
      robotCost: toNumber(robotCost),
      canCompactify,
      compactifyRatio: BALANCE.compactifyRatio,
      compactifyResult,
      canSpin: state.robots === 0 && !spinning,
      canAffordWheel: state.powerMicro >= wheelCost,
      canAffordRobot: state.powerMicro >= robotCost,
    };
  }

  function normalizeTimestampMs(atMs) {
    if (!Number.isFinite(atMs)) return state.clockMs;
    return Math.max(state.clockMs, Math.floor(atMs));
  }

  function snapshotAt(atMs) {
    resolveStateAtTimestamp(normalizeTimestampMs(atMs));
    return snapshot();
  }

  function spinAt(atMs) {
    const t = normalizeTimestampMs(atMs);
    resolveStateAtTimestamp(t);
    if (isSpinning()) return false;

    state.events.push({
      type: "SPIN_START",
      atMs: state.clockMs,
      durationMs: BALANCE.spinDurationMs,
    });

    resolveStateAtTimestamp(state.clockMs);
    return true;
  }

  function buyWheelAt(atMs) {
    const t = normalizeTimestampMs(atMs);
    resolveStateAtTimestamp(t);

    const cost = wheelCostMicro(state.wheels, state.wheelTier);
    if (state.powerMicro < cost) return false;

    state.events.push({ type: "BUY_WHEEL", atMs: state.clockMs, costMicro: cost });
    resolveStateAtTimestamp(state.clockMs);
    return true;
  }

  function buyRobotAt(atMs) {
    const t = normalizeTimestampMs(atMs);
    resolveStateAtTimestamp(t);

    const cost = robotCostMicro(state.robots);
    if (state.powerMicro < cost) return false;

    state.events.push({ type: "BUY_ROBOT", atMs: state.clockMs, costMicro: cost });
    resolveStateAtTimestamp(state.clockMs);
    return true;
  }

  function compactifyAt(atMs) {
    const t = normalizeTimestampMs(atMs);
    resolveStateAtTimestamp(t);
    if (state.wheels < BALANCE.compactifyRatio) return false;

    state.events.push({ type: "COMPACTIFY_WHEELS", atMs: state.clockMs });
    resolveStateAtTimestamp(state.clockMs);
    return true;
  }

  function save() {
    const storage = getStorage();
    if (!storage) return;
    const payload = {
      powerMicro: state.powerMicro.toString(),
      wheels: state.wheels,
      wheelTier: state.wheelTier,
      robots: state.robots,
      clockMs: state.clockMs,
      spinRemainingMs: Math.max(0, state.spinEndMs - state.clockMs),
      savedAt: Date.now(),
    };
    storage.setItem(SAVE_KEY, JSON.stringify(payload));
  }

  function load() {
    const storage = getStorage();
    if (!storage) return false;
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return false;

    try {
      const p = JSON.parse(raw);
      const wheels = Number.isFinite(p.wheels) ? Math.max(1, Math.floor(p.wheels)) : 1;
      const wheelTier = Number.isFinite(p.wheelTier) ? Math.max(0, Math.floor(p.wheelTier)) : 0;
      const robots = Number.isFinite(p.robots) ? Math.max(0, Math.floor(p.robots)) : 0;
      const clockMs = Number.isFinite(p.clockMs) ? Math.max(0, Math.floor(p.clockMs)) : 0;
      const spinRemainingMs = Number.isFinite(p.spinRemainingMs) ? Math.max(0, Math.floor(p.spinRemainingMs)) : 0;
      const powerMicro = typeof p.powerMicro === "string" ? BigInt(p.powerMicro) : 0n;

      state.clockMs = clockMs;
      state.events = [];
      state.eventCursor = 0;
      state.powerMicro = powerMicro;
      state.powerRemainder = 0n;
      state.wheels = wheels;
      state.wheelTier = wheelTier;
      state.robots = robots;
      state.spinEndMs = clockMs + spinRemainingMs;
      return true;
    } catch {
      return false;
    }
  }

  function resetProgress() {
    resetInMemoryState();
    const storage = getStorage();
    if (storage && typeof storage.removeItem === "function") {
      storage.removeItem(SAVE_KEY);
    }
  }

  return {
    balance: {
      robotBoost: Number(BALANCE.robotBoostNumerator) / Number(BALANCE.robotBoostDenominator),
      spinDuration: BALANCE.spinDurationMs / 1000,
      compactifyRatio: BALANCE.compactifyRatio,
      tierPowerMultiplier: Number(BALANCE.tierPowerMultiplier),
      tierCostMultiplier: Number(BALANCE.tierCostMultiplier),
    },
    snapshotAt,
    spinAt,
    buyWheelAt,
    buyRobotAt,
    compactifyAt,
    resetProgress,
    getCurrentTimeMs: () => state.clockMs,
    save,
    load,
  };
}
