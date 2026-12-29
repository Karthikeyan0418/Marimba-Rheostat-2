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

    return {
      unlock: unlock,
      playBarNote: playBarNote,
      setNodeHum: setNodeHum,
      playEvent: playEvent,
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
