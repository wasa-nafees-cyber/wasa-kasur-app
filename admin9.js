'use strict';
/* ================= V27: Dashboard = billing, collection and consumer analytics =================
   Numbers come from /api/consumers/billing-summary (SQL totals on the server, cached until the consumer data changes), so 60,000+
   consumers never load into the browser. The field-activity dashboard that used to be here stays reachable in its own tab. */
const _dbR9 = RENDER.dashboard;
const BDX = { f: { period: '', ctype: '', category: '', zone: '', subzone: '', area: '' }, tab: 'bill', metric: 'consumers', sm: 'consumers', cm: 'consumers' };
const BDX_COL = ['#0E8F8A', '#3B82F6', '#F59E0B', '#8B5CF6', '#EF4444', '#10B981', '#EC4899', '#64748B'];
const bdRs = (n) => 'Rs ' + (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + ' M' : num(Math.round(n)));
const bdPct = (a, b) => (b ? (a / b * 100).toFixed(1) : '0.0') + '%';

function bdDonut(rows, key, fmt) {
  const tot = rows.reduce((a, r) => a + (r[key] || 0), 0);
  if (!tot) return '<p class="muted" style="margin:18px 0">No data for these filters.</p>';
  const R = 52, C = 2 * Math.PI * R; let off = 0;
  const arcs = rows.slice(0, 8).map((r, i) => {
    const len = (r[key] || 0) / tot * C; const s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${BDX_COL[i % 8]}" stroke-width="22" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"><title>${esc(r.key)}: ${fmt(r[key])} (${bdPct(r[key], tot)})</title></circle>`;
    off += len; return s;
  }).join('');
  const legend = rows.slice(0, 8).map((r, i) => `<div class="bd-lg"><span class="bd-dot" style="background:${BDX_COL[i % 8]}"></span><span class="bd-n">${esc(r.key)}</span><b>${fmt(r[key])}</b><span class="muted">${bdPct(r[key], tot)}</span></div>`).join('');
  return `<div class="bd-dn"><svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="Distribution chart">${arcs}<text x="70" y="66" text-anchor="middle" class="bd-t1" style="font-size:${String(fmt(tot)).length > 8 ? 11 : 15}px">${fmt(tot)}</text><text x="70" y="82" text-anchor="middle" class="bd-t2">Total</text></svg><div class="bd-legend">${legend}</div></div>`;
}
function bdBars(rows, key, fmt, pick) {
  const max = Math.max(1, ...rows.map((r) => r[key] || 0));
  if (!rows.length) return '<p class="muted">No data for these filters.</p>';
  return rows.slice(0, 300).map((r, i) => `<div class="bd-br${pick && pick !== 'area' ? ' bd-pk' : ''}" ${pick && pick !== 'area' ? `data-v="${esc(r.key)}" onclick="bdSet('${pick}',this.dataset.v)" title="Click to filter"` : ''}><span class="bd-bn" title="${esc(r.key)}">${esc(r.key)}</span><div class="bd-bt"><div style="width:${Math.max(2, (r[key] || 0) / max * 100)}%;background:${BDX_COL[i % 8]}"></div></div><span class="bd-bv">${fmt(r[key] || 0)}</span></div>`).join('');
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

const dotMenu = (items) => `<span class="amenu" onclick="event.stopPropagation()"><button class="btn btn-outline btn-sm" aria-label="More options" title="More options" onclick="this.parentNode.classList.toggle('open')">\u22EE</button><div class="amenu-box">${items.map((i) => `<a href="#" onclick="this.closest('.amenu').classList.remove('open');${i[1]};return false">${i[0]}</a>`).join('')}</div></span>`;
const BD_METRICS = { consumers: ['Consumers', 'consumers', (v) => num(v)], collection: ['Collection', 'paid', bdRs], billed: ['Billed amount', 'billed', bdRs], due: ['Amount due', 'balance', bdRs], delivered: ['Bills delivered', 'delivered', (v) => num(v)] };
function bdArea(rows, t) {
  const m = BD_METRICS[BDX.metric] || BD_METRICS.consumers; const list = rows.filter((x) => x.key && x.key !== '(none)').map((x) => ({ key: x.key, v: Math.max(0, x[m[1]] || 0) })).sort((a, b) => b.v - a.v);
  const where = BDX.f.subzone ? 'Sub-zone ' + BDX.f.subzone : BDX.f.zone ? 'Zone ' + BDX.f.zone : 'All zones';
  const menu = dotMenu(Object.keys(BD_METRICS).map((k) => [(BDX.metric === k ? '\u2713 ' : '') + BD_METRICS[k][0], `bdMetric('${k}')`]));
  return `<div class="card bd-c bd-wide"><div class="bd-ah"><div><h4>Town-wise: ${m[0]}</h4><div class="muted bd-sub">${esc(where)} \u00B7 ${list.length} towns \u00B7 use the menu to switch between consumers, collection, billed amount, amount due and bills delivered</div></div><span class="bd-dots">${menu}</span></div>${list.length ? `<div class="bd-areas">${bdBars(list, 'v', m[2], 'area')}</div>` : '<p class="muted">No towns for these filters.</p>'}</div>`;
}
window.bdSM = (w, k) => { BDX[w] = k; guard(bdDraw); };
window.bdMetric = (k) => { BDX.metric = k; guard(bdDraw); };
window.bdSet = (k, v) => { BDX.f[k] = v; if (k === 'zone') { BDX.f.subzone = ''; BDX.f.area = ''; } if (k === 'subzone') BDX.f.area = ''; guard(bdDraw); };
async function bdDraw() {
  const r = await api.get('/api/consumers/billing-summary', BDX.f); if (!$('#bd-body')) return;
  const o = r.options, t = r.totals, g = r.groups;
  const sel = (id, label, list, cur) => `<select id="${id}" class="input"><option value="">${label}</option>${list.map((v) => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
  $('#bd-f').innerHTML = sel('bf-period', 'All billing periods', o.periods, BDX.f.period) + sel('bf-ctype', 'All consumer types', o.ctypes, BDX.f.ctype) + ((o.categories || []).length ? sel('bf-cat', 'All categories', o.categories, BDX.f.category) : '') + sel('bf-zone', 'All zones', o.zones, BDX.f.zone) + sel('bf-subzone', 'All sub-zones', o.subzones, BDX.f.subzone) + sel('bf-area', 'All areas', o.areas, BDX.f.area) + '<button class="btn btn-outline btn-sm" id="bf-reset">Reset</button>';
  const kpi = (l, v, sub, cls) => `<div class="kpi bd-k ${cls}"><div class="l">${l}</div><div class="v">${v}</div><div class="muted bd-s">${sub}</div></div>`;
  const card = (title, inner, sub) => `<div class="card bd-c"><h4>${title}</h4>${sub ? `<div class="muted bd-sub">${sub}</div>` : ''}${inner}</div>`;
  const cnt = (v) => num(v), rsf = (v) => bdRs(v);
  const SM = { consumers: ['Consumers', 'consumers', cnt], billed: ['Billed amount', 'billed', rsf], paid: ['Collection', 'paid', rsf], balance: ['Amount due', 'balance', rsf] };
  const mcard = (title, st, rows, empty) => { const m = SM[BDX[st]] || SM.consumers; const menu = dotMenu(Object.keys(SM).map((k) => [(BDX[st] === k ? '\u2713 ' : '') + SM[k][0], `bdSM('${st}','${k}')`]));
    return `<div class="card bd-c"><div class="bd-ah"><div><h4>${title}</h4><div class="muted bd-sub">${m[0]}</div></div><span class="bd-dots">${menu}</span></div>${rows.length ? bdDonut(rows.map((x) => ({ key: x.key, v: Math.max(0, x[m[1]] || 0) })), 'v', m[2]) : empty}</div>`; };
  const nat = (a, b) => String(a.key).localeCompare(String(b.key), undefined, { numeric: true, sensitivity: 'base' });
  const byType = g.ctype || [];
  const svc = g.service || [];
  const cats = (g.category || []).filter((x) => x.key && x.key !== '(none)'); /* Residential and other types have no category: the filter and these charts disappear */
  $('#bd-body').innerHTML = `<div class="grid bd-kpis">${kpi('TOTAL CONSUMERS', num(t.consumers), num(t.unpaid || 0) + ' with a balance', 'k1')}${kpi('TOTAL BILLING', bdRs(t.billed), 'Billed amount', 'k2')}${kpi('TOTAL COLLECTION', bdRs(t.paid), bdPct(t.paid, t.billed) + ' of billing', 'k3')}${kpi('TOTAL DUE', bdRs(t.balance), 'Billed minus paid', 'k4')}</div>
  <div class="bd-grid">
    ${card('Billing vs Collection trend', bdTrend(r.trend || {}), 'Real history only')}
    ${card('Consumers by type', bdDonut(byType.map((x) => ({ key: x.key, v: x.consumers })), 'v', cnt))}
    ${mcard('Consumers by service', 'sm', svc, svc.length ? '' : '<p class="muted">No service column (for example "Service Name") was found in the consumer file.</p>')}
    ${cats.length ? mcard('By commercial category', 'cm', cats, '') : ''}
    ${card('Zone-wise consumers', bdBars([...(g.zone || [])].sort(nat).map((x) => ({ key: x.key, v: x.consumers })), 'v', cnt, 'zone'), 'Click a zone to filter')}
    ${card('Sub-zone-wise consumers', bdBars([...(g.subzone || [])].sort(nat).map((x) => ({ key: x.key, v: x.consumers })), 'v', cnt, 'subzone'), 'Click a sub-zone to see its towns below')}
  </div>
  ${bdArea(g.area || [], t)}${t.billed || t.paid ? '' : '<p class="muted" style="margin-top:14px">Billing and collection amounts appear after the "Collection update" file is uploaded under Consumers.</p>'}`;
  const bind = (id, k, reset) => { $(id).onchange = () => { BDX.f[k] = $(id).value; reset.forEach((x) => { BDX.f[x] = ''; }); guard(bdDraw); }; };
  bind('#bf-period', 'period', []); bind('#bf-ctype', 'ctype', ['category']); if ($('#bf-cat')) bind('#bf-cat', 'category', []); bind('#bf-zone', 'zone', ['subzone', 'area']); bind('#bf-subzone', 'subzone', ['area']); bind('#bf-area', 'area', []);
  $('#bf-reset').onclick = () => { BDX.f = { period: '', ctype: '', category: '', zone: '', subzone: '', area: '' }; guard(bdDraw); };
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
  BDX.tab = 'bill'; await bdDraw();
};
