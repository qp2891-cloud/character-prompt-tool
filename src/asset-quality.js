(function (root, factory) {
  "use strict";
  var parser = null;
  if (typeof module !== "undefined" && module.exports) {
    try {
      parser = require("./parser.js");
    } catch (_err) {
      parser = null;
    }
  } else if (root && root.CPT && root.CPT.parser) {
    parser = root.CPT.parser;
  }
  var api = factory(parser);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.assetQuality = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function (parser) {
  "use strict";

  var WINDOWS_PATH_RE = /[A-Za-z]:\\(?:[^\\/:*?"<>|\r\n]+\\?)+/g;
  var UNIX_PATH_RE = /(?:^|[\s"'(\[])\/(?:Users|home|tmp|var|mnt|opt|etc)\/[^\s"')\]\r\n]+/g;

  var AI_METRICS_REQUEST_PROMPT = [
    "[실행 전 복창 게이트 · Echo-Before-Execute]",
    "수치를 계산하기 전에 이해한 기준 파일·실해상도·투명 여부·격자(cols×rows)·좌표계(coordSpace)를 5줄로 먼저 복창하고, 다르면 바로 멈춰 줘.",
    "",
    "방금 생성하거나 분석한 게임 캐릭터 에셋에 대해, 아래 형식의 JSON 수치만 정확하게 정리해 줘. 추정 값은 표시하고 모르면 null로 남겨 줘.",
    "```json",
    "{",
    '  "width": 128,',
    '  "height": 128,',
    '  "cols": 1,',
    '  "rows": 1,',
    '  "fps": 8,',
    '  "transparentBg": true,',
    '  "coordSpace": "sheet",',
    '  "referenceCell": [0, 0],',
    '  "pivot": { "x": 0.5, "y": 1.0 },',
    '  "footY": 1.0,',
    '  "bbox": { "x": 0.25, "y": 0.1, "w": 0.5, "h": 0.85 },',
    '  "sockets": {',
    '    "head": [0.5, 0.2],',
    '    "rarm": [0.72, 0.48],',
    '    "larm": [0.28, 0.48]',
    "  },",
    '  "contrastRatio": null,',
    '  "notes": "관찰 요약 한 줄"',
    "}",
    "```"
  ].join("\n");

  function buildAiMetricsRequestPrompt(context) {
    var ctx = context || {};
    var w = Math.max(0, Math.round(Number(ctx.width) || 0));
    var h = Math.max(0, Math.round(Number(ctx.height) || 0));
    if (w <= 0 || h <= 0) {
      return AI_METRICS_REQUEST_PROMPT;
    }

    var safeFile = sanitizeText(ctx.filename || "asset.png") || "asset.png";
    var cols = Math.max(1, Math.round(Number(ctx.cols) || 1));
    var rows = Math.max(1, Math.round(Number(ctx.rows) || 1));
    var isSheet = Boolean(cols > 1 || rows > 1 || ctx.likelySheet);
    var isTrans = ctx.isTransparent === false ? false : true;
    var refCell = Array.isArray(ctx.referenceCell) && ctx.referenceCell.length >= 2
      ? [Math.max(0, Math.min(cols - 1, Math.round(Number(ctx.referenceCell[0]) || 0))), Math.max(0, Math.min(rows - 1, Math.round(Number(ctx.referenceCell[1]) || 0)))]
      : [0, 0];
    var coordSpace = ctx.coordSpace === "cell" || ctx.coordSpace === "sheet"
      ? ctx.coordSpace
      : (isSheet ? "cell" : "sheet");
    var roleText = ctx.characterRole === "customizable"
      ? "장비·복장 교체형 (플레이어블)"
      : "고정 외형 (적군·NPC)";
    var gridText = isSheet
      ? cols + "열 × " + rows + "행 (셀 크기 " + Math.floor(w / cols) + "×" + Math.floor(h / rows) + "px)"
      : "단일 캐릭터 (1×1)";
    var coordText = coordSpace === "cell"
      ? '"cell" (referenceCell [' + refCell[0] + ", " + refCell[1] + "] 단일 셀 내부 0~1 정규화 좌표)"
      : '"sheet" (전체 이미지 기준 0~1 정규화 좌표)';

    var sampleObj = {
      width: w,
      height: h,
      cols: cols,
      rows: rows,
      fps: 8,
      transparentBg: isTrans,
      coordSpace: coordSpace,
      referenceCell: refCell,
      pivot: { x: 0.5, y: 1.0 },
      footY: 1.0,
      bbox: coordSpace === "cell"
        ? { x: 0.2, y: 0.08, w: 0.6, h: 0.88 }
        : { x: 0.0, y: 0.0, w: 1.0, h: 1.0 },
      sockets: {
        head: [0.5, 0.2],
        rarm: [0.72, 0.48],
        larm: [0.28, 0.48]
      },
      contrastRatio: null,
      notes: "관찰 요약 한 줄"
    };

    return [
      "[의도 잠금 헤더 · Intent-Lock]",
      "- 대상 파일: " + safeFile,
      "- 실측 해상도: " + w + "×" + h + "px",
      "- 배경 상태: " + (isTrans ? "투명 배경(RGBA)" : "불투명 배경(누끼 전)"),
      "- 시트 격자: " + gridText,
      "- 좌표계 기준(coordSpace): " + coordText,
      "- 캐릭터 유형: " + roleText,
      "- 금지 사항: 직전 원본·다른 해상도 파일로 추정 응답 금지, 확인 못 한 값은 null 유지",
      "",
      "[실행 전 복창 게이트 · Echo-Before-Execute]",
      "수치를 계산하기 전에 아래 5개 전제(대상 파일·실해상도·투명 여부·격자·coordSpace)를 5줄로 먼저 복창해 줘. 위 의도 잠금 헤더와 하나라도 다르면 계산하지 말고 즉시 멈춰 줘.",
      "",
      "복창 후 아래 JSON 스키마 형식으로 실제 픽셀 기준 수치만 정확하게 정리해 줘.",
      "```json",
      JSON.stringify(sampleObj, null, 2),
      "```"
    ].join("\n");
  }

  function sanitizeText(raw) {
    if (typeof raw !== "string") return "";
    if (parser && typeof parser.sanitizeUserText === "function") {
      return parser.sanitizeUserText(raw);
    }
    return raw
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
      .replace(WINDOWS_PATH_RE, "[로컬 경로 제외]")
      .replace(UNIX_PATH_RE, function (match) {
        var lead = match[0] === "/" ? "" : match[0];
        return lead + "[로컬 경로 제외]";
      })
      .replace(/\s+/g, " ")
      .trim();
  }

  function roundNum(num, digits) {
    var factor = Math.pow(10, typeof digits === "number" ? digits : 1);
    return Math.round((Number(num) || 0) * factor) / factor;
  }

  function parseHexColor(hex) {
    if (typeof hex !== "string") return null;
    var m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
    if (!m) return null;
    var val = parseInt(m[1], 16);
    return {
      r: (val >> 16) & 255,
      g: (val >> 8) & 255,
      b: val & 255
    };
  }

  function linearizeChannel(byte) {
    var s = Math.max(0, Math.min(255, byte)) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(r, g, b) {
    return (
      0.2126 * linearizeChannel(r) +
      0.7152 * linearizeChannel(g) +
      0.0722 * linearizeChannel(b)
    );
  }

  function contrastRatioRgb(c1, c2) {
    if (!c1 || !c2) return null;
    var l1 = relativeLuminance(c1.r, c1.g, c1.b);
    var l2 = relativeLuminance(c2.r, c2.g, c2.b);
    var lighter = Math.max(l1, l2);
    var darker = Math.min(l1, l2);
    return roundNum((lighter + 0.05) / (darker + 0.05), 2);
  }

  function computeAverageRgb(rgba, width, height) {
    if (!rgba || !width || !height) return null;
    var sumR = 0;
    var sumG = 0;
    var sumB = 0;
    var count = 0;
    var total = width * height;
    for (var i = 0; i < total; i++) {
      var o = i * 4;
      if (rgba[o + 3] >= 16) {
        sumR += rgba[o];
        sumG += rgba[o + 1];
        sumB += rgba[o + 2];
        count += 1;
      }
    }
    if (count === 0) return null;
    return {
      r: Math.round(sumR / count),
      g: Math.round(sumG / count),
      b: Math.round(sumB / count)
    };
  }

  /**
   * Detects transparent regions completely enclosed inside the foreground silhouette.
   * Uses iterative BFS from the 4 outer borders so no recursion stack overflow occurs.
   */
  function detectEnclosedTransparentHoles(rgba, width, height, alphaThreshold) {
    var thresh = typeof alphaThreshold === "number" ? alphaThreshold : 16;
    var total = width * height;
    if (!rgba || total === 0) {
      return { componentCount: 0, significantComponentCount: 0, holePixelCount: 0, holeRatio: 0 };
    }

    var exterior = new Uint8Array(total);
    var queue = new Int32Array(total);
    var head = 0;
    var tail = 0;
    var foregroundCount = 0;

    for (var i = 0; i < total; i++) {
      if (rgba[i * 4 + 3] >= thresh) foregroundCount += 1;
    }

    function enqueueBorder(x, y) {
      var idx = y * width + x;
      if (exterior[idx]) return;
      if (rgba[idx * 4 + 3] < thresh) {
        exterior[idx] = 1;
        queue[tail++] = idx;
      }
    }

    for (var bx = 0; bx < width; bx++) {
      enqueueBorder(bx, 0);
      if (height > 1) enqueueBorder(bx, height - 1);
    }
    for (var by = 1; by < height - 1; by++) {
      enqueueBorder(0, by);
      if (width > 1) enqueueBorder(width - 1, by);
    }

    while (head < tail) {
      var cur = queue[head++];
      var cx = cur % width;
      var cy = (cur - cx) / width;

      if (cx > 0) {
        var l = cur - 1;
        if (!exterior[l] && rgba[l * 4 + 3] < thresh) { exterior[l] = 1; queue[tail++] = l; }
      }
      if (cx + 1 < width) {
        var r = cur + 1;
        if (!exterior[r] && rgba[r * 4 + 3] < thresh) { exterior[r] = 1; queue[tail++] = r; }
      }
      if (cy > 0) {
        var u = cur - width;
        if (!exterior[u] && rgba[u * 4 + 3] < thresh) { exterior[u] = 1; queue[tail++] = u; }
      }
      if (cy + 1 < height) {
        var d = cur + width;
        if (!exterior[d] && rgba[d * 4 + 3] < thresh) { exterior[d] = 1; queue[tail++] = d; }
      }
    }

    var visitedHole = new Uint8Array(total);
    var componentCount = 0;
    var significantComponentCount = 0;
    var holePixelCount = 0;

    for (var s = 0; s < total; s++) {
      if (exterior[s] || visitedHole[s] || rgba[s * 4 + 3] >= thresh) continue;
      componentCount += 1;
      var compHead = 0;
      var compTail = 0;
      queue[compTail++] = s;
      visitedHole[s] = 1;

      while (compHead < compTail) {
        var p = queue[compHead++];
        var px = p % width;
        var py = (p - px) / width;

        if (px > 0) {
          var pl = p - 1;
          if (!exterior[pl] && !visitedHole[pl] && rgba[pl * 4 + 3] < thresh) {
            visitedHole[pl] = 1; queue[compTail++] = pl;
          }
        }
        if (px + 1 < width) {
          var pr = p + 1;
          if (!exterior[pr] && !visitedHole[pr] && rgba[pr * 4 + 3] < thresh) {
            visitedHole[pr] = 1; queue[compTail++] = pr;
          }
        }
        if (py > 0) {
          var pu = p - width;
          if (!exterior[pu] && !visitedHole[pu] && rgba[pu * 4 + 3] < thresh) {
            visitedHole[pu] = 1; queue[compTail++] = pu;
          }
        }
        if (py + 1 < height) {
          var pd = p + width;
          if (!exterior[pd] && !visitedHole[pd] && rgba[pd * 4 + 3] < thresh) {
            visitedHole[pd] = 1; queue[compTail++] = pd;
          }
        }
      }

      holePixelCount += compTail;
      if (compTail >= 4) {
        significantComponentCount += 1;
      }
    }

    return {
      componentCount: componentCount,
      significantComponentCount: significantComponentCount,
      holePixelCount: holePixelCount,
      holeRatio: foregroundCount > 0 ? holePixelCount / foregroundCount : 0
    };
  }

  function summarizeOverall(checks) {
    var passCount = 0;
    var warnCount = 0;
    var failCount = 0;
    var infoCount = 0;
    for (var i = 0; i < checks.length; i++) {
      var st = checks[i].status;
      if (st === "pass") passCount += 1;
      else if (st === "warn") warnCount += 1;
      else if (st === "fail") failCount += 1;
      else infoCount += 1;
    }
    var status;
    var label;
    if (failCount > 0) {
      status = "fail";
      label = "보정 필요 (" + failCount + "건 주의)";
    } else if (warnCount > 0) {
      status = "warn";
      label = "확인 권장 (" + warnCount + "건)";
    } else if (passCount > 0) {
      status = "pass";
      label = "1차 픽셀 검사 통과";
    } else {
      status = "info";
      label = "검토 대기";
    }
    return {
      status: status,
      label: label,
      passCount: passCount,
      warnCount: warnCount,
      failCount: failCount,
      infoCount: infoCount
    };
  }

  /**
   * Runs 1st-pass pixel quality gate on processed asset RGBA buffer.
   */
  function analyzeProcessedAsset(rgba, width, height, options) {
    var opts = options || {};
    var total = width * height;
    var ignoreBottomEdge = opts.preset === "sprite_2d" && opts.align === "bottom-center";
    var isTrimmedOriginal = opts.preset === "original" && opts.trimEnabled !== false;

    var minX = width;
    var minY = height;
    var maxX = -1;
    var maxY = -1;
    var transparentCount = 0;
    var foregroundCount = 0;
    var boundaryCount = 0;
    var semiBoundaryCount = 0;
    var fgR = 0;
    var fgG = 0;
    var fgB = 0;
    var bndR = 0;
    var bndG = 0;
    var bndB = 0;

    var topClip = false;
    var bottomClip = false;
    var leftClip = false;
    var rightClip = false;

    var borderChecked = 0;
    var borderTransparent = 0;

    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        var idx = y * width + x;
        var o = idx * 4;
        var a = rgba[o + 3];

        var isTop = y === 0;
        var isBottom = y === height - 1;
        var isLeft = x === 0;
        var isRight = x === width - 1;
        var isBorder = isTop || isLeft || isRight || (!ignoreBottomEdge && isBottom);

        if (isBorder) {
          borderChecked += 1;
          if (a < 16) borderTransparent += 1;
        }

        if (a < 16) {
          transparentCount += 1;
          continue;
        }

        foregroundCount += 1;
        fgR += rgba[o];
        fgG += rgba[o + 1];
        fgB += rgba[o + 2];

        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        if (a >= 128) {
          if (isTop) topClip = true;
          if (isBottom) bottomClip = true;
          if (isLeft) leftClip = true;
          if (isRight) rightClip = true;
        }

        var touchesTransparent =
          isTop ||
          isBottom ||
          isLeft ||
          isRight ||
          rgba[(idx - 1) * 4 + 3] < 16 ||
          rgba[(idx + 1) * 4 + 3] < 16 ||
          rgba[(idx - width) * 4 + 3] < 16 ||
          rgba[(idx + width) * 4 + 3] < 16;

        if (touchesTransparent) {
          boundaryCount += 1;
          bndR += rgba[o];
          bndG += rgba[o + 1];
          bndB += rgba[o + 2];
          if (a <= 230) {
            semiBoundaryCount += 1;
          }
        }
      }
    }

    var empty = maxX < minX || maxY < minY;
    var bbox = empty
      ? { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0, empty: true }
      : { minX: minX, minY: minY, maxX: maxX, maxY: maxY, w: maxX - minX + 1, h: maxY - minY + 1, empty: false };
    var footY = empty ? 0 : bbox.maxY + 1;
    var centerX = empty ? roundNum(width / 2, 1) : roundNum(bbox.minX + bbox.w / 2, 1);
    var margins = empty
      ? { top: height, bottom: 0, left: width, right: 0 }
      : {
          top: bbox.minY,
          bottom: height - 1 - bbox.maxY,
          left: bbox.minX,
          right: width - 1 - bbox.maxX
        };

    // Check 1: Transparency separation
    var borderTransPct = borderChecked > 0 ? roundNum((borderTransparent / borderChecked) * 100, 1) : 100;
    var transparentPct = total > 0 ? roundNum((transparentCount / total) * 100, 1) : 0;
    var transCheck;
    if (transparentCount === 0) {
      transCheck = {
        id: "transparency",
        title: "투명 배경 분리",
        status: "fail",
        metric: "투명 0%",
        detail: "투명 픽셀이 없어요. 1단계 배경 제거를 켜거나 허용 오차를 높여 보세요."
      };
    } else if (borderTransPct < 90) {
      transCheck = {
        id: "transparency",
        title: "투명 배경 분리",
        status: "warn",
        metric: "테두리 투명 " + borderTransPct + "%",
        detail: "외곽 테두리에 불투명 배경이 일부 남아 있어요. 허용 오차나 배경색 스포이드를 조절해 보세요."
      };
    } else {
      transCheck = {
        id: "transparency",
        title: "투명 배경 분리",
        status: "pass",
        metric: "테두리 투명 " + borderTransPct + "%",
        detail: "외곽 배경이 깔끔하게 투명 처리되었어요."
      };
    }

    // Check 2: Edge clipping
    var clippedSides = [];
    if (topClip) clippedSides.push("위");
    if (leftClip) clippedSides.push("왼쪽");
    if (rightClip) clippedSides.push("오른쪽");
    if (!ignoreBottomEdge && bottomClip) clippedSides.push("아래");

    var clipCheck;
    if (empty) {
      clipCheck = {
        id: "edge_clip",
        title: "가장자리 잘림 감지",
        status: "fail",
        metric: "내용 없음",
        detail: "보이는 캐릭터 픽셀이 없어요. 허용 오차를 낮춰 주세요."
      };
    } else if (isTrimmedOriginal) {
      clipCheck = {
        id: "edge_clip",
        title: "가장자리 잘림 감지",
        status: "info",
        metric: "원본 여백 자르기",
        detail: "여백 자르기(원본 비율) 상태라 테두리에 밀착되어 있어요."
      };
    } else if (clippedSides.length > 0) {
      clipCheck = {
        id: "edge_clip",
        title: "가장자리 잘림 감지",
        status: "warn",
        metric: clippedSides.join("·") + " 접촉",
        detail: clippedSides.join("·") + " 테두리에 그림이 닿아 잘릴 위험이 있어요."
      };
    } else {
      clipCheck = {
        id: "edge_clip",
        title: "가장자리 잘림 감지",
        status: "pass",
        metric: "잘림 없음",
        detail: ignoreBottomEdge
          ? "위·좌·우 안전 여백 안에 들어와 있어요. (발바닥 아래 정렬 기준)"
          : "상하좌우 안전 여백 안에 잘 들어와 있어요."
      };
    }

    // Check 3: Halo fringe
    var haloPct = boundaryCount > 0 ? roundNum((semiBoundaryCount / boundaryCount) * 100, 1) : 0;
    var haloCheck;
    if (empty) {
      haloCheck = { id: "halo_fringe", title: "외곽 반투명 헤일로", status: "info", metric: "-", detail: "분석할 외곽선이 없어요." };
    } else if (haloPct > 45) {
      haloCheck = {
        id: "halo_fringe",
        title: "외곽 반투명 헤일로",
        status: "fail",
        metric: "잔여 " + haloPct + "%",
        detail: "외곽 반투명 테두리 비율이 높아요. 인게임 배경에서 뿌옇게 뜰 수 있어요."
      };
    } else if (haloPct > 18) {
      haloCheck = {
        id: "halo_fringe",
        title: "외곽 반투명 헤일로",
        status: "warn",
        metric: "잔여 " + haloPct + "%",
        detail: "외곽에 반투명 잔여 픽셀이 일부 있어요. 어두운 배경에서 흰 띠가 보이면 경계 정리를 켜거나 허용 오차를 조절해 보세요."
      };
    } else {
      haloCheck = {
        id: "halo_fringe",
        title: "외곽 반투명 헤일로",
        status: "pass",
        metric: "잔여 " + haloPct + "%",
        detail: "외곽선이 또렷해요."
      };
    }

    // Check 4: Enclosed interior holes
    var holes = detectEnclosedTransparentHoles(rgba, width, height, 16);
    var holePct = roundNum(holes.holeRatio * 100, 2);
    var holeCheck;
    if (empty) {
      holeCheck = { id: "interior_holes", title: "내부 투명 구멍 의심", status: "info", metric: "-", detail: "분석할 본체가 없어요." };
    } else if (holes.significantComponentCount > 0 && holes.holeRatio >= 0.002) {
      holeCheck = {
        id: "interior_holes",
        title: "내부 투명 구멍 의심",
        status: "warn",
        metric: holes.significantComponentCount + "곳 · " + holePct + "%",
        detail: "내부에 닫힌 투명 영역 " + holes.significantComponentCount + "곳(약 " + holePct + "%)이 있어요. 팔·다리 사이 빈 공간이면 정상이고, 옷·피부가 뚫렸다면 허용 오차를 낮춰 보세요."
      };
    } else {
      holeCheck = {
        id: "interior_holes",
        title: "내부 투명 구멍 의심",
        status: "pass",
        metric: "0곳",
        detail: "캐릭터 내부에 의심되는 투명 구멍이 없어요."
      };
    }

    // Check 5: Contrast vs selected test background
    var bgRgb = opts.bgColorRgb || null;
    var contrastRatio = null;
    var contrastCheck;
    if (!bgRgb || opts.bgMode === "checker") {
      contrastCheck = {
        id: "bg_contrast",
        title: "인게임 배경 명도 대비",
        status: "info",
        metric: "미확인",
        detail: "위의 어두운 빗길·젖은 콘크리트·밝은 햇빛 또는 내 게임 배경을 고르면 명도 대비를 계산해요."
      };
    } else if (foregroundCount === 0) {
      contrastCheck = {
        id: "bg_contrast",
        title: "인게임 배경 명도 대비",
        status: "info",
        metric: "미확인",
        detail: "전경 픽셀이 없어 대비를 계산할 수 없어요."
      };
    } else {
      var fgRgb = {
        r: Math.round(fgR / foregroundCount),
        g: Math.round(fgG / foregroundCount),
        b: Math.round(fgB / foregroundCount)
      };
      var bndRgb = boundaryCount >= 12
        ? { r: Math.round(bndR / boundaryCount), g: Math.round(bndG / boundaryCount), b: Math.round(bndB / boundaryCount) }
        : fgRgb;
      contrastRatio = contrastRatioRgb(fgRgb, bgRgb);
      var edgeContrast = contrastRatioRgb(bndRgb, bgRgb);
      var edgeNote = edgeContrast !== null && edgeContrast < 1.5 && contrastRatio >= 3.0
        ? " (단, 외곽선 색이 배경과 비슷하니 가장자리를 확인하세요.)"
        : "";
      if (contrastRatio >= 3.0) {
        contrastCheck = {
          id: "bg_contrast",
          title: "인게임 배경 명도 대비",
          status: "pass",
          metric: contrastRatio + ":1",
          detail: "선택한 배경에서 실루엣 대비가 충분해요." + edgeNote
        };
      } else if (contrastRatio >= 1.8) {
        contrastCheck = {
          id: "bg_contrast",
          title: "인게임 배경 명도 대비",
          status: "warn",
          metric: contrastRatio + ":1",
          detail: "배경과 명도 차이가 다소 약해요. 게임 화면에서 캐릭터가 살짝 묻힐 수 있어요."
        };
      } else {
        contrastCheck = {
          id: "bg_contrast",
          title: "인게임 배경 명도 대비",
          status: "fail",
          metric: contrastRatio + ":1",
          detail: "배경과 명도가 거의 비슷해 캐릭터가 묻힐 위험이 높아요."
        };
      }
    }

    var checks = [transCheck, clipCheck, haloCheck, holeCheck, contrastCheck];
    return {
      overall: summarizeOverall(checks),
      checks: checks,
      measured: {
        width: width,
        height: height,
        bbox: bbox,
        footY: footY,
        centerX: centerX,
        pivotX: centerX,
        pivotY: footY,
        transparentPct: transparentPct,
        haloPct: haloPct,
        holeCount: holes.significantComponentCount,
        contrastRatio: contrastRatio,
        margins: margins,
        isTransparent: transparentCount > 0 && borderTransPct >= 50
      }
    };
  }

  function toPixelCoord(val, dim) {
    var n = Number(val);
    if (!Number.isFinite(n)) return null;
    if (n >= 0 && n <= 1 && dim > 1) {
      return { raw: n, px: roundNum(n * dim, 1), normalized: true };
    }
    return { raw: n, px: roundNum(n, 1), normalized: false };
  }

  function toPixelPoint(rawPt, refW, refH) {
    var rx;
    var ry;
    if (Array.isArray(rawPt) && rawPt.length >= 2) {
      rx = Number(rawPt[0]);
      ry = Number(rawPt[1]);
    } else if (rawPt && typeof rawPt === "object") {
      rx = Number(rawPt.x);
      ry = Number(rawPt.y);
    } else {
      return null;
    }
    if (!Number.isFinite(rx) || !Number.isFinite(ry)) return null;
    var isNorm = rx >= 0 && rx <= 1 && ry >= 0 && ry <= 1 && refW > 1 && refH > 1;
    return {
      raw: { x: rx, y: ry },
      px: {
        x: roundNum(isNorm ? rx * refW : rx, 1),
        y: roundNum(isNorm ? ry * refH : ry, 1)
      },
      normalized: isNorm
    };
  }

  function toPixelBbox(rawBox, refW, refH) {
    var x;
    var y;
    var w;
    var h;
    if (Array.isArray(rawBox) && rawBox.length >= 4) {
      x = Number(rawBox[0]);
      y = Number(rawBox[1]);
      w = Number(rawBox[2]);
      h = Number(rawBox[3]);
    } else if (rawBox && typeof rawBox === "object") {
      if (Number.isFinite(Number(rawBox.minX)) && Number.isFinite(Number(rawBox.maxX))) {
        x = Number(rawBox.minX);
        y = Number(rawBox.minY);
        w = Number(rawBox.maxX) - x;
        h = Number(rawBox.maxY) - y;
      } else {
        x = Number(rawBox.x);
        y = Number(rawBox.y);
        w = Number(rawBox.w != null ? rawBox.w : rawBox.width);
        h = Number(rawBox.h != null ? rawBox.h : rawBox.height);
      }
    } else {
      return null;
    }
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
      return null;
    }
    var isNorm = x >= 0 && x <= 1 && y >= 0 && y <= 1 && w <= 1 && h <= 1 && refW > 1 && refH > 1;
    return {
      normalized: isNorm,
      raw: { x: x, y: y, w: w, h: h },
      px: {
        x: roundNum(isNorm ? x * refW : x, 1),
        y: roundNum(isNorm ? y * refH : y, 1),
        w: roundNum(isNorm ? w * refW : w, 1),
        h: roundNum(isNorm ? h * refH : h, 1)
      }
    };
  }

  function extractJsonCandidate(text) {
    var fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
    if (fenced && fenced[1]) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch (_e1) {
        // Fall through
      }
    }
    var trimmed = text.trim();
    if (trimmed[0] === "{") {
      try {
        return JSON.parse(trimmed);
      } catch (_e2) {
        // Fall through
      }
    }
    var firstBrace = text.indexOf("{");
    var lastBrace = text.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(text.slice(firstBrace, lastBrace + 1));
      } catch (_e3) {
        return null;
      }
    }
    return null;
  }

  function pickFirst(obj, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (obj[keys[i]] !== undefined && obj[keys[i]] !== null) {
        return obj[keys[i]];
      }
    }
    return undefined;
  }

  function buildEmptyMetrics() {
    return {
      width: null,
      height: null,
      cols: null,
      rows: null,
      fps: null,
      coordSpace: null,
      referenceCell: null,
      resolvedCell: null,
      pivot: null,
      footY: null,
      bbox: null,
      sockets: {},
      transparentBg: null,
      contrastRatio: null,
      notes: ""
    };
  }

  function normalizeCoordSpace(raw) {
    if (typeof raw !== "string") return null;
    var s = raw.trim().toLowerCase();
    if (s === "cell" || s === "frame" || s === "single_cell" || s === "local") return "cell";
    if (s === "sheet" || s === "full" || s === "image" || s === "global") return "sheet";
    return null;
  }

  function normalizeReferenceCell(raw) {
    var col;
    var row;
    if (Array.isArray(raw) && raw.length >= 2) {
      col = Math.round(Number(raw[0]));
      row = Math.round(Number(raw[1]));
    } else if (raw && typeof raw === "object") {
      col = Math.round(Number(raw.col != null ? raw.col : raw.x));
      row = Math.round(Number(raw.row != null ? raw.row : raw.y));
    } else {
      return null;
    }
    if (!Number.isFinite(col) || !Number.isFinite(row) || col < 0 || row < 0) return null;
    return [col, row];
  }

  function resolveCellAndMapCoords(metrics, rw, rh, options) {
    var opts = options || {};
    var effCols = Math.max(1, Math.round(Number(metrics.cols || opts.cols || 1)));
    var effRows = Math.max(1, Math.round(Number(metrics.rows || opts.rows || 1)));
    if ((effCols <= 1 && effRows <= 1) || rw <= 0 || rh <= 0) {
      return;
    }
    var refCol = metrics.referenceCell ? metrics.referenceCell[0] : 0;
    var refRow = metrics.referenceCell ? metrics.referenceCell[1] : 0;
    var cellCol = Math.max(0, Math.min(effCols - 1, refCol));
    var cellRow = Math.max(0, Math.min(effRows - 1, refRow));
    var cellW = rw / effCols;
    var cellH = rh / effRows;
    var cellX = cellCol * cellW;
    var cellY = cellRow * cellH;
    metrics.resolvedCell = {
      col: cellCol,
      row: cellRow,
      x: roundNum(cellX, 1),
      y: roundNum(cellY, 1),
      w: roundNum(cellW, 1),
      h: roundNum(cellH, 1),
      cols: effCols,
      rows: effRows
    };

    if (metrics.coordSpace !== "cell") {
      return;
    }

    function mapLocalPoint(rawObj, isNorm) {
      var lx = isNorm ? rawObj.x * cellW : rawObj.x;
      var ly = isNorm ? rawObj.y * cellH : rawObj.y;
      return {
        cellPx: { x: roundNum(lx, 1), y: roundNum(ly, 1) },
        px: { x: roundNum(cellX + lx, 1), y: roundNum(cellY + ly, 1) }
      };
    }

    if (metrics.pivot && metrics.pivot.raw) {
      var pMapped = mapLocalPoint(metrics.pivot.raw, metrics.pivot.normalized);
      metrics.pivot.cellPx = pMapped.cellPx;
      metrics.pivot.px = pMapped.px;
    }
    if (metrics.footY && typeof metrics.footY.raw === "number") {
      var lyFoot = metrics.footY.normalized ? metrics.footY.raw * cellH : metrics.footY.raw;
      metrics.footY.cellPx = roundNum(lyFoot, 1);
      metrics.footY.px = roundNum(cellY + lyFoot, 1);
    }
    if (metrics.bbox && metrics.bbox.raw) {
      var br = metrics.bbox.raw;
      var bn = metrics.bbox.normalized;
      var bx = bn ? br.x * cellW : br.x;
      var by = bn ? br.y * cellH : br.y;
      var bw = bn ? br.w * cellW : br.w;
      var bh = bn ? br.h * cellH : br.h;
      metrics.bbox.cellPx = { x: roundNum(bx, 1), y: roundNum(by, 1), w: roundNum(bw, 1), h: roundNum(bh, 1) };
      metrics.bbox.px = { x: roundNum(cellX + bx, 1), y: roundNum(cellY + by, 1), w: roundNum(bw, 1), h: roundNum(bh, 1) };
    }
    var sKeys = Object.keys(metrics.sockets || {});
    for (var i = 0; i < sKeys.length; i++) {
      var sItem = metrics.sockets[sKeys[i]];
      if (!sItem || !sItem.raw) continue;
      var sMapped = mapLocalPoint(sItem.raw, sItem.normalized);
      sItem.cellPx = sMapped.cellPx;
      sItem.px = sMapped.px;
    }
  }

  function countParsedFields(m) {
    var c = 0;
    if (m.width !== null || m.height !== null) c += 1;
    if (m.cols !== null) c += 1;
    if (m.rows !== null) c += 1;
    if (m.fps !== null) c += 1;
    if (m.coordSpace !== null) c += 1;
    if (m.pivot !== null) c += 1;
    if (m.footY !== null) c += 1;
    if (m.bbox !== null) c += 1;
    if (m.transparentBg !== null) c += 1;
    if (m.contrastRatio !== null) c += 1;
    c += Object.keys(m.sockets || {}).length;
    return c;
  }

  /**
   * Parses pasted AI judgment (JSON, markdown fenced JSON, or free-form Korean/English key:value lines).
   */
  function parseAiMetricsText(rawText, refWidth, refHeight, options) {
    var text = typeof rawText === "string" ? rawText.trim() : "";
    var rw = Number(refWidth) || 0;
    var rh = Number(refHeight) || 0;
    var opts = options || {};
    var metrics = buildEmptyMetrics();

    if (!text) {
      return {
        ok: false,
        sourceFormat: "empty",
        parsedFieldCount: 0,
        metrics: metrics,
        parseNote: ""
      };
    }

    var jsonObj = extractJsonCandidate(text);
    if (jsonObj && typeof jsonObj === "object" && !Array.isArray(jsonObj)) {
      var wVal = Number(pickFirst(jsonObj, ["width", "w", "frameWidth", "cellWidth"]));
      var hVal = Number(pickFirst(jsonObj, ["height", "h", "frameHeight", "cellHeight"]));
      if (Number.isFinite(wVal) && wVal > 0) metrics.width = Math.round(wVal);
      if (Number.isFinite(hVal) && hVal > 0) metrics.height = Math.round(hVal);

      var colsVal = Number(pickFirst(jsonObj, ["cols", "frames", "frameCount", "columns"]));
      if (Number.isFinite(colsVal) && colsVal >= 1 && colsVal <= 64) metrics.cols = Math.round(colsVal);
      var rowsVal = Number(pickFirst(jsonObj, ["rows", "rowCount"]));
      if (Number.isFinite(rowsVal) && rowsVal >= 1 && rowsVal <= 32) metrics.rows = Math.round(rowsVal);
      var fpsVal = Number(pickFirst(jsonObj, ["fps", "frameRate"]));
      if (Number.isFinite(fpsVal) && fpsVal >= 1 && fpsVal <= 60) metrics.fps = Math.round(fpsVal);

      var csRaw = pickFirst(jsonObj, ["coordSpace", "coord_space", "coordinateSpace"]);
      if (csRaw !== undefined) metrics.coordSpace = normalizeCoordSpace(csRaw);
      var rcRaw = pickFirst(jsonObj, ["referenceCell", "reference_cell", "cellIndex", "cell"]);
      if (rcRaw !== undefined) metrics.referenceCell = normalizeReferenceCell(rcRaw);

      var pivotRaw = pickFirst(jsonObj, ["pivot", "anchor"]);
      if (pivotRaw !== undefined) metrics.pivot = toPixelPoint(pivotRaw, rw, rh);

      var footRaw = pickFirst(jsonObj, ["footY", "groundY", "baselineY"]);
      if (footRaw !== undefined) metrics.footY = toPixelCoord(footRaw, rh);

      var bboxRaw = pickFirst(jsonObj, ["bbox", "bounds", "contentBox"]);
      if (bboxRaw !== undefined) metrics.bbox = toPixelBbox(bboxRaw, rw, rh);

      var transRaw = pickFirst(jsonObj, ["transparentBg", "transparent", "hasAlpha"]);
      if (typeof transRaw === "boolean") metrics.transparentBg = transRaw;

      var contrastRaw = Number(pickFirst(jsonObj, ["contrastRatio", "contrast"]));
      if (Number.isFinite(contrastRaw) && contrastRaw > 0) metrics.contrastRatio = roundNum(contrastRaw, 2);

      var socketsRaw = pickFirst(jsonObj, ["sockets", "points", "anchors"]);
      if (socketsRaw && typeof socketsRaw === "object" && !Array.isArray(socketsRaw)) {
        var skeys = Object.keys(socketsRaw).slice(0, 16);
        for (var i = 0; i < skeys.length; i++) {
          var cleanKey = skeys[i].replace(/[^\w가-힣-]/g, "").slice(0, 20);
          if (!cleanKey) continue;
          var pt = toPixelPoint(socketsRaw[skeys[i]], rw, rh);
          if (pt) metrics.sockets[cleanKey] = pt;
        }
      }

      var notesRaw = pickFirst(jsonObj, ["notes", "summary", "comment"]);
      if (typeof notesRaw === "string") metrics.notes = sanitizeText(notesRaw).slice(0, 240);

      resolveCellAndMapCoords(metrics, rw, rh, opts);

      var jCount = countParsedFields(metrics);
      var csSuffix = metrics.coordSpace === "cell" && metrics.resolvedCell
        ? " (셀 [" + metrics.resolvedCell.col + "," + metrics.resolvedCell.row + "] 기준 변환)"
        : "";
      return {
        ok: jCount > 0,
        sourceFormat: "json",
        parsedFieldCount: jCount,
        metrics: metrics,
        parseNote: jCount > 0
          ? "JSON에서 수치 " + jCount + "개 항목을 읽었어요." + csSuffix
          : "JSON 형식이지만 비교할 수 있는 수치 필드가 없어요."
      };
    }

    // Fallback free-form Korean/English key:value parser
    var dimMatch = /(\d{2,5})\s*[x×X]\s*(\d{2,5})/.exec(text);
    if (dimMatch) {
      metrics.width = parseInt(dimMatch[1], 10);
      metrics.height = parseInt(dimMatch[2], 10);
    }
    var colsMatch = /(\d{1,2})\s*(?:프레임|칸|열)|(?:cols?|frames?)\s*[:=]\s*(\d{1,2})/i.exec(text);
    if (colsMatch) {
      metrics.cols = parseInt(colsMatch[1] || colsMatch[2], 10);
    }
    var rowsMatch = /(\d{1,2})\s*(?:행|줄)|rows?\s*[:=]\s*(\d{1,2})/i.exec(text);
    if (rowsMatch) {
      metrics.rows = parseInt(rowsMatch[1] || rowsMatch[2], 10);
    }
    var fpsMatch = /(?:fps\s*[:=]\s*(\d{1,2})|(\d{1,2})\s*fps)/i.exec(text);
    if (fpsMatch) {
      metrics.fps = parseInt(fpsMatch[1] || fpsMatch[2], 10);
    }
    var csMatch = /(?:coordSpace|좌표계)\s*[:=]\s*["']?(cell|sheet|frame|full)["']?/i.exec(text);
    if (csMatch) {
      metrics.coordSpace = normalizeCoordSpace(csMatch[1]);
    }
    var rcMatch = /(?:referenceCell|기준\s*셀)\s*[:=]?\s*[\[(]\s*(\d{1,2})\s*,\s*(\d{1,2})\s*[\])]/i.exec(text);
    if (rcMatch) {
      metrics.referenceCell = [parseInt(rcMatch[1], 10), parseInt(rcMatch[2], 10)];
    }
    var pivotMatch = /(?:피벗|pivot|anchor)\s*[:=]?\s*\(?\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)?/i.exec(text);
    if (pivotMatch) {
      metrics.pivot = toPixelPoint([Number(pivotMatch[1]), Number(pivotMatch[2])], rw, rh);
    }
    var footMatch = /(?:발바닥|foot\s*y?|ground\s*y?|baseline\s*y?)\s*[:=]?\s*(?:y\s*[:=]\s*)?([0-9.]+)/i.exec(text);
    if (footMatch) {
      metrics.footY = toPixelCoord(Number(footMatch[1]), rh);
    }
    var contrastMatch = /(?:대비|contrast)\s*[:=]?\s*([0-9]+(?:\.[0-9]+)?)\s*(?::\s*1)?/i.exec(text);
    if (contrastMatch) {
      metrics.contrastRatio = roundNum(Number(contrastMatch[1]), 2);
    }
    if (/(?:transparent(?:Bg)?\s*[:=]\s*false|불투명\s*배경|투명\s*아님)/i.test(text)) {
      metrics.transparentBg = false;
    } else if (/(?:transparent(?:Bg)?\s*[:=]\s*true|투명\s*배경)/i.test(text)) {
      metrics.transparentBg = true;
    }

    var socketRe = /\b(head|rarm|larm|core|legs|shell|hand|weapon|visor|eye)\s*[:=]\s*\(?\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)?/gi;
    var sm;
    while ((sm = socketRe.exec(text)) !== null) {
      var sName = sm[1].toLowerCase();
      var sPt = toPixelPoint([Number(sm[2]), Number(sm[3])], rw, rh);
      if (sPt) metrics.sockets[sName] = sPt;
    }

    resolveCellAndMapCoords(metrics, rw, rh, opts);

    var tCount = countParsedFields(metrics);
    return {
      ok: tCount > 0,
      sourceFormat: "text",
      parsedFieldCount: tCount,
      metrics: metrics,
      parseNote: tCount > 0
        ? "답변 문구에서 수치 " + tCount + "개 항목을 추출했어요."
        : "비교할 수 있는 수치를 찾지 못했어요. [AI에게 수치 요청 복사]로 JSON 답변을 받아 붙여 넣어 보세요."
    };
  }

  function isForegroundPixel(rgba, offset, bgInfo) {
    if (bgInfo && bgInfo.isOpaqueSolidBg && bgInfo.bgColor) {
      var bc = bgInfo.bgColor;
      return Math.max(
        Math.abs(rgba[offset] - bc.r),
        Math.abs(rgba[offset + 1] - bc.g),
        Math.abs(rgba[offset + 2] - bc.b)
      ) > 26;
    }
    return rgba[offset + 3] >= 16;
  }

  function computeCellMeasuredTruth(rgba, width, height, cellRect, bgInfo) {
    if (!rgba || !width || !height || !cellRect) {
      return { empty: true, bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0, empty: true }, footY: 0, centerX: 0, pivotX: 0, pivotY: 0 };
    }
    var x0 = Math.max(0, Math.floor(cellRect.x));
    var y0 = Math.max(0, Math.floor(cellRect.y));
    var x1 = Math.min(width - 1, Math.floor(cellRect.x + cellRect.w) - 1);
    var y1 = Math.min(height - 1, Math.floor(cellRect.y + cellRect.h) - 1);
    var minX = width;
    var minY = height;
    var maxX = -1;
    var maxY = -1;
    for (var y = y0; y <= y1; y++) {
      var rowOff = y * width;
      for (var x = x0; x <= x1; x++) {
        if (isForegroundPixel(rgba, (rowOff + x) * 4, bgInfo)) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) {
      return { empty: true, bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0, empty: true }, footY: 0, centerX: 0, pivotX: 0, pivotY: 0 };
    }
    var bw = maxX - minX + 1;
    var bh = maxY - minY + 1;
    var centerX = roundNum(minX + bw / 2, 1);
    var footY = maxY + 1;
    return {
      empty: false,
      bbox: { minX: minX, minY: minY, maxX: maxX, maxY: maxY, w: bw, h: bh, empty: false },
      footY: footY,
      centerX: centerX,
      pivotX: centerX,
      pivotY: footY
    };
  }

  function findNearestForegroundPixel(rgba, width, height, px, py, options) {
    if (!rgba || width <= 0 || height <= 0) return null;
    var opts = options || {};
    var bgInfo = opts.bgInfo || null;
    var b = opts.bounds || null;

    function searchInBounds(xMin, yMin, xMax, yMax) {
      var sx = Math.max(xMin, Math.min(xMax, Math.round(px)));
      var sy = Math.max(yMin, Math.min(yMax, Math.round(py)));
      var maxSpan = Math.max(
        Math.abs(sx - xMin),
        Math.abs(xMax - sx),
        Math.abs(sy - yMin),
        Math.abs(yMax - sy)
      );
      var limit = typeof opts.maxRadius === "number" ? Math.min(maxSpan, opts.maxRadius) : maxSpan;
      var bestDistSq = Infinity;
      var bestX = -1;
      var bestY = -1;

      if (isForegroundPixel(rgba, (sy * width + sx) * 4, bgInfo)) {
        return { x: sx, y: sy, distSq: 0 };
      }

      for (var r = 1; r <= limit; r++) {
        if (bestDistSq < r * r) break;
        var lx = Math.max(xMin, sx - r);
        var rx = Math.min(xMax, sx + r);
        var ty = Math.max(yMin, sy - r);
        var by = Math.min(yMax, sy + r);

        var x;
        var y;
        var dSq;
        if (sy - r >= yMin) {
          var topOff = (sy - r) * width;
          for (x = lx; x <= rx; x++) {
            if (isForegroundPixel(rgba, (topOff + x) * 4, bgInfo)) {
              dSq = (x - px) * (x - px) + (sy - r - py) * (sy - r - py);
              if (dSq < bestDistSq) { bestDistSq = dSq; bestX = x; bestY = sy - r; }
            }
          }
        }
        if (sy + r <= yMax) {
          var botOff = (sy + r) * width;
          for (x = lx; x <= rx; x++) {
            if (isForegroundPixel(rgba, (botOff + x) * 4, bgInfo)) {
              dSq = (x - px) * (x - px) + (sy + r - py) * (sy + r - py);
              if (dSq < bestDistSq) { bestDistSq = dSq; bestX = x; bestY = sy + r; }
            }
          }
        }
        if (sx - r >= xMin) {
          for (y = ty + 1; y <= by - 1; y++) {
            if (isForegroundPixel(rgba, (y * width + (sx - r)) * 4, bgInfo)) {
              dSq = (sx - r - px) * (sx - r - px) + (y - py) * (y - py);
              if (dSq < bestDistSq) { bestDistSq = dSq; bestX = sx - r; bestY = y; }
            }
          }
        }
        if (sx + r <= xMax) {
          for (y = ty + 1; y <= by - 1; y++) {
            if (isForegroundPixel(rgba, (y * width + (sx + r)) * 4, bgInfo)) {
              dSq = (sx + r - px) * (sx + r - px) + (y - py) * (y - py);
              if (dSq < bestDistSq) { bestDistSq = dSq; bestX = sx + r; bestY = y; }
            }
          }
        }
      }

      return bestX >= 0 ? { x: bestX, y: bestY, distSq: bestDistSq } : null;
    }

    var found = null;
    if (b && b.w > 0 && b.h > 0) {
      found = searchInBounds(
        Math.max(0, Math.floor(b.x)),
        Math.max(0, Math.floor(b.y)),
        Math.min(width - 1, Math.floor(b.x + b.w) - 1),
        Math.min(height - 1, Math.floor(b.y + b.h) - 1)
      );
    }
    if (!found) {
      found = searchInBounds(0, 0, width - 1, height - 1);
    }
    if (!found) return null;

    var res = {
      x: found.x,
      y: found.y,
      nx: roundNum(found.x / width, 3),
      ny: roundNum(found.y / height, 3),
      distPx: roundNum(Math.sqrt(found.distSq), 1)
    };
    if (b && b.w > 0 && b.h > 0) {
      res.cellNx = roundNum(Math.max(0, Math.min(1, (found.x - b.x) / b.w)), 3);
      res.cellNy = roundNum(Math.max(0, Math.min(1, (found.y - b.y) / b.h)), 3);
    }
    return res;
  }

  function computeBboxIoU(a, b) {
    var ax2 = a.x + a.w;
    var ay2 = a.y + a.h;
    var bx2 = b.x + b.w;
    var by2 = b.y + b.h;
    var ix = Math.max(0, Math.min(ax2, bx2) - Math.max(a.x, b.x));
    var iy = Math.max(0, Math.min(ay2, by2) - Math.max(a.y, b.y));
    var inter = ix * iy;
    var union = a.w * a.h + b.w * b.h - inter;
    return union > 0 ? roundNum((inter / union) * 100, 1) : 0;
  }

  function checkPixelHitRadius(rgba, width, height, px, py, radius, bgInfo) {
    var cx = Math.round(px);
    var cy = Math.round(py);
    if (cx < 0 || cy < 0 || cx >= width || cy >= height) {
      return { inBounds: false, alpha: 0, hit: false };
    }
    var centerOff = (cy * width + cx) * 4;
    var centerAlpha = rgba[centerOff + 3];
    if (isForegroundPixel(rgba, centerOff, bgInfo)) return { inBounds: true, alpha: centerAlpha, hit: true };
    for (var dy = -radius; dy <= radius; dy++) {
      for (var dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        var nx = cx + dx;
        var ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        var nOff = (ny * width + nx) * 4;
        if (isForegroundPixel(rgba, nOff, bgInfo)) {
          return { inBounds: true, alpha: rgba[nOff + 3], hit: true };
        }
      }
    }
    return { inBounds: true, alpha: centerAlpha, hit: false };
  }

  /**
   * Compares parsed AI judgment metrics against actual measured pixel truth.
   */
  function compareAiMetricsWithAsset(parsedAi, qualityReport, rgba, width, height, sheetReport) {
    if (!parsedAi || !parsedAi.ok || !qualityReport || !qualityReport.measured) {
      return {
        summary: { status: "empty", label: "대조 대기 중", matchCount: 0, closeCount: 0, mismatchCount: 0, infoCount: 0 },
        items: [],
        resolvedCell: null,
        cellMeasured: null,
        socketSnaps: []
      };
    }

    var m = parsedAi.metrics;
    var real = qualityReport.measured;
    var items = [];
    var socketSnaps = [];
    var bgInfo = rgba ? detectOpaqueSolidBackground(rgba, width, height) : { isOpaqueSolidBg: false, bgColor: null };
    var effCols = (sheetReport && typeof sheetReport.cols === "number" ? sheetReport.cols : 0) || m.cols || 1;
    var effRows = (sheetReport && typeof sheetReport.rows === "number" ? sheetReport.rows : 0) || m.rows || 1;
    var isMultiSheet = Boolean((m.cols && m.cols > 1) || (m.rows && m.rows > 1) || (sheetReport && sheetReport.likelySheet));

    // Resolve cell rect using sheetReport fallback if parseAiMetricsText didn't receive sheet cols/rows
    var activeCell = m.resolvedCell || null;
    if (!activeCell && isMultiSheet && (effCols > 1 || effRows > 1) && real.width > 0 && real.height > 0) {
      var fc = m.referenceCell ? Math.max(0, Math.min(effCols - 1, m.referenceCell[0])) : 0;
      var fr = m.referenceCell ? Math.max(0, Math.min(effRows - 1, m.referenceCell[1])) : 0;
      activeCell = {
        col: fc,
        row: fr,
        x: roundNum((real.width / effCols) * fc, 1),
        y: roundNum((real.height / effRows) * fr, 1),
        w: roundNum(real.width / effCols, 1),
        h: roundNum(real.height / effRows, 1),
        cols: effCols,
        rows: effRows
      };
    }

    var cellMeasured = null;
    var useCellTruth = Boolean(m.coordSpace === "cell" && activeCell && rgba);
    if (useCellTruth) {
      cellMeasured = computeCellMeasuredTruth(rgba, width, height, activeCell, bgInfo);
      if (cellMeasured.empty) cellMeasured = null;
    }

    var refMeasure = cellMeasured || real;
    var refWDim = cellMeasured && activeCell ? activeCell.w : real.width;
    var refHDim = cellMeasured && activeCell ? activeCell.h : real.height;

    // 0. Coordinate space contract
    if (m.coordSpace === "cell") {
      var cellTag = activeCell ? "[" + activeCell.col + ", " + activeCell.row + "]" : "[0, 0]";
      items.push({
        id: "coordSpace",
        label: "좌표계(coordSpace)",
        aiText: "cell " + cellTag,
        measuredText: "셀 " + cellTag + " 기준 변환됨",
        status: "match",
        deltaText: "단일 셀 좌표 환산 적용"
      });
    } else if (m.coordSpace === "sheet") {
      items.push({
        id: "coordSpace",
        label: "좌표계(coordSpace)",
        aiText: "sheet (전체)",
        measuredText: "전체 시트 기준",
        status: "match",
        deltaText: "일치"
      });
    } else if (isMultiSheet) {
      items.push({
        id: "coordSpace",
        label: "좌표계(coordSpace)",
        aiText: "미기재",
        measuredText: effCols + "×" + effRows + " 시트",
        status: "close",
        deltaText: "다중 프레임 시트인데 coordSpace(\"cell\" 또는 \"sheet\")가 없어요. 단일 셀 기준이면 coordSpace: \"cell\"을 명시하세요."
      });
    }

    // 1. Dimensions
    if (m.width !== null || m.height !== null) {
      var aw = m.width !== null ? m.width : "?";
      var ah = m.height !== null ? m.height : "?";
      var dimMatch =
        (m.width === null || m.width === real.width) &&
        (m.height === null || m.height === real.height);
      items.push({
        id: "dimensions",
        label: "해상도",
        aiText: aw + "×" + ah + "px",
        measuredText: real.width + "×" + real.height + "px",
        status: dimMatch ? "match" : "mismatch",
        deltaText: dimMatch ? "일치" : "크기 불일치"
      });
    }

    // 2. Transparent background
    if (m.transparentBg !== null) {
      var trMatch = m.transparentBg === real.isTransparent;
      items.push({
        id: "transparentBg",
        label: "투명 배경",
        aiText: m.transparentBg ? "투명" : "불투명",
        measuredText: real.isTransparent ? "투명" : "불투명",
        status: trMatch ? "match" : "mismatch",
        deltaText: trMatch ? "일치" : "배경 상태 불일치"
      });
    }

    // 3. Pivot point
    if (m.pivot && m.pivot.px) {
      var dx = m.pivot.px.x - refMeasure.pivotX;
      var dy = m.pivot.px.y - refMeasure.pivotY;
      var dist = roundNum(Math.sqrt(dx * dx + dy * dy), 1);
      var refDim = Math.max(1, Math.min(refWDim, refHDim));
      var pct = roundNum((dist / refDim) * 100, 1);
      var pStatus = dist <= 3 || pct <= 4 ? "match" : pct <= 10 ? "close" : "mismatch";
      items.push({
        id: "pivot",
        label: cellMeasured ? "피벗(셀 발바닥 중앙)" : "피벗(발바닥 중앙)",
        aiText: "(" + m.pivot.px.x + ", " + m.pivot.px.y + ")px",
        measuredText: "(" + refMeasure.pivotX + ", " + refMeasure.pivotY + ")px",
        status: pStatus,
        deltaText: "오차 " + dist + "px (" + pct + "%)"
      });
    }

    // 4. Foot baseline Y
    if (m.footY && typeof m.footY.px === "number") {
      var fDiff = roundNum(Math.abs(m.footY.px - refMeasure.footY), 1);
      var fPct = refHDim > 0 ? roundNum((fDiff / refHDim) * 100, 1) : 0;
      var fStatus = fDiff <= 2 || fPct <= 4 ? "match" : fPct <= 10 ? "close" : "mismatch";
      items.push({
        id: "footY",
        label: cellMeasured ? "발바닥 기준선 Y(셀)" : "발바닥 기준선 Y",
        aiText: m.footY.px + "px",
        measuredText: refMeasure.footY + "px",
        status: fStatus,
        deltaText: "차이 " + fDiff + "px (" + fPct + "%)"
      });
    }

    // 5. Bounding box IoU
    if (m.bbox && m.bbox.px && !refMeasure.bbox.empty) {
      var realBox = { x: refMeasure.bbox.minX, y: refMeasure.bbox.minY, w: refMeasure.bbox.w, h: refMeasure.bbox.h };
      var iou = computeBboxIoU(m.bbox.px, realBox);
      var bStatus = iou >= 75 ? "match" : iou >= 50 ? "close" : "mismatch";
      items.push({
        id: "bbox",
        label: cellMeasured ? "캐릭터 영역(셀 BBox)" : "캐릭터 영역(BBox)",
        aiText: m.bbox.px.x + "," + m.bbox.px.y + " (" + m.bbox.px.w + "×" + m.bbox.px.h + ")",
        measuredText: realBox.x + "," + realBox.y + " (" + realBox.w + "×" + realBox.h + ")",
        status: bStatus,
        deltaText: "겹침률(IoU) " + iou + "%"
      });
    }

    // 6. Socket coordinate hit testing against actual foreground pixels + nearest-pixel snap
    var socketKeys = Object.keys(m.sockets || {});
    for (var i = 0; i < socketKeys.length; i++) {
      var sk = socketKeys[i];
      var sPt = m.sockets[sk].px;
      var innerHit = rgba ? checkPixelHitRadius(rgba, width, height, sPt.x, sPt.y, 3, bgInfo) : { inBounds: false, hit: false };
      var edgeHit = !innerHit.hit && rgba && innerHit.inBounds
        ? checkPixelHitRadius(rgba, width, height, sPt.x, sPt.y, 8, bgInfo)
        : { hit: false };

      var sStatus;
      var sDelta;
      var sMeasured;
      var snap = null;
      if (!innerHit.inBounds) {
        sStatus = "mismatch";
        sMeasured = "캔버스 범위 밖";
        sDelta = "좌표 범위 이탈 — 보정 필요";
      } else if (innerHit.hit) {
        sStatus = "match";
        sMeasured = "실루엣 내부";
        sDelta = "실제 픽셀 적중";
      } else if (edgeHit.hit) {
        sStatus = "close";
        sMeasured = "실루엣 경계 근처";
        sDelta = "8px 이내 근접 — 미세 보정 권장";
      } else {
        sStatus = "mismatch";
        sMeasured = "빈 배경(투명)";
        sDelta = "허공에 찍혀 있음 — 좌표 보정 필요";
      }

      if (!innerHit.hit && rgba) {
        snap = findNearestForegroundPixel(rgba, width, height, sPt.x, sPt.y, {
          bounds: m.coordSpace === "cell" ? activeCell : null,
          bgInfo: bgInfo
        });
        if (snap) {
          socketSnaps.push({
            key: sk,
            from: { x: sPt.x, y: sPt.y },
            to: { x: snap.x, y: snap.y },
            distPx: snap.distPx,
            nx: snap.nx,
            ny: snap.ny,
            cellNx: snap.cellNx,
            cellNy: snap.cellNy
          });
          var normHint = m.coordSpace === "cell" && snap.cellNx != null
            ? " / 셀 norm(" + snap.cellNx + ", " + snap.cellNy + ")"
            : " / norm(" + snap.nx + ", " + snap.ny + ")";
          if (sStatus === "mismatch" && innerHit.inBounds) {
            sDelta = "허공에 찍혀 있음 (" + snap.distPx + "px 이탈) — 추천 스냅 (" + snap.x + ", " + snap.y + ")px" + normHint;
          } else {
            sDelta += " · 추천 스냅 (" + snap.x + ", " + snap.y + ")px" + normHint;
          }
        }
      }

      items.push({
        id: "socket:" + sk,
        label: "소켓 " + sk,
        aiText: "(" + sPt.x + ", " + sPt.y + ")px",
        measuredText: sMeasured,
        status: sStatus,
        deltaText: sDelta,
        snap: snap
      });
    }

    // 7. Sheet column & row count
    if (m.cols !== null && sheetReport && typeof sheetReport.cols === "number") {
      var cMatch = m.cols === sheetReport.cols;
      var detColNote = sheetReport.detectedCols && sheetReport.detectedCols !== sheetReport.cols
        ? " (자동 감지: " + sheetReport.detectedCols + "칸)"
        : "";
      items.push({
        id: "grid",
        label: "시트 가로 칸 수",
        aiText: m.cols + "칸",
        measuredText: sheetReport.cols + "칸 설정됨" + detColNote,
        status: cMatch ? "match" : "close",
        deltaText: cMatch ? "일치" : "칸 수 확인 필요"
      });
    }
    if (m.rows !== null && sheetReport && typeof sheetReport.rows === "number") {
      var rMatch = m.rows === sheetReport.rows;
      var detRowNote = sheetReport.detectedRows && sheetReport.detectedRows !== sheetReport.rows
        ? " (자동 감지: " + sheetReport.detectedRows + "행)"
        : "";
      items.push({
        id: "gridRows",
        label: "시트 세로 줄 수",
        aiText: m.rows + "행",
        measuredText: sheetReport.rows + "행 설정됨" + detRowNote,
        status: rMatch ? "match" : "close",
        deltaText: rMatch ? "일치" : "줄 수 확인 필요"
      });
    }

    // 8. Contrast ratio
    if (m.contrastRatio !== null) {
      if (real.contrastRatio === null) {
        items.push({
          id: "contrastRatio",
          label: "배경 명도 대비",
          aiText: m.contrastRatio + ":1",
          measuredText: "미확인 (투명 격자)",
          status: "info",
          deltaText: "테스트 배경을 선택하면 대조해요"
        });
      } else {
        var cDiff = roundNum(Math.abs(m.contrastRatio - real.contrastRatio), 2);
        var cStatus = cDiff <= 0.8 ? "match" : cDiff <= 1.8 ? "close" : "mismatch";
        items.push({
          id: "contrastRatio",
          label: "배경 명도 대비",
          aiText: m.contrastRatio + ":1",
          measuredText: real.contrastRatio + ":1",
          status: cStatus,
          deltaText: "차이 " + cDiff
        });
      }
    }

    var matchCount = 0;
    var closeCount = 0;
    var mismatchCount = 0;
    var infoCount = 0;
    for (var k = 0; k < items.length; k++) {
      if (items[k].status === "match") matchCount += 1;
      else if (items[k].status === "close") closeCount += 1;
      else if (items[k].status === "mismatch") mismatchCount += 1;
      else infoCount += 1;
    }

    var status;
    var label;
    if (items.length === 0) {
      status = "empty";
      label = "비교할 항목 없음";
    } else if (mismatchCount > 0) {
      status = "mismatch";
      label = "불일치 " + mismatchCount + "건 (수정 권장)";
    } else if (closeCount > 0) {
      status = "close";
      label = "미세 차이 " + closeCount + "건 (육안 확인)";
    } else if (matchCount > 0) {
      status = "match";
      label = "AI 판단 · 실측 일치 (" + matchCount + "건)";
    } else {
      status = "empty";
      label = "배경 선택 후 대조 가능";
    }

    return {
      summary: {
        status: status,
        label: label,
        matchCount: matchCount,
        closeCount: closeCount,
        mismatchCount: mismatchCount,
        infoCount: infoCount
      },
      items: items,
      resolvedCell: m.coordSpace === "cell" ? activeCell : null,
      cellMeasured: cellMeasured,
      socketSnaps: socketSnaps
    };
  }

  function buildSampleAiMetricsJson(measured, sheetState, rgba) {
    var m = measured || { width: 128, height: 128, bbox: { minX: 32, minY: 12, w: 64, h: 112 }, footY: 124, pivotX: 64, pivotY: 124, isTransparent: true, contrastRatio: null };
    var w = Math.max(1, m.width || 128);
    var h = Math.max(1, m.height || 128);
    var ss = sheetState || {};
    var cols = Math.max(1, Math.round(Number(ss.cols) || 1));
    var rows = Math.max(1, Math.round(Number(ss.rows) || 1));
    var isSheet = Boolean(ss.likelySheet && cols >= 2);

    if (isSheet) {
      var cw = w / cols;
      var ch = h / rows;
      var bgInfo = rgba ? detectOpaqueSolidBackground(rgba, w, h) : { isOpaqueSolidBg: false, bgColor: null };
      var cm = rgba ? computeCellMeasuredTruth(rgba, w, h, { x: 0, y: 0, w: cw, h: ch }, bgInfo) : null;
      var cb = cm && !cm.empty
        ? { minX: cm.bbox.minX, minY: cm.bbox.minY, w: cm.bbox.w, h: cm.bbox.h }
        : { minX: cw * 0.2, minY: ch * 0.08, w: cw * 0.6, h: ch * 0.86 };
      var cFootY = cm && !cm.empty ? cm.footY : cb.minY + cb.h;
      var cPivotX = cm && !cm.empty ? cm.pivotX : cb.minX + cb.w * 0.5;
      var headPt = [roundNum((cb.minX + cb.w * 0.5) / cw, 3), roundNum((cb.minY + cb.h * 0.2) / ch, 3)];
      var rarmPt = [roundNum((cb.minX + cb.w * 0.65) / cw, 3), roundNum((cb.minY + cb.h * 0.5) / ch, 3)];
      return JSON.stringify({
        width: w,
        height: h,
        cols: cols,
        rows: rows,
        fps: 8,
        transparentBg: Boolean(m.isTransparent),
        coordSpace: "cell",
        referenceCell: [0, 0],
        pivot: { x: roundNum(cPivotX / cw, 3), y: roundNum(cFootY / ch, 3) },
        footY: roundNum(cFootY / ch, 3),
        bbox: {
          x: roundNum(cb.minX / cw, 3),
          y: roundNum(cb.minY / ch, 3),
          w: roundNum(cb.w / cw, 3),
          h: roundNum(cb.h / ch, 3)
        },
        sockets: { head: headPt, rarm: rarmPt },
        contrastRatio: m.contrastRatio != null ? m.contrastRatio : null,
        notes: "실측 셀 [0,0] 기준 예시 수치 (원하는 AI 답변으로 덮어써서 대조하세요)"
      }, null, 2);
    }

    var b = m.bbox && !m.bbox.empty ? m.bbox : { minX: Math.round(w * 0.25), minY: Math.round(h * 0.1), w: Math.round(w * 0.5), h: Math.round(h * 0.85) };
    var sample = {
      width: w,
      height: h,
      cols: cols,
      rows: rows,
      transparentBg: Boolean(m.isTransparent),
      coordSpace: "sheet",
      pivot: { x: roundNum(m.pivotX / w, 2), y: roundNum(m.pivotY / h, 2) },
      footY: roundNum(m.footY / h, 2),
      bbox: {
        x: roundNum(b.minX / w, 2),
        y: roundNum(b.minY / h, 2),
        w: roundNum(b.w / w, 2),
        h: roundNum(b.h / h, 2)
      },
      sockets: {
        head: [roundNum((b.minX + b.w * 0.5) / w, 2), roundNum((b.minY + b.h * 0.18) / h, 2)],
        rarm: [roundNum((b.minX + b.w * 0.88) / w, 2), roundNum((b.minY + b.h * 0.48) / h, 2)]
      },
      contrastRatio: m.contrastRatio != null ? m.contrastRatio : null,
      notes: "실측 기준 예시 수치 (원하는 AI 답변으로 덮어써서 대조하세요)"
    };
    return JSON.stringify(sample, null, 2);
  }

  var HUMAN_PART_PRESETS = [
    { id: "head", label: "머리(head)" },
    { id: "face", label: "얼굴(face)" },
    { id: "rarm", label: "오른팔(rarm)" },
    { id: "larm", label: "왼팔(larm)" },
    { id: "core", label: "등·코어(core)" },
    { id: "legs", label: "다리(legs)" },
    { id: "foot", label: "발바닥(foot)" },
    { id: "equip", label: "장비·무기(equip)" }
  ];

  // 14 anatomical joints (viewer-left = character right for front-facing A-pose)
  var HUMAN_JOINT_PRESETS = [
    { id: "head", label: "머리", rx: 0.5, ry: 0.12 },
    { id: "neck", label: "목", rx: 0.5, ry: 0.23 },
    { id: "chest", label: "상체", rx: 0.5, ry: 0.36 },
    { id: "hips", label: "골반", rx: 0.5, ry: 0.54 },
    { id: "r_shoulder", label: "오른어깨", rx: 0.36, ry: 0.29 },
    { id: "r_elbow", label: "오른팔꿈치", rx: 0.24, ry: 0.44 },
    { id: "r_wrist", label: "오른손목", rx: 0.16, ry: 0.56 },
    { id: "l_shoulder", label: "왼어깨", rx: 0.64, ry: 0.29 },
    { id: "l_elbow", label: "왼팔꿈치", rx: 0.76, ry: 0.44 },
    { id: "l_wrist", label: "왼손목", rx: 0.84, ry: 0.56 },
    { id: "r_knee", label: "오른무릎", rx: 0.42, ry: 0.74 },
    { id: "r_ankle", label: "오른발목", rx: 0.41, ry: 0.94 },
    { id: "l_knee", label: "왼무릎", rx: 0.58, ry: 0.74 },
    { id: "l_ankle", label: "왼발목", rx: 0.59, ry: 0.94 }
  ];

  var HUMAN_JOINT_LINKS = [
    ["hips", "chest"],
    ["chest", "neck"],
    ["neck", "head"],
    ["chest", "l_shoulder"],
    ["l_shoulder", "l_elbow"],
    ["l_elbow", "l_wrist"],
    ["chest", "r_shoulder"],
    ["r_shoulder", "r_elbow"],
    ["r_elbow", "r_wrist"],
    ["hips", "l_knee"],
    ["l_knee", "l_ankle"],
    ["hips", "r_knee"],
    ["r_knee", "r_ankle"]
  ];

  function mapStagePointToAsset(stageX, stageY, stageRect, assetW, assetH) {
    var sr = stageRect || {};
    var aw = Number(assetW) || 0;
    var ah = Number(assetH) || 0;
    if (!sr.drawW || !sr.drawH || sr.drawW <= 0 || sr.drawH <= 0 || aw <= 0 || ah <= 0) {
      return null;
    }
    var nx = (Number(stageX) - Number(sr.dx || 0)) / sr.drawW;
    var ny = (Number(stageY) - Number(sr.dy || 0)) / sr.drawH;
    nx = Math.max(0, Math.min(1, nx));
    ny = Math.max(0, Math.min(1, ny));
    return {
      x: roundNum(nx * aw, 1),
      y: roundNum(ny * ah, 1),
      nx: roundNum(nx, 3),
      ny: roundNum(ny, 3)
    };
  }

  function mapStageBoxToAsset(x1, y1, x2, y2, stageRect, assetW, assetH) {
    var p1 = mapStagePointToAsset(x1, y1, stageRect, assetW, assetH);
    var p2 = mapStagePointToAsset(x2, y2, stageRect, assetW, assetH);
    if (!p1 || !p2) return null;
    var aw = Number(assetW) || 1;
    var ah = Number(assetH) || 1;
    var minX = roundNum(Math.min(p1.x, p2.x), 1);
    var minY = roundNum(Math.min(p1.y, p2.y), 1);
    var maxX = roundNum(Math.max(p1.x, p2.x), 1);
    var maxY = roundNum(Math.max(p1.y, p2.y), 1);
    var w = roundNum(maxX - minX, 1);
    var h = roundNum(maxY - minY, 1);
    if (w < 2 || h < 2) return null;
    return {
      x: minX,
      y: minY,
      w: w,
      h: h,
      nx: roundNum(minX / aw, 3),
      ny: roundNum(minY / ah, 3),
      nw: roundNum(w / aw, 3),
      nh: roundNum(h / ah, 3)
    };
  }

  function buildStandardJointTemplate(bbox, assetW, assetH) {
    var aw = Math.max(1, Number(assetW) || 128);
    var ah = Math.max(1, Number(assetH) || 128);
    var hasBox = bbox && !bbox.empty && bbox.w > 0 && bbox.h > 0;
    var bx = hasBox ? bbox.minX : aw * 0.2;
    var by = hasBox ? bbox.minY : ah * 0.08;
    var bw = hasBox ? bbox.w : aw * 0.6;
    var bh = hasBox ? bbox.h : ah * 0.84;
    var out = [];
    for (var i = 0; i < HUMAN_JOINT_PRESETS.length; i++) {
      var jp = HUMAN_JOINT_PRESETS[i];
      var px = roundNum(Math.max(0, Math.min(aw, bx + bw * jp.rx)), 1);
      var py = roundNum(Math.max(0, Math.min(ah, by + bh * jp.ry)), 1);
      out.push({
        kind: "joint",
        jointId: jp.id,
        label: jp.label,
        x: px,
        y: py,
        nx: roundNum(px / aw, 3),
        ny: roundNum(py / ah, 3)
      });
    }
    return out;
  }

  function buildDiscrepancyFixPrompt(comparison, humanVerdict, humanNote, assetFilename, humanAnnotations, assetDims, lockCtx) {
    var safeFile = sanitizeText(assetFilename || "asset.png") || "asset.png";
    var safeNote = sanitizeText(humanNote || "");
    var lc = lockCtx || {};
    var items = (comparison && Array.isArray(comparison.items) ? comparison.items : []).filter(function (it) {
      return it.status === "mismatch" || it.status === "close";
    });
    var socketSnaps = comparison && Array.isArray(comparison.socketSnaps) ? comparison.socketSnaps : [];
    var list = Array.isArray(humanAnnotations) ? humanAnnotations : [];
    var joints = list.filter(function (a) { return a && a.kind === "joint"; });
    var points = list.filter(function (a) { return a && a.kind === "point"; });
    var boxes = list.filter(function (a) { return a && a.kind === "box"; });
    var hasAiCmp = Boolean(comparison && Array.isArray(comparison.items) && comparison.items.length > 0);
    var isStandalone = !hasAiCmp && (joints.length > 0 || points.length > 0 || boxes.length > 0 || Boolean(safeNote));

    var verdictText = humanVerdict === "pass"
      ? "일치함 (참고 기록)"
      : humanVerdict === "mismatch"
        ? "어긋남 · 수정 필요"
        : items.some(function (it) { return it.status === "mismatch"; })
          ? "자동 대조 불일치 감지"
          : items.length > 0
            ? "미세 차이 보정 권장"
            : "사람 직접 표기 전달";

    var activeSpace = lc.coordSpace || (comparison && comparison.resolvedCell ? "cell" : "sheet");
    var lines = [
      isStandalone ? "[사람 부위·관절 표기 전달 요청]" : "[AI 수치 판단 vs 실제 픽셀 대조 수정 요청]",
      "",
      "[의도 잠금 헤더 · Intent-Lock]",
      "- 대상 파일: " + safeFile
    ];
    if (assetDims && assetDims.width > 0 && assetDims.height > 0) {
      lines.push("- 실측 해상도: " + assetDims.width + "×" + assetDims.height + "px");
    }
    if (typeof lc.isTransparent === "boolean") {
      lines.push("- 배경 상태: " + (lc.isTransparent ? "투명 배경(RGBA)" : "불투명 배경(누끼 전)"));
    }
    if (lc.cols && lc.rows && (lc.cols > 1 || lc.rows > 1 || lc.likelySheet)) {
      lines.push("- 시트 격자: " + lc.cols + "열 × " + lc.rows + "행");
    }
    lines.push("- 좌표계 기준(coordSpace): " + activeSpace + (comparison && comparison.resolvedCell ? " (셀 [" + comparison.resolvedCell.col + ", " + comparison.resolvedCell.row + "])" : ""));
    if (lc.characterRole === "customizable") {
      lines.push("- 캐릭터 유형: 장비·복장 교체형 (플레이어블)");
    } else if (lc.characterRole === "fixed") {
      lines.push("- 캐릭터 유형: 고정 외형 (적군·NPC)");
    }
    lines.push("- 검수 판정: " + verdictText, "");

    if (items.length > 0) {
      lines.push("[보정이 필요한 항목]");
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        lines.push("- " + it.label + ": AI 판단 `" + it.aiText + "` vs 실제 측정 `" + it.measuredText + "` (" + it.deltaText + ")");
      }
      lines.push("");
    }

    if (socketSnaps.length > 0) {
      var snapPayload = { coordSpace: activeSpace, sockets: {} };
      lines.push("[추천 소켓 실픽셀 스냅 좌표]");
      for (var si = 0; si < socketSnaps.length; si++) {
        var sn = socketSnaps[si];
        var useCellNorm = activeSpace === "cell" && sn.cellNx != null && sn.cellNy != null;
        var normPair = useCellNorm ? [sn.cellNx, sn.cellNy] : [sn.nx, sn.ny];
        snapPayload.sockets[sn.key] = normPair;
        lines.push("- " + sn.key + ": (" + sn.from.x + ", " + sn.from.y + ")px → 추천 (" + sn.to.x + ", " + sn.to.y + ")px (이동 " + sn.distPx + "px, norm " + normPair[0] + ", " + normPair[1] + ")");
      }
      lines.push("```json");
      lines.push(JSON.stringify(snapPayload));
      lines.push("```");
      lines.push("");
    }

    if (joints.length > 0) {
      lines.push("[사람이 직접 표시한 관절 위치]");
      for (var ji = 0; ji < joints.length; ji++) {
        var j = joints[ji];
        var jLabel = sanitizeText(j.label || j.jointId || "관절");
        lines.push("- " + jLabel + "(" + sanitizeText(j.jointId || "joint") + "): 픽셀 (" + j.x + ", " + j.y + ")px / 정규화 (" + j.nx + ", " + j.ny + ")");
      }
      lines.push("");
    }

    if (points.length > 0 || boxes.length > 0) {
      lines.push("[사람이 직접 찍은 부위·영역 표기]");
      for (var pi = 0; pi < points.length; pi++) {
        var pt = points[pi];
        var pLabel = sanitizeText(pt.label || "부위");
        lines.push("- [점] " + pLabel + ": 픽셀 (" + pt.x + ", " + pt.y + ")px / 정규화 (" + pt.nx + ", " + pt.ny + ")");
      }
      for (var bi = 0; bi < boxes.length; bi++) {
        var bx = boxes[bi];
        var bLabel = sanitizeText(bx.label || "영역");
        lines.push("- [박스] " + bLabel + ": 픽셀 x=" + bx.x + ", y=" + bx.y + ", " + bx.w + "×" + bx.h + "px / 정규화 (" + bx.nx + ", " + bx.ny + ", " + bx.nw + "×" + bx.nh + ")");
      }
      lines.push("");
    }

    if (joints.length > 0 || points.length > 0 || boxes.length > 0) {
      var placedJointIds = {};
      var jsonJoints = {};
      for (var jj = 0; jj < joints.length; jj++) {
        var jItem = joints[jj];
        var jid = sanitizeText(jItem.jointId || ("joint_" + (jj + 1)));
        placedJointIds[jid] = true;
        jsonJoints[jid] = {
          label: sanitizeText(jItem.label || jid),
          px: [jItem.x, jItem.y],
          norm: [jItem.nx, jItem.ny]
        };
      }
      var activeLinks = HUMAN_JOINT_LINKS.filter(function (pair) {
        return Boolean(placedJointIds[pair[0]] && placedJointIds[pair[1]]);
      });
      var payloadObj = {};
      if (joints.length > 0) {
        payloadObj.joints = jsonJoints;
        if (activeLinks.length > 0) payloadObj.jointLinks = activeLinks;
      }
      if (points.length > 0) {
        payloadObj.points = points.map(function (pt) {
          return { label: sanitizeText(pt.label || "부위"), px: [pt.x, pt.y], norm: [pt.nx, pt.ny] };
        });
      }
      if (boxes.length > 0) {
        payloadObj.boxes = boxes.map(function (bx) {
          return { label: sanitizeText(bx.label || "영역"), px: [bx.x, bx.y, bx.w, bx.h], norm: [bx.nx, bx.ny, bx.nw, bx.nh] };
        });
      }
      lines.push("[사람 표기 좌표 JSON]");
      lines.push("```json");
      lines.push(JSON.stringify(payloadObj));
      lines.push("```");
      lines.push("");
    }

    if (safeNote) {
      lines.push("[사람 육안 메모]");
      lines.push(safeNote);
      lines.push("");
    }

    if (isStandalone) {
      lines.push(
        "[적용 지시]",
        "1. 적용 전 대상 파일·실해상도·좌표계(coordSpace)를 3줄로 복창하고, 다르면 멈추고 확인을 요청해 줘.",
        "2. 위 [사람 표기 좌표 JSON]에 표시된 관절·부위 점·영역 박스를 기준 좌표로 삼아 소켓·리깅·부분 수정 범위를 맞춰 줘.",
        "3. 표기와 다른 위치로 임의 이동하지 말고, 변경이 필요하면 사유와 함께 새 좌표를 먼저 알려 줘.",
        "4. 적용 후 전후 스크린샷을 비교해 눈으로 확인한 뒤 결과를 보고해 줘."
      );
    } else {
      lines.push(
        "[수정 지시]",
        "1. 적용 전 대상 파일·실해상도·좌표계(coordSpace)를 3줄로 복창하고, 다르면 멈추고 확인을 요청해 줘.",
        "2. 위 불일치·미세 차이 항목과 추천 스냅 좌표·사람 표기 좌표를 기준으로 좌표·관절·피벗·영역·설정값을 다시 보정해 줘.",
        "3. 추정치로 덮어쓰지 말고 실제 이미지 픽셀 기준으로 계산한 새 JSON 수치를 함께 알려 줘.",
        "4. 적용 후 전후 스크린샷을 비교해 눈으로 확인한 뒤 결과를 보고해 줘."
      );
    }

    return lines.join("\n");
  }

  function suggestSheetGrid(width, height) {
    var w = Number(width) || 0;
    var h = Number(height) || 0;
    if (w > 0 && h > 0 && w / h >= 1.8) {
      var ratio = w / h;
      var est = Math.max(2, Math.min(8, Math.round(ratio)));
      var common = [2, 4, 6, 8];
      for (var i = 0; i < common.length; i++) {
        if (Math.abs(ratio - common[i]) <= 0.45) {
          est = common[i];
          break;
        }
      }
      return { cols: est, rows: 1, likelySheet: true };
    }
    return { cols: 6, rows: 1, likelySheet: false };
  }

  function detectOpaqueSolidBackground(rgba, width, height) {
    if (!rgba || width < 2 || height < 2) {
      return { isOpaqueSolidBg: false, bgColor: null };
    }
    var borderTotal = 0;
    var borderTrans = 0;
    var stepX = Math.max(1, Math.floor(width / 80));
    var stepY = Math.max(1, Math.floor(height / 80));
    for (var x = 0; x < width; x += stepX) {
      borderTotal += 2;
      if (rgba[x * 4 + 3] < 16) borderTrans += 1;
      if (rgba[((height - 1) * width + x) * 4 + 3] < 16) borderTrans += 1;
    }
    for (var y = 0; y < height; y += stepY) {
      borderTotal += 2;
      if (rgba[(y * width) * 4 + 3] < 16) borderTrans += 1;
      if (rgba[(y * width + (width - 1)) * 4 + 3] < 16) borderTrans += 1;
    }
    var transRatio = borderTotal > 0 ? borderTrans / borderTotal : 0;
    if (transRatio >= 0.5) {
      return { isOpaqueSolidBg: false, bgColor: null };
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
    var minR = 255; var maxR = 0;
    var minG = 255; var maxG = 0;
    var minB = 255; var maxB = 0;
    for (var i = 0; i < coords.length; i++) {
      var o = (coords[i][1] * width + coords[i][0]) * 4;
      if (rgba[o + 3] < 240) {
        return { isOpaqueSolidBg: false, bgColor: null };
      }
      var r = rgba[o];
      var g = rgba[o + 1];
      var b = rgba[o + 2];
      sumR += r; sumG += g; sumB += b;
      if (r < minR) minR = r; if (r > maxR) maxR = r;
      if (g < minG) minG = g; if (g > maxG) maxG = g;
      if (b < minB) minB = b; if (b > maxB) maxB = b;
    }
    var spread = Math.max(maxR - minR, maxG - minG, maxB - minB);
    if (spread > 32) {
      return { isOpaqueSolidBg: false, bgColor: null };
    }
    return {
      isOpaqueSolidBg: true,
      bgColor: {
        r: Math.round(sumR / 4),
        g: Math.round(sumG / 4),
        b: Math.round(sumB / 4)
      }
    };
  }

  function extractOccupiedRuns(hist, crossLen) {
    var occThresh = Math.max(2, Math.floor(crossLen * 0.008));
    var occ = new Array(hist.length);
    for (var i = 0; i < hist.length; i++) {
      occ[i] = hist[i] >= occThresh;
    }
    // Bridge 1-bin gaps inside a character silhouette
    for (var g = 1; g < occ.length - 1; g++) {
      if (!occ[g] && occ[g - 1] && occ[g + 1]) occ[g] = true;
    }
    var runs = [];
    var start = -1;
    for (var k = 0; k < occ.length; k++) {
      if (occ[k] && start === -1) {
        start = k;
      } else if (!occ[k] && start !== -1) {
        var len = k - start;
        if (len >= 2) runs.push({ start: start, end: k - 1, len: len });
        start = -1;
      }
    }
    if (start !== -1 && (occ.length - start) >= 2) {
      runs.push({ start: start, end: occ.length - 1, len: occ.length - start });
    }
    return runs;
  }

  function filterMajorRuns(runs, minRatio) {
    if (runs.length <= 1) return runs;
    var maxLen = 0;
    for (var i = 0; i < runs.length; i++) {
      if (runs[i].len > maxLen) maxLen = runs[i].len;
    }
    var minLen = maxLen * minRatio;
    var out = [];
    for (var j = 0; j < runs.length; j++) {
      if (runs[j].len >= minLen) out.push(runs[j]);
    }
    return out;
  }

  function detectSpriteSheetGrid(rgba, width, height) {
    var w = Number(width) || 0;
    var h = Number(height) || 0;
    var bgInfo = detectOpaqueSolidBackground(rgba, w, h);
    var fallback = suggestSheetGrid(w, h);
    if (!rgba || w < 16 || h < 16) {
      return {
        cols: fallback.cols,
        rows: fallback.rows,
        likelySheet: fallback.likelySheet,
        method: fallback.likelySheet ? "aspect" : "none",
        isOpaqueSolidBg: bgInfo.isOpaqueSolidBg,
        bgColor: bgInfo.bgColor
      };
    }

    var step = Math.max(1, Math.floor(Math.max(w, h) / 600));
    var sw = Math.max(1, Math.floor(w / step));
    var sh = Math.max(1, Math.floor(h / step));
    var xHist = new Int32Array(sw);
    var yHist = new Int32Array(sh);
    var useColor = bgInfo.isOpaqueSolidBg && Boolean(bgInfo.bgColor);
    var br = useColor ? bgInfo.bgColor.r : 0;
    var bg = useColor ? bgInfo.bgColor.g : 0;
    var bb = useColor ? bgInfo.bgColor.b : 0;

    for (var sy = 0; sy < sh; sy++) {
      var gy = sy * step;
      var rowOff = gy * w;
      for (var sx = 0; sx < sw; sx++) {
        var o = (rowOff + sx * step) * 4;
        var isFg = useColor
          ? Math.max(Math.abs(rgba[o] - br), Math.abs(rgba[o + 1] - bg), Math.abs(rgba[o + 2] - bb)) > 26
          : rgba[o + 3] >= 16;
        if (isFg) {
          xHist[sx] += 1;
          yHist[sy] += 1;
        }
      }
    }

    var xRuns = filterMajorRuns(extractOccupiedRuns(xHist, sh), 0.25);
    var yRuns = filterMajorRuns(extractOccupiedRuns(yHist, sw), 0.35);

    if (xRuns.length >= 2 && xRuns.length <= 16 && yRuns.length >= 1 && yRuns.length <= 12) {
      return {
        cols: xRuns.length,
        rows: yRuns.length,
        likelySheet: true,
        method: "projection",
        isOpaqueSolidBg: bgInfo.isOpaqueSolidBg,
        bgColor: bgInfo.bgColor
      };
    }

    return {
      cols: fallback.cols,
      rows: fallback.rows,
      likelySheet: fallback.likelySheet,
      method: fallback.likelySheet ? "aspect" : "none",
      isOpaqueSolidBg: bgInfo.isOpaqueSolidBg,
      bgColor: bgInfo.bgColor
    };
  }

  function analyzeSpriteSheet(rgba, width, height, options) {
    var opts = options || {};
    var cols = Math.max(2, Math.min(16, Math.round(Number(opts.cols) || 6)));
    var rows = Math.max(1, Math.min(12, Math.round(Number(opts.rows) || 1)));
    var rowIndex = Math.max(0, Math.min(rows - 1, Math.round(Number(opts.rowIndex) || 0)));
    var cellW = Math.floor(width / cols);
    var cellH = Math.floor(height / rows);
    var yStart = rowIndex * cellH;
    var bgInfo = detectOpaqueSolidBackground(rgba, width, height);
    var usedColorMask = bgInfo.isOpaqueSolidBg && Boolean(bgInfo.bgColor);
    var br = usedColorMask ? bgInfo.bgColor.r : 0;
    var bg = usedColorMask ? bgInfo.bgColor.g : 0;
    var bb = usedColorMask ? bgInfo.bgColor.b : 0;

    var frames = [];
    var nonEmpty = [];
    var bleedCount = 0;

    for (var c = 0; c < cols; c++) {
      var xStart = c * cellW;
      var minX = cellW;
      var minY = cellH;
      var maxX = -1;
      var maxY = -1;
      var touchesLeft = false;
      var touchesRight = false;
      var touchesTop = false;

      for (var ly = 0; ly < cellH; ly++) {
        var gy = yStart + ly;
        if (gy >= height) break;
        for (var lx = 0; lx < cellW; lx++) {
          var gx = xStart + lx;
          if (gx >= width) break;
          var o = (gy * width + gx) * 4;
          var isFg = usedColorMask
            ? Math.max(Math.abs(rgba[o] - br), Math.abs(rgba[o + 1] - bg), Math.abs(rgba[o + 2] - bb)) > 26
            : rgba[o + 3] >= 16;
          if (isFg) {
            if (lx < minX) minX = lx;
            if (lx > maxX) maxX = lx;
            if (ly < minY) minY = ly;
            if (ly > maxY) maxY = ly;
            if (lx === 0 && c > 0) touchesLeft = true;
            if (lx === cellW - 1 && c < cols - 1) touchesRight = true;
            if (ly === 0) touchesTop = true;
          }
        }
      }

      if (maxX < minX || maxY < minY) {
        frames.push({ index: c, empty: true, minX: 0, maxX: 0, minY: 0, maxY: 0, w: 0, h: 0, centerX: cellW / 2, footY: cellH, touchesLeft: false, touchesRight: false, touchesTop: false });
      } else {
        var f = {
          index: c,
          empty: false,
          minX: minX,
          maxX: maxX,
          minY: minY,
          maxY: maxY,
          w: maxX - minX + 1,
          h: maxY - minY + 1,
          centerX: roundNum(minX + (maxX - minX + 1) / 2, 1),
          footY: maxY + 1,
          touchesLeft: touchesLeft,
          touchesRight: touchesRight,
          touchesTop: touchesTop
        };
        if (touchesLeft || touchesRight) bleedCount += 1;
        frames.push(f);
        nonEmpty.push(f);
      }
    }

    var emptyCount = cols - nonEmpty.length;
    var covCheck;
    if (nonEmpty.length === 0) {
      covCheck = { id: "cell_coverage", title: "칸 채움", status: "fail", metric: "0 / " + cols + "칸", detail: "선택한 행에 보이는 프레임이 없어요." };
    } else if (emptyCount > 0) {
      covCheck = { id: "cell_coverage", title: "칸 채움", status: "warn", metric: nonEmpty.length + " / " + cols + "칸", detail: "빈 칸이 " + emptyCount + "개 있어요. 칸 수(cols) 설정이 실제 시트와 맞는지 확인하세요." };
    } else {
      covCheck = { id: "cell_coverage", title: "칸 채움", status: "pass", metric: cols + " / " + cols + "칸", detail: "모든 칸에 프레임 내용이 들어 있어요." };
    }
    if (usedColorMask) {
      covCheck.detail += " (원본 배경이 불투명 단색이라 배경색 기준으로 측정했어요 — 게임 투입 전 에셋 가공 탭에서 누끼 처리 권장)";
    }

    var heightCheck;
    var footCheck;
    if (nonEmpty.length < 2) {
      heightCheck = { id: "height_consistency", title: "프레임 간 키 일관성", status: "info", metric: "-", detail: "비교할 프레임이 2개 이상 필요해요." };
      footCheck = { id: "foot_jitter", title: "발바닥 흔들림·칸 침범", status: "info", metric: "-", detail: "비교할 프레임이 2개 이상 필요해요." };
    } else {
      var minH = nonEmpty[0].h;
      var maxH = nonEmpty[0].h;
      var sumH = 0;
      var minFoot = nonEmpty[0].footY;
      var maxFoot = nonEmpty[0].footY;
      for (var i = 0; i < nonEmpty.length; i++) {
        var fr = nonEmpty[i];
        if (fr.h < minH) minH = fr.h;
        if (fr.h > maxH) maxH = fr.h;
        sumH += fr.h;
        if (fr.footY < minFoot) minFoot = fr.footY;
        if (fr.footY > maxFoot) maxFoot = fr.footY;
      }
      var avgH = sumH / nonEmpty.length;
      var hDiffPct = avgH > 0 ? roundNum(((maxH - minH) / avgH) * 100, 1) : 0;

      if (hDiffPct > 20) {
        heightCheck = { id: "height_consistency", title: "프레임 간 키 일관성", status: "fail", metric: "편차 " + hDiffPct + "%", detail: "프레임별 캐릭터 키가 크게 달라요 (" + minH + "~" + maxH + "px)." };
      } else if (hDiffPct > 10) {
        heightCheck = { id: "height_consistency", title: "프레임 간 키 일관성", status: "warn", metric: "편차 " + hDiffPct + "%", detail: "프레임별 키 변화가 약간 커요 (" + minH + "~" + maxH + "px)." };
      } else {
        heightCheck = { id: "height_consistency", title: "프레임 간 키 일관성", status: "pass", metric: "편차 " + hDiffPct + "%", detail: "머리 크기·키 비율이 안정적이에요 (" + minH + "~" + maxH + "px)." };
      }

      var footSpread = maxFoot - minFoot;
      var footSpreadPct = cellH > 0 ? roundNum((footSpread / cellH) * 100, 1) : 0;
      if (footSpreadPct > 10) {
        footCheck = { id: "foot_jitter", title: "발바닥 흔들림·칸 침범", status: "fail", metric: "흔들림 " + footSpread + "px (" + footSpreadPct + "%)", detail: "발바닥 높이가 크게 흔들려요." + (bleedCount > 0 ? " 칸 경계 침범 " + bleedCount + "칸." : "") };
      } else if ((footSpreadPct > 4 && footSpread > 2) || bleedCount > 0) {
        footCheck = { id: "foot_jitter", title: "발바닥 흔들림·칸 침범", status: "warn", metric: "흔들림 " + footSpread + "px" + (bleedCount > 0 ? " · 침범 " + bleedCount + "칸" : ""), detail: (bleedCount > 0 ? "옆 칸 경계에 닿은 프레임이 " + bleedCount + "개 있어요. " : "") + "재생 화면으로 접지 안정성을 확인해 주세요." };
      } else {
        footCheck = { id: "foot_jitter", title: "발바닥 흔들림·칸 침범", status: "pass", metric: "흔들림 " + footSpread + "px", detail: "발바닥 높이 편차 " + footSpread + "px — 접지가 안정적이에요." };
      }
    }

    var checks = [covCheck, heightCheck, footCheck];
    return {
      cols: cols,
      rows: rows,
      rowIndex: rowIndex,
      cellW: cellW,
      cellH: cellH,
      usedColorMask: usedColorMask,
      frames: frames,
      checks: checks,
      overall: summarizeOverall(checks)
    };
  }

  var CONTINUITY_THRESHOLDS = {
    heightDiffPctMax: 8,
    footYDiffPctMax: 3,
    centerXDiffPctMax: 12,
    loopDupDiffPctMax: 1,
    loopJumpPctMax: 25
  };

  function isFgPixelWithMask(rgba, idx, bgColor, tol) {
    var a = rgba[idx + 3];
    if (a <= 16) return false;
    if (!bgColor) return true;
    var dr = rgba[idx] - bgColor[0];
    var dg = rgba[idx + 1] - bgColor[1];
    var db = rgba[idx + 2] - bgColor[2];
    return Math.sqrt(dr * dr + dg * dg + db * db) > tol;
  }

  function analyzeSheetContinuity(rgba, width, height, options) {
    var opts = options || {};
    var cols = Math.max(1, Math.min(16, Math.round(Number(opts.cols) || 1)));
    var rows = Math.max(1, Math.min(12, Math.round(Number(opts.rows) || 1)));
    var th = Object.assign({}, CONTINUITY_THRESHOLDS, opts.thresholds || {});
    var cellW = Math.floor(width / cols);
    var cellH = Math.floor(height / rows);

    // Detect if opaque solid background needs masking for accurate bbox/footY
    var hasTransparentCorner =
      rgba[3] <= 16 ||
      rgba[((width - 1) * 4) + 3] <= 16 ||
      rgba[(((height - 1) * width) * 4) + 3] <= 16 ||
      rgba[(((height - 1) * width + (width - 1)) * 4) + 3] <= 16;
    var bgColor = null;
    if (!hasTransparentCorner && width > 2 && height > 2) {
      var corners = [0, (width - 1) * 4, ((height - 1) * width) * 4, ((height - 1) * width + width - 1) * 4];
      var sr = 0, sg = 0, sb = 0;
      for (var ci = 0; ci < 4; ci++) {
        sr += rgba[corners[ci]];
        sg += rgba[corners[ci] + 1];
        sb += rgba[corners[ci] + 2];
      }
      bgColor = [Math.round(sr / 4), Math.round(sg / 4), Math.round(sb / 4)];
    }
    var bgTol = Number.isFinite(opts.bgTolerance) ? opts.bgTolerance : 28;

    function measureCell(r, c) {
      var x0 = c * cellW;
      var y0 = r * cellH;
      var minX = cellW, minY = cellH, maxX = -1, maxY = -1;
      var count = 0;
      for (var ly = 0; ly < cellH; ly++) {
        var rowOff = (y0 + ly) * width;
        for (var lx = 0; lx < cellW; lx++) {
          var idx = (rowOff + x0 + lx) * 4;
          if (isFgPixelWithMask(rgba, idx, bgColor, bgTol)) {
            count++;
            if (lx < minX) minX = lx;
            if (lx > maxX) maxX = lx;
            if (ly < minY) minY = ly;
            if (ly > maxY) maxY = ly;
          }
        }
      }
      if (count === 0) {
        return { row: r, col: c, empty: true, bboxH: 0, bboxW: 0, footY: null, centerX: null, cellRect: { x: x0, y: y0, w: cellW, h: cellH } };
      }
      return {
        row: r,
        col: c,
        empty: false,
        bboxH: maxY - minY + 1,
        bboxW: maxX - minX + 1,
        footY: maxY,
        centerX: roundNum((minX + maxX) / 2, 1),
        cellRect: { x: x0, y: y0, w: cellW, h: cellH }
      };
    }

    function cellPixelDiffPct(r, cA, cB) {
      var xA = cA * cellW;
      var xB = cB * cellW;
      var y0 = r * cellH;
      var diff = 0;
      var total = 0;
      for (var ly = 0; ly < cellH; ly++) {
        var rowOff = (y0 + ly) * width;
        for (var lx = 0; lx < cellW; lx++) {
          var iA = (rowOff + xA + lx) * 4;
          var iB = (rowOff + xB + lx) * 4;
          var fgA = isFgPixelWithMask(rgba, iA, bgColor, bgTol);
          var fgB = isFgPixelWithMask(rgba, iB, bgColor, bgTol);
          if (!fgA && !fgB) continue;
          total++;
          if (fgA !== fgB) {
            diff++;
          } else {
            var dSum = Math.abs(rgba[iA] - rgba[iB]) + Math.abs(rgba[iA + 1] - rgba[iB + 1]) + Math.abs(rgba[iA + 2] - rgba[iB + 2]);
            if (dSum > 36) diff++;
          }
        }
      }
      if (total === 0) return 0;
      return roundNum((diff / total) * 100, 2);
    }

    var rowReports = [];
    var anomalies = [];

    for (var r = 0; r < rows; r++) {
      var cells = [];
      for (var c = 0; c < cols; c++) {
        cells.push(measureCell(r, c));
      }
      var ref = null;
      for (var fi = 0; fi < cells.length; fi++) {
        if (!cells[fi].empty) { ref = cells[fi]; break; }
      }

      var maxHeightDiffPct = 0;
      var maxFootYDiffPx = 0;
      var maxFootYDiffPct = 0;
      var maxCenterXDiffPct = 0;
      var rowAnomalies = [];

      if (ref) {
        for (var ci2 = 0; ci2 < cells.length; ci2++) {
          var cell = cells[ci2];
          if (cell.empty) continue;
          var hDiffPct = ref.bboxH > 0 ? roundNum((Math.abs(cell.bboxH - ref.bboxH) / ref.bboxH) * 100, 1) : 0;
          var footDiffPx = Math.abs(cell.footY - ref.footY);
          var footDiffSigned = cell.footY - ref.footY; // negative = lifted up
          var footDiffPct = cellH > 0 ? roundNum((footDiffPx / cellH) * 100, 1) : 0;
          var cxDiffPct = cellW > 0 ? roundNum((Math.abs(cell.centerX - ref.centerX) / cellW) * 100, 1) : 0;

          cell.heightDiffPct = hDiffPct;
          cell.footYDiffPx = footDiffSigned;
          cell.footYDiffPct = footDiffPct;
          cell.centerXDiffPct = cxDiffPct;

          if (hDiffPct > maxHeightDiffPct) maxHeightDiffPct = hDiffPct;
          if (footDiffPx > maxFootYDiffPx) maxFootYDiffPx = footDiffPx;
          if (footDiffPct > maxFootYDiffPct) maxFootYDiffPct = footDiffPct;
          if (cxDiffPct > maxCenterXDiffPct) maxCenterXDiffPct = cxDiffPct;

          var reasons = [];
          var shortParts = [];
          if (hDiffPct > th.heightDiffPctMax) {
            reasons.push("키 편차 " + hDiffPct + "% (임계 " + th.heightDiffPctMax + "%)");
            shortParts.push("키 " + hDiffPct + "%");
          }
          if (footDiffPct > th.footYDiffPctMax) {
            var dir = footDiffSigned < 0 ? "들림" : "처짐";
            reasons.push("발바닥 " + Math.abs(footDiffSigned) + "px " + dir + " (" + footDiffPct + "%)");
            shortParts.push("발 " + (footDiffSigned < 0 ? "-" : "+") + Math.abs(footDiffSigned) + "px");
          }
          if (cxDiffPct > th.centerXDiffPctMax) {
            reasons.push("수평 중심 편차 " + cxDiffPct + "%");
            shortParts.push("중심 " + cxDiffPct + "%");
          }

          if (reasons.length > 0) {
            var an = {
              row: r,
              col: ci2,
              cellRect: cell.cellRect,
              reasons: reasons,
              shortLabel: shortParts[0],
              detail: "Row " + (r + 1) + " Col " + (ci2 + 1) + " — " + reasons.join(" · ")
            };
            rowAnomalies.push(an);
            anomalies.push(an);
          }
        }
      }

      var loopDiffPct = null;
      var loopPosJumpPct = null;
      var loopStatus = "info";
      if (cols >= 2 && !cells[0].empty && !cells[cols - 1].empty) {
        loopDiffPct = cellPixelDiffPct(r, 0, cols - 1);
        var dxNorm = cellW > 0 ? (cells[cols - 1].centerX - cells[0].centerX) / cellW : 0;
        var dyNorm = cellH > 0 ? (cells[cols - 1].footY - cells[0].footY) / cellH : 0;
        loopPosJumpPct = roundNum(Math.hypot(dxNorm, dyNorm) * 100, 1);
        if (loopDiffPct < th.loopDupDiffPctMax) {
          loopStatus = "dup";
          var dupAn = {
            row: r,
            col: cols - 1,
            cellRect: cells[cols - 1].cellRect,
            reasons: ["중복 끝프레임 (첫 프레임과 픽셀 차이 " + loopDiffPct + "%)"],
            shortLabel: "중복루프",
            detail: "Row " + (r + 1) + " Col " + cols + " — 첫 프레임(Col 1)과 거의 동일(차이 " + loopDiffPct + "%)"
          };
          rowAnomalies.push(dupAn);
          anomalies.push(dupAn);
        } else if (loopPosJumpPct > th.loopJumpPctMax) {
          loopStatus = "jump";
          var jumpAn = {
            row: r,
            col: cols - 1,
            cellRect: cells[cols - 1].cellRect,
            reasons: ["루프 끝→시작 위치 급점프 " + loopPosJumpPct + "% (임계 " + th.loopJumpPctMax + "%)"],
            shortLabel: "루프점프",
            detail: "Row " + (r + 1) + " Col " + cols + " — 첫 프레임(Col 1) 대비 위치 급점프(" + loopPosJumpPct + "%)"
          };
          rowAnomalies.push(jumpAn);
          anomalies.push(jumpAn);
        } else {
          loopStatus = "ok";
        }
      }

      rowReports.push({
        row: r,
        cellCount: cols,
        nonEmptyCount: cells.filter(function (x) { return !x.empty; }).length,
        refHeight: ref ? ref.bboxH : 0,
        refFootY: ref ? ref.footY : null,
        maxHeightDiffPct: maxHeightDiffPct,
        maxFootYDiffPx: maxFootYDiffPx,
        maxFootYDiffPct: maxFootYDiffPct,
        maxCenterXDiffPct: maxCenterXDiffPct,
        loopDiffPct: loopDiffPct,
        loopPosJumpPct: loopPosJumpPct,
        loopStatus: loopStatus,
        anomalyCount: rowAnomalies.length,
        cells: cells
      });
    }

    // Merge duplicate anomalies on same (row, col)
    var mergedMap = {};
    var mergedAnomalies = [];
    anomalies.forEach(function (a) {
      var key = a.row + ":" + a.col;
      if (!mergedMap[key]) {
        mergedMap[key] = {
          row: a.row,
          col: a.col,
          cellRect: a.cellRect,
          reasons: a.reasons.slice(),
          shortLabel: a.shortLabel,
          detail: a.detail
        };
        mergedAnomalies.push(mergedMap[key]);
      } else {
        a.reasons.forEach(function (rs) { mergedMap[key].reasons.push(rs); });
        mergedMap[key].detail = "Row " + (a.row + 1) + " Col " + (a.col + 1) + " — " + mergedMap[key].reasons.join(" · ");
      }
    });

    return {
      cols: cols,
      rows: rows,
      cellW: cellW,
      cellH: cellH,
      usedColorMask: Boolean(bgColor),
      thresholds: th,
      rowReports: rowReports,
      anomalies: mergedAnomalies,
      status: mergedAnomalies.length > 0 ? "WARN" : "PASS"
    };
  }

  function buildContinuityFixPrompt(continuityReport, assetFilename, lockCtx) {
    var rep = continuityReport || { anomalies: [], cols: 1, rows: 1 };
    var fname = String(assetFilename || "sprite_sheet.png").split(/[\\/]/).pop() || "sprite_sheet.png";
    var list = Array.isArray(rep.anomalies) ? rep.anomalies : [];
    var ctx = lockCtx || {};

    var lines = [
      "[의도 잠금 헤더 · Intent-Lock]",
      "- 대상 파일: " + fname + " (" + (rep.cols || 1) + "열 × " + (rep.rows || 1) + "행 시트)",
      "- 차원 / 기준: 2D 스프라이트 시트 / 행별 첫 프레임 (Col 1) 기준",
      "- 절대 금지: 정상 프레임 및 전체 시트를 다시 그리지 마세요."
    ];
    if (ctx.characterRole === "customizable") {
      lines.push("- 캐릭터 유형: 장비·복장 교체형 (기본 몸체 유지)");
    }
    lines.push(
      "",
      "[실행 전 복창 게이트 · Echo-Before-Execute]",
      "보정 시작 전 아래 3줄을 먼저 복창하세요: (1) 수정 대상 셀 좌표만 변경, (2) 정상 셀 픽셀 보존, (3) 기준 행 첫 프레임의 발바닥선·키 일치.",
      "",
      "[이상 프레임 핀포인트 보정 요청]"
    );
    if (list.length === 0) {
      lines.push("- 검출된 이상 프레임 셀이 없습니다. 모든 행의 연속성이 임계치 이내입니다.");
    } else {
      list.forEach(function (a, i) {
        lines.push((i + 1) + ". " + a.detail);
      });
      lines.push("", "위 목록에 표기된 셀 좌표만 핀포인트 보정해 같은 해상도·격자(" + rep.cols + "×" + rep.rows + ")로 다시 출력하세요.");
    }
    return lines.join("\n");
  }

  return {
    AI_METRICS_REQUEST_PROMPT: AI_METRICS_REQUEST_PROMPT,
    CONTINUITY_THRESHOLDS: CONTINUITY_THRESHOLDS,
    buildAiMetricsRequestPrompt: buildAiMetricsRequestPrompt,
    HUMAN_PART_PRESETS: HUMAN_PART_PRESETS,
    HUMAN_JOINT_PRESETS: HUMAN_JOINT_PRESETS,
    HUMAN_JOINT_LINKS: HUMAN_JOINT_LINKS,
    parseHexColor: parseHexColor,
    relativeLuminance: relativeLuminance,
    contrastRatioRgb: contrastRatioRgb,
    computeAverageRgb: computeAverageRgb,
    detectEnclosedTransparentHoles: detectEnclosedTransparentHoles,
    analyzeProcessedAsset: analyzeProcessedAsset,
    parseAiMetricsText: parseAiMetricsText,
    computeCellMeasuredTruth: computeCellMeasuredTruth,
    findNearestForegroundPixel: findNearestForegroundPixel,
    compareAiMetricsWithAsset: compareAiMetricsWithAsset,
    buildSampleAiMetricsJson: buildSampleAiMetricsJson,
    mapStagePointToAsset: mapStagePointToAsset,
    mapStageBoxToAsset: mapStageBoxToAsset,
    buildStandardJointTemplate: buildStandardJointTemplate,
    buildDiscrepancyFixPrompt: buildDiscrepancyFixPrompt,
    suggestSheetGrid: suggestSheetGrid,
    detectSpriteSheetGrid: detectSpriteSheetGrid,
    analyzeSpriteSheet: analyzeSpriteSheet,
    analyzeSheetContinuity: analyzeSheetContinuity,
    buildContinuityFixPrompt: buildContinuityFixPrompt
  };
});
