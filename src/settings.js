const construct = window.localStorage;
const STORAGE_KEY = 'settings';

export const GLYPHS =
  'qwertyuiopasdfghjklzxcvbnm.:"*<>|123457890-_=+QWERTYUIOP ';
export const FONT_FACE = 'matrix-code';

export const defaults = {
  // Multiplier on the simulation rate. 1 is 20 steps per second.
  speed: 1,
  // Multiplier on how often glyphs swap for a different glyph.
  glyphRate: 1,
  // Null streams per column. More null streams means more gaps in the code.
  nullStreamDensity: 4,
  // Fraction of streams led by a highlighted glyph.
  highlightDensity: 0.17,
  // Multiplier on the length of the runs of code. It works by shortening or
  // lengthening the null streams that cut the code up.
  trailLength: 1,
  fontSize: 14,
  codeColor: '#3fff6a',
  highlightColor: '#c8ffd7',
  glowColor: '#0aff46',
  glowInnerColor: '#0aff93',
  glowIntensity: 1,
  glowSize: 1,
  highlightGlowColor: '#0aff46',
  // Glow around highlighted glyphs, as a multiplier on glowIntensity.
  highlightGlowIntensity: 1,
  screenTextureOpacity: 1,
};

export const presets = [
  {
    name: 'Classic',
    codeColor: defaults.codeColor,
    highlightColor: defaults.highlightColor,
    glowColor: defaults.glowColor,
    glowInnerColor: defaults.glowInnerColor,
    highlightGlowColor: defaults.highlightGlowColor,
  },
  {
    name: 'Amber',
    codeColor: '#ffb000',
    highlightColor: '#fff0c8',
    glowColor: '#ff8a00',
    glowInnerColor: '#ff8a00',
    highlightGlowColor: '#ff8a00',
  },
  {
    name: 'Ice',
    codeColor: '#3fd8ff',
    highlightColor: '#d7f6ff',
    glowColor: '#0a9dff',
    glowInnerColor: '#0a9dff',
    highlightGlowColor: '#0a9dff',
  },
  {
    name: 'Red',
    codeColor: '#ff4a3f',
    highlightColor: '#ffd9d5',
    glowColor: '#ff1a0a',
    glowInnerColor: '#ff1a0a',
    highlightGlowColor: '#ff1a0a',
  },
  {
    name: 'Violet',
    codeColor: '#b56bff',
    highlightColor: '#ecdcff',
    glowColor: '#8a2bff',
    glowInnerColor: '#8a2bff',
    highlightGlowColor: '#8a2bff',
  },
  {
    name: 'Mono',
    codeColor: '#e6e6e6',
    highlightColor: '#ffffff',
    glowColor: '#9a9a9a',
    glowInnerColor: '#9a9a9a',
    highlightGlowColor: '#9a9a9a',
  },
];

export function loadSettings() {
  const settings = { ...defaults };
  try {
    const saved = JSON.parse(construct.getItem(STORAGE_KEY)) || {};
    Object.keys(defaults).forEach((key) => {
      if (typeof saved[key] === typeof defaults[key]) {
        settings[key] = saved[key];
      }
    });
  } catch (e) {
    // Unreadable or blocked storage: run on the defaults.
  }
  return settings;
}

export function saveSettings(settings) {
  try {
    construct.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (e) {
    // Storage is blocked or full: the settings last for this visit only.
  }
}
