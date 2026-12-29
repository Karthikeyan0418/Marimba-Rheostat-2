(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Layered Canvas 2D renderer featuring the colorful animated
   * Percussion Amphitheater visual design while preserving drawVerificationScene().
   */
  function createRenderer(canvas, ctx) {
    const config = NS.CONFIG;
    const width = config.canvas.logicalWidth;
    const height = config.canvas.logicalHeight;
    const theme = config.theme;

    // Seeded ambient dust motes & stars for deterministic frame coherence
    const stars = Array.from({ length: 34 }, function (_, i) {
      return {
        x: ((i * 197 + 53) % (width - 80)) + 40,
        y: ((i * 89 + 21) % 165) + 18,
        r: (i % 3) * 0.6 + 0.8,
        phase: i * 0.9,
      };
    });

    const motes = Array.from({ length: 28 }, function (_, i) {
      return {
        x: ((i * 137 + 71) % (width - 120)) + 60,
        y: ((i * 97 + 41) % (height - 100)) + 50,
        size: (i % 4) * 0.65 + 1.1,
        speed: 10 + (i % 5) * 4.5,
        sway: 12 + (i % 4) * 6,
        phase: i * 1.17,
        color: i % 3 === 0 ? theme.brassBright : i % 3 === 1 ? theme.neonCyan : theme.neonMagenta,
      };
    });

    // Visual-only showcase state (does not mutate gameplay state/progression)
    let showcase = {
      levelId: null,
      beads: [],
      particles: [],
      rings: [],
      barPulses: {},
      nodePulses: {},
      spawnTimer: 0,
      branchToggle: 0,
      lastTime: 0,
    };

    function resizeForDpr() {
      const dpr = Math.min(global.devicePixelRatio || 1, config.canvas.maxDpr);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return dpr;
    }

    function roundedRectPath(x, y, w, h, r) {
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

    function strokePolyline(points) {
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

    function getNodeAccent(type) {
      if (type === "booster") return theme.neonEmerald;
      if (type === "damper") return theme.neonViolet;
      if (type === "diverter") return theme.neonCyan;
      return theme.copperGlow;
    }

    function getBarColorPair(index) {
      const pairs = [
        { light: "#ffe17d", mid: "#ff9b42", dark: "#b5492a", glow: theme.neonGold },
        { light: "#8af3ff", mid: "#2dc5e8", dark: "#195a8c", glow: theme.neonCyan },
        { light: "#ff9fd0", mid: "#ff5ca8", dark: "#962259", glow: theme.neonMagenta },
        { light: "#8ef7c9", mid: "#2ce69b", dark: "#157a5b", glow: theme.neonEmerald },
      ];
      return pairs[index % pairs.length];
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

    // ------------------------------------------------------------------
    // Percussion Amphitheater Backdrop & Animated Decorative Machinery
    // ------------------------------------------------------------------

    function drawSpotlightCone(originX, originY, targetX, targetY, spread, colorRgba) {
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

    function drawAmphitheaterBackdrop(time, bpm) {
      const beatPhase = (time * (bpm / 60)) % 1;
      const beatPulse = Math.pow(1 - beatPhase, 2.6);

      // 1. Twilight dome sky
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, theme.domeTop);
      sky.addColorStop(0.45, theme.domeMid);
      sky.addColorStop(0.76, theme.domeHorizon);
      sky.addColorStop(1, "#220f24");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Soft horizon radial bloom
      const bloom = ctx.createRadialGradient(width * 0.5, height * 0.48, 30, width * 0.5, height * 0.48, 460);
      bloom.addColorStop(0, "rgba(255, 162, 92, 0.22)");
      bloom.addColorStop(0.45, "rgba(255, 92, 168, 0.12)");
      bloom.addColorStop(1, "rgba(18, 10, 38, 0)");
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, width, height);

      // 2. Twinkling upper dome sparkles
      stars.forEach(function (s) {
        const twinkle = 0.25 + 0.55 * Math.sin(time * 2.1 + s.phase);
        ctx.fillStyle = "rgba(255, 240, 200, " + twinkle.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // 3. Curved acoustic shell arches (amphitheater dome ribs)
      ctx.save();
      for (let i = 0; i < 4; i += 1) {
        const rx = 280 + i * 115;
        const ry = 185 + i * 68;
        ctx.beginPath();
        ctx.ellipse(width / 2, height * 0.86, rx, ry, 0, Math.PI, Math.PI * 2);
        ctx.strokeStyle = i % 2 === 0 ? "rgba(255, 209, 122, 0.18)" : "rgba(56, 228, 255, 0.11)";
        ctx.lineWidth = i === 0 ? 3 : 1.5;
        ctx.stroke();
      }
      ctx.restore();

      // 4. Stepped wooden amphitheater seating tiers with warm footlights
      const tiers = [
        { y: 120, depth: 50, color: "#2b1331", rim: "#9d5661", bulbs: 14 },
        { y: 175, depth: 62, color: "#361732", rim: "#c4745c", bulbs: 16 },
        { y: 238, depth: 82, color: "#3f1a2f", rim: "#e09a56", bulbs: 18 },
      ];

      tiers.forEach(function (tier, idx) {
        ctx.beginPath();
        ctx.moveTo(0, tier.y + 38);
        ctx.quadraticCurveTo(width * 0.5, tier.y - 54, width, tier.y + 38);
        ctx.lineTo(width, tier.y + tier.depth + 38);
        ctx.quadraticCurveTo(width * 0.5, tier.y + tier.depth - 34, 0, tier.y + tier.depth + 38);
        ctx.closePath();
        ctx.fillStyle = tier.color;
        ctx.fill();

        // Warm gold balcony rim line
        ctx.beginPath();
        ctx.moveTo(0, tier.y + 38);
        ctx.quadraticCurveTo(width * 0.5, tier.y - 54, width, tier.y + 38);
        ctx.strokeStyle = tier.rim;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Tiny glowing amphitheater footlights along the curved rim
        for (let b = 1; b < tier.bulbs; b += 1) {
          const u = b / tier.bulbs;
          const bx = u * width;
          // Quadratic bezier evaluation at u
          const p0y = tier.y + 38;
          const p1y = tier.y - 54;
          const p2y = tier.y + 38;
          const by = (1 - u) * (1 - u) * p0y + 2 * (1 - u) * u * p1y + u * u * p2y;
          const bulbGlow = 0.45 + 0.35 * Math.sin(time * 3 + b * 0.7 + idx * 1.4) + beatPulse * 0.2;
          ctx.fillStyle =
            (b + idx) % 3 === 0
              ? "rgba(56, 228, 255, " + Math.min(1, bulbGlow).toFixed(3) + ")"
              : "rgba(255, 214, 122, " + Math.min(1, bulbGlow).toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // 5. Burnished rosewood & walnut curved stage floor
      const stageTop = 415;
      const floorGrad = ctx.createLinearGradient(0, stageTop - 40, 0, height);
      floorGrad.addColorStop(0, "#4b2234");
      floorGrad.addColorStop(0.22, "#2f1522");
      floorGrad.addColorStop(1, "#190c1a");
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.moveTo(0, stageTop + 26);
      ctx.quadraticCurveTo(width * 0.5, stageTop - 52, width, stageTop + 26);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      // Subtle radiating stage perspective lines
      ctx.save();
      ctx.strokeStyle = "rgba(255, 206, 120, 0.08)";
      ctx.lineWidth = 1;
      for (let l = -5; l <= 5; l += 1) {
        ctx.beginPath();
        ctx.moveTo(width * 0.5 + l * 46, stageTop - 10);
        ctx.lineTo(width * 0.5 + l * 145, height);
        ctx.stroke();
      }
      ctx.restore();

      // Stage apron neon & brass lip highlight
      ctx.beginPath();
      ctx.moveTo(0, stageTop + 26);
      ctx.quadraticCurveTo(width * 0.5, stageTop - 52, width, stageTop + 26);
      ctx.strokeStyle = "rgba(255, 208, 120, 0.42)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // 6. Sweeping volumetric spotlights
      const swayA = Math.sin(time * 0.55) * 95;
      const swayB = Math.cos(time * 0.43) * 110;
      const swayC = Math.sin(time * 0.37 + 1.4) * 80;
      drawSpotlightCone(150, -10, 290 + swayA, height + 20, 130, "rgba(56, 228, 255, 0.16)");
      drawSpotlightCone(width - 150, -10, width - 280 + swayB, height + 20, 135, "rgba(255, 92, 168, 0.16)");
      drawSpotlightCone(width / 2, -14, width / 2 + swayC, height + 10, 165, "rgba(255, 212, 122, 0.14)");
    }

    function drawGear(cx, cy, outerR, teeth, rotation, fillColor, rimColor) {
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

      // Inner decorative ring
      ctx.beginPath();
      ctx.arc(0, 0, innerR * 0.76, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 238, 195, 0.28)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Center hub
      ctx.beginPath();
      ctx.arc(0, 0, holeR, 0, Math.PI * 2);
      ctx.fillStyle = "#22102e";
      ctx.fill();
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Center brass bolt
      ctx.beginPath();
      ctx.arc(0, 0, holeR * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = theme.brassBright;
      ctx.fill();

      ctx.restore();
    }

    function drawEqualizerPanel(x, y, w, h, columns, time, bpm, phaseOffset) {
      roundedRectPath(x, y, w, h, 8);
      ctx.fillStyle = "rgba(20, 11, 36, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 208, 120, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const innerPad = 7;
      const colGap = 4;
      const colW = (w - innerPad * 2 - colGap * (columns - 1)) / columns;
      const rows = 9;
      const rowGap = 3;
      const rowH = (h - innerPad * 2 - rowGap * (rows - 1)) / rows;
      const beatHz = bpm / 60;

      for (let c = 0; c < columns; c += 1) {
        const wave = 0.5 + 0.5 * Math.sin(time * beatHz * Math.PI * 1.5 + c * 1.1 + phaseOffset);
        const level = Math.max(1, Math.round((0.25 + wave * 0.72) * rows));
        for (let r = 0; r < rows; r += 1) {
          const lit = r < level;
          const bx = x + innerPad + c * (colW + colGap);
          const by = y + h - innerPad - (r + 1) * rowH - r * rowGap;
          if (lit) {
            ctx.fillStyle =
              r >= 7 ? theme.neonMagenta : r >= 4 ? theme.neonGold : r >= 2 ? theme.neonEmerald : theme.neonCyan;
          } else {
            ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
          }
          ctx.fillRect(bx, by, colW, rowH);
        }
      }
    }

    function drawBackgroundMachinery(time, bpm) {
      // Interlocking gears flanking left & right acoustic towers
      ctx.save();
      ctx.globalAlpha = 0.78;
      drawGear(78, 432, 48, 12, time * 0.32, "rgba(126, 72, 26, 0.85)", "rgba(255, 211, 122, 0.65)");
      drawGear(142, 466, 30, 8, -time * 0.48, "rgba(92, 50, 24, 0.9)", "rgba(255, 165, 92, 0.65)");
      drawGear(width - 82, 438, 52, 14, -time * 0.28, "rgba(105, 58, 28, 0.85)", "rgba(255, 211, 122, 0.65)");
      drawGear(width - 148, 470, 28, 8, time * 0.52, "rgba(74, 42, 68, 0.9)", "rgba(56, 228, 255, 0.55)");

      // Subtle upper wing gears
      ctx.globalAlpha = 0.38;
      drawGear(46, 138, 34, 10, time * 0.2, "#4a2740", "#ffd37a");
      drawGear(width - 52, 134, 38, 10, -time * 0.18, "#4a2740", "#38e4ff");
      ctx.restore();

      // Rear-left and rear-right glowing equalizer towers
      drawEqualizerPanel(28, 262, 44, 114, 3, time, bpm, 0);
      drawEqualizerPanel(width - 72, 262, 44, 114, 3, time, bpm, 2.3);

      // Decorative brass arch pipe overhead framing the amphitheater machinery
      ctx.save();
      ctx.strokeStyle = "rgba(255, 198, 106, 0.26)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(48, 412);
      ctx.lineTo(48, 118);
      ctx.quadraticCurveTo(width / 2, 18, width - 48, 118);
      ctx.lineTo(width - 48, 412);
      ctx.stroke();

      // Center top glowing resonance crest
      const crestPulse = 0.6 + 0.35 * Math.sin(time * 2.5);
      const crestGrad = ctx.createRadialGradient(width / 2, 68, 2, width / 2, 68, 26);
      crestGrad.addColorStop(0, "rgba(255, 232, 158, " + crestPulse.toFixed(3) + ")");
      crestGrad.addColorStop(0.5, "rgba(255, 92, 168, " + (crestPulse * 0.45).toFixed(3) + ")");
      crestGrad.addColorStop(1, "rgba(255, 92, 168, 0)");
      ctx.fillStyle = crestGrad;
      ctx.beginPath();
      ctx.arc(width / 2, 68, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Background subtle oscilloscope sine ribbon across upper stage
      ctx.save();
      ctx.beginPath();
      for (let x = 90; x <= width - 90; x += 8) {
        const env = Math.sin(((x - 90) / (width - 180)) * Math.PI);
        const y = 104 + Math.sin(x * 0.028 - time * 3.1) * 14 * env + Math.sin(x * 0.055 + time * 1.9) * 5 * env;
        if (x === 90) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(56, 228, 255, 0.28)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // ------------------------------------------------------------------
    // Conveyors, Emitters, Marimba Bars & Rheostat Nodes
    // ------------------------------------------------------------------

    function getLaneGlowColor(lane, laneIndex) {
      if (lane.id.indexOf("branch-1") !== -1) return theme.neonMagenta;
      if (lane.id.indexOf("branch-0") !== -1) return theme.neonCyan;
      if (laneIndex === 1) return theme.neonEmerald;
      return theme.neonCyan;
    }

    function drawLaneEmitter(lane, glowColor, time) {
      const start = lane.points[0];
      if (!start) return;
      const pulse = 0.65 + 0.35 * Math.sin(time * 4);

      ctx.save();
      ctx.translate(start.x, start.y);

      // Soft emitter glow
      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 38);
      halo.addColorStop(0, glowColor);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = 0.35 * pulse;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Ornate brass feed housing
      roundedRectPath(-24, -22, 34, 44, 10);
      const bodyGrad = ctx.createLinearGradient(-24, -22, 10, 22);
      bodyGrad.addColorStop(0, theme.brassBright);
      bodyGrad.addColorStop(0.5, theme.brassMid);
      bodyGrad.addColorStop(1, theme.brassDark);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = "#3a1e0a";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Glowing core lens
      ctx.beginPath();
      ctx.arc(-6, 0, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = "#160d2a";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-6, 0, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = glowColor;
      ctx.globalAlpha = pulse;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Label badge
      ctx.fillStyle = theme.ivory;
      ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(lane.label, -6, -32);

      ctx.restore();
    }

    function drawRoller(x, y, radius, angle, glowColor) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fillStyle = "#2b1c26";
      ctx.fill();
      ctx.strokeStyle = theme.brassBright;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i += 1) {
        const a = (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (radius - 3), Math.sin(a) * (radius - 3));
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fillStyle = theme.ivory;
      ctx.fill();
      ctx.restore();
    }

    function drawConveyorBelt(lane, laneIndex, time) {
      const glowColor = getLaneGlowColor(lane, laneIndex);
      const speed = lane.speedPxPerSec || 120;

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Floor drop shadow
      ctx.save();
      ctx.translate(0, 10);
      ctx.strokeStyle = "rgba(7, 2, 18, 0.55)";
      ctx.lineWidth = 38;
      strokePolyline(lane.points);
      ctx.restore();

      // Outer brushed-brass conveyor chassis
      ctx.strokeStyle = "#6c4223";
      ctx.lineWidth = 36;
      strokePolyline(lane.points);

      // Glowing neon side rails
      ctx.strokeStyle = glowColor;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 30;
      strokePolyline(lane.points);
      ctx.globalAlpha = 1;

      // Dark slate rubber belt surface
      ctx.strokeStyle = theme.beltBody;
      ctx.lineWidth = 24;
      strokePolyline(lane.points);

      // Animated moving tread slats
      ctx.strokeStyle = theme.beltTread;
      ctx.lineWidth = 20;
      ctx.setLineDash([8, 16]);
      ctx.lineDashOffset = -(time * speed * 0.75);
      strokePolyline(lane.points);
      ctx.setLineDash([]);

      // Subtle glowing center power trace
      ctx.strokeStyle = glowColor;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 2;
      strokePolyline(lane.points);
      ctx.globalAlpha = 1;

      // Moving directional energy chevrons
      const chevronSpacing = 68;
      const offset = (time * speed * 0.75) % chevronSpacing;
      for (let d = offset; d < lane.totalLength - 18; d += chevronSpacing) {
        const pt = NS.ConveyorEntity.sampleLanePosition(lane, d);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.angle);
        ctx.strokeStyle = glowColor;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, -5);
        ctx.lineTo(3, 0);
        ctx.lineTo(-4, 5);
        ctx.stroke();
        ctx.restore();
      }

      // Metallic brass rollers at ends & vertices
      const wheelAngle = (time * speed) / 14;
      lane.points.forEach(function (pt, idx) {
        if (idx === 0 && lane.spawnPattern.length > 0) {
          return;
        }
        drawRoller(pt.x, pt.y, idx === lane.points.length - 1 ? 10 : 8, wheelAngle, glowColor);
      });

      if (lane.spawnPattern.length > 0) {
        drawLaneEmitter(lane, glowColor, time);
      }

      ctx.restore();
    }

    function drawMarimbaBar(bar, barIndex, pulse, time) {
      if (!bar) return;
      const colors = getBarColorPair(barIndex);
      const bounce = pulse * 5 * Math.sin(time * 42);
      const x = bar.x - bar.width / 2 + bounce;
      const y = bar.y - bar.height / 2;

      ctx.save();

      // Golden hanging resonator tubes under the marimba bar
      const tubeTop = bar.y + bar.height / 2 - 4;
      const tubeH = 26 + (barIndex % 2) * 10;
      [-7, 7].forEach(function (ox) {
        const tGrad = ctx.createLinearGradient(bar.x + ox - 5, tubeTop, bar.x + ox + 5, tubeTop);
        tGrad.addColorStop(0, "#75441c");
        tGrad.addColorStop(0.5, "#ffd980");
        tGrad.addColorStop(1, "#6b3b16");
        ctx.fillStyle = tGrad;
        ctx.fillRect(bar.x + ox - 4.5, tubeTop, 9, tubeH);
        ctx.beginPath();
        ctx.ellipse(bar.x + ox, tubeTop + tubeH, 4.5, 2.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#3a1b0e";
        ctx.fill();
      });

      // Strike glow halo
      const haloRadius = 46 + pulse * 28;
      const halo = ctx.createRadialGradient(bar.x, bar.y, 8, bar.x, bar.y, haloRadius);
      halo.addColorStop(0, colors.glow);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = 0.25 + pulse * 0.55;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(bar.x, bar.y, haloRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Glossy lacquered marimba bar body
      roundedRectPath(x, y, bar.width, bar.height, 9);
      const barGrad = ctx.createLinearGradient(x, y, x + bar.width, y + bar.height);
      barGrad.addColorStop(0, pulse > 0.2 ? "#fff6d6" : colors.light);
      barGrad.addColorStop(0.45, colors.mid);
      barGrad.addColorStop(1, colors.dark);
      ctx.fillStyle = barGrad;
      ctx.fill();
      ctx.strokeStyle = pulse > 0.2 ? "#ffffff" : "#ffe8b3";
      ctx.lineWidth = pulse > 0.2 ? 2.5 : 1.6;
      ctx.stroke();

      // Wood grain sheen highlight stripe
      ctx.fillStyle = "rgba(255, 255, 255, 0.26)";
      roundedRectPath(x + 5, y + 8, 6, bar.height - 16, 3);
      ctx.fill();

      // Brass mounting pins
      [y + 16, y + bar.height - 16].forEach(function (py) {
        ctx.beginPath();
        ctx.arc(x + bar.width / 2, py, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = "#fff1c2";
        ctx.fill();
        ctx.strokeStyle = "#5c3310";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });

      // Note pill badge
      roundedRectPath(x + bar.width / 2 - 16, y - 22, 32, 16, 8);
      ctx.fillStyle = "rgba(20, 10, 36, 0.85)";
      ctx.fill();
      ctx.strokeStyle = colors.glow;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = theme.ivory;
      ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(bar.note, x + bar.width / 2, y - 14);

      // Compact target resonance meter to the right of the bar
      const mx = x + bar.width + 10;
      const my = y + 8;
      const mw = 8;
      const mh = bar.height - 16;
      roundedRectPath(mx, my, mw, mh, 4);
      ctx.fillStyle = "rgba(18, 10, 34, 0.85)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 224, 160, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Ideal green/gold target band
      const low = Math.max(0, bar.idealCharge - bar.tolerance);
      const high = Math.min(1, bar.idealCharge + bar.tolerance);
      const bandTop = my + mh * (1 - high);
      const bandH = mh * (high - low);
      ctx.fillStyle = theme.neonEmerald;
      roundedRectPath(mx + 1.5, bandTop, mw - 3, bandH, 2.5);
      ctx.fill();

      ctx.restore();
    }

    function drawSliderRheostat(node, accent, pulse, time) {
      const halfTrack = node.trackLength / 2;
      const nx = node.position.x;
      const ny = node.position.y;
      const knobY = ny + halfTrack - node.value * node.trackLength;

      ctx.save();

      // Trigger zone aura on the conveyor belt
      const ringR = node.triggerRadius + pulse * 14;
      ctx.beginPath();
      ctx.arc(nx, ny, ringR, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.08 + pulse * 0.25;
      ctx.fill();
      ctx.globalAlpha = 0.48 + pulse * 0.45;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // Vertical brass housing plate
      roundedRectPath(nx - 22, ny - halfTrack - 14, 44, node.trackLength + 28, 14);
      const shellGrad = ctx.createLinearGradient(nx - 22, ny - halfTrack, nx + 22, ny + halfTrack);
      shellGrad.addColorStop(0, "rgba(46, 26, 56, 0.96)");
      shellGrad.addColorStop(1, "rgba(22, 12, 34, 0.96)");
      ctx.fillStyle = shellGrad;
      ctx.fill();
      ctx.strokeStyle = pulse > 0.15 ? "#ffffff" : theme.brassMid;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Tick marks flanking the coil tube
      ctx.strokeStyle = "rgba(255, 224, 165, 0.45)";
      ctx.lineWidth = 1.2;
      for (let t = 0; t <= 6; t += 1) {
        const ty = ny - halfTrack + (t / 6) * node.trackLength;
        ctx.beginPath();
        ctx.moveTo(nx - 17, ty);
        ctx.lineTo(nx - 12, ty);
        ctx.moveTo(nx + 12, ty);
        ctx.lineTo(nx + 17, ty);
        ctx.stroke();
      }

      // Inner copper/glowing coil cylinder
      roundedRectPath(nx - 7, ny - halfTrack, 14, node.trackLength, 7);
      ctx.fillStyle = "#160d22";
      ctx.fill();

      const coilTurns = 11;
      for (let c = 0; c < coilTurns; c += 1) {
        const cy = ny - halfTrack + 5 + (c / (coilTurns - 1)) * (node.trackLength - 10);
        const isEnergized = cy >= knobY - 2;
        ctx.strokeStyle = isEnergized ? accent : "rgba(226, 157, 66, 0.35)";
        ctx.lineWidth = isEnergized ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.moveTo(nx - 6, cy - 1.5);
        ctx.lineTo(nx + 6, cy + 1.5);
        ctx.stroke();
      }

      // Interactive beveled brass slider knob
      const knobGlow = 0.35 + pulse * 0.65 + 0.12 * Math.sin(time * 4);
      ctx.shadowColor = accent;
      ctx.shadowBlur = 14 * knobGlow;
      roundedRectPath(nx - 18, knobY - 10, 36, 20, 7);
      const knobGrad = ctx.createLinearGradient(nx - 18, knobY - 10, nx + 18, knobY + 10);
      knobGrad.addColorStop(0, theme.brassBright);
      knobGrad.addColorStop(0.55, theme.brassMid);
      knobGrad.addColorStop(1, theme.brassDark);
      ctx.fillStyle = knobGrad;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#fff1c7";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // LED indicator stripe on knob
      roundedRectPath(nx - 9, knobY - 2.5, 18, 5, 2.5);
      ctx.fillStyle = accent;
      ctx.fill();

      // Node type & keybinding badge above housing
      const label = node.type === "booster" ? "BOOST" : node.type === "damper" ? "DAMP" : "ATTEN";
      roundedRectPath(nx - 24, ny - halfTrack - 36, 48, 16, 8);
      ctx.fillStyle = "rgba(18, 10, 34, 0.88)";
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = theme.ivory;
      ctx.font = '700 9px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, nx, ny - halfTrack - 28);

      if (node.keyBinding) {
        ctx.fillStyle = theme.brassBright;
        ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
        ctx.fillText("[" + node.keyBinding + "]", nx, ny + halfTrack + 26);
      }

      ctx.restore();
    }

    function drawDiverterNode(node, pulse, time) {
      const nx = node.position.x;
      const ny = node.position.y;
      const branch = Math.round(node.value) % 2;
      const branchColor = branch === 0 ? theme.neonCyan : theme.neonMagenta;
      const vaneAngle = branch === 0 ? -0.58 : 0.58;

      ctx.save();
      ctx.translate(nx, ny);

      // Pulsing junction halo
      const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, 50 + pulse * 18);
      halo.addColorStop(0, branch === 0 ? "rgba(56, 228, 255, 0.45)" : "rgba(255, 92, 168, 0.45)");
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 50 + pulse * 18, 0, Math.PI * 2);
      ctx.fill();

      // Rotating dashed outer indicator ring
      ctx.save();
      ctx.rotate(time * 0.6);
      ctx.strokeStyle = branchColor;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, 35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Riveted circular brass turret base
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      const baseGrad = ctx.createRadialGradient(-8, -8, 4, 0, 0, 30);
      baseGrad.addColorStop(0, "#47255a");
      baseGrad.addColorStop(1, "#1b0d2c");
      ctx.fillStyle = baseGrad;
      ctx.fill();
      ctx.strokeStyle = theme.brassBright;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Dual branch status lamps
      [
        { angle: -0.62, color: theme.neonCyan, active: branch === 0 },
        { angle: 0.62, color: theme.neonMagenta, active: branch === 1 },
      ].forEach(function (lamp) {
        const lx = Math.cos(lamp.angle) * 20;
        const ly = Math.sin(lamp.angle) * 20;
        ctx.beginPath();
        ctx.arc(lx, ly, lamp.active ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = lamp.active ? lamp.color : "rgba(255,255,255,0.18)";
        ctx.fill();
      });

      // Directional brass pointer vane
      ctx.save();
      ctx.rotate(vaneAngle);
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(18, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fillStyle = branchColor;
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // Faceted glowing center crystal
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = branchColor;
      ctx.fill();

      // Label above turret
      roundedRectPath(-28, -54, 56, 16, 8);
      ctx.fillStyle = "rgba(18, 10, 34, 0.88)";
      ctx.fill();
      ctx.strokeStyle = branchColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = theme.ivory;
      ctx.font = '700 9px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("DIVERTER", 0, -46);

      ctx.restore();
    }

    function drawRheostatNode(node, pulse, time) {
      if (node.type === "diverter") {
        drawDiverterNode(node, pulse, time);
      } else {
        drawSliderRheostat(node, getNodeAccent(node.type), pulse, time);
      }
    }

    // ------------------------------------------------------------------
    // Ambient Visual Showcase Simulation (Strictly decorative preview)
    // ------------------------------------------------------------------

    function resetShowcaseForLevel(level, lanes, nodes) {
      showcase = {
        levelId: level ? level.id : null,
        beads: [],
        particles: [],
        rings: [],
        barPulses: {},
        nodePulses: {},
        spawnTimer: 0.15,
        branchToggle: 0,
        lastTime: 0,
        lanes: lanes,
        nodes: nodes,
      };
    }

    function spawnRipple(x, y, color, maxR) {
      showcase.rings.push({ x: x, y: y, r: 8, maxR: maxR || 58, life: 1, color: color });
    }

    function spawnBurst(x, y, color, count, withNote) {
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 45 + Math.random() * 85;
        showcase.particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 25,
          life: 1,
          size: 2.2 + Math.random() * 2.6,
          color: color,
          note: withNote && i === 0 ? "♪" : null,
        });
      }
    }

    function updateShowcase(level, lanes, nodes, time) {
      if (!level || !lanes || !lanes.length) {
        return;
      }
      if (showcase.levelId !== level.id) {
        resetShowcaseForLevel(level, lanes, nodes);
        showcase.lastTime = time;
      }
      const dt = Math.min(Math.max(time - showcase.lastTime, 0), 0.05);
      showcase.lastTime = time;

      const laneMap = {};
      lanes.forEach(function (l) { laneMap[l.id] = l; });

      // Decay pulses
      Object.keys(showcase.barPulses).forEach(function (k) {
        showcase.barPulses[k] = Math.max(0, showcase.barPulses[k] - dt * 2.6);
      });
      Object.keys(showcase.nodePulses).forEach(function (k) {
        showcase.nodePulses[k] = Math.max(0, showcase.nodePulses[k] - dt * 2.4);
      });

      // Spawn glowing demo beads from source lanes
      const spawnInterval = (60 / (level.bpm || 96)) * 2.4;
      showcase.spawnTimer -= dt;
      if (showcase.spawnTimer <= 0) {
        showcase.spawnTimer = spawnInterval;
        lanes.forEach(function (lane, idx) {
          if (lane.spawnPattern && lane.spawnPattern.length > 0) {
            const start = NS.ConveyorEntity.sampleLanePosition(lane, 0);
            showcase.beads.push({
              laneId: lane.id,
              distancePx: 0,
              x: start.x,
              y: start.y,
              prevX: start.x,
              prevY: start.y,
              angle: start.angle,
              color: getLaneGlowColor(lane, idx),
              hitNodes: {},
              trail: [],
            });
          }
        });
      }

      // Advance demo beads and trigger decorative visual flashes
      const nextBeads = [];
      showcase.beads.forEach(function (b) {
        const lane = laneMap[b.laneId];
        if (!lane) return;
        b.prevX = b.x;
        b.prevY = b.y;
        b.distancePx += (lane.speedPxPerSec || 120) * dt;
        const pos = NS.ConveyorEntity.sampleLanePosition(lane, b.distancePx);
        b.x = pos.x;
        b.y = pos.y;
        b.angle = pos.angle;
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 10) b.trail.shift();

        // Check crossing rheostat nodes for visual pulse & diverter toggle
        (nodes || []).forEach(function (node) {
          if (node.laneId !== b.laneId || b.hitNodes[node.id]) {
            return;
          }
          const dist = NS.CollisionSystem.distancePointToSegment(
            node.position.x,
            node.position.y,
            b.prevX,
            b.prevY,
            b.x,
            b.y
          );
          if (dist <= 18) {
            b.hitNodes[node.id] = true;
            showcase.nodePulses[node.id] = 1;
            const accent = node.type === "diverter"
              ? (showcase.branchToggle % 2 === 0 ? theme.neonCyan : theme.neonMagenta)
              : getNodeAccent(node.type);
            spawnRipple(node.position.x, node.position.y, accent, 54);
            spawnBurst(node.position.x, node.position.y, accent, 7, false);

            if (node.type === "diverter" && node.targetLaneIds.length > 0) {
              const targetIdx = showcase.branchToggle % node.targetLaneIds.length;
              node.value = targetIdx;
              b.laneId = node.targetLaneIds[targetIdx];
              b.distancePx = 0;
              b.color = targetIdx === 0 ? theme.neonCyan : theme.neonMagenta;
              showcase.branchToggle += 1;
            }
          }
        });

        // Arrival at marimba bar triggers harmonic bounce & musical note spark
        if (b.distancePx >= lane.totalLength) {
          if (lane.marimbaBar) {
            showcase.barPulses[lane.id] = 1;
            spawnRipple(lane.marimbaBar.x, lane.marimbaBar.y, b.color, 68);
            spawnBurst(lane.marimbaBar.x, lane.marimbaBar.y, theme.neonGold, 11, true);
          }
          return;
        }
        nextBeads.push(b);
      });
      showcase.beads = nextBeads;

      // Update rings & particles
      showcase.rings = showcase.rings.filter(function (ring) {
        ring.life -= dt * 1.65;
        ring.r += (ring.maxR - ring.r) * Math.min(1, dt * 6);
        return ring.life > 0;
      });

      showcase.particles = showcase.particles.filter(function (p) {
        p.life -= dt * 1.25;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.note ? -12 : 95) * dt;
        return p.life > 0;
      });
    }

    function drawSignalBead(bead, time) {
      ctx.save();

      // Comet trail
      for (let i = 0; i < bead.trail.length; i += 1) {
        const pt = bead.trail[i];
        const ratio = (i + 1) / bead.trail.length;
        ctx.fillStyle = bead.color;
        ctx.globalAlpha = ratio * 0.34;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3 + ratio * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Outer radial glow halo
      const halo = ctx.createRadialGradient(bead.x, bead.y, 2, bead.x, bead.y, 24);
      halo.addColorStop(0, bead.color);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(bead.x, bead.y, 24, 0, Math.PI * 2);
      ctx.fill();

      // Faceted glowing orb
      ctx.beginPath();
      ctx.arc(bead.x, bead.y, 10.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = bead.color;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Rotating inner spark diamond
      ctx.save();
      ctx.translate(bead.x, bead.y);
      ctx.rotate(time * 3.8);
      ctx.fillStyle = bead.color;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 5);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    function drawEffects() {
      // Expanding harmonic ripple rings
      showcase.rings.forEach(function (ring) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ring.life * 0.85);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 2.5 * ring.life;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Sparks & floating eighth-note glyphs
      showcase.particles.forEach(function (p) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        if (p.note) {
          ctx.fillStyle = p.color;
          ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(p.note, p.x, p.y);
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });
    }

    function drawAmbientMotes(time) {
      motes.forEach(function (m) {
        const y = ((m.y - time * m.speed) % (height - 40) + (height - 40)) % (height - 40) + 20;
        const x = m.x + Math.sin(time * 0.9 + m.phase) * m.sway;
        const alpha = 0.22 + 0.28 * Math.sin(time * 1.8 + m.phase);
        ctx.fillStyle = m.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(x, y, m.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }

    function drawStageBanner(level, time) {
      if (!level) return;
      const beat = Math.pow(1 - ((time * (level.bpm / 60)) % 1), 3);

      // Top-left stage nameplate plaque
      roundedRectPath(22, 18, 294, 42, 12);
      ctx.fillStyle = "rgba(18, 9, 34, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 211, 122, 0.45)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Pulsing metronome LED
      ctx.beginPath();
      ctx.arc(42, 39, 5 + beat * 2, 0, Math.PI * 2);
      ctx.fillStyle = theme.neonGold;
      ctx.fill();

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = theme.brassBright;
      ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText("STAGE 0" + level.index + "  ·  " + level.bpm + " BPM", 58, 30);

      ctx.fillStyle = theme.ivory;
      ctx.font = '800 14px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
      ctx.fillText(level.name.toUpperCase(), 58, 46);

      // Top-right preview mode pill
      roundedRectPath(width - 178, 22, 156, 30, 15);
      ctx.fillStyle = "rgba(18, 9, 34, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(56, 228, 255, 0.48)";
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.fillStyle = theme.neonCyan;
      ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.fillText("VISUAL SHOWCASE", width - 100, 37);
    }

    function drawAmphitheaterShowcase(snapshot, timeSec) {
      const time = typeof timeSec === "number" ? timeSec : 0;
      const level = (snapshot && snapshot.level) || NS.LevelRegistry.getById("level-3") || NS.LevelRegistry.getAll()[0];
      const lanes = (snapshot && snapshot.conveyor && snapshot.conveyor.lanes) || [];
      const nodes = (snapshot && snapshot.nodes) || [];
      const bpm = (level && level.bpm) || 96;

      updateShowcase(level, lanes, nodes, time);

      // Layer 1: Twilight dome, acoustic arches, balconies, spotlights
      drawAmphitheaterBackdrop(time, bpm);

      // Layer 2: Interlocking gears, equalizer towers, overhead pipes
      drawBackgroundMachinery(time, bpm);

      // Layer 3: Conveyor belts & brass emitters
      lanes.forEach(function (lane, idx) {
        drawConveyorBelt(lane, idx, time);
      });

      // Layer 4: Marimba resonator bars & resonance meters
      lanes.forEach(function (lane, idx) {
        if (lane.marimbaBar) {
          drawMarimbaBar(lane.marimbaBar, idx, showcase.barPulses[lane.id] || 0, time);
        }
      });

      // Layer 5: Glowing ambient signal beads
      showcase.beads.forEach(function (bead) {
        drawSignalBead(bead, time);
      });

      // Layer 6: Rheostat nodes & rotary diverters
      nodes.forEach(function (node) {
        drawRheostatNode(node, showcase.nodePulses[node.id] || 0, time);
      });

      // Layer 7: Ripples, sparks, musical notes & spotlight motes
      drawEffects();
      drawAmbientMotes(time);

      // Layer 8: Diegetic stage plaque
      drawStageBanner(level, time);
    }

    function render(state, snapshot, timeSec) {
      const GameState = NS.GameState;
      const dpr = resizeForDpr();

      if (state === GameState.VERIFICATION || state === GameState.BOOT) {
        drawVerificationScene();
        return dpr;
      }

      drawAmphitheaterShowcase(snapshot, timeSec);
      return dpr;
    }

    return {
      resizeForDpr: resizeForDpr,
      drawVerificationScene: drawVerificationScene,
      drawAmphitheaterShowcase: drawAmphitheaterShowcase,
      render: render,
    };
  }

  NS.Renderer = Object.freeze({
    create: createRenderer,
  });
})(window);
