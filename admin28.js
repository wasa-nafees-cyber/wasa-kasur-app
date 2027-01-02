'use strict';
/* ================= V55: Online bill. The district Admin switches it on and shares the link; consumers check their own bill with consumer number + phone/CNIC. ================= */
(() => {
  const at = SECTIONS.findIndex((s) => s.k === 'settings');
  SECTIONS.splice(at < 0 ? SECTIONS.length : at + 1, 0, { k: 'onlinebill', t: 'Online bill', i: 'globe', g: 'System', roles: A });
  RENDER.onlinebill = async (c) => {
    const s = await api.get('/api/online-bill', {}, { nocache: true }).catch((e) => ({ error: errMsg(e) }));
    if (s.error) { c.innerHTML = `<div class="card"><p class="muted">${esc(s.error)}</p></div>`; return; }
    const base = location.origin + location.pathname.replace(/[^/]*$/, '');
    const link = base + 'bill-check.html' + (s.code ? '?d=' + encodeURIComponent(s.code) : '');
    c.innerHTML = `<div class="card"><h3>Online bill for consumers</h3>
      <p class="muted">Consumers open a web page, type their consumer number and the phone number or CNIC that is already in your consumer file, and see their billed, paid and balance figures. Nothing is shown unless both match. Only figures already in the consumer file are shown; a consumer with no phone or CNIC on file cannot use it.</p>
      <label class="muted" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="ob-on" ${s.enabled ? 'checked' : ''}> Online bill is ON for this district</label>
      <label class="muted" style="display:block;margin-top:12px">Cloudflare Turnstile site key (optional, stops bots)
        <input class="input" id="ob-key" maxlength="80" value="${esc(s.siteKey || '')}" placeholder="0x4AAAA..." style="width:100%"></label>
      <p class="muted">${s.turnstileSecretSet ? 'The Turnstile secret is set on Cloudflare: the security check is active when a site key is entered.' : 'The Turnstile secret is not set on Cloudflare yet, so the security check is OFF. The page is still protected by attempt limits per person and per consumer.'}</p>
      <div style="margin:12px 0"><b>Link to share</b><div class="toolbar" style="flex-wrap:wrap"><input class="input" id="ob-link" readonly value="${esc(link)}" style="flex:1 1 260px"><button class="btn btn-outline btn-sm" id="ob-copy" type="button">Copy link</button><a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${esc(link)}">Open</a></div></div>
      <button class="btn btn-primary" id="ob-save" type="button">Save</button></div>`;
    c.querySelector('#ob-copy').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copied', 'success'); } catch (_) { c.querySelector('#ob-link').select(); } };
    c.querySelector('#ob-save').onclick = async () => {
      try { await api.put('/api/online-bill', { enabled: c.querySelector('#ob-on').checked, siteKey: c.querySelector('#ob-key').value.trim() }); toast('Saved', 'success'); } catch (e) { toast(errMsg(e), 'error'); }
    };
  };
})();
