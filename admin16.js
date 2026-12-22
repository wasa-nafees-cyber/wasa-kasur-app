'use strict';
/* ================= V32: Settings > Bill PDF (upload billing data, who may download, defaults, log) + button flag on the Consumers page ================= */
(() => {
  TABS.push({ k: 'billpdf', t: 'Bill PDF' });
  const r0 = RENDER.consumers;
  RENDER.consumers = async function (c) { try { window.CN_BILL = window.WasaBill ? await WasaBill.can(true) : false; } catch (_) { window.CN_BILL = false; } return r0.apply(this, arguments); };

  const iso = (d) => { const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const val = (id) => document.getElementById(id);
  const when = (t) => new Date(t).toLocaleString();

  RENDER.billpdf = async function (c) {
    if (!isAdmin()) { c.innerHTML = '<div class="card"><p class="muted">Only the Admin can manage bill PDFs.</p></div>'; return; }
    const [rs, sm, us, lg] = await Promise.all([api.get('/api/settings/bill_rules', {}, { nocache: true }).catch(() => null), api.get('/api/bills/summary', {}, { nocache: true }).catch(() => ({ periods: [] })), api.get('/api/users', {}, { nocache: true }).catch(() => ({ items: [] })), api.get('/api/bills/log', {}, { nocache: true }).catch(() => ({ items: [] }))]);
    const R = (rs && rs.value) || {}; const roles = R.roles || {}; const usr = R.users || {};
    const notes = R.notes || ['Bill includes following subsidy by Govt. of Punjab', 'Subsidy of Rs.368     upto 3 Marla (Only Domestic)', 'Subsidy of Rs.438     3.1 to 5 Marla (Only Domestic)'];
    const staff = (us.items || []).filter((u) => (u.role === 'management' || u.role === 'officer') && u.status !== 'rejected');
    const inp = (id, v, ph) => `<input class="input" id="${id}" value="${esc(v == null ? '' : v)}" placeholder="${esc(ph || '')}">`;
    c.innerHTML = `
    <div class="card"><h3>1. Upload billing data</h3>
      <p class="muted">Upload the billing file (Excel or CSV) from the billing system. Do <b>not</b> use the Consumers import for this file. Re-uploading the same month replaces its rows. Extra columns such as Walk Sort, Property No, Ward, Bill Area, DDR, Sub Division, Connection Date or Meter R&amp;M are read automatically if the file has them.</p>
      <div class="toolbar"><input type="file" id="bp-file" accept=".xlsx,.xls,.csv" class="input"><button class="btn btn-primary btn-sm" id="bp-go">Upload</button></div>
      <div id="bp-prog" class="muted" style="margin-top:6px"></div>
      <h4 style="margin:12px 0 6px">Uploaded months</h4>
      ${(sm.periods || []).length ? `<table class="tbl"><thead><tr><th>Period</th><th>Consumers</th><th>Updated</th><th></th></tr></thead><tbody>${sm.periods.map((p) => `<tr><td>${esc(p.period)}</td><td>${num(p.count)}</td><td>${esc(when(p.at))}</td><td><button class="btn btn-outline btn-sm" data-delp="${esc(p.period)}">Delete</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">No billing data uploaded yet.</p>'}
    </div>
    <div class="card"><h3>2. Who can download</h3>
      <p class="muted">Off by default. Admin can always download. Officers can only download consumers inside their own data limit.</p>
      <label style="display:block;margin:4px 0"><input type="checkbox" id="bp-r-m" ${roles.management ? 'checked' : ''}> All Management users</label>
      <label style="display:block;margin:4px 0"><input type="checkbox" id="bp-r-o" ${roles.officer ? 'checked' : ''}> All Officers</label>
      <h4 style="margin:12px 0 6px">Individual overrides</h4>
      <div style="max-height:260px;overflow:auto"><table class="tbl"><thead><tr><th>User</th><th>Role</th><th>Bill PDF</th></tr></thead><tbody>${staff.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.role)}</td><td><select class="input" data-bu="${esc(u.id)}"><option value="">Follow role</option><option value="1" ${usr[u.id] === true ? 'selected' : ''}>Allow</option><option value="0" ${usr[u.id] === false ? 'selected' : ''}>Deny</option></select></td></tr>`).join('') || '<tr><td colspan="3" class="muted">No users</td></tr>'}</tbody></table></div>
      <div class="toolbar" style="margin-top:10px"><label>Downloads per user per 24 hours ${inp('bp-daily', R.daily == null ? 500 : R.daily)}</label></div>
      <label style="display:block;margin:4px 0"><input type="checkbox" id="bp-wm" ${R.watermark === false ? '' : 'checked'}> Print a small grey line at the page bottom: "Information copy - downloaded by NAME on DATE" (recommended)</label>
    </div>
    <div class="card"><h3>3. Bill defaults</h3>
      <p class="muted">Used only where the billing or consumer file has no value for the consumer.</p>
      <div class="toolbar"><label>1LINK prefix ${inp('bp-one', R.onelink == null ? '165272' : R.onelink)}</label><label>DDR/Town ${inp('bp-ddr', R.ddr == null ? '0000' : R.ddr)}</label><label>Ward ${inp('bp-ward', R.ward == null ? '0' : R.ward)}</label><label>Bill Area ${inp('bp-ba', R.billArea == null ? '0000' : R.billArea)}</label><label>Sub Division ${inp('bp-sd', R.subDivision || '')}</label></div>
      <p class="muted">Top notes of the bill (leave a line empty to hide it)</p>
      ${[0, 1, 2].map((i) => inp('bp-n' + i, notes[i] || '')).join('<div style="height:6px"></div>')}
      <div class="toolbar" style="margin-top:12px"><button class="btn btn-primary" id="bp-save">Save settings</button></div>
    </div>
    <div class="card"><h3>4. Test and recent downloads</h3>
      <div class="toolbar"><input class="input" id="bp-test" placeholder="Consumer number"><button class="btn btn-outline btn-sm" id="bp-tgo">Download bill PDF</button></div>
      ${(lg.items || []).length ? `<div style="max-height:260px;overflow:auto;margin-top:8px"><table class="tbl"><thead><tr><th>When</th><th>User</th><th>Role</th><th>Consumer</th><th>Period</th></tr></thead><tbody>${lg.items.map((l) => `<tr><td>${esc(when(l.at))}</td><td>${esc(l.user)}</td><td>${esc(l.role)}</td><td>${esc(l.consumerNo)}</td><td>${esc(l.period)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin-top:8px">No downloads yet.</p>'}
    </div>`;

    c.querySelectorAll('[data-delp]').forEach((b) => { b.onclick = () => { const p = b.getAttribute('data-delp'); modal('Delete billing data', `<p>Delete all bill data of <b>${esc(p)}</b>? This cannot be undone.</p>`, [{ label: 'Cancel' }, { label: 'Delete', cls: 'btn-danger', onClick: async () => guard(async () => { await api.del('/api/bills/period', {}, { body: { period: p } }); toast('Deleted'); RENDER.billpdf(c); }) }]); }; });
    val('bp-tgo').onclick = () => { const n = val('bp-test').value.trim(); if (!n) return toast('Enter a consumer number', 'warning'); WasaBill.download(n); };
    val('bp-save').onclick = () => guard(async () => {
      const users = {}; c.querySelectorAll('[data-bu]').forEach((s) => { if (s.value === '1') users[s.getAttribute('data-bu')] = true; else if (s.value === '0') users[s.getAttribute('data-bu')] = false; });
      const daily = Math.floor(Number(val('bp-daily').value)); if (!(daily >= 1 && daily <= 100000)) return toast('Daily limit must be between 1 and 100000', 'warning');
      const v = { roles: { management: val('bp-r-m').checked, officer: val('bp-r-o').checked }, users, daily, watermark: val('bp-wm').checked, onelink: val('bp-one').value.trim(), ddr: val('bp-ddr').value.trim(), ward: val('bp-ward').value.trim(), billArea: val('bp-ba').value.trim(), subDivision: val('bp-sd').value.trim(), notes: [0, 1, 2].map((i) => val('bp-n' + i).value.trim()) };
      await api.put('/api/settings/bill_rules', { value: v }); toast('Saved');
    });
    val('bp-go').onclick = () => guard(async () => {
      const f = val('bp-file').files[0]; if (!f) return toast('Choose the billing file first', 'warning');
      const prog = val('bp-prog'); prog.textContent = 'Reading file…';
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true, raw: true });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null, raw: true }).map((r) => { const o = {}; for (const k of Object.keys(r)) { const x = r[k]; o[k] = x instanceof Date ? iso(new Date(x.getTime() + 12 * 3600e3)) : x; } return o; });
      if (!rows.length) return toast('The file has no rows', 'warning');
      let saved = 0; let skipped = 0; const bad = [];
      for (let i = 0; i < rows.length; i += 400) {
        const chunk = rows.slice(i, i + 400); const last = i + 400 >= rows.length; let res = null;
        for (let t = 0; t < 3 && !res; t++) { try { res = await api.post('/api/bills/import', last ? { rows: chunk, final: true, total: rows.length } : { rows: chunk }); } catch (e) { if (t === 2) throw e; await new Promise((ok) => setTimeout(ok, 1200)); } }
        saved += res.saved; skipped += res.skipped; if (res.badRows && bad.length < 5) bad.push(...res.badRows.map((n) => n + i));
        prog.textContent = `Uploading… ${Math.min(i + 400, rows.length)} / ${rows.length}`;
      }
      prog.textContent = `Done: ${saved} saved, ${skipped} skipped` + (bad.length ? ` (check rows ${bad.slice(0, 5).join(', ')} - consumer number or period missing)` : '');
      toast('Billing data uploaded'); setTimeout(() => RENDER.billpdf(c), 1500);
    });
  };
})();
