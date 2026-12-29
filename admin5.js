/* admin5.js - round 2 pages: Zones/Sub-zones/Areas (stats + reports), Targets rules, Consumer Map data tabs, Delivery Sequence, Permissions. */
'use strict';
async function pptSave(p, name) { try { await p.writeFile({ fileName: name }); toast('PowerPoint downloaded', 'success'); } catch (e) { toast('PowerPoint could not be created: ' + (e && e.message || e), 'error'); } }

/* ================= Consumer Map: Field | Consumer | Both ================= */
const CMV = { tab: 'both', cons: null, row: null };
const normKey = (k) => { const x = String(k).toLowerCase().replace(/[^a-z0-9]+/g, ''); if (/^consumer(no|number|num|id)\d*$/.test(x)) return 'consumerno'; if (/^(consumer|customer|owner)?name$/.test(x)) return 'name'; if (/^(mobile|phone|contact)(no|number)?$/.test(x)) return 'phone'; return x; };
function mergeDetails(field, cons) { // one line per fact, nothing shown twice
  const out = []; const seen = new Set();
  const add = (k, v, src) => { if (v === '' || v == null) return; const n = normKey(k); if (seen.has(n)) return; seen.add(n); out.push({ k, v, src }); };
  if (CMV.tab !== 'consumer') field.forEach((r) => add(r[0], r[1], 'field'));
  if (CMV.tab !== 'field') cons.forEach((r) => add(r[0], r[1], 'consumer'));
  return out;
}
cmOpen = async function (i) {
  const x = CM.rows[i]; CMV.row = x; CMV.cons = null;
  const box = $('#cm-det'); box.innerHTML = '<div class="cmd-wrap"><div class="cmd-body cmd-pad muted">Loading...</div></div>';
  try { const r = await api.get('/api/consumers/by-no/' + encodeURIComponent(x.consumerNo)); CMV.cons = r.consumer || null; } catch (_) { CMV.cons = null; }
  cmDetPaint();
};
function cmDetScroll(prevTop) { // WhatsApp-style jump button: down arrow while there is more below, up arrow once at the bottom
  const body = $('#cmd-body'); const fab = $('#cmd-fab'); if (!body || !fab) return;
  const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  const upd = () => {
    const over = body.scrollHeight - body.clientHeight > 8; const atEnd = body.scrollTop >= body.scrollHeight - body.clientHeight - 6;
    fab.classList.toggle('show', over); fab.dataset.dir = atEnd ? 'up' : 'down';
    fab.innerHTML = `<i class="fa-solid fa-arrow-${atEnd ? 'up' : 'down'}" aria-hidden="true"></i>`; fab.setAttribute('aria-label', atEnd ? 'Scroll to the top' : 'Scroll to the bottom'); fab.title = atEnd ? 'Back to top' : 'Go to bottom';
  };
  fab.onclick = () => { body.scrollTo({ top: fab.dataset.dir === 'up' ? 0 : body.scrollHeight, behavior: smooth() }); body.focus({ preventScroll: true }); };
  body.addEventListener('scroll', upd, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(upd).observe(body);
  if (prevTop) body.scrollTop = prevTop;
  upd(); requestAnimationFrame(upd);
}
function cmDetPaint() {
  const x = CMV.row; if (!x || !$('#cm-det')) return; const bz = boundaryOf(x.lat, x.lng);
  const field = [['Consumer No', x.consumerNo], ['Form', x.sectionName], ['Entered by', x.officerName], ['Time', fmt(x.at)], ['Amount', x.amount || ''], ['Status', x.status || ''], ['Zone', x.zone], ['Sub-zone', x.subzone], ['Area', x.area], ['Gali', x.gali], ['Boundary', [bz.zone, bz.subzone, bz.area].filter(Boolean).join(' / ')]];
  const cc = CMV.cons; const cons = cc ? [['Consumer No', cc.consumerNo], ['Name', cc.name], ['Address', cc.address], ['Phone', cc.phone], ['Zone', cc.zoneText], ['Sub-zone', cc.subzoneText], ['Area', cc.areaText], ['Billed', cc.billed], ['Paid', cc.paid], ['Balance', cc.balance]].concat(Object.keys(cc.data || {}).map((k) => [k, cc.data[k]])) : [['Consumer No', x.consumerNo], ['Name', x.name]].concat([['Billed', x.billed], ['Paid', x.paid], ['Balance', x.balance]].filter((r) => r[1] != null));
  const rows = mergeDetails(field, cons);
  const tabs = [['field', 'Field'], ['consumer', 'Consumer'], ['both', 'Both']].map(([k, t]) => `<button type="button" class="${CMV.tab === k ? 'on' : ''}" onclick="CMV.tab='${k}';cmDetPaint()">${t}</button>`).join('');
  const prevTop = CMV.painted === x ? (($('#cmd-body') || {}).scrollTop || 0) : 0; CMV.painted = x;
  $('#cm-det').innerHTML = `<div class="cmd-wrap"><div class="cmd-head"><h4>Details</h4><div class="settabs">${tabs}</div></div><div class="cmd-body" id="cmd-body" tabindex="0" aria-label="Consumer details">`
    + rows.map((r) => `<div class="kv"><b>${esc(r.k)}</b><span>${esc(r.v)}</span></div>`).join('') + `<div style="padding-top:10px"><a class="btn btn-primary btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}">Get Directions</a></div></div><button type="button" class="cmd-fab" id="cmd-fab" aria-label="Scroll to the bottom"></button></div>`;
  cmDetScroll(prevTop);
  if (window.WasaBill && x.consumerNo) WasaBill.can().then((ok) => { if (ok && CMV.row === x && $('#cm-det') && !$('#cm-det .bill-btn')) $('#cm-det').insertAdjacentHTML('beforeend', ' ' + WasaBill.btn(x.consumerNo, 'Bill PDF')); });
}

/* ================= Delivery Sequence: beads on a string per gali ================= */
function snapToLine(pts) { // project points onto their best-fit straight line, keeping the spacing along the street
  if (pts.length < 3) return pts.slice();
  const lat0 = pts.reduce((a, p) => a + p[0], 0) / pts.length; const lng0 = pts.reduce((a, p) => a + p[1], 0) / pts.length; const kx = Math.cos((lat0 * Math.PI) / 180);
  const xy = pts.map((p) => [(p[1] - lng0) * kx, p[0] - lat0]); let sxx = 0; let syy = 0; let sxy = 0; xy.forEach(([x, y]) => { sxx += x * x; syy += y * y; sxy += x * y; });
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy); const ux = Math.cos(th); const uy = Math.sin(th);
  return xy.map(([x, y]) => { const t = x * ux + y * uy; return [lat0 + t * uy, lng0 + (t * ux) / kx]; });
}
const _dlRender = RENDER.delivery;
RENDER.delivery = async (c) => {
  await _dlRender(c); const map = leaflets[leaflets.length - 1]; const layer = L.layerGroup().addTo(map);
  c.querySelector('.card .toolbar:last-of-type, #dl-go') && $('#dl-go').insertAdjacentHTML('afterend', '<label class="muted" style="margin-left:8px"><input type="checkbox" id="dl-snap" checked> Straighten each gali</label>');
  $('#dl-go').onclick = () => guard(async () => {
    const sec = $('#dl-sec').value; if (!sec) return toast('Select a form first', 'warning');
    const rg = rangeFor($('#dl-range').value, $('#dl-from').value, $('#dl-to').value);
    let rows = await fetchEvery('/api/activities', Object.assign({ section: sec }, rg), 50000, 500, 'cursor'); rows.sort((a, b) => a.createdAt - b.createdAt);
    const gf = $('#dl-gali').value; const cf = $('#dl-con').value; const sf = $('#dl-st').value; const seq = {};
    DL.rows = rows.map((a) => { const g = String((gf ? a.values[gf] : '') || a.gali || '').trim(); if (g) seq[g] = (seq[g] || 0) + 1; return { Gali: g, Seq: g ? seq[g] : '', Consumer: cf ? a.values[cf] : (a.consumerFull || a.consumerNo), Status: sf ? a.values[sf] : '', Officer: a.officerName, Time: fmt(a.createdAt), lat: a.gps && a.gps.lat, lng: a.gps && a.gps.lng, ts: a.createdAt }; });
    DL.rows.sort((a, b) => (a.Gali === '' ? 1 : 0) - (b.Gali === '' ? 1 : 0) || String(a.Gali).localeCompare(String(b.Gali), undefined, { numeric: true }) || a.ts - b.ts);
    $('#dl-sum').textContent = `${num(DL.rows.length)} entries · ${Object.keys(seq).length} gali(s) · ${DL.rows.filter((r) => !r.Gali).length} without a gali (shown alone, not joined)`;
    $('#dl-body').innerHTML = table([{ h: 'Gali', f: (r) => esc(r.Gali || '-') }, { h: 'Seq', f: (r) => r.Seq }, { h: 'Consumer', f: (r) => esc(r.Consumer) }, { h: 'Status', f: (r) => esc(r.Status) }, { h: 'Officer', f: (r) => esc(r.Officer) }, { h: 'Time', f: (r) => esc(r.Time) }], DL.rows.slice(0, 1000), { empty: 'No entries' }) + '<div class="toolbar"><button class="btn btn-outline btn-sm" onclick="dlExport()">Download Excel</button></div>';
    layer.clearLayers(); (map._dots || []).length = 0; const byG = {}; const loose = [];
    DL.rows.forEach((r) => { if (r.lat == null) return; if (r.Gali) (byG[r.Gali] = byG[r.Gali] || []).push(r); else loose.push(r); });
    const pal = ['#1A56DB', '#16A34A', '#F59E0B', '#EF4444', '#8B5CF6', '#0EA5E9', '#EC4899', '#0D9488']; const all = []; let ci = 0; const snap = $('#dl-snap').checked;
    Object.keys(byG).forEach((g) => {
      const col = pal[ci++ % pal.length]; const arr = byG[g].sort((a, b) => a.ts - b.ts); const raw = arr.map((r) => [r.lat, r.lng]); const pts = snap ? snapToLine(raw) : raw;
      const order = snap ? pts.map((p, i) => ({ p, i })).sort((a, b) => (a.p[0] - b.p[0]) || (a.p[1] - b.p[1])).map((o) => o.p) : pts; /* visual line follows the street */
      L.polyline(snap ? [order[0], order[order.length - 1]] : pts, { color: col, weight: 2, opacity: 0.8 }).addTo(layer);
      arr.forEach((r, i) => { const d = scaledDot(map, pts[i][0], pts[i][1], col, layer); d.bindTooltip(`Gali ${esc(g)} · #${r.Seq} · ${esc(String(r.Consumer))}`); all.push(pts[i]); });
    });
    loose.forEach((r) => { scaledDot(map, r.lat, r.lng, '#94A3B8', layer).bindTooltip(`No gali · ${esc(String(r.Consumer))}`); all.push([r.lat, r.lng]); });
    if (all.length) map.fitBounds(all, { padding: [30, 30], maxZoom: 18 });
  });
};

