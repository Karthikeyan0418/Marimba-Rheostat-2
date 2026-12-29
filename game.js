(function (global) {
  "use strict";

  const NS = global.MarimbaRheostat;
  const canvas = document.getElementById("gameCanvas");
  const statusEl = document.getElementById("canvasStatus");

  function setError(message) {
    if (!statusEl) {
      return;
    }
    statusEl.textContent = message;
    statusEl.classList.remove("status--ok");
    statusEl.classList.add("status--error");
  }

  if (!canvas || typeof canvas.getContext !== "function") {
    setError("Error: HTML5 Canvas element is unavailable.");
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    setError("Error: Could not initialize 2D rendering context.");
    return;
  }

  if (!NS || !NS.Engine || !NS.CONFIG || !NS.LevelRegistry) {
    setError("Error: One or more game architecture modules failed to load.");
    return;
  }

  const engine = NS.Engine.create({
    canvas: canvas,
    ctx: ctx,
    statusEl: statusEl,
  });

  // Expose initialized engine for debugging and future gameplay boot hooks.
  NS.engine = engine;

  // Wire responsive stage visual preview selector buttons
  const stageButtons = Array.from(document.querySelectorAll("[data-level-id]"));

  function syncStageButtons(activeLevelId) {
    stageButtons.forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-level-id") === activeLevelId);
    });
  }

  stageButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      const levelId = btn.getAttribute("data-level-id");
      if (!levelId) {
        return;
      }
      engine.loadLevel(levelId);
      syncStageButtons(levelId);
      if (menuUI && typeof menuUI.renderConveyorControls === "function") {
        menuUI.renderConveyorControls();
      }
      engine.renderFrame();
    });
  });

  // Wire motion pause/resume toggle with prefers-reduced-motion respect
  const motionBtn = document.getElementById("toggleMotionBtn");
  const prefersReducedMotion =
    typeof global.matchMedia === "function" &&
    global.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let menuUI = null;

  function syncMotionButton() {
    if (!motionBtn) {
      return;
    }
    const enabled = engine.isMotionEnabled();
    motionBtn.textContent = enabled ? "Pause Motion" : "Resume Motion";
    motionBtn.setAttribute("aria-pressed", enabled ? "false" : "true");
    if (menuUI) {
      menuUI.syncSettingsUI();
    }
  }

  if (prefersReducedMotion) {
    engine.setMotionEnabled(false);
  }
  syncMotionButton();

  if (motionBtn) {
    motionBtn.addEventListener("click", function () {
      engine.setMotionEnabled(!engine.isMotionEnabled());
      syncMotionButton();
    });
  }

  const dpr = engine.bootShowcase("level-3");

  if (NS.MenuUI && typeof NS.MenuUI.create === "function") {
    menuUI = NS.MenuUI.create(engine, {
      onStageChange: syncStageButtons,
      onMotionChange: syncMotionButton,
    });
    NS.menuUI = menuUI;
  }

  global.addEventListener("resize", function () {
    engine.renderFrame();
  });

  console.info("MARIMBA RHEOSTAT amphitheater showcase initialized.", {
    width: NS.CONFIG.canvas.logicalWidth,
    height: NS.CONFIG.canvas.logicalHeight,
    dpr: dpr,
    state: engine.getState(),
    version: NS.CONFIG.version,
    levelsDefined: NS.LevelRegistry.getAll().length,
    motionEnabled: engine.isMotionEnabled(),
    menuMounted: Boolean(menuUI),
    assets: NS.CONFIG.assets,
  });
})(window);
