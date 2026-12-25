KiddoPaint.Submenu = {};

/**
 * Highlight matching substring in text with <mark> tags
 * @param {string} text - The full text (e.g., stamp name)
 * @param {string} searchTerm - The search term to highlight
 * @returns {string} HTML string with highlighted text
 */
function highlightSearchTerm(text, searchTerm) {
  if (!searchTerm || !text) {
    return text;
  }

  // Escape special regex characters in search term
  var escapedSearch = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Create regex for case-insensitive search
  var regex = new RegExp('(' + escapedSearch + ')', 'gi');

  // Replace matches with <mark> wrapped text
  return text.replace(regex, '<mark>$1</mark>');
}

/**
 * The picture on a stamp button: the child's edited version if there is one,
 * otherwise that stamp's 32px window onto its sheet.
 */
function stampPicture(detail) {
  var img = document.createElement("img");
  var key = KiddoPaint.Sprite.keyFor(
    detail.spriteSheet,
    detail.spriteRow,
    detail.spriteCol,
  );
  var edited = KiddoPaint.StampEditor?.Overrides?.canvasFor(key);
  img.src = edited ? edited.toDataURL() : detail.spriteSheet;
  img.className = edited
    ? "tool sprite"
    : "tool sprite sprite-pos-" + detail.spriteCol + "-" + detail.spriteRow;
  img.dataset.stampKey = key;
  img.setAttribute("draggable", "false");
  return img;
}

/**
 * Update only the stamp buttons in the sprites submenu, preserving the search box
 */
window.update_sprites_stamps = function update_sprites_stamps() {
  var genericsubmenu = document.getElementById("genericsubmenu");
  if (!genericsubmenu) return;

  // Find and preserve the search container
  var searchContainer = document.getElementById("stamp-search-container");

  // Remove only stamp buttons, not the clear search button
  var buttons = Array.from(genericsubmenu.querySelectorAll("button:not(#stamp-search-clear)"));
  buttons.forEach(function(button) {
    button.remove();
  });

  // Re-add stamp buttons from KiddoPaint.Submenu.sprites
  for (var i = 0, len = KiddoPaint.Submenu.sprites.length; i < len; i++) {
    var buttonDetail = KiddoPaint.Submenu.sprites[i];
    var button = document.createElement("button");
    button.className = "tool stamp-button";

    // title on hover
    button.title = buttonDetail.name;

    // display
    if (buttonDetail.invisible) {
      button.className += " invisible";
    } else if (buttonDetail.imgSrc) {
      var img = document.createElement("img");
      img.src = buttonDetail.imgSrc;
      img.className = "toolImg pixelated";
      img.setAttribute("draggable", "false");
      button.appendChild(img);
    } else if (buttonDetail.imgJs) {
      var img = document.createElement("img");
      img.src = buttonDetail.imgJs();
      img.className = "pixelated";
      img.setAttribute("draggable", "false");
      button.appendChild(img);
    } else if (buttonDetail.text) {
      if (buttonDetail.name) button.setAttribute("aria-label", buttonDetail.name);
      var t = document.createTextNode(buttonDetail.text);
      button.appendChild(t);
    } else if (buttonDetail.emoji) {
      var emoji = document.createElement("emj");
      var text = document.createTextNode(buttonDetail.emoji);
      emoji.appendChild(text);
      button.appendChild(emoji);

      // Add stamp name text below the emoji (for navigation buttons)
      if (buttonDetail.name) {
        var nameSpan = document.createElement("span");
        nameSpan.className = "stamp-name";
        // Highlight search term if present
        var highlightedName = highlightSearchTerm(buttonDetail.name, KiddoPaint.Sprite.currentSearch);
        if (KiddoPaint.Sprite.currentSearch) {
          nameSpan.innerHTML = highlightedName;
        } else {
          nameSpan.textContent = buttonDetail.name;
        }
        button.appendChild(nameSpan);
      }
    } else if (buttonDetail.spriteSheet) {
      button.appendChild(stampPicture(buttonDetail));

      // Add stamp name text below the image
      if (buttonDetail.name) {
        var nameSpan = document.createElement("span");
        nameSpan.className = "stamp-name";
        // Highlight search term if present
        var highlightedName = highlightSearchTerm(buttonDetail.name, KiddoPaint.Sprite.currentSearch);
        if (KiddoPaint.Sprite.currentSearch) {
          nameSpan.innerHTML = highlightedName;
        } else {
          nameSpan.textContent = buttonDetail.name;
        }
        button.appendChild(nameSpan);
      }
    }

    // click handler
    const localFRef = buttonDetail.handler;
    const wrappedHandler = function (e) {
      // For multi-selection tools like line, only clear selections in the same category
      var buttons = document
        .getElementById("genericsubmenu")
        .getElementsByTagName("button");
      var clickedButtonIndex = Array.prototype.indexOf.call(
        buttons,
        e.currentTarget,
      );
      var spacerIndex = -1;

      // Find spacer button (invisible button that separates categories)
      for (var k = 0; k < buttons.length; k++) {
        if (buttons[k].className.includes("invisible")) {
          spacerIndex = k;
          break;
        }
      }

      if (spacerIndex >= 0) {
        // Multi-selection mode: only clear buttons in the same section
        var startIndex, endIndex;
        if (clickedButtonIndex < spacerIndex) {
          // Size section (before spacer)
          startIndex = 0;
          endIndex = spacerIndex;
        } else {
          // Texture section (after spacer)
          startIndex = spacerIndex + 1;
          endIndex = buttons.length;
        }

        // Clear only buttons in the same section
        for (var j = startIndex; j < endIndex; j++) {
          buttons[j].style = "";
        }
      } else {
        // Single-selection mode: clear all (for tools that don't have categories)
        for (var j = 0; j < buttons.length; j++) {
          buttons[j].style = "";
        }
      }

      // Set clicked-subtool's outline to red:
      e.currentTarget.style = "border-color:red; border-width: 5px";
      KiddoPaint.Sounds.submenuoption();
      localFRef(e);
    };
    button.onclick = wrappedHandler;
    button.oncontextmenu = wrappedHandler;

    genericsubmenu.appendChild(button);
  }

  // Update search results counter
  var resultsCounter = document.getElementById("stamp-search-results");
  if (resultsCounter && KiddoPaint.Sprite.currentSearch) {
    var searchTerm = KiddoPaint.Sprite.currentSearch;
    var stampCount = KiddoPaint.Submenu.sprites.length;
    var resultText = stampCount === 1 ? "result" : "results";
    resultsCounter.textContent = stampCount + " " + resultText + " for '" + searchTerm + "'";
  } else if (resultsCounter) {
    resultsCounter.textContent = "";
  }

  // Rebuilds remove every submenu button, including the separately injected
  // Stamp Editor launcher. Its owner exposes this hook so the launcher can be
  // restored without duplicating its construction or click behavior here.
  var ensureEditStampButton =
    KiddoPaint.StampEditor?.Modal?.ensureEditStampButton;
  if (typeof ensureEditStampButton === "function") {
    ensureEditStampButton();
  }
};

