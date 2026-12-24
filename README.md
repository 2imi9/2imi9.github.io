# Personal site (Paper & Sage)

A one-page personal site for GitHub Pages: plain HTML, CSS and a little JavaScript, no build step.

## Make it yours

1. **`index.html`**: edit the name, introduction, Experience lines and LinkedIn address. The icons under the introduction are one line each; delete a line to drop one. In Plain they are the only contact.
2. **`main.js`**: set `githubUser`, `email` and the projects to list in `featured`. The GitHub and email icons use these too. Descriptions and stars load from GitHub.
3. **`styles.css`**: page colors are at the top. In the color view each section is a folder: the moving kelp first, then `--sand`, `--sage`, `--sand` again for the satellites, `--mist` and `--char`. Light and dark follow the visitor's system setting.

Visitors can switch between **Color** and **Plain** at the top right; the choice is remembered on their device. New visitors start in Plain; to change that, edit `data-view` on the first lines of `index.html` and the small script in its head. Each view has its own block at the end of `styles.css`.

The stepped edge between two folders is drawn in CSS: `--step` is its height, `--gap` the strip of paper between folders, and `--k` how far along the step sits. The cut-out shapes in `shapes/` are pieces of the Boston and Cleveland maps, shown as satellite photo, OlmoEarth embedding and infrared, cut along the same stepped line. `maps/shapes.py` draws them.

The kelp in the first folder is drawn live by `kelp.js`, only in the color view. It is the KelpCheck README banner without its title: the same canopy and strokes, moving half as fast, in the full color they have before the README dims them behind its title. It is shown at 80% opacity, so a little of the page shows through. To change that, edit `opacity` under `.kelp` in `styles.css` (1 is the full color). `LOOP` at the top of `kelp.js` sets how slowly it moves. `kelp/still.webp` is shown when a browser cannot draw it, and `kelp/make.py` makes the pictures it uses. To drop it, delete the `kelp` section, the photo credit in the footer and the `kelp.js` line from `index.html`.

The ocean current at the top lives in `ocean.js`; its color is set on `#flow` in `styles.css`. It is illustrative, not real data. To turn it off, remove the `ocean.js` line from `index.html`.

`photo.jpg` is the portrait beside the name, `icon.svg` the browser tab icon, `apple-touch-icon.png` the phone home-screen icon, and `share.png` the picture shown when the link is shared.

## Satellites

Sentinel-1 and Sentinel-2 in 3D, in the color view. Visitors can turn them, look closer, point at or tap a part, and take them apart, with a mouse, a finger or the keyboard. A click on the satellite's own name brings back the first view. The model loads only when the folder comes near, and never in Plain.

- `satellite/model.js` builds both from simple shapes, in metres. To change what a part says, edit its `does`.
- `satellite.js` handles the visitor. `TURN` is how many seconds one slow turn takes, `DIP` how far it dips meanwhile to show its underside.
- `satellite/three.min.js` is [three.js](https://threejs.org) r188 (MIT), cut down to the names at the top of `model.js`. To rebuild it, run `npm i three@0.188.0`, write those names into a file as `export { … } from "three"` and run `npx esbuild that-file.js --bundle --minify --format=esm --legal-comments=inline --outfile=three.min.js`.
- `satellite/sentinel-1.webp` and `sentinel-2.webp` show until the model runs, and wherever it cannot.

The sizes were measured in the official drawings, good to a few centimetres, and the surfaces follow photos of the real satellites. The solar cells are a little greener than the real, nearly black ones, to match the page. A few spots that no photo shows clearly are guesses, such as the mirrors behind Sentinel-1's rear frame and the arm of Sentinel-2's wing. Sources: the official drawings of [Sentinel-1](https://sentiwiki.copernicus.eu/__attachments/a_8733b58dc78d65f230f9e34a84ae66c11ba4d8b7cf8130813ab091b297120c83/GMV-CPOD3-TN-0025-v2.1-Sentinel-1-properties-for-GNSS-POD.pdf) and [Sentinel-2](https://sentiwiki.copernicus.eu/__attachments/a_ba1d81b1ffd7383ee15fa137c66b33987819ccc270a6bd89a404463beb7b4155/GMV-CPOD3-TN-0026-v2.1-Sentinel-2-properties-for-GNSS-POD.pdf), the [Sentinel-1](https://sentiwiki.copernicus.eu/web/s1-mission) and [Sentinel-2](https://sentiwiki.copernicus.eu/web/s2-mission) pages of SentiWiki, and [eoPortal](https://www.eoportal.org/satellite-missions/copernicus-sentinel-1).

The still pictures are made from the same model with [Remotion](https://www.remotion.dev), and so is a short film of one turn. Copy `model.js`, `three.min.js` and `film.jsx` into a folder, run `npm i remotion @remotion/cli react react-dom` there, then run these and save the still as `.webp` (the first run downloads a small browser for Remotion, about 90 MB):

```
npx remotion still film.jsx picture sentinel-1.png --scale=2 --gl=angle --props='{"satellite":"Sentinel-1"}'
npx remotion render film.jsx film sentinel-1.mp4 --gl=angle --props='{"satellite":"Sentinel-1","ground":"#cebeb5","seconds":14}'
```

To drop the satellites, delete the `satellites` section and the `satellite.js` line from `index.html`.

## Places

The map changes from one place to the next, tile by tile. Each map puts Sentinel-2 satellite tiles beside the same city as OlmoEarth-v1-Base embeds it, at 10 m per pixel. The embeddings are real. Colors are 8 groups of similar pixels, set by Boston and reused for every city (the two open-water groups share one color); a faint grid left by the model's windows is removed first.

To add a place:

1. Add its center and a clear Sentinel-2 scene to `maps/places.json`.
2. Run `get.py`, `embed.py`, `color.py` and `compose.py` in `maps/`, in that order. Each file says how at the top. Save the result as `places/CITY.webp`.
3. Add one line to the list in `index.html`. The last line is where you live now.

The model only sorts pixels into groups. The names in the legend (homes, water, runways and so on) were given by looking at what each group covers in both cities.

Contains modified Copernicus Sentinel data 2026.
The maps, the cut-out shapes and `maps/groups.npz` are made with OlmoEarth-v1-Base by Ai2, under the [OlmoEarth Artifact License](https://huggingface.co/allenai/OlmoEarth-v1-Base/blob/main/LICENSE.txt). As its Section 2 requires, they may not be used for military or defense purposes, including intelligence gathering, surveillance and policing, or for extracting raw materials from the earth, including oil, gas, minerals, mining and deforestation.
The style is inspired by Anton Elfilter's collage posters.
The kelp is drawn from an aerial photo © Ralph Pace; keep that credit in the footer. The stroke idea follows living-ascii by yusen-dev (MIT).
GitHub icon from [Octicons](https://github.com/primer/octicons) (© GitHub Inc., MIT), LinkedIn icon from Simple Icons (CC0).

## Publish on GitHub Pages

1. Create a public repository named `<username>.github.io`.
2. Add `index.html`, `styles.css`, `main.js`, `ocean.js`, `kelp.js`, `satellite.js`, `photo.jpg`, `icon.svg`, `apple-touch-icon.png`, `share.png` and the folders `places`, `shapes`, `kelp`, `satellite` and `maps` to it and push. Change the `2imi9.github.io` addresses at the top of `index.html` to yours.
3. In the repository's **Settings → Pages**, set the source to the `main` branch, root folder.
4. Your site appears at `https://<username>.github.io` within a minute or two.
