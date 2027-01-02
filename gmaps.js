'use strict';
/* V44: Google Maps base layer for every Leaflet map (Admin, Management, Officer).
   The Admin saves a browser key in Settings > Google Map (stored as a setting, never in the app files).
   No key / offline / key rejected -> the maps silently keep the normal OpenStreetMap layers. Boundaries, markers and popups are unchanged. */
(() => {
  const KEY_RE = /^[A-Za-z0-9_-]{20,80}$/;
  const maps = []; let state = 'idle'; let key = null; let ready = null;
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('load')); document.head.appendChild(s); }); }
  async function getKey() {
    if (key !== null) return key;
    try { const r = await WasaAPI.get('/api/settings/gmaps'); const k = r && r.value && r.value.key; key = (typeof k === 'string' && KEY_RE.test(k)) ? k : ''; try { localStorage.setItem('wasa_gmk', key); } catch (_) { /* ignore */ } }
    catch (_) { try { const k = localStorage.getItem('wasa_gmk') || ''; key = KEY_RE.test(k) ? k : ''; } catch (__) { key = ''; } }
    return key;
  }
  function boot() {
    if (ready) return ready;
    ready = (async () => {
      const k = await getKey(); if (!k || !navigator.onLine || typeof L === 'undefined') return false;
      window.gm_authFailure = () => { state = 'failed'; maps.forEach(revert); };
      await Promise.race([loadScript('https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(k) + '&v=weekly&loading=async'), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))]);
      await loadScript('https://cdn.jsdelivr.net/npm/leaflet.gridlayer.googlemutant@0.14.1/dist/Leaflet.GoogleMutant.js');
      if (!(L.gridLayer && L.gridLayer.googleMutant)) return false;
      state = 'ok'; return true;
    })().catch(() => { state = 'failed'; return false; });
    return ready;
  }
  function revert(rec) {
    try { rec.google.forEach((g) => rec.map.removeLayer(g)); if (rec.lc) rec.google.forEach((g) => rec.lc.removeLayer(g)); if (!rec.map.hasLayer(rec.osm)) rec.osm.addTo(rec.map); } catch (_) { /* ignore */ }
  }
  /* map: Leaflet map; osm: its current street layer; lc: optional L.control.layers (Google layers are added to it) */
  async function enhance(map, osm, lc) {
    if (!map || !osm) return;
    const ok = await boot(); if (!ok || state !== 'ok') return;
    try {
      const road = L.gridLayer.googleMutant({ type: 'roadmap', maxZoom: 21 }); const hyb = L.gridLayer.googleMutant({ type: 'hybrid', maxZoom: 21 });
      const rec = { map, osm, lc, google: [road, hyb] }; maps.push(rec);
      road.addTo(map); map.removeLayer(osm);
      if (lc) { lc.addBaseLayer(road, 'Google Map'); lc.addBaseLayer(hyb, 'Google Satellite'); }
      map.on('unload', () => { const i = maps.indexOf(rec); if (i >= 0) maps.splice(i, 1); });
    } catch (_) { /* keep OpenStreetMap */ }
  }
  window.WasaGMap = { enhance, KEY_RE, status: () => state, reset: () => { key = null; }, key: () => getKey(), ready: () => boot() };
})();
