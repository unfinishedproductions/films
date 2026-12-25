# Taxi Wars — 1928 Chicago (Modular GitHub Build)

This folder contains the clean, GitHub-friendly modular version of **Taxi Wars (1928 Chicago)** — extracted from the single-file development build with **zero loss of architectural, texture, or gameplay detail**, zero base64 textures in HTML/JS, and **every single file strictly under 25 MB**.

## Directory Structure
- `index.html` — Lightweight HTML entry shell (~18 KB)
- `css/style.css` — Game HUD, menu, and Dev Panel styles
- `vendor/` — Bundled `three.module.js` and `clipper.js`
- `js/data-loader.js` — Parallel JSON dataset & texture manifest loader
- `js/main.js` — Full 1928 Chicago procedural engine, Wacker Drive, North Bank, bridges, LOD/occlusion culler, Dev Mode 3D Historical Photo Overlay (`Shift+P`), and gameplay runtime
- `data/` — Split city & terrain datasets (`net.json`, `bldg.json`, `rail_north.json`, `country.json`, `park.json`, `drawn_data.json`, `fade.json`, `horse_data.json`, `recipes.json`, `yard_design.json`, `sign_falls.json`, `hamlets.json`, `fabrics_manifest.json`)
- `assets/fabrics/` — Individual `.webp` character textures (decoded from base64)
- `assets/textures/` — World map, foliage & swatch textures (`.jpg` / `.webp`)
- `assets/models/` — Binary 3D models (`rocketbox.bin.gz`, `cab_*.glb`, `hollow.glb.z`)
- `c28/landmarks/` — Cathedral exterior & interior landmark bundles

## Running Locally
Because ES modules and `fetch()` require HTTP, serve the `github/` folder with any static file server (or deploy directly to GitHub Pages):

```bash
python -m http.server 8000
```
Then open `http://localhost:8000/`.

## Dev Mode 3D Historical Photo Overlay
Press **`Shift + P`** (or open **Menu → Developer → 3D Photo**) to load any historical reference photo (file picker, drag-and-drop, or `Ctrl+V` clipboard paste) and project it either as a **3D World-Pinned Plane** (snap to camera & orbit around it in 3D space) or a **Camera-Aligned Overlay** with opacity, swipe wipe, blend modes, and depth-intersect controls.
