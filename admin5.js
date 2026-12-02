/* admin5.js - round 2 pages: Zones/Sub-zones/Areas (stats + reports), Targets rules, Consumer Map data tabs, Delivery Sequence, Permissions. */
'use strict';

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
  const box = $('#cm-det'); box.innerHTML = '<div class="muted">Loading...</div>';
  try { const r = await api.get('/api/consumers/by-no/' + encodeURIComponent(x.consumerNo)); CMV.cons = r.consumer || null; } catch (_) { CMV.cons = null; }
  cmDetPaint();
};
function cmDetPaint() {
  const x = CMV.row; if (!x || !$('#cm-det')) return; const bz = boundaryOf(x.lat, x.lng);
  const field = [['Consumer No', x.consumerNo], ['Form', x.sectionName], ['Entered by', x.officerName], ['Time', fmt(x.at)], ['Amount', x.amount || ''], ['Status', x.status || ''], ['Zone', x.zone], ['Sub-zone', x.subzone], ['Area', x.area], ['Gali', x.gali], ['Boundary', [bz.zone, bz.subzone, bz.area].filter(Boolean).join(' / ')]];
  const cc = CMV.cons; const cons = cc ? [['Consumer No', cc.consumerNo], ['Name', cc.name], ['Address', cc.address], ['Phone', cc.phone], ['Zone', cc.zoneText], ['Sub-zone', cc.subzoneText], ['Area', cc.areaText], ['Billed', cc.billed], ['Paid', cc.paid], ['Balance', cc.balance]].concat(Object.keys(cc.data || {}).map((k) => [k, cc.data[k]])) : [['Consumer No', x.consumerNo], ['Name', x.name]].concat([['Billed', x.billed], ['Paid', x.paid], ['Balance', x.balance]].filter((r) => r[1] != null));
  const rows = mergeDetails(field, cons);
  $('#cm-det').innerHTML = `<h4 style="margin:0 0 6px">Details</h4><div class="settabs" style="margin:0 0 8px">${[['field', 'Field'], ['consumer', 'Consumer'], ['both', 'Both']].map(([k, t]) => `<button class="${CMV.tab === k ? 'on' : ''}" onclick="CMV.tab='${k}';cmDetPaint()">${t}</button>`).join('')}</div>`
    + rows.map((r) => `<div class="kv"><b>${esc(r.k)}</b><span>${esc(r.v)}</span></div>`).join('') + `<a class="btn btn-primary btn-sm" style="margin-top:8px" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}">Get Directions</a>`;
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
  c.innerHTML = `${roBanner()}<div class="card"><div class="toolbar"><h3 class="grow">Zones, Sub-zones & Areas</h3>${amenu('Download report', [['Excel (.xlsx)', "zsReport('xlsx')"], ['Word (.doc)', "zsReport('doc')"], ['PowerPoint (.pptx)', "zsReport('pptx')"]])}</div>
    <div id="zs-crumb" class="muted" style="margin:6px 0"></div>
    <div class="split-pane"><div><div id="zs-body"></div></div><div><div id="zs-map" class="map" style="height:380px"></div><div class="card" id="zs-det" style="margin:10px 0 0"><h4 style="margin:0 0 6px">Details</h4><div class="muted">Click a zone, sub-zone or area on the map or in the table.</div></div></div></div></div>
    ${isAdmin() ? '<details class="card"><summary><b>Manage zones, sub-zones, areas and galis (lists)</b></summary><div id="zs-old"></div></details>' : ''}`;
  ZS.map = newMap('zs-map'); window.zoneOpen = zsBoundaryOpen; await zsLoad();
  if (isAdmin() && $('#zs-old')) { try { await _zonesOrig($('#zs-old')); } catch (_) { /* optional */ } }
};
async function zsLoad() {
  const r = await guard(() => api.get('/api/zone-stats', { level: ZS.level, zone: ZS.zone, subzone: ZS.subzone })); if (!r || !$('#zs-body')) return; ZS.items = r.items;
  $('#zs-crumb').innerHTML = `<a href="#" onclick="zsGo('zone');return false">All zones</a>${ZS.zone ? ` › <a href="#" onclick="zsGo('subzone',ZS.zone);return false">${esc(ZS.zone)}</a>` : ''}${ZS.subzone ? ` › ${esc(ZS.subzone)}` : ''} <span class="muted">(${ZS.level === 'zone' ? 'zones' : ZS.level === 'subzone' ? 'sub-zones' : 'areas'})</span>`;
  $('#zs-body').innerHTML = table([{ h: ZS.level === 'zone' ? 'Zone' : ZS.level === 'subzone' ? 'Sub-zone' : 'Area', f: (x) => `<b>${esc(x.name)}</b>` }, { h: 'Consumers', f: (x) => num(x.consumers) }, { h: 'Delivered', f: (x) => num(x.delivered) }, { h: 'Pending', f: (x) => num(x.pending) }, { h: 'Billed (Rs)', f: (x) => num(x.billed) }, { h: 'Recovered (Rs)', f: (x) => num(x.paid) }, { h: 'Balance (Rs)', f: (x) => num(x.balance) }], ZS.items, { click: 'zsRow', empty: 'No data', emptyText: 'Upload the consumer file first.' });
}
function zsGo(level, zone, subzone) { ZS.level = level; ZS.zone = level === 'zone' ? '' : (zone || ''); ZS.subzone = subzone || ''; zsLoad(); }
function zsRow(i) { const x = ZS.items[i]; zsDetail(x, ZS.level); if (ZS.level === 'zone') zsGo('subzone', x.name); else if (ZS.level === 'subzone') zsGo('area', ZS.zone, x.name); }
function zsDetail(x, level) {
  const kids = level === 'zone' ? `${x.subzones} sub-zones · ${x.areas} areas` : level === 'subzone' ? `${x.areas} areas` : '';
  $('#zs-det').innerHTML = `<h4 style="margin:0 0 6px">${esc(x.name)} <span class="muted">(${level === 'subzone' ? 'sub-zone' : level})</span></h4>` + [['Total consumers (bills)', num(x.consumers)], ['Bills delivered', num(x.delivered)], ['Bills pending', num(x.pending)], ['Total billed amount', 'Rs ' + num(x.billed)], ['Recovered', 'Rs ' + num(x.paid) + ' (' + num(x.paidCount) + ' paid)'], ['Balance', 'Rs ' + num(x.balance)], kids ? ['Contains', kids] : null].filter(Boolean).map((r) => `<div class="kv"><b>${r[0]}</b><span>${r[1]}</span></div>`).join('');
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
const zsCols = ['Consumers', 'Delivered', 'Pending', 'Billed (Rs)', 'Recovered (Rs)', 'Balance (Rs)'];
const zsVals = (x) => [x.consumers, x.delivered, x.pending, x.billed, x.paid, x.balance];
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
    const tot = tree.reduce((a, z) => a.map((v, i) => v + zsVals(z)[i]), [0, 0, 0, 0, 0, 0]);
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
  p.writeFile({ fileName: 'WASA_Kasur_Zone_Report.pptx' });
}

