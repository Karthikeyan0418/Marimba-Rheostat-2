(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Conveyor lifecycle manager skeleton.
   * Owns lane geometry, beat-synced bead spawn queues, active beads, and routing contracts.
   * Full bead advancement & collision dispatch will be activated during gameplay implementation.
   */
  function createConveyorSystem() {
    let lanes = new Map();
    let spawnQueue = [];
    let activeBeads = [];
    let levelTimeSec = 0;

    function loadLevel(levelConfig) {
      lanes = new Map();
      spawnQueue = [];
      activeBeads = [];
      levelTimeSec = 0;

      if (!levelConfig || !Array.isArray(levelConfig.conveyors)) {
        return;
      }

      const secPerBeat = 60 / (levelConfig.bpm || 90);
      let beadCounter = 1;

      levelConfig.conveyors.forEach(function (laneCfg) {
        const lane = NS.ConveyorEntity.createLane(laneCfg);
        lanes.set(lane.id, lane);

        lane.spawnPattern.forEach(function (entry) {
          const startPos = NS.ConveyorEntity.sampleLanePosition(lane, 0);
          spawnQueue.push(
            NS.ConveyorEntity.createBead({
              id: "bead-" + beadCounter++,
              laneId: lane.id,
              spawnTimeSec: entry.beat * secPerBeat,
              x: startPos.x,
              y: startPos.y,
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

    function update(/* dt */) {
      // Architectural placeholder: beat spawning, travel integration,
      // rheostat routing transfer, and bar-strike exit will be implemented here.
    }

    function getSnapshot() {
      return {
        levelTimeSec: levelTimeSec,
        laneCount: lanes.size,
        queuedBeadCount: spawnQueue.length,
        activeBeadCount: activeBeads.length,
        lanes: Array.from(lanes.values()),
        beads: activeBeads.slice(),
      };
    }

    return {
      loadLevel: loadLevel,
      update: update,
      getSnapshot: getSnapshot,
      getLaneById: function (id) { return lanes.get(id) || null; },
      isAllResolved: function () { return spawnQueue.length === 0 && activeBeads.length === 0; },
    };
  }

  NS.ConveyorSystem = Object.freeze({
    create: createConveyorSystem,
  });
})(window);
