/* pweye.js - show/hide eye on every password box (admin, management, officer logins and forms). */
(function () {
  'use strict';
  function wrap(inp) {
    if (inp.dataset.eye) return; inp.dataset.eye = '1';
    var host = document.createElement('span'); host.style.cssText = 'position:relative;display:block;width:100%';
    inp.parentNode.insertBefore(host, inp); host.appendChild(inp); inp.style.paddingRight = '42px';
    var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Show or hide password'); b.textContent = '👁';
    b.style.cssText = 'position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;background:transparent;font-size:18px;cursor:pointer;opacity:.7;padding:4px 6px';
    b.onclick = function () { var show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.style.opacity = show ? '1' : '.7'; b.textContent = show ? '🙈' : '👁'; };
    host.appendChild(b);
  }
  function scan() { document.querySelectorAll('input[type=password]').forEach(wrap); }
  document.addEventListener('DOMContentLoaded', scan); scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();
