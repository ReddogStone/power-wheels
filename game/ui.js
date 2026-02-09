function formatRuntime(totalSeconds) {
  const whole = Math.floor(totalSeconds);
  const mm = String(Math.floor(whole / 60)).padStart(2, "0");
  const ss = String(whole % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return "0";
  if (Math.abs(value) < 1000) return value.toFixed(2);
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

const WHEEL_NAMES = ["Wheel", "Mega Wheel", "Ultra Wheel", "Giga Wheel", "Sporno Wheel"];

function wheelName(tier) {
  if (tier < WHEEL_NAMES.length) return WHEEL_NAMES[tier];
  return `Tier ${tier + 1} Wheel`;
}

export function createUI(game, getNowMs, onRestart) {
  const powerEl = document.getElementById("power-value");
  const dPowerEl = document.getElementById("dpower-value");
  const wheelTypeEl = document.getElementById("wheel-type-value");
  const spinEl = document.getElementById("spin-value");
  const wheelsEl = document.getElementById("wheels-value");
  const robotsEl = document.getElementById("robots-value");
  const runtimeEl = document.getElementById("runtime-value");

  const spinBtn = document.getElementById("spin-btn");
  const buyWheelBtn = document.getElementById("buy-wheel-btn");
  const compactifyBtn = document.getElementById("compactify-btn");
  const buyRobotBtn = document.getElementById("buy-robot-btn");
  const restartBtn = document.getElementById("restart-btn");
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  let lastDrawMs = null;
  let wheelPhase = 0;

  spinBtn.addEventListener("click", () => game.spinAt(getNowMs()));
  buyWheelBtn.addEventListener("click", () => game.buyWheelAt(getNowMs()));
  compactifyBtn.addEventListener("click", () => game.compactifyAt(getNowMs()));
  buyRobotBtn.addEventListener("click", () => game.buyRobotAt(getNowMs()));
  restartBtn.addEventListener("click", () => onRestart());
  window.addEventListener("keydown", (event) => {
    if (event.code === "Space") {
      event.preventDefault();
      game.spinAt(getNowMs());
    }
  });

  function draw(snapshot, nowMs) {
    if (lastDrawMs === null) {
      lastDrawMs = nowMs;
    }
    const dt = Math.max(0, Math.min((nowMs - lastDrawMs) / 1000, 0.1));
    lastDrawMs = nowMs;

    if (snapshot.isSpinning) {
      const angularSpeed = (1 + snapshot.robots * game.balance.robotBoost) * 2.4;
      wheelPhase += angularSpeed * dt;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#f0f7f0";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const count = Math.min(snapshot.wheels, 40);
    const cols = 10;
    const spacingX = 56;
    const spacingY = 62;
    const tierVisual = Math.min(snapshot.wheelTier, 4);
    const radius = 18 + tierVisual;
    const gridWidth = (cols - 1) * spacingX + radius * 2;
    const baseX = (canvas.width - gridWidth) / 2 + radius;
    const baseY = 42;
    const angle = wheelPhase;
    const rimPalette = ["#84b895", "#5f91c8", "#7d74cf", "#c26ab0", "#cc6b6b"];
    const spokePalette = ["#2f8f4f", "#346f9e", "#5c51c2", "#af4a96", "#b64f4f"];
    const rimColor = rimPalette[tierVisual];
    const spokeColor = spokePalette[tierVisual];

    for (let i = 0; i < count; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = baseX + col * spacingX;
      const y = baseY + row * spacingY;

      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = spokeColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle + i * 0.25) * (radius - 2), y + Math.sin(angle + i * 0.25) * (radius - 2));
      ctx.stroke();

      if (snapshot.wheelTier > 0) {
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.52, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (snapshot.wheels > 40) {
      ctx.fillStyle = "#35503d";
      ctx.font = '16px "Trebuchet MS", sans-serif';
      ctx.fillText(`+${snapshot.wheels - 40} wheels`, 24, canvas.height - 20);
    }
  }

  function render(snapshot, nowMs = performance.now()) {

    powerEl.textContent = formatNumber(snapshot.power);
    dPowerEl.textContent = `${formatNumber(snapshot.dPower)}/s`;
    const currentWheelName = wheelName(snapshot.wheelTier);
    wheelTypeEl.textContent = currentWheelName;
    if (snapshot.isAutomated) {
      spinEl.textContent = "Automated by Robots";
    } else {
      spinEl.textContent = snapshot.isSpinning ? `Spinning (${snapshot.spinRemaining.toFixed(1)}s)` : "Idle";
    }
    wheelsEl.textContent = String(snapshot.wheels);
    robotsEl.textContent = String(snapshot.robots);
    runtimeEl.textContent = formatRuntime(snapshot.totalTime);

    if (snapshot.isAutomated) {
      spinBtn.textContent = `${currentWheelName} (Automated)`;
    } else if (snapshot.isSpinning) {
      spinBtn.textContent = `Spinning... (${snapshot.spinRemaining.toFixed(1)}s)`;
    } else {
      spinBtn.textContent = `Spin ${currentWheelName}s`;
    }
    spinBtn.disabled = !snapshot.canSpin;

    buyWheelBtn.textContent = `Buy ${currentWheelName} (${formatNumber(snapshot.wheelCost)})`;
    buyRobotBtn.textContent = `Buy Robot (${formatNumber(snapshot.robotCost)})`;
    compactifyBtn.textContent = snapshot.canCompactify
      ? `Compactify: ${snapshot.compactifyRatio} ${currentWheelName}s -> ${snapshot.compactifyResult} ${wheelName(snapshot.wheelTier + 1)}`
      : `Need ${snapshot.compactifyRatio} ${currentWheelName}s to Compactify`;
    buyWheelBtn.disabled = !snapshot.canAffordWheel;
    buyRobotBtn.disabled = !snapshot.canAffordRobot;
    compactifyBtn.disabled = !snapshot.canCompactify;
    compactifyBtn.style.display = snapshot.canCompactify ? "inline-block" : "none";

    draw(snapshot, nowMs);
  }

  return {
    render,
    formatNumber,
  };
}
