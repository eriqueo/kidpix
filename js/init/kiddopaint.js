// Kiddo Paint Applications
// Use global KiddoPaint object initialized in main entry file

window.init_kiddo_paint = function init_kiddo_paint() {
  document.addEventListener(
    "contextmenu",
    function (e) {
      e.preventDefault();
    },
    false,
  );

  var canvas = document.getElementById("kiddopaint");
  if (canvas.getContext) {
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    // sets proper offset due to css canvas positioning and kiddopaint buttons
    canvas.width = canvas.width;
    canvas.height = canvas.height;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    var container = canvas.parentNode;

    window.bnimCanvas = document.createElement("canvas");
    bnimCanvas.id = "bnimCanvas";
    bnimCanvas.width = canvas.width;
    bnimCanvas.height = canvas.height;
    bnimCanvas.className = "pixelated";
    container.appendChild(bnimCanvas);
    window.bnimContext = bnimCanvas.getContext("2d");
    bnimContext.imageSmoothingEnabled = false;
    bnimContext.clearRect(0, 0, canvas.width, canvas.height);

    window.animCanvas = document.createElement("canvas");
    animCanvas.id = "animCanvas";
    animCanvas.width = canvas.width;
    animCanvas.height = canvas.height;
    animCanvas.className = "pixelated";
    container.appendChild(animCanvas);
    window.animContext = animCanvas.getContext("2d");
    animContext.imageSmoothingEnabled = false;
    animContext.clearRect(0, 0, canvas.width, canvas.height);

    window.previewCanvas = document.createElement("canvas");
    previewCanvas.id = "previewCanvas";
    previewCanvas.width = canvas.width;
    previewCanvas.height = canvas.height;
    previewCanvas.className = "pixelated";
    container.appendChild(previewCanvas);
    window.previewContext = previewCanvas.getContext("2d");
    previewContext.imageSmoothingEnabled = false;
    previewContext.clearRect(0, 0, canvas.width, canvas.height);

    window.tmpCanvas = document.createElement("canvas");
    tmpCanvas.id = "tmpCanvas";
    tmpCanvas.width = canvas.width;
    tmpCanvas.height = canvas.height;
    tmpCanvas.className = "pixelated";
    container.appendChild(tmpCanvas);
    window.tmpContext = tmpCanvas.getContext("2d");
    tmpContext.imageSmoothingEnabled = false;
    tmpContext.clearRect(0, 0, canvas.width, canvas.height);

    KiddoPaint.Display.canvas = tmpCanvas;
    KiddoPaint.Display.context = tmpContext;
    KiddoPaint.Display.context.globalAlpha = 1.0;

    KiddoPaint.Display.previewCanvas = previewCanvas;
    KiddoPaint.Display.previewContext = previewContext;
    KiddoPaint.Display.previewContext.globalAlpha = 1.0;

    KiddoPaint.Display.bnimCanvas = bnimCanvas;
    KiddoPaint.Display.bnimContext = bnimContext;
    KiddoPaint.Display.bnimContext.globalAlpha = 1.0;

    KiddoPaint.Display.animCanvas = animCanvas;
    KiddoPaint.Display.animContext = animContext;
    KiddoPaint.Display.animContext.globalAlpha = 1.0;

    KiddoPaint.Display.main_canvas = canvas;
    KiddoPaint.Display.main_context = ctx;

    KiddoPaint.Display.loadFromLocalStorage();

    // Reclaim quota from the old persisted undo/redo history (pre-WS3): those keys are no
    // longer read and could hold megabytes that crowd out the current-drawing save.
    if (typeof Storage != "undefined") {
      localStorage.removeItem("kiddopaint_undo");
      localStorage.removeItem("kiddopaint_redo");
    }

    // Undo/redo history is in-memory only and resets on reload (WS3 variant ii); only the
    // current drawing is restored, via loadFromLocalStorage above. Flush any pending
    // debounced save when the tab closes or backgrounds so the latest strokes aren't lost.
    // pagehide + visibilitychange are the iOS-Safari-reliable signals; beforeunload covers
    // desktop.
    function keepDrawing() {
      finish_stroke();
      KiddoPaint.Display.flushPersist();
    }
    window.addEventListener("pagehide", keepDrawing);
    window.addEventListener("beforeunload", keepDrawing);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") keepDrawing();
    });

    init_kiddo_defaults();
    init_listeners(tmpCanvas);
    KiddoPaint.Movie.init();
    init_tool_bar();
    init_subtool_bars();
    init_color_selector();
    init_statusbar();
    init_canvas_fit();
    init_frame_toggle();
    init_small_kids_toggle();
  }
};

// Small Kids Mode toggle in the status bar. Persists via KiddoPaint.Settings;
// the gating itself is declarative CSS keyed off body.small-kids-mode.
function init_small_kids_toggle() {
  var btn = document.getElementById("small-kids-toggle");
  if (!btn || !KiddoPaint.Settings) return;
  function render() {
    btn.textContent =
      "Kids Mode: " +
      (KiddoPaint.Settings.isSmallKidsMode() ? "On" : "Off");
  }
  KiddoPaint.Settings.applySmallKidsModeToDom();
  render();
  KiddoPaint.Settings.onSmallKidsModeChange(render);
  btn.addEventListener("click", function () {
    KiddoPaint.Settings.toggleSmallKidsMode();
  });
}

// Cycle the decorative canvas frame (Wood is default). The chosen style is a CSS class on
// #paint and persists across reloads. Changing the frame changes the border width, so we
// re-fit the canvas afterwards.
KiddoPaint.FrameStyles = [
  { cls: "frame-wood", label: "Wood" },
  { cls: "frame-rainbow", label: "Rainbow" },
  { cls: "frame-gold", label: "Gold" },
  { cls: "frame-classic", label: "Classic" },
];
KiddoPaint.Frames = (function () {
  var STORAGE_KEY = "kiddopaint_frame";
  var styles = KiddoPaint.FrameStyles;
  var idx = 0;

  function indexOf(className) {
    for (var i = 0; i < styles.length; i++) {
      if (styles[i].cls === className) return i;
    }
    return -1;
  }

  function current() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return null;
    }
  }

  function apply(className) {
    var nextIdx = indexOf(className);
    if (nextIdx < 0) return false;
    idx = nextIdx;
    var paint = document.getElementById("paint");
    var btn = document.getElementById("frame-toggle");
    if (!paint) return false;
    styles.forEach(function (s) {
      paint.classList.remove(s.cls);
    });
    paint.classList.add(styles[idx].cls);
    if (btn) btn.textContent = "Frame: " + styles[idx].label;
    try {
      localStorage.setItem(STORAGE_KEY, styles[idx].cls);
    } catch (e) {}
    fitCanvasToStage();
    return true;
  }

  function init() {
    var paint = document.getElementById("paint");
    var btn = document.getElementById("frame-toggle");
    if (!paint || !btn) return;
    var saved = current();
    idx = indexOf(saved);
    if (idx < 0) idx = 0;
    btn.addEventListener("click", function () {
      apply(styles[(idx + 1) % styles.length].cls);
    });
    apply(styles[idx].cls);
  }

  return { apply: apply, current: current, init: init };
})();

