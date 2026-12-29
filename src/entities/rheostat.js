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
    };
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

  /**
   * Contract for transforming a passing bead when it crosses a rheostat node.
   * Returns a descriptor containing any routing change or feedback cue.
   */
  function applyNodeEffect(node, bead) {
    const effect = { nodeId: node.id, type: node.type, rerouteLaneId: null, feedback: "pulse" };

    switch (node.type) {
      case RheostatType.ATTENUATOR:
        bead.charge = clamp(bead.charge * (1 - node.value * node.maxAttenuation), 0, 1.5);
        break;
      case RheostatType.BOOSTER:
        bead.charge = clamp(bead.charge + node.value * node.maxBoost, 0, 1.5);
        break;
      case RheostatType.DAMPER:
        bead.damping = clamp(node.value, 0, 1);
        break;
      case RheostatType.ROTARY:
        // Reserved for pitch/harmonic band alignment in gameplay implementation.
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
    setValue: setNodeValue,
    applyEffect: applyNodeEffect,
  });
})(window);
