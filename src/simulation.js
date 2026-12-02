import { GLYPHS } from './settings';

const GLYPH_COUNT = GLYPHS.length;
const GLYPH_OPACITY_MIN = 0.5;
const GLYPH_SPEED_MIN = 5;
const GLYPH_SPEED_MAX = 50;
const NULL_STREAM_LENGTH_MIN = 1;
const NULL_STREAM_LENGTH_MAX = 42;
const STREAM_SPEED_MIN = 1;
const STREAM_SPEED_MAX = 20;

// A stream moves on the steps where its clock divides evenly by its speed.
// The clocks jump ahead by a fixed stride and wrap, which is what gives the
// streams their uneven, stuttering cadence instead of a steady crawl.
const CLOCK_WRAP = 1002;
const CLOCK_STRIDE = 551;

// Chance per step that a glyph swaps: the average of 1 / speed over the
// glyph speed range.
let glyphChangeChance = 0;
for (let speed = GLYPH_SPEED_MIN; speed <= GLYPH_SPEED_MAX; speed++) {
  glyphChangeChance += 1 / speed;
}
glyphChangeChance /= GLYPH_SPEED_MAX - GLYPH_SPEED_MIN + 1;

function randomIntMinMax(min, max) {
  return Math.floor(Math.random() * (max - min + 1) + min);
}

function randomGlyph() {
  return Math.floor(Math.random() * GLYPH_COUNT);
}

function randomOpacity() {
  const opacity = GLYPH_OPACITY_MIN + Math.random() * (1 - GLYPH_OPACITY_MIN);
  return Math.round(opacity * 255);
}

/**
 * The code is a full grid of glyphs with streams of empty space ("null
 * streams") falling over it. Each step writes the visible result to `data`,
 * four bytes per cell: glyph index, opacity, highlight flag, unused.
 */
export class Simulation {
  constructor(columns, rows, settings) {
    this.columns = columns;
    this.rows = rows;
    this.settings = settings;

    const cells = columns * rows;
    this.glyphs = new Uint8Array(cells);
    this.opacities = new Uint8Array(cells);
    this.data = new Uint8Array(cells * 4);
    for (let i = 0; i < cells; i++) {
      this.glyphs[i] = randomGlyph();
      this.opacities[i] = randomOpacity();
    }

    this.createStreams();
  }

  createStreams() {
    const density = Math.max(1, Math.round(this.settings.nullStreamDensity));
    const count = this.columns * density;
    this.density = density;
    this.streamCount = count;
    this.streamY = new Int16Array(count);
    this.streamHeight = new Uint8Array(count);
    this.streamSpeed = new Uint8Array(count);
    this.streamClock = new Uint16Array(count);
    this.streamGlyph = new Uint8Array(count);
    this.streamOpacity = new Uint8Array(count);
    this.streamHighlight = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.streamY[i] = randomIntMinMax(-this.rows, this.rows);
      this.streamHeight[i] = randomIntMinMax(
        NULL_STREAM_LENGTH_MIN,
        NULL_STREAM_LENGTH_MAX,
      );
      this.streamSpeed[i] = randomIntMinMax(STREAM_SPEED_MIN, STREAM_SPEED_MAX);
      this.streamClock[i] = randomIntMinMax(0, CLOCK_WRAP - 1);
      this.streamGlyph[i] = randomGlyph();
      this.streamOpacity[i] = randomOpacity();
      this.streamHighlight[i] = Math.random();
    }
    this.step();
  }

  step() {
    const { columns, rows, glyphs, opacities, data } = this;
    const changeChance = glyphChangeChance * this.settings.glyphRate;
    const cells = columns * rows;
    for (let i = 0; i < cells; i++) {
      if (Math.random() < changeChance) {
        glyphs[i] = randomGlyph();
        opacities[i] = randomOpacity();
      }
      const offset = i * 4;
      data[offset] = glyphs[i];
      data[offset + 1] = opacities[i];
      data[offset + 2] = 0;
    }

    const {
      density,
      streamY,
      streamHeight,
      streamSpeed,
      streamClock,
      streamGlyph,
      streamOpacity,
      streamHighlight,
    } = this;
    const highlightDensity = this.settings.highlightDensity;
    const trailLength = this.settings.trailLength;
    for (let i = 0; i < this.streamCount; i++) {
      // Shorter null streams leave longer runs of code between them.
      const height = Math.max(1, Math.round(streamHeight[i] / trailLength));
      const clock = (streamClock[i] + CLOCK_STRIDE) % CLOCK_WRAP;
      streamClock[i] = clock;
      if (clock % streamSpeed[i] === 0) {
        streamGlyph[i] = randomGlyph();
        streamOpacity[i] = randomOpacity();
        if (streamY[i] > rows) {
          streamY[i] = randomIntMinMax(-rows, -height);
        } else {
          streamY[i] += 1;
        }
      }

      const y = streamY[i];
      const bottom = Math.min(y + height, rows);
      if (bottom <= 0) {
        continue;
      }
      // Streams in a column are applied in order, so a later stream erases
      // the highlights of the ones before it. Those overlaps make the short
      // trails and the bits of code that pop in and out.
      const column = Math.floor(i / density);
      for (let row = Math.max(y, 0); row < bottom; row++) {
        data[(row * columns + column) * 4 + 1] = 0;
      }
      if (streamHighlight[i] < highlightDensity && y >= 0 && y < rows) {
        const offset = (y * columns + column) * 4;
        data[offset] = streamGlyph[i];
        data[offset + 1] = streamOpacity[i];
        data[offset + 2] = 255;
      }
    }
  }
}
