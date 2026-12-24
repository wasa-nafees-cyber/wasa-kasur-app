'use strict';
/* ================= V27: Dashboard = billing, collection and consumer analytics =================
   Numbers come from /api/consumers/billing-summary (SQL totals on the server, cached until the consumer data changes), so 60,000+
   consumers never load into the browser. The field-activity dashboard that used to be here stays reachable in its own tab. */
const _dbR9 = RENDER.dashboard;
const BDX = { f: { period: '', ctype: '', category: '', zone: '', subzone: '', area: '' }, tab: 'bill', metric: 'consumers', sm: 'consumers', cm: 'consumers' };
const BDX_COL = ['#0E8F8A', '#3B82F6', '#F59E0B', '#8B5CF6', '#EF4444', '#10B981', '#EC4899', '#64748B'];
/* colours chosen by the Admin (Settings > Preferences > Chart colours) for zones, sub-zones, consumer types and categories; used on the dashboard and the map */
const VIZ = window.VIZ = { c: { zone: {}, sub: {}, type: {}, cat: {} },
  col(kind, key, i) { const m = (this.c[kind] || {})[key]; if (m) return m; let h = 0; String(key).split('').forEach((ch) => { h = (h * 31 + ch.charCodeAt(0)) >>> 0; }); return BDX_COL[(kind ? h : i) % 8]; },
  async load() { try { const r = await api.get('/api/settings/viz_colors'); const v = (r && r.value) || {}; this.c = { zone: v.zone || {}, sub: v.sub || {}, type: v.type || {}, cat: v.cat || {} }; } catch (_) { /* defaults */ } } };
const bdRs = (n) => 'Rs ' + (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + ' M' : num(Math.round(n)));
const bdPct = (a, b) => (b ? (a / b * 100).toFixed(1) : '0.0') + '%';

