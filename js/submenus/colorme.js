/**
 * ColorMe submenu — one button per coloring-book page, plus three action tiles:
 * "Upload" (drop in your own line art), "Save my page" (snapshot the current
 * coloring into the persistent saved-pages store), and "My saved pages" (open
 * the gallery to reopen a saved page and keep editing). Clicking a page loads it
 * onto the main canvas and arms the ColorMe paint-bucket. The page list is
 * sourced from KiddoPaint.ColorMe.pages, which src/colorme-init.ts populates at
 * boot (bundled pages + any saved uploads); the save/gallery actions go through
 * KiddoPaint.ColorMe.* (saveCurrentColoring / openGallery).
 */
(function () {
  // Lazily-created hidden <input type=file> reused for every upload.
  var fileInput = null;

  function ensureFileInput() {
    if (fileInput) return fileInput;
    fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.style.display = "none";
    fileInput.addEventListener("change", onFileChosen);
    document.body.appendChild(fileInput);
    return fileInput;
  }

  // "my-cool-drawing.png" -> "My Cool Drawing"
  function titleFromFilename(name) {
    var base = String(name || "")
      .replace(/\.[^.]+$/, "")
      .replace(/[-_]+/g, " ")
      .trim();
    if (!base) return "My Page";
    return base.replace(/\b\w/g, function (c) {
      return c.toUpperCase();
    });
  }

  // Draw the uploaded image onto a page-sized white canvas (fit + center) and
  // return a PNG data URL. Normalizing here bounds the size we persist and gives
  // the flood-fill a clean white background outside the art.
  function normalizeToColorPage(img) {
    var disp = KiddoPaint.Display;
    var W = (disp && disp.bnimCanvas && disp.bnimCanvas.width) || 1300;
    var H = (disp && disp.bnimCanvas && disp.bnimCanvas.height) || 650;
    var c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    var s = Math.min(W / img.width, H / img.height);
    var dw = Math.round(img.width * s);
    var dh = Math.round(img.height * s);
    var dx = Math.floor((W - dw) / 2);
    var dy = Math.floor((H - dh) / 2);
    ctx.drawImage(img, dx, dy, dw, dh);
    return c.toDataURL("image/png");
  }

  function onFileChosen(ev) {
    var input = ev.target;
    var file = input.files && input.files[0];
    input.value = ""; // let the same file be re-picked later
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var meta = {
          file: file.name,
          title: titleFromFilename(file.name),
          url: normalizeToColorPage(img),
          custom: true,
        };
        if (KiddoPaint.ColorMe && KiddoPaint.ColorMe.addCustomPage) {
          meta = KiddoPaint.ColorMe.addCustomPage(meta);
        } else if (KiddoPaint.ColorMe && KiddoPaint.ColorMe.pages) {
          KiddoPaint.ColorMe.pages.push(meta);
        }
        // Refresh the tiles so the new page shows, then load + arm it.
        buildSubmenu();
        show_generic_submenu("colorme");
        KiddoPaint.Tools.ColorMe.loadPage(meta);
        KiddoPaint.Current.tool = KiddoPaint.Tools.ColorMe;
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function buildSubmenu() {
    var pages = (KiddoPaint.ColorMe && KiddoPaint.ColorMe.pages) || [];
    var entries = pages.map(function (p) {
      return {
        name: p.title,
        imgSrc: p.url,
        lineArt: true,
        handler: function () {
          KiddoPaint.Tools.ColorMe.loadPage(p);
        },
      };
    });
    // Upload tile: pick a picture from disk to color.
    entries.push({
      name: "Upload a coloring page…",
      text: "➕",
      handler: function () {
        ensureFileInput().click();
      },
    });
    // Save tile: snapshot the current canvas into the persistent saved-pages
    // store so this coloring can be reopened later (survives reloads). Updates
    // the existing entry when the current page was itself reopened from a save.
    entries.push({
      name: "Save my page",
      text: "💾",
      handler: function () {
        if (!(KiddoPaint.ColorMe && KiddoPaint.ColorMe.saveCurrentColoring)) {
          return;
        }
        var dataUrl = KiddoPaint.Display.main_canvas.toDataURL("image/png");
        // A drawing of the child's own counts as a page from its first save, so
        // pressing Save over and over keeps one copy of it.
        var current = KiddoPaint.ColorMe.currentPage || { title: "My Drawing" };
        KiddoPaint.ColorMe.currentPage = current;
        var title = current.title;
        var existingId = current.savedId;
        KiddoPaint.ColorMe.saveCurrentColoring(dataUrl, title, existingId).then(
          function (id) {
            // Tie the in-progress page to this saved entry so a second Save
            // overwrites it instead of piling up duplicates.
            current.savedId = id;
            KiddoPaint.ColorMe.rememberPage();
            if (KiddoPaint.Sounds && KiddoPaint.Sounds.stamp) {
              KiddoPaint.Sounds.stamp();
            }
          },
          function (error) {
            console.warn("ColorMe save failed:", error);
            var status = document.getElementById("statusbar-text");
            if (status) status.textContent = "Could not save the coloring page.";
          },
        );
      },
    });
    // Gallery tile: open the "My Saved Pages" route to reopen saved pages.
    entries.push({
      name: "My saved pages",
      text: "📂",
      handler: function () {
        if (KiddoPaint.ColorMe && KiddoPaint.ColorMe.openGallery) {
          KiddoPaint.ColorMe.openGallery();
        }
      },
    });
    KiddoPaint.Submenu.colorme = entries;
  }

  // Build immediately if the bridge has already populated pages, else retry
  // shortly (the bridge module finishes evaluation in the same tick chain).
  if (KiddoPaint.ColorMe && KiddoPaint.ColorMe.pages) {
    buildSubmenu();
  } else {
    // Bridge hasn't loaded yet — defer one microtask.
    Promise.resolve().then(buildSubmenu);
  }
})();
