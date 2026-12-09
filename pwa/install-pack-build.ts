import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

interface BuildEntry {
  url: string;
  revision: string | null;
  size: number;
}

// Workbox still owns revisions and per-file Cache Storage keys. These transport
// files provide the original bodies in batches only on a first installation.
export function mediaInstallPacks(dir: string, entries: BuildEntry[]) {
  const manifest = [...entries];
  for (const [group, pattern] of [["audio", /\.(mp3|m4a)$/], ["images", /\.(png|gif|webp|ico)$/]] as const) {
    const index: [string, number][] = [];
    const bodies: Buffer[] = [];
    const paths = entries.map(entry => entry.url).filter(path => pattern.test(path)).sort();
    for (const url of paths) {
      const body = readFileSync(join(dir, url));
      index.push([url, body.length]);
      bodies.push(body);
    }
    if (!index.length) continue;
    const header = Buffer.from(JSON.stringify(index));
    const length = Buffer.alloc(4);
    length.writeUInt32LE(header.length);
    const packed = gzipSync(Buffer.concat([length, header, ...bodies]), { level: 9 });
    const digest = createHash("sha256").update(packed).digest();
    const revision = digest.toString("base64");
    const url = `offline-${group}-${digest.toString("hex").slice(0, 16)}.gz`;
    writeFileSync(join(dir, url), packed);
    manifest.push({ url, revision, size: packed.length });
  }
  return { manifest };
}
