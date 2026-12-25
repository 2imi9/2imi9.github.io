/* The sea floor off Boston behind the folders of the color view: Boston Harbor and Cape Cod at the top, the canyons at the edge of the shelf, the deep Atlantic at the bottom.
   Real depths, one line every 20 m down to 200 m and every 200 m below that. sea/make.py draws them. Loaded only when the color view is on. */
{
  const sea = document.getElementById("sea"), floor = sea.firstElementChild;
  const seen = new IntersectionObserver(async (notes) => {
    if (!notes.at(-1).isIntersecting) return;
    seen.disconnect();
    try { const r = await fetch("sea/lines.svg"); if (r.ok) floor.innerHTML = await r.text(); } catch { /* the relief alone is fine too */ }
  });
  seen.observe(sea);
}
