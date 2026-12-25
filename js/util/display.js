import splashUrl from "../../src/art/splash.png?inline";

KiddoPaint.Display.undoData = [];
KiddoPaint.Display.redoData = [];
KiddoPaint.Display.undoOn = true;
KiddoPaint.Display.allowClearTmp = true;

// Undo/redo history lives in memory only as ImageData snapshots (cheap getImageData,
// no per-stroke PNG encode). It is intentionally NOT persisted across reloads (WS3
// variant ii): only the *current drawing* is restored, via the "kiddopaint" key below.
// Cap kept modest because each ImageData is uncompressed (~3.4MB for 1300x650), unlike
// the old PNG data-URLs; this bounds memory on iPad.
KiddoPaint.Display.MAX_UNDO = 20;

// --- Debounced current-drawing persistence ---------------------------------------
// Encoding the canvas to a data URL + localStorage write is megabytes of synchronous
// main-thread work; doing it on every stroke was the primary lag source. Coalesce rapid
// strokes into a single trailing write, and flush on tab close/background (see init) so
// nothing is lost.
KiddoPaint.Display._persistTimer = null;
KiddoPaint.Display._persistDirty = false;
KiddoPaint.Display.restoringDrawing = false;
KiddoPaint.Display._persistDelayMs = 500;

KiddoPaint.Display._writeCurrentDrawing = function () {
  if (typeof Storage == "undefined") return false;
  try {
    localStorage.setItem(
      "kiddopaint",
      KiddoPaint.Display.main_canvas.toDataURL(),
    );
  } catch (e) {
    // Quota fallback: re-encode smaller as JPEG.
    try {
      localStorage.setItem(
        "kiddopaint",
        KiddoPaint.Display.main_canvas.toDataURL("image/jpeg", 0.87),
      );
    } catch (e2) {
      console.log(e2);
      return false;
    }
  }
  return true;
};

// Force any pending debounced save to happen now (used on pagehide/visibilitychange).
KiddoPaint.Display.flushPersist = function () {
  // Mid-explosion frames are not a drawing. The picture from before the effect was
  // saved when it began; leave that in place until the effect ends.
  if (KiddoPaint.Display.effect) return false;
  if (KiddoPaint.Display._persistTimer !== null) {
    clearTimeout(KiddoPaint.Display._persistTimer);
    KiddoPaint.Display._persistTimer = null;
  }
  if (!KiddoPaint.Display._persistDirty) return true;
  // Whole-canvas effects clear main temporarily while their preview is on tmp.
  if (KiddoPaint.Tools.WholeCanvasEffect?.isDown) return false;
  if (!KiddoPaint.Display._writeCurrentDrawing()) return false;
  KiddoPaint.Display._persistDirty = false;
  if (KiddoPaint.ColorMe) KiddoPaint.ColorMe.rememberPage();
  if (KiddoPaint.Display.onDrawingSaved) KiddoPaint.Display.onDrawingSaved();
  return true;
};

KiddoPaint.Display.clearAll = function () {
  // clearing anim is resp of callers
  KiddoPaint.Display.saveUndo();
  if (KiddoPaint.ColorMe) KiddoPaint.Tools.ColorMe.discardPage();
  KiddoPaint.Display.clearPreview();
  KiddoPaint.Display.clearTmp();
  KiddoPaint.Display.clearMain();
  KiddoPaint.Display.saveToLocalStorage();
  KiddoPaint.Display.flushPersist();
};

KiddoPaint.Display.clearMain = function () {
  KiddoPaint.Display.main_context.clearRect(
    0,
    0,
    KiddoPaint.Display.main_canvas.width,
    KiddoPaint.Display.main_canvas.height,
  );
};

KiddoPaint.Display.clearTmp = function () {
  if (KiddoPaint.Display.allowClearTmp) {
    KiddoPaint.Display.context.clearRect(
      0,
      0,
      KiddoPaint.Display.canvas.width,
      KiddoPaint.Display.canvas.height,
    );
  }
};

KiddoPaint.Display.clearPreview = function () {
  KiddoPaint.Display.previewContext.clearRect(
    0,
    0,
    KiddoPaint.Display.canvas.width,
    KiddoPaint.Display.canvas.height,
  );
};

KiddoPaint.Display.clearAnim = function () {
  KiddoPaint.Display.animContext.clearRect(
    0,
    0,
    KiddoPaint.Display.canvas.width,
    KiddoPaint.Display.canvas.height,
  );
};

KiddoPaint.Display.clearBnim = function () {
  KiddoPaint.Display.bnimContext.clearRect(
    0,
    0,
    KiddoPaint.Display.canvas.width,
    KiddoPaint.Display.canvas.height,
  );
};

