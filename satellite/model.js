/* Sentinel-1, Sentinel-2, Sentinel-3 and Landsat 8 built from simple shapes, and the small stage that draws them with three.js. The film (model/film.js) borrows them from here.
   Sizes and places are in metres, in the axes of the official drawings: x = direction of flight, y = to the right, z = down to Earth.
   Measured in the official drawings (Landsat: in NASA's 3D models) and checked against photos; the README lists the sources. */
import { WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, BufferGeometry, Float32BufferAttribute, SphereGeometry, BoxGeometry,
  CanvasTexture, DirectionalLight, PMREMGenerator, Raycaster, Vector2, Vector3, Color, SRGBColorSpace, PCFShadowMap, BackSide, NoBlending, NeutralToneMapping } from "./three.min.js";

/* ---------- shapes: each one is a list of triangles { at: [3 points], out: [3 normals], uv, tint } ---------- */
const V = (p) => new Vector3(...p);
let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;      // the same creases every time
const facet = (a, b, c, more) => { const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); return { at: [a, b, c], out: [n, n, n], ...more }; };
const fan = (p) => p.slice(2).map((c, i) => [p[0], p[i + 1], c]);
const hub = (p) => { const m = p.reduce((s, q) => s.add(q), V([0, 0, 0])).divideScalar(p.length); return p.map((q, i) => [m, q, p[(i + 1) % p.length]]); };      // from the middle: right for outlines with inward corners too

const crumple = (triangles, step, depth) => {      // foil: split every long edge at a point that is moved a little, until all edges are short
  const middles = new Map(), id = (p) => p.id ??= ++seed, out = [];
  const middle = (a, b) => { const k = id(a) < id(b) ? id(a) + "," + id(b) : id(b) + "," + id(a); if (!middles.has(k)) middles.set(k, a.clone().lerp(b, .35 + random() * .3).add(V([random() - .5, random() - .5, random() - .5]).multiplyScalar(depth * 2))); return middles.get(k); };
  const split = ([a, b, c]) => {
    const [ab, bc, ca] = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)], long = Math.max(ab, bc, ca);
    if (long < step) return out.push(facet(a, b, c, { tint: .88 + random() * .2 }));
    if (long === ab) { const m = middle(a, b); split([a, m, c]); split([m, b, c]); } else if (long === bc) { const m = middle(b, c); split([a, b, m]); split([a, m, c]); } else { const m = middle(c, a); split([a, b, m]); split([b, c, m]); }
  };
  triangles.forEach(split); return out;
};
const AXES = { x: (a, b, k) => [k, a, b], y: (a, b, k) => [a, k, b], z: (a, b, k) => [a, b, k] };      // an outline is given in the two axes left over: x → (y, z), y → (x, z), z → (x, y)
const prism = (axis, outline, from, to, foil) => {      // an outline pulled along an axis; foil = [size of the creases, depth]
  const lower = outline.map(([a, b]) => V(AXES[axis](a, b, from))), upper = outline.map(([a, b]) => V(AXES[axis](a, b, to))), faces = [...hub([...lower].reverse()), ...hub(upper)];
  outline.forEach((_, i) => { const j = (i + 1) % outline.length; faces.push(...fan([lower[i], lower[j], upper[j], upper[i]])); });
  const mid = [...lower, ...upper].reduce((s, p) => s.add(p), V([0, 0, 0])).divideScalar(outline.length * 2), t = fan(upper).map(([a, b, c]) => b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().sub(mid))).reduce((s, v) => s + v, 0);
  const all = t < 0 ? faces.map((f) => [...f].reverse()) : faces; return foil ? crumple(all, ...foil) : all.map((f) => facet(...f));
};
const box = ([a, b], [c, d], [e, f], foil) => prism("z", [[a, c], [b, c], [b, d], [a, d]], e, f, foil);
const round = (from, to, profile, sides = 40) => {      // a turned shape around the line from → to; profile = [distance along the line, radius], ...
  const o = V(from), w = V(to).sub(o).normalize(), u = (Math.abs(w.x) < .9 ? V([1, 0, 0]) : V([0, 1, 0])).cross(w).normalize(), v = w.clone().cross(u), list = [];
  const rays = Array.from({ length: sides }, (_, i) => { const k = i / sides * 2 * Math.PI; return u.clone().multiplyScalar(Math.cos(k)).addScaledVector(v, Math.sin(k)); }), rings = profile.map(([h, r]) => rays.map((e) => o.clone().addScaledVector(w, h).addScaledVector(e, r)));
  const lean = profile.slice(1).map(([H, R], j) => Math.atan2(profile[j][1] - R, H - profile[j][0])), soft = (j, k) => lean[k] !== undefined && Math.abs(lean[j] - lean[k]) < .5 ? (lean[j] + lean[k]) / 2 : lean[j];
  for (let j = 0; j + 1 < profile.length; j++) {      // smooth where the outline bends gently, sharp where it turns a corner
    const [P, Q] = [rings[j], rings[j + 1]], [p, q] = [soft(j, j - 1), soft(j, j + 1)].map((k) => rays.map((e) => e.clone().multiplyScalar(Math.cos(k)).addScaledVector(w, Math.sin(k))));
    for (let i = 0; i < sides; i++) { const n = (i + 1) % sides; if (profile[j][1]) list.push({ at: [P[i], P[n], Q[n]], out: [p[i], p[n], q[n]] }); if (profile[j + 1][1]) list.push({ at: [P[i], Q[n], Q[i]], out: [p[i], q[n], q[i]] }); }
  }
  return list;
};
const rod = (from, to, r, R = r, sides) => { const l = V(from).distanceTo(V(to)); return round(from, to, [[0, 0], [0, r], [l, R], [l, 0]], sides); };
const ball = (at, r, axis = [0, 0, -1]) => round(at, at.map((v, i) => v + axis[i]), Array.from({ length: 13 }, (_, i) => [-r * Math.cos(i * Math.PI / 12), i % 12 ? r * Math.sin(i * Math.PI / 12) : 0]));

/* ---------- Sentinel-2 ---------- */
/* A satellite is { turn: [yaw, pitch] at the start, parts }. A part is { name, does, look: [yaw, pitch] that shows it best, pieces }.
   A piece is [where it goes when taken apart, [skin, triangles], [skin, triangles], …]. */
