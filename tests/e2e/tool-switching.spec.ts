import { test, expect } from "@playwright/test";
import {
  initializeKidPix,
  setupConsoleErrorMonitoring,
  selectTool,
  getSubtools,
  selectSubtool,
  assertNoConsoleErrors,
} from "./shared/tool-helpers";
import { TOOL_DEFINITIONS } from "./shared/test-fixtures";

// Tool buttons rebuild the submenu and re-highlight fixed default indices on every
// click (js/init/kiddopaint.js init_tool_bar, js/init/submenus.js show_generic_submenu).
// Remembering a tool's last subtool is not implemented.

test.describe("Tool Switching and Persistence Tests", () => {
  test.beforeEach(async ({ page }) => {
    await initializeKidPix(page);
  });

  test("basic tool switching workflow", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);

    // Test switching between all tools
    for (const toolDef of TOOL_DEFINITIONS) {
      await selectTool(page, toolDef.id);

      // Text renders its subtools in #texttoolbar, not #genericsubmenu
      // (js/init/kiddopaint.js text handler; see text.spec.ts), so the generic
      // subtool helper does not apply to it.
      if (toolDef.hasSubtools && toolDef.id !== "text") {
        const subtoolButtons = await getSubtools(page);
        const subtoolCount = await subtoolButtons.count();

        // Select first subtool if available
        if (subtoolCount > 0) {
          await selectSubtool(page, 0);
        }
      }
    }

    assertNoConsoleErrors(consoleErrors, "basic tool switching");
  });

  test("rapid tool switching stress test", async ({ page }) => {
    const consoleErrors = setupConsoleErrorMonitoring(page);

    // Rapidly switch between tools
    const switchSequence = [
      "pencil",
      "brush",
      "jumble",
      "line",
      "square",
      "circle",
      "paintcan",
    ];

    for (let round = 0; round < 3; round++) {
      for (const toolId of switchSequence) {
        await selectTool(page, toolId);

        // Quick subtool selection if available
        if (TOOL_DEFINITIONS.find((t) => t.id === toolId)?.hasSubtools) {
          const subtoolButtons = await getSubtools(page);
          const subtoolCount = await subtoolButtons.count();
          if (subtoolCount > 1) {
            await selectSubtool(page, 1);
          }
        }
      }
    }

    assertNoConsoleErrors(consoleErrors, "rapid tool switching");
  });
});
