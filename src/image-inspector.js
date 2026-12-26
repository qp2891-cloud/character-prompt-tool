(function (root, factory) {
  "use strict";
  var colorMetrics;
  var analysisCache;
  if (typeof module !== "undefined" && module.exports) {
    colorMetrics = require("./color-metrics.js");
    analysisCache = require("./analysis-cache.js");
  } else if (root && root.CPT) {
    colorMetrics = root.CPT.colorMetrics;
    analysisCache = root.CPT.analysisCache;
  }
  var api = factory(colorMetrics, analysisCache);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.imageInspector = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function (colorMetrics, analysisCache) {
  "use strict";

  var SUPPORTED_MIME = {
    "image/png": "PNG",
    "image/jpeg": "JPEG",
    "image/jpg": "JPEG",
    "image/webp": "WEBP"
  };

  var MAX_INSPECT_PIXELS = 4096 * 4096;

  function detectMimeByExtension(name) {
    if (typeof name !== "string") return "";
    var lower = name.toLowerCase();
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
    if (lower.endsWith(".webp")) return "image/webp";
    return "";
  }

  function isSupportedImageFile(file) {
    if (!file) return false;
    var mime = String(file.type || "").toLowerCase();
    if (SUPPORTED_MIME[mime]) return true;
    var fallback = detectMimeByExtension(file.name);
    return Boolean(SUPPORTED_MIME[fallback]);
  }

  function normalizeDisplayName(rawName) {
    var name = String(rawName || "image").replace(/[\u0000-\u001f\u007f]/g, "");
    // Strip any accidental directory path prefix.
    var parts = name.split(/[\\/]/);
    return parts[parts.length - 1] || "image";
  }

  function readFileAsArrayBuffer(file) {
    if (typeof file.arrayBuffer === "function") {
      return file.arrayBuffer();
    }
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve(reader.result);
      };
      reader.onerror = function () {
        reject(new Error("파일 바이트를 읽을 수 없습니다."));
      };
      reader.readAsArrayBuffer(file);
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve(String(reader.result || ""));
      };
      reader.onerror = function () {
        reject(new Error("이미지 미리보기를 읽을 수 없습니다."));
      };
      reader.readAsDataURL(file);
    });
  }

  function bytesToDataUrl(bytes, mime) {
    var safeMime = SUPPORTED_MIME[mime] ? mime : "image/png";
    if (typeof Blob !== "undefined" && typeof FileReader !== "undefined") {
      var blob = new Blob([bytes], { type: safeMime });
      return readFileAsDataUrl(blob);
    }
    return Promise.reject(new Error("현재 환경에서 미리보기를 만들 수 없습니다."));
  }

  function delayMs(ms) {
    if (!ms || ms <= 0) return Promise.resolve();
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function decodeImageElement(dataUrl) {
    return new Promise(function (resolve, reject) {
      if (typeof Image === "undefined") {
        reject(new Error("이미지 디코더를 사용할 수 없습니다."));
        return;
      }
      var img = new Image();
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function () {
        reject(new Error("이미지 파일을 열 수 없습니다. 파일이 손상되었거나 지원하지 않는 형식입니다."));
      };
      img.src = dataUrl;
    });
  }

  function inspectAlphaWithCanvas(img, width, height) {
    if (typeof document === "undefined" || !width || !height) {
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

    var pixelCount = width * height;
    if (pixelCount > MAX_INSPECT_PIXELS) {
      return {
        status: "UNINSPECTED",
        reason: "LARGE_IMAGE",
        totalPixels: pixelCount,
        fullyTransparentCount: null,
        semiTransparentCount: null,
        opaqueCount: null,
        hasFullyTransparent: null,
        hasSemiTransparent: null,
        isAllOpaque: null
      };
    }

    try {
      var canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      var ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        return {
          status: "UNINSPECTED",
          reason: "NO_CANVAS_CONTEXT",
          totalPixels: pixelCount,
          fullyTransparentCount: null,
          semiTransparentCount: null,
          opaqueCount: null,
          hasFullyTransparent: null,
          hasSemiTransparent: null,
          isAllOpaque: null
        };
      }
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      var imageData = ctx.getImageData(0, 0, width, height);
      return colorMetrics.analyzeAlphaPixels(imageData.data, width, height);
    } catch (_err) {
      // Never fail upload if canvas readback is blocked or unavailable.
      return {
        status: "UNINSPECTED",
        reason: "CANVAS_READ_BLOCKED",
        totalPixels: pixelCount,
        fullyTransparentCount: null,
        semiTransparentCount: null,
        opaqueCount: null,
        hasFullyTransparent: null,
        hasSemiTransparent: null,
        isAllOpaque: null
      };
    }
  }

  /**
   * Non-destructively reads, hashes, decodes, and inspects PNG/JPEG/WebP files.
   * Never re-encodes or alters original bytes.
   */
  function inspectImageFile(file, options) {
    var opts = options || {};
    var cache = opts.cache || null;

    if (!file) {
      return Promise.reject(new Error("선택된 파일이 없습니다."));
    }
    if (!isSupportedImageFile(file)) {
      return Promise.reject(new Error("PNG, JPEG, WebP 이미지 파일만 넣을 수 있어요."));
    }

    var displayName = normalizeDisplayName(file.name);
    var mime = String(file.type || "").toLowerCase();
    if (!SUPPORTED_MIME[mime]) {
      mime = detectMimeByExtension(displayName);
    }

    return readFileAsArrayBuffer(file).then(function (buffer) {
      var bytes = new Uint8Array(buffer);
      if (bytes.length === 0) {
        throw new Error("빈 파일이라 읽을 수 없어요.");
      }

      var header = colorMetrics.detectImageHeader(bytes);
      if (header.format === "UNKNOWN") {
        throw new Error("이미지 형식을 확인할 수 없어요. 파일이 손상되었거나 PNG·JPEG·WebP가 아니에요.");
      }

      var contentHash = colorMetrics.sha256Hex(bytes);
      var normalizedMime =
        header.format === "PNG" ? "image/png" : header.format === "WEBP" ? "image/webp" : "image/jpeg";

      var runDecode = function () {
        var hookMs =
          typeof opts.getDelayMs === "function"
            ? Number(opts.getDelayMs(displayName, contentHash)) || 0
            : Number(opts.delayMs) || 0;

        return bytesToDataUrl(bytes, normalizedMime)
          .then(function (dataUrl) {
            return delayMs(hookMs).then(function () {
              return dataUrl;
            });
          })
          .then(function (dataUrl) {
            return decodeImageElement(dataUrl).then(function (img) {
              var width = img.naturalWidth || img.width || header.width || 0;
              var height = img.naturalHeight || img.height || header.height || 0;
              if (!width || !height) {
                throw new Error("이미지 크기를 확인할 수 없어요.");
              }
              var alpha = inspectAlphaWithCanvas(img, width, height);
              return {
                contentHash: contentHash,
                mime: normalizedMime,
                format: header.format,
                byteSize: bytes.length,
                width: width,
                height: height,
                hasAlphaChannel: header.hasAlphaChannel,
                alpha: alpha,
                previewUrl: dataUrl
              };
            });
          });
      };

      var promised = cache
        ? cache.getOrRun(contentHash, "image-meta", "v1", runDecode).then(function (res) {
            return res.value;
          })
        : runDecode();

      return promised.then(function (meta) {
        return {
          displayName: displayName,
          contentHash: meta.contentHash,
          mime: meta.mime,
          format: meta.format,
          byteSize: meta.byteSize,
          width: meta.width,
          height: meta.height,
          hasAlphaChannel: meta.hasAlphaChannel,
          alpha: meta.alpha,
          previewUrl: meta.previewUrl
        };
      });
    });
  }

  return {
    SUPPORTED_MIME: SUPPORTED_MIME,
    isSupportedImageFile: isSupportedImageFile,
    normalizeDisplayName: normalizeDisplayName,
    inspectImageFile: inspectImageFile
  };
});
