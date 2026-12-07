<div align="center">

# 👟 Shoe Configurator

**Design your own sneaker in 3D, right in the browser.**

Pick a model, colour every single part, save your favourites and export them as PNG.

### [▶ Open the live app](https://ybenb.github.io/shoe-configurator/)

![Three.js](https://img.shields.io/badge/Three.js-r187-000000?logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Forma](https://img.shields.io/badge/3D%20modelling-Forma-7ae08c)
![GitHub Pages](https://img.shields.io/badge/hosted%20on-GitHub%20Pages-222?logo=github)

<img src="docs/runner.png" alt="Retro Runner in triple white" width="720" />

</div>

---

## ✨ Features

| | Feature | What it does |
|---|---|---|
| 👟 | **3 models** | Switch between **Retro Runner**, **High Top** and **Slip-On** |
| 🎨 | **Colour every part** | 15 parts: mesh base, mudguard, heel overlay, eyestay, side stripe, collar, tongue, tongue label, laces, eyelets, heel tab, lining, midsole, air window, outsole |
| 🖱️ | **Interactive 3D** | Drag to rotate, scroll to zoom, click a part on the shoe to select it |
| 📸 | **Download PNG** | One click saves a screenshot of your current design |
| 💾 | **My designs** | Save designs and reopen them later, with thumbnails (stored in your browser) |
| 🎲 | **Surprise me** | Generates a random colourway, **Reset to white** starts over |

## 🖼️ Gallery

<table>
  <tr>
    <td align="center"><img src="docs/runner.png" width="280" /><br /><b>Retro Runner</b></td>
    <td align="center"><img src="docs/hightop.png" width="280" /><br /><b>High Top</b></td>
    <td align="center"><img src="docs/slipon.png" width="280" /><br /><b>Slip-On</b></td>
  </tr>
</table>

## 🧊 3D modelling with Forma

The next generation of the shoe model is built with **[Forma](https://github.com/wrong-nebula/forma)**, a pure-Rust 3D modelling engine for AI agents (a lightweight alternative to headless Blender).

Instead of drawing the shoe by hand, [`tools/build-model.mjs`](tools/build-model.mjs) describes it with parameters (foot length, width and height profile, toe spring, heel drop) and writes a Forma script. Forma then builds every part as a watertight solid:

```
upper          lofted along the foot from 64 cross-sections
ankle opening  boolean cut along the collar line
overlays       real thin shells (mudguard, heel overlay, eyestay, stripe) with crisp edges
midsole        top-view outline ∩ side profile, with a cut-out air window
outsole        waffle lugs added with batch CSG
export         one GLB file, every part named, ready to colour in the app
```

```bash
npm run model    # generates model/shoe.forma and builds public/models/shoe.glb
```

> **Status:** work in progress. The app currently uses the procedural Three.js models in `src/shoe.js`; the Forma GLB will replace them once all parts pass Forma's strict watertightness check.
> Forma is GPL-3.0 and is only used as a build tool. It is not bundled into the web app.

## 🛠️ Tech stack

- **[Three.js](https://threejs.org/)**: rendering, physically based materials, shadows, part picking
- **[Vite](https://vite.dev/)**: dev server and production build
- **[Forma](https://github.com/wrong-nebula/forma)**: parametric 3D modelling of the next shoe model
- **GitHub Pages**: hosting, served from the `gh-pages` branch

## 🚀 Run locally

```bash
git clone https://github.com/ybenb/shoe-configurator.git
cd shoe-configurator
npm install
npm run dev
```

Open http://localhost:5173/shoe-configurator/

| Command | Description |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Build into `dist/` |
| `npm run deploy` | Build and publish to GitHub Pages (`gh-pages` branch) |
| `npm run model` | Build the 3D model with Forma |

## 📁 Project structure

```
index.html              page layout
src/main.js             scene, UI, screenshots, saved designs
src/shoe.js             procedural 3D shoe models and materials
src/style.css           styles
tools/build-model.mjs   Forma model generator
docs/                   screenshots for this README
```

## 🗺️ Roadmap

- [x] 3D shoe with 15 colourable parts
- [x] Multiple models
- [x] PNG export
- [x] Saved designs gallery
- [ ] Switch to the Forma-built GLB model
- [ ] Materials per part (leather, suede, knit)
- [ ] Share a design via link

---

<div align="center">
<sub>Generic retro runner design. No brand names, logos or trademarks are used.</sub>
</div>
