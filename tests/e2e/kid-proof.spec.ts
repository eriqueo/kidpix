import { expect, Page, test } from "@playwright/test";
import { initializeKidPix } from "./shared/tool-helpers";

// Things small children do that once lost a drawing, got the app stuck, or left them
// somewhere they couldn't read their way out of.

test.use({ hasTouch: true });

const option = (name: string) => `#genericsubmenu button[title="${name}"]`;

const picture = (page: Page) =>
  page.evaluate(() => window.KiddoPaint.Display.main_canvas.toDataURL());

async function drawPicture(page: Page) {
  return page.evaluate(() => {
    const D = window.KiddoPaint.Display;
    D.main_context.fillStyle = "#fff";
    D.main_context.fillRect(0, 0, 1300, 650);
    D.main_context.fillStyle = "#e22";
    D.main_context.fillRect(100, 100, 500, 250);
    D.undoData = [];
    D.redoData = [];
    return D.main_canvas.toDataURL();
  });
}

async function canvasPoint(page: Page, u: number, v: number) {
  const box = (await page.locator("#tmpCanvas").boundingBox())!;
  return { x: box.x + box.width * u, y: box.y + box.height * v };
}

async function tapCanvas(page: Page, u: number, v: number) {
  const p = await canvasPoint(page, u, v);
  await page.touchscreen.tap(p.x, p.y);
}

const leftoverLayers = (page: Page) =>
  page.evaluate(() =>
    ["canvas", "previewCanvas", "animCanvas", "bnimCanvas"].filter((name) => {
      const canvas = window.KiddoPaint.Display[name] as HTMLCanvasElement;
      const { data } = canvas.getContext("2d")!.getImageData(0, 0, 1300, 650);
      return new Uint32Array(data.buffer).some((pixel) => pixel >>> 24);
    }),
  );

for (const effect of ["Firecracker", "Black Hole", "Count Down", "Fade Away"]) {
  test(`${effect}: Undo while it is running saves the drawing`, async ({ page }) => {
    await initializeKidPix(page);
    const drawing = await drawPicture(page);
    await page.click("#eraser");
    await page.click(option(effect));
    await tapCanvas(page, 0.5, 0.5);
    await page.waitForTimeout(100);
    expect(
      await page.evaluate(() => Boolean(window.KiddoPaint.Display.effect)),
    ).toBe(true);

    await page.click("#undo");

    expect(await picture(page)).toBe(drawing);
    // Longer than the rest of the effect: a timer left running would wipe it again.
    await page.waitForTimeout(6000);
    expect(await picture(page)).toBe(drawing);
    expect(await leftoverLayers(page)).toEqual([]);
  });
}

test("tapping Firecracker over and over still leaves one Undo to the drawing", async ({
  page,
}) => {
  await initializeKidPix(page);
  const drawing = await drawPicture(page);
  await page.click("#eraser");
  await page.click(option("Firecracker"));
  for (let i = 0; i < 5; i++) await tapCanvas(page, 0.2 + 0.15 * i, 0.5);
  await page.waitForFunction(() => !window.KiddoPaint.Display.effect);
  expect(await picture(page)).not.toBe(drawing);

  await page.click("#undo");
  expect(await picture(page)).toBe(drawing);
});

test("the sliding door goes away even if its sound never finishes", async ({ page }) => {
  await initializeKidPix(page);
  await drawPicture(page);
  await page.evaluate(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
  });
  await page.click("#eraser");
  await page.click(option("Slip-Sliding Away"));
  await tapCanvas(page, 0.5, 0.5);
  await page.waitForFunction(() => window.KiddoPaint.Display.effect);
  await page.waitForFunction(() => !window.KiddoPaint.Display.effect);
  expect(await leftoverLayers(page)).toEqual([]);
});

