/* How a geospatial foundation model works, as one film in 3D. The whole picture follows from one number, the time in seconds,
   so the page (model.js) and Remotion (film.jsx) show the same film, and it can stop, jump and run backwards anywhere.
   Everything in it is real: the images (pictures.py), which tokens were masked, what the model attended to, what it predicted, its weights before and after pretraining, and the embeddings (lesson.py).
   What is blended, filled in or made up is listed in the README under "Good to know". The words are those of the OlmoEarth papers (arXiv 2511.13655, 2605.20804). */
import { Scene, PerspectiveCamera, Group, Mesh, InstancedBufferGeometry, InstancedBufferAttribute, BufferAttribute, PlaneGeometry, ShaderMaterial, Texture, DataTexture, RedFormat, DirectionalLight, Vector2, Vector3,
  LinearFilter, LinearMipmapLinearFilter, NearestFilter, DoubleSide, CustomBlending, OneFactor, OneMinusSrcAlphaFactor } from "../satellite/three.min.js";
import { build, daylight } from "../satellite/model.js";

export const STEPS = [      // at: when it starts. rest: its best single picture, for those who want no motion. then: from when on it says something else
  { name: "Input", at: 0, rest: 13.1, line: "Three satellite modalities of Boston, one timestep per season." },
  { name: "Mask", at: 13.4, rest: 22.4, line: "Each image is cut into patches, and each patch becomes a token.", then: [[17.6, "A third of the tokens stay visible, a third are masked, the rest ignored."]] },
  { name: "Encode", at: 23.4, rest: 25.2, line: "The encoder attends across space, time and modalities." },
  { name: "Decode", at: 35, rest: 42.4, line: "The decoder predicts the masked tokens: latents, shown as colors." },
  { name: "Loss", at: 43, rest: 46.9, line: "Patch discrimination: does each prediction fit its own target best?" },
  { name: "Train", at: 51, rest: 60.6, line: "The loss updates the weights. These project patches into tokens.", then: [[58.6, "Pretraining on 285,288 samples turns noise into patterns."], [62.9, "At first almost no prediction was right. After pretraining, 1 in 3."]] },
  { name: "Embed", at: 70.7, rest: 84.3, line: "Now nothing is masked, and each patch becomes an embedding.", then: [[76.5, "Embeddings of 10 km of Boston. Similar ones share a color."]] },
];
export const SECONDS = 87.7, END = 85.3;      // the whole round; and when the finished map starts to turn back into the blank city
export const sentence = (t) => { const s = STEPS.findLast((s) => s.at <= t); return s.then?.findLast(([at]) => at <= t)?.[1] ?? s.line; };
export const LAYERS = ["Sentinel-1 radar", "Sentinel-2 color", "Sentinel-2 infrared", "Sentinel-2 haze", "Landsat gray", "Landsat color and heat"], DATES = ["winter", "spring", "summer", "autumn"];
const [, MASK, ENCODE, DECODE, LOSS, TRAIN, EMBED] = STEPS.map((s) => s.at), BACK = TRAIN + 11.3;      // BACK: when the new predictions come down to the patches

/* ---------- small helpers ---------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, soft = (x) => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
const part = (t, a, b) => soft((t - a) / (b - a)), bump = (t, a, b, c, d) => part(t, a, b) * (1 - part(t, c, d));      // 0 → 1 between two times; up and down again
const chance = (n, k) => { const v = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };      // the same "random" number every time
const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const GROUND = ["1d3d47", "e89781", "3b7354", "dccbbf", "1d3d47", "aab6bb", "c9d7c9", "e6c36c"].map((h) => [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)));      // the colors of the map in Places, and what they show
const KINDS = ["Water", "Paved and bare ground", "Trees and grass", "Homes and streets", "Water", "Large roofs", "Shoreline and piers", "Runways and highways"];
const OVER = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };      // laid over what is there; the page shows through

/* ---------- numbers as colors: the latents on the backs of the cards and the model's weights look alike ---------- */
const INK = `
  uniform vec3 deep, mid, cream, pale, rust;
  vec3 ink(float v) { v = clamp(v, 0., 1.) * 4.; return v < 1. ? mix(deep, mid, v) : v < 2. ? mix(mid, cream, v - 1.) : v < 3. ? mix(cream, pale, v - 2.) : mix(pale, rust, v - 3.); }
  vec2 look(int j, vec2 p, vec2 w, float n) { return clamp(floor(p + (vec2(j & 1, j >> 1) - .5) * .5 * w), 0., n - 1.) + .5; }      // four places in every pixel: the cells they fall on are mixed as colors, not as numbers`;

/* ---------- the cards, one for each token: 4 timesteps × 6 bandsets × 25 patches ---------- */
const N = 600, LEVEL = [2, 5, 4, 3, 1, 0];      // which floor of the stack each picture lies on: Landsat below, then radar, then Sentinel-2
const card = Array.from({ length: N }, (_, i) => ({ i, s: Math.floor(i / 150), l: Math.floor(i / 25) % 6, r: Math.floor(i / 5) % 5, c: i % 5, u: chance(i, 1), v: chance(i, 2) }));
const CITY = [20.5, -6.5], CELL = [43, 70];      // from the middle of our piece to the middle of the city picture, in squares; and its cell there