function init_frame_toggle() {
  KiddoPaint.Frames.init();
}

// Size the canvas (#paint content box) to the largest 1300x650 (2:1) box that fits inside
// #canvas-stage, capped at 2x the backing store. Re-runs whenever the stage changes size
// (window resize, or the options bar gaining/losing rows), so the canvas always fits and
// stays centered — no fragile viewport math. content-box + an outside frame border keeps
// the 2:1 shape exact.
function fitCanvasToStage() {
  var stage = document.getElementById("canvas-stage");
  var paint = document.getElementById("paint");
  if (!stage || !paint || !KiddoPaint.Display.main_canvas) return;
  // Test hook: `?pincanvas` keeps the canvas at exactly its 1300x650 backing size (1:1)
  // so the parity screenshots match the goldens. Never used by real users.
  if (/[?&]pincanvas\b/.test(window.location.search)) {
    paint.style.width = KiddoPaint.Display.main_canvas.width + "px";
    paint.style.height = KiddoPaint.Display.main_canvas.height + "px";
    return;
  }
  var scs = getComputedStyle(stage);
  var padX = parseFloat(scs.paddingLeft) + parseFloat(scs.paddingRight);
  var padY = parseFloat(scs.paddingTop) + parseFloat(scs.paddingBottom);
  var pcs = getComputedStyle(paint);
  var borderX =
    parseFloat(pcs.borderLeftWidth) + parseFloat(pcs.borderRightWidth);
  var borderY =
    parseFloat(pcs.borderTopWidth) + parseFloat(pcs.borderBottomWidth);
  var availW = stage.clientWidth - padX - borderX;
  var availH = stage.clientHeight - padY - borderY;
  if (availW <= 0 || availH <= 0) return;
  var bw = KiddoPaint.Display.main_canvas.width;
  var bh = KiddoPaint.Display.main_canvas.height;
  var MAX_SCALE = 2; // don't upscale past 2x backing (keeps pixels from getting huge)
  var scale = Math.min(availW / bw, availH / bh, MAX_SCALE);
  paint.style.width = Math.floor(bw * scale) + "px";
  paint.style.height = Math.floor(bh * scale) + "px";
}

function init_canvas_fit() {
  fitCanvasToStage();
  var stage = document.getElementById("canvas-stage");
  if (stage && typeof ResizeObserver !== "undefined") {
    // Fires on window resize and whenever the options bar changes the stage's height.
    new ResizeObserver(fitCanvasToStage).observe(stage);
  } else {
    window.addEventListener("resize", fitCanvasToStage);
  }
}

// One-line descriptions for the main tools, keyed by their `title` (data-driven so the
// status bar stays in sync with the toolbar without per-tool wiring). Options/stamps with
// no entry fall back to just their name.
KiddoPaint.ToolDescriptions = {
  "Save Project": "Save an editable .kidpix file you can open and keep drawing.",
  Pencil: "Draw thin freehand lines.",
  Line: "Drag to draw a straight line.",
  Rectangle: "Drag to draw a rectangle.",
  Circle: "Drag to draw a circle or oval.",
  Brush: "Paint with fun brushes and patterns.",
  Mixer: "Mix up the whole picture with wacky effects.",
  "Paint Can": "Fill an area with color or a pattern.",
  Eraser: "Erase parts of your picture.",
  Text: "Stamp letters and numbers.",
  Stamp: "Stamp fun pictures and stickers.",
  Truck: "Drive a truck that builds roads and rails.",
  "Color Picker": "Pick a color from the picture.",
  ColorMe: "Fill in a coloring-book page with colors.",
  Undo: "Undo your last change.",
  Redo: "Redo what you undid.",
  "Wacky Cam": "Take a photo with the camera, then draw on it or Mixer it!",

  // --- Submenu option descriptions (shown in the status bar on hover) ---
  // The status bar reads any hovered [title]; submenu buttons set title = option name,
  // so these are looked up by the exact `name:` in js/submenus/*. Text adapted from the
  // Kid Pix 2 manual (docs/reference/kid-pix-2-users-guide.md).

  // Mixer (js/submenus/jumble.js)
  Invert: "Swaps black and white and inverts colors.",
  Raindrops: "Splashes drops across your picture.",
  Checkerboard: "Gives your picture a checkerboard look.",
  Wallpaper: "Tiles a piece of your picture like wallpaper.",
  "Venetian Blinds": "Slices your picture into shuffled stripes.",
  "The Outliner": "Outlines every line in your picture.",
  "Shadow Boxes": "Copies pieces into overlapping boxes.",
  "Zoom In": "Drag to zoom in and magnify your picture.",
  "Broken Glass": "Shatters your picture into jagged pieces.",
  "Picture In A Picture": "Shrinks a copy to paste anywhere.",
  "The Highlighter": "Makes the whole picture brighter and bolder.",
  "Pattern Maker": "Turns your picture into a pattern.",
  "Wrap Around": "Slides your picture; edges wrap around.",
  "Snow Flakes And Rain Drops": "Drag to scatter snow; hold Option for raindrops.",
  "Splash!": "Hold down to splash on more paint blobs.",
  Swirl: "Swirls things into a spiral.",
  "Pancake Stack": "Stacks your picture like a pile of pancakes.",

  // Wacky Brush (js/submenus/brush.js)
  "Leaky Pen": "Ink soaks in whenever you stop moving.",
  "Zig Zag": "Bet you can't draw a straight line!",
  Dots: "Lots and lots of dots.",
  Bubbly: "Plenty of bubbles and fizz.",
  Pies: "Everyone wants a bigger slice of pie.",
  Echoes: "Circles within circles within circles.",
  "Northern Lights": "Colorful aurora — drag any direction.",
  Fuzzer: "Fuzzes up whatever it moves over.",
  "Magnifying Glass": "Enlarges whatever is under it.",
  "Spray Paint": "Sprays a line of mist.",
  "Pine Needles": "Paints a trail of pine needles.",
  "3-D": "Draws a line with a 3-D effect.",
  Kaliediscope: "Perfect symmetry wherever you paint.",
  "Drippy Paint": "Messy paint drips as you draw.",
  "Connect The Dots": "Numbered dots you can connect.",
  "Alphabet Line": "Paints with a line of letters.",
  "Rotating Dots": "Spinning rings of dots.",
  Inverter: "Flips the color of everything it touches.",
  Geometry: "Draws random geometric shapes.",
  "XY to XY": "Draws connecting lines point to point.",
  Tree: "Grows a fractal tree, each one different.",
  Caterpillars: "Symmetrical caterpillars crawl around.",
  "Splatter Paint": "The splattery paint-fight effect.",
  Starburst: "Bursts of starry lines.",
  "The Looper": "Loopy, tangled yarn.",
  "Roll The Dice": "Casts randomly numbered dice.",
  "A Galaxy of Stars": "Paint with a galaxy of stars.",
  "Lots of Hugs and Xs": "Paint with hugs and kisses (O's and X's).",
  "A Full Deck of Cards": "Paint with playing cards.",
  "Shapes and More Shapes": "Paint with all sorts of shapes.",
  "Paw Prints": "Paint a trail of paw prints.",

  // Eraser (js/submenus/eraser.js)
  "Eraser Squre 20": "Erase with a big square.",
  "Eraser Circle 15": "Erase with a round eraser.",
  "Eraser Square 10": "Erase with a medium square.",
  "Eraser Square 2": "Erase with a tiny square.",
  Firecracker: "Clear the screen in one big blast!",
  "Hidden Pictures": "Erase to uncover a hidden picture.",
  "My Hidden Pictures": "Add, use, or delete your own Hidden Pictures.",
  "White Circles": "White circles gobble up your picture.",
  "Slip-Sliding Away": "Sliding doors wipe your picture away.",
  "#$%!*!!": "An explosive end to it all!",
  "Fade Away": "Watch your picture slowly fade away.",
  "Drop Out": "Chunks drop out until nothing's left.",
  "Black Hole": "A black hole swallows everything!",
  "Count Down": "Counts down, then reveals a silly surprise message.",
  Sweep: "Spins and sweeps your picture away.",
};

