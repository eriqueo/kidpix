// hack to unlock audios for safari: https://curtisrobinson.medium.com/how-to-auto-play-audio-in-safari-with-javascript-21d50b0a2765
// hack 2: https://stackoverflow.com/a/68107904
// hack 3: https://stackoverflow.com/a/31351186
// XXX FIXME TODO: switch everything to lazy load; too many audios() throws error in chrome

KiddoPaint.Sounds.Library = {};
KiddoPaint.Sounds.Library.enabled = true;
KiddoPaint.Sounds.Library._priming = new WeakMap();

// Current iPadOS maps the Audio Session API's transient category to AVAudioSession's
// ambient category. That keeps these optional drawing noises audible normally
// while allowing the hardware Silent Mode switch to mute them. Browsers without
// the Audio Session API retain their existing behavior.
KiddoPaint.Sounds.Library.configureAudioSession = function () {
  try {
    if (navigator.audioSession) navigator.audioSession.type = "transient";
  } catch (error) {}
};
KiddoPaint.Sounds.Library.configureAudioSession();

// iPadOS grants playback per HTMLAudioElement. Prime the three sounds used by
// the physical acceptance path during the first real touch/pointer gesture,
// then queue any requested sound behind its silent prime. Failed play promises
// are consumed so Safari never leaves an unhandled rejection behind.
KiddoPaint.Sounds.Library.safePlay = function (audio) {
  if (!audio) return Promise.resolve(false);
  if (KiddoPaint.Movie) KiddoPaint.Movie.heard(audio);
  var priming = KiddoPaint.Sounds.Library._priming.get(audio);
  if (priming) {
    return priming.then(function () {
      return KiddoPaint.Sounds.Library.safePlay(audio);
    });
  }
  try {
    var result = audio.play();
    return result && typeof result.then === "function"
      ? result.then(
          function () { return true; },
          function () { return false; },
        )
      : Promise.resolve(true);
  } catch (error) {
    return Promise.resolve(false);
  }
};

KiddoPaint.Sounds.Library.primeAudio = function (audio) {
  if (!audio) return Promise.resolve(false);
  var existing = KiddoPaint.Sounds.Library._priming.get(audio);
  if (existing) return existing;
  var wasMuted = audio.muted;
  audio.muted = true;
  var result;
  try {
    result = audio.play();
  } catch (error) {
    audio.muted = wasMuted;
    return Promise.resolve(false);
  }
  var priming = Promise.resolve(result).then(
    function () {
      audio.pause();
      try { audio.currentTime = 0; } catch (error) {}
      audio.muted = wasMuted;
      KiddoPaint.Sounds.Library._priming.delete(audio);
      return true;
    },
    function () {
      audio.muted = wasMuted;
      KiddoPaint.Sounds.Library._priming.delete(audio);
      return false;
    },
  );
  KiddoPaint.Sounds.Library._priming.set(audio, priming);
  return priming;
};

KiddoPaint.Sounds.Library.unlockPrimarySounds = function () {
  if (KiddoPaint.Sounds.Library._unlockPending) return;
  KiddoPaint.Sounds.Library._unlockPending = true;
  var names = ["pencil", "stamp", "eraser"];
  Promise.all(
    names.map(function (name) {
      return KiddoPaint.Sounds.Library.primeAudio(
        KiddoPaint.Sounds.Library[name] && KiddoPaint.Sounds.Library[name][0],
      );
    }),
  ).then(function (results) {
    KiddoPaint.Sounds.Library._unlockPending = false;
    if (results.every(Boolean)) {
      document.removeEventListener("touchstart", KiddoPaint.Sounds.Library.unlockPrimarySounds, true);
      document.removeEventListener("pointerdown", KiddoPaint.Sounds.Library.unlockPrimarySounds, true);
    }
  });
};

