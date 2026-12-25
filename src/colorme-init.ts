/**
 * Bridge: expose the core ColorMe flood-fill primitive on the legacy
 * KiddoPaint namespace so js/tools/colorme.js can call it without import.
 * Loaded after the legacy engine so KiddoPaint already exists.
 */
import { floodFill, keepLinesVisible, type FillColor } from "../core/colorme/flood-fill";
import {
  createIndexedDbStore as createSavedStore,
  createMemoryStore as createSavedMemoryStore,
  type SavedColoring,
  type SavedColoringStore,
} from "./colorme/saved-store";
import { createColorMeGallery } from "./colorme/gallery";
import page01 from "../kidpix-manual-fidelity/10-colorme-coloring-pages/01-cozy-house.png";
import page02 from "../kidpix-manual-fidelity/10-colorme-coloring-pages/02-friendly-fish.png";
import page03 from "../kidpix-manual-fidelity/10-colorme-coloring-pages/03-happy-robot.png";
import page04 from "../kidpix-manual-fidelity/10-colorme-coloring-pages/04-three-flowers.png";
import page05 from "../kidpix-manual-fidelity/10-colorme-coloring-pages/05-sunny-car.png";
import page06 from "../kidpix-manual-fidelity/10-colorme-coloring-pages/06-big-butterfly.png";
import page07 from "../kidpix-manual-fidelity/10-colorme-coloring-pages/07-little-sailboat.png";
import page08 from "../kidpix-manual-fidelity/10-colorme-coloring-pages/08-dino-stomp.png";
import page09 from "../kidpix-manual-fidelity/10-colorme-coloring-pages/09-balloon-bunch.png";
import page10 from "../kidpix-manual-fidelity/10-colorme-coloring-pages/10-curly-cat.png";

interface PageMeta {
  file: string;
  title: string;
  url: string;
  // True for user-uploaded pages (persisted in localStorage); absent for the
  // bundled set so we never re-serialize the built-in pages.
  custom?: boolean;
  // Set when the page originated from (or was saved to) the persistent saved
  // store, so a later Save updates that entry instead of duplicating it.
  savedId?: string;
}

interface ColorMeNS {
  pages: PageMeta[];
  floodFill: typeof floodFill;
  keepLinesVisible: typeof keepLinesVisible;
  // Append a user-uploaded page, persist it, and return it.
  addCustomPage: (meta: PageMeta) => PageMeta;
  // mutable runtime state set by the tool
  active: boolean;
  currentPage: PageMeta | null;
  // Store which page the saved drawing is, for after a reload.
  rememberPage: () => void;

  // --- Persistent saved coloring pages (survive reloads; see saved-store.ts) ---
  // Snapshot the given full-canvas data URL as a saved page. Pass an existing id
  // to overwrite that entry (re-saving a page you reopened); omit it to create a
  // new one. Resolves to the saved page's id. Title defaults to "My Drawing".
  saveCurrentColoring: (
    dataUrl: string,
    title?: string,
    existingId?: string,
  ) => Promise<string>;
  // Synchronous read of the last-loaded cache (for cheap UI reads).
  getSavedPages: () => SavedColoring[];
  // Re-read from the store, refresh the cache, and return it.
  reloadSavedPages: () => Promise<SavedColoring[]>;
  deleteSavedColoring: (id: string) => Promise<void>;
  // Open the "My Saved Pages" gallery modal.
  openGallery: () => void;
}

// localStorage key holding the array of user-uploaded coloring pages.
const CUSTOM_KEY = "kiddopaint_colorme_custom";

// localStorage key saying which page the persisted drawing is a coloring of.
const CURRENT_KEY = "kiddopaint_colorme_current";

// Read persisted custom pages, tolerating absent/corrupt storage.
function loadCustomPages(): PageMeta[] {
  try {
    const raw =
      typeof localStorage !== "undefined" ? localStorage.getItem(CUSTOM_KEY) : null;
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (p): p is { file?: unknown; title: unknown; url: unknown } =>
          !!p &&
          typeof (p as { title?: unknown }).title === "string" &&
          typeof (p as { url?: unknown }).url === "string",
      )
      .map((p) => ({
        file:
          typeof p.file === "string" ? p.file : String(p.title),
        title: String(p.title),
        url: String(p.url),
        custom: true,
      }));
  } catch {
    return [];
  }
}

