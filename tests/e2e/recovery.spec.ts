import { expect, test } from "@playwright/test";
import { initializeKidPix, selectTool } from "./shared/tool-helpers";

test("leaving an idle tab preserves another tab's autosave", async ({ page, context }) => {
  await initializeKidPix(page);
  const editor = await context.newPage();
  await initializeKidPix(editor);
  const saved = await editor.evaluate(() => {
    const display = window.KiddoPaint.Display;
    display.main_context.fillRect(0, 0, 20, 20);
    display.saveToLocalStorage();
    window.dispatchEvent(new Event("pagehide"));
    return localStorage.getItem("kiddopaint");
  });
  expect(saved).toMatch(/^data:image\/png/);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  expect(await editor.evaluate((expected) => localStorage.getItem("kiddopaint") === expected, saved)).toBe(true);
});

test("a pending startup restore keeps its drawing, and Clear saves a blank page", async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 20;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "red";
    ctx.fillRect(0, 0, 20, 20);
    const saved = canvas.toDataURL();
    localStorage.setItem("kiddopaint", saved);
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!;
    Object.defineProperty(HTMLImageElement.prototype, "src", {
      ...src,
      set(this: HTMLImageElement, value: string) {
        if (value !== saved) return src.set!.call(this, value);
        document.addEventListener("finish-drawing-restore", () => src.set!.call(this, value), { once: true });
      },
    });
  });
  await initializeKidPix(page);
  const original = await page.evaluate(() => localStorage.getItem("kiddopaint"));
  await page.locator("#tmpCanvas").click({ position: { x: 70, y: 70 } });
  expect(await page.evaluate((saved) => {
    window.dispatchEvent(new Event("pagehide"));
    return localStorage.getItem("kiddopaint") === saved;
  }, original)).toBe(true);

  await page.evaluate(() => document.dispatchEvent(new Event("finish-drawing-restore")));
  await expect.poll(() => page.evaluate(() =>
    window.KiddoPaint.Display.main_context.getImageData(0, 0, 1, 1).data[0],
  )).toBe(255);
  expect(await page.evaluate(() => {
    const display = window.KiddoPaint.Display;
    display.clearAll();
    return localStorage.getItem("kiddopaint") === display.main_canvas.toDataURL();
  })).toBe(true);
});

test("Update Ready keeps pending drawing changes when storage fails", async ({ page }) => {
  await initializeKidPix(page);
  const expected = await page.evaluate(() => {
    const display = window.KiddoPaint.Display;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "kiddopaint") throw new DOMException("Storage full", "QuotaExceededError");
      setItem.call(this, key, value);
    };
    document.addEventListener("allow-drawing-save", () => {
      Storage.prototype.setItem = setItem;
    }, { once: true });
    display.main_context.fillRect(30, 30, 10, 10);
    display.saveToLocalStorage();
    (document.getElementById("pwa-update-ready-btn") as HTMLButtonElement).hidden = false;
    return display.main_canvas.toDataURL();
  });
  const update = page.locator("#pwa-update-ready-btn");
  await update.click();
  await expect(update).toContainText("Save failed");
  await expect(update).toBeEnabled();
  await page.evaluate(() => document.dispatchEvent(new Event("allow-drawing-save")));
  await Promise.all([page.waitForEvent("framenavigated"), update.click()]);
  expect(await page.evaluate((drawing) => localStorage.getItem("kiddopaint") === drawing, expected)).toBe(true);
});

test("closing Wacky Cam releases a late camera stream", async ({ page }) => {
  await initializeKidPix(page);
  await page.evaluate(() => {
    const video = document.createElement("canvas");
    const stream = video.captureStream();
    const devices = navigator.mediaDevices;
    let grant!: (stream: MediaStream) => void;
    devices.getUserMedia = () => new Promise((resolve) => { grant = resolve; });
    const probe = document.createElement("button");
    probe.id = "grant-camera";
    probe.onclick = () => grant(stream);
    document.body.append(probe);
    stream.getTracks().forEach((track) => {
      const stop = track.stop.bind(track);
      track.stop = () => {
        stop();
        probe.dataset.released = track.readyState;
      };
    });
  });
  await page.locator("#wacky-tv").click();
  const modal = page.locator("#wacky-tv-modal");
  await modal.getByRole("button", { name: "Close", exact: true }).click();
  await page.locator("#grant-camera").evaluate((button: HTMLButtonElement) => button.click());
  await expect(page.locator("#grant-camera")).toHaveAttribute("data-released", "ended");
  await expect(modal).toBeHidden();
});

test("the microphone saves its recording when the time limit expires", async ({ page }) => {
  await page.clock.install();
  await initializeKidPix(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => new MediaStream(),
    });
    class TestRecorder {
      mimeType = "audio/webm";
      ondataavailable?: (event: { data: Blob }) => void;
      onstop?: () => void;
      start() {}
      stop() {
        this.ondataavailable?.({ data: new Blob(["recorded audio"]) });
        this.onstop?.();
      }
    }
    Object.defineProperty(window, "MediaRecorder", { value: TestRecorder });
  });
  const record = page.locator("#record-sound");
  await record.click();
  await expect(page.locator("#statusbar-text")).toContainText("Recording");
  await page.clock.fastForward(30_000);
  await expect(page.locator("#statusbar-text")).toContainText("Sound recorded.");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("kiddopaint_meta") || "{}"));
  expect(saved.sound?.drawingId).toBeTruthy();

  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = async function () {
      if (this.src.startsWith("blob:")) {
        document.body.dataset.playedSound = await (await fetch(this.src)).text();
      }
    };
  });
  await page.locator("#play-sound").click();
  await expect(page.locator("body")).toHaveAttribute("data-played-sound", "recorded audio");
});

