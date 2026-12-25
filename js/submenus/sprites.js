KiddoPaint.Submenu.sprites = [];

KiddoPaint.Sprite.sheetPage = 0;
KiddoPaint.Sprite.currentSearch = ""; // Track current search term

// The original stamp catalog identifies sheets by their source PNG filenames.
function stampCatalogFilename(sheetPath) {
  return sheetPath.split("/").pop().replace(/\.webp$/, ".png");
}

/**
 * Get the human-readable name for a stamp at given coordinates
 * @param {string} sheetPath - Path to spritesheet (e.g., "img/stamp/kidpix-spritesheet-0.png")
 * @param {number} row - 0-indexed row number
 * @param {number} col - 0-indexed column number
 * @returns {string} Human-readable stamp name or fallback
 */
KiddoPaint.Stamps.getStampName = function (sheetPath, row, col) {
  // Column 14 (0-indexed) = column 15 (1-indexed) = row/page indicator
  if (col === 14) {
    return "Row/Page Indicator";
  }

  // Extract filename from path (e.g., "img/stamp/kidpix-spritesheet-0.png" -> "kidpix-spritesheet-0.png")
  const filename = stampCatalogFilename(sheetPath);

  // Find the spritesheet in our data
  const sheet = KiddoPaint.Stamps.namesData?.find(
    (s) => s.filename === filename,
  );

  if (!sheet) {
    return "Sprite"; // Fallback if sheet not found
  }

  // Convert 0-indexed to 1-indexed for JSON lookup
  const jsonRow = row + 1;
  const jsonCol = col + 1;

  // Find the stamp by row and col
  const stamp = sheet.stamp_data.find(
    (s) => s.row === jsonRow && s.col === jsonCol,
  );

  return stamp?.name || "Sprite"; // Return name or fallback
};

KiddoPaint.Sprite.sheets = [
  "img/stamp/kidpix-spritesheet-0.webp",
  "img/stamp/kidpix-spritesheet-0b.webp",
  "img/stamp/kidpix-spritesheet-1.webp",
  "img/stamp/kidpix-spritesheet-2.webp",
  "img/stamp/kidpix-spritesheet-3.webp",
  "img/stamp/kidpix-spritesheet-4.webp",
  "img/stamp/kidpix-spritesheet-5.webp",
  "img/stamp/kidpix-spritesheet-6.webp",
  "img/stamp/kidpix-spritesheet-7.webp",
  "img/stamp/kidpix-spritesheet-8.webp",
];

KiddoPaint.Sprite.nextSprite = function () {
  const maxrow = KiddoPaint.Sprite.sheets.length - 1;
  KiddoPaint.Sprite.sheetPage += 1;
  if (KiddoPaint.Sprite.sheetPage > maxrow) {
    KiddoPaint.Sprite.sheetPage = 0;
  }
};

KiddoPaint.Sprite.prevSprite = function () {
  const maxrow = KiddoPaint.Sprite.sheets.length - 1;
  KiddoPaint.Sprite.sheetPage -= 1;
  if (KiddoPaint.Sprite.sheetPage < 0) {
    KiddoPaint.Sprite.sheetPage = maxrow;
  }
};

KiddoPaint.Sprite.nextPage = function () {
  const maxrow = 7;
  KiddoPaint.Sprite.page += 1;
  if (KiddoPaint.Sprite.page > maxrow) {
    KiddoPaint.Sprite.page = 0;
  }
};

KiddoPaint.Sprite.prevPage = function () {
  const maxrow = 7;
  KiddoPaint.Sprite.page -= 1;
  if (KiddoPaint.Sprite.page < 0) {
    KiddoPaint.Sprite.page = maxrow;
  }
};

// The picture stamp in the child's hand: { key, original } where `original` is the
// untouched 32px drawing. The Stamp Editor reads it and saves edits under `key`.
// Null while the chosen stamp is still loading.
KiddoPaint.Sprite.selected = null;
// Key of the stamp whose sheet is still loading; picking another tool clears it.
KiddoPaint.Sprite.selecting = null;

KiddoPaint.Sprite.keyFor = function (sheet, row, col) {
  return sheet + "#" + row + "," + col;
};

// Hold the selected stamp, drawn the child's way if they have edited it.
KiddoPaint.Sprite.useSelected = function () {
  const { key, original } = KiddoPaint.Sprite.selected;
  const edited = KiddoPaint.StampEditor?.Overrides?.canvasFor(key);
  const placer = KiddoPaint.Tools.SpritePlacer;
  placer.image = scaleImageDataCanvasAPIPixelated(edited || original, 2);
  placer.soundBefore = function () {
    KiddoPaint.Sounds.stamp();
  };
  placer.soundDuring = function () {};
  KiddoPaint.Current.tool = placer;
};

