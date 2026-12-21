'use strict';

const DEFAULTS = {
  badge: true,
  velocity: true,
  engagement: true,
  breakout: true,
  layout: 'separate',
  hideReplies: false,
  hideReposts: false,
  hideLikes: false,
  cache: true,
  color: 'native',
  ageLimit: 48,
  lang: 'auto'
};
const PRESETS = ['native', '#6554ce', '#1d9bf0', '#00ba7c', '#ff7a00', '#f4212e'];
const LOCALE_FILES = {
  en: '_locales/en/messages.json',
  zh: '_locales/zh_CN/messages.json'
};

const toggles = Array.from(document.querySelectorAll('input[type="checkbox"][data-key]'));
const selects = Array.from(document.querySelectorAll('select[data-key]'));
const colorInput = document.querySelector('[data-color-input]');
const swatches = Array.from(document.querySelectorAll('.swatch'));
const status = document.getElementById('status');

const dicts = {};
let activeDict = {};

function resolveLang(setting) {
  if (setting === 'zh' || setting === 'en') return setting;
  let ui = '';
  try {
    ui = chrome.i18n.getUILanguage();
  } catch { /* Fall back to the browser language. */ }
  ui = ui || navigator.language || 'en';
  return /^zh\b/i.test(ui) ? 'zh' : 'en';
}

async function loadDict(lang) {
  if (!dicts[lang]) {
    const res = await fetch(chrome.runtime.getURL(LOCALE_FILES[lang]));
    dicts[lang] = await res.json();
  }
  return dicts[lang];
}

async function localize(setting) {
  const lang = resolveLang(setting);
  let dict;
  try {
    dict = await loadDict(lang);
  } catch {
    return;
  }
  activeDict = dict;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const entry = dict[el.dataset.i18n];
    if (entry?.message) el.textContent = entry.message;
  });
  document.title = dict.optionsTitle?.message || document.title;
}

function t(key, fallback) {
  return activeDict[key]?.message || fallback;
}

function readValue(select) {
  const raw = select.value;
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}

function render(settings) {
  for (const input of toggles) input.checked = Boolean(settings[input.dataset.key]);
  for (const select of selects) select.value = String(settings[select.dataset.key]);
  const color = settings.color;
  for (const swatch of swatches) {
    const active = swatch.dataset.color === color;
    swatch.setAttribute('aria-checked', String(active));
    swatch.classList.toggle('active', active);
  }
  colorInput.value = PRESETS.includes(color) && color !== 'native' ? color : color === 'native' ? '#1d9bf0' : color;
  colorInput.closest('.custom').classList.toggle('active', !PRESETS.includes(color));
}

function flash(text) {
  status.textContent = text;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => { status.textContent = ''; }, 1400);
}

function save(patch) {
  chrome.storage.sync.set(patch, () => {
    if (chrome.runtime.lastError) return;
    flash(t('saved', 'Saved'));
  });
}

function collect() {
  const out = {};
  for (const input of toggles) out[input.dataset.key] = input.checked;
  for (const select of selects) out[select.dataset.key] = readValue(select);
  const active = swatches.find(s => s.classList.contains('active'));
  out.color = active ? active.dataset.color : colorInput.value;
  return out;
}

chrome.storage.sync.get(DEFAULTS, settings => {
  if (chrome.runtime.lastError) return;
  render(settings);
  localize(settings.lang);
});

for (const input of toggles) {
  input.addEventListener('change', () => save({ [input.dataset.key]: input.checked }));
}

for (const select of selects) {
  select.addEventListener('change', () => {
    const value = readValue(select);
    save({ [select.dataset.key]: value });
    if (select.dataset.key === 'lang') localize(value);
  });
}

for (const swatch of swatches) {
  swatch.addEventListener('click', () => {
    const color = swatch.dataset.color;
    render({ ...collect(), color });
    save({ color });
  });
}

colorInput.addEventListener('input', () => {
  const color = colorInput.value;
  render({ ...collect(), color });
  save({ color });
});

document.getElementById('reset').addEventListener('click', () => {
  chrome.storage.sync.set(DEFAULTS, () => {
    render(DEFAULTS);
    localize(DEFAULTS.lang);
    flash(t('resetDone', 'Reset'));
  });
});
