/* Directory: filters, sort, Load more and URL state for the home page and /catalog/. The first 48 cards are already in the HTML. */
(function () {
  var grid = document.getElementById('dgrid');
  if (!grid) return;
  var root = document.documentElement.getAttribute('data-root') || '';
  var onCatalog = document.documentElement.getAttribute('data-route') === 'catalog';
  var cfg = {}; try { cfg = JSON.parse(document.getElementById('dcfg').textContent); } catch (e) {}
  var PAGE = cfg.page || 48, KIND = cfg.kinds || {};
  var $ = function (id) { return document.getElementById(id); };
  var q = $('dq'), kind = $('dkind'), area = $('darea'), lic = $('dlic'), sortEl = $('dsort'), chk = $('dchk'), more = $('dmore'), status = $('dstatus'), count = $('dcount');
  var ALL = null, loading = null, limit = PAGE, view = [];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); };
  var slug = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80); };
  var kindOf = function (e) { return KIND[e.kind] || 'Link'; };
  var licOf = function (e) { var l = String(e.license || '').trim().toLowerCase(); if (!l || l.indexOf('unknown') === 0 || l === 'n/a' || l === 'service' || l === 'per model') return ''; return l.indexOf('proprietary') >= 0 ? 'Proprietary' : 'Open'; };
  var VF = {Verified: ['v-verified', '&#10003;&#10003;'], Checked: ['v-checked', '&#10003;'], Listed: ['v-listed', '&#9675;'], Weakened: ['v-weak', '&#9650;']};
  var shortStars = function (n) { return n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n); };
  var badge = function (n) { return '<span class="ghb" title="' + n.toLocaleString('en-US') + ' GitHub stars"><span class="l"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>Stars</span><span class="r">' + shortStars(n) + '</span></span>'; };
  var ago = function (d) {
    var t = Date.parse(d); if (isNaN(t)) return ''; var n = Math.floor((Date.now() - t) / 864e5);
    if (n <= 0) return 'today'; if (n < 30) return n + ' day' + (n === 1 ? '' : 's') + ' ago';
    if (n < 365) { var m = Math.floor(n / 30); return m + ' month' + (m === 1 ? '' : 's') + ' ago'; }
    var y = Math.floor(n / 365); return y + ' year' + (y === 1 ? '' : 's') + ' ago';
  };
  function avatar(e) {
    var letter = esc((String(e.org || e.name || '?').trim().charAt(0) || '?').toUpperCase()), m = /^https?:\/\/github\.com\/([A-Za-z0-9-]+)/.exec(e.url || '');
    return '<span class="dav" aria-hidden="true">' + letter + (m ? '<img src="https://github.com/' + esc(m[1]) + '.png?size=80" alt="" width="40" height="40" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '</span>';
  }
  function card(e) {
    var v = VF[e.verify] || VF.Listed, a = e.area || 'Other', meta = ['<a class="chip" href="' + root + 'area/' + slug(a) + '/">' + esc(a) + '</a>'];
    if (e.stars) meta.push(badge(e.stars));
    if (licOf(e)) meta.push('<span title="' + esc(e.license) + '">' + licOf(e) + '</span>');
    if (e.pushed_at) meta.push('<time datetime="' + esc(e.pushed_at) + '" data-ago="' + esc(e.pushed_at) + '">Updated ' + ago(e.pushed_at) + '</time>');
    return '<li class="dcard"><div class="dtop"><span class="kind">' + esc(kindOf(e)) + '</span><span class="vf ' + v[0] + '" title="Verification: ' + esc(e.verify || 'Listed') + '">' + v[1] + ' ' + esc(e.verify || 'Listed') + '</span></div>' +
      '<div class="dchead">' + avatar(e) + '<div class="dtitle"><h3><a class="dname" href="' + root + 'models/' + slug(e.name) + '/">' + esc(e.name) + '</a></h3><p class="org">' + esc(e.org || '') + '</p></div></div><p class="what">' + esc(e.what || '') + '</p><div class="dmeta">' + meta.join('') + '</div></li>';
  }
  function refreshAgo() { [].forEach.call(document.querySelectorAll('#directory time[data-ago]'), function (t) { var s = ago(t.getAttribute('data-ago')); if (s) t.textContent = 'Updated ' + s; }); }

  function load() {
    if (ALL) return Promise.resolve(ALL);
    if (!loading) loading = fetch(root + 'entries.json').then(function (r) { return r.json(); }).then(function (l) {
      ALL = l.filter(function (e) { return e.verify !== 'Falsified'; }).sort(function (a, b) { return (b.stars || 0) - (a.stars || 0) || (String(a.name).toLowerCase() < String(b.name).toLowerCase() ? -1 : 1); });
      return ALL;
    });
    return loading;
  }
  var isDefault = function () { return !q.value.trim() && !kind.value && !area.value && !lic.value && !chk.checked && sortEl.value === 'stars'; };
  function filtered() {
    var w = q.value.trim().toLowerCase(), parts = w ? w.split(/\s+/) : [], k = kind.value, a = area.value;
    var rows = ALL.filter(function (e) {
      if (k && kindOf(e) !== k) return false;
      if (a && slug(e.area || 'Other') !== a) return false;
      if (lic.value === 'open' && licOf(e) !== 'Open') return false;
      if (chk.checked && e.verify !== 'Checked' && e.verify !== 'Verified') return false;
      if (!parts.length) return true;
      var hay = (e.name + ' ' + (e.org || '') + ' ' + (e.what || '') + ' ' + (e.best_for || '') + ' ' + (e.use_cases || []).join(' ') + ' ' + (e.topics || []).join(' ')).toLowerCase();
      return parts.every(function (p) { return hay.indexOf(p) >= 0; });
    });
    var s = sortEl.value;
    if (s === 'updated') rows = rows.slice().sort(function (x, y) { return String(y.pushed_at || '').localeCompare(String(x.pushed_at || '')); });
    else if (s === 'newest') rows = rows.slice().sort(function (x, y) { return String(y.added || '').localeCompare(String(x.added || '')); });
    else if (s === 'name') rows = rows.slice().sort(function (x, y) { return String(x.name).toLowerCase() < String(y.name).toLowerCase() ? -1 : 1; });
    return rows;
  }
  function pushUrl() {
    if (!onCatalog || !history.replaceState) return;
    var p = [];
    if (q.value.trim()) p.push('q=' + encodeURIComponent(q.value.trim()));
    if (kind.value) p.push('kind=' + encodeURIComponent(kind.value));
    if (area.value) p.push('area=' + encodeURIComponent(area.value));
    if (lic.value) p.push('license=' + lic.value);
    if (chk.checked) p.push('checked=1');
    if (sortEl.value !== 'stars') p.push('sort=' + sortEl.value);
    try { history.replaceState(null, '', location.pathname + (p.length ? '?' + p.join('&') : '')); } catch (e) {}
  }
  function paint(append) {
    var shown = view.slice(0, limit), total = ALL.length;
    var tail = shown.length < view.length;
    if (!append) grid.innerHTML = shown.map(card).join('');
    else grid.insertAdjacentHTML('beforeend', shown.slice(grid.children.length).map(card).join(''));
    var by = {stars: ', most GitHub stars first', updated: ', most recently updated first', newest: ', newest listings first', name: ', by name'}[sortEl.value] || '';
    status.innerHTML = view.length ? 'Showing ' + shown.length.toLocaleString('en-US') + ' of ' + view.length.toLocaleString('en-US') + (view.length === total ? ' entries' : ' matching entries') + by
      : 'No entry matches. <button type="button" class="linkbtn" id="dclear">Clear filters</button> or <a href="' + root + 'list/">list your project</a>.';
    more.hidden = !tail;
    var c = $('dclear'); if (c) c.onclick = reset;
    refreshAgo();
  }
  function run() { return load().then(function () { limit = PAGE; view = filtered(); pushUrl(); paint(false); }); }
  function reset() { q.value = ''; kind.value = ''; area.value = ''; lic.value = ''; chk.checked = false; sortEl.value = 'stars'; run(); }
  var t = 0;
  q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(run, 120); });
  [kind, area, lic, sortEl, chk].forEach(function (el) { el.addEventListener('change', run); });
  more.addEventListener('click', function () {
    more.disabled = true;
    load().then(function () { if (!view.length && isDefault()) view = ALL; limit += PAGE; paint(true); more.disabled = false; });
  });
  [q, kind, area, lic, sortEl, chk].forEach(function (el) { el.addEventListener('focus', load, {once: true}); });
  if (window.requestIdleCallback) requestIdleCallback(load); else setTimeout(load, 1500);

  // URL state on /catalog/
  var sp = new URLSearchParams(location.search), had = false;
  if (sp.get('q')) { q.value = sp.get('q'); had = true; }
  if (sp.get('kind')) { kind.value = sp.get('kind'); had = had || !!kind.value; }
  if (sp.get('area')) { area.value = sp.get('area'); had = had || !!area.value; }
  if (sp.get('license') === 'open') { lic.value = 'open'; had = true; }
  if (sp.get('checked')) { chk.checked = true; had = true; }
  if (sp.get('sort') && sortEl.querySelector('option[value="' + sp.get('sort') + '"]')) { sortEl.value = sp.get('sort'); had = true; }
  if (had) run();
  refreshAgo();
})();
