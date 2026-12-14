/* WASA themes. WasaTheme.init('admin'|'officer') applies the saved choice; WasaTheme.render(el) draws the chooser. */
(function () {
  var SW = { blue: '#1A56DB', green: '#16A34A', teal: '#0D9488', purple: '#7C3AED', orange: '#EA580C', rose: '#E11D48', mono: '#18181B' };
  var NAME = { blue: 'Blue & white', green: 'Green & white', teal: 'Teal', purple: 'Purple', orange: 'Orange', rose: 'Rose', mono: 'Black & white' };
  var scope = 'admin';
  function get(k, d) { try { return localStorage.getItem('wasa_' + scope + '_' + k) || d; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem('wasa_' + scope + '_' + k, v); } catch (e) { /* ignore */ } }
  function apply() {
    var mode = get('mode', 'light'); var dark = mode === 'dark' || (mode === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    var r = document.documentElement; r.setAttribute('data-accent', get('accent', 'blue'));
    if (dark) r.setAttribute('data-theme', 'dark'); else r.removeAttribute('data-theme');
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', dark ? '#0B1120' : (SW[get('accent', 'blue')] || '#1A56DB'));
  }
  window.WasaTheme = {
    init: function (s) { scope = s; apply(); },
    set: function (mode, accent) { if (mode) put('mode', mode); if (accent) put('accent', accent); apply(); },
    render: function (el) {
      function draw() {
        var mode = get('mode', 'light'); var acc = get('accent', 'blue');
        el.innerHTML = '<b>Mode</b><div class="theme-pick">' + [['light', '☀️ Light'], ['dark', '🌙 Dark'], ['auto', '🖥 Same as device']].map(function (x) { return '<button type="button" data-m="' + x[0] + '" class="' + (mode === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') +
          '</div><b>Colour</b><div class="theme-pick">' + Object.keys(SW).map(function (k) { return '<button type="button" data-a="' + k + '" class="' + (acc === k ? 'on' : '') + '"><span class="sw" style="background:' + SW[k] + '"></span>' + NAME[k] + '</button>'; }).join('') + '</div>';
        el.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { window.WasaTheme.set(b.dataset.m, null); draw(); }; });
        el.querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { window.WasaTheme.set(null, b.dataset.a); draw(); }; });
      }
      draw();
    },
  };
})();
