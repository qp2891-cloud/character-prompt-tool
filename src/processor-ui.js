(function () {
  "use strict";

  var CPT = window.CPT;
  if (!CPT || !CPT.assetProcessor || !CPT.imageInspector) {
    return;
  }

  var AP = CPT.assetProcessor;
  var AH = CPT.assetHandoff || null;
  var AQ = CPT.assetQuality || null;

  var el = {
    tabPrompt: document.getElementById("tab-prompt"),
    tabProcessor: document.getElementById("tab-processor"),
    panelPrompt: document.getElementById("panel-prompt"),
    panelProcessor: document.getElementById("panel-processor"),
    sendToProcBtn: document.getElementById("send-to-processor-btn"),

    dropZone: document.getElementById("proc-drop-zone"),
    fileInput: document.getElementById("proc-file-input"),
    pullPromptBtn: document.getElementById("proc-pull-prompt-btn"),
    status: document.getElementById("proc-status"),

    bgRemove: document.getElementById("proc-bg-remove"),
    colorSwatch: document.getElementById("proc-color-swatch"),
    colorLabel: document.getElementById("proc-color-label"),
    eyedropperBtn: document.getElementById("proc-eyedropper-btn"),
    autoColorBtn: document.getElementById("proc-auto-color-btn"),
    tolerance: document.getElementById("proc-tolerance"),
    toleranceVal: document.getElementById("proc-tolerance-val"),
    cleanEdge: document.getElementById("proc-clean-edge"),

    trim: document.getElementById("proc-trim"),
    presetSquare: document.getElementById("proc-preset-square"),
    presetSprite: document.getElementById("proc-preset-sprite"),
    presetOriginal: document.getElementById("proc-preset-original"),
    spriteOpts: document.getElementById("proc-sprite-opts"),
    size64: document.getElementById("proc-size-64"),
    size128: document.getElementById("proc-size-128"),
    size256: document.getElementById("proc-size-256"),
    size512: document.getElementById("proc-size-512"),
    alignBottom: document.getElementById("proc-align-bottom"),
    alignCenter: document.getElementById("proc-align-center"),

    pixelate: document.getElementById("proc-pixelate"),
    pixelOpts: document.getElementById("proc-pixel-opts"),
    px48: document.getElementById("proc-px-48"),
    px64: document.getElementById("proc-px-64"),
    px96: document.getElementById("proc-px-96"),
    px128: document.getElementById("proc-px-128"),
    savePixelated: document.getElementById("proc-save-pixelated"),

    outputMeta: document.getElementById("proc-output-meta"),
    eyedropperHint: document.getElementById("proc-eyedropper-hint"),
    emptyStage: document.getElementById("proc-empty-stage"),
    previewCanvas: document.getElementById("proc-preview-canvas"),

    bgChecker: document.getElementById("proc-bg-checker"),
    bgDark: document.getElementById("proc-bg-dark"),
    bgConcrete: document.getElementById("proc-bg-concrete"),
    bgDay: document.getElementById("proc-bg-day"),
    customBgBtn: document.getElementById("proc-custom-bg-btn"),
    customBgInput: document.getElementById("proc-custom-bg-input"),
    clearBgBtn: document.getElementById("proc-clear-bg-btn"),
    previewScale: document.getElementById("proc-preview-scale"),
    scaleVal: document.getElementById("proc-scale-val"),

    downloadBtn: document.getElementById("proc-download-btn"),
    downloadName: document.getElementById("proc-download-name"),
    downloadFeedback: document.getElementById("proc-download-feedback"),

    handoffPanel: document.getElementById("proc-handoff-panel"),
    handoffMode2dSprite: document.getElementById("handoff-mode-2d-sprite"),
    handoffMode2dDir: document.getElementById("handoff-mode-2d-dir"),
    handoffMode3dChar: document.getElementById("handoff-mode-3d-char"),
    handoffModeEquip: document.getElementById("handoff-mode-equip"),
    handoffContextStrip: document.getElementById("handoff-context-strip"),
    handoffOpts2dSprite: document.getElementById("handoff-opts-2d-sprite"),
    handoffOpts2dDir: document.getElementById("handoff-opts-2d-dir"),
    handoffOpts3dChar: document.getElementById("handoff-opts-3d-char"),
    handoffOptsEquip: document.getElementById("handoff-opts-equip"),
    handoffHeadNote: document.getElementById("handoff-head-note"),
    handoffSummary: document.getElementById("handoff-summary"),
    handoffCopyBtn: document.getElementById("handoff-copy-btn"),
    handoffCopyFeedback: document.getElementById("handoff-copy-feedback"),
    handoffOutput: document.getElementById("handoff-output"),

    ho2dEngThreejs: document.getElementById("ho-2d-eng-threejs"),
    ho2dEngGodot4: document.getElementById("ho-2d-eng-godot4"),
    ho2dEngPhaser: document.getElementById("ho-2d-eng-phaser"),
    ho2dEngCanvas: document.getElementById("ho-2d-eng-canvas"),
    ho2dActIdle: document.getElementById("ho-2d-act-idle"),
    ho2dActWalk: document.getElementById("ho-2d-act-walk"),
    ho2dActRun: document.getElementById("ho-2d-act-run"),
    ho2dActAction: document.getElementById("ho-2d-act-action"),
    ho2dActHit: document.getElementById("ho-2d-act-hit"),
    ho2dFr4: document.getElementById("ho-2d-fr-4"),
    ho2dFr6: document.getElementById("ho-2d-fr-6"),
    ho2dFr8: document.getElementById("ho-2d-fr-8"),

    hoDir2: document.getElementById("ho-dir-2"),
    hoDir3: document.getElementById("ho-dir-3"),
    hoDir4: document.getElementById("ho-dir-4"),
    hoDirEngThreejs: document.getElementById("ho-dir-eng-threejs"),
    hoDirEngGodot4: document.getElementById("ho-dir-eng-godot4"),
    hoDirEngPhaser: document.getElementById("ho-dir-eng-phaser"),
    hoDirEngCanvas: document.getElementById("ho-dir-eng-canvas"),

    ho3dBuildCode: document.getElementById("ho-3d-build-code"),
    ho3dBuildGlb: document.getElementById("ho-3d-build-glb"),
    ho3dEngThreejs: document.getElementById("ho-3d-eng-threejs"),
    ho3dEngGodot4: document.getElementById("ho-3d-eng-godot4"),
    ho3dEngUnity: document.getElementById("ho-3d-eng-unity"),
    ho3dStylePixel: document.getElementById("ho-3d-style-pixel"),
    ho3dStyleToon: document.getElementById("ho-3d-style-toon"),
    ho3dStylePbr: document.getElementById("ho-3d-style-pbr"),
    ho3dMotIdle: document.getElementById("ho-3d-mot-idle"),
    ho3dMotWalk: document.getElementById("ho-3d-mot-walk"),
    ho3dMotRun: document.getElementById("ho-3d-mot-run"),
    ho3dMotAction: document.getElementById("ho-3d-mot-action"),

    hoEqMethod2d: document.getElementById("ho-eq-method-2d"),
    hoEqMethod3d: document.getElementById("ho-eq-method-3d"),
    hoEqSlotHead: document.getElementById("ho-eq-slot-head"),
    hoEqSlotRarm: document.getElementById("ho-eq-slot-rarm"),
    hoEqSlotLarm: document.getElementById("ho-eq-slot-larm"),
    hoEqSlotCore: document.getElementById("ho-eq-slot-core"),
    hoEqSlotLegs: document.getElementById("ho-eq-slot-legs"),
    hoEqSlotShell: document.getElementById("ho-eq-slot-shell"),
    hoEqEngThreejs: document.getElementById("ho-eq-eng-threejs"),
    hoEqEngGodot4: document.getElementById("ho-eq-eng-godot4"),
    hoEqEngUnity: document.getElementById("ho-eq-eng-unity"),
    hoEqEngPhaser: document.getElementById("ho-eq-eng-phaser"),

    // v0.5 quality gate, AI compare, and sheet loop preview
    qualityPanel: document.getElementById("proc-quality-panel"),
    qaOverallBadge: document.getElementById("qa-overall-badge"),
    qaOverlayToggle: document.getElementById("qa-overlay-toggle"),
    qaTabPixels: document.getElementById("qa-tab-pixels"),
    qaTabCompare: document.getElementById("qa-tab-compare"),
    qaTabSheet: document.getElementById("qa-tab-sheet"),
    qaCompareBadge: document.getElementById("qa-compare-badge"),
    qaSheetBadge: document.getElementById("qa-sheet-badge"),
    qaPanePixels: document.getElementById("qa-pane-pixels"),
    qaPaneCompare: document.getElementById("qa-pane-compare"),
    qaPaneSheet: document.getElementById("qa-pane-sheet"),
    qaEmpty: document.getElementById("qa-empty"),
    qaMeasuredStrip: document.getElementById("qa-measured-strip"),
    qaCheckList: document.getElementById("qa-check-list"),

    qaAiReqCopyBtn: document.getElementById("qa-ai-req-copy-btn"),
    qaAiSampleBtn: document.getElementById("qa-ai-sample-btn"),
    qaAiClearBtn: document.getElementById("qa-ai-clear-btn"),
    qaAiApplyGridBtn: document.getElementById("qa-ai-apply-grid-btn"),
    qaAiHelperFb: document.getElementById("qa-ai-helper-fb"),
    qaAiInput: document.getElementById("qa-ai-input"),
    qaParseStatus: document.getElementById("qa-parse-status"),
    qaCompareResult: document.getElementById("qa-compare-result"),
    qaCompareSummary: document.getElementById("qa-compare-summary"),
    qaDiffTbody: document.getElementById("qa-diff-tbody"),
    qaHumanPass: document.getElementById("qa-human-pass"),
    qaHumanMismatch: document.getElementById("qa-human-mismatch"),
    qaHumanNote: document.getElementById("qa-human-note"),
    qaFixBox: document.getElementById("qa-fix-box"),
    qaCopyFixBtn: document.getElementById("qa-copy-fix-btn"),
    qaFixFb: document.getElementById("qa-fix-fb"),
    qaFixOutput: document.getElementById("qa-fix-output"),

    qaCols2: document.getElementById("qa-cols-2"),
    qaCols4: document.getElementById("qa-cols-4"),
    qaCols6: document.getElementById("qa-cols-6"),
    qaCols8: document.getElementById("qa-cols-8"),
    qaColsAuto: document.getElementById("qa-cols-auto"),
    qaRows1: document.getElementById("qa-rows-1"),
    qaRows2: document.getElementById("qa-rows-2"),
    qaRows3: document.getElementById("qa-rows-3"),
    qaRows4: document.getElementById("qa-rows-4"),
    qaRowSelectWrap: document.getElementById("qa-row-select-wrap"),
    qaRowSelect: document.getElementById("qa-row-select"),
    qaFps6: document.getElementById("qa-fps-6"),
    qaFps8: document.getElementById("qa-fps-8"),
    qaFps10: document.getElementById("qa-fps-10"),
    qaFps12: document.getElementById("qa-fps-12"),
    qaAnimCanvas: document.getElementById("qa-anim-canvas"),
    qaAnimToggle: document.getElementById("qa-anim-toggle"),
    qaAnimPrev: document.getElementById("qa-anim-prev"),
    qaAnimFrameLabel: document.getElementById("qa-anim-frame-label"),
    qaAnimNext: document.getElementById("qa-anim-next"),
    qaAnimGuides: document.getElementById("qa-anim-guides"),
    qaAnimOnion: document.getElementById("qa-anim-onion"),
    qaSheetMetrics: document.getElementById("qa-sheet-metrics")
  };

  if (!el.tabPrompt || !el.tabProcessor || !el.previewCanvas) {
    return;
  }

  var state = {
    activeTab: "prompt",
    sourceCanvas: null,
    sourceName: "",
    sourceWidth: 0,
    sourceHeight: 0,
    bgRemoveEnabled: true,
    customTargetColor: null,
    detectedColor: { r: 255, g: 255, b: 255, allTransparent: false },
    tolerance: 24,
    cleanEdge: true,
    trimEnabled: true,
    preset: "square_1024", // "square_1024" | "sprite_2d" | "original"
    spriteSize: 128,
    align: "bottom-center",
    pixelateEnabled: false,
    pixelHeight: 64,
    savePixelated: false,
    bgMode: "checker", // "checker" | "dark" | "concrete" | "day" | "custom"
    customBgImage: null,
    customBgAvgRgb: null,
    scalePercent: 100,
    eyedropperMode: false,
    lastResult: null,
    lastPreviewRect: { dx: 0, dy: 0, drawW: 0, drawH: 0 },
    handoff: AH ? AH.getDefaultHandoffOptions() : null,
    lastHandoffResult: null,
    qaSubtab: "pixels", // "pixels" | "compare" | "sheet"
    qaOverlayEnabled: true,
    aiRawText: "",
    aiParsed: null,
    aiComparison: null,
    humanVerdict: null, // null | "pass" | "mismatch"
    humanNote: "",
    qualityReport: null,
    sheetCols: 6,
    sheetRows: 1,
    sheetRowIndex: 0,
    sheetFps: 8,
    sheetPlaying: true,
    sheetFrameIndex: 0,
    sheetShowGuides: true,
    sheetOnionSkin: false,
    sheetReport: null
  };

  var animRafId = null;
  var animLastTick = 0;

  var loadSeq = 0;

  function setStatus(text, kind) {
    if (!el.status) return;
    if (!text) {
      el.status.textContent = "";
      el.status.hidden = true;
      el.status.className = "inline-notice";
      return;
    }
    el.status.textContent = text;
    el.status.hidden = false;
    el.status.className = "inline-notice" + (kind ? " is-" + kind : "");
  }

  function setFeedbackEl(node, text, kind) {
    if (!node) return;
    node.textContent = text || "";
    node.className = "copy-feedback" + (kind ? " is-" + kind : "");
  }

  function setDownloadFeedback(text, kind) {
    setFeedbackEl(el.downloadFeedback, text, kind);
  }

  function copyTextWithFallback(text, feedbackNode, okMsg, fallbackSelectEl) {
    var onSuccess = function () {
      setFeedbackEl(feedbackNode, okMsg, "ok");
    };
    var onFail = function () {
      if (fallbackSelectEl) {
        try {
          fallbackSelectEl.focus();
          fallbackSelectEl.select();
          if (typeof fallbackSelectEl.setSelectionRange === "function") {
            fallbackSelectEl.setSelectionRange(0, fallbackSelectEl.value.length);
          }
        } catch (_e) {
          // Ignore selection errors
        }
      }
      setFeedbackEl(feedbackNode, "자동 복사가 막혔어요. 선택된 원문을 Ctrl+C로 복사해 주세요.", "warn");
    };

    var tryExec = function () {
      var activeHooks = window.__CPT_TEST_HOOKS__;
      if (activeHooks && activeHooks.forceClipboardDeny) return false;
      try {
        if (!fallbackSelectEl) return false;
        fallbackSelectEl.focus();
        fallbackSelectEl.select();
        return typeof document.execCommand === "function" && document.execCommand("copy");
      } catch (_err) {
        return false;
      }
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(onSuccess, function () {
        if (tryExec()) onSuccess();
        else onFail();
      });
    } else if (tryExec()) {
      onSuccess();
    } else {
      onFail();
    }
  }

  function getActiveBgColorRgb() {
    if (state.customBgImage && state.customBgAvgRgb) return state.customBgAvgRgb;
    if (state.bgMode === "checker" || !AQ) return null;
    var preset = AP.PRESET_BACKGROUNDS && AP.PRESET_BACKGROUNDS[state.bgMode];
    return preset && preset.color ? AQ.parseHexColor(preset.color) : null;
  }

  function sampleCustomBgAvgRgb(img) {
    if (!AQ || !img) return null;
    try {
      var c = document.createElement("canvas");
      c.width = 32;
      c.height = 32;
      var ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, 32, 32);
      var data = ctx.getImageData(0, 0, 32, 32).data;
      return AQ.computeAverageRgb(data, 32, 32);
    } catch (_err) {
      return null;
    }
  }

  function clearNode(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function statusLabelKr(st) {
    if (st === "pass") return "적합";
    if (st === "warn") return "주의";
    if (st === "fail") return "보정 필요";
    if (st === "match") return "일치";
    if (st === "close") return "미세 차이";
    if (st === "mismatch") return "불일치";
    return "미확인";
  }

  function renderCheckList(ulEl, checks) {
    if (!ulEl) return;
    clearNode(ulEl);
    (checks || []).forEach(function (ch) {
      var li = document.createElement("li");
      li.className = "qa-check-item";

      var top = document.createElement("div");
      top.className = "qa-check-top";

      var title = document.createElement("span");
      title.className = "qa-check-title";
      title.textContent = ch.title;
      top.appendChild(title);

      var right = document.createElement("div");
      right.style.display = "inline-flex";
      right.style.alignItems = "center";
      right.style.gap = "6px";

      var metric = document.createElement("span");
      metric.className = "qa-check-metric";
      metric.textContent = ch.metric;
      right.appendChild(metric);

      var pill = document.createElement("span");
      pill.className = "qa-status-pill is-" + ch.status;
      pill.textContent = statusLabelKr(ch.status);
      right.appendChild(pill);

      top.appendChild(right);
      li.appendChild(top);

      var detail = document.createElement("p");
      detail.className = "qa-check-detail";
      detail.textContent = ch.detail;
      li.appendChild(detail);

      ulEl.appendChild(li);
    });
  }

  function stopAnimLoop() {
    if (animRafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(animRafId);
      animRafId = null;
    }
  }

  function drawSheetAnimFrame() {
    var canvas = el.qaAnimCanvas;
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var pw = canvas.width;
    var ph = canvas.height;
    ctx.clearRect(0, 0, pw, ph);

    // Checkerboard background
    var tile = 12;
    ctx.fillStyle = "#e4e8e6";
    ctx.fillRect(0, 0, pw, ph);
    ctx.fillStyle = "#cfd6d2";
    for (var y = 0; y < ph; y += tile) {
      for (var x = 0; x < pw; x += tile) {
        if (((x / tile) + (y / tile)) % 2 === 0) ctx.fillRect(x, y, tile, tile);
      }
    }

    var sheetSrc = state.lastResult && state.lastResult.bgRemovedCanvas ? state.lastResult.bgRemovedCanvas : state.sourceCanvas;
    var report = state.sheetReport;
    if (!sheetSrc || !report || report.cellW <= 0 || report.cellH <= 0) {
      if (el.qaAnimFrameLabel) el.qaAnimFrameLabel.textContent = "0 / 0";
      return;
    }

    var cols = report.cols;
    var idx = ((state.sheetFrameIndex % cols) + cols) % cols;
    var prevIdx = (idx - 1 + cols) % cols;
    var cw = report.cellW;
    var ch = report.cellH;
    var sy = report.rowIndex * ch;

    var pad = 16;
    var scale = Math.min((pw - pad * 2) / cw, (ph - pad * 2) / ch);
    var dw = Math.max(1, Math.round(cw * scale));
    var dh = Math.max(1, Math.round(ch * scale));
    var dx = Math.round((pw - dw) / 2);
    var dy = Math.round((ph - dh) / 2);

    ctx.imageSmoothingEnabled = dw > cw || dh > ch ? false : true;
    if (state.sheetOnionSkin && cols >= 2) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(sheetSrc, prevIdx * cw, sy, cw, ch, dx, dy, dw, dh);
      ctx.restore();
    }
    ctx.drawImage(sheetSrc, idx * cw, sy, cw, ch, dx, dy, dw, dh);

    if (state.sheetShowGuides) {
      ctx.save();
      // Center X vertical line
      ctx.strokeStyle = "rgba(22, 58, 53, 0.55)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pw / 2, 6);
      ctx.lineTo(pw / 2, ph - 6);
      ctx.stroke();

      // Foot baseline from frame 0 (or first non-empty frame)
      var refFoot = ch;
      for (var fi = 0; fi < report.frames.length; fi++) {
        if (!report.frames[fi].empty) {
          refFoot = report.frames[fi].footY;
          break;
        }
      }
      var footLineY = dy + (refFoot / ch) * dh;
      ctx.strokeStyle = "rgba(225, 29, 72, 0.7)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(8, footLineY);
      ctx.lineTo(pw - 8, footLineY);
      ctx.stroke();
      ctx.restore();
    }

    if (el.qaAnimFrameLabel) {
      el.qaAnimFrameLabel.textContent = (idx + 1) + " / " + cols;
    }
  }

  function startAnimLoopIfNeeded() {
    stopAnimLoop();
    var shouldPlay =
      state.activeTab === "processor" &&
      state.qaSubtab === "sheet" &&
      state.sheetPlaying &&
      Boolean(state.sourceCanvas) &&
      Boolean(state.sheetReport) &&
      typeof requestAnimationFrame === "function";

    if (!shouldPlay) return;
    animLastTick = performance.now();
    var tick = function (now) {
      if (state.activeTab !== "processor" || state.qaSubtab !== "sheet" || !state.sheetPlaying || !state.sourceCanvas) {
        animRafId = null;
        return;
      }
      var interval = 1000 / Math.max(1, state.sheetFps || 8);
      if (now - animLastTick >= interval) {
        animLastTick = now;
        var cols = state.sheetReport ? state.sheetReport.cols : state.sheetCols;
        state.sheetFrameIndex = (state.sheetFrameIndex + 1) % Math.max(1, cols);
        drawSheetAnimFrame();
      }
      animRafId = requestAnimationFrame(tick);
    };
    animRafId = requestAnimationFrame(tick);
  }

  function syncSheetRowSelect() {
    if (!el.qaRowSelect || !el.qaRowSelectWrap) return;
    el.qaRowSelectWrap.hidden = state.sheetRows <= 1;
    if (state.sheetRowIndex >= state.sheetRows) state.sheetRowIndex = 0;
    clearNode(el.qaRowSelect);
    for (var i = 0; i < state.sheetRows; i++) {
      var opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = (i + 1) + "행";
      if (i === state.sheetRowIndex) opt.selected = true;
      el.qaRowSelect.appendChild(opt);
    }
  }

  function updateQualitySubtabsUI() {
    var tabs = [
      [el.qaTabPixels, el.qaPanePixels, "pixels"],
      [el.qaTabCompare, el.qaPaneCompare, "compare"],
      [el.qaTabSheet, el.qaPaneSheet, "sheet"]
    ];
    tabs.forEach(function (entry) {
      var active = state.qaSubtab === entry[2];
      if (entry[0]) {
        entry[0].classList.toggle("is-active", active);
        entry[0].setAttribute("aria-selected", String(active));
      }
      if (entry[1]) entry[1].hidden = !active;
    });

    [
      [el.qaCols2, 2],
      [el.qaCols4, 4],
      [el.qaCols6, 6],
      [el.qaCols8, 8]
    ].forEach(function (p) { setToggleBtn(p[0], state.sheetCols === p[1]); });
    [
      [el.qaRows1, 1],
      [el.qaRows2, 2],
      [el.qaRows3, 3],
      [el.qaRows4, 4]
    ].forEach(function (p) { setToggleBtn(p[0], state.sheetRows === p[1]); });
    [
      [el.qaFps6, 6],
      [el.qaFps8, 8],
      [el.qaFps10, 10],
      [el.qaFps12, 12]
    ].forEach(function (p) { setToggleBtn(p[0], state.sheetFps === p[1]); });

    if (el.qaAnimToggle) {
      el.qaAnimToggle.textContent = state.sheetPlaying ? "일시정지" : "재생";
    }
    syncSheetRowSelect();
  }

  function updateQualityAndComparison() {
    if (!AQ) return;
    updateQualitySubtabsUI();

    var exportCanvas = getExportCanvas();
    var sheetSrc = state.lastResult && state.lastResult.bgRemovedCanvas ? state.lastResult.bgRemovedCanvas : state.sourceCanvas;

    if (!exportCanvas || !state.sourceCanvas) {
      state.qualityReport = null;
      state.aiParsed = null;
      state.aiComparison = null;
      state.sheetReport = null;
      if (el.qaOverallBadge) {
        el.qaOverallBadge.className = "qa-badge is-info";
        el.qaOverallBadge.textContent = "그림 대기 중";
      }
      if (el.qaEmpty) el.qaEmpty.hidden = false;
      if (el.qaMeasuredStrip) el.qaMeasuredStrip.hidden = true;
      if (el.qaCheckList) el.qaCheckList.hidden = true;
      if (el.qaSheetBadge) el.qaSheetBadge.hidden = true;
      if (el.qaCompareBadge) el.qaCompareBadge.hidden = true;
      if (el.qaCompareResult) el.qaCompareResult.hidden = true;
      stopAnimLoop();
      drawSheetAnimFrame();
      return;
    }

    // 1. Pixel quality gate on exact exported PNG canvas
    var ectx = exportCanvas.getContext("2d", { willReadFrequently: true });
    var exportData = ectx.getImageData(0, 0, exportCanvas.width, exportCanvas.height).data;
    var qReport = AQ.analyzeProcessedAsset(exportData, exportCanvas.width, exportCanvas.height, {
      preset: state.preset,
      align: state.align,
      trimEnabled: state.trimEnabled,
      bgMode: state.bgMode,
      bgColorRgb: getActiveBgColorRgb()
    });
    state.qualityReport = qReport;

    if (el.qaOverallBadge) {
      el.qaOverallBadge.className = "qa-badge is-" + qReport.overall.status;
      el.qaOverallBadge.textContent = qReport.overall.label;
    }
    if (el.qaEmpty) el.qaEmpty.hidden = true;
    if (el.qaMeasuredStrip) {
      el.qaMeasuredStrip.hidden = false;
      clearNode(el.qaMeasuredStrip);
      var m = qReport.measured;
      var pills = [
        "실측 크기: " + m.width + "×" + m.height + "px",
        m.bbox.empty ? "영역: 없음" : "영역: " + m.bbox.minX + "," + m.bbox.minY + " (" + m.bbox.w + "×" + m.bbox.h + ")",
        "발바닥 Y: " + m.footY + "px",
        "중심 X: " + m.centerX + "px"
      ];
      pills.forEach(function (t) {
        var sp = document.createElement("span");
        sp.className = "handoff-ctx-pill";
        sp.textContent = t;
        el.qaMeasuredStrip.appendChild(sp);
      });
    }
    if (el.qaCheckList) {
      el.qaCheckList.hidden = false;
      renderCheckList(el.qaCheckList, qReport.checks);
    }

    // 2. Sheet detection & analysis on bg-removed source canvas
    var hint = AQ.suggestSheetGrid(sheetSrc.width, sheetSrc.height);
    if (el.qaSheetBadge) {
      el.qaSheetBadge.hidden = !hint.likelySheet;
    }
    var sctx = sheetSrc.getContext("2d", { willReadFrequently: true });
    var sData = sctx.getImageData(0, 0, sheetSrc.width, sheetSrc.height).data;
    state.sheetReport = AQ.analyzeSpriteSheet(sData, sheetSrc.width, sheetSrc.height, {
      cols: state.sheetCols,
      rows: state.sheetRows,
      rowIndex: state.sheetRowIndex
    });
    if (el.qaSheetMetrics) {
      renderCheckList(el.qaSheetMetrics, state.sheetReport.checks);
    }

    // 3. Parse pasted AI metrics & compare against real pixels
    var parsedAi = AQ.parseAiMetricsText(state.aiRawText, exportCanvas.width, exportCanvas.height);
    state.aiParsed = parsedAi;

    if (el.qaAiApplyGridBtn) {
      el.qaAiApplyGridBtn.hidden = !(parsedAi.ok && parsedAi.metrics.cols && parsedAi.metrics.cols >= 2);
    }

    if (!state.aiRawText.trim()) {
      if (el.qaParseStatus) el.qaParseStatus.hidden = true;
      if (el.qaCompareResult) el.qaCompareResult.hidden = true;
      if (el.qaCompareBadge) el.qaCompareBadge.hidden = true;
      state.aiComparison = null;
    } else {
      if (el.qaParseStatus) {
        el.qaParseStatus.hidden = false;
        el.qaParseStatus.textContent = parsedAi.parseNote;
        el.qaParseStatus.className = "inline-notice " + (parsedAi.ok ? "is-ok" : "is-warn");
      }
      if (parsedAi.ok) {
        var cmp = AQ.compareAiMetricsWithAsset(
          parsedAi,
          qReport,
          exportData,
          exportCanvas.width,
          exportCanvas.height,
          state.sheetReport
        );
        state.aiComparison = cmp;
        if (el.qaCompareResult) el.qaCompareResult.hidden = false;
        if (el.qaCompareSummary) {
          el.qaCompareSummary.className = "qa-badge is-" + (cmp.summary.status === "match" ? "pass" : cmp.summary.status === "close" ? "warn" : cmp.summary.status === "mismatch" ? "fail" : "info");
          el.qaCompareSummary.textContent = cmp.summary.label;
        }
        if (el.qaCompareBadge) {
          el.qaCompareBadge.hidden = false;
          el.qaCompareBadge.textContent = cmp.summary.mismatchCount > 0
            ? "불일치 " + cmp.summary.mismatchCount
            : cmp.summary.closeCount > 0
              ? "차이 " + cmp.summary.closeCount
              : "일치";
        }
        if (el.qaDiffTbody) {
          clearNode(el.qaDiffTbody);
          cmp.items.forEach(function (it) {
            var tr = document.createElement("tr");

            var tdLabel = document.createElement("td");
            tdLabel.textContent = it.label;
            tr.appendChild(tdLabel);

            var tdAi = document.createElement("td");
            tdAi.textContent = it.aiText;
            tr.appendChild(tdAi);

            var tdReal = document.createElement("td");
            tdReal.textContent = it.measuredText;
            tr.appendChild(tdReal);

            var tdJudge = document.createElement("td");
            var pill = document.createElement("span");
            pill.className = "qa-status-pill is-" + it.status;
            pill.textContent = statusLabelKr(it.status);
            tdJudge.appendChild(pill);
            var delta = document.createElement("span");
            delta.className = "qa-diff-delta";
            delta.textContent = it.deltaText;
            tdJudge.appendChild(delta);
            tr.appendChild(tdJudge);

            el.qaDiffTbody.appendChild(tr);
          });
        }

        // Human verdict & discrepancy fix prompt
        setToggleBtn(el.qaHumanPass, state.humanVerdict === "pass");
        setToggleBtn(el.qaHumanMismatch, state.humanVerdict === "mismatch");
        var showFix = cmp.summary.mismatchCount > 0 || cmp.summary.closeCount > 0 || state.humanVerdict === "mismatch";
        if (el.qaFixBox) el.qaFixBox.hidden = !showFix;
        if (showFix && el.qaFixOutput) {
          el.qaFixOutput.value = AQ.buildDiscrepancyFixPrompt(
            cmp,
            state.humanVerdict,
            state.humanNote,
            AP.buildOutputFilename(state)
          );
        }
      } else {
        state.aiComparison = null;
        if (el.qaCompareResult) el.qaCompareResult.hidden = true;
        if (el.qaCompareBadge) el.qaCompareBadge.hidden = true;
      }
    }

    drawSheetAnimFrame();
    startAnimLoopIfNeeded();
  }

  function setHandoffCopyFeedback(text, kind) {
    if (!el.handoffCopyFeedback) return;
    el.handoffCopyFeedback.textContent = text || "";
    el.handoffCopyFeedback.className = "copy-feedback" + (kind ? " is-" + kind : "");
  }

  function readProjectContext() {
    if (!CPT.app || typeof CPT.app.getState !== "function") return {};
    var snap = CPT.app.getState();
    return snap && snap.projectContext ? snap.projectContext : {};
  }

  function buildProcessorInfoForHandoff() {
    return {
      hasSource: Boolean(state.sourceCanvas),
      filename: AP.buildOutputFilename(state),
      outputWidth: state.lastResult ? state.lastResult.width : 0,
      outputHeight: state.lastResult ? state.lastResult.height : 0,
      preset: state.preset,
      spriteSize: state.spriteSize,
      align: state.align,
      pixelateEnabled: state.pixelateEnabled,
      pixelHeight: state.pixelHeight,
      savePixelated: state.savePixelated
    };
  }

  function setToggleBtn(btn, active) {
    if (!btn) return;
    btn.classList.toggle("is-active", Boolean(active));
    btn.setAttribute("aria-pressed", String(Boolean(active)));
  }

  function toggleMulti(list, id) {
    var idx = list.indexOf(id);
    if (idx !== -1) {
      if (list.length <= 1) return list.slice();
      return list.slice(0, idx).concat(list.slice(idx + 1));
    }
    return list.concat([id]);
  }

  function renderHandoff() {
    if (!AH || !state.handoff || !el.handoffOutput) return;
    var ho = state.handoff;

    setToggleBtn(el.handoffMode2dSprite, ho.mode === "sprite_2d");
    setToggleBtn(el.handoffMode2dDir, ho.mode === "multidir_2d");
    setToggleBtn(el.handoffMode3dChar, ho.mode === "char_3d");
    setToggleBtn(el.handoffModeEquip, ho.mode === "equip_universal");

    if (el.handoffOpts2dSprite) el.handoffOpts2dSprite.hidden = ho.mode !== "sprite_2d";
    if (el.handoffOpts2dDir) el.handoffOpts2dDir.hidden = ho.mode !== "multidir_2d";
    if (el.handoffOpts3dChar) el.handoffOpts3dChar.hidden = ho.mode !== "char_3d";
    if (el.handoffOptsEquip) el.handoffOptsEquip.hidden = ho.mode !== "equip_universal";

    // Mode 1: 2D sprite sheet
    setToggleBtn(el.ho2dEngThreejs, ho.engine2d === "threejs");
    setToggleBtn(el.ho2dEngGodot4, ho.engine2d === "godot4");
    setToggleBtn(el.ho2dEngPhaser, ho.engine2d === "phaser");
    setToggleBtn(el.ho2dEngCanvas, ho.engine2d === "canvas");
    setToggleBtn(el.ho2dActIdle, ho.actions2d.indexOf("idle") !== -1);
    setToggleBtn(el.ho2dActWalk, ho.actions2d.indexOf("walk") !== -1);
    setToggleBtn(el.ho2dActRun, ho.actions2d.indexOf("run") !== -1);
    setToggleBtn(el.ho2dActAction, ho.actions2d.indexOf("action") !== -1);
    setToggleBtn(el.ho2dActHit, ho.actions2d.indexOf("hit") !== -1);
    setToggleBtn(el.ho2dFr4, ho.frames2d === 4);
    setToggleBtn(el.ho2dFr6, ho.frames2d === 6);
    setToggleBtn(el.ho2dFr8, ho.frames2d === 8);

    // Mode 2: 2D multi-direction sheet
    setToggleBtn(el.hoDir2, ho.dirSet2d === "dir2");
    setToggleBtn(el.hoDir3, ho.dirSet2d === "dir3");
    setToggleBtn(el.hoDir4, ho.dirSet2d === "dir4");
    setToggleBtn(el.hoDirEngThreejs, ho.engineDir2d === "threejs");
    setToggleBtn(el.hoDirEngGodot4, ho.engineDir2d === "godot4");
    setToggleBtn(el.hoDirEngPhaser, ho.engineDir2d === "phaser");
    setToggleBtn(el.hoDirEngCanvas, ho.engineDir2d === "canvas");

    // Mode 3: 3D character assetization
    setToggleBtn(el.ho3dBuildCode, ho.buildMode3d === "code_mesh");
    setToggleBtn(el.ho3dBuildGlb, ho.buildMode3d === "glb_ready");
    setToggleBtn(el.ho3dEngThreejs, ho.engine3d === "threejs");
    setToggleBtn(el.ho3dEngGodot4, ho.engine3d === "godot4");
    setToggleBtn(el.ho3dEngUnity, ho.engine3d === "unity");
    setToggleBtn(el.ho3dStylePixel, ho.style3d === "pixel_3d");
    setToggleBtn(el.ho3dStyleToon, ho.style3d === "toon");
    setToggleBtn(el.ho3dStylePbr, ho.style3d === "pbr");
    setToggleBtn(el.ho3dMotIdle, ho.motions3d.indexOf("idle") !== -1);
    setToggleBtn(el.ho3dMotWalk, ho.motions3d.indexOf("walk") !== -1);
    setToggleBtn(el.ho3dMotRun, ho.motions3d.indexOf("run") !== -1);
    setToggleBtn(el.ho3dMotAction, ho.motions3d.indexOf("action") !== -1);

    // Mode 4: universal equipment
    setToggleBtn(el.hoEqMethod2d, ho.equipMethod === "2d_overlay");
    setToggleBtn(el.hoEqMethod3d, ho.equipMethod === "3d_socket");
    setToggleBtn(el.hoEqSlotHead, ho.equipSlot === "head");
    setToggleBtn(el.hoEqSlotRarm, ho.equipSlot === "rarm");
    setToggleBtn(el.hoEqSlotLarm, ho.equipSlot === "larm");
    setToggleBtn(el.hoEqSlotCore, ho.equipSlot === "core");
    setToggleBtn(el.hoEqSlotLegs, ho.equipSlot === "legs");
    setToggleBtn(el.hoEqSlotShell, ho.equipSlot === "shell");
    setToggleBtn(el.hoEqEngThreejs, ho.engineEquip === "threejs");
    setToggleBtn(el.hoEqEngGodot4, ho.engineEquip === "godot4");
    setToggleBtn(el.hoEqEngUnity, ho.engineEquip === "unity");
    setToggleBtn(el.hoEqEngPhaser, ho.engineEquip === "phaser");

    var result = AH.buildHandoffPrompt(ho, buildProcessorInfoForHandoff(), readProjectContext());
    state.lastHandoffResult = result;

    if (el.handoffHeadNote) {
      el.handoffHeadNote.hidden = !result.isHeadSlot;
    }
    if (el.handoffSummary) {
      el.handoffSummary.textContent = result.summary;
    }
    if (el.handoffContextStrip) {
      while (el.handoffContextStrip.firstChild) {
        el.handoffContextStrip.removeChild(el.handoffContextStrip.firstChild);
      }
      result.contextBadges.forEach(function (label) {
        var span = document.createElement("span");
        span.className = "handoff-ctx-pill";
        span.textContent = label;
        el.handoffContextStrip.appendChild(span);
      });
    }
    el.handoffOutput.value = result.promptText;
  }

  function tryExecCommandCopyHandoff(text) {
    var activeHooks = window.__CPT_TEST_HOOKS__;
    if (activeHooks && activeHooks.forceClipboardDeny) {
      return false;
    }
    try {
      el.handoffOutput.value = text;
      el.handoffOutput.focus();
      el.handoffOutput.select();
      return typeof document.execCommand === "function" && document.execCommand("copy");
    } catch (_err) {
      return false;
    }
  }

  function copyHandoffPrompt() {
    if (!el.handoffOutput || !el.handoffOutput.value) return;
    var text = el.handoffOutput.value;
    var onSuccess = function () {
      setHandoffCopyFeedback("지시문을 복사했어요.", "ok");
    };
    var onFail = function () {
      try {
        el.handoffOutput.focus();
        el.handoffOutput.select();
        if (typeof el.handoffOutput.setSelectionRange === "function") {
          el.handoffOutput.setSelectionRange(0, el.handoffOutput.value.length);
        }
      } catch (_e) {
        // Ignore selection error
      }
      setHandoffCopyFeedback("자동 복사가 막혔어요. 선택된 원문을 Ctrl+C로 복사해 주세요.", "warn");
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(onSuccess, function () {
        if (tryExecCommandCopyHandoff(text)) onSuccess();
        else onFail();
      });
    } else if (tryExecCommandCopyHandoff(text)) {
      onSuccess();
    } else {
      onFail();
    }
  }

  function rgbCss(c) {
    return "rgb(" + c.r + ", " + c.g + ", " + c.b + ")";
  }

  function pickActivePromptAsset() {
    if (!CPT.app || typeof CPT.app.getState !== "function") return null;
    var snap = CPT.app.getState();
    if (!snap || !snap.assetOrder || snap.assetOrder.length === 0) return null;
    var id =
      snap.approvedAssetId ||
      snap.defectTargetAssetId ||
      snap.originalAssetId ||
      snap.candidateAssetIds[snap.candidateAssetIds.length - 1] ||
      snap.assetOrder[snap.assetOrder.length - 1];
    return id && snap.assets[id] ? snap.assets[id] : null;
  }

  function syncPullPromptButton() {
    var hasAsset = Boolean(pickActivePromptAsset());
    if (el.pullPromptBtn) {
      el.pullPromptBtn.hidden = !hasAsset;
    }
  }

  function switchTab(nextTab) {
    var isProc = nextTab === "processor";
    state.activeTab = isProc ? "processor" : "prompt";

    el.tabPrompt.classList.toggle("is-active", !isProc);
    el.tabPrompt.setAttribute("aria-selected", String(!isProc));
    el.tabProcessor.classList.toggle("is-active", isProc);
    el.tabProcessor.setAttribute("aria-selected", String(isProc));

    el.panelPrompt.hidden = isProc;
    el.panelProcessor.hidden = !isProc;

    syncPullPromptButton();
    if (!isProc) {
      stopAnimLoop();
    } else {
      renderAll();
    }
  }

  function updateControlUI() {
    var activeColor = state.customTargetColor || state.detectedColor;
    if (el.colorSwatch) {
      el.colorSwatch.style.backgroundColor = rgbCss(activeColor);
    }
    if (el.colorLabel) {
      var modeTag = state.customTargetColor ? "직접 선택" : activeColor.allTransparent ? "이미 투명" : "4모서리 자동";
      el.colorLabel.textContent = modeTag + " · RGB(" + activeColor.r + ", " + activeColor.g + ", " + activeColor.b + ")";
    }
    if (el.toleranceVal) el.toleranceVal.textContent = String(state.tolerance);
    if (el.scaleVal) el.scaleVal.textContent = state.scalePercent + "%";
    if (el.eyedropperBtn) {
      el.eyedropperBtn.classList.toggle("is-active", state.eyedropperMode);
      el.eyedropperBtn.setAttribute("aria-pressed", String(state.eyedropperMode));
      el.eyedropperBtn.textContent = state.eyedropperMode ? "찍기 취소" : "배경색 직접 찍기";
    }
    if (el.eyedropperHint) {
      el.eyedropperHint.hidden = !state.eyedropperMode || !state.sourceCanvas;
    }
    if (el.previewCanvas) {
      el.previewCanvas.classList.toggle("is-eyedropper", state.eyedropperMode && Boolean(state.sourceCanvas));
    }

    // Preset buttons
    [
      [el.presetSquare, "square_1024"],
      [el.presetSprite, "sprite_2d"],
      [el.presetOriginal, "original"]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      var active = state.preset === pair[1];
      pair[0].classList.toggle("is-active", active);
      pair[0].setAttribute("aria-pressed", String(active));
    });
    if (el.spriteOpts) el.spriteOpts.hidden = state.preset !== "sprite_2d";

    [
      [el.size64, 64],
      [el.size128, 128],
      [el.size256, 256],
      [el.size512, 512]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      var active = state.spriteSize === pair[1];
      pair[0].classList.toggle("is-active", active);
      pair[0].setAttribute("aria-pressed", String(active));
    });

    [
      [el.alignBottom, "bottom-center"],
      [el.alignCenter, "center"]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      var active = state.align === pair[1];
      pair[0].classList.toggle("is-active", active);
      pair[0].setAttribute("aria-pressed", String(active));
    });

    if (el.pixelOpts) el.pixelOpts.hidden = !state.pixelateEnabled;
    [
      [el.px48, 48],
      [el.px64, 64],
      [el.px96, 96],
      [el.px128, 128]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      var active = state.pixelHeight === pair[1];
      pair[0].classList.toggle("is-active", active);
      pair[0].setAttribute("aria-pressed", String(active));
    });

    // Test background buttons
    [
      [el.bgChecker, "checker"],
      [el.bgDark, "dark"],
      [el.bgConcrete, "concrete"],
      [el.bgDay, "day"]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      var active = !state.customBgImage && state.bgMode === pair[1];
      pair[0].classList.toggle("is-active", active);
      pair[0].setAttribute("aria-pressed", String(active));
    });
    if (el.customBgBtn) {
      el.customBgBtn.classList.toggle("is-active", Boolean(state.customBgImage));
    }
    if (el.clearBgBtn) {
      el.clearBgBtn.hidden = !state.customBgImage;
    }

    var filename = AP.buildOutputFilename(state);
    if (el.downloadName) {
      el.downloadName.textContent = filename;
    }
    if (el.downloadBtn) {
      el.downloadBtn.disabled = !state.sourceCanvas;
    }
    renderHandoff();
  }

  function renderAll() {
    updateControlUI();

    if (!state.sourceCanvas) {
      state.lastResult = null;
      if (el.emptyStage) el.emptyStage.hidden = false;
      el.previewCanvas.hidden = true;
      if (el.outputMeta) el.outputMeta.textContent = "그림 대기 중";
      return;
    }

    if (el.emptyStage) el.emptyStage.hidden = true;
    el.previewCanvas.hidden = false;

    if (state.eyedropperMode) {
      state.lastPreviewRect = AP.renderPreviewStage(el.previewCanvas, state.sourceCanvas, {
        eyedropperMode: true,
        scalePercent: 100
      });
      if (el.outputMeta) {
        el.outputMeta.textContent = "배경색 선택 모드 · 원본 " + state.sourceWidth + "×" + state.sourceHeight + "px";
      }
      return;
    }

    var processed = AP.buildProcessedAssetCanvas(state.sourceCanvas, {
      bgRemoveEnabled: state.bgRemoveEnabled,
      customTargetColor: state.customTargetColor,
      tolerance: state.tolerance,
      cleanEdge: state.cleanEdge,
      trimEnabled: state.trimEnabled,
      preset: state.preset,
      spriteSize: state.spriteSize,
      align: state.align,
      pixelateEnabled: state.pixelateEnabled,
      pixelHeight: state.pixelHeight
    });

    state.lastResult = processed;
    state.detectedColor = processed.sampledCornerColor;
    updateControlUI();

    var previewAsset = state.pixelateEnabled && processed.pixelatedCanvas
      ? processed.pixelatedCanvas
      : processed.cleanCanvas;

    updateQualityAndComparison();

    var showOverlay =
      state.qaOverlayEnabled &&
      ((state.aiParsed && state.aiParsed.ok) || state.qaSubtab === "compare") &&
      state.qualityReport &&
      state.qualityReport.measured;

    var overlayData = showOverlay
      ? {
          showMeasured: true,
          measuredBbox: state.qualityReport.measured.bbox,
          measuredFootY: state.qualityReport.measured.footY,
          measuredCenterX: state.qualityReport.measured.centerX,
          aiMetrics: state.aiParsed && state.aiParsed.ok ? state.aiParsed.metrics : null,
          assetW: previewAsset.width,
          assetH: previewAsset.height
        }
      : null;

    state.lastPreviewRect = AP.renderPreviewStage(el.previewCanvas, previewAsset, {
      bgMode: state.bgMode,
      customBgImage: state.customBgImage,
      scalePercent: state.scalePercent,
      pixelated: state.pixelateEnabled,
      showBounds: state.bgMode === "checker" && !state.customBgImage && !overlayData,
      overlayData: overlayData
    });

    if (el.outputMeta) {
      var modeLabel = state.pixelateEnabled ? " · 픽셀화 " + state.pixelHeight + "px" : "";
      var zoomLabel =
        state.lastPreviewRect &&
        state.lastPreviewRect.crispNearest &&
        state.lastPreviewRect.zoomRatio > 1.05 &&
        !state.pixelateEnabled
          ? " · 미리보기 " + (Math.round(state.lastPreviewRect.zoomRatio * 10) / 10) + "배 선명 확대"
          : "";
      el.outputMeta.textContent = processed.width + "×" + processed.height + "px 투명 PNG" + modeLabel + zoomLabel;
    }
  }

  function loadImageElementToCanvas(img, displayName) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    if (!w || !h) {
      setStatus("이미지 크기를 확인할 수 없어요.", "error");
      return;
    }
    var src = document.createElement("canvas");
    src.width = w;
    src.height = h;
    var ctx = src.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    state.sourceCanvas = src;
    state.sourceName = displayName || "image.png";
    state.sourceWidth = w;
    state.sourceHeight = h;
    state.customTargetColor = null;
    state.eyedropperMode = false;
    setDownloadFeedback("", "");
    setStatus("원본 " + w + "×" + h + "px 그림을 불러왔어요. 원본 파일은 바꾸지 않아요.", "ok");
    renderAll();
  }

  function loadFromDataUrl(dataUrl, displayName) {
    if (!dataUrl) return Promise.reject(new Error("이미지 데이터가 없어요."));
    var mySeq = ++loadSeq;
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        if (mySeq !== loadSeq) return resolve(false);
        loadImageElementToCanvas(img, displayName);
        resolve(true);
      };
      img.onerror = function () {
        if (mySeq !== loadSeq) return resolve(false);
        setStatus("이미지를 열 수 없어요. 파일이 손상되었는지 확인해 주세요.", "error");
        reject(new Error("이미지 로드 실패"));
      };
      img.src = dataUrl;
    });
  }

  function loadFile(file) {
    if (!file) return;
    if (!CPT.imageInspector.isSupportedImageFile(file)) {
      setStatus("PNG, JPEG, WebP 이미지 파일만 넣을 수 있어요.", "error");
      return;
    }
    var mySeq = ++loadSeq;
    setStatus("그림을 불러오는 중이에요...", "");
    CPT.imageInspector.inspectImageFile(file, {}).then(
      function (meta) {
        if (mySeq !== loadSeq) return;
        loadFromDataUrl(meta.previewUrl, meta.displayName);
      },
      function (err) {
        if (mySeq !== loadSeq) return;
        setStatus(err && err.message ? err.message : "그림 파일을 읽을 수 없어요.", "error");
      }
    );
  }

  function loadCustomBackgroundFile(file) {
    if (!file) return;
    if (!CPT.imageInspector.isSupportedImageFile(file)) {
      setStatus("배경 이미지는 PNG, JPEG, WebP 파일만 올릴 수 있어요.", "error");
      return;
    }
    CPT.imageInspector.inspectImageFile(file, {}).then(
      function (meta) {
        var img = new Image();
        img.onload = function () {
          state.customBgImage = img;
          state.customBgAvgRgb = sampleCustomBgAvgRgb(img);
          state.bgMode = "custom";
          setStatus("게임 배경 미리보기를 적용했어요. 다운로드 PNG에는 포함되지 않아요.", "ok");
          renderAll();
        };
        img.onerror = function () {
          setStatus("게임 배경 이미지를 열 수 없어요.", "error");
        };
        img.src = meta.previewUrl;
      },
      function () {
        setStatus("게임 배경 이미지를 읽을 수 없어요.", "error");
      }
    );
  }

  function getExportCanvas() {
    if (!state.lastResult) return null;
    if (state.pixelateEnabled && state.savePixelated && state.lastResult.pixelatedCanvas) {
      return state.lastResult.pixelatedCanvas;
    }
    return state.lastResult.cleanCanvas;
  }

  function exportPngBlob() {
    var target = getExportCanvas();
    if (!target) return Promise.reject(new Error("저장할 이미지가 없습니다."));
    return AP.canvasToPngBlob(target);
  }

  function downloadPng() {
    var target = getExportCanvas();
    if (!target) return;
    var filename = AP.buildOutputFilename(state);
    exportPngBlob().then(
      function (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        setDownloadFeedback(filename + " 저장을 시작했어요.", "ok");
      },
      function () {
        setDownloadFeedback("PNG 저장 중 오류가 발생했어요.", "error");
      }
    );
  }

  function bindCanvasEyedropper() {
    el.previewCanvas.addEventListener("click", function (ev) {
      if (!state.eyedropperMode || !state.sourceCanvas) return;
      var rect = el.previewCanvas.getBoundingClientRect();
      var scaleX = el.previewCanvas.width / rect.width;
      var scaleY = el.previewCanvas.height / rect.height;
      var cx = (ev.clientX - rect.left) * scaleX;
      var cy = (ev.clientY - rect.top) * scaleY;

      var pr = state.lastPreviewRect;
      if (!pr || pr.drawW <= 0 || pr.drawH <= 0) return;
      if (cx < pr.dx || cy < pr.dy || cx >= pr.dx + pr.drawW || cy >= pr.dy + pr.drawH) {
        return;
      }

      var sx = Math.min(state.sourceWidth - 1, Math.max(0, Math.floor(((cx - pr.dx) / pr.drawW) * state.sourceWidth)));
      var sy = Math.min(state.sourceHeight - 1, Math.max(0, Math.floor(((cy - pr.dy) / pr.drawH) * state.sourceHeight)));
      var sctx = state.sourceCanvas.getContext("2d", { willReadFrequently: true });
      var px = sctx.getImageData(sx, sy, 1, 1).data;
      state.customTargetColor = { r: px[0], g: px[1], b: px[2], allTransparent: false };
      state.eyedropperMode = false;
      setStatus("선택한 색 RGB(" + px[0] + ", " + px[1] + ", " + px[2] + ")를 배경 기준색으로 설정했어요.", "ok");
      renderAll();
    });
  }

  function bindEvents() {
    el.tabPrompt.addEventListener("click", function () { switchTab("prompt"); });
    el.tabProcessor.addEventListener("click", function () { switchTab("processor"); });

    if (el.sendToProcBtn) {
      el.sendToProcBtn.addEventListener("click", function () {
        var active = pickActivePromptAsset();
        if (!active) return;
        loadFromDataUrl(active.previewUrl, active.displayName).then(function () {
          switchTab("processor");
        });
      });
    }

    if (el.pullPromptBtn) {
      el.pullPromptBtn.addEventListener("click", function () {
        var active = pickActivePromptAsset();
        if (!active) {
          setStatus("프롬프트 만들기 탭에 먼저 그림을 올려 주세요.", "warn");
          return;
        }
        loadFromDataUrl(active.previewUrl, active.displayName);
      });
    }

    // Processor file input & drag/drop
    el.dropZone.addEventListener("click", function () {
      el.fileInput.value = "";
      el.fileInput.click();
    });
    el.dropZone.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        el.fileInput.value = "";
        el.fileInput.click();
      }
    });
    el.fileInput.addEventListener("change", function () {
      if (el.fileInput.files && el.fileInput.files[0]) loadFile(el.fileInput.files[0]);
    });
    ["dragenter", "dragover"].forEach(function (name) {
      el.dropZone.addEventListener(name, function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        el.dropZone.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach(function (name) {
      el.dropZone.addEventListener(name, function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        el.dropZone.classList.remove("is-dragover");
      });
    });
    el.dropZone.addEventListener("drop", function (ev) {
      if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]) {
        loadFile(ev.dataTransfer.files[0]);
      }
    });

    // Background removal controls
    el.bgRemove.addEventListener("change", function () {
      state.bgRemoveEnabled = el.bgRemove.checked;
      setDownloadFeedback("", "");
      renderAll();
    });
    el.tolerance.addEventListener("input", function () {
      state.tolerance = Number(el.tolerance.value) || 0;
      setDownloadFeedback("", "");
      renderAll();
    });
    el.cleanEdge.addEventListener("change", function () {
      state.cleanEdge = el.cleanEdge.checked;
      setDownloadFeedback("", "");
      renderAll();
    });
    el.eyedropperBtn.addEventListener("click", function () {
      if (!state.sourceCanvas) {
        setStatus("먼저 가공할 그림을 넣어 주세요.", "warn");
        return;
      }
      state.eyedropperMode = !state.eyedropperMode;
      renderAll();
    });
    el.autoColorBtn.addEventListener("click", function () {
      state.customTargetColor = null;
      state.eyedropperMode = false;
      setDownloadFeedback("", "");
      renderAll();
    });

    // Trim & preset controls
    el.trim.addEventListener("change", function () {
      state.trimEnabled = el.trim.checked;
      setDownloadFeedback("", "");
      renderAll();
    });
    [
      [el.presetSquare, "square_1024"],
      [el.presetSprite, "sprite_2d"],
      [el.presetOriginal, "original"]
    ].forEach(function (pair) {
      pair[0].addEventListener("click", function () {
        state.preset = pair[1];
        setDownloadFeedback("", "");
        renderAll();
      });
    });
    [
      [el.size64, 64],
      [el.size128, 128],
      [el.size256, 256],
      [el.size512, 512]
    ].forEach(function (pair) {
      pair[0].addEventListener("click", function () {
        state.spriteSize = pair[1];
        setDownloadFeedback("", "");
        renderAll();
      });
    });
    [
      [el.alignBottom, "bottom-center"],
      [el.alignCenter, "center"]
    ].forEach(function (pair) {
      pair[0].addEventListener("click", function () {
        state.align = pair[1];
        setDownloadFeedback("", "");
        renderAll();
      });
    });

    // Pixelation controls
    el.pixelate.addEventListener("change", function () {
      state.pixelateEnabled = el.pixelate.checked;
      setDownloadFeedback("", "");
      renderAll();
    });
    [
      [el.px48, 48],
      [el.px64, 64],
      [el.px96, 96],
      [el.px128, 128]
    ].forEach(function (pair) {
      pair[0].addEventListener("click", function () {
        state.pixelHeight = pair[1];
        setDownloadFeedback("", "");
        renderAll();
      });
    });
    el.savePixelated.addEventListener("change", function () {
      state.savePixelated = el.savePixelated.checked;
      setDownloadFeedback("", "");
      updateControlUI();
    });

    // Preview test background controls
    [
      [el.bgChecker, "checker"],
      [el.bgDark, "dark"],
      [el.bgConcrete, "concrete"],
      [el.bgDay, "day"]
    ].forEach(function (pair) {
      pair[0].addEventListener("click", function () {
        state.customBgImage = null;
        state.customBgAvgRgb = null;
        state.bgMode = pair[1];
        renderAll();
      });
    });
    el.customBgBtn.addEventListener("click", function () {
      el.customBgInput.value = "";
      el.customBgInput.click();
    });
    el.customBgInput.addEventListener("change", function () {
      if (el.customBgInput.files && el.customBgInput.files[0]) {
        loadCustomBackgroundFile(el.customBgInput.files[0]);
      }
    });
    el.clearBgBtn.addEventListener("click", function () {
      state.customBgImage = null;
      state.customBgAvgRgb = null;
      state.bgMode = "checker";
      renderAll();
    });
    el.previewScale.addEventListener("input", function () {
      state.scalePercent = Number(el.previewScale.value) || 100;
      renderAll();
    });

    el.downloadBtn.addEventListener("click", downloadPng);
    bindCanvasEyedropper();
    bindQualityEvents();
    bindHandoffEvents();
  }

  function bindQualityEvents() {
    if (!AQ) return;

    function switchQaTab(next) {
      state.qaSubtab = next;
      updateQualitySubtabsUI();
      renderAll();
    }

    if (el.qaTabPixels) el.qaTabPixels.addEventListener("click", function () { switchQaTab("pixels"); });
    if (el.qaTabCompare) el.qaTabCompare.addEventListener("click", function () { switchQaTab("compare"); });
    if (el.qaTabSheet) el.qaTabSheet.addEventListener("click", function () { switchQaTab("sheet"); });

    if (el.qaOverlayToggle) {
      el.qaOverlayToggle.addEventListener("change", function () {
        state.qaOverlayEnabled = Boolean(el.qaOverlayToggle.checked);
        renderAll();
      });
    }

    if (el.qaAiReqCopyBtn) {
      el.qaAiReqCopyBtn.addEventListener("click", function () {
        copyTextWithFallback(AQ.AI_METRICS_REQUEST_PROMPT, el.qaAiHelperFb, "수치 요청 양식을 복사했어요.", el.qaAiInput);
      });
    }
    if (el.qaAiSampleBtn) {
      el.qaAiSampleBtn.addEventListener("click", function () {
        var sample = AQ.buildSampleAiMetricsJson(
          state.qualityReport ? state.qualityReport.measured : null,
          { cols: state.sheetCols }
        );
        state.aiRawText = sample;
        if (el.qaAiInput) el.qaAiInput.value = sample;
        setFeedbackEl(el.qaAiHelperFb, "실측 기준 예시 수치를 넣었어요. AI 값으로 바꿔 대조해 보세요.", "ok");
        renderAll();
      });
    }
    if (el.qaAiClearBtn) {
      el.qaAiClearBtn.addEventListener("click", function () {
        state.aiRawText = "";
        state.humanVerdict = null;
        state.humanNote = "";
        if (el.qaAiInput) el.qaAiInput.value = "";
        if (el.qaHumanNote) el.qaHumanNote.value = "";
        setFeedbackEl(el.qaAiHelperFb, "", "");
        setFeedbackEl(el.qaFixFb, "", "");
        renderAll();
      });
    }
    if (el.qaAiApplyGridBtn) {
      el.qaAiApplyGridBtn.addEventListener("click", function () {
        if (state.aiParsed && state.aiParsed.ok && state.aiParsed.metrics.cols) {
          state.sheetCols = Math.max(2, Math.min(16, state.aiParsed.metrics.cols));
          if (state.aiParsed.metrics.rows) state.sheetRows = Math.max(1, Math.min(8, state.aiParsed.metrics.rows));
          if (state.aiParsed.metrics.fps) state.sheetFps = Math.max(1, Math.min(24, state.aiParsed.metrics.fps));
          state.sheetFrameIndex = 0;
          state.qaSubtab = "sheet";
          renderAll();
        }
      });
    }
    if (el.qaAiInput) {
      el.qaAiInput.addEventListener("input", function () {
        state.aiRawText = el.qaAiInput.value;
        setFeedbackEl(el.qaAiHelperFb, "", "");
        setFeedbackEl(el.qaFixFb, "", "");
        renderAll();
      });
    }
    if (el.qaHumanPass) {
      el.qaHumanPass.addEventListener("click", function () {
        state.humanVerdict = state.humanVerdict === "pass" ? null : "pass";
        renderAll();
      });
    }
    if (el.qaHumanMismatch) {
      el.qaHumanMismatch.addEventListener("click", function () {
        state.humanVerdict = state.humanVerdict === "mismatch" ? null : "mismatch";
        renderAll();
      });
    }
    if (el.qaHumanNote) {
      el.qaHumanNote.addEventListener("input", function () {
        state.humanNote = el.qaHumanNote.value;
        updateQualityAndComparison();
      });
    }
    if (el.qaCopyFixBtn) {
      el.qaCopyFixBtn.addEventListener("click", function () {
        if (!el.qaFixOutput || !el.qaFixOutput.value) return;
        copyTextWithFallback(el.qaFixOutput.value, el.qaFixFb, "수정 지시문을 복사했어요.", el.qaFixOutput);
      });
    }

    // Sheet loop controls
    [
      [el.qaCols2, 2],
      [el.qaCols4, 4],
      [el.qaCols6, 6],
      [el.qaCols8, 8]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener("click", function () {
        state.sheetCols = pair[1];
        state.sheetFrameIndex = 0;
        updateQualityAndComparison();
      });
    });
    if (el.qaColsAuto) {
      el.qaColsAuto.addEventListener("click", function () {
        var sheetSrc = state.lastResult && state.lastResult.bgRemovedCanvas ? state.lastResult.bgRemovedCanvas : state.sourceCanvas;
        if (!sheetSrc) return;
        var est = AQ.suggestSheetGrid(sheetSrc.width, sheetSrc.height);
        state.sheetCols = est.cols;
        state.sheetRows = est.rows;
        state.sheetRowIndex = 0;
        state.sheetFrameIndex = 0;
        updateQualityAndComparison();
      });
    }
    [
      [el.qaRows1, 1],
      [el.qaRows2, 2],
      [el.qaRows3, 3],
      [el.qaRows4, 4]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener("click", function () {
        state.sheetRows = pair[1];
        state.sheetRowIndex = 0;
        updateQualityAndComparison();
      });
    });
    if (el.qaRowSelect) {
      el.qaRowSelect.addEventListener("change", function () {
        state.sheetRowIndex = Number(el.qaRowSelect.value) || 0;
        state.sheetFrameIndex = 0;
        updateQualityAndComparison();
      });
    }
    [
      [el.qaFps6, 6],
      [el.qaFps8, 8],
      [el.qaFps10, 10],
      [el.qaFps12, 12]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener("click", function () {
        state.sheetFps = pair[1];
        updateQualitySubtabsUI();
        startAnimLoopIfNeeded();
      });
    });
    if (el.qaAnimToggle) {
      el.qaAnimToggle.addEventListener("click", function () {
        state.sheetPlaying = !state.sheetPlaying;
        updateQualitySubtabsUI();
        startAnimLoopIfNeeded();
      });
    }
    if (el.qaAnimPrev) {
      el.qaAnimPrev.addEventListener("click", function () {
        state.sheetPlaying = false;
        var cols = state.sheetReport ? state.sheetReport.cols : state.sheetCols;
        state.sheetFrameIndex = (state.sheetFrameIndex - 1 + Math.max(1, cols)) % Math.max(1, cols);
        updateQualitySubtabsUI();
        stopAnimLoop();
        drawSheetAnimFrame();
      });
    }
    if (el.qaAnimNext) {
      el.qaAnimNext.addEventListener("click", function () {
        state.sheetPlaying = false;
        var cols = state.sheetReport ? state.sheetReport.cols : state.sheetCols;
        state.sheetFrameIndex = (state.sheetFrameIndex + 1) % Math.max(1, cols);
        updateQualitySubtabsUI();
        stopAnimLoop();
        drawSheetAnimFrame();
      });
    }
    if (el.qaAnimGuides) {
      el.qaAnimGuides.addEventListener("change", function () {
        state.sheetShowGuides = Boolean(el.qaAnimGuides.checked);
        drawSheetAnimFrame();
      });
    }
    if (el.qaAnimOnion) {
      el.qaAnimOnion.addEventListener("change", function () {
        state.sheetOnionSkin = Boolean(el.qaAnimOnion.checked);
        drawSheetAnimFrame();
      });
    }
  }

  function bindHandoffEvents() {
    if (!AH || !state.handoff) return;

    function updateHandoff(mutator) {
      mutator(state.handoff);
      setHandoffCopyFeedback("", "");
      renderHandoff();
    }

    function bindPairs(pairs, mutator) {
      pairs.forEach(function (pair) {
        if (!pair[0]) return;
        pair[0].addEventListener("click", function () {
          updateHandoff(function (ho) { mutator(ho, pair[1]); });
        });
      });
    }

    bindPairs([
      [el.handoffMode2dSprite, "sprite_2d"],
      [el.handoffMode2dDir, "multidir_2d"],
      [el.handoffMode3dChar, "char_3d"],
      [el.handoffModeEquip, "equip_universal"]
    ], function (ho, val) { ho.mode = val; });

    // Mode 1: 2D sprite sheet
    bindPairs([
      [el.ho2dEngThreejs, "threejs"],
      [el.ho2dEngGodot4, "godot4"],
      [el.ho2dEngPhaser, "phaser"],
      [el.ho2dEngCanvas, "canvas"]
    ], function (ho, val) { ho.engine2d = val; });

    bindPairs([
      [el.ho2dActIdle, "idle"],
      [el.ho2dActWalk, "walk"],
      [el.ho2dActRun, "run"],
      [el.ho2dActAction, "action"],
      [el.ho2dActHit, "hit"]
    ], function (ho, val) { ho.actions2d = toggleMulti(ho.actions2d, val); });

    bindPairs([
      [el.ho2dFr4, 4],
      [el.ho2dFr6, 6],
      [el.ho2dFr8, 8]
    ], function (ho, val) { ho.frames2d = val; });

    // Mode 2: 2D multi-direction sheet
    bindPairs([
      [el.hoDir2, "dir2"],
      [el.hoDir3, "dir3"],
      [el.hoDir4, "dir4"]
    ], function (ho, val) { ho.dirSet2d = val; });

    bindPairs([
      [el.hoDirEngThreejs, "threejs"],
      [el.hoDirEngGodot4, "godot4"],
      [el.hoDirEngPhaser, "phaser"],
      [el.hoDirEngCanvas, "canvas"]
    ], function (ho, val) { ho.engineDir2d = val; });

    // Mode 3: 3D character assetization
    bindPairs([
      [el.ho3dBuildCode, "code_mesh"],
      [el.ho3dBuildGlb, "glb_ready"]
    ], function (ho, val) { ho.buildMode3d = val; });

    bindPairs([
      [el.ho3dEngThreejs, "threejs"],
      [el.ho3dEngGodot4, "godot4"],
      [el.ho3dEngUnity, "unity"]
    ], function (ho, val) { ho.engine3d = val; });

    bindPairs([
      [el.ho3dStylePixel, "pixel_3d"],
      [el.ho3dStyleToon, "toon"],
      [el.ho3dStylePbr, "pbr"]
    ], function (ho, val) { ho.style3d = val; });

    bindPairs([
      [el.ho3dMotIdle, "idle"],
      [el.ho3dMotWalk, "walk"],
      [el.ho3dMotRun, "run"],
      [el.ho3dMotAction, "action"]
    ], function (ho, val) { ho.motions3d = toggleMulti(ho.motions3d, val); });

    // Mode 4: universal equipment
    bindPairs([
      [el.hoEqMethod2d, "2d_overlay"],
      [el.hoEqMethod3d, "3d_socket"]
    ], function (ho, val) { ho.equipMethod = val; });

    bindPairs([
      [el.hoEqSlotHead, "head"],
      [el.hoEqSlotRarm, "rarm"],
      [el.hoEqSlotLarm, "larm"],
      [el.hoEqSlotCore, "core"],
      [el.hoEqSlotLegs, "legs"],
      [el.hoEqSlotShell, "shell"]
    ], function (ho, val) { ho.equipSlot = val; });

    bindPairs([
      [el.hoEqEngThreejs, "threejs"],
      [el.hoEqEngGodot4, "godot4"],
      [el.hoEqEngUnity, "unity"],
      [el.hoEqEngPhaser, "phaser"]
    ], function (ho, val) { ho.engineEquip = val; });

    if (el.handoffCopyBtn) {
      el.handoffCopyBtn.addEventListener("click", copyHandoffPrompt);
    }
  }

  window.CPT.processor = {
    switchTab: switchTab,
    isActiveTab: function () { return state.activeTab === "processor"; },
    loadFile: loadFile,
    loadFromDataUrl: loadFromDataUrl,
    syncPullPromptButton: syncPullPromptButton,
    syncHandoff: renderHandoff,
    getHandoffState: function () {
      if (!state.handoff) return null;
      return Object.assign({}, state.handoff, {
        actions2d: state.handoff.actions2d.slice(),
        motions3d: state.handoff.motions3d.slice()
      });
    },
    getHandoffPrompt: function () {
      return state.lastHandoffResult ? state.lastHandoffResult.promptText : "";
    },
    getQualityReport: function () { return state.qualityReport; },
    getAiComparison: function () { return state.aiComparison; },
    getSheetReport: function () { return state.sheetReport; },
    getSheetState: function () {
      return {
        cols: state.sheetCols,
        rows: state.sheetRows,
        rowIndex: state.sheetRowIndex,
        fps: state.sheetFps,
        playing: state.sheetPlaying,
        frameIndex: state.sheetFrameIndex,
        guides: state.sheetShowGuides,
        onionSkin: state.sheetOnionSkin
      };
    },
    exportPngBlob: exportPngBlob,
    getState: function () {
      return {
        activeTab: state.activeTab,
        hasSource: Boolean(state.sourceCanvas),
        sourceWidth: state.sourceWidth,
        sourceHeight: state.sourceHeight,
        outputWidth: state.lastResult ? state.lastResult.width : 0,
        outputHeight: state.lastResult ? state.lastResult.height : 0,
        bgRemoveEnabled: state.bgRemoveEnabled,
        tolerance: state.tolerance,
        cleanEdge: state.cleanEdge,
        trimEnabled: state.trimEnabled,
        preset: state.preset,
        spriteSize: state.spriteSize,
        align: state.align,
        pixelateEnabled: state.pixelateEnabled,
        pixelHeight: state.pixelHeight,
        savePixelated: state.savePixelated,
        bgMode: state.bgMode,
        hasCustomBg: Boolean(state.customBgImage),
        scalePercent: state.scalePercent,
        filename: AP.buildOutputFilename(state),
        lastPreviewCrispNearest: Boolean(state.lastPreviewRect && state.lastPreviewRect.crispNearest),
        lastPreviewZoomRatio: state.lastPreviewRect && state.lastPreviewRect.zoomRatio ? state.lastPreviewRect.zoomRatio : 1
      };
    }
  };

  bindEvents();
  updateControlUI();
  renderAll();
})();
