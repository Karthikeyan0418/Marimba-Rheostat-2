(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  function distancePointToSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq === 0) {
      return Math.hypot(px - ax, py - ay);
    }
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
    return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
  }

  function pointInCircle(px, py, cx, cy, radius) {
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy <= radius * radius;
  }

  function pointInRect(px, py, rx, ry, rw, rh) {
    return px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
  }

  function circleIntersectsRect(cx, cy, radius, rectCenterX, rectCenterY, width, height) {
    const halfW = width / 2;
    const halfH = height / 2;
    const closestX = Math.max(rectCenterX - halfW, Math.min(cx, rectCenterX + halfW));
    const closestY = Math.max(rectCenterY - halfH, Math.min(cy, rectCenterY + halfH));
    return pointInCircle(closestX, closestY, cx, cy, radius);
  }

  function hitTestNodeHandle(px, py, node) {
    if (!node || !node.position) {
      return false;
    }
    const nx = node.position.x;
    const ny = node.position.y;
    const pad = node.interactRadius || 42;

    if (node.orientation === "vertical") {
      return pointInRect(px, py, nx - pad * 0.65, ny - node.trackLength / 2 - pad * 0.35, pad * 1.3, node.trackLength + pad * 0.7);
    }
    if (node.orientation === "horizontal") {
      return pointInRect(px, py, nx - node.trackLength / 2 - pad * 0.35, ny - pad * 0.65, node.trackLength + pad * 0.7, pad * 1.3);
    }
    return pointInCircle(px, py, nx, ny, pad);
  }

  /**
   * Swept segment-vs-circle test prevents fast beads from tunneling across thin trigger zones.
   * Debounced by bead.triggeredNodeIds so each node triggers once per bead.
   */
  function checkBeadNodeCollision(bead, node) {
    if (!bead || !node || bead.triggeredNodeIds.has(node.id)) {
      return false;
    }
    const hitRadius = (bead.radius || 12) + (node.triggerRadius || 28);
    const dist = distancePointToSegment(
      node.position.x,
      node.position.y,
      bead.prevX,
      bead.prevY,
      bead.x,
      bead.y
    );
    return dist <= hitRadius;
  }

  function checkBeadBarCollision(bead, marimbaBar) {
    if (!bead || !marimbaBar) {
      return false;
    }
    return circleIntersectsRect(
      bead.x,
      bead.y,
      bead.radius || 12,
      marimbaBar.x,
      marimbaBar.y,
      marimbaBar.width,
      marimbaBar.height
    );
  }

  function evaluateResonance(charge, idealCharge, tolerance) {
    const perfectRatio = (NS.CONFIG && NS.CONFIG.collision.perfectRatio) || 0.45;
    const diff = Math.abs(charge - idealCharge);
    if (diff <= tolerance * perfectRatio) {
      return { quality: "PERFECT", diff: diff };
    }
    if (diff <= tolerance) {
      return { quality: "GOOD", diff: diff };
    }
    return { quality: "OFF_TUNE", diff: diff };
  }

  NS.CollisionSystem = Object.freeze({
    distancePointToSegment: distancePointToSegment,
    pointInCircle: pointInCircle,
    pointInRect: pointInRect,
    circleIntersectsRect: circleIntersectsRect,
    hitTestNodeHandle: hitTestNodeHandle,
    checkBeadNodeCollision: checkBeadNodeCollision,
    checkBeadBarCollision: checkBeadBarCollision,
    evaluateResonance: evaluateResonance,
  });
})(window);