// Bottom status bar: reflect whatever tool, option, or stamp the cursor is over. Tool
// buttons (and dynamically-created option/stamp buttons) carry a `title`, so a single
// delegated listener covers all of them, including ones added later. Shows the name in
// bold with a smaller description beside it; the native browser tooltip still shows just
// the title.
function init_statusbar() {
  var statusbar = document.getElementById("statusbar-text");
  if (!statusbar) return;
  document.addEventListener("mouseover", function (e) {
    if (!e.target.closest) return;
    var el = e.target.closest("[title]");
    if (!el || !el.getAttribute("title")) return;
    var name = el.getAttribute("title");
    statusbar.textContent = "";
    var nameEl = document.createElement("span");
    nameEl.className = "status-name";
    nameEl.textContent = name;
    statusbar.appendChild(nameEl);
    var desc = KiddoPaint.ToolDescriptions[name];
    if (desc) {
      var descEl = document.createElement("span");
      descEl.className = "status-desc";
      descEl.textContent = desc;
      statusbar.appendChild(descEl);
    }
  });
}

function init_kiddo_defaults() {
  KiddoPaint.Current.color = KiddoPaint.Colors.currentPalette()[0];
  KiddoPaint.Current.altColor = KiddoPaint.Colors.currentPalette()[0];
  KiddoPaint.Current.terColor = KiddoPaint.Colors.currentPalette()[0];
  KiddoPaint.Current.tool = KiddoPaint.Tools.Pencil;

  // Highlight the initially selected tool
  highlightSelectedTool("pencil");

  KiddoPaint.Current.globalAlpha = 1.0;
  KiddoPaint.Current.scaling = 1;
  KiddoPaint.Display.step = 0;
  KiddoPaint.Current.modified = false;
  KiddoPaint.Current.modifiedAlt = false;
  KiddoPaint.Current.modifiedCtrl = false;
  KiddoPaint.Current.modifiedToggle = false;
  KiddoPaint.Current.modifiedMeta = false;
  KiddoPaint.Current.modifiedTilde = false;
  KiddoPaint.Current.velToggle = false;
  KiddoPaint.Text.page = 1;
  KiddoPaint.Stamps.page = 0;
  KiddoPaint.Sprite.page = 0;
  KiddoPaint.Current.multiplier = 1;
  KiddoPaint.Current.prevEv = null;
  KiddoPaint.Current.prevEvTs = Date.now();
  KiddoPaint.Current.velocity = 0;
  KiddoPaint.Current.velocityMultiplier = 1;
  reset_ranges();
}

window.reset_ranges = function reset_ranges() {
  KiddoPaint.Current.multiplier = 1;
  KiddoPaint.Current.modifiedRange = 0;
  KiddoPaint.Current.modifiedAltRange = 0;
  KiddoPaint.Current.modifiedCtrlRange = 0;
  KiddoPaint.Current.modifiedToggle = false;
  KiddoPaint.Current.velToggle = false;
  KiddoPaint.Current.modifiedMeta = false;
  KiddoPaint.Current.modifiedTilde = false;
};

