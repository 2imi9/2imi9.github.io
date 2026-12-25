/* The satellites as pictures and as a film, made with Remotion from the same model as the page (model.js). How to run it: see README.
   Everything can be set from the command line, for example --props='{"satellite":"Sentinel-1","ground":"#1d3d47","seconds":20}' */
import { useLayoutEffect, useRef } from "react";
import { AbsoluteFill, Composition, Easing, interpolate, registerRoot, Still, useCurrentFrame, useVideoConfig } from "remotion";
import { stage } from "./model.js";

const RAD = Math.PI / 180;
function Satellite({ satellite, pose }) {      // draws one pose; the same frame always gives the same picture
  const canvas = useRef(null), live = useRef(null), { width, height } = useVideoConfig();
  useLayoutEffect(() => {
    const s = live.current ??= { stage: stage(canvas.current, { preserveDrawingBuffer: true }) };
    if (s.name !== satellite) { s.name = satellite; s.made = s.stage.show(satellite); }
    const [yaw, pitch] = s.made.turn, { turned = 0, dip = 0, ...rest } = pose; s.stage.draw({ width, height, dpr: devicePixelRatio, yaw: (yaw + turned) * RAD, pitch: (pitch + (pitch < 0 ? dip : -dip)) * RAD, ...rest });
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
