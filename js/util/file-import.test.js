import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  computeFitRect,
  isImageMime,
  extractFileFromSource,
  drawImportedImage,
} from "./file-import.js";

describe("isImageMime()", () => {
  it("accepts common image MIME types", () => {
    expect(isImageMime("image/png")).toBe(true);
    expect(isImageMime("image/jpeg")).toBe(true);
    expect(isImageMime("image/gif")).toBe(true);
    expect(isImageMime("image/webp")).toBe(true);
  });

  it("rejects non-image MIME types", () => {
    expect(isImageMime("text/plain")).toBe(false);
    expect(isImageMime("application/pdf")).toBe(false);
    expect(isImageMime("video/mp4")).toBe(false);
    expect(isImageMime("")).toBe(false);
    expect(isImageMime(undefined)).toBe(false);
    expect(isImageMime(null)).toBe(false);
  });
});

describe("computeFitRect()", () => {
  it("fits a square image into a wide canvas (letterboxed left/right)", () => {
    // 1300x650 canvas, 1000x1000 image: scale = 650/1000 = 0.65
    // dw = 650, dh = 650, dx = (1300-650)/2 = 325, dy = 0
    expect(computeFitRect(1300, 650, 1000, 1000)).toEqual({
      dx: 325,
      dy: 0,
      dw: 650,
      dh: 650,
    });
  });

  it("fits a tall image into a wide canvas", () => {
    // 1300x650 canvas, 500x2000 image: scale = min(2.6, 0.325) = 0.325
    // dw = 163, dh = 650, dx = (1300-163)/2 = 568.5 -> 569, dy = 0
    expect(computeFitRect(1300, 650, 500, 2000)).toEqual({
      dx: 569,
      dy: 0,
      dw: 163,
      dh: 650,
    });
  });

  it("fits an exact-fit image with no letterboxing", () => {
    expect(computeFitRect(1300, 650, 1300, 650)).toEqual({
      dx: 0,
      dy: 0,
      dw: 1300,
      dh: 650,
    });
  });

  it("downsizes an oversized image preserving aspect ratio", () => {
    // 1300x650 canvas, 2600x1300 image (same aspect): scale = 0.5
    expect(computeFitRect(1300, 650, 2600, 1300)).toEqual({
      dx: 0,
      dy: 0,
      dw: 1300,
      dh: 650,
    });
  });

  it("scales up a tiny image to fit the canvas", () => {
    // 1300x650 canvas, 100x100 image: scale = 6.5
    // dw = 650, dh = 650, dx = 325, dy = 0
    expect(computeFitRect(1300, 650, 100, 100)).toEqual({
      dx: 325,
      dy: 0,
      dw: 650,
      dh: 650,
    });
  });

  it("returns a zero rect for invalid dimensions", () => {
    expect(computeFitRect(0, 650, 100, 100)).toEqual({
      dx: 0,
      dy: 0,
      dw: 0,
      dh: 0,
    });
    expect(computeFitRect(1300, 650, 0, 100)).toEqual({
      dx: 0,
      dy: 0,
      dw: 0,
      dh: 0,
    });
  });
});

describe("extractFileFromSource()", () => {
  const makeFile = (type = "image/png") =>
    new File([new Uint8Array([0])], "x.png", { type });

  it("returns a File directly when it is an image", () => {
    const f = makeFile("image/png");
    expect(extractFileFromSource(f)).toBe(f);
  });

  it("rejects a non-image File", () => {
    const f = new File(["hi"], "x.txt", { type: "text/plain" });
    expect(extractFileFromSource(f)).toBe(null);
  });

  it("extracts an image File from a DragEvent-like dataTransfer.files", () => {
    const f = makeFile();
    const event = { dataTransfer: { files: [f] } };
    expect(extractFileFromSource(event)).toBe(f);
  });

  it("extracts an image File from a ClipboardEvent-like items list", () => {
    const f = makeFile();
    const event = {
      clipboardData: {
        items: [
          { kind: "file", type: "image/png", getAsFile: () => f },
        ],
      },
    };
    expect(extractFileFromSource(event)).toBe(f);
  });

  it("ignores non-image items in a clipboard event", () => {
    const event = {
      clipboardData: {
        items: [
          { kind: "string", type: "text/plain", getAsFile: () => null },
        ],
      },
    };
    expect(extractFileFromSource(event)).toBe(null);
  });

  it("returns null for null / empty sources", () => {
    expect(extractFileFromSource(null)).toBe(null);
    expect(extractFileFromSource(undefined)).toBe(null);
    expect(extractFileFromSource({})).toBe(null);
    expect(extractFileFromSource({ dataTransfer: { files: [] } })).toBe(null);
  });
});

describe("drawImportedImage()", () => {
  let KP;
  let mainCalls;
  let bnimCalls;

  beforeEach(() => {
    mainCalls = [];
    bnimCalls = [];
    const mkCtx = (log) => ({
      imageSmoothingEnabled: true,
      fillStyle: "",
      fillRect: (...args) => log.push(["fillRect", ...args]),
      clearRect: (...args) => log.push(["clearRect", ...args]),
      drawImage: (...args) => log.push(["drawImage", ...args.slice(1)]),
    });
    KP = {
      Display: {
        main_canvas: { width: 1300, height: 650 },
        main_context: mkCtx(mainCalls),
        bnimCanvas: { width: 1300, height: 650 },
        bnimContext: mkCtx(bnimCalls),
        saveUndo: vi.fn(),
        saveToLocalStorage: vi.fn(),
      },
    };
  });

  it("calls saveUndo before drawing and saveToLocalStorage after", () => {
    const img = { width: 1300, height: 650 };
    const rect = drawImportedImage(img, KP);
    expect(KP.Display.saveUndo).toHaveBeenCalledTimes(1);
    expect(KP.Display.saveToLocalStorage).toHaveBeenCalledTimes(1);
    expect(rect).toEqual({ dx: 0, dy: 0, dw: 1300, dh: 650 });
    // Main context: white-fill backdrop, then drawImage at the fit rect.
    expect(mainCalls[0]).toEqual(["fillRect", 0, 0, 1300, 650]);
    expect(mainCalls[1]).toEqual(["drawImage", 0, 0, 1300, 650]);
  });

  it("centers a square image and mirrors into bnim", () => {
    const img = { width: 1000, height: 1000 };
    drawImportedImage(img, KP);
    expect(mainCalls[1]).toEqual(["drawImage", 325, 0, 650, 650]);
    // bnim is cleared first, then drawn at the same rect (no white fill).
    expect(bnimCalls[0]).toEqual(["clearRect", 0, 0, 1300, 650]);
    expect(bnimCalls[1]).toEqual(["drawImage", 325, 0, 650, 650]);
  });

  it("throws when Display is not initialized", () => {
    expect(() => drawImportedImage({ width: 10, height: 10 }, {})).toThrow();
  });
});