test("a palm resting on the screen neither cuts the line nor draws one", async ({
  page,
}) => {
  await initializeKidPix(page);
  const result = await page.evaluate(() => {
    const D = window.KiddoPaint.Display;
    const canvas = D.canvas as HTMLCanvasElement;
    const box = canvas.getBoundingClientRect();
    D.main_context.clearRect(0, 0, 1300, 650);
    D.undoData = [];
    const down = new Map<number, Touch>();
    const send = (type: string, identifier: number, u: number, v: number) => {
      const touch = new Touch({
        identifier,
        target: canvas,
        clientX: box.left + box.width * u,
        clientY: box.top + box.height * v,
      });
      if (type === "touchend") down.delete(identifier);
      else down.set(identifier, touch);
      canvas.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: [...down.values()],
          targetTouches: [...down.values()],
          changedTouches: [touch],
        }),
      );
    };
    const FINGER = 5;
    const PALM = 6;
    send("touchstart", FINGER, 0.2, 0.8);
    send("touchmove", FINGER, 0.3, 0.8);
    send("touchstart", PALM, 0.8, 0.2);
    send("touchmove", PALM, 0.81, 0.21);
    send("touchend", PALM, 0.8, 0.2);
    send("touchmove", FINGER, 0.6, 0.8);
    send("touchend", FINGER, 0.6, 0.8);

    const inkAt = (u: number, v: number) => {
      const { data } = D.main_context.getImageData(u * 1300 - 8, v * 650 - 8, 16, 16);
      return new Uint32Array(data.buffer).some((pixel) => pixel >>> 24);
    };
    return {
      beforePalm: inkAt(0.25, 0.8),
      afterPalm: inkAt(0.5, 0.8),
      towardPalm: inkAt(0.55, 0.5),
      undoSteps: D.undoData.length,
    };
  });
  expect(result).toEqual({
    beforePalm: true,
    afterPalm: true,
    towardPalm: false,
    undoSteps: 1,
  });
});

test("switching windows with Shift held does not leave the tools stuck big", async ({
  page,
}) => {
  await initializeKidPix(page);
  await page.keyboard.down("Shift");
  expect(await page.evaluate(() => window.KiddoPaint.Current.scaling)).not.toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  expect(await page.evaluate(() => window.KiddoPaint.Current.scaling)).toBe(1);
});

test("XY to XY: dragging a side and then tapping finishes the shape", async ({ page }) => {
  await initializeKidPix(page);
  const drawing = await drawPicture(page);
  await page.click("#brush");
  await page.click(option("XY to XY"));
  const from = await canvasPoint(page, 0.2, 0.2);
  const to = await canvasPoint(page, 0.6, 0.8);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
  await tapCanvas(page, 0.8, 0.3);
  expect(await picture(page)).not.toBe(drawing);
  expect(await leftoverLayers(page)).toEqual([]);
});

test("nothing on the page leads out of the app", async ({ page }) => {
  await initializeKidPix(page);
  expect(
    await page.evaluate(() =>
      [...document.querySelectorAll("a[href]")]
        .map((link) => (link as HTMLAnchorElement).href)
        .filter((href) => !href.startsWith(location.origin)),
    ),
  ).toEqual([]);
});

test("a sideways swipe off the picture does not go back out of the app", async ({
  page,
}) => {
  await initializeKidPix(page);
  const cdp = await page.context().newCDPSession(page);
  // Same page, one step further into history, so "back" has somewhere to go.
  await page.evaluate(() => history.pushState({}, "", "#later"));
  const bar = (await page.locator("#statusbar").boundingBox())!;
  const y = bar.y + bar.height / 2;
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x === undefined ? [] : [{ x, y }],
    });
  await touch("touchStart", 20);
  for (let i = 1; i <= 20; i++) await touch("touchMove", 20 + i * 50);
  await touch("touchEnd");
  await page.waitForTimeout(1000);
  expect(page.url()).toMatch(/#later$/);
});

test("a stamp bounces and a saved picture flies off without changing the drawing", async ({
  page,
}) => {
  await initializeKidPix(page);
  await page.locator("#stamp").click();
  const canvas = page.locator("#tmpCanvas");
  await canvas.click({ position: { x: 200, y: 100 } });
  // The bounce ends by itself and never takes the next tap.
  await expect(page.locator(".kp-stamp-land")).toHaveCSS("pointer-events", "none");
  await expect(page.locator(".kp-cheer")).toHaveCount(0);

  const before = await picture(page);
  await page.locator("#save").click();
  await page.getByRole("button", { name: "Save to Files" }).click();
  await expect(page.locator(".kp-photo")).toHaveCount(1);
  await expect(page.locator(".kp-cheer")).toHaveCount(0);
  expect(await picture(page)).toBe(before);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the palette arrows keep the color drawer open", async ({ page }) => {
    await initializeKidPix(page);
    await page.getByRole("button", { name: "Colors" }).tap();
    await page.locator("#colornext").tap();
    await expect(page.locator("body")).toHaveClass(/colors-drawer-open/);
  });

  test("each stamp button shows one whole stamp", async ({ page }) => {
    await initializeKidPix(page);
    await page.getByRole("button", { name: "Tools" }).tap();
    await page.locator("#stamp").tap();
    const size = await page
      .locator("#genericsubmenu img.sprite")
      .first()
      .evaluate((img) => [img.clientWidth, img.clientHeight]);
    // Any larger and the neighbors on the sheet show through.
    expect(size).toEqual([32, 32]);
  });
});
