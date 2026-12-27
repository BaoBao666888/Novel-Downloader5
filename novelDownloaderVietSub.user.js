/* eslint-env browser */
// ==UserScript==
// @name        novelDownloaderVietSub
// @description Menu Download Novel hoặc nhấp đúp vào cạnh trái của trang để hiển thị bảng điều khiển
// @version     3.5.448.29
// @author      dodying | BaoBao
// @namespace   https://github.com/BaoBao666888/Novel-Downloader5
// @supportURL  https://github.com/BaoBao666888/Novel-Downloader5/issues
// @icon        https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/Logo.png
// @downloadURL https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/novelDownloaderVietSub.user.js
// @updateURL   https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/novelDownloaderVietSub.user.js
// @require     https://cdnjs.cloudflare.com/ajax/libs/jquery/3.1.0/jquery.js

// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/download-vietnamese.js?v=1.3.4
// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/nd-console-panel.js?v=1.0.5
// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/nd-download-manager.js?v=1.0.10
// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/nd-file-save.js?v=1.0.1
// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/tools/nd-rule-editor/nd-rule-editor.js?v=1.1.1

// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/chs2cht.js
// @require     https://cdnjs.cloudflare.com/ajax/libs/jszip/3.0.0/jszip.min.js
// @require     https://cdnjs.cloudflare.com/ajax/libs/FileSaver.js/1.3.8/FileSaver.min.js
// @require     https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.0.0/crypto-js.min.js
// @require     https://cdn.jsdelivr.net/npm/opentype.js@1.3.4/dist/opentype.min.js

// @resource fontLib https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/SourceHanSansCN-Regular-Often.json


// @grant       GM_xmlhttpRequest
// @grant       unsafeWindow
// @grant       GM_setValue
// @grant       GM_getValue
// @grant       GM_registerMenuCommand
// @grant       GM_getResourceText
// @grant       GM_addValueChangeListener
// @grant       GM_openInTab
// @run-at      document-end
// @connect     *
// @include     *
// @noframes
// @connect     127.0.0.1
// @connect     localhost
// @connect     shuqireader.com
// ==/UserScript==

// ============================================================================
// Bundled CryptoJS & Source-Specific DES Helpers
// ============================================================================

!function (t, e) { "object" == typeof exports ? module.exports = exports = e() : "function" == typeof define && define.amd ? define([], e) : t.CryptoJS = e() }(this, function () { var h, t, e, r, i, n, f, o, s, c, a, l, d, m, x, b, H, z, A, u, p, _, v, y, g, B, w, k, S, C, D, E, R, M, F, P, W, O, I, U, K, X, L, j, N, T, q, Z, V, G, J, $, Q, Y, tt, et, rt, it, nt, ot, st, ct, at, ht, lt, ft, dt, ut, pt, _t, vt, yt, gt, Bt, wt, kt, St, bt = bt || function (l) { var t; if ("undefined" != typeof window && window.crypto && (t = window.crypto), !t && "undefined" != typeof window && window.msCrypto && (t = window.msCrypto), !t && "undefined" != typeof global && global.crypto && (t = global.crypto), !t && "function" == typeof require) try { t = require("crypto") } catch (t) { } function i() { if (t) { if ("function" == typeof t.getRandomValues) try { return t.getRandomValues(new Uint32Array(1))[0] } catch (t) { } if ("function" == typeof t.randomBytes) try { return t.randomBytes(4).readInt32LE() } catch (t) { } } throw new Error("Native crypto module could not be used to get secure random number.") } var r = Object.create || function (t) { var e; return n.prototype = t, e = new n, n.prototype = null, e }; function n() { } var e = {}, o = e.lib = {}, s = o.Base = { extend: function (t) { var e = r(this); return t && e.mixIn(t), e.hasOwnProperty("init") && this.init !== e.init || (e.init = function () { e.$super.init.apply(this, arguments) }), (e.init.prototype = e).$super = this, e }, create: function () { var t = this.extend(); return t.init.apply(t, arguments), t }, init: function () { }, mixIn: function (t) { for (var e in t) t.hasOwnProperty(e) && (this[e] = t[e]); t.hasOwnProperty("toString") && (this.toString = t.toString) }, clone: function () { return this.init.prototype.extend(this) } }, f = o.WordArray = s.extend({ init: function (t, e) { t = this.words = t || [], this.sigBytes = null != e ? e : 4 * t.length }, toString: function (t) { return (t || a).stringify(this) }, concat: function (t) { var e = this.words, r = t.words, i = this.sigBytes, n = t.sigBytes; if (this.clamp(), i % 4) for (var o = 0; o < n; o++) { var s = r[o >>> 2] >>> 24 - o % 4 * 8 & 255; e[i + o >>> 2] |= s << 24 - (i + o) % 4 * 8 } else for (o = 0; o < n; o += 4)e[i + o >>> 2] = r[o >>> 2]; return this.sigBytes += n, this }, clamp: function () { var t = this.words, e = this.sigBytes; t[e >>> 2] &= 4294967295 << 32 - e % 4 * 8, t.length = l.ceil(e / 4) }, clone: function () { var t = s.clone.call(this); return t.words = this.words.slice(0), t }, random: function (t) { for (var e = [], r = 0; r < t; r += 4)e.push(i()); return new f.init(e, t) } }), c = e.enc = {}, a = c.Hex = { stringify: function (t) { for (var e = t.words, r = t.sigBytes, i = [], n = 0; n < r; n++) { var o = e[n >>> 2] >>> 24 - n % 4 * 8 & 255; i.push((o >>> 4).toString(16)), i.push((15 & o).toString(16)) } return i.join("") }, parse: function (t) { for (var e = t.length, r = [], i = 0; i < e; i += 2)r[i >>> 3] |= parseInt(t.substr(i, 2), 16) << 24 - i % 8 * 4; return new f.init(r, e / 2) } }, h = c.Latin1 = { stringify: function (t) { for (var e = t.words, r = t.sigBytes, i = [], n = 0; n < r; n++) { var o = e[n >>> 2] >>> 24 - n % 4 * 8 & 255; i.push(String.fromCharCode(o)) } return i.join("") }, parse: function (t) { for (var e = t.length, r = [], i = 0; i < e; i++)r[i >>> 2] |= (255 & t.charCodeAt(i)) << 24 - i % 4 * 8; return new f.init(r, e) } }, d = c.Utf8 = { stringify: function (t) { try { return decodeURIComponent(escape(h.stringify(t))) } catch (t) { throw new Error("Malformed UTF-8 data") } }, parse: function (t) { return h.parse(unescape(encodeURIComponent(t))) } }, u = o.BufferedBlockAlgorithm = s.extend({ reset: function () { this._data = new f.init, this._nDataBytes = 0 }, _append: function (t) { "string" == typeof t && (t = d.parse(t)), this._data.concat(t), this._nDataBytes += t.sigBytes }, _process: function (t) { var e, r = this._data, i = r.words, n = r.sigBytes, o = this.blockSize, s = n / (4 * o), c = (s = t ? l.ceil(s) : l.max((0 | s) - this._minBufferSize, 0)) * o, a = l.min(4 * c, n); if (c) { for (var h = 0; h < c; h += o)this._doProcessBlock(i, h); e = i.splice(0, c), r.sigBytes -= a } return new f.init(e, a) }, clone: function () { var t = s.clone.call(this); return t._data = this._data.clone(), t }, _minBufferSize: 0 }), p = (o.Hasher = u.extend({ cfg: s.extend(), init: function (t) { this.cfg = this.cfg.extend(t), this.reset() }, reset: function () { u.reset.call(this), this._doReset() }, update: function (t) { return this._append(t), this._process(), this }, finalize: function (t) { return t && this._append(t), this._doFinalize() }, blockSize: 16, _createHelper: function (r) { return function (t, e) { return new r.init(e).finalize(t) } }, _createHmacHelper: function (r) { return function (t, e) { return new p.HMAC.init(r, e).finalize(t) } } }), e.algo = {}); return e }(Math); function mt(t, e, r) { return t ^ e ^ r } function xt(t, e, r) { return t & e | ~t & r } function Ht(t, e, r) { return (t | ~e) ^ r } function zt(t, e, r) { return t & r | e & ~r } function At(t, e, r) { return t ^ (e | ~r) } function Ct(t, e) { return t << e | t >>> 32 - e } function Dt(t, e, r, i) { var n, o = this._iv; o ? (n = o.slice(0), this._iv = void 0) : n = this._prevBlock, i.encryptBlock(n, 0); for (var s = 0; s < r; s++)t[e + s] ^= n[s] } function Et(t) { if (255 == (t >> 24 & 255)) { var e = t >> 16 & 255, r = t >> 8 & 255, i = 255 & t; 255 === e ? (e = 0, 255 === r ? (r = 0, 255 === i ? i = 0 : ++i) : ++r) : ++e, t = 0, t += e << 16, t += r << 8, t += i } else t += 1 << 24; return t } function Rt() { for (var t = this._X, e = this._C, r = 0; r < 8; r++)ft[r] = e[r]; e[0] = e[0] + 1295307597 + this._b | 0, e[1] = e[1] + 3545052371 + (e[0] >>> 0 < ft[0] >>> 0 ? 1 : 0) | 0, e[2] = e[2] + 886263092 + (e[1] >>> 0 < ft[1] >>> 0 ? 1 : 0) | 0, e[3] = e[3] + 1295307597 + (e[2] >>> 0 < ft[2] >>> 0 ? 1 : 0) | 0, e[4] = e[4] + 3545052371 + (e[3] >>> 0 < ft[3] >>> 0 ? 1 : 0) | 0, e[5] = e[5] + 886263092 + (e[4] >>> 0 < ft[4] >>> 0 ? 1 : 0) | 0, e[6] = e[6] + 1295307597 + (e[5] >>> 0 < ft[5] >>> 0 ? 1 : 0) | 0, e[7] = e[7] + 3545052371 + (e[6] >>> 0 < ft[6] >>> 0 ? 1 : 0) | 0, this._b = e[7] >>> 0 < ft[7] >>> 0 ? 1 : 0; for (r = 0; r < 8; r++) { var i = t[r] + e[r], n = 65535 & i, o = i >>> 16, s = ((n * n >>> 17) + n * o >>> 15) + o * o, c = ((4294901760 & i) * i | 0) + ((65535 & i) * i | 0); dt[r] = s ^ c } t[0] = dt[0] + (dt[7] << 16 | dt[7] >>> 16) + (dt[6] << 16 | dt[6] >>> 16) | 0, t[1] = dt[1] + (dt[0] << 8 | dt[0] >>> 24) + dt[7] | 0, t[2] = dt[2] + (dt[1] << 16 | dt[1] >>> 16) + (dt[0] << 16 | dt[0] >>> 16) | 0, t[3] = dt[3] + (dt[2] << 8 | dt[2] >>> 24) + dt[1] | 0, t[4] = dt[4] + (dt[3] << 16 | dt[3] >>> 16) + (dt[2] << 16 | dt[2] >>> 16) | 0, t[5] = dt[5] + (dt[4] << 8 | dt[4] >>> 24) + dt[3] | 0, t[6] = dt[6] + (dt[5] << 16 | dt[5] >>> 16) + (dt[4] << 16 | dt[4] >>> 16) | 0, t[7] = dt[7] + (dt[6] << 8 | dt[6] >>> 24) + dt[5] | 0 } function Mt() { for (var t = this._X, e = this._C, r = 0; r < 8; r++)wt[r] = e[r]; e[0] = e[0] + 1295307597 + this._b | 0, e[1] = e[1] + 3545052371 + (e[0] >>> 0 < wt[0] >>> 0 ? 1 : 0) | 0, e[2] = e[2] + 886263092 + (e[1] >>> 0 < wt[1] >>> 0 ? 1 : 0) | 0, e[3] = e[3] + 1295307597 + (e[2] >>> 0 < wt[2] >>> 0 ? 1 : 0) | 0, e[4] = e[4] + 3545052371 + (e[3] >>> 0 < wt[3] >>> 0 ? 1 : 0) | 0, e[5] = e[5] + 886263092 + (e[4] >>> 0 < wt[4] >>> 0 ? 1 : 0) | 0, e[6] = e[6] + 1295307597 + (e[5] >>> 0 < wt[5] >>> 0 ? 1 : 0) | 0, e[7] = e[7] + 3545052371 + (e[6] >>> 0 < wt[6] >>> 0 ? 1 : 0) | 0, this._b = e[7] >>> 0 < wt[7] >>> 0 ? 1 : 0; for (r = 0; r < 8; r++) { var i = t[r] + e[r], n = 65535 & i, o = i >>> 16, s = ((n * n >>> 17) + n * o >>> 15) + o * o, c = ((4294901760 & i) * i | 0) + ((65535 & i) * i | 0); kt[r] = s ^ c } t[0] = kt[0] + (kt[7] << 16 | kt[7] >>> 16) + (kt[6] << 16 | kt[6] >>> 16) | 0, t[1] = kt[1] + (kt[0] << 8 | kt[0] >>> 24) + kt[7] | 0, t[2] = kt[2] + (kt[1] << 16 | kt[1] >>> 16) + (kt[0] << 16 | kt[0] >>> 16) | 0, t[3] = kt[3] + (kt[2] << 8 | kt[2] >>> 24) + kt[1] | 0, t[4] = kt[4] + (kt[3] << 16 | kt[3] >>> 16) + (kt[2] << 16 | kt[2] >>> 16) | 0, t[5] = kt[5] + (kt[4] << 8 | kt[4] >>> 24) + kt[3] | 0, t[6] = kt[6] + (kt[5] << 16 | kt[5] >>> 16) + (kt[4] << 16 | kt[4] >>> 16) | 0, t[7] = kt[7] + (kt[6] << 8 | kt[6] >>> 24) + kt[5] | 0 } return h = bt.lib.WordArray, bt.enc.Base64 = { stringify: function (t) { var e = t.words, r = t.sigBytes, i = this._map; t.clamp(); for (var n = [], o = 0; o < r; o += 3)for (var s = (e[o >>> 2] >>> 24 - o % 4 * 8 & 255) << 16 | (e[o + 1 >>> 2] >>> 24 - (o + 1) % 4 * 8 & 255) << 8 | e[o + 2 >>> 2] >>> 24 - (o + 2) % 4 * 8 & 255, c = 0; c < 4 && o + .75 * c < r; c++)n.push(i.charAt(s >>> 6 * (3 - c) & 63)); var a = i.charAt(64); if (a) for (; n.length % 4;)n.push(a); return n.join("") }, parse: function (t) { var e = t.length, r = this._map, i = this._reverseMap; if (!i) { i = this._reverseMap = []; for (var n = 0; n < r.length; n++)i[r.charCodeAt(n)] = n } var o = r.charAt(64); if (o) { var s = t.indexOf(o); -1 !== s && (e = s) } return function (t, e, r) { for (var i = [], n = 0, o = 0; o < e; o++)if (o % 4) { var s = r[t.charCodeAt(o - 1)] << o % 4 * 2, c = r[t.charCodeAt(o)] >>> 6 - o % 4 * 2, a = s | c; i[n >>> 2] |= a << 24 - n % 4 * 8, n++ } return h.create(i, n) }(t, e, i) }, _map: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=" }, function (l) { var t = bt, e = t.lib, r = e.WordArray, i = e.Hasher, n = t.algo, H = []; !function () { for (var t = 0; t < 64; t++)H[t] = 4294967296 * l.abs(l.sin(t + 1)) | 0 }(); var o = n.MD5 = i.extend({ _doReset: function () { this._hash = new r.init([1732584193, 4023233417, 2562383102, 271733878]) }, _doProcessBlock: function (t, e) { for (var r = 0; r < 16; r++) { var i = e + r, n = t[i]; t[i] = 16711935 & (n << 8 | n >>> 24) | 4278255360 & (n << 24 | n >>> 8) } var o = this._hash.words, s = t[e + 0], c = t[e + 1], a = t[e + 2], h = t[e + 3], l = t[e + 4], f = t[e + 5], d = t[e + 6], u = t[e + 7], p = t[e + 8], _ = t[e + 9], v = t[e + 10], y = t[e + 11], g = t[e + 12], B = t[e + 13], w = t[e + 14], k = t[e + 15], S = o[0], m = o[1], x = o[2], b = o[3]; S = z(S, m, x, b, s, 7, H[0]), b = z(b, S, m, x, c, 12, H[1]), x = z(x, b, S, m, a, 17, H[2]), m = z(m, x, b, S, h, 22, H[3]), S = z(S, m, x, b, l, 7, H[4]), b = z(b, S, m, x, f, 12, H[5]), x = z(x, b, S, m, d, 17, H[6]), m = z(m, x, b, S, u, 22, H[7]), S = z(S, m, x, b, p, 7, H[8]), b = z(b, S, m, x, _, 12, H[9]), x = z(x, b, S, m, v, 17, H[10]), m = z(m, x, b, S, y, 22, H[11]), S = z(S, m, x, b, g, 7, H[12]), b = z(b, S, m, x, B, 12, H[13]), x = z(x, b, S, m, w, 17, H[14]), S = A(S, m = z(m, x, b, S, k, 22, H[15]), x, b, c, 5, H[16]), b = A(b, S, m, x, d, 9, H[17]), x = A(x, b, S, m, y, 14, H[18]), m = A(m, x, b, S, s, 20, H[19]), S = A(S, m, x, b, f, 5, H[20]), b = A(b, S, m, x, v, 9, H[21]), x = A(x, b, S, m, k, 14, H[22]), m = A(m, x, b, S, l, 20, H[23]), S = A(S, m, x, b, _, 5, H[24]), b = A(b, S, m, x, w, 9, H[25]), x = A(x, b, S, m, h, 14, H[26]), m = A(m, x, b, S, p, 20, H[27]), S = A(S, m, x, b, B, 5, H[28]), b = A(b, S, m, x, a, 9, H[29]), x = A(x, b, S, m, u, 14, H[30]), S = C(S, m = A(m, x, b, S, g, 20, H[31]), x, b, f, 4, H[32]), b = C(b, S, m, x, p, 11, H[33]), x = C(x, b, S, m, y, 16, H[34]), m = C(m, x, b, S, w, 23, H[35]), S = C(S, m, x, b, c, 4, H[36]), b = C(b, S, m, x, l, 11, H[37]), x = C(x, b, S, m, u, 16, H[38]), m = C(m, x, b, S, v, 23, H[39]), S = C(S, m, x, b, B, 4, H[40]), b = C(b, S, m, x, s, 11, H[41]), x = C(x, b, S, m, h, 16, H[42]), m = C(m, x, b, S, d, 23, H[43]), S = C(S, m, x, b, _, 4, H[44]), b = C(b, S, m, x, g, 11, H[45]), x = C(x, b, S, m, k, 16, H[46]), S = D(S, m = C(m, x, b, S, a, 23, H[47]), x, b, s, 6, H[48]), b = D(b, S, m, x, u, 10, H[49]), x = D(x, b, S, m, w, 15, H[50]), m = D(m, x, b, S, f, 21, H[51]), S = D(S, m, x, b, g, 6, H[52]), b = D(b, S, m, x, h, 10, H[53]), x = D(x, b, S, m, v, 15, H[54]), m = D(m, x, b, S, c, 21, H[55]), S = D(S, m, x, b, p, 6, H[56]), b = D(b, S, m, x, k, 10, H[57]), x = D(x, b, S, m, d, 15, H[58]), m = D(m, x, b, S, B, 21, H[59]), S = D(S, m, x, b, l, 6, H[60]), b = D(b, S, m, x, y, 10, H[61]), x = D(x, b, S, m, a, 15, H[62]), m = D(m, x, b, S, _, 21, H[63]), o[0] = o[0] + S | 0, o[1] = o[1] + m | 0, o[2] = o[2] + x | 0, o[3] = o[3] + b | 0 }, _doFinalize: function () { var t = this._data, e = t.words, r = 8 * this._nDataBytes, i = 8 * t.sigBytes; e[i >>> 5] |= 128 << 24 - i % 32; var n = l.floor(r / 4294967296), o = r; e[15 + (64 + i >>> 9 << 4)] = 16711935 & (n << 8 | n >>> 24) | 4278255360 & (n << 24 | n >>> 8), e[14 + (64 + i >>> 9 << 4)] = 16711935 & (o << 8 | o >>> 24) | 4278255360 & (o << 24 | o >>> 8), t.sigBytes = 4 * (e.length + 1), this._process(); for (var s = this._hash, c = s.words, a = 0; a < 4; a++) { var h = c[a]; c[a] = 16711935 & (h << 8 | h >>> 24) | 4278255360 & (h << 24 | h >>> 8) } return s }, clone: function () { var t = i.clone.call(this); return t._hash = this._hash.clone(), t } }); function z(t, e, r, i, n, o, s) { var c = t + (e & r | ~e & i) + n + s; return (c << o | c >>> 32 - o) + e } function A(t, e, r, i, n, o, s) { var c = t + (e & i | r & ~i) + n + s; return (c << o | c >>> 32 - o) + e } function C(t, e, r, i, n, o, s) { var c = t + (e ^ r ^ i) + n + s; return (c << o | c >>> 32 - o) + e } function D(t, e, r, i, n, o, s) { var c = t + (r ^ (e | ~i)) + n + s; return (c << o | c >>> 32 - o) + e } t.MD5 = i._createHelper(o), t.HmacMD5 = i._createHmacHelper(o) }(Math), e = (t = bt).lib, r = e.WordArray, i = e.Hasher, n = t.algo, f = [], o = n.SHA1 = i.extend({ _doReset: function () { this._hash = new r.init([1732584193, 4023233417, 2562383102, 271733878, 3285377520]) }, _doProcessBlock: function (t, e) { for (var r = this._hash.words, i = r[0], n = r[1], o = r[2], s = r[3], c = r[4], a = 0; a < 80; a++) { if (a < 16) f[a] = 0 | t[e + a]; else { var h = f[a - 3] ^ f[a - 8] ^ f[a - 14] ^ f[a - 16]; f[a] = h << 1 | h >>> 31 } var l = (i << 5 | i >>> 27) + c + f[a]; l += a < 20 ? 1518500249 + (n & o | ~n & s) : a < 40 ? 1859775393 + (n ^ o ^ s) : a < 60 ? (n & o | n & s | o & s) - 1894007588 : (n ^ o ^ s) - 899497514, c = s, s = o, o = n << 30 | n >>> 2, n = i, i = l } r[0] = r[0] + i | 0, r[1] = r[1] + n | 0, r[2] = r[2] + o | 0, r[3] = r[3] + s | 0, r[4] = r[4] + c | 0 }, _doFinalize: function () { var t = this._data, e = t.words, r = 8 * this._nDataBytes, i = 8 * t.sigBytes; return e[i >>> 5] |= 128 << 24 - i % 32, e[14 + (64 + i >>> 9 << 4)] = Math.floor(r / 4294967296), e[15 + (64 + i >>> 9 << 4)] = r, t.sigBytes = 4 * e.length, this._process(), this._hash }, clone: function () { var t = i.clone.call(this); return t._hash = this._hash.clone(), t } }), t.SHA1 = i._createHelper(o), t.HmacSHA1 = i._createHmacHelper(o), function (n) { var t = bt, e = t.lib, r = e.WordArray, i = e.Hasher, o = t.algo, s = [], B = []; !function () { function t(t) { for (var e = n.sqrt(t), r = 2; r <= e; r++)if (!(t % r)) return; return 1 } function e(t) { return 4294967296 * (t - (0 | t)) | 0 } for (var r = 2, i = 0; i < 64;)t(r) && (i < 8 && (s[i] = e(n.pow(r, .5))), B[i] = e(n.pow(r, 1 / 3)), i++), r++ }(); var w = [], c = o.SHA256 = i.extend({ _doReset: function () { this._hash = new r.init(s.slice(0)) }, _doProcessBlock: function (t, e) { for (var r = this._hash.words, i = r[0], n = r[1], o = r[2], s = r[3], c = r[4], a = r[5], h = r[6], l = r[7], f = 0; f < 64; f++) { if (f < 16) w[f] = 0 | t[e + f]; else { var d = w[f - 15], u = (d << 25 | d >>> 7) ^ (d << 14 | d >>> 18) ^ d >>> 3, p = w[f - 2], _ = (p << 15 | p >>> 17) ^ (p << 13 | p >>> 19) ^ p >>> 10; w[f] = u + w[f - 7] + _ + w[f - 16] } var v = i & n ^ i & o ^ n & o, y = (i << 30 | i >>> 2) ^ (i << 19 | i >>> 13) ^ (i << 10 | i >>> 22), g = l + ((c << 26 | c >>> 6) ^ (c << 21 | c >>> 11) ^ (c << 7 | c >>> 25)) + (c & a ^ ~c & h) + B[f] + w[f]; l = h, h = a, a = c, c = s + g | 0, s = o, o = n, n = i, i = g + (y + v) | 0 } r[0] = r[0] + i | 0, r[1] = r[1] + n | 0, r[2] = r[2] + o | 0, r[3] = r[3] + s | 0, r[4] = r[4] + c | 0, r[5] = r[5] + a | 0, r[6] = r[6] + h | 0, r[7] = r[7] + l | 0 }, _doFinalize: function () { var t = this._data, e = t.words, r = 8 * this._nDataBytes, i = 8 * t.sigBytes; return e[i >>> 5] |= 128 << 24 - i % 32, e[14 + (64 + i >>> 9 << 4)] = n.floor(r / 4294967296), e[15 + (64 + i >>> 9 << 4)] = r, t.sigBytes = 4 * e.length, this._process(), this._hash }, clone: function () { var t = i.clone.call(this); return t._hash = this._hash.clone(), t } }); t.SHA256 = i._createHelper(c), t.HmacSHA256 = i._createHmacHelper(c) }(Math), function () { var n = bt.lib.WordArray, t = bt.enc; t.Utf16 = t.Utf16BE = { stringify: function (t) { for (var e = t.words, r = t.sigBytes, i = [], n = 0; n < r; n += 2) { var o = e[n >>> 2] >>> 16 - n % 4 * 8 & 65535; i.push(String.fromCharCode(o)) } return i.join("") }, parse: function (t) { for (var e = t.length, r = [], i = 0; i < e; i++)r[i >>> 1] |= t.charCodeAt(i) << 16 - i % 2 * 16; return n.create(r, 2 * e) } }; function s(t) { return t << 8 & 4278255360 | t >>> 8 & 16711935 } t.Utf16LE = { stringify: function (t) { for (var e = t.words, r = t.sigBytes, i = [], n = 0; n < r; n += 2) { var o = s(e[n >>> 2] >>> 16 - n % 4 * 8 & 65535); i.push(String.fromCharCode(o)) } return i.join("") }, parse: function (t) { for (var e = t.length, r = [], i = 0; i < e; i++)r[i >>> 1] |= s(t.charCodeAt(i) << 16 - i % 2 * 16); return n.create(r, 2 * e) } } }(), function () { if ("function" == typeof ArrayBuffer) { var t = bt.lib.WordArray, n = t.init; (t.init = function (t) { if (t instanceof ArrayBuffer && (t = new Uint8Array(t)), (t instanceof Int8Array || "undefined" != typeof Uint8ClampedArray && t instanceof Uint8ClampedArray || t instanceof Int16Array || t instanceof Uint16Array || t instanceof Int32Array || t instanceof Uint32Array || t instanceof Float32Array || t instanceof Float64Array) && (t = new Uint8Array(t.buffer, t.byteOffset, t.byteLength)), t instanceof Uint8Array) { for (var e = t.byteLength, r = [], i = 0; i < e; i++)r[i >>> 2] |= t[i] << 24 - i % 4 * 8; n.call(this, r, e) } else n.apply(this, arguments) }).prototype = t } }(), Math, c = (s = bt).lib, a = c.WordArray, l = c.Hasher, d = s.algo, m = a.create([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 7, 4, 13, 1, 10, 6, 15, 3, 12, 0, 9, 5, 2, 14, 11, 8, 3, 10, 14, 4, 9, 15, 8, 1, 2, 7, 0, 6, 13, 11, 5, 12, 1, 9, 11, 10, 0, 8, 12, 4, 13, 3, 7, 15, 14, 5, 6, 2, 4, 0, 5, 9, 7, 12, 2, 10, 14, 1, 3, 8, 11, 6, 15, 13]), x = a.create([5, 14, 7, 0, 9, 2, 11, 4, 13, 6, 15, 8, 1, 10, 3, 12, 6, 11, 3, 7, 0, 13, 5, 10, 14, 15, 8, 12, 4, 9, 1, 2, 15, 5, 1, 3, 7, 14, 6, 9, 11, 8, 12, 2, 10, 0, 4, 13, 8, 6, 4, 1, 3, 11, 15, 0, 5, 12, 2, 13, 9, 7, 10, 14, 12, 15, 10, 4, 1, 5, 8, 7, 6, 2, 13, 14, 0, 3, 9, 11]), b = a.create([11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8, 7, 6, 8, 13, 11, 9, 7, 15, 7, 12, 15, 9, 11, 7, 13, 12, 11, 13, 6, 7, 14, 9, 13, 15, 14, 8, 13, 6, 5, 12, 7, 5, 11, 12, 14, 15, 14, 15, 9, 8, 9, 14, 5, 6, 8, 6, 5, 12, 9, 15, 5, 11, 6, 8, 13, 12, 5, 12, 13, 14, 11, 8, 5, 6]), H = a.create([8, 9, 9, 11, 13, 15, 15, 5, 7, 7, 8, 11, 14, 14, 12, 6, 9, 13, 15, 7, 12, 8, 9, 11, 7, 7, 12, 7, 6, 15, 13, 11, 9, 7, 15, 11, 8, 6, 6, 14, 12, 13, 5, 14, 13, 13, 7, 5, 15, 5, 8, 11, 14, 14, 6, 14, 6, 9, 12, 9, 12, 5, 15, 8, 8, 5, 12, 9, 12, 5, 14, 6, 8, 13, 6, 5, 15, 13, 11, 11]), z = a.create([0, 1518500249, 1859775393, 2400959708, 2840853838]), A = a.create([1352829926, 1548603684, 1836072691, 2053994217, 0]), u = d.RIPEMD160 = l.extend({ _doReset: function () { this._hash = a.create([1732584193, 4023233417, 2562383102, 271733878, 3285377520]) }, _doProcessBlock: function (t, e) { for (var r = 0; r < 16; r++) { var i = e + r, n = t[i]; t[i] = 16711935 & (n << 8 | n >>> 24) | 4278255360 & (n << 24 | n >>> 8) } var o, s, c, a, h, l, f, d, u, p, _, v = this._hash.words, y = z.words, g = A.words, B = m.words, w = x.words, k = b.words, S = H.words; l = o = v[0], f = s = v[1], d = c = v[2], u = a = v[3], p = h = v[4]; for (r = 0; r < 80; r += 1)_ = o + t[e + B[r]] | 0, _ += r < 16 ? mt(s, c, a) + y[0] : r < 32 ? xt(s, c, a) + y[1] : r < 48 ? Ht(s, c, a) + y[2] : r < 64 ? zt(s, c, a) + y[3] : At(s, c, a) + y[4], _ = (_ = Ct(_ |= 0, k[r])) + h | 0, o = h, h = a, a = Ct(c, 10), c = s, s = _, _ = l + t[e + w[r]] | 0, _ += r < 16 ? At(f, d, u) + g[0] : r < 32 ? zt(f, d, u) + g[1] : r < 48 ? Ht(f, d, u) + g[2] : r < 64 ? xt(f, d, u) + g[3] : mt(f, d, u) + g[4], _ = (_ = Ct(_ |= 0, S[r])) + p | 0, l = p, p = u, u = Ct(d, 10), d = f, f = _; _ = v[1] + c + u | 0, v[1] = v[2] + a + p | 0, v[2] = v[3] + h + l | 0, v[3] = v[4] + o + f | 0, v[4] = v[0] + s + d | 0, v[0] = _ }, _doFinalize: function () { var t = this._data, e = t.words, r = 8 * this._nDataBytes, i = 8 * t.sigBytes; e[i >>> 5] |= 128 << 24 - i % 32, e[14 + (64 + i >>> 9 << 4)] = 16711935 & (r << 8 | r >>> 24) | 4278255360 & (r << 24 | r >>> 8), t.sigBytes = 4 * (e.length + 1), this._process(); for (var n = this._hash, o = n.words, s = 0; s < 5; s++) { var c = o[s]; o[s] = 16711935 & (c << 8 | c >>> 24) | 4278255360 & (c << 24 | c >>> 8) } return n }, clone: function () { var t = l.clone.call(this); return t._hash = this._hash.clone(), t } }), s.RIPEMD160 = l._createHelper(u), s.HmacRIPEMD160 = l._createHmacHelper(u), p = bt.lib.Base, _ = bt.enc.Utf8, bt.algo.HMAC = p.extend({ init: function (t, e) { t = this._hasher = new t.init, "string" == typeof e && (e = _.parse(e)); var r = t.blockSize, i = 4 * r; e.sigBytes > i && (e = t.finalize(e)), e.clamp(); for (var n = this._oKey = e.clone(), o = this._iKey = e.clone(), s = n.words, c = o.words, a = 0; a < r; a++)s[a] ^= 1549556828, c[a] ^= 909522486; n.sigBytes = o.sigBytes = i, this.reset() }, reset: function () { var t = this._hasher; t.reset(), t.update(this._iKey) }, update: function (t) { return this._hasher.update(t), this }, finalize: function (t) { var e = this._hasher, r = e.finalize(t); return e.reset(), e.finalize(this._oKey.clone().concat(r)) } }), y = (v = bt).lib, g = y.Base, B = y.WordArray, w = v.algo, k = w.SHA1, S = w.HMAC, C = w.PBKDF2 = g.extend({ cfg: g.extend({ keySize: 4, hasher: k, iterations: 1 }), init: function (t) { this.cfg = this.cfg.extend(t) }, compute: function (t, e) { for (var r = this.cfg, i = S.create(r.hasher, t), n = B.create(), o = B.create([1]), s = n.words, c = o.words, a = r.keySize, h = r.iterations; s.length < a;) { var l = i.update(e).finalize(o); i.reset(); for (var f = l.words, d = f.length, u = l, p = 1; p < h; p++) { u = i.finalize(u), i.reset(); for (var _ = u.words, v = 0; v < d; v++)f[v] ^= _[v] } n.concat(l), c[0]++ } return n.sigBytes = 4 * a, n } }), v.PBKDF2 = function (t, e, r) { return C.create(r).compute(t, e) }, E = (D = bt).lib, R = E.Base, M = E.WordArray, F = D.algo, P = F.MD5, W = F.EvpKDF = R.extend({ cfg: R.extend({ keySize: 4, hasher: P, iterations: 1 }), init: function (t) { this.cfg = this.cfg.extend(t) }, compute: function (t, e) { for (var r, i = this.cfg, n = i.hasher.create(), o = M.create(), s = o.words, c = i.keySize, a = i.iterations; s.length < c;) { r && n.update(r), r = n.update(t).finalize(e), n.reset(); for (var h = 1; h < a; h++)r = n.finalize(r), n.reset(); o.concat(r) } return o.sigBytes = 4 * c, o } }), D.EvpKDF = function (t, e, r) { return W.create(r).compute(t, e) }, I = (O = bt).lib.WordArray, U = O.algo, K = U.SHA256, X = U.SHA224 = K.extend({ _doReset: function () { this._hash = new I.init([3238371032, 914150663, 812702999, 4144912697, 4290775857, 1750603025, 1694076839, 3204075428]) }, _doFinalize: function () { var t = K._doFinalize.call(this); return t.sigBytes -= 4, t } }), O.SHA224 = K._createHelper(X), O.HmacSHA224 = K._createHmacHelper(X), L = bt.lib, j = L.Base, N = L.WordArray, (T = bt.x64 = {}).Word = j.extend({ init: function (t, e) { this.high = t, this.low = e } }), T.WordArray = j.extend({ init: function (t, e) { t = this.words = t || [], this.sigBytes = null != e ? e : 8 * t.length }, toX32: function () { for (var t = this.words, e = t.length, r = [], i = 0; i < e; i++) { var n = t[i]; r.push(n.high), r.push(n.low) } return N.create(r, this.sigBytes) }, clone: function () { for (var t = j.clone.call(this), e = t.words = this.words.slice(0), r = e.length, i = 0; i < r; i++)e[i] = e[i].clone(); return t } }), function (d) { var t = bt, e = t.lib, u = e.WordArray, i = e.Hasher, l = t.x64.Word, r = t.algo, C = [], D = [], E = []; !function () { for (var t = 1, e = 0, r = 0; r < 24; r++) { C[t + 5 * e] = (r + 1) * (r + 2) / 2 % 64; var i = (2 * t + 3 * e) % 5; t = e % 5, e = i } for (t = 0; t < 5; t++)for (e = 0; e < 5; e++)D[t + 5 * e] = e + (2 * t + 3 * e) % 5 * 5; for (var n = 1, o = 0; o < 24; o++) { for (var s = 0, c = 0, a = 0; a < 7; a++) { if (1 & n) { var h = (1 << a) - 1; h < 32 ? c ^= 1 << h : s ^= 1 << h - 32 } 128 & n ? n = n << 1 ^ 113 : n <<= 1 } E[o] = l.create(s, c) } }(); var R = []; !function () { for (var t = 0; t < 25; t++)R[t] = l.create() }(); var n = r.SHA3 = i.extend({ cfg: i.cfg.extend({ outputLength: 512 }), _doReset: function () { for (var t = this._state = [], e = 0; e < 25; e++)t[e] = new l.init; this.blockSize = (1600 - 2 * this.cfg.outputLength) / 32 }, _doProcessBlock: function (t, e) { for (var r = this._state, i = this.blockSize / 2, n = 0; n < i; n++) { var o = t[e + 2 * n], s = t[e + 2 * n + 1]; o = 16711935 & (o << 8 | o >>> 24) | 4278255360 & (o << 24 | o >>> 8), s = 16711935 & (s << 8 | s >>> 24) | 4278255360 & (s << 24 | s >>> 8), (x = r[n]).high ^= s, x.low ^= o } for (var c = 0; c < 24; c++) { for (var a = 0; a < 5; a++) { for (var h = 0, l = 0, f = 0; f < 5; f++) { h ^= (x = r[a + 5 * f]).high, l ^= x.low } var d = R[a]; d.high = h, d.low = l } for (a = 0; a < 5; a++) { var u = R[(a + 4) % 5], p = R[(a + 1) % 5], _ = p.high, v = p.low; for (h = u.high ^ (_ << 1 | v >>> 31), l = u.low ^ (v << 1 | _ >>> 31), f = 0; f < 5; f++) { (x = r[a + 5 * f]).high ^= h, x.low ^= l } } for (var y = 1; y < 25; y++) { var g = (x = r[y]).high, B = x.low, w = C[y]; l = w < 32 ? (h = g << w | B >>> 32 - w, B << w | g >>> 32 - w) : (h = B << w - 32 | g >>> 64 - w, g << w - 32 | B >>> 64 - w); var k = R[D[y]]; k.high = h, k.low = l } var S = R[0], m = r[0]; S.high = m.high, S.low = m.low; for (a = 0; a < 5; a++)for (f = 0; f < 5; f++) { var x = r[y = a + 5 * f], b = R[y], H = R[(a + 1) % 5 + 5 * f], z = R[(a + 2) % 5 + 5 * f]; x.high = b.high ^ ~H.high & z.high, x.low = b.low ^ ~H.low & z.low } x = r[0]; var A = E[c]; x.high ^= A.high, x.low ^= A.low } }, _doFinalize: function () { var t = this._data, e = t.words, r = (this._nDataBytes, 8 * t.sigBytes), i = 32 * this.blockSize; e[r >>> 5] |= 1 << 24 - r % 32, e[(d.ceil((1 + r) / i) * i >>> 5) - 1] |= 128, t.sigBytes = 4 * e.length, this._process(); for (var n = this._state, o = this.cfg.outputLength / 8, s = o / 8, c = [], a = 0; a < s; a++) { var h = n[a], l = h.high, f = h.low; l = 16711935 & (l << 8 | l >>> 24) | 4278255360 & (l << 24 | l >>> 8), f = 16711935 & (f << 8 | f >>> 24) | 4278255360 & (f << 24 | f >>> 8), c.push(f), c.push(l) } return new u.init(c, o) }, clone: function () { for (var t = i.clone.call(this), e = t._state = this._state.slice(0), r = 0; r < 25; r++)e[r] = e[r].clone(); return t } }); t.SHA3 = i._createHelper(n), t.HmacSHA3 = i._createHmacHelper(n) }(Math), function () { var t = bt, e = t.lib.Hasher, r = t.x64, i = r.Word, n = r.WordArray, o = t.algo; function s() { return i.create.apply(i, arguments) } var mt = [s(1116352408, 3609767458), s(1899447441, 602891725), s(3049323471, 3964484399), s(3921009573, 2173295548), s(961987163, 4081628472), s(1508970993, 3053834265), s(2453635748, 2937671579), s(2870763221, 3664609560), s(3624381080, 2734883394), s(310598401, 1164996542), s(607225278, 1323610764), s(1426881987, 3590304994), s(1925078388, 4068182383), s(2162078206, 991336113), s(2614888103, 633803317), s(3248222580, 3479774868), s(3835390401, 2666613458), s(4022224774, 944711139), s(264347078, 2341262773), s(604807628, 2007800933), s(770255983, 1495990901), s(1249150122, 1856431235), s(1555081692, 3175218132), s(1996064986, 2198950837), s(2554220882, 3999719339), s(2821834349, 766784016), s(2952996808, 2566594879), s(3210313671, 3203337956), s(3336571891, 1034457026), s(3584528711, 2466948901), s(113926993, 3758326383), s(338241895, 168717936), s(666307205, 1188179964), s(773529912, 1546045734), s(1294757372, 1522805485), s(1396182291, 2643833823), s(1695183700, 2343527390), s(1986661051, 1014477480), s(2177026350, 1206759142), s(2456956037, 344077627), s(2730485921, 1290863460), s(2820302411, 3158454273), s(3259730800, 3505952657), s(3345764771, 106217008), s(3516065817, 3606008344), s(3600352804, 1432725776), s(4094571909, 1467031594), s(275423344, 851169720), s(430227734, 3100823752), s(506948616, 1363258195), s(659060556, 3750685593), s(883997877, 3785050280), s(958139571, 3318307427), s(1322822218, 3812723403), s(1537002063, 2003034995), s(1747873779, 3602036899), s(1955562222, 1575990012), s(2024104815, 1125592928), s(2227730452, 2716904306), s(2361852424, 442776044), s(2428436474, 593698344), s(2756734187, 3733110249), s(3204031479, 2999351573), s(3329325298, 3815920427), s(3391569614, 3928383900), s(3515267271, 566280711), s(3940187606, 3454069534), s(4118630271, 4000239992), s(116418474, 1914138554), s(174292421, 2731055270), s(289380356, 3203993006), s(460393269, 320620315), s(685471733, 587496836), s(852142971, 1086792851), s(1017036298, 365543100), s(1126000580, 2618297676), s(1288033470, 3409855158), s(1501505948, 4234509866), s(1607167915, 987167468), s(1816402316, 1246189591)], xt = []; !function () { for (var t = 0; t < 80; t++)xt[t] = s() }(); var c = o.SHA512 = e.extend({ _doReset: function () { this._hash = new n.init([new i.init(1779033703, 4089235720), new i.init(3144134277, 2227873595), new i.init(1013904242, 4271175723), new i.init(2773480762, 1595750129), new i.init(1359893119, 2917565137), new i.init(2600822924, 725511199), new i.init(528734635, 4215389547), new i.init(1541459225, 327033209)]) }, _doProcessBlock: function (t, e) { for (var r = this._hash.words, i = r[0], n = r[1], o = r[2], s = r[3], c = r[4], a = r[5], h = r[6], l = r[7], f = i.high, d = i.low, u = n.high, p = n.low, _ = o.high, v = o.low, y = s.high, g = s.low, B = c.high, w = c.low, k = a.high, S = a.low, m = h.high, x = h.low, b = l.high, H = l.low, z = f, A = d, C = u, D = p, E = _, R = v, M = y, F = g, P = B, W = w, O = k, I = S, U = m, K = x, X = b, L = H, j = 0; j < 80; j++) { var N, T, q = xt[j]; if (j < 16) T = q.high = 0 | t[e + 2 * j], N = q.low = 0 | t[e + 2 * j + 1]; else { var Z = xt[j - 15], V = Z.high, G = Z.low, J = (V >>> 1 | G << 31) ^ (V >>> 8 | G << 24) ^ V >>> 7, $ = (G >>> 1 | V << 31) ^ (G >>> 8 | V << 24) ^ (G >>> 7 | V << 25), Q = xt[j - 2], Y = Q.high, tt = Q.low, et = (Y >>> 19 | tt << 13) ^ (Y << 3 | tt >>> 29) ^ Y >>> 6, rt = (tt >>> 19 | Y << 13) ^ (tt << 3 | Y >>> 29) ^ (tt >>> 6 | Y << 26), it = xt[j - 7], nt = it.high, ot = it.low, st = xt[j - 16], ct = st.high, at = st.low; T = (T = (T = J + nt + ((N = $ + ot) >>> 0 < $ >>> 0 ? 1 : 0)) + et + ((N += rt) >>> 0 < rt >>> 0 ? 1 : 0)) + ct + ((N += at) >>> 0 < at >>> 0 ? 1 : 0), q.high = T, q.low = N } var ht, lt = P & O ^ ~P & U, ft = W & I ^ ~W & K, dt = z & C ^ z & E ^ C & E, ut = A & D ^ A & R ^ D & R, pt = (z >>> 28 | A << 4) ^ (z << 30 | A >>> 2) ^ (z << 25 | A >>> 7), _t = (A >>> 28 | z << 4) ^ (A << 30 | z >>> 2) ^ (A << 25 | z >>> 7), vt = (P >>> 14 | W << 18) ^ (P >>> 18 | W << 14) ^ (P << 23 | W >>> 9), yt = (W >>> 14 | P << 18) ^ (W >>> 18 | P << 14) ^ (W << 23 | P >>> 9), gt = mt[j], Bt = gt.high, wt = gt.low, kt = X + vt + ((ht = L + yt) >>> 0 < L >>> 0 ? 1 : 0), St = _t + ut; X = U, L = K, U = O, K = I, O = P, I = W, P = M + (kt = (kt = (kt = kt + lt + ((ht = ht + ft) >>> 0 < ft >>> 0 ? 1 : 0)) + Bt + ((ht = ht + wt) >>> 0 < wt >>> 0 ? 1 : 0)) + T + ((ht = ht + N) >>> 0 < N >>> 0 ? 1 : 0)) + ((W = F + ht | 0) >>> 0 < F >>> 0 ? 1 : 0) | 0, M = E, F = R, E = C, R = D, C = z, D = A, z = kt + (pt + dt + (St >>> 0 < _t >>> 0 ? 1 : 0)) + ((A = ht + St | 0) >>> 0 < ht >>> 0 ? 1 : 0) | 0 } d = i.low = d + A, i.high = f + z + (d >>> 0 < A >>> 0 ? 1 : 0), p = n.low = p + D, n.high = u + C + (p >>> 0 < D >>> 0 ? 1 : 0), v = o.low = v + R, o.high = _ + E + (v >>> 0 < R >>> 0 ? 1 : 0), g = s.low = g + F, s.high = y + M + (g >>> 0 < F >>> 0 ? 1 : 0), w = c.low = w + W, c.high = B + P + (w >>> 0 < W >>> 0 ? 1 : 0), S = a.low = S + I, a.high = k + O + (S >>> 0 < I >>> 0 ? 1 : 0), x = h.low = x + K, h.high = m + U + (x >>> 0 < K >>> 0 ? 1 : 0), H = l.low = H + L, l.high = b + X + (H >>> 0 < L >>> 0 ? 1 : 0) }, _doFinalize: function () { var t = this._data, e = t.words, r = 8 * this._nDataBytes, i = 8 * t.sigBytes; return e[i >>> 5] |= 128 << 24 - i % 32, e[30 + (128 + i >>> 10 << 5)] = Math.floor(r / 4294967296), e[31 + (128 + i >>> 10 << 5)] = r, t.sigBytes = 4 * e.length, this._process(), this._hash.toX32() }, clone: function () { var t = e.clone.call(this); return t._hash = this._hash.clone(), t }, blockSize: 32 }); t.SHA512 = e._createHelper(c), t.HmacSHA512 = e._createHmacHelper(c) }(), Z = (q = bt).x64, V = Z.Word, G = Z.WordArray, J = q.algo, $ = J.SHA512, Q = J.SHA384 = $.extend({ _doReset: function () { this._hash = new G.init([new V.init(3418070365, 3238371032), new V.init(1654270250, 914150663), new V.init(2438529370, 812702999), new V.init(355462360, 4144912697), new V.init(1731405415, 4290775857), new V.init(2394180231, 1750603025), new V.init(3675008525, 1694076839), new V.init(1203062813, 3204075428)]) }, _doFinalize: function () { var t = $._doFinalize.call(this); return t.sigBytes -= 16, t } }), q.SHA384 = $._createHelper(Q), q.HmacSHA384 = $._createHmacHelper(Q), bt.lib.Cipher || function () { var t = bt, e = t.lib, r = e.Base, a = e.WordArray, i = e.BufferedBlockAlgorithm, n = t.enc, o = (n.Utf8, n.Base64), s = t.algo.EvpKDF, c = e.Cipher = i.extend({ cfg: r.extend(), createEncryptor: function (t, e) { return this.create(this._ENC_XFORM_MODE, t, e) }, createDecryptor: function (t, e) { return this.create(this._DEC_XFORM_MODE, t, e) }, init: function (t, e, r) { this.cfg = this.cfg.extend(r), this._xformMode = t, this._key = e, this.reset() }, reset: function () { i.reset.call(this), this._doReset() }, process: function (t) { return this._append(t), this._process() }, finalize: function (t) { return t && this._append(t), this._doFinalize() }, keySize: 4, ivSize: 4, _ENC_XFORM_MODE: 1, _DEC_XFORM_MODE: 2, _createHelper: function (i) { return { encrypt: function (t, e, r) { return h(e).encrypt(i, t, e, r) }, decrypt: function (t, e, r) { return h(e).decrypt(i, t, e, r) } } } }); function h(t) { return "string" == typeof t ? w : g } e.StreamCipher = c.extend({ _doFinalize: function () { return this._process(!0) }, blockSize: 1 }); var l, f = t.mode = {}, d = e.BlockCipherMode = r.extend({ createEncryptor: function (t, e) { return this.Encryptor.create(t, e) }, createDecryptor: function (t, e) { return this.Decryptor.create(t, e) }, init: function (t, e) { this._cipher = t, this._iv = e } }), u = f.CBC = ((l = d.extend()).Encryptor = l.extend({ processBlock: function (t, e) { var r = this._cipher, i = r.blockSize; p.call(this, t, e, i), r.encryptBlock(t, e), this._prevBlock = t.slice(e, e + i) } }), l.Decryptor = l.extend({ processBlock: function (t, e) { var r = this._cipher, i = r.blockSize, n = t.slice(e, e + i); r.decryptBlock(t, e), p.call(this, t, e, i), this._prevBlock = n } }), l); function p(t, e, r) { var i, n = this._iv; n ? (i = n, this._iv = void 0) : i = this._prevBlock; for (var o = 0; o < r; o++)t[e + o] ^= i[o] } var _ = (t.pad = {}).Pkcs7 = { pad: function (t, e) { for (var r = 4 * e, i = r - t.sigBytes % r, n = i << 24 | i << 16 | i << 8 | i, o = [], s = 0; s < i; s += 4)o.push(n); var c = a.create(o, i); t.concat(c) }, unpad: function (t) { var e = 255 & t.words[t.sigBytes - 1 >>> 2]; t.sigBytes -= e } }, v = (e.BlockCipher = c.extend({ cfg: c.cfg.extend({ mode: u, padding: _ }), reset: function () { var t; c.reset.call(this); var e = this.cfg, r = e.iv, i = e.mode; this._xformMode == this._ENC_XFORM_MODE ? t = i.createEncryptor : (t = i.createDecryptor, this._minBufferSize = 1), this._mode && this._mode.__creator == t ? this._mode.init(this, r && r.words) : (this._mode = t.call(i, this, r && r.words), this._mode.__creator = t) }, _doProcessBlock: function (t, e) { this._mode.processBlock(t, e) }, _doFinalize: function () { var t, e = this.cfg.padding; return this._xformMode == this._ENC_XFORM_MODE ? (e.pad(this._data, this.blockSize), t = this._process(!0)) : (t = this._process(!0), e.unpad(t)), t }, blockSize: 4 }), e.CipherParams = r.extend({ init: function (t) { this.mixIn(t) }, toString: function (t) { return (t || this.formatter).stringify(this) } })), y = (t.format = {}).OpenSSL = { stringify: function (t) { var e = t.ciphertext, r = t.salt; return (r ? a.create([1398893684, 1701076831]).concat(r).concat(e) : e).toString(o) }, parse: function (t) { var e, r = o.parse(t), i = r.words; return 1398893684 == i[0] && 1701076831 == i[1] && (e = a.create(i.slice(2, 4)), i.splice(0, 4), r.sigBytes -= 16), v.create({ ciphertext: r, salt: e }) } }, g = e.SerializableCipher = r.extend({ cfg: r.extend({ format: y }), encrypt: function (t, e, r, i) { i = this.cfg.extend(i); var n = t.createEncryptor(r, i), o = n.finalize(e), s = n.cfg; return v.create({ ciphertext: o, key: r, iv: s.iv, algorithm: t, mode: s.mode, padding: s.padding, blockSize: t.blockSize, formatter: i.format }) }, decrypt: function (t, e, r, i) { return i = this.cfg.extend(i), e = this._parse(e, i.format), t.createDecryptor(r, i).finalize(e.ciphertext) }, _parse: function (t, e) { return "string" == typeof t ? e.parse(t, this) : t } }), B = (t.kdf = {}).OpenSSL = { execute: function (t, e, r, i) { i = i || a.random(8); var n = s.create({ keySize: e + r }).compute(t, i), o = a.create(n.words.slice(e), 4 * r); return n.sigBytes = 4 * e, v.create({ key: n, iv: o, salt: i }) } }, w = e.PasswordBasedCipher = g.extend({ cfg: g.cfg.extend({ kdf: B }), encrypt: function (t, e, r, i) { var n = (i = this.cfg.extend(i)).kdf.execute(r, t.keySize, t.ivSize); i.iv = n.iv; var o = g.encrypt.call(this, t, e, n.key, i); return o.mixIn(n), o }, decrypt: function (t, e, r, i) { i = this.cfg.extend(i), e = this._parse(e, i.format); var n = i.kdf.execute(r, t.keySize, t.ivSize, e.salt); return i.iv = n.iv, g.decrypt.call(this, t, e, n.key, i) } }) }(), bt.mode.CFB = ((Y = bt.lib.BlockCipherMode.extend()).Encryptor = Y.extend({ processBlock: function (t, e) { var r = this._cipher, i = r.blockSize; Dt.call(this, t, e, i, r), this._prevBlock = t.slice(e, e + i) } }), Y.Decryptor = Y.extend({ processBlock: function (t, e) { var r = this._cipher, i = r.blockSize, n = t.slice(e, e + i); Dt.call(this, t, e, i, r), this._prevBlock = n } }), Y), bt.mode.ECB = ((tt = bt.lib.BlockCipherMode.extend()).Encryptor = tt.extend({ processBlock: function (t, e) { this._cipher.encryptBlock(t, e) } }), tt.Decryptor = tt.extend({ processBlock: function (t, e) { this._cipher.decryptBlock(t, e) } }), tt), bt.pad.AnsiX923 = { pad: function (t, e) { var r = t.sigBytes, i = 4 * e, n = i - r % i, o = r + n - 1; t.clamp(), t.words[o >>> 2] |= n << 24 - o % 4 * 8, t.sigBytes += n }, unpad: function (t) { var e = 255 & t.words[t.sigBytes - 1 >>> 2]; t.sigBytes -= e } }, bt.pad.Iso10126 = { pad: function (t, e) { var r = 4 * e, i = r - t.sigBytes % r; t.concat(bt.lib.WordArray.random(i - 1)).concat(bt.lib.WordArray.create([i << 24], 1)) }, unpad: function (t) { var e = 255 & t.words[t.sigBytes - 1 >>> 2]; t.sigBytes -= e } }, bt.pad.Iso97971 = { pad: function (t, e) { t.concat(bt.lib.WordArray.create([2147483648], 1)), bt.pad.ZeroPadding.pad(t, e) }, unpad: function (t) { bt.pad.ZeroPadding.unpad(t), t.sigBytes-- } }, bt.mode.OFB = (et = bt.lib.BlockCipherMode.extend(), rt = et.Encryptor = et.extend({ processBlock: function (t, e) { var r = this._cipher, i = r.blockSize, n = this._iv, o = this._keystream; n && (o = this._keystream = n.slice(0), this._iv = void 0), r.encryptBlock(o, 0); for (var s = 0; s < i; s++)t[e + s] ^= o[s] } }), et.Decryptor = rt, et), bt.pad.NoPadding = { pad: function () { }, unpad: function () { } }, it = bt.lib.CipherParams, nt = bt.enc.Hex, bt.format.Hex = { stringify: function (t) { return t.ciphertext.toString(nt) }, parse: function (t) { var e = nt.parse(t); return it.create({ ciphertext: e }) } }, function () { var t = bt, e = t.lib.BlockCipher, r = t.algo, h = [], l = [], f = [], d = [], u = [], p = [], _ = [], v = [], y = [], g = []; !function () { for (var t = [], e = 0; e < 256; e++)t[e] = e < 128 ? e << 1 : e << 1 ^ 283; var r = 0, i = 0; for (e = 0; e < 256; e++) { var n = i ^ i << 1 ^ i << 2 ^ i << 3 ^ i << 4; n = n >>> 8 ^ 255 & n ^ 99, h[r] = n; var o = t[l[n] = r], s = t[o], c = t[s], a = 257 * t[n] ^ 16843008 * n; f[r] = a << 24 | a >>> 8, d[r] = a << 16 | a >>> 16, u[r] = a << 8 | a >>> 24, p[r] = a; a = 16843009 * c ^ 65537 * s ^ 257 * o ^ 16843008 * r; _[n] = a << 24 | a >>> 8, v[n] = a << 16 | a >>> 16, y[n] = a << 8 | a >>> 24, g[n] = a, r ? (r = o ^ t[t[t[c ^ o]]], i ^= t[t[i]]) : r = i = 1 } }(); var B = [0, 1, 2, 4, 8, 16, 32, 64, 128, 27, 54], i = r.AES = e.extend({ _doReset: function () { if (!this._nRounds || this._keyPriorReset !== this._key) { for (var t = this._keyPriorReset = this._key, e = t.words, r = t.sigBytes / 4, i = 4 * (1 + (this._nRounds = 6 + r)), n = this._keySchedule = [], o = 0; o < i; o++)o < r ? n[o] = e[o] : (a = n[o - 1], o % r ? 6 < r && o % r == 4 && (a = h[a >>> 24] << 24 | h[a >>> 16 & 255] << 16 | h[a >>> 8 & 255] << 8 | h[255 & a]) : (a = h[(a = a << 8 | a >>> 24) >>> 24] << 24 | h[a >>> 16 & 255] << 16 | h[a >>> 8 & 255] << 8 | h[255 & a], a ^= B[o / r | 0] << 24), n[o] = n[o - r] ^ a); for (var s = this._invKeySchedule = [], c = 0; c < i; c++) { o = i - c; if (c % 4) var a = n[o]; else a = n[o - 4]; s[c] = c < 4 || o <= 4 ? a : _[h[a >>> 24]] ^ v[h[a >>> 16 & 255]] ^ y[h[a >>> 8 & 255]] ^ g[h[255 & a]] } } }, encryptBlock: function (t, e) { this._doCryptBlock(t, e, this._keySchedule, f, d, u, p, h) }, decryptBlock: function (t, e) { var r = t[e + 1]; t[e + 1] = t[e + 3], t[e + 3] = r, this._doCryptBlock(t, e, this._invKeySchedule, _, v, y, g, l); r = t[e + 1]; t[e + 1] = t[e + 3], t[e + 3] = r }, _doCryptBlock: function (t, e, r, i, n, o, s, c) { for (var a = this._nRounds, h = t[e] ^ r[0], l = t[e + 1] ^ r[1], f = t[e + 2] ^ r[2], d = t[e + 3] ^ r[3], u = 4, p = 1; p < a; p++) { var _ = i[h >>> 24] ^ n[l >>> 16 & 255] ^ o[f >>> 8 & 255] ^ s[255 & d] ^ r[u++], v = i[l >>> 24] ^ n[f >>> 16 & 255] ^ o[d >>> 8 & 255] ^ s[255 & h] ^ r[u++], y = i[f >>> 24] ^ n[d >>> 16 & 255] ^ o[h >>> 8 & 255] ^ s[255 & l] ^ r[u++], g = i[d >>> 24] ^ n[h >>> 16 & 255] ^ o[l >>> 8 & 255] ^ s[255 & f] ^ r[u++]; h = _, l = v, f = y, d = g } _ = (c[h >>> 24] << 24 | c[l >>> 16 & 255] << 16 | c[f >>> 8 & 255] << 8 | c[255 & d]) ^ r[u++], v = (c[l >>> 24] << 24 | c[f >>> 16 & 255] << 16 | c[d >>> 8 & 255] << 8 | c[255 & h]) ^ r[u++], y = (c[f >>> 24] << 24 | c[d >>> 16 & 255] << 16 | c[h >>> 8 & 255] << 8 | c[255 & l]) ^ r[u++], g = (c[d >>> 24] << 24 | c[h >>> 16 & 255] << 16 | c[l >>> 8 & 255] << 8 | c[255 & f]) ^ r[u++]; t[e] = _, t[e + 1] = v, t[e + 2] = y, t[e + 3] = g }, keySize: 8 }); t.AES = e._createHelper(i) }(), function () { var t = bt, e = t.lib, n = e.WordArray, r = e.BlockCipher, i = t.algo, h = [57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18, 10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36, 63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22, 14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4], l = [14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10, 23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2, 41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48, 44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32], f = [1, 2, 4, 6, 8, 10, 12, 14, 15, 17, 19, 21, 23, 25, 27, 28], d = [{ 0: 8421888, 268435456: 32768, 536870912: 8421378, 805306368: 2, 1073741824: 512, 1342177280: 8421890, 1610612736: 8389122, 1879048192: 8388608, 2147483648: 514, 2415919104: 8389120, 2684354560: 33280, 2952790016: 8421376, 3221225472: 32770, 3489660928: 8388610, 3758096384: 0, 4026531840: 33282, 134217728: 0, 402653184: 8421890, 671088640: 33282, 939524096: 32768, 1207959552: 8421888, 1476395008: 512, 1744830464: 8421378, 2013265920: 2, 2281701376: 8389120, 2550136832: 33280, 2818572288: 8421376, 3087007744: 8389122, 3355443200: 8388610, 3623878656: 32770, 3892314112: 514, 4160749568: 8388608, 1: 32768, 268435457: 2, 536870913: 8421888, 805306369: 8388608, 1073741825: 8421378, 1342177281: 33280, 1610612737: 512, 1879048193: 8389122, 2147483649: 8421890, 2415919105: 8421376, 2684354561: 8388610, 2952790017: 33282, 3221225473: 514, 3489660929: 8389120, 3758096385: 32770, 4026531841: 0, 134217729: 8421890, 402653185: 8421376, 671088641: 8388608, 939524097: 512, 1207959553: 32768, 1476395009: 8388610, 1744830465: 2, 2013265921: 33282, 2281701377: 32770, 2550136833: 8389122, 2818572289: 514, 3087007745: 8421888, 3355443201: 8389120, 3623878657: 0, 3892314113: 33280, 4160749569: 8421378 }, { 0: 1074282512, 16777216: 16384, 33554432: 524288, 50331648: 1074266128, 67108864: 1073741840, 83886080: 1074282496, 100663296: 1073758208, 117440512: 16, 134217728: 540672, 150994944: 1073758224, 167772160: 1073741824, 184549376: 540688, 201326592: 524304, 218103808: 0, 234881024: 16400, 251658240: 1074266112, 8388608: 1073758208, 25165824: 540688, 41943040: 16, 58720256: 1073758224, 75497472: 1074282512, 92274688: 1073741824, 109051904: 524288, 125829120: 1074266128, 142606336: 524304, 159383552: 0, 176160768: 16384, 192937984: 1074266112, 209715200: 1073741840, 226492416: 540672, 243269632: 1074282496, 260046848: 16400, 268435456: 0, 285212672: 1074266128, 301989888: 1073758224, 318767104: 1074282496, 335544320: 1074266112, 352321536: 16, 369098752: 540688, 385875968: 16384, 402653184: 16400, 419430400: 524288, 436207616: 524304, 452984832: 1073741840, 469762048: 540672, 486539264: 1073758208, 503316480: 1073741824, 520093696: 1074282512, 276824064: 540688, 293601280: 524288, 310378496: 1074266112, 327155712: 16384, 343932928: 1073758208, 360710144: 1074282512, 377487360: 16, 394264576: 1073741824, 411041792: 1074282496, 427819008: 1073741840, 444596224: 1073758224, 461373440: 524304, 478150656: 0, 494927872: 16400, 511705088: 1074266128, 528482304: 540672 }, { 0: 260, 1048576: 0, 2097152: 67109120, 3145728: 65796, 4194304: 65540, 5242880: 67108868, 6291456: 67174660, 7340032: 67174400, 8388608: 67108864, 9437184: 67174656, 10485760: 65792, 11534336: 67174404, 12582912: 67109124, 13631488: 65536, 14680064: 4, 15728640: 256, 524288: 67174656, 1572864: 67174404, 2621440: 0, 3670016: 67109120, 4718592: 67108868, 5767168: 65536, 6815744: 65540, 7864320: 260, 8912896: 4, 9961472: 256, 11010048: 67174400, 12058624: 65796, 13107200: 65792, 14155776: 67109124, 15204352: 67174660, 16252928: 67108864, 16777216: 67174656, 17825792: 65540, 18874368: 65536, 19922944: 67109120, 20971520: 256, 22020096: 67174660, 23068672: 67108868, 24117248: 0, 25165824: 67109124, 26214400: 67108864, 27262976: 4, 28311552: 65792, 29360128: 67174400, 30408704: 260, 31457280: 65796, 32505856: 67174404, 17301504: 67108864, 18350080: 260, 19398656: 67174656, 20447232: 0, 21495808: 65540, 22544384: 67109120, 23592960: 256, 24641536: 67174404, 25690112: 65536, 26738688: 67174660, 27787264: 65796, 28835840: 67108868, 29884416: 67109124, 30932992: 67174400, 31981568: 4, 33030144: 65792 }, { 0: 2151682048, 65536: 2147487808, 131072: 4198464, 196608: 2151677952, 262144: 0, 327680: 4198400, 393216: 2147483712, 458752: 4194368, 524288: 2147483648, 589824: 4194304, 655360: 64, 720896: 2147487744, 786432: 2151678016, 851968: 4160, 917504: 4096, 983040: 2151682112, 32768: 2147487808, 98304: 64, 163840: 2151678016, 229376: 2147487744, 294912: 4198400, 360448: 2151682112, 425984: 0, 491520: 2151677952, 557056: 4096, 622592: 2151682048, 688128: 4194304, 753664: 4160, 819200: 2147483648, 884736: 4194368, 950272: 4198464, 1015808: 2147483712, 1048576: 4194368, 1114112: 4198400, 1179648: 2147483712, 1245184: 0, 1310720: 4160, 1376256: 2151678016, 1441792: 2151682048, 1507328: 2147487808, 1572864: 2151682112, 1638400: 2147483648, 1703936: 2151677952, 1769472: 4198464, 1835008: 2147487744, 1900544: 4194304, 1966080: 64, 2031616: 4096, 1081344: 2151677952, 1146880: 2151682112, 1212416: 0, 1277952: 4198400, 1343488: 4194368, 1409024: 2147483648, 1474560: 2147487808, 1540096: 64, 1605632: 2147483712, 1671168: 4096, 1736704: 2147487744, 1802240: 2151678016, 1867776: 4160, 1933312: 2151682048, 1998848: 4194304, 2064384: 4198464 }, { 0: 128, 4096: 17039360, 8192: 262144, 12288: 536870912, 16384: 537133184, 20480: 16777344, 24576: 553648256, 28672: 262272, 32768: 16777216, 36864: 537133056, 40960: 536871040, 45056: 553910400, 49152: 553910272, 53248: 0, 57344: 17039488, 61440: 553648128, 2048: 17039488, 6144: 553648256, 10240: 128, 14336: 17039360, 18432: 262144, 22528: 537133184, 26624: 553910272, 30720: 536870912, 34816: 537133056, 38912: 0, 43008: 553910400, 47104: 16777344, 51200: 536871040, 55296: 553648128, 59392: 16777216, 63488: 262272, 65536: 262144, 69632: 128, 73728: 536870912, 77824: 553648256, 81920: 16777344, 86016: 553910272, 90112: 537133184, 94208: 16777216, 98304: 553910400, 102400: 553648128, 106496: 17039360, 110592: 537133056, 114688: 262272, 118784: 536871040, 122880: 0, 126976: 17039488, 67584: 553648256, 71680: 16777216, 75776: 17039360, 79872: 537133184, 83968: 536870912, 88064: 17039488, 92160: 128, 96256: 553910272, 100352: 262272, 104448: 553910400, 108544: 0, 112640: 553648128, 116736: 16777344, 120832: 262144, 124928: 537133056, 129024: 536871040 }, { 0: 268435464, 256: 8192, 512: 270532608, 768: 270540808, 1024: 268443648, 1280: 2097152, 1536: 2097160, 1792: 268435456, 2048: 0, 2304: 268443656, 2560: 2105344, 2816: 8, 3072: 270532616, 3328: 2105352, 3584: 8200, 3840: 270540800, 128: 270532608, 384: 270540808, 640: 8, 896: 2097152, 1152: 2105352, 1408: 268435464, 1664: 268443648, 1920: 8200, 2176: 2097160, 2432: 8192, 2688: 268443656, 2944: 270532616, 3200: 0, 3456: 270540800, 3712: 2105344, 3968: 268435456, 4096: 268443648, 4352: 270532616, 4608: 270540808, 4864: 8200, 5120: 2097152, 5376: 268435456, 5632: 268435464, 5888: 2105344, 6144: 2105352, 6400: 0, 6656: 8, 6912: 270532608, 7168: 8192, 7424: 268443656, 7680: 270540800, 7936: 2097160, 4224: 8, 4480: 2105344, 4736: 2097152, 4992: 268435464, 5248: 268443648, 5504: 8200, 5760: 270540808, 6016: 270532608, 6272: 270540800, 6528: 270532616, 6784: 8192, 7040: 2105352, 7296: 2097160, 7552: 0, 7808: 268435456, 8064: 268443656 }, { 0: 1048576, 16: 33555457, 32: 1024, 48: 1049601, 64: 34604033, 80: 0, 96: 1, 112: 34603009, 128: 33555456, 144: 1048577, 160: 33554433, 176: 34604032, 192: 34603008, 208: 1025, 224: 1049600, 240: 33554432, 8: 34603009, 24: 0, 40: 33555457, 56: 34604032, 72: 1048576, 88: 33554433, 104: 33554432, 120: 1025, 136: 1049601, 152: 33555456, 168: 34603008, 184: 1048577, 200: 1024, 216: 34604033, 232: 1, 248: 1049600, 256: 33554432, 272: 1048576, 288: 33555457, 304: 34603009, 320: 1048577, 336: 33555456, 352: 34604032, 368: 1049601, 384: 1025, 400: 34604033, 416: 1049600, 432: 1, 448: 0, 464: 34603008, 480: 33554433, 496: 1024, 264: 1049600, 280: 33555457, 296: 34603009, 312: 1, 328: 33554432, 344: 1048576, 360: 1025, 376: 34604032, 392: 33554433, 408: 34603008, 424: 0, 440: 34604033, 456: 1049601, 472: 1024, 488: 33555456, 504: 1048577 }, { 0: 134219808, 1: 131072, 2: 134217728, 3: 32, 4: 131104, 5: 134350880, 6: 134350848, 7: 2048, 8: 134348800, 9: 134219776, 10: 133120, 11: 134348832, 12: 2080, 13: 0, 14: 134217760, 15: 133152, 2147483648: 2048, 2147483649: 134350880, 2147483650: 134219808, 2147483651: 134217728, 2147483652: 134348800, 2147483653: 133120, 2147483654: 133152, 2147483655: 32, 2147483656: 134217760, 2147483657: 2080, 2147483658: 131104, 2147483659: 134350848, 2147483660: 0, 2147483661: 134348832, 2147483662: 134219776, 2147483663: 131072, 16: 133152, 17: 134350848, 18: 32, 19: 2048, 20: 134219776, 21: 134217760, 22: 134348832, 23: 131072, 24: 0, 25: 131104, 26: 134348800, 27: 134219808, 28: 134350880, 29: 133120, 30: 2080, 31: 134217728, 2147483664: 131072, 2147483665: 2048, 2147483666: 134348832, 2147483667: 133152, 2147483668: 32, 2147483669: 134348800, 2147483670: 134217728, 2147483671: 134219808, 2147483672: 134350880, 2147483673: 134217760, 2147483674: 134219776, 2147483675: 0, 2147483676: 133120, 2147483677: 2080, 2147483678: 131104, 2147483679: 134350848 }], u = [4160749569, 528482304, 33030144, 2064384, 129024, 8064, 504, 2147483679], o = i.DES = r.extend({ _doReset: function () { for (var t = this._key.words, e = [], r = 0; r < 56; r++) { var i = h[r] - 1; e[r] = t[i >>> 5] >>> 31 - i % 32 & 1 } for (var n = this._subKeys = [], o = 0; o < 16; o++) { var s = n[o] = [], c = f[o]; for (r = 0; r < 24; r++)s[r / 6 | 0] |= e[(l[r] - 1 + c) % 28] << 31 - r % 6, s[4 + (r / 6 | 0)] |= e[28 + (l[r + 24] - 1 + c) % 28] << 31 - r % 6; s[0] = s[0] << 1 | s[0] >>> 31; for (r = 1; r < 7; r++)s[r] = s[r] >>> 4 * (r - 1) + 3; s[7] = s[7] << 5 | s[7] >>> 27 } var a = this._invSubKeys = []; for (r = 0; r < 16; r++)a[r] = n[15 - r] }, encryptBlock: function (t, e) { this._doCryptBlock(t, e, this._subKeys) }, decryptBlock: function (t, e) { this._doCryptBlock(t, e, this._invSubKeys) }, _doCryptBlock: function (t, e, r) { this._lBlock = t[e], this._rBlock = t[e + 1], p.call(this, 4, 252645135), p.call(this, 16, 65535), _.call(this, 2, 858993459), _.call(this, 8, 16711935), p.call(this, 1, 1431655765); for (var i = 0; i < 16; i++) { for (var n = r[i], o = this._lBlock, s = this._rBlock, c = 0, a = 0; a < 8; a++)c |= d[a][((s ^ n[a]) & u[a]) >>> 0]; this._lBlock = s, this._rBlock = o ^ c } var h = this._lBlock; this._lBlock = this._rBlock, this._rBlock = h, p.call(this, 1, 1431655765), _.call(this, 8, 16711935), _.call(this, 2, 858993459), p.call(this, 16, 65535), p.call(this, 4, 252645135), t[e] = this._lBlock, t[e + 1] = this._rBlock }, keySize: 2, ivSize: 2, blockSize: 2 }); function p(t, e) { var r = (this._lBlock >>> t ^ this._rBlock) & e; this._rBlock ^= r, this._lBlock ^= r << t } function _(t, e) { var r = (this._rBlock >>> t ^ this._lBlock) & e; this._lBlock ^= r, this._rBlock ^= r << t } t.DES = r._createHelper(o); var s = i.TripleDES = r.extend({ _doReset: function () { var t = this._key.words; if (2 !== t.length && 4 !== t.length && t.length < 6) throw new Error("Invalid key length - 3DES requires the key length to be 64, 128, 192 or >192."); var e = t.slice(0, 2), r = t.length < 4 ? t.slice(0, 2) : t.slice(2, 4), i = t.length < 6 ? t.slice(0, 2) : t.slice(4, 6); this._des1 = o.createEncryptor(n.create(e)), this._des2 = o.createEncryptor(n.create(r)), this._des3 = o.createEncryptor(n.create(i)) }, encryptBlock: function (t, e) { this._des1.encryptBlock(t, e), this._des2.decryptBlock(t, e), this._des3.encryptBlock(t, e) }, decryptBlock: function (t, e) { this._des3.decryptBlock(t, e), this._des2.encryptBlock(t, e), this._des1.decryptBlock(t, e) }, keySize: 6, ivSize: 2, blockSize: 2 }); t.TripleDES = r._createHelper(s) }(), function () { var t = bt, e = t.lib.StreamCipher, r = t.algo, i = r.RC4 = e.extend({ _doReset: function () { for (var t = this._key, e = t.words, r = t.sigBytes, i = this._S = [], n = 0; n < 256; n++)i[n] = n; n = 0; for (var o = 0; n < 256; n++) { var s = n % r, c = e[s >>> 2] >>> 24 - s % 4 * 8 & 255; o = (o + i[n] + c) % 256; var a = i[n]; i[n] = i[o], i[o] = a } this._i = this._j = 0 }, _doProcessBlock: function (t, e) { t[e] ^= n.call(this) }, keySize: 8, ivSize: 0 }); function n() { for (var t = this._S, e = this._i, r = this._j, i = 0, n = 0; n < 4; n++) { r = (r + t[e = (e + 1) % 256]) % 256; var o = t[e]; t[e] = t[r], t[r] = o, i |= t[(t[e] + t[r]) % 256] << 24 - 8 * n } return this._i = e, this._j = r, i } t.RC4 = e._createHelper(i); var o = r.RC4Drop = i.extend({ cfg: i.cfg.extend({ drop: 192 }), _doReset: function () { i._doReset.call(this); for (var t = this.cfg.drop; 0 < t; t--)n.call(this) } }); t.RC4Drop = e._createHelper(o) }(), bt.mode.CTRGladman = (ot = bt.lib.BlockCipherMode.extend(), st = ot.Encryptor = ot.extend({ processBlock: function (t, e) { var r, i = this._cipher, n = i.blockSize, o = this._iv, s = this._counter; o && (s = this._counter = o.slice(0), this._iv = void 0), 0 === ((r = s)[0] = Et(r[0])) && (r[1] = Et(r[1])); var c = s.slice(0); i.encryptBlock(c, 0); for (var a = 0; a < n; a++)t[e + a] ^= c[a] } }), ot.Decryptor = st, ot), at = (ct = bt).lib.StreamCipher, ht = ct.algo, lt = [], ft = [], dt = [], ut = ht.Rabbit = at.extend({ _doReset: function () { for (var t = this._key.words, e = this.cfg.iv, r = 0; r < 4; r++)t[r] = 16711935 & (t[r] << 8 | t[r] >>> 24) | 4278255360 & (t[r] << 24 | t[r] >>> 8); var i = this._X = [t[0], t[3] << 16 | t[2] >>> 16, t[1], t[0] << 16 | t[3] >>> 16, t[2], t[1] << 16 | t[0] >>> 16, t[3], t[2] << 16 | t[1] >>> 16], n = this._C = [t[2] << 16 | t[2] >>> 16, 4294901760 & t[0] | 65535 & t[1], t[3] << 16 | t[3] >>> 16, 4294901760 & t[1] | 65535 & t[2], t[0] << 16 | t[0] >>> 16, 4294901760 & t[2] | 65535 & t[3], t[1] << 16 | t[1] >>> 16, 4294901760 & t[3] | 65535 & t[0]]; for (r = this._b = 0; r < 4; r++)Rt.call(this); for (r = 0; r < 8; r++)n[r] ^= i[r + 4 & 7]; if (e) { var o = e.words, s = o[0], c = o[1], a = 16711935 & (s << 8 | s >>> 24) | 4278255360 & (s << 24 | s >>> 8), h = 16711935 & (c << 8 | c >>> 24) | 4278255360 & (c << 24 | c >>> 8), l = a >>> 16 | 4294901760 & h, f = h << 16 | 65535 & a; n[0] ^= a, n[1] ^= l, n[2] ^= h, n[3] ^= f, n[4] ^= a, n[5] ^= l, n[6] ^= h, n[7] ^= f; for (r = 0; r < 4; r++)Rt.call(this) } }, _doProcessBlock: function (t, e) { var r = this._X; Rt.call(this), lt[0] = r[0] ^ r[5] >>> 16 ^ r[3] << 16, lt[1] = r[2] ^ r[7] >>> 16 ^ r[5] << 16, lt[2] = r[4] ^ r[1] >>> 16 ^ r[7] << 16, lt[3] = r[6] ^ r[3] >>> 16 ^ r[1] << 16; for (var i = 0; i < 4; i++)lt[i] = 16711935 & (lt[i] << 8 | lt[i] >>> 24) | 4278255360 & (lt[i] << 24 | lt[i] >>> 8), t[e + i] ^= lt[i] }, blockSize: 4, ivSize: 2 }), ct.Rabbit = at._createHelper(ut), bt.mode.CTR = (pt = bt.lib.BlockCipherMode.extend(), _t = pt.Encryptor = pt.extend({ processBlock: function (t, e) { var r = this._cipher, i = r.blockSize, n = this._iv, o = this._counter; n && (o = this._counter = n.slice(0), this._iv = void 0); var s = o.slice(0); r.encryptBlock(s, 0), o[i - 1] = o[i - 1] + 1 | 0; for (var c = 0; c < i; c++)t[e + c] ^= s[c] } }), pt.Decryptor = _t, pt), yt = (vt = bt).lib.StreamCipher, gt = vt.algo, Bt = [], wt = [], kt = [], St = gt.RabbitLegacy = yt.extend({ _doReset: function () { for (var t = this._key.words, e = this.cfg.iv, r = this._X = [t[0], t[3] << 16 | t[2] >>> 16, t[1], t[0] << 16 | t[3] >>> 16, t[2], t[1] << 16 | t[0] >>> 16, t[3], t[2] << 16 | t[1] >>> 16], i = this._C = [t[2] << 16 | t[2] >>> 16, 4294901760 & t[0] | 65535 & t[1], t[3] << 16 | t[3] >>> 16, 4294901760 & t[1] | 65535 & t[2], t[0] << 16 | t[0] >>> 16, 4294901760 & t[2] | 65535 & t[3], t[1] << 16 | t[1] >>> 16, 4294901760 & t[3] | 65535 & t[0]], n = this._b = 0; n < 4; n++)Mt.call(this); for (n = 0; n < 8; n++)i[n] ^= r[n + 4 & 7]; if (e) { var o = e.words, s = o[0], c = o[1], a = 16711935 & (s << 8 | s >>> 24) | 4278255360 & (s << 24 | s >>> 8), h = 16711935 & (c << 8 | c >>> 24) | 4278255360 & (c << 24 | c >>> 8), l = a >>> 16 | 4294901760 & h, f = h << 16 | 65535 & a; i[0] ^= a, i[1] ^= l, i[2] ^= h, i[3] ^= f, i[4] ^= a, i[5] ^= l, i[6] ^= h, i[7] ^= f; for (n = 0; n < 4; n++)Mt.call(this) } }, _doProcessBlock: function (t, e) { var r = this._X; Mt.call(this), Bt[0] = r[0] ^ r[5] >>> 16 ^ r[3] << 16, Bt[1] = r[2] ^ r[7] >>> 16 ^ r[5] << 16, Bt[2] = r[4] ^ r[1] >>> 16 ^ r[7] << 16, Bt[3] = r[6] ^ r[3] >>> 16 ^ r[1] << 16; for (var i = 0; i < 4; i++)Bt[i] = 16711935 & (Bt[i] << 8 | Bt[i] >>> 24) | 4278255360 & (Bt[i] << 24 | Bt[i] >>> 8), t[e + i] ^= Bt[i] }, blockSize: 4, ivSize: 2 }), vt.RabbitLegacy = yt._createHelper(St), bt.pad.ZeroPadding = { pad: function (t, e) { var r = 4 * e; t.clamp(), t.sigBytes += r - (t.sigBytes % r || r) }, unpad: function (t) { var e = t.words, r = t.sigBytes - 1; for (r = t.sigBytes - 1; 0 <= r; r--)if (e[r >>> 2] >>> 24 - r % 4 * 8 & 255) { t.sigBytes = r + 1; break } } }, bt });

function decryptContent(content) {
    if (content.length <= 30) {
        return "";
    }
    const key = CryptoJS.enc.Utf8.parse("KW8Dvm2N");
    const iv = CryptoJS.enc.Utf8.parse("1ae2c94b");
    const ciphertext = CryptoJS.enc.Base64.parse(content);
    const decrypted = CryptoJS.DES.decrypt({ ciphertext }, key, {
        iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
    });
    return decrypted.toString(CryptoJS.enc.Utf8);
}


function decode(accesskey, keyString, content) {
    let v43, v38, dest;

    const accesskeyLen = accesskey.length;
    let v9 = 0;
    const v6 = accesskey.charCodeAt(accesskeyLen - 1);
    for (let i = 0; i < accesskeyLen; i++) {
        v9 += accesskey.charCodeAt(i);
    }
    const v15 = v9 % keyString.length;
    const v17 = Math.floor(v9 / 65);
    const v18 = keyString.length;
    if (v17 + v15 > v18) {
        v43 = keyString.substring(v15, (v18 - v17) + v15);
    } else {
        v43 = keyString.substring(v15, v17 + v15);
    }
    const v32 = content.length;
    if (v6 & 1) {
        v38 = content.substring(v32 - 12, v32);
        dest = content.substring(0, v32 - 12);
    } else {
        v38 = content.substring(0, 12);
        dest = content.substring(12, content.length);
    }

    const key = md5Encode(v43 + v38).substring(0, 8);
    const iv = md5Encode(v38).substring(0, 8);

    try {
        content = decryptDES(dest, key, iv);
    } catch (e) {
        console.error(e);
    }

    return content;
}

function md5Encode(input) {
    return CryptoJS.MD5(input).toString();
}

function decryptDES(encrypted, key, iv) {
    const keyHex = CryptoJS.enc.Utf8.parse(key);
    const ivHex = CryptoJS.enc.Utf8.parse(iv);
    const decrypted = CryptoJS.DES.decrypt({
        ciphertext: CryptoJS.enc.Base64.parse(encrypted)
    }, keyHex, {
        iv: ivHex,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
    });
    return decrypted.toString(CryptoJS.enc.Utf8);
}

/* eslint-disable no-debugger  */
/* global $ xhr tranStr JSZip saveAs CryptoJS opentype fflate ort eSearchOCR cv */

// ============================================================================
// Main Userscript Runtime
// ============================================================================

; (function () { // eslint-disable-line no-extra-semi
    // ============================================================================
    // Userscript Integrations & Shared UI Root
    // ============================================================================

    const ND_UI_HOST_ID = 'novel-downloader-shadow-host';
    const ND_DOC_MODAL_ID = 'ndNovelDownloaderDocs';
    const ND_SUPPORTED_SITES_MODAL_ID = 'ndNovelDownloaderSupportedSites';
    const ND_RULE_REQUEST_MODAL_ID = 'ndNovelDownloaderRuleRequest';
    const ND_EPUB_VERSION_MODAL_ID = 'ndNovelDownloaderEpubVersion';
    const ND_VERIFY_MODAL_ID = 'ndNovelDownloaderVerify';
    const ND_RESUME_CHOICE_MODAL_ID = 'ndNovelDownloaderResumeChoice';
    const ND_NOTICE_MODAL_ID = 'ndNovelDownloaderNotice';
    const ND_LAUNCHER_ID = 'ndNovelDownloaderLauncher';
    const ND_VERSION_NOTICE_KEY = 'ND_MAIN_LAST_VERSION';
    const ND_LAUNCHER_ENABLED_KEY = 'ND_LAUNCHER_ENABLED';
    const ND_LAUNCHER_POSITION_KEY = 'ND_LAUNCHER_POSITION';
    const ND_DEBUG_BRIDGE_CLIENT_URL = 'http://127.0.0.1:17888/nd-debug-bridge.js?v=1.3.0';
    const ND_RULE_EDITOR_CLIENT_URL = 'http://127.0.0.1:17888/nd-rule-editor.js';
    const ND_RULE_EDITOR_REMOTE_URL = 'https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/tools/nd-rule-editor/nd-rule-editor.js?v=1.1.1';
    const ND_SUPPORTED_SITES_REMOTE_URL = 'https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/src/rules/supported-sites.json?v=1';
    const ND_SUPPORTED_SITES_CACHE_KEY = 'ND_SUPPORTED_SITES_CACHE_V1';
    function getNovelDownloaderUIRoot(create = false) {
        if (typeof window.__novelDownloaderGetUIRoot === 'function') {
            const root = window.__novelDownloaderGetUIRoot(create);
            if (root) return root;
        }
        let host = document.getElementById(ND_UI_HOST_ID);
        if (!host && create) {
            host = document.createElement('div');
            host.id = ND_UI_HOST_ID;
            (document.body || document.documentElement).appendChild(host);
        }
        if (!host) return null;
        if (!host.shadowRoot && create && typeof host.attachShadow === 'function') {
            host.attachShadow({ mode: 'open' });
        }
        return host.shadowRoot || host;
    }
    function ndUI$(selector) {
        const root = getNovelDownloaderUIRoot(false);
        return root ? $(selector, root) : $();
    }
    function ensureNovelDownloaderUIStyle(id, css) {
        const root = getNovelDownloaderUIRoot(true) || document.head;
        let style = root.querySelector(`#${id}`);
        if (!style) {
            style = document.createElement('style');
            style.id = id;
            root.appendChild(style);
        }
        style.textContent = css;
        return style;
    }
    function ndEscapeHtml(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[char]));
    }

    // ============================================================================
    // Download Manager Module
    // ============================================================================

    const downloadManager = window.NDDownloadManager;
    if (!downloadManager || !downloadManager.TaskManager || typeof downloadManager.showManagerUI !== 'function') {
        throw new Error('[ND] nd-download-manager.js chưa được tải đúng cách.');
    }
    const { TaskManager, showManagerUI } = downloadManager;

    const fileSave = window.NDFileSave;
    if (!fileSave || typeof fileSave.saveContent !== 'function') {
        throw new Error('[ND] nd-file-save.js chưa được tải đúng cách.');
    }
    const debugBridge = window.NDDebugBridge || null;

    // ============================================================================
    // Floating Launcher & In-Script Documentation
    // ============================================================================

    function getNovelDownloaderScriptVersion() {
        return GM_info && GM_info.script && GM_info.script.version ? GM_info.script.version : '3.5.448.29';
    }

    function docList(items) {
        return `<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
    }

    function getNovelDownloaderGuideHtml() {
        if (uiLanguage === 'en') return docList([
            'Open Novel Downloader from the floating button, the userscript menu or by double-clicking the left edge.',
            'Check the book details, select chapters (for example 1-25, 35, 50), and double-click a chapter to preview it. Batch URLs override the range.',
            'Under Show, change the interface language or turn off the synopsis for TXT and ZIP. Text conversion is separate. EPUB keeps the synopsis.',
            'Choose TXT, ZIP or EPUB to download. In the download manager, resume unfinished books, view history or change the floating button settings.',
            'Use Request this site or Report a rule problem to draft a GitHub issue. The button shown depends on whether the site has a rule. Remove private data before submitting it.'
        ]);
        if (uiLanguage === 'zh') return docList([
            '通过悬浮按钮、脚本菜单或双击页面左边缘打开下载面板。',
            '检查书籍信息，选择章节（例如 1-25, 35, 50），双击章节可预览。批量下载的网址优先于章节范围。',
            '展开更多设置可切换界面语言，或取消在 TXT 和 ZIP 中包含简介。文字转换单独设置。EPUB 保留简介。',
            '选择 TXT、ZIP 或 EPUB 开始下载。在下载管理器中可继续未完成的任务、查看历史或设置悬浮按钮。',
            '使用“申请支持此站”或“反馈规则问题”填写 GitHub 问题草稿，按钮会根据网站是否已有规则显示。提交前请移除隐私信息。'
        ]);
        return [
            '<h3>Luồng thao tác cơ bản</h3>',
            '<p>Trong phần <b>Hiển thị</b>, chọn ngôn ngữ giao diện hoặc để tự động theo trình duyệt. Bỏ chọn <b>Kèm văn án trong TXT và ZIP</b> để bỏ phần giới thiệu khi xuất hai định dạng này. EPUB vẫn giữ văn án.</p>',
            docList([
                'Mở UI bằng nút nổi <b>Novel Downloader</b>, menu Tampermonkey <b>Download Novel</b>, hoặc nhấp đúp cạnh trái trang.',
                'Chọn <b>Tải xuống - TXT</b>, <b>Tải xuống - ZIP</b> hoặc <b>Tải xuống - EPUB</b> để bắt đầu tải. Khi chọn EPUB, script sẽ hỏi dùng EPUB 2 hay EPUB 3.',
                'Nếu một tab khác đang tải trong cùng phiên trình duyệt, script sẽ đề nghị thêm truyện mới vào hàng chờ để giảm nguy cơ website giới hạn truy cập; vẫn có thể chọn tải song song.',
                'Dùng <b>Lấy lại info</b> hoặc <b>Lấy lại DS chương</b> để gọi lại rule và cập nhật dữ liệu ngay trong UI.',
                'Nút <b>Yêu cầu thêm web</b> hiện khi website chưa có rule, nút <b>Báo lỗi rule</b> hiện khi website đã có rule. Script tự điền link, thông tin trang và log vào GitHub issue. Kiểm tra nội dung rồi tự nhấn <b>Create issue</b>.',
                'Bấm <b>Chọn chương tải</b> để mở danh sách chương. Nhập phạm vi như <code>1-25, 35, 50</code>; trạng thái bên dưới sẽ báo số chương hợp lệ được chọn.',
                'Trong danh sách, chương thường và VIP có màu riêng. Bấm một thẻ rồi chọn <b>Lấy thử chap</b>, hoặc nhấp đúp thẻ để xem ngay title/nội dung và copy nguyên chương.',
                '<b>Tải xuống hàng loạt</b> vẫn dùng khi muốn dán danh sách URL riêng và được ưu tiên hơn phạm vi đã chọn.',
                'Bấm <b>Danh sách hỗ trợ</b> để tải danh sách rule từ repo và tìm nhanh theo domain hoặc tên rule.',
                'Có thể chọn thư mục lưu bằng File System Access API; nếu bật <b>Ghi nhớ</b>, script sẽ thử dùng lại thư mục đó cho cùng link truyện.'
            ]),
            '<h3>Nút nổi Novel Downloader</h3>',
            docList([
                'Nút nổi có thể kéo thả, tự nhớ vị trí và nằm trong Shadow Root để ít bị CSS của web ảnh hưởng.',
                'Khi chưa mở bảng nào, bấm nút sẽ hiện hai lựa chọn: mở giao diện tải hoặc mở Quản lý tải xuống.',
                'Khi UI tải chính đang mở, bấm nút sẽ mở Quản lý tải xuống. Khi Quản lý tải xuống đang mở, bấm nút sẽ mở UI tải chính.',
                'Khi cả hai bảng cùng mở, nút tự ẩn. Có thể bật/tắt nút trong tab <b>Cài đặt</b> của Quản lý tải xuống.'
            ]),
            '<h3>Quản lý tải xuống</h3>',
            docList([
                'Tab <b>Hàng đợi</b> hiển thị truyện đang tải hoặc đang giữ dữ liệu tiếp tục.',
                'Nếu tab bị đóng giữa chừng và script đã lưu được dữ liệu, nút <b>Tiếp tục</b> sẽ mở lại trang truyện và nạp nội dung đã có. Chọn lại phạm vi rồi bấm định dạng tải để tiếp tục.',
                'Tab <b>Lịch sử</b> giữ các lượt tải đã kết thúc, kể cả thành công có lỗi chương. Các thẻ cũ hơn 30 ngày được dọn tự động.',
                'Mỗi thẻ có nút copy summary và copy lỗi để gửi log nhanh khi cần debug.'
            ]),
            '<h3>Console trong UI</h3>',
            docList([
                'Script hiện đã bắt <code>console.log/info/warn/error/debug</code> vào bảng Console bên trái, có nút bật/tắt, copy và đóng tạm.',
                'Không còn cần cài thêm <b>NovelDownloader Helper - AntiClear</b>. Việc clear Console trong DevTools không xóa log đã nằm trong bảng UI.',
                'Các log có định dạng <code>%c</code> được giữ màu cơ bản trong bảng Console để dễ nhìn các bước tải.'
            ]),
            '<h3>Debug Bridge</h3>',
            docList([
                'Chạy server local bằng <code>node tools/nd-debug-bridge/server.js</code>, sau đó mở <b>Debug Bridge</b> trong tab Cài đặt của Quản lý tải xuống. Mặc định bridge chỉ kết nối thủ công; bật <b>Luôn tự kết nối server debug</b> khi thực sự cần.',
                'Eval JS và inject rule phải xác nhận trên tab đích nếu chưa bật <b>Tin tưởng tất cả code JS chạy qua bridge</b>. Chỉ bật tin tưởng khi server local và token hoàn toàn do bạn kiểm soát.',
                'Dashboard local cho phép test selector, xem môi trường, xem rule/book/config, chạy <code>getChapters</code>, <code>deal</code> và eval JS ngay trong tab userscript thật.',
                'CLI debug có thể dùng <code>inject-rule &lt;file&gt;</code> để thử rule trên tab hiện tại, hoặc <code>test-rule &lt;file&gt; &lt;url&gt;</code> để mở tab mới, inject rule test rồi chạy snapshot/getChapters.',
                'Server local cũng phục vụ Rule Editor để test nhanh khi cần chạy bản trong repo hiện tại.',
                'Tính năng này mặc định tắt và dùng token local; chỉ bật khi cần debug rule.'
            ]),
            '<h3>Rule tùy chỉnh</h3>',
            docList([
                'Bấm <b>Quản lý rule</b> trong phần cài đặt nâng cao hoặc tab Cài đặt của Quản lý tải xuống để mở Rule Editor.',
                'Mỗi rule có tên riêng, trạng thái bật/tắt, vùng code riêng, autosave draft, nút kiểm tra cấu trúc và nút áp dụng vào <code>Config.customize</code>.',
                'Rule Editor có chế độ toàn màn hình, hai panel thu gọn, tô màu code, tìm kiếm, Format Code, Tab/Shift+Tab, Ctrl+/ và tự thụt lề khi Enter.',
                'Nút <b>Kiểm tra</b> báo dòng/cột và gạch đỏ dòng lỗi ngay trong editor; template selector/getChapters/deal và thao tác copy rule gốc vẫn có sẵn.',
                'Dữ liệu áp dụng vẫn tương thích cơ chế cũ: nhận <code>{...}</code>, <code>[{...}]</code>, nguyên file rule có <code>@rule-begin/@rule-end</code> hoặc lệnh <code>Rule.special.push({...});</code>.',
                'Có thể dùng lại helper như <code>helpers.requestDoc</code>, <code>helpers.requestJson</code>, <code>helpers.mapChapters</code>, <code>helpers.absoluteUrl</code> để viết rule nhanh hơn.',
                'Nếu rule cần Cloudflare/cookie, ưu tiên dùng helper tải trang có sẵn thay vì tự viết fetch rời rạc.'
            ]),
            '<h3>Khi gặp lỗi</h3>',
            docList([
                'Mở Quản lý tải xuống để copy summary/lỗi, đồng thời mở bảng Console để xem log chi tiết.',
                'Với lỗi web đổi HTML, thử <b>Lấy lại info</b>/<b>Lấy lại DS chương</b>, lấy thử một chương rồi bấm <b>Báo lỗi rule</b> để gửi kèm log.',
                'JJWXC nhận token app qua <code>window.tokenOptions.Jjwxc</code>. Nếu tài khoản cần thêm key, dùng <code>Jjwxc: { token: "...", user_key: "..." }</code>; <code>user_key</code> có thể để trống và cấu hình chuỗi token cũ vẫn dùng được.',
                'Shuqi nhận trang <code>/book/ID</code>, <code>/chapter?bid=ID</code> và <code>/reader?bid=ID&amp;cid=ID</code>. Chương VIP cần quyền đọc trên tài khoản hiện tại; sau khi đăng nhập/mở chương, lấy lại danh sách trước khi tải.',
                'Với web chặn request, thử tăng delay giữa chương hoặc tải qua chế độ thủ công nếu rule hỗ trợ.'
            ])
        ].join('');
    }

    function getNovelDownloaderChangelogHtml() {
        const changes = {
            vi: 'Nút yêu cầu rule tự nhận diện website đã có rule hay chưa, tách riêng thêm web mới và báo lỗi rule, tự điền link, thông tin trang và log.',
            en: 'The rule request button now detects whether a site has a rule, separates new sites from rule problems, and fills in links, page details and logs.',
            zh: '规则申请按钮现可识别网站是否已有规则，区分新增网站与反馈问题，并自动填写链接、页面信息和日志。'
        };
        const ilwxsChanges = {
            vi: 'Thêm hỗ trợ 乐文小说 (ilwxs.com, cả bản di động và máy tính). Chương web chưa có nội dung sẽ báo lỗi thay vì lưu trang thông báo (#46).',
            en: 'Added support for 乐文小说 (ilwxs.com, mobile and desktop). Chapters the site has not published yet fail instead of saving its notice page (#46).',
            zh: '新增支持乐文小说 (ilwxs.com，手机版和电脑版)。网站尚无正文的章节会报错，不再保存提示页 (#46)。'
        };
        const epubChanges = {
            vi: 'Sửa liên kết chương trong mục lục EPUB 2 và 3 (#45). Hãy tải lại EPUB để dùng mục lục mới.',
            en: 'Fixed chapter links in EPUB 2 and 3 tables of contents (#45). Download the EPUB again to get the corrected links.',
            zh: '修复 EPUB 2 和 3 目录中的章节链接 (#45)。请重新下载 EPUB 文件。'
        };
        const wikiChanges = {
            vi: 'WikiCV tải bản convert tiếng Việt và đọc đúng dấu trên Safari. Người quản lý truyện có thể chọn raw tiếng Trung (#44, #45).',
            en: 'WikiCV now downloads the Vietnamese version and reads UTF-8 on Safari. Book managers can choose the Chinese original (#44, #45).',
            zh: 'WikiCV 默认下载越南语译文，修复 Safari 乱码。作品管理员可选择中文原文 (#44, #45)。'
        };
        const previous = {
            vi: 'Sửa lỗi trang mục lục trống trên xsw.tw (#43). Thêm lựa chọn ngôn ngữ giao diện và văn án cho TXT/ZIP trong phần Hiển thị.',
            en: 'Fixed empty xsw.tw catalog pages (#43). Choose the interface language and whether TXT/ZIP include the synopsis under More settings.',
            zh: '修复 xsw.tw 目录页为空的问题 (#43)。更多设置中可选择界面语言和 TXT/ZIP 是否包含简介。'
        };
        const latest = `<h3>v${ndEscapeHtml(getNovelDownloaderScriptVersion())}</h3>${docList([changes[uiLanguage]])}`;
        const epubVersion = `<h3>v3.5.448.27</h3>${docList([epubChanges[uiLanguage]])}`;
        const wikiVersion = `<h3>v3.5.448.26</h3>${docList([wikiChanges[uiLanguage]])}`;
        const lastVersion = `<h3>v3.5.448.25</h3>${docList([previous[uiLanguage]])}`;
        if (uiLanguage !== 'vi') return latest + epubVersion + wikiVersion + lastVersion;
        return [
            latest, epubVersion, wikiVersion, lastVersion,
            '<h3>v3.5.448.21</h3>',
            docList([
                'Sửa tải truyện trên <b>52书库</b> và thêm tên miền <b>256wx.org</b> cho <b>256文学</b>. Cập nhật thông tin truyện, mục lục và vùng nội dung theo bố cục hiện tại (<b>#32</b>).',
                'Không lưu toàn bộ trang web khi thiếu vùng nội dung chương. Tải thật và xem thử đều báo lỗi để tránh ghép trang lỗi vào file truyện.',
                'Nếu bản tải dở trước đây đã lưu sai nội dung, hãy tải lại từ đầu sau khi cập nhật. Với hai web này, mỗi mục trong danh sách tương ứng một trang đọc của web.'
            ]),
            '<h3>Các bản trước (tóm tắt)</h3>',
            docList([
                'v3.5.448.19: thêm Talebed với phân trang mục lục, chữ Trung, bìa canvas và cửa sổ xác minh tự động (#31).',
                'v3.5.448.18: thêm Shuqi, sửa Fantinovels, bổ sung <code>user_key</code> tùy chọn cho JJWXC và chặn lưu nội dung có kiểu mã hóa chưa hỗ trợ.',
                'v3.5.448.17: hàng chờ tải liên tab, lưu task chờ/tiếp tục, giảm spam log, sửa iHuaben, thêm XJJXS/AZXXS, form Yêu cầu rule, EPUB 2/3 và nâng cấp Rule Editor.',
                'v3.5.448.15: nâng UX chọn/xem thử chương, refresh info/mục lục, rule POPO, tên file/credit và cơ chế an toàn Debug Bridge.',
                'v3.5.448.12: thêm Rule Editor, Danh sách hỗ trợ, Debug Bridge, khôi phục task tải dở và cải thiện Console/Quản lý tải xuống.',
                'v3.5.448.x: bỏ phụ thuộc AntiClear, thêm nút nổi Novel Downloader, Hướng dẫn/Changelog trong script, tab Cài đặt và thanh tiến độ sticky <b>x / y</b>.',
                'v3.5.447.x: đưa UI vào Shadow Root, thêm bảng Console trong UI, cải thiện Quản lý tải xuống, queue/history/resume, dọn thẻ cũ sau 30 ngày.',
                'Các bản cũ hơn: bổ sung rule web, cải thiện tải thủ công, tải ảnh/EPUB/TEXT/ZIP và helper viết rule tùy chỉnh.'
            ])
        ].join('');
    }

    function ensureNovelDownloaderDocsModal() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderDocsStyle', [
            `#${ND_DOC_MODAL_ID}{position:fixed;inset:0;z-index:1000005;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(15,23,42,.54);pointer-events:auto;font-family:Arial,sans-serif;color:#111827;}`,
            `#${ND_DOC_MODAL_ID}.is-visible{display:flex;}`,
            `#${ND_DOC_MODAL_ID} .nd-doc-window{width:min(760px,calc(100vw - 28px));max-height:min(780px,calc(100vh - 28px));display:flex;flex-direction:column;background:#f8fafc;border:1px solid rgba(148,163,184,.55);border-radius:12px;box-shadow:0 22px 60px rgba(15,23,42,.34);overflow:hidden;}`,
            `#${ND_DOC_MODAL_ID} .nd-doc-header{display:flex;align-items:center;gap:12px;padding:13px 16px;background:linear-gradient(135deg,#0f172a,#14532d 52%,#7f1d1d);color:#fff;}`,
            `#${ND_DOC_MODAL_ID} .nd-doc-title{font-weight:700;font-size:16px;line-height:1.25;}`,
            `#${ND_DOC_MODAL_ID} .nd-doc-spacer{flex:1 1 auto;}`,
            `#${ND_DOC_MODAL_ID} button{border:1px solid rgba(255,255,255,.35);border-radius:7px;background:rgba(255,255,255,.12);color:#fff;padding:6px 10px;cursor:pointer;font-size:12px;}`,
            `#${ND_DOC_MODAL_ID} button:hover{background:rgba(255,255,255,.22);}`,
            `#${ND_DOC_MODAL_ID} .nd-doc-body{overflow:auto;padding:16px 18px 20px;font-size:13px;line-height:1.55;}`,
            `#${ND_DOC_MODAL_ID} h3{margin:14px 0 7px;font-size:15px;line-height:1.3;color:#0f172a;}`,
            `#${ND_DOC_MODAL_ID} h3:first-child{margin-top:0;}`,
            `#${ND_DOC_MODAL_ID} ul{margin:0 0 8px 18px;padding:0;}`,
            `#${ND_DOC_MODAL_ID} li{margin:4px 0;}`,
            `#${ND_DOC_MODAL_ID} code{background:#e2e8f0;border:1px solid #cbd5e1;border-radius:4px;padding:1px 4px;font-family:Consolas,Menlo,Monaco,"Courier New",monospace;font-size:12px;}`
        ].join(''));
        let modal = root.querySelector(`#${ND_DOC_MODAL_ID}`);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = ND_DOC_MODAL_ID;
            modal.innerHTML = [
                '<div class="nd-doc-window" role="dialog" aria-modal="true">',
                '  <div class="nd-doc-header">',
                '    <span class="nd-doc-title" data-role="title">Hướng dẫn</span>',
                '    <span class="nd-doc-spacer"></span>',
                '    <button type="button" data-action="close-doc">Đóng</button>',
                '  </div>',
                '  <div class="nd-doc-body" data-role="body"></div>',
                '</div>'
            ].join('');
            modal.addEventListener('click', (event) => {
                if (event.target === modal || event.target.closest('[data-action="close-doc"]')) {
                    modal.classList.remove('is-visible');
                }
            });
            localizeTemplate(modal);
            root.appendChild(modal);
        }
        return modal;
    }

    function openNovelDownloaderDocModal(title, contentHtml) {
        const modal = ensureNovelDownloaderDocsModal();
        modal.querySelector('[data-role="title"]').textContent = title;
        modal.querySelector('[data-role="body"]').innerHTML = contentHtml;
        modal.classList.add('is-visible');
    }

    function openNovelDownloaderGuide() {
        openNovelDownloaderDocModal(ndText('Hướng dẫn Novel Downloader'), getNovelDownloaderGuideHtml());
    }

    function openNovelDownloaderChangelog() {
        openNovelDownloaderDocModal(ndText('Changelog Novel Downloader'), getNovelDownloaderChangelogHtml());
    }

    function isHiddenSupportedSiteEntry(site = {}) {
        const text = [
            site.name,
            site.siteName,
            site.ruleName,
            site.file,
            ...(Array.isArray(site.domains) ? site.domains : [])
        ].join(' ').toLowerCase();
        const hiddenNeedles = [
            String.fromCharCode(115, 97, 110, 103, 116, 97, 99, 118, 105, 101, 116),
            String.fromCharCode(115, 97, 110, 103, 32, 116, 97, 99, 32, 118, 105, 101, 116),
            String.fromCharCode(115, 225, 110, 103, 32, 116, 225, 99, 32, 118, 105, 7879, 116)
        ];
        return hiddenNeedles.some(needle => text.includes(needle));
    }

    function normalizeSupportedSitesPayload(payload) {
        const sites = Array.isArray(payload) ? payload : (Array.isArray(payload && payload.sites) ? payload.sites : []);
        const normalizedSites = sites
            .map((site = {}) => {
                const domains = Array.isArray(site.domains)
                    ? site.domains.map(domain => String(domain || '').trim()).filter(Boolean)
                    : [];
                return {
                    name: String(site.name || site.siteName || site.ruleName || site.file || 'Chưa đặt tên').trim(),
                    ruleName: String(site.ruleName || site.name || site.siteName || site.file || '').trim(),
                    file: String(site.file || '').trim(),
                    kind: String(site.kind || 'special').trim(),
                    domains: Array.from(new Set(domains)).sort()
                };
            })
            .filter(site => site.name && !isHiddenSupportedSiteEntry(site));
        return Object.assign({}, payload && typeof payload === 'object' ? payload : {}, {
            sites: normalizedSites
        });
    }

    function requestSupportedSitesRemote() {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url: `${ND_SUPPORTED_SITES_REMOTE_URL}&t=${Date.now()}`,
                timeout: 15000,
                onload: (response) => {
                    if (!response || response.status < 200 || response.status >= 300) {
                        reject(new Error(`HTTP ${response && response.status}`));
                        return;
                    }
                    try {
                        resolve(JSON.parse(response.responseText || '{}'));
                    } catch (error) {
                        reject(error);
                    }
                },
                onerror: () => reject(new Error('Không thể tải danh sách hỗ trợ.')),
                ontimeout: () => reject(new Error('Tải danh sách hỗ trợ quá thời gian chờ.'))
            });
        });
    }

    async function loadNovelDownloaderSupportedSites() {
        try {
            const payload = normalizeSupportedSitesPayload(await requestSupportedSitesRemote());
            if (payload.sites.length) {
                await GM_setValue(ND_SUPPORTED_SITES_CACHE_KEY, payload);
            }
            return { payload, fromCache: false };
        } catch (error) {
            const cached = await GM_getValue(ND_SUPPORTED_SITES_CACHE_KEY, null);
            if (cached) {
                return { payload: normalizeSupportedSitesPayload(cached), fromCache: true, error };
            }
            throw error;
        }
    }

    function ensureNovelDownloaderSupportedSitesModal() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderSupportedSitesStyle', [
            `#${ND_SUPPORTED_SITES_MODAL_ID}{position:fixed;inset:0;z-index:1000006;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(15,23,42,.54);pointer-events:auto;font-family:Arial,sans-serif;color:#111827;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID}.is-visible{display:flex;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-window{width:min(820px,calc(100vw - 28px));max-height:min(780px,calc(100vh - 28px));display:flex;flex-direction:column;background:#f8fafc;border:1px solid rgba(148,163,184,.55);border-radius:12px;box-shadow:0 22px 60px rgba(15,23,42,.34);overflow:hidden;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-header{display:flex;align-items:center;gap:12px;padding:13px 16px;background:#0f172a;color:#fff;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-title{font-weight:700;font-size:16px;line-height:1.25;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-spacer{flex:1 1 auto;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} button{border:1px solid rgba(255,255,255,.35);border-radius:7px;background:rgba(255,255,255,.12);color:#fff;padding:6px 10px;cursor:pointer;font-size:12px;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} button:hover{background:rgba(255,255,255,.22);}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-toolbar{display:grid;gap:8px;padding:12px 14px;border-bottom:1px solid #e2e8f0;background:#eef2ff;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} input{width:100%;border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#0f172a;padding:8px 10px;font-size:13px;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-meta{font-size:12px;color:#475569;line-height:1.4;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-body{overflow:auto;padding:12px 14px 16px;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-status{font-size:13px;color:#475569;padding:10px;border:1px dashed #cbd5e1;border-radius:8px;background:#fff;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-list{display:grid;gap:8px;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-row{display:grid;gap:5px;padding:10px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-name{font-size:14px;font-weight:700;color:#0f172a;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-domains{display:flex;flex-wrap:wrap;gap:5px;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-domain{display:inline-flex;align-items:center;border:1px solid #cbd5e1;border-radius:999px;background:#f8fafc;color:#334155;padding:2px 7px;font-size:12px;line-height:1.4;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-file{font-size:12px;color:#64748b;word-break:break-all;font-family:Consolas,Menlo,Monaco,"Courier New",monospace;}`
        ].join(''));
        let modal = root.querySelector(`#${ND_SUPPORTED_SITES_MODAL_ID}`);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = ND_SUPPORTED_SITES_MODAL_ID;
            modal.innerHTML = [
                '<div class="nd-supported-window" role="dialog" aria-modal="true">',
                '  <div class="nd-supported-header">',
                '    <span class="nd-supported-title">Danh sách web hỗ trợ</span>',
                '    <span class="nd-supported-spacer"></span>',
                '    <button type="button" data-action="close-supported-sites">Đóng</button>',
                '  </div>',
                '  <div class="nd-supported-toolbar">',
                '    <input data-role="search" autocomplete="off" placeholder="Tìm theo domain hoặc tên rule">',
                '    <div class="nd-supported-meta" data-role="meta">Đang tải danh sách từ repo...</div>',
                '  </div>',
                '  <div class="nd-supported-body">',
                '    <div class="nd-supported-status" data-role="status">Đang tải...</div>',
                '    <div class="nd-supported-list" data-role="list"></div>',
                '  </div>',
                '</div>'
            ].join('');
            modal.addEventListener('click', (event) => {
                if (event.target === modal || event.target.closest('[data-action="close-supported-sites"]')) {
                    modal.classList.remove('is-visible');
                }
            });
            localizeTemplate(modal);
            root.appendChild(modal);
        }
        return modal;
    }

    async function openNovelDownloaderSupportedSites() {
        const modal = ensureNovelDownloaderSupportedSitesModal();
        const input = modal.querySelector('[data-role="search"]');
        const meta = modal.querySelector('[data-role="meta"]');
        const status = modal.querySelector('[data-role="status"]');
        const list = modal.querySelector('[data-role="list"]');
        const state = { sites: [], query: '' };
        const render = () => {
            const query = String(input.value || '').trim().toLowerCase();
            const matched = !query ? state.sites : state.sites.filter((site) => [
                site.name,
                site.ruleName,
                site.file,
                ...(site.domains || [])
            ].join(' ').toLowerCase().includes(query));
            meta.textContent = [
                ndText('Hiển thị {0} rule', `${matched.length}/${state.sites.length}`),
                modal.dataset.updatedAt && `${ndText('cập nhật')} ${modal.dataset.updatedAt}`,
                modal.dataset.fromCache === '1' && ndText('bản cache'),
            ].filter(Boolean).join(' - ');
            status.style.display = matched.length ? 'none' : 'block';
            status.textContent = state.sites.length ? ndText('Không tìm thấy rule phù hợp.') : ndText('Chưa có dữ liệu.');
            list.innerHTML = matched.map((site) => {
                const domains = (site.domains || []).map(domain => `<span class="nd-supported-domain">${ndEscapeHtml(domain)}</span>`).join('');
                return [
                    '<div class="nd-supported-row">',
                    `  <div class="nd-supported-name">${ndEscapeHtml(site.name)}</div>`,
                    `  <div class="nd-supported-domains">${domains || '<span class="nd-supported-domain">Chưa rõ domain</span>'}</div>`,
                    `  <div class="nd-supported-file">${ndEscapeHtml(site.file || site.kind || '')}</div>`,
                    '</div>'
                ].join('');
            }).join('');
        };
        input.value = '';
        input.disabled = true;
        input.oninput = render;
        status.style.display = 'block';
        status.textContent = ndText('Đang tải danh sách từ repo...');
        list.innerHTML = '';
        meta.textContent = ndText('Đang tải danh sách từ repo...');
        modal.dataset.updatedAt = '';
        modal.dataset.fromCache = '0';
        modal.classList.add('is-visible');
        try {
            const { payload, fromCache, error } = await loadNovelDownloaderSupportedSites();
            state.sites = payload.sites || [];
            modal.dataset.updatedAt = payload.updatedAt || '';
            modal.dataset.fromCache = fromCache ? '1' : '0';
            input.disabled = false;
            render();
            if (fromCache && error) {
                status.style.display = 'block';
                status.textContent = `${ndText('Không tải được bản mới, đang dùng cache.')} ${error.message || error}`;
            }
            input.focus();
        } catch (error) {
            input.disabled = false;
            status.style.display = 'block';
            status.textContent = `${ndText('Không tải được danh sách hỗ trợ:')} ${error.message || error}`;
            meta.textContent = ndText('Chưa có dữ liệu.');
        }
    }

    // ============================================================================
    // Rule Request Form: site detection, page diagnostics & issue draft
    // ============================================================================

    const RULE_REQUEST_ISSUES_URL = 'https://github.com/BaoBao666888/Novel-Downloader5/issues';
    // GitHub rejects longer "new issue" links.
    const RULE_REQUEST_MAX_URL_LENGTH = 7600;
    // Vietnamese values go into the issue, ndText(value) goes into the form.
    const RULE_REQUEST_SYMPTOMS = {
        catalog: 'Không lấy được danh sách chương',
        partial: 'Danh sách chương bị thiếu hoặc sai thứ tự',
        content: 'Không tải được nội dung chương',
        garbled: 'Nội dung chương bị sai, lỗi font hoặc lẫn rác',
        title: 'Thiếu hoặc sai tên chương',
        info: 'Sai tên truyện, tác giả, bìa hoặc tóm tắt',
        other: 'Lỗi khác'
    };
    const RULE_REQUEST_ACCESS = {
        needLogin: 'Cần đăng nhập',
        needVip: 'Có chương VIP hoặc trả phí',
        needVerify: 'Có Cloudflare hoặc captcha'
    };

    function parseHttpUrl(value) {
        try {
            const url = new URL(String(value || '').trim());
            return /^https?:$/.test(url.protocol) ? url : null;
        } catch (error) {
            return null;
        }
    }

    function normalizeRuleHost(host) {
        return String(host || '').toLowerCase().replace(/^(?:www|m|wap|h5|mobile)\.(?=[^.]+\.)/, '');
    }

    function ruleSourceMentionsHost(rule, host) {
        const base = normalizeRuleHost(host);
        if (!base) return false;
        const source = [].concat(rule.url, rule.chapterUrl, rule.filter)
            .filter(Boolean).map(String).join('\n').replace(/\\/g, '').toLowerCase();
        for (let index = source.indexOf(base); index !== -1; index = source.indexOf(base, index + 1)) {
            const before = source[index - 1] || '';
            const after = source.slice(index + base.length);
            if (!/[\w-]/.test(before) && !/^(?:[\w-]|\.[a-z])/.test(after)) return true;
        }
        return false;
    }

    function ruleMatchesUrl(rule, href) {
        return [].concat(rule.url, rule.chapterUrl).filter(Boolean).some((pattern) => href.match(pattern));
    }

    /**
     * Decides whether a book URL already has a rule.
     * status: matched | custom | domain | outdated | template | none; type: fix | add.
     */
    function detectRuleRequestTarget(href, { activeRule, activeHref, genericRule, specialRules = [], templateRules = [], supportedSites = [] } = {}) {
        const url = parseHttpUrl(href);
        if (!url) return { status: 'none', type: 'add', host: '', ruleName: '' };
        const host = url.hostname.toLowerCase();
        const base = normalizeRuleHost(host);
        const result = (status, type, ruleName = '') => ({ status, type, host, ruleName });
        const builtInRules = specialRules.filter((rule) => !rule.__ndCustomRule && !templateRules.includes(rule));
        const builtIn = builtInRules.find((rule) => ruleMatchesUrl(rule, url.href))
            || builtInRules.find((rule) => ruleSourceMentionsHost(rule, host));
        const activeUrl = parseHttpUrl(activeHref);
        const active = activeRule && activeRule !== genericRule && activeUrl && activeUrl.hostname === url.hostname ? activeRule : null;

        if (active && active.__ndCustomRule) return result('custom', builtIn ? 'fix' : 'add', active.siteName);
        if (active && !templateRules.includes(active)) return result('matched', 'fix', active.siteName);
        if (builtIn) return result(ruleMatchesUrl(builtIn, url.href) ? 'matched' : 'domain', 'fix', builtIn.siteName);

        const site = supportedSites.find((item) => (item.domains || []).some((domain) => normalizeRuleHost(domain) === base));
        if (site) {
            const installed = builtInRules.some((rule) => rule.siteName === site.ruleName || rule.siteName === site.name);
            return result(installed ? 'domain' : 'outdated', 'fix', site.name);
        }
        if (active) return result('template', 'add', active.siteName);
        return result('none', 'add');
    }

    function redactSensitiveText(value) {
        const hidden = '[đã ẩn]';
        const keys = '[\\w-]*(?:token|cookie|passwd|password|secret|session|user_?key|api_?key|authorization|signature)[\\w-]*|sid|auth|sign';
        return String(value || '')
            .replace(/((?:set-)?cookie|authorization)(\s*:\s*)[^\r\n]+/gi, `$1$2${hidden}`)
            .replace(/\bBearer\s+[\w.~+/=-]+/gi, `Bearer ${hidden}`)
            .replace(new RegExp(`(["']?\\b(?:${keys})\\b["']?\\s*[:=]\\s*)("[^"\\r\\n]*"|'[^'\\r\\n]*'|[^\\s"'&,;)}\\]]{4,})`, 'gi'), `$1${hidden}`)
            .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, hidden);
    }

    function cleanRuleRequestUrl(value) {
        const url = parseHttpUrl(value);
        if (!url) return '';
        url.username = '';
        url.password = '';
        for (const key of [...url.searchParams.keys()]) {
            if (/^(?:utm_.*|fbclid|gclid|spm)$|token|session|password|secret|user_?key|api_?key|^sid$|^auth|^sign/i.test(key)) url.searchParams.delete(key);
        }
        return url.href;
    }

    function collectRuleRequestLogs(entries = []) {
        const pad = (number) => String(number).padStart(2, '0');
        const seen = new Set();
        return entries
            .filter((entry) => entry && (entry.type === 'error' || entry.type === 'warn'))
            .reverse()
            .map((entry) => {
                const text = String(entry.text || '')
                    .replace(/(?:chrome|moz|safari-web)-extension:\/\/\S*?((?::\d+){1,2})(?=\)|\s|$)/g, 'script$1')
                    .replace(/\s*<(?:!doctype|html)[\s\S]*$/i, ' [HTML đã lược bỏ]')
                    .trim().slice(0, 700);
                const time = entry.time instanceof Date ? `[${pad(entry.time.getHours())}:${pad(entry.time.getMinutes())}:${pad(entry.time.getSeconds())}] ` : '';
                return { text, line: `${time}${entry.type.toUpperCase()} ${text}` };
            })
            .filter(({ text }) => text && !seen.has(text) && seen.add(text))
            .slice(0, 8)
            .reverse()
            .map(({ line }) => redactSensitiveText(line))
            .join('\n');
    }

    function getBrowserLabel(info = GM_info, nav = navigator) {
        const platform = info.platform || {};
        if (platform.browserName) return `${platform.browserName} ${platform.browserVersion || ''}`.trim();
        const ua = String(nav.userAgent || '');
        const known = [
            ['Microsoft Edge', /\bEdg(?:A|iOS)?\/([\d.]+)/],
            ['Opera', /\b(?:OPR|OPiOS)\/([\d.]+)/],
            ['Samsung Internet', /\bSamsungBrowser\/([\d.]+)/],
            ['Firefox', /\b(?:Firefox|FxiOS)\/([\d.]+)/],
            ['Chrome', /\b(?:Chrome|CriOS)\/([\d.]+)/],
            ['Safari', /\bVersion\/([\d.]+).*Safari\//]
        ];
        const match = known.map(([name, pattern]) => [name, ua.match(pattern)]).find(([, found]) => found);
        const os = (ua.match(/Android [\d.]+|iPhone|iPad|Windows NT [\d.]+|Mac OS X|CrOS|Linux/) || [])[0];
        const label = match ? `${match[0]} ${match[1][1]}` : 'Không rõ';
        return os ? `${label} (${os})` : label;
    }

    function describeElementSelector(element) {
        if (!element || !element.tagName) return '';
        const tag = element.tagName.toLowerCase();
        const usable = (name) => /^[A-Za-z][\w-]*$/.test(name) && !/\d{4,}/.test(name);
        if (element.id && usable(element.id)) return `#${element.id}`;
        const classes = Array.from(element.classList || []).filter(usable).slice(0, 2);
        if (classes.length || !element.parentElement || tag === 'body') return [tag, ...classes].join('.');
        return `${describeElementSelector(element.parentElement)}>${tag}`;
    }

    /** Finds the chapter list, reading text and page links so a new rule can be written faster. */
    function analyzeRuleRequestPage(doc, href) {
        const base = parseHttpUrl(href);
        const chapterText = /第\s*[\d零〇一二三四五六七八九十百千两兩]+\s*[章节節回话話卷]|\bchapter\s*\d+|chương\s*\d+|^\s*\d+\s*[.、:：-]/i;
        const groups = new Map();
        const links = Array.from(doc.querySelectorAll('a[href]')).map((element) => ({ element, url: parseHttpUrl(element.href), text: String(element.textContent || '').trim() }));
        for (const link of links) {
            if (!link.url || !link.text || !base || link.url.hostname !== base.hostname || !/\d/.test(link.url.pathname + link.url.search)) continue;
            const pattern = (link.url.pathname + link.url.search).replace(/\d+/g, '{số}');
            const group = groups.get(pattern) || { pattern, items: [], score: 0 };
            group.items.push(link);
            group.score += chapterText.test(link.text) ? 4 : 1;
            groups.set(pattern, group);
        }
        // Plain numbered links alone are often book lists, so require some chapter-like titles.
        const best = Array.from(groups.values())
            .filter((group) => group.items.length >= 3 && group.items.some((item) => chapterText.test(item.text)))
            .sort((a, b) => b.score - a.score)[0];
        let catalog = null;
        if (best) {
            let container = best.items[Math.floor(best.items.length / 2)].element.parentElement;
            const covers = (element) => best.items.filter((item) => element.contains(item.element)).length;
            while (container.parentElement && covers(container) < best.items.length * 0.8) container = container.parentElement;
            const inside = best.items.filter((item) => container.contains(item.element));
            catalog = {
                selector: `${describeElementSelector(container)} a`,
                pattern: best.pattern,
                count: new Set(best.items.map((item) => item.url.href)).size,
                sampleUrl: inside[0].url.href,
                sampleTitle: inside[0].text
            };
        }

        let content = null;
        for (const element of doc.querySelectorAll('article,section,div,td')) {
            const length = Array.from(element.childNodes).reduce((total, node) => {
                if (node.nodeType === 3) return total + node.data.trim().length;
                return total + (/^(?:P|BR|SPAN)$/.test(node.nodeName) ? node.textContent.trim().length : 0);
            }, 0);
            if (length >= 200 && (!content || length > content.length)) content = { selector: describeElementSelector(element), length };
        }

        const findLink = (pattern) => {
            const link = links.find((item) => item.url && base && item.url.hostname === base.hostname && item.url.href !== base.href && item.text.length <= 12 && pattern.test(item.text));
            return link ? link.url.href : '';
        };
        const meta = (...names) => {
            for (const name of names) {
                const element = doc.querySelector(`meta[property="${name}"],meta[name="${name}"]`);
                if (element && element.content) return element.content.trim();
            }
            return '';
        };
        return {
            title: String(doc.title || '').trim(),
            siteName: meta('og:site_name'),
            bookName: meta('og:novel:book_name', 'og:title'),
            charset: doc.characterSet || '',
            heading: ['h1', 'h2'].map((tag) => doc.querySelector(tag)).filter(Boolean).map((element) => element.textContent.trim())[0] || '',
            hasNovelMeta: Boolean(doc.querySelector('meta[property^="og:novel:"]')),
            catalog,
            content,
            nextUrl: findLink(/下一[页頁章]|下[页頁]|trang sau|chương sau|^next/i),
            catalogUrl: findLink(/目[录錄]|书页|書頁|mục lục|catalog|contents/i),
            needLogin: Boolean(doc.querySelector('input[type="password"]')),
            needVerify: Boolean(doc.querySelector('script[src*="challenge-platform"],.cf-turnstile,.g-recaptcha,.h-captcha,iframe[src*="captcha"]'))
        };
    }

    function buildRuleRequestDiagnostics({ detection, isFix, page, samePage, book = {}, chapters, vipCount = 0, mode, ruleFile, selectorCounts = [] }) {
        const short = (value, max = 60) => {
            const text = String(value || '').replace(/\s+/g, ' ').trim();
            return text.length > max ? `${text.slice(0, max)}…` : text;
        };
        const statusText = {
            matched: `Đã có rule: ${detection.ruleName}`,
            custom: `Đang chạy rule tùy chỉnh: ${detection.ruleName}`,
            domain: `Domain đã có rule (${detection.ruleName}) nhưng rule không nhận URL này`,
            outdated: `Đã có rule ở bản mới (${detection.ruleName}), script đang cài chưa có`,
            template: `Chưa có rule riêng, đang dùng rule mẫu: ${detection.ruleName}`,
            none: 'Chưa có rule'
        }[detection.status];
        const lines = [`Nhận diện: ${statusText}`];
        if (isFix !== (detection.type === 'fix')) lines.push('Lưu ý: người gửi chọn loại yêu cầu khác với nhận diện của script');
        if (ruleFile) lines.push(`File rule: ${ruleFile}`);
        if (!samePage) {
            lines.push('Form được mở từ website khác nên không có dữ liệu trang');
            return lines;
        }
        lines.push(`Chế độ: ${mode === 2 ? 'trang chương' : 'mục lục'}, charset ${page.charset || 'không rõ'}`);
        lines.push(`Tiêu đề trang: ${short(page.title)}`);
        if (isFix) {
            lines.push(`Tên truyện: ${short(book.title) || 'không lấy được'}`);
            lines.push(`Tác giả: ${short(book.writer, 30) || 'không lấy được'}`);
            lines.push(`Bìa: ${book.cover ? 'có' : 'không'}, tóm tắt: ${book.intro ? 'có' : 'không'}`);
        }
        if (Array.isArray(chapters)) {
            lines.push(`Số chương lấy được: ${chapters.length}${vipCount ? ` (VIP: ${vipCount})` : ''}`);
            if (chapters.length > 1) lines.push(`Chương đầu/cuối: ${short(chapters[0].title, 30) || 'không tên'} / ${short(chapters[chapters.length - 1].title, 30) || 'không tên'}`);
        } else {
            lines.push('Số chương lấy được: lỗi khi lấy danh sách');
        }
        selectorCounts.forEach(({ name, count }) => lines.push(`Selector ${name} trên trang này: ${count} phần tử`));
        if (page.catalog) {
            lines.push(`Gợi ý mục lục: ${page.catalog.selector} (${page.catalog.count} link dạng ${short(page.catalog.pattern)})`);
        }
        if (!isFix || detection.status === 'domain') {
            if (page.content) lines.push(`Gợi ý nội dung: ${page.content.selector} (${page.content.length} ký tự)`);
            if (page.heading) lines.push(`h1/h2: ${short(page.heading, 40)}`);
            if (page.hasNovelMeta) lines.push('Có thẻ meta og:novel');
        }
        if (page.nextUrl) lines.push(`Trang kế: ${page.nextUrl}`);
        return lines;
    }

    function buildRuleRequestIssue({ isFix, siteName, storyUrl, chapterUrl, ruleName, symptom, details, access = [], diagnostics = [], logs = '', environment = [] }) {
        const host = parseHttpUrl(storyUrl).hostname;
        const issueTitle = isFix
            ? `[Sửa rule] ${ruleName || siteName || host} (${host}) - ${symptom}`
            : `[Thêm rule] ${host}${siteName && siteName !== host ? ` - ${siteName}` : ''}`;
        const makeBody = (logText, diagnosticLines, detailText) => redactSensitiveText([
            `## Loại yêu cầu\n${isFix ? 'Sửa rule hiện có' : 'Thêm website mới'}`,
            `## Website\n- Tên: ${siteName || host}\n- Domain: ${host}\n- Trang truyện: ${storyUrl}\n- Chương mẫu: ${chapterUrl || 'Chưa có'}${isFix ? `\n- Rule: ${ruleName || 'Chưa nhận diện'}` : ''}`,
            isFix && `## Lỗi gặp phải\n${symptom}`,
            detailText && `## Mô tả\n${detailText}`,
            access.length && `## Truy cập\n${access.map((item) => `- ${item}`).join('\n')}`,
            diagnosticLines.length && `## Thông tin tự thu thập\n${diagnosticLines.map((line) => `- ${line}`).join('\n')}`,
            logText && `## Log lỗi\n\`\`\`text\n${logText.replace(/```/g, "'''")}\n\`\`\``,
            `## Môi trường\n${environment.map((line) => `- ${line}`).join('\n')}`
        ].filter(Boolean).join('\n\n'));
        const makeUrl = (body) => `${RULE_REQUEST_ISSUES_URL}/new?title=${encodeURIComponent(redactSensitiveText(Array.from(issueTitle).slice(0, 180).join('')))}&body=${encodeURIComponent(body)}`;
        const body = makeBody(logs, diagnostics, details);
        let url = makeUrl(body);
        const fits = () => url.length <= RULE_REQUEST_MAX_URL_LENGTH;
        const shrink = (value, render) => {
            const chars = Array.from(value);
            let low = 0;
            let high = chars.length;
            while (low < high) {
                const middle = Math.ceil((low + high) / 2);
                url = makeUrl(render(chars, middle));
                if (fits()) low = middle;
                else high = middle - 1;
            }
            url = makeUrl(render(chars, low));
        };
        const truncated = !fits();
        // Newest log lines matter most, then the diagnostics, then the end of a very long description.
        if (!fits()) shrink(logs, (chars, size) => makeBody(size ? `…${chars.slice(chars.length - size).join('')}` : '', diagnostics, details));
        if (!fits()) shrink(details, (chars, size) => makeBody('', diagnostics.slice(0, 6), `${chars.slice(0, size).join('')}…`));
        return { title: issueTitle, body, url, truncated };
    }

    function getRuleRequestDetection(href, supportedSites = []) {
        return detectRuleRequestTarget(href, {
            activeRule: Storage && Storage.rule,
            activeHref: location.href,
            genericRule: Rule,
            specialRules: Rule.special,
            templateRules: Rule.template,
            supportedSites
        });
    }

    function getRuleRequestButtonLabel() {
        return getRuleRequestDetection(location.href).type === 'fix' ? 'Báo lỗi rule' : 'Yêu cầu thêm web';
    }

    function searchRuleRequestIssues(host) {
        return new Promise((resolve) => {
            const query = `repo:BaoBao666888/Novel-Downloader5 is:issue is:open "${host}"`;
            GM_xmlhttpRequest({
                method: 'GET',
                url: `https://api.github.com/search/issues?per_page=3&q=${encodeURIComponent(query)}`,
                headers: { Accept: 'application/vnd.github+json' },
                anonymous: true,
                timeout: 10000,
                onload: (response) => {
                    try {
                        const items = response.status === 200 ? JSON.parse(response.responseText).items : [];
                        resolve(items.map((item) => ({ number: Number(item.number), title: String(item.title || '') })));
                    } catch (error) {
                        resolve([]);
                    }
                },
                onerror: () => resolve([]),
                ontimeout: () => resolve([])
            });
        });
    }

    function ensureNovelDownloaderRuleRequestModal() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        const id = `#${ND_RULE_REQUEST_MODAL_ID}`;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderRuleRequestStyle', [
            `${id} [data-role="detection"] b{display:block;overflow-wrap:anywhere;}`,
            `${id} .nd-rule-request-types{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0;padding:0;border:0;}`,
            `${id} .nd-rule-request-types label{padding:10px 12px;border:1px solid var(--nd-ui-line-strong);border-radius:var(--nd-ui-radius);}`,
            `${id} .nd-rule-request-types label:has(input:checked){border-color:var(--nd-ui-accent);background:var(--nd-ui-accent-soft);}`,
            `${id} .nd-rule-request-types b,${id} .nd-rule-request-types small{display:block;}`,
            `${id} .nd-rule-request-issues a{display:block;overflow-wrap:anywhere;}`,
            `${id} .nd-rule-request-access{display:flex;flex-wrap:wrap;gap:8px 18px;}`,
            `${id} summary{cursor:pointer;font-weight:600;}`,
            `${id} pre{margin:8px 0 12px;white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 var(--nd-ui-mono);}`,
            `${id} [data-role="status"]{flex:1 1 200px;align-self:center;}`,
            `${id} [data-role="status"]:empty{display:none;}`,
            `${id} [data-role="status"].error{color:var(--nd-ui-danger);font-weight:600;}`,
            `${id} [data-role="status"].ok{color:var(--nd-ui-ok);font-weight:600;}`,
            `@media(max-width:560px){${id} .nd-rule-request-types{grid-template-columns:1fr;}}`
        ].join(''));

        let modal = root.querySelector(id);
        if (modal) return modal;
        const options = Object.entries(RULE_REQUEST_SYMPTOMS).map(([value, text]) => `<option value="${value}">${text}</option>`).join('');
        const access = Object.entries(RULE_REQUEST_ACCESS).map(([name, text]) => `<label class="nd-check"><input name="${name}" type="checkbox"><span>${text}</span></label>`).join('');
        modal = document.createElement('div');
        modal.id = ND_RULE_REQUEST_MODAL_ID;
        modal.className = 'nd-modal is-top';
        modal.innerHTML = [
            '<form class="nd-window" role="dialog" aria-modal="true" aria-label="Yêu cầu thêm web hoặc báo lỗi rule" data-role="rule-request-form" novalidate>',
            '  <header class="nd-window-head">',
            '    <h2 class="nd-window-title">Yêu cầu thêm web hoặc báo lỗi rule</h2>',
            '    <button type="button" class="nd-close" data-action="close-rule-request" title="Đóng" aria-label="Đóng">×</button>',
            '  </header>',
            '  <div class="nd-window-body is-stack">',
            '    <div class="nd-note" data-role="detection" aria-live="polite"></div>',
            '    <fieldset class="nd-rule-request-types" aria-label="Loại yêu cầu">',
            '      <label class="nd-check"><input name="requestType" type="radio" value="add"><span><b>Thêm website mới</b><small class="nd-muted">Website chưa có trong danh sách hỗ trợ.</small></span></label>',
            '      <label class="nd-check"><input name="requestType" type="radio" value="fix"><span><b>Báo lỗi rule đã có</b><small class="nd-muted">Website đã hỗ trợ nhưng tải bị lỗi hoặc thiếu.</small></span></label>',
            '    </fieldset>',
            '    <div class="nd-note" data-tone="error" data-role="mismatch" hidden></div>',
            '    <div class="nd-rule-request-issues" data-role="issues" hidden></div>',
            `    <label class="nd-field" data-for="fix"><span>Lỗi bạn gặp *</span><select name="symptom"><option value="">Chọn lỗi</option>${options}</select></label>`,
            '    <label class="nd-field"><span>URL trang truyện *</span><input name="storyUrl" type="url" autocomplete="off" placeholder="https://example.com/book/123"></label>',
            '    <label class="nd-field"><span data-role="chapter-label"></span><input name="chapterUrl" type="url" autocomplete="off" placeholder="https://example.com/book/123/456"></label>',
            '    <label class="nd-field" data-for="add"><span>Tên website</span><input name="siteName" type="text" autocomplete="off"></label>',
            '    <label class="nd-field"><span>Mô tả thêm</span><textarea name="details" placeholder="Bạn đã làm gì, thấy gì. Có thể bỏ trống."></textarea></label>',
            `    <div class="nd-rule-request-access">${access}</div>`,
            '    <details>',
            '      <summary>Thông tin script tự thêm vào issue</summary>',
            '      <pre data-role="diagnostics"></pre>',
            '      <label class="nd-field"><span>Log lỗi</span><textarea name="logs" placeholder="Chưa có log."></textarea></label>',
            '    </details>',
            '    <div class="nd-muted">GitHub sẽ mở trang tạo issue với nội dung đã điền. Hãy kiểm tra lại, bổ sung ảnh nếu cần rồi tự nhấn <b>Create issue</b>. Script không tự đăng issue.</div>',
            '    <label class="nd-check"><input name="safeData" type="checkbox"><span>Tôi đã kiểm tra: nội dung không chứa cookie, token, mật khẩu hay dữ liệu đăng nhập.</span></label>',
            '  </div>',
            '  <footer class="nd-window-foot">',
            '    <span data-role="status" role="status"></span>',
            '    <button type="button" data-action="close-rule-request">Hủy</button>',
            '    <button type="submit" class="primary">Mở GitHub issue</button>',
            '  </footer>',
            '</form>'
        ].join('');
        modal.addEventListener('click', (event) => {
            if (event.target === modal || event.target.closest('[data-action="close-rule-request"]')) {
                modal.classList.remove('is-visible');
            }
        });
        localizeTemplate(modal);
        root.appendChild(modal);
        return modal;
    }

    function openNovelDownloaderRuleRequest({ chapters, vipChapters = [] } = {}) {
        const modal = ensureNovelDownloaderRuleRequestModal();
        const form = modal.querySelector('[data-role="rule-request-form"]');
        const field = form.elements;
        const part = (role) => modal.querySelector(`[data-role="${role}"]`);
        const page = analyzeRuleRequestPage(document, location.href);
        const isChapterPage = Storage.mode === 2;
        const book = Storage.book || {};
        const chapterList = Array.isArray(chapters) ? chapters.filter(Boolean) : null;
        let supportedSites = [];
        let detection = getRuleRequestDetection(location.href);
        let typePicked = false;
        let searchedHost = '';

        form.reset();
        const setStatus = (text = '', tone = '') => {
            part('status').textContent = text;
            part('status').className = tone;
        };
        setStatus();

        field.storyUrl.value = cleanRuleRequestUrl(isChapterPage ? page.catalogUrl : location.href);
        const firstChapter = chapterList && chapterList.find((chapter) => parseHttpUrl(chapter.url));
        // The generic rule often picks menu links, so trust the page scan more on sites without a rule.
        const listedChapter = firstChapter ? firstChapter.url : '';
        const scannedChapter = page.catalog ? page.catalog.sampleUrl : '';
        const logText = collectRuleRequestLogs(window.NDConsole && window.NDConsole.getEntries ? window.NDConsole.getEntries() : []);
        const failedChapter = (logText.match(/Tải chương thất bại: (https?:\/\/\S+)/) || [])[1];
        field.chapterUrl.value = cleanRuleRequestUrl(isChapterPage
            ? location.href
            : (detection.type === 'fix' ? failedChapter || listedChapter || scannedChapter : scannedChapter));
        field.siteName.value = page.siteName || page.title.split(/[|_\-–—,，]/).map((text) => text.trim()).filter(Boolean).pop() || '';
        field.logs.value = logText;
        field.needLogin.checked = page.needLogin;
        field.needVip.checked = vipChapters.length > 0;
        field.needVerify.checked = page.needVerify;
        if (!isChapterPage && (!chapterList || !chapterList.length)) field.symptom.value = 'catalog';
        else if (failedChapter) field.symptom.value = 'content';

        const isFix = () => field.requestType.value === 'fix';
        const isSamePage = () => {
            const url = parseHttpUrl(field.storyUrl.value);
            return !url || url.hostname === location.hostname;
        };
        const getDiagnostics = () => {
            const samePage = isSamePage();
            const rule = Storage.rule || Rule;
            const site = supportedSites.find((item) => item.name === detection.ruleName || item.ruleName === detection.ruleName);
            const countMatches = (selector) => {
                try {
                    return $(selector).length;
                } catch (error) {
                    return 'lỗi';
                }
            };
            return buildRuleRequestDiagnostics({
                detection,
                isFix: isFix(),
                page,
                samePage,
                book,
                chapters: chapterList,
                vipCount: vipChapters.length,
                mode: Storage.mode,
                ruleFile: site && site.file,
                selectorCounts: samePage && rule !== Rule && isFix()
                    ? (isChapterPage ? ['content', 'chapterTitle'] : ['title', 'chapter'])
                        .filter((name) => typeof rule[name] === 'string')
                        .map((name) => ({ name: `${name} "${rule[name]}"`, count: countMatches(rule[name]) }))
                    : []
            }).map(redactSensitiveText);
        };

        const renderDetection = () => {
            const messages = {
                matched: ['{0} đã có rule: {1}', 'Nếu tải bị lỗi, hãy báo lỗi rule. Không cần yêu cầu thêm web.'],
                custom: ['{0} đang chạy rule tùy chỉnh của bạn: {1}', 'Hãy tắt rule tùy chỉnh trong Quản lý rule và thử lại trước khi gửi.'],
                domain: ['{0} đã có rule ({1}) nhưng rule không nhận trang này', 'Hãy mở trang truyện hoặc trang chương. Nếu đang ở đúng trang, có thể website đã thay đổi: hãy báo lỗi rule.'],
                outdated: ['{0} đã có rule ({1}) ở bản mới', 'Script bạn đang cài chưa có rule này. Hãy cập nhật script và thử lại trước khi gửi.'],
                template: ['{0} chưa có rule riêng', 'Script đang dùng rule mẫu chung: {1}. Hãy yêu cầu thêm website mới.'],
                none: ['{0} chưa có rule', 'Hãy yêu cầu thêm website mới.']
            };
            const box = part('detection');
            box.dataset.tone = detection.type === 'fix' ? 'warning' : 'info';
            box.replaceChildren();
            if (!detection.host) {
                box.append(ndText('Nhập URL trang truyện để script nhận diện website.'));
                return;
            }
            const [heading, hint] = messages[detection.status];
            const strong = document.createElement('b');
            strong.textContent = ndText(heading, detection.host, detection.ruleName);
            box.append(strong, ndText(hint, detection.host, detection.ruleName));
            if (detection.status === 'outdated') {
                const link = document.createElement('a');
                link.href = 'https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/novelDownloaderVietSub.user.js';
                link.target = '_blank';
                link.rel = 'noopener';
                link.textContent = ndText('Cập nhật script');
                box.append(' ', link);
            }
        };
        const render = () => {
            const fix = isFix();
            renderDetection();
            modal.querySelectorAll('[data-for]').forEach((element) => {
                element.hidden = element.dataset.for !== (fix ? 'fix' : 'add');
            });
            part('chapter-label').textContent = ndText(fix ? 'URL chương bị lỗi hoặc chương bất kỳ' : 'URL chương mẫu *');
            const mismatch = Boolean(detection.host) && fix !== (detection.type === 'fix');
            part('mismatch').hidden = !mismatch;
            part('mismatch').textContent = !mismatch ? '' : ndText(fix
                ? 'Website này chưa có rule để sửa. Hãy chọn "Thêm website mới", trừ khi script nhận diện nhầm.'
                : 'Website này đã có rule. Hãy chọn "Báo lỗi rule đã có", trừ khi script nhận diện nhầm.');
            part('diagnostics').textContent = getDiagnostics().join('\n');
        };
        const searchIssues = async () => {
            const host = detection.host;
            if (!host || host === searchedHost) return;
            searchedHost = host;
            part('issues').hidden = true;
            const issues = await searchRuleRequestIssues(host);
            if (searchedHost !== host || !issues.length) return;
            const box = part('issues');
            box.replaceChildren(ndText('Đã có issue về website này. Nếu trùng lỗi, hãy bình luận vào đó:'));
            issues.forEach((issue) => {
                const link = document.createElement('a');
                link.href = `${RULE_REQUEST_ISSUES_URL}/${issue.number}`;
                link.target = '_blank';
                link.rel = 'noopener';
                link.textContent = `#${issue.number} ${issue.title}`;
                box.append(link);
            });
            box.hidden = false;
        };
        const detect = () => {
            detection = getRuleRequestDetection(field.storyUrl.value.trim() || location.href, supportedSites);
            if (!typePicked) field.requestType.value = detection.type;
            render();
        };

        form.onchange = (event) => {
            setStatus();
            if (event.target.name === 'requestType') typePicked = true;
            if (event.target.name === 'storyUrl') {
                typePicked = false;
                detect();
                searchIssues();
            } else {
                render();
            }
        };
        modal.ndRender = render;
        if (!modal.dataset.ndRenderBound) {
            modal.dataset.ndRenderBound = '1';
            modal.addEventListener('nd-language-change', () => modal.ndRender());
        }
        form.onsubmit = async (event) => {
            event.preventDefault();
            const fail = (text, element) => {
                setStatus(ndText(text), 'error');
                if (element) element.focus();
            };
            const fix = isFix();
            const story = parseHttpUrl(field.storyUrl.value);
            const chapterText = field.chapterUrl.value.trim();
            const chapter = parseHttpUrl(chapterText);
            if (fix && !field.symptom.value) return fail('Hãy chọn lỗi bạn gặp.', field.symptom);
            if (!story) return fail('Hãy nhập đúng URL trang truyện.', field.storyUrl);
            if (story.pathname === '/' && !story.search && !story.hash) return fail('Đây là trang chủ. Hãy nhập URL của một truyện cụ thể.', field.storyUrl);
            if (chapterText && !chapter) return fail('URL chương không hợp lệ.', field.chapterUrl);
            if (!fix && !chapter) return fail('Hãy nhập URL của một chương mẫu.', field.chapterUrl);
            if (!fix && chapter.href === story.href) return fail('URL chương phải khác URL trang truyện.', field.chapterUrl);
            if (fix && field.symptom.value === 'other' && !field.details.value.trim()) return fail('Hãy mô tả lỗi bạn gặp.', field.details);
            if (!field.safeData.checked) return fail('Hãy xác nhận nội dung không chứa dữ liệu nhạy cảm trước khi mở GitHub.', field.safeData);

            const issue = buildRuleRequestIssue({
                isFix: fix,
                siteName: fix ? detection.ruleName : field.siteName.value.trim(),
                storyUrl: cleanRuleRequestUrl(story.href),
                chapterUrl: chapter ? cleanRuleRequestUrl(chapter.href) : '',
                ruleName: detection.ruleName,
                symptom: RULE_REQUEST_SYMPTOMS[field.symptom.value],
                details: field.details.value.trim(),
                access: Object.keys(RULE_REQUEST_ACCESS).filter((name) => field[name].checked).map((name) => RULE_REQUEST_ACCESS[name]),
                diagnostics: getDiagnostics(),
                logs: field.logs.value.trim(),
                environment: [
                    `Novel Downloader: v${getNovelDownloaderScriptVersion()}`,
                    `Trình duyệt: ${getBrowserLabel()}`,
                    `Userscript manager: ${GM_info.scriptHandler || 'Không rõ'} ${GM_info.version || ''}`.trim()
                ]
            });
            let message = 'Đã mở GitHub. Kiểm tra nội dung rồi tự nhấn Create issue.';
            if (issue.truncated) {
                try {
                    await navigator.clipboard.writeText(issue.body);
                    message = 'Nội dung quá dài nên đã rút gọn. Bản đầy đủ đã được copy, bạn có thể dán vào issue.';
                } catch (error) {
                    message = 'Nội dung quá dài nên đã rút gọn phần log. Bạn có thể dán thêm log vào issue.';
                }
            }
            if (typeof GM_openInTab === 'function') GM_openInTab(issue.url, { active: true, insert: true });
            else window.open(issue.url, '_blank', 'noopener');
            setStatus(ndText(message), 'ok');
            if (typeof window.ndShowToast === 'function') window.ndShowToast(ndText(message), 'success', 5000);
            return undefined;
        };

        detect();
        searchIssues();
        modal.classList.add('is-visible');
        loadNovelDownloaderSupportedSites().then(({ payload }) => {
            supportedSites = payload.sites || [];
            detect();
        }).catch((error) => {
            console.warn('[ND] Không tải được danh sách hỗ trợ để nhận diện website:', error);
        });
    }

    function ensureNovelDownloaderEpubVersionModal() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderEpubVersionStyle', [
            `#${ND_EPUB_VERSION_MODAL_ID}{position:fixed;inset:0;z-index:1000015;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.58);pointer-events:auto;font-family:"Segoe UI",Arial,sans-serif;color:#0f172a;}`,
            `#${ND_EPUB_VERSION_MODAL_ID}.is-visible{display:flex;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} .nd-epub-version-window{width:min(520px,calc(100vw - 28px));background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 24px 70px rgba(15,23,42,.38);overflow:hidden;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} .nd-epub-version-header{padding:12px 15px;background:#134e4a;color:#fff;font-size:15px;font-weight:800;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} .nd-epub-version-body{display:grid;gap:10px;padding:15px;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} .nd-epub-version-help{font-size:12px;line-height:1.5;color:#475569;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} .nd-epub-version-options{display:grid;grid-template-columns:1fr 1fr;gap:10px;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} button{border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#0f172a;padding:10px;cursor:pointer;text-align:left;font-size:13px;font-weight:800;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} button:hover{background:#ecfdf5;border-color:#14b8a6;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} button span{display:block;margin-top:4px;color:#64748b;font-size:11px;font-weight:500;line-height:1.4;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} .nd-epub-version-cancel{justify-self:end;padding:7px 10px;text-align:center;}`,
            `@media(max-width:480px){#${ND_EPUB_VERSION_MODAL_ID} .nd-epub-version-options{grid-template-columns:1fr;}}`
        ].join(''));
        let modal = root.querySelector(`#${ND_EPUB_VERSION_MODAL_ID}`);
        if (modal) return modal;
        modal = document.createElement('div');
        modal.id = ND_EPUB_VERSION_MODAL_ID;
        modal.innerHTML = [
            '<section class="nd-epub-version-window" role="dialog" aria-modal="true" aria-label="Chọn phiên bản EPUB">',
            '  <header class="nd-epub-version-header">Chọn phiên bản EPUB</header>',
            '  <div class="nd-epub-version-body">',
            '    <div class="nd-epub-version-help">EPUB 2 tương thích rộng với máy đọc cũ. EPUB 3 dùng HTML5 và mục lục nav hiện đại.</div>',
            '    <div class="nd-epub-version-options">',
            '      <button type="button" data-version="2">EPUB 2<span>Tương thích tốt với thiết bị và ứng dụng cũ.</span></button>',
            '      <button type="button" data-version="3">EPUB 3<span>Cấu trúc hiện đại, mục lục nav và metadata mới.</span></button>',
            '    </div>',
            '    <button type="button" class="nd-epub-version-cancel" data-action="cancel">Hủy</button>',
            '  </div>',
            '</section>'
        ].join('');
        localizeTemplate(modal);
        root.appendChild(modal);
        return modal;
    }

    function chooseNovelDownloaderEpubVersion() {
        return new Promise((resolve) => {
            const modal = ensureNovelDownloaderEpubVersionModal();
            const finish = (version) => {
                modal.removeEventListener('click', onClick);
                modal.classList.remove('is-visible');
                resolve(version);
            };
            const onClick = (event) => {
                const versionButton = event.target.closest('[data-version]');
                if (versionButton) {
                    finish(versionButton.dataset.version);
                    return;
                }
                if (event.target === modal || event.target.closest('[data-action="cancel"]')) finish(null);
            };
            modal.addEventListener('click', onClick);
            modal.classList.add('is-visible');
        });
    }

    function ensureNovelDownloaderVerifyModal() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderVerifyStyle', [
            `#${ND_VERIFY_MODAL_ID}{position:fixed;inset:0;z-index:1000008;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(15,23,42,.55);pointer-events:auto;font-family:"Segoe UI",Arial,"Noto Sans",sans-serif;color:#111827;}`,
            `#${ND_VERIFY_MODAL_ID}.is-visible{display:flex;}`,
            `#${ND_VERIFY_MODAL_ID} .nd-verify-window{width:min(430px,calc(100vw - 28px));background:#f8fafc;border:1px solid rgba(148,163,184,.65);border-radius:12px;box-shadow:0 22px 60px rgba(15,23,42,.34);overflow:hidden;}`,
            `#${ND_VERIFY_MODAL_ID} .nd-verify-header{display:flex;align-items:center;gap:10px;padding:12px 14px;background:linear-gradient(135deg,#111827,#0f766e);color:#fff;}`,
            `#${ND_VERIFY_MODAL_ID} .nd-verify-title{font-size:15px;font-weight:800;line-height:1.3;}`,
            `#${ND_VERIFY_MODAL_ID} .nd-verify-body{display:grid;gap:12px;padding:15px;}`,
            `#${ND_VERIFY_MODAL_ID} .nd-verify-message{font-size:13px;line-height:1.5;color:#334155;}`,
            `#${ND_VERIFY_MODAL_ID} .nd-verify-image-row{display:flex;gap:8px;align-items:center;}`,
            `#${ND_VERIFY_MODAL_ID} .nd-verify-image{height:46px;min-width:112px;border:1px solid #cbd5e1;border-radius:7px;background:#fff;object-fit:contain;}`,
            `#${ND_VERIFY_MODAL_ID} input{width:100%;height:40px;border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#0f172a;padding:0 10px;font-size:15px;}`,
            `#${ND_VERIFY_MODAL_ID} .nd-verify-actions{display:flex;justify-content:flex-end;gap:8px;}`,
            `#${ND_VERIFY_MODAL_ID} button{border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#0f172a;padding:7px 10px;cursor:pointer;font-size:12px;font-weight:700;}`,
            `#${ND_VERIFY_MODAL_ID} button:hover{background:#eff6ff;border-color:#93c5fd;}`,
            `#${ND_VERIFY_MODAL_ID} button.primary{background:#0f766e;border-color:#14b8a6;color:#fff;}`
        ].join(''));
        let modal = root.querySelector(`#${ND_VERIFY_MODAL_ID}`);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = ND_VERIFY_MODAL_ID;
            modal.innerHTML = [
                '<form class="nd-verify-window" data-role="form">',
                '  <div class="nd-verify-header">',
                '    <span class="nd-verify-title" data-role="title">Xác minh truy cập</span>',
                '  </div>',
                '  <div class="nd-verify-body">',
                '    <div class="nd-verify-message" data-role="message"></div>',
                '    <div class="nd-verify-image-row">',
                '      <img class="nd-verify-image" data-role="image" alt="captcha">',
                '      <button type="button" data-action="refresh">Đổi ảnh</button>',
                '    </div>',
                '    <input data-role="code" autocomplete="off" placeholder="Nhập mã trong ảnh">',
                '    <div class="nd-verify-actions">',
                '      <button type="button" data-action="cancel">Hủy</button>',
                '      <button type="submit" class="primary">Tiếp tục</button>',
                '    </div>',
                '  </div>',
                '</form>'
            ].join('');
            localizeTemplate(modal);
            root.appendChild(modal);
        }
        return modal;
    }

    function refreshNovelDownloaderVerifyImage(img, imageUrl) {
        try {
            const url = new URL(imageUrl, window.location.href);
            url.searchParams.set('t', Date.now());
            img.src = url.href;
        } catch (error) {
            img.src = imageUrl;
        }
    }

    function requestNovelDownloaderVerificationCode(options = {}) {
        return new Promise((resolve, reject) => {
            const modal = ensureNovelDownloaderVerifyModal();
            const form = modal.querySelector('[data-role="form"]');
            const title = modal.querySelector('[data-role="title"]');
            const message = modal.querySelector('[data-role="message"]');
            const img = modal.querySelector('[data-role="image"]');
            const input = modal.querySelector('[data-role="code"]');
            const submitButton = form.querySelector('button[type="submit"]');
            const imageUrl = options.imageUrl || '';
            const cleanup = () => {
                form.removeEventListener('submit', onSubmit);
                modal.removeEventListener('click', onClick);
                modal.classList.remove('is-visible');
            };
            const onSubmit = (event) => {
                event.preventDefault();
                const code = input.value.trim();
                if (!code) {
                    input.focus();
                    return;
                }
                cleanup();
                resolve(code);
            };
            const onClick = (event) => {
                const action = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
                if (!action || !modal.contains(action)) return;
                if (action.dataset.action === 'refresh') {
                    event.preventDefault();
                    refreshNovelDownloaderVerifyImage(img, imageUrl);
                } else if (action.dataset.action === 'cancel') {
                    event.preventDefault();
                    cleanup();
                    const error = new Error('Đã hủy nhập mã xác minh.');
                    error.ndVerificationCancelled = true;
                    reject(error);
                }
            };
            title.textContent = options.title || ndText('Xác minh truy cập');
            message.textContent = options.message || ndText('Trang yêu cầu nhập mã xác minh trước khi tiếp tục tải.');
            modal.querySelector('.nd-verify-image-row').style.display = '';
            input.style.display = '';
            submitButton.textContent = ndText('Tiếp tục');
            input.value = '';
            refreshNovelDownloaderVerifyImage(img, imageUrl);
            form.addEventListener('submit', onSubmit);
            modal.addEventListener('click', onClick);
            modal.classList.add('is-visible');
            window.setTimeout(() => input.focus(), 0);
        });
    }

    function requestNovelDownloaderVerificationWindow(options = {}) {
        return new Promise((resolve, reject) => {
            const modal = ensureNovelDownloaderVerifyModal();
            const form = modal.querySelector('[data-role="form"]');
            const title = modal.querySelector('[data-role="title"]');
            const message = modal.querySelector('[data-role="message"]');
            const imageRow = modal.querySelector('.nd-verify-image-row');
            const input = modal.querySelector('[data-role="code"]');
            const submitButton = form.querySelector('button[type="submit"]');
            const cleanup = () => {
                form.removeEventListener('submit', onSubmit);
                modal.removeEventListener('click', onClick);
                modal.classList.remove('is-visible');
            };
            const onSubmit = (event) => {
                event.preventDefault();
                const popup = window.open(
                    options.url,
                    options.windowName || '__ND_Verify__',
                    options.features || 'width=620,height=760,resizable=yes,scrollbars=yes'
                );
                if (!popup) {
                    message.textContent = ndText('Pop-up bị chặn. Hãy cho phép pop-up cho website này rồi bấm lại.');
                    return;
                }
                try { popup.focus(); } catch (error) { /* ignore */ }
                cleanup();
                resolve(popup);
            };
            const onClick = (event) => {
                const action = event.target && event.target.closest ? event.target.closest('[data-action="cancel"]') : null;
                if (!action || !modal.contains(action)) return;
                event.preventDefault();
                cleanup();
                const error = new Error('Đã hủy mở cửa sổ xác minh.');
                error.ndVerificationCancelled = true;
                reject(error);
            };

            title.textContent = options.title || ndText('Website cần xác minh');
            message.textContent = options.message || 'Mở cửa sổ xác minh, hoàn tất yêu cầu của website và giữ cửa sổ đó để script tiếp tục.';
            imageRow.style.display = 'none';
            input.style.display = 'none';
            submitButton.textContent = options.buttonText || ndText('Mở cửa sổ xác minh');
            form.addEventListener('submit', onSubmit);
            modal.addEventListener('click', onClick);
            modal.classList.add('is-visible');
            window.setTimeout(() => submitButton.focus(), 0);
        });
    }

    function ensureNovelDownloaderResumeChoiceModal() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderResumeChoiceStyle', [
            `#${ND_RESUME_CHOICE_MODAL_ID}{position:fixed;inset:0;z-index:1000007;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(15,23,42,.52);pointer-events:auto;font-family:"Segoe UI",Arial,"Noto Sans",sans-serif;color:#111827;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID}.is-visible{display:flex;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID} .nd-resume-window{width:min(460px,calc(100vw - 28px));background:#f8fafc;border:1px solid rgba(148,163,184,.7);border-radius:12px;box-shadow:0 22px 60px rgba(15,23,42,.32);overflow:hidden;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID} .nd-resume-header{padding:12px 14px;background:linear-gradient(135deg,#0f172a,#2563eb);color:#fff;font-size:15px;font-weight:800;line-height:1.35;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID} .nd-resume-body{display:grid;gap:10px;padding:15px;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID} .nd-resume-message{font-size:13px;line-height:1.5;color:#334155;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID} .nd-resume-meta{display:grid;gap:5px;padding:10px;border:1px solid #dbeafe;border-radius:8px;background:#eff6ff;color:#1e3a8a;font-size:12px;line-height:1.45;word-break:break-word;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID} .nd-resume-meta b{color:#0f172a;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID} .nd-resume-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:2px;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID} button{border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#0f172a;padding:8px 11px;cursor:pointer;font-size:12px;font-weight:800;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID} button:hover{background:#eff6ff;border-color:#93c5fd;}`,
            `#${ND_RESUME_CHOICE_MODAL_ID} button.primary{background:#2563eb;border-color:#2563eb;color:#fff;}`
        ].join(''));
        let modal = root.querySelector(`#${ND_RESUME_CHOICE_MODAL_ID}`);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = ND_RESUME_CHOICE_MODAL_ID;
            modal.innerHTML = [
                '<div class="nd-resume-window" role="dialog" aria-modal="true">',
                '  <div class="nd-resume-header">Có dữ liệu tải dở</div>',
                '  <div class="nd-resume-body">',
                '    <div class="nd-resume-message" data-role="message"></div>',
                '    <div class="nd-resume-meta">',
                '      <div><b>Sách:</b> <span data-role="book"></span></div>',
                '      <div><b>Tiến độ đã lưu:</b> <span data-role="progress"></span></div>',
                '      <div><b>Nguồn:</b> <span data-role="source"></span></div>',
                '    </div>',
                '    <div class="nd-resume-actions">',
                '      <button type="button" data-action="new">Tải mới</button>',
                '      <button type="button" class="primary" data-action="use">Dùng dữ liệu</button>',
                '    </div>',
                '  </div>',
                '</div>'
            ].join('');
            localizeTemplate(modal);
            root.appendChild(modal);
        }
        return modal;
    }

    function requestNovelDownloaderResumeChoice(candidate = {}) {
        return new Promise((resolve) => {
            const modal = ensureNovelDownloaderResumeChoiceModal();
            const task = candidate.task || {};
            const data = candidate.data || {};
            const bookTitle = (data.book && data.book.title) || task.bookTitle || Storage.book.title || document.title || 'Chưa có tên sách';
            const total = candidate.total || (data.chapters && data.chapters.length) || (task.progress && task.progress.total) || 0;
            const loaded = candidate.loadedCount || 0;
            const sourceUrl = task.sourceUrl || data.sourceUrl || window.location.href;
            modal.querySelector('[data-role="message"]').textContent = ndText('Truyện này có dữ liệu tải dở. Chọn “Dùng dữ liệu”, chọn phạm vi rồi bấm định dạng tải để tiếp tục.');
            modal.querySelector('[data-role="book"]').textContent = bookTitle;
            modal.querySelector('[data-role="progress"]').textContent = ndText('{0} chương', `${loaded}/${total}`);
            modal.querySelector('[data-role="source"]').textContent = sourceUrl;
            const cleanup = () => {
                modal.removeEventListener('click', onClick);
                modal.classList.remove('is-visible');
            };
            const onClick = (event) => {
                const action = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
                if (!action || !modal.contains(action)) return;
                cleanup();
                resolve(action.dataset.action === 'use');
            };
            modal.addEventListener('click', onClick);
            modal.classList.add('is-visible');
        });
    }

    function ensureNovelDownloaderNoticeModal() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderNoticeStyle', [
            `#${ND_NOTICE_MODAL_ID}{position:fixed;inset:0;z-index:1000009;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(15,23,42,.55);pointer-events:auto;font-family:"Segoe UI",Arial,"Noto Sans",sans-serif;color:#111827;}`,
            `#${ND_NOTICE_MODAL_ID}.is-visible{display:flex;}`,
            `#${ND_NOTICE_MODAL_ID} .nd-notice-window{width:min(460px,calc(100vw - 28px));background:#f8fafc;border:1px solid rgba(148,163,184,.7);border-radius:12px;box-shadow:0 22px 60px rgba(15,23,42,.34);overflow:hidden;}`,
            `#${ND_NOTICE_MODAL_ID} .nd-notice-header{padding:12px 14px;background:linear-gradient(135deg,#7f1d1d,#b45309);color:#fff;font-size:15px;font-weight:800;line-height:1.35;}`,
            `#${ND_NOTICE_MODAL_ID} .nd-notice-body{display:grid;gap:12px;padding:15px;}`,
            `#${ND_NOTICE_MODAL_ID} .nd-notice-message{font-size:13px;line-height:1.55;color:#334155;white-space:pre-wrap;word-break:break-word;}`,
            `#${ND_NOTICE_MODAL_ID} .nd-notice-actions{display:flex;justify-content:flex-end;gap:8px;}`,
            `#${ND_NOTICE_MODAL_ID} button{border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#0f172a;padding:8px 11px;cursor:pointer;font-size:12px;font-weight:800;}`,
            `#${ND_NOTICE_MODAL_ID} button:hover{background:#fffbeb;border-color:#f59e0b;}`,
            `#${ND_NOTICE_MODAL_ID} button.primary{background:#b45309;border-color:#b45309;color:#fff;}`
        ].join(''));
        let modal = root.querySelector(`#${ND_NOTICE_MODAL_ID}`);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = ND_NOTICE_MODAL_ID;
            modal.innerHTML = [
                '<div class="nd-notice-window" role="dialog" aria-modal="true">',
                '  <div class="nd-notice-header" data-role="title">Thông báo</div>',
                '  <div class="nd-notice-body">',
                '    <div class="nd-notice-message" data-role="message"></div>',
                '    <div class="nd-notice-actions">',
                '      <button type="button" class="primary" data-action="ok">Đã hiểu</button>',
                '    </div>',
                '  </div>',
                '</div>'
            ].join('');
            localizeTemplate(modal);
            root.appendChild(modal);
        }
        return modal;
    }

    function showNovelDownloaderNotice(options = {}) {
        return new Promise((resolve) => {
            const modal = ensureNovelDownloaderNoticeModal();
            modal.querySelector('[data-role="title"]').textContent = options.title || ndText('Thông báo');
            modal.querySelector('[data-role="message"]').textContent = options.message || '';
            const cleanup = () => {
                modal.removeEventListener('click', onClick);
                modal.classList.remove('is-visible');
            };
            const onClick = (event) => {
                const action = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
                if (!action || !modal.contains(action)) return;
                cleanup();
                resolve(action.dataset.action || 'ok');
            };
            modal.addEventListener('click', onClick);
            modal.classList.add('is-visible');
        });
    }

    function loadNovelDownloaderDebugBridgeClient() {
        const bridge = window.NDDebugBridge || debugBridge;
        if (bridge && typeof bridge.openPanel === 'function') return Promise.resolve(bridge);
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url: ND_DEBUG_BRIDGE_CLIENT_URL,
                timeout: 10000,
                onload: (res) => {
                    if (res.status < 200 || res.status >= 300) {
                        reject(new Error(`Debug Bridge server trả HTTP ${res.status}`));
                        return;
                    }
                    try {
                        const install = new Function(
                            'window',
                            'document',
                            'GM_getValue',
                            'GM_setValue',
                            'GM_xmlhttpRequest',
                            'GM_openInTab',
                            'unsafeWindow',
                            'CryptoJS',
                            `${res.responseText}\nreturn window.NDDebugBridge;`
                        );
                        const loadedBridge = install(
                            window,
                            document,
                            GM_getValue,
                            GM_setValue,
                            GM_xmlhttpRequest,
                            typeof GM_openInTab !== 'undefined' ? GM_openInTab : undefined,
                            unsafeWindow,
                            CryptoJS
                        );
                        registerNovelDownloaderDebugBridge();
                        resolve(loadedBridge || window.NDDebugBridge);
                    } catch (error) {
                        reject(error);
                    }
                },
                onerror: () => reject(new Error('Không tải được Debug Bridge client từ server local.')),
                ontimeout: () => reject(new Error('Timeout khi tải Debug Bridge client từ server local.'))
            });
        });
    }

    async function openNovelDownloaderDebugBridge() {
        const bridge = window.NDDebugBridge || debugBridge;
        if (bridge && typeof bridge.openPanel === 'function') {
            bridge.openPanel();
            return;
        }
        try {
            const loadedBridge = await loadNovelDownloaderDebugBridgeClient();
            if (loadedBridge && typeof loadedBridge.openPanel === 'function') {
                loadedBridge.openPanel();
            } else {
                throw new Error('Debug Bridge client không export đúng API.');
            }
        } catch (error) {
            alert(`Không mở được Debug Bridge.\n\nChạy server trước:\nnode tools/nd-debug-bridge/server.js\n\nChi tiết: ${error.message || error}`);
        }
    }

    function autoLoadNovelDownloaderDebugBridge() {
        let debugSettings = null;
        try {
            debugSettings = GM_getValue('nd_debug_bridge_settings', null);
        } catch (error) {
            debugSettings = null;
        }
        if (!debugSettings || !debugSettings.autoConnect) return;
        loadNovelDownloaderDebugBridgeClient()
            .then((bridge) => {
                if (bridge && typeof bridge.connect === 'function' && !bridge.isConnected()) {
                    bridge.connect(debugSettings);
                }
            })
            .catch((error) => {
                console.warn('[ND] Không auto-load được Debug Bridge:', error);
            });
    }

    function getNovelDownloaderRuleEditor() {
        return window.NDRuleEditor
            || (typeof unsafeWindow !== 'undefined' && unsafeWindow.NDRuleEditor)
            || null;
    }

    function fetchNovelDownloaderRuleEditorScript(url, timeout = 10000) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout,
                onload: (res) => {
                    if (res.status < 200 || res.status >= 300) {
                        reject(new Error(`${url} trả HTTP ${res.status}`));
                        return;
                    }
                    resolve(res.responseText || res.response || '');
                },
                onerror: () => reject(new Error(`Không tải được ${url}`)),
                ontimeout: () => reject(new Error(`Timeout khi tải ${url}`))
            });
        });
    }

    async function loadNovelDownloaderRuleEditorClient() {
        const existingEditor = getNovelDownloaderRuleEditor();
        if (existingEditor && typeof existingEditor.open === 'function') return existingEditor;

        const urls = [
            { url: ND_RULE_EDITOR_CLIENT_URL, timeout: 2500 },
            { url: ND_RULE_EDITOR_REMOTE_URL, timeout: 10000 }
        ];
        let lastError = null;
        for (const item of urls) {
            try {
                const code = await fetchNovelDownloaderRuleEditorScript(item.url, item.timeout);
                const install = new Function(
                    'window',
                    'document',
                    'GM_getValue',
                    'GM_setValue',
                    'unsafeWindow',
                    `${code}\nreturn window.NDRuleEditor;`
                );
                const loadedEditor = install(window, document, GM_getValue, GM_setValue, unsafeWindow);
                const editor = loadedEditor || getNovelDownloaderRuleEditor();
                if (editor && typeof editor.open === 'function') return editor;
                lastError = new Error(`${item.url} không export đúng API.`);
            } catch (error) {
                lastError = error;
            }
        }
        throw lastError || new Error('Không tải được Rule Editor.');
    }

    function getCustomRuleSummaryText() {
        const customize = typeof Config !== 'undefined' ? String(Config.customize || '').trim() : '';
        const editor = getNovelDownloaderRuleEditor();
        if (editor && typeof editor.getSummary === 'function') {
            const summary = editor.getSummary(customize);
            const count = summary.match(/^(\d+\/\d+) rule đang bật$/);
            return count ? ndText('{0} rule đang bật', count[1]) : ndText(summary);
        }
        if (!customize || customize === '[]') return ndText('Chưa có rule tùy chỉnh');
        if (customize.includes('Generated by Novel Downloader Rule Editor')) return ndText('Đang dùng Rule Editor');
        return ndText('Đang dùng rule tùy chỉnh cũ');
    }

    function syncCustomRuleEditorUi(container) {
        if (!container) return;
        const $container = container.jquery ? container : $(container);
        $container.find('[name="config"] [name="customize"]').val(Config.customize || '[]');
        $container.find('[name="customize-summary"]').text(getCustomRuleSummaryText());
    }

    async function openNovelDownloaderRuleEditor(options = {}) {
        try {
            const editor = await loadNovelDownloaderRuleEditorClient();
            if (!editor || typeof editor.open !== 'function') {
                throw new Error('Rule Editor không export đúng API.');
            }
            editor.open({
                translate: ndText,
                localizeTemplate,
                currentCustomize: Config.customize,
                getBuiltInRules: () => Array.isArray(Rule.special)
                    ? Rule.special.filter(rule => rule && !rule.__ndCustomRule)
                    : [],
                onApply: (customize, meta = {}) => {
                    Config.customize = customize || '[]';
                    GM_setValue('config', Config);
                    if (options.container) syncCustomRuleEditorUi(options.container);
                    console.log(`[ND] Đã áp dụng ${meta.enabledCount || 0}/${meta.totalCount || 0} rule tùy chỉnh từ Rule Editor.`);
                }
            });
        } catch (error) {
            alert(`Không mở được Rule Editor.\n\nNếu muốn test bằng server local, chạy:\nnode tools/nd-debug-bridge/server.js\n\nChi tiết: ${error.message || error}`);
        }
    }

    function openNovelDownloaderGuideWithChangelog() {
        openNovelDownloaderDocModal(
            ndText('Hướng dẫn & Changelog Novel Downloader'),
            `${getNovelDownloaderGuideHtml()}<h3>Changelog</h3>${getNovelDownloaderChangelogHtml()}`
        );
    }

    function maybeShowNovelDownloaderVersionNotice() {
        const version = getNovelDownloaderScriptVersion();
        const lastVersion = GM_getValue(ND_VERSION_NOTICE_KEY, '');
        if (lastVersion === version) return;
        GM_setValue(ND_VERSION_NOTICE_KEY, version);
        if (lastVersion) {
            openNovelDownloaderChangelog();
        } else {
            openNovelDownloaderGuideWithChangelog();
        }
    }

    function isUiElementVisible(element) {
        if (!element || !element.isConnected) return false;
        const style = window.getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
    }

    function isNovelDownloaderMainVisible() {
        const root = getNovelDownloaderUIRoot(false);
        return isUiElementVisible(root && root.querySelector('.novel-downloader-v3'));
    }

    function isNovelDownloaderManagerVisible() {
        if (downloadManager && typeof downloadManager.isManagerVisible === 'function') {
            return downloadManager.isManagerVisible();
        }
        const root = getNovelDownloaderUIRoot(false);
        return isUiElementVisible(root && root.querySelector('#nd-manager-overlay'));
    }

    function isNovelDownloaderLauncherEnabled() {
        return GM_getValue(ND_LAUNCHER_ENABLED_KEY, true) !== false;
    }

    function setNovelDownloaderLauncherEnabled(enabled) {
        GM_setValue(ND_LAUNCHER_ENABLED_KEY, Boolean(enabled));
        updateNovelDownloaderLauncherVisibility();
        return Boolean(enabled);
    }

    function normalizeLauncherPosition(position) {
        const viewportWidth = Math.max(320, window.innerWidth || 320);
        const viewportHeight = Math.max(320, window.innerHeight || 320);
        const fallback = {
            left: Math.max(12, viewportWidth - 222),
            top: Math.max(12, viewportHeight - 86)
        };
        const raw = position && typeof position === 'object' ? position : fallback;
        const left = Number(raw.left);
        const top = Number(raw.top);
        return {
            left: Math.min(Math.max(Number.isFinite(left) ? left : fallback.left, 8), viewportWidth - 56),
            top: Math.min(Math.max(Number.isFinite(top) ? top : fallback.top, 8), viewportHeight - 48)
        };
    }

    function applyLauncherPosition(launcher, position) {
        const normalized = normalizeLauncherPosition(position);
        launcher.style.left = `${normalized.left}px`;
        launcher.style.top = `${normalized.top}px`;
        launcher.style.right = 'auto';
        launcher.style.bottom = 'auto';
        return normalized;
    }

    function closeNovelDownloaderLauncherMenu() {
        const root = getNovelDownloaderUIRoot(false);
        const launcher = root && root.querySelector(`#${ND_LAUNCHER_ID}`);
        if (launcher) launcher.classList.remove('is-open');
    }

    async function openNovelDownloaderMainUi() {
        const resumeRequest = await getPendingResumeRequest();
        init();
        await showUI({ resumeRequest });
        updateNovelDownloaderLauncherVisibility();
    }

    async function openNovelDownloaderManagerUi() {
        await showManagerUI();
        updateNovelDownloaderLauncherVisibility();
    }

    function ensureNovelDownloaderLauncher() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderLauncherStyle', [
            `#${ND_LAUNCHER_ID}{position:fixed;left:18px;top:18px;z-index:1000004;display:none;pointer-events:auto;font-family:Arial,sans-serif;user-select:none;}`,
            `#${ND_LAUNCHER_ID}.is-open .nd-launcher-menu{display:flex;}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-main{display:flex;align-items:center;gap:8px;min-width:178px;height:42px;border:1px solid rgba(255,255,255,.32);border-radius:999px;background:linear-gradient(135deg,#0ea5e9 0%,#16a34a 48%,#f97316 100%);color:#fff;box-shadow:0 12px 28px rgba(15,23,42,.28),inset 0 1px 0 rgba(255,255,255,.28);cursor:grab;padding:0 14px 0 8px;font-size:13px;font-weight:700;letter-spacing:0;}`,
            `#${ND_LAUNCHER_ID}.is-dragging .nd-launcher-main{cursor:grabbing;}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-main:hover{filter:saturate(1.08) brightness(1.02);}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-mark{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:rgba(15,23,42,.28);border:1px solid rgba(255,255,255,.38);font-size:12px;font-weight:800;}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-menu{display:none;position:absolute;right:0;top:50px;min-width:220px;flex-direction:column;gap:6px;padding:8px;background:rgba(248,250,252,.97);border:1px solid rgba(148,163,184,.58);border-radius:10px;box-shadow:0 16px 36px rgba(15,23,42,.28);}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-menu:before{content:"";position:absolute;right:24px;top:-7px;width:12px;height:12px;background:rgba(248,250,252,.97);border-left:1px solid rgba(148,163,184,.58);border-top:1px solid rgba(148,163,184,.58);transform:rotate(45deg);}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-menu button{position:relative;border:1px solid #dbeafe;border-radius:8px;background:#fff;color:#0f172a;text-align:left;padding:9px 10px;cursor:pointer;font-size:13px;font-weight:600;}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-menu button:hover{background:#eff6ff;border-color:#93c5fd;}`
        ].join(''));
        let launcher = root.querySelector(`#${ND_LAUNCHER_ID}`);
        if (launcher) return launcher;

        launcher = document.createElement('div');
        launcher.id = ND_LAUNCHER_ID;
        launcher.innerHTML = [
            '<button type="button" class="nd-launcher-main" title="Novel Downloader">',
            '  <span class="nd-launcher-mark">ND</span>',
            '  <span>Novel Downloader</span>',
            '</button>',
            '<div class="nd-launcher-menu">',
            '  <button type="button" data-action="open-main">Mở giao diện tải</button>',
            '  <button type="button" data-action="open-manager">Mở Quản lý tải xuống</button>',
            '</div>'
        ].join('');
        localizeTemplate(launcher);
        root.appendChild(launcher);
        applyLauncherPosition(launcher, GM_getValue(ND_LAUNCHER_POSITION_KEY, null));

        const mainButton = launcher.querySelector('.nd-launcher-main');
        let dragState = null;
        let suppressClick = false;

        mainButton.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) return;
            const rect = launcher.getBoundingClientRect();
            dragState = {
                pointerId: event.pointerId,
                startX: event.clientX,
                startY: event.clientY,
                left: rect.left,
                top: rect.top,
                moved: false
            };
            launcher.classList.add('is-dragging');
            if (typeof mainButton.setPointerCapture === 'function') mainButton.setPointerCapture(event.pointerId);
        });

        mainButton.addEventListener('pointermove', (event) => {
            if (!dragState || dragState.pointerId !== event.pointerId) return;
            const dx = event.clientX - dragState.startX;
            const dy = event.clientY - dragState.startY;
            if (!dragState.moved && Math.hypot(dx, dy) < 4) return;
            dragState.moved = true;
            closeNovelDownloaderLauncherMenu();
            applyLauncherPosition(launcher, {
                left: dragState.left + dx,
                top: dragState.top + dy
            });
        });

        mainButton.addEventListener('pointerup', (event) => {
            if (!dragState || dragState.pointerId !== event.pointerId) return;
            launcher.classList.remove('is-dragging');
            if (typeof mainButton.releasePointerCapture === 'function') mainButton.releasePointerCapture(event.pointerId);
            if (dragState.moved) {
                const saved = applyLauncherPosition(launcher, {
                    left: launcher.getBoundingClientRect().left,
                    top: launcher.getBoundingClientRect().top
                });
                GM_setValue(ND_LAUNCHER_POSITION_KEY, saved);
                suppressClick = true;
                window.setTimeout(() => { suppressClick = false; }, 0);
            }
            dragState = null;
        });

        mainButton.addEventListener('click', async (event) => {
            event.preventDefault();
            if (suppressClick) return;
            const mainVisible = isNovelDownloaderMainVisible();
            const managerVisible = isNovelDownloaderManagerVisible();
            if (mainVisible && managerVisible) {
                updateNovelDownloaderLauncherVisibility();
            } else if (mainVisible) {
                await openNovelDownloaderManagerUi();
            } else if (managerVisible) {
                await openNovelDownloaderMainUi();
            } else {
                launcher.classList.toggle('is-open');
            }
        });

        launcher.querySelector('.nd-launcher-menu').addEventListener('click', async (event) => {
            const button = event.target.closest('button[data-action]');
            if (!button) return;
            event.preventDefault();
            closeNovelDownloaderLauncherMenu();
            if (button.dataset.action === 'open-main') {
                await openNovelDownloaderMainUi();
            } else if (button.dataset.action === 'open-manager') {
                await openNovelDownloaderManagerUi();
            }
        });

        return launcher;
    }

    function updateNovelDownloaderLauncherVisibility() {
        const root = getNovelDownloaderUIRoot(false);
        const existingLauncher = root && root.querySelector(`#${ND_LAUNCHER_ID}`);
        if (!isNovelDownloaderLauncherEnabled()) {
            if (existingLauncher) existingLauncher.style.display = 'none';
            return;
        }
        const mainVisible = isNovelDownloaderMainVisible();
        const managerVisible = isNovelDownloaderManagerVisible();
        if (mainVisible && managerVisible) {
            if (existingLauncher) {
                existingLauncher.style.display = 'none';
                existingLauncher.classList.remove('is-open');
            }
            return;
        }
        const launcher = ensureNovelDownloaderLauncher();
        const currentPosition = {
            left: parseFloat(launcher.style.left),
            top: parseFloat(launcher.style.top)
        };
        applyLauncherPosition(launcher, Number.isFinite(currentPosition.left) && Number.isFinite(currentPosition.top)
            ? currentPosition
            : GM_getValue(ND_LAUNCHER_POSITION_KEY, null));
        launcher.style.display = 'block';
    }

    const novelDownloaderUiApi = {
        ndText,
        localizeTemplate,
        openMain: openNovelDownloaderMainUi,
        openManager: openNovelDownloaderManagerUi,
        openGuide: openNovelDownloaderGuide,
        openChangelog: openNovelDownloaderChangelog,
        openSupportedSites: openNovelDownloaderSupportedSites,
        openDebugBridge: openNovelDownloaderDebugBridge,
        openRuleEditor: openNovelDownloaderRuleEditor,
        updateLauncherVisibility: updateNovelDownloaderLauncherVisibility,
        isLauncherEnabled: isNovelDownloaderLauncherEnabled,
        setLauncherEnabled: setNovelDownloaderLauncherEnabled,
        isMainVisible: isNovelDownloaderMainVisible
    };
    window.NDNovelDownloaderUI = novelDownloaderUiApi;
    if (typeof unsafeWindow !== 'undefined') {
        unsafeWindow.NDNovelDownloaderUI = novelDownloaderUiApi;
    }

    // ============================================================================
    // Runtime State & Defaults
    // ============================================================================

    function validateContent(content) {
        const sizeBytes = new TextEncoder().encode(content).length;
        if (sizeBytes < 2048) {
            return null;
        }
        return content;
    }

    TaskManager.init();
    let fontLib;

    /*
    * interface Chapter {
    *   title?:      string;
    *   url?:        string;
    *   volume?:     string;
    *   document?:   string;
    *   contentRaw?: string;
    *   contentVariant?: string;
    *   content?:    string;
    * }
  */

    let Storage = null;
    Storage = {
        debug: {
            book: false,
            content: false,
        },
        modelPredictionsLog: [],
        mode: null, // 1=index 2=chapter
        rule: null, // 当前规则
        book: {},
        xhr,
    };
    const savedConfig = { ...GM_getValue('config', {}) };
    const obsoleteEpubSettingKeys = ['image', 'css', 'tocIndent', 'epubVersion'];
    if (obsoleteEpubSettingKeys.some((key) => Object.prototype.hasOwnProperty.call(savedConfig, key))) {
        obsoleteEpubSettingKeys.forEach((key) => delete savedConfig[key]);
        GM_setValue('config', savedConfig);
    }
    const Config = {
        thread: 5,
        retry: 3,
        timeout: 60000,
        reference: true,
        includeIntro: true,
        uiLanguage: 'auto',
        format: true,
        useCommon: true,
        modeManual: true,
        templateRule: true,
        volume: true,
        delayBetweenChapters: 2000,
        failedCount: 5,
        failedWait: 60,
        addChapterNext: true,
        removeEmptyLine: 'auto',
        customize: '[]',
        ...savedConfig,
    };

    // ============================================================================
    // UI languages
    // ============================================================================

    function resolveUiLanguage(preference, browser = navigator) {
        const supported = ['vi', 'zh', 'en'];
        if (supported.includes(preference)) return preference;
        for (const locale of [...(browser.languages || []), browser.language]) {
            const language = String(locale || '').toLowerCase().split(/[-_]/)[0];
            if (supported.includes(language)) return language;
        }
        return 'vi';
    }

    // Vietnamese source text maps to [English, Simplified Chinese].
    const uiMessages = new Map([
        ["Quy tắc hiện tại:", ["Current rule:", "当前规则："]],
        ["Phản hồi", ["Feedback", "反馈"]],
        ["HD", ["Guide", "帮助"]],
        ["DS hỗ trợ", ["Sites", "支持网站"]],
        ["Tên sách:", ["Title:", "书名："]],
        ["Tác giả:", ["Author:", "作者："]],
        ["Tóm tắt:", ["Synopsis:", "简介："]],
        ["Bìa sách:", ["Cover:", "封面："]],
        ["Lấy lại info", ["Refresh info", "刷新信息"]],
        ["Lấy lại DS chương", ["Refresh chapters", "刷新目录"]],
        ["Nhiều cài đặt hơn:", ["More settings:", "更多设置："]],
        ["Hiển thị", ["Show", "展开"]],
        ["Ẩn", ["Hide", "收起"]],
        ["Ngôn ngữ giao diện", ["Interface language", "界面语言"]],
        ["Tự động", ["Auto", "自动"]],
        ["Kèm văn án trong TXT và ZIP", ["Include synopsis in TXT and ZIP", "TXT 和 ZIP 包含简介"]],
        ["Thời gian chờ giữa các chương (ms):", ["Delay between chapters (ms):", "章节间隔（毫秒）："]],
        ["Luồng tải xuống:", ["Threads:", "下载线程："]],
        ["Số lần thử lại:", ["Retries:", "重试次数："]],
        ["Thời gian chờ - timeout:", ["Timeout (ms):", "超时（毫秒）："]],
        ["Chuyển đổi chữ:", ["Text conversion:", "文字转换："]],
        ["Không chuyển đổi", ["No conversion", "不转换"]],
        ["Giản thể", ["Simplified", "简体"]],
        ["Phồn thể", ["Traditional", "繁体"]],
        ["Sắp xếp chương", ["Sort chapters", "章节排序"]],
        ["Hiển thị URL nguồn", ["Include source URL", "显示来源网址"]],
        ["Xử lý văn bản", ["Format text", "整理文本"]],
        ["Sử dụng quy tắc chung", ["Use common rules", "使用通用规则"]],
        ["Xác nhận thủ công mục lục hoặc chương", ["Confirm catalog or chapter manually", "手动确认目录或章节"]],
        ["Sử dụng quy tắc mẫu", ["Use template rules", "使用模板规则"]],
        ["Phân chia chương theo quyển", ["Group chapters by volume", "按卷分章"]],
        ["Đối với TEXT: Đổi tên tiêu đề chương", ["TXT chapter title format", "TXT 章节标题格式"]],
        ["Loại bỏ dòng trống", ["Blank lines", "空行处理"]],
        ["Auto", ["Auto", "自动"]],
        ["Loại bỏ tất cả dòng trống", ["Remove all blank lines", "删除所有空行"]],
        ["Giữ tất cả dòng trống", ["Keep all blank lines", "保留所有空行"]],
        ["Tải xuống liên tục thất bại", ["After", "连续失败"]],
        ["lần, tạm dừng", ["failures, pause for", "次后暂停"]],
        ["giây sau đó tiếp tục tải xuống", ["seconds before resuming", "秒再继续下载"]],
        ["0 để tắt", ["0 to disable", "0 为禁用"]],
        ["0 để tiếp tục thủ công", ["0 to resume manually", "0 为手动继续"]],
        ["Quy tắc tùy chỉnh:", ["Custom rules:", "自定义规则："]],
        ["Quản lý rule", ["Manage rules", "管理规则"]],
        ["Chưa có rule tùy chỉnh", ["No custom rules", "暂无自定义规则"]],
        ["Đang dùng rule tùy chỉnh cũ", ["Using legacy rules", "使用旧版自定义规则"]],
        ["Đang dùng Rule Editor", ["Using Rule Editor", "使用规则编辑器"]],
        ["{0} rule đang bật", ["{0} rules enabled", "已启用 {0} 条规则"]],
        ["Tải xuống chương VIP", ["Download VIP chapters", "下载 VIP 章节"]],
        ["Tự động tăng thêm trước chương", ["Include previous chapters", "自动添加上一章"]],
        ["Tự động tăng thêm sau chương", ["Include next chapters", "自动添加下一章"]],
        ["Chọn chương tải", ["Select chapters", "选择章节"]],
        ["Tất cả chương", ["All chapters", "全部章节"]],
        ["Tải xuống hàng loạt:", ["Batch URLs:", "批量下载："]],
        ["Tất cả các địa chỉ URL sẽ được tải xuống", ["All listed URLs will be downloaded", "将下载所有列出的网址"]],
        ["Tiến độ", ["Progress", "进度"]],
        ["Tải xuống - TXT", ["Download TXT", "下载 TXT"]],
        ["Tải xuống - ZIP", ["Download ZIP", "下载 ZIP"]],
        ["Tải xuống - EPUB", ["Download EPUB", "下载 EPUB"]],
        ["Trong suốt", ["Transparency", "透明度"]],
        ["Tắt console", ["Disable console", "停用控制台"]],
        ["Bật console", ["Enable console", "启用控制台"]],
        ["Console lỗi", ["Console unavailable", "控制台不可用"]],
        ["Mở console", ["Open console", "打开控制台"]],
        ["Thoát", ["Exit", "退出"]],
        ["Buộc lưu", ["Force save", "强制保存"]],
        ["Chọn thư mục lưu", ["Choose folder", "选择保存目录"]],
        ["Thư mục lưu hiện tại (mặc định trình duyệt)", ["Save folder (browser default)", "保存目录（浏览器默认）"]],
        ["Ghi nhớ (Link này)", ["Remember for this URL", "记住此链接的目录"]],
        ["Mặc định trình duyệt", ["Browser default", "浏览器默认"]],
        ["Chế độ mục lục", ["Catalog mode", "目录模式"]],
        ["Chế độ chương", ["Chapter mode", "章节模式"]],
        ["Đang tải...", ["Loading…", "加载中…"]],
        ["Đóng", ["Close", "关闭"]],
        ["Phạm vi tải xuống", ["Chapter range", "下载范围"]],
        ["Ví dụ: 1-25, 35, 50", ["Example: 1-25, 35, 50", "例如：1-25, 35, 50"]],
        ["Chương thường", ["Free chapter", "普通章节"]],
        ["Chương VIP", ["VIP chapter", "VIP 章节"]],
        ["Lấy thử chap", ["Preview", "预览章节"]],
        ["Xong", ["Done", "完成"]],
        ["Nội dung chương xem thử", ["Chapter preview", "章节预览"]],
        ["Copy chương", ["Copy chapter", "复制章节"]],
        ["Đã copy", ["Copied", "已复制"]],
        ["Lỗi copy", ["Copy failed", "复制失败"]],
        ["Chương xem thử", ["Chapter preview", "章节预览"]],
        ["Đang lấy nội dung chương...", ["Loading chapter…", "正在获取章节内容…"]],
        ["Đã lấy và xử lý nội dung như file xuất.", ["Preview uses the export format.", "已按导出格式处理内容。"]],
        ["Không lấy được chương: {0}", ["Could not load chapter: {0}", "无法获取章节：{0}"]],
        ["Không copy được: {0}", ["Copy failed: {0}", "复制失败：{0}"]],
        ["Lấy thử chap {0}", ["Preview chapter {0}", "预览章节 {0}"]],
        ["Chương {0}", ["Chapter {0}", "第 {0} 章"]],
        ["Có {0} chương VIP sẽ được bỏ qua vì chưa bật “Tải xuống chương VIP”.", ["Skipping {0} VIP chapters because VIP downloads are off.", "未开启 VIP 下载，将跳过 {0} 个 VIP 章节。"]],
        ["Đang chọn tất cả {0} chương.", ["All {0} chapters selected.", "已选择全部 {0} 章。"]],
        ["Tất cả {0} chương", ["All {0} chapters", "全部 {0} 章"]],
        ["Không có chương hợp lệ. Kiểm tra: {0}.", ["No valid chapters. Check {0}.", "没有有效章节，请检查 {0}。"]],
        ["Không có chương nào được chọn.", ["No chapters selected.", "未选择章节。"]],
        ["Phạm vi không hợp lệ", ["Invalid range", "范围无效"]],
        ["Đã chọn {0} chương, bỏ qua hoặc giới hạn lại {1}.", ["Selected {0} chapters. Skipped or adjusted {1}.", "已选 {0} 章，已忽略或调整 {1}。"]],
        ["{0} chương (có cảnh báo)", ["{0} chapters (warning)", "{0} 章（警告）"]],
        ["Đã chọn {0} chương.", ["Selected {0} chapters.", "已选 {0} 章。"]],
        ["{0} chương", ["{0} chapters", "{0} 章"]],
        ["Mở giao diện tải", ["Open downloader", "打开下载面板"]],
        ["Mở Quản lý tải xuống", ["Open download manager", "打开下载管理器"]],
        ["Quản lý tải xuống", ["Download manager", "下载管理器"]],
        ["Chọn phiên bản EPUB", ["Choose EPUB version", "选择 EPUB 版本"]],
        ["EPUB 2 tương thích rộng với máy đọc cũ. EPUB 3 dùng HTML5 và mục lục nav hiện đại.", ["EPUB 2 works with older readers. EPUB 3 uses HTML5 and modern navigation.", "EPUB 2 兼容旧设备。EPUB 3 使用 HTML5 和新版导航目录。"]],
        ["Tương thích tốt với thiết bị và ứng dụng cũ.", ["Compatible with older devices and apps.", "兼容旧设备和应用。"]],
        ["Cấu trúc hiện đại, mục lục nav và metadata mới.", ["Modern navigation and metadata.", "新版导航目录和元数据。"]],
        ["Hủy", ["Cancel", "取消"]],
        ["Đổi ảnh", ["New image", "换一张"]],
        ["Nhập mã trong ảnh", ["Enter the code in the image", "请输入图片中的验证码"]],
        ["Xác minh truy cập", ["Verify access", "访问验证"]],
        ["Trang yêu cầu nhập mã xác minh trước khi tiếp tục tải.", ["Enter the verification code to continue downloading.", "请输入验证码后继续下载。"]],
        ["Tiếp tục", ["Resume", "继续"]],
        ["Website cần xác minh", ["Verification required", "网站需要验证"]],
        ["Mở cửa sổ xác minh", ["Open verification window", "打开验证窗口"]],
        ["Có dữ liệu tải dở", ["Unfinished download", "有未完成的下载"]],
        ["Sách:", ["Book:", "书名："]],
        ["Tiến độ đã lưu:", ["Saved progress:", "已保存进度："]],
        ["Nguồn:", ["Source:", "来源："]],
        ["Tải mới", ["Start over", "重新下载"]],
        ["Dùng dữ liệu", ["Use saved data", "使用已存数据"]],
        ["Thông báo", ["Notice", "提示"]],
        ["Đã hiểu", ["OK", "知道了"]],
        ["Thêm vào hàng chờ", ["Add to queue", "加入队列"]],
        ["Tải song song", ["Download in parallel", "并行下载"]],
        ["Ghi đè", ["Overwrite", "覆盖"]],
        ["Đổi tên", ["Rename", "重命名"]],
        ["Tệp \"{0}\" đã tồn tại. Bạn muốn làm gì?", ["File \"{0}\" already exists. What would you like to do?", "文件“{0}”已存在，请选择操作。"]],
        ["Đang lấy info...", ["Refreshing info…", "正在刷新信息…"]],
        ["Đang lấy DS...", ["Refreshing chapters…", "正在刷新目录…"]],
        ["Đã lấy lại thông tin sách.", ["Book info refreshed.", "书籍信息已刷新。"]],
        ["Đã lấy lại danh sách chương.", ["Chapter list refreshed.", "目录已刷新。"]],
        ["{0} thất bại: {1}", ["{0} failed: {1}", "{0}失败：{1}"]],
        ["Đã hủy chọn thư mục.", ["Folder selection cancelled.", "已取消选择目录。"]],
        ["Đã bật \"Ghi nhớ thư mục\".", ["Folder preference enabled.", "已开启记住目录。"]],
        ["Đã tắt \"Ghi nhớ thư mục\".", ["Folder preference disabled.", "已关闭记住目录。"]],
        ["Không thể lưu ghi nhớ thư mục.", ["Could not remember folder.", "无法记住目录。"]],
        ["Phạm vi chưa có chương có thể tải. Kiểm tra phạm vi hoặc bật tải chương VIP.", ["No downloadable chapters. Check the range or enable VIP downloads.", "没有可下载的章节，请检查范围或开启 VIP 下载。"]],
        ["Đã hủy task tải xuống.", ["Download cancelled.", "已取消下载。"]],
        ["Đang có task tải xuống trong phiên này.", ["A download is already running in this session.", "本次会话已有下载任务。"]],
        ["Retry chỉ khả dụng khi nút tải đã sẵn sàng.", ["Retry is available when the download button is ready.", "下载按钮可用后才能重试。"]],
        ["Đã chọn tải song song với task đang chạy.", ["Parallel download selected.", "已选择并行下载。"]],
        ["Đã thêm truyện vào hàng chờ. Tab này sẽ tự tải khi tới lượt.", ["Queued. This tab will download the book when it is ready.", "已加入队列，轮到本书时此标签页会自动下载。"]],
        ["Đã tới lượt, bắt đầu tải truyện.", ["Starting queued download.", "开始下载队列中的书籍。"]],
        ["Bỏ qua dữ liệu tải dở vì không cùng URL truyện.", ["Ignored saved data for a different book URL.", "已忽略其他网址的下载数据。"]],
        ["Tiếp tục tải: đã có {0} chương.", ["Resuming with {0} chapters saved.", "继续下载，已保存 {0} 章。"]],
        ["Hướng dẫn", ["Guide", "使用说明"]],
        ["Hướng dẫn Novel Downloader", ["Novel Downloader guide", "Novel Downloader 使用说明"]],
        ["Hướng dẫn & Changelog Novel Downloader", ["Novel Downloader guide & changes", "Novel Downloader 说明和更新记录"]],
        ["Changelog Novel Downloader", ["Novel Downloader changes", "Novel Downloader 更新记录"]],
        ["Danh sách web hỗ trợ", ["Supported sites", "支持的网站"]],
        ["Tìm theo domain hoặc tên rule", ["Search by domain or rule name", "搜索域名或规则名称"]],
        ["Đang tải danh sách từ repo...", ["Loading sites from GitHub…", "正在从 GitHub 加载列表…"]],
        ["Không tìm thấy rule phù hợp.", ["No matching rules.", "没有匹配的规则。"]],
        ["Chưa có dữ liệu.", ["No data yet.", "暂无数据。"]],
        ["Chưa rõ domain", ["Unknown domain", "未知域名"]],
        ["Hiển thị {0} rule", ["Showing {0} rules", "显示 {0} 条规则"]],
        ["cập nhật", ["updated", "更新于"]],
        ["bản cache", ["cached", "缓存"]],
        ["Loại yêu cầu", ["Request type", "申请类型"]],
        ["Thêm website mới", ["Add a site", "新增网站"]],
        ["Tên website", ["Site name", "网站名称"]],
        ["URL trang truyện *", ["Book URL *", "小说网址 *"]],
        ["Log lỗi", ["Error log", "错误日志"]],
        ["GitHub sẽ mở trang tạo issue với nội dung đã điền. Hãy kiểm tra lại, bổ sung ảnh nếu cần rồi tự nhấn", ["Check the draft on GitHub, add any screenshots and click", "请在 GitHub 上核对草稿，按需添加截图，然后点击"]],
        [". Script không tự đăng issue.", [". The script will not submit it for you.", "。脚本不会自动提交。"]],
        ["Mở GitHub issue", ["Open GitHub issue", "打开 GitHub issue"]],
        ["Đã mở GitHub. Kiểm tra nội dung rồi tự nhấn Create issue.", ["Review the draft on GitHub and click Create issue.", "请在 GitHub 上核对内容并点击 Create issue。"]],
        ["Yêu cầu thêm web hoặc báo lỗi rule", ["Request a site or report a rule problem", "申请新增网站或反馈规则问题"]],
        ["Yêu cầu thêm web", ["Request this site", "申请支持此站"]],
        ["Báo lỗi rule", ["Report a rule problem", "反馈规则问题"]],
        ["Báo lỗi rule đã có", ["Report a problem with an existing rule", "反馈已有规则的问题"]],
        ["Website chưa có trong danh sách hỗ trợ.", ["The site is not supported yet.", "该网站尚未支持。"]],
        ["Website đã hỗ trợ nhưng tải bị lỗi hoặc thiếu.", ["The site is supported, but downloads fail or are incomplete.", "网站已支持，但下载出错或内容缺失。"]],
        ["Nhập URL trang truyện để script nhận diện website.", ["Enter a book URL to identify the site.", "请输入小说网址以识别网站。"]],
        ["{0} đã có rule: {1}", ["{0} already has a rule: {1}", "{0} 已有规则：{1}"]],
        ["Nếu tải bị lỗi, hãy báo lỗi rule. Không cần yêu cầu thêm web.", ["If downloads fail, report a rule problem. You do not need to request the site.", "如下载出错，请反馈规则问题，无需申请新增网站。"]],
        ["{0} đang chạy rule tùy chỉnh của bạn: {1}", ["{0} is using your custom rule: {1}", "{0} 正在使用您的自定义规则：{1}"]],
        ["Hãy tắt rule tùy chỉnh trong Quản lý rule và thử lại trước khi gửi.", ["Turn off the custom rule in the rule manager and try again before sending this.", "提交前请先在规则管理中停用自定义规则并重试。"]],
        ["{0} đã có rule ({1}) nhưng rule không nhận trang này", ["{0} has a rule ({1}), but it does not match this page", "{0} 已有规则（{1}），但规则未匹配此页面"]],
        ["Hãy mở trang truyện hoặc trang chương. Nếu đang ở đúng trang, có thể website đã thay đổi: hãy báo lỗi rule.", ["Open a book or chapter page. If you are already on one, the site may have changed, so report a rule problem.", "请打开小说页或章节页。如页面无误，可能是网站已改版，请反馈规则问题。"]],
        ["{0} đã có rule ({1}) ở bản mới", ["{0} has a rule ({1}) in a newer version", "{0} 的规则（{1}）已在新版本中提供"]],
        ["Script bạn đang cài chưa có rule này. Hãy cập nhật script và thử lại trước khi gửi.", ["Your installed script does not include it. Update the script and try again before sending this.", "当前安装的脚本尚无此规则。提交前请先更新脚本并重试。"]],
        ["Cập nhật script", ["Update the script", "更新脚本"]],
        ["{0} chưa có rule riêng", ["{0} has no rule of its own", "{0} 没有专用规则"]],
        ["Script đang dùng rule mẫu chung: {1}. Hãy yêu cầu thêm website mới.", ["The script is using a shared template: {1}. Request a new site.", "脚本正在使用通用模板：{1}。请申请新增网站。"]],
        ["{0} chưa có rule", ["{0} has no rule", "{0} 暂无规则"]],
        ["Hãy yêu cầu thêm website mới.", ["Request a new site.", "请申请新增网站。"]],
        ["Website này chưa có rule để sửa. Hãy chọn \"Thêm website mới\", trừ khi script nhận diện nhầm.", ["This site has no rule to fix. Choose \"Add a site\" unless the detection is wrong.", "该网站没有可修复的规则。除非识别有误，请选择“新增网站”。"]],
        ["Website này đã có rule. Hãy chọn \"Báo lỗi rule đã có\", trừ khi script nhận diện nhầm.", ["This site already has a rule. Choose \"Report a problem with an existing rule\" unless the detection is wrong.", "该网站已有规则。除非识别有误，请选择“反馈已有规则的问题”。"]],
        ["Đã có issue về website này. Nếu trùng lỗi, hãy bình luận vào đó:", ["There are open issues about this site. If yours is the same, comment there:", "已有关于该网站的 issue，如问题相同，请在其中留言："]],
        ["Lỗi bạn gặp *", ["Problem *", "遇到的问题 *"]],
        ["Chọn lỗi", ["Choose a problem", "请选择问题"]],
        ["Không lấy được danh sách chương", ["Chapter list does not load", "无法获取章节列表"]],
        ["Danh sách chương bị thiếu hoặc sai thứ tự", ["Chapters are missing or out of order", "章节缺失或顺序错误"]],
        ["Không tải được nội dung chương", ["Chapter text does not download", "无法下载章节内容"]],
        ["Nội dung chương bị sai, lỗi font hoặc lẫn rác", ["Chapter text is wrong, garbled or contains junk", "章节内容错误、乱码或含有杂质"]],
        ["Thiếu hoặc sai tên chương", ["Chapter titles are missing or wrong", "章节标题缺失或错误"]],
        ["Sai tên truyện, tác giả, bìa hoặc tóm tắt", ["Title, author, cover or synopsis is wrong", "书名、作者、封面或简介错误"]],
        ["Lỗi khác", ["Other problem", "其他问题"]],
        ["URL chương bị lỗi hoặc chương bất kỳ", ["Broken chapter URL, or any chapter", "出错章节或任意章节网址"]],
        ["URL chương mẫu *", ["Sample chapter URL *", "示例章节网址 *"]],
        ["Mô tả thêm", ["More details", "补充说明"]],
        ["Bạn đã làm gì, thấy gì. Có thể bỏ trống.", ["What you did and what happened. Optional.", "您的操作和结果，可留空。"]],
        ["Cần đăng nhập", ["Login required", "需要登录"]],
        ["Có chương VIP hoặc trả phí", ["Has VIP or paid chapters", "有 VIP 或付费章节"]],
        ["Có Cloudflare hoặc captcha", ["Has Cloudflare or a captcha", "有 Cloudflare 或验证码"]],
        ["Thông tin script tự thêm vào issue", ["Information the script adds to the issue", "脚本自动添加到 issue 的信息"]],
        ["Tôi đã kiểm tra: nội dung không chứa cookie, token, mật khẩu hay dữ liệu đăng nhập.", ["I checked that this contains no cookies, tokens, passwords or login data.", "我已确认内容不含 Cookie、令牌、密码或登录信息。"]],
        ["Hãy chọn lỗi bạn gặp.", ["Choose a problem.", "请选择遇到的问题。"]],
        ["Hãy nhập đúng URL trang truyện.", ["Enter a valid book URL.", "请输入有效的小说网址。"]],
        ["Đây là trang chủ. Hãy nhập URL của một truyện cụ thể.", ["This is the home page. Enter the URL of a specific book.", "这是网站首页，请输入具体小说的网址。"]],
        ["URL chương không hợp lệ.", ["The chapter URL is not valid.", "章节网址无效。"]],
        ["Hãy nhập URL của một chương mẫu.", ["Enter a sample chapter URL.", "请输入示例章节网址。"]],
        ["URL chương phải khác URL trang truyện.", ["The chapter URL must differ from the book URL.", "章节网址不能与小说网址相同。"]],
        ["Hãy mô tả lỗi bạn gặp.", ["Describe the problem.", "请描述遇到的问题。"]],
        ["Hãy xác nhận nội dung không chứa dữ liệu nhạy cảm trước khi mở GitHub.", ["Confirm that there is no sensitive data before opening GitHub.", "打开 GitHub 前，请确认内容不含敏感信息。"]],
        ["Nội dung quá dài nên đã rút gọn. Bản đầy đủ đã được copy, bạn có thể dán vào issue.", ["The draft was too long and was shortened. The full text is on your clipboard to paste into the issue.", "内容过长，已精简。完整内容已复制，可粘贴到 issue 中。"]],
        ["Nội dung quá dài nên đã rút gọn phần log. Bạn có thể dán thêm log vào issue.", ["The draft was too long, so the log was shortened. You can paste more of it into the issue.", "内容过长，日志已精简。您可以在 issue 中补充日志。"]],
        ["Trình Quản lý Tải xuống", ["Download manager", "下载管理器"]],
        ["Hàng đợi", ["Queue", "下载队列"]],
        ["Lịch sử", ["History", "历史"]],
        ["Cài đặt", ["Settings", "设置"]],
        ["Đang tải & Đang chờ", ["Active and queued", "下载中和等待中"]],
        ["Chưa có gì trong hàng đợi.", ["The queue is empty.", "队列为空。"]],
        ["Lịch sử Tương tác", ["Download history", "下载历史"]],
        ["Chưa có lịch sử.", ["No history yet.", "暂无历史记录。"]],
        ["Nút nổi Novel Downloader", ["Novel Downloader floating button", "Novel Downloader 悬浮按钮"]],
        ["Hiện nút kéo thả trên web để mở nhanh UI tải hoặc Quản lý tải xuống.", ["Show a draggable button for the downloader and download manager.", "显示可拖动的按钮，快速打开下载面板和下载管理器。"]],
        ["Hiện", ["Show", "显示"]],
        ["Tài liệu trong script", ["Documentation", "使用文档"]],
        ["Mở hướng dẫn sử dụng hoặc changelog của phiên bản hiện tại.", ["View the guide or changes for this release.", "查看使用说明或本版更新记录。"]],
        ["Mở Hướng dẫn", ["Open guide", "打开指南"]],
        ["Mở Changelog", ["View changes", "查看更新记录"]],
        ["Tải danh sách rule từ repo và tìm nhanh theo domain hoặc tên rule.", ["Search the rule list by domain or name.", "从仓库加载规则，按域名或名称搜索。"]],
        ["Mở danh sách", ["View sites", "查看列表"]],
        ["Kết nối dashboard local để chạy selector, rule và code debug trong môi trường userscript thật.", ["Connect to the local dashboard to test selectors, rules and scripts.", "连接本地面板，测试选择器、规则和脚本。"]],
        ["Mở Debug Bridge", ["Open Debug Bridge", "打开调试桥"]],
        ["Quản lý rule tùy chỉnh theo từng mục riêng, có tìm kiếm, template, kiểm tra cấu trúc và autosave draft.", ["Search, edit and validate rules with templates and automatic drafts.", "搜索、编辑及检查自定义规则，支持模板与自动保存草稿。"]],
        ["Mở Rule Editor", ["Open rule editor", "打开规则编辑器"]],
        ["Xóa lịch sử", ["Clear history", "清空历史"]],
        ["Xóa", ["Delete", "删除"]],
        ["Đang chờ", ["Queued", "排队中"]],
        ["Đang tải", ["Downloading", "下载中"]],
        ["Hoàn thành", ["Completed", "已完成"]],
        ["Hoàn thành có lỗi", ["Completed with errors", "已完成，有错误"]],
        ["Đã buộc lưu", ["Force saved", "已强制保存"]],
        ["Thất bại", ["Failed", "失败"]],
        ["Đã hủy", ["Cancelled", "已取消"]],
        ["Không rõ", ["Unknown", "未知"]],
        ["Chờ tiếp tục", ["Ready to resume", "等待继续"]],
        ["lỗi", ["failed", "失败"]],
        ["Kết thúc:", ["Finished:", "结束："]],
        ["Cập nhật:", ["Updated:", "更新："]],
        ["Trang:", ["Site:", "网站："]],
        ["Trạng thái:", ["Status:", "状态："]],
        ["Lỗi gần nhất:", ["Last error:", "最近错误："]],
        ["Copy summary", ["Copy summary", "复制摘要"]],
        ["Copy lỗi", ["Copy errors", "复制错误"]],
        ["Retry", ["Retry", "重试"]],
        ["Chưa sẵn sàng", ["Not ready", "未就绪"]],
        ["Không khả dụng", ["Unavailable", "不可用"]],
        ["Không có data", ["No data", "没有数据"]],
        ["Đã mở tab", ["Tab opened", "已打开标签页"]],
        ["Lỗi", ["Error", "错误"]],
        ["Chưa có log.", ["No logs yet.", "暂无日志。"]],
        ["đang tắt", ["off", "已关闭"]],
        ["Ưu tiên: Tải xuống hàng loạt>Phạm vi tải xuống>Tất cả các chương", ["Priority: batch URLs > chapter range > all chapters", "优先级：批量下载 > 下载范围 > 全部章节"]],
        ["Lưu ý về Auto: Nếu chỉ có một đoạn văn bản giữa tất cả các dòng trống thì loại bỏ các dòng trống, nếu không thì giữ nguyên", ["Auto removes blank lines only if they separate single paragraphs.", "自动模式仅在所有空行之间都只有一段文字时删除空行。"]],
        ["Chỉ áp dụng cho các quy tắc chưa thiết lập các key tương ứng\nHỗ trợ key: elementRemove,chapterPrev,chapterNext", ["Applies only to missing rule fields: elementRemove, chapterPrev, chapterNext.", "仅补充规则中缺少的 elementRemove、chapterPrev、chapterNext。"]],
        ["{title} Đại diện cho tiêu đề ban đầu\n{order} đại diện cho chương\neg:#{order} {title}\n Để trống để không đổi tên nó", ["{title} is the original title. {order} is the chapter number. Example: #{order} {title}. Leave blank to keep titles.", "{title} 为原标题，{order} 为章节序号。例如 #{order} {title}。留空则不改名。"]],
        ["Cần phải mua các chương VIP trước khi tải xuống\nNếu tính năng mua tự động được bật, tôi sẽ không chịu trách nhiệm về những tổn thất do tập lệnh này gây ra", ["Purchase VIP chapters before downloading. If automatic purchases are enabled, you accept responsibility for any charges.", "请先购买 VIP 章节。如开启自动购买，相关费用由你承担。"]],
        ["Dùng cho các trang web chia một chương thành nhiều trang\nTập lệnh sẽ lọc các chương đã tải xuống theo URL\nĐối với 1 số web, nó có thể khiến lặp lại việc tải xuống\nSẽ dẫn tới【Phạm vi tải xuống】、【Tải xuống hàng loạt】không hợp lệ", ["For chapters split across pages. URL filtering may cause repeated downloads and override the range or batch URLs.", "用于多页章节。按网址去重可能导致重复下载、范围或批量下载失效。"]],
        ["Tiến trình hoàn thành chương\nKhi góc phải bên dưới biểu hiện【Tải xuống đã hoàn tất】, nếu thanh tiến trình chưa chạy xong, bạn có thể thử nhấp lại và tập lệnh sẽ thử lại chương bị lỗi trước đó\n（Chỉ hợp lệ đối với các lỗi do sự cố mạng, nếu tập lệnh có vấn đề, vui lòng đưa ra phản hồi hoặc tự mình giải quyết）", ["If progress is incomplete, retry the download to recover network failures. Report rule errors via Feedback.", "进度未满时，可再次下载以重试网络错误。如有规则问题请反馈。"]],
        ["Truyện này có dữ liệu tải dở. Chọn “Dùng dữ liệu”, chọn phạm vi rồi bấm định dạng tải để tiếp tục.", ["Choose “Use saved data”, select a range and click a download format to resume.", "选择“使用已存数据”，再选择范围和下载格式以继续。"]],
        ["Xóa task này khỏi Đang tải & Đang chờ?", ["Remove this download from the queue?", "从队列中移除此任务？"]],
        ["Copy", ["Copy", "复制"]],
        ["Console", ["Console", "控制台"]],
        ["Đã chọn thư mục.", ["Folder selected.", "已选择目录。"]],
        ["Đã chọn thư mục và cấp quyền ghi.", ["Folder selected with write permission.", "已选择目录并授予写入权限。"]],
        ["Đã chọn thư mục nhưng chưa cấp quyền ghi. File sẽ dùng Save As.", ["No write permission. Save As will be used.", "未授予写入权限，将使用另存为。"]],
        ["Đã chọn thư mục (không thể kiểm tra quyền).", ["Folder selected. Could not check permissions.", "已选择目录，无法检查权限。"]],
        ["Trình duyệt hiện không hỗ trợ chọn thư mục trực tiếp (File System Access API). Sẽ dùng download mặc định.", ["This browser does not support folder selection. Using the default download method.", "浏览器不支持直接选择目录，将使用默认下载方式。"]],
        ["Đã hủy lưu tệp:", ["Cancelled saving:", "已取消保存："]],
        ["Đã ghi đè tệp:", ["Overwrote:", "已覆盖："]],
        ["Đã lưu tệp với tên mới:", ["Saved as:", "已另存为："]],
        ["Đã lưu vào thư mục đã chọn:", ["Saved to:", "已保存到："]],
        ["Chuyển sang chế độ tải xuống mặc định.", ["Using the default download method.", "改用默认下载方式。"]],
        ["Mở hộp lưu của trình duyệt (Save As)...", ["Opening the browser save dialog…", "正在打开浏览器保存对话框…"]],
        ["Có {0} chương bị lỗi. Bấm tải lại để thử các chương lỗi hoặc chọn Buộc lưu để lưu các chương đã tải.", ["{0} chapters failed. Download again to retry or choose Force save to keep the successful chapters.", "{0} 章下载失败。再次下载可重试，或选择强制保存已下载的章节。"]],
        ["Đang tải \"{0}\" trong tab khác. Thêm vào hàng chờ để giảm nguy cơ bị giới hạn truy cập.", ["Another tab is downloading \"{0}\". Queue this book to reduce the risk of rate limits.", "其他标签页正在下载“{0}”。建议加入队列以减少访问限制。"]],
        ["Chọn OK nếu đây là mục lục, Hủy nếu đây là trang chương.", ["Choose OK for a catalog or Cancel for a chapter.", "目录页请选择确定，章节页请选择取消。"]],
        ["Quản lý quy tắc tùy chỉnh", ["Custom rule manager", "自定义规则管理"]],
        ["Bật hoặc tắt toàn màn hình", ["Toggle fullscreen", "切换全屏"]],
        ["Toàn màn hình", ["Fullscreen", "全屏"]],
        ["Thu nhỏ", ["Restore", "还原"]],
        ["Rule tùy chỉnh", ["Custom rules", "自定义规则"]],
        ["Thu gọn danh sách rule", ["Collapse rules", "收起规则列表"]],
        ["Mở danh sách rule", ["Expand rules", "展开规则列表"]],
        ["Thu gọn công cụ", ["Collapse tools", "收起工具"]],
        ["Mở công cụ", ["Expand tools", "展开工具"]],
        ["Công cụ", ["Tools", "工具"]],
        ["Tạo rule", ["New rule", "新建规则"]],
        ["Tìm rule tự tạo...", ["Search custom rules…", "搜索自定义规则…"]],
        ["Chưa có rule nào.", ["No rules yet.", "暂无规则。"]],
        ["Rule đang bật sẽ được gom vào", ["Enabled rules are saved in", "已启用的规则将合并到"]],
        ["khi bấm", ["when you click", "，请点击"]],
        ["Áp dụng", ["Apply", "应用"]],
        ["Bật", ["On", "开启"]],
        ["Tắt", ["Off", "关闭"]],
        ["Chưa kiểm tra", ["Unchecked", "未检查"]],
        ["Tạo rule đầu tiên", ["Create the first rule", "创建首条规则"]],
        ["Chưa có rule. Tạo rule mới hoặc import rule cũ.", ["Create a rule or import existing rules.", "请新建或导入规则。"]],
        ["Chưa kiểm tra.", ["Not checked yet.", "尚未检查。"]],
        ["Tên rule", ["Rule name", "规则名称"]],
        ["Kiểm tra", ["Validate", "检查"]],
        ["Format Code", ["Format code", "格式化代码"]],
        ["Code rule", ["Rule code", "规则代码"]],
        ["Tìm trong rule", ["Find in rule", "在规则中查找"]],
        ["Kết quả trước", ["Previous match", "上一个"]],
        ["Kết quả sau", ["Next match", "下一个"]],
        ["Template", ["Template", "模板"]],
        ["Chèn nhanh", ["Snippets", "快速插入"]],
        ["Rule gốc", ["Built-in rules", "内置规则"]],
        ["Tìm rule gốc...", ["Search built-in rules…", "搜索内置规则…"]],
        ["Không tìm thấy rule gốc.", ["No built-in rules found.", "未找到内置规则。"]],
        ["Dữ liệu", ["Data", "数据"]],
        ["Export JSON", ["Export JSON", "导出 JSON"]],
        ["Import JSON", ["Import JSON", "导入 JSON"]],
        ["Autosave lưu draft riêng.", ["Drafts are saved separately.", "草稿会单独保存。点击"]],
        ["mới ghi lại Quy tắc tùy chỉnh để lần reload sau rule được nạp.", ["saves the rules for the next page load.", "后，规则将在下次加载页面时生效。"]],
        ["Đã lưu", ["Saved", "已保存"]],
        ["Đang lưu...", ["Saving…", "正在保存…"]],
        ["Đã áp dụng", ["Applied", "已应用"]],
        ["Đã kiểm tra", ["Checked", "已检查"]],
        ["Đã format", ["Formatted", "已格式化"]],
        ["Đã copy JSON", ["Copied JSON", "已复制 JSON"]],
        ["Thay code hiện tại bằng template này?", ["Replace the current code with this template?", "用此模板替换当前代码？"]],
        ["Đã áp dụng Quy tắc tùy chỉnh. Reload trang nếu muốn rule mới nhận ngay từ đầu.", ["Rules applied. Reload the page to use them from the start.", "已应用规则。刷新页面后新规则将从头生效。"]],
        ["Dán JSON đã export từ Rule Editor:", ["Paste JSON exported from the rule editor:", "粘贴从规则编辑器导出的 JSON："]],
        ["JSON không có rules.", ["No rules in JSON.", "JSON 中没有规则。"]],
        ["Xóa rule \"{0}\"?", ["Delete rule \"{0}\"?", "删除规则“{0}”？"]],
        ["Chưa áp dụng vì có rule lỗi:", ["Fix rule errors before applying:", "请先修复以下规则错误："]],
        ["Import lỗi:", ["Import failed:", "导入失败："]],
        ["Dòng", ["Line", "行"]],
        ["cột", ["column", "列"]],
        ["Cảnh báo:", ["Warnings:", "警告："]],
        ["Code đang trống.", ["Code is empty.", "代码为空。"]],
        ["OK cú pháp, nhưng chưa nhận diện được rule.", ["Valid syntax, but no rule detected.", "语法正确，但未识别到规则。"]],
        ["Không thấy rule object trả về hoặc Rule.special.push(...).", ["No rule returned or registered with Rule.special.push(...).", "未返回规则对象或调用 Rule.special.push(...)。"]],
        ["Không tên", ["Untitled", "未命名"]],
        ["Lấy trang thông tin truyện nếu trang hiện tại là trang chương hoặc trang trung gian.", ["Get book info from a chapter or intermediate page.", "从章节页或中间页获取书籍信息。"]],
        ["Các field cơ bản để lấy tên truyện, tác giả, tóm tắt và bìa.", ["Basic fields for the title, author, synopsis and cover.", "获取书名、作者、简介与封面的基本字段。"]],
        ["Dùng khi link bìa cần xử lý bằng JS thay vì selector đơn giản.", ["Process the cover URL in JavaScript.", "用 JavaScript 处理封面网址。"]],
        ["Tự lấy danh sách chương từ selector link chương.", ["Get chapters with a link selector.", "通过链接选择器获取目录。"]],
        ["Tải nội dung một chương bằng helper requestDoc.", ["Load a chapter with requestDoc.", "使用 requestDoc 获取章节内容。"]],
        ["Kiểm tra nội dung chương đủ hợp lệ trước khi đánh dấu tải xong.", ["Validate a chapter before marking it complete.", "标记下载完成前检查章节内容。"]],
        ["Hook chạy sau khi tải xong toàn bộ chương.", ["Run after all chapters finish downloading.", "所有章节下载完成后执行。"]],
        ["Nhấp để xóa mục đã hoàn thành", ["Click to clear completed items", "点击清除已完成的项目"]],
        ["Quá giờ", ["Timeout", "超时"]],
        ["Bị hủy", ["Cancelled", "已取消"]],
        ["Pop-up bị chặn. Hãy cho phép pop-up cho website này rồi bấm lại.", ["Pop-up blocked. Allow pop-ups for this site and try again.", "弹窗被拦截，请允许此网站弹窗后重试。"]],
        ["Mở cửa sổ xác minh, hoàn tất yêu cầu của website và giữ cửa sổ đó để script tiếp tục.", ["Complete the site verification and keep the window open to resume.", "请打开验证窗口，按要求完成验证并保持窗口开启。"]],
        ["Không tải được bản mới, đang dùng cache.", ["Using the cached list because the update failed.", "无法加载新列表，正在使用缓存。"]],
        ["Không tải được danh sách hỗ trợ:", ["Could not load supported sites:", "无法加载支持网站列表："]],
        ["Lỗi khi chọn thư mục:", ["Could not select folder:", "选择目录出错："]],
        ["Trang web được bảo vệ bởi Cloudflare. Một cửa sổ nhỏ sẽ được mở để xác thực. Vui lòng không đóng nó cho đến khi hoàn tất.", ["Keep the Cloudflare verification window open until verification is complete.", "请保持 Cloudflare 验证窗口开启，直至验证完成。"]],
        ["Vui lòng cho phép trang web này mở cửa sổ Pop-up để có thể vượt qua lớp bảo vệ!", ["Allow pop-ups for this site to complete verification.", "请允许此网站弹窗以完成验证。"]],
        ["Chọn dữ liệu tải từ WikiCV", ["WikiCV download options", "WikiCV 下载选项"]],
        ["Bạn quản lý truyện này. Bạn muốn tải bản nào?", ["You manage this book. Which version would you like to download?", "您管理此书。要下载哪个版本？"]],
        ["Bản convert tiếng Việt", ["Vietnamese translation", "越南语译文"]],
        ["Raw tiếng Trung", ["Chinese original", "中文原文"]],
        ["Chọn bộ name WikiCV", ["Choose WikiCV name lists", "选择 WikiCV 名称表"]],
        ["Chọn từ 1 đến {0} bộ name cho bản convert.", ["Select 1 to {0} name lists for the translation.", "请选择 1 至 {0} 个译名表。"]],
        ["Đã chọn {0}/{1} bộ name.", ["Selected {0}/{1} name lists.", "已选 {0}/{1} 个译名表。"]],
        ["Không tìm thấy bản convert WikiCV.", ["WikiCV translation unavailable.", "未找到 WikiCV 译文。"]],
        ["Hãy lấy lại danh sách chương WikiCV.", ["Refresh the WikiCV chapter list.", "请刷新 WikiCV 章节列表。"]],
        ["WikiCV đã hết lượt truy cập. Hãy thử lại sau.", ["WikiCV access limit reached. Please try again later.", "已达 WikiCV 访问上限，请稍后再试。"]],
        ["Bỏ qua dữ liệu tải dở vì khác bản truyện.", ["Skipped saved progress for a different book version.", "已跳过其他版本的下载进度。"]],
    ]);
    let uiLanguage = resolveUiLanguage(Config.uiLanguage);

    function ndText(source, ...args) {
        const pair = uiMessages.get(source);
        const text = pair && uiLanguage !== 'vi' ? pair[uiLanguage === 'zh' ? 1 : 0] : source;
        return args.length ? text.replace(/\{(\d+)\}/g, (_, i) => args[i]) : text;
    }

    // Bind only the original template, before inserting book data, logs or chapter titles.
    function localizeTemplate(panel) {
        const bindings = [];
        const bind = (source, render) => {
            const key = source.trim();
            if (uiMessages.has(key)) bindings.push(() => render(source.replace(key, () => ndText(key))));
        };
        const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const node = walker.currentNode;
            bind(node.data, (text) => { node.data = text; });
        }
        for (const el of panel.querySelectorAll('[title],[placeholder],[aria-label],[confirm],input[type="button"]')) {
            for (const attr of ['title', 'placeholder', 'aria-label', 'confirm']) {
                if (el.hasAttribute(attr)) bind(el.getAttribute(attr), (text) => el.setAttribute(attr, text));
            }
            if (el.matches('input[type="button"]')) bind(el.value, (text) => { el.value = text; });
        }
        const refresh = () => {
            panel.lang = uiLanguage;
            bindings.forEach((render) => render());
        };
        panel.dataset.ndLocalized = '';
        panel.addEventListener('nd-language-change', refresh);
        refresh();
    }

    // ============================================================================
    // Optional Local Model Cleanup Client
    // ============================================================================

    // === BẮT ĐẦU CODE TÍCH HỢP MODEL ===
    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async function callModelApi_HTML(rawHtml) {
        const MODEL_API_URL = 'http://127.0.0.1:5000/predict_batch';
        console.log(`[Model Client] Gửi HTML (dài ${rawHtml.length} chars) đến API (dùng GM_xmlhttpRequest)...`);

        // Bọc GM_xmlhttpRequest trong một Promise để dùng với async/await
        return new Promise((resolve, reject) => {
            try {
                GM_xmlhttpRequest({
                    method: 'POST',
                    url: MODEL_API_URL,
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                    },
                    data: JSON.stringify({ raw_html: rawHtml }), // Dữ liệu gửi đi phải là string
                    timeout: Config.timeout, // Timeout 60 giây

                    onload: function (response) {
                        // Check status code
                        if (response.status >= 200 && response.status < 300) {
                            try {
                                const result = JSON.parse(response.responseText);
                                if (result && result.processed_html) {
                                    console.log(`[Model Client] Nhận thành công HTML đã xử lý.`);
                                    // console.log(result.processed_html);
                                    resolve(result.processed_html); // Thành công, trả về HTML
                                } else {
                                    console.error('[Model Client] Lỗi: API không trả về "processed_html". Response:', result);
                                    reject(new Error('API did not return processed HTML.'));
                                }
                            } catch (e) {
                                console.error('[Model Client] Lỗi parse JSON response:', e, response.responseText);
                                reject(new Error('Failed to parse API JSON response.'));
                            }
                        } else {
                            // Lỗi từ server (4xx, 5xx)
                            console.error('[Model Client] Lỗi API:', response.status, response.statusText, response.responseText);
                            let errorMsg = `API server error: ${response.status}`;
                            try {
                                // Cố gắng parse lỗi JSON từ server nếu có
                                const errJson = JSON.parse(response.responseText);
                                if (errJson.error) errorMsg += ` - ${errJson.error}`;
                            } catch (e) {
                                // Bỏ qua nếu parse lỗi
                            }
                            reject(new Error(errorMsg));
                        }
                    },

                    onerror: function (response) {
                        // Lỗi mạng, không kết nối được
                        console.error('[Model Client] Lỗi GM_xmlhttpRequest (onerror):', response.statusText, response.error);
                        reject(new Error(`Network error or API server is down. ${response.error || ''}`));
                    },

                    ontimeout: function () {
                        // Lỗi timeout
                        console.error('[Model Client] Lỗi GM_xmlhttpRequest: Request timed out.');
                        reject(new Error('API request timed out (60s).'));
                    }
                });
            } catch (e) {
                // Lỗi này xảy ra nếu GM_xmlhttpRequest không tồn tại (rất hiếm)
                console.error('[Model Client] Lỗi nghiêm trọng khi gọi GM_xmlhttpRequest:', e);
                reject(e);
            }
        });
    }

    async function processJjwxcTagsWithModel(rawHtml, sourceType, chapterContext) {
        console.log(`[Model Client] Bắt đầu xử lý Model cho chương ${chapterContext?.chapterId || '?'} (Gửi HTML đến server)...`);
        const modelSourceTypes = new Set(['jjwxc', 'faloo']);
        const normalizedSourceType = String(sourceType || '').toLowerCase();
        if (!modelSourceTypes.has(normalizedSourceType)) {
            console.log(`[Model Client] Nguồn ${sourceType || '?'} chưa cần xử lý model. Đang trả về...`);
            return rawHtml;
        }
        const startTime = performance.now();

        // Chỉ cần gọi API mới
        const processedHtml = await callModelApi_HTML(rawHtml);

        const endTime = performance.now();
        const duration = ((endTime - startTime) / 1000).toFixed(2);

        if (processedHtml === null) {
            console.error(`[Model Client] Xử lý thất bại sau ${duration}s do lỗi API. Trả về HTML gốc.`);
            return ""; // Trả về HTML gốc nếu API lỗi
        } else {
            console.log(`[Model Client] Hoàn tất xử lý phía server sau ${duration}s.`);
            return processedHtml; // Trả về HTML đã được server xử lý
        }
    }

    // ============================================================================
    // Lazy OCR Runtime
    // ============================================================================

    const ND_OCR_SCRIPT_URLS = {
        fflate: 'https://unpkg.com/fflate@0.8.2/umd/index.js',
        ort: 'https://unpkg.com/onnxruntime-web@1.18.0/dist/ort.wasm.min.js',
        eSearchOCR: 'https://unpkg.com/@oovz/esearch-ocr/dist/eSearchOCR.umd.js'
    };

    function ndGetGlobal(name) {
        return (typeof unsafeWindow !== 'undefined' && unsafeWindow && unsafeWindow[name])
            || (typeof window !== 'undefined' && window[name])
            || (typeof globalThis !== 'undefined' && globalThis[name]);
    }

    async function ndLoadExternalScript(url, checkFn) {
        if (checkFn && checkFn()) return;
        await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = url;
            script.async = false;
            script.onload = resolve;
            script.onerror = () => reject(new Error(`Không tải được OCR script: ${url}`));
            (document.head || document.documentElement).appendChild(script);
        }).catch(async (scriptError) => {
            console.warn('[ND OCR] Script tag load lỗi, thử GM_xmlhttpRequest:', scriptError);
            const code = await new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url,
                    timeout: Config.timeout,
                    onload: (res) => {
                        if (res.status >= 200 && res.status < 300) resolve(res.responseText || '');
                        else reject(new Error(`Không tải được ${url}: HTTP ${res.status}`));
                    },
                    onerror: () => reject(new Error(`Không tải được ${url}`)),
                    ontimeout: () => reject(new Error(`Timeout khi tải ${url}`))
                });
            });
            (0, eval)(`${code}\n//# sourceURL=${url}`);
        });
        if (checkFn && !checkFn()) throw new Error(`OCR script đã tải nhưng chưa expose global: ${url}`);
    }

    function ndGmGetValue(key, fallbackValue) {
        try {
            return GM_getValue(key, fallbackValue);
        } catch (error) {
            console.warn('[ND OCR] GM_getValue lỗi:', error);
            return fallbackValue;
        }
    }

    function ndGmSetValue(key, value) {
        try {
            return GM_setValue(key, value);
        } catch (error) {
            console.warn('[ND OCR] GM_setValue lỗi:', error);
            return undefined;
        }
    }

    function ndUint8ArrayToBase64(bytes) {
        const chunkSize = 8192;
        let binary = '';
        for (let i = 0; i < bytes.length; i += chunkSize) {
            binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
        }
        return btoa(binary);
    }

    function ndBase64ToUint8Array(base64) {
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return bytes;
    }

    function ndUint8ArrayToArrayBuffer(bytes) {
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }

    async function ndFetchArrayBuffer(url, options = {}) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: options.method || 'GET',
                url,
                headers: options.headers,
                responseType: 'arraybuffer',
                timeout: options.timeout || Config.timeout,
                onload: (res) => {
                    if (res.status >= 200 && res.status < 300 && res.response) {
                        resolve(res.response);
                    } else {
                        reject(new Error(`HTTP ${res.status} khi tải ${url}`));
                    }
                },
                onerror: () => reject(new Error(`Không tải được ${url}`)),
                ontimeout: () => reject(new Error(`Timeout khi tải ${url}`))
            });
        });
    }

    async function ndWaitForOpenCv() {
        const cvLib = ndGetGlobal('cv');
        if (!cvLib) return;
        if (cvLib.Mat || cvLib.imread) return;
        await new Promise((resolve) => {
            const oldReady = cvLib.onRuntimeInitialized;
            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                resolve();
            };
            cvLib.onRuntimeInitialized = function () {
                if (typeof oldReady === 'function') oldReady.apply(this, arguments);
                finish();
            };
            setTimeout(finish, 30000);
        });
    }

    function ndGetOcrLibrary() {
        const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : null;
        const global = typeof globalThis !== 'undefined' ? globalThis : window;
        return global.eSearchOCR || global.ESearchOCR || global.eSearchOcr
            || page?.eSearchOCR || page?.ESearchOCR || page?.eSearchOcr;
    }

    function ndGetOcrInitFn() {
        const ocrLib = ndGetOcrLibrary();
        return ocrLib?.init || ocrLib?.default?.init || (typeof ocrLib === 'function' ? ocrLib : null);
    }

    function ndGetTmExtensionId() {
        const meta = document.querySelector('meta[name="tm-extension-id"]');
        return window.tmExtensionId || window.__TM_EXTENSION_ID || meta?.content || '';
    }

    async function ndRecognizeWithTmExtension(imageDataUrl, timeout = 30000) {
        const extId = ndGetTmExtensionId();
        if (!extId) throw new Error('TM Extension Helper chưa được phát hiện.');

        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
            try {
                return await new Promise((resolve, reject) => {
                    chrome.runtime.sendMessage(extId, {
                        cmd: 'CMD_OCR_RECOGNIZE',
                        image: imageDataUrl
                    }, (response) => {
                        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
                        else if (response?.success) resolve(response.data);
                        else reject(new Error(response?.error || 'TM Extension OCR lỗi không rõ.'));
                    });
                });
            } catch (error) {
                console.warn('[ND OCR] Direct extension OCR lỗi, thử content-script bridge:', error);
            }
        }

        return new Promise((resolve, reject) => {
            const reqId = `nd_ocr_${Date.now()}_${Math.random().toString(36).slice(2)}`;
            const timer = setTimeout(() => {
                window.removeEventListener('message', handler);
                reject(new Error('TM Extension OCR timeout.'));
            }, timeout);
            const handler = (event) => {
                if (event.source !== window) return;
                if (!event.data || event.data.type !== 'TM_EXT_OCR_RESPONSE' || event.data.reqId !== reqId) return;
                clearTimeout(timer);
                window.removeEventListener('message', handler);
                const response = event.data.data;
                if (response?.success) resolve(response.data);
                else reject(new Error(response?.error || 'TM Extension OCR lỗi không rõ.'));
            };
            window.addEventListener('message', handler);
            window.postMessage({
                type: 'TM_EXT_OCR_REQUEST',
                reqId,
                payload: { imageBase64: imageDataUrl }
            }, '*');
        });
    }

    function ndNormalizeOcrResult(result, options = {}) {
        if (typeof result === 'string') {
            if (options.fullText) return result.trim();
            const cleanText = result.trim().replace(/\s+/g, '').replace(/[^\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffef]/g, '');
            return cleanText ? { text: cleanText.charAt(0), confidence: 0 } : null;
        }
        const rawParagraphs = result?.parragraphs || result?.paragraphs || result?.src
            || result?.data?.parragraphs || result?.data?.paragraphs || [];
        const paragraphs = Array.isArray(rawParagraphs) ? rawParagraphs : [];
        let text = result?.text || result?.data?.text || '';
        if (!text && paragraphs.length) {
            text = paragraphs
                .slice()
                .sort((a, b) => ((a.box?.[0]?.[1] ?? 0) - (b.box?.[0]?.[1] ?? 0)))
                .map((item) => String(item.parse?.text || item.text || '').trim())
                .filter(Boolean)
                .join('\n');
        }
        if (options.fullText) return String(text || '').trim();
        const best = paragraphs.length
            ? paragraphs.reduce((left, right) => ((right.mean || 0) > (left.mean || 0) ? right : left), paragraphs[0])
            : null;
        const cleanText = String(best?.parse?.text || best?.text || text || '')
            .trim()
            .replace(/\s+/g, '')
            .replace(/[^\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffef]/g, '');
        return cleanText ? { text: cleanText.charAt(0), confidence: best?.mean || 0 } : null;
    }

    const ND_OCR = {
        modelLoaded: false,
        loadingPromise: null,
        ocrEngine: null,
        modelCache: {},
        ppocrDict: '',
        cacheKey: 'paddleocr_models_v4',
        cacheVersion: '4.0.0',
        zipUrls: [
            'https://drive.usercontent.google.com/u/0/uc?id=1J2xfRuEzDZpuXPnRcBiWhp7ajb-INoGa&export=download',
            'https://ghfast.top/?q=https://github.com/xushengfeng/eSearch-OCR/releases/download/4.0.0/ch.zip',
            'https://github.com/xushengfeng/eSearch-OCR/releases/download/4.0.0/ch.zip'
        ],
        filesToExtract: ['ppocr_keys_v1.txt', 'ppocr_det.onnx', 'ppocr_rec.onnx'],

        async ensureLibraries() {
            await ndLoadExternalScript(ND_OCR_SCRIPT_URLS.fflate, () => ndGetGlobal('fflate')?.unzip || ndGetGlobal('fflate')?.unzipSync);
            await ndLoadExternalScript(ND_OCR_SCRIPT_URLS.ort, () => ndGetGlobal('ort')?.InferenceSession);
            await ndLoadExternalScript(ND_OCR_SCRIPT_URLS.eSearchOCR, () => ndGetOcrInitFn());
        },

        async configureONNXRuntime() {
            const ortLib = ndGetGlobal('ort');
            if (!ortLib?.env?.wasm) return;
            const wasmCacheKey = 'paddleocr_ort_wasm_v1_18_0';
            let wasmBuffer = null;
            const cachedB64 = ndGmGetValue(wasmCacheKey, null);
            if (cachedB64) {
                try {
                    wasmBuffer = ndBase64ToUint8Array(cachedB64).buffer;
                    console.log('[ND OCR] Loaded ORT WASM từ TM cache.');
                } catch (error) {
                    console.warn('[ND OCR] ORT WASM cache lỗi, tải lại:', error);
                }
            }
            if (!wasmBuffer) {
                const candidates = ['ort-wasm.wasm', 'ort-wasm-simd.wasm'];
                for (const fileName of candidates) {
                    try {
                        const url = `https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/${fileName}`;
                        console.log('[ND OCR] Tải ORT WASM:', fileName);
                        wasmBuffer = await ndFetchArrayBuffer(url, { timeout: Math.max(Config.timeout, 120000) });
                        ndGmSetValue(wasmCacheKey, ndUint8ArrayToBase64(new Uint8Array(wasmBuffer)));
                        ndGmSetValue(`${wasmCacheKey}_meta`, { name: fileName });
                        break;
                    } catch (error) {
                        console.warn('[ND OCR] Tải ORT WASM lỗi:', fileName, error);
                    }
                }
            }
            if (!wasmBuffer) throw new Error('Không tải được ORT WASM cho OCR.');
            ortLib.env.wasm.wasmBinary = new Uint8Array(wasmBuffer);
            ortLib.env.wasm.wasmPaths = undefined;
            ortLib.env.wasm.numThreads = 0;
            ortLib.env.wasm.simd = true;
            ortLib.env.logLevel = 'verbose';
            window.__TM_WASM_BUFFER = wasmBuffer;
            if (typeof unsafeWindow !== 'undefined') unsafeWindow.__TM_WASM_BUFFER = wasmBuffer;
        },

        async downloadAndCacheModels() {
            const storedVersion = ndGmGetValue(`${this.cacheKey}_ver`, null);
            if (storedVersion === this.cacheVersion) {
                const cached = {};
                for (const filename of this.filesToExtract) {
                    const value = ndGmGetValue(`${this.cacheKey}:${filename}`, null);
                    if (!value) break;
                    cached[filename] = ndBase64ToUint8Array(value);
                }
                if (this.filesToExtract.every((filename) => cached[filename])) {
                    this.modelCache = cached;
                    console.log('[ND OCR] Đã load model PaddleOCR từ TM cache.');
                    return;
                }
            }

            let extracted = null;
            let lastError = null;
            for (const url of this.zipUrls) {
                try {
                    console.log('[ND OCR] Tải PaddleOCR model zip:', url);
                    const zipBuffer = await ndFetchArrayBuffer(url, { timeout: Math.max(Config.timeout, 180000) });
                    const fflateLib = ndGetGlobal('fflate');
                    const zipBytes = new Uint8Array(zipBuffer);
                    if (typeof fflateLib.unzipSync === 'function') {
                        extracted = fflateLib.unzipSync(zipBytes);
                    } else {
                        extracted = await new Promise((resolve, reject) => {
                            fflateLib.unzip(zipBytes, (error, result) => error ? reject(error) : resolve(result));
                        });
                    }
                    break;
                } catch (error) {
                    lastError = error;
                    console.warn('[ND OCR] Tải/giải nén model lỗi:', error);
                }
            }
            if (!extracted) throw lastError || new Error('Không tải được PaddleOCR model.');

            this.modelCache = {};
            for (const filename of this.filesToExtract) {
                const foundKey = Object.keys(extracted).find((key) => key === filename || (key.endsWith(filename) && !key.startsWith('__MACOSX')));
                if (!foundKey) continue;
                const bytes = extracted[foundKey] instanceof Uint8Array ? extracted[foundKey] : new Uint8Array(extracted[foundKey]);
                this.modelCache[filename] = bytes;
                ndGmSetValue(`${this.cacheKey}:${filename}`, ndUint8ArrayToBase64(bytes));
            }
            if (!this.filesToExtract.every((filename) => this.modelCache[filename])) {
                throw new Error('PaddleOCR model zip thiếu file cần thiết.');
            }
            ndGmSetValue(`${this.cacheKey}_ver`, this.cacheVersion);
        },

        async loadDict() {
            if (this.ppocrDict) return this.ppocrDict;
            await this.downloadAndCacheModels();
            const dictBytes = this.modelCache['ppocr_keys_v1.txt'];
            if (!dictBytes) throw new Error('Dictionary PaddleOCR không có trong cache.');
            this.ppocrDict = new TextDecoder('utf-8').decode(dictBytes);
            return this.ppocrDict;
        },

        async ensureEngine() {
            if (this.modelLoaded && this.ocrEngine) return this.ocrEngine;
            if (this.loadingPromise) {
                await this.loadingPromise;
                return this.ocrEngine;
            }
            this.loadingPromise = (async () => {
                await this.ensureLibraries();
                await this.configureONNXRuntime();
                await this.downloadAndCacheModels();
                const dictContent = await this.loadDict();
                const detModel = this.modelCache['ppocr_det.onnx'];
                const recModel = this.modelCache['ppocr_rec.onnx'];
                const initFn = ndGetOcrInitFn();
                const ortLib = ndGetGlobal('ort');
                if (!initFn || !ortLib) throw new Error('OCR runtime chưa sẵn sàng.');
                this.ocrEngine = await initFn({
                    det: {
                        input: ndUint8ArrayToArrayBuffer(detModel),
                        ratio: 2.0
                    },
                    rec: {
                        input: ndUint8ArrayToArrayBuffer(recModel),
                        decodeDic: dictContent,
                        optimize: { space: false }
                    },
                    dev: false,
                    ort: ortLib
                });
                this.modelLoaded = true;
                console.log('[ND OCR] PaddleOCR engine sẵn sàng.');
            })();
            try {
                await this.loadingPromise;
            } finally {
                this.loadingPromise = null;
            }
            return this.ocrEngine;
        },

        async ocrImageData(imageInput, options = {}) {
            const dataUrl = typeof imageInput === 'string' ? imageInput : imageInput?.dataUrl;
            const imageData = imageInput?.imageData || imageInput;
            if (dataUrl) {
                try {
                    const extResult = await ndRecognizeWithTmExtension(dataUrl);
                    const normalized = ndNormalizeOcrResult(extResult, options);
                    if (options.fullText ? normalized : normalized?.text) return normalized;
                } catch (error) {
                    console.warn('[ND OCR] Extension OCR lỗi, fallback local WASM:', error);
                }
            }

            const engine = await this.ensureEngine();
            let result;
            if (typeof engine === 'function') {
                result = await engine(dataUrl || imageData);
            } else if (typeof engine.recognize === 'function') {
                result = await engine.recognize(dataUrl || imageData);
            } else if (typeof engine.ocr === 'function') {
                result = await engine.ocr(dataUrl || imageData);
            } else {
                throw new Error('OCR engine không tương thích.');
            }
            return ndNormalizeOcrResult(result, options);
        }
    };

    try {
        unsafeWindow.ND_OCR = ND_OCR;
    } catch (error) { /* ignore */ }

    function ndCanvasImageData(canvas) {
        const srcCtx = canvas.getContext('2d');
        const output = document.createElement('canvas');
        output.width = canvas.width;
        output.height = canvas.height;
        const ctx = output.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, output.width, output.height);
        ctx.drawImage(canvas, 0, 0);
        return {
            imageData: ctx.getImageData(0, 0, output.width, output.height) || srcCtx.getImageData(0, 0, canvas.width, canvas.height),
            dataUrl: output.toDataURL('image/png')
        };
    }

    function ndDecodeCssString(value = '') {
        return String(value)
            .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex) => {
                const codePoint = Number.parseInt(hex, 16);
                return Number.isNaN(codePoint) ? '' : String.fromCodePoint(codePoint);
            })
            .replace(/\\([\\"'])/g, '$1')
            .replace(/\\n/g, '\n')
            .replace(/\\r/g, '\r')
            .replace(/\\t/g, '\t');
    }

    function ndTokenizeContentValue(content = '') {
        const tokens = [];
        let index = 0;
        while (index < content.length) {
            const ch = content[index];
            if (/\s/.test(ch)) {
                index += 1;
                continue;
            }
            if (ch === '"' || ch === "'") {
                const quote = ch;
                let value = '';
                index += 1;
                while (index < content.length) {
                    const current = content[index];
                    if (current === quote && content[index - 1] !== '\\') {
                        index += 1;
                        break;
                    }
                    value += current;
                    index += 1;
                }
                tokens.push({ type: 'string', value });
                continue;
            }
            const identMatch = content.slice(index).match(/^[a-zA-Z-]+/);
            if (!identMatch) {
                index += 1;
                continue;
            }
            const name = identMatch[0];
            index += name.length;
            if (content[index] === '(') {
                let depth = 1;
                let value = '';
                index += 1;
                while (index < content.length && depth > 0) {
                    const current = content[index];
                    const prev = content[index - 1];
                    if (current === '(' && prev !== '\\') depth += 1;
                    else if (current === ')' && prev !== '\\') {
                        depth -= 1;
                        if (depth === 0) {
                            index += 1;
                            break;
                        }
                    }
                    if (depth > 0) value += current;
                    index += 1;
                }
                tokens.push({ type: 'function', name: name.toLowerCase(), value });
                continue;
            }
            tokens.push({ type: 'word', value: name.toLowerCase() });
        }
        return tokens;
    }

    function ndEvaluatePseudoContent(content = '', element) {
        const trimmed = String(content || '').trim();
        if (!trimmed || trimmed === 'none' || trimmed === 'normal') return '';
        let result = '';
        let hasSupportedToken = false;
        ndTokenizeContentValue(trimmed).forEach((token) => {
            if (token.type === 'string') {
                result += ndDecodeCssString(token.value);
                hasSupportedToken = true;
            } else if (token.type === 'function' && token.name === 'attr') {
                const attrName = token.value.trim().split(/\s+/)[0];
                if (attrName) {
                    result += element.getAttribute(attrName) || '';
                    hasSupportedToken = true;
                }
            }
        });
        return hasSupportedToken ? result : '';
    }

    function ndSpecificity(selector = '') {
        const idCount = (selector.match(/#[\w-]+/g) || []).length;
        const classCount = (selector.match(/(\.[\w-]+|\[[^\]]+\]|:[\w-]+)/g) || []).length;
        const typeCount = (selector.replace(/#[\w-]+|(\.[\w-]+|\[[^\]]+\]|::?[\w-]+)/g, '').match(/[a-zA-Z][\w-]*/g) || []).length;
        return [idCount, classCount, typeCount];
    }

    function ndCollectPseudoContentRules(doc) {
        const rules = [];
        let order = 0;
        const visit = (cssRules) => {
            Array.from(cssRules || []).forEach((rule) => {
                try {
                    if (rule.cssRules) visit(rule.cssRules);
                    const selectorText = rule.selectorText;
                    const content = rule.style?.getPropertyValue('content');
                    if (!selectorText || !content || content === 'none' || content === 'normal') return;
                    selectorText.split(',').forEach((rawSelector) => {
                        const raw = rawSelector.trim();
                        const pseudo = /::?before\b/.test(raw) ? '::before' : (/::?after\b/.test(raw) ? '::after' : null);
                        if (!pseudo) return;
                        const selector = raw.replace(/::?before\b|::?after\b/g, '').trim();
                        if (!selector) return;
                        rules.push({
                            selector,
                            pseudo,
                            content,
                            important: rule.style.getPropertyPriority('content') === 'important',
                            specificity: ndSpecificity(selector),
                            order: order++
                        });
                    });
                } catch (error) { /* ignore inaccessible CSS rules */ }
            });
        };
        Array.from(doc.styleSheets || []).forEach((styleSheet) => {
            try {
                visit(styleSheet.cssRules);
            } catch (error) { /* ignore cross-origin stylesheets */ }
        });
        return rules;
    }

    function ndResolvePseudoFromRules(element, pseudo, rules) {
        const matched = rules.filter((rule) => {
            if (rule.pseudo !== pseudo) return false;
            try {
                return element.matches(rule.selector);
            } catch (error) {
                return false;
            }
        });
        if (!matched.length) return '';
        matched.sort((left, right) => {
            if (left.important !== right.important) return left.important ? 1 : -1;
            for (let i = 0; i < left.specificity.length; i++) {
                if (left.specificity[i] !== right.specificity[i]) return left.specificity[i] - right.specificity[i];
            }
            return left.order - right.order;
        });
        return ndEvaluatePseudoContent(matched[matched.length - 1].content, element);
    }

    function ndResolvePseudoContent(element, ownerWin, pseudo, rules) {
        try {
            const computed = ownerWin.getComputedStyle(element, pseudo).content;
            const computedContent = ndEvaluatePseudoContent(computed, element);
            if (computedContent) return computedContent;
        } catch (error) { /* ignore */ }
        return ndResolvePseudoFromRules(element, pseudo, rules);
    }

    function ndCollectRenderedText(node, ownerWin, pseudoRules, parts) {
        if (node.nodeType === Node.TEXT_NODE) {
            parts.push(node.textContent || '');
            return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const element = node;
        const tag = element.tagName?.toLowerCase();
        if (tag === 'script' || tag === 'style') return;
        if (tag === 'br') parts.push('\n');
        const before = ndResolvePseudoContent(element, ownerWin, '::before', pseudoRules);
        if (before) parts.push(before);
        Array.from(element.childNodes || []).forEach((child) => ndCollectRenderedText(child, ownerWin, pseudoRules, parts));
        const after = ndResolvePseudoContent(element, ownerWin, '::after', pseudoRules);
        if (after) parts.push(after);
    }

    function ndExtractRenderedText(element, ownerWin, pseudoRules) {
        const parts = [];
        ndCollectRenderedText(element, ownerWin, pseudoRules, parts);
        return parts.join('').replace(/\u200b/g, '');
    }

    async function ndBuildFontDecodeMap(fontFamily, uniqueChars) {
        const map = new Map();
        const BATCH_SIZE = 30;
        const CHAR_SIZE = 48;
        const ROW_HEIGHT = 64;
        const PADDING = 16;
        const CANVAS_WIDTH = CHAR_SIZE + PADDING * 2;
        const SCALE = 2;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        for (let i = 0; i < uniqueChars.length; i += BATCH_SIZE) {
            const batch = uniqueChars.slice(i, i + BATCH_SIZE);
            const canvasHeight = batch.length * ROW_HEIGHT + PADDING * 2;
            canvas.width = CANVAS_WIDTH * SCALE;
            canvas.height = canvasHeight * SCALE;
            ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, CANVAS_WIDTH, canvasHeight);
            ctx.font = `${CHAR_SIZE}px ${fontFamily}`;
            ctx.fillStyle = 'black';
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';
            batch.forEach((ch, index) => {
                ctx.fillText(ch, CANVAS_WIDTH / 2, PADDING + index * ROW_HEIGHT + ROW_HEIGHT / 2);
            });
            let batchOk = false;
            try {
                const ocrText = await ND_OCR.ocrImageData(ndCanvasImageData(canvas), { fullText: true });
                const ocrChars = [...String(ocrText || '').replace(/[\s\n\r]/g, '')];
                if (ocrChars.length === batch.length) {
                    batch.forEach((ch, index) => map.set(ch, ocrChars[index]));
                    batchOk = true;
                }
            } catch (error) {
                console.warn('[ND OCR] Batch OCR lỗi, fallback từng chữ:', error);
            }
            if (!batchOk) {
                for (const ch of batch) {
                    if (map.has(ch)) continue;
                    const SIZE = CHAR_SIZE + 32;
                    canvas.width = SIZE * SCALE;
                    canvas.height = SIZE * SCALE;
                    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
                    ctx.fillStyle = 'white';
                    ctx.fillRect(0, 0, SIZE, SIZE);
                    ctx.font = `${CHAR_SIZE}px ${fontFamily}`;
                    ctx.fillStyle = 'black';
                    ctx.textBaseline = 'middle';
                    ctx.textAlign = 'center';
                    ctx.fillText(ch, SIZE / 2, SIZE / 2);
                    try {
                        const result = await ND_OCR.ocrImageData(ndCanvasImageData(canvas));
                        if (result?.text) map.set(ch, result.text);
                    } catch (error) {
                        console.warn('[ND OCR] OCR từng chữ lỗi:', error);
                    }
                }
            }
            console.log(`[ND OCR] Font map ${Math.min(i + BATCH_SIZE, uniqueChars.length)}/${uniqueChars.length}`);
        }
        canvas.width = 0;
        canvas.height = 0;
        return map;
    }

    async function ndDecodeQidianContentByOCR(contentMain) {
        const ownerDoc = contentMain.ownerDocument;
        const ownerWin = ownerDoc.defaultView || window;
        if (ownerDoc.fonts?.ready) await ownerDoc.fonts.ready.catch(() => {});
        const fontFamily = ownerWin.getComputedStyle(contentMain).fontFamily || 'sans-serif';
        const paragraphs = Array.from(contentMain.querySelectorAll('p'));
        if (!paragraphs.length) return null;
        const pseudoRules = ndCollectPseudoContentRules(ownerDoc);
        const paraTexts = paragraphs.map((p) => ndExtractRenderedText(p, ownerWin, pseudoRules));
        const uniqueChars = [...new Set(paraTexts.join(''))].filter((ch) => {
            const code = ch.charCodeAt(0);
            return (code >= 0x4E00 && code <= 0x9FA5) || (code >= 0x3400 && code <= 0x4DB5);
        });
        if (!uniqueChars.length) return null;
        const decodeMap = await ndBuildFontDecodeMap(fontFamily, uniqueChars);
        if (!decodeMap.size) return null;
        const output = document.createElement('div');
        paraTexts.forEach((text) => {
            const decoded = [...text].map((ch) => decodeMap.get(ch) || ch).join('').trim();
            if (!decoded) return;
            const p = document.createElement('p');
            p.textContent = decoded;
            output.appendChild(p);
        });
        return output;
    }

    async function ndCreateFrameDocument(html, baseUrl, readySelector = 'body') {
        const frame = document.createElement('iframe');
        frame.style.cssText = 'position:absolute;left:-99999px;top:-99999px;width:1200px;height:1600px;opacity:0;pointer-events:none;';
        document.body.appendChild(frame);
        const srcdoc = String(html || '').replace(/<head([^>]*)>/i, `<head$1><base href="${baseUrl}">`);
        frame.srcdoc = srcdoc.includes('<base href=') ? srcdoc : `<base href="${baseUrl}">${srcdoc}`;
        await new Promise((resolve) => {
            frame.onload = resolve;
            setTimeout(resolve, 8000);
        });
        const doc = frame.contentDocument || frame.contentWindow?.document;
        if (doc?.fonts?.ready) await doc.fonts.ready.catch(() => {});
        const started = Date.now();
        while (doc && readySelector && !doc.querySelector(readySelector) && Date.now() - started < 8000) {
            await sleep(200);
        }
        return { frame, doc };
    }

    async function ndFetchText(url, options = {}) {
        const res = await xhr.sync(url, options.data || null, {
            method: options.method || (options.data ? 'POST' : 'GET'),
            headers: options.headers,
            responseType: 'text',
            timeout: options.timeout || Config.timeout,
            cache: !!options.cache
        });
        return res.responseText || res.response || '';
    }

    async function ndLoadFontFace(fontFamily, fontUrl) {
        const buffer = await ndFetchArrayBuffer(fontUrl, {
            headers: { Referer: 'https://my.jjwxc.net/' },
            timeout: Math.max(Config.timeout, 120000)
        });
        const blobUrl = URL.createObjectURL(new Blob([buffer], { type: 'font/woff2' }));
        const style = document.createElement('style');
        style.textContent = `@font-face { font-family: "${fontFamily}"; src: url("${blobUrl}") format("woff2"); }`;
        document.head.appendChild(style);
        try {
            if (document.fonts?.load) await document.fonts.load(`48px "${fontFamily}"`);
        } catch (error) {
            console.warn('[ND OCR] Kiểm tra font JJWXC lỗi:', error);
        }
        return () => {
            style.remove();
            URL.revokeObjectURL(blobUrl);
        };
    }

    async function ndBuildJjwxcFontTable(fontName, inputText) {
        const allChars = [...String(inputText || '').replace(/\u200c/g, '')];
        const uniqueEncryptedChars = [...new Set(allChars)].filter((ch) => {
            const code = ch.codePointAt(0);
            return (code >= 0xE000 && code <= 0xF8FF) || (code >= 0xF0000 && code <= 0xFFFFD);
        });
        if (!uniqueEncryptedChars.length) return {};
        const fontUrl = `https://static.jjwxc.net/tmp/fonts/${fontName}.woff2?h=my.jjwxc.net`;
        const cleanup = await ndLoadFontFace(fontName, fontUrl);
        try {
            const decodeMap = await ndBuildFontDecodeMap(`"${fontName}"`, uniqueEncryptedChars);
            const table = {};
            decodeMap.forEach((normalCharacter, encryptedCharacter) => {
                table[encryptedCharacter] = normalCharacter;
            });
            return table;
        } finally {
            cleanup();
        }
    }

    async function ndReplaceJjwxcCharacters(fontName, inputText) {
        const table = await ndBuildJjwxcFontTable(fontName, inputText);
        let outputText = String(inputText || '');
        Object.entries(table).forEach(([encryptedCharacter, normalCharacter]) => {
            outputText = outputText.split(encryptedCharacter).join(normalCharacter);
        });
        return outputText.replace(/\u200c/g, '');
    }

    // ============================================================================
    // Rule Registry & Default Selectors
    // ============================================================================

    const Rule = {
        // 如无说明，所有可以为*选择器*都可以是async (doc)=>string
        //                              章节内async (doc,res,request)
        // 快速查找脚本的相应位置：rule.key

        // ?siteName
        siteName: 'Trang chủ web',

        // 以下三个必须有一个
        // ?url: string[]/regexp[]
        // ?chapterUrl: string[]/regexp[]
        // ?filter: function=> 0=notmatched 1=index 2=chapter
        url: [/(index|0|list|default)\.(s?html?|php)$/i],
        chapterUrl: [/\d+\/\d+\.(s?html?|php)$/i],

        // ?infoPage: 选择器 或 async (doc)=>url|Document
        //  如果存在infoPage，则基本信息（title,writer,intro,cover）从infoPage页面获取
        //  当infoPage与当前页相同时，直接从当前页获取（极少数情况）

        // title 书籍名称:选择器
        title: ['.h1title > .shuming > a[title]', '.chapter_nav > div:first > a:last', '#header > .readNav > span > a:last', 'div[align="center"] > .border_b > a:last', '.ydselect > .weizhi > a:last', '.bdsub > .bdsite > a:last', '#sitebar > a:last', '.con_top > a:last', '.breadCrumb > a:last'].join(','),
        // titleRegExp 从<title>获取标题，返回$1
        titleRegExp: /^(.*?)(_|-|\(| |最新|小说|无弹窗|目录|全文|全本|txt|5200章节)/i,
        // ?titleReplace:[[find,replace]]

        // ?writer:选择器
        writer: '#info>p:eq(0):maxsize(20),:contains(作):contains(者):maxsize(20):last',

        // ?intro:选择器
        intro: '#intro>p:eq(0)',

        // ?cover:选择器

        // chapter:选择器(应包含vip章节) 或 async (doc)=>url[]或{url,title}[]
        chapter: [
            '.dir a', '#BookText a', '#Chapters a', '#TabCss a',
            '#Table1 a', '#at a', '#book a', '#booktext a',
            '#catalog_list a', '#chapterList a', '#chapterlist a', '#container1 a',
            '#content_1 a', '#contenttable a', '#dir a', '#htmlList a',
            '#list a', '#oneboolt a', '#read.chapter a', '#readerlist a',
            '#readerlists a', '#readlist a', '#tbchapterlist a', '#xslist a',
            '#zcontent a', '.Chapter a', '.L a', '.TabCss>dl>dd>a',
            '.Volume a', '._chapter a', '.aarti a', '.acss a',
            '.all-catalog a', '.art_fnlistbox a', '.art_listmain_main a', '.article_texttitleb a',
            '.as a', '.bd a', '.book a', '.book-chapter-list a',
            '.bookUpdate a', '.book_02 a', '.book_article_listtext a', '.book_con_list a',
            '.book_dirbox a', '.book_list a', '.booklist a', '#booklist a',
            '.box-item a', '.box1 a', '.box_box a', '.box_chap a',
            '.catalog a', '.catalog-list a', '.catebg a', '.category a',
            '.ccss a', '.centent a', '.chapname a', '.chapter a',
            '.chapter-list a', '.chapterBean a', '.chapterNum a', '.chapterTable a',
            '.chapter_box_ul a', '.chapter_list_chapter a', '.chapterlist a', '.chapterlistxx a',
            '.chapters a', '.chapters_list a', '.chaptertable a', '.chaptertd a',
            '.columns a', '.con_05 a', '.content a', '.contentlist a',
            '.conter a', '.css a', '.d_contarin a', '.dccss a',
            '.detail-chapters a', '.dir_main_section a', '.dirbox a', '.dirconone a',
            '.dirinfo_list a', '.dit-list a', '.download_rtx a', '.entry_video_list a',
            '.float-list a', '.index a', '.indexlist a', '.info_chapterlist a',
            '.insert_list a', '.item a', '.kui-item a', '.l_mulu_table a',
            '.lb a', '.liebiao a', '.liebiao_bottom a', '.list a',
            '.list-directory a', '.list-group a', '.list01a', '.list_Content a',
            '.list_box a', '.listmain a', '.lists a', '.lrlb a',
            '.m10 a', '.main a', '.mb_content a', '.menu-area a',
            '.ml-list1 a', '.ml_main a', '.mls a', '.mod_container a',
            '.mread a', '.mulu a', '.mulu_list a', '.nav a',
            '.nolooking a', '.novel_leftright a', '.novel_list a', '.ocon a',
            '.opf a', '.qq', '.read_list a', '.readout a',
            '.td_0 a', '.td_con a', '.third a', '.uclist a',
            '.uk-table a', '.volume a', '.volumes a', '.wiki-content-table a',
            '.www a', '.xiaoshuo_list a', '.xsList a', '.zhangjieUl a',
            '.zjbox a', '.zjlist a', '.zjlist4 a', '.zl a',
            '.zp_li a', 'dd a', '.chapter-list a', '.directoryArea a',

            '[id*="list"] a', '[class*="list"] a',
            '[id*="list"] dl',
            '[id*="chapter"] a', '[class*="chapter"] a',
        ].join(','),
        // vipChapter:选择器 或 async (doc)=>url|Document[]或{url,title}[]

        // volume:
        //  选择器/async (doc)=>elem[]；原理 $(chaptes).add(volumes);
        //  async (doc,chapters)=>chapters；尽量不要生成新的对象，而是在原有对象上增加键"volume"（方便重新下载）

        // 以下在章节页面内使用
        // ?chapterTitle:选择器 省略留空时，为chapter的textContent
        chapterTitle: '.bookname>h1,h2',

        // iframe: boolean 或 async (win)=>null
        //   使用时，只能一个一个获取（慎用）

        // popup: boolean 或 async ()=>null
        //   仅当X-Frame-Options:DENY时使用，使用时，只能一个一个获取（慎用）

        // deal: async(chapter)=>content||object
        //   不请求章节相对网页，而直接获得内容（请求其他网址）
        //   可以直接给chapter赋值，也可以返回content或需要的属性如title

        // content:选择器
        content: [
            '#pagecontent', '#contentbox', '#bmsy_content', '#bookpartinfo',
            '#htmlContent', '#text_area', '#chapter_content', '#chapterContent', '#chaptercontent',
            '#partbody', '#BookContent', '#article_content', '#BookTextRead',
            '#booktext', '#BookText', '#readtext', '#readcon',
            '#text_c', '#txt_td', '#TXT', '#txt',
            '#zjneirong', '.novel_content', '.readmain_inner', '.noveltext',
            '.booktext', '.yd_text2', '#contentTxt', '#oldtext',
            '#a_content', '#contents', '#content2', '#contentts',
            '#content1', '#content', '.content', '#arctext',
            '[itemprop="acticleBody"]', '.readerCon',
            '[id*="article"]:minsize(100)', '[class*="article"]:minsize(100)',
            '[id*="content"]:minsize(100)', '[class*="content"]:minsize(100)',
        ].join(','),

        // ?contentCheck: 检查页面是否正确，true时保留，否则content=null
        //   选择器 存在元素则为true
        //   或 async (doc,res,request)=>boolean

        // ?elementRemove:选择器 或 async (contentHTML)=>contentHTML
        //   如果需要下载图片，请不要移除图片元素
        elementRemove: 'script,style,iframe,*:emptyHuman:not(br,p,img),:hiddenHuman,a:not(:has(img))',

        // ?contentReplace:[[find,replace]]
        //   如果有图片，请不要移除图片元素

        // ?chapterPrev,chapterNext:选择器 或 async (doc)=>url|Document
        chapterPrev: 'a[rel="prev"],a:regexp("[上前]一?[章页话集节卷篇]+"),#prevUrl',
        chapterNext: 'a[rel="next"],a:regexp("[下后]一?[章页话集节卷篇]+"),#nextUrl',
        // ?ignoreUrl:url[] 忽略的网站（用于过滤chapterPrev,chapterNext）

        // ?getChapters 在章节页面时使用，获取全部章节
        //   async (doc)=>url[]或{url,title,vip,volume}[]

        // ?charset:utf-8||gb2312||other
        //   通常来说不用设置

        // ?thread:下载线程数 通常来说不用设置

        // ?vip:{} 对于vip页面
        //  可用key: chapterTitle,iframe,deal,content,contentCheck,elementRemove,contentReplace,chapterPrev,chapterNext
    };

    // ============================================================================
    // Shared UI Feedback
    // ============================================================================

    (function initNovelDownloaderToast() {
        const uiRoot = getNovelDownloaderUIRoot(true) || document.body;
        // tạo style nếu chưa có
        if (!uiRoot.querySelector('#nd-toast-style')) {
            const style = document.createElement('style');
            style.id = 'nd-toast-style';
            // FIX: THAY ĐỔI VỊ TRÍ TỪ BOTTOM SANG TOP
            style.textContent = `
            :host{all:initial;display:block;position:fixed;inset:0;z-index:2147483647;pointer-events:none;font-family:Arial,sans-serif;}
            *,*:before,*:after{box-sizing:border-box;}
            #nd-toast-container{position:fixed;right:16px;top:18px;z-index:999999;display:flex;flex-direction:column;gap:8px;align-items:flex-end;pointer-events:none;font-family:Arial,sans-serif;}
            .nd-toast{min-width:220px;max-width:360px;padding:10px 14px;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,0.18);font-size:13px;color:#fff;opacity:0;transform:translateY(-10px);transition:all .22s ease;display:flex;align-items:center;gap:10px}
            .nd-toast-show{opacity:1;transform:translateY(0)}
            .nd-toast-success{background:linear-gradient(90deg,#2ecc71,#27ae60)}
            .nd-toast-info{background:linear-gradient(90deg,#3498db,#2c82c9)}
            .nd-toast-warn{background:linear-gradient(90deg,#f1c40f,#e0ac00);color:#222}
            .nd-toast-error{background:linear-gradient(90deg,#e74c3c,#c0392b)}
            .nd-toast{pointer-events:auto;}
            .nd-toast .nd-toast-close{margin-left:auto;cursor:pointer;opacity:0.85}
            `;
            uiRoot.appendChild(style);
        }

        // container
        if (!uiRoot.querySelector('#nd-toast-container')) {
            const cont = document.createElement('div');
            cont.id = 'nd-toast-container';
            uiRoot.appendChild(cont);
        }

        // showToast function global to this script space
        window.ndShowToast = function (message, type = 'info', duration = 4000) {
            try {
                const root = getNovelDownloaderUIRoot(true) || document.body;
                let cont = root.querySelector('#nd-toast-container');
                if (!cont) {
                    cont = document.createElement('div');
                    cont.id = 'nd-toast-container';
                    root.appendChild(cont);
                }
                if (!cont) return;
                const el = document.createElement('div');
                el.className = 'nd-toast nd-toast-' + (type === 'warning' ? 'warn' : (type || 'info'));
                el.innerHTML = '<span class="nd-toast-message"></span><span class="nd-toast-close">✕</span>';
                el.querySelector('.nd-toast-message').textContent = message;
                cont.appendChild(el);
                // show
                // small delay to allow transition
                requestAnimationFrame(() => el.classList.add('nd-toast-show'));
                // close handler
                el.querySelector('.nd-toast-close').addEventListener('click', () => {
                    el.classList.remove('nd-toast-show');
                    setTimeout(() => el.remove(), 220);
                });
                // auto remove
                setTimeout(() => {
                    el.classList.remove('nd-toast-show');
                    setTimeout(() => el.remove(), 220);
                }, duration);
            } catch (e) {
                // fallback: console
                console.log('Toast:', message);
            }
        };
    })();


    // ============================================================================
    // Site Rules
    // ============================================================================

    Rule.special = [
        { // https://manhua.dmzj.com/
            siteName: '动漫之家',
            url: '://manhua.dmzj.com/[a-z0-9]+/',
            chapterUrl: '://manhua.dmzj.com/[a-z0-9]+/\\d+.shtml',
            title: '.anim_title_text h1',
            writer: '.anim-main_list a[href^="../tags/"]',
            intro: '.line_height_content',
            cover: '#cover_pic',
            chapter: '[class^="cartoon_online_border"]>ul>li>a',
            volume: '.h2_title2>h2',
            chapterTitle: '.display_middle',
            content: '#center_box',
            iframe: true,
            contentReplace: [
                [/<img id="img_\d+" style=".*?" data-original="(.*?)" src=".*?">/g, '<img src="$1">'],
            ],
        },
        { // https://www.manhuabei.com/ https://www.manhuafen.com/
            siteName: '漫画堆',
            filter: () => ($('.dmzj-logo').length && $('.wrap_intro_l_comic').length && $('.wrap_intro_r').length && $('.list_con_li').length
                ? 1
                : $('.foot-detail:contains("漫画")').length && $('.dm_logo').length && $('.chapter-view').length ? 2 : 0),
            title: '.comic_deCon>h1',
            writer: '.comic_deCon_liO>li>a[href^="/author/"]',
            intro: '.comic_deCon_d',
            cover: '.comic_i_img>img',
            chapter: '.list_con_li>li>a',
            volume: '.zj_list_head>h2>em',
            chapterTitle: '.head_title>h2',
            iframe: (win) => $('<div class="nd3-images">').html(win.chapterImages.map((item, index, arr) => `<img data-src="${win.SinMH.getChapterImage(index + 1)}" /><p class="img_info">(${index + 1}/${arr.length})</p>`).join('')).appendTo(win.document.body),
            content: '.nd3-images',
            contentReplace: [
                [/<img data-src/g, '<img src'],
            ],
        },
        { // https://www.manhuagui.com/
            siteName: '漫画柜',
            url: '://www.manhuagui.com/comic/\\d+/$',
            chapterUrl: '://www.manhuagui.com/comic/\\d+/\\d+.html',
            title: '.book-title>h1',
            writer: '.detail-list [href^="/author/"]',
            intro: '#intro-all',
            cover: '.book-cover>.hcover>img',
            chapter: '.chapter-list a',
            volume: 'h4>span',
            chapterTitle: '.title h2',
            content: (doc, res, request) => {
                let info = res.responseText.match(/window\["\\x65\\x76\\x61\\x6c"\](.*?)<\/script>/)[1];
                info = window.eval(info); // eslint-disable-line no-eval
                info = info.match(/^SMH.imgData(.*?).preInit\(\);/)[1];
                info = window.eval(info); // eslint-disable-line no-eval
                const a = info.files.map((item, index, arr) => `<img src="https://us.hamreus.com${info.path}${item}?e=${info.sl.e}&m=${info.sl.m}" /><p class="img_info">(${index + 1}/${arr.length})</p>`);
                return a.join('');
            },
            contentReplace: [
                [/<img id="img_\d+" style=".*?" data-original="(.*?)" src=".*?">/g, '<img src="$1">'],
            ],
        },
        // 文学
        { //https://www.uuks.org/
            siteName: 'UUks',
            filter: () => (window.location.host === 'www.uuks.org' ? ($('div.box_con li a').length ? 1 : 2) : 0),
            url: '://www.uuks.org/b/\\d+/$',
            chapterUrl: '://www.uuks.org/b/\\d+/\\d+.html$',
            title: 'dd.jieshao_content > h1 > a',
            writer: () => {
                const writerElem = $('dd.jieshao_content > h2');
                return writerElem.length ? writerElem.text().replace('作者：', '').trim() : '';
            },
            intro: () => {
                const introElem = $('dd.jieshao_content > h3');
                if (introElem.length) {
                    let text = introElem.text().replace('简介：', '').trim();
                    //     // // Nếu có dấu ngắt dòng <br> thì lấy hết luôn
                    //     introElem.find('br').each((_, br) => {
                    //         text += '<br>';
                    // });
                    return text;
                }
                return '';
            },
            chapter: 'div.box_con > li > a',
            chapterTitle: 'div.h1title > h1',
            content: 'div#contentbox',
            elementRemove: '',
            chapterPrev: '.fanye_cen a:contains("上一章")',
            chapterNext: '.fanye_cen a:contains("下一章")',
        },
        { // http://www.2wxsi.com/book/114710/
            siteName: '思念文学',
            filter: () => {
                if (!/^www\.2wxsi\.com$/.test(window.location.host)) return 0;
                if (/^\/book\/\d+\/(?:index_\d+\.html)?$/.test(window.location.pathname)) return 1;
                if (/^\/book\/\d+\/\d+(?:_\d+)?\.html$/.test(window.location.pathname)) return 2;
                return 0;
            },
            url: /:\/\/www\.2wxsi\.com\/book\/\d+\/(?:index_\d+\.html)?(?:[?#].*)?$/,
            chapterUrl: /:\/\/www\.2wxsi\.com\/book\/\d+\/\d+(?:_\d+)?\.html(?:[?#].*)?$/,
            infoPage: () => {
                const match = window.location.href.match(/^(https?:\/\/www\.2wxsi\.com\/book\/\d+\/)/);
                return match ? match[1] : '';
            },
            title: (doc) => $(doc).find('.detail-box .info h1').first().text().trim()
                || $(doc).find('meta[property="og:novel:book_name"]').attr('content')
                || $(doc).find('meta[property="og:title"]').attr('content')
                || '',
            writer: (doc) => {
                const metaAuthor = $(doc).find('meta[property="og:novel:author"]').attr('content');
                if (metaAuthor) return metaAuthor.trim();
                const authorLine = $(doc).find('.detail-box .info .fix p').filter((i, el) => /^作者[:：]/.test($(el).text().trim())).first().text();
                return authorLine.replace(/^作者[:：]\s*/, '').trim();
            },
            intro: (doc) => {
                const introText = $(doc).find('.detail-box .desc').first().text().trim()
                    || $(doc).find('.m-desc').first().text().replace(/^简介[:：]?/, '').trim()
                    || $(doc).find('meta[property="og:description"]').attr('content')
                    || '';
                return introText.replace(/\s+/g, ' ').trim();
            },
            cover: (doc) => $(doc).find('.detail-box .imgbox img').attr('src')
                || $(doc).find('meta[property="og:image"]').attr('content')
                || '',
            chapter: '.row-section .section-box:last .section-list a',
            chapterTitle: 'h1.title',
            content: '#content',
            elementRemove: 'script,style,iframe,.section-opt,.readinline,.adsbox,.appguide',
            chapterPrev: '.section-opt a:contains("上一章")',
            chapterNext: '.section-opt a:contains("下一章")',
            getChapters: async (doc) => {
                const bookRootMatch = window.location.href.match(/^(https?:\/\/www\.2wxsi\.com\/book\/\d+\/)/);
                const bookRoot = bookRootMatch ? bookRootMatch[1] : window.location.href;
                const parseHtml = (html) => new DOMParser().parseFromString(html || '', 'text/html');
                const normalizeUrl = (href, base = bookRoot) => {
                    try {
                        return new URL(href, base).href;
                    } catch (error) {
                        return '';
                    }
                };
                const requestDoc = async (url) => {
                    try {
                        const res = await xhr.sync(url, null, {
                            cache: false,
                            headers: {
                                Referer: window.location.href,
                            },
                        });
                        if (res && res.responseText
                            && !/<title>\s*Just a moment/i.test(res.responseText)
                            && /section-list|pageselect/.test(res.responseText)) {
                            return parseHtml(res.responseText);
                        }
                    } catch (error) {
                        console.warn('[2wxsi] XHR tải mục lục lỗi:', url, error);
                    }
                    try {
                        const res = await fetch(url, { credentials: 'include' });
                        const html = await res.text();
                        if (html && !/<title>\s*Just a moment/i.test(html)) return parseHtml(html);
                    } catch (error) {
                        console.warn('[2wxsi] fetch tải mục lục lỗi:', url, error);
                    }
                    return parseHtml('');
                };
                const collectChapters = (pageDoc, pageUrl) => {
                    const $doc = $(pageDoc);
                    let section = $doc.find('.row-section .layout-tit').filter((i, el) => /正文/.test($(el).text())).next('.section-box').first();
                    if (!section.length) section = $doc.find('.row-section .section-box').last();
                    return section.find('.section-list a[href]').toArray().map((el) => {
                        const url = normalizeUrl($(el).attr('href'), pageUrl);
                        return {
                            title: $(el).text().replace(/\s+/g, ' ').trim(),
                            url,
                        };
                    }).filter((item) => item.url && /\/book\/\d+\/\d+\.html(?:[?#].*)?$/.test(item.url));
                };

                let tocDoc = doc;
                let tocUrl = window.location.href;
                if (!$(tocDoc).find('select[name="pageselect"]').length) {
                    tocUrl = bookRoot;
                    tocDoc = await requestDoc(bookRoot);
                }

                let pageUrls = $(tocDoc).find('select[name="pageselect"] option[value]').toArray()
                    .map((el) => normalizeUrl($(el).attr('value'), tocUrl))
                    .filter(Boolean);
                if (!pageUrls.length) pageUrls = [tocUrl];

                const chapters = [];
                const seenChapters = new Set();
                const seenPages = new Set();
                for (const pageUrl of pageUrls) {
                    if (seenPages.has(pageUrl)) continue;
                    seenPages.add(pageUrl);
                    const pageDoc = pageUrl === window.location.href || pageUrl === tocUrl ? tocDoc : await requestDoc(pageUrl);
                    for (const chapter of collectChapters(pageDoc, pageUrl)) {
                        if (seenChapters.has(chapter.url)) continue;
                        seenChapters.add(chapter.url);
                        chapters.push(chapter);
                    }
                }
                return chapters;
            },
            deal: async (chapter) => {
                const parseHtml = (html) => new DOMParser().parseFromString(html || '', 'text/html');
                const normalizeUrl = (href, base) => {
                    try {
                        return new URL(href, base).href;
                    } catch (error) {
                        return '';
                    }
                };
                const requestDoc = async (url) => {
                    try {
                        const res = await xhr.sync(url, null, {
                            cache: false,
                            headers: {
                                Referer: chapter.url,
                            },
                        });
                        if (res && res.responseText
                            && !/<title>\s*Just a moment/i.test(res.responseText)
                            && /id=["']content["']/.test(res.responseText)) {
                            return parseHtml(res.responseText);
                        }
                    } catch (error) {
                        console.warn('[2wxsi] XHR tải chương lỗi:', url, error);
                    }
                    try {
                        const res = await fetch(url, { credentials: 'include' });
                        const html = await res.text();
                        if (html && !/<title>\s*Just a moment/i.test(html)) return parseHtml(html);
                    } catch (error) {
                        console.warn('[2wxsi] fetch tải chương lỗi:', url, error);
                    }
                    return parseHtml('');
                };
                const visited = new Set();
                const contentParts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;

                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 10; i++) {
                    visited.add(pageUrl);
                    const pageDoc = await requestDoc(pageUrl);
                    const $doc = $(pageDoc);
                    if (!title) title = $doc.find('h1.title').first().text().replace(/\s+/g, ' ').trim();
                    const content = $doc.find('#content').first().clone();
                    content.find('script,style,iframe').remove();
                    let html = content.html() || '';
                    html = html
                        .replace(/^\s*(?:&nbsp;|\u3000|\s)*第[^<]{0,120}\(第\d+\/\d+页\)\s*(?:<br\s*\/?>\s*)*/i, '')
                        .replace(/（本章未完，请点击下一页继续阅读）/g, '')
                        .replace(/\s+$/g, '');
                    if (html.trim()) contentParts.push(html);
                    const nextPage = $doc.find('.section-opt a').filter((idx, el) => $(el).text().trim() === '下一页').first().attr('href');
                    pageUrl = nextPage ? normalizeUrl(nextPage, pageUrl) : '';
                }

                return {
                    title,
                    content: contentParts.join('<br />'),
                };
            },
            contentReplace: [
                [/^\s*第[^(\n]{0,120}\(第\d+\/\d+页\)\s*/gm, ''],
                [/（本章未完，请点击下一页继续阅读）/g, ''],
            ],
            thread: 1,
        },
        { // https://www.52shuku.vip/  và https://www.52shuku.net/
            siteName: '52书库',
            filter: () => {
                if (!/^www\.52shuku\.(vip|net)$/.test(window.location.host)) return 0;
                if ($('.list.clearfix').length) return 1;
                return $('.book_con, #nr1, article.article-content:has(> .pagination2)').length ? 2 : 0;
            },
            infoPage: () => {
                const breadcrumbs = $('.content-wrap .breadcrumbs, .breadcrumbs');
                return breadcrumbs.first().find('a:last').attr('href') || '';
            },
            intro: (doc) => {
                const ps = $(doc).find('article.article-content > p').filter((i, el) => {
                    return !el.hasAttribute('id') && !el.hasAttribute('class')
                        && !/^\s*(?:小说简介|所属专题|Tips)[：:]/i.test(el.textContent);
                });
                return ps.map((i, el) => $(el).text().trim()).get().join('\n\n');
            },
            title: (doc) => {
                return $(doc).find('.article-title, #nr_title').first().text()
                    .replace(/\(\d+\)$/, '').replace(/_[^_]+$/, '').trim();
            },
            writer: (doc) => {
                const heading = $(doc).find('.article-title, #nr_title').first().text().replace(/\(\d+\)$/, '');
                return (heading.match(/_([^_【]+)(?:【.*】)?$/) || [])[1]?.trim() || '';
            },
            chapter: '.list.clearfix > li > a',
            chapterTitle: (doc, res, request) => request?.raw?.title?.trim()
                || $(doc).find('#nr_title, .article-title').first().text().trim(),
            content: '#text.book_con, #nr1:not(ul), article.article-content:has(> .pagination2):not(:has(.list.clearfix))',
            contentCheck: '#text.book_con, #nr1:not(ul), article.article-content:has(> .pagination2):not(:has(.list.clearfix))',
            elementRemove: '.related_top, .article-header, .article-nav, script, style, iframe, .chapterNum, .pagination2 ~ hr, .pagination2 ~ p, .pagination2, #lineCorrect, hr + p, #go-top',
            chapterPrev: '.pagination2 a:contains("上一页")',
            chapterNext: '.pagination2 a:contains("下一页")',
            getChapters: async () => {
                let doc = document;
                if (!doc.querySelector('.list.clearfix > li > a')) {
                    const href = $('.breadcrumbs').first().find('a:last').attr('href');
                    if (!href) throw new Error('52书库: Không tìm thấy liên kết mục lục.');
                    doc = await Rule.helpers.requestDoc(new URL(href, location.href).href, { cache: false });
                }
                const seen = new Set();
                const chapters = Array.from(doc.querySelectorAll('.list.clearfix > li > a')).map((a) => ({
                    title: a.textContent.trim(),
                    url: new URL(a.getAttribute('href'), location.href).href,
                })).filter((chapter) => {
                    if (seen.has(chapter.url)) return false;
                    seen.add(chapter.url);
                    return true;
                });
                if (!chapters.length) throw new Error('52书库: Không tìm thấy danh sách chương. Hãy kiểm tra trang hoặc xác minh rồi thử lại.');
                return chapters;
            },
        },
        { // http://gj.zdic.net
            siteName: '汉典古籍',
            filter: () => (window.location.host === 'gj.zdic.net' ? ($('#ml_1').length ? 1 : 2) : 0),
            title: '#shuye>h1',
            intro: '#jj_2',
            chapter: '.mls>li>a',
            chapterTitle: '#snr1>h1',
            content: '#snr2',
            elementRemove: '.pagenav1',
            chapterPrev: 'a:contains("上一篇")',
            chapterNext: 'a:contains("下一篇")',
        },
        { // https://www.99csw.com
            siteName: '九九藏书网',
            url: /99csw.com\/book\/\d+\/(index\.htm)?$/,
            chapterUrl: /99csw.com\/book\/\d+\/\d+.htm/,
            title: '#book_info>h2',
            writer: 'h4:contains("作者")>a',
            intro: '.intro',
            cover: '#book_info>img',
            chapter: '#dir a',
            volume: '#dir>dt:nochild',
            iframe: async (win) => {
                while (win.content.showNext() !== false) {
                    await waitInMs(200);
                }
            },
            content: '#content>div:visible',
            // content: function (doc, res, request) {
            //   const content = [];
            //   const box = $('#content', doc).get(0);
            //   const star = 0; // ? 可能根本没用
            //   var e = CryptoJS.enc.Base64.parse($('meta[name="client"]', doc).attr('content')).toString(CryptoJS.enc.Utf8).split(/[A-Z]+%/);
            //   var j = 0;
            //   function r (a) {
            //     return a;
            //   }
            //   for (var i = 0; i < e.length; i++) {
            //     if (e[i] < 3) {
            //       content[e[i]] = r(box.childNodes[i + star]);
            //       j++;
            //     } else {
            //       content[e[i] - j] = r(box.childNodes[i + star]);
            //       j = j + 2;
            //     }
            //   }
            //   return content.map(i => i.outerHTML).join('<br>');
            // }
        },
        { // https://www.kanunu8.com/book2/11107/index.html
            siteName: '努努书坊',
            filter: () => (window.location.href.match(/kanunu8.com\/book2/) ? ($('.book').length ? 1 : 2) : 0),
            title: '.book>h1',
            writer: '.book>h2>a',
            intro: '.description>p',
            chapter: '.book>dl>dd>a',
            volume: '.book>dl>dt',
            content: '#Article>.text',
            elementRemove: 'table,a',
        },
        { // https://www.kanunu8.com
            siteName: '努努书坊',
            filter: () => (window.location.host === 'www.kanunu8.com' ? ($(['body>div:nth-child(1)>table:nth-child(10)>tbody>tr:nth-child(4)>td>table:nth-child(2)>tbody>tr>td>a', 'body>div>table>tbody>tr>td>table>tbody>tr>td>table:not(:has([class^="p"])) a'].join(',')).length ? 1 : 2) : 0),
            title: 'h1>strong>font,h2>b',
            writer: 'body > div:nth-child(1) > table:nth-child(10) > tbody > tr:nth-child(2) > td,body > div:nth-child(1) > table:nth-child(10) > tbody > tr > td:nth-child(2) > table:nth-child(2) > tbody > tr:nth-child(2) > td',
            intro: '[align="left"]>[class^="p"]',
            cover: 'img[height="160"]',
            chapter: ['body>div:nth-child(1)>table:nth-child(10)>tbody>tr:nth-child(4)>td>table:nth-child(2)>tbody>tr>td>a', 'body>div>table>tbody>tr>td>table>tbody>tr>td>table:not(:has([class^="p"])) a'].join(','),
            content: 'body > div:nth-child(1) > table:nth-child(5) > tbody > tr > td:nth-child(2) > p',
        },
        { // http://www.my2852.com
            siteName: '梦远书城',
            filter: () => (window.location.href.match(/my2852?.com/) ? ($('a:contains("回目录")').length ? 2 : 1) : 0),
            titleRegExp: /(.*?)[|_]/,
            title: '.book>h1',
            writer: 'b:contains("作者")',
            intro: '.zhj,body > div:nth-child(4) > table > tbody > tr > td.td6 > div > table > tbody > tr > td:nth-child(1) > div > table > tbody > tr:nth-child(1) > td',
            cover: 'img[alt="封面"]',
            chapter: () => $('a[href]').toArray().filter((i) => $(i).attr('href').match(/^\d+\.htm/)).map((i) => ({ url: $(i).attr('href'), title: $(i).text().trim() })),
            content: 'td:has(br)',
        },
        { // https://www.tianyabooks.com
            siteName: '天涯书库',
            url: /tianyabooks\.com\/.*?\/$/,
            chapterUrl: /tianyabooks\.com\/.*?\.html$/,
            title: '.book>h1',
            writer: 'h2>a[href^="/author/"]',
            intro: '.description>p',
            chapter: '.book>dl>dd>a',
            volume: '.book>dl>dt',
            chapterTitle: 'h1',
            content: '[align="center"]+p',
        },
        { // https://www.51xs.com/
            siteName: '我要小说网',
            url: '://www.51xs.com/.*?/index.html',
            chapterUrl: '://www.51xs.com/.*?/\\d+.htm',
            title: '[style="FONT-FAMILY: 宋体; FONT-SIZE:12pt"]',
            writer: '[href="../index.html"]',
            chapter: '[style="FONT-FAMILY: 宋体; FONT-SIZE:12pt"]+center a',
            volume: '[bgcolor="#D9DDE8"]',
            chapterTitle: '.tt2>center>b',
            content: '.tt2',
        },
        // 正版
        { // https://www.qidian.com https://www.hongxiu.com https://www.readnovel.com https://www.xs8.cn
            siteName: '起点中文网',
            filter: () => {
                const href = window.location.href;
                if (href.match(/(qidian.com|hongxiu.com|readnovel.com|xs8.cn)\/(info|book)\/\d+/)) return 1;
                if (href.match(/(qidian.com|hongxiu.com|readnovel.com|xs8.cn)\/chapter/)) return 2;
                return 0;
            },
            url: /(qidian.com|hongxiu.com|readnovel.com|xs8.cn)\/(info|book)\/\d+/,
            chapterUrl: /(qidian.com|hongxiu.com|readnovel.com|xs8.cn)\/chapter/,
            title: (doc) => $('#bookName, .book-info > h1 > em, h1#bookName', doc).first().text().trim(),
            writer: (doc) => $('.author, a.writer-name, .book-info .writer, .book-info > h1 > span', doc).first().text()
                .replace(/作\s+者[:：]?/, '')
                .replace(/\s+著$/, '')
                .trim(),
            intro: (doc) => {
                const normalizeCover = (rawCover = '') => {
                    if (!rawCover) return '';
                    return rawCover
                        .replace(/^\/\//, 'https://')
                        .replace(/\/\d+(?:\.\w+)?$/, '')
                        .replace(/-\d+(?:\.\w+)?$/, '');
                };
                const cover = normalizeCover($('#bookImg > img, .book-author img', doc).first().attr('src') || '');
                const attrText = $('.book-info p.book-attribute, .book-info-detail .tag, .book-information .flag', doc)
                    .toArray()
                    .map((el) => $(el).text().replace(/\s+/g, ' ').trim())
                    .filter(Boolean)
                    .join(' ');
                const introHtml = $('#book-intro-detail, .book-info-detail .book-intro, .intro-detail p#book-intro-detail', doc).first().html() || '';
                const introMain = introHtml
                    .replace(/&lt;/g, '<')
                    .replace(/&gt;/g, '>')
                    .replace(/&amp;/g, '&')
                    .replace(/<br\s*\/?>/gi, '\n')
                    .replace(/<[^>]+>/g, '')
                    .replace(/\n{2,}/g, '\n')
                    .trim();
                const tags = $('#all-label > a, .intro-honor-label p.all-label a, .book-info > .tag > a, .tag-wrap > .tags', doc)
                    .toArray()
                    .map((el) => $(el).text().trim())
                    .filter(Boolean);
                return [
                    attrText ? `属性：${attrText}` : '',
                    introMain ? `简介：${introMain}` : '',
                    tags.length ? `标签：${tags.join(', ')}` : '',
                    cover ? `Link cover: ${cover}` : ''
                ].filter(Boolean).join('\n\n');
            },
            cover: (doc) => ($('#bookImg > img, .book-author img', doc).first().attr('src') || '')
                .replace(/^\/\//, 'https://')
                .replace(/\/\d+(?:\.\w+)?$/, '')
                .replace(/-\d+(?:\.\w+)?$/, ''),
            chapter: 'ul.volume-chapters li > a',
            vipChapter: 'ul.volume-chapters li:has(em), #j-catalogWrap .volume h3:contains("VIP") ~ ul li a',
            chapterTitle: 'h1.title',
            content: 'main[data-type="cjk"], main',
            getChapters: async (doc) => {
                const href = window.location.href;
                const host = window.location.host;
                const isQidian = /(^|\.)qidian\.com$/i.test(host);
                const isChapterPage = /(qidian.com|hongxiu.com|readnovel.com|xs8.cn)\/chapter/.test(href);
                const absoluteUrl = (url) => Rule.helpers.absoluteUrl(url, href);
                const chapterIdOf = (url) => {
                    const match = String(url || '').match(/\/(\d+)\/?$/);
                    return match ? match[1] : null;
                };
                const textOf = (el) => (el && (el.textContent || '').replace(/\s+/g, ' ').trim()) || '';
                const markLink = (link, vip, order) => {
                    if (!link) return;
                    link.setAttribute('novel-downloader-chapter', vip ? 'vip' : '');
                    link.setAttribute('order', String(order));
                };
                const currentChapter = () => {
                    const title = textOf(doc.querySelector('h1.title')) || document.title || href;
                    const vip = Boolean(doc.querySelector('.vip-limit-wrap, .chapter-locked'));
                    return [{
                        title,
                        url: href,
                        vip,
                        isVIP: vip,
                        qidianNoVip: vip,
                        chapterId: chapterIdOf(href)
                    }];
                };

                if (isChapterPage && !doc.querySelector('.catalog-volume, #j-catalogWrap')) return currentChapter();

                if (!isQidian) {
                    const chapters = $('ul.volume-chapters li > a', doc).toArray().map((link, index) => {
                        const vip = $(link).closest('li').find('em, .chapter-locked').length > 0;
                        markLink(link, vip, index + 1);
                        return {
                            title: textOf(link),
                            url: absoluteUrl($(link).attr('href')),
                            vip,
                            isVIP: vip,
                            chapterId: chapterIdOf($(link).attr('href'))
                        };
                    }).filter((chapter) => chapter.url);
                    return chapters.length ? chapters : (isChapterPage ? currentChapter() : []);
                }

                if (doc === document && !doc.querySelector('.catalog-volume, #j-catalogWrap > .volume-wrap > .volume')) {
                    await Rule.helpers.sleep(1200);
                }

                let order = 0;
                const chapters = [];
                const parseSection = (section, options) => {
                    const volumeNode = section.querySelector(options.volumeSelector);
                    const headerNode = section.querySelector(options.headerSelector);
                    const sectionName = textOf(volumeNode)
                        .split('\n')
                        .slice(-1)[0]
                        .split('·')[0]
                        .trim();
                    const isVIP = /VIP/i.test(textOf(headerNode || volumeNode));
                    section.querySelectorAll(options.chapterSelector).forEach((item) => {
                        const link = item.querySelector('a');
                        if (!link) return;
                        order += 1;
                        const chapterUrl = absoluteUrl(link.getAttribute('href') || link.href);
                        const isPaid = isVIP
                            ? (options.paidSelector ? !item.querySelector(options.paidSelector) : !item.querySelector('.chapter-locked'))
                            : false;
                        markLink(link, isVIP, order);
                        chapters.push({
                            title: textOf(link),
                            url: chapterUrl,
                            volume: sectionName,
                            vip: isVIP,
                            isVIP,
                            isPaid,
                            qidianNoVip: isVIP,
                            chapterId: chapterIdOf(chapterUrl)
                        });
                    });
                };

                doc.querySelectorAll('.catalog-volume').forEach((section) => parseSection(section, {
                    volumeSelector: '.volume-name',
                    headerSelector: '.volume-header',
                    chapterSelector: 'ul.volume-chapters > li',
                    paidSelector: '.chapter-locked'
                }));
                if (!chapters.length) {
                    doc.querySelectorAll('#j-catalogWrap > .volume-wrap > .volume').forEach((section) => parseSection(section, {
                        volumeSelector: 'h3',
                        headerSelector: 'h3',
                        chapterSelector: 'ul.cf > li',
                        paidSelector: 'em.iconfont'
                    }));
                }
                return chapters.length ? chapters : (isChapterPage ? currentChapter() : []);
            },
            deal: async (chapter) => {
                const isVipChapter = Boolean(chapter.vip || chapter.isVIP || chapter.qidianNoVip);
                const html = chapter.url === window.location.href
                    ? document.documentElement.outerHTML
                    : await ndFetchText(chapter.url, {
                        headers: { Referer: window.location.href },
                        timeout: Config.timeout
                    });
                let frame = null;
                try {
                    let doc = chapter.url === window.location.href ? document : Rule.helpers.parseHtml(html);
                    if (isVipChapter && chapter.url !== window.location.href) {
                        const rendered = await ndCreateFrameDocument(html, chapter.url, 'main');
                        frame = rendered.frame;
                        doc = rendered.doc || doc;
                    }
                    if (isVipChapter && doc.querySelector('.vip-limit-wrap')) {
                        return { content: '', error: 'Qidian VIP cần tài khoản đã mua/được mở khóa trước khi OCR.' };
                    }
                    const title = $('h1.title', doc).first().text().trim() || chapter.title;
                    const content = doc.querySelector('main[data-type="cjk"], main, .read-content, #chapterContent');
                    if (!content) return { content: '', error: 'Không tìm thấy nội dung Qidian.' };

                    const wrapper = document.createElement('div');
                    if (isVipChapter) {
                        console.log(`[Qidian OCR] Bắt đầu decode VIP: ${title || chapter.url}`);
                        const decodedContent = await ndDecodeQidianContentByOCR(content);
                        if (!decodedContent || !(decodedContent.textContent || '').trim()) {
                            return { content: '', error: 'Qidian OCR không decode được nội dung VIP.' };
                        }
                        wrapper.appendChild(decodedContent);
                    } else {
                        wrapper.innerHTML = content.innerHTML;
                        wrapper.querySelectorAll('span.review, .review-count, script, style').forEach((el) => el.remove());
                        wrapper.querySelectorAll('p').forEach((p) => {
                            if (/^谷[\u4e00-\u9fa5]{0,1}$/.test((p.textContent || '').trim())) p.remove();
                        });
                    }

                    const authorSay = doc.querySelector('#r-authorSay div');
                    if (authorSay && (authorSay.textContent || '').trim()) {
                        const say = authorSay.cloneNode(true);
                        say.querySelectorAll('a.avatar, h4, script, style').forEach((el) => el.remove());
                        if ((say.textContent || '').trim()) {
                            say.className = 'authorSay';
                            wrapper.appendChild(document.createElement('hr'));
                            wrapper.appendChild(say);
                        }
                    }
                    return { title, content: wrapper.innerHTML };
                } finally {
                    if (frame) frame.remove();
                }
            },
            chapterPrev: (doc) => [$('a', doc).filter((i, el) => el.textContent.trim() === "上一章")],
            chapterNext: (doc) => [$('a', doc).filter((i, el) => el.textContent.trim() === "下一章")],
        },
        { // https://www.ciweimao.com
            siteName: '刺猬猫',
            url: /:\/\/(www.)?ciweimao.com\/(book|chapter-list)\/\d+/,
            chapterUrl: /:\/\/(www.)?ciweimao.com\/chapter\/\d+/,
            infoPage: () => `https://www.ciweimao.com/book/${window.location.href.match(/\d+/)[0]}`,
            title: 'h3',
            writer: '.book-info [href*="reader/"]',
            intro: '.book-intro-cnt>div:nth-child(1)',
            cover: '.cover>img',
            chapter: '.book-chapter-list a',
            vipChapter: '.book-chapter-list a:has(.icon-lock),.book-chapter-list a:has(.icon-unlock)',
            volume: '.book-chapter-box>.sub-tit',
            chapterTitle: 'h3.chapter',
            deal: async (chapter) => {
                if (!unsafeWindow.CryptoJS) {
                    const result = await Promise.all([
                        '/resources/js/enjs.min.js',
                        '/resources/js/myEncrytExtend-min.js',
                        '/resources/js/jquery-plugins/jquery.base64.min.js',
                    ].map((i) => `https://www.ciweimao.com${i}`).map((i) => xhr.sync(i, null, { cache: true })));
                    for (const res of result) unsafeWindow.eval(res.responseText);
                }

                const chapterId = chapter.url.split('/').slice(-1)[0];
                const res1 = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        method: 'POST',
                        url: `${window.location.origin}/chapter/ajax_get_session_code`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        data: `chapter_id=${chapterId}`,
                        responseType: 'json',
                        onload(res) {
                            resolve(res);
                        },
                    }, null, 0, true);
                });
                const accessKey = res1.response.chapter_access_key;

                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        method: 'POST',
                        url: `${window.location.origin}/chapter/get_book_chapter_detail_info`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        data: `chapter_id=${chapterId}&chapter_access_key=${accessKey}`,
                        // responseType: 'json',
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                const content = unsafeWindow.$.myDecrypt({
                                    content: json.chapter_content,
                                    keys: json.encryt_keys,
                                    accessKey,
                                });
                                resolve(content);
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
            elementRemove: 'span',
            chapterPrev: '#J_BtnPagePrev',
            chapterNext: '#J_BtnPageNext',
            thread: 1,
            vip: {
                deal: null,
                iframe: async (win) => {
                    win.getDataUrl = async (img) => {
                        const canvas = document.createElement('canvas');
                        const ctx = canvas.getContext('2d');

                        canvas.width = img.width;
                        canvas.height = img.height;

                        ctx.drawImage(img, 0, 0);
                        const url = canvas.toDataURL('image/jpeg', 0.5);
                        img.src = url;
                        // return new Promise((resolve, reject) => {
                        //   canvas.toBlob(function (blob) {
                        //     const url = URL.createObjectURL(blob);
                        //     img.src = url;
                        //     resolve();
                        //   });
                        // });
                    };
                    await waitFor(() => $('#J_BookImage', win.document).css('background-image').match(/^url\("?(.*?)"?\)/));
                    let src = $('#J_BookImage', win.document).css('background-image').match(/^url\("?(.*?)"?\)/)[1];
                    await new Promise((resolve, reject) => {
                        $('#realBookImage', win.document).one('load', async () => {
                            src = await win.getDataUrl($('#realBookImage', win.document).get(0));
                            window.history.back();
                            resolve();
                        }).attr('src', src);
                    });
                },
                content: '#J_BookImage',
                elementRemove: 'i',
            },
        },
        { // https://www.shubl.com/
            siteName: '书耽',
            url: '://www.shubl.com/book/book_detail/\\d+',
            chapterUrl: '://www.shubl.com/chapter/book_chapter_detail/\\d+',
            title: '.book-title>span',
            writer: '.right>.box>.user-info .username',
            intro: '.book-brief',
            cover: '.book-img',
            chapter: '#chapter_list .chapter_item>a',
            vipChapter: '#chapter_list .chapter_item:has(.lock)>a',
            chapterTitle: '.article-title',
            _fetch: (url, options = {}) => {
                const fetchImpl = (typeof unsafeWindow !== 'undefined' && typeof unsafeWindow.fetch === 'function')
                    ? unsafeWindow.fetch.bind(unsafeWindow)
                    : window.fetch.bind(window);
                return fetchImpl(url, {
                    credentials: 'include',
                    cache: 'no-store',
                    ...options,
                });
            },
            _ensureDecrypt: async () => {
                if (unsafeWindow.$ && typeof unsafeWindow.$.myDecrypt === 'function') return;
                const rule = Rule.special.find((i) => i.siteName === '书耽');
                const scripts = [
                    '/resources/js/enjs.min.js',
                    '/resources/js/plugins/jquery.base64.min.js',
                    '/resources/js/myEncrytExtend-min.js',
                ];
                for (const path of scripts) {
                    const res = await rule._fetch(`https://www.shubl.com${path}`);
                    if (!res.ok) throw new Error(`Không tải được script giải mã Shubl: ${path}`);
                    unsafeWindow.eval(await res.text());
                }
                if (!(unsafeWindow.$ && typeof unsafeWindow.$.myDecrypt === 'function')) {
                    throw new Error('Không khởi tạo được hàm giải mã Shubl.');
                }
            },
            deal: async (chapter) => {
                const rule = Rule.special.find((i) => i.siteName === '书耽');
                await rule._ensureDecrypt();
                const chapterUrl = new URL(chapter.url, window.location.href).href;
                const chapterId = (chapterUrl.match(/\/(\d+)(?:[?#].*)?$/) || [])[1];
                if (!chapterId) throw new Error(`Không lấy được ID chương Shubl: ${chapterUrl}`);

                const fetchJson = async (url, options = {}) => {
                    const { headers = {}, ...restOptions } = options;
                    const res = await rule._fetch(url, {
                        referrer: chapterUrl,
                        ...restOptions,
                        headers: {
                            'X-Requested-With': 'XMLHttpRequest',
                            ...headers,
                        },
                    });
                    const text = await res.text();
                    try {
                        return JSON.parse(text);
                    } catch (error) {
                        throw new Error(`Shubl trả JSON không hợp lệ (${res.status}): ${text.slice(0, 120)}`);
                    }
                };

                const session = await fetchJson(`https://www.shubl.com/chapter/ajax_get_session_code?chapter_id=${chapterId}`);
                const accessKey = session && session.chapter_access_key;
                if (session.code !== 100000 || !accessKey) {
                    throw new Error(session.tip || `Không lấy được access key Shubl cho chương ${chapterId}`);
                }

                const params = new URLSearchParams({
                    chapter_id: chapterId,
                    chapter_access_key: accessKey,
                });
                const json = await fetchJson(`https://www.shubl.com/chapter/get_book_chapter_detail_info?${params.toString()}`);
                if (json.code !== 100000 || !json.chapter_content) {
                    throw new Error(json.tip || `Shubl không trả nội dung cho chương ${chapterId}`);
                }

                return unsafeWindow.$.myDecrypt({
                    content: json.chapter_content,
                    keys: json.encryt_keys,
                    accessKey,
                });
            },
            elementRemove: 'span',
            chapterPrev: '#J_BtnPagePrev',
            chapterNext: '#J_BtnPageNext',
            thread: 1,
        },
        { // http://chuangshi.qq.com http://yunqi.qq.com
            siteName: '创世中文网',
            url: /(chuangshi|yunqi).qq.com\/bk\/.*?-l.html/,
            chapterUrl: /(chuangshi|yunqi).qq.com\/bk\/.*?-r-\d+.html/,
            infoPage: '.title>a,.bookNav>a:nth-child(4)',
            title: '.title>a>b',
            writer: '.au_name a',
            intro: '.info',
            cover: '.bookcover>img',
            chapter: 'div.list>ul>li>a',
            vipChapter: 'div.list:has(span.f900)>ul>li>a',
            volume: '.juan_height',
            deal: async (chapter) => {
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `${window.location.origin}/index.php/Bookreader/${$('.title a:eq(0)').attr('href').match(/\/(\d+).html/)[1]}/${chapter.url.match(/-(\d+).html/)[1]}`,
                        method: 'POST',
                        data: 'lang=zhs',
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                let content = json.Content;
                                const base = 30;
                                const arrStr = [];
                                const arrText = content.split('\\');
                                for (let i = 1, len = arrText.length; i < len; i++) {
                                    arrStr.push(String.fromCharCode(parseInt(arrText[i], base)));
                                }
                                let html = arrStr.join('');
                                if ($('<div>').html(html).text().match(/url\((https?:\/\/yuewen-skythunder-\d+.*?\.ttf)\)/)) {
                                    if (!fontLib) fontLib = JSON.parse(GM_getResourceText('fontLib')).reverse();
                                    const font = $('<div>').html(html).text().match(/url\((https?:\/\/yuewen-skythunder-\d+.*?\.ttf)\)/)[1];

                                    opentype.load(font, (err, font) => {
                                        if (err) resolve('');
                                        const obj = {};
                                        const undefinedFont = [];
                                        for (const i in font.glyphs.glyphs) {
                                            const data = font.glyphs.glyphs[i].path.toPathData();

                                            const key = fontLib.find((i) => i.path === data);
                                            if (key) obj[font.glyphs.glyphs[i].unicode] = key.unicode;
                                            if (!key) undefinedFont.push(data);
                                        }
                                        if (undefinedFont.length) console.error('未确定字符', undefinedFont);
                                        html = html.replace(/&#(\d+);/g, (matched, m1) => (m1 in obj ? obj[m1] : matched));
                                        content = $('.bookreadercontent', html).html();
                                        resolve(content);
                                    });
                                } else {
                                    content = $('.bookreadercontent', html).html();
                                    resolve(content);
                                }
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // http://dushu.qq.com 待测试:http://book.qq.com
            siteName: 'QQ阅读',
            url: /(book|dushu).qq.com\/intro.html\?bid=\d+/,
            chapterUrl: /(book|dushu).qq.com\/read.html\?bid=\d+&cid=\d+/,
            title: 'h3>a',
            writer: '.w_au>a',
            intro: '.book_intro',
            cover: '.bookBox>a>img',
            chapter: '#chapterList>div>ol>li>a',
            vipChapter: '#chapterList>div>ol>li:not(:has(span.free))>a',
            deal: async (chapter) => {
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `${window.location.origin}/read/${unsafeWindow.bid}/${chapter.url.match(/cid=(\d+)/)[1]}`,
                        method: 'POST',
                        data: 'lang=zhs',
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                let content = json.Content;
                                content = $('.bookreadercontent', content).html();
                                resolve(content);
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // https://www.webnovel.com
            siteName: '起点国际',
            url: /webnovel.com\/book\/\d+(#contents)?$/,
            chapterUrl: /webnovel.com\/book\/\d+\/\d+/,
            title: 'h2',
            writer: 'address span',
            intro: '#about .g_txt_over',
            cover: '.det-info .g_thumb',
            chapter: '.content-list a',
            volume: '.volume-item>h4',
            content: '.cha-words',
            elementRemove: 'pirate',
        },
        { // https://book.tianya.cn/
            siteName: '天涯文学',
            url: /book.tianya.cn\/html2\/dir.aspx\?bookid=\d+/,
            chapterUrl: /book.tianya.cn\/chapter-\d+-\d+/,
            infoPage: () => `https://book.tianya.cn/book/${window.location.href.split('/').slice(-1)[0].match(/\d+/)[0]}.aspx`,
            title: '.book-name>a',
            writer: '.bd>p>span',
            intro: '#brief_intro',
            cover: '.lft-pic>a>img',
            chapter: 'ul.dit-list>li>a',
            vipChapter: 'ul.dit-list>li:not(:has(.free))>a',
            deal: async (chapter) => {
                const result = await new Promise((resolve, reject) => {
                    const urlArr = chapter.url.split('-');
                    xhr.add({
                        chapter,
                        url: 'https://app3g.tianya.cn/webservice/web/read_chapter.jsp',
                        method: 'POST',
                        data: `bookid=${urlArr[1]}&chapterid=${urlArr[2]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: 'https://app3g.tianya.cn/webservice/web/proxy.html',
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                const title = json.data.curChapterName;
                                const content = json.data.chapterContent;
                                resolve({ title, content });
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return result;
            },
        },
        { // http://www.3gsc.com.cn
            siteName: '3G书城',
            url: /3gsc\.com\.cn\/bookreader\/\d+/,
            chapterUrl: /3gsc.com.cn\/bookcon\//,
            infoPage: '[href^="/book/"]',
            title: 'h1.RecArticle',
            writer: '.author',
            intro: '.RecReview',
            cover: '.RecBook img[onerror]',
            chapter: '.menu-area>p>a',
            vipChapter: '.menu-area>p>a:has(span.vip)',
            volume: '.menu-area>h2',
            chapterTitle: 'h1',
            content: '.menu-area',
        },
        { // http://book.zongheng.com/ http://huayu.zongheng.com/
            siteName: '纵横',
            url: /(book|huayu).zongheng.com\/showchapter\/\d+.html/,
            chapterUrl: /(book|huayu).zongheng.com\/chapter\/\d+\/\d+.html/,
            infoPage: '[class$="crumb"]>a:nth-child(3)',
            title: '.book-name',
            writer: '.au-name',
            intro: '.book-dec>p',
            cover: '.book-img>img',
            chapter: '.chapter-list a',
            vipChapter: '.chapter-list .vip>a',
            volume: () => $('.volume').toArray().map((i) => i.childNodes[6]),
            chapterTitle: '.title_txtbox',
            content: '.content',
        },
        { // https://www.17k.com/
            siteName: '17K',
            url: /www.17k.com\/list\/\d+.html/,
            chapterUrl: /www.17k.com\/chapter\/\d+\/\d+.html/,
            infoPage: '.infoPath a:nth-child(4)',
            title: '.Info>h1',
            writer: '.AuthorInfo .name',
            intro: '.intro>a',
            cover: '.cover img',
            chapter: 'dl.Volume>dd>a',
            vipChapter: 'dl.Volume>dd>a:has(.vip)',
            volume: '.Volume>dt>.tit',
            chapterTitle: 'h1',
            content: '.p',
            elementRemove: '.copy,.qrcode',
        },
        { // https://www.8kana.com/
            siteName: '不可能的世界',
            url: /www.8kana.com\/book\/\d+(.html)?/,
            chapterUrl: /www.8kana.com\/read\/\d+.html/,
            title: 'h2.left',
            writer: '.authorName',
            intro: '.bookIntroduction',
            cover: '.bookContainImgBox img',
            chapter: '#informList li.nolooking>a',
            vipChapter: '#informList li.nolooking>a:has(.chapter_con_VIP)',
            volume: '[flag="volumes"] span',
            chapterTitle: 'h2',
            content: '.myContent',
            elementRemove: '[id="-2"]',
        },
        { // https://www.heiyan.com https://www.ruochu.com
            siteName: '黑岩',
            url: /www.(heiyan|ruochu).com\/chapter\//,
            chapterUrl: /www.(heiyan|ruochu).com\/book\/\d+\/\d+/,
            infoPage: '.pic [href*="/book/"],.breadcrumb>a:nth-child(5)',
            title: 'h1[style]',
            writer: '.name>strong',
            intro: '.summary>.note',
            cover: '.book-cover',
            chapter: 'div.bd>ul>li>a',
            vipChapter: 'div.bd>ul>li>a.isvip',
            volume: '.chapter-list>.hd>h2',
            deal: async (chapter) => {
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `http://${window.location.host.replace('www.', 'a.')}/ajax/chapter/content/${chapter.url.replace(/.*\//, '')}`,
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                const { title } = json.chapter;
                                const content = json.chapter.htmlContent;
                                resolve({ title, content });
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // https://b.faloo.com
            siteName: '飞卢',
            url: /b.faloo.com\/\d+.html/,
            chapterUrl: /b.faloo.com\/\d+_\d+.html/,
            title: '#novelName',
            writer: '#novelName+a',
            intro: '.T-L-T-C-Box1',
            cover: '.imgcss',
            chapter: '#mulu .DivTable .DivTd>a',
            vipChapter: '#mulu .DivVip~.DivTable .DivTd>a',
            volume: '.C-Fo-Z-ML-TitleBox>h3',
            chapterTitle: '.c_l_title',
            content: '.noveContent',
            elementRemove: 'p:has(a,b,font)',
            vip: {
                content: (doc, res, request) => {
                    const doc1 = new window.DOMParser().parseFromString(res.responseText, 'text/html');
                    const func = $('script:contains("image_do3")', doc1).text();
                    /* eslint-disable camelcase */
                    if (!unsafeWindow.image_do3) {
                        unsafeWindow.image_do3 = function (num, o, id, n, en, t, k, u, time, fontsize, fontcolor, chaptertype, font_family_type) {
                            const type = 1;
                            let domain = '//read.faloo.com/';
                            if (chaptertype === 0) { domain = '//read6.faloo.com/'; }
                            if (type === 2) { domain = '//read2.faloo.com/'; }
                            if (typeof (font_family_type) === 'undefined' || font_family_type == null) {
                                font_family_type = 0;
                            }
                            let url = `${domain}Page4VipImage.aspx?num=${num}&o=${o}&id=${id}&n=${n}&ct=${chaptertype}&en=${en}&t=${t}&font_size=${fontsize}&font_color=${fontcolor}&FontFamilyType=${font_family_type}&u=${u}&time=${time}&k=${k}`;
                            url = encodeURI(url);
                            return url;
                        };
                    }
                    /* eslint-enable camelcase */
                    const image = window.eval(`window.${func}`); // eslint-disable-line no-eval
                    const elem = $('.noveContent', doc1);
                    elem.find('.con_img').replaceWith(`<img src="${image}">`);
                    return elem.html();
                },
            },
        },

        {
            siteName: '爱丽丝书屋',
            url: '://www.alicesw.com/(?:novel/\\d+|other/chapters/id/\\d+)\\.html',
            chapterUrl: '://www.alicesw.com/book/\\d+/[a-z0-9]+\\.html',
            infoPage: (doc = document) => {
                if (/\/novel\/\d+\.html/.test(location.pathname)) return location.href;
                const link = doc.querySelector('.bread-crumbs a[href^="/novel/"], .infos a[href^="/novel/"], .text-info a[href^="/novel/"], .book-wrap a[href^="/novel/"]');
                return link ? Rule.helpers.absoluteUrl(link.getAttribute('href'), location.href) : '';
            },
            title: '.novel_title, h1',
            writer: (doc = document) => (doc.querySelector('.novel_info p:first-child a') || doc.querySelector('.infos span:first-child a'))?.textContent.trim() || '',
            intro: '.jianjie p:first',
            cover: (doc = document) => {
                const img = doc.querySelector('.pic img');
                const src = img ? (img.getAttribute('data-src') || img.getAttribute('src') || img.src || '') : '';
                return src ? Rule.helpers.absoluteUrl(src, location.href) : '';
            },
            getChapterDoc: async (doc = document) => {
                if (doc.querySelector('.mulu_list a')) {
                    doc.__ndBaseUrl = doc.__ndBaseUrl || location.href;
                    return doc;
                }
                const rule = Rule.special.find(item => item.siteName === '爱丽丝书屋');
                let infoDoc = doc;
                let infoUrl = location.href;
                if (!infoDoc.querySelector('.book_newchap')) {
                    infoUrl = rule.infoPage(doc) || location.href;
                    if (infoUrl) {
                        infoDoc = await Rule.helpers.requestDoc(infoUrl);
                        infoDoc.__ndBaseUrl = infoUrl;
                    }
                }
                const link = infoDoc.querySelector('.book_newchap .tit a[href*="/other/chapters/id/"], a[href*="/other/chapters/id/"]');
                if (!link) return doc;
                const chapterListUrl = Rule.helpers.absoluteUrl(link.getAttribute('href'), infoDoc.__ndBaseUrl || infoUrl || location.href);
                const chapterDoc = await Rule.helpers.requestDoc(chapterListUrl);
                chapterDoc.__ndBaseUrl = chapterListUrl;
                return chapterDoc;
            },
            getChapters: async (doc = document) => {
                const rule = Rule.special.find(item => item.siteName === '爱丽丝书屋');
                const chapterDoc = await rule.getChapterDoc(doc);
                const baseUrl = chapterDoc.__ndBaseUrl || location.href;
                return Array.from(chapterDoc.querySelectorAll('.mulu_list a[href]')).map((a) => ({
                    title: a.textContent.trim().replace(/\s+/g, ' '),
                    url: Rule.helpers.absoluteUrl(a.getAttribute('href'), baseUrl)
                })).filter(chapter => chapter.title && chapter.url);
            },
            isVerifyDoc: (doc = document) => {
                const title = (doc.querySelector('title')?.textContent || '').trim();
                return title.includes('访问验证') || !!doc.querySelector('form[action*="/home/chapter/check_code"] input[name="code"]');
            },
            getAccessBlockMessage: (doc = document) => {
                const title = (doc.querySelector('title')?.textContent || '').trim();
                const scripts = Array.from(doc.querySelectorAll('script')).map(script => script.textContent || '').join('\n');
                const msgMatch = scripts.match(/\bmsg\s*=\s*("(?:(?:\\.)|[^"\\])*"|'(?:(?:\\.)|[^'\\])*')/);
                let message = '';
                if (msgMatch) {
                    try {
                        message = JSON.parse(msgMatch[1]);
                    } catch (error) {
                        message = msgMatch[1].slice(1, -1).replace(/\\(["'\\])/g, '$1');
                    }
                }
                if (!message) {
                    message = (doc.body && doc.body.textContent || '').replace(/\s+/g, ' ').trim();
                }
                if (title.includes('提示信息') && /访问异常|请稍后再试|后再试|访问过于频繁|禁止访问|验证/.test(message)) {
                    return message || 'AliceSW đang chặn truy cập.';
                }
                return '';
            },
            raiseAccessBlock: async (doc, chapterUrl) => {
                const rule = Rule.special.find(item => item.siteName === '爱丽丝书屋');
                const message = rule.getAccessBlockMessage(doc) || 'AliceSW đang chặn truy cập, cần thử lại sau.';
                await showNovelDownloaderNotice({
                    title: 'AliceSW đang chặn tải',
                    message: `${message}\n\nScript đã dừng ở chương hiện tại để tránh ghi lỗi hàng loạt. Khi hết thời gian chặn, mở lại UI và dùng dữ liệu tải dở để tiếp tục.`
                });
                const error = new Error(message);
                error.ndVerificationCancelled = true;
                error.url = chapterUrl;
                throw error;
            },
            submitVerifyCode: async (verifyDoc, chapterUrl, attempt = 0) => {
                const form = verifyDoc.querySelector('form[action*="/home/chapter/check_code"]');
                if (!form) throw new Error('AliceSW yêu cầu xác minh nhưng không tìm thấy form nhập mã.');
                const actionUrl = Rule.helpers.absoluteUrl(form.getAttribute('action') || '/home/chapter/check_code.html', chapterUrl);
                const image = form.querySelector('img[src*="/home/chapter/verify"], img[src*="verify"]') || verifyDoc.querySelector('img[src*="/home/chapter/verify"], img[src*="verify"]');
                const imageUrl = image ? Rule.helpers.absoluteUrl(image.getAttribute('src') || image.src || '', chapterUrl) : '';
                const code = await requestNovelDownloaderVerificationCode({
                    title: 'AliceSW yêu cầu mã xác minh',
                    message: attempt
                        ? 'Mã vừa nhập chưa qua được xác minh. Nhập lại mã mới để tiếp tục tải chương hiện tại.'
                        : 'Web đang chặn đọc/tải nhanh. Nhập mã trong ảnh để script tiếp tục từ chương hiện tại.',
                    imageUrl
                });
                const params = new URLSearchParams();
                Array.from(form.querySelectorAll('input[name]')).forEach((input) => {
                    if (input.name && input.name !== 'code') params.set(input.name, input.value || '');
                });
                params.set('code', code);
                const res = await fetch(actionUrl, {
                    method: 'POST',
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
                    },
                    body: params.toString()
                });
                const html = await res.text();
                const doc = Rule.helpers.parseHtml(html);
                doc.__ndBaseUrl = res.url || chapterUrl;
                return doc;
            },
            getVerifiedChapterDoc: async (chapterUrl) => {
                const rule = Rule.special.find(item => item.siteName === '爱丽丝书屋');
                let html = await Rule.helpers.requestText(chapterUrl, { cache: false });
                let doc = Rule.helpers.parseHtml(html);
                doc.__ndBaseUrl = chapterUrl;
                if (rule.getAccessBlockMessage(doc)) await rule.raiseAccessBlock(doc, chapterUrl);
                for (let attempt = 0; attempt < 5 && rule.isVerifyDoc(doc); attempt++) {
                    console.warn('[AliceSW] Trang yêu cầu mã xác minh, tạm dừng tải để user nhập mã.', { chapterUrl, attempt: attempt + 1 });
                    doc = await rule.submitVerifyCode(doc, chapterUrl, attempt);
                    if (rule.getAccessBlockMessage(doc)) await rule.raiseAccessBlock(doc, chapterUrl);
                    if (!rule.isVerifyDoc(doc)) return doc;
                }
                if (rule.isVerifyDoc(doc)) {
                    const error = new Error('AliceSW vẫn yêu cầu mã xác minh sau nhiều lần nhập mã.');
                    error.ndVerificationCancelled = true;
                    throw error;
                }
                return doc;
            },
            deal: async (chapter) => {
                const rule = Rule.special.find(item => item.siteName === '爱丽丝书屋');
                const doc = await rule.getVerifiedChapterDoc(chapter.url);
                if (rule.isVerifyDoc(doc)) throw new Error('AliceSW yêu cầu mã xác minh trước khi tải chương.');
                if (rule.getAccessBlockMessage(doc)) await rule.raiseAccessBlock(doc, chapter.url);
                const title = $(rule.chapterTitle, doc).first().text().trim() || chapter.title || '';
                const contentNode = $(rule.content, doc).first().clone();
                if (!contentNode.length) {
                    if (rule.getAccessBlockMessage(doc)) await rule.raiseAccessBlock(doc, chapter.url);
                    throw new Error('AliceSW không tìm thấy nội dung chương.');
                }
                contentNode.find(`${rule.elementRemove},script,style,iframe`).remove();
                const content = (contentNode.html() || '').trim();
                if (!content) {
                    if (rule.getAccessBlockMessage(doc)) await rule.raiseAccessBlock(doc, chapter.url);
                    throw new Error('AliceSW nội dung chương rỗng.');
                }
                return { title, content };
            },
            chapterTitle: '.j_chapterName',
            content: '.j_readContent',
            elementRemove: 'script,style,.la-ball-pulse,.chapter-control,.read-login,.quick-nav,.left-bar-list,.right-bar-list,.panel-wrap,.float-wrap,.book-wrap',
            chapterPrev: '#j_chapterPrev',
            chapterNext: '#j_chapterNext'
        },

        {
            siteName: 'ixdzs',
            filter: () => {
                if (/(ixdzs8\.com|ixdzs\.tw)\/read\/\d+\/$/.test(window.location.href)) {
                    const btn = document.querySelector('li.catalog-all');
                    if (btn) {
                        btn.click();
                        console.log('[ND5] catalog-all clicked');
                    } else {
                        console.log('[ND5] catalog-all not found');
                    }
                    return 1; // trang mục lục
                }
                if (/(ixdzs8\.com|ixdzs\.tw)\/read\/\d+\/\w+\.html$/.test(window.location.href)) return 2;
                return 0;
            },
            cover: 'div.novel div.n-img img',
            title: 'div.novel div.n-text h1',
            writer: 'div.novel div.n-text a.bauthor',
            intro: 'p#intro',
            chapter: 'div.clist ul.u-chapter a',
            chapterTitle: 'article.page-content h3',
            content: 'article.page-content section',
            chapterNext: '.chapter-act a:contains("上一章")',
            chapterNext: '.chapter-act a:contains("下一章")'
        },

        {
            siteName: '小說之家 (xszj.org)',
            url: /xszj\.org\/b\/\d+/,
            chapterUrl: /xszj\.org\/b\/\d+\/c\/\d+/,
            infoPage: '.con_top > a[href^="/b/"]',
            title: '#info > h1',
            writer: '#info > p:contains("作者") > a',
            intro: '#intro',
            cover: '#fmimg > img',
            // chapterTitle: 'h1.bookname',
            getChapters: async (doc) => {
                function getBookId(url) {
                    const u = new URL(url);
                    const parts = u.pathname.split('/').filter(Boolean);
                    // parts = ["b", "257859", "c", "779783"]  hoặc ["b", "257859"] …
                    if (parts[0] === 'b' && parts.length >= 2) {
                        return parts[1];
                    }
                    return null;
                }
                async function getHTML(url) {
                    const res = await fetch(url);
                    const text = await res.text();
                    return new DOMParser().parseFromString(text, "text/html");
                }

                const bookId = getBookId(window.location.href);
                let pathname = `/b/${bookId}/cs/1`;
                const allChapters = [];
                let currentPage = 1;


                while (true) {
                    let url = window.location.origin + pathname;
                    let pageDoc;
                    try {
                        console.log(`Đang tải trang mục lục, trang số ${currentPage}...`);
                        pageDoc = await getHTML(url);
                    } catch (err) {
                        alert(`Lỗi khi tải trang mục lục: ${err.message}`);
                        break;
                    }

                    let chapterLinks = $(pageDoc).find("#list #content_1 a[href]");
                    if (chapterLinks.length === 0 && allChapters.length > 0) {
                        console.log("Không tìm thấy chương nào trên trang này, kết thúc.");
                        break;
                    }

                    chapterLinks.each((_, el) => {
                        allChapters.push({
                            title: $(el).find("dd").text().trim(),
                            url: new URL($(el).attr('href'), window.location.origin).href,
                        });
                    });

                    let $select = $(pageDoc).find("#indexselect");
                    if ($select.length === 0) {
                        console.log("Không tìm thấy trang tiếp theo! Kết thúc!");
                        break;
                    }

                    let $opts = $select.find("option");
                    if ($opts.length === 0) {
                        console.log("Không có option nào trong select! Kết thúc!");
                        break;
                    }

                    let idx = $opts.toArray().findIndex(o => o.selected);
                    if (idx === -1) idx = 0;

                    if (idx < $opts.length - 1) {
                        pathname = $opts.eq(idx + 1).val();
                    } else {
                        console.log("Hoàn tất lấy mục lục!");
                        break;
                    }
                    currentPage++;
                    if (Config.delayBetweenChapters > 0) {
                        console.log(`%cĐang chờ ${Config.delayBetweenChapters / 1000} giây... trước khi tiếp tục.`, "color: orange");
                        await sleep(Config.delayBetweenChapters);
                    }
                }

                const container = document.createElement("div");
                container.id = "wikidich-chapter-container";
                container.style = "padding: 16px; border: 1px solid #ccc; background: #fff; max-width: 800px; margin: 20px auto; box-shadow: 0 2px 4px rgba(0,0,0,0.1);";
                container.innerHTML = `<h2 style="text-align:center; color: #1a73e8;">📖 Danh sách chương (${allChapters.length} chương - tải từ API)</h2>`;

                allChapters.forEach((chap, index) => {
                    const link = document.createElement("a");
                    link.href = chap.url;
                    link.innerText = chap.title;
                    link.setAttribute("novel-downloader-chapter", "");
                    link.setAttribute("order", index + 1);
                    link.style = "display: block; padding: 8px 12px; margin: 5px 0; border-left: 4px solid #2196F3; text-decoration: none; color: #333; background-color: #f9f9f9; border-radius: 4px;";
                    container.appendChild(link);
                });

                document.body.prepend(container);
                container.scrollIntoView({ behavior: 'smooth', block: 'start' });

                setTimeout(() => {
                    $('a[order]').each((_, a) => {
                        if (!container.contains(a)) {
                            a.removeAttribute('order');
                            a.removeAttribute('novel-downloader-chapter');
                        }
                    });
                }, 500);

                return allChapters;
            },
            //content: '[class="chapter-content px-3 pb-5"] > .content',
            deal: async (chapter) => {
                const delayMs =
                    typeof Config !== 'undefined' && Number(Config.delayBetweenChapters) > 0
                        ? Number(Config.delayBetweenChapters)
                        : 500;

                async function getHTML(url) {
                    const res = await fetch(url);
                    const text = await res.text();
                    return new DOMParser().parseFromString(text, 'text/html');
                }

                console.log('[xszj.org] start deal:', chapter && (chapter.title || chapter.url));

                let combinedText = '';
                let cur = chapter.url;
                let pagesFetched = 0;

                // đảm bảo url tuyệt đối
                try {
                    cur = new URL(cur, window.location.origin).href;
                } catch (e) {
                    console.warn('[xszj.org] URL base error, dùng nguyên chapter.url:', e);
                }

                while (true) {
                    console.log('[xszj.org] fetch page:', cur);
                    let doc;
                    try {
                        doc = await getHTML(cur);
                    } catch (err) {
                        console.error('[xszj.org] fetch error:', err);
                        break;
                    }

                    // ======== LẤY NỘI DUNG CHÍNH ========
                    let contentRoot = doc.querySelector('#booktxt') || doc.querySelector('#content');

                    let pageText = '';

                    if (contentRoot) {
                        const ps = contentRoot.querySelectorAll('p');

                        if (ps.length > 0) {
                            pageText = Array.from(ps)
                                .map(p =>
                                    p.textContent
                                        .replace(/\s+/g, ' ')
                                        .trim()
                                )
                                .filter(Boolean)
                                .join('\n'); // mỗi <p> 1 dòng
                        } else {
                            // fallback: lấy luôn text trong contentRoot
                            pageText = contentRoot.textContent
                                .replace(/\s+/g, ' ')
                                .trim();
                        }

                        // chuẩn hóa xuống dòng chỉ dùng \n
                        pageText = pageText.replace(/\r\n/g, '\n');
                    }

                    if (pageText) {
                        combinedText += (combinedText ? '\n' : '') + pageText;
                    }

                    const nav = doc.querySelector('.bottem1');
                    let nextHref = null;

                    if (nav) {
                        const links = Array.from(nav.querySelectorAll('a'));

                        // ưu tiên link có text "下一页"
                        const nextByText = links.find(a => a.textContent.includes('下一页'));
                        if (nextByText) {
                            nextHref = nextByText.getAttribute('href') || null;
                        } else if (links.length > 0) {
                            // fallback: thử thẻ <a> cuối cùng nếu có ?page=
                            const lastHref = links[links.length - 1].getAttribute('href') || '';
                            if (lastHref.includes('?page=')) {
                                nextHref = lastHref;
                            }
                        }
                    }

                    // nếu không có next, hoặc next không có ?page= => dừng
                    if (!nextHref || !nextHref.includes('?page=')) {
                        console.log('[xszj.org] no more ?page=, done. pagesFetched =', pagesFetched + 1);
                        break;
                    }

                    // build url tuyệt đối cho trang tiếp theo
                    cur = new URL(nextHref, cur).href;
                    pagesFetched++;

                    // delay giữa các page để tránh spam
                    if (delayMs > 0) {
                        await sleep(delayMs);
                    }
                }

                return combinedText.trim(); // chỉ trả về content hoàn chỉnh
            },

        },

        {
            siteName: '微风小说 (wfxs)',
            filter: () => {
                const h = window.location.host;
                if (h === 'm.wfxs.tw') {
                    const target = window.location.href
                        .replace(/^https?:\/\/m\./, 'https://www.')
                        .replace(/\/+\.html$/, '.html');

                    if (confirm('Trang đang ở phiên bản mobile. Bạn muốn chuyển sang phiên bản desktop để tải đầy đủ nội dung?\n\n' + target)) {
                        window.location.href = target;
                    }
                    return 0;
                }
                if (/www\.wfxs\.tw\/booklist\/\d+\.html/.test(window.location.href)) return 1; // trang mục lục
                if (/www\.wfxs\.tw\/xiaoshuo\/\d+\/\d+\/(\d+\.html)?$/.test(window.location.href)) return 2; // trang chương (thô)
                return 0;
            },
            url: /www.wfxs.tw\/booklist\/\d+\.html/,
            chapterUrl: /www.wfxs.tw\/xiaoshuo\/\d+\/\d+\/(\d+\.html|)$/,
            infoPage: '.tabstit > a[href^="/xiaoshuo/"],.nav a[href^="/xiaoshuo/"]',
            title: '.booktitle > h1',
            writer: '.booktitle > #author > a',
            intro: '#bookintro',
            cover: '#bookimg > img',
            chapter: '#readerlists > ul > li > a',
            chapterTitle: '[class="chapter-content px-3 pb-5"] > h1',
            //content: '[class="chapter-content px-3 pb-5"] > .content',
            deal: async (chapter) => {
                const CONTENT_SEL = '.chapter-content.px-3.pb-5 > .content';
                const TITLE_SEL = '.chapter-content.px-3.pb-5 > h1';
                const FOOT_NAV_SEL = '.warp.my-5.foot-nav';

                const sleep = ms => new Promise(res => setTimeout(res, ms));
                const delayMs = (typeof Config !== 'undefined' && Number(Config.delayBetweenChapters) > 0)
                    ? Number(Config.delayBetweenChapters)
                    : 500;

                async function fetchWithPopupIfBlocked(url, verificationSelector = 'body', timeout = 30000) {
                    try {
                        const text = await fetch(url, { credentials: 'include' }).then(r => r.text());
                        if (!/cf-browser-verification|Just a moment/i.test(text)) {
                            const doc = new DOMParser().parseFromString(text, 'text/html');
                            if (doc.querySelector(verificationSelector)) return text;
                        }
                    } catch (e) {
                        // ignore and fallback to popup
                    }

                    return new Promise((resolve, reject) => {
                        const popup = window.open(url, '_blank', 'width=900,height=700');
                        if (!popup) return reject('Popup blocked');
                        const start = Date.now();
                        const interval = setInterval(() => {
                            try {
                                if (popup.closed) {
                                    clearInterval(interval);
                                    return reject('Popup closed before ready');
                                }
                                if (popup.document && popup.document.readyState === 'complete' && popup.document.querySelector(verificationSelector)) {
                                    const html = popup.document.documentElement.outerHTML;
                                    clearInterval(interval);
                                    popup.close();
                                    return resolve(html);
                                }
                            } catch (e) { /* cross-origin while waiting */ }
                            if (Date.now() - start > timeout) {
                                clearInterval(interval);
                                if (!popup.closed) popup.close();
                                return reject('Popup timeout');
                            }
                        }, 500);
                    });
                }

                function parsePager(text) {
                    if (!text) return null;
                    const m = text.match(/[（(]\s*(\d+)\s*[\/／]\s*(\d+)\s*[)）]/);
                    if (m) return { page: parseInt(m[1], 10), total: parseInt(m[2], 10) };
                    return null;
                }

                function normalizeText(s) {
                    return (s || '').replace(/\s+/g, '').replace(/[頁页]/g, '页');
                }

                function findNextPageLinkByText(doc, currentUrl, pager) {
                    const anchors = Array.from(doc.querySelectorAll('a'));

                    // 1) tìm bằng text (hợp nhất giản/phồn + bỏ space)
                    for (const a of anchors) {
                        const raw = a.textContent || '';
                        const txt = normalizeText(raw).trim();
                        if (txt.includes('下一页') || txt.includes('下页')) {
                            const href = a.getAttribute('href');
                            if (href) return new URL(href, currentUrl).href;
                        }
                    }

                    // 2) nếu có pager: tìm href chứa số trang tiếp theo
                    if (pager && typeof pager.page === 'number') {
                        const nextNum = pager.page + 1;
                        const re_end_num_html = new RegExp('/' + nextNum + '(?:\\.html)?(?:/)?$');
                        const re_page_param = new RegExp('[?&](?:page|p)=' + nextNum + '(?:$|&)');
                        for (const a of anchors) {
                            const hrefRaw = a.getAttribute('href');
                            if (!hrefRaw) continue;
                            let abs;
                            try { abs = new URL(hrefRaw, currentUrl).href; } catch (e) { continue; }
                            if (re_end_num_html.test(abs) || re_page_param.test(abs) || abs.includes('/' + nextNum + '/')) {
                                return abs;
                            }
                        }
                    }

                    // 3) fallback: kiểm tra foot-nav cho 下一章 (nhiều khi chứa /2.html)
                    const foot = doc.querySelector(FOOT_NAV_SEL);
                    if (foot) {
                        const footAnchors = Array.from(foot.querySelectorAll('a'));
                        for (const a of footAnchors) {
                            const txt = (a.textContent || '').trim();
                            const href = a.getAttribute('href');
                            if (!href) continue;
                            const abs = new URL(href, currentUrl).href;
                            if (txt === '下一章') return abs;
                            const segs = abs.split('/').filter(Boolean);
                            const last = segs[segs.length - 1] || '';
                            if (/^\d+(\.html)?$/.test(last)) return abs;
                        }
                    }

                    // 4) heuristic: tăng số cuối của currentUrl
                    try {
                        const cur = new URL(currentUrl);
                        const path = cur.pathname;
                        let m = path.match(/\/(\d+)(?:\.html)?\/?$/);
                        if (m) {
                            const next = parseInt(m[1], 10) + 1;
                            const cand1 = currentUrl.replace(/\/(\d+)(?:\.html)?\/?$/, '/' + next + '.html');
                            return cand1;
                        }
                        m = path.match(/_(\d+)\.html$/);
                        if (m) {
                            const next = parseInt(m[1], 10) + 1;
                            const cand = currentUrl.replace(/_(\d+)\.html$/, '_' + next + '.html');
                            return cand;
                        }
                    } catch (e) { /* ignore */ }

                    return null;
                }

                // main
                console.log('[wfxs.deal] start deal:', chapter && (chapter.title || chapter.url));
                let combinedHtml = '';
                let cur = chapter.url;
                let mainTitle = chapter.title || '';
                let first = true;
                let pagesFetched = 0;

                while (cur) {
                    console.log('[wfxs.deal] fetch page:', cur);
                    let html;
                    try {
                        html = await fetchWithPopupIfBlocked(cur, TITLE_SEL);
                    } catch (err) {
                        console.error('[wfxs.deal] fetch error:', err);
                        break;
                    }

                    const doc = new DOMParser().parseFromString(html, 'text/html');

                    if (first) {
                        const tnode = doc.querySelector(TITLE_SEL) || doc.querySelector('h1');
                        if (tnode) {
                            const rawTitle = tnode.textContent.trim();
                            mainTitle = rawTitle.replace(/[（(]\s*\d+\s*[\/／]\s*\d+\s*[)）]$/, '').trim() || mainTitle;
                        }
                        first = false;
                    }

                    const contentNode = doc.querySelector(CONTENT_SEL);
                    if (contentNode) {
                        Array.from(contentNode.querySelectorAll('script,style,iframe,.ads,.ad')).forEach(n => n.remove());
                        combinedHtml += contentNode.innerHTML;
                    } else {
                        combinedHtml += (doc.body && doc.body.innerHTML) || '';
                    }
                    pagesFetched++;

                    // pager xử lý
                    const tnodeCheck = doc.querySelector(TITLE_SEL) || doc.querySelector('h1');
                    const ttext = tnodeCheck ? tnodeCheck.textContent : '';
                    const pager = parsePager(ttext);
                    if (pager) {
                        console.log(`[wfxs.deal] internal pager: ${pager.page}/${pager.total}`);
                        if (pager.page >= pager.total) break;
                        const nextPage = findNextPageLinkByText(doc, cur, pager);
                        if (nextPage) {
                            console.log('[wfxs.deal] next page ->', nextPage);
                            // sleep trước khi fetch trang tiếp theo
                            if (delayMs > 0) await sleep(delayMs);

                            cur = nextPage;
                            continue;
                        } else {
                            console.warn('[wfxs.deal] no next page link found, stop.');
                            break;
                        }
                    } else {
                        break; // không phải phân trang nội bộ -> dừng sau 1 trang
                    }
                }

                // convert HTML -> text
                const tmp = document.createElement('div');
                tmp.innerHTML = combinedHtml;
                Array.from(tmp.querySelectorAll('script,style,iframe,.ads,.ad')).forEach(n => n.remove());
                const pNodes = Array.from(tmp.querySelectorAll('p')).map(p => p.textContent.trim()).filter(Boolean);
                let text = pNodes.length ? pNodes.join('\n\n') : (tmp.textContent || '').split(/\n+/).map(s => s.trim()).filter(Boolean).join('\n\n');

                // remove leading title line if duplicate
                const lines = text.split(/\r?\n/);
                if (lines.length && lines[0].trim()) {
                    const firstLine = lines[0].trim();
                    const cleanedTitle = (mainTitle || '').replace(/[^\w\u4e00-\u9fff]/g, '');
                    if (firstLine === mainTitle || firstLine.replace(/[^\w\u4e00-\u9fff]/g, '') === cleanedTitle) {
                        lines.shift();
                        text = lines.join('\n');
                    } else text = lines.join('\n');
                }

                console.log('[wfxs.deal] done:', mainTitle, 'pagesFetched=', pagesFetched, 'len=', (text || '').length);
                return { title: mainTitle, content: text };
            },

        },

        {
            siteName: '短篇小說 (oop.tw)',
            filter: () => {
                const h = window.location.host;
                if (h !== 'www.oop.tw') return 0;
                const path = window.location.pathname;
                if (/^\/abooka\/a\d+a\/$/.test(path)) return 1;   // trang mục lục (book page)
                if (/^\/areada\/a\d+a\/a\d+(?:_\d+)?a\.html$/.test(path)) return 2;  // trang chương
                return 0;
            },
            url: /www\.oop\.tw\/abooka\/a\d+a\//,
            chapterUrl: /www\.oop\.tw\/areada\/a\d+a\/a\d+(?:_\d+)?a\.html/,
            title: 'h1.novel-title',
            writer: '.novel-author a',
            intro: '.intro',
            cover: '.novel-cover img',
            chapter: '#ul_all_chapters .chapter-item a',
            chapterTitle: 'h1.chapter-title',
            deal: async (chapter) => {
                const sleep = ms => new Promise(res => setTimeout(res, ms));
                const delayMs = (typeof Config !== 'undefined' && Number(Config.delayBetweenChapters) > 0)
                    ? Number(Config.delayBetweenChapters)
                    : 500;

                async function fetchDoc(url) {
                    const res = await fetch(url, { credentials: 'include' });
                    const text = await res.text();
                    return new DOMParser().parseFromString(text, 'text/html');
                }

                console.log('[oop.tw] start deal:', chapter && (chapter.title || chapter.url));

                // fetch trang đầu tiên
                let firstUrl = chapter.url;
                try { firstUrl = new URL(firstUrl, window.location.origin).href; } catch (e) { /* giữ nguyên */ }

                let firstDoc;
                try {
                    firstDoc = await fetchDoc(firstUrl);
                } catch (err) {
                    console.error('[oop.tw] fetch error:', err);
                    return { title: chapter.title || '', content: '' };
                }

                // lấy title (bỏ phần pager nếu có)
                let mainTitle = chapter.title || '';
                const tnode = firstDoc.querySelector('h1.chapter-title');
                if (tnode) {
                    mainTitle = tnode.textContent.trim().replace(/[（(]\s*\d+\s*[\/／]\s*\d+\s*[)）]$/, '').trim() || mainTitle;
                }

                // lấy tất cả URLs của các page con từ <select id="page-select">
                const pageUrls = [];
                const selectEl = firstDoc.querySelector('#page-select');
                if (selectEl) {
                    const options = Array.from(selectEl.querySelectorAll('option'));
                    options.forEach(opt => {
                        const val = opt.getAttribute('value');
                        if (val) {
                            pageUrls.push(new URL(val, firstUrl).href);
                        }
                    });
                }

                // nếu không tìm thấy page selector, chỉ dùng trang hiện tại
                if (pageUrls.length === 0) {
                    pageUrls.push(firstUrl);
                }

                // fetch từng trang và ghép nội dung
                let combinedText = '';
                for (let i = 0; i < pageUrls.length; i++) {
                    const pageUrl = pageUrls[i];
                    console.log(`[oop.tw] fetch page ${i + 1}/${pageUrls.length}:`, pageUrl);

                    let doc;
                    if (i === 0 && pageUrl === firstUrl) {
                        doc = firstDoc; // dùng lại doc đã fetch
                    } else {
                        try {
                            if (delayMs > 0) await sleep(delayMs);
                            doc = await fetchDoc(pageUrl);
                        } catch (err) {
                            console.error('[oop.tw] fetch page error:', err);
                            continue;
                        }
                    }

                    const article = doc.querySelector('article#article');
                    if (article) {
                        // loại bỏ script, style, ads
                        Array.from(article.querySelectorAll('script,style,iframe,div')).forEach(n => n.remove());

                        const ps = Array.from(article.querySelectorAll('p'));
                        const pageText = ps
                            .map(p => p.textContent.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim())
                            .filter(line => {
                                if (!line) return false;
                                // bỏ dòng quảng cáo / tag content rỗng
                                if (/^\s*$/.test(line)) return false;
                                if (/^<content>/.test(line)) return false;
                                return true;
                            })
                            .join('\n');

                        if (pageText) {
                            combinedText += (combinedText ? '\n' : '') + pageText;
                        }
                    }
                }

                // remove leading title line if duplicate
                const lines = combinedText.split(/\r?\n/);
                if (lines.length && lines[0].trim()) {
                    const firstLine = lines[0].trim();
                    const cleanedTitle = (mainTitle || '').replace(/[^\w\u4e00-\u9fff]/g, '');
                    const cleanedFirst = firstLine.replace(/[^\w\u4e00-\u9fff]/g, '');
                    if (cleanedFirst === cleanedTitle) {
                        lines.shift();
                        combinedText = lines.join('\n');
                    }
                }

                console.log('[oop.tw] done:', mainTitle, 'pages=', pageUrls.length, 'len=', (combinedText || '').length);
                return { title: mainTitle, content: combinedText.trim() };
            },
        },

        {
            siteName: '一七小说 (1qxs)',
            filter: () => {
                if (window.location.host !== 'm.1qxs.com') return 0;
                const path = window.location.pathname;
                if (/^\/xs_\d+\/\d+\/\d+(?:\/\d+)?\/?$/.test(path)) return 2;
                if (/^\/(?:xs|catalog)_\d+\/\d+(?:\/\d+)?\/?$/.test(path)) return 1;
                return 0;
            },
            url: /m\.1qxs\.com\/(?:xs_\d+\/\d+|catalog_\d+\/\d+(?:\/\d+)?)\/?(?:\?.*)?$/,
            chapterUrl: /m\.1qxs\.com\/xs_\d+\/\d+\/\d+(?:\/\d+)?\/?(?:\?.*)?$/,
            infoPage: () => {
                const m = window.location.pathname.match(/^\/(?:xs|catalog)_(\d+)\/(\d+)/);
                if (!m) return window.location.href;
                return `${window.location.origin}/xs_${m[1]}/${m[2]}`;
            },
            title: (doc) => {
                const fromInfo = $('.book-intro h1.line_1', doc).eq(0).text().trim();
                if (fromInfo) return fromInfo;

                const fromHeader = $('header .title.line_1,.catalog > .title.line_1', doc).eq(0).text().trim();
                if (fromHeader && fromHeader !== '出错了') return fromHeader;

                const kw = $('meta[name="keywords"]', doc).attr('content') || '';
                if (kw) {
                    const first = kw.split(',')[0].trim();
                    if (first && first !== '一七小说') return first;
                }

                const raw = $('title', doc).eq(0).text().trim();
                const match = raw.match(/^(.*?)\s*-\s*(?:.*?小说.*|一七小说.*)$/);
                if (match && match[1]) return match[1].trim();
                return raw || '';
            },
            writer: '.book-intro .cell .author',
            intro: '#in-details,.book-intro .desc',
            cover: (doc) => {
                const img = $('.book-intro .cover img', doc).eq(0);
                if (!img.length) return '';
                const src = img.attr('data-original') || img.attr('data-src') || img.attr('src') || '';
                return src ? new URL(src, window.location.origin).href : '';
            },

            getChapters: async (doc) => {
                const pathMatch = window.location.pathname.match(/^\/(?:xs|catalog)_(\d+)\/(\d+)/);
                if (!pathMatch) return [];

                const siteType = pathMatch[1];
                const bookId = pathMatch[2];
                const origin = window.location.origin;
                const parser = new DOMParser();
                const catalogBase = `${origin}/catalog_${siteType}/${bookId}`;
                const chapterHrefRe = new RegExp(`^/xs_${siteType}/${bookId}/(\\d+)/?$`);
                const catalogPagePathRe = new RegExp(`^/catalog_${siteType}/${bookId}/(\\d+)`);
                const catalogPageHrefRe = new RegExp(`/catalog_${siteType}/${bookId}/(\\d+)`);
                const currentCatalogPageMatch = window.location.pathname.match(catalogPagePathRe);
                const currentCatalogPage = currentCatalogPageMatch ? parseInt(currentCatalogPageMatch[1], 10) : null;
                const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
                const delayMs = 220;

                const renderManualCatalog = (chapters) => {
                    try {
                        $('#qxs-chapter-container').remove();

                        const container = document.createElement('div');
                        container.id = 'qxs-chapter-container';
                        container.style = 'padding: 16px; border: 1px solid #ccc; background: #fff; max-width: 800px; margin: 20px auto; box-shadow: 0 2px 4px rgba(0,0,0,0.1);';
                        container.innerHTML = `<h2 style="text-align:center; color: #1a73e8;">Danh sách chương (${chapters.length} chương)</h2>`;

                        chapters.forEach((chap, index) => {
                            const link = document.createElement('a');
                            link.href = chap.url;
                            link.innerText = chap.title;
                            link.setAttribute('novel-downloader-chapter', '');
                            link.setAttribute('order', index + 1);
                            link.style = 'display: block; padding: 8px 12px; margin: 5px 0; border-left: 4px solid #2196F3; text-decoration: none; color: #333; background-color: #f9f9f9; border-radius: 4px;';
                            container.appendChild(link);
                        });

                        document.body.prepend(container);
                        container.scrollIntoView({ behavior: 'smooth', block: 'start' });

                        setTimeout(() => {
                            $('a[order]').each((_, a) => {
                                if (!container.contains(a)) {
                                    a.removeAttribute('order');
                                    a.removeAttribute('novel-downloader-chapter');
                                }
                            });
                        }, 500);
                    } catch (renderErr) {
                        console.error('[1qxs] Lỗi khi render danh sách chương:', renderErr);
                    }
                };

                const isCatalogDoc = (d) => d
                    && d.querySelector
                    && d.querySelector('.catalog > ul')
                    && d.querySelector('.catalog-title .pagelist, .chapter_page .pagelist');

                const hasCatalogChapters = (d) => {
                    if (!d || !d.querySelectorAll) return false;
                    const re = new RegExp(`/xs_${siteType}/${bookId}/\\d+/?$`);
                    return Array.from(d.querySelectorAll('a[href]')).some((a) => {
                        const href = (a.getAttribute('href') || '').split('?')[0];
                        return re.test(href);
                    });
                };

                const fetchCatalogDoc = async (pageNo, attempt = 0) => {
                    const baseUrl = pageNo === 1 ? catalogBase : `${catalogBase}/${pageNo}`;
                    const backupUrl = pageNo === 1 ? `${catalogBase}/1` : baseUrl;
                    const cacheBust = (u) => `${u}${u.includes('?') ? '&' : '?'}nd_ts=${Date.now()}_${attempt}`;
                    const candidates = [baseUrl, backupUrl];

                    for (const rawUrl of candidates) {
                        const testUrls = [rawUrl, cacheBust(rawUrl)];
                        for (const pageUrl of testUrls) {
                            // 1) ưu tiên fetch của trang hiện tại để chắc chắn kèm cookie phiên
                            try {
                                const res = await fetch(pageUrl, { credentials: 'include', cache: 'no-store' });
                                const html = await res.text();
                                const d = parser.parseFromString(html, 'text/html');
                                if (hasCatalogChapters(d)) return d;
                            } catch (e) {
                                // thử cách tiếp theo
                            }

                            // 2) fallback dùng helper cũ
                            try {
                                const html = await fetchPageContent(pageUrl, '.catalog');
                                const d = parser.parseFromString(html, 'text/html');
                                if (hasCatalogChapters(d)) return d;
                            } catch (e) {
                                // thử cách tiếp theo
                            }
                        }
                    }

                    throw new Error(`Catalog page ${pageNo} không có chapter list`);
                };

                const detectCatalogPageNo = (d) => {
                    if (!d || !d.querySelector) return null;
                    const select = d.querySelector('.catalog-title .pagelist,.chapter_page .pagelist');
                    if (select) {
                        const sv = parseInt(select.value, 10);
                        if (Number.isFinite(sv) && sv > 0) return sv;
                        const opt = select.querySelector('option[selected]');
                        if (opt) {
                            const ov = parseInt(opt.value, 10);
                            if (Number.isFinite(ov) && ov > 0) return ov;
                        }
                    }
                    return null;
                };

                const fetchCatalogDocRetry = async (pageNo, retries = 4) => {
                    let lastErr;
                    for (let i = 0; i <= retries; i++) {
                        try {
                            const d = await fetchCatalogDoc(pageNo, i);
                            const actual = detectCatalogPageNo(d);
                            const chapterCount = extractChaptersFromDoc(d).length;
                            console.log(`[1qxs] catalog page req=${pageNo}, actual=${actual || 'n/a'}, chapters=${chapterCount}`);
                            if (chapterCount > 0) return d;
                            lastErr = new Error(`Catalog page ${pageNo} chapterCount=0`);
                        } catch (e) {
                            lastErr = e;
                        }
                        if (i < retries) await sleep(400 + i * 300);
                    }
                    throw lastErr || new Error(`Không tải được catalog page ${pageNo}`);
                };

                const extractChaptersFromDoc = (pageDoc) => {
                    const list = [];
                    const anchors = Array.from(pageDoc.querySelectorAll('.catalog ul a[href]'));
                    anchors.forEach((a) => {
                        const hrefRaw = (a.getAttribute('href') || '').split('?')[0];
                        const cm = hrefRaw.match(chapterHrefRe);
                        if (!cm) return;

                        const chapterId = parseInt(cm[1], 10);
                        let title = '';
                        const p = a.querySelector('p.line_1') || a.querySelector('p');
                        if (p) title = p.textContent || '';
                        else title = a.textContent || '';
                        title = title.replace(/^\s*\d+\s*/, '').replace(/\s+/g, ' ').trim();
                        if (!title) return;

                        list.push({
                            chapterId,
                            title,
                            url: new URL(hrefRaw, origin).href,
                        });
                    });
                    return list;
                };

                const chapterMap = new Map();
                const pushChapters = (arr) => {
                    for (const chap of arr) {
                        if (!chapterMap.has(chap.url)) chapterMap.set(chap.url, chap);
                    }
                };

                const inferMaxChapterIdFromDoc = (d) => {
                    if (!d || !d.querySelectorAll) return 0;
                    let maxId = 0;
                    const reAbs = new RegExp(`/xs_${siteType}/${bookId}/(\\d+)/?`);
                    Array.from(d.querySelectorAll('a[href]')).forEach((a) => {
                        const href = a.getAttribute('href') || '';
                        const m = href.match(reAbs);
                        if (m) {
                            const id = parseInt(m[1], 10);
                            if (Number.isFinite(id) && id > maxId) maxId = id;
                        }
                    });
                    return maxId;
                };

                let firstDoc;
                let firstDocPage;
                if (isCatalogDoc(doc) && Number.isFinite(currentCatalogPage)) {
                    firstDoc = doc;
                    firstDocPage = currentCatalogPage;
                } else {
                    try {
                        firstDoc = await fetchCatalogDocRetry(1);
                        firstDocPage = 1;
                    } catch (err) {
                        console.error('[1qxs] Không tải được trang mục lục:', err);
                        // fallback mềm: vẫn render các link chapter hiện có trên trang hiện tại
                        const fallback = [];
                        const re = new RegExp(`/xs_${siteType}/${bookId}/(\\d+)/?`);
                        Array.from(document.querySelectorAll('a[href]')).forEach((a) => {
                            const hrefRaw = (a.getAttribute('href') || '').split('?')[0];
                            const m = hrefRaw.match(re);
                            if (!m) return;
                            const titleText = (a.textContent || '').replace(/^\s*\d+\s*/, '').replace(/\s+/g, ' ').trim();
                            if (!titleText) return;
                            fallback.push({ chapterId: parseInt(m[1], 10), title: titleText, url: new URL(hrefRaw, origin).href });
                        });
                        const fallbackList = Array.from(new Map(fallback.map((i) => [i.url, i])).values())
                            .sort((a, b) => (a.chapterId || 0) - (b.chapterId || 0))
                            .map(({ chapterId, ...rest }) => rest);
                        if (fallbackList.length) renderManualCatalog(fallbackList);
                        return fallbackList;
                    }
                }

                const collectPageNumbersFromDoc = (d) => {
                    const out = new Set();
                    if (!d || !d.querySelectorAll) return out;

                    Array.from(d.querySelectorAll('.catalog-title .pagelist option,.chapter_page .pagelist option')).forEach((opt) => {
                        const v = parseInt(opt.value, 10);
                        if (Number.isFinite(v) && v > 0) out.add(v);
                    });

                    Array.from(d.querySelectorAll('.chapter_page a.next[href],.chapter_page a.last[href],.catalog-title a[href]')).forEach((a) => {
                        const href = a.getAttribute('href') || '';
                        const m = href.match(catalogPageHrefRe);
                        if (m) {
                            const v = parseInt(m[1], 10);
                            if (Number.isFinite(v) && v > 0) out.add(v);
                        }
                    });

                    const cur = detectCatalogPageNo(d);
                    if (Number.isFinite(cur) && cur > 0) out.add(cur);
                    return out;
                };

                const startPage = (Number.isFinite(firstDocPage) && firstDocPage > 0) ? firstDocPage : 1;
                const pagesToVisit = new Set([1, startPage]);
                collectPageNumbersFromDoc(firstDoc).forEach((p) => pagesToVisit.add(p));
                pushChapters(extractChaptersFromDoc(firstDoc));

                // fallback mạnh: suy ra tổng trang từ chapterId lớn nhất thấy được
                const inferredMaxId = Math.max(
                    inferMaxChapterIdFromDoc(firstDoc),
                    inferMaxChapterIdFromDoc(doc),
                );
                if (inferredMaxId > 0) {
                    const inferredPages = Math.ceil(inferredMaxId / 100);
                    for (let p = 1; p <= inferredPages; p++) pagesToVisit.add(p);
                }

                const loadedPages = new Set([startPage]);
                let expanded = true;
                while (expanded) {
                    expanded = false;
                    const pending = Array.from(pagesToVisit).filter((p) => !loadedPages.has(p)).sort((a, b) => a - b);
                    for (const pageNo of pending) {
                        loadedPages.add(pageNo);
                        let pageDoc = null;
                        try {
                            pageDoc = await fetchCatalogDocRetry(pageNo);
                        } catch (err) {
                            console.warn(`[1qxs] Lỗi tải trang mục lục ${pageNo}:`, err);
                        }
                        if (!pageDoc) continue;

                        pushChapters(extractChaptersFromDoc(pageDoc));
                        const discovered = collectPageNumbersFromDoc(pageDoc);
                        discovered.forEach((p) => {
                            if (!pagesToVisit.has(p)) {
                                pagesToVisit.add(p);
                                expanded = true;
                            }
                        });
                        await sleep(delayMs);
                    }
                }

                const chapters = Array.from(chapterMap.values())
                    .sort((a, b) => (a.chapterId || 0) - (b.chapterId || 0))
                    .map(({ chapterId, ...rest }) => rest);

                if (!chapters.length) return [];

                renderManualCatalog(chapters);

                return chapters;
            },

            deal: async (chapter) => {
                const m = String(chapter.url || '').match(/\/xs_(\d+)\/(\d+)\/(\d+)(?:\/\d+)?\/?$/);
                if (!m) return { title: chapter.title || '', content: '' };

                const siteType = m[1];
                const bookId = m[2];
                const chapterId = m[3];
                const chapterRoot = `${window.location.origin}/xs_${siteType}/${bookId}/${chapterId}`;
                const nextInSameChapterRe = new RegExp(`/xs_${siteType}/${bookId}/${chapterId}/\\d+/?(?:\\?.*)?$`);
                const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
                const delayMs = 200;

                function decodePKey(base64Text) {
                    if (!base64Text) return '';
                    try {
                        const binary = atob(base64Text);
                        const bytes = new Uint8Array(binary.length);
                        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
                        return new TextDecoder('utf-8').decode(bytes);
                    } catch (e) {
                        try {
                            return decodeURIComponent(escape(atob(base64Text)));
                        } catch (e2) {
                            return '';
                        }
                    }
                }

                function htmlToCleanText(rawHtml) {
                    const tmp = document.createElement('div');
                    tmp.innerHTML = rawHtml || '';
                    Array.from(tmp.querySelectorAll('script,style,iframe,button')).forEach((n) => n.remove());

                    const normalizeLine = (s) => (s || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
                    const ignoreLine = (lineRaw) => {
                        const line = normalizeLine(lineRaw);
                        if (!line) return true;
                        const t = line.replace(/\|/g, '');
                        if (/小说免费阅读，请收藏/.test(t)) return true;
                        if (/阅读模式|畅读模式|无法显示本章节全部内容|返回原网页阅读|加载更多/.test(t)) return true;
                        return false;
                    };

                    const pLines = Array.from(tmp.querySelectorAll('p'))
                        .map((p) => normalizeLine(p.textContent))
                        .filter((line) => !ignoreLine(line));
                    if (pLines.length) return pLines.join('\n\n');

                    const text = normalizeLine(tmp.textContent || '');
                    return ignoreLine(text) ? '' : text;
                }

                function extractTitle(docObj) {
                    const raw = (docObj.title || '').trim();
                    if (!raw) return '';
                    return raw.replace(/\s*-\s*.*$/, '').trim();
                }

                let currentUrl = chapterRoot;
                let mainTitle = chapter.title || '';
                const visited = new Set();
                const chunks = [];
                const maxPages = 80;

                for (let pageCount = 0; pageCount < maxPages; pageCount++) {
                    if (!currentUrl || visited.has(currentUrl)) break;
                    visited.add(currentUrl);

                    let html;
                    try {
                        html = await fetchPageContent(currentUrl, '.content');
                    } catch (err) {
                        console.error('[1qxs.deal] Lỗi tải trang chương:', currentUrl, err);
                        break;
                    }

                    const pageDoc = new DOMParser().parseFromString(html, 'text/html');
                    if (!mainTitle) {
                        mainTitle = extractTitle(pageDoc) || mainTitle;
                    } else if (pageCount === 0) {
                        const t = extractTitle(pageDoc);
                        if (t) mainTitle = t;
                    }

                    const contentNode = pageDoc.querySelector('#main .content,.content');
                    const visibleHtml = contentNode ? contentNode.innerHTML : '';
                    let pageText = htmlToCleanText(visibleHtml);

                    // Ưu tiên nội dung đang hiển thị trên web; chỉ fallback p_key khi trang hiển thị rỗng/thiếu
                    if (!pageText || pageText.length < 30) {
                        const pKeyMatch = html.match(/p_key='([^']+)'/);
                        if (pKeyMatch && pKeyMatch[1]) {
                            const decodedText = htmlToCleanText(decodePKey(pKeyMatch[1]));
                            if (decodedText && decodedText.length > (pageText || '').length) {
                                pageText = decodedText;
                            }
                        }
                    }

                    if (pageText && chunks[chunks.length - 1] !== pageText) {
                        chunks.push(pageText);
                    }

                    const nextLink = pageDoc.querySelector('#main .page .right a[href]');
                    if (!nextLink) break;
                    const nextHref = nextLink.getAttribute('href') || '';
                    const nextUrl = nextHref ? new URL(nextHref, currentUrl).href : '';
                    if (!nextInSameChapterRe.test(nextUrl)) break;

                    currentUrl = nextUrl;
                    await sleep(delayMs);
                }

                const content = chunks.join('\n\n').trim();
                if (!content) throw new Error('[1qxs.deal] Không lấy được nội dung chương');

                return {
                    title: mainTitle || chapter.title || '',
                    content,
                };
            },
        },

        { // https://www.qimao.com
            siteName: 'Qimao (七猫文化)',
            url: /(?:www\.)?qimao\.com\/shuku\/\d+/,
            chapterUrl: /(?:www\.)?qimao\.com\/shuku\/\d+-\d+/,
            title: '.book-information .title .txt',
            writer: '.author-name a, .sub-title .txt a',
            intro: '.intro',
            cover: '.book-information .wrap-pic img',

            getChapters: async (doc) => {
                console.log('Qimao: getChapters called', window.location.href);
                const match = window.location.href.match(/shuku\/(\d+)/);
                if (!match) {
                    console.error('Qimao: URL invalid, cannot extract bookId');
                    return [];
                }
                const bookId = match[1];

                const secret = "d3dGiJc651gSQ8w1";
                const sign = CryptoJS.MD5(`id=${bookId}` + secret).toString();
                const headerSign = CryptoJS.MD5("app-version=71900application-id=com.kmxs.readerplatform=android" + secret).toString();
                const apiUrl = `https://api-ks.wtzw.com/api/v1/chapter/chapter-list?id=${bookId}&sign=${sign}`;

                console.log(`Qimao: Fetching chapters from ${apiUrl}`);

                return new Promise((resolve, reject) => {
                    GM_xmlhttpRequest({
                        method: "GET",
                        url: apiUrl,
                        headers: {
                            "platform": "android",
                            "app-version": "71900",
                            'application-id': 'com.kmxs.reader',
                            'sign': headerSign,
                            'user-agent': 'webviewversion/0'
                        },
                        onload: (res) => {
                            console.log('Qimao: API response received', res.status);
                            try {
                                const json = JSON.parse(res.responseText);
                                if (json.data && json.data.chapter_lists) {
                                    console.log(`Qimao: Found ${json.data.chapter_lists.length} chapters`);
                                    const list = json.data.chapter_lists.map(c => ({
                                        title: c.title,
                                        url: `https://www.qimao.com/shuku/${bookId}-${c.id}/`
                                    }));

                                    // VẼ THỦ CÔNG DANH SÁCH CHƯƠNG (Style: TruyenWikiDich)
                                    try {
                                        $('#qimao-chapter-container').remove(); // Xóa cũ nếu có

                                        const container = document.createElement("div");
                                        container.id = "qimao-chapter-container";
                                        container.style = "padding: 16px; border: 1px solid #ccc; background: #fff; max-width: 800px; margin: 20px auto; box-shadow: 0 2px 4px rgba(0,0,0,0.1);";
                                        container.innerHTML = `<h2 style="text-align:center; color: #1a73e8;">📖 Danh sách chương (${list.length} chương - tải từ API)</h2>`;

                                        list.forEach((chap, index) => {
                                            const link = document.createElement("a");
                                            link.href = chap.url;
                                            link.innerText = chap.title;
                                            link.setAttribute("novel-downloader-chapter", "");
                                            link.setAttribute("order", index + 1);
                                            link.style = "display: block; padding: 8px 12px; margin: 5px 0; border-left: 4px solid #2196F3; text-decoration: none; color: #333; background-color: #f9f9f9; border-radius: 4px;";
                                            container.appendChild(link);
                                        });

                                        document.body.prepend(container);
                                        container.scrollIntoView({ behavior: 'smooth', block: 'start' });

                                        setTimeout(() => {
                                            $('a[order]').each((_, a) => {
                                                if (!container.contains(a)) {
                                                    a.removeAttribute('order');
                                                    a.removeAttribute('novel-downloader-chapter');
                                                }
                                            });
                                        }, 500);

                                    } catch (renderErr) {
                                        console.error('Qimao: Error rendering manual chapter list', renderErr);
                                    }

                                    resolve(list);
                                } else {
                                    console.error('Qimao: API error or no data', json);
                                    resolve([]);
                                }
                            } catch (e) {
                                console.error('Qimao: JSON parse error', e);
                                resolve([]);
                            }
                        },
                        onerror: (e) => {
                            console.error('Qimao: Request error', e);
                            resolve([]);
                        }
                    });
                });
            },

            deal: async (chapterInfo) => {
                const match = chapterInfo.url.match(/(\d+)-(\d+)\/?$/);
                if (!match) return { title: chapterInfo.title, content: null };
                const [_, bookId, chapterId] = match;

                const buildParams = `chapterId=${chapterId}&id=${bookId}`;
                const signParams = `chapterId=${chapterId}id=${bookId}`;
                const secret = "d3dGiJc651gSQ8w1";
                const sign = CryptoJS.MD5(signParams + secret).toString();

                const apiUrl = `https://api-ks.wtzw.com/api/v1/chapter/content?${buildParams}&sign=${sign}`;
                const headerSign = CryptoJS.MD5("app-version=71900application-id=com.kmxs.readerplatform=android" + secret).toString();

                return new Promise((resolve, reject) => {
                    GM_xmlhttpRequest({
                        method: "GET",
                        url: apiUrl,
                        headers: {
                            "platform": "android",
                            "app-version": "71900",
                            'application-id': 'com.kmxs.reader',
                            'sign': headerSign,
                            'user-agent': 'webviewversion/0'
                        },
                        onload: (res) => {
                            try {
                                const $ = JSON.parse(res.responseText);

                                if ($.data && $.data.content) {
                                    const rawBase64 = $.data.content;
                                    console.log('Qimao: content length', rawBase64.length);
                                    const binaryString = atob(rawBase64);
                                    const bytes = new Uint8Array(binaryString.length);
                                    for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);

                                    const iv = bytes.slice(0, 16);
                                    const ciphertext = bytes.slice(16);
                                    // Key: "242ccb8230d709e1" (ASCII for hex 3234...)
                                    const key = new TextEncoder().encode("242ccb8230d709e1");

                                    if (window.AES && window.AES.aesCbcDecrypt) {
                                        let decrypted;
                                        try {
                                            decrypted = window.AES.aesCbcDecrypt(ciphertext, key, iv);
                                        } catch (decryptErr) {
                                            console.error("Qimao: Decryption failed", decryptErr);
                                            // Try standard CryptoJS if window.AES fails or is different from expected
                                            try {
                                                const keyHex = CryptoJS.enc.Utf8.parse("242ccb8230d709e1");
                                                const ivHex = CryptoJS.lib.WordArray.create(iv);
                                                const encryptedParams = CryptoJS.lib.WordArray.create(ciphertext);
                                                const decryptedParams = CryptoJS.AES.decrypt(
                                                    { ciphertext: encryptedParams },
                                                    keyHex,
                                                    { iv: ivHex, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }
                                                );
                                                const decryptedText = decryptedParams.toString(CryptoJS.enc.Utf8);
                                                if (decryptedText) {
                                                    const formatted = decryptedText.trim().replace(/\n/g, '<br>');
                                                    resolve({ title: $.data.title || chapterInfo.title, content: formatted });
                                                    return;
                                                }
                                            } catch (cryptoJSErr) {
                                                console.error("Qimao: Fallback CryptoJS decryption failed", cryptoJSErr);
                                            }
                                            throw decryptErr;
                                        }

                                        const unpadded = window.AES.pkcs7Unpad(decrypted);
                                        const text = new TextDecoder().decode(unpadded);
                                        const formatted = text.trim().replace(/\n/g, '<br>');
                                        resolve({ title: $.data.title || chapterInfo.title, content: formatted });
                                    } else {
                                        // Fallback to CryptoJS
                                        console.log('Qimao: using CryptoJS fallback');
                                        const keyHex = CryptoJS.enc.Utf8.parse("242ccb8230d709e1");
                                        const ivHex = CryptoJS.lib.WordArray.create(iv);
                                        const encryptedParams = CryptoJS.lib.WordArray.create(ciphertext);
                                        const decryptedParams = CryptoJS.AES.decrypt(
                                            { ciphertext: encryptedParams },
                                            keyHex,
                                            { iv: ivHex, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }
                                        );
                                        const text = decryptedParams.toString(CryptoJS.enc.Utf8);
                                        const formatted = text.trim().replace(/\n/g, '<br>');
                                        resolve({ title: $.data.title || chapterInfo.title, content: formatted });
                                    }
                                } else {
                                    console.error('Qimao: API Error data', $);
                                    reject(new Error("API Error: " + ($.msg || "Unknown error or no content")));
                                }
                            } catch (e) {
                                reject(e);
                            }
                        },
                        onerror: reject
                    });
                });
            }
        },
        { // https://fanqienovel.com/
            siteName: '番茄小说 (Fanqie)', // ID duy nhất để tìm rule này
            url: '://fanqienovel.com/page/\\d+',
            chapterUrl: '://fanqienovel.com/reader/\\d+',
            filter: () => {
                if (window.location.pathname.startsWith('/page/')) return 1;
                if (window.location.pathname.startsWith('/reader/')) return 2;
                return 0;
            },

            _internalGetFanqieApiData: async function (ruleObject) {
                const cacheKey = '_cachedFanqieBookApiData';
                if (ruleObject[cacheKey]) return ruleObject[cacheKey];

                const bookIdMatch = window.location.pathname.match(/\/(?:page|reader)\/(\d+)/);
                if (!bookIdMatch) { console.error("Fanqie Rule: Không thể lấy bookId."); return null; }
                const bookId = bookIdMatch[1];
                const apiUrl = `https://api5-normal-sinfonlineb.fqnovel.com/reading/bookapi/multi-detail/v/?aid=2329&iid=1&version_code=999&book_id=${bookId}`;

                try {
                    const res = await xhr.sync(apiUrl, null, { method: 'GET', responseType: 'json' });
                    if (res.response?.data?.[0]) {
                        ruleObject[cacheKey] = res.response.data[0]; // Cache vào đối tượng rule
                        return ruleObject[cacheKey];
                    }
                    console.error("Fanqie Rule: API sách không trả về dữ liệu.", res.response);
                } catch (error) { console.error("Fanqie Rule: Lỗi API sách:", error); }
                return null;
            },
            getFanqieRule: () => Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)'),

            title: async () => {
                const currentRule = Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)');
                if (!currentRule) return '';
                const data = await currentRule._internalGetFanqieApiData(currentRule);
                return data?.book_name || '';
            },
            writer: async () => {
                const currentRule = Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)');
                if (!currentRule) return '';
                const data = await currentRule._internalGetFanqieApiData(currentRule);
                return data?.author || '';
            },
            intro: async () => {
                const currentRule = Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)');
                if (!currentRule) return '';
                const data = await currentRule._internalGetFanqieApiData(currentRule);
                return (data?.abstract || '') + '\nLink cover: ' + (data?.thumb_url || '');
            },
            cover: async () => {
                const currentRule = Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)');
                if (!currentRule) return '';
                const data = await currentRule._internalGetFanqieApiData(currentRule);
                return data?.thumb_url || '';
            },

            chapter: '.page-directory-content a.chapter-item-title',
            vipChapter: '.page-directory-content .chapter-item:has(span.chapter-item-lock) > a.chapter-item-title',

            deal: async (chapterInfo) => {
                const chapIdMatch = chapterInfo.url.match(/\/reader\/(\d+)/);
                if (!chapIdMatch) {
                    console.error(`Fanqie Deal: Lỗi URL: ${chapterInfo.url}`);
                    return { title: chapterInfo.title + " (Lỗi URL)", content: "" };
                }
                const chapId = chapIdMatch[1];

                const currentRule = Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)');
                if (!currentRule) {
                    console.error("Fanqie Deal: Không tìm thấy rule Fanqie để xử lý.");
                    return { title: chapterInfo.title + " (Lỗi cấu hình)", content: "" };
                }

                function extractData(responseData, currentChapId, defaultTitle) {
                    let content = null, title = defaultTitle;
                    if (!responseData) return { title, content };
                    const R = responseData;
                    content = R.content || R.data?.content || R.data?.data?.content || R.chapter?.content || R.text;
                    if (!content && R.data?.[currentChapId]?.content) content = R.data[currentChapId].content;
                    if (!content && R[currentChapId]?.content) content = R[currentChapId].content;
                    if (typeof content === 'object' && content !== null && content.value) content = content.value;
                    title = R.title || R.data?.title || R.data?.data?.title || R.chapter?.title ||
                        R.data?.[currentChapId]?.title || R[currentChapId]?.title || defaultTitle;
                    if (content === "今日次数上限") content = "";
                    return { title, content };
                }

                function fixQuotes(text) {
                    if (!text || !/＂/.test(text)) {
                        return text;
                    }
                    console.log("Fanqie fixQuotes: Phát hiện dấu ＂, chỉnh sửa.");
                    let normalized = text.replace(/[＂“”]/g, '"');
                    let quoteCount = (normalized.match(/"/g) || []).length;
                    if (quoteCount % 2 === 0) {
                        let isOpen = true;
                        return normalized.replace(/"/g, () => {
                            const q = isOpen ? '“' : '”';
                            isOpen = !isOpen;
                            return q;
                        });
                    }
                    console.log("Fanqie fixQuotes: Phát hiện số lượng dấu ngoặc kép lẻ, chỉ sửa dấu ＂.");
                    let isOpen = true;
                    // Tìm dấu ngoặc kép cuối cùng để quyết định trạng thái mở/đóng
                    const lastQuoteIndex = Math.max(text.lastIndexOf('“'), text.lastIndexOf('”'));
                    if (lastQuoteIndex !== -1) {
                        isOpen = text[lastQuoteIndex] === '”'; // Nếu cái cuối là đóng, thì cái tiếp theo sẽ là mở
                    }
                    return text.replace(/＂/g, () => {
                        const q = isOpen ? '“' : '”';
                        isOpen = !isOpen;
                        return q;
                    });
                }

                function generateCookie() {
                    const base = 1000000000000000000;
                    return "novel_web_id=" + (base * 6 + Math.floor(Math.random() * (base * 3)));
                }

                function decodeText(text) {
                    const CODE_ST = 58344, CODE_ED = 58715;
                    const CHARSET = ['D', '在', '主', '特', '家', '军', '然', '表', '场', '4', '要', '只', 'v', '和', '?', '6', '别', '还', 'g', '现', '儿', '岁', '?', '?', '此', '象', '月', '3', '出', '战', '工', '相', 'o', '男', '首', '失', '世', 'F', '都', '平', '文', '什', 'V', 'O', '将', '真', 'T', '那', '当', '?', '会', '立', '些', 'u', '是', '十', '张', '学', '气', '大', '爱', '两', '命', '全', '后', '东', '性', '通', '被', '1', '它', '乐', '接', '而', '感', '车', '山', '公', '了', '常', '以', '何', '可', '话', '先', 'p', 'i', '叫', '轻', 'M', '士', 'w', '着', '变', '尔', '快', 'l', '个', '说', '少', '色', '里', '安', '花', '远', '7', '难', '师', '放', 't', '报', '认', '面', '道', 'S', '?', '克', '地', '度', 'I', '好', '机', 'U', '民', '写', '把', '万', '同', '水', '新', '没', '书', '电', '吃', '像', '斯', '5', '为', 'y', '白', '几', '日', '教', '看', '但', '第', '加', '候', '作', '上', '拉', '住', '有', '法', 'r', '事', '应', '位', '利', '你', '声', '身', '国', '问', '马', '女', '他', 'Y', '比', '父', 'x', 'A', 'H', 'N', 's', 'X', '边', '美', '对', '所', '金', '活', '回', '意', '到', 'z', '从', 'j', '知', '又', '内', '因', '点', 'Q', '三', '定', '8', 'R', 'b', '正', '或', '夫', '向', '德', '听', '更', '?', '得', '告', '并', '本', 'q', '过', '记', 'L', '让', '打', 'f', '人', '就', '者', '去', '原', '满', '体', '做', '经', 'K', '走', '如', '孩', 'c', 'G', '给', '使', '物', '?', '最', '笑', '部', '?', '员', '等', '受', 'k', '行', '一', '条', '果', '动', '光', '门', '头', '见', '往', '自', '解', '成', '处', '天', '能', '于', '名', '其', '发', '总', '母', '的', '死', '手', '入', '路', '进', '心', '来', 'h', '时', '力', '多', '开', '己', '许', 'd', '至', '由', '很', '界', 'n', '小', '与', 'Z', '想', '代', '么', '分', '生', '口', '再', '妈', '望', '次', '西', '风', '种', '带', 'J', '?', '实', '情', '才', '这', '?', 'E', '我', '神', '格', '长', '觉', '间', '年', '眼', '无', '不', '亲', '关', '结', '0', '友', '信', '下', '却', '重', '己', '老', '2', '音', '字', 'm', '呢', '明', '之', '前', '高', 'P', 'B', '目', '太', 'e', '9', '起', '稜', '她', '也', 'W', '用', '方', '子', '英', '每', '理', '便', '西', '数', '期', '中', 'C', '外', '样', 'a', '海', '们', '任']
                    let decodedText = "";
                    for (let i = 0; i < text.length; i++) {
                        const code = text.charCodeAt(i);
                        if (CODE_ST <= code && code <= CODE_ED) {
                            decodedText += CHARSET[code - CODE_ST] || text[i];
                        } else {
                            decodedText += text[i];
                        }
                    }
                    return decodedText;
                }

                const timeout = typeof Config !== 'undefined' && Config.timeout ? Config.timeout : 15000;
                const apiConfigs = unsafeWindow.tokenOptions?.Fanqie;

                const doubiDomains = [
                    "api.langge.cf",
                    "api.doubi.tk",
                    "20.langge.tk",
                    "v2.dahuilang.cf",
                    "vip.langge.cf:45800",
                    "219.154.201.122:5006"
                ];

                function isDoubiDomain(url) {
                    return doubiDomains.some(domain => url.includes(domain));
                }

                let apiList = [];
                const addedUrls = new Set();

                // Hàm để thêm một URL vào danh sách nếu chưa có
                const addApiToList = (url, key) => {
                    const finalUrl = url.toString();
                    if (!addedUrls.has(finalUrl)) {
                        apiList.push({ url: finalUrl, key: key });
                        addedUrls.add(finalUrl);
                    }
                };

                if (typeof apiConfigs === 'string' && apiConfigs.includes('{chapter_id}')) {
                    addApiToList(apiConfigs.replace(/{chapter_id}/g, chapId));
                } else if (Array.isArray(apiConfigs)) {
                    // Thêm các URL từ cấu hình người dùng
                    for (const item of apiConfigs) {
                        if (!item?.url) continue;

                        let userUrlStr = item.url.replace(/{chapter_id}/g, chapId);
                        const u = new URL(userUrlStr, location.origin);

                        if (isDoubiDomain(userUrlStr)) {
                            // Chuẩn hóa các tham số cho domain doubi
                            if (!u.searchParams.has('item_id')) u.searchParams.set('item_id', chapId);
                            u.searchParams.set('source', '番茄');
                            u.searchParams.set('tab', '小说');
                            u.searchParams.set('version', '4.6.29');
                        }
                        addApiToList(u.toString(), item.key);
                    }
                }

                for (const { url, key } of apiList) {
                    console.log(`Fanqie Deal: Thử API: ${url}`);
                    try {
                        const headers = {};
                        if (isDoubiDomain(url)) {
                            if (!key) {
                                alert(`⚠️ Thiếu key (qttoken) cho API ${url}!\nVui lòng thêm vào tokenOptions.Fanqie.`);
                                continue;
                            }
                            headers.cookie = `qttoken=${key}`;
                        }

                        const res = await xhr.sync(url, null, {
                            method: 'GET',
                            headers,
                            responseType: 'json',
                            timeout
                        });

                        const { title, content } = extractData(res?.response, chapId, chapterInfo.title);
                        if (validateContent(content)) {
                            console.log(`Fanqie Deal: Thành công từ ${url}`);
                            const fixedContent = fixQuotes(content);
                            if (content !== fixedContent) {
                                console.log("Fanqie Deal: Đã sửa lại dấu ngoặc kép trong chương.");
                            }
                            return { title, content: fixedContent };
                        }
                    } catch (e) {
                        console.warn(`Fanqie Deal: Lỗi từ ${url}:`, e.message);
                    }
                }

                //fallback cho chương không VIP nếu tất cả API thất bại
                const isVip = $(`a[href*="/reader/${chapId}"]`).closest('.chapter-item').find('.chapter-item-lock').length > 0;
                if (!isVip) { // Chỉ fallback khi không có API hoặc tất cả API đã fail
                    console.log(`Fanqie Deal: Không có API hoặc tất cả API thất bại, thử fallback cho chương free ${chapId}...`);
                    try {
                        const readerUrl = "https://fanqienovel.com/reader/" + chapId;
                        const cookie = generateCookie();
                        const readerResp = await xhr.sync(readerUrl, null, {
                            method: "GET",
                            headers: {
                                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/90.0.0.0 Safari/537.36",
                                "Cookie": cookie
                            },
                            responseType: 'text' // Yêu cầu response dạng text để parse HTML
                        });

                        const html = readerResp.response;
                        const contentMatch = html.match(/<div class="muye-reader-content.*?">(.*?)<\/div>/s); // Thêm flag 's' để . khớp cả ký tự xuống dòng
                        if (contentMatch && contentMatch[1]) {
                            let rawText = contentMatch[1];
                            const decodedContent = decodeText(rawText);
                            console.log("Fanqie Deal: Fallback thành công!");
                            const fixedContent = fixQuotes(decodedContent);
                            if (decodedContent !== fixedContent) {
                                console.log("Fanqie Deal: Đã sửa lại dấu ngoặc kép trong chương (fallback).");
                            }
                            return { title: chapterInfo.title, content: fixedContent };
                        }
                    } catch (e) {
                        console.error("Fanqie Deal: Fallback thất bại:", e);
                    }
                }

                console.error(`Fanqie Deal: Không thể tải nội dung cho chapterId ${chapId}.`);
                return { title: chapterInfo.title + " (Lỗi tải)", content: "" };
            },

        },
        //afdian.com
        {
            siteName: '爱发电 (Afdian)',
            url: '://afdian.com/album/\\w+',
            chapterUrl: '://afdian.com/album/\\w+/\\w+',

            filter: () => {
                const path = window.location.pathname;
                if (/^\/album\/\w+\/\w+/.test(path)) return 2;
                if (/^\/album\/\w+/.test(path)) return 1;
                return 0;
            },

            _getAfdianInfo: async () => {
                if (Storage.book.afdianInfo) return Storage.book.afdianInfo;
                const albumId = location.pathname.split('/')[2];
                const url = `https://afdian.com/api/user/get-album-info?album_id=${albumId}`;

                try {
                    const res = await xhr.sync(url, null, { method: 'GET', responseType: 'json' });
                    if (res.response?.data?.album) {
                        Storage.book.afdianInfo = res.response.data.album;
                        return Storage.book.afdianInfo;
                    }
                } catch (err) {
                    console.error('Afdian API Info error:', err);
                    return null;
                }
            },

            title: async () => (await Rule.special.find(r => r.siteName.includes('爱发电'))._getAfdianInfo())?.title || '',
            writer: async () => (await Rule.special.find(r => r.siteName.includes('爱发电'))._getAfdianInfo())?.user?.name || '',
            intro: async () => {
                const info = await Rule.special.find(r => r.siteName.includes('爱发电'))._getAfdianInfo();
                return `${info?.content || ''}\nLink cover: ${info?.cover || ''}`;
            },
            cover: async () => (await Rule.special.find(r => r.siteName.includes('爱发电'))._getAfdianInfo())?.cover || '',

            getChapters: async () => {
                const albumId = location.pathname.split('/')[2];
                const url = `https://afdian.com/api/user/get-album-catalog?album_id=${albumId}&rankOrder=asc`;

                try {
                    const res = await xhr.sync(url, null, { method: 'GET', responseType: 'json' });
                    const list = res.response?.data?.list;
                    if (!list) throw 'Không tìm thấy danh sách chương.';

                    const chapters = [];
                    const vipChapters = [];

                    // === Tạo container riêng ===
                    const container = document.createElement("div");
                    container.id = "afdian-chapter-container";
                    container.style = "padding: 16px; border: 1px solid #999; background: #fff; max-width: 600px; margin: 16px auto;";
                    container.innerHTML = `<h2 style="text-align:center;">📖 Danh sách chương (hiển thị riêng)</h2>`;

                    list.forEach((chap, idx) => {
                        const chapter = {
                            name: `${chap.title}`,
                            url: `https://afdian.com/album/${albumId}/${chap.post_id}`
                        };

                        const link = document.createElement("a");
                        link.href = chapter.url;
                        link.innerText = chapter.name;
                        link.setAttribute("novel-downloader-chapter", chap.has_right === 0 ? "vip" : "");
                        link.setAttribute("order", idx + 1);
                        link.style = `
                display: block;
                padding: 6px 8px;
                margin: 4px 0;
                border-left: 4px solid ${chap.has_right === 0 ? 'red' : '#0a0'};
                color: ${chap.has_right === 0 ? 'red' : 'black'};
                text-decoration: none;
            `;
                        container.appendChild(link);

                        if (chap.has_right === 0) vipChapters.push(chapter);
                        else chapters.push(chapter);
                    });

                    document.body.prepend(container);

                    const allChapters = [...chapters, ...vipChapters];
                    console.log(`✅ Tổng số chương: ${allChapters.length}`);
                    // Sau khi tạo xong container và append vào DOM
                    document.body.prepend(container);

                    container.scrollIntoView({ behavior: 'smooth', block: 'start' });

                    // Sau đó, lọc toàn bộ các <a> có order nhưng KHÔNG nằm trong container bạn tạo → xóa order
                    setTimeout(() => {
                        const allOrdered = document.querySelectorAll('a[order]');
                        allOrdered.forEach(a => {
                            if (!container.contains(a)) {
                                a.removeAttribute('order');
                                a.removeAttribute('novel-downloader-chapter');
                            }
                        });
                    }, 100); // delay nhẹ để chắc chắn mấy script khác chạy xong

                    return allChapters;

                } catch (err) {
                    console.error('Afdian getChapters API error:', err);
                    return [];
                }
            },
            deal: async (chapter) => {
                const match = chapter.url.match(/album\/(\w+)\/(\w+)/);
                if (!match) {
                    throw new Error(`Afdian Deal: URL chương không hợp lệ: ${chapter.url}`);
                }

                const albumId = match[1];
                const postId = match[2];
                const apiUrl = `https://afdian.com/api/post/get-detail?post_id=${postId}&album_id=${albumId}`;

                try {
                    const res = await xhr.sync(apiUrl, null, { method: 'GET', responseType: 'json' });
                    const post = res?.response?.data?.post;

                    if (!post?.content) {
                        throw new Error(`Afdian Deal: Không có nội dung hoặc chưa mở khóa cho chương ${postId}`);
                    }
                    console.log(`%cAfdian Deal xử lý ${post.title || chapter.title} thành công!`, "color: green;");

                    return {
                        title: post.title || chapter.title,
                        content: post.content
                    };

                } catch (err) {
                    console.error('Afdian Deal Error:', err);
                    // Throw để hệ thống chính thực hiện retry
                    throw new Error(`Lỗi khi lấy chương từ Afdian: ${err.message || err}`);
                }
            },


        },
        (() => {
            const SITE_NAME = 'WikiCV (Convert / Raw)';
            const COOKIE_NAME = 'wkdth_bookNameList';
            const MAX_NAME_LISTS = 3;
            const MAX_INDEX_PAGES = 200;
            const DIALOG_HOST_ID = 'nd-wikicv-dialog-host';

            let selection;
            let infoDoc;
            const parseHtml = (html) => Rule.helpers.parseHtml(html);
            const absoluteUrl = (url) => url ? Rule.helpers.absoluteUrl(url, location.origin) : '';

            // Safari userscript managers can misdecode responseText. Read the original
            // bytes for the catalog, reader, APIs and editor in the same session.
            async function requestText(url, { headers, data } = {}) {
                const response = await fetch(url, {
                    mode: 'same-origin',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    method: data ? 'POST' : 'GET',
                    headers,
                    body: data ? new URLSearchParams(data).toString() : undefined,
                });
                const text = new TextDecoder('utf-8', { fatal: true }).decode(await response.arrayBuffer());
                if (response.status === 429 || isAccessLimitResponse(text)) {
                    throw Object.assign(new Error(ndText('WikiCV đã hết lượt truy cập. Hãy thử lại sau.')), { ndAccessLimit: true });
                }
                if (!response.ok) throw new Error(`WikiCV HTTP ${response.status}`);
                return text;
            }

            async function requestDoc(url) {
                return parseHtml(await requestText(url));
            }

            function postWikiForm(path, data) {
                return requestText(location.origin + path, {
                    data,
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                });
            }

            function cleanText(value) {
                return String(value || '').replace(/\s+/g, ' ').trim();
            }

            function normalizeIdentity(value) {
                let result = String(value || '').trim();
                try {
                    result = decodeURIComponent(result);
                } catch (error) {
                    // Keep the original value when it is not URI encoded.
                }
                return result.normalize('NFC').toLocaleLowerCase();
            }

            function escapeHtml(value) {
                return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    '"': '&quot;',
                    "'": '&#39;',
                }[char]));
            }

            function isChapter(url) {
                return url.origin === location.origin && /^\/truyen\/[^/]+\/(?!chinh-sua\/?$)[^/]+\/?$/.test(url.pathname);
            }

            async function getBookPageDoc(doc = document) {
                if (/^\/truyen\/[^/]+\/?$/.test(location.pathname)) return doc;
                const href = doc.querySelector('.top-title a[href*="/truyen/"]')?.getAttribute('href');
                const url = new URL(href || '', location.href);
                if (url.origin !== location.origin || !/^\/truyen\/[^/]+\/?$/.test(url.pathname)) {
                    throw new Error('WikiCV: Không tìm thấy trang truyện');
                }
                return requestDoc(url.href);
            }

            function detectManager(bookDoc) {
                const currentUserHref = bookDoc.querySelector('#ddUser a[href*="/user/"]')?.getAttribute('href') || '';
                const currentUser = normalizeIdentity(currentUserHref.split(/[?#]/)[0].split('/').filter(Boolean).pop());
                if (!currentUser) return false;
                const managers = Array.from(bookDoc.querySelectorAll('.book-manager[data-id]'))
                    .map((element) => normalizeIdentity(element.getAttribute('data-id')))
                    .filter(Boolean);
                return managers.includes(currentUser);
            }

            function extractBookContext(bookDoc) {
                const html = bookDoc.documentElement?.outerHTML || '';
                const bookId = bookDoc.querySelector('input#bookId')?.value
                    || bookDoc.querySelector('input[name="bookId"]')?.value
                    || html.match(/\bbookId\s*=\s*["']([^"']+)/)?.[1]
                    || '';
                const size = parseInt(
                    html.match(/loadBookIndex\(\s*0\s*,\s*(\d+)/)?.[1]
                    || html.match(/data-size=["'](\d+)/)?.[1]
                    || '500',
                    10
                ) || 500;
                const signKey = html.match(/\bsignKey\s*=\s*["']([^"']+)/)?.[1] || '';
                const shift = parseInt(
                    html.match(/function\s+fuzzySign\s*\([^)]*\)\s*\{[\s\S]*?\.substring\(\s*(\d+)\s*\)/)?.[1]
                    || '',
                    10
                );

                if (!/^[\w-]+$/.test(bookId) || !signKey) {
                    throw new Error(`${SITE_NAME}: Không tìm thấy bookId hoặc signKey trên trang truyện`);
                }
                return {
                    bookId,
                    size,
                    signKey,
                    shift: Number.isFinite(shift) ? shift : 0,
                };
            }

            function makeSign(context, suffix) {
                const raw = `${context.signKey}${suffix}`;
                const fuzzyText = context.shift > 0
                    ? raw.slice(context.shift) + raw.slice(0, context.shift)
                    : raw;
                const crypto = typeof CryptoJS !== 'undefined' ? CryptoJS : unsafeWindow.CryptoJS;
                if (crypto?.SHA256) return crypto.SHA256(fuzzyText).toString(crypto.enc.Hex);
                if (typeof unsafeWindow.signFunc === 'function') return unsafeWindow.signFunc(fuzzyText);
                throw new Error(`${SITE_NAME}: Không tìm thấy SHA256 để tạo sign nội dung`);
            }

            async function fetchChapterList(context) {
                const chapters = [];
                const seenUrls = new Set();
                let start = 0;

                for (let page = 0; page < MAX_INDEX_PAGES; page++) {
                    const sign = makeSign(context, String(start) + context.size);
                    const params = new URLSearchParams({
                        bookId: context.bookId,
                        start: String(start),
                        size: String(context.size),
                        signKey: context.signKey,
                        sign,
                    });
                    const html = await requestText(`${location.origin}/book/index?${params.toString()}`, {
                        headers: { 'X-Requested-With': 'XMLHttpRequest' },
                    });
                    if (!String(html || '').trim()) {
                        throw new Error(`${SITE_NAME}: API mục lục trả về rỗng tại start=${start}`);
                    }

                    const pageDoc = parseHtml(`<html><body>${html}</body></html>`);
                    const links = Array.from(pageDoc.querySelectorAll(
                        'li.chapter-name a[href], ul#chapters li a[href], .chapter-name a[href]'
                    ));
                    let added = 0;
                    for (const link of links) {
                        const url = absoluteUrl(link.getAttribute('href'));
                        if (!url || seenUrls.has(url)) continue;
                        if (!isChapter(new URL(url))) continue;
                        seenUrls.add(url);
                        chapters.push({
                            title: cleanText(link.textContent) || `Chương ${chapters.length + 1}`,
                            url,
                        });
                        added++;
                    }

                    if (!added) throw new Error('WikiCV: Không đọc được trang mục lục');
                    const starts = Array.from(pageDoc.querySelectorAll('ul.pagination a[data-start]'))
                        .map((link) => parseInt(link.getAttribute('data-start'), 10))
                        .filter((value) => Number.isFinite(value) && value > start)
                        .sort((a, b) => a - b);
                    if (!starts.length) return chapters;
                    start = starts[0];
                }

                throw new Error(`WikiCV: Mục lục vượt quá ${MAX_INDEX_PAGES} trang`);
            }

            function getCookieApi() {
                return unsafeWindow.Cookies || window.Cookies || null;
            }

            function readNameListCookie() {
                const api = getCookieApi();
                if (api?.get) return String(api.get(COOKIE_NAME) || '');
                const item = document.cookie.split(/;\s*/).find((part) => part.startsWith(`${COOKIE_NAME}=`));
                if (!item) return '';
                const raw = item.slice(COOKIE_NAME.length + 1);
                try {
                    return decodeURIComponent(raw);
                } catch (error) {
                    return raw;
                }
            }

            function writeNameListCookie(value) {
                const api = getCookieApi();
                if (api?.set) {
                    api.set(COOKIE_NAME, value, { expires: 90, path: '/' });
                    return;
                }
                const maxAge = 90 * 24 * 60 * 60;
                document.cookie = `${COOKIE_NAME}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`;
            }
            // Keep the reader's name preferences intact after preview or export.
            async function withNameLists({ bookId, ids }, load) {
                if (!ids.length) return load();
                const original = readNameListCookie();
                const items = original.split('|').filter(Boolean);
                const key = bookId + '=';
                const current = items.find(item => item.startsWith(key)) || key + 'COMMON';
                const chosen = key + ids.join(',');
                if (current === chosen) return load();
                const temporary = items.filter(item => !item.startsWith(key)).slice(-36).concat(chosen).join('|');
                writeNameListCookie(temporary);
                try {
                    if (readNameListCookie() !== temporary) throw new Error('WikiCV: Không áp dụng được bộ name');
                    return await load();
                } finally {
                    if (readNameListCookie() === temporary) {
                        if (original) writeNameListCookie(original);
                        else document.cookie = COOKIE_NAME + '=; path=/; max-age=0';
                    }
                }
            }

            async function fetchNameLists(bookId) {
                const html = await requestText(`${location.origin}/book-name-list?${new URLSearchParams({ bookId })}`, {
                    headers: { 'X-Requested-With': 'XMLHttpRequest' },
                });
                const doc = parseHtml(html);
                return Array.from(doc.querySelectorAll('.name-list')).map((item, index) => {
                    const input = item.querySelector('input[name="nameListId"]');
                    return {
                        id: String(input?.value || '').trim(),
                        label: cleanText(item.querySelector('.list-name')?.textContent) || `Bộ name ${index + 1}`,
                        count: parseInt(cleanText(item.querySelector('.list-total')?.textContent).replace(/\D/g, ''), 10) || 0,
                        checked: !!input?.checked,
                    };
                }).filter((item) => /^[\w-]+$/.test(item.id));
            }

            function createDialog(title, bodyHtml) {
                document.getElementById(DIALOG_HOST_ID)?.remove();
                const host = document.createElement('div');
                host.id = DIALOG_HOST_ID;
                host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;display:block;pointer-events:none;';
                const root = host.attachShadow({ mode: 'open' });
                root.innerHTML = `
                    <style>
                        :host{all:initial;display:block;position:fixed;inset:0;z-index:2147483647;pointer-events:none}
                        .backdrop{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.62);font-family:Arial,sans-serif;color:#111827;pointer-events:auto}
                        .dialog{width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 24px);display:flex;flex-direction:column;overflow:hidden;border:1px solid #64748b;border-radius:8px;background:#f8fafc;box-shadow:0 24px 70px rgba(0,0,0,.38)}
                        header{padding:13px 16px;background:#1f2937;color:#fff;font-size:16px;font-weight:700}
                        main{overflow:auto;padding:15px 16px}
                        p{margin:0 0 12px;line-height:1.5;color:#334155;font-size:13px}
                        .choices{display:grid;gap:8px}
                        .mode{min-height:48px;padding:10px 12px;border:1px solid #64748b;border-radius:6px;background:#fff;color:#111827;text-align:left;cursor:pointer;font-size:14px;font-weight:700}
                        .mode:hover{border-color:#2563eb;background:#eff6ff}
                        .name-list{display:grid;grid-template-columns:22px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:44px;padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer}
                        .name-list:hover{border-color:#2563eb}
                        .name-list input{width:17px;height:17px;margin:0}
                        .name-list strong{min-width:0;overflow-wrap:anywhere;font-size:13px}
                        .name-list span{color:#64748b;font-size:12px;white-space:nowrap}
                        .status{min-height:20px;margin-top:10px;color:#475569;font-size:12px}
                        .status.error{color:#b91c1c;font-weight:700}
                        footer{display:flex;justify-content:flex-end;gap:8px;padding:10px 12px;border-top:1px solid #cbd5e1;background:#fff}
                        footer button{min-height:34px;padding:6px 12px;border:1px solid #64748b;border-radius:6px;background:#fff;color:#111827;cursor:pointer;font-weight:700}
                        footer .primary{border-color:#166534;background:#166534;color:#fff}
                    </style>
                    <div class="backdrop" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
                        <section class="dialog">
                            <header>${escapeHtml(title)}</header>
                            <main>${bodyHtml}</main>
                            <footer></footer>
                        </section>
                    </div>`;
                (document.body || document.documentElement).appendChild(host);
                return { host, root };
            }

            function askManagerMode() {
                return new Promise((resolve) => {
                    const { host, root } = createDialog(
                        ndText('Chọn dữ liệu tải từ WikiCV'),
                        `<p>${ndText('Bạn quản lý truyện này. Bạn muốn tải bản nào?')}</p>
                         <div class="choices">
                            <button type="button" class="mode" data-mode="translated">${ndText('Bản convert tiếng Việt')}</button>
                            <button type="button" class="mode" data-mode="raw">${ndText('Raw tiếng Trung')}</button>
                         </div>`
                    );
                    const finish = (value) => {
                        document.removeEventListener('keydown', onKeyDown, true);
                        host.remove();
                        resolve(value);
                    };
                    const onKeyDown = (event) => {
                        if (event.key === 'Escape') finish('');
                    };
                    root.querySelectorAll('[data-mode]').forEach((button) => {
                        button.addEventListener('click', () => finish(button.dataset.mode));
                    });
                    const cancel = document.createElement('button');
                    cancel.type = 'button';
                    cancel.textContent = ndText('Hủy');
                    cancel.addEventListener('click', () => finish(''));
                    root.querySelector('footer').appendChild(cancel);
                    document.addEventListener('keydown', onKeyDown, true);
                    root.querySelector('[data-mode="translated"]')?.focus();
                });
            }

            function askNameLists(lists) {
                return new Promise((resolve) => {
                    const defaultIds = lists.filter((item) => item.checked).map((item) => item.id).slice(0, MAX_NAME_LISTS);
                    if (!defaultIds.length && lists.some((item) => item.id === 'COMMON')) defaultIds.push('COMMON');
                    const rows = lists.map((item) => `
                        <label class="name-list">
                            <input type="checkbox" value="${escapeHtml(item.id)}"${defaultIds.includes(item.id) ? ' checked' : ''}>
                            <strong>${escapeHtml(item.label)}</strong>
                            <span>${item.count}</span>
                        </label>`).join('');
                    const { host, root } = createDialog(
                        ndText('Chọn bộ name WikiCV'),
                        `<p>${ndText('Chọn từ 1 đến {0} bộ name cho bản convert.', MAX_NAME_LISTS)}</p>
                         <div class="choices">${rows}</div>
                         <div class="status" aria-live="polite"></div>`
                    );
                    const status = root.querySelector('.status');
                    const inputs = Array.from(root.querySelectorAll('input[type="checkbox"]'));
                    const selected = () => inputs.filter((input) => input.checked).map((input) => input.value);
                    const updateStatus = (message = '', error = false) => {
                        status.textContent = message || ndText('Đã chọn {0}/{1} bộ name.', selected().length, MAX_NAME_LISTS);
                        status.classList.toggle('error', error);
                    };
                    const finish = (value) => {
                        document.removeEventListener('keydown', onKeyDown, true);
                        host.remove();
                        resolve(value);
                    };
                    const onKeyDown = (event) => {
                        if (event.key === 'Escape') finish(null);
                    };
                    inputs.forEach((input) => {
                        input.addEventListener('change', () => {
                            if (selected().length > MAX_NAME_LISTS) {
                                input.checked = false;
                                updateStatus(ndText('Chọn từ 1 đến {0} bộ name cho bản convert.', MAX_NAME_LISTS), true);
                                return;
                            }
                            updateStatus();
                        });
                    });

                    const cancel = document.createElement('button');
                    cancel.type = 'button';
                    cancel.textContent = ndText('Hủy');
                    cancel.addEventListener('click', () => finish(null));
                    const apply = document.createElement('button');
                    apply.type = 'button';
                    apply.className = 'primary';
                    apply.textContent = ndText('Áp dụng');
                    apply.addEventListener('click', () => {
                        const ids = selected();
                        if (!ids.length) {
                            updateStatus(ndText('Chọn từ 1 đến {0} bộ name cho bản convert.', MAX_NAME_LISTS), true);
                            return;
                        }
                        finish(ids);
                    });
                    root.querySelector('footer').append(cancel, apply);
                    document.addEventListener('keydown', onKeyDown, true);
                    updateStatus();
                    apply.focus();
                });
            }

            function rawTextToHtml(text) {
                return escapeHtml(String(text || '').replace(/\r\n?/g, '\n')).replace(/\n/g, '<br>\n');
            }

            function isAccessLimitResponse(value) {
                const normalized = String(value || '')
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .replace(/đ/g, 'd')
                    .replace(/Đ/g, 'D')
                    .replace(/\s+/g, ' ')
                    .toLocaleLowerCase();
                return normalized.includes('het luot truy cap');
            }

            function extractChapterContext(doc) {
                const html = doc.documentElement?.outerHTML || '';
                const editNameValue = html.match(/\beditName\s*=\s*(true|false)/)?.[1];
                const shift = parseInt(
                    html.match(/function\s+fuzzySign\s*\([^)]*\)\s*\{[\s\S]*?\.substring\(\s*(\d+)\s*\)/)?.[1]
                    || '',
                    10
                );
                return {
                    chapterId: html.match(/\bchapterId\s*=\s*["']([^"']+)/)?.[1] || '',
                    signKey: html.match(/\bsignKey\s*=\s*["']([^"']+)/)?.[1] || '',
                    transType: html.match(/\btransType\s*=\s*["']([^"']+)/)?.[1] || 'vi',
                    editName: editNameValue === 'true',
                    shift: Number.isFinite(shift) ? shift : 0,
                };
            }

            async function fetchRawChapter(chapter) {
                const editUrl = `${chapter.url.split(/[?#]/)[0].replace(/\/+$/, '')}/chinh-sua`;
                const doc = await requestDoc(editUrl);
                const title = cleanText(doc.querySelector('input#txtNameCn')?.value) || cleanText(chapter.title);
                const content = doc.querySelector('textarea#txtContentCn')?.value;
                if (typeof content !== 'string' || !content.trim()) {
                    throw new Error(`${SITE_NAME}: Không lấy được raw tiếng Trung. Hãy kiểm tra lại quyền quản lý`);
                }
                const contentLines = content.replace(/\r\n?/g, '\n').split('\n');
                if (title && cleanText(contentLines[0]) === title) contentLines.shift();
                return {
                    title,
                    content: rawTextToHtml(contentLines.join('\n').replace(/^\n+/, '')),
                };
            }

            function extractContent(doc, allowFragment = false) {
                const node = doc.querySelector('#bookContentBody, .book-content-body')
                    || (allowFragment && doc.body?.querySelector(':scope > p') ? doc.body : null);
                if (!node) return null;
                node.querySelectorAll('script, style, iframe, button, .chapter-part').forEach(el => el.remove());
                return cleanText(node.textContent) ? node : null;
            }

            async function readTranslatedContent(doc) {
                const context = extractChapterContext(doc);
                const parts = Array.from(doc.querySelectorAll('.chapter-part[data-pn]'));
                if (parts.length) {
                    const seen = new Set();
                    const contents = [];
                    for (const link of parts) {
                        const pn = link.getAttribute('data-pn').trim();
                        if (seen.has(pn)) continue;
                        seen.add(pn);
                        const type = link.getAttribute('data-type') || context.transType;
                        const id = link.getAttribute('data-id') || context.chapterId;
                        if (!pn || !id || !context.signKey) throw new Error('WikiCV: Thiếu thông tin phần chương');
                        const json = JSON.parse(await postWikiForm('/chapters/part', {
                            id, type, pn, en: String(context.editName),
                            signKey: context.signKey,
                            sign: makeSign(context, `${type}${pn}${context.editName}`),
                        }));
                        const html = json?.data?.content ?? json?.content;
                        const node = typeof html === 'string' && extractContent(parseHtml(html), true);
                        if (!node) throw new Error(`WikiCV: Không lấy được nội dung phần ${pn}`);
                        contents.push(node.innerHTML);
                    }
                    return parseHtml(contents.join('<br>')).body;
                }

                const lazy = doc.querySelector('[data-ready][data-id][data-type][data-token]');
                const reader = extractContent(doc);
                if (reader?.querySelector('p') && !lazy && !context.editName) return reader;
                let data;
                if (context.chapterId && context.signKey) {
                    data = {
                        id: context.chapterId, type: context.transType, editName: String(context.editName),
                        signKey: context.signKey,
                        sign: makeSign(context, `${context.transType}${context.editName}`),
                    };
                } else if (lazy) {
                    data = { id: lazy.dataset.id, type: lazy.dataset.type || 'vi', token: lazy.dataset.token };
                } else {
                    return reader;
                }
                const html = await postWikiForm('/chapters/content', data);
                return extractContent(parseHtml(html), true);
            }

            async function fetchTranslatedChapter(chapter) {
                const doc = await requestDoc(chapter.url);
                const content = await readTranslatedContent(doc);
                const title = cleanText(chapter.title) || cleanText(doc.querySelector('a.chapter-name')?.textContent);
                const first = content?.querySelector(':scope > p:first-child');
                if (first && cleanText(first.textContent).toLowerCase() === title.toLowerCase()) first.remove();
                if (!cleanText(content?.textContent)) throw new Error(ndText('Không tìm thấy bản convert WikiCV.'));
                return { title, content: content.innerHTML.trim() };
            }

            function cancelled() {
                throw Object.assign(new Error(ndText('Hủy')), { ndSelectionCancelled: true });
            }

            return {
                siteName: SITE_NAME,
                filter: () => {
                    if (!/(^|\.)wikicv\.org$/i.test(location.hostname)) return 0;
                    if (isChapter(location)) return 2;
                    return /^\/truyen\/[^/]+\/?$/.test(location.pathname) ? 1 : 0;
                },
                infoPage: async (doc) => {
                    infoDoc = null;
                    infoDoc = await getBookPageDoc(doc);
                    return infoDoc;
                },
                title: '.cover-info h2',
                writer: 'p:contains("Tác giả:") > a',
                intro: '.book-desc-detail',
                cover: (doc) => absoluteUrl(doc.querySelector('.cover-wrapper img')?.getAttribute('src')),
                thread: 1,
                getChapters: async (doc = document) => {
                    // Reuse the UTF-8 book page just read for metadata, once per refresh.
                    const bookDoc = infoDoc || await getBookPageDoc(doc);
                    infoDoc = null;
                    const context = extractBookContext(bookDoc);
                    const mode = detectManager(bookDoc) ? await askManagerMode() : 'translated';
                    if (mode !== 'raw' && mode !== 'translated') cancelled();
                    let ids = [];
                    if (mode === 'translated') {
                        // Some books offer no name lists. Keep the site's settings if the menu is unavailable.
                        const lists = await fetchNameLists(context.bookId).catch(error => {
                            if (error.ndAccessLimit) throw error;
                            console.warn('[WikiCV] Không lấy được danh sách bộ name', error);
                            return [];
                        });
                        ids = lists.length > 1 ? await askNameLists(lists) : lists.map(list => list.id);
                        if (!ids) cancelled();
                    }
                    const chapters = await fetchChapterList(context);
                    const contentVariant = `wikicv:${context.bookId}:${mode}:${ids.join(',')}`;
                    selection = { mode, ids, bookId: context.bookId, contentVariant, urls: new Set(chapters.map(c => c.url)) };
                    return chapters.map(chapter => ({ ...chapter, contentVariant }));
                },
                deal: async (chapter) => {
                    if (!selection?.urls.has(chapter.url) || chapter.contentVariant !== selection.contentVariant) {
                        throw new Error(ndText('Hãy lấy lại danh sách chương WikiCV.'));
                    }
                    return selection.mode === 'raw'
                        ? fetchRawChapter(chapter)
                        : withNameLists(selection, () => fetchTranslatedChapter(chapter));
                },
            };
        })(),
        { // https://czbooks.net/n/xxxxx
            siteName: 'czbooks',
            filter: () => {
                if (!window.location.host.includes('czbooks.net')) return 0;
                if (window.location.pathname.match(/^\/n\/[^\/]+\/[^\/]+/)) return 2; // chapter page
                if (window.location.pathname.match(/^\/n\/[^\/]+$/)) return 1; // detail/toc page
                return 0;
            },
            title: (doc) => {
                const raw = $('.novel-detail .title', doc).text() || '';
                return raw.replace(/《/g, '').replace(/》/g, '').trim();
            },
            writer: '.novel-detail .author > a',
            intro: '.novel-detail .description',
            cover: '.thumbnail img',
            chapter: '#chapter-list li > a',
            content: '.content',
        },
        {
            siteName: '第一版主 (diyibanzhu)',
            filter: () => {
                if (!window.location.host.includes('diyibanzhu.me')) return 0;
                const params = new URLSearchParams(window.location.search);
                if (params.get('action') === 'list') return 1;
                if (params.get('action') === 'article') return 2;
                return 0;
            },
            title: '.mod.detail .right > h1',
            writer: (doc) => $('.mod.detail .right p.info', doc).text().match(/作者：(.*?)\s/)?.[1].trim() || '',
            intro: '.mod.book-intro > .bd',
            cover: (doc) => {
                const img = $('.mod.detail .left img', doc);
                return img.length ? new URL(img.attr('src'), window.location.origin).href : '';
            },

            // Hàm helper để xử lý Cloudflare, sẽ được tái sử dụng
            _fetchDiyibanzhuPage: async function (url, verificationSelector) {
                console.log(`[diyibanzhu] Sử dụng fetchPageContent cho: ${url}`);
                // Gọi hàm fetchPageContent toàn cục đã thêm vào script ở các bước trước
                async function fetchDiyibanzhuPage(url, selector) {
                    console.log(`[fetchPageContent] Đang thử tải URL: ${url}`);
                    try {
                        const res = await fetch(url, { credentials: "include" }); // gửi cookie phiên hiện tại
                        const html = await res.text();
                        if (!html.includes('<title>Just a moment...</title>') &&
                            !html.includes('challenge-platform')) {
                            console.log("[fetchPageContent] Tải qua fetch+cookie thành công.");
                            return html;
                        } else {
                            console.warn("[fetchPageContent] fetch+cookie gặp Cloudflare.");
                        }
                    } catch (err) {
                        console.warn("[fetchPageContent] fetch+cookie lỗi:", err);
                    }
                    console.warn("[fetchPageContent] Chuyển sang phương thức popup...");
                    alert("Trang web được bảo vệ bởi Cloudflare. Một cửa sổ nhỏ sẽ được mở để xác thực. Vui lòng không đóng nó cho đến khi hoàn tất.");

                    return new Promise((resolve, reject) => {
                        const popup = window.open(url, '_blank', 'width=500,height=600,resizable=yes,scrollbars=yes');
                        if (!popup) {
                            alert("Vui lòng cho phép trang web này mở cửa sổ Pop-up để có thể vượt qua lớp bảo vệ!");
                            return reject("Cửa sổ Pop-up đã bị chặn.");
                        }

                        const checkInterval = setInterval(() => {
                            try {
                                if (popup.closed) {
                                    clearInterval(checkInterval);
                                    return reject("Cửa sổ xác thực đã bị đóng thủ công.");
                                }

                                if (popup.document.readyState === 'complete') {
                                    if (!selector || popup.document.querySelector(selector)) {
                                        clearInterval(checkInterval);
                                        const html = popup.document.documentElement.outerHTML;
                                        popup.close();
                                        console.log("[fetchPageContent] Đã lấy nội dung thành công qua popup.");
                                        resolve(html);
                                    }
                                }
                            } catch (e) {
                                // Cross-origin khi đang chuyển trang
                            }
                        }, 500);

                        setTimeout(() => {
                            clearInterval(checkInterval);
                            if (popup && !popup.closed) popup.close();
                            reject("Hết thời gian chờ xác thực Cloudflare (30 giây).");
                        }, 30000);
                    });
                }

                const html = await fetchDiyibanzhuPage(url, verificationSelector);

                // Kiểm tra lỗi chặn IP (Error 1005)
                if (html.includes('Access denied') && html.includes('Error 1005')) {
                    alert('Lỗi 1005: Trang web đã chặn IP hoặc nhà mạng của bạn.\n\nVui lòng thử đổi mạng hoặc sử dụng VPN khác và thử lại.');
                    throw new Error('IP Banned by Cloudflare (Error 1005)');
                }
                return html;
            },

            getChapters: async function () { // Đổi thành function() để có thể gọi this
                console.log("%c[diyibanzhu] Bắt đầu lấy danh sách chương...", "color: blue;");

                let allChapters = [];
                let currentUrl = window.location.href;
                const visitedUrls = new Set();
                let pageCount = 1;

                try {
                    while (currentUrl && !visitedUrls.has(currentUrl)) {
                        visitedUrls.add(currentUrl);
                        console.log(`%c[diyibanzhu] Đang tải trang mục lục số ${pageCount++}: ${currentUrl}`, "color: green;");
                        const html = await this._fetchDiyibanzhuPage(currentUrl, '.mod.chapter-list:last-of-type .list');
                        const doc = new DOMParser().parseFromString(html, 'text/html');

                        const chapterLinks = $(doc).find('.mod.chapter-list:last .list > li > a');
                        chapterLinks.each((_, a) => {
                            allChapters.push({
                                title: $(a).text().trim(),
                                url: new URL($(a).attr('href'), window.location.origin).href
                            });
                        });

                        const nextPageLink = $(doc).find('.pagelistbox a.nextPage');
                        if (nextPageLink.length > 0) {
                            currentUrl = new URL(nextPageLink.attr('href'), window.location.origin).href;
                            if (Config.delayBetweenChapters > 0) {
                                console.log(`%c[diyibanzhu] Chờ ${Config.delayBetweenChapters}ms...`, "color: orange;");
                                await new Promise(resolve => setTimeout(resolve, Config.delayBetweenChapters));
                            }
                        } else {
                            currentUrl = null;
                        }
                    }
                } catch (error) {
                    console.error(`%c[diyibanzhu] getChapters thất bại: ${error.message}`, "color: red;");
                    return []; // Trả về mảng rỗng nếu có lỗi
                }

                console.log(`%c[diyibanzhu] Đã tải xong tất cả các trang mục lục. Tổng số chương: ${allChapters.length}`, "color: blue; font-weight: bold;");

                // Phần tạo bảng tùy chỉnh giữ nguyên
                const container = document.createElement("div");
                container.id = "diyibanzhu-chapter-container";
                container.style = "padding: 16px; border: 1px solid #ccc; border-radius: 8px; background: #f9f9f9; max-width: 800px; margin: 20px auto; box-shadow: 0 2px 5px rgba(0,0,0,0.1);";
                container.innerHTML = `<h2 style="text-align:center; color: #337ab7; margin-bottom: 15px;">📖 Danh sách chương (tải từ tất cả các trang)</h2>`;
                allChapters.forEach((chap, index) => {
                    const link = document.createElement("a");
                    link.href = chap.url; link.innerText = chap.title;
                    link.setAttribute("novel-downloader-chapter", ""); link.setAttribute("order", index + 1);
                    link.style = "display: block; padding: 8px 12px; margin: 4px 0; border-left: 4px solid #5cb85c; background-color: #fff; color: #333; text-decoration: none; border-radius: 4px; transition: background-color 0.2s, transform 0.2s;";
                    link.onmouseover = () => { link.style.backgroundColor = '#f0f0f0'; link.style.transform = 'translateX(5px)'; };
                    link.onmouseout = () => { link.style.backgroundColor = '#fff'; link.style.transform = 'translateX(0px)'; };
                    container.appendChild(link);
                });
                document.body.prepend(container);
                container.scrollIntoView({ behavior: 'smooth', block: 'start' });
                setTimeout(() => {
                    document.querySelectorAll('a[order]').forEach(a => {
                        if (!container.contains(a)) a.removeAttribute('order');
                    });
                }, 500);

                return allChapters;
            },

            deal: async function (chapter) {
                console.log(`%c[diyibanzhu Deal] Bắt đầu xử lý chương: "${chapter.title}"`, "color: purple;");

                let combinedContentHtml = '';
                let currentUrl = chapter.url;
                let pageCount = 1;

                try {
                    while (currentUrl) {
                        console.log(`%c[diyibanzhu Deal] Đang tải trang ${pageCount++} của chương...`, "color: green;");
                        const html = await this._fetchDiyibanzhuPage(currentUrl, '#nr1');
                        const doc = new DOMParser().parseFromString(html, 'text/html');

                        const nextPageLink = $(doc).find('.chapterPages span.curr').next('a');
                        let nextUrl = nextPageLink.length > 0 ? new URL(nextPageLink.attr('href'), window.location.origin).href : null;

                        const contentElement = $(doc).find('#nr1');
                        if (contentElement.length === 0) break;

                        contentElement.find('font, .chapterPages').remove();
                        const currentPageHtml = contentElement.html().trim();

                        if (combinedContentHtml === '') {
                            combinedContentHtml = currentPageHtml;
                        } else {

                            const tempDiv = $('<div>').html(combinedContentHtml);
                            tempDiv.find('br').remove();
                            const lastChar = tempDiv.text().trim().slice(-1);
                            const cleanedHtml = combinedContentHtml.replace(/(<br\s*\/?>|\s|&nbsp;)*$/i, '');
                            if (/[\u4e00-\u9fa5]/.test(lastChar)) {
                                combinedContentHtml = cleanedHtml + currentPageHtml;
                            } else {
                                combinedContentHtml = cleanedHtml + '<br><br>' + currentPageHtml;
                            }
                        }

                        if (nextUrl && Config.delayBetweenChapters > 0) {
                            console.log(`%c[diyibanzhu Deal] Chờ ${Config.delayBetweenChapters / 1000} giây trước khi tải trang tiếp theo...`, "color: orange;");
                            await new Promise(resolve => setTimeout(resolve, Config.delayBetweenChapters));
                        }
                        currentUrl = nextUrl;
                    }
                } catch (error) {
                    console.error(`%c[diyibanzhu Deal] thất bại: ${error.message}`, "color: red;");
                    throw error;
                }

                console.log("%c[diyibanzhu Deal] Đã ghép nối tất cả các trang. Bắt đầu dọn dẹp HTML...", "color: blue;");

                let finalContentHtml = combinedContentHtml;
                finalContentHtml = finalContentHtml.replace(/^\s*(作者：.*?<br\s*\/?>\s*)?(字数：.*?<br\s*\/?>\s*)?(\d{4}\/\d{2}\/\d{2}<br\s*\/?>\s*)?/i, '').trim();
                finalContentHtml = finalContentHtml.replace(/([\u4e00-\u9fa5])\s+([\u4e00-\u9fa5])/g, '$1$2');
                finalContentHtml = finalContentHtml.replace(/\s*[\r\n]+\s*/g, '');

                return {
                    title: chapter.title,
                    content: finalContentHtml
                };
            },

            chapterPrev: '.page-control a.prev',
            chapterNext: '.page-control a.next'
        },

        //https://www.novel543.com/
        {
            siteName: '稷下書院(Novel543)',
            filter: () => {
                if (window.location.host !== 'www.novel543.com') return 0;
                if (window.location.pathname.endsWith('/dir')) return 1; // Trang mục lục
                if (window.location.pathname.match(/\/\d+\/\d+_\d+.*\.html$/)) return 2; // Trang chương
                return 0; // Không phải trang hỗ trợ
            },
            infoPage: () => {
                const base = 'https://www.novel543.com';
                const path = window.location.pathname || '/';
                const infoPath = path.replace(/\/[^\/]*$/, '/');
                return base + infoPath;
            },
            title: '.media-content.info h1.title',
            writer: '.media-content.info .author',
            intro: '.media-content.info .intro',
            cover: '.media-left .cover img',
            chapter: '.chaplist ul.all > li > a',

            deal: async (chapter) => {
                const novel543RootWin = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : window;
                if (!novel543RootWin.__ND_Novel543_State__) {
                    novel543RootWin.__ND_Novel543_State__ = {
                        verifyPromise: null,
                        hasShownVerifyAlert: false,
                        verifyWindow: null,
                        popupDisabledUntil: 0,
                        hasOpenedVerifyWindow: false,
                    };
                }
                const novel543State = novel543RootWin.__ND_Novel543_State__;

                const novel543BlockedTextRe = /(請稍等[，,]?\s*正在進行安全驗證|正在進行安全驗證|請稍等[，,]?\s*正在进行安全验证|正在进行安全验证)/;
                const novel543BlockedHtmlRe = /(challenge-platform|cdn-cgi\/challenge|cf-(?:turnstile|challenge|chl)|Just a moment|Attention Required|Cloudflare)/i;

                function isNovel543BlockedHtml(html) {
                    if (!html) return true;
                    if (novel543BlockedHtmlRe.test(html) || novel543BlockedTextRe.test(html)) return true;
                    try {
                        const doc = new DOMParser().parseFromString(html, 'text/html');
                        const contentText = (doc.querySelector('.content.py-5')?.textContent || '').trim();
                        if (novel543BlockedTextRe.test(contentText)) return true;
                        const title = (doc.querySelector('title')?.textContent || '').trim();
                        if (/Just a moment|Attention Required/i.test(title)) return true;
                    } catch (e) {
                        // ignore
                    }
                    return false;
                }

                function isNovel543PageReady(html, verificationSelector) {
                    if (!html || isNovel543BlockedHtml(html)) return false;
                    if (!verificationSelector) return true;
                    try {
                        const doc = new DOMParser().parseFromString(html, 'text/html');
                        return Boolean(doc.querySelector(verificationSelector));
                    } catch (e) {
                        return false;
                    }
                }

                function tryGetNovel543HtmlFromVerifyWindow(verificationSelector) {
                    const popup = novel543State.verifyWindow;
                    if (!popup || popup.closed) return null;
                    try {
                        const popupDoc = popup.document;
                        if (!popupDoc || popupDoc.readyState !== 'complete') return null;
                        if (verificationSelector && !popupDoc.querySelector(verificationSelector)) return null;

                        const html = popupDoc.documentElement?.outerHTML || '';
                        if (!isNovel543PageReady(html, verificationSelector)) return null;
                        return html;
                    } catch (e) {
                        // cross-origin while CF redirects
                        return null;
                    }
                }

                async function ensureNovel543Verified(targetUrl, openUrl, verificationSelector) {
                    if (novel543State.verifyPromise) return novel543State.verifyPromise;

                    if (novel543State.popupDisabledUntil && Date.now() < novel543State.popupDisabledUntil) {
                        throw new Error("Novel543: Đã tạm dừng mở popup xác minh do popup vừa bị đóng. Hãy tự mở 1 trang Novel543 để xác minh rồi chạy lại.");
                    }

                    if (!novel543State.hasShownVerifyAlert) {
                        novel543State.hasShownVerifyAlert = true;
                        alert("Novel543 đang bật xác minh/Cloudflare. Một cửa sổ sẽ mở để bạn xác thực.\nHãy hoàn tất xác minh (đừng đóng cửa sổ) rồi script sẽ tự tiếp tục.");
                    }

                    novel543State.verifyPromise = new Promise((resolve, reject) => {
                        const finalOpenUrl = openUrl || targetUrl;
                        console.log(`[Novel543 Verify] Mở/reuse popup xác thực: ${finalOpenUrl}`);

                        const features = 'width=520,height=680,resizable=yes,scrollbars=yes';
                        let popup = novel543State.verifyWindow;
                        try {
                            if (!popup || popup.closed) {
                                if (novel543State.hasOpenedVerifyWindow) {
                                    novel543State.popupDisabledUntil = Date.now() + 5 * 60 * 1000;
                                    return reject(new Error("Novel543: Popup xác minh đã bị đóng. Để tránh mở tab liên tục, hãy tự mở 1 trang Novel543 để xác minh rồi chạy lại."));
                                }
                                popup = window.open(finalOpenUrl, '__ND_Novel543_Verify__', features);
                                if (popup) novel543State.hasOpenedVerifyWindow = true;
                            }
                            else popup.location.href = finalOpenUrl;
                        } catch (e) {
                            if ((!popup || popup.closed) && novel543State.hasOpenedVerifyWindow) {
                                novel543State.popupDisabledUntil = Date.now() + 5 * 60 * 1000;
                                return reject(new Error("Novel543: Popup xác minh đã bị đóng. Để tránh mở tab liên tục, hãy tự mở 1 trang Novel543 để xác minh rồi chạy lại."));
                            }
                            popup = window.open(finalOpenUrl, '__ND_Novel543_Verify__', features);
                            if (popup) novel543State.hasOpenedVerifyWindow = true;
                        }

                        novel543State.verifyWindow = popup;
                        if (!popup) return reject(new Error("Pop-up bị chặn. Hãy cho phép pop-up cho novel543.com rồi thử lại."));
                        try { popup.focus(); } catch (e) { /* ignore */ }

                        const startAt = Date.now();
                        const timeoutMs = 180000;
                        let inFlightCheck = false;

                        const timer = setInterval(() => {
                            try {
                                if (popup.closed) {
                                    clearInterval(timer);
                                    // Tránh loop mở popup vô hạn nếu user đóng popup
                                    novel543State.popupDisabledUntil = Date.now() + 5 * 60 * 1000;
                                    return reject(new Error("Cửa sổ xác thực đã bị đóng trước khi hoàn tất. Tạm dừng mở popup 5 phút."));
                                }

                                // Nếu popup đã vào được trang thật thì coi như xác minh xong (và có thể dùng html từ popup)
                                const popupHtml = tryGetNovel543HtmlFromVerifyWindow(verificationSelector);
                                if (popupHtml) {
                                    clearInterval(timer);
                                    return resolve(true);
                                }

                                // Ưu tiên check bằng fetch ở cửa sổ chính: xác minh xong thì cookie sẽ có hiệu lực
                                if (inFlightCheck) return;
                                inFlightCheck = true;
                                fetch(targetUrl, { credentials: 'include', redirect: 'follow' })
                                    .then(r => r.text().then(t => ({ status: r.status, html: t })))
                                    .then(({ status, html }) => {
                                        const blockedByStatus = status === 403 || status === 429;
                                        if (!blockedByStatus && isNovel543PageReady(html, verificationSelector)) {
                                            clearInterval(timer);
                                            // không tự close popup: tránh trường hợp browser/CF cần giữ tab
                                            resolve(true);
                                        }
                                    })
                                    .catch(() => { /* ignore transient network */ })
                                    .finally(() => { inFlightCheck = false; });
                            } catch (e) {
                                // ignore (đang chuyển trang / sandbox)
                            }

                            if (Date.now() - startAt > timeoutMs) {
                                clearInterval(timer);
                                reject(new Error(`Hết thời gian chờ xác minh (${Math.round(timeoutMs / 1000)}s). Hãy hoàn tất xác minh trong popup/tab Novel543 rồi bấm tải lại.`));
                            }
                        }, 2000);
                    }).finally(() => {
                        novel543State.verifyPromise = null;
                    });

                    return novel543State.verifyPromise;
                }

                async function fetchContentNovel543(url, verificationSelector) {
                    if (!verificationSelector) throw new Error("Cần selector để xác thực trang đã tải.");

                    const maxAttempts = 9;
                    let hasTriedVerifyPopup = false;
                    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
                        try {
                            const res = await fetch(url, { credentials: 'include', redirect: 'follow' });
                            const html = await res.text();

                            // Một số trường hợp server trả 200 nhưng content là trang “đang xác minh”.
                            const blockedByStatus = res.status === 403 || res.status === 429;
                            const blockedByHtml = isNovel543BlockedHtml(html);
                            if (!blockedByStatus && !blockedByHtml && isNovel543PageReady(html, verificationSelector)) {
                                console.log(`[Novel543 Fetch] OK (attempt ${attempt}/${maxAttempts}): ${url}`);
                                return html;
                            }

                            console.warn(`[Novel543 Fetch] Bị chặn hoặc chưa sẵn sàng (status=${res.status}, attempt ${attempt}/${maxAttempts}): ${url}`);

                            // Chỉ mở popup khi chắc chắn bị chặn bởi CF / verify stub
                            if ((blockedByStatus || blockedByHtml) && !hasTriedVerifyPopup) {
                                hasTriedVerifyPopup = true;
                                await ensureNovel543Verified(url, url, verificationSelector);
                                // Sau khi xác minh, ưu tiên lấy HTML trực tiếp từ popup (tránh trường hợp fetch vẫn bị chặn)
                                const htmlFromPopup = tryGetNovel543HtmlFromVerifyWindow(verificationSelector);
                                if (htmlFromPopup) return htmlFromPopup;

                                await new Promise(r => setTimeout(r, 1200));
                                continue;
                            }
                        } catch (err) {
                            console.warn(`[Novel543 Fetch] Lỗi fetch (attempt ${attempt}/${maxAttempts}): ${url}`, err);
                            // Lỗi mạng (ERR_NETWORK_CHANGED / Failed to fetch) không liên quan Cloudflare → chỉ retry + backoff
                            const retryDelay = Math.max(Config.delayBetweenChapters || 0, 2000);
                            await new Promise(r => setTimeout(r, retryDelay));
                            continue;
                        }

                        // Nếu đã mở popup xác minh mà fetch vẫn fail/stub, thử lấy HTML trực tiếp từ popup
                        if (hasTriedVerifyPopup) {
                            const htmlFromPopup = tryGetNovel543HtmlFromVerifyWindow(verificationSelector);
                            if (htmlFromPopup) return htmlFromPopup;
                        }

                        const retryDelay = Math.max(Config.delayBetweenChapters || 0, 1500);
                        await new Promise(r => setTimeout(r, retryDelay));
                    }

                    throw new Error(`Novel543: Không thể tải nội dung sau ${maxAttempts} lần. Hãy mở một chương trên Novel543 để xác minh rồi thử lại.`);
                }

                const fontMap = { '㟧': '二', '㠬': '丁', '㣉': '入', '㥕': '刀', '㥫': '干', '㦂': '工', '㦫': '巾', '㦱': '亡', '㦳': '之', '㦵': '已', '㦶': '弓', '㧜': '勺', '㨾': '元', '㩙': '五', '㩽': '屯', '㪏': '切', '㪶': '仁', '㪸': '化', '㫅': '父', '㫇': '今', '㫈': '凶', '㫠': '欠', '㫡': '丹', '㫦': '六', '㫧': '文', '㫯': '尺', '㮽': '未', '㰙': '巧', '㰜': '功', '㰱': '世', '㰴': '本', '㰷': '丙', '㱏': '右', '㱒': '平', '㱕': '的', '㱗': '在', '㳍': '叫', '㳎': '用', '㳒': '失', '㳓': '生', '㳔': '到', '㵑': '分', '㵒': '乎', '㵔': '令', '㵕': '成', '㵙': '句', '㹏': '主', '㹐': '市', '㹓': '年', '䀱': '百', '䀲': '同', '䀴': '而', '䃢': '行', '䋢': '里', '䋤': '回', '䌠': '加', '䑖': '制', '䗙': '去', '䗽': '好', '䘓': '因', '䛈': '然', '䛊': '政', '䛌': '社', '䛍': '事', '䛗': '重', '䜥': '新', '䜭': '明', '䥉': '原', '䥊': '利', '䥍': '但', '䦣': '向', '䦤': '道', '䭹': '公', '䭻': '系', '䭼': '很', '䭾': '者', '䮍': '直', '䮹': '程', '䯬': '果', '䯮': '象', '䲻': '毛', '䲾': '白', '䶑': '扯', '䶓': '走', '丳': '抄', '乀': '裸', '乁': '赤', '噷': '交', '噸': '密', '圙': '娼', '塿': '共', '夌': '李', '婈': '游', '婖': '集', '媱': '操', '嵞': '芽', '嵟': '花', '欜': '器', '鼶': '棒', '齂': '母', };

                let combinedHtmlContent = '';
                let currentUrl = chapter.url;
                let mainChapterTitle = chapter.title;
                let isFirstPage = true;

                while (currentUrl) {
                    console.log(`%cNovel543 Deal: Đang tải trang "${mainChapterTitle}" từ ${currentUrl}`, "color: blue;");

                    const pageHtml = await fetchContentNovel543(currentUrl, '.chapter-content > h1');
                    const doc = new window.DOMParser().parseFromString(pageHtml, 'text/html');

                    if (isFirstPage) {
                        mainChapterTitle = $(doc).find('.chapter-content > h1').text().trim().replace(/\s*\(\d+\/\d+\)$/, '') || chapter.title;
                        isFirstPage = false;
                    }

                    const contentElement = $(doc).find('.content.py-5');
                    if (!contentElement.length) {
                        console.warn("Novel543 Deal: Không tìm thấy nội dung trên trang", currentUrl);
                        break;
                    }

                    const contentText = contentElement.text().trim();
                    if (novel543BlockedTextRe.test(contentText)) {
                        throw new Error(`Novel543: Trang trả về nội dung đang xác minh (giả). Hãy xác minh xong rồi thử lại: ${currentUrl}`);
                    }

                    combinedHtmlContent += (contentElement.html() || '');

                    const nextLink = $(doc).find('.foot-nav a:contains("下一章")');
                    const nextHref = nextLink.attr('href');

                    if (nextHref && nextHref.includes('_')) {
                        const currentParts = currentUrl.match(/(\d+_\d+)(_(\d+))?\.html$/);
                        const nextParts = nextHref.match(/(\d+_\d+)(_(\d+))?\.html$/);

                        if (nextParts && currentParts && nextParts[1] === currentParts[1]) {
                            currentUrl = new URL(nextHref, currentUrl).href;
                        } else {
                            currentUrl = null;
                        }
                    } else {
                        currentUrl = null;
                    }

                    if (currentUrl && Config.delayBetweenChapters > 0) {
                        console.log(`%cNovel543 Deal: Chờ ${Config.delayBetweenChapters / 1000} giây trước khi tải trang tiếp theo...`, "color: orange;");
                        await new Promise(resolve => setTimeout(resolve, Config.delayBetweenChapters));
                    }
                }

                console.log(`%cNovel543 Deal: Đã tải xong tất cả các trang cho chương "${mainChapterTitle}". Bắt đầu giải mã...`, "color: green;");

                const tempDiv = $('<div>').html(combinedHtmlContent);
                tempDiv.find('div, span').remove();

                let textContent = tempDiv.find('p').map((index, p_element) => {
                    return $(p_element).text().trim();
                }).get().join('\n');

                for (const [obfuscated, real] of Object.entries(fontMap)) {
                    textContent = textContent.replace(new RegExp(obfuscated, 'g'), real);
                }

                // --- Xóa dòng đầu nếu trùng title ---
                let lines = textContent.split(/\r?\n/);
                if (lines.length > 0) {
                    let firstLine = lines[0].trim();
                    let cleanTitle = mainChapterTitle.trim();

                    // So sánh chính xác hoặc bỏ ký tự đặc biệt
                    if (firstLine === cleanTitle ||
                        firstLine.replace(/[^\w\u4e00-\u9fff]/g, '') === cleanTitle.replace(/[^\w\u4e00-\u9fff]/g, '')) {
                        console.log(`[Novel543] Dòng đầu content trùng title, xóa: "${firstLine}"`);
                        lines.shift(); // xóa dòng đầu
                    }
                    textContent = lines.join('\n');
                }
                if (!textContent.trim()) {
                    const tempDivRe = $('<div>').html(combinedHtmlContent);
                    tempDivRe.find('script, ins, iframe, style, span, p').remove();
                    tempDivRe.find('.gadBlock, .adBlock').remove();
                    tempDivRe.find('br').replaceWith('\n');

                    textContent = tempDivRe.text();
                    textContent = textContent.replace(/\n[ \t]+\n/g, '\n\n');
                    textContent = textContent.replace(/\n{3,}/g, '\n\n').trim();
                }

                console.log(`%cNovel543 Deal: Dọn dẹp và giải mã hoàn tất.`, "color: green;");
                return {
                    title: mainChapterTitle,
                    content: textContent
                };
            }

        },

        // https://www.ihuaben.com/
        {
            siteName: '话本小说 (ihuaben)',
            filter: () => {
                if (!/(^|\.)ihuaben\.com$/i.test(window.location.hostname)) return false;
                if (/^\/book\/\d+\/\d+\.html$/i.test(window.location.pathname)) return 2;
                if (/^\/(?:book|list)\/\d+(?:\.html)?\/?$/i.test(window.location.pathname)) return 1;
                return false;
            },

            _extractBookId: (url = window.location.href) => {
                const match = String(url || '').match(/\/(?:book|list)\/(\d+)/i);
                return match ? match[1] : '';
            },

            _fetchJson: async (url) => {
                let fetchError = null;
                try {
                    const response = await fetch(url, {
                        credentials: 'include',
                        headers: { Accept: 'application/json, text/javascript, */*; q=0.01' }
                    });
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    return await response.json();
                } catch (error) {
                    fetchError = error;
                }

                try {
                    const response = await xhr.sync(url, null, {
                        method: 'GET',
                        responseType: 'text',
                        timeout: Config.timeout
                    });
                    const text = String(response.responseText || response.response || '').trim();
                    if (!text) throw fetchError || new Error('Phản hồi rỗng');
                    try {
                        return JSON.parse(text);
                    } catch (error) {
                        const jsonp = text.match(/^[^(]*\(([\s\S]*)\)\s*;?$/);
                        if (!jsonp) throw error;
                        return JSON.parse(jsonp[1]);
                    }
                } catch (error) {
                    throw new Error(`Không gọi được API iHuaben: ${(fetchError || error).message || error}`);
                }
            },

            _normalizeMediaUrl: (url) => {
                const value = String(url || '').trim();
                if (!value) return '';
                if (/^https?:\/\//i.test(value)) return value.replace(/^http:\/\//i, 'https://');
                if (value.startsWith('//')) return `https:${value}`;
                return `https://piccn.ihuaben.com/${value.replace(/^\/+/, '')}`;
            },

            _formatContent: function (rawContent) {
                let text = Array.isArray(rawContent)
                    ? rawContent.filter(item => item != null).join('\n')
                    : String(rawContent || '');

                text = text.replace(/\[img:([^\]]+)\]/gi, (_, src) => {
                    const imageUrl = this._normalizeMediaUrl(src);
                    return imageUrl ? `[img:${imageUrl}]` : '';
                });

                if (/<\/?(?:p|div|br|span|i|a|img)\b/i.test(text) || /&(?:nbsp|amp|lt|gt|quot|#\d+);/i.test(text)) {
                    const box = document.createElement('div');
                    box.innerHTML = text;
                    box.querySelectorAll('img').forEach((img) => {
                        const imageUrl = this._normalizeMediaUrl(img.getAttribute('src') || img.getAttribute('data-src'));
                        img.replaceWith(document.createTextNode(imageUrl ? `\n[img:${imageUrl}]\n` : ''));
                    });
                    box.querySelectorAll('br').forEach(br => br.replaceWith(document.createTextNode('\n')));
                    box.querySelectorAll('p,div').forEach(el => el.appendChild(document.createTextNode('\n')));
                    text = box.textContent || '';
                }

                return text
                    .replace(/\r\n?/g, '\n')
                    .split('\n')
                    .map(line => line.trim())
                    .filter(line => line && line !== '.')
                    .map((line) => {
                        const dialogue = line.match(/^#{1,2}\s*([^\s#]+)\s+(.+)$/);
                        return dialogue ? `${dialogue[1]}：“${dialogue[2]}”` : line;
                    })
                    .join('\n\n')
                    .trim();
            },

            infoPage: () => {
                const match = window.location.href.match(/\/(?:book|list)\/(\d+)/i);
                const bookId = match ? match[1] : '';
                return bookId ? `https://www.ihuaben.com/book/${bookId}.html` : window.location.href;
            },

            title: (doc) => {
                const element = doc.querySelector('.infodetail .simpleinfo h1.text-danger, .infodetail .simpleinfo h1');
                const meta = doc.querySelector('meta[property="og:novel:book_name"], meta[property="og:title"]');
                return element && element.textContent.trim() || meta && meta.getAttribute('content') || '';
            },
            writer: (doc) => {
                const element = doc.querySelector('.infodetail .simpleinfo a.text-muted, .infodetail .simpleinfo a');
                const meta = doc.querySelector('meta[property="og:novel:author"]');
                return element && element.textContent.trim() || meta && meta.getAttribute('content') || '';
            },
            intro: (doc) => {
                const element = doc.querySelector('.infodetail .aboutbook');
                const meta = doc.querySelector('meta[property="og:description"], meta[name="description"]');
                return element && element.innerHTML || meta && meta.getAttribute('content') || '';
            },
            cover: (doc) => {
                const image = doc.querySelector('.biginfo .cover img, .cover img');
                const meta = doc.querySelector('meta[property="og:image"], meta[property="og:img"]');
                const src = image && (image.getAttribute('src') || image.getAttribute('data-src'))
                    || meta && meta.getAttribute('content');
                const value = String(src || '').split('?')[0].split('@')[0].trim();
                if (/^https?:\/\//i.test(value)) return value.replace(/^http:\/\//i, 'https://');
                if (value.startsWith('//')) return `https:${value}`;
                return value ? `https://piccn.ihuaben.com/${value.replace(/^\/+/, '')}` : '';
            },

            getChapters: async function () {
                const bookId = this._extractBookId(window.location.href);
                if (!bookId) throw new Error('iHuaben: Không tìm thấy bookId trong URL hiện tại');

                const data = await this._fetchJson(`https://www.ihuaben.com/book/chapters/${bookId}`);
                if (!data || data.code !== 0 || !Array.isArray(data.chapters) || !data.chapters.length) {
                    throw new Error('iHuaben: API không trả về danh sách chương hợp lệ');
                }

                return data.chapters.map((chapter, index) => {
                    const rawTitle = String(chapter.title || '').trim() || `Chương ${index + 1}`;
                    const title = /^第\d+[章话节卷篇]/.test(rawTitle)
                        ? rawTitle
                        : `第${index + 1}章 ${rawTitle}`;
                    return {
                        title,
                        url: `https://www.ihuaben.com/book/${bookId}/${chapter.chapterId}.html`,
                        vip: Boolean(chapter.chapterType && chapter.chapterType !== 'FREE')
                    };
                }).filter(chapter => !/\/undefined\.html$/.test(chapter.url));
            },

            deal: async function (chapter) {
                const match = String(chapter && chapter.url || '').match(/\/book\/(\d+)\/(\d+)\.html/i);
                if (!match) throw new Error(`iHuaben: URL chương không hợp lệ: ${chapter && chapter.url || ''}`);

                const data = await this._fetchJson(
                    `https://www.ihuaben.com/book/app/chapter?bookId=${encodeURIComponent(match[1])}&chapterId=${encodeURIComponent(match[2])}`
                );
                const chapterData = data && data.chapter;
                if (!data || data.code !== 0 || !chapterData) {
                    throw new Error(`iHuaben: API không trả về chương ${match[2]}`);
                }

                const marks = chapterData.marks && typeof chapterData.marks === 'object' ? chapterData.marks : {};
                const content = this._formatContent(
                    chapterData.content || marks.content || marks.contentText || marks.content_text || ''
                );
                if (!content) throw new Error(`iHuaben: Nội dung chương ${match[2]} rỗng hoặc chưa được cấp quyền`);

                return {
                    title: String(chapterData.title || chapter.title || '').trim(),
                    content
                };
            }
        },

        { // https://sangtacviet.com/truyen/ | https://sangtacviet.app/truyen/
            siteName: 'Sáng Tác Việt (API Chapter List)',
            // Nhận diện trang tổng quan truyện
            url: '://sangtacviet\\.(?:com|app)/truyen/[^/]+/\\d+/\\d+/',
            filter: () => {
                if (/^(.+\.)?sangtacviet\.(com|app)$/i.test(window.location.hostname) && window.location.pathname.match(/^\/truyen\/[^/]+\/\d+\/\d+\/$/) && $('#book_name2').length) {
                    return 1; // Chỉ cần nhận diện trang truyện
                }
                return 0;
            },

            // Thông tin sách vẫn lấy từ HTML trang truyện
            title: '#oriname', // Tên gốc tiếng Trung
            writer: 'i.cap > h2', // Tác giả
            intro: '#book-sumary > span', // Tóm tắt
            cover: '#thumb-prop', // Bìa

            _getBookInfoFromQIDIAN: async (novelId) => {
                const apiUrl = `https://www.qidian.com/book/${novelId}/`;
                console.log("STV getChapters: Đang gọi API QIDIAN...");

                try {
                    // respone = HTML string đầy đủ
                    const respone = await fetchPageContent(apiUrl, 'p#book-intro-detail');
                    const $doc = $(respone);

                    // 1Tiêu đề
                    const title = $doc.find('.book-info h1#bookName').text().trim() || '';

                    //  Tên tác giả
                    const writer = $doc.find('.author-intro a.writer-name').text().trim() || '';

                    // Ảnh bìa
                    let cover = '';
                    let rawCover = $doc.find('.book-author img').attr('src') || '';

                    if (rawCover) {
                        // //bookcover.yuewen.com/qdbimg/349573/1046577011/600.webp
                        // -> https://bookcover.yuewen.com/qdbimg/349573/1046577011
                        cover = rawCover
                            .replace(/^\/\//, 'https://')
                            .replace(/\/\d+(?:\.\w+)?$/, '');
                    }

                    //  作品属性：.book-info p.book-attribute
                    let attrText = $doc.find('.book-info p.book-attribute').text().trim();
                    if (attrText) {
                        // gom khoảng trắng cho gọn
                        attrText = attrText.replace(/\s+/g, ' ');
                    }
                    const attrSection = attrText ? `作品属性：${attrText}` : '';

                    // 作品简介：#book-intro-detail (giữ xuống dòng)
                    let introHtml = $doc.find('.intro-detail p#book-intro-detail').html() || '';
                    let introMain = '';

                    if (introHtml) {
                        introMain = introHtml
                            .replace(/&lt;/g, '<')
                            .replace(/&gt;/g, '>')
                            .replace(/&amp;/g, '&')
                            .replace(/<br\s*\/?>/gi, '\n')
                            .replace(/<[^>]+>/g, '')
                            .replace(/\n{2,}/g, '\n')
                            .trim();
                    }

                    if (introMain) {
                        introMain = `作品简介：${introMain}`;
                    }

                    // 作品标签：.intro-honor-label p.all-label a
                    const tags = $doc
                        .find('.intro-honor-label p.all-label a')
                        .map((i, el) => $(el).text().trim())
                        .get()
                        .filter(Boolean);

                    const tagSection = tags.length
                        ? `作品标签：${tags.join(', ')}`
                        : '';

                    //  Gộp intro tổng
                    const intro = [attrSection, introMain, tagSection, `Link cover: ${cover}`]
                        .filter(Boolean)
                        .join('\n\n');

                    // Lưu vào Storage + fill form
                    Storage.book = Storage.book || {};
                    if (title) Storage.book.title = title;
                    if (writer) Storage.book.writer = writer;
                    if (intro) Storage.book.intro = intro;
                    if (cover) Storage.book.cover = cover;

                    if (title) ndUI$('.novel-downloader-v3 input[name="title"]').val(title);
                    if (writer) ndUI$('.novel-downloader-v3 input[name="writer"]').val(writer);
                    if (intro) ndUI$('.novel-downloader-v3 input[name="intro"]').val(intro);
                    if (cover) ndUI$('.novel-downloader-v3 input[name="cover"]').val(cover);

                    // console.log('[QIDIAN] Lấy info xong:', {
                    //     title,
                    //     writer,
                    //     cover,
                    //     introPreview: intro.slice(0, 100) + (intro.length > 100 ? '...' : '')
                    // });
                } catch (err) {
                    console.error("Lỗi lấy info từ QIDIAN:", err);
                }
            },


            _getBookInfoFromJJWXC: async (novelId) => {
                const apiUrl = `https://app.jjwxc.net/androidapi/novelbasicinfo?novelId=${novelId}`;

                await new Promise((resolve, reject) => {
                    GM_xmlhttpRequest({
                        method: "GET",
                        url: apiUrl,
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Linux; Android 10; Mobile) Chrome/90.0.0.0 Mobile Safari/537.36'
                        },
                        onload: function (res) {
                            try {
                                const doc = JSON.parse(res.responseText);
                                const name = doc.novelName?.trim();
                                const author = doc.authorName?.trim();
                                const tags = doc.novelTags?.trim();
                                // Hàm kiểm tra URL có trả về ảnh không
                                function checkImageUrlValid(url) {
                                    return new Promise((resolve) => {
                                        GM_xmlhttpRequest({
                                            method: 'HEAD',
                                            url: url,
                                            onload: (res) => {
                                                const contentType = res.responseHeaders.match(/content-type:\s*([^\r\n]+)/i)?.[1] || '';
                                                resolve(res.status === 200 && contentType.startsWith('image/'));
                                            },
                                            onerror: () => resolve(false),
                                            ontimeout: () => resolve(false)
                                        });
                                    });
                                }

                                // Xử lý ảnh cover
                                async function processCover(novelCover) {
                                    if (!novelCover) return '';

                                    const coverRaw = novelCover;
                                    const modifiedCover = coverRaw
                                        .replace(/_[0-9]+_[0-9]+(?=\.jpg)/, '')
                                        .replace(/\.jpg.*/i, '.jpg');

                                    const isValid = await checkImageUrlValid(modifiedCover);
                                    return isValid ? modifiedCover : coverRaw;
                                }

                                let intro = doc.novelIntro || '';
                                intro = intro
                                    .replace(/&lt;/g, "<")
                                    .replace(/&gt;/g, ">")
                                    .replace(/<br\s*\/?>/gi, '\n')
                                    .replace(/\n{2,}/g, '\n')
                                    .trim();

                                Storage.book = Storage.book || {};
                                Storage.book.title = name || Storage.book.title;
                                Storage.book.writer = author || Storage.book.writer;
                                Storage.book.intro = intro || Storage.book.intro;
                                processCover(doc.novelCover).then((cover) => {
                                    Storage.book.cover = cover;
                                    ndUI$('.novel-downloader-v3 input[name="cover"]').val(cover);
                                });

                                if (name) ndUI$('.novel-downloader-v3 input[name="title"]').val(name);
                                if (author) ndUI$('.novel-downloader-v3 input[name="writer"]').val(author);
                                if (intro) ndUI$('.novel-downloader-v3 input[name="intro"]').val(intro);

                                resolve();
                            } catch (err) {
                                console.error("Lỗi parse JSON JJWXC novelbasicinfo:", err, res.responseText);
                                reject(err);
                            }
                        },
                        onerror: reject
                    });
                });
            },

            getChapters: async (doc) => {
                const novelMatch = window.location.pathname.match(/truyen\/([^/]+)\/\d+\/(\d+)\//);
                if (!novelMatch) {
                    console.error("STV API ChapterList Error: Không thể lấy bookid/sourceId từ URL.");
                    return [];
                }
                const sourceId = novelMatch[1];
                const bookId = novelMatch[2];
                const stvBase = /^(.+\.)?sangtacviet\.app$/i.test(window.location.hostname) ? 'https://sangtacviet.app' : 'https://sangtacviet.com';
                if (sourceId === 'qidian') {
                    try {
                        await Rule.special.find(r => r.siteName.startsWith('Sáng Tác Việt (API Chapter List)'))._getBookInfoFromQIDIAN(bookId);
                        console.log("STV getChapters: Gọi API QIDIAN thành công.");
                    } catch (jjwxcError) {
                        console.warn("STV getChapters: Lỗi khi gọi API QIDIAN (bỏ qua):", jjwxcError);
                        // Bỏ qua lỗi và tiếp tục, không dừng script
                    }
                }

                if (sourceId === 'jjwxc') {
                    try {
                        console.log("STV getChapters: Đang gọi API JJWXC...");
                        await Rule.special.find(r => r.siteName.startsWith('Sáng Tác Việt (API Chapter List)'))._getBookInfoFromJJWXC(bookId);
                        console.log("STV getChapters: Gọi API JJWXC thành công.");
                    } catch (jjwxcError) {
                        console.warn("STV getChapters: Lỗi khi gọi API JJWXC (bỏ qua):", jjwxcError);
                        // Bỏ qua lỗi và tiếp tục, không dừng script
                    }
                }


                const apiUrl = `${stvBase}/index.php`;
                const payload = `ngmar=chapterlist&h=${sourceId}&bookid=${bookId}&sajax=getchapterlist`;
                const refererUrl = window.location.href;

                try {
                    const response = await fetch(apiUrl, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded',
                            'Referer': refererUrl,
                        },
                        body: payload,
                    });

                    if (!response.ok) {
                        console.error(`%cSTV getChapters Error: Fetch thất bại, Status: ${response.status}`, "color: red;");
                        return [];
                    }

                    const responseText = await response.text();
                    const jsonData = JSON.parse(responseText);

                    if (jsonData && jsonData.code === 1 && (jsonData.oridata || jsonData.data)) {
                        const chapters = [];

                        let oriDataChapters = jsonData.oridata ? jsonData.oridata.split('-//-') : [];
                        let translatedChapters = jsonData.data ? jsonData.data.split('-//-') : [];

                        if (oriDataChapters[0] && oriDataChapters[0].split('-/-').length < 3) oriDataChapters.shift();
                        if (translatedChapters[0] && translatedChapters[0].split('-/-').length < 3) translatedChapters.shift();

                        const isUsingTranslatedAsFallback = oriDataChapters.length === 0 && translatedChapters.length > 0;
                        if (isUsingTranslatedAsFallback) {
                            oriDataChapters = translatedChapters;
                            console.log("Không phát hiện tiêu đề tiếng Trung, sử dụng cấu trúc tiêu đề thay thế: 第{order}章");
                        }

                        const chapterLinksOnPage = $('#chaptercontainerinner a.listchapitem', doc);
                        let linkIndex = 0;

                        for (let i = 0; i < oriDataChapters.length; i++) {
                            const oriParts = oriDataChapters[i].split('-/-');
                            if (oriParts.length < 3) continue;

                            const chapterId = oriParts[1];
                            let chapterTitleOri = isUsingTranslatedAsFallback ? `第${i + 1}章` : oriParts[2].trim();

                            const correspondingLink = chapterLinksOnPage.eq(linkIndex++); // dùng trước để tô màu luôn

                            let shouldSkip = false;
                            if (sourceId === 'jjwxc') {
                                const currentMatch = chapterTitleOri.match(/^\[(\d+)\]/);
                                const next = oriDataChapters[i + 1];
                                const nextTitle = next?.split('-/-')[2]?.trim();
                                const nextMatch = nextTitle?.match(/^\[(\d+)\]/);

                                if (currentMatch && nextMatch && currentMatch[1] === nextMatch[1]) {
                                    console.log(`%cSTV getChapters: Bỏ chương [${currentMatch[1]}] hiện tại, giữ chương sau`, "color: orange;");
                                    shouldSkip = true;

                                    // Tô màu nhưng không thêm vào danh sách chương
                                    if (correspondingLink.length > 0) {
                                        correspondingLink.css('background-color', '#fce4ec'); // hoặc màu gì đó nổi bật
                                        correspondingLink.attr('data-note', 'bỏ do trùng số [n]');
                                    }

                                    continue; // bỏ push vào chapters
                                }

                                // Nếu không skip thì xóa [n] khỏi tiêu đề
                                if (currentMatch) {
                                    chapterTitleOri = chapterTitleOri.replace(/^\[\d+\]/, '').trim().replace(/ /g, '').replace(':', ' ');
                                }
                            }

                            // Nếu không skip, xử lý như bình thường
                            if (correspondingLink.length > 0) {
                                correspondingLink.attr('novel-downloader-chapter', '');
                                correspondingLink.attr('order', chapters.length + 1);
                            }

                            if (chapterId && chapterTitleOri && !isNaN(parseInt(chapterId))) {
                                const stvUrl = `${stvBase}/truyen/${sourceId}/1/${bookId}/${chapterId}/`;
                                chapters.push({
                                    title: chapterTitleOri,
                                    url: `#stv-api-chapter-${chapterId}`,
                                    bookId: bookId,
                                    chapterId: chapterId,
                                    sourceType: sourceId,
                                    stvBase: stvBase,
                                    stvUrl: stvUrl,
                                });
                            } else {
                                console.warn("STV getChapters Warn: Bỏ qua dòng dữ liệu chương không hợp lệ:", oriDataChapters[i]);
                            }
                        }

                        console.log(`STV getChapters: Đã xử lý ${chapters.length} chương từ API.`);
                        return chapters;
                    } else {
                        console.error(`%cSTV getChapters Error: API không trả về dữ liệu hợp lệ. Code: ${jsonData?.code}`, "color: red;", jsonData);
                        return [];
                    }
                } catch (error) {
                    console.error(`%cSTV getChapters Error: Lỗi fetch hoặc parse JSON:`, "color: red;", error);
                    return [];
                }
            },

            deal: async (chapter) => {
                // --- Hàm sleep ---
                function sleep(ms) {
                    return new Promise(resolve => setTimeout(resolve, ms));
                }
                // --- Thời gian chờ sau khi mở tab mới (ms) ---
                const delayAfterOpenTab = 10000;//hờ 7 giây, có thể điều chỉnh
                const bookId = chapter.bookId;
                const chapterId = chapter.chapterId;
                const sourceType = chapter.sourceType;
                if (!bookId || !chapterId || !sourceType) {
                    console.error("STV Deal Error: Thiếu ID chương/sách/nguồn.", chapter);
                    return { content: "", error: "Lỗi nội bộ: Thiếu ID." };
                }

                const chuyen_doi = { /* ... bảng chuyển đổi ... */
                    'lai': '来', 'tựu': '就', 'nhĩ': '你', 'nhi': '而', 'khởi': '起', 'môn': '们',
                    'đáo': '到', 'giá': '这', 'là': '是', 'thập': '什', 'thuyết': '说', 'tự': '自',
                    'hoàn': '还', 'quá': '过', 'thả': '且', 'kinh': '经',
                    'dĩ': '已', 'toán': '算', 'tưởng': '想', 'chẩm': '怎', 'ngận': '很', 'đa': '多',
                    'nhất': '一', 'hạ': '下', 'kỷ': '己', 'yêu': '么',
                    // ... thêm nữa ...
                };
                // const chuyen_doi = {
                //     'tới': '来',
                //     'liền': '就',
                //     'ngươi': '你',
                //     'mà': '而',
                //     'dậy': '起',
                //     'các': '们',
                //     'đến': '到',
                //     'này': '这',
                //     'là': '是',
                //     'gì': '什',
                //     'nói': '说',
                //     'chính': '自',
                //     'vẫn': '还',
                //     'đã': '过',
                //     'và': '且',
                //     'từng': '经',
                //     'tính': '算',
                //     'nghĩ': '想',
                //     'sao': '怎',
                //     'rất': '很',
                //     'nhiều': '多',
                //     'một': '一',
                //     'xuống': '下',
                //     'mình': '己',
                //     'gì': '么',
                //     'hắn': '他',
                //     'nàng': '她',
                //     'nó': '它',
                //     'bọn hắn': '他们',
                // };
                const punctuation_map = { /* ... bảng dấu câu ... */
                    '，': '，', ',': '，', '.......': '……', '......': '……', '.....': '……', '....': '…', '...': '…', '..': '…', '.': '。', '。': '。', '！': '！', '!': '！', '？': '？', '?': '？',
                    '：': '：', ':': '：', '；': '；', ';': '；', '“': '“', '”': '”', '"': '"',
                    '‘': '‘', '’': '’', "'": "'", '（': '（', '(': '（', '）': '）', ')': '）',
                    '…': '…', '—': '—', '-': '—', '《': '《', '》': '》',
                    //'『': '“', '』': '”',
                };

                const special_mappings = {
                    'dĩ tiền': '以前',
                    'tự kỷ': '自己',
                    'cánh nhiên': '竟然',
                    'nghi hoặc': '疑惑',
                };
                const debugLog = [];
                Storage.book = Storage.book || {};
                Storage.book.debugLog = Storage.book.debugLog || [];

                const stvBase = chapter.stvBase || (/^(.+\.)?sangtacviet\.app$/i.test(window.location.hostname) ? 'https://sangtacviet.app' : 'https://sangtacviet.com');
                const apiUrl = `${stvBase}/index.php`;
                const payload = `bookid=${bookId}&h=${sourceType}&c=${chapterId}&ngmar=readc&sajax=readchapter&sty=1&exts=`;
                const chapterWebUrl = chapter.stvUrl || `${stvBase}/truyen/${sourceType}/1/${bookId}/${chapterId}/`;
                let retryAttempted = false; // Cờ để chỉ thử lại một lần
                /// auto captcha review
                let captchaShouldStop = false;

                async function forceReloadTab(captchaTab) {
                    if (captchaTab && !captchaTab.closed) {
                        console.warn('[Auto Captcha] Đang reload tab xác minh...');
                        captchaTab.location.reload();
                    }
                }
                /// captcha
                async function waitForCaptchaAndRetry(attemptApiCallFunc, chapterId, chapterWebUrl) {
                    const retryDelay = 10000;
                    const maxAttempts = 10;
                    captchaShouldStop = false;

                    console.log(`%cSTV Deal (Chương ${chapterId}): Mở tab captcha mini...`, "color: orange;");
                    let captchaTab = window.open(
                        chapterWebUrl,
                        '_blank',
                        'width=400,height=600,left=200,top=150,toolbar=no,menubar=no,scrollbars=yes,resizable=yes'
                    );

                    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
                        console.log(`🌀 Thử lại API lần ${attempt}/${maxAttempts}`);
                        await sleep(retryDelay);

                        try {
                            const result = await attemptApiCallFunc();
                            if (result.content) {
                                console.log(`✅ Captcha OK! Đã lấy được nội dung chương.`);
                                captchaShouldStop = true;
                                if (captchaTab && !captchaTab.closed) captchaTab.close();
                                return result;
                            }
                        } catch (error) {
                            console.warn(`❌ API fail lần ${attempt}: ${error.message}`);
                            if (error.message.includes('xác nhận')) {
                                // 👉 Nếu đến lần 2 mà vẫn chưa xong, thử reload tab
                                if (attempt === 2 && captchaTab && !captchaTab.closed) {
                                    console.warn(`🌀 Reload lại tab captcha...`);
                                    captchaTab.location.reload();
                                }
                            }
                        }
                    }

                    captchaShouldStop = true;
                    if (captchaTab && !captchaTab.closed) captchaTab.close();
                    throw new Error("Quá thời gian chờ xác nhận captcha!");
                }

                // --- Hàm con để thực hiện gọi API và xử lý nội dung ---
                async function attemptApiCall() {
                    console.log(`%cSTV Deal (Chương ${chapterId}): ${retryAttempted ? 'Thử lại' : 'Lần đầu'} gọi API FETCH...`, retryAttempted ? "color: orange;" : "color: purple;");
                    console.log(`API: ${apiUrl}`);
                    const response = await fetch(`${apiUrl}?${payload}`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded',
                            // Sử dụng URL trang chương làm Referer
                            'Referer': chapterWebUrl,
                        },
                        body: null,
                    });
                    //console.log("ND: ", response.text());

                    // Kiểm tra lỗi HTTP
                    if (!response.ok) {
                        throw new Error(`Fetch thất bại, Status: ${response.status}`); // Ném lỗi để catch bên ngoài xử lý retry
                    }

                    const responseText = await response.text();
                    let jsonData;
                    try {
                        jsonData = JSON.parse(responseText);
                    } catch (e) {
                        console.error(`%cSTV Deal (Chương ${chapterId} Error): Phản hồi không phải JSON hợp lệ.`, "color: red;", responseText);
                        throw new Error("Phản hồi API không phải JSON"); // Ném lỗi
                    }

                    // Kiểm tra lỗi logic từ API STV
                    if (!jsonData || jsonData.code !== "0" || typeof jsonData.data === 'undefined') {
                        console.error(`%cSTV Deal (Chương ${chapterId} Error): API trả về lỗi. Code: ${jsonData?.code}`, "color: red;", jsonData);
                        throw new Error(`Lỗi API STV (Code: ${jsonData?.code || 'N/A'}) - ${jsonData?.err || 'Dữ liệu không hợp lệ'}`); // Ném lỗi
                    }

                    console.log(`%cSTV Deal (Chương ${chapterId}): Parse JSON thành công. Code: ${jsonData?.code}`, "color: purple;");
                    if (jsonData && jsonData.code === "0" && typeof jsonData.data !== 'undefined') {
                        let rawHtmlContent = jsonData.data;
                        const chapterTitle = chapter.title;
                        rawHtmlContent = rawHtmlContent.trim();

                        // === CHÈN CODE XỬ LÝ MODEL ===
                        // Chỉ gọi hàm mới, không cần sourceType nếu server tự xử lý
                        console.log(`[Model Client Call] Bắt đầu xử lý model cho chương ${chapterId}...`);
                        try {
                            const chapterContext = {
                                chapterId: chapterId,
                                chapterTitle: chapter.title // Lấy title gốc
                            };
                            // Gọi hàm đã sửa, chỉ cần rawHtml và context
                            rawHtmlContent = await processJjwxcTagsWithModel(rawHtmlContent, sourceType, chapterContext); // sourceType có thể bỏ nếu server ko dùng
                            console.log(`[Model Client Call] Xử lý model hoàn tất cho chương ${chapterId}.`);
                        } catch (modelError) {
                            console.error(`[Model Client Call] Lỗi nghiêm trọng khi chạy processJjwxcTagsWithModel cho chương ${chapterId}:`, modelError);
                            // rawHtmlContent sẽ giữ nguyên giá trị gốc nếu có lỗi
                        }
                        // === KẾT THÚC CHÈN CODE ===

                        // *** BƯỚC 2: TẠO DANH SÁCH NODE (Đã sửa xử lý <p>) ***
                        const nodes = [];
                        const tempDiv = document.createElement('div');
                        tempDiv.innerHTML = rawHtmlContent;
                        function processChildNodes(element) {
                            element.childNodes.forEach(node => {
                                if (node.nodeType === Node.TEXT_NODE) {
                                    let processedText = node.textContent;
                                    for (const vietPunc in punctuation_map) {
                                        processedText = processedText.replace(new RegExp(vietPunc.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'), 'g'), punctuation_map[vietPunc]);
                                    }
                                    nodes.push({ type: 'text', text: processedText });
                                } else if (node.nodeType === Node.ELEMENT_NODE) {
                                    if (node.tagName === 'I' && node.hasAttribute('t')) {
                                        nodes.push({
                                            type: 'word',
                                            h: (node.getAttribute('h') || '').toLowerCase(),
                                            t: node.getAttribute('t') || '',
                                            v: node.getAttribute('v') || '',
                                            inner: node.textContent || ''
                                        });
                                    } else if (node.tagName === 'P') {
                                        processChildNodes(node);
                                        nodes.push({ type: 'newline' });
                                    } else if (node.tagName === 'BR') {
                                        nodes.push({ type: 'newline' });
                                    } else if (node.tagName !== 'SPAN') {
                                        processChildNodes(node);
                                    }
                                }
                            });
                        }
                        processChildNodes(tempDiv);

                        // *** BƯỚC 3 & 4: XỬ LÝ NODE WORD VÀ NỐI KẾT QUẢ ***
                        let finalChineseText = "";
                        for (const node of nodes) {
                            if (node.type === 'text') {
                                const textContent = node.text;
                                if (!/[a-zA-Z]/.test(textContent)) {
                                    // Không có chữ Anh -> là dấu câu, khoảng trắng thừa -> Xóa hết whitespace
                                    finalChineseText += textContent.replace(/ /g, '');
                                } else {
                                    // Có chữ Anh -> là câu tiếng Anh -> Giữ nguyên
                                    finalChineseText += textContent;
                                }
                            } else if (node.type === 'newline') {
                                finalChineseText += '\n';
                            } // Xử lý node 'word'
                            else if (node.type === 'word') {
                                const t_raw = node.t || ''; // Lấy 't' (đã được model điền)

                                // (Yêu cầu 3) Xuất ra như thường (dùng 't')
                                if (t_raw.trim()) {
                                    // Nếu 't' CÓ nội dung (do STV gốc, STV API, hoặc Model điền)
                                    // -> DÙNG LUÔN 't'
                                    finalChineseText += t_raw.replace(/[ \t]+/g, '');
                                } else {
                                    // Nếu 't' VẪN RỖNG (tất cả API đều fail)
                                    // -> Fallback cuối cùng là dùng chữ Việt (gây dính chùm)
                                    console.warn(`[Fallback] Node word thiếu 't': v='${node.v}', i='${node.inner}'. Bỏ qua từ này.`);
                                    finalChineseText += ''; // Dùng chữ Việt
                                    // console.error(`STV Deal (Chương ${chapterId} Error): Thiếu chữ tiếng Trung, không thể tải xuống!`);
                                    // return { content: "", title: chapterTitle };
                                }

                                // ---- TOÀN BỘ LOGIC BÙ TỪ CŨ (h_parts, chuyen_doi, ...) ĐÃ BỊ XÓA ----

                            } // Kết thúc else if (node.type === 'word') - ĐÃ SỬA

                        } // Kết thúc vòng lặp nodes

                        // *** BƯỚC 5: DỌN DẸP VÀ TRẢ VỀ ***
                        finalChineseText = finalChineseText.replace(/\n+/g, '\n').replace(/\?\s*\?/g, '?').trim().replace('Vì vấn đề nội dung， nguồn này không hỗ trợ xem văn bản gốc。', '').replace('Bạn đang xem văn bản gốc chưa dịch， có thể kéo xuống cuối trang để chọn bản dịch。', '').replace('————————！！————————', '\n---------\n作者留言：\n').replace('————————', '---------');
                        console.log(`%cSTV Deal (Chương ${chapterId}): Tái tạo text gốc hoàn tất.`, "color: green;");
                        Storage.book.debugLog.push(...debugLog);
                        return { content: finalChineseText, title: chapterTitle };

                    } else {
                        console.error(`%cSTV Deal (Chương ${chapterId} Error): API trả về lỗi (FETCH). Code: ${jsonData?.code}`, "color: red;", jsonData);
                        return { content: "", error: `Lỗi API STV (Code: ${jsonData?.code || 'N/A'}) - ${jsonData?.err || ''}` };
                    }
                }

                try {
                    return await attemptApiCall();
                } catch (error) {
                    if (!retryAttempted) {
                        retryAttempted = true;
                        return await waitForCaptchaAndRetry(attemptApiCall, chapterId, chapterWebUrl);
                    } else {
                        console.error(`STV Deal (Chương ${chapterId} Error): Đã thử lại nhưng vẫn thất bại`);
                        return { content: "", error: `Lỗi STV sau khi thử lại: ${error.message}` };
                    }
                }

            },
            // Không cần content và elementRemove vì deal trả về raw HTML để xử lý sau
            // content: ...,
            // elementRemove: ...,
            // Bổ sung hàm để xử lý tải file debug
            onComplete: async (chapters) => { // Sử dụng hàm onComplete có sẵn của script gốc
                // (Code xử lý tải file epub/text/zip gốc ở đây...)

                console.log("NovelDownloader: onComplete được gọi.");
                // Kiểm tra và tải file debug nếu có log
                if (Storage.book.debugLog && Storage.book.debugLog.length > 0) {
                    console.log(`STV Debug: Có ${Storage.book.debugLog.length} lỗi cần ghi vào file.`);
                    const title = Storage.book.title || chapters[0]?.title || 'Unknown';
                    const debugContent = `Log lỗi bù từ cho truyện: ${title}\nChương: ${chapters.map(c => c.chapterId || '?').join(', ')}\n------------------------------------\n`
                        + Storage.book.debugLog.join('\n');
                    const blob = new window.Blob([debugContent], { type: 'text/plain;charset=utf-8' });
                    // Gọi hàm download gốc của script (nếu có) hoặc saveAs
                    download(blob, `${title}_debug.txt`); // Giả sử có hàm download global
                    delete Storage.book.debugLog; // Xóa log sau khi tải
                } else {
                    console.log("STV Debug: Không có lỗi bù từ nào được ghi nhận.");
                }
                // === XỬ LÝ LOG DỰ ĐOÁN TỪ MODEL ===
                const modelPredictionsLog = Storage.book.modelPredictionsLog || [];

                if (modelPredictionsLog.length > 0) {
                    console.log(`[Model Log] ${modelPredictionsLog.length} dự đoán đã được thực hiện bởi model. Đang tạo file log...`);
                    const title = Storage.book.title || 'Unknown_Book';
                    let logContent = `Log các dự đoán CỦA MODEL (Bỏ qua 32k/Fallback) cho truyện: ${title}\n`;
                    logContent += `Nguồn: ${modelPredictionsLog[0]?.source || 'jjwxc'}\n`;
                    logContent += `Định dạng: [Chương ID] Input (p | v | i | t_gốc) => Model Output (t_predicted)\n`;
                    logContent += "----------------------------------------------------------------------------------\n";

                    modelPredictionsLog.forEach(pred => {
                        // Đảm bảo chỉ log nếu source là 'model' (dù đã lọc ở trên, cẩn thận vẫn hơn)
                        if (pred.source === 'model') {
                            logContent += `[${pred.chapterId || '?'} - ${pred.chapterTitle || '(chưa có)'}] P:'${pred.p || ''}' | V:'${pred.v || ''}' | I:'${pred.i || ''}' | T_gốc:'${pred.t_original || ''}' => T_predicted:'${pred.t_predicted || '(empty)'}'\n`;
                        }
                    });

                    const blob = new window.Blob([logContent], { type: 'text/plain;charset=utf-8' });
                    download(blob, `${title}_model_predictions.txt`);
                    console.log(`[Model Log] Đã tạo file ${title}_model_predictions.txt`);

                    delete Storage.book.modelPredictionsLog;

                } else {
                    console.log("[Model Log] Không có dự đoán nào từ model (source='model') được ghi nhận.");
                }

            },
        },
        { // https://www.jjwxc.net
            siteName: '晋江文学城',
            filter: () => {
                const href = window.location.href;
                if (href.match(/www\.jjwxc\.net\/onebook\.php\?novelid=\d+(?:[#&?].*)?$/) && !href.match(/[?&]chapterid=\d+/)) return 1;
                if (href.match(/www\.jjwxc\.net\/onebook\.php\?novelid=\d+&chapterid=\d+/)) return 2;
                return 0;
            },
            title: (doc) => $('#oneboolt .bigtext, [itemprop="name"]', doc).first().text().trim(),
            writer: (doc) => $('#oneboolt h2 > a, #oneboolt > .noveltitle > span > a, [itemprop="author"]', doc).first().text().trim(),
            intro: '#novelintro, [itemprop="description"]',
            cover: '.noveldefaultimage, [itemprop="image"]',
            volume: '.volumnfont',

            getChapters: async (doc) => {
                const parseIds = (value) => {
                    const raw = String(value || '');
                    try {
                        const url = new URL(raw, window.location.href);
                        const novelId = url.searchParams.get('novelid') || url.searchParams.get('novelId');
                        const chapterId = url.searchParams.get('chapterid') || url.searchParams.get('chapterId');
                        if (novelId && chapterId) return { novelId, chapterId };
                    } catch (error) {
                        // Some JJWXC VIP rel values are partial query strings; fall back to regex below.
                    }
                    const novelId = raw.match(/[?&]novelid=(\d+)/i)?.[1];
                    const chapterId = raw.match(/[?&]chapterid=(\d+)/i)?.[1];
                    return novelId && chapterId ? { novelId, chapterId } : {};
                };
                const normalizeUrl = (novelId, chapterId) => `https://www.jjwxc.net/onebook.php?novelid=${novelId}&chapterid=${chapterId}`;
                const chapters = [];
                const trList = Array.from(doc.querySelectorAll('#oneboolt > tbody > tr, #oneboolt tbody tr'));
                let sectionName = null;
                let order = 0;

                if (!trList.length && doc.querySelector('div#oneboolt')) {
                    const ids = parseIds(window.location.href);
                    if (ids.novelId && ids.chapterId) {
                        return [{
                            title: doc.querySelector('div#oneboolt h2')?.textContent?.trim() || document.title,
                            url: normalizeUrl(ids.novelId, ids.chapterId),
                            novelId: ids.novelId,
                            chapterId: ids.chapterId,
                            vip: false,
                            isVip: false,
                            isVIP: false
                        }];
                    }
                }

                trList.forEach((tr) => {
                    if (tr.getAttribute('bgcolor')) {
                        sectionName = tr.querySelector('b.volumnfont, .volumnfont')?.textContent?.trim() || sectionName;
                        return;
                    }
                    if (!tr.getAttribute('itemprop') && !tr.querySelector('td:nth-child(2)')) return;
                    const td = tr.querySelector('td:nth-child(2)');
                    const link = td?.querySelector('a:nth-child(1), a[itemprop="url"], a[id^="vip_"]');
                    order += 1;
                    if (!link && (td?.textContent || '').trim() === '[锁]') {
                        chapters.push({
                            title: '[锁]',
                            url: `${window.location.href}#locked-${order}`,
                            volume: sectionName,
                            vip: true,
                            isVip: true,
                            isVIP: true,
                            locked: true
                        });
                        return;
                    }
                    if (!link) return;
                    const isVip = Boolean(
                        link.getAttribute('onclick')
                        || link.id?.startsWith('vip_')
                        || /onebook_vip\.php/i.test(link.getAttribute('rel') || '')
                    );
                    const rawUrl = link.getAttribute('rel') || link.getAttribute('href') || '';
                    const absoluteRawUrl = Rule.helpers.absoluteUrl(rawUrl, window.location.href);
                    const ids = parseIds(absoluteRawUrl);
                    const title = (link.textContent || td?.textContent || '').trim().replace(/\[VIP\]$/, '').trim();
                    if (!ids.novelId || !ids.chapterId) {
                        console.warn('[JJWXC] Bỏ qua chương không lấy được ID:', rawUrl);
                        return;
                    }
                    link.setAttribute('novel-downloader-chapter', isVip ? 'vip' : '');
                    link.setAttribute('order', String(chapters.length + 1));
                    chapters.push({
                        title,
                        url: normalizeUrl(ids.novelId, ids.chapterId),
                        novelId: ids.novelId,
                        chapterId: ids.chapterId,
                        volume: sectionName,
                        vip: isVip,
                        isVip,
                        isVIP: isVip,
                        locked: false
                    });
                });

                console.log(`[JJWXC] Đã xử lý ${chapters.length} chương.`);
                return chapters;
            },
            deal: async (chapter) => {
                const AUTHOR_SAY_PREFIX = '作者有话说：';
                const parseIds = (value) => {
                    const raw = String(value || '');
                    try {
                        const url = new URL(raw, window.location.href);
                        const novelId = url.searchParams.get('novelid') || url.searchParams.get('novelId');
                        const chapterId = url.searchParams.get('chapterid') || url.searchParams.get('chapterId');
                        if (novelId && chapterId) return { novelId, chapterId };
                    } catch (error) {
                        // Some JJWXC VIP rel values are partial query strings; fall back to regex below.
                    }
                    const novelId = raw.match(/[?&]novelid=(\d+)/i)?.[1];
                    const chapterId = raw.match(/[?&]chapterid=(\d+)/i)?.[1];
                    return novelId && chapterId ? { novelId, chapterId } : {};
                };
                const normalizeCredential = (value, name) => {
                    const raw = String(value ?? '').trim();
                    const query = raw.includes('?') ? raw.slice(raw.indexOf('?') + 1) : raw.replace(/^[?&]/, '');
                    const params = new URLSearchParams(query);
                    const credential = String(params.has(name) ? params.get(name) : raw.split('&')[0]).replace(/\s/g, '');
                    return credential && !/^(?:undefined|null|\?+)$/i.test(credential) ? credential : null;
                };
                const getCredentials = () => {
                    const raw = unsafeWindow.tokenOptions?.Jjwxc;
                    return {
                        token: normalizeCredential(typeof raw === 'string' ? raw : raw?.token, 'token'),
                        userKey: normalizeCredential(typeof raw === 'object' ? raw?.user_key : null, 'user_key')
                    };
                };
                const decodeHtmlEntitiesTwice = (text) => {
                    const textarea = document.createElement('textarea');
                    textarea.innerHTML = String(text || '');
                    const once = textarea.value;
                    textarea.innerHTML = once;
                    return textarea.value;
                };
                const htmlFromLines = (text, className) => {
                    const div = document.createElement('div');
                    if (className) div.className = className;
                    String(text || '').split(/\r?\n/).forEach((line) => {
                        const p = document.createElement('p');
                        if (line.trim()) p.textContent = line.trim();
                        else p.innerHTML = '<br>';
                        div.appendChild(p);
                    });
                    return div;
                };
                const formatApiContent = (content, sayBody = '') => {
                    const contentTextRaw = decodeHtmlEntitiesTwice(content).replace(/\u200c/g, '');
                    const root = document.createElement('div');
                    root.className = 'main';
                    root.appendChild(htmlFromLines(contentTextRaw));
                    const postscript = decodeHtmlEntitiesTwice(sayBody).replace(/\u200c/g, '').trim();
                    if (postscript) {
                        root.appendChild(document.createElement('hr'));
                        root.appendChild(htmlFromLines(`${AUTHOR_SAY_PREFIX}\n${postscript}`, 'authorSay'));
                    }
                    return root.innerHTML;
                };
                const decodeApiResponse = (res) => {
                    const rawText = String(res.responseText || res.response || '').trim();
                    try {
                        return JSON.parse(rawText);
                    } catch (parseError) {
                        const accesskey = String(res.responseHeaders || '').match(/accesskey:\s*([^\r\n]+)/i)?.[1]?.trim();
                        const keyString = String(res.responseHeaders || '').match(/keystring:\s*([^\r\n]+)/i)?.[1]?.trim();
                        if (!accesskey || !keyString) throw parseError;
                        return JSON.parse(decode(accesskey, keyString, rawText));
                    }
                };
                const decodeField = (value, encryptType) => {
                    if (!value) return '';
                    if (encryptType === 'jj') return decryptContent(value);
                    // Additional decryption (including yw) is kept private and omitted from this public rule.
                    throw new Error(`JJWXC: Chưa hỗ trợ kiểu mã hóa "${encryptType || 'không rõ'}". Không lưu nội dung chưa giải mã.`);
                };
                const getFontName = (doc) => {
                    const noveltext = doc.querySelector('div.noveltext');
                    if (!noveltext) return null;
                    return Array.from(noveltext.classList || []).find((name) => name.startsWith('jjwxcfont_')) || null;
                };
                const publicChapter = async () => {
                    const html = chapter.url === window.location.href
                        ? document.documentElement.outerHTML
                        : await ndFetchText(chapter.url, { headers: { Referer: window.location.href }, timeout: Config.timeout });
                    const doc = chapter.url === window.location.href ? document : Rule.helpers.parseHtml(html);
                    const title = $('div#oneboolt h2, h2, .noveltext h2', doc).first().text().trim() || chapter.title;
                    const content = doc.querySelector('div.novelbody > div, div.noveltext');
                    if (!content) return { content: '', error: 'Không tìm thấy nội dung JJWXC trên trang.' };
                    const clone = content.cloneNode(true);
                    const pcc = clone.querySelector('#paragraph_comment_content');
                    if (pcc) {
                        while (pcc.firstChild) clone.insertBefore(pcc.firstChild, pcc);
                        pcc.remove();
                    }
                    const rawAuthorSayDom = clone.querySelector('div.danmu_total_str, #note_danmu_wrapper');
                    const authorSay = rawAuthorSayDom ? rawAuthorSayDom.cloneNode(true) : null;
                    clone.querySelectorAll('hr, script, style').forEach((el) => el.remove());
                    clone.querySelectorAll('div').forEach((el) => {
                        if (el.id === 'paragraph_comment_content') return;
                        if (el.querySelector('p, br') || el.textContent?.trim()) return;
                        el.remove();
                    });
                    let contentHtml = clone.innerHTML.replace(/@无限好文，尽在晋江文学城/g, '');
                    const fontName = getFontName(doc);
                    if (fontName) {
                        console.log(`[JJWXC OCR] Decode font ${fontName} cho chương ${chapter.chapterId || '?'}`);
                        contentHtml = await ndReplaceJjwxcCharacters(fontName, contentHtml);
                    }
                    const root = document.createElement('div');
                    root.className = 'main';
                    root.innerHTML = contentHtml;
                    if (authorSay && (authorSay.textContent || '').trim()) {
                        root.appendChild(document.createElement('hr'));
                        authorSay.className = 'authorSay';
                        root.appendChild(authorSay);
                    }
                    return { title, content: root.innerHTML };
                };
                const getChapterByApi = async ({ token, userKey }) => {
                    const apiUrl = new URL('https://app.jjwxc.net/androidapi/chapterContent');
                    apiUrl.searchParams.set('novelId', novelId);
                    apiUrl.searchParams.set('chapterId', chapterId);
                    apiUrl.searchParams.set('versionCode', '381');
                    if (token) apiUrl.searchParams.set('token', token);
                    if (userKey) apiUrl.searchParams.set('user_key', userKey);
                    const userAgent = 'Mozilla/5.0 (Linux; Android 16; Pixel 9 Pro Build/TP1A.251005.002.B2; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/134.0.6998.109 Mobile Safari/537.36/JINJIANG-Android/381(Pixel9Pro;Scale/3.5;isHarmonyOS/false)' + Date.now();
                    let result = null;
                    let lastError = null;
                    for (let attempt = 0; attempt <= (Config.retry || 2); attempt++) {
                        try {
                            const res = await xhr.sync(apiUrl.href, null, {
                                method: 'GET',
                                responseType: 'text',
                                headers: {
                                    referer: 'http://android.jjwxc.net?v=381',
                                    'user-agent': userAgent
                                },
                                timeout: Config.timeout
                            });
                            result = decodeApiResponse(res);
                            if (!(result && result.message === 'try again!')) break;
                            lastError = new Error(result.message);
                        } catch (error) {
                            lastError = error;
                        }
                        await sleep(1000 + attempt * 500);
                    }
                    if (!result || result.message === 'try again!') throw lastError || new Error('JJWXC API try again');
                    if (result.message && typeof result.content === 'undefined') throw new Error(result.message);
                    if (typeof result.content === 'undefined') throw new Error('JJWXC API không trả content.');

                    const encryptField = Array.isArray(result.encryptField)
                        ? result.encryptField
                        : String(result.encryptField || '').split(',').map((item) => item.trim()).filter(Boolean);
                    let content = result.content;
                    let postscript = result.sayBodyV2 ?? result.sayBody ?? '';
                    if (encryptField.includes('content')) content = decodeField(content, result.encryptType);
                    if (encryptField.includes('sayBodyV2') || encryptField.includes('sayBody')) postscript = decodeField(postscript, result.encryptType);
                    return {
                        title: result.chaptername || result.chapterName || chapter.title,
                        content: formatApiContent(content, postscript)
                    };
                };

                if (chapter.locked) return { content: '', error: 'JJWXC chương bị khóa.' };
                const parsedIds = parseIds(chapter.url);
                const novelId = chapter.novelId || parsedIds.novelId;
                const chapterId = chapter.chapterId || parsedIds.chapterId;
                const isVip = Boolean(chapter.vip || chapter.isVip || chapter.isVIP);
                if (!novelId || !chapterId) return { content: '', error: 'JJWXC thiếu novelId/chapterId.' };

                const credentials = getCredentials();
                try {
                    if (!credentials.token) return await publicChapter();
                    return await getChapterByApi(credentials);
                } catch (apiError) {
                    console.warn(`[JJWXC] API tải chương ${chapterId} lỗi, fallback trang web:`, apiError);
                    try {
                        return await publicChapter();
                    } catch (pageError) {
                        return { content: '', error: `${apiError.message || String(apiError)}; ${pageError.message || String(pageError)}` };
                    }
                }
            },
        },
        { // https://www.xxsy.net
            siteName: '潇湘书院',
            url: /www.xxsy.net\/info\/\d+.html/,
            chapterUrl: /www.xxsy.net\/chapter\/\d+.html/,
            title: '.title h1',
            writer: '.title a[href^="/authorcenter/"]',
            intro: '.introcontent',
            cover: '.bookprofile>dt>img',
            chapter: '.catalog-list>li>a',
            vipChapter: '.catalog-list>li.vip>a',
            volume: () => $('.catalog-main>dt').toArray().map((i) => i.childNodes[2]),
            chapterTitle: '.chapter-title',
            content: '.chapter-main',
        },
        { // http://www.zhulang.com http://www.xxs8.com/
            siteName: '逐浪',
            url: /book.(zhulang|xxs8).com\/\d+\/$/,
            chapterUrl: /book.(zhulang|xxs8).com\/\d+\/\d+.html/,
            infoPage: 'strong>a,.textinfo>a',
            title: '.crumbs>strong',
            writer: '.cover-tit>h2>span>a',
            intro: '#book-summary',
            cover: '.cover-box-left>img',
            chapter: '.chapter-list>ul>li>a',
            vipChapter: '.chapter-list>ul>li>a:has(span)',
            volume: '.catalog-tit>h2',
            chapterTitle: 'h2>span',
            content: '#read-content',
            elementRemove: 'h2,div,style,p:has(cite)',
        },
        { // https://www.kanshu.com
            siteName: '看书网',
            url: /www.kanshu.com\/artinfo\/\d+.html/,
            chapterUrl: /www.kanshu.com\/files\/article\/html\/\d+\/\d+.html/,
            title: '.author',
            intro: '.detailInfo',
            cover: '.bookImg',
            chapter: '.list>a',
            vipChapter: '.list>a.isvip',
            chapterTitle: '.contentBox .title',
            content: '.contentBox .tempcontentBox',
        },
        { // http://vip.book.sina.com.cn
            siteName: '微博读书-书城',
            url: /vip.book.sina.com.cn\/weibobook\/book\/\d+.html/,
            chapterUrl: /vip.book.sina.com.cn\/weibobook\/vipc.php\?bid=\d+&cid=\d+/,
            title: 'h1.book_name',
            writer: '.authorName',
            intro: '.info_txt',
            cover: '.book_img>img',
            chapter: '.chapter>span>a',
            vipChapter: '.chapter>span:has(i)>a',
            chapterTitle: '.sr-play-box-scroll-t-path>span',
            content: (doc, res, request) => window.eval(res.responseText.match(/var chapterContent = (".*")/)[1]), // eslint-disable-line no-eval
        },
        { // http://www.lcread.com
            siteName: '连城读书',
            url: /www.lcread.com\/bookpage\/\d+\/index.html/,
            chapterUrl: /www.lcread.com\/bookpage\/\d+\/\d+rc.html/,
            title: '.bri>table>tbody>tr>td>h1',
            writer: '[href^="http://my.lc1001.com/book/q?u="]',
            intro: '.bri2',
            cover: '.brc>img',
            chapter: '#abl4>table>tbody>tr>td>a',
            vipChapter: '#abl4>table>tbody>tr>td>a[href^="http://my.lc1001.com/vipchapters"]',
            volume: '#cul>.dsh',
            chapterTitle: 'h2',
            content: '#ccon',
        },
        { // https://www.motie.com
            siteName: '磨铁中文网',
            url: /www.motie.com\/book\/\d+/,
            chapterUrl: /www.motie.com\/chapter\/\d+\/\d+/,
            title: '.title>.name',
            writer: '.title>.name+a',
            intro: '.brief_text',
            cover: '.pic>span>img',
            chapter: '.catebg a',
            vipChapter: '.catebg a:has([alt="vip"])',
            volume: '.cate-tit>h2',
            deal: async (chapter) => {
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `https://app2.motie.com/pc/chapter/${chapter.url.split('/')[5]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                const title = json.data.name;
                                const { content } = json.data;
                                resolve({ title, content });
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // http://www.shuhai.com
            siteName: '书海小说网',
            url: 'www.shuhai.com/book/\\d+.htm',
            chapterUrl: 'www.shuhai.com/read/\\d+/\\d+.html',
            title: '.book-info-bookname>span',
            writer: '.book-info-bookname>span+span',
            intro: '.book-info-bookintro',
            cover: '.book-info .book-cover',
            chapter: '.chapter-item>a',
            vipChapter: '.chapter-item:has(.vip)>a',
            volume: 'span.chapter-item',
            chapterTitle: '.chapter-name',
            content: '.chapter-item:has(.chaper-info)',
            elementRemove: 'div',
        },
        { // http://www.xiang5.com
            siteName: '香网',
            url: 'www.xiang5.com/booklist/\\d+.html',
            chapterUrl: 'www.xiang5.com/content/\\d+/\\d+.html',
            infoPage: '.pos a:last',
            title: '.fr>h4',
            writer: '.colR>a[href*="author"]',
            intro: '.workSecHit+h2+p',
            cover: '.worksLList .fl >a>img',
            chapter: '.lb>table>tbody>tr>td>a',
            volume: '.lb>h2',
            chapterTitle: '.pos>h1',
            content: '.xsDetail',
            elementRemove: 'p[style],p>*',
        },
        { // https://www.fmx.cn/
            siteName: '凤鸣轩小说网',
            url: '://read.fmx.cn/files/article/html/[\\d/]+/index.html',
            chapterUrl: '://read.fmx.cn/files/article/html/[\\d/]+.html',
            infoPage: '.art_fnbox_sy>a,strong>a',
            title: 'h1>span',
            writer: 'h1>span:nth-child(2)',
            intro: '#zjp',
            cover: 'img[onerror]',
            chapter: '.art_fnlistbox>span>a:visible,.art_fnlistbox_vip>ul>li>span>a:visible',
            vipChapter: '.art_fnlistbox_vip>ul>li>span>a:visible',
            chapterTitle: 'h1',
            content: '#content',
            elementRemove: 'div,p:last',
        },
        { // https://www.kujiang.com
            siteName: '酷匠网',
            url: '://www.kujiang.com/book/\\d+/catalog',
            chapterUrl: '://www.kujiang.com/book/\\d+/\\d+',
            infoPage: 'h1.zero>a:nth-child(2),.chapter_crumb>a:nth-child(2)',
            title: '.book_title',
            writer: '.book_author>a',
            intro: '#book_intro',
            cover: '.kjbookcover img',
            chapter: '.third>a',
            volume: '.kjdt-catalog>span:nth-child(1)',
            chapterTitle: 'h1',
            content: '.content',
            elementRemove: 'span',
            contentReplace: [
                ['.*酷.*匠.*网.*'],
            ],
        },
        { // http://www.tadu.com
            siteName: '塔读文学',
            url: '://www.tadu.com(:\\d+)?/book/catalogue/\\d+',
            chapterUrl: '://www.tadu.com(:\\d+)?/book/\\d+/\\d+/',
            infoPage: () => `${window.location.origin}/book/${window.location.pathname.match(/\d+/)[0]}`,
            title: '.bkNm',
            writer: '.bookNm>a:nth-child(2)',
            intro: '.datum+p',
            cover: (doc) => $('.bookImg>img', doc).attr('data-src').replace(/_a\.jpg$/, '.jpg'),
            chapter: '.chapter>a',
            vipChapter: '.chapter>a:has(.vip)',
            chapterTitle: '.chapter h4',
            content: async (doc, res, request) => {
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter: request.raw,
                        url: res.responseText.match(/id="bookPartResourceUrl" value="(.*?)"/)[1],
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: request.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const content = res.responseText.match(/\{content:'(.*)'\}/)[1];
                                resolve(content);
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // https://yuedu.163.com
            siteName: '网易云阅读',
            url: '://yuedu.163.com/source/.*',
            chapterUrl: '://yuedu.163.com/book_reader/.*',
            title: 'h3>em',
            writer: 'h3>span>a',
            intro: '.description',
            cover: '.cover>img',
            chapter: '.item>a,.title-1>a',
            vipChapter: '.vip>a',
            volume: '.title-1',
            deal: async (chapter) => {
                const urlArr = chapter.url.split('/');
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `${window.location.protocol}//yuedu.163.com/getArticleContent.do?sourceUuid=${urlArr[4]}&articleUuid=${urlArr[5]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                const content = CryptoJS.enc.Base64.parse(json.content).toString(CryptoJS.enc.Utf8);
                                const title = $('h1', content).text();
                                resolve({ content, title });
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // https://guofeng.yuedu.163.com/ https://caiwei.yuedu.163.com/
            siteName: '网易旗下',
            url: '://(guofeng|caiwei).yuedu.163.com/newBookReader.do\\?operation=catalog&sourceUuid=.*',
            chapterUrl: '://(guofeng|caiwei).yuedu.163.com/book_reader/.*',
            infoPage: () => `${window.location.origin}/source/${window.location.href.match(/sourceUuid=(.*?)($|&)/) ? window.location.href.match(/sourceUuid=(.*?)($|&)/)[1] : window.location.href.split('/')[4]}`,
            title: 'h3>em',
            writer: 'h3>em+span>a',
            intro: '.m-bookdetail .description',
            cover: '.m-bookdetail .cover>img',
            chapter: '.item>a',
            vipChapter: '.vip>a',
            volume: '.title-1',
            deal: async (chapter) => Rule.special.find((i) => i.siteName === '网易云阅读').deal(chapter),
        },
        { // https://www.yueduyun.com/
            siteName: '阅路小说网',
            url: '://www.yueduyun.com/catalog/\\d+',
            chapterUrl: '://www.yueduyun.com/read/\\d+/\\d+',
            infoPage: () => `https://apiuser.yueduyun.com/w/block/book?book_id=${window.location.href.match(/\d+/)[0]}`,
            title: (doc) => JSON.parse($('body', doc).html()).data.book_name,
            writer: (doc) => JSON.parse($('body', doc).html()).data.author_name,
            intro: (doc) => JSON.parse($('body', doc).html()).data.book_intro,
            cover: (doc) => JSON.parse($('body', doc).html()).data.book_cover,
            chapter: '.catalog li>a',
            vipChapter: '.catalog li:has(span)>a',
            deal: async (chapter) => {
                const urlArr = chapter.url.split('/');
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `https://apiuser.yueduyun.com/app/chapter/chapter_content?book_id=${urlArr[4]}&chapter_id=${urlArr[5]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                const title = json.data.chapter_name;
                                const content = json.data.chapter_content;
                                Storage.book.title = json.data.book_name;
                                Storage.book.writer = json.data.author_name;
                                resolve({ title, content });
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // http://www.ycsd.cn
            siteName: '原创书殿',
            url: '://www.ycsd.cn/book/chapters/.*?',
            chapterUrl: '://www.ycsd.cn/book/chapter/.*?',
            infoPage: '[class$="crumbs"] a:last',
            title: '.book-name',
            writer: '.author-name',
            intro: '.book-desc',
            cover: '.book-cover>img',
            chapter: '.directory-item>a',
            vipChapter: '.directory-item>a:has(img)',
            chapterTitle: '.chapter-wrap>h1',
            content: '.content',
        },
        { // http://www.longruo.com
            siteName: '龙若中文网',
            url: '://www.longruo.com/chapterlist/\\d+.html',
            chapterUrl: '://www.longruo.com/catalog/\\d+_\\d+.html',
            infoPage: '.fc666 a:last,.position a:last',
            title: '.book_introduction h2>a',
            writer: '.fc999+a',
            intro: '.introduction_text',
            cover: '.mr20>a>img',
            chapter: '.catalog>li>a',
            vipChapter: '.catalog>li>a:has(span.mark)',
            chapterTitle: 'h1',
            content: '.article',
        },
        { // http://www.hxtk.com
            siteName: '华夏天空',
            url: '://www.hxtk.com/chapterList/\\d+',
            chapterUrl: '://www.hxtk.com/chapter/\\d+',
            infoPage: '.breadcrumb>a[href*="/bookDetail/"]',
            title: '.book-name>h1',
            writer: '.book-writer>a',
            intro: '.book-introduction>.part',
            cover: '.book-img>img',
            chapter: '.volume-item a',
            vipChapter: '.volume-item:has(i) a',
            chapterTitle: 'h2',
            content: '#chapter-content-str',
        },
        { // https://www.hongshu.com
            siteName: '红薯中文网',
            url: '://www.hongshu.com/bookreader/\\d+/',
            chapterUrl: '://www.hongshu.com/content/\\d+/\\d+-\\d+.html',
            infoPage: () => `https://www.hongshu.com/book/${window.location.href.match(/\d+/)[0]}/`,
            title: 'h1>a',
            writer: '.txinfor>.right [href*="userspace"]',
            intro: '.intro',
            cover: '.fm>img',
            chapter: '.columns>li>a',
            vipChapter: '.columns>li:has(.vip)>a',
            deal: async (chapter) => {
                const urlArr = chapter.url.split(/\/|-|\./);
                const res1 = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `${window.location.protocol}//www.hongshu.com/bookajax.do`,
                        method: 'POST',
                        data: `method=getchptkey&bid=${urlArr[6]}&cid=${urlArr[8]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                resolve(json);
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `${window.location.protocol}//www.hongshu.com/bookajax.do`,
                        method: 'POST',
                        data: `method=getchpcontent&bid=${urlArr[6]}&jid=${urlArr[7]}&cid=${urlArr[8]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                const title = json.chptitle;
                                let { content } = json;
                                content = unsafeWindow.utf8to16(unsafeWindow.hs_decrypt(unsafeWindow.base64decode(content), res1.key));
                                // const other = unsafeWindow.utf8to16(unsafeWindow.hs_decrypt(unsafeWindow.base64decode(json.other), res1.key)); // 标点符号及常用字使用js生成的stylesheet显示
                                resolve({ title, content });
                            } catch (error) {
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // http://www.qwsy.com
            siteName: '蔷薇书院',
            url: '://www.qwsy.com/mulu/\\d+.html',
            chapterUrl: '://www.qwsy.com/read.aspx\\?cid=\\d+',
            infoPage: '.readtop_nav>.fl>a:nth-child(4)',
            title: '.title_h1',
            writer: '.aAuthorLink',
            intro: '#div_jj2>p',
            cover: '.zpdfmpic>img',
            chapter: '.td_con>a',
            vipChapter: '.td_con:has(span[style="color:#ff0000;"])>a',
            deal: async (chapter) => {
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `http://script.qwsy.com/html/js/${chapter.url.replace('http://www.qwsy.com/read.aspx?cid=', '')}.js`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const content = res.responseText.match(/document.write\("(.*)"\);/)[1];
                                resolve(content);
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
            elementRemove: 'font,br',
        },
        { // http://www.shulink.com
            siteName: '书连',
            url: '://vip.shulink.com(/files/article)?/html/\\d+/\\d+/index.*?.html.*',
            chapterUrl: '://vip.shulink.com(/files/article)?/html/\\d+/\\d+/\\d+.html',
            infoPage: 'a:contains("返回书页")',
            title: 'span[style*="color:red"]',
            writer: 'div[style*="float:right"] a[href^="/author"]',
            intro: '.tabvalue>div',
            cover: '.divbox img',
            chapter: '.index>dd>a',
            vipChapter: '.index>dd:has(em)>a',
            chapterTitle: '.atitle',
            content: '#acontent',
            elementRemove: 'div',
            contentReplace: [
                [/作者.*?提醒.*/, ''],
            ],
        },
        { // http://www.soudu.net http://www.wjsw.com/
            siteName: '搜读网',
            url: '://www.(soudu.net|wjsw.com)/html/\\d+/\\d+/index.shtml',
            chapterUrl: '://www.(soudu.net|wjsw.com)/html/\\d+/\\d+/\\d+.shtml',
            infoPage: '.myPlace >a:nth-child(7)',
            title: 'h1',
            writer: '.c>a+a+span',
            intro: '#aboutBook',
            cover: 'img[onerror]',
            chapter: '.list>li>a',
            vipChapter: '.list>li:has(span.r_red)>a',
            chapterTitle: 'h1',
            content: '#content',
            elementRemove: 'div',
        },
        { // http://www.fbook.net
            siteName: '天下书盟',
            url: '://www.fbook.net/list/\\d+',
            chapterUrl: '://www.fbook.net/read/\\d+',
            infoPage: '[class$="crumb"] a[href*="/book/"]',
            title: 'h1',
            intro: 'h1+div+div',
            cover: '.c_img>img',
            chapter: '.mb_content a',
            vipChapter: '.mb_content a:has(span:contains("VIP"))',
            volume: '.mb_content>li[style]',
            chapterTitle: '[itemprop="headline"]',
            content: '[itemprop="acticleBody"]',
        },
        { // https://book.tiexue.net
            siteName: '铁血读书',
            url: '://book.tiexue.net/Book\\d+/list.html',
            chapterUrl: '://book.tiexue.net/Book\\d+/Content\\d+.html',
            infoPage: '.positions>a:nth-child(5)',
            title: '.normaltitle>span',
            writer: '[href^="/FriendCenter.aspx"]>u',
            intro: '.bookPrdt >p',
            cover: '.li_01 img',
            chapter: '.list01>li>p a',
            vipChapter: '.list01>li>p>span>a',
            volume: '.dictry>h2',
            chapterTitle: '#contents>h1',
            content: '#mouseRight',
        },
        { // https://www.yokong.com
            siteName: '悠空网',
            url: '://www.yokong.com/book/\\d+/chapter.html',
            chapterUrl: '://www.yokong.com/book/\\d+/\\d+.html',
            infoPage: '.location>a:nth-child(6)',
            title: '.name>h1',
            writer: '.authorname>a',
            intro: '.book-intro',
            cover: '.bigpic>img',
            chapter: '.chapter-list>li>span>a',
            vipChapter: '.chapter-list>li>span:has(.vip-icon)>a',
            volume: '.chapter-bd>h2',
            chapterTitle: 'h1',
            content: '.article-con',
            contentReplace: [
                ['请记住本站：.*'],
                ['微信公众号：.*'],
            ],
        },
        { // https://www.chuangbie.com
            siteName: '创别书城',
            url: '://www.chuangbie.com/book/catalog/book_id/\\d+.html',
            chapterUrl: '://www.chuangbie.com/book/read\\?book_id=\\d+&chapter_id=\\d+',
            title: '.con_02',
            writer: '.con_03>span',
            chapter: '.con_05 a',
            vipChapter: '.con_05 li:has(img)>a',
            volume: '.con_05>.bt',
            deal: async (chapter) => {
                const info = chapter.url.match(/\d+/g);
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `https://www.chuangbie.com/book/load_chapter_content?book_id=${info[0]}&chapter_id=${info[1]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = unsafeWindow.strdecode(res.responseText);
                                const content = json.content.chapter_content;
                                const title = json.content.chapter_name;
                                if (!Storage.book.title) Storage.book.title = json.content.book_name;
                                if (!Storage.book.cover) Storage.book.cover = json.content.book_cover;
                                if (!Storage.book.writer) Storage.book.writer = json.content.author_name;
                                if (!Storage.book.intro) Storage.book.intro = json.content.descriotion;
                                resolve({ title, content });
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // https://www.msxf.cn/
            siteName: '陌上香坊',
            url: '://www.msxf.cn/book/\\d+/chapter.html',
            chapterUrl: '://www.msxf.cn/book/\\d+/\\d+.html',
            infoPage: '[href*="/book/"][href$="index.html"]',
            title: '.title>a',
            writer: '.aInfo>.name>a',
            intro: '.intro',
            cover: '.pIntroduce .pic img',
            chapter: '.chapter-list li>a',
            vipChapter: '.chapter-list li:has(.vipico)>a',
            chapterTitle: '.article-title',
            content: '#article-content-body',
            elementRemove: 'p:contains("www.msxf.cn")',
        },
        { // https://www.lajixs.com/
            siteName: '辣鸡小说',
            url: '://www.lajixs.com/book/\\d+',
            chapterUrl: '://www.lajixs.com/chapter/\\d+',
            title: '.b-title>strong',
            writer: '.b-info>p>span>a',
            intro: '.bookIntro>.text',
            cover: '.cover',
            chapter: '.b_chapter_list a',
            vipChapter: '.b_chapter_list div:has(.zdy-icon__vip)>a',
            volume: '.el-collapse-item__header',
            deal: async (chapter) => {
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: 'https://www.lajixs.com/api/book-read',
                        method: 'POST',
                        data: `chapterId=${chapter.url.match(/\d+/)[0]}&readType=1`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                const title = json.data.chapterInfo.bookTitle;
                                const content = json.data.chapterInfo.chapterContent;
                                resolve({ title, content });
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
            elementRemove: 'lg',
        },
        { // https://www.popo.tw
            siteName: 'POPO原創市集',
            url: /:\/\/www\.popo\.tw\/books\/(?:\d+(?:\/articles)?|articles\/\d+)\/?(?:[?#].*)?$/,
            chapterUrl: /:\/\/www\.popo\.tw\/books\/\d+\/articles\/\d+\/?(?:[?#].*)?$/,
            filter: () => {
                if (window.location.host !== 'www.popo.tw') return 0;
                if (/^\/books\/\d+\/articles\/\d+\/?$/.test(window.location.pathname)) return 2;
                if (/^\/books\/(?:\d+(?:\/articles)?|articles\/\d+)\/?$/.test(window.location.pathname)) return 1;
                return 0;
            },
            infoPage: () => {
                const pathname = window.location.pathname;
                const match = pathname.match(/^\/books\/(\d+)/)
                    || pathname.match(/^\/books\/articles\/(\d+)/);
                return match ? `${window.location.origin}/books/${match[1]}` : window.location.href;
            },
            title: (doc) => $('.booksdetail .title, .crumbh1', doc).first().text().replace(/\s+/g, ' ').trim()
                || $('meta[property="og:title"]', doc).attr('content')?.replace(/（[^）]*）\s*｜.*$/, '').trim()
                || '',
            writer: (doc) => $('.b_author > a', doc).first().text().trim(),
            intro: (doc) => {
                const intro = $('.book_intro', doc).first().clone();
                intro.find('.tags, script, style').remove();
                return intro.html() || $('meta[name="description"]', doc).attr('content') || '';
            },
            cover: (doc) => {
                const src = $('.booksdetail .cover-b, meta[property="og:image"]', doc).first().attr('src')
                    || $('meta[property="og:image"]', doc).attr('content')
                    || '';
                return src ? Rule.helpers.absoluteUrl(src, window.location.origin) : '';
            },
            chapter: '.list-view .c2 > a',
            chapterTitle: '.read-txt > h2, .read-txt h1',
            content: '.read-txt',
            getChapters: async (doc) => {
                const helpers = Rule.helpers;
                const pathname = window.location.pathname;
                const bookMatch = pathname.match(/^\/books\/(\d+)/)
                    || pathname.match(/^\/books\/articles\/(\d+)/);
                if (!bookMatch) throw new Error('POPO: Không xác định được ID truyện.');

                const bookId = bookMatch[1];
                const firstPageUrl = `${window.location.origin}/books/articles/${bookId}?page=1`;
                const isFirstListPage = /^\/books\/(?:articles\/\d+|\d+\/articles)\/?$/.test(pathname)
                    && (!new URL(window.location.href).searchParams.get('page')
                        || new URL(window.location.href).searchParams.get('page') === '1')
                    && $('.list-view .clist', doc).length;
                const firstDoc = isFirstListPage ? doc : await helpers.requestDoc(firstPageUrl, {
                    cache: false,
                    headers: { Referer: `${window.location.origin}/books/${bookId}` },
                });

                const parsePageCount = (pageDoc) => {
                    const pages = $('.pagenum a[href*="page="]', pageDoc).toArray()
                        .map((link) => {
                            try {
                                return Number(new URL($(link).attr('href'), firstPageUrl).searchParams.get('page')) || 0;
                            } catch (error) {
                                return 0;
                            }
                        });
                    return Math.max(1, ...pages);
                };
                const collectPage = (pageDoc, pageUrl) => $('.list-view .clist', pageDoc).toArray()
                    .map((row) => {
                        const titleBox = $('.c2', row).first();
                        const titleLink = titleBox.find('a[href*="/articles/"]').first();
                        const action = $('.c4', row).first();
                        const actionText = action.text().replace(/\s+/g, '');
                        const actionHref = action.attr('href') || '';
                        const orderMatch = actionHref.match(/#popup_order(\d+)/);
                        const rawUrl = titleLink.attr('href')
                            || (/\/books\/\d+\/articles\/\d+/.test(actionHref) ? actionHref : '')
                            || (orderMatch ? `/books/${bookId}/articles/${orderMatch[1]}` : '');
                        const url = helpers.absoluteUrl(rawUrl, pageUrl);
                        return {
                            title: titleBox.text().replace(/\s+/g, ' ').trim(),
                            url,
                            vip: !titleLink.length
                                || action.hasClass('BTN_pink')
                                || Boolean(actionText && !actionText.includes('免費閱讀')),
                        };
                    })
                    .filter((chapter) => chapter.title
                        && /^https:\/\/www\.popo\.tw\/books\/\d+\/articles\/\d+\/?(?:[?#].*)?$/.test(chapter.url));

                const chapters = collectPage(firstDoc, firstPageUrl);
                const pageCount = parsePageCount(firstDoc);
                for (let page = 2; page <= pageCount; page++) {
                    const pageUrl = `${window.location.origin}/books/articles/${bookId}?page=${page}`;
                    const pageDoc = await helpers.requestDoc(pageUrl, {
                        cache: false,
                        headers: { Referer: firstPageUrl },
                    });
                    chapters.push(...collectPage(pageDoc, pageUrl));
                }
                return helpers.uniqueBy(chapters, (chapter) => chapter.url);
            },
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const doc = await helpers.requestDoc(chapter.url, {
                    cache: false,
                    headers: { Referer: chapter.url.replace(/\/articles\/\d+\/?(?:[?#].*)?$/, '/articles') },
                });
                const pageTitle = $('title', doc).text().trim();
                if (/會員登入|會員登錄/.test(pageTitle) || $('form[action*="login"], .login_box, .p_sign', doc).length) {
                    throw new Error('POPO: Cookie hết hạn hoặc chưa đăng nhập.');
                }

                const content = $('.read-txt', doc).first().clone();
                if (!content.length) {
                    const bodyText = $('body', doc).text().replace(/\s+/g, ' ').trim();
                    if (/訂購|購買|餘額不足|尚未購買/.test(bodyText)) {
                        throw new Error('POPO: Chương VIP chưa được mua hoặc tài khoản không có quyền đọc.');
                    }
                    throw new Error('POPO: Không tìm thấy nội dung chương.');
                }

                const title = content.find('h2, h1').first().text().replace(/\s+/g, ' ').trim()
                    || chapter.title
                    || '';
                content.find('h1, h2, blockquote, script, style, iframe, .read-tool, .chapter-tool').remove();
                content.find('img[src]').each((index, img) => {
                    const src = $(img).attr('src');
                    if (src) $(img).attr('src', helpers.absoluteUrl(src, chapter.url));
                });
                const html = (content.html() || '').trim();
                if (!html) throw new Error('POPO: Nội dung chương rỗng.');
                return { title, content: html };
            },
            elementRemove: 'blockquote, script, style, iframe',
            thread: 1,
        },
        { // https://www.po18.tw/
            siteName: 'PO18臉紅心跳',
            url: '://www.po18.tw/books/\\d+/articles(\\?page=\\d+)?$',
            chapterUrl: '://www.po18.tw/books/\\d+/articles/\\d+',
            title: '.book_name',
            writer: '.book_author',
            cover: '.book_cover>img',
            chapter: '.list-view .l_chaptname>a',
            deal: async (chapter) => {
                const urlArr = chapter.url.split('/');
                const contentUrl = `${window.location.origin}/books/${urlArr[4]}/articlescontent/${urlArr[6]}`;
                const timeoutMs = Config.timeout || 60000;

                const guardLogin = (html) => {
                    if (!html) return;
                    const lowered = html.toLowerCase();
                    if (lowered.includes('會員登入') || lowered.includes('會員登錄') || lowered.includes('login.php')) {
                        throw new Error('Cookie PO18 hết hạn / chưa đăng nhập.');
                    }
                };

                const content = await (async () => {
                    try {
                        const res = await xhr.sync(contentUrl, null, {
                            headers: {
                                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                                Referer: chapter.url,
                                'X-Requested-With': 'XMLHttpRequest',
                            },
                            timeout: timeoutMs,
                        });
                        if (res.status >= 300 && res.status < 400) {
                            const loc = res.responseHeaders?.match(/location:\s*(.*)/i)?.[1]?.trim();
                            throw new Error(`GM_xhr HTTP ${res.status} redirect ${loc || ''}`);
                        }
                        return res.responseText || res.response || '';
                    } catch (xhrError) {
                        console.error('[ND][PO18] GM_xhr content failed', xhrError);
                        return '';
                    }
                })();

                guardLogin(content);
                const cleanContent = (() => {
                    try {
                        const doc = new DOMParser().parseFromString(content, 'text/html');
                        const imgLines = Array.from(doc.querySelectorAll('.imgStyle1 img'))
                            .map((img) => img.getAttribute('src') || '')
                            .filter(Boolean)
                            .map((src) => src.trim());
                        doc.querySelectorAll('blockquote.copyright').forEach((el) => el.remove());
                        const bodyHtml = doc.body ? doc.body.innerHTML : content;
                        const text = bodyHtml.trim();
                        const base = text || content;
                        if (imgLines.length === 0) return base;
                        return `${imgLines.join('\n')}\n${base}`;
                    } catch (error) {
                        console.warn('[ND][PO18] Làm sạch nội dung thất bại, trả về raw.', error);
                        return content;
                    }
                })();

                // Gọi thêm chapter.url để lấy 作者的話 (nhưng đảm bảo không bị treo nếu lỗi)
                const extra = await (async () => {
                    if (!cleanContent) return '';
                    try {
                        const res = await xhr.sync(chapter.url, null, {
                            responseType: 'document',
                            timeout: timeoutMs,
                        });
                        if (res.status >= 300 && res.status < 400) {
                            const loc = res.responseHeaders?.match(/location:\s*(.*)/i)?.[1]?.trim();
                            throw new Error(`GM_xhr HTTP ${res.status} redirect ${loc || ''}`);
                        }
                        const doc = res.response;
                        const html = doc?.documentElement?.innerHTML || '';
                        guardLogin(html);
                        const authorBox = doc.querySelector('div.Author_box');
                        if (authorBox) {
                            const h2 = authorBox.querySelector('h2');
                            if (h2 && h2.textContent.trim() === '作者的話') {
                                const authorSayDiv = authorBox.querySelector('div.author_say');
                                const text = authorSayDiv?.querySelector('p')?.textContent?.trim();
                                if (text) {
                                    console.log("Phát hiện tác giả có lời muốn nói!");
                                    return "\n------------\n作者的話:\n" + text;
                                }
                            }
                        }
                        return '';
                    } catch (error) {
                        console.warn('[ND][PO18] Lấy 作者的話 thất bại', error);
                        return '';
                    }
                })();

                if (!cleanContent) {
                    return '';
                }

                return cleanContent + extra;
            },
            getChapters: async (doc) => {
                const urlArr = window.location.href.split('/');
                const res = await xhr.sync(`${window.location.origin}/books/${urlArr[4]}/allarticles`, null, {
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                        Referer: window.location.href,
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                    responseType: 'document',
                });
                return $('a', res.response).toArray().map((i) => ({
                    title: $(i).text(),
                    url: $(i).prop('href'),
                    vip: $(i).is(':has(img)'),
                }));
            },
            elementRemove: 'blockquote',
        },
        { // https://www.qidian.com.tw/
            siteName: '起点台湾',
            url: '://www.qidian.com.tw/books/\\d+/volumes',
            chapterUrl: '://www.qidian.com.tw/books/\\d+/articles/\\d+',
            infoPage: '.breadcrumb>a:nth-child(3)',
            title: 'h1',
            writer: 'h1+.bm',
            intro: '#dot1',
            cover: '.imgbc-b>img',
            chapter: '.chapter>a',
            vipChapter: '.chapter.pay>a',
            volume: '.chapter-list-all>ul>li.TITLE',
            chapterTitle: 'h1',
            content: '.box-text dd',
        },
        { // https://www.linovel.net/
            siteName: '轻之文库',
            url: '://www.linovel.net/book/\\d+.html',
            chapterUrl: '://www.linovel.net/book/\\d+/\\d+.html',
            title: '.book-title',
            writer: '.author-frame .name>a',
            intro: '.about-text',
            cover: '.book-cover img',
            chapter: '.chapter a',
            volume: '.volume-title>a',
            chapterTitle: '.article-title',
            content: '.article-text',
        },
        { // https://www.gongzicp.com/
            siteName: '长佩文学网',
            url: /^https?:\/\/(?:(?:www|m)\.)?gongzicp\.com\/novel-\d+\.html(?:[?#].*)?$/,
            chapterUrl: /^https?:\/\/(?:(?:www|m)\.)?gongzicp\.com\/read-(?:\d+-)?\d+\.html(?:[?#].*)?$/,
            title: '.info-right .name',
            writer: '.author-name',
            intro: (doc) => {
                const intro = doc.querySelector('.info-text > .content');
                if (!intro) return '';
                // Chang Pei swaps the expanded and collapsed HTML on each toggle.
                return intro.querySelector('.cpDotToggleBtn')?.textContent.trim() === '展开'
                    ? intro.dataset.text || intro.innerHTML : intro.innerHTML;
            },
            cover: '.cover>img',
            chapterTitle: '.title>.name',
            deal: async (chapter) => {
                const url = new URL(chapter.url, window.location.href);
                if (url.origin !== window.location.origin || !/^\/read-(?:\d+-)?\d+\.html$/.test(url.pathname)) {
                    throw new Error('Chang Pei: link chương không hợp lệ hoặc khác tên miền đang mở.');
                }
                // Let the official reader render the chapter in the current session.
                // Never fetch alternate content when the official reader shows a paywall.
                const readChapter = (doc) => {
                    const reader = doc?.querySelector('.cp-reader .content');
                    if (!reader) return null;
                    if (reader.classList.contains('unpaid')) {
                        return { error: 'Chang Pei: tài khoản hiện tại chưa có quyền đọc chương này.' };
                    }
                    const title = doc.querySelector('.cp-reader .title > .name')?.textContent?.trim()
                        || doc.querySelector('.title > .name')?.textContent?.trim();
                    if (!title || !Array.from(reader.querySelectorAll('p:not(.watermark):not(.cp-hidden)'))
                        .some(p => p.textContent.trim())) return null;
                    const note = doc.querySelector('.cp-reader .postscript .value');
                    const content = note?.textContent.trim()
                        ? reader.innerHTML + '<p>作者有话说：</p>' + note.innerHTML : reader.innerHTML;
                    return { title, content };
                };

                const chapterId = path => path.match(/^\/read-(?:\d+-)?(\d+)\.html$/)?.[1];
                const id = chapterId(url.pathname);
                let result = chapterId(window.location.pathname) === id ? readChapter(document) : null;
                if (!result) {
                    // A new popup per chapter loses user activation after the first download.
                    const panel = document.createElement('div');
                    panel.style.cssText = 'position:fixed;inset:3%;z-index:2147483647;background:white;color:#222;padding:12px;visibility:hidden;pointer-events:auto';
                    const stop = document.createElement('button');
                    stop.textContent = 'Dừng tải';
                    let cancelled = false;
                    stop.onclick = () => { cancelled = true; };
                    const frame = document.createElement('iframe');
                    frame.title = 'Chang Pei';
                    frame.style.cssText = 'display:block;width:100%;height:calc(100% - 40px);border:0';
                    frame.src = url.href;
                    panel.append(stop, ' Chang Pei đang tải chương. Nếu được yêu cầu, hãy đăng nhập hoặc xác minh để tải tiếp.', frame);
                    document.body.append(panel);
                    const started = Date.now();
                    try {
                        await waitFor(() => {
                            if (cancelled || !panel.isConnected) return true;
                            if (Date.now() - started >= 6000) panel.style.visibility = 'visible';
                            // A sign-in redirect may temporarily make the frame inaccessible.
                            const doc = frame.contentDocument;
                            if (!doc || doc.location.origin !== url.origin || chapterId(doc.location.pathname) !== id) return false;
                            result = readChapter(doc);
                            return Boolean(result);
                        }, 300000);
                    } finally {
                        panel.remove();
                    }
                    if (cancelled) result = { error: 'Chang Pei: đã dừng tải theo yêu cầu.' };
                }
                if (result?.error || !result) {
                    const error = new Error(result?.error || 'Chang Pei: trình đọc chưa hiện nội dung. Mở chương trên web, đăng nhập hoặc xác minh nếu trang yêu cầu, rồi thử lại.');
                    error.ndVerificationCancelled = true; // Avoid repeating a request the reader did not authorize or render.
                    throw error;
                }
                return result;
            },
            content: '.cp-reader .content',
            elementRemove: '.cp-hidden,.watermark,.cpDotToggleBtn',
            thread: 1,
            getChapters: async () => {
                const match = window.location.pathname.match(/^\/(?:novel-(\d+)|read-(?:\d+-)?(\d+))\.html$/);
                if (!match) return [];

                const request = async (path) => {
                    const res = await xhr.sync(`https://webapi.gongzicp.com/novel/${path}`, null, { method: 'GET', responseType: 'text', timeout: 15000 });
                    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
                    const json = JSON.parse(res.responseText);
                    if (Number(json.code) !== 200) throw new Error(`API code ${json.code}`);
                    return json.data;
                };

                try {
                    let novelId = match[1];
                    if (match[2]) {
                        const chapter = await request(`chapterGetInfo?cid=${match[2]}&server=0`);
                        novelId = String(chapter?.novelInfo?.id ?? '');
                        if (!/^\d+$/.test(novelId)) throw new Error('Không tìm thấy mã truyện từ trang chương');
                    }

                    const catalog = await request(`chapterGetList?nid=${novelId}`);
                    if (!Array.isArray(catalog?.list)) throw new Error('API không trả danh sách chương');

                    const chapters = [];
                    let volume = '';
                    for (const row of catalog.list) {
                        if (row?.type === 'volume') {
                            volume = row.name || '';
                        } else if (row?.type === 'item' && /^\d+$/.test(String(row.id)) && typeof row.name === 'string') {
                            chapters.push({
                                title: row.name,
                                url: `${window.location.origin}/read-${row.id}.html`,
                                vip: row.pay === true || row.pay === 1 || row.pay === '1',
                                volume,
                            });
                        }
                    }
                    return chapters;
                } catch (error) {
                    console.warn('[Novel Downloader] Chang Pei: Không tải được mục lục.', error);
                    return [];
                }
            },
        },
        { // https://sosad.fun/
            siteName: 'SosadFun|废文',
            url: '://(sosad.fun|xn--pxtr7m.com|xn--pxtr7m5ny.com)/threads/\\d+/(profile|chapter_index)',
            chapterUrl: '://(sosad.fun|xn--pxtr7m.com|xn--pxtr7m5ny.com)/posts/\\d+',
            title: '.font-1',
            writer: '.h5 a[href*="/users/"]',
            intro: '.article-body .main-text',
            chapter: '.panel-body .table th:nth-child(1)>a[href*="/posts/"]',
            chapterTitle: 'strong.h3',
            content: '.post-body>.main-text:nth-child(1)',
            elementRemove: 'div:last-child,.hidden',
        },
        { // https://www.myhtlmebook.com/ https://www.myhtebooks.com/ https://www.haitbook.com/
            siteName: '海棠文化线上文学城',
            filter: () => {
                if ($('.title>a>img[alt="海棠文化线上文学城"]').length) {
                    if (window.location.search.match('\\?act=showinfo&bookwritercode=.*?&bookid=')) {
                        return 1;
                    } if (window.location.search.match('\\?act=showpaper&paperid=')) {
                        return 2;
                    }
                }
            },
            // url: '(myhtlmebook|myhtebooks?|urhtbooks|haitbook).com/\\?act=showinfo&bookwritercode=.*?&bookid=',
            // chapterUrl: '(myhtlmebook|myhtebooks?|urhtbooks|haitbook).com/\\?act=showpaper&paperid=',
            title: '#mypages .uk-card h4',
            writer: '#writerinfos>a',
            chapter: '.uk-list>li>a[href^="/?act=showpaper&paperid="]',
            vipChapter: '.uk-list>li:not(:contains("免費"))>a[href^="/?act=showpaper&paperid="]',
            volume: '.uk-list>li:not(:has(a[href^="/?act=showpaper&paperid="])):has(b>font)',
            chapterTitle: '.uk-card-title',
            content: async (doc, res, request) => {
                const writersay = $('#colorpanelwritersay', res.responseText).html();
                let egg;
                if ($('[id^="eggsarea"]+[uk-icon="commenting"]', res.responseText).length) {
                    const paperid = $('[id^="eggsarea"]', res.responseText).attr('id').match(/^eggsarea(.*)$/)[1];
                    const bookwritercode = $('[uk-icon="list"]', res.responseText).attr('href').match(/bookwritercode=(.*?)($|&)/)[1];
                    const bookid = $('[uk-icon="list"]', res.responseText).attr('href').match(/bookid=(.*?)($|&)/)[1];
                    const msgs = ['q', '敲', '\ud83e\udd5a'];
                    await new Promise((resolve, reject) => {
                        xhr.add({
                            method: 'POST',
                            url: `${window.location.origin}/papergbookresave.php`,
                            headers: {
                                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                                Referer: request.raw.url,
                                'X-Requested-With': 'XMLHttpRequest',
                            },
                            data: `paperid=${paperid}&bookwritercode=${bookwritercode}&bookid=${bookid}&repapergbookid=0&papergbookpage=1&repostmsgtxt=${msgs[Math.floor(Math.random() * msgs.length)]}&postmode=1&giftid=0`,
                            onload(res) {
                                resolve(res);
                            },
                        }, null, 0, true);
                    });

                    const res2 = await new Promise((resolve, reject) => {
                        xhr.add({
                            method: 'POST',
                            url: `${window.location.origin}/showpapereggs.php`,
                            headers: {
                                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                                Referer: request.raw.url,
                                'X-Requested-With': 'XMLHttpRequest',
                            },
                            data: `paperid=${paperid}&bookwritercode=${bookwritercode}`,
                            onload(res) {
                                resolve(res);
                            },
                        }, null, 0, true);
                    });
                    egg = res2.responseText;
                    if (egg.includes('#gopapergbook')) {
                        egg = '彩蛋加载失败';
                    }
                } else {
                    egg = $('[id^="eggsarea"]', res.responseText).html();
                }

                const content = await new Promise((resolve, reject) => {
                    const [, paperid, vercodechk] = res.responseText.match(/data: { paperid: '(\d+)', vercodechk: '(.*?)'},/);
                    xhr.add({
                        chapter: request.raw,
                        url: '/showpapercolor.php',
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: request.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        data: `paperid=${paperid}&vercodechk=${vercodechk}`,
                        onload(res, request) {
                            try {
                                const content = res.responseText;
                                resolve(content);
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content + (writersay ? `${writersay}<br>---<br>以下正文` : '') + (egg ? `<br>---<br>彩蛋內容：<br>${egg}` : '');
            },
            getChapters: async (doc) => {
                const id = window.location.href.match(/bookid=(.*?)($|&)/)[1];
                const chapters = [];
                let pages = 1;
                while (true) {
                    const res = await xhr.sync(`${window.location.origin}/showbooklist.php`, `ebookid=${id}&pages=${pages}&showbooklisttype=1`, {
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: window.location.href,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        responseType: 'document',
                    });
                    chapters.push(...$('.uk-list>li>a[href^="/?act=showpaper&paperid="]', res.response).toArray().map((i) => ({
                        title: $(i).text(),
                        url: $(i).prop('href'),
                        vip: $(i).is('.uk-list>li:not(:contains("免費"))>a[href^="/?act=showpaper&paperid="]'),
                        volume: $(i).parent().prevAll('.uk-list>li:not(:has(a[href^="/?act=showpaper&paperid="])):has(b>font)').eq(0)
                            .text(),
                    })));
                    if ($('.uk-list>li:has([onclick^="showbooklistpage"])', res.response).length && $('.uk-list>li:has([onclick^="showbooklistpage"])', res.response).eq(0).find('font:has(b)').next('a').length) {
                        pages++;
                    } else {
                        break;
                    }
                }
                return chapters;
            },
        },
        { // https://www.doufu.la/
            siteName: '豆腐',
            url: '://www.doufu.la/novel-',
            chapterUrl: '://www.doufu.la/chapter/',
            title: 'h1.book_tt>a',
            writer: '.book_author',
            intro: '.book_des',
            cover: '.book_img',
            chapter: '.catelogue a',
            vipChapter: '.catelogue .list_item:has([class*="icon-lock"])>a',
            chapterTitle: '.chapter_tt',
            content: async (doc, res, request) => {
                const chapter = request.raw;
                const token = $(res.responseText).toArray().find((i) => i.tagName === 'META' && i.name === 'csrf-token').content; // same as XSRF-TOKEN<cookie>
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `https://www.doufu.la/novel/getChapter/${chapter.url.split('/')[4]}`,
                        method: 'POST',
                        headers: {
                            Referer: chapter.url,
                            'x-csrf-token': token,
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                const { content } = json;
                                resolve(content);
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
            elementRemove: '.hidden',
            thread: 1,
        },
        { // https://www.youdubook.com/ https://www.xrzww.com/
            siteName: '有毒小说网/息壤中文网',
            url: '://www.(youdubook|xrzww).com/bookdetail/\\d+',
            title: '.novel_name>span',
            writer: '.novel_author>span:nth-child(1)',
            intro: '.novel_text',
            cover: '.bookcover',
            getChapters: async (doc) => {
                const urlArr = window.location.href.split('/');

                const res = await xhr.sync(`${window.location.origin.replace('www', 'pre-api')}/api/directoryList?nid=${urlArr[4]}&orderBy=0`);
                const json = JSON.parse(res.responseText);
                const chapters = json.data.data;
                const volumes = json.data.volume;
                return chapters.sort((a, b) => Math.sign(volumes.find((i) => i.volume_id === a.chapter_vid).volume_order - volumes.find((i) => i.volume_id === b.chapter_vid).volume_order)).map((i) => ({
                    url: `${window.location.origin.replace('www', 'pre-api')}/api/readNew?nid=${urlArr[4]}&vid=${i.chapter_vid}&chapter_id=${i.chapter_id}&chapter_order=${i.chapter_order}&showpic=false`,
                    title: i.chapter_name,
                    vip: i.chapter_ispay,
                    volume: volumes.find((j) => j.volume_id === i.chapter_vid).volume_name,
                }));
            },
            content: (doc, res, request) => JSON.parse(res.response).data.content,
        },
        { // https://www.ireader.com/
            siteName: '掌阅书城',
            url: '://www.ireader.com/index.php\\?ca=bookdetail.index&bid=\\d+$',
            chapterUrl: ':https://www.ireader.com/index.php\\?ca=Chapter.Index&pca=bookdetail.index&bid=\\d+&cid=\\d+',
            title: '.bookname>h2>a',
            writer: '.bookInfor .author',
            intro: '.bookinf03>p',
            cover: '.bookInfor>div>a>img',
            chapterTitle: '.content h2',
            content: '.content>.article',
            getChapters: async (doc) => {
                const bid = window.location.search.match(/&bid=(\d+)(&|$)/)[1];
                const chapters = [];
                let page = 0;
                let total = 0;
                while ((page = page + 1)) {
                    const res = await xhr.sync(`${window.location.origin}/index.php?ca=Chapter.List&ajax=1&bid=${bid}&page=${page}&pageSize=100`);
                    const json = JSON.parse(res.responseText);
                    for (const i of json.list) {
                        chapters.push({
                            title: i.chapterName,
                            url: `https://www.ireader.com/index.php?ca=Chapter.Index&pca=Chapter.Index&bid=${bid}&cid=${i.id}`,
                            vip: i.priceTag === '收费',
                        });
                    }
                    if (json.list[chapters.length - 1].priceTag === '收费') break;
                    total = total + json.list.length;
                    if (total >= json.page.total) break;
                }
                return chapters;
            },
        },
        { // https://read.douban.com/
            siteName: '豆瓣阅读',
            url: '://read.douban.com/column/\\d+/',
            chapterUrl: '://read.douban.com/reader/column/\\d+/chapter/\\d+/',
            title: '.title[itemprop="name"]',
            writer: '.name[itemprop="name"]',
            intro: '.intro',
            cover: () => $('[property="og:image"]').attr('content'),
            getChapters: async (doc) => {
                const id = window.location.href.split('/')[4];
                const chapters = [];
                while (true) {
                    const res = await xhr.sync(`https://read.douban.com/j/column_v2/${id}/chapters?start=0&limit=100&latestFirst=0`);
                    const json = JSON.parse(res.responseText);
                    for (const item of json.list) {
                        chapters.push({
                            title: item.title,
                            url: `${window.location.origin}${item.links.reader}`,
                            vip: !item.isPurchased && item.price,
                        });
                    }
                    if (chapters.length >= json.total) break;
                }
                return chapters;
            },
            fns: {
                cookieGet(e) {
                    const t = document.cookie.match(new RegExp(`(?:\\s|^)${e}\\=([^;]*)`));
                    return t ? decodeURIComponent(t[1]) : null;
                },
                decrypt: async function test(t) {
                    const { cookieGet } = Rule.special.find((i) => i.siteName === '豆瓣阅读').fns;
                    const e = Uint8Array.from(window.atob(t), (t) => t.charCodeAt(0));
                    const i = e.buffer;
                    const d = e.length - 16 - 13;
                    const p = new Uint8Array(i, d, 16);
                    const f = new Uint8Array(i, 0, d);
                    const g = {
                        name: 'AES-CBC',
                        iv: p,
                    };
                    return (function () {
                        const t = unsafeWindow.Ark.user;
                        const e = t.isAnonymous ? cookieGet('bid') : t.id;
                        const i = (new TextEncoder()).encode(e);
                        return window.crypto.subtle.digest('SHA-256', i).then((t) => window.crypto.subtle.importKey('raw', t, 'AES-CBC', !0, ['decrypt']));
                    }()).then((t) => window.crypto.subtle.decrypt(g, t, f)).then((t) => JSON.parse((new TextDecoder()).decode(t)));
                },

            },
            deal: async (chapter) => {
                const aid = chapter.url.match('read.douban.com/reader/column') ? chapter.url.split('/')[7] : chapter.url.split('/')[5];
                let content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `${window.location.origin}/j/article_v2/get_reader_data`,
                        method: 'POST',
                        data: `aid=${aid}&reader_data_version=${window.localStorage.getItem('readerDataVersion')}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                resolve(json.data);
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                if (content) {
                    const json = await Rule.special.find((i) => i.siteName === '豆瓣阅读').fns.decrypt(content);
                    content = {
                        content: chapter.url.match('read.douban.com/reader/column') ? json.posts[0].contents.filter((i) => i.data && i.data.text).map((i) => i.data.text).flat().map((i) => i.content)
                            .join('\n') : json.posts[0].contents.filter((i) => i.data && i.data.text).map((i) => (i.type === 'headline' ? '\n' : '') + i.data.text).join('\n'),
                        title: json.posts[0].title,
                    };
                }
                return content;
            },
        },
        { // https://read.douban.com/ebook
            siteName: '豆瓣阅读Ebook',
            url: '://read.douban.com/ebook/\\d+/',
            chapterUrl: '://read.douban.com/reader/ebook/\\d+/',
            title: '.article-title[itemprop="name"]',
            writer: '.author-item',
            intro: '[itemprop="description"]>.info',
            cover: '.cover>[itemprop="image"]',
            chapter: '.btn-read',
            deal: async (chapter) => Rule.special.find((i) => i.siteName === '豆瓣阅读').deal(chapter),
        },
        // 轻小说
        { // https://www.wenku8.net
            siteName: '轻小说文库',
            url: /wenku8.(net|com)\/novel\/.*?\/(index\.htm)?$/,
            chapterUrl: /wenku8.(net|com)\/novel\/.*?\/\d+\.htm/,
            infoPage: 'a:contains("返回书页")',
            title: 'span>b',
            writer: '#content td:contains("小说作者"):last',
            intro: 'span:contains("内容简介")+br+span',
            cover: 'img[src*="img.wenku8.com"]',
            chapter: '.css>tbody>tr>td>a',
            volume: '.vcss',
            chapterTitle: '#title',
            content: '#content',
        },
        { // https://book.sfacg.com
            siteName: 'SF轻小说',
            url: '://book.sfacg.com/Novel/\\d+/MainIndex/',
            chapterUrl: '://book.sfacg.com/Novel/\\d+/\\d+/\\d+/|://book.sfacg.com/vip/c/\\d+/',
            infoPage: '.crumbs a:nth-child(6)',
            title: 'h1.title>.text',
            writer: '.author-name',
            intro: '.introduce',
            cover: '.summary-pic>img',
            chapter: '.catalog-list>ul>li>a',
            vipChapter: '.catalog-list>ul>li>a:has(.icn_vip)',
            volume: '.catalog-title',
            chapterTitle: '.article-title',
            content: '#ChapterBody',
            vip: {
                deal: async (chapter) => `<img src="http://book.sfacg.com/ajax/ashx/common.ashx?op=getChapPic&tp=true&quick=true&cid=${chapter.url.split('/')[5]}&nid=${window.location.href.split('/')[4]}&font=16&lang=&w=728">`,
            },
        },
        { // https://www.qinxiaoshuo.com/
            siteName: '亲小说网',
            url: '://www.qinxiaoshuo.com/book/.*?',
            chapterUrl: '://www.qinxiaoshuo.com/read/\\d+/\\d+/.*?.html',
            title: 'h1',
            writer: '.info_item>div>a',
            intro: '.intro',
            cover: '.show_info>img',
            chapter: '.chapter>a',
            volume: '.volume_title>span',
            chapterTitle: '.c_title+.c_title>h3',
            content: '#chapter_content',
        },
        { // https://www.linovelib.com/
            siteName: '轻小说文库(linovelib.com)',
            url: '://www.linovelib.com/novel/\\d+/catalog',
            chapterUrl: '://www.linovelib.com/novel/\\d+/\\d+(_\\d+)?.html',
            infoPage: '.crumb>a:nth-child(3)',
            title: '.book-name',
            writer: '.au-name>a',
            intro: '.book-dec>p',
            cover: '.book-img>img',
            chapter: '.chapter-list a',
            volume: '.volume',
            chapterTitle: '#mlfy_main_text>h1',
            content: '.read-content',
        },
        { // https://www.esjzone.cc/
            siteName: 'ESJ Zone',
            url: '://(www.)?esjzone.cc/detail/\\d+.html',
            chapterUrl: '://(www.)?esjzone.cc/forum/\\d+/\\d+.html',
            title: 'h2',
            writer: '.book-detail a[href^="/tags/"]',
            intro: '.description',
            cover: '.product-gallery img',
            chapter: '#chapterList a',
            chapterTitle: 'h2',
            content: '.forum-content',
        },
        { // https://www.esjzone.cc/forum/ 论坛
            siteName: 'ESJ Zone 论坛',
            url: '://www.esjzone.cc/forum/\\d+',
            chapterUrl: '://www.esjzone.cc/forum/\\d+/\\d+.html',
            title: 'h2',
            writer: '.book-detail a[href^="/tags/"]',
            intro: '.description',
            cover: '.product-gallery img',
            chapter: '.forum-list a',
            chapterTitle: 'h2',
            content: '.forum-content',
        },
        { // http://www.shencou.com/
            siteName: '神凑小说网',
            url: '://www.shencou.com/read/\\d+/\\d+/index.html',
            chapterUrl: '://www.shencou.com/read/\\d+/\\d+/\\d+.html',
            infoPage: '[href*="books/read_"]',
            title: 'span>a',
            writer: '#content td:contains("小说作者"):nochild',
            intro: '[width="80%"]:last',
            cover: 'img[src*="www.shencou.com/files"]',
            chapter: '.zjlist4 a',
            volume: '.ttname>h2',
            chapterTitle: '>h1',
            content: 'body',
            elementRemove: 'div,script,center',
        },
        { // http://book.suixw.com
            siteName: '随想轻小说',
            url: '://book.suixw.com/modules/article/reader.php\\?aid=\\d+',
            chapterUrl: '://book.suixw.com/modules/article/reader.php\\?aid=\\d+&cid=\\d+',
            infoPage: 'a:contains("返回书页")',
            title: 'span[style]',
            writer: '#content td:contains("小说作者"):nochild',
            intro: '#content td:has(.hottext):last',
            cover: 'img[src*="book.suixw.com"]',
            chapter: '.ccss>a',
            volume: '.vcss',
            chapterTitle: '#title',
            content: '#content',
            contentReplace: [
                [/pic.wenku8.com/g, 'picture.wenku8.com'],
            ],
        },
        { // https://colorful-fantasybooks.com/
            siteName: '繽紛幻想',
            url: '://colorful-fantasybooks.com/module/novel/info.php\\?tid=\\d+&nid=\\d+',
            chapterUrl: '://colorful-fantasybooks.com/module/novel/read.php\\?tid=\\d+&nid=\\d+&cid=\\d+',
            title: '.works-intro-title>strong',
            writer: '.works-author-name',
            intro: 'works-intro-short',
            cover: '.works-cover>img',
            chapter: '.works-chapter-item>a',
            volume: '.vloume',
            chapterTitle: '#content>h2',
            content: '.content',
        },
        { // https://www.lightnovel.us/
            siteName: '轻之国度',
            url: '://www.lightnovel.us(/cn)?/search\\?kw=',
            chapterUrl: '://www.lightnovel.us(/cn)?/detail/\\d+',
            title: () => $('.search-input').val() || $('.article-title').text(),
            titleReplace: [[/^\[.*?\]([^[\]])/, '$1'], [/([^[\]])\[.*?\]$/, '$1']],
            cover: () => $('.long-item>a>div.cover').css('background-image').match(/url\("?(.*?)"?\)/)[1],
            chapter: '.long-item>.info>a',
            chapterTitle: '.article-title',
            content: (doc, res, request) => {
                const contentRaw = $('#article-main-contents', res.responseText).html();
                const content = contentRaw.replace(/^(<br>)+/, '').split(/<div.*?>.*?<\/div>|(<br>\s*){3,}/).map((i) => i && i.replace(/^(\s*|<br>)+/, '')).filter((i) => i);
                Storage.book.chapters.splice(Storage.book.chapters.indexOf(request.raw), 1, ...content.map((item, index) => ({
                    title: `${request.raw.title} - 第${String(index + 1)}部分`,
                    url: request.raw.url,
                    content: item,
                    contentRaw: item,
                    document: res.responseText,
                })));
            },
        },
        { // https://www.lightnovel.us/
            siteName: '轻之国度',
            url: '://www.lightnovel.us(/cn)?/series',
            chapterUrl: '://www.lightnovel.us(/cn)?/detail/\\d+',
            title: () => unsafeWindow.__NUXT__.data[0].series.name,
            writer: () => unsafeWindow.__NUXT__.data[0].series.author,
            intro: () => unsafeWindow.__NUXT__.data[0].series.intro,
            cover: () => unsafeWindow.__NUXT__.data[0].series.cover,
            getChapters: () => window.__NUXT__.data[0].series.articles.sort((a, b) => a.aid - b.aid).map((i) => ({ title: i.title, url: `https://www.lightnovel.us/detail/${i.aid}` })),
            chapterTitle: '.article-title',
            content: (doc, res, request) => Rule.special.find((i) => i.siteName === '轻之国度').content(doc, res, request),
        },
        { // https://ncode.syosetu.com/
            siteName: '小説家になろう',
            url: '://ncode.syosetu.com/n\\d+[a-z]{2}(/#main)?',
            chapterUrl: '://ncode.syosetu.com/n\\d+[a-z]{2}/\\d+/',
            title: '.novel_title',
            writer: '.novel_writername>a',
            intro: '#novel_ex',
            chapter: '.index_box>dl>dd>a',
            chapterTitle: '.novel_subtitle',
            content: (doc, res, request) => {
                const content = $('#novel_honbun', res.responseText).html();
                const authorSays = $('#novel_a', res.responseText).html();
                return content + '-'.repeat(20) + authorSays;
            },
        },
        { // https://www.wattpad.com/
            siteName: 'Wattpad',
            url: '://www.wattpad.com/story/\\d+-',
            chapterUrl: '://www.wattpad.com/\\d+-',
            title: '.story-info__title',
            writer: '.author-info__username>a',
            intro: '.description>pre',
            cover: '.story-cover>img',
            chapter: '.story-parts__part',
            chapterTitle: '.panel-reading>h1.h2',
            content: '.part-content .page>div>pre',
            chapterPrev: (doc, res, request) => $('.table-of-contents>li.active', res.responseText).prevAll().find('a').toArray()
                .map((i) => i.href)
                .reverse(),
            chapterNext: (doc, res, request) => $('.table-of-contents>li.active', res.responseText).nextAll().find('a').toArray()
                .map((i) => i.href),
        },
        { // http://xs.kdays.net/index
            siteName: '萌文库',
            url: '://xs.kdays.net/book/\\d+/chapter',
            chapterUrl: '://xs.kdays.net/book/\\d+/read/\\d+',
            infoPage: '[href$="/detail"]',
            title: '.info-side>h2',
            writer: '.items>li>a[href^="/search/author"]',
            intro: '.info-side>blockquote',
            cover: '.book-detail>div>div>img',
            chapter: '#vols>div>div>ul>li>a',
            volume: '#vols>div>div>h2',
            chapterTitle: '.chapterName',
            content: 'article',
        },
        { // https://www.biquge1000.com/
            siteName: '吾的轻小说',
            url: '://www.biquge1000.com/book/\\d+.html',
            chapterUrl: '://www.biquge1000.com/book/\\d+/\\d+.html',
            title: '.bookTitle',
            writer: '.booktag>a[href*="?author"]',
            intro: '#bookIntro',
            cover: '.img-thumbnail',
            chapter: '#list-chapterAll>dl>dd>a',
            volume: '#list-chapterAll>dl>dt',
            chapterTitle: '.readTitle',
            content: '#htmlContent',
        },
        { // https://novel.crazyideal.com/
            siteName: '雷姆轻小说',
            url: '://novel.crazyideal.com/book/\\d+/',
            chapterUrl: '://novel.crazyideal.com/\\d+_\\d+/\\d+(_\\d+)?.html',
            title: '.novel_info_title>h1',
            writer: '.novel_info_title>i>a[href^="/author/"]',
            intro: '.intro',
            cover: '.novel_info_main>img',
            chapter: '#ul_all_chapters>li>a',
            chapterTitle: '.style_h1',
            content: '#article',
        },
        // 盗贴
        { // https://www.xiaoshuokan.com
            siteName: '好看小说网',
            url: '://www.xiaoshuokan.com/haokan/\\d+/index.html',
            chapterUrl: '://www.xiaoshuokan.com/haokan/\\d+/[\\d_]+.html',
            infoPage: () => `https://www.xiaoshuokan.com/haokan/${window.location.href.match(/\d+/)[0]}.html`,
            title: '.booktitle>h1',
            writer: '.bookinfo>span>a',
            intro: '.block-intro',
            cover: '.bookcover img',
            chapter: '.booklist a',
            deal: async (chapter) => {
                const urlArr = chapter.url.split(/[_/.]/);
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `https://www.xiaoshuokan.com/chapreadajax.php?siteno=${urlArr[7]}&bookid=${urlArr[8]}&chapid=${urlArr[9]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            resolve(res.responseText);
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // https://www.ggdtxt.com
            siteName: '格格党',
            url: '://www.ggdtxt.com/book/\\d+/',
            chapterUrl: '://www.ggdtxt.com/\\d+/read_\\d+.html',
            title: '.novelname>a',
            writer: '.pt-bookdetail-info [href^="/author/"]',
            intro: '.pt-bookdetail-intro',
            cover: '.pt-bookdetail-img',
            chapter: '.pt-chapter-cont~.pt-chapter-cont .pt-chapter-cont-detail a[href]',
            deal: async (chapter) => {
                const info = chapter.url.match(/\d+/g);
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `https://www.ggdtxt.com/api/novel/chapter/transcode.html?novelid=${info[0]}&chapterid=${info[1]}&page=1`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText);
                                const title = json.data.chapter.name;
                                const { content } = json.data.chapter;
                                resolve({ title, content });
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // https://www.qiqint.com/
            siteName: '平板电子书网',
            url: '://www.qiqint.com/\\d+/$',
            chapterUrl: '://www.qiqint.com/\\d+/\\d+.html',
            title: 'h1',
            writer: '.author',
            intro: '.intro',
            cover: '.cover>img',
            chapter: '.list>dl>dd>a',
            chapterTitle: 'h1',
            content: '.content',
            elementRemove: 'div',
        },
        { // https://tw.hjwzw.com
            siteName: '黄金屋中文',
            url: 'hjwzw.com/Book/Chapter/\\d+',
            chapterUrl: 'hjwzw.com/Book/Read/\\d+,\\d+',
            title: 'h1',
            writer: '[title^="作者"]',
            chapter: '#tbchapterlist>table>tbody>tr>td>a',
            chapterTitle: 'h1',
            content: '#AllySite+div',
            elementRemove: 'a,b',
            contentReplace: [
                ['(请记|請記)住本站域名.*'],
            ],
        },
        { // http://www.5858xs.com
            siteName: '58小说网',
            url: '://www.5858xs.com/html/\\d+/\\d+/index.html',
            chapterUrl: '://www.5858xs.com/html/\\d+/\\d+/\\d+.html',
            infoPage: () => `http://www.5858xs.com/${window.location.href.split('/')[5]}.html`,
            title: 'h1>b',
            writer: '.info_a li>span',
            intro: '#info_content',
            cover: '#info_content>img',
            chapter: 'td>a[href$=".html"]',
            chapterTitle: 'h1',
            content: '#content',
            elementRemove: 'fieldset,table,div',
        },
        { // https://www.bookba8.com/
            siteName: '在线书吧',
            url: '://www.bookba8.com/mulu-\\d+-list.html',
            chapterUrl: '://www.bookba8.com/read-\\d+-chapter-\\d+.html',
            infoPage: '[href*="book-"][href*="-info.html"]',
            title: '.detail-title>h2',
            writer: '[href^="/author"]',
            intro: '.juqing>dd',
            cover: '.detail-pic>img',
            chapter: '.content>.txt-list>li>a',
            chapterTitle: 'h1',
            content: '.note',
        },
        { // http://www.quanbensw.cn/
            siteName: '全本书屋(quanbensw)',
            url: '://www.quanbensw.cn/index.php\\?s=/Home/Index/articlelist/id/\\d+.html',
            chapterUrl: '://www.quanbensw.cn/index.php\\?s=/Home/Index/info/id/\\d+.html',
            title: 'h4>strong',
            writer: 'h4+p>strong',
            intro: 'h4+p+h5',
            cover: '[alt="avatar"]',
            // chapter: '[href^="/index.php?s=/Home/Index/info/id"]',
            chapterTitle: '.content-header h1',
            content: '.article-story',
        },
        { // https://www.yooread.net/
            siteName: '悠读文学网',
            url: '://www.yooread.net/\\d+/\\d+/$',
            chapterUrl: '://www.yooread.net/\\d+/\\d+/\\d+.html',
            title: '.txt>h1',
            writer: '.wr>a',
            intro: '.last>p',
            cover: '.img>img',
            chapter: '#booklist .bookchapter+table a[href^="/"]',
            chapterTitle: 'h1',
            content: '#TextContent',
            elementRemove: 'div',
        },
        { // https://www.wanbentxt.com/
            siteName: '完本神站',
            url: '://www.wanbentxt.com/\\d+/$',
            chapterUrl: '://www.wanbentxt.com/\\d+/\\d+(_\\d+)?.html',
            title: '.detailTitle>h1',
            writer: '.writer>a',
            intro: '.detailTopMid>table>tbody>tr:nth-child(3)>td:nth-child(2)',
            cover: '.detailTopLeft>img',
            chapter: '.chapter>ul>li>a',
            chapterTitle: '.readerTitle>h2',
            content: '.readerCon',
            contentReplace: [
                [/^\s*(&nbsp;)+谨记我们的网址.*。/m],
                [/^\s*(&nbsp;)+一秒记住.*/m],
                [/^<br>(&nbsp;)+【提示】：.*?。/m],
                [/^<br>(&nbsp;)+看更多好文请搜.*/m],
                [/^<br>(&nbsp;)+《[完本神站]》.*/m],
                [/^<br>(&nbsp;)+喜欢神站记得收藏.*/m],
                [/^<br>(&nbsp;)+支持.*把本站分享那些需要的小伙伴.*/m], // eslint-disable-line no-control-regex
                [/--&gt;&gt;本章未完，点击下一页继续阅读/],
            ],
        },
        { // https://www.qiushubang.com/
            siteName: '求书帮',
            url: '://www.qiushubang.com/\\d+/$',
            chapterUrl: '://www.qiushubang.com/\\d+/\\d+(_\\d+)?.html',
            title: '.bookPhr>h2',
            writer: '.bookPhr>dl>dd:contains("作者")',
            intro: '.introCon>p',
            cover: '.bookImg>img',
            chapter: '.chapterCon>ul>li>a',
            chapterTitle: '.articleTitle>h2',
            content: '.articleCon>p:nth-child(3)',
        },
        { // https://www.lhjypx.net/ // TODO
            siteName: '笔下看书阁',
            url: '://www.lhjypx.net/(novel|other/chapters/id)/\\d+.html',
            chapterUrl: '://www.lhjypx.net/book/\\d+/\\w+.html',
            infoPage: '.breadcrumb>li:nth-child(3)>a',
            title: '.info2>h1',
            writer: '.info2>h3>a',
            intro: '.info2>div>p',
            cover: '.info1>img',
            chapter: '.list-charts [href*="/book/"],.panel-chapterlist [href*="/book/"]',
            chapterTitle: '#chaptername',
            content: '#txt',
        },
        { // http://m.yuzhaige.cc/
            siteName: '御书阁',
            url: '://m.yuzhaige.cc/\\d+/\\d+/$',
            chapterUrl: '://m.yuzhaige.cc/\\d+/\\d+/\\d+(_\\d+)?.html',
            infoPage: '.currency_head>h1>a',
            title: '.cataloginfo>h3',
            writer: '.infotype>p>a[href*="/author/"]',
            intro: '.intro>p',
            chapter: '.chapters a',
            chapterTitle: '#chaptertitle',
            content: (doc, res, request) => {
                const doc1 = new window.DOMParser().parseFromString(res.responseText, 'text/html');
                const order = window.atob(doc1.getElementsByTagName('meta')[7].getAttribute('content')).split(/[A-Z]+%/);
                const codeurl = res.responseText.match(/var codeurl="(\d+)";/)[1] * 1;
                const arrRaw = $('#content', doc1).children().toArray();
                const arr = [];
                for (let i = 0; i < order.length; i++) {
                    const truth = order[i] - ((i + 1) % codeurl);
                    arr[truth] = arrRaw[i];
                }
                return arr.map((i) => i.textContent);
            },
            chapterNext: '.chapterPages>a.curr~a,.p3>a',
        },
        { // https://www.ruth-tshirt.com/
            siteName: '老猫小说',
            filter: () => ($('[src="https://www.laomaoxs.com/static/image/qrcode.png"]').length && window.location.pathname.match(/\d+\.html$/) ? 1 : 0),
            // chapterUrl: '://www.ruth-tshirt.com/ruth1/\\d+/\\w+.html',
            title: ['.h1title > .shuming > a[title]', '.chapter_nav > div:first > a:last', '#header > .readNav > span > a:last', 'div[align="center"] > .border_b > a:last', '.ydselect > .weizhi > a:last', '.bdsub > .bdsite > a:last', '#sitebar > a:last', '.con_top > a:last', '.breadCrumb > a:last'].join(','),
            chapter: ['[id*="list"] a', '[class*="list"] a', '[id*="chapter"] a', '[class*="chapter"] a'].join(','),
            chapterTitle: '.chaptername',
            content: (doc, res, request) => {
                let content = $('.txt', res.responseText).html();
                const str = '的一是了我不人在他有这个上们来到时大地为子中你说生国年着就那和要她出也得里后自以会家可下而过天去能对小多然于心学么之都好看起发当没成只如事把还用第样道想作种开美总从无情己面最女但现前些所同日手又行意动';
                content = content.replace(/[\ue800-\ue863]/g, (matched) => str[matched.charCodeAt(0) - 0xe800]);
                return content;
            },
        },
        { // https://www.19826.net/
            siteName: '19826文学',
            url: '://www.19826.net/\\d+/$',
            chapterUrl: '://www.19826.net/\\d+/\\d+(_\\d+)?.html',
            title: '.bookTitle',
            writer: '.booktag>[href*="author="]',
            intro: '#bookIntro',
            cover: '.img-thumbnail',
            chapter: '#list-chapterAll .panel-chapterlist>dd>a',
            chapterTitle: '.readTitle',
            content: '.panel-readcontent>.panel-body>div[id]',
            chapterNext: async (doc, res, request) => (res.responseText.match(/url = "(.*?)";/) ? res.responseText.match(/url = "(.*?)";/)[1] : []),
        },
        { // https://www.lewenn.com/
            siteName: '乐文小说网',
            url: '://www.lewenn.com/lw\\d+/$',
            chapterUrl: '://www.lewenn.com/lw\\d+/\\d+.html',
            title: '#info>h1',
            writer: '#info>h1+p',
            intro: '#intro',
            cover: '#fmimg>img',
            chapter: '.list dd>a',
            chapterTitle: '.head_title>h2',
            iframe: true,
            content: '#content',
            elementRemove: 'script,div',
        },
        { // http://www.daomubiji.org/
            siteName: '盗墓笔记',
            url: '://www.daomubiji.org/([a-z\\d]+)?$',
            chapterUrl: '://www.daomubiji.org/\\d+.html',
            title: '.mulu>h1',
            chapter: '.panel>ul>li>span>a',
            volume: '.panel>h2',
            chapterTitle: '.bg>h1',
            content: '.bg>.content',
        },
        { // https://www.va-etong.com/
            siteName: '全本小说网',
            url: '://www.va-etong.com/xs/\\d+/$',
            chapterUrl: '://www.va-etong.com/xs/\\d+/\\d+.html',
            title: '.book-text>h1',
            writer: '.book-text>h1+span',
            intro: '.book-text>.intro',
            cover: '.book-img>a>img',
            chapter: '.cf+h3+.cf>li>a',
            chapterTitle: '.chaptername',
            content: async (doc, res, request) => {
                const ssid = res.response.match(/var ssid=(.*?);/)[1];
                const bookid = res.response.match(/bookid=(.*?);/)[1];
                const mybookid = res.response.match(/mybookid=(.*?);/)[1];
                const xid = Math.floor(mybookid / 1000);
                const chapterid = res.response.match(/chapterid=(.*?);/)[1];
                const hou = '.html';

                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter: request.raw,
                        url: `${window.location.origin}/files/article/html${ssid}/${xid}/${bookid}/${chapterid}${hou}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: request.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const content = window.eval(res.responseText); // eslint-disable-line no-eval
                                resolve(content);
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // https://www.shuquge.com/
            siteName: '书趣阁',
            url: '://www.shuquge.com/txt/\\d+/index.html',
            chapterUrl: '://www.shuquge.com/txt/\\d+/\\d+.html',
            title: '.info>h2',
            writer: '.info>.small>span:nth-child(1)',
            intro: '.intro',
            cover: '.cover>img',
            chapter: '.listmain>dl>dt~dt~dd>a',
            volume: '.listmain>dl>dt~dt',
            chapterTitle: '.content>h1',
            content: '#content',
            thread: 1,
            contentReplace: [['https://www.shuquge.com/.*'], ['请记住本书首发域名：www.shuquge.com。书趣阁_笔趣阁手机版阅读网址：m.shuquge.com']],
        },
        { // https://www.kuwx.net/
            siteName: '系统小说网',
            url: '://www.kuwx.net/ku/\\d+/\\d+/',
            chapterUrl: '://www.kuwx.net/ku/\\d+/\\d+/\\d+.html',
            title: '.book_inf h1',
            writer: '.book_inf .zz',
            intro: '.book_inf .jianjie+div',
            cover: '.book_cov>img',
            chapter: '#chapter>a',
            chapterTitle: '.article>h2',
            content: (doc, res, request) => $('#txt>dd', res.responseText).toArray().map((i) => [$(i).data('id'), $(i).html()]).filter((i) => i[0] !== 999)
                .sort((a, b) => a[0] - b[0])
                .map((i) => i[1])
                .join(''),
        },
        // 18X
        { // http://www.6mxs.com/ http://www.baxianxs.com/ http://www.iqqxs.com/
            siteName: '流氓小说网',
            // url: [/6mxs.com\/novel.asp\?id=\d+/, '://www.baxianxs.com/xiaoshuo.asp\\?id=\\d+'],
            // chapterUrl: [/6mxs.com\/pages.asp\?id=\d+/, '://www.baxianxs.com/page.asp\\?id=\\d+'],
            filter: () => ($('.viewxia').length ? ($('.content').length ? 2 : 1) : 0),
            title: '.lookmc>strong',
            writer: '.zl',
            intro: '.js',
            chapter: '.mread:eq(0)>tbody>tr:gt(0) a',
            chapterTitle: 'font>strong',
            content: '[class^="l"],[class^="con"]',
            contentReplace: [
                ['<img src=".*?/([a-z]+\\d?).jpg">', '{$1}'],
                ['{ai}', '爱'],
                ['{ba}', '巴'],
                ['{bang}', '棒'],
                ['{bao}', '饱'],
                ['{bi}', '逼'],
                ['{bi2}', '屄'],
                ['{bo}', '勃'],
                ['{cao}', '操'],
                ['{cao2}', '肏'],
                ['{cha}', '插'],
                ['{chan}', '缠'],
                ['{chao}', '潮'],
                ['{chi}', '耻'],
                ['{chou}', '抽'],
                ['{chuan}', '喘'],
                ['{chuang}', '床'],
                ['{chun}', '春'],
                ['{chun2}', '唇'],
                ['{cu}', '粗'],
                ['{cuo}', '搓'],
                ['{dang}', '荡'],
                ['{dang2}', '党'],
                ['{diao}', '屌'],
                ['{dong}', '洞'],
                ['{dong2}', '胴'],
                ['{fei}', '肥'],
                ['{feng}', '缝'],
                ['{fu}', '腹'],
                ['{gan}', '感'],
                ['{gang}', '肛'],
                ['{gao}', '高'],
                ['{gao2}', '睾'],
                ['{gen}', '根'],
                ['{gong}', '宫'],
                ['{gu}', '股'],
                ['{gui}', '龟'],
                ['{gun}', '棍'],
                ['{huan}', '欢'],
                ['{ji}', '激'],
                ['{ji2}', '鸡'],
                ['{ji3}', '妓'],
                ['{jian}', '贱'],
                ['{jian2}', '奸'],
                ['{jiao}', '交'],
                ['{jin}', '禁'],
                ['{jing}', '精'],
                ['{ku}', '裤'],
                ['{kua}', '胯'],
                ['{lang}', '浪'],
                ['{liao}', '撩'],
                ['{liu}', '流'],
                ['{lou}', '露'],
                ['{lu}', '撸'],
                ['{luan}', '乱'],
                ['{luo}', '裸'],
                ['{man}', '满'],
                ['{mao}', '毛'],
                ['{mi}', '密'],
                ['{mi2}', '迷'],
                ['{min}', '敏'],
                ['{nai}', '奶'],
                ['{nen}', '嫩'],
                ['{niang}', '娘'],
                ['{niao}', '尿'],
                ['{nong}', '弄'],
                ['{nue}', '虐'],
                ['{nv}', '女'],
                ['{pen}', '喷'],
                ['{pi}', '屁'],
                ['{qi}', '骑'],
                ['{qi2}', '妻'],
                ['{qiang}', '枪'],
                ['{ri}', '日'],
                ['{rou}', '肉'],
                ['{rou2}', '揉'],
                ['{ru}', '乳'],
                ['{ru2}', '蠕'],
                ['{rui}', '蕊'],
                ['{sa2i}', '塞'],
                ['{sai}', '塞'],
                ['{sao}', '骚'],
                ['{se}', '色'],
                ['{she}', '射'],
                ['{shen}', '身'],
                ['{shi}', '湿'],
                ['{shu}', '熟'],
                ['{shuang}', '爽'],
                ['{shun}', '吮'],
                ['{tian}', '舔'],
                ['{ting}', '挺'],
                ['{tun}', '吞'],
                ['{tun2}', '臀'],
                ['{tuo}', '脱'],
                ['{wei}', '慰'],
                ['{xi}', '吸'],
                ['{xie}', '泄'],
                ['{xie2}', '邪'],
                ['{xing}', '性'],
                ['{xiong}', '胸'],
                ['{xue}', '穴'],
                ['{ya}', '压'],
                ['{yan}', '艳'],
                ['{yang}', '阳'],
                ['{yang2}', '痒'],
                ['{yao}', '腰'],
                ['{ye}', '液'],
                ['{yi}', '旖'],
                ['{yi2}', '衣'],
                ['{yin}', '阴'],
                ['{yin2}', '淫'],
                ['{yin3}', '吟'],
                ['{ying}', '迎'],
                ['{you}', '诱'],
                ['{yu}', '欲'],
                ['{zhang}', '胀'],
                ['{zuo}', '坐'],
            ],
        },
        { // http://www.22lewen.com/
            siteName: '乐文小说网',
            url: '://www.\\d+lewen.com/read/\\d+(/0)?.html',
            chapterUrl: '://www.\\d+lewen.com/read/\\d+/\\d+(_\\d+)?.html',
            title: '.book-title>h1',
            chapter: '.chapterlist>dd>a',
            chapterTitle: '#BookCon>h1',
            content: '#BookText',
        },
        { // http://www.shubao202.com/index.php http://lawen24.com/
            siteName: '书包网',
            url: ['://www.shubao202.com/book/\\d+', '://lawen24.com/txtbook/\\d+.html'],
            chapterUrl: ['://www.shubao202.com/read/\\d+/\\d+', '://lawen24.com/read/\\d+/\\d+'],
            title: 'h1',
            chapter: '.mulu a',
            chapterTitle: 'h1',
            content: '.mcc',
        },
        { // https://www.cool18.com/bbs4/index.php
            siteName: '禁忌书屋',
            filter: () => (['www.cool18.com'].includes(window.location.host) ? ($('#myform').length ? 2 : 1) : 0),
            chapterUrl: '://www.cool18.com/bbs4/index.php\\?app=forum&act=threadview&tid=\\d+',
            title: 'font>b',
            chapter: 'a:not(:contains("(无内容)"))',
            chapterTitle: 'font>b',
            content: '.show_content>pre',
            chapterPrev: '.show_content>p>a',
            chapterNext: 'body>table td>p:first+ul a:not(:contains("(无内容)")),.show_content>pre a',
            elementRemove: 'font[color*="E6E6DD"],b:contains("评分完成")',
        },
        { // http://www.7zxs.cc/
            siteName: '7z小说网',
            url: '://www.7zxs.cc/ik258/\\d+/\\d+/index.html',
            chapterUrl: '://www.7zxs.cc/ik258/\\d+/\\d+/\\d+.html',
            title: '.title>h2',
            writer: '.title>h2+span',
            chapter: '.ocon>dl>dd>a',
            chapterTitle: '.nr_title>h3',
            content: '#htmlContent',
            contentReplace: [
                ['登陆7z小说网.*'],
            ],
        },
        { // http://www.qdxiaoshuo.net/
            siteName: '青豆小说网',
            url: '://www.qdxiaoshuo.net/book/\\d+.html',
            chapterUrl: '://www.qdxiaoshuo.net/read/\\d+/\\d+.html',
            title: '.kui-left.kui-fs32',
            chapter: '.kui-item>a',
            chapterTitle: 'h1.kui-ac',
            content: '#kui-page-read-txt',
        },
        { // https://www.shushuwu8.com/
            siteName: '书书屋',
            url: '://www.shushuwu8.com/novel/\\d+/$',
            chapterUrl: '://www.shushuwu8.com/novel/\\d+/\\d+.html',
            title: '.ml_title>h1',
            writer: '.ml_title>h1+span',
            chapter: '.ml_main>dl>dd>a',
            chapterTitle: 'h2',
            content: '.yd_text2',
        },
        { // http://www.cuiweijux.com/
            siteName: '翠微居小说网',
            url: '://www.cuiweijux.com/files/article/html/\\d+/\\d+/index.html',
            chapterUrl: '://www.cuiweijux.com/files/article/html/\\d+/\\d+/\\d+.html',
            title: 'td[valign="top"]>div>span:eq(0)',
            writer: 'td[valign="top"]>div>span:eq(1)',
            intro: '.tabvalue>div:nth-child(3)',
            cover: 'img[onerror]',
            chapter: '.chapters:eq(1)>.chapter>a',
            chapterTitle: '.title',
            content: '#content',
        },
        { // http://www.4shubao.com/
            siteName: '4书包',
            url: '://www.4shubao.com/read/\\d+.html',
            chapterUrl: '://www.4shubao.com/read/\\d+/\\d+.html',
            title: 'h1',
            chapter: '.chapterlist a',
            chapterTitle: 'h1',
            content: '#BookText',
        },
        { // http://www.xitxt.net
            siteName: '喜书网',
            url: '://www.xitxt.net/book/\\d+.html',
            chapterUrl: '://www.xitxt.net/read/\\d+_\\d+.html',
            title: 'h1',
            chapter: '.list a',
            chapterTitle: 'h1',
            content: '.chapter',
            elementRemove: 'font',
        },
        { // http://www.shenshuw.com
            siteName: '神书网',
            url: '://www.shenshu.info/s\\d+/',
            chapterUrl: '://www.shenshu.info/s\\d+/\\d+.html',
            title: 'h1',
            chapter: '#chapterlist a',
            chapterTitle: 'h1',
            content: '#book_text',
        },
        { // https://www.quanshuwan.com/
            siteName: '全本书屋',
            url: '://www.quanshuwan.com/book/\\d+.aspx',
            chapterUrl: '://www.quanshuwan.com/article/\\d+.aspx',
            title: 'h1',
            writer: 'h1~p',
            intro: '#bookintroinner',
            cover: '.fm>img',
            chapter: '#readlist a',
            chapterTitle: 'h1',
            content: '#content',
            elementRemove: 'div',
        },
        { // https://www.dzwx520.com/
            siteName: '大众小说网',
            url: '://www.dzwx520.com/book_\\d+/$',
            chapterUrl: '://www.dzwx520.com/book_\\d+/\\d+.html',
            title: 'h1',
            chapter: '.book_list a',
            chapterTitle: 'h1',
            content: '#htmlContent',
            elementRemove: 'script,div',
        },
        { // http://www.mlxiaoshuo.com
            siteName: '魔龙小说网',
            url: '://www.mlxiaoshuo.com/book/.*?.html',
            chapterUrl: '://www.mlxiaoshuo.com/chapter/.*?.html',
            title: '.colorStyleTitle',
            chapter: '.zhangjieUl a',
            chapterTitle: '.colorStyleTitle',
            content: '.textP',
        },
        { // https://www.123xiaoqiang.in/
            siteName: '小强小说网',
            url: '://www.123xiaoqiang.in/\\d+/\\d+/',
            chapterUrl: '://www.123xiaoqiang.in/\\d+/\\d+/\\d+.html',
            title: 'h1',
            chapter: '.liebiao a',
            chapterTitle: 'h2',
            content: '#content',
        },
        { // http://www.haxxs8.com/
            siteName: '海岸线文学网',
            url: '://www.haxxs8.com/files/article/html/\\d+/\\d+/index.html',
            chapterUrl: '://www.haxxs8.com/files/article/html/\\d+/\\d+/\\d+.html',
            infoPage: 'a:contains("返回书页")',
            title: '.book-title>h1',
            writer: '.book-title>h1+em',
            intro: '.book-intro',
            cover: '.book-img>img',
            chapter: '.ccss a',
            chapterTitle: '#content h2',
            content: 'td[id^="content"]',
            elementRemove: 'div,span,font',
        },
        { // http://www.huaisu8.com
            siteName: '怀素吧小说',
            url: '://www.huaisu8.com/\\d+/\\d+/($|#)',
            chapterUrl: '://www.huaisu8.com/\\d+/\\d+/\\d+.html',
            title: '.info>h2',
            chapter: '.index-body .newzjlist:nth-child(4) .dirlist a',
            chapterTitle: '.play-title>h1',
            content: '.txt_tcontent',
        },
        { // https://xxread.net/
            siteName: '肉肉阅读', // 与网易云阅读相同模板
            url: '://xxread.net/book(-\\d+)?.php',
            chapterUrl: '://xxread.net/book_reader.php\\?b=\\d+&c=\\d+',
            title: '.m-bookdetail h3',
            intro: '.m-content .detail>.txt',
            chapter: '.item>a',
            deal: async (chapter) => {
                const info = chapter.url.match(/\d+/g);
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `${window.location.protocol}//xxread.net/getArticleContent.php?sourceUuid=${info[0]}&articleUuid=${info[1]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const json = JSON.parse(res.responseText.match(/(\{.*\})/)[1]);
                                const content = CryptoJS.enc.Base64.parse(json.content).toString(CryptoJS.enc.Utf8);
                                const title = $('h1', content).text();
                                resolve({ content, title });
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                        checkLoad: () => true,
                    }, null, 0, true);
                });
                return content;
            },
            elementRemove: 'h1',
            getChapters: async (doc) => {
                const info = window.location.href.match(/\d+/g);
                const res = await xhr.sync(`https://xxread.net/getBook.php?b=${info[0]}`);
                const json = JSON.parse(res.responseText);
                const chapters = [];
                for (let i = 1; i < json.portions.length; i++) {
                    chapters.push({
                        title: json.portions[i].title,
                        url: `https://xxread.net/book_reader.php?b=${info[0]}&c=${json.portions[i].id}`,
                    });
                }
                return chapters;
            },
        },
        { // https://18h.mm-cg.com/novel/index.htm
            siteName: '18H',
            filter: () => ($('meta[content*="18AV"],meta[content*="18av"]').length ? (window.location.href.match(/novel_\d+.html/) ? 2 : 1) : 0),
            title: '.label>div',
            chapter: '.novel_leftright>span>a:visible',
            chapterTitle: 'h1',
            content: '#novel_content_txtsize',
        },
        { // https://hao.je51.com/ https://je51.com/
            siteName: 'je51',
            url: '://(hao.)?je51.com/st_l.en/st_did.l--.*?.html',
            chapterUrl: '://(hao.)?je51.com/st_l.en/st_did.d--.*?--\\d+.html',
            title: '.story-list-title',
            writer: '#module8>.story-cat-list .author>a',
            intro: '#module8>.story-cat-list .text',
            chapter: '.story-list .container>.autocol>a',
            chapterTitle: '#module8>.navlinks>.navtitle:last',
            content: '#story-text',
        },
        { // https://aastory.space/
            siteName: '疯情书库',
            filter: () => (document.title.match('疯情书库') && ['/archive.php', '/read.php'].includes(window.location.pathname) ? (['/archive.php'].includes(window.location.pathname) ? 1 : 2) : 0),
            // url: '://aastory.space/archive.php\\?id=\\d+',
            // chapterUrl: '://aastory.space/read.php\\?id=\\d+',
            title: '.index_title',
            writer: '.index_info>span',
            chapter: '.section_list>li>a',
            volume: '.section_title',
            chapterTitle: '.chapter_title',
            content: async (doc, res, request) => {
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter: request.raw,
                        url: `${window.location.origin}/_getcontent.php?id=${request.url.match(/id=(\d+)/)[1]}&v=${res.responseText.match(/chapid\+"&v=(.*?)"/)[1]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: request.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const content = res.responseText;
                                resolve(content);
                            } catch (error) {
                                console.error(error);
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
        },
        { // https://aaread.club/ 仿起点样式
            siteName: '疯情阅读',
            url: '://aaread.club/book/\\d+',
            chapterUrl: '://aaread.club/chapter/\\d+/\\d+',
            title: 'h1>em',
            writer: '.writer',
            intro: '.intro',
            cover: '.J-getJumpUrl>img',
            chapter: '.volume>.cf>li>a',
            chapterTitle: '.j_chapterName',
            deal: async (chapter) => {
                const urlArr = chapter.url.split('/');
                const content = await new Promise((resolve, reject) => {
                    xhr.add({
                        chapter,
                        url: `${window.location.origin}/_getcontent.php?id=${urlArr[5]}`,
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            Referer: chapter.url,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        onload(res, request) {
                            try {
                                const content = res.responseText;
                                resolve(content);
                            } catch (error) {
                                resolve('');
                            }
                        },
                    }, null, 0, true);
                });
                return content;
            },
            chapterPrev: (doc) => [$('[id^="chapter-"]', doc).attr('data-purl')],
            chapterNext: (doc) => [$('[id^="chapter-"]', doc).attr('data-nurl')],
        },
        { // https://www.uukanshu.com
            siteName: 'UU看书',
            filter: () => {
                if (window.location.host !== 'www.uukanshu.com') return 0;
                if (document.querySelector('#chapterList > li > a')) return 1;
                if (document.querySelector('#contentbox')) return 2;
                return 0;
            },
            title: 'dd.jieshao_content > h1 > a',
            titleRegExp: /(.+?)最新章节/,
            writer: 'dd.jieshao_content > h2 > a',
            intro: 'dd.jieshao_content > h3',
            cover: 'a.bookImg > img',
            chapter: '#chapterList > li > a',
            volume: '#chapterList > li.volume',
            chapterTitle: 'div.h1title > h1, h1',
            content: '#contentbox',
            elementRemove: '.ad_content, script, style',
            contentReplace: [
                [/[ＵｕUu]+看书\s*[wｗ]+.[ＵｕUu]+[kｋ][aａ][nｎ][ｓs][hｈ][ＵｕUu].[nｎ][eｅ][tｔ]/g, ''],
                [/[ＵｕUu]+看书\s*[wｗ]+.[ＵｕUu]+[kｋ][aａ][nｎ][ｓs][hｈ][ＵｕUu].[cＣｃ][oＯｏ][mＭｍ]/g, ''],
                [/[UＵ]*看书[（(].*?[）)]文字首发。/g, ''],
                [/请记住本书首发域名：。?/g, ''],
                [/笔趣阁手机版阅读网址：/g, ''],
                [/小说网手机版阅读网址：/g, ''],
                [/UU看书\s+欢迎广大书友光临阅读，最新、最快、最火的连载作品尽在UU看书！UU看书。;?/g, ''],
            ],
        },
        { // https://uukanshu.cc
            siteName: 'UU看书繁体',
            filter: () => {
                if (window.location.host !== 'uukanshu.cc') return 0;
                if (document.querySelector('dd > a[href*="/book/"]')) return 1;
                if (document.querySelector('.readcotent')) return 2;
                return 0;
            },
            title: 'h1',
            writer: 'a[href*="authorarticle"]',
            intro: (doc) => {
                const h1 = doc.querySelector('h1');
                const parent = h1?.parentElement;
                const intro = Array.from(parent?.querySelectorAll('p') || []).find((p) => {
                    const text = (p.textContent || '').trim();
                    return text.length > 50 && !text.startsWith('最新章節') && !text.startsWith('更新時間');
                });
                return intro ? intro.textContent.trim() : '';
            },
            cover: 'img[alt]',
            chapter: 'dd > a[href*="/book/"]',
            chapterTitle: 'h1, .readtitle',
            content: '.readcotent',
            elementRemove: 'iframe, ins, .ad_content, script, style',
        },
        { // https://www.630shu.net
            siteName: '630书',
            filter: () => {
                if (window.location.host !== 'www.630shu.net') return 0;
                if (document.querySelector('.zjlist > dd > a')) return 1;
                if (document.querySelector('#content')) return 2;
                return 0;
            },
            title: '#info > h1',
            writer: 'div.options > span.item:nth-child(1) > a',
            intro: '#intro',
            cover: '.img_in > img',
            chapter: '.zjlist > dd > a',
            chapterTitle: '.bookname h1, h1',
            content: '#content',
            elementRemove: 'script, style',
            contentReplace: [
                [/恋上你看书网 WWW\.630SHU\.NET ，最快更新.+最新章节！/g, ''],
            ],
        },
        { // https://www.westnovel.com
            siteName: 'WestNovel',
            filter: () => {
                if (window.location.host !== 'www.westnovel.com') return 0;
                if (document.querySelector('.chapterlist > dd > a')) return 1;
                if (document.querySelector('#BookText')) return 2;
                return 0;
            },
            title: '.btitle > h1 > a',
            writer: (doc) => $('.btitle > em:nth-child(2)', doc).first().text().replace('作者：', '').trim(),
            intro: '.intro-p > p:nth-child(1)',
            cover: '.img-img',
            chapter: '.chapterlist > dd > a',
            chapterTitle: 'h1, .chapter h1',
            content: '#BookText',
            elementRemove: 'div.ads, div.link, h4, script, style',
        },
        { // https://www.256wenku.com and https://www.256wx.org
            siteName: '256文学',
            filter: () => {
                if (!/^www\.(?:256wenku\.com|256wx\.org)$/.test(window.location.host)) return 0;
                if (document.querySelector('.catalog > li > a, .list > li > a')) return 1;
                if (document.querySelector('.book_con')) return 2;
                return 0;
            },
            title: '.art_tit',
            infoPage: () => /\/read\/\d+\/\d+\.html$/.test(location.pathname)
                ? location.href.replace(/\d+\.html(?:[?#].*)?$/, '') : '',
            writer: (doc) => $('#text > span > a[href*="/writer/"], span.bookinfo:nth-child(1) > a, span.bookinfo:nth-child(1)', doc).first().text().replace(/^作者[：:]/, '').trim(),
            intro: '.infotype > p, #nr_history > p:not(.ztread):not(.txtread):not(:first-child)',
            chapter: '.catalog > li > a, .list > li > a',
            chapterTitle: (doc, res, request) => request?.raw?.title?.trim()
                || $(doc).find('#nr_title, .bookname h1, h1').first().text().trim(),
            content: '.book_con',
            elementRemove: 'script, style, iframe, .page, .pagination, .pagination2',
            contentReplace: [[/【256文学将分享[^】]*】/g, '']],
            chapterPrev: '.page a:contains("上一页")',
            chapterNext: '.page a:contains("下一页")',
            getChapters: async () => {
                let doc = document;
                const infoUrl = /\/read\/\d+\/\d+\.html$/.test(location.pathname)
                    ? location.href.replace(/\d+\.html(?:[?#].*)?$/, '') : location.href;
                if (infoUrl !== location.href) doc = await Rule.helpers.requestDoc(infoUrl, { cache: false });
                const seen = new Set();
                const chapters = Array.from(doc.querySelectorAll('.catalog > li > a, .list > li > a')).map((a) => ({
                    title: a.textContent.trim(),
                    url: new URL(a.getAttribute('href'), infoUrl).href,
                })).filter((chapter) => {
                    if (seen.has(chapter.url)) return false;
                    seen.add(chapter.url);
                    return true;
                });
                if (!chapters.length) throw new Error('256文学: Không tìm thấy danh sách chương. Hãy kiểm tra trang hoặc xác minh rồi thử lại.');
                return chapters;
            },
        },
        { // https://m.bixiange.me -> https://bixiange.xyz
            siteName: '笔仙阁',
            filter: () => {
                if (!['m.bixiange.me', 'bixiange.xyz'].includes(window.location.host)) return 0;
                if (document.querySelector('div.catalog > ul > li > a')) return 1;
                if (document.querySelector('#mycontent')) return 2;
                return 0;
            },
            title: 'h1',
            writer: (doc) => $('div.descTip > p:nth-of-type(2) > span', doc).first().text().replace('作者：', '').trim(),
            intro: 'div.descInfo > p',
            cover: 'div.cover > img',
            chapter: 'div.catalog > ul > li > a',
            chapterTitle: 'h1, .read_title',
            content: '#mycontent',
            elementRemove: 'script, style',
        },
        { // https://www.biquge345.com
            siteName: '笔趣阁345',
            filter: () => {
                if (window.location.host !== 'www.biquge345.com') return 0;
                if (document.querySelector('div.border > ul.info > li > a')) return 1;
                if (document.querySelector('#txt')) return 2;
                return 0;
            },
            title: 'h1',
            writer: 'div.xinxi > span.x1 > a',
            intro: 'div.xinxi > div.x3',
            cover: 'div.zhutu > img',
            chapter: 'div.border > ul.info > li > a',
            chapterTitle: 'h1',
            content: '#txt',
            elementRemove: 'p, script, style',
        },
        { // https://www.beqege.cc
            siteName: '笔趣阁CC',
            filter: () => {
                if (window.location.host !== 'www.beqege.cc') return 0;
                if (document.querySelector('#list > dl > dd > a')) return 1;
                if (document.querySelector('#content')) return 2;
                return 0;
            },
            title: '#info > h1, h1',
            writer: (doc) => {
                const text = $('#info > p', doc).first().text();
                return (text.split('作    者：')[1] || text.replace(/^作\s*者\s*[：:]/, '')).trim();
            },
            intro: '#intro > p, #intro',
            cover: '#fmimg > img',
            chapter: '#list > dl > dd > a',
            chapterTitle: '.bookname h1, h1',
            content: '#content',
            elementRemove: 'script, style',
            contentReplace: [['zw443sx', '']],
        },
        { // https://www.trxs.cc https://www.jpxs123.com
            siteName: '同人小说网',
            filter: () => {
                if (!['www.trxs.cc', 'trxs.cc', 'www.jpxs123.com', 'jpxs123.com'].includes(window.location.host)) return 0;
                if (document.querySelector('div.book_list > ul.clearfix > li > a')) return 1;
                if (document.querySelector('.read_chapterDetail')) return 2;
                return 0;
            },
            title: (doc) => $('.infos > h1', doc).first().text().split('(')[0].trim(),
            writer: (doc) => $('.date > span > a, .date > span', doc).first().text().replace(/^作者：?/, '').trim(),
            intro: '.infos > p',
            cover: '.pic > img',
            chapter: 'div.book_list > ul.clearfix > li > a',
            chapterTitle: '.read_chapterName h1, h1',
            content: '.read_chapterDetail',
            elementRemove: 'script, style',
        },
        { // https://www.wanbengo.com
            siteName: '完本神站',
            url: '://www\\.wanbengo\\.com/\\d+/$',
            chapterUrl: '://www\\.wanbengo\\.com/\\d+/\\d+(_\\d+)?\\.html',
            filter: () => {
                if (window.location.host !== 'www.wanbengo.com') return 0;
                if (document.querySelector('.chapter li > a')) return 1;
                if (document.querySelector('.readerCon')) return 2;
                return 0;
            },
            title: '.detailTitle > h1',
            writer: '.writer > a',
            intro: '.detailTopMid > table:nth-child(3) tr:nth-child(3) > td:nth-child(2)',
            cover: '.detailTopLeft > img',
            chapter: '.chapter li > a',
            chapterTitle: '.readerTitle h1, .readerTitle h2, h1',
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 10; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('.readerTitle h1, .readerTitle h2, h1').first().text().trim();
                    const content = $doc.find('.readerCon').first().clone();
                    content.find('script, style, div[style], a').remove();
                    let html = content.html() || '';
                    html = html
                        .replace(/^\s*(?:<p>)?\s*【提示】：.*?<\/p>/im, '')
                        .replace(/^\s*(?:<p>)?\s*【看书助手】.*?<\/p>/im, '')
                        .replace(/百万热门书籍终身无广告免费阅读/g, '')
                        .replace(/【完本神站】/g, '')
                        .replace(/一秒记住、永不丢失！/g, '')
                        .replace(/--&gt;&gt;本章未完，点击下一页继续阅读/g, '')
                        .replace(/\s+$/g, '');
                    if (html.trim()) parts.push(html);
                    const nextHref = $doc.find('.readPage a').filter((idx, el) => $(el).text().includes('下一页')).first().attr('href');
                    const nextUrl = nextHref ? helpers.absoluteUrl(nextHref, pageUrl) : '';
                    pageUrl = /_\d+\.html(?:$|[?#])/.test(nextUrl) ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            contentReplace: [
                [/^\s*(&nbsp;)+谨记我们的网址.*。/m],
                [/^\s*(&nbsp;)+一秒记住.*/m],
                [/^<br>(&nbsp;)+【提示】：.*?。/m],
                [/^<br>(&nbsp;)+看更多好文请搜.*/m],
                [/^<br>(&nbsp;)+《[完本神站]》.*/m],
                [/^<br>(&nbsp;)+喜欢神站记得收藏.*/m],
                [/^<br>(&nbsp;)+支持.*把本站分享那些需要的小伙伴.*/m],
                [/--&gt;&gt;本章未完，点击下一页继续阅读/g, ''],
            ],
            thread: 1,
        },
        { // https://www.qbtr.cc
            siteName: '全本同人小说',
            url: '://www\\.qbtr\\.cc/tongren/\\d+\\.html',
            chapterUrl: '://www\\.qbtr\\.cc/tongren/\\d+/\\d+\\.html',
            filter: () => {
                if (window.location.host !== 'www.qbtr.cc') return 0;
                if (document.querySelector('ul.clearfix > li > a')) return 1;
                if (document.querySelector('div.read_chapterDetail')) return 2;
                return 0;
            },
            title: 'div.infos > h1',
            writer: (doc) => $('div.infos > div.date > span', doc).first().text().replace(/^作者：?/, '').trim(),
            intro: 'div.infos > p',
            cover: () => 'https://www.qbtr.cc/skin/default/images/bbb2.png',
            chapter: 'ul.clearfix > li > a',
            chapterTitle: '.read_chapterName h1, h1',
            content: 'div.read_chapterDetail',
            elementRemove: 'script, style',
        },
        { // https://www.xbanxia.cc
            siteName: '半夏小说',
            url: '://www\\.xbanxia\\.cc/books/\\d+\\.html',
            chapterUrl: '://www\\.xbanxia\\.cc/books/\\d+/\\d+\\.html',
            filter: () => {
                if (window.location.host !== 'www.xbanxia.cc') return 0;
                if (document.querySelector('div.book-list > ul > li > a')) return 1;
                if (document.querySelector('#nr1')) return 2;
                return 0;
            },
            title: 'div.book-describe > h1',
            writer: 'div.book-describe > p:first-of-type > a',
            intro: 'div.book-describe > div.describe-html > p:first-of-type',
            cover: (doc) => {
                const img = $('div.book-img > img', doc).first();
                return img.attr('data-original') || img.attr('src') || '';
            },
            chapter: 'div.book-list > ul > li > a',
            chapterTitle: '#nr_title, h1.post-title',
            content: '#nr1',
            elementRemove: 'script, style, iframe, span, div[style]',
            contentReplace: [
                [/半夏小说，快乐很多/g, ''],
                [/半夏小說，快樂很多/g, ''],
            ],
        },
        { // https://www.zhenhunxiaoshuo.com
            siteName: '镇魂小说网',
            url: '://www\\.zhenhunxiaoshuo\\.com/[^/]+/$',
            chapterUrl: '://www\\.zhenhunxiaoshuo\\.com/\\d+\\.html',
            filter: () => {
                if (window.location.host !== 'www.zhenhunxiaoshuo.com') return 0;
                if (document.querySelector('.focusbox-title') && document.querySelector('article.excerpt > a')) return 1;
                if (document.querySelector('article.article-content')) return 2;
                return 0;
            },
            title: '.focusbox-title, h1',
            writer: (doc) => {
                const html = $('div.focusbox-text > p', doc).first().html() || '';
                const firstLine = html.split(/<br\s*\/?>/i)[0] || '';
                return firstLine.replace(/<[^>]+>/g, '').replace(/^作者：?/, '').trim();
            },
            intro: (doc) => {
                const html = $('div.focusbox-text > p', doc).first().html() || '';
                return html
                    .split(/<br\s*\/?>/i)
                    .slice(1)
                    .map((line) => line.replace(/<[^>]+>/g, '').trim())
                    .filter(Boolean)
                    .join('\n');
            },
            chapter: 'article.excerpt > a',
            chapterTitle: '.article-title, h1',
            content: 'article.article-content',
            elementRemove: 'script, style, iframe, ins, .adsbygoogle',
        },
        { // https://www.akatsuki-novels.com
            siteName: '暁',
            url: '://www\\.akatsuki-novels\\.com/stories/index/novel_id~\\d+',
            chapterUrl: '://www\\.akatsuki-novels\\.com/stories/view/\\d+/novel_id~\\d+',
            filter: () => {
                if (window.location.host !== 'www.akatsuki-novels.com') return 0;
                if (document.querySelector('#LookNovel') && document.querySelector('table.list td > a')) return 1;
                if (document.querySelector('.body-novel')) return 2;
                return 0;
            },
            title: '#LookNovel',
            writer: '.box.story > h3.font-bb:nth-last-of-type(1) > a',
            intro: '.box.story.body-normal > .body-normal > div',
            cover: 'div.font-bb > center > img',
            chapter: 'table.list td > a',
            chapterTitle: '#LookNovel, h2, .font-bb',
            content: '.body-novel',
            getChapters: async (doc) => {
                const chapters = [];
                let volume = '';
                doc.querySelectorAll('table.list tr').forEach((row) => {
                    const header = row.querySelector('td[colspan] > b');
                    if (header) {
                        volume = header.textContent.trim();
                        return;
                    }
                    row.querySelectorAll('td > a[href*="/stories/view/"]').forEach((link) => {
                        chapters.push({
                            title: link.textContent.trim(),
                            url: link.href,
                            volume,
                        });
                    });
                });
                return chapters;
            },
            deal: async (chapter) => {
                const doc = await Rule.helpers.requestDoc(chapter.url);
                doc.querySelectorAll('center > img').forEach((img) => {
                    const parent = img.parentElement;
                    if (parent) parent.replaceWith(img);
                });
                const content = document.createElement('div');
                const nodes = Array.from(doc.querySelectorAll('.body-novel, .body-novel + hr'));
                if (nodes.length > 1) {
                    const previous = nodes[0].previousElementSibling;
                    if (previous && previous.nodeName.toLowerCase() === 'div') nodes.unshift(previous);
                }
                nodes.forEach((node) => {
                    const clone = node.cloneNode(true);
                    if (clone instanceof HTMLDivElement && clone.className === 'body-novel') {
                        clone.innerHTML = clone.innerHTML
                            .replace(/\r?\n/g, '')
                            .replace(/<br\s*\/?>/gi, '</p><p>');
                        content.insertAdjacentHTML('beforeend', `<p>${clone.innerHTML}</p>`);
                    } else {
                        content.appendChild(clone);
                    }
                });
                return {
                    title: $('h2, #LookNovel, .font-bb', doc).first().text().trim() || chapter.title,
                    content: content.innerHTML,
                };
            },
            thread: 2,
        },
        {
            siteName: '69shuba',
            url: /69shuba\.(?:cx|com)\/book\/\d+(?:\.htm|\/)?(?:[?#].*)?$/,
            chapterUrl: /69shuba\.(?:cx|com)\/txt\/\d+\/\d+(?:\.html?)?(?:[?#].*)?$/,
            charset: 'gbk',
            infoPage: () => {
                const match = window.location.pathname.match(/\/(?:book|txt)\/(\d+)/);
                return match ? `https://www.69shuba.com/book/${match[1]}.htm` : window.location.href;
            },
            cover: 'div.bookimg2 img, .bookimg img, .bookcover img',
            title: '.booknav2 > h1 > a, .booknav2 h1, h1 a[href*="/book/"], h1',
            writer: '.booknav2 p:nth-of-type(1) a, .booknav2 a[href*="/author"], a[href*="/zuozhe"], a[href*="/author"]',
            intro: 'div.navtxt, #intro, .intro, .bookintro',
            chapter: 'a[href*="/txt/"]',
            deal: async (chapter) => {
                const rule = Rule.special.find(i => i.siteName === '69shuba');
                const parseChapter = async (res) => {
                    const doc = Rule.helpers.parseHtml(res.responseText || res.response || '');
                    const title = rule.chapterTitle(doc) || chapter.title;
                    if (rule.contentCheck && !rule.contentCheck(doc, res, { raw: chapter })) {
                        throw new Error('69shuba direct reader không trả về nội dung chương hợp lệ');
                    }
                    const content = await rule.content(doc, res, { raw: chapter });
                    if (!content || !String(content).trim()) throw new Error('69shuba reader không trả về nội dung chương');
                    return { title, content };
                };

                try {
                    const res = await xhr.sync(chapter.url, null, {
                        method: 'GET',
                        responseType: 'text',
                        overrideMimeType: 'text/html; charset=gbk',
                        headers: { Referer: chapter.url },
                        timeout: Config.timeout
                    });
                    return await parseChapter(res);
                } catch (directError) {
                    console.warn('[69shuba] Tải trực tiếp thất bại, thử fallback r.jina.ai:', chapter.url, directError);
                    const readerUrl = `https://r.jina.ai/http://${chapter.url}`;
                    const res = await xhr.sync(readerUrl, null, {
                        method: 'GET',
                        responseType: 'text',
                        overrideMimeType: 'text/html; charset=UTF-8',
                        headers: { 'X-Respond-With': 'html' },
                        timeout: Config.timeout
                    });
                    return await parseChapter(res);
                }
            },
            getChapters: async (doc) => {
                const currentChapter = window.location.href.match(/69shuba\.(?:cx|com)\/txt\/\d+\/\d+/);
                if (currentChapter) {
                    const title = $('.txtnav h1.hide720, .txtnav h1, h1.hide720, h1', doc).first().text().trim();
                    return [{ title, url: window.location.href }];
                }
                const chapters = Rule.helpers.mapChapters('a[href*="/txt/"]', doc)
                    .filter(chapter => /69shuba\.(?:cx|com)\/txt\/\d+\/\d+(?:\.html?)?(?:[?#].*)?$/.test(chapter.url));
                return Rule.helpers.uniqueBy(chapters, chapter => chapter.url);
            },
            chapterTitle: (doc) => $('.txtnav h1.hide720, .txtnav h1, h1.hide720, h1', doc).first().text().trim(),
            contentCheck: (doc, res, request) => {
                const title = (doc && doc.title || '').trim();
                const bodyText = $('body', doc).text().replace(/\s+/g, ' ').trim();
                const requestTitle = (request && request.raw && request.raw.title || '').replace(/\s+/g, ' ').trim();
                const bodyCompact = bodyText.replace(/\s+/g, '');
                const requestTitleCompact = requestTitle.replace(/\s+/g, '');
                if (/Just a moment|Enable JavaScript and cookies|403 Forbidden|Access denied|cf-error/i.test(`${title} ${bodyText}`) || $('#challenge-error-text', doc).length) {
                    console.error('[69shuba] Cloudflare challenge khi tải chương:', request && request.raw && request.raw.url);
                    return false;
                }
                const hasContent = $('.txtnav, #content, .content, .read-content, article', doc).length > 0
                    || (bodyText.length > 600 && (!requestTitleCompact || bodyCompact.includes(requestTitleCompact)) && /第\s*\d+\s*章/.test(bodyText));
                if (!hasContent) {
                    console.error('[69shuba] Không tìm thấy nội dung chương:', request && request.raw && request.raw.url, title, bodyText.slice(0, 160));
                }
                return hasContent;
            },
            content: (doc, res, request) => {
                let content = $('.txtnav, #content, .content, .read-content, article', doc).first().clone();
                if (!content.length) {
                    content = $('body', doc).first().clone();
                    const title = $('.txtnav h1.hide720, .txtnav h1, h1.hide720, h1', doc).first().text().trim()
                        || (request && request.raw && request.raw.title || '').trim();
                    const lines = content.text().split(/\n+/).map(line => line.trim()).filter(Boolean);
                    const titleIndex = title ? lines.findIndex(line => line.includes(title)) : -1;
                    const chapterLines = (titleIndex >= 0 ? lines.slice(titleIndex + 1) : lines)
                        .filter(line => !/上一章|下一章|返回目录|加入书签|推荐阅读|最新网址|69书吧|六九书吧|书架|报错|评论|目录/.test(line));
                    return chapterLines.join('\n').trim();
                }
                content.find('h1.hide720, h1, .txtinfo, #txtright, .bottom-ad, .page1, script, style, iframe, ins').remove();
                content.find('br').replaceWith('\n');
                return (content.html() || '')
                    .replace(/最[⊥\s]*新[⊥\s]*小[⊥\s]*说[⊥\s]*在[⊥\s]*六[⊥\s]*9[⊥\s]*书[⊥\s]*吧[⊥\s]*首[⊥\s]*发[!！]?/g, '')
                    .replace(/\uFEFF/g, '')
                    .trim();
            },
            elementRemove: 'script,style,iframe,ins',
            chapterPrev: '.page1 a:contains("上一章")',
            chapterNext: '.page1 a:contains("下一章")'
        }
    ,
        { // https://m.mjyhb.com
            siteName: '三五中文',
            url: '://m\\.mjyhb\\.com/info_[^/]+/$',
            chapterUrl: '://m\\.mjyhb\\.com/read_[^/]+/[^/]+(?:_\\d+)?\\.html',
            filter: () => {
                if (window.location.host !== 'm.mjyhb.com') return 0;
                if (document.querySelector('div.info_chapters > ul.p2:last-of-type > li > a')) return 1;
                if (document.querySelector('#novelcontent')) return 2;
                return 0;
            },
            title: 'h1',
            writer: (doc) => $('div.tab > p.p1', doc).first().text().replace(/^作者：?/, '').trim(),
            intro: (doc) => $('meta[property="og:description"]', doc).attr('content') || '',
            cover: 'div.tu > img',
            chapter: 'div.info_chapters > ul.p2:last-of-type > li > a',
            chapterTitle: '#novelcontent',
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/([^/_.]+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 10; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('#novelcontent').prevAll('h1').first().text().trim();
                    const content = $doc.find('#novelcontent').first().clone();
                    content.find('script, style, p').remove();
                    let html = content.html() || '';
                    html = html
                        .replace(/内容未完，下一页继续阅读/g, '')
                        .replace(/三五中文/g, '')
                        .trim();
                    if (html) parts.push(html);
                    const next = $doc.find('div.page_chapter > ul > li:last-of-type > a')
                        .filter((idx, el) => $(el).text().includes('下一页'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            thread: 1,
        },
        { // https://m.shauthor.com
            siteName: '大众文学',
            url: '://m\\.shauthor\\.com/info_[^/]+/$',
            chapterUrl: '://m\\.shauthor\\.com/read_[^/]+/[^/]+(?:_\\d+)?\\.html',
            filter: () => {
                if (window.location.host !== 'm.shauthor.com') return 0;
                if (document.querySelector('div.info_chapters > ul.p2:last-of-type > li > a')) return 1;
                if (document.querySelector('#novelcontent')) return 2;
                return 0;
            },
            title: 'h1',
            writer: (doc) => $('div.tab > p.p1', doc).first().text().replace(/^作者：?/, '').trim(),
            intro: (doc) => $('meta[property="og:description"]', doc).attr('content') || '',
            cover: 'div.tu > img',
            chapter: 'div.info_chapters > ul.p2:last-of-type > li > a',
            chapterTitle: '#novelcontent',
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/([^/_.]+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 10; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('#novelcontent').prevAll('h1').first().text().trim();
                    const content = $doc.find('#novelcontent').first().clone();
                    content.find('script, style, p').remove();
                    let html = content.html() || '';
                    html = html
                        .replace(/内容未完，下一页继续阅读/g, '')
                        .replace(/shauthor|大众文学/g, '')
                        .trim();
                    if (html) parts.push(html);
                    const next = $doc.find('div.page_chapter > ul > li:last-of-type > a')
                        .filter((idx, el) => $(el).text().includes('下一页'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            thread: 1,
        },
        { // https://b.guidaye.cc
            siteName: '名著阅读',
            url: '://b\\.guidaye\\.cc/[^/]+/\\d+/$',
            chapterUrl: '://b\\.guidaye\\.cc/[^/]+/\\d+/\\d+\\.html',
            filter: () => {
                if (window.location.host !== 'b.guidaye.cc') return 0;
                if (document.querySelector('#list-ol a[href*=".html"]')) return 1;
                if (document.querySelector('article.article-post')) return 2;
                return 0;
            },
            title: 'h1.secondfont, h1',
            writer: (doc) => $('.col-lg-9 p.mb-3 a[href*="/writer/"], a[href*="/writer/"]', doc).first().text().trim(),
            intro: (doc) => $('.col-lg-9 > p.mb-3', doc).last().text().replace(/……$/, '').trim(),
            cover: '.col-lg-3 img, img[alt*="在线阅读"]',
            chapter: '#list-ol a[href*=".html"]',
            chapterTitle: 'h1.secondfont, h1',
            content: 'article.article-post',
            elementRemove: 'script, style, iframe, .ad-slot',
        },
        { // https://m.niupizhi.net
            siteName: '无限小说网',
            url: '://m\\.niupizhi\\.net/\\d+/\\d+/$',
            chapterUrl: '://m\\.niupizhi\\.net/\\d+/\\d+/\\d+(?:_\\d+)?\\.html',
            filter: () => {
                if (window.location.host !== 'm.niupizhi.net') return 0;
                if (document.querySelector('div.info_chapters > ul.p2:last-of-type > li > a')) return 1;
                if (document.querySelector('#novelcontent')) return 2;
                return 0;
            },
            title: 'h1',
            writer: (doc) => $('div.tab > p.p1', doc).first().text().replace(/^作者：?/, '').trim(),
            intro: (doc) => $('meta[property="og:description"]', doc).attr('content') || '',
            cover: 'div.tu > img',
            chapter: 'div.info_chapters > ul.p2:last-of-type > li > a',
            chapterTitle: '#novelcontent',
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/(\d+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];
                const decodeContent = (doc) => {
                    const scriptText = Array.from(doc.scripts)
                        .map((script) => script.textContent || '')
                        .find((text) => /var\s+content\s*=\s*new\s+Array\s*\(/.test(text)) || '';
                    const match = scriptText.match(/var\s+content\s*=\s*new\s+Array\s*\(([\s\S]*?)\)\s*;\s*getread\s*\(/);
                    if (!match) return '';
                    try {
                        const encoded = JSON.parse(`[${match[1]}]`).join('');
                        const binary = atob(encoded);
                        if (typeof TextDecoder !== 'undefined') {
                            const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
                            return new TextDecoder('utf-8').decode(bytes);
                        }
                        return decodeURIComponent(escape(binary));
                    } catch (err) {
                        console.error(err);
                        return '';
                    }
                };
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('#novelcontent').prevAll('h1').first().text().trim();
                    const content = $('<div></div>').html(decodeContent(doc) || $doc.find('#novelcontent').first().html() || '');
                    content.find('script, style, p').remove();
                    let html = content.html() || '';
                    html = html
                        .replace(/内容未完，下一页继续阅读/g, '')
                        .replace(/【本章阅读完毕，更多请搜索[\s\S]*?阅读更多精彩小说】/g, '')
                        .replace(/无限小说网|笔趣阁/g, '')
                        .trim();
                    if (html && !/内容加载中，请稍后/.test(content.text())) parts.push(html);
                    const next = $doc.find('div.page_chapter > ul > li:last-of-type > a')
                        .filter((idx, el) => $(el).text().includes('下一页'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            thread: 1,
        },
        { // https://www.zjsw.org
            siteName: '爪机书屋',
            url: '://www\\.zjsw\\.org/read/\\d+/$',
            chapterUrl: '://www\\.zjsw\\.org/read/\\d+/\\d+(?:_\\d+)?\\.html',
            filter: () => {
                if (window.location.host !== 'www.zjsw.org') return 0;
                if (document.querySelector('.link_14 dl dd > a')) return 1;
                if (document.querySelector('#content')) return 2;
                return 0;
            },
            title: (doc) => {
                const title = $('h1.f20h', doc).first().clone();
                title.find('em').remove();
                return title.text().trim();
            },
            writer: (doc) => $('h1.f20h em', doc).first().text().replace(/^作者[：:]/, '').trim(),
            intro: (doc) => {
                const intro = $('div.intro', doc).first().clone();
                intro.find('p.book_keywords, script').remove();
                return intro.text().trim();
            },
            cover: 'div.pic > img',
            chapter: '.link_14 dl dd > a',
            chapterTitle: '.kfyd > h2',
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/(\d+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('.kfyd > h2').first().text().trim();
                    const content = $doc.find('#content').first().clone();
                    content.find('script, style').remove();
                    let html = content.html() || '';
                    html = html
                        .replace(/<p>\s*喜欢[^<]*?爪机书屋更新速度全网最快。?\s*<\/p>/g, '')
                        .replace(/喜欢[^<]*?爪机书屋更新速度全网最快。?/g, '')
                        .replace(/爪机书屋更新速度全网最快/g, '')
                        .trim();
                    if (html) parts.push(html);
                    const next = $doc.find('#thumb a')
                        .filter((idx, el) => $(el).text().trim() === '下一页')
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            thread: 1,
        },
        { // https://www.haiwaishubao1.com
            siteName: '海外书包',
            url: '://www\\.haiwaishubao1\\.com/book/\\d+/$',
            chapterUrl: '://www\\.haiwaishubao1\\.com/book/\\d+/\\d+(?:_\\d+)?\\.html',
            filter: () => {
                if (window.location.host !== 'www.haiwaishubao1.com') return 0;
                if (document.querySelector('.BGsectionOne-top-right, #list a[href*="/book/"]')) return 1;
                if (document.querySelector('#content')) return 2;
                return 0;
            },
            title: (doc) => $('meta[property="og:title"]', doc).attr('content') || $('h1.book', doc).text().trim(),
            writer: (doc) => $('meta[property="og:novel:author"]', doc).attr('content') || $('.BGsectionOne-top-right > p.author a', doc).first().text().trim(),
            intro: (doc) => $('meta[property="og:description"]', doc).attr('content') || $('#intro .BGsectionTwo-bottom', doc).text().trim(),
            cover: '.BGsectionOne-top-left > img',
            chapter: '#list a[href*="/book/"]',
            chapterTitle: '#chapterTitle',
            getChapters: async (doc) => {
                const helpers = Rule.helpers;
                const indexLink = doc.querySelector('a[href^="/index/"]');
                if (!indexLink) return [];
                const firstIndexUrl = helpers.absoluteUrl(indexLink.getAttribute('href'), location.href);
                const firstIndexDoc = await helpers.requestDoc(firstIndexUrl);
                const indexUrls = Array.from(firstIndexDoc.querySelectorAll('#indexselect option'))
                    .map((option) => helpers.absoluteUrl(option.getAttribute('value'), firstIndexUrl));
                if (!indexUrls.length) indexUrls.push(firstIndexUrl);
                const seenIndex = new Set();
                const chapters = [];
                for (const indexUrl of indexUrls) {
                    if (!indexUrl || seenIndex.has(indexUrl)) continue;
                    seenIndex.add(indexUrl);
                    const indexDoc = indexUrl === firstIndexUrl ? firstIndexDoc : await helpers.requestDoc(indexUrl);
                    indexDoc.querySelectorAll('li.BCsectionTwo-top-chapter > a[href*="/book/"]').forEach((link) => {
                        chapters.push({
                            title: link.textContent.trim(),
                            url: helpers.absoluteUrl(link.getAttribute('href'), indexUrl),
                        });
                    });
                }
                return chapters;
            },
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const pages = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/(\d+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('#chapterTitle').first().text().trim().replace(/（\d+\s*\/\s*\d+）$/, '');
                    const content = $doc.find('#content').first().clone();
                    content.find('script, style').remove();
                    pages.push(Array.from(content.children()).map((node) => node.outerHTML || node.textContent || ''));
                    const next = $doc.find('section.RBGsectionTwo li.RBGsectionTwo-right a, section.RBGsectionFour li.RBGsectionTwo-right a')
                        .filter((idx, el) => $(el).text().includes('下一页'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                }
                const merged = [];
                pages.forEach((paragraphs, pageIndex) => {
                    paragraphs.forEach((html, paragraphIndex) => {
                        if (pageIndex > 0 && paragraphIndex === 0 && merged.length) {
                            merged[merged.length - 1] = merged[merged.length - 1].replace(/<\/p>\s*$/i, '') + html.replace(/^<p[^>]*>/i, '');
                        } else {
                            merged.push(html);
                        }
                    });
                });
                return {
                    title,
                    content: merged.join(''),
                };
            },
            thread: 1,
        },
        { // https://twkan.com
            siteName: '台灣小說網',
            url: '://twkan\\.com/book/\\d+\\.html',
            chapterUrl: '://twkan\\.com/book/\\d+/\\d+\\.html',
            filter: () => {
                if (window.location.host !== 'twkan.com') return 0;
                if (document.querySelector('a.btn.more-btn[href*="/index.html"], .booknav2, .navtxt')) return 1;
                if (document.querySelector('#txtcontent0')) return 2;
                return 0;
            },
            title: 'h1',
            writer: '.booknav2 > p:nth-child(3) > a',
            intro: '.navtxt',
            cover: '.bookimg2 > img',
            chapterTitle: 'h1, .readtitle',
            getChapters: async (doc) => {
                const helpers = Rule.helpers;
                const menuLink = doc.querySelector('a.btn.more-btn[href*="/index.html"]');
                if (!menuLink) return [];
                const menuUrl = helpers.absoluteUrl(menuLink.getAttribute('href'), location.href);
                const articleId = (menuUrl.match(/\/book\/(\d+)\/index\.html/) || [])[1];
                if (!articleId) return [];
                const listDoc = await helpers.requestDoc(`https://twkan.com/ajax_novels/chapterlist/${articleId}.html`);
                return Array.from(listDoc.querySelectorAll('ul a[href]')).map((link) => ({
                    title: link.textContent.trim(),
                    url: helpers.absoluteUrl(link.getAttribute('href'), location.href),
                }));
            },
            deal: async (chapter) => {
                const doc = await Rule.helpers.requestDoc(chapter.url);
                const content = $('#txtcontent0', doc).first().clone();
                content.find('.hide720, .txtcenter, .bottom-ad, script, style').remove();
                let html = content.html() || '';
                html = html
                    .replace(/【.*台灣小說網.*】/g, '')
                    .replace(/（.*台灣小說網.*）/g, '')
                    .replace(/本書由.*首發/g, '')
                    .replace(/本書首發.*讀體驗/g, '')
                    .replace(/GOOGLE搜索TWKAN/gi, '')
                    .replace(/.*台灣小說網.*(隨時.|超全|超讚|超實用|超順暢|超流暢|超方便|超好用|超貼心|超給力|超省心|超靠譜|輕鬆讀|輕鬆看|任你.|等你尋)/g, '')
                    .replace(/\(本章完\)/g, '');
                const wrapper = $('<div></div>').html(html);
                wrapper.contents().filter((idx, node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim()).each((idx, node) => {
                    $(node).replaceWith(`<p>${node.textContent.trim()}</p>`);
                });
                wrapper.find('p').each((idx, p) => {
                    if (!/<br\s*\/?>/i.test(p.innerHTML)) return;
                    const paragraphs = p.innerHTML.split(/<br\s*\/?>/i)
                        .map((part) => part.trim())
                        .filter(Boolean)
                        .map((part) => `<p>${part}</p>`)
                        .join('');
                    $(p).replaceWith(paragraphs);
                });
                return {
                    title: $(doc).find('h1, .readtitle').first().text().trim() || chapter.title,
                    content: wrapper.html(),
                };
            },
            thread: 1,
        },
        { // https://book.xbookcn.net
            siteName: 'XBookCN',
            url: '://book\\.xbookcn\\.net/search/label/',
            chapterUrl: '://book\\.xbookcn\\.net/\\d{4}/\\d{2}/[^?#]+\\.html',
            filter: () => {
                if (window.location.host !== 'book.xbookcn.net') return 0;
                if (document.querySelector('.status-msg-body, #Blog1_blog-pager-older-link')) return 1;
                if (document.querySelector('.entry-content')) return 2;
                return 0;
            },
            title: '.status-msg-body',
            writer: (doc) => $('.entry-content > p:nth-child(1)', doc).first().text().split('：')[1]?.trim() || '',
            intro: '.entry-content',
            cover: '',
            chapterTitle: 'h1.entry-title, h3.post-title, h3 > a',
            getChapters: async (doc) => {
                const helpers = Rule.helpers;
                const chapters = [];
                const seenPages = new Set();
                let pageDoc = doc;
                let pageUrl = location.href;
                for (let i = 0; pageUrl && !seenPages.has(pageUrl) && i < 200; i++) {
                    seenPages.add(pageUrl);
                    pageDoc.querySelectorAll('h3 > a[href]').forEach((link) => {
                        chapters.push({
                            title: link.textContent.trim(),
                            url: helpers.absoluteUrl(link.getAttribute('href'), pageUrl),
                        });
                    });
                    const older = pageDoc.querySelector('#Blog1_blog-pager-older-link[href]');
                    pageUrl = older ? helpers.absoluteUrl(older.getAttribute('href'), pageUrl) : '';
                    if (pageUrl && !seenPages.has(pageUrl)) pageDoc = await helpers.requestDoc(pageUrl);
                }
                return chapters;
            },
            deal: async (chapter) => {
                const doc = await Rule.helpers.requestDoc(chapter.url);
                const content = $('.entry-content', doc).first().clone();
                content.find('script, style').remove();
                return {
                    title: $('h1.entry-title, h3.post-title, h3 > a', doc).first().text().trim() || chapter.title,
                    content: content.html(),
                };
            },
            thread: 1,
        },
        { // https://www.60ksw.com
            siteName: '60看书',
            url: '://www\\.60ksw\\.com/[^/]+/[^/]+/[^/]+/index\\.html',
            chapterUrl: '://www\\.60ksw\\.com/[^/]+/[^/]+/[^/]+/[^/]+\\.html',
            filter: () => {
                if (window.location.host !== 'www.60ksw.com') return 0;
                if (document.querySelector('#chapterlist li > a')) return 1;
                if (document.querySelector('#content')) return 2;
                return 0;
            },
            title: 'div.booktitle > h1',
            writer: '#author',
            intro: '#bookintro',
            cover: '#bookimg img',
            chapter: '#chapterlist li > a',
            chapterTitle: 'h1, .booktitle > h1',
            content: '#content',
        },
        { // https://www.uaa.com
            siteName: 'UAA',
            url: '://www\\.uaa\\.com/novel/intro\\?id=',
            chapterUrl: '://www\\.uaa\\.com/novel/(?:chapter|read)\\?',
            filter: () => {
                if (window.location.host !== 'www.uaa.com') return 0;
                if (document.querySelector('ul.catalog_ul a')) return 1;
                if (document.querySelector('div.article')) return 2;
                return 0;
            },
            title: '.info_box h1',
            writer: '.info_box div a',
            intro: 'div.brief',
            cover: 'img.cover',
            chapter: 'ul.catalog_ul a',
            chapterTitle: 'h1, .chapter_title',
            content: 'div.article',
            elementRemove: '.dizhi, script, style',
        },
        { // https://www.yibige.cc -> https://www.yibige.org
            siteName: '一笔阁',
            url: '://www\\.yibige\\.(?:cc|org)/[^/]+/$',
            chapterUrl: '://www\\.yibige\\.(?:cc|org)/[^/]+/[^/]+(?:_\\d+)?\\.html',
            filter: () => {
                if (!/^www\.yibige\.(cc|org)$/.test(window.location.host)) return 0;
                if (document.querySelector('#info h1, #list dd > a')) return 1;
                if (document.querySelector('#content')) return 2;
                return 0;
            },
            title: '#info h1:nth-of-type(1)',
            writer: (doc) => $('#info > p:nth-child(2)', doc).first().text().replace(/作(\s+)?者[：:]/, '').trim(),
            intro: '#intro > p:nth-child(1)',
            cover: '#fmimg > img',
            chapterTitle: '.bookname h1, h1',
            getChapters: async () => {
                const helpers = Rule.helpers;
                const indexUrl = location.href.replace(/\/?$/, '/') + 'index.html';
                const doc = await helpers.requestDoc(indexUrl);
                return Array.from(doc.querySelectorAll('#list dd > a[href]')).map((link) => ({
                    title: link.textContent.trim(),
                    url: helpers.absoluteUrl(link.getAttribute('href'), indexUrl),
                }));
            },
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/([^/_.]+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('.bookname h1, h1').first().text().trim();
                    const content = $doc.find('#content').first().clone();
                    content.find('script, div[style]').remove();
                    const html = (content.html() || '').trim();
                    if (html) parts.push(html);
                    const next = $doc.find('.bottem1 > a:nth-child(4)').attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            thread: 1,
        },
        { // http://www.wangshugu.org -> http://www.wangshugu.info
            siteName: '望书阁',
            url: '://www\\.wangshugu\\.(?:org|info)/books/(?:book\\d+\\.html|\\d+/\\d+/)$',
            chapterUrl: '://www\\.wangshugu\\.(?:org|info)/books/\\d+/\\d+/\\d+\\.html',
            infoPage: () => {
                const helpers = Rule.helpers;
                const bookId = (location.pathname.match(/book(\d+)\.html/) || location.pathname.match(/\/books\/\d+\/(\d+)\//) || [])[1];
                return bookId ? helpers.absoluteUrl(`/books/book${bookId}.html`, location.href) : '';
            },
            title: (doc) => $('#content > dd > h1', doc).first().text().replace(/全文阅读$/, '').trim(),
            writer: (doc) => $('#at > tbody:nth-child(1) > tr:nth-child(1) > td:nth-child(4)', doc).first().text().trim(),
            intro: (doc) => $('#content > dd:nth-child(7) > p:nth-child(3)', doc).first().html() || '',
            cover: (doc) => {
                const src = $('.hst > img', doc).first().attr('src');
                return src ? Rule.helpers.absoluteUrl(src, location.href) : '';
            },
            chapterTitle: '#amain h1, h1',
            getChapters: async () => {
                const helpers = Rule.helpers;
                const bookId = (location.pathname.match(/book(\d+)\.html/) || location.pathname.match(/\/books\/\d+\/(\d+)\//) || [])[1];
                if (!bookId) return [];
                const listUrl = helpers.absoluteUrl(`/books/${Math.floor(Number(bookId) / 1000)}/${bookId}/`, location.href);
                const doc = location.href === listUrl ? document : await helpers.requestDoc(listUrl);
                return Array.from(doc.querySelectorAll('#at > tbody td > a[href]')).map((link) => ({
                    title: link.textContent.trim(),
                    url: helpers.absoluteUrl(link.getAttribute('href'), listUrl),
                }));
            },
            content: '#contents',
            thread: 1,
        },
        { // https://jingcaiyuedu6.com/novel/*.html
            siteName: '精彩小说网',
            url: '://jingcaiyuedu6\\.com/novel/[^/]+\\.html',
            chapterUrl: '://jingcaiyuedu6\\.com/[^?#]+\\.html',
            title: '.book-info > h1 > em',
            writer: '.book-info > h1 > a',
            intro: '.book-info > p.intro',
            cover: '.book-img-cover',
            getChapters: async () => {
                const helpers = Rule.helpers;
                const tocHref = $('a.red-btn:nth-child(3)').attr('href') || $('a.red-btn').eq(2).attr('href');
                const tocUrl = tocHref ? helpers.absoluteUrl(tocHref, location.href) : '';
                if (!tocUrl) return [];
                const doc = await helpers.requestDoc(tocUrl);
                return Array.from(doc.querySelectorAll('dd.col-md-4 > a[href]')).map((link) => ({
                    title: link.textContent.trim(),
                    url: helpers.absoluteUrl(link.getAttribute('href'), tocUrl),
                }));
            },
            chapterTitle: 'h1, .chapter-title',
            content: '#htmlContent',
            contentReplace: [
                [/精彩小说网最新地址[^\n\r<]*/g, ''],
            ],
        },
        { // https://www.quanshuzhai.com/book/*.html
            siteName: '全书斋',
            filter: () => {
                if (window.location.host !== 'www.quanshuzhai.com') return 0;
                if (document.querySelector('#list-chapterAll > dd > a')) return 1;
                if (document.querySelector('.readcontent')) return 2;
                return 0;
            },
            title: '.booktitle',
            writer: 'a.red',
            intro: '.bookintro',
            chapter: '#list-chapterAll > dd > a',
            chapterTitle: 'h1, .readtitle',
            content: '.readcontent',
        },
        { // https://www.dushu.com/showbook/*
            siteName: '读书网',
            filter: () => {
                if (window.location.host !== 'www.dushu.com') return 0;
                if (document.querySelector('table.booklist-table a[href*="/showbook/"][href$=".html"]')) return 1;
                if (document.querySelector('div.content_txt')) return 2;
                return 0;
            },
            title: 'div.book-title > h1',
            writer: (doc) => {
                const cells = Array.from(doc.querySelectorAll('table td'));
                const label = cells.find((td) => /^作\s*者/.test(td.textContent.trim()));
                return label && label.nextElementSibling ? label.nextElementSibling.textContent.trim() : '';
            },
            intro: 'div.book-summary div.txtsummary',
            cover: (doc) => {
                const src = $('div.book-pic img', doc).first().attr('src') || '';
                return src ? Rule.helpers.absoluteUrl(src.replace(/_200\.jpg$/, ''), location.href) : '';
            },
            chapter: 'table.booklist-table a[href*="/showbook/"][href$=".html"]',
            volume: 'div.book-chapter',
            chapterTitle: 'p.text-center.text-large, h1',
            content: 'div.content_txt',
            elementRemove: 'ins, iframe, script, style',
        },
        { // https://www.aixdzs.com/novel/*
            siteName: '爱下电子书',
            url: '://www\\.aixdzs\\.com/novel/[^/?#]+',
            chapterUrl: '://www\\.aixdzs\\.com/read/\\d+/\\d+/p\\d+\\.html',
            title: '.d_info > h1',
            writer: '.d_ac > ul:nth-child(1) > li:nth-child(1) > a:nth-child(2)',
            intro: '.d_co',
            cover: '.d_af > img',
            chapter: '#i-chapter li.chapter > a',
            volume: '#i-chapter li.volume',
            chapterTitle: 'h1',
            content: '.content',
        },
        { // https://www.dizishu.cc/*/*/ ; https://www.qu-la.com/*/*/
            siteName: '弟子小说网',
            filter: () => {
                if (!/^(www\.)?(dizishu\.cc|qu-la\.com)$/.test(window.location.host)) return 0;
                if (document.querySelector('#list > .book-chapter-list .cf li > a')) return 1;
                if (document.querySelector('div#txt') || Array.from(document.scripts).some((script) => script.textContent.includes('chapterid='))) return 2;
                return 0;
            },
            title: '.book-text > h1',
            writer: (doc) => $('.book-text > span', doc).first().text().replace('著', '').trim(),
            intro: '.intro',
            cover: '#fengmian img',
            getChapters: () => {
                const helpers = Rule.helpers;
                let volume = '';
                const chapters = [];
                Array.from(document.querySelectorAll('#list > .book-chapter-list > h3, #list > .book-chapter-list .cf li > a[href]')).forEach((node) => {
                    if (node.matches('h3')) {
                        volume = node.textContent.trim();
                        return;
                    }
                    chapters.push({
                        title: node.textContent.trim(),
                        url: helpers.absoluteUrl(node.getAttribute('href'), location.href),
                        volume,
                    });
                });
                return helpers.uniqueBy(chapters, (chapter) => chapter.url);
            },
            chapterTitle: 'h1, .content h1',
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const doc = await helpers.requestDoc(chapter.url);
                const title = $('h1, .content h1', doc).first().text().trim() || chapter.title;
                if (chapter.url.includes('dizishu')) {
                    const scripts = Array.from(doc.querySelectorAll('script')).map((script) => script.textContent || '');
                    const script1 = (scripts.find((script) => script.includes('chapterid=')) || '')
                        .split('\n')
                        .filter((line) => !(line.includes('cpstr=') || line.includes('get_content()') || line.includes('xid=')))
                        .join('\n');
                    const script2 = (scripts.find((script) => script.includes('ssid')) || '')
                        .split('\n')
                        .filter((line) => line.includes('var ssid') || line.includes('var hou'))
                        .join('\n');
                    if (script1 && script2) {
                        const origin = new URL(chapter.url).origin;
                        const contentUrl = new Function('origin', `${script2};${script1};
                            const xid = Math.floor(bookid / 1000);
                            return origin + \`/files/article/html\${ssid}/\${xid}/\${bookid}/\${chapterid}\${hou}\`;
                        `)(origin);
                        const text = await helpers.requestText(contentUrl, {
                            headers: {
                                accept: 'text/plain, */*; q=0.01',
                                'x-requested-with': 'XMLHttpRequest',
                            },
                        });
                        const cctxt = new Function(`${text};return cctxt;`)();
                        if (cctxt) {
                            return {
                                title,
                                content: cctxt,
                            };
                        }
                    }
                    return {
                        title,
                        content: '',
                    };
                }
                const content = $('div#txt', doc).first().clone();
                content.find('a').remove();
                return {
                    title,
                    content: content.html() || '',
                };
            },
            thread: 1,
        },
        { // http://www.quanzhifashi.com/novel/*
            siteName: '全职小说网',
            filter: () => {
                if (window.location.host !== 'www.quanzhifashi.com') return 0;
                if (document.querySelector('div.ml_list > ul > li > a')) return 1;
                if (document.querySelector('.articlecontent')) return 2;
                return 0;
            },
            title: 'div.introduce > h1',
            writer: 'div.introduce > p.bq > span:nth-child(2) > a',
            intro: 'div.introduce > p.jj',
            cover: 'div.pic > img',
            chapter: 'div.ml_list > ul > li > a',
            chapterTitle: 'h1, .bookname h1',
            content: '.articlecontent',
            elementRemove: 'br',
            contentReplace: [
                ['一秒记住m.quanzhifashｉ。com', ''],
                ['ｍ．ｑuanzhifashｉ．com', ''],
                ['ｈttp://m.quanzhifashi.com首发', ''],
            ],
        },
        { // http://www.boqugew.com/shu/*
            siteName: '新笔趣阁',
            filter: () => {
                if (window.location.host !== 'www.boqugew.com') return 0;
                if (document.querySelector('div#list-chapterAll > dl > dd > a')) return 1;
                if (document.querySelector('div#htmlContent')) return 2;
                return 0;
            },
            title: 'h1.bookTitle',
            writer: (doc) => $('p.booktag > a:first-child', doc).first().text().replace(/作(\s+)?者[：:]/, '').trim(),
            intro: 'p#bookIntro',
            cover: 'img.img-thumbnail',
            chapter: 'div#list-chapterAll > dl > dd > a',
            chapterTitle: 'h1, .bookname h1',
            content: 'div#htmlContent',
            elementRemove: 'br',
            contentReplace: [
                ['记住网址m.ｂｏｑｕgew．ｃｏｍ', ''],
                ['一秒记住ｈｔｔｐ://ｍ．boqugeｗ．ｃｏｍ', ''],
                ['首发网址ｈｔｔp://m.ｂｏｑｕｇｅｗ.com', ''],
            ],
        },
        { // https://www.dbxsd.com/book/* -> https://www.dbxsz.com/book/*
            siteName: '独步小说网',
            filter: () => {
                if (!/^www\.dbxs[dz]\.com$/.test(window.location.host)) return 0;
                if (document.querySelector('#all-chapter > div.panel > div.panel-body > div.row > div.item > a')) return 1;
                if (document.querySelector('#cont-body')) return 2;
                return 0;
            },
            title: 'h1',
            writer: 'div.media-body > div.row > div > a',
            intro: 'div.book-detail',
            cover: (doc) => {
                const src = $('img.book-img-middel', doc).first().attr('src') || '';
                return src ? Rule.helpers.absoluteUrl(src, location.href) : '';
            },
            chapter: '#all-chapter > div.panel > div.panel-body > div.row > div.item > a',
            chapterTitle: 'h1',
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('h1').first().text().trim();
                    const content = $doc.find('#cont-body').first().clone();
                    content.find('script, div').remove();
                    const html = (content.html() || '').trim();
                    if (html) parts.push(html);
                    const next = $doc.find('#content > div.row > div.text-center > a:last-of-type')
                        .filter((idx, el) => $(el).text().includes('下一页'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = nextUrl && nextUrl.includes('.html') ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join(''),
                };
            },
            thread: 1,
        },
        { // https://wxscs.com/book/* ; https://www.wxsck.com/book/*
            siteName: '万象书城',
            filter: () => {
                if (!/^(www\.)?(wxscs|wxsck)\.com$/.test(window.location.host)) return 0;
                if (document.querySelector('#all-chapter > div.panel > div.panel-body > div.row > div.item > a')) return 1;
                if (document.querySelector('#cont-body')) return 2;
                return 0;
            },
            title: 'h1',
            writer: 'div.media-body > div.row > div > a',
            intro: 'div.book-detail',
            cover: (doc) => {
                const src = $('img.book-img-middel', doc).first().attr('src') || '';
                return src ? Rule.helpers.absoluteUrl(src, location.href) : '';
            },
            chapter: '#all-chapter > div.panel > div.panel-body > div.row > div.item > a',
            chapterTitle: 'h1',
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('h1').first().text().trim();
                    const content = $doc.find('#cont-body').first().clone();
                    content.find('script, div').remove();
                    const html = (content.html() || '').trim();
                    if (html) parts.push(html);
                    const next = $doc.find('#content > div.row > div.text-center > a:last-of-type')
                        .filter((idx, el) => $(el).text().includes('下一页'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = nextUrl && nextUrl.includes('.html') ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join(''),
                };
            },
            thread: 1,
        },
        { // http://www.rmkbr.com/*/*/
            siteName: '一曲书斋',
            filter: () => {
                if (window.location.host !== 'www.rmkbr.com') return 0;
                if (document.querySelector('dl > dd > a')) return 1;
                if (document.querySelector('#content')) return 2;
                return 0;
            },
            title: 'h1',
            writer: '#info > p:nth-of-type(3) > a',
            intro: '#intro > p',
            cover: '#fmimg > img',
            chapter: 'dl > dd > a',
            chapterTitle: '.bookname h1, h1',
            content: '#content',
        },
        { // https://www.23dishuge.com/*/*/
            siteName: '帝书阁',
            filter: () => {
                if (window.location.host !== 'www.23dishuge.com') return 0;
                if (document.querySelector('#list > dl > dt:last-of-type ~ a')) return 1;
                if (document.querySelector('#booktxt')) return 2;
                return 0;
            },
            title: '#info h1',
            writer: (doc) => $('#info > p', doc).first().text().replace(/^作\s*者\s*[：:]\s*/u, '').trim(),
            intro: '#intro',
            cover: '#fmimg img',
            chapter: '#list > dl > dt:last-of-type ~ a',
            chapterTitle: 'h1, .bookname h1',
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/([^/_.]+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('h1, .bookname h1').first().text().trim();
                    const content = $doc.find('#booktxt').first().clone();
                    content.find('script, style').remove();
                    let html = (content.html() || '')
                        .replace(/本章阅读完毕/g, '')
                        .replace(/(?:<br\s*\/?>|\s|&nbsp;)*$/ig, '')
                        .trim();
                    if (html) parts.push(html);
                    const next = $doc.find('div.bottem1 > a[rel="next"]')
                        .filter((idx, el) => $(el).text().includes('下一页'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            thread: 1,
        },
        { // https://m.fly-dreams.com
            siteName: 'Fly Dreams',
            filter: () => {
                if (window.location.host !== 'm.fly-dreams.com') return 0;
                if (document.querySelector('div.info_chapters > ul.p2:last-of-type > li > a')) return 1;
                if (document.querySelector('#novelcontent')) return 2;
                return 0;
            },
            title: 'h1',
            writer: 'div.tab > p.p1',
            intro: (doc) => $('meta[property="og:description"]', doc).attr('content') || '',
            cover: 'div.tu > img',
            chapter: 'div.info_chapters > ul.p2:last-of-type > li > a',
            chapterTitle: 'h1, #novelcontent',
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/(\d+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('h1, #novelcontent').first().text().trim();
                    const content = $doc.find('#novelcontent').first().clone();
                    content.find('p').remove();
                    let html = (content.html() || '')
                        .replace(/内容未完，下一页继续阅读/g, '')
                        .replace(/fly-dreams/ig, '')
                        .trim();
                    if (html) parts.push(html);
                    const next = $doc.find('div.page_chapter > ul > li:last-of-type > a')
                        .filter((idx, el) => $(el).text().includes('下一页'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            thread: 1,
        },
        { // https://www.zgzl.net
            siteName: 'ZGZL',
            filter: () => {
                if (window.location.host !== 'www.zgzl.net') return 0;
                if (document.querySelector('#list > dl > dd > a')) return 1;
                if (document.querySelector('#content')) return 2;
                return 0;
            },
            title: '#info > h1',
            writer: (doc) => $('#info > p:first-of-type', doc).first().text().replace(/^作\s*者\s*[：:]\s*/u, '').trim() || '未知',
            intro: '#intro > p',
            cover: '#fmimg > img',
            chapterTitle: '.bookname h1, h1',
            getChapters: () => {
                const helpers = Rule.helpers;
                const chapters = [];
                const secondDt = document.querySelector('#list > dl > dt:nth-of-type(2)');
                let current = secondDt && secondDt.nextElementSibling;
                if (document.querySelectorAll('#list > dl > dt > b').length && current) {
                    while (current && current.tagName.toLowerCase() === 'dd') {
                        const link = current.querySelector('a[href]');
                        if (link) {
                            chapters.push({
                                title: link.textContent.trim(),
                                url: helpers.absoluteUrl(link.getAttribute('href'), location.href),
                            });
                        }
                        current = current.nextElementSibling;
                    }
                    return chapters;
                }
                return helpers.mapChapters('#list > dl > dd > a');
            },
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/([^/_.]+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('.bookname h1, h1').first().text().trim();
                    const content = $doc.find('#content').first().clone();
                    content.find('script, style').remove();
                    const paragraphs = (content.html() || '')
                        .split(/<br\s*\/?>/i)
                        .map((line) => line.replace(/&nbsp;/g, ' ').trim())
                        .filter((line) => line && !/内容未完.*|本章阅读完毕.*/.test(line));
                    if (paragraphs.length) parts.push(paragraphs.map((line) => `<p>${line}</p>`).join(''));
                    const next = $doc.find('div.bottem1 > a:last-of-type').attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && nextUrl.includes(baseId) && !nextUrl.includes('info_') ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join(''),
                };
            },
            thread: 1,
        },
        { // https://www.biquge.tw
            siteName: '笔趣阁TW',
            filter: () => {
                if (window.location.host !== 'www.biquge.tw') return 0;
                if (document.querySelector('a.chapterlist, div.intro > p')) return 1;
                if (document.querySelector('#chaptercontent')) return 2;
                return 0;
            },
            title: 'h1',
            writer: (doc) => $('h2 > span > a', doc).first().text().trim() || '未知',
            intro: 'div.intro > p',
            cover: 'div.cover > img',
            chapterTitle: 'h1',
            getChapters: async () => {
                const helpers = Rule.helpers;
                const chapterListLink = document.querySelector('a.chapterlist');
                if (!chapterListLink) return [];
                const listUrl = helpers.absoluteUrl(chapterListLink.getAttribute('href'), location.href);
                const doc = await helpers.requestDoc(listUrl);
                return helpers.mapChapters('div.booklist ul > li > a', doc, listUrl);
            },
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/([^/_.]+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('h1').first().text().trim();
                    const html = ($doc.find('#chaptercontent').first().html() || '').trim();
                    if (html) parts.push(html);
                    const next = $doc.find('div.read-page > a:last-of-type')
                        .filter((idx, el) => $(el).text().trim() === '下一页')
                        .first()
                        .attr('href');
                    const indexHref = $doc.find('div.read-page > a[rel="index"]').attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    const indexUrl = indexHref ? helpers.absoluteUrl(indexHref, pageUrl) : '';
                    pageUrl = baseId && nextUrl && nextUrl !== indexUrl && nextUrl.includes('_') ? nextUrl : '';
                }
                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            thread: 1,
        },
        { // https://www.xfxs1.com
            siteName: '先锋小说',
            filter: () => {
                if (window.location.host !== 'www.xfxs1.com') return 0;
                if (document.querySelector('a.chapterlist, div.booklist > ul > li > a')) return 1;
                if (document.querySelector('#chaptercontent')) return 2;
                return 0;
            },
            title: 'h1',
            writer: 'h2 > span > a',
            intro: 'div.intro',
            cover: 'div.cover > img',
            chapterTitle: 'h1',
            getChapters: async () => {
                const helpers = Rule.helpers;
                const chapterListLink = document.querySelector('a.chapterlist');
                if (!chapterListLink) return [];
                const chapterListUrl = helpers.absoluteUrl(chapterListLink.getAttribute('href'), location.href);
                const firstDoc = await helpers.requestDoc(chapterListUrl);
                const options = Array.from(firstDoc.querySelectorAll('#indexselect option'));
                const indexUrls = options.length
                    ? options.map((option) => helpers.absoluteUrl(option.getAttribute('value'), chapterListUrl))
                    : [chapterListUrl];
                const chapters = [];
                const seen = new Set();
                for (const indexUrl of indexUrls) {
                    if (!indexUrl || seen.has(indexUrl)) continue;
                    seen.add(indexUrl);
                    const doc = indexUrl === chapterListUrl ? firstDoc : await helpers.requestDoc(indexUrl);
                    chapters.push(...helpers.mapChapters('div.booklist > ul > li > a', doc, indexUrl));
                }
                return helpers.uniqueBy(chapters, (chapter) => chapter.url);
            },
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const fragments = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 20; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl);
                    const $doc = $(doc);
                    if (!title) title = $doc.find('h1').first().text().trim();
                    const content = $doc.find('#chaptercontent').first().clone();
                    content.find('script, style').remove();
                    content.html((content.html() || '').replace(/本章未完，点击下一页继续阅读/g, ''));
                    const contentEl = content.get(0);
                    while (contentEl && contentEl.lastChild && contentEl.lastChild.nodeType === Node.ELEMENT_NODE && contentEl.lastChild.tagName === 'BR') {
                        contentEl.lastChild.remove();
                    }
                    const pageFragments = Array.from((contentEl && contentEl.childNodes) || [])
                        .map((node) => node.outerHTML || node.textContent || '')
                        .map((html) => html.replace(/(?:<br\s*\/?>|\s|&nbsp;)*$/ig, '').trim())
                        .filter(Boolean);
                    if (pageFragments.length) {
                        if (fragments.length) {
                            fragments[fragments.length - 1] += pageFragments.shift().replace(/^<p[^>]*>/i, '');
                        }
                        fragments.push(...pageFragments);
                    }
                    const next = $doc.find('a#next_url')
                        .filter((idx, el) => $(el).text().includes('一页'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = nextUrl && nextUrl.includes('.html') ? nextUrl : '';
                }
                return {
                    title,
                    content: fragments.join('<br />'),
                };
            },
            thread: 1,
        },
        { // https://m.chinataye.com
            siteName: '文阅小说',
            url: /:\/\/m\.chinataye\.com\/info_[^/]+\/?(?:dir\.html)?(?:[?#].*)?$/,
            chapterUrl: /:\/\/m\.chinataye\.com\/read_[^/]+\/[^/]+(?:_\d+)?\.html(?:[?#].*)?$/,
            charset: 'utf-8',
            filter: () => {
                if (window.location.host !== 'm.chinataye.com') return 0;
                if (document.querySelector('#lists a[href*="/read_"], .frame.fm h1')) return 1;
                if (document.querySelector('.rdtext')) return 2;
                return 0;
            },
            infoPage: () => {
                const match = window.location.pathname.match(/\/(?:info|read)_([^/]+)/);
                if (match) return `${window.location.origin}/info_${match[1]}/`;
                return window.location.href;
            },
            title: (doc) => {
                const title = $('.frame.fm h1, .mulu h1', doc).first().text().trim();
                if (title) return title.replace(/^《|》$/g, '').trim();
                return (($('title', doc).text().match(/^([^_]+)/) || [])[1] || '').replace(/^《|》$/g, '').trim();
            },
            writer: (doc) => {
                const authorLine = $('.frame.fm .rt5 p', doc).toArray()
                    .map((node) => $(node).text().trim())
                    .find((text) => /^作者[:：]/.test(text));
                if (authorLine) return authorLine.replace(/^作者[:：]\s*/, '').trim();
                return (($('title', doc).text().match(/_([^_]+)作品_/) || [])[1] || '').trim();
            },
            intro: (doc) => {
                const intro = $('#_intro', doc).first().clone();
                if (intro.length) {
                    intro.find('script, style').remove();
                    return intro.html() || '';
                }
                return $('meta[name="description"]', doc).attr('content') || '';
            },
            cover: (doc) => {
                const src = $('.frame.fm .lf2 img, div.tu img', doc).first().attr('src') || '';
                return src ? Rule.helpers.absoluteUrl(src, window.location.origin) : '';
            },
            getChapters: async (doc) => {
                const helpers = Rule.helpers;
                const bookMatch = window.location.pathname.match(/\/(?:info|read)_([^/]+)/);
                const bookId = bookMatch && bookMatch[1];
                let dirDoc = doc;
                let dirUrl = window.location.href;
                if (!$('#lists a[href*="/read_"]', dirDoc).length && bookId) {
                    dirUrl = `${window.location.origin}/info_${bookId}/dir.html`;
                    dirDoc = await helpers.requestDoc(dirUrl, {
                        cache: false,
                        headers: { Referer: window.location.href },
                    });
                }
                const chapters = $('#lists a[href*="/read_"]', dirDoc).toArray().map((link) => {
                    const title = ($(link).find('.order').text() || $(link).text()).replace(/\s+/g, ' ').trim();
                    return {
                        title,
                        url: helpers.absoluteUrl($(link).attr('href'), dirUrl),
                    };
                }).filter((chapter) => chapter.title && chapter.url);
                return helpers.uniqueBy(chapters, (chapter) => chapter.url);
            },
            chapterTitle: (doc) => {
                const title = $('.rdtit h1, .ttop h1', doc).first().text().trim();
                return title
                    .replace(/_\s*$/, '')
                    .replace(/\s*\(\s*\d+\s*\/\s*\d+\s*\)\s*$/, '')
                    .trim();
            },
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/([^/_.]+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];

                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 30; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl, {
                        cache: false,
                        headers: { Referer: pageUrl },
                    });
                    const $doc = $(doc);
                    if (!title) title = $doc.find('.rdtit h1, .ttop h1').first().text().trim();
                    title = title
                        .replace(/_\s*$/, '')
                        .replace(/\s*\(\s*\d+\s*\/\s*\d+\s*\)\s*$/, '')
                        .trim();

                    const content = $doc.find('.rdtext').first().clone();
                    content.find('script, style, iframe, ins').remove();
                    let html = content.html() || '';
                    html = html
                        .replace(/内容未完，下一页继续阅读/g, '')
                        .replace(/文阅小说/g, '')
                        .replace(/\uFEFF/g, '')
                        .trim();
                    if (html) parts.push(html);

                    const next = $doc.find('#zhangjieinfo a.next, .rdbom a.next')
                        .filter((idx, el) => $(el).text().includes('下一章'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                }

                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            thread: 1,
        },
        { // https://m.bangliaojian.com
            siteName: '读吧文学',
            url: /:\/\/m\.bangliaojian\.com\/info_[^/]+\/?(?:[?#].*)?$/,
            chapterUrl: /:\/\/m\.bangliaojian\.com\/read_[^/]+\/[^/]+(?:_\d+)?\.html(?:[?#].*)?$/,
            charset: 'utf-8',
            filter: () => {
                if (window.location.host !== 'm.bangliaojian.com') return 0;
                if (document.querySelector('.info_chapters > ul.p2 > li > a, .catalog1 h1')) return 1;
                if (document.querySelector('#novelcontent')) return 2;
                return 0;
            },
            infoPage: () => {
                const match = window.location.pathname.match(/\/(?:info|read)_([^/]+)/);
                if (match) return `${window.location.origin}/info_${match[1]}/`;
                return window.location.href;
            },
            title: (doc) => {
                const metaTitle = $('meta[property="og:novel:book_name"], meta[property="og:title"]', doc).first().attr('content') || '';
                return (metaTitle || $('.catalog1 h1, .nav_name h1', doc).first().text()).replace(/^《|》$/g, '').trim();
            },
            writer: (doc) => {
                const metaAuthor = $('meta[property="og:novel:author"]', doc).attr('content') || '';
                if (metaAuthor) return metaAuthor.trim();
                return ($('.catalog1 .tab p.p1, .tab p.p1', doc).first().text() || '')
                    .replace(/^作者[:：]\s*/, '')
                    .trim();
            },
            intro: (doc) => {
                const metaIntro = $('meta[property="og:description"]', doc).attr('content') || '';
                if (metaIntro) return metaIntro.trim();
                const intro = $('.catalog .jj', doc).first().clone();
                if (!intro.length) return $('meta[name="description"]', doc).attr('content') || '';
                intro.find('.infolink, #listtj, script, style').remove();
                return intro.html() || '';
            },
            cover: (doc) => {
                const src = $('meta[property="og:image"]', doc).attr('content')
                    || $('.catalog1 .tu img, .tu img', doc).first().attr('src')
                    || '';
                return src ? Rule.helpers.absoluteUrl(src, window.location.origin).replace(/^http:\/\//i, 'https://') : '';
            },
            getChapters: async (doc) => {
                const helpers = Rule.helpers;
                const bookMatch = window.location.pathname.match(/\/(?:info|read)_([^/]+)/);
                const bookId = bookMatch && bookMatch[1];
                let infoDoc = doc;
                let infoUrl = window.location.href;
                if (!$('.info_chapters > ul.p2 > li > a[href*="/read_"]', infoDoc).length && bookId) {
                    infoUrl = `${window.location.origin}/info_${bookId}/`;
                    infoDoc = await helpers.requestDoc(infoUrl, {
                        cache: false,
                        headers: { Referer: window.location.href },
                    });
                }

                const links = $('.info_chapters > ul.p2:last-of-type > li > a[href*="/read_"]', infoDoc);
                const chapters = links.toArray().map((link) => ({
                    title: $(link).text().replace(/\s+/g, ' ').trim(),
                    url: helpers.absoluteUrl($(link).attr('href'), infoUrl),
                })).filter((chapter) => chapter.title && chapter.url);
                return helpers.uniqueBy(chapters, (chapter) => chapter.url);
            },
            chapterTitle: (doc) => {
                const title = $('#novelbody .nr_function > h1, .nr_function h1, h1', doc).first().text().trim();
                return title
                    .replace(/_\s*$/, '')
                    .replace(/\s*\(\s*\d+\s*\/\s*\d+\s*\)\s*$/, '')
                    .trim();
            },
            deal: async (chapter) => {
                const helpers = Rule.helpers;
                const visited = new Set();
                const parts = [];
                let title = chapter.title || '';
                let pageUrl = chapter.url;
                const baseMatch = pageUrl.match(/\/([^/_.]+)(?:_\d+)?\.html(?:$|[?#])/);
                const baseId = baseMatch && baseMatch[1];

                for (let i = 0; pageUrl && !visited.has(pageUrl) && i < 30; i++) {
                    visited.add(pageUrl);
                    const doc = await helpers.requestDoc(pageUrl, {
                        cache: false,
                        headers: { Referer: pageUrl },
                    });
                    const $doc = $(doc);
                    if (!title) title = $doc.find('#novelbody .nr_function > h1, .nr_function h1, h1').first().text().trim();
                    title = title
                        .replace(/_\s*$/, '')
                        .replace(/\s*\(\s*\d+\s*\/\s*\d+\s*\)\s*$/, '')
                        .trim();

                    const content = $doc.find('#novelcontent').first().clone();
                    content.find('script, style, iframe, ins, p:contains("关闭小说畅读模式体验更好")').remove();
                    let html = content.html() || '';
                    html = html
                        .replace(/内容未完，下一页继续阅读/g, '')
                        .replace(/读吧文学/g, '')
                        .replace(/\uFEFF/g, '')
                        .trim();
                    if (html) parts.push(html);

                    const next = $doc.find('.page_chapter a.p4')
                        .filter((idx, el) => $(el).text().includes('下一'))
                        .first()
                        .attr('href');
                    const nextUrl = next ? helpers.absoluteUrl(next, pageUrl) : '';
                    pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                }

                return {
                    title,
                    content: parts.join('<br />'),
                };
            },
            thread: 1,
        },
        (() => {
            const host = 'www.xjjxs.com';
            const stateKey = '__ND_XJJXS_Verify_State__';
            const blockedRe = /(challenge-platform|cdn-cgi\/challenge|cf-(?:turnstile|challenge|chl)|Just a moment|Attention Required|Cloudflare)/i;

            const getState = () => {
                const root = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
                if (!root[stateKey]) root[stateKey] = { popup: null, warned: false, loading: null };
                return root[stateKey];
            };

            const parseHtml = (html) => new DOMParser().parseFromString(String(html || ''), 'text/html');
            const isReady = (doc, selector) => Boolean(doc && !blockedRe.test(doc.documentElement?.outerHTML || '') && doc.querySelector(selector));

            const readPopupPage = async (url, selector) => {
                const state = getState();
                if (state.loading) await state.loading.catch(() => {});

                let resolveLoading;
                state.loading = new Promise((resolve) => { resolveLoading = resolve; });
                try {
                    if (!state.warned) {
                        state.warned = true;
                        if (typeof window.ndShowToast === 'function') {
                            window.ndShowToast('XJJXS cần xác minh. Hoàn tất trong cửa sổ vừa mở, script sẽ tự tiếp tục.', 'warning', 8000);
                        }
                    }

                    let popup = state.popup;
                    if (!popup || popup.closed) {
                        popup = typeof requestNovelDownloaderVerificationWindow === 'function'
                            ? await requestNovelDownloaderVerificationWindow({
                                title: 'XJJXS cần xác minh',
                                message: 'Mở cửa sổ XJJXS, hoàn tất Cloudflare nếu được hỏi và giữ cửa sổ để script tiếp tục tải.',
                                url,
                                windowName: '__ND_XJJXS_Verify__',
                            })
                            : window.open(url, '__ND_XJJXS_Verify__', 'width=620,height=760,resizable=yes,scrollbars=yes');
                    } else {
                        try {
                            if (popup.location.href !== url) popup.location.href = url;
                        } catch (error) {
                            popup.location.href = url;
                        }
                    }
                    state.popup = popup;
                    if (!popup) throw new Error('XJJXS: Pop-up bị chặn. Hãy cho phép pop-up rồi thử lại.');
                    try { popup.focus(); } catch (error) { /* ignore */ }

                    const startedAt = Date.now();
                    while (Date.now() - startedAt < 180000) {
                        if (popup.closed) {
                            throw new Error('XJJXS: Cửa sổ xác minh đã bị đóng. Đã dừng để không mở tab liên tục.');
                        }
                        try {
                            const popupUrl = new URL(popup.location.href);
                            const targetUrl = new URL(url);
                            if (popupUrl.origin === targetUrl.origin && popupUrl.pathname === targetUrl.pathname && isReady(popup.document, selector)) {
                                return parseHtml(popup.document.documentElement.outerHTML);
                            }
                        } catch (error) {
                            // Cloudflare may temporarily move the popup to a challenge origin.
                        }
                        await new Promise((resolve) => setTimeout(resolve, 700));
                    }
                    throw new Error('XJJXS: Hết 180 giây chờ xác minh. Hãy xác minh xong rồi tải lại.');
                } finally {
                    resolveLoading();
                    state.loading = null;
                }
            };

            const loadPage = async (url, selector) => {
                const absoluteUrl = new URL(url, location.href).href;
                if (absoluteUrl === location.href && isReady(document, selector)) return document;
                try {
                    const response = await fetch(absoluteUrl, { credentials: 'include', redirect: 'follow' });
                    const html = new TextDecoder('gb18030').decode(await response.arrayBuffer());
                    const doc = parseHtml(html);
                    if (response.ok && isReady(doc, selector)) return doc;
                } catch (error) {
                    console.warn('[XJJXS] Request thường thất bại, chuyển sang cửa sổ xác minh:', error);
                }
                return readPopupPage(absoluteUrl, selector);
            };

            const cleanTitle = (title) => String(title || '')
                .replace(/\s*\(\s*\d+\s*\/\s*\d+\s*\)\s*$/, '')
                .replace(/[\u0000-\u001f]+/g, '')
                .trim();

            return {
                siteName: '久久小说网',
                charset: 'gbk',
                url: /:\/\/www\.xjjxs\.com\/(?:txt\d+\.html|\d+\/\d+\/(?:\d+\/?)?)(?:[?#].*)?$/,
                chapterUrl: /:\/\/www\.xjjxs\.com\/\d+\/\d+\/\d+(?:_\d+)?\.html(?:[?#].*)?$/,
                filter: () => {
                    if (location.host !== host) return 0;
                    if (document.querySelector('#chaptercontent')) return 2;
                    if (document.querySelector('.book .right h1, .list-chapter')) return 1;
                    return 0;
                },
                infoPage: () => {
                    const link = document.querySelector('#info_url, a[href^="/txt"]');
                    if (link && /\/txt\d+\.html/.test(link.getAttribute('href') || '')) return new URL(link.getAttribute('href'), location.href).href;
                    const bookId = (location.pathname.match(/^\/\d+\/(\d+)/) || [])[1];
                    return bookId ? `${location.origin}/txt${bookId}.html` : location.href;
                },
                title: '.book .right h1',
                writer: '.book .right h2 span:first-child a',
                intro: (doc) => {
                    const intro = $('.book .intro', doc).first().clone();
                    intro.contents().first().replaceWith(String(intro.contents().first().text() || '').replace(/^\s*小说简介[:：]?\s*/, ''));
                    return intro.html() || '';
                },
                cover: '.book .cover img',
                getChapters: async () => {
                    const helpers = Rule.helpers;
                    const infoMatch = location.pathname.match(/^\/txt(\d+)\.html/);
                    const pathMatch = location.pathname.match(/^\/\d+\/(\d+)/);
                    const bookId = (infoMatch || pathMatch || [])[1];
                    if (!bookId) throw new Error('XJJXS: Không xác định được ID truyện.');
                    const currentListMatch = location.pathname.match(/^\/(\d+)\/(\d+)\/(?:\d+\/?)?$/);
                    const firstUrl = currentListMatch
                        ? `${location.origin}/${currentListMatch[1]}/${bookId}/`
                        : '';
                    const infoListLink = document.querySelector('a.chapterlist[href]');
                    const listUrl = infoListLink
                        ? new URL(infoListLink.getAttribute('href'), location.href).href
                        : (firstUrl || `${location.origin}/${String(bookId).slice(0, -3) || '0'}/${bookId}/`);
                    const firstDoc = await loadPage(listUrl, '.list-chapter, #indexselect');
                    const pageUrls = Array.from(firstDoc.querySelectorAll('#indexselect option[value]'))
                        .map((option) => new URL(option.getAttribute('value'), listUrl).href);
                    if (!pageUrls.length) pageUrls.push(listUrl);

                    const chapters = [];
                    for (const pageUrl of [...new Set(pageUrls)]) {
                        const doc = pageUrl === listUrl ? firstDoc : await loadPage(pageUrl, '.list-chapter, #indexselect');
                        Array.from(doc.querySelectorAll('.list-chapter .booklist a[href], .list-chapter a[href]')).forEach((link) => {
                            const url = new URL(link.getAttribute('href'), pageUrl).href;
                            if (!new RegExp(`/${bookId}/\\d+(?:_\\d+)?\\.html(?:$|[?#])`).test(url)) return;
                            const title = cleanTitle(link.textContent);
                            if (title) chapters.push({ title, url });
                        });
                    }
                    return helpers.uniqueBy(chapters, (chapter) => chapter.url);
                },
                chapterTitle: (doc) => cleanTitle($('#chaptercontent', doc).closest('.book.read').find('h1').first().text() || $('h1', doc).first().text()),
                deal: async (chapter) => {
                    const parts = [];
                    const visited = new Set();
                    const baseId = (chapter.url.match(/\/(\d+)(?:_\d+)?\.html(?:$|[?#])/) || [])[1];
                    let pageUrl = chapter.url;
                    let title = chapter.title || '';

                    for (let page = 0; pageUrl && !visited.has(pageUrl) && page < 30; page++) {
                        visited.add(pageUrl);
                        const doc = await loadPage(pageUrl, '#chaptercontent');
                        title = cleanTitle(doc.querySelector('.book.read h1, h1')?.textContent || title);
                        const content = doc.querySelector('#chaptercontent')?.cloneNode(true);
                        if (!content || !content.textContent.trim()) throw new Error(`XJJXS: Không tìm thấy nội dung chương tại ${pageUrl}`);
                        content.querySelectorAll('script,style,iframe,ins').forEach((node) => node.remove());
                        parts.push(content.innerHTML.trim());

                        const next = doc.querySelector('#next_url[href]');
                        const nextUrl = next ? new URL(next.getAttribute('href'), pageUrl).href : '';
                        pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                    }
                    return { title, content: parts.join('<br />') };
                },
                thread: 1,
            };
        })(),
        (() => {
            const host = 'www.azxxs.com';
            const stateKey = '__ND_AZXXS_Verify_State__';
            const blockedRe = /(challenge-platform|cdn-cgi\/challenge|cf-(?:turnstile|challenge|chl)|Just a moment|Attention Required|Cloudflare)/i;

            const getState = () => {
                const root = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
                if (!root[stateKey]) root[stateKey] = { popup: null, warned: false, loading: null };
                return root[stateKey];
            };

            const parseHtml = (html) => new DOMParser().parseFromString(String(html || ''), 'text/html');
            const isReady = (doc, selector) => Boolean(doc && !blockedRe.test(doc.documentElement?.outerHTML || '') && doc.querySelector(selector));

            const readPopupPage = async (url, selector) => {
                const state = getState();
                if (state.loading) await state.loading.catch(() => {});

                let resolveLoading;
                state.loading = new Promise((resolve) => { resolveLoading = resolve; });
                try {
                    if (!state.warned) {
                        state.warned = true;
                        if (typeof window.ndShowToast === 'function') {
                            window.ndShowToast('AZXXS cần xác minh. Hoàn tất trong cửa sổ vừa mở, script sẽ tự tiếp tục.', 'warning', 8000);
                        }
                    }

                    let popup = state.popup;
                    if (!popup || popup.closed) {
                        popup = typeof requestNovelDownloaderVerificationWindow === 'function'
                            ? await requestNovelDownloaderVerificationWindow({
                                title: 'AZXXS cần xác minh',
                                message: 'Mở cửa sổ AZXXS, hoàn tất Cloudflare nếu được hỏi và giữ cửa sổ để script tiếp tục tải.',
                                url,
                                windowName: '__ND_AZXXS_Verify__',
                            })
                            : window.open(url, '__ND_AZXXS_Verify__', 'width=620,height=760,resizable=yes,scrollbars=yes');
                    } else {
                        try {
                            if (popup.location.href !== url) popup.location.href = url;
                        } catch (error) {
                            popup.location.href = url;
                        }
                    }
                    state.popup = popup;
                    if (!popup) throw new Error('AZXXS: Pop-up bị chặn. Hãy cho phép pop-up rồi thử lại.');
                    try { popup.focus(); } catch (error) { /* ignore */ }

                    const startedAt = Date.now();
                    while (Date.now() - startedAt < 180000) {
                        if (popup.closed) {
                            throw new Error('AZXXS: Cửa sổ xác minh đã bị đóng. Đã dừng để không mở tab liên tục.');
                        }
                        try {
                            const popupUrl = new URL(popup.location.href);
                            const targetUrl = new URL(url);
                            if (popupUrl.origin === targetUrl.origin && popupUrl.pathname === targetUrl.pathname && isReady(popup.document, selector)) {
                                return parseHtml(popup.document.documentElement.outerHTML);
                            }
                        } catch (error) {
                            // Cloudflare may temporarily move the popup to a challenge origin.
                        }
                        await new Promise((resolve) => setTimeout(resolve, 700));
                    }
                    throw new Error('AZXXS: Hết 180 giây chờ xác minh. Hãy xác minh xong rồi tải lại.');
                } finally {
                    resolveLoading();
                    state.loading = null;
                }
            };

            const loadPage = async (url, selector) => {
                const absoluteUrl = new URL(url, location.href).href;
                if (absoluteUrl === location.href && isReady(document, selector)) return document;
                try {
                    const response = await fetch(absoluteUrl, { credentials: 'include', redirect: 'follow' });
                    const html = new TextDecoder('gb18030').decode(await response.arrayBuffer());
                    const doc = parseHtml(html);
                    if (response.ok && isReady(doc, selector)) return doc;
                } catch (error) {
                    console.warn('[AZXXS] Request thường thất bại, chuyển sang cửa sổ xác minh:', error);
                }
                return readPopupPage(absoluteUrl, selector);
            };

            const decodeCssContent = (value) => String(value || '')
                .replace(/\\([0-9a-f]{1,6})\s?/gi, (all, hex) => String.fromCodePoint(parseInt(hex, 16)))
                .replace(/\\a\s?/gi, '\n')
                .replace(/\\(['"\\])/g, '$1');

            const getPseudoContentMap = (doc) => {
                const map = new Map();
                Array.from(doc.querySelectorAll('style')).forEach((style) => {
                    const css = style.textContent || '';
                    const regex = /\.([\w-]+)::after\s*\{\s*content\s*:\s*(['"])((?:\\.|(?!\2)[\s\S])*?)\2\s*;?\s*\}/g;
                    let match;
                    while ((match = regex.exec(css))) map.set(match[1], decodeCssContent(match[3]));
                });
                return map;
            };

            const pseudoText = (element, map) => {
                const plain = String(element.textContent || '').replace(/\u00a0/g, ' ').trim();
                if (plain) return plain;
                for (const className of Array.from(element.classList || [])) {
                    if (map.has(className)) return String(map.get(className) || '').trim();
                }
                return '';
            };

            const cleanTitle = (title) => String(title || '')
                .replace(/\s*\(\s*\d+\s*\/\s*\d+\s*\)\s*$/, '')
                .trim();

            return {
                siteName: '晚安小说网',
                charset: 'gbk',
                url: /:\/\/www\.azxxs\.com\/gobook\/\d+(?:_\d+)?\/?(?:[?#].*)?$/,
                chapterUrl: /:\/\/www\.azxxs\.com\/gobook\/\d+\/\d+(?:_\d+)?\.html(?:[?#].*)?$/,
                filter: () => {
                    if (location.host !== host) return 0;
                    if (document.querySelector('#chapter-content')) return 2;
                    if (document.querySelector('.book-info-header, .volume-title + .chapter-list')) return 1;
                    return 0;
                },
                infoPage: () => {
                    const match = location.pathname.match(/^\/gobook\/(\d+)/);
                    return match ? `${location.origin}/gobook/${match[1]}/` : location.href;
                },
                title: '.book-title',
                writer: (doc) => $('.book-author', doc).first().text().replace(/^\s*作者[:：]\s*/, '').trim(),
                intro: '.book-tags',
                cover: '.book-cover-large',
                getChapters: async () => {
                    const helpers = Rule.helpers;
                    const bookId = (location.pathname.match(/^\/gobook\/(\d+)/) || [])[1];
                    if (!bookId) throw new Error('AZXXS: Không xác định được ID truyện.');
                    let pageUrl = `${location.origin}/gobook/${bookId}/`;
                    const visitedPages = new Set();
                    const chapters = [];

                    for (let page = 0; pageUrl && !visitedPages.has(pageUrl) && page < 100; page++) {
                        visitedPages.add(pageUrl);
                        const doc = await loadPage(pageUrl, '.volume-title + .chapter-list');
                        const contentMap = getPseudoContentMap(doc);
                        Array.from(doc.querySelectorAll('.volume-title + .chapter-list a[class^="p_"][href]')).forEach((link) => {
                            const url = new URL(link.getAttribute('href'), pageUrl).href;
                            if (!new RegExp(`/gobook/${bookId}/\\d+(?:_\\d+)?\\.html(?:$|[?#])`).test(url)) return;
                            const title = cleanTitle(pseudoText(link, contentMap));
                            if (title) chapters.push({ title, url });
                        });
                        const next = Array.from(doc.querySelectorAll('a.onclick[href]'))
                            .find((link) => /下一页/.test(link.textContent || ''));
                        pageUrl = next ? new URL(next.getAttribute('href'), pageUrl).href : '';
                    }
                    return helpers.uniqueBy(chapters, (chapter) => chapter.url).sort((a, b) => {
                        const aId = Number((a.url.match(/\/(\d+)(?:_\d+)?\.html/) || [])[1]);
                        const bId = Number((b.url.match(/\/(\d+)(?:_\d+)?\.html/) || [])[1]);
                        return aId - bId;
                    });
                },
                chapterTitle: (doc) => cleanTitle($('.chapter-title', doc).first().text()),
                deal: async (chapter) => {
                    const parts = [];
                    const visited = new Set();
                    const baseId = (chapter.url.match(/\/(\d+)(?:_\d+)?\.html(?:$|[?#])/) || [])[1];
                    let pageUrl = chapter.url;
                    let title = chapter.title || '';

                    for (let page = 0; pageUrl && !visited.has(pageUrl) && page < 30; page++) {
                        visited.add(pageUrl);
                        const doc = await loadPage(pageUrl, '#chapter-content');
                        title = cleanTitle(doc.querySelector('.chapter-title')?.textContent || title);
                        const content = doc.querySelector('#chapter-content');
                        const contentMap = getPseudoContentMap(doc);
                        const lines = Array.from(content.querySelectorAll(':scope > span'))
                            .map((span) => pseudoText(span, contentMap))
                            .filter(Boolean);
                        if (!lines.length) {
                            const fallback = String(content.textContent || '').replace(/\u00a0/g, ' ').trim();
                            if (fallback) lines.push(fallback);
                        }
                        if (!lines.length) throw new Error(`AZXXS: Không giải mã được nội dung chương tại ${pageUrl}`);
                        parts.push(lines.map((line) => $('<div>').text(line).html()).join('<br />'));

                        const next = Array.from(doc.querySelectorAll('.chapter-nav a[href]'))
                            .find((link) => /下一页|下一章/.test(link.textContent || ''));
                        const nextUrl = next ? new URL(next.getAttribute('href'), pageUrl).href : '';
                        pageUrl = baseId && new RegExp(`/${baseId}_\\d+\\.html(?:$|[?#])`).test(nextUrl) ? nextUrl : '';
                    }
                    return { title, content: parts.join('<br />') };
                },
                thread: 1,
            };
        })(),
        (() => {
            const origin = 'https://www.shuqi.com';
            const readerCache = new Map();
            const bookIdFromUrl = (url = location.href) => {
                const parsed = new URL(url, origin);
                return (parsed.pathname.match(/^\/book\/(\d+)\/?$/) || [])[1]
                    || (/^\/(?:chapter|reader)\/?$/.test(parsed.pathname) && parsed.searchParams.get('bid')) || '';
            };
            const isGranted = (value) => value === true || value === 1 || value === '1';
            const textHtml = (text) => {
                const element = document.createElement('div');
                element.textContent = String(text || '');
                return element.innerHTML.replace(/\r\n?|\n/g, '<br />');
            };
            const requestContent = async (url) => {
                let response;
                try {
                    response = await fetch(url, {
                        credentials: 'omit',
                        signal: AbortSignal.timeout(Number(Config.timeout) || 30000),
                    });
                } catch (error) {
                    if (error.name === 'TimeoutError' || error.name === 'AbortError') throw new Error('Shuqi: Hết thời gian chờ nội dung chương.');
                    return Rule.helpers.requestJson(url, { timeout: Config.timeout });
                }
                if (!response.ok) throw new Error(`Shuqi: HTTP ${response.status} khi tải nội dung chương.`);
                return response.json();
            };
            const loadReader = async (bookId, doc = document, refresh = false) => {
                if (!/^\d+$/.test(bookId)) throw new Error('Shuqi: Không xác định được ID truyện.');
                if (refresh) readerCache.delete(bookId);
                if (!readerCache.has(bookId)) {
                    const loading = (async () => {
                        let node = !refresh && bookIdFromUrl() === bookId ? doc.querySelector('.js-dataChapters') : null;
                        if (!node) {
                            const firstLink = Array.from(doc.querySelectorAll('a[href]')).map((link) => new URL(link.getAttribute('href'), origin))
                                .find((url) => url.origin === origin && url.pathname === '/reader'
                                    && url.searchParams.get('bid') === bookId && /^\d+$/.test(url.searchParams.get('cid') || ''));
                            const readerUrl = firstLink?.href || `${origin}/reader?bid=${bookId}`;
                            let readerDoc;
                            try {
                                const response = await fetch(readerUrl, {
                                    credentials: 'include',
                                    signal: AbortSignal.timeout(Number(Config.timeout) || 30000),
                                });
                                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                                readerDoc = Rule.helpers.parseHtml(await response.text());
                            } catch (error) {
                                readerDoc = await Rule.helpers.requestDoc(readerUrl, { timeout: Config.timeout });
                            }
                            node = readerDoc.querySelector('.js-dataChapters');
                        }
                        if (!node) throw new Error('Shuqi: Không tìm thấy dữ liệu mục lục. Hãy mở trang đọc và kiểm tra xác minh/đăng nhập.');
                        const data = JSON.parse(node.textContent);
                        if (String(data.bookId) !== bookId || !Array.isArray(data.chapterList)) {
                            throw new Error('Shuqi: Dữ liệu mục lục không khớp truyện.');
                        }
                        const chapters = data.chapterList.flatMap((volume) => (volume.volumeList || [])
                            .map((chapter) => ({ ...chapter, volume: volume.volumeName || '' })));
                        return { data, chapters, byId: new Map(chapters.map((chapter) => [String(chapter.chapterId), chapter])) };
                    })();
                    readerCache.set(bookId, loading);
                    loading.catch(() => {
                        if (readerCache.get(bookId) === loading) readerCache.delete(bookId);
                    });
                }
                return readerCache.get(bookId);
            };

            return {
                siteName: '书旗小说 (Shuqi)',
                filter: () => {
                    if (!/^(?:www\.)?shuqi\.com$/i.test(location.hostname) || !/^\d+$/.test(bookIdFromUrl())) return 0;
                    return /^\/reader\/?$/.test(location.pathname) ? 2 : 1;
                },
                infoPage: () => `${origin}/book/${bookIdFromUrl()}`,
                title: '.view-book-info .bname',
                writer: '.view-book-info .bauthor a',
                intro: (doc) => textHtml(doc.querySelector('.js-showDesc')?.getAttribute('data-text')
                    || doc.querySelector('.js-descContent')?.textContent || ''),
                cover: 'img.cover',
                getChapters: async (doc) => {
                    const bookId = bookIdFromUrl();
                    const { chapters } = await loadReader(bookId, doc, true);
                    return Rule.helpers.uniqueBy(chapters.filter((chapter) => /^\d+$/.test(String(chapter.chapterId)))
                        .map((chapter) => ({
                            title: chapter.chapterName,
                            url: `${origin}/reader?bid=${bookId}&cid=${chapter.chapterId}`,
                            vip: !isGranted(chapter.isFreeRead),
                            volume: chapter.volume,
                        })), (chapter) => chapter.url);
                },
                deal: async (chapter) => {
                    const url = new URL(chapter.url, origin);
                    const bookId = bookIdFromUrl(url.href);
                    const chapterId = url.searchParams.get('cid');
                    if (!/^\d+$/.test(chapterId || '')) throw new Error('Shuqi: URL chương không hợp lệ.');
                    const { data, byId } = await loadReader(bookId);
                    const entry = byId.get(chapterId);
                    if (!entry) throw new Error('Shuqi: Chương không có trong mục lục hiện tại. Hãy lấy lại danh sách chương.');
                    const free = isGranted(entry.isFreeRead);
                    if (!free && !isGranted(entry.isBuy)) {
                        throw new Error('Shuqi: Chương VIP chưa được mở/mua. Hãy đăng nhập, mở quyền đọc trên web rồi lấy lại danh sách chương.');
                    }
                    const prefix = free ? data.freeContUrlPrefix : data.chargeContUrlPrefix;
                    if (!prefix || !entry.contUrlSuffix) throw new Error('Shuqi: Không tìm thấy địa chỉ nội dung chương.');
                    const contentUrl = new URL(prefix + entry.contUrlSuffix, origin);
                    if (contentUrl.protocol === 'http:') contentUrl.protocol = 'https:';
                    if (!/(^|\.)shuqireader\.com$/i.test(contentUrl.hostname)) throw new Error('Shuqi: Host nội dung chương không hợp lệ.');
                    if (!free) {
                        const token = document.cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith('usertoken='));
                        if (!token) throw new Error('Shuqi: Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại trên web.');
                        contentUrl.searchParams.set('userToken', decodeURIComponent(token.slice('usertoken='.length)));
                    }
                    const response = await requestContent(contentUrl.href);
                    if (Number(response.state) !== 200 || !response.ChapterContent) {
                        throw new Error('Shuqi: Không lấy được toàn văn chương. Hãy kiểm tra quyền đọc và lấy lại danh sách chương.');
                    }
                    // The web reader applies ROT13 to the Base64 alphabet before UTF-8 decoding.
                    const base64 = String(response.ChapterContent).replace(/[A-Za-z]/g, (character) =>
                        String.fromCharCode(character.charCodeAt(0) + (character.toLowerCase() <= 'm' ? 13 : -13)));
                    const content = new TextDecoder('utf-8', { fatal: true })
                        .decode(Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))).trim();
                    if (!content) throw new Error('Shuqi: Nội dung chương rỗng sau khi giải mã.');
                    const contentDoc = Rule.helpers.parseHtml(/<(?:br|p|div)\b/i.test(content) ? content : textHtml(content));
                    contentDoc.querySelectorAll('script, style, iframe, object, embed').forEach((element) => element.remove());
                    if (!contentDoc.body.textContent.trim()) throw new Error('Shuqi: Nội dung chương rỗng sau khi xử lý HTML.');
                    return { title: entry.chapterName || chapter.title, content: contentDoc.body.innerHTML };
                },
                thread: 1,
            };
        })(),
        (() => {
            const bookIdFromUrl = (url = location.href) => (new URL(url, location.href).pathname.match(/^\/(\d+)(?:\/|$)/) || [])[1] || '';
            const loadDoc = async (url) => {
                if (new URL(url, location.href).href === location.href) return document;
                const response = await xhr.sync(url, null, {
                    timeout: Config.timeout,
                    responseType: 'text',
                    overrideMimeType: 'text/html; charset=gbk',
                });
                if (response.status < 200 || response.status >= 300) throw new Error(`Fantinovels: HTTP ${response.status} khi tải trang.`);
                return Rule.helpers.parseHtml(response.responseText || response.response || '');
            };
            const meta = (doc, name) => doc.querySelector(`meta[property="${name}"]`)?.getAttribute('content') || '';

            return {
                siteName: '繁體小說網 (Fantinovels)',
                charset: 'gbk',
                url: /^https?:\/\/(?:www\.)?fantinovels\.com\/\d+\/?(?:[?#].*)?$/i,
                chapterUrl: /^https?:\/\/(?:www\.)?fantinovels\.com\/\d+\/\d+(?:_\d+)?\.html(?:[?#].*)?$/i,
                infoPage: () => `${location.origin}/${bookIdFromUrl()}/`,
                title: (doc) => meta(doc, 'og:novel:book_name') || doc.querySelector('h1.bookTitle')?.textContent.trim() || '',
                writer: (doc) => meta(doc, 'og:novel:author'),
                intro: (doc) => {
                    const intro = doc.querySelector('#bookIntro')?.cloneNode(true);
                    if (!intro) return $('<div>').text(meta(doc, 'og:description')).html();
                    intro.querySelectorAll('img, script, style').forEach((element) => element.remove());
                    return intro.innerHTML;
                },
                cover: (doc) => meta(doc, 'og:image') || doc.querySelector('img.img-thumbnail')?.getAttribute('src') || '',
                getChapters: async () => {
                    const bookId = bookIdFromUrl();
                    if (!bookId) throw new Error('Fantinovels: Không xác định được ID truyện.');
                    const base = `${location.origin}/${bookId}/`;
                    const doc = await loadDoc(base);
                    const links = doc.querySelectorAll('#list-chapterAll dd a[href]');
                    const chapters = Array.from(links).map((link) => ({
                        title: link.textContent.trim(),
                        url: new URL(link.getAttribute('href'), base).href,
                    })).filter((chapter) => {
                        const url = new URL(chapter.url);
                        return url.origin === location.origin && new RegExp(`^/${bookId}/\\d+\\.html$`).test(url.pathname);
                    });
                    if (!chapters.length) throw new Error('Fantinovels: Không tìm thấy mục lục đầy đủ. Hãy kiểm tra trang truyện/xác minh.');
                    return Rule.helpers.uniqueBy(chapters, (chapter) => chapter.url);
                },
                chapterTitle: 'h1.readTitle',
                deal: async (chapter) => {
                    const url = new URL(chapter.url, location.href);
                    if (url.origin !== location.origin || !/^\/\d+\/\d+(?:_\d+)?\.html$/.test(url.pathname)) {
                        throw new Error('Fantinovels: URL chương không hợp lệ. Hãy lấy lại danh sách chương.');
                    }
                    const doc = await loadDoc(url.href);
                    const content = doc.querySelector('#htmlContent')?.cloneNode(true);
                    if (!content) throw new Error('Fantinovels: Không tìm thấy nội dung chương. Hãy kiểm tra trang chương/xác minh.');
                    content.querySelectorAll('script, style, iframe, .adsbygoogle, .a2a_kit').forEach((element) => element.remove());
                    if (!content.textContent.trim()) throw new Error('Fantinovels: Nội dung chương rỗng.');
                    return {
                        title: doc.querySelector('h1.readTitle')?.textContent.trim() || chapter.title,
                        content: content.innerHTML,
                    };
                },
                chapterPrev: '#linkPrev',
                chapterNext: '#linkNext',
                thread: 1,
            };
        })(),
        (() => {
            const verification = { popup: null, pending: null, stopped: false };
            const stopForVerification = (message) => {
                const error = new Error(message);
                error.ndVerificationCancelled = true;
                return error;
            };
            const parseUrl = (value, base = location.href) => {
                try { return new URL(value, base); } catch (error) { return null; }
            };
            const bookIdFromUrl = (value = location.href) => {
                const url = parseUrl(value);
                if (!url || !/^(?:www\.)?talebed\.com$/i.test(url.hostname)) return '';
                const path = url.pathname.match(/^\/(?:page\/([1-9]\d*)|read\/([1-9]\d*)\/[1-9]\d*)\/?$/);
                const id = path ? path[1] || path[2] : /^\/detail\/?$/.test(url.pathname) ? url.searchParams.get('id') : '';
                return /^[1-9]\d*$/.test(id || '') ? id : '';
            };
            const waitForVerification = async (url, selector) => {
                if (verification.pending) {
                    await verification.pending;
                    return loadDoc(url, selector);
                }
                verification.pending = (async () => {
                    let popup = verification.popup;
                    if (!popup || popup.closed) {
                        popup = await requestNovelDownloaderVerificationWindow({
                            title: 'Talebed cần xác minh',
                            message: 'Mở cửa sổ Talebed và giữ cửa sổ đó. Web thường tự xác minh; script sẽ tiếp tục khi nội dung hiện ra.',
                            url,
                            windowName: '__ND_Talebed_Verify__',
                        });
                        verification.popup = popup;
                    } else {
                        popup.location.href = url;
                    }
                    if (!popup) throw stopForVerification('Talebed: Không mở được cửa sổ xác minh. Hãy cho phép pop-up rồi tải lại trang.');
                    try { popup.focus(); } catch (error) { /* ignore */ }
                    const target = new URL(url);
                    const startedAt = Date.now();
                    while (Date.now() - startedAt < 180000) {
                        if (popup.closed) throw stopForVerification('Talebed: Cửa sổ xác minh đã bị đóng. Đã dừng tải; hãy xác minh rồi tải lại trang để tiếp tục.');
                        try {
                            const current = new URL(popup.location.href);
                            const samePage = current.origin === target.origin && current.pathname === target.pathname
                                && (current.searchParams.get('page') || '1') === (target.searchParams.get('page') || '1');
                            if (samePage && popup.document.readyState !== 'loading' && popup.document.querySelector(selector)) {
                                return Rule.helpers.parseHtml(popup.document.documentElement.outerHTML);
                            }
                        } catch (error) {
                            // The verification page may temporarily switch origins while loading.
                        }
                        await sleep(700);
                    }
                    throw stopForVerification('Talebed: Hết thời gian chờ xác minh. Đã dừng tải; hãy xác minh rồi tải lại trang để tiếp tục.');
                })();
                try {
                    return await verification.pending;
                } catch (error) {
                    verification.stopped = true;
                    error.ndVerificationCancelled = true;
                    throw error;
                } finally {
                    verification.pending = null;
                }
            };
            const loadDoc = async (url, selector) => {
                if (verification.stopped) throw stopForVerification('Talebed: Lượt tải đang dừng vì xác minh. Hãy xác minh xong rồi tải lại trang để tiếp tục.');
                const response = await fetch(url, {
                    credentials: 'same-origin',
                    signal: AbortSignal.timeout(Number(Config.timeout) || 30000),
                });
                if (response.status === 429) {
                    verification.stopped = true;
                    throw stopForVerification('Talebed: Web đang giới hạn truy cập (HTTP 429). Đã dừng tải; hãy đợi rồi tải lại trang để tiếp tục.');
                }
                const html = await response.text();
                let challenge = false;
                if (response.status === 401 || response.status === 403) {
                    try { challenge = JSON.parse(html).error === 'verification_required'; } catch (error) { /* HTML response */ }
                }
                const doc = Rule.helpers.parseHtml(html);
                const blocked = !doc.querySelector(selector) && (challenge || /人机验证|Just a moment|Attention Required/i.test(doc.title)
                    || Boolean(doc.querySelector('.cf-turnstile, script[src*="challenges.cloudflare.com"]')));
                if (blocked) return waitForVerification(url, selector);
                if (response.status === 401 || response.status === 403) {
                    verification.stopped = true;
                    throw stopForVerification(`Talebed: HTTP ${response.status}. Đã dừng tải; hãy kiểm tra đăng nhập/quyền đọc rồi tải lại trang.`);
                }
                if (!response.ok) throw new Error(`Talebed: HTTP ${response.status} khi tải trang.`);
                return doc;
            };
            const coverSource = (doc) => doc.querySelector('canvas[data-cover]');

            return {
                siteName: '洋柿子书城 (Talebed)',
                charset: 'utf-8',
                chapterUrl: /^https?:\/\/(?:www\.)?talebed\.com\/read\/[1-9]\d*\/[1-9]\d*\/?(?:[?#].*)?$/i,
                filter: () => {
                    if (!bookIdFromUrl()) return 0;
                    return /^\/read\//.test(location.pathname) ? 2 : 1;
                },
                infoPage: () => `${location.origin}/detail?id=${bookIdFromUrl()}`,
                title: (doc) => coverSource(doc)?.getAttribute('data-title') || doc.querySelector('h1')?.textContent.trim() || '',
                writer: (doc) => coverSource(doc)?.getAttribute('data-author')
                    || doc.querySelector('h1 + div > span')?.textContent.trim() || '',
                intro: (doc) => {
                    const intro = doc.querySelector('p.whitespace-pre-line');
                    if (intro) return intro.innerHTML.replace(/\r\n?|\n/g, '<br />');
                    const text = doc.querySelector('meta[property="og:description"], meta[name="description"]')?.getAttribute('content') || '';
                    const element = document.createElement('div');
                    element.textContent = text;
                    return element.innerHTML;
                },
                cover: async (doc) => {
                    const source = coverSource(doc);
                    if (!source) return doc.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
                    const root = document.createElement('div');
                    const canvas = document.createElement('canvas');
                    for (const name of ['cover', 'title', 'author', 'category']) {
                        canvas.dataset[name] = source.dataset[name] || '';
                    }
                    root.appendChild(canvas);
                    const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
                    if (typeof page.drawCovers !== 'function') return '';
                    page.drawCovers(root);
                    if (canvas.dataset.painted !== '1' || !canvas.width || !canvas.height) return '';
                    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
                    if (!blob) return '';
                    Storage.book.coverBlob = blob;
                    return canvas.toDataURL('image/png');
                },
                getChapters: async () => {
                    const bookId = bookIdFromUrl();
                    if (!bookId) throw new Error('Talebed: Hãy mở trang chi tiết, mục lục hoặc trang đọc của một truyện.');
                    const visitedPages = new Set();
                    const chapters = [];
                    let pageUrl = new URL(`/page/${bookId}?page=1`, location.origin);
                    let expectedTotal = 0;

                    while (pageUrl) {
                        const page = Number(pageUrl.searchParams.get('page') || 1);
                        if (!Number.isSafeInteger(page) || page < 1 || visitedPages.has(page) || visitedPages.size >= 1000) {
                            throw new Error('Talebed: Phân trang mục lục không hợp lệ. Đã dừng để tránh tải lặp.');
                        }
                        visitedPages.add(page);
                        const doc = await loadDoc(pageUrl.href, `a[href^="/read/${bookId}/"]`);
                        const count = doc.querySelector('h1')?.parentElement?.textContent.match(/共\s*(\d+)\s*章/);
                        if (count) expectedTotal = Math.max(expectedTotal, Number(count[1]));
                        let pageChapters = 0;
                        for (const link of doc.querySelectorAll('a[href]')) {
                            const url = parseUrl(link.getAttribute('href'), pageUrl.href);
                            const match = url?.pathname.match(new RegExp(`^/read/${bookId}/([1-9]\\d*)/?$`));
                            if (!match || url.origin !== location.origin) continue;
                            const title = (link.querySelector('span') || link).textContent.trim();
                            if (!title) continue;
                            chapters.push({
                                title,
                                url: `${location.origin}/read/${bookId}/${match[1]}`,
                                vip: link.getAttribute('data-vip') === '1' || Boolean(link.querySelector('.vip-tag, [data-vip="1"]')),
                            });
                            pageChapters++;
                        }
                        if (!pageChapters) throw new Error(`Talebed: Không tìm thấy chương ở mục lục trang ${page}. Hãy kiểm tra đăng nhập/xác minh trên web.`);

                        const next = Array.from(doc.querySelectorAll('a[href]')).find((link) =>
                            link.getAttribute('rel') === 'next' || /^(?:下一[页頁]|下[页頁]|Next\b)/i.test(link.textContent.trim()));
                        if (!next) break;
                        const nextUrl = parseUrl(next.getAttribute('href'), pageUrl.href);
                        if (!nextUrl || nextUrl.origin !== location.origin || !new RegExp(`^/page/${bookId}/?$`).test(nextUrl.pathname)
                            || Number(nextUrl.searchParams.get('page') || 1) <= page) {
                            throw new Error('Talebed: Liên kết trang mục lục tiếp theo không hợp lệ.');
                        }
                        pageUrl = nextUrl;
                        await sleep(300);
                    }
                    const unique = Rule.helpers.uniqueBy(chapters, (chapter) => chapter.url)
                        .sort((a, b) => Number(a.url.split('/').pop()) - Number(b.url.split('/').pop()));
                    if (expectedTotal && unique.length < expectedTotal) {
                        throw new Error(`Talebed: Mục lục chưa đầy đủ (${unique.length}/${expectedTotal} chương). Hãy lấy lại danh sách chương.`);
                    }
                    return unique;
                },
                chapterTitle: 'h1.read-text',
                deal: async (chapter) => {
                    const url = parseUrl(chapter.url);
                    if (!url || url.origin !== location.origin || !/^\/read\/[1-9]\d*\/[1-9]\d*\/?$/.test(url.pathname)) {
                        throw new Error('Talebed: URL chương không hợp lệ.');
                    }
                    const doc = await loadDoc(url.href, '.read-content');
                    const content = doc.querySelector('.read-content')?.cloneNode(true);
                    if (!content) throw new Error('Talebed: Không tìm thấy nội dung chương. Hãy kiểm tra quyền đọc/đăng nhập/xác minh trên web.');
                    content.querySelectorAll('script, style, iframe, button, form, ins, .adsbygoogle').forEach((element) => element.remove());
                    if (!content.textContent.trim()) throw new Error('Talebed: Nội dung chương rỗng.');
                    return {
                        title: doc.querySelector('h1.read-text, h1')?.textContent.trim() || chapter.title,
                        content: content.innerHTML,
                    };
                },
                thread: 1,
            };
        })(),
        { // https://m.xsw.tw
            siteName: '台灣小說網 (xsw.tw)',
            filter: () => {
                if (location.hostname !== 'm.xsw.tw') return 0;
                if (/^\/\d+\/\d+(?:_\d+)?\.html$/.test(location.pathname) && document.querySelector('#nr1')) return 2;
                return /^\/\d+\/(?:page-\d+(?:-\d+)?\.html)?$/.test(location.pathname)
                    && document.querySelector('.chapter li a, .book_more a') ? 1 : 0;
            },
            infoPage: () => {
                const path = location.pathname.match(/^\/\d+\//)?.[0];
                return path && path !== location.pathname ? location.origin + path : '';
            },
            title: (doc) => doc.querySelector('meta[property="og:novel:book_name"]')?.content
                || doc.querySelector('.block_txt2 h2, h1')?.textContent.trim() || '',
            writer: '.block a:first',
            cover: '.block_img2 img',
            intro: '.intro_info',
            chapter: '.chapter li a[href]',
            chapterTitle: (doc, _response, request) => {
                const bookTitle = doc.querySelector('meta[property="og:novel:book_name"]')?.content.trim();
                const readerTitle = doc.querySelector('#nr_title')?.textContent.trim();
                if (readerTitle && readerTitle !== bookTitle) return readerTitle;
                const catalogTitle = request?.raw?.title?.trim();
                if (catalogTitle && catalogTitle !== bookTitle) return catalogTitle;
                const heading = doc.querySelector('h1')?.textContent.trim();
                return heading && heading !== bookTitle ? heading : '';
            },
            content: '#nr1',
            contentCheck: '#nr1',
            elementRemove: 'script, style, iframe, ins',
            chapterPrev: 'a[rel="prev"], a:contains("上一章")',
            chapterNext: 'a[rel="next"], a:contains("下一章")',
            getChapters: async (doc = document) => {
                const { origin, pathname } = location;
                const bookPath = pathname.match(/^\/\d+\//)[0];
                const pagePattern = /^page-(\d+)(?:-\d+)?\.html$/;
                const currentUrl = origin + pathname;
                const resolve = (href, base) => {
                    const hrefAbsolute = href && Rule.helpers.absoluteUrl(href, base);
                    if (!hrefAbsolute) return null;
                    const url = new URL(hrefAbsolute);
                    return url.origin === origin && url.pathname.startsWith(bookPath) ? url : null;
                };
                const pageNumber = (url) => Number(url?.pathname.slice(bookPath.length).match(pagePattern)?.[1]);
                const currentPage = pathname.slice(bookPath.length).match(pagePattern);
                const catalogHref = doc.querySelector('.book_more a[href]')?.getAttribute('href');
                const catalogUrl = resolve(catalogHref, currentUrl);
                const firstUrl = currentPage?.[1] === '1'
                    ? currentUrl
                    : pageNumber(catalogUrl) === 1 ? catalogUrl.href : origin + bookPath + 'page-1.html';
                const chapters = new Map();
                const pending = new Map();
                const readPage = async (pageUrl) => {
                    const page = pageUrl === currentUrl ? doc : await Rule.helpers.requestDoc(pageUrl);
                    let chapterCount = 0;
                    for (const link of page.querySelectorAll('.chapter li a[href]')) {
                        const chapter = resolve(link.getAttribute('href'), pageUrl);
                        if (!chapter || !/^\d+\.html$/.test(chapter.pathname.slice(bookPath.length))) continue;
                        chapterCount++;
                        const url = origin + chapter.pathname;
                        if (!chapters.has(url)) chapters.set(url, { title: link.textContent.trim() || link.getAttribute('title')?.trim() || '', url });
                    }
                    return chapterCount ? page : null;
                };
                let pageUrl = firstUrl;
                while (pageUrl) {
                    let page = await readPage(pageUrl);
                    if (!page) {
                        // xsw.tw sometimes caches an HTTP 200 "info err." instead of the catalog.
                        const retry = new URL(pageUrl);
                        retry.searchParams.set('_nd', Date.now());
                        page = await readPage(retry.href);
                    }
                    if (!page) throw new Error('xsw.tw: Không tìm thấy chương ở trang mục lục ' + pageUrl);
                    const currentNumber = pageNumber(new URL(pageUrl));
                    const pageLinks = page.querySelectorAll('a[href], select option[value]');
                    for (const link of pageLinks) {
                        const isOption = link.tagName === 'OPTION';
                        const isNext = !isOption && (link.matches('.next, .next a, [rel="next"]')
                            || /^(?:下一頁|下一页|下頁|下页)\s*[»›>]*$/.test(link.textContent.trim()));
                        if (!isOption && !isNext) continue;
                        const target = resolve(link.getAttribute(isOption ? 'value' : 'href'), pageUrl);
                        const targetNumber = pageNumber(target);
                        if (!(targetNumber > currentNumber)) continue;
                        if (isNext || !pending.has(targetNumber)) pending.set(targetNumber, target.href);
                    }
                    const nextNumber = Math.min(...pending.keys());
                    pageUrl = pending.get(nextNumber);
                    pending.delete(nextNumber);
                }
                return Array.from(chapters.values());
            },
        },
        { // https://69shuba.tw
            siteName: '69书吧.TW',
            filter: () => {
                if (!/^(?:www\.)?69shuba\.tw$/.test(location.hostname)) return 0;
                if (/^\/read\/\d+\/\d+(?:\/\d+)?\/?$/.test(location.pathname) && document.querySelector('#nr1')) return 2;
                return /^\/(?:book|indexlist)\/\d+(?:\/\d+)?\/?$/.test(location.pathname)
                    && document.querySelector('.bookinfo, .lb_mulu, #indexselect-top') ? 1 : 0;
            },
            infoPage: () => {
                const path = '/book/' + location.pathname.split('/')[2] + '/';
                return path === location.pathname ? '' : location.origin + path;
            },
            title: '.bookinfo h1',
            writer: '.bookinfo .info p:first a',
            intro: '.intro',
            cover: '.bookinfo img',
            chapter: '.lb_mulu a[href*="/read/"]',
            chapterTitle: '#nr_title',
            content: '#nr1',
            contentCheck: '#nr1',
            elementRemove: 'script, style, .reader-ad, iframe, ins',
            chapterPrev: 'a:contains("上一章")',
            chapterNext: 'a:contains("下一章")',
            getChapters: async (doc = document) => {
                const { origin, pathname } = location;
                const bookId = pathname.split('/')[2];
                const indexPath = '/indexlist/' + bookId + '/';
                const firstUrl = origin + indexPath;
                const pages = new Map([[1, firstUrl]]);
                const chapters = new Map();
                const currentUrl = origin + pathname;
                const chapterPattern = new RegExp('^/read/' + bookId + '/(\\d+)/?$');
                const resolve = (href, base) => {
                    const url = href && Rule.helpers.absoluteUrl(href, base);
                    if (!url) return null;
                    const parsed = new URL(url);
                    return parsed.origin === origin ? parsed : null;
                };
                const firstDoc = currentUrl === firstUrl ? doc : await Rule.helpers.requestDoc(firstUrl);
                const options = firstDoc.querySelectorAll('#indexselect-top option, select option[value*="/indexlist/"]');
                for (const option of options) {
                    const page = resolve(option.getAttribute('value'), firstUrl);
                    const number = page?.pathname.startsWith(indexPath) && page.pathname.slice(indexPath.length).match(/^(\d+)\/?$/);
                    if (number && Number(number[1]) > 1) pages.set(Number(number[1]), page.href);
                    else if (option.textContent.trim() && page?.pathname !== indexPath && !number) {
                        throw new Error('69shuba.tw: Mục lục chưa hiện đủ liên kết trang. Hãy mở mục lục và hoàn tất bước xác minh của web.');
                    }
                }
                for (const [number, pageUrl] of [...pages].sort(([a], [b]) => a - b)) {
                    const page = pageUrl === firstUrl ? firstDoc : pageUrl === currentUrl ? doc : await Rule.helpers.requestDoc(pageUrl);
                    const links = page.querySelectorAll('.lb_mulu a[href*="/read/"], .lb_mulu [data-cid-url*="/read/"]');
                    const rowsWithLinks = new Set();
                    let chapterCount = 0;
                    for (const link of links) {
                        const chapterUrl = resolve(link.getAttribute('data-cid-url') || link.getAttribute('href'), pageUrl);
                        const id = chapterUrl?.pathname.match(chapterPattern)?.[1];
                        if (!id) continue;
                        chapterCount++;
                        rowsWithLinks.add(link.closest('.ch-item'));
                        if (!chapters.has(id)) {
                            const title = link.textContent.trim() || link.getAttribute('title') || link.getAttribute('data-title');
                            chapters.set(id, { title: title || 'Chương ' + id, url: chapterUrl.href });
                        }
                    }
                    if (!chapterCount || [...page.querySelectorAll('.lb_mulu .ch-item')].some((row) => !rowsWithLinks.has(row))) {
                        throw new Error('69shuba.tw: Trang mục lục ' + number + ' chưa hiện đủ liên kết chương. Hãy mở mục lục và kiểm tra bước xác minh của web.');
                    }
                }
                return Array.from(chapters.values());
            },
            deal: async (chapter) => {
                const { origin, pathname } = new URL(chapter.url);
                const chapterPath = pathname.match(/^\/read\/\d+\/\d+(?=\/|$)/)?.[0];
                if (!chapterPath) throw new Error('69shuba.tw: Liên kết chương không hợp lệ.');
                const visited = new Set();
                const parts = [];
                let pageUrl = chapter.url;
                let title = chapter.title;
                while (pageUrl) {
                    if (visited.has(pageUrl)) throw new Error('69shuba.tw: Liên kết trang chương bị lặp.');
                    visited.add(pageUrl);
                    const doc = await Rule.helpers.requestDoc(pageUrl);
                    const content = doc.querySelector('#nr1');
                    if (!content) throw new Error('69shuba.tw: Không tìm thấy nội dung chương.');
                    content.querySelectorAll('script, style, .reader-ad, iframe, ins').forEach((node) => node.remove());
                    const heading = doc.querySelector('#nr_title')?.textContent.trim().replace(/\s*\(\s*\d+\s*\/\s*\d+\s*\)\s*$/, '');
                    const firstParagraph = content.querySelector('p');
                    if (heading && firstParagraph?.textContent.trim() === heading) firstParagraph.remove();
                    if (!content.textContent.trim()) throw new Error('69shuba.tw: Nội dung trang chương trống.');
                    parts.push(content.innerHTML);
                    title ||= heading;
                    const next = [...doc.querySelectorAll('a[href]')].find((link) => /^(?:下一页|下一頁|下页|下頁)$/.test(link.textContent.trim()));
                    const nextHref = next && Rule.helpers.absoluteUrl(next.getAttribute('href'), pageUrl);
                    const nextUrl = nextHref && new URL(nextHref);
                    const nextPath = nextUrl?.pathname?.match(/^\/read\/\d+\/\d+(?=\/|$)/)?.[0];
                    pageUrl = nextUrl?.origin === origin && nextPath === chapterPath ? nextUrl.href : '';
                }
                return { title, content: parts.join('<br>') };
            },
            thread: 1,
        },
        { // https://m.ilwxs.com https://www.ilwxs.com
            siteName: '乐文小说 (ilwxs.com)',
            filter: () => {
                if (!/^(?:m|www)\.ilwxs\.com$/.test(location.hostname)) return 0;
                if (/^\/shu\/\d+\/\d+\.html$/.test(location.pathname)) return 2;
                return /^\/(?:shu\/\d+(?:_\d+)?\/?|info-\d+\.html)$/.test(location.pathname) ? 1 : 0;
            },
            infoPage: () => {
                const path = '/info-' + location.pathname.match(/\d+/)[0] + '.html';
                return path === location.pathname ? '' : location.origin + path;
            },
            // Mobile uses .detail, desktop uses .box_intro. The desktop h1 also contains the author.
            title: (doc) => (doc.querySelector('.detail .name') || doc.querySelector('.box_info h1')?.firstChild)?.textContent.trim() || '',
            writer: '.detail .author a, .box_info h1 em a',
            intro: (doc) => {
                const intro = doc.querySelector('.box .intro p, .box_info .intro');
                return intro ? intro.innerHTML.replace(/^\s*关于[^<]*：\s*<br\s*\/?>/, '') : '';
            },
            cover: '.detail img, .box_intro .pic img',
            chapterTitle: 'h1',
            content: '.content, #content',
            // The site serves a "still being typed" notice with HTTP 200 for chapters it does not have yet.
            contentCheck: (doc) => {
                const content = doc.querySelector('.content, #content');
                return Boolean(content) && !content.textContent.includes('本章节内容正在手打中');
            },
            elementRemove: 'script, style, iframe, ins, .bottem',
            chapterPrev: 'a:contains("上一章")',
            chapterNext: 'a:contains("下一章")',
            getChapters: async (doc = document) => {
                const { origin, pathname } = location;
                const bookId = pathname.match(/\d+/)[0];
                const chapterPattern = new RegExp('^/shu/' + bookId + '/\\d+\\.html$');
                const pagePattern = new RegExp('^/shu/' + bookId + '_(\\d+)/?$');
                const resolve = (href, base) => {
                    const url = new URL(href, base);
                    return url.origin === origin ? url.pathname : '';
                };
                const chapters = new Map();
                let lastPage = 1;
                for (let number = 1; number <= lastPage; number++) {
                    const pageUrl = origin + '/shu/' + bookId + (number > 1 ? '_' + number : '') + '/';
                    const page = pageUrl === origin + pathname ? doc : await Rule.helpers.requestDoc(pageUrl);
                    for (const option of page.querySelectorAll('.pagelist option[value]')) {
                        const target = resolve(option.getAttribute('value'), pageUrl).match(pagePattern);
                        if (target) lastPage = Math.max(lastPage, Number(target[1]));
                    }
                    let chapterCount = 0;
                    // Desktop lists the newest chapters under the first dt and the full catalog under the last one.
                    for (const link of page.querySelectorAll('ul.read li a[href], dl > dt:last-of-type ~ dd a[href]')) {
                        const path = resolve(link.getAttribute('href'), pageUrl);
                        if (!chapterPattern.test(path)) continue;
                        chapterCount++;
                        if (!chapters.has(path)) chapters.set(path, { title: link.textContent.trim(), url: origin + path });
                    }
                    if (!chapterCount) throw new Error('ilwxs.com: Không tìm thấy chương ở trang mục lục ' + pageUrl);
                }
                return Array.from(chapters.values());
            },
        },
    ];
    Rule.template = [ // 模板网站
        { // http://www.xbiquge.la/54/54439/
            siteName: '模板网站-笔趣阁',
            filter: () => (['.ywtop', '.nav', '.header_logo', '#wrapper', '.header_search'].every((i) => $(i).length) ? ($('#content').length ? 2 : 1) : 0),
            title: '#info>h1',
            writer: '#info>h1+p',
            intro: '#intro',
            cover: '#fmimg>img',
            chapter: '#list>dl>dd>a',
            chapterTitle: 'h1',
            content: '#content',
            elementRemove: 'a,p:empty,script',
        },
        { // https://www.biqukan.com/57_57242/
            siteName: '模板网站-笔趣阁1',
            filter: () => (['body>.ywtop', 'body>.header', 'body>.nav', 'body>.book', 'body>.listmain,body>.book.reader'].every((i) => $(i).length) ? ($('#content').length ? 2 : 1) : 0),
            title: '.info>h2',
            writer: '.info>h2+div>span:nth-child(1)',
            intro: '.intro',
            cover: '.cover>img',
            chapter: '.listmain>dl>dd+dt~dd>a',
            chapterTitle: 'h1',
            content: '#content',
            elementRemove: 'a,p:empty,script',
        },
        { // https://www.x23qb.com/book/775/
            siteName: '模板网站-铅笔小说',
            filter: () => (['#header .wrap980', '.search span.searchBox', '.tabstit', '.coverecom'].every((i) => $(i).length) ? 1 : 0),
            title: '.d_title>h1',
            writer: '.p_author>a',
            intro: '#bookintro>p',
            cover: '#bookimg>img',
            chapter: '#chapterList>li>a',
            chapterTitle: 'h1',
            content: '.read-content',
            elementRemove: 'dt,div',
        },
    ];

    // ============================================================================
    // Custom Rule Helpers & Loading
    // ============================================================================

    Rule.helpers = {
        sleep,
        absoluteUrl: (url, base = window.location.href) => {
            try {
                return new URL(url, base).href;
            } catch (e) {
                return '';
            }
        },
        parseHtml: (html = '') => new DOMParser().parseFromString(String(html || ''), 'text/html'),
        requestText: async (url, opt = {}) => {
            const res = await xhr.sync(url, opt.data || null, {
                method: opt.method || (opt.data ? 'POST' : 'GET'),
                headers: opt.headers,
                responseType: 'text',
                cache: !!opt.cache,
                timeout: opt.timeout
            });
            return res.responseText || res.response || '';
        },
        requestDoc: async (url, opt = {}) => Rule.helpers.parseHtml(await Rule.helpers.requestText(url, opt)),
        requestJson: async (url, opt = {}) => {
            const text = await Rule.helpers.requestText(url, opt);
            return JSON.parse(text);
        },
        text: (selector, doc = document) => $(selector, doc).first().text().trim(),
        html: (selector, doc = document) => $(selector, doc).first().html() || '',
        attr: (selector, attr, doc = document) => $(selector, doc).first().attr(attr) || '',
        cleanText: (html = '', dict = []) => html2Text(html, dict),
        html2Text: (html = '', dict = []) => html2Text(html, dict),
        uniqueBy: (items = [], keyFn = (item) => item) => {
            const seen = new Set();
            return [].concat(items || []).filter((item) => {
                const key = keyFn(item);
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
        },
        mapChapters: (selector, doc = document, base = window.location.href) => $(selector, doc).toArray().map((el) => ({
            title: $(el).text().trim(),
            url: Rule.helpers.absoluteUrl($(el).attr('href') || $(el).attr('data-href') || '', base)
        })).filter((chapter) => chapter.url),
        makeChapterListContainer: (chapters = [], options = {}) => {
            const container = document.createElement('div');
            container.id = options.id || 'novel-downloader-custom-chapter-container';
            container.style = options.style || 'padding:16px;border:1px solid #ccc;background:#fff;max-width:800px;margin:20px auto;box-shadow:0 2px 4px rgba(0,0,0,.1);';
            container.innerHTML = `<h2 style="text-align:center;color:#1a73e8;">${options.title || `Danh sách chương (${chapters.length})`}</h2>`;
            chapters.forEach((chapter, index) => {
                const link = document.createElement('a');
                link.href = chapter.url;
                link.textContent = chapter.title || chapter.url;
                link.setAttribute('novel-downloader-chapter', chapter.vip ? 'vip' : '');
                link.setAttribute('order', index + 1);
                link.style = options.linkStyle || 'display:block;padding:8px 12px;margin:5px 0;border-left:4px solid #2196F3;text-decoration:none;color:#333;background:#f9f9f9;border-radius:4px;';
                container.appendChild(link);
            });
            return container;
        }
    };

    try {
        unsafeWindow.ND_RULE_HELPERS = Rule.helpers;
        unsafeWindow.ND_RULE_UTILS = Rule.helpers;
    } catch (e) {}

    function createCustomRuleConsole() {
        const methods = ['log', 'info', 'warn', 'error', 'debug'];
        const nativeConsole = (typeof unsafeWindow !== 'undefined' && unsafeWindow.console) || window.console || console;
        const proxy = {};
        methods.forEach((method) => {
            proxy[method] = function () {
                const args = Array.prototype.slice.call(arguments);
                const consoleApi = window.NDConsole;
                if (consoleApi && typeof consoleApi.capture === 'function') {
                    consoleApi.capture(method, args, { echo: true });
                    return;
                }
                const fallback = nativeConsole && (nativeConsole[method] || nativeConsole.log);
                if (typeof fallback === 'function') fallback.apply(nativeConsole, args);
            };
        });
        ['group', 'groupCollapsed', 'groupEnd', 'table', 'trace'].forEach((method) => {
            proxy[method] = function () {
                const fallback = nativeConsole && (nativeConsole[method] || nativeConsole.log);
                if (typeof fallback === 'function') fallback.apply(nativeConsole, arguments);
            };
        });
        return proxy;
    }

    function evaluateNovelDownloaderRuleCode(source, options = {}) {
        const code = String(source || '').trim();
        if (!code) throw new Error('Thiếu code rule');
        const originalRules = Rule.special.slice();
        const helpers = Rule.helpers;
        const utils = Rule.helpers;
        const nativeConsole = (typeof unsafeWindow !== 'undefined' && unsafeWindow.console) || window.console;
        const console = options.console || nativeConsole;
        let result;
        try {
            result = eval(`(${code})`); // eslint-disable-line no-eval
        } catch (expressionError) {
            result = eval(code); // eslint-disable-line no-eval
        }
        const afterRules = Rule.special.slice();
        const injectedRules = afterRules.filter(rule => !originalRules.includes(rule));
        if (afterRules.length !== originalRules.length || injectedRules.length) {
            Rule.special.splice(0, Rule.special.length, ...originalRules);
        }
        if ((result === undefined || typeof result === 'number') && injectedRules.length) {
            result = injectedRules;
        }
        return result;
    }

    function getNovelDownloaderDebugContext() {
        return {
            Rule,
            helpers: Rule.helpers,
            utils: Rule.helpers,
            xhr,
            $,
            sleep,
            html2Text,
            replaceWithDict,
            getFromRule,
            init,
            evaluateRuleCode: evaluateNovelDownloaderRuleCode,
            evaluateNovelDownloaderRuleCode,
            Storage,
            Config,
            GM_openInTab: typeof GM_openInTab !== 'undefined' ? GM_openInTab : undefined,
            unsafeWindow,
            download: typeof download !== 'undefined' ? download : undefined,
            saveAs: typeof saveAs !== 'undefined' ? saveAs : undefined,
            CryptoJS: typeof CryptoJS !== 'undefined' ? CryptoJS : undefined,
            toast: window.ndShowToast
        };
    }

    function registerNovelDownloaderDebugBridge() {
        const bridge = window.NDDebugBridge || debugBridge;
        if (bridge && typeof bridge.setRuntimeProvider === 'function') {
            bridge.setRuntimeProvider(getNovelDownloaderDebugContext);
        }
    }

    registerNovelDownloaderDebugBridge();
    autoLoadNovelDownloaderDebugBridge();

    function loadCustomRulesFromConfig(source) {
        const code = String(source || '').trim();
        if (!code || code === '[]') return;
        const originalRules = Rule.special.slice();
        const result = evaluateNovelDownloaderRuleCode(code, { console: createCustomRuleConsole() });
        const returnedRules = Array.isArray(result) ? result : (result && typeof result === 'object' ? [result] : []);
        const seenRules = new Set();
        const customRules = [];

        for (const rule of returnedRules) {
            if (!rule || typeof rule !== 'object' || !rule.siteName || seenRules.has(rule)) continue;
            seenRules.add(rule);
            rule.__ndCustomRule = true;
            customRules.push(rule);
        }

        if (customRules.length) {
            Rule.special = customRules.concat(originalRules);
        } else {
            Rule.special = originalRules;
        }
        console.log(`[ND] Đã nạp ${customRules.length} rule tùy chỉnh từ UI (ưu tiên trước rule gốc).`);
    }

    if (Config.customize) {
        try {
            loadCustomRulesFromConfig(Config.customize);
        } catch (error) {
            console.error('[ND] Lỗi khi nạp Quy tắc tùy chỉnh:', error);
        }
    }

    // ============================================================================
    // Rule Matching & Page Fetch Fallbacks
    // ============================================================================

    if (window.opener && window.opener !== window && !window.menubar.visible && window.localStorage.getItem('gm-nd-url') === window.location.href) {
        init();
        (async function () {
            if (typeof Storage.rule.popup === 'function') await Storage.rule.popup();
            window.localStorage.setItem('gm-nd-html', window.document.documentElement.outerHTML);
        }());
    }

    function init() {
        if (!Storage.rule) {
            if (Config.templateRule) Rule.special = Rule.special.concat(Rule.template);
            const _href = window.location.href;
            for (const rule of Rule.special) {
                rule.url = [].concat(rule.url).filter((i) => i);
                rule.chapterUrl = [].concat(rule.chapterUrl).filter((i) => i);
                rule.ignoreUrl = [].concat(rule.ignoreUrl).filter((i) => i);
            }
            Storage.rule = Rule.special.find((i) => (i.url.some((j) => _href.match(j))) || (i.chapterUrl.some((j) => _href.match(j))) || (i.filter && i.filter()));
            if (Storage.rule) {
                if (Storage.rule.url.some((i) => _href.match(i))) {
                    Storage.mode = 1;
                } else if (Storage.rule.chapterUrl.some((i) => _href.match(i))) {
                    Storage.mode = 2;
                } else if (Storage.rule.filter && typeof Storage.rule.filter === 'function') {
                    Storage.mode = Storage.rule.filter();
                }
            } else {
                Storage.rule = Rule;
                if (Config.modeManual) {
                    Storage.mode = window.confirm(ndText('Chọn OK nếu đây là mục lục, Hủy nếu đây là trang chương.')) ? 1 : 2;
                } else if (Storage.rule.url.some((i) => _href.match(i))) {
                    Storage.mode = 1;
                } else if (Storage.rule.chapterUrl.some((i) => _href.match(i))) {
                    Storage.mode = 2;
                } else {
                    Storage.mode = $(Storage.rule.content).length ? 2 : 1;
                }
            }
        }
    }

    async function fetchPageContent(url, selector) {
        console.log(`[fetchPageContent] Đang thử tải URL: ${url}`);

        // --- Bước 1: Thử XHR ---
        try {
            const res = await xhr.sync(url, null, { cache: false });
            if (!res.responseText.includes('<title>Just a moment...</title>') &&
                !res.responseText.includes('challenge-platform')) {
                console.log("[fetchPageContent] Tải qua XHR thành công.");
                return res.responseText;
            } else {
                console.warn("[fetchPageContent] XHR gặp Cloudflare.");
            }
        } catch (err) {
            console.warn("[fetchPageContent] XHR lỗi:", err);
        }

        // --- Bước 2: Thử fetch với cookie ---
        try {
            const res = await fetch(url, { credentials: "include" }); // gửi cookie phiên hiện tại
            const html = await res.text();
            if (!html.includes('<title>Just a moment...</title>') &&
                !html.includes('challenge-platform')) {
                console.log("[fetchPageContent] Tải qua fetch+cookie thành công.");
                return html;
            } else {
                console.warn("[fetchPageContent] fetch+cookie gặp Cloudflare.");
            }
        } catch (err) {
            console.warn("[fetchPageContent] fetch+cookie lỗi:", err);
        }

        // --- Bước 3: Mở popup vượt Cloudflare ---
        console.warn("[fetchPageContent] Chuyển sang phương thức popup...");
        alert(ndText('Trang web được bảo vệ bởi Cloudflare. Một cửa sổ nhỏ sẽ được mở để xác thực. Vui lòng không đóng nó cho đến khi hoàn tất.'));

        return new Promise((resolve, reject) => {
            const popup = window.open(url, '_blank', 'width=500,height=600,resizable=yes,scrollbars=yes');
            if (!popup) {
                alert(ndText('Vui lòng cho phép trang web này mở cửa sổ Pop-up để có thể vượt qua lớp bảo vệ!'));
                return reject("Cửa sổ Pop-up đã bị chặn.");
            }

            const checkInterval = setInterval(() => {
                try {
                    if (popup.closed) {
                        clearInterval(checkInterval);
                        return reject("Cửa sổ xác thực đã bị đóng thủ công.");
                    }

                    if (popup.document.readyState === 'complete') {
                        if (!selector || popup.document.querySelector(selector)) {
                            clearInterval(checkInterval);
                            const html = popup.document.documentElement.outerHTML;
                            popup.close();
                            console.log("[fetchPageContent] Đã lấy nội dung thành công qua popup.");
                            resolve(html);
                        }
                    }
                } catch (e) {
                    // Cross-origin khi đang chuyển trang
                }
            }, 500);

            setTimeout(() => {
                clearInterval(checkInterval);
                if (popup && !popup.closed) popup.close();
                reject("Hết thời gian chờ xác thực Cloudflare (30 giây).");
            }, 30000);
        });
    }


    // ============================================================================
    // Main Panel UI & Download Pipeline
    // ============================================================================

    function normalizeDownloadResumeUrl(url) {
        const value = String(url || '').trim();
        if (!value) return '';
        try {
            const parsed = new URL(value, window.location.href);
            parsed.hash = '';
            return parsed.href;
        } catch (error) {
            return value.split('#')[0];
        }
    }

    // Different editions can share every chapter URL. Older saves have no variant.
    function matchesContentVariant(savedChapters, variant) {
        return savedChapters.every(chapter => chapter?.contentVariant === variant);
    }

    async function findDownloadResumeCandidateForCurrentPage(variant) {
        if (!TaskManager || typeof TaskManager.getState !== 'function' || typeof TaskManager.getResumeData !== 'function') return null;
        let state;
        try {
            state = await TaskManager.getState();
        } catch (error) {
            console.warn('[ND] Không thể đọc hàng đợi để tìm dữ liệu tải dở:', error);
            return null;
        }
        const queue = Array.isArray(state && state.queue) ? state.queue : [];
        if (!queue.length) return null;
        const currentUrl = normalizeDownloadResumeUrl(window.location.href);
        let best = null;
        for (const task of queue) {
            if (!task || !task.id || !task.meta || !task.meta.resumeAvailable) continue;
            const taskUrls = [
                task.sourceUrl,
                task.meta && task.meta.resumeSourceUrl
            ].map(normalizeDownloadResumeUrl).filter(Boolean);
            if (!taskUrls.includes(currentUrl)) continue;
            let data;
            try {
                data = await TaskManager.getResumeData(task.id);
            } catch (error) {
                console.warn('[ND] Không thể đọc dữ liệu tải dở:', task.id, error);
                continue;
            }
            const savedChapters = Array.isArray(data && data.chapters) ? data.chapters : [];
            if (!data || !savedChapters.length || !matchesContentVariant(savedChapters, variant)) continue;
            const dataUrls = [
                task.sourceUrl,
                data.sourceUrl,
                task.meta && task.meta.resumeSourceUrl
            ].map(normalizeDownloadResumeUrl).filter(Boolean);
            if (!dataUrls.includes(currentUrl)) continue;
            const loadedCount = savedChapters.filter(chapter => chapter && (chapter.contentRaw || chapter.content)).length;
            if (!loadedCount) continue;
            const candidate = {
                task,
                data,
                loadedCount,
                total: savedChapters.length || (data.progress && data.progress.total) || (task.progress && task.progress.total) || 0,
                matchUrl: currentUrl
            };
            const candidateTime = new Date((data && data.savedAt) || task.updatedAt || task.createdAt || 0).getTime() || 0;
            const bestTime = best ? (new Date((best.data && best.data.savedAt) || best.task.updatedAt || best.task.createdAt || 0).getTime() || 0) : 0;
            if (!best || candidateTime > bestTime) {
                best = candidate;
            }
        }
        return best;
    }

    async function showUI(options = {}) {
        const uiRoot = getNovelDownloaderUIRoot(true) || document.body;
        const existingPanel = ndUI$('.novel-downloader-v3');
        if (existingPanel.length) {
            if (options.resumeRequest) {
                existingPanel.show();
            } else {
                existingPanel.toggle();
            }
            if ($('.novel-downloader-style-chapter[media]').length) { // https://stackoverflow.com/a/54441305
                $('.novel-downloader-style-chapter[media]').attr('media', null);
            } else {
                $('.novel-downloader-style-chapter').attr('media', 'max-width: 1px');
            }
            if (window.NDConsole && typeof window.NDConsole.setUiActive === 'function') {
                window.NDConsole.setUiActive(existingPanel.is(':visible'));
            }
            if (!existingPanel.is(':visible') && xhr && typeof xhr.hideDialog === 'function') {
                xhr.hideDialog();
            }
            updateNovelDownloaderLauncherVisibility();
            return;
        }

        let chapters,
            chaptersArr;
        let vipChapters = [];
        let reloadBookInfo = async () => {};
        let reloadChapterList = async () => {};
        const chaptersDownloaded = [];
        let pendingResumeTaskId = options.resumeRequest && options.resumeRequest.task && options.resumeRequest.task.id;
        let pendingResumeData = options.resumeRequest && options.resumeRequest.data;

        const issueBody = [
            `- Script: \`novelDownloader5 v${GM_info.script.version}\``,
            '- Loại: `Bug/Góp ý`',
            `- Trình duyệt: \`${getBrowserLabel()}\``,
            `- Tiện ích mở rộng: \`${GM_info.scriptHandler} v${GM_info.version}\``,
            '---',
            '<!-- Vấn đề của bạn -->',
        ];

        // ui
        const html = [
            '<div name="info">',
            `  Quy tắc hiện tại: <span name="rule"></span><span name="mode"></span><sup><a href="https://github.com/BaoBao666888/Novel-Downloader5/issues/new?body=${encodeURIComponent(issueBody.join('\u000a'))}" target="_blank">Phản hồi</a></sup><sup><button type="button" name="open-guide" class="nd-doc-link" data-nd-action="open-guide">HD</button></sup><sup><button type="button" name="open-supported-sites" class="nd-doc-link" data-nd-action="open-supported-sites">DS hỗ trợ</button></sup>`,
            '  <br>',
            '  Tên sách: <input type="text" name="title">',
            '  <br>',
            '  Tác giả: <input type="text" name="writer">',
            '  <br>',
            '  <label class="nd-intro-field">Tóm tắt: <textarea name="intro" rows="2"></textarea></label>',
            '  <br>',
            '  Bìa sách: <input type="text" name="cover">',
            '  <br>',
            `  <span class="nd-info-actions"><button type="button" name="refresh-info" data-nd-action="refresh-info" disabled>Lấy lại info</button><button type="button" name="refresh-chapters" data-nd-action="refresh-chapters" disabled>Lấy lại DS chương</button><button type="button" name="request-rule" data-nd-action="request-rule">${getRuleRequestButtonLabel()}</button></span>`,
            '</div>',

            '<div name="config">',
            '  Nhiều cài đặt hơn: <button type="button" name="toggle" aria-expanded="false">Hiển thị</button>',
            '</div>',
            '<div class="useless" name="config">',
            '  <label>Ngôn ngữ giao diện <select name="uiLanguage">',
            '    <option value="auto">Tự động</option>',
            '    <option value="vi">Tiếng Việt</option>',
            '    <option value="zh">中文</option>',
            '    <option value="en">English</option>',
            '  </select></label>',
            '  <br>',
            '  <label><input type="checkbox" name="includeIntro"> Kèm văn án trong TXT và ZIP</label>',
            '  <br>',
            '  Thời gian chờ giữa các chương (ms): <input type="number" name="delayBetweenChapters" min="0" placeholder="2000" style="width:60px;">',
            '  <br>',
            '  Luồng tải xuống: <input type="number" name="thread">',
            '  Số lần thử lại: <input type="number" name="retry">',
            '  <br>',
            '  Thời gian chờ - timeout: <input type="number" name="timeout">',
            '  Chuyển đổi chữ: <select name="language">',
            '    <option value="">Không chuyển đổi</option>',
            '    <option value="sc">Giản thể</option>',
            '    <option value="tc">Phồn thể</option>',
            '  </select>',
            '  <br>',
            '  <input type="checkbox" name="sort">Sắp xếp chương',
            '  <input type="checkbox" name="reference">Hiển thị URL nguồn',
            '  <br>',
            '  <input type="checkbox" name="format">Xử lý văn bản',
            '  <input type="checkbox" name="useCommon"><span title="Chỉ áp dụng cho các quy tắc chưa thiết lập các key tương ứng\nHỗ trợ key: elementRemove,chapterPrev,chapterNext">Sử dụng quy tắc chung</span>',
            '  <br>',
            '  <input type="checkbox" name="modeManual">Xác nhận thủ công mục lục hoặc chương',
            '  <br>',
            '  <input type="checkbox" name="templateRule">Sử dụng quy tắc mẫu',
            '  <input type="checkbox" name="volume">Phân chia chương theo quyển',
            '  <br>',
            '  <span title="{title} Đại diện cho tiêu đề ban đầu\n{order} đại diện cho chương\neg:#{order} {title}\n Để trống để không đổi tên nó">Đối với TEXT: Đổi tên tiêu đề chương</span> <input type="text" name="titleRename">',
            '  <br><span title="Lưu ý về Auto: Nếu chỉ có một đoạn văn bản giữa tất cả các dòng trống thì loại bỏ các dòng trống, nếu không thì giữ nguyên">Loại bỏ dòng trống</span>: <select name="removeEmptyLine">',
            '    <option value="auto">Auto</option>',
            '    <option value="remove">Loại bỏ tất cả dòng trống</option>',
            '    <option value="keep">Giữ tất cả dòng trống</option>',
            '  </select>',
            '  <br>',
            '  Tải xuống liên tục thất bại<input type="number" name="failedCount" min="0" title="0 để tắt"> lần, tạm dừng <input type="number" name="failedWait" min="0" title="0 để tiếp tục thủ công"> giây sau đó tiếp tục tải xuống',
            '  <br>',
            '  Quy tắc tùy chỉnh: <button type="button" name="open-rule-editor" data-nd-action="open-rule-editor">Quản lý rule</button>',
            '  <span name="customize-summary" class="nd-customize-summary">Chưa có rule tùy chỉnh</span>',
            '  <input type="hidden" name="customize">',
            '</div>',

            '<div name="config">',
            '  <input type="checkbox" name="vip" confirm="Cần phải mua các chương VIP trước khi tải xuống\nNếu tính năng mua tự động được bật, tôi sẽ không chịu trách nhiệm về những tổn thất do tập lệnh này gây ra"><span>Tải xuống chương VIP</span>',
            '  <br>',
            '  <input type="checkbox" name="addChapterPrev"><span title="Dùng cho các trang web chia một chương thành nhiều trang\nTập lệnh sẽ lọc các chương đã tải xuống theo URL\nĐối với 1 số web, nó có thể khiến lặp lại việc tải xuống\nSẽ dẫn tới【Phạm vi tải xuống】、【Tải xuống hàng loạt】không hợp lệ">Tự động tăng thêm trước chương</span>',
            '  <input type="checkbox" name="addChapterNext"><span title="Dùng cho các trang web chia một chương thành nhiều trang\nTập lệnh sẽ lọc các chương đã tải xuống theo URL\nĐối với 1 số web, nó có thể khiến lặp lại việc tải xuống\nSẽ dẫn tới【Phạm vi tải xuống】、【Tải xuống hàng loạt】không hợp lệ">Tự động tăng thêm sau chương</span>',
            '</div>',

            '<div name="limit" title="Ưu tiên: Tải xuống hàng loạt>Phạm vi tải xuống>Tất cả các chương">',
            '  <button type="button" name="open-chapter-picker">Chọn chương tải</button>',
            '  <span name="range-summary" class="nd-range-summary">Tất cả chương</span>',
            '  <input name="range" type="hidden">',
            '  <br>',
            '  Tải xuống hàng loạt: <textarea name="batch" placeholder="Tất cả các địa chỉ URL sẽ được tải xuống" style="line-height:1;resize:both;"></textarea>',
            '</div>',

            '<div name="progress">',
            '  <span title="Tiến trình hoàn thành chương\nKhi góc phải bên dưới biểu hiện【Tải xuống đã hoàn tất】, nếu thanh tiến trình chưa chạy xong, bạn có thể thử nhấp lại và tập lệnh sẽ thử lại chương bị lỗi trước đó\n（Chỉ hợp lệ đối với các lỗi do sự cố mạng, nếu tập lệnh có vấn đề, vui lòng đưa ra phản hồi hoặc tự mình giải quyết）">Tiến độ</span>: ',
            '  <span name="progress-text">0 / 0</span>',
            '  <progress max="0" value="0"></progress>',
            '</div>',

            '<div name="buttons">',
            '  <span class="nd-download-actions">',
            '    <input type="button" name="download" format="text" value="Tải xuống - TXT">',
            '    <input type="button" name="download" format="zip" value="Tải xuống - ZIP">',
            '    <input type="button" name="download" format="epub" value="Tải xuống - EPUB">',
            '  </span>',
            '  <br>',
            '  <input type="button" name="toggle-opacity" value="Trong suốt">',
            '  <input type="button" name="toggle-console" value="Tắt console">',
            '  <input type="button" name="show-console" value="Mở console">',
            '  <input type="button" name="exit" value="Thoát">',
            '  <input type="button" name="force-save" value="Buộc lưu" raw-disabled="disabled">',
            '  <br>',
            '  <button type="button" name="choose-download-dir" style="border:2px solid #2ecc71;padding:4px 8px;border-radius:4px;margin-right:6px;">Chọn thư mục lưu</button>',
            '  <input type="text" name="downloadDirDisplay" readonly placeholder="Thư mục lưu hiện tại (mặc định trình duyệt)" style="min-width:260px;"/>',
            '  <label style="margin-left:6px;"><input type="checkbox" name="rememberDownloadDir"> Ghi nhớ (Link này)</label>',
            '</div>',
        ].join('');
        const container = $('<div class="novel-downloader-v3"></div>').html(html);
        localizeTemplate(container[0]);
        uiRoot.appendChild(container[0]);
        const toggleAdvancedConfig = (expanded) => {
            const advancedConfig = container.find('.useless[name="config"]');
            const isExpanded = typeof expanded === 'boolean' ? expanded : !advancedConfig.hasClass('is-visible');
            advancedConfig.toggleClass('is-visible', isExpanded).attr('aria-hidden', isExpanded ? 'false' : 'true');
            container.find('[name="config"] button[name="toggle"]')
                .text(ndText(isExpanded ? 'Ẩn' : 'Hiển thị'))
                .attr('aria-expanded', isExpanded ? 'true' : 'false');
        };
        toggleAdvancedConfig(false);
        container[0].addEventListener('click', async (event) => {
            const actionButton = event.target && event.target.closest ? event.target.closest('[data-nd-action]') : null;
            if (actionButton && container[0].contains(actionButton)) {
                event.preventDefault();
                event.stopPropagation();
                if (actionButton.dataset.ndAction === 'open-guide') openNovelDownloaderGuide();
                if (actionButton.dataset.ndAction === 'open-supported-sites') openNovelDownloaderSupportedSites();
                if (actionButton.dataset.ndAction === 'open-rule-editor') openNovelDownloaderRuleEditor({ container });
                if (actionButton.dataset.ndAction === 'refresh-info') await reloadBookInfo(actionButton);
                if (actionButton.dataset.ndAction === 'refresh-chapters') await reloadChapterList(actionButton);
                if (actionButton.dataset.ndAction === 'request-rule') openNovelDownloaderRuleRequest({ chapters, vipChapters });
                return;
            }
            const button = event.target && event.target.closest ? event.target.closest('button[name="toggle"]') : null;
            if (!button || !container[0].contains(button)) return;
            event.preventDefault();
            event.stopPropagation();
            toggleAdvancedConfig();
        });
        const syncConsoleButtons = () => {
            const consoleApi = window.NDConsole;
            const toggleButton = container.find('[name="toggle-console"]');
            const showButton = container.find('[name="show-console"]');
            if (!consoleApi) {
                toggleButton.val(ndText('Console lỗi')).attr('disabled', 'disabled');
                showButton.attr('disabled', 'disabled');
                return;
            }
            toggleButton.val(ndText(consoleApi.isEnabled() ? 'Tắt console' : 'Bật console'));
            toggleButton.attr('disabled', null);
            showButton.attr('disabled', null);
        };
        const updateMainProgress = (completed = 0, total = 0) => {
            const safeCompleted = Math.max(0, Number(completed) || 0);
            const safeTotal = Math.max(0, Number(total) || 0);
            container.find('[name="progress"]>progress').val(Math.min(safeCompleted, safeTotal || safeCompleted)).attr('max', safeTotal || 1);
            container.find('[name="progress"]>[name="progress-text"]').text(`${safeCompleted} / ${safeTotal}`);
        };
        const parseChapterRange = (value, total) => {
            const source = String(value || '').trim();
            const chapterTotal = Math.max(0, Number(total) || 0);
            if (!source) {
                return {
                    indexes: Array.from({ length: chapterTotal }, (_, index) => index),
                    invalid: [],
                    isAll: true
                };
            }

            const indexes = [];
            const seen = new Set();
            const invalid = [];
            const addNumber = (chapterNumber, segment) => {
                const index = Number(chapterNumber) - 1;
                if (!Number.isInteger(index) || index < 0 || index >= chapterTotal) {
                    if (!invalid.includes(segment)) invalid.push(segment);
                    return;
                }
                if (!seen.has(index)) {
                    seen.add(index);
                    indexes.push(index);
                }
            };

            source.split(',').map((item) => item.trim()).filter(Boolean).forEach((segment) => {
                const rangeMatch = segment.match(/^(\d+)?-(\d+)?$/);
                if (rangeMatch) {
                    const rawStart = rangeMatch[1] ? Number(rangeMatch[1]) : 1;
                    const rawEnd = rangeMatch[2] ? Number(rangeMatch[2]) : chapterTotal;
                    if (!rawStart || !rawEnd || !chapterTotal) {
                        invalid.push(segment);
                        return;
                    }
                    if (rawStart < 1 || rawStart > chapterTotal || rawEnd < 1 || rawEnd > chapterTotal) {
                        invalid.push(segment);
                    }
                    const start = Math.min(chapterTotal, Math.max(1, rawStart));
                    const end = Math.min(chapterTotal, Math.max(1, rawEnd));
                    const step = start <= end ? 1 : -1;
                    for (let chapterNumber = start; step > 0 ? chapterNumber <= end : chapterNumber >= end; chapterNumber += step) {
                        addNumber(chapterNumber, segment);
                    }
                    return;
                }
                if (/^\d+$/.test(segment)) {
                    addNumber(Number(segment), segment);
                    return;
                }
                invalid.push(segment);
            });

            return { indexes, invalid, isAll: false };
        };
        const chapterIsVip = (chapter) => Boolean(chapter && (chapter.vip || vipChapters.includes(chapter.url)));
        const loadChapterPreview = async (chapter) => {
            const previewChapter = Object.assign({}, chapter || {});
            const baseRule = Storage.rule;
            const activeRule = chapterIsVip(previewChapter)
                ? Object.assign({}, baseRule, baseRule.vip || {})
                : baseRule;

            if (typeof activeRule.deal === 'function') {
                const result = await activeRule.deal(previewChapter);
                if (typeof result === 'string' && result.trim()) {
                    return { title: previewChapter.title || '', content: result, rule: activeRule };
                }
                if (result && result.content) {
                    return {
                        title: result.title || previewChapter.title || '',
                        content: result.content,
                        rule: activeRule,
                    };
                }
                throw new Error(result && result.error || 'Hàm deal không trả về nội dung');
            }

            const responseText = await Rule.helpers.requestText(previewChapter.url, { cache: false });
            const doc = Rule.helpers.parseHtml(responseText);
            const res = { response: doc, responseText, status: 200 };
            const request = { raw: previewChapter };
            if (activeRule.contentCheck && !await getFromRule(activeRule.contentCheck,
                Object.assign((selector) => $(selector, doc).length > 0, { document: doc }), [res, request], false)) {
                throw new Error('Trang tải về không có nội dung chương hợp lệ');
            }
            let title = await getFromRule(activeRule.chapterTitle, { attr: 'text', document: doc }, [res, request], '');
            title = title || previewChapter.title || $('title', doc).eq(0).text();
            let content = previewChapter.content || await getFromRule(activeRule.content,
                Object.assign((selector) => extractChapterContent(selector, doc), { document: doc }), [res, request], '');
            if (Array.isArray(content)) content = content.join('\n');
            if (!String(content || '').trim()) throw new Error('Không tìm thấy nội dung chương');
            return { title, content, rule: activeRule };
        };
        const initializeChapterPicker = () => {
            const root = getNovelDownloaderUIRoot(true) || document.body;
            root.querySelectorAll('.nd-chapter-picker-modal,.nd-chapter-preview-modal').forEach((node) => node.remove());

            const picker = document.createElement('div');
            picker.className = 'nd-chapter-picker-modal';
            picker.innerHTML = [
                '<section class="nd-chapter-picker-window" role="dialog" aria-modal="true" aria-label="Chọn chương tải">',
                '  <header><strong>Chọn chương tải</strong><button type="button" data-action="close-picker" aria-label="Đóng">×</button></header>',
                '  <div class="nd-chapter-picker-controls">',
                '    <label for="ndChapterRangeInput">Phạm vi tải xuống</label>',
                '    <input id="ndChapterRangeInput" type="text" placeholder="Ví dụ: 1-25, 35, 50">',
                '    <div class="nd-chapter-range-status" data-tone="info"></div>',
                '  </div>',
                '  <div class="nd-chapter-legend"><span class="is-normal">Chương thường</span><span class="is-vip">Chương VIP</span></div>',
                '  <div class="nd-chapter-card-list"></div>',
                '  <footer><button type="button" data-action="preview-chapter" hidden>Lấy thử chap</button><button type="button" data-action="apply-picker">Xong</button></footer>',
                '</section>'
            ].join('');

            const preview = document.createElement('div');
            preview.className = 'nd-chapter-preview-modal';
            preview.innerHTML = [
                '<section class="nd-chapter-preview-window" role="dialog" aria-modal="true" aria-label="Nội dung chương xem thử">',
                '  <header><strong data-role="preview-title">Lấy thử chap</strong><button type="button" data-action="close-preview" aria-label="Đóng">×</button></header>',
                '  <div class="nd-chapter-preview-state" data-role="preview-state">Đang tải...</div>',
                '  <pre data-role="preview-content"></pre>',
                '  <footer><button type="button" data-action="copy-chapter" disabled>Copy chương</button></footer>',
                '</section>'
            ].join('');
            localizeTemplate(picker);
            root.appendChild(picker);
            localizeTemplate(preview);
            root.appendChild(preview);

            const rangeInput = picker.querySelector('#ndChapterRangeInput');
            const status = picker.querySelector('.nd-chapter-range-status');
            const list = picker.querySelector('.nd-chapter-card-list');
            const previewButton = picker.querySelector('[data-action="preview-chapter"]');
            const copyChapterButton = preview.querySelector('[data-action="copy-chapter"]');
            const hiddenRange = container.find('[name="limit"]>[name="range"]');
            let previewIndex = -1;
            let previewCopyValue = '';

            const fragment = document.createDocumentFragment();
            chapters.forEach((chapter, index) => {
                const card = document.createElement('button');
                card.type = 'button';
                card.className = `nd-chapter-card ${chapterIsVip(chapter) ? 'is-vip' : 'is-normal'}`;
                card.dataset.index = String(index);
                const number = document.createElement('span');
                number.className = 'nd-chapter-number';
                number.textContent = String(index + 1);
                const title = document.createElement('span');
                title.className = 'nd-chapter-title';
                title.textContent = String(chapter && chapter.title || chapter && chapter.url || ndText('Chương {0}', index + 1));
                card.append(number, title);
                fragment.appendChild(card);
            });
            list.appendChild(fragment);

            const updateSelection = () => {
                const value = rangeInput.value;
                hiddenRange.val(value);
                const parsed = parseChapterRange(value, chapters.length);
                const selected = new Set(parsed.indexes);
                const selectedVipCount = parsed.indexes.filter((index) => chapterIsVip(chapters[index])).length;
                const vipNotice = selectedVipCount && !container.find('[name="config"] [name="vip"]').prop('checked')
                    ? ' ' + ndText('Có {0} chương VIP sẽ được bỏ qua vì chưa bật “Tải xuống chương VIP”.', selectedVipCount)
                    : '';
                list.querySelectorAll('.nd-chapter-card').forEach((card) => {
                    card.classList.toggle('is-in-range', selected.has(Number(card.dataset.index)));
                });

                const count = `${parsed.indexes.length}/${chapters.length}`;
                if (parsed.isAll) {
                    status.dataset.tone = vipNotice ? 'warning' : 'info';
                    status.textContent = ndText('Đang chọn tất cả {0} chương.', chapters.length) + vipNotice;
                    container.find('[name="range-summary"]').text(ndText('Tất cả {0} chương', chapters.length));
                } else if (!parsed.indexes.length) {
                    status.dataset.tone = 'error';
                    status.textContent = parsed.invalid.length
                        ? ndText('Không có chương hợp lệ. Kiểm tra: {0}.', parsed.invalid.join(', '))
                        : ndText('Không có chương nào được chọn.');
                    container.find('[name="range-summary"]').text(ndText('Phạm vi không hợp lệ'));
                } else if (parsed.invalid.length) {
                    status.dataset.tone = 'warning';
                    status.textContent = ndText('Đã chọn {0} chương, bỏ qua hoặc giới hạn lại {1}.', count, parsed.invalid.join(', ')) + vipNotice;
                    container.find('[name="range-summary"]').text(ndText('{0} chương (có cảnh báo)', count));
                } else if (vipNotice) {
                    status.dataset.tone = 'warning';
                    status.textContent = ndText('Đã chọn {0} chương.', count) + vipNotice;
                    container.find('[name="range-summary"]').text(ndText('{0} chương', count));
                } else {
                    status.dataset.tone = 'success';
                    status.textContent = ndText('Đã chọn {0} chương.', count);
                    container.find('[name="range-summary"]').text(ndText('{0} chương', count));
                }
            };

            const closePicker = () => picker.classList.remove('is-visible');
            const closePreview = () => preview.classList.remove('is-visible');
            const copyTextToClipboard = async (value) => {
                if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                    try {
                        await navigator.clipboard.writeText(value);
                        return;
                    } catch (error) {
                        console.warn('[ND] Clipboard API không khả dụng, chuyển sang cách copy dự phòng:', error);
                    }
                }
                const textarea = document.createElement('textarea');
                textarea.value = value;
                textarea.style.position = 'fixed';
                textarea.style.left = '-9999px';
                textarea.style.top = '0';
                document.body.appendChild(textarea);
                textarea.focus();
                textarea.select();
                const copied = document.execCommand('copy');
                textarea.remove();
                if (!copied) throw new Error('Trình duyệt từ chối quyền copy');
            };
            const openChapterPreview = async (index) => {
                const chapter = chapters[index];
                if (!chapter) return;
                const previewTitle = preview.querySelector('[data-role="preview-title"]');
                const previewState = preview.querySelector('[data-role="preview-state"]');
                const previewContent = preview.querySelector('[data-role="preview-content"]');
                preview.classList.add('is-visible');
                previewTitle.textContent = `${index + 1}. ${chapter.title || ndText('Chương xem thử')}`;
                previewState.dataset.tone = 'loading';
                previewState.textContent = ndText('Đang lấy nội dung chương...');
                previewContent.textContent = '';
                previewCopyValue = '';
                copyChapterButton.disabled = true;
                copyChapterButton.textContent = ndText('Copy chương');
                try {
                    const result = await loadChapterPreview(chapter);
                    const chapterTitle = String(result.title || chapter.title || ndText('Chương xem thử')).replace(/\s+/g, ' ').trim();
                    const chapterContent = await processChapterContentForOutput(
                        result.content,
                        result.rule || Storage.rule,
                        'text'
                    );
                    previewTitle.textContent = `${index + 1}. ${chapterTitle}`;
                    previewState.dataset.tone = 'success';
                    previewState.textContent = ndText('Đã lấy và xử lý nội dung như file xuất.');
                    previewContent.textContent = chapterContent;
                    previewCopyValue = `${chapterTitle}\n${chapterContent}`;
                    copyChapterButton.disabled = false;
                } catch (error) {
                    previewState.dataset.tone = 'error';
                    previewState.textContent = ndText('Không lấy được chương: {0}', error && error.message ? error.message : error);
                }
            };
            picker.addEventListener('click', async (event) => {
                if (event.target === picker || event.target.closest('[data-action="close-picker"]')) {
                    closePicker();
                    return;
                }
                const card = event.target.closest('.nd-chapter-card');
                if (card) {
                    previewIndex = Number(card.dataset.index);
                    list.querySelectorAll('.nd-chapter-card.is-preview-selected').forEach((node) => node.classList.remove('is-preview-selected'));
                    card.classList.add('is-preview-selected');
                    previewButton.hidden = false;
                    previewButton.textContent = ndText('Lấy thử chap {0}', previewIndex + 1);
                    if (event.detail >= 2) await openChapterPreview(previewIndex);
                    return;
                }
                if (event.target.closest('[data-action="apply-picker"]')) {
                    closePicker();
                    return;
                }
                if (event.target.closest('[data-action="preview-chapter"]') && previewIndex >= 0) {
                    await openChapterPreview(previewIndex);
                }
            });
            preview.addEventListener('click', async (event) => {
                if (event.target === preview || event.target.closest('[data-action="close-preview"]')) {
                    closePreview();
                    return;
                }
                if (event.target.closest('[data-action="copy-chapter"]') && previewCopyValue) {
                    try {
                        await copyTextToClipboard(previewCopyValue);
                        copyChapterButton.textContent = ndText('Đã copy');
                        window.setTimeout(() => {
                            copyChapterButton.textContent = ndText('Copy chương');
                        }, 1200);
                    } catch (error) {
                        preview.querySelector('[data-role="preview-state"]').dataset.tone = 'error';
                        preview.querySelector('[data-role="preview-state"]').textContent = ndText('Không copy được: {0}', error && error.message ? error.message : error);
                    }
                }
            });
            picker.addEventListener('nd-language-change', updateSelection);
            rangeInput.addEventListener('input', updateSelection);
            container.find('[name="config"] [name="vip"]').off('change.ndChapterPicker').on('change.ndChapterPicker', updateSelection);
            container.find('[name="open-chapter-picker"]').off('click.ndChapterPicker').on('click.ndChapterPicker', () => {
                rangeInput.value = String(hiddenRange.val() || '');
                updateSelection();
                picker.classList.add('is-visible');
                window.setTimeout(() => rangeInput.focus(), 0);
            });
            updateSelection();
        };
        const removeConsoleStateListener = window.NDConsole && typeof window.NDConsole.onStateChange === 'function'
            ? window.NDConsole.onStateChange(syncConsoleButtons)
            : null;
        if (window.NDConsole && typeof window.NDConsole.setUiActive === 'function') {
            window.NDConsole.setUiActive(true);
        }
        updateNovelDownloaderLauncherVisibility();
        window.setTimeout(maybeShowNovelDownloaderVersionNotice, 0);
        container.find('input,select,textarea').not('[name="uiLanguage"]').attr('disabled', 'disabled');
        container.find('[name="config"]').find('input,select,textarea').on('change', function (e) {
            const { name } = e.target;
            let value = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' ? (e.target.value || this.placeholder) * 1 : (e.target.value || e.target.placeholder);
            if (e.target.type === 'checkbox' && value && e.target.getAttribute('confirm')) {
                value = window.confirm(e.target.getAttribute('confirm'));
                e.target.checked = value;
            }
            Config[name] = value;
            GM_setValue('config', Config);
            if (name === 'uiLanguage') {
                uiLanguage = resolveUiLanguage(value);
                uiRoot.querySelectorAll('[data-nd-localized]').forEach((panel) => {
                    panel.dispatchEvent(new Event('nd-language-change'));
                });
                toggleAdvancedConfig(true);
                if (chapters) syncConsoleButtons();
                syncCustomRuleEditorUi(container);
                updateDownloadDirUI();
                container.find('[name="mode"]').text(ndText(Storage.mode === 1 ? 'Chế độ mục lục' : 'Chế độ chương'));
            }
            if (['retry', 'thread', 'timeout'].includes(name)) {
                xhr.storage.config.set(name, value);
            }
        }).each(function (i, e) {
            if (Config[e.name] === undefined) return;
            if (e.type === 'checkbox') {
                e.checked = Config[e.name];
            } else if (e.type === 'radio') {
                e.checked = (Config[e.name] === this.value);
            } else {
                e.value = Config[e.name];
            }
        });
        syncCustomRuleEditorUi(container);

        // === Chọn thư mục lưu (File System Access + IDB lưu handle) ===
        Storage.downloadDirHandle = Storage.downloadDirHandle || null;
        const downloadDirStorageKey = fileSave.getDirHandleStorageKey();

        function updateDownloadDirUI() {
            const display = Storage.downloadDirHandle ? (Storage.downloadDirHandle.name || '...') : ndText('Mặc định trình duyệt');
            container.find('[name="downloadDirDisplay"]').val(display);

            const rememberLabel = container.find('label:has([name="rememberDownloadDir"])');
            if (Storage.downloadDirHandle) {
                rememberLabel.show(); // Hiện nếu đã chọn thư mục
            } else {
                rememberLabel.hide(); // Ẩn nếu là mặc định
            }
        }

        (async function tryRestoreSavedDir() {
            try {
                const saved = await fileSave.restoreDirHandle({
                    keySuffix: downloadDirStorageKey,
                    remember: Config.rememberDownloadDir
                });
                if (saved) Storage.downloadDirHandle = saved;
            } catch (e) {
                console.warn('tryRestoreSavedDir error', e);
            } finally {
                updateDownloadDirUI();
            }
        })();

        // Bắt event cho nút Chọn thư mục
        container.find('[name="buttons"]').find('[name="choose-download-dir"]').on('click', async () => {
            try {
                const result = await fileSave.chooseDirectory({
                    keySuffix: downloadDirStorageKey,
                    remember: container.find('[name="rememberDownloadDir"]').prop('checked')
                });
                if (!result.ok) {
                    alert(ndText(result.message));
                    return;
                }
                Storage.downloadDirHandle = result.handle;
                updateDownloadDirUI();
                ndShowToast(ndText(result.message), result.toastType, result.toastDuration);
            } catch (e) {
                if (e && e.name === 'AbortError') {
                    console.log('User cancelled directory picker');
                    ndShowToast(ndText('Đã hủy chọn thư mục.'), 'info', 1800);
                } else {
                    console.warn('Chọn thư mục bị huỷ hoặc lỗi', e);
                    ndShowToast(ndText('Lỗi khi chọn thư mục:') + ' ' + (e && e.message ? e.message : e), 'error', 5000);
                }
            }
        });

        // Khi thay đổi checkbox Ghi nhớ
        container.find('[name="rememberDownloadDir"]').on('change', async function () {
            const isChecked = this.checked;
            const storageKey = downloadDirStorageKey; // Khóa lưu theo link hiện tại

            Config.rememberDownloadDir = isChecked;
            GM_setValue('config', Config);
            ndShowToast(isChecked ? ndText('Đã bật "Ghi nhớ thư mục".') : ndText('Đã tắt "Ghi nhớ thư mục".'), 'info', 2500);

            if (isChecked) {
                if (Storage.downloadDirHandle && storageKey) {
                    try {
                        await fileSave.saveDirHandle(Storage.downloadDirHandle, storageKey);
                    } catch (error) {
                        console.warn('saveDirHandle lỗi:', error);
                        ndShowToast(ndText('Không thể lưu ghi nhớ thư mục.'), 'warning', 3000);
                    }
                }
            } else if (storageKey) {
                try {
                    await fileSave.clearSavedDirHandle(storageKey);
                } catch (error) {
                    console.warn('clearSavedDirHandle lỗi:', error);
                }
            }
        });
        // set initial ui
        updateDownloadDirUI();

        container.find('[name="buttons"]').find('[name="download"]').on('click', async (e) => {
            const format = $(e.target).attr('format');
            const rangeValue = String(container.find('[name="limit"]>[name="range"]').val() || '').trim();
            const batchValue = String(container.find('[name="limit"]>[name="batch"]').val() || '').trim();
            if (!batchValue && rangeValue) {
                const parsedRange = parseChapterRange(rangeValue, chapters.length);
                const downloadableCount = parsedRange.indexes
                    .map((index) => chapters[index])
                    .filter((chapter) => chapter && (Config.vip || !chapterIsVip(chapter)))
                    .length;
                if (!downloadableCount) {
                    ndShowToast(ndText('Phạm vi chưa có chương có thể tải. Kiểm tra phạm vi hoặc bật tải chương VIP.'), 'error', 4500);
                    container.find('[name="open-chapter-picker"]').trigger('click');
                    return;
                }
            }
            const epubVersion = format === 'epub' ? await chooseNovelDownloaderEpubVersion() : null;
            if (format === 'epub' && !epubVersion) return;
            container.find('[name="progress"]').show();
            //xhr.showDialog();
            container.find('[name="buttons"]').find('[name="download"]').attr('disabled', 'disabled');
            if (!Storage.audio) {
                // 来自 E-Hentai-Downloader
                Storage.audio = new window.Audio('data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU3LjcxLjEwMAAAAAAAAAAAAAAA/+M4wAAAAAAAAAAAAEluZm8AAAAPAAAAEAAABVgANTU1NTU1Q0NDQ0NDUFBQUFBQXl5eXl5ea2tra2tra3l5eXl5eYaGhoaGhpSUlJSUlKGhoaGhoaGvr6+vr6+8vLy8vLzKysrKysrX19fX19fX5eXl5eXl8vLy8vLy////////AAAAAExhdmM1Ny44OQAAAAAAAAAAAAAAACQCgAAAAAAAAAVY82AhbwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+MYxAALACwAAP/AADwQKVE9YWDGPkQWpT66yk4+zIiYPoTUaT3tnU487uNhOvEmQDaCm1Yz1c6DPjbs6zdZVBk0pdGpMzxF/+MYxA8L0DU0AP+0ANkwmYaAMkOKDDjmYoMtwNMyDxMzDHE/MEsLow9AtDnBlQgDhTx+Eye0GgMHoCyDC8gUswJcMVMABBGj/+MYxBoK4DVpQP8iAtVmDk7LPgi8wvDzI4/MWAwK1T7rxOQwtsItMMQBazAowc4wZMC5MF4AeQAGDpruNuMEzyfjLBJhACU+/+MYxCkJ4DVcAP8MAO9J9THVg6oxRMGNMIqCCTAEwzwwBkINOPAs/iwjgBnMepYyId0PhWo+80PXMVsBFzD/AiwwfcKGMEJB/+MYxDwKKDVkAP8eAF8wMwIxMlpU/OaDPLpNKkEw4dRoBh6qP2FC8jCJQFcweQIPMHOBtTBoAVcwOoCNMYDI0u0Dd8ANTIsy/+MYxE4KUDVsAP8eAFBVpgVVPjdGeTEWQr0wdcDtMCeBgDBkgRgwFYB7Pv/zqx0yQQMCCgKNgonHKj6RRVkxM0GwML0AhDAN/+MYxF8KCDVwAP8MAIHZMDDA3DArAQo3K+TF5WOBDQw0lgcKQUJxhT5sxRcwQQI+EIPWMA7AVBoTABgTgzfBN+ajn3c0lZMe/+MYxHEJyDV0AP7MAA4eEwsqP/PDmzC/gNcwXUGaMBVBIwMEsmB6gaxhVuGkpoqMZMQjooTBwM0+S8FTMC0BcjBTgPwwOQDm/+MYxIQKKDV4AP8WADAzAKQwI4CGPhWOEwCFAiBAYQnQMT+uwXUeGzjBWQVkwTcENMBzA2zAGgFEJfSPkPSZzPXgqFy2h0xB/+MYxJYJCDV8AP7WAE0+7kK7MQrATDAvQRIwOADKMBuA9TAYQNM3AiOSPjGxowgHMKFGcBNMQU1FMy45OS41VVU/31eYM4sK/+MYxKwJaDV8AP7SAI4y1Yq0MmOIADGwBZwwlgIJMztCM0qU5TQPG/MSkn8yEROzCdAxECVMQU1FMy45OS41VTe7Ohk+Pqcx/+MYxMEJMDWAAP6MADVLDFUx+4J6Mq7NsjN2zXo8V5fjVJCXNOhwM0vTCDAxFpMYYQU+RlVMQU1FMy45OS41VVVVVVVVVVVV/+MYxNcJADWAAP7EAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxOsJwDWEAP7SAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxPMLoDV8AP+eAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxPQL0DVcAP+0AFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV');
                Storage.audio.loop = true;
            }
            $(window).off('blur').off('focus').on({
                blur: () => Storage.audio.play(),
                focus: () => Storage.audio.pause(),
            });
            Storage.title = document.title;

            let selectedForDownload = chapters.slice();
            Storage.rule.vip = { ...Storage.rule, ...Storage.rule.vip || {} };

            // 限制下载范围
            if (container.find('[name="limit"]>[name="range"]').val()) {
                const parsedRange = parseChapterRange(container.find('[name="limit"]>[name="range"]').val(), chapters.length);
                selectedForDownload = parsedRange.indexes.map((index) => chapters[index]).filter(Boolean);
            }
            Storage.book.chapters = Config.vip
                ? selectedForDownload
                : selectedForDownload.filter((chapter) => !chapterIsVip(chapter));
            if (container.find('[name="limit"]>[name="batch"]').val()) {
                Storage.book.chapters = container.find('[name="limit"]>[name="batch"]').val().split('\n').filter((i) => i)
                    .map((i) => {
                        const url = new URL(i, window.location.href).href;
                        return chaptersDownloaded.find((i) => i.url === url)
                            || (chapters[0]?.contentVariant && chapters.find(i => i.url === url))
                            || { url };
                    });
            }
            chaptersArr = Storage.book.chapters.map((i) => i.url);

            const activeResumeTaskId = pendingResumeTaskId && pendingResumeData ? pendingResumeTaskId : null;
            if (activeResumeTaskId && typeof TaskManager.consumeResumeRequest === 'function') {
                await TaskManager.consumeResumeRequest(activeResumeTaskId);
                pendingResumeTaskId = null;
                pendingResumeData = null;
            }
            let downloadManagerTaskId = null;
            let downloadManagerCancelled = false;
            let resolveDownloadManagerWait = null;
            let downloadSessionHeartbeatTimer = null;
            let downloadSessionHeartbeatBusy = false;
            let downloadSessionStatus = 'queued';
            let downloadSessionTaskStatus = null;
            const downloadRuntimeSessionId = `nd-runtime-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
            const downloadSessionHeartbeatInterval = 5000;
            const downloadSessionHeartbeatTtl = 90000;
            const getDownloadRuntimeKey = taskId => `nd_manager_runtime_${taskId}`;
            const getDownloadManagerProgress = () => {
                const chapterList = Storage.book.chapters || [];
                const completed = chapterList.filter(chapter => Boolean(chapter.contentRaw || chapter.content)).length;
                const failed = chapterList.filter(chapter => chapter.contentRaw === '' && chapter.content === '').length;
                return {
                    completed,
                    total: chapterList.length,
                    failed
                };
            };
            const serializeChapterForResume = (chapter) => {
                const result = {
                    title: chapter && chapter.title || '',
                    url: chapter && chapter.url || '',
                    volume: chapter && chapter.volume || '',
                    vip: Boolean(chapter && (chapter.vip || vipChapters.includes(chapter.url))),
                    contentRaw: chapter && chapter.contentRaw || '',
                    content: chapter && chapter.content || ''
                };
                Object.keys(chapter || {}).forEach((key) => {
                    if (key === 'document' || key === 'filtered') return;
                    if (Object.prototype.hasOwnProperty.call(result, key)) return;
                    const value = chapter[key];
                    if (value === undefined || value === null || typeof value === 'function') return;
                    if (['string', 'number', 'boolean'].includes(typeof value)) {
                        result[key] = value;
                    }
                });
                return result;
            };
            const buildDownloadResumeData = () => ({
                version: 2,
                sourceUrl: window.location.href,
                format,
                book: {
                    title: Storage.book.title,
                    writer: Storage.book.writer,
                    intro: Storage.book.intro,
                    cover: Storage.book.cover
                },
                chapters: (Storage.book.chapters || []).map(serializeChapterForResume),
                vipChapters: vipChapters.slice(),
                selection: {
                    range: rangeValue,
                    batch: batchValue,
                    chapterUrls: (Storage.book.chapters || []).map((chapter) => chapter && chapter.url || '').filter(Boolean)
                },
                progress: getDownloadManagerProgress()
            });
            const persistDownloadResumeData = async () => {
                if (!downloadManagerTaskId || typeof TaskManager.saveResumeData !== 'function') return;
                try {
                    await TaskManager.saveResumeData(downloadManagerTaskId, buildDownloadResumeData());
                } catch (error) {
                    console.warn('[ND] Không thể lưu dữ liệu tiếp tục:', error);
                }
            };
            const syncDownloadManagerTask = async (status = 'downloading', patch = {}) => {
                if (!downloadManagerTaskId || typeof TaskManager.updateTask !== 'function') return;
                try {
                    await TaskManager.updateTask(downloadManagerTaskId, Object.assign({
                        status,
                        progress: getDownloadManagerProgress()
                    }, patch));
                } catch (error) {
                    console.warn('[ND] Không thể cập nhật download manager:', error);
                }
            };
            const getDownloadRuntimeState = async (taskId) => {
                if (!taskId) return null;
                const runtime = await GM_getValue(getDownloadRuntimeKey(taskId));
                if (!runtime || typeof runtime !== 'object') return null;
                const heartbeatTime = new Date(runtime.heartbeatAt || 0).getTime();
                if (!heartbeatTime || Date.now() - heartbeatTime > downloadSessionHeartbeatTtl) return null;
                return runtime;
            };
            const getLiveDownloadSessionTasks = async (options = {}) => {
                if (!TaskManager || typeof TaskManager.getState !== 'function') return [];
                const state = await TaskManager.getState();
                const statuses = options.statuses || ['downloading'];
                const tasks = (state.queue || []).filter(task => task && task.id !== options.excludeTaskId);
                const runtimePairs = await Promise.all(tasks.map(async task => ({
                    task,
                    runtime: await getDownloadRuntimeState(task.id)
                })));
                return runtimePairs
                    .filter(item => item.runtime && statuses.includes(item.runtime.status))
                    .map(item => Object.assign({}, item.task, { runtime: item.runtime }));
            };
            const touchDownloadSessionHeartbeat = async (status = downloadSessionStatus, meta = {}) => {
                downloadSessionStatus = status;
                while (downloadSessionHeartbeatBusy) {
                    await new Promise(resolve => setTimeout(resolve, 25));
                }
                if (!downloadManagerTaskId) return;
                downloadSessionHeartbeatBusy = true;
                try {
                    await GM_setValue(getDownloadRuntimeKey(downloadManagerTaskId), Object.assign({
                        taskId: downloadManagerTaskId,
                        sessionId: downloadRuntimeSessionId,
                        status,
                        heartbeatAt: new Date().toISOString(),
                        waitingForSlot: status === 'queued'
                    }, meta));
                    if (downloadSessionTaskStatus !== status && typeof TaskManager.updateTask === 'function') {
                        await TaskManager.updateTask(downloadManagerTaskId, {
                            status,
                            meta: Object.assign({
                                runtimeSessionId: downloadRuntimeSessionId,
                                waitingForSlot: status === 'queued'
                            }, meta)
                        });
                        downloadSessionTaskStatus = status;
                    }
                } finally {
                    downloadSessionHeartbeatBusy = false;
                }
            };
            const startDownloadSessionHeartbeat = async (status = 'queued', meta = {}) => {
                if (downloadSessionHeartbeatTimer) clearInterval(downloadSessionHeartbeatTimer);
                await touchDownloadSessionHeartbeat(status, meta);
                downloadSessionHeartbeatTimer = setInterval(() => {
                    touchDownloadSessionHeartbeat(downloadSessionStatus).catch(() => {});
                }, downloadSessionHeartbeatInterval);
            };
            const stopDownloadSessionHeartbeat = async () => {
                if (downloadSessionHeartbeatTimer) clearInterval(downloadSessionHeartbeatTimer);
                downloadSessionHeartbeatTimer = null;
                while (downloadSessionHeartbeatBusy) {
                    await new Promise(resolve => setTimeout(resolve, 25));
                }
                if (downloadManagerTaskId) await GM_setValue(getDownloadRuntimeKey(downloadManagerTaskId), null);
            };
            const waitForDownloadSessionTurn = async () => {
                while (!downloadManagerCancelled && downloadManagerTaskId) {
                    await touchDownloadSessionHeartbeat('queued', { queuedAt: new Date().toISOString() });
                    const state = await TaskManager.getState();
                    const currentTaskExists = (state.queue || []).some(task => task && task.id === downloadManagerTaskId);
                    if (!currentTaskExists) return false;

                    const runtimePairs = await Promise.all((state.queue || []).map(async task => ({
                        task,
                        runtime: task && await getDownloadRuntimeState(task.id)
                    })));
                    const activeTasks = runtimePairs.filter(item => (
                        item.task
                        && item.task.id !== downloadManagerTaskId
                        && item.runtime
                        && item.runtime.status === 'downloading'
                    ));
                    const waitingTasks = runtimePairs
                        .filter(item => item.task && item.runtime && item.runtime.status === 'queued' && item.runtime.waitingForSlot)
                        .map(item => item.task)
                        .sort((a, b) => {
                            const timeA = new Date(a.createdAt || 0).getTime();
                            const timeB = new Date(b.createdAt || 0).getTime();
                            return timeA - timeB || String(a.id).localeCompare(String(b.id));
                        });

                    if (!activeTasks.length && (!waitingTasks.length || waitingTasks[0].id === downloadManagerTaskId)) {
                        await touchDownloadSessionHeartbeat('downloading', {
                            waitingForSlot: false,
                            downloadStartedAt: new Date().toISOString()
                        });
                        await new Promise(resolve => setTimeout(resolve, 250));
                        const competingTasks = await getLiveDownloadSessionTasks({
                            excludeTaskId: downloadManagerTaskId,
                            statuses: ['downloading']
                        });
                        if (!competingTasks.length) return true;
                        await touchDownloadSessionHeartbeat('queued', { waitingForSlot: true });
                    }
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
                return false;
            };
            const recordDownloadManagerError = async (chapter, error, type = 'download') => {
                if (!downloadManagerTaskId || typeof TaskManager.recordError !== 'function') return;
                const stringifyError = (value) => {
                    if (!value) return '';
                    if (typeof value === 'string') return value;
                    if (value.message) return value.message;
                    if (value.status || value.statusText) {
                        const status = `${value.status || ''} ${value.statusText || ''}`.trim();
                        const detail = value.error && value.error !== value ? stringifyError(value.error) : '';
                        return [status, detail].filter(Boolean).join(' - ');
                    }
                    if (value.error && value.error !== value) return stringifyError(value.error);
                    try {
                        return JSON.stringify(value).slice(0, 500);
                    } catch (e) {
                        return String(value);
                    }
                };
                try {
                    await TaskManager.recordError(downloadManagerTaskId, {
                        title: chapter && chapter.title,
                        url: chapter && chapter.url,
                        type,
                        status: error && (error.status || error.statusText),
                        message: stringifyError(error)
                    });
                    await syncDownloadManagerTask('downloading');
                    await persistDownloadResumeData();
                } catch (managerError) {
                    console.warn('[ND] Không thể ghi lỗi vào download manager:', managerError);
                }
            };
            const finishDownloadManagerTask = async (status, patch = {}) => {
                if (!downloadManagerTaskId || typeof TaskManager.finishTask !== 'function') return;
                try {
                    await stopDownloadSessionHeartbeat();
                    await TaskManager.finishTask(downloadManagerTaskId, status, Object.assign({
                        progress: getDownloadManagerProgress()
                    }, patch));
                    downloadManagerTaskId = null;
                } catch (error) {
                    console.warn('[ND] Không thể hoàn tất download manager:', error);
                }
            };
            const archiveDownloadManagerTask = async (status, patch = {}) => {
                if (!downloadManagerTaskId || typeof TaskManager.archiveTask !== 'function') return;
                try {
                    await TaskManager.archiveTask(downloadManagerTaskId, status, Object.assign({
                        progress: getDownloadManagerProgress()
                    }, patch));
                } catch (error) {
                    console.warn('[ND] Không thể ghi lịch sử download manager:', error);
                }
            };
            try {
                if (activeResumeTaskId) {
                    downloadManagerTaskId = activeResumeTaskId;
                    await TaskManager.updateTask(downloadManagerTaskId, {
                        bookTitle: Storage.book.title || Storage.book.chapters[0]?.title || document.title,
                        domain: window.location.hostname,
                        sourceUrl: window.location.href,
                        format,
                        status: 'queued',
                        progress: getDownloadManagerProgress(),
                        meta: {
                            rule: Storage.rule && Storage.rule.name || '',
                            totalChapters: Storage.book.chapters.length
                        }
                    });
                } else {
                    const managerTask = await TaskManager.createTask({
                        bookTitle: Storage.book.title || Storage.book.chapters[0]?.title || document.title,
                        domain: window.location.hostname,
                        sourceUrl: window.location.href,
                        format,
                        status: 'queued',
                        progress: getDownloadManagerProgress(),
                        meta: {
                            rule: Storage.rule && Storage.rule.name || '',
                            totalChapters: Storage.book.chapters.length
                        }
                    });
                    downloadManagerTaskId = managerTask && managerTask.id;
                }
                if (downloadManagerTaskId) {
                    await startDownloadSessionHeartbeat('queued', {
                        waitingForSlot: true,
                        queuedAt: new Date().toISOString()
                    });
                }
                if (downloadManagerTaskId && typeof TaskManager.registerRuntimeActions === 'function') {
                    TaskManager.registerRuntimeActions(downloadManagerTaskId, {
                        cancel: async () => {
                            downloadManagerCancelled = true;
                            try { xhr.stop(); } catch (stopError) { console.warn('[ND] Không thể dừng xhr:', stopError); }
                            if (typeof resolveDownloadManagerWait === 'function') {
                                resolveDownloadManagerWait();
                                resolveDownloadManagerWait = null;
                            }
                            container.find('[name="buttons"]').find('[name="download"]').attr('disabled', null);
                            container.find('[name="buttons"]').find('[name="force-save"]').attr('disabled', 'disabled');
                            $(window).off('blur').off('focus');
                            if (Storage.audio) Storage.audio.pause();
                            if (Storage.title) document.title = Storage.title;
                            await finishDownloadManagerTask('cancelled');
                            ndShowToast(ndText('Đã hủy task tải xuống.'), 'info', 2500);
                        },
                        retry: async () => {
                            if (downloadManagerTaskId) {
                                ndShowToast(ndText('Đang có task tải xuống trong phiên này.'), 'warning', 2500);
                                return;
                            }
                            const button = container.find(`[name="download"][format="${format}"]`).get(0);
                            if (button && !button.disabled) {
                                button.click();
                            } else {
                                ndShowToast(ndText('Retry chỉ khả dụng khi nút tải đã sẵn sàng.'), 'warning', 2500);
                            }
                        }
                    });
                }
                await persistDownloadResumeData();

                const activeSessionTasks = await getLiveDownloadSessionTasks({
                    excludeTaskId: downloadManagerTaskId,
                    statuses: ['downloading']
                });
                let downloadInParallel = false;
                if (activeSessionTasks.length) {
                    const activeTitle = activeSessionTasks[0].bookTitle || activeSessionTasks[0].domain || 'một truyện khác';
                    const choice = await showCustomConfirm(
                        ndText('Đang tải "{0}" trong tab khác. Thêm vào hàng chờ để giảm nguy cơ bị giới hạn truy cập.', activeTitle),
                        ['Thêm vào hàng chờ', 'Tải song song'],
                        { buttonClasses: ['safe', 'primary'] }
                    );
                    downloadInParallel = choice === 'tải song song';
                }

                if (downloadInParallel) {
                    await touchDownloadSessionHeartbeat('downloading', {
                        waitingForSlot: false,
                        parallelDownload: true,
                        downloadStartedAt: new Date().toISOString()
                    });
                    ndShowToast(ndText('Đã chọn tải song song với task đang chạy.'), 'warning', 3500);
                } else {
                    if (activeSessionTasks.length) {
                        ndShowToast(ndText('Đã thêm truyện vào hàng chờ. Tab này sẽ tự tải khi tới lượt.'), 'info', 4500);
                    }
                    const acquiredTurn = await waitForDownloadSessionTurn();
                    if (!acquiredTurn) {
                        await stopDownloadSessionHeartbeat();
                        container.find('[name="buttons"]').find('[name="download"]').attr('disabled', null);
                        return;
                    }
                    if (activeSessionTasks.length) {
                        ndShowToast(ndText('Đã tới lượt, bắt đầu tải truyện.'), 'success', 3000);
                    }
                }
            } catch (error) {
                await stopDownloadSessionHeartbeat();
                console.warn('[ND] Không thể tạo task download manager:', error);
                if (downloadManagerTaskId) {
                    try {
                        await startDownloadSessionHeartbeat('downloading', {
                            waitingForSlot: false,
                            coordinationFallback: true
                        });
                    } catch (heartbeatError) {
                        console.warn('[ND] Không thể khởi động heartbeat dự phòng:', heartbeatError);
                    }
                }
            }
            const onComplete = async (force) => {
                const failedChapters = Storage.book.chapters.filter(c => !(c.contentRaw || c.content));
                if (failedChapters.length > 0 && !force) {
                    console.warn(`%cPhát hiện ${failedChapters.length} chương tải thất bại. Quá trình tạo file sẽ bị tạm dừng.`, "color: red; font-weight: bold;");
                    console.warn('Các chương lỗi:', failedChapters.map(c => c.url));
                    alert(ndText('Có {0} chương bị lỗi. Bấm tải lại để thử các chương lỗi hoặc chọn Buộc lưu để lưu các chương đã tải.', failedChapters.length));
                    await finishDownloadManagerTask('failed', {
                        errorSummary: `${failedChapters.length} chương tải thất bại`
                    });

                    // Kích hoạt lại các nút để người dùng có thể thao tác
                    container.find('[name="buttons"]').find('[name="download"]').attr('disabled', null);
                    container.find('[name="buttons"]').find('[name="force-save"]').attr('disabled', null);
                    return; // Dừng lại, không tạo file
                }
                // === KẾT THÚC CODE BỔ SUNG ===

                if (!force) {
                    container.find('[name="buttons"]').find('[name="force-save"]').attr('disabled', 'disabled').off('click');
                }

                let { chapters } = Storage.book;
                if (Config.sort && chapters.length) {
                    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'case' });
                    for (const chapter of chapters) chapter.sort = chapter.url;
                    // const dir = new URL('./', chapters[0].sort).href;
                    // if (chapters.every(i => new URL('./', i.sort).href === dir)) {
                    //   chapters.forEach(i => { i.sort = i.sort.substr(dir.length); });
                    // }
                    let ext = chapters[0].sort.split('.');
                    if (ext.length > 1) {
                        ext = `.${ext.slice(-1)}`;
                        const extReversed = ext.split('').reverse().join('');
                        if (chapters.every((i) => i.sort.split('').reverse().join('').indexOf(extReversed) === 0)) {
                            for (const chapter of chapters) chapter.sort = chapter.sort.substr(0, chapter.sort.length - ext.length);
                        }
                    }
                    chapters = chapters.sort((a, b) => collator.compare(a.sort, b.sort));
                }

                const volumes = [];
                for (let i = 0; i < chapters.length; i++) {
                    const chapter = chapters[i];

                    if (Config.volume) {
                        // if (i > 0 && chapters[i - 1].volume !== chapter.volume) {
                        //   const title = `【${chapters[i - 1].volume}】-分卷-结束`;
                        //   chapters.splice(i, 0, {
                        //     title,
                        //     contentRaw: title,
                        //     content: title,
                        //     volume: chapters[i - 1].volume
                        //   });
                        //   i++;
                        // }

                        if (chapter.volume && chapter.volume !== volumes.slice(-1)[0]) {
                            volumes.push(chapter.volume);
                            const title = `【${chapter.volume}】`;
                            chapters.splice(i, 0, {
                                title,
                                isVolumeHeading: true,
                                contentRaw: title,
                                content: title,
                                volume: chapter.volume,
                            });
                            i++;
                        }
                    }

                    const rule = vipChapters.includes(chapter.url) ? Storage.rule.vip : Storage.rule;
                    let content = chapter.contentRaw || chapter.content;
                    if (!content) continue;
                    content = await processChapterContentForOutput(content, rule, format);
                    chapter.content = content;

                    if (!chapter.title) continue;
                    chapter.title = chapter.title.replace(/\s+/g, ' ').trim();
                }
                //Thêm vào
                if (!force && Storage.rule.onComplete && typeof Storage.rule.onComplete === 'function') {
                    console.log("Gọi hàm onComplete của rule sau khi hoàn tất...");
                    try {
                        await Storage.rule.onComplete(Storage.book.chapters);
                    } catch (e) {
                        console.error("Lỗi khi thực thi onComplete của rule:", e);
                    }
                }

                //hết
                await downloadTo[format](chapters, { epubVersion });
                if (force) {
                    await archiveDownloadManagerTask('forced_saved', {
                        forcedSavedAt: new Date().toISOString(),
                        errorSummary: failedChapters.length ? `${failedChapters.length} chương chưa tải khi buộc lưu` : ''
                    });
                    await persistDownloadResumeData();
                } else {
                    await finishDownloadManagerTask(failedChapters.length > 0 ? 'completed_with_errors' : 'completed');
                }
                if (!force) {
                    container.find('[name="buttons"]').find('[name="download"]').attr('disabled', null);
                    $(window).off('blur').off('focus');
                    Storage.audio.pause();
                    document.title = Storage.title;
                }
            };
            container.find('[name="buttons"]').find('[name="force-save"]').attr('disabled', null).on('click', async () => {
                await onComplete(true);
                //Thêm vào
                if (Storage.rule.onComplete && typeof Storage.rule.onComplete === 'function') {
                    console.log("Gọi hàm onComplete của rule khi Force Save...");
                    try {
                        await Storage.rule.onComplete(Storage.book.chapters);
                    } catch (e) {
                        console.error("Lỗi khi thực thi onComplete của rule (Force Save):", e);
                    }
                }
                //hết
            });
            const onChapterFailed = async (res, request) => {
                let chapter = request.raw;
                if ('chapter' in chapter) chapter = chapter.chapter;
                const status = res && (res.status || res.statusText)
                    ? `${res.status || ''} ${res.statusText || ''}`.trim()
                    : 'unknown';
                const responseText = res && res.responseText ? String(res.responseText).slice(0, 200).replace(/\s+/g, ' ') : '';
                const message = res && (res.error && res.error.message || res.error || res.statusText || responseText) || '';
                console.error('[ND] Tải chương thất bại:', chapter.title || chapter.url || 'Không rõ chương', status, message);
                chapter.contentRaw = '';
                chapter.content = '';
                chapter.document = '';
                await recordDownloadManagerError(chapter, res, 'download');
            };
            let failedCount = 0;
            const onChapterFailedEvery = Config.failedCount ? async (res, request, type) => {
                if (type === 'abort' || failedCount < 0) return;
                failedCount = failedCount + 1;
                if (failedCount > Config.failedCount) {
                    failedCount = -1;
                    xhr.pause();
                    if (Config.failedWait > 0) {
                        await waitInMs(30 * 1000);
                        failedCount = 0;
                        xhr.resume();
                    } else {
                        failedCount = 0;
                    }
                }
            } : null;
            let overrideMimeType = `text/html; charset=${document.characterSet}`;
            if (Storage.rule.charset) overrideMimeType = `text/html; charset=${Storage.rule.charset}`;
            const checkRelativeChapter = async (res, request, next) => {
                const chapter = request.raw;
                const rule = vipChapters.includes(chapter.url) ? Storage.rule.vip : Storage.rule;

                let ruleChapterRelative;
                if (next) {
                    ruleChapterRelative = Config.useCommon ? (rule.chapterNext || Rule.chapterNext) : rule.chapterNext;
                } else {
                    ruleChapterRelative = Config.useCommon ? (rule.chapterPrev || Rule.chapterPrev) : rule.chapterPrev;
                }

                let chapterRelative = await getFromRule(ruleChapterRelative, { attr: 'href', allElement: true, document: new window.DOMParser().parseFromString(res.responseText, 'text/html') }, [res, request], []);
                chapterRelative = [].concat(chapterRelative).map((i) => new URL(i, res.finalUrl || window.location.href).href)
                    .filter((url) => url && !url.match(/^(javascript:|#)/)).map((i) => new URL(i, chapter.url).href)
                    .filter((url) => {
                        if (rule !== Rule && rule.ignoreUrl.some((i) => url.match(i))) return false;
                        if (rule !== Rule && rule.url.some((i) => url.match(i))) return false;
                        if (rule !== Rule && rule.chapterUrl.length) return rule.chapterUrl.some((i) => url.match(i));
                        const pathurl = chapter.url.replace(/(.*\/).*/, '$1').replace(/.*?:\/\/(.*)/, '$1');
                        const pathurlThis = url.replace(/(.*\/).*/, '$1');
                        return pathurlThis !== url && pathurlThis.replace(/.*?:\/\/(.*)/, '$1') === pathurl;
                    });
                let anchor = chapter;
                for (const url of chapterRelative) {
                    if (chaptersArr.includes(url) || vipChapters.includes(url)) continue;
                    const chapterNew = chaptersDownloaded.find((i) => i.url === url) || { url };
                    if (chapter.volume) chapterNew.volume = chapter.volume;
                    const index = Storage.book.chapters.indexOf(anchor);
                    anchor = chapterNew;
                    Storage.book.chapters.splice(next ? index + 1 : index, 0, chapterNew);
                    chaptersArr.splice(next ? index + 1 : index, 0, url);
                    await syncDownloadManagerTask('downloading');

                    const rule = vipChapters.includes(url) ? Storage.rule.vip : Storage.rule;

                    if (chapterNew.contentRaw && chapterNew.document) {
                        await originalOnChapterLoad({ response: chapterNew.document, responseText: chapterNew.document }, { raw: chapterNew });
                    } else {
                        delete chapterNew.contentRaw;
                        if (rule.iframe) {
                            chapterList.iframe.push(chapterNew);
                        } else if (rule.popup) {
                            chapterList.popup.push(chapterNew);
                        } else if (rule.deal && typeof rule.deal === 'function') {
                            chapterList.deal.push(chapterNew);
                        } else {
                            chapterList.download.push(chapterNew);
                        }
                    }
                }
            };
            //thêm
            const totalChapters = Storage.book.chapters.length;
            const getCompletedChapterCount = () => Storage.book.chapters.filter(ch => Boolean(ch.contentRaw || ch.content)).length;
            const setMainProgress = (completed = getCompletedChapterCount()) => {
                updateMainProgress(completed, totalChapters);
            };
            setMainProgress();
            const completedCount = getCompletedChapterCount();
            document.title = `[${completedCount}/${totalChapters}]${Storage.title}`;
            await syncDownloadManagerTask('downloading');

            function updateProgress(isSuccess = true) {
                const currentCompleted = getCompletedChapterCount();
                setMainProgress(currentCompleted);
                document.title = `[${currentCompleted}/${totalChapters}]${Storage.title}`;
                syncDownloadManagerTask('downloading');
            }

            const logDownloadDetail = (...args) => {
                if (Storage.debug.content) console.log(...args);
            };

            // --- Hàm sleep ---
            function sleep(ms) {
                return new Promise(resolve => setTimeout(resolve, ms));
            }

            async function waitIfPaused() {
                if (downloadManagerCancelled) return;
                try {
                    if (xhr && typeof xhr.waitWhilePaused === 'function') {
                        await xhr.waitWhilePaused();
                        return;
                    }
                    if (xhr && xhr.storage && typeof xhr.storage.get === 'function') {
                        // eslint-disable-next-line no-unmodified-loop-condition
                        while (xhr.storage.get('pause')) {
                            await sleep(200);
                        }
                    }
                } catch (e) {
                    // ignore
                }
            }

            async function sleepWithPause(ms) {
                const step = 250;
                let remaining = ms;
                while (remaining > 0 && !downloadManagerCancelled) {
                    await waitIfPaused();
                    const t = Math.min(step, remaining);
                    await sleep(t);
                    remaining -= t;
                }
            }

            // --- Hàm xử lý từng chương ---
            const originalOnChapterLoad = async (res, request) => {
                // Hàm onChapterLoad gốc dùng để xử lý nội dung sau khi tải thành công
                //hết
                const chapter = request.raw;
                const rule = vipChapters.includes(chapter.url) ? Storage.rule.vip : Storage.rule;

                if (failedCount > 0) failedCount = 0;
                if (rule.deal) return; // deal tự xử lý

                const doc = typeof res.response === 'object' ? res.response : new window.DOMParser().parseFromString(res.responseText, 'text/html');
                if (!chaptersDownloaded.includes(chapter)) chaptersDownloaded.push(chapter);
                const readerTitle = await getFromRule(rule.chapterTitle, { attr: 'text', document: doc }, [res, request], '');
                chapter.title = resolveExportChapterTitle(
                    readerTitle, chapter.title, $('title', doc).eq(0).text(), Storage.book.title,
                );
                request.title = chapter.title;
                let contentCheck = true;
                if (rule.contentCheck) contentCheck = await getFromRule(rule.contentCheck,
                    Object.assign((selector) => $(selector, doc).length > 0, { document: doc }), [res, request], false);
                if (contentCheck) {
                    if (Storage.debug.content) debugger;
                    let content = chapter.content || await getFromRule(rule.content,
                        Object.assign((selector) => extractChapterContent(selector, doc, rule === Rule), { document: doc }), [res, request], '');
                    if (content instanceof Array) content = content.join('\n');
                    //thêm
                    if (!content) { // Ngưỡng 10 ký tự ví dụ
                        console.warn(`%cNội dung chương '${chapter.title}' có vẻ rỗng hoặc quá ngắn. Đánh dấu là lỗi.`, "color: orange;");
                        chapter.contentRaw = ''; // Đánh dấu lỗi để có thể thử lại
                        throw new Error("Nội dung rỗng hoặc quá ngắn"); // Ném lỗi để onChapterFailed xử lý
                    } else {
                        chapter.content = content;
                        chapter.contentRaw = content;
                        chapter.document = res.responseText;
                    }
                    //hết
                    if (Config.addChapterPrev || Config.addChapterNext) {
                        if (Config.addChapterPrev) await checkRelativeChapter(res, request, false);
                        if (Config.addChapterNext) await checkRelativeChapter(res, request, true);
                    }
                } else {
                    console.warn(`%cContentCheck thất bại cho chương '${chapter.title}'. Đánh dấu là lỗi.`, "color: orange;");
                    chapter.contentRaw = '';
                    throw new Error("ContentCheck thất bại"); // Ném lỗi để onChapterFailed xử lý
                }
                updateProgress(true);
                await persistDownloadResumeData();
            };
            //thêm
            const chapterList = { iframe: [], popup: [], deal: [], download: [] };
            for (const chapter of Storage.book.chapters) {
                const rule = vipChapters.includes(chapter.url) ? Storage.rule.vip : Storage.rule;
                if ('contentRaw' in chapter) { // Đã có nội dung từ trước
                    continue; // Bỏ qua, không cần tải lại
                }
                // Phân loại các chương *chưa* có nội dung
                if (rule.iframe) chapterList.iframe.push(chapter);
                else if (rule.popup) chapterList.popup.push(chapter);
                else if (rule.deal && typeof rule.deal === 'function') chapterList.deal.push(chapter);
                else chapterList.download.push(chapter);
            }//hết


            //thêm
            // === THỰC THI TUẦN TỰ ===

            // --- Hàm helper để phân loại chương cần xử lý ---
            const classifyChapters = (chaptersToProcess) => {
                const classifiedList = { iframe: [], popup: [], deal: [], download: [] };
                for (const chapter of chaptersToProcess) {
                    // Bỏ qua nếu đã có nội dung (quan trọng cho các lần thử lại)
                    if (chapter.contentRaw) continue;

                    const rule = vipChapters.includes(chapter.url) ? Storage.rule.vip : Storage.rule;
                    if (rule.iframe) classifiedList.iframe.push(chapter);
                    else if (rule.popup) classifiedList.popup.push(chapter);
                    else if (rule.deal && typeof rule.deal === 'function') classifiedList.deal.push(chapter);
                    else classifiedList.download.push(chapter);
                }
                return classifiedList;
            };

            // Vòng lặp thử lại chính
            const maxAttempts = Math.max(0, Config.retry || 0);
            for (let attempt = 0; attempt <= maxAttempts; attempt++) {
                if (downloadManagerCancelled) break;
                let chaptersToProcess;
                if (attempt === 0) {
                    // Lần đầu tiên, xử lý tất cả chương
                    console.log("Bắt đầu lần tải đầu tiên...");
                    chaptersToProcess = Storage.book.chapters.filter(c => !c.contentRaw);
                } else {
                    // Các lần sau, chỉ xử lý các chương bị lỗi
                    chaptersToProcess = Storage.book.chapters.filter(c => !c.contentRaw);
                    if (chaptersToProcess.length === 0) {
                        console.log("%cTất cả chương đã được tải thành công. Không cần thử lại.", "color: green;");
                        break; // Thoát khỏi vòng lặp nếu không còn chương lỗi
                    }
                    console.log(`%cLần thử lại ${attempt}/${Config.retry}: Còn lại ${chaptersToProcess.length} chương lỗi.`, "color: orange; font-weight: bold;");
                    console.log(`%cĐang chờ ${Config.delayBetweenChapters / 1000} giây... trước khi tiếp tục.`, "color: orange");
                    await sleepWithPause(Config.delayBetweenChapters);
                }

                const currentRunList = classifyChapters(chaptersToProcess);

                // Init xhr dialog once per attempt so progress UI works for both download + deal flows
                try {
                    const baseThread = Storage.rule.thread && Storage.rule.thread < Config.thread ? Storage.rule.thread : Config.thread;
                    xhr.init({
                        retry: 0,
                        thread: Math.max(1, baseThread || 1),
                        timeout: Config.timeout,
                        onfailed: onChapterFailed,
                        onfailedEvery: onChapterFailedEvery,
                        checkLoad: async (res) => (res.status >= 200 && res.status < 300),
                    });
                    xhr.showDialog();
                } catch (e) {
                    // ignore: some environments might not have xhr dialog
                }

                // 1. Xử lý 'deal'
                if (currentRunList.deal.length > 0) {
                    console.log(`Bắt đầu xử lý (deal) ${currentRunList.deal.length} chương.`);
                    for (const chapter of currentRunList.deal) {
                        if (downloadManagerCancelled) break;
                        if (chapter.contentRaw) continue; // Bỏ qua nếu đã được xử lý bởi logic khác trong cùng lần chạy
                        await waitIfPaused();
                        if (Config.delayBetweenChapters > 0) {
                            logDownloadDetail(`%cĐang chờ ${Config.delayBetweenChapters / 1000} giây... trước khi tiếp tục.`, "color: orange");
                            await sleepWithPause(Config.delayBetweenChapters);
                        }
                        logDownloadDetail(`%cBắt đầu xử lý (deal) chương: ${chapter.title || chapter.url}`, "color: purple;");
                        let taskIndex = null;
                        try {
                            if (xhr.manual && typeof xhr.manual.add === 'function') {
                                taskIndex = xhr.manual.add({ url: chapter.url, title: chapter.title || '' });
                            }
                        } catch (e) { /* ignore */ }
                        try {
                            const rule = vipChapters.includes(chapter.url) ? Storage.rule.vip : Storage.rule;
                            const result = await rule.deal(chapter);
                            if (typeof result === "string") {
                                if (result.trim().length < 1) throw new Error("Nội dung rỗng hoặc quá ngắn");
                                chapter.document = result;
                                chapter.contentRaw = result;
                                chapter.content = result;
                            } else if (result && result.content) {
                                if (result.content.trim().length < 1) throw new Error("Nội dung rỗng hoặc quá ngắn");
                                chapter.document = result.content;
                                chapter.contentRaw = result.content;
                                chapter.content = result.content;
                                if (result.title) chapter.title = result.title;
                            } else {
                                throw new Error(result?.error || "Hàm deal không trả về nội dung");
                            }
                            updateProgress();
                            await persistDownloadResumeData();
                            try {
                                if (taskIndex !== null && xhr.manual && typeof xhr.manual.done === 'function') {
                                    xhr.manual.done(taskIndex, { title: chapter.title || '' });
                                }
                            } catch (e) { /* ignore */ }
                        } catch (error) {
                            console.error(`%cLỗi khi thực thi deal cho chương: ${chapter.title || chapter.url}`, "color: red;", error);
                            chapter.contentRaw = '';
                            chapter.content = '';
                            chapter.document = '';
                            await recordDownloadManagerError(chapter, error, 'deal');
                            if (error?.ndAccessLimit) {
                                downloadManagerCancelled = true;
                                ndShowToast(error.message, 'warning', 10000);
                            } else if (error && error.ndVerificationCancelled) {
                                downloadManagerCancelled = true;
                                console.warn('Đã dừng tải vì user hủy hoặc chưa vượt qua mã xác minh.');
                            }
                            try {
                                if (taskIndex !== null && xhr.manual && typeof xhr.manual.fail === 'function') {
                                    xhr.manual.fail(taskIndex, { title: chapter.title || '' });
                                }
                            } catch (e) { /* ignore */ }
                        }
                    }
                }


                // 2. Xử lý 'download' (xhr.list)
                if (currentRunList.download.length > 0) {
                    console.log(`Bắt đầu xử lý tải xuống ${currentRunList.download.length} chương theo lô.`);
                    let chunkSize = Storage.rule.thread && Storage.rule.thread < Config.thread ? Storage.rule.thread : Config.thread;
                    if (Config.addChapterNext || Config.addChapterPrev || (Config.thread < 1)) {
                        chunkSize = 1;
                    }

                    for (let i = 0; i < currentRunList.download.length; i += chunkSize) {
                        if (downloadManagerCancelled) break;
                        const chunk = currentRunList.download.slice(i, i + chunkSize);
                        const currentChunkNum = (i / chunkSize) + 1;
                        logDownloadDetail(`%cĐang xử lý lô ${currentChunkNum} (gồm ${chunk.length} chương)`, "color: blue; font-weight: bold;");

                        // Đồng bộ: đợi đến khi thư viện hoàn tất xử lý xong (đã await onload handler)
                        xhr.storage.config.set('thread', Math.min(chunkSize, chunk.length));
                        await new Promise(resolveChunk => {
                            resolveDownloadManagerWait = resolveChunk;
                            xhr.storage.config.set('onComplete', async () => {
                                logDownloadDetail(`%cĐã hoàn thành lô ${currentChunkNum}.`, "color: green;");
                                resolveDownloadManagerWait = null;
                                resolveChunk();
                            });

                            xhr.list(chunk, {
                                onload: async (res, request) => {
                                    await originalOnChapterLoad(res, request);
                                },
                                overrideMimeType
                            });
                            xhr.start();
                        });
                        if (downloadManagerCancelled) break;

                        if (i + chunkSize < currentRunList.download.length && Config.delayBetweenChapters > 0) {
                            logDownloadDetail(`%cĐang chờ ${Config.delayBetweenChapters / 1000} giây... trước khi tiếp tục.`, "color: orange");
                            await sleepWithPause(Config.delayBetweenChapters);
                        }
                    }
                }

                // 3. Xử lý 'iframe'
                if (currentRunList.iframe.length > 0) {
                    console.log(`Bắt đầu xử lý (iframe) ${currentRunList.iframe.length} chương.`);
                    for (const chapter of currentRunList.iframe) {
                        if (downloadManagerCancelled) break;
                        if (chapter.contentRaw) continue;
                        await waitIfPaused();
                        const rule = vipChapters.includes(chapter.url) ? Storage.rule.vip : Storage.rule;
                        let taskIndex = null;
                        try {
                            if (xhr.manual && typeof xhr.manual.add === 'function') {
                                taskIndex = xhr.manual.add({ url: chapter.url, title: chapter.title || '' });
                            }
                        } catch (e) { /* ignore */ }
                        await new Promise((resolve) => {
                            $('<iframe>').on('load', async (e) => {
                                try {
                                    let response, responseText;
                                    if (typeof rule.iframe === 'function') await rule.iframe(e.target.contentWindow);
                                    response = e.target.contentWindow.document;
                                    responseText = e.target.contentWindow.document.documentElement.outerHTML;
                                    await originalOnChapterLoad({ response, responseText }, { raw: chapter });
                                    try {
                                        if (taskIndex !== null && xhr.manual && typeof xhr.manual.done === 'function') {
                                            xhr.manual.done(taskIndex, { title: chapter.title || '' });
                                        }
                                    } catch (e) { /* ignore */ }
                                } catch (error) {
                                    console.error(`%cLỗi khi xử lý iframe cho chương: ${chapter.title || chapter.url}`, "color: red;", error);
                                    chapter.contentRaw = '';
                                    chapter.content = '';
                                    chapter.document = '';
                                    await recordDownloadManagerError(chapter, error, 'iframe');
                                    try {
                                        if (taskIndex !== null && xhr.manual && typeof xhr.manual.fail === 'function') {
                                            xhr.manual.fail(taskIndex, { title: chapter.title || '' });
                                        }
                                    } catch (e) { /* ignore */ }
                                } finally {
                                    $(e.target).remove();
                                    resolve();
                                }
                            }).attr('src', chapter.url).css('visibility', 'hidden').appendTo('body');
                        });
                        if (Config.delayBetweenChapters > 0) await sleepWithPause(Config.delayBetweenChapters);
                    }
                }

                // 4. Xử lý 'popup'
                if (currentRunList.popup.length > 0) {
                    console.log(`Bắt đầu xử lý (popup) ${currentRunList.popup.length} chương.`);
                    for (const chapter of currentRunList.popup) {
                        if (downloadManagerCancelled) break;
                        if (chapter.contentRaw) continue;
                        await waitIfPaused();
                        let taskIndex = null;
                        try {
                            if (xhr.manual && typeof xhr.manual.add === 'function') {
                                taskIndex = xhr.manual.add({ url: chapter.url, title: chapter.title || '' });
                            }
                        } catch (e) { /* ignore */ }
                        var popupWindow = window.open(chapter.url, '', 'resizable,scrollbars,width=300,height=350');
                        window.localStorage.setItem('gm-nd-url', chapter.url);
                        await waitFor(() => window.localStorage.getItem('gm-nd-html') || !popupWindow || popupWindow.closed);
                        const html = window.localStorage.getItem('gm-nd-html');
                        try {
                            await originalOnChapterLoad({ response: html, responseText: html }, { raw: chapter });
                            try {
                                if (taskIndex !== null && xhr.manual && typeof xhr.manual.done === 'function') {
                                    xhr.manual.done(taskIndex, { title: chapter.title || '' });
                                }
                            } catch (e) { /* ignore */ }
                        } catch (error) {
                            console.error(`%cLỗi khi xử lý popup cho chương: ${chapter.title || chapter.url}`, "color: red;", error);
                            chapter.contentRaw = '';
                            chapter.content = '';
                            chapter.document = '';
                            await recordDownloadManagerError(chapter, error, 'popup');
                            try {
                                if (taskIndex !== null && xhr.manual && typeof xhr.manual.fail === 'function') {
                                    xhr.manual.fail(taskIndex, { title: chapter.title || '' });
                                }
                            } catch (e) { /* ignore */ }
                        }
                        if (popupWindow && !popupWindow.closed) popupWindow.close();
                        window.localStorage.removeItem('gm-nd-url');
                        window.localStorage.removeItem('gm-nd-html');
                        if (Config.delayBetweenChapters > 0) await sleepWithPause(Config.delayBetweenChapters);
                    }
                }

            } // Kết thúc vòng lặp for (retry)

            // Sau khi tất cả các lần thử lại kết thúc, gọi onComplete lần cuối
            if (downloadManagerCancelled) {
                if (downloadManagerTaskId) {
                    await stopDownloadSessionHeartbeat();
                    await syncDownloadManagerTask('queued', {
                        meta: {
                            runtimeHeartbeatAt: null,
                            waitingForSlot: false,
                            waitingForManualResume: true
                        }
                    });
                    await persistDownloadResumeData();
                }
                return;
            }
            console.log("Tất cả các lần tải và thử lại đã hoàn tất. Chuẩn bị lưu file...");
            await onComplete(); // Luôn gọi onComplete, nó sẽ tự xử lý các chương lỗi bên trong.
        });
        const syncAuxiliaryOpacity = (transparent) => {
            const root = getNovelDownloaderUIRoot(false);
            if (!root) return;
            ['#ndConsolePanel', '#gmDownloadDialog'].forEach((selector) => {
                const element = root.querySelector(selector);
                if (element) element.classList.toggle('nd-follow-main-opacity', Boolean(transparent));
            });
        };
        container.find('[name="buttons"]').find('[type="button"]:not([name="download"])').on('click', async (e) => {
            const name = $(e.target).attr('name');
            if (name === 'exit') {
                if (window.NDConsole && typeof window.NDConsole.setUiActive === 'function') {
                    window.NDConsole.setUiActive(false);
                }
                if (xhr && typeof xhr.hideDialog === 'function') xhr.hideDialog();
                syncAuxiliaryOpacity(false);
                if (typeof removeConsoleStateListener === 'function') removeConsoleStateListener();
                ndUI$('.novel-downloader-style,.novel-downloader-v3,.nd-chapter-picker-modal,.nd-chapter-preview-modal').remove();
                $('.novel-downloader-style,.novel-downloader-style-chapter').remove();
                $('[novel-downloader-chapter]').attr('order', null).attr('novel-downloader-chapter', null);
                updateNovelDownloaderLauncherVisibility();
            } else if (name === 'toggle-opacity') {
                container.toggleClass('opacity01');
                syncAuxiliaryOpacity(container.hasClass('opacity01'));
            } else if (name === 'toggle-console') {
                if (window.NDConsole) {
                    const isEnabled = window.NDConsole.toggle();
                    if (isEnabled) {
                        window.NDConsole.show();
                    } else {
                        window.NDConsole.hide();
                    }
                    syncConsoleButtons();
                }
            } else if (name === 'show-console') {
                if (window.NDConsole) window.NDConsole.show();
            }
        });
        container.find('[name="info"]>input[type="text"],[name="info"]>label>textarea').on('change input', (e) => (Storage.book[$(e.target).attr('name')] = e.target.value));

        // style
        const style = [
            ':host{all:initial;display:block;position:fixed;inset:0;z-index:2147483647;pointer-events:none;font-family:Arial,sans-serif;}',
            '*,*:before,*:after{box-sizing:border-box;}',
            '.novel-downloader-v3>div *,.novel-downloader-v3>div *:before,.novel-downloader-v3>div *:after{margin:1px;}',
            '.novel-downloader-v3,.novel-downloader-v3 *{font-family:Arial,sans-serif;font-size:13px;line-height:1.35;}',
            '.novel-downloader-v3 input,.novel-downloader-v3 textarea,.novel-downloader-v3 select{border:1px solid #000;opacity: 1;color:#000;background:#fff;}',
            '.novel-downloader-v3 input[type="checkbox"]{position:relative;top:0;opacity:1;appearance:checkbox;}',
            '.novel-downloader-v3 input[type="button"],.novel-downloader-v3 button{border:1px solid #000;cursor:pointer;padding:2px 3px;}',
            '.novel-downloader-v3 input[type=number]{width:36px;}',
            '.novel-downloader-v3 input[type=number]{width:36px;}',
            '.novel-downloader-v3 input:not([disabled="disabled"]),.novel-downloader-v3 button:not([disabled="disabled"]){color:#000;background-color:#fff;}',
            '.novel-downloader-v3 input[disabled="disabled"],.novel-downloader-v3 button[disabled="disabled"]{color:#fff;cursor:default!important;background-color:#545454;text-decoration:line-through double;}',
            '.novel-downloader-v3 span[title]::after{content:"(?)";text-decoration:underline;font-size:x-small;vertical-align:super;cursor:pointer;}',
            '.novel-downloader-v3 .nd-doc-link{border:0!important;background:transparent!important;color:#0645ad!important;text-decoration:underline;padding:0!important;margin:0 0 0 4px!important;font:inherit!important;cursor:pointer;}',
            '.novel-downloader-v3 .nd-intro-field{display:inline-flex;align-items:center;gap:4px;vertical-align:middle;}',
            '.novel-downloader-v3 .nd-intro-field textarea{width:min(330px,65vw);min-height:46px;resize:vertical;line-height:1.4;padding:3px 5px;white-space:pre-wrap;}',
            '.novel-downloader-v3 .nd-info-actions{display:inline-flex;gap:5px;margin-top:2px;}',
            '.novel-downloader-v3 .nd-info-actions button{border:1px solid #64748b!important;border-radius:5px;background:#f8fafc!important;color:#1f2937!important;padding:3px 7px;}',
            '.novel-downloader-v3 .nd-info-actions button:disabled{background:#e5e7eb!important;color:#6b7280!important;cursor:wait;}',
            '.novel-downloader-v3 .nd-download-actions{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}',
            '.novel-downloader-v3 .nd-download-actions input{min-width:104px;padding:4px 7px;}',
            '.novel-downloader-v3 button[name="open-chapter-picker"]{border:1px solid #166534!important;background:#f0fdf4!important;color:#14532d!important;border-radius:5px;padding:4px 9px;font-weight:700;}',
            '.novel-downloader-v3 .nd-range-summary{display:inline-block;margin-left:6px;color:#374151;font-size:12px;}',

            '.novel-downloader-v3{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:99999;background:white;border:1px solid black;max-height:99vh;overflow:auto;text-align:center;}',
            '.novel-downloader-v3{pointer-events:auto;color:#000;}',
            '.novel-downloader-v3.opacity01{opacity:0.1;}',
            '.novel-downloader-v3.opacity01:hover{opacity:0.6;}',
            '#ndConsolePanel.nd-follow-main-opacity,#gmDownloadDialog.nd-follow-main-opacity{opacity:0.1!important;}',
            '#ndConsolePanel.nd-follow-main-opacity:hover,#gmDownloadDialog.nd-follow-main-opacity:hover{opacity:0.6!important;}',
            '.novel-downloader-v3>div{margin:2px 0px;}',
            '.novel-downloader-v3>div:nth-child(2n){background-color:#DADADA;}',
            '.novel-downloader-v3>div:nth-child(2n+1){background-color:#FAFAFA;}',

            '.novel-downloader-v3>.useless[name="config"]{display:none;}',
            '.novel-downloader-v3>.useless[name="config"].is-visible{display:block;}',
            '.novel-downloader-v3>[name="config"] [name="vip"]:checked+span{color:red;}',
            '.novel-downloader-v3 .nd-customize-summary{display:inline-block;margin-left:6px;color:#475569;font-size:12px;vertical-align:middle;}',
            '.novel-downloader-v3 button[name="open-rule-editor"]{border:1px solid #0f766e!important;background:#ecfdf5!important;color:#134e4a!important;border-radius:5px;padding:3px 8px;font-weight:700;}',
            '.novel-downloader-v3 button[name="open-rule-editor"]:hover{background:#ccfbf1!important;border-color:#14b8a6!important;}',

            '.novel-downloader-v3>[name="progress"]{display:block;position:sticky;top:0;z-index:3;padding:3px 4px;border:1px solid #93c5fd;background:#eff6ff!important;}',
            '.novel-downloader-v3>[name="progress"]>[name="progress-text"]{display:inline-block;min-width:48px;text-align:right;font-weight:bold;}',
            '.novel-downloader-v3>[name="progress"]>progress{width:240px;height:14px;vertical-align:middle;}',

            '.nd-chapter-picker-modal,.nd-chapter-preview-modal{position:fixed;inset:0;z-index:1000010;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(17,24,39,.58);pointer-events:auto;color:#111827;font-family:Arial,sans-serif;}',
            '.nd-chapter-picker-modal.is-visible,.nd-chapter-preview-modal.is-visible{display:flex;}',
            '.nd-chapter-picker-window,.nd-chapter-preview-window{width:min(980px,calc(100vw - 24px));max-height:calc(100vh - 24px);display:flex;flex-direction:column;overflow:hidden;border:1px solid #9ca3af;border-radius:8px;background:#f9fafb;box-shadow:0 24px 64px rgba(0,0,0,.35);}',
            '.nd-chapter-picker-window>header,.nd-chapter-preview-window>header{display:flex;align-items:center;gap:10px;min-height:44px;padding:9px 12px;background:#1f2937;color:#fff;}',
            '.nd-chapter-picker-window>header strong,.nd-chapter-preview-window>header strong{min-width:0;flex:1;overflow-wrap:anywhere;font-size:15px;line-height:1.35;}',
            '.nd-chapter-picker-window>header button,.nd-chapter-preview-window>header button{width:30px;height:30px;flex:0 0 30px;border:1px solid #6b7280;border-radius:5px;background:#374151;color:#fff;cursor:pointer;font-size:20px;line-height:1;}',
            '.nd-chapter-picker-controls{padding:12px 14px 8px;background:#fff;border-bottom:1px solid #d1d5db;}',
            '.nd-chapter-picker-controls label{display:block;margin-bottom:5px;font-size:12px;font-weight:700;color:#374151;}',
            '.nd-chapter-picker-controls input{width:100%;height:36px;border:1px solid #6b7280;border-radius:5px;background:#fff;color:#111827;padding:6px 9px;font-size:14px;}',
            '.nd-chapter-range-status{min-height:22px;margin-top:7px;padding:5px 7px;border-left:4px solid #2563eb;background:#eff6ff;color:#1e3a8a;font-size:12px;line-height:1.4;}',
            '.nd-chapter-range-status[data-tone="success"]{border-color:#15803d;background:#f0fdf4;color:#14532d;}',
            '.nd-chapter-range-status[data-tone="warning"]{border-color:#d97706;background:#fffbeb;color:#78350f;}',
            '.nd-chapter-range-status[data-tone="error"]{border-color:#dc2626;background:#fef2f2;color:#7f1d1d;}',
            '.nd-chapter-legend{display:flex;gap:16px;padding:7px 14px;background:#f3f4f6;border-bottom:1px solid #d1d5db;color:#4b5563;font-size:12px;}',
            '.nd-chapter-legend span:before{content:"";display:inline-block;width:10px;height:10px;margin-right:5px;border-radius:2px;vertical-align:-1px;}',
            '.nd-chapter-legend .is-normal:before{background:#16a34a;}',
            '.nd-chapter-legend .is-vip:before{background:#dc2626;}',
            '.nd-chapter-card-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:6px;min-height:120px;overflow:auto;padding:10px 12px;align-content:start;}',
            '.nd-chapter-card{display:grid;grid-template-columns:44px minmax(0,1fr);align-items:stretch;min-height:48px;padding:0;border:1px solid #d1d5db;border-left:5px solid #16a34a;border-radius:6px;background:#fff;color:#1f2937;text-align:left;cursor:pointer;overflow:hidden;}',
            '.nd-chapter-card.is-vip{border-left-color:#dc2626;background:#fff7f7;}',
            '.nd-chapter-card:hover{border-color:#2563eb;}',
            '.nd-chapter-card.is-in-range{box-shadow:inset 0 0 0 2px #16a34a;}',
            '.nd-chapter-card.is-vip.is-in-range{box-shadow:inset 0 0 0 2px #dc2626;}',
            '.nd-chapter-card.is-preview-selected{outline:3px solid #2563eb;outline-offset:-3px;}',
            '.nd-chapter-number{display:flex;align-items:center;justify-content:center;background:#e5e7eb;color:#111827;font-weight:700;font-size:12px;}',
            '.nd-chapter-card.is-vip .nd-chapter-number{background:#fee2e2;color:#991b1b;}',
            '.nd-chapter-title{display:flex;align-items:center;min-width:0;padding:7px 9px;overflow-wrap:anywhere;font-size:12px;line-height:1.35;}',
            '.nd-chapter-picker-window>footer{display:flex;justify-content:flex-end;gap:8px;padding:9px 12px;border-top:1px solid #d1d5db;background:#fff;}',
            '.nd-chapter-picker-window>footer button{min-height:34px;border:1px solid #4b5563;border-radius:5px;background:#fff;color:#111827;padding:6px 12px;cursor:pointer;font-weight:700;}',
            '.nd-chapter-picker-window>footer [data-action="preview-chapter"]{border-color:#1d4ed8;background:#eff6ff;color:#1e3a8a;}',
            '.nd-chapter-picker-window>footer [data-action="apply-picker"]{border-color:#166534;background:#166534;color:#fff;}',
            '.nd-chapter-preview-modal{z-index:1000012;}',
            '.nd-chapter-preview-window{width:min(860px,calc(100vw - 24px));}',
            '.nd-chapter-preview-state{padding:7px 12px;border-bottom:1px solid #d1d5db;background:#eff6ff;color:#1e3a8a;font-size:12px;}',
            '.nd-chapter-preview-state[data-tone="success"]{background:#f0fdf4;color:#14532d;}',
            '.nd-chapter-preview-state[data-tone="error"]{background:#fef2f2;color:#7f1d1d;}',
            '.nd-chapter-preview-window pre{min-height:180px;margin:0;overflow:auto;padding:16px;background:#fff;color:#111827;white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.7 Arial,sans-serif;}',
            '.nd-chapter-preview-window>footer{display:flex;justify-content:flex-end;padding:9px 12px;border-top:1px solid #d1d5db;background:#f9fafb;}',
            '.nd-chapter-preview-window>footer button{min-width:112px;min-height:34px;border:1px solid #1d4ed8;border-radius:5px;background:#1d4ed8;color:#fff;padding:6px 12px;cursor:pointer;font-weight:700;}',
            '.nd-chapter-preview-window>footer button:hover:not(:disabled){background:#1e40af;}',
            '.nd-chapter-preview-window>footer button:disabled{border-color:#9ca3af;background:#e5e7eb;color:#6b7280;cursor:not-allowed;}',
        ].join('');
        ensureNovelDownloaderUIStyle('novel-downloader-style', style).className = 'novel-downloader-style';

        const chapterMarkerStyle = [
            '[novel-downloader-chapter]:before{content:attr(order)"-"!important;}',
            '[novel-downloader-chapter]:before{color:blue!important;}',
            '[novel-downloader-chapter="vip"]:before{color:red!important;}',
        ].join('');
        $('<style class="novel-downloader-style novel-downloader-style-chapter-base">').text(chapterMarkerStyle).appendTo('head');

        container.find('label:has([name="rememberDownloadDir"])').hide();

        // rule
        container.find('[name="info"]>[name="rule"]').html(`<a href="${window.location.origin}" target="_blank">${Storage.rule.siteName}</a>`);

        const loadBookInfo = async () => {
            let infoPage = await getFromRule(Storage.rule.infoPage, { attr: 'href' }, [], null);
            if (infoPage === window.location.href) {
                infoPage = null;
            } else if (infoPage && infoPage.nodeType !== Node.DOCUMENT_NODE) {
                infoPage = new URL(infoPage, window.location.href).href;
                try {
                    const selector = typeof Storage.rule.title === 'string' ? Storage.rule.title : 'body';
                    const infoPageHtml = await fetchPageContent(infoPage, selector);
                    infoPage = new DOMParser().parseFromString(infoPageHtml, 'text/html');
                } catch (error) {
                    console.error('Không thể lấy trang thông tin sách:', error);
                    infoPage = null;
                }
            }

            let title = await getFromRule(Storage.rule.title, { document: infoPage || document }, [], '');
            if (!title && Storage.rule.titleRegExp instanceof RegExp) title = document.title.match(Storage.rule.titleRegExp) ? document.title.match(Storage.rule.titleRegExp)[1] : document.title;
            if (Storage.rule.titleReplace) title = replaceWithDict(title, Storage.rule.titleReplace);
            Storage.book.title = String(title || '').replace(/\s+/g, ' ').replace(/^《(.*)》$/, '$1').trim();

            let writer = await getFromRule(Storage.rule.writer, { document: infoPage || document }, [], '');
            Storage.book.writer = String(writer || '').replace(/\s+/g, ' ').replace(/.*作\s*者(:|：)|\s+著$/g, '').trim();

            const introRaw = await getFromRule(Storage.rule.intro, { attr: 'html', document: infoPage || document }, [], '');
            const introContainer = $('<div>').html(String(introRaw || ''));
            if (Storage.rule.elementRemove || Config.useCommon) {
                const removeSelector = Storage.rule.elementRemove || Rule.elementRemove;
                if (removeSelector) $(`${removeSelector},script,style,iframe`, introContainer).remove();
            }
            Storage.book.intro = html2Text(introContainer.html() || introContainer.text(), Storage.rule.contentReplace).trim();
            Storage.book.cover = await getFromRule(Storage.rule.cover, { attr: 'src', document: infoPage || document }, [], '');
            for (const name of ['title', 'writer', 'intro', 'cover']) {
                container.find(`[name="info"] [name="${name}"]`).first().val(Storage.book[name] || '');
            }
            return Storage.book;
        };

        const loadChapterList = async () => {
            let loadedChapters = [];
            let loadedVipChapters = [];
            if (Storage.mode === 1) {
                container.find('[name="info"]>[name="mode"]').text(ndText('Chế độ mục lục'));
                $('.novel-downloader-style-chapter').remove();
                const styleChapter = '[novel-downloader-chapter]:before{display:none;}';
                $('<style class="novel-downloader-style-chapter">').text(styleChapter).attr('media', 'max-width: 1px').appendTo('head');
                loadedChapters = await getFromRule(Storage.rule.chapter, async () => {
                    let elems = $(Storage.rule.chapter);
                    if (Storage.rule !== Rule && Storage.rule.chapterUrl.length) elems = elems.filter((i, elem) => Storage.rule.chapterUrl.some((pattern) => elem.href.match(pattern)));
                    let volumes;
                    if (typeof Storage.rule.volume === 'string') {
                        volumes = $(Storage.rule.volume);
                    } else if (typeof Storage.rule.volume === 'function' && Storage.rule.volume.length <= 1) {
                        volumes = await Storage.rule.volume(document);
                    }
                    volumes = $(volumes).toArray();
                    const all = $(elems).add(volumes);
                    let order = 1;
                    return elems.attr('novel-downloader-chapter', '').toArray().map((elem) => {
                        $(elem).attr('order', order++);
                        const chapter = { title: elem.textContent, url: elem.href };
                        if (volumes.length) {
                            const volume = all.slice(0, all.index(elem)).toArray().reverse().find((item) => volumes.includes(item));
                            if (volume) chapter.volume = html2Text(volume.textContent);
                        }
                        return chapter;
                    });
                }, [], []);
                loadedVipChapters = await getFromRule(Storage.rule.vipChapter, () => $(Storage.rule.vipChapter).attr('novel-downloader-chapter', 'vip').toArray().map((elem) => elem.href), [], []);
                loadedVipChapters = [].concat(loadedVipChapters || []);
                if (typeof Storage.rule.volume === 'function' && Storage.rule.volume.length > 1) loadedChapters = await Storage.rule.volume(document, loadedChapters);
            } else if (Storage.mode === 2) {
                container.find('[name="info"]>[name="mode"]').text(ndText('Chế độ chương'));
                loadedChapters = [window.location.href];
            }
            if (typeof Storage.rule.getChapters === 'function') loadedChapters = await Storage.rule.getChapters(document);
            loadedChapters = [].concat(loadedChapters || []).map((item) => (typeof item === 'string' ? { url: item } : item));
            loadedVipChapters = loadedVipChapters.concat(loadedChapters.filter((item) => item && item.vip).map((item) => item.url));
            if (!Storage.rule.chapter && Storage.rule.chapterUrl.length) {
                let order = 1;
                const chapterUrls = loadedChapters.map((item) => item.url);
                const elems = Array.from(document.links).filter((elem) => ((loadedChapters.length || loadedVipChapters.length)
                    ? (chapterUrls.includes(elem.href) || loadedVipChapters.includes(elem.href))
                    : Storage.rule.chapterUrl.some((pattern) => elem.href.match(pattern))));
                const fallbackChapters = $(elems).toArray().map((elem) => {
                    $(elem).attr('novel-downloader-chapter', loadedVipChapters.includes(elem.href) ? 'vip' : '').attr('order', order++);
                    return { title: elem.textContent, url: elem.href };
                });
                if (!loadedChapters.length) loadedChapters = fallbackChapters;
            }
            return {
                chapters: loadedChapters.filter(Boolean),
                vipChapters: [...new Set(loadedVipChapters.filter(Boolean))]
            };
        };

        await loadBookInfo();
        try {
            ({ chapters, vipChapters } = await loadChapterList());
        } catch (error) {
            if (!error?.ndSelectionCancelled) throw error;
            container.find('[name="exit"]').trigger('click');
            return;
        }

        const normalizeChapterUrlKey = (url) => {
            const value = String(url || '').trim();
            if (!value) return '';
            try {
                return new URL(value, window.location.href).href;
            } catch (error) {
                return value;
            }
        };
        const mergeResumeChapters = (resumeChapters, currentChapters) => {
            const savedByKey = new Map();
            (resumeChapters || []).forEach((savedChapter) => {
                const key = normalizeChapterUrlKey(savedChapter && savedChapter.url);
                if (!key) return;
                savedByKey.set(key, savedChapter);
            });
            if (!(currentChapters || []).length) return (resumeChapters || []).slice();
            return (currentChapters || []).map((currentChapter) => {
                const key = normalizeChapterUrlKey(currentChapter && currentChapter.url);
                if (key && savedByKey.has(key)) {
                    const savedChapter = savedByKey.get(key) || {};
                    const mergedChapter = Object.assign({}, savedChapter, currentChapter || {});
                    if (savedChapter.contentRaw) mergedChapter.contentRaw = savedChapter.contentRaw;
                    if (savedChapter.content) mergedChapter.content = savedChapter.content;
                    return mergedChapter;
                }
                return currentChapter;
            });
        };

        const runRefreshAction = async (button, loadingText, action, successText) => {
            if (!button || button.disabled) return;
            const originalText = button.textContent;
            const originalNodes = Array.from(button.childNodes);
            button.disabled = true;
            button.textContent = ndText(loadingText);
            try {
                await action();
                ndShowToast(ndText(successText), 'success', 2500);
            } catch (error) {
                if (error?.ndSelectionCancelled) return;
                console.error(`[ND] ${originalText} thất bại:`, error);
                ndShowToast(ndText('{0} thất bại: {1}', originalText, error && error.message ? error.message : error), 'error', 4500);
            } finally {
                button.replaceChildren(...originalNodes);
                button.disabled = false;
            }
        };
        reloadBookInfo = async (button) => runRefreshAction(
            button,
            'Đang lấy info...',
            async () => {
                if (typeof Storage.rule.refreshInfo === 'function') await Storage.rule.refreshInfo();
                await loadBookInfo();
            },
            'Đã lấy lại thông tin sách.'
        );
        reloadChapterList = async (button) => runRefreshAction(
            button,
            'Đang lấy DS...',
            async () => {
                if (typeof Storage.rule.refreshChapters === 'function') await Storage.rule.refreshChapters();
                const previousChapters = chapters.slice();
                const previousByUrl = new Map(previousChapters.map((chapter) => [normalizeChapterUrlKey(chapter && chapter.url), chapter]));
                const refreshed = await loadChapterList();
                if (previousChapters[0]?.contentVariant !== refreshed.chapters[0]?.contentVariant) {
                    pendingResumeData = null;
                    pendingResumeTaskId = null;
                }
                chapters = refreshed.chapters.map((chapter) => {
                    const previous = previousByUrl.get(normalizeChapterUrlKey(chapter && chapter.url));
                    return previous && previous.contentVariant === chapter.contentVariant
                        ? Object.assign({}, previous, chapter) : chapter;
                });
                vipChapters = refreshed.vipChapters;
                chaptersDownloaded.splice(0, chaptersDownloaded.length, ...chapters.filter((chapter) => chapter && (chapter.contentRaw || chapter.content)));
                updateMainProgress(chaptersDownloaded.length, chapters.length);
                initializeChapterPicker();
            },
            'Đã lấy lại danh sách chương.'
        );

        if (!pendingResumeData && !pendingResumeTaskId && !options.resumeRequest) {
            const resumeCandidate = await findDownloadResumeCandidateForCurrentPage(chapters[0]?.contentVariant);
            if (resumeCandidate) {
                const shouldUseResume = await requestNovelDownloaderResumeChoice(resumeCandidate);
                if (shouldUseResume) {
                    pendingResumeTaskId = resumeCandidate.task.id;
                    pendingResumeData = resumeCandidate.data;
                    console.log(`[ND] User chọn nạp dữ liệu tải dở task ${pendingResumeTaskId}: ${resumeCandidate.loadedCount}/${resumeCandidate.total} chương đã có nội dung.`);
                } else {
                    console.log(`[ND] User chọn tải mới, bỏ qua dữ liệu tải dở task ${resumeCandidate.task.id}.`);
                }
            }
        }

        if (pendingResumeData && Array.isArray(pendingResumeData.chapters) && pendingResumeData.chapters.length) {
            const resumeSourceUrl = normalizeDownloadResumeUrl(pendingResumeData.sourceUrl || (options.resumeRequest && options.resumeRequest.task && options.resumeRequest.task.sourceUrl));
            const currentResumeUrl = normalizeDownloadResumeUrl(window.location.href);
            if (!matchesContentVariant(pendingResumeData.chapters, chapters[0]?.contentVariant)) {
                ndShowToast(ndText('Bỏ qua dữ liệu tải dở vì khác bản truyện.'), 'warning', 3500);
                pendingResumeData = null;
                pendingResumeTaskId = null;
            } else if (resumeSourceUrl && resumeSourceUrl !== currentResumeUrl) {
                console.warn(`[ND] Bỏ qua dữ liệu tải dở vì URL nguồn không khớp. saved=${resumeSourceUrl}, current=${currentResumeUrl}`);
                ndShowToast(ndText('Bỏ qua dữ liệu tải dở vì không cùng URL truyện.'), 'warning', 3500);
                pendingResumeData = null;
                pendingResumeTaskId = null;
            }
        }

        if (pendingResumeData && Array.isArray(pendingResumeData.chapters) && pendingResumeData.chapters.length) {
            Storage.book = Object.assign(Storage.book, pendingResumeData.book || {});
            chapters = mergeResumeChapters(pendingResumeData.chapters, chapters);
            vipChapters = Array.isArray(pendingResumeData.vipChapters) ? pendingResumeData.vipChapters.slice() : vipChapters;
            chaptersDownloaded.splice(0, chaptersDownloaded.length, ...chapters.filter(chapter => chapter.contentRaw || chapter.content));
            container.find('[name="limit"]>[name="range"]').val('');
            container.find('[name="limit"]>[name="batch"]').val('');
            for (const name of ['title', 'writer', 'intro', 'cover']) {
                container.find(`[name="info"] [name="${name}"]`).first().val(Storage.book[name] || '');
            }
            console.log(`[ND] Đã nạp dữ liệu tiếp tục task ${pendingResumeTaskId}: ${chaptersDownloaded.length}/${chapters.length} chương đã có nội dung.`);
            ndShowToast(ndText('Tiếp tục tải: đã có {0} chương.', `${chaptersDownloaded.length}/${chapters.length}`), 'info', 3000);
        }
        updateMainProgress(chaptersDownloaded.length, chapters.length);
        initializeChapterPicker();

        container.find('input,select,textarea').attr('disabled', null);
        container.find('input,select,textarea').filter('[raw-disabled="disabled"]').attr('raw-disabled', null).attr('disabled', 'disabled');
        container.find('[name="refresh-info"],[name="refresh-chapters"]').prop('disabled', false);
        syncConsoleButtons();

        container.find('[name="rememberDownloadDir"]').prop('checked', !!Config.rememberDownloadDir);

        if (Storage.debug.book) console.log(Storage.book);
    }

    // ============================================================================
    // Bootstrap & Entry Points
    // ============================================================================

    async function getPendingResumeRequest() {
        if (!TaskManager || typeof TaskManager.peekResumeRequestForUrl !== 'function') return null;
        try {
            return await TaskManager.peekResumeRequestForUrl(window.location.href);
        } catch (error) {
            console.warn('[ND] Không thể đọc yêu cầu tiếp tục:', error);
            return null;
        }
    }

    async function openNovelDownloaderUiFromEntry() {
        const resumeRequest = await getPendingResumeRequest();
        init();
        await showUI({ resumeRequest });
        updateNovelDownloaderLauncherVisibility();
    }


    const trigger = $('<div class="novel-downloader-trigger" style="position:fixed;top:0px;left:0px;width:1px;height:100%;z-index:999999;background:transparent;pointer-events:auto;"></div>').on({
        dblclick() {
            openNovelDownloaderUiFromEntry();
        },
    });
    (getNovelDownloaderUIRoot(true) || document.body).appendChild(trigger[0]);

    GM_registerMenuCommand("Download Novel", () => {
        openNovelDownloaderUiFromEntry();
    }, 'N');
    GM_registerMenuCommand(ndText('Quản lý tải xuống'), () => {
        openNovelDownloaderManagerUi();
    }, 'S');

    getPendingResumeRequest().then((resumeRequest) => {
        if (resumeRequest) openNovelDownloaderUiFromEntry();
    });
    window.addEventListener('resize', updateNovelDownloaderLauncherVisibility);
    updateNovelDownloaderLauncherVisibility();

    // ============================================================================
    // Output Builders
    // ============================================================================

    const ND_DOWNLOAD_PROJECT_NAME = 'Novel Downloader 5';
    const ND_DOWNLOAD_PROJECT_URL = 'https://github.com/BaoBao666888/Novel-Downloader5';
    const getDownloadCredit = () => ({
        projectName: ND_DOWNLOAD_PROJECT_NAME,
        projectUrl: ND_DOWNLOAD_PROJECT_URL,
        scriptVersion: getNovelDownloaderScriptVersion(),
        maintainer: 'QB / BaoBao',
        sourceUrl: window.location.href,
    });
    const escapeDownloadXml = (value) => $('<div>').text(String(value || '')).html();
    const getDownloadCreditLines = (credit) => [
        `Tạo bởi ${credit.projectName} v${credit.scriptVersion} (${credit.maintainer}) | ${credit.projectUrl} | Nguồn: ${credit.sourceUrl}`,
    ];
    const ND_EPUB_STYLESHEET = [
        'html { color-scheme: light dark; }',
        'body { margin: 5%; line-height: 1.72; text-align: justify; font-family: serif; letter-spacing: 0; }',
        'h1, h2, h3 { text-align: center; line-height: 1.35; page-break-after: avoid; }',
        'h1 { font-size: 1.65em; margin: 1.2em 0 .7em; }',
        'h2 { font-size: 1.2em; margin: .7em 0 1.2em; font-weight: normal; }',
        'h3 { font-size: 1.25em; margin: .8em 0 1.5em; }',
        'p { margin: .55em 0; text-indent: 2em; }',
        'img { display: block; max-width: 100%; max-height: 90vh; height: auto; margin: 1em auto; }',
        '.cover-page { text-align: center; page-break-after: always; }',
        '.cover-page img { max-height: 72vh; margin: 1.5em auto; }',
        '.book-intro { white-space: pre-wrap; text-align: left; }',
        '.chapter-content { white-space: pre-line; }',
        '.nd-credit { margin-top: 2em; padding-top: .8em; border-top: 1px solid #999; font-size: .78em; color: #666; text-align: left; }',
        'nav ol { padding-left: 1.5em; }',
        'nav li { margin: .45em 0; }',
        'a { color: inherit; text-decoration: none; }'
    ].join('\n');

    function getEpubImageMeta(blob, fallback = 'image/jpeg') {
        const mime = String(blob && blob.type || fallback).split(';')[0].toLowerCase();
        const known = {
            'image/jpeg': 'jpg',
            'image/jpg': 'jpg',
            'image/png': 'png',
            'image/gif': 'gif',
            'image/svg+xml': 'svg',
            'image/webp': 'webp'
        };
        return { mime: known[mime] ? (mime === 'image/jpg' ? 'image/jpeg' : mime) : fallback, extension: known[mime] || 'jpg' };
    }

    function serializeEpubFragment(content) {
        const holder = document.createElement('div');
        holder.className = 'chapter-content';
        holder.innerHTML = String(content || '').replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');
        holder.querySelectorAll('script,style,iframe,noscript').forEach((node) => node.remove());
        return new XMLSerializer().serializeToString(holder);
    }

    const downloadTo = {
        debug: async (chapters) => { // TODO
            console.log(chapters);
        },
        text: async (chapters) => {
            let order = 0;
            const title = Storage.book.title || Storage.book.chapters[0].title;
            const writer = Storage.book.writer || 'novelDownloader';

            let all = [
                `Tên sách: ${title}`,
                Storage.book.writer ? `Tác giả: ${writer}` : '',
                Config.includeIntro !== false && Storage.book.intro ? `Giới thiệu: ${Storage.book.intro}` : '',
                Config.reference ? 'Lưu ý trước khi đọc: Cuốn sách này được sản xuất bởi user script NovelDownloader' : '',
                Config.reference ? 'User script được bổ sung và nâng cấp bởi QB. ' : '',
                Config.reference ? `Địa chỉ nguồn: ${window.location.href}` : '',
            ].filter((i) => i);
            all.push('');

            for (let i = 0; i < chapters.length; i++) {
                let { title, content } = chapters[i];
                if (chapters[i].isVolumeHeading) {
                    all.push(title + '\n');
                    continue;
                }
                order++;
                if (Config.titleRename) {
                    title = Config.titleRename.replace(/\{(.*?)\}/g, (all, group1) => {
                        if (group1 === 'title') return title;
                        if (group1 === 'order') return String(order);
                        return all;
                    });
                }
                all.push(`${title}\n${content || ''}\n`);
            }
            all = all.join('\n');
            const blob = new window.Blob([all], {
                type: 'text/plain;charset=utf-8',
            });
            download(blob, `${title}__${writer}.txt`);
        },
        epub: async (chapters, options = {}) => {
            const epubVersion = String(options.epubVersion || '2') === '3' ? '3' : '2';
            const orderWidth = String(Math.max(chapters.length, 1)).length;
            const title = Storage.book.title || chapters[0]?.title || 'Novel Downloader';
            const writer = Storage.book.writer || 'novelDownloader';
            const language = $('html').attr('xml:lang') || $('html').attr('lang') || 'zh-CN';
            const credit = getDownloadCredit();
            const creditSummary = getDownloadCreditLines(credit)[0];
            const sourceUrl = window.location.href;
            const identifier = `urn:uuid:${window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : `nd-${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
            const modified = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
            const introText = String(Storage.book.intro || '').trim();
            const description = [introText, Config.reference ? creditSummary : ''].filter(Boolean).join(' | ');

            let cover = Storage.book.coverBlob;
            if (!cover && Storage.book.cover) {
                try {
                    const response = await xhr.sync(Storage.book.cover, null, {
                        responseType: 'arraybuffer',
                        timeout: Config.timeout * 10,
                    });
                    const typeMatch = String(response.responseHeaders || '').match(/content-type:\s*([^;\r\n]+)/i);
                    cover = new window.Blob([response.response], { type: typeMatch ? typeMatch[1] : 'image/jpeg' });
                    Storage.book.coverBlob = cover;
                } catch (error) {
                    console.warn('[ND EPUB] Không tải được bìa gốc, dùng bìa tạo tự động:', error);
                }
            }
            if (!cover) cover = await getCover(title);
            const coverMeta = getEpubImageMeta(cover);
            const coverName = `cover.${coverMeta.extension}`;

            const imageAssets = [];
            const preparedContents = [];
            for (const chapter of chapters) {
                const contentDom = $('<div>').html(chapter.content || '');
                for (const imageNode of contentDom.find('img').toArray()) {
                    const rawUrl = $(imageNode).attr('src') || $(imageNode).attr('data-src') || '';
                    if (!rawUrl) continue;
                    let absoluteUrl;
                    try {
                        absoluteUrl = new URL(rawUrl, chapter.url || sourceUrl).href;
                    } catch (error) {
                        console.warn(`[ND EPUB] Bỏ qua URL ảnh không hợp lệ: ${rawUrl}`);
                        $(imageNode).remove();
                        continue;
                    }
                    let asset = imageAssets.find((item) => item.url === absoluteUrl);
                    if (!asset) {
                        try {
                            const response = await xhr.sync(absoluteUrl, null, {
                                responseType: 'arraybuffer',
                                timeout: Config.timeout * 10,
                            });
                            const typeMatch = String(response.responseHeaders || '').match(/content-type:\s*([^;\r\n]+)/i);
                            const blob = new window.Blob([response.response], { type: typeMatch ? typeMatch[1] : 'image/jpeg' });
                            const meta = getEpubImageMeta(blob);
                            const number = String(imageAssets.length + 1).padStart(4, '0');
                            asset = { id: `image-${number}`, name: `image-${number}.${meta.extension}`, url: absoluteUrl, blob, mime: meta.mime };
                            imageAssets.push(asset);
                        } catch (error) {
                            console.warn(`[ND EPUB] Bỏ qua ảnh không tải được: ${absoluteUrl}`, error);
                        }
                    }
                    if (asset) {
                        $(imageNode)
                            .attr('src', `../Images/${asset.name}`)
                            .attr('alt', $(imageNode).attr('alt') || '')
                            .removeAttr('srcset data-src data-original loading');
                    } else {
                        $(imageNode).remove();
                    }
                }
                preparedContents.push(contentDom.html() || '');
            }

            const files = {
                'META-INF/container.xml': '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
                'OEBPS/Styles/stylesheet.css': ND_EPUB_STYLESHEET,
                [`OEBPS/Images/${coverName}`]: cover,
            };

            const xhtmlPage = (pageTitle, body) => epubVersion === '3'
                ? `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${escapeDownloadXml(language)}" xml:lang="${escapeDownloadXml(language)}"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/><title>${escapeDownloadXml(pageTitle)}</title><link rel="stylesheet" type="text/css" href="../Styles/stylesheet.css"/></head><body>${body}</body></html>`
                : `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd"><html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escapeDownloadXml(language)}"><head><meta http-equiv="Content-Type" content="application/xhtml+xml; charset=UTF-8"/><title>${escapeDownloadXml(pageTitle)}</title><link rel="stylesheet" type="text/css" href="../Styles/stylesheet.css"/></head><body>${body}</body></html>`;

            files['OEBPS/Text/cover.xhtml'] = xhtmlPage(title, [
                '<div class="cover-page">',
                `<img src="../Images/${coverName}" alt="${escapeDownloadXml(title)}"/>`,
                `<h1>${escapeDownloadXml(title)}</h1>`,
                Storage.book.writer ? `<h2>${escapeDownloadXml(writer)}</h2>` : '',
                '</div>'
            ].filter(Boolean).join(''));
            if (introText) {
                files['OEBPS/Text/intro.xhtml'] = xhtmlPage('Giới thiệu', [
                    '<div><h1>Giới thiệu</h1>',
                    `<div class="book-intro">${escapeDownloadXml(introText)}</div>`,
                    Config.reference ? `<div class="nd-credit">${escapeDownloadXml(creditSummary)}</div>` : '',
                    '</div>'
                ].filter(Boolean).join(''));
            }

            const chapterManifest = [];
            const chapterSpine = [];
            const tocItems = [];
            const ncxItems = [];
            const ncxChapterStart = introText ? 4 : 3;
            chapters.forEach((chapter, index) => {
                const order = String(index + 1).padStart(orderWidth, '0');
                const chapterId = `chapter-${order}`;
                const chapterFile = `${chapterId}.xhtml`;
                const chapterTitle = String(chapter.title || `Chương ${index + 1}`).trim();
                files[`OEBPS/Text/${chapterFile}`] = xhtmlPage(chapterTitle, `<div><h3>${escapeDownloadXml(chapterTitle)}</h3>${serializeEpubFragment(preparedContents[index])}</div>`);
                chapterManifest.push(`<item id="${chapterId}" href="Text/${chapterFile}" media-type="application/xhtml+xml"/>`);
                chapterSpine.push(`<itemref idref="${chapterId}"/>`);
                // toc.xhtml shares the chapter directory. The OPF and NCX are one level above.
                tocItems.push(`<li><a href="${chapterFile}">${escapeDownloadXml(chapterTitle)}</a></li>`);
                ncxItems.push(`<navPoint id="nav-${index + ncxChapterStart}" playOrder="${index + ncxChapterStart}"><navLabel><text>${escapeDownloadXml(chapterTitle)}</text></navLabel><content src="Text/${chapterFile}"/></navPoint>`);
            });

            const tocEntries = [introText ? '<li><a href="intro.xhtml">Giới thiệu</a></li>' : '', ...tocItems].join('');
            const navBody = epubVersion === '3'
                ? `<nav epub:type="toc" id="toc"><h1>Mục lục</h1><ol>${tocEntries}</ol></nav><nav epub:type="landmarks" hidden="hidden"><ol><li><a epub:type="cover" href="cover.xhtml">Bìa</a></li><li><a epub:type="toc" href="toc.xhtml">Mục lục</a></li></ol></nav>`
                : `<div id="toc"><h1>Mục lục</h1><ol>${tocEntries}</ol></div>`;
            files['OEBPS/Text/toc.xhtml'] = xhtmlPage('Mục lục', navBody);

            const imageManifest = imageAssets.map((asset) => `<item id="${asset.id}" href="Images/${asset.name}" media-type="${asset.mime}"/>`);
            imageAssets.forEach((asset) => { files[`OEBPS/Images/${asset.name}`] = asset.blob; });
            const commonMetadata = [
                '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">',
                `<dc:identifier id="BookId">${escapeDownloadXml(identifier)}</dc:identifier>`,
                `<dc:title>${escapeDownloadXml(title)}</dc:title>`,
                `<dc:creator>${escapeDownloadXml(writer)}</dc:creator>`,
                `<dc:language>${escapeDownloadXml(language)}</dc:language>`,
                `<dc:publisher>${escapeDownloadXml(credit.projectName)}</dc:publisher>`,
                `<dc:description>${escapeDownloadXml(description)}</dc:description>`,
                `<dc:source>${escapeDownloadXml(sourceUrl)}</dc:source>`,
                `<dc:date>${modified}</dc:date>`,
                Config.reference ? `<dc:rights>${escapeDownloadXml(creditSummary)}</dc:rights>` : '',
                epubVersion === '3' ? `<meta property="dcterms:modified">${modified}</meta>` : '<meta name="cover" content="cover-image"/>',
                '</metadata>'
            ].filter(Boolean).join('');
            const manifest = [
                '<manifest>',
                epubVersion === '2' ? '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>' : '',
                `<item id="nav" href="Text/toc.xhtml" media-type="application/xhtml+xml"${epubVersion === '3' ? ' properties="nav"' : ''}/>` ,
                '<item id="cover" href="Text/cover.xhtml" media-type="application/xhtml+xml"/>',
                introText ? '<item id="intro" href="Text/intro.xhtml" media-type="application/xhtml+xml"/>' : '',
                '<item id="stylesheet" href="Styles/stylesheet.css" media-type="text/css"/>',
                `<item id="cover-image" href="Images/${coverName}" media-type="${coverMeta.mime}"${epubVersion === '3' ? ' properties="cover-image"' : ''}/>` ,
                ...imageManifest,
                ...chapterManifest,
                '</manifest>'
            ].filter(Boolean).join('');
            const spine = `<spine${epubVersion === '2' ? ' toc="ncx"' : ''}><itemref idref="cover"/>${introText ? '<itemref idref="intro"/>' : ''}<itemref idref="nav"/>${chapterSpine.join('')}</spine>`;
            const guide = epubVersion === '2' ? '<guide><reference type="cover" title="Bìa" href="Text/cover.xhtml"/><reference type="toc" title="Mục lục" href="Text/toc.xhtml"/></guide>' : '';
            files['OEBPS/content.opf'] = `<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="${epubVersion}.0" unique-identifier="BookId">${commonMetadata}${manifest}${spine}${guide}</package>`;

            if (epubVersion === '2') {
                const tocPlayOrder = introText ? 3 : 2;
                files['OEBPS/toc.ncx'] = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE ncx PUBLIC "-//NISO//DTD ncx 2005-1//EN" "http://www.daisy.org/z3986/2005/ncx-2005-1.dtd"><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${escapeDownloadXml(identifier)}"/><meta name="dtb:depth" content="1"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head><docTitle><text>${escapeDownloadXml(title)}</text></docTitle><navMap><navPoint id="nav-1" playOrder="1"><navLabel><text>Bìa</text></navLabel><content src="Text/cover.xhtml"/></navPoint>${introText ? '<navPoint id="nav-2" playOrder="2"><navLabel><text>Giới thiệu</text></navLabel><content src="Text/intro.xhtml"/></navPoint>' : ''}<navPoint id="nav-toc" playOrder="${tocPlayOrder}"><navLabel><text>Mục lục</text></navLabel><content src="Text/toc.xhtml"/></navPoint>${ncxItems.join('')}</navMap></ncx>`;
            }

            const zip = new JSZip();
            zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
            Object.entries(files).forEach(([name, content]) => zip.file(name, content));
            const file = await zip.generateAsync({
                type: 'blob',
                compression: 'DEFLATE',
                compressionOptions: { level: 9 },
            });
            download(file, `${title}__${writer}.epub`);
        },
        zip: async (chapters) => {
            const { length } = String(chapters.length);
            const title = Storage.book.title || Storage.book.chapters[0].title;
            const writer = Storage.book.writer || 'novelDownloader';
            const credit = getDownloadCredit();

            const files = {};
            files[`${String(0).padStart(length, '0')}-Thong-tin-truyen.txt`] = [
                `Tên sách: ${title}`,
                Storage.book.writer ? `Tác giả: ${Storage.book.writer}` : '',
                Config.includeIntro !== false && Storage.book.intro ? `Giới thiệu: ${Storage.book.intro}` : '',
                ...(Config.reference ? getDownloadCreditLines(credit) : []),
            ].filter((i) => i).join('\n');

            for (let i = 0; i < chapters.length; i++) {
                const { title, content } = chapters[i];
                //files[`${String(i + 1).padStart(length, '0')}-${title.replace(/[\\/:*?"<>|]/g, '-')}.txt`] = content;
                files[`${String(i + 1).padStart(length, '0')}-${title.replace(/[\\/:*?"<>|]/g, '-')}.txt`] = title + "\n" + content;
            }

            const zip = new JSZip();
            for (const file in files) {
                zip.file(file, files[file]);
            }
            const file = await zip.generateAsync({
                type: 'blob',
                compression: 'DEFLATE',
                compressionOptions: {
                    level: 9,
                },
            });
            download(file, `${title}__${writer}.zip`);
        },
    };

    /** @name getFromRule
    * @param {string | function} value
    * @param {object | function} argsString 当为function时，参数为value
    * @param {array} argsFunction
  */
    async function getFromRule(value, argsString = {}, argsFunction = [], defaultValue) {
        argsFunction = [].concat(argsFunction);
        let returnValue;

        if (typeof argsString !== 'function') {
            argsString = {
                attr: 'text',
                document,
                allElement: false,
                ...argsString,
            };
        }
        if (typeof argsString.document === 'string') {
            try {
                argsString.document = new window.DOMParser().parseFromString(argsString.document, 'text/html');
            } catch (error) {
                console.error(error);
            }
        }

        if (typeof value === 'string' && typeof argsString !== 'function') {
            const args = argsString;
            argsString = () => {
                const elem = $(value, args.document || document);
                if (args.allElement) {
                    return elem.toArray().map((i) => (args.attr === 'html' ? $(i).html() : args.attr === 'text' ? $(i).text() : $(i).attr(args.attr) || $(i).prop(args.attr)));
                }
                return args.attr === 'html' ? elem.eq(0).html() : args.attr === 'text' ? elem.eq(0).text() : elem.eq(0).attr(args.attr) || elem.eq(0).prop(args.attr);
            };
        }
        if (typeof value === 'string') {
            returnValue = await argsString(value);
        } else if (typeof value === 'function') {
            try {
                returnValue = await value(argsString.document || document, ...argsFunction);
            } catch (error) {
                console.error(error);
            }
        }
        returnValue = returnValue !== null && returnValue !== undefined ? returnValue : defaultValue;
        return returnValue;
    }

    function resolveExportChapterTitle(readerTitle, catalogTitle, pageTitle, bookTitle) {
        const catalog = String(catalogTitle || '').trim();
        const title = String(readerTitle || '').trim() || catalog || String(pageTitle || '').trim();
        const book = String(bookTitle || '').trim();
        if (!book || !title.startsWith(book)) return title;
        return title.slice(book.length).trim() || (catalog !== book && catalog) || title;
    }

    function extractChapterContent(selector, doc, ignoreEmpty = false) {
        let elems = $(selector, doc);
        if (ignoreEmpty) elems = elems.not(':emptyHuman');
        if (!elems.length) throw new Error(`Không tìm thấy nội dung chương với bộ chọn: ${selector}`);
        if (elems.length > 1) {
            elems = elems.filter((i, elem) => !elems.not(elem).toArray().some((other) => $(elem).find(other).length));
        }
        return elems.toArray().map((elem) => $(elem).html()).join('\n');
    }

    async function processChapterContentForOutput(rawContent, rule = Storage.rule, format = 'text') {
        const activeRule = rule || Storage.rule || Rule;
        let content = String(rawContent || '');
        if (!content) return '';

        if (activeRule.elementRemove || Config.useCommon) {
            if (Storage.debug.content) debugger;
            const elem = $('<div>').html(content);
            if (activeRule.elementRemove) {
                $(`${activeRule.elementRemove},script,style,iframe`, elem).remove();
            } else if (Config.useCommon) {
                $(`${Rule.elementRemove},script,style,iframe`, elem).remove();
            }
            content = elem.html() || '';
        }

        if (Config.format) {
            content = html2Text(content, activeRule.contentReplace);
            if (['text', 'zip'].includes(format)) content = $('<div>').html(content).text();
            content = content.replace(/^\s+/mg, '').trim();
            if (Config.removeEmptyLine === 'auto') {
                const parts = content.split(/\n{2,}/);
                const keepParagraphBreaks = parts.some((part) => part.includes('\n'));
                content = keepParagraphBreaks
                    ? content.replace(/\n{3,}/g, '\n\n')
                    : content.replace(/\n+/g, '\n');
            } else if (Config.removeEmptyLine === 'remove') {
                content = content.replace(/\n+/g, '\n');
            } else if (Config.removeEmptyLine === 'keep') {
                content = content.replace(/\n{3,}/g, '\n\n');
            }
            content = content.replace(/^/gm, '\u3000\u3000');
        }
        if (Config.language) content = tranStr(content, Config.language === 'tc');
        return content;
    }

    // ============================================================================
    // Text Conversion & Cover Helpers
    // ============================================================================

    function html2Text(text = '', specialDict = []) { // TODO 需要优化
        const dict = (specialDict || []).concat([
            [/<\/p>(\s*)<p(\s+.*?)?>/gi, '\n'],
            [/<\/p>|<p(\s+.*?)?>/gi, '\n'],
            [/<br\s*\/?>/gi, '\n'],
            [/<(\w+)&nbsp;/g, '&lt;$1&nbsp;'],
            [/(\S)<(div)/g, '$1\n<$2'],
            [/<\/(div)>(\S)/g, '</$1>\n$2'],
        ]).filter((i) => typeof i === 'object' && i instanceof Array && i.length).map((i) => {
            const arr = i;
            if (typeof arr[0] === 'string') arr[0] = new RegExp(arr[0], 'gi');
            if (typeof arr[1] === 'undefined') arr[1] = '';
            return arr;
        });
        return replaceWithDict(text, dict).trim();
    }
    function replaceWithDict(text = '', dict = []) {
        let replace = dict.find((i) => text.match(i[0]));
        let replaceLast = null;
        let textLast = null;
        while (replace) {
            if (replace === replaceLast && textLast === text) {
                console.error(`novelDownloader: 替换文本陷入死循环\n替换规则: ${replace}`);
                dict.splice(dict.indexOf(replace), 1);
            }
            textLast = text;
            text = text.replace(replace[0], replace[1] || '');
            replaceLast = replace;
            replace = dict.find((i) => text.match(i[0]));
        }
        return text;
    }
    function getCover(txt) {
        const fontSize = 20;
        const width = 180;
        const height = 240;
        const color = '#000';
        const lineHeight = 10;
        /// ////////
        const maxlen = width / fontSize - 2;
        const txtArray = txt.split(new RegExp(`(.{${maxlen}})`));
        let i = 1;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.fillStyle = color;
        context.strokeRect(0, 0, width, height);
        context.font = `${fontSize}px sans-serif`;
        context.textBaseline = 'top';
        let fLeft,
            fTop;
        for (let j = 0; j < txtArray.length; j++) {
            if (txtArray[j] === '') continue;
            fLeft = fontSize * ((maxlen - txtArray[j].length) / 2 + 1);
            fTop = fontSize / 4 + fontSize * i + lineHeight * i;
            context.fillText(txtArray[j], fLeft, fTop, canvas.width);
            context.fillText('\n', fLeft, fTop, canvas.width);
            i++;
        }
        return new Promise((resolve, reject) => {
            canvas.toBlob((blob) => {
                resolve(blob);
            });
        });
    }
    function waitInMs(time) {
        return new Promise((resolve, reject) => {
            setTimeout(() => {
                resolve();
            }, time);
        });
    }
    function waitFor(event, timeout) {
        return new Promise((resolve, reject) => {
            const now = new Date().getTime();
            let id;
            id = setInterval(() => {
                if (new Date().getTime() - now >= timeout) {
                    if (id) clearInterval(id);
                    id = null;
                    resolve(false);
                } else if (event()) {
                    if (id) clearInterval(id);
                    id = null;
                    resolve(true);
                }
            }, 200);
        });
    }

    // ============================================================================
    // File Save & Dialog Helpers
    // ============================================================================

    async function showCustomConfirm(message, buttons, options = {}) {
        const uiRoot = getNovelDownloaderUIRoot(true) || document.body;
        // Tạo style nếu chưa có
        if (!uiRoot.querySelector('#nd-custom-confirm-style')) {
            const style = document.createElement('style');
            style.id = 'nd-custom-confirm-style';
            style.textContent = `
                :host{all:initial;display:block;position:fixed;inset:0;z-index:2147483647;pointer-events:none;font-family:Arial,sans-serif;}
                *,*:before,*:after{box-sizing:border-box;}
                .nd-confirm-overlay { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 1000000; display: flex; align-items: center; justify-content: center; pointer-events:auto; }
                .nd-confirm-box { background: white; padding: 25px; border-radius: 8px; box-shadow: 0 5px 15px rgba(0,0,0,0.3); text-align: center; max-width: 400px; font-family: sans-serif; }
                .nd-confirm-message { margin-bottom: 20px; font-size: 16px; color: #333; white-space: pre-line; }
                .nd-confirm-buttons button { border: none; padding: 10px 18px; margin: 0 8px; border-radius: 5px; cursor: pointer; font-size: 14px; font-weight: bold; }
                .nd-confirm-buttons button.primary { background-color: #e74c3c; color: white; }
                .nd-confirm-buttons button.secondary { background-color: #3498db; color: white; }
                .nd-confirm-buttons button.safe { background-color: #15803d; color: white; }
                .nd-confirm-buttons button.default { background-color: #bdc3c7; color: #2c3e50; }
            `;
            uiRoot.appendChild(style);
        }

        return new Promise(resolve => {
            const overlay = document.createElement('div');
            overlay.className = 'nd-confirm-overlay';

            const box = document.createElement('div');
            box.className = 'nd-confirm-box';

            const msg = document.createElement('div');
            msg.className = 'nd-confirm-message';
            msg.textContent = message;

            const btnContainer = document.createElement('div');
            btnContainer.className = 'nd-confirm-buttons';

            const buttonClasses = options.buttonClasses || ['primary', 'secondary', 'default'];
            buttons.forEach((btnText, index) => {
                const btn = document.createElement('button');
                btn.textContent = ndText(btnText);
                btn.className = buttonClasses[index] || 'default';
                btn.onclick = () => {
                    overlay.remove();
                    resolve(btnText.toLowerCase());
                };
                btnContainer.appendChild(btn);
            });

            box.appendChild(msg);
            box.appendChild(btnContainer);
            overlay.appendChild(box);
            uiRoot.appendChild(overlay);
        });
    }

    async function download(content, name, force) {
        const lastDownload = Storage.lastDownload || {};
        const time = new Date().getTime();
        if (!force && time - lastDownload.time <= 5 * 1000 &&
            lastDownload.size === content.size && lastDownload.type === content.type &&
            lastDownload.name === name) { // 5秒内重复下载
            return;
        }
        Storage.lastDownload = {
            time,
            size: content.size,
            type: content.type,
            name,
        };

        await fileSave.saveContent({
            content,
            name,
            dirHandle: Storage.downloadDirHandle,
            confirmOverwrite: (fileName) => showCustomConfirm(
                ndText('Tệp "{0}" đã tồn tại. Bạn muốn làm gì?', fileName),
                ['Ghi đè', 'Đổi tên', 'Hủy']
            ),
            toast: ndShowToast,
            translate: ndText,
            saveAsFallback: saveAs
        });
    }

    $.expr[':'].emptyHuman = function (elem) {
        return $(elem).children().length === 0 && (elem.textContent || elem.innerText || $(elem).text() || '').trim() === '';
    };
    $.expr[':'].hiddenHuman = function (elem) {
        return $(elem).css('display') === 'none' || $(elem).css('visibility') === 'hidden' || $(0).css('opacity') === '0';
    };
    $.expr[':'].visibleHuman = function (elem) {
        return !$(elem).is(':hiddenHuman');
    };
    $.expr[':'].nochild = function (elem) {
        return $(elem).children().length === 0;
    };
    $.expr[':'].minsize = function (elem, index, meta, stack) {
        return (elem.textContent || elem.innerText || $(elem).text() || '').trim().length >= meta[3];
    };
    $.expr[':'].maxsize = function (elem, index, meta, stack) {
        return (elem.textContent || elem.innerText || $(elem).text() || '').trim().length <= meta[3];
    };
    $.expr[':'].regexp = function (elem, index, meta, stack) {
        return !!(elem.textContent || elem.innerText || $(elem).text() || '').match(new RegExp(meta[3], 'i'));
    };
}());
