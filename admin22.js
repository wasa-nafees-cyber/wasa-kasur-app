'use strict';
/* ================= V40: Collection History - upload billed / paid / balance for every billing period (Settings), and the monthly view in Punjab Overview ================= */
(() => {
  TABS.push({ k: 'collhist', t: 'Collection History' });
  const rs = (n) => 'Rs ' + num(Math.round(Number(n) || 0));
  const pc = (v) => (v == null ? '-' : v.toFixed(1) + '%');
  const val = (id) => document.getElementById(id);
  const monthName = (p) => { const [y, m] = String(p).split('-'); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][(+m || 1) - 1] + ' ' + y; };
  const bar = (v) => `<div style="height:8px;border-radius:6px;background:var(--line,rgba(127,127,127,.25));min-width:70px;overflow:hidden"><div style="height:100%;width:${Math.max(0, Math.min(100, v || 0))}%;background:var(--accent,#0d9488)"></div></div>`;
  const iso = (d) => { const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };

  RENDER.collhist = async function (c) {
    if (!isAdmin()) { c.innerHTML = '<div class="card"><p class="muted">Only the Admin can upload collection history.</p></div>'; return; }
    const sm = await api.get('/api/collections/summary', {}, { nocache: true }).catch(() => ({ periods: [] }));
    const P = sm.periods || []; const dflt = new Date(); dflt.setMonth(dflt.getMonth() - 1); const dm = dflt.getFullYear() + '-' + String(dflt.getMonth() + 1).padStart(2, '0');
    c.innerHTML = `
    <div class="card"><h3>Upload collection report of one billing month</h3>
      <p class="muted">Excel or CSV with the columns: <b>Consumer No, Consumer Name, Address, Commercial Category, Type</b> (Residential / Commercial), <b>Billed, Paid</b> and Balance. Balance is always worked out as Billed minus Paid. Choose the month this report belongs to and upload. You can upload one month at a time, in any order. Uploading the same month again <b>updates</b> it, nothing is duplicated. If the internet drops, the upload continues from the same place.${sm.needsMigration ? ' <b style="color:#B45309">The database must be updated first (migration 0018).</b>' : ''}</p>
      <div class="toolbar"><label>Billing month <input type="month" class="input" id="ch-month" value="${dm}"></label><input type="file" id="ch-file" accept=".xlsx,.xls,.csv" class="input"><button class="btn btn-primary btn-sm" id="ch-go">Upload</button></div>
      <label style="display:block;margin:8px 0"><input type="checkbox" id="ch-cur"> Also set this month's billed / paid / balance as each consumer's <b>current</b> figures (use for the latest month only)</label>
      <div id="ch-prog" class="muted" style="margin-top:6px"></div></div>
    <div class="card"><h3>Uploaded months</h3>${P.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Month</th><th>Consumers</th><th>Billed</th><th>Paid</th><th>Balance</th><th>Recovery</th><th></th><th></th></tr></thead><tbody>${P.map((p) => `<tr><td>${esc(monthName(p.period))}</td><td>${num(p.consumers)}</td><td>${rs(p.billed)}</td><td>${rs(p.paid)}</td><td>${rs(p.balance)}</td><td>${pc(p.recoveryPct)}</td><td>${bar(p.recoveryPct)}</td><td style="white-space:nowrap"><button class="btn btn-outline btn-xs" data-dl="${esc(p.period)}">Download</button> <button class="btn btn-outline btn-xs" data-del="${esc(p.period)}">Delete</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nothing uploaded yet.</p>'}</div>`;
    c.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { const p = b.getAttribute('data-del'); modal('Delete collection data', `<p>Delete the uploaded collection report of <b>${esc(monthName(p))}</b>? You can upload it again later.</p>`, [{ label: 'Cancel' }, { label: 'Delete', cls: 'btn-danger', onClick: async () => guard(async () => { await api.del('/api/collections/period', {}, { body: { period: p } }); toast('Deleted'); RENDER.collhist(c); }) }]); }; });
    c.querySelectorAll('[data-dl]').forEach((b) => { b.onclick = () => guard(async () => {
      const p = b.getAttribute('data-dl'); let off = 0; const out = [];
      for (let i = 0; i < 500; i++) { const r = await api.get('/api/collections/period/' + p, { offset: off }, { nocache: true }); out.push(...r.rows.map((x) => ({ 'Consumer No': x.consumerNo, 'Consumer Name': x.name, Address: x.address, 'Commercial Category': x.ccat, Type: x.ctype, Billed: x.billed, Paid: x.paid, Balance: x.balance }))); if (r.next == null) break; off = r.next; }
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(out), 'Collection ' + p); XLSX.writeFile(wb, 'Collection_' + p + '.xlsx');
    }); });
    val('ch-go').onclick = () => guard(async () => {
      const f = val('ch-file').files[0]; const period = val('ch-month').value; if (!/^\d{4}-\d{2}$/.test(period)) return toast('Choose the billing month', 'warning'); if (!f) return toast('Choose the file first', 'warning');
      const apply = val('ch-cur').checked; const prog = val('ch-prog'); const go = val('ch-go'); go.disabled = true;
      const setP = (pct, msg) => { prog.innerHTML = `<div style="height:12px;border-radius:8px;background:rgba(127,127,127,.25);overflow:hidden;max-width:520px"><div style="height:100%;width:${pct}%;background:var(--accent,#0d9488);transition:width .3s"></div></div><div style="margin-top:6px">${esc(msg)}</div>`; };
      const warn = (e) => { e.preventDefault(); e.returnValue = ''; }; window.addEventListener('beforeunload', warn);
      try {
        setP(1, 'Reading the file, please wait…'); await new Promise((r) => setTimeout(r, 60));
        const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true, raw: true });
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null, raw: true }).map((r) => { const o = {}; for (const k of Object.keys(r)) { const x = r[k]; o[k] = x instanceof Date ? iso(new Date(x.getTime() + 12 * 3600e3)) : x; } return o; });
        if (!rows.length) { prog.textContent = ''; return toast('The file has no rows', 'warning'); }
        const sig = `${f.name}|${f.size}|${f.lastModified}|${rows.length}|${period}`; let from = 0;
        try { const sv = JSON.parse(localStorage.getItem('wasa_coll_up') || 'null'); if (sv && sv.sig === sig && sv.next > 0 && sv.next < rows.length) from = sv.next; } catch (_) { /* start from the top */ }
        const CH = 100; let saved = 0; let skipped = 0; const bad = []; let lastErr = '';
        for (let i = from; i < rows.length; i += CH) {
          const last = i + CH >= rows.length; let res = null;
          for (let t = 0; t < 8 && !res; t++) {
            if (navigator.onLine === false) { setP(Math.floor(i / rows.length * 100), 'Internet is off. The upload continues from the same place when it is back…'); await new Promise((ok) => { const h = () => { window.removeEventListener('online', h); ok(); }; window.addEventListener('online', h); }); }
            try { res = await api.post('/api/collections/import', Object.assign({ period, rows: rows.slice(i, i + CH), applyCurrent: apply }, last ? { final: true, total: rows.length } : {}), { timeout: 90000 }); } catch (e) {
              if (e && e.status === 405) throw new Error('The server (Worker) has not been updated yet. Deploy the new Worker, then upload again.');
              if (e && e.status === 412) throw new Error('The database must be updated first: run the migrations command (migration 0018), then upload again.');
              if (e && e.status && e.status < 500 && e.status !== 408 && e.status !== 429) throw e;
              lastErr = e && (e.status ? 'server error ' + e.status : 'no connection'); setP(Math.floor(i / rows.length * 100), `Problem (${lastErr}), trying again (${t + 1}/8)…`); await new Promise((ok) => setTimeout(ok, Math.min(15000, 1500 * (t + 1))));
            }
          }
          if (!res) { try { localStorage.setItem('wasa_coll_up', JSON.stringify({ sig, next: i })); } catch (_) { /* ignore */ } throw new Error(`Paused at ${Math.floor(i / rows.length * 100)}% (${lastErr || 'unknown problem'}). Press Upload again: it continues from this place.`); }
          saved += res.saved || 0; skipped += res.skipped || 0; if (res.badRows && bad.length < 5) bad.push(...res.badRows.map((n) => n + i));
          const done = Math.min(i + CH, rows.length); try { localStorage.setItem('wasa_coll_up', JSON.stringify({ sig, next: done })); } catch (_) { /* ignore */ }
          setP(Math.floor(done / rows.length * 100), `${Math.floor(done / rows.length * 100)}%  -  ${num(done)} of ${num(rows.length)} rows`);
        }
        try { localStorage.removeItem('wasa_coll_up'); } catch (_) { /* ignore */ }
        setP(100, `Done for ${monthName(period)}: ${num(saved)} consumers saved` + (skipped ? `, ${num(skipped)} rows skipped (check rows ${bad.join(', ')}: consumer number or amounts not valid)` : ''));
        toast('Collection report uploaded'); setTimeout(() => RENDER.collhist(c), 2500);
      } catch (e) { setP(0, e.message || 'Upload stopped'); toast(e.message || 'Upload stopped', 'error'); } finally { window.removeEventListener('beforeunload', warn); go.disabled = false; }
    });
  };

  // ---- Punjab overview: monthly collection of every district ----
  const p0 = RENDER.punjab;
  if (p0) RENDER.punjab = async function (c) {
    await p0.apply(this, arguments);
    try {
      const D = await api.get('/api/super/collections', {}, { nocache: true }); const per = D.periods.slice(0, 6);
      const card = document.createElement('div'); card.className = 'card'; card.id = 'pv-coll';
      if (!per.length) { card.innerHTML = '<h3 style="margin:0 0 6px">Monthly collection</h3><p class="muted">No collection reports uploaded yet. Each District Admin can upload them in Settings, Collection History (or open a district and upload for it).</p>'; c.appendChild(card); return; }
      const cell = (it, p) => { const x = it.periods.find((q) => q.period === p); return x ? `<td>${pc(x.recoveryPct)}<div class="muted" style="font-size:.7rem">${rs(x.paid)} of ${rs(x.billed)}</div></td>` : '<td class="muted">-</td>'; };
      const tot = (p) => { let b = 0; let q = 0; D.items.forEach((it) => { const x = it.periods.find((y) => y.period === p); if (x) { b += x.billed; q += x.paid; } }); return { b, q }; };
      card.innerHTML = `<div class="toolbar"><div class="grow"><h3 style="margin:0">Monthly collection (uploaded reports)</h3></div><button class="btn btn-success btn-sm" id="pv-cx"><i class="fa-solid fa-file-excel"></i> Download</button></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>District</th>${per.map((p) => `<th>${esc(monthName(p))}</th>`).join('')}</tr></thead><tbody>${D.items.map((it) => `<tr><td><b>${esc(it.name)}</b></td>${per.map((p) => cell(it, p)).join('')}</tr>`).join('')}
        <tr><td><b>Punjab total</b></td>${per.map((p) => { const t = tot(p); return `<td><b>${t.b > 0 ? pc(t.q / t.b * 100) : '-'}</b><div class="muted" style="font-size:.7rem">${rs(t.q)} of ${rs(t.b)}</div></td>`; }).join('')}</tr></tbody></table></div>`;
      c.appendChild(card);
      val('pv-cx').onclick = () => { const rows = []; D.items.forEach((it) => it.periods.forEach((x) => rows.push({ District: it.name, Month: x.period, Consumers: x.consumers, Billed: x.billed, Paid: x.paid, Balance: x.balance, 'Recovery %': x.recoveryPct, 'Residential billed': x.residential.billed, 'Residential paid': x.residential.paid, 'Commercial billed': x.commercial.billed, 'Commercial paid': x.commercial.paid }))); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Monthly collection'); XLSX.writeFile(wb, 'Punjab_monthly_collection_' + iso(new Date()) + '.xlsx'); };
    } catch (e) { /* the card is optional */ }
  };
})();
