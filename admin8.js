/* admin8.js - V19: Zones page (KPIs, table with % recovered, map on demand, upload), Targets page (header filters, auto-filled amounts, parents auto-selected,
   scrolling details + report), dashboard (team -> officers). Loaded after admin7.js. */
'use strict';

/* ---------- helpers ---------- */
function msSet(id, vals) { const m = MS[id]; if (!m) return; m.sel = new Set(vals); msPaint(id); } // set a selection without firing onChange
const mny = (v) => { const n = Number(v) || 0; return n.toLocaleString('en-US', { minimumFractionDigits: Math.round(n * 100) % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 }); };
const pct = (p, b) => (b > 0 ? Math.max(0, Math.min(100, Math.round((p * 100) / b))) : 0);
const pbar = (p) => `<div class="prog" style="width:120px;display:inline-block;vertical-align:middle"><div style="width:${p}%"></div></div> <b>${p}%</b>`;

/* ================= 1) Zones, Sub-zones & Areas ================= */
RENDER.zones = async (c) => {
  await loadBoundaries(); ZS.level = 'zone'; ZS.zone = ''; ZS.subzone = ''; ZS.map = null; ZS.mapOn = false;
  const adm = isAdmin();
  c.innerHTML = `${roBanner()}<div class="card"><div class="toolbar"><h3 class="grow">Zones, Sub-zones & Areas</h3>
    ${amenu('Download report', [['Excel (.xlsx)', "zsReport('xlsx')"], ['Word (.doc)', "zsReport('doc')"], ['PowerPoint (.pptx)', "zsReport('pptx')"]])}
    <button class="btn btn-outline btn-sm" id="zs-mapbtn" onclick="zsMap()">Map</button>
    ${adm ? `<span id="zs-add">${amenu('Add', [['+ Zone', "szAdd('zone')"], ['+ Sub-zone', "szAdd('subzone')"], ['+ Town', "szAdd('area')"]])}</span><button class="btn btn-primary btn-sm" onclick="zsUpload()">Upload data</button>` : ''}</div>
    <div class="toolbar" id="zs-filt"><select id="zs-z" class="input" onchange="zsPickZone(this.value)"></select><select id="zs-s" class="input" onchange="zsPickSub(this.value)"></select></div>
    <div id="zs-kpi" class="grid" style="margin:8px 0"></div>
    <div id="zs-mapwrap" class="zs-mapwrap" hidden><div class="split-pane"><div><div id="zs-map" class="map" style="height:68vh;min-height:420px"></div></div><div class="card" id="zs-det" style="margin:0;max-height:68vh;overflow:auto"><h4 style="margin:0 0 6px">Details</h4><div class="muted">Click a zone, sub-zone or area on the map or in the table.</div></div></div></div>
    <div id="zs-crumb" class="muted" style="margin:10px 0 6px"></div>
    <div id="zs-body"></div></div>
    ${adm ? '<details class="card" id="zs-oldbox"><summary><b>Manage zones, sub-zones, areas and galis (lists, delete)</b></summary><div id="zs-old"></div></details>' : ''}`;
  await zsLoad();
  if (adm && $('#zs-old')) { try { await _zonesOrig($('#zs-old')); } catch (_) { /* optional */ } }
};
function zsMap() {
  ZS.mapOn = !ZS.mapOn; const w = $('#zs-mapwrap'); if (!w) return; w.hidden = !ZS.mapOn; $('#zs-mapbtn').classList.toggle('btn-primary', ZS.mapOn); $('#zs-mapbtn').classList.toggle('btn-outline', !ZS.mapOn);
  if (ZS.mapOn) { window.zoneOpen = zsBoundaryOpen; if (!ZS.map) ZS.map = newMap('zs-map'); setTimeout(() => ZS.map.invalidateSize(), 60); w.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
}
async function zsLoad() {
  const r = await guard(() => api.get('/api/zone-stats', { level: ZS.level, zone: ZS.zone, subzone: ZS.subzone })); if (!r || !$('#zs-body')) return; ZS.items = r.items;
  $('#zs-crumb').innerHTML = `<a href="#" onclick="zsGo('zone');return false">All zones</a>${ZS.zone ? ` › <a href="#" onclick="zsGo('subzone',ZS.zone);return false">${esc(ZS.zone)}</a>` : ''}${ZS.subzone ? ` › ${esc(ZS.subzone)}` : ''} <span class="muted">(${ZS.level === 'zone' ? 'zones' : ZS.level === 'subzone' ? 'sub-zones' : 'areas'} - click a row to open it)</span>`;
  zsTop(r.items);
  const T = r.items.reduce((a, x) => { ['consumers', 'delivered', 'pending', 'paidCount', 'billed', 'paid', 'balance'].forEach((k) => { a[k] += Number(x[k]) || 0; }); return a; }, { consumers: 0, delivered: 0, pending: 0, paidCount: 0, billed: 0, paid: 0, balance: 0 });
  const cols = [{ h: ZS.level === 'zone' ? 'Zone' : ZS.level === 'subzone' ? 'Sub-zone' : 'Area', f: (x) => `<b>${esc(x.name)}</b>` }, { h: 'Total consumers', f: (x) => num(x.consumers) }, { h: 'Delivered', f: (x) => num(x.delivered) }, { h: 'Pending', f: (x) => num(x.pending) }, { h: 'Bills paid', f: (x) => num(x.paidCount || 0) }, { h: 'Billed (Rs)', f: (x) => mny(x.billed) }, { h: 'Recovered (Rs)', f: (x) => mny(x.paid) }, { h: 'Balance (Rs)', f: (x) => mny(x.balance) }, { h: '% recovered', f: (x) => pbar(pct(x.paid, x.billed)) }];
  $('#zs-body').innerHTML = table(cols, ZS.items, { click: 'zsRow', empty: 'No data', emptyText: 'Upload the consumer file first.' })
    + (ZS.items.length > 1 ? `<div class="zs-total"><b>Total</b><span>${num(T.consumers)} consumers</span><span>${num(T.delivered)} delivered</span><span>${num(T.paidCount)} bills paid</span><span>Billed Rs ${mny(T.billed)}</span><span>Recovered Rs ${mny(T.paid)}</span><span>Balance Rs ${mny(T.balance)}</span><span>${pct(T.paid, T.billed)}% recovered</span></div>` : '');
}
async function zsTop(items) {
  const sum = (k) => items.reduce((a, x) => a + (Number(x[k]) || 0), 0); const kp = (l, v, sub) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="muted" style="font-size:.72rem">${sub}</div></div>`;
  const scope = ZS.subzone ? 'Sub-zone: ' + ZS.subzone : ZS.zone ? 'Zone: ' + ZS.zone : 'All uploaded data';
  const b = sum('billed'), p = sum('paid');
  $('#zs-kpi').innerHTML = kp('Consumers', num(sum('consumers')), esc(scope)) + kp('Billed amount (Rs)', mny(b), 'from the consumer file') + kp('Recovered amount (Rs)', mny(p), num(sum('paidCount')) + ' bills paid') + kp('Balance amount (Rs)', mny(b - p), pct(p, b) + '% recovered');
  try {
    const z = (await api.get('/api/zone-stats', { level: 'zone' })).items; const zs = $('#zs-z'); if (!zs) return;
    zs.innerHTML = '<option value="">All zones</option>' + z.map((x) => `<option ${x.name === ZS.zone ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    const ss = $('#zs-s'); let subs = []; if (ZS.zone) subs = (await api.get('/api/zone-stats', { level: 'subzone', zone: ZS.zone })).items;
    ss.innerHTML = '<option value="">All sub-zones</option>' + subs.map((x) => `<option ${x.name === ZS.subzone ? 'selected' : ''}>${esc(x.name)}</option>`).join(''); ss.disabled = !ZS.zone;
  } catch (_) { /* filters optional */ }
}
/* the report follows the filter: a chosen zone / sub-zone gives only that part, nothing chosen gives everything */
const _zsCollect8 = zsCollect;
zsCollect = async function () {
  let t = await _zsCollect8();
  if (ZS.zone) t = t.filter((z) => z.name === ZS.zone);
  if (ZS.zone && ZS.subzone) t = t.map((z) => Object.assign({}, z, { subs: z.subs.filter((s) => s.name === ZS.subzone) }));
  return t;
};
/* upload more consumer data from here: existing consumers are updated (not doubled), new ones are added, nothing is removed */
function zsUpload() {
  const st = { rows: [], file: null };
  modal('Upload consumer data', `<p class="muted">Choose the consumer Excel / CSV. A consumer who is already in the system is <b>updated</b> (never doubled); a consumer who is not there is <b>added</b>. Nobody is removed.</p><input type="file" id="zu-file" accept=".xlsx,.xls,.csv" class="input"><div id="zu-info" class="muted" style="margin:6px 0"></div><div id="zu-prog" style="display:none"><div class="progress"><div id="zu-pf" style="width:0%"></div></div><div id="zu-pt" class="muted"></div></div><div id="zu-res"></div>`, [{ label: 'Close' }, { label: 'Start upload', cls: 'btn-primary', id: 'zu-go', onClick: () => { zuGo(st); return false; } }]);
  $('#zu-file').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; $('#zu-info').textContent = 'Reading file...'; try { st.rows = await readSheet(f); st.file = f; $('#zu-info').textContent = `${num(st.rows.length)} rows found`; } catch (err) { $('#zu-info').innerHTML = `<span class="err">${esc(errMsg(err))}</span>`; } };
}
async function zuGo(st) {
  if (!st.rows.length) return toast('Choose a file first', 'warning'); UP.file = st.file; $('#zu-res').innerHTML = '';
  try {
    const r = await chunked({ prefix: 'zup', path: '/api/consumers/import', rows: st.rows, extra: { mode: 'update', columnMap: {} }, progEl: $('#zu-prog'), textEl: $('#zu-pt'), fillEl: $('#zu-pf'), status: (b) => '/api/consumers/import/' + b });
    await api.post(`/api/consumers/import/${r.bid}/finish`, { expectedChunks: r.total });
    $('#zu-pt').textContent = 'Done.'; $('#zu-res').innerHTML = `<div class="card" style="margin:8px 0"><b>Upload finished.</b> Added / updated: ${num(r.ins)} · Held as duplicates: ${num(r.dup)} · Not uploaded: ${num(r.bad)}</div>`;
    loadGeo(); zsLoad(); refreshPills();
  } catch (e) { $('#zu-res').innerHTML = `<div class="err">Upload stopped: ${esc(errMsg(e))}. Choose the same file again and press Start to continue where it stopped.</div>`; }
}

