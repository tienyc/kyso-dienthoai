// Bản dùng cho webapp; cùng giao thức với ../sotay-ma.js.
(function (g) {
  'use strict';
  var R = g.crypto && g.crypto.subtle ? g.crypto : null, C = R && R.subtle;
  var enc = new TextEncoder(), dec = new TextDecoder();
  function b64(u) { var s = ''; for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(s) { var t = atob(s), u = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; }
  async function base(matKhau) { var mk = String(matKhau || ''); if (mk.length < 8) throw new Error('Mật khẩu sổ cần ít nhất 8 ký tự'); if (!C) throw new Error('Trình duyệt không có WebCrypto'); return C.importKey('raw', enc.encode(mk.normalize('NFC')), 'PBKDF2', false, ['deriveBits', 'deriveKey']); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }
  async function taoKhoa(mk) { var k = await base(mk); var id = await C.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('kyso-so-id-v1'), iterations: 200000 }, k, 128); var khoa = await C.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('kyso-so-khoa-v1'), iterations: 310000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); return { soId: hex(id), khoa: khoa }; }
  async function dong(khoa, obj) { var iv = R.getRandomValues(new Uint8Array(12)); var ct = new Uint8Array(await C.encrypt({ name: 'AES-GCM', iv: iv }, khoa, enc.encode(JSON.stringify(obj)))); var out = new Uint8Array(12 + ct.length); out.set(iv, 0); out.set(ct, 12); return b64(out); }
  async function mo(khoa, chuoi) { var u; try { u = unb64(String(chuoi || '')); } catch (e) { throw new Error('Gói hỏng'); } if (u.length < 28) throw new Error('Gói hỏng'); try { return JSON.parse(dec.decode(await C.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, khoa, u.subarray(12)))); } catch (e) { throw new Error('Sai mật khẩu sổ hoặc gói hỏng'); } }
  g.KSMA = { taoKhoa: taoKhoa, dong: dong, mo: mo, MIN: 8 };
})(globalThis);
