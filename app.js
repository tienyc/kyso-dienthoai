/* Sổ KÝ SỐ điện thoại — chỉ xem dữ liệu đã mã hoá; không gọi HIS, không ký. */
(function (goc) {
  'use strict';
  const ROOT = 'https://firestore.googleapis.com/v1/projects/benh-phong/databases/(default)/documents';
  const KEY = 'AIzaSyBAIootBwo5276hBMB-4R0xz0nRbDPGWG8';
  const DAY = 86400000;
  const LOAI = {
    raVien: { ten: 'Ra viện', mau: 'blue' },
    mo: { ten: 'Mổ', mau: 'orange' },
    canLam: { ten: 'Cần làm', mau: 'cyan' },
    henKham: { ten: 'Hẹn khám', mau: 'purple' }
  };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }
  function boDau(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  }
  function iso(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function plusDay(today, days) {
    const d = new Date(today + 'T12:00:00');
    d.setDate(d.getDate() + days);
    return iso(d);
  }
  function fmtDay(day, today) {
    if (!day) return 'Chưa có ngày';
    if (day === today) return 'hôm nay';
    if (day === plusDay(today, 1)) return 'ngày mai';
    return day.slice(8, 10) + '/' + day.slice(5, 7);
  }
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
  function tachCau(cau, bns, today) {
    const list = bns || [], now = today || iso();
    return String(cau || '').split(/[,;\n]|\s+và\s+|\.\s+/i).map(part => part.trim()).filter(Boolean).map(part => {
      const text = boDau(part);
      const loai = /\bra vien\b/.test(text) ? 'raVien' : /\b(mo|phau thuat|ke mo)\b/.test(text) ? 'mo' :
        /\b(ctm|cong thuc mau|sinh hoa|dien giai|x ?quang|xq|chup phim|sieu am|cat lop|ct|thay bang|cat chi)\b/.test(text) ? 'canLam' : '';
      let ghiChu = '';
      if (/\bctm|cong thuc mau\b/.test(text)) ghiChu = 'Làm CTM';
      else if (/\bthay bang\b/.test(text)) ghiChu = 'Thay băng';
      else if (/\bcat chi\b/.test(text)) ghiChu = 'Cắt chỉ';
      else if (/\b(sinh hoa|sh mau)\b/.test(text)) ghiChu = 'Làm sinh hoá máu';
      else if (/\bdien giai\b/.test(text)) ghiChu = 'Làm điện giải đồ';
      else if (/\b(x ?quang|xq|chup phim)\b/.test(text)) ghiChu = 'Chụp X-quang';
      else if (/\bsieu am\b/.test(text)) ghiChu = 'Siêu âm';
      else if (/\b(ct|cat lop)\b/.test(text)) ghiChu = 'Chụp CT';
      const bed = text.match(/\b(?:giuong|g)\s*(\d{1,4})\b/);
      const words = text.split(/[^a-z0-9]+/).filter(Boolean);
      let ung = bed ? list.filter(bn => String(bn.giuong) === bed[1]) : list.filter(bn => {
        const name = boDau(bn.ten).replace(/\([^)]*\)/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);   // bỏ phần trong ngoặc, vd "(giả)"
        return name.length && words.includes(name[name.length - 1]);
      });
      const date = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
      let ngay = now, chac = true;
      if (/\b(th[uứ]\s*\d|thu (hai|ba|tu|nam|sau|bay)|chu nhat|cn|tuan sau|dau tuan|cuoi tuan)\b/.test(text)) { ngay = ''; chac = false; }
      else if (/\b(ngay kia|mot)\b/.test(text)) ngay = plusDay(now, 2);
      else if (/\bmai\b/.test(text)) ngay = plusDay(now, 1);
      else if (date) ngay = (date[3] || now.slice(0, 4)) + '-' + date[2].padStart(2, '0') + '-' + date[1].padStart(2, '0');
      return { cau: part, loai, ghiChu, ung, ngay, chac };
    });
  }
  function doiChieuAI(rows, bns, today) {
    const now = today || iso(), list = bns || [];
    return (rows || []).map(row => {
      const loai = LOAI[row && row.loai] ? row.loai : '';
      const bed = String((row && row.giuong) || '').replace(/\D/g, '');
      const ten = boDau(row && row.ten);
      const khop = list.filter(bn => (!bed || String(bn.giuong) === bed) && (!ten || boDau(bn.ten) === ten));
      const exact = !!bed && !!ten && khop.length === 1 && String(khop[0].giuong) === bed && boDau(khop[0].ten) === ten;
      const ngay = /^\d{4}-\d{2}-\d{2}$/.test(String(row && row.ngay || '')) ? row.ngay : '';
      return { cau: row && row.ghiChu || '', loai, ghiChu: String(row && row.ghiChu || '').slice(0, 300), ung: khop, ngay: ngay || now, chac: !!(row && row.chac) && !!ngay, hopLe: exact && !!loai && !!(row && row.chac) && !!ngay };
    });
  }
  function vietTac(viec) { return viec.loai === 'canLam' ? (viec.ghiChu || 'Cần làm') : LOAI[viec.loai].ten; }
  function binhThuongXn(bn) { return (bn.xn || []).filter(x => x && (x.bt || x.huong || x.batThuong)); }
  function viecTuThe(bns) {
    return (bns || []).flatMap(bn => (bn.the || []).map(the => {
      const name = boDau(the.loai);
      const loai = /ra vien|^rv$/.test(name) ? 'raVien' : /mo|phau thuat/.test(name) ? 'mo' : '';
      return loai ? { id: '', tuThe: true, bn, loai, ngay: ngayIso(the.ngay), chiTiet: LOAI[loai].ten } : null;
    }).filter(Boolean));
  }
  // 8.44 Claude: thẻ BN ghi ngày dd/mm hoặc dd/mm/yyyy; không đọc được → '' (không xếp trễ/sắp tới bừa).
  function ngayIso(v, today) {
    const t = String(v || '').trim(), now = today || iso();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/);
    return m ? (m[3] || now.slice(0, 4)) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : '';
  }
  // 8.44 Claude: thẻ BN trùng việc chat (cùng BN, loại, ngày) → chỉ hiện việc chat (có ô tích xong).
  function boTrung(tags, active) {
    const co = new Set((active || []).map(v => String(v.khoaBN) + '|' + v.loai + '|' + v.ngay));
    return (tags || []).filter(t => !co.has(String(t.bn.khoa) + '|' + t.loai + '|' + t.ngay));
  }
  function buildOverview(bns, viec, today, toi) {
    const ds = toi ? (bns || []).filter(b => b.bs === toi) : (bns || []);
    const khoa = new Set(ds.map(b => String(b.khoa)));
    const active = KSVIEC.conHieuLuc(viec || []).filter(v => !v.xong && khoa.has(String(v.khoaBN)));
    const tags = boTrung(viecTuThe(ds), active);
    const cards = [
      { id: 'surgery', tieuDe: 'Lịch mổ hôm nay', mau: 'orange', ds: active.filter(v => v.loai === 'mo' && v.ngay === today).concat(tags.filter(v => v.loai === 'mo' && v.ngay === today)) },
      { id: 'lab', tieuDe: 'XN bất thường', mau: 'red', ds: ds.flatMap(b => binhThuongXn(b).map(x => ({ bn: b, chiTiet: [x.ten, x.kq, x.dv, x.huong].filter(Boolean).join(' ') }))) },
      { id: 'discharge', tieuDe: 'Ra viện hôm nay', mau: 'blue', ds: active.filter(v => v.loai === 'raVien' && v.ngay === today).concat(tags.filter(v => v.loai === 'raVien' && v.ngay === today)) },
      { id: 'todo', tieuDe: 'Cần làm', mau: 'cyan', ds: active.filter(v => v.loai === 'canLam') }
    ];
    return cards.map(card => Object.assign(card, { ds: card.ds.map(item => item.bn ? item : Object.assign({}, item, { bn: ds.find(b => String(b.khoa) === String(item.khoaBN)), chiTiet: vietTac(item) })).filter(item => item.bn) })).filter(card => card.ds.length);
  }
  function buildWork(bns, viec, today, toi) {
    const ds = toi ? (bns || []).filter(b => b.bs === toi) : (bns || []), khoa = new Set(ds.map(b => String(b.khoa)));
    const active = KSVIEC.conHieuLuc(viec || []).filter(v => !v.xong && khoa.has(String(v.khoaBN)));
    const task = v => Object.assign({}, v, { bn: ds.find(b => String(b.khoa) === String(v.khoaBN)), chiTiet: vietTac(v) });
    const normal = active.map(task).filter(v => v.bn).concat(boTrung(viecTuThe(ds), active));
    const labs = ds.flatMap(b => binhThuongXn(b).map(x => ({ bn: b, loai: 'xn', ngay: '', chiTiet: [x.ten, x.kq, x.dv, x.huong].filter(Boolean).join(' '), id: 'xn-' + b.khoa + '-' + x.ten })));
    return [
      { id: 'surgery', tieuDe: 'Lịch mổ của tôi', mau: 'orange', ds: normal.filter(v => v.loai === 'mo' && v.ngay === today) },
      { id: 'todo', tieuDe: 'Cần làm', mau: 'cyan', ds: normal.filter(v => v.loai === 'canLam') },
      { id: 'lab', tieuDe: 'XN bất thường', mau: 'red', ds: labs },
      { id: 'discharge', tieuDe: 'Ra viện hôm nay', mau: 'blue', ds: normal.filter(v => v.loai === 'raVien' && v.ngay === today) },
      { id: 'late', tieuDe: 'Việc trễ', mau: 'red', ds: normal.filter(v => v.ngay && v.ngay < today) },
      { id: 'upcoming', tieuDe: 'Sắp tới', mau: 'purple', ds: normal.filter(v => v.ngay && v.ngay > today) }
    ].filter(group => group.ds.length);
  }

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined') module.exports = { esc, gopMay, locBN, tachCau, doiChieuAI, buildOverview, buildWork, iso, plusDay };
    return;
  }

  const $ = selector => document.querySelector(selector);
  const state = { khoa: null, bn: [], viec: [], toi: localStorage.getItem('kysoAppMe') || '', loc: 'all', refresh: 0, undo: new Map() };
  function icon(name) {
    const paths = { refresh: '<path d="M20 11a8 8 0 1 0 2 5.5"/><path d="M20 4v7h-7"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', chat: '<path d="M5 5h14v10H9l-4 4z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/>' };
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (paths[name] || '') + '</svg>';
  }
  function header(page) {
    const titles = { overview: ['Sổ KÝ SỐ', 'Ngoại CTCH · hôm nay'], work: ['Công việc', 'Bảng việc chung'], patients: ['Bệnh nhân', 'Sổ chung cả khoa'], settings: ['Cài đặt', 'Sổ KÝ SỐ'] };
    if (page === 'lock') { $('#topbar').innerHTML = '<div class="who"><small>Sổ chung cả khoa</small><b>Sổ KÝ SỐ</b></div>'; return; }
    const t = titles[page] || titles.overview;
    $('#topbar').innerHTML = '<div class="who"><small>' + esc(t[1]) + '</small><b>' + esc(t[0]) + '</b></div>';
  }
  function show(page) {
    document.body.classList.toggle('locked', page === 'lock');
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === page));
    document.querySelectorAll('[data-page]').forEach(b => b.toggleAttribute('aria-current', b.dataset.page === page));
    header(page); window.scrollTo({ top: 0, behavior: 'instant' });
    if (page === 'overview') renderOverview();
    if (page === 'work') renderWork();
    if (page === 'patients') renderPatients();
    if (page === 'settings') renderSettings();
  }
  function bnTheoBoLoc() {
    // 8.44 Claude: "Tôi là" không còn trong dữ liệu (đổi tên, sổ khác) → xem cả khoa, không để trống im lặng.
    const coToi = state.toi && state.bn.some(b => b.bs === state.toi);
    return locBN(state.bn, { loc: coToi ? 'mine' : 'all', toi: coToi ? state.toi : '' });
  }
  function renderOverview() {
    const cards = buildOverview(bnTheoBoLoc(), state.viec, iso(), '');
    $('#overview').innerHTML = cards.length ? '<div class="tiles">' + cards.map(card => '<button class="tile ' + card.mau + '" data-work="' + card.id + '"><span class="tile-k">' + esc(card.tieuDe) + ' · ' + card.ds.length + '</span><span class="faces">' + card.ds.map(item => '<span class="face" data-khoa="' + esc(item.bn.khoa) + '"><b>' + esc(item.bn.ten || 'Không rõ tên') + '</b><em>Giường ' + esc(item.bn.giuong || '—') + '</em><small>' + esc(item.chiTiet) + '</small></span>').join('') + '</span></button>').join('') + '</div>' : empty('Chưa có việc cần xem', 'Khi có việc, lịch mổ hoặc XN bất thường, ô sẽ hiện ở đây.');
    $('#overview').querySelectorAll('[data-work]').forEach(el => el.onclick = () => { show('work'); const group = $('#work-' + el.dataset.work); if (group) { group.open = true; group.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
    $('#overview').querySelectorAll('.face').forEach(el => el.onclick = event => { event.stopPropagation(); openSheet(state.bn.find(b => String(b.khoa) === el.dataset.khoa)); });
  }
  function empty(title, text) { return '<div class="card empty"><h2>' + esc(title) + '</h2><p class="muted">' + esc(text) + '</p></div>'; }
  function renderWork() {
    const groups = buildWork(bnTheoBoLoc(), state.viec, iso(), '');
    $('#work').innerHTML = '<div class="list-head"><span class="small muted">Chạm dòng để xem thẻ BN</span><button class="btn small-btn" id="toggleAll">Thu gọn hết</button></div>' + (groups.length ? groups.map(group => '<details class="work-group ' + group.mau + '" id="work-' + group.id + '" open><summary><span><b>' + esc(group.tieuDe) + '</b><small>' + group.ds.length + ' mục</small></span><i>⌄</i></summary><div class="work-body">' + group.ds.map(workRow).join('') + '</div></details>').join('') : empty('Chưa có công việc', 'Việc từ chat và thanh bên sẽ hiện ở đây.'));
    const toggle = $('#toggleAll');
    if (toggle) toggle.onclick = () => { const open = Array.from($('#work').querySelectorAll('details')).some(d => d.open); $('#work').querySelectorAll('details').forEach(d => { d.open = !open; }); toggle.textContent = open ? 'Mở hết' : 'Thu gọn hết'; };
    $('#work').querySelectorAll('[data-viec]').forEach(row => row.onclick = event => { if (!event.target.closest('button,input')) openSheet(state.bn.find(b => String(b.khoa) === row.dataset.khoa)); });
    $('#work').querySelectorAll('[data-done]').forEach(box => box.onchange = () => markDone(box.dataset.done, box.checked));
    $('#work').querySelectorAll('[data-delete]').forEach(button => button.onclick = () => removeWork(button.dataset.delete));
  }
  function workRow(v) {
    const source = v.loai === 'xn' ? 'XN HIS' : v.tuThe ? 'thẻ BN' : (v.nguon === 'thanhben' ? 'thanh bên' : 'từ chat');
    const controls = !v.id || v.loai === 'xn' ? '' : '<label class="done"><input data-done="' + esc(v.id) + '" type="checkbox" aria-label="Đánh dấu xong"><span>✓</span></label><button class="delete" data-delete="' + esc(v.id) + '" aria-label="Xoá việc">×</button>';
    return '<div class="work-row" data-viec="' + esc(v.id || '') + '" data-khoa="' + esc(v.bn.khoa) + '"><span class="bed">' + esc(v.bn.giuong || '—') + '</span><span class="work-text"><b>' + esc(v.bn.ten || 'Không rõ tên') + '</b><small>' + esc(v.chiTiet) + (v.ngay ? ' · ' + esc(fmtDay(v.ngay, iso())) : '') + '</small><em>' + source + '</em></span>' + controls + '</div>';
  }
  function renderPatients() {
    const ds = locBN(state.bn, { loc: state.loc, toi: state.toi, tim: $('#find').value });
    $('#list').innerHTML = ds.length ? ds.map(bn => '<tr data-khoa="' + esc(bn.khoa) + '"><td><span class="nm">' + esc(bn.giuong || '—') + ' · ' + esc(bn.ten || 'Không rõ tên') + '</span><span class="sub">' + esc(bn.cd || 'Chưa có chẩn đoán') + '</span></td><td>' + (bn.bs ? '<span class="pill">' + esc(bn.bs) + '</span>' : '<span class="pill unknown">Chưa rõ BS</span>') + '</td></tr>').join('') : '<tr><td colspan="2" class="empty-row">Không có bệnh nhân phù hợp.</td></tr>';
    document.querySelectorAll('#filters button').forEach(b => b.classList.toggle('on', b.dataset.f === state.loc));
    $('#list').querySelectorAll('tr[data-khoa]').forEach(row => row.onclick = () => openSheet(state.bn.find(b => String(b.khoa) === row.dataset.khoa)));
  }
  function openSheet(bn) {
    if (!bn) return;
    const the = (bn.the || []).map(tag => '<span class="pill">' + esc(tag.loai) + ' · ' + esc(tag.ngay) + '</span>').join(' ') || '—';
    const xn = (bn.xn || []).map(item => esc([item.ten, item.kq, item.dv, item.huong].filter(Boolean).join(' '))).join('<br>') || '—';
    $('#sheetRoot').innerHTML = '<div class="backdrop" id="backdrop"><section class="sheet" role="dialog" aria-modal="true" aria-label="Thẻ bệnh nhân"><div class="sh-h"><div><span class="pill">Giường ' + esc(bn.giuong || '—') + '</span><h2>' + esc(bn.ten || 'Không rõ tên') + '</h2><span class="small muted">' + esc([bn.tuoi, bn.gioi].filter(Boolean).join(' · ') || 'Chưa rõ tuổi / giới') + '</span></div><button class="icon-btn" id="closeSheet" aria-label="Đóng">' + icon('close') + '</button></div><div class="sh-b"><div class="kv"><b>Bác sĩ điều trị</b><span>' + esc(bn.bs || 'Chưa rõ') + '</span></div><div class="kv"><b>Vào khoa</b><span>' + esc(bn.vao || '—') + '</span></div><div class="kv"><b>Chẩn đoán</b><span>' + esc(bn.cd || '—') + '</span></div><div class="kv"><b>Thẻ</b><span>' + the + '</span></div><div class="kv"><b>XN</b><span>' + xn + '</span></div></div><div class="sh-f"><button class="btn block" id="doneSheet">Đóng</button></div></section></div>';
    const close = () => { $('#sheetRoot').innerHTML = ''; };
    $('#closeSheet').onclick = close; $('#doneSheet').onclick = close; $('#backdrop').onclick = e => { if (e.target.id === 'backdrop') close(); };
  }
  function renderSettings() {
    const names = Array.from(new Set(state.bn.map(bn => String(bn.bs || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi'));
    $('#me').innerHTML = '<option value="">Chưa chọn</option>' + names.map(name => '<option>' + esc(name) + '</option>').join(''); $('#me').value = state.toi;
    $('#geminiKey').value = localStorage.getItem('kysoAppGeminiKey') || ''; $('#groqKey').value = localStorage.getItem('kysoAppGroqKey') || '';
  }
  function updateStatus(message) { $('#updated').textContent = message; }
  async function firestoreList(path) {
    const docs = []; let token = '';
    do { const res = await fetch(ROOT + path + '?key=' + KEY + (token ? '&pageToken=' + encodeURIComponent(token) : '')); if (!res.ok && res.status !== 404) throw new Error('Firestore ' + res.status); const json = res.status === 404 ? {} : await res.json(); docs.push.apply(docs, json.documents || []); token = json.nextPageToken || ''; } while (token);
    return docs;
  }
  async function loadViec() {
    if (!state.khoa) return;
    const docs = await firestoreList('/kysoApp/' + state.khoa.soId + '/viec'); const remote = [];
    for (const doc of docs) { try { const f = doc.fields || {}, raw = f.goi && f.goi.stringValue; if (raw) remote.push(await KSMA.mo(state.khoa.khoa, raw)); } catch (e) { /* Gói hỏng/sai khoá: bỏ qua. */ } }
    state.viec = KSVIEC.gop(state.viec, remote); return remote.length;
  }
  async function load() {
    if (!state.khoa) return; updateStatus('Đang tải…');
    try {
      const docs = await firestoreList('/kysoApp/' + state.khoa.soId + '/may'), mays = [];
      for (const doc of docs) { try { const f = doc.fields || {}; mays.push({ luc: +(f.luc && f.luc.integerValue || 0), goi: await KSMA.mo(state.khoa.khoa, f.goi && f.goi.stringValue || '') }); } catch (e) { /* Gói hỏng/sai khoá: bỏ qua. */ } }
      state.bn = gopMay(mays); await loadViec();
      updateStatus(mays.length ? 'Cập nhật lúc ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' từ ' + mays.length + ' máy · ' + state.bn.length + ' BN' : 'Không thấy sổ với mật khẩu này — gõ lại mật khẩu, hoặc máy khoa chưa bật đẩy');
      show(document.querySelector('.screen.on').id);
    } catch (e) { updateStatus('Không tải được sổ — kiểm tra mạng hoặc mật khẩu.'); }
  }
  async function pushViec(viec) {
    const goi = await KSMA.dong(state.khoa.khoa, viec);
    const res = await fetch(ROOT + '/kysoApp/' + state.khoa.soId + '/viec/' + viec.id + '?key=' + KEY, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { goi: { stringValue: goi }, luc: { integerValue: String(viec.sua) } } }) });
    if (!res.ok) throw new Error('Không đẩy được việc');
  }
  async function markDone(id, done) { const old = state.viec.find(v => v.id === id); if (!old) return; const next = KSVIEC.danhXong(old, done); state.viec = KSVIEC.gop(state.viec, [next]); renderWork(); try { await pushViec(next); } catch (e) { toast('Chưa đồng bộ được — sẽ tải lại sau.'); } }
  async function removeWork(id) { const old = state.viec.find(v => v.id === id); if (!old) return; const next = KSVIEC.xoa(old); state.viec = KSVIEC.gop(state.viec, [next]); renderWork(); try { await pushViec(next); } catch (e) { toast('Chưa đồng bộ được — sẽ tải lại sau.'); }
    const key = 'one-' + id; state.undo.set(key, old); toast('Đã xoá việc', () => undo(key)); setTimeout(() => state.undo.delete(key), 5000);
  }
  async function undo(key) { const old = state.undo.get(key); if (!old) return; const next = KSVIEC.sua(old, { xoa: 0 }); state.viec = KSVIEC.gop(state.viec, [next]); state.undo.delete(key); renderWork(); try { await pushViec(next); } catch (e) { toast('Đã khôi phục trên máy; chưa đồng bộ được.'); } }
  function toast(text, undo) { const old = $('#notice'); if (old) old.remove(); const n = document.createElement('div'); n.id = 'notice'; n.className = 'notice'; n.innerHTML = '<span>' + esc(text) + '</span>' + (undo ? '<button>↶ Hoàn tác</button>' : ''); document.body.appendChild(n); if (undo) n.querySelector('button').onclick = () => { undo(); n.remove(); }; setTimeout(() => n.remove(), 5000); }
  async function callAI(message) {
    const gemini = localStorage.getItem('kysoAppGeminiKey') || '', groq = localStorage.getItem('kysoAppGroqKey') || '';
    if (!gemini && !groq) throw new Error('Chưa có khoá AI');
    const patients = state.bn.map(b => String(b.giuong || '—') + ' · ' + String(b.ten || '')).join('\n');
    const prompt = 'Trích việc đi buồng. Chỉ trả JSON mảng [{"giuong":"","ten":"","loai":"raVien|mo|canLam|henKham","ngay":"YYYY-MM-DD","ghiChu":"","chac":true|false}]. Ngày không rõ (thứ 2, tuần sau) phải chac:false. Không suy diễn. Hôm nay ' + iso() + '.\nDanh sách BN:\n' + patients + '\nCâu BS: ' + message;
    if (gemini) {
      try { const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(gemini), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 2048 } }) }); if (!res.ok) throw new Error('Gemini ' + res.status); const json = await res.json(); return JSON.parse(json.candidates && json.candidates[0] && json.candidates[0].content.parts[0].text || '[]'); } catch (e) { if (!groq) throw e; }
    }
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + groq }, body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages: [{ role: 'system', content: 'Chỉ trả JSON hợp lệ.' }, { role: 'user', content: prompt }], temperature: 0, response_format: { type: 'json_object' } }) });
    if (!res.ok) throw new Error('Groq ' + res.status); const json = await res.json(), parsed = JSON.parse(json.choices[0].message.content); return Array.isArray(parsed) ? parsed : (parsed.viec || parsed.items || []);
  }
  function openChat() {
    $('#sheetRoot').innerHTML = '<div class="backdrop" id="chatBack"><section class="sheet chat" role="dialog" aria-modal="true" aria-label="Chat đi buồng"><div class="sh-h"><div><h2>Chat đi buồng</h2><span class="small muted">Việc rõ được lưu ngay; chỉ hỏi khi chưa chắc.</span></div><button class="icon-btn" id="closeChat" aria-label="Đóng">' + icon('close') + '</button></div><div class="chat-log" id="chatLog"><div class="bot">Gõ tự do, ví dụ: Lợi ra viện, Thắng làm CTM, Hạnh mai mổ.</div></div><div class="chat-input"><textarea id="chatText" rows="2" placeholder="Lợi ra viện, Thắng làm CTM…"></textarea><button class="btn primary" id="chatSend">Gửi</button></div></section></div>';
    $('#closeChat').onclick = () => { $('#sheetRoot').innerHTML = ''; }; $('#chatBack').onclick = e => { if (e.target.id === 'chatBack') $('#sheetRoot').innerHTML = ''; }; $('#chatSend').onclick = sendChat;
  }
  function chatLine(html, kind) { const d = document.createElement('div'); d.className = kind || 'bot'; d.innerHTML = html; $('#chatLog').appendChild(d); d.scrollIntoView({ block: 'end' }); return d; }
  async function sendChat() {
    const box = $('#chatText'), text = box.value.trim(); if (!text) return; box.value = ''; chatLine(esc(text), 'me');
    let rows; try { rows = doiChieuAI(await callAI(text), state.bn, iso()); } catch (e) { rows = tachCau(text, state.bn, iso()).map(r => Object.assign(r, { hopLe: !!r.loai && r.ung.length === 1 && r.chac })); }
    const clear = rows.filter(r => r.hopLe); const ask = rows.filter(r => !r.hopLe); if (clear.length) await saveChat(clear); if (ask.length) askChat(ask);
  }
  async function saveChat(rows) {
    const lan = String(Date.now()), made = [];
    for (const row of rows) { const bn = row.ung[0]; try { const v = KSVIEC.moi({ khoaBN: bn.khoa, giuong: bn.giuong, ten: bn.ten, loai: row.loai, ngay: row.ngay, ghiChu: row.ghiChu, nguon: 'chat', lan: lan }); state.viec = KSVIEC.gop(state.viec, [v]); made.push(v); await pushViec(v); } catch (e) { toast('Có việc chưa đồng bộ được.'); } }
    renderOverview(); renderWork(); chatLine('<b>✓ Đã lưu ' + made.length + ' việc</b> · <button data-undo-lan="' + esc(lan) + '">↶ Hoàn tác</button>', 'bot ok'); const btn = $('#chatLog').querySelector('[data-undo-lan="' + lan + '"]'); if (btn) btn.onclick = () => undoBatch(lan, btn);
  }
  async function undoBatch(lan, button) { const list = state.viec.filter(v => v.lan === lan && !v.xoa); for (const old of list) { const next = KSVIEC.xoa(old); state.viec = KSVIEC.gop(state.viec, [next]); try { await pushViec(next); } catch (e) {} } renderOverview(); renderWork(); button.textContent = 'Đã hoàn tác.'; button.disabled = true; }
  function askChat(rows) {
    rows.forEach((row, i) => { const title = !row.loai ? 'Chưa hiểu việc: “' + esc(row.cau) + '”' : !row.chac ? 'Chọn ngày cho ' + esc(row.cau || row.ghiChu) : row.ung.length > 1 ? 'Có ' + row.ung.length + ' BN trùng tên — chọn BN' : 'Không thấy BN khớp — chọn BN'; const d = chatLine('<b>' + title + '</b><div class="choices" data-ask="' + i + '"></div>', 'bot ask'); const choices = d.querySelector('.choices'); if (!row.loai) ['Ra viện', 'Mổ', 'Cần làm'].forEach((name, n) => { const b = document.createElement('button'); b.textContent = name; b.onclick = () => { row.loai = ['raVien', 'mo', 'canLam'][n]; askChat([row]); d.remove(); }; choices.appendChild(b); }); else if (!row.chac) Array.from({ length: 8 }, (_, n) => n).forEach(n => { const b = document.createElement('button'); const d8 = plusDay(iso(), n), dt = new Date(d8 + 'T00:00:00'); b.textContent = (n === 0 ? 'Hôm nay' : n === 1 ? 'Mai' : (dt.getDay() === 0 ? 'CN' : 'T' + (dt.getDay() + 1))) + ' ' + d8.slice(8, 10) + '/' + d8.slice(5, 7); b.onclick = () => { row.ngay = d8; row.chac = true; row.hopLe = row.ung.length === 1; d.remove(); if (row.hopLe) saveChat([row]); else askChat([row]); }; choices.appendChild(b); }); else (row.ung.length > 1 ? row.ung : state.bn).forEach(bn => {   // trùng tên: chỉ đưa các BN trùng
 const b = document.createElement('button'); b.textContent = 'G' + (bn.giuong || '—') + ' · ' + (bn.ten || ''); b.onclick = () => { row.ung = [bn]; row.hopLe = true; d.remove(); saveChat([row]); }; choices.appendChild(b); }); });
  }
  // 8.45 Claude (BS 12/12: "Làm gì có chuyện sai cũng vào được và đúng cũng vào đc") — chỉ vào sổ khi mật khẩu
  // mở được ÍT NHẤT 1 gói của máy khoa; sai → ở lại màn khoá, báo đỏ. Thử thêm bản bỏ khoảng trắng đầu/cuối và
  // bản chữ đầu viết thường (bàn phím iPhone hay tự viết hoa chữ đầu).
  async function thuMoSo(mk) {
    const thu = [mk, mk.trim(), mk.charAt(0).toLowerCase() + mk.slice(1), mk.trim().charAt(0).toLowerCase() + mk.trim().slice(1)].filter((x, i, a) => x.length >= 8 && a.indexOf(x) === i);
    let coSo = false;
    for (const m of thu) {
      const khoa = await KSMA.taoKhoa(m), docs = await firestoreList('/kysoApp/' + khoa.soId + '/may');
      for (const d of docs) { try { await KSMA.mo(khoa.khoa, (d.fields && d.fields.goi && d.fields.goi.stringValue) || ''); return { khoa, mk: m }; } catch (e) { coSo = true; } }
    }
    return { loi: coSo ? 'Mật khẩu sai.' : 'Mật khẩu sai — không có sổ nào ứng với mật khẩu này. Kiểm tra chữ hoa/thường, dấu, khoảng trắng; hoặc máy khoa chưa bấm Đẩy ngay.' };
  }
  async function openBook() {
    const msg = $('#lockmsg'), mk = $('#mk').value;
    msg.style.color = ''; msg.textContent = 'Đang kiểm tra mật khẩu…';
    if (mk.trim().length < 8) { msg.style.color = '#dc2626'; msg.textContent = 'Mật khẩu sổ cần ít nhất 8 ký tự.'; return; }
    try {
      const kq = await thuMoSo(mk);
      if (!kq.khoa) { msg.style.color = '#dc2626'; msg.textContent = '✕ ' + kq.loi; return; }
      state.khoa = kq.khoa; msg.textContent = '';
      if ($('#remember').checked) localStorage.setItem('kysoAppMk', kq.mk); else localStorage.removeItem('kysoAppMk');
      state.loc = state.toi ? 'mine' : 'all'; show('overview'); await load();
    } catch (e) { msg.style.color = '#dc2626'; msg.textContent = 'Không kiểm tra được — kiểm tra mạng (' + String(e.message || e) + ').'; }
  }
  if ($('#mkEye')) $('#mkEye').onclick = () => { const i = $('#mk'), hien = i.type === 'password'; i.type = hien ? 'text' : 'password'; $('#mkEye').textContent = hien ? '🙈 Ẩn' : '👁 Hiện'; };
  $('#open').onclick = openBook; $('#mk').addEventListener('keydown', e => { if (e.key === 'Enter') openBook(); }); $('#reload').onclick = load; $('#find').oninput = renderPatients;
  $('#filters').onclick = e => { const b = e.target.closest('button[data-f]'); if (b) { state.loc = b.dataset.f; renderPatients(); } }; $('nav').onclick = e => { const b = e.target.closest('button[data-page]'); if (b) show(b.dataset.page); };
  $('#me').onchange = e => { state.toi = e.target.value; localStorage.setItem('kysoAppMe', state.toi); state.loc = state.toi ? 'mine' : 'all'; renderOverview(); };
  $('#saveKeys').onclick = () => { localStorage.setItem('kysoAppGeminiKey', $('#geminiKey').value.trim()); localStorage.setItem('kysoAppGroqKey', $('#groqKey').value.trim()); toast('Đã lưu khoá trên máy này.'); };
  $('#clearKeys').onclick = () => { localStorage.removeItem('kysoAppGeminiKey'); localStorage.removeItem('kysoAppGroqKey'); renderSettings(); toast('Đã xoá khoá AI.'); };
  $('#forget').onclick = () => { localStorage.removeItem('kysoAppMk'); localStorage.removeItem('kysoAppMe'); state.khoa = null; state.toi = ''; state.bn = []; state.viec = []; $('#mk').value = ''; $('#remember').checked = false; show('lock'); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.khoa) load(); }); setInterval(() => { if (!document.hidden && state.khoa) load(); }, 60000);
  const saved = localStorage.getItem('kysoAppMk'); if (saved) { $('#mk').value = saved; $('#remember').checked = true; } if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  document.body.insertAdjacentHTML('beforeend', '<button class="chat-fab" id="openChat" aria-label="Chat đi buồng">' + icon('chat') + '</button>'); $('#openChat').onclick = openChat;
  goc.KYSO_WEB = { esc, gopMay, locBN, tachCau, doiChieuAI, buildOverview, buildWork };
})(typeof globalThis !== 'undefined' ? globalThis : self);