const FOIL = [.36, .016], FINE = [.2, .008];      // the size and depth of the creases
const sentinel2 = () => {
  const tilt = 22.5 * Math.PI / 180, wing = (x, s, up = 0) => [x, -.774 - s * Math.cos(tilt) - up * Math.sin(tilt), -.723 + s * Math.sin(tilt) - up * Math.cos(tilt)];      // a point on the wing: along the flight, out from the hinge
  const slab = (x, X, s, S, up) => prism("x", [[s, -.03 - up], [S, -.03 - up], [S, up], [s, up]].map(([a, b]) => wing(0, a, b).slice(1)), x, X);      // a flat box that lies in the wing
  const panel = (k) => {
    const a = .03 + k * 1.4, b = a + 1.34, i = k ? 0 : .15, o = k < 2 ? 0 : .15, edge = [[.15 + i, a], [2.35 - i, a], [2.35, a + i], [2.35, b - o], [2.35 - o, b], [.15 + o, b], [.15, b - o], [.15, a + i]].filter((p, n, l) => p.join() !== l.at(n - 1).join());
    const top = edge.map(([x, s]) => V(wing(x, s))), low = edge.map(([x, s]) => V(wing(x, s, -.03))), uv = edge.map(([x, s]) => [(x - .15) / 2.2, (s - a) / 1.34]), far = .55 + k * .3;
    return [[0, -far * Math.cos(tilt), far * Math.sin(tilt)], ["cells", fan(top).map((f, n) => facet(...f, { uv: [uv[0], uv[n + 1], uv[n + 2]] }))], ["back", [...fan([...low].reverse()), ...top.flatMap((p, n) => { const m = (n + 1) % top.length; return fan([p, low[n], low[m], top[m]]); })].map((f) => facet(...f))],
      ...(k ? [["copper", [.87, .97, 1.07, 1.43, 1.53, 1.63].flatMap((x) => slab(x - .0325, x + .0325, a - .085, a + .025, .012))], ["silver", slab(1.19, 1.31, a - .07, a + .01, .02)]] : [])];      // cables and a hinge across the gap
  };
  const plate = (outline, side) => prism("y", outline, .6, side);      // a flat patch on the right side
  return { turn: [222, 18], parts: [
    { name: "Camera", does: "sees 13 colors of light, some invisible to us", look: [215, -30], pieces: [
      [[.95, 0, 0], ["foil", prism("y", [[2.24, -.7], [3.31, -.62], [3.31, .41], [2.785, .67], [2.24, .67]], -.6, .62, FOIL)], ["foil", prism("x", [[-.645, -.7], [.645, -.7], [.645, .62], [.6, 1.01], [-.455, 1.01], [-.565, .655], [-.645, .62]], 2.165, 2.25, FOIL)], ["foil", box([2.03, 2.17], [-.63, .63], [-.7, .64], FOIL)], ["foil", prism("y", [[2.03, .6], [2.17, .6], [2.17, .98]], -.45, .58, FOIL)], ["foil", prism("x", [[-.55, .64], [-.45, .98], [.65, .98], [.64, .64]], 2.24, 2.825, FOIL)],
        ["silver", prism("z", [[2.575, -.09], [2.575, .09], [2.51, .15], [2.32, .15], [2.32, -.13], [2.51, -.13]], .95, 1)],
        ["gold", prism("y", [[3.33, .444], [2.828, .7], [2.8, .64], [3.3, .38]], -.575, -.53)], ["gold", prism("y", [[3.33, .444], [2.828, .7], [2.8, .64], [3.3, .38]], .55, .595)], ["gold", prism("y", [[2.87, .678], [2.828, .7], [2.8, .64], [2.842, .618]], -.575, .595)],
        ["black", prism("y", [[3.33, .43], [2.862, .672], [2.8, .56], [3.2, .35]], -.53, .55)], ["black", prism("x", [[-.6, .4], [-.6, .44], [.14, .44], [.27, .475], [.34, .62], [.49, .62], [.6, .4]], 3.308, 3.33)],
        ["silver", plate([[3.295, -.58], [3.295, .38], [2.685, -.13]], .637)], ["pale", plate([[2.77, -.65], [2.76, -.19], [2.3, -.66]], .637)], ["pale", plate([[2.435, -.04], [2.605, -.04], [2.605, .26], [2.435, .26]], .637)], ["silver", prism("y", [[2.27, .32], [2.64, .32], [2.8, .68], [2.795, .95], [2.27, .95]], .6, .652, FINE)], ["pale", box([2.29, 2.6], [.6, .665], [.81, .93])]],
    ] },
    { name: "Star trackers", does: "read the stars to know where it points", look: [250, 35], pieces: [
      [[.95, .05, -.55], ["silver", box([2.48, 2.93], [.1, .43], [-.98, -.62], FINE)],
        ...[[[2.855, .225, -.748], [.72, .62, -.29]], [[2.73, .245, -.822], [0, .4, -.91]], [[2.61, .265, -.768], [-.72, .62, -.29]]].flatMap(([p, d]) => { const q = p.map((v, i) => v + d[i]); return [["pale", round(p, q, [[0, .05], [.1, .05], [.25, .078], [.25, .068], [.16, .045]])], ["black", round(p, q, [[.16, 0], [.16, .046]])]]; })],
    ] },
    { name: "Gyroscope", does: "feels every turn it makes", look: [215, 35], pieces: [[[.95, -.1, -.4], ["silver", round([2.72, -.235, -.64], [2.72, -.235, -1], [[0, .25], [.05, .25], [.05, .195], [.34, .19], [.34, 0]])]]] },
    { name: "Body", does: "wrapped in gold foil against heat and cold", look: [42, 14], pieces: [
      [[0, 0, 0], ["foil", box([.11, 1.375], [-.645, .645], [-.7, .66], FOIL)], ["foil", box([1.36, 2.04], [-.615, .615], [-.6, .64], FOIL)],
        ...[[1.815, .01, .25, .62, -.6], [.645, -.32, .255, .255, -.7], [.5, .17, .155, .265, -.7]].map(([x, y, w, h, z]) => ["silver", box([x - w / 2, x + w / 2], [y - h / 2, y + h / 2], [z - .022, z + .05])])],
      [[0, 0, .3], ["silver", box([.21, .71], [-.545, .545], [.6, .685])], ["silver", box([1.555, 1.9], [-.335, .345], [.6, .662])], ["gold", box([1.55, 1.725], [-.21, .195], [.6, .668])]], [[0, -.3, 0], ["silver", prism("y", [[.18, -.65], [.18, .61], [1.13, .61], [1.13, .24], [1.35, .24], [1.35, -.53], [1.09, -.53], [1.09, -.65]], -.67, -.6)], ["silver", box([1.39, 2.02], [-.638, -.56], [-.58, .61])]],
      [[0, 0, .25], ["foil", [...box([1.125, 1.295], [.22, .58], [.6, .78], FINE), ...box([1.125, 1.295], [-.54, -.18], [.6, .78], FINE)]]],
      [[0, .4, 0], ["pale", box([1.435, 2.005], [.57, .642], [-.58, .6])], ["silver", box([.88, 1.36], [.64, .75], [-.71, .13])], ["gold", box([.88, 1.36], [.64, .745], [.13, .27])], ["silver", box([.678, .843], [.6, .67], [-.355, .145])], ["silver", box([.563, .978], [.6, .67], [.34, .49])], ["gold", rod([.425, .62, .367], [.425, .68, .367], .115)]],
      [[-.55, 0, 0], ["silver", round([.11, 0, 0], [-1, 0, 0], [[0, .605], [.11, .605], [.11, .555], [0, .555]], 64)], ["black", [-.235, .1].flatMap((y) => [-.135, .195].flatMap((z) => [-.035, .035].flatMap((d) => round([.1, y + d, z + d], [-1, y + d, z + d], [[0, .012], [.09, .012], [.15, .026], [.1, 0]], 12))))]],
    ] },
    { name: "Laser link", does: "sends pictures home through a relay satellite", look: [300, 30], pieces: [
      [[0, .1, -.6], ["foil", box([.8, 1.47], [-.14, .505], [-.76, -.66], FINE)], ["gold", box([.88, 1.36], [.49, .745], [-.76, -.705])], ["gold", round([1.11, .235, -.75], [1.11, .235, -2], [[0, .185], [.13, .185]])], ["silver", round([1.11, .235, -.85], [1.11, .235, -2], [[0, .188], [.03, .188], [.03, .17]])], ["gold", ball([1.13, .215, -.88], .16)],
        ["gold", round([1.25, .095, -.765], [1.7, -.355, -1.535], [[0, .125], [.24, .13], [.24, .115], [.2, .11]])], ["black", round([1.25, .095, -.765], [1.7, -.355, -1.535], [[.205, 0], [.205, .112]])]],
    ] },
    { name: "Radio antennas", does: "beam pictures to Earth and take orders", look: [230, -32], pieces: [
      [[0, 0, .75], ["cream", round([.915, 0, .96], [.915, 0, 2], [[0, 0], [0, .23], [.04, .23], [.03, .08], [.045, 0]], 56)], ["gold", rod([.915, 0, .64], [.915, 0, .97], .13, .11)]],
      [[0, 0, .6], ["gold", rod([2.02, 0, .62], [1.77, -.01, .94], .03)], ["black", rod([1.77, -.01, .93], [1.78, .06, 1.17], .03, .02)], ["hit", rod([1.9, 0, .78], [1.78, .06, 1.17], .08)]], [[0, 0, -.45], ["gold", rod([2.03, 0, -.58], [1.8, 0, -.94], .03)], ["black", rod([1.79, 0, -.93], [1.79, 0, -1.17], .03, .02)], ["hit", rod([1.9, 0, -.78], [1.79, 0, -1.17], .08)]],
    ] },
    { name: "Batteries", does: "keep it running in the Earth's shadow", look: [225, -40], pieces: [[[0, 0, .55], ...[-.36, .36].flatMap((y) => [["foil", box([.775, 1.125], [y - .15, y + .15], [.64, .905], FINE)], ["silver", box([.8, 1.1], [y - .125, y + .125], [.88, .925])]])]] },
    { name: "Satnav antennas", does: "tell it where it is", look: [30, 32], pieces: [
      [[-.35, 0, -.5], ...[-.07, .23].flatMap((y) => [["gold", box([.16, .32], [y - .08, y + .08], [-.8, -.66], FINE)], ["cream", round([.212, y, -.81], [-.046, y, -1.776], [[0, 0], [0, .1], [.06, .1], [.06, .075], [.09, .06], [.09, 0]])]])],
    ] },
    { name: "Solar wing", does: "makes the power, and turns with the sun", look: [200, 30], pieces: [
      ...[0, 1, 2].map(panel),
      [[0, -.4, 0], ["black", rod([1.24, -.6, -.09], [1.24, -.79, -.09], .1)], ...[[[1.09, -.14], [1.39, -.14], [1.39, -.02], [1.09, -.02]], [[.72, -.75], [1.76, -.75], [1.74, -.68], [.74, -.68]], [[.72, -.75], [.8, -.75], [1.17, -.1], [1.09, -.1]], [[1.76, -.75], [1.68, -.75], [1.31, -.1], [1.39, -.1]]].map((o) => ["back", prism("y", o, -.795, -.755)]),
        ...[.65, 1.85].flatMap((x) => [-.61, .61].flatMap((z) => [["gold", box([x - .05, x + .05], [-.735, -.62], [z - .05, z + .05])], ["black", rod([x, -.72, z], [x, -.76, z], .06, .095, 24)]]))],
    ] },
  ] };
};

