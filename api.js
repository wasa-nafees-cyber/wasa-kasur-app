/* WASA API helper (shared by admin-panel.html and officer-app.html).
   - one base URL (config.js), bearer token, JSON errors -> ApiError, expiry/logout handling
   - GET retries on network/5xx; uploads with progress + retry; authenticated file download
   - tokens live in sessionStorage (admin) or localStorage (officer app, needs to survive restarts) */
(function () {
  'use strict';
  var cfg = window.WASA_CONFIG || {};
  var BASE = (cfg.API_BASE || '').replace(/\/+$/, '');
  // Local testing only: allow ?api=http://localhost:8787 when the page itself is served from localhost.
  try {
    var h = location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
      var q = new URLSearchParams(location.search).get('api');
      if (q) { localStorage.setItem('wasa_api_override', q); }
      var o = localStorage.getItem('wasa_api_override');
      if (o) BASE = o.replace(/\/+$/, '');
    }
  } catch (e) { /* ignore */ }

  // each district has its own link: ...admin-panel.html?d=LHR  (the code is remembered and sent with the login)
  var DK = 'wasa_district';
  try { var dm = /[?&]d=([A-Za-z0-9_-]{2,12})/.exec(location.search); if (dm) localStorage.setItem(DK, dm[1].toUpperCase()); } catch (e) { /* ignore */ }
  function district() { try { return localStorage.getItem(DK) || ''; } catch (e) { return ''; } }
  var store = sessionStorage, TK = 'wasa_token', EX = 'wasa_token_exp', US = 'wasa_user';
  var onLogout = function () {};
  var refreshTimer = null;

  function ApiError(status, code, message, details, network) {
    this.name = 'ApiError'; this.status = status; this.code = code; this.message = message; this.details = details; this.network = !!network;
  }
  ApiError.prototype = Object.create(Error.prototype);

  function safeGet(k) { try { return store.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { store.setItem(k, v); } catch (e) { /* storage blocked */ } }
  function safeDel(k) { try { store.removeItem(k); } catch (e) { /* ignore */ } }

  function token() { return safeGet(TK); }
  function setSession(t, exp, user) {
    safeSet(TK, t); safeSet(EX, String(exp || 0)); if (user) safeSet(US, JSON.stringify(user));
    scheduleRefresh();
  }
  function clearSession() { rcClear(); safeDel(TK); safeDel(EX); safeDel(US); if (refreshTimer) clearTimeout(refreshTimer); refreshTimer = null; }
  function cachedUser() { try { return JSON.parse(safeGet(US) || 'null'); } catch (e) { return null; } }
  function expired() { var e = Number(safeGet(EX) || 0); return !!e && e <= Date.now(); }

  function scheduleRefresh() {
    if (refreshTimer) clearTimeout(refreshTimer);
    var e = Number(safeGet(EX) || 0); if (!e) return;
    var wait = Math.max(30000, e - Date.now() - 30 * 60 * 1000); // refresh 30 min before expiry
    refreshTimer = setTimeout(function () {
      if (!token() || !navigator.onLine) return scheduleRefresh();
      request('POST', '/api/auth/refresh', { noRefreshLogout: true }).then(function (r) { setSession(r.token, r.expiresAt); }).catch(function () { /* next 401 will log out */ });
    }, Math.min(wait, 2147000000));
  }

  // Read-only offline copy of GET answers (data the person already opened). Cleared on logout. Never used for writes.
  var RC = 'wasa_rc:', RC_MAX = 350000, RC_KEEP = 40;
  function rcKey(path, query) { var u = cachedUser(); return RC + (u && u.id || '') + ':' + url(path, query).replace(BASE, ''); }
  function rcPut(path, query, data) {
    try {
      var j = JSON.stringify({ t: Date.now(), d: data }); if (j.length > RC_MAX) return;
      localStorage.setItem(rcKey(path, query), j);
      var ks = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(RC) === 0) ks.push(k); }
      if (ks.length > RC_KEEP) { ks.map(function (k) { var t = 0; try { t = JSON.parse(localStorage.getItem(k)).t; } catch (e) { /* drop */ } return [k, t]; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, ks.length - RC_KEEP).forEach(function (x) { localStorage.removeItem(x[0]); }); }
    } catch (e) { /* storage full: skip */ }
  }
  function rcGet(path, query) { try { var v = JSON.parse(localStorage.getItem(rcKey(path, query)) || 'null'); return v && v.d ? v : null; } catch (e) { return null; } }
  function rcClear() { try { var ks = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(RC) === 0) ks.push(k); } ks.forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* ignore */ } }
  function offlineBar(t) {
    try { var b = document.getElementById('wasa-offbar'); if (!b) { b = document.createElement('div'); b.id = 'wasa-offbar'; b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:99999;background:#92400E;color:#fff;padding:8px 14px;border-radius:999px;font:600 13px Inter,Arial,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);max-width:92vw;text-align:center'; document.body.appendChild(b); }
      b.textContent = 'Offline - showing saved data from ' + new Date(t).toLocaleString(); b.style.display = 'block'; clearTimeout(b._h); b._h = setTimeout(function () { b.style.display = 'none'; }, 6000); } catch (e) { /* ignore */ }
  }
  window.addEventListener('online', function () { var b = document.getElementById('wasa-offbar'); if (b) b.style.display = 'none'; });

  function url(path, query) {
    var u = BASE + path;
    if (query) {
      var p = new URLSearchParams();
      Object.keys(query).forEach(function (k) { var v = query[k]; if (v !== undefined && v !== null && v !== '') p.append(k, v); });
      var s = p.toString(); if (s) u += (path.indexOf('?') >= 0 ? '&' : '?') + s;
    }
    return u;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function handleLoss(status, code, opts) {
    if (status === 401 && !(opts && opts.public)) { clearSession(); try { onLogout('expired'); } catch (e) { /* ignore */ } }
  }

  async function request(method, path, opts) {
    opts = opts || {};
    var headers = Object.assign({}, opts.headers || {});
    var t = token();
    if (t && !opts.public) {
      if (expired()) { clearSession(); try { onLogout('expired'); } catch (e) { /* ignore */ } throw new ApiError(401, 'UNAUTHORIZED', 'Session expired. Please sign in again.'); }
      headers.Authorization = 'Bearer ' + t;
    }
    var body;
    if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.body); }
    var tries = (method === 'GET' || opts.retry || path === '/api/auth/login') ? 3 : 1;
    var lastErr;
    for (var i = 0; i < tries; i++) {
      var ctl = new AbortController(); var to = setTimeout(function () { ctl.abort(); }, opts.timeout || 30000);
      try {
        var res = await fetch(url(path, opts.query), { method: method, headers: headers, body: body, signal: ctl.signal });
        clearTimeout(to);
        var ct = res.headers.get('content-type') || '';
        if (opts.blob && res.ok) return res.blob();
        var data = ct.indexOf('json') >= 0 ? await res.json().catch(function () { return null; }) : null;
        if (res.ok) { if (method === 'GET' && !opts.blob && data && path.indexOf('/api/auth') !== 0 && path.indexOf('/api/files') !== 0 && !/^\/api\/bills\/(by-no|log|access|summary)/.test(path)) rcPut(path, opts.query, data); return data || {}; }
        var err = new ApiError(res.status, (data && data.code) || 'HTTP_' + res.status, (data && data.error) || 'Request failed (' + res.status + ')', data && data.details);
        err.retryAfter = Number(res.headers.get('Retry-After')) || 0;
        if (res.status >= 500 && i < tries - 1) { lastErr = err; await sleep(600 * Math.pow(2, i)); continue; }
        handleLoss(res.status, err.code, opts);
        throw err;
      } catch (e) {
        clearTimeout(to);
        if (e instanceof ApiError) throw e;
        lastErr = new ApiError(0, 'NETWORK', navigator.onLine === false ? 'You are offline. Check your internet connection.' : 'Weak or unstable connection. Please try again.', null, true);
        if (method === 'GET' && !opts.blob && !opts.public && !opts.nocache && !/^\/api\/bills\/(by-no|log|access|summary)/.test(path)) { var cp = rcGet(path, opts.query); if (cp) { offlineBar(cp.t); return Object.assign({}, cp.d); } }
        if (i < tries - 1) await sleep(600 * Math.pow(2, i));
      }
    }
    throw lastErr;
  }

  // Upload a Blob/File with progress (XHR), retrying on network/5xx errors. kind: photo | avatar | bill
  function upload(kind, blob, o) {
    o = o || {};
    var attempts = o.attempts || 3;
    function once(n) {
      return new Promise(function (resolve, reject) {
        var xhr = new XMLHttpRequest();
        var q = '?kind=' + encodeURIComponent(kind) + (o.name ? '&name=' + encodeURIComponent(o.name) : '') + (o.consumerNo ? '&consumerNo=' + encodeURIComponent(o.consumerNo) : '');
        xhr.open('POST', BASE + '/api/files' + q);
        xhr.setRequestHeader('Authorization', 'Bearer ' + (token() || ''));
        xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
        xhr.timeout = 60000;
        if (xhr.upload && o.onProgress) xhr.upload.onprogress = function (e) { if (e.lengthComputable) o.onProgress(Math.round(e.loaded * 100 / e.total), n); };
        xhr.onload = function () {
          var d = null; try { d = JSON.parse(xhr.responseText); } catch (e) { /* ignore */ }
          if (xhr.status >= 200 && xhr.status < 300 && d) return resolve(d);
          var err = new ApiError(xhr.status, (d && d.code) || 'HTTP_' + xhr.status, (d && d.error) || 'Upload failed (' + xhr.status + ')');
          handleLoss(xhr.status, err.code, {}); reject(err);
        };
        xhr.onerror = xhr.ontimeout = function () { reject(new ApiError(0, 'NETWORK', 'Upload interrupted. Check your connection.', null, true)); };
        xhr.send(blob);
      });
    }
    return (async function () {
      var last;
      for (var n = 1; n <= attempts; n++) {
        try { return await once(n); } catch (e) {
          last = e;
          var retryable = e.network || e.status >= 500;
          if (!retryable || n === attempts) throw e;
          if (o.onRetry) o.onRetry(n + 1, attempts);
          await sleep(1000 * n);
        }
      }
      throw last;
    })();
  }

  var blobCache = {};
  // Private files need the bearer token, so <img src> cannot be used directly: fetch -> blob URL.
  async function fileUrl(id) {
    if (blobCache[id]) return blobCache[id];
    var b = await request('GET', '/api/files/' + encodeURIComponent(id), { blob: true });
    blobCache[id] = URL.createObjectURL(b); return blobCache[id];
  }
  async function openFile(id) { var u = await fileUrl(id); window.open(u, '_blank', 'noopener'); }

  var WasaAPI = {
    base: function () { return BASE; },
    ApiError: ApiError,
    // storage: 'session' (default) or 'local'
    init: function (o) {
      o = o || {};
      if (o.storage === 'local') { try { store = localStorage; } catch (e) { /* keep session */ } }
      if (o.onLogout) onLogout = o.onLogout;
      if (token()) { if (expired()) { clearSession(); } else scheduleRefresh(); }
    },
    token: token, cachedUser: cachedUser, isExpired: expired, clear: clearSession,
    request: request, district: district,
    get: function (p, query, o) { return request('GET', p, Object.assign({ query: query }, o || {})); },
    post: function (p, body, o) { return request('POST', p, Object.assign({ body: body === undefined ? {} : body }, o || {})); },
    put: function (p, body, o) { return request('PUT', p, Object.assign({ body: body }, o || {})); },
    patch: function (p, body, o) { return request('PATCH', p, Object.assign({ body: body }, o || {})); },
    del: function (p, query, o) { return request('DELETE', p, Object.assign({ query: query }, o || {})); },
    login: async function (phone, password, orgCode) {
      var r = await request('POST', '/api/login', { body: { phone: phone, password: password, orgCode: orgCode || district() || undefined }, public: true });
      setSession(r.token, r.expiresAt, r.user); return r;
    },
    logout: async function () { try { if (token()) await request('POST', '/api/logout', { body: {}, noRefreshLogout: true }); } catch (e) { /* ignore */ } clearSession(); },
    me: async function () { var r = await request('GET', '/api/me'); var u = r.user || r; safeSet(US, JSON.stringify(u)); return u; },
    upload: upload, fileUrl: fileUrl, openFile: openFile,
    esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  };
  window.WasaAPI = WasaAPI;
})();
