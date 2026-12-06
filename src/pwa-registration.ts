const UPDATE_READY_BUTTON_ID = "pwa-update-ready-btn";
const REGISTRATION_ERROR_CODE = "PWA_REGISTRATION_FAILED";

type ServiceWorkerPort = Pick<
  ServiceWorkerContainer,
  "controller" | "addEventListener" | "getRegistration" | "register"
>;

interface UpdateFlowPorts {
  serviceWorker: ServiceWorkerPort;
  button: HTMLButtonElement;
  workerUrl: string;
  scope: string;
  flushDrawing: () => boolean;
  reload: () => void;
}

/**
 * Wire the shared worker/page update protocol and return the registration
 * effect so the composition root can schedule it after the window load event.
 */
export function wirePwaUpdateFlow({
  serviceWorker,
  button,
  workerUrl,
  scope,
  flushDrawing,
  reload,
}: UpdateFlowPorts): () => Promise<ServiceWorkerRegistration> {
  let installed = serviceWorker.controller !== null;
  serviceWorker.addEventListener("controllerchange", () => {
    if (!serviceWorker.controller) return;
    if (installed) button.hidden = false;
    installed = true;
  });

  button.addEventListener("click", () => {
    button.disabled = true;
    if (!flushDrawing()) {
      button.textContent = "Save failed — export PNG or retry";
      button.disabled = false;
      return;
    }
    reload();
  });

  return async () => {
    // A hard-reloaded page can start uncontrolled with a worker already active.
    const existing = await serviceWorker.getRegistration(scope).catch(() => undefined);
    if (existing?.active) installed = true;
    return serviceWorker.register(workerUrl, {
      scope,
      // Always revalidate the worker and its imports. Revisioned application
      // assets remain governed by Workbox's precache.
      updateViaCache: "none",
    });
  };
}

function initializePwaRegistration(): void {
  if (!("serviceWorker" in navigator)) return;

  const button = document.getElementById(UPDATE_READY_BUTTON_ID);
  if (!(button instanceof HTMLButtonElement)) return;

  const base = import.meta.env.BASE_URL;
  const register = wirePwaUpdateFlow({
    serviceWorker: navigator.serviceWorker,
    button,
    workerUrl: `${base}sw.js`,
    scope: base,
    flushDrawing: () => window.KiddoPaint.Display.flushPersist(),
    reload: () => window.location.reload(),
  });

  const registerAtBoundary = () => {
    void register().catch((error: unknown) => {
      console.error(REGISTRATION_ERROR_CODE, error);
    });
  };

  if (document.readyState === "complete") registerAtBoundary();
  else window.addEventListener("load", registerAtBoundary, { once: true });
}

initializePwaRegistration();
