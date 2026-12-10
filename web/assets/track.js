/* decision.land event counter. No cookies, no personal data: each event adds 1 to a public counter
   named event.label.source. Counters live at abacus.jasoncameron.dev (no account needed).
   When GC is set to a GoatCounter endpoint, events go there too.
   Usage: track('price_click', {product: 'my_arena'}). Read the numbers: python3 scripts/funnel_counts.py */
(function () {
  var NS = 'decision-land';
  var GC = ''; // after signup: 'https://<code>.goatcounter.com/count'
  var EVENTS = ['visit', 'ask', 'pick_shown', 'duel_watched', 'install_copied', 'card_shared', 'badge_copied', 'star_click', 'price_click', 'waitlist', 'return_visit'];
  var clean = function (s, n) { return String(s || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, n || 20); };
  function classify(v) {
    if (!v) return 'direct';
    if (/decision\.land$/.test(v)) return 'internal';
    var rules = [['x', /^(x|twitter)$|(^|\.)x\.com$|(^|\.)t\.co$|twitter\.com$/], ['hn', /^hn$|ycombinator/], ['reddit', /reddit/],
      ['github', /github/], ['linkedin', /linkedin|lnkd/], ['ai', /chatgpt|openai|perplexity|claude|gemini|copilot|you\.com/],
      ['search', /google|bing|duckduckgo|yahoo|ecosia|kagi|brave|yandex|baidu/],
      ['directory', /glama|smithery|mcp|skills|npmjs|producthunt|futurepedia|theresanaiforthat|awesome|directory/]];
    for (var i = 0; i < rules.length; i++) if (rules[i][1].test(v)) return rules[i][0];
    return 'other';
  }
  function source() {
    try { var s = sessionStorage.getItem('dl_src'); if (s) return s; } catch (e) {}
    var q = new URLSearchParams(location.search), u = clean(q.get('utm_source') || q.get('ref') || q.get('src'), 16), r = '';
    try { r = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    var s2 = u ? (classify(u) === 'other' ? u : classify(u)) : classify(r);
    if (s2 === 'internal') s2 = 'direct';
    try { sessionStorage.setItem('dl_src', s2); } catch (e) {}
    return s2;
  }
  var local = /^(localhost|127\.|0\.0\.0\.0|file)/.test(location.hostname || 'file');
  function track(name, props) {
    props = props || {};
    var label = clean(props.product || props.tab || props.task || props.kind || props.label || props.page || 'all', 24) || 'all';
    var key = [clean(name, 16), label, source()].join('.').slice(0, 64);
    track.log.push(key);
    if (local) return key;
    // three counters per event: by label and source, by label, and the event total (one read each for the funnel)
    var e = clean(name, 16), keys = [key, e + '.' + label + '.all', e + '.all.all'];
    keys.forEach(function (k, i) { if (i && k === keys[i - 1]) return;
      try { fetch('https://abacus.jasoncameron.dev/hit/' + NS + '/' + k.slice(0, 64), { mode: 'no-cors', keepalive: true }); } catch (err) {} });
    if (GC) { try { fetch(GC + '?e=true&p=' + encodeURIComponent(key), { mode: 'no-cors', keepalive: true }); } catch (e) {} }
    return key;
  }
  track.log = []; track.events = EVENTS; track.source = source;
  window.track = track;
  window.dmlTrack = track; // the home page calls window.dmlTrack(name, props)
  // one visit per page load; return_visit when this browser came before (no cookie: a localStorage date only)
  var page = clean(location.pathname.split('/')[1] || 'home', 16);
  track('visit', { page: page });
  try { var last = localStorage.getItem('dl_seen'), today = new Date().toISOString().slice(0, 10);
    if (last && last !== today) track('return_visit', { page: page }); localStorage.setItem('dl_seen', today); } catch (e) {}
  // ?thanks=founder after a Polar checkout: thank-you dialog with the Hall of Fame issue link
  if (/[?&]thanks=/.test(location.search)) { var sc = document.createElement('script'); sc.src = 'https://decision.land/assets/thanks.js'; sc.defer = true; document.head.appendChild(sc); }
  // any element with data-track="event" (and optional data-product / data-tab) counts on click
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-track]') : null;
    if (el) track(el.getAttribute('data-track'), { product: el.getAttribute('data-product'), tab: el.getAttribute('data-tab') });
  }, true);
})();
