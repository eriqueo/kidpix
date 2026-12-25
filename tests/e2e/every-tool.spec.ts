import { expect, Page, test } from "@playwright/test";
import { initializeKidPix } from "./shared/tool-helpers";

// Every option of every tool, used the way a child uses it: pick it, drag across the
// picture, press Undo. The drag must change the picture and one Undo must bring back
// exactly the picture from before.

const TOOLS = [
  "pencil",
  "line",
  "square",
  "circle",
  "brush",
  "jumble",
  "paintcan",
  "eraser",
  "text",
  "stamp",
  "truck",
];

// Options that by design need more than one drag. Each has its own test elsewhere,
// or is a page-turning button rather than a drawing option.
const NOT_ONE_DRAG = new Set([
  "XY to XY", // kid-proof.spec.ts
  "Picture In A Picture", // first drag frames the picture, second places it
  "prev row",
  "next row",
  "prev stamp pack",
  "next stamp pack",
  "Edit Stamp", // stamps.spec.ts
  "My Hidden Pictures", // hidden-picture-upload.spec.ts
  "Clear search",
]);

async function seedPicture(page: Page) {
  await page.evaluate(() => {
    const D = window.KiddoPaint.Display;
    const c = D.main_context;
    c.save();
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    const sky = c.createLinearGradient(0, 0, 1300, 650);
    sky.addColorStop(0, "#e22");
    sky.addColorStop(0.5, "#fd3");
    sky.addColorStop(1, "#26c");
    c.fillStyle = sky;
    c.fillRect(0, 0, 1300, 650);
    c.fillStyle = "#183";
    c.fillRect(300, 150, 500, 300);
    c.restore();
    D.undoData = [];
    D.redoData = [];
  });
}

const picture = (page: Page) =>
  page.evaluate(() => window.KiddoPaint.Display.main_canvas.toDataURL());

async function dragAcrossPicture(page: Page) {
  const box = (await page.locator("#tmpCanvas").boundingBox())!;
  const at = (u: number, v: number) =>
    [box.x + box.width * u, box.y + box.height * v] as const;
  await page.mouse.move(...at(0.3, 0.4));
  await page.mouse.down();
  await page.mouse.move(...at(0.45, 0.6), { steps: 5 });
  await page.mouse.move(...at(0.65, 0.45), { steps: 5 });
  await page.mouse.up();
}

for (const tool of TOOLS) {
  test(`${tool}: every option draws, and one Undo takes it back`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const crashes: string[] = [];
    page.on("pageerror", (error) => crashes.push(error.message));
    await initializeKidPix(page);
    await page.click(`#${tool}`);

    const menu = tool === "text" ? "#texttoolbar" : "#genericsubmenu";
    // Two text buttons turn the page of letters and mute the voice.
    const buttons = page.locator(
      `${menu} button:visible:not(#alnext):not(#speechmute)`,
    );
    const count = await buttons.count();
    expect(count).toBeGreaterThan(5);

    const broken: string[] = [];
    for (let i = 0; i < count; i++) {
      const button = buttons.nth(i);
      const name =
        (await button.getAttribute("title")) || (await button.textContent()) || "";
      if (NOT_ONE_DRAG.has(name)) continue;

      await seedPicture(page);
      const before = await picture(page);
      await button.click();
      // The red border is how a child who can't read sees what is picked.
      const picked = await button.evaluate((el) => (el as HTMLElement).style.borderColor);
      if (picked !== "red") broken.push(`${name}: not shown as picked`);
      if (tool === "stamp") {
        await page.waitForFunction(() => !window.KiddoPaint.Sprite.selecting);
      }
      await dragAcrossPicture(page);
      // Explosions and doors play out over several seconds.
      await page.waitForFunction(() => !window.KiddoPaint.Display.effect);
      await page.waitForFunction(() => window.KiddoPaint.Display.undoOn);

      if ((await picture(page)) === before) broken.push(`${name}: drew nothing`);
      await page.evaluate(() => window.KiddoPaint.Display.undo());
      if ((await picture(page)) !== before) {
        broken.push(`${name}: one Undo did not bring the picture back`);
      }
    }
    expect(broken).toEqual([]);
    expect(crashes).toEqual([]);
  });
}