// array to randomize
// Keep a stable element for iPad gesture priming. The offline installer
// already fetches every clip, so only request media here when it plays.
function toolAudio(url) {
  var audio = new Audio();
  audio.preload = "none";
  audio.src = url;
  return audio;
}

KiddoPaint.Sounds.Library.explosion = [
  toolAudio("snd/eraser/eraser-tnt-explosion.mp3"),
];
KiddoPaint.Sounds.Library.oops = [
  toolAudio("snd/oops/oops0.mp3"),
  toolAudio("snd/oops/oops1.mp3"),
  toolAudio("snd/oops/oops2.mp3"),
  toolAudio("snd/oops/oops3.mp3"),
];
KiddoPaint.Sounds.Library.bubblepops = [
  toolAudio("snd/misc/bubble-pop-1.mp3"),
  toolAudio("snd/misc/bubble-pop-2.mp3"),
  toolAudio("snd/misc/bubble-pop-3.mp3"),
  toolAudio("snd/misc/bubble-pop-4.mp3"),
  toolAudio("snd/misc/bubble-pop-5.mp3"),
];

// single sounds
KiddoPaint.Sounds.Library.pencil = [toolAudio("snd/pencil/pencil.mp3")];
KiddoPaint.Sounds.Library.stamp = [toolAudio("snd/stamp/stamp.mp3")];
KiddoPaint.Sounds.Library.paintcan = [toolAudio("snd/paintcan/paintcan.mp3")];
KiddoPaint.Sounds.Library.mainmenu = [
  toolAudio("snd/misc/click-main-tools.mp3"),
];
KiddoPaint.Sounds.Library.submenucolor = [
  toolAudio("snd/misc/click-submenu-color.mp3"),
];
KiddoPaint.Sounds.Library.submenuoption = [
  toolAudio("snd/misc/click-submenu-options.mp3"),
];
KiddoPaint.Sounds.Library.box = [toolAudio("snd/misc/box-during-approx.mp3")];
KiddoPaint.Sounds.Library.circle = [
  toolAudio("snd/circle/circle-during-approx.mp3"),
];

// KiddoPaint.Sounds.Library. = [toolAudio('snd/')];

KiddoPaint.Sounds.Library.eraserfade = [toolAudio("snd/eraser/fade-2.mp3")];
KiddoPaint.Sounds.Library.eraser = [toolAudio("snd/eraser/eraser.mp3")];
KiddoPaint.Sounds.Library.doordingdong = [
  toolAudio("snd/eraser/doorbell-ding-dong.mp3"),
];
KiddoPaint.Sounds.Library.doorcreak = [
  toolAudio("snd/eraser/doorbell-door-creak.mp3"),
];
KiddoPaint.Sounds.Library.doorwow = [
  toolAudio("snd/eraser/doorbell-wwoooowwww.mp3"),
];
KiddoPaint.Sounds.Library.brushbubbly = [toolAudio("snd/brush/bubbly.mp3")];
KiddoPaint.Sounds.Library.brushleakypen = [
  toolAudio("snd/brush/leaky-pen.mp3"),
];
KiddoPaint.Sounds.Library.brushzigzag = [toolAudio("snd/brush/zigzag.mp3")];
KiddoPaint.Sounds.Library.brushdots = [toolAudio("snd/brush/dots.mp3")];
KiddoPaint.Sounds.Library.brushpies = [toolAudio("snd/brush/pies.mp3")];
KiddoPaint.Sounds.Library.brushecho = [toolAudio("snd/brush/owl.mp3")];
KiddoPaint.Sounds.Library.brushnorthern = [toolAudio("snd/brush/northern.mp3")];
KiddoPaint.Sounds.Library.brushfuzzer = [toolAudio("snd/brush/fuzzer.mp3")];
KiddoPaint.Sounds.Library.brushzoom = [toolAudio("snd/brush/zoom.mp3")];
KiddoPaint.Sounds.Library.brushpines = [toolAudio("snd/brush/pines.mp3")];
KiddoPaint.Sounds.Library.brushtwirly = [toolAudio("snd/brush/twirly.mp3")];
KiddoPaint.Sounds.Library.brushkaliediscope = [
  toolAudio("snd/brush/kaliediscope.mp3"),
];
KiddoPaint.Sounds.Library.brushrollingdots = [
  toolAudio("snd/brush/rollingdots.mp3"),
];
KiddoPaint.Sounds.Library.brushinvert = [toolAudio("snd/brush/inverter.mp3")];
KiddoPaint.Sounds.Library.brushguil = [toolAudio("snd/brush/guilloche.mp3")];
KiddoPaint.Sounds.Library.brushtree = [toolAudio("snd/brush/tree.mp3")];
KiddoPaint.Sounds.Library.brushstars = [toolAudio("snd/brush/stars.mp3")];
KiddoPaint.Sounds.Library.brushxos = [toolAudio("snd/brush/xos.mp3")];
KiddoPaint.Sounds.Library.brushcards = [toolAudio("snd/brush/cards.mp3")];
KiddoPaint.Sounds.Library.brushshapes = [toolAudio("snd/brush/shapes.mp3")];
KiddoPaint.Sounds.Library.brushprints = [toolAudio("snd/brush/prints.mp3")];
KiddoPaint.Sounds.Library.brushspraypaint = [
  toolAudio("snd/brush/spraypaint.mp3"),
];

