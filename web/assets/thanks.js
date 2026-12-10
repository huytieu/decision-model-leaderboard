/* Thank-you dialog after a Polar checkout (?thanks=founder&checkout_id=...). Loaded by track.js. */
(function () {
  var q = new URLSearchParams(location.search), kind = q.get('thanks'), id = (q.get('checkout_id') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  if (kind !== 'founder') return;
  if (window.track) track('purchase', { product: 'founder' });
  var url = 'mailto:hello@decision.land?subject=' + encodeURIComponent('Founder knight name') + '&body=' +
    encodeURIComponent('Name for the Hall of Fame:\nKnight color:\nCheckout id: ' + id + '\n');
  var d = document.createElement('dialog');
  d.setAttribute('aria-labelledby', 'thx-h');
  d.style.cssText = 'max-width:min(460px,calc(100vw - 32px));border:3px solid #1d1b2e;box-shadow:6px 6px 0 #ff4f7b;padding:20px;background:#fff;color:#1d1b2e;font:15px/1.6 "JetBrains Mono",ui-monospace,monospace';
  d.innerHTML = '<h2 id="thx-h" style="font:400 14px/1.6 \'Press Start 2P\',monospace;margin:0 0 12px">Thank you, founder</h2>' +
    '<p>Your Founder knight is paid. Tell us the name and knight color for the Hall of Fame. Email it to hello@decision.land with the button below. Your checkout id is filled in.</p>' +
    (id ? '<p style="font-size:13px;color:#45425e">Checkout id: <code>' + id + '</code></p>' : '') +
    '<p style="display:flex;flex-wrap:wrap;gap:10px;margin:16px 0 0"><a href="' + url + '" style="font-family:Silkscreen,monospace;border:3px solid #1d1b2e;background:#ff4f7b;color:#1d1b2e;padding:10px 14px;text-decoration:none;box-shadow:3px 3px 0 #1d1b2e">Add my founder name</a>' +
    '<button type="button" style="font-family:Silkscreen,monospace;border:3px solid #1d1b2e;background:#fff;padding:10px 14px;cursor:pointer">Close</button></p>';
  d.querySelector('button').onclick = function () { d.close(); };
  var show = function () { document.body.appendChild(d); try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } };
  document.body ? show() : document.addEventListener('DOMContentLoaded', show);
})();
