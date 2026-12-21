// Isolated-world bridge. The MAIN-world script (views.js) renders the badge but
// has no extension APIs, so this script reads chrome.storage.sync and hands the
// settings over the page's window. Only non-secret display preferences travel.
(() => {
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
  const page = location.origin;
  let settings = { ...DEFAULTS };

  function post() {
    window.postMessage({ __xv2: 'settings', settings }, page);
  }

  function load() {
    try {
      chrome.storage.sync.get(DEFAULTS, value => {
        if (chrome.runtime.lastError) return;
        settings = { ...DEFAULTS, ...value };
        post();
      });
    } catch { /* Extension was reloaded; keep the defaults. */ }
  }

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync') return;
      for (const key of Object.keys(changes)) settings[key] = changes[key].newValue;
      post();
    });
  } catch { /* No storage access in this context. */ }

  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== page) return;
    if (event.data?.__xv2 === 'ready') post();
  }, false);

  load();
})();
