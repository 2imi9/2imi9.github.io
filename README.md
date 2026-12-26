# Personal site (Paper & Sage)

A one-page personal site for GitHub Pages: plain HTML, CSS and a little JavaScript, no build step.

## Make it yours

1. **`index.html`**: edit the name, introduction, Experience lines, the project list and the LinkedIn address. The icons under the introduction are one line each; delete a line to drop one. In Plain they are the only contact. The second address under Say hello, and the seal beside the words, are in the `contact` section.
2. **`main.js`**: set `githubUser`, `email` and the projects to list in `featured`. The GitHub and email icons use these too. Descriptions and stars load from GitHub. Until it answers, and when it does not, visitors see the list in `index.html`, so change both.
3. **`styles.css`**: each view has its own colors, at the start of its block. In the color view all sections are folders in one color, `--sea`, with depth lines in `--line`; its paper and ink are at the top of the file. Light and dark follow the visitor's system setting. Nearly all text sizes are in `rem` (`1rem` is normally 16px), so they follow the visitor's own text size.

Visitors can switch between **Color** and **Plain** at the top right; the choice is remembered on their device. New visitors start in Plain; to change that, edit `data-view` on the first lines of `index.html` and the small script in its head. Browsers from before mid-2024 cannot show the color view, so they always get Plain, without the switch. Each view has its own block at the end of `styles.css`. On paper it is always Plain, normally on one sheet.

The stepped edge between two folders is drawn in CSS: `--step` is its height, `--gap` the strip of paper between folders, and `--k` how far along the step sits. The `margin-inline` of `main` is the paper on the left and the right of the folders: it grows with the window, and the satellites at the top follow it.

The ocean current at the top lives in `ocean.js`; its color is set on `#flow` in the color block of `styles.css`. It is illustrative, not real data. To turn it off, remove the `ocean.js` line from `index.html`.

`photo.jpg` is the portrait beside the name, `icon.svg` the browser tab icon, `apple-touch-icon.png` the phone home-screen icon, and `share.png` the picture shown when the link is shared; it repeats the line under the name.

## Opening

In the color view two satellites float below the introduction, joined by one line. The words stand at the top, as in the plain view, so they do not jump when someone switches. The satellites take what is left of the first screen and keep the same margins on the left and on the right as the folders below. They come in from both sides, and the loop of the line grows while they do. Visitors can grab and turn them; left alone, they float back.

`opening.js` uses the satellites of the folder below. `NAMES` says which two, and `WIDE` and `TALL` say where they float on a wide and on a narrow screen, how high the loop of the line is (`loop`) and how far it hangs (`sag`). In `styles.css`, `--signal` is the color of the line, the `min-height` of `.intro` says how much of the first screen the introduction and the satellites fill together, the `height` of `.float` how high the satellites' picture is on phones, and the `margin-inline` of `main` how much space the folders and the satellites leave on both sides. The line is only a picture: real satellites are not tied together. To drop the opening, delete `<div class="float">` and the `opening.js` line in `index.html`.

## Sea floor

In the color view one map lies behind all folders: the real sea floor from Boston Harbor and Cape Cod, past the canyons at the edge of the shelf, down to the deep Atlantic. There is a line every 20 m down to 200 m, and every 200 m below that. The deepest parts are smoothed, and it is not for navigation.

`sea/make.py` draws it from ETOPO 2022 (NOAA National Centers for Environmental Information, public domain); the file it needs is named at its top. For another piece of sea, change the four numbers in the line that starts with `NORTH`. To drop the map and keep the color, delete `<div class="floor"></div>` and the `sea.js` line from `index.html`.

## Kelp

The kelp in the card of the kelpcheck project is drawn live by `kelp.js`, only in the color view. It is the KelpCheck README banner: always the whole picture, with the same canopy, the same strokes and the same tempo, only smaller. The white title is the `<text>` inside `.kelp` in `index.html`. It stands where the banner has it, in the page's own letters; if you change it, change the `aria-label` beside it too. Its size and shadow are set under `.kelp` in `styles.css`. The README dims the kelp behind its title; here it has 80% of its full color. To change that, edit `opacity` there (1 is the full color, .5 is the README's). `LOOP` at the top of `kelp.js` sets how slowly it moves. `kelp/still.webp` is shown when a browser cannot draw it, and `kelp/make.py` makes the pictures it uses. To drop it, or when `kelpcheck` leaves `featured`, delete `<div class="kelp" …>…</div>` with the title in it, the photo credit in the footer and the `kelp.js` line from `index.html`.

