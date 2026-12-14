/* admin7.js - V14: dropdowns that always open above everything, filter chips, targets preview, road-following route. Loaded after admin6.js. */
'use strict';

/* ---------- 1) Filter dropdowns: open on top of every card and map (portal), bottom sheet on phones ---------- */
(function () {
  const isPhone = () => window.innerWidth < 700;
  let backdrop = null; let openId = null;
  function place(d, box) {
    const r = d.getBoundingClientRect();
    if (isPhone()) { box.classList.add('sheet'); box.style.cssText = ''; return; }
    box.classList.remove('sheet');
    const w = Math.min(Math.max(r.width, 260), window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    const below = window.innerHeight - r.bottom - 12; const above = r.top - 12;
    const up = below < 240 && above > below; const room = Math.max(160, up ? above : below);
    box.style.cssText = `position:fixed;left:${left}px;width:${w}px;max-height:${Math.min(room, 420)}px;${up ? `bottom:${window.innerHeight - r.top + 6}px;top:auto;` : `top:${r.bottom + 6}px;bottom:auto;`}`;
  }
  function head(id, box) {
    if (!isPhone() || box.querySelector('.ms-head')) return;
    const m = MS[id]; const h = document.createElement('div'); h.className = 'ms-head';
    h.innerHTML = `<b>${esc(m ? m.label.replace(/^All /, '') : '')}</b><button type="button" class="btn btn-primary btn-sm" onclick="msClose('${id}')">Done</button>`;
    box.insertBefore(h, box.firstChild);
  }
  window.msClose = (id) => { const d = document.getElementById('ms-' + id); if (d) d.open = false; };
  document.addEventListener('toggle', (e) => {
    const d = e.target; if (!d || !d.matches || !d.matches('details.msel')) return;
    const id = d.id.slice(3); const box = document.getElementById('ms-' + id + '-b'); if (!box) return;
    if (d.open) {
      document.querySelectorAll('details.msel[open]').forEach((o) => { if (o !== d) o.open = false; });
      document.body.appendChild(box); box.classList.add('pop'); openId = id;
      box.onclick = (ev) => ev.stopPropagation(); box.onmousedown = (ev) => ev.stopPropagation();
      place(d, box); head(id, box);
      if (isPhone()) { backdrop = document.createElement('div'); backdrop.className = 'ms-backdrop'; backdrop.onclick = () => { d.open = false; }; document.body.appendChild(backdrop); document.body.classList.add('ms-lock'); }
    } else if (box.classList.contains('pop')) {
      box.classList.remove('pop', 'sheet'); box.style.cssText = ''; d.appendChild(box); if (openId === id) openId = null;
      if (backdrop) { backdrop.remove(); backdrop = null; } document.body.classList.remove('ms-lock');
    }
  }, true);
  const reflow = () => { if (!openId) return; const d = document.getElementById('ms-' + openId); const box = document.getElementById('ms-' + openId + '-b'); if (d && box && box.classList.contains('pop')) place(d, box); };
  window.addEventListener('resize', reflow); window.addEventListener('scroll', reflow, true);
  // a re-render of the page must not leave a dropdown stuck on the screen
  new MutationObserver(() => { document.querySelectorAll('body > .msel-box.pop').forEach((b) => { const id = b.id.slice(3, -2); if (!document.getElementById('ms-' + id)) { b.remove(); if (backdrop) { backdrop.remove(); backdrop = null; } document.body.classList.remove('ms-lock'); } }); }).observe(document.getElementById('content') || document.body, { childList: true, subtree: false });

  // chip text: "Towns · 254" and a tinted chip when a filter is active; the header of the sheet is refreshed after every repaint
  const _paint = msPaint;
  msPaint = function (id) {
    _paint(id); const m = MS[id]; const d = document.getElementById('ms-' + id); const t = document.getElementById('ms-' + id + '-t'); if (!m || !d || !t) return;
    const nm = m.label.replace(/^All /, ''); const cap = nm.charAt(0).toUpperCase() + nm.slice(1);
    if (m.sel.size > 1) t.textContent = cap + ' · ' + m.sel.size; d.classList.toggle('on', m.sel.size > 0);
    const box = document.getElementById('ms-' + id + '-b'); if (box && box.classList.contains('pop')) head(id, box);
  };
})();

/* ---------- 2) Targets: live count + bill amount for a zone / sub-zone / town or for an Excel of consumer numbers ---------- */
const _tgR7 = RENDER.targets;
let tgPrev = () => {};
RENDER.targets = async (c) => {
  await _tgR7(c); const host = document.getElementById('ms-tga'); if (!host || document.getElementById('tg-prev')) return;
  host.parentNode.insertAdjacentHTML('afterend', '<div id="tg-prev" class="tg-prev" hidden></div>');
  const box = document.getElementById('tg-prev'); let seq = 0;
  tgPrev = debounce(async () => {
    const my = ++seq; const g = tgGeo();
    if (!TG.nos.length && !g.zone.length && !g.subzone.length && !g.area.length) { box.hidden = true; return; }
    try {
      const r = await api.post('/api/target-sets/preview', { consumerNos: TG.nos, zone: g.zone, subzone: g.subzone, area: g.area }); if (my !== seq || !document.getElementById('tg-prev')) return;
      const miss = TG.nos.length && r.requested > r.consumers ? ` <span class="muted">(${num(r.requested - r.consumers)} numbers are not in the consumer data)</span>` : '';
      box.hidden = false; box.innerHTML = `<div><span>Consumers (bills)</span><b>${num(r.consumers)}</b></div><div><span>Bill amount</span><b>Rs ${num(r.billed)}</b></div><div><span>Already recovered</span><b>Rs ${num(r.paid)}</b></div><div><span>Balance</span><b>Rs ${num(r.balance)}</b></div>${miss}`;
    } catch (_) { box.hidden = true; }
  }, 250);
  const fi = document.getElementById('tg-file-i'); if (fi) new MutationObserver(() => tgPrev()).observe(fi, { childList: true, characterData: true, subtree: true });
};

/* ---------- 3) Officer route: follows the real road. Points recorded offline are shown in grey (online = blue) and the offline period is marked ---------- */
const OSRM_HOSTS = ['https://router.project-osrm.org', 'https://routing.openstreetmap.de/routed-car'];
const rtCache = new Map();
async function osrmGet(path) {
  for (const h of OSRM_HOSTS) {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 10000);
    try { const r = await (await fetch(h + path, { signal: ctl.signal })).json(); if (r && r.code === 'Ok') return r; } catch (_) { /* try next server */ } finally { clearTimeout(to); }
  }
  return null;
}
const cstr = (a) => a.map((p) => p.lng.toFixed(6) + ',' + p.lat.toFixed(6)).join(';');
/* Road line for a run of positions: 1) snap the trace to the road network, 2) if the points are far apart (or snapping fails) route along roads from point to point. Never a plain straight line unless both services are unreachable. */
async function rtOsrm(seg) {
  const key = seg.map((p) => p.lat.toFixed(5) + ',' + p.lng.toFixed(5)).join('|'); if (rtCache.has(key)) return rtCache.get(key);
  const straight = []; for (let i = 1; i < seg.length; i++) straight.push(hav([seg[i - 1].lat, seg[i - 1].lng], [seg[i].lat, seg[i].lng])); const sd = straight.reduce((a, v) => a + v, 0);
  const avg = sd / Math.max(1, straight.length); let out = null;
  if (avg < 250) { // dense trace: map matching follows the exact road
    const r = await osrmGet('/match/v1/driving/' + cstr(seg) + '?geometries=geojson&overview=full&gaps=ignore&tidy=true&radiuses=' + seg.map(() => 60).join(';'));
    if (r && r.matchings) { const good = r.matchings.filter((m) => m.confidence >= 0.2); const d = good.reduce((a, m) => a + m.distance, 0);
      if (good.length && d >= sd * 0.6) out = { coords: good.flatMap((m) => m.geometry.coordinates.map((q) => [q[1], q[0]])), dist: d }; }
  }
  if (!out) { // sparse trace: drive along roads from one recorded position to the next
    const r = await osrmGet('/route/v1/driving/' + cstr(seg) + '?geometries=geojson&overview=full&continue_straight=false');
    if (r && r.routes && r.routes[0]) out = { coords: r.routes[0].geometry.coordinates.map((q) => [q[1], q[0]]), dist: r.routes[0].distance };
  }
  if (out) rtCache.set(key, out); return out;
}
async function rtDraw(pts, layer) {
  /* Canvas renderer: the road line is repainted by Leaflet on every move / zoom, so it can never be left behind while the map slides. */
  const mp = layer && layer._map; const RD = mp ? (mp._rtR || (mp._rtR = L.canvas({ padding: 0.6 }).addTo(mp))) : undefined; if (mp) mp.invalidateSize();
  const PL = (ll, o) => L.polyline(ll, Object.assign({ renderer: RD }, o));
  const km = (a, b) => hav([a.lat, a.lng], [b.lat, b.lng]);
  const segs = []; let cur = [pts[0]];
  for (let i = 1; i < pts.length; i++) { if (pts[i].at - pts[i - 1].at > 45 * 60000 || km(pts[i - 1], pts[i]) > 25000) { segs.push(cur); cur = []; } cur.push(pts[i]); }
  segs.push(cur);
  const all = []; let total = 0; let snapped = 0; let rawN = 0;
  for (let k = 0; k < segs.length; k++) {
    const seg = segs[k]; if (seg.length < 2) continue;
    if (k > 0 && segs[k - 1].length) { const a = segs[k - 1][segs[k - 1].length - 1]; const b = seg[0]; PL(((await rtOsrm([a, b])) || { coords: [[a.lat, a.lng], [b.lat, b.lng]] }).coords, { color: '#94A3B8', weight: 4, dashArray: '2 8', opacity: 0.9 }).addTo(layer).bindTooltip('No position between ' + new Date(a.at).toLocaleTimeString() + ' and ' + new Date(b.at).toLocaleTimeString()); }
    // split into runs of online / offline points so that grey (offline) and blue (online) never mix in one piece of line
    const runs = []; let rs = 0;
    for (let i = 1; i <= seg.length; i++) { if (i === seg.length || !!seg[i].off !== !!seg[rs].off) { runs.push(seg.slice(Math.max(0, rs - (rs > 0 ? 1 : 0)), i)); rs = i; } }
    for (const run of runs) for (let i = 0; i < run.length - 1; i += 79) { // chunks of 80 points, each chunk shares its last point with the next
      const part = run.slice(i, i + 80); if (part.length < 2) continue;
      const off = part.filter((p) => p.off).length > part.length / 2; const color = off ? '#6B7280' : '#1A56DB';
      const m = await rtOsrm(part);
      if (m) { snapped++; total += m.dist; PL(m.coords, { color, weight: 4, opacity: 0.88, dashArray: off ? '10 6' : null }).addTo(layer); all.push(...m.coords); }
      else { rawN++; const line = part.map((p) => [p.lat, p.lng]); for (let j = 1; j < part.length; j++) total += km(part[j - 1], part[j]); PL(line, { color, weight: 3, opacity: 0.8, dashArray: off ? '10 6' : null }).addTo(layer); all.push(...line); }
    }
  }
  // where the phone lost / regained the signal (taken from the points the phone recorded offline)
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].off && (i === 0 || !pts[i - 1].off)) L.circleMarker([pts[i].lat, pts[i].lng], { radius: 8, color: '#fff', fillColor: '#64748B', fillOpacity: 1, weight: 2 }).addTo(layer).bindTooltip('Offline from ' + new Date(pts[i].at).toLocaleTimeString());
    if (pts[i].off && (i === pts.length - 1 || !pts[i + 1].off)) L.circleMarker([pts[i].lat, pts[i].lng], { radius: 8, color: '#fff', fillColor: '#0EA5E9', fillOpacity: 1, weight: 2 }).addTo(layer).bindTooltip('Back online ' + new Date(pts[Math.min(i + 1, pts.length - 1)].at).toLocaleTimeString());
  }
  return { line: all.length ? all : pts.map((p) => [p.lat, p.lng]), road: snapped > 0 && rawN === 0, dist: total };
}