/* ---------- Sentinel-1 ---------- */
/* In flight the body and the radar lean 30 degrees to the right while the wings stand upright. The leaning pieces are written upright and turned by `lean`. */
const sentinel1 = () => {
  const turn = ([x, y, z]) => [x, y * .866 + z * .5, z * .866 - y * .5], turned = (p) => p.turned ??= V(turn([p.x, p.y, p.z]));
  const lean = ([out, ...shapes]) => [turn(out), ...shapes.map(([skin, list]) => [skin, list.map((t) => ({ ...t, at: t.at.map(turned), out: t.out.map(turned) }))])];
  const sides = [-1, 1], corners = sides.flatMap((i) => sides.map((j) => [i, j])), along = (p, d, h) => p.map((v, i) => v + d[i] * h);
  const face = (skin, x, X, z, Z, y) => [skin, fan([[x, z], [X, z], [X, Z], [x, Z]].map(([a, b]) => V([a, y, b]))).map((f, i) => facet(...f, { uv: i ? [[0, 0], [1, 1], [0, 1]] : [[0, 0], [1, 0], [1, 1]] }))];      // a flat picture that looks to the left
  const wing = (s) => {      // five panels in a row on an arm: the front wing on the right side of the body, the rear wing on the left
    const [y, z] = s > 0 ? [.46, -.69] : [-.92, .11], span = (a, b) => s > 0 ? [a, b] : [-b, -a], arm = [[2.42, .96], [2.22, .96], [1.81, .64], [1.52, .45], [1.24, .31], [1.02, .245], [.84, .245]];
    return [[[s * .3, s * .15, 0], ["back", prism("y", [...arm.map(([a, h]) => [s * a, z - h]), ...arm.reverse().map(([a, h]) => [s * a, z + h])], y - .015, y + .015)], ["gold", box(span(.66, .88), [y - .07, y + .15], [z - .225, z + .225], FINE)], ["gold", rod(turn([s * .6, s * .6, -.35]), [s * .77, y + .04, z], .075)]],
      ...[0, 1, 2, 3, 4].map((k) => {
        const a = 2.53 + k * 1.6175, [x, X] = span(a, a + 1.52), last = k === 4;
        return [[s * (.65 + k * .3), s * .15, 0], ["back", box([x, X], [y - .015, y + .015], [z - .96, z + .96])], face("rows", x, X, last && s < 0 ? z - .68 : z - .96, last && s > 0 ? z + .68 : z + .96, y - .019),
          ["copper", sides.flatMap((j) => box(span(a - .1, a + .01), [y - .02, y + .02], [z + j * .66 - .05, z + j * .66 + .05]))], ...(last ? corners.map(([i, j]) => ["silver", box([(x + X) / 2 + i * .48 - .1, (x + X) / 2 + i * .48 + .1], [y - .024, y], [z - s * .12 + j * .5 - .1, z - s * .12 + j * .5 + .1])]) : [])];
      })];
  };
  const radar = [-2, -1, 0, 1, 2].map((k) => {      // five sections of 3 + 3 + 2 + 3 + 3 tiles
    const tile = 12.3 / 14, from = [-7, -4, -1, 1, 4][k + 2] * tile, n = k ? 3 : 2, gap = .025;
    return lean([[k * .42, 0, 1.15], ["copper", box([from + gap, from + n * tile - gap], [-.51, .51], [1.645, 1.79], [.5, .008])], ["gold", k ? [] : box([-.5, .5], [-.4, .4], [1.5, 1.65])],
      ...Array.from({ length: n }, (_, i) => { const a = Math.max(from + i * tile, from + gap), b = Math.min(from + (i + 1) * tile, from + n * tile - gap); return ["slots", fan([[a, -.42], [b, -.42], [b, .42], [a, .42]].map(([x, y]) => V([x, y, 1.803]))).map((f, i) => facet(...f, { uv: i ? [[0, 0], [1, 1], [0, 1]] : [[0, 0], [1, 0], [1, 1]] }))]; }),
      ...(Math.abs(k) === 2 ? [3.64, 4.82, 6].flatMap((x) => sides.map((j) => ["gold", box([Math.sign(k) * x - .035, Math.sign(k) * x + .035], [j * .47 - .035, j * .47 + .035], [1.475, 1.65])])) : [])]);
  });
  const discs = [[-.88, 1, 1.63], [.88, -1, 1.63], [-3.51, 1, 1.7], [3.51, -1, 1.7]].map(([x, j, z]) => lean([[Math.sign(x) * (Math.abs(x) > 2 ? .63 : .21), j * .25, 1.15], ["black", rod([x, j * .5, z], [x, j * .74, z], .06)], ["silver", rod([x, j * .74, z], [x, j * .8, z], .135)]]));
  return { turn: [195, 10], parts: [
    { name: "Radar antenna", does: "sees through clouds, by day and by night", look: [350, -40], pieces: [...radar, ...discs] },
    { name: "Solar wings", does: "make the power, turned to the sun", look: [205, 10], pieces: [...wing(1), ...wing(-1)] },
    { name: "Body", does: "leans 30 degrees, so the radar looks to the side", look: [320, 12], pieces: [
      lean([[0, 0, 0], ["foil", box([-.67, .67], [-.675, .675], [-1.55, 1.575], FOIL)], ["silver", [[1, .3, .235, -1.16, .195], [1, -.3, .235, -1.16, .195], [-1, -.33, .18, -1.27, .095], [-1, .23, .11, -1.09, .06], ...sides.flatMap((i) => sides.flatMap((j) => [-.69, 0, .83].map((z) => [i, j * .3, .225, z, .2])))].flatMap(([i, y, w, z, h]) => box([i * .66 - .03, i * .66 + .03], [y - w, y + w], [z - h, z + h]))],
        ...corners.flatMap(([i, j]) => [-.86, .175].flatMap((z) => [["gold", rod([i * .45, j * .66, z], [i * .45, j * .85, z], .08, .04)], ["silver", rod([i * .45, j * .85, z], [i * .45, j * .88, z], .03)]]))]),
      lean([[0, 0, -.45], ["silver", round([0, 0, -1.54], [0, 0, -3], [[0, .66], [.035, .66], [.035, .6], [.075, .6], [.075, .53], [0, .53]], 64)]]),
    ] },
    { name: "Side frames", does: "held the folded radar during launch", look: [262, 6], pieces: sides.map((i) => { const x = i * .77, bar = (a, b, r = .035) => ["silver", rod([x, ...a], [x, ...b], r, r, 8)];
      return lean([[i * .75, 0, 0], ...sides.map((j) => ["silver", box([x - .05, x + .05], [j * .46 - .04, j * .46 + .04], [-.94, 1.56])]), ...[-.87, .31, 1.49].map((z) => ["silver", box([x - .04, x + .04], [-.46, .46], [z - .04, z + .04])]), ...[[-.87, .31], [.31, 1.49]].flatMap(([a, b]) => [bar([-.46, a], [.46, b]), bar([.46, a], [-.46, b])])]); }) },
    { name: "Ship antennas", does: "hear ships report who and where they are", look: [72, 8], pieces: corners.map(([i, j]) => { const ends = [0, 1, 2, 3], at = (n, z) => [i * .91 + .2975 * Math.cos(n * Math.PI / 2), j * .91 + .2975 * Math.sin(n * Math.PI / 2), .95 + z * .155];      // open frames: two squares of thin rods, held by four tubes that cross in the middle
      return lean([[i * .5, j * .5, 0], ["black", sides.flatMap((z) => ends.flatMap((n) => rod(at(n, z), at(n + 1, z), .012, .012, 6)))], ["silver", [...ends.flatMap((n) => rod(at(n, 1), at(n + 2, -1), .018, .018, 8)), ...rod([i * .62, j * .62, .94], [i * .91, j * .91, .95], .025, .025, 12)]], ["hit", prism("z", ends.map((n) => at(n, 0).slice(0, 2)), .795, 1.105)]]); }) },
    { name: "Star trackers", does: "read the stars to know where it points", look: [345, 6], pieces: [
      lean([[0, .85, 0], ["gold", box([-.17, .13], [.65, .95], [.825, 1.175], FINE)], ...[[[-.14, .87, 1.13], [-.6, .8, 0]], [[.11, .9, 1.12], [.28, .96, 0]], [[-.08, .86, .93], [0, .67, -.74]]].flatMap(([p, d]) => { const q = along(p, d, 1); return [["gold", round(p, q, [[0, .07], [.18, .072], [.33, .085], [.33, .074], [.26, .062]])], ["black", round(p, q, [[.26, 0], [.26, .064]])]]; })]),
    ] },
    { name: "Sun sensors", does: "tell it where the sun is", look: [238, 15], pieces: [lean([[0, -.6, -.15], ["foil", box([-.415, .415], [-1.16, -.66], [-1.6, -1.3], FINE)], ...[-.11, .14].flatMap((x) => [["pale", rod([x, -1.13, -1.4], [x, -1.19, -1.435], .055)], ["black", rod([x, -1.13, -1.4], [x, -1.193, -1.437], .032)]])])] },
    { name: "Satnav antennas", does: "tell it where it is", look: [78, 10], pieces: [
      lean([[-.5, .3, -.3], ["foil", prism("x", [[.24, -1.2], [.24, -1.47], [.6, -1.3], [.6, -1.2]], -1.02, -.66, FINE)], ...[[-.93, .315, -1.46], [-.94, .545, -1.35]].flatMap((p) => { const d = [-.23, .4, -.886]; return [["gold", rod(along(p, d, -.08), p, .06)], ["cream", round(p, along(p, d, 1), [[0, 0], [0, .1], [.06, .1], [.06, .075], [.08, .06], [.08, 0]])]]; })]),
    ] },
    { name: "Laser link", does: "sends pictures home through a relay satellite", look: [146, 18], pieces: [
      lean([[0, 0, -.95], ["silver", round([0, 0, -1.63], [0, 0, -3], [[0, .485], [.1, .485], [.1, .41]], 64)], ["foil", round([0, 0, -1.63], [0, 0, -3], [[.1, .41], [.1, 0]], 64)], ["gold", round([.08, -.08, -1.72], [.08, -.08, -3], [[0, .3], [.05, .3], [.05, .24], [.2, .24], [.24, .19]])], ["gold", ball([.08, -.08, -1.88], .185)], ["gold", round([.09, -.11, -1.87], [.4, -.74, -2.52], [[0, .13], [.2, .15], [.2, .125], [.16, .12]])], ["black", round([.09, -.11, -1.87], [.4, -.74, -2.52], [[.165, 0], [.165, .126]])]]),
    ] },
    { name: "Radio antennas", does: "beam pictures to Earth and take orders", look: [222, -22], pieces: [
      [[0, -.5, .95], ["pale", round([-.28, -.14, 1.83], [-.28, -.14, 3], [[0, 0], [0, .235], [.035, .235], [.03, .19], [.035, .18], [.03, .1], [.035, .09], [.035, 0]], 48)], ["gold", rod([-.27, -.13, 1.5], [-.28, -.14, 1.84], .1, .07)]],
      lean([[0, -.75, .35], ["foil", prism("x", [[-.66, .97], [-.66, 1.32], [-.86, 1.5], [-1.02, 1.42], [-.95, 1.17]], -.37, -.17, FINE)]]),
      lean([[0, -.8, .7], ["gold", rod([.45, -.66, 1.34], [.45, -1.06, 1.71], .045)], ["black", rod([.45, -1.06, 1.71], [.45, -1.167, 1.896], .027, .016)], ["hit", rod([.45, -.8, 1.47], [.45, -1.167, 1.896], .12)]]), lean([[0, .55, -.6], ["gold", rod([.52, .66, -1.36], [.52, .85, -1.435], .04)], ["black", rod([.52, .85, -1.435], [.52, 1, -1.71], .027, .016)], ["hit", rod([.52, .78, -1.4], [.52, 1, -1.71], .12)]]),
    ] },
  ] };
};
/* ---------- Sentinel-3 ---------- */
/* The launch ring flies in front, at x = 0. */
const sentinel3 = () => {
  const SOFT = [.36, .009], sides = [-1, 1];
  const stack = (x, y, list, n = 24, way = 1) => list.map(([skin, z, profile]) => [skin, round([x, y, z * way], [x, y, 9 * way], profile, n)]);      // turned shapes on one spot; way -1: on top
  const solid = (points, faces, foil) => { const p = points.map(V); return crumple(faces.split(" ").flatMap((f) => fan([...f].map((i) => p[parseInt(i, 16)]))), ...foil); };      // flat faces, by corner (hex)
  const plates = (axis, at, list) => ["silver", list.flatMap(([a, A, b, B]) => prism(axis, [[a, b], [A, b], [A, B], [a, B]], at - .025, at + .025)).map((f) => ({ ...f, tint: .75 }))];      // mirrors that shed heat
  const mouth = (x, y, z, long, wide, bend) => [["silver", .016], ["black", 0]].map(([skin, rim]) => {      // a dark opening with a thin rim
    const p = Array.from({ length: 34 }, (_, i) => { const t = -Math.cos((i >> 1) * Math.PI / 16), d = bend * t * t + sides[i % 2] * (wide + rim) * (1 - t ** 8) ** .5; return V([x + d, y + (long + rim) * t, z - rim / 4]); });
    return [skin, p.slice(2).map((q, i) => i % 2 ? facet(p[i + 1], p[i], q) : facet(p[i], p[i + 1], q))];
  });
  const [c, d] = [.914, .407], wing = (w, s, up = 0) => [s * d - up * c - 2.28, -2.84 - s * c - up * d, w];      // a point on the wing: across, out; facing a low sun behind
  const slab = (w, W, s, S, up = 0) => prism("z", [[s, -.03 - up], [S, -.03 - up], [S, up], [s, up]].map(([a, b]) => wing(0, a, b).slice(0, 2)), w, W);
  const panel = (k) => {
    const a = .077 + k * 1.435, far = .6 + k * .3, q = [[-1.25, a], [-1.25, a + 1.4], [1.25, a + 1.4], [1.25, a]].map(([w, s]) => V(wing(w, s, .003)));
    return [[far * d, -far * c, 0], ["fields", fan(q).map((f, i) => facet(...f, { uv: [[0, 0], [i, 1], [1, 1 - i]] }))], ["back", slab(-1.25, 1.25, a, a + 1.4)],
      ["silver", [[-.08, .7], ...sides.flatMap((i) => [[i * 1.21, -.02, .05], [i * 1.05, .2], [i * 1.05, 1.2]])].flatMap(([w, s, r = .02]) => slab(w - r, w + r, a + s - r, a + s + r, .01))]];      // hinges and pins
  };
  return { turn: [126, -27], parts: [
    { name: "Color camera", does: "sees 21 colors of light on sea and land", look: [40, -25], pieces: [
      [[-.9, 0, 0], ["dark", [...box([-2.86, -2.965], [-.55, .755], [-.445, .54], SOFT), ...box([-2.965, -3.72], [-.395, .705], [-.42, .49], SOFT), ...prism("x", [[-.05, .48], [-.05, .7], [.4, .7], [.62, .48]], -3.03, -3.7, [.36, .002])]],
        plates("y", .705, [[-3.02, -3.55, -.385, .46]]), plates("z", -.42, [[-3, -3.54, -.17, .3]]), ...mouth(-3.42, .2, .708, .13, .03, 0), plates("x", -3.69, [[-.03, .31, .56, .68]]), ["black", box([-3.7, -3.72], [-.02, .3], [.57, .67])]],
    ] },
    { name: "Thermometer", does: "takes the sea's temperature from two angles", look: [60, -45], pieces: [
      [[-.2, 0, .7], ["dark", solid([[-1.84, .73, .62], [-1.84, -.7, .62], [-2.88, -.47, .6], [-2.88, .73, .6], [-1.92, .7, .89], [-1.92, -.27, .89], [-3.05, -.27, .89], [-3.05, .61, .89], [-3.15, 0, .89], [-3.15, .4, .89]], "0123 479865 0451 0374 1562 268 3289 397", [.5, .002])],
        ...mouth(-2.04, .2, .898, .46, .078, -.14), ...mouth(-3.03, .17, .898, .42, .1, .09)],
    ] },
    { name: "Radar dish", does: "measures the height of the sea and its waves", look: [10, -25], pieces: [
      [[0, 0, .4], ...stack(-.68, 0, [["black", .64, [[-.04, 0], [-.04, .44], [.02, .46], [.14, .6], [.14, .585], [.08, .42], [.04, .22], [.03, 0]]], ["gold", .77, [[0, .6], [0, .608], [.02, .608], [.02, .585]]], ["gold", 1.03, [[0, .05], [.06, .05], [.06, 0]]]], 48),
        ["silver", [[-.68, .49], [-1.07, -.26], [-.3, -.26]].flatMap(([x, y]) => rod([x, y, .74], [-.68, 0, 1.06], .012))]],
      [[0, 0, 1], ["silver", crumple(round([-.68, 0, .79], [-.68, 0, 2], [[0, 0], [0, .6], [.35, .07], [.36, 0]], 18).map((t) => t.at), .3, .01)]],      // its silver cover
    ] },
    { name: "Moisture sensor", does: "measures moisture in the air, which slows the radar", look: [118, -36], pieces: [
      [[-.25, -.5, 0], ["dark", [...box([-2.38, -3.6], [-.51, -1.1], [-.2, -.13], FINE), ...prism("x", [[-.56, -.13], [-1, -.13], [-1, .1], [-.9, .36], [-.62, .36], [-.56, .1]], -2.38, -2.86, FINE), ...crumple(round([-3.46, -.79, -.1], [-3.05, -.79, .81], [[0, 0], [0, .16], [.24, .31]], 16).map((t) => t.at), .25, .008)]],
        ["silver", prism("x", [[-1, -.12], [-1.02, -.12], [-1.02, .1], [-.91, .39]], -2.39, -2.85)], ["gold", round([-3.37, -.79, .1], [-2.96, -.79, 1.01], [[0, .28], [.045, .325], [.055, .325], [.02, .2], [.005, 0]], 48)], ["black", rod([-2.84, -.79, .32], [-2.99, -.79, .29], .03, .045)]],
    ] },
    { name: "Tracking antenna", does: "hears beacons on the ground to know its orbit", look: [15, -14], pieces: [
      [[0, 0, .65], ...stack(-1.57, -.09, [["silver", .64, [[0, 0], [0, .075], [.12, .075], [.12, .05]]], ["gold", .76, [[0, .055], ...[.03, .08, .13].flatMap((h) => [[h, .055], [h, .04], [h + .02, .04], [h + .02, .055]]), [.19, .03]]], ["pale", .95, [[0, .028], [.17, .008], [.17, 0]]]])],
    ] },
    { name: "Laser mirrors", does: "reflect lasers from the ground, to measure its distance", look: [20, -24], pieces: [
      [[0, -.1, .5], ...stack(-1.13, -.64, [["dark", .64, [[0, 0], [0, .045], [.13, .045]]], ["cream", .76, [[0, .058], [.025, .058], [.045, .035], [.045, 0]]]]), ...[0, 1, 2, 3, 4, 5, 6].flatMap((i) => stack((i && .04 * Math.cos(i * 1.047)) - 1.13, (i && .04 * Math.sin(i * 1.047)) - .64, [["black", .76, [[0, .014], [.047, .014], [.047, 0]]]], 12))],
    ] },
    { name: "Radio antennas", does: "beam pictures to Earth and take orders", look: [340, -28], pieces: [
      [[0, 0, .6], ["foil", box([-1.4, -1.56], [.52, .68], [.64, .78], FINE)], ...stack(-1.49, .563, [["gold", .74, [[0, .05], [.1, .06], [.1, .234], [.12, .234], ...[.19, .14, .09, .04].flatMap((r) => [[.12, r + .012], [.112, r]]), [.12, 0]]]], 48)],
      ...[[-.09, -.59, .7, 1], [-.08, -.395, .79, -1]].map(([x, y, z, way]) => [[0, 0, way * .45], ...stack(x, y, [["black", .6, [[0, 0], [0, .035], [z - .6, .035]]], ["pale", z, [[0, .032], [.21, .02], [.21, 0]]], ["hit", .6, [[0, .08], [.4, .08]]]], 16, way)]),
    ] },
    { name: "Satnav antennas", does: "tell it where it is", look: [40, 22], pieces: [
      [[-.1, 0, -.5], ["dark", box([-2.79, -2.97], [-.28, .295], [-.785, -.6], FINE)], ...sides.flatMap((i) => stack(-2.88, i * .2, [["silver", .785, [[0, .103], [.1, .103], [.1, .09], [.07, .09], [.07, 0]]]], 32, -1))],
    ] },
    { name: "Star trackers", does: "read the stars to know where it points", look: [350, 8], pieces: [
      [[0, .55, 0], ["dark", box([-1.36, -1.66], [.74, .86], [-.4, -.12], FINE)], ...[[-1.51, 1.02, -.13], [-1.29, 1.02, -.4], [-1.72, 1.02, -.26]].flatMap((q) => [["dark", [[0, .07], [.31, .075]]], ["silver", [[.31, .078], [.32, .078], [.32, .062], [.26, .055]]], ["black", [[.26, .055], [.26, 0]]]].map(([skin, profile]) => [skin, round([-1.5, .78, -.27], q, profile)]))],
    ] },
    { name: "Body", does: "wrapped in black foil; its silver plates shed heat", look: [330, 20], pieces: [
      [[0, 0, 0], ["dark", [...box([-.11, -1.86], [-.73, .74], [-.635, .655], SOFT), ...solid([[-1.84, .75, -.62], [-2.85, .75, -.62], [-2.85, -.73, -.62], [-1.84, -.73, -.62], [-1.84, .75, .65], [-2.85, .75, .65], [-2.85, -.5, .65], [-1.84, -.73, .65], [-2.38, -1.1, -.28], [-2.85, -1.1, -.28], [-2.85, -1.1, -.2], [-2.38, -1.1, -.2], [-2.85, -.5, -.2], [-1.84, -.73, -.2]], "0321 4567 0154 129ac65 d76c 3db8 3892 8ba9 dcab 0473", SOFT),
        ...sides.flatMap((i) => sides.flatMap((j) => box([-.07, -.27], [i * .74 - .07, i * .74 + .07], [j * .57 - .06, j * .57 + .06], FINE)))]]],
      [[.55, 0, 0], ["silver", round([-.11, 0, 0], [1, 0, 0], [[0, .49], [.06, .49], [.11, .47], [.11, .45], [0, .45], [0, .49]], 64)]],
      [[0, .3, 0], plates("y", .75, [[-.17, -.77, .09, .53], [-.17, -.77, -.49, -.05], [-.84, -1.15, .16, .46], [-.84, -1.15, -.43, -.12], [-1.28, -1.57, .24, .53], [-1.95, -2.75, -.22, .5], [-1.92, -2.19, -.52, -.27], [-2.38, -2.51, -.52, -.27]])],
      [[0, 0, -.35], plates("z", -.63, [[-1.9, -2.54, -.27, .48], [-1.13, -1.6, .04, .43], [-1.35, -1.72, -.06, -.66], [-.97, -1.29, -.1, -.35], [-.97, -1.29, -.41, -.66], [-.21, -.91, -.06, -.67], [-.18, -.64, .26, .66]])],
      [[0, -.3, 0], plates("y", -.73, [[-.6, -1.67, -.59, -.1], [-.39, -1.21, .07, .58], [-1.25, -1.73, .1, .57]])],
    ] },
    { name: "Solar wing", does: "makes the power, and turns with the sun", look: [105, -5], pieces: [
      ...[0, 1, 2].map(panel),
      [[0, -.4, 0], ["gold", [...round([-1.45, -.73, 0], [-1.45, -2, 0], [[0, 0], [0, .13], [.05, .13], [.05, .08], [.12, .08], [.12, 0]]), ...[-.88, -1.55].flatMap((y) => box([-1.42, -1.48], [y - .03, y + .03], [-.13, .13]))]], ["silver", sides.flatMap((i) => [...rod([-1.45, -.88, i * .1], [-1.45, -1.55, i * .1], .025), ...rod([-1.45, -1.55, i * .1], wing(i * 1.2, .02), .025)])]],
    ] },
  ] };
};

