'use strict';
/* ================= V27 Part 4: Officer Tracking =================
   - the upper live map is gone: the officer list stays and picking an officer opens his route on the one map below
   - route history for a date range (max 31 days, requested one day at a time)
   - blue = positions sent live, red = positions recorded offline and synced later
   - every recorded point can be clicked: time, latitude / longitude, accuracy, source
   - an honest note about what a web app can and cannot track */
(() => {
  const DAY = 86400000;
  const l0 = RENDER.livemap;
  RENDER.livemap = async function (c) {
    await l0.apply(this, arguments);
    const up = document.getElementById('trk-map'); const upCard = up && up.closest('.card'); const two = upCard && upCard.parentNode;
    if (upCard) { upCard.style.display = 'none'; if (two) two.style.gridTemplateColumns = '1fr'; }
    /* officer list -> choose that officer in the route tool below */
    /* the officers list card is gone: officers are chosen in the Route history box below, one date only */
    const list = document.getElementById('trk-list'); const lc = list && list.closest('.card'); if (lc) lc.style.display = 'none';
    const day = document.getElementById('rt-day'); if (!day) return;
    const info = document.getElementById('rt-info');
    if (info && !document.querySelector('.rt-note')) info.insertAdjacentHTML('afterend', '<div class="rt-note muted" style="font-size:.78rem;margin:4px 0 8px"><b style="color:#1A56DB">Blue</b> = position sent live. <b style="color:#DC2626">Red</b> = recorded while the phone was offline and synced later. This web app records positions while it is open or running in the background; if the phone closes it, there is a gap. Continuous tracking that survives the app being closed needs a native Android app.</div>');
  };

  /* every recorded point is clickable */
  /* arrows along the route, every ~350 m, pointing the way the officer travelled */
  const bearing = (a, b) => { const r = Math.PI / 180; const y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r); const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r); return (Math.atan2(y, x) / r + 360) % 360; };
  function arrows(line, layer) {
    let acc = 0, n = 0; const GAP = 350;
    for (let i = 1; i < line.length && n < 160; i++) {
      const d = hav(line[i - 1], line[i]); acc += d; if (acc < GAP || d < 3) continue; acc = 0; n++;
      const ic = L.divIcon({ className: 'rt-arrow', html: `<svg viewBox="0 0 20 20" width="18" height="18" style="transform:rotate(${bearing(line[i - 1], line[i]).toFixed(0)}deg)"><path d="M10 2 L16 17 L10 13 L4 17 Z" fill="#1A56DB" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`, iconSize: [18, 18], iconAnchor: [9, 9] });
      L.marker(line[i], { icon: ic, interactive: false, keyboard: false, zIndexOffset: -500 }).addTo(layer);
    }
  }
  /* points where the officer saved an entry (bill delivery, recovery, visit ...) */
  async function entryPins(pts, layer) {
    const id = (document.getElementById('rt-off') || {}).value; if (!id || !pts.length) return;
    const r = await api.get('/api/map/entries', { officers: id, from: pts[0].at - 3600000, to: pts[pts.length - 1].at + 3600000 }).catch(() => null); if (!r) return;
    (r.items || []).forEach((e) => {
      if (e.lat == null || e.lng == null) return;
      const ic = L.divIcon({ className: 'rt-pin', html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 11] });
      L.marker([e.lat, e.lng], { icon: ic, zIndexOffset: 400 }).addTo(layer).bindPopup(`<b>${esc(e.section || e.sectionName || 'Entry')}</b><br>Consumer: ${esc(e.consumerNo || e.consumer || '-')}${e.name ? ' · ' + esc(e.name) : ''}<br>${new Date(e.at || e.createdAt).toLocaleString()}${e.amount ? '<br>Amount: Rs ' + num(e.amount) : ''}${e.status ? '<br>Status: ' + esc(e.status) : ''}`);
    });
  }
  const rd0 = rtDraw;
  rtDraw = async function (pts, layer) {
    const r = await rd0.apply(this, arguments);
    try {
      const step = Math.max(1, Math.ceil(pts.length / 1200));
      pts.forEach((p, i) => {
        if (i % step && i !== pts.length - 1) return; const col = p.off ? '#DC2626' : '#1A56DB';
        L.circleMarker([p.lat, p.lng], { radius: 4, color: '#fff', weight: 1, fillColor: col, fillOpacity: 0.95 }).addTo(layer)
          .bindPopup(`<b>${new Date(p.at).toLocaleString()}</b><br>${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}<br>Accuracy: ${p.accuracy != null ? Math.round(p.accuracy) + ' m' : 'not recorded'}<br>Source: ${p.off ? 'recorded offline, synced later' : 'sent live'}`);
      });
    } catch (_) { /* the route itself is already drawn */ }
    try { arrows(r.line, layer); } catch (_) { /* arrows are decoration */ }
    try { await entryPins(pts, layer); } catch (_) { /* pins are optional */ }
    /* lines must follow the map when it is zoomed out / in: repaint after every zoom and switch the zoom animation off on this map */
    try { const mp = layer._map; if (mp && !mp._rtFix) { mp._rtFix = true; mp._zoomAnimated = false; mp.on('zoomend moveend resize', () => { const R = mp._rtR; if (R && R._reset) { try { R._reset(); } catch (_) { /* ignore */ } } }); } } catch (_) { /* ignore */ }
    return r;
  };

  /* V30: the route is drawn exactly as the phone recorded it (road-snapping made walking routes look wrong and is now optional);
     and the other officers can be hidden so only the chosen officer shows on the map */
  const os0 = rtOsrm; window.RT_SNAP = false;
  rtOsrm = async function () { return window.RT_SNAP ? os0.apply(this, arguments) : null; };
  window.RT_HIDE_OTHERS = true;
  const r1 = RENDER.livemap;
  RENDER.livemap = async function (c) {
    await r1.apply(this, arguments);
    const mp = window.rtMapRef; const go = document.getElementById('rt-go'); if (!mp || !go || go._v30) return; go._v30 = true;
    const ctl = L.control({ position: 'topright' });
    ctl.onAdd = () => { const w = L.DomUtil.create('div', 'rt-ctl'); w.innerHTML = '<button type="button" class="btn btn-outline btn-sm" id="rt-oth"></button><button type="button" class="btn btn-outline btn-sm" id="rt-snap"></button>'; L.DomEvent.disableClickPropagation(w); return w; };
    ctl.addTo(mp);
    const paintB = () => { const o = document.getElementById('rt-oth'); const s = document.getElementById('rt-snap'); if (o) o.textContent = window.RT_HIDE_OTHERS ? 'Other officers: Hidden' : 'Other officers: Shown'; if (s) s.textContent = window.RT_SNAP ? 'Snap to roads: On' : 'Snap to roads: Off'; };
    const apply = () => { const id = (document.getElementById('rt-off') || {}).value; window.RT_ONLY = window.RT_HIDE_OTHERS && id ? id : ''; paintB(); window.rtLoadLive && window.rtLoadLive(); };
    paintB();
    document.getElementById('rt-oth').onclick = () => { window.RT_HIDE_OTHERS = !window.RT_HIDE_OTHERS; apply(); };
    document.getElementById('rt-snap').onclick = () => { window.RT_SNAP = !window.RT_SNAP; paintB(); go.click(); };
    const g0 = go.onclick; go.onclick = async function () { apply(); return g0.apply(this, arguments); };
  };
})();