/* ================= Targets: team / divided / whole sub-zone, duplicate guard ================= */
const _tgRender = RENDER.targets;
RENDER.targets = async (c) => {
  await _tgRender(c); if (!$('#tg-save')) return;
  const row = $('#tg-off').parentNode; const teams = GEO.teams || [];
  row.insertAdjacentHTML('afterbegin', `<select id="tg-mode" class="input"><option value="single">One officer</option><option value="shared">Team - everyone together</option><option value="divided">Team - divide between members</option></select><select id="tg-team" class="input" style="display:none"><option value="">Team...</option>${teams.map((t) => `<option>${esc(t)}</option>`).join('')}</select>`);
  row.insertAdjacentHTML('afterend', `<div class="toolbar"><span class="muted">Or give a whole area (read from the consumer data, no Excel needed):</span><select id="tg-gz" class="input"><option value="">Zone...</option>${GEO.zones.map((z) => `<option>${esc(z)}</option>`).join('')}</select><select id="tg-gs" class="input"><option value="">Sub-zone...</option></select><select id="tg-ga" class="input"><option value="">Area...</option></select></div>`);
  $('#tg-mode').onchange = () => { const one = $('#tg-mode').value === 'single'; $('#tg-off').style.display = one ? '' : 'none'; $('#tg-team').style.display = one ? 'none' : ''; };
  $('#tg-gz').onchange = () => { const z = $('#tg-gz').value; $('#tg-gs').innerHTML = '<option value="">Sub-zone...</option>' + [...new Set(GEO.subzones.filter((s) => !z || s.zone === z).map((s) => s.subzone))].sort().map((s) => `<option>${esc(s)}</option>`).join(''); $('#tg-ga').innerHTML = '<option value="">Area...</option>'; };
  $('#tg-gs').onchange = () => { const z = $('#tg-gz').value; const sz = $('#tg-gs').value; $('#tg-ga').innerHTML = '<option value="">Area...</option>' + [...new Set(GEO.areas.filter((a) => (!z || a.zone === z) && (!sz || a.subzone === sz)).map((a) => a.area))].sort().map((a) => `<option>${esc(a)}</option>`).join(''); };
  $('#tg-save').onclick = () => tgSave2('ask');
};
async function tgSave2(how) {
  const mode = $('#tg-mode').value; const officerId = $('#tg-off').value; const team = $('#tg-team').value;
  if (mode === 'single' && !officerId) return toast('Choose an officer', 'warning'); if (mode !== 'single' && !team) return toast('Choose a team', 'warning');
  const u = TG.officers.find((x) => x.id === officerId) || {};
  const body = { mode, officerId, team, name: $('#tg-name').value.trim() || undefined, forms: [...MS.nf.sel], consumerNos: TG.nos, startDate: $('#tg-s').value || undefined, endDate: $('#tg-e').value || undefined, targetCount: Number($('#tg-n').value) || 0, targetAmount: Number($('#tg-a').value) || 0,
    zone: $('#tg-gz').value || u.zoneText, subzone: $('#tg-gs').value || u.subzoneText, area: $('#tg-ga').value || undefined, onDuplicate: how };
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
  const vis = ((await api.get('/api/settings/officer_visibility').catch(() => ({}))).value) || {}; $('#pv-rec').checked = vis.showOthersReceipts === true; $('#pv-vis').checked = vis.showOthersVisitMedia === true;
  $('#pm-save').onclick = () => guard(async () => {
    const out = { management: {}, officer: {} }; c.querySelectorAll('[data-g]').forEach((e) => { if (!e.checked) out[e.dataset.g][e.dataset.k] = false; });
    await api.put('/api/settings/permissions', { value: out }); await api.put('/api/settings/officer_visibility', { value: { showOthersReceipts: $('#pv-rec').checked, showOthersVisitMedia: $('#pv-vis').checked } }); return true;
  }, 'Saved');
};
const _buildNav5 = buildNav;
buildNav = function () {
  _buildNav5(); if (me.role === 'admin') return;
  loadPerms().then((p) => { const M = (p && p.management) || {}; const hide = { consumers: ['consumers'], activities: ['activities', 'delivery'], consumermap: ['consumermap'], livemap: ['livemap'], targets: ['targets'], zones: ['zones'] };
    Object.keys(hide).forEach((k) => { if (M[k] === false) hide[k].forEach((s) => { const b = document.querySelector(`.sb-link[data-sec="${s}"]`); if (b) b.style.display = 'none'; }); }); });
};
