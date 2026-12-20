'use strict';
/* ================= V27 Part 2: Field Activity =================
   - three-dot menu instead of the big "Action" button (Columns, Filters, Refresh, Download..., existing admin items kept)
   - column chooser: show / hide / reorder / reset, remembered on this device
   - ⋮ on every row opens that entry's details
   - summary cards under the table for the forms the admin picked in Settings (Field Activity cards) */
const FC = { seq: 0 };
const fcRs = (n) => 'Rs ' + num(Math.round(n || 0));

acColumns = function () {
  const all = AC_COLS.map((x) => x[0]); const name = (k) => (AC_COLS.find((x) => x[0] === k) || [k, k])[1];
  let order = AC.cols.filter((k) => all.includes(k)).concat(all.filter((k) => !AC.cols.includes(k))); let on = new Set(AC.cols);
  const paint = (bg) => {
    bg.querySelector('#fcc-list').innerHTML = order.map((k, i) => `<div class="fcc-row"><label><input type="checkbox" data-k="${k}" ${on.has(k) ? 'checked' : ''}> ${esc(name(k))}</label><span><button type="button" class="btn btn-outline btn-xs" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button> <button type="button" class="btn btn-outline btn-xs" data-dn="${i}" ${i < order.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button></span></div>`).join('');
    bg.querySelectorAll('[data-k]').forEach((x) => { x.onchange = () => { x.checked ? on.add(x.dataset.k) : on.delete(x.dataset.k); }; });
    bg.querySelectorAll('[data-up]').forEach((x) => { x.onclick = () => { const i = +x.dataset.up; [order[i - 1], order[i]] = [order[i], order[i - 1]]; paint(bg); }; });
    bg.querySelectorAll('[data-dn]').forEach((x) => { x.onclick = () => { const i = +x.dataset.dn; [order[i + 1], order[i]] = [order[i], order[i + 1]]; paint(bg); }; });
  };
  const m = modal('Columns', '<p class="muted" style="margin:0 0 8px">Tick the columns to show; use the arrows to change their order.</p><div id="fcc-list"></div><button type="button" class="btn btn-outline btn-sm" id="fcc-reset" style="margin-top:8px">Reset to default</button>', [{ label: 'Cancel' }, { label: 'Apply', cls: 'btn-primary', onClick: () => {
    AC.cols = order.filter((k) => on.has(k)); if (!AC.cols.length) AC.cols = ['time', 'form', 'consumer'];
    try { localStorage.setItem('wasaAcCols', JSON.stringify(AC.cols)); } catch (_) { /* ignore */ } acPaint();
  } }]);
  const bg = (m && m.querySelector) ? m : document.querySelector('.modal-bg:last-of-type, .modal-backdrop:last-of-type, .modal:last-of-type') || document;
  paint(bg);
  const rs = bg.querySelector('#fcc-reset'); if (rs) rs.onclick = () => { order = ['time', 'form', 'consumer', 'officer', 'zone', 'amount', 'photo', 'status', 'gps'].concat(all.filter((k) => !['time', 'form', 'consumer', 'officer', 'zone', 'amount', 'photo', 'status', 'gps'].includes(k))); on = new Set(order.slice(0, 9)); paint(bg); };
};

async function fcCards() {
  const box = document.getElementById('ac-fcards'); if (!box) return;
  const keys = ((AC.ui && AC.ui.summaryForms) || []).filter((k) => (AC.forms || []).some((f) => f.key === k));
  if (!keys.length) { box.innerHTML = ''; return; }
  const my = ++FC.seq; const p = Object.assign({}, acParams(), { sections: keys.join(',') }); const q = document.getElementById('ac-q'); if (q && q.value.trim()) p.q = q.value.trim(); delete p.section;
  let r; try { r = await api.get('/api/activities/form-cards', p); } catch (_) { box.innerHTML = ''; return; }
  if (my !== FC.seq || !document.getElementById('ac-fcards')) return;
  box.innerHTML = '<h4 class="fc-h">Form summary</h4><div class="fc-grid">' + (r.items || []).map((f) => {
    const money = f.moneyLink === 'recovery' ? `<div class="fc-m"><span>Recovered</span><b>${fcRs(f.amount)}</b></div>` : f.amount && f.moneyLink !== 'delivery' ? `<div class="fc-m"><span>Amount noted (expected)</span><b>${fcRs(f.amount)}</b></div>` : '';
    const offs = f.officers.length ? `<table class="fc-t"><thead><tr><th>Officer</th><th>Entries</th><th>Consumers</th>${f.moneyLink === 'recovery' ? '<th>Recovered</th>' : ''}</tr></thead><tbody>${f.officers.map((o) => `<tr><td>${esc(o.name)}</td><td>${num(o.count)}</td><td>${num(o.unique)}</td>${f.moneyLink === 'recovery' ? `<td>${fcRs(o.amount)}</td>` : ''}</tr>`).join('')}</tbody></table>` : '<p class="muted">No entries.</p>';
    return `<div class="card fc-c"><h4>${esc(f.name)}</h4><div class="fc-n"><div><b>${num(f.count)}</b><span>Entries</span></div><div><b>${num(f.unique)}</b><span>Unique consumers</span></div></div>${money}<details><summary>Officer-wise</summary>${offs}</details></div>`;
  }).join('') + '</div>';
}

