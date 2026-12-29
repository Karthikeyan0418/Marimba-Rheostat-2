(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Accessible DOM menu & sub-screen controller synchronized with the engine FSM.
   * Connects Play Game, Level Selection, How to Play, Settings, and Credits
   * to explicit GameState transitions while keeping the amphitheater canvas live.
   */
  function createMenuUI(engine, options) {
    const opts = options || {};
    const layer = document.getElementById("menuLayer");
    if (!layer || !engine) {
      return null;
    }

    const GameState = NS.GameState;
    const panels = Array.from(layer.querySelectorAll("[data-panel]"));
    const levelGrid = document.getElementById("levelGrid");
    const settingMotionBtn = document.getElementById("settingMotionBtn");
    const settingMuteBtn = document.getElementById("settingMuteBtn");
    const settingVolumeRange = document.getElementById("settingVolumeRange");
    const settingVolumeValue = document.getElementById("settingVolumeValue");
    const settingResetBtn = document.getElementById("settingResetBtn");
    const creditsVersion = document.getElementById("creditsVersion");
    const introKicker = document.getElementById("introKicker");
    const introTitle = document.getElementById("introTitle");
    const introMeta = document.getElementById("introMeta");
    const playingStageLabel = document.getElementById("playingStageLabel");

    let resetArmed = false;

    if (creditsVersion && NS.CONFIG) {
      creditsVersion.textContent = NS.CONFIG.version;
    }

    function selectStagePreview(levelId) {
      if (!levelId) {
        return;
      }
      engine.loadLevel(levelId);
      if (typeof opts.onStageChange === "function") {
        opts.onStageChange(levelId);
      }
      engine.renderFrame();
    }

    function renderIntroInfo() {
      const level = engine.getCurrentLevel();
      if (!level) {
        return;
      }
      const laneCount = level.conveyors.length;
      const nodeCount = level.rheostats.length;
      if (introKicker) {
        introKicker.textContent = "Stage 0" + level.index;
      }
      if (introTitle) {
        introTitle.textContent = level.name;
      }
      if (introMeta) {
        introMeta.textContent =
          level.bpm +
          " BPM · " +
          laneCount +
          " Conveyor " +
          (laneCount === 1 ? "Lane" : "Lanes") +
          " · " +
          nodeCount +
          " Rheostat " +
          (nodeCount === 1 ? "Node" : "Nodes");
      }
      if (playingStageLabel) {
        playingStageLabel.textContent = "STAGE 0" + level.index + " · " + level.name.toUpperCase();
      }
    }

    function renderLevelCards() {
      if (!levelGrid || !NS.LevelRegistry) {
        return;
      }
      const progress = engine.systems.progression.getSavedProgress();
      const levels = NS.LevelRegistry.getAll();
      levelGrid.innerHTML = "";

      levels.forEach(function (level) {
        const unlocked = level.index <= (progress.unlockedLevelIndex || 1);
        const stats = (progress.levels && progress.levels[level.id]) || { stars: 0, bestScore: 0 };
        const starsText = "★".repeat(stats.stars) + "☆".repeat(3 - stats.stars);

        const card = document.createElement("button");
        card.type = "button";
        card.className = "level-card" + (unlocked ? "" : " is-locked");
        card.setAttribute("role", "listitem");
        card.setAttribute("data-select-level", level.id);
        card.setAttribute(
          "aria-label",
          "Stage " + level.index + " " + level.name + (unlocked ? "" : " (Preview)")
        );

        const idxSpan = document.createElement("span");
        idxSpan.className = "level-card__index";
        idxSpan.textContent = "Stage 0" + level.index + (unlocked ? "" : " · Locked");

        const nameSpan = document.createElement("span");
        nameSpan.className = "level-card__name";
        nameSpan.textContent = level.name;

        const metaSpan = document.createElement("span");
        metaSpan.className = "level-card__meta";
        metaSpan.textContent = level.bpm + " BPM · " + level.rheostats.length + " node" + (level.rheostats.length === 1 ? "" : "s");

        const starSpan = document.createElement("span");
        starSpan.className = "level-card__stars";
        starSpan.textContent = stats.bestScore > 0 ? starsText + "  " + stats.bestScore : starsText;

        card.appendChild(idxSpan);
        card.appendChild(nameSpan);
        card.appendChild(metaSpan);
        card.appendChild(starSpan);

        card.addEventListener("mouseenter", function () {
          selectStagePreview(level.id);
        });
        card.addEventListener("click", function () {
          selectStagePreview(level.id);
          renderIntroInfo();
          engine.transition(GameState.LEVEL_INTRO, { levelId: level.id });
        });

        levelGrid.appendChild(card);
      });
    }

    function syncSettingsUI() {
      const motionOn = engine.isMotionEnabled();
      if (settingMotionBtn) {
        settingMotionBtn.textContent = motionOn ? "On" : "Off";
        settingMotionBtn.setAttribute("aria-pressed", motionOn ? "true" : "false");
      }
      const muted = engine.systems.audio.isMuted();
      if (settingMuteBtn) {
        settingMuteBtn.textContent = muted ? "Muted" : "Unmuted";
        settingMuteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
      }
      const pct = Math.round(engine.systems.audio.getVolume() * 100);
      if (settingVolumeRange) {
        settingVolumeRange.value = String(pct);
      }
      if (settingVolumeValue) {
        settingVolumeValue.textContent = pct + "%";
      }
      if (settingResetBtn) {
        settingResetBtn.textContent = resetArmed ? "Confirm Reset" : "Reset";
      }
    }

    function syncState(state) {
      layer.setAttribute("data-state", state);
      panels.forEach(function (panel) {
        const match = panel.getAttribute("data-panel") === state;
        panel.hidden = !match;
      });
      if (state === GameState.LEVEL_SELECT) {
        renderLevelCards();
      } else if (state === GameState.SETTINGS) {
        resetArmed = false;
        syncSettingsUI();
      } else if (state === GameState.LEVEL_INTRO || state === GameState.PLAYING) {
        renderIntroInfo();
      }
    }

    function handleAction(action) {
      engine.systems.audio.unlock();
      engine.systems.audio.playEvent("ui_click");

      switch (action) {
        case "play": {
          const current = engine.getCurrentLevel();
          if (!current) {
            selectStagePreview("level-1");
          }
          renderIntroInfo();
          engine.transition(GameState.LEVEL_INTRO, {
            levelId: (engine.getCurrentLevel() && engine.getCurrentLevel().id) || "level-1",
          });
          break;
        }
        case "levels":
          engine.transition(GameState.LEVEL_SELECT);
          break;
        case "how-to-play":
          engine.transition(GameState.HOW_TO_PLAY);
          break;
        case "settings":
          engine.transition(GameState.SETTINGS);
          break;
        case "credits":
          engine.transition(GameState.CREDITS);
          break;
        case "enter-stage":
          engine.transition(GameState.PLAYING);
          break;
        case "pause":
          engine.transition(GameState.PAUSED);
          break;
        case "resume":
          engine.transition(GameState.PLAYING);
          break;
        case "back":
          engine.transition(GameState.MENU);
          break;
        default:
          break;
      }
    }

    // Bind declarative action buttons
    const actionButtons = Array.from(layer.querySelectorAll("[data-action]"));
    actionButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        handleAction(btn.getAttribute("data-action"));
      });
    });

    // Settings controls
    if (settingMotionBtn) {
      settingMotionBtn.addEventListener("click", function () {
        const next = !engine.isMotionEnabled();
        engine.setMotionEnabled(next);
        syncSettingsUI();
        if (typeof opts.onMotionChange === "function") {
          opts.onMotionChange(next);
        }
      });
    }

    if (settingMuteBtn) {
      settingMuteBtn.addEventListener("click", function () {
        engine.systems.audio.unlock();
        engine.systems.audio.toggleMute();
        syncSettingsUI();
      });
    }

    if (settingVolumeRange) {
      settingVolumeRange.addEventListener("input", function () {
        engine.systems.audio.unlock();
        engine.systems.audio.setVolume(Number(settingVolumeRange.value) / 100);
        syncSettingsUI();
      });
    }

    if (settingResetBtn) {
      settingResetBtn.addEventListener("click", function () {
        if (!resetArmed) {
          resetArmed = true;
          syncSettingsUI();
          return;
        }
        engine.systems.progression.resetSavedProgress();
        resetArmed = false;
        syncSettingsUI();
        renderLevelCards();
      });
    }

    // Keyboard navigation: Escape returns to menu, Enter starts from menu
    global.addEventListener("keydown", function (event) {
      const state = engine.getState();
      if (event.key === "Escape") {
        if (
          state === GameState.LEVEL_SELECT ||
          state === GameState.HOW_TO_PLAY ||
          state === GameState.SETTINGS ||
          state === GameState.CREDITS ||
          state === GameState.LEVEL_INTRO ||
          state === GameState.PAUSED
        ) {
          handleAction("back");
        } else if (state === GameState.PLAYING) {
          handleAction("pause");
        }
      } else if (event.key === "Enter" && state === GameState.MENU) {
        const active = document.activeElement;
        if (!active || active === document.body) {
          handleAction("play");
        }
      }
    });

    const unsubscribe = engine.systems.fsm.subscribe(function (event) {
      syncState(event.to);
    });

    syncState(engine.getState());
    syncSettingsUI();

    return {
      syncState: syncState,
      syncSettingsUI: syncSettingsUI,
      handleAction: handleAction,
      destroy: unsubscribe,
    };
  }

  NS.MenuUI = Object.freeze({
    create: createMenuUI,
  });
})(window);
