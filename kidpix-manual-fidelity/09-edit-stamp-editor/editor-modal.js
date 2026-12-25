// P5 — Modal UI + Edit Stamp toolbar control.
//
// Opens an overlay containing the canvas-backed pixel grid and a toolbar
// (palette / erase / mirror-H / mirror-V / rotate / clear / original / undo /
// save / close). On open: seed the grid from the picture stamp in the child's
// hand, edited or not; on save: file the grid under that stamp's key, put it
// back in their hand and redraw its button.
//
// Every control is a picture, because the children using it can't read yet. The
// words live in the tooltips.

(function (root) {
  if (!root.document) return; // jsdom-test-safe; nothing to wire in node

  var KP = root.KiddoPaint || (root.KiddoPaint = {});
  var SE = KP.StampEditor || (KP.StampEditor = {});
  var CELL_PX = 12;

  var state = null;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function activePalette() {
    try {
      var pal =
        KP.Colors &&
        KP.Colors.Current &&
        KP.Colors.Current.Palette;
      if (Array.isArray(pal) && pal.length) return pal.slice();
    } catch (e) {}
    return [
      "rgb(0,0,0)",
      "rgb(255,255,255)",
      "rgb(255,0,0)",
      "rgb(255,255,0)",
      "rgb(0,255,0)",
      "rgb(0,0,255)",
    ];
  }

  // Read a stamp drawing into the grid's rows of colors (null = see-through).
  function pixelsFrom(canvas) {
    var w = canvas.width;
    var h = canvas.height;
    var data = canvas.getContext("2d").getImageData(0, 0, w, h).data;
    var rows = [];
    for (var y = 0; y < h; y++) {
      rows[y] = [];
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        rows[y][x] =
          data[i + 3] < 128
            ? null
            : "rgb(" + data[i] + "," + data[i + 1] + "," + data[i + 2] + ")";
      }
    }
    return rows;
  }

  function paintGridToScreen() {
    var ctx = state.gridCtx;
    var g = state.grid;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, state.canvas.width, state.canvas.height);
    for (var y = 0; y < g.height; y++) {
      for (var x = 0; x < g.width; x++) {
        var c = g.pixels[y][x];
        if (c == null) continue;
        ctx.fillStyle = c;
        ctx.fillRect(x * CELL_PX, y * CELL_PX, CELL_PX, CELL_PX);
      }
    }
    // gridlines
    ctx.strokeStyle = "rgba(0,0,0,0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 0; i <= g.width; i++) {
      ctx.moveTo(i * CELL_PX + 0.5, 0);
      ctx.lineTo(i * CELL_PX + 0.5, g.height * CELL_PX);
    }
    for (var j = 0; j <= g.height; j++) {
      ctx.moveTo(0, j * CELL_PX + 0.5);
      ctx.lineTo(g.width * CELL_PX, j * CELL_PX + 0.5);
    }
    ctx.stroke();
  }

  function eventCell(ev) {
    var rect = state.canvas.getBoundingClientRect();
    var scaleX = state.canvas.width / rect.width;
    var scaleY = state.canvas.height / rect.height;
    var px = (ev.clientX - rect.left) * scaleX;
    var py = (ev.clientY - rect.top) * scaleY;
    return {
      x: clamp(Math.floor(px / CELL_PX), 0, state.grid.width - 1),
      y: clamp(Math.floor(py / CELL_PX), 0, state.grid.height - 1),
    };
  }

  function onPointerDown(ev) {
    ev.preventDefault();
    if (state.pointerId !== null) return; // a second finger or resting palm
    state.pointerId = ev.pointerId;
    state.canvas.setPointerCapture(ev.pointerId);
    state.grid.beginStroke();
    state.lastCell = eventCell(ev);
    state.grid.paint(state.lastCell.x, state.lastCell.y);
    paintGridToScreen();
  }

  function onPointerMove(ev) {
    if (ev.pointerId !== state.pointerId) return;
    ev.preventDefault();
    // Fill every square between the last position and this one, so a quick
    // scribble leaves a line rather than dots.
    var from = state.lastCell;
    var to = eventCell(ev);
    var steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
    for (var i = 1; i <= steps; i++) {
      state.grid.paint(
        Math.round(from.x + ((to.x - from.x) * i) / steps),
        Math.round(from.y + ((to.y - from.y) * i) / steps),
      );
    }
    state.lastCell = to;
    paintGridToScreen();
  }

  function onPointerUp(ev) {
    if (!state || ev.pointerId !== state.pointerId) return;
    state.pointerId = null;
    state.grid.endStroke();
  }

  function markActive(btnNode) {
    if (state.activeSwatch) state.activeSwatch.classList.remove("active");
    btnNode.classList.add("active");
    state.activeSwatch = btnNode;
  }

  // One undoable change to the whole grid.
  function change(edit) {
    state.grid.beginStroke();
    edit(state.grid);
    state.grid.endStroke();
    paintGridToScreen();
  }

  function build() {
    var doc = root.document;

    var overlay = doc.createElement("div");
    overlay.id = "stamp-editor-overlay";
    overlay.setAttribute("data-kpfid", "09-edit-stamp-editor");

    var modal = doc.createElement("div");
    modal.id = "stamp-editor-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-label", "Edit Stamp");

    var canvas = doc.createElement("canvas");
    canvas.width = state.grid.width * CELL_PX;
    canvas.height = state.grid.height * CELL_PX;
    modal.appendChild(canvas);

    var controls = doc.createElement("div");
    controls.className = "stamp-editor-controls";
    modal.appendChild(controls);

    function row(className) {
      var div = doc.createElement("div");
      div.className = className;
      controls.appendChild(div);
      return div;
    }

    function button(parent, label, title, onClick) {
      var b = doc.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.title = title;
      b.setAttribute("aria-label", title);
      b.addEventListener("click", function () {
        onClick(b);
      });
      parent.appendChild(b);
      return b;
    }

    var swatches = row("stamp-editor-swatches");
    var startSwatch = null;
    activePalette().forEach(function (color) {
      var sw = button(swatches, "", color, function () {
        state.grid.currentColor = color;
        state.grid.eraseMode = false;
        markActive(sw);
      });
      sw.style.background = color;
      if (!startSwatch || color === (KP.Current && KP.Current.color)) {
        startSwatch = sw;
      }
    });

    var tools = row("stamp-editor-tools");
    button(tools, "🧽", "Erase", function (b) {
      state.grid.eraseMode = true;
      markActive(b);
    });
    button(tools, "↔️", "Mirror horizontal", function () {
      change(SE.Transforms.mirrorH);
    });
    button(tools, "↕️", "Mirror vertical", function () {
      change(SE.Transforms.mirrorV);
    });
    button(tools, "🔄", "Rotate", function () {
      change(SE.Transforms.rotateCW);
    });
    button(tools, "🗑️", "Clear", function () {
      change(SE.Transforms.clear);
    });
    // Without this, a stamp a child scribbled over would be gone for good.
    var original = button(tools, "", "Put the first picture back", function () {
      change(function (grid) {
        grid.replacePixels(pixelsFrom(state.stamp.original));
      });
    });
    var face = doc.createElement("img");
    face.src = state.stamp.original.toDataURL();
    face.alt = "";
    original.appendChild(face);
    button(tools, "↩️", "Undo", function () {
      state.grid.undoLastStroke();
      paintGridToScreen();
    });

    var finish = row("stamp-editor-finish");
    button(finish, "✕", "Cancel", close).className = "stamp-editor-cancel";
    button(finish, "✓", "Save", save).className = "stamp-editor-save";

    overlay.appendChild(modal);

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    state.overlay = overlay;
    state.canvas = canvas;
    state.gridCtx = canvas.getContext("2d");
    startSwatch.click();
  }

  function open() {
    if (state) close();
    var stamp = KP.Sprite && KP.Sprite.selected;
    if (!stamp) return; // the stamp just tapped is still loading

    var grid = SE.Overrides.gridForKey(stamp.key, stamp.original.width);
    if (!SE.Overrides.has(stamp.key)) {
      grid.replacePixels(pixelsFrom(stamp.original));
    }
    state = {
      stamp: stamp,
      grid: grid,
      pointerId: null,
      lastCell: null,
      activeSwatch: null,
    };
    build();
    root.document.body.appendChild(state.overlay);
    paintGridToScreen();
  }

  function save() {
    var stamp = state.stamp;
    // An empty stamp would leave a blank button that stamps nothing, so a child
    // who wipes the grid gets the first picture back.
    var empty = state.grid.pixels.every(function (row) {
      return row.every(function (c) {
        return c == null;
      });
    });
    if (empty) state.grid.replacePixels(pixelsFrom(stamp.original));
    var untouched =
      JSON.stringify(state.grid.pixels) ===
      JSON.stringify(pixelsFrom(stamp.original));
    if (untouched) SE.Overrides.clear(stamp.key);
    else SE.Overrides.setFromGrid(stamp.key, state.grid);

    var picture = state.grid.toCanvas(state.grid.width).toDataURL();
    root.document
      .querySelectorAll("#genericsubmenu img[data-stamp-key]")
      .forEach(function (img) {
        if (img.dataset.stampKey !== stamp.key) return;
        img.className = "tool sprite";
        img.src = picture;
      });
    close();
    KP.Sprite.useSelected();
  }

  function close() {
    if (!state) return;
    state.overlay.remove();
    state = null;
  }

  SE.Modal = {
    open: open,
    close: close,
    _state: function () {
      return state;
    },
  };

  // Wire the Edit Stamp control. Inject a button into the sprites submenu the
  // first time the stamp tool is selected, and any time the submenu is rebuilt.
  function ensureEditStampButton() {
    var doc = root.document;
    var menu = doc.getElementById("genericsubmenu");
    if (!menu) return;
    if (doc.getElementById("editstamp")) return;
    var btn = doc.createElement("button");
    btn.id = "editstamp";
    btn.className = "tool";
    btn.title = "Edit Stamp";
    btn.textContent = "✏️";
    btn.addEventListener("click", open);
    menu.appendChild(btn);
  }

  function attach() {
    var doc = root.document;
    var stampBtn = doc.getElementById("stamp");
    if (stampBtn) {
      stampBtn.addEventListener("mousedown", function () {
        // Defer so init code that rebuilds the submenu runs first.
        setTimeout(function () {
          // Ctrl opens the sticker submenu instead, which has nothing to edit.
          if (doc.getElementById("stamp-search-container")) {
            ensureEditStampButton();
          }
        }, 0);
      });
    }
    // Also expose a manual hook in case other init paths show the submenu.
    SE.Modal.ensureEditStampButton = ensureEditStampButton;
  }

  if (root.document.readyState === "loading") {
    root.document.addEventListener("DOMContentLoaded", attach);
  } else {
    attach();
  }
})(typeof window !== "undefined" ? window : globalThis);
