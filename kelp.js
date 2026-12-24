/* Giant kelp drifting with the swell: the first folder of the color view, drawn live as small strokes.
   A port of the KelpCheck banner (github.com/2imi9/kelpcheck, after living-ascii by yusen-dev, MIT). Each 5 x 7 cell takes
   the color of the canopy under it and one stroke that follows the strands, while the canopy itself moves on small orbits.
   The colors are the banner's at full strength; `opacity` under .kelp in styles.css sets how much of them is shown.
   kelp/color.webp and kelp/field.webp describe that canopy; they come from an aerial photo, (c) Ralph Pace.
   It loads when first seen, rests off screen, and stands still for reduced motion. Where it cannot run well, a still picture is shown. */
{
  const LOOP = 8;   // seconds for one swell; larger is slower

  const box = document.querySelector(".kelp"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  const draw = `
    precision highp float;
    uniform sampler2D color, field; uniform vec2 size; uniform float dpr, scale, focus, t;
    const float TAU = 6.2831853;
    vec3 strands(vec2 p) { return texture2D(field, vec2(p.x / 1200., clamp(p.y / 1120., .003, .497))).rgb; }   // direction (two numbers), how much is kelp
    void main() {
      vec2 px = vec2(gl_FragCoord.x, size.y * dpr - gl_FragCoord.y) / dpr, mid = (floor(px / vec2(5., 7.)) + .5) * vec2(5., 7.), q = px - mid;
      vec2 at = (mid - size * .5) / scale + vec2(focus, 280.);                         // this cell's place in the 1200 x 560 picture
      float u = at.x / 1200., v = (at.y - 30.) / 500., r = mix(3., 14., strands(at).b);  // kelp moves more than water
      float lag = TAU * (2. * texture2D(field, vec2(u, clamp(at.y / 1120. + .5, .503, .997))).r - 1.);   // each patch rides the swell at its own moment
      float a = TAU * (1.3 * u + .6 * v) - t + .6 * lag;                               // the main swell, from the left
      float b = TAU * (-.7 * u + 1.6 * v) - 2. * t + lag + 1.1;                        // a cross swell, twice as fast
      float c = TAU * (2.9 * u - 2.1 * v) - t + 2.;                                    // short chop
      vec2 from = at - vec2(r * (.65 * sin(a) + .25 * sin(b)) + 1.5 * sin(c), r * (.45 * cos(a) + .35 * cos(b)) + 1.5 * cos(c));
      vec2 way = vec2(r * (.65 * cos(a) + .5 * cos(b)) + 1.5 * cos(c), -r * (.45 * sin(a) + .7 * sin(b)) - 1.5 * sin(c));
      vec3 ink = texture2D(color, from / vec2(1200., 560.)).rgb, s = strands(from);
      vec2 dir = s.rg * 2. - 1.; float k = s.b, flow = 2. * atan(way.y, way.x);
      dir += (1. - length(dir)) * vec2(-.0558, .02915) + (.3 + .3 * k) * vec2(cos(flow), sin(flow));     // strands lean the way the water carries them
      float angle = .5 * atan(dir.y, dir.x) + (.1 + .2 * k) * (.7 * sin(a) + .3 * sin(b));
      float glint = (1. - k) * pow(clamp(sin(TAU * (3.1 * u + 1.7 * v) - t) * sin(TAU * (-2.3 * u + 2.9 * v) - 2. * t), 0., 1.), 3.);
      float shine = 1.22 * (1. + .6 * glint + .12 * k * cos(2. * (angle - .6)));
      float lum = dot(ink, vec3(.299, .587, .114)), area = lum < .293 ? 5. : lum < .36 ? 7. : lum < .456 ? 10. : 14.;      // brighter cells get wider strokes
      float turn = floor(angle / .3926991 + .5) * .3926991, cs = cos(turn), sn = sin(turn);                                // one of eight directions
      float reach = abs(cs) < .01 ? 4.5 : 3.3;                                                                             // upright strokes run on into the next cell
      float wide = .5 * area / min(2. * reach, min(5. / max(abs(cs), .01), 7. / max(abs(sn), .01)));
      float on = clamp((wide - abs(q.x * sn + q.y * cs)) * dpr + .5, 0., 1.) * clamp((reach - abs(q.x * cs - q.y * sn)) * dpr + .5, 0., 1.);
      gl_FragColor = vec4(mix(ink * .42, min(ink * shine, 1.), on), 1.);
    }`;
  let gl, prog, asked = false, ready = false, seen = false, timer = 0, last = 0, clock = 0;
  const at = (name) => gl.getUniformLocation(prog, name);

  const still = () => {
    cancelAnimationFrame(timer); ready = false; canvas.remove(); if (box.firstChild) return;
    const im = new Image(); im.alt = ""; im.src = "kelp/still.webp"; box.append(im);
  };
  const picture = async (src, unit) => {
    const im = new Image(); im.src = src; await im.decode();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
    for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
  };
  const start = async () => {
    asked = true;
    try {
      gl = canvas.getContext("webgl", { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true });   // null without a graphics chip: on to the still picture
      prog = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, "attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }"], [gl.FRAGMENT_SHADER, draw]]) {
        const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(prog, s);
      }
      gl.bindAttribLocation(prog, 0, "p"); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw 0;
      gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      await Promise.all([picture("kelp/color.webp", 0), picture("kelp/field.webp", 1)]);
      gl.uniform1i(at("color"), 0); gl.uniform1i(at("field"), 1);
      ready = true; box.append(canvas); go();
    } catch { still(); }
  };
  const paint = () => {
    const w = box.clientWidth, h = box.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(w * dpr), H = Math.round(h * dpr);
    const scale = Math.max(w / 1200, h / 500, .65);
    if (!ready || !w) return;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); }
    gl.uniform2f(at("size"), w, h); gl.uniform1f(at("dpr"), dpr); gl.uniform1f(at("scale"), scale);
    gl.uniform1f(at("focus"), Math.min(600, w / scale / 2 + 54));   // narrow folders show the left part, where the kelp meets open water
    gl.uniform1f(at("t"), clock / LOOP * 2 * Math.PI); gl.drawArrays(gl.TRIANGLES, 0, 3);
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

  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !asked) start(); go(); }, { rootMargin: "200px" }).observe(box);
  new ResizeObserver(() => paint()).observe(box);
  canvas.addEventListener("webglcontextlost", still);
  calm.addEventListener("change", go);
}