function cards(uniforms, list) {
  const corner = [], dir = [], kind = [], index = [], ring = [];      // a flat box with corners that can become round
  for (const [x, z, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 4; k++) { const b = (a + k / 4) * Math.PI / 2; ring.push([x, z, Math.cos(b), Math.sin(b)]); }
  const add = (x, z, a, b, y, face) => { corner.push(x, z); dir.push(a, b); kind.push(y, face); return kind.length / 2 - 1; }, n = ring.length;
  for (const [y, face] of [[1, 0], [-1, 1]]) { const m = add(0, 0, 0, 0, y, face), f = m + 1; ring.forEach((p) => add(...p, y, face)); for (let k = 0; k < n; k++) index.push(m, ...(y > 0 ? [f + (k + 1) % n, f + k] : [f + k, f + (k + 1) % n])); }
  const low = kind.length / 2; for (const y of [1, -1]) ring.forEach((p) => add(...p, y, 2)); for (let k = 0; k < n; k++) { const [a, b] = [low + k, low + (k + 1) % n]; index.push(a, b, a + n, b, b + n, a + n); }
  const g = new InstancedBufferGeometry(); g.instanceCount = list.length; g.setIndex(index);
  for (const [name, list] of Object.entries({ corner, dir, kind })) g.setAttribute(name, new BufferAttribute(new Float32Array(list), 2));
  for (const name of ["place", "pose", "back", "tint"]) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list.length * 4), 4));
  g.setAttribute("cell", new InstancedBufferAttribute(new Float32Array(list.flatMap(({ s, l, r, c }) => [l, s, c, r])), 4)); g.setAttribute("number", new InstancedBufferAttribute(new Float32Array(list.map(({ i }) => i)), 1));
  const m = new Mesh(g, new ShaderMaterial({ uniforms, vertexShader: `
    attribute vec2 corner, dir, kind; attribute vec4 place, pose, back, tint, cell; attribute float number; uniform vec2 turn;
    varying vec2 uv_; varying vec3 n_; varying float face_, number_; varying vec4 cell_, back_, tint_; varying vec2 more_;
    void main() {      // place: x y z in the stack, x of the stack · pose: flip, size, cut, y of the stack · back: how many numbers show, whose, ring, dim
      float r = .15 * pose.z, half_ = .5 - .05 * pose.z; vec2 p = corner * (half_ - r) + dir * r; vec3 q = vec3(p.x, kind.x * .035, p.y) * pose.y, n = kind.y < .5 ? vec3(0, 1, 0) : kind.y < 1.5 ? vec3(0, -1, 0) : vec3(dir.x, 0, dir.y);
      float c = cos(pose.x), s = sin(pose.x); q.yz = vec2(c * q.y - s * q.z, s * q.y + c * q.z); n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z); q += place.xyz;
      q.xz = vec2(turn.x * q.x + turn.y * q.z, turn.x * q.z - turn.y * q.x); n.xz = vec2(turn.x * n.x + turn.y * n.z, turn.x * n.z - turn.y * n.x); q.xy += vec2(place.w, pose.w);
      uv_ = p + .5; n_ = n; face_ = kind.y; number_ = number; cell_ = cell; back_ = back; tint_ = tint; more_ = vec2(half_, r); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.);
    }`, fragmentShader: `${INK}
    uniform sampler2D sheets, codes; uniform vec3 sea, paper, mark;
    varying vec2 uv_; varying vec3 n_; varying float face_, number_; varying vec4 cell_, back_, tint_; varying vec2 more_;
    float code(vec2 p, float which) { float i = floor(number_ + .5); return texture2D(codes, (vec2(mod(i, 25.) * 16. + which * 4., floor(i / 25.) * 4.) + p) / vec2(400., 96.)).r; }
    void main() {
      vec2 p = abs(uv_ - .5), e = max(p - (more_.x - more_.y), 0.), q = (uv_ - .12) / .19, w = fwidth(q); float edge = more_.y > 0. ? more_.y - length(e) : more_.x - max(p.x, p.y);      // how far from the edge of the card
      if (min(e.x, e.y) <= 0. && more_.y > 0.) edge = more_.x - max(p.x, p.y);
      vec3 c = paper;
      if (face_ < .5) { vec2 at = (cell_.xy + (cell_.zw + clamp(uv_, .012, .988)) / 5.) / vec2(6., 4.); c = texture2D(sheets, vec2(at.x, 1. - at.y)).rgb; }
      else if (face_ < 1.5) {      // the back: sixteen numbers of the latent, 4 × 4
        vec2 b = smoothstep(-w, w, q) * smoothstep(-w, w, 4. - q); vec3 sum = vec3(0.); float k = back_.y;
        for (int j = 0; j < 4; j++) { vec2 at = look(j, q, w, 4.); float late = fract(sin(dot(at, vec2(12.9, 78.2))) * 43758.5); sum += mix(paper, ink(mix(code(at, floor(k)), code(at, min(3., floor(k) + 1.)), smoothstep(late * .5, late * .5 + .5, fract(k)))), smoothstep(late * .6, late * .6 + .4, back_.x)) / 4.; }      // they come one after the other
        c = mix(paper, sum, b.x * b.y);
      } else c = mix(paper, sea, .25);
      c = mix(c, tint_.rgb, tint_.a); c = mix(c, mark, back_.z * (face_ > 1.5 ? 1. : 1. - smoothstep(.055, .075, edge)));
      c *= .93 + .1 * dot(normalize(n_), normalize(vec3(-.45, .8, .5))); c = mix(c, sea, back_.w); gl_FragColor = vec4(c, 1.);
    }` })); m.frustumCulled = false; return m;
}

/* ---------- the weights: 96 of the 768 filters of the layer that projects a patch into a token ---------- */
const TILES = 96;
function weave(uniforms) {
  const g = new InstancedBufferGeometry(), p = new PlaneGeometry(1, 1); g.setIndex(p.index); g.setAttribute("position", p.attributes.position); g.instanceCount = TILES;
  for (const name of ["seat", "now"]) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(TILES * 4), 4));
  const m = new Mesh(g, new ShaderMaterial({ uniforms, side: DoubleSide, ...OVER, depthWrite: true, vertexShader: `
    attribute vec4 seat, now; uniform vec4 hang; uniform float grid; varying vec2 uv_, tile_; varying vec4 now_;      // seat: where it hangs on the sheet, which filter · now: how far it has come, just hit, size, chosen · hang: height, cos and sin of the lean, turn
    void main() {
      vec2 p = seat.xy + position.xy * grid * now.z * (.88 + .05 * now.y + .3 * now.w); vec3 q = vec3(p, .006 * seat.x * p.x + .5 * now.y + 1.2 * now.w); float c = cos(hang.w), s = sin(hang.w);
      q.xz = vec2(c * q.x + s * q.z, c * q.z - s * q.x); q.yz = vec2(hang.y * q.y + hang.z * q.z, hang.y * q.z - hang.z * q.y); q.y += hang.x;
      uv_ = position.xy + .5; tile_ = seat.zw; now_ = now; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.);
    }`, fragmentShader: `${INK}
    uniform sampler2D weights; uniform vec3 paper; varying vec2 uv_, tile_; varying vec4 now_;
    float weight(vec2 p) { return texture2D(weights, vec2(p.x / 128., 1. - p.y / 96.)).r; }
    void main() {
      vec2 q = (vec2(uv_.x, 1. - uv_.y) - .06) / .11, w = fwidth(q), e = max(abs(uv_ - .5) - .4, 0.), b = smoothstep(-w, w, q) * smoothstep(-w, w, 8. - q); float edge = .1 - length(e), a = fwidth(uv_.x) + 1e-4; vec3 sum = vec3(0.);
      for (int j = 0; j < 4; j++) { vec2 p = tile_ * 8. + look(j, q, w, 8.); sum += ink(mix(weight(p), weight(p + vec2(0., 48.)), now_.x)) / 4.; }
      vec3 c = mix(mix(paper, pale, now_.y), sum, b.x * b.y); a = smoothstep(-a * .5, a * .5, edge); if (a < .02) discard; gl_FragColor = vec4(c * a, a);
    }` })); m.frustumCulled = false; return m;
}

