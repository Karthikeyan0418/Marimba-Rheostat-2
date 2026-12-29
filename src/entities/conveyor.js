(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  const BeadState = Object.freeze({
    QUEUED: "QUEUED",
    TRAVELING: "TRAVELING",
    RESOLVED: "RESOLVED",
    REMOVED: "REMOVED",
  });

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function computeSegments(points) {
    const segments = [];
    let totalLength = 0;

    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      segments.push({ start: a, end: b, dx: dx, dy: dy, length: length, startDist: totalLength });
      totalLength += length;
    }

    return { segments: segments, totalLength: totalLength };
  }

  function createConveyorLane(config) {
    const geometry = computeSegments(config.points || []);
    const baseSpeed = config.speedPxPerSec || 120;
    return {
      id: config.id,
      label: config.label || config.id,
      points: config.points.slice(),
      segments: geometry.segments,
      totalLength: geometry.totalLength,
      speedPxPerSec: baseSpeed,
      baseSpeedPxPerSec: baseSpeed,
      minSpeedMult: typeof config.minSpeedMult === "number" ? config.minSpeedMult : 0.25,
      maxSpeedMult: typeof config.maxSpeedMult === "number" ? config.maxSpeedMult : 2.5,
      speedMultiplier: 1.0,
      direction: config.direction === -1 ? -1 : 1, // 1 = forward, -1 = reverse
      allowReverse: config.allowReverse !== false,
      phasePx: 0, // Continuous scroll offset updated by dt * velocity
      selected: false,
      hovered: false,
      spawnPattern: Array.isArray(config.spawnPattern) ? config.spawnPattern.slice() : [],
      marimbaBar: config.marimbaBar ? Object.assign({}, config.marimbaBar) : null,
    };
  }

  function getEffectiveSpeed(lane, globalSpeedMult) {
    if (!lane) return 0;
    const gMult = typeof globalSpeedMult === "number" ? globalSpeedMult : 1.0;
    return lane.baseSpeedPxPerSec * lane.speedMultiplier * gMult;
  }

  function setLaneSpeedMultiplier(lane, multiplier) {
    if (!lane) return 1.0;
    lane.speedMultiplier = Number(clamp(multiplier, lane.minSpeedMult, lane.maxSpeedMult).toFixed(2));
    return lane.speedMultiplier;
  }

  function setLaneDirection(lane, direction) {
    if (!lane) return 1;
    lane.direction = direction < 0 ? -1 : 1;
    return lane.direction;
  }

  function toggleLaneDirection(lane) {
    if (!lane) return 1;
    lane.direction = lane.direction === 1 ? -1 : 1;
    return lane.direction;
  }

  function sampleLanePosition(lane, distancePx) {
    if (!lane || !lane.segments.length) {
      return { x: 0, y: 0, angle: 0 };
    }
    const clamped = clamp(distancePx, 0, lane.totalLength);
    for (let i = 0; i < lane.segments.length; i += 1) {
      const seg = lane.segments[i];
      if (clamped <= seg.startDist + seg.length || i === lane.segments.length - 1) {
        const t = seg.length > 0 ? (clamped - seg.startDist) / seg.length : 0;
        return {
          x: seg.start.x + seg.dx * t,
          y: seg.start.y + seg.dy * t,
          angle: Math.atan2(seg.dy, seg.dx),
        };
      }
    }
    const last = lane.points[lane.points.length - 1];
    return { x: last.x, y: last.y, angle: 0 };
  }

  function createBead(config) {
    const defaultRadius = (NS.CONFIG && NS.CONFIG.collision.defaultBeadRadius) || 12;
    return {
      id: config.id,
      laneId: config.laneId,
      spawnTimeSec: config.spawnTimeSec || 0,
      distancePx: config.distancePx || 0,
      x: config.x || 0,
      y: config.y || 0,
      prevX: config.x || 0,
      prevY: config.y || 0,
      angle: config.angle || 0,
      radius: config.radius || defaultRadius,
      charge: typeof config.charge === "number" ? config.charge : 1.0,
      damping: 0,
      note: config.note || "C4",
      targetBand: config.targetBand ? config.targetBand.slice() : [0.45, 0.65],
      routeHint: typeof config.routeHint === "number" ? config.routeHint : null,
      state: config.state || BeadState.QUEUED,
      result: null,
      speed: 0,
      currentSpeed: 0,
      direction: 1,
      progress: 0,
      ageSec: 0,
      rerouteCount: 0,
      reversalCount: 0,
      reversalGraceSec: 0,
      trail: [],
      triggeredNodeIds: new Set(),
      collidedObstacleIds: new Set(),
    };
  }

  NS.BeadState = BeadState;
  NS.ConveyorEntity = Object.freeze({
    createLane: createConveyorLane,
    getEffectiveSpeed: getEffectiveSpeed,
    setLaneSpeedMultiplier: setLaneSpeedMultiplier,
    setLaneDirection: setLaneDirection,
    toggleLaneDirection: toggleLaneDirection,
    sampleLanePosition: sampleLanePosition,
    createBead: createBead,
  });
})(window);
