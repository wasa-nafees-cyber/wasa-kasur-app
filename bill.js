/* WASA bill PDF - builds the data-only consumer bill (for pre-printed stationery) in the browser from the saved billing data.
   Used by the admin panel and the officer app. Nothing is stored on the device: every download asks the server (permission, data limit, daily limit, log). */
(function () {
  'use strict';
  var H = 841.89, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var busy = false, accessP = null;

  function say(msg, bad) { try { if (typeof window.toast === 'function') return window.toast(msg, bad ? 'err' : undefined); } catch (e) { } try { alert(msg); } catch (e2) { } }
  function clean(v) { // keep only characters the standard PDF fonts can print; never throw
    if (v === null || v === undefined) return '';
    return String(v).replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ').replace(/\s{2,}/g, ' ').trim();
  }
  function initcap(s) { return clean(s).toLowerCase().replace(/(^|[^a-z0-9\xE0-\xFF])([a-z\xE0-\xFE])/g, function (m, a, b) { return a + b.toUpperCase(); }); }
  function money(n) { var x = Number(n); if (n === null || n === undefined || n === '' || !isFinite(x)) return ''; return x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function dmy(iso) { var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '-' + MON[+m[2] - 1] + '-' + m[1] : clean(iso); }

  function loadLib() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    function inject() { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'jspdf.umd.min.js'; s.onload = res; s.onerror = function () { rej(new Error('lib')); }; document.head.appendChild(s); }); }
    return inject().catch(function () { return inject(); }).then(function () { if (window.jspdf && window.jspdf.jsPDF) return window.jspdf.jsPDF; throw new Error('lib'); });
  }

  function build(JsPDF, d) {
    var b = d.bill || {}, cfg = d.cfg || {};
    var doc = new JsPDF({ unit: 'pt', format: [595.28, 841.89], compress: true });
    function T(txt, x, y, o) { // y = PDF baseline measured from the bottom, as in the original system
      o = o || {}; doc.setFont('times', o.b ? 'bold' : 'normal'); doc.setFontSize(o.s || 11);
      var t = clean(txt); if (t === '') return;
      doc.text(t, x, H - y, o.a ? { align: o.a } : undefined);
    }
    function wrap(txt, w, o) { doc.setFont('times', o && o.b ? 'bold' : 'normal'); doc.setFontSize((o && o.s) || 11); return doc.splitTextToSize(clean(txt), w); }
    var acct = clean(b.consumerNo);
    var period = clean(b.period), due = dmy(b.dueDate), issue = dmy(b.billDate);
    var pay = money(b.netAmount), payDd = money(b.netAfterDd), sur = money(b.surcharge);
    var ddr = clean(b.ddr != null ? b.ddr : cfg.ddr), sub = clean(b.subDivision != null ? b.subDivision : cfg.subDivision);
    var ward = clean(b.ward != null ? b.ward : cfg.ward), barea = clean(b.billArea != null ? b.billArea : cfg.billArea);
    var prop = clean(b.property), walk = clean(b.walkSort);
    var onelink = clean((cfg.onelink || '') + acct);

    var notes = (cfg.notes || []); for (var i = 0; i < 3; i++) if (notes[i]) T(notes[i], 297.6, [825.27, 813.74, 802.21][i], { b: 1, s: 10, a: 'center' });
    if (b.pumps != null || b.cfs != null) T('TUBEWELL COUNT & SIZE = ' + (b.pumps != null ? b.pumps : '') + ' & ' + (b.cfs != null ? Number(b.cfs).toFixed(3) : ''), 330.107, 760.01);

    // left: name + address
    var nm = wrap(initcap(b.name), 165), y = 721.663; for (i = 0; i < nm.length && i < 3; i++) { T(nm[i], 36.9, y); y -= 12.276; }
    var ad = wrap(initcap(b.address), 165); y = 683.404; for (i = 0; i < ad.length && i < 6; i++) { T(ad[i], 36.9, y); y -= 12.276; }

    // middle block
    var L = 216.9, V = 306.9;
    [['DDR/Town', ddr, 738.763], ['Sub Division', sub, 721.663], ['Ward#', ward, 708.363], ['Bill Area', barea, 696.087], ['Walk Sort', walk, 683.404], ['Property#', prop, 669.604],
     ['NCR/Stories#', (clean(b.ncr) || '0000') + '/' + (b.story != null ? b.story : ''), 657.328], ['Area Marla', b.area != null ? b.area : '', 643.428]].forEach(function (r) { T(r[0], L, r[2]); T(r[1], V, r[2]); });
    T('Connection Type', L, 631.152);
    var ct = wrap(clean(b.category) + (b.commCategory ? ' - ' + clean(b.commCategory) : ''), 68), cy = 631.152; for (i = 0; i < ct.length && i < 3; i++) { T(ct[i], V, cy); cy -= 12.276; }

    // right block
    T('Account#', 383.4, 738.28, { b: 1 }); T(acct, 473.4, 738.763);
    T('1LINK Reference', 383.4, 721.663); T(onelink, 473.4, 721.663);
    T('Billing Period', 383.4, 708.363); T(period, 473.4, 708.363);
    T('Due Date', 383.4, 695.604, { b: 1 }); T(due, 473.4, 696.087);
    T('Amount Payable', 383.4, 683.404); T(pay, 473.4, 683.404);
    T('Amount Payable', 383.4, 657.328); T(payDd, 473.4, 657.328); T('(After Due Date)', 383.4, 643.428);

    // middle lower
    T('Month', 18.75, 560.1); T('Billed', 60.228, 560.1); T('Paid', 99.246, 560.1); T('Adjustment', 130, 560.1);
    T('Connection date', 198.15, 560.1); T(dmy(b.connDate), 287, 560.1);
    T('Billing Period', 198.15, 532.817, { b: 1 }); T(period, 287, 532.817, { b: 1 });

    // right lower table
    function row(label, val, yy, o) { T(label, 388.15, yy, o); if (val !== '') T(val, 556.9, yy, { a: 'right', b: o && o.b }); }
    row('Issue Date', issue, 533.6); row('Water Demand', money(b.waterDmd), 519.599); row('Sewer Demand', money(b.sewerDmd), 505.6);
    row('Aq. Water Demand', money(b.aqWaterDmd), 491.2); row('Aq. Sewer Demand', money(b.aqSewerDmd), 478.924); row('Fix Charges', money(b.fixedCharge), 464.024);
    row('Meter(R&M)', money(b.meterRm), 451.748); row('Total Demand', money(b.totalDmd), 439.472); row('Arrears', money(b.arrears), 427.196);
    T('Amount Payable', 388.15, 413.213, { b: 1 }); T(pay, 556.9, 413.696, { a: 'right' });
    row('Surcharge', sur, 401.013);
    T('Amount Payable', 388.15, 388.254, { b: 1 }); T(payDd, 556.9, 389.144, { a: 'right' });
    T('(', 388.15, 375.571); T('After Due Date)', 391.813, 375.571, { b: 1 });

    // bottom slip
    T('Sub Division', 32.4, 168.374); T(sub, 145.75, 168.374); T('Ward #', 32.4, 134.098); T(ward, 145.75, 134.098); T('Property #', 32.4, 121.822); T(prop, 145.75, 121.822);
    [['Account#', acct, 157.374], ['1LINK Reference #', onelink, 145.098], ['Billing Period', period, 132.822], ['Amount Payable', pay, 120.546], ['Due Date', due, 108.27], ['Surcharge', sur, 95.994]].forEach(function (r) { T(r[0], 331.5, r[2]); T(r[1], 449.3, r[2]); });
    T('Payment', 331.5, 83.718); T(payDd, 449.3, 83.718); T('(After Due Date)', 331.5, 71.442);

    if (cfg.watermark !== false) { doc.setTextColor(150); T('Information copy - downloaded by ' + (d.by || 'WASA user') + ' on ' + dmy(new Date().toISOString()) + ' - not valid for payment', 297.6, 20, { s: 6, a: 'center' }); doc.setTextColor(0); }
    return doc;
  }

  function access(force) {
    if (accessP && !force) return accessP;
    accessP = api.get('/api/bills/access', {}, { nocache: true }).then(function (r) { return !!(r && r.allowed); }).catch(function () { accessP = null; return false; });
    return accessP;
  }

  function download(no, period) {
    if (busy) return Promise.resolve(false);
    no = String(no == null ? '' : no).trim();
    if (!no) { say('Consumer number is missing.', true); return Promise.resolve(false); }
    if (navigator.onLine === false) { say('Internet is needed to download a bill. Please connect and try again.', true); return Promise.resolve(false); }
    busy = true; document.body.classList.add('bill-busy');
    var q = period ? { period: period } : {};
    return Promise.all([api.get('/api/bills/by-no/' + encodeURIComponent(no), q, { nocache: true }), loadLib()]).then(function (r) {
      var d = r[0]; if (!d || !d.bill) throw new Error('nodata');
      var doc = build(r[1], d);
      var fn = 'WASA_Bill_' + no.replace(/[^A-Za-z0-9-]/g, '') + '_' + clean(d.bill.period).replace(/[^A-Za-z0-9-]/g, '') + '.pdf';
      doc.save(fn); say('Bill downloaded: ' + no); return true;
    }).catch(function (e) {
      var s = e && e.status, m = e && e.message;
      if (s === 403) m = 'You are not allowed to download bills (or this consumer is outside your area).';
      else if (s === 404) m = 'No billing data found for this consumer. The Admin has to upload the billing file first.';
      else if (s === 429) m = 'Daily bill download limit reached. Please try again tomorrow.';
      else if (s === 401) m = 'Session expired. Please sign in again.';
      else if (e && e.message === 'lib') m = 'PDF engine could not be loaded. Check the internet connection and try again.';
      else if (!s) m = 'Could not build the bill. Check the internet connection and try again.';
      say(m, true); return false;
    }).then(function (v) { busy = false; document.body.classList.remove('bill-busy'); return v; });
  }

  function btn(no, label) { return '<button type="button" class="bill-btn" data-bill="' + String(no == null ? '' : no).replace(/[^A-Za-z0-9-]/g, '') + '" title="Download bill PDF" aria-label="Download bill PDF">' + (label || 'Bill PDF') + '</button>'; }

  var st = document.createElement('style');
  st.textContent = '.bill-btn{font:600 12px/1 inherit;font-family:inherit;padding:6px 10px;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer;white-space:nowrap;min-height:30px}.bill-btn:hover{opacity:.8}.bill-busy .bill-btn{opacity:.5;pointer-events:none}';
  document.head.appendChild(st);
  document.addEventListener('click', function (e) { var t = e.target && e.target.closest && e.target.closest('[data-bill]'); if (!t) return; e.preventDefault(); e.stopPropagation(); download(t.getAttribute('data-bill'), t.getAttribute('data-period') || ''); }, true);

  window.WasaBill = { can: access, download: download, btn: btn, build: build, _clean: clean, _initcap: initcap };
})();
