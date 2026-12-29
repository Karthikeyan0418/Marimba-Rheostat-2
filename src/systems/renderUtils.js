(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Reusable Canvas 2D drawing primitives, material helpers, and color utilities.
   * Shared across environment layers, obstacles, interactive objects, and HUD elements.
   */
  function roundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function strokePolyline(ctx, points) {
    if (!points || points.length < 2) {
      return;
    }
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();
  }

  function drawGlowHalo(ctx, x, y, innerR, outerR, color, alpha) {
    const prev = ctx.globalAlpha;
    const grad = ctx.createRadialGradient(x, y, innerR, x, y, outerR);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = prev * (typeof alpha === "number" ? alpha : 1);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, outerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = prev;
  }

  function drawGlassBadge(ctx, cx, cy, text, options) {
    const opts = options || {};
    const font = opts.font || '700 9px ui-monospace, Menlo, Consolas, monospace';
    const paddingX = opts.paddingX || 8;
    const height = opts.height || 16;
    const borderColor = opts.borderColor || "rgba(255, 211, 122, 0.45)";
    const textColor = opts.textColor || "#fff6e9";
    const bgColor = opts.bgColor || "rgba(18, 10, 34, 0.88)";
    const width = opts.minWidth || Math.max(32, text.length * 6.4 + paddingX * 2);

    ctx.save();
    roundedRectPath(ctx, cx - width / 2, cy - height / 2, width, height, height / 2);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = opts.lineWidth || 1.2;
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cx, cy + 0.5);
    ctx.restore();
  }

  function drawGear(ctx, cx, cy, outerR, teeth, rotation, fillColor, rimColor, hubColor) {
    const innerR = outerR * 0.78;
    const holeR = outerR * 0.3;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);

    ctx.beginPath();
    for (let i = 0; i < teeth; i += 1) {
      const step = (Math.PI * 2) / teeth;
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.48;
      const a3 = a0 + step * 0.7;
      if (i === 0) {
        ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      } else {
        ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      }
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = rimColor;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, innerR * 0.76, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 238, 195, 0.28)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, holeR, 0, Math.PI * 2);
    ctx.fillStyle = hubColor || "#22102e";
    ctx.fill();
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, holeR * 0.38, 0, Math.PI * 2);
    ctx.fillStyle = rimColor;
    ctx.fill();

    ctx.restore();
  }

  function drawSpotlightCone(ctx, originX, originY, targetX, targetY, spread, colorRgba) {
    const grad = ctx.createLinearGradient(originX, originY, targetX, targetY);
    grad.addColorStop(0, colorRgba);
    grad.addColorStop(0.65, colorRgba.replace(/[\d.]+\)$/, "0.06)"));
    grad.addColorStop(1, "rgba(0,0,0,0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(originX - 10, originY);
    ctx.lineTo(originX + 10, originY);
    ctx.lineTo(targetX + spread, targetY);
    ctx.lineTo(targetX - spread, targetY);
    ctx.closePath();
    ctx.fill();
  }

  function drawSparkArc(ctx, x1, y1, x2, y2, segments, amplitude, time, color) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let i = 1; i < segments; i += 1) {
      const t = i / segments;
      const jitter = Math.sin(time * 28 + i * 3.7) * Math.cos(time * 17 - i * 2.1) * amplitude;
      ctx.lineTo(x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter);
    }
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }

  function getChargeColor(charge, theme) {
    if (charge < 0.38) return theme.neonCyan;
    if (charge <= 0.72) return theme.neonEmerald;
    if (charge <= 0.95) return theme.neonGold;
    return theme.neonMagenta;
  }

  function getSpeedColor(speedMult, theme) {
    if (speedMult < 0.8) return theme.neonCyan;
    if (speedMult <= 1.25) return theme.neonEmerald;
    if (speedMult <= 1.75) return theme.neonGold;
    return theme.neonMagenta;
  }

  NS.RenderUtils = Object.freeze({
    roundedRectPath: roundedRectPath,
    strokePolyline: strokePolyline,
    drawGlowHalo: drawGlowHalo,
    drawGlassBadge: drawGlassBadge,
    drawGear: drawGear,
    drawSpotlightCone: drawSpotlightCone,
    drawSparkArc: drawSparkArc,
    getChargeColor: getChargeColor,
    getSpeedColor: getSpeedColor,
  });
})(window);