function init_listeners(canvas) {
  KiddoPaint.Display.finishStroke = finish_stroke;
  canvas.addEventListener("mousedown", ev_canvas);
  canvas.addEventListener("mousemove", ev_canvas);
  canvas.addEventListener("mouseup", ev_canvas);

  // Set up touch events for mobile, etc. One finger draws at a time: the first one
  // down owns the stroke until it lifts, and other fingers or a resting palm are ignored.
  var drawing = false;
  var drawingFinger;
  function drawingTouch(e) {
    return drawing
      ? Array.from(e.changedTouches).find(function (t) {
          return t.identifier === drawingFinger;
        })
      : undefined;
  }
  canvas.addEventListener(
    "touchstart",
    function (e) {
      e.preventDefault();
      var stillDown = Array.from(e.touches).some(function (t) {
        return t.identifier === drawingFinger;
      });
      var touch = e.changedTouches[0];
      if (drawing && stillDown && touch.identifier !== drawingFinger) return;
      drawing = true;
      drawingFinger = touch.identifier;
      var mouseEvent = new MouseEvent("mousedown", {
        clientX: touch.clientX,
        clientY: touch.clientY,
      });
      canvas.dispatchEvent(mouseEvent);
    },
    false,
  );
  function endTouch(e) {
    e.preventDefault();
    var touch = drawingTouch(e);
    if (!touch) return;
    drawing = false;
    var mouseEvent = new MouseEvent("mouseup", {
      clientX: touch.clientX,
      clientY: touch.clientY,
    });
    canvas.dispatchEvent(mouseEvent);
  }
  canvas.addEventListener("touchend", endTouch);
  // The system took the finger away (a gesture, a call); the child did not let go.
  canvas.addEventListener("touchcancel", function (e) {
    e.preventDefault();
    if (!drawingTouch(e)) return;
    drawing = false;
    finish_stroke();
  });
  canvas.addEventListener(
    "touchmove",
    function (e) {
      e.preventDefault();
      var touch = drawingTouch(e);
      if (!touch) return;
      var mouseEvent = new MouseEvent("mousemove", {
        clientX: touch.clientX,
        clientY: touch.clientY,
      });
      canvas.dispatchEvent(mouseEvent);
    },
    false,
  );

  init_clumsy_presses();

  // we force a mouse up - this fixes a bug with some effects in which a clearPrev wipes the whole canvas
  canvas.addEventListener("mouseleave", function () {
    finish_stroke(true);
  });
  // Pressing any button also ends the stroke first, so a tool can't be swapped out
  // while it still holds the picture (whole-picture mixers lift it off the canvas).
  document.addEventListener(
    "mousedown",
    function (e) {
      if (stroke && e.target !== canvas) finish_stroke();
    },
    true,
  );
  // A key released while another window has focus never sends keyup here.
  window.addEventListener("blur", function () {
    finish_stroke();
    KiddoPaint.Current.scaling = 1;
    KiddoPaint.Current.modified = false;
    KiddoPaint.Current.modifiedAlt = false;
    KiddoPaint.Current.modifiedCtrl = false;
    KiddoPaint.Current.modifiedMeta = false;
    KiddoPaint.Current.modifiedTilde = false;
  });
  canvas.addEventListener("mousewheel", mouse_wheel);
  canvas.addEventListener(
    "dragover",
    function (ev) {
      if (ev.preventDefault) {
        ev.preventDefault();
      }
      ev.returnValue = false;
      return false;
    },
    false,
  );
  canvas.addEventListener("drop", image_upload);

  // Keyboard shortcuts - modifier keys always work, single-key shortcuts only when enabled
  document.onkeydown = function checkKey(e) {
    // Modifier keys ALWAYS work regardless of keyboard shortcuts setting
    if (e.keyCode == 16) {
      // Shift key
      KiddoPaint.Current.scaling = 2;
      KiddoPaint.Current.modified = true;
      return;
    } else if (e.keyCode == 91 || e.keyCode == 93) {
      // Left/Right Command key (⌘) on Mac
      KiddoPaint.Current.modifiedCtrl = true;
      return;
    } else if (e.keyCode == 18) {
      // Alt/Option key
      KiddoPaint.Current.modifiedAlt = true;
      return;
    } else if (e.keyCode == 17) {
      // Control key (actual Ctrl)
      KiddoPaint.Current.modifiedMeta = true;
      return;
    } else if (e.keyCode == 192) {
      // Tilde key (~)
      KiddoPaint.Current.modifiedTilde = true;
      return;
    }

    var target = e.target;
    if (
      target instanceof HTMLElement &&
      (target.matches("input, textarea, select") || target.isContentEditable)
    ) return;

    if (e.key === "/" && !e.ctrlKey && !e.altKey && !e.metaKey) {
      var search = document.getElementById("stamp-search");
      if (search && search.getClientRects().length) {
        search.focus();
        e.preventDefault();
        return;
      }
    }

    // '?' key - Show keyboard shortcuts help (always works, even when shortcuts disabled)
    if (e.keyCode === 191 && e.shiftKey) {
      // '?' is Shift + '/' (keyCode 191)
      e.preventDefault();
      KiddoPaint.KeyboardHelp.toggle();
      return;
    }

    // Text tool: speak A-Z / 0-9 aloud as the user types. Runs regardless of
    // the keyboard-shortcuts-enabled setting because this is text input, not
    // a shortcut. Skipped during IME composition, with modifier shortcuts,
    // and when focus is inside an editable field.
    if (
      KiddoPaint.Speech &&
      typeof handle_text_tool_key === "function" &&
      handle_text_tool_key(e)
    ) {
      return;
    }

    // Single-key shortcuts - only work when enabled
    if (!KiddoPaint.Settings.isKeyboardShortcutsEnabled()) {
      return; // Exit early if shortcuts disabled
    }

    if (e.keyCode == 78) {
      // 'n' key - cycle to next color
      var c = KiddoPaint.Colors.nextAllColor();
      // keep them in sync
      KiddoPaint.Current.color = c;
      KiddoPaint.Current.altColor = c;
      KiddoPaint.Current.terColor = c;
      document.getElementById("currentColor").style = "background-color: " + c;
    } else if (e.keyCode == 67) {
      // 'c' key - cycle to next color palette
      KiddoPaint.Colors.nextPalette();
      set_colors_to_current_palette();
    } else if (e.keyCode == 82) {
      // 'r' key - randomize colors
      var c = KiddoPaint.Colors.randomAllColor();
      KiddoPaint.Current.color = c;
      document.getElementById("currentColor").style = "background-color: " + c;
      KiddoPaint.Current.altColor = KiddoPaint.Colors.randomAllColor();
      KiddoPaint.Current.terColor = KiddoPaint.Colors.randomAllColor();
    } else if (e.keyCode == 83) {
      // 's' key - save an editable project
      KiddoPaint.FileActions.saveProject().catch(function (err) {
        console.warn("Save Project failed:", err && err.code ? err.code : err);
      });
    } else if (e.keyCode == 79) {
      // 'o' key - open an editable project or ordinary picture
      if (KiddoPaint.FileActions) KiddoPaint.FileActions.triggerOpenPicker();
    } else if (e.keyCode > 48 && e.keyCode < 58) {
      // Number keys 1-9 - set multiplier
      KiddoPaint.Current.multiplier = e.keyCode - 48;
    } else if (e.keyCode == 32) {
      // Spacebar - toggle modified state
      e.stopPropagation();
      e.preventDefault();
      KiddoPaint.Current.modifiedToggle = !KiddoPaint.Current.modifiedToggle;
    } else if (e.keyCode == 86) {
      // 'v' key - toggle velocity state
      KiddoPaint.Current.velToggle = !KiddoPaint.Current.velToggle;
    } else if (e.ctrlKey && e.key === "z") {
      // Ctrl+Z or Cmd+Z - undo
      KiddoPaint.Sounds.mainmenu();
      KiddoPaint.Sounds.oops();
      finish_stroke();
      undo();
    }
  };

  // Modifier key release handlers - always work
  document.onkeyup = function checkKey(e) {
    if (e.keyCode == 16) {
      // Shift key released - reset scaling and modified state
      KiddoPaint.Current.scaling = 1;
      KiddoPaint.Current.modified = false;
    } else if (e.keyCode == 91 || e.keyCode == 93) {
      // Left/Right Command key (⌘) released on Mac
      KiddoPaint.Current.modifiedCtrl = false;
    } else if (e.keyCode == 17) {
      // Control key (actual Ctrl) released
      KiddoPaint.Current.modifiedMeta = false;
    } else if (e.keyCode == 192) {
      // Tilde key (~) released
      KiddoPaint.Current.modifiedTilde = false;
    } else if (e.keyCode == 18) {
      // Alt/Option key released
      KiddoPaint.Current.modifiedAlt = false;
    }
  };
}

// Make `color` the one in the child's hand, and show it on the big color button.
KiddoPaint.Colors.select = function (color) {
  KiddoPaint.Current.color = color;
  document.getElementById("currentColor").style = "background-color:" + color;
};

function colorSelect(e) {
  KiddoPaint.Sounds.submenucolor();
  var src = e.srcElement || e.target;
  var colorId = src.id;
  var colorSelected = KiddoPaint.Colors.currentPalette()[colorId];
  if (e.which == 1) {
    KiddoPaint.Colors.select(colorSelected);
  } else if (e.which == 3) {
    KiddoPaint.Current.altColor = colorSelected;
  } else if (e.which == 2) {
    KiddoPaint.Current.terColor = colorSelected;
  }
}

function set_colors_to_current_palette() {
  var pal = KiddoPaint.Colors.currentPalette();
  var buttons = document.getElementById("colorselector").children;
  for (var i = 0, len = buttons.length; i < len; i++) {
    var button = buttons[i];
    var buttonid = button.id;
    var color = pal[buttonid];
    button.style = "background-color:" + color;
  }
  
  // Update palette name display
  var paletteNameElement = document.getElementById("palette-name");
  if (paletteNameElement) {
    paletteNameElement.textContent = KiddoPaint.Colors.currentPaletteName();
  }
}

function init_color_selector() {
  var buttons = document.getElementById("colorselector").children;
  for (var i = 0, len = buttons.length; i < len; i++) {
    var button = buttons[i];
    button.id = i;
    button.addEventListener("mousedown", colorSelect);
  }
  set_colors_to_current_palette();
  document.getElementById("currentColor").style =
    "background-color:" + KiddoPaint.Current.color;
  init_color_paging();
}

