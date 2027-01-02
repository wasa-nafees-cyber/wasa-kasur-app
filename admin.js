/* WASA Admin Console - talks only to the Cloudflare Worker API (see api.js / config.js).
   Admin sees everything; Management sees reports/maps/tracking but has no account-management or data-changing actions.
   The server enforces every permission; hiding buttons here is only a convenience. */
'use strict';
const api = WasaAPI;
const $ = (s, r) => (r || document).querySelector(s);
const esc = api.esc;
let me = null;
const isAdmin = () => me && me.role === 'admin';
// admin, or staff that the Super Admin allowed this action (Access Matrix); the server checks it again
const can = (page, act) => isAdmin() || !!(me && me.grants && me.grants[page] && me.grants[page][act]);
const fmt = (ms) => (ms ? new Date(ms).toLocaleString() : '-');
const fmtD = (ms) => (ms ? new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
const ago = (ms) => { if (!ms) return 'never'; const m = Math.floor((Date.now() - ms) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.floor(m / 60); return h < 24 ? h + ' h ago' : fmt(ms); };
const num = (n) => Number(n || 0).toLocaleString();

function toast(msg, type) { const b = $('#toast-box'); const t = document.createElement('div'); t.className = 'toast ' + (type || 'info'); t.textContent = msg; b.appendChild(t); setTimeout(() => t.remove(), type === 'error' ? 6000 : 3500); }
function errMsg(e) { return (e && e.message) || 'Something went wrong'; }
async function guard(fn, okMsg) { try { const r = await fn(); if (okMsg) toast(okMsg, 'success'); return r; } catch (e) { toast(errMsg(e), 'error'); return undefined; } }

function modal(title, body, buttons, opts) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${opts && opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true"><div class="modal-hd"><span>${esc(title)}</span><button class="btn-ghost" style="color:#64748B" data-x aria-label="Close">✕</button></div><div class="modal-bd"></div><div class="modal-ft"></div></div>`;
  const bd = $('.modal-bd', bg); if (typeof body === 'string') bd.innerHTML = body; else bd.appendChild(body);
  const ft = $('.modal-ft', bg);
  const close = () => bg.remove();
  (buttons || []).forEach((b) => { const x = document.createElement('button'); x.className = 'btn ' + (b.cls || 'btn-outline'); x.textContent = b.label; x.onclick = async () => { if (b.keepOpen) return b.onClick && b.onClick(bg, x); if (b.onClick) { const r = await b.onClick(bg, x); if (r === false) return; } close(); }; ft.appendChild(x); });
  if (!buttons || !buttons.length) ft.remove();
  $('[data-x]', bg).onclick = close; bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
  document.body.appendChild(bg); bg.close = close; return bg;
}
function confirmBox(msg, label, cls) { return new Promise((res) => { modal('Please confirm', `<p>${esc(msg)}</p>`, [{ label: 'Cancel', onClick: () => res(false) }, { label: label || 'Confirm', cls: cls || 'btn-danger', onClick: () => res(true) }]); }); }
function badge(t, k) { return `<span class="badge b-${k || 'gray'}">${esc(t)}</span>`; }
const statusBadge = (s) => badge(s, s === 'active' ? 'ok' : s === 'pending' ? 'wait' : 'bad');
function roBanner() { return me.role === 'management' ? '<div class="ro-note">Management view: you can view reports and maps. Changes are available to Admin only.</div>' : ''; }
function emptyBox(icon, title, text) { return `<div class="empty"><div class="em">${icon}</div><h4>${esc(title)}</h4><p>${esc(text || '')}</p></div>`; }
function table(cols, rows, o) {
  o = o || {};
  if (!rows.length) return emptyBox('📭', o.empty || 'Nothing here yet', o.emptyText);
  return `<div class="tbl-wrap"><table><thead><tr>${cols.map((c) => `<th>${esc(c.h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${o.click ? 'click' : ''}" ${o.click ? `onclick="${o.click}(${i})"` : ''}>${cols.map((c) => `<td>${c.f(r, i)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function toXlsx(name, rows, sheet) {
  if (typeof XLSX === 'undefined') return toast('Excel library could not load. Check your internet.', 'error');
  if (!rows.length) return toast('Nothing to export', 'warning');
  const ws = XLSX.utils.json_to_sheet(rows); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, (sheet || 'Data').slice(0, 30));
  XLSX.writeFile(wb, `${name}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
const dayStart = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
function rangeFor(mode, from, to) {
  const n = Date.now(); const t0 = dayStart(n);
  if (mode === 'today') return { from: t0 };
  if (mode === 'yesterday') return { from: t0 - 86400000, to: t0 - 1 };
  if (mode === 'week') return { from: n - 7 * 86400000 };
  if (mode === 'month') return { from: n - 30 * 86400000 };
  if (mode === 'custom') return { from: from ? dayStart(from) : undefined, to: to ? dayStart(to) + 86399999 : undefined };
  return {};
}
const RANGE_OPTS = '<option value="all">All time</option><option value="today">Today</option><option value="yesterday">Yesterday</option><option value="week">Last 7 days</option><option value="month">Last 30 days</option><option value="custom">Custom</option>';
const optList = (items, val, lbl, first) => (first !== undefined ? `<option value="">${esc(first)}</option>` : '') + items.map((x) => `<option value="${esc(x[val])}">${esc(x[lbl])}</option>`).join('');

/* ------------------------------ navigation ------------------------------ */
const A = ['admin'], AM = ['admin', 'management'];
const ROLE_LABELS = { super_admin: 'Super Admin', district_admin: 'District Admin', management: 'Management', data_operator: 'Data Operator', calling_operator: 'Calling Operator', field_inspector: 'Field Inspector', field_officer: 'Field Officer' };
const STAFF_CODES = ['management', 'data_operator', 'calling_operator', 'field_inspector', 'field_officer'];
// who may create which account (the server enforces the same table)
const CAN_CREATE_UI = { super_admin: ['district_admin'].concat(STAFF_CODES), district_admin: STAFF_CODES, management: ['field_officer', 'field_inspector', 'calling_operator'] };
const roleOpts = () => (CAN_CREATE_UI[me.roleCode] || []).map((c) => `<option value="${c}">${ROLE_LABELS[c]}</option>`).join('');
const SECTIONS = [
  { k: 'dashboard', t: 'Dashboard', i: 'gauge-high', g: 'Overview', roles: AM },
  { k: 'consumers', t: 'Consumers', i: 'address-book', g: 'Overview', roles: AM },
  { k: 'activities', t: 'Field Activity', i: 'clipboard-list', g: 'Operations', roles: AM },
  { k: 'consumermap', t: 'Consumer Map', i: 'map-location-dot', g: 'Operations', roles: AM },
  { k: 'livemap', t: 'Officer Tracking', i: 'location-dot', g: 'Operations', roles: AM },
  { k: 'delivery', t: 'Delivery Sequence', i: 'envelope-open-text', g: 'Operations', roles: AM },
  { k: 'zones', t: 'Zones, Sub-zones & Areas', i: 'layer-group', g: 'Data', roles: AM },
  { k: 'targets', t: 'Targets & Progress', i: 'bullseye', g: 'Data', roles: AM },
  { k: 'pending', t: 'Requests', i: 'user-clock', g: 'Review', roles: A, pill: 'pending' },
  { k: 'corrections', t: 'Correction Requests', i: 'pen-to-square', g: 'Review', roles: A, pill: 'corr' },
  { k: 'settings', t: 'Settings', i: 'gear', g: 'System', roles: AM, pill: 'dups' },
];
/* Settings is one page with tabs. Each tab reuses a normal renderer, so goSec('uploads') etc. still work. */
const TABS = [
  { k: 'profile', t: 'Profile' }, { k: 'general', t: 'General' }, { k: 'notifset', t: 'Notifications' }, { k: 'officers', t: 'Users' },
  { k: 'uploads', t: 'Bulk Upload' }, { k: 'duplicates', t: 'Duplicates' }, { k: 'formbuilder', t: 'Form Builder' }, { k: 'actcenter', t: 'Activity Center' },
  { k: 'prefs', t: 'Preferences' }, { k: 'security', t: 'Security' }, { k: 'permissions', t: 'Permissions' }, { k: 'advanced', t: 'Advanced' },
];
const RENDER = {}; // filled by section modules below
let curSec = null;
function buildNav() {
  let h = ''; let g = '';
  SECTIONS.filter((s) => s.roles.includes(me.role) && (!s.show || s.show()) && (!window.__punjabMode || s.g === 'Punjab' || s.k === 'profile')).forEach((s) => {
    if (s.g !== g) { g = s.g; h += `<div class="sb-label">${esc(g)}</div>`; }
    h += `<button class="sb-link" data-sec="${s.k}" onclick="goSec('${s.k}')"><i class="fa-solid fa-${s.i}"></i> <span>${esc(s.t)}</span>${s.pill ? `<span class="pill" id="pill-${s.pill}" style="display:none">0</span>` : ''}</button>`;
  });
  $('#sb-nav').innerHTML = h;
}
async function goSec(k, force) {
  const tab = TABS.find((x) => x.k === k);
  const s = tab ? SECTIONS.find((x) => x.k === 'settings' && x.roles.includes(me.role)) : SECTIONS.find((x) => x.k === k && x.roles.includes(me.role)); if (!s) return;
  if (curSec === k && !force) return;
  curSec = k; stopTimers(); try { history.replaceState(null, '', '#' + k); } catch (e) { /* ignore */ }
  document.querySelectorAll('.sb-link').forEach((b) => b.classList.toggle('active', b.dataset.sec === s.k));
  $('#page-title').textContent = tab ? 'Settings · ' + tab.t : s.t; $('#sidebar').classList.remove('open');
  const c = $('#content'); c.innerHTML = '<div class="loading"><i class="fa-solid fa-spinner fa-spin"></i> Loading...</div>';
  try {
    if (tab || k === 'settings') { const t = tab ? k : 'profile'; curSec = t; try { history.replaceState(null, '', '#' + t); } catch (e) { /* ignore */ } c.innerHTML = `<div class="settabs">${TABS.map((x) => `<button class="${x.k === t ? 'on' : ''}" onclick="goSec('${x.k}')">${esc(x.t)}</button>`).join('')}</div><div id="set-body"></div>`; await RENDER[t]($('#set-body')); }
    else await RENDER[k](c);
  } catch (e) { if (curSec === k) c.innerHTML = `<div class="card">${emptyBox('⚠️', 'Could not load this page', errMsg(e))}<div style="text-align:center"><button class="btn btn-primary btn-sm" onclick="goSec('${k}',true)">Try again</button></div></div>`; }
}
const timers = []; function addTimer(t) { timers.push(t); return t; } function stopTimers() { while (timers.length) clearInterval(timers.pop()); }
let leaflets = []; function newMap(id, c) { const m = L.map(id).setView(c || [31.12, 74.45], 12); const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m); if (window.WasaGMap) WasaGMap.enhance(m, osm, null); leaflets.push(m); return m; }

/* ------------------------------ auth ------------------------------ */
async function enter() {
  buildNav();
  $('#me-name').textContent = me.name; $('#me-role').textContent = (ROLE_LABELS[me.roleCode] || me.role) + (me.district ? ' · ' + me.district.name : ''); $('#me-avatar').textContent = (me.name || 'A').charAt(0).toUpperCase();
  $('#login-view').style.display = 'none'; $('#app-shell').style.display = 'block';
  loadBranding(); pollNotifs(); setInterval(() => { if (!document.hidden) pollNotifs(); }, 60000); refreshPills(); setInterval(() => { if (!document.hidden) refreshPills(); }, 90000);
  const first = location.hash.replace('#', '');
  curSec = null; goSec(SECTIONS.find((s) => s.k === first && s.roles.includes(me.role)) || TABS.find((t) => t.k === first) ? first : 'dashboard');
}
function showLogin(msg) { me = null; curSec = null; stopTimers(); $('#app-shell').style.display = 'none'; $('#login-view').style.display = 'flex'; $('#l-err').textContent = msg || ''; }
async function doLogout() { await api.logout(); showLogin(); }
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const b = $('#l-btn'); $('#l-err').textContent = '';
  const phone = $('#l-phone').value.trim(), pass = $('#l-pass').value;
  if (!/^[0-9]{11}$/.test(phone)) { $('#l-err').textContent = 'Phone number must be 11 digits.'; return; }
  b.disabled = true; b.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Signing in...';
  try {
    const r = await api.login(phone, pass); me = r.user;
    if (me.role === 'officer') { await api.logout(); me = null; $('#l-err').textContent = 'Officer accounts must use the Officer App.'; return; }
    $('#l-pass').value = '';
    if (me.mustChangePassword) { await forcePasswordChange(); return; }
    enter();
  } catch (err) { $('#l-err').textContent = err.status === 429 ? `Too many attempts. Try again in ${Math.ceil((err.retryAfter || 60) / 60)} min.` : errMsg(err); }
  finally { b.disabled = false; b.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Sign In'; }
});
function pwForm() { return '<div class="form-row"><label>Current password</label><input id="pw-cur" type="password" class="input" autocomplete="current-password"></div><div class="form-row"><label>New password (min 8 characters)</label><input id="pw-new" type="password" class="input" autocomplete="new-password"></div><div class="form-row"><label>Repeat new password</label><input id="pw-new2" type="password" class="input" autocomplete="new-password"></div><div class="err" id="pw-err"></div>'; }
async function submitPw(bg) {
  const cur = $('#pw-cur', bg).value, n1 = $('#pw-new', bg).value, n2 = $('#pw-new2', bg).value;
  if (n1 !== n2) { $('#pw-err', bg).textContent = 'The new passwords do not match.'; return false; }
  try { await api.post('/api/me/password', { currentPassword: cur, newPassword: n1 }); return true; } catch (e) { $('#pw-err', bg).textContent = errMsg(e); return false; }
}
function forcePasswordChange() {
  return new Promise((res) => {
    modal('You must change your password', pwForm(), [{ label: 'Sign out', onClick: async () => { await doLogout(); res(); } }, { label: 'Change password', cls: 'btn-primary', keepOpen: true, onClick: async (bg) => { if (await submitPw(bg)) { bg.close(); toast('Password changed. Please sign in again.', 'success'); await doLogout(); res(); } } }]);
  });
}
function changeOwnPassword() { modal('Change password', pwForm(), [{ label: 'Cancel' }, { label: 'Change password', cls: 'btn-primary', keepOpen: true, onClick: async (bg) => { if (await submitPw(bg)) { bg.close(); toast('Password changed. Please sign in again.', 'success'); await doLogout(); } } }]);
}
api.init({ storage: 'session', onLogout: (why) => { if (me) showLogin(why === 'expired' ? 'Your session expired. Please sign in again.' : ''); } });
async function loadBranding() {
  try { const r = await api.get('/api/settings/main'); const v = r.value || {}; if (v.brandTitle) $('#brand-title').textContent = v.brandTitle; if (v.brandSub) $('#brand-sub').textContent = v.brandSub; if (v.consumersLabel) { const s = SECTIONS.find((x) => x.k === 'consumers'); s.t = v.consumersLabel; const b = document.querySelector('[data-sec=consumers] span'); if (b) b.textContent = v.consumersLabel; } } catch (_) { /* optional */ }
}

/* ------------------------------ notifications + pills ------------------------------ */
let notifs = [], notifRead = new Set(JSON.parse(localStorage.getItem('wasaAdminNRead') || '[]'));
const DEF_TXT = { new_signup: ['New account request', '{name} ({phone}) wants to join as {designation}.'], profile_request: ['Profile change request', '{name} asked to change: {fields}.'], profile_changed: ['Profile updated', '{name} updated: {fields}.'], password_reset_request: ['Password reset request', '{name} ({phone}) asked for a new password.'], password_changed: ['Password changed', 'Password of {name} was changed by {by}.'], correction_request: ['Correction request', '{name} asked to correct consumer {consumerNo}.'], activity_submitted: ['New entry', '{name} saved a {section} entry {consumerNo}.'], payment_recorded: ['Payment collected', '{name} collected Rs {amount} for consumer {consumerNo}.'], account_approved: ['Account approved', '{name} was approved by {by}.'] };
const fill = (t, v) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : '')).replace(/\s+/g, ' ').trim();
function nText(n) { if (n.event === 'broadcast' || n.event === 'alert') return [n.title || 'Notice', n.body || '']; const d = DEF_TXT[n.event] || [n.event, '']; return [fill(d[0], n.vars), fill(d[1], n.vars)]; }
async function pollNotifs() { try { const r = await api.get('/api/notifications', { limit: 50 }); notifs = r.items || []; nPaint(); } catch (_) { /* ignore */ } }
function nPaint() {
  const un = notifs.filter((n) => !notifRead.has(n.id)).length; const b = $('#nbell-badge'); b.textContent = un > 99 ? '99+' : un; b.style.display = un ? 'inline-block' : 'none';
  $('#npanel').innerHTML = `<div style="padding:10px 14px;display:flex;justify-content:space-between;font-weight:800"><span>🔔 Notifications</span><button class="btn btn-outline btn-xs" onclick="nMarkAll()">Mark all read</button></div>` + (notifs.length ? notifs.map((n) => { const t = nText(n); return `<div class="nitem ${notifRead.has(n.id) ? '' : 'unread'}"><b>${esc(t[0])}</b>${esc(t[1])}<div class="muted">${esc(ago(n.createdAt))}</div></div>`; }).join('') : '<div class="empty">No notifications yet</div>');
}
function nToggle() { $('#npanel').classList.toggle('open'); nPaint(); }
function nMarkAll() { notifs.forEach((n) => notifRead.add(n.id)); try { localStorage.setItem('wasaAdminNRead', JSON.stringify([...notifRead].slice(-300))); } catch (_) { /* ignore */ } nPaint(); }
async function refreshPills() {
  if (!isAdmin()) return;
  try { const r = await api.get('/api/dashboard/summary'); const p = r.pending || {}; const set = (id, n) => { const e = $('#pill-' + id); if (e) { e.textContent = n; e.style.display = n ? 'inline-block' : 'none'; } };
    set('pending', (p.accounts || 0) + (p.profiles || 0) + (p.resets || 0)); set('corr', p.corrections || 0); set('dups', p.duplicates || 0); } catch (_) { /* ignore */ }
}

/* ------------------------------ dashboard ------------------------------ */
async function dashActivity(c) {
  c.innerHTML = `${roBanner()}<div class="toolbar"><select id="d-range" class="input">${RANGE_OPTS}</select><input type="date" id="d-from" class="input" style="display:none"><input type="date" id="d-to" class="input" style="display:none"><select id="d-sec" class="input"><option value="">All forms</option></select><select id="d-off" class="input"><option value="">All officers</option></select><button class="btn btn-primary btn-sm" id="d-go">Refresh</button></div><div id="d-body"><div class="loading">Loading...</div></div>`;
  const [forms, users] = await Promise.all([api.get('/api/form-sections'), api.get('/api/users', { role: 'officer' })]);
  if (!$('#d-sec')) return;
  $('#d-sec').insertAdjacentHTML('beforeend', optList(forms.items || [], 'key', 'name')); $('#d-off').insertAdjacentHTML('beforeend', optList(users.items || [], 'id', 'name'));
  $('#d-range').onchange = () => { const cu = $('#d-range').value === 'custom'; $('#d-from').style.display = $('#d-to').style.display = cu ? '' : 'none'; };
  const load = async () => {
    const q = Object.assign({ section: $('#d-sec').value, officerId: $('#d-off').value }, rangeFor($('#d-range').value, $('#d-from').value, $('#d-to').value));
    const r = await api.get('/api/dashboard/summary', q);
    if (!$('#d-body')) return; // user already left this page
    const p = r.pending || {};
    $('#d-body').innerHTML = `<div class="grid"><div class="kpi"><div class="l">Entries</div><div class="v">${num(r.total.count)}</div></div><div class="kpi"><div class="l">Recovery (Rs.)</div><div class="v">${num(r.total.amount)}</div></div><div class="kpi"><div class="l">Delivered</div><div class="v">${num(r.total.delivered)}</div></div><div class="kpi"><div class="l">Active officers</div><div class="v">${num(r.activeOfficers)} <span class="muted">/ ${num(r.totalOfficers)}</span></div></div><div class="kpi"><div class="l">Consumers</div><div class="v">${num(r.consumers)}</div></div>${isAdmin() ? `<div class="kpi"><div class="l">Waiting for you</div><div class="v">${num((p.accounts || 0) + (p.profiles || 0) + (p.resets || 0) + (p.corrections || 0) + (p.duplicates || 0))}</div></div>` : ''}</div>
      <div class="card" style="margin-top:14px"><h3>By form</h3>${table([{ h: 'Form', f: (s) => esc(s.name) }, { h: 'Entries', f: (s) => num(s.count) }, { h: 'Recovery (Rs.)', f: (s) => s.isRecovery ? num(s.amount) : '-' }, { h: 'Amount noted, not recovery (Rs.)', f: (s) => s.isRecovery ? '-' : num(s.amount) }, { h: 'Delivered', f: (s) => num(s.delivered) }], r.bySection, { empty: 'No entries in this period' })}</div>`;
  };
  $('#d-go').onclick = () => guard(load); await load();
}

/* ---------------- Dashboard: billing numbers from the consumer + collection data ---------------- */
const DASH_TABS = [['ctype', 'Consumer type'], ['category', 'Category'], ['subcategory', 'Sub-category'], ['zone', 'Zone'], ['subzone', 'Sub-zone'], ['area', 'Area']];
const DASH = { f: { period: '', ctype: '', zone: '', subzone: '', area: '' }, tab: {} };
const rs = (n) => 'Rs ' + (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + ' M' : num(Math.round(n)));
RENDER.dashboard = async (c) => {
  c.innerHTML = `${roBanner()}<div class="toolbar" id="dsh-f"></div><div id="dsh-body"><div class="loading"><i class="fa-solid fa-spinner fa-spin"></i> Loading...</div></div><h3 style="margin:22px 0 8px">Field activity</h3><div id="dsh-act"></div>`;
  const draw = async () => {
    const r = await api.get('/api/consumers/billing-summary', DASH.f);
    if (!$('#dsh-f')) return;
    const o = r.options; const sel = (id, label, list, cur) => `<select id="${id}" class="input"><option value="">${label}</option>${list.map((v) => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    $('#dsh-f').innerHTML = sel('f-period', 'All periods', o.periods, DASH.f.period) + sel('f-ctype', 'All consumer types', o.ctypes, DASH.f.ctype) + sel('f-zone', 'All zones', o.zones, DASH.f.zone) + sel('f-subzone', 'All sub-zones', o.subzones, DASH.f.subzone) + sel('f-area', 'All areas', o.areas, DASH.f.area) + '<button class="btn btn-outline btn-sm" id="f-reset">Reset</button>';
    const t = r.totals;
    const kpi = (l, v, sub) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="muted" style="font-size:.72rem">${sub || ''}</div></div>`;
    const pct = t.billed ? Math.round((t.paid / t.billed) * 100) : 0;
    const card = ([k, title]) => {
      const tab = DASH.tab[k] || 'consumers'; const rows = r.groups[k] || []; const key = tab === 'consumers' ? 'consumers' : tab === 'collection' ? 'paid' : 'billed';
      const max = Math.max(1, ...rows.map((x) => x[key]));
      return `<div class="card"><h4 style="margin:0 0 8px">${title}</h4><div class="settabs" style="margin-bottom:8px">${[['consumers', 'Consumers'], ['collection', 'Collection'], ['billed', 'Billed']].map((x) => `<button class="${tab === x[0] ? 'on' : ''}" onclick="dashTab('${k}','${x[0]}')">${x[1]}</button>`).join('')}</div>
      ${rows.length ? rows.map((x) => `<div style="display:flex;gap:8px;align-items:center;margin:5px 0;font-size:.78rem"><span style="width:38%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(x.key)}">${esc(x.key)}</span><span style="flex:1;background:var(--g100);border-radius:5px;height:9px"><span style="display:block;height:9px;border-radius:5px;background:var(--p500);width:${Math.max(2, (x[key] / max) * 100)}%"></span></span><b style="min-width:62px;text-align:right">${key === 'consumers' ? num(x[key]) : rs(x[key])}</b></div>`).join('') : '<div class="muted">No data</div>'}</div>`;
    };
    $('#dsh-body').innerHTML = `<div class="grid">${kpi('Total consumers', num(t.consumers), num(t.unpaid || 0) + ' with balance')}${kpi('Billed amount', rs(t.billed))}${kpi('Collected amount', rs(t.paid), pct + '% of billed')}${kpi('Due balance', rs(t.balance))}</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-top:14px">${DASH_TABS.map(card).join('')}</div>${t.billed || t.paid ? '' : '<p class="muted" style="margin-top:12px">Billed / collected amounts appear after you upload a collection file (Settings > Bulk Upload > Collection update).</p>'}`;
    const bind = (id, k, reset) => { $(id).onchange = () => { DASH.f[k] = $(id).value; for (const x of reset) DASH.f[x] = ''; guard(draw); }; };
    bind('#f-period', 'period', []); bind('#f-ctype', 'ctype', []); bind('#f-zone', 'zone', ['subzone', 'area']); bind('#f-subzone', 'subzone', ['area']); bind('#f-area', 'area', []);
    $('#f-reset').onclick = () => { DASH.f = { period: '', ctype: '', zone: '', subzone: '', area: '' }; guard(draw); };
    window.dashRedraw = draw;
  };
  await draw();
  dashActivity($('#dsh-act')).catch((e) => { $('#dsh-act').innerHTML = emptyBox('⚠️', 'Could not load activity', errMsg(e)); });
};
function dashTab(k, t) { DASH.tab[k] = t; if (window.dashRedraw) guard(window.dashRedraw); }

/* ------------------------------ consumers ------------------------------ */
const CN = { q: '', col: '', zone: '', area: '', hasLoc: '', off: 0, limit: 50, total: 0, rows: [], cols: [] };
RENDER.consumers = async (c) => {
  const [meta, cols] = await Promise.all([api.get('/api/consumers/meta'), api.get('/api/consumers/columns')]);
  CN.cols = cols.columns || [];
  try { CN.show = JSON.parse(localStorage.getItem('wasaCnCols') || 'null'); } catch (_) { CN.show = null; }
  if (!Array.isArray(CN.show) || !CN.show.every((x) => CN.cols.includes(x))) CN.show = CN.cols.slice(0, 6);
  c.innerHTML = `${roBanner()}<div class="card"><div class="toolbar"><select id="cn-col" class="input" title="Search only this column">${'<option value="">🔍 All columns</option>' + CN.cols.map((x) => `<option ${CN.col === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><input id="cn-q" class="input grow" placeholder="Type to search (updates as you type)" value="${esc(CN.q)}" autocomplete="off"><button class="btn btn-primary btn-sm" id="cn-go">Go</button><button class="btn btn-outline btn-sm" onclick="cnAction()">Action ▾</button>${isAdmin() ? '<button class="btn btn-success btn-sm" onclick="cnEdit()"><i class="fa-solid fa-plus"></i> Create</button>' : ''}<button class="btn btn-outline btn-sm" onclick="cnExport()"><i class="fa-solid fa-download"></i> Download</button></div>
    <div class="toolbar"><input id="cn-zone" class="input" placeholder="Zone" value="${esc(CN.zone)}"><input id="cn-area" class="input" placeholder="Area" value="${esc(CN.area)}"><select id="cn-loc" class="input"><option value="">Location: any</option><option value="yes">With location</option><option value="no">Without location</option></select><span class="grow"></span><span class="muted" id="cn-info">${num(meta.count)} consumers (${num(meta.withLocation)} with location)</span>${isAdmin() ? '<button class="btn btn-outline btn-xs" onclick="cnDeleteAll()">Delete all…</button>' : ''}</div>
    <div id="cn-body"></div><div class="pager" id="cn-pager"></div></div>`;
  $('#cn-loc').value = CN.hasLoc;
  const go = () => { CN.q = $('#cn-q').value.trim(); CN.col = $('#cn-col').value; CN.zone = $('#cn-zone').value.trim(); CN.area = $('#cn-area').value.trim(); CN.hasLoc = $('#cn-loc').value; CN.off = 0; cnLoad(); };
  let tm = null; const live = () => { clearTimeout(tm); tm = setTimeout(go, 300); };
  $('#cn-go').onclick = go; ['#cn-q', '#cn-zone', '#cn-area'].forEach((id) => $(id).addEventListener('input', live)); ['#cn-col', '#cn-loc'].forEach((id) => $(id).addEventListener('change', go));
  await cnLoad();
};
let cnSeq = 0;
async function cnLoad() {
  const body = $('#cn-body'); if (!body) return; const my = ++cnSeq;
  if (!body.firstChild) body.innerHTML = '<div class="loading"><i class="fa-solid fa-spinner fa-spin"></i> Loading...</div>';
  try {
    const r = await api.get('/api/consumers', { q: CN.q, col: CN.col, zone: CN.zone, area: CN.area, hasLocation: CN.hasLoc, limit: CN.limit, offset: CN.off, count: 1 });
    if (my !== cnSeq) return; /* a newer keystroke already started another search */
    CN.rows = r.items; CN.total = r.total;
    const shown = CN.show.length ? CN.show : (CN.cols.length ? CN.cols.slice(0, 6) : ['Consumer No', 'Name', 'Address']);
    body.innerHTML = table([{ h: 'No', f: (x) => `<b>${esc(x.consumerNo)}</b>` }].concat(shown.filter((x) => !/^consumer\s*(no|number)/i.test(x)).map((cname) => ({ h: cname, f: (x) => esc(x.data[cname] ?? '') }))).concat([{ h: 'Location', f: (x) => (x.lat != null ? badge('mapped', 'ok') : badge('none', 'gray')) }]), CN.rows, { click: 'cnOpen', empty: 'No consumers found', emptyText: CN.q || CN.zone || CN.area ? 'Try a different search.' : 'Upload a consumer Excel file in Settings > Bulk Upload.' });
    const from = CN.total ? CN.off + 1 : 0, to = Math.min(CN.off + CN.limit, CN.total);
    $('#cn-pager').innerHTML = `<span>${from}-${to} of ${num(CN.total)}</span><button class="btn btn-outline btn-xs" ${CN.off ? '' : 'disabled'} onclick="CN.off=Math.max(0,CN.off-CN.limit);cnLoad()">Prev</button><button class="btn btn-outline btn-xs" ${to < CN.total ? '' : 'disabled'} onclick="CN.off+=CN.limit;cnLoad()">Next</button>`;
  } catch (e) { if (my === cnSeq) body.innerHTML = emptyBox('⚠️', 'Could not load consumers', errMsg(e)); }
}
/* Action menu: choose which columns are displayed (two lists, like APEX). Saved in this browser. */
function cnAction() {
  const on = CN.show.slice(), off = CN.cols.filter((x) => !on.includes(x));
  const bg = modal('Action · Columns', '', [{ label: 'Cancel' }, { label: 'Apply', cls: 'btn-primary', onClick: () => { CN.show = on.slice(); try { localStorage.setItem('wasaCnCols', JSON.stringify(CN.show)); } catch (_) { /* ignore */ } cnLoad(); } }], { wide: true });
  const paint = () => {
    const list = (arr, k) => arr.map((x, i) => `<div class="list-item" style="padding:6px 10px;margin-bottom:4px" data-k="${k}" data-i="${i}">${esc(x)}${k === 'on' ? ' <span style="float:right"><a href="#" data-up>↑</a> <a href="#" data-dn>↓</a></span>' : ''}</div>`).join('') || '<div class="muted">None</div>';
    $('.modal-bd', bg).innerHTML = `<p class="muted">Click a column to move it between the lists. Use ↑ ↓ to change the order.</p><div class="two" style="grid-template-columns:1fr 1fr"><div><b>Displayed</b>${list(on, 'on')}</div><div><b>Not displayed</b>${list(off, 'off')}</div></div>`;
    bg.querySelectorAll('.list-item').forEach((el) => el.addEventListener('click', (e) => {
      const i = Number(el.dataset.i);
      if (el.dataset.k === 'on') { e.preventDefault(); if (e.target.hasAttribute('data-up') && i > 0) [on[i - 1], on[i]] = [on[i], on[i - 1]]; else if (e.target.hasAttribute('data-dn') && i < on.length - 1) [on[i + 1], on[i]] = [on[i], on[i + 1]]; else if (!e.target.closest('a') && on.length > 1) off.push(on.splice(i, 1)[0]); }
      else on.push(off.splice(i, 1)[0]);
      paint();
    }));
  };
  paint();
}
function cnOpen(i) {
  const x = CN.rows[i];
  const rows = Object.keys(x.data).map((k) => `<div class="kv"><b>${esc(k)}</b><span>${esc(x.data[k])}</span></div>`).join('') + `<div class="kv"><b>Location</b><span>${x.lat != null ? esc(x.lat.toFixed(6) + ', ' + x.lng.toFixed(6)) + ' (' + esc(x.locSource || '') + ')' : 'not recorded'}</span></div>`;
  const b = [{ label: 'Close' }];
  if (x.lat != null) b.unshift({ label: 'Directions', keepOpen: true, onClick: () => window.open(`https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}`, '_blank', 'noopener') });
  if (can('consumers', 'delete')) { b.unshift({ label: 'Delete', cls: 'btn-danger', onClick: async () => { if (!(await confirmBox('Delete consumer ' + x.consumerNo + '?'))) return false; await guard(() => api.del('/api/consumers/' + x.id), 'Deleted'); cnLoad(); } }); b.unshift({ label: 'Edit', cls: 'btn-primary', onClick: () => { setTimeout(() => cnEdit(i), 0); } }); }
  modal('Consumer ' + x.consumerNo, rows, b);
}
function cnEdit(i) {
  const x = i === undefined ? null : CN.rows[i];
  const keys = x ? Object.keys(x.data) : (CN.cols.length ? CN.cols : ['Consumer No', 'Name', 'Address', 'Phone']);
  const body = keys.map((k, n) => `<div class="form-row"><label>${esc(k)}</label><input class="input" data-k="${esc(k)}" value="${esc(x ? x.data[k] : '')}"></div>`).join('') + '<div class="err" id="ce-err"></div>';
  modal(x ? 'Edit consumer ' + x.consumerNo : 'Add consumer', body, [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async (bg) => {
    const data = {}; bg.querySelectorAll('[data-k]').forEach((e) => { data[e.dataset.k] = e.value.trim(); });
    try { if (x) await api.put('/api/consumers/' + x.id, { data }); else await api.post('/api/consumers', { data }); toast('Saved', 'success'); cnLoad(); } catch (e) { $('#ce-err', bg).textContent = errMsg(e); return false; }
  } }]);
}
function cnExport() { toXlsx('consumers_page', CN.rows.map((x) => Object.assign({}, x.data, { Latitude: x.lat, Longitude: x.lng })), 'Consumers'); }
async function cnDeleteAll() {
  const bg = modal('Delete ALL consumers', '<p>This permanently removes every consumer record. Entries already submitted by officers are kept. Type <b>DELETE</b> to confirm.</p><input id="da-t" class="input" style="margin-top:10px">', [{ label: 'Cancel' }, { label: 'Delete everything', cls: 'btn-danger', onClick: async (b) => { if ($('#da-t', b).value !== 'DELETE') { toast('Type DELETE exactly', 'warning'); return false; } const r = await guard(() => api.post('/api/consumers/delete-all', { confirm: 'DELETE' }), 'All consumers deleted'); if (r === undefined) return false; goSec('consumers', true); } }]);
}

/* ------------------------------ pending requests (admin) ------------------------------ */
RENDER.pending = async (c) => {
  const [u, pr, rs] = await Promise.all([api.get('/api/users', { status: 'pending' }), api.get('/api/profile-requests'), api.get('/api/password-resets')]);
  PEND.u = u.items; PEND.pr = pr.items; PEND.rs = rs.items;
  c.innerHTML = `<div class="card"><h3>⏳ Account requests</h3>${table([{ h: 'Name', f: (x) => esc(x.name) }, { h: 'Phone', f: (x) => esc(x.phone) }, { h: 'CNIC', f: (x) => esc(x.cnic || '') }, { h: 'Wants', f: (x) => esc(x.designation || '') }, { h: 'Requested', f: (x) => esc(fmt(x.createdAt)) }, { h: '', f: (x, i) => `<button class="btn btn-success btn-xs" onclick="pendAct('approve',${i})">Approve</button> <button class="btn btn-danger btn-xs" onclick="pendAct('reject',${i})">Reject</button>` }], PEND.u, { empty: 'No pending accounts' })}</div>
  <div class="card"><h3>✏️ Profile change requests</h3>${table([{ h: 'Officer', f: (x) => esc(x.name) + '<br><span class="muted">' + esc(x.phone) + '</span>' }, { h: 'Changes', f: (x) => Object.keys(x.changes).map((k) => `<div>${esc(k === 'photoFileId' ? 'Photo' : k)}: <span class="muted">${k === 'photoFileId' ? 'new photo' : esc(x.changes[k].old || '-') + ' → ' + esc(x.changes[k].new || '-')}</span></div>`).join('') }, { h: 'When', f: (x) => esc(fmt(x.createdAt)) }, { h: '', f: (x, i) => `<button class="btn btn-success btn-xs" onclick="profAct('approve',${i})">Approve</button> <button class="btn btn-danger btn-xs" onclick="profAct('reject',${i})">Reject</button>` }], PEND.pr, { empty: 'No profile requests' })}</div>
  <div class="card"><h3>🔑 Password reset requests</h3><p class="muted">The officer chose a new password when asking. Approving applies it; you can also set a different one. Passwords are never shown to you.</p>${table([{ h: 'Officer', f: (x) => esc(x.name) }, { h: 'Phone', f: (x) => esc(x.phone) }, { h: 'When', f: (x) => esc(fmt(x.createdAt)) }, { h: '', f: (x, i) => `<button class="btn btn-success btn-xs" onclick="resetAct('approve',${i})">Approve</button> <button class="btn btn-outline btn-xs" onclick="resetAct('custom',${i})">Set other password</button> <button class="btn btn-danger btn-xs" onclick="resetAct('reject',${i})">Reject</button>` }], PEND.rs, { empty: 'No reset requests' })}</div>`;
};
const PEND = { u: [], pr: [], rs: [] };
async function pendAct(a, i) {
  const x = PEND.u[i]; let body = {};
  if (a === 'approve') {
    const role = await new Promise((res) => modal('Approve ' + x.name, `<div class="form-row"><label>Role</label><select id="ap-role" class="input">${roleOpts()}</select></div>`, [{ label: 'Cancel', onClick: () => res(null) }, { label: 'Approve', cls: 'btn-success', onClick: (bg) => res($('#ap-role', bg).value) }]));
    if (!role) return; body = { roleCode: role };
  } else if (!(await confirmBox('Reject the request of ' + x.name + '?'))) return;
  if (await guard(() => api.post(`/api/users/${x.id}/${a}`, body), a === 'approve' ? 'Account approved' : 'Request rejected') !== undefined) { goSec('pending', true); refreshPills(); }
}
async function profAct(a, i) { const x = PEND.pr[i]; if (a === 'reject' && !(await confirmBox('Reject this profile change?'))) return; if (await guard(() => api.post(`/api/profile-requests/${x.id}/${a}`, {}), a === 'approve' ? 'Profile updated' : 'Rejected') !== undefined) { goSec('pending', true); refreshPills(); } }
async function resetAct(a, i) {
  const x = PEND.rs[i]; let body = {};
  if (a === 'reject' && !(await confirmBox('Reject this reset request?'))) return;
  if (a === 'custom') { const p = await new Promise((res) => modal('New password for ' + x.name, '<div class="form-row"><label>New password (min 8)</label><input id="rp-p" type="password" class="input" autocomplete="new-password"></div><p class="muted">The officer must change it at next sign-in.</p>', [{ label: 'Cancel', onClick: () => res(null) }, { label: 'Apply', cls: 'btn-primary', onClick: (bg) => res($('#rp-p', bg).value) }])); if (!p) return; body = { password: p }; }
  const path = a === 'reject' ? 'reject' : 'approve';
  if (await guard(() => api.post(`/api/password-resets/${x.id}/${path}`, body), a === 'reject' ? 'Rejected' : 'Password updated') !== undefined) { goSec('pending', true); refreshPills(); }
}

/* ------------------------------ officers directory ------------------------------ */
let OFF = [];
RENDER.officers = async (c) => {
  const r = await api.get('/api/users'); OFF = r.items;
  const adm = isAdmin(); const canAdd = !!(CAN_CREATE_UI[me.roleCode] || []).length;
  c.innerHTML = `${roBanner()}<div class="card"><div class="toolbar"><input id="of-q" class="input grow" placeholder="Search name or phone"><select id="of-role" class="input"><option value="">All roles</option>${Object.keys(ROLE_LABELS).filter((k) => k !== 'super_admin').map((k) => `<option value="${k}">${ROLE_LABELS[k]}s</option>`).join('')}</select><button class="btn btn-outline btn-sm" onclick="toXlsx('officers',OFF.map(u=>({Name:u.name,Phone:u.phone,Role:u.role,Designation:u.designation,Status:u.status,Entries:u.activityCount})),'Officers')">Excel</button>${canAdd ? '<button class="btn btn-success btn-sm" onclick="userEdit()"><i class="fa-solid fa-plus"></i> Add user</button>' : ''}</div><div id="of-body"></div></div>`;
  const paint = () => { const q = $('#of-q').value.toLowerCase(), ro = $('#of-role').value; const list = OFF.filter((u) => (!ro || u.roleCode === ro) && (!q || (u.name + u.phone).toLowerCase().includes(q)));
    $('#of-body').innerHTML = table([{ h: 'Name', f: (u) => `<b>${esc(u.name)}</b><br><span class="muted">${esc(u.designation || '')}</span>` }, { h: 'Phone', f: (u) => esc(u.phone) }, { h: 'Role', f: (u) => badge(u.roleLabel || u.role, 'info') }, { h: 'Duty: Zone / Sub-zone / Town', f: (u) => u.role === 'officer' ? (u.zoneText ? esc([u.zoneText, u.subzoneText || 'all sub-zones', u.areaText || 'all towns'].join(' / ')) : '<span class="muted">Overall</span>') : '' }, { h: 'Team', f: (u) => esc(u.team || '') }, { h: 'Status', f: (u) => statusBadge(u.status) }, { h: 'Entries', f: (u) => num(u.activityCount) }, { h: 'Last login', f: (u) => esc(u.lastLoginAt ? ago(u.lastLoginAt) : 'never') }].concat(adm ? [{ h: 'Actions', f: (u) => { const i = OFF.indexOf(u); if (u.id !== me.id && !(CAN_CREATE_UI[me.roleCode] || []).includes(u.roleCode)) return '<span class="muted">—</span>'; return `<button class="btn btn-outline btn-xs" onclick="userEdit(${i})">Edit</button> <button class="btn btn-outline btn-xs" onclick="userReset(${i})">Reset password</button> <button class="btn btn-${u.status === 'active' ? 'warning' : 'success'} btn-xs" onclick="userToggle(${i})">${u.status === 'active' ? 'Deactivate' : 'Activate'}</button> <button class="btn btn-danger btn-xs" onclick="userDelete(${i})">Delete</button>`; } }] : []), list, { empty: 'No users found' }); };
  $('#of-q').oninput = paint; $('#of-role').onchange = paint; paint();
};
function userEdit(i) {
  const u = i === undefined ? null : OFF[i];
  const f = (id, l, v, t) => `<div class="form-row"><label>${l}</label><input id="${id}" class="input" type="${t || 'text'}" value="${esc(v || '')}"></div>`;
  modal(u ? 'Edit ' + u.name : 'Add user', f('u-name', 'Full name', u && u.name) + f('u-phone', 'Phone (11 digits)', u && u.phone, 'tel') + f('u-cnic', 'CNIC (13 digits, optional)', u && u.cnic) + f('u-desig', 'Designation', u && u.designation) + f('u-team', 'Team name (optional)', u && u.team) + f('u-zone', 'Zone (as written in the consumer file)', u && u.zoneText) + f('u-sub', 'Sub-zone', u && u.subzoneText) +
    `<div class="form-row"><label>Role</label><select id="u-role" class="input">${u && u.id === me.id ? `<option value="${u.roleCode}">${ROLE_LABELS[u.roleCode]}</option>` : roleOpts()}</select></div>` +
    (u ? '' : '<div class="form-row"><label>Initial password (leave empty to generate one)</label><input id="u-pass" type="text" class="input" autocomplete="off"></div><p class="muted">The user must change it at first sign-in.</p>') + '<div class="err" id="u-err"></div>',
    [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async (bg) => {
      const b = { name: $('#u-name', bg).value.trim(), phone: $('#u-phone', bg).value.trim(), cnic: $('#u-cnic', bg).value.trim() || undefined, designation: $('#u-desig', bg).value.trim() || undefined, roleCode: $('#u-role', bg).value, team: $('#u-team', bg).value.trim(), zoneText: $('#u-zone', bg).value.trim(), subzoneText: $('#u-sub', bg).value.trim() };
      try { if (u) { await api.patch('/api/users/' + u.id, Object.assign(b, { cnic: $('#u-cnic', bg).value.trim() || null })); toast('Saved', 'success'); } else { if ($('#u-pass', bg).value) b.password = $('#u-pass', bg).value; const r = await api.post('/api/users', b); if (r.generatedPassword) { await showPassword(b.name, r.generatedPassword); } else toast('User created', 'success'); } goSec('officers', true); } catch (e) { $('#u-err', bg).textContent = errMsg(e); return false; }
    } }]);
  if (u) $('#u-role').value = u.roleCode;
}
function showPassword(name, pw) { return new Promise((res) => modal('Temporary password for ' + name, `<p>Give this password to the user. It is shown <b>only now</b> and they must change it at first sign-in.</p><div class="card" style="font-size:1.2rem;font-weight:800;letter-spacing:.05em;text-align:center;user-select:all">${esc(pw)}</div>`, [{ label: 'Done', cls: 'btn-primary', onClick: () => res() }])); }
async function userReset(i) { const u = OFF[i]; if (!(await confirmBox('Generate a new temporary password for ' + u.name + '? Their current sessions will be signed out.', 'Reset', 'btn-warning'))) return; const r = await guard(() => api.patch('/api/users/' + u.id, { resetPassword: true })); if (r && r.generatedPassword) await showPassword(u.name, r.generatedPassword); else if (r) toast('Password reset', 'success'); }
async function userToggle(i) { const u = OFF[i]; const to = u.status === 'active' ? 'disabled' : 'active'; if (to === 'disabled' && !(await confirmBox('Deactivate ' + u.name + '? They are signed out immediately.', 'Deactivate', 'btn-warning'))) return; if (await guard(() => api.patch('/api/users/' + u.id, { status: to }), to === 'active' ? 'Activated' : 'Deactivated') !== undefined) goSec('officers', true); }
async function userDelete(i) { const u = OFF[i]; if (!(await confirmBox('Delete ' + u.name + '? Users with entries cannot be deleted - deactivate them instead.'))) return; if (await guard(() => api.del('/api/users/' + u.id), 'Deleted') !== undefined) goSec('officers', true); }

/* ------------------------------ field activities ------------------------------ */
const AC = { rows: [], forms: [], off: [], zones: [], cursor: null, view: 'data', sel: [], ui: { kpis: { activities: true, billed: true, recovered: true, balance: true } }, canEdit: false, map: null };
RENDER.activities = async (c) => {
  const [f, o, g, ui, adv] = await Promise.all([api.get('/api/form-sections'), api.get('/api/users', { role: 'officer' }), api.get('/api/geo/tree'), api.get('/api/settings/fa_ui').catch(() => ({})), isAdmin() ? api.get('/api/settings/advanced').catch(() => ({})) : Promise.resolve({})]);
  AC.forms = f.items; AC.off = o.items; AC.zones = g.zones || []; AC.sel = [];
  AC.ui = Object.assign({ kpis: { activities: true, billed: true, recovered: true, balance: true } }, (ui && ui.value) || {}); AC.canEdit = isAdmin() && !!(adv && adv.value && adv.value.allowDataEdit);
  c.innerHTML = `${roBanner()}<div class="card"><div class="toolbar">
    <details class="msel" id="ac-forms"><summary id="ac-forms-t">All forms</summary><div class="msel-box">${AC.forms.map((x) => `<label><input type="checkbox" value="${esc(x.key)}"> ${esc(x.name)}</label>`).join('')}</div></details>
    <select id="ac-zone" class="input">${optList(AC.zones, 'id', 'name', 'All zones')}</select><select id="ac-off" class="input">${optList(AC.off, 'id', 'name', 'All officers')}</select>
    <select id="ac-range" class="input">${RANGE_OPTS}</select><input type="date" id="ac-from" class="input" style="display:none"><input type="date" id="ac-to" class="input" style="display:none">
    <button class="btn btn-outline btn-sm" id="ac-go" title="Refresh"><i class="fa-solid fa-rotate"></i> Refresh</button><button class="btn btn-outline btn-sm" onclick="acAction()">Action ▾</button></div>
    <div id="ac-kpis" class="grid" style="margin-bottom:12px"></div>
    <div class="toolbar"><div class="settabs" style="margin:0"><button id="ac-v-data" class="on" onclick="acView('data')">Activity</button><button id="ac-v-map" onclick="acView('map')">Map</button></div>
      <input id="ac-q" class="input grow" placeholder="Search consumer no, officer or any field (updates as you type)"><span class="muted" id="ac-count"></span></div>
    <div class="split-pane"><div><div id="ac-body"></div><div class="pager"><button class="btn btn-outline btn-xs" id="ac-more" style="display:none" onclick="acLoad(true)">Load more</button></div></div><div class="card" id="ac-detail" style="margin:0"><h4 style="margin:0 0 6px">Details</h4><div class="muted">Select an entry to see its details, photos and location.</div></div></div></div>`;
  $('#ac-range').onchange = () => { const cu = $('#ac-range').value === 'custom'; $('#ac-from').style.display = $('#ac-to').style.display = cu ? '' : 'none'; };
  $('#ac-forms').querySelectorAll('input').forEach((i) => i.addEventListener('change', () => { AC.sel = [...$('#ac-forms').querySelectorAll('input:checked')].map((x) => x.value); $('#ac-forms-t').textContent = AC.sel.length ? AC.sel.length + ' form(s)' : 'All forms'; }));
  let tm = null; $('#ac-q').addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => acLoad(false), 300); });
  $('#ac-go').onclick = () => acLoad(false); await acLoad(false);
};
function acParams() { return Object.assign({ section: AC.sel.join(','), zoneId: $('#ac-zone').value, officerId: $('#ac-off').value }, rangeFor($('#ac-range').value, $('#ac-from').value, $('#ac-to').value)); }
async function acKpis() {
  if (!$('#ac-kpis')) return;
  const k = await api.get('/api/activities/kpis', acParams()); if (!$('#ac-kpis')) return;
  const K = AC.ui.kpis; const box = (id, l, v, sub) => (K[id] === false ? '' : `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="muted" style="font-size:.72rem">${sub || ''}</div></div>`);
  $('#ac-kpis').innerHTML = box('activities', 'Activities', num(k.activities)) + box('billed', 'Billed amount', rs(k.billed), num(k.matchedConsumers) + ' consumers matched') + box('recovered', 'Recovered amount', rs(k.recovered)) + box('balance', 'Balance', rs(k.balance));
}
function acView(v) { AC.view = v; $('#ac-v-data').classList.toggle('on', v === 'data'); $('#ac-v-map').classList.toggle('on', v === 'map'); acPaint(); }
async function acLoad(more) {
  if (!more) { AC.rows = []; AC.cursor = null; $('#ac-body').innerHTML = '<div class="loading">Loading...</div>'; acKpis().catch(() => {}); }
  const q = Object.assign(acParams(), { q: $('#ac-q').value.trim(), limit: 100, cursor: more ? AC.cursor : '' });
  try { const r = await api.get('/api/activities', q); AC.rows = AC.rows.concat(r.items); AC.cursor = r.nextCursor; } catch (e) { $('#ac-body').innerHTML = emptyBox('⚠️', 'Could not load entries', errMsg(e)); return; }
  acPaint();
}
function acPaint() {
  if (!$('#ac-body')) return;
  $('#ac-count').textContent = num(AC.rows.length) + ' loaded'; $('#ac-more').style.display = AC.cursor ? '' : 'none';
  if (AC.view === 'map') {
    $('#ac-body').innerHTML = '<div id="ac-map" class="map" style="height:480px"></div>'; AC.map = newMap('ac-map'); const pts = [];
    AC.rows.forEach((a, i) => { if (!a.gps) return; L.circleMarker([a.gps.lat, a.gps.lng], { radius: 8, color: '#fff', weight: 2, fillColor: a.amount > 0 ? '#16A34A' : '#2563EB', fillOpacity: 1 }).addTo(AC.map).on('click', () => acOpen(i)).bindTooltip(esc(a.consumerNo || a.sectionName)); pts.push([a.gps.lat, a.gps.lng]); });
    if (pts.length) AC.map.fitBounds(pts, { padding: [30, 30], maxZoom: 17 }); else $('#ac-map').insertAdjacentHTML('afterbegin', '<div class="muted" style="position:absolute;z-index:500;padding:8px">No entries with a location in this list</div>');
    return;
  }
  $('#ac-body').innerHTML = table([{ h: 'Time', f: (a) => esc(fmt(a.createdAt)) }, { h: 'Form', f: (a) => esc(a.sectionName) }, { h: 'Consumer', f: (a) => esc(a.consumerNo || '') }, { h: 'Officer', f: (a) => esc(a.officerName) }, { h: 'Amount', f: (a) => (a.amount ? num(a.amount) : '') }, { h: 'Status', f: (a) => badge(a.status, 'info') }, { h: 'GPS', f: (a) => (a.gps ? '📍' : '') }], AC.rows, { click: 'acOpen', empty: 'No entries found', emptyText: 'Change the filters or the time range.' });
}
function acAction() {
  const bg = modal('Action', '<p>Download the entries as an Excel file.</p>', [{ label: 'Close' }, { label: 'Download shown (filtered)', cls: 'btn-primary', onClick: () => { acExport(); } }, { label: 'Download all (no filters)', cls: 'btn-outline', onClick: async () => { await acExportAll(); } }]);
  return bg;
}
function acRowOut(a) { return Object.assign({ Time: fmt(a.createdAt), Form: a.sectionName, Consumer: a.consumerNo, Officer: a.officerName, Phone: a.officerPhone, Amount: a.amount, Status: a.status, Lat: a.gps && a.gps.lat, Lng: a.gps && a.gps.lng }, a.values); }
function acExport() { toXlsx('activities', AC.rows.map(acRowOut), 'Activities'); }
async function acExportAll() {
  let rows = []; let cursor = ''; toast('Preparing the download...', 'info');
  for (let i = 0; i < 100; i++) { const r = await guard(() => api.get('/api/activities', { limit: 500, cursor })); if (!r) return; rows = rows.concat(r.items); cursor = r.nextCursor; if (!cursor) break; }
  toXlsx('activities_all', rows.map(acRowOut), 'Activities');
}
function acOpen(i) {
  const a = AC.rows[i]; const photos = (a.files || []); if (!a) return;
  let h = [['Form', a.sectionName], ['Time', fmt(a.createdAt)], ['Entered by', a.officerName + ' (' + a.officerPhone + ')'], ['Consumer', a.consumerFull || a.consumerNo || '-'], ['Zone / Sub-zone / Area', [a.zone, a.subzone, a.area].filter(Boolean).join(' / ') || '-'], ['Gali', a.gali || '-'], ['Amount', a.amount || '-'], ['Status', a.status], ['Source', a.source]].map((r) => `<div class="kv"><b>${r[0]}</b><span>${esc(r[1])}</span></div>`).join('');
  h += Object.keys(a.values).map((k) => { const v = String(a.values[k]); return `<div class="kv"><b>${esc(k)}</b><span>${v.startsWith('data:image') ? '(signature)' : esc(v)}</span></div>`; }).join('');
  if (a.gps) h += `<div class="kv"><b>Lat / Long</b><span>${a.gps.lat.toFixed(6)}, ${a.gps.lng.toFixed(6)} <a href="https://www.google.com/maps?q=${a.gps.lat},${a.gps.lng}" target="_blank" rel="noopener">map</a></span></div>`;
  h += photos.length ? `<div class="kv"><b>Photos</b><span>${photoStrip(photos.map((f) => f.id))}</span></div>` : '';
  /* Edit / delete exist only for the Admin AND only while Settings > Advanced > "Allow editing field data" is ON. */
  if (Number(a.amount) > 0 && a.id) h += `<div class="toolbar" style="margin-top:10px"><button class="btn btn-outline btn-sm" onclick="openReceipt('${esc(a.id)}')">Payment receipt</button></div>`;
  if (AC.canEdit) h += `<div class="toolbar" style="margin-top:10px"><button class="btn btn-primary btn-sm" onclick="acEdit(${i})">Edit / reassign</button><button class="btn btn-danger btn-sm" onclick="acDelete(${i})">Delete</button></div>`;
  $('#ac-detail').innerHTML = '<h4 style="margin:0 0 6px">Details</h4>' + h;
  if (AC.view === 'map' && a.gps && AC.map) AC.map.setView([a.gps.lat, a.gps.lng], Math.max(AC.map.getZoom(), 16));
}
async function acDelete(i) { const a = AC.rows[i]; if (!(await confirmBox('Delete this entry and its photos?'))) return; if (await guard(() => api.del('/api/activities/' + a.id), 'Deleted') !== undefined) acLoad(false); }
function acEdit(i) {
  const a = AC.rows[i];
  const body = `<div class="form-row"><label>Officer (reassign)</label><select id="ae-off" class="input">${optList(AC.off, 'id', 'name')}</select></div><div class="form-row"><label>Status</label><input id="ae-st" class="input" value="${esc(a.status)}"></div><div class="form-row"><label>Reason (kept in the audit history)</label><input id="ae-why" class="input"></div>` + Object.keys(a.values).filter((k) => !String(a.values[k]).startsWith('data:image')).map((k) => `<div class="form-row"><label>${esc(k)}</label><input class="input" data-k="${esc(k)}" value="${esc(a.values[k])}"></div>`).join('') + '<div class="err" id="ae-err"></div>';
  const bg = modal('Edit entry', body, [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async (m) => {
    const values = Object.assign({}, a.values); m.querySelectorAll('[data-k]').forEach((e) => { values[e.dataset.k] = e.value; });
    try { await api.put('/api/activities/' + a.id, { officerId: $('#ae-off', m).value, status: $('#ae-st', m).value, values, reason: $('#ae-why', m).value }); toast('Saved', 'success'); acLoad(false); } catch (e) { $('#ae-err', m).textContent = errMsg(e); return false; }
  } }]);
  $('#ae-off', bg).value = a.officerId;
}

/* ------------------------------ inbox (admin) ------------------------------ */
RENDER.inbox = async (c) => {
  const r = await api.get('/api/messages');
  c.innerHTML = `<div class="two"><div class="card"><h3>Officers</h3><div id="ib-list">${(r.threads || []).length ? r.threads.map((t) => `<div class="list-item" data-id="${esc(t.officerId)}" onclick="ibOpen('${esc(t.officerId)}','${esc(t.name)}')"><b>${esc(t.name)}</b> ${t.unread ? `<span class="pill">${t.unread}</span>` : ''}<div class="muted">${esc(ago(t.lastAt))}</div></div>`).join('') : emptyBox('💬', 'No messages yet', '')}</div></div><div class="card"><h3 id="ib-title">Select an officer</h3><div id="ib-msgs"></div><div id="ib-form" style="display:none"><textarea id="ib-text" class="input" placeholder="Type a reply"></textarea><button class="btn btn-primary btn-sm" style="margin-top:8px" onclick="ibSend()">Send reply</button></div></div></div>`;
};
let ibOff = null;
async function ibOpen(id, name) {
  ibOff = id; $('#ib-title').textContent = name; $('#ib-form').style.display = ''; document.querySelectorAll('#ib-list .list-item').forEach((e) => e.classList.toggle('on', e.dataset.id === id));
  const r = await guard(() => api.get('/api/messages', { officerId: id, limit: 100 })); if (!r) return;
  $('#ib-msgs').innerHTML = r.items.map((m) => `<div style="padding:9px;margin:6px 0;border:1px solid var(--g200);border-radius:10px;background:${m.senderRole === 'admin' ? 'var(--p50)' : '#fff'}"><b>${esc(m.senderName)}</b><div style="white-space:pre-wrap">${esc(m.text)}</div><span class="muted">${esc(fmt(m.createdAt))}</span></div>`).join('') || emptyBox('💬', 'No messages', '');
}
async function ibSend() { const t = $('#ib-text').value.trim(); if (!t || !ibOff) return; if (await guard(() => api.post('/api/messages', { officerId: ibOff, text: t }), 'Sent') !== undefined) { $('#ib-text').value = ''; ibOpen(ibOff, $('#ib-title').textContent); } }

/* ------------------------------ consumer map ------------------------------ */
RENDER.consumermap = async (c) => {
  c.innerHTML = `<div class="card"><div class="toolbar"><input id="cm-q" class="input grow" placeholder="Search a consumer by number, name or address"><button class="btn btn-primary btn-sm" id="cm-go">Search</button><span class="muted" id="cm-info"></span></div><div id="cm-map" class="map"></div></div>`;
  const map = newMap('cm-map'); const layer = L.layerGroup().addTo(map);
  const load = async () => {
    const q = $('#cm-q').value.trim(); let items;
    if (q) { const r = await api.get('/api/consumers', { q, hasLocation: 1, limit: 200 }); items = r.items.map((x) => ({ consumerNo: x.consumerNo, name: x.data[CN.cols.find((k) => /name/i.test(k))] || x.name, address: x.address, lat: x.lat, lng: x.lng })); }
    else { const r = await api.get('/api/consumers/map', { limit: 5000 }); items = r.items; }
    layer.clearLayers(); const pts = [];
    items.forEach((x) => { if (x.lat == null) return; L.marker([x.lat, x.lng]).addTo(layer).bindPopup(`<b>${esc(x.consumerNo)}</b><br>${esc(x.name || '')}<br>${esc(x.address || '')}<br><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}">Directions</a>`); pts.push([x.lat, x.lng]); });
    $('#cm-info').textContent = num(pts.length) + ' on the map'; if (pts.length) map.fitBounds(pts, { padding: [30, 30], maxZoom: 17 });
  };
  $('#cm-go').onclick = () => guard(load); $('#cm-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') guard(load); }); await load();
};

/* ------------------------------ officer tracking (admin + management) ------------------------------ */
const STATE_TXT = { online: ['Online', 'ok'], background: ['Online (app in background)', 'ok'], idle: ['Idle', 'wait'], offline: ['Offline', 'bad'], never: ['No location yet', 'gray'], denied: ['Location permission denied', 'bad'], gps_off: ['GPS unavailable', 'bad'] };
RENDER.livemap = async (c) => {
  c.innerHTML = `${roBanner()}<div class="ro-note" style="background:var(--p50);border-color:var(--p100);color:var(--p600)">Positions come from the Officer App and are sent only while the app is open on the officer's phone. "Last seen" shows the time of the last real position. An officer whose app is closed, offline or without location permission will not update.</div>
  <div class="two"><div class="card"><div class="toolbar"><h3 class="grow">Officers</h3>${isAdmin() ? '<button class="btn btn-outline btn-xs" onclick="trkSettings()">Settings</button>' : ''}</div><div id="trk-list"></div></div><div class="card"><div id="trk-map" class="map"></div><div id="trk-note" class="muted" style="margin-top:8px"></div></div></div>`;
  const map = newMap('trk-map'); const layer = L.layerGroup().addTo(map); let trail = null; let items = [];
  const load = async () => {
    const r = await api.get('/api/track/current'); items = r.items; layer.clearLayers(); const pts = [];
    $('#trk-note').textContent = r.enabled ? `Officers send a position about every ${r.intervalMin} min while the app is open.` : 'Location tracking is switched OFF by Admin.';
    $('#trk-list').innerHTML = items.length ? items.map((o, i) => { const s = STATE_TXT[o.state] || ['?', 'gray']; return `<div class="list-item" onclick="trkFocus(${i})"><span style="float:right">${trkAvatarHtml(o, STATE_COL[o.state] || '#94A3B8', 34)}</span><b>${esc(o.name)}</b> ${badge(s[0], s[1])}<div class="muted">${o.lastSeen ? (o.state === 'background' ? 'App in background since ' + esc(ago(o.backgroundSince)) + ' · last position ' : 'Last seen ') + esc(ago(o.lastSeen)) + (o.stale ? ' (old position)' : '') : 'Never reported a position'}${o.accuracy ? ' · ±' + Math.round(o.accuracy) + ' m' : ''}</div></div>`; }).join('') : emptyBox('👥', 'No active officers', '');
    items.forEach((o) => { if (o.lat == null) return; const col = (o.state === 'online' || o.state === 'background') ? '#16A34A' : o.state === 'idle' ? '#F59E0B' : '#94A3B8'; trkMarker(o, col).addTo(layer).bindPopup(`<b>${esc(o.name)}</b><br>${esc(o.phone)}<br>Last seen ${esc(ago(o.lastSeen))}`); pts.push([o.lat, o.lng]); });
    if (pts.length && !map._fitted) { map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); map._fitted = true; }
  };
  window.trkFocus = async (i) => {
    const o = items[i]; if (trail) { map.removeLayer(trail); trail = null; }
    if (o.lat == null) return toast('This officer has not reported a position yet', 'warning');
    map.setView([o.lat, o.lng], 16); if (!isAdmin()) return; // routes are for the Admin only
    const h = await guard(() => api.get('/api/track/history', { officerId: o.id, from: dayStart(Date.now()) })); if (!h) return;
    if (h.items.length > 1) { trail = L.polyline(h.items.map((p) => [p.lat, p.lng]), { color: '#1A56DB', weight: 3 }).addTo(map); toast(h.items.length + ' points today', 'info'); } else toast('No movement history today', 'info');
  };
  await load(); addTimer(setInterval(() => { if (!document.hidden) guard(load); }, 60000));
};
async function trkSettings() {
  const r = await api.get('/api/settings/tracking'); const v = r.value || {};
  modal('Tracking settings', `<label><input type="checkbox" id="tk-on" ${v.enabled === false ? '' : 'checked'}> Tracking enabled</label><div class="form-row" style="margin-top:10px"><label>Send interval (minutes, 2-60)</label><input id="tk-min" type="number" class="input" min="2" max="60" value="${esc(v.intervalMin || 5)}"></div><div class="form-row"><label>Ignore positions less accurate than (metres)</label><input id="tk-acc" type="number" class="input" min="20" max="5000" value="${esc(v.maxAccuracyM || 500)}"></div><p class="muted">Position history is kept 30 days, then deleted automatically.</p>`, [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async (bg) => { const ok = await guard(() => api.put('/api/settings/tracking', { value: { enabled: $('#tk-on', bg).checked, intervalMin: Number($('#tk-min', bg).value) || 5, maxAccuracyM: Number($('#tk-acc', bg).value) || 500 } }), 'Saved'); if (ok === undefined) return false; goSec('livemap', true); } }]);
}

