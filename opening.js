// The opening: two satellites float side by side, joined by one line that drifts in a loose loop. Color view only. Grab one and turn it; left alone, it floats back.
// The satellites are the ones from the folder below (satellite/model.js). Where WebGL cannot run, the opening is left out.
{
  const box = document.querySelector(".float"), main = document.querySelector("main"), calm = matchMedia("(prefers-reduced-motion: reduce)"), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), RAD = Math.PI / 180;
  const HIGH = 10, FOV = 30, FAR = HIGH / 2 / Math.tan(FOV / 2 * RAD), PIXELS = 4e6;      // the picture is 10 units high where the satellites float; how many pixels to draw at most
  // at: across, up and towards us, from the middle · size: from its middle to its farthest tip, in units · turn: yaw, pitch and roll in degrees · hook: where the line is tied (in metres, in the axes of the drawings), and which way it leaves (a step of length 1, along the way it hangs)
  // loop, sag: how high the loop of the line is and how far it hangs, in parts of the distance between its ends · thick: how thick it is
  const NAMES = ["Sentinel-3", "Sentinel-2"], WIDE = {
    crafts: [{ at: [-6.6, .5, 1], size: 5.6, turn: [96, -24, 10], hook: [-1.4, .6, .86], way: [.38, .69, .62] }, { at: [6.6, .5, 1], size: 4.7, turn: [280, 24, 20], hook: [.42, .7, .37], way: [0, 1, 0] }],
    loop: .54, sag: .28, thick: .065,
  }, TALL = {      // on a narrow screen: one above, one below
    crafts: [{ at: [-1.1, 2.3, 1], size: 3.7, turn: [124, -16, 3], hook: [-.75, 0, .98], way: [.42, -.8, .42] }, { at: [1.1, -1.35, 1], size: 2.95, turn: [290, 24, 12], hook: [.2, -.66, .1], way: [-.5, -.5, -.7] }],
    loop: .64, sag: .48, thick: .05,
  };
  const ENTER = 3.2;      // seconds in which they float in
  const rest = () => new Promise((done) => setTimeout(done));      // built in steps, so that the page stays quick
  let T, draw, crafts, seen = false, frame = 0, last = 0, drawn = 0, t = 0, held, busy = false;

  const wake = () => { if (draw && seen && !frame) { last = 0; frame = requestAnimationFrame(step); } };
  function step(now) {
    const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60; last = now; t += dt;
    if (busy || held || t < ENTER + 1 || now - drawn > 30) { draw(now - drawn > 200 ? 1 / 60 : (now - drawn) / 1000); drawn = now; }      // floating alone needs only 30 pictures a second
    frame = seen && !calm.matches || held ? requestAnimationFrame(step) : 0;
  }

  function rope() {      // the line: a chain of points that keep their distances and are drawn softly towards the loop, and a round skin around them
    const { Vector3, BufferGeometry, BufferAttribute, Mesh, MeshStandardMaterial } = T, N = 56, RINGS = 170, SIDES = 10, [nodes, old, goal, bend, fine] = [0, 0, 0, 0, 0].map(() => Array.from({ length: N }, () => new Vector3())), h = new Vector3();
    const at = new Float32Array((RINGS + 1) * SIDES * 3), out = new Float32Array(at.length), index = []; for (let i = 0; i < RINGS; i++) for (let k = 0; k < SIDES; k++) { const a = i * SIDES + k, b = i * SIDES + (k + 1) % SIDES; index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES); }
    const g = new BufferGeometry(); g.setIndex(index); g.setAttribute("position", new BufferAttribute(at, 3)); g.setAttribute("normal", new BufferAttribute(out, 3));
    const mesh = new Mesh(g, new MeshStandardMaterial({ roughness: .5, emissiveIntensity: .4 })), p = new Vector3(), q = new Vector3(), d = new Vector3(), u = new Vector3(), v = new Vector3(); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    const point = (s, to) => { const x = clamp(s, 0, 1) * (N - 1), i = Math.min(N - 2, Math.floor(x)), f = x - i, a = fine[Math.max(0, i - 1)], b = fine[i], c = fine[i + 1], e = fine[Math.min(N - 1, i + 2)]; for (const k of ["x", "y", "z"]) to[k] = .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * f * f * f); return to; };
    const way = ({ loop, sag }) => {      // one turn as a springy line makes it of its own accord (an elastica), hung a little: N points, along, across and towards us in parts of the distance between the ends, and the length
      const points = nodes.map((_, n) => { const u = n / (N - 1), s = (u - .5) * (2 / loop + 4); return [u * (1 + 2 * loop) - loop * (Math.tanh(s) + 1), loop / Math.cosh(s) - sag * (1 - (2 * u - 1) ** 4), -.03 * Math.sin(2 * Math.PI * u)]; });
      return { points, end: points.reduce((sum, a, n) => n ? sum + Math.hypot(...a.map((v, o) => v - points[n - 1][o])) : 0, 0) };
    };
    const aim = ([a, , c], { points }, span, roll) => { const sin = Math.sin(roll) * span, cos = Math.cos(roll) * span, l = h.subVectors(c, a).length(); goal.forEach((g, i) => { const [x, y, z] = points[i], across = (y * cos - z * sin) / l; g.copy(a).addScaledVector(h, x); g.x -= h.y * across; g.y += h.x * across; g.z += y * sin + z * cos; }); };
    return {
      mesh, way,
      start(...now) { aim(...now); nodes.forEach((n, i) => old[i].copy(n.copy(goal[i]))); },
      swing(ends, path, span, roll, firm = 0) {      // one sixtieth of a second: ends are the two hooks, each with the point where the line leaves it; firm: 1 is exactly the loop, 0 is a line that swings freely
        const piece = path.end * span / (N - 1), [a, b, c, e] = ends; aim(ends, path, span, roll);
        nodes.forEach((n, i) => { h.copy(n); n.addScaledVector(p.subVectors(n, old[i]), .97 * (1 - firm)).addScaledVector(p.subVectors(goal[i], h), Math.max(.003, firm)); old[i].copy(h); });
        for (let i = 1; i + 1 < N; i++) bend[i].copy(nodes[i - 1]).sub(goal[i - 1]).add(nodes[i + 1]).sub(goal[i + 1]).multiplyScalar(.5).sub(nodes[i]).add(goal[i]); for (let i = 1; i + 1 < N; i++) nodes[i].addScaledVector(bend[i], .5);      // where a part of it is held elsewhere, its neighbors follow: it bends in curves and not in corners
        for (let r = 0; r < 20; r++) { nodes[0].copy(a); nodes[1].copy(b); nodes[N - 1].copy(c); nodes[N - 2].copy(e); for (let i = 1; i + 2 < N; i++) { const gap = h.subVectors(nodes[i + 1], nodes[i]).length(), k = (gap - piece) / gap / 2; nodes[i].addScaledVector(h, k); nodes[i + 1].addScaledVector(h, -k); } } nodes[1].copy(b); nodes[N - 2].copy(e);
      },
      skin(r, [a, b, c, e], firm) {
        nodes[0].copy(a); nodes[1].copy(b); nodes[N - 1].copy(c); nodes[N - 2].copy(e); u.set(0, 0, 1);
        nodes.forEach((n, i) => fine[i].copy(n)); for (let k = 0; k < 6; k++) for (let i = 1; i + 1 < N; i++) fine[i].lerp(h.addVectors(fine[i - 1], fine[i + 1]).multiplyScalar(.5), .5 * (1 - firm));      // drawn a little rounder than it hangs
        for (let i = 0; i <= RINGS; i++) {
          point(i / RINGS, p); point(i / RINGS - .003, q); point(i / RINGS + .003, d); d.sub(q).normalize(); v.crossVectors(d, u).normalize(); u.crossVectors(v, d).normalize();
          for (let k = 0; k < SIDES; k++) { const a = k / SIDES * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), j = (i * SIDES + k) * 3; ["x", "y", "z"].forEach((w, o) => { const e = u[w] * c + v[w] * s; out[j + o] = e; at[j + o] = p[w] + e * r; }); }
        }
        g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
      },
    };
  }

  async function stage(canvas, build, daylight) {
    const { WebGLRenderer, Scene, PerspectiveCamera, DirectionalLight, Group, Vector3, Vector2, Raycaster, NeutralToneMapping, PCFShadowMap } = T, renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, failIfMajorPerformanceCaveat: true });
    renderer.toneMapping = NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
    const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, FAR - 9, FAR + 9), sun = new DirectionalLight("#fff1dc", 3.8), eye = sun.shadow.camera; camera.position.z = FAR; scene.environmentIntensity = .5; scene.add(sun);
    sun.position.set(-7, 11, 9); sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); sun.shadow.radius = 2; sun.shadow.normalBias = .02; eye.near = 1; eye.far = 34; eye.left = -12; eye.right = 12; eye.top = 7; eye.bottom = -7;
    const light = () => { scene.environment = daylight(renderer); for (const { meshes } of crafts ?? []) for (const { material } of meshes) if (material.envMap) material.envMap = scene.environment; }; light(); canvas.addEventListener("webglcontextrestored", light);
    crafts = []; for (const [i, name] of NAMES.entries()) {      // place › hand (turned by a visitor) › lean (its own pose) › body
      await rest(); const { pieces, meshes, clouds } = build(name, scene.environment), [place, hand, lean, body] = [0, 0, 0, 0].map(() => new Group()), low = new Vector3(99, 99, 99), high = low.clone().negate(); for (const p of clouds[0]) { low.min(p); high.max(p); }
      const mid = low.add(high).divideScalar(2), reach = Math.max(...clouds[0].map((p) => p.distanceTo(mid))); body.add(...pieces); body.rotation.x = Math.PI / 2; body.position.set(-mid.x, mid.z, -mid.y); lean.rotation.order = "ZXY"; lean.add(body); hand.add(lean); place.add(hand); scene.add(place);
      crafts.push({ side: i ? 1 : -1, place, hand, lean, body, meshes, reach, cloud: clouds[0], yaw: 0, pitch: 0, spin: 0, free: -99 });
    }
    const line = rope(); scene.add(line.mesh); let started, fitted, fresh = true, owed = 0, path, span, ink, fit = 1, shift = 0;
    const ray = new Raycaster(), spot = new Vector2(), tie = new Vector3();
    const ends = () => crafts.flatMap(({ body, now }) => [0, .22].map((k) => body.localToWorld(new Vector3(...now.hook).addScaledVector(new Vector3(...now.way), k))));
    canvas.at = (x, y) => { ray.setFromCamera(spot.set(x * 2 - 1, 1 - y * 2), camera); let near = 1e9, found; for (const c of crafts) { const [hit] = ray.intersectObjects(c.meshes, false); if (hit && hit.distance < near) { near = hit.distance; found = c; } } return found; };
    return (dt) => {
      const width = canvas.clientWidth, height = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio, Math.sqrt(PIXELS / width / height)), aspect = width / height, look = aspect < 1.3 ? TALL : WIDE, room = .96 * (width - 2 * Math.max(20, main.offsetLeft)) / height * HIGH, k = calm.matches ? 1 : clamp(t / ENTER, 0, 1), away = (1 - k) ** 3 * (look === TALL ? 7 : 9); busy = false; if (!width) return;
      if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr); if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) { renderer.setSize(width, height, false); camera.aspect = aspect; camera.updateProjectionMatrix(); }
      const pose = (away, s) => { crafts.forEach((c, i) => {
        const now = c.now = look.crafts[i];
        c.place.scale.setScalar(now.size * Math.min(1, fit ** .7) / c.reach); c.place.position.set(now.at[0] * fit + shift + c.side * away, now.at[1] + .12 * Math.sin(s * .31 + i * 2), now.at[2]); c.hand.rotation.set(c.pitch, c.yaw, 0);
        c.lean.rotation.set((now.turn[1] + 4 * Math.sin(s * .23 + i)) * RAD, (now.turn[0] + 9 * Math.sin(s * .17 + i * 3)) * RAD, (now.turn[2] + 3 * Math.sin(s * .13 + i * 2)) * RAD);
        c.hand.position.copy(tie.set(...now.hook).applyEuler(c.body.rotation).add(c.body.position).applyEuler(c.lean.rotation)); c.lean.position.copy(tie).negate();      // a visitor turns it around the point where the line is tied, so the line keeps its loop
      }); scene.updateMatrixWorld(true); return ends(); };
      for (const c of crafts) if (c !== held) { c.yaw += c.spin * dt; c.spin *= Math.exp(-dt * 2.2); if (t - c.free > 3.5) { const home = Math.round(c.yaw / (2 * Math.PI)) * 2 * Math.PI, f = 1 - Math.exp(-dt * .9); c.yaw += (home - c.yaw) * f; c.pitch -= c.pitch * f; } busy ||= Math.abs(c.spin) > .05; }
      if (started !== look || fitted !== room) {      // from tip to tip the two are as wide as the folders below, less 4% for their swaying, with the same margin on the left and on the right: where there is less room they are smaller and closer together
        fresh ||= started !== look; started = look; fitted = room; let least = .5, most = look === TALL ? 1 : 1.35, tips; shift = 0;
        for (let i = 0; i < 9; i++) { fit = i ? (least + most) / 2 : most; pose(0, 0); tips = crafts.flatMap(({ body, cloud }) => cloud.map((p) => { tie.copy(p).applyMatrix4(body.matrixWorld); return tie.x * FAR / (FAR - tie.z); })).reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [99, -99]); if (tips[1] - tips[0] > room) most = fit; else { least = fit; if (!i) break; } }
        shift = -(tips[0] + tips[1]) / 2; const [a, , c] = pose(0, 0); path = line.way(look); span = a.distanceTo(c);
      }
      const s = calm.matches ? 0 : t, at = pose(away, s), roll = .35 * Math.sin(s * .21), firm = (1 - k) ** 3; let now = path, wide = span;
      if (firm) { const gap = tie.subVectors(at[2], at[0]).length(); tie.x -= 2 * away; wide += gap - tie.length(); const part = (1 - .4 * firm) * span / wide; now = line.way({ loop: look.loop * part, sag: look.sag * part }); }      // while they float in, the line is long enough for its loop, which grows; a straight line would have to go through a sharp corner
      if (fresh) { fresh = false; line.start(at, now, wide, roll); for (let i = 0; i < 300; i++) line.swing(at, now, wide, roll, firm); }
      for (owed = calm.matches ? 200 : Math.min(owed + dt * 60, 6); owed >= 1; owed--) line.swing(at, now, wide, roll, firm); line.skin(look.thick, at, firm);      // sixty steps a second on every screen, also on faster ones
      const color = getComputedStyle(box).color; if (color !== ink) { ink = color; line.mesh.material.color.set(color); line.mesh.material.emissive.set(color); }
      renderer.render(scene, camera);
    };
  }

  function listen(canvas) {
    let from, then = 0; const place = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    box.addEventListener("pointermove", (e) => {
      if (!held) { if (e.pointerType === "mouse") box.classList.toggle("on", !!canvas.at(...place(e))); return; } if (e.pointerId !== from.pointerId) return;
      const dx = (e.clientX - from.clientX) / box.clientHeight * 3, dy = (e.clientY - from.clientY) / box.clientHeight * 3, s = Math.max(.008, (e.timeStamp - from.timeStamp) / 1000); held.yaw += dx; held.pitch = clamp(held.pitch + dy, -.8, .8); held.spin = clamp(held.spin * .6 + dx / s * .4, -4, 4); then = e.timeStamp; from = e; wake();
    });
    box.addEventListener("pointerdown", (e) => { if (e.button || e.ctrlKey || held) return; const hit = canvas.at(...place(e)); if (!hit) return; held = hit; clearTimeout(held.wait); held.spin = 0; from = e; box.setPointerCapture(e.pointerId); box.classList.add("held"); wake(); });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) box.addEventListener(type, (e) => { if (!held || e.pointerId !== from.pointerId) return; if (e.timeStamp - then > 60 || calm.matches) held.spin = 0; held.free = t; const c = held; held = undefined; box.classList.remove("held"); wake(); if (calm.matches) c.wait = setTimeout(() => { c.yaw = c.pitch = 0; draw(0); }, 3500); });      // where motion is not wanted, it returns in one step
  }

  async function start() {
    const canvas = document.createElement("canvas"); let made;
    try { const [three, { build, daylight }] = await Promise.all([import("./satellite/three.min.js"), import("./satellite/model.js")]); T = three; await rest(); box.append(canvas); made = await stage(canvas, build, daylight); } catch (e) { console.warn(e); box.remove(); return; }
    await rest(); made(0); draw = made; listen(canvas); canvas.addEventListener("webglcontextlost", () => box.classList.remove("live")); canvas.addEventListener("webglcontextrestored", () => { box.classList.add("live"); wake(); });
    new ResizeObserver(() => { if (calm.matches) draw(0); wake(); }).observe(box); calm.addEventListener("change", wake); box.classList.add("live"); wake();
  }
  let asked = false; new IntersectionObserver((notes) => { seen = notes.at(-1).isIntersecting; if (seen && !asked) { asked = true; start(); } wake(); }).observe(box);
}
