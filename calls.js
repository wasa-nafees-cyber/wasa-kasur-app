/* WASA consumer calls - shared by the admin panel (Make a Call page) and the officer app (call button on a consumer).
   Shows the consumer from the master data, lets the user ring the number, then records the real outcome of that call attempt.
   Every attempt is a separate record on the server; nothing is overwritten. */
(function () {
  'use strict';
  var CATS = null, st = document.createElement('style');
  st.textContent = '.wc{font-size:14px;color:var(--ink,#0A2540)}.wc *{box-sizing:border-box}.wc-hd{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;margin-bottom:12px}.wc-hd h3{font-size:16px;font-weight:600;margin:0}.wc-sub{color:var(--ink-3,#697386);font-size:13px}' +
    '.wc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px 16px;margin:12px 0;padding:14px;border:1px solid var(--hair,#E3E8EE);border-radius:8px;background:var(--wash,#F6F9FC)}.wc-grid div span{display:block;font-size:12px;color:var(--ink-3,#697386)}.wc-grid div b{font-weight:600;word-break:break-word}' +
    '.wc-money{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:8px 0 14px}.wc-money div{border:1px solid var(--hair,#E3E8EE);border-radius:8px;padding:10px 12px;background:var(--card,#fff)}.wc-money span{font-size:12px;color:var(--ink-3,#697386)}.wc-money b{display:block;font-size:18px;font-weight:600;font-variant-numeric:tabular-nums}' +
    '.wc-call{display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 22px;border-radius:6px;background:var(--p500,#1A56DB);color:#fff!important;font-weight:600;font-size:14px;text-decoration:none;border:0;cursor:pointer}.wc-call.off{background:#94A3B8;pointer-events:none}.wc-call:hover{filter:brightness(.92)}' +
    '.wc-att{display:inline-block;margin-left:10px;padding:3px 10px;border-radius:4px;background:var(--p50,#EFF6FF);color:var(--p600,#1E40AF);font-weight:600;font-size:12.5px}' +
    '.wc-form{border:1px solid var(--hair,#E3E8EE);border-radius:8px;padding:16px;margin:14px 0;background:var(--card,#fff)}.wc-form h4{margin:0 0 12px;font-size:14px;font-weight:600}.wc-row{margin-bottom:12px}.wc-row>label{display:block;font-size:12px;font-weight:600;color:var(--ink-2,#425466);margin-bottom:6px}' +
    '.wc-seg{display:flex;gap:6px;flex-wrap:wrap}.wc-seg button{height:36px;padding:0 14px;border:1px solid var(--hair-2,#D5DBE1);background:var(--card,#fff);color:inherit;border-radius:6px;font-weight:500;cursor:pointer;font-size:13px}.wc-seg button.on{background:var(--p50,#EFF6FF);border-color:var(--p500,#1A56DB);color:var(--p600,#1E40AF);font-weight:600}' +
    '.wc-in{width:100%;height:38px;padding:0 12px;border:1px solid var(--hair-2,#D5DBE1);border-radius:6px;font-size:14px;background:var(--card,#fff);color:inherit}textarea.wc-in{height:auto;min-height:84px;padding:8px 12px;font-family:inherit}.wc-in:focus{outline:none;border-color:var(--p500,#1A56DB);box-shadow:0 0 0 3px rgba(26,86,219,.18)}' +
    '.wc-save{height:42px;padding:0 24px;border:0;border-radius:6px;background:var(--p500,#1A56DB);color:#fff;font-weight:600;font-size:14px;cursor:pointer}.wc-save:disabled{opacity:.55;cursor:not-allowed}.wc-err{color:#dc2626;font-size:13px;margin:8px 0;font-weight:500}' +
    '.wc-bdg{display:inline-block;padding:2px 8px;border-radius:4px;font-size:12px;font-weight:600;white-space:nowrap}.wc-tbl{width:100%;border-collapse:collapse;font-size:13px}.wc-tbl th{text-align:left;font-size:12px;color:var(--ink-3,#697386);padding:8px 10px;border-bottom:1px solid var(--hair,#E3E8EE);white-space:nowrap}.wc-tbl td{padding:9px 10px;border-top:1px solid var(--hair,#E3E8EE);vertical-align:top}' +
    '.wc-ov{position:fixed;inset:0;background:rgba(10,37,64,.5);z-index:100000;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto}.wc-box{background:var(--card,#fff);color:var(--ink,#0A2540);border-radius:12px;width:100%;max-width:760px;padding:20px;margin:auto;position:relative}.wc-x{position:absolute;top:10px;right:12px;border:0;background:transparent;font-size:22px;cursor:pointer;color:inherit;line-height:1}';
  document.head.appendChild(st);

  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function m2(v) { var x = Number(v); return v == null || v === '' || !isFinite(x) ? '-' : x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function say(msg, bad) { try { if (typeof window.toast === 'function') return window.toast(msg, bad ? 'error' : 'success'); } catch (e) { } alert(msg); }
  function ord(n) { return ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'][n] ? ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'][n] + ' Call' : n + 'th Call'; }
  var TONE = { promised: ['#DCFCE7', '#166534'], refused: ['#FEE2E2', '#991B1B'], paid: ['#DBEAFE', '#1E40AF'], disconnection: ['#FFEDD5', '#9A3412'], dispute: ['#FEF3C7', '#92400E'], complaint: ['#FEF3C7', '#92400E'], financial: ['#E2E8F0', '#334155'], wrong_number: ['#F1F5F9', '#475569'], no_answer: ['#F1F5F9', '#475569'], busy: ['#F1F5F9', '#475569'], callback: ['#E0E7FF', '#3730A3'], other: ['#F1F5F9', '#475569'] };
  function badge(cls, text) { var t = TONE[cls] || TONE.other; return '<span class="wc-bdg" style="background:' + t[0] + ';color:' + t[1] + '">' + h(text || '-') + '</span>'; }
  function when(ts) { var d = new Date(ts); return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  function cats() { return CATS ? Promise.resolve(CATS) : api.get('/api/calls/categories', {}, { nocache: true }).then(function (r) { CATS = r.items; return CATS; }); }
  function rid() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function tel(p) { var d = String(p || '').replace(/[^0-9+]/g, ''); return d.replace(/[^0-9]/g, '').length >= 7 ? d : ''; }

  function panel(el, no, opt) {
    opt = opt || {}; el.classList.add('wc'); el.innerHTML = '<div class="wc-sub" style="padding:20px">Loading consumer…</div>';
    return Promise.all([api.get('/api/calls/consumer/' + encodeURIComponent(no), {}, { nocache: true }), cats()]).then(function (r) {
      var d = r[0], c = d.consumer, cl = r[1], b = c.bill || {}, phone = tel(c.phone), state = { status: 'Answered', fu: false, rid: rid(), busy: false };
      var outstanding = c.balance != null ? c.balance : (b.net != null ? b.net : null);
      el.innerHTML = '<div class="wc-hd"><div><h3>' + h(c.name || 'Consumer') + ' <span class="wc-sub">#' + h(c.consumerNo) + '</span></h3><div class="wc-sub">' + h([c.ctype, c.ccat].filter(Boolean).join(' - ')) + '</div></div>' +
        '<div>' + (phone ? '<a class="wc-call" id="wc-tel" href="tel:' + h(phone) + '"><i class="fa-solid fa-phone"></i> CALL CONSUMER</a>' : '<span class="wc-call off">No valid phone number</span>') + '<span class="wc-att">' + h(ord(d.nextAttempt)) + '</span></div></div>' +
        '<div class="wc-grid"><div><span>Phone</span><b>' + h(c.phone || '-') + '</b></div><div><span>Zone</span><b>' + h(c.zone || '-') + '</b></div><div><span>Sub-zone / Area</span><b>' + h([c.subzone, c.area].filter(Boolean).join(' / ') || '-') + '</b></div><div><span>Property number</span><b>' + h(c.property || '-') + '</b></div><div style="grid-column:1/-1"><span>Address</span><b>' + h(c.address || '-') + '</b></div></div>' +
        '<div class="wc-money"><div><span>Current bill' + (b.period ? ' (' + h(b.period) + ')' : '') + '</span><b>' + m2(b.current != null ? b.current : c.billed) + '</b></div><div><span>Arrears</span><b>' + m2(b.arrears) + '</b></div><div><span>Paid amount</span><b>' + m2(c.paid) + '</b></div><div><span>Outstanding balance</span><b>' + m2(outstanding) + '</b></div></div>' +
        '<div class="wc-form"><h4>Record this call <span class="wc-sub" style="font-weight:400">- fill in what really happened after the call</span></h4>' +
        '<div class="wc-row"><label>Call status</label><div class="wc-seg" id="wc-st">' + ['Answered', 'No Answer', 'Busy', 'Failed'].map(function (s) { return '<button type="button" data-s="' + s + '" class="' + (s === 'Answered' ? 'on' : '') + '">' + s + '</button>'; }).join('') + '</div></div>' +
        '<div class="wc-row" id="wc-r1"><label>Consumer response</label><select class="wc-in" id="wc-cat"><option value="">Select response…</option>' + cl.map(function (x) { return '<option value="' + h(x.id) + '" data-c="' + h(x.class) + '">' + h(x.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="wc-row" id="wc-r2" style="display:none"><label>Payment promise date</label><input type="date" class="wc-in" id="wc-pd"></div>' +
        '<div class="wc-row"><label>Detailed remarks</label><textarea class="wc-in" id="wc-rm" maxlength="1500" placeholder="What did the consumer say?"></textarea></div>' +
        '<div class="wc-row"><label>Follow-up required</label><div class="wc-seg" id="wc-fu"><button type="button" data-f="0" class="on">No</button><button type="button" data-f="1">Yes</button></div></div>' +
        '<div class="wc-row" id="wc-r3" style="display:none"><label>Next follow-up date</label><input type="date" class="wc-in" id="wc-fd"></div>' +
        '<div class="wc-err" id="wc-err"></div><button type="button" class="wc-save" id="wc-save">SAVE CALL RECORD</button></div>' +
        '<h4 style="font-size:14px;font-weight:600;margin:6px 0">Call history' + (d.history.length ? ' (' + d.history.length + ')' : '') + '</h4>' +
        (d.history.length ? '<div style="overflow:auto"><table class="wc-tbl"><thead><tr><th>Attempt</th><th>Date &amp; time</th><th>By</th><th>Status</th><th>Response</th><th>Remarks</th><th>Follow-up</th></tr></thead><tbody>' + d.history.map(function (x) { return '<tr><td>' + h(ord(x.attempt)) + '</td><td>' + h(when(x.at)) + '</td><td>' + h(x.by) + '</td><td>' + h(x.status) + '</td><td>' + (x.category ? badge(x.class, x.category) : '-') + (x.promiseDate ? '<div class="wc-sub">Promise: ' + h(x.promiseDate) + '</div>' : '') + '</td><td>' + h(x.remarks) + '</td><td>' + (x.followUp ? h(x.followUpDate) : '-') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="wc-sub">No calls recorded yet.</div>');
      var q = function (s) { return el.querySelector(s); }, today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
      q('#wc-pd').min = today; q('#wc-fd').min = today;
      function sync() { var o = q('#wc-cat').selectedOptions[0], cls = o ? o.getAttribute('data-c') : ''; q('#wc-r1').style.display = state.status === 'Answered' ? '' : 'none'; q('#wc-r2').style.display = state.status === 'Answered' && cls === 'promised' ? '' : 'none'; q('#wc-r3').style.display = state.fu ? '' : 'none'; }
      q('#wc-st').onclick = function (e) { var b2 = e.target.closest('button'); if (!b2) return; state.status = b2.getAttribute('data-s'); [].forEach.call(q('#wc-st').children, function (x) { x.classList.toggle('on', x === b2); }); sync(); };
      q('#wc-fu').onclick = function (e) { var b2 = e.target.closest('button'); if (!b2) return; state.fu = b2.getAttribute('data-f') === '1'; [].forEach.call(q('#wc-fu').children, function (x) { x.classList.toggle('on', x === b2); }); sync(); };
      q('#wc-cat').onchange = sync;
      var tl = q('#wc-tel'); if (tl) tl.addEventListener('click', function () { setTimeout(function () { var f = q('.wc-form'); if (f && f.scrollIntoView) f.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 400); });
      q('#wc-save').onclick = function () {
        if (state.busy) return; var err = q('#wc-err'); err.textContent = '';
        var body = { consumerNo: c.consumerNo, requestId: state.rid, status: state.status, categoryId: state.status === 'Answered' ? q('#wc-cat').value : '', remarks: q('#wc-rm').value.trim(), promiseDate: q('#wc-pd').value, followUp: state.fu, followUpDate: state.fu ? q('#wc-fd').value : '', phone: c.phone };
        if (state.status === 'Answered' && !body.categoryId) { err.textContent = 'Select the consumer response.'; return; }
        if (state.status === 'Answered' && body.remarks.length < 3) { err.textContent = 'Write the remarks of the call.'; return; }
        if (state.status === 'Answered' && q('#wc-cat').selectedOptions[0].getAttribute('data-c') === 'promised' && !body.promiseDate) { err.textContent = 'Enter the payment promise date.'; return; }
        if (state.fu && !body.followUpDate) { err.textContent = 'Enter the next follow-up date.'; return; }
        if (state.status !== 'Answered') { delete body.promiseDate; }
        state.busy = true; q('#wc-save').disabled = true; q('#wc-save').textContent = 'Saving…';
        api.post('/api/calls', body).then(function (res) { say('Call record saved (' + ord(res.attempt) + ')'); if (opt.onSaved) opt.onSaved(res); panel(el, no, opt); })
          .catch(function (e) { state.busy = false; q('#wc-save').disabled = false; q('#wc-save').textContent = 'SAVE CALL RECORD'; err.textContent = (e && e.message) || 'Could not save. Check the internet connection and try again.'; });
      };
    }).catch(function (e) { el.innerHTML = '<div class="wc-err" style="padding:20px">' + h(e && e.status === 404 ? 'Consumer not found (or not in your area).' : (e && e.message) || 'Could not load the consumer.') + '</div>'; });
  }
  function openForm(no, opt) {
    var ov = document.createElement('div'); ov.className = 'wc-ov'; ov.innerHTML = '<div class="wc-box"><button class="wc-x" aria-label="Close">&times;</button><div id="wc-host"></div></div>';
    document.body.appendChild(ov); var close = function () { ov.remove(); }; ov.querySelector('.wc-x').onclick = close; ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    panel(ov.querySelector('#wc-host'), no, opt);
  }
  window.WasaCalls = { panel: panel, openForm: openForm, badge: badge, ord: ord, when: when, m2: m2, esc: h, cats: function (f) { if (f) CATS = null; return cats(); } };
})();
