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
    const list = document.getElementById('trk-list');
    if (list && !list._fc) {
      list._fc = true;
      list.addEventListener('click', async (e) => {
        const row = e.target.closest('.list-item'); if (!row) return; const idx = [...list.querySelectorAll('.list-item')].indexOf(row);
        try { const r = await api.get('/api/track/current'); const o = (r.items || [])[idx]; if (o && window.rtPick) { window.rtPick(o.id); const m = document.getElementById('rt-map'); if (m) m.scrollIntoView({ behavior: 'smooth', block: 'center' }); } } catch (_) { /* list still works */ }
      }, true);
    }
    const day = document.getElementById('rt-day'); if (!day || document.getElementById('rt-day2')) return;
    day.insertAdjacentHTML('afterend', '<span class="muted" style="align-self:center">to</span><input type="date" id="rt-day2" class="input" title="Optional end date (max 31 days)">');
    day.setAttribute('title', 'Start date');
    const card = day.closest('.card'); const info = document.getElementById('rt-info');
    if (info) info.insertAdjacentHTML('afterend', '<div class="rt-note muted" style="font-size:.78rem;margin:4px 0 8px"><b style="color:#1A56DB">Blue</b> = position sent live. <b style="color:#DC2626">Red</b> = recorded while the phone was offline and synced later. This web app records positions while it is open or running in the background; if the phone closes it, there is a gap. Continuous tracking that survives the app being closed needs a native Android app.</div>');
    void card;
    const go = document.getElementById('rt-go'); const click0 = go.onclick;
    go.onclick = async function () {
      const to = document.getElementById('rt-day2').value; const from = day.value;
      if (!to || to === from) return click0.apply(this, arguments);
      const f = dayStart(from), t = dayStart(to);
      if (t < f) return toast('The end date is before the start date', 'warning');
      const days = Math.round((t - f) / DAY) + 1;
      if (days > 31) return toast('Choose at most 31 days at a time', 'warning');
      const keep = api.get;
      api.get = async function (path, q, o) {
        if (path !== '/api/track/history') return keep.call(this, path, q, o);
        let head = null; const items = [];
        for (let i = 0; i < days; i++) { const s = f + i * DAY; const r = await keep.call(this, path, Object.assign({}, q, { from: s, to: s + DAY - 1 }), o); head = head || r; items.push(...(r.items || [])); }
        return Object.assign({}, head, { items: items.sort((a, b) => a.at - b.at) });
      };
      try { await click0.apply(this, arguments); } finally { api.get = keep; }
    };
  };

  /* every recorded point is clickable */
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
    return r;
  };
})();
