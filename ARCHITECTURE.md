# MARIMBA RHEOSTAT — System Architecture

> **Status:** Architecture & modular skeleton defined. Existing HTML5 Canvas verification screen is preserved; full gameplay is **not yet implemented**.

## 1. High-Level Concept

**MARIMBA RHEOSTAT** is a 2D musical-mechanical puzzle/rhythm game built with HTML5 Canvas, CSS3, and vanilla JavaScript. Signal beads travel along **conveyor lanes** through player-adjustable **rheostat nodes** before striking **marimba bars** at the end of each lane. Players tune the rheostat nodes (sliders/rotary controls) so each bead arrives within the target resonance/energy band to produce harmonic notes, build combos, and complete levels.

### Key Architectural Principles

- **Zero build step & GitHub Pages compatible:** All scripts live under `./src/` using relative paths and lowercase filenames, safe under repository subpaths (`/Marimba-Rheostat-2/`).
- **Works over both `file://` and HTTP:** Modules attach to a single global namespace (`window.MarimbaRheostat`) loaded in deterministic order via `<script defer>`, avoiding ES module CORS errors when opened locally from disk.
- **Logical coordinate space (`960 × 540`):** All layout, hitboxes, conveyors, and nodes operate in fixed logical pixels (`16:9`). Rendering scales cleanly to `devicePixelRatio` (capped at `2`), while input maps CSS pointer coordinates back to logical coordinates.
- **Data-driven levels:** Levels are declarative configuration objects validated against a shared schema. Adding or tuning a level requires editing data, not engine code.
- **Fixed-timestep simulation:** The engine uses an accumulator (`FIXED_DT = 1/60s`, clamped `dt <= 0.05s`) so bead travel, timing windows, and collision checks behave identically across refresh rates.
- **Preserved baseline:** While `state === BOOT`, `game.js` renders the original verified Canvas 2D scene unchanged.

---

## 2. Module Dependency Map

```text
index.html
├── style.css                        (theme, layout, responsive frame)
├── src/config.js                    (constants, logical size, asset paths, physics/scoring defaults)
├── src/states.js                    (GameState enum, transition rules, FSM)
├── src/levels.js                    (level schema, validator, declarative level configs)
├── src/entities/conveyor.js         (conveyor lane & signal bead factories/contracts)
├── src/entities/rheostat.js         (rheostat node types, geometry, resonance math contracts)
├── src/systems/collision.js         (pure geometric hit-testing & trigger-once helpers)
├── src/systems/input.js             (pointer/touch/keyboard normalization & interaction events)
├── src/systems/conveyorSystem.js    (spawn queue, travel, routing, exit lifecycle contract)
├── src/systems/progression.js       (scoring, combo, integrity, star rating, localStorage save)
├── src/systems/audio.js             (Web Audio & ./assets/sounds/ interface contract)
├── src/systems/renderer.js          (layered Canvas 2D render pipeline + verification scene)
├── src/core/engine.js               (fixed-timestep loop, state dispatch, system wiring)
└── game.js                          (bootstrapper: mounts canvas, initializes engine, verifies setup)
```

```mermaid
flowchart TD
    Entry["index.html / game.js"] --> Engine["core/engine.js"]
    Engine --> Config["config.js"]
    Engine --> States["states.js (FSM)"]
    Engine --> Levels["levels.js"]
    Engine --> Input["systems/input.js"]
    Engine --> ConveyorSys["systems/conveyorSystem.js"]
    Engine --> Collision["systems/collision.js"]
    Engine --> Progression["systems/progression.js"]
    Engine --> Audio["systems/audio.js"]
    Engine --> Renderer["systems/renderer.js"]
    ConveyorSys --> ConveyorEnt["entities/conveyor.js"]
    ConveyorSys --> RheostatEnt["entities/rheostat.js"]
    Collision --> RheostatEnt
    Collision --> ConveyorEnt
    Renderer --> Config
    Renderer --> States
```

---

## 3. Game States (Finite State Machine)