/* ---------- Landsat 8 and 9 ---------- */
/* Near twins; where they differ, this is 8. Landsat 9 wears silver foil, not gold. x = 0 is the rear wall of the eight-sided body, y = z = 0 its middle. */
const landsat = () => {
  const ends = [-1, 1], bar = (a, b, r, R) => rod(a, b, r, R, 14), CALM = [.45, .01];
  const turned = (axis, angle, shapes, x = 0) => { const turn = (p) => p.clone().applyAxisAngle(V(axis), angle * Math.PI / 180); return shapes.map(([skin, list]) => [skin, list.map((t) => ({ ...t, at: t.at.map((p) => turn(p).add(V([x, 0, 0]))), out: t.out.map(turn) }))]); };
  const on = (k, shapes) => turned([1, 0, 0], k * 45, shapes);      // built on the right, then turned to side k: 2 faces the Earth, 4 the wing, 6 the sky
  const boxes = (skin, deep, list, foil) => list.flatMap(([k, x, X, y, z, Z]) => on(k, [[skin, box([x, X], [y - deep, y], [z, Z], foil)]]));
  const mirror = (x, X, y, z, Z) => [["pale", box([x, X], [y - .14, y], [z, Z])], ["silver", box([x + .05, X - .05], [y - .04, y + .007], [z + .05, Z - .05])]];
  const house = (x, z, Z, top, foil) => [foil ? "foil" : "pale", prism("z", [[x, .9], [x + .9, .9], [x + .9, top - .24], [x + .65, top], [x + .25, top], [x, top - .24]], z, Z, foil)];      // a box with a slanted roof
  const disc = (n, r) => [...Array(n)].map((_, i) => { const k = (i + .5) * 2 * Math.PI / n; return [r * Math.cos(k), r * Math.sin(k)]; });
  const port = (axis, side, to) => [["pale", .13, 1], ["black", .11, 1.01]].map(([skin, r, far]) => [skin, prism(axis, disc(16, r).map(([u, v]) => [4.09 + u, side + v + Math.sign(v) * .1]), to * .75, to * far)]);      // one of the camera's two openings
  const wing = (shapes) => turned([0, 1, 0], -40, shapes, .3), hinges = (r, s, S, z) => [-.85, 0, .85].flatMap((x) => box([x - r, x + r], [-S, -s], [z, z + .036]));      // built flat, then turned: the cells look up and ahead, at the morning sun
  const panel = (k) => {      // the first of the four is shorter
    const a = 1.03 + k * 2.67, b = a + 2.6, s = k ? a : 1.87;
    return [[0, -.5 - k * .3, 0], ...wing([["rows", fan([[-1.365, s], [1.365, s], [1.365, b], [-1.365, b]]).map((f) => facet(...f.map(([x, y]) => V([x, -y, 0])), { uv: f.map(([x, y]) => [(y - a) / 2.6, x / 2.73 + .5]) }))], ["back", box([-1.365, 1.365], [-b, -s], [.003, .035])], ...(k ? [["copper", hinges(.09, a - .16, a + .09, -.006)], ["silver", hinges(.04, a - .11, a + .04, -.03)]] : [])])];
  };
  return { turn: [298, 13], parts: [
    { name: "Camera", does: "sees 9 colors of light, some invisible to us", look: [215, -18], pieces: [
      [[1.3, -.3, -.6], ["pale", [["x", [[-.92, -1.32], [.8, -1.36], [.8, -.08], [.3, .4], [-.5, .4], [-.92, .1]], 2.7, 3.1], ["y", [[3.08, -1], [4.12, -1], [4.35, -.6], [4.35, -.15], [3.08, -.15]], -.58, .6], ["y", [[3.7, -.16], [4.35, -.16], [4.24, .48], [3.92, .48]], -.57, .28], ["x", [[-.57, -.16], [-.27, .34], [.22, .34], [.28, -.16]], 3.08, 3.9]].flatMap((p) => prism(...p, CALM))],
        ...on(4, mirror(3.08, 3.45, .84, .16, .7)), ...port("z", -.08, .55), ...port("y", .24, -.63)],
    ] },
    { name: "Heat sensor", does: "feels how warm the ground is", look: [318, 14], pieces: [
      [[1.3, .25, .6], ["foil", prism("z", [[2.71, .5], [3.6, .5], [4.03, .85], [4.37, .85], [4.37, 1.15], [2.71, 1.15]], .22, 1.1, FOIL)], ["silver", [...bar([3.3, .52, .7], [3.3, .47, .7], .12), ...box([2.92, 3.08], [.55, .76], [1.08, 1.13])]], ["black", bar([3.27, .86, 1], [3.27, .86, 1.12], .12)],
        ["pale", box([2.45, 4.37], [1.15, 1.2], [.17, 1.12])], ["foil", [...box([2.47, 3.1], [1.16, 1.215], [.19, .77], CALM), ...box([3.1, 4.35], [1.16, 1.215], [.19, .41], CALM)]], ["black", rod([3.27, 1.1, .59], [3.27, 1.206, .59], .16)]],
      [[1.3, 1.1, 1], ["pale", box([2.45, 4.37], [1.2, 2.45], [1.13, 1.16])], ["silver", box([2.48, 4.34], [1.21, 2.44], [1.11, 1.135])], ...[2.45, 4.345].flatMap((x) => [["foil", prism("x", [[1.2, .17], [1.2, 1.14], [2.44, 1.14]], x, x + .025, CALM)], ["pale", bar([x + .012, 1.2, .16], [x + .012, 2.45, 1.13], .018)]])],      // the shield: it hides the warm Earth from the cold plates
    ] },
    { name: "Body", does: "wrapped in foil, gold on 8, silver on 9", look: [30, 12], pieces: [
      [[0, 0, 0], ["foil", prism("x", disc(8, 1.06), .02, 2.46, FOIL)], ["foil", prism("x", disc(10, .92), -.27, .07, FOIL)], ["silver", round([-.24, 0, 0], [-1, 0, 0], [[0, .94], [.08, .94], [.08, .86], [0, .86]], 64)],
        ...boxes("foil", .25, [[0, 1.3, 2.08, 1.15, -.3, .34], [7, .08, .64, 1.22, -.35, .24], [7, 1.36, 1.86, 1.2, -.11, .36], [1, .43, 1.18, 1.2, -.3, .3], [1, 1.5, 1.8, 1.2, -.12, .3], [1, 2, 2.25, 1.2, 0, .3], [4, 1, 2.1, 1.1, -.35, .35], [2, 2.04, 2.2, 1.2, -.27, -.05], [2, 2.04, 2.2, 1.2, .07, .29], ...[.49, .81, 1.13, 1.45].map((x) => [2, x, x + .17, 1.13, .08, .38]), [2, .1, .38, 1.1, -.31, -.12], [2, .1, .38, 1.1, .2, .4]], CALM), ...boxes("pale", .1, [[1, 1.36, 2.3, 1.02, -.35, .34], [2, .5, 2.4, 1.02, -.28, .4]]), ...on(6, [house(.05, -.34, .23, 1.28, CALM)]),
        ...ends.flatMap((j) => [[.66, -.5, 0], [1.95, -.2, .2]].flatMap(([x, ...far]) => [["gold", far.flatMap((d) => bar([x + d, -.66, j * .72], [x, -1.18, j * .8], .05))], ["pale", bar([x, -1.16, j * .8], [x, -1.22, j * .8], .08)]]))],      // four feet held the folded wing
      [[.65, 0, 0], ["foil", prism("x", [[-1.08, -1.07], [-.65, -1.42], [.92, -1.42], [1.1, -1.28], [1.1, 1.2], [-.65, 1.2], [-1.08, .85]], 2.53, 2.71, FOIL)], ["foil", prism("x", disc(8, .97), 2.4, 2.54)]],
      ...ends.map((j) => [[0, -.4, j * .4], ...on(4 - j, [house(.75, j * -.12, j * .26, 1.4, CALM), house(.75, j * -.16, j * -.12, 1.4)])]),
    ] },
    { name: "Radiators", does: "give off heat into dark space", look: [12, 8], pieces: [
      [[0, .5, 0], ...mirror(.1, 1.22, 1.04, -.36, .36), ...boxes("pale", .06, [[0, 1.6, 2.02, 1.17, -.07, .3], [7, .74, 1.24, 1.03, -.42, .15], [7, 1.4, 1.82, 1.22, -.07, .32], [1, 1.52, 1.78, 1.22, -.1, .28]])],
      [[1.3, .75, -.7], ...mirror(3.11, 3.94, .72, -1.38, -.85), ...mirror(3.32, 4.46, .74, -.9, -.22), ["pale", [...box([3.32, 4.46], [.74, 1.12], [-.25, -.22]), ...[3.32, 4.44].flatMap((x) => prism("x", [[.74, -.85], [.74, -.23], [1.12, -.23]], x, x + .02))]]],
    ] },
    { name: "Star trackers", does: "read the stars to know where it points", look: [36, 12], pieces: [
      [[-.1, .7, -.3], ...on(-.4, [["foil", prism("z", [[2.2, 1], [2.53, 1], [2.53, 1.36], [2.42, 1.36]], -.58, -.06, CALM)], ...[-.455, -.185].flatMap((z) => [["gold", bar([2.4, 1.18, z], [2.19, 1.395, z], .08, .1)], ["black", bar([2.2, 1.385, z], [2.188, 1.397, z], .085)]])])],
    ] },
    { name: "Gyroscope", does: "feels every turn it makes", look: [25, 28], pieces: [[[-.1, .1, -.8], ...on(7, [["foil", box([2.04, 2.5], [.9, 1.24], [-.79, -.11], CALM)], ["pale", box([2.08, 2.46], [1.2, 1.26], [-.75, -.15])]])]] },
    { name: "Radio antennas", does: "beam pictures to Earth and take orders", look: [20, -25], pieces: [
      ...[.28, 1.82].map((x) => [[0, 0, .75], ["gold", bar([x, 0, .95], [x, 0, 1.24], .1)], ["black", bar([x, 0, 1.24], [x, 0, 1.43], .05, .02)]]),
      ...[-.42, .4].flatMap((y) => [[-1.36, -1], [1.16, 1]].map(([z, s]) => { const at = (d) => [2.58, y + s * .04, z + d * s]; return [[.65, 0, s * .45], ["foil", bar(at(0), at(.2), .07)], ["pale", round(at(.2), at(1), [[0, .065], [.02, .065], [.02, .03], [.17, .03], [.19, .015], [.19, 0]], 14)], ["hit", bar(at(.2), at(.4), .08)]]; })),
    ] },
    { name: "Thrusters", does: "push it back onto its path", look: [60, 8], pieces: [[[-.6, 0, 0], ...[1, 3, 5, 7].flatMap((k) => on(k, [["silver", box([-.3, -.24], [.58, .8], [-.12, .12])], ["black", ends.flatMap((j) => round([-.29, .69, j * .06], [-1, .69, j * .06], [[0, .02], [.02, .02], [.09, .045], [.05, 0]], 12))]]))]] },
    { name: "Sun sensors", does: "tell it where the sun is", look: [45, -4], pieces: [[[-.3, .4, .2], ...[[0, -.02, .23], [1, .16, -.18]].flatMap(([k, x, z]) => on(k, [["gold", bar([x, .9, z], [x, 1.16, z], .06)], ["black", bar([x, 1.15, z], [x, 1.165, z], .04)]]))]] },
    { name: "Satnav antennas", does: "tell it where it is", look: [45, 30], pieces: [
      ...[-.7, .6].map((y) => [[-.3, y / 2, -.6], ["gold", box([.04, .14], [y - .05, y + .05], [-1.16, -.6])], ["black", box([0, .18], [y - .09, y + .09], [-1.18, -1.155])], ["pale", rod([.09, y, -1.17], [.09, y, -1.2], .085, .085, 8)]]),
      ...[-.23, .23].map((y) => [[-.6, 0, -.3], ["gold", bar([-.06, y, -.93], [-.35, y, -1.12], .05, .1)], ["pale", bar([-.34, y, -1.113], [-.365, y, -1.13], .08)]]),
    ] },
    { name: "Solar wing", does: "makes the power, and turns with the sun", look: [215, 25], pieces: [
      ...[0, 1, 2, 3].map(panel),
      [[0, -.3, 0], ["gold", box([.07, .53], [-1.09, -.95], [-.23, .23])], ["black", bar([.3, -1.05, 0], [.3, -1.12, 0], .17)], ["silver", bar([.3, -1.1, 0], [.3, -1.42, 0], .06)], ...wing([["back", prism("z", [[-.12, -1.38], [.12, -1.38], [1.34, -1.88], [-1.34, -1.88]], .004, .03)]])],
    ] },
  ] };
};
export const SATELLITES = { "Sentinel-1": sentinel1, "Sentinel-2": sentinel2, "Sentinel-3": sentinel3, "Landsat 8, 9": landsat };

