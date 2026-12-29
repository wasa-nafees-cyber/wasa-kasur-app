'use strict';
/* ================= V39: Punjab Overview (district performance + downloads) and safe district retirement ================= */
(() => {
  const rs = (v) => 'Rs ' + mny(v);
  const pct = (v) => (v === null || v === undefined ? '—' : v + '%');
  const dt = (t) => (t ? new Date(t + 5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : '—');
  const stamp = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  const OV = { data: null, sort: 'recoveryPct' };
  const COLS = [['Consumers', 'consumers'], ['Billed (Rs)', 'billed'], ['Recovered (Rs)', 'recovered'], ['Outstanding (Rs)', 'outstanding'], ['Recovery %', 'recoveryPct'], ['Defaulters', 'defaulters'], ['Entries today', 'entriesToday'], ['Entries this month', 'entriesMonth'], ['Field amount this month (Rs)', 'fieldAmountMonth'], ['Officers', 'officers'], ['Officers active today', 'officersActiveToday'], ['Calls this month', 'callsMonth'], ['Pending requests', 'pendingRequests']];
  const rowOf = (d) => Object.assign({ District: d.name, Code: d.code, Status: d.status }, ...COLS.map(([h, k]) => ({ [h]: d[k] === null ? '' : d[k] })), { 'Last field entry': dt(d.lastActivityAt), 'Admin last sign-in': dt(d.adminLastLoginAt) });

  RENDER.punjab = async (c) => {
    const D = OV.data = await api.get('/api/super/overview', {}, { nocache: true });
    const T = D.totals; const kpi = (l, v, sub) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="muted" style="font-size:.72rem">${sub || ''}</div></div>`;
    const month = new Date(D.monthStart + 5 * 3600e3).toISOString().slice(0, 7);
    c.innerHTML = `<div class="card"><div class="toolbar"><div class="grow"><b>Punjab overview</b> <span class="muted">· as of ${esc(dt(D.asOf))} · field figures for ${esc(month)}</span></div>
      <select id="pv-sort" class="input"><option value="recoveryPct">Best recovery first</option><option value="outstanding">Highest outstanding first</option><option value="entriesMonth">Most field entries first</option><option value="consumers">Most consumers first</option><option value="name">District name</option></select>
      <button class="btn btn-success btn-sm" id="pv-xl"><i class="fa-solid fa-file-excel"></i> Download all districts</button></div>
      <div class="grid">${kpi('Districts', num(T.districts))}${kpi('Consumers', num(T.consumers))}${kpi('Billed', rs(T.billed), 'from consumer files')}${kpi('Recovered', rs(T.recovered))}${kpi('Outstanding', rs(T.outstanding))}${kpi('Recovery', pct(T.recoveryPct))}${kpi('Defaulters', num(T.defaulters), 'owe money, paid nothing')}${kpi('Field entries today', num(T.entriesToday), num(T.entriesMonth) + ' this month')}${kpi('Officers active today', num(T.officersActiveToday), 'of ' + num(T.officers))}${kpi('Consumer calls', num(T.callsMonth), 'this month')}</div></div>
      <div class="card" id="pv-alerts"></div><div class="card"><h3 style="margin:0 0 8px">Districts ranked</h3><div id="pv-rank"></div></div><div class="card"><h3 style="margin:0 0 8px">District details</h3><div id="pv-tbl"></div></div>`;
    $('#pv-alerts').innerHTML = D.alerts.length ? `<h3 style="margin:0 0 8px">Needs attention</h3>${D.alerts.map((a) => `<div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)"><span style="width:8px;height:8px;border-radius:50%;background:${a.level === 'warn' ? '#D97706' : '#6B7280'}"></span><b>${esc(a.district)}</b><span>${esc(a.text)}</span><button class="btn btn-outline btn-xs" style="margin-left:auto" onclick="pvOpen('${a.id}')">Open</button></div>`).join('')}` : '<b>Nothing needs attention right now.</b>';
    const draw = () => {
      OV.sort = $('#pv-sort').value; const k = OV.sort;
      const list = D.items.slice().sort((a, b) => k === 'name' ? a.name.localeCompare(b.name) : ((b[k] ?? -1) - (a[k] ?? -1)));
      const max = Math.max(1, ...D.items.map((x) => x.recoveryPct || 0));
      $('#pv-rank').innerHTML = list.map((d, i) => `<div style="display:flex;align-items:center;gap:10px;margin:6px 0"><span style="width:22px;color:var(--muted)">${i + 1}</span><span style="width:150px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(d.name)}</span><div style="flex:1;background:var(--wash,#EEF2F6);border-radius:6px;height:12px"><div style="width:${Math.round(((d.recoveryPct || 0) / max) * 100)}%;height:12px;border-radius:6px;background:var(--mint,#14B8A6)"></div></div><span style="width:64px;text-align:right">${pct(d.recoveryPct)}</span></div>`).join('') || '<span class="muted">No districts</span>';
      $('#pv-tbl').innerHTML = table([
        { h: 'District', f: (d) => `<b>${esc(d.name)}</b><br><span class="muted">${esc(d.code)}${d.status !== 'active' ? ' · switched off' : ''}</span>` },
        { h: 'Consumers', f: (d) => num(d.consumers) }, { h: 'Billed', f: (d) => rs(d.billed) }, { h: 'Recovered', f: (d) => rs(d.recovered) }, { h: 'Outstanding', f: (d) => rs(d.outstanding) }, { h: 'Recovery', f: (d) => pct(d.recoveryPct) },
        { h: 'Defaulters', f: (d) => num(d.defaulters) }, { h: 'Entries today / month', f: (d) => `${num(d.entriesToday)} / ${num(d.entriesMonth)}` }, { h: 'Officers today', f: (d) => `${num(d.officersActiveToday)} / ${num(d.officers)}` },
        { h: 'Calls', f: (d) => num(d.callsMonth) }, { h: 'Last field entry', f: (d) => esc(dt(d.lastActivityAt)) },
        { h: '', f: (d) => `<button class="btn btn-primary btn-xs" onclick="pvOpen('${d.id}')">Open</button> <button class="btn btn-outline btn-xs" onclick="pvXl('${d.id}')">Download</button>` },
      ], list, { empty: 'No districts' });
    };
    $('#pv-sort').onchange = draw; draw();
    $('#pv-xl').onclick = () => {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([Object.assign({ District: 'PUNJAB TOTAL', Code: '', Status: '' }, ...COLS.map(([h, k]) => ({ [h]: T[k] === undefined ? '' : T[k] })))].concat(D.items.map(rowOf))), 'Districts');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(D.alerts.map((a) => ({ District: a.district, Note: a.text }))), 'Needs attention');
      XLSX.writeFile(wb, `Punjab_overview_${stamp()}.xlsx`);
    };
  };
  window.pvOpen = (id) => { const i = (OV.data.items || []).findIndex((x) => x.id === id); window.DIST = (OV.data.items || []).map((x) => ({ id: x.id, name: x.name, status: x.status })); distOpen(i); };
  window.pvXl = async (id) => {
    const d = OV.data.items.find((x) => x.id === id);
    const r = await guard(() => api.get(`/api/super/districts/${id}/report`, {}, { nocache: true })); if (!r) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([rowOf(d)]), 'Summary');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.zones.map((z) => ({ Zone: z.zone, Consumers: z.consumers, 'Billed (Rs)': z.billed, 'Recovered (Rs)': z.recovered, 'Outstanding (Rs)': z.outstanding, 'Recovery %': z.billed > 0 ? Math.round((z.recovered / z.billed) * 1000) / 10 : '', Defaulters: z.defaulters }))), 'Zone-wise');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.officers.map((o) => ({ Officer: o.name, 'Entries this month': o.entries, 'Amount (Rs)': o.amount, 'Last entry': dt(o.lastAt) }))), 'Officers this month');
    XLSX.writeFile(wb, `${d.code}_performance_${stamp()}.xlsx`);
  };

  // ---------- District retirement (bottom of the Security Log page) ----------
  const _sec = RENDER.sec_log;
  RENDER.sec_log = async (c) => {
    await _sec(c);
    const R = await api.get('/api/super/retired', {}, { nocache: true });
    const rows = R.items.filter((x) => !x.homeDistrict);
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = `<h3 style="margin:0 0 6px">District retirement</h3><p class="muted">Removing a district is done in safe steps, so nothing disappears by accident:<br>1. Districts page > Edit > switch the district off. 2. Here: <b>Archive</b> (hidden everywhere, data kept, code freed). 3. After ${R.waitHours} hours: <b>Backup &amp; permanent delete</b> (needs your password and a typed phrase). An archived district can be restored until then.</p>
      <div id="rt-tbl"></div>`;
    c.appendChild(card);
    $('#rt-tbl').innerHTML = table([{ h: 'District', f: (x) => `<b>${esc(x.name)}</b><br><span class="muted">${esc(x.code)}</span>` }, { h: 'State', f: (x) => x.status === 'archived' ? `Archived ${esc(dt(x.archivedAt))}` : 'Switched off' },
      { h: '', f: (x) => { const i = rows.indexOf(x); return x.status === 'archived' ? `<button class="btn btn-outline btn-xs" onclick="rtRestore(${i})">Restore</button> <button class="btn btn-danger btn-xs" onclick="rtPurge(${i})">Backup &amp; permanent delete…</button>` : `<button class="btn btn-warning btn-xs" onclick="rtArchive(${i})">Archive…</button>`; } }], rows, { empty: 'No switched-off or archived districts' });
    window.RT = rows;
  };
  const pwModal = (title, intro, okLabel, extra, run) => modal(title, `<p>${intro}</p>${extra || ''}<div class="form-row"><label>Your Super Admin password</label><input id="rt-pw" type="password" class="input" autocomplete="current-password"></div><div class="err" id="rt-err"></div>`,
    [{ label: 'Cancel' }, { label: okLabel, cls: 'btn-danger', onClick: async (bg) => { try { await run($('#rt-pw', bg).value, bg); } catch (e) { $('#rt-err', bg).textContent = errMsg(e); return false; } } }]);
  window.rtArchive = (i) => { const d = RT[i]; pwModal('Archive ' + d.name, 'The district will be hidden everywhere and its users cannot sign in. All data is kept and you can restore it.', 'Archive', '', async (pw) => { await api.post(`/api/super/districts/${d.id}/archive`, { password: pw }); toast('Archived', 'success'); goSec('sec_log', true); }); };
  window.rtRestore = (i) => { const d = RT[i]; pwModal('Restore ' + d.name, 'The district comes back as "switched off". You can switch it on from the Districts page.', 'Restore', '', async (pw) => { await api.post(`/api/super/districts/${d.id}/restore`, { password: pw }); toast('Restored', 'success'); goSec('sec_log', true); }); };
  window.rtPurge = async (i) => {
    const d = RT[i];
    toast('Preparing backup…', 'info');
    const wb = XLSX.utils.book_new();
    const ok = await guard(async () => {
      let tables = ['users', 'zones', 'subzones', 'areas', 'consumers', 'activities', 'call_records', 'corrections', 'profile_requests'];
      for (const t of tables) { let off = 0; const all = []; for (;;) { const r = await api.get(`/api/super/districts/${d.id}/export`, { table: t, offset: off }, { nocache: true }); all.push(...r.rows); if (r.next === null) break; off = r.next; } XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(all.length ? all : [{ note: 'no rows' }]), t.slice(0, 31)); }
      XLSX.writeFile(wb, `BACKUP_${d.code}_${stamp()}.xlsx`);
      await api.post(`/api/super/districts/${d.id}/export-done`, {});
      return true;
    });
    if (!ok) return;
    pwModal('Permanently delete ' + d.name, `A backup file was downloaded. This <b>cannot be undone</b>: all users, consumers, entries and files of this district are erased.`, 'Delete forever',
      `<div class="form-row"><label>Type exactly: DELETE ${esc(d.code)}</label><input id="rt-ph" class="input" autocomplete="off"></div>`,
      async (pw, bg) => { const r = await api.post(`/api/super/districts/${d.id}/purge`, { password: pw, phrase: $('#rt-ph', bg).value }); toast('District deleted', 'success'); goSec('sec_log', true); });
  };
})();