KiddoPaint.Sounds.Library.mixerwallpaper = [
  toolAudio("snd/mixer/wallpaper-jitter-boingo.mp3"),
];
KiddoPaint.Sounds.Library.mixerinvert = [
  toolAudio("snd/mixer/inverter-rolling-sound.mp3"),
];
KiddoPaint.Sounds.Library.mixervenetian = [toolAudio("snd/mixer/venetian.mp3")];
KiddoPaint.Sounds.Library.mixershadowbox = [
  toolAudio("snd/mixer/shadow-boxes.mp3"),
];
KiddoPaint.Sounds.Library.mixerpip = [
  toolAudio("snd/mixer/pip-drum-crash-1.mp3"),
];
KiddoPaint.Sounds.Library.mixerframe = [
  toolAudio("snd/misc/western-gun-shot-twirl.mp3"),
];

// New custom kid-friendly sounds for the new tools (Count Down, Black Hole,
// Snowflakes, Splash). Stylistic fan-build equivalents — see PR for details.
KiddoPaint.Sounds.Library.countdowntick = [
  toolAudio("snd/eraser/countdown-tick.mp3"),
];
KiddoPaint.Sounds.Library.countdownding = [
  toolAudio("snd/eraser/countdown-ding.mp3"),
];
KiddoPaint.Sounds.Library.blackholewhoosh = [
  toolAudio("snd/eraser/blackhole-whoosh.mp3"),
];
KiddoPaint.Sounds.Library.mixersnowflakes = [
  toolAudio("snd/mixer/snowflake-sparkle.mp3"),
];
KiddoPaint.Sounds.Library.mixersplash = [
  toolAudio("snd/mixer/splash-splat.mp3"),
];

KiddoPaint.Sounds.Library.unimpl = [toolAudio("snd/misc/chord.mp3")];
KiddoPaint.Sounds.Library.todo = [toolAudio("snd/misc/todo.m4a")];

// multipart sounds; start, during, end
KiddoPaint.Sounds.Library.line = [
  toolAudio("snd/line/line-start.mp3"),
  toolAudio("snd/line/line-start.mp3"),
  toolAudio("snd/line/line-end.mp3"),
];
KiddoPaint.Sounds.Library.truck = [
  toolAudio("snd/truck/truck-truckin.mp3"),
  toolAudio("snd/truck/truck-truckin-go.mp3"),
  toolAudio("snd/truck/truck-skid.mp3"),
];
KiddoPaint.Sounds.Library.xy = [
  toolAudio("snd/brush/xy-start.mp3"),
  toolAudio("snd/brush/xy-during.mp3"),
  toolAudio("snd/brush/xy-end.mp3"),
];

