'use strict';
/* ================= V29: Settings > Dashboard guide =================
   One page that explains every box on the dashboard: what it shows, which column of the consumer file / which activity feeds it, and how the figure is worked out. */
(() => {
  TABS.push({ k: 'guide', t: 'Dashboard guide' });
  const B = [
    ['Filters (period, consumer type, category, zone, sub-zone, area)', 'Consumer file', 'Period = billing period column. Consumer type = the CATEGORY column (Residential, Commercial, Industrial...). Category = the COMM CATEGORY column, shown only when the chosen type has categories. Zone / sub-zone / area = the location columns. Every box below follows these filters at once.'],
    ['Total consumers / billing / collection / due', 'Consumer file + Collection update file', 'Consumers = number of consumer rows. Billing = sum of Billed. Collection = sum of Paid. Due = Billed minus Paid.'],
    ['Billing vs Collection trend', 'Consumer file (period) and bank payments', 'One point per billing period actually uploaded (last 6). Needs at least two periods; nothing is estimated.'],
    ['Consumers by type', 'CATEGORY column', 'Count of consumers for each consumer type.'],
    ['Consumers by service', 'Column named "Service Name" (or any column whose name contains "Service")', 'Per service: consumers, billed amount, collection, amount due. Use the menu to switch the figure.'],
    ['By commercial category', 'COMM CATEGORY column', 'Per commercial category: consumers, billed, collection, amount due (menu). Hidden when the chosen type has no categories.'],
    ['Zone-wise / Sub-zone-wise consumers', 'Zone and sub-zone columns', 'All zones and sub-zones in natural name order (A1, A2, A3 ... B1, B2 ...). Click one to filter the whole dashboard.'],
    ['Town-wise box', 'Area column; Field Activity for bills delivered', 'Menu switches between Consumers, Collection, Billed, Due and Bills delivered. Bills delivered = consumers of that town who have at least one Bill Delivery entry; consumers marked Non-WASA are never counted.'],
    ['Field activity (menu on the dashboard title)', 'Officer entries', 'Entries, officers and amounts from the forms filled by field officers, for the chosen dates.'],
  ];
  RENDER.guide = async (c) => {
    c.innerHTML = `<div class="card"><h3>Dashboard guide</h3><p class="muted">What every box on the dashboard shows, where its data comes from and how it is worked out.</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>Box</th><th>Data source</th><th>How it is worked out</th></tr></thead><tbody>${B.map((r) => `<tr><td><b>${esc(r[0])}</b></td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table></div></div>`;
  };
})();
