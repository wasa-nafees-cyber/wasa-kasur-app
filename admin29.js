'use strict';
/* ================= V56: Alerts for Admin and Management (officer idle, GPS off, overdue instalments). Checked automatically every 30 minutes. ================= */
(() => {
  const at = SECTIONS.findIndex((s) => s.k === 'onlinebill');
  SECTIONS.splice(at < 0 ? SECTIONS.length : at + 1, 0, { k: 'alertcfg', t: 'Alerts', i: 'bell', g: 'System', roles: A });
  const DAYS = [['1', 'Mon'], ['2', 'Tue'], ['3', 'Wed'], ['4', 'Thu'], ['5', 'Fri'], ['6', 'Sat'], ['0', 'Sun']];
  RENDER.alertcfg = async (c) => {
    const r = await api.get('/api/alerts-config', {}, { nocache: true }).catch((e) => ({ error: errMsg(e) }));
    if (r.error) { c.innerHTML = `<div class="card"><p class="muted">${esc(r.error)}</p></div>`; return; }
    const k = r.config; const ck = (id, v, t) => `<label class="muted" style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> <span>${t}</span></label>`;
    const tm = (id, v, t) => `<label class="muted" style="display:inline-block;margin-right:14px">${t}<br><input class="input" type="time" id="${id}" value="${esc(v)}"></label>`;
    c.innerHTML = `<div class="card"><h3>Alerts</h3><p class="muted">Admin and Management get a notification (bell icon) when something needs attention. The system checks every 30 minutes, and each alert is sent only once a day. Times are Pakistan time.</p>
      ${ck('al-on', k.enabled, '<b>Alerts are ON</b>')}
      <div style="margin:10px 0"><b>Working days</b><div class="toolbar" style="flex-wrap:wrap">${DAYS.map(([v, n]) => `<label class="muted"><input type="checkbox" class="al-d" value="${v}" ${k.workDays.includes(+v) ? 'checked' : ''}> ${n}</label>`).join(' ')}</div></div>
      <div style="margin:10px 0">${tm('al-ws', k.workStart, 'Work starts')}${tm('al-we', k.workEnd, 'Work ends')}</div>
      <hr>${ck('al-idle', k.idle, 'Officers with <b>no entry</b> yet today')}<div>${tm('al-it', k.idleTime, 'Alert me at')}</div>
      <hr>${ck('al-gps', k.gps, 'Officer <b>GPS switched off</b> or location permission refused (during work hours)')}
      <hr>${ck('al-kist', k.kist, 'Instalment plans with an <b>overdue instalment</b>')}<div>${tm('al-kt', k.kistTime, 'Alert me at')}</div>
      <div class="toolbar" style="margin-top:14px"><button class="btn btn-primary" id="al-save" type="button">Save</button><button class="btn btn-outline" id="al-now" type="button">Check now</button></div>
      <p class="muted" id="al-res"></p></div>`;
    const body = () => ({ enabled: c.querySelector('#al-on').checked, workDays: [...c.querySelectorAll('.al-d:checked')].map((x) => +x.value), workStart: c.querySelector('#al-ws').value, workEnd: c.querySelector('#al-we').value,
      idle: c.querySelector('#al-idle').checked, idleTime: c.querySelector('#al-it').value, gps: c.querySelector('#al-gps').checked, kist: c.querySelector('#al-kist').checked, kistTime: c.querySelector('#al-kt').value });
    c.querySelector('#al-save').onclick = async () => { try { await api.put('/api/alerts-config', body()); toast('Saved', 'success'); } catch (e) { toast(errMsg(e), 'error'); } };
    c.querySelector('#al-now').onclick = async () => {
      try { await api.put('/api/alerts-config', body()); const x = await api.post('/api/alerts/check-now', {}); c.querySelector('#al-res').textContent = x.sent.length ? `${x.sent.length} new alert${x.sent.length > 1 ? 's' : ''} sent: check the bell icon.` : 'Nothing new to report right now (or it was already sent today).'; }
      catch (e) { toast(errMsg(e), 'error'); }
    };
  };
})();
