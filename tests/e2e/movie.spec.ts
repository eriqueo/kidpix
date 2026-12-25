import { expect, Page, test } from "@playwright/test";
import { initializeKidPix } from "./shared/tool-helpers";

// 🎬 plays the picture back as the child drew it, on a sheet over the drawing.

test.use({ hasTouch: true });

const picture = (page: Page) =>
  page.evaluate(() => window.KiddoPaint.Display.main_canvas.toDataURL());

const playing = (page: Page) => page.locator("#kp-movie");

async function at(page: Page, u: number, v: number) {
  const box = (await page.locator("#tmpCanvas").boundingBox())!;
  return { x: box.x + box.width * u, y: box.y + box.height * v };
}

async function line(page: Page, v: number) {
  const from = await at(page, 0.2, v);
  const to = await at(page, 0.8, v);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(250);
}

/** Is there ink on the film's sheet at this height right now? */
const inkAt = (page: Page, v: number) =>
  page.evaluate((v) => {
    const sheet = document.getElementById("kp-movie") as HTMLCanvasElement | null;
    if (!sheet) return null;
    const y = Math.round(sheet.height * v) - 6;
    const { data } = sheet.getContext("2d")!.getImageData(sheet.width / 2, y, 1, 12);
    return data.some((value, i) => i % 4 !== 3 && value < 128);
  }, v);

async function drawTwoLines(page: Page) {
  await initializeKidPix(page);
  await page.evaluate(() => window.KiddoPaint.Display.clearAll());
  await page.click("#pencil");
  await page.click('#genericsubmenu button[title="Thickness 17"]');
  await line(page, 0.3);
  await line(page, 0.7);
}

test("the film shows the first line before the second, and leaves the drawing alone", async ({ page }) => {
  await drawTwoLines(page);
  const drawing = await picture(page);
  const steps = await page.evaluate(() => window.KiddoPaint.Display.undoData.length);

  await page.click("#movie-btn");
  await expect(playing(page)).toBeVisible();
  await expect
    .poll(async () => [await inkAt(page, 0.3), await inkAt(page, 0.7)], { intervals: [20] })
    .toEqual([true, false]);
  await expect.poll(() => inkAt(page, 0.7), { intervals: [20] }).toBe(true);
  await expect(playing(page)).toHaveCount(0);

  expect(await picture(page)).toBe(drawing);
  expect(await page.evaluate(() => window.KiddoPaint.Display.undoData.length)).toBe(steps);
});

test("the film makes the noise each part made", async ({ page }) => {
  await drawTwoLines(page);
  await page.evaluate(() => {
    const library = window.KiddoPaint.Sounds.Library;
    const play = library.safePlay;
    (window as any).heard = [];
    library.safePlay = (audio: HTMLAudioElement) => {
      if (document.getElementById("kp-movie")) (window as any).heard.push(audio.src);
      return play(audio);
    };
  });
  await page.click("#movie-btn");
  await expect(playing(page)).toHaveCount(0, { timeout: 8000 });
  const heard: string[] = await page.evaluate(() => (window as any).heard);
  expect(heard.some((src) => /pencil/.test(src))).toBe(true);
});

test("a tap on the film stops it without drawing on the picture", async ({ page }) => {
  await drawTwoLines(page);
  const drawing = await picture(page);
  await page.click("#movie-btn");
  await expect(playing(page)).toBeVisible();
  const p = await at(page, 0.5, 0.5);
  await page.touchscreen.tap(p.x, p.y);
  await expect(playing(page)).toHaveCount(0);
  expect(await picture(page)).toBe(drawing);

  // and the next tap draws again
  await page.touchscreen.tap(p.x, p.y);
  await expect.poll(() => picture(page)).not.toBe(drawing);
});

test("undoing a clear brings the picture's film back", async ({ page }) => {
  await drawTwoLines(page);
  await page.evaluate(() => window.KiddoPaint.Display.clearAll());
  await page.waitForTimeout(100);
  await page.click("#undo");
  await page.click("#movie-btn");
  await expect
    .poll(async () => [await inkAt(page, 0.3), await inkAt(page, 0.7)], { intervals: [20] })
    .toEqual([true, false]);
});

test("a finger that keeps going after stopping the film draws its line", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "raw touches need Chromium");
  await drawTwoLines(page);
  const drawing = await picture(page);
  await page.click("#movie-btn");
  await expect(playing(page)).toBeVisible();
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number }[]) =>
    touch.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", [await at(page, 0.3, 0.5)]);
  for (const u of [0.35, 0.45, 0.6]) {
    await send("touchMove", [await at(page, u, 0.5)]);
    await page.waitForTimeout(200); // outlasts the film's sheet
  }
  await send("touchEnd", []);
  await expect(playing(page)).toHaveCount(0);
  await expect.poll(() => picture(page)).not.toBe(drawing);
  await page.click("#undo");
  expect(await picture(page)).toBe(drawing);
});