/* ================= Zones, Sub-zones & Areas ================= */
const _zonesOrig = RENDER.zones;
const ZS = { level: 'zone', zone: '', subzone: '', items: [] };
RENDER.zones = async (c) => {
  await Promise.all([loadBoundaries()]);
  c.innerHTML = `${roBanner()}<div class="card" id="sz-card"><div class="toolbar"><h3 class="grow">Sub-zones, towns and their data</h3>${isAdmin() ? '<button class="btn btn-success btn-sm" onclick="szAdd(\'zone\')">+ Zone</button><button class="btn btn-success btn-sm" onclick="szAdd(\'subzone\')">+ Sub-zone</button><button class="btn btn-success btn-sm" onclick="szAdd(\'area\')">+ Town</button>' : ''}<button class="btn btn-outline btn-sm" onclick="szToggleAll()">Open / close all towns</button><button class="btn btn-primary btn-sm" onclick="szExcel()">Download sub-zone report (Excel)</button></div><p class="muted" style="margin:4px 0 8px">Add a zone, then its sub-zones (and towns if you want). Use "Upload data" on a sub-zone to load that sub-zone's consumer Excel; rows of another sub-zone are held back for you to fix. The lists you add here appear in every filter, in the officer form and in the gali list.</p><div id="sz-body"><div class="muted">Loading...</div></div></div>
    <div class="card"><div class="toolbar"><h3 class="grow">Zones, Sub-zones & Areas</h3>${amenu('Download report', [['Excel (.xlsx)', "zsReport('xlsx')"], ['Word (.doc)', "zsReport('doc')"], ['PowerPoint (.pptx)', "zsReport('pptx')"]])}</div>
    <div class="toolbar" id="zs-filt"><select id="zs-z" class="input" onchange="zsPickZone(this.value)"></select><select id="zs-s" class="input" onchange="zsPickSub(this.value)"></select></div>
    <div id="zs-kpi" class="grid" style="margin:8px 0"></div><div id="zs-cards" class="zs-cards"></div>
    <div id="zs-crumb" class="muted" style="margin:6px 0"></div>
    <div class="split-pane"><div><div id="zs-body"></div></div><div><div id="zs-map" class="map" style="height:380px"></div><div class="card" id="zs-det" style="margin:10px 0 0"><h4 style="margin:0 0 6px">Details</h4><div class="muted">Click a zone, sub-zone or area on the map or in the table.</div></div></div></div></div>
    ${isAdmin() ? '<details class="card"><summary><b>Manage zones, sub-zones, areas and galis (lists)</b></summary><div id="zs-old"></div></details>' : ''}`;
  ZS.map = newMap('zs-map'); window.zoneOpen = zsBoundaryOpen; await zsLoad(); szLoad();
  if (isAdmin() && $('#zs-old')) { try { await _zonesOrig($('#zs-old')); } catch (_) { /* optional */ } }
};
async function zsLoad() {
  const r = await guard(() => api.get('/api/zone-stats', { level: ZS.level, zone: ZS.zone, subzone: ZS.subzone })); if (!r || !$('#zs-body')) return; ZS.items = r.items;
  $('#zs-crumb').innerHTML = `<a href="#" onclick="zsGo('zone');return false">All zones</a>${ZS.zone ? ` › <a href="#" onclick="zsGo('subzone',ZS.zone);return false">${esc(ZS.zone)}</a>` : ''}${ZS.subzone ? ` › ${esc(ZS.subzone)}` : ''} <span class="muted">(${ZS.level === 'zone' ? 'zones' : ZS.level === 'subzone' ? 'sub-zones' : 'areas'})</span>`;
  zsTop(r.items);
  $('#zs-body').innerHTML = table([{ h: ZS.level === 'zone' ? 'Zone' : ZS.level === 'subzone' ? 'Sub-zone' : 'Area', f: (x) => `<b>${esc(x.name)}</b>` }, { h: 'Total consumers', f: (x) => num(x.consumers) }, { h: 'Delivered', f: (x) => num(x.delivered) }, { h: 'Pending', f: (x) => num(x.pending) }, { h: 'Bills paid', f: (x) => num(x.paidCount || 0) }, { h: 'Billed (Rs)', f: (x) => num(x.billed) }, { h: 'Recovered (Rs)', f: (x) => num(x.paid) }, { h: 'Balance (Rs)', f: (x) => num(x.balance) }], ZS.items, { click: 'zsRow', empty: 'No data', emptyText: 'Upload the consumer file first.' });
}
async function zsTop(items) {
  const sum = (k) => items.reduce((a, x) => a + (Number(x[k]) || 0), 0); const kp = (l, v, sub) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="muted" style="font-size:.72rem">${sub}</div></div>`;
  const scope = ZS.subzone ? 'Sub-zone: ' + ZS.subzone : ZS.zone ? 'Zone: ' + ZS.zone : 'All uploaded data';
  const b = sum('billed'), p = sum('paid');
  $('#zs-kpi').innerHTML = kp('Consumers', num(sum('consumers')), esc(scope)) + kp('Billed amount (Rs)', num(b), 'from consumer file') + kp('Recovered amount (Rs)', num(p), num(sum('paidCount')) + ' bills paid') + kp('Balance amount (Rs)', num(sum('balance')), b ? Math.round(p * 100 / b) + '% recovered' : '');
  const lvl = ZS.level === 'zone' ? 'Zones' : ZS.level === 'subzone' ? 'Sub-zones' : 'Areas';
  $('#zs-cards').innerHTML = `<h4 style="margin:6px 0">${lvl} - recovery</h4><div class="zs-grid">` + items.map((x, i) => { const pc = x.billed ? Math.min(100, Math.round(x.paid * 100 / x.billed)) : 0; return `<div class="zs-card" onclick="zsRow(${i})"><div class="zs-n">${esc(x.name)}</div><div class="zs-r"><span>Consumers</span><b>${num(x.consumers)}</b></div><div class="zs-r"><span>Billed</span><b>Rs ${num(x.billed)}</b></div><div class="zs-r"><span>Recovered</span><b>Rs ${num(x.paid)}</b></div><div class="zs-r"><span>Balance</span><b>Rs ${num(x.balance)}</b></div><div class="prog" style="margin-top:6px"><div style="width:${pc}%"></div></div><small class="muted">${pc}% recovered</small></div>`; }).join('') + '</div>';
  // filters: zone -> sub-zone
  try { const z = (await api.get('/api/zone-stats', { level: 'zone' })).items; const zs = $('#zs-z'); if (!zs) return;
    zs.innerHTML = '<option value="">All zones</option>' + z.map((x) => `<option ${x.name === ZS.zone ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    const ss = $('#zs-s'); let subs = []; if (ZS.zone) subs = (await api.get('/api/zone-stats', { level: 'subzone', zone: ZS.zone })).items;
    ss.innerHTML = '<option value="">All sub-zones</option>' + subs.map((x) => `<option ${x.name === ZS.subzone ? 'selected' : ''}>${esc(x.name)}</option>`).join(''); ss.disabled = !ZS.zone; } catch (_) { /* filters optional */ }
}
function zsPickZone(v) { if (!v) zsGo('zone'); else zsGo('subzone', v); }
function zsPickSub(v) { if (!v) zsGo('subzone', ZS.zone); else zsGo('area', ZS.zone, v); }
function zsGo(level, zone, subzone) { ZS.level = level; ZS.zone = level === 'zone' ? '' : (zone || ''); ZS.subzone = subzone || ''; zsLoad(); }
function zsRow(i) { const x = ZS.items[i]; zsDetail(x, ZS.level); if (ZS.level === 'zone') zsGo('subzone', x.name); else if (ZS.level === 'subzone') zsGo('area', ZS.zone, x.name); }
function zsDetail(x, level) {
  const kids = level === 'zone' ? `${x.subzones} sub-zones · ${x.areas} areas` : level === 'subzone' ? `${x.areas} areas` : '';
  $('#zs-det').innerHTML = `<h4 style="margin:0 0 6px">${esc(x.name)} <span class="muted">(${level === 'subzone' ? 'sub-zone' : level})</span></h4>` + [['Total consumers (bills)', num(x.consumers)], ['Bills delivered', num(x.delivered)], ['Bills pending', num(x.pending)], ['Bills paid', num(x.paidCount || 0)], ['Total billed amount', 'Rs ' + num(x.billed)], ['Recovered', 'Rs ' + num(x.paid) + ' (' + num(x.paidCount) + ' paid)'], ['Balance', 'Rs ' + num(x.balance)], kids ? ['Contains', kids] : null].filter(Boolean).map((r) => `<div class="kv"><b>${r[0]}</b><span>${r[1]}</span></div>`).join('');
}
async function zsBoundaryOpen(b) {
  const level = b.kind === 'subzone' ? 'subzone' : b.kind === 'area' ? 'area' : 'zone';
  const r = await guard(() => api.get('/api/zone-stats', { level })); if (!r) return; const x = r.items.find((i) => i.name.toLowerCase() === String(b.name).toLowerCase());
  if (!x) { $('#zs-det').innerHTML = `<h4>${esc(b.name)}</h4><div class="muted">No consumers in the uploaded data carry this name. Use the same name as in the consumer file.</div>`; return; }
  zsDetail(x, level);
}
async function zsCollect() { // the whole tree: zones > sub-zones > areas
  const tree = []; const zs = (await api.get('/api/zone-stats', { level: 'zone' })).items;
  for (const z of zs) { const subs = (await api.get('/api/zone-stats', { level: 'subzone', zone: z.name })).items; const node = { ...z, subs: [] };
    for (const s of subs) { const areas = (await api.get('/api/zone-stats', { level: 'area', zone: z.name, subzone: s.name })).items; node.subs.push({ ...s, areas }); } tree.push(node); }
  return tree;
}
const zsCols = ['Total consumers', 'Delivered', 'Pending', 'Bills paid', 'Billed (Rs)', 'Recovered (Rs)', 'Balance (Rs)'];
const zsVals = (x) => [x.consumers, x.delivered, x.pending, x.paidCount || 0, x.billed, x.paid, x.balance];
async function zsReport(kind) {
  toast('Preparing the report...', 'info'); const tree = await guard(zsCollect); if (!tree) return; const stamp = new Date().toLocaleDateString('en-GB');
  if (kind === 'xlsx') {
    const wb = XLSX.utils.book_new(); const sheet = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);
    const row = (o, x) => Object.assign(o, Object.fromEntries(zsCols.map((c, i) => [c, zsVals(x)[i]])));
    sheet('Zones', tree.map((z) => row({ Zone: z.name, 'Sub-zones': z.subs.length }, z)));
    sheet('Sub-zones', tree.flatMap((z) => z.subs.map((s) => row({ Zone: z.name, 'Sub-zone': s.name, Areas: s.areas.length }, s))));
    sheet('Areas', tree.flatMap((z) => z.subs.flatMap((s) => s.areas.map((a) => row({ Zone: z.name, 'Sub-zone': s.name, Area: a.name }, a)))));
    XLSX.writeFile(wb, 'WASA_Kasur_Zone_Report.xlsx'); return;
  }
  const tbl = (head, rows) => `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((v, i) => `<td${i ? ' class="n"' : ''}>${typeof v === 'number' ? num(v) : esc(v)}</td>`).join('')}</tr>`).join('')}</table>`;
  if (kind === 'doc') {
    const tot = tree.reduce((a, z) => a.map((v, i) => v + zsVals(z)[i]), [0, 0, 0, 0, 0, 0, 0]);
    let h = `<html><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial;color:#1f2937}h1{color:#0B3B8C;border-bottom:3px solid #0B3B8C;padding-bottom:6px}h2{color:#0B3B8C;margin-top:22px}h3{color:#334155}table{border-collapse:collapse;width:100%;margin:8px 0}th{background:#0B3B8C;color:#fff;padding:6px;text-align:left;font-size:10pt}td{border:1px solid #cbd5e1;padding:5px;font-size:10pt}td.n{text-align:right}.sub{color:#64748b}</style></head><body><h1>WASA Kasur — Zone, Sub-zone and Area Report</h1><p class="sub">Prepared ${stamp}</p><h2>Summary</h2>${tbl(['', ...zsCols], [['All zones', ...tot]])}${tbl(['Zone', ...zsCols], tree.map((z) => [z.name, ...zsVals(z)]))}`;
    tree.forEach((z) => { h += `<h2>${esc(z.name)}</h2>${tbl(['Sub-zone', ...zsCols], z.subs.map((s) => [s.name, ...zsVals(s)]))}`; z.subs.forEach((s) => { h += `<h3>${esc(z.name)} › ${esc(s.name)}</h3>${tbl(['Area', ...zsCols], s.areas.map((a) => [a.name, ...zsVals(a)]))}`; }); });
    const blob = new Blob(['﻿' + h + '</body></html>'], { type: 'application/msword' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'WASA_Kasur_Zone_Report.doc'; a.click(); return;
  }
  if (typeof PptxGenJS === 'undefined') { toast('PowerPoint library could not load (needs internet). Try again.', 'error'); return; }
  const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; const BLUE = '0B3B8C';
  const head = (s, title, sub) => { s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: BLUE } }); s.addText(title, { x: 0.4, y: 0.12, w: 10.5, h: 0.66, fontSize: 24, bold: true, color: 'FFFFFF' }); s.addText('WASA Kasur', { x: 10.6, y: 0.2, w: 2.4, h: 0.5, fontSize: 14, color: 'DBEAFE', align: 'right' }); if (sub) s.addText(sub, { x: 0.4, y: 1.0, w: 12, h: 0.4, fontSize: 13, color: '64748B' }); };
  const tab = (s, hd, rows, y) => { const data = [hd.map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: BLUE } } })), ...rows.map((r) => r.map((v, i) => ({ text: typeof v === 'number' ? num(v) : String(v), options: { align: i ? 'right' : 'left' } })))]; s.addTable(data, { x: 0.4, y: y || 1.5, w: 12.5, fontSize: 11, border: { type: 'solid', color: 'CBD5E1', pt: 0.5 }, rowH: 0.34 }); };
  let s = p.addSlide(); s.background = { color: BLUE }; s.addText('Zone, Sub-zone and Area Report', { x: 0.7, y: 2.4, w: 12, h: 1, fontSize: 40, bold: true, color: 'FFFFFF' }); s.addText('WASA Kasur · ' + stamp, { x: 0.7, y: 3.5, w: 12, h: 0.6, fontSize: 20, color: 'DBEAFE' });
  s = p.addSlide(); head(s, 'All zones', `${tree.length} zones`); tab(s, ['Zone', ...zsCols], tree.map((z) => [z.name, ...zsVals(z)]));
  tree.forEach((z) => { s = p.addSlide(); head(s, 'Zone: ' + z.name, `${z.subs.length} sub-zones · ${num(z.consumers)} consumers`); tab(s, ['Sub-zone', ...zsCols], z.subs.slice(0, 18).map((x) => [x.name, ...zsVals(x)]));
    z.subs.forEach((sz) => { for (let i = 0; i < Math.max(1, sz.areas.length); i += 16) { const s2 = p.addSlide(); head(s2, `${z.name} › ${sz.name}`, `${sz.areas.length} areas · ${num(sz.consumers)} consumers`); tab(s2, ['Area', ...zsCols], sz.areas.slice(i, i + 16).map((x) => [x.name, ...zsVals(x)])); } }); });
  pptSave(p, 'WASA_Kasur_Zone_Report.pptx');
}

