import { test, expect } from "@playwright/test";
import {
  initializeKidPix,
  setupConsoleErrorMonitoring,
  selectTool,
  getSubtools,
  selectSubtool,
  assertNoConsoleErrors,
} from "./shared/tool-helpers";

const TOOL_ID = "pencil";

test.describe("Pencil Tool Tests", () => {
  test.beforeEach(async ({ page }) => {
    await initializeKidPix(page);
  });

  test("twenty quick taps each leave a dot", async ({ page }) => {
    const canvas = page.locator("#tmpCanvas");
    const box = (await canvas.boundingBox())!;
    expect(box.width).toBeGreaterThan(600);
    expect(box.height).toBeGreaterThan(300);
    const main = () =>
      page.evaluate(() => window.KiddoPaint.Display.main_canvas.toDataURL());
    let before = await main();
    for (let i = 0; i < 20; i++) {
      await page.mouse.click(box.x + 40 + i * 25, box.y + box.height / 2);
      const after = await main();
      expect(after).not.toBe(before);
      before = after;
    }
  });

  test("multi-selection support (size + texture)", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);

    await selectTool(page, TOOL_ID);
    const subtoolButtons = await getSubtools(page);

    // Select different size (size 1, index 0)
    await selectSubtool(page, 0);

    // Size 1 should be highlighted, Size 3 should not
    await expect(subtoolButtons.nth(0)).toHaveCSS(
      "border-color",
      "rgb(255, 0, 0)",
    );
    await expect(subtoolButtons.nth(2)).not.toHaveCSS(
      "border-color",
      "rgb(255, 0, 0)",
    );

    // But texture selection should remain unchanged (solid texture, index 7)
    await expect(subtoolButtons.nth(7)).toHaveCSS(
      "border-color",
      "rgb(255, 0, 0)",
    );

    // Select different texture (index 8)
    await selectSubtool(page, 8);

    // New texture should be selected, old texture should not
    await expect(subtoolButtons.nth(8)).toHaveCSS(
      "border-color",
      "rgb(255, 0, 0)",
    );
    await expect(subtoolButtons.nth(7)).not.toHaveCSS(
      "border-color",
      "rgb(255, 0, 0)",
    );

    // Size selection should remain unchanged
    await expect(subtoolButtons.nth(0)).toHaveCSS(
      "border-color",
      "rgb(255, 0, 0)",
    );

    assertNoConsoleErrors(consoleErrors, "multi-selection");
  });
});
