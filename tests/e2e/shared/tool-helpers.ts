import { Page, expect } from "@playwright/test";

/**
 * Shared helper functions for KidPix tool testing
 */

// Type declarations for KidPix global objects
declare global {
  interface Window {
    KiddoPaint: {
      Current: any;
      Tools: any;
      Display: any;
      Colors: any;
      Sprite: any;
      ColorMe: any;
      StampEditor: any;
      SoundRecording: any;
    };
    fisherYatesArrayShuffle: Function;
  }
}

export interface ToolDefinition {
  id: string;
  name: string;
  hasSubtools: boolean;
}

/**
 * Initialize KidPix application and wait for it to be ready.
 * We wait for #tmpCanvas to exist because it's dynamically created by
 * init_kiddo_paint() — its presence signals the app is fully initialized.
 */
export async function initializeKidPix(
  page: Page,
  opts: { pin?: boolean } = {},
): Promise<void> {
  // pin: keep the canvas at its 1:1 backing size (for pixel-parity screenshots).
  await page.goto(opts.pin ? "/?pincanvas" : "/");
  await page.waitForLoadState("networkidle");
  // Wait for the dynamically-created tmpCanvas, which signals init_kiddo_paint() has completed
  await page.waitForSelector("#tmpCanvas", { timeout: 10000 });
}

/**
 * Set up console error monitoring
 */
export function setupConsoleErrorMonitoring(page: Page): string[] {
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  // An uncaught exception is not a console message; without this it goes unseen.
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  return consoleErrors;
}

/**
 * Select a tool and verify it's highlighted
 */
export async function selectTool(page: Page, toolId: string): Promise<void> {
  await page.click(`#${toolId}`);
  const toolElement = page.locator(`#${toolId}`);
  await expect(toolElement).toHaveCSS("border-color", "rgb(255, 0, 0)");
}

/**
 * Verify subtools are visible and get subtool buttons
 * Excludes the search clear button for stamp tool
 */
export async function getSubtools(page: Page) {
  const genericSubmenu = page.locator("#genericsubmenu");
  await expect(genericSubmenu).toBeVisible();
  return page.locator("#genericsubmenu button:not(#stamp-search-clear)");
}

/**
 * Select a subtool and verify it's highlighted
 */
export async function selectSubtool(page: Page, index: number): Promise<void> {
  const subtoolButtons = await getSubtools(page);
  await subtoolButtons.nth(index).click();
  await expect(subtoolButtons.nth(index)).toHaveCSS(
    "border-color",
    "rgb(255, 0, 0)",
  );
}

/**
 * Test canvas click interaction
 */
export async function testCanvasClick(
  page: Page,
  position: { x: number; y: number } = { x: 250, y: 250 },
): Promise<void> {
  const canvas = page.locator("#tmpCanvas");
  await canvas.click({ position });
}

/**
 * Test canvas drag interaction
 */
export async function testCanvasDrag(
  page: Page,
  start: { x: number; y: number } = { x: 250, y: 250 },
  end: { x: number; y: number } = { x: 300, y: 300 },
): Promise<void> {
  const canvas = page.locator("#tmpCanvas");
  await canvas.hover({ position: start });
  await page.mouse.down();
  await canvas.hover({ position: end });
  await page.mouse.up();
}

/**
 * Verify no console errors occurred
 */
export function assertNoConsoleErrors(
  consoleErrors: string[],
  context: string,
): void {
  expect(
    consoleErrors,
    `Console errors in ${context}: ${consoleErrors.join("; ")}`,
  ).toHaveLength(0);
}
