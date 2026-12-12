/* Sổ KÝ SỐ điện thoại — chỉ xem. Mọi chuỗi từ sổ phải đi qua esc(). */
(function () {
  const ROOT = 'https://firestore.googleapis.com/v1/projects/benh-phong/databases/(default)/documents';
  const KEY = 'AIzaSyBAIootBwo5276hBMB-4R0xz0nRbDPGWG8';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }

  // Gói mới hơn của cùng khoá nội bộ bệnh nhân thắng.
  function gopMay(mays) {
    const byKhoa = new Map();
    (mays || []).slice().sort((a, b) => (+a.luc || 0) - (+b.luc || 0)).forEach(may => {
      ((may.goi && may.goi.ds) || []).forEach(bn => {
        if (bn && bn.khoa) byKhoa.set(String(bn.khoa), Object.assign({}, bn, { _luc: +may.luc || 0 }));
      });
    });
    return Array.from(byKhoa.values()).sort((a, b) => String(a.giuong || '').localeCompare(String(b.giuong || ''), 'vi', { numeric: true }));
  }

  function locBN(ds, options) {
    const o = options || {}, tim = String(o.tim || '').trim().toLocaleLowerCase('vi');
    return (ds || []).filter(bn => {
      const khopTim = !tim || (String(bn.ten || '') + ' ' + String(bn.giuong || '')).toLocaleLowerCase('vi').includes(tim);
      if (!khopTim) return false;
      if (o.loc === 'mine') return !!o.toi && bn.bs === o.toi;
      if (o.loc === 'unknown') return !bn.bs;
      return true;
    });
  }

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined') module.exports = { esc, gopMay, locBN };
    return;
  }

  const $ = selector => document.querySelector(selector);
  const state = { khoa: null, bn: [], toi: localStorage.getItem('kysoAppMe') || '', loc: 'all' };

  function icon(name) {
    const paths = {
      refresh: '<path d="M20 11a8 8 0 1 0 2 5.5"/><path d="M20 4v7h-7"/>',
      close: '<path d="m6 6 12 12M18 6 6 18"/>'
    };
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ''}</svg>`;
  }

  function header(page) {
    const titles = { overview: ['Sổ KÝ SỐ', 'Sổ chung cả khoa'], work: ['Công việc', 'Bước sau'], patients: ['Bệnh nhân', 'Sổ chung cả khoa'], settings: ['Cài đặt', 'Sổ KÝ SỐ'] };
    if (page === 'lock') { $('#topbar').innerHTML = '<div class="who"><small>Sổ chung cả khoa</small><b>Sổ KÝ SỐ</b></div>'; return; }
    const t = titles[page] || titles.patients;
    $('#topbar').innerHTML = `<div class="who"><small>${esc(t[1])}</small><b>${esc(t[0])}</b></div>`;
  }

  function show(page) {
    document.body.classList.toggle('locked', page === 'lock');
    document.querySelectorAll('.screen').forEach(section => section.classList.toggle('on', section.id === page));
    document.querySelectorAll('[data-page]').forEach(button => button.toggleAttribute('aria-current', button.dataset.page === page));
    header(page);
    if (page === 'patients') renderPatients();
    if (page === 'settings') renderSettings();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderPatients() {
    const ds = locBN(state.bn, { loc: state.loc, toi: state.toi, tim: $('#find').value });
    $('#list').innerHTML = ds.length ? ds.map(bn => `<tr data-i="${state.bn.indexOf(bn)}"><td><span class="nm">${esc(bn.giuong || '—')} · ${esc(bn.ten || 'Không rõ tên')}</span><span class="sub">${esc(bn.cd || 'Chưa có chẩn đoán')}</span></td><td>${bn.bs ? `<span class="pill">${esc(bn.bs)}</span>` : '<span class="pill unknown">Chưa rõ BS</span>'}</td></tr>`).join('') : '<tr><td colspan="2" class="empty-row">Không có bệnh nhân phù hợp.</td></tr>';
    document.querySelectorAll('#filters button').forEach(button => button.classList.toggle('on', button.dataset.f === state.loc));
    $('#list').querySelectorAll('tr[data-i]').forEach(row => { row.onclick = () => openSheet(state.bn[+row.dataset.i]); });
  }

  function openSheet(bn) {
    const the = (bn.the || []).map(tag => `<span class="pill">${esc(tag.loai)} · ${esc(tag.ngay)}</span>`).join(' ') || '—';
    const xn = (bn.xn || []).map(item => esc([item.ten, item.kq, item.dv, item.huong].filter(Boolean).join(' '))).join('<br>') || '—';
    $('#sheetRoot').innerHTML = `<div class="backdrop" id="backdrop"><section class="sheet" role="dialog" aria-modal="true" aria-label="Thẻ bệnh nhân"><div class="sh-h"><div><span class="pill">Giường ${esc(bn.giuong || '—')}</span><h2>${esc(bn.ten || 'Không rõ tên')}</h2><span class="small muted">${esc([bn.tuoi, bn.gioi].filter(Boolean).join(' · ') || 'Chưa rõ tuổi / giới')}</span></div><button class="icon-btn" id="closeSheet" aria-label="Đóng">${icon('close')}</button></div><div class="sh-b"><div class="kv"><b>Bác sĩ điều trị</b><span>${esc(bn.bs || 'Chưa rõ')}</span></div><div class="kv"><b>Vào khoa</b><span>${esc(bn.vao || '—')}</span></div><div class="kv"><b>Chẩn đoán</b><span>${esc(bn.cd || '—')}</span></div><div class="kv"><b>Thẻ</b><span>${the}</span></div><div class="kv"><b>XN</b><span>${xn}</span></div></div><div class="sh-f"><button class="btn block" id="doneSheet">Đóng</button></div></section></div>`;
    const close = () => { $('#sheetRoot').innerHTML = ''; };
    $('#closeSheet').onclick = close; $('#doneSheet').onclick = close;
    $('#backdrop').onclick = event => { if (event.target.id === 'backdrop') close(); };
  }

  function renderSettings() {
    const names = Array.from(new Set(state.bn.map(bn => String(bn.bs || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi'));
    $('#me').innerHTML = '<option value="">Chưa chọn</option>' + names.map(name => `<option>${esc(name)}</option>`).join('');
    $('#me').value = state.toi;
  }

  function updateStatus(message) { $('#updated').textContent = message; }

  async function load() {
    if (!state.khoa) return;
    updateStatus('Đang tải…');
    try {
      const response = await fetch(`${ROOT}/kysoApp/${state.khoa.soId}/may?key=${KEY}`);
      if (response.status === 404) { state.bn = []; updateStatus('Không thấy sổ với mật khẩu này — gõ lại mật khẩu, hoặc máy khoa chưa bật đẩy'); renderPatients(); return; }
      if (!response.ok) throw new Error('Không tải được sổ');
      const json = await response.json();
      const docs = (json.documents || []).map(doc => ({ luc: +((doc.fields.luc || {}).integerValue || 0), raw: (doc.fields.goi || {}).stringValue || '' }));
      const mays = [];
      for (const doc of docs) { try { mays.push({ luc: doc.luc, goi: await KSMA.mo(state.khoa.khoa, doc.raw) }); } catch (e) {} }
      state.bn = gopMay(mays);
      if (!mays.length) { updateStatus('Không thấy sổ với mật khẩu này — gõ lại mật khẩu, hoặc máy khoa chưa bật đẩy'); renderPatients(); return; }
      updateStatus(`Cập nhật lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} từ ${mays.length} máy · ${state.bn.length} BN`);
      renderPatients();
    } catch (e) { updateStatus('Không tải được sổ — kiểm tra mạng hoặc mật khẩu.'); }
  }

  async function openBook() {
    $('#lockmsg').textContent = 'Đang mở sổ…';
    try {
      state.khoa = await KSMA.taoKhoa($('#mk').value);
      if ($('#remember').checked) localStorage.setItem('kysoAppMk', $('#mk').value); else localStorage.removeItem('kysoAppMk');
      state.loc = state.toi ? 'mine' : 'all';
      show('patients');
      await load();
    } catch (e) { $('#lockmsg').textContent = String(e.message || e); }
  }

  $('#open').onclick = openBook;
  $('#mk').addEventListener('keydown', event => { if (event.key === 'Enter') openBook(); });
  $('#reload').onclick = load;
  $('#find').oninput = renderPatients;
  $('#filters').onclick = event => { const button = event.target.closest('button[data-f]'); if (button) { state.loc = button.dataset.f; renderPatients(); } };
  $('nav').onclick = event => { const button = event.target.closest('button[data-page]'); if (button) show(button.dataset.page); };
  $('#me').onchange = event => { state.toi = event.target.value; localStorage.setItem('kysoAppMe', state.toi); state.loc = state.toi ? 'mine' : 'all'; };
  $('#forget').onclick = () => { localStorage.removeItem('kysoAppMk'); localStorage.removeItem('kysoAppMe'); state.khoa = null; state.toi = ''; state.bn = []; $('#mk').value = ''; $('#remember').checked = false; show('lock'); };

  const saved = localStorage.getItem('kysoAppMk');
  if (saved) { $('#mk').value = saved; $('#remember').checked = true; }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  window.KYSO_WEB = { esc, gopMay, locBN };
})();
