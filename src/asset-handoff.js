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
    root.CPT.assetHandoff = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function (parser) {
  "use strict";

  var WINDOWS_PATH_RE = /[A-Za-z]:\\(?:[^\\/:*?"<>|\r\n]+\\?)+/g;
  var UNIX_PATH_RE = /(?:^|[\s"'(\[])\/(?:Users|home|tmp|var|mnt|opt|etc)\/[^\s"')\]\r\n]+/g;

  var CHARACTER_ROLES = [
    { id: "fixed", label: "고정 외형 (적군·NPC)" },
    { id: "customizable", label: "장비·복장 교체형 (플레이어블)" }
  ];

  var BANNER_2D_CUSTOMIZABLE = {
    kind: "warn",
    text: "장비·복장 교체형 캐릭터는 무기·방어구를 시트에 함께 그리면 조합 수가 폭발합니다. 기본 몸체(장비 제외) 시트 + 프레임별 앵커(anchors.json) 오버레이 방식으로 자동 전환했습니다."
  };

  var BANNER_3D_CUSTOMIZABLE = {
    kind: "ok",
    text: "장비·복장 교체형 캐릭터에 가장 유리한 구조입니다. 기본 몸체 + 슬롯별 본/소켓 부착 지시문을 자동 포함했습니다."
  };

  var BANNER_EQUIP_CUSTOMIZABLE = {
    kind: "ok",
    text: "교체형 장비 파츠 모드입니다. 실시간 장착 시 어긋남을 막기 위해 결합 원점 및 소켓 원점 (0, 0, 0) 정렬 규칙을 자동 포함했습니다."
  };

  var MODES = [
    { id: "sprite_2d", label: "2D 동작 시트", title: "2D 동작 스프라이트 시트 → 엔진 연동" },
    { id: "multidir_2d", label: "2D 다방향 시트", title: "2D 다방향 시트 → 이동 방향 연동" },
    { id: "char_3d", label: "3D 캐릭터 에셋화", title: "3D 캐릭터 에셋화 → 엔진 연동" },
    { id: "equip_universal", label: "장비·파츠 (2D/3D)", title: "장비·파츠(2D / 3D 공용) → 슬롯 장착 연동" }
  ];

  var ENGINES_2D_SPRITE = [
    { id: "threejs", label: "Three.js (2.5D 빌보드/스프라이트)" },
    { id: "godot4", label: "Godot 4" },
    { id: "phaser", label: "Phaser" },
    { id: "canvas", label: "HTML5 Canvas" }
  ];

  var ACTIONS_2D = [
    { id: "idle", label: "대기(Idle)" },
    { id: "walk", label: "걷기(Walk)" },
    { id: "run", label: "뛰기(Run)" },
    { id: "action", label: "공격·채집(Action)" },
    { id: "hit", label: "피격(Hit)" }
  ];

  var FRAMES_2D = [4, 6, 8];

  var DIR_SETS_2D = [
    { id: "dir2", label: "좌·우 2방향", directions: "왼쪽, 오른쪽 (2방향)", count: 2 },
    { id: "dir3", label: "정면·측면·후면 3방향", directions: "정면(앞), 측면(옆), 후면(뒤) (3방향)", count: 3 },
    { id: "dir4", label: "상·하·좌·우 4방향", directions: "상(뒤), 하(앞), 좌(왼쪽), 우(오른쪽) (4방향)", count: 4 }
  ];

  var ENGINES_2D_DIR = [
    { id: "threejs", label: "Three.js" },
    { id: "godot4", label: "Godot 4" },
    { id: "phaser", label: "Phaser" },
    { id: "canvas", label: "HTML5 Canvas" }
  ];

  var BUILD_MODES_3D = [
    { id: "code_mesh", label: "코딩 에이전트 단독 3D 조립 (로우폴리·복셀 코드 메시)" },
    { id: "glb_ready", label: "범용 3D 모델(.glb) 연동 준비" }
  ];

  var ENGINES_3D = [
    { id: "threejs", label: "Three.js" },
    { id: "godot4", label: "Godot 4" },
    { id: "unity", label: "Unity" }
  ];

  var STYLES_3D = [
    { id: "pixel_3d", label: "픽셀화 3D (깍두기/HD-2D)" },
    { id: "toon", label: "카툰·셀셰이딩" },
    { id: "pbr", label: "기본 PBR" }
  ];

  var MOTIONS_3D = [
    { id: "idle", label: "대기(Idle)" },
    { id: "walk", label: "걷기(Walk)" },
    { id: "run", label: "뛰기(Run)" },
    { id: "action", label: "공격·채집(Action)" }
  ];

  var EQUIP_METHODS = [
    { id: "2d_overlay", label: "2D 레이어 오버레이 (.png)" },
    { id: "3d_socket", label: "3D 소켓·본 부착 (코드 메시 / .glb)" }
  ];

  var EQUIP_SLOTS = [
    { id: "head", label: "머리(head)", socketHint: "Head / Neck 소켓" },
    { id: "rarm", label: "오른팔(rarm)", socketHint: "RightHand / RightForeArm 소켓" },
    { id: "larm", label: "왼팔(larm)", socketHint: "LeftHand / LeftForeArm 소켓" },
    { id: "core", label: "등·코어(core)", socketHint: "UpperChest / Back Torso 소켓" },
    { id: "legs", label: "다리(legs)", socketHint: "Hips / Leg 소켓" },
    { id: "shell", label: "외장(shell)", socketHint: "Chest / Outer Torso 소켓" }
  ];

  var ENGINES_EQUIP = [
    { id: "threejs", label: "Three.js" },
    { id: "godot4", label: "Godot 4" },
    { id: "unity", label: "Unity" },
    { id: "phaser", label: "Phaser" }
  ];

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

  function findById(list, id, fallback) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return fallback || list[0];
  }

  function normalizeMulti(rawList, catalog, fallbackIds) {
    var allowed = {};
    for (var i = 0; i < catalog.length; i++) {
      allowed[catalog[i].id] = true;
    }
    var selectedMap = {};
    if (Array.isArray(rawList)) {
      for (var j = 0; j < rawList.length; j++) {
        var id = rawList[j];
        if (allowed[id]) selectedMap[id] = true;
      }
    }
    var ordered = [];
    for (var k = 0; k < catalog.length; k++) {
      if (selectedMap[catalog[k].id]) ordered.push(catalog[k]);
    }
    if (ordered.length === 0) {
      for (var m = 0; m < fallbackIds.length; m++) {
        var item = findById(catalog, fallbackIds[m], null);
        if (item) ordered.push(item);
      }
    }
    return ordered;
  }

  function getDefaultHandoffOptions() {
    return {
      characterRole: "fixed",
      mode: "sprite_2d",
      engine2d: "threejs",
      actions2d: ["idle", "walk"],
      frames2d: 6,
      dirSet2d: "dir4",
      engineDir2d: "threejs",
      buildMode3d: "code_mesh",
      engine3d: "threejs",
      style3d: "pixel_3d",
      motions3d: ["idle", "walk"],
      equipMethod: "3d_socket",
      equipSlot: "rarm",
      engineEquip: "threejs"
    };
  }

  function deriveAssetContext(processorInfo, projectContext) {
    var p = processorInfo || {};
    var ctx = projectContext || {};

    var filename = sanitizeText(p.filename || "") || "asset_square_1024.png";
    var outW = Number(p.outputWidth) || 0;
    var outH = Number(p.outputHeight) || 0;
    var spriteSize = Number(p.spriteSize) || 128;

    var sizeLabel;
    if (outW > 0 && outH > 0) {
      sizeLabel = outW + "×" + outH + "px";
    } else if (p.preset === "sprite_2d") {
      sizeLabel = spriteSize + "×" + spriteSize + "px 예정";
    } else if (p.preset === "original") {
      sizeLabel = "원본 비율 유지";
    } else {
      sizeLabel = "1024×1024px 예정";
    }

    var pxH = Number(p.pixelHeight) || 64;
    var pixelStatusText;
    if (p.pixelateEnabled && p.savePixelated) {
      pixelStatusText = "픽셀화 저장 (" + pxH + "px)";
    } else if (p.pixelateEnabled) {
      pixelStatusText = "픽셀화 미리보기만 (" + pxH + "px, 원본 누끼 저장)";
    } else {
      pixelStatusText = "픽셀화 꺼짐 (선명한 투명 PNG)";
    }

    var viewTag = sanitizeText(ctx.viewpoint || "");
    var slotCount = sanitizeText(ctx.slotCount || "");
    var equipmentNote = sanitizeText(ctx.equipmentNote || "");
    var projectBits = [];
    if (viewTag) projectBits.push("시점: " + viewTag);
    if (slotCount) projectBits.push("신체 슬롯: " + slotCount);
    if (equipmentNote) projectBits.push("장비 메모: " + equipmentNote);

    var isSheet = Boolean(p.likelySheet && Number(p.detectedCols) > 1);
    var detCols = isSheet ? Math.max(1, Math.round(Number(p.detectedCols) || 1)) : 1;
    var detRows = isSheet ? Math.max(1, Math.round(Number(p.detectedRows) || 1)) : 1;
    var transparentLabel = p.hasSource
      ? (p.isTransparent === false ? "불투명 배경(누끼 전)" : "투명 배경(RGBA)")
      : "투명 배경(가공 예정)";
    var gridLabel = isSheet
      ? detCols + "열 × " + detRows + "행 시트"
      : "단일 기준본 (1×1)";
    var coordSpaceLabel = isSheet
      ? "cell (단일 셀 기준) / sheet 명시 필수"
      : "sheet (전체 이미지 기준)";

    return {
      filename: filename,
      sizeLabel: sizeLabel,
      pixelStatusText: pixelStatusText,
      transparentLabel: transparentLabel,
      gridLabel: gridLabel,
      coordSpaceLabel: coordSpaceLabel,
      isSheet: isSheet,
      viewpoint: viewTag,
      slotCount: slotCount,
      equipmentNote: equipmentNote,
      projectBits: projectBits
    };
  }

  function buildIntentLockLines(opts, assetCtx, dimLabel, extraLines) {
    var isCustom = opts.characterRole === "customizable";
    var roleText = isCustom
      ? "장비·복장 교체형 (플레이어블)"
      : "고정 외형 (적군·NPC)";
    var lines = [
      "[의도 잠금 헤더 · Intent-Lock]",
      "- 기준 파일: " + assetCtx.filename,
      "- 출력 규격: " + assetCtx.sizeLabel,
      "- 투명 배경: " + assetCtx.transparentLabel,
      "- 격자·좌표계(coordSpace): " + assetCtx.gridLabel + " · " + assetCtx.coordSpaceLabel,
      "- 픽셀화 상태: " + assetCtx.pixelStatusText,
      "- 차원: " + dimLabel,
      "- 캐릭터 유형: " + roleText
    ];
    if (Array.isArray(extraLines)) {
      for (var i = 0; i < extraLines.length; i++) {
        lines.push(extraLines[i]);
      }
    }
    if (assetCtx.projectBits.length > 0) {
      lines.push("- 프로젝트 정보: " + assetCtx.projectBits.join(" · "));
    }
    lines.push("- 금지 사항: 외부 유료·설치형 전용 툴 언급 금지 · 미첨부 조건 임의 추측 금지");
    return lines;
  }

  var ECHO_GATE_LINES = [
    "[실행 전 복창 게이트 · Echo-Before-Execute]",
    "작업이나 코드를 생성하기 전에 이해한 5대 전제(기준 파일 · 해상도/투명 여부 · 격자/좌표계 · 캐릭터 유형 · 제작 차원)를 5줄로 먼저 복창해 줘. 위 의도 잠금 헤더와 하나라도 다르면 실행하지 말고 먼저 확인을 요청해 줘."
  ];

  function buildContextBadges(assetCtx) {
    var badges = [
      "파일: " + assetCtx.filename,
      "규격: " + assetCtx.sizeLabel,
      assetCtx.pixelStatusText
    ];
    for (var i = 0; i < assetCtx.projectBits.length; i++) {
      badges.push(assetCtx.projectBits[i]);
    }
    return badges;
  }

  function buildSprite2dPrompt(opts, assetCtx) {
    var isCustom = opts.characterRole === "customizable";
    var engine = findById(ENGINES_2D_SPRITE, opts.engine2d);
    var actions = normalizeMulti(opts.actions2d, ACTIONS_2D, ["idle", "walk"]);
    var frames = FRAMES_2D.indexOf(Number(opts.frames2d)) !== -1 ? Number(opts.frames2d) : 6;
    var actionLabels = actions.map(function (a) { return a.label; }).join(", ");

    var engineGuide;
    if (engine.id === "godot4") {
      engineGuide = "Godot 4의 `AnimatedSprite2D` + `SpriteFrames`에 `sprite.json`을 연결하고 선택 동작(" + actionLabels + ") 상태 머신을 구성해 줘.";
    } else if (engine.id === "phaser") {
      engineGuide = "Phaser의 `this.load.spritesheet` / `anims.create`에 `sprite.json`을 연결하고 선택 동작(" + actionLabels + ") 상태 머신을 구성해 줘.";
    } else if (engine.id === "canvas") {
      engineGuide = "HTML5 Canvas 렌더 루프에서 `sprite.json`의 프레임 좌표·피벗(Bottom-Center)을 읽어 선택 동작(" + actionLabels + ") 상태 머신을 구성해 줘.";
    } else {
      engineGuide = "Three.js의 2.5D 빌보드/스프라이트(`Sprite` + `TextureLoader` + `NearestFilter`)에 `sprite.json`을 연결하고 선택 동작(" + actionLabels + ") 상태 머신을 구성해 줘.";
    }

    var lines = [
      "[단독 AI 에셋화: 2D 동작 스프라이트 시트 → 엔진 연동]",
      ""
    ].concat(
      buildIntentLockLines(opts, assetCtx, "2D", [
        "- 대상 엔진: " + engine.label,
        "- 필요 동작: " + actionLabels + " (" + actions.length + "종)",
        "- 동작별 프레임 수: " + frames + "프레임"
      ]),
      [""],
      ECHO_GATE_LINES
    );

    lines.push(
      "",
      "[1단계 · 대화형 이미지 AI용 — 균일 격자 스프라이트 시트 생성]",
      "방금 저장한 기준 그림(" + assetCtx.filename + ")을 첨부할게. 아래 규칙을 지켜 줘.",
      "1. 기준 그림의 얼굴, 신체 비율, 색감, 복장, 선 굵기, 좌우 장식을 100% 고정한 채 변형하지 마.",
      "2. 요청 동작(" + actionLabels + ")을 한 행(Row)에 한 동작씩, 총 " + actions.length + "행 × " + frames + "열의 균일 격자 스프라이트 시트로 만들어 줘.",
      "3. 모든 프레임의 머리 크기와 발바닥 기준선을 정확히 일치시키고, 그림자 없는 단색 배경 위에 배치해 줘.",
      "4. 각 동작은 첫 프레임을 끝에 중복 넣지 말고 마지막 프레임에서 첫 프레임으로 자연스럽게 루프되게 구성해 줘."
    );

    var s1Idx = 5;
    if (assetCtx.viewpoint) {
      lines.push((s1Idx++) + ". 프로젝트 시점(" + assetCtx.viewpoint + ")을 전 프레임에서 일관되게 유지해 줘.");
    }
    if (isCustom) {
      lines.push((s1Idx++) + ". 무기, 방패, 백팩, 착탈식 외투를 모두 제외한 깔끔한 기본 몸체(Base Body) 상태로만 시트를 생성해 줘.");
      lines.push((s1Idx++) + ". 머리·양손·등 부착 지점이 머리카락이나 망토에 과하게 가려지지 않도록 유지해 줘.");
      if (assetCtx.equipmentNote) {
        lines.push((s1Idx++) + ". 장비 메모(" + assetCtx.equipmentNote + ")에 적힌 착탈식 장비는 기본 몸체 시트에 그리지 말고 별도 장비 PNG로 분리해 줘.");
      }
    } else if (assetCtx.equipmentNote) {
      lines.push((s1Idx++) + ". 장비 메모(" + assetCtx.equipmentNote + ")의 형태와 파지·장착 위치를 전 프레임에서 유지해 줘.");
    }

    lines.push(
      "",
      "[2단계 · 코딩 에이전트용 — 자동 누끼 · 슬라이스 · 엔진 연동]",
      "1. 1단계 결과 시트를 스크립트로 받아 외곽 연결 영역 기준 자동 누끼(Flood-Fill) 처리해 줘.",
      "2. 행(" + actions.length + "개 동작) × 열(" + frames + "프레임) 균일 셀로 슬라이스하고 투명 여백을 정리해 줘.",
      "3. 모든 프레임을 발바닥 중앙(Bottom-Center) 피벗 기준으로 정렬하고, 프레임 좌표·크기·피벗·동작별 구간/루프를 담은 `sprite.json` 메타데이터를 생성해 줘.",
      "4. " + engineGuide
    );
    if (isCustom) {
      lines.push(
        "5. `sprite.json` 외에 프레임별 슬롯 앵커 좌표(`x, y`), 회전각(`rot`), 레이어 순서(`zOrder`)를 담은 `anchors.json`을 생성하고 별도 장비 PNG 실시간 오버레이 합성 로직을 연동해 줘.",
        "6. 현실적 범위 안내: 무기·방패·백팩·헤드기어 같은 부착형 슬롯은 필드 오버레이로 처리하고, 몸통·바지 전체 복장 교체까지 필요하다면 인벤토리/개조 UI 종이인형 분리 또는 3D 본 소켓 모드 전환을 함께 안내해 줘.",
        "7. 별도 작업 브랜치로 분리해 작업하고, 적용 전후 스크린샷 육안 검수(머리 크기·발바닥 접지·흔들림·앵커 오차 확인) 및 최대 프레임 멈춤(ms) 점검 결과를 보고해 줘."
      );
    } else {
      lines.push("5. 별도 작업 브랜치로 분리해 작업하고, 적용 전후 스크린샷 육안 검수(머리 크기·발바닥 접지·흔들림 확인) 및 최대 프레임 멈춤(ms) 점검 결과를 보고해 줘.");
    }

    return {
      mode: "sprite_2d",
      characterRole: isCustom ? "customizable" : "fixed",
      guardBanner: isCustom ? BANNER_2D_CUSTOMIZABLE : null,
      title: "2D 동작 스프라이트 시트 → 엔진 연동",
      summary: engine.label + " · " + actionLabels + " · 각 " + frames + "프레임" + (isCustom ? " · 기본 몸체+앵커" : "") + " (" + assetCtx.filename + ")",
      contextBadges: buildContextBadges(assetCtx),
      isHeadSlot: false,
      promptText: lines.map(sanitizeText).join("\n")
    };
  }

  function buildMultidir2dPrompt(opts, assetCtx) {
    var isCustom = opts.characterRole === "customizable";
    var dirSet = findById(DIR_SETS_2D, opts.dirSet2d);
    var engine = findById(ENGINES_2D_DIR, opts.engineDir2d);

    var engineGuide;
    if (engine.id === "godot4") {
      engineGuide = "Godot 4에서 이동 입력 벡터(`velocity` / `Input.get_vector`) 각도에 따라 방향별 스프라이트를 전환하는 로직을 연결해 줘.";
    } else if (engine.id === "phaser") {
      engineGuide = "Phaser에서 이동 입력 벡터(`vx`, `vy`)에 따라 방향별 텍스처·프레임을 전환하는 로직을 연결해 줘.";
    } else if (engine.id === "canvas") {
      engineGuide = "HTML5 Canvas 이동 루프에서 입력 방향 벡터(`dx`, `dy`)에 따라 방향별 스탠딩 이미지를 전환하는 로직을 연결해 줘.";
    } else {
      engineGuide = "Three.js의 2D/빌보드 캐릭터에서 이동 입력 벡터와 카메라 기준 각도에 따라 방향별 텍스처를 전환하는 로직을 연결해 줘.";
    }

    var lines = [
      "[단독 AI 에셋화: 2D 다방향 시트 → 이동 방향 연동]",
      ""
    ].concat(
      buildIntentLockLines(opts, assetCtx, "2D", [
        "- 방향 구성: " + dirSet.label + " — " + dirSet.directions,
        "- 대상 엔진: " + engine.label
      ]),
      [""],
      ECHO_GATE_LINES
    );

    lines.push(
      "",
      "[1단계 · 대화형 이미지 AI용 — 다방향 스탠딩 기준 시트 생성]",
      "방금 저장한 기준 그림(" + assetCtx.filename + ") 1장을 고정해서 " + dirSet.directions + " 스탠딩 시트를 한 줄 균일 칸으로 만들어 줘.",
      "1. 모든 방향에서 얼굴 특징, 머리 크기, 신체 비율, 전체 높이(정수리~발바닥), 색감, 의상 디테일을 100% 일치시켜 줘.",
      "2. 비대칭 장비나 좌우 다른 장식이 있을 때 단순 좌우 반전(통째 미러링)을 금지하고, 캐릭터 본인의 좌우 기준으로 손바닥·엄지·장비 위치가 뒤바뀌지 않게 그려 줘.",
      "3. 그림자 없는 단색 배경 위에 각 방향을 같은 간격과 같은 발바닥 선으로 배치해 줘."
    );

    var mdIdx = 4;
    if (isCustom) {
      lines.push((mdIdx++) + ". 무기, 방패, 백팩, 착탈식 외투를 모두 제외한 깔끔한 기본 몸체(Base Body) 상태로만 시트를 생성해 줘.");
      lines.push((mdIdx++) + ". 머리·양손·등 부착 지점이 머리카락이나 망토에 과하게 가려지지 않도록 유지해 줘.");
      if (assetCtx.equipmentNote) {
        lines.push((mdIdx++) + ". 장비 메모(" + assetCtx.equipmentNote + ")에 적힌 착탈식 장비는 기본 몸체 시트에 그리지 말고 별도 장비 PNG로 분리해 줘.");
      }
    } else if (assetCtx.equipmentNote) {
      lines.push((mdIdx++) + ". 장비 메모(" + assetCtx.equipmentNote + ")가 보이는 각도와 좌우 장착 위치가 모든 방향에서 일관되게 이어지도록 그려 줘.");
    }

    lines.push(
      "",
      "[2단계 · 코딩 에이전트용 — 방향 분할 및 이동 전환 연동]",
      "1. 1단계 결과 시트를 외곽 연결 영역 기준 자동 누끼(Flood-Fill) 처리한 뒤 " + dirSet.count + "개 방향으로 분할해 줘.",
      "2. 모든 방향 이미지를 발바닥 중앙(Bottom-Center) 피벗 기준으로 정렬해 방향 전환 시 캐릭터가 튀지 않게 맞춰 줘.",
      "3. " + engineGuide
    );
    if (isCustom) {
      lines.push(
        "4. `sprite.json` 외에 방향별·프레임별 슬롯 앵커 좌표(`x, y`), 회전각(`rot`), 레이어 순서(`zOrder`)를 담은 `anchors.json`을 생성하고 별도 장비 PNG 실시간 오버레이 합성 로직을 연동해 줘.",
        "5. 현실적 범위 안내: 무기·방패·백팩·헤드기어 같은 부착형 슬롯은 필드 오버레이로 처리하고, 몸통·바지 전체 복장 교체까지 필요하다면 인벤토리/개조 UI 종이인형 분리 또는 3D 본 소켓 모드 전환을 함께 안내해 줘.",
        "6. 별도 작업 브랜치로 분리해 작업하고, 방향 전환 및 장비 착용 전후 스크린샷 육안 검수 결과를 보고해 줘."
      );
    } else {
      lines.push("4. 별도 작업 브랜치로 분리해 작업하고, 방향 전환 전후 스크린샷 육안 검수(비대칭 장비·손 위치·발바닥 정렬 확인) 결과를 보고해 줘.");
    }

    return {
      mode: "multidir_2d",
      characterRole: isCustom ? "customizable" : "fixed",
      guardBanner: isCustom ? BANNER_2D_CUSTOMIZABLE : null,
      title: "2D 다방향 시트 → 이동 방향 연동",
      summary: dirSet.label + " · " + engine.label + (isCustom ? " · 기본 몸체+앵커" : "") + " (" + assetCtx.filename + ")",
      contextBadges: buildContextBadges(assetCtx),
      isHeadSlot: false,
      promptText: lines.map(sanitizeText).join("\n")
    };
  }

  function buildChar3dPrompt(opts, assetCtx) {
    var isCustom = opts.characterRole === "customizable";
    var buildMode = findById(BUILD_MODES_3D, opts.buildMode3d);
    var engine = findById(ENGINES_3D, opts.engine3d);
    var style = findById(STYLES_3D, opts.style3d);
    var motions = normalizeMulti(opts.motions3d, MOTIONS_3D, ["idle", "walk"]);
    var motionLabels = motions.map(function (m) { return m.label; }).join(", ");

    var pngHint = assetCtx.filename.indexOf("1024") !== -1
      ? assetCtx.filename
      : assetCtx.filename + " (1024×1024 정사각형 기준본 `asset_square_1024.png` 권장)";

    var step2BuildLine;
    if (buildMode.id === "glb_ready") {
      if (engine.id === "godot4") {
        step2BuildLine = "보유하거나 준비한 범용 `.glb` 모델을 Godot 4에 임포트하고 `AnimationPlayer`로 선택 모션(" + motionLabels + ") 상태 머신을 연결해 줘.";
      } else if (engine.id === "unity") {
        step2BuildLine = "보유하거나 준비한 범용 `.glb` 모델을 Unity에 임포트하고 `Animator` 컨트롤러로 선택 모션(" + motionLabels + ") 상태 머신을 연결해 줘.";
      } else {
        step2BuildLine = "보유하거나 준비한 범용 `.glb` 모델을 Three.js `GLTFLoader` + `AnimationMixer`로 로드하고 선택 모션(" + motionLabels + ") 상태 머신을 연결해 줘.";
      }
    } else {
      if (engine.id === "godot4") {
        step2BuildLine = "별도 외부 3D 툴 없이 Godot 4 코드(`MeshInstance3D`·계층 `Node3D`)만으로 정면·측면·후면 기준본의 비율·색감·파츠 구조를 해석해 로우폴리·복셀 코드 메시 캐릭터를 직접 조립하고, 선택 모션(" + motionLabels + ") 프로시저럴 관절 애니메이션 상태 머신을 구현해 줘.";
      } else if (engine.id === "unity") {
        step2BuildLine = "별도 외부 3D 툴 없이 Unity C# 스크립트(기본 프리미티브/커스텀 `Mesh` 계층 `Transform`)만으로 정면·측면·후면 기준본의 비율·색감·파츠 구조를 해석해 로우폴리·복셀 코드 메시 캐릭터를 직접 조립하고, 선택 모션(" + motionLabels + ") 프로시저럴 관절 애니메이션 상태 머신을 구현해 줘.";
      } else {
        step2BuildLine = "별도 외부 3D 툴 없이 Three.js 코드(`Group`·`BoxGeometry`/`BufferGeometry` 계층)만으로 정면·측면·후면 기준본의 비율·색감·파츠 구조를 해석해 로우폴리·복셀 코드 메시 캐릭터를 직접 조립하고, 선택 모션(" + motionLabels + ") 프로시저럴 관절 애니메이션 상태 머신을 구현해 줘.";
      }
    }

    var styleLine;
    if (style.id === "toon") {
      styleLine = "렌더링 스타일은 **카툰·셀셰이딩**(`" + (engine.id === "threejs" ? "MeshToonMaterial" : engine.id === "godot4" ? "StandardMaterial3D Toon Shading / Cel Shader" : "Toon/Stepped Ramp Shader") + "`)으로 맞추고 실루엣 외곽선·명암 단계를 선명하게 표현해 줘.";
    } else if (style.id === "pbr") {
      styleLine = "렌더링 스타일은 **기본 PBR**(`" + (engine.id === "threejs" ? "MeshStandardMaterial" : engine.id === "godot4" ? "StandardMaterial3D PBR" : "Standard/Lit PBR Material") + "`)로 맞추고 과도한 반사 없이 원화 재질 느낌을 유지해 줘.";
    } else {
      styleLine = "렌더링 스타일은 **픽셀화 3D (깍두기/HD-2D)**(`" + (engine.id === "threejs" ? "RenderPixelatedPass 또는 저해상도 RenderTarget + NearestFilter" : engine.id === "godot4" ? "SubViewport 저해상도/Pixel Shader + Nearest 필터" : "저해상도 RenderTexture + Point 필터") + "`)로 적용해 얼굴·눈·장비 실루엣 가독성을 확인해 줘.";
    }

    var slotSpecText = assetCtx.slotCount || "기본 6슬롯";
    var socketLine = engine.id === "godot4"
      ? "장비 슬롯 부착용 본/소켓 포인트(`head`, `rarm`, `larm`, `core`, `legs`, `shell`)를 `Node3D`/`BoneAttachment3D` 앵커로 정의해 줘."
      : engine.id === "unity"
        ? "장비 슬롯 부착용 본/소켓 포인트(`head`, `rarm`, `larm`, `core`, `legs`, `shell`)를 관절 `Transform` 소켓 노드로 정의해 줘."
        : "장비 슬롯 부착용 본/소켓 포인트(`head`, `rarm`, `larm`, `core`, `legs`, `shell`)를 각 관절 `Object3D`/`Group`의 자식 소켓 노드로 정의해 줘.";

    var lines = [
      "[단독 AI 에셋화: 3D 캐릭터 에셋화 → 엔진 연동]",
      ""
    ].concat(
      buildIntentLockLines(opts, assetCtx, "3D", [
        "- 3D 제작 방식: " + buildMode.label,
        "- 대상 엔진: " + engine.label,
        "- 렌더링 스타일: " + style.label,
        "- 필요 모션: " + motionLabels + " (" + motions.length + "종)"
      ]),
      [""],
      ECHO_GATE_LINES
    );

    lines.push(
      "",
      "[1단계 · 대화형 이미지 AI용 — 3D 입체 구조 참조용 측면·후면 기준본 정리]",
      "방금 저장한 1024×1024 투명 A-포즈 정면 기준본(" + pngHint + ")을 첨부할게.",
      "1. 정면 기준본과 머리 크기, 신체 비율, 전체 높이(정수리~발바닥 정렬), 색감, 의상 디테일이 100% 일치하는 **측면(Side)·후면(Back) 기준본**을 정리해 줘.",
      "2. 원근 왜곡 없는 직교 시점, 단색 무그림자 배경, 좌우 비대칭 파츠 일관성을 유지하고 기준에 없는 장식은 임의로 추가하지 마."
    );
    if (isCustom) {
      lines.push("3. 착탈식 장비(무기, 방패, 백팩, 외투)를 모두 제외한 **기본 몸체(Base Body) A-포즈 기준본** 상태를 유지해 줘.");
    }

    lines.push(
      "",
      "[2단계 · 코딩 에이전트용 — 단독 3D 구현 · 셰이더 · 소켓 · 검수]",
      "1. " + step2BuildLine,
      "2. " + styleLine,
      "3. " + socketLine + (assetCtx.slotCount || assetCtx.equipmentNote ? " (프로젝트 기준: " + [assetCtx.slotCount, assetCtx.equipmentNote].filter(Boolean).join(" / ") + ")" : "")
    );
    if (isCustom) {
      lines.push(
        "4. 슬롯 기준(" + slotSpecText + ": `head, rarm, larm, core, legs, shell`)별 런타임 **장착/탈착(`attach`/`detach`) 토글 API와 UI**를 구현해 실시간 교체가 가능하게 해 줘.",
        "5. 기존 `main`을 직접 건드리지 말고 별도 작업 브랜치로 분리해 구현해 줘.",
        "6. 실행 중 최대 프레임 멈춤(ms)을 측정하고, **장비 교체 전후 스크린샷 검수**(비율·접지·얼굴 시인성·소켓 위치·관통 여부 확인) 결과를 보고해 줘."
      );
    } else {
      lines.push(
        "4. 기존 `main`을 직접 건드리지 말고 별도 작업 브랜치로 분리해 구현해 줘.",
        "5. 실행 중 최대 프레임 멈춤(ms)을 측정하고, 적용 전후 스크린샷 비교 육안 검수(비율·접지·얼굴 시인성·소켓 위치 확인) 결과를 보고해 줘."
      );
    }

    return {
      mode: "char_3d",
      characterRole: isCustom ? "customizable" : "fixed",
      guardBanner: isCustom ? BANNER_3D_CUSTOMIZABLE : null,
      title: "3D 캐릭터 에셋화 → 엔진 연동",
      summary: (buildMode.id === "code_mesh" ? "단독 코드 메시" : "범용 .glb 연동") + " · " + engine.label + " · " + style.label + (isCustom ? " · 본/소켓 교체형" : ""),
      contextBadges: buildContextBadges(assetCtx),
      isHeadSlot: false,
      promptText: lines.map(sanitizeText).join("\n")
    };
  }

  function buildEquipUniversalPrompt(opts, assetCtx) {
    var isCustom = opts.characterRole === "customizable";
    var method = findById(EQUIP_METHODS, opts.equipMethod);
    var slot = findById(EQUIP_SLOTS, opts.equipSlot);
    var engine = findById(ENGINES_EQUIP, opts.engineEquip);
    var isHead = slot.id === "head";

    var bindLine;
    if (method.id === "2d_overlay") {
      bindLine = "단독 장비 PNG(" + assetCtx.filename + ")를 **2D 앵커·Draw Order JSON**으로 정의하고, " + engine.label + "에서 `" + slot.label + "` 슬롯 레이어와 캐릭터 피벗·앞뒤 그리기 순서에 바인딩해 줘.";
    } else if (engine.id === "phaser") {
      bindLine = "Phaser(2D/WebGL 기반) 환경이므로 `" + slot.label + "` 슬롯(" + slot.socketHint + ")은 2D 앵커·Draw Order 오버레이 또는 커스텀 3D 레이어 소켓으로 바인딩해 줘.";
    } else if (engine.id === "godot4") {
      bindLine = "`" + slot.label + "` 슬롯(" + slot.socketHint + ")에 코드 메시 또는 범용 `.glb` 장비를 Godot 4 본·소켓 노드(`BoneAttachment3D` / `Node3D`)로 부착해 줘.";
    } else if (engine.id === "unity") {
      bindLine = "`" + slot.label + "` 슬롯(" + slot.socketHint + ")에 코드 메시 또는 범용 `.glb` 장비를 Unity 관절 `Transform` 소켓 노드로 부착해 줘.";
    } else {
      bindLine = "`" + slot.label + "` 슬롯(" + slot.socketHint + ")에 코드 메시 또는 범용 `.glb` 장비를 Three.js `Object3D`/`Group` 본·소켓 노드에 부착해 줘.";
    }

    var lines = [
      "[단독 AI 에셋화: 장비·파츠(2D / 3D 공용) → 슬롯 장착 연동]",
      ""
    ].concat(
      buildIntentLockLines(opts, assetCtx, "2D·3D 공용", [
        "- 적용 방식: " + method.label,
        "- 장착 슬롯: " + slot.label,
        "- 대상 엔진: " + engine.label
      ]),
      [""],
      ECHO_GATE_LINES
    );

    lines.push(
      "",
      "[1단계 · 대화형 이미지 AI용 — 단독 장비 파츠 생성]",
      "캐릭터 본체, 팔, 손, 얼굴을 절대 그리지 말고 **단독 장비 파츠만** 그림자 없는 단색 배경 중앙에 생성해 줘. (화풍·색감은 " + assetCtx.filename + " 기준 유지)",
      "1. 실제 장착 결합면(손잡이, 스트랩, 마운트)이 명확히 보이도록 정면 또는 3/4 각도로 배치해 줘."
    );

    var eq1Idx = 2;
    if (isHead) {
      lines.push((eq1Idx++) + ". [Face-First · 얼굴 가림 금지 규칙 (머리 슬롯 필수)] 머리(head) 장비는 캐릭터의 눈과 얼굴 핵심 실루엣을 절대 가리지 않도록 개방형 구조 또는 이마/상단 배치로 생성해 줘.");
    }
    if (isCustom && method.id === "2d_overlay") {
      lines.push((eq1Idx++) + ". 결합 원점(손잡이·등판 마운트·이마 기준점) 위치를 가리지 않고 명확히 드러나게 그려 줘.");
    }

    if (assetCtx.equipmentNote) {
      lines.push((eq1Idx++) + ". 장비 메모(" + assetCtx.equipmentNote + ")에 적힌 특징과 비율을 정확히 반영해 줘.");
    }

    lines.push(
      "",
      "[2단계 · 코딩 에이전트용 — 슬롯 바인딩 · 착용 UI · 검수]",
      "1. " + bindLine,
      "2. 인게임 **착용/해제 UI 토글**을 연결해 런타임에 `" + slot.label + "` 장비가 즉시 장착·해제되도록 구현해 줘."
    );

    var eq2Idx = 3;
    if (isCustom) {
      if (method.id === "2d_overlay") {
        lines.push((eq2Idx++) + ". 결합 원점(손잡이·등판 마운트·이마 기준점) 명시 규칙을 적용해 `anchors.json`의 `x, y, rot, zOrder`와 정확히 맞물리게 정렬해 줘.");
      } else {
        lines.push((eq2Idx++) + ". 장비 모델의 피벗을 **소켓 원점 (0, 0, 0) 기준 정렬**해 런타임 `attach`/`detach` 시 오프셋 어긋남이나 회전 뒤틀림이 없게 맞춰 줘.");
      }
    }
    if (isHead) {
      lines.push((eq2Idx++) + ". [Face-First · 얼굴 가림 금지 규칙 (머리 슬롯 필수)] 장착 오프셋과 스케일을 제한해 캐릭터의 눈·얼굴 핵심 실루엣이 가려지지 않도록 유지하고, 필요 시 상단·측면으로 위치를 보정해 줘.");
      lines.push((eq2Idx++) + ". 별도 작업 브랜치로 분리해 작업하고, **착용 전후 인게임 스크린샷**을 비교해 결합면 밀착·공중 뜸·관통 여부와 **얼굴 가림 없음**을 반드시 육안 검수한 뒤 보고해 줘.");
    } else {
      lines.push((eq2Idx++) + ". 별도 작업 브랜치로 분리해 작업하고, **착용 전후 인게임 스크린샷**을 비교해 결합면 밀착·공중 뜸·관통 여부와 시인성을 육안 검수한 뒤 보고해 줘.");
    }

    return {
      mode: "equip_universal",
      characterRole: isCustom ? "customizable" : "fixed",
      guardBanner: isCustom ? BANNER_EQUIP_CUSTOMIZABLE : null,
      title: "장비·파츠(2D / 3D 공용) → 슬롯 장착 연동",
      summary: slot.label + " · " + method.label + " · " + engine.label + (isHead ? " · Face-First 적용" : "") + (isCustom ? " · 교체형 정렬" : ""),
      contextBadges: buildContextBadges(assetCtx),
      isHeadSlot: isHead,
      promptText: lines.map(sanitizeText).join("\n")
    };
  }

  function buildHandoffPrompt(options, processorInfo, projectContext) {
    var defaults = getDefaultHandoffOptions();
    var opts = Object.assign({}, defaults, options || {});
    opts.characterRole = opts.characterRole === "customizable" ? "customizable" : "fixed";
    var assetCtx = deriveAssetContext(processorInfo, projectContext);

    if (opts.mode === "multidir_2d") {
      return buildMultidir2dPrompt(opts, assetCtx);
    }
    if (opts.mode === "char_3d") {
      return buildChar3dPrompt(opts, assetCtx);
    }
    if (opts.mode === "equip_universal") {
      return buildEquipUniversalPrompt(opts, assetCtx);
    }
    return buildSprite2dPrompt(opts, assetCtx);
  }

  return {
    CHARACTER_ROLES: CHARACTER_ROLES,
    MODES: MODES,
    ENGINES_2D_SPRITE: ENGINES_2D_SPRITE,
    ACTIONS_2D: ACTIONS_2D,
    FRAMES_2D: FRAMES_2D,
    DIR_SETS_2D: DIR_SETS_2D,
    ENGINES_2D_DIR: ENGINES_2D_DIR,
    BUILD_MODES_3D: BUILD_MODES_3D,
    ENGINES_3D: ENGINES_3D,
    STYLES_3D: STYLES_3D,
    MOTIONS_3D: MOTIONS_3D,
    EQUIP_METHODS: EQUIP_METHODS,
    EQUIP_SLOTS: EQUIP_SLOTS,
    ENGINES_EQUIP: ENGINES_EQUIP,
    getDefaultHandoffOptions: getDefaultHandoffOptions,
    buildHandoffPrompt: buildHandoffPrompt
  };
});
