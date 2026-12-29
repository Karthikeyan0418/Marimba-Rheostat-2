(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Reusable multi-lane conveyor network simulation & object tracking system.
   * Handles:
   * - Smooth inertia-damped movement along polyline paths (zero snaps on speed/direction change)
   * - Scripted & continuous object spawning with spacing guards
   * - Direction reversals with re-trigger support and event callbacks
   * - Sub-stepped swept rheostat collisions & overshoot-preserving diverter routing
   * - Circle-vs-AABB + endpoint destination detection against marimba bars
   * - Complete object lifecycle tracking & recent-arrival history
   */
  function createConveyorSystem() {
    let lanes = new Map();
    let obstacles = [];
    let levelBpm = 96;
    let tideCycle = null;
    let currentTide = "FLOOD";
    let tideState = { phase: "FLOOD", warning: false, timeRemainingSec: 0 };
    let echoDampener = null;
    let dampenerState = { phase: "IDLE", timeRemainingSec: 0, speedFactor: 1.0 };
    let spawnQueue = [];
    let activeBeads = [];
    let levelTimeSec = 0;
    let globalSpeedMult = 1.0;
    let beadCounter = 1;
    let cycleTimers = {};
    let secPerBeat = 60 / 96;
    let continuousMode = true;

    // Network object tracking stats
    let stats = createEmptyStats();
    let recentHistory = [];
    const MAX_HISTORY = 8;

    function createEmptyStats() {
      return {
        spawned: 0,
        active: 0,
        resolved: 0,
        collisions: 0,
        rerouted: 0,
        reversals: 0,
        byQuality: { PERFECT: 0, GOOD: 0, OFF_TUNE: 0 },
      };
    }

    function hasSpawnClearance(lane, startDist) {
      const minGap = 48;
      for (let i = 0; i < activeBeads.length; i += 1) {
        const b = activeBeads[i];
        if (b.laneId === lane.id && Math.abs(b.distancePx - startDist) < minGap) {
          return false;
        }
      }
      return true;
    }

    function recordHistory(entry) {
      recentHistory.unshift(entry);
      if (recentHistory.length > MAX_HISTORY) {
        recentHistory.length = MAX_HISTORY;
      }
    }

    function createAndRegisterBead(lane, config, onBeadSpawn) {
      const startDist = lane.direction === -1 ? lane.totalLength : 0;
      const startPos = NS.ConveyorEntity.sampleLanePosition(lane, startDist);
      const effSpeed = NS.ConveyorEntity.getEffectiveSpeed(lane, globalSpeedMult);
      const bead = NS.ConveyorEntity.createBead({
        id: "orb-" + beadCounter++,
        laneId: lane.id,
        spawnTimeSec: levelTimeSec,
        distancePx: startDist,
        x: startPos.x,
        y: startPos.y,
        angle: lane.direction === -1 ? startPos.angle + Math.PI : startPos.angle,
        charge: typeof config.charge === "number" ? config.charge : 0.85,
        targetBand: config.targetBand,
        note: config.note || "C4",
        routeHint: config.routeHint,
        state: NS.BeadState.TRAVELING,
      });
      bead.direction = lane.direction;
      bead.currentSpeed = effSpeed * lane.direction;
      bead.speed = bead.currentSpeed;
      bead.progress = lane.totalLength > 0 ? startDist / lane.totalLength : 0;
      bead.trail = [{ x: bead.x, y: bead.y }];

      activeBeads.push(bead);
      stats.spawned += 1;
      stats.active = activeBeads.length;

      if (onBeadSpawn) {
        onBeadSpawn(lane, bead);
      }
      return bead;
    }

    function loadLevel(levelConfig) {
      lanes = new Map();
      obstacles = [];
      spawnQueue = [];
      activeBeads = [];
      levelTimeSec = 0;
      beadCounter = 1;
      cycleTimers = {};
      stats = createEmptyStats();
      recentHistory = [];

      if (!levelConfig || !Array.isArray(levelConfig.conveyors)) {
        return;
      }

      levelBpm = levelConfig.bpm || 96;
      secPerBeat = 60 / levelBpm;
      tideCycle = levelConfig.tideCycle || null;
      currentTide = "FLOOD";
      tideState = { phase: "FLOOD", warning: false, timeRemainingSec: 0 };
      echoDampener = levelConfig.echoDampener || null;
      dampenerState = { phase: "IDLE", timeRemainingSec: 0, speedFactor: 1.0 };
      obstacles = Array.isArray(levelConfig.obstacles) ? levelConfig.obstacles.slice() : [];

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
              id: "orb-" + beadCounter++,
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

    function syncRheostatCoupling(nodes) {
      if (NS.RheostatEntity && typeof NS.RheostatEntity.applyLaneCoupling === "function") {
        NS.RheostatEntity.applyLaneCoupling(Array.from(lanes.values()), nodes || [], globalSpeedMult);
      }
    }

    function resolveBarStrike(lane, bead, onBarStrike) {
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
      evalRes.tendency = chargeDelta < -lane.marimbaBar.tolerance
        ? "FLAT"
        : chargeDelta > lane.marimbaBar.tolerance
          ? "SHARP"
          : "IN TUNE";

      bead.result = evalRes.quality;
      bead.state = NS.BeadState.RESOLVED;
      stats.resolved += 1;
      if (stats.byQuality[evalRes.quality] !== undefined) {
        stats.byQuality[evalRes.quality] += 1;
      }

      recordHistory({
        id: bead.id,
        laneId: lane.id,
        note: lane.marimbaBar.note,
        quality: evalRes.quality,
        struckHz: evalRes.struckHz,
        ageSec: Number(bead.ageSec.toFixed(2)),
        rerouteCount: bead.rerouteCount,
        reversalCount: bead.reversalCount,
      });

      if (onBarStrike) {
        onBarStrike(lane, bead, evalRes);
      }
    }

    function update(dt, context) {
      if (dt <= 0) {
        return;
      }
      const ctx = context || {};
      const nodes = Array.isArray(ctx.nodes) ? ctx.nodes : [];
      const onNodeHit = typeof ctx.onNodeHit === "function" ? ctx.onNodeHit : null;
      const onBarStrike = typeof ctx.onBarStrike === "function" ? ctx.onBarStrike : null;
      const onBeadSpawn = typeof ctx.onBeadSpawn === "function" ? ctx.onBeadSpawn : null;
      const onDirectionChange = typeof ctx.onDirectionChange === "function" ? ctx.onDirectionChange : null;
      const onBeadReroute = typeof ctx.onBeadReroute === "function" ? ctx.onBeadReroute : null;
      const onObstacleCollision = typeof ctx.onObstacleCollision === "function" ? ctx.onObstacleCollision : null;
      const onTideChange = typeof ctx.onTideChange === "function" ? ctx.onTideChange : null;
      const onDampenerPhaseChange = typeof ctx.onDampenerPhaseChange === "function" ? ctx.onDampenerPhaseChange : null;
      const clockTimeSec = typeof ctx.timeSec === "number" ? ctx.timeSec : levelTimeSec;

      levelTimeSec += dt;

      // 0. Optional configurable Ebb & Flood tide reversal cycle with pre-shift warning
      if (tideCycle && tideCycle.periodBeats > 0) {
        const periodBeats = tideCycle.periodBeats;
        const ebbRatio = typeof tideCycle.ebbRatio === "number" ? tideCycle.ebbRatio : 0.25;
        const warnBeats = typeof tideCycle.warnBeats === "number" ? tideCycle.warnBeats : 2;
        const floodEndBeat = periodBeats * (1 - ebbRatio);
        const beatPos = (levelTimeSec / secPerBeat) % periodBeats;
        const nextTide = beatPos >= floodEndBeat ? "EBB" : "FLOOD";

        const beatsToShift = nextTide === "FLOOD"
          ? floodEndBeat - beatPos
          : periodBeats - beatPos;

        tideState = {
          phase: nextTide,
          warning: beatsToShift <= warnBeats,
          timeRemainingSec: Number((beatsToShift * secPerBeat).toFixed(1)),
        };

        if (nextTide !== currentTide) {
          const prevTide = currentTide;
          currentTide = nextTide;
          const targetDir = currentTide === "EBB" ? -1 : 1;
          lanes.forEach(function (lane) {
            if (lane.allowReverse !== false) {
              lane.direction = targetDir;
            }
          });
          if (onTideChange) {
            onTideChange(currentTide, prevTide);
          }
        }
      }

      // 0b. Optional active Echo Dampener warning & active interval
      if (echoDampener && echoDampener.periodBeats > 0) {
        const prevPhase = dampenerState.phase;
        const periodBeats = echoDampener.periodBeats;
        const activeBeats = echoDampener.activeBeats || 4;
        const warnBeats = echoDampener.warnBeats || 3;
        const beatPos = (levelTimeSec / secPerBeat) % periodBeats;
        const activeStart = periodBeats - activeBeats;
        const warnStart = Math.max(0, activeStart - warnBeats);

        if (beatPos >= activeStart) {
          dampenerState = {
            phase: "ACTIVE",
            timeRemainingSec: Number(((periodBeats - beatPos) * secPerBeat).toFixed(1)),
            speedFactor: echoDampener.speedFactor || 0.45,
          };
        } else if (beatPos >= warnStart) {
          dampenerState = {
            phase: "WARN",
            timeRemainingSec: Number(((activeStart - beatPos) * secPerBeat).toFixed(1)),
            speedFactor: 1.0,
          };
        } else {
          dampenerState = {
            phase: "IDLE",
            timeRemainingSec: Number(((warnStart - beatPos) * secPerBeat).toFixed(1)),
            speedFactor: 1.0,
          };
        }
        if (dampenerState.phase !== prevPhase && onDampenerPhaseChange) {
          onDampenerPhaseChange(dampenerState.phase, prevPhase);
        }
      }

      // 1. Smoothly advance every conveyor belt's continuous scroll phase
      const dampFactor = echoDampener ? dampenerState.speedFactor : 1.0;
      lanes.forEach(function (lane) {
        const effSpeed = NS.ConveyorEntity.getEffectiveSpeed(lane, globalSpeedMult) * dampFactor;
        lane.speedPxPerSec = effSpeed;
        lane.phasePx += effSpeed * lane.direction * dt;
      });

      // 2. Drain due scripted beads from spawnQueue (with spacing guard)
      const deferred = [];
      while (spawnQueue.length > 0 && spawnQueue[0].spawnTimeSec <= levelTimeSec) {
        const nextBead = spawnQueue.shift();
        const lane = lanes.get(nextBead.laneId);
        if (!lane) continue;

        const startDist = lane.direction === -1 ? lane.totalLength : 0;
        if (!hasSpawnClearance(lane, startDist)) {
          nextBead.spawnTimeSec = levelTimeSec + 0.18;
          deferred.push(nextBead);
          continue;
        }
        const pos = NS.ConveyorEntity.sampleLanePosition(lane, startDist);
        const effSpeed = NS.ConveyorEntity.getEffectiveSpeed(lane, globalSpeedMult);
        nextBead.distancePx = startDist;
        nextBead.x = pos.x;
        nextBead.y = pos.y;
        nextBead.prevX = pos.x;
        nextBead.prevY = pos.y;
        nextBead.angle = lane.direction === -1 ? pos.angle + Math.PI : pos.angle;
        nextBead.direction = lane.direction;
        nextBead.currentSpeed = effSpeed * lane.direction;
        nextBead.speed = nextBead.currentSpeed;
        nextBead.progress = lane.totalLength > 0 ? startDist / lane.totalLength : 0;
        nextBead.state = NS.BeadState.TRAVELING;
        nextBead.trail = [{ x: pos.x, y: pos.y }];
        activeBeads.push(nextBead);
        stats.spawned += 1;
        if (onBeadSpawn) {
          onBeadSpawn(lane, nextBead);
        }
      }
      if (deferred.length > 0) {
        spawnQueue = deferred.concat(spawnQueue);
      }

      // 3. Keep lanes continuously supplied once scripted wave completes
      if (continuousMode && spawnQueue.length === 0) {
        lanes.forEach(function (lane) {
          const timer = cycleTimers[lane.id];
          if (!timer || !lane.spawnPattern.length) {
            return;
          }
          const speedFactor = Math.max(0.4, lane.speedMultiplier * globalSpeedMult);
          timer.cooldown -= dt * speedFactor;
          if (timer.cooldown <= 0) {
            const startDist = lane.direction === -1 ? lane.totalLength : 0;
            if (hasSpawnClearance(lane, startDist)) {
              const entry = lane.spawnPattern[timer.index % lane.spawnPattern.length];
              createAndRegisterBead(lane, entry, onBeadSpawn);
              timer.index += 1;
              timer.cooldown = timer.interval;
            } else {
              timer.cooldown = 0.2;
            }
          }
        });
      }

      // 4. Advance objects smoothly with velocity damping & sub-stepped collision safety
      const remaining = [];
      const dampingAlpha = 1 - Math.exp(-10 * dt);

      for (let i = 0; i < activeBeads.length; i += 1) {
        const bead = activeBeads[i];
        let lane = lanes.get(bead.laneId);
        if (!lane) {
          continue;
        }

        bead.ageSec += dt;
        if (bead.reversalGraceSec > 0) {
          bead.reversalGraceSec = Math.max(0, bead.reversalGraceSec - dt);
        }

        // Detect direction flip on this object's lane
        if (bead.direction !== lane.direction) {
          bead.direction = lane.direction;
          bead.reversalCount += 1;
          bead.reversalGraceSec = 0.22;
          stats.reversals += 1;
          bead.triggeredNodeIds.clear();
          if (onDirectionChange) {
            onDirectionChange(lane, bead, lane.direction);
          }
        }

        // Smooth velocity interpolation so abrupt slider/preset jumps never snap harshly
        const effSpeed = NS.ConveyorEntity.getEffectiveSpeed(lane, globalSpeedMult) * dampFactor;
        const targetSpeed = effSpeed * lane.direction;
        bead.currentSpeed += (targetSpeed - bead.currentSpeed) * dampingAlpha;
        bead.speed = bead.currentSpeed;

        // Sub-step finely (<= 8px) so fast orbs never tunnel through closed gates or nodes
        const totalDelta = bead.currentSpeed * dt;
        const steps = Math.max(1, Math.min(8, Math.ceil(Math.abs(totalDelta) / 8)));
        const stepDelta = totalDelta / steps;
        let removed = false;

        for (let s = 0; s < steps && !removed; s += 1) {
          bead.prevX = bead.x;
          bead.prevY = bead.y;
          bead.distancePx += stepDelta;

          const clampedPos = NS.ConveyorEntity.sampleLanePosition(lane, bead.distancePx);
          bead.x = clampedPos.x;
          bead.y = clampedPos.y;
          bead.angle = lane.direction === -1 ? clampedPos.angle + Math.PI : clampedPos.angle;
          bead.progress = lane.totalLength > 0
            ? Math.max(0, Math.min(1, bead.distancePx / lane.totalLength))
            : 0;

          // Swept rheostat node checks + overshoot-preserving diverter routing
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
                const overshoot = Math.max(0, bead.distancePx - lane.totalLength);
                const fromLane = lane;
                lane = targetLane;
                bead.laneId = targetLane.id;
                bead.distancePx = Math.min(targetLane.totalLength, overshoot);
                bead.rerouteCount += 1;
                stats.rerouted += 1;
                const routedPos = NS.ConveyorEntity.sampleLanePosition(targetLane, bead.distancePx);
                bead.x = routedPos.x;
                bead.y = routedPos.y;
                bead.prevX = routedPos.x;
                bead.prevY = routedPos.y;
                bead.angle = routedPos.angle;
                if (onBeadReroute) {
                  onBeadReroute(fromLane, targetLane, bead, node);
                }
              }
            }
          }

          // Swept obstacle collision detection (closed gates, bumpers, interference coils)
          for (let o = 0; o < obstacles.length; o += 1) {
            const obs = obstacles[o];
            if (NS.CollisionSystem.checkBeadObstacleCollision(bead, obs, clockTimeSec, levelBpm)) {
              if (bead.collidedObstacleIds) {
                bead.collidedObstacleIds.add(obs.id);
              }
              bead.result = "COLLISION";
              bead.state = NS.BeadState.REMOVED;
              stats.collisions += 1;
              recordHistory({
                id: bead.id,
                laneId: bead.laneId,
                note: obs.type.toUpperCase(),
                quality: "COLLISION",
                struckHz: 0,
                ageSec: Number(bead.ageSec.toFixed(2)),
                rerouteCount: bead.rerouteCount,
                reversalCount: bead.reversalCount,
              });
              if (onObstacleCollision) {
                onObstacleCollision(obs, bead);
              }
              removed = true;
              break;
            }
          }
          if (removed) {
            break;
          }

          // Destination detection (real circle-vs-AABB bar collision + endpoint sweep)
          const hitBar = lane.marimbaBar &&
            bead.direction === 1 &&
            NS.CollisionSystem.checkBeadBarCollision(bead, lane.marimbaBar);

          if (hitBar || (bead.distancePx >= lane.totalLength && bead.direction === 1)) {
            if (lane.marimbaBar) {
              resolveBarStrike(lane, bead, onBarStrike);
            }
            removed = true;
          } else if (bead.distancePx <= 0 && lane.direction === -1) {
            // Smooth reverse wrap from lane far end so reverse conveyor behaves continuously
            bead.distancePx = lane.totalLength;
            bead.progress = 1;
            bead.triggeredNodeIds.clear();
            const wrapPos = NS.ConveyorEntity.sampleLanePosition(lane, lane.totalLength);
            bead.x = wrapPos.x;
            bead.y = wrapPos.y;
            bead.prevX = wrapPos.x;
            bead.prevY = wrapPos.y;
            bead.trail = [{ x: wrapPos.x, y: wrapPos.y }];
          }
        }

        if (!removed) {
          bead.trail.push({ x: bead.x, y: bead.y });
          const maxTrail = Math.min(20, Math.max(6, Math.round(Math.abs(bead.currentSpeed) / 16)));
          while (bead.trail.length > maxTrail) {
            bead.trail.shift();
          }
          remaining.push(bead);
        }
      }

      activeBeads = remaining;
      stats.active = activeBeads.length;
    }

    function getBeadById(id) {
      return activeBeads.find(function (b) { return b.id === id; }) || null;
    }

    function getBeadsOnLane(laneId) {
      return activeBeads.filter(function (b) { return b.laneId === laneId; });
    }

    function getTrackingStats() {
      return {
        spawned: stats.spawned,
        active: stats.active,
        resolved: stats.resolved,
        collisions: stats.collisions,
        rerouted: stats.rerouted,
        reversals: stats.reversals,
        byQuality: Object.assign({}, stats.byQuality),
        recentHistory: recentHistory.slice(),
      };
    }

    function getSnapshot() {
      return {
        levelTimeSec: levelTimeSec,
        globalSpeedMult: globalSpeedMult,
        tide: tideCycle ? currentTide : null,
        tideState: tideCycle ? Object.assign({}, tideState) : null,
        dampener: echoDampener ? Object.assign({}, dampenerState) : null,
        laneCount: lanes.size,
        queuedBeadCount: spawnQueue.length,
        activeBeadCount: activeBeads.length,
        tracking: getTrackingStats(),
        lanes: Array.from(lanes.values()),
        beads: activeBeads.slice(),
      };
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
      getBeadById: getBeadById,
      getBeadsOnLane: getBeadsOnLane,
      getTrackingStats: getTrackingStats,
      getSnapshot: getSnapshot,
      getLaneById: function (id) { return lanes.get(id) || null; },
      isAllResolved: function () { return spawnQueue.length === 0 && activeBeads.length === 0; },
    };
  }

  NS.ConveyorSystem = Object.freeze({
    create: createConveyorSystem,
  });
})(window);
