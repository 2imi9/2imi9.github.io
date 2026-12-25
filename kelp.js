/* Giant kelp drifting with the swell, in the card of its project in the color view, drawn live as small strokes.
   It is the KelpCheck banner (github.com/2imi9/kelpcheck, after living-ascii by yusen-dev, MIT): always the whole picture of
   1200 x 500, however small it is shown. Each 5 x 7 cell takes the color of the canopy under it and one stroke that follows
   the strands, while the canopy itself moves on small orbits, as fast as in the banner.
   The title lies over it as real letters (the <text> in index.html, .kelp text in styles.css). The colors are the banner's before
   it dims them behind its title; `opacity` under .kelp in styles.css sets how strong they are.
   kelp/color.webp and kelp/field.webp describe the canopy; they come from an aerial photo, (c) Ralph Pace.
   It loads when first seen, rests off screen, and stands still for reduced motion. Where it cannot run well, a still picture is shown. */
{
  const LOOP = 4;   // seconds for one swell, as in the banner; larger is slower

  const box = document.querySelector(".kelp"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  // First, for every cell at this moment: in one half of a small picture its ground and the number of its stroke, in the other half the color of that stroke.
  const cells = `
    precision highp float;
    uniform sampler2D color, field; uniform float t;
    const float TAU = 6.2831853;
    vec3 strands(vec2 p) { return texture2D(field, vec2(p.x / 1200., clamp(p.y / 1120., .003, .497))).rgb; }   // direction (two numbers), how much is kelp
    void main() {
      float lit = step(72., gl_FragCoord.y);
      vec2 at = (gl_FragCoord.xy - vec2(0., 72. * lit)) * vec2(5., 7.) + vec2(0., 30.);                        // the canopy reaches 30 pixels further up and down
      float u = at.x / 1200., v = (at.y - 30.) / 500., r = mix(3., 14., strands(at).b);  // kelp moves more than water
      float lag = TAU * (2. * texture2D(field, vec2(u, clamp(at.y / 1120. + .5, .503, .997))).r - 1.);         // each patch rides the swell at its own moment
      float a = TAU * (1.3 * u + .6 * v) - t + .6 * lag;                               // the main swell, from the left
      float b = TAU * (-.7 * u + 1.6 * v) - 2. * t + lag + 1.1;                        // a cross swell, twice as fast
      float c = TAU * (2.9 * u - 2.1 * v) - t + 2.;                                    // short chop
      vec2 from = at - vec2(r * (.65 * sin(a) + .25 * sin(b)) + 1.5 * sin(c), r * (.45 * cos(a) + .35 * cos(b)) + 1.5 * cos(c));
      vec2 way = vec2(r * (.65 * cos(a) + .5 * cos(b)) + 1.5 * cos(c), -r * (.45 * sin(a) + .7 * sin(b)) - 1.5 * sin(c));
      vec3 ink = texture2D(color, from / vec2(1200., 560.)).rgb, s = strands(from);
      vec2 dir = s.rg * 2. - 1.; float k = s.b, flow = 2. * atan(way.y, way.x);
      dir += (1. - length(dir)) * vec2(-.0558, .02915) + (.3 + .3 * k) * vec2(cos(flow), sin(flow));           // strands lean the way the water carries them
      float angle = .5 * atan(dir.y, dir.x) + (.1 + .2 * k) * (.7 * sin(a) + .3 * sin(b));
      float glint = (1. - k) * pow(clamp(sin(TAU * (3.1 * u + 1.7 * v) - t) * sin(TAU * (-2.3 * u + 2.9 * v) - 2. * t), 0., 1.), 3.);
      float shine = 1.22 * (1. + .6 * glint + .12 * k * cos(2. * (angle - .6)));
      float lum = dot(ink, vec3(.299, .587, .114)), heavy = step(.293, lum) + step(.36, lum) + step(.456, lum);   // brighter cells get heavier strokes
      float stroke = mod(floor(angle / .3926991 + .5), 8.) + 8. * heavy;                                          // in one of eight directions
      gl_FragColor = mix(vec4(ink * .42, (stroke * 8. + 4.) / 255.), vec4(min(ink * shine, 1.), 1.), lit);
    }`;
  // Then the picture. Its strokes are finer than the screen, so each pixel of the screen is the mean of nine points.
  const draw = `
    precision highp float;
    uniform sampler2D now, strokes; uniform vec2 size;
    vec3 kelp(vec2 p) {                                                                // the picture at one point of its 1200 x 500
      vec2 cell = floor(p / vec2(5., 7.)), spot = clamp(p - cell * vec2(5., 7.), .01, 6.99);
      vec4 ground = texture2D(now, (cell + .5) / vec2(240., 144.)); float stroke = floor(ground.a * 31.875);
      float on = texture2D(strokes, (vec2(mod(stroke, 8.), floor(stroke / 8.)) * vec2(5., 7.) + spot) / vec2(40., 28.)).r;
      return mix(ground.rgb, texture2D(now, (cell + vec2(.5, 72.5)) / vec2(240., 144.)).rgb, on);
    }
    void main() {
      vec2 one = vec2(1200., 500.) / size, p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) * one; vec3 sum = vec3(0.);
      for (float y = -1.; y < 2.; y++) for (float x = -1.; x < 2.; x++) sum += kelp(p + vec2(x, y) * one / 3.);
      gl_FragColor = vec4(sum / 9., 1.);
    }`;
  let gl, first, second, hold, asked = false, ready = false, seen = false, timer = 0, last = 0, clock = 0, place = "";

  const still = () => {
    cancelAnimationFrame(timer); ready = false; canvas.remove(); if (box.querySelector("img")) return;
    const im = new Image(); im.alt = ""; im.src = "kelp/still.webp"; box.prepend(im);
  };
  const program = (text) => {
    const made = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, "attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }"], [gl.FRAGMENT_SHADER, text]]) {
      const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(made, s);
    }
    gl.bindAttribLocation(made, 0, "p"); gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw 0;
    return made;
  };
  const texture = (user, name, unit, filter, ...what) => {
    const it = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, it); gl.useProgram(user); gl.uniform1i(gl.getUniformLocation(user, name), unit);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, ...what);
    for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, filter);
    return it;
  };
  const picture = async (name, unit) => {
    const im = new Image(); im.src = `kelp/${name}.webp`; await im.decode(); texture(first, name, unit, gl.LINEAR, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
  };
  // the banner's 32 strokes, side by side: a line through the middle of 5 x 7 points, in 8 directions, that lights the 5, 7, 10 or 14 points closest to it
  const strokes = () => {
    const all = new Uint8Array(40 * 28);
    for (let turn = 0; turn < 8; turn++) {
      const cs = Math.cos(Math.PI * turn / 8), sn = Math.sin(Math.PI * turn / 8), off = (i) => { const x = i % 5 - 2, y = Math.floor(i / 5) - 3; return Math.abs(x * sn + y * cs) + (Math.abs(x * cs - y * sn) > 3.3 ? 10 : 0); };
      const near = [...Array(35).keys()].sort((i, j) => off(i) - off(j));
      [5, 7, 10, 14].forEach((count, heavy) => near.slice(0, count).forEach((i) => { all[(heavy * 7 + Math.floor(i / 5)) * 40 + turn * 5 + i % 5] = 255; }));
    }
    texture(second, "strokes", 2, gl.NEAREST, gl.LUMINANCE, 40, 28, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, all);
  };
  const start = async () => {
    asked = true;
    try {
      gl = canvas.getContext("webgl", { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true });   // null without a graphics chip: on to the still picture
      first = program(cells); second = program(draw);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      await Promise.all([picture("color", 0), picture("field", 1)]); if (gl.isContextLost()) throw 0; strokes();
      gl.bindFramebuffer(gl.FRAMEBUFFER, hold = gl.createFramebuffer());
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture(second, "now", 3, gl.NEAREST, gl.RGBA, 240, 144, 0, gl.RGBA, gl.UNSIGNED_BYTE, null), 0);
      ready = true; box.prepend(canvas); go();   // under the title
    } catch { still(); }
  };
  const paint = () => {
    if (!ready || !seen) return;
    const { left, top, width, height } = box.getBoundingClientRect(), page = document.documentElement.getBoundingClientRect(), dpr = devicePixelRatio || 1;
    if (!width) return;
    // Strokes this fine blur unless the picture lies exactly on the pixels of the screen. So it begins and ends on whole pixels, up to one pixel outside its frame, which cuts that off.
    const grid = dpr % 1 ? dpr : 1, x = left - page.left, y = top - page.top;                                    // pixels of the page; of the screen where those fall between, as at 125 %
    const X = Math.floor(x * grid + .01) / grid, Y = Math.floor(y * grid + .01) / grid, right = Math.ceil((x + width) * grid - .01) / grid, low = Math.ceil((y + height) * grid - .01) / grid;
    const W = Math.round((right - X) * dpr), H = Math.round((low - Y) * dpr);
    const css = `width: ${right - X}px; height: ${low - Y}px; margin: ${Y - y}px 0 0 ${X - x}px`; if (css !== place) canvas.style.cssText = place = css;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, hold); gl.viewport(0, 0, 240, 144); gl.useProgram(first); gl.uniform1f(gl.getUniformLocation(first, "t"), clock / LOOP * 2 * Math.PI); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(second); gl.uniform2f(gl.getUniformLocation(second, "size"), W, H); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const step = (now) => {
    timer = requestAnimationFrame(step);
    if (now - last < 32) return;                       // about 30 pictures a second is plenty
    clock = (clock + Math.min(100, now - last) / 1000) % LOOP; last = now; paint();
  };
  const go = () => {
    cancelAnimationFrame(timer); paint();
    if (ready && seen && !calm.matches) { last = performance.now(); timer = requestAnimationFrame(step); }
  };

  new IntersectionObserver((notes) => { seen = notes.at(-1).isIntersecting; if (seen && !asked) start(); go(); }, { rootMargin: "200px" }).observe(box);
  const moved = new ResizeObserver(() => paint()); moved.observe(box); moved.observe(document.body); addEventListener("resize", () => paint());   // the body: when words above it take more room, the picture moves
  canvas.addEventListener("webglcontextlost", still);
  calm.addEventListener("change", go);
}
