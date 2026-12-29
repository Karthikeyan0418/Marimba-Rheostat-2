(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  const BeadState = Object.freeze({
    QUEUED: "QUEUED",
    TRAVELING: "TRAVELING",
    RESOLVED: "RESOLVED",
    REMOVED: "REMOVED",
  });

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
    return {
      id: config.id,
      label: config.label || config.id,
      points: config.points.slice(),
      segments: geometry.segments,
      totalLength: geometry.totalLength,
      speedPxPerSec: config.speedPxPerSec || 120,
      spawnPattern: Array.isArray(config.spawnPattern) ? config.spawnPattern.slice() : [],
      marimbaBar: config.marimbaBar ? Object.assign({}, config.marimbaBar) : null,
    };
  }

  function sampleLanePosition(lane, distancePx) {
    if (!lane || !lane.segments.length) {
      return { x: 0, y: 0, angle: 0 };
    }
    const clamped = Math.max(0, Math.min(distancePx, lane.totalLength));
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
      radius: config.radius || defaultRadius,
      charge: typeof config.charge === "number" ? config.charge : 1.0,
      damping: 0,
      note: config.note || "C4",
      targetBand: config.targetBand ? config.targetBand.slice() : [0.45, 0.65],
      routeHint: typeof config.routeHint === "number" ? config.routeHint : null,
      state: config.state || BeadState.QUEUED,
      result: null,
      triggeredNodeIds: new Set(),
    };
  }

  NS.BeadState = BeadState;
  NS.ConveyorEntity = Object.freeze({
    createLane: createConveyorLane,
    sampleLanePosition: sampleLanePosition,
    createBead: createBead,
  });
})(window);