KiddoPaint.Sounds.Library.english = {
  A: "snd/text/letters/a.mp3",
  B: "snd/text/letters/b.mp3",
  C: "snd/text/letters/c.mp3",
  D: "snd/text/letters/d.mp3",
  E: "snd/text/letters/e.mp3",
  F: "snd/text/letters/f.mp3",
  G: "snd/text/letters/g.mp3",
  H: "snd/text/letters/h.mp3",
  I: "snd/text/letters/i.mp3",
  J: "snd/text/letters/j.mp3",
  K: "snd/text/letters/k.mp3",
  L: "snd/text/letters/l.mp3",
  M: "snd/text/letters/m.mp3",
  N: "snd/text/letters/n.mp3",
  O: "snd/text/letters/o.mp3",
  P: "snd/text/letters/p.mp3",
  Q: "snd/text/letters/q.mp3",
  R: "snd/text/letters/r.mp3",
  S: "snd/text/letters/s.mp3",
  T: "snd/text/letters/t.mp3",
  U: "snd/text/letters/u.mp3",
  V: "snd/text/letters/v.mp3",
  W: "snd/text/letters/w.mp3",
  X: "snd/text/letters/x.mp3",
  Y: "snd/text/letters/y.mp3",
  Z: "snd/text/letters/z.mp3",
  0: "snd/text/numbers/0.mp3",
  1: "snd/text/numbers/1.mp3",
  2: "snd/text/numbers/2.mp3",
  3: "snd/text/numbers/3.mp3",
  4: "snd/text/numbers/4.mp3",
  5: "snd/text/numbers/5.mp3",
  6: "snd/text/numbers/6.mp3",
  7: "snd/text/numbers/7.mp3",
  8: "snd/text/numbers/8.mp3",
  9: "snd/text/numbers/9.mp3",

  10: "snd/text/numbers/jcp - 10.m4a",
  11: "snd/text/numbers/jcp - 11.m4a",
  12: "snd/text/numbers/jcp - 12.m4a",
  13: "snd/text/numbers/jcp - 13.m4a",
  14: "snd/text/numbers/jcp - 14.m4a",
  15: "snd/text/numbers/jcp - 15.m4a",
  16: "snd/text/numbers/jcp - 16.m4a",
  17: "snd/text/numbers/jcp - 17.m4a",
  18: "snd/text/numbers/jcp - 18.m4a",
  19: "snd/text/numbers/jcp - 19.m4a",
  20: "snd/text/numbers/jcp - 20.m4a",
  21: "snd/text/numbers/jcp - 21.m4a",
  22: "snd/text/numbers/jcp - 22.m4a",
  23: "snd/text/numbers/jcp - 23.m4a",
  24: "snd/text/numbers/jcp - 24.m4a",
  25: "snd/text/numbers/jcp - 25.m4a",

  _: "snd/text/symbols/dp - underscore.m4a",
  "*": "snd/text/symbols/dp - star.m4a",
  "/": "snd/text/symbols/dp - slash.m4a",
  "'": "snd/text/symbols/dp - single quote.m4a",
  ";": "snd/text/symbols/dp - semicolon.m4a",
  ")": "snd/text/symbols/dp - right paren.m4a",
  "]": "snd/text/symbols/dp - right bracket.m4a",
  "}": "snd/text/symbols/dp - right brace.m4a",
  "?": "snd/text/symbols/dp - question mark.m4a",
  "#": "snd/text/symbols/dp - pound.m4a",
  "+": "snd/text/symbols/dp - plus.m4a",
  "|": "snd/text/symbols/dp - pipe.m4a",
  ".": "snd/text/symbols/dp - period.m4a",
  "%": "snd/text/symbols/dp - percent.m4a",
  "<": "snd/text/symbols/dp - less than.m4a",
  "(": "snd/text/symbols/dp - left paren.m4a",
  "[": "snd/text/symbols/dp - left bracket.m4a",
  "{": "snd/text/symbols/dp - left brace.m4a",
  "-": "snd/text/symbols/dp - hyphen.m4a",
  ">": "snd/text/symbols/dp - greater than.m4a",
  "!": "snd/text/symbols/dp - exclam pt.m4a",
  "=": "snd/text/symbols/dp - equals.m4a",
  '"': "snd/text/symbols/dp - double quote.m4a",
  $: "snd/text/symbols/dp - dollar.m4a",
  ",": "snd/text/symbols/dp - comma.m4a",
  ":": "snd/text/symbols/dp - colon.m4a",
  "^": "snd/text/symbols/dp - caret.m4a",
  "`": "snd/text/symbols/dp - backtick.m4a",
  "\\": "snd/text/symbols/dp - backslash.m4a",
  "@": "snd/text/symbols/dp - at.m4a",
  "&": "snd/text/symbols/dp - ampersand.m4a",
};

