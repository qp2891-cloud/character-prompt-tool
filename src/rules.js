(function (root, factory) {
  "use strict";
  var parser;
  if (typeof module !== "undefined" && module.exports) {
    parser = require("./parser.js");
  } else if (root && root.CPT) {
    parser = root.CPT.parser;
  }
  var api = factory(parser);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.rules = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function (parser) {
  "use strict";

  var CUSTOMIZABLE_KEYWORD_RE = /(주인공|플레이어블|장비\s*교체|복장\s*변경|복장\s*교체|커스터마이징|교체형|갈아입|착탈식?)/;

  function detectCustomizableCharacter(snapshotOrCtx, extraText) {
    var src = snapshotOrCtx || {};
    var ctx = src.projectContext && typeof src.projectContext === "object"
      ? src.projectContext
      : src;
    var reasons = [];

    var rawSlot = typeof ctx.slotCount === "string" ? ctx.slotCount.trim() : "";
    if (rawSlot) {
      reasons.push("신체 슬롯 수 입력됨");
    }

    var combined = [
      typeof ctx.equipmentNote === "string" ? ctx.equipmentNote : "",
      typeof ctx.notes === "string" ? ctx.notes : "",
      typeof src.currentInputText === "string" ? src.currentInputText : "",
      typeof src.originalDescription === "string" ? src.originalDescription : "",
      typeof extraText === "string" ? extraText : ""
    ].join(" ");
    var match = CUSTOMIZABLE_KEYWORD_RE.exec(combined);
    if (match && match[1]) {
      reasons.push("교체형 키워드 감지(" + match[1].trim() + ")");
    }

    return {
      detected: reasons.length > 0,
      reasons: reasons,
      summary: reasons.join(" · ")
    };
  }

  function parseProjectContext(projectCtx) {
    var ctx = projectCtx || {};
    var vp = parser.extractViewpoint(ctx.viewpoint || "");
    var slotInfo = parser.extractSlotInfo(ctx.slotCount || "");
    var weaponInfo = parser.extractWeapon(ctx.equipmentNote || "");
    var extraBody = parser.extractBodyType((ctx.equipmentNote || "") + " " + (ctx.notes || ""));
    return {
      viewpoint: vp,
      slotInfo: slotInfo,
      weapon: weaponInfo.weapon,
      weaponNegated: weaponInfo.weaponNegated,
      bodyType: extraBody,
      backgroundProvided: Boolean(ctx.backgroundProvided),
      rawViewpoint: parser.sanitizeUserText(ctx.viewpoint || ""),
      rawSlotCount: parser.sanitizeUserText(ctx.slotCount || ""),
      rawEquipmentNote: parser.sanitizeUserText(ctx.equipmentNote || ""),
      rawNotes: parser.sanitizeUserText(ctx.notes || "")
    };
  }

  function isSameAsset(a, b) {
    if (!a || !b) return false;
    if (a.id === b.id) return true;
    if (a.contentHash && b.contentHash && a.contentHash === b.contentHash) return true;
    return false;
  }

  function pickBaselineAsset(snapshot) {
    if (snapshot.approvedAssetId && snapshot.assets[snapshot.approvedAssetId]) {
      return { asset: snapshot.assets[snapshot.approvedAssetId], isApproved: true };
    }
    if (snapshot.originalAssetId && snapshot.assets[snapshot.originalAssetId]) {
      return { asset: snapshot.assets[snapshot.originalAssetId], isApproved: false };
    }
    var lastCandId = snapshot.candidateAssetIds && snapshot.candidateAssetIds.length > 0
      ? snapshot.candidateAssetIds[snapshot.candidateAssetIds.length - 1]
      : null;
    if (lastCandId && snapshot.assets[lastCandId]) {
      return { asset: snapshot.assets[lastCandId], isApproved: false };
    }
    return null;
  }

  function pickDistinctDefectAsset(snapshot, baselineAsset) {
    if (snapshot.defectTargetAssetId && snapshot.assets[snapshot.defectTargetAssetId]) {
      var def = snapshot.assets[snapshot.defectTargetAssetId];
      if (!baselineAsset || !isSameAsset(def, baselineAsset)) {
        return def;
      }
    }
    return null;
  }

  function inferTargetFormat(defectAsset, snapshot, parsed) {
    if (snapshot.defectFrameSpec && snapshot.defectFrameSpec.type) {
      return snapshot.defectFrameSpec.type;
    }
    if (defectAsset && defectAsset.width > 0 && defectAsset.height > 0) {
      var ratio = defectAsset.width / defectAsset.height;
      // Wide strip strongly suggests a horizontal sprite sheet
      if (ratio >= 2.8) {
        return "sheet";
      }
    }
    if (parsed.traits && parsed.traits.sheetMention && parsed.frameIndex !== null) {
      return "sheet";
    }
    return "single";
  }

  function planAttachments(snapshot, intent, parsed, clarificationChoice) {
    var baselineInfo = pickBaselineAsset(snapshot);
    var baselineAsset = baselineInfo ? baselineInfo.asset : null;
    var defectAsset = pickDistinctDefectAsset(snapshot, baselineAsset);

    // Text-only or bare diagnosis requires 0 mandatory attachments
    if (intent === "game_diagnosis") {
      var optionalRefs = [];
      if (defectAsset) {
        optionalRefs.push({
          order: 1,
          assetId: defectAsset.id,
          asset: defectAsset,
          role: "defect",
          label: "문제 프레임 참고 (선택 첨부)",
          required: false
        });
      } else if (baselineAsset) {
        optionalRefs.push({
          order: 1,
          assetId: baselineAsset.id,
          asset: baselineAsset,
          role: baselineInfo.isApproved ? "approved" : "original",
          label: baselineInfo.isApproved ? "승인본 참고 (선택 첨부)" : "원본 참고 (선택 첨부)",
          required: false
        });
      }
      return { attachments: optionalRefs, requiredCount: 0, hasAmbiguousTarget: false, targetFormat: "single" };
    }

    if (intent === "pose_3d_multiview") {
      if (!baselineAsset) {
        return { attachments: [], requiredCount: 0, hasAmbiguousTarget: false, targetFormat: "single", missingFrontReference: true };
      }
      return {
        attachments: [
          {
            order: 1,
            assetId: baselineAsset.id,
            asset: baselineAsset,
            role: baselineInfo.isApproved ? "approved" : "original",
            label: "정면 A-포즈 기준 그림",
            required: true
          }
        ],
        requiredCount: 1,
        hasAmbiguousTarget: false,
        targetFormat: "single",
        missingFrontReference: false
      };
    }

    if (intent === "standalone_equip") {
      if (!baselineAsset) {
        return { attachments: [], requiredCount: 0, hasAmbiguousTarget: false, targetFormat: "single" };
      }
      return {
        attachments: [
          {
            order: 1,
            assetId: baselineAsset.id,
            asset: baselineAsset,
            role: baselineInfo.isApproved ? "approved" : "original",
            label: "화풍·디자인 참고 그림",
            required: true
          }
        ],
        requiredCount: 1,
        hasAmbiguousTarget: false,
        targetFormat: "single"
      };
    }

    if (intent === "method_advice") {
      if (!baselineAsset) {
        return { attachments: [], requiredCount: 0, hasAmbiguousTarget: false, targetFormat: "single" };
      }
      return {
        attachments: [
          {
            order: 1,
            assetId: baselineAsset.id,
            asset: baselineAsset,
            role: baselineInfo.isApproved ? "approved" : "original",
            label: baselineInfo.isApproved ? "승인본 기준 그림" : "원본 원화",
            required: true
          }
        ],
        requiredCount: 1,
        hasAmbiguousTarget: false,
        targetFormat: "single"
      };
    }

    if (intent === "local_edit") {
      // Check ambiguity: multiple candidate/defect images with no explicit defect chosen
      var availableCandidates = (snapshot.candidateAssetIds || [])
        .map(function (id) { return snapshot.assets[id]; })
        .filter(function (a) { return a && (!baselineAsset || !isSameAsset(a, baselineAsset)); });

      var hasAmbiguousTarget = false;
      if (!defectAsset && availableCandidates.length >= 2 && !clarificationChoice) {
        hasAmbiguousTarget = true;
      }

      if (clarificationChoice && snapshot.assets[clarificationChoice]) {
        var picked = snapshot.assets[clarificationChoice];
        if (!baselineAsset || isSameAsset(picked, baselineAsset)) {
          defectAsset = null;
        } else {
          defectAsset = picked;
        }
        hasAmbiguousTarget = false;
      }

      if (!baselineAsset && !defectAsset) {
        return { attachments: [], requiredCount: 0, hasAmbiguousTarget: false, targetFormat: "single" };
      }

      if (baselineAsset && defectAsset) {
        var fmt = inferTargetFormat(defectAsset, snapshot, parsed);
        return {
          attachments: [
            {
              order: 1,
              assetId: baselineAsset.id,
              asset: baselineAsset,
              role: baselineInfo.isApproved ? "approved" : "original",
              label: baselineInfo.isApproved ? "승인본 기준 그림" : "원본 기준 그림",
              required: true
            },
            {
              order: 2,
              assetId: defectAsset.id,
              asset: defectAsset,
              role: "defect",
              label: fmt === "sheet" ? "수정할 스프라이트 시트" : "수정할 프레임 그림",
              required: true
            }
          ],
          requiredCount: 2,
          hasAmbiguousTarget: false,
          targetFormat: fmt
        };
      }

      var soleAsset = defectAsset || baselineAsset;
      var soleIsApproved = Boolean(!defectAsset && baselineInfo && baselineInfo.isApproved);
      var soleIsOriginal = Boolean(!defectAsset && snapshot.originalAssetId && soleAsset.id === snapshot.originalAssetId);
      var soleRole = defectAsset ? "defect" : soleIsApproved ? "approved" : "original";
      var soleLabel;
      if (soleIsApproved && soleIsOriginal) {
        soleLabel = "원본 겸 승인본 기준 그림";
      } else if (soleIsApproved) {
        soleLabel = "승인본 기준 그림";
      } else if (defectAsset) {
        soleLabel = "수정할 그림";
      } else {
        soleLabel = "원본 원화";
      }

      return {
        attachments: [
          {
            order: 1,
            assetId: soleAsset.id,
            asset: soleAsset,
            role: soleRole,
            label: soleLabel,
            required: true
          }
        ],
        requiredCount: 1,
        hasAmbiguousTarget: hasAmbiguousTarget,
        targetFormat: inferTargetFormat(soleAsset, snapshot, parsed)
      };
    }

    // base_design, idle, walk
    if (!baselineAsset) {
      return { attachments: [], requiredCount: 0, hasAmbiguousTarget: false, targetFormat: "single" };
    }

    var isBoth = Boolean(baselineInfo.isApproved && snapshot.originalAssetId && baselineAsset.id === snapshot.originalAssetId);
    return {
      attachments: [
        {
          order: 1,
          assetId: baselineAsset.id,
          asset: baselineAsset,
          role: baselineInfo.isApproved ? "approved" : "original",
          label: isBoth
            ? "원본 겸 승인본 기준 그림"
            : baselineInfo.isApproved
              ? "승인본 기준 그림"
              : "원본 원화",
          required: true
        }
      ],
      requiredCount: 1,
      hasAmbiguousTarget: false,
      targetFormat: "single"
    };
  }

  /**
   * Resolve precedence, eliminate contradictions, and build a structured prompt plan.
   */
  function resolvePlan(snapshot, parsed) {
    var snap = snapshot || {};
    var last = snap.lastTask || null;
    var project = parseProjectContext(snap.projectContext);
    var origDescParsed = snap.originalDescription
      ? parser.parseRequest(snap.originalDescription, { hasImage: false, hasOriginalDesc: true })
      : null;

    var intent = parsed.intent;
    // Detect bare action without any design
    var hasAnyAsset = Boolean(snap.assetOrder && snap.assetOrder.length > 0);
    var hasOrigDesc = Boolean(snap.originalDescription && snap.originalDescription.trim());
    if (parsed.needsDesignInput && !hasAnyAsset && !hasOrigDesc && intent !== "game_diagnosis" && intent !== "method_advice") {
      return {
        status: "NEEDS_DESIGN",
        intent: intent,
        message: "먼저 캐릭터 원화를 넣거나, 원하는 모습을 한 줄로 적어 주세요. 그다음 동작이나 수정 지시문을 만들어 드릴게요.",
        attachments: [],
        requiredAttachmentCount: 0,
        rules: [],
        facts: {
          confirmed: [],
          measured: [],
          proposals: [],
          unknowns: []
        },
        clarification: null,
        taskSummary: null
      };
    }

    var attachmentPlan = planAttachments(snap, intent, parsed, snap.clarificationChoice);

    // Build clarification if ambiguous multiple targets exist during local_edit
    var clarification = null;
    if (attachmentPlan.hasAmbiguousTarget) {
      var baselineInfo = pickBaselineAsset(snap);
      var baselineAsset = baselineInfo ? baselineInfo.asset : null;
      var candidates = (snap.candidateAssetIds || [])
        .map(function (id) { return snap.assets[id]; })
        .filter(function (a) { return a && (!baselineAsset || !isSameAsset(a, baselineAsset)); });
      clarification = {
        question: "수정할 대상 그림이 여러 장 있어요. 어느 그림을 고칠지 골라 주세요.",
        options: candidates.map(function (a, idx) {
          return {
            assetId: a.id,
            label: "후보 " + (idx + 1) + " · " + a.displayName
          };
        })
      };
    }

    // Precedence merge for frame / hand / part
    var frameIndex = null;
    var handSide = null;
    var part = null;
    var symptom = parsed.symptom || null;

    if (intent === "local_edit") {
      if (parsed.frameIndex !== null) {
        frameIndex = parsed.frameIndex;
      } else if (parsed.isFollowUpShorthand && last && last.frameIndex !== null) {
        frameIndex = last.frameIndex;
      } else if (!parsed.isPartOverride && !parsed.scopedEdit && last && last.intent === "local_edit" && last.frameIndex !== null) {
        frameIndex = last.frameIndex;
      }

      if (parsed.handSide !== null) {
        // Explicit new hand side replaces prior hand side completely
        handSide = parsed.handSide;
        part = parsed.part || (parsed.handSide === "left" ? "왼손" : "오른손");
      } else if (parsed.part !== null) {
        part = parsed.part;
        handSide = null;
      } else if (parsed.scopedEdit) {
        part = parsed.scopedEdit.target;
        handSide = null;
      } else if (last && last.intent === "local_edit") {
        // Inherit only when current text gave no part/hand override
        handSide = last.handSide || null;
        part = last.part || null;
      }
    } else if (intent === "game_diagnosis") {
      frameIndex = parsed.frameIndex !== null
        ? parsed.frameIndex
        : last && last.frameIndex !== null
          ? last.frameIndex
          : null;
      handSide = parsed.handSide !== null
        ? parsed.handSide
        : last && last.handSide !== null
          ? last.handSide
          : null;
      part = parsed.part !== null
        ? parsed.part
        : handSide
          ? (handSide === "left" ? "왼손" : "오른손")
          : last && last.part
            ? last.part
            : null;
      symptom = parsed.symptom || (last && last.symptom) || (part === "허벅지" ? "clip" : null);
    }

    // Precedence merge for walk / idle / character structure
    var weapon = null;
    if (parsed.weaponNegated) {
      // Explicit negation ("소총 없이", "맨손") kills any inherited weapon
      weapon = "none";
    } else if (parsed.weapon) {
      weapon = parsed.weapon;
    } else if (intent === "walk" || intent === "idle") {
      if (last && last.intent === intent && last.weapon && last.weapon !== "none" && !parsed.isReplacementOverride) {
        weapon = last.weapon;
      } else if (project.weapon && !project.weaponNegated) {
        weapon = project.weapon;
      } else if (origDescParsed && origDescParsed.weapon && !origDescParsed.weaponNegated) {
        weapon = origDescParsed.weapon;
      }
    }

    var frameCount = null;
    if (intent === "walk") {
      if (parsed.frameCount !== null) {
        frameCount = parsed.frameCount;
      } else if (last && last.intent === "walk" && last.frameCount && !parsed.negatedFrameCount) {
        frameCount = last.frameCount;
      }
    }

    var bodyType =
      parsed.bodyType ||
      (last && last.bodyType) ||
      project.bodyType ||
      (origDescParsed && origDescParsed.bodyType) ||
      null;

    // Ensure floating NEVER coexists with biped walk assumptions
    if (bodyType === "floating" && intent === "walk") {
      // Floating character overrides biped legs
    }

    var viewpoint =
      parsed.viewpoint ||
      project.viewpoint ||
      (last && last.viewpoint) ||
      (origDescParsed && origDescParsed.viewpoint) ||
      null;

    var traits = {
      asymmetric: Boolean(parsed.traits.asymmetric || (origDescParsed && origDescParsed.traits.asymmetric)),
      cape: Boolean(parsed.traits.cape || (last && last.traits && last.traits.cape) || (origDescParsed && origDescParsed.traits.cape)),
      yellowBgDetail: Boolean(parsed.traits.yellowBgDetail || (origDescParsed && origDescParsed.traits.yellowBgDetail)),
      sameColorBgDetail: Boolean(parsed.traits.sameColorBgDetail || (origDescParsed && origDescParsed.traits.sameColorBgDetail)),
      thinParts: Boolean(parsed.traits.thinParts || (origDescParsed && origDescParsed.traits.thinParts)),
      stylized: Boolean(parsed.traits.stylized || (origDescParsed && origDescParsed.traits.stylized)),
      pixelArt: Boolean(parsed.traits.pixelArt || (origDescParsed && origDescParsed.traits.pixelArt)),
      unseenBackMention: Boolean(parsed.traits.unseenBackMention),
      backgroundProvided: Boolean(parsed.traits.backgroundProvided || project.backgroundProvided)
    };

    var slotInfo = {
      slotCount: parsed.slotInfo.slotCount || project.slotInfo.slotCount || null,
      hasMultiSlotSwap: Boolean(parsed.slotInfo.hasMultiSlotSwap || project.slotInfo.hasMultiSlotSwap),
      hasFixedGear: Boolean(parsed.slotInfo.hasFixedGear || project.slotInfo.hasFixedGear),
      hasSwappableArm: Boolean(parsed.slotInfo.hasSwappableArm || project.slotInfo.hasSwappableArm)
    };

    var equipUsage = parsed.equipUsage || snap.equipUsage || "3d";
    var hasEquipContext = Boolean(project.rawSlotCount || project.rawEquipmentNote);
    var missingFrontReference = Boolean(attachmentPlan.missingFrontReference);
    var customizableSignal = detectCustomizableCharacter(snap, parsed.rawText);

    // Build explicit rule flags with contradiction elimination
    var rules = [];
    if (intent === "game_diagnosis") {
      rules.push("no_image_generation");
      rules.push("engine_diagnosis_only");
      if (symptom === "clip") rules.push("check_occlusion_and_draw_order");
      if (symptom === "flip") rules.push("check_flip_generic_no_guess");
      rules.push("no_unverified_settings_claim");
    } else if (intent === "pose_3d_front") {
      rules.push("pose_3d_front_orthographic_apose");
      if (attachmentPlan.requiredCount > 0) {
        rules.push("require_attachment_abort");
        rules.push("image_text_as_design_only");
        rules.push("preserve_reference_for_3d_repose");
      } else {
        rules.push("text_only_3d_front");
      }
    } else if (intent === "pose_3d_multiview") {
      rules.push("pose_3d_multiview_side_back");
      if (attachmentPlan.requiredCount > 0) {
        rules.push("require_attachment_abort");
        rules.push("image_text_as_design_only");
      } else {
        rules.push("multiview_reference_missing");
      }
    } else if (intent === "standalone_equip") {
      rules.push("standalone_equip_isolated_item");
      if (equipUsage === "2d") {
        rules.push("equip_target_2d_overlay");
      } else {
        rules.push("equip_target_3d_glb");
      }
      if (hasEquipContext) {
        rules.push("equip_project_slot_context");
      }
      if (attachmentPlan.requiredCount > 0) {
        rules.push("require_attachment_abort");
        rules.push("image_text_as_design_only");
      }
    } else if (intent === "method_advice") {
      if (attachmentPlan.requiredCount > 0) rules.push("require_attachment_abort");
      if (slotInfo.hasMultiSlotSwap) {
        rules.push("separate_fixed_vs_swappable_slots");
        rules.push("compare_2d_vs_3d_to_2d");
        rules.push("minimal_pilot_first");
      }
      rules.push("project_scope_isolated");
      rules.push("no_unverified_claims");
    } else if (intent === "local_edit") {
      if (attachmentPlan.requiredCount > 0) {
        rules.push("require_attachment_abort");
        rules.push("image_text_as_design_only");
      }
      if (parsed.scopedEdit) {
        rules.push("scoped_appearance_edit_lock");
      } else {
        rules.push("local_boundary_lock");
        if (handSide) {
          rules.push("anatomical_hand_trace");
          rules.push("no_mirror_opposite_hand");
        }
        rules.push("safe_stop_if_no_local_edit");
      }
      if (traits.yellowBgDetail || traits.sameColorBgDetail) {
        rules.push("protect_same_color_bg_and_thin_details");
      }
    } else if (intent === "walk") {
      if (attachmentPlan.requiredCount > 0) {
        rules.push("require_attachment_abort");
        rules.push("image_text_as_design_only");
      }
      if (bodyType === "floating") {
        rules.push("floating_movement_no_legs");
      } else if (bodyType === "quadruped_or_multileg") {
        rules.push("multileg_movement_no_humanoid_force");
      } else {
        if (viewpoint === "side" && frameCount === 6 && (bodyType === "biped" || bodyType === "biped_robot" || !bodyType)) {
          rules.push("biped_side_6frame_cycle");
        } else if (viewpoint === "side" && frameCount && frameCount !== 6) {
          rules.push("biped_side_custom_frame_cycle");
        } else {
          rules.push("conditional_walk_observe_first");
        }
      }

      if (weapon === "two_handed_rifle" || weapon === "two_handed_other") {
        rules.push("two_handed_grip_priority");
        // Strictly DO NOT add free_arm_swing when holding two-handed weapon!
      } else if (weapon === "held_item") {
        rules.push("held_item_contact_priority");
      } else if (bodyType !== "floating" && bodyType !== "quadruped_or_multileg") {
        rules.push("free_arm_swing_opposite");
      }

      if (traits.cape) rules.push("cape_follow_through");
      rules.push("loop_no_duplicate_first_frame");
      rules.push("preserve_design_and_direction");
      if (traits.yellowBgDetail || traits.sameColorBgDetail) {
        rules.push("protect_same_color_bg_and_thin_details");
      }
    } else if (intent === "idle") {
      if (attachmentPlan.requiredCount > 0) {
        rules.push("require_attachment_abort");
        rules.push("image_text_as_design_only");
      }
      if (bodyType === "floating") {
        rules.push("floating_idle_rhythm");
      } else {
        rules.push("grounded_idle_rhythm");
      }
      if (traits.cape) rules.push("cape_follow_through");
      rules.push("preserve_design_and_direction");
    } else {
      // base_design
      if (attachmentPlan.requiredCount > 0) {
        rules.push("require_attachment_abort");
        rules.push("image_text_as_design_only");
        rules.push("check_baseline_usability_first");
        rules.push("preserve_visible_traits_and_asymmetry");
        rules.push("mark_unseen_back_unknown");
      } else {
        rules.push("text_only_base_design");
      }
      if (traits.yellowBgDetail || traits.sameColorBgDetail) {
        rules.push("protect_same_color_bg_and_thin_details");
      }
      if (bodyType === "non_humanoid" || bodyType === "robot" || traits.stylized) {
        rules.push("no_invented_human_face_or_joints");
      }
      if (bodyType === "floating") {
        rules.push("floating_structure_preserve");
      }
    }

    // Background contrast honesty guard (T12)
    if (!traits.backgroundProvided && intent !== "game_diagnosis") {
      rules.push("background_contrast_unverified");
    }

    // Build transparent facts ledger (confirmed / measured / proposals / unknowns)
    var confirmed = [];
    var measured = [];
    var proposals = [];
    var unknowns = [];

    if (snap.originalDescription) {
      confirmed.push("초기 외형 설명");
    }
    if (frameIndex !== null) confirmed.push(frameIndex + "번 프레임");
    if (frameCount !== null) confirmed.push(frameCount + "장 구성");
    if (weapon === "none") confirmed.push("장비 없음(맨손)");
    else if (weapon === "two_handed_rifle") confirmed.push("양손 소총 파지");
    else if (weapon === "two_handed_other") confirmed.push("양손 장비 파지");
    if (part) confirmed.push("대상 부위: " + part);
    if (bodyType === "floating") confirmed.push("부유 구조");
    if (bodyType === "biped" || bodyType === "biped_robot") confirmed.push("두 발 구조");
    if (viewpoint === "side") confirmed.push("측면 시점");
    if (viewpoint === "front") confirmed.push("앞모습 시점");
    if (viewpoint === "quarter") confirmed.push("쿼터뷰 시점");
    if (slotInfo.slotCount) confirmed.push("신체 슬롯 " + slotInfo.slotCount + "개");
    if (intent === "standalone_equip") {
      confirmed.push(equipUsage === "2d" ? "장비 용도: 2D 오버레이용" : "장비 용도: 3D 생성용 (.glb)");
      if (project.rawSlotCount && !slotInfo.slotCount) confirmed.push("슬롯 정보: " + project.rawSlotCount);
      if (project.rawEquipmentNote) confirmed.push("장비 메모: " + project.rawEquipmentNote);
    }
    if (project.rawViewpoint || project.rawSlotCount || project.rawEquipmentNote) {
      confirmed.push("선택 프로젝트 조건 반영");
    }

    attachmentPlan.attachments.forEach(function (att) {
      var a = att.asset;
      if (!a) return;
      var dimText = a.width && a.height
        ? "캔버스 " + a.width + "×" + a.height + "px (게임 1프레임 규격과 별개)"
        : "크기 미확인";
      var alphaText;
      if (a.alpha && a.alpha.status === "INSPECTED") {
        var bits = [];
        bits.push(a.hasAlphaChannel === true ? "알파 채널 있음" : a.hasAlphaChannel === false ? "알파 채널 없음" : "알파 채널 미확인");
        bits.push(a.alpha.hasFullyTransparent ? "완전 투명 픽셀 있음" : "완전 투명 픽셀 없음");
        bits.push(a.alpha.hasSemiTransparent ? "반투명 픽셀 있음" : "반투명 픽셀 없음");
        alphaText = bits.join(" · ");
      } else {
        alphaText = a.hasAlphaChannel === true
          ? "알파 채널 있음 · 픽셀 투명도 미검사"
          : a.hasAlphaChannel === false
            ? "알파 채널 없음 · 픽셀 투명도 미검사"
            : "투명도 미검사";
      }
      measured.push(att.label + ": " + dimText + " / " + alphaText);
    });

    if (attachmentPlan.requiredCount > 0 && intent !== "game_diagnosis") {
      unknowns.push("원화 내부 외형·장비·관절·손 방향 (수신 AI가 직접 확인)");
    }
    if (!traits.backgroundProvided && intent !== "game_diagnosis") {
      unknowns.push("실제 게임 배경과의 시인성·대비 (배경 미제공)");
    }
    if (intent === "base_design" && attachmentPlan.requiredCount > 0 && (viewpoint === "front" || !viewpoint)) {
      unknowns.push("보이지 않는 뒷면·가려진 부위");
    }
    if (intent === "pose_3d_multiview" && missingFrontReference) {
      unknowns.push("정면 A-포즈 기준 그림 미첨부(첨부 권장)");
    }
    if (intent === "game_diagnosis") {
      unknowns.push("실제 게임 엔진 설정값 및 렌더링 파이프라인 상태");
    }

    if (intent === "walk" && !frameCount) {
      proposals.push("동작에 적합한 프레임 수를 수신 AI가 제안");
    }
    if (intent === "method_advice" && slotInfo.hasMultiSlotSwap) {
      proposals.push("기본 몸체 1개 + 고정 장비 1개 + 교체형 팔 1개 최소 시험 우선");
    }
    if (customizableSignal.detected && intent !== "game_diagnosis" && intent !== "standalone_equip") {
      proposals.push("교체형 캐릭터 감지(" + customizableSignal.summary + ") — 에셋 가공 탭에서 '장비·복장 교체형' 모드 사용 권장");
    }

    var taskSummary = {
      intent: intent,
      frameIndex: frameIndex,
      frameCount: frameCount,
      weapon: weapon,
      handSide: handSide,
      part: part,
      bodyType: bodyType,
      viewpoint: viewpoint,
      symptom: symptom,
      equipUsage: equipUsage,
      traits: {
        cape: traits.cape,
        asymmetric: traits.asymmetric,
        pixelArt: traits.pixelArt,
        stylized: traits.stylized
      },
      initialDescription: parsed.isCharacterDescriptionCandidate ? parsed.rawText : null
    };

    return {
      status: "READY",
      intent: intent,
      parsed: parsed,
      attachments: attachmentPlan.attachments,
      requiredAttachmentCount: attachmentPlan.requiredCount,
      targetFormat: attachmentPlan.targetFormat,
      frameIndex: frameIndex,
      frameCount: frameCount,
      weapon: weapon,
      handSide: handSide,
      part: part,
      scopedEdit: parsed.scopedEdit || null,
      bodyType: bodyType,
      viewpoint: viewpoint,
      slotInfo: slotInfo,
      traits: traits,
      symptom: symptom,
      equipUsage: equipUsage,
      customizableSignal: customizableSignal,
      missingFrontReference: missingFrontReference,
      project: project,
      originalDescription: snap.originalDescription || "",
      rules: rules,
      facts: {
        confirmed: confirmed,
        measured: measured,
        proposals: proposals,
        unknowns: unknowns
      },
      clarification: clarification,
      taskSummary: taskSummary
    };
  }

  return {
    resolvePlan: resolvePlan,
    detectCustomizableCharacter: detectCustomizableCharacter
  };
});