/* ------------------------------ form builder (admin) ------------------------------ */
const FB = { list: [], sel: null, draft: null };
const FTYPES = ['text', 'textarea', 'number', 'amount', 'phone', 'cnic', 'email', 'date', 'time', 'dropdown', 'radio', 'checkbox', 'photo', 'gps', 'signature', 'gali'];
const BILL_TEMPLATE = [{ label: 'Consumer No', type: 'text', required: true }, { label: 'Gali No', type: 'text' }, { label: 'Property No', type: 'text' }, { label: 'Delivery Status', type: 'dropdown', options: 'Delivered,Not Delivered,House Locked,Refused', required: true }, { label: 'Remarks', type: 'textarea' }, { label: 'House Photo', type: 'photo' }, { label: 'Location', type: 'gps', required: true }];
RENDER.formbuilder = async (c) => {
  const r = await api.get('/api/form-sections'); FB.list = r.items;
  c.innerHTML = `<div class="two"><div class="card"><div class="toolbar"><h3 class="grow">Forms</h3><button class="btn btn-success btn-sm" onclick="fbNew()">+ Add form</button></div><button class="btn btn-outline btn-xs" style="margin-bottom:10px" onclick="fbNew(true)">Bill Delivery template</button><div id="fb-list"></div></div><div class="card" id="fb-editor"><div class="empty"><div class="em">🧱</div><h4>Select a form to edit</h4><p>Officers see only active forms. Consumer No fields must be exactly 5 digits.</p></div></div></div>`;
  fbPaintList();
};
function fbPaintList() {
  $('#fb-list').innerHTML = FB.list.length ? FB.list.map((s, i) => `<div class="list-item ${FB.sel === i ? 'on' : ''}" onclick="fbOpen(${i})"><b>${esc(s.icon || '📄')} ${esc(s.name)}</b> ${s.deleted ? badge('archived', 'bad') : s.isActive ? badge('active', 'ok') : badge('hidden', 'wait')}<div class="muted">${(s.fields || []).length} fields · v${s.version}</div></div>`).join('') : emptyBox('🧱', 'No forms yet', 'Add your first form.');
}
function fbNew(tpl) { FB.sel = null; FB.draft = { id: null, name: tpl ? 'Bill Delivery' : '', icon: tpl ? '📬' : '📄', description: '', color: 'primary', fastEntry: false, checkDuplicates: true, isActive: true, fields: tpl ? JSON.parse(JSON.stringify(BILL_TEMPLATE)) : [{ label: 'Consumer No', type: 'text', required: true }] }; fbPaintList(); fbEditor(); }
function fbOpen(i) { FB.sel = i; FB.draft = JSON.parse(JSON.stringify(FB.list[i])); fbPaintList(); fbEditor(); }
function fbEditor() {
  const d = FB.draft;
  $('#fb-editor').innerHTML = `<h3>${d.id ? 'Edit form' : 'New form'}</h3><div class="grid" style="margin:10px 0"><div class="form-row"><label>Name</label><input id="fb-name" class="input" value="${esc(d.name)}"></div><div class="form-row"><label>Icon (emoji)</label><input id="fb-icon" class="input" value="${esc(d.icon)}" maxlength="4"></div><div class="form-row"><label>Colour</label><select id="fb-color" class="input">${['primary', 'success', 'warning', 'danger', 'info'].map((x) => `<option ${d.color === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
  <div class="form-row"><label>Description</label><input id="fb-desc" class="input" value="${esc(d.description || '')}"></div>
  <div class="form-row"><label>Money link (which Field Activity boxes this form feeds)</label><select id="fb-money" class="input"><option value="none" ${d.moneyLink === 'none' || !d.moneyLink ? 'selected' : ''}>None (counts only - survey / visit)</option><option value="delivery" ${d.moneyLink === 'delivery' ? 'selected' : ''}>Bill delivery (Billed, Recovered, Balance)</option><option value="recovery" ${d.moneyLink === 'recovery' ? 'selected' : ''}>Bill recovery (Recovered)</option></select></div>
  <div class="form-row"><label>Counts in the Officers report as</label><select id="fb-kind" class="input">${[['auto', 'Automatic (from the form name)'], ['visit', 'Property visit'], ['cut', 'Connection cut'], ['other', 'Other']].map((o) => `<option value="${o[0]}" ${(d.reportKind || 'auto') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
  <div class="toolbar"><label><input type="checkbox" id="fb-fast" ${d.fastEntry ? 'checked' : ''}> Fast entry (Save & Close)</label><label><input type="checkbox" id="fb-dup" ${d.checkDuplicates ? 'checked' : ''}> Block duplicate consumer numbers</label><label><input type="checkbox" id="fb-act" ${d.isActive ? 'checked' : ''}> Visible to officers</label></div>
  <h3 style="margin-top:10px">Fields</h3><div id="fb-fields"></div><button class="btn btn-outline btn-sm" onclick="fbAddField()">+ Add field</button> <button class="btn btn-outline btn-sm" onclick="fbAddGali()">+ Add Gali field</button>
  <div class="err" id="fb-err"></div><div class="toolbar" style="margin-top:14px"><button class="btn btn-primary" onclick="fbSave()">Save form</button>${d.id ? `<button class="btn btn-warning btn-sm" onclick="fbArchive(${d.deleted ? 'false' : 'true'})">${d.deleted ? 'Restore' : 'Archive'}</button><button class="btn btn-danger btn-sm" onclick="fbPurge()">Delete permanently</button>` : ''}</div>`;
  fbFields();
}
function fbFields() {
  $('#fb-fields').innerHTML = FB.draft.fields.map((f, i) => `<div class="fld"><div class="toolbar" style="margin:0 0 6px"><input class="input grow" placeholder="Label" value="${esc(f.label)}" oninput="FB.draft.fields[${i}].label=this.value"><select class="input" onchange="FB.draft.fields[${i}].type=this.value;fbFields()">${FTYPES.map((t) => `<option value="${t}" ${f.type === t ? 'selected' : ''}>${t === 'gali' ? 'gali (list + add new)' : t}</option>`).join('')}</select><label><input type="checkbox" ${f.required ? 'checked' : ''} onchange="FB.draft.fields[${i}].required=this.checked"> required</label><label><input type="checkbox" ${f.remember ? 'checked' : ''} onchange="FB.draft.fields[${i}].remember=this.checked"> remember</label><button class="btn btn-outline btn-xs" ${i ? '' : 'disabled'} onclick="fbMove(${i},-1)">↑</button><button class="btn btn-outline btn-xs" ${i < FB.draft.fields.length - 1 ? '' : 'disabled'} onclick="fbMove(${i},1)">↓</button><button class="btn btn-danger btn-xs" onclick="FB.draft.fields.splice(${i},1);fbFields()">✕</button></div>
    ${['dropdown', 'radio', 'checkbox'].includes(f.type) ? `<input class="input" placeholder="Options, comma separated" value="${esc(f.options || '')}" oninput="FB.draft.fields[${i}].options=this.value">` : ''}
    ${['text', 'number', 'phone', 'cnic'].includes(f.type) ? `<div class="toolbar" style="margin-top:6px"><input class="input" style="max-width:150px" placeholder="${/consumer\s*(no\b|no\.|number|#|id)/i.test(f.label || '') ? 'Prefix added automatically (e.g. 20990)' : 'Starts with (e.g. 20990)'}" value="${esc(f.prefix || '')}" oninput="FB.draft.fields[${i}].prefix=this.value"><input class="input" type="number" min="0" max="40" style="max-width:190px" placeholder="${/consumer\s*(no\b|no\.|number|#|id)/i.test(f.label || '') ? 'Digits the officer types (exactly, e.g. 5)' : 'More characters after it'}" value="${esc(f.extraLen || '')}" oninput="FB.draft.fields[${i}].extraLen=this.value">${f.type === 'cnic' ? `<input class="input" style="max-width:130px" placeholder="Groups 5-7-1" value="${esc(f.groups || '')}" oninput="FB.draft.fields[${i}].groups=this.value"><select class="input" style="max-width:130px" onchange="FB.draft.fields[${i}].sep=this.value"><option value="">No separator</option>${['-', '/', '.', ' '].map((x) => `<option value="${x}" ${f.sep === x ? 'selected' : ''}>${x === ' ' ? 'space' : x}</option>`).join('')}</select>` : ''}</div>` : ''}
    <input class="input" style="margin-top:6px" placeholder="Required only when... e.g. Delivery Status=Delivered (optional)" value="${esc(f.requiredWhen || '')}" oninput="FB.draft.fields[${i}].requiredWhen=this.value"></div>`).join('') || '<p class="muted">No fields yet.</p>';
}
function fbAddGali() { if (FB.draft.fields.some((f) => f.type === 'gali')) return toast('This form already has a Gali field. Tick required / optional on it.', 'warning'); FB.draft.fields.unshift({ label: 'Gali', type: 'gali', required: true }); fbFields(); }
function fbAddField() { FB.draft.fields.push({ label: '', type: 'text' }); fbFields(); }
function fbMove(i, d) { const a = FB.draft.fields; [a[i], a[i + d]] = [a[i + d], a[i]]; fbFields(); }
async function fbSave() {
  const d = FB.draft; const body = { name: $('#fb-name').value.trim(), icon: $('#fb-icon').value.trim() || '📄', color: $('#fb-color').value, moneyLink: $('#fb-money').value, reportKind: $('#fb-kind') ? $('#fb-kind').value : undefined, description: $('#fb-desc').value.trim(), fastEntry: $('#fb-fast').checked, checkDuplicates: $('#fb-dup').checked, isActive: $('#fb-act').checked, fields: d.fields.filter((f) => String(f.label).trim()) };
  try { if (d.id) { body.version = d.version; await api.put('/api/form-sections/' + d.id, body); } else await api.post('/api/form-sections', body); toast('Form saved', 'success'); FB.sel = null; goSec('formbuilder', true); } catch (e) { $('#fb-err').textContent = errMsg(e); }
}
async function fbArchive(on) { const d = FB.draft; if (await guard(() => api.put('/api/form-sections/' + d.id, { deleted: on, version: d.version }), on ? 'Archived' : 'Restored') !== undefined) goSec('formbuilder', true); }
async function fbPurge() { const d = FB.draft; if (!(await confirmBox('Delete "' + d.name + '" permanently? Only possible when it has no entries.'))) return; if (await guard(() => api.del('/api/form-sections/' + d.id, { purge: 1 }), 'Deleted') !== undefined) goSec('formbuilder', true); }

/* ------------------------------ delivery sequence ------------------------------ */
const DL = { rows: [] };
RENDER.delivery = async (c) => {
  const f = await api.get('/api/form-sections'); const forms = f.items.filter((x) => !x.deleted);
  c.innerHTML = `${roBanner()}<div class="card"><p class="muted">Pick a form and its fields, choose dates and load. <b>Sequence</b> = the order the officers really delivered in, per gali. Works with any form (see "Bill Delivery template" in Form Builder).</p>
  <div class="toolbar" style="margin-top:10px"><select id="dl-sec" class="input">${optList(forms, 'key', 'name', 'Select form')}</select><select id="dl-gali" class="input"></select><select id="dl-con" class="input"></select><select id="dl-st" class="input"></select><select id="dl-range" class="input">${RANGE_OPTS}</select><input type="date" id="dl-from" class="input" style="display:none"><input type="date" id="dl-to" class="input" style="display:none"><button class="btn btn-primary btn-sm" id="dl-go">Load</button><button class="btn btn-outline btn-sm" onclick="dlExport()">Excel</button></div>
  <div id="dl-sum" class="muted"></div><div id="dl-body"></div></div><div class="card"><h3>Delivery map</h3><div id="dl-map" class="map"></div></div>`;
  const fm = {}; forms.forEach((x) => { fm[x.key] = x; });
  $('#dl-sec').onchange = () => { const s = fm[$('#dl-sec').value]; const fl = s ? s.fields : []; const pick = (id, re, none) => { const el = $(id); el.innerHTML = `<option value="">${none}</option>` + fl.map((x) => `<option ${re.test(x.label) ? 'selected' : ''}>${esc(x.label)}</option>`).join(''); }; pick('#dl-gali', /gali|street/i, 'Gali field: none'); pick('#dl-con', /consumer/i, 'Consumer field'); pick('#dl-st', /status/i, 'Status field: none'); };
  $('#dl-range').onchange = () => { const cu = $('#dl-range').value === 'custom'; $('#dl-from').style.display = $('#dl-to').style.display = cu ? '' : 'none'; };
  const map = newMap('dl-map'); const layer = L.layerGroup().addTo(map);
  $('#dl-go').onclick = () => guard(async () => {
    const sec = $('#dl-sec').value; if (!sec) return toast('Select a form first', 'warning');
    let rows = [], cursor = ''; const rg = rangeFor($('#dl-range').value, $('#dl-from').value, $('#dl-to').value);
    for (let i = 0; i < 20; i++) { const r = await api.get('/api/activities', Object.assign({ section: sec, limit: 500, cursor }, rg)); rows = rows.concat(r.items); cursor = r.nextCursor; if (!cursor) break; }
    rows.sort((a, b) => a.createdAt - b.createdAt);
    const gf = $('#dl-gali').value, cf = $('#dl-con').value, sf = $('#dl-st').value; const seq = {};
    DL.rows = rows.map((a) => { const g = gf ? String(a.values[gf] || '-') : '-'; seq[g] = (seq[g] || 0) + 1; return { Gali: g, Seq: seq[g], Consumer: cf ? a.values[cf] : a.consumerNo, Status: sf ? a.values[sf] : '', Officer: a.officerName, Time: fmt(a.createdAt), lat: a.gps && a.gps.lat, lng: a.gps && a.gps.lng }; });
    DL.rows.sort((a, b) => String(a.Gali).localeCompare(String(b.Gali), undefined, { numeric: true }) || a.Seq - b.Seq);
    $('#dl-sum').textContent = `${num(DL.rows.length)} entries in ${Object.keys(seq).length} gali(s)`;
    $('#dl-body').innerHTML = table([{ h: 'Gali', f: (r) => esc(r.Gali) }, { h: 'Seq', f: (r) => r.Seq }, { h: 'Consumer', f: (r) => esc(r.Consumer) }, { h: 'Status', f: (r) => esc(r.Status) }, { h: 'Officer', f: (r) => esc(r.Officer) }, { h: 'Time', f: (r) => esc(r.Time) }], DL.rows.slice(0, 1000), { empty: 'No entries for this selection' });
    layer.clearLayers(); const byG = {}; DL.rows.forEach((r) => { if (r.lat != null) (byG[r.Gali] = byG[r.Gali] || []).push(r); });
    const pal = ['#1A56DB', '#16A34A', '#F59E0B', '#EF4444', '#8B5CF6', '#0EA5E9', '#EC4899']; const all = []; let ci = 0;
    Object.keys(byG).forEach((g) => { const col = pal[ci++ % pal.length]; const pts = byG[g].map((r) => [r.lat, r.lng]); L.polyline(pts, { color: col, weight: 2 }).addTo(layer); byG[g].forEach((r) => { L.circleMarker([r.lat, r.lng], { radius: 6, color: '#fff', weight: 1, fillColor: col, fillOpacity: 1 }).addTo(layer).bindPopup(`Gali ${esc(g)} #${r.Seq}<br>${esc(r.Consumer)}`); all.push([r.lat, r.lng]); }); });
    if (all.length) map.fitBounds(all, { padding: [30, 30], maxZoom: 17 });
  });
};
function dlExport() { toXlsx('delivery_sequence', DL.rows.map((r) => ({ Gali: r.Gali, Sequence: r.Seq, Consumer: r.Consumer, Status: r.Status, Officer: r.Officer, Time: r.Time, Lat: r.lat, Lng: r.lng })), 'Delivery'); }

/* ------------------------------ targets ------------------------------ */
RENDER.targets = async (c) => {
  const [t, o, f] = await Promise.all([api.get('/api/targets', { from: 1 }), api.get('/api/users', { role: 'officer' }), api.get('/api/form-sections')]);
  const forms = f.items.filter((x) => !x.deleted);
  c.innerHTML = `${roBanner()}${isAdmin() ? `<div class="card"><h3>🎯 Set a target</h3><div class="toolbar" style="margin-top:8px"><select id="tg-off" class="input">${optList(o.items.filter((u) => u.status === 'active'), 'id', 'name', 'Officer')}</select><select id="tg-sec" class="input">${optList(forms, 'key', 'name', 'Form')}</select><input id="tg-n" type="number" min="1" class="input" placeholder="Target count" style="width:130px"><input id="tg-area" class="input" placeholder="Area (optional)"><button class="btn btn-primary btn-sm" id="tg-save">Save target</button></div></div>` : ''}
  <div class="card"><h3>Targets & progress (all time)</h3><div id="tg-list">${table([{ h: 'Officer', f: (x) => esc(x.officerName) }, { h: 'Form', f: (x) => esc(x.sectionName) }, { h: 'Area', f: (x) => esc(x.area || '') }, { h: 'Target', f: (x) => num(x.target) }, { h: 'Done', f: (x) => num(x.achieved) }, { h: 'Progress', f: (x) => { const p = Math.min(100, Math.round(x.achieved / x.target * 100)); return `<div class="prog" style="width:120px"><div style="width:${p}%"></div></div> ${p}%`; } }].concat(isAdmin() ? [{ h: '', f: (x) => `<button class="btn btn-danger btn-xs" onclick="tgDel('${esc(x.id)}')">Remove</button>` }] : []), t.items, { empty: 'No targets yet' })}</div></div>`;
  if (isAdmin()) $('#tg-save').onclick = async () => { if (await guard(() => api.put('/api/targets', { officerId: $('#tg-off').value, sectionKey: $('#tg-sec').value, target: Number($('#tg-n').value), area: $('#tg-area').value.trim() }), 'Target saved') !== undefined) goSec('targets', true); };
};
async function tgDel(id) { if (!(await confirmBox('Remove this target?'))) return; if (await guard(() => api.del('/api/targets/' + id), 'Removed') !== undefined) goSec('targets', true); }

/* ------------------------------ zones, areas, streets ------------------------------ */
RENDER.zones = async (c) => {
  const [t, st] = await Promise.all([api.get('/api/geo/tree'), api.get('/api/streets', { limit: 500 })]);
  const adm = isAdmin();
  const subs = (zid) => t.subzones.filter((s) => s.zoneId === zid);
  c.innerHTML = `${roBanner()}<div class="card"><div class="toolbar"><h3 class="grow">Zones, subzones & areas</h3>${adm ? '<button class="btn btn-success btn-sm" onclick="geoZone()">+ Zone</button>' : ''}</div>${t.zones.length ? t.zones.map((z) => `<div class="fld"><div class="toolbar" style="margin:0"><b class="grow">🗺️ ${esc(z.name)}</b><span class="muted">${z.boundary ? 'boundary set' : 'no boundary'}</span>${adm ? `<button class="btn btn-outline btn-xs" onclick="geoZone('${esc(z.id)}')">Edit</button><button class="btn btn-outline btn-xs" onclick="geoAdd('subzone','${esc(z.id)}')">+ Subzone</button><button class="btn btn-danger btn-xs" onclick="geoDel('zones','${esc(z.id)}')">Delete</button>` : ''}</div>${subs(z.id).map((s) => `<div style="margin:8px 0 0 16px"><b>${esc(s.name)}</b> ${adm ? `<button class="btn btn-outline btn-xs" onclick="geoAdd('area','${esc(s.id)}')">+ Area</button> <button class="btn btn-outline btn-xs" onclick="geoRename('subzones','${esc(s.id)}','${esc(s.name)}')">Rename</button> <button class="btn btn-danger btn-xs" onclick="geoDel('subzones','${esc(s.id)}')">Delete</button>` : ''}<div class="muted" style="margin-left:12px">${t.areas.filter((a) => a.subzoneId === s.id).map((a) => `${esc(a.name)}${adm ? ` <a href="#" onclick="geoDel('areas','${esc(a.id)}');return false">✕</a>` : ''}`).join(' · ') || 'no areas'}</div></div>`).join('')}</div>`).join('') : emptyBox('🗺️', 'No zones yet', adm ? 'Add a zone with its boundary polygon.' : '')}</div>
  <div class="card"><div class="toolbar"><h3 class="grow">Gali (street) numbers</h3><button class="btn btn-success btn-sm" onclick="geoStreet()">+ Gali</button></div>${table([{ h: 'Gali No', f: (s) => `<b>${esc(s.streetNo)}</b>` }, { h: 'Name', f: (s) => esc(s.streetName) }, { h: 'Subzone', f: (s) => esc((t.subzones.find((x) => x.id === s.subzoneId) || {}).name || '') }, { h: '', f: (s) => `<button class="btn btn-outline btn-xs" onclick="geoStreetEdit('${esc(s.id)}','${esc(s.streetNo)}','${esc(s.streetName)}')">Edit</button>${adm ? ` <button class="btn btn-danger btn-xs" onclick="geoDel('streets','${esc(s.id)}')">Delete</button>` : ''}` }], st.items, { empty: 'No gali numbers yet' })}</div>`;
  ZN.t = t;
};
const ZN = { t: null };
async function geoDel(kind, id) { if (!(await confirmBox('Delete this item?'))) return; if (await guard(() => api.del(`/api/${kind}/${id}`), 'Deleted') !== undefined) goSec('zones', true); }
function geoZone(id) {
  const z = id ? ZN.t.zones.find((x) => x.id === id) : null;
  modal(z ? 'Edit zone' : 'Add zone', `<div class="form-row"><label>Name</label><input id="gz-n" class="input" value="${esc(z ? z.name : '')}"></div><div class="form-row"><label>Boundary polygon (JSON list of [lat,lng] points, at least 3)</label><textarea id="gz-b" class="input" placeholder="[[31.1,74.4],[31.1,74.5],[31.2,74.5]]">${esc(z && z.boundary ? JSON.stringify(z.boundary) : '')}</textarea></div><div class="err" id="gz-e"></div>`, [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async (bg) => { let b; try { b = JSON.parse($('#gz-b', bg).value || 'null'); } catch (_) { $('#gz-e', bg).textContent = 'Boundary is not valid JSON'; return false; } try { const body = { name: $('#gz-n', bg).value.trim(), boundary: b }; if (z) await api.put('/api/zones/' + z.id, body); else await api.post('/api/zones', body); toast('Saved', 'success'); goSec('zones', true); } catch (e) { $('#gz-e', bg).textContent = errMsg(e); return false; } } }]);
}
function geoAdd(kind, parent) { modal(kind === 'area' ? 'Add area' : 'Add subzone', '<div class="form-row"><label>Name</label><input id="ga-n" class="input"></div><div class="err" id="ga-e"></div>', [{ label: 'Cancel' }, { label: 'Add', cls: 'btn-primary', onClick: async (bg) => { try { await api.post(kind === 'area' ? '/api/areas' : '/api/subzones', kind === 'area' ? { subzoneId: parent, name: $('#ga-n', bg).value.trim() } : { zoneId: parent, name: $('#ga-n', bg).value.trim() }); toast('Added', 'success'); goSec('zones', true); } catch (e) { $('#ga-e', bg).textContent = errMsg(e); return false; } } }]); }
function geoRename(kind, id, name) { modal('Rename', `<div class="form-row"><input id="gr-n" class="input" value="${esc(name)}"></div><div class="err" id="gr-e"></div>`, [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async (bg) => { try { await api.put(`/api/${kind}/${id}`, { name: $('#gr-n', bg).value.trim() }); goSec('zones', true); } catch (e) { $('#gr-e', bg).textContent = errMsg(e); return false; } } }]); }
function geoStreet() { const subs = ZN.t.subzones; if (!subs.length) return toast('Add a subzone first', 'warning'); modal('Add gali', `<div class="form-row"><label>Subzone</label><select id="gs-sub" class="input">${optList(subs, 'id', 'name')}</select></div><div class="form-row"><label>Gali No</label><input id="gs-no" class="input"></div><div class="form-row"><label>Gali name</label><input id="gs-name" class="input"></div><div class="err" id="gs-e"></div>`, [{ label: 'Cancel' }, { label: 'Add', cls: 'btn-primary', onClick: async (bg) => { try { await api.post('/api/streets', { subzoneId: $('#gs-sub', bg).value, streetNo: $('#gs-no', bg).value.trim(), streetName: $('#gs-name', bg).value.trim() }); goSec('zones', true); } catch (e) { $('#gs-e', bg).textContent = errMsg(e); return false; } } }]); }
function geoStreetEdit(id, no, name) { modal('Edit gali', `<div class="form-row"><label>Gali No</label><input id="gs-no" class="input" value="${esc(no)}"></div><div class="form-row"><label>Gali name</label><input id="gs-name" class="input" value="${esc(name)}"></div><div class="err" id="gs-e"></div>`, [{ label: 'Cancel' }, { label: 'Save', cls: 'btn-primary', onClick: async (bg) => { try { await api.put('/api/streets/' + id, { streetNo: $('#gs-no', bg).value.trim(), streetName: $('#gs-name', bg).value.trim() }); goSec('zones', true); } catch (e) { $('#gs-e', bg).textContent = errMsg(e); return false; } } }]); }


/* ------------------------------ bulk upload (chunked, resumable, idempotent) ------------------------------ */
function hash53(str) { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); }
async function readSheet(file) {
  if (typeof XLSX === 'undefined') throw new Error('Excel library could not load. Check your internet and reload the page.');
  const buf = await file.arrayBuffer(); const wb = XLSX.read(buf, { type: 'array', cellDates: false });
  const ws = wb.Sheets[wb.SheetNames[0]]; return XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });
}
const UP = { rows: [], file: null, failures: [] };
RENDER.uploads = async (c) => {
  c.innerHTML = `<div class="card"><h3>☁️ Consumers: Excel / CSV import</h3><p class="muted">The file is sent in chunks of 500 rows. If your connection drops, choose the same file again and click Start: finished chunks are skipped and nothing is duplicated. A consumer number that already exists is not changed; the row is held in the Duplicates Inbox.</p>
  <div class="toolbar" style="margin-top:10px"><input type="file" id="up-file" accept=".xlsx,.xls,.csv" class="input"><select id="up-mode" class="input"><option value="update">Update existing + add new (nothing removed)</option><option value="add">Add new consumers only (keep existing as they are)</option><option value="replace">Replace everything with this file (others removed)</option></select><button class="btn btn-primary btn-sm" id="up-go" disabled>Start upload</button></div>
  <div id="up-map" class="toolbar" style="display:none;margin-top:8px"></div>
  <div id="up-info" class="muted"></div><div id="up-prog" style="display:none;margin-top:8px"><div class="prog"><div id="up-pf"></div></div><div class="muted" id="up-pt"></div></div><div id="up-res"></div></div>
  <div class="card"><h3>💰 Collection update (billed / paid / balance)</h3><p class="muted"><b>Bank payment history</b> (recommended): the Excel from the bank with <b>ConsumerNo</b> and <b>AmountRecieved</b> (TransactionId, PaymentDate, Period are used when present). Each bank transaction is counted once, so uploading the same or an overlapping file again never doubles the recovery. The consumer's Paid goes up and Balance goes down. Or use the Bill Collection Report instead. Columns: <b>CONSUMER_NO</b>, <b>BILL_AMOUNT</b>, <b>PAID_AMOUNT</b>, <b>BALANCE</b> (optional: PERIOD_NAME, CATEGORY, COMM_CATEGORY). Matching consumers are updated; running it again with a newer file simply overwrites the figures. Consumer details (zone, area, location...) are not touched.</p>
  <div class="toolbar"><input type="file" id="co-file" accept=".xlsx,.xls,.csv" class="input"><select id="co-mode" class="input"><option value="bank">Bank payment history (ConsumerNo + AmountRecieved)</option><option value="all">Update billed, paid and balance</option><option value="paid_only">Update paid and balance only (keep billed)</option></select><label class="muted"><input type="checkbox" id="co-new"> Also add consumers that are not in the system yet</label><button class="btn btn-primary btn-sm" id="co-go" disabled>Start update</button></div>
  <div id="co-info" class="muted"></div><div id="co-prog" style="display:none;margin-top:8px"><div class="prog"><div id="co-pf"></div></div><div class="muted" id="co-pt"></div></div><div id="co-res"></div></div>
  <div class="card"><h3>📋 Field entries import (Excel / CSV)</h3><p class="muted">Columns: <b>Form</b> (form name), <b>Officer Phone</b>, <b>Consumer No</b>, optional <b>Date</b> / <b>Time</b> (the entry keeps this original time, officer and location), <b>Amount</b>, <b>Status</b>, <b>Latitude</b>, <b>Longitude</b>; every other column is stored as a form field with the same name. Imported entries obey the same duplicate rules; repeated chunks are ignored.</p>
  <div class="toolbar"><input type="file" id="ai-file" accept=".xlsx,.xls,.csv" class="input"><button class="btn btn-primary btn-sm" id="ai-go" disabled>Start import</button></div><div id="ai-info" class="muted"></div><div id="ai-prog" style="display:none;margin-top:8px"><div class="prog"><div id="ai-pf"></div></div><div class="muted" id="ai-pt"></div></div><div id="ai-res"></div></div>`;
  $('#up-file').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; $('#up-info').textContent = 'Reading file...'; try { UP.rows = await readSheet(f); UP.file = f; $('#up-info').textContent = `${num(UP.rows.length)} rows found. Columns: ${Object.keys(UP.rows[0] || {}).slice(0, 12).join(', ')}`; upMapUI(Object.keys(UP.rows[0] || {})); $('#up-go').disabled = !UP.rows.length; } catch (err) { $('#up-info').textContent = errMsg(err); } };
  $('#up-go').onclick = startConsumerUpload;
  $('#co-file').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; $('#co-info').textContent = 'Reading file...'; try { CO.rows = await readSheet(f); CO.file = f; $('#co-info').textContent = `${num(CO.rows.length)} rows found. Columns: ${Object.keys(CO.rows[0] || {}).slice(0, 12).join(', ')}`; $('#co-go').disabled = !CO.rows.length; } catch (err) { $('#co-info').textContent = errMsg(err); } };
  $('#co-go').onclick = startCollection;
  $('#ai-file').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { ACTIMP.rows = await readSheet(f); ACTIMP.file = f; $('#ai-info').textContent = `${num(ACTIMP.rows.length)} rows found.`; $('#ai-go').disabled = !ACTIMP.rows.length; } catch (err) { $('#ai-info').textContent = errMsg(err); } };
  $('#ai-go').onclick = startActivityImport;
};
const ACTIMP = { rows: [], file: null };
const CO = { rows: [], file: null };
const UP_MAP = [['zone', 'Zone'], ['subzone', 'Sub-zone'], ['area', 'Area'], ['ctype', 'Consumer type'], ['category', 'Category'], ['subcategory', 'Sub-category'], ['billed', 'Bill amount'], ['paid', 'Paid amount'], ['balance', 'Balance']];
/* Tell the system which Excel column means Zone / Sub-zone / Area ... (default: detected by the column name). */
function upMapUI(cols) {
  const el = $('#up-map'); el.style.display = '';
  el.innerHTML = '<span class="muted">Column meaning:</span>' + UP_MAP.map(([k, l]) => `<label class="muted">${l} <select class="input up-m" data-k="${k}"><option value="">(auto)</option>${cols.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>`).join('');
}
function upColumnMap() { const m = {}; document.querySelectorAll('.up-m').forEach((s) => { if (s.value) m[s.dataset.k] = s.value; }); return m; }
async function startBankPayments() {
  const keys = Object.keys(CO.rows[0] || {}); const find = (re) => keys.find((k) => re.test(k));
  const kNo = find(/consumer/i); const kAmt = find(/amount|received|recieved|paid/i); const kTx = find(/transaction|tx|ref/i); const kDate = find(/payment.?date|paid.?date|^date/i) || find(/date/i); const kPer = find(/period/i);
  if (!kNo || !kAmt) { $('#co-res').innerHTML = '<div class="err">The file needs a ConsumerNo column and an AmountRecieved column.</div>'; return; }
  const all = CO.rows.map((r) => ({ consumerNo: r[kNo], amount: r[kAmt], txId: kTx ? r[kTx] : '', paidAt: kDate ? r[kDate] : '', period: kPer ? r[kPer] : '' })); const CH = 250; const total = Math.ceil(all.length / CH);
  $('#co-go').disabled = true; $('#co-res').innerHTML = ''; $('#co-prog').style.display = '';
  const fails = []; let added = 0, dup = 0, matched = 0, nf = 0; const sample = [];
  try {
    await api.post('/api/periods/check-file', { periods: [...new Set(all.map((x) => String(x.period || '').trim()).filter(Boolean))], what: 'bank payment file' });
    for (let i = 0; i < total; i++) {
      $('#co-pt').textContent = `Part ${i + 1} of ${total}`; $('#co-pf').style.width = Math.round(i / total * 100) + '%';
      const r = await api.post('/api/consumers/payments', { rows: all.slice(i * CH, (i + 1) * CH), startRow: i * CH + 2, last: i === total - 1, note: `Bank payment history: ${CO.file ? CO.file.name : ''}` }, { retry: true });
      added += r.added; dup += r.duplicates; matched += r.matched; nf += r.notFound; (r.failures || []).forEach((f) => fails.push(f)); (r.unmatchedSample || []).forEach((x) => { if (sample.length < 20) sample.push(x); });
    }
    $('#co-pf').style.width = '100%'; $('#co-pt').textContent = 'Done.';
    $('#co-res').innerHTML = `<div class="card" style="margin-top:10px"><b>Bank payment history uploaded.</b> New payments: ${num(added)} · Already counted before: ${num(dup)} · Consumers updated: ${num(matched)} · Not in the consumer file: ${num(nf)} · Failed rows: ${num(fails.length)}${sample.length ? `<div class="muted">Not found e.g. ${esc(sample.slice(0, 5).join(', '))}. Upload the consumer file first, then this bank file again.</div>` : ''}</div>`;
    failReport($('#co-res').appendChild(document.createElement('div')), fails, 'bank_payments');
  } catch (e) { $('#co-pt').textContent = ''; $('#co-res').innerHTML = `<div class="err">Upload stopped: ${esc(errMsg(e))}${/mismatch|no period/i.test(errMsg(e)) ? '' : '. It is safe to choose the file again and start again.'}</div>`; }
  finally { $('#co-go').disabled = false; }
}
async function startCollection() {
  if ($('#co-mode').value === 'bank') return startBankPayments();
  const create = $('#co-new').checked; const mode = $('#co-mode').value; const rows = CO.rows; const CH = 500; const total = Math.ceil(rows.length / CH);
  $('#co-go').disabled = true; $('#co-res').innerHTML = ''; $('#co-prog').style.display = '';
  const fails = []; let matched = 0, nf = 0; const sample = [];
  try {
    { const kp = Object.keys(rows[0] || {}).find((k) => /period/i.test(k)); if (kp) await api.post('/api/periods/check-file', { periods: [...new Set(rows.map((x) => String(x[kp] || '').trim()).filter(Boolean))], what: 'bill collection file' }); }
    for (let i = 0; i < total; i++) {
      $('#co-pt').textContent = `Part ${i + 1} of ${total}`; $('#co-pf').style.width = Math.round(i / total * 100) + '%';
      const r = await api.post('/api/consumers/money', { rows: rows.slice(i * CH, (i + 1) * CH), createMissing: create, mode, startRow: i * CH + 2, last: i === total - 1, note: `Collection update: ${CO.file ? CO.file.name : ''}` }, { retry: true });
      matched += r.matched; nf += r.notFound; (r.failures || []).forEach((f) => fails.push(f)); (r.unmatchedSample || []).forEach((x) => { if (sample.length < 20) sample.push(x); });
    }
    $('#co-pf').style.width = '100%'; $('#co-pt').textContent = 'Done.';
    $('#co-res').innerHTML = `<div class="card" style="margin-top:10px"><b>Collection update finished.</b> Updated: ${num(matched)} · Not in the system: ${num(nf)}${nf && !create ? ' (tick "Also add consumers..." to add them)' : ''} · Failed rows: ${num(fails.length)}${sample.length ? `<div class="muted">e.g. ${esc(sample.slice(0, 5).join(', '))}</div>` : ''}</div>`;
    failReport($('#co-res').appendChild(document.createElement('div')), fails, 'collection');
  } catch (e) { $('#co-pt').textContent = ''; $('#co-res').innerHTML = `<div class="err">Update stopped: ${esc(errMsg(e))}. It is safe to choose the file again and start again.</div>`; }
  finally { $('#co-go').disabled = false; }
}
function failReport(el, fails, name) {
  if (!fails.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="err">${fails.length} row(s) failed. <a href="#" id="${name}-dl">Download the failure list</a></div>`; $('#' + name + '-dl').onclick = (e) => { e.preventDefault(); toXlsx(name + '_failures', fails.map((f) => ({ Row: f.row, Error: f.error })), 'Failures'); };
}
async function chunked({ prefix, path, rows, extra, progEl, textEl, fillEl, status }) {
  const CH = 250; const total = Math.ceil(rows.length / CH);
  const bid = prefix + '-' + hash53(JSON.stringify([UP.file ? UP.file.name : '', rows.length, JSON.stringify(rows[0]), JSON.stringify(rows[rows.length - 1]), JSON.stringify(extra)]));
  let done = new Set(); if (status) { try { const s = await api.get(status(bid)); done = new Set(s.doneChunks || []); } catch (e) { if (e.status !== 404) throw e; } }
  const fails = []; let ins = 0, dup = 0, bad = 0;
  progEl.style.display = '';
  for (let i = 0; i < total; i++) {
    textEl.textContent = `Chunk ${i + 1} of ${total}${done.has(i) ? ' (already uploaded, skipped)' : ''}`; fillEl.style.width = Math.round(i / total * 100) + '%';
    if (done.has(i)) continue;
    let r; for (let tr = 0; ; tr++) { // weak internet: keep trying this same chunk (it is idempotent), waiting longer each time
      try { r = await api.post(path, Object.assign({ batchId: bid, chunkIndex: i, rows: rows.slice(i * CH, (i + 1) * CH) }, extra), { retry: true, timeout: 60000 }); break; }
      catch (e) { if (!(e && (e.status === 0 || e.status >= 500 || e.status === 429)) || tr >= 7) throw e; textEl.textContent = `Chunk ${i + 1} of ${total} - connection is weak, retrying (${tr + 1}/7)...`; await new Promise((ok) => setTimeout(ok, Math.min(15000, 1500 * (tr + 1)))); }
    }
    ins += (r.inserted || 0) + (r.updated || 0); dup += r.duplicates || 0; bad += r.failed || 0; (r.failures || []).forEach((f) => fails.push(f));
  }
  fillEl.style.width = '100%'; return { bid, total, ins, dup, bad, fails };
}
async function startConsumerUpload() {
  const mode = $('#up-mode').value;
  if (mode === 'replace' && !(await confirmBox('Replace ALL consumers with this file? Consumers not in the file will be removed after the upload completes.', 'Replace', 'btn-danger'))) return;
  $('#up-go').disabled = true; $('#up-res').innerHTML = '';
  try {
    const r = await chunked({ prefix: 'imp', path: '/api/consumers/import', rows: UP.rows, extra: { mode, columnMap: upColumnMap() }, progEl: $('#up-prog'), textEl: $('#up-pt'), fillEl: $('#up-pf'), status: (b) => '/api/consumers/import/' + b });
    await api.post(`/api/consumers/import/${r.bid}/finish`, { expectedChunks: r.total });
    $('#up-pt').textContent = 'Done.'; $('#up-res').innerHTML = `<div class="card" style="margin-top:10px"><b>Upload finished.</b> Added/updated: ${num(r.ins)} · Held as duplicates: ${num(r.dup)} · Failed rows: ${num(r.bad)}</div>`; failReport($('#up-res').appendChild(document.createElement('div')), r.fails, 'consumers'); refreshPills();
  } catch (e) { $('#up-pt').textContent = ''; $('#up-res').innerHTML = `<div class="err">Upload stopped: ${esc(errMsg(e))}. Choose the same file again and click Start to resume where it stopped.</div>`; }
  finally { $('#up-go').disabled = false; }
}
/* Reads a date/time from an Excel cell exactly as written (local time of this computer), so the entry keeps its ORIGINAL time. */
function parseWhen(v) {
  if (v == null || v === '') return undefined; if (typeof v === 'number') v = String(v); const t = String(v).trim(); if (!t) return undefined;
  if (/^\d{4,6}(\.\d+)?$/.test(t) && Number(t) > 20000 && Number(t) < 90000) return Math.round(new Date(1899, 11, 30).getTime() + Number(t) * 86400000);
  let ms = new Date(t).getTime(); if (Number.isFinite(ms)) return ms;
  const m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})[ ,T]*(\d{1,2})?:?(\d{2})?:?(\d{2})?\s*([AaPp][Mm])?$/);
  if (m) { let h = Number(m[4] || 0); if (m[7]) { const pm = /p/i.test(m[7]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; } const y = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]); ms = new Date(y, Number(m[2]) - 1, Number(m[1]), h, Number(m[5] || 0), Number(m[6] || 0)).getTime(); if (Number.isFinite(ms)) return ms; }
  return t; /* let the server say it is invalid */
}
async function startActivityImport() {
  $('#ai-go').disabled = true; $('#ai-res').innerHTML = '';
  const pick = (r, re) => { const k = Object.keys(r).find((x) => re.test(x.trim())); return k ? r[k] : ''; };
  /* the same columns that "Download" writes: Time, Officer, Phone, Type, Status, Amount, Latitude, Longitude, Consumer No, Zone, Sub-zone, Area, Gali No ... */
  const used = /^(form|section|type|officer|officer\s*name|officer\s*phone|phone|entered\s*via|consumer\s*(no|number)|date|time|date\s*time|amount|status|latitude|lat|longitude|lng|lon|accuracy\s*\(m\)|map\s*link|photourl|photo\s*url|zone|sub-?\s*zone|area|town|gali(\s*no)?)$/i;
  const rows = ACTIMP.rows.map((r) => { const values = {}; Object.keys(r).forEach((k) => { if ((!used.test(k.trim()) || (/^status$/i.test(k.trim()) && !/^submitted$/i.test(String(r[k]).trim()))) && r[k] !== '') values[k] = r[k]; }); return { sectionName: pick(r, /^(form|section|type)$/i), officerPhone: String(pick(r, /^(officer\s*phone|phone)$/i)).trim(), officerName: String(pick(r, /^(officer|officer\s*name)$/i)).trim() || undefined, consumerNo: String(pick(r, /^consumer\s*(no|number)$/i)).trim(), date: parseWhen(pick(r, /^(date|time|date\s*time)$/i)), amount: pick(r, /^amount$/i), status: undefined, lat: pick(r, /^(latitude|lat)$/i), lng: pick(r, /^(longitude|lng|lon)$/i), gali: String(pick(r, /^gali(\s*no)?$/i)).trim() || undefined, photoUrls: pick(r, /^(photourl|photo\s*url)$/i) || undefined, values }; });
  UP.file = ACTIMP.file;
  try {
    const r = await chunked({ prefix: 'act', path: '/api/activities/import', rows, extra: {}, progEl: $('#ai-prog'), textEl: $('#ai-pt'), fillEl: $('#ai-pf') });
    $('#ai-pt').textContent = 'Done.'; $('#ai-res').innerHTML = `<div class="card" style="margin-top:10px"><b>Import finished.</b> Added: ${num(r.ins)} · Ignored duplicates: ${num(r.dup)} · Failed rows: ${num(r.bad)}</div>`; failReport($('#ai-res').appendChild(document.createElement('div')), r.fails, 'activities');
  } catch (e) { $('#ai-res').innerHTML = `<div class="err">Import stopped: ${esc(errMsg(e))}. Choose the same file and start again to resume (finished chunks are skipped).</div>`; }
  finally { $('#ai-go').disabled = false; }
}

/* ------------------------------ duplicates inbox ------------------------------ */
const DU = { items: [], sel: new Set() };
RENDER.duplicates = async (c) => {
  const r = await api.get('/api/duplicates', { limit: 200 }); DU.items = r.items; DU.sel = new Set();
  c.innerHTML = `<div class="card"><div class="toolbar"><h3 class="grow">${num(r.total)} held row(s)</h3><button class="btn btn-success btn-sm" onclick="duSave()">Apply selected to existing consumer</button><button class="btn btn-danger btn-sm" onclick="duDel(false)">Delete selected</button><button class="btn btn-danger btn-sm" onclick="duDel(true)">Delete all</button></div><p class="muted">These rows were not imported because their consumer number already exists. "Apply" overwrites the existing consumer with the held row's data.</p>${table([{ h: '', f: (d, i) => `<input type="checkbox" onchange="this.checked?DU.sel.add(${i}):DU.sel.delete(${i})">` }, { h: 'Column', f: (d) => esc(d.column) }, { h: 'Value', f: (d) => `<b>${esc(d.value)}</b>` }, { h: 'Held row', f: (d) => esc(Object.values(d.row).slice(0, 5).join(' · ')) }, { h: 'Held at', f: (d) => esc(fmt(d.createdAt)) }], DU.items, { empty: 'No duplicates held', emptyText: 'Nothing is waiting.' })}</div>`;
};
async function duSave() { const ids = [...DU.sel].map((i) => DU.items[i].id); if (!ids.length) return toast('Select rows first', 'warning'); for (let i = 0; i < ids.length; i += 50) { const r = await guard(() => api.post('/api/duplicates/save', { ids: ids.slice(i, i + 50) })); if (r && r.failed.length) toast(r.failed.length + ' row(s) could not be applied: ' + r.failed[0].error, 'error'); } goSec('duplicates', true); refreshPills(); }
async function duDel(all) { const ids = [...DU.sel].map((i) => DU.items[i].id); if (!all && !ids.length) return toast('Select rows first', 'warning'); if (!(await confirmBox(all ? 'Delete ALL held rows?' : `Delete ${ids.length} held row(s)?`))) return; for (let i = 0; i < (all ? 1 : ids.length); i += 90) { await guard(() => api.post('/api/duplicates/delete', all ? { all: true } : { ids: ids.slice(i, i + 90) })); } goSec('duplicates', true); refreshPills(); }

/* ------------------------------ correction requests + log ------------------------------ */
const CR = { items: [] };
RENDER.corrections = async (c) => {
  const r = await api.get('/api/corrections', { status: 'pending', limit: 200 }); CR.items = r.items;
  c.innerHTML = `<div class="card"><h3>✏️ Pending correction requests</h3>${table([{ h: 'Consumer', f: (x) => `<b>${esc(x.consumerNo)}</b><br><span class="muted">${esc(x.consumerName || '')}</span>` }, { h: 'Officer', f: (x) => esc(x.officerName) }, { h: 'Changes', f: (x) => esc(Object.keys(x.changes).join(', ')) }, { h: 'Reason', f: (x) => esc(x.reason) }, { h: 'When', f: (x) => esc(fmt(x.createdAt)) }], CR.items, { click: 'crOpen', empty: 'No pending corrections' })}</div>`;
};
function crOpen(i) {
  const x = CR.items[i];
  const body = `<p><b>${esc(x.officerName)}</b> asked to correct consumer <b>${esc(x.consumerNo)}</b>.<br>Reason: ${esc(x.reason)}</p>` + table([{ h: 'Field', f: (k) => esc(k[0]) }, { h: 'Current', f: (k) => esc(k[1].old) }, { h: 'Requested', f: (k) => `<b>${esc(k[1].new)}</b>` }], Object.entries(x.changes));
  modal('Review correction', body, [{ label: 'Close' }, { label: 'Reject', cls: 'btn-danger', onClick: async () => { if (await guard(() => api.post(`/api/corrections/${x.id}/reject`, {}), 'Rejected') === undefined) return false; goSec('corrections', true); refreshPills(); } }, { label: 'Approve & apply', cls: 'btn-success', onClick: async () => { if (await guard(() => api.post(`/api/corrections/${x.id}/approve`, {}), 'Approved and applied') === undefined) return false; goSec('corrections', true); refreshPills(); } }], { wide: true });
}

/* ------------------------------ activity center (audit log) ------------------------------ */
const AU = { items: [], off: 0, limit: 100 };
RENDER.actcenter = async (c) => {
  c.innerHTML = `<div class="card"><p class="muted">Who did what, and when: accounts, passwords, corrections, imports, edits and deletions.</p><div class="toolbar"><input id="au-type" class="input" placeholder="Type, e.g. user_created"><button class="btn btn-primary btn-sm" id="au-go">Filter</button><button class="btn btn-outline btn-sm" onclick="toXlsx('audit_log',AU.items.map(a=>({Time:fmt(a.at),Type:a.type,By:a.byName,Role:a.byRole,Details:a.text})),'Audit')">Excel</button></div><div id="au-body"></div><div class="pager" id="au-pg"></div></div>`;
  $('#au-go').onclick = () => { AU.off = 0; auLoad(); }; await auLoad();
};
async function auLoad() {
  const r = await guard(() => api.get('/api/audit', { type: $('#au-type').value.trim(), limit: AU.limit, offset: AU.off })); if (!r) return; AU.items = r.items;
  $('#au-body').innerHTML = table([{ h: 'Time', f: (a) => esc(fmt(a.at)) }, { h: 'Type', f: (a) => badge(a.type, 'info') }, { h: 'By', f: (a) => esc(a.byName || '') + ' <span class="muted">' + esc(a.byRole || '') + '</span>' }, { h: 'Details', f: (a) => esc(a.text) }], r.items, { empty: 'No activity recorded' });
  $('#au-pg').innerHTML = `<button class="btn btn-outline btn-xs" ${AU.off ? '' : 'disabled'} onclick="AU.off=Math.max(0,AU.off-AU.limit);auLoad()">Newer</button><button class="btn btn-outline btn-xs" ${r.items.length === AU.limit ? '' : 'disabled'} onclick="AU.off+=AU.limit;auLoad()">Older</button>`;
}

/* ------------------------------ notifications settings ------------------------------ */
const EV_LABEL = { payment_recorded: 'Bill payment collected', profile_request: 'Profile change request', profile_changed: 'Profile updated by officer', profile_approved: 'Profile change approved', profile_rejected: 'Profile change rejected', new_signup: 'New account request', account_approved: 'Account approved', password_reset_request: 'Password reset request', password_changed: 'Password changed', correction_request: 'Correction request', correction_approved: 'Correction approved', correction_rejected: 'Correction rejected', activity_submitted: 'Every field entry (many notifications!)' };
RENDER.notifset = async (c) => {
  const r = await api.get('/api/notifications/rules'); const rules = r.rules;
  c.innerHTML = `<div class="card"><h3>🔔 Notification rules</h3><p class="muted">Choose which events create a notification and who receives it. (The officer receives it only when the event is about them.)</p>${table([{ h: 'Event', f: (e) => esc(EV_LABEL[e[0]] || e[0]) }, { h: 'On', f: (e) => `<input type="checkbox" data-ev="${e[0]}" data-k="enabled" ${e[1].enabled ? 'checked' : ''}>` }, { h: 'Admin', f: (e) => `<input type="checkbox" data-ev="${e[0]}" data-k="admin" ${e[1].admin ? 'checked' : ''}>` }, { h: 'Management', f: (e) => `<input type="checkbox" data-ev="${e[0]}" data-k="management" ${e[1].management ? 'checked' : ''}>` }, { h: 'Officer', f: (e) => `<input type="checkbox" data-ev="${e[0]}" data-k="officer" ${e[1].officer ? 'checked' : ''}>` }], Object.entries(rules))}<div class="toolbar" style="margin-top:10px"><button class="btn btn-primary btn-sm" id="ns-save">Save rules</button><input id="ns-days" type="number" class="input" value="30" min="1" style="width:90px"> <button class="btn btn-outline btn-sm" id="ns-clean">Delete notifications older than these days</button></div></div>
  <div class="card"><h3>📢 Send a notice</h3><div class="form-row"><label>Title</label><input id="nb-t" class="input" maxlength="100"></div><div class="form-row"><label>Message</label><textarea id="nb-b" class="input" maxlength="1000"></textarea></div><div class="toolbar"><select id="nb-to" class="input"><option value="officer">Officers</option><option value="management">Management</option><option value="all">Officers and Management</option></select><button class="btn btn-primary btn-sm" id="nb-send">Send</button></div></div>`;
  $('#ns-save').onclick = async () => { const o = {}; document.querySelectorAll('[data-ev]').forEach((e) => { (o[e.dataset.ev] = o[e.dataset.ev] || {})[e.dataset.k] = e.checked; }); const cur = (await api.get('/api/settings/notifications')).value || {}; await guard(() => api.put('/api/settings/notifications', { value: Object.assign({}, cur, { rules: o }) }), 'Rules saved'); };
  $('#ns-clean').onclick = async () => { if (!(await confirmBox('Delete old notifications?'))) return; const x = await guard(() => api.post('/api/notifications/cleanup', { olderThanDays: Number($('#ns-days').value) || 30 })); if (x) toast(x.deleted + ' deleted', 'success'); };
  $('#nb-send').onclick = async () => { if (await guard(() => api.post('/api/notifications/broadcast', { title: $('#nb-t').value.trim(), body: $('#nb-b').value.trim(), to: $('#nb-to').value }), 'Notice sent') !== undefined) { $('#nb-t').value = ''; $('#nb-b').value = ''; } };
};

/* ------------------------------ system settings ------------------------------ */
RENDER.general = async (c) => {
  const [main, oc, cc, cols, health] = await Promise.all([api.get('/api/settings/main'), api.get('/api/settings/officerApp'), api.get('/api/settings/consumerColumns'), api.get('/api/consumers/columns'), api.get('/health', null, { public: true })]);
  const m = main.value || {}, o = oc.value || {}, colCfg = cc.value || {};
  c.innerHTML = `<div class="card"><h3>🎨 App names</h3><div class="grid"><div class="form-row"><label>Admin title</label><input id="st-bt" class="input" value="${esc(m.brandTitle || '')}"></div><div class="form-row"><label>Admin subtitle</label><input id="st-bs" class="input" value="${esc(m.brandSub || '')}"></div><div class="form-row"><label>Officer app title</label><input id="st-ot" class="input" value="${esc(m.officerTitle || '')}"></div><div class="form-row"><label>Officer app subtitle</label><input id="st-os" class="input" value="${esc(m.officerSub || '')}"></div><div class="form-row"><label>Consumers menu label</label><input id="st-cl" class="input" value="${esc(m.consumersLabel || '')}"></div></div><button class="btn btn-primary btn-sm" id="st-save1">Save names</button></div>
  <div class="card"><h3>📱 Officer app settings</h3><div class="form-row"><label>Quick-search columns the officer can choose (tick the columns)</label><div id="st-cols" class="chips">${cols.columns.map((k) => `<label class="chip ${(o.quickCols || []).includes(k) ? 'on' : ''}"><input type="checkbox" style="display:none" value="${esc(k)}" ${(o.quickCols || []).includes(k) ? 'checked' : ''} onchange="this.parentElement.classList.toggle('on',this.checked)">${esc(k)}</label>`).join('') || '<span class="muted">Upload consumers first.</span>'}</div></div><div class="form-row"><label>When an officer edits their profile</label><select id="st-pm" class="input"><option value="approval">Send to Admin for approval</option><option value="instant" ${o.profileMode === 'instant' ? 'selected' : ''}>Apply at once (Admin is informed)</option></select></div><button class="btn btn-primary btn-sm" id="st-save2">Save officer app settings</button></div>
  <div class="card"><h3>🩺 System status</h3><div class="kv"><b>API</b><span>${esc(api.base())}</span></div><div class="kv"><b>Database</b><span>${health.database ? badge('connected', 'ok') : badge('problem', 'bad')}</span></div><div class="kv"><b>File storage (R2)</b><span>${health.storage ? badge('connected', 'ok') : badge('problem', 'bad')}</span></div><div class="kv"><b>Frontend version</b><span>${esc((window.WASA_CONFIG || {}).APP_VERSION || '')}</span></div><div class="kv"><b>Signed in as</b><span>${esc(me.name)} (${esc(me.role)})</span></div></div>`;
  $('#st-save1').onclick = () => guard(() => api.put('/api/settings/main', { value: Object.assign({}, m, { brandTitle: $('#st-bt').value.trim(), brandSub: $('#st-bs').value.trim(), officerTitle: $('#st-ot').value.trim(), officerSub: $('#st-os').value.trim(), consumersLabel: $('#st-cl').value.trim() }) }), 'Saved');
  $('#st-save2').onclick = () => guard(() => api.put('/api/settings/officerApp', { value: Object.assign({}, o, { quickCols: [...document.querySelectorAll('#st-cols input:checked')].map((e) => e.value), profileMode: $('#st-pm').value }) }), 'Saved');
};


/* ------------------------------ photos: thumbnail -> lightbox (arrow keys for several) ------------------------------ */
let LB = { ids: [], i: 0 };
function photoStrip(ids) {
  const h = `<div class="thumbs">${ids.map((id, n) => `<div class="th" data-fid="${esc(id)}" onclick='lbOpen(${JSON.stringify(ids)},${n})'></div>`).join('')}</div>`;
  setTimeout(() => document.querySelectorAll('.th[data-fid]:not([data-done])').forEach(async (e) => { e.dataset.done = '1'; try { e.style.backgroundImage = `url(${await api.fileUrl(e.dataset.fid)})`; } catch (_) { e.textContent = '!'; } }), 0);
  return h;
}
async function lbShow() {
  let b = $('#lightbox'); if (!b) return;
  const img = $('img', b); img.removeAttribute('src'); $('.lb-c', b).textContent = (LB.i + 1) + ' / ' + LB.ids.length;
  try { img.src = await api.fileUrl(LB.ids[LB.i]); } catch (e) { toast(errMsg(e), 'error'); }
  $('.lb-p', b).style.display = $('.lb-n', b).style.display = LB.ids.length > 1 ? '' : 'none';
}
function lbOpen(ids, i) {
  LB = { ids, i }; const b = document.createElement('div'); b.id = 'lightbox';
  b.innerHTML = '<button class="lb-x" aria-label="Close">✕</button><button class="lb-p" aria-label="Previous">‹</button><img alt="Photo"><button class="lb-n" aria-label="Next">›</button><div class="lb-c"></div>';
  document.body.appendChild(b);
  const step = (d) => { LB.i = (LB.i + d + LB.ids.length) % LB.ids.length; lbShow(); };
  const close = () => { b.remove(); document.removeEventListener('keydown', key); };
  const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); };
  $('.lb-x', b).onclick = close; $('.lb-p', b).onclick = () => step(-1); $('.lb-n', b).onclick = () => step(1);
  b.addEventListener('click', (e) => { if (e.target === b) close(); }); document.addEventListener('keydown', key); lbShow();
}

