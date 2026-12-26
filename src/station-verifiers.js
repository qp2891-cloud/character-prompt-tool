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
    root.CPT.core.verifiers = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function (manifest) {
  "use strict";

  function extractJsonObject(raw) {
    if (raw && typeof raw === "object") {
      return { ok: true, data: raw, error: null };
    }
    var text = typeof raw === "string" ? raw.trim() : "";
    if (!text) {
      return { ok: false, data: null, error: "검사할 JSON 텍스트를 붙여넣어 주세요." };
    }
    var fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
    var candidate = fenced ? fenced[1].trim() : text;
    try {
      return { ok: true, data: JSON.parse(candidate), error: null };
    } catch (_err) {
      var firstBrace = candidate.indexOf("{");
      var lastBrace = candidate.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        try {
          return { ok: true, data: JSON.parse(candidate.slice(firstBrace, lastBrace + 1)), error: null };
        } catch (_err2) {
          // fall through
        }
      }
      return { ok: false, data: null, error: "JSON 형식을 해석할 수 없어요. 중괄호·쉼표·따옴표를 확인해 주세요." };
    }
  }

  function makeReport(stationId, issues, summaryMeta) {
    var errorCount = 0;
    var warnCount = 0;
    for (var i = 0; i < issues.length; i++) {
      if (issues[i].severity === "error") errorCount++;
      else warnCount++;
    }
    var ok = errorCount === 0;
    return {
      stationId: stationId,
      ok: ok,
      status: errorCount > 0 ? "FAIL" : (warnCount > 0 ? "WARN" : "PASS"),
      errorCount: errorCount,
      warnCount: warnCount,
      issues: issues,
      meta: summaryMeta || {},
      timestamp: new Date().toISOString()
    };
  }

  function verifyDesignJson(rawOrObj, project) {
    var parsed = extractJsonObject(rawOrObj);
    if (!parsed.ok) {
      return makeReport("design", [{ severity: "error", code: "PARSE_ERROR", message: parsed.error }]);
    }
    var d = parsed.data || {};
    var issues = [];
    var required = ["projectName", "genre", "dimension", "coreLoop"];
    required.forEach(function (key) {
      if (!d[key] || typeof d[key] !== "string" || !d[key].trim()) {
        issues.push({ severity: "error", code: "MISSING_FIELD", message: "필수 항목 '" + key + "'가 누락되었거나 비어 있습니다." });
      }
    });
    if (!Array.isArray(d.entities) || d.entities.length === 0) {
      issues.push({ severity: "warn", code: "EMPTY_ENTITIES", message: "핵심 엔티티 목록(entities)이 비어 있습니다." });
    }
    if (!Array.isArray(d.nonGoals) || d.nonGoals.length === 0) {
      issues.push({ severity: "warn", code: "EMPTY_NON_GOALS", message: "금지 사항(nonGoals)이 비어 있으면 스코프 폭주를 막기 어렵습니다." });
    }
    var dim = String(d.dimension || (project && project.meta && project.meta.dimension) || "").toLowerCase();
    var eng = String(d.engine || (project && project.meta && project.meta.engine) || "").toLowerCase();
    if (dim === "3d" && (eng === "canvas2d" || eng === "canvas")) {
      issues.push({ severity: "error", code: "DIM_ENGINE_CONFLICT", message: "모순: dimension='3d'인데 engine='canvas2d'로 지정되었습니다." });
    }
    return makeReport("design", issues, { dimension: dim, engine: eng });
  }

  function verifyLogicJson(rawOrObj) {
    var parsed = extractJsonObject(rawOrObj);
    if (!parsed.ok) {
      return makeReport("logic", [{ severity: "error", code: "PARSE_ERROR", message: parsed.error }]);
    }
    var l = parsed.data || {};
    var issues = [];
    var states = Array.isArray(l.states) ? l.states.filter(function (s) { return typeof s === "string" && s.trim(); }) : [];
    var stateSet = {};
    states.forEach(function (s) { stateSet[s] = true; });
    if (states.length === 0) {
      issues.push({ severity: "error", code: "NO_STATES", message: "FSM 상태 목록(states)이 비어 있습니다." });
    }

    var initial = typeof l.initialState === "string" && l.initialState.trim() ? l.initialState.trim() : (states[0] || "");
    if (states.length > 0 && !stateSet[initial]) {
      issues.push({ severity: "error", code: "BAD_INITIAL", message: "초기 상태 '" + initial + "'가 states 목록에 없습니다." });
    }

    var adj = {};
    states.forEach(function (s) { adj[s] = []; });
    var transitions = Array.isArray(l.transitions) ? l.transitions : [];
    transitions.forEach(function (t, idx) {
      if (!t || typeof t !== "object") return;
      if (!stateSet[t.from]) {
        issues.push({ severity: "error", code: "UNDEFINED_FROM", message: "전이 #" + (idx + 1) + ": 정의되지 않은 출발 상태 '" + t.from + "'." });
      }
      if (!stateSet[t.to]) {
        issues.push({ severity: "error", code: "UNDEFINED_TO", message: "전이 #" + (idx + 1) + ": 정의되지 않은 도착 상태 '" + t.to + "'." });
      }
      if (stateSet[t.from] && stateSet[t.to]) {
        adj[t.from].push(t.to);
      }
    });

    // BFS reachability check for orphan states
    var orphanStates = [];
    if (states.length > 0 && stateSet[initial]) {
      var visited = {};
      var queue = [initial];
      visited[initial] = true;
      while (queue.length > 0) {
        var cur = queue.shift();
        var nexts = adj[cur] || [];
        for (var ni = 0; ni < nexts.length; ni++) {
          if (!visited[nexts[ni]]) {
            visited[nexts[ni]] = true;
            queue.push(nexts[ni]);
          }
        }
      }
      states.forEach(function (s) {
        if (!visited[s]) {
          orphanStates.push(s);
          issues.push({ severity: "error", code: "ORPHAN_STATE", message: "도달 불가 상태(Orphan State) 검출: '" + s + "'." });
        }
      });
    }

    // Formula numeric sanity check
    var formulas = Array.isArray(l.formulas) ? l.formulas : [];
    formulas.forEach(function (f, idx) {
      if (!f || typeof f !== "object") return;
      ["min", "max", "value", "base"].forEach(function (numKey) {
        if (f[numKey] === undefined) return;
        var v = Number(f[numKey]);
        if (!Number.isFinite(v)) {
          issues.push({ severity: "error", code: "NAN_FORMULA", message: "수식 '" + (f.name || idx + 1) + "'의 " + numKey + " 값이 NaN/Infinity 입니다." });
        } else if (v < 0) {
          issues.push({ severity: "error", code: "NEGATIVE_FORMULA", message: "수식 '" + (f.name || idx + 1) + "'의 " + numKey + " 값이 음수(" + v + ")입니다." });
        }
      });
    });

    // Probability sum check
    var dropTable = Array.isArray(l.dropTable) ? l.dropTable : [];
    var probSum = null;
    if (dropTable.length > 0) {
      probSum = 0;
      var hasInvalidProb = false;
      dropTable.forEach(function (row, idx) {
        var p = Number(row && (row.probability !== undefined ? row.probability : row.prob));
        if (!Number.isFinite(p) || p < 0) {
          hasInvalidProb = true;
          issues.push({ severity: "error", code: "INVALID_PROB", message: "확률 항목 #" + (idx + 1) + "이 음수이거나 NaN 입니다." });
        } else {
          probSum += p;
        }
      });
      if (!hasInvalidProb) {
        var isPercentScale = probSum > 1.5;
        var target = isPercentScale ? 100 : 1;
        var tol = isPercentScale ? 0.5 : 0.01;
        if (Math.abs(probSum - target) > tol) {
          issues.push({
            severity: "error",
            code: "PROB_SUM_ERROR",
            message: "확률 합계 오차: 현재 " + probSum.toFixed(4) + " (기대값 " + target + " ± " + tol + ")."
          });
        }
      }
    }

    if (l.usesDomOrRenderer === true || l.pureLogicOnly === false) {
      issues.push({ severity: "error", code: "IMPURE_LOGIC", message: "순수 로직 분리 위반: DOM/렌더러 의존성이 허용되지 않습니다." });
    }

    return makeReport("logic", issues, { orphanStates: orphanStates, probSum: probSum });
  }

  function verifyWorldJson(rawOrObj, project) {
    var parsed = extractJsonObject(rawOrObj);
    if (!parsed.ok) {
      return makeReport("world", [{ severity: "error", code: "PARSE_ERROR", message: parsed.error }]);
    }
    var w = parsed.data || {};
    var issues = [];
    var zones = Array.isArray(w.zones) ? w.zones : [];
    var zoneMap = {};
    zones.forEach(function (z) {
      if (z && typeof z.id === "string" && z.id.trim()) zoneMap[z.id.trim()] = z;
    });
    var zoneIds = Object.keys(zoneMap);
    if (zoneIds.length === 0) {
      issues.push({ severity: "error", code: "NO_ZONES", message: "존 목록(zones)이 비어 있습니다." });
    }

    var startZone = typeof w.startZone === "string" && w.startZone.trim() ? w.startZone.trim() : (zoneIds[0] || "");
    if (zoneIds.length > 0 && !zoneMap[startZone]) {
      issues.push({ severity: "error", code: "BAD_START_ZONE", message: "시작 존 '" + startZone + "'가 zones에 없습니다." });
    }

    var regArr = (project && project.stations && project.stations.assets && Array.isArray(project.stations.assets.registry))
      ? project.stations.assets.registry
      : [];
    var regMap = {};
    regArr.forEach(function (r) { regMap[r.id] = r; });

    var isolatedZones = [];
    var unregisteredAssets = [];

    zones.forEach(function (z) {
      if (!z || !z.id) return;
      var exits = Array.isArray(z.exits) ? z.exits : [];
      exits.forEach(function (ex) {
        if (!zoneMap[ex]) {
          issues.push({ severity: "error", code: "BROKEN_EXIT", message: "존 '" + z.id + "'의 출구 '" + ex + "'가 정의되지 않았습니다." });
        }
      });
      var spawns = Array.isArray(z.spawns) ? z.spawns : [];
      spawns.forEach(function (sp) {
        var aid = sp && sp.assetId ? String(sp.assetId).trim() : "";
        if (!aid) return;
        if (!regMap[aid]) {
          unregisteredAssets.push(aid);
          issues.push({ severity: "error", code: "UNREGISTERED_ASSET", message: "존 '" + z.id + "' 스폰이 2단계 미등록 에셋 ID '" + aid + "'를 참조합니다." });
        }
      });
    });

    if (zoneIds.length > 0 && zoneMap[startZone]) {
      var visited = {};
      var queue = [startZone];
      visited[startZone] = true;
      while (queue.length > 0) {
        var cur = queue.shift();
        var exits = Array.isArray(zoneMap[cur].exits) ? zoneMap[cur].exits : [];
        for (var i = 0; i < exits.length; i++) {
          var nx = exits[i];
          if (zoneMap[nx] && !visited[nx]) {
            visited[nx] = true;
            queue.push(nx);
          }
        }
      }
      zoneIds.forEach(function (zid) {
        if (!visited[zid]) {
          isolatedZones.push(zid);
          issues.push({ severity: "error", code: "ISOLATED_ZONE", message: "고립된 존(진입 불가) 검출: '" + zid + "'." });
        }
      });
    }

    // Dialogue transition key check
    var dialogues = w.dialogues && typeof w.dialogues === "object" ? w.dialogues : {};
    var dlgKeys = Object.keys(dialogues);
    var missingDialogueKeys = [];
    dlgKeys.forEach(function (k) {
      var node = dialogues[k];
      if (!node || typeof node !== "object") return;
      var targets = [];
      if (typeof node.next === "string" && node.next.trim()) targets.push(node.next.trim());
      if (Array.isArray(node.choices)) {
        node.choices.forEach(function (ch) {
          if (ch && typeof ch.next === "string" && ch.next.trim()) targets.push(ch.next.trim());
        });
      }
      targets.forEach(function (t) {
        if (t !== "end" && !dialogues[t]) {
          missingDialogueKeys.push(t);
          issues.push({ severity: "error", code: "MISSING_DIALOGUE_KEY", message: "대사 '" + k + "'의 전이 키 '" + t + "'가 정의되지 않았습니다." });
        }
      });
    });

    return makeReport("world", issues, {
      isolatedZones: isolatedZones,
      unregisteredAssets: unregisteredAssets,
      missingDialogueKeys: missingDialogueKeys
    });
  }

  function verifyCrossStageIntegrity(project) {
    var p = project || {};
    var st = p.stations || {};
    var issues = [];

    var regArr = (st.assets && Array.isArray(st.assets.registry)) ? st.assets.registry : [];
    var regMap = {};
    var allAnimKeys = {};
    regArr.forEach(function (r) {
      regMap[r.id] = r;
      (r.animKeys || []).forEach(function (ak) { allAnimKeys[ak] = true; });
    });

    // Check 1: Stage 4 AI result world JSON vs Stage 2 registry
    if (st.world && st.world.aiResultText && st.world.aiResultText.trim()) {
      var wr = verifyWorldJson(st.world.aiResultText, p);
      wr.issues.forEach(function (it) {
        issues.push({ severity: it.severity, code: "WORLD_" + it.code, message: "[4단계↔2단계] " + it.message });
      });
    }

    // Check 2: Stage 3 FSM states vs Stage 2 animation keys
    var fsmStates = (st.logic && Array.isArray(st.logic.fsmStates)) ? st.logic.fsmStates : [];
    var missingAnimKeys = [];
    if (Object.keys(allAnimKeys).length > 0) {
      fsmStates.forEach(function (s) {
        if (!allAnimKeys[s] && s !== "dead") {
          missingAnimKeys.push(s);
          issues.push({
            severity: "warn",
            code: "MISSING_ANIM_KEY",
            message: "[3단계↔2단계] FSM 상태 '" + s + "'에 대응하는 애니메이션 키가 에셋 레지스트리에 없습니다."
          });
        }
      });
    }

    // Check 3: Stage 3 AI logic JSON health
    if (st.logic && st.logic.aiResultText && st.logic.aiResultText.trim()) {
      var lr = verifyLogicJson(st.logic.aiResultText);
      lr.issues.forEach(function (it) {
        issues.push({ severity: it.severity, code: "LOGIC_" + it.code, message: "[3단계] " + it.message });
      });
    }

    // Check 4: Stage 1 AI design JSON health
    if (st.design && st.design.aiResultText && st.design.aiResultText.trim()) {
      var dr = verifyDesignJson(st.design.aiResultText, p);
      dr.issues.forEach(function (it) {
        issues.push({ severity: it.severity, code: "DESIGN_" + it.code, message: "[1단계] " + it.message });
      });
    }

    // Check 5: Frame budget
    var qa = st.qa || {};
    var budget = Number(qa.frameBudgetMs) || 16.7;
    var hitch = Number(qa.maxHitchMs) || 0;
    if (hitch > budget) {
      issues.push({
        severity: "warn",
        code: "FRAME_HITCH",
        message: "[성능] 최대 프레임 지연(" + hitch + "ms)이 목표 예산(" + budget + "ms)을 초과했습니다."
      });
    }

    // Check 6: Visual checklist
    var checks = Array.isArray(qa.visualChecklist) ? qa.visualChecklist : [];
    var uncheckedCount = checks.filter(function (c) { return !c.checked; }).length;
    if (uncheckedCount > 0) {
      issues.push({
        severity: "warn",
        code: "UNCHECKED_QA",
        message: "[육안 검수] 미완료 체크 항목이 " + uncheckedCount + "건 남아 있습니다."
      });
    }

    return makeReport("qa", issues, { missingAnimKeys: missingAnimKeys, uncheckedCount: uncheckedCount });
  }

  function buildEngineDirectoryManifest(engineId) {
    if (engineId === "godot4") {
      return [
        "project.godot",
        "data/project-bundle.json",
        "assets/sprites/",
        "assets/models/",
        "scripts/core/",
        "scenes/world/",
        "scenes/ui/"
      ];
    }
    if (engineId === "canvas2d") {
      return [
        "index.html",
        "data/project-bundle.json",
        "assets/sprites/",
        "src/core/",
        "src/render/",
        "src/world/"
      ];
    }
    return [
      "index.html",
      "data/project-bundle.json",
      "assets/sprites/",
      "assets/models/",
      "src/core/",
      "src/scene/",
      "src/ui/"
    ];
  }

  function buildReleaseBundle(project) {
    var p = project || {};
    var statusMap = p.stationStatus || {};
    var ids = manifest && Array.isArray(manifest.STATION_IDS)
      ? manifest.STATION_IDS
      : ["design", "assets", "logic", "world", "qa", "release"];

    var includedStations = [];
    var unverifiedStations = [];
    var stationsPayload = {};

    ids.forEach(function (id) {
      var st = statusMap[id] || "DRAFT";
      if (st === "VERIFIED" || st === "LOCKED") {
        includedStations.push(id);
        if (p.stations && p.stations[id]) {
          stationsPayload[id] = p.stations[id];
        }
      } else if (id !== "release") {
        unverifiedStations.push(id);
      }
    });

    var engineId = (p.meta && p.meta.engine) || "threejs";
    return {
      bundleVersion: (p.stations && p.stations.release && p.stations.release.targetVersion) || "0.1.0",
      schemaVersion: p.schemaVersion || "1.0",
      exportedAt: new Date().toISOString(),
      meta: p.meta || {},
      includedStations: includedStations,
      unverifiedStations: unverifiedStations,
      hasWarnings: unverifiedStations.length > 0,
      directoryManifest: buildEngineDirectoryManifest(engineId),
      stations: stationsPayload
    };
  }

  var STOP_WORDS = {
    "금지": true, "제외": true, "사용": true, "구현": true, "않음": true, "불가": true,
    "없는": true, "하지": true, "마라": true, "외부": true, "전용": true, "기능": true,
    "no": true, "not": true, "for": true, "the": true, "and": true, "use": true
  };

  function extractNonGoalKeywords(nonGoals) {
    var list = Array.isArray(nonGoals) ? nonGoals : [];
    var out = [];
    var seen = {};
    list.forEach(function (entry) {
      var raw = String(entry || "").trim();
      if (!raw) return;
      var stripped = raw
        .replace(/(?:사용\s*금지|구현\s*제외|연동\s*제외|의존\s*금지|금지|제외|불가)\s*$/g, "")
        .trim();
      var candidates = [];
      if (stripped.length >= 2) candidates.push(stripped);
      // Split meaningful tokens so "멀티플레이 서버 구현 제외" catches "멀티플레이" or "멀티플레이 서버"
      stripped.split(/[\s,·/()]+/).forEach(function (tok) {
        var t = tok.trim();
        if (t.length >= 2 && !STOP_WORDS[t.toLowerCase()]) {
          candidates.push(t);
        }
      });
      candidates.forEach(function (c) {
        var k = c.toLowerCase();
        if (!seen[k]) {
          seen[k] = true;
          out.push({ keyword: c, sourceRule: raw });
        }
      });
    });
    return out;
  }

  function scanTextForKeywords(text, keywords, pathLabel, out) {
    var src = String(text || "");
    if (!src) return;
    var lower = src.toLowerCase();
    for (var i = 0; i < keywords.length; i++) {
      var kw = keywords[i];
      var idx = lower.indexOf(kw.keyword.toLowerCase());
      if (idx !== -1) {
        var start = Math.max(0, idx - 12);
        var end = Math.min(src.length, idx + kw.keyword.length + 18);
        out.push({
          keyword: kw.keyword,
          sourceRule: kw.sourceRule,
          path: pathLabel,
          snippet: src.slice(start, end).replace(/\s+/g, " ").trim()
        });
      }
    }
  }

  function walkAndScan(node, keywords, pathLabel, out) {
    if (node === null || node === undefined) return;
    if (typeof node === "string") {
      scanTextForKeywords(node, keywords, pathLabel, out);
      return;
    }
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) {
        walkAndScan(node[i], keywords, pathLabel + "[" + i + "]", out);
      }
      return;
    }
    if (typeof node === "object") {
      var keys = Object.keys(node);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (key === "nonGoals" || key === "forbidden") continue;
        walkAndScan(node[key], keywords, pathLabel + "." + key, out);
      }
    }
  }

  function scanNonGoalConflicts(inputTextOrObj, nonGoals) {
    var keywords = extractNonGoalKeywords(nonGoals);
    if (keywords.length === 0) {
      return { ok: true, conflicts: [] };
    }
    var conflicts = [];
    if (typeof inputTextOrObj === "string") {
      var parsed = extractJsonObject(inputTextOrObj);
      if (parsed.ok) {
        walkAndScan(parsed.data, keywords, "$", conflicts);
      } else {
        scanTextForKeywords(inputTextOrObj, keywords, "text", conflicts);
      }
    } else if (typeof inputTextOrObj === "object") {
      walkAndScan(inputTextOrObj, keywords, "$", conflicts);
    }

    // Deduplicate identical (keyword, path) pairs
    var uniq = [];
    var seenPair = {};
    conflicts.forEach(function (c) {
      var key = c.keyword.toLowerCase() + "@" + c.path;
      if (!seenPair[key]) {
        seenPair[key] = true;
        uniq.push(c);
      }
    });
    return { ok: uniq.length === 0, conflicts: uniq };
  }

  function recordEvidence(project, stationId, item) {
    if (!project || typeof project !== "object") return null;
    project.evidence = project.evidence || {};
    var arr = Array.isArray(project.evidence[stationId]) ? project.evidence[stationId] : [];
    var entry = {
      id: "ev_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      type: (item && item.type) || "auto_verify",
      summary: (item && item.summary) || "기계 검수 통과",
      result: String((item && item.result) || "PASS").toUpperCase(),
      timestamp: (item && item.timestamp) || new Date().toISOString(),
      overrideReason: (item && item.overrideReason) ? String(item.overrideReason).trim() : ""
    };
    if (item && typeof item.mode === "string" && item.mode.trim()) {
      entry.mode = item.mode.trim();
    }
    if (item && item.filename) {
      entry.filename = String(item.filename);
    }
    if (item && item.measured && typeof item.measured === "object") {
      entry.measured = item.measured;
    }
    arr.push(entry);
    if (arr.length > 30) arr = arr.slice(-30);
    project.evidence[stationId] = arr;
    return entry;
  }

  function evaluateVerificationGate(project, stationId, opts) {
    var options = opts || {};
    var overrideReason = typeof options.overrideReason === "string" ? options.overrideReason.trim() : "";
    var p = project || {};
    var st = p.stations || {};
    var nonGoals = (st.design && Array.isArray(st.design.nonGoals)) ? st.design.nonGoals : [];

    var specParts = [];
    var aiText = "";
    if (stationId === "design" && st.design) {
      specParts.push(st.design.coreLoop || "", (st.design.entities || []).join(" "));
      aiText = st.design.aiResultText || "";
    } else if (stationId === "logic" && st.logic) {
      specParts.push(
        st.logic.formulas || "",
        st.logic.pureLogicRule || "",
        (st.logic.fsmStates || []).join(" "),
        (st.logic.fsmTransitions || []).join(" ")
      );
      aiText = st.logic.aiResultText || "";
    } else if (stationId === "world" && st.world) {
      specParts.push(
        st.world.spawnSummary || "",
        st.world.dialogueSummary || "",
        (st.world.zones || []).join(" "),
        (st.world.connections || []).join(" ")
      );
      aiText = st.world.aiResultText || "";
    } else if (stationId === "qa" && st.qa) {
      specParts.push(st.qa.notes || "");
    }

    var conflicts = [];
    var specText = specParts.join("\n").trim();
    if (specText) {
      var specScan = scanNonGoalConflicts(specText, nonGoals);
      if (!specScan.ok) {
        specScan.conflicts.forEach(function (c) {
          conflicts.push({ keyword: c.keyword, sourceRule: c.sourceRule, path: stationId + ".spec", snippet: c.snippet });
        });
      }
    }
    if (aiText.trim()) {
      var aiScan = scanNonGoalConflicts(aiText, nonGoals);
      if (!aiScan.ok) {
        aiScan.conflicts.forEach(function (c) { conflicts.push(c); });
      }
    }
    var conflictScan = { ok: conflicts.length === 0, conflicts: conflicts };

    var evList = (p.evidence && Array.isArray(p.evidence[stationId])) ? p.evidence[stationId] : [];
    var passCount = evList.filter(function (e) { return e && (e.result === "PASS" || (e.result === "OVERRIDE" && e.overrideReason)); }).length;

    var reasons = [];
    if (!conflictScan.ok) {
      reasons.push("1단계 기각 결정(Non-Goals) 충돌 " + conflictScan.conflicts.length + "건이 검출되었습니다.");
    }
    if (passCount === 0) {
      reasons.push("연결된 기계 검수 통과 증거(evidence)가 0건입니다. 검증을 먼저 실행하거나 증거를 기록하세요.");
    }

    if (reasons.length === 0) {
      return { allowed: true, overridden: false, reasons: [], conflicts: [], passEvidenceCount: passCount };
    }
    if (overrideReason.length >= 2) {
      return {
        allowed: true,
        overridden: true,
        reasons: reasons,
        conflicts: conflictScan.conflicts,
        passEvidenceCount: passCount,
        overrideReason: overrideReason
      };
    }
    return {
      allowed: false,
      overridden: false,
      reasons: reasons,
      conflicts: conflictScan.conflicts,
      passEvidenceCount: passCount
    };
  }

  return {
    extractJsonObject: extractJsonObject,
    verifyDesignJson: verifyDesignJson,
    verifyLogicJson: verifyLogicJson,
    verifyWorldJson: verifyWorldJson,
    verifyCrossStageIntegrity: verifyCrossStageIntegrity,
    buildEngineDirectoryManifest: buildEngineDirectoryManifest,
    buildReleaseBundle: buildReleaseBundle,
    scanNonGoalConflicts: scanNonGoalConflicts,
    recordEvidence: recordEvidence,
    evaluateVerificationGate: evaluateVerificationGate
  };
});
