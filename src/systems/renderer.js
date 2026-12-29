(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Layered Canvas 2D rendering pipeline.
   * Preserves the original verified Canvas 2D screen while in BOOT / VERIFICATION state.
   */
  function createRenderer(canvas, ctx) {
    const config = NS.CONFIG;
    const width = config.canvas.logicalWidth;
    const height = config.canvas.logicalHeight;
    const theme = config.theme;

    function resizeForDpr() {
      const dpr = Math.min(global.devicePixelRatio || 1, config.canvas.maxDpr);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return dpr;
    }

    function drawBackground() {
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, theme.bgTop);
      bg.addColorStop(1, theme.bgBottom);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 40; x < width; x += 40) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 40; y < height; y += 40) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();
    }

    function drawCornerBrackets(padding, length, color) {
      const right = width - padding;
      const bottom = height - padding;

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();

      ctx.moveTo(padding, padding + length);
      ctx.lineTo(padding, padding);
      ctx.lineTo(padding + length, padding);

      ctx.moveTo(right - length, padding);
      ctx.lineTo(right, padding);
      ctx.lineTo(right, padding + length);

      ctx.moveTo(right, bottom - length);
      ctx.lineTo(right, bottom);
      ctx.lineTo(right - length, bottom);

      ctx.moveTo(padding + length, bottom);
      ctx.lineTo(padding, bottom);
      ctx.lineTo(padding, bottom - length);

      ctx.stroke();
    }

    function drawVerificationScene() {
      drawBackground();

      ctx.strokeStyle = theme.frameLine;
      ctx.lineWidth = 1;
      ctx.strokeRect(16.5, 16.5, width - 33, height - 33);
      drawCornerBrackets(16, 28, theme.accentAmber);

      const centerX = width / 2;
      const centerY = height / 2;
      const bars = [
        { width: 220, color: "#7f4428" },
        { width: 170, color: "#a55c34" },
        { width: 120, color: "#c97a46" },
        { width: 76, color: theme.accentAmber },
      ];

      bars.forEach(function (bar, index) {
        const y = centerY - 122 + index * 20;
        ctx.fillStyle = bar.color;
        ctx.fillRect(centerX - bar.width / 2, y, bar.width, 12);
      });

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.fillStyle = theme.textPrimary;
      ctx.font = '700 40px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(config.title, centerX, centerY + 18);

      ctx.fillStyle = theme.accentAmber;
      ctx.font = '500 18px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillText("HTML5 Canvas 2D Initialized & Verified", centerX, centerY + 62);

      ctx.fillStyle = theme.textMuted;
      ctx.font = '400 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(
        "Logical Size: " + width + " x " + height + " px  |  Gameplay: Not yet implemented",
        centerX,
        centerY + 96
      );
    }

    function render(state /*, snapshot */) {
      const GameState = NS.GameState;
      const dpr = resizeForDpr();

      if (state === GameState.BOOT || state === GameState.VERIFICATION) {
        drawVerificationScene();
        return dpr;
      }

      // Layer pipeline placeholders for upcoming gameplay states:
      // 1. drawBackground()
      // 2. drawConveyors(snapshot.conveyor)
      // 3. drawMarimbaBars(snapshot.conveyor)
      // 4. drawRheostatTracks(snapshot.nodes)
      // 5. drawBeads(snapshot.conveyor)
      // 6. drawRheostatHandles(snapshot.nodes)
      // 7. drawEffects(snapshot.effects)
      // 8. drawHud(snapshot.progression)
      // 9. drawStateOverlay(state)
      drawVerificationScene();
      return dpr;
    }

    return {
      resizeForDpr: resizeForDpr,
      drawVerificationScene: drawVerificationScene,
      render: render,
    };
  }

  NS.Renderer = Object.freeze({
    create: createRenderer,
  });
})(window);
