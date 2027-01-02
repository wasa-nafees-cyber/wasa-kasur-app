'use strict';
/* ================= V50: Industrial Consumers + Industrial GIS map (phase I-1/I-2a).
   Reuses the existing Leaflet map (and the Google layer when the Admin key is set). Drawing tools (Leaflet-Geoman) and clustering
   (Leaflet.markercluster) load only on this page. Nothing here invents data: every record carries its data source. ================= */
(() => {
  const LIB = { geo: 'https://cdn.jsdelivr.net/npm/@geoman-io/leaflet-geoman-free@2.17.0/dist/leaflet-geoman.min.js', geoCss: 'https://cdn.jsdelivr.net/npm/@geoman-io/leaflet-geoman-free@2.17.0/dist/leaflet-geoman.css',
    mc: 'https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js', mcCss: 'https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/MarkerCluster.css', mcCss2: 'https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css' };
  const STATUS = { potential: 'Potential (from map)', survey_pending: 'Survey pending', field_verified: 'Field verified', data_incomplete: 'Data incomplete', approved: 'Approved', rejected: 'Rejected', inactive: 'Inactive / closed' };
  const SCLS = { potential: 'gray', survey_pending: 'wait', field_verified: 'info', data_incomplete: 'wait', approved: 'ok', rejected: 'bad', inactive: 'gray' };
  const SOURCE = { official: 'Officially verified', field: 'Field verified', estimated: 'Map / satellite estimated', directory: 'Public directory lead', pending: 'Pending verification' };
  const OPS = { operational: 'Operational', closed: 'Closed', under_construction: 'Under construction' };
  const KIND = { tubewell: 'Tube well', pump: 'Pump', booster: 'Booster pump', other: 'Other' };
  const WSRC = { groundwater: 'Groundwater', aquifer: 'Aquifer', other: 'Other' };
  const PST = { working: 'Working', not_working: 'Not working', standby: 'Standby', planned: 'Planned' };
  const LK = { public_sewer: 'Public sewer line', internal_sewer: 'Industrial internal sewer', effluent_drain: 'Industrial effluent drain', collection_line: 'Wastewater collection line', outfall: 'Disposal / outfall point', pumping_station: 'Pumping station' };
  const LSTYLE = { public_sewer: { color: '#7c3aed', weight: 4 }, internal_sewer: { color: '#0284c7', weight: 3, dashArray: '2 6' }, effluent_drain: { color: '#dc2626', weight: 3, dashArray: '8 6' }, collection_line: { color: '#d97706', weight: 3 } };
  const CONN = { unknown: 'Unknown', confirmed_connected: 'Connected (confirmed)', not_connected: 'Not connected', suspected: 'Suspected (not confirmed)' };
  const COND = { unknown: 'Unknown', good: 'Good', fair: 'Fair', poor: 'Poor', blocked: 'Blocked' };
  const FLOW = { unknown: 'Unknown', forward: 'Start to end', reverse: 'End to start' };
  const WK = { groundwater: 'Groundwater', wasa: 'WASA supply', other: 'Other source' };
  const DOCT = { pump_nameplate: 'Pump / motor nameplate', pump_photo: 'Pump photo', site_photo: 'Site photo', site_map: 'Site map (image)', approval: 'Environmental approval (image)', pump_record: 'Water / pump record (image)', sewer_photo: 'Sewer / drain photo', other: 'Other' };
  const REFL = { tehsil: ['Tehsil boundaries', '#0f766e'], wasa_network: ['WASA water supply network', '#2563eb'], roads: ['Road network', '#64748b'] };
  const CATS = ['Textile', 'Tannery', 'Rice mill', 'Food & beverage', 'Chemical', 'Steel / metal', 'Paper', 'Ice factory', 'Brick kiln', 'Poultry / feed', 'Packaging', 'Other'];
  const SUPER = () => !!(typeof me !== 'undefined' && me && me.isSuper);
  const fmt = (n, d = 2) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString(undefined, { maximumFractionDigits: d }));
  const q = (o) => { const x = {}; Object.keys(o).forEach((k) => { if (o[k] !== '' && o[k] != null) x[k] = o[k]; }); return x; };

  // ---- sidebar entries ----
  const at = SECTIONS.findIndex((s) => s.k === 'consumermap');
  SECTIONS.splice(at < 0 ? SECTIONS.length : at + 1, 0, { k: 'industrial', t: 'Industrial Consumers', i: 'industry', g: 'Operations', roles: AM });
  const at2 = SECTIONS.findIndex((s) => s.k === 'sp_access');
  SECTIONS.splice(at2 < 0 ? SECTIONS.length : at2 + 1, 0, { k: 'sp_indacc', t: 'Industrial access', i: 'user-shield', g: 'Punjab', roles: A, show: SUPER });

  // ---- geometry (same rule as the server, which re-computes and stores) ----
  function metrics(pts) {
    const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length * Math.PI / 180;
    const mLat = 111132.92 - 559.82 * Math.cos(2 * lat0); const mLng = 111412.84 * Math.cos(lat0) - 93.5 * Math.cos(3 * lat0);
    let a = 0; let per = 0;
    for (let i = 0; i < pts.length; i++) { const p1 = pts[i]; const p2 = pts[(i + 1) % pts.length]; const x1 = p1[1] * mLng; const y1 = p1[0] * mLat; const x2 = p2[1] * mLng; const y2 = p2[0] * mLat; a += x1 * y2 - x2 * y1; per += Math.hypot(x2 - x1, y2 - y1); }
    const m2 = Math.abs(a) / 2; return { m2, ft2: m2 * 10.763910417, acres: m2 / 4046.8564224, per };
  }
  const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const xi = poly[i][1]; const yi = poly[i][0]; const xj = poly[j][1]; const yj = poly[j][0]; if ((yi > pt[0]) !== (yj > pt[0]) && pt[1] < (xj - xi) * (pt[0] - yi) / (yj - yi) + xi) c = !c; } return c; };

  // ---- library loading (only on this page) ----
  const loaded = {};
  const loadScript = (src) => loaded[src] || (loaded[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load a map tool. Check the internet connection.')); document.head.appendChild(s); }));
  const loadCss = (h) => { if (loaded[h]) return; loaded[h] = 1; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h; document.head.appendChild(l); };
  async function libs() { [LIB.geoCss, LIB.mcCss, LIB.mcCss2].forEach(loadCss); await Promise.all([loadScript(LIB.geo).catch(() => null), loadScript(LIB.mc).catch(() => null)]); }

  const CSS = `
  .ind-stats{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(112px,1fr);gap:6px;margin-bottom:8px;overflow-x:auto;padding-bottom:2px}
  .ind-stat{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:6px 9px;min-width:0}
  .ind-stat b{display:block;font-size:.98rem;line-height:1.2;color:var(--ink);white-space:nowrap}.ind-stat span{display:block;font-size:.66rem;line-height:1.2;color:var(--g500);margin-top:1px}
  .ind-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px}.ind-bar .input{min-width:0;max-width:170px;padding:6px 8px;font-size:.8125rem}.ind-bar .grow{flex:1 1 170px;max-width:260px}
  .ind-wrap{position:relative;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--card);height:calc(100vh - 290px);min-height:440px}
  .ind-wrap.fs{position:fixed;inset:0;z-index:2000;height:100vh;border-radius:0}
  #ind-map{position:absolute;inset:0}
  .ind-lay{position:absolute;top:10px;left:50px;z-index:900;background:var(--card);border:1px solid var(--line);border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.14);font-size:.8125rem;max-width:230px}
  .ind-lay>button{width:100%;border:0;background:none;padding:7px 10px;text-align:left;font-weight:700;cursor:pointer;color:var(--ink)}
  .ind-lay .bd{padding:2px 10px 8px;display:none;max-height:calc(100vh - 380px);min-height:120px;overflow:auto}.ind-lay.open .bd{display:block}.ind-lay label{display:flex;gap:6px;align-items:center;padding:3px 0;color:var(--ink-2)}.ind-lay .note{color:var(--g500);font-size:.7rem;margin-top:6px;line-height:1.3}
  .ind-tools{position:absolute;top:10px;right:10px;z-index:900;display:flex;gap:6px}
  .ind-banner{position:absolute;left:50%;transform:translateX(-50%);top:10px;z-index:1000;background:var(--navy,#0f172a);color:#fff;border-radius:10px;padding:8px 12px;display:none;gap:10px;align-items:center;font-size:.8125rem;box-shadow:0 4px 18px rgba(0,0,0,.3);max-width:92%}
  .ind-panel{position:absolute;top:0;right:0;bottom:0;width:400px;max-width:100%;z-index:950;background:var(--card);border-left:1px solid var(--line);display:none;flex-direction:column;box-shadow:-6px 0 22px rgba(0,0,0,.1)}
  .ind-panel.show{display:flex}.ind-ph{padding:12px 14px;border-bottom:1px solid var(--line)}.ind-ph h3{margin:0 0 2px;font-size:1rem}
  .ind-sum{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;margin-top:8px;font-size:.75rem}.ind-sum div span{display:block;color:var(--g500)}.ind-sum div b{color:var(--ink)}
  .ind-tabs{display:flex;gap:2px;overflow-x:auto;border-bottom:1px solid var(--line);padding:0 6px;flex:none}.ind-tabs button{border:0;background:none;padding:8px 9px;font-size:.75rem;font-weight:700;color:var(--g500);cursor:pointer;white-space:nowrap;border-bottom:2px solid transparent}.ind-tabs button.on{color:var(--acc);border-color:var(--acc)}
  .ind-pb{padding:12px 14px;overflow:auto;flex:1;font-size:.8125rem}.ind-kv{display:grid;grid-template-columns:42% 58%;gap:5px 8px}.ind-kv span{color:var(--g500)}.ind-kv b{font-weight:600;color:var(--ink);word-break:break-word}
  .ind-h{margin:12px 0 6px;font-size:.6875rem;text-transform:uppercase;letter-spacing:.05em;color:var(--g500);font-weight:800}
  .ind-dot{width:14px;height:14px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.35)}
  .ind-dot.gray{background:var(--g400)}.ind-dot.wait{background:var(--w600,#d97706)}.ind-dot.info{background:var(--p600)}.ind-dot.ok{background:var(--s600,#16a34a)}.ind-dot.bad{background:var(--d600,#dc2626)}
  .ind-pump{width:12px;height:12px;background:var(--acc);border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.4);transform:rotate(45deg)}.ind-pump.tw{background:var(--p600);border-radius:50%;transform:none}
  .ind-sym{width:12px;height:12px;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.45)}.ind-sym.ps{background:#7c3aed}.ind-sym.of{background:#dc2626;clip-path:polygon(50% 0,100% 100%,0 100%);box-shadow:none;border:0;width:14px;height:14px}
  .ind-ph-img{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px;margin-top:8px}.ind-ph-img div{border:1px solid var(--line);border-radius:8px;overflow:hidden;font-size:.68rem}.ind-ph-img .th{height:72px;background:var(--g100) center/cover no-repeat;cursor:pointer}.ind-ph-img p{margin:2px 4px;line-height:1.2}
  .ind-lab{background:rgba(255,255,255,.88);border:0;box-shadow:none;color:#0f172a;font-weight:700;font-size:11px;padding:1px 5px;border-radius:4px}.ind-lab:before{display:none}
  .ind-pop{font-size:.78rem;min-width:200px}.ind-pop b{font-size:.88rem}.ind-pop table td{padding:1px 6px 1px 0;vertical-align:top}.ind-pop td:first-child{color:#64748b}
  .ind-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px 12px}.ind-form label{font-size:.75rem;color:var(--g600);display:block}.ind-form .input{width:100%;margin-top:2px}.ind-form .chk{display:flex;gap:6px;align-items:center;padding-top:16px}
  .ind-form h5{grid-column:1/-1;margin:8px 0 0;font-size:.75rem;text-transform:uppercase;color:var(--g500);letter-spacing:.05em}
  @media(max-width:720px){.ind-wrap{height:calc(100vh - 200px);min-height:420px}.ind-panel{top:auto;height:62%;width:100%;border-left:0;border-top:1px solid var(--line);border-radius:14px 14px 0 0}.ind-lay{left:10px;top:54px}.ind-tools{top:10px}}`;

  const S = { can: {}, tehsils: [], units: [], bnds: [], pumps: [], sewer: [], layers: {}, ref: {}, units_all: [], sel: null, detail: null, map: null, f: {}, L: {}, tab: 'ov', mode: null, edit: null };

  async function reload(light) {
    const f = q(S.f);
    const [u, b, p, sw] = await Promise.all([api.get('/api/industrial/units', f, { nocache: true }), api.get('/api/industrial/boundaries', f, { nocache: true }), api.get('/api/industrial/pumps', f, { nocache: true }), api.get('/api/industrial/sewer', {}, { nocache: true })]);
    S.units = u.items || []; S.bnds = b.items || []; S.pumps = p.items || []; S.sewer = sw.items || [];
    paintMap();
    stats();
  }
  async function stats() {
    const s = await api.get('/api/industrial/stats', {}, { nocache: true }).catch(() => null); const el = document.getElementById('ind-stats'); if (!el || !s) return;
    const gw = s.groundwaterRecordedL > 0 ? [fmt(s.groundwaterRecordedL / 1000, 1) + ' m³', 'Groundwater use (recorded)'] : [fmt(s.groundwaterDailyEstimateL / 1000, 1) + ' m³/day', 'Groundwater (from pump entries)'];
    const C = [[s.total, 'Industrial consumers'], [s.verified, 'Verified'], [s.unverified, 'Unverified / potential'], [fmt(s.acres, 1), 'Land area (acres)'], [s.tubewells, 'Registered tube wells'], [s.pumps, 'Pumps (all)'], gw, [s.withWasa, 'With WASA connection'], [s.withoutWasa, 'Without WASA connection'], [s.withEtp, 'With treatment plant']];
    el.innerHTML = C.map((c) => `<div class="ind-stat"><b>${esc(String(c[0]))}</b><span>${esc(c[1])}</span></div>`).join('');
  }

  // ---------------- map painting ----------------
  const dot = (cls) => L.divIcon({ className: '', html: `<div class="ind-dot ${cls}"></div>`, iconSize: [14, 14], iconAnchor: [7, 7] });
  function labels() {
    const m = S.map; if (!m || !S.L.bnd) return;
    S.L.bnd.eachLayer((l) => {
      const name = l._name; const b = l.getBounds(); const nw = m.latLngToContainerPoint(b.getNorthWest()); const se = m.latLngToContainerPoint(b.getSouthEast());
      const w = se.x - nw.x; const h = se.y - nw.y; const need = name.length * 6.4 + 14; const show = w > need * 1.25 && h > 26;
      if (show && !l._lab) { l.bindTooltip(name, { permanent: true, direction: 'center', className: 'ind-lab' }).openTooltip(); l._lab = 1; } else if (!show && l._lab) { l.unbindTooltip(); l._lab = 0; }
    });
  }
  function paintMap() {
    const m = S.map; if (!m) return;
    ['bnd', 'mk', 'tw', 'pm'].forEach((k) => { if (S.L[k]) { m.removeLayer(S.L[k]); S.L[k] = null; } });
    const byId = {}; S.units.forEach((u) => { byId[u.id] = u; });
    S.L.bnd = L.featureGroup();
    S.bnds.forEach((b) => {
      const u = byId[b.unitId]; if (!u) return;
      const cls = SCLS[u.surveyStatus]; const col = { gray: '#94a3b8', wait: '#d97706', info: '#2563eb', ok: '#16a34a', bad: '#dc2626' }[cls];
      const pg = L.polygon(b.polygon, { color: col, weight: S.sel === u.id ? 3 : 2, fillColor: col, fillOpacity: .18 }); pg._name = u.name; pg._uid = u.id;
      pg.on('click', () => select(u.id)); S.L.bnd.addLayer(pg);
    });
    S.L.mk = (L.markerClusterGroup ? L.markerClusterGroup({ maxClusterRadius: 45, disableClusteringAtZoom: 18 }) : L.layerGroup());
    S.units.forEach((u) => {
      if (u.lat === null || u.lat === undefined) return;
      const mk = L.marker([u.lat, u.lng], { icon: dot(SCLS[u.surveyStatus]), title: u.name });
      mk.bindPopup(() => popup(u), { minWidth: 220 }); S.L.mk.addLayer(mk);
    });
    S.L.tw = L.layerGroup(); S.L.pm = L.layerGroup();
    S.pumps.forEach((p) => {
      if (p.lat === null || p.lat === undefined) return; const tw = p.kind === 'tubewell';
      const mk = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', html: `<div class="ind-pump ${tw ? 'tw' : ''}"></div>`, iconSize: [12, 12], iconAnchor: [6, 6] }), title: p.pumpNo });
      mk.bindPopup(() => pumpPopup(p)); (tw ? S.L.tw : S.L.pm).addLayer(mk);
    });
    ['sw', 'dr', 'ps', 'of'].forEach((k) => { if (S.L[k]) { m.removeLayer(S.L[k]); S.L[k] = null; } });
    S.L.sw = L.layerGroup(); S.L.dr = L.layerGroup(); S.L.ps = L.layerGroup(); S.L.of = L.layerGroup();
    S.sewer.forEach((l) => {
      if (l.kind === 'pumping_station' || l.kind === 'outfall') {
        const g = l.geometry[0]; const ps = l.kind === 'pumping_station';
        const mk = L.marker(g, { icon: L.divIcon({ className: '', html: `<div class="ind-sym ${ps ? 'ps' : 'of'}"></div>`, iconSize: [14, 14], iconAnchor: [7, 7] }), title: l.lineNo }); mk.bindPopup(() => linePopup(l)); (ps ? S.L.ps : S.L.of).addLayer(mk);
      } else { const pl = L.polyline(l.geometry, LSTYLE[l.kind]); pl.bindPopup(() => linePopup(l)); (l.kind === 'effluent_drain' ? S.L.dr : S.L.sw).addLayer(pl); }
    });
    const on = (id) => { const e = document.getElementById(id); return !e || e.checked; };
    if (on('ly-s')) S.L.sw.addTo(m); if (on('ly-d')) S.L.dr.addTo(m); if (on('ly-ps')) S.L.ps.addTo(m); if (on('ly-o')) S.L.of.addTo(m);
    if (on('ly-b')) S.L.bnd.addTo(m); if (on('ly-m')) S.L.mk.addTo(m);
    if (on('ly-t') && m.getZoom() >= 14) S.L.tw.addTo(m); if (on('ly-p') && m.getZoom() >= 14) S.L.pm.addTo(m);
    labels();
    const n = document.getElementById('ind-count'); if (n) n.textContent = `${S.units.length} shown · ${S.bnds.length} boundaries · ${S.pumps.length} pumps/tube wells · ${S.sewer.length} sewer/drain items`;
  }
  const popup = (u) => { const d = document.createElement('div'); d.className = 'ind-pop'; d.innerHTML = `<b>${esc(u.name)}</b> <span class="badge b-${SCLS[u.surveyStatus]}">${esc(STATUS[u.surveyStatus])}</span>
    <table><tr><td>Category</td><td>${esc(u.category || '—')}</td></tr><tr><td>Tehsil</td><td>${esc(u.tehsil || '—')}</td></tr><tr><td>Land area</td><td>${u.acres != null ? fmt(u.acres, 3) + ' acres' : '—'}</td></tr>
    <tr><td>Pumps</td><td>${u.pumpCount}</td></tr><tr><td>Motor capacity</td><td>${u.hpTotal ? fmt(u.hpTotal, 1) + ' HP' : '—'}</td></tr><tr><td>WASA connection</td><td>${u.wasaConnection ? 'Yes' : 'No'}</td></tr></table>
    <button class="btn btn-primary btn-sm" style="margin-top:6px">View details</button>`; d.querySelector('button').onclick = () => select(u.id); return d; };
  const pumpPopup = (p) => `<div class="ind-pop"><b>${esc(p.pumpNo)}</b><table><tr><td>Type</td><td>${esc(KIND[p.kind])}</td></tr><tr><td>Motor</td><td>${p.hp != null ? fmt(p.hp, 1) + ' HP / ' + fmt(p.kw, 1) + ' kW' : '—'}</td></tr><tr><td>Bore depth</td><td>${p.boreDepthFt != null ? fmt(p.boreDepthFt, 0) + ' ft' : '—'}</td></tr><tr><td>Discharge</td><td>${p.dischargeLpm != null ? fmt(p.dischargeLpm, 0) + ' L/min' : '—'}</td></tr><tr><td>Source</td><td>${esc(WSRC[p.waterSource])}</td></tr><tr><td>Status</td><td>${esc(PST[p.status])}</td></tr><tr><td>Data</td><td>${esc(SOURCE[p.dataSource])}</td></tr></table></div>`;

  // ---------------- selection + side panel ----------------
  async function select(id, noFly) {
    S.sel = id; S.tab = S.tab || 'ov';
    const r = await api.get('/api/industrial/units/' + id, {}, { nocache: true }).catch((e) => { toast(errMsg(e), 'error'); return null; }); if (!r) return;
    S.detail = r; panel(); if (S.map) S.map.closePopup();
    if (!noFly && S.map) { if (r.boundary) S.map.flyToBounds(L.polygon(r.boundary.polygon).getBounds(), { maxZoom: 18, padding: [30, 30] }); else if (r.unit.lat != null) S.map.flyTo([r.unit.lat, r.unit.lng], 17); }
    paintMap();
  }
  function closePanel() { S.sel = null; S.detail = null; document.getElementById('ind-panel').classList.remove('show'); paintMap(); }
  const kv = (rows) => `<div class="ind-kv">${rows.map((r) => `<span>${esc(r[0])}</span><b>${r[1] === null || r[1] === undefined || r[1] === '' ? '—' : (r[2] ? r[1] : esc(String(r[1])))}</b>`).join('')}</div>`;
  const yn = (v) => (v ? 'Yes' : 'No');
  const dt = (t) => (t ? new Date(t + 5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : '—');
  function panel() {
    const el = document.getElementById('ind-panel'); const d = S.detail; if (!d) return; const u = d.unit; const b = d.boundary;
    const hp = d.pumps.reduce((s, p) => s + (p.hp || 0), 0); const dl = d.pumps.reduce((s, p) => s + (p.estDailyL || 0), 0);
    el.classList.add('show');
    el.innerHTML = `<div class="ind-ph"><div style="display:flex;justify-content:space-between;gap:8px"><div style="min-width:0"><h3>${esc(u.name)}</h3><span class="muted">${esc(u.uid)} · ${esc(u.category || 'No category')} · ${esc(u.tehsil || 'No tehsil')}</span></div><button class="btn btn-outline btn-sm" id="ip-x" aria-label="Close">✕</button></div>
      <div style="margin-top:6px"><span class="badge b-${SCLS[u.surveyStatus]}">${esc(STATUS[u.surveyStatus])}</span> <span class="badge b-gray">${esc(SOURCE[u.dataSource])}</span></div>
      <div class="ind-sum"><div><span>Land area</span><b>${b ? fmt(b.acres, 3) + ' acres (drawn)' : u.plotAcres != null ? fmt(u.plotAcres, 3) + ' acres (entered)' : '—'}</b></div><div><span>Pumps / tube wells</span><b>${d.pumps.length}</b></div>
      <div><span>Total motor capacity</span><b>${hp ? fmt(hp, 1) + ' HP' : '—'}</b></div><div><span>Groundwater (from pump entries)</span><b>${dl ? fmt(dl / 1000, 1) + ' m³/day' : '—'}</b></div>
      <div><span>WASA connection</span><b>${yn(u.wasaConnection)}</b></div><div><span>Sewer connection</span><b>${u.publicSewer ? 'Public sewer (recorded)' : 'Not recorded'}</b></div></div></div>
      <div class="ind-tabs">${[['ov', 'Overview'], ['land', 'Land & Boundary'], ['pumps', 'Pumps & Tube Wells'], ['water', 'Water'], ['sew', 'Sewerage'], ['docs', 'Documents & Photos'], ['hist', 'Survey History']].map((t) => `<button data-t="${t[0]}" class="${S.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
      <div class="ind-pb" id="ip-b"></div>`;
    el.querySelector('#ip-x').onclick = closePanel;
    el.querySelectorAll('[data-t]').forEach((b2) => { b2.onclick = () => { S.tab = b2.dataset.t; panel(); }; });
    TAB[S.tab](el.querySelector('#ip-b'), d);
  }
  const TAB = {
    ov(c, d) {
      const u = d.unit; const sts = Object.keys(STATUS).filter((s) => (s === 'approved' || s === 'rejected' ? S.can.approve : s === 'field_verified' ? S.can.survey : S.can.edit));
      c.innerHTML = `${S.can.edit ? '<button class="btn btn-outline btn-sm" id="ip-ed"><i class="fa-solid fa-pen"></i> Edit details</button> ' : ''}${S.can.delete ? '<button class="btn btn-outline btn-sm" id="ip-del" style="color:var(--d600)">Delete</button>' : ''}
      ${sts.length ? `<div class="ind-h">Survey status</div><select class="input" id="ip-st" style="width:100%">${sts.map((s) => `<option value="${s}" ${u.surveyStatus === s ? 'selected' : ''}>${esc(STATUS[s])}</option>`).join('')}</select>` : ''}
      <div class="ind-h">Basic information</div>${kv([['Registration / NTN', u.ntn], ['Owner / company', u.owner], ['Contact person', u.contactPerson], ['Contact number', u.contactPhone], ['Address', u.address], ['Locality', u.locality], ['Operational status', OPS[u.opStatus]], ['GPS', u.lat != null ? `${u.lat.toFixed(6)}, ${u.lng.toFixed(6)}` : 'Location pending — not verified'], ['Data source', SOURCE[u.dataSource]]])}
      <div class="ind-h">Record</div>${kv([['Created by', u.createdBy], ['Created', dt(u.createdAt)], ['Last edited by', u.updatedBy], ['Last edited', dt(u.updatedAt)], ['Verified by', u.verifiedBy], ['Verified', dt(u.verifiedAt)]])}${u.remarks ? `<div class="ind-h">Remarks</div><p>${esc(u.remarks)}</p>` : ''}`;
      const ed = c.querySelector('#ip-ed'); if (ed) ed.onclick = () => unitForm(u);
      const del = c.querySelector('#ip-del'); if (del) del.onclick = async () => { if (!(await confirmBox(`Delete ${u.name} with its boundary and pumps? This is recorded in the history.`, 'Delete'))) return; try { await api.del('/api/industrial/units/' + u.id); closePanel(); toast('Deleted', 'success'); reload(); } catch (e) { toast(errMsg(e), 'error'); } };
      const st = c.querySelector('#ip-st'); if (st) st.onchange = async () => { const v = st.value; if (v === u.surveyStatus) return; if (!(await confirmBox(`Change status to "${STATUS[v]}"? This is recorded with your name.`, 'Change', 'btn-primary'))) { st.value = u.surveyStatus; return; } try { await api.put(`/api/industrial/units/${u.id}/status`, { status: v }); toast('Status updated', 'success'); await select(u.id, true); reload(true); } catch (e) { st.value = u.surveyStatus; toast(errMsg(e), 'error'); } };
    },
    land(c, d) {
      const u = d.unit; const b = d.boundary;
      c.innerHTML = `<div class="ind-h" style="margin-top:0">Drawn boundary</div>${b ? kv([['Area (square metres)', fmt(b.areaM2, 1)], ['Area (square feet)', fmt(b.areaFt2, 0)], ['Area (acres)', fmt(b.acres, 4)], ['Perimeter (metres)', fmt(b.perimeterM, 1)], ['Source', SOURCE[b.source]], ['Saved by', b.updatedBy], ['Saved', dt(b.updatedAt)]]) : '<p class="muted">No boundary drawn yet. A boundary is never created automatically.</p>'}
      ${S.can.edit ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${b ? '<button class="btn btn-outline btn-sm" id="bd-e">Edit shape</button><button class="btn btn-outline btn-sm" id="bd-m">Move</button><button class="btn btn-outline btn-sm" id="bd-d" style="color:var(--d600)">Delete</button>' : '<button class="btn btn-primary btn-sm" id="bd-n"><i class="fa-solid fa-draw-polygon"></i> Draw boundary</button>'}</div>` : ''}
      <div class="ind-h">Entered land information</div>${kv([['Total plot area (acres)', u.plotAcres], ['Covered area', u.coveredArea], ['Open area', u.openArea], ['Source of measurement', u.areaSource], ['Area verified', yn(u.areaVerified)]])}`;
      const go = (id, fn) => { const e = c.querySelector('#' + id); if (e) e.onclick = fn; };
      go('bd-n', () => startDraw(u)); go('bd-e', () => startEdit(u, false)); go('bd-m', () => startEdit(u, true));
      go('bd-d', async () => { if (!(await confirmBox('Delete the boundary of ' + u.name + '?', 'Delete'))) return; try { await api.del(`/api/industrial/units/${u.id}/boundary`); toast('Boundary deleted', 'success'); await select(u.id, true); reload(true); } catch (e) { toast(errMsg(e), 'error'); } });
    },
    pumps(c, d) {
      const P = d.pumps; const hp = P.reduce((s, p) => s + (p.hp || 0), 0); const kw = P.reduce((s, p) => s + (p.kw || 0), 0); const dl = P.reduce((s, p) => s + (p.estDailyL || 0), 0);
      c.innerHTML = `${S.can.edit || S.can.survey ? '<button class="btn btn-primary btn-sm" id="pm-add"><i class="fa-solid fa-plus"></i> Add pump / tube well</button>' : ''}
      <p class="muted" style="margin:8px 0">${P.length} item(s) · ${fmt(hp, 1)} HP · ${fmt(kw, 1)} kW · ${fmt(dl / 1000, 1)} m³/day (estimated from the entries)</p>
      ${P.map((p) => `<div class="card" style="padding:8px 10px;margin-bottom:6px"><div style="display:flex;justify-content:space-between;gap:6px"><b>${esc(p.pumpNo)}</b><span class="badge b-gray">${esc(KIND[p.kind])}</span></div>
      ${kv([['Location', p.locationText || (p.lat != null ? p.lat.toFixed(5) + ', ' + p.lng.toFixed(5) : 'Location pending')], ['Motor', p.hp != null ? fmt(p.hp, 1) + ' HP / ' + fmt(p.kw, 1) + ' kW' : null], ['Bore depth', p.boreDepthFt != null ? fmt(p.boreDepthFt, 0) + ' ft' : null], ['Discharge', p.dischargeLpm != null ? fmt(p.dischargeLpm, 0) + ' L/min' : null], ['Hours / day', p.hoursPerDay], ['Daily extraction', p.estDailyL != null ? fmt(p.estDailyL, 0) + ' L' : null], ['Water source', WSRC[p.waterSource]], ['Status', PST[p.status]], ['Data source', SOURCE[p.dataSource]]])}
      <div style="margin-top:6px;display:flex;gap:6px">${p.lat != null ? `<button class="btn btn-outline btn-sm" data-loc="${p.id}">Locate</button>` : ''}${S.can.edit || S.can.survey ? `<button class="btn btn-outline btn-sm" data-pe="${p.id}">Edit</button>` : ''}${S.can.edit ? `<button class="btn btn-outline btn-sm" data-pd="${p.id}" style="color:var(--d600)">Delete</button>` : ''}</div></div>`).join('') || '<p class="muted">No pump or tube well recorded. Nothing is assumed from satellite images.</p>'}`;
      const add = c.querySelector('#pm-add'); if (add) add.onclick = () => placePump(d.unit);
      c.querySelectorAll('[data-loc]').forEach((b) => { b.onclick = () => { const p = P.find((x) => x.id === b.dataset.loc); S.map.flyTo([p.lat, p.lng], 19); }; });
      c.querySelectorAll('[data-pe]').forEach((b) => { b.onclick = () => pumpForm(d.unit, P.find((x) => x.id === b.dataset.pe)); });
      c.querySelectorAll('[data-pd]').forEach((b) => { b.onclick = async () => { const p = P.find((x) => x.id === b.dataset.pd); if (!(await confirmBox('Delete ' + p.pumpNo + '?', 'Delete'))) return; try { await api.del('/api/industrial/pumps/' + p.id); toast('Deleted', 'success'); await select(d.unit.id, true); reload(true); } catch (e) { toast(errMsg(e), 'error'); } }; });
    },
    water(c, d) {
      const u = d.unit; const P = d.pumps; const gw = P.filter((p) => p.waterSource !== 'other'); const W = d.water || [];
      c.innerHTML = `<div class="ind-h" style="margin-top:0">Groundwater (from pump entries)</div>${kv([['Pumps / tube wells', P.length], ['Total motor capacity', fmt(P.reduce((s2, p) => s2 + (p.hp || 0), 0), 1) + ' HP'], ['Daily extraction (estimated)', fmt(gw.reduce((s2, p) => s2 + (p.estDailyL || 0), 0), 0) + ' L']])}
      <p class="muted">Estimated = discharge × hours per day entered for each pump. It is not a metered reading.</p>
      <div class="ind-h">WASA and other sources</div>${kv([['WASA connection', yn(u.wasaConnection)], ['Daily WASA supply (L)', u.wasaDailySupply], ['Other water sources', u.otherSources], ['Water meter', u.waterMeter]])}
      <div class="ind-h">Recorded consumption</div>${S.can.edit || S.can.survey ? '<button class="btn btn-outline btn-sm" id="wr-add"><i class="fa-solid fa-plus"></i> Add reading / record</button>' : ''}
      ${W.length ? `<table class="tbl" style="margin-top:6px;font-size:.75rem"><thead><tr><th>Date</th><th>Source</th><th>Litres</th><th>Meter</th><th></th></tr></thead><tbody>${W.map((w) => `<tr><td>${esc(w.date)}</td><td>${esc(WK[w.kind])}</td><td>${fmt(w.quantityL, 0)}</td><td>${fmt(w.meterReading, 2)}</td><td>${S.can.edit ? `<button class="btn btn-outline btn-sm" data-wd="${w.id}">✕</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No dated record yet.</p>'}`;
      const ad = c.querySelector('#wr-add'); if (ad) ad.onclick = () => waterForm(u);
      c.querySelectorAll('[data-wd]').forEach((b2) => { b2.onclick = async () => { if (!(await confirmBox('Delete this record?', 'Delete'))) return; try { await api.del('/api/industrial/water/' + b2.dataset.wd); await select(u.id, true); reload(true); } catch (e) { toast(errMsg(e), 'error'); } }; });
    },
    sew(c, d) {
      const u = d.unit; const Ls = d.sewer || [];
      c.innerHTML = `<div class="ind-h" style="margin-top:0">Wastewater information (as entered)</div>${kv([['Wastewater per day (L)', u.wastewaterDaily], ['Internal drainage', yn(u.internalDrainage)], ['Public sewer connection', u.publicSewer ? 'Yes (recorded by survey)' : 'Not recorded'], ['Treatment plant', yn(u.etp)], ['Treatment capacity', u.etpCapacity], ['Final discharge location', u.dischargeLocation], ['Recycling / reuse', u.reuseInfo]])}
      <div class="ind-h">Sewer and drainage items of this industry</div>
      ${S.can.edit || S.can.survey ? `<div style="display:flex;gap:6px;flex-wrap:wrap"><select class="input" id="sw-k" style="max-width:210px">${Object.keys(LK).map((k) => `<option value="${k}">${esc(LK[k])}</option>`).join('')}</select><button class="btn btn-primary btn-sm" id="sw-add"><i class="fa-solid fa-pen-ruler"></i> Draw on map</button></div>` : ''}
      ${Ls.map((l) => `<div class="card" style="padding:8px 10px;margin:6px 0"><div style="display:flex;justify-content:space-between"><b>${esc(l.lineNo)}</b><span class="badge b-gray">${esc(LK[l.kind])}</span></div>${kv([['Length', l.lengthM != null ? fmt(l.lengthM, 1) + ' m' : null], ['Diameter', l.diameterIn != null ? fmt(l.diameterIn, 1) + ' in' : null], ['Material', l.material], ['Flow', FLOW[l.flowDirection]], ['Connection', CONN[l.connectionStatus]], ['Condition', COND[l.condition]], ['Data source', SOURCE[l.dataSource]]])}
      <div style="margin-top:6px;display:flex;gap:6px"><button class="btn btn-outline btn-sm" data-ll="${l.id}">Locate</button>${S.can.edit || S.can.survey ? `<button class="btn btn-outline btn-sm" data-le="${l.id}">Edit</button>` : ''}${S.can.edit ? `<button class="btn btn-outline btn-sm" data-ld="${l.id}" style="color:var(--d600)">Delete</button>` : ''}</div></div>`).join('') || '<p class="muted">Nothing drawn. A visible drain on a satellite image is never treated as a WASA sewer connection: record the connection only after a survey.</p>'}`;
      const ad = c.querySelector('#sw-add'); if (ad) ad.onclick = () => drawLine(u, c.querySelector('#sw-k').value);
      c.querySelectorAll('[data-ll]').forEach((b2) => { b2.onclick = () => { const l = Ls.find((x) => x.id === b2.dataset.ll); S.map.flyToBounds(L.latLngBounds(l.geometry), { maxZoom: 19, padding: [40, 40] }); }; });
      c.querySelectorAll('[data-le]').forEach((b2) => { b2.onclick = () => lineForm(u, Ls.find((x) => x.id === b2.dataset.le)); });
      c.querySelectorAll('[data-ld]').forEach((b2) => { b2.onclick = () => delLine(Ls.find((x) => x.id === b2.dataset.ld), u.id); });
    },
    docs(c, d) {
      const F = d.files || [];
      c.innerHTML = `${S.can.edit || S.can.survey ? `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><select class="input" id="dc-t" style="max-width:220px">${Object.keys(DOCT).map((k) => `<option value="${k}">${esc(DOCT[k])}</option>`).join('')}</select><label class="btn btn-primary btn-sm" style="margin:0"><i class="fa-solid fa-camera"></i> Add photo<input type="file" id="dc-f" accept="image/*" hidden></label></div><p class="muted" style="margin-top:6px">Photos only (taken on the phone or a scan saved as an image). Large photos are reduced automatically.</p>` : ''}
      <div class="ind-ph-img">${F.map((f) => `<div><div class="th" data-fid="${f.fileId}"></div><p><b>${esc(DOCT[f.docType] || f.docType)}</b></p><p class="muted">${esc(f.name || '')}</p>${S.can.edit ? `<p><a href="#" data-fd="${f.id}" style="color:var(--d600)">Delete</a></p>` : ''}</div>`).join('') || '<p class="muted">No photo or document yet.</p>'}</div>`;
      c.querySelectorAll('.th[data-fid]').forEach(async (e) => { try { e.style.backgroundImage = `url(${await api.fileUrl(e.dataset.fid)})`; e.onclick = () => api.openFile(e.dataset.fid); } catch (x) { /* ignore */ } });
      c.querySelectorAll('[data-fd]').forEach((a2) => { a2.onclick = async (ev) => { ev.preventDefault(); if (!(await confirmBox('Delete this photo permanently?', 'Delete'))) return; try { await api.del('/api/industrial/files/' + a2.dataset.fd); await select(d.unit.id, true); } catch (e) { toast(errMsg(e), 'error'); } }; });
      const fi = c.querySelector('#dc-f'); if (fi) fi.onchange = async () => { const f = fi.files[0]; if (!f) return; try { toast('Uploading…', 'info'); const blob = await shrink(f); const up = await api.upload('photo', blob, { name: f.name }); const id = (up.file && up.file.id) || up.id; await api.post(`/api/industrial/units/${d.unit.id}/files`, { fileId: id, docType: c.querySelector('#dc-t').value, name: f.name.slice(0, 60) }); toast('Photo added', 'success'); await select(d.unit.id, true); } catch (e) { toast(errMsg(e), 'error'); } };
    },
    async hist(c, d) {
      const V2 = d.surveys || []; c.innerHTML = '<p class="muted">Loading…</p>';
      const r = await api.get(`/api/industrial/units/${d.unit.id}/audit`, {}, { nocache: true }).catch(() => ({ items: [] }));
      const L2 = { created: 'Created', edited: 'Edited', status: 'Status changed', boundary: 'Boundary saved', boundary_deleted: 'Boundary deleted', pump_added: 'Pump added', pump_edited: 'Pump edited', pump_deleted: 'Pump deleted', deleted: 'Deleted', sewer_added: 'Sewer / drain added', sewer_edited: 'Sewer / drain edited', sewer_deleted: 'Sewer / drain deleted', water_added: 'Water record added', water_deleted: 'Water record deleted', survey: 'Field survey', file_added: 'Photo added', file_deleted: 'Photo deleted', import: 'Imported', layer: 'Map layer', layer_deleted: 'Map layer removed' };
      const RS = { verified: 'Verified', incomplete: 'Incomplete', closed: 'Closed / not operating' };
      c.innerHTML = `${S.can.survey ? '<button class="btn btn-primary btn-sm" id="sv-new"><i class="fa-solid fa-clipboard-check"></i> New field survey</button>' : ''}
      <div class="ind-h">Field surveys</div>${V2.map((v) => `<div class="card" style="padding:8px 10px;margin-bottom:6px"><b>${esc(RS[v.result])}</b> · ${esc(v.surveyor || '')}<br><span class="muted">${esc(dt(v.at))}</span>${kv([['GPS', v.lat != null ? v.lat.toFixed(6) + ', ' + v.lng.toFixed(6) : null], ['Representative', v.representative], ['Meter reading', v.meterReading], ['Remarks', v.remarks]])}</div>`).join('') || '<p class="muted">No survey recorded.</p>'}
      <div class="ind-h">History of changes</div><ul style="padding-left:16px;margin:0">${(r.items || []).map((x) => `<li style="margin-bottom:6px"><b>${esc(L2[x.action] || x.action)}</b> · ${esc(x.by || '')}<br><span class="muted">${esc(dt(x.at))}${x.detail ? ' · ' + esc(x.detail) : ''}</span></li>`).join('') || '<li class="muted">Nothing recorded</li>'}</ul>`;
      const nw = c.querySelector('#sv-new'); if (nw) nw.onclick = () => surveyForm(d.unit);
    },
  };

  // ---------------- sewer / drainage drawing, survey, water, photos ----------------
  function shrink(file) {
    return new Promise((res) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return res(file);
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)); if (k === 1 && file.size < 1.5e6) { URL.revokeObjectURL(url); return res(file); } const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); cv.toBlob((b) => res(b || file), 'image/jpeg', 0.82); };
      img.onerror = () => { URL.revokeObjectURL(url); res(file); }; img.src = url;
    });
  }
  const linePopup = (l) => { const d = document.createElement('div'); d.className = 'ind-pop'; const un = S.units.find((x) => x.id === l.unitId);
    d.innerHTML = `<b>${esc(l.lineNo)}</b> <span class="badge b-gray">${esc(LK[l.kind])}</span><table><tr><td>Industry</td><td>${esc(un ? un.name : '—')}</td></tr>${l.lengthM != null ? `<tr><td>Length</td><td>${fmt(l.lengthM, 1)} m</td></tr>` : ''}<tr><td>Diameter</td><td>${l.diameterIn != null ? fmt(l.diameterIn, 1) + ' in' : '—'}</td></tr><tr><td>Material</td><td>${esc(l.material || '—')}</td></tr><tr><td>Connection</td><td>${esc(CONN[l.connectionStatus])}</td></tr><tr><td>Condition</td><td>${esc(COND[l.condition])}</td></tr><tr><td>Data</td><td>${esc(SOURCE[l.dataSource])}</td></tr></table>${S.can.edit || S.can.survey ? '<button class="btn btn-outline btn-sm" style="margin-top:6px">Edit details</button>' : ''}`;
    const b = d.querySelector('button'); if (b) b.onclick = () => lineForm(un || null, l); return d; };
  async function delLine(l, unitId) { if (!(await confirmBox('Delete ' + l.lineNo + '?', 'Delete'))) return; try { await api.del('/api/industrial/sewer/' + l.id); toast('Deleted', 'success'); if (unitId) await select(unitId, true); reload(true); } catch (e) { toast(errMsg(e), 'error'); } }
  function drawLine(u, kind) {
    endMode(); S.mode = 'line'; const pts = []; const point = kind === 'pumping_station' || kind === 'outfall';
    const tmp = L.polyline([], { color: '#2563eb', weight: 3, dashArray: '4 4' }).addTo(S.map); const dots = L.layerGroup().addTo(S.map);
    const done = () => { S.map.removeLayer(tmp); S.map.removeLayer(dots); endMode(); };
    const fin = () => { if (pts.length < (point ? 1 : 2)) { toast(point ? 'Click the location first' : 'Click at least two points', 'error'); return; } const g = pts.slice(); done(); lineForm(u, null, kind, g); };
    banner(point ? `Click the place of the ${LK[kind].toLowerCase()} on the map.` : `Click the points of the ${LK[kind].toLowerCase()} from start to end, then press Finish.`, [{ t: 'Finish', cls: 'btn-primary', f: fin }, { t: 'Undo point', f: () => { pts.pop(); tmp.setLatLngs(pts); dots.clearLayers(); pts.forEach((p) => L.circleMarker(p, { radius: 4 }).addTo(dots)); } }, { t: 'Cancel', f: done }]);
    S.onPick = (e) => { pts.push([e.latlng.lat, e.latlng.lng]); tmp.setLatLngs(pts); L.circleMarker(e.latlng, { radius: 4 }).addTo(dots); if (point) fin(); };
    S.map.on('click', S.onPick);
  }
  function lineLen(g) { let t = 0; for (let i = 1; i < g.length; i++) t += S.map.distance(g[i - 1], g[i]); return t; }
  function lineForm(u, l, kind, geom) {
    const edit = !!l; l = l || { kind, geometry: geom, unitId: u ? u.id : '' }; const point = l.kind === 'pumping_station' || l.kind === 'outfall';
    const F = [{ k: 'lineNo', l: 'Line ID (blank = automatic)' }, { k: 'startText', l: 'Starting point (description)' }, { k: 'endText', l: 'Ending point (description)' }, ...(point ? [] : [{ k: 'diameterIn', l: 'Diameter (inches)', t: 'num' }, { k: 'material', l: 'Material (e.g. PVC, RCC, brick)' }, { k: 'flowDirection', l: 'Flow direction', t: 'sel', o: Object.keys(FLOW).map((k) => [k, FLOW[k]]) }]),
      { k: 'unitId', l: 'Connected industry', t: 'sel', o: [['', '— none —'], ...S.units.map((x) => [x.id, x.name + ' (' + x.uid + ')'])] }, { k: 'connectionStatus', l: 'Connection status', t: 'sel', o: Object.keys(CONN).map((k) => [k, CONN[k]]) }, { k: 'condition', l: 'Condition', t: 'sel', o: Object.keys(COND).map((k) => [k, COND[k]]) },
      { k: 'dataSource', l: 'Where does this information come from?', t: 'sel', o: srcOpts, d: 'pending' }, { k: 'remarks', l: 'Remarks', t: 'area' }];
    const len = !point && l.geometry ? lineLen(l.geometry) : null;
    const body = `<p class="muted" style="margin:0 0 8px"><b>${esc(LK[l.kind])}</b>${len !== null ? ' · length ' + fmt(len, 1) + ' m (recalculated by the server)' : ''}</p><div class="ind-form">${F.map((f) => field(f, l[f.k])).join('')}</div><p class="muted" style="margin-top:8px">Choose "Connected (confirmed)" only after the connection has been seen on a survey.</p>`;
    modal((edit ? 'Edit ' + l.lineNo : 'Save ' + LK[l.kind].toLowerCase()), body, [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', keepOpen: true, onClick: async (b2) => {
      const o = collect(b2, F); o.kind = l.kind; o.geometry = l.geometry; if (!o.unitId) o.unitId = null;
      try { if (edit) await api.put('/api/industrial/sewer/' + l.id, o); else await api.post('/api/industrial/sewer', o); b2.close(); toast('Saved', 'success'); S.tab = 'sew'; if (S.sel) await select(S.sel, true); reload(true); } catch (e) { toast(errMsg(e), 'error'); } } }], { wide: true });
  }
  function waterForm(u) {
    const F = [{ k: 'date', l: 'Date', req: 1 }, { k: 'kind', l: 'Source', t: 'sel', o: Object.keys(WK).map((k) => [k, WK[k]]) }, { k: 'quantityL', l: 'Quantity (litres)', t: 'num' }, { k: 'meterReading', l: 'Meter reading', t: 'num' }, { k: 'source', l: 'Note (e.g. which well / meter)' }, { k: 'dataSource', l: 'Where does this information come from?', t: 'sel', o: srcOpts, d: 'pending' }];
    const body = `<div class="ind-form">${F.map((f) => field(f, f.k === 'date' ? new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10) : '')).join('')}</div>`;
    modal('Add water record — ' + u.name, body.replace('id="f-date" type="text"', 'id="f-date" type="date"'), [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', keepOpen: true, onClick: async (b2) => { try { await api.post(`/api/industrial/units/${u.id}/water`, collect(b2, F)); b2.close(); S.tab = 'water'; await select(u.id, true); reload(true); } catch (e) { toast(errMsg(e), 'error'); } } }]);
  }
  function surveyForm(u) {
    const CK = [['gpsTaken', 'GPS location taken at the site'], ['boundaryChecked', 'Property boundary checked'], ['pumpsChecked', 'Pumps / tube wells checked'], ['nameplatePhotos', 'Motor nameplate photos taken'], ['sewerChecked', 'Sewer / drain connection checked'], ['meterRead', 'Water meter read'], ['representativeMet', 'Industry representative met']];
    const F = [{ k: 'result', l: 'Result of the visit', t: 'sel', o: [['verified', 'Verified in the field'], ['incomplete', 'Visited, information incomplete'], ['closed', 'Closed / not operating']] }, { k: 'lat', l: 'Actual GPS latitude', t: 'num' }, { k: 'lng', l: 'Actual GPS longitude', t: 'num' }, { k: 'representative', l: 'Industry representative (name / designation)' }, { k: 'meterReading', l: 'Water meter reading', t: 'num' }, { k: 'remarks', l: 'Survey remarks', t: 'area' }];
    const body = `<div class="ind-form">${F.map((f) => field(f, '') + (f.k === 'lng' ? '<div style="align-self:end"><button type="button" class="btn btn-outline btn-sm" id="f-pick">Pick on map</button> <button type="button" class="btn btn-outline btn-sm" id="f-gps">My location</button></div>' : '')).join('')}<h5>Checklist (tick what was done)</h5>${CK.map((c2) => `<label class="chk"><input type="checkbox" data-ck="${c2[0]}"> ${esc(c2[1])}</label>`).join('')}</div><p class="muted" style="margin-top:8px">The survey time and your name are recorded automatically. "Verified" marks the record Field verified; Approved is a separate step.</p>`;
    const bg = modal('Field survey — ' + u.name, body, [{ label: 'Cancel' }, { label: 'Save survey', cls: 'btn-primary', keepOpen: true, onClick: async (b2) => { const o = collect(b2, F); o.checklist = {}; b2.querySelectorAll('[data-ck]').forEach((x) => { o.checklist[x.dataset.ck] = x.checked; }); try { await api.post(`/api/industrial/units/${u.id}/surveys`, o); b2.close(); toast('Survey saved', 'success'); S.tab = 'hist'; await select(u.id, true); reload(); } catch (e) { toast(errMsg(e), 'error'); } } }], { wide: true });
    pickBtn(bg, bg); const g = bg.querySelector('#f-gps'); if (g) g.onclick = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => { bg.querySelector('#f-lat').value = p.coords.latitude.toFixed(7); bg.querySelector('#f-lng').value = p.coords.longitude.toFixed(7); }, () => toast('Location is not available. Allow location access or pick on the map.', 'error'), { enableHighAccuracy: true, timeout: 15000 }) : toast('This device cannot give its location', 'error');
  }

  // ---------------- boundary tools ----------------
  const banner = (html, btns) => { const b = document.getElementById('ind-banner'); if (!html) { b.style.display = 'none'; return; } b.innerHTML = `<span>${html}</span>`; (btns || []).forEach((x) => { const e = document.createElement('button'); e.className = 'btn btn-sm ' + (x.cls || 'btn-outline'); e.textContent = x.t; e.onclick = x.f; b.appendChild(e); }); b.style.display = 'flex'; };
  function endMode() { const m = S.map; try { m.pm.disableDraw(); } catch (e) { /* ignore */ } m.off('pm:create'); if (S.onPick) m.off('click', S.onPick); S.onPick = null; if (S.edit) { try { S.edit.layer.pm.disable(); S.edit.layer.pm.disableLayerDrag(); } catch (e) { /* ignore */ } S.edit = null; } S.mode = null; banner(''); }
  function needPm() { if (!S.map.pm) { toast('Drawing tools could not be loaded. Check the internet connection and reload.', 'error'); return false; } return true; }
  function startDraw(u) {
    if (!needPm()) return; endMode(); S.mode = 'draw';
    banner('Click the corners of the industry boundary one by one. To finish, click the first point again.', [{ t: 'Cancel', f: endMode }]);
    S.map.pm.enableDraw('Polygon', { snappable: true, allowSelfIntersection: false, pathOptions: { color: '#2563eb', weight: 3 } });
    S.map.once('pm:create', (e) => { const pts = e.layer.getLatLngs()[0].map((p) => [p.lat, p.lng]); e.layer.remove(); endMode(); confirmBoundary(u, pts); });
  }
  function startEdit(u, move) {
    if (!needPm()) return; endMode();
    const lay = S.L.bnd && S.L.bnd.getLayers().find((l) => l._uid === u.id); if (!lay) return;
    S.mode = 'edit'; S.edit = { layer: lay };
    lay.pm.enable({ allowSelfIntersection: false }); if (move) lay.pm.enableLayerDrag();
    banner(move ? 'Drag the boundary to its correct place, then Save.' : 'Drag the corner points (or the small middle points to add a corner), then Save.', [{ t: 'Save boundary', cls: 'btn-primary', f: () => { const pts = lay.getLatLngs()[0].map((p) => [p.lat, p.lng]); endMode(); confirmBoundary(u, pts); } }, { t: 'Cancel', f: () => { endMode(); paintMap(); } }]);
  }
  function confirmBoundary(u, pts) {
    const m = metrics(pts);
    const bg = modal('Save boundary — ' + u.name, `<div class="ind-kv"><span>Area</span><b>${fmt(m.m2, 1)} m²</b><span>Area</span><b>${fmt(m.ft2, 0)} ft²</b><span>Area</span><b>${fmt(m.acres, 4)} acres</b><span>Perimeter</span><b>${fmt(m.per, 1)} m</b></div>
      <label style="display:block;margin-top:10px" class="muted">Where does this boundary come from?<select id="bs" class="input" style="width:100%;margin-top:3px">${['estimated', 'field', 'official'].map((s) => `<option value="${s}">${esc(SOURCE[s])}</option>`).join('')}</select></label>`,
    [{ label: 'Discard', onClick: () => paintMap() }, { label: 'Save boundary', cls: 'btn-primary', keepOpen: true, onClick: async (b2) => { try { const r = await api.put(`/api/industrial/units/${u.id}/boundary`, { polygon: pts, source: b2.querySelector('#bs').value }); b2.close(); toast(`Saved: ${fmt(r.acres, 4)} acres`, 'success'); await select(u.id, true); reload(true); } catch (e) { toast(errMsg(e), 'error'); } } }]);
    return bg;
  }

  // ---------------- forms ----------------
  function field(f, v) {
    const val = v === null || v === undefined || v === '' ? (f.d || '') : v; const id = 'f-' + f.k; const opt = f.req ? '' : ' <span class="muted">(optional)</span>';
    if (f.t === 'chk') return `<label class="chk"><input type="checkbox" id="${id}" ${val ? 'checked' : ''}> ${esc(f.l)}</label>`;
    if (f.t === 'sel') return `<label>${esc(f.l)}${opt}<select class="input" id="${id}">${f.o.map((o) => `<option value="${esc(o[0])}" ${String(val) === String(o[0]) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
    if (f.t === 'area') return `<label style="grid-column:1/-1">${esc(f.l)}${opt}<textarea class="input" id="${id}" rows="2">${esc(val)}</textarea></label>`;
    return `<label>${esc(f.l)}${f.req ? ' *' : opt}<input class="input" id="${id}" ${f.t === 'num' ? 'type="number" step="any" min="0"' : 'type="text"'} ${f.dl ? `list="dl-${f.k}"` : ''} value="${esc(val)}">${f.dl ? `<datalist id="dl-${f.k}">${f.dl.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}</label>`;
  }
  function collect(root, F) {
    const o = {}; F.forEach((f) => { const e = root.querySelector('#f-' + f.k); if (!e) return; if (f.t === 'chk') o[f.k] = e.checked; else o[f.k] = e.value.trim(); }); return o;
  }
  const srcOpts = Object.keys(SOURCE).map((k) => [k, SOURCE[k]]);
  function pickBtn(root, bg) {
    const b = root.querySelector('#f-pick'); if (!b) return;
    b.onclick = () => {
      if (!S.map) return; bg.style.display = 'none'; banner('Click the exact place on the map.', [{ t: 'Cancel', f: () => { S.map.off('click', S.onPick); banner(''); bg.style.display = ''; } }]);
      S.onPick = (e) => { S.map.off('click', S.onPick); S.onPick = null; banner(''); root.querySelector('#f-lat').value = e.latlng.lat.toFixed(7); root.querySelector('#f-lng').value = e.latlng.lng.toFixed(7); bg.style.display = ''; };
      S.map.on('click', S.onPick);
    };
  }
  function unitForm(u) {
    const edit = !!u; u = u || {};
    const F = [{ k: 'name', l: 'Industry name', req: 1 }, { k: 'category', l: 'Category', dl: CATS }, { k: 'subcategory', l: 'Subcategory' }, { k: 'owner', l: 'Owner / company name' }, { k: 'ntn', l: 'Registration / NTN' }, { k: 'contactPerson', l: 'Contact person' }, { k: 'contactPhone', l: 'Contact number' },
      { k: 'tehsil', l: 'Tehsil', t: 'sel', o: [['', '— select —'], ...S.tehsils.map((x) => [x, x])] }, { k: 'locality', l: 'Locality' }, { k: 'address', l: 'Complete address' },
      { k: 'lat', l: 'GPS latitude', t: 'num' }, { k: 'lng', l: 'GPS longitude', t: 'num' }, { k: 'opStatus', l: 'Operational status', t: 'sel', o: Object.keys(OPS).map((k) => [k, OPS[k]]) }, { k: 'dataSource', l: 'Where does this information come from?', t: 'sel', o: srcOpts, d: 'pending' },
      { k: 'plotAcres', l: 'Total plot area (acres)', t: 'num' }, { k: 'coveredArea', l: 'Covered area', t: 'num' }, { k: 'openArea', l: 'Open area', t: 'num' }, { k: 'areaSource', l: 'Source of area measurement' }, { k: 'areaVerified', l: 'Area verified', t: 'chk' },
      { k: 'wasaConnection', l: 'Has WASA water connection', t: 'chk' }, { k: 'wasaDailySupply', l: 'Daily WASA supply (litres)', t: 'num' }, { k: 'otherSources', l: 'Other water sources' }, { k: 'waterMeter', l: 'Water meter information' },
      { k: 'wastewaterDaily', l: 'Wastewater per day (litres)', t: 'num' }, { k: 'internalDrainage', l: 'Has internal drainage', t: 'chk' }, { k: 'publicSewer', l: 'Connected to public sewer (confirmed)', t: 'chk' }, { k: 'etp', l: 'Has effluent treatment plant', t: 'chk' }, { k: 'etpCapacity', l: 'Treatment capacity', t: 'num' }, { k: 'dischargeLocation', l: 'Final discharge location' }, { k: 'reuseInfo', l: 'Recycling / reuse information' }, { k: 'remarks', l: 'Remarks', t: 'area' }];
    const H = { name: 'Basic information', plotAcres: 'Land information', wasaConnection: 'Water information', wastewaterDaily: 'Wastewater information' };
    const body = `<div class="ind-form">${F.map((f) => (H[f.k] ? `<h5>${H[f.k]}</h5>` : '') + field(f, u[f.k]) + (f.k === 'lng' ? '<div style="align-self:end"><button type="button" class="btn btn-outline btn-sm" id="f-pick">Pick on map</button></div>' : '')).join('')}</div><p class="muted" style="margin-top:8px">Only the name is required. Leave a field empty if the information is not available; nothing is filled in automatically. Without GPS the industry stays "Location pending".</p>`;
    const bg = modal(edit ? 'Edit industry' : 'Add industry', body, [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', keepOpen: true, onClick: async (b2) => {
      const o = collect(b2, F); if (!o.name) { toast('Enter the industry name', 'error'); return; }
      try { if (edit) { await api.put('/api/industrial/units/' + u.id, o); b2.close(); toast('Saved', 'success'); await select(u.id, true); reload(); } else { const r = await api.post('/api/industrial/units', o); b2.close(); toast('Added ' + r.uid, 'success'); await reload(); select(r.id); } } catch (e) { toast(errMsg(e), 'error'); } } }], { wide: true });
    pickBtn(bg, bg);
  }
  function placePump(u) {
    if (!S.map) return; endMode(); S.mode = 'pump';
    banner('Click on the map where the pump / tube well is.', [{ t: 'No location', f: () => { endMode(); pumpForm(u, null, null); } }, { t: 'Cancel', f: endMode }]);
    S.onPick = (e) => { const ll = [e.latlng.lat, e.latlng.lng]; endMode(); const bnd = S.detail && S.detail.boundary; if (bnd && !inside(ll, bnd.polygon)) { confirmBox('This point is outside the drawn boundary of ' + u.name + '. Use it anyway?', 'Use anyway', 'btn-primary').then((y) => { if (y) pumpForm(u, null, ll); }); } else pumpForm(u, null, ll); };
    S.map.on('click', S.onPick);
  }
  function pumpForm(u, p, ll) {
    const edit = !!p; p = p || {}; if (ll) { p.lat = +ll[0].toFixed(7); p.lng = +ll[1].toFixed(7); }
    const F = [{ k: 'pumpNo', l: 'Pump ID (blank = automatic)' }, { k: 'kind', l: 'Type', t: 'sel', o: Object.keys(KIND).map((k) => [k, KIND[k]]) }, { k: 'locationText', l: 'Installation location (e.g. near boiler house)' }, { k: 'lat', l: 'GPS latitude', t: 'num' }, { k: 'lng', l: 'GPS longitude', t: 'num' },
      { k: 'boreDepthFt', l: 'Bore depth (feet)', t: 'num' }, { k: 'hp', l: 'Motor capacity (HP)', t: 'num' }, { k: 'kw', l: 'Motor capacity (kW) — blank = from HP', t: 'num' }, { k: 'dischargeLpm', l: 'Pump discharge (litres / minute)', t: 'num' }, { k: 'hoursPerDay', l: 'Daily operating hours', t: 'num' }, { k: 'estDailyL', l: 'Daily extraction (litres) — blank = discharge × hours', t: 'num' },
      { k: 'waterSource', l: 'Water source', t: 'sel', o: Object.keys(WSRC).map((k) => [k, WSRC[k]]) }, { k: 'status', l: 'Installation status', t: 'sel', o: Object.keys(PST).map((k) => [k, PST[k]]) }, { k: 'dataSource', l: 'Where does this information come from?', t: 'sel', o: srcOpts, d: 'pending' }, { k: 'remarks', l: 'Remarks', t: 'area' }];
    const body = `<div class="ind-form">${F.map((f) => field(f, p[f.k]) + (f.k === 'lng' ? '<div style="align-self:end"><button type="button" class="btn btn-outline btn-sm" id="f-pick">Pick on map</button></div>' : '')).join('')}</div><p class="muted" style="margin-top:8px">A water tank or a visible pipe is not a tube well: enter only what was seen or measured.</p>`;
    const bg = modal((edit ? 'Edit ' + p.pumpNo : 'Add pump / tube well') + ' — ' + u.name, body, [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', keepOpen: true, onClick: async (b2) => {
      const o = collect(b2, F); try { if (edit) await api.put('/api/industrial/pumps/' + p.id, o); else await api.post(`/api/industrial/units/${u.id}/pumps`, o); b2.close(); toast('Saved', 'success'); S.tab = 'pumps'; await select(u.id, true); reload(true); } catch (e) { toast(errMsg(e), 'error'); } } }], { wide: true });
    pickBtn(bg, bg);
  }

  // ---------------- import / export / reference layers ----------------
  const norm = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ALIAS = { uid: ['uid', 'id', 'industrialid', 'industryid', 'code'], name: ['name', 'industryname', 'industry', 'factory', 'factoryname', 'unitname'], category: ['category', 'industrycategory', 'type', 'industrytype'], subcategory: ['subcategory'], owner: ['owner', 'ownername', 'company', 'companyname', 'ownercompanyname'], ntn: ['ntn', 'registration', 'registrationntn', 'registrationno'],
    contactPerson: ['contactperson', 'person'], contactPhone: ['contactnumber', 'phone', 'mobile', 'contact', 'phonenumber'], address: ['address', 'completeaddress'], tehsil: ['tehsil'], locality: ['locality', 'area'], lat: ['lat', 'latitude', 'gpslatitude'], lng: ['lng', 'lon', 'long', 'longitude', 'gpslongitude'],
    plotAcres: ['plotareaacres', 'totalplotareaacres', 'acres', 'landareaacres', 'area_acres'], coveredArea: ['coveredarea'], openArea: ['openarea'], areaSource: ['sourceofareameasurement', 'areasource'], wasaConnection: ['wasaconnection', 'haswasaconnection'], wasaDailySupply: ['dailywasasupply', 'wasadailysupply'], otherSources: ['othersources', 'otherwatersources'], waterMeter: ['watermeter', 'watermeterinformation'],
    wastewaterDaily: ['wastewaterperday', 'wastewaterdaily'], internalDrainage: ['internaldrainage'], publicSewer: ['publicsewerconnection', 'publicsewer'], etp: ['etp', 'effluenttreatmentplant', 'treatmentplant'], etpCapacity: ['treatmentcapacity'], dischargeLocation: ['finaldischargelocation', 'dischargelocation'], reuseInfo: ['recyclingreuseinformation', 'reuse'], remarks: ['remarks', 'notes'],
    opStatus: ['operationalstatus', 'status'], dataSource: ['datasource', 'source'] };
  const REV = {}; Object.keys(ALIAS).forEach((k) => ALIAS[k].forEach((a) => { REV[a] = k; }));
  const BOOL = ['wasaConnection', 'internalDrainage', 'publicSewer', 'etp'];
  const yes = (v) => /^(y|yes|true|1|haan|ha)$/i.test(String(v).trim());
  function mapRow(o) {
    const r = {};
    Object.keys(o).forEach((h) => { const k = REV[norm(h)]; if (!k) return; let v = o[h]; if (v === '' || v === null || v === undefined) return; if (BOOL.includes(k)) v = yes(v); else if (k === 'opStatus') { const t = norm(v); v = t.startsWith('clos') ? 'closed' : t.startsWith('under') ? 'under_construction' : 'operational'; } else if (k === 'dataSource') { const t = norm(v); v = /official/.test(t) ? 'official' : /field/.test(t) ? 'field' : /map|satell|estim/.test(t) ? 'estimated' : /direct/.test(t) ? 'directory' : 'pending'; } r[k] = typeof v === 'string' ? v.trim() : v; });
    return r;
  }
  function geoRows(g) {
    const rows = []; (g.features || []).forEach((f, i) => {
      if (!f || !f.geometry) return; const pr = mapRow(f.properties || {}); pr._row = i + 1; const t = f.geometry.type; const c = f.geometry.coordinates;
      if (t === 'Point') { pr.lat = c[1]; pr.lng = c[0]; } else if (t === 'Polygon' || t === 'MultiPolygon') {
        const ring = (t === 'Polygon' ? c[0] : c[0][0]).map((p) => [p[1], p[0]]); if (ring.length > 3 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
        pr.polygon = ring; if (pr.lat == null) { pr.lat = +(ring.reduce((a, p) => a + p[0], 0) / ring.length).toFixed(7); pr.lng = +(ring.reduce((a, p) => a + p[1], 0) / ring.length).toFixed(7); }
      } else return;
      if (!pr.name) pr.name = (f.properties && (f.properties.name || f.properties.Name || f.properties.NAME)) || ''; rows.push(pr);
    }); return rows;
  }
  async function readFileRows(file) {
    const name = file.name.toLowerCase();
    if (/\.(geojson|json)$/.test(name)) return geoRows(JSON.parse(await file.text()));
    if (typeof XLSX === 'undefined') throw new Error('The Excel reader is not loaded. Check the internet connection and reload.');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }); const ws = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(ws, { defval: '' }).map((o, i) => { const r = mapRow(o); r._row = i + 2; return r; });
  }
  async function sendRows(rows, mode) {
    const tot = { added: 0, duplicates: 0, invalid: 0, locationPending: 0, boundaries: 0, errors: [] };
    for (let i = 0; i < rows.length; i += 150) { const r = await api.post('/api/industrial/import', { mode, rows: rows.slice(i, i + 150) }); ['added', 'duplicates', 'invalid', 'locationPending', 'boundaries'].forEach((k) => { tot[k] += r[k]; }); tot.errors.push(...r.errors); }
    return tot;
  }
  function importDlg() {
    let rows = [];
    const bg = modal('Import industries', `<p class="muted" style="margin-top:0">Excel (.xlsx), CSV or GeoJSON. Columns are matched by name (Industry Name, Category, Tehsil, Latitude, Longitude, Owner, Plot Area Acres, WASA Connection …). If a row has no GPS it is saved as "Location pending", never guessed. Rows that repeat an existing ID (or the same name in the same tehsil) are skipped.</p>
      <input type="file" id="im-f" accept=".xlsx,.xls,.csv,.geojson,.json"><div id="im-r" style="margin-top:10px"></div><p><a href="#" id="im-t">Download a blank Excel template</a></p>`,
    [{ label: 'Close' }, { label: 'Import now', cls: 'btn-primary', keepOpen: true, onClick: async (b2, btn) => { if (!rows.length) { toast('Choose a file first', 'error'); return; } btn.disabled = true; try { const t = await sendRows(rows, 'commit'); b2.close(); toast(`Imported ${t.added} · skipped ${t.duplicates} duplicates · ${t.invalid} invalid`, 'success'); reload(); } catch (e) { btn.disabled = false; toast(errMsg(e), 'error'); } } }], { wide: true });
    bg.querySelector('#im-t').onclick = (e) => { e.preventDefault(); if (typeof XLSX === 'undefined') return; const hdr = ['Industrial ID (optional)', 'Industry Name', 'Category', 'Subcategory', 'Owner / Company', 'NTN', 'Contact Person', 'Contact Number', 'Address', 'Tehsil', 'Locality', 'Latitude', 'Longitude', 'Plot Area Acres', 'WASA Connection (Yes/No)', 'Daily WASA Supply', 'Other Water Sources', 'Water Meter', 'Wastewater Per Day', 'Internal Drainage (Yes/No)', 'Public Sewer Connection (Yes/No)', 'Effluent Treatment Plant (Yes/No)', 'Treatment Capacity', 'Final Discharge Location', 'Remarks']; const ws = XLSX.utils.aoa_to_sheet([hdr]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Industries'); XLSX.writeFile(wb, 'industrial-import-template.xlsx'); };
    bg.querySelector('#im-f').onchange = async (e) => { const f = e.target.files[0]; const box = bg.querySelector('#im-r'); if (!f) return; box.innerHTML = '<span class="muted">Checking…</span>';
      try { rows = await readFileRows(f); if (!rows.length) { box.innerHTML = '<span style="color:var(--d600)">No usable rows found in this file.</span>'; return; } const t = await sendRows(rows, 'preview');
        box.innerHTML = `<div class="ind-kv"><span>Rows in file</span><b>${rows.length}</b><span>Will be added</span><b>${t.added}</b><span>Duplicates (skipped)</span><b>${t.duplicates}</b><span>Invalid (skipped)</span><b>${t.invalid}</b><span>Location pending (no GPS)</span><b>${t.locationPending}</b><span>With boundary polygon</span><b>${t.boundaries}</b></div>${t.errors.length ? `<details style="margin-top:6px"><summary>Problems (${t.errors.length})</summary><ul style="font-size:.75rem">${t.errors.map((x) => `<li>Row ${x.row}: ${esc(x.error)}</li>`).join('')}</ul></details>` : ''}`; } catch (x) { rows = []; box.innerHTML = `<span style="color:var(--d600)">${esc(errMsg(x))}</span>`; } };
  }
  function exportData(kind) {
    const U = S.units; if (!U.length) { toast('Nothing to export', 'error'); return; }
    const day = new Date().toISOString().slice(0, 10);
    if (kind === 'geojson') {
      const bm = {}; S.bnds.forEach((b) => { bm[b.unitId] = b; }); const feats = [];
      U.forEach((u) => { const pr = { uid: u.uid, name: u.name, category: u.category, tehsil: u.tehsil, status: u.surveyStatus, dataSource: u.dataSource, acres: u.acres, pumps: u.pumpCount };
        if (u.lat != null) feats.push({ type: 'Feature', properties: { ...pr, kind: 'industry' }, geometry: { type: 'Point', coordinates: [u.lng, u.lat] } });
        if (bm[u.id]) { const ring = bm[u.id].polygon.map((p) => [p[1], p[0]]); ring.push(ring[0]); feats.push({ type: 'Feature', properties: { ...pr, kind: 'boundary', areaM2: bm[u.id].areaM2 }, geometry: { type: 'Polygon', coordinates: [ring] } }); } });
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ type: 'FeatureCollection', features: feats })], { type: 'application/geo+json' })); a.download = `industries-${day}.geojson`; a.click(); return;
    }
    if (typeof XLSX === 'undefined') { toast('The Excel writer is not loaded', 'error'); return; }
    const rows = U.map((u) => ({ 'Industrial ID': u.uid, 'Industry Name': u.name, Category: u.category, Subcategory: u.subcategory, 'Owner / Company': u.owner, NTN: u.ntn, 'Contact Person': u.contactPerson, 'Contact Number': u.contactPhone, Address: u.address, Tehsil: u.tehsil, Locality: u.locality, Latitude: u.lat, Longitude: u.lng, 'Location Status': u.locationStatus === 'set' ? 'Set' : 'Pending', 'Operational Status': OPS[u.opStatus], 'Survey Status': STATUS[u.surveyStatus], 'Data Source': SOURCE[u.dataSource], 'Land Area (acres)': u.acres, 'Boundary Drawn': u.hasBoundary ? 'Yes' : 'No', Pumps: u.pumpCount, 'Motor Capacity (HP)': u.hpTotal, 'WASA Connection': u.wasaConnection ? 'Yes' : 'No', 'Daily WASA Supply': u.wasaDailySupply, 'Wastewater Per Day': u.wastewaterDaily, 'Public Sewer Connection': u.publicSewer ? 'Yes' : 'No', 'Treatment Plant': u.etp ? 'Yes' : 'No', 'Final Discharge Location': u.dischargeLocation, Remarks: u.remarks }));
    const ws = XLSX.utils.json_to_sheet(rows); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Industries');
    if (kind === 'csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + XLSX.utils.sheet_to_csv(ws)], { type: 'text/csv' })); a.download = `industries-${day}.csv`; a.click(); } else XLSX.writeFile(wb, `industries-${day}.xlsx`);
  }
  async function loadRef(name) {
    const m = S.map; if (!m) return; if (S.ref[name]) { S.ref[name].remove(); S.ref[name] = null; }
    const r = await api.get('/api/industrial/layers/' + name, {}, { nocache: true }).catch(() => null); if (!r || !r.geojson) return;
    const col = REFL[name][1];
    S.ref[name] = L.geoJSON(r.geojson, { style: () => (name === 'tehsil' ? { color: col, weight: 2, dashArray: '6 4', fill: false } : name === 'roads' ? { color: col, weight: 2 } : { color: col, weight: 2.5 }), pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 4, color: col }), onEachFeature: (f, l) => { const n = f.properties && (f.properties.name || f.properties.Name || f.properties.NAME || f.properties.tehsil); if (n) l.bindTooltip(String(n), { sticky: true }); } });
    const cb = document.getElementById('ly-r-' + name); if (!cb || cb.checked) S.ref[name].addTo(m);
  }
  function fitTehsil(t) {
    if (!t || !S.ref.tehsil) return false; let b = null;
    S.ref.tehsil.eachLayer((l) => { const n = l.feature && l.feature.properties && Object.values(l.feature.properties).map((x) => String(x).toLowerCase()); if (n && n.includes(t.toLowerCase()) && l.getBounds) b = b ? b.extend(l.getBounds()) : L.latLngBounds(l.getBounds().getSouthWest(), l.getBounds().getNorthEast()); });
    if (b) { S.map.fitBounds(b, { padding: [20, 20] }); return true; } return false;
  }
  function layersDlg() {
    const row = (n) => `<tr><td>${esc(REFL[n][0])}</td><td>${S.layers[n] ? `${S.layers[n].features} features<br><span class="muted">${esc(S.layers[n].updatedBy || '')}</span>` : '<span class="muted">No data</span>'}</td><td><label class="btn btn-outline btn-sm" style="margin:0">Upload GeoJSON<input type="file" accept=".geojson,.json" data-up="${n}" hidden></label> ${S.layers[n] ? `<button class="btn btn-outline btn-sm" data-rm="${n}" style="color:var(--d600)">Remove</button>` : ''}</td></tr>`;
    const bg = modal('Reference map layers', `<p class="muted" style="margin-top:0">These layers show data supplied by the department (GeoJSON, coordinates as [longitude, latitude]). Nothing is drawn automatically. Maximum about 1.8 MB per layer; simplify larger files first.</p><table class="tbl"><tbody>${Object.keys(REFL).map(row).join('')}</tbody></table>`, [{ label: 'Close' }], { wide: true });
    bg.querySelectorAll('[data-up]').forEach((i) => { i.onchange = async () => { const f = i.files[0]; if (!f) return; try { const g = JSON.parse(await f.text()); const r = await api.put('/api/industrial/layers/' + i.dataset.up, { geojson: g }); toast(`Saved ${r.features} features`, 'success'); bg.close(); await layerList(); await loadRef(i.dataset.up); layersDlg(); } catch (e) { toast(e instanceof SyntaxError ? 'This file is not valid GeoJSON' : errMsg(e), 'error'); } }; });
    bg.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = async () => { try { await api.del('/api/industrial/layers/' + b.dataset.rm); if (S.ref[b.dataset.rm]) { S.ref[b.dataset.rm].remove(); S.ref[b.dataset.rm] = null; } bg.close(); await layerList(); layersDlg(); } catch (e) { toast(errMsg(e), 'error'); } }; });
  }
  async function layerList() { const r = await api.get('/api/industrial/layers', {}, { nocache: true }).catch(() => ({ items: [] })); S.layers = {}; (r.items || []).forEach((x) => { S.layers[x.name] = x; }); Object.keys(REFL).forEach((n) => { const cb = document.getElementById('ly-r-' + n); if (cb) { cb.disabled = !S.layers[n]; cb.parentNode.querySelector('i').textContent = S.layers[n] ? '' : ' (no data)'; } }); }

  // ---------------- the page ----------------
  RENDER.industrial = async (c) => {
    if (!document.getElementById('ind-css')) { const st = document.createElement('style'); st.id = 'ind-css'; st.textContent = CSS; document.head.appendChild(st); }
    const m0 = await api.get('/api/industrial/me', {}, { nocache: true }).catch(() => null);
    if (!m0 || !m0.can.view) { c.innerHTML = '<div class="card"><p class="muted">You do not have access to this page.</p></div>'; return; }
    S.can = m0.can; S.tehsils = m0.tehsils || []; S.f = S.f || {}; S.sel = null; S.detail = null; S.mode = null; S.edit = null;
    c.innerHTML = `<div id="ind-stats" class="ind-stats"></div>
      <div class="ind-bar">${S.can.edit ? '<button class="btn btn-primary btn-sm" id="in-add"><i class="fa-solid fa-plus"></i> Add industry</button><button class="btn btn-outline btn-sm" id="in-imp">Import</button>' : ''}<select class="input" id="in-exp" style="max-width:110px"><option value="">Export…</option><option value="xlsx">Excel</option><option value="csv">CSV</option><option value="geojson">GeoJSON</option></select>
        <select class="input" id="fl-tehsil"><option value="">All tehsils</option>${S.tehsils.map((t) => `<option ${S.f.tehsil === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <input class="input grow" id="fl-q" placeholder="Search name, ID, category, owner" value="${esc(S.f.q || '')}">
        <select class="input" id="fl-cat"><option value="">All categories</option></select>
        <select class="input" id="fl-st"><option value="">All verification</option>${Object.keys(STATUS).map((s) => `<option value="${s}">${esc(STATUS[s])}</option>`).join('')}</select>
        <select class="input" id="fl-wasa"><option value="">WASA connection: any</option><option value="1">With WASA</option><option value="0">Without WASA</option></select>
        <select class="input" id="fl-src"><option value="">Water source: any</option>${Object.keys(WSRC).map((s) => `<option value="${s}">${esc(WSRC[s])}</option>`).join('')}</select>
        <select class="input" id="fl-pm"><option value="">Pumps: any</option><option value="0">No pump</option><option value="1">1 pump</option><option value="2">2 or more</option></select>
        <span class="muted" id="ind-count"></span></div>
      <div class="ind-wrap" id="ind-wrap"><div id="ind-map"></div>
        <div class="ind-lay" id="ind-lay"><button id="ly-t0"><i class="fa-solid fa-layer-group"></i> Layers</button><div class="bd">
          <label><input type="checkbox" id="ly-b" checked> Industrial boundaries</label><label><input type="checkbox" id="ly-m" checked> Industrial markers</label><label><input type="checkbox" id="ly-t" checked> Tube wells</label><label><input type="checkbox" id="ly-p" checked> Water pumps</label>
          <label><input type="checkbox" id="ly-s" checked> Sewer lines</label><label><input type="checkbox" id="ly-d" checked> Effluent drains</label><label><input type="checkbox" id="ly-ps" checked> Pumping stations</label><label><input type="checkbox" id="ly-o" checked> Outfall locations</label>
          ${Object.keys(REFL).map((n) => `<label><input type="checkbox" id="ly-r-${n}" checked disabled> ${esc(REFL[n][0])}<i class="muted"></i></label>`).join('')}
          <hr style="border:0;border-top:1px solid var(--line);margin:6px 0"><label><input type="radio" name="ly-base" value="map" checked> Normal map</label><label><input type="radio" name="ly-base" value="sat"> Satellite</label>
          ${S.can.edit ? '<button class="btn btn-outline btn-sm" id="ly-mg" style="margin-top:6px;width:100%">Manage map layers…</button>' : ''}
          <div class="note">Pumps and tube wells show from zoom level 14. Tehsil, WASA network and road layers appear when the department's GeoJSON data has been uploaded.</div></div></div>
        <div class="ind-tools"><input class="input" id="ind-loc" placeholder="Search place" style="width:150px;padding:5px 8px"><button class="btn btn-outline btn-sm" id="ind-fs" title="Full screen" style="background:var(--card)"><i class="fa-solid fa-expand"></i></button></div>
        <div class="ind-banner" id="ind-banner"></div><div class="ind-panel" id="ind-panel"></div></div>`;
    stats(); await libs();
    const cats = await api.get('/api/industrial/units', {}, { nocache: true }).then((r) => [...new Set((r.items || []).map((x) => x.category).filter(Boolean))].sort()).catch(() => []);
    const cs = document.getElementById('fl-cat'); cats.forEach((x) => { const o = document.createElement('option'); o.textContent = x; cs.appendChild(o); });
    ['cat', 'st', 'wasa', 'src', 'pm'].forEach((k) => { const key = { cat: 'category', st: 'status', wasa: 'wasa', src: 'source', pm: 'pumps' }[k]; const e = document.getElementById('fl-' + k); e.value = S.f[key] || ''; e.onchange = () => { S.f[key] = e.value; reload(true); }; });
    document.getElementById('fl-tehsil').onchange = (e) => { S.f.tehsil = e.target.value; reload(true).then(() => { if (!fitTehsil(S.f.tehsil)) fit(); }); };
    let tmr; document.getElementById('fl-q').oninput = (e) => { clearTimeout(tmr); tmr = setTimeout(() => { S.f.q = e.target.value.trim(); reload(true); }, 250); };
    const add = document.getElementById('in-add'); if (add) add.onclick = () => unitForm(null);
    const imp = document.getElementById('in-imp'); if (imp) imp.onclick = importDlg;
    document.getElementById('in-exp').onchange = (e) => { if (e.target.value) exportData(e.target.value); e.target.value = ''; };
    // map
    const m = L.map('ind-map', { zoomControl: true, maxZoom: 21 }).setView([31.12, 74.45], 11); S.map = m; if (typeof leaflets !== 'undefined') leaflets.push(m);
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 21, maxNativeZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 18, attribution: 'Esri' });
    if (window.WasaGMap) { try { WasaGMap.enhance(m, osm, null); } catch (e) { /* OSM stays */ } }
    document.getElementById('ly-t0').onclick = () => document.getElementById('ind-lay').classList.toggle('open');
    ['ly-b', 'ly-m', 'ly-t', 'ly-p', 'ly-s', 'ly-d', 'ly-ps', 'ly-o'].forEach((id) => { document.getElementById(id).onchange = paintMap; });
    Object.keys(REFL).forEach((n) => { document.getElementById('ly-r-' + n).onchange = (e) => { if (S.ref[n]) { if (e.target.checked) S.ref[n].addTo(m); else m.removeLayer(S.ref[n]); } }; });
    const mg = document.getElementById('ly-mg'); if (mg) mg.onclick = layersDlg;
    S.ref = {}; layerList().then(() => Object.keys(REFL).forEach((n) => { if (S.layers[n]) loadRef(n); }));
    document.querySelectorAll('[name=ly-base]').forEach((r) => { r.onchange = () => { if (r.value === 'sat') { m.removeLayer(osm); sat.addTo(m); } else { m.removeLayer(sat); osm.addTo(m); } }; });
    m.on('zoomend moveend', labels); m.on('zoomend', paintMap);
    document.getElementById('ind-fs').onclick = () => { const w = document.getElementById('ind-wrap'); w.classList.toggle('fs'); setTimeout(() => m.invalidateSize(), 100); };
    document.getElementById('ind-loc').onkeydown = async (e) => { if (e.key !== 'Enter') return; const t = e.target.value.trim(); if (!t) return; try { const r = await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(t + ', Pakistan'))).json(); if (r[0]) m.flyTo([+r[0].lat, +r[0].lon], 15); else toast('Place not found', 'error'); } catch (x) { toast('Place search is not available now', 'error'); } };
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.mode) endMode(); });
    await reload(true); fit();
    setTimeout(() => m.invalidateSize(), 200);
  };
  function fit() { const m = S.map; if (!m) return; const pts = S.units.filter((u) => u.lat != null).map((u) => [u.lat, u.lng]); S.bnds.forEach((b) => b.polygon.forEach((p) => pts.push(p))); if (pts.length) m.fitBounds(L.latLngBounds(pts), { maxZoom: 15, padding: [30, 30] }); }

  // ---------------- Punjab level only: who may do what ----------------
  RENDER.sp_indacc = async (c) => {
    const r = await api.get('/api/super/industrial-access', {}, { nocache: true }).catch(() => ({ items: [], roles: [], actions: [] }));
    const AL = { view: 'View map and records', edit: 'Add / edit records and pumps', survey: 'Field verification', approve: 'Approve / reject surveys', delete: 'Delete records' };
    c.innerHTML = `<div class="card"><h3>Industrial access</h3><p class="muted">Choose, for each district, which user types may view, edit, verify in the field, approve surveys and delete industrial records. Changes apply at once.</p>
      ${(r.items || []).map((d, i) => `<div class="card" style="margin-top:10px"><h4>${esc(d.name)} <span class="muted">${esc(d.code)}</span></h4><div class="tbl-wrap"><table class="tbl"><thead><tr><th>User type</th>${r.actions.map((a) => `<th>${esc(AL[a])}</th>`).join('')}</tr></thead><tbody>
      ${r.roles.map((ro) => `<tr><td>${esc(ro.label)}</td>${r.actions.map((a) => `<td><input type="checkbox" data-d="${i}" data-a="${a}" data-r="${ro.code}" ${d.access[a].includes(ro.code) ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <button class="btn btn-primary btn-sm" data-save="${i}" style="margin-top:8px">Save</button></div>`).join('')}</div>`;
    c.querySelectorAll('[data-save]').forEach((b) => { b.onclick = async () => {
      const i = +b.dataset.save; const acc = {}; r.actions.forEach((a) => { acc[a] = [...c.querySelectorAll(`[data-d="${i}"][data-a="${a}"]:checked`)].map((x) => x.dataset.r); });
      try { await api.put('/api/super/industrial-access/' + r.items[i].id, { access: acc }); toast('Saved', 'success'); } catch (e) { toast(errMsg(e), 'error'); } }; });
  };
})();
