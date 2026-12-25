/* The satellites as pictures and as a film, made with Remotion from the same model as the page (model.js). How to run it: see README.
   Everything can be set from the command line, for example --props='{"satellite":"Sentinel-1","ground":"#1d3d47","seconds":20}' */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Composition, continueRender, delayRender, Easing, interpolate, registerRoot, Still, useCurrentFrame, useVideoConfig } from "remotion";
import { stage, work } from "./model.js";

const RAD = Math.PI / 180;
function Satellite({ satellite, pose }) {      // draws one pose; the same frame always gives the same picture
  const canvas = useRef(null), live = useRef(null), { width, height } = useVideoConfig(), [made, setMade] = useState(), [wait] = useState(() => delayRender("pictures"));
  useEffect(() => { let on = true; work(satellite).then((made) => { if (on) setMade(made); continueRender(wait); }); return () => { on = false; }; }, [satellite, wait]);
  useLayoutEffect(() => {
    if (!made) return;
    const s = live.current ??= { stage: stage(canvas.current, { preserveDrawingBuffer: true }) };
    if (s.made !== made) { s.made = made; s.stage.show(made); }
    const [yaw, pitch] = made.turn, { turned = 0, dip = 0, ...rest } = pose; s.stage.draw({ width, height, dpr: devicePixelRatio, yaw: (yaw + turned) * RAD, pitch: (pitch + (pitch < 0 ? dip : -dip)) * RAD, ...rest });
  });
  return <canvas ref={canvas} style={{ width, height }} />;
}

const Picture = ({ satellite }) => <Satellite satellite={satellite} pose={{}} />;      // see-through background: the still on the page

function Film({ satellite, ground, apart, dip }) {      // one slow turn that tips to show the other side; the parts drift apart and come back; the last frame meets the first
  const t = useCurrentFrame() / useVideoConfig().durationInFrames, ease = { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" };
  return <AbsoluteFill style={{ background: ground }}><Satellite satellite={satellite} pose={{ turned: t * 360, dip: dip * (1 - Math.cos(t * 2 * Math.PI)) / 2, apart: apart * interpolate(t, [.12, .4, .6, .88], [0, 1, 1, 0], ease) }} /></AbsoluteFill>;
}

registerRoot(() => <>
  <Still id="picture" component={Picture} width={816} height={380} defaultProps={{ satellite: "Sentinel-2" }} />
  <Composition id="film" component={Film} width={1920} height={1080} fps={30} durationInFrames={420} defaultProps={{ satellite: "Sentinel-2", ground: "#b7d0cd", apart: 1, dip: 44, seconds: 14 }}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.seconds * 30) })} />
</>);