KiddoPaint.Display.clearBeforeSaveMain = function () {
  if (KiddoPaint.Display.saveUndo()) {
    KiddoPaint.Display.clearMain();
    KiddoPaint.Display.main_context.drawImage(KiddoPaint.Display.canvas, 0, 0);
    KiddoPaint.Display.clearTmp();
    KiddoPaint.Display.saveToLocalStorage();
  }
};

KiddoPaint.Display.saveMainGco = function (op) {
  if (KiddoPaint.Display.saveUndo()) {
    const prevGco = KiddoPaint.Display.main_context.globalCompositeOperation;
    KiddoPaint.Display.main_context.globalCompositeOperation = op;
    KiddoPaint.Display.main_context.drawImage(KiddoPaint.Display.canvas, 0, 0);
    KiddoPaint.Display.main_context.globalCompositeOperation = prevGco;
    KiddoPaint.Display.clearTmp();
    KiddoPaint.Display.saveToLocalStorage();
  }
};

KiddoPaint.Display.saveMainGcoSkipUndo = function (op) {
  const prevGco = KiddoPaint.Display.main_context.globalCompositeOperation;
  KiddoPaint.Display.main_context.globalCompositeOperation = op;
  KiddoPaint.Display.main_context.drawImage(KiddoPaint.Display.canvas, 0, 0);
  KiddoPaint.Display.main_context.globalCompositeOperation = prevGco;
  KiddoPaint.Display.clearTmp();
  KiddoPaint.Display.saveToLocalStorage();
};

KiddoPaint.Display.saveMain = function () {
  if (KiddoPaint.Display.saveUndo()) {
    KiddoPaint.Display.main_context.drawImage(KiddoPaint.Display.canvas, 0, 0);
    KiddoPaint.Display.clearTmp();
    KiddoPaint.Display.saveToLocalStorage();
  }
};

KiddoPaint.Display.saveMainSkipUndo = function () {
  KiddoPaint.Display.main_context.drawImage(KiddoPaint.Display.canvas, 0, 0);
  KiddoPaint.Display.clearTmp();
  KiddoPaint.Display.saveToLocalStorage();
};

KiddoPaint.Display.pauseUndo = function () {
  KiddoPaint.Display.undoOn = false;
};

KiddoPaint.Display.resumeUndo = function () {
  KiddoPaint.Display.undoOn = true;
};

// --- Full-screen effects (Firecracker, Black Hole, Count Down...) ------------------
// These animate over several seconds and end by wiping the picture. While one runs:
//  - further canvas presses are ignored (see ev_canvas), so impatient tapping can't
//    stack effects and bury the picture under half-finished undo steps;
//  - Undo stops the effect and puts the picture back. Without this, Undo consumed the
//    only saved copy and the effect then wiped it for good.
KiddoPaint.Display.effect = null;

// `stop` must cancel the effect's timers. Returns false if an effect already runs.
KiddoPaint.Display.beginEffect = function (stop) {
  if (KiddoPaint.Display.effect) return false;
  KiddoPaint.Display.flushPersist();
  KiddoPaint.Display.saveUndo();
  KiddoPaint.Display.pauseUndo();
  KiddoPaint.Display.effect = { stop: stop };
  return true;
};

KiddoPaint.Display.endEffect = function () {
  KiddoPaint.Display.effect = null;
  KiddoPaint.Display.resumeUndo();
  KiddoPaint.Display.saveToLocalStorage();
  KiddoPaint.Display.flushPersist();
};

// Stop a running effect and restore the picture it started from.
KiddoPaint.Display.cancelEffect = function () {
  if (!KiddoPaint.Display.effect) return false;
  KiddoPaint.Display.effect.stop();
  KiddoPaint.Display.clearTmp();
  KiddoPaint.Display.clearPreview();
  KiddoPaint.Display.clearAnim();
  KiddoPaint.Display.clearBnim();
  KiddoPaint.Display.popAndLoad(KiddoPaint.Display.undoData);
  KiddoPaint.Display.endEffect();
  return true;
};

// Make main hold the child's whole picture before something reads it: the line being
// drawn lands on it, and a running effect gives it back. kiddopaint.js owns strokes.
KiddoPaint.Display.finishStroke = null;
KiddoPaint.Display.settle = function () {
  if (KiddoPaint.Display.finishStroke) KiddoPaint.Display.finishStroke();
  KiddoPaint.Display.cancelEffect();
};

// Each undo snapshot remembers which drawing it belongs to, so undoing a clear can
// bring that drawing's recorded sound back too, and which coloring page it shows.
// The sound module supplies these.
KiddoPaint.Display.currentDrawingId = null;
KiddoPaint.Display.onDrawingSaved = null;
KiddoPaint.Display.onDrawingRestored = null;

KiddoPaint.Display.saveUndo = function () {
  if (KiddoPaint.Display.undoOn) {
    KiddoPaint.Display.undoData.push(KiddoPaint.Display._snapshotMain());
    if (KiddoPaint.Display.undoData.length > KiddoPaint.Display.MAX_UNDO) {
      KiddoPaint.Display.undoData.shift();
    }
    KiddoPaint.Display.redoData = [];
  }
  return KiddoPaint.Display.undoOn;
};

