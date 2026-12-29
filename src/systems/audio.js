(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Audio subsystem contract for marimba bar synthesis and ./assets/sounds/ playback.
   * AudioContext is intentionally not created until unlock() is called by a user gesture.
   */
  function createAudioSystem() {
    let muted = false;
    let unlocked = false;
    let volume = 0.8;

    function unlock() {
      // Placeholder: create/resume Web Audio AudioContext on first user gesture.
      unlocked = true;
      return unlocked;
    }

    function playBarNote(/* frequencyHz, velocity, damping */) {
      // Placeholder: play sampled or synthesized marimba tone.
    }

    function setNodeHum(/* nodeId, normalizedLevel */) {
      // Placeholder: modulate subtle electrical rheostat hum.
    }

    function playEvent(/* sfxId */) {
      // Placeholder: UI click, diverter clack, level complete chord, fail buzz.
    }

    function setVolume(value) {
      const n = Number(value);
      if (Number.isFinite(n)) {
        volume = Math.max(0, Math.min(1, n));
      }
      return volume;
    }

    return {
      unlock: unlock,
      playBarNote: playBarNote,
      setNodeHum: setNodeHum,
      playEvent: playEvent,
      setVolume: setVolume,
      getVolume: function () { return volume; },
      setMuted: function (value) { muted = Boolean(value); },
      toggleMute: function () { muted = !muted; return muted; },
      isMuted: function () { return muted; },
      isUnlocked: function () { return unlocked; },
    };
  }

  NS.AudioSystem = Object.freeze({
    create: createAudioSystem,
  });
})(window);
