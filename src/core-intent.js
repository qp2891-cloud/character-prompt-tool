(function (root, factory) {
  "use strict";
  var manifestMod = (typeof module !== "undefined" && module.exports && typeof require === "function")
    ? require("./core-manifest.js")
    : (root && root.CPT && root.CPT.core ? root.CPT.core.manifest : null);
  var api = factory(manifestMod);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.core = root.CPT.core || {};
    root.CPT.core.intent = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function (manifest) {
  "use strict";

  function engineLabel(id) {
    if (manifest && typeof manifest.getEngineLabel === "function") {
      return manifest.getEngineLabel(id);
    }
    if (id === "canvas2d") return "Web / Canvas2D";
    if (id === "godot4") return "Godot 4";
    return "Web / Three.js";
  }

  function buildIntentLockHeader(project, stationId, options) {
    var opts = options || {};
    var p = project || {};
    var meta = p.meta || {};
    var design = (p.stations && p.stations.design) || {};
    var nonGoals = Array.isArray(design.nonGoals) ? design.nonGoals : [];
    var stMeta = manifest && typeof manifest.getStationMeta === "function"
      ? manifest.getStationMeta(stationId)
      : { label: stationId || "작업" };

    var lines = [
      "[INTENT-LOCK HEADER — 절대 변경 금지]",
      "- 프로젝트: " + (meta.name || "새 게임 프로젝트") + " (" + (meta.genre || "장르 미지정") + ")",
      "- 대상 단계: " + (opts.stageLabel || stMeta.label),
      "- 대상 엔진 / 차원: " + engineLabel(meta.engine) + " / " + String(meta.dimension || "2d").toUpperCase(),
      "- 대상 파일: " + (opts.targetFile || "project.json"),
      "- 좌표계 / 해상도: " + (opts.coordSpace || meta.coordSpace || "cell") + (opts.resolution ? " / " + opts.resolution : ""),
      "- 아트 스타일 락: " + (meta.artStyleLock || "명시된 기준본 유지"),
      "- 금지 규칙(Non-Goals): " + (nonGoals.length > 0 ? nonGoals.join(" · ") : "외부 유료·전용 툴 언급 및 임의 스코프 확장 금지")
    ];
    return lines.join("\n");
  }

  function buildEchoGate(extraKeys) {
    var keys = Array.isArray(extraKeys) && extraKeys.length > 0
      ? extraKeys
      : ["project", "dimension", "engine", "targetFile", "forbidden"];
    return [
      "[실행 전 복창 게이트 (Echo-Before-Execute)]",
      "본 작업을 시작하기 전에 먼저 내가 이해한 핵심 조건 5줄을 아래 키로 선언하세요.",
      "- 필수 확인 키: " + keys.join(", "),
      "- 위 조건 중 하나라도 모호하거나 상충하면 코드를 작성하지 말고 즉시 중단하여 질문하세요."
    ].join("\n");
  }

  function buildDesignPrompt(project) {
    var meta = (project && project.meta) || {};
    var d = (project && project.stations && project.stations.design) || {};
    var entities = Array.isArray(d.entities) ? d.entities : [];
    var nonGoals = Array.isArray(d.nonGoals) ? d.nonGoals : [];

    var lines = [
      buildIntentLockHeader(project, "design", { targetFile: "design_contract.json" }),
      "",
      buildEchoGate(["genre", "dimension", "coreLoop", "entities", "nonGoals"]),
      "",
      "[요청 작업: 기획서·데이터 스키마 초안 작성]",
      "- 핵심 루프: " + (d.coreLoop || "(입력 필요)"),
      "- 대상 플레이어: " + (d.targetAudience || "인디 웹/PC 게이머"),
      "- 핵심 엔티티 ID 목록: " + (entities.length > 0 ? entities.join(", ") : "(미정)"),
      "- 금지 사항(Non-Goals): " + (nonGoals.length > 0 ? nonGoals.join(", ") : "(없음)"),
      "",
      "[출력 형식 — 순수 JSON만 반환]",
      JSON.stringify({
        projectName: meta.name || "새 게임 프로젝트",
        genre: meta.genre || "액션 RPG",
        dimension: meta.dimension || "2d",
        engine: meta.engine || "threejs",
        coreLoop: d.coreLoop || "탐색 -> 전투 -> 성장",
        artStyleLock: meta.artStyleLock || "",
        entities: entities,
        nonGoals: nonGoals
      }, null, 2)
    ];
    return lines.join("\n");
  }

  function buildLogicPrompt(project) {
    var l = (project && project.stations && project.stations.logic) || {};
    var states = Array.isArray(l.fsmStates) ? l.fsmStates : [];
    var trans = Array.isArray(l.fsmTransitions) ? l.fsmTransitions : [];

    var lines = [
      buildIntentLockHeader(project, "logic", { targetFile: "logic_rules.json" }),
      "",
      buildEchoGate(["initialState", "states", "transitions", "formulas", "pureLogicOnly"]),
      "",
      "[요청 작업: 시스템/로직 계약 및 밸런스 JSON 설계]",
      "- 상태 목록(FSM): " + (states.join(", ") || "idle"),
      "- 전이 규칙: " + (trans.join(" / ") || "미정"),
      "- 핵심 수식: " + (l.formulas || "미정"),
      "- 순수 로직 분리 규칙: " + (l.pureLogicRule || "DOM/렌더러 의존성 0%"),
      "",
      "[반환 JSON 스키마 — 코드 구현 전 검증용]",
      JSON.stringify({
        initialState: states[0] || "idle",
        states: states.length > 0 ? states : ["idle"],
        transitions: trans.length > 0 ? [{ from: states[0] || "idle", to: states[1] || "idle", condition: "move_input" }] : [],
        pureLogicOnly: true,
        usesDomOrRenderer: false,
        formulas: [{ name: "base_damage", expression: "max(1, atk - def)", min: 1, max: 999 }],
        dropTable: [{ id: "common", probability: 0.7 }, { id: "rare", probability: 0.3 }]
      }, null, 2)
    ];
    return lines.join("\n");
  }

  function buildWorldPrompt(project) {
    var w = (project && project.stations && project.stations.world) || {};
    var reg = (project && project.stations && project.stations.assets && Array.isArray(project.stations.assets.registry))
      ? project.stations.assets.registry
      : [];
    var regIds = reg.map(function (r) { return r.id; });

    var lines = [
      buildIntentLockHeader(project, "world", { targetFile: "world_content.json" }),
      "",
      buildEchoGate(["startZone", "zones", "exits", "registeredAssets", "dialogueKeys"]),
      "",
      "[요청 작업: 레벨/콘텐츠 연결 그래프 및 스폰/대사 JSON 설계]",
      "- 존 목록: " + ((w.zones || []).join(", ") || "hub_village"),
      "- 존 연결: " + ((w.connections || []).join(" / ") || "미정"),
      "- 등록된 에셋 ID(이 목록 외 참조 금지): " + (regIds.join(", ") || "(2단계 에셋 목록 비어 있음)"),
      "- 스폰/드랍 메모: " + (w.spawnSummary || "미정"),
      "- 대사 트리 메모: " + (w.dialogueSummary || "미정"),
      "",
      "[반환 JSON 스키마 — 자동 무결성 검증용]",
      JSON.stringify({
        startZone: (w.zones && w.zones[0]) || "hub_village",
        zones: [
          {
            id: (w.zones && w.zones[0]) || "hub_village",
            exits: (w.zones && w.zones[1]) ? [w.zones[1]] : [],
            spawns: regIds[0] ? [{ assetId: regIds[0], rate: 1.0 }] : []
          }
        ],
        dialogues: {
          dlg_intro: { text: "시작 대사", next: "end" }
        }
      }, null, 2)
    ];
    return lines.join("\n");
  }

  function buildCorrectionPrompt(stationLabel, issues, project) {
    var list = Array.isArray(issues) ? issues : [];
    var lines = [
      buildIntentLockHeader(project || {}, "qa", { stageLabel: stationLabel || "보정 작업", targetFile: "수정 대상 JSON/코드" }),
      "",
      buildEchoGate(["targetIssues", "keepUnchanged", "verifyAfterFix"]),
      "",
      "[원클릭 보정 지시문 — 불일치 항목만 수정]",
      "정상 통과한 항목은 절대 건드리지 말고, 아래 검출된 불일치 항목만 수정해 다시 제출하세요."
    ];
    if (list.length === 0) {
      lines.push("- 검출된 불일치 항목이 없습니다.");
    } else {
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        var sev = it.severity === "error" ? "[오류]" : "[경고]";
        lines.push((i + 1) + ". " + sev + " " + (it.message || String(it)));
      }
    }
    lines.push("", "수정 후 변경된 항목만 요약하고 전체 JSON을 다시 반환하세요.");
    return lines.join("\n");
  }

  function buildQaFixPrompt(project, report) {
    var issues = (report && Array.isArray(report.issues)) ? report.issues : [];
    var qa = (project && project.stations && project.stations.qa) || {};
    var extra = issues.slice();
    if (qa.maxHitchMs > 0 && qa.maxHitchMs > (qa.frameBudgetMs || 16.7)) {
      extra.push({
        severity: "warn",
        message: "최대 프레임 지연(" + qa.maxHitchMs + "ms)이 목표 예산(" + (qa.frameBudgetMs || 16.7) + "ms)을 초과했습니다."
      });
    }
    if (qa.notes && qa.notes.trim()) {
      extra.push({ severity: "warn", message: "육안 검수 메모: " + qa.notes.trim() });
    }
    return buildCorrectionPrompt("5단계 · QA/밸런스 검수 보정", extra, project);
  }

  function buildReleasePrompt(project, bundle) {
    var meta = (project && project.meta) || {};
    var rel = (project && project.stations && project.stations.release) || {};
    var verified = bundle && Array.isArray(bundle.includedStations) ? bundle.includedStations : [];
    var dirs = bundle && Array.isArray(bundle.directoryManifest) ? bundle.directoryManifest : [];

    var lines = [
      buildIntentLockHeader(project, "release", { targetFile: "project-bundle.json" }),
      "",
      buildEchoGate(["engine", "version", "includedStations", "directoryLayout", "noUnverified"]),
      "",
      "[최종 빌드/출고 연동 지시문]",
      "- 목표 버전: " + (rel.targetVersion || "0.1.0"),
      "- 대상 엔진: " + engineLabel(meta.engine),
      "- 포함된 검수 통과 스테이션: " + (verified.length > 0 ? verified.join(", ") : "(아직 VERIFIED 스테이션 없음)"),
      "- 디렉터리 구조 매니페스트:",
      dirs.map(function (d) { return "  - " + d; }).join("\n"),
      "- 비고: " + (rel.bundleNote || "검수 완료(VERIFIED) 항목만 반영하세요."),
      "",
      "작업 브랜치를 분리해 연동하고, 연동 완료 후 빌드/실행 콘솔 오류 0건 및 전후 스크린샷을 보고하세요."
    ];
    return lines.join("\n");
  }

  function sanitizeFileSlug(str) {
    var clean = String(str || "all").trim().toLowerCase().replace(/[^a-z0-9가-힣_-]+/g, "_");
    return clean.replace(/^_+|_+$/g, "") || "all";
  }

  function buildShardSlice(project, stationId, entityId) {
    var p = project || {};
    var st = p.stations || {};
    var targetId = String(entityId || "").trim();
    var slice = {};
    var upstream = {};
    var excluded = [];
    var allStations = ["design", "assets", "logic", "world", "qa", "release"];

    allStations.forEach(function (id) {
      if (id !== stationId) excluded.push(id);
    });

    if (stationId === "design") {
      var d = st.design || {};
      slice = {
        coreLoop: d.coreLoop || "",
        targetAudience: d.targetAudience || "",
        entities: targetId ? (d.entities || []).filter(function (e) { return e === targetId; }) : (d.entities || []),
        nonGoals: d.nonGoals || []
      };
      upstream = { projectName: (p.meta && p.meta.name) || "" };
    } else if (stationId === "assets") {
      var a = st.assets || {};
      var reg = Array.isArray(a.registry) ? a.registry : [];
      slice = {
        assetCategory: a.assetCategory || "character_npc",
        registry: targetId ? reg.filter(function (r) { return r.id === targetId; }) : reg
      };
      upstream = { designEntities: (st.design && st.design.entities) || [] };
    } else if (stationId === "logic") {
      var l = st.logic || {};
      slice = {
        fsmStates: targetId ? (l.fsmStates || []).filter(function (s) { return s === targetId; }) : (l.fsmStates || []),
        fsmTransitions: targetId ? (l.fsmTransitions || []).filter(function (t) { return t.indexOf(targetId) !== -1; }) : (l.fsmTransitions || []),
        formulas: l.formulas || "",
        pureLogicRule: l.pureLogicRule || ""
      };
      upstream = {
        assetIds: ((st.assets && st.assets.registry) || []).map(function (r) { return r.id; })
      };
    } else if (stationId === "world") {
      var w = st.world || {};
      slice = {
        zones: targetId ? (w.zones || []).filter(function (z) { return z === targetId; }) : (w.zones || []),
        connections: targetId ? (w.connections || []).filter(function (c) { return c.indexOf(targetId) !== -1; }) : (w.connections || []),
        spawnSummary: w.spawnSummary || "",
        dialogueSummary: w.dialogueSummary || ""
      };
      upstream = {
        registeredAssetIds: ((st.assets && st.assets.registry) || []).map(function (r) { return r.id; }),
        fsmStateCount: ((st.logic && st.logic.fsmStates) || []).length
      };
    } else if (stationId === "qa") {
      var q = st.qa || {};
      slice = {
        frameBudgetMs: q.frameBudgetMs || 16.7,
        maxHitchMs: q.maxHitchMs || 0,
        notes: q.notes || "",
        visualChecklist: (q.visualChecklist || []).filter(function (c) { return !c.checked; })
      };
      upstream = {
        stationStatus: p.stationStatus || {},
        registeredAssetIds: ((st.assets && st.assets.registry) || []).map(function (r) { return r.id; })
      };
    } else {
      var r = st.release || {};
      slice = {
        targetVersion: r.targetVersion || "0.1.0",
        bundleNote: r.bundleNote || ""
      };
      upstream = {
        verifiedStations: allStations.filter(function (id) {
          var s = (p.stationStatus && p.stationStatus[id]) || "DRAFT";
          return s === "VERIFIED" || s === "LOCKED";
        })
      };
    }

    return { slice: slice, upstream: upstream, excludedStations: excluded };
  }

  function compileShardedPrompt(project, opts) {
    var options = opts || {};
    var p = project || {};
    var stationId = options.stationId || p.activeStation || "design";
    var entityId = typeof options.entityId === "string" ? options.entityId.trim() : "";
    var mode = options.mode === "full" ? "full" : "sharded";
    var meta = p.meta || {};
    var design = (p.stations && p.stations.design) || {};
    var nonGoals = Array.isArray(design.nonGoals) ? design.nonGoals : [];

    var fullJson = JSON.stringify(p, null, 2);
    var built = buildShardSlice(p, stationId, entityId);
    var lockedContext = {
      name: meta.name || "",
      genre: meta.genre || "",
      engine: meta.engine || "threejs",
      dimension: meta.dimension || "2d",
      artStyleLock: meta.artStyleLock || "",
      nonGoals: nonGoals
    };
    var shardJson = JSON.stringify({
      stage: stationId,
      targetEntity: entityId || "stage_default",
      lockedContext: lockedContext,
      upstreamIds: built.upstream,
      workSlice: built.slice
    }, null, 2);

    var header = buildIntentLockHeader(p, stationId, {
      targetFile: mode === "sharded"
        ? "shard_" + stationId + "_" + sanitizeFileSlug(entityId || "stage") + ".md"
        : "project.json"
    });
    var echo = buildEchoGate(["stage", "lockedContext", "upstreamIds", "workSlice", "nonGoals"]);

    var body;
    var usedChars;
    if (mode === "full") {
      body = "[전체 스펙 모드 — project.json 전문 포함]\n```json\n" + fullJson + "\n```";
      usedChars = fullJson.length;
    } else {
      body = "[샤딩 컨텍스트 — 현재 작업 조각만 추출]\n- 제외된 타 스테이션: " + built.excludedStations.join(", ") + "\n```json\n" + shardJson + "\n```";
      usedChars = shardJson.length;
    }

    var fullChars = Math.max(1, fullJson.length);
    var shardChars = shardJson.length;
    var savedChars = mode === "sharded" ? Math.max(0, fullChars - shardChars) : 0;
    var savedPercent = mode === "sharded"
      ? Math.max(0, Math.min(99, Math.round((savedChars / fullChars) * 100)))
      : 0;

    var promptText = [header, "", echo, "", body].join("\n");
    var shardFilename = "shard_" + sanitizeFileSlug(stationId) + "_" + sanitizeFileSlug(entityId || "all") + ".md";
    var shardContent = "# Spec Shard: " + stationId + (entityId ? " / " + entityId : "") + "\n\n" + promptText + "\n";

    return {
      mode: mode,
      stationId: stationId,
      entityId: entityId,
      promptText: promptText,
      fullChars: fullChars,
      shardChars: usedChars,
      savedChars: savedChars,
      savedPercent: savedPercent,
      excludedStations: mode === "sharded" ? built.excludedStations : [],
      shardFilename: shardFilename,
      shardContent: shardContent
    };
  }

  return {
    buildIntentLockHeader: buildIntentLockHeader,
    buildEchoGate: buildEchoGate,
    buildDesignPrompt: buildDesignPrompt,
    buildLogicPrompt: buildLogicPrompt,
    buildWorldPrompt: buildWorldPrompt,
    buildCorrectionPrompt: buildCorrectionPrompt,
    buildQaFixPrompt: buildQaFixPrompt,
    buildReleasePrompt: buildReleasePrompt,
    compileShardedPrompt: compileShardedPrompt
  };
});
