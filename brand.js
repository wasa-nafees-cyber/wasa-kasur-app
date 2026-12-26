/* Login logo chosen by the Admin (Settings > Login logo). Shown on both login pages, the sidebar and the officer splash. */
(function () {
  var K = 'wasaLogo';
  function apply(src) {
    var r = document.documentElement;
    if (src) { r.style.setProperty('--logo-img', 'url("' + src + '")'); r.classList.add('has-logo'); } else { r.style.removeProperty('--logo-img'); r.classList.remove('has-logo'); }
  }
  window.wasaSetLogo = function (src) { try { if (src) localStorage.setItem(K, src); else localStorage.removeItem(K); } catch (e) { /* private mode */ } apply(src); };
  try { apply(localStorage.getItem(K)); } catch (e) { /* ignore */ }
  function load() {
    if (typeof api === 'undefined' || !api.get) return setTimeout(load, 400);
    api.get('/api/public/branding', (function () { try { var d = localStorage.getItem('wasa_district'); return d ? { d: d } : null; } catch (e) { return null; } })(), { public: true }).then(function (r) { if (r && r.branding) { window.wasaSetLogo(r.branding.logo || ''); window.wasaSetLoginLook(r.branding); } }).catch(function () { /* offline: keep the saved one */ });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(load, 300); }); else setTimeout(load, 300);
})();

/* Login look chosen by the Admin (Settings > Login page): background photo for computer and phone, and the heading text. */
(function () {
  function put(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* storage full or blocked */ } }
  function apply(d, m, h) {
    var r = document.documentElement;
    if (d) r.style.setProperty('--login-bg-img', 'url("' + d + '")'); else r.style.removeProperty('--login-bg-img');
    if (m) r.style.setProperty('--login-bg-m-img', 'url("' + m + '")'); else r.style.removeProperty('--login-bg-m-img');
    ['login-title', 'lg-title'].forEach(function (id) { var e = document.getElementById(id); if (e && h) e.textContent = h; });
  }
  window.wasaSetLoginLook = function (b) { b = b || {}; put('wasaBgD', b.bgDesktop || ''); put('wasaBgM', b.bgMobile || ''); put('wasaHead', b.loginHeading || ''); apply(b.bgDesktop, b.bgMobile, b.loginHeading); };
  function boot() { try { apply(localStorage.getItem('wasaBgD'), localStorage.getItem('wasaBgM'), localStorage.getItem('wasaHead')); } catch (e) { /* ignore */ } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

/* Browser / phone system bars follow the chosen colour (Appearance > Colour), so no stray blue strip is left */
(function () {
  function sync() {
    try {
      var t = document.createElement('div'); t.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;background:var(--bar1,var(--p700,#0d4545))'; document.body.appendChild(t);
      var c = getComputedStyle(t).backgroundColor; document.body.removeChild(t);
      var m = c.match(/\d+(\.\d+)?/g); if (!m || m.length < 3) return;
      var hex = '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(+m[i]).toString(16)).slice(-2); }).join('');
      var el = document.querySelector('meta[name="theme-color"]'); if (el) el.setAttribute('content', hex);
      localStorage.setItem('wasaBar', hex); document.documentElement.style.background = hex;
    } catch (e) { /* storage or colour-mix unsupported: keep the default */ }
  }
  function start() { sync(); setTimeout(sync, 800); try { new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] }); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
