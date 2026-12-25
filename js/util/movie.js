// 🎬 The picture draws itself again, with the noises it made the first time.
//
// While a child draws, small copies of the picture are kept in memory (never saved or
// sent anywhere), along with whichever sound played. Pressing 🎬 plays them back on a
// sheet laid over the canvases, so the drawing itself is never touched.
KiddoPaint.Movie = (function () {
  var WIDTH = 650;
  var HEIGHT = 325;
  var SAMPLE_MS = 250; // how often a stroke in progress is filmed
  var MAX_FRAMES = 120; // about 3 MB a film
  var MAX_FILMS = 3;
  var FRAME_MS = 110;
  var MIN_MS = 1600;
  var MAX_MS = 12000;
  var SAME_SOUND_MS = 350;
  var DRAG_PX = 12; // less than this is a tap

  // Undoing a clear brings the old drawing back, so its film waits here.
  // Oldest first; each frame is { blob, sound }.
  var films = new Map();
  var fingers = new Set();
  var sampler = null;
  var changeTimer = null;
  var showing = null;
  // One small sheet kept in ordinary memory: reading a picture back from the graphics
  // chip for every frame made strokes stutter on a slow tablet.
  var copy = sheet();
  var copyContext = copy.getContext("2d", { willReadFrequently: true });

  function film() {
    var id = KiddoPaint.Display.currentDrawingId
      ? KiddoPaint.Display.currentDrawingId()
      : "";
    var frames = films.get(id) || [];
    films.delete(id);
    films.set(id, frames);
    if (films.size > MAX_FILMS) films.delete(films.keys().next().value);
    return frames;
  }

  function sheet() {
    var canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    return canvas;
  }

  function paint(context, layers) {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, WIDTH, HEIGHT);
    layers.forEach(function (layer) {
      context.drawImage(layer, 0, 0, WIDTH, HEIGHT);
    });
  }

  // Too long: keep every other frame, so the whole story still fits.
  function thin(frames) {
    var kept = frames.filter(function (frame, i) {
      if (i % 2 === 0 || i === frames.length - 1) return true;
      if (!frames[i - 1].sound) frames[i - 1].sound = frame.sound;
      return false;
    });
    frames.splice.apply(frames, [0, frames.length].concat(kept));
  }

  function filmNow() {
    var D = KiddoPaint.Display;
    var frames = film();
    // Only the full-screen effects draw on the other two layers, and each layer costs.
    var layers = D.effect ? [D.main_canvas, D.bnimCanvas, D.animCanvas] : [D.main_canvas];
    paint(copyContext, layers.concat(D.canvas));
    var frame = { blob: null, sound: null };
    var before = frames[frames.length - 1];
    frames.push(frame);
    copy.toBlob(
      function (blob) {
        frame.blob = blob;
        if (!before || !before.blob || !blob || before.blob.size !== blob.size) return;
        // A finger holding still: same picture, no new frame.
        Promise.all([before.blob.arrayBuffer(), blob.arrayBuffer()]).then(function (files) {
          var earlier = new Uint8Array(files[0]);
          var same = new Uint8Array(files[1]).every(function (byte, i) {
            return byte === earlier[i];
          });
          var at = frames.indexOf(frame);
          if (!same || at < 1) return;
          if (!before.sound) before.sound = frame.sound;
          frames.splice(at, 1);
        });
      },
      "image/jpeg",
      0.8,
    );
    if (frames.length > MAX_FRAMES) thin(frames);
  }

  function sample() {
    if (!fingers.size && !KiddoPaint.Display.effect) {
      clearInterval(sampler);
      sampler = null;
    }
    filmNow();
  }

  function fingerDown(ev) {
    if (showing || ev.target !== KiddoPaint.Display.canvas) return;
    fingers.add(ev.pointerId);
    if (sampler) return;
    filmNow(); // the picture as it was before this stroke
    sampler = setInterval(sample, SAMPLE_MS);
  }

  function fingerUp(ev) {
    fingers.delete(ev.pointerId);
  }

  // The drawing just changed. Many changes in a row are filmed once.
  function changed() {
    if (changeTimer || showing) return;
    changeTimer = setTimeout(function () {
      changeTimer = null;
      filmNow();
    }, 30);
  }

  // A sound just played. Only noises made by drawing belong in the film.
  function heard(audio) {
    if (!sampler || showing) return;
    var frames = film();
    if (frames.length) frames[frames.length - 1].sound = audio;
  }

  function button() {
    return document.getElementById("movie-btn");
  }

  // A finger that lands on the film and keeps going is drawing. The browser ties the
  // whole touch to the film's sheet, so hand it on to the canvas; a tap stays here.
  function handOnDrags(element) {
    var first = null;
    var handedOn = false;
    function handOn(type, touch) {
      KiddoPaint.Display.canvas.dispatchEvent(
        new TouchEvent(type, { cancelable: true, touches: [touch], changedTouches: [touch] }),
      );
    }
    function on(type, handler) {
      element.addEventListener(
        type,
        function (ev) {
          ev.preventDefault();
          handler(ev);
        },
        { passive: false },
      );
    }
    function sameFinger(ev) {
      return Array.from(ev.changedTouches).find(function (touch) {
        return first && touch.identifier === first.identifier;
      });
    }
    on("touchstart", function (ev) {
      if (!first) first = ev.changedTouches[0];
    });
    on("touchmove", function (ev) {
      var touch = sameFinger(ev);
      if (!touch) return;
      var moved = Math.hypot(touch.clientX - first.clientX, touch.clientY - first.clientY);
      if (!handedOn && moved > DRAG_PX) {
        handedOn = true;
        handOn("touchstart", first);
      }
      if (handedOn) handOn("touchmove", touch);
    });
    ["touchend", "touchcancel"].forEach(function (type) {
      on(type, function (ev) {
        var touch = sameFinger(ev);
        if (!touch) return;
        if (handedOn) handOn(type, touch);
        first = null;
        handedOn = false;
      });
    });
  }

  function stop(finished) {
    if (!showing) return;
    var element = showing;
    showing = null;
    button().textContent = "🎬";
    if (finished) {
      element.remove();
      return;
    }
    // Stay a moment, unseen, to catch the rest of the tap that stopped the film.
    // Otherwise it would land on the drawing underneath.
    element.style.opacity = "0";
    setTimeout(function () {
      element.remove();
    }, 350);
  }

  function wait(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  async function play() {
    if (showing) return;
    KiddoPaint.Display.settle();
    var frames = film().slice();
    var element = sheet();
    element.id = "kp-movie";
    element.setAttribute("aria-hidden", "true");
    showing = element;
    fingers.clear();
    var context = element.getContext("2d");
    paint(context, []);
    KiddoPaint.Display.main_canvas.parentNode.appendChild(element);
    handOnDrags(element);
    button().textContent = "⏹️";

    var pause =
      Math.min(MAX_MS, Math.max(MIN_MS, frames.length * FRAME_MS)) / (frames.length + 1);
    var lastSound = null;
    var lastSoundAt = 0;
    await wait(pause);
    for (var i = 0; i < frames.length && showing === element; i++) {
      var shownAt = performance.now();
      if (frames[i].blob) {
        var picture = await createImageBitmap(frames[i].blob).catch(function () {
          return null;
        });
        if (showing !== element) return;
        if (picture) paint(context, [picture]);
      }
      var sound = frames[i].sound;
      if (sound && (sound !== lastSound || shownAt - lastSoundAt > SAME_SOUND_MS)) {
        lastSound = sound;
        lastSoundAt = shownAt;
        try { sound.currentTime = 0; } catch (error) {}
        KiddoPaint.Sounds.Library.safePlay(sound);
      }
      await wait(Math.max(0, pause - (performance.now() - shownAt)));
    }
    if (showing !== element) return;

    paint(context, [KiddoPaint.Display.main_canvas]);
    element.className = "ta-da";
    KiddoPaint.Sounds.Library.playSingle("doorwow");
    await wait(1100);
    if (showing === element) stop(true);
  }

  function init() {
    document.addEventListener("pointerdown", fingerDown, true);
    document.addEventListener("pointerup", fingerUp, true);
    document.addEventListener("pointercancel", fingerUp, true);
    // Any touch ends the film: the child wants to draw, or wants something else.
    document.addEventListener(
      "pointerdown",
      function (ev) {
        if (showing && !button().contains(ev.target)) stop();
      },
      true,
    );
    button().addEventListener("click", function () {
      if (showing) stop();
      else play();
    });
  }

  return { init: init, changed: changed, heard: heard };
})();