/* ================= 2) Dashboard: choosing a team limits the officer list to that team ================= */
const _dbR8 = RENDER.dashboard;
RENDER.dashboard = async (c) => {
  await _dbR8(c); if (!MS.dteam || !MS.doff) return;
  let all = []; try { all = (await api.get('/api/users', { role: 'officer' })).items || []; } catch (_) { return; }
  const reload = debounce(() => dbLoad(), 100); const prev = MS.dteam.onChange;
  MS.dteam.onChange = () => {
    const t = MS.dteam.sel; msSetOpts('doff', all.filter((u) => !t.size || t.has(u.team)).map((x) => ({ v: x.id, t: x.name }))); reload();
  };
  void prev;
};

/* ================= 3) Targets page ================= */
const TGU = { touchedN: false, touchedA: false };
const _tgR8 = RENDER.targets;
RENDER.targets = async (c) => {
  await _tgR8(c); const card = c.querySelector('.card'); if (!card) return;
  const h3 = card.querySelector('h3'); const filt = card.querySelector(':scope > .toolbar'); const box = card.querySelector(':scope > .card');
  if (h3 && filt) { const head = document.createElement('div'); head.className = 'tg-head'; h3.parentNode.insertBefore(head, h3); head.appendChild(h3); head.appendChild(filt); if (box) { const b = document.createElement('button'); b.className = 'btn btn-primary btn-sm'; b.id = 'tg-new'; b.textContent = '+ Set new target'; b.onclick = () => { box.hidden = !box.hidden; b.textContent = box.hidden ? '+ Set new target' : 'Close'; }; head.appendChild(b); } }
  if (box) { box.hidden = true; box.id = 'tg-box'; }
  TGU.touchedN = TGU.touchedA = false;
  const n = $('#tg-n'), a = $('#tg-a'); if (n) n.addEventListener('input', (e) => { if (e.isTrusted) TGU.touchedN = true; }); if (a) a.addEventListener('input', (e) => { if (e.isTrusted) TGU.touchedA = true; });
  const sv = $('#tg-save'); if (sv) sv.addEventListener('click', () => { setTimeout(() => { if ($('#tg-box') && !$('#tg-n').value) { TGU.touchedN = TGU.touchedA = false; } }, 1500); });
  if (!$('#tg-prev')) return;
  /* live count + bill amount; towns chosen alone fill in their sub-zone and zone; amounts fill themselves (you can still change them) */
  let seq = 0; const box2 = $('#tg-prev');
  tgPrev = debounce(async () => {
    const my = ++seq; let g = tgGeo();
    if (g.area.length && !(g.zone.length && g.subzone.length)) { // parents of the chosen towns
      const hit = GEO.areas.filter((x) => g.area.includes(x.area)); const zs = [...new Set(hit.map((x) => x.zone).filter(Boolean))]; const ss = [...new Set(hit.map((x) => x.subzone).filter(Boolean))];
      if (zs.length) { msSet('tgz', zs); tgGeoSubs(); msSet('tgs', ss.filter((s) => MS.tgs.opts.some((o) => o.v === s))); msSetOpts('tga', toOpts([...new Set(GEO.areas.filter((x) => (!MS.tgz.sel.size || MS.tgz.sel.has(x.zone)) && (!MS.tgs.sel.size || MS.tgs.sel.has(x.subzone))).map((x) => x.area).filter(Boolean))].sort())); msSet('tga', g.area); g = tgGeo(); }
    }
    if (!TG.nos.length && !g.zone.length && !g.subzone.length && !g.area.length) { box2.hidden = true; return; }
    try {
      const r = await api.post('/api/target-sets/preview', { consumerNos: TG.nos, zone: g.zone, subzone: g.subzone, area: g.area }); if (my !== seq || !$('#tg-prev')) return;
      const miss = TG.nos.length && r.requested > r.consumers ? ` <span class="muted">(${num(r.requested - r.consumers)} numbers are not in the consumer data)</span>` : '';
      box2.hidden = false; box2.innerHTML = `<div><span>Consumers (bills)</span><b>${num(r.consumers)}</b></div><div><span>Bill amount</span><b>Rs ${mny(r.billed)}</b></div><div><span>Already recovered</span><b>Rs ${mny(r.paid)}</b></div><div><span>Balance</span><b>Rs ${mny((Number(r.billed) || 0) - (Number(r.paid) || 0))}</b></div>${miss}`;
      if (!TGU.touchedN && $('#tg-n')) $('#tg-n').value = r.consumers || ''; if (!TGU.touchedA && $('#tg-a')) $('#tg-a').value = Math.round(Number(r.billed) || 0) || '';
    } catch (_) { box2.hidden = true; }
  }, 250);
  if (MS.tga) MS.tga.onChange = () => tgPrev(); // the towns box was wired to the empty placeholder before
  const fi = $('#tg-file-i'); if (fi) new MutationObserver(() => tgPrev()).observe(fi, { childList: true, characterData: true, subtree: true });
};