/* ---------- lines between cards: what a token attends to; and sparks on their way to the weights and back ---------- */
const LINES = 1300, BITS = 26;
function lines(shared) {
  const at = [], index = []; for (let k = 0; k <= BITS; k++) at.push(k / BITS, -1, k / BITS, 1); for (let k = 0; k < BITS; k++) index.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
  const g = new InstancedBufferGeometry(); g.setIndex(index); g.setAttribute("at", new BufferAttribute(new Float32Array(at), 2)); for (const name of ["from", "to"]) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(LINES * 4), 4));
  const m = new Mesh(g, new ShaderMaterial({ uniforms: shared, ...OVER, depthTest: false, side: DoubleSide, vertexShader: `
    attribute vec2 at; attribute vec4 from, to; uniform vec2 view; uniform float dpr; varying float t_, side_, head_, show_, spark_;      // from: x y z, how far it has grown · to: x y z, strength; below zero it is a spark: only the tip is seen, on its way
    vec3 bow(float t) { vec3 m = mix(from.xyz, to.xyz, .5); m.y += .5 + min(3.6, .3 * distance(from.xyz, to.xyz)); m.z += 4. * step(to.w, 0.); return mix(mix(from.xyz, m, t), mix(m, to.xyz, t), t); }
    void main() {
      spark_ = step(to.w, 0.); show_ = abs(to.w); t_ = at.x; float t = spark_ > .5 ? clamp(from.w - .16 + .16 * at.x, 0., 1.) : at.x;
      vec4 a = projectionMatrix * viewMatrix * vec4(bow(t), 1.), b = projectionMatrix * viewMatrix * vec4(bow(t + .01), 1.); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * view); float w = (spark_ > .5 ? 7. : 1. + 1.7 * show_) * dpr;
      a.xy += vec2(-d.y, d.x) * at.y * w / view * 2. * a.w; side_ = at.y; head_ = from.w; gl_Position = a;
    }`, fragmentShader: `
    uniform vec3 mark, pale; varying float t_, side_, head_, show_, spark_;
    void main() { float end = max(0., t_ - .8) / .2, a = show_ * (spark_ > .5 ? t_ * t_ * (1. - smoothstep(.1, 1., abs(side_) / max(.02, t_ * sqrt(max(0., 1. - end * end))))) : (1. - smoothstep(.35, 1., abs(side_))) * (1. - smoothstep(head_ - .02, head_, t_)) * (.62 + .38 * smoothstep(head_ - .35, head_, t_)));      // a spark is a soft drop with a tail
      gl_FragColor = vec4(mix(mark, pale, spark_ * .65) * a, a); }` }));
  m.frustumCulled = false; m.renderOrder = 3; return m;
}

/* ---------- the city below: blank at first, painted by the satellites, in the end the map ---------- */
const FLY = [      // who flies over it: when, which way over the ground (x: east, y: south), how far to its left of the middle, how high, and how it is tilted (Sentinel-1 looks to its right)
  { name: "Landsat 8, 9", at: 0, way: [-.26, .966], aside: -20, high: 36, roll: 0 }, { name: "Sentinel-1", at: 2.2, way: [-.26, -.966], aside: 6, high: 34, roll: -.25 }, { name: "Sentinel-2", at: 3.7, way: [-.26, .966], aside: 26, high: 40, roll: 0 } ];
const PASS = 4.6, FAR = 185;      // one pass in seconds, and half its length in squares
const flown = (t, at) => { const x = clamp((t - at) / PASS) * 2 - 1; return x - .1 * Math.sin(Math.PI * x); };      // -1 → 1, a little slower over the city
const PAINT = `
  uniform sampler2D ground, scans, rough; uniform vec3 front; uniform vec2 way[3];
  vec3 ramp(float v, vec3 a, vec3 b, vec3 c) { return v < .5 ? mix(a, b, v * 2.) : mix(b, c, v * 2. - 1.); }
  float panel(float k, vec2 at) { vec2 p = clamp(at / 128., .003, .997); return texture2D(scans, vec2((p.x + k) / 3., 1. - p.y)).r; }
  vec4 seen(int k, vec2 at) {      // what a satellite sees there: heat, radar, colors. Landsat's picture ends in the southwest; there it fades out
    if (k == 2) return vec4(texture2D(ground, vec2(at.x, 128. - at.y) / 128.).rgb, 1.); float v = panel(float(k), at);
    return k == 1 ? vec4(ramp(v, vec3(.11, .2, .22), vec3(.482, .58, .592), vec3(.945, .945, .925)), 1.) : vec4(ramp(v, vec3(.38, .25, .19), vec3(.77, .5, .3), vec3(.96, .872, .72)), smoothstep(1., 22., 111.8 + .277 * at.x - at.y));
  }
  float come(int k, vec2 tile) { vec4 n = texelFetch(rough, ivec2(tile), 0); return (front[k] - dot(tile * 2. - 63., way[k]) - 34. * (n[k] - .5) - 9. * n.a) / 34.; }      // 0: a square leaves the satellite, 1: it has settled. The edge follows smooth noise, and every square has its own small delay`;

