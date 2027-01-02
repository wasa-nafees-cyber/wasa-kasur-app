/* admin2.js - final-phase pages. Loaded after admin.js; replaces some RENDER.* pages and adds new ones. */
'use strict';

/* ---------- shared helpers ---------- */
const MS = {}; // multi-select state, by id
function msHtml(id, label, opts, onChange) {
  MS[id] = { label, opts, sel: new Set(), onChange };
  return `<details class="msel" id="ms-${id}"><summary id="ms-${id}-t">${esc(label)}</summary><div class="msel-box" id="ms-${id}-b"></div></details>`;
}
function msPaint(id) {
  const m = MS[id]; const b = $('#ms-' + id + '-b'); if (!m || !b) return;
  b.innerHTML = (m.opts.length > 10 ? `<input class="input" style="margin-bottom:6px" placeholder="Search..." oninput="msSearch('${id}',this.value)">` : '')
    + (m.opts.length > 1 ? `<a href="#" onclick="msAll('${id}');return false" style="display:inline-block;padding:2px 6px;font-size:.8rem;margin-right:10px">Select all</a>` : '') + (m.sel.size ? `<a href="#" onclick="msClear('${id}');return false" style="display:inline-block;padding:2px 6px;font-size:.8rem">Clear selection</a>` : '')
    + m.opts.map((o, i) => `<label data-t="${esc(String(o.t).toLowerCase())}"><input type="checkbox" ${m.sel.has(o.v) ? 'checked' : ''} onchange="msTog('${id}',${i})"> ${esc(o.t)}</label>`).join('') || '<div class="muted" style="padding:6px">No options</div>';
  const t = $('#ms-' + id + '-t'); t.textContent = m.sel.size ? (m.sel.size === 1 ? (m.opts.find((o) => m.sel.has(o.v)) || {}).t || m.label : m.label.replace(/^All /, '') + ': ' + m.sel.size) : m.label;
}
function msSetOpts(id, opts) { const m = MS[id]; m.opts = opts; [...m.sel].forEach((v) => { if (!opts.some((o) => o.v === v)) m.sel.delete(v); }); msPaint(id); }
function msAll(id) { const m = MS[id]; m.opts.forEach((o) => m.sel.add(o.v)); msPaint(id); m.onChange && m.onChange(id); }
function msTog(id, i) { const m = MS[id]; const v = m.opts[i].v; if (m.sel.has(v)) m.sel.delete(v); else m.sel.add(v); msPaint(id); m.onChange && m.onChange(id); }
function msClear(id) { MS[id].sel.clear(); msPaint(id); MS[id].onChange && MS[id].onChange(id); }
function msSearch(id, q) { document.querySelectorAll('#ms-' + id + '-b label').forEach((l) => { l.style.display = l.dataset.t.includes(q.toLowerCase()) ? '' : 'none'; }); }
const msVal = (id) => (MS[id] ? [...MS[id].sel].join(',') : '');
document.addEventListener('click', (e) => { document.querySelectorAll('details.msel[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; }); document.querySelectorAll('.amenu.open').forEach((d) => { if (!d.contains(e.target)) d.classList.remove('open'); }); });
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const GEO = { zones: [], subzones: [], areas: [], teams: [] };
async function loadGeo() { try { Object.assign(GEO, await api.get('/api/geo-options')); } catch (_) { /* keep empty */ } }
const toOpts = (arr) => arr.map((x) => ({ v: x, t: x }));
/* small dropdown menu: items = [[label, onclickJs]] */
function amenu(label, items) { return `<span class="amenu" onclick="event.stopPropagation()"><button class="btn btn-outline btn-sm" onclick="this.parentNode.classList.toggle('open')">${label} ▾</button><div class="amenu-box">${items.map((i) => `<a href="#" onclick="this.closest('.amenu').classList.remove('open');${i[1]};return false">${i[0]}</a>`).join('')}</div></span>`; }
/* fetch every page of a list endpoint (for "download filtered / all") */
async function fetchEvery(path, params, cap, pageSize, mode) {
  let out = []; let cursor = ''; let off = 0;
  for (let i = 0; i < Math.ceil(cap / pageSize); i++) {
    const r = await api.get(path, Object.assign({}, params, mode === 'cursor' ? { limit: pageSize, cursor } : { limit: pageSize, offset: off }));
    out = out.concat(r.items); if (mode === 'cursor') { cursor = r.nextCursor; if (!cursor) break; } else { off += pageSize; if (r.items.length < pageSize) break; }
  }
  return out;
}
const fmtUS = (ms) => new Date(ms).toLocaleString('en-US');

/* ---------- Boundaries (drawn in Settings > Advanced; shown on every map; point-in-polygon) ---------- */
const BND = { list: null };
async function loadBoundaries() { if (BND.list) return BND.list; try { const r = await api.get('/api/settings/boundaries'); BND.list = (r.value && r.value.items) || []; } catch (_) { BND.list = []; } return BND.list; }
function inPoly(lat, lng, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [yi, xi] = ring[i]; const [yj, xj] = ring[j]; if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c; } return c; }
function boundaryOf(lat, lng) { const r = { zone: '', subzone: '', area: '' }; (BND.list || []).forEach((b) => { if (inPoly(lat, lng, b.ring)) { if (b.kind === 'subzone') r.subzone = b.name; else if (b.kind === 'area') r.area = b.name; else r.zone = b.name; } }); return r; }
function ringCentroid(r) { let x = 0; let y = 0; r.forEach((p) => { x += p[0]; y += p[1]; }); return [x / r.length, y / r.length]; }
const bFill = (b) => b.fill || b.color || '#2563EB';
function drawBoundaries(map) {
  const g = L.layerGroup(); const labels = [];
  (BND.list || []).forEach((b) => {
    L.polygon(b.ring, { pane: 'bndPane', color: b.color || '#2563EB', weight: b.weight || 3, opacity: 0.95, fillColor: bFill(b), fillOpacity: b.fillOpacity != null ? b.fillOpacity : (b.kind === 'subzone' ? 0.16 : 0.08) }).addTo(g).on('click', () => { if (window.zoneOpen) window.zoneOpen(b); });
    const m = L.marker(ringCentroid(b.ring), { interactive: false, icon: L.divIcon({ className: 'bnd-lbl', html: `<span>${esc(b.name)}</span>`, iconSize: [0, 0] }) }).addTo(g); labels.push(m);
  });
  /* label size follows the size of its own boundary on screen: it shrinks while zooming out and is hidden when it would not fit inside */
  const fit = () => { labels.forEach((m, i) => { const el = m.getElement(); if (!el) return; const b = (BND.list || [])[i]; const bb = L.latLngBounds(b.ring); const w = Math.abs(map.latLngToLayerPoint([bb.getCenter().lat, bb.getEast()]).x - map.latLngToLayerPoint([bb.getCenter().lat, bb.getWest()]).x);
    const px = Math.min(18, (w * 0.8) / Math.max(4, String(b.name).length * 0.62)); el.style.fontSize = px.toFixed(1) + 'px'; el.style.display = px < 6 ? 'none' : ''; }); };
  map.on('zoomend', fit); g.on('add', () => setTimeout(fit, 0)); setTimeout(fit, 50);
  return g;
}
/* every admin map: street / satellite (zoom up to 21), Boundaries Show/Hide, dots that shrink when zooming out */
const BNDSHOW = { on: (() => { try { return localStorage.getItem('wasaBnd') !== '0'; } catch (_) { return true; } })() };
function bndRefresh(m) { if (!m || !m._ok) return; if (m._bnd) { m.removeLayer(m._bnd); m._bnd = null; } if (BNDSHOW.on && !m._noBnd) { m._bnd = drawBoundaries(m).addTo(m); } if (m._bndBtn) m._bndBtn.textContent = 'Boundaries: ' + (BNDSHOW.on ? 'Show' : 'Hide'); }
newMap = function (id, c, opts) {
  opts = opts || {};
  const m = L.map(id, { maxZoom: 21 }).setView(c || [31.12, 74.45], 12); m.createPane('bndPane').style.zIndex = 350; m._ok = true; m._noBnd = !!opts.noBnd; m._dots = [];
  const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 21, maxNativeZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 18, attribution: 'Esri' });
  const lc = L.control.layers({ Street: street, Satellite: sat }, {}, { position: 'topleft' }).addTo(m); if (window.WasaGMap) WasaGMap.enhance(m, street, lc);
  if (!opts.noBnd) {
    const C = L.control({ position: 'topright' });
    C.onAdd = () => { const b = L.DomUtil.create('button', 'btn btn-outline btn-sm'); b.style.background = 'var(--card)'; b.textContent = 'Boundaries: ' + (BNDSHOW.on ? 'Show' : 'Hide'); L.DomEvent.disableClickPropagation(b); b.onclick = () => { BNDSHOW.on = !BNDSHOW.on; try { localStorage.setItem('wasaBnd', BNDSHOW.on ? '1' : '0'); } catch (_) { /* ignore */ } leaflets.forEach(bndRefresh); }; m._bndBtn = b; return b; };
    C.addTo(m);
  }
  m.on('zoomend', () => dotsResize(m));
  loadBoundaries().then(() => bndRefresh(m));
  leaflets.push(m); return m;
};
const dotR = (z) => Math.max(2, Math.min(9, (z - 10) * 1.15 + 2.5));
function dotsResize(m) { const r = dotR(m.getZoom()); (m._dots || []).forEach((d) => d.setRadius(r)); }
/* a small clickable dot whose size follows the zoom level */
function scaledDot(map, lat, lng, color, group) {
  const d = L.circleMarker([lat, lng], { radius: dotR(map.getZoom()), color: '#fff', weight: 1.5, fillColor: color, fillOpacity: 0.95 }).addTo(group || map);
  (map._dots = map._dots || []).push(d); return d;
}

