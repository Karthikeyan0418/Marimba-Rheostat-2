(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  function createMemoryStorage() {
    let data = null;
    return {
      load: function () { return data ? JSON.parse(data) : null; },
      save: function (value) { data = JSON.stringify(value); },
    };
  }

  function createSafeStorage(storageKey) {
    const fallback = createMemoryStorage();
    return {
      load: function () {
        try {
          if (!global.localStorage) {
            return fallback.load();
          }
          const raw = global.localStorage.getItem(storageKey);
          return raw ? JSON.parse(raw) : null;
        } catch (err) {
          return fallback.load();
        }
      },
      save: function (value) {
        try {
          if (!global.localStorage) {
            fallback.save(value);
            return;
          }
          global.localStorage.setItem(storageKey, JSON.stringify(value));
        } catch (err) {
          fallback.save(value);
        }
      },
    };
  }

  function createProgressionSystem() {
    const cfg = (NS.CONFIG && NS.CONFIG.scoring) || {
      perfect: 300,
      good: 150,
      offTune: 25,
      missed: 0,
      comboStep: 4,
      comboIncrement: 0.25,
      maxMultiplier: 3.0,
    };
    const storage = createSafeStorage((NS.CONFIG && NS.CONFIG.storageKey) || "marimba_rheostat_progress_v1");

    const defaultSave = {
      unlockedLevelIndex: 1,
      levels: {}, // { [levelId]: { bestScore, bestAccuracy, stars } }
    };

    let persisted = Object.assign({}, defaultSave, storage.load() || {});
    let run = createEmptyRun(5, { one: 0.55, two: 0.78, three: 0.92 });

    function createEmptyRun(integrityMax, starThresholds) {
      return {
        score: 0,
        combo: 0,
        maxCombo: 0,
        collisions: 0,
        integrity: integrityMax,
        integrityMax: integrityMax,
        starThresholds: starThresholds,
        counts: { PERFECT: 0, GOOD: 0, OFF_TUNE: 0, MISSED: 0 },
      };
    }

    function getMultiplier() {
      const steps = Math.floor(run.combo / cfg.comboStep);
      return Math.min(1 + steps * cfg.comboIncrement, cfg.maxMultiplier);
    }

    function computeAccuracy() {
      const total = run.counts.PERFECT + run.counts.GOOD + run.counts.OFF_TUNE + run.counts.MISSED;
      if (total === 0) {
        return 0;
      }
      const weighted = run.counts.PERFECT * 1.0 + run.counts.GOOD * 0.7 + run.counts.OFF_TUNE * 0.15;
      return weighted / total;
    }

    function computeStars(accuracy) {
      const t = run.starThresholds;
      if (accuracy >= t.three) return 3;
      if (accuracy >= t.two) return 2;
      if (accuracy >= t.one) return 1;
      return 0;
    }

    function resetRun(levelConfig) {
      const integrityMax = (levelConfig && levelConfig.integrityMax) || 5;
      const thresholds = (levelConfig && levelConfig.starThresholds) || { one: 0.55, two: 0.78, three: 0.92 };
      run = createEmptyRun(integrityMax, thresholds);
    }

    function recordOutcome(quality) {
      if (run.counts[quality] === undefined) {
        return;
      }
      run.counts[quality] += 1;

      if (quality === "PERFECT" || quality === "GOOD") {
        run.combo += 1;
        run.maxCombo = Math.max(run.maxCombo, run.combo);
        const base = quality === "PERFECT" ? cfg.perfect : cfg.good;
        run.score += Math.round(base * getMultiplier());
      } else {
        run.combo = 0;
        run.score += quality === "OFF_TUNE" ? cfg.offTune : cfg.missed;
        run.integrity = Math.max(0, run.integrity - 1);
      }
    }

    function recordObstacleCollision() {
      run.collisions += 1;
      run.combo = 0;
      run.counts.MISSED += 1;
      run.integrity = Math.max(0, run.integrity - 1);
    }

    function finalizeLevel(levelConfig) {
      const accuracy = computeAccuracy();
      const stars = computeStars(accuracy);
      if (levelConfig && levelConfig.id) {
        const prev = persisted.levels[levelConfig.id] || { bestScore: 0, bestAccuracy: 0, stars: 0 };
        persisted.levels[levelConfig.id] = {
          bestScore: Math.max(prev.bestScore, run.score),
          bestAccuracy: Math.max(prev.bestAccuracy, accuracy),
          stars: Math.max(prev.stars, stars),
        };
        if (stars >= 1 && levelConfig.index >= persisted.unlockedLevelIndex) {
          persisted.unlockedLevelIndex = levelConfig.index + 1;
        }
        storage.save(persisted);
      }
      return {
        score: run.score,
        maxCombo: run.maxCombo,
        accuracy: accuracy,
        stars: stars,
        counts: Object.assign({}, run.counts),
      };
    }

    function resetSavedProgress() {
      persisted = { unlockedLevelIndex: 1, levels: {} };
      storage.save(persisted);
      return getSavedProgress();
    }

    function getSavedProgress() {
      return JSON.parse(JSON.stringify(persisted));
    }

    return {
      resetRun: resetRun,
      resetSavedProgress: resetSavedProgress,
      recordOutcome: recordOutcome,
      recordObstacleCollision: recordObstacleCollision,
      finalizeLevel: finalizeLevel,
      getMultiplier: getMultiplier,
      getAccuracy: computeAccuracy,
      getTunedHits: function () { return run.counts.PERFECT + run.counts.GOOD; },
      isFailed: function () { return run.integrity <= 0; },
      getRunSnapshot: function () { return Object.assign({}, run, { multiplier: getMultiplier() }); },
      getSavedProgress: getSavedProgress,
    };
  }

  NS.ProgressionSystem = Object.freeze({
    create: createProgressionSystem,
  });
})(window);
