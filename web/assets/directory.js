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
  var ago = function (d) {
    var t = Date.parse(d); if (isNaN(t)) return ''; var n = Math.floor((Date.now() - t) / 864e5);
    if (n <= 0) return 'today'; if (n < 30) return n + ' day' + (n === 1 ? '' : 's') + ' ago';
    if (n < 365) { var m = Math.floor(n / 30); return m + ' month' + (m === 1 ? '' : 's') + ' ago'; }
    var y = Math.floor(n / 365); return y + ' year' + (y === 1 ? '' : 's') + ' ago';
  };
  function card(e) {
    var v = VF[e.verify] || VF.Listed, a = e.area || 'Other', meta = ['<a class="chip" href="' + root + 'area/' + slug(a) + '/">' + esc(a) + '</a>'];
    if (e.stars) meta.push('<span title="GitHub stars">&#9733; ' + shortStars(e.stars) + '</span>');
    if (licOf(e)) meta.push('<span title="' + esc(e.license) + '">' + licOf(e) + '</span>');
    if (e.pushed_at) meta.push('<time datetime="' + esc(e.pushed_at) + '" data-ago="' + esc(e.pushed_at) + '">Updated ' + ago(e.pushed_at) + '</time>');
    return '<li class="dcard"><div class="dtop"><span class="kind">' + esc(kindOf(e)) + '</span><span class="vf ' + v[0] + '" title="Verification: ' + esc(e.verify || 'Listed') + '">' + v[1] + ' ' + esc(e.verify || 'Listed') + '</span></div>' +
      '<h3><a class="dname" href="' + root + 'models/' + slug(e.name) + '/">' + esc(e.name) + '</a></h3><p class="org">' + esc(e.org || '') + '</p><p class="what">' + esc(e.what || '') + '</p><div class="dmeta">' + meta.join('') + '</div></li>';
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
