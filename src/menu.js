import { defaults, presets } from './settings';

const multiplier = (value) => `${value.toFixed(1)}×`;
const percent = (value) => `${Math.round(value * 100)}%`;

const sections = [
  {
    title: 'Motion',
    controls: [
      {
        key: 'speed',
        label: 'Speed',
        min: 0.1,
        max: 4,
        step: 0.1,
        format: multiplier,
      },
      {
        key: 'glyphRate',
        label: 'Glyph changes',
        min: 0,
        max: 5,
        step: 0.1,
        format: multiplier,
      },
    ],
  },
  {
    title: 'Code',
    controls: [
      {
        key: 'nullStreamDensity',
        label: 'Gaps',
        min: 1,
        max: 8,
        step: 1,
        format: String,
      },
      {
        key: 'highlightDensity',
        label: 'Highlights',
        min: 0,
        max: 1,
        step: 0.01,
        format: percent,
      },
      {
        key: 'trailLength',
        label: 'Trail length',
        min: 0.3,
        max: 4,
        step: 0.1,
        format: multiplier,
      },
      {
        key: 'fontSize',
        label: 'Glyph size',
        min: 8,
        max: 32,
        step: 1,
        format: (value) => `${value}px`,
      },
    ],
  },
  {
    title: 'Color',
    presets: true,
    controls: [
      { key: 'codeColor', label: 'Code', type: 'color' },
      { key: 'highlightColor', label: 'Highlight', type: 'color' },
      { key: 'glowColor', label: 'Glow', type: 'color' },
      { key: 'highlightGlowColor', label: 'Highlight glow', type: 'color' },
    ],
  },
  {
    title: 'Screen',
    controls: [
      {
        key: 'glowIntensity',
        label: 'Glow',
        min: 0,
        max: 2,
        step: 0.05,
        format: percent,
      },
      {
        key: 'glowSize',
        label: 'Glow size',
        min: 0.25,
        max: 3,
        step: 0.05,
        format: multiplier,
      },
      {
        key: 'highlightGlowIntensity',
        label: 'Highlight glow',
        min: 0,
        max: 4,
        step: 0.05,
        format: percent,
      },
      {
        key: 'screenTextureOpacity',
        label: 'Pixel texture',
        min: 0,
        max: 1,
        step: 0.05,
        format: percent,
      },
    ],
  },
];

function controlHtml(control) {
  const { key, label, type = 'range' } = control;
  if (type === 'range') {
    const { min, max, step } = control;
    return `
      <label class="menu__row">
        <span class="menu__label">${label}</span>
        <input type="range" data-key="${key}"
          min="${min}" max="${max}" step="${step}" />
        <output class="menu__value" data-value="${key}"></output>
      </label>`;
  }
  return `
    <label class="menu__row">
      <span class="menu__label">${label}</span>
      <input type="${type}" data-key="${key}" />
    </label>`;
}

function sectionHtml(section) {
  const presetsHtml = section.presets
    ? `<div class="menu__presets">${presets
        .map(
          (preset, index) => `
            <button type="button" class="menu__preset"
              data-preset="${index}" title="${preset.name}"
              aria-label="${preset.name} colors"
              style="background-color: ${preset.codeColor}"></button>`,
        )
        .join('')}</div>`
    : '';
  return `
    <fieldset class="menu__section">
      <legend class="menu__title">${section.title}</legend>
      ${presetsHtml}
      ${section.controls.map(controlHtml).join('')}
    </fieldset>`;
}

export class Menu {
  /**
   * @param {Object} settings Edited in place.
   * @param {Function} onChange Called with the list of keys that changed.
   */
  constructor(settings, onChange) {
    this.settings = settings;
    this.onChange = onChange;
    this.isOpen = false;
    this.controls = {};
    sections.forEach((section) => {
      section.controls.forEach((control) => {
        this.controls[control.key] = control;
      });
    });

    this.el = document.createElement('aside');
    this.el.className = 'menu';
    this.el.hidden = true;
    this.el.tabIndex = -1;
    this.el.setAttribute('aria-label', 'Options');
    this.el.innerHTML = `
      <header class="menu__header">
        <h1 class="menu__heading">Options</h1>
        <button type="button" class="menu__close" aria-label="Close">×</button>
      </header>
      ${sections.map(sectionHtml).join('')}
      <footer class="menu__footer">
        <button type="button" class="menu__reset">Reset to defaults</button>
        <p class="menu__keys">
          <kbd>/</kbd> options &nbsp; <kbd>c</kbd> frame rate
        </p>
      </footer>`;
    document.body.append(this.el);

    this.el.addEventListener('input', (e) => this.handleInput(e.target));
    this.el.addEventListener('click', (e) => this.handleClick(e.target));
    this.sync();
  }

  handleInput(input) {
    const key = input.dataset.key;
    if (!key) {
      return;
    }
    const changed = [key];
    if (input.type === 'checkbox') {
      this.settings[key] = input.checked;
    } else if (input.type === 'color') {
      this.settings[key] = input.value;
      if (key === 'glowColor') {
        this.settings.glowInnerColor = input.value;
        changed.push('glowInnerColor');
      }
    } else {
      this.settings[key] = Number(input.value);
    }
    this.sync();
    this.onChange(changed);
  }

  handleClick(target) {
    if (target.closest('.menu__close')) {
      this.close();
      return;
    }
    const preset = target.closest('.menu__preset');
    let values;
    if (preset) {
      const { name, ...colors } = presets[preset.dataset.preset];
      values = colors;
    } else if (target.closest('.menu__reset')) {
      values = defaults;
    } else {
      return;
    }
    const changed = Object.keys(values).filter(
      (key) => this.settings[key] !== values[key],
    );
    Object.assign(this.settings, values);
    this.sync();
    this.onChange(changed);
  }

  // Updates the inputs to match the settings.
  sync() {
    this.el.querySelectorAll('[data-key]').forEach((input) => {
      const key = input.dataset.key;
      const value = this.settings[key];
      if (input.type === 'checkbox') {
        input.checked = value;
      } else {
        input.value = value;
      }
      const output = this.el.querySelector(`[data-value="${key}"]`);
      if (output) {
        output.textContent = this.controls[key].format(value);
      }
    });
    this.el.style.setProperty('--accent', this.settings.codeColor);
  }

  open() {
    this.isOpen = true;
    this.el.hidden = false;
    this.el.focus();
  }

  close() {
    this.isOpen = false;
    this.el.hidden = true;
  }

  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }
}
