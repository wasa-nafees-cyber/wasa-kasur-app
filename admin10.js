'use strict';
/* ================= V27 Part 2: Field Activity =================
   - three-dot menu instead of the big "Action" button (Columns, Filters, Refresh, Download..., existing admin items kept)
   - column chooser: show / hide / reorder / reset, remembered on this device
   - ⋮ on every row opens that entry's details
   - summary cards under the table for the forms the admin picked in Settings (Field Activity cards) */
const FC = { seq: 0 };
window.fcPick = function (key) {
  if (!MS.form) return; const had = MS.form.sel.has(key);
  MS.form.sel.clear(); if (key && !had) MS.form.sel.add(key);
  msPaint('form'); if (MS.form.onChange) MS.form.onChange('form');
};
/* zone -> sub-zone -> town already follow each other; teams and officers now follow the zone / sub-zone / town too */
function acPeople() {
  if (!MS.team || !MS.off) return;
  const z = MS.zone.sel, sz = MS.sub.sel, ar = MS.area.sel; const anyZone = (AC.off || []).some((o) => o.zoneText);
  const ok = (o) => !anyZone || ((!z.size || z.has(o.zoneText)) && (!sz.size || sz.has(o.subzoneText)) && (!ar.size || ar.has(o.areaText)));
  const pool = (AC.off || []).filter(ok);
  msSetOpts('team', [...new Set(pool.map((o) => o.team).filter(Boolean))].sort().map((v) => ({ v, t: v })));
  const tm = MS.team.sel; msSetOpts('off', pool.filter((o) => !tm.size || tm.has(o.team)).map((x) => ({ v: x.id, t: x.name })));
}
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
  const picked = ((AC.ui && AC.ui.summaryForms) || []).filter((k) => (AC.forms || []).some((f) => f.key === k));
  const keys = picked.length ? picked : (AC.forms || []).map((f) => f.key).slice(0, 30); /* nothing chosen in Settings = one box for every form */
  if (!keys.length) { box.innerHTML = ''; return; }
  const my = ++FC.seq; const p = Object.assign({}, acParams(), { sections: keys.join(',') }); const q = document.getElementById('ac-q'); if (q && q.value.trim()) p.q = q.value.trim(); delete p.section;
  let r; try { r = await api.get('/api/activities/form-cards', p); } catch (_) { box.innerHTML = ''; return; }
  if (my !== FC.seq || !document.getElementById('ac-fcards')) return;
  const cur = new Set(MS.form ? [...MS.form.sel] : []); const totalN = (r.items || []).reduce((a, f) => a + f.count, 0);
  const chipHost = document.getElementById('ac-body'); let chip = document.getElementById('ac-chip');
  if (chipHost && !chip) { chip = document.createElement('div'); chip.id = 'ac-chip'; chipHost.parentNode.insertBefore(chip, chipHost); }
  if (chip) chip.innerHTML = cur.size ? `<span class="fc-chip">Form: <b>${esc((r.items || []).filter((f) => cur.has(f.key)).map((f) => f.name).join(', ') || [...cur].join(', '))}</b> <button type="button" aria-label="Remove this filter" title="Remove this filter" onclick="fcPick('')">\u2715</button></span>` : '';
  box.innerHTML = `<h4 class="fc-h">Forms <span class="muted" style="font-weight:400;font-size:.8rem">· click a box to show only that form</span></h4><div class="fc-grid"><div class="card fc-c fc-all ${cur.size ? '' : 'on'}" onclick="fcPick('')" tabindex="0" role="button"><h4>All activities</h4><div class="fc-n"><div><b>${num(totalN)}</b><span>Entries</span></div></div></div>` + (r.items || []).map((f) => {
    const tys = (f.types || []).length && f.moneyLink !== 'none' ? `<div class="fc-ty">${f.types.map((t) => `<span>${esc(t.type)} <b>${num(t.count)}</b></span>`).join('')}</div>` : '';
    const tile = (l, v) => `<div class="fc-tile"><b>${v}</b><span>${l}</span></div>`;
    let tiles = tile('Entries', num(f.count));
    const moneyOn = new Set((AC.ui && AC.ui.moneyForms) || []).has(f.key); /* amounts / paid / unpaid are an option per form (Settings, General) */
    if (!moneyOn) { /* entries only */ }
    else if (f.moneyLink === 'delivery') tiles += tile('Bills delivered', num(f.unique)) + tile('Bill amount', fcRs(f.billed)) + tile('Recovered so far', fcRs(f.paid)) + tile('Balance', fcRs(Math.max(0, (f.billed || 0) - (f.paid || 0))));
    else if (f.moneyLink === 'recovery') tiles += tile('Consumers recovered', num(f.unique)) + tile('Recovered amount', fcRs(f.amount));
    else { tiles += tile('Unique consumers', num(f.unique)); if (f.billed > 0) tiles += tile('Bill amount', fcRs(f.billed)); if (f.amount > 0) tiles += tile('Amount noted', fcRs(f.amount)); }
    const rec = f.moneyLink === 'recovery';
    const offs = f.officers.length ? `<div class="fc-tw"><table class="fc-t"><thead><tr><th>Officer</th><th>Entries</th><th>Consumers</th>${rec ? '<th>Recovered</th>' : ''}</tr></thead><tbody>${f.officers.map((o) => `<tr><td>${esc(o.name)}</td><td>${num(o.count)}</td><td>${num(o.unique)}</td>${rec ? `<td>${fcRs(o.amount)}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">No entries.</p>';
    return `<div class="card fc-c ${cur.has(f.key) ? 'on' : ''}" data-k="${esc(f.key)}" onclick="fcPick(this.dataset.k)" tabindex="0" role="button"><h4>${esc(f.name)}</h4><div class="fc-st">${tiles}</div>${tys}<details onclick="event.stopPropagation()"><summary>Officer-wise (${f.officers.length})</summary>${offs}</details></div>`;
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
    const sp = c.querySelector('.split-pane'); if (sp && !document.getElementById('ac-fcards')) sp.insertAdjacentHTML('beforebegin', '<div id="ac-fcards"></div>');
    document.querySelectorAll('.amenu > button').forEach((b) => { if (/^\s*Action/.test(b.textContent)) { b.innerHTML = '<span aria-hidden="true" style="font-size:1.15rem;line-height:1">⋮</span><span class="sr-only"> Actions</span>'; b.setAttribute('aria-label', 'Actions'); b.title = 'Actions'; b.classList.add('fc-menu-btn'); const box = b.parentNode.querySelector('.amenu-box'); if (box && !box.querySelector('[data-fc]')) box.insertAdjacentHTML('afterbegin', '<a href="#" data-fc="1" onclick="this.closest(\'.amenu\').classList.remove(\'open\');acLoad(false);return false">Refresh</a><a href="#" data-fc="1" onclick="this.closest(\'.amenu\').classList.remove(\'open\');var t=document.querySelector(\'#content .toolbar\');if(t)t.scrollIntoView({behavior:\'smooth\',block:\'center\'});return false">Filters</a>'); } });
    ['zone', 'sub', 'area', 'team'].forEach((k) => { const m = MS[k]; if (!m || m._fcw) return; m._fcw = true; const o = m.onChange; m.onChange = function () { acPeople(); return o && o.apply(this, arguments); }; });
    acPeople(); fcCards().catch(() => {});
  };

  /* Settings: which forms get a summary card under the Field Activity table */
  const s0 = RENDER.general;
  RENDER.general = async function (c) {
    await s0.apply(this, arguments);
    if (!isAdmin() || document.getElementById('fc-set')) return;
    const first = c && c.querySelector ? c.querySelector('.card') : null; if (!first) return;
    const [forms, ui] = await Promise.all([api.get('/api/form-sections').catch(() => ({ items: [] })), api.get('/api/settings/fa_ui').catch(() => ({}))]);
    const cur = new Set(((ui && ui.value) || {}).summaryForms || []); const curM = new Set(((ui && ui.value) || {}).moneyForms || []);
    first.insertAdjacentHTML('afterend', `<div class="card" id="fc-set"><h3>Field Activity summary cards</h3><p class="muted">Leave all unticked to show a box for every form, or tick only the forms that should show a box (entries, unique consumers, officer-wise) under the Field Activity table. Recovery is counted only for forms linked to "recovery".</p>
      <div style="display:flex;flex-wrap:wrap;gap:6px 18px">${(forms.items || []).map((f) => `<label><input type="checkbox" value="${esc(f.key)}" ${cur.has(f.key) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('') || '<span class="muted">No forms yet.</span>'}</div>
      <p class="muted" style="margin:14px 0 6px"><b>Show amounts in the box</b> (bill amount, recovered amount, paid / unpaid). Unticked = the box shows entries only.</p>
      <div style="display:flex;flex-wrap:wrap;gap:6px 18px">${(forms.items || []).map((f) => `<label><input type="checkbox" data-money="1" value="${esc(f.key)}" ${curM.has(f.key) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('')}</div>
      <button class="btn btn-primary btn-sm" id="fc-save" style="margin-top:10px">Save</button></div>`);
    document.getElementById('fc-save').onclick = () => guard(async () => {
      const r = await api.get('/api/settings/fa_ui').catch(() => ({})); const v = (r && r.value) || {};
      v.summaryForms = [...document.querySelectorAll('#fc-set input:checked:not([data-money])')].map((x) => x.value); v.moneyForms = [...document.querySelectorAll('#fc-set input[data-money]:checked')].map((x) => x.value);
      await api.put('/api/settings/fa_ui', { value: v });
    }, 'Saved');
  };
})();
