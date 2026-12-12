// sotay-viec.js — kho "việc" dùng chung web điện thoại ⇄ thanh bên KÝ SỐ (bản 8.44, 12/12/2026).
// BS: "lợi ra viện, thắng làm CTM, hạnh mai mổ là nó đồng bộ lên công việc đồng thời đẩy lên addon để hiển thị ở thanh bên".
// Hàm thuần, không DOM, không mạng. Mỗi việc lưu thành 1 tài liệu Firestore kysoApp/{soId}/viec/{id}
// với { goi: KSMA.dong(khoa, viec), luc: viec.sua }. Gộp theo id, `sua` mới hơn thắng; xoá = đặt `xoa` (mốc),
// không xoá tài liệu, để máy khác không đẩy ngược việc đã xoá.
(function (goc) {
  'use strict';
  var LOAI = ['raVien', 'mo', 'canLam', 'henKham'];   // ra viện · mổ · cần làm (CTM, XQ, thay băng…) · lịch hẹn
  function now() { return Date.now(); }
  function idMoi() {
    var a = new Uint8Array(12), R = goc.crypto;
    if (R && R.getRandomValues) R.getRandomValues(a); else for (var i = 0; i < 12; i++) a[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(a, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
  }
  function chuoi(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }

  // Tạo việc mới. Bắt buộc có khoaBN (khoá BN trong gói chụp) và loai hợp lệ; thiếu → ném lỗi (không lưu việc mồ côi).
  function moi(o, luc) {
    o = o || {}; var t = +luc || now();
    var v = { id: idMoi(), khoaBN: chuoi(o.khoaBN), giuong: chuoi(o.giuong), ten: chuoi(o.ten), loai: chuoi(o.loai),
      ngay: chuoi(o.ngay), ghiChu: chuoi(o.ghiChu).slice(0, 300), nguon: o.nguon === 'thanhben' ? 'thanhben' : 'chat',
      may: chuoi(o.may), ai: chuoi(o.ai), lan: chuoi(o.lan), tao: t, sua: t, xong: 0, xoa: 0 };
    if (!v.khoaBN) throw new Error('Việc thiếu khoá BN');
    if (LOAI.indexOf(v.loai) < 0) throw new Error('Loại việc không hợp lệ: ' + v.loai);
    if (v.ngay && !/^\d{4}-\d{2}-\d{2}$/.test(v.ngay)) throw new Error('Ngày phải dạng YYYY-MM-DD');
    return v;
  }
  // Sửa → bản MỚI (không sửa tại chỗ), `sua` luôn tăng.
  function sua(v, patch, luc) {
    var t = Math.max(+luc || now(), (+v.sua || 0) + 1), x = Object.assign({}, v, patch || {});
    x.id = v.id; x.tao = v.tao; x.sua = t; return x;
  }
  function danhXong(v, xong, luc) { var t = +luc || now(); return sua(v, { xong: xong ? t : 0 }, t); }
  function xoa(v, luc) { var t = +luc || now(); return sua(v, { xoa: t }, t); }

  // Gộp nhiều danh sách (từ Firestore, từ máy) → mảng theo id, bản `sua` lớn hơn thắng; bằng nhau giữ bản có xoa/xong.
  function gop() {
    var m = new Map();
    Array.prototype.forEach.call(arguments, function (ds) {
      (ds || []).forEach(function (v) {
        if (!v || !v.id) return;
        var cu = m.get(v.id);
        if (!cu || (+v.sua || 0) > (+cu.sua || 0) || ((+v.sua || 0) === (+cu.sua || 0) && ((+v.xoa || 0) > (+cu.xoa || 0) || (+v.xong || 0) > (+cu.xong || 0)))) m.set(v.id, v);
      });
    });
    return Array.from(m.values());
  }
  function conHieuLuc(ds) { return (ds || []).filter(function (v) { return v && !v.xoa; }); }
  // Việc cần đẩy lên: có trong `moi` mà trên mây chưa có hoặc cũ hơn.
  function canDay(tren, moiDs) {
    var m = new Map((tren || []).map(function (v) { return [v.id, +v.sua || 0]; }));
    return (moiDs || []).filter(function (v) { return v && v.id && (+v.sua || 0) > (m.get(v.id) || 0); });
  }

  var KSVIEC = { LOAI: LOAI, idMoi: idMoi, moi: moi, sua: sua, danhXong: danhXong, xoa: xoa, gop: gop, conHieuLuc: conHieuLuc, canDay: canDay };
  goc.KSVIEC = KSVIEC;
  if (typeof module !== 'undefined' && module.exports) module.exports = KSVIEC;
})(typeof globalThis !== 'undefined' ? globalThis : self);