KiddoPaint.Sounds.Library.playRand = function (sound) {
  if (KiddoPaint.Sounds.Library.enabled && KiddoPaint.Sounds.Library[sound]) {
    var idx = Math.floor(
      Math.random() * KiddoPaint.Sounds.Library[sound].length,
    );
    var s = KiddoPaint.Sounds.Library[sound][idx];
    if (s) {
      KiddoPaint.Sounds.Library.safePlay(s);
    }
  }
};

KiddoPaint.Sounds.Library.playKey = function (key) {
  if (
    KiddoPaint.Sounds.Library.enabled &&
    KiddoPaint.Sounds.Library.english[key]
  ) {
    var s = KiddoPaint.Sounds.Library.english[key];
    if (s) {
      const a = new Audio(s);
      KiddoPaint.Sounds.Library.safePlay(a);
    }
  }
};

KiddoPaint.Sounds.Library.playIdx = function (sound, idx) {
  if (
    KiddoPaint.Sounds.Library.enabled &&
    KiddoPaint.Sounds.Library[sound] &&
    idx < KiddoPaint.Sounds.Library[sound].length
  ) {
    var s = KiddoPaint.Sounds.Library[sound][idx];
    if (s) {
      KiddoPaint.Sounds.Library.safePlay(s);
    }
  }
};

KiddoPaint.Sounds.Library.playSingle = function (sound) {
  if (KiddoPaint.Sounds.Library.enabled && KiddoPaint.Sounds.Library[sound]) {
    var s = KiddoPaint.Sounds.Library[sound][0];
    if (s) {
      KiddoPaint.Sounds.Library.safePlay(s);
    }
  }
};

KiddoPaint.Sounds.Library.pplaySingle = async function (sound) {
  if (KiddoPaint.Sounds.Library.enabled && KiddoPaint.Sounds.Library[sound]) {
    var s = KiddoPaint.Sounds.Library[sound][0];
    if (s) {
      await pplayAudio(s);
    }
  }
};

// Resolves when the clip finishes. Animations wait on this, so it must never hang:
// a clip can be paused by a phone call, or start and never report its end.
const LONGEST_AWAITED_CLIP_MS = 4000;
function pplayAudio(audio) {
  return new Promise((res) => {
    setTimeout(res, LONGEST_AWAITED_CLIP_MS);
    KiddoPaint.Sounds.Library.safePlay(audio).then(function (started) {
      if (!started) res();
    });
    audio.onended = res;
  });
}

document.addEventListener(
  "touchstart",
  KiddoPaint.Sounds.Library.unlockPrimarySounds,
  true,
);
document.addEventListener(
  "pointerdown",
  KiddoPaint.Sounds.Library.unlockPrimarySounds,
  true,
);

