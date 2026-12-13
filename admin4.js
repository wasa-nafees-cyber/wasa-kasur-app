/* admin4.js - round 2: media (photos / video / download), consumer value filters, bulk delete, advanced switches. */
'use strict';

/* ---------- photos, videos, external photo links, download ---------- */
const MEDIA = { urls: {} };
async function mediaUrl(id) { if (!MEDIA.urls[id]) MEDIA.urls[id] = await api.fileUrl(id); return MEDIA.urls[id]; }
function externalPhotos(v) { return String(v || '').split(/[\s,;]+/).filter((u) => /^https?:\/\//i.test(u)).slice(0, 10); }
/* returns html; fills thumbnails / players after insert */
function mediaBlock(files, links, tag) {
  const imgs = (files || []).filter((f) => !/^video\//i.test(f.contentType || '')); const vids = (files || []).filter((f) => /^video\//i.test(f.contentType || ''));
  let h = '';
  if (imgs.length) h += photoStrip(imgs.map((f) => f.id));
  (links || []).forEach((u) => { h += `<a href="${esc(u)}" target="_blank" rel="noopener"><img class="ext-ph" src="${esc(u)}" alt="" loading="lazy" onerror="this.outerHTML='<span class=&quot;muted&quot;>photo link</span>'"></a>`; });
  vids.forEach((f) => { h += `<div><video controls preload="metadata" style="max-width:100%;border-radius:8px" data-vid="${esc(f.id)}"></video></div>`; });
  const ids = (files || []).map((f) => f.id);
  if (ids.length || (links || []).length) h += `<div style="margin-top:6px"><button class="btn btn-outline btn-xs" onclick='mediaDownload(${JSON.stringify(ids)},${JSON.stringify(links || [])},${JSON.stringify(tag || 'file')})'>⬇ Download ${ids.length + (links || []).length > 1 ? 'all' : ''}</button></div>`;
  setTimeout(() => document.querySelectorAll('video[data-vid]:not([data-done])').forEach(async (v) => { v.dataset.done = '1'; try { v.src = await mediaUrl(v.dataset.vid); } catch (_) { v.outerHTML = '<span class="muted">video could not load</span>'; } }), 0);
  return h;
}
async function mediaDownload(ids, links, tag) {
  let n = 0;
  const save = (url, name) => { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
  for (const id of ids) { try { save(await mediaUrl(id), `${tag}_${++n}`); await new Promise((r) => setTimeout(r, 250)); } catch (e) { toast(errMsg(e), 'error'); } }
  for (const u of links) { window.open(u, '_blank', 'noopener'); }
}
const isCoord = (v) => /-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/.test(String(v));
/* Field Activity details: ONE location (the consumer's), no officer position */
acOpen = function (i) {
  const a = AC.rows[i]; if (!a) return;
  let h = [['Form', a.sectionName], ['Time', fmt(a.createdAt)], ['Entered by', a.officerName + ' (' + a.officerPhone + ')' + (a.source === 'bank' ? ' - uploaded by admin (bank payment list)' : '')], ['Consumer', a.consumerFull || a.consumerNo || '-'], ['Zone / Sub-zone / Area', [a.zone, a.subzone, a.area].filter(Boolean).join(' / ') || '-'], ['Gali', a.gali || '-'], ['Amount', a.amount || '-'], ['Status', a.status], ['Source', a.source]].map((r) => `<div class="kv"><b>${r[0]}</b><span>${esc(r[1])}</span></div>`).join('');
  let links = [];
  h += Object.keys(a.values).map((k) => {
    const v = String(a.values[k]);
    if (/^photo\s*url$/i.test(k)) { links = externalPhotos(v); return ''; }
    if (isCoord(v) || /^(location|gps|lat\s*\/?\s*long|latitude|longitude|map\s*link|accuracy)/i.test(k)) return '';
    return `<div class="kv"><b>${esc(k)}</b><span>${v.startsWith('data:image') ? '(signature)' : esc(v)}</span></div>`;
  }).join('');
  if (a.gps) h += `<div class="kv"><b>Consumer location</b><span>${a.gps.lat.toFixed(6)}, ${a.gps.lng.toFixed(6)} <a href="https://www.google.com/maps?q=${a.gps.lat},${a.gps.lng}" target="_blank" rel="noopener">open map</a></span></div>`;
  const mb = mediaBlock(a.files, links, (a.consumerFull || a.consumerNo || 'entry'));
  if (mb) h += `<div class="kv"><b>Photos / video</b><span>${mb}</span></div>`;
  if (AC.canEdit) h += `<div class="toolbar" style="margin-top:10px"><button class="btn btn-primary btn-sm" onclick="acEdit(${i})">Edit / reassign</button><button class="btn btn-danger btn-sm" onclick="acDelete(${i})">Delete</button></div>`;
  $('#ac-detail').innerHTML = '<h4 style="margin:0 0 6px">Details</h4>' + h;
  if (AC.view === 'map' && a.gps && AC.map) AC.map.setView([a.gps.lat, a.gps.lng], Math.max(AC.map.getZoom(), 16));
};

/* ---------- Consumers: filter by picking values (zone 1, 10, 20 ...), photos in details ---------- */
const cnIsZone = (c) => /^zone$/i.test(c); const cnIsSub = (c) => /^sub[\s_-]*zone$/i.test(c); const cnIsTown = (c) => /^town/i.test(c);
/* Sub-zone and Town can be chosen only after a Zone is ticked; their lists then show only that zone's values */
const cnColsFor = (rows, cur) => CN.cols.filter((c) => !(cnIsSub(c) || cnIsTown(c)) || c === cur.column || rows.some((x) => cnIsZone(x.column) && x.values.length));
function cnCtx(rows, r) { const z = [].concat(...rows.filter((x) => cnIsZone(x.column)).map((x) => x.values)); const s = [].concat(...rows.filter((x) => cnIsSub(x.column)).map((x) => x.values)); return { zone: cnIsSub(r.column) || cnIsTown(r.column) ? z.join(',') : '', subzone: cnIsTown(r.column) ? s.join(',') : '' }; }
async function cnDistinct(col, q, ctx) { try { return (await api.get('/api/consumers/distinct', Object.assign({ column: col, q: q || '', limit: 2000 }, ctx || {}))).items; } catch (_) { return []; } }
cnFilters = function () {
  const rows = CN.filters.length ? CN.filters.map((x) => ({ column: x.column, values: [...(x.values || [])], value: x.value || '' })) : [{ column: '', values: [], value: '' }];
  const bg = modal('Filters', '', [{ label: 'Clear all', onClick: () => { CN.filters = []; CN.off = 0; cnLoad(); } }, { label: 'Cancel' }, { label: 'Apply', cls: 'btn-primary', onClick: () => { CN.filters = rows.filter((r) => r.column && (r.values.length || r.value)); CN.off = 0; cnLoad(); } }], { wide: true });
  const paint = () => {
    $('.modal-bd', bg).innerHTML = '<p class="muted">Pick a column, search inside it, and tick one or many values. All filters work together.</p>' + rows.map((r, i) => `<div class="card" style="margin:6px 0;padding:10px"><div class="toolbar"><select class="input" data-i="${i}" data-w="column"><option value="">Column...</option>${cnColsFor(rows, r).map((c) => `<option ${r.column === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><button class="btn btn-outline btn-xs" data-del="${i}">✕ Remove</button><span class="muted">${r.values.length ? r.values.length + ' selected' : ''}</span></div>
      ${r.column ? `<input class="input" placeholder="Search in ${esc(r.column)}..." data-s="${i}" style="margin:6px 0"><div class="toolbar" style="margin:0 0 4px"><button class="btn btn-outline btn-xs" data-sa="${i}">Select all</button><button class="btn btn-outline btn-xs" data-ua="${i}">Unselect all</button><span class="muted" data-cnt="${i}" style="font-size:.78rem"></span><span class="muted" style="margin-left:auto;font-size:.72rem">Tip: press and drag down the list to tick many</span></div><div class="vlist" data-l="${i}" style="max-height:170px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:4px"></div>` : ''}</div>`).join('') + '<button class="btn btn-outline btn-sm" data-add>+ Add filter</button>';
    bg.querySelectorAll('select[data-w]').forEach((e) => e.addEventListener('change', () => { const r = rows[Number(e.dataset.i)]; r.column = e.value; r.values = []; paint(); }));
    bg.querySelectorAll('[data-del]').forEach((e) => e.addEventListener('click', () => { rows.splice(Number(e.dataset.del), 1); if (!rows.length) rows.push({ column: '', values: [], value: '' }); paint(); }));
    $('[data-add]', bg).onclick = () => { if (rows.length < 8) rows.push({ column: '', values: [], value: '' }); paint(); };
    rows.forEach(async (r, i) => {
      if (!r.column) return; const box = bg.querySelector(`[data-l="${i}"]`); const inp = bg.querySelector(`[data-s="${i}"]`);
      const draw = async (q) => { const items = await cnDistinct(r.column, q, cnCtx(rows, r)); const sel = new Set(r.values); const all = [...new Set([...r.values, ...items.map((x) => x.value)])];
        box.innerHTML = all.length ? all.map((v) => { const it = items.find((x) => x.value === v); return `<label style="display:flex;gap:6px;padding:2px 4px"><input type="checkbox" value="${esc(v)}" ${sel.has(v) ? 'checked' : ''}> <span>${esc(v)}</span><span class="muted" style="margin-left:auto">${it ? num(it.count) : ''}</span></label>`; }).join('') : '<div class="muted" style="padding:6px">No values</div>';
        const cnt = bg.querySelector(`[data-cnt="${i}"]`); const upd = () => { if (cnt) cnt.textContent = r.values.length + ' selected'; }; upd();
        const setV = (c, on) => { c.checked = on; if (on) { if (!r.values.includes(c.value)) r.values.push(c.value); } else r.values = r.values.filter((x) => x !== c.value); upd(); };
        box.querySelectorAll('input').forEach((c) => c.addEventListener('click', (e) => e.preventDefault()));
        let drag = null; /* press on a row and drag down/up: every row passed gets the same tick state */
        box.querySelectorAll('label').forEach((l) => { const c = l.querySelector('input'); l.style.userSelect = 'none'; l.style.cursor = 'pointer';
          l.addEventListener('mousedown', (e) => { e.preventDefault(); drag = !c.checked; setV(c, drag); });
          l.addEventListener('mouseenter', () => { if (drag !== null) setV(c, drag); }); });
        const stop = () => { drag = null; }; document.addEventListener('mouseup', stop); bg.addEventListener('remove', () => document.removeEventListener('mouseup', stop));
        const sa = bg.querySelector(`[data-sa="${i}"]`); const ua = bg.querySelector(`[data-ua="${i}"]`);
        sa.onclick = () => box.querySelectorAll('label').forEach((l) => { if (l.style.display !== 'none') setV(l.querySelector('input'), true); });
        ua.onclick = () => { box.querySelectorAll('input').forEach((c) => setV(c, false)); r.values = []; upd(); }; };
      inp.addEventListener('input', debounce(() => draw(inp.value.trim()), 250)); draw('');
    });
  };
  paint();
};
cnParams = function () { const p = { q: CN.q, col: CN.col }; const f = CN.filters.filter((x) => x.column && ((x.values && x.values.length) || x.value)); if (f.length) p.filters = JSON.stringify(f.map((x) => (x.values && x.values.length ? { column: x.column, values: x.values } : { column: x.column, value: x.value }))); return p; };
const _cnLoad4 = cnLoad;
cnLoad = async function () { await _cnLoad4(); cnSums(); const el = $('#cn-fchips'); if (el) el.innerHTML = CN.filters.filter((x) => x.column && ((x.values && x.values.length) || x.value)).map((x) => `<span class="badge b-info">${esc(x.column)}: ${esc((x.values && x.values.length ? x.values.slice(0, 3).join(', ') + (x.values.length > 3 ? ' +' + (x.values.length - 3) : '') : x.value))}</span>`).join(' '); };
const _cnOpen4 = cnOpen;
cnOpen = async function (i) {
  _cnOpen4(i); const x = CN.rows[i];
  let ui = {}; try { ui = ((await api.get('/api/settings/consumer_ui')).value) || {}; } catch (_) { /* default off */ }
  if (!ui.showPhotos) return;
  const bd = document.querySelector('.modal-bd'); if (!bd) return;
  try {
    const r = await api.get('/api/activities', { consumerNo: x.consumerNo, limit: 20 });
    const blocks = r.items.map((a) => { const links = externalPhotos(a.values && a.values['Photo URL']); if (!(a.files || []).length && !links.length) return ''; return `<div style="margin-top:8px"><b>${esc(a.sectionName)}</b> <span class="muted">${esc(fmt(a.createdAt))} · ${esc(a.officerName)}</span><div>${mediaBlock(a.files, links, x.consumerNo)}</div></div>`; }).join('');
    if (blocks) bd.insertAdjacentHTML('beforeend', '<h4 style="margin:12px 0 4px">Photos from the field</h4>' + blocks);
  } catch (_) { /* photos are optional */ }
};

/* ---------- Field Activity: bulk delete ---------- */
const _acColumns = acColumns;
async function acBulkDelete() {
  if (!AC.canEdit) { toast('Turn on "Allow editing field data" in Settings > Advanced first.', 'warning'); return; }
  const p = acParams(); const filter = { section: p.section, zone: p.zone, subzone: p.subzone, team: p.team, officers: p.officers, from: p.from, to: p.to };
  const has = Object.values(filter).some((v) => v);
  const k = await guard(() => api.get('/api/activities/kpis', p)); if (!k) return;
  modal('Delete field entries', `<p>This will delete <b>${num(k.activities)}</b> entries ${has ? 'that match the current filters' : '<b>(ALL entries, no filter is set)</b>'}. After deleting you can upload them again from Bulk Upload.</p><div class="form-row"><label>Type DELETE to confirm</label><input id="bk-c" class="input"></div><div class="muted" id="bk-r"></div>`,
    [{ label: 'Cancel' }, { label: 'Delete', cls: 'btn-danger', onClick: async (m) => {
      if ($('#bk-c', m).value.trim() !== 'DELETE') { toast('Type DELETE to confirm', 'warning'); return false; }
      let total = 0; for (let n = 0; n < 200; n++) { const r = await guard(() => api.post('/api/activities/bulk-delete', { filter, confirm: 'DELETE', all: !has })); if (!r) return false; total += r.deleted; $('#bk-r', m).textContent = 'Deleted ' + num(total) + '...'; if (!r.remaining) break; }
      toast(num(total) + ' entries deleted', 'success'); acLoad(false); acKpis(); } }]);
}

/* ---------- Advanced: extra switches ---------- */
const _advExtras4 = window.advExtras;
window.advExtras = async function () {
  await _advExtras4();
  const [scope, cui, tr, mr, ov] = await Promise.all([api.get('/api/settings/officer_scope').catch(() => ({})), api.get('/api/settings/consumer_ui').catch(() => ({})), api.get('/api/settings/tracking_rules').catch(() => ({})), api.get('/api/settings/media_rules').catch(() => ({})), api.get('/api/settings/officer_visibility').catch(() => ({}))]);
  const S = (scope && scope.value) || {}; const MR = Object.assign({ extraPhotos: 3, allowVideo: true, allowAudio: true }, (mr && mr.value) || {}); const OV = (ov && ov.value) || {}; const C = (cui && cui.value) || {}; const T = Object.assign({ history: true, managementView: true }, (tr && tr.value) || {});
  const sw = (id, on, label) => `<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${label}</label>`;
  $('#ad-bnd').insertAdjacentHTML('beforebegin', `<div class="card"><h3>Permissions and limits</h3>
    <h4>Officer app: which consumers an officer can see (map, search, everything)</h4>
    <select id="ad-scope" class="input" style="max-width:420px"><option value="all" ${S.consumers !== 'area' && S.consumers !== 'target' ? 'selected' : ''}>All consumers</option><option value="area" ${S.consumers === 'area' ? 'selected' : ''}>Only the officer's own zone / sub-zone</option><option value="target" ${S.consumers === 'target' ? 'selected' : ''}>Only the officer's targeted consumers</option></select>
    ${sw('ad-allmap', S.allMap !== false, 'Officer can use the "All Consumers" map option')}
    <h4 style="margin-top:14px">What an officer sees of other officers' work</h4>${sw('ad-orec', OV.showOthersReceipts === true, 'Payment receipt photos uploaded by another officer')}${sw('ad-ovis', OV.showOthersVisitMedia !== false, 'Property-visit photos / videos uploaded by another officer')}
    <h4 style="margin-top:14px">Officer entry: extra media</h4><label>Extra photos per entry <input type="number" id="ad-xph" min="0" max="10" class="input" style="width:80px" value="${MR.extraPhotos}"></label><label style="margin-left:12px">Videos per entry <input type="number" id="ad-xvn" min="1" max="5" class="input" style="width:70px" value="${MR.extraVideos || 2}"></label>${sw('ad-xvid', MR.allowVideo !== false, 'Allow videos')}${sw('ad-xaud', MR.allowAudio !== false, 'Allow one voice note per entry')}
    <h4 style="margin-top:14px">Consumers page</h4>${sw('ad-cphotos', C.showPhotos === true, 'Show field photos inside the consumer details')}
    <h4 style="margin-top:14px">Officer tracking</h4>${sw('ad-thist', T.history, 'Keep and show route history (road route, stops, distance)')}${sw('ad-tmgmt', T.managementView, 'Management can see officer tracking (Admin always can)')}
    <div class="toolbar" style="margin-top:10px"><button class="btn btn-primary btn-sm" id="ad-save2">Save these</button></div></div>`);
  $('#ad-save2').onclick = () => guard(async () => {
    await api.put('/api/settings/officer_scope', { value: { consumers: $('#ad-scope').value, allMap: $('#ad-allmap').checked } });
    await api.put('/api/settings/officer_visibility', { value: { showOthersReceipts: $('#ad-orec').checked, showOthersVisitMedia: $('#ad-ovis').checked } });
    await api.put('/api/settings/media_rules', { value: { extraPhotos: Math.max(0, Math.min(10, Number($('#ad-xph').value) || 0)), allowVideo: $('#ad-xvid').checked, extraVideos: Math.max(1, Math.min(5, Number($('#ad-xvn').value) || 2)), allowAudio: $('#ad-xaud').checked } });
    await api.put('/api/settings/consumer_ui', { value: { showPhotos: $('#ad-cphotos').checked } });
    await api.put('/api/settings/tracking_rules', { value: { history: $('#ad-thist').checked, managementView: $('#ad-tmgmt').checked } });
    return true;
  }, 'Saved');
};

/* totals of what is shown on the Consumers page (consumers, billed, paid, balance) - from the consumer + collection files */
async function cnSums() {
  const body = $('#cn-body'); if (!body) return; let el = $('#cn-sums'); if (!el) { body.insertAdjacentHTML('beforebegin', '<div id="cn-sums" class="grid" style="margin:0 0 10px"></div>'); el = $('#cn-sums'); }
  try {
    const r = await api.get('/api/consumers', Object.assign(cnParams(), { limit: 1, sums: 1 })); const t = r.sums || {}; if (!$('#cn-sums')) return;
    const k = (l, v) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div></div>`;
    el.innerHTML = k('Consumers', num(t.consumers)) + k('Billed amount', 'Rs ' + num(Math.round(t.billed || 0))) + k('Paid amount', 'Rs ' + num(Math.round(t.paid || 0))) + k('Balance', 'Rs ' + num(Math.round(t.balance || 0)));
  } catch (_) { el.innerHTML = ''; }
}
