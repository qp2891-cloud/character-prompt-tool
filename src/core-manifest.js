(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.core = root.CPT.core || {};
    root.CPT.core.manifest = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";

  var SCHEMA_VERSION = "1.2";
  var STATION_IDS = ["design", "assets", "logic", "world", "qa", "release"];
  var STATION_STATUSES = ["DRAFT", "VERIFIED", "LOCKED"];

  var STATION_META = [
    { id: "design", num: 1, shortLabel: "기획/설계", label: "1단계 · 기획/설계", desc: "핵심 루프·아트 스타일 락·금지 사항 정의" },
    { id: "assets", num: 2, shortLabel: "에셋 제작", label: "2단계 · 에셋 제작/가공", desc: "프롬프트·가공·픽셀 역검증 스튜디오" },
    { id: "logic", num: 3, shortLabel: "시스템/로직", label: "3단계 · 시스템/로직", desc: "상태 머신·수식·순수 로직 분리 검증" },
    { id: "world", num: 4, shortLabel: "레벨/콘텐츠", label: "4단계 · 레벨/콘텐츠", desc: "존 연결·스폰/드랍·대사 트리 검증" },
    { id: "qa", num: 5, shortLabel: "QA/밸런스", label: "5단계 · QA/밸런스 검수", desc: "단계 간 교차 참조·프레임 지연·육안 체크" },
    { id: "release", num: 6, shortLabel: "빌드/출고", label: "6단계 · 빌드/출고", desc: "검수 통과 번들·엔진별 연동 매니페스트" }
  ];

  var ASSET_CATEGORIES = [
    { id: "character_playable", label: "캐릭터(플레이어블)", role: "customizable" },
    { id: "character_npc", label: "캐릭터(적군·NPC)", role: "fixed" },
    { id: "equipment", label: "장비·아이템 파츠", role: "customizable" },
    { id: "prop_tile", label: "환경 프롭·타일/배경", role: "fixed" },
    { id: "ui_icon", label: "UI 아이콘", role: "fixed" }
  ];

  var ENGINES = [
    { id: "threejs", label: "Web / Three.js" },
    { id: "canvas2d", label: "Web / Canvas2D" },
    { id: "godot4", label: "Godot 4" }
  ];

  function isPlainObject(v) {
    return Boolean(v) && typeof v === "object" && !Array.isArray(v);
  }

  function sanitizeText(v, maxLen) {
    if (typeof v !== "string") return "";
    var out = v.replace(/\u0000/g, "").trim();
    if (typeof maxLen === "number" && maxLen > 0 && out.length > maxLen) {
      return out.slice(0, maxLen);
    }
    return out;
  }

  function parseListText(val) {
    if (Array.isArray(val)) {
      return val
        .map(function (item) { return sanitizeText(String(item || ""), 160); })
        .filter(Boolean);
    }
    if (typeof val !== "string") return [];
    return val
      .split(/[\r\n,;]+/)
      .map(function (item) { return sanitizeText(item, 160); })
      .filter(Boolean);
  }

  function normalizeEngineId(raw) {
    var s = String(raw || "").toLowerCase();
    if (s === "canvas2d" || s === "canvas") return "canvas2d";
    if (s === "godot4" || s === "godot") return "godot4";
    return "threejs";
  }

  function normalizeDimension(raw) {
    return String(raw || "").toLowerCase() === "3d" ? "3d" : "2d";
  }

  function normalizeStationId(raw) {
    var s = String(raw || "");
    return STATION_IDS.indexOf(s) !== -1 ? s : "assets";
  }

  function normalizeStatus(raw) {
    var s = String(raw || "").toUpperCase();
    return STATION_STATUSES.indexOf(s) !== -1 ? s : "DRAFT";
  }

  function normalizeAssetCategory(raw) {
    var s = String(raw || "");
    for (var i = 0; i < ASSET_CATEGORIES.length; i++) {
      if (ASSET_CATEGORIES[i].id === s) return s;
    }
    return "character_npc";
  }

  function stripLargeBinaryFields(obj) {
    if (obj === null || obj === undefined) return obj;
    if (typeof ArrayBuffer !== "undefined" && (obj instanceof ArrayBuffer || (typeof ArrayBuffer.isView === "function" && ArrayBuffer.isView(obj)))) {
      return null;
    }
    if (Array.isArray(obj)) {
      return obj.map(stripLargeBinaryFields);
    }
    if (!isPlainObject(obj)) return obj;
    var out = {};
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = obj[k];
      if (typeof v === "string" && (v.indexOf("data:image/") === 0 || k === "previewUrl" || k === "dataUrl" || k === "rawBase64")) {
        out[k] = "";
        continue;
      }
      out[k] = stripLargeBinaryFields(v);
    }
    return out;
  }

  function createDefaultProject() {
    var nowIso = new Date().toISOString();
    return {
      schemaVersion: SCHEMA_VERSION,
      meta: {
        name: "새 게임 프로젝트",
        genre: "액션 RPG",
        engine: "threejs",
        dimension: "2d",
        artStyleLock: "선명한 외곽선, 2등신~3등신, 그림자 없는 중립 단색 배경",
        coordSpace: "cell",
        updatedAt: nowIso
      },
      activeStation: "assets",
      sharding: {
        mode: "sharded"
      },
      evidence: {
        design: [],
        assets: [],
        logic: [],
        world: [],
        qa: [],
        release: []
      },
      stationStatus: {
        design: "DRAFT",
        assets: "DRAFT",
        logic: "DRAFT",
        world: "DRAFT",
        qa: "DRAFT",
        release: "DRAFT"
      },
      stations: {
        design: {
          coreLoop: "탐색 → 전투/채집 → 장비 제작 → 다음 구역 진입",
          targetAudience: "1인·소규모 인디 웹/PC 게이머",
          entities: ["player_hero", "slime_enemy", "iron_sword", "hub_village"],
          nonGoals: ["외부 유료 전용 툴 의존 금지", "멀티플레이 서버 구현 제외", "복잡한 과금 상점 제외"],
          aiResultText: "",
          lastReport: null
        },
        assets: {
          assetCategory: "character_npc",
          registry: [
            { id: "player_hero", label: "주인공 기본 몸체", category: "character_playable", animKeys: ["idle", "walk", "run", "attack"] },
            { id: "slime_enemy", label: "슬라임 적군", category: "character_npc", animKeys: ["idle", "walk", "hit"] }
          ],
          studioSnapshot: null,
          verifier3d: {
            config: {
              triBudget: 15000,
              groundTolM: 0.02,
              minHeightM: 1.4,
              maxHeightM: 2.0,
              enforceSockets: false,
              requiredSockets: ["head", "rarm", "larm", "core", "legs", "shell"],
              requiredClips: ["Idle", "Walk", "Run", "Action", "Hit"]
            },
            lastEvidence: null
          }
        },
        logic: {
          fsmStates: ["idle", "walk", "attack", "hit", "dead"],
          fsmTransitions: [
            "idle -> walk (move_input)",
            "walk -> idle (stop_input)",
            "idle -> attack (attack_input)",
            "walk -> attack (attack_input)",
            "attack -> idle (anim_end)",
            "idle -> hit (damaged)",
            "hit -> dead (hp_lte_0)",
            "hit -> idle (recover)"
          ],
          formulas: "damage = max(1, atk - def); critChance = 0.15; dropSum = 1.0",
          pureLogicRule: "렌더러/DOM/브라우저 전역 의존성 0%, 순수 함수와 명시적 상태 객체만 사용",
          aiResultText: "",
          lastReport: null
        },
        world: {
          zones: ["hub_village", "forest_gate", "ruins_core"],
          connections: ["hub_village -> forest_gate", "forest_gate -> ruins_core", "forest_gate -> hub_village"],
          spawnSummary: "forest_gate: slime_enemy (확률 0.7), player_hero (스폰)",
          dialogueSummary: "dlg_intro -> dlg_quest_accept -> end",
          aiResultText: "",
          lastReport: null
        },
        qa: {
          frameBudgetMs: 16.7,
          maxHitchMs: 0,
          visualChecklist: [
            { id: "before_after", label: "변경 전/후 스크린샷 비교 완료", checked: false },
            { id: "mobile_layout", label: "모바일/좁은 화면 가로 넘침 0px 확인", checked: false },
            { id: "alpha_clean", label: "배경 투명도·테두리 잔여 색 없음 확인", checked: false },
            { id: "console_clean", label: "브라우저 콘솔 오류 0건 확인", checked: false }
          ],
          notes: "",
          lastCrossReport: null
        },
        release: {
          targetVersion: "0.1.0",
          bundleNote: "",
          lastBundleSummary: null
        }
      }
    };
  }

  function normalizeRegistry(rawList) {
    if (!Array.isArray(rawList)) return [];
    var seen = {};
    var out = [];
    for (var i = 0; i < rawList.length; i++) {
      var item = rawList[i];
      if (!isPlainObject(item)) continue;
      var id = sanitizeText(item.id, 64);
      if (!id || seen[id]) continue;
      seen[id] = true;
      out.push({
        id: id,
        label: sanitizeText(item.label, 80) || id,
        category: normalizeAssetCategory(item.category),
        animKeys: parseListText(item.animKeys)
      });
    }
    return out;
  }

  function normalizeProject(raw, opts) {
    var options = isPlainObject(opts) ? opts : {};
    var def = createDefaultProject();
    if (!isPlainObject(raw)) return def;

    var meta = isPlainObject(raw.meta) ? raw.meta : {};
    var stStatus = isPlainObject(raw.stationStatus) ? raw.stationStatus : {};
    var stations = isPlainObject(raw.stations) ? raw.stations : {};

    var d = isPlainObject(stations.design) ? stations.design : {};
    var a = isPlainObject(stations.assets) ? stations.assets : {};
    var l = isPlainObject(stations.logic) ? stations.logic : {};
    var w = isPlainObject(stations.world) ? stations.world : {};
    var q = isPlainObject(stations.qa) ? stations.qa : {};
    var r = isPlainObject(stations.release) ? stations.release : {};

    var studioSnap = isPlainObject(a.studioSnapshot) ? a.studioSnapshot : null;
    if (studioSnap && options.stripBinaries) {
      studioSnap = stripLargeBinaryFields(studioSnap);
    }

    var checklistSrc = Array.isArray(q.visualChecklist) && q.visualChecklist.length > 0
      ? q.visualChecklist
      : def.stations.qa.visualChecklist;
    var checklist = checklistSrc.map(function (c, idx) {
      var co = isPlainObject(c) ? c : {};
      return {
        id: sanitizeText(co.id, 48) || ("check_" + (idx + 1)),
        label: sanitizeText(co.label, 120) || ("체크 항목 " + (idx + 1)),
        checked: Boolean(co.checked)
      };
    });

    var frameBudget = Number(q.frameBudgetMs);
    if (!Number.isFinite(frameBudget) || frameBudget <= 0) frameBudget = 16.7;
    var maxHitch = Number(q.maxHitchMs);
    if (!Number.isFinite(maxHitch) || maxHitch < 0) maxHitch = 0;

    var shardingObj = isPlainObject(raw.sharding) ? raw.sharding : {};
    var evSrc = isPlainObject(raw.evidence) ? raw.evidence : {};
    var evOut = {};
    STATION_IDS.forEach(function (sid) {
      var list = Array.isArray(evSrc[sid]) ? evSrc[sid] : [];
      evOut[sid] = list
        .filter(isPlainObject)
        .slice(-30)
        .map(function (it, idx) {
          return {
            id: sanitizeText(it.id, 64) || ("ev_" + sid + "_" + (idx + 1)),
            type: sanitizeText(it.type, 40) || "auto_verify",
            summary: sanitizeText(it.summary, 240) || "검증 기록",
            result: String(it.result || "PASS").toUpperCase(),
            timestamp: sanitizeText(it.timestamp, 40) || new Date().toISOString(),
            overrideReason: sanitizeText(it.overrideReason, 240)
          };
        });
    });

    return {
      schemaVersion: SCHEMA_VERSION,
      meta: {
        name: sanitizeText(meta.name, 100) || def.meta.name,
        genre: sanitizeText(meta.genre, 60) || def.meta.genre,
        engine: normalizeEngineId(meta.engine),
        dimension: normalizeDimension(meta.dimension),
        artStyleLock: sanitizeText(meta.artStyleLock, 260) || def.meta.artStyleLock,
        coordSpace: meta.coordSpace === "sheet" ? "sheet" : "cell",
        updatedAt: sanitizeText(meta.updatedAt, 40) || new Date().toISOString()
      },
      activeStation: normalizeStationId(raw.activeStation),
      sharding: {
        mode: shardingObj.mode === "full" ? "full" : "sharded"
      },
      evidence: evOut,
      stationStatus: {
        design: normalizeStatus(stStatus.design),
        assets: normalizeStatus(stStatus.assets),
        logic: normalizeStatus(stStatus.logic),
        world: normalizeStatus(stStatus.world),
        qa: normalizeStatus(stStatus.qa),
        release: normalizeStatus(stStatus.release)
      },
      stations: {
        design: {
          coreLoop: sanitizeText(d.coreLoop, 500),
          targetAudience: sanitizeText(d.targetAudience, 160),
          entities: Array.isArray(d.entities) || typeof d.entities === "string" ? parseListText(d.entities) : def.stations.design.entities.slice(),
          nonGoals: Array.isArray(d.nonGoals) || typeof d.nonGoals === "string" ? parseListText(d.nonGoals) : def.stations.design.nonGoals.slice(),
          aiResultText: typeof d.aiResultText === "string" ? d.aiResultText : "",
          lastReport: isPlainObject(d.lastReport) ? d.lastReport : null
        },
        assets: {
          assetCategory: normalizeAssetCategory(a.assetCategory),
          registry: Array.isArray(a.registry) ? normalizeRegistry(a.registry) : def.stations.assets.registry.slice(),
          studioSnapshot: studioSnap,
          verifier3d: (function () {
            var v3 = isPlainObject(a.verifier3d) ? a.verifier3d : {};
            var cfg = isPlainObject(v3.config) ? v3.config : {};
            var defCfg = def.stations.assets.verifier3d.config;
            var triBudget = Number(cfg.triBudget);
            var groundTolM = Number(cfg.groundTolM);
            var minHeightM = Number(cfg.minHeightM);
            var maxHeightM = Number(cfg.maxHeightM);
            return {
              config: {
                triBudget: Number.isFinite(triBudget) && triBudget > 0 ? Math.round(triBudget) : defCfg.triBudget,
                groundTolM: Number.isFinite(groundTolM) && groundTolM >= 0 ? groundTolM : defCfg.groundTolM,
                minHeightM: Number.isFinite(minHeightM) && minHeightM >= 0 ? minHeightM : defCfg.minHeightM,
                maxHeightM: Number.isFinite(maxHeightM) && maxHeightM > 0 ? maxHeightM : defCfg.maxHeightM,
                enforceSockets: Boolean(cfg.enforceSockets),
                requiredSockets: Array.isArray(cfg.requiredSockets) || typeof cfg.requiredSockets === "string"
                  ? parseListText(cfg.requiredSockets)
                  : defCfg.requiredSockets.slice(),
                requiredClips: Array.isArray(cfg.requiredClips) || typeof cfg.requiredClips === "string"
                  ? parseListText(cfg.requiredClips)
                  : defCfg.requiredClips.slice()
              },
              lastEvidence: isPlainObject(v3.lastEvidence) ? stripLargeBinaryFields(v3.lastEvidence) : null
            };
          })()
        },
        logic: {
          fsmStates: Array.isArray(l.fsmStates) || typeof l.fsmStates === "string" ? parseListText(l.fsmStates) : def.stations.logic.fsmStates.slice(),
          fsmTransitions: Array.isArray(l.fsmTransitions) || typeof l.fsmTransitions === "string" ? parseListText(l.fsmTransitions) : def.stations.logic.fsmTransitions.slice(),
          formulas: sanitizeText(l.formulas, 800),
          pureLogicRule: sanitizeText(l.pureLogicRule, 300) || def.stations.logic.pureLogicRule,
          aiResultText: typeof l.aiResultText === "string" ? l.aiResultText : "",
          lastReport: isPlainObject(l.lastReport) ? l.lastReport : null
        },
        world: {
          zones: Array.isArray(w.zones) || typeof w.zones === "string" ? parseListText(w.zones) : def.stations.world.zones.slice(),
          connections: Array.isArray(w.connections) || typeof w.connections === "string" ? parseListText(w.connections) : def.stations.world.connections.slice(),
          spawnSummary: sanitizeText(w.spawnSummary, 600),
          dialogueSummary: sanitizeText(w.dialogueSummary, 600),
          aiResultText: typeof w.aiResultText === "string" ? w.aiResultText : "",
          lastReport: isPlainObject(w.lastReport) ? w.lastReport : null
        },
        qa: {
          frameBudgetMs: frameBudget,
          maxHitchMs: maxHitch,
          visualChecklist: checklist,
          notes: sanitizeText(q.notes, 1000),
          lastCrossReport: isPlainObject(q.lastCrossReport) ? q.lastCrossReport : null
        },
        release: {
          targetVersion: sanitizeText(r.targetVersion, 40) || "0.1.0",
          bundleNote: sanitizeText(r.bundleNote, 500),
          lastBundleSummary: isPlainObject(r.lastBundleSummary) ? r.lastBundleSummary : null
        }
      }
    };
  }

  function exportProjectJson(project, opts) {
    var normalized = normalizeProject(project, opts);
    normalized.meta.updatedAt = new Date().toISOString();
    return JSON.stringify(normalized, null, 2);
  }

  function importProjectJson(jsonStr) {
    if (typeof jsonStr !== "string" || !jsonStr.trim()) {
      return { ok: false, error: "비어 있는 JSON 파일이에요.", project: null };
    }
    var parsed;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (_err) {
      return { ok: false, error: "JSON 형식이 올바르지 않아요. 괄호·쉼표를 확인해 주세요.", project: null };
    }
    if (!isPlainObject(parsed)) {
      return { ok: false, error: "project.json 최상위 값은 객체({})여야 해요.", project: null };
    }
    if (!parsed.meta && !parsed.stations) {
      return { ok: false, error: "project.json 필수 항목(meta 또는 stations)이 없어요.", project: null };
    }
    return { ok: true, error: null, project: normalizeProject(parsed) };
  }

  function computeStationBadge(status, warnCount) {
    if (warnCount && warnCount > 0) {
      return { code: "WARN", label: "WARN", cssClass: "is-warn" };
    }
    if (status === "VERIFIED" || status === "LOCKED") {
      return { code: "PASS", label: status === "LOCKED" ? "LOCK" : "PASS", cssClass: "is-pass" };
    }
    return { code: "TODO", label: "TODO", cssClass: "is-todo" };
  }

  function getEngineLabel(engineId) {
    for (var i = 0; i < ENGINES.length; i++) {
      if (ENGINES[i].id === engineId) return ENGINES[i].label;
    }
    return "Web / Three.js";
  }

  function getStationMeta(stationId) {
    for (var i = 0; i < STATION_META.length; i++) {
      if (STATION_META[i].id === stationId) return STATION_META[i];
    }
    return STATION_META[1];
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    STATION_IDS: STATION_IDS,
    STATION_META: STATION_META,
    STATION_STATUSES: STATION_STATUSES,
    ASSET_CATEGORIES: ASSET_CATEGORIES,
    ENGINES: ENGINES,
    sanitizeText: sanitizeText,
    parseListText: parseListText,
    normalizeProject: normalizeProject,
    createDefaultProject: createDefaultProject,
    exportProjectJson: exportProjectJson,
    importProjectJson: importProjectJson,
    computeStationBadge: computeStationBadge,
    getEngineLabel: getEngineLabel,
    getStationMeta: getStationMeta,
    stripLargeBinaryFields: stripLargeBinaryFields
  };
});
