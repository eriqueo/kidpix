// Small moving pictures laid over the page as a reaction to what a child just
// did: a stamp bounces as it lands, and a saved picture flies into the Save
// button. They are decoration only. Nothing here touches the drawing canvases,
// takes a tap, or changes what is saved, and each element removes itself.
KiddoPaint.Cheer = (function () {
  function picture(source, className, box) {
    var element = document.createElement("canvas");
    element.width = source.width;
    element.height = source.height;
    element.getContext("2d").drawImage(source, 0, 0);
    element.className = "kp-cheer " + className;
    element.setAttribute("aria-hidden", "true");
    ["left", "top", "width", "height"].forEach(function (side) {
      element.style[side] = box[side] + "px";
    });
    // One of each kind at a time, so frantic tapping cannot pile them up.
    var previous = document.querySelector("." + className);
    if (previous) previous.remove();
    document.body.appendChild(element);
    element.addEventListener("animationend", function () {
      element.remove();
    });
    // Reduced motion turns the animation off, so no animationend arrives.
    if (getComputedStyle(element).animationName === "none") element.remove();
    return element;
  }

  // `x`,`y` is the middle of the stamp in canvas pixels.
  function land(image, x, y) {
    var canvas = KiddoPaint.Display.main_canvas;
    var rect = canvas.getBoundingClientRect();
    var scale = rect.width / canvas.width;
    var width = image.width * scale;
    var height = image.height * scale;
    if (!width || !height) return;
    picture(image, "kp-stamp-land", {
      left: rect.left + x * scale - width / 2,
      top: rect.top + y * scale - height / 2,
      width: width,
      height: height,
    });
  }

  function saved() {
    var canvas = KiddoPaint.Display.main_canvas;
    var rect = canvas.getBoundingClientRect();
    var width = Math.min(rect.width * 0.6, 420);
    var height = (width * canvas.height) / canvas.width;
    var left = rect.left + (rect.width - width) / 2;
    var top = rect.top + (rect.height - height) / 2;
    var element = picture(canvas, "kp-photo", {
      left: left,
      top: top,
      width: width,
      height: height,
    });
    // On a phone the Save button sits in a closed drawer; fly to its corner.
    var button = document.getElementById("save");
    var target = button && button.getBoundingClientRect();
    var visible = target && target.width > 0 && target.right > 0 && target.left < innerWidth;
    var toX = visible ? target.left + target.width / 2 : 24;
    var toY = visible ? target.top + target.height / 2 : 24;
    element.style.setProperty("--kp-fly-x", toX - left - width / 2 + "px");
    element.style.setProperty("--kp-fly-y", toY - top - height / 2 + "px");
  }

  return { land: land, saved: saved };
})();
