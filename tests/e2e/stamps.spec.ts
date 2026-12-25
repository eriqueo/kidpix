import { test, expect } from "@playwright/test";
import {
  initializeKidPix,
  setupConsoleErrorMonitoring,
  selectTool,
  getSubtools,
  testCanvasClick,
  assertNoConsoleErrors,
} from "./shared/tool-helpers";

const TOOL_ID = "stamp";

function getStampButtons(page: Parameters<typeof getSubtools>[0]) {
  return page.locator("#genericsubmenu button.stamp-button:has(img.sprite)");
}

function getStampControl(
  page: Parameters<typeof getSubtools>[0],
  title: string,
) {
  return page.locator(
    `#genericsubmenu button.stamp-button[title="${title}"]`,
  );
}

test.describe("Stamp Tool Tests", () => {
  test.beforeEach(async ({ page }) => {
    await initializeKidPix(page);
  });

  test("navigation buttons exist with correct labels", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);
    const prevRowBtn = getStampControl(page, "prev row");
    const nextRowBtn = getStampControl(page, "next row");
    const prevPackBtn = getStampControl(page, "prev stamp pack");
    const nextPackBtn = getStampControl(page, "next stamp pack");

    // Verify buttons exist and have correct titles
    await expect(prevRowBtn).toHaveAttribute("title", "prev row");
    await expect(nextRowBtn).toHaveAttribute("title", "next row");
    await expect(prevPackBtn).toHaveAttribute("title", "prev stamp pack");
    await expect(nextPackBtn).toHaveAttribute("title", "next stamp pack");

    assertNoConsoleErrors(consoleErrors, "navigation buttons");
  });

  test("next row navigation works", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    // Get initial row from KiddoPaint.Sprite.page
    const initialRow = await page.evaluate(() => window.KiddoPaint.Sprite.page);

    // Click next row button
    const nextRowBtn = getStampControl(page, "next row");
    await nextRowBtn.click();

    // Verify row changed
    const newRow = await page.evaluate(() => window.KiddoPaint.Sprite.page);
    expect(newRow).toBe((initialRow + 1) % 8); // 8 rows total (0-7)

    assertNoConsoleErrors(consoleErrors, "next row navigation");
  });

  test("prev row navigation works", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    // Get initial row from KiddoPaint.Sprite.page
    const initialRow = await page.evaluate(() => window.KiddoPaint.Sprite.page);

    // Click prev row button
    const prevRowBtn = getStampControl(page, "prev row");
    await prevRowBtn.click();

    // Verify row changed
    const newRow = await page.evaluate(() => window.KiddoPaint.Sprite.page);
    const expectedRow = initialRow === 0 ? 7 : initialRow - 1;
    expect(newRow).toBe(expectedRow);

    assertNoConsoleErrors(consoleErrors, "prev row navigation");
  });

  test("next stamp pack navigation works", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    // Get initial sheet from KiddoPaint.Sprite.sheetPage
    const initialSheet = await page.evaluate(
      () => window.KiddoPaint.Sprite.sheetPage,
    );

    // Click next stamp pack button
    const nextPackBtn = getStampControl(page, "next stamp pack");
    await nextPackBtn.click();

    // Verify sheet changed
    const newSheet = await page.evaluate(
      () => window.KiddoPaint.Sprite.sheetPage,
    );
    const sheetsLength = await page.evaluate(
      () => window.KiddoPaint.Sprite.sheets.length,
    );
    expect(newSheet).toBe((initialSheet + 1) % sheetsLength);

    assertNoConsoleErrors(consoleErrors, "next stamp pack navigation");
  });

  test("prev stamp pack navigation works", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    // Get initial sheet from KiddoPaint.Sprite.sheetPage
    const initialSheet = await page.evaluate(
      () => window.KiddoPaint.Sprite.sheetPage,
    );

    // Click prev stamp pack button
    const prevPackBtn = getStampControl(page, "prev stamp pack");
    await prevPackBtn.click();

    // Verify sheet changed
    const newSheet = await page.evaluate(
      () => window.KiddoPaint.Sprite.sheetPage,
    );
    const sheetsLength = await page.evaluate(
      () => window.KiddoPaint.Sprite.sheets.length,
    );
    const expectedSheet = initialSheet === 0 ? sheetsLength - 1 : initialSheet - 1;
    expect(newSheet).toBe(expectedSheet);

    assertNoConsoleErrors(consoleErrors, "prev stamp pack navigation");
  });

  test("stamp hover-text shows correct names", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    // On page load, first stamp should be 'palm tree'
    const subtoolButtons = getStampButtons(page);
    await expect(subtoolButtons.nth(0)).toHaveAttribute("title", "palm tree");

    // Last stamp in row (14th stamp, index 13) should be 'coffee cup'
    await expect(subtoolButtons.nth(13)).toHaveAttribute("title", "coffee cup");

    // Click 'next row' button
    const nextRowBtn = getStampControl(page, "next row");
    await nextRowBtn.click();

    // After clicking next row, first stamp should be 'traffic light'
    const subtoolButtons2 = getStampButtons(page);
    await expect(subtoolButtons2.nth(0)).toHaveAttribute("title", "traffic light");

    // Click 'next stamp pack' button
    const nextPackBtn = getStampControl(page, "next stamp pack");
    await nextPackBtn.click();

    // After clicking next stamp pack, first stamp should be 'red ant'
    const subtoolButtons3 = getStampButtons(page);
    await expect(subtoolButtons3.nth(0)).toHaveAttribute("title", "red ant");

    assertNoConsoleErrors(consoleErrors, "stamp hover-text");
  });

  test("stamp names are displayed as text beneath stamps", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    // Verify first stamp has visible text "palm tree" inside the button
    const subtoolButtons = getStampButtons(page);
    const firstStampText = subtoolButtons.nth(0).locator(".stamp-name");
    await expect(firstStampText).toHaveText("palm tree");

    // Verify third stamp has visible text "brown dog"
    const thirdStampText = subtoolButtons.nth(2).locator(".stamp-name");
    await expect(thirdStampText).toHaveText("brown dog");

    // Navigation buttons SHOULD now have stamp-name elements
    const prevRowBtn = getStampControl(page, "prev row");
    const nextRowBtn = getStampControl(page, "next row");
    const prevPackBtn = getStampControl(page, "prev stamp pack");
    const nextPackBtn = getStampControl(page, "next stamp pack");

    await expect(prevRowBtn.locator(".stamp-name")).toHaveText("prev row");
    await expect(nextRowBtn.locator(".stamp-name")).toHaveText("next row");
    await expect(prevPackBtn.locator(".stamp-name")).toHaveText(
      "prev stamp pack",
    );
    await expect(nextPackBtn.locator(".stamp-name")).toHaveText(
      "next stamp pack",
    );

    assertNoConsoleErrors(consoleErrors, "stamp names display");
  });

  test("stamp buttons have custom size", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    const subtoolButtons = page.locator(
      "#genericsubmenu button.stamp-button",
    );
    const subtoolCount = await subtoolButtons.count();

    // All stamp buttons (stamps + navigation) should have stamp-button class
    for (let i = 0; i < subtoolCount; i++) {
      const button = subtoolButtons.nth(i);
      await expect(button).toHaveClass(/stamp-button/);
    }

    // Verify first stamp button has correct dimensions (60px × 80px)
    const firstButton = subtoolButtons.nth(0);
    const box = await firstButton.boundingBox();
    expect(box?.width).toBe(60);
    expect(box?.height).toBe(80);

    // Verify navigation button also has correct dimensions
    const navButton = subtoolButtons.nth(subtoolCount - 1);
    const navBox = await navButton.boundingBox();
    expect(navBox?.width).toBe(60);
    expect(navBox?.height).toBe(80);

    assertNoConsoleErrors(consoleErrors, "stamp button size");
  });

  test("search box is present with correct styling", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    // Verify search input exists
    const searchInput = page.locator("#stamp-search");
    await expect(searchInput).toBeVisible();

    // Verify placeholder text
    await expect(searchInput).toHaveAttribute("placeholder", "Search stamps...");

    // Verify autocomplete is off
    await expect(searchInput).toHaveAttribute("autocomplete", "off");

    // Verify it's a text input
    await expect(searchInput).toHaveAttribute("type", "text");

    // Verify CSS styling
    await expect(searchInput).toHaveCSS("border-width", "2px");
    await expect(searchInput).toHaveCSS("font-size", "14px");

    assertNoConsoleErrors(consoleErrors, "search box styling");
  });

  test("clear search button clears the search box", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    // Verify clear button exists
    const clearButton = page.locator("#stamp-search-clear");
    await expect(clearButton).toBeVisible();

    // Type in search box
    const searchInput = page.locator("#stamp-search");
    await searchInput.fill("tree");

    // Verify search box has text
    await expect(searchInput).toHaveValue("tree");

    // Click clear button
    await clearButton.click();

    // Verify search box is now empty
    await expect(searchInput).toHaveValue("");

    assertNoConsoleErrors(consoleErrors, "clear search button");
  });

  test("ESC key clears search when focused", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    const searchInput = page.locator("#stamp-search");

    // Type in search box
    await searchInput.fill("tree");
    await expect(searchInput).toHaveValue("tree");

    // Press ESC key
    await searchInput.press("Escape");

    // Verify search box is cleared
    await expect(searchInput).toHaveValue("");

    assertNoConsoleErrors(consoleErrors, "ESC key clears search");
  });

  test("slash key focuses search box", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    const searchInput = page.locator("#stamp-search");

    // Verify search box is not focused initially
    await expect(searchInput).not.toBeFocused();

    // Press "/" key on the page
    await page.keyboard.press("/");

    // Verify search box is now focused
    await expect(searchInput).toBeFocused();

    // Verify the "/" character was NOT typed into the search box
    await expect(searchInput).toHaveValue("");

    assertNoConsoleErrors(consoleErrors, "slash key focuses search");
  });

  test("search for 'tree' returns 17 results with correct metadata", async ({
    page,
  }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    const searchInput = page.locator("#stamp-search");

    // Type "tree" in search box
    await searchInput.fill("tree");

    // Wait a moment for search to execute
    await page.waitForTimeout(200);

    // Get all stamp buttons (excluding clear button)
    const subtoolButtons = getStampButtons(page);
    const subtoolCount = await subtoolButtons.count();

    // Should have 17 stamps with "tree" in the name
    expect(subtoolCount).toBe(17);

    // Verify first result is "palm tree" from kidpix-spritesheet-0.png, row 1, col 1
    const firstStamp = subtoolButtons.nth(0);
    await expect(firstStamp).toHaveAttribute("title", "palm tree");

    // Verify the stamp has the correct metadata by checking if it works when clicked
    // (The full metadata is in the handler, hard to test directly)

    assertNoConsoleErrors(consoleErrors, "tree search");
  });

  test("click search result sets it as active and draws on canvas", async ({
    page,
  }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    const searchInput = page.locator("#stamp-search");

    // Search for "tree"
    await searchInput.fill("tree");
    await page.waitForTimeout(200);

    const subtoolButtons = getStampButtons(page);

    // Click the first search result (palm tree)
    await subtoolButtons.nth(0).click();

    // Verify it's highlighted with red border
    await expect(subtoolButtons.nth(0)).toHaveCSS("border-color", "rgb(255, 0, 0)");

    // Click on canvas to draw the stamp (use helper to click on tmpCanvas)
    await testCanvasClick(page, { x: 200, y: 200 });

    // Wait for stamp to be drawn
    await page.waitForTimeout(100);

    // Verify something was drawn by checking canvas is not blank
    // (We can't easily verify the exact stamp image, but we can verify the tool worked)
    const hasDrawing = await page.evaluate(() => {
      const canvas = document.getElementById("kiddopaint") as HTMLCanvasElement;
      const ctx = canvas.getContext("2d");
      if (!ctx) return false;
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      // Check if any pixel is non-white (has been drawn on)
      for (let i = 0; i < imageData.data.length; i += 4) {
        if (
          imageData.data[i] !== 255 ||
          imageData.data[i + 1] !== 255 ||
          imageData.data[i + 2] !== 255
        ) {
          return true;
        }
      }
      return false;
    });

    expect(hasDrawing).toBe(true);

    assertNoConsoleErrors(consoleErrors, "search result click and draw");
  });

  test("clearing search returns to default view", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    const searchInput = page.locator("#stamp-search");
    const clearButton = page.locator("#stamp-search-clear");

    // Search for "tree"
    await searchInput.fill("tree");
    await page.waitForTimeout(200);

    // Verify we have search results (17 stamps)
    let subtoolButtons = getStampButtons(page);
    let subtoolCount = await subtoolButtons.count();
    expect(subtoolCount).toBe(17);

    // Clear the search
    await clearButton.click();
    await page.waitForTimeout(200);

    // Verify we're back to the 14 real stamps plus four navigation controls.
    subtoolButtons = page.locator("#genericsubmenu button.stamp-button");
    subtoolCount = await subtoolButtons.count();
    expect(subtoolCount).toBe(18); // 14 stamps + 4 navigation controls

    // Verify navigation buttons are present
    await expect(getStampControl(page, "next stamp pack")).toBeVisible();

    assertNoConsoleErrors(consoleErrors, "clear search");
  });

  test("search results counter displays correct count", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    const searchInput = page.locator("#stamp-search");
    const resultsCounter = page.locator("#stamp-search-results");

    // Initially, counter should not be visible (or show empty state)
    await expect(resultsCounter).toHaveText("");

    // Search for "tree" - should show 17 results
    await searchInput.fill("tree");
    await page.waitForTimeout(200);

    await expect(resultsCounter).toBeVisible();
    await expect(resultsCounter).toHaveText("17 results for 'tree'");

    // Search for something with 2 results
    await searchInput.fill("palm tree");
    await page.waitForTimeout(200);

    await expect(resultsCounter).toHaveText("2 results for 'palm tree'");

    // Search for something with no results
    await searchInput.fill("xyzzyzyx");
    await page.waitForTimeout(200);

    await expect(resultsCounter).toHaveText("0 results for 'xyzzyzyx'");

    // Clear search - counter should be empty again
    const clearButton = page.locator("#stamp-search-clear");
    await clearButton.click();
    await page.waitForTimeout(200);

    await expect(resultsCounter).toHaveText("");

    assertNoConsoleErrors(consoleErrors, "search results counter");
  });

  test("stamp names highlight matching substring", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    const searchInput = page.locator("#stamp-search");

    // Search for "tree"
    await searchInput.fill("tree");
    await page.waitForTimeout(200);

    // Get stamp buttons
    const subtoolButtons = getStampButtons(page);

    // Check first stamp (should be "palm tree")
    const firstStamp = subtoolButtons.nth(0);
    await expect(firstStamp).toHaveAttribute("title", "palm tree");

    // Get the stamp name text element
    const firstName = firstStamp.locator(".stamp-name");

    // The name should contain a <mark> element highlighting "tree"
    const highlightedText = firstName.locator("mark");
    await expect(highlightedText).toBeVisible();
    await expect(highlightedText).toHaveText("tree");

    // Clear search - highlighting should be removed
    const clearButton = page.locator("#stamp-search-clear");
    await clearButton.click();
    await page.waitForTimeout(200);

    // After clearing, there should be no <mark> elements
    const subtoolButtonsAfterClear = getStampButtons(page);
    const firstStampAfterClear = subtoolButtonsAfterClear.nth(0);
    const firstNameAfterClear = firstStampAfterClear.locator(".stamp-name");
    const highlightAfterClear = firstNameAfterClear.locator("mark");
    await expect(highlightAfterClear).toHaveCount(0);

    assertNoConsoleErrors(consoleErrors, "stamp name highlighting");
  });

  test("Edit Stamp never opens the stamp picked before a slow one", async ({ page }) => {
    await selectTool(page, TOOL_ID);
    await page.waitForFunction(() => window.KiddoPaint.Sprite.selected);
    await page.evaluate(() => {
      const K = window.KiddoPaint;
      const real = window.Image;
      // The next stamp's sheet takes until __arrive() to load.
      (window as any).Image = function () {
        const img = new real();
        Object.defineProperty(img, "src", {
          set(url: string) {
            (window as any).__arrive = () => img.setAttribute("src", url);
          },
        });
        return img;
      };
      K.Sprite.select(K.Sprite.sheets[0], 0, 5);
      window.Image = real;
    });
    await page.locator("#editstamp").click();
    const editor = page.getByRole("dialog", { name: "Edit Stamp" });
    await expect(editor).toHaveCount(0);

    await page.evaluate(() => (window as any).__arrive());
    await page.waitForFunction(() => !window.KiddoPaint.Sprite.selecting);
    await page.locator("#editstamp").click();
    await expect(editor).toBeVisible();
  });

  test("Edit Stamp remains available when the stamp submenu rebuilds", async ({
    page,
  }) => {
    await selectTool(page, TOOL_ID);

    const editStamp = page.locator("#editstamp");
    await expect(editStamp).toBeVisible();

    await getStampControl(page, "next row").click();
    await expect(editStamp).toBeVisible();

    await page.locator("#stamp-search").fill("tree");
    await expect(editStamp).toBeVisible();

    await page.locator("#stamp-search-clear").click();
    await expect(editStamp).toBeVisible();
  });

  test("an edited stamp is the one that gets stamped, and is kept after a reload", async ({
    page,
  }) => {
    const redAtCenter = () =>
      page.evaluate(() => {
        const { data } = window.KiddoPaint.Display.main_context.getImageData(618, 293, 64, 64);
        let red = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] === 255 && data[i + 1] === 0 && data[i + 2] === 0) red++;
        }
        return red;
      });
    const stampOnWhite = async () => {
      await page.evaluate(() => {
        const D = window.KiddoPaint.Display;
        D.main_context.fillStyle = "#fff";
        D.main_context.fillRect(0, 0, 1300, 650);
      });
      const box = (await page.locator("#tmpCanvas").boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    const chooseStampTool = async () => {
      await selectTool(page, TOOL_ID);
      await page.waitForFunction(() => window.KiddoPaint.Sprite.selected);
    };

    await chooseStampTool();
    await stampOnWhite();
    expect(await redAtCenter()).toBe(0); // the first stamp is a green palm tree

    // The editor opens on the stamp itself, not on an empty grid.
    await page.click("#editstamp");
    expect(
      await page.evaluate(() =>
        window.KiddoPaint.StampEditor.Modal._state().grid.pixels.flat().some(Boolean),
      ),
    ).toBe(true);

    await page.click('.stamp-editor-swatches button[title="rgb(255, 0, 0)"]');
    const grid = (await page.locator("#stamp-editor-modal canvas").boundingBox())!;
    await page.mouse.move(grid.x + 5, grid.y + 5);
    await page.mouse.down();
    await page.mouse.move(grid.x + grid.width - 5, grid.y + grid.height - 5);
    await page.mouse.up();
    await page.click(".stamp-editor-save");

    // 32 squares corner to corner, drawn twice as big: no gaps from the fast drag.
    await stampOnWhite();
    expect(await redAtCenter()).toBe(32 * 4);

    await page.reload();
    await chooseStampTool();
    await stampOnWhite();
    expect(await redAtCenter()).toBe(32 * 4);

    // The original is one button away.
    await page.click("#editstamp");
    await page.click('[title="Put the first picture back"]');
    await page.click(".stamp-editor-save");
    await stampOnWhite();
    expect(await redAtCenter()).toBe(0);
  });
});
