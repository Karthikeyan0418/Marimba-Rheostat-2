(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Reusable multi-lane conveyor belt simulation system.
   * Works identically across all five levels:
   * - Advances continuous belt scroll phases smoothly with adjustable per-lane & global speeds
   * - Supports instant forward/reverse direction toggling per lane
   * - Spawns and cycles signal beads along polyline paths
   * - Performs swept bead-vs-rheostat collision checks and diverter routing
   * - Emits visual/audio callback descriptors on node hits and marimba bar strikes
   */
  function createConveyorSystem() {
    let lanes = new Map();
    let spawnQueue = [];
    let activeBeads = [];
    let levelTimeSec = 0;
    let globalSpeedMult = 1.0;
    let beadCounter = 1;
    let cycleTimers = {};
    let secPerBeat = 60 / 96;
    let continuousMode = true;

    function spawnBeadFromEntry(lane, entry) {
      const startDist = lane.direction === -1 ? lane.totalLength : 0;
      const startPos = NS.ConveyorEntity.sampleLanePosition(lane, startDist);
      const bead = NS.ConveyorEntity.createBead({
        id: "bead-" + beadCounter++,
        laneId: lane.id,
        spawnTimeSec: levelTimeSec,
        distancePx: startDist,
        x: startPos.x,
        y: startPos.y,
        angle: startPos.angle,
        charge: typeof entry.charge === "number" ? entry.charge : 0.85,
        targetBand: entry.targetBand,
        note: entry.note || "C4",
        routeHint: entry.routeHint,
        state: NS.BeadState.TRAVELING,
      });
      bead.trail = [{ x: bead.x, y: bead.y }];
      activeBeads.push(bead);
      return bead;
    }

    function loadLevel(levelConfig) {
      lanes = new Map();
      spawnQueue = [];
      activeBeads = [];
      levelTimeSec = 0;
      beadCounter = 1;
      cycleTimers = {};

      if (!levelConfig || !Array.isArray(levelConfig.conveyors)) {
        return;
      }

      secPerBeat = 60 / (levelConfig.bpm || 96);

      levelConfig.conveyors.forEach(function (laneCfg) {
        const lane = NS.ConveyorEntity.createLane(laneCfg);
        lanes.set(lane.id, lane);

        if (lane.spawnPattern.length > 0) {
          cycleTimers[lane.id] = {
            index: 0,
            cooldown: 0.35,
            interval: Math.max(1.4, secPerBeat * 2.8),
          };
        }

        lane.spawnPattern.forEach(function (entry) {
          const startPos = NS.ConveyorEntity.sampleLanePosition(lane, 0);
          spawnQueue.push(
            NS.ConveyorEntity.createBead({
              id: "bead-" + beadCounter++,
              laneId: lane.id,
              spawnTimeSec: entry.beat * secPerBeat,
              x: startPos.x,
              y: startPos.y,
              angle: startPos.angle,
              charge: entry.charge,
              targetBand: entry.targetBand,
              note: entry.note,
              routeHint: entry.routeHint,
            })
          );
        });
      });

      spawnQueue.sort(function (a, b) { return a.spawnTimeSec - b.spawnTimeSec; });
    }

    function setGlobalSpeed(multiplier) {
      const n = Number(multiplier);
      if (Number.isFinite(n)) {
        globalSpeedMult = Number(Math.max(0.25, Math.min(2.5, n)).toFixed(2));
      }
      return globalSpeedMult;
    }

    function setLaneSpeed(laneId, multiplier) {
      const lane = lanes.get(laneId);
      if (!lane) return 1.0;
      return NS.ConveyorEntity.setLaneSpeedMultiplier(lane, multiplier);
    }

    function adjustLaneSpeed(laneId, delta) {
      const lane = lanes.get(laneId);
      if (!lane) return 1.0;
      return NS.ConveyorEntity.setLaneSpeedMultiplier(lane, lane.speedMultiplier + delta);
    }

    function setLaneDirection(laneId, dir) {
      const lane = lanes.get(laneId);
      if (!lane) return 1;
      return NS.ConveyorEntity.setLaneDirection(lane, dir);
    }

    function toggleLaneDirection(laneId) {
      const lane = lanes.get(laneId);
      if (!lane) return 1;
      return NS.ConveyorEntity.toggleLaneDirection(lane);
    }

    function setContinuousMode(enabled) {
      continuousMode = Boolean(enabled);
    }

    function update(dt, context) {
      if (dt <= 0) {
        return;
      }
      const ctx = context || {};
      const nodes = Array.isArray(ctx.nodes) ? ctx.nodes : [];
      const onNodeHit = typeof ctx.onNodeHit === "function" ? ctx.onNodeHit : null;
      const onBarStrike = typeof ctx.onBarStrike === "function" ? ctx.onBarStrike : null;

      levelTimeSec += dt;

      // 1. Advance every conveyor belt's continuous scroll phase smoothly
      lanes.forEach(function (lane) {
        const effSpeed = NS.ConveyorEntity.getEffectiveSpeed(lane, globalSpeedMult);
        lane.speedPxPerSec = effSpeed;
        lane.phasePx += effSpeed * lane.direction * dt;
      });

      // 2. Drain due scripted beads from spawnQueue
      while (spawnQueue.length > 0 && spawnQueue[0].spawnTimeSec <= levelTimeSec) {
        const nextBead = spawnQueue.shift();
        const lane = lanes.get(nextBead.laneId);
        if (lane) {
          nextBead.distancePx = lane.direction === -1 ? lane.totalLength : 0;
          const pos = NS.ConveyorEntity.sampleLanePosition(lane, nextBead.distancePx);
          nextBead.x = pos.x;
          nextBead.y = pos.y;
          nextBead.prevX = pos.x;
          nextBead.prevY = pos.y;
          nextBead.angle = pos.angle;
          nextBead.state = NS.BeadState.TRAVELING;
          nextBead.trail = [{ x: pos.x, y: pos.y }];
          activeBeads.push(nextBead);
        }
      }

      // 3. Keep lanes continuously supplied in interactive sandbox/preview mode
      if (continuousMode && spawnQueue.length === 0) {
        lanes.forEach(function (lane) {
          const timer = cycleTimers[lane.id];
          if (!timer || !lane.spawnPattern.length) {
            return;
          }
          const speedFactor = Math.max(0.4, lane.speedMultiplier * globalSpeedMult);
          timer.cooldown -= dt * speedFactor;
          if (timer.cooldown <= 0) {
            const entry = lane.spawnPattern[timer.index % lane.spawnPattern.length];
            spawnBeadFromEntry(lane, entry);
            timer.index += 1;
            timer.cooldown = timer.interval;
          }
        });
      }

      // 4. Advance beads along polyline paths, check rheostat collisions & endpoint arrivals
      const remaining = [];
      for (let i = 0; i < activeBeads.length; i += 1) {
        const bead = activeBeads[i];
        const lane = lanes.get(bead.laneId);
        if (!lane) {
          continue;
        }

        const effSpeed = NS.ConveyorEntity.getEffectiveSpeed(lane, globalSpeedMult);
        bead.prevX = bead.x;
        bead.prevY = bead.y;
        bead.speed = effSpeed * lane.direction;
        bead.distancePx += bead.speed * dt;

        const clampedPos = NS.ConveyorEntity.sampleLanePosition(lane, bead.distancePx);
        bead.x = clampedPos.x;
        bead.y = clampedPos.y;
        bead.angle = lane.direction === -1 ? clampedPos.angle + Math.PI : clampedPos.angle;

        bead.trail.push({ x: bead.x, y: bead.y });
        const maxTrail = Math.min(18, Math.max(6, Math.round(effSpeed / 18)));
        while (bead.trail.length > maxTrail) {
          bead.trail.shift();
        }

        // Swept collision checks against rheostat nodes on this lane
        let removed = false;
        for (let n = 0; n < nodes.length; n += 1) {
          const node = nodes[n];
          if (node.laneId !== bead.laneId) {
            continue;
          }
          if (NS.CollisionSystem.checkBeadNodeCollision(bead, node)) {
            bead.triggeredNodeIds.add(node.id);
            const effect = NS.RheostatEntity.applyEffect(node, bead);
            if (onNodeHit) {
              onNodeHit(node, bead, effect);
            }
            if (effect.rerouteLaneId && lanes.has(effect.rerouteLaneId) && lane.direction === 1) {
              const targetLane = lanes.get(effect.rerouteLaneId);
              bead.laneId = targetLane.id;
              bead.distancePx = 0;
              const startPt = NS.ConveyorEntity.sampleLanePosition(targetLane, 0);
              bead.x = startPt.x;
              bead.y = startPt.y;
              bead.prevX = startPt.x;
              bead.prevY = startPt.y;
              bead.angle = startPt.angle;
            }
          }
        }

        // Forward arrival at destination marimba bar or lane exit
        if (bead.distancePx >= lane.totalLength) {
          if (lane.marimbaBar) {
            const evalRes = NS.CollisionSystem.evaluateResonance(
              bead.charge,
              lane.marimbaBar.idealCharge,
              lane.marimbaBar.tolerance
            );
            const pitchOffset = typeof bead.pitchOffset === "number" ? bead.pitchOffset : 0;
            const chargeDelta = bead.charge - lane.marimbaBar.idealCharge;
            const detuneSemitones = evalRes.quality === "PERFECT" ? 0 : Math.round(pitchOffset * 0.5 + chargeDelta * 6);
            evalRes.pitchOffset = detuneSemitones;
            evalRes.struckHz = Number((lane.marimbaBar.frequencyHz * Math.pow(2, detuneSemitones / 12)).toFixed(2));
            evalRes.charge = bead.charge;
            evalRes.tendency = chargeDelta < -lane.marimbaBar.tolerance ? "FLAT" : chargeDelta > lane.marimbaBar.tolerance ? "SHARP" : "IN TUNE";
            bead.result = evalRes.quality;
            bead.state = NS.BeadState.RESOLVED;
            if (onBarStrike) {
              onBarStrike(lane, bead, evalRes);
            }
          }
          removed = true;
        } else if (bead.distancePx <= 0 && lane.direction === -1) {
          // Reverse travel loops smoothly back from far end of the same lane
          bead.distancePx = lane.totalLength;
          bead.triggeredNodeIds.clear();
          const wrapPos = NS.ConveyorEntity.sampleLanePosition(lane, lane.totalLength);
          bead.x = wrapPos.x;
          bead.y = wrapPos.y;
          bead.prevX = wrapPos.x;
          bead.prevY = wrapPos.y;
          bead.trail = [{ x: wrapPos.x, y: wrapPos.y }];
        }

        if (!removed) {
          remaining.push(bead);
        }
      }

      activeBeads = remaining;
    }

    function getSnapshot() {
      return {
        levelTimeSec: levelTimeSec,
        globalSpeedMult: globalSpeedMult,
        laneCount: lanes.size,
        queuedBeadCount: spawnQueue.length,
        activeBeadCount: activeBeads.length,
        lanes: Array.from(lanes.values()),
        beads: activeBeads.slice(),
      };
    }

    function syncRheostatCoupling(nodes) {
      if (NS.RheostatEntity && typeof NS.RheostatEntity.applyLaneCoupling === "function") {
        NS.RheostatEntity.applyLaneCoupling(Array.from(lanes.values()), nodes || [], globalSpeedMult);
      }
    }

    return {
      loadLevel: loadLevel,
      update: update,
      syncRheostatCoupling: syncRheostatCoupling,
      setGlobalSpeed: setGlobalSpeed,
      getGlobalSpeed: function () { return globalSpeedMult; },
      setLaneSpeed: setLaneSpeed,
      adjustLaneSpeed: adjustLaneSpeed,
      setLaneDirection: setLaneDirection,
      toggleLaneDirection: toggleLaneDirection,
      setContinuousMode: setContinuousMode,
      getSnapshot: getSnapshot,
      getLaneById: function (id) { return lanes.get(id) || null; },
      isAllResolved: function () { return spawnQueue.length === 0 && activeBeads.length === 0; },
    };
  }

  NS.ConveyorSystem = Object.freeze({
    create: createConveyorSystem,
  });
})(window);