## The seal

The seal beside Say hello, in the color view, pats its belly by itself, round after round, as long as it can be seen. Click it, tap it or press Enter on it, and it closes its eyes, pats harder and bounces. It is a small drawing inside `index.html`, not a picture file: `seal.js` moves every point of it, so that the whole body wobbles like one soft piece. It lies on the line of the words and is as high as their letters; its size stands at `.seal` in `styles.css`. The numbers at the top of that file say how fast it wobbles, how soon it comes to rest, how far a pat pushes, how high it hops, and how many pats and how long a pause its own rounds have (`ROUNDS`, `PAUSE`). For visitors who asked their device for less motion it only closes its eyes. To drop it, delete the button with the class `seal` and the `seal.js` line from `index.html`.

## Satellites

Sentinel-1, Sentinel-2, Sentinel-3 and Landsat 8 in 3D, in the color view. Visitors can turn them, look closer, point at or tap a part, and take them apart, with a mouse, a finger or the keyboard. A click on the satellite's own name brings back the first view. The model loads only when the folder comes near, and never in Plain. The big name behind it comes from `data-poster` in `index.html`, where a space starts the second row; its letters drift apart together with the satellite. Its font is Archivo, wide and heavy, with one slanted cut in most letters: `.poster` in `styles.css`. `satellite.js` loads only the letters the names need.