Defined in [src/states.js](file:///C:/Users/KPRCAS/Desktop/Marimba%20Rheostat%202/src/states.js). Only explicitly whitelisted transitions are accepted; invalid transitions are rejected with a warning.

```mermaid
stateDiagram-v2
    [*] --> BOOT
    BOOT --> VERIFICATION : canvasVerified
    BOOT --> MENU : skipVerification
    VERIFICATION --> MENU : start
    MENU --> LEVEL_SELECT : chooseLevel
    MENU --> PLAYING : quickPlay
    LEVEL_SELECT --> MENU : back
    LEVEL_SELECT --> LEVEL_INTRO : selectLevel
    LEVEL_INTRO --> PLAYING : ready
    PLAYING --> PAUSED : pause
    PAUSED --> PLAYING : resume
    PAUSED --> LEVEL_INTRO : restart
    PAUSED --> MENU : quitToMenu
    PLAYING --> LEVEL_COMPLETE : allBeadsResolved (pass)
    PLAYING --> GAME_OVER : integrityDepleted / fail
    LEVEL_COMPLETE --> LEVEL_INTRO : nextLevel / replay
    LEVEL_COMPLETE --> LEVEL_SELECT : levels
    LEVEL_COMPLETE --> MENU : menu
    GAME_OVER --> LEVEL_INTRO : retry
    GAME_OVER --> LEVEL_SELECT : levels
    GAME_OVER --> MENU : menu
```

| State | Purpose | Simulation Loop | Player Input |
| :--- | :--- | :--- | :--- |
| `BOOT` | Resolve DOM, acquire Canvas 2D context, validate modules | Inactive | Disabled |
| `VERIFICATION` | Render preserved Canvas 2D verification diagnostic screen | Inactive | Optional start hook |
| `MENU` | Title screen, play/level select/audio controls | Visual idle only | UI buttons / Enter |
| `LEVEL_SELECT` | Grid of unlocked levels, stars, and high scores | Visual idle only | UI selection / Esc |
| `LEVEL_INTRO` | Brief level cue, BPM count-in, initial node layout preview | Countdown only | Skip / Esc |
| `PLAYING` | Active conveyors, bead flow, rheostat tuning, audio cues | Fixed-timestep active | Full pointer, touch, keyboard |
| `PAUSED` | Frozen simulation & muted active node hum | Frozen | Resume / Restart / Quit |
| `LEVEL_COMPLETE` | Score breakdown, accuracy, stars earned, unlock next | Frozen | Next / Replay / Menu |
| `GAME_OVER` | Integrity depleted summary with missed-bead stats | Frozen | Retry / Levels / Menu |

---

## 4. Level Configuration Schema

Defined in [src/levels.js](file:///C:/Users/KPRCAS/Desktop/Marimba%20Rheostat%202/src/levels.js). Every level is a plain JSON-serializable object validated by `validateLevel(level)`.

```js
{
  id: "level-1",
  index: 1,
  name: "Warm Pine",
  bpm: 84,
  timeSignature: [4, 4],
  durationBeats: 32,
  integrityMax: 5,               // Missed/faulty strikes allowed before GAME_OVER
  starThresholds: {              // Required accuracy or score per star
    one: 0.55,
    two: 0.78,
    three: 0.92,
  },
  conveyors: [                   // Array of lane configs
    {
      id: "lane-a",
      label: "A",
      points: [                  // Polyline in logical canvas coords (960x540)
        { x: 96, y: 270 },
        { x: 840, y: 270 },
      ],
      speedPxPerSec: 120,        // Base travel speed (can sync to bpm later)
      spawnPattern: [            // Scheduled beads relative to level start
        { beat: 2, charge: 0.9, targetBand: [0.45, 0.65], note: "C4" },
      ],
      marimbaBar: {              // End-of-lane target resonator
        x: 848, y: 270, width: 32, height: 110,
        note: "C4", frequencyHz: 261.63,
        idealCharge: 0.55, tolerance: 0.14,
      },
    },
  ],
  rheostats: [                   // Array of player-controlled node configs
    {
      id: "node-a1",
      type: "attenuator",        // "attenuator" | "booster" | "damper" | "rotary" | "diverter"
      laneId: "lane-a",
      position: { x: 420, y: 270 },
      orientation: "vertical",   // "vertical" | "horizontal" | "radial"
      initialValue: 0.5,         // Normalized [0, 1]
      step: 0.05,                // Discrete keyboard/snap increment (0 = smooth)
      triggerRadius: 28,         // Bead activation zone on conveyor
      interactRadius: 42,        // Generous pointer/touch drag handle radius
      locked: false,
      keyBinding: "1",           // Quick-select shortcut
    },
  ],
  theme: {                       // Optional visual accents per stage
    accent: "#e2a45c",
    backgroundTint: "#1c1613",
  },
}
```

### Planned Level Progression Curve

1. **Level 1 — Warm Pine:** Single straight conveyor, 1 attenuator rheostat, wide tolerance. Teaches dragging to tune bead charge into the marimba bar band.
2. **Level 2 — Brass Rail:** Two parallel conveyors, 2 independent rheostats, moderate BPM (`96`). Teaches multitasking across lanes.
3. **Level 3 — Rosewood Split:** Introduces a `diverter` node that routes beads between upper and lower marimba bars.
4. **Level 4 — Overwound Coil:** Adds a `booster` + `damper` pair and narrower tuning bands (`±0.10`) with harmonic chord beads.
5. **Level 5 — Grand Marimba:** Three-lane polyrhythmic arrangement combining attenuators, rotary pitch-trim nodes, and a diverter.

---

## 5. Player Interaction Architecture

Defined in [src/systems/input.js](file:///C:/Users/KPRCAS/Desktop/Marimba%20Rheostat%202/src/systems/input.js).

- **Unified Pointer Events:** Uses Pointer Events (`pointerdown`, `pointermove`, `pointerup`, `pointercancel`) so mouse, trackpad, touch, and stylus share one code path.
- **Coordinate Normalization:** Converts client coordinates to logical `960 × 540` coordinates using `canvas.getBoundingClientRect()` (immune to CSS resizing and DPR changes).
- **Hit Priority & Drag Capture:** Calls `setPointerCapture` on drag start so sliding smoothly above/below a rheostat track never loses focus.
- **Keyboard Controls (Accessibility & Precision):**
  - `1`–`9` / `Tab`: Select active rheostat node.
  - `ArrowUp`/`ArrowDown` or `W`/`S`: Adjust selected node value up/down by `step` (hold `Shift` for fine adjustment).
  - `ArrowLeft`/`ArrowRight` or `A`/`D`: Cycle nodes or toggle `diverter` branch.
  - `Space` / `P` / `Escape`: Toggle pause during `PLAYING` / resume during `PAUSED`.
  - `M`: Toggle audio mute.
  - `R`: Quick restart current level when paused or in end states.
- **Action Snapshot:** Input emits clean normalized commands (`selectNode`, `setNodeValue`, `adjustNode`, `togglePause`, `toggleMute`, `pointerMove`) rather than mutating gameplay entities directly.

---

## 6. Conveyor Systems

Entities in [src/entities/conveyor.js](file:///C:/Users/KPRCAS/Desktop/Marimba%20Rheostat%202/src/entities/conveyor.js); lifecycle in [src/systems/conveyorSystem.js](file:///C:/Users/KPRCAS/Desktop/Marimba%20Rheostat%202/src/systems/conveyorSystem.js).

- **Polyline Geometry:** Each lane stores waypoints plus precomputed segment lengths and total length. Bead position is parameterized by normalized distance `distancePx` along the lane (`0` → `totalLength`), allowing straight, bent, or S-shaped tracks with constant travel speed.
- **Beat-Synced Spawn Queue:** Converts `spawnPattern` beats into target elapsed seconds (`beat * (60 / bpm)`). As `levelTimeSec` advances, due entries spawn pooled/new bead entities with initial `charge`, `targetBand`, `note`, and `triggeredNodeIds` (a `Set` preventing double-triggering).
- **Lane Routing (Diverters):** A `diverter` node holds a target branch (`0` or `1`). When a bead crosses the diverter's trigger zone, the conveyor system transfers the bead seamlessly onto the destination lane starting at the junction offset.
- **Lifecycle States for a Bead:** `QUEUED` → `TRAVELING` → `RESOLVED` (`PERFECT` | `GOOD` | `OFF_TUNE` | `MISSED`) → `REMOVED`.

---

## 7. Rheostat Nodes

Defined in [src/entities/rheostat.js](file:///C:/Users/KPRCAS/Desktop/Marimba%20Rheostat%202/src/entities/rheostat.js).

| Node Type | Effect on Passing Bead | Typical Control |
| :--- | :--- | :--- |
| `attenuator` | Reduces bead charge proportional to resistance (`charge *= 1 - value * maxAttenuation`) | Vertical / horizontal slider |
| `booster` | Amplifies weak bead charge up to clamp `[0, 1.5]` | Vertical / horizontal slider |
| `damper` | Modifies note sustain/damping and narrows resonance spread | Vertical slider |
| `rotary` | Shifts harmonic pitch/band alignment smoothly across `[0, 1]` | Radial dial |
| `diverter` | Switches bead routing between linked lane branches (`0` or `1`) | Binary toggle lever |

Every node separates:
- **Logical state:** `value` (`0..1`), `targetValue` (for smooth interpolation), `activePulse` (visual feedback on bead hit), `locked`, `selected`.
- **Geometry:** `position`, `trackLength`, `triggerRadius` (gameplay bead zone), `interactRadius` (pointer grab zone).
- **Effect contract:** `applyEffect(node, bead)` returns the transformed bead properties and visual/audio feedback event descriptor.

---

## 8. Collision Detection

Defined in [src/systems/collision.js](file:///C:/Users/KPRCAS/Desktop/Marimba%20Rheostat%202/src/systems/collision.js) as pure, stateless functions (easy to unit test in Node without a browser).

1. **Pointer → Rheostat Handle (`hitTestNodeHandle`):**
   - Uses circle distance (radial/knob) or expanded track AABB + padding (`interactRadius`), ensuring comfortable touch targets.
2. **Bead → Rheostat Trigger Zone (`checkBeadNodeCollision`):**
   - Uses **swept segment-vs-circle distance** (`distancePointToSegment`) from `(prevX, prevY)` to `(currX, currY)` against `(node.x, node.y, triggerRadius + bead.radius)`.
   - Prevents fast beads from tunneling through thin trigger zones during frame spikes.
   - Guarded by `bead.triggeredNodeIds.has(node.id)` so each bead activates a node at most once.
3. **Bead → Marimba Bar Strike (`checkBeadBarCollision`):**
   - Circle-vs-AABB intersection between bead and lane's `marimbaBar` bounds (with distance-based fallback if `distancePx >= totalLength`).
   - Evaluates strike quality via `evaluateResonance(bead.charge, bar.idealCharge, bar.tolerance)`:
     - `PERFECT`: `|diff| <= tolerance * 0.45`
     - `GOOD`: `|diff| <= tolerance`
     - `OFF_TUNE`: `|diff| > tolerance` (reduces integrity and resets combo)

---

## 9. Progression & Persistence

Defined in [src/systems/progression.js](file:///C:/Users/KPRCAS/Desktop/Marimba%20Rheostat%202/src/systems/progression.js).

- **Scoring Formula:**
  - Base points: `PERFECT = 300`, `GOOD = 150`, `OFF_TUNE = 25`, `MISSED = 0`.
  - Combo multiplier: `1 + Math.min(Math.floor(combo / 4) * 0.25, 2.0)` (capped at `3.0×`).
- **Accuracy:** Weighted ratio `(perfect * 1.0 + good * 0.7 + offTune * 0.15) / totalBeads`.
- **Integrity (Health):** Starts at `level.integrityMax`. Each `OFF_TUNE` or `MISSED` bead decrements integrity by `1`; reaching `0` transitions to `GAME_OVER`.
- **Star Rating:** Compares accuracy against `level.starThresholds` (`one`, `two`, `three`).
- **Unlocks:** Completing a level with `>= 1` star unlocks `level.index + 1`.
- **Safe Persistence:** Stores progress under `localStorage` key `"marimba_rheostat_progress_v1"`, wrapped in `try/catch` so private browsing or restricted `file://` contexts fall back cleanly to an in-memory store.

---

## 10. Audio & Asset Pipeline

Defined in [src/systems/audio.js](file:///C:/Users/KPRCAS/Desktop/Marimba%20Rheostat%202/src/systems/audio.js).

- Keeps audio assets organized under `./assets/sounds/` (relative path).
- Designed for **hybrid synthesis + samples**: Web Audio API oscillator/resonator fallback can play marimba bar pitches (`frequencyHz`) immediately even before sample files are added.
- Unlocks `AudioContext` strictly on the first user gesture to comply with browser autoplay policies.

---

## 11. Rendering Layer Order

Defined in [src/systems/renderer.js](file:///C:/Users/KPRCAS/Desktop/Marimba%20Rheostat%202/src/systems/renderer.js).

1. Background gradient & subtle calibration grid
2. Conveyor rails, directional chevrons, and junction plates
3. Marimba resonator bars & target tolerance bands
4. Rheostat tracks, trigger zones, and coil visuals
5. Traveling signal beads & charge-level glow halos
6. Interactive rheostat knobs/dials & focus rings (hovered/selected)
7. Particles, ripple rings, and hit-quality callouts
8. Minimal HUD overlay (level, score, combo, integrity pips, mute/pause buttons)
9. State overlays (`MENU`, `LEVEL_SELECT`, `LEVEL_INTRO`, `PAUSED`, `LEVEL_COMPLETE`, `GAME_OVER`)

> During `VERIFICATION`, the renderer delegates directly to `drawVerificationScene()`, keeping the initialized Canvas 2D appearance intact.
