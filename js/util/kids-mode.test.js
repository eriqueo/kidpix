import { describe, it, expect, beforeEach, vi } from "vitest";

// Initialise the global KiddoPaint namespace before the module under test loads.
if (!global.window.KiddoPaint) {
  global.window.KiddoPaint = {};
}
global.window.KiddoPaint.Settings = {
  _kbEnabled: false,
  isKeyboardShortcutsEnabled: function () {
    return this._kbEnabled;
  },
};

// Provide a minimal mutable localStorage backed by an in-memory map. jsdom's
// builtin works too but this gives us deterministic isolation between cases.
const _store = {};
const fakeLocalStorage = {
  getItem: vi.fn((k) => (k in _store ? _store[k] : null)),
  setItem: vi.fn((k, v) => {
    _store[k] = String(v);
  }),
  removeItem: vi.fn((k) => {
    delete _store[k];
  }),
  clear: vi.fn(() => {
    for (const k of Object.keys(_store)) delete _store[k];
  }),
};
Object.defineProperty(global, "localStorage", {
  value: fakeLocalStorage,
  configurable: true,
});
Object.defineProperty(global.window, "localStorage", {
  value: fakeLocalStorage,
  configurable: true,
});

// IMPORTANT: import the module AFTER the globals above are in place. The module
// auto-runs init() because document is already "complete" under jsdom.
await import("./kids-mode.js");

const KidsMode = global.window.KiddoPaint.KidsMode;

describe("KiddoPaint.KidsMode", () => {
  beforeEach(() => {
    // Reset DOM + storage + module state between cases.
    document.body.className = "";
    fakeLocalStorage.clear();
    fakeLocalStorage.getItem.mockClear();
    fakeLocalStorage.setItem.mockClear();
    KidsMode._enabled = false;
    // Preserve the wrapped isKeyboardShortcutsEnabled — that wrap is one-shot
    // and is what the override test exercises.
  });

  it("exposes the public surface", () => {
    expect(typeof KidsMode.enable).toBe("function");
    expect(typeof KidsMode.disable).toBe("function");
    expect(typeof KidsMode.toggle).toBe("function");
    expect(typeof KidsMode.isEnabled).toBe("function");
    expect(typeof KidsMode.init).toBe("function");
  });

  it("enable() adds the kids-mode class and persists to localStorage", () => {
    KidsMode.enable();
    expect(document.body.classList.contains("kids-mode")).toBe(true);
    expect(KidsMode.isEnabled()).toBe(true);
    expect(localStorage.getItem("kiddopaint.settings.kidsMode")).toBe("true");
  });

  it("disable() removes the class and persists 'false'", () => {
    KidsMode.enable();
    KidsMode.disable();
    expect(document.body.classList.contains("kids-mode")).toBe(false);
    expect(KidsMode.isEnabled()).toBe(false);
    expect(localStorage.getItem("kiddopaint.settings.kidsMode")).toBe("false");
  });

  it("toggle() flips the state", () => {
    KidsMode.disable();
    KidsMode.toggle();
    expect(KidsMode.isEnabled()).toBe(true);
    KidsMode.toggle();
    expect(KidsMode.isEnabled()).toBe(false);
  });

  it("init() restores enabled=true from localStorage (simulated reload)", () => {
    // Simulate a previous session that enabled kids mode.
    localStorage.setItem("kiddopaint.settings.kidsMode", "true");
    KidsMode._enabled = false;
    document.body.classList.remove("kids-mode");

    KidsMode.init();

    expect(KidsMode.isEnabled()).toBe(true);
    expect(document.body.classList.contains("kids-mode")).toBe(true);
  });

  it("init() restores enabled=false from localStorage (simulated reload)", () => {
    localStorage.setItem("kiddopaint.settings.kidsMode", "false");
    KidsMode._enabled = true;
    document.body.classList.add("kids-mode");

    KidsMode.init();

    expect(KidsMode.isEnabled()).toBe(false);
    expect(document.body.classList.contains("kids-mode")).toBe(false);
  });

  it("forces KiddoPaint.Settings.isKeyboardShortcutsEnabled() to false while enabled", () => {
    // The underlying setting is 'true' — kids mode should override.
    global.window.KiddoPaint.Settings._kbEnabled = true;

    KidsMode.disable();
    expect(
      global.window.KiddoPaint.Settings.isKeyboardShortcutsEnabled(),
    ).toBe(true);

    KidsMode.enable();
    expect(
      global.window.KiddoPaint.Settings.isKeyboardShortcutsEnabled(),
    ).toBe(false);

    KidsMode.disable();
    expect(
      global.window.KiddoPaint.Settings.isKeyboardShortcutsEnabled(),
    ).toBe(true);
  });
});
