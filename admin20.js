'use strict';
/* ================= V38: Access Matrix (Super Admin only): per role / per user, per page, per action; field locks; templates; history ================= */
(() => {
  const AX = { data: null };
  const SUPER = () => !!(me && me.isSuper);
  const at = SECTIONS.findIndex((s) => s.k === 'sec_log');
  SECTIONS.splice(at < 0 ? 1 : at + 1, 0, { k: 'access', t: 'Access Matrix', i: 'table-cells', g: 'Punjab', roles: A, show: () => SUPER() && window.__inDistrict && window.__inDistrict() });
  const dt = (t) => (t ? new Date(t + 5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : '');
  const SAFE = ['view', 'export', 'print', 'reports'];
  const baseVal = (D, code, page, a) => { const b = D.base[code] && D.base[code][page] && D.base[code][page][a]; return typeof b === 'boolean' ? b : null; };
  // what the person effectively gets (for the coloured label only; the server decides for real)
  function eff(D, scope, key, roleCode, p) {
    const bag = D.matrix[scope === 'user' ? 'users' : 'roles'];
    const own = (bag[key] && bag[key][p.key]) || {}; const roleOwn = (D.matrix.roles[roleCode] && D.matrix.roles[roleCode][p.key]) || {};
    let explicit = Object.keys(own).length > 0; const got = {};
    p.actions.forEach((a) => {
      let v = own[a]; if (typeof v !== 'boolean') v = roleOwn[a]; if (typeof v !== 'boolean') v = baseVal(D, roleCode, p.key, a);
      if (typeof v !== 'boolean') v = roleCode === 'district_admin' ? true : SAFE.includes(a);
      got[a] = v;
    });
    const on = p.actions.filter((a) => got[a]); let st = 'Custom';
    if (!got.view) st = 'Disabled'; else if (on.length === p.actions.length) st = 'Full access'; else if (on.every((a) => SAFE.includes(a))) st = 'Read only';
    return { st, explicit, got };
  }
  const COL = { 'Full access': '#16A34A', 'Read only': '#2563EB', Custom: '#B45309', Disabled: '#9CA3AF' };
  const cell = (D, scope, key, roleCode, p) => { const e = eff(D, scope, key, roleCode, p); return `<td><button class="btn btn-xs" style="background:${COL[e.st]}1A;color:${COL[e.st]};border:1px solid ${COL[e.st]}55;white-space:nowrap" onclick="axEdit('${scope}','${esc(key)}','${roleCode}','${p.key}')">${e.st}${e.explicit ? ' •' : ''}</button></td>`; };

  async function load() { AX.data = await api.get('/api/super/matrix', {}, { nocache: true }); return AX.data; }
  const tabs = (cur) => `<div class="settabs" style="margin-bottom:12px">${[['roles', 'Roles'], ['users', 'Users'], ['fields', 'Field permissions'], ['hist', 'Change history']].map(([k, t]) => `<button class="${k === cur ? 'on' : ''}" onclick="axTab('${k}')">${t}</button>`).join('')}</div>`;
  window.axTab = (k) => { AX.tab = k; goSec('access', true); };

  RENDER.access = async (c) => {
    const D = await load(); const tab = AX.tab || 'roles';
    try { const mm = await api.get('/api/me', {}, { nocache: true }); if (mm.user && mm.user.district) me.district = mm.user.district; } catch (e) { /* ignore */ }
    const where = `<p class="muted">District: <b>${esc(me.district ? me.district.name : '')}</b>. Settings here apply to this district only. To change another district, open it first from the Districts page. A dot • means this cell was changed from the default. Only the Super Admin can see this page.</p>`;
    let body = '';
    if (tab === 'roles') {
      body = `<div class="tbl-wrap" style="overflow-x:auto"><table><thead><tr><th>Role</th>${D.pages.map((p) => `<th>${esc(p.label)}</th>`).join('')}<th></th></tr></thead><tbody>${D.roles.map((r) => `<tr><td><b>${esc(r.label)}</b></td>${D.pages.map((p) => cell(D, 'role', r.code, r.code, p)).join('')}<td style="white-space:nowrap"><button class="btn btn-outline btn-xs" onclick="axTpl('role','${r.code}')">Template…</button> <button class="btn btn-outline btn-xs" onclick="axReset('role','${r.code}')">Reset</button></td></tr>`).join('')}</tbody></table></div>`;
    } else if (tab === 'users') {
      body = `<div class="toolbar"><select id="ax-u" class="input"><option value="">Choose a user…</option>${D.users.map((u) => `<option value="${esc(u.id)}" ${AX.user === u.id ? 'selected' : ''}>${esc(u.name)} · ${esc(u.roleLabel)}</option>`).join('')}</select></div><div id="ax-ub"></div>`;
    } else if (tab === 'fields') {
      body = `<div class="toolbar"><select id="ax-fs" class="input"><option value="role:data_operator">Role: Data Operator</option>${D.roles.filter((r) => r.code !== 'data_operator').map((r) => `<option value="role:${r.code}">Role: ${esc(r.label)}</option>`).join('')}${D.users.map((u) => `<option value="user:${esc(u.id)}">User: ${esc(u.name)}</option>`).join('')}</select></div><div id="ax-fb"></div>`;
    } else {
      const h = await api.get('/api/super/matrix/history', {}, { nocache: true });
      body = table([{ h: 'When', f: (x) => esc(dt(x.at)) }, { h: 'By', f: (x) => esc(x.by || '') }, { h: 'Change', f: (x) => esc(x.action.replace(/_/g, ' ')) + (x.note ? ' · ' + esc(x.note) : '') }, { h: 'Before → After', f: (x) => esc([x.before, x.after].filter(Boolean).join(' → ')) }], h.items, { empty: 'No changes yet' });
    }
    c.innerHTML = `<div class="card">${tabs(tab)}${where}${body}</div>`;
    if (tab === 'users') {
      const draw = () => { const u = D.users.find((x) => x.id === $('#ax-u').value); AX.user = u ? u.id : ''; $('#ax-ub').innerHTML = u ? `<div class="tbl-wrap" style="overflow-x:auto"><table><thead><tr>${D.pages.map((p) => `<th>${esc(p.label)}</th>`).join('')}<th></th></tr></thead><tbody><tr>${D.pages.map((p) => cell(D, 'user', u.id, u.roleCode, p)).join('')}<td style="white-space:nowrap"><button class="btn btn-outline btn-xs" onclick="axTpl('user','${esc(u.id)}')">Template…</button> <button class="btn btn-outline btn-xs" onclick="axReset('user','${esc(u.id)}')">Reset</button></td></tr></tbody></table></div><p class="muted">Default = the user's role. "Allow" or "Deny" here only changes this person.</p>` : '<p class="muted">Pick a user.</p>'; };
      $('#ax-u').onchange = draw; draw();
    }
    if (tab === 'fields') {
      const draw = () => { const [scope, key] = $('#ax-fs').value.split(':'); const cur = (((D.matrix.fields || {})[scope === 'user' ? 'users' : 'roles'] || {})[key] || {}).consumers || {};
        $('#ax-fb').innerHTML = `<p class="muted">Set which fields of a consumer record this role or user can only <b>see</b>, not change. Billing amounts (billed / paid / balance) come only from the billing import and payments; they are controlled by the Consumers "Import" switch.</p>${Object.entries(D.consumerFields).map(([f, l]) => `<div class="form-row" style="display:flex;gap:12px;align-items:center"><label style="min-width:180px;margin:0">${esc(l)}</label><select class="input ax-f" data-f="${f}"><option value="edit">Can edit</option><option value="readonly" ${cur[f] === 'readonly' ? 'selected' : ''}>Read only</option></select></div>`).join('')}<button class="btn btn-primary btn-sm" id="ax-fsave">Save field permissions</button>`;
        $('#ax-fsave').onclick = async () => { const fields = {}; document.querySelectorAll('.ax-f').forEach((s) => { fields[s.dataset.f] = s.value === 'readonly' ? 'readonly' : null; }); if (await guard(() => api.put('/api/super/matrix/fields', { scope, key, fields }), 'Saved') !== undefined) goSec('access', true); }; };
      $('#ax-fs').onchange = draw; draw();
    }
  };

  window.axEdit = (scope, key, roleCode, page) => {
    const D = AX.data; const p = D.pages.find((x) => x.key === page); const bag = D.matrix[scope === 'user' ? 'users' : 'roles'];
    const cur = (bag[key] && bag[key][page]) || {}; const label = scope === 'user' ? (D.users.find((u) => u.id === key) || {}).name : (D.roles.find((r) => r.code === key) || {}).label;
    const e = eff(D, scope, key, roleCode, p);
    const rows = p.actions.map((a) => { const v = cur[a]; const note = !p.grantable.includes(a) && !SAFE.includes(a) ? '<span class="muted"> (cannot be opened for staff; only Deny has an effect)</span>' : '';
      return `<div class="form-row" style="display:flex;gap:12px;align-items:center"><label style="min-width:150px;margin:0">${esc(D.actionLabels[a])}${note}</label><select class="input ax-a" data-a="${a}"><option value="">Default (${e.got[a] ? 'allowed' : 'not allowed'})</option><option value="1" ${v === true ? 'selected' : ''}>Allow</option><option value="0" ${v === false ? 'selected' : ''}>Deny</option></select></div>`; }).join('');
    modal(`${label}: ${p.label}`, rows + '<div class="err" id="ax-err"></div>', [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async (bg) => {
      const actions = {}; let sensitive = false;
      bg.querySelectorAll('.ax-a').forEach((s) => { const a = s.dataset.a; const v = s.value === '' ? null : s.value === '1'; if (v !== (typeof cur[a] === 'boolean' ? cur[a] : null)) { actions[a] = v; if (v === true && a !== 'view' && !SAFE.includes(a)) sensitive = true; } });
      if (!Object.keys(actions).length) return;
      if (sensitive && !(await confirmBox(`You are giving ${label} extra power on ${p.label} (create / edit / delete / approve ...). Continue?`, 'Yes, allow', 'btn-warning'))) return false;
      try { await api.put('/api/super/matrix', { scope, key, page, actions, confirm: sensitive ? true : undefined }); toast('Saved', 'success'); goSec('access', true); } catch (er) { $('#ax-err', bg).textContent = errMsg(er); return false; }
    } }]);
  };
  window.axReset = async (scope, key) => { if (!(await confirmBox('Reset all permissions of this ' + scope + ' to the default? Field locks are reset too.', 'Reset', 'btn-warning'))) return; if (await guard(() => api.post('/api/super/matrix/reset', { scope, key, confirm: true }), 'Reset') !== undefined) goSec('access', true); };
  window.axTpl = (scope, key) => {
    const D = AX.data;
    modal('Apply a template or copy', `<div class="form-row"><label>Standard template</label><select id="tp-t" class="input"><option value="">—</option><option value="data_operator">Data Operator</option><option value="field_inspector">Field Inspector</option><option value="calling_operator">Calling Operator</option></select></div><div class="form-row"><label>or copy everything from</label><select id="tp-f" class="input"><option value="">—</option>${D.roles.map((r) => `<option value="role:${r.code}">Role: ${esc(r.label)}</option>`).join('')}${D.users.map((u) => `<option value="user:${esc(u.id)}">User: ${esc(u.name)}</option>`).join('')}</select></div><p class="muted">This replaces the current settings of the selected ${scope}.</p><div class="err" id="tp-e"></div>`,
      [{ label: 'Cancel' }, { label: 'Apply', cls: 'btn-primary', onClick: async (bg) => {
        const t = $('#tp-t', bg).value; const f = $('#tp-f', bg).value; if (!t && !f) return false;
        if (!(await confirmBox('Replace the current permissions with this template? This is a sensitive change.', 'Yes, replace', 'btn-warning'))) return false;
        const body = { to: { scope, key }, confirm: true }; if (t) body.template = t; else { const [fs, fk] = f.split(':'); body.from = { scope: fs, key: fk }; }
        try { await api.post('/api/super/matrix/copy', body); toast('Applied', 'success'); goSec('access', true); } catch (er) { $('#tp-e', bg).textContent = errMsg(er); return false; }
      } }]);
  };
})();
