# Phase 1 Spec: Power Wheels Prototype

## 1. Goal
Build a minimal, playable incremental game prototype with:
- Continuous power growth (not fixed 1-second ticks).
- No graphics beyond basic text and buttons.
- Core economy built around `power` and `power derivative` (`dPower`, power/sec).

This phase prioritizes simulation correctness and progression feel over visuals.

## 2. Scope
### In scope
- Single-page web app using plain HTML/CSS/JS.
- Continuous-time simulation loop using `requestAnimationFrame` + `deltaTime`.
- Core entities: wheels and robots.
- Buy buttons for wheels and robots.
- Live display of key values.
- Basic save/load (localStorage).
- Simple number formatting.

### Out of scope
- Art, animations, particles, or wheel rendering.
- Audio.
- Prestige/reset systems.
- Complex automation UI.
- Multi-resource economy.

## 2.1 Tech Stack
Use **vanilla HTML/CSS/JS with Vite**.

- Language/runtime: browser JavaScript (ES modules), no framework.
- Dev tooling: Vite dev server for fast reload and clean local workflow.
- Build/deploy: static output (`dist/`) that can be hosted anywhere.

Rationale:
- Keeps Phase 1 lightweight and simple (no React/game engine complexity).
- Gives better iteration speed than opening raw files directly (auto reload, module handling).
- Preserves an easy path to future visuals (Canvas/Pixi/Phaser) without rewriting core logic.

Minimum project commands:
- `npm create vite@latest` (vanilla template)
- `npm install`
- `npm run dev`
- `npm run build`

## 3. Core Game Model
### 3.1 State variables
- `power` (float): current currency/resource.
- `dPower` (float): current production rate, in power/sec.
- `wheels` (int): number of wheels owned.
- `robots` (int): number of robots owned.
- `totalTime` (float): total run time in seconds (for debug/stat display).

### 3.2 Design intent
- Wheels are the base production capacity.
- Robots improve effective wheel spinning speed (automation/compounding feel).
- Only one production pipeline exists in Phase 1:
  - `power <- dPower <- (wheels, robots)`

### 3.3 Production formula
Use a simple multiplicative model:

- `baseWheelRate = 1.0` power/sec per wheel
- `robotBoost = 0.25` (each robot adds +25% multiplier)
- `spinMultiplier = 1 + robots * robotBoost`
- `dPower = wheels * baseWheelRate * spinMultiplier`

Then integrate continuously:

- `power += dPower * dt`

Where `dt` is elapsed time in seconds since the previous frame.

## 4. Economy and Costs
### 4.1 Wheel cost
- `wheelBaseCost = 10`
- `wheelCostGrowth = 1.15`
- `wheelCost = wheelBaseCost * (wheelCostGrowth ^ wheels)`

### 4.2 Robot cost
- `robotBaseCost = 50`
- `robotCostGrowth = 1.25`
- `robotCost = robotBaseCost * (robotCostGrowth ^ robots)`

### 4.3 Purchase rules
- Purchase succeeds only if `power >= cost`.
- On success:
  - Subtract cost from `power`.
  - Increment purchased count.
  - Recompute `dPower` immediately.
- Costs should not be rounded in storage; UI may display rounded values.

## 5. Simulation Loop
### 5.1 Loop type
Use `requestAnimationFrame` with real elapsed time.

### 5.2 Delta-time handling
- `dt = (now - lastTime) / 1000`
- Clamp to avoid huge spikes when tab resumes:
  - `dt = Math.min(dt, 0.1)`

### 5.3 Update order per frame
1. Compute `dt`.
2. Recompute `dPower` from current wheels/robots.
3. Integrate `power += dPower * dt`.
4. Increment `totalTime += dt`.
5. Render UI.

This ensures smooth, continuous number growth.

## 6. UI Spec (No Graphics Yet)
### 6.1 Display fields
- `Power` (formatted)
- `Power/sec` (formatted)
- `Wheels` (integer)
- `Robots` (integer)
- Optional: `Run Time` (MM:SS)

### 6.2 Controls
- `Buy Wheel` button
  - Label includes current cost.
- `Buy Robot` button
  - Label includes current cost.

### 6.3 Button states
- Disabled when unaffordable.
- Enabled when affordable.
- Update every frame or at least after any state change.

### 6.4 Number formatting
- Show 2 decimals for small values.
- For large values, use suffixes (`K`, `M`, `B`, `T`) or compact formatting.
- Keep formatting readable and stable (no flickering precision changes).

## 7. Save/Load
### 7.1 Storage
Persist to `localStorage` under one key, e.g. `powerwheels.phase1.save`.

### 7.2 Save payload
- `power`
- `wheels`
- `robots`
- `totalTime`
- `savedAt` (timestamp ms)

### 7.3 Save cadence
- Autosave every 5 seconds.
- Save on page unload (`beforeunload` / `visibilitychange`).

### 7.4 Load behavior
- If save exists and is valid, restore values.
- If missing/corrupt, initialize defaults:
  - `power = 0`
  - `wheels = 1`
  - `robots = 0`
  - `totalTime = 0`

### 7.5 Offline progress (Phase 1 choice)
To keep Phase 1 simple, do **not** simulate offline gains yet.
- `savedAt` is stored now for future phase support.

## 8. Suggested File Structure
- `index.html` - layout and element IDs.
- `style.css` - minimal styling.
- `game/core.js` - state, formulas, update loop, save/load.
- `game/ui.js` - DOM bindings, formatting, button updates.
- `game/main.js` - bootstrap/wiring.

Keep game logic in `core.js` independent from DOM so rendering can be swapped later.

## 9. Balance Targets (Phase 1)
Expected early pacing (approximate):
- 0:00-1:00: first wheel purchase.
- 2:00-4:00: several wheels, visible compounding.
- 4:00-8:00: first robot purchase.
- 8:00-15:00: robots noticeably amplify growth.

If pacing is off, tune only these knobs first:
- `wheelBaseCost`
- `robotBaseCost`
- `robotBoost`
- growth multipliers (`1.15`, `1.25`)

## 10. Acceptance Criteria
Phase 1 is complete when:
1. Power increases smoothly every frame.
2. `dPower` always equals the formula from wheels and robots.
3. Buying wheel/robot updates production and costs immediately.
4. Buttons correctly disable/enable by affordability.
5. Reloading page restores save state.
6. No console errors during normal play for 10+ minutes.

## 11. Implementation Notes for Future Graphics
When visuals are added later (Canvas/Pixi/Phaser):
- Keep simulation authority in `core.js`.
- Renderer reads immutable snapshot/state each frame.
- Never embed economy formulas inside rendering code.

This preserves balance logic and enables replacing the visual layer without rewriting the game economy.
