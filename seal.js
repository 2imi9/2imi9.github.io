// The seal beside "Say hello" pats its belly again and again, and its soft body wobbles like jelly. After a click it closes its eyes, pats harder and bounces.
// There are no prepared pictures: at every moment these few lines move each point of the drawing in index.html.
{
  const seal = document.querySelector("button.seal"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const SHOULDER = [61.4, 59], BELLY = [81, 67], FACE = [33, 49], LIFT = -84, GROUND = 92;      // places in the drawing, and how many degrees the flipper lifts
  const WOBBLE = 19, REST = 4.8, PUSH = 8.5, SQUASH = .12, HOP = 24;      // how fast it wobbles, how soon it comes to rest, how far a pat pushes, how flat the seal gets, how high it hops
  const TAKEOFF = .1, AIR = .23;      // seconds: the hop begins, the hop lasts
  const OWN = [.8, .5, .36], CLICKED = [1, .36, .25];      // how hard it pats, seconds from one pat to the next, seconds in which the flipper goes up and down
  const ROUNDS = [3, 2, 4], PAUSE = .4;      // how many pats it gives by itself in each round, and how many seconds it lies still between two rounds
  const shapes = [...seal?.querySelectorAll("path") ?? []].map((path) => ({ path, d: path.getAttribute("d"), hand: path.closest(".hand"), face: path.closest(".face") }));
  let pats = [], shut = 0, frame = 0, timer, waking, seen = false, round = 0;      // pats: [second at which the flipper hits, how hard, how quickly]

  const pose = (now) => {
    const hits = pats.flatMap(([at, hard]) => hard > .9 ? [[at, hard], [at + TAKEOFF + AIR, hard * .45]] : [[at, hard]]);      // to land after a hop shakes it as well
    const wave = (far) => hits.reduce((sum, [at, hard]) => { const t = now - at - far / 330; return t > 0 ? sum + hard * Math.exp(-REST * t) * Math.sin(WOBBLE * t) : sum; }, 0);      // starts at the belly, reaches the rest a little later
    const flat = SQUASH * wave(20), part = (t) => t > 0 && t < 1 ? t : 0;
    const up = Math.max(0, ...pats.map(([at, hard]) => { const t = part((now - at - TAKEOFF) / AIR); return hard > .9 ? HOP * hard * 4 * t * (1 - t) : 0; }));
    const turn = LIFT * Math.PI / 180 * Math.max(0, ...pats.map(([at, hard, quick]) => (.3 + .7 * hard) * Math.sin(Math.PI * part((now - at) / quick + 1) ** 1.5))), cos = Math.cos(turn), sin = Math.sin(turn);
    const soft = (x, y) => {
      const dx = x - BELLY[0], dy = y - BELLY[1], far = Math.hypot(dx, dy) || 1, high = Math.max(0, (GROUND - y) / 80), low = Math.max(0, 1 - high * 5), out = PUSH * wave(far) * Math.min(1, far / 26) * Math.exp(-(((far - 34) / 60) ** 2)) / far;
      return [75 + (x + out * dx - 75) * (1 + flat * .7 * (1 - high * .5)), Math.min(GROUND + .4, GROUND - (GROUND - y - out * dy * (1 - low)) * (1 - flat)) - up + up * .3 * low * Math.max(0, 1 - (dx / 48) ** 2)];      // in the air the belly hangs down a little
    };
    const [left, right] = [-22, 22].map((side) => soft(FACE[0] + side, FACE[1])), joint = soft(...SHOULDER), wide = Math.min(1.1, Math.max(.84, (right[0] - left[0]) / 44)), tilt = (right[1] - left[1]) / 73;
    const ride = (x, y) => { const dx = x - FACE[0], dy = y - FACE[1]; return [(left[0] + right[0]) / 2 + dx * wide - dy * tilt, (left[1] + right[1]) / 2 + dy * (1 - flat) + dx * tilt]; };      // the face keeps its shape and hangs between the two sides of the head
    for (const { path, d, hand, face } of shapes) path.setAttribute("d", d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => {
      let x = +a, y = +b;
      if (face) [x, y] = ride(x, y);
      else if (hand) { const dx = (x - SHOULDER[0]) * cos - (y - SHOULDER[1]) * sin, dy = (x - SHOULDER[0]) * sin + (y - SHOULDER[1]) * cos, s = soft(SHOULDER[0] + dx, SHOULDER[1] + dy); x = .3 * s[0] + .7 * (joint[0] + dx * (1 + flat * .2)); y = .3 * s[1] + .7 * (joint[1] + dy * (1 - flat * .5)); }      // the flipper is firmer than the belly
      else { const s = soft(x, y), r = ride(x, y), near = Math.min(1, Math.max(0, (50 - Math.hypot(x - FACE[0], y - FACE[1])) / 30)), k = near * near * (3 - 2 * near) * Math.min(1, (GROUND - y) / 30); x = s[0] + k * (r[0] - s[0]); y = s[1] + k * (r[1] - s[1]); }      // the head stays round, the rest is jelly
      return x.toFixed(2) + " " + y.toFixed(2);
    }));
  };
  const second = () => performance.now() / 1000;
  const step = () => {
    const now = second(); pats = pats.filter(([at]) => now - at < 1.5); seal.classList.toggle("happy", now < shut);
    if (pats.length) { pose(now); frame = requestAnimationFrame(step); return; }
    for (const { path, d } of shapes) path.setAttribute("d", d); frame = 0; wait(PAUSE);
  };
  const pat = (times, [hard, beat, quick]) => {
    const now = second(); pats = pats.filter(([at, , quick]) => at < now + quick); const first = Math.max(now + quick, (pats.at(-1)?.[0] ?? 0) + beat);      // a new click goes on from the pat that has begun
    for (let i = 0; i < times; i++) pats.push([first + i * beat, hard, quick]);
    clearTimeout(timer); frame ||= requestAnimationFrame(step); return pats.at(-1)[0];
  };
  const wait = (seconds) => { clearTimeout(timer); if (seen && !calm.matches) timer = setTimeout(() => pat(ROUNDS[round++ % ROUNDS.length], OWN), seconds * 1000); };      // the next round of its own, as long as somebody can see it
  seal?.addEventListener("click", () => {
    if (!calm.matches) { shut = pat(4, CLICKED) + .85; return; }
    seal.classList.add("happy"); clearTimeout(waking); waking = setTimeout(() => seal.classList.remove("happy"), 1800);
  });
  if (seal) new IntersectionObserver((notes) => { seen = notes.at(-1).isIntersecting; clearTimeout(timer); if (seen && !frame) wait(.5); }, { threshold: .6 }).observe(seal);
}
