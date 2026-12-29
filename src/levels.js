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
      name: "Warm Pine",
      bpm: 84,
      timeSignature: [4, 4],
      durationBeats: 24,
      integrityMax: 5,
      starThresholds: { one: 0.55, two: 0.78, three: 0.92 },
      conveyors: [
        {
          id: "lane-a",
          label: "A",
          points: [
            { x: 96, y: 270 },
            { x: 820, y: 270 },
          ],
          speedPxPerSec: 115,
          spawnPattern: [
            { beat: 2, charge: 0.9, targetBand: [0.45, 0.65], note: "C4" },
            { beat: 6, charge: 0.85, targetBand: [0.45, 0.65], note: "E4" },
            { beat: 10, charge: 0.95, targetBand: [0.45, 0.65], note: "G4" },
            { beat: 14, charge: 0.8, targetBand: [0.45, 0.65], note: "C5" },
          ],
          marimbaBar: {
            x: 836,
            y: 270,
            width: 34,
            height: 116,
            note: "C4",
            frequencyHz: 261.63,
            idealCharge: 0.55,
            tolerance: 0.14,
          },
        },
      ],
      rheostats: [
        {
          id: "node-a1",
          type: "attenuator",
          laneId: "lane-a",
          position: { x: 440, y: 270 },
          orientation: "vertical",
          initialValue: 0.4,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxAttenuation: 0.85,
          locked: false,
          keyBinding: "1",
        },
      ],
      obstacles: [
        {
          id: "obs-a-gate",
          type: "gate",
          laneId: "lane-a",
          position: { x: 645, y: 270 },
          cycleBeats: 4,
          openRatio: 0.58,
          phaseOffset: 0,
        },
        {
          id: "obs-a-bump-top",
          type: "bumper",
          position: { x: 265, y: 204 },
          radius: 22,
          label: "B1",
        },
        {
          id: "obs-a-bump-bot",
          type: "bumper",
          position: { x: 265, y: 336 },
          radius: 22,
          label: "B2",
        },
      ],
      theme: { accent: "#e2a45c", backgroundTint: "#1c1613" },
    },
    {
      id: "level-2",
      index: 2,
      name: "Brass Rail",
      bpm: 96,
      timeSignature: [4, 4],
      durationBeats: 32,
      integrityMax: 5,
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
            { beat: 2, charge: 0.9, targetBand: [0.42, 0.6], note: "D4" },
            { beat: 8, charge: 0.95, targetBand: [0.42, 0.6], note: "F#4" },
          ],
          marimbaBar: {
            x: 836,
            y: 195,
            width: 34,
            height: 100,
            note: "D4",
            frequencyHz: 293.66,
            idealCharge: 0.51,
            tolerance: 0.12,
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
            { beat: 5, charge: 0.4, targetBand: [0.62, 0.82], note: "A4" },
            { beat: 11, charge: 0.45, targetBand: [0.62, 0.82], note: "D5" },
          ],
          marimbaBar: {
            x: 836,
            y: 345,
            width: 34,
            height: 100,
            note: "A4",
            frequencyHz: 440.0,
            idealCharge: 0.72,
            tolerance: 0.12,
          },
        },
      ],
      rheostats: [
        {
          id: "node-u1",
          type: "attenuator",
          laneId: "lane-upper",
          position: { x: 420, y: 195 },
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
          position: { x: 520, y: 345 },
          orientation: "vertical",
          initialValue: 0.5,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxBoost: 0.8,
          locked: false,
          keyBinding: "2",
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
          openRatio: 0.55,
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
      name: "Rosewood Split",
      bpm: 104,
      timeSignature: [4, 4],
      durationBeats: 36,
      integrityMax: 4,
      starThresholds: { one: 0.62, two: 0.82, three: 0.94 },
      conveyors: [
        {
          id: "lane-in",
          label: "IN",
          points: [
            { x: 96, y: 270 },
            { x: 380, y: 270 },
          ],
          speedPxPerSec: 138,
          spawnPattern: [
            { beat: 2, charge: 0.7, targetBand: [0.55, 0.75], note: "E4", routeHint: 0 },
            { beat: 6, charge: 0.7, targetBand: [0.45, 0.65], note: "B4", routeHint: 1 },
          ],
          marimbaBar: null,
        },
        {
          id: "lane-branch-0",
          label: "B1",
          points: [
            { x: 380, y: 270 },
            { x: 520, y: 175 },
            { x: 820, y: 175 },
          ],
          speedPxPerSec: 138,
          spawnPattern: [],
          marimbaBar: {
            x: 836,
            y: 175,
            width: 34,
            height: 94,
            note: "E4",
            frequencyHz: 329.63,
            idealCharge: 0.65,
            tolerance: 0.11,
          },
        },
        {
          id: "lane-branch-1",
          label: "B2",
          points: [
            { x: 380, y: 270 },
            { x: 520, y: 365 },
            { x: 820, y: 365 },
          ],
          speedPxPerSec: 138,
          spawnPattern: [],
          marimbaBar: {
            x: 836,
            y: 365,
            width: 34,
            height: 94,
            note: "B4",
            frequencyHz: 493.88,
            idealCharge: 0.55,
            tolerance: 0.11,
          },
        },
      ],
      rheostats: [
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
          keyBinding: "1",
        },
        {
          id: "node-b2-att",
          type: "attenuator",
          laneId: "lane-branch-1",
          position: { x: 640, y: 365 },
          orientation: "vertical",
          initialValue: 0.3,
          step: 0.05,
          triggerRadius: 28,
          interactRadius: 42,
          maxAttenuation: 0.85,
          locked: false,
          keyBinding: "2",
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
          position: { x: 640, y: 175 },
          cycleBeats: 4,
          openRatio: 0.56,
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
