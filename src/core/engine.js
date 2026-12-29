(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Core engine skeleton: owns FSM, systems, level state, and fixed-timestep loop.
   * Does not start gameplay automatically; boot() preserves the verification scene.
   */
  function createEngine(options) {
    const config = NS.CONFIG;
    const canvas = options.canvas;
    const ctx = options.ctx;
    const statusEl = options.statusEl;

    const fsm = NS.createStateMachine(NS.GameState.BOOT);
    const renderer = NS.Renderer.create(canvas, ctx);
    const conveyorSystem = NS.ConveyorSystem.create();
    const progression = NS.ProgressionSystem.create();
    const audio = NS.AudioSystem.create();

    let currentLevel = null;
    let nodes = [];
    let selectedNodeId = null;
    let draggingNodeId = null;
    let rafId = null;
    let lastTimestamp = 0;
    let accumulator = 0;
    let visualTimeSec = 0;
    let motionEnabled = true;

    const input = NS.InputSystem.create(
      canvas,
      config.canvas.logicalWidth,
      config.canvas.logicalHeight,
      { onCommand: handleCommand }
    );

    function setStatus(message, state) {
      if (!statusEl) {
        return;
      }
      statusEl.textContent = message;
      statusEl.classList.remove("status--ok", "status--error");
      if (state === "ok") {
        statusEl.classList.add("status--ok");
      } else if (state === "error") {
        statusEl.classList.add("status--error");
      }
    }

    function findNodeAtPoint(x, y) {
      for (let i = nodes.length - 1; i >= 0; i -= 1) {
        if (NS.CollisionSystem.hitTestNodeHandle(x, y, nodes[i])) {
          return nodes[i];
        }
      }
      return null;
    }

    function updateSliderFromPointer(node, x, y) {
      if (!node || node.type === NS.RheostatType.DIVERTER) {
        return;
      }
      const half = node.trackLength / 2;
      const ratio = node.orientation === "horizontal"
        ? (x - (node.position.x - half)) / node.trackLength
        : (node.position.y + half - y) / node.trackLength;
      NS.RheostatEntity.setValue(node, ratio);
    }

    function handleCommand(command) {
      if (!command) {
        return;
      }
      if (command.type === "TOGGLE_MUTE") {
        audio.toggleMute();
        return;
      }
      if (command.type === "TOGGLE_PAUSE") {
        if (fsm.getCurrent() === NS.GameState.PLAYING) {
          fsm.transition(NS.GameState.PAUSED);
        } else if (fsm.getCurrent() === NS.GameState.PAUSED) {
          fsm.transition(NS.GameState.PLAYING);
        }
        return;
      }

      if (!fsm.isInteractiveGameplay()) {
        return;
      }

      if (command.type === "POINTER_MOVE") {
        const hit = findNodeAtPoint(command.x, command.y);
        nodes.forEach(function (n) { n.hovered = Boolean(hit && n.id === hit.id); });
        updateLaneHover(command.x, command.y);
      } else if (command.type === "POINTER_DOWN") {
        const hit = findNodeAtPoint(command.x, command.y);
        nodes.forEach(function (n) { n.selected = Boolean(hit && n.id === hit.id); });
        if (hit) {
          selectedNodeId = hit.id;
          if (hit.type === NS.RheostatType.DIVERTER) {
            NS.RheostatEntity.setValue(hit, Math.round(hit.value) + 1);
            draggingNodeId = null;
          } else {
            draggingNodeId = hit.id;
            updateSliderFromPointer(hit, command.x, command.y);
          }
        } else {
          selectedNodeId = null;
          draggingNodeId = null;
        }
      } else if (command.type === "POINTER_DRAG" && draggingNodeId) {
        const node = nodes.find(function (n) { return n.id === draggingNodeId; });
        updateSliderFromPointer(node, command.x, command.y);
      } else if (command.type === "POINTER_UP") {
        draggingNodeId = null;
      } else if (command.type === "SELECT_NODE_KEY") {
        const match = nodes.find(function (n) { return n.keyBinding === command.key; });
        if (match) {
          selectedNodeId = match.id;
          nodes.forEach(function (n) { n.selected = n.id === match.id; });
        }
      } else if (command.type === "ADJUST_NODE") {
        const target = nodes.find(function (n) { return n.id === selectedNodeId; }) || nodes[0];
        if (target && target.type !== NS.RheostatType.DIVERTER) {
          NS.RheostatEntity.setValue(target, target.value + command.delta);
        }
      } else if (command.type === "CYCLE_OR_TOGGLE") {
        const target = nodes.find(function (n) { return n.id === selectedNodeId; });
        if (target && target.type === NS.RheostatType.DIVERTER) {
          NS.RheostatEntity.setValue(target, Math.round(target.value) + 1);
        } else if (nodes.length > 0) {
          const idx = nodes.findIndex(function (n) { return n.id === selectedNodeId; });
          const nextIdx = (idx + command.direction + nodes.length) % nodes.length;
          selectedNodeId = nodes[nextIdx].id;
          nodes.forEach(function (n, i) { n.selected = i === nextIdx; });
        }
      }
    }

    function loadLevel(levelId) {
      const level = NS.LevelRegistry.getById(levelId);
      if (!level) {
        console.warn("[Engine] Unknown level:", levelId);
        return false;
      }
      const validation = NS.LevelRegistry.validate(level);
      if (!validation.valid) {
        console.error("[Engine] Invalid level config:", validation.errors);
        return false;
      }
      currentLevel = level;
      nodes = level.rheostats.map(function (cfg) {
        return NS.RheostatEntity.createNode(cfg);
      });
      conveyorSystem.loadLevel(level);
      progression.resetRun(level);
      return true;
    }

    function updateLaneHover(x, y) {
      const lanes = conveyorSystem.getSnapshot().lanes;
      let hoveredId = null;
      for (let i = 0; i < lanes.length; i += 1) {
        const lane = lanes[i];
        for (let s = 0; s < lane.segments.length; s += 1) {
          const seg = lane.segments[s];
          const d = NS.CollisionSystem.distancePointToSegment(x, y, seg.start.x, seg.start.y, seg.end.x, seg.end.y);
          if (d <= 20) {
            hoveredId = lane.id;
            break;
          }
        }
        if (hoveredId) break;
      }
      lanes.forEach(function (lane) { lane.hovered = lane.id === hoveredId; });
    }

    function step(dt) {
      if (!fsm.isInteractiveGameplay()) {
        return;
      }
      conveyorSystem.update(dt, {
        nodes: nodes,
        onNodeHit: function (node, bead, effect) {
          renderer.notifyNodeHit(node, bead, effect);
          audio.playEvent("node_hit");
        },
        onBarStrike: function (lane, bead, evalRes) {
          renderer.notifyBarStrike(lane, bead, evalRes);
          if (lane.marimbaBar) {
            audio.playBarNote(lane.marimbaBar.frequencyHz, bead.charge, bead.damping);
          }
        },
      });
    }

    function renderFrame() {
      const dpr = renderer.render(
        fsm.getCurrent(),
        {
          level: currentLevel,
          nodes: nodes,
          conveyor: conveyorSystem.getSnapshot(),
          progression: progression.getRunSnapshot(),
        },
        visualTimeSec
      );
      const dprLabel = dpr.toFixed(2).replace(/\.00$/, "");
      if (fsm.getCurrent() === NS.GameState.VERIFICATION || fsm.getCurrent() === NS.GameState.BOOT) {
        setStatus(
          "Canvas 2D ready — " + config.canvas.logicalWidth + " × " + config.canvas.logicalHeight + " (DPR " + dprLabel + ")",
          "ok"
        );
      } else if (currentLevel) {
        setStatus(
          "Live Canvas 2D · " + config.canvas.logicalWidth + " × " + config.canvas.logicalHeight + " (DPR " + dprLabel + ")",
          "ok"
        );
      }
      return dpr;
    }

    function tick(timestamp) {
      if (lastTimestamp === 0) {
        lastTimestamp = timestamp;
      }
      const rawDt = (timestamp - lastTimestamp) / 1000;
      lastTimestamp = timestamp;
      const frameDt = Math.min(Math.max(rawDt, 0), config.loop.maxFrameDt);

      if (motionEnabled && fsm.getCurrent() !== NS.GameState.PAUSED) {
        visualTimeSec += frameDt;
      }

      accumulator += frameDt;
      while (accumulator >= config.loop.fixedDt) {
        step(config.loop.fixedDt);
        accumulator -= config.loop.fixedDt;
      }

      renderFrame();
      rafId = global.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (rafId !== null) {
        return;
      }
      lastTimestamp = 0;
      accumulator = 0;
      rafId = global.requestAnimationFrame(tick);
    }

    function stopLoop() {
      if (rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function bootVerification() {
      fsm.transition(NS.GameState.VERIFICATION);
      const dpr = renderFrame();
      return dpr;
    }

    function bootShowcase(levelId) {
      if (fsm.getCurrent() === NS.GameState.BOOT) {
        fsm.transition(NS.GameState.MENU);
      } else if (fsm.getCurrent() === NS.GameState.VERIFICATION) {
        fsm.transition(NS.GameState.MENU);
      }
      loadLevel(levelId || "level-3");
      input.mount();
      const dpr = renderFrame();
      startLoop();
      return dpr;
    }

    function setMotionEnabled(enabled) {
      motionEnabled = Boolean(enabled);
      return motionEnabled;
    }

    return {
      bootVerification: bootVerification,
      bootShowcase: bootShowcase,
      loadLevel: loadLevel,
      step: step,
      renderFrame: renderFrame,
      startLoop: startLoop,
      stopLoop: stopLoop,
      setMotionEnabled: setMotionEnabled,
      isMotionEnabled: function () { return motionEnabled; },
      transition: fsm.transition,
      getState: fsm.getCurrent,
      getCurrentLevel: function () { return currentLevel; },
      setLaneSpeed: function (laneId, mult) { return conveyorSystem.setLaneSpeed(laneId, mult); },
      setGlobalSpeed: function (mult) { return conveyorSystem.setGlobalSpeed(mult); },
      toggleLaneDirection: function (laneId) { return conveyorSystem.toggleLaneDirection(laneId); },
      getConveyorSnapshot: function () { return conveyorSystem.getSnapshot(); },
      mountInput: input.mount,
      unmountInput: input.unmount,
      systems: Object.freeze({
        fsm: fsm,
        renderer: renderer,
        conveyor: conveyorSystem,
        progression: progression,
        audio: audio,
        input: input,
      }),
    };
  }

  NS.Engine = Object.freeze({
    create: createEngine,
  });
})(window);
