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
    api.get('/api/public/branding', null, { public: true }).then(function (r) { if (r && r.branding) window.wasaSetLogo(r.branding.logo || ''); }).catch(function () { /* offline: keep the saved one */ });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(load, 300); }); else setTimeout(load, 300);
})();
