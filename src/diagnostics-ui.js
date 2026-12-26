(function () {
  "use strict";

  var CPT = window.CPT;
  if (!CPT || !CPT.assetProcessor || !CPT.assetQuality || !CPT.model3dInspector || !CPT.imageInspector) {
    return;
  }

  var AP = CPT.assetProcessor;
  var AQ = CPT.assetQuality;
  var M3D = CPT.model3dInspector;

  var el = {
    tabPrompt: document.getElementById("tab-prompt"),
    tabProcessor: document.getElementById("tab-processor"),
    tabDiagnostics: document.getElementById("tab-diagnostics"),
    panelPrompt: document.getElementById("panel-prompt"),
    panelProcessor: document.getElementById("panel-processor"),
    panelDiagnostics: document.getElementById("panel-diagnostics"),

    kindBadge: document.getElementById("diag-kind-badge"),
    pullProcBtn: document.getElementById("diag-pull-proc-btn"),
    dropZone: document.getElementById("diag-drop-zone"),
    fileInput: document.getElementById("diag-file-input"),
    status: document.getElementById("diag-status"),

    overallBadge: document.getElementById("qa-overall-badge"),
    overlayToggle: document.getElementById("qa-overlay-toggle"),
    emptyStage: document.getElementById("diag-empty-stage"),

    stage2dWrap: document.getElementById("diag-2d-stage"),
    canvas2d: document.getElementById("diag-2d-canvas"),
    bgChecker: document.getElementById("diag-bg-checker"),
    bgDark: document.getElementById("diag-bg-dark"),
    bgConcrete: document.getElementById("diag-bg-concrete"),
    bgDay: document.getElementById("diag-bg-day"),
    customBgBtn: document.getElementById("diag-custom-bg-btn"),
    customBgInput: document.getElementById("diag-custom-bg-input"),
    clearBgBtn: document.getElementById("diag-clear-bg-btn"),

    stage3dWrap: document.getElementById("diag-3d-stage"),
    canvas3d: document.getElementById("diag-3d-canvas"),
    btn3dFront: document.getElementById("diag-3d-front"),
    btn3dSide: document.getElementById("diag-3d-side"),
    btn3dBack: document.getElementById("diag-3d-back"),
    btn3dIso: document.getElementById("diag-3d-iso"),
    quickMeta3d: document.getElementById("diag-3d-quick-meta"),

    tabAuto: document.getElementById("qa-tab-auto"),
    tabCompare: document.getElementById("qa-tab-compare"),
    tabSheet: document.getElementById("qa-tab-sheet"),
    compareBadge: document.getElementById("qa-compare-badge"),
    sheetBadge: document.getElementById("qa-sheet-badge"),
    paneAuto: document.getElementById("qa-pane-auto"),
    paneCompare: document.getElementById("qa-pane-compare"),
    paneSheet: document.getElementById("qa-pane-sheet"),

    qaEmpty: document.getElementById("qa-empty"),
    measuredStrip: document.getElementById("qa-measured-strip"),
    checkList: document.getElementById("qa-check-list"),
    details3d: document.getElementById("qa-3d-details"),

    compareLead: document.getElementById("qa-compare-lead"),
    aiReqCopyBtn: document.getElementById("qa-ai-req-copy-btn"),
    aiSampleBtn: document.getElementById("qa-ai-sample-btn"),
    aiClearBtn: document.getElementById("qa-ai-clear-btn"),
    aiApplyGridBtn: document.getElementById("qa-ai-apply-grid-btn"),
    aiHelperFb: document.getElementById("qa-ai-helper-fb"),
    aiInput: document.getElementById("qa-ai-input"),
    parseStatus: document.getElementById("qa-parse-status"),
    compareResult: document.getElementById("qa-compare-result"),
    compareSummary: document.getElementById("qa-compare-summary"),
    diffTbody: document.getElementById("qa-diff-tbody"),
    humanPass: document.getElementById("qa-human-pass"),
    humanMismatch: document.getElementById("qa-human-mismatch"),
    humanNote: document.getElementById("qa-human-note"),
    fixBox: document.getElementById("qa-fix-box"),
    copyFixBtn: document.getElementById("qa-copy-fix-btn"),
    fixFb: document.getElementById("qa-fix-fb"),
    fixOutput: document.getElementById("qa-fix-output"),

    cols2: document.getElementById("qa-cols-2"),
    cols4: document.getElementById("qa-cols-4"),
    cols6: document.getElementById("qa-cols-6"),
    cols8: document.getElementById("qa-cols-8"),
    colsInput: document.getElementById("qa-cols-input"),
    colsAuto: document.getElementById("qa-cols-auto"),
    rows1: document.getElementById("qa-rows-1"),
    rows2: document.getElementById("qa-rows-2"),
    rows3: document.getElementById("qa-rows-3"),
    rows4: document.getElementById("qa-rows-4"),
    rows5: document.getElementById("qa-rows-5"),
    rows6: document.getElementById("qa-rows-6"),
    rowsInput: document.getElementById("qa-rows-input"),
    rowSelectWrap: document.getElementById("qa-row-select-wrap"),
    rowSelect: document.getElementById("qa-row-select"),
    fps6: document.getElementById("qa-fps-6"),
    fps8: document.getElementById("qa-fps-8"),
    fps10: document.getElementById("qa-fps-10"),
    fps12: document.getElementById("qa-fps-12"),
    animCanvas: document.getElementById("qa-anim-canvas"),
    animToggle: document.getElementById("qa-anim-toggle"),
    animPrev: document.getElementById("qa-anim-prev"),
    animFrameLabel: document.getElementById("qa-anim-frame-label"),
    animNext: document.getElementById("qa-anim-next"),
    animGuides: document.getElementById("qa-anim-guides"),
    animOnion: document.getElementById("qa-anim-onion"),
    animStripBgWrap: document.getElementById("qa-anim-strip-bg-wrap"),
    animStripBg: document.getElementById("qa-anim-strip-bg"),
    sheetMetrics: document.getElementById("qa-sheet-metrics")
  };

  if (!el.tabDiagnostics || !el.panelDiagnostics) {
    return;
  }

  var state = {
    activeTab: "prompt", // "prompt" | "processor" | "diagnostics"
    assetKind: "none", // "none" | "image2d" | "model3d"
    filename: "",
    // 2D asset state
    imageCanvas: null,
    sheetSourceCanvas: null,
    preset: "square_1024",
    align: "bottom-center",
    trimEnabled: true,
    bgMode: "checker",
    customBgImage: null,
    customBgAvgRgb: null,
    qualityReport: null,
    // 3D model state
    model3dParsed: null,
    model3dReport: null,
    yawRad: 0.65,
    pitchRad: 0.28,
    viewPreset: "iso",
    // Shared inspection state
    subtab: "auto", // "auto" | "compare" | "sheet"
    overlayEnabled: true,
    aiRawText: "",
    aiParsed: null,
    aiComparison: null,
    humanVerdict: null,
    humanNote: "",
    // 2D sheet player state
    sheetCols: 6,
    sheetRows: 1,
    sheetRowIndex: 0,
    sheetFps: 8,
    sheetPlaying: true,
    sheetFrameIndex: 0,
    sheetShowGuides: true,
    sheetOnionSkin: false,
    sheetIsOpaqueSolidBg: false,
    sheetStripBgPreview: true,
    sheetPreviewCleanCanvas: null,
    sheetDetectedGrid: null,
    sheetReport: null
  };

  var animRafId = null;
  var animLastTick = 0;

  function clearNode(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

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

  function setToggleBtn(btn, active) {
    if (!btn) return;
    btn.classList.toggle("is-active", Boolean(active));
    btn.setAttribute("aria-pressed", String(Boolean(active)));
  }

  function copyTextWithFallback(text, feedbackNode, okMsg, fallbackSelectEl) {
    var onSuccess = function () { setFeedbackEl(feedbackNode, okMsg, "ok"); };
    var onFail = function () {
      if (fallbackSelectEl) {
        try {
          fallbackSelectEl.focus();
          fallbackSelectEl.select();
          if (typeof fallbackSelectEl.setSelectionRange === "function") {
            fallbackSelectEl.setSelectionRange(0, fallbackSelectEl.value.length);
          }
        } catch (_e) { /* ignore */ }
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

  function renderPills(container, labels) {
    if (!container) return;
    clearNode(container);
    labels.forEach(function (text) {
      var sp = document.createElement("span");
      sp.className = "handoff-ctx-pill";
      sp.textContent = text;
      container.appendChild(sp);
    });
  }

  function getActiveBgColorRgb() {
    if (state.customBgImage && state.customBgAvgRgb) return state.customBgAvgRgb;
    if (state.bgMode === "checker") return null;
    var preset = AP.PRESET_BACKGROUNDS && AP.PRESET_BACKGROUNDS[state.bgMode];
    return preset && preset.color ? AQ.parseHexColor(preset.color) : null;
  }

  function sampleCustomBgAvgRgb(img) {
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

  function stopAnimLoop() {
    if (animRafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(animRafId);
      animRafId = null;
    }
  }

  function getSheetDisplayCanvas() {
    if (state.sheetIsOpaqueSolidBg && state.sheetStripBgPreview && state.sheetPreviewCleanCanvas) {
      return state.sheetPreviewCleanCanvas;
    }
    return state.sheetSourceCanvas || state.imageCanvas;
  }

  function render2dPreviewOnly() {
    if (state.assetKind !== "image2d" || !el.canvas2d) return;
    if (state.subtab === "sheet") {
      var sheetCanvas = getSheetDisplayCanvas();
      if (!sheetCanvas) return;
      AP.renderPreviewStage(el.canvas2d, sheetCanvas, {
        bgMode: state.bgMode,
        customBgImage: state.customBgImage,
        scalePercent: 100,
        showBounds: false,
        sheetGridOverlay: {
          cols: state.sheetCols,
          rows: state.sheetRows,
          rowIndex: state.sheetRowIndex,
          frameIndex: state.sheetFrameIndex
        }
      });
      return;
    }
    if (!state.imageCanvas) return;
    var parsed2d = state.aiParsed;
    var qRep = state.qualityReport;
    var showOv = state.overlayEnabled && qRep && ((parsed2d && parsed2d.ok) || state.subtab === "compare");
    var overlayData = showOv
      ? {
          showMeasured: true,
          measuredBbox: qRep.measured.bbox,
          measuredFootY: qRep.measured.footY,
          measuredCenterX: qRep.measured.centerX,
          aiMetrics: parsed2d && parsed2d.ok ? parsed2d.metrics : null,
          assetW: state.imageCanvas.width,
          assetH: state.imageCanvas.height
        }
      : null;
    AP.renderPreviewStage(el.canvas2d, state.imageCanvas, {
      bgMode: state.bgMode,
      customBgImage: state.customBgImage,
      scalePercent: 100,
      showBounds: state.bgMode === "checker" && !state.customBgImage && !overlayData,
      overlayData: overlayData
    });
  }

  function prepareSheetMetadata(autoSwitchSubtab) {
    var sheetSrc = state.sheetSourceCanvas || state.imageCanvas;
    if (!sheetSrc || typeof AQ.detectSpriteSheetGrid !== "function") {
      state.sheetDetectedGrid = null;
      state.sheetIsOpaqueSolidBg = false;
      state.sheetPreviewCleanCanvas = null;
      return;
    }
    var w = sheetSrc.width;
    var h = sheetSrc.height;
    var sctx = sheetSrc.getContext("2d", { willReadFrequently: true });
    var sData = sctx.getImageData(0, 0, w, h).data;
    var est = AQ.detectSpriteSheetGrid(sData, w, h);
    state.sheetDetectedGrid = est;
    state.sheetIsOpaqueSolidBg = Boolean(est.isOpaqueSolidBg);

    if (est.isOpaqueSolidBg) {
      try {
        var ff = AP.floodFillRemoveBackground(sData, w, h, {
          enabled: true,
          targetColor: est.bgColor || undefined,
          tolerance: 28,
          cleanEdge: true
        });
        var clean = document.createElement("canvas");
        clean.width = w;
        clean.height = h;
        var cctx = clean.getContext("2d");
        var outImg = cctx.createImageData(w, h);
        outImg.data.set(ff.data);
        cctx.putImageData(outImg, 0, 0);
        state.sheetPreviewCleanCanvas = clean;
      } catch (_err) {
        state.sheetPreviewCleanCanvas = null;
      }
    } else {
      state.sheetPreviewCleanCanvas = null;
    }

    if (est.likelySheet) {
      state.sheetCols = est.cols;
      state.sheetRows = est.rows;
      state.sheetRowIndex = 0;
      state.sheetFrameIndex = 0;
      if (autoSwitchSubtab) {
        state.subtab = "sheet";
      }
    }
  }

  function drawSheetAnimFrame() {
    var canvas = el.animCanvas;
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var pw = canvas.width;
    var ph = canvas.height;
    ctx.clearRect(0, 0, pw, ph);

    var tile = 12;
    ctx.fillStyle = "#e4e8e6";
    ctx.fillRect(0, 0, pw, ph);
    ctx.fillStyle = "#cfd6d2";
    for (var y = 0; y < ph; y += tile) {
      for (var x = 0; x < pw; x += tile) {
        if (((x / tile) + (y / tile)) % 2 === 0) ctx.fillRect(x, y, tile, tile);
      }
    }

    var sheetSrc = getSheetDisplayCanvas();
    var report = state.sheetReport;
    if (state.assetKind !== "image2d" || !sheetSrc || !report || report.cellW <= 0 || report.cellH <= 0) {
      if (el.animFrameLabel) el.animFrameLabel.textContent = "0 / 0";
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

    ctx.imageSmoothingEnabled = !(dw > cw || dh > ch);
    if (state.sheetOnionSkin && cols >= 2) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(sheetSrc, prevIdx * cw, sy, cw, ch, dx, dy, dw, dh);
      ctx.restore();
    }
    ctx.drawImage(sheetSrc, idx * cw, sy, cw, ch, dx, dy, dw, dh);

    if (state.sheetShowGuides) {
      ctx.save();
      ctx.strokeStyle = "rgba(22, 58, 53, 0.55)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pw / 2, 6);
      ctx.lineTo(pw / 2, ph - 6);
      ctx.stroke();

      var refFoot = ch;
      for (var fi = 0; fi < report.frames.length; fi++) {
        if (!report.frames[fi].empty) { refFoot = report.frames[fi].footY; break; }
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
    if (el.animFrameLabel) el.animFrameLabel.textContent = (idx + 1) + " / " + cols;
    if (state.subtab === "sheet") {
      render2dPreviewOnly();
    }
  }

  function startAnimLoopIfNeeded() {
    stopAnimLoop();
    var shouldPlay =
      state.activeTab === "diagnostics" &&
      state.assetKind === "image2d" &&
      state.subtab === "sheet" &&
      state.sheetPlaying &&
      Boolean(state.sheetReport) &&
      typeof requestAnimationFrame === "function";
    if (!shouldPlay) return;
    animLastTick = performance.now();
    var tick = function (now) {
      if (state.activeTab !== "diagnostics" || state.assetKind !== "image2d" || state.subtab !== "sheet" || !state.sheetPlaying) {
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
    if (!el.rowSelect || !el.rowSelectWrap) return;
    el.rowSelectWrap.hidden = state.sheetRows <= 1;
    if (state.sheetRowIndex >= state.sheetRows) state.sheetRowIndex = 0;
    clearNode(el.rowSelect);
    for (var i = 0; i < state.sheetRows; i++) {
      var opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = (i + 1) + "행";
      if (i === state.sheetRowIndex) opt.selected = true;
      el.rowSelect.appendChild(opt);
    }
  }

  function syncPullProcessorButton() {
    if (!el.pullProcBtn) return;
    var hasProc = Boolean(CPT.processor && typeof CPT.processor.getState === "function" && CPT.processor.getState().hasSource);
    el.pullProcBtn.hidden = !hasProc;
  }

  function updateSubtabsUI() {
    var is3d = state.assetKind === "model3d";
    if (el.tabSheet) el.tabSheet.hidden = is3d;
    if (is3d && state.subtab === "sheet") state.subtab = "auto";

    [
      [el.tabAuto, el.paneAuto, "auto"],
      [el.tabCompare, el.paneCompare, "compare"],
      [el.tabSheet, el.paneSheet, "sheet"]
    ].forEach(function (entry) {
      var active = state.subtab === entry[2];
      if (entry[0]) {
        entry[0].classList.toggle("is-active", active);
        entry[0].setAttribute("aria-selected", String(active));
      }
      if (entry[1]) entry[1].hidden = !active;
    });

    [
      [el.cols2, 2], [el.cols4, 4], [el.cols6, 6], [el.cols8, 8]
    ].forEach(function (p) { setToggleBtn(p[0], state.sheetCols === p[1]); });
    if (el.colsInput && document.activeElement !== el.colsInput) {
      el.colsInput.value = String(state.sheetCols);
    }
    [
      [el.rows1, 1], [el.rows2, 2], [el.rows3, 3], [el.rows4, 4], [el.rows5, 5], [el.rows6, 6]
    ].forEach(function (p) { setToggleBtn(p[0], state.sheetRows === p[1]); });
    if (el.rowsInput && document.activeElement !== el.rowsInput) {
      el.rowsInput.value = String(state.sheetRows);
    }
    if (el.animStripBgWrap) {
      el.animStripBgWrap.hidden = !state.sheetIsOpaqueSolidBg;
    }
    if (el.animStripBg) {
      el.animStripBg.checked = Boolean(state.sheetStripBgPreview);
    }
    [
      [el.fps6, 6], [el.fps8, 8], [el.fps10, 10], [el.fps12, 12]
    ].forEach(function (p) { setToggleBtn(p[0], state.sheetFps === p[1]); });
    if (el.animToggle) el.animToggle.textContent = state.sheetPlaying ? "일시정지" : "재생";
    syncSheetRowSelect();

    [
      [el.bgChecker, "checker"], [el.bgDark, "dark"], [el.bgConcrete, "concrete"], [el.bgDay, "day"]
    ].forEach(function (p) { setToggleBtn(p[0], !state.customBgImage && state.bgMode === p[1]); });
    if (el.customBgBtn) el.customBgBtn.classList.toggle("is-active", Boolean(state.customBgImage));
    if (el.clearBgBtn) el.clearBgBtn.hidden = !state.customBgImage;

    [
      [el.btn3dFront, "front"], [el.btn3dSide, "side"], [el.btn3dBack, "back"], [el.btn3dIso, "iso"]
    ].forEach(function (p) { setToggleBtn(p[0], state.viewPreset === p[1]); });
  }

  function render3dDetails(parsed) {
    if (!el.details3d) return;
    clearNode(el.details3d);
    if (!parsed || !parsed.ok) {
      el.details3d.hidden = true;
      return;
    }
    var groups = [];
    if (parsed.animationNames && parsed.animationNames.length > 0) {
      groups.push({ title: "애니메이션 클립 (" + parsed.animationCount + "개" + (parsed.animationMaxDurationSec ? " · 최장 " + parsed.animationMaxDurationSec + "초" : "") + ")", tags: parsed.animationNames });
    }
    if (parsed.jointNames && parsed.jointNames.length > 0) {
      groups.push({ title: "관절 / 본 (" + parsed.jointCount + "개)", tags: parsed.jointNames.slice(0, 24) });
    }
    if (groups.length === 0) {
      el.details3d.hidden = true;
      return;
    }
    el.details3d.hidden = false;
    groups.forEach(function (g) {
      var box = document.createElement("div");
      box.className = "qa-tag-group";
      var label = document.createElement("span");
      label.className = "mode-group-label";
      label.textContent = g.title;
      box.appendChild(label);
      var list = document.createElement("div");
      list.className = "qa-tag-list";
      g.tags.forEach(function (t) {
        var sp = document.createElement("span");
        sp.className = "handoff-ctx-pill";
        sp.textContent = t;
        list.appendChild(sp);
      });
      box.appendChild(list);
      el.details3d.appendChild(box);
    });
  }

  function renderComparisonSection(parsedAi, cmp, fixPromptBuilder) {
    if (!state.aiRawText.trim()) {
      if (el.parseStatus) el.parseStatus.hidden = true;
      if (el.compareResult) el.compareResult.hidden = true;
      if (el.compareBadge) el.compareBadge.hidden = true;
      state.aiComparison = null;
      return;
    }
    if (el.parseStatus) {
      el.parseStatus.hidden = false;
      el.parseStatus.textContent = parsedAi.parseNote;
      el.parseStatus.className = "inline-notice " + (parsedAi.ok ? "is-ok" : "is-warn");
    }
    if (!parsedAi.ok || !cmp) {
      state.aiComparison = null;
      if (el.compareResult) el.compareResult.hidden = true;
      if (el.compareBadge) el.compareBadge.hidden = true;
      return;
    }
    state.aiComparison = cmp;
    if (el.compareResult) el.compareResult.hidden = false;
    if (el.compareSummary) {
      el.compareSummary.className = "qa-badge is-" + (cmp.summary.status === "match" ? "pass" : cmp.summary.status === "close" ? "warn" : cmp.summary.status === "mismatch" ? "fail" : "info");
      el.compareSummary.textContent = cmp.summary.label;
    }
    if (el.compareBadge) {
      el.compareBadge.hidden = false;
      el.compareBadge.textContent = cmp.summary.mismatchCount > 0
        ? "불일치 " + cmp.summary.mismatchCount
        : cmp.summary.closeCount > 0
          ? "차이 " + cmp.summary.closeCount
          : "일치";
    }
    if (el.diffTbody) {
      clearNode(el.diffTbody);
      cmp.items.forEach(function (it) {
        var tr = document.createElement("tr");
        [it.label, it.aiText, it.measuredText].forEach(function (txt) {
          var td = document.createElement("td");
          td.textContent = txt;
          tr.appendChild(td);
        });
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
        el.diffTbody.appendChild(tr);
      });
    }
    setToggleBtn(el.humanPass, state.humanVerdict === "pass");
    setToggleBtn(el.humanMismatch, state.humanVerdict === "mismatch");
    var showFix = cmp.summary.mismatchCount > 0 || cmp.summary.closeCount > 0 || state.humanVerdict === "mismatch";
    if (el.fixBox) el.fixBox.hidden = !showFix;
    if (showFix && el.fixOutput) {
      el.fixOutput.value = fixPromptBuilder(cmp);
    }
  }

  function renderAll() {
    syncPullProcessorButton();
    updateSubtabsUI();

    var hasAsset = state.assetKind !== "none";
    if (el.emptyStage) el.emptyStage.hidden = hasAsset;
    if (el.stage2dWrap) el.stage2dWrap.hidden = state.assetKind !== "image2d";
    if (el.stage3dWrap) el.stage3dWrap.hidden = state.assetKind !== "model3d";

    if (!hasAsset) {
      if (el.kindBadge) { el.kindBadge.className = "qa-badge is-info"; el.kindBadge.textContent = "에셋 대기 중"; }
      if (el.overallBadge) { el.overallBadge.className = "qa-badge is-info"; el.overallBadge.textContent = "에셋 대기 중"; }
      if (el.qaEmpty) el.qaEmpty.hidden = false;
      if (el.measuredStrip) el.measuredStrip.hidden = true;
      if (el.checkList) el.checkList.hidden = true;
      if (el.details3d) el.details3d.hidden = true;
      if (el.sheetBadge) el.sheetBadge.hidden = true;
      if (el.compareBadge) el.compareBadge.hidden = true;
      if (el.compareResult) el.compareResult.hidden = true;
      if (el.aiApplyGridBtn) el.aiApplyGridBtn.hidden = true;
      stopAnimLoop();
      return;
    }

    if (state.assetKind === "image2d" && state.imageCanvas) {
      if (el.kindBadge) { el.kindBadge.className = "qa-badge is-pass"; el.kindBadge.textContent = "2D 스프라이트"; }
      if (el.compareLead) el.compareLead.textContent = "AI가 판단한 2D 수치(JSON 또는 답변 문구)를 붙여 넣으면 왼쪽 미리보기에 주황/빨강 마커로 겹쳐 보여 주고, 실제 픽셀(초록)과 일치하는지 대조해요.";

      var ictx = state.imageCanvas.getContext("2d", { willReadFrequently: true });
      var imgData = ictx.getImageData(0, 0, state.imageCanvas.width, state.imageCanvas.height).data;
      var qRep = AQ.analyzeProcessedAsset(imgData, state.imageCanvas.width, state.imageCanvas.height, {
        preset: state.preset,
        align: state.align,
        trimEnabled: state.trimEnabled,
        bgMode: state.bgMode,
        bgColorRgb: getActiveBgColorRgb()
      });
      state.qualityReport = qRep;
      state.model3dReport = null;

      if (el.overallBadge) { el.overallBadge.className = "qa-badge is-" + qRep.overall.status; el.overallBadge.textContent = qRep.overall.label; }
      if (el.qaEmpty) el.qaEmpty.hidden = true;
      if (el.details3d) el.details3d.hidden = true;
      if (el.measuredStrip) {
        el.measuredStrip.hidden = false;
        var m = qRep.measured;
        renderPills(el.measuredStrip, [
          "파일: " + (state.filename || "sprite.png"),
          "실측 크기: " + m.width + "×" + m.height + "px",
          m.bbox.empty ? "영역: 없음" : "영역: " + m.bbox.minX + "," + m.bbox.minY + " (" + m.bbox.w + "×" + m.bbox.h + ")",
          "발바닥 Y: " + m.footY + "px",
          "중심 X: " + m.centerX + "px"
        ]);
      }
      if (el.checkList) { el.checkList.hidden = false; renderCheckList(el.checkList, qRep.checks); }

      // Sheet check on uncropped bg-removed source (or raw solid-bg sheet via color mask)
      var sheetSrc = state.sheetSourceCanvas || state.imageCanvas;
      var hint = state.sheetDetectedGrid || AQ.suggestSheetGrid(sheetSrc.width, sheetSrc.height);
      if (el.sheetBadge) {
        el.sheetBadge.hidden = !hint.likelySheet;
        if (hint.likelySheet) {
          el.sheetBadge.textContent = "시트 " + (hint.cols || state.sheetCols) + "×" + (hint.rows || state.sheetRows);
        }
      }
      var sctx = sheetSrc.getContext("2d", { willReadFrequently: true });
      var sData = sctx.getImageData(0, 0, sheetSrc.width, sheetSrc.height).data;
      state.sheetReport = AQ.analyzeSpriteSheet(sData, sheetSrc.width, sheetSrc.height, {
        cols: state.sheetCols,
        rows: state.sheetRows,
        rowIndex: state.sheetRowIndex
      });
      if (el.sheetMetrics) renderCheckList(el.sheetMetrics, state.sheetReport.checks);

      var parsed2d = AQ.parseAiMetricsText(state.aiRawText, state.imageCanvas.width, state.imageCanvas.height);
      state.aiParsed = parsed2d;
      if (el.aiApplyGridBtn) {
        el.aiApplyGridBtn.hidden = !(parsed2d.ok && parsed2d.metrics.cols && parsed2d.metrics.cols >= 2);
      }
      var cmp2d = parsed2d.ok
        ? AQ.compareAiMetricsWithAsset(parsed2d, qRep, imgData, state.imageCanvas.width, state.imageCanvas.height, state.sheetReport)
        : null;
      renderComparisonSection(parsed2d, cmp2d, function (c) {
        return AQ.buildDiscrepancyFixPrompt(c, state.humanVerdict, state.humanNote, state.filename || "sprite.png");
      });

      render2dPreviewOnly();
      drawSheetAnimFrame();
      startAnimLoopIfNeeded();
      return;
    }

    // 3D model diagnostics
    if (state.assetKind === "model3d" && state.model3dParsed) {
      stopAnimLoop();
      var mp = state.model3dParsed;
      var rep3d = M3D.analyzeModel3d(mp);
      state.model3dReport = rep3d;
      state.qualityReport = null;
      state.sheetReport = null;

      if (el.kindBadge) { el.kindBadge.className = "qa-badge is-pass"; el.kindBadge.textContent = "3D 모델 (." + mp.format.toLowerCase() + ")"; }
      if (el.compareLead) el.compareLead.textContent = "AI가 판단한 3D 수치(삼각형·높이·minY·모션·3D 소켓 좌표 등)를 붙여 넣으면 왼쪽 3D 미리보기와 실측값으로 자동 대조해요.";
      if (el.overallBadge) { el.overallBadge.className = "qa-badge is-" + rep3d.overall.status; el.overallBadge.textContent = rep3d.overall.label; }
      if (el.qaEmpty) el.qaEmpty.hidden = true;
      if (el.sheetBadge) el.sheetBadge.hidden = true;
      if (el.aiApplyGridBtn) el.aiApplyGridBtn.hidden = true;

      var b = mp.bbox3d;
      var pills = [
        "파일: " + mp.filename,
        "삼각형: " + mp.triangleCount.toLocaleString(),
        "크기(W×H×D): " + b.width + "×" + b.height + "×" + b.depth,
        "minY: " + b.minY,
        "용량: " + mp.fileSizeKB + " KB"
      ];
      if (el.measuredStrip) { el.measuredStrip.hidden = false; renderPills(el.measuredStrip, pills); }
      if (el.quickMeta3d) renderPills(el.quickMeta3d, ["메시 " + mp.meshCount + "개", "본 " + mp.jointCount + "개", "모션 " + mp.animationCount + "개", "재질 " + mp.materialCount + "개"]);
      if (el.checkList) { el.checkList.hidden = false; renderCheckList(el.checkList, rep3d.checks); }
      render3dDetails(mp);

      var parsed3d = M3D.parseAi3dMetricsText(state.aiRawText);
      state.aiParsed = parsed3d;
      var cmp3d = parsed3d.ok ? M3D.compareAiMetricsWithModel3d(parsed3d, rep3d) : null;
      renderComparisonSection(parsed3d, cmp3d, function (c) {
        return M3D.build3dDiscrepancyFixPrompt(c, state.humanVerdict, state.humanNote, mp.filename);
      });

      M3D.renderModel3dCanvas(el.canvas3d, mp, {
        yawRad: state.yawRad,
        pitchRad: state.pitchRad,
        showOverlay: state.overlayEnabled && (parsed3d.ok || state.subtab === "compare"),
        aiMetrics: parsed3d.ok ? parsed3d.metrics : null
      });
    }
  }

  function cloneCanvas(src) {
    if (!src) return null;
    var c = document.createElement("canvas");
    c.width = src.width;
    c.height = src.height;
    var ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(src, 0, 0);
    return c;
  }

  function loadFromProcessor(payload) {
    if (!payload || !payload.exportCanvas) {
      setStatus("먼저 '에셋 가공' 탭에 그림을 넣고 가공해 주세요.", "warn");
      return false;
    }
    state.assetKind = "image2d";
    state.filename = payload.filename || "sprite.png";
    state.imageCanvas = cloneCanvas(payload.exportCanvas);
    state.sheetSourceCanvas = payload.bgRemovedCanvas ? cloneCanvas(payload.bgRemovedCanvas) : cloneCanvas(payload.exportCanvas);
    state.model3dParsed = null;
    state.model3dReport = null;
    state.preset = payload.preset || "square_1024";
    state.align = payload.align || "bottom-center";
    state.trimEnabled = payload.trimEnabled !== false;
    state.bgMode = payload.bgMode || "checker";
    state.customBgImage = payload.customBgImage || null;
    state.customBgAvgRgb = payload.customBgAvgRgb || null;
    state.sheetFrameIndex = 0;
    state.humanVerdict = null;
    prepareSheetMetadata(false);
    setStatus("에셋 가공 결과(" + state.filename + ", " + state.imageCanvas.width + "×" + state.imageCanvas.height + "px)를 진단으로 불러왔어요.", "ok");
    renderAll();
    return true;
  }

  function loadImageFile(file) {
    setStatus("2D 이미지를 불러오는 중이에요...", "");
    CPT.imageInspector.inspectImageFile(file, {}).then(
      function (meta) {
        var img = new Image();
        img.onload = function () {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          var c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          var ctx = c.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(img, 0, 0);
          state.assetKind = "image2d";
          state.filename = meta.displayName || file.name || "sprite.png";
          state.imageCanvas = c;
          state.sheetSourceCanvas = cloneCanvas(c);
          state.model3dParsed = null;
          state.model3dReport = null;
          state.preset = "original";
          state.trimEnabled = false;
          state.sheetFrameIndex = 0;
          state.humanVerdict = null;
          prepareSheetMetadata(true);
          var detMsg = state.sheetDetectedGrid && state.sheetDetectedGrid.likelySheet
            ? " (" + state.sheetDetectedGrid.cols + "열×" + state.sheetDetectedGrid.rows + "행 시트 자동 감지)"
            : "";
          setStatus("2D 에셋(" + state.filename + ", " + w + "×" + h + "px)을 불러왔어요." + detMsg, "ok");
          renderAll();
        };
        img.onerror = function () {
          setStatus("이미지 파일을 열 수 없어요.", "error");
        };
        img.src = meta.previewUrl;
      },
      function (err) {
        setStatus(err && err.message ? err.message : "이미지 파일을 읽을 수 없어요.", "error");
      }
    );
  }

  function loadModel3dFile(file) {
    setStatus("3D 모델(.glb/.gltf)을 분석하는 중이에요...", "");
    if (typeof file.arrayBuffer === "function") {
      file.arrayBuffer().then(handleBuf, function () {
        setStatus("3D 파일을 읽는 중 오류가 발생했어요.", "error");
      });
    } else {
      var reader = new FileReader();
      reader.onload = function () { handleBuf(reader.result); };
      reader.onerror = function () { setStatus("3D 파일을 읽을 수 없어요.", "error"); };
      reader.readAsArrayBuffer(file);
    }

    function handleBuf(buf) {
      var parsed = M3D.parseModelFileData(buf, file.name);
      if (!parsed || !parsed.ok) {
        setStatus(parsed && parsed.error ? parsed.error : "3D 모델을 해석할 수 없어요.", "error");
        return;
      }
      state.assetKind = "model3d";
      state.filename = parsed.filename;
      state.model3dParsed = parsed;
      state.imageCanvas = null;
      state.sheetSourceCanvas = null;
      state.yawRad = 0.65;
      state.pitchRad = 0.28;
      state.viewPreset = "iso";
      state.humanVerdict = null;
      if (state.subtab === "sheet") state.subtab = "auto";
      setStatus("3D 모델(" + parsed.filename + " · " + parsed.triangleCount.toLocaleString() + " tris)을 불러왔어요.", "ok");
      renderAll();
    }
  }

  function loadFile(file) {
    if (!file) return;
    var name = String(file.name || "");
    if (/\.(glb|gltf)$/i.test(name)) {
      loadModel3dFile(file);
      return;
    }
    if (CPT.imageInspector.isSupportedImageFile(file)) {
      loadImageFile(file);
      return;
    }
    setStatus("2D 이미지(PNG·JPEG·WebP) 또는 3D 모델(.glb·.gltf) 파일만 넣을 수 있어요.", "error");
  }

  function switchTab(nextTab) {
    var target = nextTab === "processor" || nextTab === "diagnostics" ? nextTab : "prompt";
    state.activeTab = target;

    var tabMap = [
      [el.tabPrompt, el.panelPrompt, "prompt"],
      [el.tabProcessor, el.panelProcessor, "processor"],
      [el.tabDiagnostics, el.panelDiagnostics, "diagnostics"]
    ];
    tabMap.forEach(function (entry) {
      var active = target === entry[2];
      if (entry[0]) {
        entry[0].classList.toggle("is-active", active);
        entry[0].setAttribute("aria-selected", String(active));
      }
      if (entry[1]) entry[1].hidden = !active;
    });

    if (target !== "diagnostics") {
      stopAnimLoop();
    } else {
      renderAll();
    }
    if (target === "processor" && CPT.processor && typeof CPT.processor.syncPullPromptButton === "function") {
      CPT.processor.syncPullPromptButton();
    }
    if (target === "processor" && CPT.processor && typeof CPT.processor.syncHandoff === "function") {
      CPT.processor.syncHandoff();
    }
  }

  function bind3dTurntable() {
    var c = el.canvas3d;
    if (!c) return;
    var dragging = false;
    var lastX = 0;
    var lastY = 0;

    c.addEventListener("pointerdown", function (ev) {
      if (state.assetKind !== "model3d") return;
      dragging = true;
      lastX = ev.clientX;
      lastY = ev.clientY;
      c.classList.add("is-dragging");
      if (c.setPointerCapture) {
        try { c.setPointerCapture(ev.pointerId); } catch (_e) { /* ignore */ }
      }
    });
    c.addEventListener("pointermove", function (ev) {
      if (!dragging) return;
      var dx = ev.clientX - lastX;
      var dy = ev.clientY - lastY;
      lastX = ev.clientX;
      lastY = ev.clientY;
      state.yawRad += dx * 0.012;
      state.pitchRad = Math.max(-1.2, Math.min(1.2, state.pitchRad + dy * 0.01));
      state.viewPreset = "custom";
      updateSubtabsUI();
      M3D.renderModel3dCanvas(el.canvas3d, state.model3dParsed, {
        yawRad: state.yawRad,
        pitchRad: state.pitchRad,
        showOverlay: state.overlayEnabled && ((state.aiParsed && state.aiParsed.ok) || state.subtab === "compare"),
        aiMetrics: state.aiParsed && state.aiParsed.ok ? state.aiParsed.metrics : null
      });
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (name) {
      c.addEventListener(name, function () {
        dragging = false;
        c.classList.remove("is-dragging");
      });
    });
  }

  function bindEvents() {
    if (el.tabPrompt) el.tabPrompt.addEventListener("click", function () { switchTab("prompt"); });
    if (el.tabProcessor) el.tabProcessor.addEventListener("click", function () { switchTab("processor"); });
    if (el.tabDiagnostics) el.tabDiagnostics.addEventListener("click", function () { switchTab("diagnostics"); });

    if (el.pullProcBtn) {
      el.pullProcBtn.addEventListener("click", function () {
        if (CPT.processor && typeof CPT.processor.getProcessedPayload === "function") {
          loadFromProcessor(CPT.processor.getProcessedPayload());
        }
      });
    }

    el.dropZone.addEventListener("click", function () { el.fileInput.value = ""; el.fileInput.click(); });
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
    ["dragenter", "dragover"].forEach(function (n) {
      el.dropZone.addEventListener(n, function (ev) { ev.preventDefault(); ev.stopPropagation(); el.dropZone.classList.add("is-dragover"); });
    });
    ["dragleave", "drop"].forEach(function (n) {
      el.dropZone.addEventListener(n, function (ev) { ev.preventDefault(); ev.stopPropagation(); el.dropZone.classList.remove("is-dragover"); });
    });
    el.dropZone.addEventListener("drop", function (ev) {
      if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]) loadFile(ev.dataTransfer.files[0]);
    });

    if (el.overlayToggle) {
      el.overlayToggle.addEventListener("change", function () {
        state.overlayEnabled = Boolean(el.overlayToggle.checked);
        renderAll();
      });
    }

    function switchSubtab(next) {
      state.subtab = next;
      updateSubtabsUI();
      renderAll();
    }
    if (el.tabAuto) el.tabAuto.addEventListener("click", function () { switchSubtab("auto"); });
    if (el.tabCompare) el.tabCompare.addEventListener("click", function () { switchSubtab("compare"); });
    if (el.tabSheet) el.tabSheet.addEventListener("click", function () { switchSubtab("sheet"); });

    // 2D test background controls
    [
      [el.bgChecker, "checker"], [el.bgDark, "dark"], [el.bgConcrete, "concrete"], [el.bgDay, "day"]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener("click", function () {
        state.customBgImage = null;
        state.customBgAvgRgb = null;
        state.bgMode = pair[1];
        renderAll();
      });
    });
    if (el.customBgBtn) el.customBgBtn.addEventListener("click", function () { el.customBgInput.value = ""; el.customBgInput.click(); });
    if (el.customBgInput) {
      el.customBgInput.addEventListener("change", function () {
        var f = el.customBgInput.files && el.customBgInput.files[0];
        if (!f || !CPT.imageInspector.isSupportedImageFile(f)) return;
        CPT.imageInspector.inspectImageFile(f, {}).then(function (meta) {
          var img = new Image();
          img.onload = function () {
            state.customBgImage = img;
            state.customBgAvgRgb = sampleCustomBgAvgRgb(img);
            state.bgMode = "custom";
            renderAll();
          };
          img.src = meta.previewUrl;
        });
      });
    }
    if (el.clearBgBtn) {
      el.clearBgBtn.addEventListener("click", function () {
        state.customBgImage = null;
        state.customBgAvgRgb = null;
        state.bgMode = "checker";
        renderAll();
      });
    }

    // 3D camera presets
    [
      [el.btn3dFront, "front", 0, 0],
      [el.btn3dSide, "side", Math.PI / 2, 0],
      [el.btn3dBack, "back", Math.PI, 0],
      [el.btn3dIso, "iso", 0.65, 0.28]
    ].forEach(function (p) {
      if (!p[0]) return;
      p[0].addEventListener("click", function () {
        state.viewPreset = p[1];
        state.yawRad = p[2];
        state.pitchRad = p[3];
        renderAll();
      });
    });

    // AI compare helpers
    if (el.aiReqCopyBtn) {
      el.aiReqCopyBtn.addEventListener("click", function () {
        var tmpl = state.assetKind === "model3d" ? M3D.AI_3D_METRICS_REQUEST_PROMPT : AQ.AI_METRICS_REQUEST_PROMPT;
        copyTextWithFallback(tmpl, el.aiHelperFb, "수치 요청 양식을 복사했어요.", el.aiInput);
      });
    }
    if (el.aiSampleBtn) {
      el.aiSampleBtn.addEventListener("click", function () {
        var sample = state.assetKind === "model3d"
          ? M3D.buildSampleAi3dMetricsJson(state.model3dReport)
          : AQ.buildSampleAiMetricsJson(state.qualityReport ? state.qualityReport.measured : null, { cols: state.sheetCols });
        state.aiRawText = sample;
        if (el.aiInput) el.aiInput.value = sample;
        setFeedbackEl(el.aiHelperFb, "실측 기준 예시 수치를 넣었어요. AI 값으로 바꿔 대조해 보세요.", "ok");
        renderAll();
      });
    }
    if (el.aiClearBtn) {
      el.aiClearBtn.addEventListener("click", function () {
        state.aiRawText = "";
        state.humanVerdict = null;
        state.humanNote = "";
        if (el.aiInput) el.aiInput.value = "";
        if (el.humanNote) el.humanNote.value = "";
        setFeedbackEl(el.aiHelperFb, "", "");
        setFeedbackEl(el.fixFb, "", "");
        renderAll();
      });
    }
    if (el.aiApplyGridBtn) {
      el.aiApplyGridBtn.addEventListener("click", function () {
        if (state.assetKind === "image2d" && state.aiParsed && state.aiParsed.ok && state.aiParsed.metrics.cols) {
          state.sheetCols = Math.max(2, Math.min(16, state.aiParsed.metrics.cols));
          if (state.aiParsed.metrics.rows) state.sheetRows = Math.max(1, Math.min(8, state.aiParsed.metrics.rows));
          if (state.aiParsed.metrics.fps) state.sheetFps = Math.max(1, Math.min(24, state.aiParsed.metrics.fps));
          state.sheetFrameIndex = 0;
          state.subtab = "sheet";
          renderAll();
        }
      });
    }
    if (el.aiInput) {
      el.aiInput.addEventListener("input", function () {
        state.aiRawText = el.aiInput.value;
        setFeedbackEl(el.aiHelperFb, "", "");
        setFeedbackEl(el.fixFb, "", "");
        renderAll();
      });
    }
    if (el.humanPass) el.humanPass.addEventListener("click", function () { state.humanVerdict = state.humanVerdict === "pass" ? null : "pass"; renderAll(); });
    if (el.humanMismatch) el.humanMismatch.addEventListener("click", function () { state.humanVerdict = state.humanVerdict === "mismatch" ? null : "mismatch"; renderAll(); });
    if (el.humanNote) el.humanNote.addEventListener("input", function () { state.humanNote = el.humanNote.value; renderAll(); });
    if (el.copyFixBtn) {
      el.copyFixBtn.addEventListener("click", function () {
        if (!el.fixOutput || !el.fixOutput.value) return;
        copyTextWithFallback(el.fixOutput.value, el.fixFb, "수정 지시문을 복사했어요.", el.fixOutput);
      });
    }

    // 2D sheet controls
    [
      [el.cols2, 2], [el.cols4, 4], [el.cols6, 6], [el.cols8, 8]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener("click", function () { state.sheetCols = pair[1]; state.sheetFrameIndex = 0; renderAll(); });
    });
    if (el.colsAuto) {
      el.colsAuto.addEventListener("click", function () {
        var sheetSrc = state.sheetSourceCanvas || state.imageCanvas;
        if (!sheetSrc) return;
        var sctx = sheetSrc.getContext("2d", { willReadFrequently: true });
        var sData = sctx.getImageData(0, 0, sheetSrc.width, sheetSrc.height).data;
        var est = AQ.detectSpriteSheetGrid(sData, sheetSrc.width, sheetSrc.height);
        state.sheetDetectedGrid = est;
        state.sheetCols = est.cols;
        state.sheetRows = est.rows;
        state.sheetRowIndex = 0;
        state.sheetFrameIndex = 0;
        renderAll();
      });
    }
    if (el.colsInput) {
      el.colsInput.addEventListener("input", function () {
        var v = parseInt(el.colsInput.value, 10);
        if (Number.isFinite(v) && v >= 2 && v <= 16) {
          state.sheetCols = v;
          state.sheetFrameIndex = 0;
          renderAll();
        }
      });
    }
    [
      [el.rows1, 1], [el.rows2, 2], [el.rows3, 3], [el.rows4, 4], [el.rows5, 5], [el.rows6, 6]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener("click", function () { state.sheetRows = pair[1]; state.sheetRowIndex = 0; state.sheetFrameIndex = 0; renderAll(); });
    });
    if (el.rowsInput) {
      el.rowsInput.addEventListener("input", function () {
        var v = parseInt(el.rowsInput.value, 10);
        if (Number.isFinite(v) && v >= 1 && v <= 12) {
          state.sheetRows = v;
          state.sheetRowIndex = 0;
          state.sheetFrameIndex = 0;
          renderAll();
        }
      });
    }
    if (el.animStripBg) {
      el.animStripBg.addEventListener("change", function () {
        state.sheetStripBgPreview = Boolean(el.animStripBg.checked);
        drawSheetAnimFrame();
        render2dPreviewOnly();
      });
    }
    if (el.rowSelect) el.rowSelect.addEventListener("change", function () { state.sheetRowIndex = Number(el.rowSelect.value) || 0; state.sheetFrameIndex = 0; renderAll(); });
    [
      [el.fps6, 6], [el.fps8, 8], [el.fps10, 10], [el.fps12, 12]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener("click", function () { state.sheetFps = pair[1]; updateSubtabsUI(); startAnimLoopIfNeeded(); });
    });
    if (el.animToggle) el.animToggle.addEventListener("click", function () { state.sheetPlaying = !state.sheetPlaying; updateSubtabsUI(); startAnimLoopIfNeeded(); });
    if (el.animPrev) {
      el.animPrev.addEventListener("click", function () {
        state.sheetPlaying = false;
        var cols = state.sheetReport ? state.sheetReport.cols : state.sheetCols;
        state.sheetFrameIndex = (state.sheetFrameIndex - 1 + Math.max(1, cols)) % Math.max(1, cols);
        updateSubtabsUI();
        stopAnimLoop();
        drawSheetAnimFrame();
      });
    }
    if (el.animNext) {
      el.animNext.addEventListener("click", function () {
        state.sheetPlaying = false;
        var cols = state.sheetReport ? state.sheetReport.cols : state.sheetCols;
        state.sheetFrameIndex = (state.sheetFrameIndex + 1) % Math.max(1, cols);
        updateSubtabsUI();
        stopAnimLoop();
        drawSheetAnimFrame();
      });
    }
    if (el.animGuides) el.animGuides.addEventListener("change", function () { state.sheetShowGuides = Boolean(el.animGuides.checked); drawSheetAnimFrame(); });
    if (el.animOnion) el.animOnion.addEventListener("change", function () { state.sheetOnionSkin = Boolean(el.animOnion.checked); drawSheetAnimFrame(); });

    bind3dTurntable();
  }

  window.CPT.tabs = {
    switchTab: switchTab,
    getActiveTab: function () { return state.activeTab; }
  };

  window.CPT.diagnostics = {
    isActiveTab: function () { return state.activeTab === "diagnostics"; },
    loadFile: loadFile,
    loadFromProcessor: loadFromProcessor,
    syncPullProcessorButton: syncPullProcessorButton,
    getAssetKind: function () { return state.assetKind; },
    getQualityReport: function () { return state.qualityReport; },
    getModel3dReport: function () { return state.model3dReport; },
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
    }
  };

  bindEvents();
  updateSubtabsUI();
})();
