(function (global) {
  "use strict";

  const NS = (global.MarimbaRheostat = global.MarimbaRheostat || {});

  /**
   * Normalized pointer, touch, and keyboard input controller.
   * Translates client coordinates into logical 960 x 540 canvas coordinates
   * and emits high-level commands without mutating entities directly.
   */
  function createInputSystem(canvas, logicalWidth, logicalHeight, handlers) {
    const callbacks = handlers || {};
    let mounted = false;
    let activePointerId = null;
    const pointer = { x: 0, y: 0, down: false };

    function toLogicalPoint(event) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width > 0 ? logicalWidth / rect.width : 1;
      const scaleY = rect.height > 0 ? logicalHeight / rect.height : 1;
      return {
        x: (event.clientX - rect.left) * scaleX,
        y: (event.clientY - rect.top) * scaleY,
      };
    }

    function onPointerDown(event) {
      const pt = toLogicalPoint(event);
      pointer.x = pt.x;
      pointer.y = pt.y;
      pointer.down = true;
      activePointerId = event.pointerId;
      if (typeof canvas.setPointerCapture === "function" && event.pointerId !== undefined) {
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch (err) {
          // Ignore if synthetic event has no active pointer
        }
      }
      if (callbacks.onCommand) {
        callbacks.onCommand({ type: "POINTER_DOWN", x: pt.x, y: pt.y, pointerId: event.pointerId });
      }
    }

    function onPointerMove(event) {
      const pt = toLogicalPoint(event);
      pointer.x = pt.x;
      pointer.y = pt.y;
      if (callbacks.onCommand) {
        callbacks.onCommand({
          type: pointer.down && event.pointerId === activePointerId ? "POINTER_DRAG" : "POINTER_MOVE",
          x: pt.x,
          y: pt.y,
          pointerId: event.pointerId,
        });
      }
    }

    function onPointerUp(event) {
      if (event.pointerId !== activePointerId) {
        return;
      }
      const pt = toLogicalPoint(event);
      pointer.x = pt.x;
      pointer.y = pt.y;
      pointer.down = false;
      activePointerId = null;
      if (callbacks.onCommand) {
        callbacks.onCommand({ type: "POINTER_UP", x: pt.x, y: pt.y, pointerId: event.pointerId });
      }
    }

    function onKeyDown(event) {
      if (!callbacks.onCommand) {
        return;
      }
      const key = event.key;
      if (key === " " || key === "p" || key === "P" || key === "Escape") {
        callbacks.onCommand({ type: "TOGGLE_PAUSE", key: key });
      } else if (key === "Tab") {
        if (typeof event.preventDefault === "function") {
          event.preventDefault();
        }
        callbacks.onCommand({ type: "CYCLE_OR_TOGGLE", direction: event.shiftKey ? -1 : 1 });
      } else if (key === "m" || key === "M") {
        callbacks.onCommand({ type: "TOGGLE_MUTE" });
      } else if (key === "r" || key === "R") {
        callbacks.onCommand({ type: "RESTART_LEVEL" });
      } else if (key >= "1" && key <= "9") {
        callbacks.onCommand({ type: "SELECT_NODE_KEY", key: key });
      } else if (key === "ArrowUp" || key === "w" || key === "W") {
        callbacks.onCommand({ type: "ADJUST_NODE", delta: event.shiftKey ? 0.02 : 0.05 });
      } else if (key === "ArrowDown" || key === "s" || key === "S") {
        callbacks.onCommand({ type: "ADJUST_NODE", delta: event.shiftKey ? -0.02 : -0.05 });
      } else if (key === "ArrowLeft" || key === "ArrowRight" || key === "a" || key === "A" || key === "d" || key === "D") {
        callbacks.onCommand({
          type: "CYCLE_OR_TOGGLE",
          direction: key === "ArrowLeft" || key === "a" || key === "A" ? -1 : 1,
        });
      }
    }

    function onWheel(event) {
      if (!callbacks.onCommand) {
        return;
      }
      const pt = toLogicalPoint(event);
      const delta = event.deltaY < 0 ? 0.05 : -0.05;
      callbacks.onCommand({ type: "POINTER_WHEEL", x: pt.x, y: pt.y, delta: delta });
      if (typeof event.preventDefault === "function") {
        event.preventDefault();
      }
    }

    function mount() {
      if (mounted || !canvas) {
        return;
      }
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointercancel", onPointerUp);
      canvas.addEventListener("wheel", onWheel, { passive: false });
      global.addEventListener("keydown", onKeyDown);
      mounted = true;
    }

    function unmount() {
      if (!mounted || !canvas) {
        return;
      }
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      global.removeEventListener("keydown", onKeyDown);
      mounted = false;
    }

    return {
      mount: mount,
      unmount: unmount,
      getPointer: function () { return { x: pointer.x, y: pointer.y, down: pointer.down }; },
      isMounted: function () { return mounted; },
    };
  }

  NS.InputSystem = Object.freeze({
    create: createInputSystem,
  });
})(window);
