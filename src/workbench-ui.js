(function () {
  "use strict";

  var CPT = window.CPT;
  if (!CPT || !CPT.core || !CPT.core.manifest || !CPT.core.intent || !CPT.core.persistence || !CPT.core.verifiers) {
    return;
  }

  var M = CPT.core.manifest;
  var I = CPT.core.intent;
  var P = CPT.core.persistence;
  var V = CPT.core.verifiers;

  var project = M.createDefaultProject();
  var persistence = P.createPersistenceManager({
    isAutoSaveEnabled: function () {
      return Boolean(CPT.storage && typeof CPT.storage.isEnabled === "function" && CPT.storage.isEnabled());
    },
    debounceMs: 1000,
    onStateChange: function () {
      renderSaveStatus();
      renderCheckpointDrawer();
    }
  });

  function $(id) { return document.getElementById(id); }

  var el = {
    // Save & checkpoint bar
    saveStatus: $("wb-save-status"),
    saveBtn: $("wb-save-btn"),
    loadBtn: $("wb-load-btn"),
    loadInput: $("wb-load-input"),
    checkpointBtn: $("wb-checkpoint-btn"),
    cpDrawerBtn: $("wb-checkpoint-drawer-btn"),
    cpCount: $("wb-cp-count"),
    quotaBanner: $("wb-quota-banner"),
    cpDrawer: $("wb-checkpoint-drawer"),
    cpCloseBtn: $("wb-cp-close-btn"),
    cpMemo: $("wb-cp-memo"),
    cpCreateBtn: $("wb-cp-create-btn"),
    cpList: $("wb-cp-list"),
    wbToast: $("wb-toast"),

    // v1.1 Sharding & Evidence Gate
    shardModeSharded: $("wb-shard-mode-sharded"),
    shardModeFull: $("wb-shard-mode-full"),
    shardBadge: $("wb-shard-badge"),
    evBadge: $("wb-ev-badge"),
    shardEntity: $("wb-shard-entity"),
    shardCopyBtn: $("wb-shard-copy-btn"),
    shardExportBtn: $("wb-shard-export-btn"),
    gateBanner: $("wb-gate-banner"),
    gateText: $("wb-gate-text"),
    gateOverrideReason: $("wb-gate-override-reason"),
    gateOverrideBtn: $("wb-gate-override-btn"),
    gateDismissBtn: $("wb-gate-dismiss-btn"),

    // Station tabs
    stationNav: $("wb-station-nav"),
    stationBtns: {},
    stationPanels: {},

    // Stage 2 studio bar
    assetCategorySelect: $("wb-asset-category"),
    regId: $("wb-reg-id"),
    regLabel: $("wb-reg-label"),
    regAnims: $("wb-reg-anims"),
    regAddBtn: $("wb-reg-add-btn"),
    regList: $("wb-reg-list"),

    // Stage 1: Design
    dName: $("wb-d-name"),
    dGenre: $("wb-d-genre"),
    dEngine: $("wb-d-engine"),
    dDim: $("wb-d-dim"),
    dStyle: $("wb-d-style"),
    dLoop: $("wb-d-loop"),
    dAudience: $("wb-d-audience"),
    dEntities: $("wb-d-entities"),
    dNonGoals: $("wb-d-nongoals"),
    dPrompt: $("wb-d-prompt"),
    dCopyPrompt: $("wb-d-copy-prompt"),
    dAiInput: $("wb-d-ai-input"),
    dVerifyBtn: $("wb-d-verify-btn"),
    dReport: $("wb-d-report"),
    dFixBox: $("wb-d-fix-box"),
    dFixOutput: $("wb-d-fix-output"),
    dCopyFix: $("wb-d-copy-fix"),
    dStatusSel: $("wb-d-status"),

    // Stage 2 status select
    aStatusSel: $("wb-a-status"),

    // Stage 3: Logic
    lStates: $("wb-l-states"),
    lTrans: $("wb-l-trans"),
    lFormulas: $("wb-l-formulas"),
    lPureRule: $("wb-l-pure"),
    lPrompt: $("wb-l-prompt"),
    lCopyPrompt: $("wb-l-copy-prompt"),
    lAiInput: $("wb-l-ai-input"),
    lVerifyBtn: $("wb-l-verify-btn"),
    lReport: $("wb-l-report"),
    lFixBox: $("wb-l-fix-box"),
    lFixOutput: $("wb-l-fix-output"),
    lCopyFix: $("wb-l-copy-fix"),
    lStatusSel: $("wb-l-status"),

    // Stage 4: World
    wZones: $("wb-w-zones"),
    wConns: $("wb-w-conns"),
    wSpawns: $("wb-w-spawns"),
    wDialogues: $("wb-w-dialogues"),
    wPrompt: $("wb-w-prompt"),
    wCopyPrompt: $("wb-w-copy-prompt"),
    wAiInput: $("wb-w-ai-input"),
    wVerifyBtn: $("wb-w-verify-btn"),
    wReport: $("wb-w-report"),
    wFixBox: $("wb-w-fix-box"),
    wFixOutput: $("wb-w-fix-output"),
    wCopyFix: $("wb-w-copy-fix"),
    wStatusSel: $("wb-w-status"),

    // Stage 5: QA
    qBudget: $("wb-q-budget"),
    qHitch: $("wb-q-hitch"),
    qNotes: $("wb-q-notes"),
    qChecklist: $("wb-q-checklist"),
    qRunBtn: $("wb-q-run-btn"),
    qReport: $("wb-q-report"),
    qFixOutput: $("wb-q-fix-output"),
    qCopyFix: $("wb-q-copy-fix"),
    qStatusSel: $("wb-q-status"),

    // Stage 6: Release
    rVersion: $("wb-r-version"),
    rNote: $("wb-r-note"),
    rWarnBanner: $("wb-r-warn"),
    rManifestList: $("wb-r-manifest"),
    rIncluded: $("wb-r-included"),
    rUnverified: $("wb-r-unverified"),
    rPrompt: $("wb-r-prompt"),
    rCopyPrompt: $("wb-r-copy-prompt"),
    rExportBundle: $("wb-r-export-bundle"),
    rExportProject: $("wb-r-export-project"),
    rStatusSel: $("wb-r-status")
  };

  if (!el.stationNav) {
    return;
  }

  M.STATION_IDS.forEach(function (id) {
    el.stationBtns[id] = $("wb-st-" + id);
    el.stationPanels[id] = $("station-panel-" + id);
  });

  function clearNode(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function showToast(text, kind) {
    if (!el.wbToast) return;
    if (!text) {
      el.wbToast.textContent = "";
      el.wbToast.hidden = true;
      el.wbToast.className = "inline-notice wb-toast";
      return;
    }
    el.wbToast.textContent = text;
    el.wbToast.hidden = false;
    el.wbToast.className = "inline-notice wb-toast" + (kind ? " is-" + kind : "");
  }

  var pendingGateStation = null;
  var pendingGateTargetStatus = null;

  function downloadTextFile(filename, content, mime) {
    try {
      var blob = new Blob([content], { type: (mime || "text/plain") + ";charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      return true;
    } catch (_err) {
      return false;
    }
  }

  function downloadJsonFile(filename, content) {
    return downloadTextFile(filename, content, "application/json");
  }

  function copyText(text, okMsg, fallbackEl) {
    if (!text) return;
    var onOk = function () { showToast(okMsg || "복사했어요.", "ok"); };
    var onFail = function () {
      if (fallbackEl && typeof fallbackEl.select === "function") {
        fallbackEl.focus();
        fallbackEl.select();
      }
      showToast("자동 복사가 막혔어요. 선택된 원문을 Ctrl+C로 복사해 주세요.", "warn");
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(onOk, function () {
        try {
          if (fallbackEl) {
            fallbackEl.focus();
            fallbackEl.select();
            if (document.execCommand && document.execCommand("copy")) {
              onOk();
              return;
            }
          }
        } catch (_e) { /* ignore */ }
        onFail();
      });
    } else {
      try {
        if (fallbackEl) {
          fallbackEl.focus();
          fallbackEl.select();
          if (document.execCommand && document.execCommand("copy")) {
            onOk();
            return;
          }
        }
      } catch (_e2) { /* ignore */ }
      onFail();
    }
  }

  function getStationWarnCount(id) {
    var st = project.stations || {};
    if (id === "design" && st.design && st.design.lastReport) {
      return (st.design.lastReport.errorCount || 0) + (st.design.lastReport.warnCount || 0);
    }
    if (id === "logic" && st.logic && st.logic.lastReport) {
      return (st.logic.lastReport.errorCount || 0) + (st.logic.lastReport.warnCount || 0);
    }
    if (id === "world" && st.world && st.world.lastReport) {
      return (st.world.lastReport.errorCount || 0) + (st.world.lastReport.warnCount || 0);
    }
    if (id === "qa" && st.qa && st.qa.lastCrossReport) {
      return (st.qa.lastCrossReport.errorCount || 0) + (st.qa.lastCrossReport.warnCount || 0);
    }
    return 0;
  }

  function renderSaveStatus() {
    var ps = persistence.getState();
    if (el.saveStatus) {
      if (ps.dirty) {
        el.saveStatus.textContent = "● 저장 안 됨";
        el.saveStatus.className = "wb-save-badge is-dirty";
      } else if (ps.lastSavedText) {
        el.saveStatus.textContent = "저장됨 " + ps.lastSavedText;
        el.saveStatus.className = "wb-save-badge is-saved";
      } else {
        el.saveStatus.textContent = "세션 보관 중";
        el.saveStatus.className = "wb-save-badge is-idle";
      }
    }
    if (el.quotaBanner) {
      el.quotaBanner.hidden = !ps.quotaWarning;
    }
    if (el.cpCount) {
      el.cpCount.textContent = String(persistence.listCheckpoints().length);
    }
  }

  function renderStationNav() {
    M.STATION_IDS.forEach(function (id) {
      var btn = el.stationBtns[id];
      var panel = el.stationPanels[id];
      var isActive = project.activeStation === id;
      if (btn) {
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-selected", String(isActive));
        var badgeEl = btn.querySelector(".wb-st-badge");
        if (badgeEl) {
          var b = M.computeStationBadge(project.stationStatus[id], getStationWarnCount(id));
          badgeEl.textContent = b.label;
          badgeEl.className = "wb-st-badge " + b.cssClass;
        }
      }
      if (panel) {
        panel.hidden = !isActive;
      }
    });
  }

  function renderRegistryList() {
    if (!el.regList) return;
    clearNode(el.regList);
    var list = project.stations.assets.registry || [];
    if (list.length === 0) {
      var empty = document.createElement("li");
      empty.className = "wb-reg-empty";
      empty.textContent = "등록된 에셋 ID가 없어요. 위에서 추가하면 4단계·5단계 교차 참조에 사용돼요.";
      el.regList.appendChild(empty);
      return;
    }
    list.forEach(function (item) {
      var li = document.createElement("li");
      li.className = "wb-reg-item";
      var info = document.createElement("span");
      info.className = "wb-reg-info";
      var idStrong = document.createElement("strong");
      idStrong.textContent = item.id;
      info.appendChild(idStrong);
      var metaText = " · " + item.label + " [" + item.category + "]" +
        (item.animKeys && item.animKeys.length ? " (" + item.animKeys.join(", ") + ")" : "");
      info.appendChild(document.createTextNode(metaText));
      li.appendChild(info);

      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-ghost btn-sm";
      delBtn.textContent = "삭제";
      delBtn.addEventListener("click", function () {
        project.stations.assets.registry = project.stations.assets.registry.filter(function (x) { return x.id !== item.id; });
        markDirty();
        renderRegistryList();
        renderWorldPromptAndView();
        renderReleaseView();
      });
      li.appendChild(delBtn);
      el.regList.appendChild(li);
    });
  }

  function renderReportBlock(container, report, fixBox, fixOutput, stationLabel) {
    if (!container) return;
    clearNode(container);
    if (!report) {
      if (fixBox) fixBox.hidden = true;
      return;
    }
    var head = document.createElement("div");
    head.className = "wb-report-head is-" + (report.status === "PASS" ? "pass" : report.status === "WARN" ? "warn" : "fail");
    head.textContent = "검수 결과: " + report.status + " (오류 " + report.errorCount + " · 경고 " + report.warnCount + ")";
    container.appendChild(head);

    if (report.issues && report.issues.length > 0) {
      var ul = document.createElement("ul");
      ul.className = "wb-issue-list";
      report.issues.forEach(function (it) {
        var li = document.createElement("li");
        li.className = "wb-issue-item is-" + it.severity;
        li.textContent = (it.severity === "error" ? "[오류] " : "[경고] ") + it.message;
        ul.appendChild(li);
      });
      container.appendChild(ul);
      if (fixBox && fixOutput) {
        fixBox.hidden = false;
        fixOutput.value = I.buildCorrectionPrompt(stationLabel, report.issues, project);
      }
    } else {
      var okMsg = document.createElement("p");
      okMsg.className = "wb-ok-note";
      okMsg.textContent = "모든 기계 검증 항목을 통과했어요.";
      container.appendChild(okMsg);
      if (fixBox) fixBox.hidden = true;
    }
  }

  function decorateWithShardingContext(stationId, basePrompt) {
    var mode = (project.sharding && project.sharding.mode === "full") ? "full" : "sharded";
    if (mode === "full") {
      return basePrompt + "\n\n[전체 스펙 모드 — project.json 전문]\n" + JSON.stringify(project, null, 2);
    }
    var entityId = el.shardEntity ? el.shardEntity.value.trim() : "";
    var sh = I.compileShardedPrompt(project, {
      stationId: stationId,
      entityId: entityId,
      mode: "sharded"
    });
    return basePrompt + "\n\n[샤딩 발주 모드 적용: 타 스테이션 제외 · 절감 " + sh.savedPercent + "% (" + sh.shardFilename + ")]";
  }

  function renderDesignView() {
    var m = project.meta;
    var d = project.stations.design;
    if (el.dName && document.activeElement !== el.dName) el.dName.value = m.name;
    if (el.dGenre && document.activeElement !== el.dGenre) el.dGenre.value = m.genre;
    if (el.dEngine) el.dEngine.value = m.engine;
    if (el.dDim) el.dDim.value = m.dimension;
    if (el.dStyle && document.activeElement !== el.dStyle) el.dStyle.value = m.artStyleLock;
    if (el.dLoop && document.activeElement !== el.dLoop) el.dLoop.value = d.coreLoop;
    if (el.dAudience && document.activeElement !== el.dAudience) el.dAudience.value = d.targetAudience;
    if (el.dEntities && document.activeElement !== el.dEntities) el.dEntities.value = (d.entities || []).join(", ");
    if (el.dNonGoals && document.activeElement !== el.dNonGoals) el.dNonGoals.value = (d.nonGoals || []).join("\n");
    if (el.dAiInput && document.activeElement !== el.dAiInput) el.dAiInput.value = d.aiResultText || "";
    if (el.dStatusSel) el.dStatusSel.value = project.stationStatus.design;
    if (el.dPrompt) el.dPrompt.value = decorateWithShardingContext("design", I.buildDesignPrompt(project));
    renderReportBlock(el.dReport, d.lastReport, el.dFixBox, el.dFixOutput, "1단계 · 기획/설계 보정");
  }

  function renderLogicPromptAndView() {
    var l = project.stations.logic;
    if (el.lStates && document.activeElement !== el.lStates) el.lStates.value = (l.fsmStates || []).join(", ");
    if (el.lTrans && document.activeElement !== el.lTrans) el.lTrans.value = (l.fsmTransitions || []).join("\n");
    if (el.lFormulas && document.activeElement !== el.lFormulas) el.lFormulas.value = l.formulas || "";
    if (el.lPureRule && document.activeElement !== el.lPureRule) el.lPureRule.value = l.pureLogicRule || "";
    if (el.lAiInput && document.activeElement !== el.lAiInput) el.lAiInput.value = l.aiResultText || "";
    if (el.lStatusSel) el.lStatusSel.value = project.stationStatus.logic;
    if (el.lPrompt) el.lPrompt.value = decorateWithShardingContext("logic", I.buildLogicPrompt(project));
    renderReportBlock(el.lReport, l.lastReport, el.lFixBox, el.lFixOutput, "3단계 · 시스템/로직 보정");
  }

  function renderWorldPromptAndView() {
    var w = project.stations.world;
    if (el.wZones && document.activeElement !== el.wZones) el.wZones.value = (w.zones || []).join(", ");
    if (el.wConns && document.activeElement !== el.wConns) el.wConns.value = (w.connections || []).join("\n");
    if (el.wSpawns && document.activeElement !== el.wSpawns) el.wSpawns.value = w.spawnSummary || "";
    if (el.wDialogues && document.activeElement !== el.wDialogues) el.wDialogues.value = w.dialogueSummary || "";
    if (el.wAiInput && document.activeElement !== el.wAiInput) el.wAiInput.value = w.aiResultText || "";
    if (el.wStatusSel) el.wStatusSel.value = project.stationStatus.world;
    if (el.wPrompt) el.wPrompt.value = decorateWithShardingContext("world", I.buildWorldPrompt(project));
    renderReportBlock(el.wReport, w.lastReport, el.wFixBox, el.wFixOutput, "4단계 · 레벨/콘텐츠 보정");
  }

  function renderQaView() {
    var qa = project.stations.qa;
    if (el.qBudget && document.activeElement !== el.qBudget) el.qBudget.value = String(qa.frameBudgetMs || 16.7);
    if (el.qHitch && document.activeElement !== el.qHitch) el.qHitch.value = String(qa.maxHitchMs || 0);
    if (el.qNotes && document.activeElement !== el.qNotes) el.qNotes.value = qa.notes || "";
    if (el.qStatusSel) el.qStatusSel.value = project.stationStatus.qa;

    if (el.qChecklist) {
      clearNode(el.qChecklist);
      (qa.visualChecklist || []).forEach(function (item) {
        var li = document.createElement("li");
        var lbl = document.createElement("label");
        lbl.className = "optional-check";
        var cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = Boolean(item.checked);
        cb.addEventListener("change", function () {
          item.checked = Boolean(cb.checked);
          markDirty();
          var rep = V.verifyCrossStageIntegrity(project);
          project.stations.qa.lastCrossReport = rep;
          renderReportBlock(el.qReport, rep, null, null, "5단계 · QA/밸런스 보정");
          if (el.qFixOutput) el.qFixOutput.value = I.buildQaFixPrompt(project, rep);
          renderStationNav();
        });
        var sp = document.createElement("span");
        sp.textContent = item.label;
        lbl.appendChild(cb);
        lbl.appendChild(sp);
        li.appendChild(lbl);
        el.qChecklist.appendChild(li);
      });
    }

    var report = qa.lastCrossReport;
    renderReportBlock(el.qReport, report, null, null, "5단계 · QA/밸런스 보정");
    if (el.qFixOutput) {
      el.qFixOutput.value = I.buildQaFixPrompt(project, report || { issues: [] });
    }
  }

  function renderReleaseView() {
    var rel = project.stations.release;
    if (el.rVersion && document.activeElement !== el.rVersion) el.rVersion.value = rel.targetVersion || "0.1.0";
    if (el.rNote && document.activeElement !== el.rNote) el.rNote.value = rel.bundleNote || "";
    if (el.rStatusSel) el.rStatusSel.value = project.stationStatus.release;

    var bundle = V.buildReleaseBundle(project);
    if (el.rWarnBanner) {
      el.rWarnBanner.hidden = !bundle.hasWarnings;
      if (bundle.hasWarnings) {
        el.rWarnBanner.textContent = "주의: 아직 미검수(DRAFT) 단계가 남아 있어요 (" + bundle.unverifiedStations.join(", ") + "). 출고 번들에는 VERIFIED/LOCKED 항목만 포함됩니다.";
      }
    }
    if (el.rIncluded) {
      el.rIncluded.textContent = bundle.includedStations.length > 0 ? bundle.includedStations.join(", ") : "없음";
    }
    if (el.rUnverified) {
      el.rUnverified.textContent = bundle.unverifiedStations.length > 0 ? bundle.unverifiedStations.join(", ") : "없음 (모두 검수 완료)";
    }
    if (el.rManifestList) {
      clearNode(el.rManifestList);
      bundle.directoryManifest.forEach(function (d) {
        var li = document.createElement("li");
        li.textContent = d;
        el.rManifestList.appendChild(li);
      });
    }
    if (el.rPrompt) {
      el.rPrompt.value = decorateWithShardingContext("release", I.buildReleasePrompt(project, bundle));
    }
  }

  function renderCheckpointDrawer() {
    var list = persistence.listCheckpoints();
    if (el.cpCount) el.cpCount.textContent = String(list.length);
    if (!el.cpList) return;
    clearNode(el.cpList);
    if (list.length === 0) {
      var liEmpty = document.createElement("li");
      liEmpty.className = "wb-cp-empty";
      liEmpty.textContent = "저장된 체크포인트가 없어요. [중간저장]으로 스냅샷을 남겨 보세요 (최대 15개 순환).";
      el.cpList.appendChild(liEmpty);
      return;
    }
    list.forEach(function (cp) {
      var li = document.createElement("li");
      li.className = "wb-cp-item";

      var metaDiv = document.createElement("div");
      metaDiv.className = "wb-cp-meta";
      var title = document.createElement("strong");
      title.textContent = cp.memo;
      var sub = document.createElement("span");
      var stMeta = M.getStationMeta(cp.stationId);
      sub.textContent = cp.timeText + " · " + stMeta.shortLabel;
      metaDiv.appendChild(title);
      metaDiv.appendChild(sub);
      li.appendChild(metaDiv);

      var actions = document.createElement("div");
      actions.className = "wb-cp-actions";

      var restoreBtn = document.createElement("button");
      restoreBtn.type = "button";
      restoreBtn.className = "btn btn-secondary btn-sm";
      restoreBtn.textContent = "복원";
      restoreBtn.addEventListener("click", function () {
        var restored = restoreCheckpointById(cp.id);
        if (restored) {
          showToast("체크포인트('" + cp.memo + "')로 복원했어요.", "ok");
        }
      });

      var expBtn = document.createElement("button");
      expBtn.type = "button";
      expBtn.className = "btn btn-ghost btn-sm";
      expBtn.textContent = "내보내기";
      expBtn.addEventListener("click", function () {
        var json = persistence.exportCheckpointJson(cp.id);
        if (json) {
          downloadJsonFile("checkpoint_" + cp.stationId + "_" + cp.timeText.replace(/:/g, "") + ".json", json);
          showToast("체크포인트 JSON을 내려받았어요.", "ok");
        }
      });

      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-ghost btn-sm btn-danger-hover";
      delBtn.textContent = "삭제";
      delBtn.addEventListener("click", function () {
        persistence.deleteCheckpoint(cp.id);
      });

      actions.appendChild(restoreBtn);
      actions.appendChild(expBtn);
      actions.appendChild(delBtn);
      li.appendChild(actions);
      el.cpList.appendChild(li);
    });
  }

  function getCurrentShardResult() {
    var mode = (project.sharding && project.sharding.mode === "full") ? "full" : "sharded";
    var entityId = el.shardEntity ? el.shardEntity.value.trim() : "";
    return I.compileShardedPrompt(project, {
      stationId: project.activeStation,
      entityId: entityId,
      mode: mode
    });
  }

  function renderShardingBar() {
    var res = getCurrentShardResult();
    var isSharded = res.mode === "sharded";
    if (el.shardModeSharded) {
      el.shardModeSharded.classList.toggle("is-active", isSharded);
      el.shardModeSharded.setAttribute("aria-pressed", String(isSharded));
    }
    if (el.shardModeFull) {
      el.shardModeFull.classList.toggle("is-active", !isSharded);
      el.shardModeFull.setAttribute("aria-pressed", String(!isSharded));
    }
    if (el.shardBadge) {
      el.shardBadge.textContent = isSharded
        ? ("절감 " + res.savedPercent + "% (" + res.shardChars + " / " + res.fullChars + "자)")
        : ("전체 " + res.fullChars + "자");
    }
    if (el.evBadge) {
      var evList = (project.evidence && Array.isArray(project.evidence[project.activeStation]))
        ? project.evidence[project.activeStation]
        : [];
      var passCount = evList.filter(function (e) { return e && (e.result === "PASS" || e.result === "OVERRIDE"); }).length;
      el.evBadge.textContent = "증거 " + passCount + "건";
    }
  }

  function showGateBanner(stationId, targetStatus, gate) {
    pendingGateStation = stationId;
    pendingGateTargetStatus = targetStatus;
    if (!el.gateBanner || !el.gateText) return;
    var lines = ["[VERIFIED 승격 차단 · " + M.getStationMeta(stationId).shortLabel + "] " + gate.reasons.join(" / ")];
    if (gate.conflicts && gate.conflicts.length > 0) {
      gate.conflicts.slice(0, 3).forEach(function (c) {
        lines.push("· 충돌 키워드 '" + c.keyword + "' (" + c.path + "): " + c.snippet);
      });
    }
    el.gateText.textContent = lines.join("\n");
    el.gateBanner.hidden = false;
  }

  function hideGateBanner() {
    pendingGateStation = null;
    pendingGateTargetStatus = null;
    if (el.gateBanner) el.gateBanner.hidden = true;
    if (el.gateOverrideReason) el.gateOverrideReason.value = "";
  }

  function requestStatusChange(stationId, nextStatus, selectEl) {
    if (nextStatus === "VERIFIED" || nextStatus === "LOCKED") {
      var gate = V.evaluateVerificationGate(project, stationId, {});
      if (!gate.allowed) {
        if (selectEl) selectEl.value = project.stationStatus[stationId];
        showGateBanner(stationId, nextStatus, gate);
        showToast("증거 부족 또는 Non-Goals 충돌로 VERIFIED 승격이 차단되었어요.", "error");
        return false;
      }
    }
    hideGateBanner();
    project.stationStatus[stationId] = nextStatus;
    markDirty();
    renderStationNav();
    renderReleaseView();
    renderShardingBar();
    return true;
  }

  function appendNonGoalIssues(report, textToScan) {
    var nonGoals = (project.stations && project.stations.design && Array.isArray(project.stations.design.nonGoals))
      ? project.stations.design.nonGoals
      : [];
    var ng = V.scanNonGoalConflicts(textToScan, nonGoals);
    if (!ng.ok) {
      ng.conflicts.forEach(function (c) {
        report.issues.push({
          severity: "error",
          code: "NON_GOAL_CONFLICT",
          message: "기각 결정(Non-Goals) 충돌: '" + c.keyword + "' (" + c.path + ")"
        });
        report.errorCount++;
      });
      report.ok = false;
      report.status = "FAIL";
    }
    return ng;
  }

  function renderAll() {
    renderSaveStatus();
    renderStationNav();
    renderShardingBar();
    if (el.assetCategorySelect) el.assetCategorySelect.value = project.stations.assets.assetCategory;
    if (el.aStatusSel) el.aStatusSel.value = project.stationStatus.assets;
    renderRegistryList();
    renderDesignView();
    renderLogicPromptAndView();
    renderWorldPromptAndView();
    renderQaView();
    renderReleaseView();
    renderCheckpointDrawer();
  }

  function syncStudioSnapshotIntoProject() {
    if (CPT.app && typeof CPT.app.getState === "function") {
      try {
        var snap = CPT.app.getState();
        project.stations.assets.studioSnapshot = {
          activeMode: snap.activeMode || "auto",
          characterRole: snap.characterRole || "fixed",
          equipUsage: snap.equipUsage || "3d",
          currentInputText: snap.currentInputText || "",
          originalDescription: snap.originalDescription || "",
          projectContext: snap.projectContext || {}
        };
      } catch (_err) { /* ignore */ }
    }
  }

  function applyStudioSnapshotFromProject() {
    var ss = project.stations && project.stations.assets && project.stations.assets.studioSnapshot;
    if (ss && CPT.app && typeof CPT.app.hydrateWorkbenchSnapshot === "function") {
      CPT.app.hydrateWorkbenchSnapshot(ss);
    }
  }

  function markDirty() {
    project.meta.updatedAt = new Date().toISOString();
    syncStudioSnapshotIntoProject();
    persistence.markDirty(project);
  }

  function setStation(stationId) {
    var id = M.STATION_IDS.indexOf(stationId) !== -1 ? stationId : "assets";
    project.activeStation = id;
    hideGateBanner();
    renderStationNav();
    renderShardingBar();
    if (id === "qa") renderQaView();
    if (id === "release") renderReleaseView();
  }

  function saveNow(triggerDownload) {
    syncStudioSnapshotIntoProject();
    project.meta.updatedAt = new Date().toISOString();
    var res = persistence.saveNow(project, false);
    if (triggerDownload) {
      var json = M.exportProjectJson(project);
      downloadJsonFile("project.json", json);
      showToast("project.json을 저장했어요.", "ok");
    } else if (res.stripped) {
      showToast("저장 공간 한도로 이미지 바이너리를 제외하고 JSON 스펙만 저장했어요.", "warn");
    } else if (res.target === "localStorage") {
      showToast("브라우저에 project.json 상태를 저장했어요.", "ok");
    } else {
      showToast("현재 세션 기준으로 저장했어요. 파일로 남기려면 'project.json 저장'을 눌러 주세요.", "ok");
    }
    return res;
  }

  function createCheckpoint(memo) {
    syncStudioSnapshotIntoProject();
    var cp = persistence.createCheckpoint(project, memo);
    renderCheckpointDrawer();
    renderSaveStatus();
    return cp;
  }

  function restoreCheckpointById(id) {
    var restored = persistence.restoreCheckpoint(id);
    if (!restored) return false;
    project = M.normalizeProject(restored);
    applyStudioSnapshotFromProject();
    if (CPT.diagnostics && typeof CPT.diagnostics.apply3dVerifierConfig === "function" &&
        project.stations && project.stations.assets && project.stations.assets.verifier3d) {
      CPT.diagnostics.apply3dVerifierConfig(project.stations.assets.verifier3d.config);
    }
    persistence.saveNow(project, false);
    renderAll();
    return true;
  }

  function importProjectJsonText(jsonStr) {
    var parsed = M.importProjectJson(jsonStr);
    if (!parsed.ok) {
      showToast(parsed.error, "error");
      return { ok: false, error: parsed.error };
    }
    persistence.createAutoBackupBeforeOverwrite(project, "파일 불러오기");
    project = parsed.project;
    applyStudioSnapshotFromProject();
    if (CPT.diagnostics && typeof CPT.diagnostics.apply3dVerifierConfig === "function" &&
        project.stations && project.stations.assets && project.stations.assets.verifier3d) {
      CPT.diagnostics.apply3dVerifierConfig(project.stations.assets.verifier3d.config);
    }
    persistence.saveNow(project, false);
    renderAll();
    showToast("project.json을 불러왔어요. 직전 상태는 자동 백업 체크포인트에 보관됐어요.", "ok");
    return { ok: true, project: project };
  }

  function bindEvents() {
    // Save / load / checkpoint controls
    if (el.saveBtn) {
      el.saveBtn.addEventListener("click", function () { saveNow(true); });
    }
    if (el.loadBtn && el.loadInput) {
      el.loadBtn.addEventListener("click", function () {
        el.loadInput.value = "";
        el.loadInput.click();
      });
      el.loadInput.addEventListener("change", function () {
        var f = el.loadInput.files && el.loadInput.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () { importProjectJsonText(String(reader.result || "")); };
        reader.onerror = function () { showToast("project.json 파일을 읽을 수 없어요.", "error"); };
        reader.readAsText(f, "utf-8");
      });
    }
    if (el.checkpointBtn) {
      el.checkpointBtn.addEventListener("click", function () {
        var memo = el.cpMemo ? el.cpMemo.value : "";
        var cp = createCheckpoint(memo);
        if (el.cpMemo) el.cpMemo.value = "";
        showToast("중간저장 완료: " + cp.memo, "ok");
      });
    }
    if (el.cpDrawerBtn && el.cpDrawer) {
      el.cpDrawerBtn.addEventListener("click", function () {
        el.cpDrawer.hidden = !el.cpDrawer.hidden;
        renderCheckpointDrawer();
      });
    }
    if (el.cpCloseBtn && el.cpDrawer) {
      el.cpCloseBtn.addEventListener("click", function () { el.cpDrawer.hidden = true; });
    }
    if (el.cpCreateBtn) {
      el.cpCreateBtn.addEventListener("click", function () {
        var cp = createCheckpoint(el.cpMemo ? el.cpMemo.value : "");
        if (el.cpMemo) el.cpMemo.value = "";
        showToast("체크포인트를 저장했어요: " + cp.memo, "ok");
      });
    }

    // Ctrl+S / Cmd+S quick save
    document.addEventListener("keydown", function (ev) {
      if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "s") {
        ev.preventDefault();
        saveNow(false);
      }
    });

    // Unsaved changes guard
    window.addEventListener("beforeunload", function (ev) {
      if (persistence.isDirty()) {
        ev.preventDefault();
        ev.returnValue = "";
      }
    });

    // Station tabs
    M.STATION_IDS.forEach(function (id) {
      var btn = el.stationBtns[id];
      if (!btn) return;
      btn.addEventListener("click", function () { setStation(id); });
    });

    // Stage 2 asset category & registry
    if (el.assetCategorySelect) {
      el.assetCategorySelect.addEventListener("change", function () {
        project.stations.assets.assetCategory = el.assetCategorySelect.value;
        var cat = M.ASSET_CATEGORIES.filter(function (c) { return c.id === el.assetCategorySelect.value; })[0];
        if (cat && CPT.app && typeof CPT.app.setCharacterRole === "function") {
          CPT.app.setCharacterRole(cat.role);
        }
        markDirty();
      });
    }
    if (el.regAddBtn) {
      el.regAddBtn.addEventListener("click", function () {
        var rawId = el.regId ? el.regId.value.trim() : "";
        if (!rawId) {
          showToast("등록할 에셋 ID를 입력해 주세요.", "warn");
          return;
        }
        var exists = project.stations.assets.registry.some(function (x) { return x.id === rawId; });
        if (exists) {
          showToast("이미 등록된 에셋 ID예요: " + rawId, "warn");
          return;
        }
        project.stations.assets.registry.push({
          id: rawId,
          label: (el.regLabel && el.regLabel.value.trim()) || rawId,
          category: project.stations.assets.assetCategory || "character_npc",
          animKeys: M.parseListText(el.regAnims ? el.regAnims.value : "")
        });
        if (el.regId) el.regId.value = "";
        if (el.regLabel) el.regLabel.value = "";
        if (el.regAnims) el.regAnims.value = "";
        markDirty();
        renderRegistryList();
        renderWorldPromptAndView();
        renderReleaseView();
        showToast("에셋 ID '" + rawId + "'를 프로젝트 레지스트리에 등록했어요.", "ok");
      });
    }

    function refreshShardedPrompts() {
      renderShardingBar();
      renderDesignView();
      renderLogicPromptAndView();
      renderWorldPromptAndView();
      renderReleaseView();
    }

    // v1.1 Sharding bar & gate override controls
    if (el.shardModeSharded) {
      el.shardModeSharded.addEventListener("click", function () {
        project.sharding = project.sharding || {};
        project.sharding.mode = "sharded";
        markDirty();
        refreshShardedPrompts();
      });
    }
    if (el.shardModeFull) {
      el.shardModeFull.addEventListener("click", function () {
        project.sharding = project.sharding || {};
        project.sharding.mode = "full";
        markDirty();
        refreshShardedPrompts();
      });
    }
    if (el.shardEntity) {
      el.shardEntity.addEventListener("input", refreshShardedPrompts);
    }
    if (el.shardCopyBtn) {
      el.shardCopyBtn.addEventListener("click", function () {
        var res = getCurrentShardResult();
        copyText(res.shardContent, "작업 샤드(" + res.shardFilename + ")를 복사했어요.", null);
      });
    }
    if (el.shardExportBtn) {
      el.shardExportBtn.addEventListener("click", function () {
        var res = getCurrentShardResult();
        downloadTextFile(res.shardFilename, res.shardContent, "text/markdown");
        showToast(res.shardFilename + " 파일을 내보냈어요 (절감 " + res.savedPercent + "%).", "ok");
      });
    }
    if (el.gateDismissBtn) {
      el.gateDismissBtn.addEventListener("click", hideGateBanner);
    }
    if (el.gateOverrideBtn) {
      el.gateOverrideBtn.addEventListener("click", function () {
        if (!pendingGateStation || !pendingGateTargetStatus) return;
        var reason = el.gateOverrideReason ? el.gateOverrideReason.value.trim() : "";
        if (reason.length < 2) {
          showToast("강제 예외 승인(Override) 사유를 2자 이상 입력해 주세요.", "warn");
          return;
        }
        var gate = V.evaluateVerificationGate(project, pendingGateStation, { overrideReason: reason });
        if (gate.allowed) {
          V.recordEvidence(project, pendingGateStation, {
            type: "manual_override",
            summary: "강제 예외 승인: " + reason,
            result: "OVERRIDE",
            overrideReason: reason
          });
          project.stationStatus[pendingGateStation] = pendingGateTargetStatus;
          hideGateBanner();
          markDirty();
          renderAll();
          showToast("강제 예외 승인(Override) 사유를 기록하고 상태를 전환했어요.", "warn");
        }
      });
    }

    // Status selectors (gated by Evidence + Non-Goal guard in v1.1)
    [
      [el.dStatusSel, "design"],
      [el.aStatusSel, "assets"],
      [el.lStatusSel, "logic"],
      [el.wStatusSel, "world"],
      [el.qStatusSel, "qa"],
      [el.rStatusSel, "release"]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].addEventListener("change", function () {
        requestStatusChange(pair[1], pair[0].value, pair[0]);
      });
    });

    // Stage 1 bindings
    function bindDesignInput(node, fn) {
      if (!node) return;
      node.addEventListener(node.tagName === "SELECT" ? "change" : "input", function () {
        fn(node.value);
        markDirty();
        if (el.dPrompt) el.dPrompt.value = decorateWithShardingContext("design", I.buildDesignPrompt(project));
        renderReleaseView();
      });
    }
    bindDesignInput(el.dName, function (v) { project.meta.name = v; });
    bindDesignInput(el.dGenre, function (v) { project.meta.genre = v; });
    bindDesignInput(el.dEngine, function (v) { project.meta.engine = v; });
    bindDesignInput(el.dDim, function (v) { project.meta.dimension = v; });
    bindDesignInput(el.dStyle, function (v) { project.meta.artStyleLock = v; });
    bindDesignInput(el.dLoop, function (v) { project.stations.design.coreLoop = v; });
    bindDesignInput(el.dAudience, function (v) { project.stations.design.targetAudience = v; });
    bindDesignInput(el.dEntities, function (v) { project.stations.design.entities = M.parseListText(v); });
    bindDesignInput(el.dNonGoals, function (v) { project.stations.design.nonGoals = M.parseListText(v); });
    if (el.dAiInput) {
      el.dAiInput.addEventListener("input", function () { project.stations.design.aiResultText = el.dAiInput.value; markDirty(); });
    }
    if (el.dCopyPrompt) el.dCopyPrompt.addEventListener("click", function () { copyText(el.dPrompt.value, "1단계 발주 프롬프트를 복사했어요.", el.dPrompt); });
    if (el.dCopyFix) el.dCopyFix.addEventListener("click", function () { copyText(el.dFixOutput.value, "1단계 보정 지시문을 복사했어요.", el.dFixOutput); });
    if (el.dVerifyBtn) {
      el.dVerifyBtn.addEventListener("click", function () {
        project.stations.design.aiResultText = el.dAiInput ? el.dAiInput.value : "";
        var rep = V.verifyDesignJson(project.stations.design.aiResultText, project);
        appendNonGoalIssues(rep, project.stations.design.aiResultText);
        project.stations.design.lastReport = rep;
        if (rep.ok) {
          V.recordEvidence(project, "design", { type: "design_verify", summary: "1단계 기획 JSON 자동 검증 PASS", result: "PASS" });
        }
        markDirty();
        renderReportBlock(el.dReport, rep, el.dFixBox, el.dFixOutput, "1단계 · 기획/설계 보정");
        renderStationNav();
        renderShardingBar();
      });
    }

    // Stage 3 bindings
    function bindLogicInput(node, fn) {
      if (!node) return;
      node.addEventListener("input", function () {
        fn(node.value);
        markDirty();
        if (el.lPrompt) el.lPrompt.value = decorateWithShardingContext("logic", I.buildLogicPrompt(project));
      });
    }
    bindLogicInput(el.lStates, function (v) { project.stations.logic.fsmStates = M.parseListText(v); });
    bindLogicInput(el.lTrans, function (v) { project.stations.logic.fsmTransitions = M.parseListText(v); });
    bindLogicInput(el.lFormulas, function (v) { project.stations.logic.formulas = v; });
    bindLogicInput(el.lPureRule, function (v) { project.stations.logic.pureLogicRule = v; });
    if (el.lAiInput) {
      el.lAiInput.addEventListener("input", function () { project.stations.logic.aiResultText = el.lAiInput.value; markDirty(); });
    }
    if (el.lCopyPrompt) el.lCopyPrompt.addEventListener("click", function () { copyText(el.lPrompt.value, "3단계 발주 프롬프트를 복사했어요.", el.lPrompt); });
    if (el.lCopyFix) el.lCopyFix.addEventListener("click", function () { copyText(el.lFixOutput.value, "3단계 보정 지시문을 복사했어요.", el.lFixOutput); });
    if (el.lVerifyBtn) {
      el.lVerifyBtn.addEventListener("click", function () {
        project.stations.logic.aiResultText = el.lAiInput ? el.lAiInput.value : "";
        var rep = V.verifyLogicJson(project.stations.logic.aiResultText);
        appendNonGoalIssues(rep, project.stations.logic.aiResultText);
        project.stations.logic.lastReport = rep;
        if (rep.ok) {
          V.recordEvidence(project, "logic", { type: "logic_verify", summary: "3단계 로직 JSON 자동 검증 PASS", result: "PASS" });
        }
        markDirty();
        renderReportBlock(el.lReport, rep, el.lFixBox, el.lFixOutput, "3단계 · 시스템/로직 보정");
        renderStationNav();
        renderShardingBar();
      });
    }

    // Stage 4 bindings
    function bindWorldInput(node, fn) {
      if (!node) return;
      node.addEventListener("input", function () {
        fn(node.value);
        markDirty();
        if (el.wPrompt) el.wPrompt.value = decorateWithShardingContext("world", I.buildWorldPrompt(project));
      });
    }
    bindWorldInput(el.wZones, function (v) { project.stations.world.zones = M.parseListText(v); });
    bindWorldInput(el.wConns, function (v) { project.stations.world.connections = M.parseListText(v); });
    bindWorldInput(el.wSpawns, function (v) { project.stations.world.spawnSummary = v; });
    bindWorldInput(el.wDialogues, function (v) { project.stations.world.dialogueSummary = v; });
    if (el.wAiInput) {
      el.wAiInput.addEventListener("input", function () { project.stations.world.aiResultText = el.wAiInput.value; markDirty(); });
    }
    if (el.wCopyPrompt) el.wCopyPrompt.addEventListener("click", function () { copyText(el.wPrompt.value, "4단계 발주 프롬프트를 복사했어요.", el.wPrompt); });
    if (el.wCopyFix) el.wCopyFix.addEventListener("click", function () { copyText(el.wFixOutput.value, "4단계 보정 지시문을 복사했어요.", el.wFixOutput); });
    if (el.wVerifyBtn) {
      el.wVerifyBtn.addEventListener("click", function () {
        project.stations.world.aiResultText = el.wAiInput ? el.wAiInput.value : "";
        var rep = V.verifyWorldJson(project.stations.world.aiResultText, project);
        appendNonGoalIssues(rep, project.stations.world.aiResultText);
        project.stations.world.lastReport = rep;
        if (rep.ok) {
          V.recordEvidence(project, "world", { type: "world_verify", summary: "4단계 월드 JSON 자동 검증 PASS", result: "PASS" });
        }
        markDirty();
        renderReportBlock(el.wReport, rep, el.wFixBox, el.wFixOutput, "4단계 · 레벨/콘텐츠 보정");
        renderStationNav();
        renderShardingBar();
      });
    }

    // Stage 5 bindings
    if (el.qBudget) el.qBudget.addEventListener("input", function () { project.stations.qa.frameBudgetMs = Number(el.qBudget.value) || 16.7; markDirty(); });
    if (el.qHitch) el.qHitch.addEventListener("input", function () { project.stations.qa.maxHitchMs = Number(el.qHitch.value) || 0; markDirty(); });
    if (el.qNotes) el.qNotes.addEventListener("input", function () { project.stations.qa.notes = el.qNotes.value; markDirty(); });
    if (el.qRunBtn) {
      el.qRunBtn.addEventListener("click", function () {
        var rep = V.verifyCrossStageIntegrity(project);
        appendNonGoalIssues(rep, project.stations.qa.notes || "");
        project.stations.qa.lastCrossReport = rep;
        if (rep.ok) {
          V.recordEvidence(project, "qa", { type: "qa_cross_verify", summary: "5단계 교차 무결성 검사 PASS", result: "PASS" });
        }
        markDirty();
        renderReportBlock(el.qReport, rep, null, null, "5단계 · QA/밸런스 보정");
        if (el.qFixOutput) el.qFixOutput.value = I.buildQaFixPrompt(project, rep);
        renderStationNav();
        renderShardingBar();
      });
    }
    if (el.qCopyFix) el.qCopyFix.addEventListener("click", function () { copyText(el.qFixOutput.value, "QA 수정 발주 프롬프트를 복사했어요.", el.qFixOutput); });

    // Stage 6 bindings
    if (el.rVersion) el.rVersion.addEventListener("input", function () { project.stations.release.targetVersion = el.rVersion.value; markDirty(); renderReleaseView(); });
    if (el.rNote) el.rNote.addEventListener("input", function () { project.stations.release.bundleNote = el.rNote.value; markDirty(); renderReleaseView(); });
    if (el.rCopyPrompt) el.rCopyPrompt.addEventListener("click", function () { copyText(el.rPrompt.value, "최종 연동 지시문을 복사했어요.", el.rPrompt); });
    if (el.rExportBundle) {
      el.rExportBundle.addEventListener("click", function () {
        var bundle = V.buildReleaseBundle(project);
        project.stations.release.lastBundleSummary = { exportedAt: bundle.exportedAt, includedCount: bundle.includedStations.length };
        downloadJsonFile("project-bundle.json", JSON.stringify(bundle, null, 2));
        showToast("project-bundle.json을 내보냈어요 (검수 통과 " + bundle.includedStations.length + "개 단계).", "ok");
      });
    }
    if (el.rExportProject) {
      el.rExportProject.addEventListener("click", function () { saveNow(true); });
    }
  }

  function hydrateIfEnabled() {
    if (CPT.storage && typeof CPT.storage.isEnabled === "function" && CPT.storage.isEnabled()) {
      var loaded = persistence.loadFromStorage();
      if (loaded) {
        project = loaded;
        // Studio draft (characterRole, images, input text) is owned and restored by CPT.app/storage.
        // Only apply studioSnapshot during explicit importProjectJson or restoreCheckpoint.
      }
    }
  }

  window.CPT.workbench = {
    getProject: function () { return M.normalizeProject(JSON.parse(JSON.stringify(project))); },
    setStation: setStation,
    saveNow: saveNow,
    createCheckpoint: createCheckpoint,
    restoreCheckpoint: restoreCheckpointById,
    listCheckpoints: function () { return persistence.listCheckpoints(); },
    exportProjectJson: function () { syncStudioSnapshotIntoProject(); return M.exportProjectJson(project); },
    importProjectJson: importProjectJsonText,
    getPersistenceState: function () { return persistence.getState(); },
    getShardingResult: getCurrentShardResult,
    recordStationEvidence: function (stationId, item) {
      var entry = V.recordEvidence(project, stationId, item);
      markDirty();
      renderShardingBar();
      showToast("증거가 기록되었어요 (" + M.getStationMeta(stationId).shortLabel + "): " + entry.summary, "ok");
      return entry;
    },
    sync3dVerifierState: function (config, evidence) {
      project.stations.assets.verifier3d = project.stations.assets.verifier3d || { config: {}, lastEvidence: null };
      if (config && typeof config === "object") {
        project.stations.assets.verifier3d.config = M.normalizeProject({
          stations: { assets: { verifier3d: { config: config } } }
        }).stations.assets.verifier3d.config;
      }
      if (evidence && typeof evidence === "object") {
        var cleanEv = M.stripLargeBinaryFields(evidence);
        project.stations.assets.verifier3d.lastEvidence = cleanEv;
        if (cleanEv.result === "PASS") {
          project.evidence = project.evidence || {};
          var list = Array.isArray(project.evidence.assets) ? project.evidence.assets : [];
          // Update existing 3d-glb evidence for the same filename instead of piling duplicates
          var replaced = false;
          for (var i = 0; i < list.length; i++) {
            if (list[i] && list[i].mode === "3d-glb" && list[i].filename === cleanEv.filename) {
              list[i] = Object.assign({ id: list[i].id || ("ev_3d_" + Date.now()) }, cleanEv);
              replaced = true;
              break;
            }
          }
          if (!replaced) {
            V.recordEvidence(project, "assets", cleanEv);
          } else {
            project.evidence.assets = list;
          }
        }
      }
      markDirty();
      renderShardingBar();
      renderStationNav();
    },
    ensureAssetsStation: function () { if (project.activeStation !== "assets") setStation("assets"); },
    notifyStudioDirty: function () { markDirty(); },
    onStorageToggle: function (enabled) {
      if (enabled) {
        persistence.saveNow(project, true);
        persistence.flushCheckpointsToStorage();
      } else {
        persistence.clearStorage();
      }
      renderSaveStatus();
    },
    onBeforeReset: function () {
      persistence.createAutoBackupBeforeOverwrite(project, "새 캐릭터 초기화");
      renderCheckpointDrawer();
    }
  };

  hydrateIfEnabled();
  bindEvents();
  renderAll();
})();
