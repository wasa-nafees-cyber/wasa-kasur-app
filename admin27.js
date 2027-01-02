'use strict';
/* ================= V52: Instalments (kist). The Admin makes a plan for a consumer: any number of parts, ANY amount each, on chosen dates.
   Payments (bank list / recoveries) are counted automatically from the consumer's paid figure, earliest instalment first. ================= */
(() => {
  const at = SECTIONS.findIndex((s) => s.k === 'industrial');
  SECTIONS.splice(at < 0 ? SECTIONS.length : at + 1, 0, { k: 'instalments', t: 'Instalments', i: 'calendar-days', g: 'Operations', roles: AM });
  const canEdit = () => isAdmin();
  const ST = { paid: ['Paid', 'green'], overdue: ['Overdue', 'red'], part: ['Part paid', 'amber'], due: ['Due', 'blue'] };
  const st = (s) => badge(ST[s][0], ST[s][1]);
  const rs = (n) => 'Rs ' + num(n);

  RENDER.instalments = async (c) => {
    const r = await api.get('/api/instalments', {}, { nocache: true }).catch(() => ({ items: [], summary: {} })); const P = r.items || []; const S = r.summary || {};
    c.innerHTML = `<div class="card"><h3>Instalments (kist)</h3><p class="muted">A consumer can pay the balance in parts of any amount on dates you choose. Payments are counted automatically from the consumer's paid figure, earliest instalment first.</p>
      <div class="toolbar" style="flex-wrap:wrap"><span class="badge b-blue">${num(S.plans || 0)} active plans</span><span class="badge b-${S.overdue ? 'red' : 'gray'}">${num(S.overdue || 0)} with overdue instalments</span><span class="badge b-gray">Still to collect ${rs(S.remaining || 0)}</span>
      ${canEdit() ? '<button class="btn btn-primary btn-sm" id="ki-new">New plan</button>' : ''}</div>
      <div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>Consumer</th><th>Plan total</th><th>Paid since plan</th><th>Remaining</th><th>Instalments</th><th></th></tr></thead><tbody>${P.length ? P.map((p, i) => `<tr><td><b>${esc(p.consumerNo)}</b><br><span class="muted">${esc(p.name || '')}</span></td><td>${rs(p.total)}</td><td>${rs(p.paidSincePlan)}</td><td>${rs(p.remaining)}</td>
        <td>${p.items.map((x) => `<div style="white-space:nowrap">${esc(x.dueDate)} · ${rs(x.amount)} ${st(x.state)}</div>`).join('')}${p.carried ? '<div class="muted">A new period has started: check this plan.</div>' : ''}</td>
        <td>${canEdit() ? `<button class="btn btn-outline btn-sm" data-cx="${i}">Cancel plan</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="6" class="muted">No active plan.</td></tr>'}</tbody></table></div></div>`;
    c.querySelectorAll('[data-cx]').forEach((b) => { b.onclick = async () => { const p = P[+b.dataset.cx]; if (!(await confirmBox(`Cancel the instalment plan of consumer ${p.consumerNo}?`, 'Cancel plan', 'btn-danger'))) return; try { await api.del('/api/instalments/' + p.id); toast('Plan cancelled', 'success'); RENDER.instalments(c); } catch (e) { toast(errMsg(e), 'error'); } }; });
    const nb = c.querySelector('#ki-new'); if (nb) nb.onclick = () => newPlan(c);
  };

  function newPlan(c) {
    const row = (d, a) => `<div class="toolbar ki-row" style="flex-wrap:nowrap"><input class="input ki-d" type="date" value="${d || ''}" aria-label="Due date"><input class="input ki-a" type="number" min="1" step="any" inputmode="decimal" placeholder="Amount" value="${a || ''}" aria-label="Amount"><button class="btn btn-outline btn-sm ki-x" type="button" aria-label="Remove">×</button></div>`;
    const bg = modal('New instalment plan', `<label class="muted">Consumer number<input class="input" id="ki-no" maxlength="40" inputmode="numeric" style="width:100%"></label><div id="ki-info" class="muted" style="margin:6px 0">Type the consumer number and press Find.</div>
      <button class="btn btn-outline btn-sm" id="ki-find" type="button">Find</button>
      <div id="ki-rows" style="margin-top:10px"></div><button class="btn btn-outline btn-sm" id="ki-add" type="button">+ Add instalment</button>
      <div id="ki-sum" class="muted" style="margin-top:8px"></div>
      <label class="muted" style="display:block;margin-top:8px">Note (optional)<input class="input" id="ki-note" maxlength="200" style="width:100%"></label>`,
    [{ label: 'Close', cls: 'btn-outline' }, { label: 'Save plan', cls: 'btn-primary', keepOpen: true, onClick: async (m, btn) => {
      const items = [...m.querySelectorAll('.ki-row')].map((r) => ({ dueDate: r.querySelector('.ki-d').value, amount: Number(r.querySelector('.ki-a').value) }));
      try { btn.disabled = true; await api.post('/api/instalments', { consumerNo: m.querySelector('#ki-no').value.trim(), items, note: m.querySelector('#ki-note').value.trim() || undefined }); toast('Plan saved', 'success'); m.close(); RENDER.instalments(c); } catch (e) { btn.disabled = false; toast(errMsg(e), 'error'); }
    } }], { wide: true });
    const rows = bg.querySelector('#ki-rows'); let bal = null;
    const sum = () => { const t = [...rows.querySelectorAll('.ki-a')].reduce((s, i) => s + (Number(i.value) || 0), 0); bg.querySelector('#ki-sum').textContent = `Total of instalments: ${rs(t)}${bal != null ? ` · Balance: ${rs(bal)}${t > bal ? ' (too much)' : t < bal ? ` · ${rs(bal - t)} not in the plan` : ''}` : ''}`; };
    const add = (d, a) => { rows.insertAdjacentHTML('beforeend', row(d, a)); const r = rows.lastElementChild; r.querySelector('.ki-x').onclick = () => { r.remove(); sum(); }; r.querySelector('.ki-a').oninput = sum; };
    add(); bg.querySelector('#ki-add').onclick = () => add();
    bg.querySelector('#ki-find').onclick = async () => {
      const no = bg.querySelector('#ki-no').value.trim(); if (!no) return;
      try { const r = await api.get('/api/consumers', { q: no, limit: 5 }, { nocache: true }); const it = (r.items || []).find((x) => String(x.consumerNo || x.consumer_no) === no);
        if (!it) { bal = null; bg.querySelector('#ki-info').textContent = 'Consumer not found.'; return; }
        bal = Number(it.balance) || 0; bg.querySelector('#ki-info').innerHTML = `<b>${esc(it.name || '')}</b> · Balance ${rs(bal)}`; sum();
      } catch (e) { toast(errMsg(e), 'error'); }
    };
  }
})();
