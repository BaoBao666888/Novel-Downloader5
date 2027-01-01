/* eslint-env browser */
// ==UserScript==
// @name        novelDownloaderVietSub
// @description Menu Download Novel hoặc nhấp đúp vào cạnh trái của trang để hiển thị bảng điều khiển
// @version     3.5.448.49
// @author      dodying | BaoBao
// @namespace   https://github.com/BaoBao666888/Novel-Downloader5
// @supportURL  https://github.com/BaoBao666888/Novel-Downloader5/issues
// @icon        https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/Logo.png
// @downloadURL https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/novelDownloaderVietSub.user.js
// @updateURL   https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/novelDownloaderVietSub.user.js
// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/nd-trusted-types.js?v=1.0.0
// @require     https://cdnjs.cloudflare.com/ajax/libs/jquery/3.1.0/jquery.js

// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/nd-ui-theme.js?v=1.2.0
// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/download-vietnamese.js?v=1.3.9
// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/nd-console-panel.js?v=1.0.10
// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/nd-download-manager.js?v=1.0.16
// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/nd-file-save.js?v=1.0.3
// @require     https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/tools/nd-rule-editor/nd-rule-editor.js?v=1.1.6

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
// @grant       GM_deleteValue
// @grant       GM_listValues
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

    // @nd-build:i18n

    let uiLanguage = resolveUiLanguage(GM_getValue('config', {}).uiLanguage);

    function ndText(source, ...args) {
        const text = uiMessages.get(source)?.[['en', 'zh', 'vi'].indexOf(uiLanguage)] ?? source;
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
    const ND_DEBUG_BRIDGE_CLIENT_URL = 'http://127.0.0.1:17888/nd-debug-bridge.js?v=1.3.3';
    const ND_RULE_EDITOR_CLIENT_URL = 'http://127.0.0.1:17888/nd-rule-editor.js';
    const ND_RULE_EDITOR_REMOTE_URL = 'https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/tools/nd-rule-editor/nd-rule-editor.js?v=1.1.6';
    const ND_SUPPORTED_SITES_REMOTE_URL = 'https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/src/rules/supported-sites.json?v=1';
    const ND_SUPPORTED_SITES_CACHE_KEY = 'ND_SUPPORTED_SITES_CACHE_V1';
    function getNovelDownloaderUIRoot(create = false) {
        if (typeof window.__novelDownloaderGetUIRoot === 'function') {
            return window.__novelDownloaderGetUIRoot(create);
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
    function ensureNovelDownloaderUITheme(root) {
        const theme = window.NDUITheme;
        if (!theme || typeof theme.ensure !== 'function') {
            throw new Error('[ND] nd-ui-theme.js chưa được tải đúng cách.');
        }
        return theme.ensure(root);
    }
    function ensureNovelDownloaderUIStyle(id, css) {
        const root = getNovelDownloaderUIRoot(true) || document.head;
        ensureNovelDownloaderUITheme(root);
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
        throw new Error(ndText('[ND] {0} chưa được tải đúng cách.', 'nd-download-manager.js'));
    }
    const { TaskManager, showManagerUI } = downloadManager;

    const fileSave = window.NDFileSave;
    if (!fileSave || typeof fileSave.saveContent !== 'function') {
        throw new Error(ndText('[ND] {0} chưa được tải đúng cách.', 'nd-file-save.js'));
    }
    const debugBridge = window.NDDebugBridge || null;

    // ============================================================================
    // Floating Launcher & In-Script Documentation
    // ============================================================================

    function getNovelDownloaderScriptVersion() {
        return GM_info && GM_info.script && GM_info.script.version ? GM_info.script.version : '3.5.448.32';
    }

    function docList(items) {
        return `<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
    }

    function getNovelDownloaderGuideHtml() {
        return uiGuide[uiLanguage];
    }

    function getNovelDownloaderChangelogHtml() {
        return uiChangelog.map((release) => {
            const title = release.version ? `v${release.version}` : release.title[uiLanguage];
            return `<h3>${title}</h3>${docList(release[uiLanguage])}`;
        }).join('');
    }

    function ensureNovelDownloaderDocsModal() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderDocsStyle', [
            `#${ND_DOC_MODAL_ID} .nd-window-body{font-size:14px;line-height:1.6;}`,
            `#${ND_DOC_MODAL_ID} h3{margin:22px 0 8px;font-size:15px;}`,
            `#${ND_DOC_MODAL_ID} h3:first-child{margin-top:0;}`,
            `#${ND_DOC_MODAL_ID} p{margin:0 0 10px;}`,
            `#${ND_DOC_MODAL_ID} ul{margin:0;padding-left:20px;}`,
            `#${ND_DOC_MODAL_ID} li{margin:5px 0;}`
        ].join(''));
        let modal = root.querySelector(`#${ND_DOC_MODAL_ID}`);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = ND_DOC_MODAL_ID;
            modal.className = 'nd-modal is-top';
            modal.innerHTML = [
                '<section class="nd-window" role="dialog" aria-modal="true">',
                '  <header class="nd-window-head">',
                '    <h2 class="nd-window-title" data-role="title">Hướng dẫn</h2>',
                '    <button type="button" class="nd-close" data-action="close-doc" aria-label="Đóng">×</button>',
                '  </header>',
                '  <div class="nd-window-body" data-role="body"></div>',
                '</section>'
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
                    name: String(site.name || site.siteName || site.ruleName || site.file || ndText('Chưa đặt tên')).trim(),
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
                onerror: () => reject(new Error(ndText('Không thể tải danh sách hỗ trợ.'))),
                ontimeout: () => reject(new Error(ndText('Tải danh sách hỗ trợ quá thời gian chờ.')))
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
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-toolbar{flex:none;display:grid;gap:6px;padding:14px 18px;border-bottom:1px solid var(--nd-ui-line);}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-row{display:grid;gap:5px;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-name{font-size:14px;font-weight:700;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-domains{display:flex;flex-wrap:wrap;gap:5px;}`,
            `#${ND_SUPPORTED_SITES_MODAL_ID} .nd-supported-file{font-family:var(--nd-ui-mono);word-break:break-all;}`
        ].join(''));
        let modal = root.querySelector(`#${ND_SUPPORTED_SITES_MODAL_ID}`);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = ND_SUPPORTED_SITES_MODAL_ID;
            modal.className = 'nd-modal is-top';
            modal.innerHTML = [
                '<section class="nd-window" role="dialog" aria-modal="true" aria-label="Danh sách web hỗ trợ">',
                '  <header class="nd-window-head">',
                '    <h2 class="nd-window-title">Danh sách web hỗ trợ</h2>',
                '    <button type="button" class="nd-close" data-action="close-supported-sites" aria-label="Đóng">×</button>',
                '  </header>',
                '  <div class="nd-supported-toolbar">',
                '    <input data-role="search" autocomplete="off" placeholder="Tìm theo domain hoặc tên rule" aria-label="Tìm theo domain hoặc tên rule">',
                '    <div class="nd-muted" data-role="meta">Đang tải danh sách từ repo...</div>',
                '  </div>',
                '  <div class="nd-window-body">',
                '    <div class="nd-note" data-role="status">Đang tải...</div>',
                '    <div class="nd-list" data-role="list"></div>',
                '  </div>',
                '</section>'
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
                const domains = (site.domains || []).map(domain => `<span class="nd-tag">${ndEscapeHtml(domain)}</span>`).join('');
                return [
                    '<div class="nd-supported-row">',
                    `  <div class="nd-supported-name">${ndEscapeHtml(site.name)}</div>`,
                    `  <div class="nd-supported-domains">${domains || `<span class="nd-tag">${ndText('Chưa rõ domain')}</span>`}</div>`,
                    `  <div class="nd-supported-file nd-muted">${ndEscapeHtml(site.file || site.kind || '')}</div>`,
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

    // i18n-ignore-start: the maintainer reads the issue in Vietnamese.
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
    // i18n-ignore-end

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
        const failedPrefix = ndText('[ND] Tải chương thất bại:');
        const failedLine = logText.split('\n').find((line) => line.includes(failedPrefix)) || '';
        const failedChapter = (failedLine.split(failedPrefix)[1] || '').match(/^ (https?:\/\/\S+)/)?.[1];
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
                    return 'lỗi'; // i18n-ignore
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
                    `Trình duyệt: ${getBrowserLabel()}`, // i18n-ignore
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
            console.warn(ndText('[ND] Không tải được danh sách hỗ trợ để nhận diện website:'), error);
        });
    }

    function ensureNovelDownloaderEpubVersionModal() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderEpubVersionStyle', [
            `#${ND_EPUB_VERSION_MODAL_ID} .nd-epub-version-options{display:grid;grid-template-columns:1fr 1fr;gap:10px;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} [data-version]{display:block;padding:12px 14px;border-color:var(--nd-ui-line-strong);text-align:left;font-size:14px;}`,
            `#${ND_EPUB_VERSION_MODAL_ID} [data-version]:hover{border-color:var(--nd-ui-accent);background:var(--nd-ui-accent-soft);}`,
            `#${ND_EPUB_VERSION_MODAL_ID} [data-version] span{display:block;margin-top:4px;font-weight:400;}`,
            `@media(max-width:480px){#${ND_EPUB_VERSION_MODAL_ID} .nd-epub-version-options{grid-template-columns:1fr;}}`
        ].join(''));
        let modal = root.querySelector(`#${ND_EPUB_VERSION_MODAL_ID}`);
        if (modal) return modal;
        modal = document.createElement('div');
        modal.id = ND_EPUB_VERSION_MODAL_ID;
        modal.className = 'nd-modal is-prompt';
        modal.innerHTML = [
            '<section class="nd-window is-small" role="dialog" aria-modal="true" aria-label="Chọn phiên bản EPUB">',
            '  <header class="nd-window-head"><h2 class="nd-window-title">Chọn phiên bản EPUB</h2></header>',
            '  <div class="nd-window-body is-stack">',
            '    <div>EPUB 2 tương thích rộng với máy đọc cũ. EPUB 3 dùng HTML5 và mục lục nav hiện đại.</div>',
            '    <div class="nd-epub-version-options">',
            '      <button type="button" data-version="2">EPUB 2<span class="nd-muted">Tương thích tốt với thiết bị và ứng dụng cũ.</span></button>',
            '      <button type="button" data-version="3">EPUB 3<span class="nd-muted">Cấu trúc hiện đại, mục lục nav và metadata mới.</span></button>',
            '    </div>',
            '  </div>',
            '  <footer class="nd-window-foot"><button type="button" data-action="cancel">Hủy</button></footer>',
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
            `#${ND_VERIFY_MODAL_ID} .nd-verify-image-row{display:flex;gap:8px;align-items:center;}`,
            `#${ND_VERIFY_MODAL_ID} .nd-verify-image{height:48px;min-width:120px;border:1px solid var(--nd-ui-line);border-radius:var(--nd-ui-radius);background:var(--nd-ui-bg);object-fit:contain;}`,
            `#${ND_VERIFY_MODAL_ID} [data-role="code"]{font-size:16px;}`
        ].join(''));
        let modal = root.querySelector(`#${ND_VERIFY_MODAL_ID}`);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = ND_VERIFY_MODAL_ID;
            modal.className = 'nd-modal is-prompt';
            modal.innerHTML = [
                '<form class="nd-window is-small" role="dialog" aria-modal="true" data-role="form">',
                '  <header class="nd-window-head"><h2 class="nd-window-title" data-role="title">Xác minh truy cập</h2></header>',
                '  <div class="nd-window-body is-stack">',
                '    <div data-role="message"></div>',
                '    <div class="nd-verify-image-row">',
                '      <img class="nd-verify-image" data-role="image" alt="captcha">',
                '      <button type="button" data-action="refresh">Đổi ảnh</button>',
                '    </div>',
                '    <input data-role="code" autocomplete="off" placeholder="Nhập mã trong ảnh" aria-label="Nhập mã trong ảnh">',
                '  </div>',
                '  <footer class="nd-window-foot">',
                '    <button type="button" data-action="cancel">Hủy</button>',
                '    <button type="submit" class="primary">Tiếp tục</button>',
                '  </footer>',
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
                    const error = new Error(ndText('Đã hủy nhập mã xác minh.'));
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
                const error = new Error(ndText('Đã hủy mở cửa sổ xác minh.'));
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
            `#${ND_RESUME_CHOICE_MODAL_ID} .nd-resume-meta{display:grid;gap:4px;padding:10px 12px;border-radius:var(--nd-ui-radius);background:var(--nd-ui-bg-soft);overflow-wrap:anywhere;}`
        ].join(''));
        let modal = root.querySelector(`#${ND_RESUME_CHOICE_MODAL_ID}`);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = ND_RESUME_CHOICE_MODAL_ID;
            modal.className = 'nd-modal is-prompt';
            modal.innerHTML = [
                '<section class="nd-window is-small" role="dialog" aria-modal="true" aria-label="Có dữ liệu tải dở">',
                '  <header class="nd-window-head"><h2 class="nd-window-title">Có dữ liệu tải dở</h2></header>',
                '  <div class="nd-window-body is-stack">',
                '    <div data-role="message"></div>',
                '    <div class="nd-resume-meta">',
                '      <div><b>Sách:</b> <span data-role="book"></span></div>',
                '      <div><b>Tiến độ đã lưu:</b> <span data-role="progress"></span></div>',
                '      <div><b>Nguồn:</b> <span data-role="source"></span></div>',
                '    </div>',
                '  </div>',
                '  <footer class="nd-window-foot">',
                '    <button type="button" data-action="new">Tải mới</button>',
                '    <button type="button" class="primary" data-action="use">Dùng dữ liệu</button>',
                '  </footer>',
                '</section>'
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
            const bookTitle = (data.book && data.book.title) || task.bookTitle || Storage.book.title || document.title || ndText('Chưa có tên sách');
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
            `#${ND_NOTICE_MODAL_ID} [data-role="message"]{white-space:pre-wrap;overflow-wrap:anywhere;}`
        ].join(''));
        let modal = root.querySelector(`#${ND_NOTICE_MODAL_ID}`);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = ND_NOTICE_MODAL_ID;
            modal.className = 'nd-modal is-prompt';
            modal.innerHTML = [
                '<section class="nd-window is-small" role="dialog" aria-modal="true">',
                '  <header class="nd-window-head"><h2 class="nd-window-title" data-role="title">Thông báo</h2></header>',
                '  <div class="nd-window-body" data-role="message"></div>',
                '  <footer class="nd-window-foot"><button type="button" class="primary" data-action="ok">Đã hiểu</button></footer>',
                '</section>'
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
                        reject(new Error(ndText('Debug Bridge server trả HTTP {0}', res.status)));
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
                onerror: () => reject(new Error(ndText('Không tải được Debug Bridge client từ server local.'))),
                ontimeout: () => reject(new Error(ndText('Timeout khi tải Debug Bridge client từ server local.')))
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
                throw new Error(ndText('Debug Bridge client không export đúng API.'));
            }
        } catch (error) {
            alert(ndText('Không mở được Debug Bridge.\n\nChạy server trước:\nnode tools/nd-debug-bridge/server.js\n\nChi tiết: {0}', error.message || error));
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
                console.warn(ndText('[ND] Không auto-load được Debug Bridge:'), error);
            });
    }

    function getNovelDownloaderRuleEditor() {
        return window.NDRuleEditor || null;
    }

    function fetchNovelDownloaderRuleEditorScript(url, timeout = 10000) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout,
                onload: (res) => {
                    if (res.status < 200 || res.status >= 300) {
                        reject(new Error(ndText('{0} trả HTTP {1}', url, res.status)));
                        return;
                    }
                    resolve(res.responseText || res.response || '');
                },
                onerror: () => reject(new Error(ndText('Không tải được {0}', url))),
                ontimeout: () => reject(new Error(ndText('Timeout khi tải {0}', url)))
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
                lastError = new Error(ndText('{0} không export đúng API.', item.url));
            } catch (error) {
                lastError = error;
            }
        }
        throw lastError || new Error(ndText('Không tải được Rule Editor.'));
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
                throw new Error(ndText('Rule Editor không export đúng API.'));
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
                    saveConfig();
                    if (options.container) syncCustomRuleEditorUi(options.container);
                    console.log(ndText('[ND] Đã áp dụng {0}/{1} rule tùy chỉnh từ Rule Editor.', meta.enabledCount || 0, meta.totalCount || 0));
                }
            });
        } catch (error) {
            alert(ndText('Không mở được Rule Editor.\n\nNếu muốn test bằng server local, chạy:\nnode tools/nd-debug-bridge/server.js\n\nChi tiết: {0}', error.message || error));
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
        if (!resumeRequest && isNovelDownloaderMainVisible()) downloadManager.suggestCleanup();
    }

    async function openNovelDownloaderManagerUi() {
        await showManagerUI();
        updateNovelDownloaderLauncherVisibility();
    }

    function ensureNovelDownloaderLauncher() {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('ndNovelDownloaderLauncherStyle', [
            `#${ND_LAUNCHER_ID}{position:fixed;left:18px;top:18px;z-index:var(--nd-ui-z-launcher);display:none;pointer-events:auto;user-select:none;}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-main{height:42px;gap:8px;padding:0 16px 0 10px;border-color:var(--nd-ui-accent);border-radius:99px;background:var(--nd-ui-bg);color:var(--nd-ui-text);box-shadow:var(--nd-ui-shadow-sm);cursor:grab;touch-action:none;white-space:nowrap;}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-main:hover{background:var(--nd-ui-bg-hover);}`,
            `#${ND_LAUNCHER_ID}.is-dragging .nd-launcher-main{cursor:grabbing;}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-menu{display:none;position:absolute;right:0;top:calc(100% + 8px);width:max-content;min-width:100%;flex-direction:column;padding:6px;border-radius:var(--nd-ui-radius-lg);background:var(--nd-ui-bg);box-shadow:var(--nd-ui-shadow);}`,
            `#${ND_LAUNCHER_ID}.is-open .nd-launcher-menu{display:flex;}`,
            `#${ND_LAUNCHER_ID}.opens-up .nd-launcher-menu{top:auto;bottom:calc(100% + 8px);}`,
            `#${ND_LAUNCHER_ID}.opens-right .nd-launcher-menu{right:auto;left:0;}`,
            `#${ND_LAUNCHER_ID} .nd-launcher-menu button{justify-content:flex-start;min-height:38px;border-color:transparent;}`
        ].join(''));
        let launcher = root.querySelector(`#${ND_LAUNCHER_ID}`);
        if (launcher) return launcher;

        launcher = document.createElement('div');
        launcher.id = ND_LAUNCHER_ID;
        launcher.innerHTML = [
            '<button type="button" class="nd-launcher-main" title="Novel Downloader">',
            `  ${window.NDUITheme.LOGO}`,
            '  <span>Novel Downloader</span>',
            '</button>',
            '<div class="nd-launcher-menu">',
            `  <button type="button" data-action="open-main">${window.NDUITheme.icon('download')}<span>Mở giao diện tải</span></button>`,
            `  <button type="button" data-action="open-manager">${window.NDUITheme.icon('queue')}<span>Mở Quản lý tải xuống</span></button>`,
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
                const rect = launcher.getBoundingClientRect();
                launcher.classList.toggle('opens-up', rect.top > window.innerHeight / 2);
                launcher.classList.toggle('opens-right', rect.left < window.innerWidth / 2);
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
        // Bảng tải đã có sẵn lối sang Quản lý tải xuống, ẩn nút nổi để nhường góc cho bảng tiến độ.
        // Màn hình hẹp không còn chỗ trống, nút nổi sẽ đè lên các nút trong bảng đang mở.
        if (mainVisible || (window.innerWidth <= 640 && managerVisible)) {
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
    // Never publish ND APIs on unsafeWindow: every website could call them with the script's permissions.
    window.NDNovelDownloaderUI = novelDownloaderUiApi;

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
    // Bản cũ bật sẵn "Thêm chương sau" và đã lưu lại. Đưa về mặc định mới một lần, sau đó giữ lựa chọn của người dùng.
    if (!savedConfig.addChapterNextReset) {
        delete savedConfig.addChapterNext;
        savedConfig.addChapterNextReset = true;
        GM_setValue('config', savedConfig);
    }
    const speedDefaults = { delayBetweenChapters: 2000, timeout: 60000, thread: 1, imageThread: 4, retry: 3 };
    const Config = {
        ...speedDefaults,
        imageSaver: false,
        comicMerge: false,
        reference: true,
        includeIntro: true,
        uiLanguage: 'auto',
        uiTheme: 'auto',
        format: true,
        useCommon: true,
        modeManual: true,
        templateRule: true,
        volume: true,
        failedCount: 5,
        failedWait: 60,
        addChapterPrev: false,
        addChapterNext: false,
        removeEmptyLine: 'auto',
        customize: '[]',
        ...savedConfig,
    };
    window.NDUITheme.setTheme(Config.uiTheme);

    // === Tốc độ và thử lại: số chung cho mọi web, số riêng từng rule và giới hạn ghi trong rule ===
    // Đọc Config.thread, Config.delayBetweenChapters... luôn ra số thật sự dùng cho web đang mở.
    const globalSpeed = Object.fromEntries(Object.keys(speedDefaults).map((name) => [name, Config[name]]));
    let ruleSpeeds = GM_getValue('ruleSpeeds', {});

    function getSpeedRuleKey() {
        // Rule chung chạy trên mọi web lạ nên tách theo tên miền.
        return Storage.rule === Rule ? window.location.hostname : String(Storage.rule?.siteName || window.location.hostname);
    }

    function getSpeedLimit(name) {
        const rule = Storage.rule || {};
        const positive = (value) => (Number(value) > 0 ? Number(value) : undefined);
        if (name === 'delayBetweenChapters') return { min: positive(rule.minDelay) };
        if (name === 'thread' || name === 'imageThread') return { max: positive(rule[name]) };
        return {};
    }

    function clampSpeed(name, value) {
        const { min = -Infinity, max = Infinity } = getSpeedLimit(name);
        return Math.min(max, Math.max(min, Number(value) || 0));
    }

    function getRuleSpeed() {
        return Storage.rule && ruleSpeeds[getSpeedRuleKey()] || {};
    }

    // values rỗng nghĩa là web này dùng lại số chung.
    function saveRuleSpeed(values) {
        ruleSpeeds = { ...GM_getValue('ruleSpeeds', {}) }; // Tab khác có thể vừa lưu cho web khác.
        if (Object.keys(values).length) ruleSpeeds[getSpeedRuleKey()] = values;
        else delete ruleSpeeds[getSpeedRuleKey()];
        GM_setValue('ruleSpeeds', ruleSpeeds);
    }

    for (const name of Object.keys(speedDefaults)) {
        Object.defineProperty(Config, name, {
            enumerable: true,
            get: () => clampSpeed(name, getRuleSpeed()[name] ?? globalSpeed[name]),
            set: (value) => { globalSpeed[name] = value; },
        });
    }

    function saveConfig() {
        GM_setValue('config', { ...Config, ...globalSpeed });
    }

    // === Mẫu đổi tên tiêu đề chương trong TXT ===
    const TITLE_TAG_PATTERN = /\{(order|title|name)\}/;

    function getTitleTagLabel(tag) {
        if (tag === 'order') return ndText('Số thứ tự');
        return tag === 'title' ? ndText('Tên gốc') : ndText('Tên bỏ số chương');
    }

    // "第12章 初遇", "Chương 12: Sơ ngộ", "12. Sơ ngộ" => phần tên phía sau.
    function stripChapterNumber(title) {
        const number = '[\\d０-９〇零一二三四五六七八九十百千万萬两兩]+';
        const gap = '[\\s:：.．、,，\\-–—_]';
        return String(title || '').trim().replace(new RegExp(
            `^(?:正文\\s*)?(?:第\\s*${number}\\s*(?:章|[节節回话話集](?=${gap}|$))|(?:chương|chapter)\\s*\\d+(?![\\d.]*\\d)|\\d+\\s*[.．、:：](?!\\d))${gap}*`, // i18n-ignore
            'i'
        ), '');
    }

    function applyTitleTemplate(template, title, order) {
        if (!template) return title;
        const name = stripChapterNumber(title);
        // Chương không có tên riêng thì bỏ luôn dấu nối đứng trước, ví dụ "Chương 12: " còn "Chương 12".
        const source = name ? template : template.replace(/[\s:：.、\-–—_]*\{name\}/g, '');
        const values = { title, order, name };
        return source.replace(/\{(.*?)\}/g, (all, tag) => (Object.hasOwn(values, tag) ? String(values[tag]) : all)).trim() || title;
    }

    // Danh sách mẫu lưu riêng khỏi config để tab khác lưu cài đặt không ghi đè mất mẫu mới.
    function getTitleTemplates() {
        const saved = GM_getValue('titleTemplates', null) || [ndText('Chương {order}: {name}'), '#{order} {title}'];
        const active = Config.titleRename;
        return active && !saved.includes(active) ? [active, ...saved] : saved;
    }

    // previous rỗng là thêm mới, next rỗng là xóa. Mẫu vừa lưu được dùng luôn.
    function saveTitleTemplate(previous, next) {
        const templates = getTitleTemplates().slice();
        const index = templates.indexOf(previous);
        if (index === -1) templates.push(next);
        else templates[index] = next;
        GM_setValue('titleTemplates', [...new Set(templates.filter(Boolean))]);
        Config.titleRename = next;
        saveConfig();
    }

    function renderTitleTemplate(target, template) {
        target.replaceChildren(...template.split(TITLE_TAG_PATTERN).map((part, index) => {
            const node = document.createElement('span');
            node.className = index % 2 ? 'nd-tag' : 'nd-rename-literal';
            if (index % 2) node.dataset.tone = part === 'order' ? 'info' : 'success';
            node.textContent = index % 2 ? getTitleTagLabel(part) : part;
            return node;
        }).filter((node) => node.textContent));
    }

    function renderTitlePreview(target, template, titles) {
        target.replaceChildren(...titles.map((title, index) => {
            const row = document.createElement('div');
            row.className = 'nd-rename-sample';
            const before = document.createElement('span');
            before.className = 'nd-muted';
            before.textContent = title;
            const arrow = document.createElement('span');
            arrow.className = 'nd-muted';
            arrow.textContent = '→';
            const after = document.createElement('strong');
            after.textContent = applyTitleTemplate(template, title, index + 1);
            row.append(before, arrow, after);
            return row;
        }));
    }

    function openTitleTemplateEditor({ template = '', titles, onSave }) {
        const root = getNovelDownloaderUIRoot(true) || document.body;
        const { icon } = window.NDUITheme;
        const modal = document.createElement('div');
        modal.className = 'nd-modal is-top is-visible';
        modal.innerHTML = [
            `<section class="nd-window is-small" role="dialog" aria-modal="true" aria-label="${template ? 'Sửa mẫu tên chương' : 'Tạo mẫu tên chương'}">`,
            `  <header class="nd-window-head"><h2 class="nd-window-title">${template ? 'Sửa mẫu tên chương' : 'Tạo mẫu tên chương'}</h2>`,
            '    <button type="button" class="nd-close" data-action="close" aria-label="Đóng">×</button></header>',
            '  <div class="nd-window-body is-stack">',
            '    <div class="nd-rename-insert"><span class="nd-muted">Bấm thẻ để chèn:</span>',
            ...['order', 'title', 'name'].map((tag) => `<button type="button" data-tag="${tag}">${icon('plus')}${ndEscapeHtml(getTitleTagLabel(tag))}</button>`),
            '    </div>',
            '    <div class="nd-rename-editor" role="group" aria-label="Mẫu tên chương"></div>',
            '    <div class="nd-rename-preview" data-role="preview" aria-live="polite"></div>',
            '  </div>',
            '  <footer class="nd-window-foot">',
            template ? `    <button type="button" class="danger" data-action="delete">${icon('trash')}<span>Xóa</span></button>` : '',
            '    <button type="button" data-action="close">Hủy</button>',
            `    <button type="button" class="primary" data-action="save">${icon('check')}<span>Lưu và dùng</span></button>`,
            '  </footer>',
            '</section>'
        ].join('');
        localizeTemplate(modal);
        root.appendChild(modal);

        // parts luôn xen kẽ chữ, thẻ, chữ, thẻ, chữ: vị trí chẵn là ô gõ chữ, vị trí lẻ là thẻ.
        const editor = modal.querySelector('.nd-rename-editor');
        let parts = [''];
        let caret = { index: 0, offset: 0 };
        const getValue = () => parts.map((part, index) => (index % 2 ? `{${part}}` : part)).join('');
        const syncPreview = () => {
            renderTitlePreview(modal.querySelector('[data-role="preview"]'), getValue(), titles);
            modal.querySelector('[data-action="save"]').disabled = !getValue().trim();
        };
        const render = (focus = true) => {
            editor.replaceChildren(...parts.map((part, index) => {
                if (index % 2) {
                    const chip = document.createElement('button');
                    chip.type = 'button';
                    chip.className = 'nd-tag';
                    chip.dataset.tone = part === 'order' ? 'info' : 'success';
                    chip.dataset.remove = String(index);
                    chip.title = ndText('Bỏ thẻ {0}', getTitleTagLabel(part));
                    chip.setAttribute('aria-label', chip.title);
                    chip.textContent = `${getTitleTagLabel(part)} ×`;
                    return chip;
                }
                const box = document.createElement('label');
                box.className = 'nd-rename-text';
                box.dataset.value = part;
                const input = document.createElement('input');
                input.type = 'text';
                input.size = 1;
                input.value = part;
                input.autocomplete = 'off';
                input.spellcheck = false;
                input.dataset.index = String(index);
                input.setAttribute('aria-label', ndText('Chữ gõ thêm'));
                box.append(input);
                return box;
            }));
            if (focus) {
                const input = editor.querySelector(`[data-index="${caret.index}"]`);
                input.focus();
                input.setSelectionRange(caret.offset, caret.offset);
            }
            syncPreview();
        };
        const load = (value, focus) => {
            parts = value.split(TITLE_TAG_PATTERN);
            caret = { index: parts.length - 1, offset: parts[parts.length - 1].length };
            render(focus);
        };
        const removeTag = (index) => {
            caret = { index: index - 1, offset: parts[index - 1].length };
            parts.splice(index - 1, 3, parts[index - 1] + parts[index + 1]);
            render();
        };
        const insertTag = (tag) => {
            const input = editor.querySelector(`[data-index="${caret.index}"]`);
            parts.splice(caret.index, 1, input.value.slice(0, input.selectionStart), tag, input.value.slice(input.selectionEnd));
            caret = { index: caret.index + 2, offset: 0 };
            render();
        };
        const close = () => modal.remove();
        const save = (next) => {
            saveTitleTemplate(template, next);
            close();
            onSave();
        };

        editor.addEventListener('focusin', ({ target }) => {
            if (target.dataset.index) caret.index = Number(target.dataset.index);
        });
        const onText = ({ target }) => {
            const index = Number(target.dataset.index);
            parts[index] = target.value;
            target.parentElement.dataset.value = target.value;
            // Gõ hoặc dán thẳng {order}, {title}, {name} cũng thành thẻ.
            if (TITLE_TAG_PATTERN.test(target.value)) {
                const added = target.value.split(TITLE_TAG_PATTERN);
                parts.splice(index, 1, ...added);
                caret = { index: index + added.length - 1, offset: added[added.length - 1].length };
                render();
                return;
            }
            syncPreview();
        };
        editor.addEventListener('input', (event) => { if (!event.isComposing) onText(event); });
        editor.addEventListener('compositionend', onText);
        modal.addEventListener('keydown', (event) => {
            event.stopPropagation(); // Nhiều web truyện lật chương bằng phím mũi tên.
            if (event.isComposing) return;
            if (event.key === 'Escape') {
                close();
                return;
            }
            const input = event.target;
            if (!input.dataset.index) return;
            const index = Number(input.dataset.index);
            const atStart = input.selectionStart === 0 && input.selectionEnd === 0;
            const atEnd = input.selectionStart === input.value.length;
            const move = (next, offset) => {
                caret = { index: next, offset };
                const target = editor.querySelector(`[data-index="${next}"]`);
                target.focus();
                target.setSelectionRange(offset, offset);
            };
            if (event.key === 'Enter' && getValue().trim()) save(getValue().trim());
            else if (event.key === 'Backspace' && atStart && index > 0) removeTag(index - 1);
            else if (event.key === 'Delete' && atEnd && index < parts.length - 1) removeTag(index + 1);
            else if (event.key === 'ArrowLeft' && atStart && index > 0) move(index - 2, parts[index - 2].length);
            else if (event.key === 'ArrowRight' && atEnd && index < parts.length - 1) move(index + 2, 0);
            else return;
            event.preventDefault();
        });
        modal.addEventListener('click', (event) => {
            if (event.target === modal) {
                close();
                return;
            }
            const button = event.target.closest('button');
            if (!button) return;
            if (button.dataset.tag) insertTag(button.dataset.tag);
            else if (button.dataset.remove) removeTag(Number(button.dataset.remove));
            else if (button.dataset.action === 'save') save(getValue().trim());
            else if (button.dataset.action === 'delete') save('');
            else close();
        });
        load(template, !window.matchMedia('(pointer:coarse)').matches);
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
        console.log(ndText('[Model Client] Gửi HTML (dài {0} chars) đến API (dùng GM_xmlhttpRequest)...', rawHtml.length));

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
                                    console.log(ndText('[Model Client] Nhận thành công HTML đã xử lý.'));
                                    // console.log(result.processed_html);
                                    resolve(result.processed_html); // Thành công, trả về HTML
                                } else {
                                    console.error(ndText('[Model Client] Lỗi: API không trả về "processed_html". Response:'), result);
                                    reject(new Error('API did not return processed HTML.'));
                                }
                            } catch (e) {
                                console.error(ndText('[Model Client] Lỗi parse JSON response:'), e, response.responseText);
                                reject(new Error('Failed to parse API JSON response.'));
                            }
                        } else {
                            // Lỗi từ server (4xx, 5xx)
                            console.error(ndText('[Model Client] Lỗi API:'), response.status, response.statusText, response.responseText);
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
                        console.error(ndText('[Model Client] Lỗi GM_xmlhttpRequest (onerror):'), response.statusText, response.error);
                        reject(new Error(`Network error or API server is down. ${response.error || ''}`));
                    },

                    ontimeout: function () {
                        // Lỗi timeout
                        console.error(ndText('[Model Client] Lỗi GM_xmlhttpRequest: Request timed out.'));
                        reject(new Error('API request timed out (60s).'));
                    }
                });
            } catch (e) {
                // Lỗi này xảy ra nếu GM_xmlhttpRequest không tồn tại (rất hiếm)
                console.error(ndText('[Model Client] Lỗi nghiêm trọng khi gọi GM_xmlhttpRequest:'), e);
                reject(e);
            }
        });
    }

    async function processJjwxcTagsWithModel(rawHtml, sourceType, chapterContext) {
        console.log(ndText('[Model Client] Bắt đầu xử lý Model cho chương {0} (Gửi HTML đến server)...', chapterContext?.chapterId || '?'));
        const modelSourceTypes = new Set(['jjwxc', 'faloo']);
        const normalizedSourceType = String(sourceType || '').toLowerCase();
        if (!modelSourceTypes.has(normalizedSourceType)) {
            console.log(ndText('[Model Client] Nguồn {0} chưa cần xử lý model. Đang trả về...', sourceType || '?'));
            return rawHtml;
        }
        const startTime = performance.now();

        // Chỉ cần gọi API mới
        const processedHtml = await callModelApi_HTML(rawHtml);

        const endTime = performance.now();
        const duration = ((endTime - startTime) / 1000).toFixed(2);

        if (processedHtml === null) {
            console.error(ndText('[Model Client] Xử lý thất bại sau {0}s do lỗi API. Trả về HTML gốc.', duration));
            return ""; // Trả về HTML gốc nếu API lỗi
        } else {
            console.log(ndText('[Model Client] Hoàn tất xử lý phía server sau {0}s.', duration));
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
            script.onerror = () => reject(new Error(ndText('Không tải được OCR script: {0}', url)));
            (document.head || document.documentElement).appendChild(script);
        }).catch(async (scriptError) => {
            console.warn(ndText('[ND OCR] Script tag load lỗi, thử GM_xmlhttpRequest:'), scriptError);
            const code = await new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url,
                    timeout: Config.timeout,
                    onload: (res) => {
                        if (res.status >= 200 && res.status < 300) resolve(res.responseText || '');
                        else reject(new Error(ndText('Không tải được {0}: HTTP {1}', url, res.status)));
                    },
                    onerror: () => reject(new Error(ndText('Không tải được {0}', url))),
                    ontimeout: () => reject(new Error(ndText('Timeout khi tải {0}', url)))
                });
            });
            (0, eval)(`${code}\n//# sourceURL=${url}`);
        });
        if (checkFn && !checkFn()) throw new Error(ndText('OCR script đã tải nhưng chưa expose global: {0}', url));
    }

    function ndGmGetValue(key, fallbackValue) {
        try {
            return GM_getValue(key, fallbackValue);
        } catch (error) {
            console.warn(ndText('[ND OCR] GM_getValue lỗi:'), error);
            return fallbackValue;
        }
    }

    function ndGmSetValue(key, value) {
        try {
            return GM_setValue(key, value);
        } catch (error) {
            console.warn(ndText('[ND OCR] GM_setValue lỗi:'), error);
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
                        reject(new Error(ndText('HTTP {0} khi tải {1}', res.status, url)));
                    }
                },
                onerror: () => reject(new Error(ndText('Không tải được {0}', url))),
                ontimeout: () => reject(new Error(ndText('Timeout khi tải {0}', url)))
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
        if (!extId) throw new Error(ndText('TM Extension Helper chưa được phát hiện.'));

        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
            try {
                return await new Promise((resolve, reject) => {
                    chrome.runtime.sendMessage(extId, {
                        cmd: 'CMD_OCR_RECOGNIZE',
                        image: imageDataUrl
                    }, (response) => {
                        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
                        else if (response?.success) resolve(response.data);
                        else reject(new Error(response?.error || ndText('TM Extension OCR lỗi không rõ.')));
                    });
                });
            } catch (error) {
                console.warn(ndText('[ND OCR] Direct extension OCR lỗi, thử content-script bridge:'), error);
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
                else reject(new Error(response?.error || ndText('TM Extension OCR lỗi không rõ.')));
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
                    console.log(ndText('[ND OCR] Loaded ORT WASM từ TM cache.'));
                } catch (error) {
                    console.warn(ndText('[ND OCR] ORT WASM cache lỗi, tải lại:'), error);
                }
            }
            if (!wasmBuffer) {
                const candidates = ['ort-wasm.wasm', 'ort-wasm-simd.wasm'];
                for (const fileName of candidates) {
                    try {
                        const url = `https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/${fileName}`;
                        console.log(ndText('[ND OCR] Tải ORT WASM:'), fileName);
                        wasmBuffer = await ndFetchArrayBuffer(url, { timeout: Math.max(Config.timeout, 120000) });
                        ndGmSetValue(wasmCacheKey, ndUint8ArrayToBase64(new Uint8Array(wasmBuffer)));
                        ndGmSetValue(`${wasmCacheKey}_meta`, { name: fileName });
                        break;
                    } catch (error) {
                        console.warn(ndText('[ND OCR] Tải ORT WASM lỗi:'), fileName, error);
                    }
                }
            }
            if (!wasmBuffer) throw new Error(ndText('Không tải được ORT WASM cho OCR.'));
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
                    console.log(ndText('[ND OCR] Đã load model PaddleOCR từ TM cache.'));
                    return;
                }
            }

            let extracted = null;
            let lastError = null;
            for (const url of this.zipUrls) {
                try {
                    console.log(ndText('[ND OCR] Tải PaddleOCR model zip:'), url);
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
                    console.warn(ndText('[ND OCR] Tải/giải nén model lỗi:'), error);
                }
            }
            if (!extracted) throw lastError || new Error(ndText('Không tải được PaddleOCR model.'));

            this.modelCache = {};
            for (const filename of this.filesToExtract) {
                const foundKey = Object.keys(extracted).find((key) => key === filename || (key.endsWith(filename) && !key.startsWith('__MACOSX')));
                if (!foundKey) continue;
                const bytes = extracted[foundKey] instanceof Uint8Array ? extracted[foundKey] : new Uint8Array(extracted[foundKey]);
                this.modelCache[filename] = bytes;
                ndGmSetValue(`${this.cacheKey}:${filename}`, ndUint8ArrayToBase64(bytes));
            }
            if (!this.filesToExtract.every((filename) => this.modelCache[filename])) {
                throw new Error(ndText('PaddleOCR model zip thiếu file cần thiết.'));
            }
            ndGmSetValue(`${this.cacheKey}_ver`, this.cacheVersion);
        },

        async loadDict() {
            if (this.ppocrDict) return this.ppocrDict;
            await this.downloadAndCacheModels();
            const dictBytes = this.modelCache['ppocr_keys_v1.txt'];
            if (!dictBytes) throw new Error(ndText('Dictionary PaddleOCR không có trong cache.'));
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
                if (!initFn || !ortLib) throw new Error(ndText('OCR runtime chưa sẵn sàng.'));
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
                console.log(ndText('[ND OCR] PaddleOCR engine sẵn sàng.'));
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
                    console.warn(ndText('[ND OCR] Extension OCR lỗi, fallback local WASM:'), error);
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
                throw new Error(ndText('OCR engine không tương thích.'));
            }
            return ndNormalizeOcrResult(result, options);
        }
    };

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
                console.warn(ndText('[ND OCR] Batch OCR lỗi, fallback từng chữ:'), error);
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
                        console.warn(ndText('[ND OCR] OCR từng chữ lỗi:'), error);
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
            console.warn(ndText('[ND OCR] Kiểm tra font JJWXC lỗi:'), error);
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

        // ?thread: số luồng tối đa. Người dùng chỉnh cao hơn thì vẫn chỉ chạy tới mức này
        // ?minDelay: thời gian chờ tối thiểu giữa các chương (ms). Người dùng chỉnh thấp hơn thì vẫn chờ đủ mức này
        //   Không đặt thì dùng số trong "Tốc độ và thử lại"

        // ?comic: true với web truyện tranh. Chương chỉ lấy các thẻ <img> (data-original, data-src hoặc src) trong content.
        //   Bảng tải hiện nút CBZ, ZIP ảnh và EPUB thay cho TXT.
        // ?imageThread: số ảnh tải cùng lúc tối đa, dùng khi web dễ chặn
        // Config.imageSaver: true khi người dùng muốn ảnh nén, rule nào có bản nén thì trả về link bản đó
        // ?refreshImages: async (chapter)=>content mới, gọi khi còn ảnh lỗi (link hết hạn hoặc cần đổi máy chủ).
        //   Phải trả về đủ số ảnh, đúng thứ tự cũ
        // ?pageFetch: true khi máy chủ ảnh cho chính trang web đọc ảnh (CORS). Ảnh tải bằng fetch của trang, không phải
        //   xếp hàng trong Tampermonkey. Máy chủ nào từ chối thì tự chuyển về GM_xmlhttpRequest
        // ?onImage: ({url,ok,bytes,duration,responseHeaders})=>null, gọi sau mỗi lần tải ảnh

        // ?vip:{} 对于vip页面
        //  可用key: chapterTitle,iframe,deal,content,contentCheck,elementRemove,contentReplace,chapterPrev,chapterNext
    };

    // ============================================================================
    // Shared UI Feedback
    // ============================================================================

    (function initNovelDownloaderToast() {
        const uiRoot = getNovelDownloaderUIRoot(true) || document.body;
        ensureNovelDownloaderUIStyle('nd-toast-style', [
            '#nd-toast-container{position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:var(--nd-ui-z-toast);display:flex;flex-direction:column;align-items:center;gap:8px;width:calc(100vw - 32px);pointer-events:none;}',
            '.nd-toast{display:flex;align-items:flex-start;gap:10px;width:max-content;max-width:min(380px,100%);padding:10px 8px 10px 12px;border-radius:var(--nd-ui-radius);background:var(--nd-ui-bg);box-shadow:var(--nd-ui-shadow-sm);opacity:0;transform:translateY(-8px);transition:opacity .2s ease,transform .2s ease;pointer-events:auto;}',
            '.nd-toast-show{opacity:1;transform:none;}',
            '.nd-toast:before{flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--nd-ui-accent);color:var(--nd-ui-on-accent);font-size:12px;font-weight:700;line-height:1;content:"i";}',
            '.nd-toast-success:before{background:var(--nd-ui-ok);content:"✓";}',
            '.nd-toast-warn:before{background:var(--nd-ui-warn);content:"!";}',
            '.nd-toast-error:before{background:var(--nd-ui-danger);content:"×";}',
            '.nd-toast-message{min-width:0;overflow-wrap:anywhere;}',
            '.nd-toast .nd-toast-close{width:24px;height:24px;min-height:0;margin:-2px 0;font-size:16px;}',
            '@media(prefers-reduced-motion:reduce){.nd-toast{transition:none;}}'
        ].join(''));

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
                el.innerHTML = '<span class="nd-toast-message"></span><button type="button" class="nd-toast-close nd-close">×</button>';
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
        // @nd-build:rules-special
    ];
    Rule.template = [ // 模板网站
        // @nd-build:rules-template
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
            container.style = options.style || 'padding:16px 18px;border:1px solid #dcdfea;border-radius:12px;background:#fff;color:#20253a;max-width:800px;margin:20px auto;';
            container.innerHTML = `<h2 style="margin:0 0 10px;color:#20253a;font-size:18px;">${options.title || ndText('Danh sách chương ({0})', chapters.length)}</h2>`;
            chapters.forEach((chapter, index) => {
                const link = document.createElement('a');
                link.href = chapter.url;
                link.textContent = chapter.title || chapter.url;
                link.setAttribute('novel-downloader-chapter', chapter.vip ? 'vip' : '');
                link.setAttribute('order', index + 1);
                link.style = options.linkStyle || 'display:block;padding:8px 0;border-top:1px solid #dcdfea;text-decoration:none;color:#20253a;';
                container.appendChild(link);
            });
            return container;
        }
    };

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
        if (!code) throw new Error(ndText('Thiếu code rule'));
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
        console.log(ndText('[ND] Đã nạp {0} rule tùy chỉnh từ UI (ưu tiên trước rule gốc).', customRules.length));
    }

    if (Config.customize) {
        try {
            loadCustomRulesFromConfig(Config.customize);
        } catch (error) {
            // CSP của web cấm eval thì rule trong ô này không chạy được, rule có sẵn vẫn dùng bình thường.
            if (error?.name === 'EvalError') console.warn(ndText('[ND] Web này cấm chạy Quy tắc tùy chỉnh. Rule có sẵn vẫn dùng bình thường.'));
            else console.error(ndText('[ND] Lỗi khi nạp Quy tắc tùy chỉnh:'), error);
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
        console.log(ndText('[fetchPageContent] Đang thử tải URL: {0}', url));

        // --- Bước 1: Thử XHR ---
        try {
            const res = await xhr.sync(url, null, { cache: false });
            if (!res.responseText.includes('<title>Just a moment...</title>') &&
                !res.responseText.includes('challenge-platform')) {
                console.log(ndText('[fetchPageContent] Tải qua XHR thành công.'));
                return res.responseText;
            } else {
                console.warn(ndText('[fetchPageContent] XHR gặp Cloudflare.'));
            }
        } catch (err) {
            console.warn(ndText('[fetchPageContent] XHR lỗi:'), err);
        }

        // --- Bước 2: Thử fetch với cookie ---
        try {
            const res = await fetch(url, { credentials: "include" }); // gửi cookie phiên hiện tại
            const html = await res.text();
            if (!html.includes('<title>Just a moment...</title>') &&
                !html.includes('challenge-platform')) {
                console.log(ndText('[fetchPageContent] Tải qua fetch+cookie thành công.'));
                return html;
            } else {
                console.warn(ndText('[fetchPageContent] fetch+cookie gặp Cloudflare.'));
            }
        } catch (err) {
            console.warn(ndText('[fetchPageContent] fetch+cookie lỗi:'), err);
        }

        // --- Bước 3: Mở popup vượt Cloudflare ---
        console.warn(ndText('[fetchPageContent] Chuyển sang phương thức popup...'));
        alert(ndText('Trang web được bảo vệ bởi Cloudflare. Một cửa sổ nhỏ sẽ được mở để xác thực. Vui lòng không đóng nó cho đến khi hoàn tất.'));

        return new Promise((resolve, reject) => {
            const popup = window.open(url, '_blank', 'width=500,height=600,resizable=yes,scrollbars=yes');
            if (!popup) {
                alert(ndText('Vui lòng cho phép trang web này mở cửa sổ Pop-up để có thể vượt qua lớp bảo vệ!'));
                return reject(ndText('Cửa sổ Pop-up đã bị chặn.'));
            }

            const checkInterval = setInterval(() => {
                try {
                    if (popup.closed) {
                        clearInterval(checkInterval);
                        return reject(ndText('Cửa sổ xác thực đã bị đóng thủ công.'));
                    }

                    if (popup.document.readyState === 'complete') {
                        if (!selector || popup.document.querySelector(selector)) {
                            clearInterval(checkInterval);
                            const html = popup.document.documentElement.outerHTML;
                            popup.close();
                            console.log(ndText('[fetchPageContent] Đã lấy nội dung thành công qua popup.'));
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
                reject(ndText('Hết thời gian chờ xác thực Cloudflare (30 giây).'));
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

    // The catalog and reader pages can link one chapter through http/https or www/m hosts.
    function getChapterPathKey(url) {
        try {
            const { pathname, search } = new URL(url, window.location.href);
            return pathname + search;
        } catch (error) {
            return String(url || '');
        }
    }

    // 123.html and 123_2.html are pages of one chapter, so they belong together even when "Thêm chương sau" is off.
    function isNextPageOfChapter(chapterUrl, url) {
        const stem = (value) => getChapterPathKey(value).replace(/\?.*$/, '').replace(/\.\w+$/, '');
        const base = stem(chapterUrl);
        const page = stem(url);
        return page.startsWith(base) && /^[_-]\d+$/.test(page.slice(base.length));
    }

    // Put pages found through the previous/next links back around the chapter they belong to.
    function insertAddedChapters(selected, added, { addChapterPrev, addChapterNext } = {}) {
        const selectedUrls = new Set(selected.map((chapter) => chapter.url));
        const extras = added.filter((chapter) => !selectedUrls.has(chapter.url));
        return selected.flatMap((chapter) => {
            const own = extras.filter((extra) => extra.addedFrom === chapter.url);
            return [
                ...(addChapterPrev ? own.filter((extra) => extra.addedBefore).reverse() : []),
                chapter,
                ...own.filter((extra) => !extra.addedBefore && (addChapterNext || isNextPageOfChapter(chapter.url, extra.url)))
            ];
        });
    }

    async function findDownloadResumeCandidateForCurrentPage(variant) {
        if (!TaskManager || typeof TaskManager.getState !== 'function' || typeof TaskManager.getResumeData !== 'function') return null;
        let state;
        try {
            state = await TaskManager.getState();
        } catch (error) {
            console.warn(ndText('[ND] Không thể đọc hàng đợi để tìm dữ liệu tải dở:'), error);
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
                console.warn(ndText('[ND] Không thể đọc dữ liệu tải dở:'), task.id, error);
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
        const addedChapters = [];
        let failedTaskId = null;
        let pendingResumeTaskId = options.resumeRequest && options.resumeRequest.task && options.resumeRequest.task.id;
        let pendingResumeData = options.resumeRequest && options.resumeRequest.data;

        // i18n-ignore-start: the maintainer reads the issue in Vietnamese.
        const issueBody = [
            `- Script: \`novelDownloader5 v${GM_info.script.version}\``,
            '- Loại: `Bug/Góp ý`',
            `- Trình duyệt: \`${getBrowserLabel()}\``,
            `- Tiện ích mở rộng: \`${GM_info.scriptHandler} v${GM_info.version}\``,
            '---',
            '<!-- Vấn đề của bạn -->',
        ];
        // i18n-ignore-end

        // ui
        const { icon } = window.NDUITheme;
        const html = [
            '<header class="nd-window-head">',
            `  ${window.NDUITheme.LOGO}`,
            '  <div class="nd-main-heading">',
            '    <h2 class="nd-window-title">Novel Downloader</h2>',
            '    <div class="nd-muted"><span>Quy tắc hiện tại:</span> <span name="rule"></span> · <span name="mode"></span></div>',
            '  </div>',
            '  <button type="button" name="exit" class="nd-close" aria-label="Thoát" title="Thoát">×</button>',
            '</header>',

            '<div class="nd-window-body">',
            '<nav class="nd-main-links">',
            `  <button type="button" name="open-manager" class="ghost" data-nd-action="open-manager" title="Quản lý tải xuống">${icon('queue')}<span>Hàng đợi</span></button>`,
            `  <button type="button" name="open-guide" class="ghost" data-nd-action="open-guide">${icon('book')}<span>Hướng dẫn</span></button>`,
            `  <button type="button" name="open-supported-sites" class="ghost" data-nd-action="open-supported-sites">${icon('globe')}<span>Web hỗ trợ</span></button>`,
            `  <button type="button" name="request-rule" class="ghost" data-nd-action="request-rule" title="${getRuleRequestButtonLabel()}">${getRuleRequestButtonLabel() === 'Báo lỗi rule' ? `${icon('flag')}<span>Báo lỗi rule</span>` : `${icon('plus')}<span>Thêm web</span>`}</button>`,
            `  <a href="https://github.com/BaoBao666888/Novel-Downloader5/issues/new?body=${encodeURIComponent(issueBody.join('\u000a'))}" target="_blank">${icon('chat')}<span>Phản hồi</span></a>`,
            '</nav>',

            '<section class="nd-main-section">',
            '  <div class="nd-main-section-head">',
            '    <h3>Thông tin truyện</h3>',
            `    <button type="button" name="refresh-info" class="ghost nd-icon-btn" data-nd-action="refresh-info" title="Lấy lại info" aria-label="Lấy lại info" disabled>${icon('refresh')}</button>`,
            '  </div>',
            '  <div name="info" class="nd-main-book">',
            '    <div class="nd-main-cover" data-state="empty">',
            `      <div class="nd-main-cover-frame">${icon('image')}<canvas role="img" aria-label="Ảnh bìa"></canvas></div>`,
            '      <div class="nd-main-cover-actions">',
            `        <button type="button" name="download-cover" class="ghost nd-icon-btn" data-nd-action="download-cover" title="Tải ảnh bìa" aria-label="Tải ảnh bìa" disabled>${icon('download')}</button>`,
            `        <button type="button" name="edit-cover" class="ghost nd-icon-btn" data-nd-action="edit-cover" title="Đổi link ảnh bìa" aria-label="Đổi link ảnh bìa" aria-expanded="false">${icon('edit')}</button>`,
            '      </div>',
            '    </div>',
            `    <label class="nd-input-icon is-title" title="Tên sách">${icon('book')}<input type="text" name="title" placeholder="Tên sách" aria-label="Tên sách"></label>`,
            `    <label class="nd-input-icon is-writer" title="Tác giả">${icon('user')}<input type="text" name="writer" placeholder="Tác giả" aria-label="Tác giả"></label>`,
            '    <textarea name="intro" rows="3" placeholder="Tóm tắt" aria-label="Tóm tắt" title="Tóm tắt"></textarea>',
            `    <label class="nd-input-icon is-cover-url" title="Link ảnh bìa" hidden>${icon('link')}<input type="text" name="cover" placeholder="Link ảnh bìa" aria-label="Link ảnh bìa"></label>`,
            '  </div>',
            '</section>',

            '<section class="nd-main-section">',
            '  <div class="nd-main-section-head">',
            '    <h3>Chương tải</h3>',
            '    <span name="range-summary" class="nd-tag" data-tone="info">Tất cả chương</span>',
            `    <button type="button" name="refresh-chapters" class="ghost nd-icon-btn" data-nd-action="refresh-chapters" title="Lấy lại DS chương" aria-label="Lấy lại DS chương" disabled>${icon('refresh')}</button>`,
            '  </div>',
            '  <div class="nd-main-row">',
            '    <div name="limit">',
            `      <button type="button" name="open-chapter-picker" title="Chọn chương tải">${icon('list')}<span>Chọn chương</span></button>`,
            '      <input name="range" type="hidden">',
            '    </div>',
            '    <div name="config">',
            '      <label class="nd-check"><input type="checkbox" name="vip" confirm="Cần phải mua các chương VIP trước khi tải xuống\nNếu tính năng mua tự động được bật, tôi sẽ không chịu trách nhiệm về những tổn thất do tập lệnh này gây ra"><span>Chương VIP</span></label>',
            '    </div>',
            '  </div>',
            '</section>',

            '<section class="nd-main-section">',
            '  <h3>Nơi lưu file</h3>',
            '  <div class="nd-main-row">',
            `    <button type="button" name="choose-download-dir" class="nd-icon-btn" title="Chọn thư mục lưu" aria-label="Chọn thư mục lưu">${icon('folder')}</button>`,
            '    <input type="text" name="downloadDirDisplay" readonly placeholder="Thư mục lưu hiện tại (mặc định trình duyệt)" aria-label="Thư mục lưu hiện tại (mặc định trình duyệt)">',
            '    <label class="nd-check"><input type="checkbox" name="rememberDownloadDir"> Ghi nhớ (Link này)</label>',
            '  </div>',
            '</section>',

            '<section class="nd-main-section">',
            `  <button type="button" name="toggle" class="nd-main-toggle" aria-expanded="false">${icon('sliders')}<span>Cài đặt nâng cao</span>${icon('chevron')}</button>`,
            '  <div class="useless" name="config">',
            '    <h3>Giao diện và file xuất</h3>',
            '    <div class="nd-main-fields">',
            '      <label class="nd-field"><span>Ngôn ngữ giao diện</span><select name="uiLanguage">',
            '        <option value="auto">Tự động</option>',
            '        <option value="vi">Tiếng Việt</option>',
            '        <option value="zh">中文</option>',
            '        <option value="en">English</option>',
            '      </select></label>',
            '      <label class="nd-field"><span>Chủ đề</span><select name="uiTheme">',
            '        <option value="auto">Tự động</option>',
            '        <option value="light">Sáng</option>',
            '        <option value="dark">Tối</option>',
            '      </select></label>',
            '      <label class="nd-field"><span>Chuyển đổi chữ:</span><select name="language">',
            '        <option value="">Không chuyển đổi</option>',
            '        <option value="sc">Giản thể</option>',
            '        <option value="tc">Phồn thể</option>',
            '      </select></label>',
            '      <label class="nd-field"><span title="Lưu ý về Auto: Nếu chỉ có một đoạn văn bản giữa tất cả các dòng trống thì loại bỏ các dòng trống, nếu không thì giữ nguyên">Loại bỏ dòng trống</span><select name="removeEmptyLine">',
            '        <option value="auto">Auto</option>',
            '        <option value="remove">Loại bỏ tất cả dòng trống</option>',
            '        <option value="keep">Giữ tất cả dòng trống</option>',
            '      </select></label>',
            '    </div>',
            '    <div class="nd-rename">',
            '      <span title="Chỉ áp dụng cho file TXT\nSố thứ tự đếm từ chương đầu tiên được tải">TXT: đổi tên tiêu đề chương</span>',
            '      <div name="title-templates" class="nd-rename-list" role="group" aria-label="TXT: đổi tên tiêu đề chương"></div>',
            '      <div name="title-preview" class="nd-rename-preview"></div>',
            '    </div>',
            '    <div class="nd-main-checks">',
            '      <label class="nd-check"><input type="checkbox" name="includeIntro"><span>Kèm văn án trong TXT và ZIP</span></label>',
            '      <label class="nd-check"><input type="checkbox" name="reference"><span>Hiển thị URL nguồn</span></label>',
            '      <label class="nd-check"><input type="checkbox" name="format"><span>Xử lý văn bản</span></label>',
            '      <label class="nd-check"><input type="checkbox" name="volume"><span>Phân chia chương theo quyển</span></label>',
            '      <label class="nd-check"><input type="checkbox" name="sort"><span>Sắp xếp chương</span></label>',
            '    </div>',
            '    <div class="nd-main-subhead">',
            '      <h3>Tốc độ và thử lại</h3>',
            `      <button type="button" name="reset-speed" class="ghost nd-icon-btn" title="Dùng lại số chung" aria-label="Dùng lại số chung" hidden>${icon('refresh')}</button>`,
            '      <div class="nd-main-scope">',
            '        <button type="button" name="speed-scope" value="global" aria-pressed="true">Mọi web</button>',
            '        <button type="button" name="speed-scope" value="rule" aria-pressed="false">Riêng web này</button>',
            '      </div>',
            '    </div>',
            '    <div class="nd-main-fields is-numbers">',
            '      <label class="nd-field"><span class="nd-speed-label"><span>Thời gian chờ giữa các chương (ms):</span><span class="nd-tag" data-tone="info" data-speed="delayBetweenChapters" hidden></span></span><input type="number" name="delayBetweenChapters" min="0"></label></label>',
            '      <label class="nd-field"><span class="nd-speed-label"><span>Thời gian chờ - timeout:</span><span class="nd-tag" data-tone="info" data-speed="timeout" hidden></span></span><input type="number" name="timeout" min="0"></label></label>',
            '      <label class="nd-field"><span class="nd-speed-label"><span>Luồng tải xuống:</span><span class="nd-tag" data-tone="info" data-speed="thread" hidden></span></span><input type="number" name="thread" min="1"></label></label>',
            '      <label class="nd-field"><span class="nd-speed-label"><span>Số ảnh tải cùng lúc:</span><span class="nd-tag" data-tone="info" data-speed="imageThread" hidden></span></span><input type="number" name="imageThread" min="1"></label></label>',
            '      <label class="nd-field"><span class="nd-speed-label"><span>Số lần thử lại:</span><span class="nd-tag" data-tone="info" data-speed="retry" hidden></span></span><input type="number" name="retry" min="0"></label></label>',
            '    </div>',
            '    <div class="nd-main-checks">',
            '      <label class="nd-check"><input type="checkbox" name="imageSaver"><span title="Tải nhanh hơn nhưng ảnh kém nét hơn\nChỉ có tác dụng với web có sẵn bản ảnh nén như MangaDex">Truyện tranh: tải ảnh nén</span></label>',
            '      <label class="nd-check"><input type="checkbox" name="comicMerge"><span title="Mặc định mỗi chương là một file CBZ, lưu ngay khi đủ ảnh\nGộp thì mọi ảnh nằm trong bộ nhớ đến khi tải xong, nên bộ dài hãy chọn từng đoạn chương">Truyện tranh: gộp các chương vào 1 file CBZ</span></label>',
            '    </div>',
            '    <div class="nd-main-sentence">',
            '      <span>Tải xuống liên tục thất bại</span> <input type="number" name="failedCount" min="0" title="0 để tắt"> <span>lần, tạm dừng</span> <input type="number" name="failedWait" min="0" title="0 để tiếp tục thủ công"> <span>giây sau đó tiếp tục tải xuống</span>',
            '    </div>',
            '    <h3>Tùy chọn chương</h3>',
            '    <div class="nd-main-checks">',
            '      <label class="nd-check"><input type="checkbox" name="addChapterPrev"><span title="Bật khi web chia một chương thành nhiều trang mà bản tải bị thiếu, hoặc khi mở từ trang chương mà không có mục lục\nTrang tiếp theo có link dạng 123_2.html thì script tự tải, không cần bật\nChương đã có trong mục lục chỉ được tải khi nằm trong phạm vi đã chọn">Thêm chương trước</span></label>',
            '      <label class="nd-check"><input type="checkbox" name="addChapterNext"><span title="Bật khi web chia một chương thành nhiều trang mà bản tải bị thiếu, hoặc khi mở từ trang chương mà không có mục lục\nTrang tiếp theo có link dạng 123_2.html thì script tự tải, không cần bật\nChương đã có trong mục lục chỉ được tải khi nằm trong phạm vi đã chọn">Thêm chương sau</span></label>',
            '    </div>',
            '    <label class="nd-field"><span title="Mỗi dòng một link chương\nÔ này có link thì script chỉ tải các link đó, bỏ qua phạm vi đã chọn">URL hàng loạt</span><textarea name="batch" rows="2" placeholder="Mỗi dòng một link chương"></textarea></label>',
            '    <h3>Quy tắc lấy truyện</h3>',
            '    <div class="nd-main-checks">',
            '      <label class="nd-check"><input type="checkbox" name="useCommon"><span title="Chỉ áp dụng cho các quy tắc chưa thiết lập các key tương ứng\nHỗ trợ key: elementRemove,chapterPrev,chapterNext">Sử dụng quy tắc chung</span></label>',
            '      <label class="nd-check"><input type="checkbox" name="templateRule"><span>Sử dụng quy tắc mẫu</span></label>',
            '      <label class="nd-check"><input type="checkbox" name="modeManual"><span>Xác nhận thủ công mục lục hoặc chương</span></label>',
            '    </div>',
            '    <div class="nd-main-row">',
            '      <span>Quy tắc tùy chỉnh:</span>',
            `      <button type="button" name="open-rule-editor" data-nd-action="open-rule-editor">${icon('code')}<span>Quản lý rule</span></button>`,
            '      <span name="customize-summary" class="nd-muted">Chưa có rule tùy chỉnh</span>',
            '      <input type="hidden" name="customize">',
            '    </div>',
            '  </div>',
            '</section>',
            '</div>',

            '<footer class="nd-main-foot">',
            '  <div name="progress">',
            '    <span title="Tiến trình hoàn thành chương\nKhi góc phải bên dưới biểu hiện【Tải xuống đã hoàn tất】, nếu thanh tiến trình chưa chạy xong, bạn có thể thử nhấp lại và tập lệnh sẽ thử lại chương bị lỗi trước đó\n（Chỉ hợp lệ đối với các lỗi do sự cố mạng, nếu tập lệnh có vấn đề, vui lòng đưa ra phản hồi hoặc tự mình giải quyết）">Tiến độ</span>',
            '    <progress max="0" value="0"></progress>',
            '    <span name="progress-text">0 / 0</span>',
            '  </div>',
            '  <div name="buttons">',
            '    <div class="nd-main-downloads">',
            `      <button type="button" name="download" class="primary" format="cbz" title="Tải xuống - CBZ">${icon('download')}CBZ</button>`,
            `      <button type="button" name="download" class="primary" format="text" title="Tải xuống - TXT">${icon('download')}TXT</button>`,
            `      <button type="button" name="download" class="primary" format="zip" title="Tải xuống - ZIP">${icon('download')}ZIP</button>`,
            `      <button type="button" name="download" class="primary" format="epub" title="Tải xuống - EPUB">${icon('download')}EPUB</button>`,
            `      <button type="button" name="download" class="primary" format="tm" title="Gửi vào Thư viện TM Translate">${icon('book')}TM</button>`,
            '    </div>',
            '    <div class="nd-main-tools">',
            `      <button type="button" name="force-save" title="Buộc lưu" raw-disabled="disabled">${icon('save')}<span>Buộc lưu</span></button>`,
            `      <button type="button" name="toggle-opacity" class="ghost nd-icon-btn" title="Trong suốt" aria-label="Trong suốt" aria-pressed="false">${icon('opacity')}</button>`,
            `      <button type="button" name="show-console" class="ghost nd-icon-btn" title="Mở console" aria-label="Mở console">${icon('terminal')}</button>`,
            `      <button type="button" name="toggle-console" class="ghost nd-icon-btn" title="Tắt console" aria-label="Tắt console">${icon('terminalOff')}</button>`,
            '    </div>',
            '  </div>',
            '</footer>',
        ].join('');
        const container = $('<div class="novel-downloader-v3"></div>').html(html);
        if (Storage.rule.comic) {
            container.addClass('is-comic');
            container.find('[name="download"][format="zip"]').attr('title', 'Tải xuống - ZIP, gộp mọi chương');
        }
        // Màn hình cảm ứng không trỏ chuột được, nên chữ có hướng dẫn kèm thêm nút "?" (CSS chỉ hiện nút này khi cảm ứng).
        container.find('span[title]').append('<button type="button" class="nd-hint-btn" aria-label="Xem hướng dẫn" aria-expanded="false"></button>');
        localizeTemplate(container[0]);
        uiRoot.appendChild(container[0]);
        let closeHint = null;
        const openHint = (button) => {
            const hint = document.createElement('div');
            hint.className = 'nd-hint';
            hint.setAttribute('role', 'status');
            uiRoot.appendChild(hint);
            hint.textContent = button.parentElement.title;
            button.setAttribute('aria-expanded', 'true');
            const anchor = button.getBoundingClientRect();
            const { offsetWidth: width, offsetHeight: height } = hint;
            const below = anchor.bottom + 4;
            hint.style.left = `${Math.max(8, Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - width - 8))}px`;
            hint.style.top = `${below + height <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - height - 4)}px`;

            const listeners = new AbortController();
            const options = { capture: true, signal: listeners.signal };
            closeHint = () => {
                listeners.abort();
                hint.remove();
                button.setAttribute('aria-expanded', 'false');
                closeHint = null;
            };
            // Chạm lại đúng nút "?" thì để sự kiện click bên dưới đóng, nếu không nó sẽ mở lại ngay.
            window.addEventListener('pointerdown', (event) => {
                const path = event.composedPath();
                if (!path.includes(hint) && !path.includes(button)) closeHint();
            }, options);
            window.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeHint(); }, options);
            window.addEventListener('resize', () => closeHint(), options);
            container[0].addEventListener('scroll', () => closeHint(), options);
        };
        container.find('.nd-hint-btn').on('click', (event) => {
            event.preventDefault();
            const button = event.currentTarget;
            const wasOpen = button.getAttribute('aria-expanded') === 'true';
            if (closeHint) closeHint();
            if (!wasOpen) openHint(button);
        });
        const toggleAdvancedConfig = (expanded) => {
            const advancedConfig = container.find('.useless[name="config"]');
            const isExpanded = typeof expanded === 'boolean' ? expanded : !advancedConfig.hasClass('is-visible');
            advancedConfig.toggleClass('is-visible', isExpanded).attr('aria-hidden', isExpanded ? 'false' : 'true');
            container.find('button[name="toggle"]').attr('aria-expanded', isExpanded ? 'true' : 'false');
        };
        toggleAdvancedConfig(false);
        container[0].addEventListener('click', async (event) => {
            const actionButton = event.target && event.target.closest ? event.target.closest('[data-nd-action]') : null;
            if (actionButton && container[0].contains(actionButton)) {
                event.preventDefault();
                event.stopPropagation();
                if (actionButton.dataset.ndAction === 'open-manager') await openNovelDownloaderManagerUi();
                if (actionButton.dataset.ndAction === 'open-guide') openNovelDownloaderGuide();
                if (actionButton.dataset.ndAction === 'open-supported-sites') openNovelDownloaderSupportedSites();
                if (actionButton.dataset.ndAction === 'open-rule-editor') openNovelDownloaderRuleEditor({ container });
                if (actionButton.dataset.ndAction === 'refresh-info') await reloadBookInfo(actionButton);
                if (actionButton.dataset.ndAction === 'download-cover') await downloadCover(actionButton);
                if (actionButton.dataset.ndAction === 'edit-cover') toggleCoverInput();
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
        const coverBox = container.find('.nd-main-cover')[0];
        const coverInput = container.find('[name="info"] [name="cover"]')[0];
        const coverDownloadButton = container.find('[name="download-cover"]')[0];
        const toggleCoverInput = () => {
            const row = coverInput.parentElement;
            row.hidden = !row.hidden;
            container.find('[name="edit-cover"]').attr('aria-expanded', String(!row.hidden));
            if (!row.hidden) coverInput.focus();
        };
        // Vẽ lên canvas thay vì dùng <img>, vì CSP của nhiều web chặn ảnh từ tên miền khác.
        const drawCover = async (blob) => {
            const bitmap = await window.createImageBitmap(blob);
            const canvas = coverBox.querySelector('canvas');
            const scale = Math.min(1, 288 / bitmap.width, 384 / bitmap.height);
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            const context = canvas.getContext('2d');
            context.imageSmoothingQuality = 'high';
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            bitmap.close();
        };
        const refreshCover = async () => {
            const url = Storage.book.cover;
            coverDownloadButton.disabled = !url;
            coverBox.dataset.state = url ? 'loading' : 'empty';
            if (!url) return;
            try {
                const blob = await loadBookCover();
                if (Storage.book.cover !== url) return;
                await drawCover(blob);
                if (Storage.book.cover === url) coverBox.dataset.state = 'ready';
            } catch (error) {
                if (Storage.book.cover !== url) return;
                coverBox.dataset.state = 'error';
                console.warn(ndText('[ND] Không hiện được ảnh bìa:'), error);
            }
        };
        const downloadCover = async (button) => {
            button.disabled = true;
            try {
                const blob = await loadBookCover();
                const title = Storage.book.title || document.title;
                await download(blob, `${title.replace(/[\\/:*?"<>|\s\x00-\x1f]+/g, ' ').trim() || 'cover'}.${getEpubImageMeta(blob).extension}`, true);
            } catch (error) {
                ndShowToast(ndText('Không tải được ảnh bìa: {0}', error && error.message ? error.message : error), 'error', 4500);
            } finally {
                button.disabled = !Storage.book.cover;
            }
        };
        const syncConsoleButtons = () => {
            const consoleApi = window.NDConsole;
            const toggleButton = container.find('[name="toggle-console"]');
            const showButton = container.find('[name="show-console"]');
            if (!consoleApi) {
                const label = ndText('Console lỗi');
                toggleButton.attr({ title: label, 'aria-label': label, disabled: 'disabled' });
                showButton.attr('disabled', 'disabled');
                return;
            }
            const label = ndText(consoleApi.isEnabled() ? 'Tắt console' : 'Bật console');
            toggleButton.attr({ title: label, 'aria-label': label, disabled: null }).toggleClass('is-off', !consoleApi.isEnabled());
            showButton.attr('disabled', null);
        };
        const updateMainProgress = (completed = 0, total = 0) => {
            const safeCompleted = Math.max(0, Number(completed) || 0);
            const safeTotal = Math.max(0, Number(total) || 0);
            container.find('[name="progress"] progress').val(Math.min(safeCompleted, safeTotal || safeCompleted)).attr('max', safeTotal || 1);
            container.find('[name="progress-text"]').text(`${safeCompleted} / ${safeTotal}`);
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
                throw new Error(result && result.error || ndText('Hàm deal không trả về nội dung'));
            }

            const responseText = await Rule.helpers.requestText(previewChapter.url, { cache: false });
            const doc = Rule.helpers.parseHtml(responseText);
            const res = { response: doc, responseText, status: 200 };
            const request = { raw: previewChapter };
            if (activeRule.contentCheck && !await getFromRule(activeRule.contentCheck,
                Object.assign((selector) => $(selector, doc).length > 0, { document: doc }), [res, request], false)) {
                throw new Error(ndText('Trang tải về không có nội dung chương hợp lệ'));
            }
            let title = await getFromRule(activeRule.chapterTitle, { attr: 'text', document: doc }, [res, request], '');
            title = title || previewChapter.title || $('title', doc).eq(0).text();
            let content = previewChapter.content || await getFromRule(activeRule.content,
                Object.assign((selector) => extractChapterContent(selector, doc), { document: doc }), [res, request], '');
            if (Array.isArray(content)) content = content.join('\n');
            if (!String(content || '').trim()) throw new Error(ndText('Không tìm thấy nội dung chương'));
            return { title, content, rule: activeRule };
        };
        const initializeChapterPicker = () => {
            const root = getNovelDownloaderUIRoot(true) || document.body;
            root.querySelectorAll('.nd-chapter-picker-modal,.nd-chapter-preview-modal').forEach((node) => node.remove());

            const picker = document.createElement('div');
            picker.className = 'nd-chapter-picker-modal nd-modal';
            picker.innerHTML = [
                '<section class="nd-window is-large" role="dialog" aria-modal="true" aria-label="Chọn chương tải">',
                '  <header class="nd-window-head"><h2 class="nd-window-title">Chọn chương tải</h2><button type="button" class="nd-close" data-action="close-picker" aria-label="Đóng">×</button></header>',
                '  <div class="nd-chapter-picker-controls">',
                '    <label for="ndChapterRangeInput">Phạm vi tải xuống</label>',
                '    <input id="ndChapterRangeInput" type="text" placeholder="Ví dụ: 1-25, 35, 50">',
                '    <div class="nd-chapter-range-status nd-note" data-tone="info"></div>',
                '  </div>',
                '  <div class="nd-chapter-legend"><span class="is-normal">Chương thường</span><span class="is-vip">Chương VIP</span></div>',
                '  <div class="nd-chapter-card-list"></div>',
                `  <footer class="nd-window-foot"><button type="button" data-action="preview-chapter" hidden>${icon('eye')}<span>Lấy thử chap</span></button><button type="button" class="primary" data-action="apply-picker">${icon('check')}<span>Xong</span></button></footer>`,
                '</section>'
            ].join('');

            const preview = document.createElement('div');
            preview.className = 'nd-chapter-preview-modal nd-modal is-top';
            preview.innerHTML = [
                '<section class="nd-window" role="dialog" aria-modal="true" aria-label="Nội dung chương xem thử">',
                '  <header class="nd-window-head"><h2 class="nd-window-title" data-role="preview-title">Lấy thử chap</h2><button type="button" class="nd-close" data-action="close-preview" aria-label="Đóng">×</button></header>',
                '  <div class="nd-chapter-preview-state nd-note" data-role="preview-state">Đang tải...</div>',
                '  <pre data-role="preview-content"></pre>',
                `  <footer class="nd-window-foot"><button type="button" class="primary" data-action="copy-chapter" disabled>${icon('copy')}<span>Copy chương</span></button></footer>`,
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
            const hiddenRange = container.find('[name="limit"] [name="range"]');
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
                    ? ' ' + ndText('Có {0} chương VIP sẽ được bỏ qua vì chưa bật “Chương VIP”.', selectedVipCount)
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

                const batchCount = String(container.find('[name="batch"]').val() || '').split('\n').filter((line) => line.trim()).length;
                if (batchCount) container.find('[name="range-summary"]').text(ndText('{0} URL hàng loạt', batchCount));
                syncTitleTemplates();
            };

            const closePicker = () => picker.classList.remove('is-visible');
            const closePreview = () => preview.classList.remove('is-visible');
            const copyTextToClipboard = async (value) => {
                if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                    try {
                        await navigator.clipboard.writeText(value);
                        return;
                    } catch (error) {
                        console.warn(ndText('[ND] Clipboard API không khả dụng, chuyển sang cách copy dự phòng:'), error);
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
                if (!copied) throw new Error(ndText('Trình duyệt từ chối quyền copy'));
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
                try {
                    const result = await loadChapterPreview(chapter);
                    const chapterTitle = String(result.title || chapter.title || ndText('Chương xem thử')).replace(/\s+/g, ' ').trim();
                    const previewRule = result.rule || Storage.rule;
                    const imageUrls = previewRule.comic ? getChapterImageUrls(result.content, chapter.url, previewRule) : null;
                    const chapterContent = imageUrls
                        ? imageUrls.join('\n')
                        : await processChapterContentForOutput(result.content, previewRule, 'text');
                    previewTitle.textContent = `${index + 1}. ${chapterTitle}`;
                    previewState.dataset.tone = 'success';
                    previewState.textContent = imageUrls
                        ? ndText('Chương có {0} ảnh.', imageUrls.length)
                        : ndText('Đã lấy và xử lý nội dung như file xuất.');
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
                    previewButton.querySelector('span').textContent = ndText('Lấy thử chap {0}', previewIndex + 1);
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
                        window.NDUITheme.flash(copyChapterButton, ndText('Đã copy'));
                    } catch (error) {
                        preview.querySelector('[data-role="preview-state"]').dataset.tone = 'error';
                        preview.querySelector('[data-role="preview-state"]').textContent = ndText('Không copy được: {0}', error && error.message ? error.message : error);
                    }
                }
            });
            picker.addEventListener('nd-language-change', updateSelection);
            rangeInput.addEventListener('input', updateSelection);
            container.find('[name="config"] [name="vip"]').off('change.ndChapterPicker').on('change.ndChapterPicker', updateSelection);
            container.find('[name="batch"]').off('input.ndChapterPicker').on('input.ndChapterPicker', updateSelection);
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
        container.find('input,select,textarea,[name="buttons"] button').not('[name="uiLanguage"],[name="uiTheme"]').attr('disabled', 'disabled');
        const speedInputs = container.find('.is-numbers input');
        let speedScope = 'global';
        const syncSpeedUi = () => {
            const own = getRuleSpeed();
            const isRule = speedScope === 'rule';
            container.find('[name="speed-scope"]').each((_, button) => button.setAttribute('aria-pressed', String(button.value === speedScope)));
            container.find('[name="reset-speed"]').prop('hidden', !isRule || !Object.keys(own).length);
            speedInputs.each((_, input) => {
                const { name } = input;
                const { min, max } = getSpeedLimit(name);
                input.value = (isRule ? own : globalSpeed)[name] ?? '';
                input.placeholder = isRule ? Config[name] : speedDefaults[name];
                let text = '';
                if (!isRule) text = Config[name] === Number(globalSpeed[name]) ? '' : ndText('Web này: {0}', Config[name]);
                else if (min) text = ndText('Tối thiểu {0}', min);
                else if (max) text = ndText('Tối đa {0}', max);
                const tag = container.find(`[data-speed="${name}"]`)[0];
                tag.textContent = text;
                tag.hidden = !text;
            });
            // Đổi số giữa lúc tải thì hàng đợi đang chạy cũng nhận số mới.
            for (const name of ['thread', 'timeout']) xhr.storage.config.set(name, Config[name]);
        };
        speedInputs.on('change', ({ target }) => {
            const { name } = target;
            const value = target.value === '' ? null : Math.max(Number(target.min), Number(target.value));
            if (speedScope === 'rule') {
                const own = { ...getRuleSpeed() };
                if (value === null) delete own[name];
                else own[name] = clampSpeed(name, value);
                saveRuleSpeed(own);
            } else {
                Config[name] = value ?? speedDefaults[name];
                saveConfig();
            }
            syncSpeedUi();
        });
        container.find('[name="speed-scope"]').on('click', (event) => {
            speedScope = event.currentTarget.value;
            syncSpeedUi();
        });
        container.find('[name="reset-speed"]').on('click', () => {
            saveRuleSpeed({});
            syncSpeedUi();
        });
        // Ví dụ lấy từ chính các chương sắp tải, chưa có mục lục thì dùng tên mẫu.
        const getSampleTitles = (count) => {
            const showVip = container.find('[name="config"] [name="vip"]').prop('checked');
            const titles = parseChapterRange(container.find('[name="limit"] [name="range"]').val(), chapters ? chapters.length : 0).indexes
                .map((index) => chapters[index]).filter((chapter) => chapter.title && (showVip || !chapterIsVip(chapter)))
                .slice(0, count).map((chapter) => chapter.title);
            return titles.length ? titles : ['第1章 初遇', '第2章 重逢', '第3章'].slice(0, count);
        };
        function syncTitleTemplates() {
            const active = Config.titleRename || '';
            const chip = (value, className = '') => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = className;
                button.dataset.template = value;
                button.setAttribute('aria-pressed', String(value === active));
                if (value) renderTitleTemplate(button, value);
                else button.textContent = ndText('Giữ nguyên');
                return button;
            };
            const tool = (action, label, iconName) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'ghost nd-icon-btn';
                button.dataset.action = action;
                button.title = label;
                button.setAttribute('aria-label', label);
                button.innerHTML = icon(iconName);
                return button;
            };
            const addButton = tool('add', ndText('Tạo mẫu tên chương'), 'plus');
            addButton.classList.remove('nd-icon-btn');
            addButton.append(ndText('Tạo mẫu'));
            container.find('[name="title-templates"]')[0].replaceChildren(
                chip(''), ...getTitleTemplates().map((template) => chip(template)), addButton
            );
            const preview = container.find('[name="title-preview"]')[0];
            preview.hidden = !active;
            if (!active) return;
            renderTitlePreview(preview, active, getSampleTitles(1));
            preview.append(tool('edit', ndText('Sửa mẫu tên chương'), 'edit'));
        }
        container.find('.nd-rename').on('click', 'button[data-template],button[data-action]', (event) => {
            const { template, action } = event.currentTarget.dataset;
            if (action) {
                openTitleTemplateEditor({
                    template: action === 'edit' ? Config.titleRename : '',
                    titles: getSampleTitles(3),
                    onSave: syncTitleTemplates,
                });
                return;
            }
            Config.titleRename = template;
            saveConfig();
            syncTitleTemplates();
            [...container.find('[data-template]')].find((button) => button.dataset.template === template).focus();
        });
        container.find('[name="config"]').find('input,select,textarea').not('[name="batch"]').not(speedInputs).on('change', function (e) {
            const { name } = e.target;
            let value = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' ? (e.target.value || this.placeholder) * 1 : (e.target.value || e.target.placeholder);
            if (e.target.type === 'checkbox' && value && e.target.getAttribute('confirm')) {
                value = window.confirm(e.target.getAttribute('confirm'));
                e.target.checked = value;
            }
            Config[name] = value;
            saveConfig();
            if (name === 'uiTheme') window.NDUITheme.setTheme(value);
            if (name === 'uiLanguage') {
                uiLanguage = resolveUiLanguage(value);
                uiRoot.querySelectorAll('[data-nd-localized]').forEach((panel) => {
                    panel.dispatchEvent(new Event('nd-language-change'));
                });
                toggleAdvancedConfig(true);
                if (chapters) syncConsoleButtons();
                syncCustomRuleEditorUi(container);
                syncSpeedUi();
                syncTitleTemplates();
                updateDownloadDirUI();
                container.find('[name="mode"]').text(ndText(Storage.mode === 1 ? 'Chế độ mục lục' : 'Chế độ chương'));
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
        syncSpeedUi();
        syncTitleTemplates();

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
        container.find('[name="choose-download-dir"]').on('click', async () => {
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
                    console.warn(ndText('Chọn thư mục bị huỷ hoặc lỗi'), e);
                    ndShowToast(ndText('Lỗi khi chọn thư mục:') + ' ' + (e && e.message ? e.message : e), 'error', 5000);
                }
            }
        });

        // Khi thay đổi checkbox Ghi nhớ
        container.find('[name="rememberDownloadDir"]').on('change', async function () {
            const isChecked = this.checked;
            const storageKey = downloadDirStorageKey; // Khóa lưu theo link hiện tại

            Config.rememberDownloadDir = isChecked;
            saveConfig();
            ndShowToast(isChecked ? ndText('Đã bật "Ghi nhớ thư mục".') : ndText('Đã tắt "Ghi nhớ thư mục".'), 'info', 2500);

            if (isChecked) {
                if (Storage.downloadDirHandle && storageKey) {
                    try {
                        await fileSave.saveDirHandle(Storage.downloadDirHandle, storageKey);
                    } catch (error) {
                        console.warn(ndText('saveDirHandle lỗi:'), error);
                        ndShowToast(ndText('Không thể lưu ghi nhớ thư mục.'), 'warning', 3000);
                    }
                }
            } else if (storageKey) {
                try {
                    await fileSave.clearSavedDirHandle(storageKey);
                } catch (error) {
                    console.warn(ndText('clearSavedDirHandle lỗi:'), error);
                }
            }
        });
        // set initial ui
        updateDownloadDirUI();

        container.find('[name="buttons"]').find('[name="download"]').on('click', async (e) => {
            const format = $(e.currentTarget).attr('format');
            const rangeValue = String(container.find('[name="limit"] [name="range"]').val() || '').trim();
            const batchValue = String(container.find('[name="batch"]').val() || '').trim();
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
            if (format === 'tm' && !await tmTranslateLink.isAvailable()) {
                ndShowToast(ndText('Chưa thấy TM Translate 3.5.5.21 trở lên. Hãy cài hoặc cập nhật, bật nó cho trang này rồi tải lại trang.'), 'warning', 7000);
                return;
            }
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

            chapters.forEach((chapter, index) => { chapter.catalogOrder = index + 1; });
            let selectedForDownload = chapters.slice();
            Storage.rule.vip = { ...Storage.rule, ...Storage.rule.vip || {} };

            // 限制下载范围
            if (container.find('[name="limit"] [name="range"]').val()) {
                const parsedRange = parseChapterRange(container.find('[name="limit"] [name="range"]').val(), chapters.length);
                selectedForDownload = parsedRange.indexes.map((index) => chapters[index]).filter(Boolean);
            }
            Storage.book.chapters = Config.vip
                ? selectedForDownload
                : selectedForDownload.filter((chapter) => !chapterIsVip(chapter));
            if (container.find('[name="batch"]').val()) {
                Storage.book.chapters = container.find('[name="batch"]').val().split('\n').filter((i) => i)
                    .map((i) => {
                        const url = new URL(i, window.location.href).href;
                        return chaptersDownloaded.find((i) => i.url === url)
                            || (chapters[0]?.contentVariant && chapters.find(i => i.url === url))
                            || { url };
                    });
            }
            Storage.book.chapters = insertAddedChapters(Storage.book.chapters, addedChapters, Config);
            let tmTransfer = null;
            if (format === 'tm') {
                try {
                    tmTransfer = await tmTranslateLink.offer(Storage.book, chapters);
                } catch (error) {
                    ndShowToast(ndText('TM Translate không nhận truyện: {0}', error.message), 'error', 6000);
                }
                if (!tmTransfer) {
                    container.find('[name="buttons"]').find('[name="download"]').attr('disabled', null);
                    $(window).off('blur').off('focus');
                    return;
                }
                Storage.book.chapters = tmTransfer.chapters;
            }
            chaptersArr = Storage.book.chapters.map((i) => i.url);
            const catalogKeys = new Set(chapters.map((chapter) => getChapterPathKey(chapter.url)));

            let activeResumeTaskId = pendingResumeTaskId && pendingResumeData ? pendingResumeTaskId : null;
            if (!activeResumeTaskId && failedTaskId) {
                // The task may have been deleted in the download manager since it failed.
                const { queue } = await TaskManager.getState();
                if (queue.some((task) => task.id === failedTaskId)) activeResumeTaskId = failedTaskId;
            }
            failedTaskId = null;
            if (activeResumeTaskId && typeof TaskManager.consumeResumeRequest === 'function') {
                await TaskManager.consumeResumeRequest(activeResumeTaskId);
                pendingResumeTaskId = null;
                pendingResumeData = null;
            }
            let downloadManagerTaskId = null;
            let downloadManagerCancelled = false;
            let downloadManagerFailed = false;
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
                    batch: batchValue
                },
                progress: getDownloadManagerProgress()
            });
            const persistDownloadResumeData = async () => {
                if (!downloadManagerTaskId || typeof TaskManager.saveResumeData !== 'function') return;
                try {
                    await TaskManager.saveResumeData(downloadManagerTaskId, buildDownloadResumeData());
                } catch (error) {
                    console.warn(ndText('[ND] Không thể lưu dữ liệu tiếp tục:'), error);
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
                    console.warn(ndText('[ND] Không thể cập nhật download manager:'), error);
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
                    console.warn(ndText('[ND] Không thể ghi lỗi vào download manager:'), managerError);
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
                    console.warn(ndText('[ND] Không thể hoàn tất download manager:'), error);
                }
            };
            const archiveDownloadManagerTask = async (status, patch = {}) => {
                if (!downloadManagerTaskId || typeof TaskManager.archiveTask !== 'function') return;
                try {
                    await TaskManager.archiveTask(downloadManagerTaskId, status, Object.assign({
                        progress: getDownloadManagerProgress()
                    }, patch));
                } catch (error) {
                    console.warn(ndText('[ND] Không thể ghi lịch sử download manager:'), error);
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
                            try { xhr.stop(); } catch (stopError) { console.warn(ndText('[ND] Không thể dừng xhr:'), stopError); }
                            if (typeof resolveDownloadManagerWait === 'function') {
                                resolveDownloadManagerWait();
                                resolveDownloadManagerWait = null;
                            }
                            container.find('[name="buttons"]').find('[name="download"]').attr('disabled', null);
                            container.find('[name="buttons"]').find('[name="force-save"]').attr('disabled', 'disabled');
                            $(window).off('blur').off('focus');
                            if (Storage.audio) Storage.audio.pause();
                            if (Storage.title) document.title = Storage.title;
                            failedTaskId = null;
                            await finishDownloadManagerTask('cancelled');
                            ndShowToast(ndText('Đã hủy task tải xuống.'), 'info', 2500);
                        },
                        retry: async () => {
                            if (downloadManagerTaskId && !downloadManagerFailed) {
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
                    const activeTitle = activeSessionTasks[0].bookTitle || activeSessionTasks[0].domain || ndText('một truyện khác');
                    const choice = await showCustomConfirm(
                        ndText('Đang tải "{0}" trong tab khác. Thêm vào hàng chờ để giảm nguy cơ bị giới hạn truy cập.', activeTitle),
                        ['Thêm vào hàng chờ', 'Tải song song'],
                        { buttonClasses: ['primary', ''] }
                    );
                    downloadInParallel = choice === 'tải song song'; // i18n-ignore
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
                console.warn(ndText('[ND] Không thể tạo task download manager:'), error);
                if (downloadManagerTaskId) {
                    try {
                        await startDownloadSessionHeartbeat('downloading', {
                            waitingForSlot: false,
                            coordinationFallback: true
                        });
                    } catch (heartbeatError) {
                        console.warn(ndText('[ND] Không thể khởi động heartbeat dự phòng:'), heartbeatError);
                    }
                }
            }
            const onComplete = async (force) => {
                const failedChapters = Storage.book.chapters.filter(c => !(c.contentRaw || c.content));
                if (failedChapters.length > 0 && !force) {
                    console.warn(ndText('%cPhát hiện {0} chương tải thất bại. Quá trình tạo file sẽ bị tạm dừng.', failedChapters.length), "color: red; font-weight: bold;");
                    console.warn(ndText('Các chương lỗi:'), failedChapters.map(c => c.url));
                    alert(ndText('Có {0} chương bị lỗi. Bấm tải lại để thử các chương lỗi hoặc chọn Buộc lưu để lưu các chương đã tải.', failedChapters.length));
                    const errorSummary = ndText('{0} chương tải thất bại', failedChapters.length);
                    if (downloadManagerTaskId && getCompletedChapterCount()) {
                        // Finishing the task deletes its saved chapters, so keep it queued for a later resume.
                        await stopDownloadSessionHeartbeat();
                        await persistDownloadResumeData();
                        await syncDownloadManagerTask('failed', { errorSummary, meta: { waitingForSlot: false } });
                        downloadManagerFailed = true;
                        failedTaskId = downloadManagerTaskId;
                    } else {
                        await finishDownloadManagerTask('failed', { errorSummary });
                    }
                    $(window).off('blur').off('focus');
                    Storage.audio.pause();
                    document.title = Storage.title;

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

                    if (Config.volume && !(Storage.rule.comic && format !== 'epub')) {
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
                    if (!rule.comic) {
                        content = await processChapterContentForOutput(content, rule, format);
                    } else if (!chapter.isVolumeHeading) {
                        content = getChapterImageUrls(content, chapter.url, rule)
                            .map((url) => `<img data-src="${ndEscapeHtml(url)}">`).join('');
                    }
                    chapter.content = content;

                    if (!chapter.title) continue;
                    chapter.title = chapter.title.replace(/\s+/g, ' ').trim();
                }
                //Thêm vào
                if (!force && Storage.rule.onComplete && typeof Storage.rule.onComplete === 'function') {
                    console.log(ndText('Gọi hàm onComplete của rule sau khi hoàn tất...'));
                    try {
                        await Storage.rule.onComplete(Storage.book.chapters);
                    } catch (e) {
                        console.error(ndText('Lỗi khi thực thi onComplete của rule:'), e);
                    }
                }

                //hết
                // Buộc lưu chạy khi các chương khác còn đang tải, nên không được thay danh sách trong bảng.
                const trackImages = Storage.rule.comic && !force ? createComicTracker(chapters) : undefined;
                const exported = await downloadTo[format](chapters, {
                    onGroupProgress: trackImages,
                    epubVersion,
                    tmTransfer,
                    isCancelled: () => downloadManagerCancelled,
                    onImageProgress: (completed, total, bytes) => {
                        updateMainProgress(completed, total);
                        const size = bytes ? ` · ${(bytes / 1048576).toFixed(1)} MB` : '';
                        container.find('[name="progress-text"]').text(ndText('{0} / {1} ảnh', completed, total) + size);
                        document.title = `[${ndText('{0} / {1} ảnh', completed, total)}]${Storage.title}`;
                    },
                });
                if (downloadManagerCancelled) return;
                const missingImages = exported?.missingImages || 0;
                const missingImageSummary = missingImages ? ndText('Thiếu {0} ảnh không tải được', missingImages) : '';
                if (missingImages) ndShowToast(missingImageSummary, 'warning', 8000);
                if (force) {
                    await archiveDownloadManagerTask('forced_saved', {
                        forcedSavedAt: new Date().toISOString(),
                        errorSummary: failedChapters.length ? ndText('{0} chương chưa tải khi buộc lưu', failedChapters.length) : missingImageSummary
                    });
                    await persistDownloadResumeData();
                } else {
                    await finishDownloadManagerTask(
                        failedChapters.length > 0 || missingImages ? 'completed_with_errors' : 'completed',
                        missingImages ? { errorSummary: missingImageSummary } : {}
                    );
                }
                if (!force) {
                    container.find('[name="buttons"]').find('[name="download"]').attr('disabled', null);
                    $(window).off('blur').off('focus');
                    Storage.audio.pause();
                    document.title = Storage.title;
                }
            };
            container.find('[name="buttons"]').find('[name="force-save"]').attr('disabled', null).off('click').on('click', async () => {
                await onComplete(true);
                //Thêm vào
                if (Storage.rule.onComplete && typeof Storage.rule.onComplete === 'function') {
                    console.log(ndText('Gọi hàm onComplete của rule khi Force Save...'));
                    try {
                        await Storage.rule.onComplete(Storage.book.chapters);
                    } catch (e) {
                        console.error(ndText('Lỗi khi thực thi onComplete của rule (Force Save):'), e);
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
                console.error(ndText('[ND] Tải chương thất bại:'), chapter.title || chapter.url || ndText('Không rõ chương'), status, message);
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
                const firstPageUrl = chapter.addedFrom || chapter.url;
                let anchor = chapter;
                for (const url of chapterRelative) {
                    if (next && !Config.addChapterNext && !isNextPageOfChapter(firstPageUrl, url)) continue;
                    // A chapter that the catalog already lists is up to the selected range, not another page of this one.
                    if (catalogKeys.has(getChapterPathKey(url))) continue;
                    if (chaptersArr.includes(url) || vipChapters.includes(url)) continue;
                    const chapterNew = chaptersDownloaded.find((i) => i.url === url) || { url };
                    chapterNew.addedFrom = firstPageUrl;
                    chapterNew.addedBefore = !next;
                    if (!addedChapters.includes(chapterNew)) addedChapters.push(chapterNew);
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
                            currentRunList.iframe.push(chapterNew);
                        } else if (rule.popup) {
                            currentRunList.popup.push(chapterNew);
                        } else if (rule.deal && typeof rule.deal === 'function') {
                            currentRunList.deal.push(chapterNew);
                        } else {
                            currentRunList.download.push(chapterNew);
                        }
                    }
                }
            };
            //thêm
            const getCompletedChapterCount = () => Storage.book.chapters.filter(ch => Boolean(ch.contentRaw || ch.content)).length;
            const setMainProgress = (completed = getCompletedChapterCount()) => {
                updateMainProgress(completed, Storage.book.chapters.length);
            };
            setMainProgress();
            const completedCount = getCompletedChapterCount();
            document.title = `[${completedCount}/${Storage.book.chapters.length}]${Storage.title}`;
            await syncDownloadManagerTask('downloading');

            function updateProgress(isSuccess = true) {
                const currentCompleted = getCompletedChapterCount();
                setMainProgress(currentCompleted);
                document.title = `[${currentCompleted}/${Storage.book.chapters.length}]${Storage.title}`;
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
                        console.warn(ndText('%cNội dung chương \'{0}\' có vẻ rỗng hoặc quá ngắn. Đánh dấu là lỗi.', chapter.title), "color: orange;");
                        chapter.contentRaw = ''; // Đánh dấu lỗi để có thể thử lại
                        throw new Error(ndText('Nội dung rỗng hoặc quá ngắn')); // Ném lỗi để onChapterFailed xử lý
                    } else {
                        assertComicChapter(content, chapter.url, rule);
                        chapter.content = content;
                        chapter.contentRaw = content;
                        chapter.document = res.responseText;
                    }
                    //hết
                    if (Config.addChapterPrev) await checkRelativeChapter(res, request, false);
                    await checkRelativeChapter(res, request, true);
                } else {
                    console.warn(ndText('%cContentCheck thất bại cho chương \'{0}\'. Đánh dấu là lỗi.', chapter.title), "color: orange;");
                    chapter.contentRaw = '';
                    throw new Error(ndText('ContentCheck thất bại')); // Ném lỗi để onChapterFailed xử lý
                }
                updateProgress(true);
                await persistDownloadResumeData();
            };
            //thêm
            //thêm
            // === THỰC THI TUẦN TỰ ===

            // Mở chương trong iframe rồi chạy rule.iframe. Quá thời gian hoặc bị hủy thì báo lỗi thay vì đợi mãi.
            const openChapterIframe = (iframe, chapter, rule) => new Promise((resolve, reject) => {
                const limit = Config.timeout > 0 ? Config.timeout : Infinity;
                let deadline = Date.now() + limit;
                const timer = setInterval(() => {
                    if (!downloadManagerCancelled && Date.now() < deadline) return;
                    clearInterval(timer);
                    reject(new Error(ndText('Timeout khi tải {0}', chapter.url)));
                }, 200);
                iframe.one('load', async () => {
                    try {
                        const win = iframe[0].contentWindow;
                        if (typeof rule.iframe === 'function') {
                            // Rule có thể phải cuộn hết một chương dài nên được nhiều thời gian hơn lúc mở trang.
                            deadline = Date.now() + Math.max(limit, 180000);
                            await rule.iframe(win);
                        }
                        resolve({ response: win.document, responseText: win.document.documentElement.outerHTML });
                    } catch (error) {
                        reject(error);
                    } finally {
                        clearInterval(timer);
                    }
                }).attr('src', chapter.url).css('visibility', 'hidden').appendTo('body');
            });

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
            let currentRunList = { iframe: [], popup: [], deal: [], download: [] };
            for (let attempt = 0; attempt <= maxAttempts; attempt++) {
                if (downloadManagerCancelled) break;
                let chaptersToProcess;
                if (attempt === 0) {
                    // Lần đầu tiên, xử lý tất cả chương
                    console.log(ndText('Bắt đầu lần tải đầu tiên...'));
                    chaptersToProcess = Storage.book.chapters.filter(c => !c.contentRaw);
                } else {
                    // Các lần sau, chỉ xử lý các chương bị lỗi
                    chaptersToProcess = Storage.book.chapters.filter(c => !c.contentRaw);
                    if (chaptersToProcess.length === 0) {
                        console.log(ndText('%cTất cả chương đã được tải thành công. Không cần thử lại.'), "color: green;");
                        break; // Thoát khỏi vòng lặp nếu không còn chương lỗi
                    }
                    console.log(ndText('%cLần thử lại {0}/{1}: Còn lại {2} chương lỗi.', attempt, Config.retry, chaptersToProcess.length), "color: orange; font-weight: bold;");
                    console.log(ndText('%cĐang chờ {0} giây... trước khi tiếp tục.', Config.delayBetweenChapters / 1000), "color: orange");
                    await sleepWithPause(Config.delayBetweenChapters);
                }

                currentRunList = classifyChapters(chaptersToProcess);

                const hasPendingChapters = Object.values(currentRunList).some((list) => list.length > 0);

                // Init xhr dialog once per attempt so progress UI works for both download + deal flows
                // Không còn chương nào cần tải thì giữ nguyên danh sách của lượt trước.
                if (hasPendingChapters || !xhr.storage.getSelf().config) try {
                    xhr.init({
                        retry: 0,
                        thread: Math.max(1, Config.thread),
                        timeout: Config.timeout,
                        onfailed: onChapterFailed,
                        onfailedEvery: onChapterFailedEvery,
                        checkLoad: async (res) => (res.status >= 200 && res.status < 300),
                        loadLabel: Storage.rule.comic ? 'Đã lấy link ảnh' : '',
                    });
                    if (hasPendingChapters) xhr.showDialog();
                } catch (e) {
                    // ignore: some environments might not have xhr dialog
                }

                // 1. Xử lý 'deal'
                if (currentRunList.deal.length > 0) {
                    console.log(ndText('Bắt đầu xử lý (deal) {0} chương.', currentRunList.deal.length));
                    for (const chapter of currentRunList.deal) {
                        if (downloadManagerCancelled) break;
                        if (chapter.contentRaw) continue; // Bỏ qua nếu đã được xử lý bởi logic khác trong cùng lần chạy
                        await waitIfPaused();
                        if (Config.delayBetweenChapters > 0) {
                            logDownloadDetail(ndText('%cĐang chờ {0} giây... trước khi tiếp tục.', Config.delayBetweenChapters / 1000), "color: orange");
                            await sleepWithPause(Config.delayBetweenChapters);
                        }
                        logDownloadDetail(ndText('%cBắt đầu xử lý (deal) chương: {0}', chapter.title || chapter.url), "color: purple;");
                        let taskIndex = null;
                        try {
                            if (xhr.manual && typeof xhr.manual.add === 'function') {
                                taskIndex = xhr.manual.add({ url: chapter.url, title: chapter.title || '' });
                            }
                        } catch (e) { /* ignore */ }
                        try {
                            const rule = vipChapters.includes(chapter.url) ? Storage.rule.vip : Storage.rule;
                            const result = await rule.deal(chapter);
                            assertComicChapter(typeof result === 'string' ? result : result?.content, chapter.url, rule);
                            if (typeof result === "string") {
                                if (result.trim().length < 1) throw new Error(ndText('Nội dung rỗng hoặc quá ngắn'));
                                chapter.document = result;
                                chapter.contentRaw = result;
                                chapter.content = result;
                            } else if (result && result.content) {
                                if (result.content.trim().length < 1) throw new Error(ndText('Nội dung rỗng hoặc quá ngắn'));
                                chapter.document = result.content;
                                chapter.contentRaw = result.content;
                                chapter.content = result.content;
                                if (result.title) chapter.title = result.title;
                            } else {
                                throw new Error(result?.error || ndText('Hàm deal không trả về nội dung'));
                            }
                            updateProgress();
                            await persistDownloadResumeData();
                            try {
                                if (taskIndex !== null && xhr.manual && typeof xhr.manual.done === 'function') {
                                    xhr.manual.done(taskIndex, { title: chapter.title || '' });
                                }
                            } catch (e) { /* ignore */ }
                        } catch (error) {
                            console.error(ndText('%cLỗi khi thực thi deal cho chương: {0}', chapter.title || chapter.url), "color: red;", error);
                            chapter.contentRaw = '';
                            chapter.content = '';
                            chapter.document = '';
                            await recordDownloadManagerError(chapter, error, 'deal');
                            if (error?.ndAccessLimit) {
                                downloadManagerCancelled = true;
                                ndShowToast(error.message, 'warning', 10000);
                            } else if (error && error.ndVerificationCancelled) {
                                downloadManagerCancelled = true;
                                console.warn(ndText('Đã dừng tải vì user hủy hoặc chưa vượt qua mã xác minh.'));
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
                    console.log(ndText('Bắt đầu xử lý tải xuống {0} chương theo lô.', currentRunList.download.length));
                    const chunkSize = Math.max(1, Config.thread);

                    for (let i = 0, batch = 1; ; batch++) {
                        // retry: 0 khiến thư viện báo xong lô ngay khi chương vừa bắt đầu tải.
                        // Đợi các chương còn dở để không bị tính nhầm là lỗi, và để nhận thêm trang sau của chúng.
                        while (i >= currentRunList.download.length && !downloadManagerCancelled
                            && xhr.storage.get('list').some((task) => task.status === 'downloading')) {
                            await sleep(100);
                        }
                        if (downloadManagerCancelled || i >= currentRunList.download.length) break;
                        if (batch > 1 && Config.delayBetweenChapters > 0) {
                            logDownloadDetail(ndText('%cĐang chờ {0} giây... trước khi tiếp tục.', Config.delayBetweenChapters / 1000), "color: orange");
                            await sleepWithPause(Config.delayBetweenChapters);
                        }
                        if (downloadManagerCancelled) break;
                        const chunk = currentRunList.download.slice(i, i + chunkSize);
                        const currentChunkNum = batch;
                        i += chunk.length;
                        logDownloadDetail(ndText('%cĐang xử lý lô {0} (gồm {1} chương)', currentChunkNum, chunk.length), "color: blue; font-weight: bold;");

                        // Đồng bộ: đợi đến khi thư viện hoàn tất xử lý xong (đã await onload handler)
                        xhr.storage.config.set('thread', Math.min(chunkSize, chunk.length));
                        await new Promise(resolveChunk => {
                            resolveDownloadManagerWait = resolveChunk;
                            xhr.storage.config.set('onComplete', async () => {
                                logDownloadDetail(ndText('%cĐã hoàn thành lô {0}.', currentChunkNum), "color: green;");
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
                    }
                    await waitIfPaused();
                }

                // 3. Xử lý 'iframe'
                if (currentRunList.iframe.length > 0) {
                    console.log(ndText('Bắt đầu xử lý (iframe) {0} chương.', currentRunList.iframe.length));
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
                        const iframe = $('<iframe>');
                        try {
                            await originalOnChapterLoad(await openChapterIframe(iframe, chapter, rule), { raw: chapter });
                            try {
                                if (taskIndex !== null && xhr.manual && typeof xhr.manual.done === 'function') {
                                    xhr.manual.done(taskIndex, { title: chapter.title || '' });
                                }
                            } catch (e) { /* ignore */ }
                        } catch (error) {
                            if (downloadManagerCancelled) break;
                            console.error(ndText('%cLỗi khi xử lý iframe cho chương: {0}', chapter.title || chapter.url), "color: red;", error);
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
                            iframe.remove();
                        }
                        if (Config.delayBetweenChapters > 0) await sleepWithPause(Config.delayBetweenChapters);
                    }
                }

                // 4. Xử lý 'popup'
                if (currentRunList.popup.length > 0) {
                    console.log(ndText('Bắt đầu xử lý (popup) {0} chương.', currentRunList.popup.length));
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
                            console.error(ndText('%cLỗi khi xử lý popup cho chương: {0}', chapter.title || chapter.url), "color: red;", error);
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
            console.log(ndText('Tất cả các lần tải và thử lại đã hoàn tất. Chuẩn bị lưu file...'));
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
        container.find('[name="exit"],[name="toggle-opacity"],[name="toggle-console"],[name="show-console"]').on('click', async (e) => {
            const name = $(e.currentTarget).attr('name');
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
                $(e.currentTarget).attr('aria-pressed', String(container.hasClass('opacity01')));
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
        container.find('[name="info"] :is(input,textarea)').on('change input', (e) => (Storage.book[$(e.target).attr('name')] = e.target.value));
        $(coverInput).on('input', () => delete Storage.book.coverBlob).on('change', refreshCover);

        // style
        const style = [
            '.novel-downloader-v3{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:var(--nd-ui-z-main);display:flex;flex-direction:column;width:min(620px,calc(100vw - 24px));max-height:calc(100vh - 24px);border-radius:var(--nd-ui-radius-lg);background:var(--nd-ui-bg);box-shadow:var(--nd-ui-shadow);overflow:hidden;pointer-events:auto;}',
            '.novel-downloader-v3.opacity01,.nd-follow-main-opacity{opacity:.1!important;}',
            '.novel-downloader-v3.opacity01:hover,.nd-follow-main-opacity:hover{opacity:.6!important;}',
            '.novel-downloader-v3 .nd-logo{flex:none;width:30px;height:30px;}',
            '.novel-downloader-v3 .nd-main-heading{flex:1 1 auto;min-width:0;}',
            '.novel-downloader-v3 span[title]{cursor:help;text-decoration:underline dotted var(--nd-ui-line-strong);text-underline-offset:3px;}',
            '.novel-downloader-v3 .nd-hint-btn{display:none;width:32px;min-height:32px;margin:-7px -6px -7px 0;padding:0;border:0;background:none;vertical-align:middle;}',
            '.novel-downloader-v3 .nd-hint-btn::before{content:"?";display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:var(--nd-ui-accent-soft);color:var(--nd-ui-accent);font-size:12px;font-weight:700;line-height:1;}',
            '.novel-downloader-v3 .nd-hint-btn[aria-expanded="true"]::before{background:var(--nd-ui-accent);color:var(--nd-ui-on-accent);}',
            '@media(hover:none),(pointer:coarse){.novel-downloader-v3 .nd-hint-btn{display:inline-flex;}}',
            '.nd-hint{position:fixed;z-index:var(--nd-ui-z-toast);width:max-content;max-width:min(320px,calc(100vw - 16px));max-height:60vh;padding:10px 12px;border:1px solid var(--nd-ui-line);border-radius:var(--nd-ui-radius);background:var(--nd-ui-bg);color:var(--nd-ui-text);box-shadow:var(--nd-ui-shadow-sm);white-space:pre-line;overflow:auto;pointer-events:auto;}',
            '.novel-downloader-v3 .nd-main-links{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin:-8px -8px 10px;}',
            '.novel-downloader-v3 .nd-main-links>*{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:3px;min-width:0;padding:7px 2px;border:1px solid transparent;border-radius:var(--nd-ui-radius);font-size:12px;font-weight:600;line-height:1.25;text-align:center;text-decoration:none;}',
            '.novel-downloader-v3 .nd-main-links .nd-icon{width:21px;height:21px;}',
            '.novel-downloader-v3 .nd-main-links a:hover{background:var(--nd-ui-accent-soft);}',
            '.novel-downloader-v3 .nd-main-section{padding:12px 0;border-top:1px solid var(--nd-ui-line);}',
            '.novel-downloader-v3 .nd-main-section:last-child{padding-bottom:0;}',
            '.novel-downloader-v3 .nd-main-section-head{display:flex;align-items:center;gap:8px;margin:-5px -8px 5px 0;}',
            '.novel-downloader-v3 .nd-main-section-head h3{margin:0;}',
            '.novel-downloader-v3 .nd-main-section-head .nd-icon-btn{margin-left:auto;}',
            '.novel-downloader-v3 .nd-main-book{display:grid;grid-template:"cover title" auto "cover writer" auto "cover intro" minmax(64px,1fr) "url url" auto / 108px minmax(0,1fr);gap:8px 14px;}',
            '.novel-downloader-v3 .nd-main-book .is-title{grid-area:title;}',
            '.novel-downloader-v3 .nd-main-book .is-title input{font-weight:700;}',
            '.novel-downloader-v3 .nd-main-book .is-writer{grid-area:writer;}',
            '.novel-downloader-v3 .nd-main-book [name="intro"]{grid-area:intro;height:100%;}',
            '.novel-downloader-v3 .nd-main-book .is-cover-url{grid-area:url;}',
            '.novel-downloader-v3 .nd-main-cover{grid-area:cover;display:grid;gap:4px;align-content:start;}',
            '.novel-downloader-v3 .nd-main-cover-frame{display:grid;place-items:center;aspect-ratio:3/4;border:1px solid var(--nd-ui-line);border-radius:var(--nd-ui-radius);background:var(--nd-ui-bg-soft);color:var(--nd-ui-line-strong);overflow:hidden;}',
            '.novel-downloader-v3 .nd-main-cover-frame>*{grid-area:1/1;}',
            '.novel-downloader-v3 .nd-main-cover-frame .nd-icon{width:34px;height:34px;}',
            '.novel-downloader-v3 .nd-main-cover-frame canvas{display:none;width:100%;height:100%;object-fit:cover;}',
            '.novel-downloader-v3 [data-state="ready"] .nd-main-cover-frame canvas{display:block;}',
            '.novel-downloader-v3 [data-state="ready"] .nd-main-cover-frame .nd-icon{display:none;}',
            '.novel-downloader-v3 [data-state="loading"] .nd-main-cover-frame .nd-icon{animation:nd-cover-wait 1s ease-in-out infinite alternate;}',
            '@keyframes nd-cover-wait{to{opacity:.35;}}',
            '.novel-downloader-v3 [data-state="error"] .nd-main-cover-frame{border-style:dashed;border-color:var(--nd-ui-line-strong);}',
            '.novel-downloader-v3 .nd-main-cover-actions{display:flex;justify-content:center;gap:4px;}',
            '.novel-downloader-v3 [aria-expanded="true"].nd-icon-btn,.novel-downloader-v3 [aria-pressed="true"]{background:var(--nd-ui-accent-soft);}',
            '.novel-downloader-v3 .nd-main-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;}',
            '.novel-downloader-v3 [name="downloadDirDisplay"]{flex:1 1 200px;width:auto;}',
            '.novel-downloader-v3 .nd-main-checks{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px 16px;}',
            '.novel-downloader-v3 [name="vip"]:checked+span{color:var(--nd-ui-warn);font-weight:600;}',
            '.novel-downloader-v3 .nd-main-toggle{justify-content:flex-start;gap:8px;width:100%;border-color:transparent;background:var(--nd-ui-bg-soft);}',
            '.novel-downloader-v3 .nd-main-toggle:hover{background:var(--nd-ui-bg-hover);}',
            '.novel-downloader-v3 .nd-main-toggle [data-icon="chevron"]{margin-left:auto;transition:transform .15s;}',
            '.novel-downloader-v3 .nd-main-toggle[aria-expanded="true"] [data-icon="chevron"]{transform:rotate(180deg);}',
            '.novel-downloader-v3 .useless{display:none;gap:12px;padding-top:16px;}',
            '.novel-downloader-v3 .useless.is-visible{display:grid;}',
            '.novel-downloader-v3 .useless h3{margin:0;}',
            '.novel-downloader-v3 .useless h3:not(:first-child){margin-top:8px;padding-top:16px;border-top:1px solid var(--nd-ui-line);}',
            '.novel-downloader-v3 .nd-main-subhead{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px;padding-top:12px;border-top:1px solid var(--nd-ui-line);}',
            '.novel-downloader-v3 .nd-main-subhead h3{margin-right:auto;}',
            '.novel-downloader-v3 .nd-main-scope{display:flex;}',
            '.novel-downloader-v3 .nd-main-scope button{border-color:var(--nd-ui-line);color:var(--nd-ui-muted);font-size:12px;}',
            '.novel-downloader-v3 .nd-main-scope button[aria-pressed="true"]{color:var(--nd-ui-accent-hover);}',
            '.novel-downloader-v3 .nd-main-scope button:first-child{border-radius:var(--nd-ui-radius) 0 0 var(--nd-ui-radius);}',
            '.novel-downloader-v3 .nd-main-scope button:last-child{margin-left:-1px;border-radius:0 var(--nd-ui-radius) var(--nd-ui-radius) 0;}',
            '.novel-downloader-v3 .nd-speed-label{display:flex;align-items:center;justify-content:space-between;gap:6px;}',
            '.novel-downloader-v3 .nd-speed-label .nd-tag{flex:none;}',
            '.novel-downloader-v3 .nd-main-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));align-items:end;gap:10px 16px;}',
            '.novel-downloader-v3 .nd-rename{display:grid;gap:7px;}',
            '.novel-downloader-v3 .nd-rename>span{justify-self:start;font-weight:600;}',
            '.nd-rename-list,.nd-rename-insert{display:flex;flex-wrap:wrap;align-items:center;gap:6px;}',
            '.nd-rename-list [data-template]{flex-wrap:wrap;justify-content:flex-start;gap:0;border-color:var(--nd-ui-line);font-weight:400;text-align:left;}',
            '.novel-downloader-v3 .nd-rename-list [aria-pressed="true"]{border-color:var(--nd-ui-accent);background:var(--nd-ui-bg);box-shadow:inset 0 0 0 1px var(--nd-ui-accent);}',
            '.nd-rename-literal{white-space:pre-wrap;overflow-wrap:anywhere;}',
            '.nd-rename-preview{display:grid;gap:6px;padding:8px 12px;border-radius:var(--nd-ui-radius);background:var(--nd-ui-bg-soft);}',
            '.novel-downloader-v3 .nd-rename-preview{grid-template-columns:minmax(0,1fr) auto;align-items:center;padding:2px 2px 2px 12px;}',
            '.nd-rename-sample{display:flex;flex-wrap:wrap;gap:0 8px;overflow-wrap:anywhere;}',
            '.nd-rename-sample>*{min-width:0;}',
            '.nd-rename-insert .nd-icon{width:15px;height:15px;}',
            '.nd-rename-insert button{padding:4px 10px 4px 7px;gap:4px;border-radius:99px;}',
            '.nd-rename-editor{display:flex;flex-wrap:wrap;align-items:center;gap:4px 0;min-height:44px;padding:5px 8px;border:1px solid var(--nd-ui-line-strong);border-radius:var(--nd-ui-radius);font-size:16px;}',
            '.nd-rename-editor:focus-within{outline:2px solid var(--nd-ui-accent);outline-offset:1px;}',
            '.nd-rename-editor .nd-tag{min-height:28px;border:0;font-size:13px;}',
            '.nd-rename-text{position:relative;display:inline-grid;min-width:14px;max-width:100%;min-height:30px;align-items:center;cursor:text;}',
            '.nd-rename-text:last-child{flex:1 1 auto;}',
            '.nd-rename-text::after{content:attr(data-value);padding:0 3px;white-space:pre;overflow:hidden;visibility:hidden;}',
            '.nd-rename-text input{position:absolute;inset:0;width:100%;min-width:0;min-height:30px;padding:0 3px;border:0;background:none;font-size:16px;outline:none!important;}',
            '.novel-downloader-v3 .nd-main-sentence input{display:inline-block;width:64px;margin:0 2px;}',
            '.novel-downloader-v3 .nd-main-foot{flex:none;display:grid;gap:12px;padding:12px 18px;border-top:1px solid var(--nd-ui-line);background:var(--nd-ui-bg-soft);}',
            '.novel-downloader-v3 [name="progress"]{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px;}',
            '.novel-downloader-v3 [name="progress-text"]{font-weight:700;font-variant-numeric:tabular-nums;}',
            '.novel-downloader-v3 [name="buttons"]{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;}',
            '.novel-downloader-v3 .nd-main-downloads{flex:1 1 300px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}',
            '.novel-downloader-v3.is-comic .nd-main-downloads{grid-template-columns:repeat(3,minmax(0,1fr));}',
            '.novel-downloader-v3:not(.is-comic) .nd-main-downloads [format="cbz"],.novel-downloader-v3.is-comic .nd-main-downloads :is([format="text"],[format="tm"]){display:none;}',
            '.novel-downloader-v3 .nd-main-downloads button{min-height:38px;padding:5px 6px;}',
            '.novel-downloader-v3 .nd-main-tools{display:flex;align-items:center;gap:4px;margin-left:auto;}',
            '.novel-downloader-v3 [name="force-save"]:disabled{display:none;}',
            '.novel-downloader-v3 [name="toggle-console"].is-off{color:var(--nd-ui-muted);}',

            '.nd-chapter-picker-controls{flex:none;display:grid;gap:6px;padding:14px 18px 10px;}',
            '.nd-chapter-picker-controls label{font-weight:600;}',
            '.nd-chapter-legend{flex:none;display:flex;gap:16px;padding:0 18px 10px;border-bottom:1px solid var(--nd-ui-line);color:var(--nd-ui-muted);font-size:12px;}',
            '.nd-chapter-legend span:before{content:"";display:inline-block;width:10px;height:10px;margin-right:6px;border-radius:3px;vertical-align:-1px;background:var(--nd-ui-line-strong);}',
            '.nd-chapter-legend .is-vip:before{background:var(--nd-ui-warn);}',
            '.nd-chapter-card-list{flex:1 1 auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(270px,100%),1fr));gap:6px;min-height:120px;padding:12px 18px;overflow:auto;align-content:start;}',
            '.nd-chapter-card{display:grid;grid-template-columns:46px minmax(0,1fr);justify-content:stretch;align-items:stretch;gap:0;min-height:42px;padding:0;border-color:var(--nd-ui-line);font-weight:400;text-align:left;overflow:hidden;}',
            '.nd-chapter-card:hover{border-color:var(--nd-ui-accent);}',
            '.nd-chapter-card.is-in-range{border-color:var(--nd-ui-accent);background:var(--nd-ui-accent-soft);}',
            '.nd-chapter-card.is-preview-selected{box-shadow:0 0 0 2px var(--nd-ui-accent);}',
            '.nd-chapter-number{display:flex;align-items:center;justify-content:center;background:var(--nd-ui-bg-hover);font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;}',
            '.nd-chapter-card.is-in-range .nd-chapter-number{background:var(--nd-ui-accent);color:var(--nd-ui-on-accent);}',
            '.nd-chapter-card.is-vip .nd-chapter-number{background:var(--nd-ui-warn-soft);color:var(--nd-ui-warn);}',
            '.nd-chapter-card.is-vip.is-in-range .nd-chapter-number{background:var(--nd-ui-warn);color:var(--nd-ui-on-accent);}',
            '.nd-chapter-title{display:flex;align-items:center;min-width:0;padding:7px 10px;overflow-wrap:anywhere;}',
            '.nd-chapter-preview-state{flex:none;margin:12px 18px 0;}',
            '.nd-chapter-preview-modal pre{flex:1 1 auto;min-height:180px;margin:0;padding:16px 18px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:15px/1.75 var(--nd-ui-font);}',

            '@media(max-width:640px){.novel-downloader-v3{width:calc(100vw - 16px);max-height:calc(100dvh - 16px);}.novel-downloader-v3 .nd-main-foot{padding:10px 14px;}.novel-downloader-v3 .nd-main-links{margin:-8px -8px 8px;}.novel-downloader-v3 .nd-main-links>*{font-size:11px;}.novel-downloader-v3 .nd-main-book{grid-template-columns:96px minmax(0,1fr);gap:8px 12px;}.novel-downloader-v3 .nd-main-downloads{flex-basis:210px;gap:6px;}.novel-downloader-v3 [name="buttons"]{gap:8px;}.novel-downloader-v3 .nd-main-downloads button{gap:4px;padding:5px 2px;}.novel-downloader-v3 .nd-main-tools{gap:0;}.nd-chapter-picker-controls,.nd-chapter-legend,.nd-chapter-card-list{padding-left:14px;padding-right:14px;}}',
        ].join('');
        ensureNovelDownloaderUIStyle('novel-downloader-style', style).className = 'novel-downloader-style';

        const chapterMarkerStyle = [
            '[novel-downloader-chapter]:before{content:attr(order)"-"!important;}',
            '[novel-downloader-chapter]:before{color:#4b5a94!important;}',
            '[novel-downloader-chapter="vip"]:before{color:#8a5200!important;}',
        ].join('');
        $('<style class="novel-downloader-style novel-downloader-style-chapter-base">').text(chapterMarkerStyle).appendTo('head');

        container.find('label:has([name="rememberDownloadDir"])').hide();

        // rule
        container.find('[name="rule"]').html(`<a href="${window.location.origin}" target="_blank">${ndText(Storage.rule.siteName)}</a>`);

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
                    console.error(ndText('Không thể lấy trang thông tin sách:'), error);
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
            // html() để lại &amp;, &lt;... trong văn án. Textarea giải mã chúng mà không tạo thẻ.
            Storage.book.intro = $('<textarea>').html(html2Text(introContainer.html() || introContainer.text(), Storage.rule.contentReplace)).val().trim();
            delete Storage.book.coverBlob; // Rule có thể tự gán coverBlob khi lấy bìa.
            Storage.book.cover = await getFromRule(Storage.rule.cover, { attr: 'src', document: infoPage || document }, [], '');
            for (const name of ['title', 'writer', 'intro', 'cover']) {
                container.find(`[name="info"] [name="${name}"]`).first().val(Storage.book[name] || '');
            }
            refreshCover();
            return Storage.book;
        };

        const loadChapterList = async () => {
            let loadedChapters = [];
            let loadedVipChapters = [];
            if (Storage.mode === 1) {
                container.find('[name="mode"]').text(ndText('Chế độ mục lục'));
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
                container.find('[name="mode"]').text(ndText('Chế độ chương'));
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

        const runRefreshAction = async (button, action, successText) => {
            if (!button || button.disabled) return;
            const originalText = button.title;
            button.disabled = true;
            button.classList.add('is-loading');
            try {
                await action();
                ndShowToast(ndText(successText), 'success', 2500);
            } catch (error) {
                if (error?.ndSelectionCancelled) return;
                console.error(ndText('[ND] {0} thất bại:', originalText), error);
                ndShowToast(ndText('{0} thất bại: {1}', originalText, error && error.message ? error.message : error), 'error', 4500);
            } finally {
                button.classList.remove('is-loading');
                button.disabled = false;
            }
        };
        reloadBookInfo = async (button) => runRefreshAction(
            button,
            async () => {
                if (typeof Storage.rule.refreshInfo === 'function') await Storage.rule.refreshInfo();
                await loadBookInfo();
            },
            'Đã lấy lại thông tin sách.'
        );
        reloadChapterList = async (button) => runRefreshAction(
            button,
            async () => {
                if (typeof Storage.rule.refreshChapters === 'function') await Storage.rule.refreshChapters();
                const previousChapters = chapters.slice();
                const previousByUrl = new Map(previousChapters.map((chapter) => [normalizeChapterUrlKey(chapter && chapter.url), chapter]));
                const refreshed = await loadChapterList();
                if (previousChapters[0]?.contentVariant !== refreshed.chapters[0]?.contentVariant) {
                    pendingResumeData = null;
                    pendingResumeTaskId = null;
                    addedChapters.length = 0;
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
                    console.log(ndText('[ND] User chọn nạp dữ liệu tải dở task {0}: {1}/{2} chương đã có nội dung.', pendingResumeTaskId, resumeCandidate.loadedCount, resumeCandidate.total));
                } else {
                    console.log(ndText('[ND] User chọn tải mới, bỏ qua dữ liệu tải dở task {0}.', resumeCandidate.task.id));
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
                console.warn(ndText('[ND] Bỏ qua dữ liệu tải dở vì URL nguồn không khớp. saved={0}, current={1}', resumeSourceUrl, currentResumeUrl));
                ndShowToast(ndText('Bỏ qua dữ liệu tải dở vì không cùng URL truyện.'), 'warning', 3500);
                pendingResumeData = null;
                pendingResumeTaskId = null;
            }
        }

        if (pendingResumeData && Array.isArray(pendingResumeData.chapters) && pendingResumeData.chapters.length) {
            const currentCover = Storage.book.cover;
            Storage.book = Object.assign(Storage.book, pendingResumeData.book || {});
            if (Storage.book.cover !== currentCover) delete Storage.book.coverBlob;
            addedChapters.push(...pendingResumeData.chapters.filter((chapter) => chapter.addedFrom));
            chapters = mergeResumeChapters(pendingResumeData.chapters.filter((chapter) => !chapter.addedFrom), chapters);
            vipChapters = Array.isArray(pendingResumeData.vipChapters) ? pendingResumeData.vipChapters.slice() : vipChapters;
            chaptersDownloaded.splice(0, chaptersDownloaded.length, ...chapters.filter(chapter => chapter.contentRaw || chapter.content));
            container.find('[name="limit"] [name="range"]').val('');
            container.find('[name="batch"]').val('');
            for (const name of ['title', 'writer', 'intro', 'cover']) {
                container.find(`[name="info"] [name="${name}"]`).first().val(Storage.book[name] || '');
            }
            if (Storage.book.cover !== currentCover) refreshCover();
            console.log(ndText('[ND] Đã nạp dữ liệu tiếp tục task {0}: {1}/{2} chương đã có nội dung.', pendingResumeTaskId, chaptersDownloaded.length, chapters.length));
            ndShowToast(ndText('Tiếp tục tải: đã có {0} chương.', `${chaptersDownloaded.length}/${chapters.length}`), 'info', 3000);
        }
        updateMainProgress(chaptersDownloaded.length, chapters.length);
        initializeChapterPicker();

        container.find('input,select,textarea,[name="buttons"] button').attr('disabled', null);
        container.find('[name="buttons"] button').filter('[raw-disabled="disabled"]').attr('raw-disabled', null).attr('disabled', 'disabled');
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
            console.warn(ndText('[ND] Không thể đọc yêu cầu tiếp tục:'), error);
            return null;
        }
    }

    async function openNovelDownloaderUiFromEntry() {
        const resumeRequest = await getPendingResumeRequest();
        init();
        await showUI({ resumeRequest });
        updateNovelDownloaderLauncherVisibility();
        if (!resumeRequest && isNovelDownloaderMainVisible()) downloadManager.suggestCleanup();
    }


    const trigger = $('<div class="novel-downloader-trigger" style="position:fixed;top:0px;left:0px;width:1px;height:100%;z-index:999999;background:transparent;pointer-events:auto;"></div>').on({
        dblclick() {
            openNovelDownloaderUiFromEntry();
        },
    });
    (getNovelDownloaderUIRoot(true) || document.body).appendChild(trigger[0]);

    GM_registerMenuCommand(ndText('Download Novel'), () => {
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
    // Control characters and lone surrogates are not allowed in XML, even when escaped.
    const stripInvalidXmlChars = (text) => text.replace(/[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, '');
    const escapeDownloadXml = (value) => stripInvalidXmlChars(String(value || '')).replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
    const getDownloadCreditLines = (credit) => [
        ndText('Tạo bởi {0} v{1} ({2}) | {3} | Nguồn: {4}', credit.projectName, credit.scriptVersion, credit.maintainer, credit.projectUrl, credit.sourceUrl),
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

    function detectImageMime(bytes) {
        const head = String.fromCharCode(...bytes.subarray(0, 12));
        if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg';
        if (head.startsWith('\x89PNG')) return 'image/png';
        if (head.startsWith('GIF8')) return 'image/gif';
        if (head.startsWith('RIFF') && head.endsWith('WEBP')) return 'image/webp';
        if (/^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(new TextDecoder().decode(bytes.subarray(0, 1024)))) return 'image/svg+xml';
        if (/^....ftyp(?:avif|avis)/s.test(head)) return 'image/avif';
        return '';
    }

    // Khung xem trước, nút tải ảnh và EPUB dùng chung một lần tải.
    async function loadBookCover() {
        const { book } = Storage;
        if (book.coverBlob) return book.coverBlob;
        const source = String(book.cover || '');
        if (!source) throw new Error(ndText('Truyện chưa có ảnh bìa'));
        let bytes;
        const inline = source.match(/^data:[^,]*;base64,(.*)$/s);
        if (inline) {
            bytes = ndBase64ToUint8Array(inline[1]);
        } else {
            const url = new URL(source, window.location.href).href;
            bytes = new Uint8Array(await ndFetchArrayBuffer(url, { headers: { Referer: `${window.location.origin}/` } }));
        }
        const type = detectImageMime(bytes);
        if (!type) throw new Error(ndText('Link bìa không trả về ảnh'));
        const blob = new window.Blob([bytes], { type });
        if (Storage.book === book && book.cover === source) book.coverBlob = blob;
        return blob;
    }

    function getEpubImageMeta(blob, fallback = 'image/jpeg') {
        const mime = String(blob && blob.type || fallback).split(';')[0].toLowerCase();
        const known = {
            'image/jpeg': 'jpg',
            'image/jpg': 'jpg',
            'image/png': 'png',
            'image/gif': 'gif',
            'image/svg+xml': 'svg',
            'image/webp': 'webp',
            'image/avif': 'avif'
        };
        return { mime: known[mime] ? (mime === 'image/jpg' ? 'image/jpeg' : mime) : fallback, extension: known[mime] || 'jpg' };
    }

    function serializeEpubFragment(content) {
        const holder = document.createElement('div');
        holder.className = 'chapter-content';
        holder.innerHTML = String(content || '').replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');
        holder.querySelectorAll('script,style,iframe,noscript,template').forEach((node) => node.remove());
        // HTML accepts comments, tags and attributes that are invalid in XML, such as <o:p> or <p "">.
        const comments = document.createTreeWalker(holder, NodeFilter.SHOW_COMMENT);
        const commentNodes = [];
        while (comments.nextNode()) commentNodes.push(comments.currentNode);
        commentNodes.forEach((node) => node.remove());
        const validName = /^(?!xmlns$)[a-z_][\w.-]*$/i;
        holder.querySelectorAll('*').forEach((node) => {
            for (const attribute of [...node.attributes]) {
                if (!attribute.namespaceURI && !validName.test(attribute.name)) node.removeAttributeNode(attribute);
            }
            if (!validName.test(node.localName)) node.replaceWith(...node.childNodes);
        });
        return stripInvalidXmlChars(new XMLSerializer().serializeToString(holder));
    }

    // ============================================================================
    // Images & Comic Export
    // ============================================================================

    // Đọc bằng DOMParser để trình duyệt không tự tải ảnh khi mới chỉ cần link.
    function getChapterImageUrls(content, baseUrl, rule = Storage.rule) {
        const doc = new window.DOMParser().parseFromString(String(content || ''), 'text/html');
        if (typeof rule?.elementRemove === 'string') $(rule.elementRemove, doc.body).remove();
        return [...doc.querySelectorAll('img')].map((node) => getImageUrl(node, baseUrl)).filter(Boolean);
    }

    function getImageUrl(node, baseUrl) {
        const source = ['data-original', 'data-src', 'src'].map((name) => (node.getAttribute(name) || '').trim()).find(Boolean);
        try {
            return source ? new URL(source, baseUrl || window.location.href).href : '';
        } catch (error) {
            console.warn(ndText('[ND] Bỏ qua URL ảnh không hợp lệ: {0}', source));
            return '';
        }
    }

    function assertComicChapter(content, url, rule) {
        if (rule.comic && content && !getChapterImageUrls(content, url, rule).length) throw new Error(ndText('Chương không có ảnh'));
    }

    // Bảng tải liệt kê từng chương truyện tranh, chỉ báo hoàn thành khi chương đã đủ ảnh.
    function createComicTracker(chapters) {
        xhr.init({ retry: 0, timeout: Config.timeout });
        const rows = new Map();
        for (const chapter of chapters) {
            if (chapter.isVolumeHeading || !chapter.content) continue;
            const row = xhr.manual.add({ url: chapter.url, title: chapter.title || '' });
            rows.set(chapter, row);
            xhr.manual.track(row, { status: 'waiting', label: ndText('Chờ tải ảnh') });
        }
        return ({ chapter, images }, status) => {
            if (!rows.has(chapter)) return;
            const loaded = images.filter((image) => image.blob).length;
            const label = status === 'load' ? '' : ndText('{0} / {1} ảnh', loaded, images.length);
            xhr.manual.track(rows.get(chapter), { status, label, loaded, total: images.length });
        };
    }

    // Tampermonkey trên Chrome chỉ cho một GM_xmlhttpRequest chờ phản hồi tại một thời điểm, tính cho mọi script
    // (https://github.com/Tampermonkey/tampermonkey/issues/2215). Một máy chủ im lặng là chặn mọi ảnh phía sau.
    const pageFetchBlockedHosts = new Set();
    async function fetchImageFromPage(url, watchStall, signal) {
        const response = await unsafeWindow.fetch(url, { credentials: 'omit', signal });
        const responseHeaders = [...response.headers].map((header) => header.join(': ')).join('\r\n');
        const chunks = [];
        if (response.ok) {
            const reader = response.body.getReader();
            for (let part = await reader.read(); !part.done; part = await reader.read()) {
                watchStall();
                chunks.push(part.value);
            }
        }
        return { status: response.status, response: await new window.Blob(chunks).arrayBuffer(), responseHeaders };
    }

    // stallLimit: số ms không nhận thêm dữ liệu thì bỏ kết nối. Kết nối bị treo thường chạy lại ngay khi mở kết nối mới.
    function requestImage({ url, referer }, stallLimit) {
        const inline = url.match(/^data:[^,]*;base64,(.*)$/s);
        if (inline) return Promise.resolve({ bytes: ndBase64ToUint8Array(inline[1]), responseHeaders: '' });
        const fail = (message, status) => Object.assign(new Error(message), { status });
        let stallTimer;
        return new Promise((resolve, reject) => {
            let request;
            let stalled = false;
            const { host } = new URL(url);
            const onload = (res) => (res.status >= 200 && res.status < 300 && res.response
                ? resolve({ bytes: new Uint8Array(res.response), responseHeaders: res.responseHeaders || '' })
                : reject(fail(ndText('HTTP {0} khi tải {1}', res.status, url), res.status)));
            const watchStall = () => {
                clearTimeout(stallTimer);
                stallTimer = setTimeout(() => {
                    stalled = true;
                    reject(Object.assign(fail(ndText('Máy chủ ảnh ngừng gửi dữ liệu: {0}', url)), { timedOut: true }));
                    request?.abort?.();
                }, stallLimit);
            };
            watchStall();
            const requestWithManager = () => GM_xmlhttpRequest({
                method: 'GET',
                url,
                onprogress: watchStall,
                headers: referer ? { Referer: referer } : undefined,
                responseType: 'arraybuffer',
                timeout: Config.timeout,
                onload,
                onerror: () => reject(fail(ndText('Không tải được {0}', url))),
                ontimeout: () => reject(Object.assign(fail(ndText('Timeout khi tải {0}', url)), { timedOut: true })),
            });
            if (!Storage.rule.pageFetch || pageFetchBlockedHosts.has(host)) {
                request = requestWithManager();
                return;
            }
            const controller = new window.AbortController();
            request = controller;
            fetchImageFromPage(url, watchStall, controller.signal).then(onload, () => {
                if (stalled) return;
                // CORS, CSP hoặc mất mạng: trình duyệt không cho biết lý do nên thử lại bằng trình quản lý script.
                pageFetchBlockedHosts.add(host);
                watchStall();
                request = requestWithManager();
            });
        }).finally(() => clearTimeout(stallTimer));
    }

    async function downloadImage(image, stallLimit) {
        const { url } = image;
        const startedAt = Date.now();
        let bytes = 0;
        let ok = false;
        let responseHeaders = '';
        try {
            const response = await requestImage(image, stallLimit);
            ({ responseHeaders } = response);
            bytes = response.bytes.length;
            const type = detectImageMime(response.bytes);
            if (!type) throw new Error(ndText('Link không trả về ảnh: {0}', url));
            image.blob = new window.Blob([response.bytes], { type });
            ok = true;
        } finally {
            try {
                Storage.rule.onImage?.({ url, ok, bytes, duration: Date.now() - startedAt, responseHeaders });
            } catch (error) {
                console.warn(error);
            }
        }
    }

    // Ảnh tải xong có blob. Ảnh lỗi giữ nguyên để người gọi thử lại hoặc báo thiếu.
    async function downloadImages(images, { onImage = () => {}, isCancelled = () => false } = {}) {
        const queue = [...new Set(images)].filter((image) => !image.blob);
        const limit = Math.min(Config.imageThread || 4, 10);
        const retries = Math.max(0, Config.retry || 0);
        const worker = async () => {
            while (queue.length && !isCancelled()) {
                const image = queue.shift();
                for (let attempt = 0; attempt <= retries && !image.blob; attempt++) {
                    if (attempt) await waitInMs(1000 * 2 ** (attempt - 1));
                    await xhr.waitWhilePaused();
                    if (isCancelled()) return;
                    try {
                        await downloadImage(image, 20000 * (attempt + 1));
                        onImage(image);
                    } catch (error) {
                        console.warn(ndText('[ND] Lỗi tải ảnh (lần {0}):', attempt + 1), error.message);
                        // Các mã 4xx này không tự hết khi gọi lại cùng một link.
                        if (error.status >= 400 && error.status < 500 && ![408, 425, 429].includes(error.status)) break;
                        // Kết nối mới vẫn treo: xin link ở máy chủ khác thay vì đợi thêm nhiều lần.
                        if (attempt && error.timedOut && Storage.rule.refreshImages) break;
                    }
                }
            }
        };
        await Promise.all(Array.from({ length: Math.max(1, limit) }, worker));
    }

    const getMissingImages = (groups) => [...new Set(groups.flatMap((group) => group.images))].filter((image) => !image.blob);

    // Mỗi group là một chương: { chapter, images: [{ url, referer }] }. onGroup nhận chương đã đủ ảnh,
    // hoặc chương thiếu ảnh khi người dùng chọn lưu luôn. Trả về số ảnh thiếu.
    async function downloadImageGroups(groups, { ask = false, onGroup = async () => {}, onImageProgress = () => {}, onGroupProgress = () => {}, isCancelled = () => false } = {}) {
        const total = new Set(groups.flatMap((group) => group.images)).size;
        let completed = 0;
        let bytes = 0;
        if (total) onImageProgress(0, total);
        let pending = groups;
        while (pending.length) {
            const unfinished = [];
            let failedInRow = 0;
            for (const group of pending) {
                // Hai chương liền không tải được ảnh nào thì web đang chặn hoặc mất mạng, chạy tiếp chỉ tốn thời gian.
                if (ask && failedInRow >= 2) {
                    unfinished.push(group);
                    continue;
                }
                const options = {
                    isCancelled,
                    onImage: (image) => {
                        bytes += image.blob.size;
                        onImageProgress(++completed, total, bytes);
                        onGroupProgress(group, 'downloading');
                    },
                };
                onGroupProgress(group, 'downloading');
                const startedAt = Date.now();
                const startedBytes = bytes;
                await downloadImages(group.images, options);
                if (getMissingImages([group]).length && typeof Storage.rule.refreshImages === 'function' && !isCancelled()) {
                    try {
                        const urls = getChapterImageUrls(await Storage.rule.refreshImages(group.chapter), group.chapter.url);
                        if (urls.length !== group.images.length) throw new Error(ndText('Số ảnh của chương đã thay đổi'));
                        group.images.forEach((image, index) => { if (!image.blob) image.url = urls[index]; });
                        await downloadImages(group.images, options);
                    } catch (error) {
                        console.warn(ndText('[ND] Không lấy lại được link ảnh:'), group.chapter.title, error);
                    }
                }
                if (isCancelled()) return 0;
                if (bytes > startedBytes) {
                    console.log(ndText('[ND] {0}: {1} MB ảnh trong {2} giây, máy chủ {3}', group.chapter.title || '',
                        ((bytes - startedBytes) / 1048576).toFixed(1), Math.round((Date.now() - startedAt) / 1000), new URL(group.images[0].url).host));
                }
                const missing = getMissingImages([group]).length;
                if (missing) {
                    failedInRow = missing === group.images.length ? failedInRow + 1 : 0;
                    unfinished.push(group);
                    onGroupProgress(group, 'error');
                } else {
                    failedInRow = 0;
                    await onGroup(group);
                    onGroupProgress(group, 'load');
                }
            }
            pending = unfinished;
            if (!pending.length || !ask) break;
            const names = pending.slice(0, 5).map((group) => `• ${group.chapter.title || group.chapter.url}`);
            if (pending.length > names.length) names.push('…');
            const choice = await showCustomConfirm(
                `${ndText('Còn {0} ảnh ở {1} chương chưa tải được:', getMissingImages(pending).length, pending.length)}\n${names.join('\n')}`,
                ['Thử lại ảnh lỗi', 'Lưu bản thiếu ảnh'],
                { buttonClasses: ['primary', ''] }
            );
            if (isCancelled()) return 0;
            if (choice !== 'thử lại ảnh lỗi') break; // i18n-ignore
        }
        for (const group of pending) await onGroup(group);
        return getMissingImages(groups).length;
    }

    const cleanFileName = (name) => String(name || '').replace(/[\\/:*?"<>|\s\x00-\x1f]+/g, ' ').trim().slice(0, 120).replace(/[. ]+$/, '');

    function getComicInfoXml({ chapter, images, bookmarks = [] }) {
        const { book } = Storage;
        const fields = {
            Title: chapter.title,
            Series: book.title,
            Number: String(chapter.title || '').match(/(\d+(?:\.\d+)?)\s*[话話回章]|(?:chapter|chap|ch\.?|chương)\s*(\d+(?:\.\d+)?)/i)?.slice(1).find(Boolean), // i18n-ignore
            Summary: book.intro,
            Writer: book.writer,
            Translator: chapter.translator,
            Web: chapter.url,
            PageCount: images.length,
        };
        const body = Object.entries(fields).filter(([, value]) => value)
            .map(([name, value]) => `<${name}>${escapeDownloadXml(value)}</${name}>`).join('');
        // App có hỗ trợ sẽ hiện Bookmark thành mục lục chương.
        const pages = bookmarks.length ? `<Pages>${bookmarks.map(({ index, attributes }) => `<Page Image="${index}" ${attributes}/>`).join('')}</Pages>` : '';
        return `<?xml version="1.0" encoding="UTF-8"?>\n<ComicInfo xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${body}${pages}</ComicInfo>`;
    }

    // perChapter: mỗi chương một file CBZ, lưu ngay khi đủ ảnh để không giữ cả bộ trong bộ nhớ.
    // Ngược lại gộp cả bộ vào một ZIP, mỗi chương một thư mục. merged: gộp cả bộ vào một CBZ.
    async function exportComic(chapters, options, perChapter, merged = false) {
        const bookTitle = cleanFileName(Storage.book.title || chapters[0]?.title) || 'comic';
        const groups = chapters.map((chapter, index) => ({
            chapter,
            number: !Config.sort && chapter.catalogOrder || index + 1,
            images: chapter.isVolumeHeading ? [] : getChapterImageUrls(chapter.content, chapter.url).map((url) => ({ url, referer: chapter.url })),
        })).filter((group) => group.images.length);
        const numberWidth = Math.max(3, ...groups.map((group) => String(group.number).length));
        const usedNames = new Set();
        const getName = ({ chapter, number }) => {
            const base = cleanFileName([String(number).padStart(numberWidth, '0'), chapter.volume, chapter.title].filter(Boolean).join(' '));
            let name = base;
            for (let copy = 2; usedNames.has(name); copy++) name = `${base} (${copy})`;
            usedNames.add(name);
            return name;
        };
        // Nhiều app chỉ xếp trang theo tên file, nên tên trang phải tăng dần qua mọi chương thay vì dùng thư mục.
        const addMergedPages = (zip, cover) => {
            const chapterWidth = Math.max(3, String(groups.length).length);
            const pageWidth = Math.max(3, ...groups.map((group) => String(group.images.length).length));
            const missing = [];
            const bookmarks = [];
            let pageCount = 0;
            if (cover) {
                zip.file(`${'0'.repeat(chapterWidth)}-cover.${getEpubImageMeta(cover).extension}`, cover);
                bookmarks.push({ index: pageCount++, attributes: 'Type="FrontCover"' });
            }
            groups.forEach((group, groupIndex) => {
                let isFirstPage = true;
                group.images.forEach((image, index) => {
                    const page = `${String(groupIndex + 1).padStart(chapterWidth, '0')}-${String(index + 1).padStart(pageWidth, '0')}`;
                    if (!image.blob) {
                        missing.push(`${page}: ${image.url}`);
                        return;
                    }
                    zip.file(`${page}.${getEpubImageMeta(image.blob).extension}`, image.blob);
                    const title = [group.chapter.volume, group.chapter.title].filter(Boolean).join(' ');
                    if (isFirstPage && title) bookmarks.push({ index: pageCount, attributes: `Bookmark="${escapeDownloadXml(title)}"` });
                    isFirstPage = false;
                    pageCount++;
                });
            });
            if (missing.length) zip.file('thieu-anh.txt', missing.join('\n'));
            zip.file('ComicInfo.xml', getComicInfoXml({ chapter: { url: window.location.href }, images: { length: pageCount }, bookmarks }));
        };
        const addPages = (zip, group, folder = '') => {
            const width = Math.max(3, String(group.images.length).length);
            const missing = [];
            group.images.forEach((image, index) => {
                const page = String(index + 1).padStart(width, '0');
                if (image.blob) zip.file(`${folder}${page}.${getEpubImageMeta(image.blob).extension}`, image.blob);
                else missing.push(`${page}: ${image.url}`);
            });
            if (missing.length) zip.file(`${folder}thieu-anh.txt`, missing.join('\n'));
            zip.file(`${folder}ComicInfo.xml`, getComicInfoXml(group));
        };
        // Ảnh đã nén sẵn, nén thêm chỉ tốn CPU.
        const pack = (zip, mimeType) => zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType });
        const book = perChapter ? null : new JSZip();
        let overwriteChoice;

        const missingImages = await downloadImageGroups(groups, {
            ...options,
            ask: true,
            onGroup: async (group) => {
                if (!group.images.some((image) => image.blob)) return;
                if (merged) return;
                const name = getName(group);
                if (book) {
                    addPages(book, group, `${name}/`);
                    return;
                }
                const zip = new JSZip();
                addPages(zip, group);
                await download(await pack(zip, 'application/vnd.comicbook+zip'), `${bookTitle} - ${name}.cbz`, true, {
                    quiet: true,
                    confirmOverwrite: async (ask) => (overwriteChoice = overwriteChoice || await ask()),
                });
                // Giữ dấu đã tải, bỏ dữ liệu ảnh.
                for (const image of group.images) if (image.blob) image.blob = true;
                if (!Storage.downloadDirHandle) await waitInMs(400); // Trình duyệt bỏ bớt file khi nhận quá nhiều lượt lưu cùng lúc.
            },
        });
        if (options.isCancelled?.()) return { missingImages: 0 };
        if (book && groups.some((group) => group.images.some((image) => image.blob))) {
            let cover = null;
            try {
                cover = Storage.book.cover || Storage.book.coverBlob ? await loadBookCover() : null;
                if (cover && !merged) book.file(`cover.${getEpubImageMeta(cover).extension}`, cover);
            } catch (error) {
                console.warn(ndText('[ND] Không tải được ảnh bìa:'), error);
            }
            if (merged) {
                addMergedPages(book, cover);
                const range = [...new Set([groups[0], groups.at(-1)].map((group) => String(group.number).padStart(numberWidth, '0')))].join('-');
                await download(await pack(book, 'application/vnd.comicbook+zip'), `${bookTitle} - ${range}.cbz`);
                return { missingImages };
            }
            await download(await pack(book, 'application/zip'), `${bookTitle}__${cleanFileName(Storage.book.writer) || 'novelDownloader'}.zip`);
        }
        return { missingImages };
    }

    // Đưa truyện sang Thư viện TM Translate qua CustomEvent trên document.
    // Trang web nghe được event này nên chỉ gửi nội dung truyện, không gửi cấu hình hay API của ND.
    const tmTranslateLink = {
        request(message, replyType, { timeout = 0, ackType = '' } = {}) {
            return new Promise((resolve, reject) => {
                let timer = null;
                const finish = (settle, value) => {
                    clearTimeout(timer);
                    document.removeEventListener('tm-translate-to-nd5', onReply);
                    settle(value);
                };
                const onReply = (event) => {
                    let reply;
                    try {
                        reply = JSON.parse(event.detail);
                    } catch (error) {
                        return;
                    }
                    if (!reply || reply.protocol !== 1 || reply.id !== message.id) return;
                    if (reply.type === ackType) clearTimeout(timer);
                    if (reply.type === 'error') finish(reject, new Error(String(reply.message || '')));
                    if (reply.type === replyType) finish(resolve, reply);
                };
                document.addEventListener('tm-translate-to-nd5', onReply);
                if (timeout) timer = setTimeout(() => finish(reject, new Error(ndText('TM Translate không phản hồi'))), timeout);
                document.dispatchEvent(new window.CustomEvent('nd5-to-tm-translate', {
                    detail: JSON.stringify({ protocol: 1, ...message })
                }));
            });
        },
        createId: () => `nd-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
        chapterKey: (chapter) => (chapter.url ? getChapterPathKey(chapter.url) : String(chapter.title || '')),
        async isAvailable() {
            try {
                await this.request({ id: this.createId(), type: 'ping' }, 'pong', { timeout: 1500 });
                return true;
            } catch (error) {
                return false;
            }
        },
        // Hỏi trước khi tải: TM Translate cho biết chương nào còn thiếu. Người dùng hủy thì trả về null.
        async offer(book, catalog) {
            const id = this.createId();
            const answer = await this.request({
                id,
                type: 'offer',
                title: book.title || document.title,
                variant: catalog[0]?.contentVariant || '',
                // Khi người dùng sắp xếp theo URL thì mục lục của web không còn là thứ tự đúng.
                catalog: Config.sort ? [] : catalog.map(this.chapterKey),
                wanted: book.chapters.map(this.chapterKey)
            }, 'answer');
            if (answer.action !== 'accept') return null;
            const volumeStarts = new Map();
            for (const chapter of Config.volume ? catalog : []) {
                if (chapter.volume && !volumeStarts.has(chapter.volume)) volumeStarts.set(chapter.volume, this.chapterKey(chapter));
            }
            return { id, volumeStarts, chapters: answer.missing.map((index) => book.chapters[index]).filter(Boolean) };
        },
        async deliver({ id, volumeStarts }, chapters) {
            const { book } = Storage;
            let cover = '';
            if (book.cover || book.coverBlob) {
                try {
                    const blob = await loadBookCover();
                    cover = await new Promise((resolve, reject) => {
                        const reader = new window.FileReader();
                        reader.onload = () => resolve(reader.result);
                        reader.onerror = () => reject(reader.error);
                        reader.readAsDataURL(blob);
                    });
                } catch (error) {
                    console.warn(ndText('[ND] Bỏ qua bìa khi gửi sang TM Translate:'), error);
                }
            }
            const reply = await this.request({
                id,
                type: 'deliver',
                writer: book.writer || '',
                intro: book.intro || '',
                cover,
                chapters: chapters.filter((chapter) => !chapter.isVolumeHeading && chapter.content).map((chapter) => {
                    const key = this.chapterKey(chapter);
                    const startsVolume = chapter.volume && volumeStarts.get(chapter.volume) === key;
                    return { key, title: `${startsVolume ? `【${chapter.volume}】 ` : ''}${chapter.title || ''}`, text: chapter.content.replace(/^[ \t\u3000]+/gm, '') };
                })
            }, 'done', { timeout: 15000, ackType: 'received' });
            return reply.added;
        }
    };

    const downloadTo = {
        debug: async (chapters) => { // TODO
            console.log(chapters);
        },
        text: async (chapters) => {
            let order = 0;
            const title = Storage.book.title || Storage.book.chapters[0].title;
            const writer = Storage.book.writer || 'novelDownloader';

            let all = [
                ndText('Tên sách: {0}', title),
                Storage.book.writer ? ndText('Tác giả: {0}', writer) : '',
                Config.includeIntro !== false && Storage.book.intro ? ndText('Giới thiệu: {0}', Storage.book.intro) : '',
                Config.reference ? ndText('Lưu ý trước khi đọc: Cuốn sách này được sản xuất bởi user script NovelDownloader') : '',
                Config.reference ? `${ndText('User script được bổ sung và nâng cấp bởi QB.')} ` : '',
                Config.reference ? ndText('Địa chỉ nguồn: {0}', window.location.href) : '',
            ].filter((i) => i);
            all.push('');

            for (let i = 0; i < chapters.length; i++) {
                let { title, content } = chapters[i];
                if (chapters[i].isVolumeHeading) {
                    all.push(title + '\n');
                    continue;
                }
                order++;
                title = applyTitleTemplate(Config.titleRename, title, order);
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
                    cover = await loadBookCover();
                } catch (error) {
                    console.warn(ndText('[ND EPUB] Không tải được bìa gốc, dùng bìa tạo tự động:'), error);
                }
            }
            if (!cover) cover = await getCover(title);
            const coverMeta = getEpubImageMeta(cover);
            const coverName = `cover.${coverMeta.extension}`;

            const assetByUrl = new Map();
            const chapterDoms = chapters.map((chapter) => {
                const contentDom = $('<div>').html(chapter.content || '');
                const nodes = contentDom.find('img').toArray().map((node) => {
                    const url = getImageUrl(node, chapter.url || sourceUrl);
                    if (!url) return { node };
                    if (!assetByUrl.has(url)) assetByUrl.set(url, { url, referer: Storage.rule.comic ? chapter.url : '' });
                    return { node, asset: assetByUrl.get(url) };
                });
                return { chapter, contentDom, nodes, images: nodes.map((item) => item.asset).filter(Boolean) };
            });
            const missingImages = await downloadImageGroups(chapterDoms, { ...options, ask: Boolean(Storage.rule.comic) });
            if (options.isCancelled?.()) return { missingImages: 0 };
            const imageAssets = [...assetByUrl.values()].filter((asset) => asset.blob);
            imageAssets.forEach((asset, index) => {
                const meta = getEpubImageMeta(asset.blob);
                const number = String(index + 1).padStart(4, '0');
                Object.assign(asset, { id: `image-${number}`, name: `image-${number}.${meta.extension}`, mime: meta.mime });
            });
            const preparedContents = chapterDoms.map(({ contentDom, nodes }) => {
                for (const { node, asset } of nodes) {
                    if (asset?.blob) {
                        $(node)
                            .attr('src', `../Images/${asset.name}`)
                            .attr('alt', $(node).attr('alt') || '')
                            .removeAttr('srcset data-src data-original loading');
                    } else {
                        $(node).remove();
                    }
                }
                return contentDom.html() || '';
            });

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
                files['OEBPS/Text/intro.xhtml'] = xhtmlPage(ndText('Giới thiệu'), [
                    `<div><h1>${ndText('Giới thiệu')}</h1>`,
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
                const chapterTitle = String(chapter.title || ndText('Chương {0}', index + 1)).trim();
                files[`OEBPS/Text/${chapterFile}`] = xhtmlPage(chapterTitle, `<div><h3>${escapeDownloadXml(chapterTitle)}</h3>${serializeEpubFragment(preparedContents[index])}</div>`);
                chapterManifest.push(`<item id="${chapterId}" href="Text/${chapterFile}" media-type="application/xhtml+xml"/>`);
                chapterSpine.push(`<itemref idref="${chapterId}"/>`);
                // toc.xhtml shares the chapter directory. The OPF and NCX are one level above.
                tocItems.push(`<li><a href="${chapterFile}">${escapeDownloadXml(chapterTitle)}</a></li>`);
                ncxItems.push(`<navPoint id="nav-${index + ncxChapterStart}" playOrder="${index + ncxChapterStart}"><navLabel><text>${escapeDownloadXml(chapterTitle)}</text></navLabel><content src="Text/${chapterFile}"/></navPoint>`);
            });

            const tocEntries = [introText ? `<li><a href="intro.xhtml">${ndText('Giới thiệu')}</a></li>` : '', ...tocItems].join('');
            const navBody = epubVersion === '3'
                ? `<nav epub:type="toc" id="toc"><h1>${ndText('Mục lục')}</h1><ol>${tocEntries}</ol></nav><nav epub:type="landmarks" hidden="hidden"><ol><li><a epub:type="cover" href="cover.xhtml">${ndText('Bìa')}</a></li><li><a epub:type="toc" href="toc.xhtml">${ndText('Mục lục')}</a></li></ol></nav>`
                : `<div id="toc"><h1>${ndText('Mục lục')}</h1><ol>${tocEntries}</ol></div>`;
            files['OEBPS/Text/toc.xhtml'] = xhtmlPage(ndText('Mục lục'), navBody);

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
            const guide = epubVersion === '2' ? `<guide><reference type="cover" title="${ndText('Bìa')}" href="Text/cover.xhtml"/><reference type="toc" title="${ndText('Mục lục')}" href="Text/toc.xhtml"/></guide>` : '';
            files['OEBPS/content.opf'] = `<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="${epubVersion}.0" unique-identifier="BookId">${commonMetadata}${manifest}${spine}${guide}</package>`;

            if (epubVersion === '2') {
                const tocPlayOrder = introText ? 3 : 2;
                files['OEBPS/toc.ncx'] = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE ncx PUBLIC "-//NISO//DTD ncx 2005-1//EN" "http://www.daisy.org/z3986/2005/ncx-2005-1.dtd"><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${escapeDownloadXml(identifier)}"/><meta name="dtb:depth" content="1"/><meta name="dtb:totalPageCount" content="0"/><meta name="dtb:maxPageNumber" content="0"/></head><docTitle><text>${escapeDownloadXml(title)}</text></docTitle><navMap><navPoint id="nav-1" playOrder="1"><navLabel><text>${ndText('Bìa')}</text></navLabel><content src="Text/cover.xhtml"/></navPoint>${introText ? `<navPoint id="nav-2" playOrder="2"><navLabel><text>${ndText('Giới thiệu')}</text></navLabel><content src="Text/intro.xhtml"/></navPoint>` : ''}<navPoint id="nav-toc" playOrder="${tocPlayOrder}"><navLabel><text>${ndText('Mục lục')}</text></navLabel><content src="Text/toc.xhtml"/></navPoint>${ncxItems.join('')}</navMap></ncx>`;
            }

            const zip = new JSZip();
            zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
            Object.entries(files).forEach(([name, content]) => zip.file(name, content, /^OEBPS\/Images\//.test(name) ? { compression: 'STORE' } : {}));
            const file = await zip.generateAsync({
                type: 'blob',
                compression: 'DEFLATE',
                compressionOptions: { level: 9 },
            });
            download(file, `${title}__${writer}.epub`);
            return { missingImages };
        },
        cbz: (chapters, options = {}) => exportComic(chapters, options, !Config.comicMerge, Config.comicMerge),
        zip: async (chapters, options = {}) => {
            if (Storage.rule.comic) return exportComic(chapters, options, false);
            const { length } = String(chapters.length);
            const title = Storage.book.title || Storage.book.chapters[0].title;
            const writer = Storage.book.writer || 'novelDownloader';
            const credit = getDownloadCredit();

            const files = {};
            files[`${String(0).padStart(length, '0')}-Thong-tin-truyen.txt`] = [
                ndText('Tên sách: {0}', title),
                Storage.book.writer ? ndText('Tác giả: {0}', Storage.book.writer) : '',
                Config.includeIntro !== false && Storage.book.intro ? ndText('Giới thiệu: {0}', Storage.book.intro) : '',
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
        // Lỗi ở đây không được ném ra: chương đã tải vẫn còn để người dùng lưu sang định dạng khác.
        tm: async (chapters, { tmTransfer }) => {
            try {
                const added = await tmTranslateLink.deliver(tmTransfer, chapters);
                ndShowToast(ndText('Đã đưa {0} chương vào Thư viện TM Translate.', added), 'success', 5000);
            } catch (error) {
                console.error(ndText('[ND] Không đưa được truyện vào TM Translate:'), error);
                ndShowToast(ndText('Chưa đưa được vào TM Translate: {0}. Các chương vẫn còn, bấm TXT hoặc EPUB để lưu.', error.message), 'error', 10000);
            }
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
        if (!elems.length) throw new Error(ndText('Không tìm thấy nội dung chương với bộ chọn: {0}', selector));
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

        if (Config.format || format === 'tm') {
            content = html2Text(content, activeRule.contentReplace);
            if (['text', 'zip', 'tm'].includes(format)) content = $('<div>').html(content).text();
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
                console.error(ndText('[ND] Thay thế văn bản bị lặp vô hạn. Quy tắc: {0}', replace));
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
        ensureNovelDownloaderUITheme(uiRoot);

        return new Promise(resolve => {
            const overlay = document.createElement('div');
            overlay.className = 'nd-modal is-prompt is-visible';

            const box = document.createElement('section');
            box.className = 'nd-window is-small';
            box.setAttribute('role', 'dialog');
            box.setAttribute('aria-modal', 'true');

            const msg = document.createElement('div');
            msg.className = 'nd-window-body';
            msg.style.whiteSpace = 'pre-line';
            msg.style.fontSize = '14px';
            msg.textContent = message;

            const btnContainer = document.createElement('footer');
            btnContainer.className = 'nd-window-foot';

            const buttonClasses = options.buttonClasses || ['danger', 'primary', ''];
            buttons.forEach((btnText, index) => {
                const btn = document.createElement('button');
                btn.textContent = ndText(btnText);
                btn.type = 'button';
                btn.className = buttonClasses[index] || '';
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

    async function download(content, name, force, { quiet = false, confirmOverwrite = (ask) => ask() } = {}) {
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
            confirmOverwrite: (fileName) => confirmOverwrite(() => showCustomConfirm(
                ndText('Tệp "{0}" đã tồn tại. Bạn muốn làm gì?', fileName),
                ['Ghi đè', 'Đổi tên', 'Hủy']
            )),
            toast: quiet ? (text, type, duration) => (type === 'error' ? ndShowToast(text, type, duration) : undefined) : ndShowToast,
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
