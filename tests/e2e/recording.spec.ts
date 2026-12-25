import { expect, test } from "@playwright/test";
import { initializeKidPix } from "./shared/tool-helpers";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  permissions: ["microphone"],
  launchOptions: {
    executablePath: process.env.KIDPIX_CHROMIUM || undefined,
    args: [
      "--mute-audio",
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
    ],
  },
});

test("a recording can be stopped from the picture, and Undo after a clear brings it back", async ({
  page,
}) => {
  await initializeKidPix(page);
  await page.getByRole("button", { name: "Tools" }).tap();
  await page.locator("#record-sound").tap();

  // On a phone the drawer has closed over the Record button, so the red light on the
  // picture is the only way to stop.
  const stop = page.locator("#kp-recording-stop");
  await expect(stop).toBeVisible();
  await page.waitForTimeout(800);
  await stop.tap();
  await expect(stop).toBeHidden();
  const badge = page.locator("#kp-sound-badge");
  await expect(badge).toBeVisible();

  await page.evaluate(() => window.KiddoPaint.Display.clearAll());
  // A second tab opening must not throw away what Undo here can still bring back.
  const otherTab = await page.context().newPage();
  await initializeKidPix(otherTab);
  await otherTab.close();

  await expect(badge).toBeHidden();
  await page.evaluate(() => window.KiddoPaint.Display.undo());
  await expect(badge).toBeVisible();

  await page.getByRole("button", { name: "Tools" }).tap();
  await page.locator("#play-sound").tap();
  await page.waitForFunction(
    () => window.KiddoPaint.SoundRecording._state.player.audio?.currentTime > 0,
  );
});
