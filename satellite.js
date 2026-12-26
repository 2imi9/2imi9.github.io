// Satellites: a 3D model to turn, look into and take apart. Color view only. three.js loads when the folder comes near; where it cannot run, the still picture stays.
{
  const area = document.getElementById("satellites"), box = area.querySelector(".stage"), still = box.querySelector("img"), line = area.querySelector(".meaning"), poster = area.querySelector(".poster"), slider = area.querySelector("input");
  const buttons = [...area.querySelectorAll(".stops button")], calm = matchMedia("(prefers-reduced-motion: reduce)"), HAND = "Drag to turn. Point at or tap a part to see what it does.", KEYS = "Arrow keys turn it, + and − zoom, Enter goes through the parts.";
  const TURN = 80, DIP = 44, SOFT = .13;      // when nobody touches it: seconds for one slow turn, and how many degrees it tips meanwhile to show its other side (down, or up if it starts seen from below); how softly it follows a hand
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rad = (a) => a.map((v) => v * Math.PI / 180);
  const canvas = document.createElement("canvas"), tip = document.createElement("div"); tip.className = "tip"; tip.hidden = true;
  const view = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0, apart: 0, solid: 1 }, goal = { ...view };      // where it is, and where it is going
  let stage, work, parts = [], kept, name, front, hint = HAND, chosen = buttons.find((b) => b.getAttribute("aria-pressed") === "true") ?? buttons[0], idle = true, over = false, seen = false, frame = 0, last = 0, drawn = 0, phase = 0;

  const CLOSER = { LA: .03, AT: .07, "L-": .06, "-1": .12 };      // these pairs of big letters would stand too far apart: how much of a letter they move together
  const spell = (b) => {      // the name in big letters behind the model; each letter knows where it drifts when the satellite is taken apart
    const [first, ...rest] = b.dataset.poster.split(" "); poster.replaceChildren(...[first, rest.join(" ")].map((word, j) => { const row = document.createElement("span"); row.append(...[...word].map((letter, i) => { const l = document.createElement("i"), r = (n) => { const v = Math.sin((i + j * 7) * 12.9 + n * 78.2) * 43758.5; return v - Math.floor(v) - .5; }; l.textContent = letter; l.dataset.l = letter.toUpperCase(); l.style.cssText = `margin-left:${-(CLOSER[word.slice(i - 1, i + 1).toUpperCase()] ?? 0)}em;--x:${((i - (word.length - 1) / 2) * .13 + r(1) * .1).toFixed(3)};--y:${((j - .5) * .16 + r(2) * .24).toFixed(3)};--r:${(r(3) * 34).toFixed(1)}`; return l; })); return row; }));
  };
  spell(chosen);
  const say = (part) => { line.textContent = part ? `${part.name}: ${part.does}.` : hint; };
  const wake = () => { if (stage && seen && !frame) { last = 0; frame = requestAnimationFrame(step); } };
  function step(now) {
    const dt = last ? Math.min(.1, (now - last) / 1000) : 1 / 60, k = calm.matches ? 1 : 1 - Math.exp(-dt / SOFT), drift = idle && !over && !calm.matches; last = now; let moving = false;
    for (const key in view) { const gap = goal[key] - view[key]; if (Math.abs(gap) > 4e-4) { view[key] += gap * k; moving = true; } else view[key] = goal[key]; }
    for (const p of parts) { const to = kept && p !== kept ? 1 : 0, gap = to - (p.fade ??= 0); if (Math.abs(gap) > .004) { p.fade += gap * k; moving = true; } else p.fade = to; }
    if (drift) { const a = dt * 2 * Math.PI / TURN, dip = (v) => DIP * Math.PI / 360 * (1 - Math.cos(v)), b = (dip(phase) - dip(phase += a * 1.5)) * (front[1] < 0 ? -1 : 1); for (const v of [goal, view]) { v.yaw += a; v.pitch += b; } }
    if (moving || !drift || now - drawn > 30) { drawn = now; poster.style.setProperty("--apart", view.apart); poster.style.opacity = view.solid; stage.draw({ width: box.clientWidth, height: box.clientHeight, dpr: Math.min(2, devicePixelRatio), ...view }); }      // the slow turn alone needs only 30 pictures a second
    frame = (moving || drift) && seen ? requestAnimationFrame(step) : 0;
  }

  const keep = (part) => { kept = part; say(part); tip.hidden = true; wake(); };
  const closer = (px, py, by) => {      // px, py stay where they are in the picture
    const z = clamp(goal.zoom * by, 1, 5); goal.x = clamp(goal.x + px / goal.zoom - px / z, 0, 1 - 1 / z); goal.y = clamp(goal.y + py / goal.zoom - py / z, 0, 1 - 1 / z); goal.zoom = z; box.classList.toggle("close", z > 1); wake();
  };
  const follow = () => {      // looking closer at a chosen part: keep it in the middle
    if (!kept || goal.zoom === 1) return; const z = goal.zoom, [px, py] = stage.where(kept, { width: box.clientWidth, height: box.clientHeight, ...goal }); goal.x = clamp(px - .5 / z, 0, 1 - 1 / z); goal.y = clamp(py - .5 / z, 0, 1 - 1 / z);
  };
  const place = (e) => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const face = (look) => { const [yaw, pitch] = rad(look), full = 2 * Math.PI; goal.yaw = yaw + Math.round((goal.yaw - yaw) / full) * full; goal.pitch = pitch; };      // turn there, the short way round
  const home = () => { idle = true; phase = 0; kept = undefined; tip.hidden = true; say(); face(front); Object.assign(goal, { zoom: 1, x: 0, y: 0 }); box.classList.remove("close"); wake(); };
  const put = (made) => { name = made.name; spell(chosen); ({ parts, turn: front } = stage.show(made)); home(); box.setAttribute("aria-label", `3D model of ${chosen.dataset.alt}. The arrow keys turn it, plus and minus zoom, Enter goes through its parts.`); };
  async function change(b) {
    if (b === chosen) return stage && home();      // its own button once more: back to the first view
    chosen = b; buttons.forEach((o) => o.setAttribute("aria-pressed", o === b)); still.src = b.dataset.still; still.alt = b.dataset.alt; if (!stage) return spell(b);
    if (!calm.matches) { goal.solid = 0; goal.apart = Math.min(1, +slider.value + .3); wake(); } const [made] = await Promise.all([work(b.value), calm.matches || new Promise((done) => setTimeout(done, 260))]); if (b !== chosen) return;      // the last click counts
    if (name !== b.value) { put(made); Object.assign(view, goal, { solid: 0 }); } goal.solid = 1; goal.apart = +slider.value; wake();
  }
  buttons.forEach((b) => b.addEventListener("click", () => change(b)));

  function listen() {
    const fingers = new Map(); let first, turning = false, wide = 0, speed = 0, then = 0, tapped = 0, before, hit;
    const turn = (dx, dy) => { goal.yaw += dx * 4 / box.clientWidth / goal.zoom; goal.pitch = clamp(goal.pitch + dy * 4 / box.clientWidth / goal.zoom, -1.4, 1.5); };
    box.addEventListener("pointerdown", (e) => { if (e.button || e.ctrlKey) return; box.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e); if (fingers.size === 1) { first = e; turning = false; } wide = speed = 0; tip.hidden = true; });
    box.addEventListener("pointermove", (e) => {
      const f = fingers.get(e.pointerId);
      if (!f) {      // a mouse passing over: name the part under it
        if (e.pointerType !== "mouse") return; over = true; const [x, y] = place(e), part = stage.at(x, y); tip.hidden = !part; say(part ?? kept); box.classList.toggle("on", !!part);
        if (part) { tip.textContent = part.name; tip.style.left = clamp(x * box.clientWidth, 70, box.clientWidth - 70) + "px"; tip.style.top = y * box.clientHeight + "px"; } return;
      }
      if (!turning && fingers.size === 1) {      // the first few pixels tell a turn from a tap, and from a finger that scrolls the page
        const [a, b] = [Math.abs(e.clientX - first.clientX), Math.abs(e.clientY - first.clientY)]; if (Math.hypot(a, b) < 6 || (e.pointerType === "touch" && b > a)) return; turning = true; idle = false;
      }
      const dx = e.clientX - f.clientX, dy = e.clientY - f.clientY; fingers.set(e.pointerId, e);
      if (fingers.size === 1) { turn(dx, dy); speed = speed * .7 + dx * .3; then = e.timeStamp; }
      else { const [a, b] = [...fingers.values()], w = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); turning = true; idle = false; if (wide) { const [ax, ay] = place(a), [bx, by] = place(b); closer((ax + bx) / 2, (ay + by) / 2, w / wide); } wide = w; }
      wake();
    });
    const end = (e) => {
      if (!fingers.delete(e.pointerId)) return; wide = 0; if (e.type !== "pointerup" || fingers.size) return;
      if (turning) { if (e.timeStamp - then < 60 && !calm.matches) turn(speed * 9, 0); return wake(); }      // let go while moving: it glides on a little
      const [x, y] = place(e), r = e.pointerType === "touch" ? 14 : 0, part = stage.at(x, y, r / box.clientWidth, r / box.clientHeight); idle = false;
      if (e.timeStamp - tapped < 320) { tapped = 0; keep(before); closer(x, y, goal.zoom > 1.2 || !(part || hit) ? 0 : 2.4); } else { tapped = e.timeStamp; before = kept; hit = part; keep(part === kept ? undefined : part); }      // twice: look closer, or step back
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) box.addEventListener(type, end);
    box.addEventListener("pointerleave", () => { over = false; tip.hidden = true; if (!fingers.size) say(kept); wake(); });
    box.addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); idle = false; closer(...place(e), Math.exp(-e.deltaY * .012)); }, { passive: false });      // pinch on a trackpad; plain scrolling still moves the page
    let was = 1; box.addEventListener("gesturestart", (e) => { e.preventDefault(); was = 1; });      // the same pinch, in Safari
    box.addEventListener("gesturechange", (e) => { e.preventDefault(); if (fingers.size) return; idle = false; closer(...place(e), e.scale / was); was = e.scale; });
    box.addEventListener("keydown", (e) => {
      const act = { ArrowLeft: () => turn(-box.clientWidth / 16, 0), ArrowRight: () => turn(box.clientWidth / 16, 0), ArrowUp: () => turn(0, -box.clientWidth / 16), ArrowDown: () => turn(0, box.clientWidth / 16), "+": () => closer(.5, .5, 1.4), "=": () => closer(.5, .5, 1.4), "-": () => closer(.5, .5, 1 / 1.4),
        Escape: () => { closer(.5, .5, 0); keep(); }, Enter: () => { closer(.5, .5, 0); const i = parts.indexOf(kept); keep(e.shiftKey ? parts.at(i < 0 ? -1 : i - 1) : parts[(i + 1) % parts.length]); face(kept.look); } }[e.key];
      if (!act || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); idle = false; act(); follow(); wake();
    });
    box.addEventListener("focus", () => { if (box.matches(":focus-visible")) hint = KEYS; line.ariaLive = "polite"; say(kept); });      // the words are read out only while the model is in use
    box.addEventListener("blur", () => { hint = HAND; line.ariaLive = "off"; say(kept); });
    slider.addEventListener("input", () => { goal.apart = +slider.value; wake(); });
  }

  async function start() {
    const rest = () => new Promise((done) => setTimeout(done)); let made, first, b;      // built in steps, so that scrolling stays smooth
    try { const model = await import("./satellite/model.js"); ({ work } = model); await model.ready; await rest(); made = model.stage(canvas, { failIfMajorPerformanceCaveat: true }); await rest(); do first = await work((b = chosen).value); while (b !== chosen); } catch (e) { console.warn(e); return; }      // no WebGL, or opened as a file: the still picture stays
    stage = made; put(first); Object.assign(view, goal); goal.apart = +slider.value; await rest();
    canvas.addEventListener("webglcontextlost", () => area.classList.remove("live")); canvas.addEventListener("webglcontextrestored", () => { area.classList.add("live"); wake(); });
    box.append(canvas, tip); box.tabIndex = 0; box.setAttribute("role", "application"); listen(); new ResizeObserver(wake).observe(box); calm.addEventListener("change", wake); cancelAnimationFrame(frame); step(performance.now()); area.classList.add("live");
  }
  const letters = () => {      // the font of the big letters, and only the letters the names need: 2 KB
    const link = document.createElement("link"); link.rel = "stylesheet"; link.href = "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@116,800&display=swap&text=" + encodeURIComponent([...new Set(buttons.map((b) => b.dataset.poster).join("").toUpperCase())].join("")); document.head.append(link);
    link.onload = async () => { if ((await document.fonts.load("800 1em Archivo", "SENT")).length) poster.classList.add("cut"); };      // the cuts are made for this font alone
  };
  const near = new IntersectionObserver((notes) => { if (notes.at(-1).isIntersecting) { near.disconnect(); letters(); start(); } }, { rootMargin: "900px" }); near.observe(box);
  new IntersectionObserver((notes) => { seen = notes.at(-1).isIntersecting; wake(); }).observe(box);
}
