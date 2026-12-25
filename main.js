// Edit these to make the page yours.
const CONFIG = {
  githubUser: "2imi9",  // your GitHub username: loads your public repos into the Projects list
  featured: ["olmoearth_inferenceX", "OlmoEarth-Agent", "kelpcheck"], // in order; [] = most-starred
  max: 6,               // how many projects to show
  email: "zimingqi26@gmail.com",
};

{
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const user = CONFIG.githubUser.trim();

  document.getElementById("year").textContent = new Date().getFullYear();

  document.getElementById("email").textContent = CONFIG.email;
  document.querySelectorAll("[data-email]").forEach((a) => { a.href = "mailto:" + CONFIG.email; if (a.title) a.title = CONFIG.email; });

  if (user) {
    const profile = "https://github.com/" + encodeURIComponent(user);
    document.querySelectorAll("[data-gh]").forEach((a) => { a.href = profile; });
    fetch(`https://api.github.com/users/${encodeURIComponent(user)}/repos?per_page=100&sort=pushed`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((list) => {
        let repos = list.filter((r) => !r.fork && !r.archived);
        if (CONFIG.featured.length) {
          repos = CONFIG.featured.map((n) => repos.find((r) => r.name === n)).filter(Boolean);
        } else {
          repos.sort((a, b) => b.stargazers_count - a.stargazers_count);
        }
        repos = repos.slice(0, CONFIG.max);
        if (!repos.length) return;
        const box = document.getElementById("repos"), kelp = box.querySelector(".kelp");
        box.innerHTML = repos.map((r) => `
          <li><a href="${esc(r.html_url)}">${esc(r.name)}</a>${r.stargazers_count ? `<span class="stars">★ ${esc(r.stargazers_count)}</span>` : ""}
            <p>${esc(r.description || "No description yet.")}</p></li>`).join("");
        if (kelp) box.querySelector('[href$="/kelpcheck"]')?.before(kelp);      // the kelp stays with its project
      })
      .catch(() => { /* keep the list already in the page */ });
  }
}

// Places: the map changes from one city to the next, tile by tile. Later places sweep in from the west, earlier ones from the east.
{
  const map = document.querySelector(".map"), base = map.querySelector("img"), svg = map.querySelector("svg");
  const buttons = [...document.querySelectorAll("#places .stops button")], calm = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = map.insertBefore(document.createElement("canvas"), svg), g = canvas.getContext("2d");
  const SIZE = canvas.width = canvas.height = 1200, TILE = 64, START = 32, N = 18, TIME = 2600, GROW = 420;
  const name = svg.querySelector(".place"), at = svg.querySelector(".tag .tiny"), images = {};
  let now = buttons.length - 1, want = now, run = 0, touched = false, drawn = false;

  const load = (i) => images[i] ??= new Promise((ok, no) => {
    const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = buttons[i].dataset.map;
  });
  const label = (i) => {
    const text = buttons[i].textContent.trim();
    name.textContent = text; name.style.fontSize = Math.min(36, 450 / text.length) + "px"; at.textContent = buttons[i].dataset.at;
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", k === i));
  };

  async function show(i, animate = !calm.matches) {
    if (i === want) return;
    want = i; const mine = ++run, from = now;
    let im, old; try { [im, old] = await Promise.all([load(i), load(from)]); } catch { if (mine === run) want = now; return; }
    if (mine !== run || i === now) return;      // another city was chosen meanwhile, or this one is already there
    if (!drawn) { g.drawImage(old, 0, 0); drawn = true; base.style.visibility = "hidden"; }
    now = i; label(i); paint(); tip.hidden = true;
    if (!animate) { g.clearRect(0, 0, SIZE, SIZE); g.drawImage(im, 0, 0); return; }
    const tiles = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const across = (i > from ? x : N - 1 - x) / (N - 1);
      tiles.push([START + x * TILE, START + y * TILE, (across * .72 + Math.random() * .28) * (TIME - GROW)]);
    }
    const began = performance.now();
    await new Promise((done) => requestAnimationFrame(function step(t) {
      if (mine !== run) return done();
      let left = 0;
      for (const tile of tiles) {
        if (tile[3]) continue;
        const p = Math.min(1, (t - began - tile[2]) / GROW);
        if (p > 0) { const s = Math.ceil(TILE * p / 2) * 2, o = (TILE - s) / 2, x = tile[0] + o, y = tile[1] + o; g.clearRect(x, y, s, s); g.drawImage(im, x, y, s, s, x, y, s, s); }
        if (p === 1) tile[3] = true; else left++;
      }
      left ? requestAnimationFrame(step) : done();
    }));
  }

  // Legend: pointing at a color names it and lights it up on the map; pointing at the map names the color under the cursor.
  // EMBEDDED marks the map tiles that show the embedding (from maps/layout.py); the rest are satellite pictures.
  const EMBEDDED = "0000000000111000 0000000001101110 0000000011111110 0000000111111111 0000000011111111 0000001011111111 0000000011111111 0000010001111111 0000001001111111 0000000111111111 0001001111111111 0000001111111111 0000001111111111 0000111111111111 0000001111111110 0000110111111000".split(" "), SLID = [[1040,32],[1088,224],[1088,1008],[928,1088],[480,1088]];
  const swatches = [...document.querySelectorAll(".swatches button")], meaning = document.querySelector("#places .meaning"), hint = meaning.textContent;
  const colors = swatches.map((b) => [0, 2, 4].map((k) => parseInt(b.dataset.color.slice(k, k + 2), 16)));
  const veil = map.insertBefore(document.createElement("canvas"), svg), v = veil.getContext("2d"), tip = map.appendChild(document.createElement("div"));
  veil.width = veil.height = SIZE; tip.className = "tip"; tip.hidden = true;
  const groups = {};
  let picked = -1, over = false;

  // Which color group each pixel of map i belongs to; 255 on the satellite pictures, 254 where the map is cut away
  const read = async (i) => groups[i] ??= load(i).then((im) => {
    const c = document.createElement("canvas"); c.width = c.height = SIZE;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, SIZE, SIZE).data, out = new Uint8Array(SIZE * SIZE).fill(255);
    const spots = [...SLID]; EMBEDDED.forEach((row, r) => [...row].forEach((on, q) => { if (on === "1") spots.push([96 + q * TILE, 96 + r * TILE]); }));
    for (const [x0, y0] of spots) for (let y = y0; y < y0 + TILE; y++) for (let x = x0; x < x0 + TILE; x++) {
      const p = y * SIZE + x, k = p * 4; let best = Infinity;
      colors.forEach((c, n) => { const e = (d[k] - c[0]) ** 2 + (d[k + 1] - c[1]) ** 2 + (d[k + 2] - c[2]) ** 2; if (e < best) { best = e; out[p] = n; } });
    }
    for (let p = 0; p < out.length; p++) if (d[p * 4 + 3] < 128) out[p] = 254;
    return out;
  });
  async function paint() {
    const want = picked, city = now;
    if (want < 0) return v.clearRect(0, 0, SIZE, SIZE);
    let of; try { of = await read(city); } catch { return; }
    if (want !== picked || city !== now) return;
    const c = colors[want], bg = c[0] + c[1] + c[2] > 384 ? [37, 35, 35] : [245, 239, 235];   // dim the rest to dark behind a light color, to light behind a dark one
    const pic = v.createImageData(SIZE, SIZE), d = pic.data;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const p = y * SIZE + x, k = p * 4, hit = of[p] === want, s = hit ? c : bg;
      if (of[p] === 254) continue;
      d[k] = s[0]; d[k + 1] = s[1]; d[k + 2] = s[2]; d[k + 3] = hit ? 255 : 205;
    }
    v.putImageData(pic, 0, 0);
  }
  const tell = (n) => { swatches.forEach((b, k) => b.classList.toggle("on", k === n)); meaning.textContent = n < 0 ? hint : swatches[n].ariaLabel; };
  const pick = (n) => { if (n === picked) return; picked = n; tip.hidden = true; tell(n); paint(); };
  swatches.forEach((b, n) => {
    b.addEventListener("pointerenter", () => pick(n)); b.addEventListener("focus", () => pick(n)); b.addEventListener("click", () => pick(n));
    b.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") pick(-1); }); b.addEventListener("blur", () => pick(-1));
  });
  document.addEventListener("pointerdown", (e) => { if (e.target.closest(".swatches")) return; pick(-1); if (!map.contains(e.target)) { over = false; tip.hidden = true; tell(-1); } });      // a tap anywhere else puts the label away
  const point = async (e) => {
    over = true;
    const r = map.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let of; try { of = await read(now); } catch { return; }
    if (!over) return;
    const n = of[Math.floor(y / r.height * SIZE) * SIZE + Math.floor(x / r.width * SIZE)] ?? 255;
    tip.hidden = n >= colors.length; tell(tip.hidden ? picked : n);
    if (!tip.hidden) { tip.textContent = swatches[n].ariaLabel; tip.style.left = Math.max(80, Math.min(r.width - 80, x)) + "px"; tip.style.top = y + "px"; }
  };
  map.addEventListener("pointermove", point); map.addEventListener("pointerdown", point);
  map.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { over = false; tip.hidden = true; tell(picked); } });

  label(now);
  buttons.forEach((b, i) => b.addEventListener("click", () => { touched = true; show(i); }));
  // The first time the map comes into view, play the moves in order, ending on the current home. A click takes over.
  if (buttons.length > 1 && !calm.matches) {
    let ready;
    const near = new IntersectionObserver((notes) => { if (notes.at(-1).isIntersecting) { near.disconnect(); if (!touched) ready = show(0, false); } }, { rootMargin: "500px" });
    const seen = new IntersectionObserver(async (notes) => {
      if (!notes.at(-1).isIntersecting) return;
      seen.disconnect(); await ready;
      for (let i = 1; i < buttons.length; i++) {
        await new Promise((r) => setTimeout(r, 1400));
        if (touched) return;
        await show(i);
      }
    }, { threshold: .6 });
    near.observe(map); seen.observe(map);
  }
}

// Color or plain: the visitor's choice is remembered on their device.
{
  const root = document.documentElement, buttons = document.querySelectorAll(".view button"), places = document.querySelectorAll("#places .stops button");
  const set = (view) => {
    root.dataset.view = view;
    buttons.forEach((b) => b.setAttribute("aria-pressed", b.dataset.set === view));
    places.forEach((b) => { b.disabled = view === "plain"; });   // no map to switch in the plain view
  };
  buttons.forEach((b) => b.addEventListener("click", () => { set(b.dataset.set); try { localStorage.setItem("view", b.dataset.set); } catch { /* private window */ } }));
  set(root.dataset.view);
  // On paper the page is always plain; afterwards the screen is as before.
  let before;
  addEventListener("beforeprint", () => { before ??= [root.dataset.view, scrollY, document.activeElement]; set("plain"); });
  addEventListener("afterprint", () => { if (!before) return; const [view, top, place] = before; before = undefined; set(view); place?.focus({ preventScroll: true }); scrollTo({ top, behavior: "instant" }); });
}
