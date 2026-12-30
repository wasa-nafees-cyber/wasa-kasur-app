'use strict';
/* ================= V28: Consumers page, report-style tools =================
   Actions menu (Columns, Filter, Sort, Aggregate, Highlight, Rows per page, Reset, Download); search stays instant (no Go button),
   click a column heading to sort, a pencil on every row for the Admin that opens the edit form, and the edit form laid out in
   sections (Consumer info, Address, Category, Services, Additional information) with inline checks. */
(() => {
  CN.sort = null; try { CN.hl = JSON.parse(localStorage.getItem('wasaCnHl') || '[]'); } catch (_) { CN.hl = []; }
  const SEC = [
    ['CONSUMER INFO', /consumer|name|father|cnic|contact|phone|mobile|email|cell/i],
    ['ADDRESS', /address|area|zone|town|gali|building|floor|property|street|sector|block|milestone|walk|location|city/i],
    ['CATEGORY', /categor|status|type|class/i],
    ['SERVICES', /service|aquif|motor|pump|washroom|dia|discharge|connection|meter/i]];
  const secOf = (k) => { const hit = SEC.find((s) => s[1].test(k)); return hit ? hit[0] : 'ADDITIONAL INFORMATION'; };
  const CNRE = /^consumer\s*(no\b|no\.|number|#|id)/i;

  const p0 = cnParams;
  cnParams = function () { const p = p0.apply(this, arguments); if (CN.sort) { p.sort = CN.sort.col; p.dir = CN.sort.dir; } return p; };

  const sortModal = () => {
    modal('Sort', `<div class="form-row"><label>Column</label><select id="so-c" class="input"><option value="">(default order)</option>${CN.cols.map((c) => `<option ${CN.sort && CN.sort.col === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div><div class="form-row"><label>Direction</label><select id="so-d" class="input"><option value="asc">Ascending (A to Z, small to big)</option><option value="desc" ${CN.sort && CN.sort.dir === 'desc' ? 'selected' : ''}>Descending (Z to A, big to small)</option></select></div>`, [{ label: 'Cancel' }, { label: 'Apply', cls: 'btn-primary', onClick: (bg) => { const c = $('#so-c', bg).value; CN.sort = c ? { col: c, dir: $('#so-d', bg).value } : null; CN.off = 0; cnLoad(); } }]);
  };
  const COLORS = [['Yellow', '#FEF3C7'], ['Green', '#DCFCE7'], ['Red', '#FEE2E2'], ['Blue', '#DBEAFE']];
  const hlModal = () => {
    const rows = CN.hl.length ? CN.hl.map((x) => ({ ...x })) : [{ column: '', op: 'contains', value: '', color: '#FEF3C7' }];
    const paint = (bg) => {
      $('.modal-bd', bg).innerHTML = '<p class="muted">Colour the rows that match. Only the rows on screen are coloured; nothing is changed in the data.</p>' + rows.map((r, i) => `<div class="toolbar"><select class="input" data-i="${i}" data-w="column"><option value="">Column...</option>${CN.cols.map((c) => `<option ${r.column === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><select class="input" data-i="${i}" data-w="op">${[['contains', 'contains'], ['equals', 'equals'], ['gt', 'is more than'], ['lt', 'is less than']].map(([v, t]) => `<option value="${v}" ${r.op === v ? 'selected' : ''}>${t}</option>`).join('')}</select><input class="input" data-i="${i}" data-w="value" value="${esc(r.value)}" placeholder="Value"><select class="input" data-i="${i}" data-w="color">${COLORS.map(([n, v]) => `<option value="${v}" ${r.color === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`).join('') + (rows.length < 3 ? '<button class="btn btn-outline btn-sm" data-add>+ Add rule</button>' : '');
      bg.querySelectorAll('[data-w]').forEach((e) => e.addEventListener('input', () => { rows[+e.dataset.i][e.dataset.w] = e.value; }));
      const a = bg.querySelector('[data-add]'); if (a) a.onclick = () => { rows.push({ column: '', op: 'contains', value: '', color: '#DCFCE7' }); paint(bg); };
    };
    const bg = modal('Highlight', '', [{ label: 'Clear', onClick: () => { CN.hl = []; try { localStorage.removeItem('wasaCnHl'); } catch (_) { /* ignore */ } cnDecorate(); } }, { label: 'Cancel' }, { label: 'Apply', cls: 'btn-primary', onClick: () => { CN.hl = rows.filter((r) => r.column && r.value !== ''); try { localStorage.setItem('wasaCnHl', JSON.stringify(CN.hl)); } catch (_) { /* ignore */ } cnDecorate(); } }], { wide: true });
    paint(bg);
  };
  window.cnSortM = sortModal; window.cnHlM = hlModal;
  window.cnAggregate = async () => {
    const r = await guard(() => api.get('/api/consumers', Object.assign(cnParams(), { limit: 1, sums: 1, count: 1 }))); if (!r) return;
    const s = r.sums || {}; const rs = (v) => 'Rs ' + num(Math.round(v || 0));
    modal('Aggregate', `<p class="muted">For the consumers that match the search and filters (${num(r.total != null ? r.total : s.n)} consumers).</p><div class="kv"><b>Consumers</b><span>${num(s.n != null ? s.n : r.total)}</span></div>${'billed' in s ? `<div class="kv"><b>Billed</b><span>${rs(s.billed)}</span></div>` : ''}${'paid' in s ? `<div class="kv"><b>Paid</b><span>${rs(s.paid)}</span></div>` : ''}${'billed' in s ? `<div class="kv"><b>Balance (billed minus paid)</b><span>${rs((s.billed || 0) - (s.paid || 0))}</span></div>` : ''}`, [{ label: 'Close' }]);
  };
  window.cnReset = () => { CN.filters = []; CN.sort = null; CN.q = ''; CN.col = ''; CN.hl = []; CN.off = 0; CN.limit = 50; try { localStorage.removeItem('wasaCnCols'); localStorage.removeItem('wasaCnHl'); } catch (_) { /* ignore */ } goSec('consumers', true); toast('Report reset', 'success'); };

  /* sort arrows, highlight colours and the pencil are added after every load */
  function cnDecorate() {
    const body = document.getElementById('cn-body'); const tb = body && body.querySelector('table'); if (!tb || !CN.rows) return;
    const head = tb.querySelector('thead tr'); const isNo = (t) => t === 'No';
    [...head.children].forEach((th) => {
      if (th.dataset.s) { th.querySelector('.cn-ar') && th.querySelector('.cn-ar').remove(); } const t = th.textContent.replace(/[▲▼]\s*$/, '').trim(); if (!t || t === 'Location') return;
      const col = isNo(t) ? (CN.cols.find((c) => CNRE.test(c)) || 'Consumer No') : t; th.dataset.s = '1'; th.style.cursor = 'pointer'; th.title = 'Click to sort';
      if (CN.sort && CN.sort.col === col) th.insertAdjacentHTML('beforeend', `<span class="cn-ar"> ${CN.sort.dir === 'asc' ? '▲' : '▼'}</span>`);
      th.onclick = () => { CN.sort = CN.sort && CN.sort.col === col ? (CN.sort.dir === 'asc' ? { col, dir: 'desc' } : null) : { col, dir: 'asc' }; CN.off = 0; cnLoad(); };
    });
    const rows = [...tb.querySelectorAll('tbody tr')];
    rows.forEach((tr, i) => {
      const x = CN.rows[i]; if (!x) return; tr.style.background = '';
      for (const h of CN.hl) { const v = String((x.data || {})[h.column] ?? ''); const n = parseFloat(v.replace(/,/g, '')); const w = h.value; const ok = h.op === 'equals' ? v.toLowerCase() === w.toLowerCase() : h.op === 'gt' ? n > parseFloat(w) : h.op === 'lt' ? n < parseFloat(w) : v.toLowerCase().includes(w.toLowerCase()); if (ok) { tr.style.background = h.color; break; } }
      if (window.WasaBill && window.CN_BILL && x.consumerNo && !tr.querySelector('.bill-btn')) tr.insertAdjacentHTML('beforeend', `<td>${WasaBill.btn(x.consumerNo, 'Bill')}</td>`);
      if (can('consumers', 'edit') && !tr.querySelector('.cn-pen')) tr.insertAdjacentHTML('beforeend', `<td><button type="button" class="fc-dots cn-pen" aria-label="Edit consumer" title="Edit" onclick="event.stopPropagation();cnEdit(${i})">&#9998;</button></td>`);
    });
    if (window.CN_BILL && !head.querySelector('.cn-bill-h')) head.insertAdjacentHTML('beforeend', '<th class="cn-bill-h" style="width:60px"></th>');
    if (can('consumers', 'edit') && !head.querySelector('.cn-pen-h')) head.insertAdjacentHTML('beforeend', '<th class="cn-pen-h" style="width:40px"></th>');
  }
  const l0 = cnLoad;
  cnLoad = async function () { const r = await l0.apply(this, arguments); try { cnDecorate(); } catch (_) { /* decoration only */ } return r; };

  const r0 = RENDER.consumers;
  RENDER.consumers = async function (c) {
    await r0.apply(this, arguments);
    const am = c.querySelector('.toolbar .amenu'); if (am && !am.dataset.v28) {
      const it = (t, f) => `<a href="#" onclick="this.closest('.amenu').classList.remove('open');${f};return false">${t}</a>`;
      const h = (t) => `<div class="am-h">${t}</div>`;
      am.dataset.v28 = '1'; am.innerHTML = `<button class="btn btn-outline btn-sm" onclick="this.parentNode.classList.toggle('open')">Actions ▾</button><div class="amenu-box">${it('Columns…', 'cnAction()')}${it('Filters…', 'cnFilters()')}${h('Data')}${it('Sort…', 'cnSortM()')}${it('Aggregate (totals)', 'cnAggregate()')}${h('Format')}${it('Highlight…', 'cnHlM()')}${it('Rows per page…', 'cnRows()')}${h('Report')}${it('Reset report', 'cnReset()')}${h('Download')}${it('Download filtered', 'cnExport(false)')}${it('Download all', 'cnExport(true)')}</div>`;
    }
  };

  /* edit / create form in sections */
  cnEdit = function (i) {
    const x = i === undefined ? null : CN.rows[i];
    const keys = x ? Object.keys(x.data) : (CN.cols.length ? CN.cols : ['Consumer No', 'Name', 'Address', 'Phone']);
    const groups = new Map(); ['CONSUMER INFO', 'ADDRESS', 'CATEGORY', 'SERVICES', 'ADDITIONAL INFORMATION'].forEach((g) => groups.set(g, []));
    keys.forEach((k) => groups.get(secOf(k)).push(k));
    const field = (k) => { const req = CNRE.test(k); return `<div class="form-row"><label>${esc(k)}${req ? ' <span style="color:#DC2626">*</span>' : ''}</label><input class="input" data-k="${esc(k)}" ${req ? 'data-req="1"' : ''} value="${esc(x ? x.data[k] : '')}"><div class="ce-fe err" style="min-height:0"></div></div>`; };
    const body = [...groups].filter(([, a]) => a.length).map(([g, a]) => `<div class="ce-sec"><div class="ce-h">${g}</div><div class="ce-grid">${a.map(field).join('')}</div></div>`).join('') + '<div class="err" id="ce-err"></div>';
    modal(x ? 'Edit consumer ' + x.consumerNo : 'Add consumer', body, [{ label: 'Cancel' }, { label: x ? 'Apply Changes' : 'Create', cls: 'btn-primary', onClick: async (bg) => {
      let bad = false; bg.querySelectorAll('[data-k]').forEach((e) => { const m = e.parentNode.querySelector('.ce-fe'); const miss = e.dataset.req && !e.value.trim(); m.textContent = miss ? 'This field is required' : ''; e.style.borderColor = miss ? '#DC2626' : ''; if (miss) bad = true; });
      if (bad) return false;
      const data = {}; bg.querySelectorAll('[data-k]').forEach((e) => { data[e.dataset.k] = e.value.trim(); });
      try { if (x) await api.put('/api/consumers/' + x.id, { data }); else await api.post('/api/consumers', { data }); toast('Saved', 'success'); cnLoad(); } catch (e) { $('#ce-err', bg).textContent = errMsg(e); return false; }
    } }], { wide: true });
  };
})();
