'use strict';
/* ================= V32: Bill PDF page (Operations). Single bill by consumer number, or many bills of a zone / sub-zone / area / type in ONE pdf,
   in the order of the uploaded billing file. Shown only to users the Admin allowed (Settings > Bill PDF). ================= */
(() => {
  SECTIONS.splice(SECTIONS.findIndex((s) => s.k === 'delivery') + 1, 0, { k: 'billdl', t: 'Bill PDF', i: 'file-pdf', g: 'Operations', roles: AM });
  const nb0 = buildNav;
  buildNav = function () {
    nb0.apply(this, arguments);
    const l = document.querySelector('.sb-link[data-sec="billdl"]'); if (!l) return; l.style.display = 'none';
    if (window.WasaBill) WasaBill.can(true).then((ok) => { if (ok) l.style.display = ''; });
  };

  const BD = { groups: [], max: 25000, period: '', sort: 'seq', dir: 'asc', off: 0, open: false, q: '', busy: false, cancel: false };
  const F = { zone: 'bd-z', subzone: 'bd-s', area: 'bd-a', ctype: 'bd-t', ccat: 'bd-k' };
  const sel = (id) => [...(MS[id] ? MS[id].sel : [])];
  const G = (g, k) => g[k] || '(none)';
  const match = (g, skip) => (skip !== 'zone' ? !sel('bd-z').length || sel('bd-z').includes(G(g, 'zone')) : true) && (skip !== 'subzone' ? !sel('bd-s').length || sel('bd-s').includes(G(g, 'subzone')) : true) && (skip !== 'area' ? !sel('bd-a').length || sel('bd-a').includes(G(g, 'area')) : true) && (skip !== 'ctype' ? !sel('bd-t').length || sel('bd-t').includes(G(g, 'ctype')) : true) && (skip !== 'ccat' ? !sel('bd-k').length || sel('bd-k').includes(G(g, 'ccat')) : true);
  const m2 = (v) => (v == null || v === '' || isNaN(v) ? '' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const count = (g) => g.reduce((a, x) => a + x.n, 0);
  const opts = (key, skipFrom) => { const m = new Map(); BD.groups.filter((g) => match(g, key) && (!skipFrom || true)).forEach((g) => { const v = G(g, key); m.set(v, (m.get(v) || 0) + g.n); }); return [...m].sort((a, b) => String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true })).map(([v, n]) => ({ v: v, t: `${v} (${num(n)})` })); };
  const query = (extra) => { const q = { period: BD.period }; for (const k of Object.keys(F)) { const v = sel(F[k]); if (v.length) q[k] = v.join('|'); } return Object.assign(q, extra || {}); };
  const total = () => count(BD.groups.filter((g) => match(g)));

  function repaint() {
    if (!$('#bd-total')) return; // the page was left while a request was still running
    msSetOpts('bd-z', opts('zone')); msSetOpts('bd-s', opts('subzone')); msSetOpts('bd-a', opts('area')); msSetOpts('bd-t', opts('ctype')); msSetOpts('bd-k', opts('ccat'));
    const ck = $('#bd-k-wrap'); if (ck) ck.style.display = BD.groups.some((g) => g.ccat) ? '' : 'none';
    $('#bd-total').value = num(total()); BD.off = 0; if (BD.open) loadList(true);
  }
  async function loadList(withCount) {
    const box = $('#bd-list'); if (!box) return;
    try {
      const r = await api.get('/api/bills/list', query({ sort: BD.sort, dir: BD.dir, offset: BD.off, limit: 100, q: BD.q, count: withCount ? 1 : '' }), { nocache: true });
      if (r.total != null) BD.listTotal = r.total;
      const H = [['seq', '#'], ['no', 'Consumer No'], ['name', 'Name'], [null, 'Address'], ['zone', 'Zone'], ['subzone', 'Sub-zone'], ['area', 'Area'], ['ctype', 'Type'], ['ccat', 'Cat.'], ['net', 'Amount payable']];
      box.innerHTML = `<div class="muted" style="margin:6px 0">${num(BD.listTotal || 0)} bills ${BD.q ? '(search)' : ''} · showing ${num(BD.off + 1)}–${num(Math.min(BD.off + 100, BD.listTotal || 0))}</div><div style="overflow:auto;max-height:420px"><table class="tbl"><thead><tr>${H.map(([k, t]) => `<th ${k ? `style="cursor:pointer" onclick="bdSort('${k}')"` : ''}>${esc(t)}${BD.sort === k ? (BD.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>${r.items.map((x, i) => `<tr><td>${BD.off + i + 1}</td><td>${esc(x.consumerNo)}</td><td>${esc(x.name)}</td><td>${esc(x.address)}</td><td>${esc(x.zone)}</td><td>${esc(x.subzone)}</td><td>${esc(x.area)}</td><td>${esc(x.ctype)}</td><td>${esc(x.ccat)}</td><td style="text-align:right">${m2(x.net)}</td><td>${WasaBill.btn(x.consumerNo, 'PDF')}</td></tr>`).join('') || '<tr><td colspan="11" class="muted">No bills match</td></tr>'}</tbody></table></div><div class="toolbar" style="margin-top:6px"><button class="btn btn-outline btn-sm" ${BD.off ? '' : 'disabled'} onclick="bdPage(-1)">Previous</button><button class="btn btn-outline btn-sm" ${BD.off + 100 < (BD.listTotal || 0) ? '' : 'disabled'} onclick="bdPage(1)">Next</button></div>`;
    } catch (e) { box.innerHTML = `<p class="muted">${esc(WasaBill.explain(e))}</p>`; }
  }
  window.bdSort = (k) => { if (BD.sort === k) BD.dir = BD.dir === 'asc' ? 'desc' : 'asc'; else { BD.sort = k; BD.dir = 'asc'; } BD.off = 0; loadList(false); };
  window.bdPage = (d) => { BD.off = Math.max(0, BD.off + d * 100); loadList(false); };

  let peekT = null;
  async function peek() {
    const inp = $('#bd-no'); const chip = $('#bd-chip'); if (!inp || !chip) return; const no = inp.value.trim();
    if (!no) { chip.textContent = ''; return; }
    if (!/^[A-Za-z0-9-]{4,40}$/.test(no)) { chip.textContent = ''; return; }
    try { const r = await api.get('/api/bills/by-no/' + encodeURIComponent(no), { peek: 1, period: BD.period }, { nocache: true }); if (!$('#bd-no') || $('#bd-no').value.trim() !== no) return;
      chip.innerHTML = `<b>${esc(r.bill.name || r.info.name || '')}</b> · Zone: ${esc(r.info.zone || '-')} · Sub-zone: ${esc(r.info.subzone || '-')} · Area: ${esc(r.info.area || '-')} · ${esc(r.bill.category || '')}${r.bill.commCategory ? ' - ' + esc(r.bill.commCategory) : ''} · Payable ${m2(r.bill.netAmount)}`; chip.style.color = ''; }
    catch (e) { chip.textContent = e.status === 404 ? 'No bill found for this consumer number.' : WasaBill.explain(e); chip.style.color = '#dc2626'; }
  }

  async function go() {
    if (BD.busy) return; const no = $('#bd-no').value.trim();
    if (no) return WasaBill.download(no, BD.period);
    const n = total(); if (!n) return toast('No bills match the filters', 'warning');
    if (n > BD.max) return toast(`Too many bills (${num(n)}). Choose filters so that at most ${num(BD.max)} bills are selected.`, 'warning');
    BD.busy = true; BD.cancel = false; const btn = $('#bd-go'); btn.disabled = true; $('#bd-cancel').style.display = '';
    const bar = $('#bd-prog'); const t0 = Date.now();
    const show = (done, tot, phase) => { if (done == null) { bar.querySelector('.bd-msg').textContent = phase; return; } const p = Math.min(100, Math.floor(done / Math.max(tot, 1) * 100)); const el = (Date.now() - t0) / 1000; const eta = Math.ceil(el / Math.max(done, 1) * (tot - done)); bar.innerHTML = `<div style="height:14px;border-radius:8px;background:rgba(127,127,127,.25);overflow:hidden"><div style="height:100%;width:${p}%;background:var(--accent,#0d9488);transition:width .2s"></div></div><div class="bd-msg" style="margin-top:6px">${p}% · ${num(done)} of ${num(tot)} bills · ${esc(phase)}${p < 100 && done > 200 ? ` · about ${eta > 60 ? Math.ceil(eta / 60) + ' min' : eta + ' sec'} left` : ''}</div>`; };
    show(0, n, 'Starting…');
    try {
      const r = await WasaBill.bulk({ query: query(), total: n, onProgress: show, cancelled: () => BD.cancel, filename: `WASA_Bills_${BD.period || 'all'}_${num(n).replace(/,/g, '')}.pdf` });
      bar.innerHTML = `<div class="bd-msg" style="color:#16a34a;font-weight:600">PDF downloaded: ${num(r.pages)} bills in one file (${(r.bytes / 1048576).toFixed(1)} MB).</div>`; toast('PDF downloaded');
    } catch (e) { bar.innerHTML = `<div class="bd-msg" style="color:#dc2626">${e.message === 'cancelled' ? 'Cancelled.' : esc(e.message === 'empty' ? 'No bills found.' : WasaBill.explain(e))}</div>`; }
    BD.busy = false; btn.disabled = false; $('#bd-cancel').style.display = 'none';
  }

  RENDER.billdl = async function (c) {
    let o; try { o = await api.get('/api/bills/options', {}, { nocache: true }); } catch (e) { c.innerHTML = `<div class="card"><p class="muted">${esc(WasaBill.explain(e))}</p></div>`; return; }
    BD.groups = o.groups; BD.max = o.max || 25000; BD.period = o.period; BD.open = false; BD.q = ''; BD.sort = 'seq'; BD.dir = 'asc'; BD.off = 0;
    c.innerHTML = `<div class="card"><h3>Download bill PDF</h3>
      <p class="muted">Type a consumer number for one bill, or leave it empty and choose Zone, Sub-zone, Area or Type to download all those bills in one PDF (in the same order as the billing file).</p>
      <div class="bd-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">
        <label>WASA<input class="input" value="WASA Kasur (KSR)" disabled></label>
        <label>Sub Division<input class="input" value="" placeholder="(not used)" disabled></label>
        <label>Billing period<select id="bd-per" class="input">${(o.periods || [o.period]).map((p) => `<option ${p === o.period ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
        <label>User name<input class="input" value="${esc(me.name || '')}" disabled></label>
      </div>
      <div style="margin-top:12px"><label>Consumer number<input id="bd-no" class="input" inputmode="numeric" autocomplete="off" placeholder="e.g. 2099011493"></label><div id="bd-chip" class="muted" style="margin-top:6px;min-height:20px"></div></div>
      <h4 style="margin:14px 0 6px">Or select a group</h4>
      <div class="toolbar" style="flex-wrap:wrap;gap:8px">${msHtml('bd-z', 'All zones', [], repaint)}${msHtml('bd-s', 'All sub-zones', [], repaint)}${msHtml('bd-a', 'All areas', [], repaint)}${msHtml('bd-t', 'All consumer types', [], repaint)}<span id="bd-k-wrap">${msHtml('bd-k', 'All commercial categories', [], repaint)}</span></div>
      <div class="bd-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:12px;align-items:end">
        <label>Total bills<input id="bd-total" class="input" disabled></label>
        <div><button class="btn btn-primary" id="bd-go" style="width:100%"><i class="fa-solid fa-file-pdf"></i> Download PDF</button></div>
        <div><button class="btn btn-outline" id="bd-det">Show details</button> <button class="btn btn-outline" id="bd-cancel" style="display:none">Cancel</button></div>
      </div>
      <div id="bd-prog" style="margin-top:10px"></div>
      <div id="bd-detbox" style="display:none;margin-top:10px"><input id="bd-q" class="input" placeholder="Search consumer no. or name" style="max-width:320px"><div id="bd-list"></div></div>
    </div>`;
    repaint(); BD.listTotal = 0;
    $('#bd-per').onchange = async () => { BD.period = $('#bd-per').value; const r = await api.get('/api/bills/options', { period: BD.period }, { nocache: true }); BD.groups = r.groups; BD.max = r.max || BD.max; ['bd-z', 'bd-s', 'bd-a', 'bd-t', 'bd-k'].forEach((i) => MS[i].sel.clear()); repaint(); peek(); };
    $('#bd-no').oninput = () => { clearTimeout(peekT); peekT = setTimeout(peek, 400); $('#bd-go').innerHTML = $('#bd-no').value.trim() ? '<i class="fa-solid fa-file-pdf"></i> Download this bill' : '<i class="fa-solid fa-file-pdf"></i> Download PDF'; };
    $('#bd-no').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    $('#bd-go').onclick = go; $('#bd-cancel').onclick = () => { BD.cancel = true; };
    $('#bd-det').onclick = () => { BD.open = !BD.open; $('#bd-detbox').style.display = BD.open ? '' : 'none'; $('#bd-det').textContent = BD.open ? 'Hide details' : 'Show details'; if (BD.open) { BD.off = 0; loadList(true); } };
    let qt = null; $('#bd-q').oninput = () => { clearTimeout(qt); qt = setTimeout(() => { BD.q = $('#bd-q').value.trim(); BD.off = 0; loadList(true); }, 350); };
  };
})();
