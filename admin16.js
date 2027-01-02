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
    <div class="card"><h3>1. Upload or update billing data</h3>
      <p class="muted">Upload the billing file (Excel or CSV) from the billing system. Do <b>not</b> use the Consumers import for this file. Use the <b>same file format</b> again whenever bills change in the billing system: each consumer number is matched, only changed bills are updated, the others stay as they are and nothing is duplicated. If the internet drops, the upload continues from the same place. Extra columns such as Walk Sort, Property No, Ward, Bill Area, DDR, Sub Division, Connection Date or Meter R&amp;M are read automatically if the file has them.</p>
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
      <div class="toolbar" style="margin-top:10px"><label>Single bills per user per 24 hours ${inp('bp-daily', R.daily == null ? 500 : R.daily)}</label><label>Bulk bills per user per 24 hours ${inp('bp-bdaily', R.bulkDaily == null ? 30000 : R.bulkDaily)}</label><label>Most bills in one PDF ${inp('bp-bmax', R.bulkMax == null ? 25000 : R.bulkMax)}</label></div>
      <label style="display:block;margin:4px 0"><input type="checkbox" id="bp-hist" ${R.history ? 'checked' : ''} ${(typeof me !== 'undefined' && me && me.isSuper) ? '' : 'disabled'}> Print the <b>previous periods</b> table on the bill (Month / Billed / Paid / Adjustment) - "with arrears". Off = bill as before. ${(typeof me !== 'undefined' && me && me.isSuper) ? '' : '<span class="muted">(only the Super Admin can change this)</span>'}</label>
      <label style="display:block;margin:4px 0"><input type="checkbox" id="bp-wm" ${R.watermark === false ? '' : 'checked'}> Show the downloading user's name in a small grey line at the bottom of every bill: "Information copy - downloaded by NAME on DATE" (recommended)</label>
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
      ${(lg.items || []).length ? `<div style="max-height:260px;overflow:auto;margin-top:8px"><table class="tbl"><thead><tr><th>When</th><th>User</th><th>Role</th><th>Consumer</th><th>Period</th></tr></thead><tbody>${lg.items.map((l) => `<tr><td>${esc(when(l.at))}</td><td>${esc(l.user)}</td><td>${esc(l.role)}</td><td>${l.consumerNo === 'BULK' ? `Bulk: ${num(l.n)} bills` : esc(l.consumerNo)}</td><td>${esc(l.period)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin-top:8px">No downloads yet.</p>'}
    </div>`;

    c.querySelectorAll('[data-delp]').forEach((b) => { b.onclick = () => { const p = b.getAttribute('data-delp'); modal('Delete billing data', `<p>Delete all bill data of <b>${esc(p)}</b>? This cannot be undone.</p>`, [{ label: 'Cancel' }, { label: 'Delete', cls: 'btn-danger', onClick: async () => guard(async () => { await api.del('/api/bills/period', {}, { body: { period: p } }); toast('Deleted'); RENDER.billpdf(c); }) }]); }; });
    val('bp-tgo').onclick = () => { const n = val('bp-test').value.trim(); if (!n) return toast('Enter a consumer number', 'warning'); WasaBill.download(n); };
    val('bp-save').onclick = () => guard(async () => {
      const users = {}; c.querySelectorAll('[data-bu]').forEach((s) => { if (s.value === '1') users[s.getAttribute('data-bu')] = true; else if (s.value === '0') users[s.getAttribute('data-bu')] = false; });
      const daily = Math.floor(Number(val('bp-daily').value)); if (!(daily >= 1 && daily <= 100000)) return toast('Daily limit must be between 1 and 100000', 'warning');
      const v = { roles: { management: val('bp-r-m').checked, officer: val('bp-r-o').checked }, users, daily, watermark: val('bp-wm').checked, history: val('bp-hist').checked, bulkDaily: Math.max(1, Math.floor(Number(val('bp-bdaily').value)) || 30000), bulkMax: Math.max(1, Math.min(25000, Math.floor(Number(val('bp-bmax').value)) || 25000)), onelink: val('bp-one').value.trim(), ddr: val('bp-ddr').value.trim(), ward: val('bp-ward').value.trim(), billArea: val('bp-ba').value.trim(), subDivision: val('bp-sd').value.trim(), notes: [0, 1, 2].map((i) => val('bp-n' + i).value.trim()) };
      await api.put('/api/settings/bill_rules', { value: v }); toast('Saved');
    });
    val('bp-go').onclick = () => guard(async () => {
      const f = val('bp-file').files[0]; if (!f) return toast('Choose the billing file first', 'warning');
      const prog = val('bp-prog'); const go = val('bp-go'); go.disabled = true;
      const setP = (pct, msg) => { prog.innerHTML = `<div style="height:12px;border-radius:8px;background:rgba(127,127,127,.25);overflow:hidden;max-width:520px"><div style="height:100%;width:${pct}%;background:var(--accent,#0d9488);transition:width .3s"></div></div><div style="margin-top:6px">${esc(msg)}</div>`; };
      const warn = (e) => { e.preventDefault(); e.returnValue = ''; }; window.addEventListener('beforeunload', warn);
      try {
        setP(1, 'Reading the file… a big file can take up to a minute, please wait.'); await new Promise((r) => setTimeout(r, 60));
        const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true, raw: true });
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null, raw: true }).map((r) => { const o = {}; for (const k of Object.keys(r)) { const x = r[k]; o[k] = x instanceof Date ? iso(new Date(x.getTime() + 12 * 3600e3)) : x; } return o; });
        if (!rows.length) { prog.textContent = ''; return toast('The file has no rows', 'warning'); }
        const sig = `${f.name}|${f.size}|${f.lastModified}|${rows.length}`; let from = 0;
        try { const sv = JSON.parse(localStorage.getItem('wasa_bill_up') || 'null'); if (sv && sv.sig === sig && sv.next > 0 && sv.next < rows.length) from = sv.next; } catch (_) { /* start from the top */ }
        let lastErr = ''; const CH = 100; const t0 = Date.now(); const tot = { created: 0, changed: 0, unchanged: 0, skipped: 0 }; const bad = [];
        for (let i = from; i < rows.length; i += CH) {
          const chunk = rows.slice(i, i + CH); const last = i + CH >= rows.length; let res = null;
          for (let t = 0; t < 8 && !res; t++) {
            if (navigator.onLine === false) { setP(Math.floor(i / rows.length * 100), 'Internet is off. Waiting for the connection - upload continues from the same place…'); await new Promise((ok) => { const h = () => { window.removeEventListener('online', h); ok(); }; window.addEventListener('online', h); }); }
            try { res = await api.post('/api/bills/import', Object.assign({ rows: chunk, start: i + 1 }, last ? { final: true, total: rows.length } : {}), { timeout: 90000 }); } catch (e) {
              if (e && e.status === 405) throw new Error('The server (Worker) has not been updated yet. Deploy the new Worker (npx.cmd wrangler deploy), then upload again.');
              if (e && e.status && e.status < 500 && e.status !== 408 && e.status !== 429) throw e;
              lastErr = e && (e.status ? 'server error ' + e.status + (e.code ? ' ' + e.code : '') : 'no connection'); try { console.error('bill upload', e); } catch (_) { /* ignore */ }
              setP(Math.floor(i / rows.length * 100), `Problem (${lastErr}), retrying (${t + 1}/8)…`); await new Promise((ok) => setTimeout(ok, Math.min(15000, 1500 * (t + 1))));
            }
          }
          if (!res) { try { localStorage.setItem('wasa_bill_up', JSON.stringify({ sig, next: i })); } catch (_) { /* ignore */ } throw new Error(`Paused at ${Math.floor(i / rows.length * 100)}% (${lastErr || 'unknown problem'}). Press Upload again: it continues from this place, nothing is uploaded twice.`); }
          for (const k of Object.keys(tot)) tot[k] += res[k] || 0; if (res.badRows && bad.length < 5) bad.push(...res.badRows.map((n) => n + i));
          const done = Math.min(i + CH, rows.length); const el = (Date.now() - t0) / 1000; const rate = (done - from) / Math.max(el, 1); const eta = Math.ceil((rows.length - done) / Math.max(rate, 1));
          try { localStorage.setItem('wasa_bill_up', JSON.stringify({ sig, next: done })); } catch (_) { /* ignore */ }
          setP(Math.floor(done / rows.length * 100), `${Math.floor(done / rows.length * 100)}%  -  ${num(done)} of ${num(rows.length)} rows` + (last ? '' : `  -  about ${eta > 60 ? Math.ceil(eta / 60) + ' min' : eta + ' sec'} left`) + (from && i === from ? '  (continuing from the previous place)' : ''));
        }
        try { localStorage.removeItem('wasa_bill_up'); } catch (_) { /* ignore */ }
        setP(100, `Done. New: ${num(tot.created)}, changed: ${num(tot.changed)}, unchanged: ${num(tot.unchanged)}, skipped: ${num(tot.skipped)}` + (bad.length ? ` (check rows ${bad.join(', ')} - consumer number or period missing)` : ''));
        toast('Billing data uploaded'); setTimeout(() => RENDER.billpdf(c), 2500);
      } catch (e) { setP(0, e.message || 'Upload stopped'); toast(e.message || 'Upload stopped', 'error'); } finally { window.removeEventListener('beforeunload', warn); go.disabled = false; }
    });
  };
})();
