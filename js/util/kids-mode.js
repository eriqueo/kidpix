/**
 * KiddoPaint.KidsMode
 *
 * "Small Kids Mode" — a kid-proof lockdown that hides the tool-options
 * submenu, the top frame chrome (titlebar / statusbar), and the secondary
 * navigation chrome (palette switcher, github links, frame toggle).
 *
 * Activation:
 *   - URL query: ?kidsMode=1  (forces on for this load; persists)
 *   - URL query: ?kidsMode=0  (forces off for this load; persists)
 *   - localStorage key "kiddopaint.settings.kidsMode" === "true"
 *
 * Escape hatch:
 *   - 4-finger touch held for ~3 seconds toggles the mode.
 *   - From the JS console: KiddoPaint.KidsMode.disable() or .toggle().
 *
 * Side effect: while enabled, KiddoPaint.Settings.isKeyboardShortcutsEnabled()
 * returns false unconditionally, so single-key shortcuts (n/c/r/s/v/...) cannot
 * change the current tool or palette state.
 */

(function () {
  if (typeof window === "undefined" || !window.KiddoPaint) return;

  var STORAGE_KEY = "kiddopaint.settings.kidsMode";
  var BODY_CLASS = "kids-mode";
  var ESCAPE_TOUCH_COUNT = 4;
  var ESCAPE_HOLD_MS = 3000;

  KiddoPaint.KidsMode = {
    _enabled: false,
    _origIsKbEnabled: null,
    _escapeInstalled: false,

    isEnabled: function () {
      return this._enabled;
    },

    enable: function () {
      this._enabled = true;
      if (typeof document !== "undefined" && document.body) {
        document.body.classList.add(BODY_CLASS);
      }
      try {
        localStorage.setItem(STORAGE_KEY, "true");
      } catch (e) {
        // localStorage unavailable (private mode, etc.) — runtime state still holds.
      }
    },

    disable: function () {
      this._enabled = false;
      if (typeof document !== "undefined" && document.body) {
        document.body.classList.remove(BODY_CLASS);
      }
      try {
        localStorage.setItem(STORAGE_KEY, "false");
      } catch (e) {}
    },

    toggle: function () {
      if (this._enabled) this.disable();
      else this.enable();
    },

    /**
     * Resolve the desired initial state.
     *  - ?kidsMode=1 / =0 wins and is persisted.
     *  - Otherwise read localStorage.
     */
    _resolveInitialState: function () {
      var qp = null;
      try {
        qp = new URL(window.location.href).searchParams.get("kidsMode");
      } catch (e) {
        qp = null;
      }
      if (qp === "1" || qp === "true") return true;
      if (qp === "0" || qp === "false") return false;
      var stored = null;
      try {
        stored = localStorage.getItem(STORAGE_KEY);
      } catch (e) {}
      return stored === "true";
    },

    /**
     * Wrap KiddoPaint.Settings.isKeyboardShortcutsEnabled so that single-key
     * shortcuts are forcibly disabled while kids mode is on. Modifier keys
     * (Shift, Cmd, Alt, Ctrl) are untouched — they don't go through this gate.
     */
    _wrapKeyboardShortcuts: function () {
      if (!KiddoPaint.Settings || this._origIsKbEnabled) return;
      var self = this;
      this._origIsKbEnabled =
        KiddoPaint.Settings.isKeyboardShortcutsEnabled.bind(
          KiddoPaint.Settings,
        );
      KiddoPaint.Settings.isKeyboardShortcutsEnabled = function () {
        if (self._enabled) return false;
        return self._origIsKbEnabled();
      };
    },

    _installEscapeHatch: function () {
      if (this._escapeInstalled || typeof document === "undefined") return;
      this._escapeInstalled = true;
      var self = this;
      var timer = null;
      var clear = function () {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      };
      document.addEventListener(
        "touchstart",
        function (e) {
          if (e.touches && e.touches.length >= ESCAPE_TOUCH_COUNT) {
            clear();
            timer = setTimeout(function () {
              self.toggle();
              timer = null;
            }, ESCAPE_HOLD_MS);
          }
        },
        true,
      );
      document.addEventListener("touchend", clear, true);
      document.addEventListener("touchcancel", clear, true);
    },

    init: function () {
      this._wrapKeyboardShortcuts();
      var want = this._resolveInitialState();
      if (want) this.enable();
      else this.disable();
      this._installEscapeHatch();
    },
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        KiddoPaint.KidsMode.init();
      });
    } else {
      KiddoPaint.KidsMode.init();
    }
  }
})();
