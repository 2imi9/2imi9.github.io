// How a geospatial foundation model works: a film in 3D that can be stopped, stepped through, turned and asked. Color view only. It loads when the folder comes near and plays while it or its controls are in view; where it cannot run, the still picture stays.
{
  const area = document.getElementById("model"), box = area.querySelector(".stage"), line = area.querySelector(".meaning"), time = area.querySelector(".time"), button = time.querySelector(".play"), slider = time.querySelector("input"), steps = [...time.querySelectorAll("li button")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pause = (ms) => new Promise((done) => setTimeout(done, ms)), SOFT = .13, PIXELS = 3e6;      // how softly it follows a hand; how many pixels to draw at most
  const canvas = document.createElement("canvas"), tip = document.createElement("div"); tip.className = "tip"; tip.hidden = true;
  const said = document.createElement("span"); said.className = "said"; said.ariaLive = "polite";      // reads out what was chosen, once; the label itself moves with every picture
  const view = { yaw: 0, pitch: 0 }, goal = { ...view };      // how far a visitor has turned it, and where it is going
  const under = line.textContent;      // the sentence that belongs to the still picture
  let film, renderer, STEPS, SECONDS, END, sentence, t = 0, step = -1, playing = false, held = false, seen = false, lost = false, frame = 0, last = 0, over, kept, resume = false, dark = false, checked = -1e9, asked = 0;

  const end = (n) => STEPS[n + 1]?.at ?? END, wake = () => { if (film && seen && !lost && !frame) { last = 0; frame = requestAnimationFrame(tick); } };
  function tick(now) {
    if (last && now - last < 10) { frame = requestAnimationFrame(tick); return; }      // 60 pictures a second are plenty, on faster screens too
    const dt = last ? Math.min(.1, (now - last) / 1000) : 1 / 60, k = calm.matches ? 1 : 1 - Math.exp(-dt / SOFT); last = now; let moving = false;
    if (playing && !held) t = (t + dt) % SECONDS;
    const n = STEPS.findLastIndex((s) => s.at <= t), say = sentence(t); if (line.textContent !== say) line.textContent = say;
    if (n !== step) { step = n; slider.setAttribute("aria-valuetext", STEPS[n].name); steps.forEach((b, i) => b.toggleAttribute("aria-current", i === n)); steps[n].setAttribute("aria-current", "step"); if (playing) goal.yaw = goal.pitch = 0; }      // each step starts from its own best side
    const at = n + Math.min(1, (t - STEPS[n].at) / (end(n) - STEPS[n].at)); if (!held) slider.value = at; time.style.setProperty("--at", at / STEPS.length);
    for (const key in view) { const gap = goal[key] - view[key]; if (Math.abs(gap) > 4e-4) { view[key] += gap * k; moving = true; } else view[key] = goal[key]; }
    if (now - checked > 500) { checked = now; dark = +getComputedStyle(box).color.match(/\d+/)[0] > 128; }      // light words mean a dark page
    const width = box.clientWidth, height = box.clientHeight, dpr = Math.min(2, devicePixelRatio, Math.sqrt(PIXELS / width / height)), chosen = over ?? kept;
    if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr); if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) renderer.setSize(width, height, false);
    const { busy } = film.draw(t, { width, height, dpr, dark, chosen, ease: k, ...view }); renderer.render(film.scene, film.camera);
    const spot = chosen === undefined ? undefined : film.where(chosen); tip.hidden = !spot; if (spot) { tip.textContent = film.tell(chosen); const half = tip.offsetWidth / 2; tip.style.left = clamp(spot[0] * width, half, width - half) + "px"; tip.style.top = Math.max(44, spot[1] * height) + "px"; }
    const words = kept === undefined ? "" : film.tell(kept); if (said.textContent !== words) said.textContent = words;
    frame = (playing || moving || busy) && seen ? requestAnimationFrame(tick) : 0;
  }
  const run = (on) => { playing = on; area.classList.toggle("playing", on); button.setAttribute("aria-label", on ? "Pause" : "Play"); wake(); };
  async function jump(to) {      // to another step: a short dip, so that nothing races past
    const mine = ++asked; if (!calm.matches) { canvas.style.opacity = 0; await pause(200); if (mine !== asked) return; } t = to; kept = over = undefined; Object.assign(goal, { yaw: 0, pitch: 0 }); Object.assign(view, goal); wake(); canvas.style.opacity = "";
  }
  steps.forEach((b, n) => b.addEventListener("click", () => jump(playing ? STEPS[n].at + .01 : STEPS[n].rest)));
  button.addEventListener("click", () => { kept = undefined; run(!playing); });
  slider.addEventListener("input", () => { const v = Math.min(+slider.value, STEPS.length - 1e-3), n = Math.floor(v); held = true; t = STEPS[n].at + (v - n) * (end(n) - STEPS[n].at); kept = undefined; wake(); });
  const free = () => { if (!held) return; held = false; if (+slider.value > STEPS.length - .02) run(false); wake(); };      // whoever goes to the end wants to see it
  slider.addEventListener("change", free); for (const type of ["pointerup", "pointercancel"]) addEventListener(type, free);      // "change" alone is not enough: it stays away when the handle ends where it began
  slider.addEventListener("keydown", (e) => { const go = { ArrowLeft: -.1, ArrowDown: -.1, ArrowRight: .1, ArrowUp: .1 }[e.key]; if (!go) return; e.preventDefault(); slider.value = +slider.value + go; for (const type of ["input", "change"]) slider.dispatchEvent(new Event(type)); });      // a tenth of a step at a time
  time.addEventListener("focusin", () => { line.ariaLive = "polite"; }); time.addEventListener("focusout", () => { line.ariaLive = "off"; });      // the words are read out only while somebody uses the line of time

  function listen() {
    let first, turning = false, speed = 0, then = 0;
    const turn = (dx, dy) => { goal.yaw = clamp(goal.yaw + dx * 3 / box.clientWidth, -Math.PI, Math.PI); goal.pitch = clamp(goal.pitch + dy * 3 / box.clientWidth, -.45, 1); }, place = (e) => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    const keep = (i) => { if (i === undefined) { kept = undefined; if (resume) run(true); resume = false; } else { if (kept === undefined) resume = playing; kept = i; run(false); } wake(); };      // looking at one patch stops the film
    box.addEventListener("pointerdown", (e) => { if (e.button || e.ctrlKey || !e.isPrimary) return; box.setPointerCapture(e.pointerId); first = e; turning = false; speed = 0; });
    box.addEventListener("pointermove", (e) => {
      if (!first) { if (e.pointerType !== "mouse") return; const was = over; over = film.at(...place(e)); box.classList.toggle("on", over !== undefined); if (over !== was || over >= film.card.length) wake(); return; }      // a mouse passing over: name the patch and show what it attends to; on the map, show all ground of the same kind
      if (e.pointerId !== first.pointerId) return; const [a, b] = [Math.abs(e.clientX - first.clientX), Math.abs(e.clientY - first.clientY)];
      if (!turning) { if (Math.hypot(a, b) < 6 || (e.pointerType === "touch" && b > a)) return; turning = true; over = undefined; first.last = e; }
      const dx = e.clientX - first.last.clientX; turn(dx, e.clientY - first.last.clientY); first.last = e; speed = speed * .7 + dx * .3; then = e.timeStamp; wake();
    });
    const stop = (e) => {
      if (!first || e.pointerId !== first.pointerId) return; first = undefined; if (e.type !== "pointerup") return;
      if (turning) { if (e.timeStamp - then < 60 && !calm.matches) turn(speed * 9, 0); return wake(); }
      const i = film.at(...place(e)); over = undefined; if (i !== undefined && i !== kept) keep(i); else if (kept !== undefined) keep(); else run(!playing);      // a patch: look at it. The same one again, or beside it: go on
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) box.addEventListener(type, stop);
    box.addEventListener("pointerleave", () => { if (over !== undefined) { over = undefined; wake(); } });
    box.addEventListener("keydown", (e) => {
      const w = box.clientWidth / 16, act = { ArrowLeft: () => turn(-w, 0), ArrowRight: () => turn(w, 0), ArrowUp: () => turn(0, -w), ArrowDown: () => turn(0, w), " ": () => { kept = undefined; run(!playing); }, Escape: () => { if (kept !== undefined) keep(); }, Enter: () => { const list = film.examples(); if (list.length) keep(list[(list.indexOf(kept) + (e.shiftKey ? list.length - 1 : 1) + list.length) % list.length]); } }[e.key];
      if (!act || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); act(); wake();
    });
  }

  async function start() {
    const twice = (load) => load().catch(() => pause(3000).then(load));      // a request that gets lost on the way is sent once more
    const picture = (src) => twice(() => new Promise((done, fail) => { const i = new Image(); i.onload = () => i.decode().then(() => done(i), () => done(i)); i.onerror = fail; i.src = src; }));
    try {
      const [made, { WebGLRenderer, NeutralToneMapping }, { work, ready }, lesson, sheets, ground, scans, weights] = await Promise.all([import("./model/film.js"), import("./satellite/three.min.js"), import("./satellite/model.js"), twice(() => fetch("model/lesson.json").then((r) => r.ok ? r.json() : Promise.reject(r.status))), picture("model/sheets.webp"), picture("model/boston.webp"), picture("model/scans.webp"), picture("model/weights.webp")]);
      await ready; await pause(0); renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, failIfMajorPerformanceCaveat: true }); renderer.toneMapping = NeutralToneMapping; ({ STEPS, SECONDS, END, sentence } = made); const whole = made.film({ lesson, sheets, ground, scans, weights }); whole.light(renderer); await pause(0);      // built in steps, so that scrolling stays smooth
      for (const name of whole.fleet) { whole.join(await work(name)); await pause(0); } film = whole;      // not before it is complete: from here on the words under it follow the film
    } catch (e) { film = undefined; console.warn(e); return; }      // no WebGL, or opened as a file: the still picture stays
    canvas.addEventListener("webglcontextlost", () => { lost = true; cancelAnimationFrame(frame); frame = 0; step = -1; line.textContent = under; area.classList.remove("live"); }); canvas.addEventListener("webglcontextrestored", () => { lost = false; film.light(renderer); area.classList.add("live"); wake(); });
    if (calm.matches) t = STEPS[0].rest; box.append(canvas, tip, said); box.tabIndex = 0; box.setAttribute("role", "application"); box.setAttribute("aria-label", "The film as a 3D model. The arrow keys turn it, Space plays and pauses, Enter goes through some patches and shows what they attend to; on the map at the end it goes through the kinds of ground."); listen();
    new ResizeObserver(wake).observe(box); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { checked = -1e9; wake(); }); calm.addEventListener("change", () => { if (calm.matches) run(false); }); run(!calm.matches); cancelAnimationFrame(frame); tick(performance.now()); area.classList.add("live");      // one loop, not two
  }
  const near = new IntersectionObserver((notes) => { if (notes.at(-1).isIntersecting) { near.disconnect(); start(); } }, { rootMargin: "700px" }); near.observe(box);
  const shown = new Map(), awake = new IntersectionObserver((notes) => { for (const n of notes) shown.set(n.target, n.isIntersecting); seen = [...shown.values()].includes(true); wake(); }, { threshold: .25 }); awake.observe(box); awake.observe(time);      // it runs while a quarter of the picture or of its controls is in view
}
