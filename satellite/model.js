/* Sentinel-1 and Sentinel-2 built from simple shapes, and the small stage that draws them with three.js.
   Sizes and places are in metres, in the axes of the official drawings: x = direction of flight, y = to the right, z = down to Earth.
   Measured in the official drawings and checked against photos; the README lists the sources. */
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
export const SATELLITES = { "Sentinel-1": sentinel1, "Sentinel-2": sentinel2 };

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
};

export function stage(canvas, options) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, ...options });
  renderer.toneMapping = NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(22, 1, .1, 200), pivot = new Group(), craft = new Group(); scene.add(pivot); pivot.add(craft); craft.rotation.x = Math.PI / 2;

  // light: a pale room with a bright ceiling and two windows, for soft light and for the foil to mirror; one lamp for the shadows
  const room = new Scene(), lamp = (color, power, size, at) => { const m = new Mesh(size ? new BoxGeometry(...size) : new SphereGeometry(20, 32, 16), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: size ? 0 : BackSide })); if (at) m.position.set(...at); room.add(m); };
  lamp("#b9c4c8", .55); lamp("#fff4e2", 3.6, [16, .5, 16], [0, 14, 0]); lamp("#ffffff", 3, [.5, 13, 9], [-14, 4, 7]); lamp("#ffe6c4", 2.6, [.5, 12, 5], [15, 3, 3]); lamp("#d8cbb8", .95, [30, .5, 30], [0, -12, 0]);
  const light = () => { const maker = new PMREMGenerator(renderer); scene.environment = maker.fromScene(room, .02).texture; maker.dispose(); for (const { material } of meshes) if (material.envMap) material.envMap = scene.environment; };
  let pieces = [], meshes = [], states, last; scene.environmentIntensity = .8; light(); canvas.addEventListener("webglcontextrestored", light);      // a phone may drop the graphics of a page in the background; the light has to be drawn again
  const sun = new DirectionalLight("#fff1dc", 2.4), eye = sun.shadow.camera; sun.position.set(-7, 11, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 2; sun.shadow.normalBias = .02; eye.near = 1; eye.far = 32; scene.add(sun);

  const skins = {
    foil: { color: "#f2bd68", metalness: .8, roughness: .32, emissive: "#e8a94c", emissiveIntensity: .09 }, gold: { color: "#f2bd68", metalness: .75, roughness: .38, emissive: "#e8a94c", emissiveIntensity: .09 }, silver: { color: "#c3cbcd", metalness: .55, roughness: .4 }, pale: { color: "#f3ede6", metalness: 0, roughness: .6 }, cream: { color: "#e9d8b0", metalness: .1, roughness: .5 },
    black: { color: "#1d2224", metalness: 0, roughness: .6 }, back: { color: "#454b4e", metalness: 0, roughness: .7 }, copper: { color: "#cc8c56", metalness: .6, roughness: .5, emissive: "#b8702a", emissiveIntensity: .08 },
    cells: { picture: "cells", metalness: .1, roughness: .3, envMapIntensity: .4 }, rows: { picture: "rows", metalness: .1, roughness: .3, envMapIntensity: .65 }, slots: { picture: "slots", metalness: 0, roughness: .6, emissive: "#ffffff", emissiveIntensity: .3 },
  }, pictures = {};      // "hit" is not a skin: it is never drawn, but it can be pointed at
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
  const touch = (x, y) => { ray.setFromCamera(spot.set(x * 2 - 1, 1 - y * 2), camera); return ray.intersectObjects(meshes, false)[0]?.object.part; }, ends = (points) => points.reduce(([low, high], p) => [low.min(p), high.max(p)], [V([99, 99, 99]), V([-99, -99, -99])]);
  return {
    renderer, scene, camera, craft,
    show(name) {      // build a satellite; gives back { turn, parts }
      for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); }
      craft.clear(); pieces = []; meshes = []; const made = SATELLITES[name]();
      const clouds = [[], []];      // the points of the whole satellite, together and apart
      for (const part of made.parts) for (const [out, ...shapes] of part.pieces) {
        const piece = new Group(), by = {}, met = new Set(); piece.out = V(out); pieces.push(piece); craft.add(piece); for (const [skin, list] of shapes) (by[skin] ??= []).push(...list);
        for (const [skin, list] of Object.entries(by)) {
          const g = new BufferGeometry(), put = (key, size, f) => g.setAttribute(key, new Float32BufferAttribute(list.flatMap(f), size));
          put("position", 3, (t) => t.at.flatMap((p) => { if (!met.has(p)) { met.add(p); clouds.forEach((c, k) => c.push(p.clone().addScaledVector(piece.out, k))); } return [p.x, p.y, p.z]; }));
          put("normal", 3, (t) => t.out.flatMap((n) => [n.x, n.y, n.z])); put("uv", 2, (t) => t.uv?.flat() ?? [0, 0, 0, 0, 0, 0]); put("color", 3, (t) => Array(9).fill(t.tint ?? 1));
          const { picture, ...look } = skins[skin] ?? {}, map = picture ? pictures[picture] ??= PICTURES[picture]() : null, m = new Mesh(g, new MeshStandardMaterial({ ...look, map, emissiveMap: map, envMap: look.envMapIntensity ? scene.environment : null, vertexColors: true, premultipliedAlpha: true, blending: NoBlending })); m.castShadow = m.receiveShadow = true; m.part = part; m.visible = skin !== "hit"; meshes.push(m); piece.add(m);
        }
        const [low, high] = ends([...met]); part.size = Math.max(part.size ?? 0, low.distanceTo(high));
      }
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
