/* WASA appearance - ONE system for the Admin panel and the Officer app.
   Appearance : light | dark | auto (same as device)      Sidebar : black | white
   Stored under shared keys (wasa_mode, wasa_sidebar) so both apps (same site) always agree. Old per-app keys are read once as a migration.
   The accent colour is fixed to black & white; decorative colour themes were removed. */
(function () {
  var MODES = ['light', 'dark', 'auto']; var SIDES = ['black', 'white'];
  function rd(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function wr(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function mode() { var v = rd('wasa_mode') || rd('wasa_admin_mode') || rd('wasa_officer_mode') || 'light'; return MODES.indexOf(v) >= 0 ? v : 'light'; }
  function side() { var v = rd('wasa_sidebar'); return SIDES.indexOf(v) >= 0 ? v : 'black'; }
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function isDark() { var m = mode(); return m === 'dark' || (m === 'auto' && !!(mq && mq.matches)); }
  function apply() {
    var r = document.documentElement; var dark = isDark();
    r.setAttribute('data-accent', 'mono'); r.setAttribute('data-mode', mode()); r.setAttribute('data-sidebar', side());
    if (dark) r.setAttribute('data-theme', 'dark'); else r.removeAttribute('data-theme');
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', dark || side() === 'black' ? '#0A0A0B' : '#FFFFFF');
  }
  if (mq) { var ch = function () { if (mode() === 'auto') apply(); }; if (mq.addEventListener) mq.addEventListener('change', ch); else if (mq.addListener) mq.addListener(ch); }
  window.addEventListener('storage', function (e) { if (e.key === 'wasa_mode' || e.key === 'wasa_sidebar') { apply(); window.dispatchEvent(new Event('wasa-theme')); } });
  window.WasaTheme = {
    init: function () { apply(); },
    get: function () { return { mode: mode(), sidebar: side(), dark: isDark() }; },
    set: function (m, s) { if (m && MODES.indexOf(m) >= 0) wr('wasa_mode', m); if (s && SIDES.indexOf(s) >= 0) wr('wasa_sidebar', s); apply(); window.dispatchEvent(new Event('wasa-theme')); },
    render: function (el) {
      function btn(attr, v, label, on) { return '<button type="button" ' + attr + '="' + v + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + label + '</button>'; }
      function draw() {
        var mo = mode(); var sb = side();
        el.innerHTML = '<b>Appearance</b><div class="theme-pick" role="group" aria-label="Appearance">' + [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Same as device']].map(function (x) { return btn('data-m', x[0], x[1], mo === x[0]); }).join('') +
          '</div><b>Sidebar colour</b><div class="theme-pick" role="group" aria-label="Sidebar colour">' + [['black', 'Black'], ['white', 'White']].map(function (x) { return btn('data-s', x[0], '<span class="sw" style="background:' + (x[0] === 'black' ? '#0A0A0B' : '#FFFFFF') + '"></span>' + x[1], sb === x[0]); }).join('') +
          '</div><p class="muted" style="margin:0">In Dark mode the sidebar stays dark. The same choice is used in the Officer app on this device.</p>';
        el.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { window.WasaTheme.set(b.dataset.m, null); draw(); }; });
        el.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { window.WasaTheme.set(null, b.dataset.s); draw(); }; });
      }
      draw();
    },
  };
})();
