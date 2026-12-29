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
    let lastStrike = null;
    const changeListeners = new Set();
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

    function emitChange(reason) {
      const snap = getTelemetrySnapshot();
      changeListeners.forEach(function (fn) {
        fn(reason, snap);
      });
    }

    function applyRheostatCoupling(reason) {
      conveyorSystem.syncRheostatCoupling(nodes);
      emitChange(reason || "rheostat");
    }

    function setCursor(mode) {
      if (canvas && canvas.style) {
        canvas.style.cursor = mode;
      }
    }

    function getTelemetrySnapshot() {
      const run = progression.getRunSnapshot();
      const accuracy = progression.getAccuracy();
      const tracking = conveyorSystem.getTrackingStats();
      const targetHits = currentLevel && currentLevel.objective ? currentLevel.objective.targetHits : 0;
      const activeNode = nodes.find(function (n) { return n.id === selectedNodeId; }) || nodes[0] || null;
      return {
        score: run.score,
        combo: run.combo,
        multiplier: run.multiplier,
        accuracy: accuracy,
        integrity: run.integrity,
        integrityMax: run.integrityMax,
        collisions: run.collisions || 0,
        elapsedSec: tracking ? conveyorSystem.getSnapshot().levelTimeSec : 0,
        globalSpeedMult: conveyorSystem.getGlobalSpeed(),
        avgSpeedPxPerSec: (function () {
          const lanes = conveyorSystem.getSnapshot().lanes;
          if (!lanes.length) return 0;
          const sum = lanes.reduce(function (acc, l) { return acc + (l.speedPxPerSec || 0); }, 0);
          return Math.round(sum / lanes.length);
        })(),
        goal: targetHits > 0 ? {
          current: progression.getTunedHits(),
          target: targetHits,
          description: currentLevel.objective.description || "",
        } : null,
        tracking: tracking,
        lastStrike: lastStrike,
        activeNode: activeNode ? {
          id: activeNode.id,
          type: activeNode.type,
          keyBinding: activeNode.keyBinding,
          value: activeNode.value,
          resistance: NS.RheostatEntity.getResistance(activeNode),
          pitchOffset: NS.RheostatEntity.getPitchOffsetSemitones(activeNode),
          coupledSpeedMult: activeNode.coupledSpeedMult,
          coupledSpeedPxPerSec: activeNode.coupledSpeedPxPerSec,
        } : null,
      };
    }

    function resetRheostats() {
      nodes.forEach(function (n) {
        NS.RheostatEntity.resetNode(n);
      });
      applyRheostatCoupling("reset");
      audio.playEvent("switch");
      renderFrame();
    }

    function resetRunStats() {
      if (currentLevel) {
        progression.resetRun(currentLevel);
      }
      lastStrike = null;
      emitChange("reset_run");
    }

    function findNodeAtPoint(x, y) {
      for (let i = nodes.length - 1; i >= 0; i -= 1) {
        if (NS.CollisionSystem.hitTestNodeHandle(x, y, nodes[i])) {
          return nodes[i];
        }
      }
      return null;
    }

    function isDampenerLocked() {
      const snap = conveyorSystem.getSnapshot();
      return Boolean(snap.dampener && snap.dampener.phase === "ACTIVE");
    }

    function updateSliderFromPointer(node, x, y) {
      if (!node || node.type === NS.RheostatType.DIVERTER || isDampenerLocked()) {
        return;
      }
      const half = node.trackLength / 2;
      const ratio = node.orientation === "horizontal"
        ? (x - (node.position.x - half)) / node.trackLength
        : (node.position.y + half - y) / node.trackLength;
      const prev = node.value;
      NS.RheostatEntity.setValue(node, ratio);
      if (node.value !== prev) {
        applyRheostatCoupling("drag");
        audio.playEvent("tune_tick", node.value);
      }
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
        setCursor(hit ? (hit.type === NS.RheostatType.DIVERTER ? "pointer" : "grab") : "default");
        updateLaneHover(command.x, command.y);
      } else if (command.type === "POINTER_DOWN") {
        audio.unlock();
        const hit = findNodeAtPoint(command.x, command.y);
        nodes.forEach(function (n) { n.selected = Boolean(hit && n.id === hit.id); });
        if (hit) {
          selectedNodeId = hit.id;
          if (isDampenerLocked()) {
            audio.playEvent("collision");
            emitChange("dampener_locked");
            return;
          }
          if (hit.type === NS.RheostatType.DIVERTER) {
            NS.RheostatEntity.setValue(hit, Math.round(hit.value) + 1);
            applyRheostatCoupling("toggle");
            audio.playEvent("switch");
            draggingNodeId = null;
            setCursor("pointer");
          } else {
            draggingNodeId = hit.id;
            setCursor("grabbing");
            updateSliderFromPointer(hit, command.x, command.y);
          }
          emitChange("select");
        } else {
          selectedNodeId = null;
          draggingNodeId = null;
          setCursor("default");
        }
      } else if (command.type === "POINTER_DRAG" && draggingNodeId) {
        const node = nodes.find(function (n) { return n.id === draggingNodeId; });
        updateSliderFromPointer(node, command.x, command.y);
      } else if (command.type === "POINTER_UP") {
        draggingNodeId = null;
        const hit = findNodeAtPoint(command.x, command.y);
        setCursor(hit ? (hit.type === NS.RheostatType.DIVERTER ? "pointer" : "grab") : "default");
      } else if (command.type === "POINTER_WHEEL") {
        audio.unlock();
        if (isDampenerLocked()) {
          audio.playEvent("collision");
          return;
        }
        const hit = findNodeAtPoint(command.x, command.y);
        if (hit) {
          selectedNodeId = hit.id;
          nodes.forEach(function (n) { n.selected = n.id === hit.id; });
          if (hit.type === NS.RheostatType.DIVERTER) {
            NS.RheostatEntity.setValue(hit, Math.round(hit.value) + (command.delta > 0 ? 1 : -1));
            audio.playEvent("switch");
          } else {
            NS.RheostatEntity.setValue(hit, hit.value + command.delta);
            audio.playEvent("tune_tick", hit.value);
          }
          applyRheostatCoupling("wheel");
        }
      } else if (command.type === "RESTART_LEVEL") {
        resetRheostats();
      } else if (command.type === "SELECT_NODE_KEY") {
        const match = nodes.find(function (n) { return n.keyBinding === command.key; });
        if (match) {
          selectedNodeId = match.id;
          nodes.forEach(function (n) { n.selected = n.id === match.id; });
          audio.playEvent("tune_tick", match.value);
          emitChange("select");
        }
      } else if (command.type === "ADJUST_NODE") {
        audio.unlock();
        if (isDampenerLocked()) {
          audio.playEvent("collision");
          return;
        }
        const target = nodes.find(function (n) { return n.id === selectedNodeId; }) || nodes[0];
        if (target) {
          selectedNodeId = target.id;
          nodes.forEach(function (n) { n.selected = n.id === target.id; });
          if (target.type !== NS.RheostatType.DIVERTER) {
            NS.RheostatEntity.setValue(target, target.value + command.delta);
            applyRheostatCoupling("key");
            audio.playEvent("tune_tick", target.value);
          }
        }
      } else if (command.type === "CYCLE_OR_TOGGLE") {
        const target = nodes.find(function (n) { return n.id === selectedNodeId; });
        if (target && target.type === NS.RheostatType.DIVERTER) {
          NS.RheostatEntity.setValue(target, Math.round(target.value) + 1);
          applyRheostatCoupling("toggle");
          audio.playEvent("switch");
        } else if (nodes.length > 0) {
          const idx = nodes.findIndex(function (n) { return n.id === selectedNodeId; });
          const nextIdx = (idx + command.direction + nodes.length) % nodes.length;
          selectedNodeId = nodes[nextIdx].id;
          nodes.forEach(function (n, i) { n.selected = i === nextIdx; });
          emitChange("select");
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
      selectedNodeId = nodes.length > 0 ? nodes[0].id : null;
      if (nodes.length > 0) {
        nodes[0].selected = true;
      }
      lastStrike = null;
      conveyorSystem.loadLevel(level);
      progression.resetRun(level);
      applyRheostatCoupling("load");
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
        timeSec: visualTimeSec,
        nodes: nodes,
        onBeadSpawn: function (lane, bead) {
          renderer.notifyBeadSpawn(lane, bead);
          emitChange("spawn");
        },
        onDirectionChange: function (lane, bead, newDir) {
          renderer.notifyDirectionChange(lane, bead, newDir);
          audio.playEvent("switch");
          emitChange("direction");
        },
        onTideChange: function () {
          audio.playEvent("switch");
          emitChange("tide");
        },
        onDampenerPhaseChange: function (newPhase) {
          if (newPhase === "ACTIVE") {
            draggingNodeId = null;
            audio.playEvent("dampener_active");
          } else if (newPhase === "WARN") {
            audio.playEvent("dampener_warn");
          }
          emitChange("dampener");
        },
        onBeadReroute: function (fromLane, toLane, bead, node) {
          renderer.notifyBeadReroute(fromLane, toLane, bead, node);
          audio.playEvent("switch");
          emitChange("reroute");
        },
        onObstacleCollision: function (obs, bead) {
          progression.recordObstacleCollision();
          renderer.notifyObstacleCollision(obs, bead);
          audio.playEvent("collision");
          emitChange("collision");
          if (progression.isFailed()) {
            fsm.transition(NS.GameState.GAME_OVER, {
              reason: "Conveyor integrity depleted by obstacle collisions.",
              obstacleId: obs.id,
            });
          }
        },
        onNodeHit: function (node, bead, effect) {
          renderer.notifyNodeHit(node, bead, effect);
          audio.playEvent("node_hit", effect ? effect.pitchDelta : 0);
        },
        onBarStrike: function (lane, bead, evalRes) {
          renderer.notifyBarStrike(lane, bead, evalRes);
          progression.recordOutcome(evalRes.quality);
          lastStrike = {
            note: lane.marimbaBar ? lane.marimbaBar.note : "",
            quality: evalRes.quality,
            tendency: evalRes.tendency,
            struckHz: evalRes.struckHz,
            pitchOffset: evalRes.pitchOffset,
          };
          if (lane.marimbaBar) {
            audio.playBarNote(evalRes.struckHz || lane.marimbaBar.frequencyHz, bead.charge, bead.damping);
          }
          if (currentLevel && currentLevel.objective && progression.getTunedHits() >= currentLevel.objective.targetHits) {
            const summary = progression.finalizeLevel(currentLevel);
            audio.playEvent("level_complete");
            emitChange("win");
            fsm.transition(NS.GameState.LEVEL_COMPLETE, summary);
            return;
          }
          emitChange("strike");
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

    function retryCurrentLevel() {
      if (!currentLevel) {
        return false;
      }
      loadLevel(currentLevel.id);
      const curState = fsm.getCurrent();
      if (curState === NS.GameState.PLAYING) {
        renderFrame();
        return true;
      }
      if (curState === NS.GameState.GAME_OVER || curState === NS.GameState.LEVEL_COMPLETE || curState === NS.GameState.PAUSED) {
        fsm.transition(NS.GameState.LEVEL_INTRO, { levelId: currentLevel.id });
      }
      return fsm.transition(NS.GameState.PLAYING);
    }

    return {
      bootVerification: bootVerification,
      bootShowcase: bootShowcase,
      loadLevel: loadLevel,
      retryCurrentLevel: retryCurrentLevel,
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
      getTelemetrySnapshot: getTelemetrySnapshot,
      getNodes: function () { return nodes.slice(); },
      resetRheostats: resetRheostats,
      resetRunStats: resetRunStats,
      subscribeChange: function (fn) {
        changeListeners.add(fn);
        return function () { changeListeners.delete(fn); };
      },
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
