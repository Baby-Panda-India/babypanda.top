# babypanda.top

The Baby Panda Treks website: a trek journal plus a page for Thadam, our offline trail companion. It's served by GitHub Pages from `main` at https://babypanda.top.

## Editing

The pages are plain static HTML generated from one data file:

- `_src/treks.py` holds every trek (name, place, range, date, story, facts, Instagram links, approximate map pin).
- `_src/build.py` holds the page templates.
- `_src/photos.json` holds the trek photos: caption, author, licence and source. Leave out the licence for our own pictures and use the reel as the source. Add `pictured` when the photo shows another place, so the card says so. `/credits/` is built from it.
- `_src/routes.json` holds the mapped routes behind the 3D models: distance, heights and climb.
- `_src/3d/` holds the scripts that made the terrain in `assets/3d/`. You only need them to add or change a 3D model.

After changing either file, rebuild and commit the output:

```bash
python _src/build.py
```

The script writes `index.html`, `treks/index.html`, one `treks/<slug>.html` per trek, `credits/index.html` and `404.html`. GitHub Pages' Jekyll ignores `_src/`.

Styles are in `assets/css/site.css` and the interaction script is `assets/js/site.js`. The 3D engine is `assets/js/relief.js` (plain WebGL2, no libraries); it loads only on pages with a model, and a still picture replaces it where WebGL is missing. Visitors who ask for reduced motion get no scroll-driven camera. The trek map lazy-loads MapLibre with OpenFreeMap tiles, which are free and need no API key.

## Adding a trek

Add an entry to `_TREKS` in `_src/treks.py` with the next `num` (BPT number; the list is sorted by it), run the build, and commit.

Without a photo or a route the trek still works: the site shows its number behind the crew photo.
