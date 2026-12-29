/* admin3.js - Targets & Progress, Consumer Map, officer routes, boundaries editor, map colours, field-entry import. */
'use strict';

const PALETTE = ['#2563EB', '#16A34A', '#F59E0B', '#DC2626', '#7C3AED', '#0891B2', '#DB2777', '#65A30D', '#EA580C', '#475569'];
const FCOL = { map: null };
async function formColors() {
  if (!FCOL.map) { try { FCOL.map = ((await api.get('/api/settings/activity_colors')).value) || {}; } catch (_) { FCOL.map = {}; } }
  return FCOL.map;
}
const colorOfForm = (key, i) => (FCOL.map && FCOL.map[key]) || PALETTE[i % PALETTE.length];
const hav = (a, b) => { const R = 6371000; const t = (x) => (x * Math.PI) / 180; const dLa = t(b[0] - a[0]); const dLo = t(b[1] - a[1]); const h = Math.sin(dLa / 2) ** 2 + Math.cos(t(a[0])) * Math.cos(t(b[0])) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
function baseLayers(map) {
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Esri' });
  return { Street: osm, Satellite: sat };
}

/* ---------- Targets & Progress ---------- */
const TG = { sets: [], officers: [], forms: [], file: null, nos: [] };
RENDER.targets = async (c) => {
  const [o, f] = await Promise.all([api.get('/api/users', { role: 'officer' }), api.get('/api/form-sections'), loadGeo()]);
  TG.officers = o.items.filter((u) => u.status === 'active'); TG.forms = f.items.filter((x) => !x.deleted); TG.nos = []; TG.file = null;
  const refresh = debounce(tgLoad, 120);
  const mk = isAdmin() || me.role === 'management';
  c.innerHTML = `${roBanner()}<div class="card"><h3>🎯 Targets & Progress</h3>
    <div class="toolbar">${msHtml('tz', 'All zones', toOpts(GEO.zones), () => { tgSubs(); refresh(); })}${msHtml('ts', 'All sub-zones', [], refresh)}${msHtml('ta', 'All areas', toOpts([...new Set(GEO.areas.map((a) => a.area))].sort()), refresh)}${msHtml('tt', 'All teams', toOpts(GEO.teams || []), refresh)}${msHtml('to', 'All officers', TG.officers.map((x) => ({ v: x.id, t: x.name })), refresh)}${msHtml('tf', 'All forms', TG.forms.map((x) => ({ v: x.key, t: x.name })), refresh)}</div>
    ${mk ? `<div class="card" style="margin:10px 0"><h4 style="margin:0 0 8px">Set new target</h4><div class="toolbar"><select id="tg-off" class="input"><option value="">Officer...</option>${TG.officers.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}${x.zoneText ? ' · ' + esc(x.zoneText) : ''}</option>`).join('')}</select>${msHtml('nf', 'Forms (one or more)', TG.forms.map((x) => ({ v: x.key, t: x.name })))}<input type="file" id="tg-file" accept=".xlsx,.xls,.csv" class="input" title="Excel with consumer numbers"><span class="muted" id="tg-file-i"></span></div>
    <div class="toolbar"><input id="tg-name" class="input" placeholder="Target name (optional)"><label class="muted">Start <input type="date" id="tg-s" class="input"></label><label class="muted">End <input type="date" id="tg-e" class="input"></label><input id="tg-n" type="number" min="0" class="input" placeholder="Bills / entries target" style="width:150px"><input id="tg-a" type="number" min="0" class="input" placeholder="Recovery amount (Rs)" style="width:170px"><button class="btn btn-primary btn-sm" id="tg-save">Set new Target</button></div>
    <div class="muted">The Excel only needs the consumer numbers (5 or 10 digits). Zone / sub-zone / area / team of the target are taken from the officer.</div></div>` : ''}
    <div class="split-pane"><div id="tg-list"></div><div class="card" id="tg-det" style="margin:0"><h4 style="margin:0 0 6px">Details</h4><div class="muted">Select a target to see its consumers.</div></div></div></div>`;
  ['tz', 'ts', 'ta', 'tt', 'to', 'tf', 'nf'].forEach((k) => MS[k] && msPaint(k)); tgSubs();
  if (mk) {
    $('#tg-file').onchange = async (e) => { const fl = e.target.files[0]; if (!fl) return; try { const rows = await readSheet(fl); const keys = rows.length ? Object.keys(rows[0]) : []; const k = keys.find((x) => /consumer|account|ref/i.test(x)) || keys[0]; TG.nos = rows.map((r) => String(r[k] || '').replace(/\D/g, '')).filter((x) => x.length >= 5); $('#tg-file-i').textContent = num(TG.nos.length) + ' consumer numbers (column: ' + k + ')'; } catch (er) { toast(errMsg(er), 'error'); } };
    $('#tg-off').onchange = () => { const u = TG.officers.find((x) => x.id === $('#tg-off').value); if (u && !$('#tg-name').value) $('#tg-name').placeholder = 'Target for ' + u.name; };
    $('#tg-save').onclick = tgSave;
  }
  await tgLoad();
};
function tgSubs() { const z = MS.tz.sel; msSetOpts('ts', toOpts([...new Set(GEO.subzones.filter((s) => !z.size || z.has(s.zone)).map((s) => s.subzone))].sort())); }
async function tgSave() {
  const officerId = $('#tg-off').value; if (!officerId) return toast('Choose an officer', 'warning');
  const u = TG.officers.find((x) => x.id === officerId);
  const r = await guard(() => api.post('/api/target-sets', { officerId, name: $('#tg-name').value.trim() || undefined, forms: [...MS.nf.sel], consumerNos: TG.nos, startDate: $('#tg-s').value || undefined, endDate: $('#tg-e').value || undefined, targetCount: Number($('#tg-n').value) || 0, targetAmount: Number($('#tg-a').value) || 0, zone: u.zoneText, subzone: u.subzoneText, team: u.team }), 'Target set');
  if (r) { TG.nos = []; tgLoad(); }
}
async function tgLoad() {
  if (!$('#tg-list')) return;
  const r = await guard(() => api.get('/api/target-sets', { zone: msVal('tz'), subzone: msVal('ts'), area: msVal('ta'), team: msVal('tt'), officers: msVal('to'), forms: msVal('tf') })); if (!r || !$('#tg-list')) return;
  TG.sets = r.items;
  $('#tg-list').innerHTML = table([{ h: 'Target', f: (x) => `<b>${esc(x.name)}</b><br><span class="muted">${esc(x.officerName)}</span>` }, { h: 'Forms', f: (x) => esc(x.forms.map((k) => (TG.forms.find((f) => f.key === k) || {}).name || k).join(', ') || 'All') }, { h: 'Zone / Area', f: (x) => esc([x.zone, x.subzone, x.area].filter(Boolean).join(' / ')) }, { h: 'Bills / Billed', f: (x) => num(x.total) + (x.billed ? '<br><span class="muted">Rs ' + num(x.billed) + '</span>' : '') }, { h: 'Target', f: (x) => num(x.total) + (x.targetAmount ? '<br><span class="muted">Rs ' + num(x.targetAmount) + '</span>' : '') }, { h: 'Done', f: (x) => num(x.done) }, { h: 'Recovered (Rs)', f: (x) => num(x.recoveredAmount) }, { h: 'Progress', f: (x) => `<div class="prog" style="width:110px"><div style="width:${x.progress}%"></div></div> ${x.progress}%` }].concat(isAdmin() ? [{ h: '', f: (x) => `<button class="btn btn-danger btn-xs" onclick="event.stopPropagation();tgDel2('${esc(x.id)}')">Remove</button>` }] : []), TG.sets, { click: 'tgOpen', empty: 'No targets yet', emptyText: 'Choose an officer, forms and (optionally) an Excel of consumer numbers, then press Set new Target.' });
}
async function tgOpen(i) {
  const x = TG.sets[i]; const d = await guard(() => api.get(`/api/target-sets/${x.id}/details`)); if (!d || !$('#tg-det')) return;
  $('#tg-det').innerHTML = `<h4 style="margin:0 0 6px">${esc(x.name)}</h4><div class="muted">${esc(x.officerName)} · ${x.done} of ${x.total} done (${x.progress}%)</div><div class="prog" style="margin:8px 0"><div style="width:${x.progress}%"></div></div>`
    + (d.items.length ? table([{ h: 'Consumer', f: (r) => esc(r.consumerNo) + '<br><span class="muted">' + esc(r.name || '') + '</span>' }, { h: 'Area', f: (r) => esc(r.area || '') }, { h: 'Balance', f: (r) => (r.balance != null ? num(r.balance) : '') }, { h: '', f: (r) => (r.done ? badge('done', 'ok') : badge('pending', 'wait')) }], d.items.slice(0, 300)) : '<div class="muted">No consumer list was uploaded for this target (progress counts the officer\'s own entries).</div>');
}
async function tgDel2(id) { if (!(await confirmBox('Remove this target?'))) return; if (await guard(() => api.del('/api/target-sets/' + id), 'Removed') !== undefined) tgLoad(); }

/* ---------- Consumer Map ---------- */
const CM = { rows: [], map: null, layer: null, bnd: null, colorBy: 'form' };
RENDER.consumermap = async (c) => {
  const [o, f] = await Promise.all([api.get('/api/users', { role: 'officer' }), api.get('/api/form-sections'), loadGeo(), loadBoundaries(), formColors()]);
  CM.forms = f.items.filter((x) => !x.deleted); CM.show = true;
  const refresh = debounce(cmLoad, 150);
  c.innerHTML = `<div class="card"><div class="toolbar">${msHtml('cf', 'All forms', CM.forms.map((x) => ({ v: x.key, t: x.name })), refresh)}${msHtml('cz', 'All zones', toOpts(GEO.zones), () => { cmSubs(); refresh(); })}${msHtml('cs', 'All sub-zones', [], refresh)}${msHtml('ca', 'All areas', toOpts([...new Set(GEO.areas.map((a) => a.area))].sort()), refresh)}${msHtml('co', 'All officers', o.items.map((x) => ({ v: x.id, t: x.name })), refresh)}
    <select id="cm-range" class="input">${RANGE_OPTS}</select><input type="date" id="cm-from" class="input" style="display:none"><input type="date" id="cm-to" class="input" style="display:none">
    <select id="cm-by" class="input" title="Marker colour"><option value="form">Colour by: Form</option><option value="bill">Colour by: Bill status</option></select></div>
    <div class="toolbar"><input id="cm-q" class="input grow" placeholder="Search consumer number, officer..."><span class="muted" id="cm-info"></span></div>
    <div class="split-pane cm-split"><div style="position:relative"><div id="cm-map" class="map" style="height:540px"></div><div class="lg" id="cm-lg"></div></div><div class="card" id="cm-det" style="margin:0"><div class="cmd-wrap"><div class="cmd-head"><h4>Details</h4></div><div class="cmd-body cmd-pad muted" id="cmd-body">Click a marker to see the consumer and the entry.</div></div></div></div></div>`;
  ['cf', 'cz', 'cs', 'ca', 'co'].forEach(msPaint); cmSubs();
  CM.map = newMap('cm-map'); CM.layer = L.layerGroup().addTo(CM.map);
  $('#cm-range').onchange = () => { const cu = $('#cm-range').value === 'custom'; $('#cm-from').style.display = $('#cm-to').style.display = cu ? '' : 'none'; refresh(); };
  ['#cm-from', '#cm-to'].forEach((s) => $(s).addEventListener('change', refresh)); $('#cm-by').onchange = () => { CM.colorBy = $('#cm-by').value; cmPaint(); };
  $('#cm-q').addEventListener('input', debounce(cmLoad, 250));
  await cmLoad();
};
function cmSubs() { const z = MS.cz.sel; msSetOpts('cs', toOpts([...new Set(GEO.subzones.filter((s) => !z.size || z.has(s.zone)).map((s) => s.subzone))].sort())); }
async function cmLoad() {
  if (!$('#cm-map')) return;
  const q = Object.assign({ section: msVal('cf'), zone: msVal('cz'), subzone: msVal('cs'), area: msVal('ca'), officers: msVal('co'), q: $('#cm-q').value.trim(), limit: 5000 }, rangeFor($('#cm-range').value, $('#cm-from').value, $('#cm-to').value));
  const r = await guard(() => api.get('/api/map/entries', q)); if (!r || !$('#cm-map')) return; CM.rows = r.items; cmPaint(true);
}
function cmPaint(fit) {
  if (!CM.map || !$('#cm-map')) return; CM.layer.clearLayers(); const pts = []; const used = new Set();
  const billCol = (x) => (x.paid > 0 || (x.balance != null && x.balance <= 0 && x.billed > 0) ? '#16A34A' : x.balance > 0 ? '#DC2626' : '#94A3B8');
  CM.rows.forEach((x, i) => {
    const fi = CM.forms.findIndex((f) => f.key === x.sectionKey); const col = CM.colorBy === 'bill' ? billCol(x) : colorOfForm(x.sectionKey, fi < 0 ? 0 : fi); used.add(x.sectionKey);
    scaledDot(CM.map, x.lat, x.lng, col, CM.layer).on('click', () => cmOpen(i)).bindPopup(`<b>${esc(x.consumerNo || '')}</b> ${esc(x.name || '')}<br>${esc(x.sectionName)} · ${esc(x.officerName)}<br>${esc(fmt(x.at))}<br><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}">Get Directions</a>`);
    pts.push([x.lat, x.lng]);
  });
  $('#cm-info').textContent = num(CM.rows.length) + ' points on the map';
  $('#cm-lg').innerHTML = CM.colorBy === 'bill' ? '<i style="background:#16A34A"></i>Paid <i style="background:#DC2626;margin-left:8px"></i>Unpaid <i style="background:#94A3B8;margin-left:8px"></i>Unknown' : CM.forms.filter((f) => used.has(f.key)).map((f) => `<div><i style="background:${colorOfForm(f.key, CM.forms.indexOf(f))}"></i>${esc(f.name)}</div>`).join('') || '<span class="muted">No points</span>';
  if (fit && pts.length) CM.map.fitBounds(pts, { padding: [30, 30], maxZoom: 17 });
}
function cmOpen(i) {
  const x = CM.rows[i]; const bz = boundaryOf(x.lat, x.lng);
  $('#cm-det').innerHTML = '<h4 style="margin:0 0 6px">Details</h4>' + [['Consumer', x.consumerNo], ['Name', x.name], ['Form', x.sectionName], ['Officer', x.officerName], ['Time', fmt(x.at)], ['Amount', x.amount || '-'], ['Zone (file)', x.zone || '-'], ['Sub-zone (file)', x.subzone || '-'], ['Area', x.area || '-'], ['Boundary', [bz.zone, bz.subzone].filter(Boolean).join(' / ') || '-'], ['Gali', x.gali || '-'], ['Billed / Paid / Balance', [x.billed, x.paid, x.balance].map((v) => (v == null ? '-' : num(v))).join(' / ')]].map((r) => `<div class="kv"><b>${r[0]}</b><span>${esc(r[1] == null ? '-' : r[1])}</span></div>`).join('') + `<a class="btn btn-primary btn-sm" style="margin-top:8px" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}">Get Directions</a>`;
}

