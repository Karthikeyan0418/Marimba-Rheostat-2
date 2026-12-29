(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Lightweight Web Audio marimba pitch & rheostat feedback synthesizer.
   * Zero external assets required; gracefully no-ops when AudioContext is unavailable.
   */
  function createAudioSystem() {
    let muted = false;
    let unlocked = false;
    let volume = 0.8;
    let audioCtx = null;

    function ensureContext() {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) {
        return null;
      }
      if (!audioCtx) {
        try {
          audioCtx = new Ctx();
        } catch (err) {
          return null;
        }
      }
      if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
        audioCtx.resume().catch(function () {});
      }
      return audioCtx;
    }

    function unlock() {
      unlocked = true;
      ensureContext();
      return unlocked;
    }

    function playBarNote(frequencyHz, velocity, damping) {
      if (muted || volume <= 0) {
        return;
      }
      const ctx = ensureContext();
      if (!ctx) {
        return;
      }
      const now = ctx.currentTime;
      const baseHz = Math.max(80, Math.min(2200, frequencyHz || 261.63));
      const gainLevel = Math.max(0.05, Math.min(1, velocity || 0.7)) * volume * 0.28;
      const decaySec = Math.max(0.22, 0.95 - (damping || 0) * 0.55);

      try {
        // Warm wooden marimba fundamental (sine)
        const fund = ctx.createOscillator();
        const fundGain = ctx.createGain();
        fund.type = "sine";
        fund.frequency.setValueAtTime(baseHz, now);
        fundGain.gain.setValueAtTime(0.0001, now);
        fundGain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.008);
        fundGain.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);
        fund.connect(fundGain);
        fundGain.connect(ctx.destination);
        fund.start(now);
        fund.stop(now + decaySec + 0.04);

        // Classic marimba 4th harmonic wooden overtone (brief chime)
        const over = ctx.createOscillator();
        const overGain = ctx.createGain();
        over.type = "triangle";
        over.frequency.setValueAtTime(baseHz * 3.98, now);
        overGain.gain.setValueAtTime(0.0001, now);
        overGain.gain.exponentialRampToValueAtTime(gainLevel * 0.28, now + 0.004);
        overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        over.connect(overGain);
        overGain.connect(ctx.destination);
        over.start(now);
        over.stop(now + 0.18);
      } catch (err) {
        // Ignore transient audio scheduling issues
      }
    }

    function setNodeHum(/* nodeId, normalizedLevel */) {
      // Reserved for continuous ambient coil hum in a later audio polish pass.
    }

    function playEvent(sfxId, pitchHint) {
      if (muted || volume <= 0) {
        return;
      }
      const ctx = ensureContext();
      if (!ctx) {
        return;
      }
      const now = ctx.currentTime;
      try {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = sfxId === "node_hit" ? "sine" : "triangle";

        let freq = 520;
        let dur = 0.065;
        let amp = volume * 0.09;

        if (sfxId === "tune_tick") {
          freq = 320 + Math.max(0, Math.min(1, pitchHint || 0.5)) * 420;
          dur = 0.045;
          amp = volume * 0.06;
        } else if (sfxId === "node_hit") {
          freq = 440 + (pitchHint || 0) * 35;
          dur = 0.08;
          amp = volume * 0.07;
        } else if (sfxId === "switch") {
          freq = 660;
          dur = 0.075;
          amp = volume * 0.09;
        } else if (sfxId === "conveyor_speed") {
          freq = 220 + Math.max(0.25, Math.min(2.5, pitchHint || 1)) * 90;
          dur = 0.055;
          amp = volume * 0.05;
        } else if (sfxId === "dampener_warn") {
          osc.type = "triangle";
          freq = 520;
          dur = 0.14;
          amp = volume * 0.1;
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(390, now + dur);
        } else if (sfxId === "dampener_active") {
          osc.type = "sine";
          freq = 310;
          dur = 0.24;
          amp = volume * 0.13;
          osc.frequency.setValueAtTime(310, now);
          osc.frequency.exponentialRampToValueAtTime(140, now + dur);
        } else if (sfxId === "level_complete") {
          const notes = [523.25, 659.25, 783.99, 1046.5];
          notes.forEach(function (hz, idx) {
            playBarNote(hz, 0.75, 0.1 + idx * 0.05);
          });
          return;
        } else if (sfxId === "collision") {
          osc.type = "sawtooth";
          freq = 175;
          dur = 0.19;
          amp = volume * 0.16;
          osc.frequency.setValueAtTime(175, now);
          osc.frequency.exponentialRampToValueAtTime(68, now + dur);
        }

        if (sfxId !== "collision" && sfxId !== "dampener_warn" && sfxId !== "dampener_active") {
          osc.frequency.setValueAtTime(freq, now);
        }
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(amp, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (err) {
        // Safe fallback
      }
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
