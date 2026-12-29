(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  const GameState = Object.freeze({
    BOOT: "BOOT",
    VERIFICATION: "VERIFICATION",
    MENU: "MENU",
    LEVEL_SELECT: "LEVEL_SELECT",
    HOW_TO_PLAY: "HOW_TO_PLAY",
    SETTINGS: "SETTINGS",
    CREDITS: "CREDITS",
    LEVEL_INTRO: "LEVEL_INTRO",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
  });

  // Explicit transition allowlist for predictable flow control
  const ALLOWED_TRANSITIONS = Object.freeze({
    [GameState.BOOT]: Object.freeze([GameState.VERIFICATION, GameState.MENU]),
    [GameState.VERIFICATION]: Object.freeze([GameState.MENU, GameState.LEVEL_SELECT]),
    [GameState.MENU]: Object.freeze([
      GameState.LEVEL_SELECT,
      GameState.HOW_TO_PLAY,
      GameState.SETTINGS,
      GameState.CREDITS,
      GameState.LEVEL_INTRO,
      GameState.PLAYING,
    ]),
    [GameState.LEVEL_SELECT]: Object.freeze([GameState.MENU, GameState.LEVEL_INTRO]),
    [GameState.HOW_TO_PLAY]: Object.freeze([GameState.MENU]),
    [GameState.SETTINGS]: Object.freeze([GameState.MENU]),
    [GameState.CREDITS]: Object.freeze([GameState.MENU]),
    [GameState.LEVEL_INTRO]: Object.freeze([GameState.PLAYING, GameState.LEVEL_SELECT, GameState.MENU]),
    [GameState.PLAYING]: Object.freeze([GameState.PAUSED, GameState.LEVEL_COMPLETE, GameState.GAME_OVER, GameState.MENU]),
    [GameState.PAUSED]: Object.freeze([GameState.PLAYING, GameState.LEVEL_INTRO, GameState.LEVEL_SELECT, GameState.SETTINGS, GameState.MENU]),
    [GameState.LEVEL_COMPLETE]: Object.freeze([GameState.LEVEL_INTRO, GameState.LEVEL_SELECT, GameState.MENU]),
    [GameState.GAME_OVER]: Object.freeze([GameState.LEVEL_INTRO, GameState.LEVEL_SELECT, GameState.MENU]),
  });

  function createStateMachine(initialState) {
    let current = initialState || GameState.BOOT;
    let previous = null;
    const listeners = new Set();

    function canTransition(nextState) {
      const allowed = ALLOWED_TRANSITIONS[current];
      return Boolean(allowed && allowed.includes(nextState));
    }

    function transition(nextState, payload) {
      if (!canTransition(nextState)) {
        console.warn("[FSM] Blocked invalid transition:", current, "->", nextState);
        return false;
      }
      previous = current;
      current = nextState;
      const event = { from: previous, to: current, payload: payload || null };
      listeners.forEach(function (listener) {
        listener(event);
      });
      return true;
    }

    function subscribe(listener) {
      if (typeof listener !== "function") {
        return function () {};
      }
      listeners.add(listener);
      return function () {
        listeners.delete(listener);
      };
    }

    return {
      getCurrent: function () { return current; },
      getPrevious: function () { return previous; },
      canTransition: canTransition,
      transition: transition,
      subscribe: subscribe,
      isInteractiveGameplay: function () { return current === GameState.PLAYING; },
    };
  }

  NS.GameState = GameState;
  NS.ALLOWED_TRANSITIONS = ALLOWED_TRANSITIONS;
  NS.createStateMachine = createStateMachine;
})(window);