/* ================= Targets: team / divided / whole sub-zone, duplicate guard ================= */
const _tgRender = RENDER.targets;
RENDER.targets = async (c) => {
  await _tgRender(c); if (!$('#tg-save')) return;
  const row = $('#tg-off').parentNode; const teams = GEO.teams || [];
  row.insertAdjacentHTML('afterbegin', `<select id="tg-mode" class="input"><option value="single">One officer</option><option value="shared">Team - everyone together</option><option value="divided">Team - divide between members</option></select><select id="tg-team" class="input" style="display:none"><option value="">Team...</option>${teams.map((t) => `<option>${esc(t)}</option>`).join('')}</select>`);
  row.insertAdjacentHTML('afterend', `<div class="toolbar"><span class="muted">Or give a whole zone / sub-zone / towns (read from the consumer data, no Excel needed):</span>${msHtml('tgz', 'All zones', toOpts(GEO.zones), () => { tgGeoSubs(); tgPrev(); })}${msHtml('tgs', 'All sub-zones', [], () => { tgGeoAreas(); tgPrev(); })}${msHtml('tga', 'All towns', [], tgPrev)}</div>`);
  ['tgz', 'tgs', 'tga'].forEach(msPaint); tgGeoSubs();
  $('#tg-mode').onchange = () => { const one = $('#tg-mode').value === 'single'; $('#tg-off').style.display = one ? '' : 'none'; $('#tg-team').style.display = one ? 'none' : ''; };
  $('#tg-save').onclick = () => tgSave2('ask');
};
function tgGeoSubs() { const z = MS.tgz.sel; msSetOpts('tgs', toOpts([...new Set(GEO.subzones.filter((x) => !z.size || z.has(x.zone)).map((x) => x.subzone))].sort())); tgGeoAreas(); }
function tgGeoAreas() { const z = MS.tgz.sel; const sz = MS.tgs.sel; msSetOpts('tga', toOpts([...new Set(GEO.areas.filter((a) => (!z.size || z.has(a.zone)) && (!sz.size || sz.has(a.subzone))).map((a) => a.area).filter(Boolean))].sort())); }
const tgGeo = () => ({ zone: [...MS.tgz.sel], subzone: [...MS.tgs.sel], area: [...MS.tga.sel] });
async function tgSave2(how) {
  const mode = $('#tg-mode').value; const officerId = $('#tg-off').value; const team = $('#tg-team').value;
  if (mode === 'single' && !officerId) return toast('Choose an officer', 'warning'); if (mode !== 'single' && !team) return toast('Choose a team', 'warning');
  const u = TG.officers.find((x) => x.id === officerId) || {};
  const body = { mode, officerId, team, name: $('#tg-name').value.trim() || undefined, forms: [...MS.nf.sel], consumerNos: TG.nos, startDate: $('#tg-s').value || undefined, endDate: $('#tg-e').value || undefined, targetCount: Number($('#tg-n').value) || 0, targetAmount: Number($('#tg-a').value) || 0,
    zone: tgGeo().zone.length ? tgGeo().zone : (u.zoneText ? [u.zoneText] : []), subzone: tgGeo().subzone.length ? tgGeo().subzone : (u.subzoneText ? [u.subzoneText] : []), area: tgGeo().area, onDuplicate: how };
  if (!TG.nos.length && !body.zone && !body.subzone && !body.area && !body.targetCount && !body.targetAmount) return toast('Upload an Excel of consumer numbers, or choose a zone / sub-zone / area, or enter a count', 'warning');
  try { const r = await api.post('/api/target-sets', body); toast(`Target set: ${num(r.consumers)} consumers${r.skipped ? ' (' + r.skipped + ' skipped)' : ''}`, 'success'); TG.nos = []; tgLoad(); }
  catch (e) {
    if (e.code === 'TARGET_DUPLICATE' || (e.data && e.data.code === 'TARGET_DUPLICATE')) {
      const d = e.details || (e.data && e.data.details) || {}; const ex = (d.samples || []).map((s) => `${esc(s.consumerNo)} → ${esc(s.assignedTo)}`).join('<br>');
      modal('Already given as a target', `<p>${esc(errMsg(e))}</p>${ex ? `<div class="muted">${ex}</div>` : ''}`, [{ label: 'Cancel' }, { label: 'Skip those', cls: 'btn-outline', onClick: () => tgSave2('skip') }, { label: 'Move them here', cls: 'btn-primary', onClick: () => tgSave2('move') }]);
    } else toast(errMsg(e), 'error');
  }
}