function init_color_paging() {
  document
    .getElementById("colorprev")
    .addEventListener("mousedown", function () {
      KiddoPaint.Sounds.submenucolor();
      KiddoPaint.Colors.prevPalette();
      set_colors_to_current_palette();
    });
  document
    .getElementById("colornext")
    .addEventListener("mousedown", function () {
      KiddoPaint.Sounds.submenucolor();
      KiddoPaint.Colors.nextPalette();
      set_colors_to_current_palette();
    });
}

function show_sub_toolbar(subtoolbar) {
  reset_ranges();
  var subtoolbars = document.getElementById("subtoolbars").children;
  for (var i = 0, len = subtoolbars.length; i < len; i++) {
    var div = subtoolbars[i];
    if (div.id === subtoolbar) {
      div.className = "subtoolbar";
    } else {
      div.className = "hidden";
    }
  }
}

function highlightSelectedTool(selectedToolId) {
  // A stamp still loading must not take over the tool being picked now.
  KiddoPaint.Sprite.selecting = null;

  // Clear all tool highlights
  document.getElementById("pencil").style = "";
  var colormeBtn = document.getElementById("colorme");
  if (colormeBtn) colormeBtn.style = "";
  document.getElementById("line").style = "";
  document.getElementById("square").style = "";
  document.getElementById("circle").style = "";
  document.getElementById("brush").style = "";
  document.getElementById("stamp").style = "";
  document.getElementById("text").style = "";
  document.getElementById("paintcan").style = "";
  document.getElementById("eraser").style = "";
  document.getElementById("truck").style = "";
  document.getElementById("jumble").style = "";
  document.getElementById("colorpicker").style = "";
  // Highlight selected tool
  document.getElementById(selectedToolId).style =
    "border-color:red; border-width: 5px";
}

// The red border is how a child who can't read sees what is picked.
function show_picked(indexes) {
  var buttons = document
    .getElementById("genericsubmenu")
    .getElementsByTagName("button");
  indexes.forEach(function (index) {
    if (buttons[index]) {
      buttons[index].style = "border-color:red; border-width: 5px";
    }
  });
}

// What each tool was last set to: [first group, second group] of its menu. A child who
// picks a fat rainbow pencil finds it again after using another tool. The pencil and
// line start at width 7, between two buttons, so no width is picked for them yet.
var picked_options = {
  pencil: [null, 7],
  line: [null, 7],
  rectangle: [1, 7],
  oval: [1, 7],
  // One group, always starting on its first button.
  paintcan: [0],
  eraser: [0],
  truck: [0],
};

window.remember_option = function remember_option(menu, group, index) {
  if (picked_options[menu]) picked_options[menu][group] = index;
};

// A tool draws with the options its menu shows as picked. Without running them, a menu
// that lit "plain" drew a rainbow.
function pick_options(menu) {
  var picked = picked_options[menu];
  show_picked(
    picked.map(function (index) {
      return index === null ? 1 : index;
    }),
  );
  picked.forEach(function (index) {
    if (index !== null) KiddoPaint.Submenu[menu][index].handler();
  });
}

