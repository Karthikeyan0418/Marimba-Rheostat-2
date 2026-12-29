(function () {
  "use strict";

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;

  // Relative asset directories for GitHub Pages compatibility
  const ASSET_PATHS = Object.freeze({
    images: "./assets/images/",
    sounds: "./assets/sounds/",
    sprites: "./assets/sprites/",
  });

  const canvas = document.getElementById("gameCanvas");
  const statusEl = document.getElementById("canvasStatus");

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

  if (!canvas || typeof canvas.getContext !== "function") {
    setStatus("Error: HTML5 Canvas element is unavailable.", "error");
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    setStatus("Error: Could not initialize 2D rendering context.", "error");
    return;
  }

  function setupCanvasResolution() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(LOGICAL_WIDTH * dpr);
    canvas.height = Math.round(LOGICAL_HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return dpr;
  }

  function drawCornerBrackets(padding, length, color) {
    const right = LOGICAL_WIDTH - padding;
    const bottom = LOGICAL_HEIGHT - padding;

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();

    // Top-left
    ctx.moveTo(padding, padding + length);
    ctx.lineTo(padding, padding);
    ctx.lineTo(padding + length, padding);

    // Top-right
    ctx.moveTo(right - length, padding);
    ctx.lineTo(right, padding);
    ctx.lineTo(right, padding + length);

    // Bottom-right
    ctx.moveTo(right, bottom - length);
    ctx.lineTo(right, bottom);
    ctx.lineTo(right - length, bottom);

    // Bottom-left
    ctx.moveTo(padding + length, bottom);
    ctx.lineTo(padding, bottom);
    ctx.lineTo(padding, bottom - length);

    ctx.stroke();
  }

  function drawVerificationScene() {
    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    bg.addColorStop(0, "#1c1613");
    bg.addColorStop(1, "#120e0c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle calibration grid (40px)
    ctx.strokeStyle = "rgba(226, 164, 92, 0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 40; x < LOGICAL_WIDTH; x += 40) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, LOGICAL_HEIGHT);
    }
    for (let y = 40; y < LOGICAL_HEIGHT; y += 40) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(LOGICAL_WIDTH, y + 0.5);
    }
    ctx.stroke();

    // Outer frame border & corner brackets
    ctx.strokeStyle = "rgba(226, 164, 92, 0.28)";
    ctx.lineWidth = 1;
    ctx.strokeRect(16.5, 16.5, LOGICAL_WIDTH - 33, LOGICAL_HEIGHT - 33);
    drawCornerBrackets(16, 28, "#e2a45c");

    // Static decorative emblem (no gameplay)
    const centerX = LOGICAL_WIDTH / 2;
    const centerY = LOGICAL_HEIGHT / 2;
    const bars = [
      { width: 220, color: "#7f4428" },
      { width: 170, color: "#a55c34" },
      { width: 120, color: "#c97a46" },
      { width: 76, color: "#e2a45c" },
    ];

    bars.forEach(function (bar, index) {
      const y = centerY - 122 + index * 20;
      ctx.fillStyle = bar.color;
      ctx.fillRect(centerX - bar.width / 2, y, bar.width, 12);
    });

    // Title & readiness readout
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "#f4ebe1";
    ctx.font = '700 40px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText("MARIMBA RHEOSTAT", centerX, centerY + 18);

    ctx.fillStyle = "#e2a45c";
    ctx.font = '500 18px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText("HTML5 Canvas 2D Initialized & Verified", centerX, centerY + 62);

    ctx.fillStyle = "#b2a192";
    ctx.font = '400 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(
      "Logical Size: " + LOGICAL_WIDTH + " x " + LOGICAL_HEIGHT + " px  |  Gameplay: Not yet implemented",
      centerX,
      centerY + 96
    );
  }

  function render() {
    const dpr = setupCanvasResolution();
    drawVerificationScene();
    setStatus(
      "Canvas 2D ready — " + LOGICAL_WIDTH + " × " + LOGICAL_HEIGHT + " (DPR " + dpr.toFixed(2).replace(/\.00$/, "") + ")",
      "ok"
    );
    console.info("MARIMBA RHEOSTAT canvas initialized.", {
      width: LOGICAL_WIDTH,
      height: LOGICAL_HEIGHT,
      dpr: dpr,
      assets: ASSET_PATHS,
    });
  }

  window.addEventListener("resize", render);
  render();
})();