/* ================= Settings > Permissions ================= */
const PERM = { cache: null };
async function loadPerms() { if (me.role === 'admin') return {}; try { PERM.cache = ((await api.get('/api/settings/permissions')).value) || {}; } catch (_) { PERM.cache = {}; } return PERM.cache; }
const PAGES_M = [['consumers', 'Consumers'], ['activities', 'Field Activity and Delivery Sequence'], ['consumermap', 'Consumer Map'], ['livemap', 'Officer Tracking'], ['targets', 'Targets & Progress'], ['zones', 'Zones, Sub-zones & Areas']];
const PAGES_O = [['mytargets', 'My Target'], ['report', 'Download my report']];
RENDER.permissions = async (c) => {
  const cur = ((await api.get('/api/settings/permissions').catch(() => ({}))).value) || {}; const M = cur.management || {}; const O = cur.officer || {};
  const chk = (grp, k, on) => `<label style="display:flex;gap:8px;margin:6px 0"><input type="checkbox" data-g="${grp}" data-k="${k}" ${on !== false ? 'checked' : ''}> </label>`;
  c.innerHTML = `<div class="card"><h3>Permissions</h3><p class="muted">Switch pages and options on or off. <b>Admin can always do everything</b> and can never be locked out. Switching a page off also blocks it on the server.</p>
    <h4>Management can open</h4>${PAGES_M.map(([k, t]) => `<label style="display:flex;gap:8px;margin:6px 0"><input type="checkbox" data-g="management" data-k="${k}" ${M[k] !== false ? 'checked' : ''}> ${t}</label>`).join('')}
    <h4 style="margin-top:14px">Officer app</h4>${PAGES_O.map(([k, t]) => `<label style="display:flex;gap:8px;margin:6px 0"><input type="checkbox" data-g="officer" data-k="${k}" ${O[k] !== false ? 'checked' : ''}> ${t}</label>`).join('')}
    <h4 style="margin-top:14px">Other officers' work inside the officer app</h4>
    <label style="display:flex;gap:8px;margin:6px 0"><input type="checkbox" id="pv-rec"> Officer can see the payment receipt photo uploaded by another officer (on a consumer from his target)</label>
    <label style="display:flex;gap:8px;margin:6px 0"><input type="checkbox" id="pv-vis"> Officer can see property-visit photos / videos uploaded by another officer</label>
    <div class="toolbar" style="margin-top:12px"><button class="btn btn-primary btn-sm" id="pm-save">Save permissions</button></div></div>`;
  const vis = ((await api.get('/api/settings/officer_visibility').catch(() => ({}))).value) || {}; $('#pv-rec').checked = vis.showOthersReceipts === true; $('#pv-vis').checked = vis.showOthersVisitMedia !== false;
  $('#pm-save').onclick = () => guard(async () => {
    const out = { management: {}, officer: {} }; c.querySelectorAll('[data-g]').forEach((e) => { if (!e.checked) out[e.dataset.g][e.dataset.k] = false; });
    await api.put('/api/settings/permissions', { value: out }); await api.put('/api/settings/officer_visibility', { value: { showOthersReceipts: $('#pv-rec').checked, showOthersVisitMedia: $('#pv-vis').checked } }); return true;
  }, 'Saved');
};
const _buildNav5 = buildNav;
buildNav = function () {
  _buildNav5(); if (me.role === 'admin') return;
  loadPerms().then((p) => { const M = (p && p.management) || {}; const hide = { consumers: ['consumers'], activities: ['activities', 'delivery'], consumermap: ['consumermap'], livemap: ['livemap'], targets: ['targets'], zones: ['zones'], calls: ['calls_dash', 'calls_make', 'calls_hist', 'calls_ana', 'calls_off', 'calls_rep', 'calls_high'] };
    Object.keys(hide).forEach((k) => { if (M[k] === false) hide[k].forEach((s) => { const b = document.querySelector(`.sb-link[data-sec="${s}"]`); if (b) b.style.display = 'none'; }); }); });
};

/* ================= Dashboard: every filter applies at once (no Refresh button) ================= */
RENDER.dashboard = async (c) => {
  const [forms, users] = await Promise.all([api.get('/api/form-sections'), api.get('/api/users', { role: 'officer' }), loadGeo()]);
  const reload = debounce(() => dbLoad(), 100);
  const subs = () => { const z = MS.dzone.sel; msSetOpts('dsub', toOpts([...new Set(GEO.subzones.filter((s) => !z.size || z.has(s.zone)).map((s) => s.subzone))].sort())); areas(); };
  const areas = () => { const z = MS.dzone.sel; const sz = MS.dsub.sel; msSetOpts('darea', toOpts([...new Set(GEO.areas.filter((a) => (!z.size || z.has(a.zone)) && (!sz.size || sz.has(a.subzone))).map((a) => a.area).filter(Boolean))].sort())); };
  c.innerHTML = `${roBanner()}<div class="card"><div class="toolbar">
    ${msHtml('dzone', 'All zones', toOpts(GEO.zones), () => { subs(); reload(); })}${msHtml('dsub', 'All sub-zones', [], () => { areas(); reload(); })}${msHtml('darea', 'All towns', [], reload)}${msHtml('dteam', 'All teams', toOpts(GEO.teams || []), reload)}${msHtml('doff', 'All officers', (users.items || []).map((x) => ({ v: x.id, t: x.name })), reload)}
    <select id="d-range" class="input">${RANGE_OPTS}</select><input type="date" id="d-from" class="input" style="display:none"><input type="date" id="d-to" class="input" style="display:none">
    <button class="btn btn-outline btn-sm" id="d-reset">Clear filters</button><span class="muted" id="d-busy"></span></div><div id="d-body"></div></div>`;
  ['dzone', 'dsub', 'darea', 'dteam', 'doff'].forEach(msPaint); subs();
  $('#d-range').onchange = () => { const cu = $('#d-range').value === 'custom'; $('#d-from').style.display = $('#d-to').style.display = cu ? '' : 'none'; reload(); };
  ['#d-from', '#d-to'].forEach((s) => $(s).addEventListener('change', reload));
  $('#d-reset').onclick = () => { ['dzone', 'dsub', 'darea', 'dteam', 'doff'].forEach((k) => { MS[k].sel.clear(); msPaint(k); }); subs(); reload(); };
  await dbLoad();
};
let _dbSeq = 0;
async function dbLoad() {
  const my = ++_dbSeq; const b = $('#d-busy'); if (b) b.textContent = 'Updating...';
  const q = Object.assign({ zone: msVal('dzone'), subzone: msVal('dsub'), area: msVal('darea'), team: msVal('dteam'), officers: msVal('doff') }, rangeFor($('#d-range').value, $('#d-from').value, $('#d-to').value));
  try {
    const r = await api.get('/api/dashboard/summary', q); if (my !== _dbSeq || !$('#d-body')) return; // a newer click already replaced this answer
    const where = [msVal('dzone') && 'Zone ' + msVal('dzone'), msVal('dsub') && 'Sub-zone ' + msVal('dsub'), msVal('darea') && 'Town ' + msVal('darea'), msVal('dteam') && 'Team ' + msVal('dteam')].filter(Boolean).join(' › ');
    const m = r.money || { consumers: 0, billed: 0, paid: 0, balance: 0 };
    const lvName = r.geoMoney && r.geoMoney.level === 'zone' ? 'Zone' : r.geoMoney && r.geoMoney.level === 'subzone' ? 'Sub-zone' : 'Town';
    const offMap = {}; (r.officerForms || []).forEach((x) => { (offMap[x.id] = offMap[x.id] || {})[x.k] = x.n; });
    const fcols = (r.bySection || []).filter((f) => (r.officerForms || []).some((x) => x.k === f.key && x.n > 0));
    const fmtRs = (v) => 'Rs ' + mny(v);
    $('#d-body').innerHTML = `<div class="grid"><div class="kpi"><div class="l">Consumers</div><div class="v">${num(m.consumers)}</div><div class="muted" style="font-size:.72rem">bill delivered</div></div><div class="kpi"><div class="l">Bill amount</div><div class="v">${fmtRs(m.billed)}</div></div><div class="kpi"><div class="l">Recovered</div><div class="v">${fmtRs(m.paid)}</div></div><div class="kpi"><div class="l">Balance</div><div class="v">${fmtRs(m.balance)}</div></div></div>
      <div class="card" style="margin-top:14px"><h3>By ${lvName.toLowerCase()}</h3><p class="muted" style="margin:0 0 6px">Consumers whose bill has been delivered through the app, with their bill amount, recovery and balance from the consumer file. Choose a zone to see its sub-zones, then a sub-zone to see its towns. Entries whose consumer number is not in the consumer file are kept together in one row "(not in consumer file)" with no amounts. Balance = bill amount - recovered.</p>${table([{ h: lvName, f: (x) => esc(x.name || '(not set)') }, { h: 'Consumers', f: (x) => num(x.consumers) }, { h: 'Bill amount (Rs.)', f: (x) => mny(x.billed) }, { h: 'Recovered (Rs.)', f: (x) => mny(x.paid) }, { h: 'Balance (Rs.)', f: (x) => mny(x.balance) }], (r.geoMoney && r.geoMoney.items) || [], { empty: 'No bills delivered yet for these filters' })}</div>
      <div class="card" style="margin-top:14px"><h3>By form</h3><p class="muted" style="margin:0 0 6px">Number of entries made through each form.</p>${table([{ h: 'Form', f: (x) => esc(x.name) }, { h: 'Entries', f: (x) => num(x.count) }], r.bySection, { empty: 'No entries for these filters' })}</div>
      <div class="card" style="margin-top:14px"><h3>Performance by officer</h3><p class="muted" style="margin:0 0 6px">Entries made by each officer for the filters above. A column appears only when somebody did that kind of work.</p>${table([{ h: 'Officer', f: (x) => esc(x.name) }, ...fcols.map((f) => ({ h: f.name, f: (x) => num((offMap[x.id] || {})[f.key] || 0) })), { h: 'Last entry', f: (x) => fmt(x.last_at) }], r.byOfficer || [], { empty: 'No entries for these filters' })}</div>`;
  } catch (e) { toast(errMsg(e), 'error'); } finally { const bb = $('#d-busy'); if (bb && my === _dbSeq) bb.textContent = ''; }
}

