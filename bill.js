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

  var WN = [250, 330, 410, 500, 500, 830, 780, 180, 330, 330, 500, 560, 250, 330, 250, 280, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 280, 280, 560, 560, 560, 440, 920, 720, 660, 660, 720, 610, 550, 720, 720, 330, 390, 720, 610, 890, 720, 720, 550, 720, 660, 550, 610, 720, 720, 940, 720, 720, 610, 330, 280, 330, 470, 500, 330, 440, 500, 440, 500, 440, 330, 500, 500, 280, 280, 500, 280, 780, 500, 500, 500, 500, 330, 390, 280, 500, 500, 720, 500, 500, 440, 480, 200, 480, 540, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 510, 330, 500, 500, 500, 500, 510, 500, 330, 760, 270, 500, 560, 510, 760, 330, 400, 560, 510, 510, 330, 500, 450, 250, 330, 510, 310, 500, 510, 510, 510, 440, 720, 720, 720, 720, 720, 720, 890, 660, 610, 610, 610, 610, 330, 330, 330, 330, 510, 720, 720, 720, 720, 720, 720, 510, 720, 720, 720, 720, 720, 510, 510, 500, 440, 440, 440, 440, 440, 440, 660, 440, 440, 440, 440, 440, 280, 280, 280, 280, 510, 500, 500, 500, 500, 500, 500, 560, 500, 500, 500, 500, 500, 510, 510, 500], WB = [250, 330, 550, 500, 500, 1000, 830, 280, 330, 330, 500, 570, 250, 330, 250, 280, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 330, 330, 570, 570, 570, 500, 930, 720, 660, 720, 720, 660, 610, 780, 780, 390, 500, 780, 660, 940, 720, 780, 610, 780, 720, 550, 660, 720, 720, 1000, 720, 720, 660, 330, 280, 330, 580, 500, 330, 500, 550, 440, 550, 440, 330, 500, 550, 280, 330, 550, 280, 830, 550, 500, 550, 550, 440, 390, 330, 550, 500, 720, 500, 500, 440, 390, 220, 390, 520, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 540, 330, 500, 500, 500, 500, 540, 500, 330, 740, 300, 500, 570, 540, 740, 330, 400, 570, 540, 540, 330, 550, 540, 250, 330, 540, 330, 500, 540, 540, 540, 500, 720, 720, 720, 720, 720, 720, 1000, 720, 660, 660, 660, 660, 390, 390, 390, 390, 540, 720, 780, 780, 780, 780, 780, 540, 780, 720, 720, 720, 720, 540, 540, 550, 500, 500, 500, 500, 500, 500, 720, 440, 440, 440, 440, 440, 280, 280, 280, 280, 540, 550, 500, 500, 500, 500, 500, 570, 500, 550, 550, 550, 550, 540, 540, 500];

  function tw(t, bold, s) { var W = bold ? WB : WN, w = 0; for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i); w += (c >= 32 && c <= 255) ? W[c - 32] : 500; } return w * s / 1000; }
  function pesc(t) { return t.replace(/[\\()]/g, '\\$&'); }
  function n2(v) { return (Math.round(v * 100) / 100).toString(); }
  // greedy word wrap using the Times metrics
  function wrapText(txt, w, size, bold) {
    txt = clean(txt); if (!txt) return []; var out = [], line = '';
    txt.split(' ').forEach(function (word) {
      while (tw(word, bold, size) > w) { var k = word.length; while (k > 1 && tw(word.slice(0, k), bold, size) > w) k--; if (line) { out.push(line); line = ''; } out.push(word.slice(0, k)); word = word.slice(k); }
      var t = line ? line + ' ' + word : word; if (tw(t, bold, size) <= w) line = t; else { out.push(line); line = word; }
    });
    if (line) out.push(line); return out;
  }
  // one page = a list of PDF text operators; y is measured from the bottom of the page, like the original system
  function Page() { this.ops = []; }
  Page.prototype.text = function (txt, x, y, o) {
    o = o || {}; var s = o.s || 11, t = clean(txt); if (t === '') return;
    var w = o.a ? tw(t, o.b, s) : 0; if (o.a === 'center') x -= w / 2; else if (o.a === 'right') x -= w;
    this.ops.push((o.g ? '0.59 g ' : '') + 'BT /' + (o.b ? 'F2' : 'F1') + ' ' + s + ' Tf ' + n2(x) + ' ' + n2(y) + ' Td (' + pesc(t) + ') Tj ET' + (o.g ? ' 0 g' : ''));
  };

  // PDF file writer (standard Times fonts, one compressed stream per page, pages appended as they are built)
  function Writer() { this.parts = []; this.len = 0; this.offs = {}; this.pages = 0; this.add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'); this.obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); this.obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>'); this.obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>'); }
  Writer.prototype.add = function (x) { var u; if (typeof x === 'string') { u = new Uint8Array(x.length); for (var i = 0; i < x.length; i++) u[i] = x.charCodeAt(i) & 255; } else u = x; this.parts.push(u); this.len += u.length; };
  Writer.prototype.obj = function (n, body) { this.offs[n] = this.len; this.add(n + ' 0 obj\n' + body + '\nendobj\n'); };
  function deflate(u8) {
    if (typeof CompressionStream !== 'function') return Promise.resolve(null);
    return new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer().then(function (b) { return new Uint8Array(b); }, function () { return null; });
  }
  Writer.prototype.packPage = function (page) { // async part (compression) - can run for many pages at once
    var raw = new Uint8Array(0), s = page.ops.join('\n'); raw = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) raw[i] = s.charCodeAt(i) & 255;
    return deflate(raw).then(function (z) { return z ? { z: 1, d: z } : { z: 0, d: raw }; });
  };
  Writer.prototype.putPacked = function (p) { // sync part, must run in page order
    var n = 5 + 2 * this.pages, c = n + 1; this.pages++;
    this.obj(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + c + ' 0 R >>');
    this.offs[c] = this.len; this.add(c + ' 0 obj\n<< /Length ' + p.d.length + (p.z ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n'); this.add(p.d); this.add('\nendstream\nendobj\n');
  };
  Writer.prototype.addPages = function (pages) { var me = this; return Promise.all(pages.map(function (p) { return me.packPage(p); })).then(function (all) { all.forEach(function (p) { me.putPacked(p); }); }); };
  Writer.prototype.finish = function () {
    var kids = []; for (var i = 0; i < this.pages; i++) kids.push((5 + 2 * i) + ' 0 R');
    this.obj(2, '<< /Type /Pages /Count ' + this.pages + ' /Kids [' + kids.join(' ') + '] >>');
    var total = 5 + 2 * this.pages, x = this.len, xr = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (var n = 1; n < total; n++) { var o = String(this.offs[n]); xr += '0000000000'.slice(o.length) + o + ' 00000 n \n'; }
    this.add(xr + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF\n');
    return new Blob(this.parts, { type: 'application/pdf' });
  };
  function saveBlob(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 60000);
  }

  function draw(d) { // returns one finished Page for one bill
    var page = new Page();
    function T(txt, x, y, o) { page.text(txt, x, y, o); }
    function wrap(txt, w, s, bold) { return wrapText(txt, w, s, bold); }
    var b = d.bill || {}, cfg = d.cfg || {};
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
    var nm = wrap(initcap(b.name), 165, 11), y = 721.663; for (i = 0; i < nm.length && i < 3; i++) { T(nm[i], 36.9, y); y -= 12.276; }
    var ad = wrap(initcap(b.address), 165, 11); y = 683.404; for (i = 0; i < ad.length && i < 6; i++) { T(ad[i], 36.9, y); y -= 12.276; }

    // middle block
    var L = 216.9, V = 306.9;
    [['DDR/Town', ddr, 738.763], ['Sub Division', sub, 721.663], ['Ward#', ward, 708.363], ['Bill Area', barea, 696.087], ['Walk Sort', walk, 683.404], ['Property#', prop, 669.604],
     ['NCR/Stories#', (clean(b.ncr) || '0000') + '/' + (b.story != null ? b.story : ''), 657.328], ['Area Marla', b.area != null ? b.area : '', 643.428]].forEach(function (r) { T(r[0], L, r[2]); T(r[1], V, r[2]); });
    T('Connection Type', L, 631.152);
    var ct = wrap(clean(b.category) + (b.commCategory ? ' - ' + clean(b.commCategory) : ''), 68, 11), cy = 631.152; for (i = 0; i < ct.length && i < 3; i++) { T(ct[i], V, cy); cy -= 12.276; }

    // right block
    T('Account#', 383.4, 738.28, { b: 1 }); T(acct, 473.4, 738.763);
    T('1LINK Reference', 383.4, 721.663); T(onelink, 473.4, 721.663);
    T('Billing Period', 383.4, 708.363); T(period, 473.4, 708.363);
    T('Due Date', 383.4, 695.604, { b: 1 }); T(due, 473.4, 696.087);
    T('Amount Payable', 383.4, 683.404); T(pay, 473.4, 683.404);
    T('Amount Payable', 383.4, 657.328); T(payDd, 473.4, 657.328); T('(After Due Date)', 383.4, 643.428);

    // middle lower
    T('Month', 18.75, 560.1); T('Billed', 60.228, 560.1); T('Paid', 99.246, 560.1); T('Adjustment', 130, 560.1);
    // previous periods (only when the Super Admin switched "with previous periods" on): Month / Billed / Paid / Adjustment (= what stayed unpaid)
    if (Array.isArray(b.history)) b.history.slice(0, 10).forEach(function (h, i) { var yy = 538.7 - i * 21.6; var n = function (v) { return String(Math.round(Number(v) || 0)); }; T(h.label || '', 18.75, yy, { s: 7.5 }); T(n(h.billed), 73.7, yy, { s: 7.5, a: 'center' }); T(n(h.paid), 109, yy, { s: 7.5, a: 'center' }); T(n(h.adjustment), 155, yy, { s: 7.5, a: 'center' }); });
    T('Connection date', 198.15, 560.1); T(dmy(b.connDate), 287, 560.1);
    T('Billing Period', 198.15, 532.817, { b: 1 }); T(period, 287, 532.817, { b: 1 });

    // right lower table
    function row(label, val, yy, o) { T(label, 388.15, yy, o); if (val !== '') T(val, 556.9, yy, { a: 'right', b: o && o.b }); }
    row('Issue Date', issue, 533.6); row('Water Demand', money(b.waterDmd), 519.599); row('Sewer Demand', money(b.sewerDmd), 505.6);
    row('Aq. Water Demand', money(b.aqWaterDmd), 491.2); row('Aq. Sewer Demand', money(b.aqSewerDmd), 478.924); row('Fix Charges', money(b.fixedCharge), 464.024);
    row('Meter(R&M)', money(b.meterRm), 451.748); row('Total Demand', money(b.totalDmd), 439.472); row('Arrears', money(b.arrears), 427.196);
    // "Arrears Installment" line only when the billing file has that column (PREVIOUS_ARREARS); the lines below move down by one row. Without the column the bill is exactly as before.
    var inst = money(b.arrearsInst), dy = 0;
    if (inst !== '') { row('Arrears Installment', inst, 414.92); dy = 12.276; }
    T('Amount Payable', 388.15, 413.213 - dy, { b: 1 }); T(pay, 556.9, 413.696 - dy, { a: 'right' });
    row('Surcharge', sur, 401.013 - dy);
    T('Amount Payable', 388.15, 388.254 - dy, { b: 1 }); T(payDd, 556.9, 389.144 - dy, { a: 'right' });
    T('(', 388.15, 375.571 - dy); T('After Due Date)', 391.813, 375.571 - dy, { b: 1 });

    // bottom slip
    T('Sub Division', 32.4, 168.374); T(sub, 145.75, 168.374); T('Ward #', 32.4, 134.098); T(ward, 145.75, 134.098); T('Property #', 32.4, 121.822); T(prop, 145.75, 121.822);
    [['Account#', acct, 157.374], ['1LINK Reference #', onelink, 145.098], ['Billing Period', period, 132.822], ['Amount Payable', pay, 120.546], ['Due Date', due, 108.27], ['Surcharge', sur, 95.994]].forEach(function (r) { T(r[0], 331.5, r[2]); T(r[1], 449.3, r[2]); });
    T('Payment', 331.5, 83.718); T(payDd, 449.3, 83.718); T('(After Due Date)', 331.5, 71.442);

    if (cfg.watermark !== false) { T('Information copy - downloaded by ' + (d.by || 'WASA user') + ' on ' + dmy(new Date().toISOString()) + ' - not valid for payment', 297.6, 20, { s: 6, a: 'center', g: 1 }); }
    return page;
  }

  function pdfName(no, period) { return 'WASA_Bill_' + String(no).replace(/[^A-Za-z0-9-]/g, '') + '_' + clean(period).replace(/[^A-Za-z0-9-]/g, '') + '.pdf'; }
  function build(d) { var w = new Writer(); return w.addPages([draw(d)]).then(function () { return w.finish(); }); }

  function access(force) {
    if (accessP && !force) return accessP;
    accessP = api.get('/api/bills/access', {}, { nocache: true }).then(function (r) { return !!(r && r.allowed); }).catch(function () { accessP = null; return false; });
    return accessP;
  }
  function explain(e) {
    var s = e && e.status, m = e && e.message;
    if (s === 403) return 'You are not allowed to download bills (or this consumer is outside your area).';
    if (s === 404 || s === 405) return s === 405 ? 'The server has not been updated for bill PDFs yet (Admin: deploy the Worker).' : 'No billing data found for this consumer. The Admin has to upload the billing file first.';
    if (s === 429) return 'Daily bill download limit reached. Please try again tomorrow.';
    if (s === 401) return 'Session expired. Please sign in again.';
    if (!s) return 'Could not reach the server. Check the internet connection and try again.';
    return m || 'Could not build the bill.';
  }

  function download(no, period) {
    if (busy) return Promise.resolve(false);
    no = String(no == null ? '' : no).trim();
    if (!no) { say('Consumer number is missing.', true); return Promise.resolve(false); }
    if (navigator.onLine === false) { say('Internet is needed to download a bill. Please connect and try again.', true); return Promise.resolve(false); }
    busy = true; document.body.classList.add('bill-busy');
    return api.get('/api/bills/by-no/' + encodeURIComponent(no), period ? { period: period } : {}, { nocache: true }).then(function (d) {
      if (!d || !d.bill) throw new Error('nodata'); return build(d).then(function (blob) { saveBlob(blob, pdfName(no, d.bill.period)); say('Bill downloaded: ' + no); return true; });
    }).catch(function (e) { say(explain(e), true); return false; }).then(function (v) { busy = false; document.body.classList.remove('bill-busy'); return v; });
  }

  // Many bills in ONE pdf, in the order of the uploaded file. Pages are fetched 500 at a time; a failed request is retried (and waits for the
  // internet to return) from the same place, so nothing is downloaded twice and nothing is lost. opts: {query, total, onProgress(done,total,phase), cancelled()}
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function waitOnline() { return new Promise(function (r) { if (navigator.onLine !== false) return r(); var f = function () { window.removeEventListener('online', f); r(); }; window.addEventListener('online', f); }); }
  function getPage(query, after, opts) {
    var tries = 0;
    return (function go() {
      return waitOnline().then(function () { return api.get('/api/bills/bulk', Object.assign({}, query, { limit: 500, after: after || '' }), { nocache: true }); }).catch(function (e) {
        var s = e && e.status; if ((s && s < 500 && s !== 408 && s !== 429) || ++tries > 8) throw e || new Error('fail');
        if (opts.onProgress) opts.onProgress(null, null, 'Connection problem - retrying (' + tries + ')…'); return sleep(Math.min(15000, 1000 * tries * 2)).then(go);
      });
    })();
  }
  function bulk(opts) {
    var w = new Writer(), done = 0, total = opts.total || 0, query = opts.query || {}, cfgd = null, by = '';
    function step(after, pending) {
      if (opts.cancelled && opts.cancelled()) return Promise.reject(new Error('cancelled'));
      return (pending || getPage(query, after, opts)).then(function (r) {
        if (!cfgd) { cfgd = r.cfg; by = r.by; }
        var next = r.next ? getPage(query, r.next, opts) : null; // fetch the next block while this one is drawn
        if (next) next.catch(function () { /* handled when awaited */ });
        var pages = r.items.map(function (b) { return draw({ bill: b, cfg: r.cfg || cfgd, by: r.by || by }); });
        return w.addPages(pages).then(function () { done += pages.length; if (opts.onProgress) opts.onProgress(done, Math.max(total, done), 'Building PDF'); return r.next ? step(r.next, next) : null; });
      });
    }
    return step('', null).then(function () {
      if (!done) throw new Error('empty'); if (opts.onProgress) opts.onProgress(done, done, 'Finishing');
      var blob = w.finish(); saveBlob(blob, opts.filename || ('WASA_Bills_' + new Date().toISOString().slice(0, 10) + '.pdf')); return { pages: done, bytes: blob.size };
    });
  }

  function btn(no, label) { return '<button type="button" class="bill-btn" data-bill="' + String(no == null ? '' : no).replace(/[^A-Za-z0-9-]/g, '') + '" title="Download bill PDF" aria-label="Download bill PDF">' + (label || 'Bill PDF') + '</button>'; }

  var st = document.createElement('style');
  st.textContent = '.bill-btn{font:600 12px/1 inherit;font-family:inherit;padding:6px 10px;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer;white-space:nowrap;min-height:30px}.bill-btn:hover{opacity:.8}.bill-busy .bill-btn{opacity:.5;pointer-events:none}';
  document.head.appendChild(st);
  document.addEventListener('click', function (e) { var t = e.target && e.target.closest && e.target.closest('[data-bill]'); if (!t) return; e.preventDefault(); e.stopPropagation(); download(t.getAttribute('data-bill'), t.getAttribute('data-period') || ''); }, true);

  window.WasaBill = { can: access, download: download, btn: btn, bulk: bulk, build: build, draw: draw, Writer: Writer, explain: explain, _clean: clean, _initcap: initcap };
})();
