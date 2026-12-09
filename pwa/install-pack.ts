import type { WorkboxPlugin } from "workbox-core";

const mediaTypes: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  png: "image/png",
  gif: "image/gif",
  ico: "image/x-icon",
  webp: "image/webp",
};

type Entry = { url: string; revision?: string | null };
type Members = Map<string, Blob>;

export function isInstallPack(entry: Entry) {
  return /^offline-(audio|images)-[0-9a-f]{16}\.gz$/.test(entry.url);
}

async function unpack(pack: Entry, scope: string): Promise<Members> {
  const response = await fetch(new URL(pack.url, scope), {
    integrity: "sha256-" + pack.revision,
  });
  if (!response.ok || !response.body) throw new Error("Install pack unavailable");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  const bytes = await new Response(stream).arrayBuffer();
  const headerLength = new DataView(bytes).getUint32(0, true);
  const header = new Uint8Array(bytes, 4, headerLength);
  const index: [string, number][] = JSON.parse(new TextDecoder().decode(header));
  const blob = new Blob([bytes]);
  const members: Members = new Map();
  let offset = 4 + headerLength;
  for (const [path, length] of index) {
    const type = mediaTypes[path.split(".").pop()!];
    members.set(new URL(path, scope).pathname, blob.slice(offset, offset + length, type));
    offset += length;
  }
  if (offset !== bytes.byteLength) throw new Error("Incomplete install pack");
  return members;
}

export function installPackPlugin(packs: Entry[], registration: ServiceWorkerRegistration): WorkboxPlugin {
  const installs = new WeakMap<ExtendableEvent, Map<string, Promise<Members | null>>>();
  return {
    async cachedResponseWillBeUsed({ event, cachedResponse, request, cacheName }) {
      // Let Workbox reuse the previous installation and fetch only changed files on update.
      if (cachedResponse || event.type !== "install" || registration.active ||
          typeof DecompressionStream === "undefined") return cachedResponse;
      const path = new URL(request.url).pathname;
      const extension = path.split(".").pop()!;
      if (!Object.prototype.hasOwnProperty.call(mediaTypes, extension)) return;
      const group = mediaTypes[extension].startsWith("audio/") ? "audio" : "images";
      const pack = packs.find(entry => entry.url.startsWith(`offline-${group}-`));
      if (!pack) return;
      let batches = installs.get(event);
      if (!batches) {
        batches = new Map();
        installs.set(event, batches);
      }
      if (!batches.has(group)) {
        // Missing or corrupt packs fall back to Workbox's normal per-file fetch.
        batches.set(group, unpack(pack, registration.scope).catch(() => null));
      }
      const member = (await batches.get(group))?.get(path);
      if (!member) return;
      const response = new Response(member, { headers: { "Content-Length": String(member.size) } });
      // Workbox supplies the revisioned cache key, also used by its offline range handler.
      await (await caches.open(cacheName)).put(request, response.clone());
      return response;
    },
  };
}