function bdDonut(rows, key, fmt, kind) {
  const tot = rows.reduce((a, r) => a + (r[key] || 0), 0);
  if (!tot) return '<p class="muted" style="margin:18px 0">No data for these filters.</p>';
  const R = 52, C = 2 * Math.PI * R; let off = 0;
  const arcs = rows.slice(0, 8).map((r, i) => {
    const len = (r[key] || 0) / tot * C; const s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${VIZ.col(kind, r.key, i)}" stroke-width="22" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"><title>${esc(r.key)}: ${fmt(r[key])} (${bdPct(r[key], tot)})</title></circle>`;
    off += len; return s;
  }).join('');
  const legend = rows.slice(0, 8).map((r, i) => `<div class="bd-lg"><span class="bd-dot" style="background:${VIZ.col(kind, r.key, i)}"></span><span class="bd-n">${esc(r.key)}</span><b>${fmt(r[key])}</b><span class="muted">${bdPct(r[key], tot)}</span></div>`).join('');
  return `<div class="bd-dn"><svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="Distribution chart">${arcs}<text x="70" y="66" text-anchor="middle" class="bd-t1" style="font-size:${String(fmt(tot)).length > 8 ? 11 : 15}px">${fmt(tot)}</text><text x="70" y="82" text-anchor="middle" class="bd-t2">Total</text></svg><div class="bd-legend">${legend}</div></div>`;
}
function bdBars(rows, key, fmt, pick, kind) {
  const max = Math.max(1, ...rows.map((r) => r[key] || 0));
  if (!rows.length) return '<p class="muted">No data for these filters.</p>';
  return rows.slice(0, 300).map((r, i) => `<div class="bd-br${pick && pick !== 'area' ? ' bd-pk' : ''}" ${pick && pick !== 'area' ? `data-v="${esc(r.key)}" onclick="bdSet('${pick}',this.dataset.v)" title="Click to filter"` : ''}><span class="bd-bn" title="${esc(r.key)}">${esc(r.key)}</span><div class="bd-bt"><div style="width:${Math.max(2, (r[key] || 0) / max * 100)}%;background:${VIZ.col(kind, r.key, i)}"></div></div><span class="bd-bv">${fmt(r[key] || 0)}</span></div>`).join('');
}
function bdTrend(t) {
  const parse = (p) => { const d = Date.parse('1 ' + String(p).replace(/[-_/]/g, ' ')); return Number.isFinite(d) ? d : Date.parse(p); };
  let pts = (t.periods || []).map((x) => ({ l: x.period, b: x.billed, c: x.paid, d: parse(x.period) }));
  if (pts.length && pts.every((x) => Number.isFinite(x.d))) pts.sort((a, b) => a.d - b.d); else pts.sort((a, b) => String(a.l).localeCompare(String(b.l), undefined, { numeric: true }));
  pts = pts.slice(-6);
  if (pts.length < 2) {
    const pm = (t.payments || []).slice(-6);
    if (pm.length >= 2) pts = pm.map((x) => ({ l: x.month, b: null, c: x.amount }));
  }
  if (pts.length < 2) return '<p class="muted" style="margin:14px 0">The trend line needs at least two billing periods (or two months of bank payments). It will appear after the next monthly upload. Nothing is estimated.</p>';
  const W = 560, H = 190, P = 34; const vals = pts.flatMap((x) => [x.b || 0, x.c || 0]); const mx = Math.max(1, ...vals);
  const X = (i) => P + i * (W - P * 1.5) / (pts.length - 1), Y = (v) => H - 26 - (v / mx) * (H - 50);
  const line = (k, col) => { const p = pts.filter((x) => x[k] != null); if (p.length < 2) return ''; return `<polyline fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" points="${pts.map((x, i) => x[k] == null ? null : X(i) + ',' + Y(x[k])).filter(Boolean).join(' ')}"/>` + pts.map((x, i) => x[k] == null ? '' : `<circle cx="${X(i)}" cy="${Y(x[k])}" r="3.5" fill="${col}"><title>${esc(x.l)}: ${bdRs(x[k])}</title></circle>`).join(''); };
  const grid = [0, .5, 1].map((f) => `<line x1="${P}" x2="${W - 10}" y1="${Y(mx * f)}" y2="${Y(mx * f)}" class="bd-gl"/><text x="${P - 4}" y="${Y(mx * f) + 3}" text-anchor="end" class="bd-ax">${bdRs(mx * f).replace('Rs ', '')}</text>`).join('');
  const xl = pts.map((x, i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" class="bd-ax">${esc(x.l)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Billing versus collection trend">${grid}${xl}${line('b', '#3B82F6')}${line('c', '#10B981')}</svg><div class="bd-legend row"><span><i class="bd-dot" style="background:#3B82F6"></i>Billing</span><span><i class="bd-dot" style="background:#10B981"></i>Collection</span></div>`;
}

const BD_COLS = [['consumers', 'Consumers', (v) => num(v)], ['pct', '% of consumers', null], ['billed', 'Billed amount', bdRs], ['paid', 'Collection', bdRs], ['balance', 'Amount due', bdRs], ['paidBills', 'Paid bills', (v) => num(v)], ['delivered', 'Bills delivered', (v) => num(v)], ['visited', 'Visited', (v) => num(v)]];
const BD_BOX = {}; /* per box: { m: metric shown in the chart, cols: Set of table columns (empty = chart view) } */
const bdSt = (id) => (BD_BOX[id] = BD_BOX[id] || { m: 'consumers', cols: new Set() });
const dotMenu = (items) => `<span class="amenu" onclick="event.stopPropagation()"><button class="btn btn-outline btn-sm" aria-label="More options" title="More options" onclick="this.parentNode.classList.toggle('open')">\u22EE</button><div class="amenu-box">${items.map((i) => i === '-' ? '<hr style="margin:4px 0;border:0;border-top:1px solid var(--border,#e2e8f0)">' : `<a href="#" onclick="this.closest('.amenu').classList.remove('open');${i[1]};return false">${i[0]}</a>`).join('')}</div></span>`;
function bdBoxMenu(id) {
  const st = bdSt(id); const tab = st.cols.size > 0;
  return dotMenu([...BD_COLS.filter((c) => c[0] !== 'pct').map((c) => [(!tab && st.m === c[0] ? '\u2713 ' : '') + 'Chart: ' + c[1], `bdBox('${id}','m','${c[0]}')`]), '-', ['All details (table)', `bdBox('${id}','all')`], ...BD_COLS.map((c) => [(st.cols.has(c[0]) ? '\u2713 ' : '\u2003') + 'Column: ' + c[1], `bdBox('${id}','col','${c[0]}')`])]);
}
window.bdBox = (id, op, v) => { const st = bdSt(id); if (op === 'm') { st.m = v; st.cols.clear(); } else if (op === 'all') { st.cols = new Set(BD_COLS.map((c) => c[0])); } else if (op === 'col') { if (st.cols.has(v)) st.cols.delete(v); else { if (!st.cols.size) ['consumers'].forEach((x) => st.cols.add(x)); st.cols.add(v); } } bdPaint(); };
/* one analytics box: chart (donut or bars) of one metric, or a table with the columns the user ticked */
function bdBoxHtml(id, title, sub, rows, kind, shape, pick, tot) {
  const st = bdSt(id); const tab = st.cols.size > 0; const clean = rows.filter((x) => x.key !== undefined);
  const def = BD_COLS.find((c) => c[0] === st.m) || BD_COLS[0];
  let inner;
  if (!clean.length) inner = '<p class="muted">No data for these filters.</p>';
  else if (tab) {
    const cols = BD_COLS.filter((c) => st.cols.has(c[0])); const T = Math.max(1, tot || clean.reduce((a, r) => a + (r.consumers || 0), 0));
    inner = `<div class="table-wrap"><table class="table bd-tb"><thead><tr><th>${esc(title.replace(/^.*by /i, '').replace(/-wise.*/, ''))}</th>${cols.map((c) => `<th style="text-align:right">${c[1]}</th>`).join('')}</tr></thead><tbody>${clean.map((r, i) => `<tr${pick ? ` class="bd-pk" data-v="${esc(r.key)}" onclick="bdSet('${pick}',this.dataset.v)"` : ''}><td><span class="bd-dot" style="background:${VIZ.col(kind, r.key, i)}"></span> ${esc(r.key)}</td>${cols.map((c) => `<td style="text-align:right">${c[0] === 'pct' ? bdPct(r.consumers || 0, T) : c[2](r[c[0]] || 0)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  } else {
    const data = clean.map((r) => ({ key: r.key, v: Math.max(0, r[st.m] || 0) }));
    inner = shape === 'bars' ? bdBars(data, 'v', def[2], pick, kind) : bdDonut(data, 'v', def[2], kind);
  }
  return `<div class="card bd-c${tab ? ' bd-wide' : ''}"><div class="bd-ah"><div><h4>${title}</h4><div class="muted bd-sub">${tab ? clean.length + ' rows \u00B7 ' + st.cols.size + ' columns' : def[1]}${sub ? ' \u00B7 ' + sub : ''}</div></div><span class="bd-dots">${bdBoxMenu(id)}</span></div>${inner}</div>`;
}
const bdNat = (a, b) => String(a.key).localeCompare(String(b.key), undefined, { numeric: true, sensitivity: 'base' });
window.bdSet = (k, v) => { const m = MS[{ zone: 'bz', subzone: 'bs', area: 'ba' }[k]]; if (m) { m.sel = new Set([v]); if (k === 'zone') { MS.bs.sel.clear(); MS.ba.sel.clear(); } if (k === 'subzone') MS.ba.sel.clear(); } guard(bdDraw); };
const bdF = () => ({ zone: msJoin('bz'), subzone: msJoin('bs'), ctype: msJoin('bt'), category: msJoin('bc'), area: msJoin('ba'), period: msJoin('bp') });
const msJoin = (id) => (MS[id] ? [...MS[id].sel].join('|') : '');
const bdOpts = (list, n) => (list || []).map((v) => ({ v, t: String(v) }));
function bdFilters(o) {
  const host = $('#bd-f'); const first = !$('#ms-bz');
  if (first) {
    const wrap = (id, label, cb) => msHtml(id, label, [], cb);
    const go = () => guard(bdDraw);
    host.innerHTML = wrap('bz', 'All zones', () => { MS.bs.sel.clear(); MS.ba.sel.clear(); go(); }) + `<span id="bw-s" style="display:none">${wrap('bs', 'All sub-zones', () => { MS.ba.sel.clear(); go(); })}</span>` + wrap('bt', 'All consumer types', () => { MS.bc.sel.clear(); go(); }) + `<span id="bw-c" style="display:none">${wrap('bc', 'All commercial categories', go)}</span>` + wrap('ba', 'All areas', go) + wrap('bp', 'All billing periods', go) + '<button class="btn btn-outline btn-sm" id="bf-reset">Reset</button>';
    $('#bf-reset').onclick = () => { ['bz', 'bs', 'bt', 'bc', 'ba', 'bp'].forEach((k) => MS[k].sel.clear()); go(); };
  }
  msSetOpts('bz', bdOpts(o.zones)); msSetOpts('bs', bdOpts(o.subzones)); msSetOpts('bt', bdOpts(o.ctypes)); msSetOpts('bc', bdOpts(o.categories)); msSetOpts('ba', bdOpts(o.areas)); msSetOpts('bp', bdOpts(o.periods));
  const com = [...MS.bt.sel].some((v) => /commercial/i.test(v)); if (!com && MS.bc.sel.size) MS.bc.sel.clear();
  $('#bw-s').style.display = MS.bz.sel.size ? '' : 'none'; if (!MS.bz.sel.size) MS.bs.sel.clear();
  $('#bw-c').style.display = com && (o.categories || []).length ? '' : 'none';
}
async function bdDraw() {
  const r = await api.get('/api/consumers/billing-summary', bdF()); if (!$('#bd-body')) return; BDX.last = r; bdFilters(r.options); bdPaint();
}
function bdPaint() {
  const r = BDX.last; if (!r || !$('#bd-body')) return; const t = r.totals, g = r.groups;
  const kpi = (l, v, sub, cls) => `<div class="kpi bd-k ${cls}"><div class="l">${l}</div><div class="v">${v}</div><div class="muted bd-s">${sub}</div></div>`;
  const noCat = (g.category || []).filter((x) => x.key && x.key !== '(none)'); const com = [...MS.bt.sel].some((v) => /commercial/i.test(v));
  const svc = g.service || [];
  $('#bd-body').innerHTML = `<div class="grid bd-kpis">${kpi('TOTAL CONSUMERS', num(t.consumers), num(t.unpaid || 0) + ' with a balance', 'k1')}${kpi('TOTAL BILLING', bdRs(t.billed), 'Billed amount', 'k2')}${kpi('TOTAL COLLECTION', bdRs(t.paid), bdPct(t.paid, t.billed) + ' of billing', 'k3')}${kpi('TOTAL DUE', bdRs(t.balance), 'Billed minus paid', 'k4')}</div>
  <div class="bd-grid">
    <div class="card bd-c"><h4>Billing vs Collection trend</h4><div class="muted bd-sub">Real history only</div>${bdTrend(r.trend || {})}</div>
    ${bdBoxHtml('type', 'Consumers by type', '', g.ctype || [], 'type', 'donut', null, t.consumers)}
    ${bdBoxHtml('svc', 'Consumers by service', '', svc, 'svc', 'donut', null, t.consumers).replace('No data for these filters.', 'No service column (for example "Service Name") was found in the consumer file.')}
    ${com && noCat.length ? bdBox('cat', 'By commercial category', '', noCat, 'cat', 'donut', null, t.consumers) : ''}
    ${bdBoxHtml('zone', 'Zone-wise consumers', 'click a zone to filter', [...(g.zone || [])].sort(bdNat), 'zone', 'bars', 'zone', t.consumers)}
    ${bdBoxHtml('sub', 'Sub-zone-wise consumers', 'click a sub-zone to filter', [...(g.subzone || [])].sort(bdNat), 'sub', 'bars', 'subzone', t.consumers)}
  </div>
  ${bdBoxHtml('area', 'Town-wise', MS.bz.sel.size ? '' : 'all zones', [...(g.area || [])].filter((x) => x.key !== '(none)').sort(bdNat), 'area', 'bars', 'area', t.consumers).replace('class="card bd-c', 'class="card bd-c bd-wide')}
  ${t.billed || t.paid ? '' : '<p class="muted" style="margin-top:14px">Billing and collection amounts appear after the "Collection update" file is uploaded under Consumers.</p>'}`;
}
window.bdTab = bdTab;
function bdTab(k) {
  BDX.tab = k; const ti = $('#bd-title'); if (ti) ti.textContent = k === 'bill' ? 'Billing & collection' : 'Field activity'; document.querySelectorAll('.amenu.open').forEach((e) => e.classList.remove('open'));
  $('#bd-bill').style.display = k === 'bill' ? '' : 'none'; $('#bd-act').style.display = k === 'act' ? '' : 'none';
  if (k === 'act' && !$('#bd-act').firstChild) guard(() => _dbR9($('#bd-act')));
}
RENDER.dashboard = async (c) => {
  c.innerHTML = `${roBanner()}<div class="bd-top"><h3 id="bd-title" style="margin:0">Billing &amp; collection</h3><span class="bd-dots" id="bd-tabs">${dotMenu([['Billing & collection', "bdTab('bill')"], ['Field activity', "bdTab('act')"]])}</span></div>
    <div id="bd-bill"><div class="card bd-fc"><div class="toolbar" id="bd-f"></div></div><div id="bd-body"><div class="loading">Loading...</div></div></div><div id="bd-act" style="display:none"></div>`;
  BDX.tab = 'bill'; await VIZ.load(); await bdDraw();
};
