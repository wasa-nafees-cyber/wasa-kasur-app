'use strict';
/* ================= V29: Settings > Dashboard guide =================
   One page that explains every box on the dashboard: what it shows, which column of the consumer file / which activity feeds it, and how the figure is worked out. */
(() => {
  TABS.push({ k: 'guide', t: 'Dashboard guide' });
  const B = [
    ['Filters (zone, sub-zone, consumer type, commercial category, area, billing period)', 'Consumer file', 'Order: zone first; a sub-zone list appears after a zone is chosen and holds only that zone\'s sub-zones. Consumer type = the CATEGORY column. The commercial category list appears only when Commercial is chosen. Areas can be multi-selected. Every box follows all filters together.'],
    ['Menu (three dots) on every box', 'Same data', 'Pick one figure for the chart (consumers, billed, collection, due, paid bills, bills delivered, visited) or open the table and tick the columns you want. The box widens when the table is shown.'],
    ['Total consumers / billing / collection / due', 'Consumer file + Collection update file', 'Consumers = number of consumer rows. Billing = sum of Billed. Collection = sum of Paid. Due = Billed minus Paid.'],
    ['Billing vs Collection trend', 'Consumer file (period) and bank payments', 'One point per billing period actually uploaded (last 6). Needs at least two periods; nothing is estimated.'],
    ['Consumers by type', 'CATEGORY column', 'Count of consumers for each consumer type.'],
    ['Consumers by service', 'Column named "Service Name" (or any column whose name contains "Service")', 'Per service: consumers, billed amount, collection, amount due. Use the menu to switch the figure.'],
    ['By commercial category', 'COMM CATEGORY column', 'Per commercial category: consumers, billed, collection, amount due (menu). Hidden when the chosen type has no categories.'],
    ['Zone-wise / Sub-zone-wise consumers', 'Zone and sub-zone columns', 'All zones and sub-zones in natural name order (A1, A2, A3 ... B1, B2 ...). Click one to filter the whole dashboard.'],
    ['Town-wise box', 'Area column; Field Activity for bills delivered', 'Bills delivered = consumers of that town with at least one entry in a Bill Delivery form (form money link = Bill delivery, or a form whose name contains "deliver"); Visited = consumers with a visit entry. Non-WASA consumers are never counted.'],
    ['Field activity (menu on the dashboard title)', 'Officer entries', 'Entries, officers and amounts from the forms filled by field officers, for the chosen dates.'],
  ];
  /* Preferences > Chart colours: colour of every zone, sub-zone, consumer type and category (used on the dashboard and the Consumer Map) */
  const KINDS = [['zone', 'Zones', 'zone'], ['sub', 'Sub-zones', 'subzone'], ['type', 'Consumer types', 'ctype'], ['cat', 'Commercial categories', 'category']];
  const p0 = RENDER.prefs;
  RENDER.prefs = async function (c) {
    await p0.apply(this, arguments); if (!isAdmin() || document.getElementById('vz-card')) return;
    await VIZ.load(); const sum = await api.get('/api/consumers/billing-summary', {}).catch(() => null); if (!sum) return;
    const lists = { zone: (sum.options.zones || []), sub: (sum.options.subzones || []), type: (sum.options.ctypes || []), cat: (sum.options.categories || []) };
    const card = document.createElement('div'); card.className = 'card'; card.id = 'vz-card';
    card.innerHTML = `<h3>Chart colours</h3><p class="muted">Choose a colour for any zone, sub-zone, consumer type or category. A zone and its sub-zone may share a colour. The colours are used on the dashboard charts and on the Consumer Map (Colour by: Zone / Sub-zone / Type / Category).</p>` + KINDS.map(([k, t]) => `<details style="margin:8px 0"><summary><b>${t}</b> <span class="muted">(${lists[k].length})</span></summary><div style="display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:8px">${lists[k].map((v) => `<label style="display:flex;align-items:center;gap:6px"><input type="color" data-k="${k}" data-v="${esc(v)}" value="${VIZ.col(k, v, 0)}"> ${esc(v)}</label>`).join('') || '<span class="muted">No values yet.</span>'}</div></details>`).join('') + '<button class="btn btn-primary btn-sm" id="vz-save" style="margin-top:10px">Save colours</button> <button class="btn btn-outline btn-sm" id="vz-reset" style="margin-top:10px">Use default colours</button>';
    c.appendChild(card);
    document.getElementById('vz-save').onclick = () => guard(async () => { const v = { zone: {}, sub: {}, type: {}, cat: {} }; const keep = VIZ.c; document.querySelectorAll('#vz-card input[type=color]').forEach((i) => { const def = (() => { const o = VIZ.c[i.dataset.k]; VIZ.c[i.dataset.k] = {}; const d = VIZ.col(i.dataset.k, i.dataset.v, 0); VIZ.c[i.dataset.k] = o; return d; })(); if (i.value.toLowerCase() !== def.toLowerCase()) v[i.dataset.k][i.dataset.v] = i.value; }); void keep; await api.put('/api/settings/viz_colors', { value: v }); await VIZ.load(); }, 'Colours saved');
    document.getElementById('vz-reset').onclick = () => guard(async () => { await api.put('/api/settings/viz_colors', { value: {} }); await VIZ.load(); document.getElementById('vz-card').remove(); RENDER.prefs(c); }, 'Default colours restored');
  };
  RENDER.guide = async (c) => {
    c.innerHTML = `<div class="card"><h3>Dashboard guide</h3><p class="muted">What every box on the dashboard shows, where its data comes from and how it is worked out.</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>Box</th><th>Data source</th><th>How it is worked out</th></tr></thead><tbody>${B.map((r) => `<tr><td><b>${esc(r[0])}</b></td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table></div></div>`;
  };
})();
