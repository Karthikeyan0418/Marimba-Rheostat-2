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
    const hudMuteBtn = document.getElementById("hudMuteBtn");
    const settingVolumeRange = document.getElementById("settingVolumeRange");
    const settingVolumeValue = document.getElementById("settingVolumeValue");
    const settingResetBtn = document.getElementById("settingResetBtn");
    const creditsVersion = document.getElementById("creditsVersion");
    const introKicker = document.getElementById("introKicker");
    const introTitle = document.getElementById("introTitle");
    const introMeta = document.getElementById("introMeta");
    const playingStageLabel = document.getElementById("playingStageLabel");
    const playingGoalBadge = document.getElementById("playingGoalBadge");
    const playingTideBadge = document.getElementById("playingTideBadge");
    const playingDampBadge = document.getElementById("playingDampBadge");
    const tutorialBanner = document.getElementById("tutorialBanner");
    const conveyorControls = document.getElementById("conveyorControls");
    const conveyorLaneList = document.getElementById("conveyorLaneList");
    const globalSpeedRange = document.getElementById("globalSpeedRange");
    const globalSpeedValue = document.getElementById("globalSpeedValue");
    const speedPresetBtns = Array.from(document.querySelectorAll ? document.querySelectorAll("[data-speed-preset]") : []);
    const telScore = document.getElementById("telScore");
    const telTime = document.getElementById("telTime");
    const telDelivered = document.getElementById("telDelivered");
    const telCollisions = document.getElementById("telCollisions");
    const telSpeed = document.getElementById("telSpeed");
    const telCombo = document.getElementById("telCombo");
    const telIntegrity = document.getElementById("telIntegrity");
    const telAccuracy = document.getElementById("telAccuracy");
    const telPitch = document.getElementById("telPitch");
    const telNode = document.getElementById("telNode");
    const hudLevelLabel = document.getElementById("hudLevelLabel");
    const hudProgressFill = document.getElementById("hudProgressFill");
    const hudStatusMsg = document.getElementById("hudStatusMsg");
    const resetRheostatsBtn = document.getElementById("resetRheostatsBtn");
    const goScore = document.getElementById("goScore");
    const goCollisions = document.getElementById("goCollisions");
    const goAccuracy = document.getElementById("goAccuracy");
    const winStars = document.getElementById("winStars");
    const winKicker = document.getElementById("winKicker");
    const winTitle = document.getElementById("winTitle");
    const nextLevelBtn = document.getElementById("nextLevelBtn");
    const winScore = document.getElementById("winScore");
    const winAccuracy = document.getElementById("winAccuracy");
    const winCombo = document.getElementById("winCombo");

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
      if (hudMuteBtn) {
        hudMuteBtn.textContent = muted ? "Sound: Off" : "Sound: On";
        hudMuteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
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

    function formatMult(mult) {
      return Number(mult).toFixed(2).replace(/(\.\d)0$/, "$1") + "×";
    }

    function syncSpeedPresets(mult) {
      speedPresetBtns.forEach(function (btn) {
        const val = Number(btn.getAttribute("data-speed-preset"));
        btn.classList.toggle("is-active", Math.abs(val - mult) < 0.01);
      });
    }

    function renderConveyorControls() {
      if (!conveyorLaneList || !engine.getConveyorSnapshot) {
        return;
      }
      const snap = engine.getConveyorSnapshot();
      const globalMult = snap.globalSpeedMult || 1.0;

      if (globalSpeedRange) {
        globalSpeedRange.value = String(Math.round(globalMult * 100));
      }
      if (globalSpeedValue) {
        globalSpeedValue.textContent = formatMult(globalMult);
      }
      syncSpeedPresets(globalMult);

      conveyorLaneList.innerHTML = "";
      snap.lanes.forEach(function (lane) {
        const card = document.createElement("div");
        card.className = "lane-ctrl";

        const idTag = document.createElement("span");
        idTag.className = "lane-ctrl__id";
        idTag.textContent = lane.label;

        const slider = document.createElement("input");
        slider.type = "range";
        slider.className = "lane-ctrl__slider";
        slider.min = String(Math.round((lane.minSpeedMult || 0.25) * 100));
        slider.max = String(Math.round((lane.maxSpeedMult || 2.5) * 100));
        slider.step = "5";
        slider.value = String(Math.round((lane.speedMultiplier || 1) * 100));
        slider.setAttribute("aria-label", "Speed for lane " + lane.label);

        const speedText = document.createElement("span");
        speedText.className = "lane-ctrl__speed";
        speedText.setAttribute("data-lane-speed", lane.id);
        const effSpeed = NS.ConveyorEntity.getEffectiveSpeed(lane, globalMult);
        speedText.textContent = Math.round(effSpeed) + " px/s";

        slider.addEventListener("input", function () {
          const nextMult = Number(slider.value) / 100;
          engine.setLaneSpeed(lane.id, nextMult);
          const updated = engine.getConveyorSnapshot();
          const curLane = updated.lanes.find(function (l) { return l.id === lane.id; });
          if (curLane) {
            speedText.textContent = Math.round(NS.ConveyorEntity.getEffectiveSpeed(curLane, updated.globalSpeedMult)) + " px/s";
          }
          engine.renderFrame();
        });

        card.appendChild(idTag);
        card.appendChild(slider);
        card.appendChild(speedText);

        if (lane.allowReverse !== false) {
          const dirBtn = document.createElement("button");
          dirBtn.type = "button";
          dirBtn.className = "dir-btn" + (lane.direction === -1 ? " is-reverse" : "");
          dirBtn.textContent = lane.direction === -1 ? "← REV" : "FWD →";
          dirBtn.setAttribute("aria-label", "Toggle direction for lane " + lane.label);

          dirBtn.addEventListener("click", function () {
            const nextDir = engine.toggleLaneDirection(lane.id);
            dirBtn.textContent = nextDir === -1 ? "← REV" : "FWD →";
            dirBtn.classList.toggle("is-reverse", nextDir === -1);
            engine.renderFrame();
          });
          card.appendChild(dirBtn);
        }

        conveyorLaneList.appendChild(card);
      });
    }

    function formatTime(sec) {
      const total = Math.max(0, Math.floor(sec || 0));
      const mins = Math.floor(total / 60);
      const secs = total % 60;
      return mins + ":" + (secs < 10 ? "0" + secs : secs);
    }

    function syncTelemetryUI(reason) {
      if (!engine.getTelemetrySnapshot) {
        return;
      }
      const tel = engine.getTelemetrySnapshot();
      const lvl = engine.getCurrentLevel();
      if (hudLevelLabel && lvl) {
        hudLevelLabel.textContent = "STAGE 0" + lvl.index + " · " + lvl.name.toUpperCase();
      }
      if (telScore) {
        telScore.textContent = String(tel.score);
      }
      if (telTime) {
        telTime.textContent = formatTime(tel.elapsedSec);
      }
      if (telDelivered && tel.tracking) {
        telDelivered.textContent = tel.goal
          ? tel.goal.current + "/" + tel.goal.target
          : String(tel.tracking.resolved || 0);
      }
      if (telCollisions) {
        telCollisions.textContent = String(tel.collisions || 0);
      }
      if (telSpeed) {
        telSpeed.textContent = formatMult(tel.globalSpeedMult || 1) + " (" + (tel.avgSpeedPxPerSec || 0) + " px/s)";
      }
      if (hudProgressFill) {
        const pct = tel.goal && tel.goal.target > 0
          ? Math.min(100, Math.round((tel.goal.current / tel.goal.target) * 100))
          : 0;
        hudProgressFill.style.width = pct + "%";
      }
      if (hudStatusMsg) {
        if (reason === "collision") {
          hudStatusMsg.textContent = "Obstacle collision! Integrity " + tel.integrity + "/" + tel.integrityMax;
        } else if (reason === "dampener_locked") {
          hudStatusMsg.textContent = "Echo Dampener active — rheostats temporarily locked!";
        } else if (reason === "tide") {
          const snap = engine.getConveyorSnapshot();
          hudStatusMsg.textContent = snap.tide === "EBB" ? "Tide reversed: EBB ←" : "Tide restored: FLOOD →";
        } else if (tel.lastStrike && reason === "strike") {
          hudStatusMsg.textContent = "Strike " + tel.lastStrike.note + " (" + tel.lastStrike.quality + ")";
        } else if (lvl && lvl.objective && lvl.objective.description) {
          hudStatusMsg.textContent = lvl.objective.description;
        }
      }
      if (telCombo) {
        telCombo.textContent = tel.combo + " (" + formatMult(tel.multiplier) + ")";
      }
      if (telIntegrity) {
        telIntegrity.textContent = tel.integrity + "/" + tel.integrityMax;
        if (telIntegrity.parentElement && telIntegrity.parentElement.classList) {
          telIntegrity.parentElement.classList.toggle("is-low", tel.integrity <= 2);
        }
      }
      if (telAccuracy) {
        telAccuracy.textContent = Math.round((tel.accuracy || 0) * 100) + "%";
      }
      if (playingGoalBadge) {
        if (tel.goal) {
          playingGoalBadge.hidden = false;
          playingGoalBadge.textContent = "GOAL " + tel.goal.current + "/" + tel.goal.target;
        } else {
          playingGoalBadge.hidden = true;
        }
      }
      if (playingTideBadge && engine.getConveyorSnapshot) {
        const snap = engine.getConveyorSnapshot();
        if (snap.tideState) {
          playingTideBadge.hidden = false;
          if (snap.tideState.warning) {
            playingTideBadge.textContent = "TIDE SHIFT " + snap.tideState.timeRemainingSec.toFixed(1) + "s";
          } else {
            playingTideBadge.textContent = snap.tideState.phase === "EBB" ? "TIDE: EBB ←" : "TIDE: FLOOD →";
          }
          if (playingTideBadge.classList) {
            playingTideBadge.classList.toggle("is-ebb", snap.tideState.phase === "EBB");
          }
        } else {
          playingTideBadge.hidden = true;
        }
      }
      if (playingDampBadge && engine.getConveyorSnapshot) {
        const snap = engine.getConveyorSnapshot();
        if (snap.dampener) {
          playingDampBadge.hidden = false;
          if (snap.dampener.phase === "ACTIVE") {
            playingDampBadge.textContent = "DAMPENER: LOCKED " + snap.dampener.timeRemainingSec.toFixed(1) + "s";
          } else if (snap.dampener.phase === "WARN") {
            playingDampBadge.textContent = "DAMPENER: WARN " + snap.dampener.timeRemainingSec.toFixed(1) + "s";
          } else {
            playingDampBadge.textContent = "DAMPENER: IDLE";
          }
          if (playingDampBadge.classList) {
            playingDampBadge.classList.toggle("is-ebb", snap.dampener.phase === "ACTIVE");
          }
        } else {
          playingDampBadge.hidden = true;
        }
      }
      if (tutorialBanner) {
        const lvl = engine.getCurrentLevel();
        if (lvl && lvl.tutorialHint) {
          tutorialBanner.hidden = false;
          tutorialBanner.textContent = lvl.tutorialHint;
        } else {
          tutorialBanner.hidden = true;
        }
      }
      if (telPitch) {
        if (tel.lastStrike) {
          const st = tel.lastStrike.pitchOffset;
          const stText = st > 0 ? "+" + st + "st" : st < 0 ? st + "st" : "0st";
          telPitch.textContent =
            tel.lastStrike.note + " " + Math.round(tel.lastStrike.struckHz || 0) + "Hz (" + stText + ")";
        } else {
          telPitch.textContent = "—";
        }
      }
      if (telNode && tel.activeNode) {
        const n = tel.activeNode;
        const label = n.type === "diverter"
          ? "PATH " + (Math.round(n.value) % 2 === 0 ? "B1" : "B2")
          : "R " + Math.round(n.resistance * 100) + "% · " + formatMult(n.coupledSpeedMult || 1);
        telNode.textContent =
          "NODE " + (n.keyBinding ? "[" + n.keyBinding + "] " : "") + n.type.toUpperCase() + " · " + label;
      }
    }

    function syncState(state) {
      layer.setAttribute("data-state", state);
      panels.forEach(function (panel) {
        const match = panel.getAttribute("data-panel") === state;
        panel.hidden = !match;
      });
      if (conveyorControls) {
        const showControls = state === GameState.PLAYING || state === GameState.PAUSED;
        conveyorControls.hidden = !showControls;
        if (showControls) {
          renderConveyorControls();
          syncTelemetryUI();
        }
      }
      if (state === GameState.LEVEL_SELECT) {
        renderLevelCards();
      } else if (state === GameState.SETTINGS) {
        resetArmed = false;
        syncSettingsUI();
      } else if (state === GameState.LEVEL_INTRO || state === GameState.PLAYING) {
        renderIntroInfo();
      } else if (state === GameState.GAME_OVER && engine.getTelemetrySnapshot) {
        const tel = engine.getTelemetrySnapshot();
        if (goScore) goScore.textContent = String(tel.score);
        if (goCollisions) goCollisions.textContent = String(tel.collisions || 0);
        if (goAccuracy) goAccuracy.textContent = Math.round((tel.accuracy || 0) * 100) + "%";
      } else if (state === GameState.LEVEL_COMPLETE && engine.getTelemetrySnapshot) {
        const tel = engine.getTelemetrySnapshot();
        const prog = engine.systems.progression.getSavedProgress();
        const lvl = engine.getCurrentLevel();
        const saved = lvl && prog.levels && prog.levels[lvl.id];
        const stars = (saved && saved.stars) || 3;
        const hasNext = Boolean(lvl && NS.LevelRegistry.getByIndex(lvl.index + 1));
        if (winKicker) winKicker.textContent = hasNext ? "Objective Complete" : "All 5 Stages Complete!";
        if (winTitle) winTitle.textContent = "LEVEL COMPLETED";
        if (nextLevelBtn) {
          nextLevelBtn.disabled = !hasNext;
          nextLevelBtn.hidden = !hasNext;
        }
        if (winStars) winStars.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
        if (winScore) winScore.textContent = String(tel.score);
        if (winAccuracy) winAccuracy.textContent = Math.round((tel.accuracy || 0) * 100) + "%";
        if (winCombo) winCombo.textContent = String(engine.systems.progression.getRunSnapshot().maxCombo || 0);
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
        case "retry":
          if (typeof engine.retryCurrentLevel === "function") {
            engine.retryCurrentLevel();
          }
          break;
        case "next-level": {
          const cur = engine.getCurrentLevel();
          const nextIdx = cur ? cur.index + 1 : 2;
          const nextLvl = NS.LevelRegistry.getByIndex(nextIdx);
          if (nextLvl) {
            selectStagePreview(nextLvl.id);
            renderIntroInfo();
            engine.transition(GameState.LEVEL_INTRO, { levelId: nextLvl.id });
          } else {
            engine.transition(GameState.LEVEL_SELECT);
          }
          break;
        }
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

    if (hudMuteBtn) {
      hudMuteBtn.addEventListener("click", function () {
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

    // Global conveyor belt speed slider & preset buttons
    function applyGlobalSpeed(mult) {
      const next = engine.setGlobalSpeed(mult);
      if (globalSpeedRange) {
        globalSpeedRange.value = String(Math.round(next * 100));
      }
      if (globalSpeedValue) {
        globalSpeedValue.textContent = formatMult(next);
      }
      syncSpeedPresets(next);
      if (conveyorControls && !conveyorControls.hidden) {
        renderConveyorControls();
      }
      engine.renderFrame();
    }

    if (globalSpeedRange) {
      globalSpeedRange.addEventListener("input", function () {
        applyGlobalSpeed(Number(globalSpeedRange.value) / 100);
      });
    }

    speedPresetBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyGlobalSpeed(Number(btn.getAttribute("data-speed-preset")));
      });
    });

    if (resetRheostatsBtn) {
      resetRheostatsBtn.addEventListener("click", function () {
        if (typeof engine.resetRheostats === "function") {
          engine.resetRheostats();
        }
      });
    }

    const unsubscribeChange = typeof engine.subscribeChange === "function"
      ? engine.subscribeChange(function (reason) {
          syncTelemetryUI(reason);
          if (reason !== "strike" && reason !== "select" && reason !== "spawn" && reason !== "reroute" && reason !== "direction" && reason !== "collision" && conveyorControls && !conveyorControls.hidden) {
            renderConveyorControls();
          }
        })
      : function () {};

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
    syncTelemetryUI();

    return {
      syncState: syncState,
      syncSettingsUI: syncSettingsUI,
      syncTelemetryUI: syncTelemetryUI,
      renderConveyorControls: renderConveyorControls,
      handleAction: handleAction,
      destroy: function () {
        unsubscribe();
        unsubscribeChange();
      },
    };
  }

  NS.MenuUI = Object.freeze({
    create: createMenuUI,
  });
})(window);
