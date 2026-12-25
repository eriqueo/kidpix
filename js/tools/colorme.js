/**
 * ColorMe — coloring-book paint-bucket tool.
 *
 * A coloring page is loaded straight onto the MAIN canvas (exactly like the
 * "Open File" image import does), so it is a real, persistent part of the drawing:
 * it survives the mouse leaving the canvas, survives reloads (main is saved to
 * localStorage), can be drawn on with any other tool, and is undoable. The
 * paint-bucket then flood-fills regions directly on main, bounded by the page's
 * dark line art.
 *
 * (Earlier this loaded onto the transient bnimCanvas scratch layer, which the
 * canvas mouseleave handler wipes — that's why the page kept disappearing.)
 *
 * The flood-fill primitive lives in core/colorme/flood-fill.ts and is wired
 * onto KiddoPaint.ColorMe by src/colorme-init.ts before this tool is used.
 */
KiddoPaint.Tools.Toolbox.ColorMe = function () {
  // Session-only per-page working snapshots. Each coloring page remembers the
  // colored-in canvas while the app stays open, so switching between pages (and
  // coming back) never loses in-progress work — pages behave like separate
  // sheets, not one shared canvas. Keyed by the page object itself (a Map), which
  // is stable for the session and sidesteps filename/title collisions between
  // uploads. Snapshots are intentionally NOT persisted across reloads; the single
  // "current drawing" already survives via Display's localStorage save.
  var working = new Map();
  var pageRequest = 0;

  // Capture whatever is on main right now as the snapshot for `page`.
  function snapshotPage(page) {
    var display = KiddoPaint.Display;
    var snap = document.createElement("canvas");
    snap.width = display.main_canvas.width;
    snap.height = display.main_canvas.height;
    snap.getContext("2d").drawImage(display.main_canvas, 0, 0);
    working.set(page, snap);
  }

  // Black or white paint would swallow the outlines or do nothing on white paper, so a
  // page starts with the first bright color of the palette instead.
  function pickCheerfulColor() {
    function range(color) {
      var c = color2json(color);
      return { min: Math.min(c.r, c.g, c.b), max: Math.max(c.r, c.g, c.b) };
    }
    var now = range(KiddoPaint.Current.color);
    if (now.max > 80 && now.min < 240) return;
    var bright = KiddoPaint.Colors.currentPalette().find(function (color) {
      var c = range(color);
      return c.max >= 200 && c.max - c.min >= 120;
    });
    KiddoPaint.Colors.select(bright || "rgb(255, 0, 0)");
  }

  // Another picture is about to cover the page: keep its coloring for a return visit.
  this.leavePage = function () {
    if (KiddoPaint.ColorMe.currentPage) snapshotPage(KiddoPaint.ColorMe.currentPage);
    KiddoPaint.ColorMe.currentPage = null;
  };

  // The canvas was cleared, so what comes next is not this page. Choosing it again
  // starts it fresh, and saving must not replace its saved coloring.
  this.discardPage = function () {
    working.delete(KiddoPaint.ColorMe.currentPage);
    KiddoPaint.ColorMe.currentPage = null;
  };

  function showing(page) {
    KiddoPaint.ColorMe.currentPage = page;
    pickCheerfulColor();
  }

  // Load a coloring page onto the main canvas. First visit composites the page's
  // original art (white paper + line art, letterbox-centered); a return visit
  // restores the page's saved snapshot so its coloring is preserved. Either way
  // it is a single undoable action that then persists — mirrors
  // KiddoPaint.ImageImport._placeOnMain so ColorMe pages behave like an opened
  // picture.
  this.loadPage = function (pageMeta, onLoaded) {
    var request = ++pageRequest;
    var display = KiddoPaint.Display;
    var cw = display.main_canvas.width;
    var ch = display.main_canvas.height;

    // A running eraser effect puts its picture back first, so that is what we keep.
    display.cancelEffect();

    var prev = KiddoPaint.ColorMe.currentPage;
    // Pressing the tile of the page already on the canvas must not wipe its coloring.
    if (prev === pageMeta) {
      if (onLoaded) onLoaded();
      return;
    }

    // Preserve the coloring on the page we're leaving before we overwrite main.
    if (prev) snapshotPage(prev);

    var saved = working.get(pageMeta);
    if (saved) {
      // Return visit: restore the in-progress coloring for this page.
      if (display.saveUndo()) {
        display.main_context.clearRect(0, 0, cw, ch);
        display.main_context.drawImage(saved, 0, 0);
        if (display.clearTmp) display.clearTmp();
        if (display.saveToLocalStorage) display.saveToLocalStorage();
      }
      showing(pageMeta);
      if (onLoaded) onLoaded();
      return;
    }

    // First visit: composite the original page art.
    var img = new Image();
    img.onload = function () {
      if (request !== pageRequest) return;
      // Fit-letterbox onto an opaque white page.
      var scale = Math.min(cw / img.width, ch / img.height);
      var dw = Math.round(img.width * scale);
      var dh = Math.round(img.height * scale);
      var dx = Math.round((cw - dw) / 2);
      var dy = Math.round((ch - dh) / 2);

      var staging = document.createElement("canvas");
      staging.width = cw;
      staging.height = ch;
      var sctx = staging.getContext("2d");
      // Nearest-neighbor so the black line art stays crisp (no gray anti-alias
      // edges, which would weaken the flood-fill boundaries).
      sctx.imageSmoothingEnabled = false;
      sctx.fillStyle = "#ffffff";
      sctx.fillRect(0, 0, cw, ch);
      sctx.drawImage(img, dx, dy, dw, dh);

      // Single undoable action: snapshot pre-load main, then composite the page.
      display.cancelEffect();
      if (display.saveUndo()) {
        display.main_context.drawImage(staging, 0, 0);
        if (display.clearTmp) display.clearTmp();
        if (display.saveToLocalStorage) display.saveToLocalStorage();
      }

      showing(pageMeta);
      if (onLoaded) onLoaded();
    };
    img.src = pageMeta.url;
  };

  // Fill at the tap, or, when it landed on an outline or in the few gray pixels along
  // one, the nearest real area: a small finger can't aim between lines.
  function fillNear(data, w, h, x, y, color) {
    var here = (y * w + x) * 4;
    var already =
      data[here] === color.r &&
      data[here + 1] === color.g &&
      data[here + 2] === color.b;
    if (already) return null;
    var speck = null;
    for (var reach = 0; reach <= 16; reach += 4) {
      for (var turn = 0; turn < (reach ? 8 : 1); turn++) {
        var work = new Uint8ClampedArray(data);
        var filled = KiddoPaint.ColorMe.floodFill(
          work,
          w,
          h,
          x + Math.round(reach * Math.cos((turn * Math.PI) / 4)),
          y + Math.round(reach * Math.sin((turn * Math.PI) / 4)),
          color,
        );
        if (filled && filled.touched >= 50) return work;
        if (filled && !speck) speck = work;
      }
    }
    return speck;
  }

  // Paint-bucket: flood-fill the region under the cursor on the main canvas,
  // bounded by the page's dark lines (which live on main itself now).
  this.mousedown = function (ev) {
    var w = KiddoPaint.Display.main_canvas.width;
    var h = KiddoPaint.Display.main_canvas.height;
    var x = ev._x;
    var y = ev._y;

    KiddoPaint.Sounds.paintcan();

    var color = color2json(KiddoPaint.Current.color);
    var fillColor = KiddoPaint.ColorMe.keepLinesVisible({
      r: color.r,
      g: color.g,
      b: color.b,
      a: color.a == null ? 255 : color.a,
    });

    // Snapshot main, fill a working copy, then write back only the pixels that
    // changed (so unchanged regions stay untouched in the tmp->main composite).
    var before = KiddoPaint.Display.main_context.getImageData(0, 0, w, h);
    var bd = before.data;
    var cd = fillNear(bd, w, h, x, y, fillColor);
    if (!cd) return; // nothing to paint here — no-op

    var out = new ImageData(w, h);
    var od = out.data;
    for (var i = 0; i < cd.length; i += 4) {
      if (
        cd[i] !== bd[i] ||
        cd[i + 1] !== bd[i + 1] ||
        cd[i + 2] !== bd[i + 2] ||
        cd[i + 3] !== bd[i + 3]
      ) {
        od[i] = cd[i];
        od[i + 1] = cd[i + 1];
        od[i + 2] = cd[i + 2];
        od[i + 3] = cd[i + 3];
      }
    }

    // Stage the diff on tmp, then composite onto main via the standard saveMain
    // pipeline (handles the undo snapshot + persistence like every other tool).
    KiddoPaint.Display.context.clearRect(0, 0, w, h);
    KiddoPaint.Display.context.putImageData(out, 0, 0);
    KiddoPaint.Display.saveMain();
  };

  this.mousemove = function () {};
  this.mouseup = function () {};
};
KiddoPaint.Tools.ColorMe = new KiddoPaint.Tools.Toolbox.ColorMe();
