# How the 3D models are made

Run these from this folder. You need Python with Pillow and numpy, and Blender 5. Set `THADAM_TRAILS` to the path of Thadam's `app/public/data/trails.json` first.

1. `python fetch.py` downloads height tiles (Terrain Tiles) and satellite tiles (Sentinel-2 cloudless 2016) for each trek.
2. `python prep.py` grades the colours and adds fine surface detail. That detail is decorative; the hill shapes come from the height data.
3. `blender -b -P bake.py -- 1024 <trek>:gold <trek>:dawn` lights each model. The lights are `dawn`, `day`, `gold` and `dusk`.
4. `python tex.py` writes the finished textures to `assets/3d/`.
5. `python export.py` writes the height grid and route for each trek to `out/`. Copy those files to `assets/3d/`.

`exag.json` says how much taller each model is drawn. The site shows the same number under the model, so keep them in step.

The scripts create `tiles/`, `data/`, `bake/` and `out/`. Don't commit those.
