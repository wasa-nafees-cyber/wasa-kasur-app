'use strict';
/* V54: payment receipt for a recovery entry. One file shared by the admin panel and the officer app.
   showReceipt(receiptObject) opens a clean receipt with Print, Share, WhatsApp and SMS buttons (no SMS provider needed: the phone's own apps send it). */
(function () {
  const E = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const head = (d) => (/^\s*wasa\b/i.test(d || '') ? String(d).trim() : 'WASA ' + (d || ''));
  const money = (n) => 'Rs ' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  function lines(r) {
    const L = [['Receipt No', r.no], ['Date', r.date + ' ' + r.time], ['Consumer No', r.consumerNo]];
    if (r.consumerName) L.push(['Name', r.consumerName]);
    if (r.address) L.push(['Address', r.address]);
    L.push(['Amount received', money(r.amount)]);
    if (r.balanceAfter != null) L.push(['Balance after payment', money(Math.max(0, r.balanceAfter))]);
    L.push(['Received by', r.officer + (r.officerPhone ? ' (' + r.officerPhone + ')' : '')]);
    return L;
  }
  function text(r) { return [head(r.district), 'PAYMENT RECEIPT'].concat(lines(r).map((x) => x[0] + ': ' + x[1])).concat(['Thank you. Keep this receipt.']).join('\n'); }
  function page(r) {
    return '<!doctype html><html><head><meta charset="utf-8"><title>Receipt ' + E(r.no) + '</title><style>body{font-family:Arial,sans-serif;margin:0;padding:18px;color:#111}.box{max-width:360px;margin:auto;border:1px solid #999;padding:16px}h1{font-size:18px;margin:0;text-align:center}h2{font-size:14px;margin:4px 0 12px;text-align:center;letter-spacing:2px}.r{display:flex;justify-content:space-between;gap:10px;border-bottom:1px dashed #bbb;padding:6px 0;font-size:14px}.r b{white-space:nowrap}.r span{text-align:right;word-break:break-word}.a{font-size:18px;font-weight:700}.f{text-align:center;font-size:12px;margin-top:12px;color:#444}</style></head><body><div class="box"><h1>' + E(head(r.district)) + '</h1><h2>PAYMENT RECEIPT</h2>' +
      lines(r).map((x) => '<div class="r' + (x[0] === 'Amount received' ? ' a' : '') + '"><b>' + E(x[0]) + '</b><span>' + E(x[1]) + '</span></div>').join('') + '<div class="f">Thank you. Keep this receipt for your record.</div></div></body></html>';
  }
  function pk(phone) { const d = String(phone || '').replace(/\D/g, ''); if (/^03\d{9}$/.test(d)) return '92' + d.slice(1); if (/^923\d{9}$/.test(d)) return d; return ''; }
  window.showReceipt = function (r) {
    const old = document.getElementById('rcpt-ov'); if (old) old.remove();
    const ov = document.createElement('div'); ov.id = 'rcpt-ov'; ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px';
    const ph = pk(r.phone); const t = encodeURIComponent(text(r));
    ov.innerHTML = '<div role="dialog" aria-label="Payment receipt" style="background:var(--card,#fff);color:var(--text,#111);border-radius:12px;max-width:380px;width:100%;max-height:92vh;overflow:auto;padding:16px">' +
      '<div style="text-align:center;font-weight:700">' + E(head(r.district)) + '</div><div style="text-align:center;letter-spacing:2px;font-size:.8rem;margin-bottom:8px">PAYMENT RECEIPT</div>' +
      lines(r).map((x) => '<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed rgba(128,128,128,.4);font-size:.9rem' + (x[0] === 'Amount received' ? ';font-weight:700' : '') + '"><b>' + E(x[0]) + '</b><span style="text-align:right;word-break:break-word">' + E(x[1]) + '</span></div>').join('') +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px"><button type="button" class="btn btn-primary" id="rc-print" style="flex:1 1 45%">Print</button><button type="button" class="btn btn-outline" id="rc-share" style="flex:1 1 45%">Share</button>' +
      (ph ? '<a class="btn btn-outline" style="flex:1 1 45%;text-align:center;text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/' + ph + '?text=' + t + '">WhatsApp</a><a class="btn btn-outline" style="flex:1 1 45%;text-align:center;text-decoration:none" href="sms:+' + ph + '?body=' + t + '">SMS</a>' : '') +
      '<button type="button" class="btn btn-outline" id="rc-close" style="flex:1 1 100%">Close</button></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    ov.querySelector('#rc-close').onclick = () => ov.remove();
    ov.querySelector('#rc-print').onclick = () => {
      const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f);
      f.srcdoc = page(r); f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (_) {} setTimeout(() => f.remove(), 60000); };
    };
    ov.querySelector('#rc-share').onclick = async () => {
      try { if (navigator.share) await navigator.share({ title: 'Payment receipt ' + r.no, text: text(r) }); else { await navigator.clipboard.writeText(text(r)); alert('Receipt text copied.'); } } catch (_) {}
    };
  };
  window.openReceipt = async function (id) {
    try { const r = await window.api.get('/api/activities/' + encodeURIComponent(id) + '/receipt', {}, { nocache: true }); window.showReceipt(r.receipt); }
    catch (e) { const m = (e && e.status === 404) ? 'The receipt is available once this entry has reached the server (connect to the internet and try again).' : ((e && e.message) || 'Receipt could not be opened'); if (typeof toast === 'function') toast(m, 'error'); else alert(m); }
  };
  window.__receiptText = text;
})();
