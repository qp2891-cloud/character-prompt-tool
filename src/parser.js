(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.parser = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";

  var WINDOWS_PATH_RE = /[A-Za-z]:\\(?:[^\\/:*?"<>|\r\n]+\\?)+/g;
  var UNIX_PATH_RE = /(?:^|[\s"'(\[])\/(?:Users|home|tmp|var|mnt|opt|etc)\/[^\s"')\]\r\n]+/g;

  var KOREAN_ORDINALS = [
    { re: /첫\s*번째|첫\s*번/, num: 1 },
    { re: /두\s*번째|두\s*번/, num: 2 },
    { re: /세\s*번째|세\s*번/, num: 3 },
    { re: /네\s*번째|네\s*번/, num: 4 },
    { re: /다섯\s*번째|다섯\s*번/, num: 5 },
    { re: /여섯\s*번째|여섯\s*번/, num: 6 },
    { re: /일곱\s*번째|일곱\s*번/, num: 7 },
    { re: /여덟\s*번째|여덟\s*번/, num: 8 },
    { re: /아홉\s*번째|아홉\s*번/, num: 9 },
    { re: /열\s*번째|열\s*번/, num: 10 }
  ];

  var KOREAN_COUNTS = [
    { re: /(?:한|1)\s*(?:장|프레임|칸|컷)/, num: 1 },
    { re: /(?:두|2)\s*(?:장|프레임|칸|컷)/, num: 2 },
    { re: /(?:세|3)\s*(?:장|프레임|칸|컷)/, num: 3 },
    { re: /(?:네|4)\s*(?:장|프레임|칸|컷)/, num: 4 },
    { re: /(?:다섯|5)\s*(?:장|프레임|칸|컷)/, num: 5 },
    { re: /(?:여섯|6)\s*(?:장|프레임|칸|컷)/, num: 6 },
    { re: /(?:일곱|7)\s*(?:장|프레임|칸|컷)/, num: 7 },
    { re: /(?:여덟|8)\s*(?:장|프레임|칸|컷)/, num: 8 },
    { re: /(?:아홉|9)\s*(?:장|프레임|칸|컷)/, num: 9 },
    { re: /(?:열|10)\s*(?:장|프레임|칸|컷)/, num: 10 },
    { re: /(?:열두|12)\s*(?:장|프레임|칸|컷)/, num: 12 }
  ];

  var NUMBER_WORDS = {
    1: "첫 번째",
    2: "두 번째",
    3: "세 번째",
    4: "네 번째",
    5: "다섯 번째",
    6: "여섯 번째",
    7: "일곱 번째",
    8: "여덟 번째",
    9: "아홉 번째",
    10: "열 번째"
  };

  function sanitizeUserText(raw) {
    if (typeof raw !== "string") return "";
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

  function toOrdinalWord(num) {
    if (!num || num < 1) return "";
    return NUMBER_WORDS[num] || num + "번째";
  }

  function extractFrameIndex(text) {
    if (!text) return null;

    // 1. Arabic ordinal: "4번째", "4번 프레임", "4번 칸", "4번", "4번 왼손"
    var reList = [
      /(\d+)\s*번\s*(?:프레임|칸|컷)/,
      /(\d+)\s*번째/,
      /(?:^|[^\d])(\d+)\s*번(?:\s|$|[의에서로은는이가을를만,])/,
      /frame\s*#?\s*(\d+)/i
    ];
    for (var i = 0; i < reList.length; i++) {
      var m = reList[i].exec(text);
      if (m && m[1]) {
        var parsed = parseInt(m[1], 10);
        if (parsed >= 1 && parsed <= 64) {
          return parsed;
        }
      }
    }

    // 2. Native Korean ordinal: "네 번째", "다섯 번째"
    for (var j = 0; j < KOREAN_ORDINALS.length; j++) {
      if (KOREAN_ORDINALS[j].re.test(text)) {
        return KOREAN_ORDINALS[j].num;
      }
    }

    return null;
  }

  function extractFrameCount(text) {
    if (!text) return { frameCount: null, negatedFrameCount: null };

    // Replacement pattern: "6장이 아니라 8장", "6프레임이 아닌 8프레임", "6장 대신 8장"
    var replaceRe = /(\d+)\s*(?:장|프레임|칸|컷)(?:이|가)?\s*(?:아니라|아닌|대신|말고)\s*(\d+)\s*(?:장|프레임|칸|컷)/;
    var rm = replaceRe.exec(text);
    if (rm) {
      return {
        frameCount: parseInt(rm[2], 10),
        negatedFrameCount: parseInt(rm[1], 10)
      };
    }

    var negateOnlyRe = /(\d+)\s*(?:장|프레임|칸|컷)(?:이|가)?\s*(?:아니라|아닌|말고|없이)/;
    var negated = null;
    var nm = negateOnlyRe.exec(text);
    if (nm) {
      negated = parseInt(nm[1], 10);
    }

    var arabicCountRe = /(\d+)\s*(?:장|프레임|칸|컷)/g;
    var matches = [];
    var am;
    while ((am = arabicCountRe.exec(text)) !== null) {
      var n = parseInt(am[1], 10);
      // Avoid confusing "4번 프레임" or "4번째" already handled, and skip negated count
      if (n >= 2 && n <= 64 && n !== negated) {
        matches.push(n);
      }
    }
    if (matches.length > 0) {
      return { frameCount: matches[matches.length - 1], negatedFrameCount: negated };
    }

    // Native Korean count: "여섯 장", "여덟 장"
    for (var i = 0; i < KOREAN_COUNTS.length; i++) {
      if (KOREAN_COUNTS[i].re.test(text)) {
        var val = KOREAN_COUNTS[i].num;
        if (val !== negated && val >= 2) {
          return { frameCount: val, negatedFrameCount: negated };
        }
      }
    }

    return { frameCount: null, negatedFrameCount: negated };
  }

  function extractWeapon(text) {
    if (!text) return { weapon: null, weaponNegated: false };

    // Explicit negation / replacement takes priority
    if (/(?:소총|총|무기)\s*(?:없이|없애|빼고|빼|말고|제외|안\s*들|들지\s*않|안들|아니라|아닌)|맨손|빈손|자유로운\s*(?:양팔|두\s*팔|양손|두\s*손)/.test(text)) {
      return { weapon: "none", weaponNegated: true };
    }

    if (/양손(?:으로|에)?\s*소총|소총.*양손|양손\s*소총/.test(text)) {
      return { weapon: "two_handed_rifle", weaponNegated: false };
    }
    if (/소총|라이플|기관총/.test(text)) {
      // Single mention of rifle in walk/character context
      return { weapon: "two_handed_rifle", weaponNegated: false };
    }
    if (/양손(?:으로|에)?\s*(?:검|창|도끼|지팡이|대검|무기|장비)/.test(text)) {
      return { weapon: "two_handed_other", weaponNegated: false };
    }
    if (/(?:검|칼|창|방패|지팡이|활|총|무기|물건)(?:을|를)?\s*(?:들|쥐|잡)/.test(text)) {
      return { weapon: "held_item", weaponNegated: false };
    }
    return { weapon: null, weaponNegated: false };
  }

  function extractHandAndPart(text) {
    var handSide = null;
    var part = null;

    if (/왼손/.test(text)) {
      handSide = "left";
      part = "왼손";
    } else if (/오른손/.test(text)) {
      handSide = "right";
      part = "오른손";
    } else if (/왼쪽\s*손/.test(text)) {
      handSide = "left";
      part = "왼손";
    } else if (/오른쪽\s*손/.test(text)) {
      handSide = "right";
      part = "오른손";
    }

    if (!part) {
      var partCandidates = [
        "허벅지", "종아리", "발목", "무릎", "어깨", "팔꿈치", "손목", "손가락",
        "머리", "얼굴", "머리카락", "눈동자", "눈", "입", "목", "칼라", "몸통",
        "망토", "안테나", "왼팔", "오른팔", "양팔", "팔", "왼다리", "오른다리",
        "다리", "왼발", "오른발", "발", "장비", "무기", "의상", "옷", "장식", "손"
      ];
      for (var i = 0; i < partCandidates.length; i++) {
        if (text.indexOf(partCandidates[i]) !== -1) {
          part = partCandidates[i];
          break;
        }
      }
    }

    return { handSide: handSide, part: part };
  }

  function extractScopedEdit(text) {
    if (!text) return null;
    // Pattern like "머리만 은색으로", "머리카락만 파란색으로", "망토만 검은색으로"
    var m = /([가-힣A-Za-z]{1,12})\s*만\s+([가-힣A-Za-z0-9\s]{1,20}(?:으로|로))/.exec(text);
    if (m) {
      var target = m[1].trim();
      var change = m[2].trim();
      if (/(?:고쳐|수정|다시|바꿔|만들어|남겨)/.test(change)) return null;
      return {
        target: target,
        change: change,
        isColorChange: /(?:색|은색|금색|백색|흑색|흰색|검은|빨간|파란|노란|초록|보라|분홍|갈색|회색|주황)/.test(change)
      };
    }
    return null;
  }

  function extractBodyType(text) {
    if (!text) return null;
    if (/드론|부유체|부유\s*(?:형|하|로봇|드론)|떠다니|떠\s*있는|떠있는|호버링|공중에\s*떠/.test(text)) {
      return "floating";
    }
    if (/사족|네\s*발|4족|다족|거미|곤충/.test(text)) {
      return "quadruped_or_multileg";
    }
    if (/비인간형|괴물|슬라임|크리처|몬스터/.test(text)) {
      return "non_humanoid";
    }
    if (/로봇|기계/.test(text)) {
      if (/두\s*발|이족|인간형/.test(text)) {
        return "biped_robot";
      }
      return "robot";
    }
    if (/두\s*발|이족|인간형|사람형|기사|전사|소녀|소년|여캐|남캐/.test(text)) {
      return "biped";
    }
    return null;
  }

  function extractViewpoint(text) {
    if (!text) return null;
    if (/다방향|8방향|4방향|여러\s*방향/.test(text)) return "multi_direction";
    if (/측면|옆모습|옆\s*모습|옆으로|횡스크롤/.test(text)) return "side";
    if (/쿼터뷰|2:1|아이소메트릭/.test(text)) return "quarter";
    if (/앞모습|앞\s*모습|정면/.test(text)) return "front";
    if (/뒷모습|뒷\s*모습|후면/.test(text)) return "back";
    return null;
  }

  function extractSlotInfo(text) {
    var m = /(\d+)\s*(?:개\s*)?(?:신체\s*)?슬롯/.exec(text);
    var slotCount = m ? parseInt(m[1], 10) : null;
    var hasMultiSlotSwap = Boolean(slotCount && slotCount >= 2) || /신체\s*교체|파츠\s*교체|교체형\s*팔|부위\s*교체|장비\s*교체/.test(text);
    var hasFixedGear = /고정\s*장비|고정\s*무기/.test(text);
    var hasSwappableArm = /교체형\s*팔|교체\s*팔/.test(text);
    return {
      slotCount: slotCount,
      hasMultiSlotSwap: hasMultiSlotSwap,
      hasFixedGear: hasFixedGear,
      hasSwappableArm: hasSwappableArm
    };
  }

  function extractTraits(text) {
    var asymmetric = /비대칭|좌우가?\s*다른/.test(text);
    var cape = /망토|케이프/.test(text);
    var yellowBgDetail =
      /노란\s*배경|노랑\s*배경|노란색\s*배경/.test(text) &&
      /노란\s*장식|노랑\s*장식|노란색\s*장식|안테나|장식/.test(text);
    var sameColorBgDetail =
      yellowBgDetail ||
      (/(?:비슷한|같은)\s*색\s*배경/.test(text) && /장식|안테나|윤곽|무기/.test(text));
    var thinParts = /안테나|가느다란|얇은\s*(?:장식|선|무기|부속)|가는\s*(?:장식|선|안테나)/.test(text);
    var stylized = /스타일.{0,6}강한|과장된|만화적|데포르메|도트|픽셀/.test(text);
    var pixelArt = /도트|픽셀\s*아트|픽셀화/.test(text);
    var unseenBackMention = /뒷면|후면|등\s*장식|안\s*보이|보이지\s*않/.test(text);
    var backgroundProvided = /배경\s*(?:포함|제공|함께|같이)|실제\s*배경\s*이미지/.test(text);
    var sheetMention = /시트|스프라이트\s*시트|가로\s*한\s*줄/.test(text);

    return {
      asymmetric: asymmetric,
      cape: cape,
      yellowBgDetail: yellowBgDetail,
      sameColorBgDetail: sameColorBgDetail,
      thinParts: thinParts,
      stylized: stylized,
      pixelArt: pixelArt,
      unseenBackMention: unseenBackMention,
      backgroundProvided: backgroundProvided,
      sheetMention: sheetMention
    };
  }

  function extractSymptom(text) {
    if (/뒤집|반전|거꾸로/.test(text)) return "flip";
    if (/잘림|잘려|잘린|짤림|짤려|파고들|가려|가림|겹침/.test(text)) return "clip";
    if (/미끄러|떠\s*보|들뜨|기준점.*튀|튀어/.test(text)) return "drift";
    if (/이상해|이상하|오류|깨지|어색/.test(text)) return "generic";
    return null;
  }

  function extractEquipUsage(text) {
    if (!text) return null;
    if (/2d\s*(?:오버레이|용|스프라이트|파츠|에셋)|오버레이\s*용?/i.test(text)) {
      return "2d";
    }
    if (/3d\s*(?:용|모델|생성|\.glb|glb)|\.glb|\bglb\b|image\s*-?\s*to\s*-?\s*3d|메쉬|메시/i.test(text)) {
      return "3d";
    }
    return null;
  }

  function detectIntent(text, activeMode, hasImage, hasOriginalDesc) {
    var mode = activeMode && activeMode !== "auto" ? activeMode : null;

    if (!text) {
      if (mode) return mode;
      return "base_design";
    }

    // 1. Game-only diagnosis always takes highest priority over previous mode/edit words
    var isGameOnly =
      /(?:게임|엔진|인게임|화면)(?:에서|상에서)?만\s*(?:뒤집|잘|짤|이상|그래|어색|틀|안|깨|겹|가려|반전|오류)/.test(text) ||
      (/그림(?:은|이)?\s*정상/.test(text) && /(?:게임|엔진|화면|렌더)/.test(text)) ||
      /원화(?:는|가)?\s*정상/.test(text) && /(?:게임|엔진|화면|렌더)/.test(text);
    if (isGameOnly) {
      return "game_diagnosis";
    }

    // 2. Method / pipeline advice (e.g. ALICE 2D vs 3D question)
    var isMethodQuestion =
      /제작법|제작\s*방법|만드는\s*법|어떻게\s*만들|2d.*3d|3d.*2d|비교해|파이프라인|방식을?\s*추천|리깅.*비교/.test(text);
    if (isMethodQuestion) {
      return "method_advice";
    }

    // 3. Explicit v0.2 3D & standalone equipment presets (regression-safe regexes)
    if (/멀티뷰|옆\s*[·,/\s]\s*뒷모습|측면\s*(?:및|과|와|·|,)?\s*(?:후면|뒷모습)|옆모습\s*(?:및|과|와|·|,)?\s*뒷모습/i.test(text)) {
      return "pose_3d_multiview";
    }
    if (/3d\s*용?\s*정면|a\s*-?\s*포즈|\ba\s*pose\b|image\s*-?\s*to\s*-?\s*3d|trellis|mixamo|accurig/i.test(text)) {
      return "pose_3d_front";
    }
    if (/단독\s*장비|장비\s*파츠|파츠\s*단독|장비만\s*(?:만들|뽑|그려|제작)|아이템만\s*(?:만들|뽑|그려|제작)|소품만\s*(?:만들|뽑|그려|제작)|본체\s*없이/i.test(text)) {
      return "standalone_equip";
    }

    // 4. Explicit follow-up / local edit signals
    var isFollowUpEdit =
      /(?:만\s*다시|만\s*고쳐|만\s*수정|만\s*바꿔|다시\s*고쳐|부분만\s*수정|국소\s*수정|이\s*부분만)/.test(text) ||
      /고쳐|수정해|수정하|잘못됐|틀렸/.test(text);
    if (extractScopedEdit(text)) {
      return "local_edit";
    }
    if (/^\s*(?:이제\s*)?(?:\d+\s*번(?:째)?\s*|(?:첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*번째\s*)?(?:왼손|오른손|손|허벅지|다리|팔|머리|얼굴|망토|안테나|장비|무기)\s*만\s*$/.test(text)) {
      return "local_edit";
    }
    if (isFollowUpEdit && !/걷기|걷는|보행|걸음|대기|아이들/.test(text)) {
      return "local_edit";
    }

    // 4. Walk / movement animation
    if (/걷기|걷는|보행|걸음|이동\s*시트|걸어가는|걸을\s*때/.test(text)) {
      return "walk";
    }

    // 5. Idle animation
    if (/대기\s*(?:동작|모션|자세|애니|시트)?|아이들|idle|숨\s*쉬|서\s*있는\s*동작/.test(text)) {
      return "idle";
    }

    // 6. Explicit frame-count override during follow-up (e.g., "소총 없이 8장", "6장이 아니라 8장")
    var frameInfo = extractFrameCount(text);
    var weaponInfo = extractWeapon(text);
    if ((frameInfo.frameCount !== null || weaponInfo.weaponNegated) && !hasImage && hasOriginalDesc) {
      return mode || "walk";
    }
    if ((frameInfo.frameCount !== null || weaponInfo.weaponNegated) && mode === "walk") {
      return "walk";
    }

    // 7. Scoped change words like "머리색만" or "은색으로 바꿔"
    if (/바꿔|변경/.test(text) && /(?:색|머리|옷|의상|장식|손|발|팔|다리)/.test(text)) {
      return "local_edit";
    }

    // 8. If user explicitly clicked a mode button (e.g. [걷기], [대기], [이 부분만 수정], [게임에서만 이상해])
    if (mode) {
      return mode;
    }

    // 9. Standalone short design/color descriptions default to base_design
    return "base_design";
  }

  function isActionOnlyWithoutDesign(intent, text, hasImage, hasOriginalDesc) {
    if (intent === "game_diagnosis" || intent === "method_advice" || intent === "pose_3d_multiview" || intent === "standalone_equip") {
      return false;
    }
    if (intent === "pose_3d_front") {
      return !hasImage && !hasOriginalDesc && !String(text || "").trim();
    }
    if (hasImage || hasOriginalDesc) {
      return false;
    }
    // If user typed only a bare action like "걷기 만들어 줘", "대기", "4번 왼손만" with NO character description
    if (intent === "idle" || intent === "walk" || intent === "local_edit") {
      // Check if they included an actual character appearance description alongside the action
      var stripped = String(text || "")
        .replace(/걷기|걷는|보행|걸음|대기|아이들|idle|만들어\s*줘|만들어|해\s*줘|고쳐\s*줘|고쳐|수정해\s*줘|수정해|수정|부분만|이\s*부분|다시|시트|프레임|장|칸|이제|왼손|오른손|손|만|좀|주세요|줘|4번|5번|다섯\s*번째|네\s*번째|소총|없이|아니라/g, "")
        .trim();
      var hasRichCharacterDesc =
        stripped.length >= 6 &&
        /(?:로봇|기사|드론|탐사복|소녀|소년|전사|고양이|캐릭터|갑옷|망토|인간|인형|마법사|괴물|슬라임|하얀|검은|빨간|파란|노란|녹색|은색|금색)/.test(stripped);
      return !hasRichCharacterDesc;
    }
    return false;
  }

  function isFollowUpShorthand(text) {
    return /^\s*(?:이제\s*)?(?:왼손|오른손|손|허벅지|얼굴|머리|팔|다리|망토|안테나)?\s*만\s*다시(?:\s*해\s*줘|\s*고쳐\s*줘|\s*수정해\s*줘)?\s*$/.test(text) ||
      /그림은?\s*정상(?:이고|인데)\s*게임(?:에서만)?\s*그래/.test(text);
  }

  function isReplacementOverride(text) {
    return /이제\s+|아니라|아닌|대신|말고|없이/.test(text);
  }

  /**
   * Parse raw Korean user input into structured, non-hallucinated request facts.
   */
  function parseRequest(rawText, options) {
    var opts = options || {};
    var text = sanitizeUserText(rawText);
    var hasImage = Boolean(opts.hasImage);
    var hasOriginalDesc = Boolean(opts.hasOriginalDesc);
    var activeMode = opts.activeMode || "auto";

    var intent = detectIntent(text, activeMode, hasImage, hasOriginalDesc);
    var frameIndex = extractFrameIndex(text);
    var frameCountInfo = extractFrameCount(text);
    var weaponInfo = extractWeapon(text);
    var partInfo = extractHandAndPart(text);
    var scopedEdit = extractScopedEdit(text);
    var bodyType = extractBodyType(text);
    var viewpoint = extractViewpoint(text);
    var slotInfo = extractSlotInfo(text);
    var traits = extractTraits(text);
    var symptom = extractSymptom(text);
    var equipUsage = extractEquipUsage(text);
    var needsDesignInput = isActionOnlyWithoutDesign(intent, text, hasImage, hasOriginalDesc);

    var isPartOverride =
      Boolean(partInfo.handSide || partInfo.part) &&
      (isReplacementOverride(text) ||
        frameIndex !== null ||
        /만\b/.test(text));

    return {
      rawText: text,
      isEmpty: text.length === 0,
      intent: intent,
      needsDesignInput: needsDesignInput,
      isFollowUpShorthand: isFollowUpShorthand(text),
      isPartOverride: isPartOverride,
      isReplacementOverride: isReplacementOverride(text),
      frameIndex: frameIndex,
      frameCount: frameCountInfo.frameCount,
      negatedFrameCount: frameCountInfo.negatedFrameCount,
      weapon: weaponInfo.weapon,
      weaponNegated: weaponInfo.weaponNegated,
      handSide: partInfo.handSide,
      part: partInfo.part,
      scopedEdit: scopedEdit,
      bodyType: bodyType,
      viewpoint: viewpoint,
      slotInfo: slotInfo,
      traits: traits,
      symptom: symptom,
      equipUsage: equipUsage,
      isCharacterDescriptionCandidate:
        intent === "base_design" && text.length > 0 && !scopedEdit && !hasImage
    };
  }

  return {
    sanitizeUserText: sanitizeUserText,
    toOrdinalWord: toOrdinalWord,
    extractFrameIndex: extractFrameIndex,
    extractFrameCount: extractFrameCount,
    extractWeapon: extractWeapon,
    extractHandAndPart: extractHandAndPart,
    extractScopedEdit: extractScopedEdit,
    extractBodyType: extractBodyType,
    extractViewpoint: extractViewpoint,
    extractSlotInfo: extractSlotInfo,
    extractTraits: extractTraits,
    extractSymptom: extractSymptom,
    extractEquipUsage: extractEquipUsage,
    parseRequest: parseRequest
  };
});