(() => {
  const l0 = acLoad;
  acLoad = async function () { const r = await l0.apply(this, arguments); fcCards().catch(() => {}); return r; };
  const p0 = acPaint;
  acPaint = function () {
    p0.apply(this, arguments);
    const body = document.getElementById('ac-body'); if (!body || AC.view === 'map') return;
    const tb = body.querySelector('table'); if (!tb || tb.querySelector('.fc-dots')) return;
    const hr = tb.querySelector('thead tr'); if (hr) hr.insertAdjacentHTML('beforeend', '<th style="width:34px"></th>');
    tb.querySelectorAll('tbody tr').forEach((tr, i) => { tr.insertAdjacentHTML('beforeend', `<td><button type="button" class="fc-dots" aria-label="Row actions" title="Details" onclick="event.stopPropagation();acRowMenu(${i})">⋮</button></td>`); });
  };
  window.acRowMenu = async function (i) {
    await acOpen(i); const d = document.getElementById('ac-detail'); if (!d) return;
    d.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); d.classList.add('fc-flash'); setTimeout(() => d.classList.remove('fc-flash'), 1200);
  };
  const r0 = RENDER.activities;
  RENDER.activities = async function (c) {
    await r0.apply(this, arguments);
    const sp = c.querySelector('.split-pane'); if (sp && !document.getElementById('ac-fcards')) sp.insertAdjacentHTML('afterend', '<div id="ac-fcards"></div>');
    document.querySelectorAll('.amenu > button').forEach((b) => { if (/^\s*Action/.test(b.textContent)) { b.innerHTML = '<span aria-hidden="true" style="font-size:1.15rem;line-height:1">⋮</span><span class="sr-only"> Actions</span>'; b.setAttribute('aria-label', 'Actions'); b.title = 'Actions'; b.classList.add('fc-menu-btn'); const box = b.parentNode.querySelector('.amenu-box'); if (box && !box.querySelector('[data-fc]')) box.insertAdjacentHTML('afterbegin', '<a href="#" data-fc="1" onclick="this.closest(\'.amenu\').classList.remove(\'open\');acLoad(false);return false">Refresh</a><a href="#" data-fc="1" onclick="this.closest(\'.amenu\').classList.remove(\'open\');var t=document.querySelector(\'#content .toolbar\');if(t)t.scrollIntoView({behavior:\'smooth\',block:\'center\'});return false">Filters</a>'); } });
    fcCards().catch(() => {});
  };

  /* Settings: which forms get a summary card under the Field Activity table */
  const s0 = RENDER.general;
  RENDER.general = async function (c) {
    await s0.apply(this, arguments);
    if (!isAdmin() || document.getElementById('fc-set')) return;
    const first = c && c.querySelector ? c.querySelector('.card') : null; if (!first) return;
    const [forms, ui] = await Promise.all([api.get('/api/form-sections').catch(() => ({ items: [] })), api.get('/api/settings/fa_ui').catch(() => ({}))]);
    const cur = new Set(((ui && ui.value) || {}).summaryForms || []);
    first.insertAdjacentHTML('afterend', `<div class="card" id="fc-set"><h3>Field Activity summary cards</h3><p class="muted">Tick the forms that should show a summary card (entries, unique consumers, officer-wise) under the Field Activity table. Recovery is counted only for forms linked to "recovery".</p>
      <div style="display:flex;flex-wrap:wrap;gap:6px 18px">${(forms.items || []).map((f) => `<label><input type="checkbox" value="${esc(f.key)}" ${cur.has(f.key) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('') || '<span class="muted">No forms yet.</span>'}</div>
      <button class="btn btn-primary btn-sm" id="fc-save" style="margin-top:10px">Save</button></div>`);
    document.getElementById('fc-save').onclick = () => guard(async () => {
      const r = await api.get('/api/settings/fa_ui').catch(() => ({})); const v = (r && r.value) || {};
      v.summaryForms = [...document.querySelectorAll('#fc-set input:checked')].map((x) => x.value);
      await api.put('/api/settings/fa_ui', { value: v });
    }, 'Saved');
  };
})();
