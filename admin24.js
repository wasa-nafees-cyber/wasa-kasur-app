'use strict';
/* ================= V46: Officer Tracking - routes that follow the ROAD, and a timeline that shows where the officer was =================
   Road line: Google Roads API (snap to roads) for dense traces, Google Directions between far-apart points; if there is no Google key or the
   service refuses, the free OSRM road service is used, and as the last resort the raw positions. Grey/blue/red offline-online marks stay. */
(() => {
  const hv = (a, b) => { const R = 6371000, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r; const x = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
  const gcache = new Map();
  const pathLen = (c) => { let d = 0; for (let i = 1; i < c.length; i++) d += hv(c[i - 1], c[i]); return d; };
  async function googleSnap(seg) {
    const key = await WasaGMap.key(); if (!key || !navigator.onLine) return null;
    const ck = seg.map((p) => p.lat.toFixed(5) + ',' + p.lng.toFixed(5)).join('|'); if (gcache.has(ck)) return gcache.get(ck);
    let sd = 0; for (let i = 1; i < seg.length; i++) sd += hv([seg[i - 1].lat, seg[i - 1].lng], [seg[i].lat, seg[i].lng]);
    const avg = sd / Math.max(1, seg.length - 1); let out = null;
    try {
      if (avg < 250 && seg.length <= 100) {
        const url = 'https://roads.googleapis.com/v1/snapToRoads?interpolate=true&key=' + encodeURIComponent(key) + '&path=' + seg.map((p) => p.lat.toFixed(6) + ',' + p.lng.toFixed(6)).join('|');
        const r = await fetch(url); if (r.ok) { const j = await r.json(); const pts = (j.snappedPoints || []).map((q) => [q.location.latitude, q.location.longitude]); if (pts.length >= 2) { const d = pathLen(pts); if (d >= sd * 0.6 && d <= sd * 3 + 200) out = { coords: pts, dist: d }; } }
      }
      if (!out && (await WasaGMap.ready()) && window.google && google.maps && google.maps.DirectionsService) {
        const ds = new google.maps.DirectionsService(); const pts = seg.length > 25 ? seg.filter((_, i) => i === 0 || i === seg.length - 1 || i % Math.ceil(seg.length / 23) === 0) : seg;
        const res = await ds.route({ origin: { lat: pts[0].lat, lng: pts[0].lng }, destination: { lat: pts[pts.length - 1].lat, lng: pts[pts.length - 1].lng }, waypoints: pts.slice(1, -1).map((p) => ({ location: { lat: p.lat, lng: p.lng }, stopover: false })), travelMode: 'DRIVING' });
        const path = res && res.routes && res.routes[0] && res.routes[0].overview_path; if (path && path.length > 1) { const c = path.map((q) => [q.lat(), q.lng()]); out = { coords: c, dist: pathLen(c) }; }
      }
    } catch (_) { out = null; }
    if (out) gcache.set(ck, out); return out;
  }
  const prev = rtOsrm; window.RT_SNAP = true; // routes follow roads by default; the toggle on the map still switches it off
  rtOsrm = async function (seg) { if (!window.RT_SNAP) return null; const g = await googleSnap(seg); if (g) return g; return prev.apply(this, arguments); };

  // ---- timeline: start, offline/online marks, gaps, end, with street names when Google is available ----
  const tm = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  async function place(p) {
    try { if (WasaGMap.status() === 'ok' && window.google && google.maps.Geocoder) { const r = await new google.maps.Geocoder().geocode({ location: { lat: p.lat, lng: p.lng } }); const a = r && r.results && r.results[0]; if (a) return a.formatted_address.split(',').slice(0, 3).join(','); } } catch (_) { /* fall through */ }
    return p.lat.toFixed(5) + ', ' + p.lng.toFixed(5);
  }
  const d0 = rtDraw;
  rtDraw = async function (pts, layer) {
    const r = await d0.apply(this, arguments);
    try { await timeline(pts, r); } catch (_) { /* the timeline is extra information */ }
    return r;
  };
  async function timeline(pts, r) {
    const go = document.getElementById('rt-go'); const card = go && go.closest('.card'); if (!card) return;
    let box = document.getElementById('rt-tl'); if (!box) { box = document.createElement('div'); box.id = 'rt-tl'; box.style.marginTop = '12px'; card.appendChild(box); }
    if (!pts || pts.length < 2) { box.innerHTML = ''; return; }
    const ev = [{ t: pts[0].at, k: 'Started', p: pts[0] }];
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].at - pts[i - 1].at > 45 * 60000) ev.push({ t: pts[i - 1].at, k: 'No position received until ' + tm(pts[i].at), p: pts[i - 1] });
      if (pts[i].off && !pts[i - 1].off) ev.push({ t: pts[i].at, k: 'Went offline', p: pts[i] });
      if (!pts[i].off && pts[i - 1].off) ev.push({ t: pts[i].at, k: 'Back online', p: pts[i] });
    }
    ev.push({ t: pts[pts.length - 1].at, k: 'Last position', p: pts[pts.length - 1] });
    const list = ev.length > 14 ? [...ev.slice(0, 7), ...ev.slice(-7)] : ev;
    const names = await Promise.all(list.map((e) => place(e.p)));
    // where the time was spent: the areas/zones drawn in Settings (Zones, Sub-zones & Areas > boundaries)
    let spent = ''; try {
      await loadBoundaries(); const acc = {};
      for (let i = 1; i < pts.length; i++) { const dt = Math.min(pts[i].at - pts[i - 1].at, 10 * 60000); const b = boundaryOf(pts[i - 1].lat, pts[i - 1].lng); const nm = b.area || b.subzone || b.zone || 'Outside the drawn boundaries'; acc[nm] = (acc[nm] || 0) + dt; }
      const rows = Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 6); const tot = rows.reduce((a, x) => a + x[1], 0) || 1;
      spent = `<h4 style="margin:14px 0 6px">Time by area</h4><ul style="margin:0;padding-left:20px">${rows.map(([n, v]) => `<li>${esc(n)} · <b>${Math.round(v / 60000)} min</b> (${Math.round(v / tot * 100)}%)</li>`).join('')}</ul>`;
    } catch (_) { /* boundaries are optional */ }
    const km = ((r && r.dist) || 0) / 1000;
    box.innerHTML = `<h4 style="margin:0 0 8px">Timeline</h4><p class="muted" style="margin:0 0 8px">${esc(tm(pts[0].at))} to ${esc(tm(pts[pts.length - 1].at))} · ${km.toFixed(1)} km${r && r.road ? ' along roads' : ''}${WasaGMap.status() === 'ok' ? '' : ' · street names need the Google Map key (Settings > Google Map)'}</p><ol style="margin:0;padding-left:20px">${list.map((e, i) => `<li style="margin:4px 0"><b>${esc(tm(e.t))}</b> · ${esc(e.k)} · <span class="muted">${esc(names[i])}</span></li>`).join('')}</ol>${spent}`;
  }
})();