function init_tool_bar() {
  document.getElementById("save").addEventListener("mousedown", function () {
    KiddoPaint.Sounds.mainmenu();
    KiddoPaint.FileActions.saveProject().catch(function (err) {
      console.warn("Save Project failed:", err && err.code ? err.code : err);
    });
  });

  var openBtn = document.getElementById("open");
  if (openBtn) {
    openBtn.addEventListener("mousedown", function () {
      KiddoPaint.Sounds.mainmenu();
      KiddoPaint.FileActions.triggerOpenPicker();
    });
  }
  var openInput = document.getElementById("open-picture-input");
  if (openInput) {
    openInput.addEventListener("change", function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      KiddoPaint.FileActions.openFile(file).catch(function (err) {
        console.warn("Open failed:", err && err.code ? err.code : err);
      });
      openInput.value = "";
    });
  }

  document.getElementById("pencil").addEventListener("mousedown", function () {
    highlightSelectedTool("pencil");
    KiddoPaint.Sounds.mainmenu();
    show_generic_submenu("pencil");
    KiddoPaint.Current.tool = KiddoPaint.Tools.Pencil;
    KiddoPaint.Display.canvas.classList = "";
    KiddoPaint.Display.canvas.classList.add("cursor-pencil");

    pick_options("pencil");
  });

  document.getElementById("line").addEventListener("mousedown", function () {
    highlightSelectedTool("line");
    KiddoPaint.Sounds.mainmenu();
    show_generic_submenu("line");
    KiddoPaint.Current.tool = KiddoPaint.Tools.Line;
    KiddoPaint.Display.canvas.classList = "";
    KiddoPaint.Display.canvas.classList.add("cursor-crosshair");

    pick_options("line");
  });

  document.getElementById("square").addEventListener("mousedown", function () {
    highlightSelectedTool("square");
    KiddoPaint.Sounds.mainmenu();
    show_generic_submenu("rectangle");
    KiddoPaint.Current.tool = KiddoPaint.Tools.Rectangle;
    KiddoPaint.Display.canvas.classList = "";
    KiddoPaint.Display.canvas.classList.add("cursor-crosshair");

    pick_options("rectangle");
  });

  document.getElementById("circle").addEventListener("mousedown", function () {
    highlightSelectedTool("circle");
    KiddoPaint.Sounds.mainmenu();
    show_generic_submenu("oval");
    KiddoPaint.Current.tool = KiddoPaint.Tools.Oval;
    KiddoPaint.Display.canvas.classList = "";
    KiddoPaint.Display.canvas.classList.add("cursor-crosshair");

    pick_options("oval");
  });

  document.getElementById("brush").addEventListener("mousedown", function () {
    highlightSelectedTool("brush");
    KiddoPaint.Sounds.mainmenu();
    reset_ranges();
    show_generic_submenu("brush");
    KiddoPaint.Submenu.brush[0].handler();

    // Highlight default brush subtool
    setTimeout(function () {
      var buttons = document
        .getElementById("genericsubmenu")
        .getElementsByTagName("button");
      // Highlight first brush (index 0)
      if (buttons[0]) {
        buttons[0].style = "border-color:red; border-width: 5px";
      }
    }, 0);
  });

  document.getElementById("stamp").addEventListener("mousedown", function () {
    highlightSelectedTool("stamp");
    KiddoPaint.Sounds.mainmenu();
    reset_ranges();
    KiddoPaint.Display.canvas.classList = "";
    KiddoPaint.Display.canvas.classList.add("cursor-none");
    if (KiddoPaint.Current.modifiedCtrl) {
      show_generic_submenu("stickers");
    } else {
      init_sprites_submenu(); // automatically does for current page
      show_generic_submenu("sprites");
      KiddoPaint.Tools.Stamp.useColor = false;
      KiddoPaint.Submenu.sprites[0].handler();
      document.querySelector("#genericsubmenu .stamp-button").style =
        "border-color:red; border-width: 5px";
    }
  });

  document.getElementById("text").addEventListener("mousedown", function () {
    highlightSelectedTool("text");
    KiddoPaint.Sounds.mainmenu();
    init_text_bar("character" + KiddoPaint.Text.page);
    show_sub_toolbar("texttoolbar");
    KiddoPaint.Tools.Stamp.useColor = true;
    KiddoPaint.Current.tool = KiddoPaint.Tools.Stamp;
    KiddoPaint.Stamps.currentFace = KiddoPaint.Text.english.face;
    KiddoPaint.Display.canvas.classList = "";
    KiddoPaint.Display.canvas.classList.add("cursor-none");
  });

  document
    .getElementById("paintcan")
    .addEventListener("mousedown", function () {
      highlightSelectedTool("paintcan");
      KiddoPaint.Sounds.mainmenu();
      show_generic_submenu("paintcan");
      KiddoPaint.Current.tool = KiddoPaint.Tools.PaintCan;
      KiddoPaint.Display.canvas.classList = "";
      KiddoPaint.Display.canvas.classList.add("cursor-bucket");

      pick_options("paintcan");
    });

  document.getElementById("eraser").addEventListener("mousedown", function () {
    highlightSelectedTool("eraser");
    KiddoPaint.Sounds.mainmenu();
    KiddoPaint.Current.tool = KiddoPaint.Tools.Eraser;
    KiddoPaint.Display.canvas.classList = "";
    KiddoPaint.Display.canvas.classList.add("cursor-crosshair");
    show_generic_submenu("eraser");

    pick_options("eraser");
  });

  document.getElementById("truck").addEventListener("mousedown", function () {
    highlightSelectedTool("truck");
    KiddoPaint.Sounds.mainmenu();
    show_generic_submenu("truck");
    KiddoPaint.Current.tool = KiddoPaint.Tools.Cut;
    KiddoPaint.Display.canvas.classList = "";
    KiddoPaint.Display.canvas.classList.add("cursor-crosshair");

    pick_options("truck");
  });

  document
    .getElementById("colorpicker")
    .addEventListener("mousedown", function () {
      highlightSelectedTool("colorpicker");
      KiddoPaint.Sounds.mainmenu();
      show_generic_submenu("colorpicker");
      KiddoPaint.Current.tool = KiddoPaint.Tools.ColorPicker;
      KiddoPaint.Display.canvas.classList = "";
      KiddoPaint.Display.canvas.classList.add("cursor-crosshair");

      // Highlight default colorpicker subtool
      setTimeout(function () {
        var buttons = document
          .getElementById("genericsubmenu")
          .getElementsByTagName("button");
        // Highlight the single eyedropper subtool (index 0)
        if (buttons[0]) {
          buttons[0].style = "border-color:red; border-width: 5px";
        }
      }, 0);
    });

  var colormeButton = document.getElementById("colorme");
  if (colormeButton) {
    colormeButton.addEventListener("mousedown", function () {
      highlightSelectedTool("colorme");
      KiddoPaint.Sounds.mainmenu();
      show_generic_submenu("colorme");
      KiddoPaint.Current.tool = KiddoPaint.Tools.ColorMe;
      KiddoPaint.Display.canvas.classList = "";
      KiddoPaint.Display.canvas.classList.add("cursor-bucket");
      // No auto-load: a page is drawn onto the main canvas only when the user
      // picks one from the submenu, so activating ColorMe never overwrites the
      // drawing in progress. The page tiles (incl. the first one) are right
      // there in the submenu to choose from. Only the page really on the canvas is
      // shown as picked.
      show_picked([
        KiddoPaint.ColorMe.pages.indexOf(KiddoPaint.ColorMe.currentPage),
      ]);
    });
  }

  document.getElementById("undo").addEventListener("mousedown", function () {
    KiddoPaint.Sounds.mainmenu();
    KiddoPaint.Sounds.oops();
    undo(); // holding opt makes undo button not work; remove modifier
  });
  document.getElementById("redo").addEventListener("mousedown", function () {
    KiddoPaint.Sounds.mainmenu();
    KiddoPaint.Sounds.oops();
    KiddoPaint.Display.redo();
  });

  var wackyBtn = document.getElementById("wacky-tv");
  if (wackyBtn) {
    wackyBtn.addEventListener("mousedown", function () {
      if (KiddoPaint.Sounds && KiddoPaint.Sounds.mainmenu) {
        KiddoPaint.Sounds.mainmenu();
      }
      if (KiddoPaint.WackyTV && KiddoPaint.WackyTV.open) {
        KiddoPaint.WackyTV.open();
      }
    });
  }

  document.getElementById("alnext").addEventListener("mousedown", function () {
    KiddoPaint.Sounds.submenuoption();
    KiddoPaint.Text.nextPage();
    init_text_bar("character" + KiddoPaint.Text.page);
  });

  //    document.getElementById('stnext').addEventListener('mousedown', function(e) {
  //        KiddoPaint.Sounds.submenuoption();
  //        (e.which == 1) ? KiddoPaint.Stamps.nextPage(): KiddoPaint.Stamps.prevPage(); // left click is 1, right click is 3
  //        init_stamp_bar('stamp' + KiddoPaint.Stamps.page);
  //    });

  document.getElementById("jumble").addEventListener("mousedown", function () {
    highlightSelectedTool("jumble");
    KiddoPaint.Sounds.mainmenu();
    show_generic_submenu("jumble");
    KiddoPaint.Display.canvas.classList = "";
    KiddoPaint.Display.canvas.classList.add("cursor-guy-smile");
    KiddoPaint.Tools.WholeCanvasEffect.effect = JumbleFx.INVERT;
    KiddoPaint.Current.tool = KiddoPaint.Tools.WholeCanvasEffect;

    // Highlight default mixer subtool
    setTimeout(function () {
      var buttons = document
        .getElementById("genericsubmenu")
        .getElementsByTagName("button");
      // Highlight first effect (index 0)
      if (buttons[0]) {
        buttons[0].style = "border-color:red; border-width: 5px";
      }
    }, 0);
  });
}

function init_text_bar(textgroup) {
  var texttoolbar = KiddoPaint.Text.english[textgroup].letters;
  // first letter / number / symbol is selected when the bar is created:
  KiddoPaint.Tools.Stamp.stamp = texttoolbar[0];
  // clear out old buttons and hide all initially:
  var alphaselect = document.querySelectorAll('*[id^="xal"]');
  for (var i = 0; i < alphaselect.length; i++) {
    var b = alphaselect[i];
    b.style = "display: none;"; // Hide all buttons initially
    b.removeAllChildren();
  }
  // add new buttons and show only the ones we need:
  for (var i = 0; i < texttoolbar.length; i++) {
    var buttonValue = "<h1>" + texttoolbar[i] + "</h1>";
    var button = document.getElementById("xal" + i);
    button.innerHTML = buttonValue;
    // Show this button and apply appropriate styling
    if (i == 0) {
      button.style = "display: block; border-color:red; border-width: 5px";
    } else {
      button.style = "display: block;";
    }
  }
}

function init_subtool_bars() {
  init_pencil_subtoolbar();
  init_text_subtoolbar();
}