// randomzied sounds
KiddoPaint.Sounds.explosion = function () {
  KiddoPaint.Sounds.Library.playRand("explosion");
};
KiddoPaint.Sounds.oops = function () {
  KiddoPaint.Sounds.Library.playRand("oops");
};
KiddoPaint.Sounds.bubblepops = function () {
  KiddoPaint.Sounds.Library.playRand("bubblepops");
};

// multipart sounds
KiddoPaint.Sounds.lineStart = function () {
  KiddoPaint.Sounds.Library.playIdx("line", 0);
};

KiddoPaint.Sounds.lineDuring = function () {
  KiddoPaint.Sounds.Library.playIdx("line", 1);
};

KiddoPaint.Sounds.lineEnd = function () {
  KiddoPaint.Sounds.Library.playIdx("line", 2);
};

KiddoPaint.Sounds.truckStart = function () {
  KiddoPaint.Sounds.Library.playIdx("truck", 0);
};

KiddoPaint.Sounds.truckDuring = function () {
  KiddoPaint.Sounds.Library.playIdx("truck", 1);
};

KiddoPaint.Sounds.truckEnd = function () {
  KiddoPaint.Sounds.Library.playIdx("truck", 2);
};

KiddoPaint.Sounds.xyStart = function () {
  KiddoPaint.Sounds.Library.playIdx("xy", 0);
};

KiddoPaint.Sounds.xyDuring = function () {
  KiddoPaint.Sounds.Library.playIdx("xy", 1);
};

KiddoPaint.Sounds.xyEnd = function () {
  KiddoPaint.Sounds.Library.playIdx("xy", 2);
};