/* ---------- the stage ---------- */
const paint = (w, h, base, draw) => { const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = w; c.height = h; g.fillStyle = base; g.fillRect(0, 0, w, h); draw(g); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
const tiles = (g, x, y, w, h, n, m) => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { g.fillStyle = ["#1b3a45", "#18343e", "#1f424d"][(i * 5 + j * 3 + i * j) % 3]; g.beginPath(); g.roundRect(x + i * w / n + 1, y + j * h / m + 1, w / n - 2, h / m - 2, 4); g.fill(); } };      // n × m solar cells
const PICTURES = {
  cells: () => paint(1408, 858, "#0f242b", (g) => {      // a panel of Sentinel-2 (640 px per metre): two fields of cells, a gold line between them, a short row at each end
    for (const [x, y, w, h, n, m] of [[.2, .07, .87, 1.2, 22, 15], [1.13, .07, .87, 1.2, 22, 15], [.025, .22, .155, .9, 4, 22], [2.02, .22, .155, .9, 4, 22]]) tiles(g, x * 640, y * 640, w * 640, h * 640, n, m);
    g.fillStyle = "#c98f45"; for (const [x, y, w, h] of [[1.092, .05, .016, 1.24], [.186, .2, .006, .94], [2.01, .2, .006, .94]]) g.fillRect(x * 640, y * 640, w * 640, h * 640);
  }),
  rows: () => paint(770, 970, "#0f242b", (g) => {      // a panel of Sentinel-1 (500 px per metre): rows of wide cells, a small silver mark near each corner
    tiles(g, 12, 12, 746, 946, 16, 34); g.fillStyle = "#c3cbcd"; for (const x of [145, 595]) for (const y of [150, 790]) g.fillRect(x, y, 30, 30);
  }),
  slots: () => paint(616, 588, "#f1ebe4", (g) => {      // a tile of the radar (700 px per metre): rows of small slots, lying and standing in turn
    g.fillStyle = "#4b5254"; for (let i = 0; i < 28; i++) for (let j = 0; j < 20; j++) (i + j) % 2 ? g.fillRect(i * 22 + 4, j * 29.4 + 12, 14, 5) : g.fillRect(i * 22 + 9, j * 29.4 + 8, 4, 13); g.fillRect(0, 0, 1, 588); g.fillRect(615, 0, 1, 588);
  }),
  fields: () => paint(1500, 840, "#0f242b", (g) => {      // a panel of Sentinel-3 (600 px per metre): three fields of cells with dark gaps between them, a pale mark at every corner of a cell
    for (const [x, w, n] of [[0, 508, 20], [534, 356, 14], [916, 584, 23]]) { tiles(g, x, 2, w, 836, n, 17); g.fillStyle = "#8b989b"; for (let i = 1; i < n; i++) for (let j = 1; j < 17; j++) g.fillRect(x + i * w / n - 2, j * 49.2, 4, 4); }
    g.fillStyle = "#0f242b"; g.fillRect(534, 396, 356, 50);
  }),
};


