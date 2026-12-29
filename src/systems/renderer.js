(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Reusable, layer-ordered Canvas 2D rendering system for MARIMBA RHEOSTAT.
   * Renders the percussion amphitheater, conveyor paths, starting points,
   * destination marimba bars, rhythmic/static obstacles, interactive rheostat
   * nodes, glowing signal beads, particles, and diegetic HUD.
   * Preserves drawVerificationScene() for diagnostic checks.
   */
  function createRenderer(canvas, ctx) {
    const config = NS.CONFIG;
    const U = NS.RenderUtils;
    const width = config.canvas.logicalWidth;
    const height = config.canvas.logicalHeight;
    const theme = config.theme;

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

    // Visual showcase state for smooth continuous ambient motion
    let showcase = {
      levelId: null,
      beads: [],
      particles: [],
      rings: [],
      callouts: [],
      barPulses: {},
      nodePulses: {},
      impactFlash: 0,
      spawnTimer: 0.15,
      branchToggle: 0,
      lastTime: 0,
    };

    // Custom pluggable render layers registered through registerLayer()
    const customLayers = [];

    function resizeForDpr() {
      const dpr = Math.min(global.devicePixelRatio || 1, config.canvas.maxDpr);
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return dpr;
    }

    function getNodeAccent(type) {
      if (type === "booster") return theme.neonEmerald;
      if (type === "damper") return theme.neonViolet;
      if (type === "diverter") return theme.neonCyan;
      return theme.copperGlow;
    }

    function getLaneGlowColor(lane, laneIndex) {
      if (lane.id.indexOf("branch-1") !== -1) return theme.neonMagenta;
      if (lane.id.indexOf("branch-0") !== -1) return theme.neonCyan;
      if (laneIndex === 1) return theme.neonEmerald;
      return theme.neonCyan;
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

    // ------------------------------------------------------------------
    // Preserved Canvas Verification Scene
    // ------------------------------------------------------------------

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

      const pad = 16;
      const len = 28;
      const r = width - pad;
      const b = height - pad;
      ctx.strokeStyle = theme.accentAmber;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad, pad + len); ctx.lineTo(pad, pad); ctx.lineTo(pad + len, pad);
      ctx.moveTo(r - len, pad); ctx.lineTo(r, pad); ctx.lineTo(r, pad + len);
      ctx.moveTo(r, b - len); ctx.lineTo(r, b); ctx.lineTo(r - len, b);
      ctx.moveTo(pad + len, b); ctx.lineTo(pad, b); ctx.lineTo(pad, b - len);
      ctx.stroke();

      const centerX = width / 2;
      const centerY = height / 2;
      [
        { width: 220, color: "#7f4428" },
        { width: 170, color: "#a55c34" },
        { width: 120, color: "#c97a46" },
        { width: 76, color: theme.accentAmber },
      ].forEach(function (bar, index) {
        ctx.fillStyle = bar.color;
        ctx.fillRect(centerX - bar.width / 2, centerY - 122 + index * 20, bar.width, 12);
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
    // Layer 1: Percussion Amphitheater Backdrop
    // ------------------------------------------------------------------

    function renderLayerBackdrop(rc) {
      const time = rc.time;
      const beatPulse = Math.pow(1 - ((time * (rc.bpm / 60)) % 1), 2.6);

      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, theme.domeTop);
      sky.addColorStop(0.45, theme.domeMid);
      sky.addColorStop(0.76, theme.domeHorizon);
      sky.addColorStop(1, "#220f24");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      U.drawGlowHalo(ctx, width * 0.5, height * 0.48, 30, 460, "rgba(255, 162, 92, 0.24)", 1);
      U.drawGlowHalo(ctx, width * 0.5, height * 0.48, 40, 320, "rgba(255, 92, 168, 0.14)", 1);

      stars.forEach(function (s) {
        const twinkle = 0.25 + 0.55 * Math.sin(time * 2.1 + s.phase);
        ctx.fillStyle = "rgba(255, 240, 200, " + twinkle.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Concentric acoustic dome ribs
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.ellipse(width / 2, height * 0.86, 280 + i * 115, 185 + i * 68, 0, Math.PI, Math.PI * 2);
        ctx.strokeStyle = i % 2 === 0 ? "rgba(255, 209, 122, 0.18)" : "rgba(56, 228, 255, 0.11)";
        ctx.lineWidth = i === 0 ? 3 : 1.5;
        ctx.stroke();
      }

      // Stepped wooden amphitheater seating balconies + curved footlights
      [
        { y: 120, depth: 50, color: "#2b1331", rim: "#9d5661", bulbs: 14 },
        { y: 175, depth: 62, color: "#361732", rim: "#c4745c", bulbs: 16 },
        { y: 238, depth: 82, color: "#3f1a2f", rim: "#e09a56", bulbs: 18 },
      ].forEach(function (tier, idx) {
        ctx.beginPath();
        ctx.moveTo(0, tier.y + 38);
        ctx.quadraticCurveTo(width * 0.5, tier.y - 54, width, tier.y + 38);
        ctx.lineTo(width, tier.y + tier.depth + 38);
        ctx.quadraticCurveTo(width * 0.5, tier.y + tier.depth - 34, 0, tier.y + tier.depth + 38);
        ctx.closePath();
        ctx.fillStyle = tier.color;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, tier.y + 38);
        ctx.quadraticCurveTo(width * 0.5, tier.y - 54, width, tier.y + 38);
        ctx.strokeStyle = tier.rim;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;

        for (let b = 1; b < tier.bulbs; b += 1) {
          const u = b / tier.bulbs;
          const bx = u * width;
          const by = (1 - u) * (1 - u) * (tier.y + 38) + 2 * (1 - u) * u * (tier.y - 54) + u * u * (tier.y + 38);
          const glow = Math.min(1, 0.45 + 0.35 * Math.sin(time * 3 + b * 0.7 + idx * 1.4) + beatPulse * 0.2);
          ctx.fillStyle =
            (b + idx) % 3 === 0
              ? "rgba(56, 228, 255, " + glow.toFixed(3) + ")"
              : "rgba(255, 214, 122, " + glow.toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Curved burnished stage floor deck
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

      ctx.strokeStyle = "rgba(255, 206, 120, 0.08)";
      ctx.lineWidth = 1;
      for (let l = -5; l <= 5; l += 1) {
        ctx.beginPath();
        ctx.moveTo(width * 0.5 + l * 46, stageTop - 10);
        ctx.lineTo(width * 0.5 + l * 145, height);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(0, stageTop + 26);
      ctx.quadraticCurveTo(width * 0.5, stageTop - 52, width, stageTop + 26);
      ctx.strokeStyle = "rgba(255, 208, 120, 0.42)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Sweeping volumetric spotlights
      U.drawSpotlightCone(ctx, 150, -10, 290 + Math.sin(time * 0.55) * 95, height + 20, 130, "rgba(56, 228, 255, 0.16)");
      U.drawSpotlightCone(ctx, width - 150, -10, width - 280 + Math.cos(time * 0.43) * 110, height + 20, 135, "rgba(255, 92, 168, 0.16)");
      U.drawSpotlightCone(ctx, width / 2, -14, width / 2 + Math.sin(time * 0.37 + 1.4) * 80, height + 10, 165, "rgba(255, 212, 122, 0.14)");
    }

    // ------------------------------------------------------------------
    // Layer 2: Background Machinery (Gears, Equalizer Towers, Conduits)
    // ------------------------------------------------------------------

    function drawEqualizerPanel(x, y, w, h, columns, time, bpm, phaseOffset) {
      U.roundedRectPath(ctx, x, y, w, h, 8);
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
          const bx = x + innerPad + c * (colW + colGap);
          const by = y + h - innerPad - (r + 1) * rowH - r * rowGap;
          ctx.fillStyle =
            r < level
              ? (r >= 7 ? theme.neonMagenta : r >= 4 ? theme.neonGold : r >= 2 ? theme.neonEmerald : theme.neonCyan)
              : "rgba(255, 255, 255, 0.06)";
          ctx.fillRect(bx, by, colW, rowH);
        }
      }
    }

    function renderLayerMachinery(rc) {
      const time = rc.time;
      ctx.save();
      ctx.globalAlpha = 0.78;
      U.drawGear(ctx, 78, 432, 48, 12, time * 0.32, "rgba(126, 72, 26, 0.85)", "rgba(255, 211, 122, 0.65)");
      U.drawGear(ctx, 142, 466, 30, 8, -time * 0.48, "rgba(92, 50, 24, 0.9)", "rgba(255, 165, 92, 0.65)");
      U.drawGear(ctx, width - 82, 438, 52, 14, -time * 0.28, "rgba(105, 58, 28, 0.85)", "rgba(255, 211, 122, 0.65)");
      U.drawGear(ctx, width - 148, 470, 28, 8, time * 0.52, "rgba(74, 42, 68, 0.9)", "rgba(56, 228, 255, 0.55)");

      ctx.globalAlpha = 0.38;
      U.drawGear(ctx, 46, 138, 34, 10, time * 0.2, "#4a2740", "#ffd37a");
      U.drawGear(ctx, width - 52, 134, 38, 10, -time * 0.18, "#4a2740", "#38e4ff");
      ctx.restore();

      drawEqualizerPanel(28, 262, 44, 114, 3, time, rc.bpm, 0);
      drawEqualizerPanel(width - 72, 262, 44, 114, 3, time, rc.bpm, 2.3);

      // Overhead conduit arch & resonance crest
      ctx.strokeStyle = "rgba(255, 198, 106, 0.26)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(48, 412);
      ctx.lineTo(48, 118);
      ctx.quadraticCurveTo(width / 2, 18, width - 48, 118);
      ctx.lineTo(width - 48, 412);
      ctx.stroke();

      const crestPulse = 0.6 + 0.35 * Math.sin(time * 2.5);
      U.drawGlowHalo(ctx, width / 2, 68, 2, 28, "rgba(255, 232, 158, 0.9)", crestPulse);
      U.drawGlowHalo(ctx, width / 2, 68, 4, 40, "rgba(255, 92, 168, 0.45)", crestPulse);

      // Oscilloscope sine ribbon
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
    }

    // ------------------------------------------------------------------
    // Layer 3: Conveyor Paths
    // ------------------------------------------------------------------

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

    function renderLayerConveyors(rc) {
      const globalMult = (rc.snapshot && rc.snapshot.conveyor && rc.snapshot.conveyor.globalSpeedMult) || 1;

      rc.lanes.forEach(function (lane, laneIndex) {
        const laneMult = (lane.speedMultiplier || 1) * globalMult;
        const speedColor = U.getSpeedColor(laneMult, theme);
        const glowColor = getLaneGlowColor(lane, laneIndex);
        const dir = lane.direction === -1 ? -1 : 1;
        const basePhase = (typeof lane.phasePx === "number" && (rc.state === NS.GameState.PLAYING || rc.state === NS.GameState.PAUSED))
          ? lane.phasePx
          : rc.time * (lane.baseSpeedPxPerSec || lane.speedPxPerSec || 120) * dir;
        const effectiveSpeed = (lane.baseSpeedPxPerSec || lane.speedPxPerSec || 120) * laneMult;

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Drop shadow
        ctx.save();
        ctx.translate(0, 10);
        ctx.strokeStyle = "rgba(7, 2, 18, 0.55)";
        ctx.lineWidth = 38;
        U.strokePolyline(ctx, lane.points);
        ctx.restore();

        // Outer brushed-brass chassis
        ctx.strokeStyle = lane.hovered ? "#b57435" : "#6c4223";
        ctx.lineWidth = 36;
        U.strokePolyline(ctx, lane.points);

        // Glowing neon side rails tinted subtly by speed tier in PLAYING
        ctx.strokeStyle = rc.state === NS.GameState.PLAYING || rc.state === NS.GameState.PAUSED ? speedColor : glowColor;
        ctx.globalAlpha = 0.65 + Math.min(0.32, laneMult * 0.14);
        ctx.lineWidth = 30;
        U.strokePolyline(ctx, lane.points);
        ctx.globalAlpha = 1;

        // Rubber belt surface
        ctx.strokeStyle = theme.beltBody;
        ctx.lineWidth = 24;
        U.strokePolyline(ctx, lane.points);

        // Animated moving tread slats driven by continuous lane phase
        ctx.strokeStyle = theme.beltTread;
        ctx.lineWidth = 20;
        ctx.setLineDash([8, 16]);
        ctx.lineDashOffset = -(basePhase * 0.75);
        U.strokePolyline(ctx, lane.points);
        ctx.setLineDash([]);

        // Center power trace with traveling energy pulse
        const tracePulse = 0.25 + 0.2 * Math.sin(rc.time * 5 + laneIndex);
        ctx.strokeStyle = speedColor;
        ctx.globalAlpha = tracePulse + Math.min(0.35, laneMult * 0.12);
        ctx.lineWidth = 2.4;
        U.strokePolyline(ctx, lane.points);
        ctx.globalAlpha = 1;

        // Moving directional chevrons oriented with forward/reverse travel direction
        const spacing = laneMult > 1.5 ? 52 : 68;
        const wrapped = ((basePhase * 0.75) % spacing + spacing) % spacing;
        const chevronFlip = dir === -1 ? Math.PI : 0;
        for (let d = wrapped; d < lane.totalLength - 18; d += spacing) {
          const pt = NS.ConveyorEntity.sampleLanePosition(lane, d);
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.angle + chevronFlip);
          ctx.strokeStyle = speedColor;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = laneMult > 1.5 ? 2.4 : 2;
          ctx.beginPath();
          ctx.moveTo(-4, -5);
          ctx.lineTo(3, 0);
          ctx.lineTo(-4, 5);
          ctx.stroke();
          ctx.restore();
        }

        // Brass rollers spinning with actual belt phase
        const wheelAngle = basePhase / 14;
        lane.points.forEach(function (pt, idx) {
          if (idx === 0 && lane.spawnPattern && lane.spawnPattern.length > 0) {
            return;
          }
          drawRoller(pt.x, pt.y, idx === lane.points.length - 1 ? 10 : 8, wheelAngle, speedColor);
        });

        // Diegetic Direction & Speed Visualization Pill near lane entry
        if (lane.totalLength >= 160) {
          const pillPt = NS.ConveyorEntity.sampleLanePosition(lane, 82);
          const arrow = dir === 1 ? "→" : "←";
          const label = arrow + " " + laneMult.toFixed(2).replace(/(\.\d)0$/, "$1") + "×";
          const py = pillPt.y + 30;
          U.drawGlassBadge(ctx, pillPt.x, py, label, {
            borderColor: speedColor,
            textColor: speedColor,
            minWidth: 56,
            height: 15,
            font: '700 9px ui-monospace, Menlo, Consolas, monospace',
          });

          // Tiny 4-segment speed meter bar under badge
          const activeSegs = Math.max(1, Math.min(4, Math.ceil((laneMult / 2.5) * 4)));
          for (let s = 0; s < 4; s += 1) {
            ctx.fillStyle = s < activeSegs ? speedColor : "rgba(255,255,255,0.14)";
            ctx.fillRect(pillPt.x - 19 + s * 10, py + 10, 8, 3);
          }

          // Subtle live px/s tooltip on hover
          if (lane.hovered) {
            U.drawGlassBadge(ctx, pillPt.x, py + 23, Math.round(effectiveSpeed) + " px/s", {
              borderColor: "rgba(255,255,255,0.45)",
              textColor: theme.ivory,
              minWidth: 58,
              height: 14,
            });
          }
        }

        ctx.restore();
      });
    }

    // ------------------------------------------------------------------
    // Layer 4: Starting Points (Ornate Brass Signal Emitters)
    // ------------------------------------------------------------------

    function renderLayerStartPoints(rc) {
      rc.lanes.forEach(function (lane, laneIndex) {
        if (!lane.spawnPattern || lane.spawnPattern.length === 0) {
          return;
        }
        const start = lane.points[0];
        if (!start) return;
        const glowColor = getLaneGlowColor(lane, laneIndex);
        const pulse = 0.65 + 0.35 * Math.sin(rc.time * 4 + laneIndex);
        const launchRing = ((rc.time * (rc.bpm / 60)) % 1);

        ctx.save();
        ctx.translate(start.x, start.y);

        // Expanding launch readiness ring
        ctx.beginPath();
        ctx.arc(-6, 0, 16 + launchRing * 22, 0, Math.PI * 2);
        ctx.strokeStyle = glowColor;
        ctx.globalAlpha = (1 - launchRing) * 0.52;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;

        U.drawGlowHalo(ctx, -4, 0, 4, 42, glowColor, 0.38 * pulse);

        // Brass emitter cannon body
        U.roundedRectPath(ctx, -26, -24, 36, 48, 11);
        const bodyGrad = ctx.createLinearGradient(-26, -24, 10, 24);
        bodyGrad.addColorStop(0, theme.brassBright);
        bodyGrad.addColorStop(0.5, theme.brassMid);
        bodyGrad.addColorStop(1, theme.brassDark);
        ctx.fillStyle = bodyGrad;
        ctx.fill();
        ctx.strokeStyle = "#3a1e0a";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Exit nozzle chevron
        ctx.fillStyle = glowColor;
        ctx.beginPath();
        ctx.moveTo(10, -8);
        ctx.lineTo(18, 0);
        ctx.lineTo(10, 8);
        ctx.closePath();
        ctx.fill();

        // Core crystal lens
        ctx.beginPath();
        ctx.arc(-8, 0, 10.5, 0, Math.PI * 2);
        ctx.fillStyle = "#160d2a";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-8, 0, 6.8, 0, Math.PI * 2);
        ctx.fillStyle = glowColor;
        ctx.globalAlpha = pulse;
        ctx.fill();
        ctx.globalAlpha = 1;

        // Clear START / lane badge
        U.drawGlassBadge(ctx, -8, -36, "START · " + lane.label, {
          borderColor: glowColor,
          textColor: theme.ivory,
          minWidth: 62,
        });

        ctx.restore();
      });
    }

    // ------------------------------------------------------------------
    // Layer 5: Destination Points (Marimba Resonator Bars)
    // ------------------------------------------------------------------

    function renderLayerDestinations(rc) {
      rc.lanes.forEach(function (lane, barIndex) {
        const bar = lane.marimbaBar;
        if (!bar) return;
        const pulse = showcase.barPulses[lane.id] || 0;
        const colors = getBarColorPair(barIndex);
        const bounce = pulse * 5 * Math.sin(rc.time * 42);
        const x = bar.x - bar.width / 2 + bounce;
        const y = bar.y - bar.height / 2;

        ctx.save();

        // Arrival reticle ring behind destination bar
        const reticlePulse = 0.5 + 0.5 * Math.sin(rc.time * 3 + barIndex * 1.2);
        ctx.beginPath();
        ctx.arc(bar.x, bar.y, 26 + reticlePulse * 6, 0, Math.PI * 2);
        ctx.strokeStyle = colors.glow;
        ctx.globalAlpha = 0.25 + pulse * 0.45;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        // Golden hanging resonator tubes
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

        U.drawGlowHalo(ctx, bar.x, bar.y, 8, 48 + pulse * 30, colors.glow, 0.25 + pulse * 0.55);

        // Lacquered marimba bar body
        U.roundedRectPath(ctx, x, y, bar.width, bar.height, 9);
        const barGrad = ctx.createLinearGradient(x, y, x + bar.width, y + bar.height);
        barGrad.addColorStop(0, pulse > 0.2 ? "#fff6d6" : colors.light);
        barGrad.addColorStop(0.45, colors.mid);
        barGrad.addColorStop(1, colors.dark);
        ctx.fillStyle = barGrad;
        ctx.fill();
        ctx.strokeStyle = pulse > 0.2 ? "#ffffff" : "#ffe8b3";
        ctx.lineWidth = pulse > 0.2 ? 2.5 : 1.6;
        ctx.stroke();

        // Wood grain sheen stripe
        ctx.fillStyle = "rgba(255, 255, 255, 0.26)";
        U.roundedRectPath(ctx, x + 5, y + 8, 6, bar.height - 16, 3);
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
        U.drawGlassBadge(ctx, x + bar.width / 2, y - 15, bar.note, {
          borderColor: colors.glow,
          textColor: theme.ivory,
          minWidth: 34,
        });

        // Vertical target resonance meter
        const mx = x + bar.width + 10;
        const my = y + 8;
        const mw = 8;
        const mh = bar.height - 16;
        U.roundedRectPath(ctx, mx, my, mw, mh, 4);
        ctx.fillStyle = "rgba(18, 10, 34, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 224, 160, 0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();

        const low = Math.max(0, bar.idealCharge - bar.tolerance);
        const high = Math.min(1, bar.idealCharge + bar.tolerance);
        ctx.fillStyle = theme.neonEmerald;
        U.roundedRectPath(ctx, mx + 1.5, my + mh * (1 - high), mw - 3, mh * (high - low), 2.5);
        ctx.fill();

        ctx.restore();
      });
    }

    // ------------------------------------------------------------------
    // Layer 6: Obstacles (Shutter Gates, Brass Bumpers, Static Coils)
    // ------------------------------------------------------------------

    function drawGateObstacle(obs, time, bpm) {
      const gx = obs.position.x;
      const gy = obs.position.y;
      const gateState = NS.CollisionSystem.getGateState(obs, time, bpm);
      const phase = gateState.phase;
      const openRatio = gateState.openRatio;
      const isOpen = gateState.isOpen;

      // Smooth slide factor (0 = closed, 1 = open)
      let slide = isOpen ? 1 : 0;
      const edge = 0.08;
      if (phase < edge) slide = phase / edge;
      else if (phase > openRatio - edge && phase < openRatio) slide = (openRatio - phase) / edge;
      else if (phase > 1 - edge) slide = (phase - (1 - edge)) / edge * 0.25;

      const statusColor = isOpen ? theme.neonEmerald : theme.neonMagenta;
      const gap = slide * 18;

      ctx.save();

      // Pillar posts above & below the conveyor
      [-32, 32].forEach(function (oy) {
        U.roundedRectPath(ctx, gx - 10, gy + oy - 8, 20, 16, 4);
        ctx.fillStyle = "#3b2038";
        ctx.fill();
        ctx.strokeStyle = theme.brassMid;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });

      // Upper & lower retractable hazard shutters
      [-1, 1].forEach(function (dir) {
        const innerEdge = gy + dir * gap;
        const outerEdge = gy + dir * 24;
        const sy = Math.min(innerEdge, outerEdge);
        const sh = Math.abs(outerEdge - innerEdge);
        if (sh > 2) {
          U.roundedRectPath(ctx, gx - 6, sy, 12, sh, 3);
          ctx.fillStyle = isOpen ? "rgba(44, 230, 155, 0.35)" : "#c93b6b";
          ctx.fill();
          ctx.strokeStyle = statusColor;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      });

      // Warning halo when closed
      if (!isOpen) {
        U.drawGlowHalo(ctx, gx, gy, 4, 34, theme.neonMagenta, 0.28 + 0.14 * Math.sin(time * 10));
      }

      // Beacon lamp atop upper post
      ctx.beginPath();
      ctx.arc(gx, gy - 32, 4.8, 0, Math.PI * 2);
      ctx.fillStyle = statusColor;
      ctx.fill();
      ctx.strokeStyle = "#fff6e9";
      ctx.lineWidth = 1;
      ctx.stroke();

      U.drawGlassBadge(ctx, gx, gy - 49, isOpen ? "OPEN" : "GATE", {
        borderColor: statusColor,
        textColor: statusColor,
        minWidth: 40,
      });

      ctx.restore();
    }

    function drawBumperObstacle(obs, time) {
      const bx = obs.position.x;
      const by = obs.position.y;
      const r = obs.radius || 22;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.4 + bx * 0.05);

      ctx.save();
      U.drawGlowHalo(ctx, bx, by, r * 0.4, r + 18 + pulse * 6, theme.copperGlow, 0.26);

      // Rotating studded outer brass ring
      U.drawGear(ctx, bx, by, r + 4, 10, time * 0.65, "#4b2434", theme.brassBright, "#26122c");

      // Inner lacquered dome
      const dome = ctx.createRadialGradient(bx - r * 0.28, by - r * 0.28, 2, bx, by, r * 0.72);
      dome.addColorStop(0, "#ffe49e");
      dome.addColorStop(0.5, "#ff7b47");
      dome.addColorStop(1, "#6f1f36");
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff1c7";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Label
      ctx.fillStyle = theme.ivory;
      ctx.font = '800 9px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(obs.label || "B", bx, by + 0.5);

      ctx.restore();
    }

    function drawStaticCoilObstacle(obs, time) {
      const cx = obs.position.x;
      const cy = obs.position.y;
      const r = obs.radius || 26;
      const rate = obs.pulseRate || 1.8;
      const pulse = 0.5 + 0.5 * Math.sin(time * rate * Math.PI);

      ctx.save();

      // Danger perimeter aura
      U.drawGlowHalo(ctx, cx, cy, 4, r + 26 + pulse * 10, theme.neonViolet, 0.34);

      ctx.beginPath();
      ctx.arc(cx, cy, r + 10 + pulse * 5, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(179, 136, 255, 0.42)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Hexagonal copper-rimmed coil pedestal
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const baseGrad = ctx.createRadialGradient(cx, cy, 3, cx, cy, r);
      baseGrad.addColorStop(0, "#5c2e8a");
      baseGrad.addColorStop(1, "#1e1036");
      ctx.fillStyle = baseGrad;
      ctx.fill();
      ctx.strokeStyle = theme.neonViolet;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Three glowing prong nodes + live crackling spark arcs
      const prongs = [];
      for (let p = 0; p < 3; p += 1) {
        const a = time * 0.9 + (p * Math.PI * 2) / 3;
        prongs.push({ x: cx + Math.cos(a) * (r * 0.72), y: cy + Math.sin(a) * (r * 0.72) });
      }
      prongs.forEach(function (pt, idx) {
        const next = prongs[(idx + 1) % prongs.length];
        U.drawSparkArc(ctx, pt.x, pt.y, next.x, next.y, 5, 5, time + idx, theme.neonCyan);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = theme.ivory;
        ctx.fill();
      });

      // Center core orb
      ctx.beginPath();
      ctx.arc(cx, cy, 7.5 + pulse * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = theme.neonViolet;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      U.drawGlassBadge(ctx, cx, cy + r + 20, "COIL", {
        borderColor: theme.neonViolet,
        textColor: "#e6d8ff",
        minWidth: 40,
      });

      ctx.restore();
    }

    function renderLayerObstacles(rc) {
      const obstacles = (rc.level && rc.level.obstacles) || [];
      obstacles.forEach(function (obs) {
        if (obs.type === "gate") {
          drawGateObstacle(obs, rc.time, rc.bpm);
        } else if (obs.type === "bumper") {
          drawBumperObstacle(obs, rc.time);
        } else if (obs.type === "static_coil") {
          drawStaticCoilObstacle(obs, rc.time);
        }
      });
    }

    // ------------------------------------------------------------------
    // Layer 7: Interactive Game Objects (Rheostat Sliders & Diverters)
    // ------------------------------------------------------------------

    function drawSliderRheostat(node, accent, pulse, time) {
      const halfTrack = node.trackLength / 2;
      const nx = node.position.x;
      const ny = node.position.y;
      const knobY = ny + halfTrack - node.value * node.trackLength;
      const isHighlighted = Boolean(node.hovered || node.selected);

      ctx.save();

      // Trigger zone aura on the conveyor
      const ringR = node.triggerRadius + pulse * 14 + (isHighlighted ? 5 : 0);
      ctx.beginPath();
      ctx.arc(nx, ny, ringR, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.08 + pulse * 0.25 + (isHighlighted ? 0.1 : 0);
      ctx.fill();
      ctx.globalAlpha = 0.48 + pulse * 0.45 + (isHighlighted ? 0.25 : 0);
      ctx.strokeStyle = isHighlighted ? "#ffffff" : accent;
      ctx.lineWidth = isHighlighted ? 2.2 : 1.6;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      if (isHighlighted || pulse > 0.15) {
        const orbAngle = time * 3.5;
        ctx.beginPath();
        ctx.arc(nx + Math.cos(orbAngle) * ringR, ny + Math.sin(orbAngle) * ringR, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      }

      // Brass housing shell
      U.roundedRectPath(ctx, nx - 22, ny - halfTrack - 14, 44, node.trackLength + 28, 14);
      const shellGrad = ctx.createLinearGradient(nx - 22, ny - halfTrack, nx + 22, ny + halfTrack);
      shellGrad.addColorStop(0, "rgba(52, 29, 64, 0.96)");
      shellGrad.addColorStop(1, "rgba(22, 12, 34, 0.96)");
      ctx.fillStyle = shellGrad;
      ctx.fill();
      ctx.strokeStyle = isHighlighted || pulse > 0.15 ? "#ffffff" : theme.brassMid;
      ctx.lineWidth = isHighlighted ? 2.5 : 2;
      ctx.stroke();

      // Tick marks
      ctx.strokeStyle = "rgba(255, 224, 165, 0.45)";
      ctx.lineWidth = 1.2;
      for (let t = 0; t <= 6; t += 1) {
        const ty = ny - halfTrack + (t / 6) * node.trackLength;
        ctx.beginPath();
        ctx.moveTo(nx - 17, ty); ctx.lineTo(nx - 12, ty);
        ctx.moveTo(nx + 12, ty); ctx.lineTo(nx + 17, ty);
        ctx.stroke();
      }

      // Inner copper/glowing coil cylinder
      U.roundedRectPath(ctx, nx - 7, ny - halfTrack, 14, node.trackLength, 7);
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

      // Interactive beveled brass knob
      const knobGlow = 0.35 + pulse * 0.65 + (isHighlighted ? 0.5 : 0.12 * Math.sin(time * 4));
      ctx.shadowColor = accent;
      ctx.shadowBlur = 14 * knobGlow;
      U.roundedRectPath(ctx, nx - 18, knobY - 10, 36, 20, 7);
      const knobGrad = ctx.createLinearGradient(nx - 18, knobY - 10, nx + 18, knobY + 10);
      knobGrad.addColorStop(0, theme.brassBright);
      knobGrad.addColorStop(0.55, theme.brassMid);
      knobGrad.addColorStop(1, theme.brassDark);
      ctx.fillStyle = knobGrad;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = isHighlighted ? "#ffffff" : "#fff1c7";
      ctx.lineWidth = isHighlighted ? 2 : 1.4;
      ctx.stroke();

      U.roundedRectPath(ctx, nx - 9, knobY - 2.5, 18, 5, 2.5);
      ctx.fillStyle = accent;
      ctx.fill();

      // Node type badge + Pitch offset badge above housing
      const label = node.type === "booster" ? "BOOST" : node.type === "damper" ? "DAMP" : "ATTEN";
      const pitchSt = NS.RheostatEntity.getPitchOffsetSemitones(node);
      const pitchText = pitchSt > 0 ? "+" + pitchSt + "st" : pitchSt < 0 ? pitchSt + "st" : "0st";
      U.drawGlassBadge(ctx, nx, ny - halfTrack - 28, label + " · " + pitchText, {
        borderColor: accent,
        minWidth: 74,
      });

      // Live Resistance (R %) & Coupled Conveyor Speed readout below housing
      const resistancePct = Math.round(NS.RheostatEntity.getResistance(node) * 100);
      const speedMult = typeof node.coupledSpeedMult === "number" ? node.coupledSpeedMult : 1.0;
      const speedColor = U.getSpeedColor(speedMult, theme);
      const rLabel = (node.keyBinding ? "[" + node.keyBinding + "] " : "") + "R " + resistancePct + "%";

      U.drawGlassBadge(ctx, nx, ny + halfTrack + 24, rLabel, {
        borderColor: isHighlighted ? "#ffffff" : accent,
        textColor: theme.ivory,
        minWidth: 66,
      });

      const speedText = speedMult.toFixed(2).replace(/(\.\d)0$/, "$1") + "× · " + (node.coupledSpeedPxPerSec || 120);
      U.drawGlassBadge(ctx, nx, ny + halfTrack + 42, speedText, {
        borderColor: speedColor,
        textColor: speedColor,
        minWidth: 74,
        height: 14,
      });

      ctx.restore();
    }

    function drawDiverterNode(node, pulse, time) {
      const nx = node.position.x;
      const ny = node.position.y;
      const branch = Math.round(node.value) % 2;
      const branchColor = branch === 0 ? theme.neonCyan : theme.neonMagenta;
      const vaneAngle = branch === 0 ? -0.58 : 0.58;
      const isHighlighted = Boolean(node.hovered || node.selected);

      ctx.save();
      ctx.translate(nx, ny);

      U.drawGlowHalo(ctx, 0, 0, 10, 52 + pulse * 18 + (isHighlighted ? 10 : 0), branchColor, 0.42);

      // Rotating dashed outer indicator ring
      ctx.save();
      ctx.rotate(time * 0.6);
      ctx.strokeStyle = isHighlighted ? "#ffffff" : branchColor;
      ctx.lineWidth = isHighlighted ? 2.2 : 1.6;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, 35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Riveted brass turret base
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      const baseGrad = ctx.createRadialGradient(-8, -8, 4, 0, 0, 30);
      baseGrad.addColorStop(0, "#47255a");
      baseGrad.addColorStop(1, "#1b0d2c");
      ctx.fillStyle = baseGrad;
      ctx.fill();
      ctx.strokeStyle = isHighlighted ? "#ffffff" : theme.brassBright;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Dual exit status lamps
      [
        { angle: -0.62, color: theme.neonCyan, active: branch === 0 },
        { angle: 0.62, color: theme.neonMagenta, active: branch === 1 },
      ].forEach(function (lamp) {
        ctx.beginPath();
        ctx.arc(Math.cos(lamp.angle) * 20, Math.sin(lamp.angle) * 20, lamp.active ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = lamp.active ? lamp.color : "rgba(255,255,255,0.18)";
        ctx.fill();
      });

      // Directional pointer vane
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

      // Faceted center crystal
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = branchColor;
      ctx.fill();

      U.drawGlassBadge(ctx, 0, -46, "DIVERTER", { borderColor: branchColor, minWidth: 58 });
      U.drawGlassBadge(ctx, 0, 46, branch === 0 ? "PATH B1" : "PATH B2", {
        borderColor: isHighlighted ? "#ffffff" : branchColor,
        textColor: branchColor,
        minWidth: 56,
      });

      ctx.restore();
    }

    function renderLayerInteractiveObjects(rc) {
      rc.nodes.forEach(function (node) {
        const pulse = showcase.nodePulses[node.id] || 0;
        if (node.type === "diverter") {
          drawDiverterNode(node, pulse, rc.time);
        } else {
          drawSliderRheostat(node, getNodeAccent(node.type), pulse, rc.time);
        }
      });
    }

    // ------------------------------------------------------------------
    // Layer 8-10: Signal Beads, Effects, Ambient Motes & Stage HUD
    // ------------------------------------------------------------------

    function resetShowcaseForLevel(level, lanes, nodes) {
      showcase = {
        levelId: level ? level.id : null,
        beads: [],
        particles: [],
        rings: [],
        callouts: [],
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

    function updateShowcase(level, lanes, nodes, time, state) {
      if (!level || !lanes || !lanes.length) {
        return;
      }
      if (showcase.levelId !== level.id) {
        resetShowcaseForLevel(level, lanes, nodes);
        showcase.lastTime = time;
      }
      const dt = Math.min(Math.max(time - showcase.lastTime, 0), 0.05);
      showcase.lastTime = time;
      if (dt === 0) {
        return;
      }

      const laneMap = {};
      lanes.forEach(function (l) { laneMap[l.id] = l; });

      Object.keys(showcase.barPulses).forEach(function (k) {
        showcase.barPulses[k] = Math.max(0, showcase.barPulses[k] - dt * 2.6);
      });
      Object.keys(showcase.nodePulses).forEach(function (k) {
        showcase.nodePulses[k] = Math.max(0, showcase.nodePulses[k] - dt * 2.4);
      });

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
              charge: 0.72,
              color: getLaneGlowColor(lane, idx),
              hitNodes: {},
              trail: [],
            });
          }
        });
      }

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
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 10) b.trail.shift();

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
              ? (Math.round(node.value) % 2 === 0 ? theme.neonCyan : theme.neonMagenta)
              : getNodeAccent(node.type);
            spawnRipple(node.position.x, node.position.y, accent, 54);
            spawnBurst(node.position.x, node.position.y, accent, 7, false);

            if (node.type === "diverter" && node.targetLaneIds.length > 0) {
              const targetIdx = state === NS.GameState.PLAYING
                ? Math.round(node.value) % node.targetLaneIds.length
                : showcase.branchToggle % node.targetLaneIds.length;
              if (state !== NS.GameState.PLAYING) {
                node.value = targetIdx;
                showcase.branchToggle += 1;
              }
              b.laneId = node.targetLaneIds[targetIdx];
              b.distancePx = 0;
              b.color = targetIdx === 0 ? theme.neonCyan : theme.neonMagenta;
            } else if (node.type === "attenuator") {
              b.charge = Math.max(0.25, b.charge * (1 - node.value * 0.55));
              b.color = U.getChargeColor(b.charge, theme);
            } else if (node.type === "booster") {
              b.charge = Math.min(1.0, b.charge + node.value * 0.45);
              b.color = U.getChargeColor(b.charge, theme);
            }
          }
        });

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

    function decayVisualEffects(dt) {
      if (dt <= 0) return;
      Object.keys(showcase.barPulses).forEach(function (k) {
        showcase.barPulses[k] = Math.max(0, showcase.barPulses[k] - dt * 2.6);
      });
      Object.keys(showcase.nodePulses).forEach(function (k) {
        showcase.nodePulses[k] = Math.max(0, showcase.nodePulses[k] - dt * 2.4);
      });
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
      showcase.callouts = (showcase.callouts || []).filter(function (c) {
        c.life -= dt * 1.05;
        c.y += c.vy * dt;
        return c.life > 0;
      });
      showcase.impactFlash = Math.max(0, (showcase.impactFlash || 0) - dt * 2.8);
    }

    function spawnCallout(x, y, text, color) {
      if (!showcase.callouts) {
        showcase.callouts = [];
      }
      showcase.callouts.push({
        x: x,
        y: y,
        vy: -28,
        text: text,
        color: color,
        life: 1.0,
      });
    }

    function notifyBeadSpawn(lane, bead) {
      if (!bead) return;
      const color = bead.color || U.getChargeColor(bead.charge, theme);
      spawnRipple(bead.x, bead.y, color, 40);
      spawnBurst(bead.x, bead.y, theme.brassBright, 5, false);
    }

    function notifyDirectionChange(lane, bead, newDir) {
      if (!bead) return;
      const color = newDir === -1 ? theme.neonMagenta : theme.neonCyan;
      spawnRipple(bead.x, bead.y, color, 48);
      spawnBurst(bead.x, bead.y, color, 8, false);
      spawnCallout(bead.x, bead.y - 22, newDir === -1 ? "← REV" : "FWD →", color);
    }

    function notifyBeadReroute(fromLane, toLane, bead, node) {
      if (!node) return;
      const color = toLane && toLane.id.indexOf("branch-1") !== -1 ? theme.neonMagenta : theme.neonCyan;
      spawnRipple(node.position.x, node.position.y, color, 62);
      spawnBurst(node.position.x, node.position.y, color, 9, false);
      if (bead) {
        bead.color = color;
      }
    }

    function notifyObstacleCollision(obs, bead) {
      const cx = (bead && bead.x) || (obs && obs.position && obs.position.x) || width / 2;
      const cy = (bead && bead.y) || (obs && obs.position && obs.position.y) || height / 2;
      showcase.impactFlash = 0.85;
      spawnRipple(cx, cy, theme.error, 76);
      spawnBurst(cx, cy, theme.neonMagenta, 14, false);
      spawnCallout(cx, cy - 26, "COLLISION!", theme.error);
    }

    function notifyNodeHit(node, bead) {
      if (!node) return;
      const accent = node.type === "diverter"
        ? (Math.round(node.value) % 2 === 0 ? theme.neonCyan : theme.neonMagenta)
        : getNodeAccent(node.type);
      showcase.nodePulses[node.id] = 1;
      spawnRipple(node.position.x, node.position.y, accent, 54);
      spawnBurst(node.position.x, node.position.y, accent, 7, false);
      if (bead) {
        bead.color = U.getChargeColor(bead.charge, theme);
      }
    }

    function notifyBarStrike(lane, bead, evalRes) {
      if (!lane || !lane.marimbaBar) return;
      const quality = (evalRes && evalRes.quality) || "GOOD";
      const color = quality === "PERFECT"
        ? theme.neonEmerald
        : quality === "GOOD"
          ? theme.neonGold
          : theme.neonMagenta;
      showcase.barPulses[lane.id] = 1;
      spawnRipple(lane.marimbaBar.x, lane.marimbaBar.y, color, 68);
      if (quality === "PERFECT") {
        spawnRipple(lane.marimbaBar.x, lane.marimbaBar.y, theme.ivory, 88);
      }
      spawnBurst(lane.marimbaBar.x, lane.marimbaBar.y, color, quality === "PERFECT" ? 15 : 11, true);

      const noteLabel = lane.marimbaBar.note || "";
      const tag = quality === "OFF_TUNE" && evalRes && evalRes.tendency
        ? "OFF · " + evalRes.tendency
        : quality + (noteLabel ? " · " + noteLabel : "");
      spawnCallout(lane.marimbaBar.x - 10, lane.marimbaBar.y - lane.marimbaBar.height / 2 - 28, tag, color);
    }

    function renderLayerEntities(rc) {
      const useLiveBeads = rc.state === NS.GameState.PLAYING || rc.state === NS.GameState.PAUSED;
      const list = useLiveBeads && rc.snapshot && rc.snapshot.conveyor
        ? rc.snapshot.conveyor.beads
        : showcase.beads;

      list.forEach(function (bead) {
        const beadColor = bead.color || U.getChargeColor(bead.charge, theme);
        const trail = bead.trail || [];

        ctx.save();
        for (let i = 0; i < trail.length; i += 1) {
          const pt = trail[i];
          const ratio = (i + 1) / trail.length;
          ctx.fillStyle = beadColor;
          ctx.globalAlpha = ratio * 0.36;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 3 + ratio * 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        U.drawGlowHalo(ctx, bead.x, bead.y, 2, 24, beadColor, 0.9);

        // Outer progress halo ring showing distance toward destination bar
        if (typeof bead.progress === "number" && useLiveBeads) {
          ctx.beginPath();
          ctx.arc(bead.x, bead.y, 14.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * bead.progress);
          ctx.strokeStyle = beadColor;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.beginPath();
        ctx.arc(bead.x, bead.y, 10.5, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.strokeStyle = beadColor;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Directional inner core chevron oriented with live travel direction
        ctx.save();
        ctx.translate(bead.x, bead.y);
        ctx.rotate(typeof bead.angle === "number" ? bead.angle : rc.time * 3.8);
        ctx.fillStyle = beadColor;
        ctx.beginPath();
        ctx.moveTo(5.5, 0);
        ctx.lineTo(-3.5, -4);
        ctx.lineTo(-1.5, 0);
        ctx.lineTo(-3.5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.restore();
      });
    }

    function renderLayerEffects() {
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

      // Rising pitch/judgment callouts over struck marimba bars
      (showcase.callouts || []).forEach(function (c) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, c.life * 1.2));
        U.drawGlassBadge(ctx, c.x, c.y, c.text, {
          borderColor: c.color,
          textColor: c.color,
          minWidth: 86,
          height: 18,
          font: '800 10px ui-monospace, Menlo, Consolas, monospace',
        });
        ctx.restore();
      });

      // Stage impact border vignette on obstacle collision
      if (showcase.impactFlash > 0) {
        ctx.save();
        ctx.strokeStyle = theme.error;
        ctx.globalAlpha = showcase.impactFlash * 0.65;
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, width - 10, height - 10);
        ctx.restore();
      }
    }

    function renderLayerAmbient(rc) {
      motes.forEach(function (m) {
        const y = ((m.y - rc.time * m.speed) % (height - 40) + (height - 40)) % (height - 40) + 20;
        const x = m.x + Math.sin(rc.time * 0.9 + m.phase) * m.sway;
        ctx.fillStyle = m.color;
        ctx.globalAlpha = 0.22 + 0.28 * Math.sin(rc.time * 1.8 + m.phase);
        ctx.beginPath();
        ctx.arc(x, y, m.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }

    function renderLayerStageHud(rc) {
      const level = rc.level;
      if (!level) return;
      const beat = Math.pow(1 - ((rc.time * (rc.bpm / 60)) % 1), 3);

      U.roundedRectPath(ctx, 22, 18, 304, 42, 12);
      ctx.fillStyle = "rgba(18, 9, 34, 0.76)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 211, 122, 0.45)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(42, 39, 5 + beat * 2, 0, Math.PI * 2);
      ctx.fillStyle = theme.neonGold;
      ctx.fill();

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = theme.brassBright;
      ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
      const obsCount = (level.obstacles || []).length;
      ctx.fillText("STAGE 0" + level.index + "  ·  " + rc.bpm + " BPM  ·  " + obsCount + " OBS", 58, 30);

      ctx.fillStyle = theme.ivory;
      ctx.font = '800 14px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
      ctx.fillText(level.name.toUpperCase(), 58, 46);

      if (rc.state !== NS.GameState.PLAYING) {
        U.drawGlassBadge(ctx, width - 100, 37, "VISUAL SHOWCASE", {
          borderColor: "rgba(56, 228, 255, 0.48)",
          textColor: theme.neonCyan,
          minWidth: 156,
          height: 30,
          font: '700 10px ui-monospace, Menlo, Consolas, monospace',
        });
      }

      // Active Echo Dampener visual warning, acoustic veil & timing indicator
      const damp = rc.snapshot && rc.snapshot.conveyor && rc.snapshot.conveyor.dampener;
      if (damp && damp.phase !== "IDLE") {
        const isWarn = damp.phase === "WARN";
        const color = isWarn ? theme.neonGold : theme.neonViolet;
        const pulse = 0.55 + 0.45 * Math.sin(rc.time * (isWarn ? 10 : 6));
        const label = isWarn
          ? "ECHO DAMPENER IN " + damp.timeRemainingSec.toFixed(1) + "s"
          : "DAMPENER ACTIVE (" + damp.timeRemainingSec.toFixed(1) + "s) · LOCKED";

        ctx.save();
        if (!isWarn) {
          ctx.fillStyle = "rgba(110, 62, 185, 0.14)";
          ctx.fillRect(0, 0, width, height);
          ctx.strokeStyle = "rgba(179, 136, 255, 0.25)";
          ctx.lineWidth = 1.5;
          for (let wy = 120; wy <= 420; wy += 60) {
            ctx.beginPath();
            for (let wx = 40; wx <= width - 40; wx += 24) {
              const yOff = Math.sin(wx * 0.03 + rc.time * 5 + wy) * 6;
              if (wx === 40) ctx.moveTo(wx, wy + yOff);
              else ctx.lineTo(wx, wy + yOff);
            }
            ctx.stroke();
          }
        }

        ctx.strokeStyle = color;
        ctx.globalAlpha = pulse * 0.45;
        ctx.lineWidth = isWarn ? 4 : 6;
        ctx.strokeRect(8, 8, width - 16, height - 16);
        ctx.globalAlpha = 1;
        U.drawGlassBadge(ctx, width / 2, 34, label, {
          borderColor: color,
          textColor: color,
          minWidth: isWarn ? 210 : 258,
          height: 24,
          font: '800 11px ui-monospace, Menlo, Consolas, monospace',
        });
        ctx.restore();
      }

      // Configurable Ebb & Flood Tide visual indicator
      const tideInfo = rc.snapshot && rc.snapshot.conveyor && rc.snapshot.conveyor.tideState;
      if (tideInfo && rc.state === NS.GameState.PLAYING) {
        const isEbb = tideInfo.phase === "EBB";
        const tideColor = tideInfo.warning ? theme.neonGold : (isEbb ? theme.neonMagenta : theme.neonCyan);
        const tideText = tideInfo.warning
          ? "TIDE SHIFT IN " + tideInfo.timeRemainingSec.toFixed(1) + "s"
          : (isEbb ? "TIDE: EBB ←" : "TIDE: FLOOD →");
        U.drawGlassBadge(ctx, width - 110, 34, tideText, {
          borderColor: tideColor,
          textColor: tideColor,
          minWidth: 164,
          height: 24,
          font: '800 10px ui-monospace, Menlo, Consolas, monospace',
        });
      }
    }

    // Core ordered render pipeline
    const pipeline = [
      { id: "backdrop", draw: renderLayerBackdrop },
      { id: "machinery", draw: renderLayerMachinery },
      { id: "conveyors", draw: renderLayerConveyors },
      { id: "startPoints", draw: renderLayerStartPoints },
      { id: "destinations", draw: renderLayerDestinations },
      { id: "obstacles", draw: renderLayerObstacles },
      { id: "interactiveObjects", draw: renderLayerInteractiveObjects },
      { id: "entities", draw: renderLayerEntities },
      { id: "effects", draw: renderLayerEffects },
      { id: "ambient", draw: renderLayerAmbient },
      { id: "stageHud", draw: renderLayerStageHud },
    ];

    function registerLayer(id, drawFn) {
      if (id && typeof drawFn === "function") {
        customLayers.push({ id: id, draw: drawFn });
      }
    }

    function drawAmphitheaterShowcase(snapshot, timeSec, state) {
      const time = typeof timeSec === "number" ? timeSec : 0;
      const level = (snapshot && snapshot.level) || NS.LevelRegistry.getById("level-3") || NS.LevelRegistry.getAll()[0];
      const lanes = (snapshot && snapshot.conveyor && snapshot.conveyor.lanes) || [];
      const nodes = (snapshot && snapshot.nodes) || [];
      const bpm = (level && level.bpm) || 96;

      if (state === NS.GameState.PLAYING) {
        const dt = Math.min(Math.max(time - showcase.lastTime, 0), 0.05);
        showcase.lastTime = time;
        decayVisualEffects(dt);
      } else if (state !== NS.GameState.PAUSED) {
        updateShowcase(level, lanes, nodes, time, state);
      }

      const renderContext = {
        ctx: ctx,
        width: width,
        height: height,
        theme: theme,
        time: time,
        bpm: bpm,
        level: level,
        lanes: lanes,
        nodes: nodes,
        state: state,
        snapshot: snapshot,
      };

      pipeline.forEach(function (layer) {
        layer.draw(renderContext);
      });
      customLayers.forEach(function (layer) {
        layer.draw(renderContext);
      });
    }

    function render(state, snapshot, timeSec) {
      const GameState = NS.GameState;
      const dpr = resizeForDpr();

      if (state === GameState.VERIFICATION || state === GameState.BOOT) {
        drawVerificationScene();
        return dpr;
      }

      drawAmphitheaterShowcase(snapshot, timeSec, state);
      return dpr;
    }

    return {
      resizeForDpr: resizeForDpr,
      drawVerificationScene: drawVerificationScene,
      drawAmphitheaterShowcase: drawAmphitheaterShowcase,
      notifyBeadSpawn: notifyBeadSpawn,
      notifyDirectionChange: notifyDirectionChange,
      notifyBeadReroute: notifyBeadReroute,
      notifyObstacleCollision: notifyObstacleCollision,
      notifyNodeHit: notifyNodeHit,
      notifyBarStrike: notifyBarStrike,
      registerLayer: registerLayer,
      getLayerIds: function () {
        return pipeline.concat(customLayers).map(function (l) { return l.id; });
      },
      render: render,
    };
  }

  NS.Renderer = Object.freeze({
    create: createRenderer,
  });
})(window);
