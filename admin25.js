'use strict';
/* ================= V49: Punjab-level control pages. Visible ONLY to the single Punjab-level account; nobody else sees these pages or any wording about them.
   1. Periods (all districts): open a closed period again, close the open period of any district, history.
   2. Bill options: per district, print the "previous periods" table (with arrears) on the bill.
   3. Access overview: who can do what in every district (read-only picture). ================= */
(() => {
  const SUPER = () => !!(me && me.isSuper);
  const PS = [
    { k: 'sp_periods', t: 'Periods (all districts)', i: 'calendar-check', g: 'Punjab', roles: A, show: SUPER },
    { k: 'sp_bill', t: 'Bill options', i: 'file-invoice', g: 'Punjab', roles: A, show: SUPER },
    { k: 'sp_access', t: 'Access overview', i: 'eye', g: 'Punjab', roles: A, show: SUPER },
  ];
  const at = SECTIONS.findIndex((s) => s.k === 'sec_log');
  SECTIONS.splice(at < 0 ? SECTIONS.length : at + 1, 0, ...PS);
  const st = (s) => `<span class="badge b-${s === 'active' ? 'green' : s === 'closed' ? 'gray' : 'blue'}">${s === 'active' ? 'Open' : s === 'closed' ? 'Closed' : 'Created'}</span>`;
  const rng = (p) => `${esc(p.startDate || '-')} → ${esc(p.endDate || 'open')}`;
  const LBL = { created: 'Created', activated: 'Activated', closed: 'Closed', reopened: 'Opened again', closed_again: 'Closed again', closed_punjab: 'Closed (Punjab level)' };
  const dt = (t) => (t ? new Date(t + 5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : '');

  RENDER.sp_periods = async (c) => {
    const r = await api.get('/api/super/periods', {}, { nocache: true }).catch(() => ({ items: [] })); const P = r.items || [];
    const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
    c.innerHTML = `<div class="card"><h3>Periods of all districts</h3><p class="muted">Open a closed period again, or close the open period of any district. Every action is recorded below.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>District</th><th>Period</th><th>Status</th><th>Dates</th><th>Entries</th><th>Action</th></tr></thead><tbody>${P.map((p, i) => `<tr><td>${esc(p.district)}</td><td>${esc(p.name)}</td><td>${st(p.status)}</td><td>${rng(p)}</td><td>${num(p.entries)}</td><td>${p.status === 'closed' ? `<button class="btn btn-outline btn-sm" data-ro="${i}">Open again</button> ` : ''}${p.status === 'active' ? `<button class="btn btn-warning btn-sm" data-cl="${i}">Close</button> ` : ''}<button class="btn btn-outline btn-sm" data-hi="${i}">History</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">No period in any district yet</td></tr>'}</tbody></table></div><div id="sp-h"></div></div>`;
    const done = (m) => () => RENDER.sp_periods(c).then(() => toast(m, 'success'));
    c.querySelectorAll('[data-ro]').forEach((b) => { b.onclick = async () => { const p = P[+b.dataset.ro]; if (!(await confirmBox(`Open "${p.name}" of ${p.district} again? This is recorded.`, 'Open again'))) return; try { await api.post('/api/super/periods/' + p.id + '/reopen', {}); done('Period opened again')(); } catch (e) { toast(errMsg(e), 'error'); } }; });
    c.querySelectorAll('[data-cl]').forEach((b) => { b.onclick = async () => { const p = P[+b.dataset.cl]; if (!(await confirmBox(`Close the open period "${p.name}" of ${p.district} with end date ${p.endDate || today}? Officers of that district cannot enter data until a period is opened.`, 'Close period', 'btn-warning'))) return; try { await api.post('/api/super/periods/' + p.id + '/close', { endDate: p.endDate || today }); done('Period closed')(); } catch (e) { toast(errMsg(e), 'error'); } }; });
    c.querySelectorAll('[data-hi]').forEach((b) => { b.onclick = async () => { const p = P[+b.dataset.hi]; const h = await api.get('/api/super/periods/' + p.id + '/events', {}, { nocache: true }).catch(() => ({ items: [] })); c.querySelector('#sp-h').innerHTML = `<h4 style="margin-top:14px">History: ${esc(p.district)} · ${esc(p.name)}</h4><ul class="muted">${(h.items || []).map((e) => `<li>${esc(dt(e.at))} · <b>${esc(LBL[e.action] || e.action)}</b> · ${esc(e.by || '')}${e.note ? ' · ' + esc(e.note) : ''}</li>`).join('') || '<li>Nothing recorded</li>'}</ul>`; }; });
  };

  RENDER.sp_bill = async (c) => {
    const r = await api.get('/api/super/bill-options', {}, { nocache: true }).catch(() => ({ items: [] })); const D = r.items || [];
    c.innerHTML = `<div class="card"><h3>Bill options</h3><p class="muted">Print the <b>previous periods</b> table on the bill (Month / Billed / Paid / Adjustment = what stayed unpaid), also called "with arrears". Off = the bill prints as before. The setting is per district and applies to single and bulk bills.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>District</th><th>Previous periods on the bill</th></tr></thead><tbody>${D.map((d) => `<tr><td>${esc(d.name)} <span class="muted">${esc(d.code)}</span></td><td><label><input type="checkbox" data-d="${esc(d.id)}" ${d.history ? 'checked' : ''}> ${d.history ? 'On' : 'Off'}</label></td></tr>`).join('')}</tbody></table></div></div>`;
    c.querySelectorAll('[data-d]').forEach((b) => { b.onchange = async () => { try { await api.put('/api/super/bill-options/' + b.dataset.d, { history: b.checked }); toast('Saved', 'success'); b.parentNode.lastChild.textContent = b.checked ? ' On' : ' Off'; } catch (e) { b.checked = !b.checked; toast(errMsg(e), 'error'); } }; });
  };

  RENDER.sp_access = async (c) => {
    const r = await api.get('/api/super/access-overview', {}, { nocache: true }).catch(() => ({ items: [] })); const D = r.items || [];
    const RL = (typeof ROLE_LABELS !== 'undefined') ? ROLE_LABELS : {};
    const lim = { all: 'All consumers', area: 'Own zone / area only', target: 'Targeted consumers only' };
    c.innerHTML = `<div class="card"><h3>Access overview</h3><p class="muted">A read-only picture of who can do what in each district. To change rules, open the district and use Permissions (Access Matrix).</p>
      ${D.map((d) => `<div class="card" style="margin-top:12px"><h4>${esc(d.name)} <span class="muted">${esc(d.code)} · ${esc(d.status)}</span></h4>
      <div class="tbl-wrap"><table class="tbl"><tbody>
      <tr><td>Active users</td><td>${(d.roles || []).map((x) => `${esc(RL[x.code] || x.code)}: <b>${num(x.n)}</b>`).join(' · ') || '<span class="muted">none</span>'}</td></tr>
      <tr><td>Officer data limit</td><td>${esc(lim[d.officerDataLimit] || d.officerDataLimit)}</td></tr>
      <tr><td>Bill PDF download</td><td>Management: <b>${d.billPdf.management ? 'Yes' : 'No'}</b> · Officers: <b>${d.billPdf.officer ? 'Yes' : 'No'}</b> · Individual overrides: <b>${num(d.billPdf.overrides)}</b> · Previous periods on bill: <b>${d.billPdf.previousPeriods ? 'On' : 'Off'}</b></td></tr>
      <tr><td>Access Matrix rules</td><td>Role rules: <b>${num(d.matrix.roleRules)}</b> · User rules: <b>${num(d.matrix.userRules)}</b> · Field locks: <b>${num(d.matrix.fieldLocks)}</b></td></tr>
      <tr><td>Open period</td><td>${d.openPeriod ? esc(d.openPeriod) : '<span class="muted">none</span>'}</td></tr></tbody></table></div></div>`).join('') || '<p class="muted">No district</p>'}</div>`;
  };
})();