// single target sounds
KiddoPaint.Sounds.pencil = function () {
  KiddoPaint.Sounds.Library.playSingle("pencil");
};
KiddoPaint.Sounds.box = function () {
  KiddoPaint.Sounds.Library.playSingle("box");
};
KiddoPaint.Sounds.circle = function () {
  KiddoPaint.Sounds.Library.playSingle("circle");
};
KiddoPaint.Sounds.stamp = function () {
  KiddoPaint.Sounds.Library.playSingle("stamp");
};
KiddoPaint.Sounds.paintcan = function () {
  KiddoPaint.Sounds.Library.playSingle("paintcan");
};
KiddoPaint.Sounds.mainmenu = function () {
  KiddoPaint.Sounds.Library.playSingle("mainmenu");
};
KiddoPaint.Sounds.submenucolor = function () {
  KiddoPaint.Sounds.Library.playSingle("submenucolor");
};
KiddoPaint.Sounds.submenuoption = function () {
  KiddoPaint.Sounds.Library.playSingle("submenuoption");
};
KiddoPaint.Sounds.unimpl = function () {
  KiddoPaint.Sounds.Library.playSingle("unimpl");
};
KiddoPaint.Sounds.todo = function () {
  KiddoPaint.Sounds.Library.playSingle("todo");
};
KiddoPaint.Sounds.brushzigzag = function () {
  KiddoPaint.Sounds.Library.playSingle("brushzigzag");
};
KiddoPaint.Sounds.brushleakypen = function () {
  KiddoPaint.Sounds.Library.playSingle("brushleakypen");
};
KiddoPaint.Sounds.brushbubbly = function () {
  KiddoPaint.Sounds.Library.playSingle("brushbubbly");
};
KiddoPaint.Sounds.brushdots = function () {
  KiddoPaint.Sounds.Library.playSingle("brushdots");
};
KiddoPaint.Sounds.brushpies = function () {
  KiddoPaint.Sounds.Library.playSingle("brushpies");
};
KiddoPaint.Sounds.brushecho = function () {
  KiddoPaint.Sounds.Library.playSingle("brushecho");
};
KiddoPaint.Sounds.brushnorthern = function () {
  KiddoPaint.Sounds.Library.playSingle("brushnorthern");
};
KiddoPaint.Sounds.brushfuzzer = function () {
  KiddoPaint.Sounds.Library.playSingle("brushfuzzer");
};
KiddoPaint.Sounds.brushzoom = function () {
  KiddoPaint.Sounds.Library.playSingle("brushzoom");
};
KiddoPaint.Sounds.brushpines = function () {
  KiddoPaint.Sounds.Library.playSingle("brushpines");
};
KiddoPaint.Sounds.brushtwirly = function () {
  KiddoPaint.Sounds.Library.playSingle("brushtwirly");
};
KiddoPaint.Sounds.brushkaliediscope = function () {
  KiddoPaint.Sounds.Library.playSingle("brushkaliediscope");
};
KiddoPaint.Sounds.brushrollingdots = function () {
  KiddoPaint.Sounds.Library.playSingle("brushrollingdots");
};
KiddoPaint.Sounds.brushinvert = function () {
  KiddoPaint.Sounds.Library.playSingle("brushinvert");
};
KiddoPaint.Sounds.brushguil = function () {
  KiddoPaint.Sounds.Library.playSingle("brushguil");
};
KiddoPaint.Sounds.brushtree = function () {
  KiddoPaint.Sounds.Library.playSingle("brushtree");
};
KiddoPaint.Sounds.brushstars = function () {
  KiddoPaint.Sounds.Library.playSingle("brushstars");
};
KiddoPaint.Sounds.brushxos = function () {
  KiddoPaint.Sounds.Library.playSingle("brushxos");
};
KiddoPaint.Sounds.brushcards = function () {
  KiddoPaint.Sounds.Library.playSingle("brushcards");
};
KiddoPaint.Sounds.brushshapes = function () {
  KiddoPaint.Sounds.Library.playSingle("brushshapes");
};
KiddoPaint.Sounds.brushprints = function () {
  KiddoPaint.Sounds.Library.playSingle("brushprints");
};
KiddoPaint.Sounds.brushspraypaint = function () {
  KiddoPaint.Sounds.Library.playSingle("brushspraypaint");
};
KiddoPaint.Sounds.mixerwallpaper = function () {
  KiddoPaint.Sounds.Library.playSingle("mixerwallpaper");
};
KiddoPaint.Sounds.mixerinvert = function () {
  KiddoPaint.Sounds.Library.playSingle("mixerinvert");
};
KiddoPaint.Sounds.mixervenetian = function () {
  KiddoPaint.Sounds.Library.playSingle("mixervenetian");
};
KiddoPaint.Sounds.mixershadowbox = function () {
  KiddoPaint.Sounds.Library.playSingle("mixershadowbox");
};
KiddoPaint.Sounds.mixerpip = function () {
  KiddoPaint.Sounds.Library.playSingle("mixerpip");
};
KiddoPaint.Sounds.mixerframe = function () {
  KiddoPaint.Sounds.Library.playSingle("mixerframe");
};
KiddoPaint.Sounds.eraserfadea = function () {
  KiddoPaint.Sounds.Library.playSingle("eraserfade");
};
KiddoPaint.Sounds.eraser = function () {
  KiddoPaint.Sounds.Library.playSingle("eraser");
};
KiddoPaint.Sounds.eraserfadeb = function () {
  KiddoPaint.Sounds.Library.playSingle("mixerpip");
};
KiddoPaint.Sounds.countdowntick = function () {
  KiddoPaint.Sounds.Library.playSingle("countdowntick");
};
KiddoPaint.Sounds.countdownding = function () {
  KiddoPaint.Sounds.Library.playSingle("countdownding");
};
KiddoPaint.Sounds.blackholewhoosh = function () {
  KiddoPaint.Sounds.Library.playSingle("blackholewhoosh");
};
KiddoPaint.Sounds.mixersnowflakes = function () {
  KiddoPaint.Sounds.Library.playSingle("mixersnowflakes");
};
KiddoPaint.Sounds.mixersplash = function () {
  KiddoPaint.Sounds.Library.playSingle("mixersplash");
};
