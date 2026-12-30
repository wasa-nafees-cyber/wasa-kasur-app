/* admin6.js - Admin profile picture, picture for any user, count-up numbers (V12) */
(function () {
  'use strict';
  /* compress a picked image to a small square-ish JPEG (max 512 px) */
  function shrink(file, max) {
    return new Promise((resolve, reject) => {
      const img = new Image(); const u = URL.createObjectURL(file);
      img.onload = () => { const r = Math.min(1, (max || 512) / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read the picture'))), 'image/jpeg', 0.85); };
      img.onerror = () => { URL.revokeObjectURL(u); reject(new Error('This file is not a picture')); };
      img.src = u;
    });
  }
  async function uploadAvatar(file, name) {
    const blob = await shrink(file, 512);
    const out = await api.upload('avatar', blob, { name: (name || 'profile').replace(/[^A-Za-z0-9_-]/g, '') + '.jpg' });
    const id = out.id || (out.file && out.file.id); if (!id) throw new Error('Upload failed'); return id;
  }
  function pick(cb) { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => { if (i.files[0]) cb(i.files[0]); }; i.click(); }

  /* paint a picture (or the first letter) into an element */
  async function paintPic(el, photoFileId, name) {
    if (!el) return;
    el.textContent = (name || 'A').trim().charAt(0).toUpperCase(); el.style.backgroundImage = '';
    if (!photoFileId) return;
    const u = await dpUrl(photoFileId); if (u) { el.style.backgroundImage = `url("${u}")`; el.textContent = ''; }
  }
  window.paintSidebarAvatar = () => paintPic(document.getElementById('me-avatar'), me && me.photoFileId, me && me.name);

  async function changeMyPicture() {
    pick(async (f) => {
      toast('Uploading picture...', 'info');
      const r = await guard(async () => { const id = await uploadAvatar(f, 'admin_' + (me.phone || '')); await api.post('/api/me/profile', { photoFileId: id }); me = await api.me(); return true; }, 'Profile picture updated');
      if (r) { paintSidebarAvatar(); if (curSec === 'profile') goSec('profile', true); }
    });
  }
  window.changeMyPicture = changeMyPicture;

  /* sidebar picture: click to change */
  const side = () => document.getElementById('me-avatar');
  const oldEnter = window.enter || enter;
  enter = async function () { const r = oldEnter.apply(this, arguments); const a = side(); if (a) { a.title = 'Change my picture'; a.onclick = changeMyPicture; } paintSidebarAvatar(); return r; };

  /* Profile tab: show the picture with a change button */
  const oldProfile = RENDER.profile;
  RENDER.profile = async function (c) {
    await oldProfile(c);
    const u = await api.me(); me = Object.assign(me || {}, u);
    const card = c.querySelector('.card'); if (!card) return;
    const row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:14px;margin:6px 0 12px';
    row.innerHTML = '<div class="pf-pic" id="pf-pic"></div><div><button class="btn btn-outline btn-sm" onclick="changeMyPicture()"><i class="fa-solid fa-camera"></i> Change my picture</button><div class="muted" style="font-size:.75rem;margin-top:4px">Shown in the sidebar and on the Officer Tracking map.</div></div>';
    card.insertBefore(row, card.children[1] || null); paintPic(document.getElementById('pf-pic'), u.photoFileId, u.name); paintSidebarAvatar();
  };

  /* Admin: change the picture of any user from the user edit window */
  const oldEdit = userEdit;
  userEdit = async function (i) {
    await oldEdit.apply(this, arguments);
    const u = i === undefined ? null : OFF[i]; if (!u) return;
    const first = document.querySelector('#u-name'); if (!first) return;
    const row = document.createElement('div'); row.className = 'form-row'; row.style.cssText = 'display:flex;align-items:center;gap:12px';
    row.innerHTML = '<div class="pf-pic" id="ue-pic" style="width:56px;height:56px;font-size:20px"></div><div><label style="margin:0">Profile picture</label><br><button type="button" class="btn btn-outline btn-sm" id="ue-btn"><i class="fa-solid fa-camera"></i> Change picture</button></div>';
    first.closest('.form-row').before(row); paintPic(row.querySelector('#ue-pic'), u.photoFileId, u.name);
    row.querySelector('#ue-btn').onclick = () => pick(async (f) => {
      const id = await guard(async () => { const fid = await uploadAvatar(f, 'user_' + (u.phone || '')); await api.patch('/api/users/' + u.id, { photoFileId: fid }); return fid; }, 'Picture updated');
      if (id) { u.photoFileId = id; paintPic(row.querySelector('#ue-pic'), id, u.name); }
    });
  };

  /* KPI numbers count up once (subtle) */
  function countUp(el) {
    const t = el.textContent.trim(); if (!/^[\d,]+$/.test(t) || t.length < 2) return; const to = Number(t.replace(/,/g, '')); if (!to || to > 1e9) return;
    const t0 = performance.now(); const dur = 650;
    (function step(n) { const p = Math.min(1, (n - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString('en-US'); if (p < 1) requestAnimationFrame(step); else el.textContent = t; })(t0);
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    new MutationObserver((ms) => { ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) { const els = n.matches && n.matches('.kpi .v,.kpi .val,.kpi b') ? [n] : n.querySelectorAll ? n.querySelectorAll('.kpi .v,.kpi .val,.kpi b') : []; els.forEach(countUp); } })); }).observe(document.getElementById('content') || document.body, { childList: true, subtree: true });
  }

  /* ===== Field Activity: only the number of activities in the top box; search can be limited to one column ===== */
  acKpis = async function () {
    if (!document.getElementById('ac-kpis')) return;
    const k = await api.get('/api/activities/kpis', acParams()); const box = document.getElementById('ac-kpis'); if (!box) return;
    box.innerHTML = `<div class="kpi"><div class="l">Activities</div><div class="v">${num(k.activities)}</div></div>`;
  };
  const acParams0 = acParams;
  acParams = function () { const p = acParams0.apply(this, arguments); const c = document.getElementById('ac-col'); if (c && c.value) p.col = c.value; return p; };
  const oldAct = RENDER.activities;
  RENDER.activities = async function (c) {
    await oldAct(c);
    const q = document.getElementById('ac-q'); if (!q || document.getElementById('ac-col')) return;
    const labels = new Set(); (AC.forms || []).forEach((f) => (f.fields || []).forEach((x) => { if (x && x.label && x.type !== 'photo') labels.add(x.label); }));
    const sel = document.createElement('select'); sel.id = 'ac-col'; sel.className = 'input'; sel.title = 'Search only this column';
    sel.innerHTML = '<option value="">🔍 All columns</option>' + [['@consumer', 'Consumer no'], ['@officer', 'Officer'], ['@form', 'Form'], ['@zone', 'Zone'], ['@subzone', 'Sub-zone'], ['@area', 'Town'], ['@status', 'Status']].map(([v, t]) => `<option value="${v}">${t}</option>`).join('') + [...labels].sort().map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join('');
    q.parentNode.insertBefore(sel, q); sel.onchange = () => { if (q.value.trim()) acLoad(false); };
  };

  /* ===== Consumers page: only the consumer count ===== */
  cnSums = async function () { const el = document.getElementById('cn-sums'); if (el) el.remove(); };

  /* ===== Officer markers (picture circles) shrink when the map is zoomed out ===== */
  const trkSize = (z) => Math.max(16, Math.min(44, Math.round(14 + (z - 9) * 4.2)));
  trkMarker = function (o, col) {
    const mk = L.marker([o.lat, o.lng], { icon: L.divIcon({ className: 'trk-dp', html: trkAvatarHtml(o, col, 44), iconSize: [44, 44], iconAnchor: [22, 22] }) });
    mk._o = o; mk._col = col; mk._sz = 44;
    const fit = () => { const m = mk._map; if (!m) return; const s = trkSize(m.getZoom()); if (s === mk._sz) return; mk._sz = s; mk.setIcon(L.divIcon({ className: 'trk-dp', html: trkAvatarHtml(o, col, s), iconSize: [s, s], iconAnchor: [s / 2, s / 2] })); };
    mk.on('add', () => { fit(); if (!mk._map._trkZ) { mk._map._trkZ = true; mk._map.on('zoomend', () => mk._map.eachLayer((l) => l._fitTrk && l._fitTrk())); } });
    mk._fitTrk = fit; return mk;
  };

  /* ===== Consumer Map (V13) ===== */
  const PIN = '<svg width="32" height="44" viewBox="0 0 32 44"><path d="M16 1C8 1 2 7 2 15c0 11 14 28 14 28s14-17 14-28C30 7 24 1 16 1z" fill="#DC2626" stroke="#fff" stroke-width="2"/><circle cx="16" cy="15" r="5.5" fill="#fff"/></svg>';
  const nameColor = (n) => (/deliver/i.test(n) ? '#2563EB' : /visit/i.test(n) ? '#F59E0B' : /non/i.test(n) ? '#EAB308' : /recover|payment|paid|receipt/i.test(n) ? '#16A34A' : /survey/i.test(n) ? '#7C3AED' : null);
  const ST = { paid: ['#16A34A', 'Paid'], pending: ['#DC2626', 'Unpaid'], visited: ['#F59E0B', 'Property visited'] };
  function consumerState(rows) { const r0 = rows[0]; if (rows.some((x) => x.moneyLink === 'recovery') || r0.paid > 0 || (r0.balance != null && r0.balance <= 0 && r0.billed > 0)) return 'paid'; if (rows.some((x) => x.visit) || (CM.vis && CM.vis.has(String(r0.consumerNo)))) return 'visited'; return 'pending'; }
  RENDER.consumermap = async function (c) {
    const [o, f] = await Promise.all([api.get('/api/users', { role: 'officer' }), api.get('/api/form-sections'), loadGeo(), loadBoundaries(), formColors()]);
    CM.forms = f.items.filter((x) => !x.deleted); CM.show = true; CM.colorBy = CM.colorBy || 'form'; FCOL.map = FCOL.map || {};
    CM.forms.forEach((x) => { if (!FCOL.map[x.key]) { const n = nameColor(x.name); if (n) FCOL.map[x.key] = n; } });
    const refresh = debounce(cmLoad, 150);
    c.innerHTML = `<div class="card"><div class="toolbar">${msHtml('cf', 'All forms', CM.forms.map((x) => ({ v: x.key, t: x.name })), refresh)}${msHtml('cz', 'All zones', toOpts(GEO.zones), () => { cmSubs(); refresh(); })}${msHtml('cs', 'All sub-zones', [], () => { cmAreas(); refresh(); })}${msHtml('ca', 'All towns', [], refresh)}${msHtml('ct', 'All teams', toOpts(GEO.teams || []), refresh)}${msHtml('co', 'All officers', o.items.map((x) => ({ v: x.id, t: x.name })), refresh)}
      <select id="cm-range" class="input">${RANGE_OPTS}</select><input type="date" id="cm-from" class="input" style="display:none"><input type="date" id="cm-to" class="input" style="display:none">
      <select id="cm-by" class="input" title="Marker colour"><option value="form">Colour by: Form</option><option value="bill">Colour by: Bill status</option></select></div>
      <div class="toolbar"><input id="cm-q" class="input grow" inputmode="numeric" placeholder="Search a consumer number and press Enter..."><button class="btn btn-primary btn-sm" id="cm-find">Find</button><span class="muted" id="cm-info"></span></div>
      <div class="split-pane cm-split"><div style="position:relative"><div id="cm-map" class="map" style="height:540px"></div><div class="lg" id="cm-lg"></div></div><div class="card" id="cm-det" style="margin:0"><div class="cmd-wrap"><div class="cmd-head"><h4>Details</h4></div><div class="cmd-body cmd-pad muted" id="cmd-body">Click a marker to see the consumer and the entry.</div></div></div></div></div>`;
    ['cf', 'cz', 'cs', 'ca', 'ct', 'co'].forEach(msPaint); cmSubs(); $('#cm-by').value = CM.colorBy;
    CM.map = newMap('cm-map'); CM.layer = L.layerGroup().addTo(CM.map); CM.pin = null;
    $('#cm-range').onchange = () => { const cu = $('#cm-range').value === 'custom'; $('#cm-from').style.display = $('#cm-to').style.display = cu ? '' : 'none'; refresh(); };
    ['#cm-from', '#cm-to'].forEach((s) => $(s).addEventListener('change', refresh)); $('#cm-by').onchange = () => { CM.colorBy = $('#cm-by').value; cmPaint(); };
    $('#cm-q').addEventListener('input', debounce(cmLoad, 250)); $('#cm-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') cmFind(true); }); $('#cm-find').onclick = () => cmFind(true);
    await cmLoad();
  };
  cmSubs = function () { const z = MS.cz.sel; msSetOpts('cs', toOpts([...new Set(GEO.subzones.filter((s) => !z.size || z.has(s.zone)).map((s) => s.subzone))].sort())); cmAreas(); };
  window.cmAreas = function () { const z = MS.cz.sel; const sz = MS.cs.sel; msSetOpts('ca', toOpts([...new Set(GEO.areas.filter((a) => (!z.size || z.has(a.zone)) && (!sz.size || sz.has(a.subzone))).map((a) => a.area).filter(Boolean))].sort())); };
  cmLoad = async function () {
    if (!document.getElementById('cm-map')) return;
    const q = Object.assign({ section: msVal('cf'), zone: msVal('cz'), subzone: msVal('cs'), area: msVal('ca'), team: msVal('ct'), officers: msVal('co'), q: $('#cm-q').value.trim(), limit: 5000 }, rangeFor($('#cm-range').value, $('#cm-from').value, $('#cm-to').value));
    const r = await guard(() => api.get('/api/map/entries', q)); if (!r || !document.getElementById('cm-map')) return; CM.rows = r.items; CM.vis = new Set((r.visited || []).map(String)); CM.nonWasaNos = new Set((r.nonWasaNos || []).map(String)); cmPaint(!q.q); cmFind(false);
  };
  window.cmFind = function (go) {
    if (!CM.map) return; if (CM.pin) { CM.map.removeLayer(CM.pin); CM.pin = null; }
    const v = ($('#cm-q').value || '').replace(/\D/g, ''); if (!v) return;
    const hit = CM.rows.filter((x) => String(x.consumerNo || '') === v || String(x.consumerNo || '').endsWith(v)); const nos = new Set(hit.map((x) => x.consumerNo));
    if (!hit.length) { if (go) toast('No located entry for this consumer number', 'warning'); return; }
    if (nos.size > 1 && !go) return; const x = hit[0];
    CM.pin = L.marker([x.lat, x.lng], { icon: L.divIcon({ className: 'cm-pin', html: PIN, iconSize: [32, 44], iconAnchor: [16, 43] }), zIndexOffset: 5000 }).addTo(CM.map).bindPopup(`<b>${esc(x.consumerNo)}</b> ${esc(x.name || '')}<br>${esc(x.sectionName)} · ${esc(x.officerName)}`);
    CM.map.setView([x.lat, x.lng], Math.max(CM.map.getZoom(), 18)); CM.pin.openPopup(); cmOpen(CM.rows.indexOf(x));
  };
  window.cmOnly = function (k) { CM.only = (k && CM.only !== k) ? k : null; cmPaint(false); };
  cmPaint = function (fit) {
    if (!CM.map || !document.getElementById('cm-map')) return; CM.layer.clearLayers(); CM.map._dots = []; const pts = []; const used = new Set(); const stUsed = new Set();
    const popup = (x) => `<b>${esc(x.consumerNo || '')}</b> ${esc(x.name || '')}<br>${esc(x.sectionName)} · ${esc(x.officerName)}<br>${esc(fmt(x.at))}<br><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}">Get Directions</a>`;
    if (CM.colorBy === 'bill') {
      const by = new Map(); const delSet = new Set(CM.rows.filter((x) => x.moneyLink === 'delivery').map((x) => String(x.consumerNo))); const nwSet = CM.nonWasaNos || new Set();
      /* Bill-status colours: ONLY consumers whose bill was delivered, and never a consumer found to be non-WASA */
      CM.rows.forEach((x, i) => { if (x.nonWasa || nwSet.has(String(x.consumerNo)) || !delSet.has(String(x.consumerNo))) return; const k = x.consumerNo || x.id; if (!by.has(k)) by.set(k, []); by.get(k).push(Object.assign({ _i: i }, x)); });
      CM.cnt = { paid: 0, pending: 0, visited: 0 }; CM.nonW = CM.rows.filter((x) => x.nonWasa).length; by.forEach((rows) => { CM.cnt[consumerState(rows)]++; });
      by.forEach((rows) => { const st = consumerState(rows); stUsed.add(st); if (CM.only && CM.only !== st) return; const x = rows.find((q) => q.moneyLink === 'delivery') || rows[0]; /* point = where the bill was delivered, never a visit location */ scaledDot(CM.map, x.lat, x.lng, ST[st][0], CM.layer).on('click', () => cmOpen(x._i)).bindPopup(popup(x) + `<br><b>${ST[st][1]}</b>`); pts.push([x.lat, x.lng]); });
    } else {
      CM.rows.forEach((x, i) => { const fi = CM.forms.findIndex((f) => f.key === x.sectionKey); used.add(x.sectionKey); scaledDot(CM.map, x.lat, x.lng, colorOfForm(x.sectionKey, fi < 0 ? 0 : fi), CM.layer).on('click', () => cmOpen(i)).bindPopup(popup(x)); pts.push([x.lat, x.lng]); });
    }
    $('#cm-info').textContent = num(pts.length) + (CM.colorBy === 'bill' ? ' consumers on the map' : ' points on the map') + (CM.colorBy === 'bill' && CM.nonW ? ' · ' + num(CM.nonW) + ' non-WASA entries hidden' : '');
    $('#cm-lg').innerHTML = CM.colorBy === 'bill' ? ['paid', 'pending', 'visited'].map((k) => `<button type="button" class="lg-chip${CM.only && CM.only !== k ? ' off' : ''}${CM.only === k ? ' on' : ''}" onclick="cmOnly('${k}')"><i style="background:${ST[k][0]}"></i>${ST[k][1]} <b>${num((CM.cnt || {})[k] || 0)}</b></button>`).join('') + (CM.only ? '<button type="button" class="lg-chip" onclick="cmOnly(null)">Show all</button>' : '') : CM.forms.filter((f) => used.has(f.key)).map((f) => `<div><i style="background:${colorOfForm(f.key, CM.forms.indexOf(f))}"></i>${esc(f.name)}</div>`).join('') || '<span class="muted">No points</span>';
    if (fit && pts.length) CM.map.fitBounds(pts, { padding: [30, 30], maxZoom: 17 });
  };

  /* ===== Form Builder: media choices on the photo field; no "starts with" rule on the consumer-number field ===== */
  const CONS_RE = /consumer\s*(no\b|no\.|number|#|id)/i; let MRULES = null;
  const fbFields0 = fbFields;
  fbFields = function () {
    fbFields0.apply(this, arguments);
    const go = (mr) => document.querySelectorAll('#fb-fields .fld').forEach((row, i) => {
      const f = FB.draft.fields[i]; if (!f) return;
      if (f.type === 'photo' && !row.querySelector('.fb-media')) {
        const m = f.media || { photo: true, video: mr.allowVideo !== false, audio: mr.allowAudio !== false, gallery: false };
        const cb = (k, t) => `<label style="margin-right:14px"><input type="checkbox" ${m[k] ? 'checked' : ''} onchange="fbMedia(${i},'${k}',this.checked)"> ${t}</label>`;
        row.insertAdjacentHTML('beforeend', `<div class="fb-media" style="margin-top:8px;padding:8px 10px;background:var(--g50,#F8FAFC);border-radius:8px"><div class="muted" style="font-size:.78rem;margin-bottom:4px">What can the officer add here? (shown as buttons in the officer app)</div>${cb('photo', 'Photo')}${cb('video', 'Video')}${cb('audio', 'Voice')}${cb('gallery', 'Allow phone gallery (otherwise only live camera)')}</div>`);
      }
      if (CONS_RE.test(f.label || '')) { const tb = [...row.querySelectorAll('.toolbar')].find((t) => t.querySelector('input[placeholder^="Starts with"]')); if (tb) { f.prefix = undefined; f.extraLen = undefined; tb.innerHTML = '<span class="muted" style="font-size:.8rem">Consumer number is automatic: the officer types the last 5 digits and the system adds the prefix set in Settings > Advanced. No "starts with" rule is needed here.</span>'; } }
    });
    if (MRULES) go(MRULES); else api.get('/api/settings/media_rules').then((r) => { MRULES = (r && r.value) || {}; go(MRULES); }).catch(() => { MRULES = {}; go(MRULES); });
  };
  window.fbMedia = function (i, k, on) { const f = FB.draft.fields[i]; const mr = MRULES || {}; f.media = Object.assign({ photo: true, video: mr.allowVideo !== false, audio: mr.allowAudio !== false, gallery: false }, f.media || {}); f.media[k] = on; };

  /* ===== Delivery Sequence: Details | Map tabs ===== */
  const dl0 = RENDER.delivery;
  RENDER.delivery = async function (c) {
    await dl0(c);
    const mapEl = document.getElementById('dl-map'); const mapCard = mapEl && mapEl.closest('.card'); const sum = document.getElementById('dl-sum'); const body = document.getElementById('dl-body'); if (!mapCard || !sum || !body) return;
    const tabs = document.createElement('div'); tabs.className = 'settabs'; tabs.style.margin = '10px 0'; tabs.innerHTML = '<button id="dl-t-det" class="on">Details</button><button id="dl-t-map">Map</button>';
    sum.parentNode.insertBefore(tabs, sum); mapCard.style.display = 'none';
    const show = (m) => { const map = m === 'map'; sum.style.display = body.style.display = map ? 'none' : ''; mapCard.style.display = map ? '' : 'none'; document.getElementById('dl-t-det').classList.toggle('on', !map); document.getElementById('dl-t-map').classList.toggle('on', map); if (map && DLO.map) setTimeout(() => { DLO.map.invalidateSize(); }, 50); };
    document.getElementById('dl-t-det').onclick = () => show('det'); document.getElementById('dl-t-map').onclick = () => show('map');
  };

  /* ===== Officer Tracking: scrollable list, selected officer highlighted (list + map), settings explained ===== */
  const TRKM = new Set(); let TRKSEL = null; const SELCOL = '#7C3AED';
  const trkMarker1 = trkMarker;
  trkMarker = function (o, col) {
    const mk = trkMarker1(o, col); const base = col;
    const paint = () => { const m = mk._map; const c2 = TRKSEL && o.id === TRKSEL ? SELCOL : base; const s = m ? trkSize(m.getZoom()) + (TRKSEL && o.id === TRKSEL ? 6 : 0) : 44; mk._sz = s; mk.setIcon(L.divIcon({ className: 'trk-dp', html: trkAvatarHtml(o, c2, s), iconSize: [s, s], iconAnchor: [s / 2, s / 2] })); mk.setZIndexOffset(TRKSEL && o.id === TRKSEL ? 3000 : 0); };
    mk._fitTrk = paint; mk._repaint = paint; mk.on('add', () => { TRKM.add(mk); paint(); }); mk.on('remove', () => TRKM.delete(mk)); return mk;
  };
  const live0 = RENDER.livemap;
  RENDER.livemap = async function (c) {
    TRKSEL = null; await live0(c);
    const tf = window.trkFocus; if (!tf) return; const list = document.getElementById('trk-list');
    window.trkFocus = async function (i) {
      const rows = [...document.querySelectorAll('#trk-list .list-item')]; rows.forEach((e, k) => e.classList.toggle('sel', k === i));
      const name = rows[i] && rows[i].querySelector('b') ? rows[i].querySelector('b').textContent : ''; const m = [...TRKM].find((x) => x._o && x._o.name === name); TRKSEL = m ? m._o.id : null; TRKM.forEach((x) => x._repaint && x._repaint());
      return tf.apply(this, arguments);
    };
    if (list) { list.classList.add('trk-scroll'); new MutationObserver(() => { if (!TRKSEL) return; const m = [...TRKM].find((x) => x._o && x._o.id === TRKSEL); if (!m) return; [...list.querySelectorAll('.list-item')].forEach((e) => { const b = e.querySelector('b'); e.classList.toggle('sel', !!b && b.textContent === m._o.name); }); }).observe(list, { childList: true }); }
  };
  const trkSettings0 = trkSettings;
  trkSettings = async function () {
    await trkSettings0.apply(this, arguments); const bd = document.querySelector('.modal-bd'); if (!bd) return;
    const help = (id, txt) => { const el = bd.querySelector('#' + id); const host = el && (el.closest('.form-row') || el.closest('label')); if (host && !host.querySelector('.hp')) host.insertAdjacentHTML('beforeend', `<div class="muted hp" style="font-size:.78rem;margin-top:4px">${txt}</div>`); };
    help('tk-on', 'Master switch. When off, officers\' phones stop sending their position and the map is not updated.');
    help('tk-min', 'How often an officer\'s phone sends its position while the app is open. 5 = every 5 minutes. A shorter time gives a more live map but uses more battery and mobile data.');
    help('tk-acc', 'GPS is sometimes wrong. If a position is less accurate than this many metres, it is ignored so the map does not show false jumps. 500 means: ignore positions that could be off by more than 500 m.');
  };
})();
