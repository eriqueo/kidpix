// File > Open / Import picture (manual-fidelity card 05).
//
// Loads an external image onto the canvas so kids can draw over a photo.
// Three entry points share one core: a File from a file-picker, a drop event,
// or a paste event. The image is drawn (a) onto the main canvas — so the
// existing Display.saveUndo / saveToLocalStorage system reverts and persists
// it without any change to the undo storage layout — and (b) into the bnim
// background layer, which the Doorbell-style "background image" tools read.

export const ACCEPTED_MIME_PREFIX = "image/";

export function isImageMime(type) {
  return typeof type === "string" && type.indexOf(ACCEPTED_MIME_PREFIX) === 0;
}

// Pure geometry: fit (imgW,imgH) into (canvasW,canvasH) preserving aspect ratio,
// centered, never upscaled past the canvas. Returns {dx,dy,dw,dh}.
export function computeFitRect(canvasW, canvasH, imgW, imgH) {
  if (!(canvasW > 0 && canvasH > 0 && imgW > 0 && imgH > 0)) {
    return { dx: 0, dy: 0, dw: 0, dh: 0 };
  }
  const scale = Math.min(canvasW / imgW, canvasH / imgH);
  const dw = Math.round(imgW * scale);
  const dh = Math.round(imgH * scale);
  const dx = Math.round((canvasW - dw) / 2);
  const dy = Math.round((canvasH - dh) / 2);
  return { dx, dy, dw, dh };
}

// Pull an image File off any supported source.
// - File: returned as-is.
// - DragEvent-like: first image File in dataTransfer.files / items.
// - ClipboardEvent-like: first image File in clipboardData.items.
// Returns null if no image is found.
export function extractFileFromSource(source) {
  if (!source) return null;
  if (typeof File !== "undefined" && source instanceof File) {
    return isImageMime(source.type) ? source : null;
  }
  const dt = source.dataTransfer || source.clipboardData;
  if (!dt) return null;
  if (dt.files && dt.files.length) {
    for (const f of dt.files) {
      if (isImageMime(f.type)) return f;
    }
  }
  if (dt.items && dt.items.length) {
    for (const item of dt.items) {
      if (item && item.kind === "file" && isImageMime(item.type)) {
        const f = typeof item.getAsFile === "function" ? item.getAsFile() : null;
        if (f) return f;
      }
    }
  }
  return null;
}

// Draw an already-loaded HTMLImageElement (or ImageBitmap) onto the kidpix
// canvases. Pulled out so unit tests can drive it with a stub image without a
// real network/file round-trip. Returns the rect actually drawn.
export function drawImportedImage(img, KP) {
  const Display = KP && KP.Display;
  if (!Display || !Display.main_context || !Display.main_canvas) {
    throw new Error("KiddoPaint.Display not initialized");
  }
  const cw = Display.main_canvas.width;
  const ch = Display.main_canvas.height;
  const iw = img.width || img.naturalWidth;
  const ih = img.height || img.naturalHeight;
  const rect = computeFitRect(cw, ch, iw, ih);

  // One undo step covers the import (existing API; no storage-layout change).
  if (typeof Display.saveUndo === "function") Display.saveUndo();

  // Letterbox: clear the main canvas to white so leftover scribbles outside
  // the photo don't peek through, then paint the image centered.
  const mctx = Display.main_context;
  const prevSmooth = mctx.imageSmoothingEnabled;
  mctx.imageSmoothingEnabled = false;
  mctx.fillStyle = "#ffffff";
  mctx.fillRect(0, 0, cw, ch);
  mctx.drawImage(img, rect.dx, rect.dy, rect.dw, rect.dh);
  mctx.imageSmoothingEnabled = prevSmooth;

  // Mirror into bnim so background-image-aware tools (eraser doorbell) work.
  if (Display.bnimContext && Display.bnimCanvas) {
    const bctx = Display.bnimContext;
    const prevBSmooth = bctx.imageSmoothingEnabled;
    bctx.imageSmoothingEnabled = false;
    bctx.clearRect(0, 0, Display.bnimCanvas.width, Display.bnimCanvas.height);
    bctx.drawImage(img, rect.dx, rect.dy, rect.dw, rect.dh);
    bctx.imageSmoothingEnabled = prevBSmooth;
  }

  if (typeof Display.saveToLocalStorage === "function") {
    Display.saveToLocalStorage();
  }
  return rect;
}

// Public entry point. Accepts a File, DragEvent, or ClipboardEvent. Returns a
// Promise that resolves to the drawn rect, or rejects on bad input / load
// failure. Caller (the listeners in js/init/file-import.js) decides what to do
// with the rejection — typically log and ignore so the UI stays silent.
export function importImage(source, KP) {
  KP = KP || (typeof window !== "undefined" ? window.KiddoPaint : null);
  return new Promise((resolve, reject) => {
    const file = extractFileFromSource(source);
    if (!file) {
      reject(new Error("file-import: no image found in source"));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const rect = drawImportedImage(img, KP);
        URL.revokeObjectURL(url);
        resolve(rect);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("file-import: image failed to decode"));
    };
    img.src = url;
  });
}

// Expose on the global namespace so the non-module init listeners can call it
// without re-importing. Guarded so unit tests in jsdom don't blow up when the
// global doesn't exist yet.
if (typeof window !== "undefined") {
  window.KiddoPaint = window.KiddoPaint || {};
  window.KiddoPaint.Util = window.KiddoPaint.Util || {};
  window.KiddoPaint.Util.importImage = importImage;
  window.KiddoPaint.Util.extractFileFromSource = extractFileFromSource;
  window.KiddoPaint.Util.computeFitRect = computeFitRect;
  window.KiddoPaint.Util.isImageMime = isImageMime;
}