/* details: the side panel scrolls by itself; Download report with / without consumer details */
const _tgOpen8 = tgOpen;
tgOpen = async function (i) {
  await _tgOpen8(i); const x = TG.sets[i]; const d = $('#tg-det'); if (!d || !x) return; TGU.cur = x;
  const bar = document.createElement('div'); bar.className = 'tg-dl';
  bar.innerHTML = amenu('Download report', [['With consumer details (all data)', `tgExport('${x.id}',true)`], ['Without consumer details (summary)', `tgExport('${x.id}',false)`]]);
  d.insertBefore(bar, d.firstChild);
};
async function tgExport(id, withConsumers) {
  toast('Preparing the report...', 'info'); const r = await guard(() => api.get(`/api/target-sets/${id}/export`)); if (!r) return; const s = r.set; const list = r.consumers;
  const T = list.reduce((a, c) => ({ billed: a.billed + c.billed, paid: a.paid + c.paid, balance: a.balance + c.balance, done: a.done + (c.done ? 1 : 0) }), { billed: 0, paid: 0, balance: 0, done: 0 });
  const period = [s.startDate ? new Date(s.startDate).toLocaleDateString('en-GB') : '', s.endDate ? new Date(s.endDate).toLocaleDateString('en-GB') : ''].filter(Boolean).join(' to ') || 'No period set';
  const forms = (s.forms || []).map((k) => (TG.forms.find((f) => f.key === k) || {}).name || k).join(', ') || 'All forms';
  const summary = [{ 'Target': s.name, 'Officer / team': s.officerName, 'Forms': forms, 'Period': period, 'Zone': s.zone, 'Sub-zone': s.subzone, 'Town': s.area, 'Consumers (bills) in target': list.length, 'Consumers done': T.done, 'Pending': list.length - T.done, 'Bill amount (Rs)': Math.round(T.billed * 100) / 100, 'Recovered (Rs)': Math.round(T.paid * 100) / 100, 'Balance (Rs)': Math.round(T.balance * 100) / 100, '% recovered': pct(T.paid, T.billed), 'Target bills': s.targetCount || '', 'Target amount (Rs)': s.targetAmount || '' }];
  const wb = XLSX.utils.book_new(); const sheet = (n, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Note: 'No data' }]), n);
  sheet('Target summary', summary);
  const gm = new Map(); list.forEach((c) => { const k = [c.zone, c.subzone, c.area].join('|'); if (!gm.has(k)) gm.set(k, { Zone: c.zone || '', 'Sub-zone': c.subzone || '', Town: c.area || '', Consumers: 0, Done: 0, 'Bill amount (Rs)': 0, 'Recovered (Rs)': 0, 'Balance (Rs)': 0 }); const g = gm.get(k); g.Consumers++; if (c.done) g.Done++; g['Bill amount (Rs)'] += c.billed; g['Recovered (Rs)'] += c.paid; g['Balance (Rs)'] += c.balance; });
  sheet('By town', [...gm.values()]);
  if (withConsumers) {
    const used = new Set(['consumerno', 'consumer_no', 'name', 'address']);
    const rows = list.map((c) => { const o = { 'Consumer No': c.consumerNo, Name: c.name || '', Address: c.address || '', Zone: c.zone || '', 'Sub-zone': c.subzone || '', Town: c.area || '', 'Bill amount (Rs)': c.billed, 'Paid (Rs)': c.paid, 'Balance (Rs)': c.balance, Status: c.paid > 0 ? 'Paid' : c.done ? 'Visited' : 'Pending', 'Entries made': c.entries, 'Entered by': c.byOfficer || '' };
      Object.keys(c.data || {}).forEach((k) => { if (!used.has(k.toLowerCase().replace(/[\s.]/g, '')) && !(k in o)) o[k] = c.data[k]; }); return o; });
    sheet('Consumers', rows);
  }
  XLSX.writeFile(wb, `WASA_Target_${String(s.name || 'report').replace(/[^\w\- ]+/g, '').slice(0, 40).trim() || 'report'}${withConsumers ? '_with_consumers' : '_summary'}.xlsx`);
}