// light: a pale room with a bright ceiling and two windows, for soft light and for the foil to mirror
export const daylight = (renderer) => {
  const room = new Scene(), lamp = (color, power, size, at) => { const m = new Mesh(size ? new BoxGeometry(...size) : new SphereGeometry(20, 32, 16), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: size ? 0 : BackSide })); if (at) m.position.set(...at); room.add(m); };
  lamp("#b9c4c8", .55); lamp("#fff4e2", 3.6, [16, .5, 16], [0, 14, 0]); lamp("#ffffff", 3, [.5, 13, 9], [-14, 4, 7]); lamp("#ffe6c4", 2.6, [.5, 12, 5], [15, 3, 3]); lamp("#d8cbb8", .95, [30, .5, 30], [0, -12, 0]);
  const maker = new PMREMGenerator(renderer), { texture } = maker.fromScene(room, .02); maker.dispose(); return texture;
};
const SKINS = {
  foil: { color: "#f2bd68", metalness: .8, roughness: .32, emissive: "#e8a94c", emissiveIntensity: .09 }, gold: { color: "#f2bd68", metalness: .75, roughness: .38, emissive: "#e8a94c", emissiveIntensity: .09 }, silver: { color: "#c3cbcd", metalness: .55, roughness: .4 }, pale: { color: "#f3ede6", metalness: 0, roughness: .6 }, cream: { color: "#e9d8b0", metalness: .1, roughness: .5 },
  black: { color: "#1d2224", metalness: 0, roughness: .6 }, back: { color: "#454b4e", metalness: 0, roughness: .7 }, copper: { color: "#cc8c56", metalness: .6, roughness: .5, emissive: "#b8702a", emissiveIntensity: .08 },
  cells: { picture: "cells", metalness: .1, roughness: .3, envMapIntensity: .4 }, rows: { picture: "rows", metalness: .1, roughness: .3, envMapIntensity: .65 }, slots: { picture: "slots", metalness: 0, roughness: .6, emissive: "#ffffff", emissiveIntensity: .3 },
  dark: { color: "#454b4e", metalness: .7, roughness: .34 }, fields: { picture: "fields", metalness: .1, roughness: .3, envMapIntensity: .5 },
}, pictures = {};      // "hit" is not a skin: it is never drawn, but it can be pointed at
const ends = (points) => points.reduce(([low, high], p) => [low.min(p), high.max(p)], [V([99, 99, 99]), V([-99, -99, -99])]);
export function build(name, environment) {      // the satellite as three.js groups, one for each piece: { turn, parts, pieces, meshes, clouds }
  const made = SATELLITES[name](), pieces = [], meshes = [], clouds = [[], []];      // clouds: the points of the whole satellite, together and apart
  for (const part of made.parts) for (const [out, ...shapes] of part.pieces) {
    const piece = new Group(), by = {}, met = new Set(); piece.out = V(out); pieces.push(piece); for (const [skin, list] of shapes) (by[skin] ??= []).push(...list);
    for (const [skin, list] of Object.entries(by)) {
      const g = new BufferGeometry(), put = (key, size, f) => g.setAttribute(key, new Float32BufferAttribute(list.flatMap(f), size));
      put("position", 3, (t) => t.at.flatMap((p) => { if (!met.has(p)) { met.add(p); clouds.forEach((c, k) => c.push(p.clone().addScaledVector(piece.out, k))); } return [p.x, p.y, p.z]; }));
      put("normal", 3, (t) => t.out.flatMap((n) => [n.x, n.y, n.z])); put("uv", 2, (t) => t.uv?.flat() ?? [0, 0, 0, 0, 0, 0]); put("color", 3, (t) => Array(9).fill(t.tint ?? 1));
      const { picture, ...look } = SKINS[skin] ?? {}, map = picture ? pictures[picture] ??= PICTURES[picture]() : null, m = new Mesh(g, new MeshStandardMaterial({ ...look, map, emissiveMap: map, envMap: look.envMapIntensity ? environment : null, vertexColors: true, premultipliedAlpha: true, blending: NoBlending })); m.castShadow = m.receiveShadow = true; m.part = part; m.visible = skin !== "hit"; meshes.push(m); piece.add(m);
    }
    const [low, high] = ends([...met]); part.size = Math.max(part.size ?? 0, low.distanceTo(high));
  }
  return { ...made, pieces, meshes, clouds };
}