window.show_generic_submenu = function show_generic_submenu(subtoolbar) {
  if (!KiddoPaint.Submenu[subtoolbar]) {
    return;
  }

  reset_ranges();

  var subtoolbars = document.getElementById("subtoolbars").children;
  var genericsubmenu = null;
  for (var i = 0, len = subtoolbars.length; i < len; i++) {
    var div = subtoolbars[i];
    if (div.id === "genericsubmenu") {
      div.className = "subtoolbar";
      genericsubmenu = div;
    } else {
      div.className = "hidden";
    }
  }

  // clear old ; todo cache constructed buttons instead
  genericsubmenu.removeAllChildren();

  // Add search input for stamps submenu
  if (subtoolbar === "sprites") {
    // Create search input container
    var searchContainer = document.createElement("div");
    searchContainer.id = "stamp-search-container";
    searchContainer.className = "stamp-search-container";

    var searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.id = "stamp-search";
    searchInput.className = "stamp-search-input";
    searchInput.placeholder = "Search stamps...";
    searchInput.autocomplete = "off";
    searchInput.value = KiddoPaint.Sprite.currentSearch || ""; // Restore search value

    // Handle search input - trigger search and refresh display
    searchInput.addEventListener("input", function (e) {
      init_sprites_submenu(e.target.value);
      update_sprites_stamps(); // Only rebuild stamps, keep search box
    });

    // Handle ESC key to clear search
    searchInput.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        searchInput.value = "";
        KiddoPaint.Sprite.currentSearch = ""; // Clear stored search term
        init_sprites_submenu();
        update_sprites_stamps(); // Only rebuild stamps, keep search box
        e.preventDefault();
      }
    });

    // Create clear button
    var clearButton = document.createElement("button");
    clearButton.id = "stamp-search-clear";
    clearButton.className = "stamp-search-clear";
    clearButton.textContent = "×";
    clearButton.title = "Clear search";

    // Handle clear button click
    clearButton.addEventListener("click", function () {
      searchInput.value = "";
      KiddoPaint.Sprite.currentSearch = ""; // Clear stored search term
      init_sprites_submenu();
      update_sprites_stamps(); // Only rebuild stamps, keep search box
      // On a tablet this would bring the keyboard up over the stamps.
      if (!window.matchMedia("(pointer: coarse)").matches) searchInput.focus();
    });

    // Create results counter
    var resultsCounter = document.createElement("div");
    resultsCounter.id = "stamp-search-results";
    resultsCounter.className = "stamp-search-results";
    resultsCounter.textContent = ""; // Initially empty

    searchContainer.appendChild(searchInput);
    searchContainer.appendChild(clearButton);
    searchContainer.appendChild(resultsCounter);
    genericsubmenu.appendChild(searchContainer);
  }

  for (var i = 0, len = KiddoPaint.Submenu[subtoolbar].length; i < len; i++) {
    var buttonDetail = KiddoPaint.Submenu[subtoolbar][i];
    var button = document.createElement("button");
    button.className = "tool";

    // Add stamp-button class for stamp/sprites submenu
    if (subtoolbar === "sprites") {
      button.className += " stamp-button";
    }

    // title on hover
    button.title = buttonDetail.name;

    // display
    if (buttonDetail.invisible) {
      button.className += " invisible";
    } else if (buttonDetail.imgSrc) {
      var img = document.createElement("img");
      img.src = buttonDetail.imgSrc;
      img.className = buttonDetail.lineArt
        ? "toolImg line-art"
        : "toolImg pixelated";
      img.setAttribute("draggable", "false");
      button.appendChild(img);
    } else if (buttonDetail.imgJs) {
      var img = document.createElement("img");
      img.src = buttonDetail.imgJs();
      img.className = "pixelated";
      img.setAttribute("draggable", "false");
      button.appendChild(img);
    } else if (buttonDetail.text) {
      if (buttonDetail.name) button.setAttribute("aria-label", buttonDetail.name);
      var t = document.createTextNode(buttonDetail.text);
      button.appendChild(t);
    } else if (buttonDetail.emoji) {
      var emoji = document.createElement("emj");
      var text = document.createTextNode(buttonDetail.emoji);
      emoji.appendChild(text);
      button.appendChild(emoji);

      // Add stamp name text below the emoji (for navigation buttons)
      if (buttonDetail.name) {
        var nameSpan = document.createElement("span");
        nameSpan.className = "stamp-name";
        // Highlight search term if present
        var highlightedName = highlightSearchTerm(buttonDetail.name, KiddoPaint.Sprite.currentSearch);
        if (KiddoPaint.Sprite.currentSearch) {
          nameSpan.innerHTML = highlightedName;
        } else {
          nameSpan.textContent = buttonDetail.name;
        }
        button.appendChild(nameSpan);
      }
    } else if (buttonDetail.spriteSheet) {
      button.appendChild(stampPicture(buttonDetail));

      // Add stamp name text below the image
      if (buttonDetail.name) {
        var nameSpan = document.createElement("span");
        nameSpan.className = "stamp-name";
        // Highlight search term if present
        var highlightedName = highlightSearchTerm(buttonDetail.name, KiddoPaint.Sprite.currentSearch);
        if (KiddoPaint.Sprite.currentSearch) {
          nameSpan.innerHTML = highlightedName;
        } else {
          nameSpan.textContent = buttonDetail.name;
        }
        button.appendChild(nameSpan);
      }
    } else {
      //		console.log(buttonDetail);
    }

    // click handler
    const localFRef = buttonDetail.handler;
    const wrappedHandler = function (e) {
      // For multi-selection tools like line, only clear selections in the same category
      // Find the spacer to determine if we're in size section (before) or texture section (after)
      var buttons = document
        .getElementById("genericsubmenu")
        .getElementsByTagName("button");
      var clickedButtonIndex = Array.prototype.indexOf.call(
        buttons,
        e.currentTarget,
      );
      var spacerIndex = -1;

      // Find spacer button (invisible button that separates categories)
      for (var k = 0; k < buttons.length; k++) {
        if (buttons[k].className.includes("invisible")) {
          spacerIndex = k;
          break;
        }
      }

      if (spacerIndex >= 0) {
        // Multi-selection mode: only clear buttons in the same section
        var startIndex, endIndex;
        if (clickedButtonIndex < spacerIndex) {
          // Size section (before spacer)
          startIndex = 0;
          endIndex = spacerIndex;
        } else {
          // Texture section (after spacer)
          startIndex = spacerIndex + 1;
          endIndex = buttons.length;
        }

        // Clear only buttons in the same section
        for (var j = startIndex; j < endIndex; j++) {
          buttons[j].style = "";
        }
      } else {
        // Single-selection mode: clear all (for tools that don't have categories)
        for (var j = 0; j < buttons.length; j++) {
          buttons[j].style = "";
        }
      }

      // Set clicked-subtool's outline to red:
      e.currentTarget.style = "border-color:red; border-width: 5px";
      if (spacerIndex >= 0) {
        remember_option(
          subtoolbar,
          clickedButtonIndex < spacerIndex ? 0 : 1,
          clickedButtonIndex,
        );
      }
      KiddoPaint.Sounds.submenuoption();
      localFRef(e);
    };
    button.onclick = wrappedHandler;
    button.oncontextmenu = wrappedHandler;

    genericsubmenu.appendChild(button);
  }
};
