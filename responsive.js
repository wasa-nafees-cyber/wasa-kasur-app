/* WASA responsive helpers (Admin panel): scrollable tab rows with arrows. Works on every .settabs row, now and when pages are re-drawn. */
(function () {
  'use strict';
  function enhance(st) {
    if (!st || st.dataset.tn) return; st.dataset.tn = '1';
    var nav = document.createElement('div'); nav.className = 'tabnav';
    var l = document.createElement('button'); l.type = 'button'; l.className = 'tn-arrow tn-l'; l.setAttribute('aria-label', 'Show previous tabs'); l.innerHTML = '<i class="fa-solid fa-chevron-left" aria-hidden="true"></i><span class="sr-only" style="position:absolute;left:-9999px">‹</span>';
    var r = document.createElement('button'); r.type = 'button'; r.className = 'tn-arrow tn-r'; r.setAttribute('aria-label', 'Show more tabs'); r.innerHTML = '<i class="fa-solid fa-chevron-right" aria-hidden="true"></i><span class="sr-only" style="position:absolute;left:-9999px">›</span>';
    st.parentNode.insertBefore(nav, st); nav.appendChild(l); nav.appendChild(st); nav.appendChild(r);
    function upd() { var max = st.scrollWidth - st.clientWidth; nav.classList.toggle('can-left', st.scrollLeft > 2); nav.classList.toggle('can-right', st.scrollLeft < max - 2); }
    function step(dir) { st.scrollBy({ left: dir * Math.max(160, st.clientWidth * 0.7), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    l.onclick = function () { step(-1); }; r.onclick = function () { step(1); };
    st.addEventListener('scroll', upd, { passive: true });
    st.addEventListener('wheel', function (e) { if (Math.abs(e.deltaX) < Math.abs(e.deltaY) && st.scrollWidth > st.clientWidth) { st.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    if (window.ResizeObserver) new ResizeObserver(upd).observe(st); else window.addEventListener('resize', upd);
    function reveal() { var on = st.querySelector('button.on'); if (!on) return; var a = st.getBoundingClientRect(); var b = on.getBoundingClientRect(); var d = (b.left - a.left) - (st.clientWidth - b.width) / 2; st.style.scrollBehavior = 'auto'; st.scrollLeft += d; st.style.scrollBehavior = ''; upd(); }
    reveal(); setTimeout(reveal, 80); setTimeout(reveal, 400);
    upd(); setTimeout(upd, 60);
  }
  function scan(root) { (root || document).querySelectorAll('.settabs').forEach(function (s) { if (!s.closest('.tabnav')) enhance(s); }); }
  function boot() { scan(); try { new MutationObserver(function () { scan(); }).observe(document.body, { childList: true, subtree: true }); } catch (e) { /* old browser: tabs still scroll natively */ } }
  window.WasaTabs = { scan: scan };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
