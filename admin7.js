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
RENDER.targets = async (c) => {
  await _tgR7(c); const host = document.getElementById('tg-ga'); if (!host || document.getElementById('tg-prev')) return;
  host.parentNode.insertAdjacentHTML('afterend', '<div id="tg-prev" class="tg-prev" hidden></div>');
  const box = document.getElementById('tg-prev'); let seq = 0;
  const refresh = debounce(async () => {
    const my = ++seq; const z = $('#tg-gz').value; const s = $('#tg-gs').value; const a = $('#tg-ga').value;
    if (!TG.nos.length && !z && !s && !a) { box.hidden = true; return; }
    try {
      const r = await api.post('/api/target-sets/preview', { consumerNos: TG.nos, zone: z, subzone: s, area: a }); if (my !== seq || !document.getElementById('tg-prev')) return;
      const miss = TG.nos.length && r.requested > r.consumers ? ` <span class="muted">(${num(r.requested - r.consumers)} numbers are not in the consumer data)</span>` : '';
      box.hidden = false; box.innerHTML = `<div><span>Consumers</span><b>${num(r.consumers)}</b></div><div><span>Bill amount</span><b>Rs ${num(r.billed)}</b></div><div><span>Already recovered</span><b>Rs ${num(r.paid)}</b></div><div><span>Balance</span><b>Rs ${num(r.balance)}</b></div>${miss}`;
    } catch (_) { box.hidden = true; }
  }, 250);
  ['tg-gz', 'tg-gs', 'tg-ga'].forEach((i) => document.getElementById(i).addEventListener('change', refresh));
  const fi = document.getElementById('tg-file-i'); if (fi) new MutationObserver(refresh).observe(fi, { childList: true, characterData: true, subtree: true });
};

/* ---------- 3) Officer route: follows the real road. Points recorded offline are shown in amber and the offline period is marked ---------- */
async function rtOsrm(seg) {
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 9000);
  try {
    const u = 'https://router.project-osrm.org/match/v1/driving/' + seg.map((p) => p.lng.toFixed(6) + ',' + p.lat.toFixed(6)).join(';') + '?geometries=geojson&overview=full&gaps=ignore&tidy=true&radiuses=' + seg.map(() => 35).join(';');
    const r = await (await fetch(u, { signal: ctl.signal })).json();
    if (r.code !== 'Ok' || !r.matchings || !r.matchings.length) return null;
    const good = r.matchings.filter((m) => m.confidence >= 0.35); if (!good.length) return null;
    return { coords: good.flatMap((m) => m.geometry.coordinates.map((q) => [q[1], q[0]])), dist: good.reduce((a, m) => a + m.distance, 0) };
  } catch (_) { return null; } finally { clearTimeout(to); }
}
async function rtDraw(pts, layer) {
  const km = (a, b) => hav([a.lat, a.lng], [b.lat, b.lng]);
  const segs = []; let cur = [pts[0]];
  for (let i = 1; i < pts.length; i++) { if (pts[i].at - pts[i - 1].at > 8 * 60000 || km(pts[i - 1], pts[i]) > 1500) { segs.push(cur); cur = []; } cur.push(pts[i]); }
  segs.push(cur);
  const all = []; let total = 0; let snapped = 0; let rawN = 0;
  for (let k = 0; k < segs.length; k++) {
    const seg = segs[k]; if (seg.length < 2) continue;
    if (k > 0 && segs[k - 1].length) { const a = segs[k - 1][segs[k - 1].length - 1]; const b = seg[0]; L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { color: '#94A3B8', weight: 3, dashArray: '2 8', opacity: 0.9 }).addTo(layer).bindTooltip('No position between ' + new Date(a.at).toLocaleTimeString() + ' and ' + new Date(b.at).toLocaleTimeString()); }
    for (let i = 0; i < seg.length - 1; i += 79) { // chunks of 80 points, each chunk shares its last point with the next
      const part = seg.slice(i, i + 80); if (part.length < 2) continue;
      const off = part.filter((p) => p.off).length > part.length / 2; const color = off ? '#D97706' : '#1A56DB';
      const m = await rtOsrm(part);
      if (m) { snapped++; total += m.dist; L.polyline(m.coords, { color, weight: 4, opacity: 0.88, dashArray: off ? '10 6' : null }).addTo(layer); all.push(...m.coords); }
      else { rawN++; const line = part.map((p) => [p.lat, p.lng]); for (let j = 1; j < part.length; j++) total += km(part[j - 1], part[j]); L.polyline(line, { color, weight: 3, opacity: 0.8, dashArray: off ? '10 6' : null }).addTo(layer); all.push(...line); }
    }
  }
  // where the phone lost / regained the signal (taken from the points the phone recorded offline)
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].off && (i === 0 || !pts[i - 1].off)) L.circleMarker([pts[i].lat, pts[i].lng], { radius: 8, color: '#fff', fillColor: '#64748B', fillOpacity: 1, weight: 2 }).addTo(layer).bindTooltip('Offline from ' + new Date(pts[i].at).toLocaleTimeString());
    if (pts[i].off && (i === pts.length - 1 || !pts[i + 1].off)) L.circleMarker([pts[i].lat, pts[i].lng], { radius: 8, color: '#fff', fillColor: '#0EA5E9', fillOpacity: 1, weight: 2 }).addTo(layer).bindTooltip('Back online ' + new Date(pts[Math.min(i + 1, pts.length - 1)].at).toLocaleTimeString());
  }
  return { line: all.length ? all : pts.map((p) => [p.lat, p.lng]), road: snapped > 0 && rawN === 0, dist: total };
}
