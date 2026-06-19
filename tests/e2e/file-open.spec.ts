import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";
import { resolve } from "path";

// File > Open / Import (manual-fidelity card 05).
// We can't unit-test the real drop event paint cycle from jsdom, so we drive
// the live page: fire a DragEvent + DataTransfer carrying a real PNG, then
// sample main_canvas to prove non-transparent pixels appeared.

test.describe("File > Open / Import picture", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.waitForSelector("#tmpCanvas", { timeout: 10000 });
    // file-import init is dynamic-imported after init_kiddo_paint; wait for
    // the injected Open button so we know listeners are attached.
    await page.waitForSelector("#file-open", { timeout: 10000 });
  });

  test("drag-drop a PNG paints non-transparent pixels onto the main canvas", async ({
    page,
  }) => {
    const pngPath = resolve("tests/e2e/fixtures/red-square.png");
    const pngBytes = readFileSync(pngPath);
    const pngB64 = pngBytes.toString("base64");

    // Sanity: the main canvas starts transparent (no opaque pixels in the
    // center letterbox region). If it isn't, the test below can't tell whether
    // the import drew anything.
    const before = await page.evaluate(() => {
      const c = document.getElementById("kiddopaint") as HTMLCanvasElement;
      const ctx = c.getContext("2d")!;
      const data = ctx.getImageData(c.width / 2 - 1, c.height / 2 - 1, 2, 2).data;
      let opaque = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) opaque++;
      return opaque;
    });
    expect(before).toBe(0);

    // Build a real DragEvent with a real File and dispatch on #tmpCanvas, then
    // wait for the importImage promise to settle by polling pixel state.
    await page.evaluate(async (b64) => {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], "red-square.png", { type: "image/png" });
      const dt = new DataTransfer();
      dt.items.add(file);
      const target = document.getElementById("tmpCanvas")!;
      target.dispatchEvent(
        new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true }),
      );
      target.dispatchEvent(
        new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }),
      );
    }, pngB64);

    // Image decode is async — poll for the post-import state.
    await expect
      .poll(
        async () =>
          await page.evaluate(() => {
            const c = document.getElementById("kiddopaint") as HTMLCanvasElement;
            const ctx = c.getContext("2d")!;
            // Sample the center pixel; with a centered red square it should be red.
            const px = ctx.getImageData(c.width / 2, c.height / 2, 1, 1).data;
            return { r: px[0], g: px[1], b: px[2], a: px[3] };
          }),
        { timeout: 5000 },
      )
      .toMatchObject({ r: 255, g: 0, b: 0, a: 255 });
  });

  test("importing pushes one undo step that reverts to a clean canvas", async ({
    page,
  }) => {
    const pngPath = resolve("tests/e2e/fixtures/red-square.png");
    const pngB64 = readFileSync(pngPath).toString("base64");

    await page.evaluate(async (b64) => {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], "red-square.png", { type: "image/png" });
      const dt = new DataTransfer();
      dt.items.add(file);
      const target = document.getElementById("tmpCanvas")!;
      target.dispatchEvent(
        new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }),
      );
    }, pngB64);

    await expect
      .poll(async () =>
        await page.evaluate(() => {
          const c = document.getElementById("kiddopaint") as HTMLCanvasElement;
          const ctx = c.getContext("2d")!;
          const px = ctx.getImageData(c.width / 2, c.height / 2, 1, 1).data;
          return px[3];
        }),
      )
      .toBe(255);

    // Hit Undo and confirm the center pixel is back to transparent.
    await page.click("#undo");
    const alpha = await page.evaluate(() => {
      const c = document.getElementById("kiddopaint") as HTMLCanvasElement;
      const ctx = c.getContext("2d")!;
      return ctx.getImageData(c.width / 2, c.height / 2, 1, 1).data[3];
    });
    expect(alpha).toBe(0);
  });
});