// Note: a key non-obvious part of this undo / redo implementation is the fact
// that elsewhere in the app, the drawing tools only save the canvas immediately
// BEFORE they draw to the canvas. So the current state of the canvas is not actually
// saved in the undo or redo buffers; it is essentially a 3rd state that needs to be
// accounted for in the undo / redo logic. That's why the first step of a undo/redo
// operation is to push the canvas onto the opposite buffer, to save it.

KiddoPaint.Display.popAndLoad = function (stack) {
  // ImageData is written straight back to the canvas (synchronous, no Image.onload race).
  KiddoPaint.Display.clearMain();
  const snapshot = stack.pop();
  KiddoPaint.Display.main_context.putImageData(snapshot, 0, 0);
  if (KiddoPaint.ColorMe) KiddoPaint.ColorMe.currentPage = snapshot.coloringPage;
  if (KiddoPaint.Display.onDrawingRestored) {
    KiddoPaint.Display.onDrawingRestored(snapshot.drawingId);
  }
};

// Snapshot the current canvas as ImageData (the live "3rd state"; see note below).
KiddoPaint.Display._snapshotMain = function () {
  const snapshot = KiddoPaint.Display.main_context.getImageData(
    0,
    0,
    KiddoPaint.Display.main_canvas.width,
    KiddoPaint.Display.main_canvas.height,
  );
  if (KiddoPaint.Display.currentDrawingId) {
    snapshot.drawingId = KiddoPaint.Display.currentDrawingId();
  }
  if (KiddoPaint.ColorMe) snapshot.coloringPage = KiddoPaint.ColorMe.currentPage;
  return snapshot;
};

KiddoPaint.Display.undo = function () {
  if (KiddoPaint.Display.cancelEffect()) return;
  if (KiddoPaint.Display.undoData.length > 0) {
    KiddoPaint.Display.redoData.push(KiddoPaint.Display._snapshotMain());
    KiddoPaint.Display.popAndLoad(KiddoPaint.Display.undoData);
    // Keep the persisted current drawing in sync with what's now on screen.
    KiddoPaint.Display.saveToLocalStorage();
  } else {
    console.log("undo buffer empty, nothing to do");
  }
};

KiddoPaint.Display.redo = function () {
  if (KiddoPaint.Display.effect) return;
  if (KiddoPaint.Display.redoData.length > 0) {
    KiddoPaint.Display.undoData.push(KiddoPaint.Display._snapshotMain());
    KiddoPaint.Display.popAndLoad(KiddoPaint.Display.redoData);
    // Keep the persisted current drawing in sync with what's now on screen.
    KiddoPaint.Display.saveToLocalStorage();
  } else {
    console.log("redo buffer empty, nothing to do");
  }
};

// Schedule a debounced write of the current drawing. Callers fire this on every stroke;
// rapid calls collapse into one trailing localStorage write (see _persistDelayMs).
KiddoPaint.Display.saveToLocalStorage = function () {
  // Explicit replacements (such as Open or Clear) win over the startup image.
  KiddoPaint.Display.restoringDrawing = false;
  KiddoPaint.Display._persistDirty = true;
  if (KiddoPaint.Movie) KiddoPaint.Movie.changed();
  if (KiddoPaint.Display._persistTimer !== null) {
    clearTimeout(KiddoPaint.Display._persistTimer);
  }
  KiddoPaint.Display._persistTimer = setTimeout(
    KiddoPaint.Display.flushPersist,
    KiddoPaint.Display._persistDelayMs,
  );
};

KiddoPaint.Display.loadFromLocalStorage = function () {
  var img = new Image();
  img.crossOrigin = "Anonymous";
  KiddoPaint.Display.restoringDrawing = true;
  img.onload = function () {
    if (!KiddoPaint.Display.restoringDrawing) return;
    KiddoPaint.Display.restoringDrawing = false;
    KiddoPaint.Display.clearMain();
    KiddoPaint.Display.main_context.drawImage(img, 0, 0);
  };
  img.onerror = function () {
    KiddoPaint.Display.restoringDrawing = false;
  };
  if (typeof Storage != "undefined" && localStorage.getItem("kiddopaint")) {
    img.src = localStorage.getItem("kiddopaint");
  } else {
    img.src = splashUrl;
  }
};

KiddoPaint.Display.imageTypeToCanvas = function (imageData, doDraw) {
  var canvas = document.createElement("canvas");
  var ctx = canvas.getContext("2d");
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  if (doDraw) {
    ctx.drawImage(imageData, 0, 0);
  } else {
    ctx.putImageData(imageData, 0, 0);
  }
  return canvas;
};