function init_pencil_subtoolbar() {
  // this is the default, so we show show it
  show_generic_submenu("pencil");
  KiddoPaint.Display.canvas.classList = "";
  KiddoPaint.Display.canvas.classList.add("cursor-pencil");

  // Highlight default subtools with red outline
  setTimeout(function () {
    pick_options("pencil");
  }, 0);
}

// Returns true when the keystroke was claimed by the text-tool speech
// pipeline so the caller can short-circuit other shortcut handling.
function handle_text_tool_key(e) {
  if (!KiddoPaint.Speech) return false;
  var textbar = document.getElementById("texttoolbar");
  if (!textbar || textbar.classList.contains("hidden")) return false;
  // Skip IME composition.
  if (e.isComposing || e.keyCode === 229) return false;
  // Don't intercept modifier shortcuts (Cmd/Ctrl/Alt + letter).
  if (e.ctrlKey || e.altKey || e.metaKey) return false;
  var ch = typeof e.key === "string" ? e.key : "";
  if (!KiddoPaint.Speech.SPEAK_PATTERN.test(ch)) return false;
  var upper = ch.toUpperCase();
  KiddoPaint.Tools.Stamp.stamp = upper;
  // If the matching letter button is currently visible, highlight it so the
  // UI mirrors keyboard selection. If the typed character isn't on the
  // current page, leave the existing highlight alone.
  var buttons = document.querySelectorAll('*[id^="xal"]');
  for (var i = 0; i < buttons.length; i++) {
    if (buttons[i].textContent === upper) {
      highlightTextButton(buttons[i], buttons);
      break;
    }
  }
  KiddoPaint.Speech.speak(upper);
  // Prevent the key from being treated as a single-key shortcut (e.g. digit
  // multiplier, 'n' next color) when shortcuts are enabled.
  e.preventDefault();
  return true;
}

function highlightTextButton(selected, buttons) {
  for (var button of buttons) {
    button.style.borderColor = "";
    button.style.borderWidth = "";
  }
  selected.style.borderColor = "red";
  selected.style.borderWidth = "5px";
}

function update_speech_mute_button() {
  var btn = document.getElementById("speechmute");
  if (!btn || !KiddoPaint.Speech) return;
  var muted = KiddoPaint.Speech.isMuted();
  var label = muted ? "Unmute typed-letter speech" : "Mute typed-letter speech";
  btn.title = label;
  btn.setAttribute("aria-label", label);
  btn.setAttribute("aria-pressed", muted ? "true" : "false");
  var h1 = btn.querySelector("h1");
  if (h1) h1.textContent = muted ? "🔇" : "🔊";
}

function init_text_subtoolbar() {
  var muteBtn = document.getElementById("speechmute");
  if (muteBtn && KiddoPaint.Speech) {
    muteBtn.addEventListener("mousedown", function (ev) {
      ev.preventDefault();
      KiddoPaint.Speech.toggleMuted();
      update_speech_mute_button();
    });
    update_speech_mute_button();
  }
  var alphaselect = document.querySelectorAll('*[id^="xal"]');
  for (var i = 0; i < alphaselect.length; i++) {
    var alphaButton = alphaselect[i];
    alphaButton.addEventListener("mousedown", function (ev) {
      reset_ranges();
      var button = ev.currentTarget;
      var label = button.textContent;
      if (!label) return;
      KiddoPaint.Tools.Stamp.stamp = label;
      KiddoPaint.Sounds.Library.playKey(KiddoPaint.Tools.Stamp.stamp);
      highlightTextButton(button, alphaselect);
    });
  }
}

// The press in progress: the tool that received mousedown, and its latest event. That
// tool gets every event until mouseup, whatever Current.tool becomes in between.
var stroke = null;

// The browser only counts a press as a tap if the finger holds still and is the only one
// on the glass. A small child's finger rolls, and the other hand rests on the picture, so
// buttons seemed dead. If a finger comes up on the button it went down on, press it.
function init_clumsy_presses() {
  var presses = new Map(); // finger -> where it went down on which button
  document.addEventListener(
    "touchstart",
    function (e) {
      Array.from(e.changedTouches).forEach(function (touch) {
        var button = touch.target.closest?.("button");
        if (button) {
          presses.set(touch.identifier, {
            button: button,
            touch: touch,
            at: button.getBoundingClientRect(),
          });
        } else presses.delete(touch.identifier);
      });
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    "touchend",
    function (e) {
      Array.from(e.changedTouches).forEach(function (touch) {
        var press = presses.get(touch.identifier);
        presses.delete(touch.identifier);
        if (!press) return;
        // The button moved with the finger: that was scrolling, not pressing.
        var now = press.button.getBoundingClientRect();
        if (now.top !== press.at.top || now.left !== press.at.left) return;
        var rolled = Math.hypot(
          touch.clientX - press.touch.clientX,
          touch.clientY - press.touch.clientY,
        );
        if (rolled < 10 && e.touches.length === 0) return; // an ordinary tap
        var under = document.elementFromPoint(touch.clientX, touch.clientY);
        if (!press.button.contains(under)) return;
        // Stop the browser pressing it a second time.
        if (e.cancelable) e.preventDefault();
        ["mousedown", "mouseup", "click"].forEach(function (type) {
          press.button.dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              cancelable: true,
              clientX: touch.clientX,
              clientY: touch.clientY,
            }),
          );
        });
      });
    },
    { capture: true, passive: false },
  );
  document.addEventListener(
    "touchcancel",
    function (e) {
      Array.from(e.changedTouches).forEach(function (touch) {
        presses.delete(touch.identifier);
      });
    },
    true,
  );
}

// Tools that draw along the way the finger moves, so a tap held still drew nothing at all.
function draws_by_dragging(tool) {
  var T = KiddoPaint.Tools;
  return (
    [
      T.Line,
      T.Starburst,
      T.Rectangle,
      T.Oval,
      T.Scribble,
      T.Contours,
      T.Pines,
      T.Kaleidoscope,
      T.Inverter,
      T.Looper,
      T.EraserHiddenPicture,
      T.MixerSnowflakes,
      T.MixerWrapAround,
      T.MixerZoomIn,
    ].includes(tool) ||
    (tool === T.WholeCanvasEffect && tool.effect === JumbleFx.SWIRL)
  );
}

// Give such a tool a small wiggle under the fingertip. Returns where it ended.
function wiggle(tool, ev) {
  var end;
  // Always toward the middle, so a tap at the edge has room.
  var right = ev._x < KiddoPaint.Display.canvas.width / 2 ? 1 : -1;
  var down = ev._y < KiddoPaint.Display.canvas.height / 2 ? 1 : -1;
  [
    [12, -8],
    [-10, 10],
    [36, 24],
  ].forEach(function (step) {
    end = {
      _x: Math.max(0, ev._x + step[0] * right),
      _y: Math.max(0, ev._y + step[1] * down),
    };
    tool.mousemove(end);
  });
  KiddoPaint.Display.clearPreview();
  return end;
}

// A half-made XY to XY shape is the last thing the child did, and it isn't in the
// saved history yet; take that away before touching the picture underneath.
function undo() {
  var xy = KiddoPaint.Tools.Astroid;
  if (KiddoPaint.Current.tool === xy && xy.points.length) {
    xy.points = [];
    KiddoPaint.Display.clearTmp();
    return;
  }
  KiddoPaint.Display.undo();
}

