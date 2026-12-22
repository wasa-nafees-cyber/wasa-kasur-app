'use strict';
/* ================= V27 Part 3: Consumer Map filters =================
   Consumer type (from the CATEGORY column of the consumer file) and, when Commercial is chosen, the commercial category
   (single / multi select, Select all, Clear, counts). All filters combine with zone / sub-zone / form / officer / date.
   A summary strip shows the consumers on the map: total, paid, unpaid, visited and the recovery amount. */
(() => {
  const TY = { types: [], cats: [] }; const isCom = (v) => /commercial/i.test(v);
  const opt = (v, n) => ({ v, t: `${v} (${num(n)})` });
  const catOpts = () => { const sel = MS.cty ? MS.cty.sel : new Set(); const com = [...sel].filter(isCom); const agg = new Map(); TY.cats.filter((c) => com.includes(c.t)).forEach((c) => agg.set(c.v, (agg.get(c.v) || 0) + c.n)); return [...agg].map(([v, n]) => opt(v, n)); };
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
    api.get = function (path, q, o) { if (path === '/api/map/entries') { q = Object.assign({}, q, extra); } return keep.call(this, path, q, o); };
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
    bar.innerHTML = CM.colorBy === 'bill' ? cell('Consumers', num(by.size)) + tcell + cell('Paid', num(cnt.paid)) + cell('Unpaid', num(cnt.pending)) + cell('Visited, not paid', num(cnt.visited)) + cell('Total recovery', 'Rs ' + num(Math.round(rec))) : cell('Points on map', num((CM.rows || []).length)) + cell('Consumers', num(new Set((CM.rows || []).map((x) => x.consumerNo)).size)) + '<div class="muted" style="align-self:center">Choose "Colour by: Bill status" for paid / unpaid counts.</div>';
  }
  const p0 = cmPaint;
  const MAPK = { zone: 'zone', sub: 'subzone', type: 'ctype', cat: 'ccat' };
  cmPaint = function (fit) {
    if (!MAPK[CM.colorBy]) { p0.apply(this, arguments); cmSummary(); return; }
    if (!CM.map || !document.getElementById('cm-map')) return; CM.layer.clearLayers(); CM.map._dots = []; const pts = []; const used = new Map(); const f = MAPK[CM.colorBy];
    CM.rows.forEach((x, i) => { const key = x[f] || 'Not in consumer file'; const col = x[f] ? VIZ.col(CM.colorBy, key, 0) : '#94A3B8'; used.set(key, col); scaledDot(CM.map, x.lat, x.lng, col, CM.layer).on('click', () => cmOpen(i)).bindPopup(`<b>${esc(x.consumerNo || '')}</b> ${esc(x.name || '')}<br>${esc(key)}<br>${esc(x.sectionName)} \u00B7 ${esc(x.officerName)}`); pts.push([x.lat, x.lng]); });
    $('#cm-info').textContent = num(pts.length) + ' points on the map'; $('#cm-lg').innerHTML = [...used].map(([k, c]) => `<span class="lg-chip"><i style="background:${c}"></i>${esc(k)}</span>`).join('');
    if (fit && pts.length) CM.map.fitBounds(pts, { padding: [30, 30], maxZoom: 17 }); cmSummary();
  };
})();
