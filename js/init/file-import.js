// Wires the three "File > Open" entry points into the live app:
//   - a hidden <input type=file> driven by an injected toolbar button,
//   - a drop handler on the canvas stack,
//   - a paste handler on the document.
// The actual loading + drawing lives in js/util/file-import.js so it can be
// unit-tested without a real DOM event roundtrip.

import { importImage } from "../util/file-import.js";

function silentImport(source) {
  importImage(source).catch((err) => {
    // Stay quiet on bad-MIME / no-image-found: the user just dropped the wrong
    // thing. Real decode errors get logged for the dev console.
    if (!/no image found/.test(String(err && err.message))) {
      console.warn(err);
    }
  });
}

function installFilePicker() {
  const mainbar = document.getElementById("mainbar");
  const saveBtn = document.getElementById("save");
  if (!mainbar || !saveBtn) return;
  if (document.getElementById("file-open")) return; // idempotent

  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.id = "file-open-input";
  input.style.display = "none";
  input.addEventListener("change", (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (file) silentImport(file);
    ev.target.value = ""; // allow re-importing the same file
  });
  document.body.appendChild(input);

  const btn = document.createElement("button");
  btn.className = "tool";
  btn.id = "file-open";
  btn.title = "Open Picture";
  btn.textContent = "Open";
  btn.addEventListener("click", () => input.click());
  // Slot right next to Save, the existing File-menu-ish button.
  mainbar.insertBefore(btn, saveBtn.nextSibling);
}

function installDropListener() {
  const targets = [
    document.getElementById("tmpCanvas"),
    document.getElementById("container"),
  ].filter(Boolean);
  if (targets.length === 0) return;
  // dragover must be cancelled to enable drop.
  const onDragOver = (ev) => {
    if (ev.dataTransfer && ev.dataTransfer.types) {
      for (const t of ev.dataTransfer.types) {
        if (t === "Files") {
          ev.preventDefault();
          return;
        }
      }
    }
  };
  const onDrop = (ev) => {
    if (
      ev.dataTransfer &&
      ev.dataTransfer.files &&
      ev.dataTransfer.files.length
    ) {
      ev.preventDefault();
      silentImport(ev);
    }
  };
  for (const t of targets) {
    t.addEventListener("dragover", onDragOver);
    t.addEventListener("drop", onDrop);
  }
}

function installPasteListener() {
  document.addEventListener("paste", (ev) => {
    if (!ev.clipboardData) return;
    const items = ev.clipboardData.items || [];
    for (const item of items) {
      if (item.kind === "file" && /^image\//.test(item.type)) {
        ev.preventDefault();
        silentImport(ev);
        return;
      }
    }
  });
}

export function init_file_import() {
  installFilePicker();
  installDropListener();
  installPasteListener();
}

// Self-install when the host page finishes booting kidpix. init_kiddo_paint
// fires init_file_import explicitly, but if we're loaded before that (or via
// a hot reload), DOMContentLoaded is a safe fallback.
if (typeof window !== "undefined") {
  window.init_file_import = init_file_import;
}
