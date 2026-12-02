import { GLYPHS, FONT_FACE } from './settings';

const ATLAS_COLUMNS = 16;
const MAX_PIXEL_RATIO = 2;

// The glow is two stacked drop shadows. Blur sizes are in CSS pixels.
const GLOW_INNER_SIGMA = 6;
const GLOW_OUTER_SIGMA = 14;
const GLOW_OPACITY = 0.65;
// The blur shader reaches 12 texels each way, enough for a sigma of 4. Wider
// glows are blurred at a lower resolution instead.
const BLUR_MAX_SIGMA = 4;
const GLOW_MAX_DOWNSCALE = 16;

const VERTEX_SHADER = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

// Draws every glyph. Red holds the highlighted share of the alpha so the two
// colors can be applied after blurring.
const GLYPH_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uState;
uniform sampler2D uAtlas;
uniform ivec2 uGrid;
uniform int uCell;
uniform float uHeight;
out vec4 outColor;
void main() {
  ivec2 pixel = ivec2(gl_FragCoord.x, uHeight - gl_FragCoord.y);
  ivec2 cell = pixel / uCell;
  if (cell.x >= uGrid.x || cell.y >= uGrid.y) {
    outColor = vec4(0.0);
    return;
  }
  vec4 state = texelFetch(uState, cell, 0);
  int glyph = int(state.r * 255.0 + 0.5);
  ivec2 atlasCell = ivec2(glyph % ${ATLAS_COLUMNS}, glyph / ${ATLAS_COLUMNS});
  ivec2 atlasPixel = atlasCell * uCell + (pixel - cell * uCell);
  float alpha = texelFetch(uAtlas, atlasPixel, 0).a * state.g;
  outColor = vec4(alpha * state.b, 0.0, 0.0, alpha);
}`;

const BLUR_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uSize;
uniform vec2 uDirection;
uniform float uSigma;
uniform float uLod;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 sum = vec2(0.0);
  float weights = 0.0;
  for (int i = -12; i <= 12; i++) {
    float weight = exp(-0.5 * float(i * i) / (uSigma * uSigma));
    sum += textureLod(uSource, uv + uDirection * float(i), uLod).ra * weight;
    weights += weight;
  }
  // Red is the share cast by highlighted glyphs, as in the glyph texture.
  vec2 blurred = sum / weights;
  outColor = vec4(blurred.x, 0.0, 0.0, blurred.y);
}`;