/* ---------- Dashboard: only the field activity section ---------- */
RENDER.dashboard = async (c) => { await dashActivity(c); };

/* ---------- Consumers ---------- */
Object.assign(CN, { filters: [], limit: 50 });
RENDER.consumers = async (c) => {
  const [meta, cols] = await Promise.all([api.get('/api/consumers/meta'), api.get('/api/consumers/columns')]);
  CN.cols = cols.columns || [];
  try { CN.show = JSON.parse(localStorage.getItem('wasaCnCols') || 'null'); } catch (_) { CN.show = null; }
  if (!Array.isArray(CN.show) || !CN.show.every((x) => CN.cols.includes(x))) CN.show = CN.cols.slice(0, 6);
  c.innerHTML = `${roBanner()}<div class="card"><div class="toolbar"><select id="cn-col" class="input" title="Search only this column"><option value="">🔍 All columns</option>${CN.cols.map((x) => `<option ${CN.col === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><input id="cn-q" class="input grow" placeholder="Type to search" value="${esc(CN.q)}" autocomplete="off">
    ${amenu('Action', [['Columns…', 'cnAction()'], ['Filters…', 'cnFilters()'], ['Rows per page…', 'cnRows()'], ['Download filtered', 'cnExport(false)'], ['Download all', 'cnExport(true)'], ['Show counts', 'cnInfo()']])}
    ${can('consumers', 'create') ? '<button class="btn btn-success btn-sm" onclick="cnEdit()"><i class="fa-solid fa-plus"></i> Create</button>' : ''}<span class="muted" id="cn-info">${num(meta.count)} consumers</span>${isAdmin() ? '<button class="btn btn-outline btn-xs" onclick="cnDeleteAll()">Delete all…</button>' : ''}</div>
    <div id="cn-fchips" class="muted"></div><div id="cn-body"></div><div class="pager" id="cn-pager"></div></div>`;
  const go = () => { CN.q = $('#cn-q').value.trim(); CN.col = $('#cn-col').value; CN.off = 0; cnLoad(); };
  $('#cn-q').addEventListener('input', debounce(go, 250)); $('#cn-col').addEventListener('change', go);
  await cnLoad();
};
function cnParams() { const p = { q: CN.q, col: CN.col }; const f = CN.filters.filter((x) => x.column && x.value !== ''); if (f.length) p.filters = JSON.stringify(f.map((x) => ({ column: x.column, value: x.value }))); return p; }
let cnSeq2 = 0;
cnLoad = async function () {
  const body = $('#cn-body'); if (!body) return; const my = ++cnSeq2;
  if (!body.firstChild) body.innerHTML = '<div class="loading"><i class="fa-solid fa-spinner fa-spin"></i> Loading...</div>';
  $('#cn-fchips').innerHTML = CN.filters.filter((x) => x.column && x.value !== '').map((x) => `<span class="badge b-info">${esc(x.column)}: ${esc(x.value)}</span>`).join(' ');
  try {
    let r;
    if (CN.limit === 'all') { const items = await fetchEvery('/api/consumers', cnParams(), 10000, 1000); r = { items, total: items.length }; } else r = await api.get('/api/consumers', Object.assign(cnParams(), { limit: CN.limit, offset: CN.off, count: 1 }));
    if (my !== cnSeq2) return;
    CN.rows = r.items; CN.total = r.total != null ? r.total : r.items.length;
    const shown = CN.show.length ? CN.show : CN.cols.slice(0, 6);
    body.innerHTML = table([{ h: 'No', f: (x) => `<b>${esc(x.consumerNo)}</b>` }].concat(shown.filter((x) => !/^consumer\s*(no|number)/i.test(x)).map((cname) => ({ h: cname, f: (x) => esc(x.data[cname] ?? '') }))).concat([{ h: 'Location', f: (x) => (x.lat != null ? badge('mapped', 'ok') : badge('none', 'gray')) }]), CN.rows, { click: 'cnOpen', empty: 'No consumers found', emptyText: 'Try a different search or clear the filters.' });
    const lim = CN.limit === 'all' ? CN.total : CN.limit; const from = CN.total ? CN.off + 1 : 0; const to = Math.min(CN.off + lim, CN.total);
    $('#cn-info').textContent = `${from} to ${to} of ${num(CN.total)}`;
    $('#cn-pager').innerHTML = CN.limit === 'all' ? `<span>${num(CN.rows.length)} shown${CN.total >= 10000 ? ' (screen limit 10,000 - use Download for everything)' : ''}</span>` : `<span>${from}-${to} of ${num(CN.total)}</span><button class="btn btn-outline btn-xs" ${CN.off ? '' : 'disabled'} onclick="CN.off=Math.max(0,CN.off-CN.limit);cnLoad()">Prev</button><button class="btn btn-outline btn-xs" ${to < CN.total ? '' : 'disabled'} onclick="CN.off+=CN.limit;cnLoad()">Next</button>`;
  } catch (e) { if (my === cnSeq2) body.innerHTML = emptyBox('⚠️', 'Could not load consumers', errMsg(e)); }
};
function cnInfo() { toast(`${CN.off + 1} to ${Math.min(CN.off + (CN.limit === 'all' ? CN.total : CN.limit), CN.total)} of ${num(CN.total)}`, 'info'); }
function cnRows() {
  modal('Rows per page', `<select id="cr-n" class="input">${[50, 100, 500, 1000, 'all'].map((n) => `<option value="${n}" ${String(CN.limit) === String(n) ? 'selected' : ''}>${n === 'all' ? 'All rows' : n + ' rows'}</option>`).join('')}</select>`, [{ label: 'Cancel' }, { label: 'Apply', cls: 'btn-primary', onClick: (bg) => { const v = $('#cr-n', bg).value; CN.limit = v === 'all' ? 'all' : Number(v); CN.off = 0; cnLoad(); } }]);
}
function cnFilters() {
  const rows = CN.filters.length ? CN.filters.map((x) => ({ ...x })) : [{ column: '', value: '' }];
  const paint = (bg) => { $('.modal-bd', bg).innerHTML = `<p class="muted">Show only consumers that match ALL of these. Any column can be used (for example Zone, Area, Property Number).</p>` + rows.map((r, i) => `<div class="toolbar"><select class="input" data-i="${i}" data-w="column"><option value="">Column...</option>${CN.cols.map((c) => `<option ${r.column === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><input class="input grow" placeholder="contains..." data-i="${i}" data-w="value" value="${esc(r.value)}"><button class="btn btn-outline btn-xs" data-del="${i}">✕</button></div>`).join('') + '<button class="btn btn-outline btn-sm" data-add>+ Add filter</button>';
    bg.querySelectorAll('[data-w]').forEach((e) => e.addEventListener('input', () => { rows[Number(e.dataset.i)][e.dataset.w] = e.value; }));
    bg.querySelectorAll('[data-del]').forEach((e) => e.addEventListener('click', () => { rows.splice(Number(e.dataset.del), 1); if (!rows.length) rows.push({ column: '', value: '' }); paint(bg); }));
    $('[data-add]', bg).onclick = () => { if (rows.length < 8) rows.push({ column: '', value: '' }); paint(bg); }; };
  const bg = modal('Filters', '', [{ label: 'Clear all', onClick: () => { CN.filters = []; CN.off = 0; cnLoad(); } }, { label: 'Cancel' }, { label: 'Apply', cls: 'btn-primary', onClick: () => { CN.filters = rows.filter((r) => r.column && r.value !== ''); CN.off = 0; cnLoad(); } }], { wide: true });
  paint(bg);
}
async function cnExport(all) {
  toast('Preparing the download...', 'info');
  const items = await guard(() => fetchEvery('/api/consumers', all ? {} : cnParams(), 100000, 1000)); if (!items) return;
  toXlsx(all ? 'consumers_all' : 'consumers_filtered', items.map((x) => Object.assign({}, x.data, { Latitude: x.lat, Longitude: x.lng })), 'Consumers');
}

/* ---------- Field Activity ---------- */
Object.assign(AC, { cols: null });
function acThumb(a) {
  const im = (a.files || []).filter((f) => !f.contentType || /^image/.test(f.contentType)); const other = (a.files || []).length - im.length; if (!im.length) return other ? '🎞️' : '';
  const ids = im.map((f) => f.id); setTimeout(() => document.querySelectorAll('.th[data-fid]:not([data-done])').forEach(async (e) => { e.dataset.done = '1'; try { e.style.backgroundImage = `url(${await api.fileUrl(e.dataset.fid)})`; } catch (_) { e.textContent = '!'; } }), 0);
  return `<div class="th" data-fid="${esc(ids[0])}" title="Click to enlarge" onclick='event.stopPropagation();lbOpen(${JSON.stringify(ids)},0)' style="width:46px;height:36px;border-radius:6px;border:1px solid var(--g200);background:var(--g100) center/cover no-repeat;cursor:zoom-in;position:relative">${ids.length > 1 ? `<span style="position:absolute;right:0;bottom:0;background:rgba(15,23,42,.75);color:#fff;font-size:.6rem;padding:0 4px;border-radius:5px 0 6px 0">+${ids.length - 1}</span>` : ''}</div>`;
}
const AC_COLS = [['time', 'Time'], ['form', 'Form'], ['consumer', 'Consumer'], ['officer', 'Officer'], ['zone', 'Zone'], ['subzone', 'Sub-zone'], ['area', 'Area'], ['gali', 'Gali'], ['amount', 'Amount'], ['status', 'Status'], ['gps', 'GPS'], ['photo', 'Photo']];
RENDER.activities = async (c) => {
  const [f, o, ui, adv] = await Promise.all([api.get('/api/form-sections'), api.get('/api/users', { role: 'officer' }), api.get('/api/settings/fa_ui').catch(() => ({})), isAdmin() ? api.get('/api/settings/advanced').catch(() => ({})) : Promise.resolve({}), loadGeo(), loadBoundaries()]);
  AC.forms = f.items; AC.off = o.items;
  AC.ui = Object.assign({ kpis: { activities: true, billed: true, recovered: true, balance: true } }, (ui && ui.value) || {}); AC.canEdit = isAdmin() && !!(adv && adv.value && adv.value.allowDataEdit);
  try { AC.cols = JSON.parse(localStorage.getItem('wasaAcCols') || 'null'); } catch (_) { AC.cols = null; }
  if (!Array.isArray(AC.cols)) AC.cols = ['time', 'form', 'consumer', 'officer', 'zone', 'amount', 'photo', 'status', 'gps'];
  const refresh = debounce(() => acLoad(false), 120);
  c.innerHTML = `${roBanner()}<div class="card"><div class="toolbar">
    ${msHtml('form', 'All forms', AC.forms.map((x) => ({ v: x.key, t: x.name })), refresh)}${msHtml('zone', 'All zones', toOpts(GEO.zones), () => { acSubOpts(); refresh(); })}${msHtml('sub', 'All sub-zones', [], () => { acAreaOpts(); refresh(); })}${msHtml('area', 'All towns', [], refresh)}${msHtml('team', 'All teams', toOpts(GEO.teams || []), refresh)}${msHtml('off', 'All officers', AC.off.map((x) => ({ v: x.id, t: x.name })), refresh)}
    <select id="ac-range" class="input">${RANGE_OPTS}</select><input type="date" id="ac-from" class="input" style="display:none"><input type="date" id="ac-to" class="input" style="display:none">
    <button class="btn btn-outline btn-sm" id="ac-go" title="Reload (picks up newly arrived entries)"><i class="fa-solid fa-rotate"></i></button>${amenu('Action', [['Columns…', 'acColumns()'], ['Re-match zones from consumer file', 'acRematch()'], ['Download shown (filtered)', 'acDownload(false)'], ['Download all', 'acDownload(true)']].concat(isAdmin() ? [['Delete entries…', 'acBulkDelete()']] : []))}</div>
    <div id="ac-kpis" class="grid" style="margin-bottom:12px"></div>
    <div class="toolbar"><div class="settabs" style="margin:0"><button id="ac-v-data" class="on" onclick="acView('data')">Activity</button><button id="ac-v-map" onclick="acView('map')">Map</button></div>
      <input id="ac-q" class="input grow" placeholder="Search consumer no, officer or any field"><span class="muted" id="ac-count"></span></div>
    <div class="split-pane"><div><div id="ac-body"></div><div class="pager"><button class="btn btn-outline btn-xs" id="ac-more" style="display:none" onclick="acLoad(true)">Load more</button></div></div><div class="card" id="ac-detail" style="margin:0"><h4 style="margin:0 0 6px">Details</h4><div class="muted">Select an entry to see its details, photos and location.</div></div></div></div>`;
  ['form', 'zone', 'sub', 'area', 'team', 'off'].forEach(msPaint); acSubOpts();
  $('#ac-range').onchange = () => { const cu = $('#ac-range').value === 'custom'; $('#ac-from').style.display = $('#ac-to').style.display = cu ? '' : 'none'; refresh(); };
  ['#ac-from', '#ac-to'].forEach((s) => $(s).addEventListener('change', refresh));
  $('#ac-q').addEventListener('input', debounce(() => acLoad(false), 250)); $('#ac-go').onclick = () => acLoad(false);
  await acLoad(false);
};
function acSubOpts() { const z = MS.zone.sel; msSetOpts('sub', toOpts([...new Set(GEO.subzones.filter((s) => !z.size || z.has(s.zone)).map((s) => s.subzone))].sort())); acAreaOpts(); }
function acAreaOpts() { const z = MS.zone.sel; const sz = MS.sub.sel; msSetOpts('area', toOpts([...new Set(GEO.areas.filter((a) => (!z.size || z.has(a.zone)) && (!sz.size || sz.has(a.subzone))).map((a) => a.area).filter(Boolean))].sort())); }
acParams = function () {
  return Object.assign({ section: msVal('form'), zone: msVal('zone'), subzone: msVal('sub'), area: msVal('area'), team: msVal('team'), officers: msVal('off') }, rangeFor($('#ac-range').value, $('#ac-from').value, $('#ac-to').value));
};
acKpis = async function () {
  if (!$('#ac-kpis')) return;
  const sel = MS.form.sel.size ? AC.forms.filter((x) => MS.form.sel.has(x.key)) : AC.forms;
  const hasDel = sel.some((x) => x.moneyLink === 'delivery'); const hasRec = sel.some((x) => x.moneyLink === 'recovery');
  const k = await api.get('/api/activities/kpis', acParams()); if (!$('#ac-kpis')) return;
  const K = AC.ui.kpis; const box = (id, l, v, sub) => (K[id] === false ? '' : `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="muted" style="font-size:.72rem">${sub || ''}</div></div>`);
  $('#ac-kpis').innerHTML = box('activities', 'Activities', num(k.activities)) + (hasDel ? box('billed', 'Billed amount', rs(k.billed), num(k.matchedConsumers) + ' consumers matched') : '') + ((hasDel || hasRec) ? box('recovered', 'Recovered amount', rs(k.recovered)) : '') + (hasDel ? box('balance', 'Balance', rs(k.balance)) : '');
};
acPaint = function () {
  if (!$('#ac-body')) return;
  $('#ac-count').textContent = num(AC.rows.length) + ' loaded'; $('#ac-more').style.display = AC.cursor ? '' : 'none';
  if (AC.view === 'map') {
    $('#ac-body').innerHTML = '<div id="ac-map" class="map" style="height:520px"></div>'; AC.map = newMap('ac-map'); acMapLoad(); return;
  }
  const defs = { time: { h: 'Time', f: (a) => esc(fmt(a.createdAt)) }, form: { h: 'Form', f: (a) => esc(a.sectionName) }, consumer: { h: 'Consumer', f: (a) => esc(a.consumerFull || a.consumerNo || '') }, officer: { h: 'Officer', f: (a) => esc(a.officerName) + (a.source === 'bank' ? ' <span class="chip" style="font-size:.65rem">Uploaded by admin</span>' : '') }, zone: { h: 'Zone', f: (a) => esc(a.zone || '') }, subzone: { h: 'Sub-zone', f: (a) => esc(a.subzone || '') }, area: { h: 'Area', f: (a) => esc(a.area || '') }, gali: { h: 'Gali', f: (a) => esc(a.gali || '') }, amount: { h: 'Amount', f: (a) => (a.amount ? num(a.amount) : '') }, status: { h: 'Status', f: (a) => badge(a.status, 'info') }, gps: { h: 'GPS', f: (a) => (a.gps ? '📍' : '') }, photo: { h: 'Photo', f: (a) => acThumb(a) } };
  $('#ac-body').innerHTML = table(AC.cols.map((k) => defs[k]).filter(Boolean), AC.rows, { click: 'acOpen', empty: 'No entries found', emptyText: 'Change the filters or the time range.' });
};
function acColumns() {
  const on = new Set(AC.cols);
  modal('Columns', AC_COLS.map(([k, t]) => `<label style="display:block;padding:4px 0"><input type="checkbox" value="${k}" ${on.has(k) ? 'checked' : ''}> ${t}</label>`).join(''), [{ label: 'Cancel' }, { label: 'Apply', cls: 'btn-primary', onClick: (bg) => { AC.cols = [...bg.querySelectorAll('input:checked')].map((x) => x.value); try { localStorage.setItem('wasaAcCols', JSON.stringify(AC.cols)); } catch (_) { /* ignore */ } acPaint(); } }]);
}
/* download uses the same columns the bulk-upload (Field entries) expects */
acRowOut = function (a) {
  return Object.assign({ Time: fmtUS(a.createdAt), Officer: a.officerName, 'Entered via': a.source === 'bank' ? 'Uploaded by admin (bank list)' : 'Officer app', Phone: a.officerPhone, Type: a.sectionName, Status: a.status, Amount: a.amount, Latitude: a.gps && a.gps.lat, Longitude: a.gps && a.gps.lng, 'Accuracy(m)': a.gps && a.gps.accuracy,
    'Map Link': a.gps ? `https://www.google.com/maps?q=${a.gps.lat},${a.gps.lng}` : '', PhotoURL: a.values && a.values['Photo URL'] || '', 'Consumer No': a.consumerFull || a.consumerNo || '', Zone: a.zone || '', 'Sub-zone': a.subzone || '', Area: a.area || '', 'Gali No': a.gali || '' }, a.values);
};
async function acDownload(all) {
  toast('Preparing the download...', 'info');
  const rows = await guard(() => fetchEvery('/api/activities', all ? {} : (({ section, zone, subzone, team, officers, from, to }) => ({ section, zone, subzone, team, officers, from, to, q: $('#ac-q').value.trim() }))(acParams()), 100000, 500, 'cursor')); if (!rows) return;
  toXlsx(all ? 'activities_all' : 'activities_filtered', rows.map(acRowOut), 'Activities');
}

/* Field Activity map shows ALL entries of the current filters that have a location (not only the loaded table page) */
async function acMapLoad() {
  const p = acParams(); const q = $('#ac-q').value.trim();
  const r = await guard(() => api.get('/api/map/entries', Object.assign({}, p, { q, limit: 5000 }))); if (!r || !$('#ac-map')) return;
  AC.mapRows = r.items; const g = L.layerGroup().addTo(AC.map); const pts = [];
  await formColors();
  r.items.forEach((x) => { const fi = AC.forms.findIndex((f) => f.key === x.sectionKey); const d = scaledDot(AC.map, x.lat, x.lng, colorOfForm(x.sectionKey, fi < 0 ? 0 : fi), g); d.on('click', () => acMapOpen(x)); pts.push([x.lat, x.lng]); });
  $('#ac-count').textContent = num(r.items.length) + ' with location on map';
  if (pts.length) AC.map.fitBounds(pts, { padding: [30, 30], maxZoom: 17 }); else $('#ac-map').insertAdjacentHTML('afterbegin', '<div class="muted" style="position:absolute;z-index:500;padding:8px;background:var(--card)">No entries with a location for these filters</div>');
}
function acMapOpen(x) {
  const bz = boundaryOf(x.lat, x.lng);
  $('#ac-detail').innerHTML = '<h4 style="margin:0 0 6px">Details</h4>' + [['Consumer', x.consumerNo], ['Name', x.name], ['Form', x.sectionName], ['Officer', x.officerName], ['Time', fmt(x.at)], ['Amount', x.amount || '-'], ['Zone / Sub-zone / Area', [x.zone, x.subzone, x.area].filter(Boolean).join(' / ') || '-'], ['Boundary', [bz.zone, bz.subzone].filter(Boolean).join(' / ') || '-'], ['Gali', x.gali || '-']].map((r) => `<div class="kv"><b>${r[0]}</b><span>${esc(r[1] == null ? '-' : r[1])}</span></div>`).join('') + '<div class="muted" style="margin-top:6px">Open the Activity tab and click the row for photos.</div>';
}
