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

    function handleCommand(command) {
      // Architectural dispatch hook for future gameplay states.
      if (!command) {
        return;
      }
      if (command.type === "TOGGLE_MUTE") {
        audio.toggleMute();
      } else if (command.type === "TOGGLE_PAUSE") {
        if (fsm.getCurrent() === NS.GameState.PLAYING) {
          fsm.transition(NS.GameState.PAUSED);
        } else if (fsm.getCurrent() === NS.GameState.PAUSED) {
          fsm.transition(NS.GameState.PLAYING);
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

    function step(dt) {
      if (!fsm.isInteractiveGameplay()) {
        return;
      }
      conveyorSystem.update(dt);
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

      if (motionEnabled) {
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
