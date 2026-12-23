'use strict';
/* ================= V27 Part 3: Consumer Map filters =================
   Consumer type (from the CATEGORY column of the consumer file) and, when Commercial is chosen, the commercial category
   (single / multi select, Select all, Clear, counts). All filters combine with zone / sub-zone / form / officer / date.
   A summary strip shows the consumers on the map: total, paid, unpaid, visited and the recovery amount. */
(() => {
  const TY = { types: [], cats: [] }; const isCom = (v) => /commercial/i.test(v);
  const opt = (v, n) => ({ v, t: `${v} (${num(n)})` });
  const catOpts = () => { const sel = MS.cty ? MS.cty.sel : new Set(); const com = [...sel].filter(isCom); const agg = new Map(); TY.cats.filter((c) => com.includes(c.t)).forEach((c) => agg.set(c.v, (agg.get(c.v) || 0) + c.n)); return [...agg].map(([v, n]) => opt(v, n)).sort(_natO); };
  const _natO = (x, y) => String(x.t).localeCompare(String(y.t), undefined, { numeric: true, sensitivity: 'base' });
  const syncCats = () => { const box = document.getElementById('cm-ccat-wrap'); if (!box) return; const show = MS.cty && [...MS.cty.sel].some(isCom); box.style.display = show ? '' : 'none'; if (show) msSetOpts('ccat', catOpts()); else if (MS.ccat) { MS.ccat.sel.clear(); msPaint('ccat'); } };

  const r0 = RENDER.consumermap;
  RENDER.consumermap = async function (c) {
    const t = api.get('/api/map/consumer-types').catch(() => ({ types: [], cats: [] }));
    await r0.apply(this, arguments);
    const tb = c.querySelector('.toolbar'); if (!tb || document.getElementById('ms-cty')) return;
    Object.assign(TY, await t);
    if (!(TY.types || []).length) { /* older Worker or empty cache: take the types from the billing summary instead */
      try { const bs = await api.get('/api/consumers/billing-summary', {}); TY.types = ((bs.groups || {}).ctype || []).filter((x) => x.key && x.key !== '(none)').map((x) => ({ v: x.key, n: x.consumers })); } catch (_) { /* leave empty */ }
    }
    const refresh = debounce(() => cmLoad(), 150);
    tb.insertAdjacentHTML('beforeend', msHtml('cty', 'All consumer types', TY.types.map((x) => opt(x.v, x.n)), () => { syncCats(); refresh(); }) + `<span id="cm-ccat-wrap" style="display:none">${msHtml('ccat', 'All commercial categories', [], refresh)}</span>`);
    msPaint('cty'); msPaint('ccat');
    const bar = document.createElement('div'); bar.id = 'cm-sum'; bar.className = 'cm-sum'; const sp = c.querySelector('.split-pane'); if (sp) sp.parentNode.insertBefore(bar, sp);
    cmSummary();
    const by = document.getElementById('cm-by'); /* colour by zone / sub-zone / type / category: colours come from Settings > Preferences > Chart colours */
    if (by && !by.querySelector('option[value=zone]')) { by.insertAdjacentHTML('beforeend', '<option value="zone">Colour by: Zone</option><option value="sub">Colour by: Sub-zone</option><option value="type">Colour by: Consumer type</option><option value="cat">Colour by: Category</option>'); by.value = CM.colorBy || 'form'; }
    await VIZ.load();
  };
  const l0 = cmLoad;
  cmLoad = async function () {
    if (!document.getElementById('cm-map')) return;
    const keep = api.get; const extra = { ctype: msVal('cty'), ccat: msVal('ccat') };
    api.get = function (path, q, o) { if (path !== '/api/map/entries') return keep.call(this, path, q, o); q = Object.assign({}, q, extra);
      /* the Consumer Map shows WASA consumers only: Non-WASA entries belong to the Field Activity page */
      return keep.call(this, path, q, o).then((r) => { if (r && r.items) { const nw = new Set((r.nonWasaNos || []).map(String)); const n0 = r.items.length; const wt = String(extra.ctype || '').split(',').filter(Boolean); const wc = String(extra.ccat || '').split(',').filter(Boolean);
        r.items = r.items.filter((x) => !x.nonWasa && !nw.has(String(x.consumerNo)) && (!wt.length || wt.includes(x.ctype)) && (!wc.length || wc.includes(x.ccat))); CM.nwHidden = n0 - r.items.length; } return r; }); };
    try { await l0.apply(this, arguments); } finally { api.get = keep; }
    if (CM.rows && CM.rows.length >= 5000) { const i = document.getElementById('cm-info'); if (i) i.textContent += ' · first 5,000 shown, narrow the filters to see the rest'; }
  };
  /* summary of the consumers on the map (delivered WASA consumers, as in the bill-status colours) */
  function cmSummary() {
    const bar = document.getElementById('cm-sum'); if (!bar) return;
    const nw = CM.nonWasaNos || new Set(); const del = new Set((CM.rows || []).filter((x) => x.moneyLink === 'delivery').map((x) => String(x.consumerNo)));
    const by = new Map(); (CM.rows || []).forEach((x) => { const k = String(x.consumerNo || ''); if (!k || x.nonWasa || nw.has(k) || !del.has(k)) return; if (!by.has(k)) by.set(k, x); });
    const cnt = CM.cnt || { paid: 0, pending: 0, visited: 0 }; let rec = 0; by.forEach((x) => { rec += Number(x.paid) || 0; });
    const cell = (l, v) => `<div><b>${v}</b><span>${l}</span></div>`;
    const tc = new Map(); by.forEach((x) => { const k = x.ctype || 'Not in consumer file'; tc.set(k, (tc.get(k) || 0) + 1); });
    const tcell = [...tc].sort((p, q) => q[1] - p[1]).map(([k, n]) => cell(esc(k), num(n))).join('');
    const uq = new Map(); (CM.rows || []).forEach((x) => { const k = String(x.consumerNo || ''); if (k && !uq.has(k)) uq.set(k, x); });
    const tc2 = new Map(); let bsum = 0, psum = 0; uq.forEach((x) => { const k = x.ctype || 'Not in consumer file'; tc2.set(k, (tc2.get(k) || 0) + 1); bsum += Number(x.billed) || 0; psum += Number(x.paid) || 0; });
    const tcell2 = [...tc2].sort((p, q) => q[1] - p[1]).map(([k, n]) => cell(esc(k), num(n))).join('');
    bar.innerHTML = CM.colorBy === 'bill' ? cell('Consumers', num(by.size)) + tcell + cell('Paid', num(cnt.paid)) + cell('Unpaid', num(cnt.pending)) + cell('Visited, not paid', num(cnt.visited)) + cell('Total recovery', 'Rs ' + num(Math.round(rec))) : cell('Points on map', num((CM.rows || []).length)) + cell('Consumers', num(uq.size)) + tcell2 + cell('Billed', 'Rs ' + num(Math.round(bsum))) + cell('Collection', 'Rs ' + num(Math.round(psum))) + `<div class="muted" style="align-self:center;max-width:340px">Points = entries with a GPS position (one consumer can have more than one). Consumers = different consumer numbers.${CM.nwHidden ? ' ' + num(CM.nwHidden) + ' Non-WASA entries are not shown here (see Field Activity).' : ''}</div>`;
  }
  const p0 = cmPaint;
  const MAPK = { zone: 'zone', sub: 'subzone', type: 'ctype', cat: 'ccat' };
  const nat = (x, y) => (x === 'Not in consumer file') - (y === 'Not in consumer file') || String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
  window.cmLg = (op, v) => { if (op === 'open') CM.lgOpen = CM.lgOpen === false; else if (op === 'met') CM.lgMet = v; else if (op === 'all') CM.legSel = new Set(); else { CM.legSel = CM.legSel || new Set(); if (CM.legSel.has(v)) CM.legSel.delete(v); else CM.legSel.add(v); } cmPaint(false); };
  const LGM = { consumers: 'Consumers', billed: 'Billed', paid: 'Collection' };
  cmPaint = function (fit) {
    const mode = CM.colorBy; const own = MAPK[mode] || mode === 'form';
    if (!own || mode === 'bill') { const lg0 = document.getElementById('cm-lg'); if (lg0) lg0.classList.remove('lg-pn'); p0.apply(this, arguments); cmSummary(); return; }
    if (!CM.map || !document.getElementById('cm-map')) return; if (CM.lgMode !== mode) { CM.lgMode = mode; CM.legSel = new Set(); }
    CM.layer.clearLayers(); CM.map._dots = []; const pts = []; const f = MAPK[mode]; const FN = { form: 'Form', zone: 'Zone', sub: 'Sub-zone', type: 'Consumer type', cat: 'Commercial category' }[mode];
    const keyOf = (x) => mode === 'form' ? (x.sectionName || x.sectionKey || '-') : (x[f] || 'Not in consumer file');
    const colOf = (k, x) => mode === 'form' ? colorOfForm(x.sectionKey, Math.max(0, CM.forms.findIndex((q) => q.key === x.sectionKey))) : (k === 'Not in consumer file' ? '#94A3B8' : VIZ.col(mode, k, 0));
    const groups = new Map(); /* key -> { col, nos: Map(consumer -> row) } */
    CM.rows.forEach((x) => { const k = keyOf(x); if (!groups.has(k)) groups.set(k, { col: colOf(k, x), nos: new Map(), n: 0 }); const g = groups.get(k); g.n++; const no = String(x.consumerNo || ('#' + x.id)); if (!g.nos.has(no)) g.nos.set(no, x); });
    const sel = CM.legSel && CM.legSel.size ? CM.legSel : null; let shown = 0;
    CM.rows.forEach((x, i) => { const k = keyOf(x); if (sel && !sel.has(k)) return; shown++; scaledDot(CM.map, x.lat, x.lng, groups.get(k).col, CM.layer).on('click', () => cmOpen(i)).bindPopup(`<b>${esc(x.consumerNo || '')}</b> ${esc(x.name || '')}<br>${FN}: ${esc(k)}<br>${esc(x.sectionName)} \u00B7 ${esc(x.officerName)}<br><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}">Get Directions</a>`); pts.push([x.lat, x.lng]); });
    $('#cm-info').textContent = num(shown) + ' points on the map';
    const met = CM.lgMet || 'consumers'; const val = (g) => met === 'consumers' ? g.nos.size : [...g.nos.values()].reduce((a, x) => a + (Number(x[met]) || 0), 0);
    const rows = [...groups.entries()].sort((a, b) => mode === 'form' ? b[1].n - a[1].n : nat(a[0], b[0]));
    const lg = $('#cm-lg'); lg.classList.add('lg-pn'); const open = CM.lgOpen !== false;
    const menu = `<span class="amenu" onclick="event.stopPropagation()"><button class="btn btn-outline btn-sm" aria-label="Legend options" onclick="this.parentNode.classList.toggle('open')">\u22EE</button><div class="amenu-box">${Object.entries(LGM).map(([k, t]) => `<a href="#" onclick="this.closest('.amenu').classList.remove('open');cmLg('met','${k}');return false">${met === k ? '\u2713 ' : '\u2003'}${t}</a>`).join('')}</div></span>`;
    lg.innerHTML = `<div class="lg-h"><button type="button" class="lg-t" onclick="cmLg('open')" aria-expanded="${open}" title="${open ? 'Minimise' : 'Open'}">${FN} <span class="muted">(${rows.length})</span> <i class="lg-car">${open ? '\u25BE' : '\u25B4'}</i></button>${menu}</div>` + (open ? `<div class="lg-b">${sel ? '<button type="button" class="lg-chip" onclick="cmLg(\'all\')">Show all</button>' : ''}${rows.map(([k, g]) => `<button type="button" class="lg-chip${sel && !sel.has(k) ? ' off' : ''}${sel && sel.has(k) ? ' on' : ''}" data-k="${esc(k)}" onclick="cmLg('tog',this.dataset.k)"><i style="background:${g.col}"></i><span class="lg-n">${esc(k)}</span> <b>${met === 'consumers' ? num(val(g)) : 'Rs ' + num(Math.round(val(g)))}</b></button>`).join('')}</div>` : '');
    if (fit && pts.length) CM.map.fitBounds(pts, { padding: [30, 30], maxZoom: 17 }); cmSummary();
  };
})();