test("cancelling a Pencil touch commits the stroke", async ({ page }) => {
  await initializeKidPix(page);
  await page.evaluate(() => {
    const canvas = document.getElementById("tmpCanvas")!;
    const { left, top } = canvas.getBoundingClientRect();
    const touch = { clientX: left + 32, clientY: top + 32 };
    const dispatch = (type: string, moved: object, cancelled = false) => {
      const event = new Event(type, { cancelable: true });
      Object.defineProperties(event, {
        touches: { value: cancelled ? [] : [moved] },
        changedTouches: { value: [moved] },
      });
      canvas.dispatchEvent(event);
    };
    dispatch("touchstart", touch);
    dispatch("touchmove", { ...touch, clientX: left + 90 });
    dispatch("touchcancel", touch, true);
  });
  expect(await page.evaluate(() => window.KiddoPaint.Display.undoData.length)).toBe(1);
});

test("Text keeps its letter selection and redo across keyboard, padding and hover", async ({ page }) => {
  await initializeKidPix(page);
  await selectTool(page, "text");
  const b = page.locator("#texttoolbar button").filter({ hasText: /^B$/ });
  await page.keyboard.press("b");
  await expect(b).toHaveCSS("border-top-color", "rgb(255, 0, 0)");
  await b.click({ position: { x: 2, y: 2 } });
  expect(await page.evaluate(() => window.KiddoPaint.Tools.Stamp.stamp)).toBe("B");

  const canvas = page.locator("#tmpCanvas");
  await canvas.click({ position: { x: 100, y: 100 } });
  await page.locator("#undo").click();
  await canvas.hover();
  await b.hover();
  expect(await page.evaluate(() => window.KiddoPaint.Display.redoData.length)).toBe(1);
});

test("stamp search accepts typed words without invoking drawing shortcuts", async ({ page }) => {
  await initializeKidPix(page);
  await page.evaluate(() => {
    const app = window.KiddoPaint as any;
    app.Settings.setKeyboardShortcutsEnabled(true);
  });
  await selectTool(page, "stamp");
  const search = page.locator("#stamp-search");
  const chooser = page.waitForEvent("filechooser", { timeout: 2000 }).catch(() => null);
  await search.pressSequentially("a dog");
  expect(await chooser).toBeNull();
  await expect(search).toHaveValue("a dog");
  await selectTool(page, "pencil");
  expect(await page.evaluate(() => {
    return document.body.dispatchEvent(new KeyboardEvent("keydown", {
      key: "/", bubbles: true, cancelable: true,
    }));
  })).toBe(true);
});

test("ColorMe reports when IndexedDB aborts a save after request success", async ({ page }) => {
  await initializeKidPix(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const request = put.call(this, value, key);
      if (this.name === "saved-pages") {
        request.addEventListener("success", () => this.transaction.abort(), { once: true });
      }
      return request;
    };
  });
  await selectTool(page, "colorme");
  await page.getByTitle("Save my page", { exact: true }).click();
  await expect(page.locator("#statusbar-text")).toContainText("Could not save");
  await page.getByTitle("My saved pages", { exact: true }).click();
  await expect(page.getByText("No saved pages yet.", { exact: false })).toBeVisible();
});

test("a save finishing after a ColorMe page switch keeps both pages", async ({ page }) => {
  await initializeKidPix(page);
  await selectTool(page, "colorme");
  const save = page.getByTitle("Save my page", { exact: true });
  await page.getByTitle("Cozy House", { exact: true }).click();
  const currentTitle = () => page.evaluate(() => (window.KiddoPaint as any).ColorMe.currentPage?.title);
  await expect.poll(currentTitle).toBe("Cozy House");
  await page.evaluate(() => {
    const app = window.KiddoPaint as any;
    const savePage = app.ColorMe.saveCurrentColoring;
    const completed = new Promise<void>((resolve) => {
      document.addEventListener("finish-coloring-save", () => resolve(), { once: true });
    });
    app.ColorMe.saveCurrentColoring = async (...args: unknown[]) => {
      app.ColorMe.saveCurrentColoring = savePage;
      const id = await savePage(...args);
      await completed;
      return id;
    };
  });
  await save.click();
  await page.getByTitle("Friendly Fish", { exact: true }).click();
  await expect.poll(currentTitle).toBe("Friendly Fish");
  await page.evaluate(() => document.dispatchEvent(new Event("finish-coloring-save")));
  await save.click();
  await expect.poll(() => page.evaluate(() => {
    const app = window.KiddoPaint as any;
    return app.ColorMe.getSavedPages().map((saved: { title: string }) => saved.title).sort();
  })).toEqual(["Cozy House", "Friendly Fish"]);
});
