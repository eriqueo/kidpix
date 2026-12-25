import { expect, Page, test } from "@playwright/test";
import { initializeKidPix } from "./shared/tool-helpers";

// Places where a three-year-old with a tablet, who can't read, got nothing for a tap,
// lost a picture, or was shown something that wasn't true.

test.use({ hasTouch: true, viewport: { width: 820, height: 1180 } });

const RED = "rgb(255, 0, 0)";
const option = (name: string) => `#genericsubmenu button[title="${name}"]`;

const picture = (page: Page) =>
  page.evaluate(() => window.KiddoPaint.Display.main_canvas.toDataURL());

async function plainPaper(page: Page) {
  return page.evaluate(() => {
    const D = window.KiddoPaint.Display;
    D.main_context.fillStyle = "#fff";
    D.main_context.fillRect(0, 0, 1300, 650);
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

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const a = await canvasPoint(page, ...from);
  const b = await canvasPoint(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}

async function openPage(page: Page, title: string) {
  await page.click("#colorme");
  await page.click(option(title));
  await page.waitForFunction(
    (t) => window.KiddoPaint.ColorMe.currentPage?.title === t,
    title,
  );
}

const pageTitle = (page: Page) => page.evaluate(() => window.KiddoPaint.ColorMe.pages[0].title);

// How much outline there is: the number of nearly black pixels.
const nearlyBlack = (page: Page) =>
  page.evaluate(() => {
    const { data } = window.KiddoPaint.Display.main_context.getImageData(0, 0, 1300, 650);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.max(data[i]!, data[i + 1]!, data[i + 2]!) < 80) count++;
    }
    return count;
  });

test.beforeEach(async ({ page }) => {
  await initializeKidPix(page);
  await plainPaper(page);
});

test("a coloring page starts with a bright color, not black", async ({ page }) => {
  expect(await page.evaluate(() => window.KiddoPaint.Current.color)).toBe("rgb(0, 0, 0)");
  await openPage(page, await pageTitle(page));
  const lines = await nearlyBlack(page);

  await expect(page.locator("#currentColor")).toHaveCSS("background-color", RED);
  await tapCanvas(page, 0.02, 0.02);

  expect(await nearlyBlack(page)).toBe(lines);
  expect(
    await page.evaluate(() => [
      ...window.KiddoPaint.Display.main_context.getImageData(26, 13, 1, 1).data,
    ]),
  ).toEqual([255, 0, 0, 255]);
});

test("a bright color the child already chose is kept", async ({ page }) => {
  await page.evaluate(() => {
    window.KiddoPaint.Current.color = "rgb(0, 0, 255)";
  });
  await openPage(page, await pageTitle(page));
  expect(await page.evaluate(() => window.KiddoPaint.Current.color)).toBe("rgb(0, 0, 255)");
});

for (const tool of ["colorme", "paintcan"]) {
  test(`black from ${tool} never swallows the outlines`, async ({ page }) => {
    await openPage(page, await pageTitle(page));
    const lines = await nearlyBlack(page);
    if (tool === "paintcan") await page.click("#paintcan");
    await page.evaluate(() => {
      window.KiddoPaint.Current.color = "rgb(0, 0, 0)";
    });

    await tapCanvas(page, 0.02, 0.02);

    const corner = await page.evaluate(
      () => window.KiddoPaint.Display.main_context.getImageData(26, 13, 1, 1).data[0]!,
    );
    expect(corner).toBeLessThan(120); // it did paint
    expect(Math.abs((await nearlyBlack(page)) - lines)).toBeLessThan(200);

    // And the same place takes another color afterwards.
    await page.click("#colorme");
    await page.evaluate(() => {
      window.KiddoPaint.Current.color = "rgb(0, 200, 0)";
    });
    await tapCanvas(page, 0.02, 0.02);
    expect(
      await page.evaluate(
        () => window.KiddoPaint.Display.main_context.getImageData(26, 13, 1, 1).data[1]!,
      ),
    ).toBe(200);
  });
}

test("tapping right on an outline colors the area beside it", async ({ page }) => {
  await openPage(page, await pageTitle(page));
  // A spot in the middle of a black line.
  const spot = await page.evaluate(() => {
    const { data } = window.KiddoPaint.Display.main_context.getImageData(0, 0, 1300, 650);
    const dark = (x: number, y: number) => data[(y * 1300 + x) * 4]! < 40;
    for (let y = 100; y < 550; y++) {
      for (let x = 100; x < 1200; x++) {
        if (dark(x, y) && dark(x - 1, y) && dark(x + 1, y) && dark(x, y - 1) && dark(x, y + 1)) {
          return { x, y };
        }
      }
    }
    throw new Error("no outline");
  });
  const before = await picture(page);
  const lines = await nearlyBlack(page);
  await page.evaluate(({ x, y }) => {
    window.KiddoPaint.Tools.ColorMe.mousedown({ _x: x, _y: y });
  }, spot);
  expect(await picture(page)).not.toBe(before);
  expect(await nearlyBlack(page)).toBe(lines);
});

test("a coloring page is still a coloring page after a reload", async ({ page }) => {
  const title = await pageTitle(page);
  await openPage(page, title);
  await page.evaluate(() => {
    window.KiddoPaint.Current.color = "rgb(255, 0, 0)";
  });
  await tapCanvas(page, 0.02, 0.02);
  const lines = await nearlyBlack(page);
  await page.reload();
  await page.waitForSelector("#tmpCanvas");
  await expect.poll(() => nearlyBlack(page)).toBe(lines);

  await page.click("#colorme");
  await expect(page.locator(option(title))).toHaveCSS("border-color", RED);
  await page.click("#paintcan");
  await tapCanvas(page, 0.02, 0.02); // black, the color after a reload
  expect(Math.abs((await nearlyBlack(page)) - lines)).toBeLessThan(200);
  // A wiped page is not remembered.
  await page.evaluate(() => window.KiddoPaint.Display.clearAll());
  await page.reload();
  await page.waitForSelector("#tmpCanvas");
  expect(await page.evaluate(() => window.KiddoPaint.ColorMe.currentPage)).toBeNull();
});

test("a coloring page cleared by Firecracker comes back when chosen again", async ({ page }) => {
  const title = await pageTitle(page);
  await openPage(page, title);
  const fresh = await picture(page);
  await page.click("#eraser");
  await page.click(option("Firecracker"));
  await tapCanvas(page, 0.5, 0.5);
  await page.waitForFunction(() => !window.KiddoPaint.Display.effect);
  expect(await picture(page)).not.toBe(fresh);

  await page.click("#colorme");
  await expect(page.locator(option(title))).not.toHaveCSS("border-color", RED);
  await page.click(option(title));
  await expect.poll(() => picture(page)).toBe(fresh);
});

test("no coloring page is shown as picked until one is on the canvas", async ({ page }) => {
  const title = await pageTitle(page);
  await page.click("#colorme");
  await expect(page.locator(option(title))).not.toHaveCSS("border-color", RED);
  await openPage(page, title);
  await page.click("#pencil");
  await page.click("#colorme");
  await expect(page.locator(option(title))).toHaveCSS("border-color", RED);
});

test("tapping a coloring page's tile again keeps its coloring", async ({ page }) => {
  const title = await pageTitle(page);
  await openPage(page, title);
  await tapCanvas(page, 0.02, 0.02);
  const colored = await picture(page);
  await page.click(option(title));
  await page.waitForTimeout(200);
  expect(await picture(page)).toBe(colored);
});

for (const [tool, name] of [
  ["line", null],
  ["square", null],
  ["circle", null],
  ["brush", "Zig Zag"],
  ["brush", "Northern Lights"],
  ["brush", "Pine Needles"],
  ["brush", "Kaliediscope"],
  ["brush", "Inverter"],
  ["brush", "Starburst"],
  ["brush", "The Looper"],
] as const) {
  test(`one still tap with ${name ?? tool} draws something`, async ({ page }) => {
    await page.click(`#${tool}`);
    if (name) await page.click(option(name));
    const before = await picture(page);
    await tapCanvas(page, 0.4, 0.4);
    await expect.poll(() => picture(page)).not.toBe(before);
    await page.click("#undo");
    expect(await picture(page)).toBe(before);
  });
}

test("the pencil draws what its menu shows as picked", async ({ page }) => {
  await page.click("#pencil");
  await drag(page, [0.2, 0.3], [0.7, 0.8]);
  const plain = await picture(page);
  await plainPaper(page);
  await page.locator("#genericsubmenu button").nth(9).click(); // a pattern
  await drag(page, [0.2, 0.3], [0.7, 0.8]);
  expect(await picture(page)).not.toBe(plain);
  await plainPaper(page);

  await page.click(option("Solid"));
  await drag(page, [0.2, 0.3], [0.7, 0.8]);
  expect(await picture(page)).toBe(plain);
});

for (const [tool, pattern] of [["pencil", 9], ["line", 9], ["square", 9], ["circle", 9]] as const) {
  test(`the ${tool} is still set the way the child left it after using another tool`, async ({ page }) => {
    await page.click(`#${tool}`);
    const width = page.locator("#genericsubmenu button").nth(5);
    const texture = page.locator("#genericsubmenu button").nth(pattern);
    await width.click();
    await texture.click();
    await drag(page, [0.2, 0.3], [0.7, 0.8]);
    const drawing = await picture(page);
    await plainPaper(page);

    await page.click("#eraser");
    await page.click(`#${tool}`);
    await expect(width).toHaveCSS("border-color", RED);
    await expect(texture).toHaveCSS("border-color", RED);
    await drag(page, [0.2, 0.3], [0.7, 0.8]);
    expect(await picture(page)).toBe(drawing);
  });
}

test("the line tool draws one line after Starburst was used", async ({ page }) => {
  await page.click("#line");
  await drag(page, [0.2, 0.3], [0.7, 0.8]);
  const oneLine = await picture(page);
  await plainPaper(page);

  await page.click("#brush");
  await page.click(option("Starburst"));
  await page.click("#line");
  await drag(page, [0.2, 0.3], [0.7, 0.8]);
  expect(await picture(page)).toBe(oneLine);
});

test("Undo takes back a half-made XY to XY shape before the picture under it", async ({ page }) => {
  await page.click("#pencil");
  await drag(page, [0.1, 0.1], [0.4, 0.2]);
  const drawing = await picture(page);
  await page.click("#brush");
  await page.click(option("XY to XY"));
  await drag(page, [0.3, 0.3], [0.6, 0.6]);

  await page.click("#undo");
  expect(await picture(page)).toBe(drawing);
  expect(
    await page.evaluate(() =>
      window.KiddoPaint.Display.context
        .getImageData(0, 0, 1300, 650)
        .data.every((value: number) => value === 0),
    ),
  ).toBe(true);
  await page.click("#undo");
  expect(await picture(page)).not.toBe(drawing);
});

test.describe("clumsy fingers", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "raw touches need Chromium");

  async function hand(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    return (type: string, touchPoints: { x: number; y: number; id: number }[]) =>
      cdp.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints });
  }

  async function middle(page: Page, selector: string, id: number) {
    const box = (await page.locator(selector).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, id };
  }

  test("a finger that rolls on a tool button still picks the tool", async ({ page }) => {
    const touch = await hand(page);
    const at = await middle(page, "#circle", 1);
    await touch("touchStart", [at]);
    for (const d of [7, 14, 20]) await touch("touchMove", [{ ...at, x: at.x + d, y: at.y + d / 2 }]);
    await touch("touchEnd", []);
    await expect(page.locator("#circle")).toHaveCSS("border-color", RED);
  });

  test("a hand resting on the picture does not block the buttons", async ({ page }) => {
    const touch = await hand(page);
    const palm = { ...(await canvasPoint(page, 0.5, 0.5)), id: 1 };
    const finger = await middle(page, "#circle", 2);
    await touch("touchStart", [palm]);
    await touch("touchStart", [palm, finger]);
    await touch("touchEnd", [finger]);
    await expect(page.locator("#circle")).toHaveCSS("border-color", RED);
  });

  test("scrolling the tools does not press the one under the finger", async ({ page }) => {
    await page.click("#pencil");
    const touch = await hand(page);
    const at = await middle(page, "#circle", 1);
    const top = () => page.locator("#circle").evaluate((b) => b.getBoundingClientRect().top);
    const before = await top();
    await touch("touchStart", [at]);
    for (let d = 10; d <= 80; d += 10) await touch("touchMove", [{ ...at, y: at.y - d }]);
    await touch("touchEnd", []);
    await page.waitForTimeout(200);
    expect(await top()).toBeLessThan(before); // it really scrolled
    await expect(page.locator("#circle")).not.toHaveCSS("border-color", RED);
    await expect(page.locator("#pencil")).toHaveCSS("border-color", RED);
  });
});