function plate(shared) {
  const g = new InstancedBufferGeometry(), p = new PlaneGeometry(128, 128).rotateX(-Math.PI / 2); g.setIndex(p.index); for (const n of ["position", "uv"]) g.setAttribute(n, p.attributes[n]); g.setAttribute("layer", new InstancedBufferAttribute(new Float32Array([0, 1, 2]), 1)); g.instanceCount = 3;
  const m = new Mesh(g, new ShaderMaterial({ uniforms: shared, ...OVER, vertexShader: `
    attribute float layer; uniform vec3 rise; varying vec2 at; varying float layer_; void main() { at = vec2(uv.x, 1. - uv.y) * 128.; layer_ = layer; int k = int(layer + .5); gl_Position = k < 2 && rise.z <= 0. ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(position + vec3(0., rise[k], 0.), 1.); }`, fragmentShader: `${PAINT}
    uniform sampler2D city; uniform float photo, reach, grow, mapped, here, show[8]; uniform vec3 mark, veil, rim, shore, tide, foot[3]; varying vec2 at; varying float layer_;      // at: in squares, from the upper left corner
    void main() {
      vec2 q = abs(at - 64.) - 60., tile = floor(at / 2.), cell = floor(at); float edge = length(max(q, 0.)) - 4., w = fwidth(at.x) + fwidth(at.y), inside = 1. - smoothstep(-w * .5, w * .5, edge), away = distance(cell, vec2(43., 70.)); int k = int(layer_ + .5); vec4 o = vec4(0.);
      if (photo > 0.) {
        if (k < 2) { o = seen(k, at); o.rgb *= o.a; }
        else {
          vec3 c = mix(tide, shore, panel(2., at)); float shade = 0.;
          for (int j = 0; j < 3; j++) { float p = come(j, tile); if (p >= 1.) { vec4 s = seen(j, at); c = mix(c, s.rgb, s.a); } else if (p > 0.) shade += .1 * sin(p * 3.14); vec2 d = at - foot[j].xy; shade += foot[j].z * exp(-dot(d, d) / 150.); }
          o = vec4(c * (1. - shade), 1.);
        }
        o *= photo * smoothstep(0., 1., (reach - away) / (1.5 + reach * .3) - texelFetch(rough, ivec2(tile), 0).a * .5);      // before the patches are cut, the city draws back to our piece
      }
      if (k == 2) {
        float near = clamp((grow - away) / 7., 0., 1.); near = near * near * (3. - 2. * near); vec2 f = abs(fract(at) - .5); float gap = mix(.45, .5, smoothstep(.02, .16, w)) * near, m = near * (1. - smoothstep(gap - w * .25, gap + w * .25 * step(.499, gap) + .001, max(f.x, f.y)));
        if (gap > .499) m = 1.; vec4 kind = texture2D(city, (cell + .5) / 128.); o = mix(o, vec4(mix(veil, kind.rgb, show[int(kind.a * 255. + .5)]), 1.), m * mapped);
        vec2 b = abs(at - vec2(43.5, 70.5)); float ring = abs(max(b.x, b.y) - 4.2) - .35; o = mix(o, vec4(mark, 1.), here * (1. - smoothstep(-w * .3, w * .7, ring))); o.rgb = max(o.rgb, rim * mapped * near * (1. - smoothstep(0., w, abs(edge + w * .5))));      // the rim: at night the water has the color of the page
      }
      gl_FragColor = o * inside;
    }` })); m.renderOrder = -2; m.frustumCulled = false; return m;
}
function falling(shared) {      // the squares on their way from the satellite down to the city, 160 m wide, once for each satellite
  const spot = [], index = []; for (let r = 0; r < 64; r++) for (let c = 0; c < 64; c++) { const n = spot.length / 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) spot.push(c, r, x, y); index.push(n, n + 2, n + 1, n, n + 3, n + 2); }
  const g = new InstancedBufferGeometry(); g.setIndex(index); g.setAttribute("spot", new BufferAttribute(new Float32Array(spot), 4)); g.setAttribute("layer", new InstancedBufferAttribute(new Float32Array([0, 1, 2]), 1)); g.instanceCount = 3;
  const m = new Mesh(g, new ShaderMaterial({ uniforms: shared, ...OVER, side: DoubleSide, vertexShader: `${PAINT}
    attribute vec4 spot; attribute float layer; varying vec2 at; varying float p_, layer_;
    void main() {
      int k = int(layer + .5); float p = come(k, spot.xy), u = 1. - p; layer_ = layer; p_ = p; at = vec2(0.); if (p <= 0. || p >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      vec2 m = spot.xy * 2. + 1. + spot.zw * mix(.25, 1., smoothstep(0., .75, p)); at = m; m += way[k] * 9. * u * u - 64.; gl_Position = projectionMatrix * modelViewMatrix * vec4(m.x, 11. * u * u * (1. + .4 * u), m.y, 1.);
    }`, fragmentShader: `${PAINT}
    varying vec2 at; varying float p_, layer_;
    void main() { vec2 q = abs(at - 64.) - 60.; vec4 s = seen(int(layer_ + .5), at); float a = s.a * smoothstep(0., .55, p_) * step(length(max(q, 0.)), 4.); gl_FragColor = vec4(mix(s.rgb, vec3(1.), .22 * (1. - p_)) * a, a); }` })); m.frustumCulled = false; m.renderOrder = -1.5; return m;
}
function noise() {      // four kinds of chance for each of the 64 × 64 falling squares: three smooth hills for the edges of the three pictures, one delay
  const data = new Uint8Array(64 * 64 * 4), hill = (x, y, size, k) => { x /= size; y /= size; const [i, j] = [Math.floor(x), Math.floor(y)], [f, g] = [soft(x - i), soft(y - j)], v = (a, b) => chance(a * 57 + b, k); return mix(mix(v(i, j), v(i + 1, j), f), mix(v(i, j + 1), v(i + 1, j + 1), f), g); };
  for (let r = 0; r < 64; r++) for (let c = 0; c < 64; c++) for (let k = 0; k < 4; k++) data[(r * 64 + c) * 4 + k] = 255 * (k > 2 ? chance(r * 64 + c, 9) : .6 * hill(c + 7, r + 3, 19, 20 + k) + .28 * hill(c, r, 8, 30 + k) + .12 * hill(c, r, 3.7, 40 + k));
  const t = new DataTexture(data, 64, 64); t.needsUpdate = true; return t;
}
function shadow(shared) {      // a soft shadow under each stack
  const g = new InstancedBufferGeometry(), p = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.setIndex(p.index); g.setAttribute("position", p.attributes.position); g.setAttribute("foot", new InstancedBufferAttribute(new Float32Array(16), 4)); g.instanceCount = 4;
  const m = new Mesh(g, new ShaderMaterial({ uniforms: shared, ...OVER, vertexShader: `
    attribute vec4 foot; uniform vec2 turn; varying vec2 p_; varying float a_; void main() { vec2 p = position.xz * 12.; p_ = p; a_ = foot.w; vec3 q = vec3(turn.x * p.x + turn.y * p.y + foot.x, foot.y, turn.x * p.y - turn.y * p.x); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`, fragmentShader: `
    uniform vec3 deep; varying vec2 p_; varying float a_; void main() { float d = length(max(abs(p_) - 1.7, 0.)), a = a_ * exp(-d * d * .55); gl_FragColor = vec4(deep * a * .5, a); }` })); m.frustumCulled = false; m.renderOrder = -1; return m;
}

