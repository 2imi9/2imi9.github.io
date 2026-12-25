/* An ocean current behind the introduction: a meandering jet, like the Gulf Stream, that sheds turning eddies.
   Eddies above the jet turn clockwise and those below turn counter-clockwise, as in the northern hemisphere.
   Finer turbulence stretches and tangles all of it, so no eddy stays a perfect circle.
   Thousands of invisible specks float in it, each drawing a hairline. Faster water is darker.
   One color, set on #flow in styles.css. Illustrative, not real data. It pauses when scrolled out of view.
   Visitors who prefer reduced motion get a still picture. */
(() => {
  const canvas = document.getElementById("flow"), intro = document.querySelector(".intro");
  if (!canvas || !intro) return;

  const INK = .46,           // darkest a line gets, 0 to 1
        BEHIND_TEXT = .16,   // how much of that is left behind the words
        SLOW = .22,          // pace of everything: 1 is brisk, .22 is a slow drift
        SPEED = 1.15,        // strength of the jet next to the eddies, which also sets how long its lines are
        WIDTH = .085,        // half-width of the jet, as a share of the height
        EDDIES = 1,          // how many eddies: 0 is none, 2 is double
        ROUGH = 1,           // how strongly turbulence bends the flow: 0 is smooth
        AREA = 125,          // px² per speck: lower is denser
        TAIL = 48;           // steps a line lasts
  const CELL = 12, LEVELS = 24, TICK = 1000 / 60;

  const ctx = canvas.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)");
  const rand = (a, b) => a + Math.random() * (b - a), clamp = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
  let w = 0, h = 0, nx = 0, ny = 0, u, v, psi, mask, waves = [], specks = [], eddies = [], ink = "", raf = 0, then = 0, clock = 0, filled = 0, fresh = 2, seen = true;

  // the jet's middle line; its bends travel slowly
  function jet(x) {
    const k = 2 * Math.PI / Math.max(w * .72, 460);
    return h * (.5 + .2 * Math.sin(k * x - clock * .0042 + 2.4) + .055 * Math.sin(2.3 * k * x + clock * .003));
  }

  function addEddy(grown) {
    const S = Math.max(44, Math.min(82, Math.min(w, h) * .135));
    for (let tries = 0; tries < 14; tries++) {
      const r = S * rand(.55, 1.3), x = rand(0, w * 1.08), y = rand(0, h), off = y - jet(x);
      if (Math.abs(off) < r * 1.1 || eddies.some((e) => Math.hypot(e.x - x, e.y - y) < e.r + r)) continue;   // beside the jet
      const life = rand(1000, 2000);
      eddies.push({ x, y, r, life, age: grown ? rand(.15, .7) * life : 0, g: (off < 0 ? 1 : -1) * r * rand(.85, 1.25),
        squash: rand(.62, .95), tilt: rand(0, Math.PI), spin: (off < 0 ? 1 : -1) * rand(.0015, .004) });
      return;
    }
  }

  // The flow is the curl of one height map, like sea level seen from a satellite, so water never piles up anywhere.
  function water() {
    const wide = Math.max(30, h * WIDTH), live = eddies.map((e) => {
      const t = e.age / e.life, c = Math.cos(e.tilt), n = Math.sin(e.tilt);
      return { x: e.x, y: e.y, c: c / e.r, n: n / e.r, q: e.squash, a: e.g * clamp(t / .2) * clamp((1 - t) / .25), far: e.r * 3 };
    });
    const T = clock * .006, unit = Math.max(.6, Math.min(1, h / 580));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const X = i * CELL, Y = j * CELL, a = X / 92 / unit, b = Y / 92 / unit;
      const x = X + ROUGH * unit * (17 * Math.sin(1.1 * b + T) + 9 * Math.sin(2.3 * b - 1.2 * a - 1.4 * T + 2));   // bend the map
      const y = Y + ROUGH * unit * (15 * Math.sin(.9 * a - .8 * T + 1) + 9 * Math.sin(2.1 * a + 1.5 * b + 1.2 * T));
      let p = SPEED * wide * Math.tanh((y - jet(x)) / wide);
      for (const e of live) {
        const dx = x - e.x, dy = y - e.y;
        if (dx > e.far || dx < -e.far || dy > e.far || dy < -e.far) continue;
        const m = dx * e.c + dy * e.n, k = (dy * e.c - dx * e.n) / e.q;
        p += e.a * Math.exp(-m * m - k * k);
      }
      for (const f of waves) p += f.a * Math.sin(f.kx * X + f.ky * Y + f.p + f.w * clock);
      psi[j * nx + i] = p;
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, up = j ? k - nx : k, dn = j < ny - 1 ? k + nx : k, lf = i ? k - 1 : k, rt = i < nx - 1 ? k + 1 : k;
      u[k] = (psi[dn] - psi[up]) / (CELL * (dn - up) / nx); v[k] = -(psi[rt] - psi[lf]) / (CELL * (rt - lf));
    }
  }

  function at(f, x, y) {                                        // value of a grid field at a point given in cells
    x = x < 0 ? 0 : x > nx - 1.001 ? nx - 1.001 : x; y = y < 0 ? 0 : y > ny - 1.001 ? ny - 1.001 : y;
    const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * nx + i;
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + nx] * (1 - a) + f[k + nx + 1] * a) * b;
  }

  function place(s) { s.x = Math.random() * (w + 160) - 160; s.y = Math.random() * h; s.life = rand(80, 300); s.pts.length = 0; s.dark = 0; }

  function step(k) {                                            // k is how much time passes; 1 is a sixtieth of a second at full pace
    clock += k;
    for (const e of eddies) { e.age += k; e.x -= .1 * k; e.tilt += e.spin * k; }   // eddies drift slowly west, as real ones do
    if (clock - filled >= fresh) {
      filled = clock;
      eddies = eddies.filter((e) => e.age < e.life);
      if (eddies.length < w * h / 76000 * EDDIES) addEddy();
      water();
    }
    for (const s of specks) {
      const p = s.pts;
      if (p.length && clock - p[3] > TAIL) p.splice(0, 5);
      if ((s.life -= k) <= 0 || s.x > w + 20) { if (!p.length) place(s); s.dark = 0; continue; }
      const gx = s.x / CELL, gy = s.y / CELL, a = at(u, gx, gy), b = at(v, gx, gy), fast = Math.hypot(a, b);
      if (fast < .08) { s.dark = 0; continue; }
      const hx = gx + a * k / 2 / CELL, hy = gy + b * k / 2 / CELL;     // look half a step ahead, so curves stay round
      s.x += at(u, hx, hy) * k; s.y += at(v, hx, hy) * k;
      const was = s.dark, dark = clamp((fast / SPEED - .3) / .9);
      if (dark < .02) { s.dark = 0; continue; }
      if (!was) s.since = clock;
      s.dark = dark * at(mask, gx, gy) * Math.min(1, (clock - s.since + 1) / 14);
      const n = p.length;                                       // one point every few px is enough for a smooth line
      if (!was || !n || Math.abs(s.x - p[n - 5]) + Math.abs(s.y - p[n - 4]) > 6) p.push(s.x, s.y, s.dark, clock, was ? 1 : 0);
    }
  }

  function draw() {
    const strokes = [];
    const line = (x0, y0, x1, y1, dark, born) => {
      const a = Math.round(dark * (1 - (clock - born) / TAIL) * LEVELS);
      if (a < 1) return;
      const path = strokes[a] || (strokes[a] = new Path2D());
      path.moveTo(x0, y0); path.lineTo(x1, y1);
    };
    for (const s of specks) {
      const p = s.pts, n = p.length;
      for (let i = 5; i < n; i += 5) if (p[i + 4]) line(p[i - 5], p[i - 4], p[i], p[i + 1], p[i + 2], p[i + 3]);
      if (n && s.dark) line(p[n - 5], p[n - 4], s.x, s.y, s.dark, clock);
    }
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = ink; ctx.lineWidth = 1.1;
    strokes.forEach((path, a) => { ctx.globalAlpha = a / LEVELS * INK; ctx.stroke(path); });
  }

  function frame(now) {
    if (now - then > 38) {                                      // 20 to 24 pictures a second are plenty for a slow drift, and easy on batteries
      step(Math.min((now - then) / TICK, 4) * SLOW); draw(); then = now;
    }
    raf = seen && !still.matches ? requestAnimationFrame(frame) : 0;
  }
  function start() {
    if (!still.matches && !raf && seen) { then = performance.now(); raf = requestAnimationFrame(frame); }
  }

  function readColor() { ink = getComputedStyle(canvas).color; if (w) draw(); }
  function size() {
    const nw = document.documentElement.clientWidth, nh = Math.round(intro.getBoundingClientRect().bottom + scrollY);
    const other = nw !== w || nh !== h;
    if (other) {
      w = nw; h = nh; nx = Math.ceil(w / CELL) + 2; ny = Math.ceil(h / CELL) + 2;
      [u, v, psi, mask] = [0, 0, 0, 0].map(() => new Float32Array(nx * ny));
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      specks = Array.from({ length: Math.min(9000, Math.round(w * h / AREA)) }, () => { const s = { pts: [] }; place(s); return s; });
      eddies = [];
      for (let i = 0; i < w * h / 76000 * EDDIES; i++) addEddy(true);
      waves = Array.from({ length: 7 }, (_, i) => {              // fine turbulence: shorter waves are weaker
        const long = 78 + i * 26, k = 2 * Math.PI / long, turn = rand(0, 2 * Math.PI);
        return { kx: k * Math.cos(turn), ky: k * Math.sin(turn), p: rand(0, 7), w: rand(-.012, .012), a: ROUGH * .17 / k * (long / 160) ** .5 };
      });
      water();
    }
    const text = [...document.querySelectorAll(".intro h1, .intro p, .intro nav a, .intro nav button")].map((el) => {
      const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect();
    });
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {   // paler behind words, with a soft edge
      let away = 1;
      for (const r of text) {
        const dx = Math.max(r.left - i * CELL, 0, i * CELL - r.right), dy = Math.max(r.top + scrollY - j * CELL, 0, j * CELL - r.bottom - scrollY);
        away = Math.min(away, Math.hypot(dx, dy) / 60);
      }
      mask[j * nx + i] = BEHIND_TEXT + (1 - BEHIND_TEXT) * away * away * (3 - 2 * away);
    }
    if (!other) return;
    const began = performance.now();
    fresh = 8; for (let i = 0; i < TAIL * .75; i++) step(2); fresh = 2;   // begin with the water already moving; until then a coarser flow is enough
    const slow = (performance.now() - began) / 200;             // a slow computer draws fewer lines
    if (slow > 1) specks.length = Math.round(Math.max(specks.length / slow, Math.min(specks.length, 3000)));
    draw(); start();
  }

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", readColor);
  new MutationObserver(readColor).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  let wait, hidden = true;
  const fit = () => {                                           // nothing to do in Plain; while a window is being resized, wait until it rests
    clearTimeout(wait);
    if (getComputedStyle(canvas).display === "none") hidden = true;
    else if (hidden) { hidden = false; size(); }
    else wait = setTimeout(size, 150);
  };
  readColor(); fit();
  new ResizeObserver(fit).observe(document.body);
  document.fonts?.ready.then(fit);
  new IntersectionObserver((notes) => { seen = notes.at(-1).isIntersecting; start(); }).observe(canvas);
  still.addEventListener("change", start);
})();
