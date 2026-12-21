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
  const settings = { ...DEFAULTS };
  let configured = false;

  const counts = new Map();
  const CACHE_KEY = 'x-view-counts:v2';
  const CACHE_TTL = 6 * 3600e3;
  const CACHE_MAX = 3000;
  const FIELDS = ['views', 'likes', 'replies', 'reposts', 'quotes', 'bookmarks',
    'followers', 'created'];

  // Only expose loading stages, never tweet IDs or response contents.
  let stage = 'ready';
  function report(value) {
    stage = value;
    if (document.documentElement) document.documentElement.dataset.xViewsStage = stage;
  }
  document.addEventListener('DOMContentLoaded', () => report(stage), { once: true });

  const number = new Intl.NumberFormat('en-US');
  const compact = ['en-US', 'zh-CN'].map(locale => new Intl.NumberFormat(locale, {
    notation: 'compact', maximumFractionDigits: 1
  }));
  const marker = '[data-x-home-views]';
  const svgNS = 'http://www.w3.org/2000/svg';

  const isZh = () => {
    if (settings.lang === 'zh') return true;
    if (settings.lang === 'en') return false;
    return /^zh\b/i.test(document.documentElement.lang || navigator.language);
  };
  const compactNum = (n, zh) => compact[Number(zh)].format(n);
  const shortNum = (n, zh) => n >= 100000 ? compactNum(n, zh) : number.format(n);

  function darkBackdrop(el) {
    for (; el; el = el.parentElement) {
      const color = getComputedStyle(el).backgroundColor;
      if (!color.startsWith('rgb')) continue;
      const [r, g, b, alpha = 1] = color.match(/[\d.]+/g).map(Number);
      if (alpha >= 0.8) return r * .213 + g * .715 + b * .072 < 128;
    }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  }

  // ---------------------------------------------------------------- settings

  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== location.origin) return;
    if (event.data?.__xv2 !== 'settings') return;
    const next = event.data.settings;
    if (next && typeof next === 'object') {
      for (const key of Object.keys(DEFAULTS)) {
        if (next[key] !== undefined) settings[key] = next[key];
      }
    }
    configured = true;
    applyHide();
    if (settings.cache) restore();
    document.querySelectorAll('article').forEach(render);
  });

  function ask() {
    window.postMessage({ __xv2: 'ready' }, location.origin);
  }
  ask();
  setTimeout(() => { if (!configured) ask(); }, 800);

  // Hide native action-bar counts that the user turned off. Two mechanisms:
  // an attribute on <html> for the classic markup, plus a per-node marker for
  // current markup where the count is a plain text span with no test id.
  const HIDE_PARTS = [
    ['hideReplies', ['[data-testid="reply"]', '[data-engagement-action="reply"]']],
    ['hideReposts', ['[data-testid="retweet"]', '[data-testid="unretweet"]',
      '[data-engagement-action="retweet"]', '[data-engagement-action="unretweet"]']],
    ['hideLikes', ['[data-testid="like"]', '[data-testid="unlike"]',
      '[data-engagement-action="like"]', '[data-engagement-action="unlike"]']]
  ];
  const COUNT_TEXT = /^[\d.,]+\s*(?:[KMBkmb]|万|千|亿)?$/;

  // The count is a text node inside the action button; hide the nearest
  // ancestor that still has no icon inside it, so the glyph and hit area stay.
  function countHolder(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue.trim();
      if (!text || !COUNT_TEXT.test(text)) continue;
      let el = node.parentElement;
      if (!el || el === root) continue;
      while (el.parentElement && el.parentElement !== root &&
             !el.parentElement.querySelector('svg')) {
        el = el.parentElement;
      }
      return el;
    }
    return null;
  }

  function applyHide() {
    const hidden = [];
    if (settings.hideReplies) hidden.push('reply');
    if (settings.hideReposts) hidden.push('repost');
    if (settings.hideLikes) hidden.push('like');
    if (hidden.length) document.documentElement.dataset.xvHide = hidden.join(' ');
    else delete document.documentElement.dataset.xvHide;

    if (!hidden.length) {
      for (const el of document.querySelectorAll('[data-xv-hid]')) delete el.dataset.xvHid;
      return;
    }
    for (const [key, ids] of HIDE_PARTS) {
      for (const selector of ids) {
        for (const button of document.querySelectorAll(selector)) {
          const holder = countHolder(button);
          if (!holder) continue;
          if (settings[key]) holder.dataset.xvHid = '';
          else delete holder.dataset.xvHid;
        }
      }
    }
  }

  // -------------------------------------------------------------- local cache

  let restored = false;
  function restore() {
    if (restored) return;
    restored = true;
    try {
      const raw = JSON.parse(localStorage.getItem(CACHE_KEY));
      if (!raw || typeof raw !== 'object') return;
      const now = Date.now();
      for (const [id, row] of Object.entries(raw)) {
        if (!Array.isArray(row) || !/^\d+$/.test(id)) continue;
        if (now - (row[8] ?? 0) > CACHE_TTL || counts.has(id)) continue;
        const stat = {};
        FIELDS.forEach((field, i) => { if (row[i] != null) stat[field] = row[i]; });
        stat.saved = row[8] ?? 0;
        counts.set(id, stat);
      }
      report(counts.size ? 'cache' : 'no-counts');
    } catch { /* Corrupt or blocked storage. */ }
  }

  let saveTimer;
  function persist() {
    if (!settings.cache) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        const out = {};
        for (const [id, stat] of counts) {
          out[id] = FIELDS.map(field => stat[field] ?? null).concat(stat.saved || Date.now());
        }
        localStorage.setItem(CACHE_KEY, JSON.stringify(out));
      } catch { /* Quota exceeded or storage blocked. */ }
    }, 1200);
  }

  // ------------------------------------------------------------- extraction

  function num(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
    if (typeof value === 'string' && /^\d+$/.test(value)) {
      const n = Number(value);
      return Number.isSafeInteger(n) ? n : undefined;
    }
  }
  function pick(...values) {
    for (const value of values) {
      const n = num(value);
      if (n != null) return n;
    }
  }
  function parseDate(value) {
    if (typeof value !== 'string') return;
    const t = Date.parse(value);
    return Number.isFinite(t) ? t : undefined;
  }

  // X rebuilt its payload in 2026-11: engagement moved from `legacy.*` to
  // `counts.*`, author followers to `relationship_counts`, and the timestamp
  // became epoch milliseconds. Read the new path first, fall back to the old.
  function stats(tweet) {
    const views = num(tweet?.views?.count ?? tweet?.view_count ?? tweet?.viewCount);
    if (views == null) return;
    const eng = tweet.counts;
    const legacy = tweet.legacy;
    const user = tweet.core?.user_results?.result;
    const created = num(tweet.details?.created_at_ms) ?? parseDate(legacy?.created_at);
    const result = {
      views,
      likes: pick(eng?.favorite_count, legacy?.favorite_count),
      replies: pick(eng?.reply_count, legacy?.reply_count),
      reposts: pick(eng?.retweet_count, legacy?.retweet_count),
      quotes: pick(eng?.quote_count, legacy?.quote_count),
      bookmarks: pick(eng?.bookmark_count, legacy?.bookmark_count),
      followers: pick(user?.relationship_counts?.followers, user?.legacy?.followers_count)
    };
    if (created != null) result.created = created;
    return result;
  }

  function remember(id, stat) {
    if (!/^\d+$/.test(id) || !stat || stat.views == null) return;
    stat.saved = Date.now();
    counts.set(id, stat);
    if (counts.size > CACHE_MAX) counts.delete(counts.keys().next().value);
    persist();
  }

  // Only process already-loaded tweet results. Never associate a quote's count
  // with the outer tweet or truncate a 64-bit id to a JS number.
  function collect(root) {
    const stack = [root];
    while (stack.length) {
      const obj = stack.pop();
      if (!obj || typeof obj !== 'object') continue;
      if (obj.rest_id || obj.id_str) remember(obj.rest_id ?? obj.id_str, stats(obj));
      for (const child of Object.values(obj)) {
        if (child && typeof child === 'object') stack.push(child);
      }
    }
    report(counts.size ? 'counts' : 'no-counts');
    schedule();
  }

  function timeline(url) {
    try {
      const u = new URL(url, location.href);
      return [location.origin, 'https://api.x.com', 'https://api.twitter.com'].includes(u.origin) &&
        /\/graphql\/[^/]+\/(Home\w*Timeline|UserTweets\w*|User(?:Originals|Replies|Media|Highlights|Articles)Timeline|TweetDetail|TweetResultByRestId|ListLatestTweetsTimeline|Search(?:Timeline|ByRawQuery))$/.test(u.pathname);
    } catch { return false; }
  }
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', function () {
      if (!timeline(this.responseURL)) return;
      try {
        collect(this.responseType === 'json' ? this.response : JSON.parse(this.responseText));
      } catch { /* Not a JSON timeline. */ }
    }, { once: true });
    return send.apply(this, args);
  };
  const fetch = window.fetch;
  window.fetch = function (...args) {
    const result = fetch.apply(this, args);
    result.then(response => {
      if (timeline(response.url)) return response.clone().json().then(collect);
    }).catch(() => {});
    return result;
  };

  // Direct profile loads can render the first page before any timeline request.
  // Read only tweet-shaped props matching this exact status, never a quoted ID.
  function profileStats(props, id, depth = 0) {
    if (!props || typeof props !== 'object' || depth > 5) return;
    if ((props.rest_id ?? props.id_str ?? props.legacy?.id_str ?? props.id) === id) {
      const found = stats(props) ?? stats(props.legacy);
      if (found) return found;
    }
    for (const field of ['tweet', 'tweetResult', 'tweet_results', 'result', 'content',
      'data', 'item', 'itemContent', 'entry', 'post', 'retweeted_status_result']) {
      if (!props[field]) continue;
      const found = profileStats(props[field], id, depth + 1);
      if (found) return found;
    }
  }

  function componentStats(article, id) {
    const key = Object.keys(article).find(k => k.startsWith('__reactFiber$'));
    let node = article[key];
    for (let i = 0; node && i < 45; i++, node = node.return) {
      const p = node.memoizedProps;
      if (location.pathname !== '/home') {
        const found = profileStats(p, id);
        if (found) {
          remember(id, found);
          return found;
        }
      }
      for (const t of [p?.tweet, p?.content?.tweet, p?.tweet?.retweeted_status]) {
        if ((t?.id_str ?? t?.rest_id) === id) {
          const found = stats(t);
          if (found) {
            remember(id, found);
            return found;
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------ format

  function rate(n, zh) {
    if (!Number.isFinite(n) || n <= 0) return '0';
    if (n < 10) return n.toFixed(1).replace(/\.0$/, '');
    if (n < 1000) return String(Math.round(n));
    return compactNum(n, zh);
  }

  function speed(stat, created, zh) {
    if (!created) return null;
    const age = Date.now() - created;
    if (!(age > 0)) return null;
    const minutes = age / 60000;
    const hours = minutes / 60;
    if (settings.ageLimit > 0 && hours > settings.ageLimit) return null;
    const perMinute = minutes <= 90;
    const value = rate(perMinute ? stat.views / Math.max(minutes, 1) : stat.views / hours, zh);
    return {
      value,
      unit: perMinute ? (zh ? '/分' : '/m') : (zh ? '/时' : '/h'),
      full: `${value}${perMinute ? (zh ? '/分钟' : '/min') : (zh ? '/小时' : '/hr')}`
    };
  }

  function engagement(stat) {
    const total = (stat.likes || 0) + (stat.replies || 0) + (stat.reposts || 0) +
      (stat.quotes || 0) + (stat.bookmarks || 0);
    if (!stat.views || total <= 0) return '';
    const pct = total / stat.views * 100;
    if (pct < 1) return pct.toFixed(2);
    if (pct < 10) return pct.toFixed(1);
    return String(Math.round(pct));
  }

  function breakout(stat, zh) {
    if (!stat.followers || stat.followers <= 0 || stat.views == null) return '';
    const ratio = stat.views / stat.followers;
    return ratio < 10 ? ratio.toFixed(1) : compactNum(ratio, zh);
  }

  const ICONS = {
    views: 'M4 20V11 M9.3 20V3.5 M14.7 20V8 M20 20V14',
    speed: 'M4.5 18a7.5 7.5 0 1 1 15 0 M12 18l4.2-5.2',
    engagement: 'M3 12.5h4l2.2-5 4 10 2.2-5H21',
    breakout: 'M4 17.5l5.5-5.5 3.5 3.5L20 8 M15 8h5v5'
  };
  const ALL_PARTS = ['views', 'speed', 'engagement', 'breakout'];

  function partsFor() {
    if (settings.layout === 'combined') return settings.badge ? ['views'] : [];
    return ALL_PARTS.filter(part => part !== 'views' || settings.badge);
  }

  function metric(part, stat, created, zh) {
    if (part === 'views') {
      const text = stat.views < (zh ? 10000 : 1000) ? String(stat.views)
        : compactNum(stat.views, zh);
      return {
        text,
        label: `${number.format(stat.views)} ${zh ? '次浏览' : stat.views === 1 ? 'view' : 'views'}`
      };
    }
    if (part === 'speed') {
      const sp = settings.velocity ? speed(stat, created, zh) : null;
      return sp && { text: sp.value + sp.unit, label: `${zh ? '浏览速度' : 'View speed'} ${sp.full}` };
    }
    if (part === 'engagement') {
      const pct = settings.engagement ? engagement(stat) : '';
      return pct ? { text: `${pct}%`, label: `${zh ? '互动率' : 'Engagement rate'} ${pct}%` } : null;
    }
    if (part === 'breakout') {
      const ratio = settings.breakout ? breakout(stat, zh) : '';
      return ratio ? { text: `${ratio}×`, label: `${zh ? '破圈倍数' : 'Breakout ratio'} ${ratio}×` } : null;
    }
    return null;
  }

  function lines(stat, created, zh) {
    const out = [];
    const sp = settings.velocity ? speed(stat, created, zh) : null;
    out.push(`${zh ? '浏览' : 'Views'} ${compactNum(stat.views, zh)}${sp ? ` · ${sp.full}` : ''}`);

    const keys = [['likes', zh ? '赞' : 'Likes'], ['reposts', zh ? '转' : 'Reposts'],
      ['replies', zh ? '评' : 'Replies'], ['quotes', zh ? '引' : 'Quotes'],
      ['bookmarks', zh ? '藏' : 'Bookmarks']];
    const present = keys.filter(([key]) => stat[key] != null);
    if (settings.engagement && present.length) {
      const pct = engagement(stat);
      const head = pct ? `${zh ? '互动' : 'Engagement'} ${pct}%` : '';
      out.push([head, ...present.map(([key, label]) => `${label} ${shortNum(stat[key], zh)}`)]
        .filter(Boolean).join(' · '));
    }

    const ratio = settings.breakout ? breakout(stat, zh) : '';
    if (ratio) {
      out.push(`${zh ? '破圈' : 'Reach'} ${ratio}× · ${zh ? '原作者' : 'Author'} ` +
        `${compactNum(stat.followers, zh)} ${zh ? '粉丝' : 'followers'}`);
    }
    return out;
  }

  // ------------------------------------------------------------------- badge

  function createBadge(part) {
    const badge = document.createElement('div');
    badge.dataset.xHomeViews = '';
    badge.dataset.xvPart = part;
    const icon = document.createElementNS(svgNS, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const stroke = document.createElementNS(svgNS, 'path');
    stroke.setAttribute('d', ICONS[part]);
    stroke.setAttribute('stroke', 'currentColor');
    stroke.setAttribute('stroke-width', '2.6');
    stroke.setAttribute('stroke-linecap', 'round');
    icon.append(stroke);
    const metric = document.createElement('button');
    metric.type = 'button';
    metric.append(icon, document.createElement('span'));
    const tip = document.createElement('div');
    tip.popover = 'auto';
    metric.popoverTargetElement = tip;
    const body = document.createElement('div');
    body.className = 'xv-body';
    tip.append(body);
    badge.append(metric, tip);

    let timer, pinned = false;
    const open = () => tip.matches(':popover-open');
    function hide() {
      clearTimeout(timer);
      if (open()) tip.hidePopover();
      pinned = false;
    }
    function show() {
      if (!badge.isConnected || open()) return;
      tip.toggleAttribute('data-dark', darkBackdrop(badge));
      tip.showPopover();
      const r = metric.getBoundingClientRect();
      tip.style.left = `${Math.max(4, Math.min(innerWidth - tip.offsetWidth - 4,
        r.left + (r.width - tip.offsetWidth) / 2))}px`;
      tip.style.top = `${r.top > tip.offsetHeight + 8 ? r.top - tip.offsetHeight - 6 : r.bottom + 6}px`;
      document.addEventListener('scroll', hide, { capture: true, once: true });
      window.addEventListener('resize', hide, { once: true });
    }
    tip.addEventListener('beforetoggle', e => {
      metric.setAttribute('aria-expanded', String(e.newState === 'open'));
      if (e.newState !== 'closed') return;
      pinned = false;
      tip.getAnimations().forEach(animation => animation.cancel());
      document.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    });
    metric.addEventListener('pointerenter', e => {
      clearTimeout(timer);
      if (e.pointerType !== 'touch') timer = setTimeout(show, 550);
    });
    tip.onpointerenter = () => clearTimeout(timer);
    metric.onpointerleave = tip.onpointerleave = () => {
      clearTimeout(timer);
      if (!pinned) timer = setTimeout(hide, 180);
    };
    badge.onclick = e => e.stopPropagation();
    metric.onclick = e => {
      e.preventDefault();
      clearTimeout(timer);
      if (pinned) return hide();
      show();
      pinned = true;
    };
    return badge;
  }

  function paint(badge, stat, created, zh) {
    const rows = lines(stat, created, zh);
    const signature = rows.join('\n');
    if (badge.dataset.xvSignature !== signature) {
      badge.dataset.xvSignature = signature;
      const body = badge.lastElementChild.firstElementChild;
      body.replaceChildren(...rows.map(text => {
        const line = document.createElement('span');
        line.className = 'xv-line';
        line.textContent = text;
        return line;
      }));
    }
    const shown = metric(badge.dataset.xvPart, stat, created, zh);
    const button = badge.firstElementChild;
    if (button.getAttribute('aria-label') !== shown.label) {
      button.setAttribute('aria-label', shown.label);
    }
    const count = button.lastElementChild;
    if (count.textContent !== shown.text) count.textContent = shown.text;

    if (settings.color && settings.color !== 'native') {
      if (badge.style.getPropertyValue('--xv-color') !== settings.color) {
        badge.style.setProperty('--xv-color', settings.color);
      }
    } else if (badge.style.getPropertyValue('--xv-color')) {
      badge.style.removeProperty('--xv-color');
    }
  }

  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      applyHide();
      document.querySelectorAll('article').forEach(render);
    });
  }

  function actionSlot(article) {
    const like = article.querySelector('[data-testid="like"], [data-testid="unlike"],\
    [data-engagement-action="like"], [data-engagement-action="unlike"]');
    const group = like?.closest('[role="group"]');
    if (group) return Array.from(group.children).find(el => el.contains(like));
    // New X layout: three separate action cells followed by a tools cluster.
    // Skip video controls and nested quoted posts, regardless of UI language.
    for (const row of article.querySelectorAll('[role="group"]')) {
      if (row.closest('article') !== article || row.children.length < 4) continue;
      const cells = Array.from(row.children).filter(el => !el.matches(marker));
      if (cells.length >= 4 && cells.slice(0, 3).every(cell =>
        cell.querySelectorAll('button,[role="button"]').length === 1
      ) && cells.slice(3).some(cell => cell.querySelector('button,[role="button"]'))) {
        return cells[2];
      }
    }
  }

  function render(article) {
    const stale = Array.from(article.querySelectorAll(marker))
      .filter(el => el.closest('article') === article);
    const drop = () => stale.forEach(el => el.remove());
    const time = article.querySelector('[data-testid="User-Name"] time, a[href*="/status/"] time');
    const link = time?.closest('a')
      ?? Array.from(article.querySelectorAll('a[href*="/status/"]')).find(a =>
        a.closest('article') === article && /\/status\/\d+\/?$/.test(a.pathname));
    const id = link?.pathname.match(/\/status\/(\d+)\/?$/)?.[1];
    if (!id || location.pathname.endsWith('/status/' + id) ||
        article.querySelector(`a[href$="/status/${id}/analytics"]`)) {
      drop();
      return;
    }
    const stat = counts.get(id) ?? componentStats(article, id);
    const slot = stat && actionSlot(article);
    if (!stat || !slot) {
      drop();
      return;
    }
    const zh = isZh();
    const created = stat.created
      ?? parseDate(time?.getAttribute('datetime'));
    const parts = partsFor().filter(part => metric(part, stat, created, zh));
    let anchor = slot;
    for (const part of parts) {
      const badge = stale.find(el => el.dataset.xvPart === part) ?? createBadge(part);
      paint(badge, stat, created, zh);
      if (anchor.nextElementSibling !== badge) anchor.after(badge);
      anchor = badge;
    }
    for (const el of stale) if (!parts.includes(el.dataset.xvPart)) el.remove();
  }

  new MutationObserver(schedule).observe(document, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['href', 'lang']
  });
  schedule();
})();