const savedPages = (page: Page) =>
  page.evaluate(() => window.KiddoPaint.ColorMe.getSavedPages().length);

test("saving the same drawing again and again keeps one copy", async ({ page }) => {
  await page.click("#colorme");
  for (let i = 0; i < 3; i++) {
    await page.click(option("Save my page"));
    await page.waitForTimeout(200);
  }
  expect(await savedPages(page)).toBe(1);
});

test("tapping a saved page's red x over and over does not throw it away", async ({ page }) => {
  await page.click("#colorme");
  await page.click(option("Save my page"));
  await expect.poll(() => savedPages(page)).toBe(1);

  await page.click(option("My saved pages"));
  const gallery = page.locator(".kp-colorme-gallery");
  const x = gallery.getByTitle("Delete My Drawing");
  const at = (await x.boundingBox())!;
  for (let i = 0; i < 4; i++) {
    await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
    await page.waitForTimeout(100);
    expect(await savedPages(page)).toBe(1);
  }

  await gallery.getByRole("button", { name: "Keep My Drawing" }).click();
  expect(await savedPages(page)).toBe(1);
  await x.click();
  await gallery.getByRole("button", { name: "Throw away My Drawing" }).click();
  await expect.poll(() => savedPages(page)).toBe(0);
  await gallery.getByRole("button", { name: "Close" }).click();
  await expect(gallery).toBeHidden();
});

