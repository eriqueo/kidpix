import { test, expect } from "@playwright/test";

// "Small Kids Mode" — the kid-proof lockdown driven by the ?kidsMode=1 query
// param and persisted in localStorage. See js/util/kids-mode.js.

test.describe("Small Kids Mode", () => {
  test("?kidsMode=1 adds the kids-mode body class and hides the tool-options submenu + chrome", async ({
    page,
  }) => {
    await page.goto("/?kidsMode=1");
    await page.waitForLoadState("networkidle");
    await page.waitForSelector("#tmpCanvas", { timeout: 10000 });

    // body class is on
    await expect(page.locator("body")).toHaveClass(/kids-mode/);

    // Tool-options submenu is hidden
    const subtoolbars = page.locator("#subtoolbars");
    await expect(subtoolbars).toBeHidden();

    // Top frame chrome is hidden
    await expect(page.locator("#titlebar")).toBeHidden();
    await expect(page.locator("#statusbar")).toBeHidden();

    // Tools that a four-year-old shouldn't be able to switch into are gone
    await expect(page.locator("#mainbar > button#pencil")).toBeHidden();
    await expect(page.locator("#mainbar > button#eraser")).toBeHidden();

    // Save / Undo / Redo are still reachable
    await expect(page.locator("#mainbar > button#save")).toBeVisible();
    await expect(page.locator("#mainbar > button#undo")).toBeVisible();

    // Canvas is still there and drawable
    await expect(page.locator("#kiddopaint")).toBeVisible();
  });

  test("without ?kidsMode=1 the chrome is still visible (default off)", async ({
    page,
  }) => {
    // Clear any leaked localStorage state from a prior test.
    await page.goto("/?kidsMode=0");
    await page.waitForLoadState("networkidle");
    await page.waitForSelector("#tmpCanvas", { timeout: 10000 });

    await expect(page.locator("body")).not.toHaveClass(/kids-mode/);
    await expect(page.locator("#subtoolbars")).toBeVisible();
    await expect(page.locator("#titlebar")).toBeVisible();
  });

  test("kids mode disables keyboard shortcuts", async ({ page }) => {
    await page.goto("/?kidsMode=1");
    await page.waitForLoadState("networkidle");
    await page.waitForSelector("#tmpCanvas", { timeout: 10000 });

    // KiddoPaint.Settings.isKeyboardShortcutsEnabled() must report false while
    // kids mode is on, no matter what the underlying value is.
    const result = await page.evaluate(() => {
      const KP = (window as unknown as { KiddoPaint: any }).KiddoPaint;
      return {
        kidsModeOn: KP.KidsMode.isEnabled() as boolean,
        kbEnabled: KP.Settings.isKeyboardShortcutsEnabled() as boolean,
      };
    });
    expect(result.kidsModeOn).toBe(true);
    expect(result.kbEnabled).toBe(false);
  });
});