- `satellite/model.js` builds all four from simple shapes, in metres, with about 55,000 triangles each. To change what a part says, edit its `does`. The color and the shine of the surfaces are in `SKINS`, the gold of each satellite's foil in `AMBER` just below.
- `satellite/foil.webp`, `light.webp` and `cells.webp` make the surfaces look real: the creases of the foil, the room that the metal mirrors, and the solar cells. `satellite/make.py` makes them from four free files; it says at the top where to get them. If one is missing, the satellite is drawn without it.
- `satellite.js` handles the visitor. `TURN` is how many seconds one slow turn takes, `DIP` how far it tips meanwhile to show its other side.
- `satellite/three.min.js` is [three.js](https://threejs.org) r188 (MIT), cut down to the names that `satellite/model.js`, `opening.js` and `model/film.js` use. To rebuild it, run `npm i three@0.188.0`, write those names into a file as `export { … } from "three"` and run `npx esbuild that-file.js --bundle --minify --format=esm --legal-comments=inline --outfile=three.min.js`.
- The `.webp` pictures show until the model runs, and wherever it cannot.

To drop a satellite, delete its line in the list in `index.html`. For Sentinel-2, which comes first, also give another line `aria-pressed="true"` and put its picture and words into the `<img>` above the list. To drop all of them, delete the `satellites` section and the `satellite.js` line. Keep the `satellite` folder: the opening and the film below use it too.

**How true they are.** The sizes of the Sentinels were measured in the official drawings, good to a few centimetres, and those of Landsat in NASA's 3D models and in photos. The parts, the surfaces and their colors follow photos of the real satellites. The solar cells are photographed: 24 cells of another satellite, SAC-D, which carried NASA's Aquarius, set one by one in the size and number that each satellite has. The foil is not a scan of the real thing, because no free one could be found: its creases come from a photo of folded paper, made steeper, and it mirrors a photographed studio, not space. Sentinel-1 is shown with the ship antennas that 1C and 1D carry; 1A and 1B have none. Sentinel-3 has the silver radar cover that 3A, 3B and 3C carry. The black arm of its wing is drawn a little lighter than it is, so that it shows on the dark page. Landsat 8 and 9 are near twins; the model shows 8, in gold foil, and 9 wears silver.

Some things no drawing or photo shows clearly, so they are guesses: where each crease runs, how far each solar wing is turned at the moment shown, the way some cables run, how many bolts some rings have, where the small thrusters point, and the depth of some openings. On Sentinel-1 also the mirrors behind the rear frame and the wires on the back of the wings; on Sentinel-2 the arm of the wing, whose back is left plain; on Sentinel-3 the feed under the radar cover, the exact place of the camera's window and of a short tube beside the thermometer, and the back of the wing, which is left plain; on Landsat the depth of the small foil boxes and the rear end, which follows photos of Landsat 9. A few small parts are left out.

Sources:

- Official drawings of [Sentinel-1](https://sentiwiki.copernicus.eu/__attachments/a_8733b58dc78d65f230f9e34a84ae66c11ba4d8b7cf8130813ab091b297120c83/GMV-CPOD3-TN-0025-v2.1-Sentinel-1-properties-for-GNSS-POD.pdf), [Sentinel-2](https://sentiwiki.copernicus.eu/__attachments/a_ba1d81b1ffd7383ee15fa137c66b33987819ccc270a6bd89a404463beb7b4155/GMV-CPOD3-TN-0026-v2.1-Sentinel-2-properties-for-GNSS-POD.pdf) and [Sentinel-3](https://sentinels.copernicus.eu/documents/247904/322310/GMV-CPOD-TN-0027_v2.0_Sentinel-3+properties+for+GPS+POD.pdf), and the SentiWiki pages of [Sentinel-1](https://sentiwiki.copernicus.eu/web/s1-mission), [Sentinel-2](https://sentiwiki.copernicus.eu/web/s2-mission) and [Sentinel-3](https://sentiwiki.copernicus.eu/web/s3-mission).
- NASA's 3D models of [Landsat 8](https://assets.science.nasa.gov/content/dam/science/cds/3d/resources/model/landsat-8/Landsat%208.glb) and [Landsat 9](https://science.nasa.gov/3d-resources/landsat-9), used only to measure, and its pages about [Landsat 8](https://science.nasa.gov/mission/landsat-8/) and [Landsat 9](https://science.nasa.gov/mission/landsat-9/).
- eoPortal on [Sentinel-1](https://www.eoportal.org/satellite-missions/copernicus-sentinel-1), [Sentinel-3](https://www.eoportal.org/satellite-missions/copernicus-sentinel-3), [Landsat 8](https://www.eoportal.org/satellite-missions/landsat-8-ldcm) and [Landsat 9](https://www.eoportal.org/satellite-missions/landsat-9).
- Photos, only measured and looked at: NASA's of Landsat 8 ([cold side](https://images-assets.nasa.gov/image/2013-1158/2013-1158~orig.jpg), [sky side](https://images-assets.nasa.gov/image/2013-1152/2013-1152~large.jpg), [Earth side](https://images-assets.nasa.gov/image/2013-1156/2013-1156~large.jpg)) and of its [solar wing](https://images.nasa.gov/details/KSC-2012-6522), and of [Landsat 9 from below](https://images-assets.nasa.gov/image/KSC-20210712-PH-ANM01_0163/KSC-20210712-PH-ANM01_0163~large.jpg), and ESA's of [Sentinel-1D](https://www.esa.int/ESA_Multimedia/Images/2025/10/Sentinel-1D_spacecraft_with_AIS_antennas), [Sentinel-2C](https://www.esa.int/ESA_Multimedia/Images/2021/08/Sentinel-2C_ready_for_electromagnetic_compatibility_testing) and Sentinel-3 ([3A in the cleanroom](https://www.esa.int/media/sentinel-3a-in-the-cleanroom), [3B](https://www.esa.int/media/sentinel-3b-atop-rockot-upper-stage) and [3C](https://www.esa.int/ESA_Multimedia/Images/2026/09/FLEX_and_Sentinel-3C_being_sealed_from_view) on their rockets).

## How a geospatial foundation model works

A film in 3D, in the color view, drawn live with three.js. Visitors can stop it, go to any step, turn it, and point at or tap a patch to see what it attends to. On the last map, pointing at a place lights up all ground of the same kind. The film loads only when it comes near, and never in Plain.

It shows one example of the kind OlmoEarth-v1-Base was pretrained with (masked image modeling), played with the real model on 400 m of Boston by the Charles River. The images are real, and so are the masked tokens (the released masking rule, an ordinary draw), what the model attends to, its predictions before and after pretraining, its weights at both ends of it, and the embeddings at the end.

The words are those of the OlmoEarth papers ([v1](https://arxiv.org/abs/2511.13655), [v1.2](https://arxiv.org/abs/2605.20804)). What each step shows:

- **Input**: images from one year, one timestep per season, from three satellite modalities, Sentinel-1, Sentinel-2 and Landsat. Their bands form six bandsets, one for each layer of a stack; each stack is one timestep. The papers form bandsets by resolution: Sentinel-2 color (with near-infrared), infrared and haze are its 10 m, 20 m and 60 m bands; Landsat gray is its 15 m band, Landsat color and heat its 30 m ones.
- **Mask**: every patch of every bandset and timestep is one token, 80 m wide, 600 in all. 193 stay visible to the encoder, 195 are masked and become the targets, and 212 are ignored in this example. The ignored ones leave the picture, the masked ones turn over. This is modality-aware masking: here Sentinel-1 radar and Landsat color and heat are only input, Sentinel-2 haze and Landsat gray only targets, and Sentinel-2 color and infrared both.
- **Encode**: the visible tokens attend to each other across space, time and modalities.
- **Decode**: the decoder predicts the latents of the masked tokens from the visible ones.
- **Loss**: modality patch discrimination. A prediction should be closer to its own target than to the other targets of the same modality. The target is the real patch, sent through a frozen random projection.
- **Train**: the loss updates the weights. Shown are weights of the projection from patches to tokens.
- **Embed**: after pretraining only the encoder is used, and nothing is masked.

Good to know:

- **The satellites** paint real pictures of the city: Landsat its summer heat, Sentinel-1 the mean of its four radar pictures, Sentinel-2 its summer colors. They fly the way they flew when these pictures were taken: Landsat and Sentinel-2 to the south-southwest, Sentinel-1 to the north-northwest. But they are drawn far too large, never come so close together, and do not drop squares of picture. Landsat's picture ends in the southwest of the city, so it fades out there.
- Four timesteps are shown; the model takes up to twelve. In pretraining it must also predict six derived maps that are never its input, such as land cover and elevation; they are left out here, and so is the second loss, the instance contrastive loss.
- **Lines** go to the six tokens that a token attends to most, averaged over heads and layers (for visible tokens the encoder's middle layers, 3 to 9 of 12; for masked ones the decoder). Without one of these six, a prediction changes about 25 times as much as without an average token.
- **Mosaics** of 4 × 4 cells stand for latents, targets and embeddings, which are lists of 768 numbers: one cell for each of the sixteen directions in which these lists differ most, from teal (low) to orange (high). All mosaics are drawn equally strong, because the loss compares directions (cosine similarity), not lengths.
- **The weights** in the step Train are 96 of the 768 filters, 8 × 8 pixels each, that project a patch of Sentinel-2's blue, green, red and infrared bands into a token. They are the 96 strongest after pretraining (largest sum of squares), in the model's own order, each shown in the band that counts most in it after pretraining: the same filters, bands and scale before and after, and nothing smoothed. Both ends are real, and the noise is this very model's start, of which the release still holds a copy. The way between them is a blend, and which prediction changes which filter is made up. In training the loss changes nearly all weights a little at every step, and it took 667,200 steps on 285,288 samples from around the world, not this one example.
- **Right**, the orange frame in the steps Loss and Train, means that a prediction is closer to its own target than to every other target of the same modality. After pretraining 67 of 195 are right (34%), before it 1, and pure chance would give 2. Over 60 draws at the same place it is 32% after and 1% before.
- "At first" is the model as it starts, with a decoder that has learned nothing. Only these first predictions and the last ones were computed; the order in which they change and the right ones light up is made up.
- The Landsat files were turned back to the scale the model was trained on (Level-2 to Level-1). Three bands are not in them, so stand-ins were used: the gray band is the mean of green and red, the cloud band is constant, and the second heat band is worked out from the first.
- The embeddings at the end describe patches of 80 m from all three modalities, averaged over timesteps, bandsets and modalities. Those in Places come from a single Sentinel-2 image, at 10 m. Both share the same groups, colors and names, and agree on 90% of the patches where one kind of ground clearly prevails.

`model/film.js` is the film; its steps, times and sentences are at the top. The names of the steps stand in `index.html` too; change both. `model.js` handles the visitor. `model/lesson.json` holds what the model did, `model/weights.webp` its weights, `model/sheets.webp` the patches, and `model/boston.webp` and `model/scans.webp` what the satellites paint. To make the data again, run `scenes.py`, `pictures.py` and `lesson.py` in `model/`, in that order; each file says how at the top. Another place needs changes in all three and in `film.js`. To drop the film, delete the `model` section and the `model.js` line from `index.html`.

## Still pictures and videos

Both 3D scenes can be turned into pictures and videos with [Remotion](https://www.remotion.dev), from the same code as the page. Copy the folders `model` and `satellite` into a new folder and run this there once (the first run also downloads a small browser for Remotion, about 90 MB):

```
npm i remotion @remotion/cli @remotion/three @react-three/fiber@8 react@18 react-dom@18 three@0.188.0
```

Then, for the film and its still picture:

```
npx remotion render model/film.jsx film film.mp4 --gl=angle --crf=24
npx remotion still model/film.jsx picture still.png --gl=angle --scale=1.5
```

The video ends on the finished map. With `--props='{"loop":true}'` it turns back into the blank city instead, as on the page, and can be repeated without a cut.

And for one turn of a satellite and its still picture:

```
npx remotion render satellite/film.jsx film sentinel-1.mp4 --gl=angle --props='{"satellite":"Sentinel-1","ground":"#b7d0cd","seconds":14}'
npx remotion still satellite/film.jsx picture sentinel-1.png --gl=angle --scale=2 --props='{"satellite":"Sentinel-1"}'
```

Save the still pictures as `.webp`; they show until the 3D scene runs, and wherever it cannot.

## Places

The map changes from one place to the next, tile by tile. Each map puts Sentinel-2 satellite tiles beside the same city as OlmoEarth-v1-Base embeds it, at 10 m per pixel. The embeddings are real. Colors are 8 groups of similar pixels, set by Boston and reused for every city (the two open-water groups share one color); a faint grid left by the model's windows is removed first.

To add a place:

1. Add its center and a clear Sentinel-2 scene to `maps/places.json`.
2. Run `get.py`, `embed.py`, `color.py` and `compose.py` in `maps/`, in that order. Each file says how at the top. Save the result as `places/CITY.webp`.
3. Add one line to the list in `index.html`, with the university or employer and the years. The last line is where you live now.

The model only gives embeddings; `color.py` sorts them into groups. The names in the legend (homes, water, runways and so on) were given by looking at what each group covers in both cities.

## Credits and licenses

Contains modified Copernicus Sentinel data 2026. Landsat data courtesy of the U.S. Geological Survey.
The film's radar pictures are Sentinel-1 data processed by [Catalyst](https://catalyst.earth) and hosted by Microsoft Planetary Computer, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); they are cropped, recolored and, for the large picture of Boston, averaged over four dates.
The maps, `maps/groups.npz` and `model/lesson.json` are made with OlmoEarth-v1-Base by Ai2, and `model/weights.webp` is a small part of it, under the [OlmoEarth Artifact License](https://huggingface.co/allenai/OlmoEarth-v1-Base/blob/main/LICENSE.txt). As its Section 2 requires, they may not be used for military or defense purposes, including intelligence gathering, surveillance and policing, or for extracting raw materials from the earth, including oil, gas, minerals, mining and deforestation.
The satellites' solar cells are cut out of a photo by NASA ([KSC-2011-3227](https://images.nasa.gov/details/KSC-2011-3227), NASA/VAFB), then straightened and cleaned; keep "NASA" in the footer and in the credits of the film, and name it when you share a video of a satellite. NASA has no part in this page and does not endorse it.
The creases of their foil come from [Paper003](https://ambientcg.com/a/Paper003) and [Foil002](https://ambientcg.com/a/Foil002) by ambientCG, and what their metal mirrors from [studio_small_09](https://polyhaven.com/a/studio_small_09) by Sergej Majboroda at Poly Haven (all three CC0).
The style of the maps is inspired by Anton Elfilter's collage posters.
The kelp is drawn from an aerial photo © Ralph Pace; keep that credit in the footer. The stroke idea follows living-ascii by yusen-dev (MIT).
GitHub icon from [Octicons](https://github.com/primer/octicons) (© GitHub Inc., MIT), LinkedIn icon from Simple Icons (CC0).

## Publish on GitHub Pages

1. Create a public repository named `<username>.github.io`.
2. Add `index.html`, `styles.css`, `main.js`, `opening.js`, `ocean.js`, `sea.js`, `kelp.js`, `satellite.js`, `model.js`, `seal.js`, `photo.jpg`, `icon.svg`, `apple-touch-icon.png`, `share.png` and the folders `sea`, `kelp`, `satellite`, `model`, `places` and `maps` to it and push. Change the `2imi9.github.io` addresses at the top of `index.html` to yours.
3. In the repository's **Settings → Pages**, set the source to the `main` branch, root folder.
4. Your site appears at `https://<username>.github.io` within a minute or two.