export function stage(canvas, options) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, ...options });
  renderer.toneMapping = NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(22, 1, .1, 200), pivot = new Group(), craft = new Group(); scene.add(pivot); pivot.add(craft); craft.rotation.x = Math.PI / 2;
  const light = () => { scene.environment = daylight(renderer); for (const { material } of meshes) if (material.envMap) material.envMap = scene.environment; };
  let pieces = [], meshes = [], states, last; scene.environmentIntensity = .8; light(); canvas.addEventListener("webglcontextrestored", light);      // a phone may drop the graphics of a page in the background; the light has to be drawn again
  const sun = new DirectionalLight("#fff1dc", 2.4), eye = sun.shadow.camera; sun.position.set(-7, 11, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 2; sun.shadow.normalBias = .02; eye.near = 1; eye.far = 32; scene.add(sun);

  const ray = new Raycaster(), spot = new Vector2(), mix = (a, b, t) => a + (b - a) * t;
  const stand = ({ rim }, yaw, pitch, aspect) => {      // how far away to stand so that nothing leaves the picture: mostly for this turn, a little for the worst one, so that turning does not feel like zooming
    const half = Math.tan(camera.fov * Math.PI / 360) * .92, [c, s] = [Math.cos(pitch), Math.sin(pitch)];
    const need = (turn) => { const [cy, sy] = [Math.cos(turn), Math.sin(turn)]; return Math.max(...rim.map((p) => { const z = p.y * cy - p.x * sy; return Math.max(Math.abs(p.x * cy + p.y * sy) / aspect, Math.abs(p.z * c + z * s)) / half + z * c - p.z * s; })); };
    return need(yaw) * .7 + Math.max(need(yaw), ...Array.from({ length: 24 }, (_, i) => need(i * Math.PI / 12))) * .3;
  };
  const aim = ({ width, height, yaw = 0, pitch = 0, zoom = 1, x = 0, y = 0, apart = 0 }) => {
    const [a, b] = states, reach = mix(a.reach, b.reach, apart), mid = a.mid.clone().lerp(b.mid, apart), d = mix(stand(a, yaw, pitch, width / height), stand(b, yaw, pitch, width / height), apart);
    camera.position.z = d; camera.near = Math.max(.1, d - reach * 2); camera.far = d + reach * 2; camera.setViewOffset(width, height, x * width, y * height, width / zoom, height / zoom);      // looking closer cuts a window out of the picture
    craft.position.set(-mid.x, mid.z, -mid.y); for (const p of pieces) p.position.copy(p.out).multiplyScalar(apart); pivot.rotation.set(pitch, yaw, 0); return reach;
  };
  const touch = (x, y) => { ray.setFromCamera(spot.set(x * 2 - 1, 1 - y * 2), camera); return ray.intersectObjects(meshes, false)[0]?.object.part; };
  return {
    renderer, scene, camera, craft,
    show(name) {      // build a satellite; gives back { turn, parts }
      for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); }
      const made = build(name, scene.environment), { clouds } = made; craft.clear(); ({ pieces, meshes } = made); craft.add(...pieces);
      states = clouds.map((cloud) => {
        const [low, high] = ends(cloud), mid = low.add(high).divideScalar(2), rim = new Set();
        for (let i = 0; i < 12; i++) for (let j = -3; j <= 3; j++) { const [a, b] = [i * Math.PI / 6, j * Math.PI / 6.6], way = V([Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)]); let best, far = -99; for (const p of cloud) { const d = p.dot(way); if (d > far) { far = d; best = p; } } rim.add(best); }
        return { mid, rim: [...rim].map((p) => p.clone().sub(mid)), reach: Math.max(...[...rim].map((p) => p.distanceTo(mid))) };      // rim: the outermost points
      });
      return made;
    },
    // yaw and pitch in radians; zoom ≥ 1 with x, y = the corner of the window (0…1); apart 0…1; solid 0…1; part.fade (0…1) makes one part see-through
    draw(pose) {
      const { width, height, dpr = 1, solid = 1 } = pose, reach = aim(last = pose);
      if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr); const c = renderer.domElement; if (c.width !== Math.floor(width * dpr) || c.height !== Math.floor(height * dpr)) renderer.setSize(width, height, false);
      for (const m of meshes) m.material.opacity = solid * (1 - .82 * (m.part.fade ?? 0));
      eye.left = eye.bottom = -reach * 1.25; eye.right = eye.top = reach * 1.25; eye.updateProjectionMatrix(); renderer.render(scene, camera);
    },
    at(x, y, w = 0, h = 0) {      // the part at a point of the picture (0…1). With w and h, the reach of a finger, a small part close by goes before a big one
      const small = (part) => part?.size < 2, here = touch(x, y); if (!w || small(here)) return here;
      for (const r of [.5, 1]) for (let i = 0; i < 8; i++) { const near = touch(x + w * r * Math.cos(i * Math.PI / 4), y + h * r * Math.sin(i * Math.PI / 4)); if (small(near)) return near; }
      return here;
    },
    where(part, pose) {      // the middle of a part in the whole picture (0…1), if the satellite stood like this
      aim({ ...pose, zoom: 1, x: 0, y: 0 }); camera.updateMatrixWorld(); const own = meshes.filter((m) => m.part === part), mid = V([0, 0, 0]);
      for (const m of own) { m.geometry.computeBoundingSphere(); mid.add(m.localToWorld(m.geometry.boundingSphere.center.clone())); } mid.divideScalar(own.length).project(camera); aim(last); camera.updateMatrixWorld(); return [(mid.x + 1) / 2, (1 - mid.y) / 2];
    },
  };
}