/* ---------- 4) Dashboard report (Excel / Word / PowerPoint): delivered bills by zone > sub-zone > town, plus what every officer did. Follows the dashboard filters. ---------- */
const _dbR7 = RENDER.dashboard;
RENDER.dashboard = async (c) => {
  await _dbR7(c); const r = document.getElementById('d-reset'); if (!r || document.getElementById('d-rep')) return;
  const w = document.createElement('span'); w.id = 'd-rep'; w.innerHTML = amenu('Download report', [['Excel (.xlsx)', "dbReport('xlsx')"], ['Word (.doc)', "dbReport('doc')"], ['PowerPoint (.pptx)', "dbReport('pptx')"]]);
  r.parentNode.insertBefore(w, r.nextSibling);
  const w2 = document.createElement('span'); w2.id = 'd-orep'; w2.innerHTML = amenu('Officers report', [['Excel (.xlsx)', "offReport('xlsx')"], ['Word (.doc)', "offReport('doc')"], ['PowerPoint (.pptx)', "offReport('pptx')"]]);
  w.parentNode.insertBefore(w2, w.nextSibling);
};
const dbCols = ['Bills delivered', 'Bills paid', 'Pending payment', 'Billed (Rs)', 'Recovered (Rs)', 'Balance (Rs)'];
const dbVals = (x) => [x.delivered, x.paidCount, x.delivered - x.paidCount, x.billed, x.paid, x.balance];
function dbTree(geo) {
  const M = () => ({ delivered: 0, paidCount: 0, billed: 0, paid: 0, balance: 0 }); const add = (o, r) => { for (const k of Object.keys(M())) o[k] += Number(r[k]) || 0; };
  const zs = new Map();
  geo.forEach((g) => {
    const zn = g.z || '(not set)', sn = g.s || '(not set)', an = g.a || '(not set)';
    if (!zs.has(zn)) zs.set(zn, Object.assign({ name: zn, subs: new Map() }, M())); const z = zs.get(zn); add(z, g);
    if (!z.subs.has(sn)) z.subs.set(sn, Object.assign({ name: sn, areas: new Map() }, M())); const sb = z.subs.get(sn); add(sb, g);
    if (!sb.areas.has(an)) sb.areas.set(an, Object.assign({ name: an }, M())); add(sb.areas.get(an), g);
  });
  const nat = (a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true });
  return [...zs.values()].sort(nat).map((z) => Object.assign(z, { subs: [...z.subs.values()].sort(nat).map((s) => Object.assign(s, { areas: [...s.areas.values()].sort(nat) })) }));
}
async function dbReport(kind) {
  const q = Object.assign({ zone: msVal('dzone'), subzone: msVal('dsub'), area: msVal('darea'), team: msVal('dteam'), officers: msVal('doff') }, rangeFor($('#d-range').value, $('#d-from').value, $('#d-to').value));
  toast('Preparing the report...', 'info');
  const r = await guard(() => api.get('/api/dashboard/report', q)); if (!r) return;
  const tree = dbTree(r.geo); const forms = r.forms || []; const pf = {}; (r.perForm || []).forEach((x) => { (pf[x.id] = pf[x.id] || {})[x.k] = x.n; });
  const used = forms.filter((f) => r.officers.some((o) => (pf[o.id] || {})[f.k]));
  const offCols = ['Total activities', 'Bills delivered', 'Consumers served', 'Recoveries entered', 'Recovery amount (Rs)', 'Visits', ...used.map((f) => f.n)];
  const offVals = (o) => [o.total, o.delivered, o.consumersServed, o.recoveries, o.recoveryAmount, o.visits, ...used.map((f) => (pf[o.id] || {})[f.k] || 0)];
  const tot = tree.reduce((a, z) => a.map((v, i) => v + dbVals(z)[i]), [0, 0, 0, 0, 0, 0]);
  const stamp = new Date().toLocaleDateString('en-GB'); const rl = $('#d-range'); const period = rl.options[rl.selectedIndex].text;
  const filt = [msVal('dzone') && 'Zone: ' + msVal('dzone'), msVal('dsub') && 'Sub-zone: ' + msVal('dsub'), msVal('darea') && 'Town: ' + msVal('darea'), msVal('dteam') && 'Team: ' + msVal('dteam'), 'Period: ' + period].filter(Boolean).join('  |  ');
  const rowOf = (o, x) => Object.assign(o, Object.fromEntries(dbCols.map((c, i) => [c, dbVals(x)[i]])));
  if (kind === 'xlsx') {
    const wb = XLSX.utils.book_new(); const sheet = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Note: 'No data for the selected filters' }]), name);
    sheet('Summary', [Object.assign({ Report: 'Delivered bills', Filters: filt }, Object.fromEntries(dbCols.map((c, i) => [c, tot[i]])))]);
    sheet('Zones', tree.map((z) => rowOf({ Zone: z.name }, z)));
    sheet('Sub-zones', tree.flatMap((z) => z.subs.map((s) => rowOf({ Zone: z.name, 'Sub-zone': s.name }, s))));
    sheet('Towns', tree.flatMap((z) => z.subs.flatMap((s) => s.areas.map((a) => rowOf({ Zone: z.name, 'Sub-zone': s.name, Town: a.name }, a)))));
    sheet('Officers', r.officers.map((o) => Object.assign({ Officer: o.name }, Object.fromEntries(offCols.map((c, i) => [c, offVals(o)[i]])))));
    XLSX.writeFile(wb, 'WASA_Kasur_Dashboard_Report.xlsx'); return;
  }
  const tbl = (head, rows) => `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map((rw) => `<tr>${rw.map((v, i) => `<td${i ? ' class="n"' : ''}>${typeof v === 'number' ? num(v) : esc(v)}</td>`).join('')}</tr>`).join('')}</table>`;
  if (kind === 'doc') {
    let h = `<html><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial;color:#1f2937}h1{color:#0F2A3A;border-bottom:3px solid #14B8A6;padding-bottom:6px}h2{color:#0F2A3A;margin-top:22px}h3{color:#334155}table{border-collapse:collapse;width:100%;margin:8px 0}th{background:#0F2A3A;color:#fff;padding:6px;text-align:left;font-size:10pt}td{border:1px solid #cbd5e1;padding:5px;font-size:10pt}td.n{text-align:right}.m{color:#64748b}</style></head><body><h1>WASA Kasur - Delivered Bills Report</h1><p class="m">${esc(filt)}<br>Generated ${stamp}</p>`;
    h += `<h2>Summary</h2>${tbl(dbCols, [tot])}<h2>Zones</h2>${tbl(['Zone', ...dbCols], tree.map((z) => [z.name, ...dbVals(z)]))}`;
    tree.forEach((z) => { h += `<h2>${esc(z.name)}</h2>${tbl(['Sub-zone', ...dbCols], z.subs.map((s) => [s.name, ...dbVals(s)]))}`; z.subs.forEach((s) => { h += `<h3>${esc(z.name)} › ${esc(s.name)}</h3>${tbl(['Town', ...dbCols], s.areas.map((a) => [a.name, ...dbVals(a)]))}`; }); });
    h += `<h2>Officers</h2>${tbl(['Officer', ...offCols], r.officers.map((o) => [o.name, ...offVals(o)]))}`;
    const blob = new Blob(['﻿' + h + '</body></html>'], { type: 'application/msword' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'WASA_Kasur_Dashboard_Report.doc'; a.click(); return;
  }
  if (typeof PptxGenJS === 'undefined') { toast('PowerPoint library could not load (needs internet). Try again.', 'error'); return; }
  const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; const NAVY = '0F2A3A';
  const head = (s, title, sub) => { s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: NAVY } }); s.addText(title, { x: 0.4, y: 0.12, w: 10.5, h: 0.66, fontSize: 24, bold: true, color: 'FFFFFF' }); s.addText('WASA Kasur', { x: 10.6, y: 0.2, w: 2.4, h: 0.5, fontSize: 14, color: '6EE7C8', align: 'right' }); if (sub) s.addText(sub, { x: 0.4, y: 0.95, w: 12.5, h: 0.4, fontSize: 12, color: '64748B' }); };
  const tab = (s, hd, rows, fs) => s.addTable([hd.map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } })), ...rows.map((rw) => rw.map((v, i) => ({ text: typeof v === 'number' ? num(v) : String(v), options: { align: i ? 'right' : 'left' } })))], { x: 0.4, y: 1.5, w: 12.5, fontSize: fs || 11, border: { type: 'solid', color: 'CBD5E1', pt: 0.5 } });
  let s = p.addSlide(); s.background = { color: NAVY }; s.addText('Delivered Bills Report', { x: 0.7, y: 2.3, w: 12, h: 1, fontSize: 40, bold: true, color: 'FFFFFF' }); s.addText('WASA Kasur · ' + stamp, { x: 0.7, y: 3.4, w: 12, h: 0.5, fontSize: 20, color: '6EE7C8' }); s.addText(filt, { x: 0.7, y: 4, w: 12, h: 0.6, fontSize: 14, color: 'CBD5E1' });
  s = p.addSlide(); head(s, 'Summary', filt); tab(s, dbCols, [tot], 14);
  for (let i = 0; i < Math.max(1, tree.length); i += 15) { s = p.addSlide(); head(s, 'Zones', `${tree.length} zones`); tab(s, ['Zone', ...dbCols], tree.slice(i, i + 15).map((z) => [z.name, ...dbVals(z)])); }
  tree.forEach((z) => { for (let i = 0; i < z.subs.length; i += 15) { s = p.addSlide(); head(s, 'Zone: ' + z.name, `${z.subs.length} sub-zones`); tab(s, ['Sub-zone', ...dbCols], z.subs.slice(i, i + 15).map((x) => [x.name, ...dbVals(x)])); }
    z.subs.forEach((sz) => { for (let i = 0; i < sz.areas.length; i += 15) { const s2 = p.addSlide(); head(s2, `${z.name} › ${sz.name}`, `${sz.areas.length} towns`); tab(s2, ['Town', ...dbCols], sz.areas.slice(i, i + 15).map((x) => [x.name, ...dbVals(x)])); } }); });
  const oc = ['Officer', 'Activities', 'Bills delivered', 'Consumers served', 'Recoveries', 'Recovery (Rs)', 'Visits'];
  for (let i = 0; i < Math.max(1, r.officers.length); i += 14) { s = p.addSlide(); head(s, 'Officers', `${r.officers.length} officers`); tab(s, oc, r.officers.slice(i, i + 14).map((o) => [o.name, o.total, o.delivered, o.consumersServed, o.recoveries, o.recoveryAmount, o.visits])); }
  p.writeFile({ fileName: 'WASA_Kasur_Dashboard_Report.pptx' });
}


