(function () {
  "use strict";

  var CPT = window.CPT;
  if (!CPT || !CPT.state || !CPT.parser || !CPT.rules || !CPT.assembler || !CPT.imageInspector || !CPT.analysisCache || !CPT.storage) {
    return;
  }

  var SESSION_NOTE_OFF = "이 탭 안에서만 보관돼요 · 새로고침하면 사라져요 · 외부 전송 없음";
  var SESSION_NOTE_ON = "이 브라우저에 임시 저장 중 · 외부 전송 없음";

  var store = CPT.state.createStore();
  var cache = CPT.analysisCache.createAnalysisCache({ maxEntries: 32 });
  var isHydrating = false;

  var ROLE_LABELS = {
    original: "원본",
    approved: "승인본",
    candidate: "후보",
    defect: "수정 대상"
  };

  var el = {
    dropZone: document.getElementById("drop-zone"),
    fileInput: document.getElementById("file-input"),
    uploadStatus: document.getElementById("upload-status"),
    assetTray: document.getElementById("asset-tray"),
    assetList: document.getElementById("asset-list"),
    requestInput: document.getElementById("request-input"),
    applyBtn: document.getElementById("apply-btn"),
    undoBtn: document.getElementById("undo-btn"),
    resetBtn: document.getElementById("reset-btn"),
    sessionNote: document.getElementById("session-note"),
    storageToggle: document.getElementById("storage-toggle"),
    storageStatus: document.getElementById("storage-status"),
    ctxViewpoint: document.getElementById("ctx-viewpoint"),
    ctxSlots: document.getElementById("ctx-slots"),
    ctxEquipment: document.getElementById("ctx-equipment"),
    ctxBg: document.getElementById("ctx-bg"),
    resultBadge: document.getElementById("result-badge"),
    emptyResult: document.getElementById("empty-result"),
    needsDesignBox: document.getElementById("needs-design-box"),
    needsDesignText: document.getElementById("needs-design-text"),
    resultContent: document.getElementById("result-content"),
    resultSummary: document.getElementById("result-summary"),
    resultScopeTags: document.getElementById("result-scope-tags"),
    clarificationBox: document.getElementById("clarification-box"),
    clarificationQuestion: document.getElementById("clarification-question"),
    clarificationOptions: document.getElementById("clarification-options"),
    multiviewWarn: document.getElementById("multiview-warn"),
    attachmentPanel: document.getElementById("attachment-panel"),
    attachmentHeading: document.getElementById("attachment-heading"),
    attachmentList: document.getElementById("attachment-list"),
    copyBtn: document.getElementById("copy-btn"),
    copyFeedback: document.getElementById("copy-feedback"),
    promptDetails: document.getElementById("prompt-details"),
    promptOutput: document.getElementById("prompt-output"),
    factsContent: document.getElementById("facts-content"),
    resultPanel: document.getElementById("result-panel"),
    stepInd1: document.getElementById("step-ind-1"),
    stepInd2: document.getElementById("step-ind-2"),
    stepInd3: document.getElementById("step-ind-3"),
    actApprove: document.getElementById("act-approve"),
    sendToProcBtn: document.getElementById("send-to-processor-btn"),
    actAuto: document.getElementById("act-auto"),
    actIdle: document.getElementById("act-idle"),
    actWalk: document.getElementById("act-walk"),
    actEdit: document.getElementById("act-edit"),
    actDiag: document.getElementById("act-diag"),
    act3dFront: document.getElementById("act-3d-front"),
    act3dMultiview: document.getElementById("act-3d-multiview"),
    actEquip: document.getElementById("act-equip"),
    equipUsageBar: document.getElementById("equip-usage-bar"),
    equipUsage3d: document.getElementById("equip-usage-3d"),
    equipUsage2d: document.getElementById("equip-usage-2d")
  };

  var lastAssembled = null;
  var lastPlan = null;
  var isComposing = false;
  var confirmFlashTimer = null;
  var resultStage = "preview"; // "preview" | "confirmed" | "copied"

  function setNotice(targetEl, text, kind) {
    if (!targetEl) return;
    if (!text) {
      targetEl.textContent = "";
      targetEl.hidden = true;
      targetEl.className = "inline-notice";
      return;
    }
    targetEl.textContent = text;
    targetEl.hidden = false;
    targetEl.className = "inline-notice" + (kind ? " is-" + kind : "");
  }

  function setCopyFeedback(text, kind) {
    if (!el.copyFeedback) return;
    el.copyFeedback.textContent = text || "";
    el.copyFeedback.className = "copy-feedback" + (kind ? " is-" + kind : "");
  }

  function clearChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function getAssetRole(snapshot, assetId) {
    if (snapshot.approvedAssetId === assetId) return "approved";
    if (snapshot.defectTargetAssetId === assetId) return "defect";
    if (snapshot.originalAssetId === assetId) return "original";
    return "candidate";
  }

  function formatAssetMeta(asset) {
    var dim = asset.width && asset.height ? asset.width + "×" + asset.height + "px" : "크기 미확인";
    var alpha;
    if (asset.alpha && asset.alpha.status === "INSPECTED") {
      if (asset.alpha.hasSemiTransparent) alpha = "반투명 포함";
      else if (asset.alpha.hasFullyTransparent) alpha = "투명 픽셀 있음";
      else alpha = "불투명";
    } else if (asset.hasAlphaChannel === true) {
      alpha = "알파 채널 있음(미검사)";
    } else if (asset.hasAlphaChannel === false) {
      alpha = "알파 채널 없음";
    } else {
      alpha = "투명도 미검사";
    }
    return dim + " · " + alpha;
  }

  function renderAssets(snapshot) {
    clearChildren(el.assetList);
    if (!snapshot.assetOrder || snapshot.assetOrder.length === 0) {
      el.assetTray.hidden = true;
      return;
    }
    el.assetTray.hidden = false;

    snapshot.assetOrder.forEach(function (id) {
      var asset = snapshot.assets[id];
      if (!asset) return;

      var li = document.createElement("li");
      li.className = "asset-item";

      var img = document.createElement("img");
      img.className = "asset-thumb";
      img.src = asset.previewUrl;
      img.alt = ROLE_LABELS[getAssetRole(snapshot, id)] + " 미리보기";
      li.appendChild(img);

      var info = document.createElement("div");
      info.className = "asset-info";

      var nameRow = document.createElement("div");
      nameRow.className = "asset-name";
      nameRow.textContent = asset.displayName;
      if (snapshot.approvedAssetId === id) {
        var badge = document.createElement("span");
        badge.className = "role-badge-approved";
        badge.textContent = "기준";
        nameRow.appendChild(badge);
      }
      info.appendChild(nameRow);

      var meta = document.createElement("div");
      meta.className = "asset-meta";
      meta.textContent = formatAssetMeta(asset);
      info.appendChild(meta);

      var controls = document.createElement("div");
      controls.className = "asset-controls";

      var roleSelect = document.createElement("select");
      roleSelect.className = "role-select";
      roleSelect.setAttribute("aria-label", "그림 역할 선택");
      CPT.state.ASSET_ROLES.forEach(function (roleKey) {
        var opt = document.createElement("option");
        opt.value = roleKey;
        opt.textContent = ROLE_LABELS[roleKey];
        if (getAssetRole(snapshot, id) === roleKey) {
          opt.selected = true;
        }
        roleSelect.appendChild(opt);
      });
      roleSelect.addEventListener("change", function () {
        setCopyFeedback("", "");
        store.setAssetRole(id, roleSelect.value);
      });
      controls.appendChild(roleSelect);

      var removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-remove";
      removeBtn.textContent = "빼기";
      removeBtn.setAttribute("aria-label", asset.displayName + " 빼기");
      removeBtn.addEventListener("click", function () {
        setCopyFeedback("", "");
        store.removeAsset(id);
      });
      controls.appendChild(removeBtn);

      info.appendChild(controls);
      li.appendChild(info);
      el.assetList.appendChild(li);
    });
  }

  function renderAttachments(plan) {
    clearChildren(el.attachmentList);
    if (!plan || !plan.attachments || plan.attachments.length === 0) {
      el.attachmentPanel.hidden = true;
      return;
    }

    el.attachmentPanel.hidden = false;
    var isOptional = plan.requiredAttachmentCount === 0;
    el.attachmentHeading.textContent = isOptional
      ? "필요할 때만 함께 첨부할 그림 (선택)"
      : "AI 대화에 함께 첨부할 그림 (" + plan.requiredAttachmentCount + "장)";

    plan.attachments.forEach(function (att) {
      var li = document.createElement("li");
      li.className = "attachment-item";

      var orderNum = document.createElement("span");
      orderNum.className = "attachment-order";
      orderNum.textContent = String(att.order);
      li.appendChild(orderNum);

      if (att.asset && att.asset.previewUrl) {
        var thumb = document.createElement("img");
        thumb.className = "attachment-thumb";
        thumb.src = att.asset.previewUrl;
        thumb.alt = att.label + " 썸네일";
        li.appendChild(thumb);
      }

      var textWrap = document.createElement("div");
      textWrap.className = "attachment-text";

      var labelEl = document.createElement("span");
      labelEl.className = "attachment-label";
      labelEl.textContent = att.label;
      textWrap.appendChild(labelEl);

      var subEl = document.createElement("span");
      subEl.className = "attachment-sub";
      var subBits = [];
      if (att.asset && att.asset.displayName) subBits.push(att.asset.displayName);
      if (att.role === "defect" && plan.targetFormat === "sheet" && plan.frameIndex !== null) {
        subBits.push("왼쪽에서 " + plan.frameIndex + "번째 칸");
      }
      subEl.textContent = subBits.join(" · ");
      textWrap.appendChild(subEl);

      li.appendChild(textWrap);
      el.attachmentList.appendChild(li);
    });
  }

  function renderFacts(facts) {
    clearChildren(el.factsContent);
    if (!facts) return;

    var sections = [
      { title: "확인한 요청 조건", items: facts.confirmed },
      { title: "파일에서 직접 측정한 정보", items: facts.measured },
      { title: "제안", items: facts.proposals },
      { title: "미확인 (추정하지 않음)", items: facts.unknowns }
    ];

    sections.forEach(function (sec) {
      if (!sec.items || sec.items.length === 0) return;
      var wrap = document.createElement("div");
      wrap.className = "facts-group";

      var title = document.createElement("strong");
      title.textContent = sec.title;
      wrap.appendChild(title);

      var ul = document.createElement("ul");
      sec.items.forEach(function (text) {
        var li = document.createElement("li");
        li.textContent = text;
        ul.appendChild(li);
      });
      wrap.appendChild(ul);
      el.factsContent.appendChild(wrap);
    });
  }

  function renderClarification(plan) {
    clearChildren(el.clarificationOptions);
    if (!plan || !plan.clarification) {
      el.clarificationBox.hidden = true;
      return;
    }

    el.clarificationBox.hidden = false;
    el.clarificationQuestion.textContent = plan.clarification.question;

    plan.clarification.options.forEach(function (opt) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-secondary btn-sm";
      btn.textContent = opt.label;
      btn.addEventListener("click", function () {
        store.setAssetRole(opt.assetId, "defect");
        store.setClarificationChoice(opt.assetId);
      });
      el.clarificationOptions.appendChild(btn);
    });
  }

  function updateStorageHeaderUI(enabled) {
    if (el.storageToggle) {
      el.storageToggle.checked = Boolean(enabled);
    }
    if (el.sessionNote) {
      el.sessionNote.textContent = enabled ? SESSION_NOTE_ON : SESSION_NOTE_OFF;
    }
  }

  function persistIfEnabled(snapshot) {
    if (isHydrating || !CPT.storage.isEnabled()) return;
    var res = CPT.storage.saveSnapshot(snapshot);
    if (res.imagesOmitted) {
      setNotice(
        el.storageStatus,
        "이미지는 용량이 커서 새로고침 후 다시 첨부해 주세요. (입력 글과 설정은 임시 저장했어요)",
        "warn"
      );
    } else if (!res.saved && res.reason === "WRITE_FAILED") {
      setNotice(
        el.storageStatus,
        "브라우저 저장 공간에 기록하지 못했어요. 현재 탭 작업은 계속 사용할 수 있어요.",
        "warn"
      );
    } else {
      setNotice(el.storageStatus, "", "");
    }
  }

  function renderScopeTags(plan) {
    clearChildren(el.resultScopeTags);
    if (!plan) return;
    var tags = [];
    if (plan.intent === "base_design") tags.push("기준 그림");
    else if (plan.intent === "idle") tags.push("대기 동작");
    else if (plan.intent === "walk") tags.push("이동·걷기");
    else if (plan.intent === "local_edit") tags.push("부분 수정");
    else if (plan.intent === "game_diagnosis") tags.push("게임 원인 진단");
    else if (plan.intent === "method_advice") tags.push("제작 방법");
    else if (plan.intent === "pose_3d_front") tags.push("3D 정면 A-포즈");
    else if (plan.intent === "pose_3d_multiview") tags.push("멀티뷰 옆·뒷모습");
    else if (plan.intent === "standalone_equip") {
      tags.push("단독 장비 파츠");
      tags.push(plan.equipUsage === "2d" ? "2D 오버레이용" : "3D .glb용");
    }

    if (plan.frameIndex !== null) tags.push(plan.frameIndex + "번 프레임");
    if (plan.frameCount !== null) tags.push(plan.frameCount + "장");
    if (plan.part) tags.push(plan.part);
    if (plan.weapon === "two_handed_rifle") tags.push("양손 소총 유지");
    else if (plan.weapon === "none") tags.push("장비 없음");
    if (plan.bodyType === "floating") tags.push("부유 구조");

    tags.forEach(function (t) {
      var span = document.createElement("span");
      span.className = "scope-tag";
      span.textContent = t;
      el.resultScopeTags.appendChild(span);
    });
  }

  function updateWorkflowSteps(hasDesign, isReady) {
    if (!el.stepInd1 || !el.stepInd2 || !el.stepInd3) return;
    [el.stepInd1, el.stepInd2, el.stepInd3].forEach(function (item) {
      item.classList.remove("is-current", "is-done");
    });

    if (!hasDesign) {
      el.stepInd1.classList.add("is-current");
      return;
    }

    el.stepInd1.classList.add("is-done");
    if (isReady && (resultStage === "confirmed" || resultStage === "copied")) {
      el.stepInd2.classList.add("is-done");
      el.stepInd3.classList.add(resultStage === "copied" ? "is-done" : "is-current");
    } else if (isReady) {
      el.stepInd2.classList.add("is-current");
      el.stepInd3.classList.add("is-current");
    } else {
      el.stepInd2.classList.add("is-current");
    }
  }

  function updateResultBadge(ready) {
    if (!el.resultBadge) return;
    if (!ready) {
      el.resultBadge.hidden = true;
      el.resultBadge.className = "status-badge";
      return;
    }
    el.resultBadge.hidden = false;
    if (resultStage === "copied") {
      el.resultBadge.textContent = "복사 완료";
      el.resultBadge.className = "status-badge is-confirmed";
    } else if (resultStage === "confirmed") {
      el.resultBadge.textContent = "지시문 확정됨";
      el.resultBadge.className = "status-badge is-confirmed";
    } else {
      el.resultBadge.textContent = "자동 미리보기";
      el.resultBadge.className = "status-badge is-preview";
    }
  }

  function flashResultPanel() {
    if (!el.resultPanel) return;
    el.resultPanel.classList.remove("is-confirmed");
    // Force reflow so rapid consecutive clicks restart highlight transition.
    void el.resultPanel.offsetWidth;
    el.resultPanel.classList.add("is-confirmed");
    if (confirmFlashTimer) clearTimeout(confirmFlashTimer);
    confirmFlashTimer = setTimeout(function () {
      if (el.resultPanel) el.resultPanel.classList.remove("is-confirmed");
    }, 1200);
  }

  function updateContextActionButtons(snapshot, plan) {
    var hasImages = snapshot.assetOrder && snapshot.assetOrder.length > 0;
    var canApprove = hasImages && snapshot.approvedAssetId !== (snapshot.defectTargetAssetId || snapshot.candidateAssetIds[snapshot.candidateAssetIds.length - 1] || snapshot.originalAssetId);
    el.actApprove.hidden = !hasImages;
    el.actApprove.disabled = !canApprove;
    el.actApprove.textContent = snapshot.approvedAssetId && snapshot.candidateAssetIds.length === 0 && !snapshot.defectTargetAssetId
      ? "기준 확정됨"
      : "기준으로 확정";
    if (el.sendToProcBtn) {
      el.sendToProcBtn.hidden = !hasImages;
    }
    if (CPT.processor && typeof CPT.processor.syncPullPromptButton === "function") {
      CPT.processor.syncPullPromptButton();
    }
    if (CPT.processor && typeof CPT.processor.syncHandoff === "function") {
      CPT.processor.syncHandoff();
    }

    var activeMode = snapshot.activeMode || "auto";
    if (el.actAuto) {
      el.actAuto.classList.toggle("is-active", activeMode === "auto");
    }

    var activeIntent = activeMode === "auto" ? null : (plan ? plan.intent : activeMode);
    var map = [
      [el.actIdle, "idle"],
      [el.actWalk, "walk"],
      [el.actEdit, "local_edit"],
      [el.actDiag, "game_diagnosis"],
      [el.act3dFront, "pose_3d_front"],
      [el.act3dMultiview, "pose_3d_multiview"],
      [el.actEquip, "standalone_equip"]
    ];
    map.forEach(function (pair) {
      if (!pair[0]) return;
      if (pair[1] === activeIntent) {
        pair[0].classList.add("is-active");
      } else {
        pair[0].classList.remove("is-active");
      }
    });

    var effectiveIntent = plan ? plan.intent : activeMode;
    if (el.equipUsageBar) {
      var showEquipBar = effectiveIntent === "standalone_equip";
      el.equipUsageBar.hidden = !showEquipBar;
      var resolvedUsage = (plan && plan.equipUsage) || snapshot.equipUsage || "3d";
      var is2d = resolvedUsage === "2d";
      if (el.equipUsage3d) {
        el.equipUsage3d.classList.toggle("is-active", !is2d);
        el.equipUsage3d.setAttribute("aria-pressed", String(!is2d));
      }
      if (el.equipUsage2d) {
        el.equipUsage2d.classList.toggle("is-active", is2d);
        el.equipUsage2d.setAttribute("aria-pressed", String(is2d));
      }
    }
  }

  function renderProjectInputs(snapshot) {
    var ctx = snapshot.projectContext || {};
    if (document.activeElement !== el.ctxViewpoint) el.ctxViewpoint.value = ctx.viewpoint || "";
    if (document.activeElement !== el.ctxSlots) el.ctxSlots.value = ctx.slotCount || "";
    if (document.activeElement !== el.ctxEquipment) el.ctxEquipment.value = ctx.equipmentNote || "";
    el.ctxBg.checked = Boolean(ctx.backgroundProvided);
  }

  function render(snapshot) {
    if (document.activeElement !== el.requestInput && el.requestInput.value !== snapshot.currentInputText) {
      el.requestInput.value = snapshot.currentInputText;
    }

    el.undoBtn.disabled = !store.canUndo();
    renderAssets(snapshot);
    renderProjectInputs(snapshot);

    var hasImage = Boolean(snapshot.assetOrder && snapshot.assetOrder.length > 0);
    var hasOrigDesc = Boolean(snapshot.originalDescription && snapshot.originalDescription.trim());
    var hasInput = Boolean(snapshot.currentInputText && snapshot.currentInputText.trim());
    var hasExplicitMode = snapshot.activeMode && snapshot.activeMode !== "auto";

    if (!hasImage && !hasOrigDesc && !hasInput && !hasExplicitMode) {
      lastPlan = null;
      lastAssembled = null;
      resultStage = "preview";
      updateResultBadge(false);
      updateWorkflowSteps(false, false);
      el.emptyResult.hidden = false;
      el.needsDesignBox.hidden = true;
      el.resultContent.hidden = true;
      if (el.multiviewWarn) el.multiviewWarn.hidden = true;
      el.promptOutput.value = "";
      updateContextActionButtons(snapshot, null);
      persistIfEnabled(snapshot);
      return;
    }

    var parsed = CPT.parser.parseRequest(snapshot.currentInputText, {
      hasImage: hasImage,
      hasOriginalDesc: hasOrigDesc,
      activeMode: snapshot.activeMode
    });
    var plan = CPT.rules.resolvePlan(snapshot, parsed);
    var assembled = CPT.assembler.assemblePrompt(plan);
    lastPlan = plan;
    lastAssembled = assembled;

    el.emptyResult.hidden = true;

    if (!assembled.ready) {
      resultStage = "preview";
      updateResultBadge(false);
      updateWorkflowSteps(false, false);
      el.needsDesignBox.hidden = false;
      el.needsDesignText.textContent = assembled.summary;
      el.resultContent.hidden = true;
      if (el.multiviewWarn) el.multiviewWarn.hidden = true;
      el.promptOutput.value = "";
      updateContextActionButtons(snapshot, plan);
      persistIfEnabled(snapshot);
      return;
    }

    el.needsDesignBox.hidden = true;
    el.resultContent.hidden = false;
    updateResultBadge(true);
    updateWorkflowSteps(true, true);
    el.resultSummary.textContent = assembled.summary;
    if (el.multiviewWarn) {
      el.multiviewWarn.hidden = !(plan.intent === "pose_3d_multiview" && plan.missingFrontReference);
    }
    renderScopeTags(plan);
    renderClarification(plan);
    renderAttachments(plan);
    renderFacts(plan.facts);
    el.promptOutput.value = assembled.promptText;
    updateContextActionButtons(snapshot, plan);
    persistIfEnabled(snapshot);
  }

  function commitCurrentTask() {
    if (lastPlan && lastPlan.status === "READY" && lastPlan.taskSummary) {
      store.commitTask(lastPlan.taskSummary);
      persistIfEnabled(store.getSnapshot());
    }
  }

  function handleFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    var file = fileList[0];
    if (/\.(glb|gltf)$/i.test(String(file.name || "")) && CPT.tabs && CPT.diagnostics && typeof CPT.diagnostics.loadFile === "function") {
      CPT.tabs.switchTab("diagnostics");
      CPT.diagnostics.loadFile(file);
      return;
    }
    var seq = store.nextUploadSeq();
    var sessionId = store.getSessionId();
    setNotice(el.uploadStatus, "그림을 확인하는 중이에요...", "");
    setCopyFeedback("", "");

    var inspectOpts = {
      cache: cache
    };
    var activeHooks = window.__CPT_TEST_HOOKS__;
    if (activeHooks && typeof activeHooks.getDelayMs === "function") {
      inspectOpts.getDelayMs = activeHooks.getDelayMs;
    }

    CPT.imageInspector.inspectImageFile(file, inspectOpts).then(
      function (meta) {
        if (!store.isCurrentUpload(seq, sessionId)) {
          // Stale decode finished after newer upload, undo, or reset — discard safely.
          return;
        }
        var snap = store.getSnapshot();
        var preferredRole;
        if (!snap.originalAssetId) {
          preferredRole = "original";
        } else if (snap.activeMode === "local_edit" || (lastPlan && lastPlan.intent === "local_edit")) {
          preferredRole = "defect";
        } else if (snap.approvedAssetId) {
          // New image pasted during ongoing work after baseline approval defaults to candidate (or defect if edit prompt active)
          preferredRole = "candidate";
        } else {
          preferredRole = "candidate";
        }

        store.addAsset(meta, preferredRole);
        var roleLabel = ROLE_LABELS[preferredRole];
        setNotice(el.uploadStatus, "그림을 '" + roleLabel + "'으로 넣었어요. 원본은 바꾸지 않았어요.", "ok");
      },
      function (err) {
        if (!store.isCurrentUpload(seq, sessionId)) {
          return;
        }
        var msg = err && err.message ? err.message : "그림 파일을 읽을 수 없어요. 기존 그림은 그대로 유지됩니다.";
        setNotice(el.uploadStatus, msg + " (기존 기준은 그대로 유지했어요)", "error");
      }
    );
  }

  function selectPromptForManualCopy() {
    el.promptDetails.open = true;
    try {
      el.promptOutput.focus();
      el.promptOutput.select();
      if (typeof el.promptOutput.setSelectionRange === "function") {
        el.promptOutput.setSelectionRange(0, el.promptOutput.value.length);
      }
    } catch (_e) {
      // Ignore selection error
    }
  }

  function copyPrompt() {
    if (!lastAssembled || !lastAssembled.ready || !lastAssembled.promptText) {
      return;
    }
    commitCurrentTask();
    var text = lastAssembled.promptText;

    var onSuccess = function () {
      resultStage = "copied";
      updateResultBadge(true);
      updateWorkflowSteps(true, true);
      setCopyFeedback("지시문을 복사했어요.", "ok");
    };
    var onFail = function () {
      selectPromptForManualCopy();
      setCopyFeedback("자동 복사가 막혔어요. 선택된 원문을 Ctrl+C로 복사해 주세요.", "warn");
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(onSuccess, function () {
        // Do NOT claim success if execCommand fails either.
        if (tryExecCommandCopy(text)) {
          onSuccess();
        } else {
          onFail();
        }
      });
    } else if (tryExecCommandCopy(text)) {
      onSuccess();
    } else {
      onFail();
    }
  }

  function tryExecCommandCopy(text) {
    var activeHooks = window.__CPT_TEST_HOOKS__;
    if (activeHooks && activeHooks.forceClipboardDeny) {
      return false;
    }
    try {
      var prevOpen = el.promptDetails.open;
      el.promptDetails.open = true;
      el.promptOutput.value = text;
      el.promptOutput.focus();
      el.promptOutput.select();
      var ok = typeof document.execCommand === "function" && document.execCommand("copy");
      if (!ok) {
        return false;
      }
      if (!prevOpen) {
        el.promptDetails.open = false;
      }
      return true;
    } catch (_err) {
      return false;
    }
  }

  function bindEvents() {
    store.subscribe(render);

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
      if (el.fileInput.files && el.fileInput.files.length > 0) {
        handleFiles(el.fileInput.files);
      }
    });

    ["dragenter", "dragover"].forEach(function (eventName) {
      el.dropZone.addEventListener(eventName, function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        el.dropZone.classList.add("is-dragover");
      });
    });

    ["dragleave", "drop"].forEach(function (eventName) {
      el.dropZone.addEventListener(eventName, function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        el.dropZone.classList.remove("is-dragover");
      });
    });

    el.dropZone.addEventListener("drop", function (ev) {
      var dt = ev.dataTransfer;
      if (dt && dt.files && dt.files.length > 0) {
        handleFiles(dt.files);
      }
    });

    // Global image paste handler — NEVER hijacks normal text paste!
    document.addEventListener("paste", function (ev) {
      var cd = ev.clipboardData;
      if (!cd || !cd.items) return;

      var imageFiles = [];
      for (var i = 0; i < cd.items.length; i++) {
        var item = cd.items[i];
        if (item.kind === "file" && item.type && item.type.indexOf("image/") === 0) {
          var f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }

      if (imageFiles.length > 0) {
        ev.preventDefault();
        if (CPT.diagnostics && typeof CPT.diagnostics.isActiveTab === "function" && CPT.diagnostics.isActiveTab()) {
          CPT.diagnostics.loadFile(imageFiles[0]);
        } else if (CPT.processor && typeof CPT.processor.isActiveTab === "function" && CPT.processor.isActiveTab()) {
          CPT.processor.loadFile(imageFiles[0]);
        } else {
          handleFiles(imageFiles);
        }
      }
      // If no image item is present, let default text paste proceed untouched.
    });

    el.requestInput.addEventListener("compositionstart", function () {
      isComposing = true;
    });
    el.requestInput.addEventListener("compositionend", function () {
      isComposing = false;
      store.setInputText(el.requestInput.value, false);
    });
    el.requestInput.addEventListener("input", function () {
      resultStage = "preview";
      setCopyFeedback("", "");
      if (!isComposing) {
        store.setInputText(el.requestInput.value, false);
      }
    });
    el.requestInput.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" && !ev.shiftKey && !isComposing) {
        ev.preventDefault();
        applyCurrentInput();
      }
    });

    el.applyBtn.addEventListener("click", function () {
      applyCurrentInput();
    });

    el.copyBtn.addEventListener("click", copyPrompt);

    el.undoBtn.addEventListener("click", function () {
      resultStage = "preview";
      setCopyFeedback("", "");
      setNotice(el.uploadStatus, "", "");
      store.undo();
    });

    el.resetBtn.addEventListener("click", function () {
      if (CPT.workbench && typeof CPT.workbench.onBeforeReset === "function") {
        CPT.workbench.onBeforeReset();
      }
      resultStage = "preview";
      cache.clear();
      CPT.storage.clearDraft();
      isHydrating = true;
      store.resetCharacter();
      isHydrating = false;
      el.requestInput.value = "";
      el.promptDetails.open = false;
      setNotice(el.uploadStatus, "", "");
      setNotice(el.storageStatus, "", "");
      setCopyFeedback("", "");
      if (CPT.workbench && typeof CPT.workbench.notifyStudioDirty === "function") {
        CPT.workbench.notifyStudioDirty();
      }
    });

    if (el.storageToggle) {
      el.storageToggle.addEventListener("change", function () {
        var nextEnabled = Boolean(el.storageToggle.checked);
        var res = CPT.storage.setEnabled(nextEnabled);
        if (!nextEnabled) {
          updateStorageHeaderUI(false);
          setNotice(el.storageStatus, "", "");
          if (CPT.workbench && typeof CPT.workbench.onStorageToggle === "function") {
            CPT.workbench.onStorageToggle(false);
          }
          return;
        }
        if (!res.ok) {
          updateStorageHeaderUI(false);
          setNotice(el.storageStatus, "이 브라우저에서는 임시 저장을 사용할 수 없어요.", "warn");
          return;
        }
        updateStorageHeaderUI(true);
        persistIfEnabled(store.getSnapshot());
        if (CPT.workbench && typeof CPT.workbench.onStorageToggle === "function") {
          CPT.workbench.onStorageToggle(true);
        }
      });
    }

    el.actApprove.addEventListener("click", function () {
      setCopyFeedback("", "");
      var ok = store.approveAsset();
      if (ok) {
        setNotice(el.uploadStatus, "선택한 그림을 기준으로 확정했어요. 이제 대기·걷기·부분 수정을 이어갈 수 있어요.", "ok");
      }
    });

    if (el.actAuto) {
      el.actAuto.addEventListener("click", function () {
        resultStage = "preview";
        setCopyFeedback("", "");
        store.setMode("auto");
      });
    }

    [
      [el.actIdle, "idle"],
      [el.actWalk, "walk"],
      [el.actEdit, "local_edit"],
      [el.actDiag, "game_diagnosis"],
      [el.act3dFront, "pose_3d_front"],
      [el.act3dMultiview, "pose_3d_multiview"],
      [el.actEquip, "standalone_equip"]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener("click", function () {
        resultStage = "preview";
        setCopyFeedback("", "");
        var targetMode = pair[1];
        // Commit previous context (including initial description or prior frame/hand) before switching mode
        commitCurrentTask();
        var snap = store.getSnapshot();
        var hasImage = Boolean(snap.assetOrder && snap.assetOrder.length > 0);
        var hasOrigDesc = Boolean(snap.originalDescription && snap.originalDescription.trim());
        var parsedNow = CPT.parser.parseRequest(el.requestInput.value, {
          hasImage: hasImage,
          hasOriginalDesc: hasOrigDesc,
          activeMode: "auto"
        });
        // Only clear text when it is an explicit conflicting action phrase (never erase plain descriptions like "오른팔 커터")
        if (
          el.requestInput.value.trim() &&
          parsedNow.intent !== targetMode &&
          parsedNow.intent !== "base_design"
        ) {
          store.setInputText("", true);
          el.requestInput.value = "";
        } else if (
          parsedNow.isCharacterDescriptionCandidate &&
          targetMode !== "base_design" &&
          targetMode !== "pose_3d_front" &&
          targetMode !== "standalone_equip"
        ) {
          store.setOriginalDescription(parsedNow.rawText);
          store.setInputText("", true);
          el.requestInput.value = "";
        }
        store.setMode(targetMode);
      });
    });

    if (el.equipUsage3d) {
      el.equipUsage3d.addEventListener("click", function () {
        setCopyFeedback("", "");
        store.setEquipUsage("3d");
      });
    }
    if (el.equipUsage2d) {
      el.equipUsage2d.addEventListener("click", function () {
        setCopyFeedback("", "");
        store.setEquipUsage("2d");
      });
    }

    el.ctxViewpoint.addEventListener("input", function () {
      store.updateProjectContext({ viewpoint: el.ctxViewpoint.value });
    });
    el.ctxSlots.addEventListener("input", function () {
      store.updateProjectContext({ slotCount: el.ctxSlots.value });
    });
    el.ctxEquipment.addEventListener("input", function () {
      store.updateProjectContext({ equipmentNote: el.ctxEquipment.value });
    });
    el.ctxBg.addEventListener("change", function () {
      store.updateProjectContext({ backgroundProvided: el.ctxBg.checked });
    });
  }

  function applyCurrentInput() {
    setCopyFeedback("", "");
    var currentText = el.requestInput.value;
    store.setInputText(currentText, true);
    var snap = store.getSnapshot();
    var hasImage = Boolean(snap.assetOrder && snap.assetOrder.length > 0);
    var hasOrigDesc = Boolean(snap.originalDescription && snap.originalDescription.trim());
    var parsed = CPT.parser.parseRequest(currentText, {
      hasImage: hasImage,
      hasOriginalDesc: hasOrigDesc,
      activeMode: snap.activeMode
    });
    if (parsed.isCharacterDescriptionCandidate && !hasOrigDesc) {
      store.setOriginalDescription(parsed.rawText);
    }
    var nextSnap = store.getSnapshot();
    var nextPlan = CPT.rules.resolvePlan(nextSnap, parsed);
    var nextAssembled = CPT.assembler.assemblePrompt(nextPlan);
    if (nextAssembled.ready) {
      resultStage = "confirmed";
    } else {
      resultStage = "preview";
    }
    render(nextSnap);
    commitCurrentTask();
    if (nextAssembled.ready) {
      flashResultPanel();
      if (window.innerWidth < 900 && el.resultPanel && typeof el.resultPanel.scrollIntoView === "function") {
        el.resultPanel.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  // Expose minimal read-only inspection helper only when debugging manually
  window.CPT.app = {
    getState: function () { return store.getSnapshot(); },
    setCharacterRole: function (role) { return store.setCharacterRole(role); },
    hydrateWorkbenchSnapshot: function (snap) {
      if (!snap || typeof snap !== "object") return;
      isHydrating = true;
      store.hydrateSnapshot(snap);
      isHydrating = false;
    },
    getLastPrompt: function () { return lastAssembled ? lastAssembled.promptText : ""; },
    getLastPlan: function () { return lastPlan; },
    inspectFile: handleFiles
  };

  bindEvents();

  // Optional localStorage restore (OFF by default)
  var storageEnabled = CPT.storage.isEnabled();
  updateStorageHeaderUI(storageEnabled);
  if (storageEnabled) {
    var savedDraft = CPT.storage.loadSnapshot();
    if (savedDraft) {
      isHydrating = true;
      store.hydrateSnapshot(savedDraft);
      isHydrating = false;
      if (savedDraft.imagesOmittedDueToQuota) {
        setNotice(
          el.storageStatus,
          "이미지는 용량이 커서 새로고침 후 다시 첨부해 주세요. 입력 글과 설정은 복원했어요.",
          "warn"
        );
      } else {
        setNotice(el.storageStatus, "임시 저장된 작업을 복원했어요.", "ok");
      }
      return;
    }
  }
  render(store.getSnapshot());
})();