/* ---------- Officer Tracking: route by road, distance, stops ---------- */
const trkOld = RENDER.livemap;
RENDER.livemap = async (c) => {
  let rules = {}; try { rules = ((await api.get('/api/settings/tracking_rules')).value) || {}; } catch (_) { /* defaults */ }
  if (me.role === 'management' && rules.managementView === false) { c.innerHTML = emptyBox('📍', 'Not available', 'Officer tracking is not enabled for your role.'); return; }
  await trkOld(c); await loadBoundaries(); if (rules.history === false) return; // route history: Admin, and Management when the Admin allows Officer Tracking
  const o = await api.get('/api/users', { role: 'officer' }); const today = new Date().toISOString().slice(0, 10);
  c.insertAdjacentHTML('beforeend', `<div class="card" style="margin-top:14px"><h3>Route history</h3><div class="toolbar"><select id="rt-off" class="input">${optList(o.items, 'id', 'name', 'Choose officer')}</select><input type="date" id="rt-day" class="input" value="${today}"><button class="btn btn-primary btn-sm" id="rt-go">Show route</button></div><div class="toolbar" id="rt-quick">${[['Today', 0], ['Yesterday', 1], ['Day before', 2]].map(([t, n]) => `<button type="button" class="btn btn-outline btn-sm" data-back="${n}">${t}</button>`).join('')}</div><div id="rt-info" class="muted" style="margin:6px 0">Choose an officer and a date.</div><div id="rt-map" class="map" style="height:420px"></div><div id="rt-hist"></div><div id="rt-stops"></div><div id="rt-gaps"></div></div>`);
  const map = newMap('rt-map'); const layer = L.layerGroup().addTo(map);
  const live = L.layerGroup().addTo(map); /* every officer with a position, with his picture; click one to see his route */
  const loadLive = async () => { try { const r = await api.get('/api/track/current'); live.clearLayers(); const pts = [];
    (r.items || []).forEach((o) => { if (o.lat == null || (window.RT_ONLY && o.id !== window.RT_ONLY)) return; const col = (o.state === 'online' || o.state === 'background') ? '#16A34A' : o.state === 'idle' ? '#F59E0B' : '#94A3B8'; trkMarker(o, col).addTo(live).bindPopup(`<b>${esc(o.name)}</b><br>${esc((STATE_TXT[o.state] || ['?'])[0])} · last seen ${esc(ago(o.lastSeen))}<br><button class="btn btn-primary btn-xs" style="margin-top:6px" onclick="rtPick('${esc(o.id)}')">Show route</button>`); pts.push([o.lat, o.lng]); });
    if (pts.length && !map._fitted) { map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); map._fitted = true; } } catch (_) { /* the route tool still works without live markers */ } };
  window.rtLoadLive = loadLive; window.rtMapRef = map;
  window.rtPick = (id) => { $('#rt-off').value = id; map.closePopup(); $('#rt-go').click(); };
  loadLive(); addTimer(setInterval(() => { if (!document.hidden) loadLive(); }, 60000));
  document.querySelectorAll('#rt-quick [data-back]').forEach((b) => { b.onclick = () => { const d = new Date(Date.now() - Number(b.dataset.back) * 86400000); $('#rt-day').value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); $('#rt-go').click(); }; });
  $('#rt-go').onclick = async () => {
    const id = $('#rt-off').value; if (!id) return toast('Choose an officer', 'warning');
    const from = dayStart($('#rt-day').value); const h = await guard(() => api.get('/api/track/history', { officerId: id, from, to: from + 86399999 })); if (!h) return;
    $('#rt-hist').innerHTML = ''; layer.clearLayers(); const pts = h.items.filter((p) => !p.accuracy || p.accuracy <= 200); $('#rt-stops').innerHTML = '';
    if (pts.length < 2) { $('#rt-info').textContent = 'Not enough position points on this date.'; return; }
    let dist = 0; for (let i = 1; i < pts.length; i++) dist += hav([pts[i - 1].lat, pts[i - 1].lng], [pts[i].lat, pts[i].lng]);
    const stops = []; let s = 0; for (let i = 1; i <= pts.length; i++) { if (i === pts.length || hav([pts[s].lat, pts[s].lng], [pts[i].lat, pts[i].lng]) > 50) { const mins = (pts[i - 1].at - pts[s].at) / 60000; if (mins >= 3) stops.push({ lat: pts[s].lat, lng: pts[s].lng, from: pts[s].at, mins: Math.round(mins) }); s = i; } }
    const gaps = []; for (let i = 1; i < pts.length; i++) { if (pts[i].at - pts[i - 1].at > 10 * 60000) gaps.push({ off: pts[i - 1], on: pts[i], mins: Math.round((pts[i].at - pts[i - 1].at) / 60000) }); }
    const dr = await rtDraw(pts, layer); const line = dr.line; const road = dr.road; const roadDist = dr.dist;
    L.circleMarker(line[0], { radius: 8, color: '#fff', fillColor: '#16A34A', fillOpacity: 1 }).addTo(layer).bindTooltip('Start ' + new Date(pts[0].at).toLocaleTimeString());
    L.circleMarker(line[line.length - 1], { radius: 8, color: '#fff', fillColor: '#DC2626', fillOpacity: 1 }).addTo(layer).bindTooltip('End ' + new Date(pts[pts.length - 1].at).toLocaleTimeString());
    gaps.forEach((g) => { L.circleMarker([g.off.lat, g.off.lng], { radius: 7, color: '#fff', fillColor: '#64748B', fillOpacity: 1 }).addTo(layer).bindTooltip('Went offline ' + new Date(g.off.at).toLocaleTimeString()); L.circleMarker([g.on.lat, g.on.lng], { radius: 7, color: '#fff', fillColor: '#0EA5E9', fillOpacity: 1 }).addTo(layer).bindTooltip('Came online ' + new Date(g.on.at).toLocaleTimeString()); });
    stops.forEach((st, n) => L.marker([st.lat, st.lng]).addTo(layer).bindPopup(`Stop ${n + 1}: ${st.mins} min from ${new Date(st.from).toLocaleTimeString()}${boundaryOf(st.lat, st.lng).subzone ? '<br>' + esc(boundaryOf(st.lat, st.lng).subzone) : ''}`));
    map.fitBounds(line, { padding: [30, 30] });
    try { if (map._rtLeg) map.removeControl(map._rtLeg); const hasOff = pts.some((p) => p.off); const lg = L.control({ position: 'bottomleft' }); lg.onAdd = () => { const d = L.DomUtil.create('div', 'rt-legend'); d.innerHTML = '<span><i style="background:#1A56DB"></i>Online (blue)</span>' + (hasOff ? '<span><i style="background:#DC2626"></i>Offline - saved on phone, synced later (red)</span>' : ''); return d; }; lg.addTo(map); map._rtLeg = lg; } catch (_) { /* legend is optional */ }
    const t0 = new Date(pts[0].at).toLocaleTimeString(), t1 = new Date(pts[pts.length - 1].at).toLocaleTimeString(); const km = (road ? roadDist : dist) / 1000;
    let cur = null; try { cur = ((await api.get('/api/track/current')).items || []).find((x) => x.id === id); } catch (_) { /* status is optional */ }
    const st = cur ? ((STATE_TXT[cur.state] || ['Unknown'])[0]) : '-'; const isOn = cur && (cur.state === 'online' || cur.state === 'background');
    $('#rt-info').innerHTML = `<div class="rt-panel"><div class="rt-stat"><span>Officer</span><b>${esc(h.officer.name)}</b></div><div class="rt-stat"><span>Status</span><b style="color:${isOn ? '#16A34A' : '#64748B'}">${isOn ? '● ' : '○ '}${esc(st)}</b></div><div class="rt-stat"><span>Last update</span><b>${cur && cur.lastSeen ? esc(ago(cur.lastSeen)) : '-'}</b></div><div class="rt-stat"><span>Distance travelled</span><b>${km.toFixed(1)} km</b></div><div class="rt-stat"><span>Total stops</span><b>${stops.length}</b></div><div class="rt-stat"><span>Tracked</span><b>${t0} - ${t1}</b></div></div>`;
    const ev = []; let prevEnd = pts[0].at;
    stops.forEach((x) => { if (x.from > prevEnd + 60000) ev.push({ at: prevEnd, type: 'move', mins: Math.round((x.from - prevEnd) / 60000) }); ev.push({ at: x.from, type: 'stop', mins: x.mins, lat: x.lat, lng: x.lng }); prevEnd = x.from + x.mins * 60000; });
    if (pts[pts.length - 1].at > prevEnd + 60000) ev.push({ at: prevEnd, type: 'move', mins: Math.round((pts[pts.length - 1].at - prevEnd) / 60000) });
    gaps.forEach((g) => { ev.push({ at: g.off.at, type: 'off', mins: g.mins, lat: g.off.lat, lng: g.off.lng }); ev.push({ at: g.on.at, type: 'on', lat: g.on.lat, lng: g.on.lng }); });
    ev.sort((a, b) => a.at - b.at);
    const lab = { move: ['Moving', '#1A56DB'], stop: ['Stop', '#DC2626'], off: ['Went offline', '#64748B'], on: ['Back online', '#0EA5E9'] };
    const wh = (e) => e.lat == null ? '' : (boundaryOf(e.lat, e.lng).subzone || boundaryOf(e.lat, e.lng).zone || '');
    $('#rt-hist').innerHTML = '<h4 style="margin:12px 0 6px">Route history</h4><div class="rt-tl">' + ev.map((e) => `<div class="rt-ev"><i style="background:${lab[e.type][1]}"></i><div><b>${lab[e.type][0]}${e.mins ? ' (' + e.mins + ' min)' : ''}</b><small>${new Date(e.at).toLocaleTimeString()}${wh(e) ? ' · ' + esc(wh(e)) : ''}</small></div></div>`).join('') + '</div>';
    const where = (p) => boundaryOf(p.lat, p.lng).subzone || boundaryOf(p.lat, p.lng).zone || p.lat.toFixed(5) + ', ' + p.lng.toFixed(5);
    $('#rt-gaps').innerHTML = gaps.length ? '<h4 style="margin:10px 0 4px">Offline periods (no signal for 10+ minutes)</h4>' + table([{ h: 'Went offline', f: (x) => new Date(x.off.at).toLocaleTimeString() + ' - ' + esc(where(x.off)) }, { h: 'Came online', f: (x) => new Date(x.on.at).toLocaleTimeString() + ' - ' + esc(where(x.on)) }, { h: 'Minutes', f: (x) => x.mins }], gaps) : '';
    $('#rt-stops').innerHTML = stops.length ? table([{ h: '#', f: (_, i) => i + 1 }, { h: 'From', f: (x) => new Date(x.from).toLocaleTimeString() }, { h: 'Minutes', f: (x) => x.mins }, { h: 'Where', f: (x) => esc(boundaryOf(x.lat, x.lng).subzone || boundaryOf(x.lat, x.lng).zone || x.lat.toFixed(5) + ', ' + x.lng.toFixed(5)) }], stops) : '';
  };
};