/* ---------- the film ---------- */
export function film({ lesson, sheets, ground, scans, weights }) {
  const picture = (image) => { const t = new Texture(image); t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }, plain = (t) => { t.minFilter = t.magFilter = LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const map = new DataTexture(Uint8Array.from([...lesson.city].flatMap((g) => [...GROUND[g], +g])), 128, 128); map.minFilter = map.magFilter = NearestFilter; map.needsUpdate = true;
  const packed = bytes(lesson.codes), codes = new Uint8Array(400 * 96); for (let i = 0; i < N; i++) for (let k = 0; k < 64; k++) codes[(Math.floor(i / 25) * 4 + Math.floor(k % 16 / 4)) * 400 + i % 25 * 16 + Math.floor(k / 16) * 4 + k % 4] = (k % 2 ? packed[i * 32 + (k >> 1)] & 15 : packed[i * 32 + (k >> 1)] >> 4) * 17;      // two numbers in a byte → a small picture of 4 × 4 cells for each list
  const shared = { turn: { value: new Vector2(1, 0) }, view: { value: new Vector2(1, 1) }, dpr: { value: 1 }, sheets: { value: picture(sheets) }, codes: { value: plain(new DataTexture(codes, 400, 96, RedFormat)) }, weights: { value: plain(new Texture(weights)) }, ground: { value: picture(ground) }, scans: { value: picture(scans) }, city: { value: map }, rough: { value: noise() },
    front: { value: new Vector3() }, way: { value: FLY.map((f) => new Vector2(...f.way)) }, foot: { value: FLY.map(() => new Vector3()) }, rise: { value: new Vector3() }, photo: { value: 1 }, reach: { value: 0 }, grow: { value: 0 }, mapped: { value: 1 }, here: { value: 0 }, show: { value: Array(8).fill(1) }, hang: { value: { x: 0, y: 1, z: 0, w: 0 } }, grid: { value: 1 } }, tone = (name, light, dark) => { shared[name] = { value: new Vector3(), light, dark }; };
  tone("sea", "#b7d0cd", "#1f4147"); tone("paper", "#f5efeb", "#d9d5cd"); tone("mark", "#b4541f", "#ffd9a0"); tone("veil", "#7a9a9a", "#68868a"); tone("rim", "#000000", "#7fa3a5"); tone("shore", "#d2dfda", "#335a60"); tone("tide", "#a8c5c2", "#193940");
  tone("deep", "#123b42", "#0d2c33"); tone("mid", "#5f9a95", "#5f9a95"); tone("cream", "#f1e8dc", "#e6dccf"); tone("pale", "#e9a66b", "#f0b77e"); tone("rust", "#b4541f", "#c5642c");
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 1, 900), deck = cards(shared, card), star = card[lesson.stars.guess[0]], pair = cards({ ...shared, turn: { value: new Vector2() } }, [star, star]), web = lines(shared), land = plate(shared), air = falling(shared), shade = shadow(shared), loom = weave(shared), sun = new DirectionalLight("#fff1dc", 2), fleet = {}; sun.position.set(-7, 11, 9); land.add(air); scene.add(land, shade, deck, pair, web, loom, sun);
  const { place, pose, back, tint } = deck.geometry.attributes, { from, to } = web.geometry.attributes, { seat, now } = loom.geometry.attributes, state = card.map(() => ({ p: new Vector3(), size: 0, face: 0 })), seen = lesson.mask, looks = new Uint16Array(bytes(lesson.links).buffer), force = bytes(lesson.force), EACH = 6;
  const stars = lesson.stars, first = [...lesson.first].map(Number), after = [...lesson.after].map(Number), masked = card.filter(({ i }) => seen[i] === "2"), visible = card.filter(({ i }) => seen[i] === "0"), hue = card.map(({ r, c }) => GROUND[lesson.city[(CELL[1] - 2 + r) * 128 + CELL[0] - 2 + c]].map((v) => v / 255));
  const spot = [];      // for each kind of ground: the cell of the map that was pointed at last
  let dark, moment, shot = {}, columns = 0;

  const color = (night) => { if (night === dark) return; dark = night; for (const u of Object.values(shared)) if (u.light) { const c = parseInt((night ? u.dark : u.light).slice(1), 16); u.value.set(c >> 16, c >> 8 & 255, c & 255).divideScalar(255); } };
  const spots = (wide) => wide ? [[-11.4, 0], [-3.8, 0], [3.8, 0], [11.4, 0]] : [[-3.7, 13], [-3.7, 0], [3.7, 13], [3.7, 0]];      // where the four stacks stand: in a row, or two by two on a narrow screen, column by column, so that summer stays on top while they part

  // the sheet of weights hangs above the stacks, 16 or 8 filters in a row
  const LEAN = 18 * Math.PI / 180, hung = (wide) => { const [n, grid] = wide ? [16, 2.3] : [8, 2.1], h = TILES / n * grid; return { n, grid, w: n * grid, h, y: (wide ? 14.4 : 28.4) + h / 2 }; };
  const tile = (n, v = new Vector3(), out = 0) => { const { x: y, y: c, z: s, w: turn } = shared.hang.value, p = seat.getX(n), q = seat.getY(n), r = .006 * p * p + out, z = Math.cos(turn) * r - Math.sin(turn) * p; return v.set(Math.cos(turn) * p + Math.sin(turn) * r, c * q + s * z + y, c * z - s * q); };
  // every wrong prediction sends one spark; each filter is met by two of them (two filters by three) and changes a little each time
  const turns = Array.from({ length: TILES }, (_, n) => n).sort((a, b) => chance(a, 5) - chance(b, 5)), sparks = masked.filter(({ i }) => !first[i]).sort((a, b) => a.v - b.v).map(({ i }, k) => { const again = Math.floor(k / TILES); return { i, n: turns[k % TILES], at: TRAIN + 2.8 + (again ? 1.9 : 0) + (again > 1 ? 1 : 3.3 * (k % TILES + chance(k, 6)) / TILES) }; });
  const leaves = []; for (const { i, at } of sparks) leaves[i] = at - 1.7;
  const meets = turns.map((_, n) => sparks.filter((s) => s.n === n).map((s) => s.at)), FLIGHT = 1.7;

  // the camera: [time, what is in the middle, how high, width and height to show, pitch, turn]
  const path = (wide) => { const all = wide ? [33.5, 14.8] : [17, 28], mid = wide ? 5.1 : 11.4, city = wide ? [3, 188, 122, 27] : [6, 188, 104, 33], { y, w, h } = hung(wide), full = [y + h * .008, w * 1.08, h * 1.28, 18], both = wide ? [17.4, 40, 27, 21] : [34.8, 24, 47, 21];      // both: the sheet and the upper half of the stacks
    return [
    [0, 1, ...city, -58], [7.1, 1, ...city, -50], [11, 0, 3.2, 14, 11, 28, -31], [MASK - .2, 0, mid - 1.2, ...all, 28, -34], [MASK + 4, 0, mid, ...all, 28, -28], [DECODE, 0, mid, ...all, 28, -38], [TRAIN + .1, 0, mid, ...all, 28, -31],
    [TRAIN + 2.2, 0, ...both, -29], [TRAIN + 4.2, 0, ...full, -27], [BACK - .4, 0, ...full, -27], [BACK + 1.4, 0, ...both, -28], [BACK + 3.5, 0, mid, ...all, 28, -29],
    [EMBED, 0, mid, ...all, 28, -28], [EMBED + 3.4, 0, mid, ...all, 28, -26], [EMBED + 6, 0, 0, 9, 7.5, 40, -20], [EMBED + 7, 0, 0, 9, 7.5, 42, -18], [EMBED + 12, 1, -6, 150, 146, 62, 0], [EMBED + 14.4, 1, -6, 150, 146, 62, 0], [SECONDS, 1, ...city, -58]]; };
  function look(t, { width, height, yaw = 0, pitch = 0 }) {
    const aspect = width / height, wide = aspect > 1.25, keys = path(wide), next = keys.findIndex((k) => k[0] > t), n = next < 1 ? keys.length - 1 : next, [a, b] = [keys[n - 1], keys[n]], k = part(t, a[0], b[0]), half = Math.tan(camera.fov * Math.PI / 360);
    const far = ([, , , w, h]) => Math.max(h / 2, w / 2 / aspect) / half, d = far(a) * (far(b) / far(a)) ** k, go = far(a) === far(b) ? k : (d - far(a)) / (far(b) - far(a)), city = mix(a[1], b[1], a[1] === b[1] ? k : go);      // zooming towards a point, that point must not swerve
    const spin = (mix(a[6], b[6], k)) * Math.PI / 180 + yaw, dip = clamp(mix(a[5], b[5], k) * Math.PI / 180 + pitch, .1, 1.5), [c, s] = [Math.cos(spin), Math.sin(spin)], x = city * (c * CITY[0] + s * CITY[1]), z = city * (c * CITY[1] - s * CITY[0]), y = mix(a[2], b[2], go);
    shared.turn.value.set(c, s); land.rotation.y = spin; land.position.set(c * CITY[0] + s * CITY[1], -.06, c * CITY[1] - s * CITY[0]); camera.aspect = aspect; camera.near = Math.max(1, d * .3); camera.far = d * 3; camera.position.set(x, y + d * Math.sin(dip), z + d * Math.cos(dip)); camera.lookAt(x, y, z); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    return { wide, spin, c, s, d, dip, y, z, x, yaw, sight: d * half };      // sight: half of the height that is in the picture
  }

  const world = (i, v = new Vector3()) => { const { p, x, y } = state[i], { c, s } = shot; return v.set(c * p.x + s * p.z + x, p.y + y, c * p.z - s * p.x); };
  function draw(t, view) {      // view: { width, height, dpr, dark, yaw, pitch, chosen, ease }
    moment = t = clamp(t, 0, SECONDS); color(!!view.dark); shot = look(t, view); const where = spots(shot.wide), { width, height, dpr = 1 } = view; shared.view.value.set(width * dpr, height * dpr); shared.dpr.value = dpr;
    const apart = part(t, 8.6, 10.3), spread = bump(t, MASK - 2.4, MASK - .1, EMBED + 3.2, EMBED + 5.6), floor = mix(mix(1.15, 1.9, part(t, MASK, MASK + 3)), .02, part(t, EMBED + 3, EMBED + 5.4)), web_ = [];
    const lift = bump(t, LOSS + .2, LOSS + 1.5, LOSS + 6.2, LOSS + 7.4) + bump(t, BACK + 2.9, BACK + 4, BACK + 5.5, BACK + 6.4), beside = bump(t, LOSS + 1.6, LOSS + 2.5, LOSS + 5.2, LOSS + 6) + bump(t, BACK + 3.6, BACK + 4.3, BACK + 4.9, BACK + 5.5);      // the prediction we look at closely, and its target beside it

    const pale = shared.pale.value; for (const o of card) {
      const { i, s, l, r, c, u, v } = o, q = state[i], kind = seen[i], cut = part(t, MASK + .2 + .09 * (r + c) + .1 * s, MASK + 1.6 + .09 * (r + c) + .1 * s);
      let size = s === 2 ? part(t, 7.1, 7.6) : t > 10.9 ? 1 : 0, flip = 0, up = Math.sin(Math.PI * cut) * .25, code = 0, which = 0, ring = 0, dim = .42 * lift, warm = 0;
      const h = MASK + 3.4 + u * 4, home = EMBED + .2 + u * .6;      // when it is masked or ignored, and when it comes back
      if (kind === "1") { const g = bump(t, h, h + .9, home, home + .9); size *= 1 - g; up -= g * .5; }
      if (kind === "2") {
        const n = stars.guess.indexOf(i), then = DECODE + (n < 0 ? 4 + v * 2.6 : [1.2, 2.9, 3.9][n]), learns = BACK + 1.4 + u * 1.2; code = part(t, then, then + .8); which = part(t, learns, learns + .7);
        const early = first[i] ? bump(t, LOSS + 6.6, LOSS + 7.4, TRAIN + 1, TRAIN + 1.7) : 0, late = after[i] ? (i === star.i ? part(t, BACK + 4, BACK + 4.4) : part(t, BACK + 4.5 + v * 1.4, BACK + 5 + v * 1.4)) : 0, open = part(t, home, home + .9), wrong = Math.max(first[i] ? 0 : bump(t, LOSS + 6.4, LOSS + 7.4, BACK + 1, BACK + 1.8), after[i] ? 0 : bump(t, BACK + 5.4, BACK + 6.4, EMBED, EMBED + .6));      // right before training, right after it; wrong before or after
        flip = part(t, h, h + 1) - open; up += Math.sin(Math.PI * part(t, h, h + 1)) * .5 + Math.sin(Math.PI * open) * .6 + Math.sin(Math.PI * part(t, learns - .1, learns + .7)) * .4 + Math.sin(Math.PI * late) * .3; ring = Math.max(early, late * (1 - part(t, EMBED, EMBED + .5)));
        warm = leaves[i] ? bump(t, leaves[i] - .5, leaves[i] - .1, leaves[i], leaves[i] + .7) : 0; up += .5 * warm; dim = Math.max(dim, .4 * wrong * (1 - warm)); q.verdict = ring > .5 ? "predicted right" : wrong > .5 ? "predicted wrong" : "masked";
      }
      const told = part(t, EMBED + 2.1 + v * .6, EMBED + 3 + v * .6); if (told) { flip = told; code = 1; which = 2; }      // at the end every patch shows its embedding
      const done = part(t, EMBED + 5, EMBED + 6.2), top = s === 3 && l === 1; if (!top) size *= 1 - part(t, EMBED + 5, EMBED + 5.7); size *= 1 - part(t, EMBED + 8.5, EMBED + 9.5);
      q.p.set(c - 2, LEVEL[l] * mix(.01, floor, apart) + up - (s === 2 ? 0 : .02 * (s + 1) * mix(.15, 1, part(t, 10.9, 11.6))) * (1 - spread), r - 2); q.x = where[s][0] * spread; q.y = where[s][1] * spread; q.size = size; q.flip = flip;
      place.setXYZW(i, q.p.x, q.p.y, q.p.z, q.x); pose.setXYZW(i, flip * Math.PI, i === star.i && lift > 0 ? 0 : size, cut, q.y); back.setXYZW(i, code, which, ring, dim); if (warm > 0) tint.setXYZW(i, pale.x, pale.y, pale.z, .7 * warm); else tint.setXYZW(i, ...hue[i], top ? done : done * .6);
    }

    // the pair in front: the prediction and its target, turned towards us. Only a right prediction gets a frame
    if (pair.visible = lift > 0) {
      const g = pair.geometry.attributes, a = world(star.i), big = mix(1, shot.wide ? 2.5 : 2.9, lift), f = .4 * shot.d, b = new Vector3(shot.x, shot.y + f * Math.sin(shot.dip) + (shot.wide ? 1 : .5), shot.z + f * Math.cos(shot.dip)), side = beside * big * .56, q = state[star.i], lean = lift * (Math.PI / 2 - shot.dip) * .9, turn = shot.spin * (1 - lift), real = t > TRAIN ? 1 : bump(t, LOSS + 2.7, LOSS + 3.5, LOSS + 4.8, LOSS + 5.5);
      pair.position.copy(a.lerp(b, lift)); pair.position.y += Math.sin(Math.PI * lift) * 1.5; pair.material.uniforms.turn.value.set(Math.cos(turn), Math.sin(turn));
      [[side, q.flip, back.getY(star.i), back.getZ(star.i)], [-side, real, 3, 0]].forEach(([x, flip, which, ring], n) => { g.place.setXYZW(n, x, n ? -.08 * big * (1 - beside) : 0, 0, 0); g.pose.setXYZW(n, flip * Math.PI + lean, n && !beside ? 0 : big, 1, 0); g.back.setXYZW(n, 1, which, ring, 0); });
      for (const k of ["place", "pose", "back"]) g[k].needsUpdate = true;
    }

    // lines: a few tokens one by one, then all of them
    const link = (i, grown, power, only = EACH) => { for (let k = 0; k < only && web_.length < LINES; k++) { const j = looks[i * EACH + k]; if (state[j].size > .5 && state[i].size > .5) web_.push([i, j, grown, power * (.45 + .55 * force[i * EACH + k] / 255)]); } };
    const glow = (i, v) => { if (v > back.getZ(i)) back.setZ(i, v); };
    const chosen = state[view.chosen] ? view.chosen : undefined;      // a patch, not a color of the map or a filter
    if (chosen !== undefined && state[chosen].size > .5 && t > MASK + 9 && t < EMBED - .5) { link(chosen, 1, 1); if (t < LOSS) glow(chosen, 1); }      // from Loss on a frame means "right"
    else {
      stars.read.forEach((i, n) => { const a = ENCODE + .4 + n * 1.75, on = bump(t, a, a + .3, a + 1.7, a + 2.1); if (on > .01) { link(i, part(t, a + .1, a + 1.1), on); glow(i, on); } });
      const all = bump(t, ENCODE + 8.7, ENCODE + 9.7, ENCODE + 10.7, ENCODE + 11.6); if (all > .01) for (const { i, u } of visible) link(i, part(t, ENCODE + 8.7 + u, ENCODE + 9.7 + u), all * .28, 3);
      stars.guess.forEach((i, n) => { const a = DECODE + [.2, 2.2, 3.2][n], on = bump(t, a, a + .3, a + (n ? 1.2 : 2), a + (n ? 1.7 : 2.5)); if (on > .01) { link(i, part(t, a, a + (n ? .8 : 1.1)), on); glow(i, on); } });
      if (t > DECODE + 3 && t < LOSS + .5) for (const { i, v } of masked) { const a = DECODE + 3.5 + v * 2.6, on = bump(t, a, a + .3, a + .7, a + 1.1); if (on > .01) link(i, part(t, a, a + .6), on * .5, 3); }
    }

    // training: every wrong prediction travels up to one of the filters and changes it a little; then the new predictions come down
    const { n: across, grid, h: tall, y: high } = hung(shot.wide), hang = shared.hang.value; loom.visible = t > TRAIN && t < BACK + 4; shared.grid.value = grid; hang.x = high; hang.y = Math.cos(LEAN); hang.z = Math.sin(LEAN); hang.w = mix(-.12, .12, part(t, TRAIN, BACK + 3)) + 1.1 * Math.sin(shot.yaw / 2);
    if (loom.visible) {
      if (columns !== across) { columns = across; for (let n = 0; n < TILES; n++) seat.setXYZW(n, (n % across - across / 2 + .5) * grid, tall / 2 - (Math.floor(n / across) + .5) * grid, n % 16, Math.floor(n / 16)); seat.needsUpdate = true; }
      for (let n = 0; n < TILES; n++) {
        const u = chance(n, 12), far = meets[n].reduce((k, at, j) => k + (j < 2 ? [.4, .6][j] : 0) * part(t, at, at + 1.5), 0), hit = Math.max(...meets[n].map((at) => bump(t, at - .15, at + .1, at + .15, at + .9))), size = part(t, TRAIN + .4 + u * .9, TRAIN + 1.1 + u * .9) * (1 - part(t, BACK + 2.6, BACK + 3.6));
        now.setXYZW(n, far, hit, size, view.chosen === N + 8 + n ? 1 : 0);
      }
      now.needsUpdate = true;
      for (const { i, n, at } of sparks) { const k = (t - at) / FLIGHT + 1; if (k > 0 && k < 1.16) web_.push([i, N + n, k > 1 ? k : 1 - (1 - k) ** 2, -.8 * bump(k, 0, .12, 1, 1.16)]); }
      for (const { i, u } of masked) { const k = (t - BACK - .2 - u * 1.2) / 1.3; if (k > 0 && k < 1.16) web_.push([N + turns[i % TILES], i, k > 1 ? k : soft(k), -.75 * bump(k, 0, .2, 1, 1.16)]); }
    }
    const a = new Vector3(), b = new Vector3(), own = chosen !== undefined ? seen[chosen] === "2" : t > DECODE, stop = (i, v) => { if (i < N) { world(i, v); v.y += .06; } else tile(i - N, v); };
    web_.forEach(([i, j, grown, power], n) => { stop(i, a); stop(j, b); const [p, q] = own && power > 0 ? [b, a] : [a, b]; from.setXYZW(n, p.x, p.y, p.z, grown); to.setXYZW(n, q.x, q.y, q.z, power); }); web.geometry.instanceCount = web_.length; web.visible = web_.length > 0;
    for (const x of [place, pose, back, tint, from, to]) x.needsUpdate = true;

    // the city: blank, painted, drawn back to our piece; at the end the map, and blank again
    const early = t < MASK, end = part(t, END, END + 2), sight = shot.sight / Math.sin(shot.dip); shared.photo.value = early ? 1 - part(t, 11.1, 11.6) : end; shared.mapped.value = 1 - end; shared.rise.value.set(0, ...[2, 5].map((k) => early ? k * 1.15 * apart : 0));
    shared.reach.value = early ? 1.4 * clamp((11.4 - t) / 3.4) * shot.sight * clamp(camera.aspect, 1.5, 2.7) + 300 * (1 - part(t, 7, 8.6)) : 400;
    shared.grow.value = t < EMBED + 6.4 ? 0 : mix(Math.max(6, .8 * sight) * part(t, EMBED + 6.4, EMBED + 7.4), 130, part(t, EMBED + 10, EMBED + 12.6)); shared.here.value = Math.max(bump(t, 6.6, 7.4, 9, 9.8), bump(t, EMBED + 10.8, EMBED + 11.6, EMBED + 14.2, EMBED + 15)); land.visible = shared.photo.value > .004 || shared.grow.value > 0;
    const pick = view.chosen >= N && view.chosen < N + 8 && shared.mapped.value > .5 ? view.chosen - N : -1, show = shared.show.value; shot.busy = false; show.forEach((v, g) => { const gap = (pick < 0 || g === pick ? 1 : .15) - v; shot.busy ||= Math.abs(gap) > .01; show[g] = Math.abs(gap) > .01 ? v + gap * (view.ease ?? 1) : v + gap; });      // one kind of ground stands out
    const foot = shade.geometry.attributes.foot; where.forEach(([x, y], s) => foot.setXYZW(s, x * spread, y * spread - .5, 0, (s === 2 ? part(t, 9.9, 11.3) : spread) * .28 * (1 - part(t, EMBED + 5, EMBED + 6.5)))); foot.needsUpdate = true;

    // the satellites: each on its own arc, and what it sees settles behind it
    const fronts = FLY.map(({ at }) => early ? FAR * flown(t, at) : -999); shared.front.value.set(...fronts); air.visible = early && t < 9;
    FLY.forEach(({ name, at, way: [x, y], aside, high, roll }, k) => {
      const far = Math.abs(t - at - PASS / 2) / PASS * 2, on = early && far < 1, g = on ? fronts[k] / FAR : 0, a = [CITY[0] + x * FAR * g + y * aside, CITY[1] + y * FAR * g - x * aside]; shared.foot.value[k].set(a[0] + 43.5, a[1] + 70.5, on ? .2 * (1 - g * g) : 0);
      const { craft, meshes } = fleet[name] ?? {}; if (!craft || !(craft.visible = on)) return; const { c, s } = shot, dx = c * x + s * y, dz = c * y - s * x, clear = part(1 - far, 0, .16);
      craft.position.set(c * a[0] + s * a[1], high - 24 * g * g, c * a[1] - s * a[0]); craft.rotation.set(roll + .14 * Math.sin(2.2 * g + k), Math.atan2(-dz, dx), Math.atan(-48 * g / FAR), "YZX"); for (const { material } of meshes) { material.opacity = clear; if (material.envMap) material.envMapIntensity = dark ? 1 : .6; }      // the nose follows the path; it comes and goes softly. On dark ground the solar panels catch more of the sky, or they would be lost
    });
    return shot;
  }

  const cell = (x, y) => {      // the kind of ground at a point of the finished map
    const v = new Vector3(x * 2 - 1, 1 - y * 2, .5).unproject(camera).sub(camera.position), k = (land.position.y - camera.position.y) / v.y; if (k < 0) return; v.multiplyScalar(k).add(camera.position).sub(land.position);
    const { c, s } = shot, col = Math.floor(c * v.x - s * v.z + 64), row = Math.floor(s * v.x + c * v.z + 64); if (Math.min(col, row) < 0 || Math.max(col, row) > 127 || shared.mapped.value < .5 || Math.hypot(col - CELL[0], row - CELL[1]) > shared.grow.value - 4) return;
    const g = +lesson.city[row * 128 + col]; spot[g] = [col, row]; return N + g;
  };
  const middle = (g) => {      // the cell with the most of its own kind around it
    let best = 0, found; for (let r = 4; r < 124; r++) for (let c = 4; c < 124; c++) if (+lesson.city[r * 128 + c] === g) { let n = 0; for (let k = 0; k < 81; k++) n += +lesson.city[(r + Math.floor(k / 9) - 4) * 128 + c + k % 9 - 4] === g; if (n > best) { best = n; found = [c, r]; } } return found;
  };
  const sieve = (x, y) => {      // the filter at a point of the picture
    if (!loom.visible) return; const v = new Vector3(), tall = .46 * shared.grid.value / shot.sight, wide = tall / camera.aspect;
    for (let n = 0; n < TILES; n++) if (now.getZ(n) > .5) { tile(n, v).project(camera); if (Math.abs(v.x - x * 2 + 1) < wide && Math.abs(v.y - 1 + y * 2) < tall) return N + 8 + n; }
  };
  const at = (x, y) => {      // the card at a point of the picture (0…1), or else a filter or the kind of ground
    const p = new Vector3(), v = new Vector3(), corners = [[-.45, -.45], [.45, -.45], [.45, .45], [-.45, .45]], { c, s } = shot; let best, near = Infinity;
    if (pair.visible) for (const n of [0, 1]) { const { place, pose } = pair.geometry.attributes; p.copy(pair.position); p.x += place.getX(n); const half = .5 * pose.getY(n) / (p.distanceTo(camera.position) * Math.tan(camera.fov * Math.PI / 360)); p.project(camera); if (Math.abs(p.x + 1 - 2 * x) < half / camera.aspect && Math.abs(p.y - 1 + 2 * y) < half) return; }      // the two big cards of the step Loss lie in front and have no label
    for (const { i } of card) {
      const q = state[i]; if (q.size < .5) continue; world(i, p); const depth = p.distanceTo(camera.position); if (depth >= near) continue; let inside = true, was;
      const pts = corners.map(([a, b]) => { v.set(p.x + c * a + s * b, p.y, p.z + c * b - s * a).project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; });
      for (let k = 0; k < 4 && inside; k++) { const [m, n] = [pts[k], pts[(k + 1) % 4]], side = Math.sign((n[0] - m[0]) * (y - m[1]) - (n[1] - m[1]) * (x - m[0])); if (was === undefined) was = side; else if (side !== was) inside = false; }
      if (inside) { near = depth; best = i; }
    }
    return best ?? sieve(x, y) ?? cell(x, y);
  };
  return {
    scene, camera, draw, at, card,
    where(i) {      // where a card, a kind of ground or a filter is in the picture; nowhere if it is not shown
      let v; if (i < N) { if (state[i].size < .5) return; v = world(i); } else if (i < N + 8) { if (shared.grow.value < 100 || shared.mapped.value < .5) return; const { c, s } = shot, [x, z] = (spot[i - N] ??= middle(i - N)).map((k) => k - 63.5); v = new Vector3(c * x + s * z, 0, c * z - s * x).add(land.position); }
      else { if (!loom.visible || now.getZ(i - N - 8) < .5) return; v = tile(i - N - 8, undefined, 1.2); v.y += .5 * shared.grid.value; }
      v.project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2];
    },
    tell: (i) => i >= N + 8 ? "One of 768 filters for Sentinel-2 color" : i >= N ? KINDS[i - N] : `${LAYERS[card[i].l]}, ${DATES[card[i].s]}${seen[i] === "2" && state[i].flip > .5 && moment < EMBED ? ": " + state[i].verdict : ""}`,
    light(renderer) { scene.environment = daylight(renderer); for (const { meshes } of Object.values(fleet)) for (const { material } of meshes) if (material.envMap) material.envMap = scene.environment; },
    fleet: FLY.map(({ name }) => name), examples: () => moment > EMBED + 11 ? [0, 6, 2, 3, 1, 5, 7].map((g) => N + g) : loom.visible && moment > TRAIN + 2 && moment < BACK + 1 ? [0, 1, 2, 3, 4, 5].map((k) => N + 8 + TILES / 2 + (columns >> 1) - 3 + k) : [...(moment < DECODE ? stars.read : stars.guess)].filter((i) => state[i].size > .5),
    join(made) {      // a satellite joins, worked out by satellite/model.js; can come a little later than the rest
      const craft = new Group(), body = new Group(), holder = new Group(), { pieces, meshes } = build(made, scene.environment), mid = new Vector3(), p = new Vector3(); let n = 0; for (const { geometry: { attributes: { position } } } of meshes) for (let i = 0; i < position.count; i += 5, n++) mid.add(p.fromBufferAttribute(position, i)); mid.divideScalar(n);
      body.add(...pieces); body.rotation.x = Math.PI / 2; body.position.set(-mid.x, mid.z, -mid.y); holder.add(body); holder.scale.setScalar(2.4); craft.add(holder); craft.visible = false; scene.add(craft); fleet[made.name] = { craft, meshes };
    },
  };
}
