# Personal site (Paper & Sage)

A one-page personal site for GitHub Pages: plain HTML, CSS and a little JavaScript, no build step.

## Make it yours

1. **`main.js`**: set `githubUser` to your GitHub username. The Projects folder then loads your public repos (most-starred first, or the ones you list in `featured`). Set `email` too.
2. **`index.html`**: edit the intro, the About text and the "Now" list.
3. **`styles.css`**: colors are at the top (`--paper`, `--ink`, `--sage`, `--mist`, `--sand`, `--slate`, `--terracotta`). Light and dark follow the visitor's system setting.

The ocean current at the top lives in `ocean.js`; its color is set on `#flow` in `styles.css`. It is illustrative, not real data. To turn it off, remove the `ocean.js` line from `index.html`.

`icon.svg` is the browser tab icon, `apple-touch-icon.png` the phone home-screen icon, and `share.png` the picture shown when the link is shared.

## Publish on GitHub Pages

1. Create a public repository named `<username>.github.io`.
2. Add `index.html`, `styles.css`, `main.js`, `ocean.js`, `icon.svg`, `apple-touch-icon.png` and `share.png` to it and push. Change the `2imi9.github.io` addresses at the top of `index.html` to yours.
3. In the repository's **Settings → Pages**, set the source to the `main` branch, root folder.
4. Your site appears at `https://<username>.github.io` within a minute or two.
