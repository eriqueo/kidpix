import { expect, Page, test } from "@playwright/test";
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

const DAY = 24 * 60 * 60 * 1000;

async function record(page: Page) {
  await page.getByRole("button", { name: "Tools" }).tap();
  await page.locator("#record-sound").tap();
  const stop = page.locator("#kp-recording-stop");
  await expect(stop).toBeVisible();
  await page.waitForTimeout(500);
  await stop.tap();
  await expect(page.locator("#kp-sound-badge")).toBeVisible();
}

test("clearing in one tab does not take the sound off the drawing in another", async ({
  page,
}) => {
  await initializeKidPix(page);
  await record(page);
  const other = await page.context().newPage();
  await initializeKidPix(other);
  await other.evaluate(() => window.KiddoPaint.Display.clearAll());
  await other.close();

  await page.locator("#tmpCanvas").tap();
  await page.reload();
  await expect(page.locator("#kp-sound-badge")).toBeVisible();
});

test("a sound recorded in one tab shows on the same drawing in another", async ({ page }) => {
  await initializeKidPix(page);
  const other = await page.context().newPage();
  await initializeKidPix(other);
  await record(page);
  await other.locator("#tmpCanvas").tap();
  await other.reload();
  await expect(other.locator("#kp-sound-badge")).toBeVisible();
});

test("a sound recorded while the picture is counting down survives a reload", async ({
  page,
}) => {
  await initializeKidPix(page);
  await page.evaluate(() => {
    window.KiddoPaint.Current.tool = window.KiddoPaint.Tools.EraserCountDown;
  });
  await page.getByRole("button", { name: "Tools" }).tap();
  await page.locator("#record-sound").tap();
  const stop = page.locator("#kp-recording-stop");
  await expect(stop).toBeVisible();
  await page.locator("#tmpCanvas").tap({ position: { x: 5, y: 5 } });
  await page.waitForFunction(() => window.KiddoPaint.Display.effect);
  await page.waitForTimeout(300);
  await stop.tap();
  await expect(page.locator("#kp-sound-badge")).toBeVisible();
  expect(await page.evaluate(() => Boolean(window.KiddoPaint.Display.effect))).toBe(true);
  await page.reload();
  await expect(page.locator("#kp-sound-badge")).toBeVisible();
});

test("a week-old recording survives a second tab right after a clear", async ({ page }) => {
  await initializeKidPix(page);
  await record(page);
  // As if it had been recorded ten days ago.
  await page.evaluate(
    (age) =>
      new Promise<void>((resolve) => {
        indexedDB.open("kiddopaint-sound").onsuccess = (opened) => {
          const db = (opened.target as IDBOpenDBRequest).result;
          const tx = db.transaction("sounds", "readwrite");
          tx.objectStore("sounds").openCursor().onsuccess = (event) => {
            const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
            if (cursor) cursor.update({ ...cursor.value, savedAt: Date.now() - age });
          };
          tx.oncomplete = () => (db.close(), resolve());
        };
      }),
    10 * DAY,
  );
  await page.evaluate(() => window.KiddoPaint.Display.clearAll());
  await page.waitForTimeout(300);
  const other = await page.context().newPage();
  await initializeKidPix(other);
  await other.close();
  await page.evaluate(() => window.KiddoPaint.Display.undo());
  await page.getByRole("button", { name: "Tools" }).tap();
  await page.locator("#play-sound").tap();
  await page.waitForFunction(
    () => window.KiddoPaint.SoundRecording._state.player.audio?.currentTime > 0,
  );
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
