(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  const RheostatType = Object.freeze({
    ATTENUATOR: "attenuator",
    BOOSTER: "booster",
    DAMPER: "damper",
    ROTARY: "rotary",
    DIVERTER: "diverter",
  });

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function createRheostatNode(config) {
    const defaults = (NS.CONFIG && NS.CONFIG.collision) || {};
    const initialValue = typeof config.initialValue === "number" ? config.initialValue : 0.5;
    return {
      id: config.id,
      type: config.type || RheostatType.ATTENUATOR,
      laneId: config.laneId,
      targetLaneIds: Array.isArray(config.targetLaneIds) ? config.targetLaneIds.slice() : [],
      position: { x: config.position.x, y: config.position.y },
      orientation: config.orientation || "vertical",
      trackLength: config.trackLength || 84,
      value: initialValue,
      initialValue: initialValue,
      targetValue: initialValue,
      step: typeof config.step === "number" ? config.step : 0.05,
      triggerRadius: config.triggerRadius || defaults.defaultTriggerRadius || 28,
      interactRadius: config.interactRadius || defaults.defaultInteractRadius || 42,
      maxAttenuation: typeof config.maxAttenuation === "number" ? config.maxAttenuation : 0.85,
      maxBoost: typeof config.maxBoost === "number" ? config.maxBoost : 0.8,
      locked: Boolean(config.locked),
      keyBinding: config.keyBinding || null,
      selected: false,
      hovered: false,
      activePulse: 0,
      coupledSpeedMult: 1.0, // Updated by applyLaneCoupling() for HUD readout
      coupledSpeedPxPerSec: 120,
    };
  }

  /**
   * Normalized electrical resistance [0, 1] shown to the player.
   * For attenuator/damper, higher value = higher resistance (slower belt, softer hit).
   * For booster, higher value = lower effective resistance (faster belt, stronger hit).
   */
  function getResistance(node) {
    if (!node) return 0.5;
    if (node.type === RheostatType.BOOSTER) {
      return clamp(1 - node.value, 0, 1);
    }
    if (node.type === RheostatType.DIVERTER) {
      return 0;
    }
    return clamp(node.value, 0, 1);
  }

  /**
   * Speed multiplier contributed by a single rheostat node to its coupled conveyor lane.
   */
  function getSpeedFactor(node) {
    if (!node) return 1.0;
    switch (node.type) {
      case RheostatType.ATTENUATOR:
        // Low resistance (0) -> 1.45x fast | High resistance (1) -> 0.35x slow
        return Number((1.45 - node.value * 1.1).toFixed(2));
      case RheostatType.DAMPER:
        // Moderate damping speed pull: 1.25x -> 0.55x
        return Number((1.25 - node.value * 0.7).toFixed(2));
      case RheostatType.BOOSTER:
        // Low boost (0) -> 0.65x slow | High boost (1) -> 1.85x fast
        return Number((0.65 + node.value * 1.2).toFixed(2));
      case RheostatType.ROTARY:
        return Number((0.8 + node.value * 0.4).toFixed(2));
      case RheostatType.DIVERTER:
      default:
        return 1.0;
    }
  }

  /**
   * Mallet pitch offset (in semitones) imparted by tuning this rheostat node.
   */
  function getPitchOffsetSemitones(node) {
    if (!node || node.type === RheostatType.DIVERTER) return 0;
    if (node.type === RheostatType.BOOSTER) {
      return Math.round((node.value - 0.5) * 8); // -4 to +4 st
    }
    if (node.type === RheostatType.ATTENUATOR) {
      return Math.round((0.5 - node.value) * 8); // +4 to -4 st
    }
    if (node.type === RheostatType.DAMPER) {
      return Math.round((0.5 - node.value) * 4); // +2 to -2 st
    }
    if (node.type === RheostatType.ROTARY) {
      return Math.round((node.value - 0.5) * 12); // -6 to +6 st
    }
    return 0;
  }

  function setNodeValue(node, rawValue) {
    if (!node || node.locked) {
      return node ? node.value : 0;
    }
    if (node.type === RheostatType.DIVERTER) {
      const branchCount = Math.max(2, node.targetLaneIds.length);
      const nextBranch = Math.round(rawValue) % branchCount;
      node.targetValue = nextBranch < 0 ? nextBranch + branchCount : nextBranch;
      node.value = node.targetValue;
      return node.value;
    }
    let next = clamp(rawValue, 0, 1);
    if (node.step > 0) {
      next = Math.round(next / node.step) * node.step;
      next = clamp(Number(next.toFixed(4)), 0, 1);
    }
    node.targetValue = next;
    node.value = next;
    return node.value;
  }

  function resetNode(node) {
    if (!node) return 0;
    return setNodeValue(node, node.initialValue);
  }

  /**
   * Computes coupled conveyor speed for every lane based on its attached rheostats.
   * Multiple nodes on the same lane compose multiplicatively within lane bounds.
   */
  function applyLaneCoupling(lanes, nodes, globalSpeedMult) {
    if (!Array.isArray(lanes) || !Array.isArray(nodes)) {
      return;
    }
    const gMult = typeof globalSpeedMult === "number" ? globalSpeedMult : 1.0;

    lanes.forEach(function (lane) {
      const attached = nodes.filter(function (n) { return n.laneId === lane.id; });
      if (attached.length === 0) {
        return;
      }
      let combined = 1.0;
      attached.forEach(function (n) {
        combined *= getSpeedFactor(n);
      });
      const clampedMult = NS.ConveyorEntity.setLaneSpeedMultiplier(lane, combined);
      const effSpeed = NS.ConveyorEntity.getEffectiveSpeed(lane, gMult);
      lane.speedPxPerSec = effSpeed;

      attached.forEach(function (n) {
        n.coupledSpeedMult = clampedMult;
        n.coupledSpeedPxPerSec = Math.round(effSpeed);
      });
    });
  }

  /**
   * Transforms a passing mallet/signal bead when it crosses a rheostat node.
   * Modifies charge, damping, pitchOffset, and optional diverter lane routing.
   */
  function applyNodeEffect(node, bead) {
    const effect = {
      nodeId: node.id,
      type: node.type,
      rerouteLaneId: null,
      resistance: getResistance(node),
      speedFactor: getSpeedFactor(node),
      pitchDelta: getPitchOffsetSemitones(node),
      feedback: "pulse",
    };

    if (typeof bead.pitchOffset !== "number") {
      bead.pitchOffset = 0;
    }

    switch (node.type) {
      case RheostatType.ATTENUATOR:
        bead.charge = clamp(bead.charge * (1 - node.value * node.maxAttenuation), 0.1, 1.5);
        bead.pitchOffset += effect.pitchDelta;
        break;
      case RheostatType.BOOSTER:
        bead.charge = clamp(bead.charge + node.value * node.maxBoost, 0.1, 1.5);
        bead.pitchOffset += effect.pitchDelta;
        break;
      case RheostatType.DAMPER:
        bead.damping = clamp(node.value, 0, 1);
        bead.charge = clamp(bead.charge * (1 - node.value * 0.28), 0.1, 1.5);
        bead.pitchOffset += effect.pitchDelta;
        break;
      case RheostatType.ROTARY:
        bead.pitchOffset += effect.pitchDelta;
        effect.harmonicShift = node.value;
        break;
      case RheostatType.DIVERTER:
        if (node.targetLaneIds.length > 0) {
          const branchIndex = clamp(Math.round(node.value), 0, node.targetLaneIds.length - 1);
          effect.rerouteLaneId = node.targetLaneIds[branchIndex];
          effect.feedback = "switch";
        }
        break;
      default:
        break;
    }

    node.activePulse = 1;
    return effect;
  }

  NS.RheostatType = RheostatType;
  NS.RheostatEntity = Object.freeze({
    createNode: createRheostatNode,
    getResistance: getResistance,
    getSpeedFactor: getSpeedFactor,
    getPitchOffsetSemitones: getPitchOffsetSemitones,
    setValue: setNodeValue,
    resetNode: resetNode,
    applyLaneCoupling: applyLaneCoupling,
    applyEffect: applyNodeEffect,
  });
})(window);