/* ================= Users: Zone (required), Sub-zone and Town (optional), chosen from the consumer file ================= */
userEdit = async function (i) {
  const u = i === undefined ? null : OFF[i]; await loadGeo();
  const f = (id, l, v, t) => `<div class="form-row"><label>${l}</label><input id="${id}" class="input" type="${t || 'text'}" value="${esc(v || '')}"></div>`;
  const opt = (arr, cur, first) => `<option value="${first[0]}">${first[1]}</option>` + [...new Set(cur && !arr.includes(cur) ? arr.concat(cur) : arr)].map((v) => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('');
  const zones = GEO.zones || []; const subsOf = (z) => [...new Set((GEO.subzones || []).filter((s) => !z || s.zone === z).map((s) => s.subzone))].sort();
  const areasOf = (z, s) => [...new Set((GEO.areas || []).filter((a) => (!z || a.zone === z) && (!s || a.subzone === s)).map((a) => a.area).filter(Boolean))].sort();
  const cz = u ? (u.zoneText || (u.id ? '__all' : '')) : '';
  modal(u ? 'Edit ' + u.name : 'Add user', f('u-name', 'Full name', u && u.name) + f('u-phone', 'Phone (11 digits)', u && u.phone, 'tel') + f('u-cnic', 'CNIC (13 digits, optional)', u && u.cnic) + f('u-desig', 'Designation', u && u.designation) + f('u-team', 'Team name (optional)', u && u.team) +
    `<div class="form-row"><label>Zone <b style="color:#DC2626">*</b> <span class="muted">(choose "Overall" if this person works everywhere)</span></label><select id="u-zone" class="input"><option value="">Select a zone...</option><option value="__all">Overall (all zones)</option>${zones.concat(u && u.zoneText && !zones.includes(u.zoneText) ? [u.zoneText] : []).map((z) => `<option ${z === cz ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></div>` +
    `<div class="form-row"><label>Sub-zone <span class="muted">(optional)</span></label><select id="u-sub" class="input">${opt(subsOf(u && u.zoneText), u && u.subzoneText, ['', 'All sub-zones'])}</select></div>` +
    `<div class="form-row"><label>Town <span class="muted">(optional)</span></label><select id="u-area" class="input">${opt(areasOf(u && u.zoneText, u && u.subzoneText), u && u.areaText, ['', 'All towns'])}</select></div>` +
    `<div class="form-row"><label>Role</label><select id="u-role" class="input">${u && u.id === me.id ? `<option value="${u.roleCode}">${ROLE_LABELS[u.roleCode]}</option>` : roleOpts()}</select></div>` +
    (u ? '' : '<div class="form-row"><label>Initial password (leave empty to generate one)</label><input id="u-pass" type="text" class="input" autocomplete="off"></div><p class="muted">The user must change it at first sign-in.</p>') + '<div class="err" id="u-err"></div>',
    [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async (bg) => {
      const zv = $('#u-zone', bg).value; const role = $('#u-role', bg).value;
      if (!zv && role !== 'district_admin') { $('#u-err', bg).textContent = 'Please choose a zone (or "Overall").'; return false; }
      const b = { name: $('#u-name', bg).value.trim(), phone: $('#u-phone', bg).value.trim(), cnic: $('#u-cnic', bg).value.trim() || undefined, designation: $('#u-desig', bg).value.trim() || undefined, roleCode: role, team: $('#u-team', bg).value.trim(), zoneText: zv === '__all' ? '' : zv, subzoneText: $('#u-sub', bg).value, areaText: $('#u-area', bg).value };
      try { if (u) { await api.patch('/api/users/' + u.id, Object.assign(b, { cnic: $('#u-cnic', bg).value.trim() || null })); toast('Saved', 'success'); } else { if ($('#u-pass', bg).value) b.password = $('#u-pass', bg).value; const r = await api.post('/api/users', b); if (r.generatedPassword) { await showPassword(b.name, r.generatedPassword); } else toast('User created', 'success'); } goSec('officers', true); } catch (e) { $('#u-err', bg).textContent = errMsg(e); return false; }
    } }]);
  if (u) $('#u-role').value = u.roleCode;
  const zs = $('#u-zone'); const ss = $('#u-sub'); const as = $('#u-area');
  const fillS = () => { const z = zs.value === '__all' ? '' : zs.value; ss.innerHTML = opt(subsOf(z), '', ['', 'All sub-zones']); as.innerHTML = opt(areasOf(z, ''), '', ['', 'All towns']); };
  zs.onchange = fillS; ss.onchange = () => { const z = zs.value === '__all' ? '' : zs.value; as.innerHTML = opt(areasOf(z, ss.value), '', ['', 'All towns']); };
};

async function acRematch() {
  if (!isAdmin()) return toast('Only the Admin can do this', 'warning');
  toast('Matching entries with the consumer file...', 'info'); let left = 1; let total = 0;
  for (let i = 0; i < 40 && left > 0; i++) { const r = await guard(() => api.post('/api/consumers/rematch-entries', {})); if (!r) return; total += r.changed; left = r.remaining; }
  toast(left ? `Partly done (${num(left)} left). Click again.` : `Done. ${num(total)} entries updated.`, left ? 'warning' : 'success'); if (typeof acLoad === 'function') acLoad(false);
}

/* ================= One detail panel everywhere: Field | Consumer tabs, with billed / paid / balance ================= */
const moneyKv = (c) => [['Billed amount', c.billed], ['Paid amount', c.paid], ['Balance', c.balance]].map(([k, v]) => `<div class="kv"><b>${k}</b><span>${v == null ? '<span class="muted">not uploaded yet</span>' : 'Rs ' + num(Math.round(v))}</span></div>`).join('');
function consumerKv(cc) {
  const seen = new Set(); const rows = [];
  const add = (k, v) => { if (v === '' || v == null) return; const n = normKey(k); if (seen.has(n)) return; seen.add(n); rows.push(`<div class="kv"><b>${esc(k)}</b><span>${esc(v)}</span></div>`); };
  add('Consumer No', cc.consumerNo); add('Name', cc.name); add('Address', cc.address); add('Phone', cc.phone); add('Zone', cc.zoneText); add('Sub-zone', cc.subzoneText); add('Town', cc.areaText);
  Object.keys(cc.data || {}).forEach((k) => { if (!/^(bill|paid|balance)/i.test(k)) add(k, cc.data[k]); });
  return rows.join('') + moneyKv(cc);
}
async function consumerTab(no) {
  if (!no) return '<div class="muted">No consumer number on this entry.</div>';
  try { const r = await api.get('/api/consumers/by-no/' + encodeURIComponent(no)); return r.consumer ? consumerKv(r.consumer) : '<div class="muted">This number is not in the consumer file.</div>'; } catch (_) { return '<div class="muted">This number is not in the consumer file.</div>'; }
}
const _acOpen5 = acOpen;
acOpen = async function (i) {
  _acOpen5(i); const a = AC.rows[i]; const box = $('#ac-detail'); if (!a || !box) return;
  const fieldHtml = box.innerHTML; const no = a.consumerFull || a.consumerNo; let consHtml = null;
  const show = async (t) => {
    box.innerHTML = `<div class="settabs" style="margin:0 0 8px"><button class="${t === 'field' ? 'on' : ''}" data-t="field">Field</button><button class="${t === 'cons' ? 'on' : ''}" data-t="cons">Consumer</button></div><div id="dt-body"></div>`;
    box.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => show(b.dataset.t); });
    if (t === 'field') $('#dt-body').innerHTML = fieldHtml.replace('<h4 style="margin:0 0 6px">Details</h4>', ''); else { $('#dt-body').innerHTML = '<div class="muted">Loading...</div>'; if (consHtml == null) consHtml = await consumerTab(no); if ($('#dt-body')) $('#dt-body').innerHTML = consHtml; }
  };
  await show('field');
};
const _cnOpen5 = cnOpen;
cnOpen = async function (i) {
  _cnOpen5(i); const x = CN.rows[i]; const bd = document.querySelector('.modal-bd'); if (!bd || !x) return;
  bd.insertAdjacentHTML('afterbegin', `<div class="settabs" style="margin:0 0 8px"><button class="on" data-t="cons">Consumer</button><button data-t="field">Field</button></div><div id="cn-tab-money">${moneyKv(x)}</div>`);
  const orig = [...bd.children].filter((e) => !e.matches('.settabs, #cn-tab-money')); const fld = document.createElement('div'); fld.style.display = 'none'; bd.appendChild(fld);
  bd.querySelectorAll('[data-t]').forEach((b) => { b.onclick = async () => { bd.querySelectorAll('[data-t]').forEach((o) => o.classList.toggle('on', o === b)); const f = b.dataset.t === 'field';
    orig.forEach((e) => { e.style.display = f ? 'none' : ''; }); $('#cn-tab-money').style.display = f ? 'none' : ''; fld.style.display = f ? '' : 'none';
    if (f && !fld.dataset.done) { fld.dataset.done = 1; fld.innerHTML = '<div class="muted">Loading...</div>'; try { const r = await api.get('/api/activities', { consumerNo: x.consumerNo, limit: 30 }); fld.innerHTML = r.items.length ? r.items.map((a) => `<div class="card" style="margin:6px 0;padding:8px"><b>${esc(a.sectionName)}</b> <span class="muted">${esc(fmt(a.createdAt))} · ${esc(a.officerName)}</span>${a.amount ? `<div>Amount: Rs ${num(a.amount)}</div>` : ''}${Object.keys(a.values).filter((k) => !/photo|gps|location|map|lat|long/i.test(k)).slice(0, 8).map((k) => `<div class="kv"><b>${esc(k)}</b><span>${esc(a.values[k])}</span></div>`).join('')}</div>`).join('') : '<div class="muted">No field entry for this consumer yet.</div>'; } catch (e) { fld.innerHTML = '<div class="muted">Could not load.</div>'; } } }; });
};

/* ================= Officer Tracking: profile picture on the map, ring colour = status ================= */
const STATE_COL = { online: '#16A34A', background: '#16A34A', idle: '#F59E0B', offline: '#94A3B8', never: '#CBD5E1', denied: '#DC2626', gps_off: '#DC2626' };
const DPC = {}; /* profile photo id -> blob url (kept for the session) */
async function dpUrl(id) { if (!id) return ''; if (!DPC[id]) DPC[id] = api.fileUrl(id).catch(() => ''); return DPC[id]; }
const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
function trkAvatarHtml(o, col, size) {
  const s = size || 44; const tag = 'dp' + Math.random().toString(36).slice(2, 8);
  if (o.photoFileId) dpUrl(o.photoFileId).then((u) => { document.querySelectorAll('.' + tag).forEach((e) => { if (u) { e.style.backgroundImage = `url("${u}")`; e.textContent = ''; } }); });
  return `<span class="${tag}" style="display:inline-flex;align-items:center;justify-content:center;width:${s}px;height:${s}px;border-radius:50%;border:3px solid ${col};background:#fff center/cover no-repeat;box-shadow:0 2px 6px rgba(0,0,0,.35);font:700 ${Math.round(s / 3)}px system-ui;color:#334155;position:relative">${esc(initials(o.name))}<i style="position:absolute;right:-2px;bottom:-2px;width:${Math.round(s / 3.4)}px;height:${Math.round(s / 3.4)}px;border-radius:50%;background:${col};border:2px solid #fff"></i></span>`;
}
function trkMarker(o, col) {
  const size = 44; return L.marker([o.lat, o.lng], { icon: L.divIcon({ className: 'trk-dp', html: trkAvatarHtml(o, col, size), iconSize: [size, size], iconAnchor: [size / 2, size / 2] }) });
}

/* ================= Targets: details with billed / paid / balance and "recovery goes to" ================= */
tgOpen = async function (i) {
  const x = TG.sets[i]; const [d, ow] = await Promise.all([guard(() => api.get(`/api/target-sets/${x.id}/details`)), api.get('/api/recovery-owners', { setId: x.id }).catch(() => ({ items: [], byOfficer: [] }))]);
  if (!d || !$('#tg-det')) return; const om = new Map((ow.items || []).map((o) => [o.consumerNo, o]));
  const s = d.set; const t = d.items.reduce((a, r) => ({ billed: a.billed + (r.billed || 0), paid: a.paid + (r.paid || 0), balance: a.balance + (r.balance || 0) }), { billed: 0, paid: 0, balance: 0 });
  const k = (l, v) => `<div class="kv"><b>${l}</b><span>${v}</span></div>`;
  $('#tg-det').innerHTML = `<h4 style="margin:0 0 6px">${esc(x.name)}</h4><div class="muted">${esc(x.officerName)} · ${s.done} of ${s.total} visited (${s.progress}%)</div><div class="prog" style="margin:8px 0"><div style="width:${s.progress}%"></div></div>`
    + k('Consumers (bills)', num(s.total)) + (s.kind !== 'delivery' ? k('Billed amount', 'Rs ' + num(Math.round(t.billed))) + k('Paid so far', 'Rs ' + num(Math.round(t.paid))) + k('Remaining', 'Rs ' + num(Math.round(t.balance))) : k('Bills still to deliver', num(Math.max(0, s.total - s.done))))
    + ((ow.byOfficer || []).length ? '<h5 style="margin:10px 0 4px">Recovery credit</h5>' + (ow.byOfficer || []).map((b) => k(esc(b.officerName), `${num(b.consumers)} consumers · Rs ${num(Math.round(b.amount))}`)).join('') : '')
    + (d.items.length ? table([{ h: 'Consumer', f: (r) => esc(r.consumerNo) + '<br><span class="muted">' + esc(r.name || '') + '</span>' }, { h: 'Town', f: (r) => esc(r.area || '') }, { h: 'Billed', f: (r) => (r.billed != null ? num(r.billed) : '') }, { h: 'Paid', f: (r) => (r.paid != null ? num(r.paid) : '') }, { h: 'Balance', f: (r) => (r.balance != null ? num(r.balance) : '') },
      { h: 'Visited by', f: (r) => { const o = om.get(r.consumerNo); return o && o.visitors.length ? esc(o.visitors.map((v) => v.name).join(', ')) : '<span class="muted">-</span>'; } },
      { h: 'Recovery to', f: (r) => { const o = om.get(r.consumerNo); const who = o && o.owner ? esc(o.owner.name) + (o.source === 'manual' ? ' <span class="badge b-info">set by admin</span>' : '') : '<span class="muted">-</span>'; return who + (o && o.visitors.length && (isAdmin() || me.role === 'management') ? ` <a href="#" onclick="rcChange('${esc(r.consumerNo)}',${i});return false">change</a>` : ''); } }], d.items.slice(0, 300), { empty: 'No consumers' }) : '<div class="muted">No consumer list was uploaded for this target.</div>');
};
async function rcChange(no, i) {
  const ow = await api.get('/api/recovery-owners', { consumerNo: no }); const o = ow.items[0]; const opts = new Map();
  if (o.target) opts.set(o.target.id, o.target.name + ' (target given to)'); (o.visitors || []).forEach((v) => opts.set(v.id, v.name + ' (visited)'));
  modal('Who gets the recovery of ' + no + '?', `<p class="muted">Now: <b>${esc(o.owner ? o.owner.name : 'nobody')}</b> (${esc(o.source === 'manual' ? 'set by admin' : o.source === 'target-officer' ? 'target officer also visited' : o.source === 'visitor' ? 'only this officer visited' : 'no visit yet')})</p>
    <select id="rc-sel" class="input"><option value="">Automatic (recommended)</option>${[...opts].map(([id, n]) => `<option value="${esc(id)}" ${o.source === 'manual' && o.owner && o.owner.id === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`,
    [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async () => { const r = await guard(() => api.post('/api/recovery-owners', { consumerNo: no, officerId: $('#rc-sel').value }), 'Saved'); if (r === undefined) return false; tgOpen(i); } }]);
}

/* ================= V5: per-user permissions, Limitations, and enforcement in the screens ================= */
let MYP = { pages: {}, options: {}, settingsTabs: {} };
const _TABS_ALL = TABS.slice();
async function loadMyPerms() {
  if (me.role === 'admin') return MYP;
  try { MYP = await api.get('/api/my-permissions'); } catch (_) { MYP = { pages: {}, options: {}, settingsTabs: {} }; }
  TABS.splice(0, TABS.length, ..._TABS_ALL.filter((t) => t.k !== 'permissions' && MYP.settingsTabs[t.k] === true));
  return MYP;
}
const _xw = typeof XLSX !== 'undefined' && XLSX.writeFile ? XLSX.writeFile.bind(XLSX) : null;
if (_xw) XLSX.writeFile = function () { if (me && me.role !== 'admin' && MYP.options.download === false) { toast('Downloading is switched off for your account.', 'warning'); return; } return _xw.apply(null, arguments); };
const _buildNav6 = buildNav;
buildNav = function () {
  _buildNav6(); if (me.role === 'admin') return;
  const _sb = document.querySelector('.sb-link[data-sec="settings"]'); const _sbHtml = _sb ? _sb.outerHTML : ''; if (_sb) _sb.remove();
  loadMyPerms().then((p) => { const hide = { consumers: ['consumers'], activities: ['activities', 'delivery'], consumermap: ['consumermap'], livemap: ['livemap'], targets: ['targets'], zones: ['zones'], calls: ['calls_dash', 'calls_make', 'calls_hist', 'calls_ana', 'calls_off', 'calls_rep', 'calls_high'] };
    Object.keys(hide).forEach((k) => { if (p.pages[k] === false) hide[k].forEach((s) => { const b = document.querySelector(`.sb-link[data-sec="${s}"]`); if (b) b.style.display = 'none'; }); });
    if (TABS.length && _sbHtml && !document.querySelector('.sb-link[data-sec="settings"]')) $('#sb-nav').insertAdjacentHTML('beforeend', _sbHtml); });
};
const _renderPerm5 = RENDER.permissions;
RENDER.permissions = async (c) => {
  await _renderPerm5(c); await loadGeo().catch(() => {});
  const [us, lim, per] = await Promise.all([api.get('/api/users').catch(() => ({ items: [] })), api.get('/api/settings/limits').catch(() => ({})), api.get('/api/settings/user_permissions').catch(() => ({}))]);
  const L = ((lim && lim.value) || {}).management || {}; let UP = (per && per.value) || {};
  const people = (us.items || []).filter((u) => u.role !== 'admin');
  const sw = (id, on, t) => `<label style="display:flex;gap:8px;margin:5px 0"><input type="checkbox" id="${id}" ${on !== false ? 'checked' : ''}> ${t}</label>`;
  const swo = (id, on, t) => `<label style="display:flex;gap:8px;margin:5px 0"><input type="checkbox" id="${id}" ${on === true ? 'checked' : ''}> ${t}</label>`;
  const SETT = _TABS_ALL.filter((t) => t.k !== 'permissions');
  const box = document.createElement('div');
  box.innerHTML = `<div class="card" style="margin-top:14px"><h3>Limitations (Management)</h3><p class="muted">For every Management user: choose which options and which Settings pages stay visible. A user's own setting below can override this.</p>
    <h4>Options</h4>${sw('lm-dl', (L.options || {}).download, 'Can download Excel / CSV')}${sw('lm-ed', (L.options || {}).edit, 'Can edit / change data')}
    <h4 style="margin-top:10px">Settings pages Management can see (view only; none ticked = Settings hidden)</h4>${SETT.map((t) => swo('lt-' + t.k, (L.settingsTabs || {})[t.k], esc(t.t))).join('')}
    <div class="toolbar" style="margin-top:10px"><button class="btn btn-primary btn-sm" id="lm-save">Save limitations</button></div></div>
    <div class="card" style="margin-top:14px"><h3>Permissions for one user</h3><p class="muted">Choose a person, then tick what he can use. Unticked = hidden and blocked on the server (download is hidden in the screens).</p>
    <div class="toolbar"><select id="up-user" class="input grow"><option value="">Choose user...</option>${people.map((u) => `<option value="${esc(u.id)}">${esc(u.name)} (${esc(u.role)})</option>`).join('')}</select></div><div id="up-body"></div></div>`;
  c.appendChild(box);
  $('#lm-save').onclick = () => guard(async () => {
    const o = {}; if (!$('#lm-dl').checked) o.download = false; if (!$('#lm-ed').checked) o.edit = false; const st = {}; SETT.forEach((t) => { if ($('#lt-' + t.k).checked) st[t.k] = true; });
    await api.put('/api/settings/limits', { value: { management: { options: o, settingsTabs: st } } }); return true;
  }, 'Saved');
  const paint = () => {
    const id = $('#up-user').value; const body = $('#up-body'); if (!id) { body.innerHTML = ''; return; }
    const u = people.find((x) => x.id === id); const P = UP[id] || {}; const pg = P.pages || {}; const op = P.options || {}; const stt = P.settingsTabs || {};
    const pages = u.role === 'officer' ? PAGES_O : PAGES_M;
    body.innerHTML = `<h4>Pages</h4>${pages.map(([k, t]) => sw('up-p-' + k, pg[k], t)).join('')}<h4 style="margin-top:10px">Options</h4>${sw('up-dl', op.download, 'Can download')}${sw('up-ed', op.edit, 'Can edit / change data')}
      ${u.role === 'management' ? `<h4 style="margin-top:10px">Settings pages</h4>${SETT.map((t) => swo('up-t-' + t.k, stt[t.k], esc(t.t))).join('')}` : ''}
      <div class="toolbar" style="margin-top:10px"><button class="btn btn-primary btn-sm" id="up-save">Save for ${esc(u.name)}</button><button class="btn btn-outline btn-sm" id="up-clear">Reset to role defaults</button></div>`;
    $('#up-save').onclick = () => guard(async () => {
      const r = { pages: {}, options: {}, settingsTabs: {} }; pages.forEach(([k]) => { if (!$('#up-p-' + k).checked) r.pages[k] = false; }); if (!$('#up-dl').checked) r.options.download = false; if (!$('#up-ed').checked) r.options.edit = false;
      if (u.role === 'management') SETT.forEach((t) => { r.settingsTabs[t.k] = $('#up-t-' + t.k).checked; });
      UP = Object.assign({}, UP, { [id]: r }); await api.put('/api/settings/user_permissions', { value: UP }); return true;
    }, 'Saved');
    $('#up-clear').onclick = () => guard(async () => { delete UP[id]; await api.put('/api/settings/user_permissions', { value: UP }); paint(); return true; }, 'Reset');
  };
  $('#up-user').onchange = paint;
};

/* ================= V5: Delivery Sequence in the real delivery order; Admin can move galis and bills ================= */
const DLO = { groups: [], sel: new Set(), dirty: false, sec: '', down: false, map: null, layer: null };
const _dlRender6 = RENDER.delivery;
RENDER.delivery = async (c) => {
  await _dlRender6(c); DLO.map = leaflets[leaflets.length - 1]; DLO.layer = L.layerGroup().addTo(DLO.map); DLO.sel.clear(); DLO.dirty = false;
  $('#dl-go').onclick = () => guard(dloLoad);
  document.addEventListener('mouseup', () => { DLO.down = false; });
};
async function dloLoad() {
  const sec = $('#dl-sec').value; if (!sec) return toast('Select a form first', 'warning'); DLO.sec = sec;
  const rg = rangeFor($('#dl-range').value, $('#dl-from').value, $('#dl-to').value);
  const [rows, ord] = await Promise.all([fetchEvery('/api/activities', Object.assign({ section: sec }, rg), 50000, 500, 'cursor'), api.get('/api/delivery-order', { section: sec }).catch(() => ({ items: [] }))]);
  const O = {}; (ord.items || []).forEach((x) => { O[x.activityId] = x; }); rows.sort((a, b) => a.createdAt - b.createdAt);
  const gf = $('#dl-gali').value, cf = $('#dl-con').value, sf = $('#dl-st').value; const by = new Map(); const first = {};
  rows.forEach((a, i) => { const g = String((gf ? a.values[gf] : '') || a.gali || '').trim(); if (!by.has(g)) { by.set(g, []); first[g] = i; }
    by.get(g).push({ id: a.id, Gali: g, Consumer: cf ? a.values[cf] : (a.consumerFull || a.consumerNo), Status: sf ? a.values[sf] : '', Officer: a.officerName, Time: fmt(a.createdAt), lat: a.gps && a.gps.lat, lng: a.gps && a.gps.lng, ts: a.createdAt, o: O[a.id] }); });
  DLO.groups = [...by.entries()].map(([gali, rs]) => { const gp = rs.reduce((m, r) => (r.o ? Math.min(m, r.o.galiPos) : m), 1e9);
    rs.sort((a, b) => (a.o ? a.o.pos : 1e9 + a.ts) - (b.o ? b.o.pos : 1e9 + b.ts)); return { gali, rows: rs, gp: gp < 1e9 ? gp : 1e9 + first[gali] }; });
  DLO.groups.sort((a, b) => (a.gali === '' ? 1 : 0) - (b.gali === '' ? 1 : 0) || a.gp - b.gp); DLO.sel.clear(); DLO.dirty = false; dloPaint();
}
function dloFlat() { const out = []; DLO.groups.forEach((g) => g.rows.forEach((r, i) => { r.Seq = g.gali ? i + 1 : ''; out.push(r); })); return out; }
function dloPaint() {
  DL.rows = dloFlat(); const adm = isAdmin(); const nG = DLO.groups.filter((g) => g.gali).length;
  $('#dl-sum').textContent = `${num(DL.rows.length)} entries · ${nG} gali(s) · ${DL.rows.filter((r) => !r.Gali).length} without a gali · galis and bills are shown in the order they were delivered${DLO.dirty ? ' · UNSAVED changes' : ''}`;
  const tools = adm ? `<div class="toolbar" style="margin:8px 0"><button class="btn btn-outline btn-sm" onclick="dloMove('up')">▲ Up</button><button class="btn btn-outline btn-sm" onclick="dloMove('down')">▼ Down</button><button class="btn btn-outline btn-sm" onclick="dloMove('top')">⤒ To top of gali</button><button class="btn btn-outline btn-sm" onclick="dloMove('bottom')">⤓ To bottom of gali</button><span class="muted">${DLO.sel.size} selected (click or drag with the mouse over rows)</span><span class="grow"></span><button class="btn btn-primary btn-sm" onclick="dloSave()">Save order</button><button class="btn btn-outline btn-sm" onclick="dloReset()">Back to delivered order</button></div>` : '';
  let h = ''; DLO.groups.forEach((g, gi) => { h += `<tr style="background:var(--g100,#F1F5F9)"><td colspan="7"><b>Gali ${esc(g.gali || '(no gali)')}</b> <span class="muted">${g.rows.length} bills</span>${adm && g.gali ? ` <button class="btn btn-outline btn-xs" onclick="dloGali(${gi},-1)">▲ gali up</button> <button class="btn btn-outline btn-xs" onclick="dloGali(${gi},1)">▼ gali down</button>` : ''}</td></tr>`;
    g.rows.forEach((r) => { const on = DLO.sel.has(r.id); h += `<tr data-rid="${esc(r.id)}" style="${on ? 'background:#DBEAFE;' : ''}user-select:none;cursor:${adm ? 'pointer' : 'default'}"><td>${adm ? `<input type="checkbox" ${on ? 'checked' : ''} tabindex="-1">` : ''}</td><td>${esc(r.Gali || '-')}</td><td>${r.Seq}</td><td>${esc(r.Consumer)}</td><td>${esc(r.Status)}</td><td>${esc(r.Officer)}</td><td>${esc(r.Time)}</td></tr>`; }); });
  $('#dl-body').innerHTML = tools + (h ? `<div class="tbl-wrap"><table id="dlo-t"><thead><tr><th></th><th>Gali</th><th>Seq</th><th>Consumer</th><th>Status</th><th>Officer</th><th>Time</th></tr></thead><tbody>${h}</tbody></table></div>` : '<p class="muted">No entries for this selection</p>') + '<div class="toolbar"><button class="btn btn-outline btn-sm" onclick="dlExport()">Download Excel</button></div>';
  if (adm) { const t = $('#dlo-t'); if (t) { let mode = true; t.onmousedown = (e) => { const tr = e.target.closest('tr[data-rid]'); if (!tr) return; e.preventDefault(); DLO.down = true; const id = tr.dataset.rid; mode = !DLO.sel.has(id); dloTog(tr, id, mode); };
    t.onmouseover = (e) => { if (!DLO.down) return; const tr = e.target.closest('tr[data-rid]'); if (tr) dloTog(tr, tr.dataset.rid, mode); }; } }
  dloMap();
}
function dloTog(tr, id, on) { if (on) DLO.sel.add(id); else DLO.sel.delete(id); tr.style.background = on ? '#DBEAFE' : ''; const cb = tr.querySelector('input'); if (cb) cb.checked = on; const s = document.querySelector('#dl-body .toolbar .muted'); if (s) s.textContent = `${DLO.sel.size} selected (click or drag with the mouse over rows)`; }
function dloMove(how) {
  if (!DLO.sel.size) return toast('Select some bills first', 'warning');
  DLO.groups.forEach((g) => { const r = g.rows; const isS = (x) => DLO.sel.has(x.id);
    if (how === 'up') { for (let i = 1; i < r.length; i++) if (isS(r[i]) && !isS(r[i - 1])) [r[i - 1], r[i]] = [r[i], r[i - 1]]; }
    else if (how === 'down') { for (let i = r.length - 2; i >= 0; i--) if (isS(r[i]) && !isS(r[i + 1])) [r[i + 1], r[i]] = [r[i], r[i + 1]]; }
    else { const a = r.filter(isS), b = r.filter((x) => !isS(x)); g.rows = how === 'top' ? a.concat(b) : b.concat(a); } });
  DLO.dirty = true; dloPaint();
}
function dloGali(i, d) { const j = i + d; if (j < 0 || j >= DLO.groups.length || !DLO.groups[j].gali) return; [DLO.groups[i], DLO.groups[j]] = [DLO.groups[j], DLO.groups[i]]; DLO.dirty = true; dloPaint(); }
async function dloSave() {
  await guard(async () => { const items = []; DLO.groups.forEach((g, gi) => g.rows.forEach((r, i) => items.push({ activityId: r.id, galiPos: gi + 1, pos: i + 1 })));
    for (let i = 0; i < items.length; i += 400) await api.put('/api/delivery-order', { section: DLO.sec, items: items.slice(i, i + 400) });
    DLO.dirty = false; dloPaint(); return true; }, 'Order saved');
}
async function dloReset() { if (!confirm('Go back to the order in which the bills were really delivered?')) return; await guard(async () => { await api.del('/api/delivery-order', { section: DLO.sec }); await dloLoad(); return true; }, 'Back to delivered order'); }
function dloMap() {
  const map = DLO.map, layer = DLO.layer; if (!map) return; layer.clearLayers(); const pal = ['#1A56DB', '#16A34A', '#F59E0B', '#EF4444', '#8B5CF6', '#0EA5E9', '#EC4899', '#0D9488']; const all = []; let ci = 0; const snap = $('#dl-snap') && $('#dl-snap').checked;
  DLO.groups.forEach((g) => { const pts0 = g.rows.filter((r) => r.lat != null); if (!pts0.length) return; const col = g.gali ? pal[ci++ % pal.length] : '#94A3B8'; const raw = pts0.map((r) => [r.lat, r.lng]); const pts = snap && g.gali ? snapToLine(raw) : raw;
    if (g.gali) L.polyline(pts, { color: col, weight: 2, opacity: 0.8 }).addTo(layer);
    pts0.forEach((r, i) => { scaledDot(map, pts[i][0], pts[i][1], col, layer).bindTooltip(`${g.gali ? 'Gali ' + esc(g.gali) + ' · #' + r.Seq : 'No gali'} · ${esc(String(r.Consumer))}`); all.push(pts[i]); }); });
  if (all.length) map.fitBounds(all, { padding: [30, 30], maxZoom: 18 });
}

/* ================= V7: Sub-zone and Town filters appear only after a Zone is chosen (every page) ================= */
const MS_PARENT = { sub: 'zone', area: 'zone', ts: 'tz', ta: 'tz', cs: 'cz', ca: 'cz', dsub: 'dzone', darea: 'dzone' };
function msCascadeVis() {
  Object.keys(MS_PARENT).forEach((k) => { const d = document.getElementById('ms-' + k); const p = MS[MS_PARENT[k]]; if (!d || !p) return; const on = p.sel.size > 0; d.style.display = on ? '' : 'none'; if (!on && MS[k] && MS[k].sel.size) { MS[k].sel.clear(); } });
}
const _msPaint7 = msPaint;
msPaint = function (id) { _msPaint7(id); msCascadeVis(); };
const _msSetOpts7 = msSetOpts;
msSetOpts = function (id, opts) { _msSetOpts7(id, opts); msCascadeVis(); };


/* ================= V10: sub-zones with their towns, per-sub-zone upload, report ================= */
const SZ = { items: [], open: new Set() };
const szM = (n) => num(Math.round(Number(n) || 0));
const szTot = (rows) => rows.reduce((a, x) => { ['consumers', 'billed', 'paid', 'balance', 'delivered', 'dBilled', 'dPaid', 'dBalance'].forEach((k) => { a[k] += Number(x[k]) || 0; }); return a; }, { consumers: 0, billed: 0, paid: 0, balance: 0, delivered: 0, dBilled: 0, dPaid: 0, dBalance: 0 });
async function szLoad() {
  const r = await guard(() => api.get('/api/geo-report')); if (!r || !$('#sz-body')) return; SZ.items = r.items; szPaint();
}
function szPaint() {
  const adm = isAdmin(); const T = szTot(SZ.items);
  const cells = (x) => `<td>${szM(x.consumers)}</td><td>${szM(x.billed)}</td><td>${szM(x.paid)}</td><td>${szM(x.balance)}</td><td>${szM(x.delivered)}</td><td>${szM(x.dBilled)}</td><td>${szM(x.dPaid)}</td><td>${szM(x.dBalance)}</td>`;
  let h = ''; SZ.items.forEach((sb, i) => { const k = sb.zone + '|' + sb.subzone; const open = SZ.open.has(k);
    h += `<tr style="background:var(--g100,#F1F5F9);font-weight:600"><td><a href="#" onclick="szOpen(${i});return false">${open ? '▾' : '▸'}</a> ${esc(sb.zone || '-')}</td><td>${esc(sb.subzone || '(not set)')}</td><td>${sb.towns.length}</td>${cells(sb)}<td>${adm && sb.subzone ? `<button class="btn btn-primary btn-xs" onclick="szUpload(${i})">Upload data</button>` : ''}</td></tr>`;
    if (open) sb.towns.forEach((t) => { h += `<tr><td></td><td style="padding-left:22px">${esc(t.area || '(no town)')}</td><td></td>${cells(t)}<td></td></tr>`; }); });
  $('#sz-body').innerHTML = SZ.items.length ? `<div class="tbl-wrap"><table><thead><tr><th>Zone</th><th>Sub-zone / Town</th><th>Towns</th><th>Consumers</th><th>Bill amount</th><th>Paid</th><th>Balance</th><th>Delivered consumers</th><th>Delivered bill amount</th><th>Recovered</th><th>Delivered balance</th><th></th></tr></thead><tbody>${h}<tr style="font-weight:700;border-top:2px solid #0B3B8C"><td colspan="2">Total</td><td></td>${cells(T)}<td></td></tr></tbody></table></div>` : '<p class="muted">Nothing here yet. Add a zone and a sub-zone, then upload its consumer Excel.</p>';
}
function szOpen(i) { const sb = SZ.items[i]; const k = sb.zone + '|' + sb.subzone; if (SZ.open.has(k)) SZ.open.delete(k); else SZ.open.add(k); szPaint(); }
function szToggleAll() { if (SZ.open.size) SZ.open.clear(); else SZ.items.forEach((sb) => SZ.open.add(sb.zone + '|' + sb.subzone)); szPaint(); }
async function szEnsure(zone, sub) { // returns master ids, creating the zone / sub-zone when they only exist inside the data so far
  let t = await api.get('/api/geo/tree'); let z = t.zones.find((x) => x.name === zone);
  if (!z) { await api.post('/api/zones', { name: zone }); t = await api.get('/api/geo/tree'); z = t.zones.find((x) => x.name === zone); }
  if (!sub) return { zoneId: z.id };
  let s = t.subzones.find((x) => x.zoneId === z.id && x.name === sub);
  if (!s) { await api.post('/api/subzones', { zoneId: z.id, name: sub }); t = await api.get('/api/geo/tree'); s = t.subzones.find((x) => x.zoneId === z.id && x.name === sub); }
  return { zoneId: z.id, subzoneId: s.id };
}
async function szAdd(kind) {
  await loadGeo(); const zs = GEO.zones;
  const zsel = `<div class="form-row"><label>Zone</label><select id="sa-z" class="input">${zs.map((z) => `<option>${esc(z)}</option>`).join('')}</select></div>`;
  const ssel = `<div class="form-row"><label>Sub-zone</label><select id="sa-s" class="input"></select></div>`;
  const body = kind === 'zone' ? '<div class="form-row"><label>Zone name</label><input id="sa-n" class="input" maxlength="80" placeholder="e.g. 1 or Zone-1"></div>'
    : kind === 'subzone' ? `${zsel}<div class="form-row"><label>Sub-zone name</label><input id="sa-n" class="input" maxlength="80" placeholder="e.g. A1"></div>`
    : `${zsel}${ssel}<div class="form-row"><label>Town name</label><input id="sa-n" class="input" maxlength="80" placeholder="e.g. ESSA NAGAR"></div>`;
  if (kind !== 'zone' && !zs.length) return toast('Add a zone first', 'warning');
  modal(kind === 'zone' ? 'Add zone' : kind === 'subzone' ? 'Add sub-zone' : 'Add town', body + '<div class="err" id="sa-e"></div>', [{ label: 'Cancel' }, { label: 'Add', cls: 'btn-primary', onClick: async (bg) => {
    const name = $('#sa-n').value.trim(); if (!name) { $('#sa-e').textContent = 'Write the name'; return false; }
    try {
      if (kind === 'zone') await api.post('/api/zones', { name });
      else if (kind === 'subzone') { const ids = await szEnsure($('#sa-z').value); await api.post('/api/subzones', { zoneId: ids.zoneId, name }); }
      else { const sub = $('#sa-s').value; if (!sub) { $('#sa-e').textContent = 'Choose the sub-zone (add one first)'; return false; } const ids = await szEnsure($('#sa-z').value, sub); await api.post('/api/areas', { subzoneId: ids.subzoneId, name }); }
      bg.remove(); toast('Added', 'success'); await loadGeo(); szLoad(); zsLoad();
    } catch (e) { $('#sa-e').textContent = errMsg(e); return false; }
  } }]);
  if (kind === 'area') { const fill = () => { const subs = GEO.subzones.filter((x) => x.zone === $('#sa-z').value).map((x) => x.subzone); $('#sa-s').innerHTML = subs.map((x) => `<option>${esc(x)}</option>`).join(''); }; $('#sa-z').onchange = fill; fill(); }
}
function szUpload(i) {
  const sb = SZ.items[i]; const st = { rows: [], file: null };
  modal(`Upload data - Zone ${sb.zone} / Sub-zone ${sb.subzone}`, `<p class="muted">Choose the Excel of THIS sub-zone only. Rows whose Zone or Sub-zone is different are not uploaded; you can download them, fix them and upload them in the right sub-zone. Blank Zone / Sub-zone cells are filled automatically.</p><input type="file" id="su-file" accept=".xlsx,.xls,.csv" class="input"><div id="su-info" class="muted" style="margin:6px 0"></div><div id="su-prog" style="display:none"><div class="progress"><div id="su-pf" style="width:0%"></div></div><div id="su-pt" class="muted"></div></div><div id="su-res"></div><div class="toolbar"><button class="btn btn-primary" id="su-go" disabled>Start upload</button></div>`, [{ label: 'Close' }]);
  $('#su-file').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; $('#su-info').textContent = 'Reading file...'; try { st.rows = await readSheet(f); st.file = f; $('#su-info').textContent = `${num(st.rows.length)} rows found`; $('#su-go').disabled = !st.rows.length; } catch (err) { $('#su-info').innerHTML = `<span class="err">${esc(errMsg(err))}</span>`; } };
  $('#su-go').onclick = async () => {
    $('#su-go').disabled = true; $('#su-res').innerHTML = ''; UP.file = st.file;
    try {
      const r = await chunked({ prefix: 'sub', path: '/api/consumers/import', rows: st.rows, extra: { mode: 'add', columnMap: {}, expect: { zone: sb.zone, subzone: sb.subzone } }, progEl: $('#su-prog'), textEl: $('#su-pt'), fillEl: $('#su-pf'), status: (b) => '/api/consumers/import/' + b });
      await api.post(`/api/consumers/import/${r.bid}/finish`, { expectedChunks: r.total });
      $('#su-pt').textContent = 'Done.';
      $('#su-res').innerHTML = `<div class="card" style="margin:8px 0"><b>Upload finished.</b> Added / updated: ${num(r.ins)} · Held as duplicates: ${num(r.dup)} · <b>Not uploaded: ${num(r.bad)}</b></div>${r.fails.length ? `<button class="btn btn-outline btn-sm" id="su-rej">Download the ${num(r.fails.length)} rows that were not uploaded (Excel)</button><div class="muted" style="margin-top:6px">${r.fails.slice(0, 5).map((f) => `Row ${f.row}: ${esc(f.error)}`).join('<br>')}${r.fails.length > 5 ? '<br>...' : ''}</div>` : ''}`;
      if ($('#su-rej')) $('#su-rej').onclick = () => { const out = r.fails.map((f) => Object.assign({ 'Row in your file': f.row, 'Why it was not uploaded': f.error }, st.rows[f.row - 1] || {})); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(out), 'Not uploaded'); XLSX.writeFile(wb, `Not_uploaded_${sb.subzone}.xlsx`); };
      loadGeo(); szLoad(); zsLoad(); refreshPills();
    } catch (e) { $('#su-res').innerHTML = `<div class="err">Upload stopped: ${esc(errMsg(e))}. Choose the same file again and press Start to continue where it stopped.</div>`; $('#su-go').disabled = false; }
  };
}
function szExcel() {
  const H = ['Zone', 'Sub-zone', 'Town', 'Total consumers', 'Delivered consumers', 'Bill amount (Rs)', 'Paid amount (Rs)', 'Balance (Rs)', 'Delivered: bill amount (Rs)', 'Delivered: recovered (Rs)', 'Delivered: balance (Rs)'];
  const line = (z, s, t, x) => [z, s, t, Math.round(x.consumers), Math.round(x.delivered), Math.round(x.billed), Math.round(x.paid), Math.round(x.balance), Math.round(x.dBilled), Math.round(x.dPaid), Math.round(x.dBalance)];
  const rows = [H]; SZ.items.forEach((sb) => { rows.push(line(sb.zone, sb.subzone, '(whole sub-zone)', sb)); sb.towns.forEach((t) => rows.push(line('', '', t.area || '(no town)', t))); });
  rows.push(line('TOTAL', '', '', szTot(SZ.items)));
  const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = H.map((h, i) => ({ wch: i < 3 ? 22 : 18 })); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Sub-zone report'); XLSX.writeFile(wb, 'WASA_Kasur_SubZone_Report.xlsx');
}
