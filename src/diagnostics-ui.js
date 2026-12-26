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
    annotHint: document.getElementById("diag-annot-hint"),
    canvas2d: document.getElementById("diag-2d-canvas"),
    bgChecker: document.getElementById("diag-bg-checker"),
    bgDark: document.getElementById("diag-bg-dark"),
    bgConcrete: document.getElementById("diag-bg-concrete"),
    bgDay: document.getElementById("diag-bg-day"),
    customBgBtn: document.getElementById("diag-custom-bg-btn"),
    customBgInput: document.getElementById("diag-custom-bg-input"),
    clearBgBtn: document.getElementById("diag-clear-bg-btn"),
    saveOverlayBtn: document.getElementById("diag-save-overlay-btn"),
    saveOverlayFb: document.getElementById("diag-save-overlay-fb"),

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
    gridMismatchBanner: document.getElementById("qa-grid-mismatch-banner"),
    gridMismatchText: document.getElementById("qa-grid-mismatch-text"),
    gridSyncBtn: document.getElementById("qa-grid-sync-btn"),
    paneAuto: document.getElementById("qa-pane-auto"),
    paneCompare: document.getElementById("qa-pane-compare"),
    paneSheet: document.getElementById("qa-pane-sheet"),

    qaEmpty: document.getElementById("qa-empty"),
    measuredStrip: document.getElementById("qa-measured-strip"),
    checkList: document.getElementById("qa-check-list"),
    details3d: document.getElementById("qa-3d-details"),

    // v1.2 3D GLB/glTF 5-pillar contract verifier
    contract3dPanel: document.getElementById("qa-3d-contract-panel"),
    contract3dBadge: document.getElementById("qa-3d-contract-badge"),
    gate3dPill: document.getElementById("qa-3d-gate-pill"),
    preset3dHero: document.getElementById("qa-3d-preset-hero"),
    preset3dMob: document.getElementById("qa-3d-preset-mob"),
    triBudget3d: document.getElementById("qa-3d-tri-budget"),
    minH3d: document.getElementById("qa-3d-min-h"),
    maxH3d: document.getElementById("qa-3d-max-h"),
    enforceSockets3d: document.getElementById("qa-3d-enforce-sockets"),
    reqSockets3d: document.getElementById("qa-3d-req-sockets"),
    reqClips3d: document.getElementById("qa-3d-req-clips"),
    contract3dList: document.getElementById("qa-3d-contract-list"),
    record3dEvBtn: document.getElementById("qa-3d-record-ev-btn"),
    copy3dFixBtn: document.getElementById("qa-3d-contract-fix-copy"),
    copy3dFixFb: document.getElementById("qa-3d-contract-fix-fb"),
    fix3dBox: document.getElementById("qa-3d-contract-fix-box"),
    fix3dOut: document.getElementById("qa-3d-contract-fix-out"),
    ev3dJson: document.getElementById("qa-3d-evidence-json"),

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
    humanBox: document.getElementById("qa-human-box"),
    humanPass: document.getElementById("qa-human-pass"),
    humanMismatch: document.getElementById("qa-human-mismatch"),
    annotSection: document.getElementById("qa-annot-section"),
    annotOff: document.getElementById("qa-annot-off"),
    annotJoint: document.getElementById("qa-annot-joint"),
    annotPoint: document.getElementById("qa-annot-point"),
    annotBox: document.getElementById("qa-annot-box"),
    jointPicker: document.getElementById("qa-joint-picker"),
    jointTemplateBtn: document.getElementById("qa-joint-template-btn"),
    partPicker: document.getElementById("qa-part-picker"),
    partCustom: document.getElementById("qa-part-custom"),
    annotList: document.getElementById("qa-annot-list"),
    annotSaveImg: document.getElementById("qa-annot-save-img"),
    annotClear: document.getElementById("qa-annot-clear"),
    annotFb: document.getElementById("qa-annot-fb"),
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
    sheetMetrics: document.getElementById("qa-sheet-metrics"),
    continuityBox: document.getElementById("qa-continuity-box"),
    continuityBadge: document.getElementById("qa-continuity-badge"),
    continuityRows: document.getElementById("qa-continuity-rows"),
    continuityCopyBtn: document.getElementById("qa-continuity-copy-btn"),
    continuityEvBtn: document.getElementById("qa-continuity-ev-btn"),
    continuityFb: document.getElementById("qa-continuity-fb"),
    continuityFix: document.getElementById("qa-continuity-fix")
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
    model3dContractReport: null,
    model3dEvidence: null,
    verifier3dConfig: {
      triBudget: 15000,
      groundTolM: 0.02,
      minHeightM: 1.4,
      maxHeightM: 2.0,
      enforceSockets: false,
      requiredSockets: ["head", "rarm", "larm", "core", "legs", "shell"],
      requiredClips: ["Idle", "Walk", "Run", "Action", "Hit"]
    },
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
    // 2D human annotation state
    last2dPreviewRect: { dx: 0, dy: 0, drawW: 0, drawH: 0 },
    annotTool: "off", // "off" | "joint" | "point" | "box"
    annotJointId: "head",
    annotPartId: "rarm",
    annotCustomLabel: "",
    humanAnnotations: [],
    nextAnnotId: 1,
    draftBox: null,
    draggingAnnotId: null,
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
    sheetReport: null,
    sheetContinuity: null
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

  function getActivePartLabel() {
    var custom = String(state.annotCustomLabel || "").trim();
    if (custom) return custom.slice(0, 32);
    var presets = AQ.HUMAN_PART_PRESETS || [];
    for (var i = 0; i < presets.length; i++) {
      if (presets[i].id === state.annotPartId) return presets[i].label;
    }
    return state.annotPartId || "부위";
  }

  function getJointPresetById(id) {
    var list = AQ.HUMAN_JOINT_PRESETS || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return list[0] || { id: "head", label: "머리", rx: 0.5, ry: 0.12 };
  }

  function resetHumanAnnotations() {
    state.humanAnnotations = [];
    state.annotTool = "off";
    state.draftBox = null;
    state.draggingAnnotId = null;
    state.annotJointId = "head";
  }

  function getCurrentCharacterRole() {
    if (CPT.app && typeof CPT.app.getState === "function") {
      var snap = CPT.app.getState();
      if (snap && snap.characterRole === "customizable") return "customizable";
    }
    return "fixed";
  }

  function buildCurrentAiRequestPrompt() {
    if (state.assetKind === "model3d") {
      return typeof M3D.build3dAiMetricsRequestPrompt === "function"
        ? M3D.build3dAiMetricsRequestPrompt(state.model3dReport, getCurrentCharacterRole())
        : M3D.AI_3D_METRICS_REQUEST_PROMPT;
    }
    if (state.assetKind === "image2d" && state.imageCanvas && typeof AQ.buildAiMetricsRequestPrompt === "function") {
      var qm = state.qualityReport && state.qualityReport.measured ? state.qualityReport.measured : null;
      var det = state.sheetDetectedGrid;
      return AQ.buildAiMetricsRequestPrompt({
        filename: state.filename || "sprite.png",
        width: state.imageCanvas.width,
        height: state.imageCanvas.height,
        isTransparent: qm ? Boolean(qm.isTransparent) : true,
        cols: state.sheetCols,
        rows: state.sheetRows,
        likelySheet: Boolean((det && det.likelySheet) || state.sheetCols > 1 || state.sheetRows > 1),
        characterRole: getCurrentCharacterRole()
      });
    }
    return AQ.AI_METRICS_REQUEST_PROMPT;
  }

  function render2dPreviewOnly() {
    if (state.assetKind !== "image2d" || !el.canvas2d) return;
    if (state.subtab === "sheet") {
      var sheetCanvas = getSheetDisplayCanvas();
      if (!sheetCanvas) return;
      state.last2dPreviewRect = AP.renderPreviewStage(el.canvas2d, sheetCanvas, {
        bgMode: state.bgMode,
        customBgImage: state.customBgImage,
        scalePercent: 100,
        showBounds: false,
        sheetGridOverlay: {
          cols: state.sheetCols,
          rows: state.sheetRows,
          rowIndex: state.sheetRowIndex,
          frameIndex: state.sheetFrameIndex,
          anomalyCells: state.sheetContinuity ? state.sheetContinuity.anomalies : []
        }
      });
      return;
    }
    if (!state.imageCanvas) return;
    var parsed2d = state.aiParsed;
    var qRep = state.qualityReport;
    var cmp = state.aiComparison;
    var useCell = Boolean(cmp && cmp.cellMeasured && !cmp.cellMeasured.empty);
    var mRef = useCell ? cmp.cellMeasured : (qRep ? qRep.measured : null);
    var showMeasuredOrAi = Boolean(state.overlayEnabled && qRep && ((parsed2d && parsed2d.ok) || state.subtab === "compare"));
    var hasHuman = state.humanAnnotations.length > 0 || Boolean(state.draftBox);
    var overlayData = (showMeasuredOrAi || hasHuman)
      ? {
          showMeasured: showMeasuredOrAi,
          resolvedCell: showMeasuredOrAi && cmp && cmp.resolvedCell ? cmp.resolvedCell : null,
          measuredBbox: mRef ? mRef.bbox : null,
          measuredFootY: mRef ? mRef.footY : null,
          measuredCenterX: mRef ? mRef.centerX : null,
          aiMetrics: showMeasuredOrAi && parsed2d && parsed2d.ok ? parsed2d.metrics : null,
          socketSnaps: showMeasuredOrAi && cmp && Array.isArray(cmp.socketSnaps) ? cmp.socketSnaps : [],
          humanAnnotations: state.humanAnnotations,
          jointLinks: AQ.HUMAN_JOINT_LINKS,
          draftBox: state.draftBox,
          assetW: state.imageCanvas.width,
          assetH: state.imageCanvas.height
        }
      : null;
    state.last2dPreviewRect = AP.renderPreviewStage(el.canvas2d, state.imageCanvas, {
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

  function renderComparisonSection(parsedAi, cmp) {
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
  }

  function renderHumanSection() {
    var hasAsset = state.assetKind !== "none";
    if (el.humanBox) el.humanBox.hidden = !hasAsset;
    if (!hasAsset) {
      if (el.annotHint) el.annotHint.hidden = true;
      if (el.canvas2d) el.canvas2d.classList.remove("is-annotating", "is-annotating-joint");
      return;
    }

    var is2d = state.assetKind === "image2d";
    if (el.annotSection) el.annotSection.hidden = !is2d;

    setToggleBtn(el.humanPass, state.humanVerdict === "pass");
    setToggleBtn(el.humanMismatch, state.humanVerdict === "mismatch");

    if (is2d) {
      setToggleBtn(el.annotOff, state.annotTool === "off");
      setToggleBtn(el.annotJoint, state.annotTool === "joint");
      setToggleBtn(el.annotPoint, state.annotTool === "point");
      setToggleBtn(el.annotBox, state.annotTool === "box");
      if (el.jointPicker) el.jointPicker.hidden = state.annotTool !== "joint";
      if (el.partPicker) el.partPicker.hidden = state.annotTool !== "point" && state.annotTool !== "box";

      (AQ.HUMAN_JOINT_PRESETS || []).forEach(function (jp) {
        var btn = document.getElementById("qa-joint-" + jp.id);
        setToggleBtn(btn, state.annotJointId === jp.id);
      });
      (AQ.HUMAN_PART_PRESETS || []).forEach(function (pp) {
        var btn = document.getElementById("qa-part-" + pp.id);
        setToggleBtn(btn, state.annotPartId === pp.id);
      });

      var isAnnotOn = state.annotTool !== "off" && state.subtab !== "sheet";
      if (el.canvas2d) {
        el.canvas2d.classList.toggle("is-annotating", isAnnotOn);
        el.canvas2d.classList.toggle("is-annotating-joint", isAnnotOn && state.annotTool === "joint");
      }
      if (el.annotHint) {
        if (!isAnnotOn) {
          el.annotHint.hidden = true;
        } else if (state.annotTool === "joint") {
          var jPreset = getJointPresetById(state.annotJointId);
          el.annotHint.hidden = false;
          el.annotHint.textContent = "관절 찍기 모드: '" + jPreset.label + "' 위치를 클릭하거나 이미 찍힌 점을 드래그해 옮기세요.";
        } else if (state.annotTool === "point") {
          el.annotHint.hidden = false;
          el.annotHint.textContent = "부위 점 모드: '" + getActivePartLabel() + "' 위치를 클릭하거나 기존 점을 드래그해 옮기세요.";
        } else {
          el.annotHint.hidden = false;
          el.annotHint.textContent = "부위 박스 모드: 캔버스 위를 드래그해 '" + getActivePartLabel() + "' 영역 박스를 그리세요.";
        }
      }

      var hasMarks = state.humanAnnotations.length > 0;
      if (el.annotSaveImg) el.annotSaveImg.hidden = !hasMarks;
      if (el.annotClear) el.annotClear.hidden = !hasMarks;
      if (el.annotList) {
        el.annotList.hidden = !hasMarks;
        clearNode(el.annotList);
        state.humanAnnotations.forEach(function (item) {
          var li = document.createElement("li");
          li.className = "qa-annot-item";

          var tag = document.createElement("span");
          tag.className = "qa-annot-tag " + (item.kind === "joint" ? "is-joint" : "is-part");
          tag.textContent = item.kind === "joint" ? "관절" : item.kind === "box" ? "박스" : "점";
          li.appendChild(tag);

          var name = document.createElement("span");
          name.className = "qa-annot-name";
          name.textContent = item.label;
          li.appendChild(name);

          var coords = document.createElement("span");
          coords.className = "qa-annot-coords";
          coords.textContent = item.kind === "box"
            ? "(" + item.x + ", " + item.y + ") " + item.w + "×" + item.h + "px"
            : "(" + item.x + ", " + item.y + ")px · norm(" + item.nx + ", " + item.ny + ")";
          li.appendChild(coords);

          var delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "qa-annot-del";
          delBtn.setAttribute("aria-label", item.label + " 표기 삭제");
          delBtn.textContent = "×";
          delBtn.addEventListener("click", function () {
            state.humanAnnotations = state.humanAnnotations.filter(function (a) { return a.id !== item.id; });
            renderHumanSection();
            render2dPreviewOnly();
          });
          li.appendChild(delBtn);

          el.annotList.appendChild(li);
        });
      }
    } else {
      if (el.annotHint) el.annotHint.hidden = true;
      if (el.canvas2d) el.canvas2d.classList.remove("is-annotating", "is-annotating-joint");
    }

    var cmp = state.aiComparison;
    var hasDiff = Boolean(cmp && (cmp.summary.mismatchCount > 0 || cmp.summary.closeCount > 0));
    var hasHumanInput = state.humanVerdict === "mismatch" || (is2d && state.humanAnnotations.length > 0) || Boolean(state.humanNote.trim());
    var showFix = hasDiff || hasHumanInput;
    if (el.fixBox) el.fixBox.hidden = !showFix;
    if (el.copyFixBtn) {
      el.copyFixBtn.textContent = cmp ? "AI 불일치 수정 지시문 복사" : "표기 전달 지시문 복사";
    }
    if (showFix && el.fixOutput) {
      if (is2d && state.imageCanvas) {
        var detGrid = state.sheetDetectedGrid;
        var qm = state.qualityReport && state.qualityReport.measured ? state.qualityReport.measured : null;
        var lockCtx = {
          isTransparent: qm ? Boolean(qm.isTransparent) : true,
          cols: state.sheetCols,
          rows: state.sheetRows,
          likelySheet: Boolean((detGrid && detGrid.likelySheet) || state.sheetCols > 1 || state.sheetRows > 1),
          coordSpace: state.aiParsed && state.aiParsed.ok && state.aiParsed.metrics.coordSpace
            ? state.aiParsed.metrics.coordSpace
            : (cmp && cmp.resolvedCell ? "cell" : "sheet"),
          characterRole: getCurrentCharacterRole()
        };
        el.fixOutput.value = AQ.buildDiscrepancyFixPrompt(
          cmp,
          state.humanVerdict,
          state.humanNote,
          state.filename || "sprite.png",
          state.humanAnnotations,
          { width: state.imageCanvas.width, height: state.imageCanvas.height },
          lockCtx
        );
      } else if (state.model3dParsed) {
        el.fixOutput.value = M3D.build3dDiscrepancyFixPrompt(
          cmp,
          state.humanVerdict,
          state.humanNote,
          state.model3dParsed.filename
        );
      }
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
      if (el.contract3dPanel) el.contract3dPanel.hidden = true;
      if (el.sheetBadge) el.sheetBadge.hidden = true;
      if (el.gridMismatchBanner) el.gridMismatchBanner.hidden = true;
      if (el.compareBadge) el.compareBadge.hidden = true;
      if (el.compareResult) el.compareResult.hidden = true;
      if (el.aiApplyGridBtn) el.aiApplyGridBtn.hidden = true;
      renderHumanSection();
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
      if (el.contract3dPanel) el.contract3dPanel.hidden = true;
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
      state.sheetReport.likelySheet = Boolean(hint && hint.likelySheet);
      state.sheetReport.detectedCols = hint && hint.cols ? hint.cols : state.sheetCols;
      state.sheetReport.detectedRows = hint && hint.rows ? hint.rows : state.sheetRows;
      if (el.sheetMetrics) renderCheckList(el.sheetMetrics, state.sheetReport.checks);

      if (typeof AQ.analyzeSheetContinuity === "function" && (state.sheetCols > 1 || state.sheetRows > 1)) {
        state.sheetContinuity = AQ.analyzeSheetContinuity(sData, sheetSrc.width, sheetSrc.height, {
          cols: state.sheetCols,
          rows: state.sheetRows
        });
        renderContinuityBox(state.sheetContinuity);
      } else {
        state.sheetContinuity = null;
        if (el.continuityBox) el.continuityBox.hidden = true;
      }

      if (el.gridMismatchBanner) {
        var gridMismatch = Boolean(
          hint && hint.likelySheet && (state.sheetCols !== hint.cols || state.sheetRows !== hint.rows)
        );
        el.gridMismatchBanner.hidden = !gridMismatch;
        if (gridMismatch) {
          if (el.gridMismatchText) {
            el.gridMismatchText.textContent =
              "실제 시트 격자 " + hint.cols + "열 × " + hint.rows + "행 감지됨 (현재 설정: " + state.sheetCols + "열 × " + state.sheetRows + "행)";
          }
          if (el.gridSyncBtn) {
            el.gridSyncBtn.textContent = hint.cols + "×" + hint.rows + " 자동 맞춤";
          }
        }
      }

      var parsed2d = AQ.parseAiMetricsText(state.aiRawText, state.imageCanvas.width, state.imageCanvas.height, {
        cols: state.sheetCols,
        rows: state.sheetRows
      });
      state.aiParsed = parsed2d;
      if (el.aiApplyGridBtn) {
        el.aiApplyGridBtn.hidden = !(parsed2d.ok && parsed2d.metrics.cols && parsed2d.metrics.cols >= 2);
      }
      var cmp2d = parsed2d.ok
        ? AQ.compareAiMetricsWithAsset(parsed2d, qRep, imgData, state.imageCanvas.width, state.imageCanvas.height, state.sheetReport)
        : null;
      renderComparisonSection(parsed2d, cmp2d);
      renderHumanSection();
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
      if (el.gridMismatchBanner) el.gridMismatchBanner.hidden = true;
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
      render3dContractSection(mp);

      var parsed3d = M3D.parseAi3dMetricsText(state.aiRawText);
      state.aiParsed = parsed3d;
      var cmp3d = parsed3d.ok ? M3D.compareAiMetricsWithModel3d(parsed3d, rep3d) : null;
      renderComparisonSection(parsed3d, cmp3d);
      renderHumanSection();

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
    resetHumanAnnotations();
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
          resetHumanAnnotations();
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
      resetHumanAnnotations();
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
    if (CPT.workbench && typeof CPT.workbench.ensureAssetsStation === "function") {
      CPT.workbench.ensureAssetsStation();
    }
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

  function renderContinuityBox(cont) {
    if (!el.continuityBox) return;
    if (!cont || !Array.isArray(cont.rowReports)) {
      el.continuityBox.hidden = true;
      return;
    }
    el.continuityBox.hidden = false;
    if (el.continuityBadge) {
      el.continuityBadge.className = "qa-badge " + (cont.status === "PASS" ? "is-pass" : "is-warn");
      el.continuityBadge.textContent = cont.anomalies.length > 0
        ? ("이상 " + cont.anomalies.length + "칸")
        : "PASS";
    }
    if (el.continuityRows) {
      clearNode(el.continuityRows);
      cont.rowReports.forEach(function (rr) {
        var li = document.createElement("li");
        li.className = "qa-continuity-row" + (rr.anomalyCount > 0 ? " is-warn" : "");
        var loopTxt = rr.loopStatus === "dup"
          ? "중복 끝프레임(픽셀차 " + rr.loopDiffPct + "%)"
          : rr.loopStatus === "jump"
            ? "루프 위치 점프(" + rr.loopPosJumpPct + "%)"
            : rr.loopStatus === "ok"
              ? "루프 양호(위치차 " + rr.loopPosJumpPct + "%)"
              : "-";
        li.textContent =
          "Row " + (rr.row + 1) +
          " · 키 편차 " + rr.maxHeightDiffPct + "%" +
          " · 발바닥 " + rr.maxFootYDiffPx + "px(" + rr.maxFootYDiffPct + "%)" +
          " · 중심 " + rr.maxCenterXDiffPct + "%" +
          " · " + loopTxt;
        el.continuityRows.appendChild(li);
      });
    }
    if (el.continuityFix && typeof AQ.buildContinuityFixPrompt === "function") {
      el.continuityFix.value = AQ.buildContinuityFixPrompt(cont, state.filename || "sprite_sheet.png", {
        characterRole: getCurrentCharacterRole()
      });
    }
  }

  function getActive3dConfig() {
    var role = getCurrentCharacterRole();
    var c = state.verifier3dConfig;
    return {
      triBudget: Number(c.triBudget) || 15000,
      groundTolM: Number.isFinite(Number(c.groundTolM)) ? Number(c.groundTolM) : 0.02,
      minHeightM: Number.isFinite(Number(c.minHeightM)) ? Number(c.minHeightM) : 1.4,
      maxHeightM: Number.isFinite(Number(c.maxHeightM)) ? Number(c.maxHeightM) : 2.0,
      characterRole: role,
      enforceSockets: Boolean(c.enforceSockets) || role === "customizable",
      requiredSockets: Array.isArray(c.requiredSockets) ? c.requiredSockets.slice() : ["head", "rarm", "larm", "core", "legs", "shell"],
      requiredClips: Array.isArray(c.requiredClips) ? c.requiredClips.slice() : ["Idle", "Walk", "Run", "Action", "Hit"]
    };
  }

  function sync3dConfigInputs() {
    var c = state.verifier3dConfig;
    var role = getCurrentCharacterRole();
    if (el.triBudget3d && document.activeElement !== el.triBudget3d) el.triBudget3d.value = String(c.triBudget);
    setToggleBtn(el.preset3dHero, Number(c.triBudget) === 15000);
    setToggleBtn(el.preset3dMob, Number(c.triBudget) === 5000);
    if (el.minH3d && document.activeElement !== el.minH3d) el.minH3d.value = String(c.minHeightM);
    if (el.maxH3d && document.activeElement !== el.maxH3d) el.maxH3d.value = String(c.maxHeightM);
    if (el.enforceSockets3d) el.enforceSockets3d.checked = Boolean(c.enforceSockets) || role === "customizable";
    if (el.reqSockets3d && document.activeElement !== el.reqSockets3d) el.reqSockets3d.value = (c.requiredSockets || []).join(", ");
    if (el.reqClips3d && document.activeElement !== el.reqClips3d) el.reqClips3d.value = (c.requiredClips || []).join(", ");
  }

  function render3dContractSection(parsedModel) {
    if (!el.contract3dPanel || typeof M3D.verifyModel3dContract !== "function") return;
    el.contract3dPanel.hidden = false;
    sync3dConfigInputs();
    var cfg = getActive3dConfig();
    var cRep = M3D.verifyModel3dContract(parsedModel, cfg);
    var evObj = M3D.build3dEvidenceObject(cRep);
    state.model3dContractReport = cRep;
    state.model3dEvidence = evObj;

    var stClass = cRep.status === "PASS" ? "is-pass" : (cRep.status === "WARN" ? "is-warn" : "is-fail");
    if (el.contract3dBadge) {
      el.contract3dBadge.className = "qa-badge " + stClass;
      el.contract3dBadge.textContent = cRep.status + " (오류 " + cRep.errorCount + " · 경고 " + cRep.warnCount + ")";
    }
    if (el.gate3dPill) {
      if (cRep.status === "PASS") {
        el.gate3dPill.textContent = "증거 게이트 PASS 자동 연결됨";
        el.gate3dPill.className = "wb-shard-badge";
      } else {
        el.gate3dPill.textContent = "보정 후 재검수 필요";
        el.gate3dPill.className = "wb-ev-badge";
      }
    }
    if (el.contract3dList) renderCheckList(el.contract3dList, cRep.checks);
    if (el.fix3dOut && typeof M3D.build3dContractFixPrompt === "function") {
      var proj = (CPT.workbench && typeof CPT.workbench.getProject === "function") ? CPT.workbench.getProject() : null;
      el.fix3dOut.value = M3D.build3dContractFixPrompt(cRep, proj);
    }
    if (el.fix3dBox) el.fix3dBox.hidden = cRep.status === "PASS";
    if (el.ev3dJson) el.ev3dJson.textContent = JSON.stringify(evObj, null, 2);

    if (CPT.workbench && typeof CPT.workbench.sync3dVerifierState === "function") {
      CPT.workbench.sync3dVerifierState(cfg, evObj);
    }
  }

  function apply3dVerifierConfig(rawCfg) {
    if (!rawCfg || typeof rawCfg !== "object") return;
    var tri = Number(rawCfg.triBudget);
    var minH = Number(rawCfg.minHeightM);
    var maxH = Number(rawCfg.maxHeightM);
    if (Number.isFinite(tri) && tri > 0) state.verifier3dConfig.triBudget = Math.round(tri);
    if (Number.isFinite(minH) && minH >= 0) state.verifier3dConfig.minHeightM = minH;
    if (Number.isFinite(maxH) && maxH > 0) state.verifier3dConfig.maxHeightM = maxH;
    if (typeof rawCfg.enforceSockets === "boolean") state.verifier3dConfig.enforceSockets = rawCfg.enforceSockets;
    if (Array.isArray(rawCfg.requiredSockets)) state.verifier3dConfig.requiredSockets = rawCfg.requiredSockets.slice();
    if (Array.isArray(rawCfg.requiredClips)) state.verifier3dConfig.requiredClips = rawCfg.requiredClips.slice();
    sync3dConfigInputs();
    if (state.assetKind === "model3d" && state.model3dParsed) {
      render3dContractSection(state.model3dParsed);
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
    if (el.gridSyncBtn) {
      el.gridSyncBtn.addEventListener("click", function () {
        var det = state.sheetDetectedGrid;
        if (!det || !det.likelySheet) return;
        state.sheetCols = det.cols;
        state.sheetRows = det.rows;
        state.sheetRowIndex = 0;
        state.sheetFrameIndex = 0;
        renderAll();
      });
    }
    if (el.saveOverlayBtn) {
      el.saveOverlayBtn.addEventListener("click", function () {
        if (!el.canvas2d || state.assetKind !== "image2d") return;
        render2dPreviewOnly();
        var baseName = (state.filename || "asset").replace(/\.[^.]+$/, "");
        var outName = "overlay_" + baseName + ".png";
        AP.canvasToPngBlob(el.canvas2d).then(
          function (blob) {
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url;
            a.download = outName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            setFeedbackEl(el.saveOverlayFb, outName + " 저장을 시작했어요.", "ok");
          },
          function () {
            setFeedbackEl(el.saveOverlayFb, "오버레이 이미지 저장 중 오류가 발생했어요.", "error");
          }
        );
      });
    }
    if (el.aiReqCopyBtn) {
      el.aiReqCopyBtn.addEventListener("click", function () {
        var tmpl = buildCurrentAiRequestPrompt();
        copyTextWithFallback(tmpl, el.aiHelperFb, "의도 잠금 수치 요청을 복사했어요.", el.aiInput);
      });
    }
    if (el.aiSampleBtn) {
      el.aiSampleBtn.addEventListener("click", function () {
        var sample;
        if (state.assetKind === "model3d") {
          sample = M3D.buildSampleAi3dMetricsJson(state.model3dReport);
        } else {
          var sImgData = null;
          if (state.imageCanvas) {
            try {
              sImgData = state.imageCanvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, state.imageCanvas.width, state.imageCanvas.height).data;
            } catch (_e) { sImgData = null; }
          }
          sample = AQ.buildSampleAiMetricsJson(
            state.qualityReport ? state.qualityReport.measured : null,
            {
              cols: state.sheetCols,
              rows: state.sheetRows,
              likelySheet: Boolean(state.sheetDetectedGrid && state.sheetDetectedGrid.likelySheet)
            },
            sImgData
          );
        }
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
    if (el.humanPass) el.humanPass.addEventListener("click", function () { state.humanVerdict = state.humanVerdict === "pass" ? null : "pass"; renderHumanSection(); });
    if (el.humanMismatch) el.humanMismatch.addEventListener("click", function () { state.humanVerdict = state.humanVerdict === "mismatch" ? null : "mismatch"; renderHumanSection(); });
    if (el.humanNote) el.humanNote.addEventListener("input", function () { state.humanNote = el.humanNote.value; renderHumanSection(); });
    if (el.copyFixBtn) {
      el.copyFixBtn.addEventListener("click", function () {
        if (!el.fixOutput || !el.fixOutput.value) return;
        copyTextWithFallback(el.fixOutput.value, el.fixFb, "수정 지시문을 복사했어요.", el.fixOutput);
      });
    }

    // 2D Human Annotation tool & preset controls
    function setAnnotTool(tool) {
      state.annotTool = tool;
      state.draftBox = null;
      state.draggingAnnotId = null;
      if (tool !== "off" && state.assetKind === "image2d" && state.subtab === "sheet") {
        state.subtab = "compare";
        stopAnimLoop();
        updateSubtabsUI();
      }
      setFeedbackEl(el.annotFb, "", "");
      renderHumanSection();
      render2dPreviewOnly();
    }
    if (el.annotOff) el.annotOff.addEventListener("click", function () { setAnnotTool("off"); });
    if (el.annotJoint) el.annotJoint.addEventListener("click", function () { setAnnotTool("joint"); });
    if (el.annotPoint) el.annotPoint.addEventListener("click", function () { setAnnotTool("point"); });
    if (el.annotBox) el.annotBox.addEventListener("click", function () { setAnnotTool("box"); });

    if (el.jointTemplateBtn) {
      el.jointTemplateBtn.addEventListener("click", function () {
        if (state.assetKind !== "image2d" || !state.imageCanvas) return;
        var nonJoints = state.humanAnnotations.filter(function (a) { return a.kind !== "joint"; });
        var bbox = state.qualityReport && state.qualityReport.measured ? state.qualityReport.measured.bbox : null;
        var tmpl = AQ.buildStandardJointTemplate(bbox, state.imageCanvas.width, state.imageCanvas.height);
        tmpl.forEach(function (j) { j.id = state.nextAnnotId++; });
        state.humanAnnotations = nonJoints.concat(tmpl);
        state.annotTool = "joint";
        setFeedbackEl(el.annotFb, "표준 관절 14개를 배치했어요. 각 점을 드래그해 미세 조정하세요.", "ok");
        renderHumanSection();
        render2dPreviewOnly();
      });
    }

    (AQ.HUMAN_JOINT_PRESETS || []).forEach(function (jp) {
      var btn = document.getElementById("qa-joint-" + jp.id);
      if (!btn) return;
      btn.addEventListener("click", function () {
        state.annotJointId = jp.id;
        renderHumanSection();
      });
    });

    (AQ.HUMAN_PART_PRESETS || []).forEach(function (pp) {
      var btn = document.getElementById("qa-part-" + pp.id);
      if (!btn) return;
      btn.addEventListener("click", function () {
        state.annotPartId = pp.id;
        renderHumanSection();
      });
    });

    if (el.partCustom) {
      el.partCustom.addEventListener("input", function () {
        state.annotCustomLabel = el.partCustom.value;
        renderHumanSection();
      });
    }

    if (el.annotClear) {
      el.annotClear.addEventListener("click", function () {
        state.humanAnnotations = [];
        state.draftBox = null;
        state.draggingAnnotId = null;
        setFeedbackEl(el.annotFb, "표기를 모두 지웠어요.", "ok");
        renderHumanSection();
        render2dPreviewOnly();
      });
    }

    if (el.annotSaveImg) {
      el.annotSaveImg.addEventListener("click", function () {
        if (!el.canvas2d || state.assetKind !== "image2d") return;
        render2dPreviewOnly();
        var baseName = (state.filename || "asset").replace(/\.[^.]+$/, "");
        var outName = "annotated_" + baseName + ".png";
        AP.canvasToPngBlob(el.canvas2d).then(
          function (blob) {
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url;
            a.download = outName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            setFeedbackEl(el.annotFb, outName + " 저장을 시작했어요.", "ok");
          },
          function () {
            setFeedbackEl(el.annotFb, "표기 이미지 저장 중 오류가 발생했어요.", "error");
          }
        );
      });
    }

    bind2dAnnotationEvents();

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

    if (el.continuityCopyBtn) {
      el.continuityCopyBtn.addEventListener("click", function () {
        if (!el.continuityFix || !el.continuityFix.value) return;
        copyTextWithFallback(el.continuityFix.value, el.continuityFb, "핀포인트 보정 지시문을 복사했어요.", el.continuityFix);
      });
    }
    if (el.continuityEvBtn) {
      el.continuityEvBtn.addEventListener("click", function () {
        if (!state.sheetContinuity || !CPT.workbench || typeof CPT.workbench.recordStationEvidence !== "function") return;
        var ok = state.sheetContinuity.anomalies.length === 0;
        CPT.workbench.recordStationEvidence("assets", {
          type: "pixel_continuity",
          summary: (state.filename || "sheet") + " " + state.sheetCols + "x" + state.sheetRows + " 연속성 " + (ok ? "PASS" : "이상 " + state.sheetContinuity.anomalies.length + "칸"),
          result: ok ? "PASS" : "WARN"
        });
        setFeedbackEl(el.continuityFb, "2단계 검수 증거로 기록했어요.", "ok");
      });
    }

    // v1.2 3D contract verifier controls
    function rerun3dContract() {
      sync3dConfigInputs();
      if (state.assetKind === "model3d" && state.model3dParsed) {
        render3dContractSection(state.model3dParsed);
      }
    }
    if (el.preset3dHero) el.preset3dHero.addEventListener("click", function () { state.verifier3dConfig.triBudget = 15000; rerun3dContract(); });
    if (el.preset3dMob) el.preset3dMob.addEventListener("click", function () { state.verifier3dConfig.triBudget = 5000; rerun3dContract(); });
    if (el.triBudget3d) {
      el.triBudget3d.addEventListener("input", function () {
        var v = parseInt(el.triBudget3d.value, 10);
        if (Number.isFinite(v) && v >= 100) { state.verifier3dConfig.triBudget = v; rerun3dContract(); }
      });
    }
    if (el.minH3d) {
      el.minH3d.addEventListener("input", function () {
        var v = Number(el.minH3d.value);
        if (Number.isFinite(v) && v >= 0) { state.verifier3dConfig.minHeightM = v; rerun3dContract(); }
      });
    }
    if (el.maxH3d) {
      el.maxH3d.addEventListener("input", function () {
        var v = Number(el.maxH3d.value);
        if (Number.isFinite(v) && v > 0) { state.verifier3dConfig.maxHeightM = v; rerun3dContract(); }
      });
    }
    if (el.enforceSockets3d) {
      el.enforceSockets3d.addEventListener("change", function () {
        state.verifier3dConfig.enforceSockets = Boolean(el.enforceSockets3d.checked);
        rerun3dContract();
      });
    }
    if (el.reqSockets3d) {
      el.reqSockets3d.addEventListener("input", function () {
        state.verifier3dConfig.requiredSockets = el.reqSockets3d.value.split(/[\r\n,;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        rerun3dContract();
      });
    }
    if (el.reqClips3d) {
      el.reqClips3d.addEventListener("input", function () {
        state.verifier3dConfig.requiredClips = el.reqClips3d.value.split(/[\r\n,;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        rerun3dContract();
      });
    }
    if (el.record3dEvBtn) {
      el.record3dEvBtn.addEventListener("click", function () {
        if (!state.model3dEvidence || !CPT.workbench || typeof CPT.workbench.recordStationEvidence !== "function") return;
        CPT.workbench.recordStationEvidence("assets", state.model3dEvidence);
        setFeedbackEl(el.copy3dFixFb, "2단계 검수 증거로 기록했어요.", "ok");
      });
    }
    if (el.copy3dFixBtn) {
      el.copy3dFixBtn.addEventListener("click", function () {
        if (!el.fix3dOut || !el.fix3dOut.value) return;
        copyTextWithFallback(el.fix3dOut.value, el.copy3dFixFb, "3D 보정 지시문을 복사했어요.", el.fix3dOut);
      });
    }

    bind3dTurntable();
  }

  function bind2dAnnotationEvents() {
    var c = el.canvas2d;
    if (!c) return;
    var boxStart = null;

    function toCanvasXY(ev) {
      var rect = c.getBoundingClientRect();
      var rw = rect.width || c.width;
      var rh = rect.height || c.height;
      return {
        x: (ev.clientX - rect.left) * (c.width / rw),
        y: (ev.clientY - rect.top) * (c.height / rh)
      };
    }

    function findHitDot(cx, cy) {
      var pr = state.last2dPreviewRect;
      if (!pr || !pr.drawW || !pr.drawH || !state.imageCanvas) return null;
      var aw = state.imageCanvas.width;
      var ah = state.imageCanvas.height;
      var best = null;
      var bestDist = 14;
      for (var i = state.humanAnnotations.length - 1; i >= 0; i--) {
        var item = state.humanAnnotations[i];
        if (!item || item.kind !== state.annotTool) continue;
        var sx = pr.dx + (item.x / aw) * pr.drawW;
        var sy = pr.dy + (item.y / ah) * pr.drawH;
        var d = Math.hypot(cx - sx, cy - sy);
        if (d <= bestDist) {
          bestDist = d;
          best = item;
        }
      }
      return best;
    }

    c.addEventListener("pointerdown", function (ev) {
      if (state.assetKind !== "image2d" || state.annotTool === "off" || state.subtab === "sheet" || !state.imageCanvas) return;
      var pt = toCanvasXY(ev);
      var pr = state.last2dPreviewRect;
      var aw = state.imageCanvas.width;
      var ah = state.imageCanvas.height;

      if (state.annotTool === "joint" || state.annotTool === "point") {
        var hit = findHitDot(pt.x, pt.y);
        if (hit) {
          state.draggingAnnotId = hit.id;
          if (c.setPointerCapture) {
            try { c.setPointerCapture(ev.pointerId); } catch (_e) { /* ignore */ }
          }
          return;
        }
        var mapped = AQ.mapStagePointToAsset(pt.x, pt.y, pr, aw, ah);
        if (!mapped) return;

        if (state.annotTool === "joint") {
          var jp = getJointPresetById(state.annotJointId);
          var existingIdx = -1;
          for (var i = 0; i < state.humanAnnotations.length; i++) {
            if (state.humanAnnotations[i].kind === "joint" && state.humanAnnotations[i].jointId === jp.id) {
              existingIdx = i;
              break;
            }
          }
          if (existingIdx !== -1) {
            state.humanAnnotations[existingIdx].x = mapped.x;
            state.humanAnnotations[existingIdx].y = mapped.y;
            state.humanAnnotations[existingIdx].nx = mapped.nx;
            state.humanAnnotations[existingIdx].ny = mapped.ny;
          } else {
            state.humanAnnotations.push({
              id: state.nextAnnotId++,
              kind: "joint",
              jointId: jp.id,
              label: jp.label,
              x: mapped.x,
              y: mapped.y,
              nx: mapped.nx,
              ny: mapped.ny
            });
          }
          // Auto-advance to next unplaced joint
          var placed = {};
          state.humanAnnotations.forEach(function (a) { if (a.kind === "joint") placed[a.jointId] = true; });
          var presets = AQ.HUMAN_JOINT_PRESETS || [];
          for (var pi = 0; pi < presets.length; pi++) {
            if (!placed[presets[pi].id]) { state.annotJointId = presets[pi].id; break; }
          }
        } else {
          state.humanAnnotations.push({
            id: state.nextAnnotId++,
            kind: "point",
            partId: state.annotPartId,
            label: getActivePartLabel(),
            x: mapped.x,
            y: mapped.y,
            nx: mapped.nx,
            ny: mapped.ny
          });
        }
        setFeedbackEl(el.annotFb, "", "");
        renderHumanSection();
        render2dPreviewOnly();
        return;
      }

      if (state.annotTool === "box") {
        boxStart = pt;
        state.draftBox = null;
        if (c.setPointerCapture) {
          try { c.setPointerCapture(ev.pointerId); } catch (_e2) { /* ignore */ }
        }
      }
    });

    c.addEventListener("pointermove", function (ev) {
      if (state.assetKind !== "image2d" || !state.imageCanvas) return;
      var pt = toCanvasXY(ev);
      var pr = state.last2dPreviewRect;
      var aw = state.imageCanvas.width;
      var ah = state.imageCanvas.height;

      if (state.draggingAnnotId !== null) {
        var mapped = AQ.mapStagePointToAsset(pt.x, pt.y, pr, aw, ah);
        if (!mapped) return;
        for (var i = 0; i < state.humanAnnotations.length; i++) {
          if (state.humanAnnotations[i].id === state.draggingAnnotId) {
            state.humanAnnotations[i].x = mapped.x;
            state.humanAnnotations[i].y = mapped.y;
            state.humanAnnotations[i].nx = mapped.nx;
            state.humanAnnotations[i].ny = mapped.ny;
            break;
          }
        }
        renderHumanSection();
        render2dPreviewOnly();
        return;
      }

      if (boxStart && state.annotTool === "box") {
        var b = AQ.mapStageBoxToAsset(boxStart.x, boxStart.y, pt.x, pt.y, pr, aw, ah);
        state.draftBox = b ? Object.assign({ label: getActivePartLabel() }, b) : null;
        render2dPreviewOnly();
      }
    });

    ["pointerup", "pointercancel"].forEach(function (name) {
      c.addEventListener(name, function () {
        if (state.draggingAnnotId !== null) {
          state.draggingAnnotId = null;
          return;
        }
        if (boxStart) {
          if (state.draftBox) {
            state.humanAnnotations.push({
              id: state.nextAnnotId++,
              kind: "box",
              partId: state.annotPartId,
              label: state.draftBox.label || getActivePartLabel(),
              x: state.draftBox.x,
              y: state.draftBox.y,
              w: state.draftBox.w,
              h: state.draftBox.h,
              nx: state.draftBox.nx,
              ny: state.draftBox.ny,
              nw: state.draftBox.nw,
              nh: state.draftBox.nh
            });
            setFeedbackEl(el.annotFb, "", "");
          }
          boxStart = null;
          state.draftBox = null;
          renderHumanSection();
          render2dPreviewOnly();
        }
      });
    });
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
    getModel3dContractReport: function () { return state.model3dContractReport; },
    getModel3dEvidence: function () { return state.model3dEvidence; },
    apply3dVerifierConfig: apply3dVerifierConfig,
    getAiComparison: function () { return state.aiComparison; },
    getSheetReport: function () { return state.sheetReport; },
    getSheetContinuity: function () { return state.sheetContinuity; },
    getHumanAnnotations: function () { return state.humanAnnotations.slice(); },
    buildCurrentAiRequestPrompt: buildCurrentAiRequestPrompt,
    exportAnnotatedPngBlob: function () {
      if (!el.canvas2d || state.assetKind !== "image2d") return Promise.reject(new Error("2D 이미지가 없습니다."));
      render2dPreviewOnly();
      return AP.canvasToPngBlob(el.canvas2d);
    },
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
