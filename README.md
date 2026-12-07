# Shoe Configurator

Design your own sneaker in 3D, right in the browser.

**Live:** https://ybenb.github.io/shoe-configurator/

## Features

- **3 shoe models:** Retro Runner, High Top and Slip-On
- **Colour every part:** mesh base, mudguard, heel overlay, eyestay, side stripe, collar, tongue, laces, eyelets, heel tab, lining, midsole, air window, outsole
- **Interactive 3D:** rotate, zoom, click a part on the shoe to select it
- **Download PNG:** save a screenshot of your current design
- **My designs:** save designs and open them again later (stored in your browser)
- **Surprise me:** random colourway, **Reset to white** to start over

## Tech

- [Three.js](https://threejs.org/) for rendering, the shoe geometry is generated in code (`src/shoe.js`)
- [Vite](https://vite.dev/) for the dev server and build
- GitHub Pages, served from the `gh-pages` branch (`npm run deploy`)

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173/shoe-configurator/

## Project structure

```
index.html              page layout
src/main.js             scene, UI, screenshots, saved designs
src/shoe.js             procedural 3D shoe models and materials
src/style.css           styles
tools/build-model.mjs   work in progress: builds the shoe with Forma
```

## Work in progress: Forma model

`tools/build-model.mjs` generates a [Forma](https://github.com/wrong-nebula/forma) script that models the shoe as watertight solids (lofted upper, real overlay panels, air window, waffle outsole) and exports a GLB with named parts. Run it with `npm run model`. Forma is GPL-3.0 and is only used as a build tool, it is not bundled into the app.

## Note

The design is a generic retro runner. It uses no brand names, logos or trademarks.