/* ------------------------------ settings tabs: profile, preferences, security ------------------------------ */
RENDER.profile = async (c) => {
  const u = await api.me();
  c.innerHTML = `<div class="card"><h3>Profile</h3><div class="kv"><b>Name</b><span>${esc(u.name)}</span></div><div class="kv"><b>Phone</b><span>${esc(u.phone)}</span></div><div class="kv"><b>Role</b><span>${esc(u.role)}</span></div><div class="kv"><b>Status</b><span>${statusBadge(u.status || 'active')}</span></div></div>`;
};
RENDER.prefs = async (c) => {
  c.innerHTML = '<div class="card"><h3>Appearance (this browser)</h3><p class="muted">Choose the mode and the colour of the Admin Console. Black & white, Blue & white, Green & white and more.</p><div id="theme-box"></div></div>';
  WasaTheme.render($('#theme-box'));
};
RENDER.advanced = async (c) => {
  const [adv, ui, pre] = await Promise.all([api.get('/api/settings/advanced').catch(() => ({})), api.get('/api/settings/fa_ui').catch(() => ({})), api.get('/api/settings/consumer_prefix').catch(() => ({}))]);
  const A = (adv && adv.value) || {}; const K = Object.assign({ activities: true, billed: true, recovered: true, balance: true }, ((ui && ui.value) || {}).kpis || {}); const P = ((pre && pre.value) || {}).prefix || '';
  const sw = (id, on, label) => `<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${label}</label>`;
  c.innerHTML = `<div class="card"><h3>Advanced</h3><p class="muted">Sensitive settings. Change them only if you are sure.</p>
    <h4>Field data</h4>${sw('ad-edit', A.allowDataEdit === true, 'Allow the Admin to edit or delete submitted field entries (OFF = nobody can, not even the Admin)')}
    <h4 style="margin-top:14px">Field Activity boxes (what Admin and Management see)</h4>${sw('ad-k1', K.activities, 'Activities')}${sw('ad-k2', K.billed, 'Billed amount')}${sw('ad-k3', K.recovered, 'Recovered amount')}${sw('ad-k4', K.balance, 'Balance')}
    <h4 style="margin-top:14px">Consumer number prefix</h4><p class="muted">The first digits that are the same for every consumer (for example 20990). Officers type only the last 5 digits; the system adds the prefix to find the bill, paid and balance.</p>
    <input id="ad-prefix" class="input" maxlength="10" inputmode="numeric" placeholder="e.g. 20990" value="${esc(P)}" style="max-width:200px">
    <h4 style="margin-top:14px">Map colour of each form</h4><div id="ad-colors"></div>
    <div class="toolbar" style="margin-top:14px"><button class="btn btn-primary btn-sm" onclick="advSave()">Save</button></div></div><div id="ad-bnd"></div>`;
  if (window.advExtras) await window.advExtras();
};
async function advSave() {
  const prefix = $('#ad-prefix').value.replace(/\D/g, '');
  const r = await guard(async () => {
    await api.put('/api/settings/advanced', { value: { allowDataEdit: $('#ad-edit').checked } });
    await api.put('/api/settings/fa_ui', { value: { kpis: { activities: $('#ad-k1').checked, billed: $('#ad-k2').checked, recovered: $('#ad-k3').checked, balance: $('#ad-k4').checked } } });
    await api.put('/api/settings/consumer_prefix', { value: { prefix } });
    if (window.advColorsSave) await window.advColorsSave();
    return true;
  }, 'Saved');
  if (r) goSec('advanced', true);
}
RENDER.security = async (c) => {
  c.innerHTML = `<div class="card"><h3>Password</h3><p class="muted">Change your sign-in password. You will be asked to sign in again.</p><button class="btn btn-primary btn-sm" onclick="changeOwnPassword()"><i class="fa-solid fa-key"></i> Change password</button></div><div class="card"><h3>Sign out</h3><button class="btn btn-outline btn-sm" onclick="doLogout()">Sign out of this device</button></div>`;
};

/* ------------------------------ boot ------------------------------ */
(async function boot() {
  if (api.token() && !api.isExpired()) {
    try { me = await api.me(); if (me.role === 'officer' || me.status !== 'active') { await api.logout(); me = null; showLogin(); return; } if (me.mustChangePassword) { await forcePasswordChange(); return; } enter(); return; } catch (e) { me = null; }
  }
  showLogin();
})();