/* ---------- Settings > Advanced: map colours + boundaries editor ---------- */
window.advExtras = async function () {
  await Promise.all([loadBoundaries(), formColors()]);
  const f = (await api.get('/api/form-sections')).items.filter((x) => !x.deleted);
  $('#ad-colors').innerHTML = f.map((x, i) => `<label style="display:flex;gap:10px;align-items:center;margin:4px 0"><input type="color" data-fk="${esc(x.key)}" value="${esc(colorOfForm(x.key, i))}"> ${esc(x.name)}</label>`).join('') || '<div class="muted">No forms yet</div>';
  window.advColorsSave = async () => { const m = {}; document.querySelectorAll('[data-fk]').forEach((e) => { m[e.dataset.fk] = e.value; }); await api.put('/api/settings/activity_colors', { value: m }); FCOL.map = m; };
  $('#ad-bnd').innerHTML = `<div class="card"><h3>Boundaries</h3><p class="muted">Draw each zone or sub-zone on the map: press Draw, click the corners, then Finish. Boundaries show on every map (Show / Hide). A GPS point inside a boundary shows that zone / sub-zone.</p>
    <div class="toolbar"><button class="btn btn-primary btn-sm" onclick="bdDraw('zone')">Draw Zone</button><button class="btn btn-primary btn-sm" onclick="bdDraw('subzone')">Draw Sub-zone</button><button class="btn btn-primary btn-sm" onclick="bdDraw('area')">Draw Area</button><button class="btn btn-success btn-sm" id="bd-fin" style="display:none" onclick="bdFinish()">Finish</button><button class="btn btn-outline btn-sm" id="bd-can" style="display:none" onclick="bdCancel()">Cancel</button><label class="btn btn-outline btn-sm">Import GeoJSON<input type="file" accept=".geojson,.json" style="display:none" onchange="bdImport(this)"></label><span class="grow"></span><button class="btn btn-success btn-sm" onclick="bdSave()">Save boundaries</button></div>
    <div class="split-pane"><div id="bd-map" class="map" style="height:460px"></div><div id="bd-list"></div></div></div>`;
  BD.map = newMap('bd-map', null, { noBnd: true }); BD.layer = L.layerGroup().addTo(BD.map); BD.items = JSON.parse(JSON.stringify(BND.list)); bdPaint(true);
  BD.map.on('click', (e) => { if (!BD.draw) return; BD.draw.push([e.latlng.lat, e.latlng.lng]); bdPreview(); });
};
const bdKind = (k) => (k === 'subzone' ? 'sub-zone' : k === 'area' ? 'area' : 'zone');
const BD = { map: null, layer: null, items: [], draw: null, kind: 'zone', pv: null, sel: null };
function bdPaint(fit) {
  BD.layer.clearLayers(); const all = [];
  BD.items.forEach((b, i) => { const p = L.polygon(b.ring, { color: b.color, weight: BD.sel === i ? 4 : 2, fillOpacity: b.kind === 'subzone' ? 0.15 : 0.07 }).addTo(BD.layer).bindTooltip(esc(b.name), { permanent: true, direction: 'center', className: 'bnd-label' }); p.on('click', () => { if (!BD.draw) { BD.sel = i; bdPaint(); bdVertices(i); } }); all.push(...b.ring); });
  $('#bd-list').innerHTML = BD.items.length ? BD.items.map((b, i) => `<div class="list-item ${BD.sel === i ? 'active' : ''}"><span style="display:inline-block;width:12px;height:12px;background:${esc(b.color)};border-radius:3px;margin-right:6px"></span><b>${esc(b.name)}</b> <span class="muted">${bdKind(b.kind)} · ${b.ring.length} points</span><div class="toolbar" style="margin-top:4px"><button class="btn btn-outline btn-xs" onclick="bdEdit(${i})">Name / colour</button><button class="btn btn-outline btn-xs" onclick="bdSel(${i})">Edit shape</button><button class="btn btn-danger btn-xs" onclick="bdDel(${i})">Delete</button></div></div>`).join('') : '<div class="muted">No boundaries yet.</div>';
  if (fit && all.length) BD.map.fitBounds(all, { padding: [20, 20] });
}
function bdSel(i) { BD.sel = i; bdPaint(); bdVertices(i); }
function bdVertices(i) { /* drag the corner dots to reshape; double-click a dot to remove it */
  const b = BD.items[i]; b.ring.forEach((pt, n) => { const m = L.marker(pt, { draggable: true, icon: L.divIcon({ className: '', html: '<div style="width:12px;height:12px;border-radius:50%;background:#fff;border:3px solid ' + b.color + '"></div>', iconSize: [12, 12] }) }).addTo(BD.layer); m.on('dragend', () => { const q = m.getLatLng(); b.ring[n] = [q.lat, q.lng]; bdPaint(); bdVertices(i); }); m.on('dblclick', () => { if (b.ring.length > 3) { b.ring.splice(n, 1); bdPaint(); bdVertices(i); } }); });
}
function bdDraw(kind) { BD.draw = []; BD.kind = kind; BD.sel = null; $('#bd-fin').style.display = $('#bd-can').style.display = ''; toast('Click the corners on the map, then press Finish', 'info'); bdPaint(); }
function bdPreview() { if (BD.pv) BD.layer.removeLayer(BD.pv); BD.pv = L.polyline(BD.draw.concat(BD.draw.length > 2 ? [BD.draw[0]] : []), { color: '#F59E0B', weight: 3, dashArray: '6' }).addTo(BD.layer); }
function bdCancel() { BD.draw = null; BD.pv = null; $('#bd-fin').style.display = $('#bd-can').style.display = 'none'; bdPaint(); }
function bdFinish() {
  if (!BD.draw || BD.draw.length < 3) return toast('Add at least 3 corners', 'warning');
  const ring = BD.draw; bdCancel();
  const bg = modal('Name this ' + bdKind(BD.kind), `<div class="form-row"><label>Name (same as in the consumer file, e.g. Zone III)</label><input id="bd-n" class="input"></div><div class="form-row"><label>Colour</label><input id="bd-c" type="color" value="${PALETTE[BD.items.length % PALETTE.length]}"></div>`, [{ label: 'Discard' }, { label: 'Add', cls: 'btn-primary', onClick: (m) => { const name = $('#bd-n', m).value.trim(); if (!name) { toast('Enter a name', 'warning'); return false; } BD.items.push({ name, kind: BD.kind, color: $('#bd-c', m).value, ring }); bdPaint(); } }]);
  return bg;
}
function bdEdit(i) { const b = BD.items[i]; modal('Boundary', `<div class="form-row"><label>Name</label><input id="bd-n" class="input" value="${esc(b.name)}"></div><div class="form-row"><label>Colour</label><input id="bd-c" type="color" value="${esc(b.color)}"></div><div class="form-row"><label>Type</label><select id="bd-k" class="input"><option value="zone" ${b.kind === 'zone' ? 'selected' : ''}>Zone</option><option value="subzone" ${b.kind === 'subzone' ? 'selected' : ''}>Sub-zone</option><option value="area" ${b.kind === 'area' ? 'selected' : ''}>Area (town)</option></select></div><div class="form-row"><label>Inside colour</label><input id="bd-f" type="color" value="${esc(b.fill || b.color)}"></div><div class="form-row"><label>Line thickness (1 thin - 8 bold)</label><input id="bd-w" type="number" min="1" max="8" class="input" value="${b.weight || 3}"></div><div class="form-row"><label>Inside strength (0 clear - 100 solid)</label><input id="bd-o" type="number" min="0" max="100" class="input" value="${Math.round((b.fillOpacity != null ? b.fillOpacity : (b.kind === 'subzone' ? 0.16 : 0.08)) * 100)}"></div>`, [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: (m) => { b.name = $('#bd-n', m).value.trim() || b.name; b.color = $('#bd-c', m).value; b.kind = $('#bd-k', m).value; b.fill = $('#bd-f', m).value; b.weight = Math.max(1, Math.min(8, Number($('#bd-w', m).value) || 3)); b.fillOpacity = Math.max(0, Math.min(100, Number($('#bd-o', m).value) || 0)) / 100; bdPaint(); } }]); }
async function bdDel(i) { if (!(await confirmBox('Delete this boundary?'))) return; BD.items.splice(i, 1); BD.sel = null; bdPaint(); }
function bdImport(inp) {
  const fl = inp.files[0]; if (!fl) return;
  fl.text().then((t) => { const g = JSON.parse(t); const feats = g.type === 'FeatureCollection' ? g.features : [g]; let n = 0;
    feats.forEach((ft) => { const geo = ft.geometry || ft; const polys = geo.type === 'Polygon' ? [geo.coordinates] : geo.type === 'MultiPolygon' ? geo.coordinates : []; polys.forEach((p) => { const props = ft.properties || {}; BD.items.push({ name: String(props.name || props.Name || props.NAME || 'Boundary ' + (BD.items.length + 1)), kind: /sub/i.test(String(props.type || props.kind || '')) ? 'subzone' : 'zone', color: PALETTE[BD.items.length % PALETTE.length], ring: p[0].map((q) => [q[1], q[0]]) }); n++; }); });
    bdPaint(true); toast(n + ' boundaries imported (press Save boundaries to keep them)', 'success'); }).catch(() => toast('This file could not be read as GeoJSON', 'error'));
  inp.value = '';
}
async function bdSave() { if (await guard(() => api.put('/api/settings/boundaries', { value: { items: BD.items } }), 'Boundaries saved') !== undefined) { BND.list = JSON.parse(JSON.stringify(BD.items)); } }