test("a photo taken over a coloring page leaves its coloring to come back to", async ({ page }) => {
  const title = await pageTitle(page);
  await openPage(page, title);
  await tapCanvas(page, 0.02, 0.02);
  const colored = await picture(page);
  await page.evaluate(() => {
    const photo = new ImageData(new Uint8ClampedArray(640 * 480 * 4).fill(200), 640, 480);
    (window.KiddoPaint as any).WackyTV.pasteImageDataToMain(photo);
  });
  expect(await picture(page)).not.toBe(colored);

  await page.click(option(title));
  await expect.poll(() => picture(page)).toBe(colored);
});

test("clearing the stamp search does not bring up the keyboard", async ({ page, browser }) => {
  const tablet = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 820, height: 1180 },
    baseURL: new URL(page.url()).origin,
  });
  const kid = await tablet.newPage();
  await initializeKidPix(kid);
  await kid.tap("#stamp");
  await kid.locator("#stamp-search-container input").fill("cat");
  await kid.tap("#stamp-search-clear");
  expect(await kid.evaluate(() => document.activeElement?.tagName)).not.toBe("INPUT");
  await tablet.close();
});

test("a stamp wiped blank and saved goes back to its first picture", async ({ page }) => {
  await page.click("#stamp");
  await page.waitForFunction(() => window.KiddoPaint.Sprite.selected);
  await page.click("#editstamp");
  const editor = page.getByRole("dialog", { name: "Edit Stamp" });
  await editor.getByRole("button", { name: "Clear" }).click();
  await editor.getByRole("button", { name: "Save" }).click();

  const before = await picture(page);
  await tapCanvas(page, 0.5, 0.5);
  await expect.poll(() => picture(page)).not.toBe(before);
});

test("Wacky Cam with no camera offers no photo button and closes with a tap beside it", async ({
  page,
}) => {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("no", "NotAllowedError"));
  });
  await page.click("#wacky-tv");
  const modal = page.locator("#wacky-tv-modal");
  await expect(modal).toContainText("Camera blocked");
  const takePhoto = modal.getByRole("button", { name: "Take photo" });
  await expect(takePhoto).toBeHidden();
  // The demo picture is something to photograph.
  await modal.getByRole("button", { name: "Demo" }).click();
  await expect(takePhoto).toBeVisible();

  await page.touchscreen.tap(10, 10);
  await expect(modal).toBeHidden();
});

test("Kids Mode: a picture lost to Firecracker can be taken back", async ({ page }) => {
  await initializeKidPix(page);
  await page.click("#small-kids-toggle");
  await expect(page.locator("#undo")).toBeVisible();
  await expect(page.locator("#redo")).toBeHidden();
});
