(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  const CONFIG = Object.freeze({
    title: "MARIMBA RHEOSTAT",
    version: "0.2.0-arch",
    canvas: Object.freeze({
      id: "gameCanvas",
      statusId: "canvasStatus",
      logicalWidth: 960,
      logicalHeight: 540,
      maxDpr: 2,
    }),
    loop: Object.freeze({
      fixedDt: 1 / 60,
      maxFrameDt: 0.05,
    }),
    assets: Object.freeze({
      images: "./assets/images/",
      sounds: "./assets/sounds/",
      sprites: "./assets/sprites/",
    }),
    theme: Object.freeze({
      bgTop: "#1c1613",
      bgBottom: "#120e0c",
      gridLine: "rgba(226, 164, 92, 0.08)",
      frameLine: "rgba(226, 164, 92, 0.28)",
      accentAmber: "#e2a45c",
      accentCopper: "#c96f44",
      textPrimary: "#f4ebe1",
      textMuted: "#b2a192",
      ok: "#7ed097",
      error: "#f08a7e",
      // Percussion amphitheater arcade palette
      domeTop: "#100924",
      domeMid: "#291447",
      domeHorizon: "#4b1e54",
      woodDark: "#2d1421",
      woodMid: "#4d2031",
      woodLight: "#76303d",
      brassBright: "#ffd37a",
      brassMid: "#e29d42",
      brassDark: "#7e481a",
      copperGlow: "#ff7e47",
      neonCyan: "#38e4ff",
      neonMagenta: "#ff5ca8",
      neonEmerald: "#2ce69b",
      neonGold: "#ffd166",
      neonViolet: "#b388ff",
      beltBody: "#1c1f33",
      beltTread: "#313757",
      ivory: "#fff6e9",
    }),
    collision: Object.freeze({
      defaultBeadRadius: 12,
      defaultTriggerRadius: 28,
      defaultInteractRadius: 42,
      perfectRatio: 0.45,
    }),
    scoring: Object.freeze({
      perfect: 300,
      good: 150,
      offTune: 25,
      missed: 0,
      comboStep: 4,
      comboIncrement: 0.25,
      maxMultiplier: 3.0,
    }),
    storageKey: "marimba_rheostat_progress_v1",
  });

  NS.CONFIG = CONFIG;
})(window);
