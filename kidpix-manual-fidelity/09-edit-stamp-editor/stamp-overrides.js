// P4 — Per-session stamp override map + localStorage mirror.
//
// Owns KiddoPaint.Stamps.overrides, keyed by KiddoPaint.Sprite.keyFor(). The
// stamp submenu and SpritePlacer ask canvasFor() for the child's version before
// using the original sprite.
//
// Override entry shape:
//   { width, height, pixels: string|null [height][width] }

(function (root) {
  var KP = root.KiddoPaint || (root.KiddoPaint = {});
  var SE = KP.StampEditor || (KP.StampEditor = {});
  // v1 filed every edit under the Text tool's current letter by mistake.
  var STORAGE_KEY = "kidpix.stampEditor.overrides.v2";

  KP.Stamps = KP.Stamps || {};
  if (!KP.Stamps.overrides) KP.Stamps.overrides = {};

  var Overrides = (SE.Overrides = SE.Overrides || {});

  Overrides.has = function (key) {
    return Object.prototype.hasOwnProperty.call(KP.Stamps.overrides, key);
  };

  Overrides.get = function (key) {
    return KP.Stamps.overrides[key] || null;
  };

  Overrides.setFromGrid = function (key, grid) {
    if (!key) return;
    KP.Stamps.overrides[key] = {
      width: grid.width,
      height: grid.height,
      pixels: grid.snapshot(),
    };
    Overrides.persist();
  };

  Overrides.clear = function (key) {
    delete KP.Stamps.overrides[key];
    Overrides.persist();
  };

  Overrides.persist = function () {
    try {
      if (!root.localStorage) return;
      root.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(KP.Stamps.overrides),
      );
    } catch (e) {
      // quota / disabled storage: in-memory map is the source of truth.
    }
  };

  Overrides.load = function () {
    try {
      if (!root.localStorage) return;
      var raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        for (var k in parsed) {
          if (Object.prototype.hasOwnProperty.call(parsed, k)) {
            KP.Stamps.overrides[k] = parsed[k];
          }
        }
      }
    } catch (e) {
      // ignore — corrupt entry just means "no overrides yet".
    }
  };

  // The edited stamp at its own size, or null if this stamp was never edited.
  Overrides.canvasFor = function (key) {
    if (!Overrides.has(key)) return null;
    var grid = Overrides.gridForKey(key);
    return grid.toCanvas(grid.width);
  };

  // Build a grid pre-loaded with the existing override for `key`, or an
  // empty grid if there isn't one.
  Overrides.gridForKey = function (key, defaultSize) {
    var size = defaultSize || 32;
    var ov = Overrides.get(key);
    var grid = SE.createGrid(
      ov ? ov.width : size,
      ov ? ov.height : size,
    );
    if (ov) grid.replacePixels(JSON.parse(JSON.stringify(ov.pixels)));
    return grid;
  };

  Overrides._STORAGE_KEY = STORAGE_KEY;

  Overrides.load();
})(typeof window !== "undefined" ? window : globalThis);