/* ===== Field Activity: Excel-style column filters, the chosen form's own columns, Delete filtered / Delete ALL, downloads that follow every filter ===== */
(function () {
  AC.cf = AC.cf || {}; AC.cfCols = [];
  const CORE = { time: '@date', form: '@form', consumer: '@consumer', officer: '@officer', zone: '@zone', subzone: '@subzone', area: '@area', gali: '@gali', amount: '@amount', status: '@status' };
  const CNRE = /^consumer\s*(no\b|no\.|number|#|id)/i;
  const fieldCols = () => {
    if (!AC.forms || !MS.form || MS.form.sel.size !== 1) return [];
    const f = AC.forms.find((x) => MS.form.sel.has(x.key)); if (!f) return []; const seen = new Set();
    return (f.fields || []).filter((x) => x && x.label && x.type !== 'photo' && !CNRE.test(x.label) && !seen.has(x.label) && seen.add(x.label)).map((x) => x.label);
  };
  const validCode = (c) => Object.values(CORE).includes(c) || fieldCols().includes(c);
  const acParams1 = acParams;
  acParams = function () {
    const p = acParams1.apply(this, arguments);
    const cf = Object.entries(AC.cf).filter(([c, s]) => s && s.size && validCode(c)).map(([c, s]) => ({ c, v: [...s] }));
    if (cf.length) p.cf = JSON.stringify(cf); return p;
  };
  const nameOf = (code) => { const k = Object.keys(CORE).find((x) => CORE[x] === code); return k ? (AC_COLS.find((x) => x[0] === k) || [0, k])[1] : code; };
  const closeCf = () => { const o = document.getElementById('cf-pop'); if (o) o.remove(); };
  document.addEventListener('click', (e) => { if (!e.target.closest('#cf-pop') && !e.target.closest('.cf-btn')) closeCf(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCf(); });
  const reload = () => { closeCf(); acLoad(false); };

  const acPaint1 = acPaint;
  acPaint = function () {
    acPaint1.apply(this, arguments);
    const body = document.getElementById('ac-body'); if (!body || AC.view === 'map') return;
    const tb = body.querySelector('table'); AC.cfCols = [];
    if (tb) {
      const keys = AC.cols.filter((k) => CORE[k] || ['gps', 'photo'].includes(k)); const ths = tb.querySelectorAll('thead th'); const extra = fieldCols();
      const btn = (i, on) => `<button type="button" class="cf-btn${on ? ' on' : ''}" title="Filter this column" onclick="acColFilter(event,${i})"><i class="fa-solid fa-filter"></i></button>`;
      ths.forEach((th, i) => { const k = keys[i]; if (k && CORE[k]) { AC.cfCols.push({ code: CORE[k], label: th.textContent }); th.insertAdjacentHTML('beforeend', btn(AC.cfCols.length - 1, AC.cf[CORE[k]] && AC.cf[CORE[k]].size)); } });
      const hr = tb.querySelector('thead tr'); const rows = tb.querySelectorAll('tbody tr');
      extra.forEach((lab) => {
        AC.cfCols.push({ code: lab, label: lab }); hr.insertAdjacentHTML('beforeend', `<th>${esc(lab)}${btn(AC.cfCols.length - 1, AC.cf[lab] && AC.cf[lab].size)}</th>`);
        rows.forEach((tr, i) => { const a = AC.rows[i]; tr.insertAdjacentHTML('beforeend', `<td>${esc(a && a.values && a.values[lab] != null ? a.values[lab] : '')}</td>`); });
      });
    }
    const act = Object.entries(AC.cf).filter(([c, s]) => s && s.size && validCode(c));
    if (act.length) body.insertAdjacentHTML('afterbegin', `<div class="cf-chips">${act.map(([c, s]) => `<span class="cf-chip"><b>${esc(nameOf(c))}</b>: ${esc([...s].map((v) => v === '' ? '(Blank)' : v).slice(0, 3).join(', '))}${s.size > 3 ? ' +' + (s.size - 3) : ''}<button type="button" title="Remove" onclick="acCfDrop(${JSON.stringify(c).replace(/"/g, '&quot;')})">✕</button></span>`).join('')}<button type="button" class="btn btn-outline btn-xs" onclick="acCfDrop()">Clear all column filters</button></div>`);
  };
  window.acCfDrop = function (c) { if (c) delete AC.cf[c]; else AC.cf = {}; reload(); };

  window.acColFilter = async function (ev, i) {
    ev.stopPropagation(); const had = document.getElementById('cf-pop'); closeCf(); const c = AC.cfCols[i]; if (!c) return; const b = ev.currentTarget;
    const box = document.createElement('div'); box.id = 'cf-pop'; box.className = 'cf-pop'; box.innerHTML = '<div class="loading"><i class="fa-solid fa-spinner fa-spin"></i> Loading values...</div>'; document.body.appendChild(box);
    const r = b.getBoundingClientRect(); const place = () => { const w = box.offsetWidth || 280; box.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; box.style.top = Math.min(window.innerHeight - 120, r.bottom + 6) + 'px'; box.style.maxHeight = Math.max(240, window.innerHeight - r.bottom - 20) + 'px'; }; place();
    const p = acParams(); p.q = $('#ac-q').value.trim(); p.column = c.code;
    let res; try { res = await api.get('/api/activities/values', p); } catch (e) { box.innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; return; }
    const items = res.items || []; const cur = AC.cf[c.code]; const sel = new Set(cur && cur.size ? [...cur] : items.map((x) => x.v));
    let term = '';
    const paint = () => {
      const vis = items.filter((x) => !term || (x.v === '' ? '(blank)' : x.v).toLowerCase().includes(term));
      const all = vis.length && vis.every((x) => sel.has(x.v));
      box.innerHTML = `<div class="cf-hd">${esc(c.label)}</div><input class="input cf-q" placeholder="Search values..." value="${esc(term)}"><label class="cf-row cf-all"><input type="checkbox" ${all ? 'checked' : ''}> <span>(Select all${term ? ' shown' : ''})</span></label>
        <div class="cf-list">${vis.map((x, k) => `<label class="cf-row"><input type="checkbox" data-k="${k}" ${sel.has(x.v) ? 'checked' : ''}> <span>${x.v === '' ? '<i>(Blank)</i>' : esc(x.v)}</span><em>${num(x.n)}</em></label>`).join('') || '<div class="muted" style="padding:10px">No values</div>'}</div>
        ${res.more ? '<div class="muted" style="font-size:.72rem;padding:4px 10px">Top 300 values shown. Use the search box above the table for more.</div>' : ''}
        <div class="cf-ft"><button class="btn btn-outline btn-sm" data-a="clear">Clear</button><button class="btn btn-primary btn-sm" data-a="ok">Apply</button></div>`;
      const q = box.querySelector('.cf-q'); q.oninput = () => { term = q.value.trim().toLowerCase(); const pos = q.selectionStart; paint(); const q2 = box.querySelector('.cf-q'); q2.focus(); q2.setSelectionRange(pos, pos); };
      box.querySelector('.cf-all input').onchange = (e) => { vis.forEach((x) => (e.target.checked ? sel.add(x.v) : sel.delete(x.v))); paint(); };
      box.querySelectorAll('.cf-list input').forEach((cb) => { cb.onchange = () => { const x = vis[Number(cb.dataset.k)]; if (cb.checked) sel.add(x.v); else sel.delete(x.v); box.querySelector('.cf-all input').checked = vis.every((y) => sel.has(y.v)); }; });
      box.querySelector('[data-a=clear]').onclick = () => { delete AC.cf[c.code]; reload(); };
      box.querySelector('[data-a=ok]').onclick = () => { if (!sel.size) { toast('Select at least one value', 'warning'); return; } if (items.length && items.every((x) => sel.has(x.v)) && !res.more) delete AC.cf[c.code]; else AC.cf[c.code] = new Set(sel); reload(); };
      place();
    };
    paint();
  };

  /* Action menu: Delete filtered / Delete ALL; downloads follow search + column filters */
  const act1 = RENDER.activities;
  RENDER.activities = async function (c) {
    AC.cf = {}; await act1.apply(this, arguments);
    document.querySelectorAll('.amenu-box a').forEach((a) => {
      if (!/acBulkDelete/.test(a.getAttribute('onclick') || '')) return;
      a.outerHTML = `<a href="#" onclick="this.closest('.amenu').classList.remove('open');acBulkDelete(false);return false">Delete filtered entries…</a><a href="#" style="color:var(--red,#DC2626)" onclick="this.closest('.amenu').classList.remove('open');acBulkDelete(true);return false">Delete ALL entries…</a>`;
    });
  };
  window.acBulkDelete = async function (all) {
    if (!AC.canEdit) { toast('Turn on "Allow editing field data" in Settings > Advanced first.', 'warning'); return; }
    const p = acParams(); p.q = $('#ac-q').value.trim(); const filter = {}; Object.keys(p).forEach((k) => { if (p[k] !== '' && p[k] != null) filter[k] = p[k]; });
    const has = Object.keys(filter).length > 0;
    if (!all && !has) { toast('No filter is set. Choose filters / column filters first, or use "Delete ALL entries".', 'warning'); return; }
    const k = await guard(() => api.get('/api/activities/kpis', all ? {} : p)); if (!k) return;
    modal(all ? 'Delete ALL field entries' : 'Delete filtered entries', `<p>${all ? `This will delete <b>EVERY</b> field entry (<b>${num(k.activities)}</b>), whatever filters are set on screen.` : `This will delete the <b>${num(k.activities)}</b> entries that match the filters and column filters now on screen.`} Photos of those entries are deleted too. Tip: download them first (Action menu) if you need a copy; the same file can be uploaded again later.</p><div class="form-row"><label>Type DELETE to confirm</label><input id="bk-c" class="input"></div><div class="muted" id="bk-r"></div>`,
      [{ label: 'Cancel' }, { label: 'Delete', cls: 'btn-danger', onClick: async (m) => {
        if ($('#bk-c', m).value.trim() !== 'DELETE') { toast('Type DELETE to confirm', 'warning'); return false; }
        let total = 0; for (let n = 0; n < 400; n++) { const r = await guard(() => api.post('/api/activities/bulk-delete', { filter: all ? {} : filter, confirm: 'DELETE', all: !!all })); if (!r) return false; total += r.deleted; $('#bk-r', m).textContent = 'Deleted ' + num(total) + '...'; if (!r.remaining) break; }
        toast(num(total) + ' entries deleted', 'success'); AC.cf = {}; acLoad(false); } }]);
  };
  window.acDownload = async function (all) {
    toast('Preparing the download...', 'info');
    const p = all ? {} : Object.assign(acParams(), { q: $('#ac-q').value.trim() });
    const rows = await guard(() => fetchEvery('/api/activities', p, 100000, 500, 'cursor')); if (!rows) return;
    toXlsx(all ? 'activities_all' : 'activities_filtered', rows.map(acRowOut), 'Activities');
  };
})();