// The 10 pages (file, title, url) — mirrors pages.json (the on-disk manifest).
// Inlined here so this module needs no JSON import; the smoke test below cross-checks both.
const pages: PageMeta[] = [
  { file: "01-cozy-house.png", title: "Cozy House", url: page01 },
  { file: "02-friendly-fish.png", title: "Friendly Fish", url: page02 },
  { file: "03-happy-robot.png", title: "Happy Robot", url: page03 },
  { file: "04-three-flowers.png", title: "Three Flowers", url: page04 },
  { file: "05-sunny-car.png", title: "Sunny Car", url: page05 },
  { file: "06-big-butterfly.png", title: "Big Butterfly", url: page06 },
  { file: "07-little-sailboat.png", title: "Little Sailboat", url: page07 },
  { file: "08-dino-stomp.png", title: "Dino Stomp", url: page08 },
  { file: "09-balloon-bunch.png", title: "Balloon Bunch", url: page09 },
  { file: "10-curly-cat.png", title: "Curly Cat", url: page10 },
];

// Persist every custom page currently in the list. Swallows quota/availability
// errors: the page still lives in memory for the session, just not across reloads.
function persistCustomPages(): void {
  try {
    if (typeof localStorage === "undefined") return;
    const customs = ns.pages
      .filter((p) => p.custom)
      .map((p) => ({ file: p.file, title: p.title, url: p.url }));
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(customs));
  } catch {
    // Storage full or unavailable — keep going with the in-memory page.
  }
}

// Persistent saved-coloring store (IndexedDB in the browser; memory fallback
// when IDB is unavailable, e.g. tests/private-mode). `savedCache` mirrors the
// store for cheap synchronous UI reads; it is refreshed on every mutation.
const savedStore: SavedColoringStore = (() => {
  try {
    return createSavedStore();
  } catch {
    return createSavedMemoryStore();
  }
})();
let savedCache: SavedColoring[] = [];

// Prefer crypto.randomUUID; fall back to a timestamp+counter id.
let idSeq = 0;
function newSavedId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return "cm-" + c.randomUUID();
  return "cm-" + Date.now().toString(36) + "-" + (idSeq++).toString(36);
}

const gallery = createColorMeGallery();

const ns: ColorMeNS = {
  pages,
  floodFill,
  keepLinesVisible,
  addCustomPage(meta: PageMeta): PageMeta {
    const stored: PageMeta = { ...meta, custom: true };
    ns.pages.push(stored);
    persistCustomPages();
    return stored;
  },
  active: false,
  currentPage: null,
  rememberPage() {
    try {
      const page = ns.currentPage;
      if (!page) localStorage.removeItem(CURRENT_KEY);
      else {
        localStorage.setItem(
          CURRENT_KEY,
          JSON.stringify({
            title: page.title,
            savedId: page.savedId,
            tile: ns.pages.includes(page),
            outlined: Boolean(page.url),
          }),
        );
      }
    } catch {
      // Storage full or unavailable — the page is only forgotten on reload.
    }
  },

  async saveCurrentColoring(dataUrl, title, existingId) {
    const id = existingId || newSavedId();
    await savedStore.put({
      id,
      title: title || "My Drawing",
      dataUrl,
      createdMs: Date.now(),
    });
    await ns.reloadSavedPages();
    return id;
  },
  getSavedPages() {
    return savedCache;
  },
  async reloadSavedPages() {
    savedCache = await savedStore.list();
    return savedCache;
  },
  async deleteSavedColoring(id) {
    await savedStore.delete(id);
    await ns.reloadSavedPages();
  },
  openGallery() {
    void gallery.open();
  },
};

// Warm the cache once the store is ready; failures leave an empty gallery.
void savedStore
  .init()
  .then(() => ns.reloadSavedPages())
  .catch(() => {});

// Merge any previously-uploaded pages so they survive reloads.
for (const cp of loadCustomPages()) {
  ns.pages.push(cp);
}

// The restored drawing is still a coloring of the page it was before the reload.
function recallPage(): PageMeta | null {
  try {
    const raw = localStorage.getItem(CURRENT_KEY);
    if (!raw || !localStorage.getItem("kiddopaint")) return null;
    const was = JSON.parse(raw);
    if (typeof was?.title !== "string") return null;
    const page: PageMeta | undefined = was.tile
      ? ns.pages.find((p) => p.title === was.title)
      : { file: "", title: was.title, url: was.outlined ? "saved" : "" };
    if (!page) return null;
    if (typeof was.savedId === "string") page.savedId = was.savedId;
    return page;
  } catch {
    return null;
  }
}
ns.currentPage = recallPage();

interface KPWithColorMe {
  ColorMe?: ColorMeNS;
}

const KP = (window as unknown as { KiddoPaint?: KPWithColorMe }).KiddoPaint;
if (KP) {
  KP.ColorMe = ns;
}

// Re-export for tests.
export { ns as colorMe, pages };
export type { PageMeta, FillColor };
