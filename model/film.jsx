/* The film as a video and as pictures, made with Remotion and @remotion/three from the same scene as the page (film.js). How to run it: see README.
   Everything can be set from the command line, for example --props='{"dark":true}' */
import { useEffect, useState } from "react";
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot, Still, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame } from "@react-three/fiber";
import { WebGLRenderer, NeutralToneMapping } from "../satellite/three.min.js";
import { ready, work } from "../satellite/model.js";
import { film as open, STEPS, SECONDS, END, sentence } from "./film.js";
import lesson from "./lesson.json";
import sheets from "./sheets.webp";
import ground from "./boston.webp";
import scans from "./scans.webp";
import weights from "./weights.webp";

const picture = (src) => new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = fail; i.src = src; });
const renderer = (canvas) => new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });      // the page's own copy of three.js draws, here too

function Shot({ film, t, width, height, dark }) {      // one moment: the same time always gives the same picture
  useFrame(({ gl }) => { gl.toneMapping = NeutralToneMapping; if (!film.lit) { film.light(gl); film.crew.forEach(film.join); film.lit = true; } film.draw(t, { width, height, dpr: gl.getPixelRatio(), dark }); gl.render(film.scene, film.camera); }, 1);
  return null;
}
function Scene({ t, width, height, dark }) {
  const [film, setFilm] = useState(), [wait] = useState(() => delayRender("pictures"));
  useEffect(() => { Promise.all([...[sheets, ground, scans, weights].map(picture), ready]).then(async ([sheets, ground, scans, weights]) => { const film = open({ lesson, sheets, ground, scans, weights }); film.crew = await Promise.all(film.fleet.map(work)); setFilm(film); continueRender(wait); }); }, [wait]);
  return film ? <ThreeCanvas width={width} height={height} gl={renderer}><Shot {...{ film, t, width, height, dark }} /></ThreeCanvas> : null;
}

const Picture = ({ t, dark }) => { const { width, height } = useVideoConfig(); return <Scene {...{ t, width, height, dark }} />; };      // see-through background: the still on the page

const soft = "linear-gradient(#0000, #000 62px calc(100% - 62px), #0000)";      // the scene fades out above and below, as on the page
function Film({ dark, loop }) {      // the whole film, with the sentence, the line of time and the credits below
  const t = Math.min(useCurrentFrame() / useVideoConfig().fps, loop ? SECONDS : END), { width, height } = useVideoConfig(), n = STEPS.findLastIndex((s) => s.at <= t), end = STEPS[n + 1]?.at ?? END, at = (n + Math.min(1, (t - STEPS[n].at) / (end - STEPS[n].at))) / STEPS.length, [ink, sea] = dark ? ["#f3ebe8", "#1f4147"] : ["#363636", "#b7d0cd"];
  const [wait] = useState(() => delayRender("letters")); useEffect(() => { const l = document.createElement("link"), go = () => document.fonts.ready.then(() => continueRender(wait)); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;600&display=block"; l.onload = () => Promise.all([400, 600].map((w) => document.fonts.load(`${w} 40px "Hanken Grotesk"`))).then(go, go); l.onerror = go; document.head.append(l); }, [wait]);
  return <AbsoluteFill style={{ background: sea, color: ink, fontFamily: '"Hanken Grotesk", Helvetica, sans-serif' }}>
    <div style={{ position: "absolute", top: 20, left: 0, WebkitMaskImage: soft, maskImage: soft }}><Scene {...{ t, width, height: height - 280, dark }} /></div>
    <div style={{ position: "absolute", left: 200, right: 200, bottom: 146 }}>
      <div style={{ fontSize: 42, lineHeight: 1.3, marginBottom: 26 }}>{sentence(t)}</div>
      <div style={{ position: "relative", height: 3, background: `linear-gradient(${ink} 0 0) 0 / ${at * 100}% 100% no-repeat, ${ink}55` }}>
        {STEPS.map((s, i) => <div key={s.name} style={{ position: "absolute", left: `${i * 100 / STEPS.length}%`, top: -6, marginLeft: -7, width: 15, height: 15, borderRadius: 9, background: ink }}><div style={{ position: "absolute", top: 22, left: 7, fontSize: 26, fontWeight: i === n ? 600 : 400 }}>{s.name}</div></div>)}
      </div>
    </div>
    <div style={{ position: "absolute", left: 200, right: 200, bottom: 24, fontSize: 19, lineHeight: 1.4, opacity: .8 }}>Real images. Predictions, weights and embeddings from OlmoEarth-v1-Base by Ai2 (OlmoEarth Artifact License, huggingface.co/allenai/OlmoEarth-v1-Base). Contains modified Copernicus Sentinel data 2026 (radar processed by Catalyst, CC BY 4.0) and Landsat data courtesy of the U.S. Geological Survey. Solar cells: NASA.</div>
  </AbsoluteFill>;
}

registerRoot(() => <>
  <Still id="picture" component={Picture} width={1400} height={520} defaultProps={{ t: 36.6, dark: false }} />
  <Composition id="film" component={Film} width={1920} height={1080} fps={30} durationInFrames={SECONDS * 30} defaultProps={{ dark: false, loop: false }} />
</>);
