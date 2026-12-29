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

  function render() {
    engine.renderFrame();
  }

  const dpr = engine.bootVerification();
  global.addEventListener("resize", render);

  console.info("MARIMBA RHEOSTAT canvas initialized.", {
    width: NS.CONFIG.canvas.logicalWidth,
    height: NS.CONFIG.canvas.logicalHeight,
    dpr: dpr,
    state: engine.getState(),
    version: NS.CONFIG.version,
    levelsDefined: NS.LevelRegistry.getAll().length,
    assets: NS.CONFIG.assets,
  });
})(window);
