KiddoPaint.Tools.Toolbox.EraserFadeAway = function () {
  var tool = this;
  this.mousedown = function (ev) {
    var timers = [];
    if (!KiddoPaint.Display.beginEffect(() => timers.forEach(clearTimeout))) return;
    function later(fn, ms) {
      timers.push(setTimeout(fn, ms));
    }
    var ctx = KiddoPaint.Display.context;
    later(function () {
      KiddoPaint.Sounds.eraserfadeb();
      ctx.fillStyle = KiddoPaint.Textures.Screen1();
      ctx.fillRect(
        0,
        0,
        KiddoPaint.Display.canvas.width,
        KiddoPaint.Display.canvas.height,
      );
    }, 500);
    later(function () {
      KiddoPaint.Sounds.eraserfadea();
      ctx.fillStyle = KiddoPaint.Textures.Screen2();
      ctx.fillRect(
        0,
        0,
        KiddoPaint.Display.canvas.width,
        KiddoPaint.Display.canvas.height,
      );
      ctx.fillStyle = KiddoPaint.Textures.Screen3();
      ctx.fillRect(
        0,
        0,
        KiddoPaint.Display.canvas.width,
        KiddoPaint.Display.canvas.height,
      );
    }, 1200);
    later(function () {
      KiddoPaint.Sounds.eraserfadeb();
      ctx.fillStyle = KiddoPaint.Textures.Screen4();
      ctx.fillRect(
        0,
        0,
        KiddoPaint.Display.canvas.width,
        KiddoPaint.Display.canvas.height,
      );
    }, 1900);
    later(function () {
      KiddoPaint.Display.clearAll();
      KiddoPaint.Display.endEffect();
    }, 2000);
  };
  this.mousemove = function (ev) {};
  this.mouseup = function (ev) {};
};
KiddoPaint.Tools.EraserFadeAway = new KiddoPaint.Tools.Toolbox.EraserFadeAway();