// Mirrors the original CSS filter on the canvas:
// blur(0.5px) drop-shadow(outer glow) drop-shadow(inner glow)
const COMPOSITE_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uGlyphs;
uniform sampler2D uGlowInner;
uniform sampler2D uGlowOuter;
uniform vec2 uSize;
uniform vec3 uCodeColor;
uniform vec3 uHighlightColor;
uniform vec3 uGlowColor;
uniform vec3 uGlowInnerColor;
uniform vec3 uHighlightGlowColor;
uniform float uGlow;
uniform float uHighlightGlow;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 px = 1.0 / uSize;
  vec4 glyphs = textureLod(uGlyphs, uv, 0.0) * 0.64 + 0.09 * (
    textureLod(uGlyphs, uv + vec2(px.x, 0.0), 0.0) +
    textureLod(uGlyphs, uv - vec2(px.x, 0.0), 0.0) +
    textureLod(uGlyphs, uv + vec2(0.0, px.y), 0.0) +
    textureLod(uGlyphs, uv - vec2(0.0, px.y), 0.0));
  float alpha = glyphs.a;
  vec3 color = uCodeColor * (alpha - glyphs.r) + uHighlightColor * glyphs.r;

  // Each glow is split into the part cast by code and the part cast by
  // highlighted glyphs, which has its own strength and color.
  vec4 outerGlow = texture(uGlowOuter, uv);
  float outerHighlight = outerGlow.r * uHighlightGlow;
  float outer = outerGlow.a - outerGlow.r + outerHighlight;
  float outerShadow = min(outer * uGlow, 1.0);
  color += mix(uGlowColor, uHighlightGlowColor, outerHighlight / max(outer, 1e-5))
    * outerShadow * (1.0 - alpha);
  alpha += outerShadow * (1.0 - alpha);

  vec4 innerGlow = texture(uGlowInner, uv);
  float innerHighlight = innerGlow.r * uHighlightGlow;
  float innerTotal = innerGlow.a - innerGlow.r + innerHighlight;
  float inner = min(innerTotal, 1.0);
  // The inner shadow is cast by the glyphs and the outer shadow together.
  float innerShadow = min((inner + outerShadow * (1.0 - inner)) * uGlow, 1.0);
  color += mix(uGlowInnerColor, uHighlightGlowColor, innerHighlight / max(innerTotal, 1e-5))
    * innerShadow * (1.0 - alpha);
  outColor = vec4(color, 1.0);
}`;

function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  ];
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (!this.gl) {
      throw new Error('WebGL2 is not available.');
    }
    this.init();
  }

  // Also runs again after a lost context is restored.
  init() {
    const gl = this.gl;
    this.glyphProgram = this.createProgram(GLYPH_SHADER);
    this.blurProgram = this.createProgram(BLUR_SHADER);
    this.compositeProgram = this.createProgram(COMPOSITE_SHADER);
    this.vertexArray = gl.createVertexArray();
    this.framebuffer = gl.createFramebuffer();
    this.stateTexture = this.createTexture(gl.NEAREST);
    this.atlasTexture = this.createTexture(gl.NEAREST);
    this.glyphTexture = this.createTexture(gl.LINEAR, gl.LINEAR_MIPMAP_NEAREST);
    this.glowScratchTexture = this.createTexture(gl.LINEAR);
    this.glowInnerTexture = this.createTexture(gl.LINEAR);
    this.glowOuterTexture = this.createTexture(gl.LINEAR);
    this.glowLayout = '';
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  createProgram(fragmentSource) {
    const gl = this.gl;
    const program = gl.createProgram();
    [
      [gl.VERTEX_SHADER, VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ].forEach(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (
        !gl.getShaderParameter(shader, gl.COMPILE_STATUS) &&
        !gl.isContextLost()
      ) {
        throw new Error(gl.getShaderInfoLog(shader));
      }
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (
      !gl.getProgramParameter(program, gl.LINK_STATUS) &&
      !gl.isContextLost()
    ) {
      throw new Error(gl.getProgramInfoLog(program));
    }
    const uniforms = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(program, i);
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    return { program, uniforms };
  }

  createTexture(magFilter, minFilter = magFilter) {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, magFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  allocate(texture, width, height) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
  }

  /**
   * Sizes the canvas and the glyph grid to the window. Sets `columns` and
   * `rows` for the simulation to fill.
   */
  resize(width, height, fontSize) {
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    this.cell = Math.max(2, Math.round(fontSize * this.pixelRatio));
    this.width = Math.max(1, Math.round(width * this.pixelRatio));
    this.height = Math.max(1, Math.round(height * this.pixelRatio));
    this.columns = Math.ceil(this.width / this.cell);
    this.rows = Math.ceil(this.height / this.cell);
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.allocate(this.glyphTexture, this.width, this.height);
    this.allocate(this.stateTexture, this.columns, this.rows);
    this.createAtlas();
  }

  // One cell-sized tile per glyph, used as an alpha mask.
  createAtlas() {
    const gl = this.gl;
    const cell = this.cell;
    const atlas = document.createElement('canvas');
    atlas.width = ATLAS_COLUMNS * cell;
    atlas.height = Math.ceil(GLYPHS.length / ATLAS_COLUMNS) * cell;
    const ctx = atlas.getContext('2d');
    ctx.font = `${cell}px ${FONT_FACE}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'ideographic';
    ctx.fillStyle = '#fff';
    for (let i = 0; i < GLYPHS.length; i++) {
      const x = (i % ATLAS_COLUMNS) * cell;
      const y = Math.floor(i / ATLAS_COLUMNS) * cell;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, cell, cell);
      ctx.clip();
      ctx.fillText(GLYPHS[i], x + cell, y + cell);
      ctx.restore();
    }
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  }

  setState(data) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.stateTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      this.columns,
      this.rows,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      data,
    );
  }

  layoutGlow(glowSize) {
    const layout = `${this.width},${this.height},${glowSize}`;
    if (layout === this.glowLayout) {
      return;
    }
    this.glowLayout = layout;
    const scale = this.pixelRatio * glowSize;
    const innerSigma = GLOW_INNER_SIGMA * scale;
    // Blurring the inner glow again by this much gives the outer glow.
    const outerSigma =
      Math.sqrt(GLOW_OUTER_SIGMA ** 2 - GLOW_INNER_SIGMA ** 2) * scale;
    let downscale = 2;
    while (
      outerSigma / downscale > BLUR_MAX_SIGMA &&
      downscale < GLOW_MAX_DOWNSCALE
    ) {
      downscale *= 2;
    }
    this.glowLod = Math.log2(downscale);
    this.glowInnerSigma = Math.max(innerSigma / downscale, 0.01);
    this.glowOuterSigma = Math.max(outerSigma / downscale, 0.01);
    this.glowWidth = Math.ceil(this.width / downscale);
    this.glowHeight = Math.ceil(this.height / downscale);
    [
      this.glowScratchTexture,
      this.glowInnerTexture,
      this.glowOuterTexture,
    ].forEach((texture) => {
      this.allocate(texture, this.glowWidth, this.glowHeight);
    });
  }

  blur(source, target, horizontal, sigma, lod) {
    const gl = this.gl;
    const { uniforms } = this.blurProgram;
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      target,
      0,
    );
    gl.bindTexture(gl.TEXTURE_2D, source);
    gl.uniform2f(
      uniforms.uDirection,
      horizontal ? 1 / this.glowWidth : 0,
      horizontal ? 0 : 1 / this.glowHeight,
    );
    gl.uniform1f(uniforms.uSigma, sigma);
    gl.uniform1f(uniforms.uLod, lod);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  render(settings) {
    const gl = this.gl;
    const glow = settings.glowIntensity > 0;
    gl.bindVertexArray(this.vertexArray);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);

    // Glyphs
    let uniforms = this.glyphProgram.uniforms;
    gl.useProgram(this.glyphProgram.program);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.glyphTexture,
      0,
    );
    gl.viewport(0, 0, this.width, this.height);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTexture);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.stateTexture);
    gl.uniform1i(uniforms.uState, 0);
    gl.uniform1i(uniforms.uAtlas, 1);
    gl.uniform2i(uniforms.uGrid, this.columns, this.rows);
    gl.uniform1i(uniforms.uCell, this.cell);
    gl.uniform1f(uniforms.uHeight, this.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphTexture);
    gl.generateMipmap(gl.TEXTURE_2D);

    // Glow
    if (glow) {
      this.layoutGlow(settings.glowSize);
      uniforms = this.blurProgram.uniforms;
      gl.useProgram(this.blurProgram.program);
      gl.viewport(0, 0, this.glowWidth, this.glowHeight);
      gl.uniform1i(uniforms.uSource, 0);
      gl.uniform2f(uniforms.uSize, this.glowWidth, this.glowHeight);
      const scratch = this.glowScratchTexture;
      const inner = this.glowInnerTexture;
      const outer = this.glowOuterTexture;
      this.blur(
        this.glyphTexture,
        scratch,
        true,
        this.glowInnerSigma,
        this.glowLod,
      );
      this.blur(scratch, inner, false, this.glowInnerSigma, 0);
      this.blur(inner, scratch, true, this.glowOuterSigma, 0);
      this.blur(scratch, outer, false, this.glowOuterSigma, 0);
    }

    // Composite
    uniforms = this.compositeProgram.uniforms;
    gl.useProgram(this.compositeProgram.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.glowOuterTexture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.glowInnerTexture);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphTexture);
    gl.uniform1i(uniforms.uGlyphs, 0);
    gl.uniform1i(uniforms.uGlowInner, 1);
    gl.uniform1i(uniforms.uGlowOuter, 2);
    gl.uniform2f(uniforms.uSize, this.width, this.height);
    gl.uniform3fv(uniforms.uCodeColor, hexToRgb(settings.codeColor));
    gl.uniform3fv(uniforms.uHighlightColor, hexToRgb(settings.highlightColor));
    gl.uniform3fv(uniforms.uGlowColor, hexToRgb(settings.glowColor));
    gl.uniform3fv(uniforms.uGlowInnerColor, hexToRgb(settings.glowInnerColor));
    gl.uniform3fv(
      uniforms.uHighlightGlowColor,
      hexToRgb(settings.highlightGlowColor),
    );
    gl.uniform1f(uniforms.uHighlightGlow, settings.highlightGlowIntensity);
    gl.uniform1f(
      uniforms.uGlow,
      glow ? GLOW_OPACITY * settings.glowIntensity : 0,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
