(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Declarative level configurations for MARIMBA RHEOSTAT.
   * All coordinates use the logical 960 x 540 Canvas space.
   * Note: Gameplay execution is not wired yet — these definitions establish the schema.
   */
  const LEVELS = Object.freeze([
    {
      id: "level-1",
      index: 1,
      name: "First Rhythm",
      bpm: 84,
      timeSignature: [4, 4],
      durationBeats: 24,
      integrityMax: 5,
      allowReverse: false,
      objective: {
        targetHits: 6,
        description: "Land 6 tuned hits on the C4 marimba bar",
      },
      tutorialHint: "Drag Node [1] or [2] (or press 1/2 + ↑↓) to adjust conveyor speed & tune mallets into the green C4 band.",
      starThresholds: { one: 0.55, two: 0.78, three: 0.92 },
      conveyors: [
        {
          id: "lane-a",
          label: "A",
          allowReverse: false,
          points: [
            { x: 96, y: 270 },
            { x: 820, y: 270 },
          ],
          speedPxPerSec: 115,
          spawnPattern: [
            { beat: 1, charge: 0.85, targetBand: [0.42, 0.68], note: "C4" },
            { beat: 4, charge: 0.8, targetBand: [0.42, 0.68], note: "C4" },
            { beat: 7, charge: 0.9, targetBand: [0.42, 0.68], note: "C4" },
          ],
          marimbaBar: {
            x: 836,
            y: 270,
            width: 34,
            height: 116,
            note: "C4",
            frequencyHz: 261.63,
            idealCharge: 0.55,
            tolerance: 0.16,
          },
        },
      ],
      rheostats: [
        {
          id: "node-1-att",
          type: "attenuator",
          laneId: "lane-a",
          position: { x: 340, y: 270 },
          orientation: "vertical",
          initialValue: 0.35,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxAttenuation: 0.7,
          locked: false,
          keyBinding: "1",
        },
        {
          id: "node-1-boost",
          type: "booster",
          laneId: "lane-a",
          position: { x: 600, y: 270 },
          orientation: "vertical",
          initialValue: 0.25,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxBoost: 0.5,
          locked: false,
          keyBinding: "2",
        },
      ],
      obstacles: [],
      theme: { accent: "#e2a45c", backgroundTint: "#1c1613" },
    },
    {
      id: "level-2",
      index: 2,
      name: "Dual Currents",
      bpm: 96,
      timeSignature: [4, 4],
      durationBeats: 32,
      integrityMax: 4,
      tideCycle: {
        periodBeats: 16,
        ebbRatio: 0.25, // 12 beats FLOOD ->, 4 beats EBB <-
      },
      objective: {
        targetHits: 8,
        description: "Land 8 tuned hits across both currents",
      },
      tutorialHint: "Dual Currents: Tune nodes [1]–[3] across both lanes. Watch the Ebb & Flood tide reversals and timed gate!",
      starThresholds: { one: 0.6, two: 0.8, three: 0.94 },
      conveyors: [
        {
          id: "lane-upper",
          label: "U",
          points: [
            { x: 96, y: 195 },
            { x: 820, y: 195 },
          ],
          speedPxPerSec: 130,
          spawnPattern: [
            { beat: 1, charge: 0.9, targetBand: [0.42, 0.62], note: "D4" },
            { beat: 6, charge: 0.95, targetBand: [0.42, 0.62], note: "F#4" },
          ],
          marimbaBar: {
            x: 836,
            y: 195,
            width: 34,
            height: 100,
            note: "D4",
            frequencyHz: 293.66,
            idealCharge: 0.52,
            tolerance: 0.15,
          },
        },
        {
          id: "lane-lower",
          label: "L",
          points: [
            { x: 96, y: 345 },
            { x: 820, y: 345 },
          ],
          speedPxPerSec: 130,
          spawnPattern: [
            { beat: 3.5, charge: 0.42, targetBand: [0.6, 0.82], note: "A4" },
            { beat: 8.5, charge: 0.46, targetBand: [0.6, 0.82], note: "D5" },
          ],
          marimbaBar: {
            x: 836,
            y: 345,
            width: 34,
            height: 100,
            note: "A4",
            frequencyHz: 440.0,
            idealCharge: 0.71,
            tolerance: 0.15,
          },
        },
      ],
      rheostats: [
        {
          id: "node-u1",
          type: "attenuator",
          laneId: "lane-upper",
          position: { x: 380, y: 195 },
          orientation: "vertical",
          initialValue: 0.5,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxAttenuation: 0.85,
          locked: false,
          keyBinding: "1",
        },
        {
          id: "node-l1",
          type: "booster",
          laneId: "lane-lower",
          position: { x: 450, y: 345 },
          orientation: "vertical",
          initialValue: 0.5,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxBoost: 0.8,
          locked: false,
          keyBinding: "2",
        },
        {
          id: "node-l2",
          type: "attenuator",
          laneId: "lane-lower",
          position: { x: 625, y: 345 },
          orientation: "vertical",
          initialValue: 0.15,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxAttenuation: 0.6,
          locked: false,
          keyBinding: "3",
        },
      ],
      obstacles: [
        {
          id: "obs-2-coil",
          type: "static_coil",
          position: { x: 315, y: 270 },
          radius: 26,
          pulseRate: 1.6,
        },
        {
          id: "obs-2-gate",
          type: "gate",
          laneId: "lane-upper",
          position: { x: 675, y: 195 },
          cycleBeats: 4,
          openRatio: 0.58,
          phaseOffset: 0.25,
        },
        {
          id: "obs-2-bumper",
          type: "bumper",
          position: { x: 675, y: 278 },
          radius: 22,
          label: "D1",
        },
      ],
      theme: { accent: "#d99b52", backgroundTint: "#1d1612" },
    },
    {
      id: "level-3",
      index: 3,
      name: "Echo Dampeners",
      bpm: 104,
      timeSignature: [4, 4],
      durationBeats: 36,
      integrityMax: 4,
      echoDampener: {
        periodBeats: 16,
        warnBeats: 3,
        activeBeats: 4,
        speedFactor: 0.45,
      },
      objective: {
        targetHits: 10,
        description: "Land 10 tuned hits while enduring Echo Dampener pulses",
      },
      tutorialHint: "Echo Dampeners: Watch for the amber ECHO warning! Active dampener pulses temporarily slow all conveyors.",
      starThresholds: { one: 0.62, two: 0.82, three: 0.94 },
      conveyors: [
        {
          id: "lane-in",
          label: "IN",
          points: [
            { x: 96, y: 270 },
            { x: 240, y: 270 },
            { x: 380, y: 270 },
          ],
          speedPxPerSec: 138,
          spawnPattern: [
            { beat: 1.5, charge: 0.72, targetBand: [0.52, 0.76], note: "E4", routeHint: 0 },
            { beat: 5.5, charge: 0.74, targetBand: [0.44, 0.68], note: "B4", routeHint: 1 },
          ],
          marimbaBar: null,
        },
        {
          id: "lane-branch-0",
          label: "B1",
          points: [
            { x: 380, y: 270 },
            { x: 490, y: 165 },
            { x: 650, y: 165 },
            { x: 820, y: 195 },
          ],
          speedPxPerSec: 138,
          spawnPattern: [],
          marimbaBar: {
            x: 836,
            y: 195,
            width: 34,
            height: 94,
            note: "E4",
            frequencyHz: 329.63,
            idealCharge: 0.64,
            tolerance: 0.15,
          },
        },
        {
          id: "lane-branch-1",
          label: "B2",
          points: [
            { x: 380, y: 270 },
            { x: 490, y: 375 },
            { x: 650, y: 375 },
            { x: 820, y: 345 },
          ],
          speedPxPerSec: 138,
          spawnPattern: [],
          marimbaBar: {
            x: 836,
            y: 345,
            width: 34,
            height: 94,
            note: "B4",
            frequencyHz: 493.88,
            idealCharge: 0.56,
            tolerance: 0.15,
          },
        },
      ],
      rheostats: [
        {
          id: "node-3-boost",
          type: "booster",
          laneId: "lane-in",
          position: { x: 220, y: 270 },
          orientation: "vertical",
          initialValue: 0.35,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxBoost: 0.6,
          locked: false,
          keyBinding: "1",
        },
        {
          id: "node-div-1",
          type: "diverter",
          laneId: "lane-in",
          targetLaneIds: ["lane-branch-0", "lane-branch-1"],
          position: { x: 380, y: 270 },
          orientation: "radial",
          initialValue: 0,
          step: 1,
          triggerRadius: 28,
          interactRadius: 46,
          locked: false,
          keyBinding: "2",
        },
        {
          id: "node-b1-att",
          type: "attenuator",
          laneId: "lane-branch-0",
          position: { x: 575, y: 165 },
          orientation: "vertical",
          initialValue: 0.35,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxAttenuation: 0.8,
          locked: false,
          keyBinding: "3",
        },
        {
          id: "node-b2-damp",
          type: "damper",
          laneId: "lane-branch-1",
          position: { x: 575, y: 375 },
          orientation: "vertical",
          initialValue: 0.35,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          locked: false,
          keyBinding: "4",
        },
      ],
      obstacles: [
        {
          id: "obs-3-coil",
          type: "static_coil",
          position: { x: 595, y: 270 },
          radius: 28,
          pulseRate: 1.9,
        },
        {
          id: "obs-3-gate",
          type: "gate",
          laneId: "lane-branch-0",
          position: { x: 720, y: 177 },
          cycleBeats: 4,
          openRatio: 0.58,
          phaseOffset: 0.5,
        },
        {
          id: "obs-3-bumper",
          type: "bumper",
          position: { x: 242, y: 204 },
          radius: 20,
          label: "R1",
        },
      ],
      theme: { accent: "#c96f44", backgroundTint: "#1a1312" },
    },
    {
      id: "level-4",
      index: 4,
      name: "Overwound Coil",
      bpm: 112,
      timeSignature: [4, 4],
      durationBeats: 40,
      integrityMax: 6,
      objective: {
        targetHits: 12,
        description: "Land 12 tuned hits across both angled currents",
      },
      tideCycle: {
        periodBeats: 16,
        warnBeats: 2,
        ebbRatio: 0.25,
      },
      starThresholds: { one: 0.65, two: 0.84, three: 0.95 },
      conveyors: [
        {
          id: "lane-top",
          label: "T1",
          points: [
            { x: 96, y: 170 },
            { x: 360, y: 170 },
            { x: 460, y: 210 },
            { x: 820, y: 210 },
          ],
          speedPxPerSec: 145,
          minSpeedMult: 0.25,
          maxSpeedMult: 2.5,
          spawnPattern: [
            { beat: 1, charge: 0.35, targetBand: [0.62, 0.82], note: "F4" },
            { beat: 5, charge: 0.42, targetBand: [0.62, 0.82], note: "A4" },
            { beat: 9, charge: 0.38, targetBand: [0.62, 0.82], note: "C5" },
          ],
          marimbaBar: {
            x: 836,
            y: 210,
            width: 34,
            height: 98,
            note: "F4",
            frequencyHz: 349.23,
            idealCharge: 0.72,
            tolerance: 0.14,
          },
        },
        {
          id: "lane-bottom",
          label: "B1",
          points: [
            { x: 96, y: 375 },
            { x: 360, y: 375 },
            { x: 460, y: 335 },
            { x: 820, y: 335 },
          ],
          speedPxPerSec: 138,
          minSpeedMult: 0.25,
          maxSpeedMult: 2.5,
          spawnPattern: [
            { beat: 3, charge: 0.92, targetBand: [0.4, 0.6], note: "C4" },
            { beat: 7, charge: 0.96, targetBand: [0.4, 0.6], note: "G4" },
            { beat: 11, charge: 0.88, targetBand: [0.4, 0.6], note: "D5" },
          ],
          marimbaBar: {
            x: 836,
            y: 335,
            width: 34,
            height: 98,
            note: "C4",
            frequencyHz: 261.63,
            idealCharge: 0.5,
            tolerance: 0.14,
          },
        },
      ],
      rheostats: [
        {
          id: "node-4-boost",
          type: "booster",
          laneId: "lane-top",
          position: { x: 295, y: 170 },
          orientation: "vertical",
          initialValue: 0.45,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxBoost: 0.8,
          locked: false,
          keyBinding: "1",
        },
        {
          id: "node-4-damp",
          type: "damper",
          laneId: "lane-top",
          position: { x: 645, y: 210 },
          orientation: "vertical",
          initialValue: 0.35,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          locked: false,
          keyBinding: "2",
        },
        {
          id: "node-4-att",
          type: "attenuator",
          laneId: "lane-bottom",
          position: { x: 560, y: 335 },
          orientation: "vertical",
          initialValue: 0.5,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxAttenuation: 0.85,
          locked: false,
          keyBinding: "3",
        },
      ],
      obstacles: [
        {
          id: "obs-4-coil-mid",
          type: "static_coil",
          position: { x: 420, y: 272 },
          radius: 26,
          pulseRate: 2.1,
        },
        {
          id: "obs-4-gate-top",
          type: "gate",
          laneId: "lane-top",
          position: { x: 525, y: 210 },
          cycleBeats: 4,
          openRatio: 0.68,
          phaseOffset: 0.1,
        },
        {
          id: "obs-4-gate-bot",
          type: "gate",
          laneId: "lane-bottom",
          position: { x: 695, y: 335 },
          cycleBeats: 4,
          openRatio: 0.68,
          phaseOffset: 0.6,
        },
      ],
      theme: { accent: "#b388ff", backgroundTint: "#171126" },
    },
    {
      id: "level-5",
      index: 5,
      name: "Grand Marimba",
      bpm: 120,
      timeSignature: [4, 4],
      durationBeats: 48,
      integrityMax: 6,
      objective: {
        targetHits: 14,
        description: "Land 14 tuned hits across the Grand Marimba network",
      },
      tideCycle: {
        periodBeats: 20,
        warnBeats: 2,
        ebbRatio: 0.25,
      },
      starThresholds: { one: 0.68, two: 0.86, three: 0.96 },
      conveyors: [
        {
          id: "lane-high",
          label: "H",
          points: [
            { x: 96, y: 152 },
            { x: 820, y: 152 },
          ],
          speedPxPerSec: 158,
          minSpeedMult: 0.25,
          maxSpeedMult: 2.5,
          spawnPattern: [
            { beat: 1, charge: 0.88, targetBand: [0.46, 0.64], note: "G5" },
            { beat: 6, charge: 0.92, targetBand: [0.46, 0.64], note: "E5" },
          ],
          marimbaBar: {
            x: 836,
            y: 152,
            width: 34,
            height: 82,
            note: "G5",
            frequencyHz: 783.99,
            idealCharge: 0.55,
            tolerance: 0.14,
          },
        },
        {
          id: "lane-mid-in",
          label: "M",
          points: [
            { x: 96, y: 280 },
            { x: 380, y: 280 },
          ],
          speedPxPerSec: 146,
          minSpeedMult: 0.25,
          maxSpeedMult: 2.5,
          spawnPattern: [
            { beat: 2.5, charge: 0.68, targetBand: [0.55, 0.75], note: "C5", routeHint: 0 },
            { beat: 7.5, charge: 0.42, targetBand: [0.62, 0.82], note: "A4", routeHint: 1 },
          ],
          marimbaBar: null,
        },
        {
          id: "lane-mid-branch-0",
          label: "M1",
          points: [
            { x: 380, y: 280 },
            { x: 520, y: 262 },
            { x: 820, y: 262 },
          ],
          speedPxPerSec: 146,
          minSpeedMult: 0.25,
          maxSpeedMult: 2.5,
          spawnPattern: [],
          marimbaBar: {
            x: 836,
            y: 262,
            width: 34,
            height: 82,
            note: "C5",
            frequencyHz: 523.25,
            idealCharge: 0.65,
            tolerance: 0.14,
          },
        },
        {
          id: "lane-mid-branch-1",
          label: "M2",
          points: [
            { x: 380, y: 280 },
            { x: 520, y: 388 },
            { x: 820, y: 388 },
          ],
          speedPxPerSec: 150,
          minSpeedMult: 0.25,
          maxSpeedMult: 2.5,
          spawnPattern: [],
          marimbaBar: {
            x: 836,
            y: 388,
            width: 34,
            height: 82,
            note: "A4",
            frequencyHz: 440.0,
            idealCharge: 0.72,
            tolerance: 0.14,
          },
        },
      ],
      rheostats: [
        {
          id: "node-5-att-high",
          type: "attenuator",
          laneId: "lane-high",
          position: { x: 460, y: 152 },
          orientation: "vertical",
          initialValue: 0.45,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxAttenuation: 0.85,
          locked: false,
          keyBinding: "1",
        },
        {
          id: "node-5-div",
          type: "diverter",
          laneId: "lane-mid-in",
          targetLaneIds: ["lane-mid-branch-0", "lane-mid-branch-1"],
          position: { x: 380, y: 280 },
          orientation: "radial",
          initialValue: 0,
          step: 1,
          triggerRadius: 28,
          interactRadius: 46,
          locked: false,
          keyBinding: "2",
        },
        {
          id: "node-5-boost-low",
          type: "booster",
          laneId: "lane-mid-branch-1",
          position: { x: 645, y: 388 },
          orientation: "vertical",
          initialValue: 0.4,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxBoost: 0.8,
          locked: false,
          keyBinding: "3",
        },
      ],
      obstacles: [
        {
          id: "obs-5-gate-high",
          type: "gate",
          laneId: "lane-high",
          position: { x: 670, y: 152 },
          cycleBeats: 4,
          openRatio: 0.68,
          phaseOffset: 0.2,
        },
        {
          id: "obs-5-coil-center",
          type: "static_coil",
          position: { x: 600, y: 325 },
          radius: 25,
          pulseRate: 2.3,
        },
        {
          id: "obs-5-bump-entry",
          type: "bumper",
          position: { x: 242, y: 216 },
          radius: 20,
          label: "G1",
        },
      ],
      theme: { accent: "#38e4ff", backgroundTint: "#120d26" },
    },
  ]);

  function validateLevel(level) {
    const errors = [];
    if (!level || typeof level !== "object") {
      return { valid: false, errors: ["Level must be an object."] };
    }
    if (!level.id || typeof level.id !== "string") {
      errors.push("Missing string id.");
    }
    if (!Array.isArray(level.conveyors) || level.conveyors.length === 0) {
      errors.push("Level must define at least one conveyor lane.");
    }
    const laneIds = new Set();
    (level.conveyors || []).forEach(function (lane) {
      if (!lane.id) {
        errors.push("Conveyor lane missing id.");
      } else {
        laneIds.add(lane.id);
      }
      if (!Array.isArray(lane.points) || lane.points.length < 2) {
        errors.push("Lane " + (lane.id || "?") + " requires at least 2 points.");
      }
    });
    (level.rheostats || []).forEach(function (node) {
      if (!node.id) {
        errors.push("Rheostat node missing id.");
      }
      if (!laneIds.has(node.laneId)) {
        errors.push("Rheostat " + (node.id || "?") + " references unknown laneId: " + node.laneId);
      }
      if (node.type === "diverter" && Array.isArray(node.targetLaneIds)) {
        node.targetLaneIds.forEach(function (targetId) {
          if (!laneIds.has(targetId)) {
            errors.push("Diverter " + node.id + " references unknown targetLaneId: " + targetId);
          }
        });
      }
    });
    if (level.obstacles !== undefined && !Array.isArray(level.obstacles)) {
      errors.push("obstacles must be an array when provided.");
    } else {
      (level.obstacles || []).forEach(function (obs) {
        if (!obs.id) {
          errors.push("Obstacle missing id.");
        }
        if (!obs.position || typeof obs.position.x !== "number" || typeof obs.position.y !== "number") {
          errors.push("Obstacle " + (obs.id || "?") + " requires numeric position { x, y }.");
        }
        if (obs.laneId && !laneIds.has(obs.laneId)) {
          errors.push("Obstacle " + (obs.id || "?") + " references unknown laneId: " + obs.laneId);
        }
      });
    }
    return { valid: errors.length === 0, errors: errors };
  }

  function getLevelById(id) {
    return LEVELS.find(function (level) { return level.id === id; }) || null;
  }

  function getLevelByIndex(index) {
    return LEVELS.find(function (level) { return level.index === index; }) || null;
  }

  NS.LEVELS = LEVELS;
  NS.LevelRegistry = Object.freeze({
    getAll: function () { return LEVELS; },
    getById: getLevelById,
    getByIndex: getLevelByIndex,
    validate: validateLevel,
  });
})(window);
