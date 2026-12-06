import { describe, expect, it, vi } from "vitest";
import { wirePwaUpdateFlow } from "./pwa-registration";

function fixture(controlledAtStart: boolean, activeRegistration = false) {
  const registration = {} as ServiceWorkerRegistration;
  const register = vi.fn(async () => registration);
  const serviceWorker = Object.assign(new EventTarget(), {
    controller: controlledAtStart ? ({} as ServiceWorker) : null,
    getRegistration: async () => activeRegistration
      ? { active: {} as ServiceWorker } as ServiceWorkerRegistration
      : undefined,
    register,
  });
  function claim() {
    serviceWorker.controller = {} as ServiceWorker;
    serviceWorker.dispatchEvent(new Event("controllerchange"));
  }
  const button = document.createElement("button");
  button.hidden = true;
  const flushDrawing = vi.fn(() => true);
  const reload = vi.fn();
  const runRegistration = wirePwaUpdateFlow({
    serviceWorker,
    button,
    workerUrl: "/kidpix/sw.js",
    scope: "/kidpix/",
    flushDrawing,
    reload,
  });

  return { button, flushDrawing, claim, register, reload, runRegistration };
}

describe("PWA update flow", () => {
  it("announces an update on an uncontrolled page with an active registration", async () => {
    const { button, claim, runRegistration } = fixture(false, true);
    await runRegistration();
    claim();
    expect(button.hidden).toBe(false);
  });

  it("shows a save-first reload action when a controlled page gets a replacement", () => {
    const { button, flushDrawing, claim, reload } = fixture(true);

    claim();
    expect(button.hidden).toBe(false);

    button.click();
    expect(button.disabled).toBe(true);
    expect(flushDrawing).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
    expect(flushDrawing.mock.invocationCallOrder[0]).toBeLessThan(reload.mock.invocationCallOrder[0]);
  });

  it("announces a later update after the first claim", () => {
    const { button, claim } = fixture(false);
    claim();
    expect(button.hidden).toBe(true);
    claim();
    expect(button.hidden).toBe(false);
  });

  it("keeps the drawing open when it cannot save and permits retry", () => {
    const { button, flushDrawing, claim, reload } = fixture(true);
    flushDrawing.mockReturnValueOnce(false);
    claim();
    button.click();
    expect(reload).not.toHaveBeenCalled();
    expect(button.disabled).toBe(false);
    button.click();
    expect(reload).toHaveBeenCalledOnce();
  });

  it("registers the base-scoped worker without HTTP-cache reuse", async () => {
    const { register, runRegistration } = fixture(false);

    await runRegistration();

    expect(register).toHaveBeenCalledWith("/kidpix/sw.js", {
      scope: "/kidpix/",
      updateViaCache: "none",
    });
  });
});
