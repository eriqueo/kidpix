import { test, expect } from "@playwright/test";
import {
  initializeKidPix,
  setupConsoleErrorMonitoring,
  selectTool,
  getSubtools,
  assertNoConsoleErrors,
} from "./shared/tool-helpers";

const TOOL_ID = "truck";

test.describe("Truck Tool Tests", () => {
  test.beforeEach(async ({ page }) => {
    await initializeKidPix(page);
  });

  test("subtool labels are descriptive and unique", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);
    await selectTool(page, TOOL_ID);

    const subtoolButtons = await getSubtools(page);
    const subtoolCount = await subtoolButtons.count();

    // Expected sequence of hover texts
    const expectedTitles = [
      "Truck Square 50",
      "Truck Square 25",
      "Truck Square 10",
      "Truck Square 5",
      "Truck Square 1",
      "Truck 50×25",
      "Truck 25×10",
      "Truck 10×5",
      "Truck 5×2",
      "Truck 25×50",
      "Truck 10×25",
      "Truck 5×10",
      "Truck 2×5",
    ];

    expect(subtoolCount).toBe(expectedTitles.length);

    // Verify each subtool has the correct title attribute
    for (let i = 0; i < expectedTitles.length; i++) {
      await expect(subtoolButtons.nth(i)).toHaveAttribute(
        "title",
        expectedTitles[i],
      );
    }

    assertNoConsoleErrors(consoleErrors, "subtool labels");
  });
});
