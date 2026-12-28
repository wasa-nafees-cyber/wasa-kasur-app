'use strict';
/* ================= V44: Periods - create, activate, close (Settings > Periods); Period filter on Field Activity ================= */
(() => {
  TABS.push({ k: 'periods', t: 'Periods' });
  const dt = (t) => (t ? new Date(t).toLocaleString() : '-');
  const badge = (s) => `<span class="pill" style="padding:2px 10px;border-radius:999px;font-size:.75rem;font-weight:600;border:1px solid var(--line);${s === 'active' ? 'color:var(--acc);border-color:var(--acc-line);background:var(--acc-soft)' : ''}">${s === 'active' ? 'Open' : s === 'closed' ? 'Closed' : 'Created'}</span>`;
  let sub = 'create';

  RENDER.periods = async function (c) {
    if (!isAdmin()) { c.innerHTML = '<div class="card"><p class="muted">Only the Admin can manage periods.</p></div>'; return; }
    const r = await api.get('/api/periods', {}, { nocache: true }).catch(() => ({ items: [] })); const P = r.items || [];
    const act = P.find((p) => p.status === 'active'); const created = P.filter((p) => p.status === 'created');
    const dn = (typeof SESSION_DISTRICT === 'string' && SESSION_DISTRICT) || (window.ME && (ME.orgName || ME.districtName)) || 'this district';
    c.innerHTML = `${roBanner()}
    <div class="card"><h3>Periods <span class="muted" style="font-weight:400;font-size:.85rem">· ${esc(dn)}</span></h3>
      <p class="muted">Only the <b>open</b> period receives new field entries and recoveries. An entry stays in the period that was open when it was made, even if it reaches the server later. When no period is open, officers cannot enter data. Districts that have not created any period work as before.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0"><button class="chip-btn ${sub === 'create' ? 'on' : ''}" data-s="create">Create New Period</button><button class="chip-btn ${sub === 'activate' ? 'on' : ''}" data-s="activate">Activate Period</button><button class="chip-btn ${sub === 'close' ? 'on' : ''}" data-s="close">Close Period</button></div>
      <div id="pr-sub"></div></div>
    <div class="card"><h3>All periods</h3>${P.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Status</th><th>Opened</th><th>Closed</th><th>Entries</th></tr></thead><tbody>${P.map((p) => `<tr><td>${esc(p.name)}</td><td>${badge(p.status)}</td><td>${esc(dt(p.activatedAt))}</td><td>${esc(dt(p.closedAt))}</td><td>${num(p.entries)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No period yet. Create the first one to switch periods on.</p>'}</div>`;
    const box = c.querySelector('#pr-sub');
    if (sub === 'create') {
      box.innerHTML = `<div class="toolbar"><input class="input" id="pr-name" maxlength="60" placeholder="e.g. January 2027" aria-label="Period name"><button class="btn btn-primary btn-sm" id="pr-go">Create</button></div><p class="muted">A new period starts as <b>Created</b> (not open). Activate it when you are ready.${P.length ? '' : ' <b>Note:</b> after the first period is created, officers can enter data only while a period is open.'}</p>`;
      box.querySelector('#pr-go').onclick = () => guard(async () => { await api.post('/api/periods', { name: box.querySelector('#pr-name').value }); sub = 'activate'; RENDER.periods(c); }, 'Period created');
    } else if (sub === 'activate') {
      box.innerHTML = created.length ? `<div class="toolbar"><select class="input" id="pr-sel">${created.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select><button class="btn btn-primary btn-sm" id="pr-go">Activate</button></div>${act ? `<p class="muted">"${esc(act.name)}" is still open. Close it first, then activate.</p>` : '<p class="muted">From now on, new entries go to this period.</p>'}` : '<p class="muted">No created period to activate. Create one first.</p>';
      const g = box.querySelector('#pr-go'); if (g) g.onclick = () => guard(async () => { await api.post('/api/periods/' + box.querySelector('#pr-sel').value + '/activate', {}); RENDER.periods(c); }, 'Period activated');
    } else {
      box.innerHTML = act ? `<p>Open period: <b>${esc(act.name)}</b> · ${num(act.entries)} entries</p><button class="btn btn-primary btn-sm" id="pr-go">Close this period</button><p class="muted" style="margin-top:8px">A closed period cannot be opened again. Entries made earlier but synced later still go to the period they were made in. Until you activate another period, officers cannot enter data.</p>` : '<p class="muted">No period is open.</p>';
      const g = box.querySelector('#pr-go'); if (g) g.onclick = async () => { if (!(await confirmBox(`Close period "${act.name}"? Officers cannot enter data until another period is activated.`, 'Close period'))) return; guard(async () => { await api.post('/api/periods/' + act.id + '/close', {}); RENDER.periods(c); }, 'Period closed'); };
    }
    c.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => { sub = b.getAttribute('data-s'); RENDER.periods(c); }; });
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

  // Field Activity: filter by period
  const ap = acParams; acParams = function () { const o = ap.apply(this, arguments); if (window.ACP) o.periodId = window.ACP; return o; };
  const r0 = RENDER.activities;
  RENDER.activities = async function (c) {
    window.ACP = '';
    await r0.apply(this, arguments);
    const pr = await api.get('/api/periods', {}).catch(() => null); const P = (pr && pr.items) || []; if (!P.length) return;
    const k = c.querySelector('#ac-kpis'); if (!k || document.getElementById('ac-period')) return;
    k.insertAdjacentHTML('beforebegin', `<div class="toolbar" style="margin:6px 0"><label class="muted">Period <select class="input" id="ac-period"><option value="">All periods</option>${P.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}${p.status === 'active' ? ' (open)' : ''}</option>`).join('')}</select></label></div>`);
    document.getElementById('ac-period').onchange = (e) => { window.ACP = e.target.value; acLoad(false); try { fcCards(); } catch (_) { /* ignore */ } };
  };
})();
