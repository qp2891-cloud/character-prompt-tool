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

  var PAID_TOOL_RE = /\b(?:Meshy|Tripo|Rodin|PixelLab)\b/i;

  var WINDOWS_PATH_RE = /[A-Za-z]:\\(?:[^\\/:*?"<>|\r\n]+\\?)+/g;
  var UNIX_PATH_RE = /(?:^|[\s"'(\[])\/(?:Users|home|tmp|var|mnt|opt|etc)\/[^\s"')\]\r\n]+/g;

  var PIPELINES = [
    { id: "sprite_2d", label: "2D 무료 스프라이트 시트", title: "2D 무료 스프라이트 시트 연동" },
    { id: "trellis_3d", label: "로컬 TRELLIS.2 + Mixamo 3D", title: "로컬 TRELLIS.2 + Mixamo 무료 3D 픽셀화 연동" },
    { id: "equip_6slot", label: "6슬롯 무료 장비 파츠", title: "6슬롯 무료 장비 파츠 장착 연동" }
  ];

  var ENGINES_2D = [
    { id: "threejs", label: "Three.js" },
    { id: "godot4", label: "Godot 4" },
    { id: "phaser", label: "Phaser" }
  ];

  var ACTIONS_2D = [
    { id: "idle", label: "대기(Idle)" },
    { id: "walk", label: "걷기(Walk)" },
    { id: "run", label: "뛰기(Run)" },
    { id: "action", label: "공격·채집(Action)" },
    { id: "hit", label: "피격(Hit)" }
  ];

  var FRAMES_2D = [4, 6, 8];

  var ENGINES_3D = [
    { id: "threejs", label: "Three.js (RenderPixelatedPass)" },
    { id: "godot4", label: "Godot 4 (Pixel Shader)" }
  ];

  var RIGGERS_3D = [
    { id: "mixamo", label: "Mixamo (무료)" },
    { id: "accurig", label: "AccuRIG (무료)" }
  ];

  var MOTIONS_3D = [
    { id: "idle", label: "Idle" },
    { id: "walk", label: "Walk" },
    { id: "run", label: "Run" },
    { id: "zombie_walk", label: "Zombie Walk" },
    { id: "attack_cut", label: "Attack/Cut" }
  ];

  var PIXEL_LEVELS_3D = [
    { id: "hd2d", label: "선명한 HD-2D (pixelSize 2~3)" },
    { id: "retro", label: "깍두기 레트로 (pixelSize 4~6)" },
    { id: "off", label: "끄기" }
  ];

  var EQUIP_SLOTS = [
    { id: "head", label: "머리(head)", boneHint: "Head / Neck 본 소켓" },
    { id: "rarm", label: "오른팔(rarm)", boneHint: "RightHand / RightForeArm 본 소켓" },
    { id: "larm", label: "왼팔(larm)", boneHint: "LeftHand / LeftForeArm 본 소켓" },
    { id: "core", label: "등·코어(core)", boneHint: "Spine2 / UpperChest 본 소켓" },
    { id: "legs", label: "다리(legs)", boneHint: "Hips / LeftUpLeg / RightUpLeg 본 소켓" },
    { id: "shell", label: "외장(shell)", boneHint: "Spine1 / Chest 외장 본 소켓" }
  ];

  var EQUIP_METHODS = [
    { id: "3d_socket", label: "3D 본 소켓 부착 (.glb)" },
    { id: "2d_overlay", label: "2D 오버레이 스프라이트 (.png)" }
  ];

  var ENGINES_EQUIP = [
    { id: "threejs", label: "Three.js" },
    { id: "godot4", label: "Godot 4" }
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

  function containsPaidTools(text) {
    return PAID_TOOL_RE.test(String(text || ""));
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
      pipeline: "sprite_2d",
      engine2d: "threejs",
      actions2d: ["idle", "walk"],
      frames2d: 6,
      engine3d: "threejs",
      rigger3d: "mixamo",
      motions3d: ["idle", "walk"],
      pixelLevel3d: "hd2d",
      equipSlot: "rarm",
      equipMethod: "3d_socket",
      engineEquip: "threejs"
    };
  }

  function deriveAssetContext(processorInfo, projectContext) {
    var p = processorInfo || {};
    var ctx = projectContext || {};

    var filename = sanitizeText(p.filename || "") || "asset_trellis_1024.png";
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
    var pixelLabel;
    if (p.pixelateEnabled && p.savePixelated) {
      pixelLabel = "픽셀화 저장 (" + pxH + "px)";
    } else if (p.pixelateEnabled) {
      pixelLabel = "픽셀화 미리보기만 (" + pxH + "px, 원본 누끼 저장)";
    } else {
      pixelLabel = "픽셀화 꺼짐 (선명한 투명 PNG)";
    }

    var viewpoint = sanitizeText(ctx.viewpoint || "");
    var slotCount = sanitizeText(ctx.slotCount || "");
    var equipmentNote = sanitizeText(ctx.equipmentNote || "");
    var projectBits = [];
    if (viewpoint) projectBits.push("시점: " + viewpoint);
    if (slotCount) projectBits.push("신체 슬롯: " + slotCount);
    if (equipmentNote) projectBits.push("장비 메모: " + equipmentNote);

    return {
      filename: filename,
      sizeLabel: sizeLabel,
      pixelLabel: pixelLabel,
      viewpoint: viewpoint,
      slotCount: slotCount,
      equipmentNote: equipmentNote,
      projectBits: projectBits
    };
  }

  function buildContextBadges(assetCtx) {
    var badges = [
      "파일: " + assetCtx.filename,
      "규격: " + assetCtx.sizeLabel,
      assetCtx.pixelLabel
    ];
    for (var i = 0; i < assetCtx.projectBits.length; i++) {
      badges.push(assetCtx.projectBits[i]);
    }
    return badges;
  }

  function buildSprite2dPrompt(opts, assetCtx) {
    var engine = findById(ENGINES_2D, opts.engine2d);
    var actions = normalizeMulti(opts.actions2d, ACTIONS_2D, ["idle", "walk"]);
    var frames = FRAMES_2D.indexOf(Number(opts.frames2d)) !== -1 ? Number(opts.frames2d) : 6;
    var actionLabels = actions.map(function (a) { return a.label; }).join(", ");

    var engineGuide;
    if (engine.id === "godot4") {
      engineGuide = "Godot 4의 `AnimatedSprite2D` + `SpriteFrames`에 `sprite.json`을 매핑하고, 선택 동작(" + actionLabels + ") 상태 머신을 연결해 줘.";
    } else if (engine.id === "phaser") {
      engineGuide = "Phaser의 `this.load.spritesheet` 및 `anims.create`에 `sprite.json`을 연동하고, 선택 동작(" + actionLabels + ") 상태 머신을 연결해 줘.";
    } else {
      engineGuide = "Three.js의 `TextureLoader`(`NearestFilter` 적용)와 `sprite.json` 기반 UV/프레임 애니메이션 상태 머신을 연결해 줘.";
    }

    var lines = [
      "[0원 파이프라인: 2D 무료 스프라이트 시트 연동]",
      "",
      "[에셋 정보]",
      "- 기준 파일: " + assetCtx.filename,
      "- 출력 규격: " + assetCtx.sizeLabel,
      "- 픽셀화 상태: " + assetCtx.pixelLabel,
      "- 대상 엔진: " + engine.label,
      "- 필요 동작: " + actionLabels + " (" + actions.length + "종)",
      "- 동작별 프레임 수: " + frames + "프레임"
    ];

    if (assetCtx.projectBits.length > 0) {
      lines.push("- 프로젝트 정보: " + assetCtx.projectBits.join(" · "));
    }

    lines.push(
      "",
      "[Step A · 무료 대화형 AI용 — 균일 격자 스프라이트 시트 생성]",
      "방금 배경을 제거한 기준 그림(" + assetCtx.filename + ")을 첨부할게. 아래 규칙을 지켜 줘.",
      "1. 기준 그림의 외형, 신체 비율, 얼굴, 눈, 색감, 선 굵기, 좌우 장식을 100% 고정한 채 변형하지 마.",
      "2. 요청 동작(" + actionLabels + ")을 한 행(Row)에 한 동작씩, 총 " + actions.length + "행 × " + frames + "열의 균일 격자(Uniform Grid) 스프라이트 시트로 만들어 줘.",
      "3. 모든 칸의 크기와 캐릭터 발바닥 기준 높이를 동일하게 맞추고, 그림자 없는 단색 배경 위에 배치해 줘.",
      "4. 각 동작은 첫 프레임을 마지막에 중복 넣지 말고 마지막 프레임에서 첫 프레임으로 자연스럽게 루프되게 구성해 줘."
    );

    if (assetCtx.viewpoint) {
      lines.push("5. 프로젝트 시점(" + assetCtx.viewpoint + ")을 전 프레임에서 일관되게 유지해 줘.");
    }
    if (assetCtx.equipmentNote) {
      lines.push((assetCtx.viewpoint ? "6. " : "5. ") + "장비 메모(" + assetCtx.equipmentNote + ")의 형태와 파지·장착 위치를 전 프레임에서 유지해 줘.");
    }

    lines.push(
      "",
      "[Step B · 안티그래비티/코딩 에이전트용 — 자동 슬라이스 및 엔진 연동]",
      "1. Step A에서 생성한 스프라이트 시트를 받아 행(" + actions.length + "개 동작) × 열(" + frames + "프레임) 단위로 자동 슬라이스해 줘.",
      "2. 각 프레임의 불필요한 투명 여백을 정리하고, 모든 프레임을 발바닥 중앙(Bottom-Center) 피벗으로 정렬해 줘.",
      "3. 프레임 좌표, 셀 크기, 피벗(Bottom-Center), 동작별 프레임 구간·FPS·루프 여부를 담은 `sprite.json` 메타데이터를 자동 생성해 줘.",
      "4. " + engineGuide,
      "5. 별도 작업 브랜치에서 구현하고, 적용 전후 스크린샷으로 발바닥 접지 흔들림·프레임 튐·얼굴/실루엣 뭉개짐 여부를 육안 검수한 뒤 결과를 보고해 줘.",
      "6. 유료 구독·유료 크레딧 도구는 사용하지 말고 무료·오픈소스 도구만 사용해 줘."
    );

    return {
      pipeline: "sprite_2d",
      title: "2D 무료 스프라이트 시트 연동",
      summary: engine.label + " · " + actionLabels + " · 각 " + frames + "프레임 (" + assetCtx.filename + ")",
      contextBadges: buildContextBadges(assetCtx),
      isHeadSlot: false,
      promptText: lines.map(sanitizeText).join("\n")
    };
  }

  function buildTrellis3dPrompt(opts, assetCtx) {
    var engine = findById(ENGINES_3D, opts.engine3d);
    var rigger = findById(RIGGERS_3D, opts.rigger3d);
    var motions = normalizeMulti(opts.motions3d, MOTIONS_3D, ["idle", "walk"]);
    var pixelLevel = findById(PIXEL_LEVELS_3D, opts.pixelLevel3d);
    var motionLabels = motions.map(function (m) { return m.label; }).join(", ");

    var engineLoaderLine = engine.id === "godot4"
      ? "완성된 단일 `.glb`를 프로젝트 모델 폴더에 배치하고, Godot 4 `AnimationPlayer`로 선택 모션(" + motionLabels + ") 클립 바인딩과 상태 전환을 연결해 줘."
      : "완성된 단일 `.glb`를 프로젝트 모델 폴더에 배치하고, Three.js `GLTFLoader` + `AnimationMixer`로 선택 모션(" + motionLabels + ") 클립 바인딩과 상태 전환을 연결해 줘.";

    var shaderLine;
    if (pixelLevel.id === "retro") {
      shaderLine = engine.id === "godot4"
        ? "Godot 4 Pixel Shader에 깍두기 레트로 강도(`pixelSize 4~6`)와 Nearest 필터링을 적용해 줘."
        : "Three.js `RenderPixelatedPass`에 깍두기 레트로 강도(`pixelSize 4~6`)와 Nearest 필터링을 적용해 줘.";
    } else if (pixelLevel.id === "off") {
      shaderLine = "픽셀화 셰이더는 끄기(OFF) 상태로 두고, 깔끔한 매트/셀셰이딩 원본 3D 렌더링을 유지해 줘.";
    } else {
      shaderLine = engine.id === "godot4"
        ? "Godot 4 Pixel Shader에 선명한 HD-2D 강도(`pixelSize 2~3`)를 적용해 얼굴·눈·장비 실루엣 가독성을 지켜 줘."
        : "Three.js `RenderPixelatedPass`에 선명한 HD-2D 강도(`pixelSize 2~3`)를 적용해 얼굴·눈·장비 실루엣 가독성을 지켜 줘.";
    }

    var socketLine = engine.id === "godot4"
      ? "6슬롯(`head`, `rarm`, `larm`, `core`, `legs`, `shell`) 본 소켓을 `BoneAttachment3D` 노드(Three.js `bone.add` 대응 구조)로 매핑해 줘."
      : "6슬롯(`head`, `rarm`, `larm`, `core`, `legs`, `shell`) 본 소켓을 각 본 노드의 `bone.add(socketAnchor)` 방식으로 매핑해 줘.";

    var pngHint = assetCtx.filename.indexOf("1024") !== -1
      ? assetCtx.filename
      : assetCtx.filename + " (3D 변환 시 1024×1024 투명 PNG `asset_trellis_1024.png` 권장)";

    var lines = [
      "[0원 파이프라인: 로컬 TRELLIS.2 + " + rigger.label + " 무료 3D 픽셀화 연동]",
      "",
      "[에셋 정보]",
      "- 기준 파일: " + assetCtx.filename,
      "- 출력 규격: " + assetCtx.sizeLabel,
      "- 픽셀화 상태: " + assetCtx.pixelLabel,
      "- 대상 엔진: " + engine.label,
      "- 무료 리깅 도구: " + rigger.label,
      "- 필요 모션: " + motionLabels + " (" + motions.length + "종)",
      "- 픽셀화 강도: " + pixelLevel.label
    ];

    if (assetCtx.projectBits.length > 0) {
      lines.push("- 프로젝트 정보: " + assetCtx.projectBits.join(" · "));
    }

    lines.push(
      "",
      "[Step A · 로컬 0원 변환 체크리스트 (무료·오픈소스 전용)]",
      "1. 방금 저장한 투명 PNG(" + pngHint + ")를 로컬 오픈소스 TRELLIS.2(MIT)에 투입해 3D 메쉬(`.glb`)를 생성해 줘.",
      "2. 필요 시 무료 Blender에서 정면 방향, 캐릭터 키 스케일, 발바닥 원점(0, 0, 0) 정렬만 정리해 줘.",
      "3. " + rigger.label + "에 메쉬를 올려 무료 오토리깅을 진행하고, 선택 모션(" + motionLabels + ")을 적용한 뒤 애니메이션 클립을 포함한 단일 `.glb` 파일로 저장해 줘.",
      "",
      "[Step B · 안티그래비티/코딩 에이전트용 — 엔진 연동 · 픽셀화 · 본 소켓 · 검수]",
      "1. " + engineLoaderLine,
      "2. " + shaderLine,
      "3. " + socketLine + (assetCtx.slotCount || assetCtx.equipmentNote ? " (프로젝트 기준: " + [assetCtx.slotCount, assetCtx.equipmentNote].filter(Boolean).join(" / ") + ")" : ""),
      "4. 기존 `main`을 직접 건드리지 말고 별도 작업 브랜치로 분리해 작업해 줘.",
      "5. 실행 중 최대 프레임 멈춤(ms)을 측정하고, 적용 전후 스크린샷 비교 육안 검수(실루엣·접지·본 소켓 위치·얼굴 가독성 확인) 결과를 보고해 줘.",
      "6. 유료 구독·유료 크레딧 도구는 사용하지 말고 무료·오픈소스 도구만 사용해 줘."
    );

    return {
      pipeline: "trellis_3d",
      title: "로컬 TRELLIS.2 + Mixamo 무료 3D 픽셀화 연동",
      summary: engine.label + " · " + rigger.label + " · " + motionLabels + " · " + pixelLevel.label,
      contextBadges: buildContextBadges(assetCtx),
      isHeadSlot: false,
      promptText: lines.map(sanitizeText).join("\n")
    };
  }

  function buildEquip6SlotPrompt(opts, assetCtx) {
    var slot = findById(EQUIP_SLOTS, opts.equipSlot);
    var method = findById(EQUIP_METHODS, opts.equipMethod);
    var engine = findById(ENGINES_EQUIP, opts.engineEquip);
    var isHead = slot.id === "head";

    var stepALines = method.id === "2d_overlay"
      ? [
          "[Step A · 0원 장비 파일 준비 (2D 오버레이)]",
          "1. 방금 저장한 단독 장비 투명 PNG(" + assetCtx.filename + ")의 장착 결합면(손잡이/스트랩/마운트) 기준 피벗 좌표를 확인해 줘.",
          "2. 불필요한 여백이 없는지 점검한 뒤 프로젝트의 2D 장비 에셋 폴더에 배치해 줘."
        ]
      : [
          "[Step A · 0원 장비 파일 준비 (로컬 TRELLIS.2 .glb)]",
          "1. 방금 저장한 단독 장비 투명 PNG(" + assetCtx.filename + ")를 로컬 오픈소스 TRELLIS.2(MIT)에 투입해 `.glb` 장비 파일로 변환해 줘.",
          "2. 필요 시 무료 Blender에서 결합면·손잡이·마운트 기준 피벗과 캐릭터 비율에 맞는 크기를 정리해 줘."
        ];

    var mappingLine;
    if (method.id === "2d_overlay") {
      mappingLine = "단독 장비 PNG(" + assetCtx.filename + ")를 `" + slot.label + "` 슬롯 레이어에 매핑하고, 캐릭터 본체 피벗·앞뒤 그리기 순서와 동기화해 줘.";
    } else if (engine.id === "godot4") {
      mappingLine = "변환된 장비 `.glb`를 `" + slot.label + "` 슬롯(" + slot.boneHint + ")에 `BoneAttachment3D` 소켓 노드(Three.js `bone.add` 대응 구조)로 매핑해 줘.";
    } else {
      mappingLine = "변환된 장비 `.glb`를 `" + slot.label + "` 슬롯(" + slot.boneHint + ")에 `bone.add(equipMesh)` 방식으로 매핑해 줘.";
    }

    var lines = [
      "[0원 파이프라인: 6슬롯 무료 장비 파츠 장착 연동]",
      "",
      "[에셋 정보]",
      "- 기준 파일: " + assetCtx.filename,
      "- 출력 규격: " + assetCtx.sizeLabel,
      "- 픽셀화 상태: " + assetCtx.pixelLabel,
      "- 장착 슬롯: " + slot.label,
      "- 적용 방식: " + method.label,
      "- 대상 엔진: " + engine.label
    ];

    if (assetCtx.projectBits.length > 0) {
      lines.push("- 프로젝트 정보: " + assetCtx.projectBits.join(" · "));
    }

    lines.push("");
    for (var i = 0; i < stepALines.length; i++) {
      lines.push(stepALines[i]);
    }

    lines.push(
      "",
      "[Step B · 안티그래비티/코딩 에이전트용 — 슬롯 매핑 · 착용 UI · 검수]",
      "1. " + mappingLine,
      "2. 인게임 착용/해제 UI 토글을 연결해 런타임에 `" + slot.label + "` 장비가 즉시 장착·해제되도록 구현해 줘."
    );

    if (isHead) {
      lines.push("3. [Face-First · 얼굴 가림 금지 규칙 (머리 슬롯 필수)] 머리(head) 슬롯 장비는 캐릭터의 눈과 얼굴 핵심 실루엣을 절대 가리지 않도록 위치·오프셋·스케일을 제한하고, 가림이 생기면 상단·측면 오프셋 또는 개방형 배치로 조정해 줘.");
      lines.push("4. 별도 작업 브랜치에서 구현하고, 인게임 착용 전후 스크린샷을 비교해 결합면 밀착·관통·공중 뜸 여부와 **얼굴 가림 없음**을 반드시 육안 검수한 뒤 보고해 줘.");
    } else {
      lines.push("3. 별도 작업 브랜치에서 구현하고, 인게임 착용 전후 스크린샷을 비교해 결합면 밀착·관통·공중 뜸 여부를 육안 검수한 뒤 보고해 줘.");
    }

    lines.push((isHead ? "5. " : "4. ") + "유료 구독·유료 크레딧 도구는 사용하지 말고 무료·오픈소스 도구만 사용해 줘.");

    return {
      pipeline: "equip_6slot",
      title: "6슬롯 무료 장비 파츠 장착 연동",
      summary: slot.label + " · " + method.label + " · " + engine.label + (isHead ? " · Face-First 적용" : ""),
      contextBadges: buildContextBadges(assetCtx),
      isHeadSlot: isHead,
      promptText: lines.map(sanitizeText).join("\n")
    };
  }

  function buildHandoffPrompt(options, processorInfo, projectContext) {
    var defaults = getDefaultHandoffOptions();
    var opts = Object.assign({}, defaults, options || {});
    var assetCtx = deriveAssetContext(processorInfo, projectContext);

    if (opts.pipeline === "trellis_3d") {
      return buildTrellis3dPrompt(opts, assetCtx);
    }
    if (opts.pipeline === "equip_6slot") {
      return buildEquip6SlotPrompt(opts, assetCtx);
    }
    return buildSprite2dPrompt(opts, assetCtx);
  }

  return {
    PAID_TOOL_RE: PAID_TOOL_RE,
    PIPELINES: PIPELINES,
    ENGINES_2D: ENGINES_2D,
    ACTIONS_2D: ACTIONS_2D,
    FRAMES_2D: FRAMES_2D,
    ENGINES_3D: ENGINES_3D,
    RIGGERS_3D: RIGGERS_3D,
    MOTIONS_3D: MOTIONS_3D,
    PIXEL_LEVELS_3D: PIXEL_LEVELS_3D,
    EQUIP_SLOTS: EQUIP_SLOTS,
    EQUIP_METHODS: EQUIP_METHODS,
    ENGINES_EQUIP: ENGINES_EQUIP,
    containsPaidTools: containsPaidTools,
    getDefaultHandoffOptions: getDefaultHandoffOptions,
    buildHandoffPrompt: buildHandoffPrompt
  };
});