KiddoPaint.Sprite.select = function (sheet, row, col) {
  const key = KiddoPaint.Sprite.keyFor(sheet, row, col);
  const img = new Image();
  KiddoPaint.Sprite.selecting = key;
  // Until it arrives a tap does nothing, rather than using the tool before it.
  KiddoPaint.Sprite.selected = null;
  KiddoPaint.Current.tool = { mouseup: function () {} };
  img.onload = function () {
    // The sheet can arrive late, after the child has moved on.
    if (KiddoPaint.Sprite.selecting !== key) return;
    KiddoPaint.Sprite.selecting = null;
    KiddoPaint.Sprite.selected = {
      key: key,
      original: extractSprite(img, 32, col, row, 0),
    };
    KiddoPaint.Sprite.useSelected();
  };
  img.src = sheet;
};

/**
 * Search all stamps across all sheets for matching names
 * @param {string} searchTerm - Search term to match against stamp names
 * @returns {Array} Array of matching stamps with metadata {name, sheet, row, col}
 */
KiddoPaint.Sprite.searchAllStamps = function (searchTerm) {
  if (!searchTerm || searchTerm.trim() === "") {
    return [];
  }

  const results = [];
  const lowerSearch = searchTerm.toLowerCase();

  // Iterate through all sheets
  for (let sheetIndex = 0; sheetIndex < KiddoPaint.Sprite.sheets.length; sheetIndex++) {
    const sheetPath = KiddoPaint.Sprite.sheets[sheetIndex];
    const filename = stampCatalogFilename(sheetPath);

    // Find the sheet in namesData
    const sheetData = KiddoPaint.Stamps.namesData?.find(
      (s) => s.filename === filename
    );

    if (!sheetData) continue;

    // Search through all stamps in this sheet
    for (const stamp of sheetData.stamp_data) {
      if (stamp.name.toLowerCase().includes(lowerSearch)) {
        results.push({
          name: stamp.name,
          sheet: sheetPath,
          row: stamp.row - 1, // Convert to 0-indexed
          col: stamp.col - 1,  // Convert to 0-indexed
          sheetIndex: sheetIndex,
        });
      }
    }
  }

  return results;
};

window.init_sprites_submenu = function init_sprites_submenu(searchTerm) {
  KiddoPaint.Submenu.sprites = [];

  // Store current search term
  KiddoPaint.Sprite.currentSearch = searchTerm || "";

  // If search term provided, show search results
  if (searchTerm && searchTerm.trim() !== "") {
    const searchResults = KiddoPaint.Sprite.searchAllStamps(searchTerm);

    for (const result of searchResults) {
      const individualSprite = {
        name: result.name,
        spriteSheet: result.sheet,
        spriteRow: result.row,
        spriteCol: result.col,
        handler: function () {
          KiddoPaint.Sprite.select(result.sheet, result.row, result.col);
        },
      };

      KiddoPaint.Submenu.sprites.push(individualSprite);
    }

    // No navigation buttons during search
    return;
  }

  // Default view: show current row from current sheet.
  // Each spritesheet row has 14 real stamps (cols 0-13); the original Kid Pix
  // 15th column was a row/page indicator graphic, which this fork replaces with
  // the explicit prev/next row & stamp-pack buttons below. Rendering it would
  // show a garbled, clickable non-stamp, so stop at the 14 real columns.
  const sheet = KiddoPaint.Sprite.sheets[KiddoPaint.Sprite.sheetPage];
  const maxcols = 14;
  const row = KiddoPaint.Sprite.page;

  for (let j = 0; j < maxcols; j++) {
    // Get the human-readable name for this stamp
    const stampName = KiddoPaint.Stamps.getStampName(sheet, row, j);

    const individualSprite = {
      name: stampName,
      spriteSheet: sheet,
      spriteRow: row,
      spriteCol: j,
      handler: function () {
        KiddoPaint.Sprite.select(sheet, row, j);
      },
    };

    KiddoPaint.Submenu.sprites.push(individualSprite);
  }

  // Row navigation (within current stamp pack)
  KiddoPaint.Submenu.sprites.push({
    name: "prev row",
    emoji: "⏪",
    handler: function (e) {
      KiddoPaint.Sprite.prevPage();
      init_sprites_submenu();
      update_sprites_stamps(); // Only rebuild stamps, keep search box
    },
  });

  KiddoPaint.Submenu.sprites.push({
    name: "next row",
    emoji: "⏩",
    handler: function (e) {
      KiddoPaint.Sprite.nextPage();
      init_sprites_submenu();
      update_sprites_stamps(); // Only rebuild stamps, keep search box
    },
  });

  // Stamp pack navigation (between sprite sheets)
  KiddoPaint.Submenu.sprites.push({
    name: "prev stamp pack",
    emoji: "⏮️",
    handler: function (e) {
      KiddoPaint.Sprite.prevSprite();
      init_sprites_submenu();
      update_sprites_stamps(); // Only rebuild stamps, keep search box
    },
  });

  KiddoPaint.Submenu.sprites.push({
    name: "next stamp pack",
    emoji: "⏭️",
    handler: function (e) {
      KiddoPaint.Sprite.nextSprite();
      init_sprites_submenu();
      update_sprites_stamps(); // Only rebuild stamps, keep search box
    },
  });
};
