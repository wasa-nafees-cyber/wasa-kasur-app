'use strict';
/* ================= V44: Periods - create, activate, close (Settings > Periods); Period filter on Field Activity ================= */
(() => {
  TABS.push({ k: 'pcreate', t: 'Create Period' }, { k: 'pactivate', t: 'Activate Period' }, { k: 'pclose', t: 'Close Period' });
  const dt = (t) => (t ? new Date(t).toLocaleString() : '-');
  const badge = (s) => `<span class="pill" style="padding:2px 10px;border-radius:999px;font-size:.75rem;font-weight:600;border:1px solid var(--line);${s === 'active' ? 'color:var(--acc);border-color:var(--acc-line);background:var(--acc-soft)' : ''}">${s === 'active' ? 'Open' : s === 'closed' ? 'Closed' : 'Created'}</span>`;
  let sub = 'create';

  const today = () => new Date().toISOString().slice(0, 10);
  const range = (p) => `${p.startDate || '-'} → ${p.endDate || (p.status === 'active' ? 'open' : '-')}`;
  RENDER.pcreate = (c) => { sub = 'create'; return RENDER.periods(c); };
  RENDER.pactivate = (c) => { sub = 'activate'; return RENDER.periods(c); };
  RENDER.pclose = (c) => { sub = 'close'; return RENDER.periods(c); };
  RENDER.periods = async function (c) {
    if (!isAdmin()) { c.innerHTML = '<div class="card"><p class="muted">Only the Admin can manage periods.</p></div>'; return; }
    const r = await api.get('/api/periods', {}, { nocache: true }).catch(() => ({ items: [] })); const P = r.items || [];
    const act = P.find((p) => p.status === 'active'); const created = P.filter((p) => p.status === 'created');
    const SU = !!(window.me && me.isSuper) || (typeof me !== 'undefined' && me && me.isSuper);
    c.innerHTML = `${roBanner()}
    <div class="card"><h3>Periods</h3>
      <p class="muted">Only the <b>open</b> period receives new field entries and recoveries. Bank scroll and bill-collection files must belong to the open period, otherwise they are rejected and nothing is imported. An entry stays in the period that was open when it was made. Districts that have not created any period work as before.</p>
      <div id="pr-sub" style="margin-top:10px"></div></div>
    <div class="card"><h3>All periods</h3>${P.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Status</th><th>Dates</th><th>Entries</th>${SU ? '<th>Super Admin</th>' : ''}</tr></thead><tbody>${P.map((p) => `<tr><td>${esc(p.name)}${p.superOnly ? ' <span class="muted">(reopened)</span>' : ''}</td><td>${badge(p.status)}</td><td>${esc(range(p))}</td><td>${num(p.entries)} <button class="btn btn-outline btn-sm" data-view="${esc(p.id)}">Figures</button></td>${SU ? `<td>${p.status === 'closed' ? `<button class="btn btn-outline btn-sm" data-reopen="${esc(p.id)}">Open again</button> ` : ''}<button class="btn btn-outline btn-sm" data-hist="${esc(p.id)}">History</button></td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">No period yet. Create the first one to switch periods on.</p>'}<div id="pr-hist"></div></div>`;
    const box = c.querySelector('#pr-sub');
    if (sub === 'create') {
      box.innerHTML = `<div class="toolbar" style="flex-wrap:wrap"><input class="input" id="pr-name" maxlength="60" placeholder="e.g. Jan-Feb-Mar Period 2026" aria-label="Period name" style="min-width:240px"><label class="muted">Start date <input class="input" id="pr-start" type="date" value="${today()}"></label><label class="muted">End date (only for a past period) <input class="input" id="pr-end" type="date"></label><button class="btn btn-primary btn-sm" id="pr-go">Create</button></div><p class="muted">New period: give a name and start date; it waits as <b>Created</b> until you activate it. Old period: give <b>both</b> dates; it is stored as <b>Closed</b> so old collection data can be filed under it.${P.length ? '' : ' <b>Note:</b> after the first period is created, officers can enter data only while a period is open.'}</p>`;
      box.querySelector('#pr-go').onclick = () => guard(async () => { const e = box.querySelector('#pr-end').value; await api.post('/api/periods', { name: box.querySelector('#pr-name').value, startDate: box.querySelector('#pr-start').value, endDate: e || undefined }); RENDER.pcreate(c); }, 'Period created');
    } else if (sub === 'activate') {
      box.innerHTML = created.length ? `<div class="toolbar"><select class="input" id="pr-sel">${created.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.startDate || '')})</option>`).join('')}</select><button class="btn btn-primary btn-sm" id="pr-go">Activate</button></div>${act ? `<p class="muted">"${esc(act.name)}" is still open. Close it first, then activate.</p>` : '<p class="muted">From now on, new entries go to this period.</p>'}` : '<p class="muted">No created period to activate. Create one first.</p>';
      const g = box.querySelector('#pr-go'); if (g) g.onclick = () => guard(async () => { await api.post('/api/periods/' + box.querySelector('#pr-sel').value + '/activate', {}); RENDER.pactivate(c); }, 'Period activated');
    } else {
      box.innerHTML = act ? `<p>Open period: <b>${esc(act.name)}</b> (from ${esc(act.startDate || '-')}) · ${num(act.entries)} entries</p><div class="toolbar"><label class="muted">End date <input class="input" id="pr-cend" type="date" value="${today()}"></label><button class="btn btn-primary btn-sm" id="pr-go">Close this period</button></div><p class="muted" style="margin-top:8px">${act.superOnly ? 'This period was reopened by the Super Admin; only the Super Admin can close it again. ' : 'A closed period can be opened again only by the Super Admin. '}Until you activate another period, officers cannot enter data.</p>` : '<p class="muted">No period is open.</p>';
      const g = box.querySelector('#pr-go'); if (g) g.onclick = async () => { const e = box.querySelector('#pr-cend').value; if (!(await confirmBox(`Close period "${act.name}" with end date ${e}? Officers cannot enter data until another period is activated.`, 'Close period'))) return; guard(async () => { await api.post('/api/periods/' + act.id + '/close', { endDate: e }); RENDER.pclose(c); }, 'Period closed'); };
    }
    c.querySelectorAll('[data-view]').forEach((b) => { b.onclick = async () => { const d = await api.get('/api/periods/' + b.dataset.view + '/summary', {}, { nocache: true }).catch(() => null); if (!d) return; c.querySelector('#pr-hist').innerHTML = `<h4 style="margin-top:14px">${esc(d.period.name)} · ${esc(d.period.startDate || '')} → ${esc(d.period.endDate || 'open')}</h4><p>Consumers with figures: <b>${num(d.consumers)}</b> · Billed Rs ${num(d.billed)} · Paid Rs ${num(d.paid)} · Balance Rs ${num(d.balance)} · Field entries ${num(d.entries)}</p><ul class="muted">${(d.officers || []).map((o) => `<li>${esc(o.name)}: ${num(o.entries)} entries</li>`).join('')}</ul>`; }; });
    c.querySelectorAll('[data-reopen]').forEach((b) => { b.onclick = async () => { if (!(await confirmBox('Open this closed period again? The reopening is recorded. Only you (Super Admin) can close it again.', 'Open again'))) return; guard(async () => { await api.post('/api/periods/' + b.dataset.reopen + '/reopen', {}); RENDER.periods(c); }, 'Period opened again'); }; });
    c.querySelectorAll('[data-hist]').forEach((b) => { b.onclick = async () => { const h = await api.get('/api/periods/' + b.dataset.hist + '/events', {}, { nocache: true }).catch(() => ({ items: [] })); const L = { created: 'Created', activated: 'Activated', closed: 'Closed', reopened: 'Opened again (Super Admin)', closed_again: 'Closed again (Super Admin)' }; c.querySelector('#pr-hist').innerHTML = `<h4 style="margin-top:14px">History (visible only to the Super Admin)</h4><ul class="muted">${(h.items || []).map((e) => `<li>${esc(new Date(e.at).toLocaleString())} · <b>${esc(L[e.action] || e.action)}</b> · ${esc(e.by || '')}${e.note ? ' · ' + esc(e.note) : ''}</li>`).join('')}</ul>`; }; });
  };

  /* Settings > Google Map: the Admin pastes a browser key (restricted to the website address in Google Cloud). Stored as a setting, never in the app files. */
  TABS.push({ k: 'gmap', t: 'Google Map' });
  RENDER.gmap = async function (c) {
    if (!isAdmin()) { c.innerHTML = '<div class="card"><p class="muted">Only the Admin can change the map key.</p></div>'; return; }
    const cur = await api.get('/api/settings/gmaps', {}, { nocache: true }).catch(() => null); const has = !!(cur && cur.value && cur.value.key);
    c.innerHTML = `${roBanner()}<div class="card"><h3>Google Map</h3>
      <p class="muted">With a key, every map (Admin, Management, Officer) shows Google street names, roads and places. Your boundaries, markers and popups stay as they are. Without a key, or if Google rejects it, the normal map is used automatically.</p>
      <div class="toolbar"><input class="input" id="gm-key" type="password" autocomplete="off" spellcheck="false" placeholder="${has ? 'A key is saved. Paste a new key to replace it.' : 'Paste Google Maps browser key'}" aria-label="Google Maps key" style="min-width:260px"><button class="btn btn-primary btn-sm" id="gm-save">Save</button>${has ? '<button class="btn btn-outline btn-sm" id="gm-clear">Remove key</button>' : ''}</div>
      <p class="muted" style="margin-top:10px"><b>How to get a key:</b> Google Cloud Console → create a project → enable <i>Maps JavaScript API</i> → Credentials → API key. Then <b>restrict it</b>: Application restriction = Websites, and add only your website address (for example <code>https://wasa-nafees-cyber.github.io/*</code>); API restriction = Maps JavaScript API. Billing must be on (Google gives a monthly free credit). The key is visible to browsers by design, so the website restriction is what protects it. Never paste any other secret here.</p>
      <p class="muted">Status: <b>${has ? 'Key saved' : 'No key (normal map)'}</b>. Reload the page after saving.</p></div>`;
    c.querySelector('#gm-save').onclick = () => { const k = c.querySelector('#gm-key').value.trim(); if (!WasaGMap.KEY_RE.test(k)) return toast('This does not look like a Google Maps key', 'error'); guard(async () => { await api.put('/api/settings/gmaps', { value: { key: k } }); try { localStorage.setItem('wasa_gmk', k); } catch (_) { /* ignore */ } RENDER.gmap(c); }, 'Key saved. Reload the page.'); };
    const cl = c.querySelector('#gm-clear'); if (cl) cl.onclick = async () => { if (!(await confirmBox('Remove the Google Map key? Maps will use the normal map.', 'Remove'))) return; guard(async () => { await api.put('/api/settings/gmaps', { value: { key: '' } }); try { localStorage.removeItem('wasa_gmk'); } catch (_) { /* ignore */ } RENDER.gmap(c); }, 'Key removed'); };
  };

  // Field Activity: with ONE form selected, add the amount columns chosen for that form (Settings > General)
  const pp = acPaint;
  acPaint = function () {
    pp.apply(this, arguments);
    try {
      if (AC.view === 'map' || !MS.form || MS.form.sel.size !== 1) return;
      const key = [...MS.form.sel][0]; const cols = ((AC.ui && AC.ui.formCols) || {})[key] || []; if (!cols.length) return;
      const form = (AC.forms || []).find((f) => f.key === key) || {}; const rec = form.moneyLink === 'recovery';
      const tbl = document.querySelector('#ac-body table'); if (!tbl) return;
      const L = { billed: 'Bill amount', paid: rec ? 'Recovered amount' : 'Paid amount', balance: 'Balance' };
      const val = (a, k) => { if (k === 'paid' && rec) return a.amount; return k === 'billed' ? a.cBilled : k === 'paid' ? a.cPaid : a.cBalance; };
      const hr = tbl.querySelector('thead tr'); if (hr) cols.forEach((k) => hr.insertAdjacentHTML('beforeend', `<th>${L[k]}</th>`));
      tbl.querySelectorAll('tbody tr').forEach((tr, i) => { const a = AC.rows[i]; if (!a) return; cols.forEach((k) => { const v = val(a, k); tr.insertAdjacentHTML('beforeend', `<td>${v == null || v === '' ? '-' : 'Rs ' + num(v)}</td>`); }); });
    } catch (_) { /* extra columns are optional */ }
  };

  // Field Activity: filter by period
  const ap = acParams; acParams = function () { const o = ap.apply(this, arguments); if (window.ACP) o.periodId = window.ACP; return o; };
  const r0 = RENDER.activities;
  RENDER.activities = async function (c) {
    window.ACP = '';
    await r0.apply(this, arguments);
    const pr = await api.get('/api/periods', {}).catch(() => null); const P = (pr && pr.items) || []; if (!P.length) return;
    const k = c.querySelector('#ac-kpis'); if (!k || document.getElementById('ac-period')) return;
    k.insertAdjacentHTML('beforebegin', `<div class="toolbar" style="margin:6px 0"><label class="muted">Period <select class="input" id="ac-period"><option value="">Open period (default)</option><option value="all">All periods</option>${P.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}${p.status === 'active' ? ' (open)' : ''}</option>`).join('')}</select></label></div>`);
    document.getElementById('ac-period').onchange = (e) => { window.ACP = e.target.value; acLoad(false); try { fcCards(); } catch (_) { /* ignore */ } };
  };
})();
