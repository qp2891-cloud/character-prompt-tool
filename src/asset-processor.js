(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.assetProcessor = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";

  var SQRT3 = Math.sqrt(3);

  var PRESET_BACKGROUNDS = {
    checker: { id: "checker", label: "투명 격자", color: null },
    dark: { id: "dark", label: "어두운 빗길/폐허", color: "#181D24" },
    concrete: { id: "concrete", label: "젖은 콘크리트", color: "#3A3E42" },
    day: { id: "day", label: "밝은 햇빛/낮", color: "#B8C2CC" }
  };

  function clampByte(n) {
    return Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
  }

  function colorDistanceRgb(r1, g1, b1, r2, g2, b2) {
    var dr = r1 - r2;
    var dg = g1 - g2;
    var db = b1 - b2;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  }

  /**
   * Samples the 4 corner pixels and returns their average RGB color.
   * Ignores already transparent corners; reports allTransparent if none are opaque.
   */
  function sampleCornerBackgroundColor(rgba, width, height) {
    if (!rgba || !width || !height) {
      return { r: 255, g: 255, b: 255, allTransparent: true };
    }
    var coords = [
      [0, 0],
      [width - 1, 0],
      [0, height - 1],
      [width - 1, height - 1]
    ];
    var sumR = 0;
    var sumG = 0;
    var sumB = 0;
    var count = 0;
    var transparentCount = 0;

    for (var i = 0; i < coords.length; i++) {
      var x = coords[i][0];
      var y = coords[i][1];
      var idx = (y * width + x) * 4;
      if (rgba[idx + 3] >= 16) {
        sumR += rgba[idx];
        sumG += rgba[idx + 1];
        sumB += rgba[idx + 2];
        count += 1;
      } else {
        transparentCount += 1;
      }
    }

    if (count === 0 || transparentCount >= 2) {
      return { r: 255, g: 255, b: 255, allTransparent: true };
    }
    return {
      r: clampByte(sumR / count),
      g: clampByte(sumG / count),
      b: clampByte(sumB / count),
      allTransparent: false
    };
  }

  /**
   * Border-seeded BFS Flood-Fill background removal.
   * NEVER replaces matching colors enclosed inside character outlines (protects ivory armor / pale skin).
   * Non-destructive: returns a new Uint8ClampedArray copy.
   */
  function floodFillRemoveBackground(srcRgba, width, height, options) {
    var opts = options || {};
    var out = new Uint8ClampedArray(srcRgba);
    var total = width * height;
    var target = opts.targetColor || sampleCornerBackgroundColor(srcRgba, width, height);
    var enabled = opts.enabled !== false;

    if (!enabled || total === 0) {
      return { data: out, removedCount: 0, targetColor: target };
    }

    var tol = Math.max(0, Math.min(80, Number(opts.tolerance) || 0));
    var threshold = tol === 0 ? 0 : tol * SQRT3;
    var cleanEdge = opts.cleanEdge !== false;

    var tr = target.r;
    var tg = target.g;
    var tb = target.b;

    var visited = new Uint8Array(total);
    var removed = new Uint8Array(total);
    var queue = new Int32Array(total);
    var head = 0;
    var tail = 0;
    var removedCount = 0;

    function isBackgroundMatch(pixelIdx) {
      var o = pixelIdx * 4;
      var a = out[o + 3];
      if (a === 0) return true;
      var dist = colorDistanceRgb(out[o], out[o + 1], out[o + 2], tr, tg, tb);
      return dist <= threshold;
    }

    function enqueueIfMatch(x, y) {
      var idx = y * width + x;
      if (visited[idx]) return;
      visited[idx] = 1;
      if (isBackgroundMatch(idx)) {
        queue[tail++] = idx;
      }
    }

    // Seed strictly from the 4 outer borders
    for (var bx = 0; bx < width; bx++) {
      enqueueIfMatch(bx, 0);
      if (height > 1) enqueueIfMatch(bx, height - 1);
    }
    for (var by = 1; by < height - 1; by++) {
      enqueueIfMatch(0, by);
      if (width > 1) enqueueIfMatch(width - 1, by);
    }

    while (head < tail) {
      var cur = queue[head++];
      var o = cur * 4;
      if (out[o + 3] !== 0) {
        out[o + 3] = 0;
        removedCount += 1;
      }
      removed[cur] = 1;

      var cx = cur % width;
      var cy = (cur - cx) / width;

      if (cx > 0) enqueueIfMatch(cx - 1, cy);
      if (cx + 1 < width) enqueueIfMatch(cx + 1, cy);
      if (cy > 0) enqueueIfMatch(cx, cy - 1);
      if (cy + 1 < height) enqueueIfMatch(cx, cy + 1);
    }

    // Optional 1px edge halo cleanup on remaining foreground pixels adjacent to removed background
    if (cleanEdge && removedCount > 0) {
      var haloThreshold = Math.max(threshold + 18, threshold * 1.45);
      for (var y = 0; y < height; y++) {
        for (var x = 0; x < width; x++) {
          var idx = y * width + x;
          if (removed[idx]) continue;
          var p = idx * 4;
          var alpha = out[p + 3];
          if (alpha === 0) continue;

          var touchesRemoved =
            (x > 0 && removed[idx - 1]) ||
            (x + 1 < width && removed[idx + 1]) ||
            (y > 0 && removed[idx - width]) ||
            (y + 1 < height && removed[idx + width]);

          if (!touchesRemoved) continue;

          var dist = colorDistanceRgb(out[p], out[p + 1], out[p + 2], tr, tg, tb);
          if (alpha < 235 && dist <= haloThreshold) {
            out[p + 3] = 0;
            removedCount += 1;
          } else if (dist <= haloThreshold * 0.9 && alpha < 255) {
            out[p + 3] = 0;
            removedCount += 1;
          } else if (alpha < 180) {
            // Soft matte fringe touching removed background: gently drop lingering near-transparent halo
            out[p + 3] = Math.round(alpha * 0.35);
          } else if (dist <= haloThreshold && tol > 0) {
            // 1px solid anti-aliased fringe very close to background color
            out[p + 3] = Math.round(alpha * 0.25);
          }
        }
      }
    }

    return {
      data: out,
      removedCount: removedCount,
      targetColor: { r: tr, g: tg, b: tb, allTransparent: Boolean(target.allTransparent) }
    };
  }

  /**
   * Computes tight bounding box of non-transparent pixels.
   */
  function computeAlphaBoundingBox(rgba, width, height, alphaThreshold) {
    var thresh = typeof alphaThreshold === "number" ? alphaThreshold : 8;
    if (!rgba || !width || !height) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, empty: true };
    }

    var minX = width;
    var minY = height;
    var maxX = -1;
    var maxY = -1;

    for (var y = 0; y < height; y++) {
      var rowOff = y * width * 4;
      for (var x = 0; x < width; x++) {
        var a = rgba[rowOff + x * 4 + 3];
        if (a >= thresh) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return {
        minX: 0,
        minY: 0,
        maxX: width - 1,
        maxY: height - 1,
        width: width,
        height: height,
        empty: true
      };
    }

    return {
      minX: minX,
      minY: minY,
      maxX: maxX,
      maxY: maxY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
      empty: false
    };
  }

  /**
   * Calculates output canvas size and destination draw rect for each preset.
   */
  function computePlacementRect(srcW, srcH, preset, options) {
    var opts = options || {};
    var w = Math.max(1, Number(srcW) || 1);
    var h = Math.max(1, Number(srcH) || 1);

    if (preset === "square_1024") {
      var outSize = 1024;
      var margin = Math.round(outSize * 0.08); // ~8% safe margin (82px)
      var inner = outSize - margin * 2; // 860px
      var scaleT = Math.min(inner / w, inner / h);
      var drawWT = Math.max(1, Math.round(w * scaleT));
      var drawHT = Math.max(1, Math.round(h * scaleT));
      return {
        canvasW: outSize,
        canvasH: outSize,
        dx: Math.round((outSize - drawWT) / 2),
        dy: Math.round((outSize - drawHT) / 2),
        drawW: drawWT,
        drawH: drawHT,
        margin: margin
      };
    }

    if (preset === "sprite_2d") {
      var size = Number(opts.spriteSize) || 128;
      if (size !== 64 && size !== 128 && size !== 256 && size !== 512) size = 128;
      var align = opts.align === "center" ? "center" : "bottom-center";
      var pad = Math.max(2, Math.round(size * 0.04));
      var innerW = size - pad * 2;
      var innerH = align === "bottom-center" ? size - pad : size - pad * 2;
      var scaleS = Math.min(innerW / w, innerH / h);
      var drawWS = Math.max(1, Math.round(w * scaleS));
      var drawHS = Math.max(1, Math.round(h * scaleS));
      var dxS = Math.round((size - drawWS) / 2);
      var dyS = align === "bottom-center" ? size - drawHS : Math.round((size - drawHS) / 2);
      return {
        canvasW: size,
        canvasH: size,
        dx: dxS,
        dy: dyS,
        drawW: drawWS,
        drawH: drawHS,
        align: align
      };
    }

    // "original"
    return {
      canvasW: w,
      canvasH: h,
      dx: 0,
      dy: 0,
      drawW: w,
      drawH: h
    };
  }

  /**
   * Computes intermediate halving dimensions so no single downscale step shrinks >2x.
   * Pure function (testable in Node.js without DOM).
   */
  function computeDownscaleSteps(srcW, srcH, dstW, dstH) {
    var curW = Math.max(1, Math.round(Number(srcW) || 1));
    var curH = Math.max(1, Math.round(Number(srcH) || 1));
    var targetW = Math.max(1, Math.round(Number(dstW) || 1));
    var targetH = Math.max(1, Math.round(Number(dstH) || 1));
    var steps = [];

    while (curW > targetW * 2 || curH > targetH * 2) {
      curW = Math.max(targetW, Math.round(curW / 2));
      curH = Math.max(targetH, Math.round(curH / 2));
      if (curW === targetW && curH === targetH) break;
      steps.push({ width: curW, height: curH });
    }
    return steps;
  }

  /**
   * Progressive 50% halving downscale with high-quality smoothing to prevent blur/aliasing
   * when shrinking large illustrations (e.g., 1728x2304 -> 256x256).
   */
  function drawDownscaledProgressive(srcCanvas, sx, sy, sw, sh, dstCtx, dx, dy, dstW, dstH) {
    var steps = computeDownscaleSteps(sw, sh, dstW, dstH);
    if (steps.length === 0) {
      dstCtx.imageSmoothingEnabled = true;
      if ("imageSmoothingQuality" in dstCtx) dstCtx.imageSmoothingQuality = "high";
      dstCtx.drawImage(srcCanvas, sx, sy, sw, sh, dx, dy, dstW, dstH);
      return;
    }

    var curCanvas = document.createElement("canvas");
    curCanvas.width = steps[0].width;
    curCanvas.height = steps[0].height;
    var curCtx = curCanvas.getContext("2d");
    curCtx.clearRect(0, 0, curCanvas.width, curCanvas.height);
    curCtx.imageSmoothingEnabled = true;
    if ("imageSmoothingQuality" in curCtx) curCtx.imageSmoothingQuality = "high";
    curCtx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, curCanvas.width, curCanvas.height);

    for (var i = 1; i < steps.length; i++) {
      var nextCanvas = document.createElement("canvas");
      nextCanvas.width = steps[i].width;
      nextCanvas.height = steps[i].height;
      var nextCtx = nextCanvas.getContext("2d");
      nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
      nextCtx.imageSmoothingEnabled = true;
      if ("imageSmoothingQuality" in nextCtx) nextCtx.imageSmoothingQuality = "high";
      nextCtx.drawImage(curCanvas, 0, 0, curCanvas.width, curCanvas.height, 0, 0, nextCanvas.width, nextCanvas.height);
      curCanvas = nextCanvas;
    }

    dstCtx.imageSmoothingEnabled = true;
    if ("imageSmoothingQuality" in dstCtx) dstCtx.imageSmoothingQuality = "high";
    dstCtx.drawImage(curCanvas, 0, 0, curCanvas.width, curCanvas.height, dx, dy, dstW, dstH);
  }

  function buildOutputFilename(options) {
    var opts = options || {};
    var preset = opts.preset || "square_1024";
    var base;
    if (preset === "square_1024") {
      base = "asset_square_1024";
    } else if (preset === "sprite_2d") {
      var sz = Number(opts.spriteSize) || 128;
      if (sz !== 64 && sz !== 128 && sz !== 256 && sz !== 512) sz = 128;
      base = "asset_sprite_" + sz;
    } else {
      base = opts.trimEnabled !== false ? "asset_trimmed" : "asset_processed";
    }
    if (opts.pixelateEnabled && opts.savePixelated) {
      var pxH = Number(opts.pixelHeight) || 64;
      base += "_pixel_" + pxH;
    }
    return base + ".png";
  }

  function buildPixelatedCanvas(srcCanvas, targetPixelHeight) {
    var srcW = srcCanvas.width;
    var srcH = srcCanvas.height;
    var lowH = Math.max(8, Math.min(srcH, Number(targetPixelHeight) || 64));
    var lowW = Math.max(8, Math.round((srcW * lowH) / srcH));

    var lowCanvas = document.createElement("canvas");
    lowCanvas.width = lowW;
    lowCanvas.height = lowH;
    var lctx = lowCanvas.getContext("2d");
    lctx.imageSmoothingEnabled = false;
    lctx.clearRect(0, 0, lowW, lowH);
    lctx.drawImage(srcCanvas, 0, 0, lowW, lowH);

    var outCanvas = document.createElement("canvas");
    outCanvas.width = srcW;
    outCanvas.height = srcH;
    var octx = outCanvas.getContext("2d");
    octx.imageSmoothingEnabled = false;
    octx.clearRect(0, 0, srcW, srcH);
    octx.drawImage(lowCanvas, 0, 0, lowW, lowH, 0, 0, srcW, srcH);

    return outCanvas;
  }

  function buildProcessedAssetCanvas(sourceCanvas, config) {
    var cfg = config || {};
    var srcW = sourceCanvas.width;
    var srcH = sourceCanvas.height;

    var workCanvas = document.createElement("canvas");
    workCanvas.width = srcW;
    workCanvas.height = srcH;
    var wctx = workCanvas.getContext("2d", { willReadFrequently: true });
    wctx.clearRect(0, 0, srcW, srcH);
    wctx.drawImage(sourceCanvas, 0, 0);

    var imgData = wctx.getImageData(0, 0, srcW, srcH);
    var sampledColor = sampleCornerBackgroundColor(imgData.data, srcW, srcH);
    var targetColor = cfg.customTargetColor || sampledColor;

    var resultRgba = imgData.data;
    var removedCount = 0;

    if (cfg.bgRemoveEnabled !== false && (cfg.customTargetColor || !sampledColor.allTransparent)) {
      var ff = floodFillRemoveBackground(imgData.data, srcW, srcH, {
        enabled: true,
        targetColor: targetColor,
        tolerance: typeof cfg.tolerance === "number" ? cfg.tolerance : 24,
        cleanEdge: cfg.cleanEdge !== false
      });
      resultRgba = ff.data;
      removedCount = ff.removedCount;
      targetColor = ff.targetColor;
      var updated = wctx.createImageData(srcW, srcH);
      updated.data.set(resultRgba);
      wctx.putImageData(updated, 0, 0);
    }

    var trimBox = cfg.trimEnabled !== false
      ? computeAlphaBoundingBox(resultRgba, srcW, srcH, 8)
      : { minX: 0, minY: 0, maxX: srcW - 1, maxY: srcH - 1, width: srcW, height: srcH, empty: false };

    var placement = computePlacementRect(trimBox.width, trimBox.height, cfg.preset || "square_1024", {
      spriteSize: cfg.spriteSize,
      align: cfg.align
    });

    var cleanCanvas = document.createElement("canvas");
    cleanCanvas.width = placement.canvasW;
    cleanCanvas.height = placement.canvasH;
    var cctx = cleanCanvas.getContext("2d");
    cctx.clearRect(0, 0, placement.canvasW, placement.canvasH);
    if (placement.drawW < trimBox.width || placement.drawH < trimBox.height) {
      drawDownscaledProgressive(
        workCanvas,
        trimBox.minX,
        trimBox.minY,
        trimBox.width,
        trimBox.height,
        cctx,
        placement.dx,
        placement.dy,
        placement.drawW,
        placement.drawH
      );
    } else {
      cctx.imageSmoothingEnabled = false;
      cctx.drawImage(
        workCanvas,
        trimBox.minX,
        trimBox.minY,
        trimBox.width,
        trimBox.height,
        placement.dx,
        placement.dy,
        placement.drawW,
        placement.drawH
      );
    }

    var pixelatedCanvas = cfg.pixelateEnabled
      ? buildPixelatedCanvas(cleanCanvas, cfg.pixelHeight || 64)
      : null;

    return {
      cleanCanvas: cleanCanvas,
      pixelatedCanvas: pixelatedCanvas,
      bgRemovedCanvas: workCanvas,
      width: placement.canvasW,
      height: placement.canvasH,
      trimBox: trimBox,
      placement: placement,
      targetColor: targetColor,
      sampledCornerColor: sampledColor,
      removedCount: removedCount
    };
  }

  function drawCheckerboard(ctx, width, height, tileSize) {
    var tile = tileSize || 16;
    ctx.fillStyle = "#e4e8e6";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#cfd6d2";
    for (var y = 0; y < height; y += tile) {
      for (var x = 0; x < width; x += tile) {
        if (((x / tile) + (y / tile)) % 2 === 0) {
          ctx.fillRect(x, y, tile, tile);
        }
      }
    }
  }

  /**
   * Renders preview stage (test background + processed asset overlay).
   * Returns fitted draw rect for eyedropper click mapping.
   */
  function renderPreviewStage(previewCanvas, assetCanvas, previewOpts) {
    var opts = previewOpts || {};
    var pw = previewCanvas.width;
    var ph = previewCanvas.height;
    var ctx = previewCanvas.getContext("2d");
    ctx.clearRect(0, 0, pw, ph);

    if (opts.eyedropperMode) {
      drawCheckerboard(ctx, pw, ph, 14);
    } else if (opts.customBgImage) {
      var bgImg = opts.customBgImage;
      var bw = bgImg.naturalWidth || bgImg.width || pw;
      var bh = bgImg.naturalHeight || bgImg.height || ph;
      var coverScale = Math.max(pw / bw, ph / bh);
      var dw = bw * coverScale;
      var dh = bh * coverScale;
      ctx.drawImage(bgImg, (pw - dw) / 2, (ph - dh) / 2, dw, dh);
    } else if (opts.bgMode && PRESET_BACKGROUNDS[opts.bgMode] && PRESET_BACKGROUNDS[opts.bgMode].color) {
      ctx.fillStyle = PRESET_BACKGROUNDS[opts.bgMode].color;
      ctx.fillRect(0, 0, pw, ph);
    } else {
      drawCheckerboard(ctx, pw, ph, 16);
    }

    if (!assetCanvas) {
      return { dx: 0, dy: 0, drawW: 0, drawH: 0 };
    }

    var scalePct = opts.eyedropperMode ? 100 : Math.max(25, Math.min(150, Number(opts.scalePercent) || 100));
    var fitPad = 16;
    var maxW = pw - fitPad * 2;
    var maxH = ph - fitPad * 2;
    var baseScale = Math.min(maxW / assetCanvas.width, maxH / assetCanvas.height);
    var drawW = Math.max(1, Math.round(assetCanvas.width * baseScale * (scalePct / 100)));
    var drawH = Math.max(1, Math.round(assetCanvas.height * baseScale * (scalePct / 100)));
    var dx = Math.round((pw - drawW) / 2);
    var dy = Math.round((ph - drawH) / 2);

    var isUpscaling = drawW > assetCanvas.width || drawH > assetCanvas.height;
    var crispNearest = Boolean(isUpscaling || opts.pixelated || opts.eyedropperMode);

    if (crispNearest) {
      // Prevent bilinear blur when displaying 64/128/256 sprites enlarged on the preview stage
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(assetCanvas, dx, dy, drawW, drawH);
    } else {
      drawDownscaledProgressive(assetCanvas, 0, 0, assetCanvas.width, assetCanvas.height, ctx, dx, dy, drawW, drawH);
    }

    // Subtle safe-guide frame on transparent/checkerboard for square 1024 preset
    if (!opts.eyedropperMode && opts.showBounds) {
      ctx.save();
      ctx.strokeStyle = "rgba(43, 122, 107, 0.35)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(dx + 0.5, dy + 0.5, Math.max(0, drawW - 1), Math.max(0, drawH - 1));
      ctx.restore();
    }

    // Optional v0.5 non-destructive inspection overlays (measured green vs AI orange/rose)
    if (!opts.eyedropperMode && opts.overlayData) {
      drawInspectionOverlays(ctx, dx, dy, drawW, drawH, opts.overlayData, assetCanvas.width, assetCanvas.height);
    }

    // Optional v0.6.2 sprite sheet cut-line grid overlay with active row & cell highlight
    if (!opts.eyedropperMode && opts.sheetGridOverlay) {
      drawSheetGridOverlay(ctx, dx, dy, drawW, drawH, opts.sheetGridOverlay);
    }

    return {
      dx: dx,
      dy: dy,
      drawW: drawW,
      drawH: drawH,
      zoomRatio: drawW / assetCanvas.width,
      crispNearest: crispNearest
    };
  }

  function drawTagLabel(ctx, text, x, y, bgColor, fgColor, canvasW, canvasH) {
    ctx.save();
    ctx.font = "bold 11px sans-serif";
    var metrics = ctx.measureText(text);
    var padX = 5;
    var boxW = Math.ceil(metrics.width) + padX * 2;
    var boxH = 17;
    var bx = Math.max(2, Math.min(canvasW - boxW - 2, Math.round(x)));
    var by = Math.max(2, Math.min(canvasH - boxH - 2, Math.round(y)));
    ctx.fillStyle = bgColor;
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
    ctx.fillStyle = fgColor;
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + padX, by + boxH / 2 + 0.5);
    ctx.restore();
  }

  function drawInspectionOverlays(ctx, dx, dy, drawW, drawH, ov, defaultW, defaultH) {
    var aw = Math.max(1, Number(ov.assetW) || defaultW || 1);
    var ah = Math.max(1, Number(ov.assetH) || defaultH || 1);
    var cw = ctx.canvas.width;
    var ch = ctx.canvas.height;
    var sx = function (px) { return dx + (px / aw) * drawW; };
    var sy = function (py) { return dy + (py / ah) * drawH; };

    ctx.save();

    // 0. Active reference cell highlight (when coordSpace === "cell")
    if (ov.resolvedCell && ov.resolvedCell.w > 0 && ov.resolvedCell.h > 0) {
      var rc = ov.resolvedCell;
      var rcx = sx(rc.x);
      var rcy = sy(rc.y);
      var rcw = (rc.w / aw) * drawW;
      var rch = (rc.h / ah) * drawH;
      ctx.strokeStyle = "rgba(14, 116, 144, 0.9)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 3]);
      ctx.strokeRect(rcx + 0.5, rcy + 0.5, Math.max(0, rcw - 1), Math.max(0, rch - 1));
      drawTagLabel(ctx, "셀(" + rc.col + "," + rc.row + ")", rcx, rcy + 2, "rgba(14, 116, 144, 0.92)", "#ffffff", cw, ch);
    }

    // 1. Measured (tool pixel truth) in emerald green
    var lineX0 = ov.resolvedCell ? sx(ov.resolvedCell.x) : dx;
    var lineX1 = ov.resolvedCell ? sx(ov.resolvedCell.x + ov.resolvedCell.w) : dx + drawW;
    if (ov.showMeasured && ov.measuredBbox && !ov.measuredBbox.empty) {
      var mb = ov.measuredBbox;
      var rx = sx(mb.minX);
      var ry = sy(mb.minY);
      var rw = (mb.w / aw) * drawW;
      var rh = (mb.h / ah) * drawH;

      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(0, rw - 1), Math.max(0, rh - 1));
      drawTagLabel(ctx, "실측 영역", rx, ry - 19, "rgba(16, 185, 129, 0.92)", "#ffffff", cw, ch);

      if (typeof ov.measuredFootY === "number") {
        var fy = sy(ov.measuredFootY);
        ctx.beginPath();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = "#10b981";
        ctx.lineWidth = 1.5;
        ctx.moveTo(lineX0, fy);
        ctx.lineTo(lineX1, fy);
        ctx.stroke();
      }

      if (typeof ov.measuredCenterX === "number") {
        var cx = sx(ov.measuredCenterX);
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "rgba(16, 185, 129, 0.7)";
        ctx.lineWidth = 1.25;
        ctx.moveTo(cx, ov.resolvedCell ? sy(ov.resolvedCell.y) : dy);
        ctx.lineTo(cx, ov.resolvedCell ? sy(ov.resolvedCell.y + ov.resolvedCell.h) : dy + drawH);
        ctx.stroke();
      }
    }

    // 2. AI reported metrics in orange / rose
    var ai = ov.aiMetrics;
    if (ai) {
      if (ai.bbox && ai.bbox.px) {
        var ab = ai.bbox.px;
        var arx = sx(ab.x);
        var ary = sy(ab.y);
        var arw = (ab.w / aw) * drawW;
        var arh = (ab.h / ah) * drawH;
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(arx + 0.5, ary + 0.5, Math.max(0, arw - 1), Math.max(0, arh - 1));
        var aiBoxTagX = arw < 64 ? arx + arw + 3 : arx + arw - 50;
        drawTagLabel(ctx, "AI 영역", aiBoxTagX, ary + 2, "rgba(249, 115, 22, 0.92)", "#ffffff", cw, ch);
      }

      if (ai.footY && typeof ai.footY.px === "number") {
        var afy = sy(ai.footY.px);
        ctx.beginPath();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 2;
        ctx.moveTo(lineX0, afy);
        ctx.lineTo(lineX1, afy);
        ctx.stroke();
        var aiFootTagX = ov.resolvedCell ? lineX1 + 4 : dx + drawW - 64;
        var aiFootTagY = ov.resolvedCell ? afy - 8 : afy - 19;
        drawTagLabel(ctx, "AI 발바닥", aiFootTagX, aiFootTagY, "rgba(249, 115, 22, 0.92)", "#ffffff", cw, ch);
      }

      if (ai.pivot && ai.pivot.px) {
        var px = sx(ai.pivot.px.x);
        var py = sy(ai.pivot.px.y);
        ctx.setLineDash([]);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.moveTo(px - 10, py);
        ctx.lineTo(px + 10, py);
        ctx.moveTo(px, py - 10);
        ctx.lineTo(px, py + 10);
        ctx.stroke();
        drawTagLabel(ctx, "AI 피벗", px + 8, py - 19, "rgba(249, 115, 22, 0.92)", "#ffffff", cw, ch);
      }

      if (ai.sockets && typeof ai.sockets === "object") {
        var keys = Object.keys(ai.sockets);
        for (var i = 0; i < keys.length; i++) {
          var key = keys[i];
          var sc = ai.sockets[key];
          if (!sc || !sc.px) continue;
          var qx = sx(sc.px.x);
          var qy = sy(sc.px.y);
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.fillStyle = "#e11d48";
          ctx.arc(qx, qy, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
          drawTagLabel(ctx, key, qx + 7, qy - 8, "rgba(225, 29, 72, 0.92)", "#ffffff", cw, ch);
        }
      }
    }

    // 2b. Nearest-foreground socket snap arrows (floating socket -> real pixel)
    var snaps = Array.isArray(ov.socketSnaps) ? ov.socketSnaps : [];
    if (snaps.length > 0) {
      for (var snIdx = 0; snIdx < snaps.length; snIdx++) {
        var sn = snaps[snIdx];
        if (!sn || !sn.from || !sn.to) continue;
        var fx = sx(sn.from.x);
        var fySnap = sy(sn.from.y);
        var tx = sx(sn.to.x);
        var ty = sy(sn.to.y);
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = "#10b981";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(fx, fySnap);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.fillStyle = "#10b981";
        ctx.arc(tx, ty, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        drawTagLabel(ctx, "스냅:" + sn.key, tx + 7, ty + 3, "rgba(16, 185, 129, 0.94)", "#ffffff", cw, ch);
      }
    }

    // 3. Human visual annotations (purple joints + bone links; cobalt-blue part pins & boxes)
    var hAnnots = Array.isArray(ov.humanAnnotations) ? ov.humanAnnotations : [];
    if (hAnnots.length > 0) {
      var jointMap = {};
      var joints = [];
      var points = [];
      var boxes = [];
      for (var ha = 0; ha < hAnnots.length; ha++) {
        var item = hAnnots[ha];
        if (!item) continue;
        if (item.kind === "joint") {
          joints.push(item);
          if (item.jointId) jointMap[item.jointId] = item;
        } else if (item.kind === "box") {
          boxes.push(item);
        } else if (item.kind === "point") {
          points.push(item);
        }
      }

      // Boxes first so dots & labels remain readable on top
      for (var bxIdx = 0; bxIdx < boxes.length; bxIdx++) {
        var bItem = boxes[bxIdx];
        var hbx = sx(bItem.x);
        var hby = sy(bItem.y);
        var hbw = Math.max(2, (bItem.w / aw) * drawW);
        var hbh = Math.max(2, (bItem.h / ah) * drawH);
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(37, 99, 235, 0.14)";
        ctx.fillRect(hbx, hby, hbw, hbh);
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 2;
        ctx.strokeRect(hbx + 0.5, hby + 0.5, Math.max(0, hbw - 1), Math.max(0, hbh - 1));
        var corners = [[hbx, hby], [hbx + hbw, hby], [hbx, hby + hbh], [hbx + hbw, hby + hbh]];
        for (var ci = 0; ci < corners.length; ci++) {
          ctx.beginPath();
          ctx.fillStyle = "#2563eb";
          ctx.arc(corners[ci][0], corners[ci][1], 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        drawTagLabel(ctx, bItem.label || "영역", hbx, hby - 18, "rgba(37, 99, 235, 0.92)", "#ffffff", cw, ch);
      }

      // Joint bone links
      var links = Array.isArray(ov.jointLinks) ? ov.jointLinks : [];
      if (links.length > 0 && joints.length >= 2) {
        ctx.setLineDash([]);
        ctx.strokeStyle = "rgba(124, 58, 237, 0.82)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (var li = 0; li < links.length; li++) {
          var jA = jointMap[links[li][0]];
          var jB = jointMap[links[li][1]];
          if (!jA || !jB) continue;
          ctx.moveTo(sx(jA.x), sy(jA.y));
          ctx.lineTo(sx(jB.x), sy(jB.y));
        }
        ctx.stroke();
      }

      // Joint dots (purple)
      for (var ji = 0; ji < joints.length; ji++) {
        var jObj = joints[ji];
        var jx = sx(jObj.x);
        var jy = sy(jObj.y);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.fillStyle = "#7c3aed";
        ctx.arc(jx, jy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        var isRightSide = jObj.jointId && jObj.jointId.indexOf("r_") === 0;
        var jLbl = jObj.label || jObj.jointId || "관절";
        var jTagX = isRightSide ? jx - (jLbl.length * 10 + 18) : jx + 7;
        drawTagLabel(ctx, jLbl, jTagX, jy - 8, "rgba(124, 58, 237, 0.9)", "#ffffff", cw, ch);
      }

      // Part pins (cobalt blue)
      for (var pi = 0; pi < points.length; pi++) {
        var pItem = points[pi];
        var hpx = sx(pItem.x);
        var hpy = sy(pItem.y);
        ctx.setLineDash([]);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(hpx - 9, hpy); ctx.lineTo(hpx + 9, hpy);
        ctx.moveTo(hpx, hpy - 9); ctx.lineTo(hpx, hpy + 9);
        ctx.stroke();
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(hpx - 9, hpy); ctx.lineTo(hpx + 9, hpy);
        ctx.moveTo(hpx, hpy - 9); ctx.lineTo(hpx, hpy + 9);
        ctx.stroke();
        ctx.beginPath();
        ctx.fillStyle = "#2563eb";
        ctx.arc(hpx, hpy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        drawTagLabel(ctx, pItem.label || "부위", hpx + 8, hpy - 18, "rgba(37, 99, 235, 0.94)", "#ffffff", cw, ch);
      }
    }

    // Live box drag preview
    if (ov.draftBox && ov.draftBox.w > 0 && ov.draftBox.h > 0) {
      var db = ov.draftBox;
      var dbx = sx(db.x);
      var dby = sy(db.y);
      var dbw = Math.max(2, (db.w / aw) * drawW);
      var dbh = Math.max(2, (db.h / ah) * drawH);
      ctx.save();
      ctx.fillStyle = "rgba(37, 99, 235, 0.2)";
      ctx.fillRect(dbx, dby, dbw, dbh);
      ctx.strokeStyle = "#2563eb";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(dbx + 0.5, dby + 0.5, Math.max(0, dbw - 1), Math.max(0, dbh - 1));
      ctx.restore();
      drawTagLabel(ctx, db.label || "박스 영역", dbx, dby - 18, "rgba(37, 99, 235, 0.92)", "#ffffff", cw, ch);
    }

    ctx.restore();
  }

  function drawSheetGridOverlay(ctx, dx, dy, drawW, drawH, grid) {
    var cols = Math.max(1, Number(grid.cols) || 1);
    var rows = Math.max(1, Number(grid.rows) || 1);
    var rowIndex = Math.max(0, Math.min(rows - 1, Number(grid.rowIndex) || 0));
    var frameIndex = Math.max(0, Math.min(cols - 1, Number(grid.frameIndex) || 0));
    var cellW = drawW / cols;
    var cellH = drawH / rows;
    var cw = ctx.canvas.width;
    var ch = ctx.canvas.height;

    ctx.save();
    // Active row highlight
    var ry = dy + rowIndex * cellH;
    ctx.fillStyle = "rgba(16, 185, 129, 0.12)";
    ctx.fillRect(dx, ry, drawW, cellH);

    // Uniform cut-line grid
    ctx.strokeStyle = "rgba(22, 58, 53, 0.38)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var c = 0; c <= cols; c++) {
      var lx = Math.round(dx + c * cellW) + 0.5;
      ctx.moveTo(lx, dy);
      ctx.lineTo(lx, dy + drawH);
    }
    for (var r = 0; r <= rows; r++) {
      var ly = Math.round(dy + r * cellH) + 0.5;
      ctx.moveTo(dx, ly);
      ctx.lineTo(dx + drawW, ly);
    }
    ctx.stroke();

    // Active row border
    ctx.strokeStyle = "rgba(16, 185, 129, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(dx + 0.5, ry + 0.5, Math.max(0, drawW - 1), Math.max(0, cellH - 1));

    // Anomaly cell red borders & deviation tags (v1.1 continuity overlay)
    var anomalies = Array.isArray(grid.anomalyCells) ? grid.anomalyCells : [];
    for (var ai = 0; ai < anomalies.length; ai++) {
      var an = anomalies[ai];
      if (!an) continue;
      var ax = dx + an.col * cellW;
      var ay = dy + an.row * cellH;
      ctx.fillStyle = "rgba(225, 29, 72, 0.14)";
      ctx.fillRect(ax + 1, ay + 1, Math.max(0, cellW - 2), Math.max(0, cellH - 2));
      ctx.strokeStyle = "#e11d48";
      ctx.lineWidth = 2;
      ctx.strokeRect(ax + 1, ay + 1, Math.max(0, cellW - 2), Math.max(0, cellH - 2));
      drawTagLabel(ctx, an.shortLabel || "이상", ax + 1, ay + 2, "rgba(225, 29, 72, 0.94)", "#ffffff", cw, ch);
    }

    // Active cell highlight
    var cx = dx + frameIndex * cellW;
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 2;
    ctx.strokeRect(cx + 1, ry + 1, Math.max(0, cellW - 2), Math.max(0, cellH - 2));
    drawTagLabel(ctx, (rowIndex + 1) + "행·" + (frameIndex + 1), cx, ry - 18, "rgba(249, 115, 22, 0.92)", "#ffffff", cw, ch);
    ctx.restore();
  }

  function canvasToPngBlob(canvas) {
    return new Promise(function (resolve, reject) {
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob(function (blob) {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error("PNG 데이터를 만들 수 없어요."));
          }
        }, "image/png");
        return;
      }
      try {
        var dataUrl = canvas.toDataURL("image/png");
        var bin = atob(dataUrl.split(",")[1]);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve(new Blob([arr], { type: "image/png" }));
      } catch (err) {
        reject(err);
      }
    });
  }

  return {
    PRESET_BACKGROUNDS: PRESET_BACKGROUNDS,
    sampleCornerBackgroundColor: sampleCornerBackgroundColor,
    floodFillRemoveBackground: floodFillRemoveBackground,
    computeAlphaBoundingBox: computeAlphaBoundingBox,
    computePlacementRect: computePlacementRect,
    computeDownscaleSteps: computeDownscaleSteps,
    buildOutputFilename: buildOutputFilename,
    buildPixelatedCanvas: buildPixelatedCanvas,
    buildProcessedAssetCanvas: buildProcessedAssetCanvas,
    renderPreviewStage: renderPreviewStage,
    canvasToPngBlob: canvasToPngBlob
  };
});