/* ===== Galis (added by officers): list, rules (required / optional), delete gali only or gali + its data ===== */
(function () {
  const GL = { items: [], rules: { zone: 'required', subzone: 'optional', area: 'optional' }, q: '' };
  const z1 = RENDER.zones;
  RENDER.zones = async function (c) {
    await z1.apply(this, arguments);
    if (!isAdmin()) return;
    const host = document.getElementById('zs-body'); if (!host) return;
    host.closest('.card, div').insertAdjacentHTML('afterend', '<details class="card" id="gl-box" style="margin-top:12px"><summary><b>Galis added by officers</b> <span class="muted">(list, rules, delete)</span></summary><div id="gl-body" style="margin-top:10px"></div></details>');
    document.getElementById('gl-box').addEventListener('toggle', (e) => { if (e.target.open) glLoad(); });
  };
  async function glLoad() {
    const r = await guard(() => api.get('/api/galis')); if (!r) return; GL.items = r.items || []; GL.rules = r.rules || GL.rules; glPaint();
  }
  function glPaint() {
    const el = document.getElementById('gl-body'); if (!el) return; const q = GL.q.toLowerCase();
    const rows = GL.items.filter((g) => !q || (g.galiNo + ' ' + g.zone + ' ' + g.subzone + ' ' + g.area + ' ' + (g.addedBy || '')).toLowerCase().includes(q));
    const sel = (k) => `<select class="input" id="gr-${k}" style="width:auto"><option value="required"${GL.rules[k] === 'required' ? ' selected' : ''}>Required</option><option value="optional"${GL.rules[k] === 'optional' ? ' selected' : ''}>Optional</option></select>`;
    el.innerHTML = `<div class="toolbar"><b>When an officer adds a gali:</b> Zone ${sel('zone')} Sub-zone ${sel('subzone')} Town ${sel('area')} <button class="btn btn-primary btn-sm" onclick="glSaveRules()">Save rules</button></div>
      <p class="muted" style="font-size:.8rem">The same gali number cannot be added twice in the same zone / sub-zone / town. The officer is told who added it.</p>
      <div class="toolbar"><input class="input grow" id="gl-q" placeholder="Search gali, town or officer..." value="${esc(GL.q)}"><span class="muted">${num(rows.length)} gali(s)</span></div>
      ${table([{ h: 'Gali', f: (g) => `<b>${esc(g.galiNo)}</b>` }, { h: 'Zone', f: (g) => esc(g.zone) }, { h: 'Sub-zone', f: (g) => esc(g.subzone) }, { h: 'Town', f: (g) => esc(g.area) }, { h: 'Added by', f: (g) => esc(g.addedBy || '') }, { h: 'Entries', f: (g) => num(g.entries || 0) }, { h: '', f: (g) => `<button class="btn btn-danger btn-sm" onclick="glDel('${esc(g.id)}')">Delete</button>` }], rows.slice(0, 500), { emptyText: 'No gali added yet' })}`;
    const qi = document.getElementById('gl-q'); qi.oninput = () => { GL.q = qi.value; const p = qi.selectionStart; glPaint(); const n = document.getElementById('gl-q'); n.focus(); n.setSelectionRange(p, p); };
  }
  window.glSaveRules = async function () {
    const v = { zone: $('#gr-zone').value, subzone: $('#gr-subzone').value, area: $('#gr-area').value };
    if (await guard(() => api.put('/api/settings/gali_rules', { value: v }))) { GL.rules = v; toast('Gali rules saved', 'success'); }
  };
  window.glDel = function (id) {
    const g = GL.items.find((x) => x.id === id); if (!g) return;
    const where = [g.zone, g.subzone, g.area].filter(Boolean).join(' / ') || 'no zone';
    modal('Delete gali ' + g.galiNo, `<p>Gali <b>${esc(g.galiNo)}</b> (${esc(where)}) has <b>${num(g.entries || 0)}</b> field entr${g.entries === 1 ? 'y' : 'ies'}.</p><p>What do you want to delete?</p>
      <div class="form-row"><label><input type="radio" name="gl-m" value="0" checked> Only the gali name from the list (entries stay, nothing else changes)</label></div>
      <div class="form-row"><label><input type="radio" name="gl-m" value="1"> The gali AND all its field entries (cannot be undone)</label></div><div class="form-row" id="gl-cw" style="display:none"><label>Type DELETE to confirm</label><input id="gl-c" class="input"></div>`,
      [{ label: 'Cancel' }, { label: 'Delete', cls: 'btn-danger', onClick: async (m) => {
        const withData = m.querySelector('input[name=gl-m]:checked').value === '1';
        if (withData && $('#gl-c', m).value.trim() !== 'DELETE') { toast('Type DELETE to confirm', 'warning'); return false; }
        const r = await guard(() => api.del('/api/galis/' + encodeURIComponent(id), withData ? { data: '1' } : undefined)); if (!r) return false;
        toast(withData ? `Gali and ${num(r.entriesDeleted)} entries deleted` : 'Gali removed from the list', 'success'); glLoad(); } }]);
    setTimeout(() => { document.querySelectorAll('input[name=gl-m]').forEach((r) => { r.onchange = () => { const w = document.getElementById('gl-cw'); if (w) w.style.display = r.value === '1' && r.checked ? '' : 'none'; }; }); }, 50);
  };
})();

