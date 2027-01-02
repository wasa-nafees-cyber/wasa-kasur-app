'use strict';
/* ================= V37: Punjab level (Super Admin): Districts, Security Log, one-time Super Admin setup,
   "working inside district X" banner. Everything here is hidden from every other account. ================= */
(() => {
  window.__canClaim = false;
  const SUPER = () => !!(me && me.isSuper);
  // Punjab mode = the Super Admin sees only Punjab level pages; "Open" on a district switches to district mode
  const inDistrict = () => { try { return sessionStorage.getItem('wasa_dmode') === '1'; } catch (e) { return false; } };
  window.__inDistrict = inDistrict;
  const PS = [
    { k: 'punjab', t: 'Punjab Overview', i: 'chart-column', g: 'Punjab', roles: A, show: SUPER },
    { k: 'districts', t: 'Districts', i: 'city', g: 'Punjab', roles: A, show: SUPER },
    { k: 'sec_log', t: 'Security Log', i: 'shield-halved', g: 'Punjab', roles: A, show: SUPER },
    { k: 'claim', t: 'Super Admin Setup', i: 'user-shield', g: 'System', roles: A, show: () => window.__canClaim },
  ];
  SECTIONS.unshift(PS[0], PS[1], PS[2]); SECTIONS.push(PS[3]);

  const base = () => location.origin + location.pathname.replace(/[^/]*$/, '');
  const clearCache = () => { try { Object.keys(localStorage).filter((k) => k.indexOf('wasa_rc:') === 0).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ } };
  const dt = (t) => (t ? new Date(t + 5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : '');

  // ---- landing page of a Calling Operator and the "inside district" banner ----
  const _enter = enter;
  enter = async function () {
    if (me.role === 'admin' && !me.isSuper) { try { const s = await api.get('/api/super/status', {}, { nocache: true }); window.__canClaim = !!s.canClaim; } catch (e) { /* ignore */ } }
    document.querySelectorAll('#act-banner').forEach((n) => n.remove());
    if (!me.isSuper) { try { sessionStorage.removeItem('wasa_dmode'); } catch (e) { /* ignore */ } }
    window.__punjabMode = !!(me.isSuper && !inDistrict());
    const bell = document.querySelector('.nbell'); if (bell) bell.style.display = window.__punjabMode ? 'none' : '';
    if (window.__punjabMode) { const h = (location.hash || '').replace('#', ''); const ok = SECTIONS.some((x) => x.k === h && (x.g === 'Punjab' || x.k === 'profile')); if (!ok) location.hash = '#punjab'; }
    if (me.isSuper && inDistrict() && me.district) {
      $('#content').insertAdjacentHTML('beforebegin', `<div id="act-banner" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 16px;background:#18181B;color:#fff;border-bottom:1px solid #27272A;font-size:.9rem"><span><b>${esc(me.district.name)}</b> district: you are working here as Super Admin. Every change is recorded.</span><button class="btn btn-sm" style="background:#fff;color:#0F2A43;margin-left:auto" id="act-back">Back to Punjab Overview</button></div>`);
      $('#act-back').onclick = async () => { await guard(() => api.post('/api/super/exit', {})); try { sessionStorage.removeItem('wasa_dmode'); } catch (e) { /* ignore */ } clearCache(); location.hash = '#punjab'; location.reload(); };
    }
    if (me.roleCode === 'calling_operator' && !location.hash) location.hash = '#calls_dash';
    return _enter();
  };

  RENDER.districts = async (c) => {
    const r = await api.get('/api/super/districts', {}, { nocache: true });
    const link = (code, f) => `${base()}${f}?d=${encodeURIComponent(code)}`;
    c.innerHTML = `<div class="card"><div class="toolbar"><div class="grow"><b>${r.items.length}</b> districts · <b>${num(r.items.reduce((a, x) => a + x.consumers, 0))}</b> consumers in total</div><button class="btn btn-success btn-sm" id="d-add"><i class="fa-solid fa-plus"></i> New district</button></div>
      <div id="d-body"></div></div>`;
    $('#d-body').innerHTML = table([
      { h: 'District', f: (d) => `<b>${esc(d.name)}</b><br><span class="muted">Code ${esc(d.code)}${d.id === r.currentId ? ' · you are here' : ''}</span>` },
      { h: 'Status', f: (d) => statusBadge(d.status === 'active' ? 'active' : 'disabled') },
      { h: 'District Admin', f: (d) => d.adminName ? `${esc(d.adminName)}<br><span class="muted">${esc(d.adminPhone)}</span>` : '<span class="muted">none</span>' },
      { h: 'Users', f: (d) => num(d.users) }, { h: 'Officers', f: (d) => num(d.officers) },
      { h: 'Consumers', f: (d) => num(d.consumers) }, { h: 'Entries', f: (d) => num(d.activities) },
      { h: 'Actions', f: (d) => { const i = r.items.indexOf(d); return `<button class="btn btn-primary btn-xs" onclick="distOpen(${i})">Open</button> <button class="btn btn-outline btn-xs" onclick="distLinks(${i})">Links</button> <button class="btn btn-outline btn-xs" onclick="distEdit(${i})">Edit</button>`; } },
    ], r.items, { empty: 'No districts' });
    window.DIST = r.items;
    $('#d-add').onclick = () => modal('New district',
      '<div class="form-row"><label>District name</label><input id="n-name" class="input" placeholder="e.g. Lahore"></div><div class="form-row"><label>District code (2-12 letters or digits)</label><input id="n-code" class="input" placeholder="e.g. LHR"></div>' +
      '<div class="form-row"><label>District Admin: full name</label><input id="n-an" class="input"></div><div class="form-row"><label>District Admin: phone (11 digits)</label><input id="n-ap" class="input" type="tel"></div><p class="muted">A temporary password is generated and shown once. The District Admin must change it at first sign-in.</p><div class="err" id="n-err"></div>',
      [{ label: 'Cancel' }, { label: 'Create district', cls: 'btn-primary', onClick: async (bg) => {
        try {
          const x = await api.post('/api/super/districts', { name: $('#n-name', bg).value.trim(), code: $('#n-code', bg).value.trim(), adminName: $('#n-an', bg).value.trim(), adminPhone: $('#n-ap', bg).value.trim() });
          if (x.generatedPassword) await showPassword($('#n-an', bg).value.trim(), x.generatedPassword);
          toast('District created', 'success'); goSec('districts', true);
        } catch (e) { $('#n-err', bg).textContent = errMsg(e); return false; }
      } }]);
  };
  window.distOpen = async (i) => {
    const d = window.DIST[i];
    if (d.status !== 'active' && !(await confirmBox(d.name + ' is switched off. Open it anyway?', 'Open', 'btn-warning'))) return;
    const r = await guard(() => api.post('/api/super/enter', { districtId: d.id }));
    if (r) { try { sessionStorage.setItem('wasa_dmode', '1'); } catch (e) { /* ignore */ } clearCache(); location.hash = '#dashboard'; location.reload(); }
  };
  window.distLinks = (i) => {
    const d = window.DIST[i];
    const row = (l, u) => `<div class="form-row"><label>${l}</label><input class="input" readonly onfocus="this.select()" value="${esc(u)}"></div>`;
    modal('Login links: ' + d.name, `<p class="muted">Give this district only these links. A user of another district cannot sign in through them.</p>${row('Admin Panel', base() + 'admin-panel.html?d=' + encodeURIComponent(d.code))}${row('Officer App', base() + 'officer-app.html?d=' + encodeURIComponent(d.code))}`, [{ label: 'Close', cls: 'btn-primary' }]);
  };
  window.distEdit = (i) => {
    const d = window.DIST[i];
    modal('Edit ' + d.name, `<div class="form-row"><label>District name</label><input id="e-name" class="input" value="${esc(d.name)}"></div><div class="form-row"><label>Status</label><select id="e-st" class="input"><option value="active">Active</option><option value="inactive">Switched off (nobody of this district can sign in)</option></select></div><div class="err" id="e-err"></div>`,
      [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async (bg) => {
        try { await api.patch('/api/super/districts/' + d.id, { name: $('#e-name', bg).value.trim(), status: $('#e-st', bg).value }); toast('Saved', 'success'); goSec('districts', true); } catch (e) { $('#e-err', bg).textContent = errMsg(e); return false; }
      } }]);
    $('#e-st').value = d.status;
  };

  RENDER.sec_log = async (c) => {
    const [a, l] = await Promise.all([api.get('/api/super/audit', { limit: 200 }, { nocache: true }), api.get('/api/super/logins', { limit: 100 }, { nocache: true })]);
    c.innerHTML = `<div class="card"><h3>Security log</h3><p class="muted">Append-only: nobody can edit or delete these lines.</p><div id="sl-a"></div></div><div class="card"><h3>Recent sign-ins</h3><div id="sl-l"></div></div>`;
    $('#sl-a').innerHTML = table([{ h: 'When', f: (x) => esc(dt(x.at)) }, { h: 'District', f: (x) => esc(x.district) }, { h: 'By', f: (x) => esc(x.actor || '') }, { h: 'Action', f: (x) => esc(x.action) }, { h: 'Before → After', f: (x) => esc([x.before, x.after].filter(Boolean).join(' → ')) }], a.items, { empty: 'Nothing recorded yet' });
    $('#sl-l').innerHTML = table([{ h: 'When', f: (x) => esc(dt(x.at)) }, { h: 'District', f: (x) => esc(x.district) }, { h: 'User', f: (x) => esc(x.name || x.phone) }, { h: 'Result', f: (x) => x.ok ? badge('ok', 'ok') : badge(x.reason, 'bad') }, { h: 'IP', f: (x) => esc(x.ip || '') }], l.items, { empty: 'No sign-ins yet' });
  };

  RENDER.claim = async (c) => {
    c.innerHTML = `<div class="card" style="max-width:560px"><h3>Become the Super Admin</h3><p>This is a one-time step. The Super Admin is the only Punjab-level account: it creates districts and can open and manage every district. It will no longer appear in any user list.</p>
      <p class="muted">Enter the secret that was set in Cloudflare (SUPER_ADMIN_SECRET). Never share it in chat or messages.</p>
      <div class="form-row"><label>Secret</label><input id="cl-s" type="password" class="input" autocomplete="off"></div><div class="err" id="cl-e"></div><button class="btn btn-primary" id="cl-b">Make this account the Super Admin</button></div>`;
    $('#cl-b').onclick = async () => {
      if (!(await confirmBox('Make your account the one and only Super Admin? This cannot be repeated.', 'Yes, continue', 'btn-warning'))) return;
      try { await api.post('/api/super/claim', { secret: $('#cl-s').value }); toast('Done. Please sign in again.', 'success'); await api.logout(); showLogin('Super Admin enabled. Please sign in again.'); } catch (e) { $('#cl-e').textContent = errMsg(e); }
    };
  };
})();
