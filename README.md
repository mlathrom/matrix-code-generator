# The Matrix Code Generator
![Matrix Code](https://repository-images.githubusercontent.com/270471929/8a997c00-a96f-11ea-9cdd-407d1f36615a)

This is a screen-accurate Matrix Code generator built with HTML canvas.

I'm a big fan of The Matrix and have always wanted a code generator that truly matched the films. So I watched the opening sequence about 100 times, and with screen shots and video reference, built this over a weekend.

Feel free to copy, adapt, use in fan films, whatever you want. If you happen to be a VFX artist or set decorator who uses this on the new film, you'd make my dreams come true by giving me a credit.

**Demo:** [matrix-code.mlathrom.com](https://matrix-code.mlathrom.com)

## Requirements
- Node.js 20.19+ or 22.12+
- NPM
- A browser with WebGL2

## Installation
To get it running quick, run the following.
```console
npm install
npm run dev
```

| Script | Description |
|--------|-------------|
| **`npm run dev`** | Start the Vite dev server. |
| **`npm run build`** | Build the site to `dist`. |
| **`npm run preview`** | Serve the built site locally. |

## Controls
| Control | Keybinding | Description |
|---------|------------|-------------|
| **Toggle options** | `/` | show/hide the options menu (`Esc` also closes it) |
| **Toggle HUD** | `c` | show/hide the frame rate HUD |

## Settings
Everything in the options menu is saved in the browser and restored on the next visit. The defaults are set to look as Matrixy as possible, and live in `src/settings.js`.
| Setting | Menu | Type | Default | Description |
|---------|------|------|---------|-------------|
| **`speed`** | Speed | `{Number}` | `1` | Multiplier on the speed of the code. `1` is 20 steps per second on any display. |
| **`glyphRate`** | Glyph changes | `{Number}` | `1` | Multiplier on how often glyphs change. |
| **`nullStreamDensity`** | Gaps | `{Number}` | `4` | Number of null streams per column. More null streams means less code. |
| **`highlightDensity`** | Highlights | `{Number}` | `0.17` | Fraction of streams led by a highlighted glyph. |
| **`trailLength`** | Trail length | `{Number}` | `1` | Multiplier on the length of the runs of code. Higher values shorten the null streams, so the code runs longer and fills more of the screen. |
| **`fontSize`** | Glyph size | `{Number}` | `14` | Font size of glyphs. |
| **`codeColor`** | Code | `{String}` | `'#3fff6a'` | Color of glyphs. |
| **`highlightColor`** | Highlight | `{String}` | `'#c8ffd7'` | Color of highlight glyphs. |
| **`glowColor`** | Glow | `{String}` | `'#0aff46'` | Color of the wide outer glow. |
| **`glowInnerColor`** | Glow | `{String}` | `'#0aff93'` | Color of the tight inner glow. The menu sets both glow colors together. |
| **`glowIntensity`** | Glow | `{Number}` | `1` | Strength of the glow. `0` turns it off. |
| **`glowSize`** | Glow size | `{Number}` | `1` | Multiplier on the spread of the glow. |
| **`highlightGlowColor`** | Highlight glow | `{String}` | `'#0aff46'` | Color of the glow around highlight glyphs. |
| **`highlightGlowIntensity`** | Highlight glow | `{Number}` | `1` | Strength of the glow around highlight glyphs, as a multiplier on `glowIntensity`. |
| **`screenTextureOpacity`** | Pixel texture | `{Number}` | `1` | Opacity of the pixelation overlay. `0` turns it off. |

The color swatches in the menu are presets, defined in `src/settings.js` along with the glyphs and font face. Stream lengths and speed ranges are constants at the top of `src/simulation.js`.

## Details
### Glyphs
The glyphs were built in Adobe Illustrator using screenshots from the first film as reference. I took particular care to make sure the glyphs maintained consistent thickness, proportion, and style.

### Streams
The streaming effect actually works in reverse. You're not seeing streams of code over empty space, it's streams of empty space over code. This turned out to be the simplest implementation.

### Rendering
The code is drawn with WebGL2. The glyphs are drawn once into a texture atlas, and the state of every cell (glyph, opacity, highlight) is uploaded as a small texture each step. A fragment shader does the rest, so the cost barely changes with the size of the screen. Nothing is redrawn between steps.

### Glowing
The glow started out as two CSS drop-shadow filters on the canvas, which was the most expensive part of every frame. It's now done in the shader: the glyphs are blurred at a fraction of the screen resolution and added back in, tuned to match the original filters.

### Pixelation
There is a pixelation overlay to give the code texture. This just a low-opacity linear-gradient that creates a small checkered pattern.

### Musings
Some of the screen accuracy was incidental. Turns out the way HTML canvas draws lends itself to the little details of randomness. For example, the short trails on highlighted glyphs and the way bits of code pop in and out of existence are the result of null streams moving past each other at random speeds.

## Future Development
I'll probably tinker with this some more, but I have no specific plans. Here's a list of features I'd like to add if I get the time:
- [x] Improve performance.
- [ ] Change direction of stream.
- [x] Adapt to screen resize.
- [ ] Brighter highlighted glyphs. (tough to do because of the stream clearing)
- [x] Add frame rate counter.
- [x] Add controls for code settings.
