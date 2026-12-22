'use strict';
/* ================= V28: Settings > Login page =================
   Admin chooses the background photo (computer + phone) and the heading text shown on the Admin and Officer login pages.
   The logo card (above it) already controls the logo. Pictures are resized in the browser before they are saved. */
(() => {
  const s1 = RENDER.general;
  const fit = (file, w, q) => new Promise((res, rej) => {
    const img = new Image(); const u = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, w / img.width); const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); res(cv.toDataURL('image/jpeg', q)); };
    img.onerror = () => rej(new Error('That file is not a picture')); img.src = u;
  });
  RENDER.general = async function (c) {
    await s1.apply(this, arguments);
    if (!isAdmin() || document.getElementById('lp-card')) return;
    const anchor = document.getElementById('lg-card') || (c && c.querySelector ? c.querySelector('.card') : null); if (!anchor) return;
    const [bg, main] = await Promise.all([api.get('/api/settings/loginbg').catch(() => ({})), api.get('/api/settings/main').catch(() => ({}))]);
    const v = (bg && bg.value) || {}; const head = ((main && main.value) || {}).loginHeading || '';
    const prev = (id, src) => `<div id="${id}" style="width:${id === 'lp-pd' ? 150 : 70}px;height:${id === 'lp-pd' ? 84 : 124}px;border-radius:10px;border:1px solid var(--line);background:${src ? `url('${src}') center/cover` : 'var(--g100)'}"></div>`;
    anchor.insertAdjacentHTML('afterend', `<div class="card" id="lp-card"><h3>Login page</h3>
      <p class="muted">The picture is the whole login screen, so put the name and logo inside the picture itself. Computer: wide picture (16:9). Phone: tall picture (9:16, e.g. 756 x 1344). If nothing is chosen the built-in picture is used.</p>
      <div class="form-row"><label for="lp-head">Heading above the sign-in boxes</label><input id="lp-head" class="input" maxlength="80" value="${esc(head)}" placeholder="WASA Field &amp; Monitoring System"></div>
      <div style="display:flex;gap:22px;flex-wrap:wrap;align-items:flex-end;margin:10px 0">
        <div>${prev('lp-pd', v.desktop)}<div style="margin-top:6px"><input type="file" id="lp-fd" accept="image/*" hidden><button class="btn btn-outline btn-sm" id="lp-bd">Computer picture</button></div></div>
        <div>${prev('lp-pm', v.mobile)}<div style="margin-top:6px"><input type="file" id="lp-fm" accept="image/*" hidden><button class="btn btn-outline btn-sm" id="lp-bm">Phone picture</button></div></div>
      </div>
      <button class="btn btn-primary btn-sm" id="lp-save">Save</button> <button class="btn btn-outline btn-sm" id="lp-reset">Use built-in pictures</button></div>`);
    const cur = { desktop: v.desktop || '', mobile: v.mobile || '' };
    const pick = (btn, file, key, id, w) => { document.getElementById(btn).onclick = () => document.getElementById(file).click(); document.getElementById(file).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { cur[key] = await fit(f, w, 0.78); if (cur[key].length > 430000) cur[key] = await fit(f, Math.round(w * 0.7), 0.7); document.getElementById(id).style.background = `url('${cur[key]}') center/cover`; } catch (err) { toast(err.message, 'error'); } }; };
    pick('lp-bd', 'lp-fd', 'desktop', 'lp-pd', 1600); pick('lp-bm', 'lp-fm', 'mobile', 'lp-pm', 800);
    const save = async () => {
      const heading = document.getElementById('lp-head').value.trim();
      const m = ((await api.get('/api/settings/main')).value) || {}; if (heading) m.loginHeading = heading; else delete m.loginHeading;
      await api.put('/api/settings/main', { value: m }); await api.put('/api/settings/loginbg', { value: { desktop: cur.desktop, mobile: cur.mobile } });
      window.wasaSetLoginLook({ bgDesktop: cur.desktop, bgMobile: cur.mobile, loginHeading: heading });
    };
    document.getElementById('lp-save').onclick = () => guard(save, 'Login page saved');
    document.getElementById('lp-reset').onclick = () => { cur.desktop = ''; cur.mobile = ''; document.getElementById('lp-head').value = ''; ['lp-pd', 'lp-pm'].forEach((i) => { document.getElementById(i).style.background = 'var(--g100)'; }); guard(save, 'Built-in pictures restored'); };
  };
})();
