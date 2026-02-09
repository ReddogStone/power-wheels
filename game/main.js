import { createGameCore } from "./core.js";
import { createUI } from "./ui.js";

const game = createGameCore();
game.load();

let simulatedNowMs = game.getCurrentTimeMs();
let anchorSimMs = simulatedNowMs;
let anchorPerfMs = performance.now();

function getNowMs() {
  return simulatedNowMs;
}

function handleRestart() {
  game.resetProgress();
  simulatedNowMs = game.getCurrentTimeMs();
  anchorSimMs = simulatedNowMs;
  anchorPerfMs = performance.now();
  const snapshot = game.snapshotAt(simulatedNowMs);
  ui.render(snapshot);
}

const ui = createUI(game, getNowMs, handleRestart);

function tick(nowPerfMs) {
  simulatedNowMs = anchorSimMs + Math.floor(nowPerfMs - anchorPerfMs);
  const snapshot = game.snapshotAt(simulatedNowMs);
  ui.render(snapshot, nowPerfMs);
  requestAnimationFrame(tick);
}

window.render_game_to_text = () => {
  const s = game.snapshotAt(simulatedNowMs);
  return JSON.stringify({
    mode: "running",
    coordinateSystem: "canvas origin=(0,0) top-left; x right, y down",
    resources: {
      power: s.power,
      dPower: s.dPower,
    },
    spin: {
      isSpinning: s.isSpinning,
      spinRemaining: s.spinRemaining,
    },
    entities: {
      wheels: s.wheels,
      wheelTier: s.wheelTier,
      robots: s.robots,
    },
    costs: {
      wheel: s.wheelCost,
      robot: s.robotCost,
    },
    timeSeconds: s.totalTime,
  });
};

window.advanceTime = (ms) => {
  const deltaMs = Math.max(0, Math.floor(ms));
  anchorSimMs += deltaMs;
  simulatedNowMs = anchorSimMs;
  anchorPerfMs = performance.now();
  const snapshot = game.snapshotAt(simulatedNowMs);
  ui.render(snapshot);
};

const saveEveryMs = 5000;
setInterval(() => game.save(), saveEveryMs);

window.addEventListener("beforeunload", () => game.save());
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    game.save();
  }
});

ui.render(game.snapshotAt(simulatedNowMs));
requestAnimationFrame(tick);