/* ===== Settings: login logo (shown on both login pages, sidebar and officer splash) ===== */
(function () {
  const s1 = RENDER.general;
  RENDER.general = async function (c) {
    await s1.apply(this, arguments);
    if (!isAdmin()) return;
    const first = c && c.querySelector ? c.querySelector('.card') : document.querySelector('#content .card'); if (!first) return;
    const cur = (() => { try { return localStorage.getItem('wasaLogo') || ''; } catch (_) { return ''; } })();
    first.insertAdjacentHTML('beforebegin', `<div class="card" id="lg-card"><h3>Login logo</h3><p class="muted">Shown in the middle of the Admin and Officer login pages, the sidebar and the officer splash screen. Square picture, any size (it is resized automatically).</p>
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div id="lg-prev" style="width:76px;height:76px;border-radius:20px;border:1px solid var(--line);background:${cur ? `url('${cur}') center/cover` : 'var(--g100)'};display:flex;align-items:center;justify-content:center;font-size:2rem">${cur ? '' : '💧'}</div>
      <input type="file" id="lg-file" accept="image/png,image/jpeg,image/webp" hidden><button class="btn btn-primary btn-sm" onclick="document.getElementById('lg-file').click()">Choose logo</button><button class="btn btn-outline btn-sm" id="lg-rm">Use default drop</button></div></div>`);
    const save = async (src) => {
      const r = await guard(() => api.get('/api/settings/main')); const m = (r && r.value) || {};
      if (src) m.logo = src; else delete m.logo;
      if (await guard(() => api.put('/api/settings/main', { value: m }))) { window.wasaSetLogo(src); toast(src ? 'Logo saved' : 'Default logo restored', 'success'); const p = document.getElementById('lg-prev'); if (p) { p.style.background = src ? `url('${src}') center/cover` : 'var(--g100)'; p.textContent = src ? '' : '💧'; } }
    };
    document.getElementById('lg-rm').onclick = () => save('');
    document.getElementById('lg-file').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return; const img = new Image(); const u = URL.createObjectURL(f);
      img.onload = () => { const S = 192, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'); const m = Math.min(img.width, img.height); x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S); URL.revokeObjectURL(u); save(cv.toDataURL('image/webp', 0.85)); };
      img.onerror = () => toast('That file is not a picture', 'error'); img.src = u;
    };
  };
})();