/* ---------- Bulk upload: Field entries (same columns as the Field Activity download) ---------- */
startActivityImport = async function () {
  $('#ai-go').disabled = true; $('#ai-res').innerHTML = '';
  const pick = (r, re) => { const k = Object.keys(r).find((x) => re.test(x.trim())); return k ? r[k] : ''; };
  const used = /^(form|section|type|officer|officer\s*name|officer\s*phone|phone|consumer\s*(no|number)\.?|time|date|day|amount|status|latitude|lat|longitude|lng|lon|accuracy.*|map\s*link|photourl|photo\s*url|gali\s*no\.?|zone|sub-?zone|area)$/i;
  const toMs = (v) => { if (v === '' || v == null) return undefined; if (typeof v === 'number') return v; const t = Date.parse(String(v)); return Number.isFinite(t) ? t : 'invalid'; };
  const rows = ACTIMP.rows.map((r) => { const values = {}; Object.keys(r).forEach((k) => { if (!used.test(k.trim()) && r[k] !== '') values[k] = r[k]; });
    const consumerCols = Object.keys(r).filter((k) => /^consumer\s*(no|number)\.?$/i.test(k.trim()) && String(r[k]).trim() !== '');
    return { sectionName: String(pick(r, /^(type|form|section)$/i)).trim(), officerName: String(pick(r, /^(officer|officer\s*name)$/i)).trim(), officerPhone: String(pick(r, /^(officer\s*phone|phone)$/i)).trim(), consumerNo: consumerCols.length ? String(r[consumerCols[0]]).trim() : '',
      date: toMs(pick(r, /^(time|date|day)$/i)), amount: pick(r, /^amount$/i), status: pick(r, /^status$/i) || undefined, lat: pick(r, /^(latitude|lat)$/i), lng: pick(r, /^(longitude|lng|lon)$/i), photoUrls: String(pick(r, /^(photourl|photo\s*url)$/i)).trim(), gali: String(pick(r, /^gali\s*no\.?$/i)).trim(), values }; });
  UP.file = ACTIMP.file;
  try {
    const r = await chunked({ prefix: 'act', path: '/api/activities/import', rows, extra: {}, progEl: $('#ai-prog'), textEl: $('#ai-pt'), fillEl: $('#ai-pf') });
    $('#ai-pt').textContent = 'Done.'; $('#ai-res').innerHTML = `<div class="card" style="margin-top:10px"><b>Import finished.</b> Added: ${num(r.ins)} · Ignored duplicates: ${num(r.dup)} · Failed rows: ${num(r.bad)}</div>`; failReport($('#ai-res').appendChild(document.createElement('div')), r.fails, 'activities');
  } catch (e) { $('#ai-res').innerHTML = `<div class="err">Import stopped: ${esc(errMsg(e))}. Choose the same file and start again to resume (finished chunks are skipped).</div>`; }
  finally { $('#ai-go').disabled = false; }
};
