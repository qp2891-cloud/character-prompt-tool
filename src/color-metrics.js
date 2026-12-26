(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.colorMetrics = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";

  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }

  /**
   * Pure-JS SHA-256 (works on file:// where crypto.subtle is unavailable).
   * @param {Uint8Array|ArrayBuffer} input
   * @returns {string} lowercase hex digest
   */
  function sha256Hex(input) {
    var bytes;
    if (input instanceof Uint8Array) {
      bytes = input;
    } else if (input instanceof ArrayBuffer) {
      bytes = new Uint8Array(input);
    } else if (typeof input === "string") {
      bytes = utf8ToBytes(input);
    } else {
      throw new TypeError("Unsupported input type for sha256Hex");
    }

    var len = bytes.length;
    var bitLen = len * 8;
    var paddedLen = Math.ceil((len + 9) / 64) * 64;
    var padded = new Uint8Array(paddedLen);
    padded.set(bytes, 0);
    padded[len] = 0x80;

    var highBits = Math.floor(bitLen / 0x100000000);
    var lowBits = bitLen >>> 0;
    var view = new DataView(padded.buffer);
    view.setUint32(paddedLen - 8, highBits, false);
    view.setUint32(paddedLen - 4, lowBits, false);

    var h0 = 0x6a09e667;
    var h1 = 0xbb67ae85;
    var h2 = 0x3c6ef372;
    var h3 = 0xa54ff53a;
    var h4 = 0x510e527f;
    var h5 = 0x9b05688c;
    var h6 = 0x1f83d9ab;
    var h7 = 0x5be0cd19;

    var w = new Uint32Array(64);
    for (var offset = 0; offset < paddedLen; offset += 64) {
      for (var i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (var j = 16; j < 64; j++) {
        var s0 = rightRotate(w[j - 15], 7) ^ rightRotate(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        var s1 = rightRotate(w[j - 2], 17) ^ rightRotate(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
      }

      var a = h0;
      var b = h1;
      var c = h2;
      var d = h3;
      var e = h4;
      var f = h5;
      var g = h6;
      var h = h7;

      for (var k = 0; k < 64; k++) {
        var S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (h + S1 + ch + SHA256_K[k] + w[k]) >>> 0;
        var S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }

    return [h0, h1, h2, h3, h4, h5, h6, h7]
      .map(function (word) {
        return word.toString(16).padStart(8, "0");
      })
      .join("");
  }

  function utf8ToBytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str);
    }
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code < 0x80) {
        out.push(code);
      } else if (code < 0x800) {
        out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
        var next = str.charCodeAt(++i);
        var cp = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
      } else {
        out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }
    return new Uint8Array(out);
  }

  /**
   * Pure RGB (0..255) -> HSL (h: 0..360, s: 0..100, l: 0..100).
   * Reference design inspired by color-tools.js; does NOT claim palette extraction.
   */
  function rgbToHsl(r, g, b) {
    var rn = Math.max(0, Math.min(255, Number(r) || 0)) / 255;
    var gn = Math.max(0, Math.min(255, Number(g) || 0)) / 255;
    var bn = Math.max(0, Math.min(255, Number(b) || 0)) / 255;

    var max = Math.max(rn, gn, bn);
    var min = Math.min(rn, gn, bn);
    var d = max - min;
    var h = 0;
    var s = 0;
    var l = (max + min) / 2;

    if (d !== 0) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) {
        h = ((gn - bn) / d) + (gn < bn ? 6 : 0);
      } else if (max === gn) {
        h = ((bn - rn) / d) + 2;
      } else {
        h = ((rn - gn) / d) + 4;
      }
      h /= 6;
    }

    return {
      h: Math.round(h * 360 * 10) / 10,
      s: Math.round(s * 100 * 10) / 10,
      l: Math.round(l * 100 * 10) / 10
    };
  }

  /**
   * Read ASCII string from Uint8Array slice.
   */
  function readAscii(bytes, start, length) {
    var s = "";
    for (var i = 0; i < length && start + i < bytes.length; i++) {
      s += String.fromCharCode(bytes[start + i]);
    }
    return s;
  }

  function readUint32BE(bytes, offset) {
    return (
      ((bytes[offset] << 24) |
        (bytes[offset + 1] << 16) |
        (bytes[offset + 2] << 8) |
        bytes[offset + 3]) >>>
      0
    );
  }

  function readUint32LE(bytes, offset) {
    return (
      (bytes[offset] |
        (bytes[offset + 1] << 8) |
        (bytes[offset + 2] << 16) |
        (bytes[offset + 3] << 24)) >>>
      0
    );
  }

  /**
   * Inspect image header strictly from raw bytes to check format and alpha-channel capability.
   * Does NOT claim background removal completion.
   * @param {Uint8Array} bytes
   * @returns {{ format: string, hasAlphaChannel: boolean|null, width: number|null, height: number|null }}
   */
  function detectImageHeader(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 12) {
      return { format: "UNKNOWN", hasAlphaChannel: null, width: null, height: null };
    }

    // PNG signature: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes.length >= 26 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      var chunkType = readAscii(bytes, 12, 4);
      if (chunkType === "IHDR") {
        var w = readUint32BE(bytes, 16);
        var h = readUint32BE(bytes, 20);
        var colorType = bytes[25];
        // colorType 4 (gray+alpha) or 6 (RGBA) inherently has an alpha channel.
        // Indexed PNG (colorType 3) may contain a tRNS chunk.
        var hasAlpha = colorType === 4 || colorType === 6;
        if (!hasAlpha && (colorType === 3 || colorType === 0 || colorType === 2)) {
          var offset = 8;
          while (offset + 8 <= bytes.length) {
            var cLen = readUint32BE(bytes, offset);
            var cType = readAscii(bytes, offset + 4, 4);
            if (cType === "tRNS") {
              hasAlpha = true;
              break;
            }
            if (cType === "IDAT" || cType === "IEND") {
              break;
            }
            offset += 12 + cLen;
            if (offset <= 8) break;
          }
        }
        return {
          format: "PNG",
          hasAlphaChannel: hasAlpha,
          width: w > 0 ? w : null,
          height: h > 0 ? h : null
        };
      }
      return { format: "PNG", hasAlphaChannel: null, width: null, height: null };
    }

    // JPEG signature: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return { format: "JPEG", hasAlphaChannel: false, width: null, height: null };
    }

    // WebP signature: RIFF....WEBP
    if (
      bytes.length >= 16 &&
      readAscii(bytes, 0, 4) === "RIFF" &&
      readAscii(bytes, 8, 4) === "WEBP"
    ) {
      var fourcc = readAscii(bytes, 12, 4);
      var webpAlpha = null;
      var webpW = null;
      var webpH = null;
      if (fourcc === "VP8X" && bytes.length >= 30) {
        webpAlpha = (bytes[20] & 0x10) !== 0;
        webpW = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
        webpH = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      } else if (fourcc === "VP8L" && bytes.length >= 25) {
        var bits = readUint32LE(bytes, 21);
        webpW = (bits & 0x3fff) + 1;
        webpH = ((bits >> 14) & 0x3fff) + 1;
        webpAlpha = ((bits >> 28) & 0x1) === 1;
      } else if (fourcc === "VP8 " && bytes.length >= 30) {
        webpAlpha = false;
      }
      return { format: "WEBP", hasAlphaChannel: webpAlpha, width: webpW, height: webpH };
    }

    return { format: "UNKNOWN", hasAlphaChannel: null, width: null, height: null };
  }

  /**
   * Non-destructive RGBA alpha pixel analyzer.
   * Distinguishes fully transparent (a === 0), semi-transparent (0 < a < 255), and opaque (a === 255).
   * Does NOT infer palette or declare background removal complete.
   * @param {Uint8ClampedArray|Uint8Array} rgba
   * @param {number} width
   * @param {number} height
   */
  function analyzeAlphaPixels(rgba, width, height) {
    if (!rgba || rgba.length < 4 || !width || !height) {
      return {
        status: "UNINSPECTED",
        totalPixels: 0,
        fullyTransparentCount: null,
        semiTransparentCount: null,
        opaqueCount: null,
        hasFullyTransparent: null,
        hasSemiTransparent: null,
        isAllOpaque: null
      };
    }

    var totalPixels = Math.floor(rgba.length / 4);
    var fullyTransparentCount = 0;
    var semiTransparentCount = 0;
    var opaqueCount = 0;

    for (var i = 3; i < rgba.length; i += 4) {
      var a = rgba[i];
      if (a === 0) {
        fullyTransparentCount++;
      } else if (a < 255) {
        semiTransparentCount++;
      } else {
        opaqueCount++;
      }
    }

    return {
      status: "INSPECTED",
      totalPixels: totalPixels,
      fullyTransparentCount: fullyTransparentCount,
      semiTransparentCount: semiTransparentCount,
      opaqueCount: opaqueCount,
      hasFullyTransparent: fullyTransparentCount > 0,
      hasSemiTransparent: semiTransparentCount > 0,
      isAllOpaque: fullyTransparentCount === 0 && semiTransparentCount === 0
    };
  }

  return {
    sha256Hex: sha256Hex,
    rgbToHsl: rgbToHsl,
    detectImageHeader: detectImageHeader,
    analyzeAlphaPixels: analyzeAlphaPixels
  };
});
