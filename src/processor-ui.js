(function () {
  "use strict";

  var CPT = window.CPT;
  if (!CPT || !CPT.assetProcessor || !CPT.imageInspector) {
    return;
  }

  var AP = CPT.assetProcessor;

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
    presetTrellis: document.getElementById("proc-preset-trellis"),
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
    downloadFeedback: document.getElementById("proc-download-feedback")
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
    preset: "trellis_1024", // "trellis_1024" | "sprite_2d" | "original"
    spriteSize: 128,
    align: "bottom-center",
    pixelateEnabled: false,
    pixelHeight: 64,
    savePixelated: false,
    bgMode: "checker", // "checker" | "dark" | "concrete" | "day" | "custom"
    customBgImage: null,
    scalePercent: 100,
    eyedropperMode: false,
    lastResult: null,
    lastPreviewRect: { dx: 0, dy: 0, drawW: 0, drawH: 0 }
  };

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

  function setDownloadFeedback(text, kind) {
    if (!el.downloadFeedback) return;
    el.downloadFeedback.textContent = text || "";
    el.downloadFeedback.className = "copy-feedback" + (kind ? " is-" + kind : "");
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
    if (isProc) {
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
      [el.presetTrellis, "trellis_1024"],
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

    state.lastPreviewRect = AP.renderPreviewStage(el.previewCanvas, previewAsset, {
      bgMode: state.bgMode,
      customBgImage: state.customBgImage,
      scalePercent: state.scalePercent,
      pixelated: state.pixelateEnabled,
      showBounds: state.bgMode === "checker" && !state.customBgImage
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
      [el.presetTrellis, "trellis_1024"],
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
      state.bgMode = "checker";
      renderAll();
    });
    el.previewScale.addEventListener("input", function () {
      state.scalePercent = Number(el.previewScale.value) || 100;
      renderAll();
    });

    el.downloadBtn.addEventListener("click", downloadPng);
    bindCanvasEyedropper();
  }

  window.CPT.processor = {
    switchTab: switchTab,
    isActiveTab: function () { return state.activeTab === "processor"; },
    loadFile: loadFile,
    loadFromDataUrl: loadFromDataUrl,
    syncPullPromptButton: syncPullPromptButton,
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