// End the press for the child. `released` means the pointer really left; otherwise nobody
// chose to let go, and a tool whose release wipes the picture has `giveUp` for that.
function finish_stroke(released) {
  if (stroke) {
    var ending = stroke;
    stroke = null;
    if (!released && ending.tool.giveUp) ending.tool.giveUp();
    else ending.tool.mouseup(ending.ev);
  }
  // A running effect draws on these layers; leave them to it.
  if (KiddoPaint.Display.effect) return;
  KiddoPaint.Display.clearPreview();
  KiddoPaint.Display.clearAnim();
  KiddoPaint.Display.clearBnim();
}

function ev_canvas(ev) {
  if (!ev || KiddoPaint.Display.restoringDrawing) {
    return;
  }
  if (KiddoPaint.Display.effect && !(stroke && ev.type === "mouseup")) {
    return;
  }
  // pre event
  KiddoPaint.Display.step += 1;
  KiddoPaint.Display.clearPreview();
  KiddoPaint.Current.ev = ev;

  // Map the pointer from display (CSS) pixels to backing-store pixels. The canvas is
  // CSS-scaled to fit the window (WS1) while the backing store stays 1300x650, so
  // offsetX/Y (display px) no longer equal backing px — drawing would land in the wrong
  // place. Remap via the canvas rect + scale. This also covers touch, whose synthetic
  // mouse events carry clientX/Y. (KiddoPaint.Display.canvas is tmpCanvas, the layer the
  // listeners are on; all five layers share the same size/position.)
  var rect = KiddoPaint.Display.canvas.getBoundingClientRect();
  var cw = KiddoPaint.Display.canvas.width;
  var ch = KiddoPaint.Display.canvas.height;
  var scaleX = rect.width ? cw / rect.width : 1;
  var scaleY = rect.height ? ch / rect.height : 1;
  // Round to integer backing pixels and clamp to the canvas. Tools index the pixel
  // buffer with these (e.g. paintcan flood fill: (y*width + x)*4); a fractional or
  // out-of-range value reads undefined from the typed array, which breaks color
  // comparisons and sends the fill into a runaway loop (frozen tab).
  ev._x = Math.max(0, Math.min(cw - 1, Math.round((ev.clientX - rect.left) * scaleX)));
  ev._y = Math.max(0, Math.min(ch - 1, Math.round((ev.clientY - rect.top) * scaleY)));

  // handle event
  if (ev.type === "touchstart") {
    ev.type = "mousedown";
  }
  if (ev.type === "touchmove") {
    ev.type = "mousemove";
  }
  if (ev.type === "touchend") {
    ev.type = "mouseup";
  }

  if (ev.type === "mousedown") {
    finish_stroke();
    stroke = { tool: KiddoPaint.Current.tool, start: ev, ev: ev, moved: false };
  }
  var tool = stroke ? stroke.tool : KiddoPaint.Current.tool;
  var tapped = false;
  if (ev.type === "mouseup") {
    tapped = stroke && !stroke.moved;
    stroke = null;
  } else if (stroke) {
    if (distanceBetween(stroke.start, ev) > 4) stroke.moved = true;
    stroke.ev = ev;
  }
  var func = tool[ev.type];
  if (func) {
    func(tapped && draws_by_dragging(tool) ? wiggle(tool, ev) : ev);
  }

  // common ev processing
  common_ev_proc(ev);

  KiddoPaint.Current.prevEv = ev;
  KiddoPaint.Current.prevEvTs = Date.now();
}

function common_ev_proc(ev) {
  if (!KiddoPaint.Current.prevEv) return;

  var dist = distanceBetween(KiddoPaint.Current.prevEv, ev);
  var tsdelta = Date.now() - KiddoPaint.Current.prevEvTs + 1;
  var velocity = ((1.0 * dist) / tsdelta) * 1000.0;
  KiddoPaint.Current.velocity = velocity;
  KiddoPaint.Current.velocityMultiplier =
    velocity > 1000 ? velocity / 1000 : 1.0;
  if (KiddoPaint.Current.velToggle) {
    KiddoPaint.Current.scaling = KiddoPaint.Current.velocityMultiplier;
  }
}

function mouse_wheel(ev) {
  var delta = Math.max(-1, Math.min(1, ev.wheelDelta || -ev.detail));
  if (KiddoPaint.Current.modified) {
    KiddoPaint.Current.modifiedRange += delta;
    if (KiddoPaint.Current.modifiedRange > 100) {
      KiddoPaint.Current.modifiedRange = -100;
    } else if (KiddoPaint.Current.modifiedRange < -100) {
      KiddoPaint.Current.modifiedRange = 100;
    }
  } else if (KiddoPaint.Current.modifiedAlt) {
    KiddoPaint.Current.modifiedAltRange += delta;
    if (KiddoPaint.Current.modifiedAltRange > 100) {
      KiddoPaint.Current.modifiedAltRange = -100;
    } else if (KiddoPaint.Current.modifiedAltRange < -100) {
      KiddoPaint.Current.modifiedAltRange = 100;
    }
  } else if (KiddoPaint.Current.modifiedCtrl) {
    KiddoPaint.Current.modifiedCtrlRange += delta;
    if (KiddoPaint.Current.modifiedCtrlRange > 100) {
      KiddoPaint.Current.modifiedCtrlRange = -100;
    } else if (KiddoPaint.Current.modifiedCtrlRange < -100) {
      KiddoPaint.Current.modifiedCtrlRange = 100;
    }
  }
  // Redraw the preview. Replaying a press instead would stamp twice.
  if (KiddoPaint.Current.ev?.type === "mousemove") {
    ev_canvas(KiddoPaint.Current.ev);
  }
  if (ev.preventDefault) {
    ev.preventDefault();
  }
  ev.returnValue = false;
  return false;
}

function image_upload(ev) {
  var files = ev.dataTransfer && ev.dataTransfer.files;
  if (files && files.length > 0) {
    var file = files[0];
    // Alt-drop preserves the legacy placer-tool flow (drag-to-position the
    // image at native size). Default drop routes through the shared
    // Open/Import pipeline: decode + letterbox-fit + single undoable composite.
    if (
      !KiddoPaint.FileActions.isProjectFile(file) &&
      KiddoPaint.Current.modifiedAlt &&
      typeof FileReader !== "undefined"
    ) {
      var reader = new FileReader();
      reader.onload = function (evt) {
        var img = new Image();
        img.onload = function () {
          KiddoPaint.Tools.Placer.image = img;
          KiddoPaint.Tools.Placer.size = {
            width: img.width,
            height: img.height,
          };
          KiddoPaint.Tools.Placer.prevTool = KiddoPaint.Current.tool;
          KiddoPaint.Current.tool = KiddoPaint.Tools.Placer;
        };
        img.src = evt.target.result;
      };
      reader.readAsDataURL(file);
    } else if (KiddoPaint.FileActions) {
      KiddoPaint.FileActions.openFile(file).catch(function (err) {
        console.warn("drop import failed:", err && err.code ? err.code : err);
      });
    }
  }
  if (ev.preventDefault) {
    ev.preventDefault();
  }
  ev.returnValue = false;
  return false;
}