/* ---------- 5) Officers report (Excel / Word / PowerPoint): per officer - bills delivered, visits, bills paid, connections cut, other work; and per officer by zone > sub-zone > town. Follows the dashboard filters. ---------- */
async function offReport(kind) {
  const q = Object.assign({ zone: msVal('dzone'), subzone: msVal('dsub'), area: msVal('darea'), team: msVal('dteam'), officers: msVal('doff') }, rangeFor($('#d-range').value, $('#d-from').value, $('#d-to').value));
  toast('Preparing the officers report...', 'info');
  const r = await guard(() => api.get('/api/officers/report', q)); if (!r) return;
  const K = ['delivery', 'visit', 'recovery', 'cut', 'other'];
  const blank = () => ({ delivery: 0, visit: 0, recovery: 0, cut: 0, other: 0, amount: 0, total: 0 });
  const put = (o, x) => { const k = K.includes(x.kind) ? x.kind : 'other'; o[k] += k === 'delivery' || k === 'visit' ? (Number(x.consumers) || Number(x.n) || 0) : (Number(x.n) || 0); o.total += Number(x.n) || 0; if (k === 'recovery') o.amount += Number(x.amount) || 0; };
  const offs = new Map(); (r.tot || []).forEach((x) => { if (!offs.has(x.id)) offs.set(x.id, Object.assign({ id: x.id, name: x.name || '(unknown)' }, blank())); put(offs.get(x.id), x); });
  const pf = {}; (r.perForm || []).forEach((x) => { (pf[x.id] = pf[x.id] || {})[x.k] = x.n; });
  const used = (r.forms || []).filter((f) => [...offs.keys()].some((id) => (pf[id] || {})[f.k]));
  const list = [...offs.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const cols = ['Total activities', 'Bills delivered', 'Properties visited', 'Bills paid (entries)', 'Recovery amount (Rs)', 'Connections cut', 'Other activities', ...used.map((f) => f.n)];
  const vals = (o) => [o.total, o.delivery, o.visit, o.recovery, o.amount, o.cut, o.other, ...used.map((f) => (pf[o.id] || {})[f.k] || 0)];
  const gcols = ['Bills delivered', 'Properties visited', 'Bills paid (entries)', 'Recovery amount (Rs)', 'Connections cut', 'Other activities'];
  const gv = (o) => [o.delivery, o.visit, o.recovery, o.amount, o.cut, o.other];
  const gm = new Map(); (r.geo || []).forEach((x) => { const key = [x.id, x.z, x.s, x.t].join('|'); if (!gm.has(key)) gm.set(key, Object.assign({ id: x.id, z: x.z || '(not set)', s: x.s || '(not set)', t: x.t || '(not set)' }, blank())); put(gm.get(key), x); });
  const nm = (id) => (offs.get(id) || {}).name || '';
  const geoRows = [...gm.values()].sort((a, b) => nm(a.id).localeCompare(nm(b.id)) || a.z.localeCompare(b.z) || a.s.localeCompare(b.s) || a.t.localeCompare(b.t, undefined, { numeric: true }));
  const rl = $('#d-range'); const period = rl.options[rl.selectedIndex].text; const stamp = new Date().toLocaleDateString('en-GB');
  const filt = [msVal('dzone') && 'Zone: ' + msVal('dzone'), msVal('dsub') && 'Sub-zone: ' + msVal('dsub'), msVal('darea') && 'Town: ' + msVal('darea'), msVal('dteam') && 'Team: ' + msVal('dteam'), 'Period: ' + period].filter(Boolean).join('  |  ');
  if (kind === 'xlsx') {
    const wb = XLSX.utils.book_new(); const sheet = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Note: 'No data for the selected filters' }]), name);
    sheet('Officers', list.map((o) => Object.assign({ Officer: o.name }, Object.fromEntries(cols.map((c, i) => [c, vals(o)[i]])))));
    sheet('Officer by area', geoRows.map((o) => Object.assign({ Officer: nm(o.id), Zone: o.z, 'Sub-zone': o.s, Town: o.t }, Object.fromEntries(gcols.map((c, i) => [c, gv(o)[i]])))));
    sheet('Filters', [{ Report: 'Officers report', Filters: filt, Date: stamp }]);
    XLSX.writeFile(wb, 'WASA_Kasur_Officers_Report.xlsx'); return;
  }
  const tbl = (head, rows) => `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map((rw) => `<tr>${rw.map((v, i) => `<td${typeof v === 'number' ? ' class="n"' : ''}>${typeof v === 'number' ? num(v) : esc(v)}</td>`).join('')}</tr>`).join('')}</table>`;
  if (kind === 'doc') {
    let h = `<html><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial;color:#1f2937}h1{color:#0F2A3A;border-bottom:3px solid #14B8A6;padding-bottom:6px}h2{color:#0F2A3A;margin-top:22px}table{border-collapse:collapse;width:100%;font-size:10pt;margin:6px 0}th{background:#0F2A3A;color:#fff;padding:5px;text-align:left}td{border:1px solid #CBD5E1;padding:4px}td.n{text-align:right}</style></head><body><h1>WASA Kasur - Officers Report</h1><p>${esc(filt)}<br>Prepared: ${stamp}</p>`;
    h += `<h2>Officers</h2>${tbl(['Officer', ...cols], list.map((o) => [o.name, ...vals(o)]))}`;
    list.forEach((o) => { const g = geoRows.filter((x) => x.id === o.id); if (g.length) h += `<h2>${esc(o.name)} - by area</h2>${tbl(['Zone', 'Sub-zone', 'Town', ...gcols], g.map((x) => [x.z, x.s, x.t, ...gv(x)]))}`; });
    const blob = new Blob(['\ufeff' + h + '</body></html>'], { type: 'application/msword' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'WASA_Kasur_Officers_Report.doc'; a.click(); return;
  }
  if (typeof PptxGenJS === 'undefined') { toast('PowerPoint library could not load (needs internet). Try again.', 'error'); return; }
  const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; const NAVY = '0F2A3A';
  const head = (s, title, sub) => { s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: NAVY } }); s.addText(title, { x: 0.4, y: 0.12, w: 10.5, h: 0.66, fontSize: 22, bold: true, color: 'FFFFFF' }); s.addText('WASA Kasur', { x: 10.6, y: 0.2, w: 2.4, h: 0.5, fontSize: 14, color: '5EEAD4', align: 'right' }); if (sub) s.addText(sub, { x: 0.4, y: 1.0, w: 12.5, h: 0.4, fontSize: 12, color: '64748B' }); };
  const tab = (s, hd, rows) => s.addTable([hd.map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } })), ...rows.map((rw) => rw.map((v) => ({ text: typeof v === 'number' ? num(v) : String(v), options: { align: typeof v === 'number' ? 'right' : 'left' } })))], { x: 0.4, y: 1.5, w: 12.5, fontSize: 11, border: { type: 'solid', color: 'CBD5E1', pt: 0.5 } });
  let s = p.addSlide(); s.background = { color: NAVY }; s.addText('Officers Report', { x: 0.7, y: 2.3, w: 12, h: 1, fontSize: 40, bold: true, color: 'FFFFFF' }); s.addText('WASA Kasur · ' + stamp, { x: 0.7, y: 3.4, w: 12, h: 0.5, fontSize: 20, color: '5EEAD4' }); s.addText(filt, { x: 0.7, y: 4.1, w: 12, h: 0.6, fontSize: 14, color: 'CBD5E1' });
  const oc = ['Officer', 'Delivered', 'Visited', 'Bills paid', 'Recovery (Rs)', 'Cut', 'Other'];
  for (let i = 0; i < Math.max(1, list.length); i += 14) { s = p.addSlide(); head(s, 'Officers', `${list.length} officers`); tab(s, oc, list.slice(i, i + 14).map((o) => [o.name, o.delivery, o.visit, o.recovery, o.amount, o.cut, o.other])); }
  list.forEach((o) => { const g = geoRows.filter((x) => x.id === o.id); for (let i = 0; i < g.length; i += 13) { s = p.addSlide(); head(s, o.name + ' - by area', 'Delivered ' + o.delivery + ' · Visited ' + o.visit + ' · Paid ' + o.recovery + ' · Cut ' + o.cut); tab(s, ['Zone', 'Sub-zone', 'Town', 'Delivered', 'Visited', 'Paid', 'Recovery (Rs)', 'Cut', 'Other'], g.slice(i, i + 13).map((x) => [x.z, x.s, x.t, x.delivery, x.visit, x.recovery, x.amount, x.cut, x.other])); } });
  p.writeFile({ fileName: 'WASA_Kasur_Officers_Report.pptx' });
}
