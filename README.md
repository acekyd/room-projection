# Room Projection

Map animated characters to the wall around your TV. The browser app lets you align the TV mask and picture frames, preview the scene on your laptop, and send the clean canvas to a projector.

This is the projection display from a Game of Thrones watch party. The five-scene loop includes wolves and stags on picture frames, a growing weirwood, breaking ice and wights, a dragon flyover, and a snowstorm. The scenes use Canvas 2D and bundled artwork, including AI-generated creature sprites and a generated wolf still for visibility testing.

![The Room Projection control desk with the room guide, animated creatures, and chapter controls](docs/projection-preview.png)

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. To share a demo, run `npm run build` and serve the generated `dist/` folder with a static web host. The build supports a site root or a directory such as `/room-projection/`.

## Set up a projection

1. Connect a projector as an extended display. Choose **Open projector window**, move it onto that display, and click **Fullscreen output**. Keep the original window open as your control desk. **Enter projection** provides a single-window alternative.
2. Choose **Align perches** and drag the guide lines or their handles onto the top edges of your TV and picture frames. Set each frame height and the TV mask using the mapping controls.
3. Hide the guides before the show. Use **1–5** to select a chapter, **Space** to pause, and **B** to black out. In fullscreen, **E** opens the controls and **C** toggles alignment.

The app saves alignment in this browser for this address. A room reference image stays in the control tab's memory. An optional soundtrack stays within the two browser windows. The projector window requires a click to start audio playback.

## Development

```sh
npm test
npm run build
```

`src/projection/` contains the control desk, renderer, chapter cues, calibration editor, and same-browser output sync. `src/assets/projection/` contains the WebP sprite atlases and their timing and alignment metadata. The procedural silhouettes also work with realistic sprites turned off.

This is an independent fan project. The demo ships with its own scene artwork and no bundled soundtrack.
