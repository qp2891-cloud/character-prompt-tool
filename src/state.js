(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.state = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";

  var MAX_UNDO = 30;
  var ASSET_ROLES = ["original", "approved", "candidate", "defect"];
  var ALLOWED_MODES = [
    "auto",
    "base_design",
    "idle",
    "walk",
    "local_edit",
    "game_diagnosis",
    "method_advice",
    "pose_3d_front",
    "pose_3d_multiview",
    "standalone_equip"
  ];

  function deepClone(obj) {
    if (obj === null || typeof obj !== "object") return obj;
    if (Array.isArray(obj)) {
      return obj.map(deepClone);
    }
    var out = {};
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      out[k] = deepClone(obj[k]);
    }
    return out;
  }

  function createEmptySnapshot(sessionId) {
    return {
      sessionId: sessionId || 1,
      nextAssetNum: 1,
      assets: {},
      assetOrder: [],
      originalAssetId: null,
      originalDescription: "",
      approvedAssetId: null,
      candidateAssetIds: [],
      defectTargetAssetId: null,
      defectFrameSpec: null, // { type: "single" | "sheet", frameIndex: number | null, totalFrames: number | null }
      activeMode: "auto", // auto | base_design | idle | walk | local_edit | game_diagnosis | method_advice | pose_3d_front | pose_3d_multiview | standalone_equip
      characterRole: "fixed", // "fixed" | "customizable"
      equipUsage: "3d", // "3d" | "2d"
      currentInputText: "",
      projectContext: {
        viewpoint: "",
        slotCount: "",
        equipmentNote: "",
        backgroundProvided: false,
        notes: ""
      },
      lastTask: null,
      clarificationChoice: null
    };
  }

  function createStore() {
    var sessionCounter = 1;
    var state = createEmptySnapshot(sessionCounter);
    var undoStack = [];
    var uploadSeq = 0;
    var listeners = [];

    function emit() {
      var snap = getSnapshot();
      for (var i = 0; i < listeners.length; i++) {
        listeners[i](snap);
      }
    }

    function pushUndo() {
      undoStack.push(deepClone(state));
      if (undoStack.length > MAX_UNDO) {
        undoStack.shift();
      }
    }

    function getSnapshot() {
      return deepClone(state);
    }

    function getSessionId() {
      return state.sessionId;
    }

    function nextUploadSeq() {
      uploadSeq += 1;
      return uploadSeq;
    }

    function isCurrentUpload(seq, sessionId) {
      return seq === uploadSeq && sessionId === state.sessionId;
    }

    function canUndo() {
      return undoStack.length > 0;
    }

    function subscribe(fn) {
      listeners.push(fn);
      return function () {
        var idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    }

    function removeFromArray(arr, id) {
      var idx = arr.indexOf(id);
      if (idx >= 0) arr.splice(idx, 1);
    }

    function addAsset(meta, preferredRole) {
      pushUndo();
      var id = "asset-" + state.nextAssetNum++;
      var record = {
        id: id,
        displayName: meta.displayName || "image",
        contentHash: meta.contentHash || "",
        mime: meta.mime || "image/png",
        format: meta.format || "PNG",
        byteSize: meta.byteSize || 0,
        width: meta.width || 0,
        height: meta.height || 0,
        hasAlphaChannel: typeof meta.hasAlphaChannel === "boolean" ? meta.hasAlphaChannel : null,
        alpha: deepClone(
          meta.alpha || {
            status: "UNINSPECTED",
            hasFullyTransparent: null,
            hasSemiTransparent: null,
            isAllOpaque: null
          }
        ),
        previewUrl: meta.previewUrl || "",
        addedAt: Date.now()
      };

      state.assets[id] = record;
      state.assetOrder.push(id);

      var role = preferredRole;
      if (!role || ASSET_ROLES.indexOf(role) === -1) {
        if (!state.originalAssetId) {
          role = "original";
        } else if (state.activeMode === "local_edit") {
          role = "defect";
        } else {
          role = "candidate";
        }
      }

      if (role === "original") {
        // Keep previous baseline intact only when explicitly changing role;
        // if no original existed yet, set it. If user replaces original before approval, update original pointer.
        if (state.originalAssetId && state.originalAssetId !== id) {
          if (state.candidateAssetIds.indexOf(state.originalAssetId) === -1 && state.approvedAssetId !== state.originalAssetId && state.defectTargetAssetId !== state.originalAssetId) {
            state.candidateAssetIds.push(state.originalAssetId);
          }
        }
        state.originalAssetId = id;
        // Note: NEVER automatically replace approvedAssetId when uploading a new image.
      } else if (role === "approved") {
        state.approvedAssetId = id;
        if (!state.originalAssetId) {
          state.originalAssetId = id;
        }
      } else if (role === "defect") {
        state.defectTargetAssetId = id;
        // Also keep in candidate history so user can promote later if desired.
        if (state.candidateAssetIds.indexOf(id) === -1) {
          state.candidateAssetIds.push(id);
        }
      } else {
        if (state.candidateAssetIds.indexOf(id) === -1) {
          state.candidateAssetIds.push(id);
        }
      }

      // Clear stale clarification when image context changes.
      state.clarificationChoice = null;
      emit();
      return id;
    }

    function setAssetRole(assetId, role) {
      if (!state.assets[assetId] || ASSET_ROLES.indexOf(role) === -1) return false;
      pushUndo();

      if (role === "original") {
        state.originalAssetId = assetId;
        removeFromArray(state.candidateAssetIds, assetId);
        if (state.defectTargetAssetId === assetId) state.defectTargetAssetId = null;
      } else if (role === "approved") {
        state.approvedAssetId = assetId;
        if (!state.originalAssetId) {
          state.originalAssetId = assetId;
        }
        removeFromArray(state.candidateAssetIds, assetId);
        if (state.defectTargetAssetId === assetId) state.defectTargetAssetId = null;
      } else if (role === "defect") {
        state.defectTargetAssetId = assetId;
        if (state.approvedAssetId === assetId) state.approvedAssetId = null;
        if (state.candidateAssetIds.indexOf(assetId) === -1) {
          state.candidateAssetIds.push(assetId);
        }
      } else if (role === "candidate") {
        if (state.approvedAssetId === assetId) state.approvedAssetId = null;
        if (state.defectTargetAssetId === assetId) state.defectTargetAssetId = null;
        if (state.originalAssetId === assetId) state.originalAssetId = null;
        if (state.candidateAssetIds.indexOf(assetId) === -1) {
          state.candidateAssetIds.push(assetId);
        }
      }

      state.clarificationChoice = null;
      emit();
      return true;
    }

    function approveAsset(assetId) {
      var targetId = assetId || state.defectTargetAssetId || state.candidateAssetIds[state.candidateAssetIds.length - 1] || state.originalAssetId;
      if (!targetId || !state.assets[targetId]) return false;
      pushUndo();
      state.approvedAssetId = targetId;
      if (!state.originalAssetId) {
        state.originalAssetId = targetId;
      }
      removeFromArray(state.candidateAssetIds, targetId);
      if (state.defectTargetAssetId === targetId) {
        state.defectTargetAssetId = null;
      }
      emit();
      return true;
    }

    function removeAsset(assetId) {
      if (!state.assets[assetId]) return false;
      pushUndo();
      delete state.assets[assetId];
      removeFromArray(state.assetOrder, assetId);
      removeFromArray(state.candidateAssetIds, assetId);
      if (state.originalAssetId === assetId) state.originalAssetId = null;
      if (state.approvedAssetId === assetId) state.approvedAssetId = null;
      if (state.defectTargetAssetId === assetId) state.defectTargetAssetId = null;
      emit();
      return true;
    }

    function setInputText(text, recordUndo) {
      var next = typeof text === "string" ? text : "";
      if (next === state.currentInputText) return;
      if (recordUndo) {
        pushUndo();
      }
      state.currentInputText = next;
      // If user hasn't uploaded an image and enters text description on first turn, capture as initial description.
      if (!state.originalAssetId && !state.originalDescription && next.trim()) {
        // Keep originalDescription populated only when caller confirms via commitTask or explicit action.
      }
      emit();
    }

    function setMode(mode) {
      if (ALLOWED_MODES.indexOf(mode) === -1) return false;
      pushUndo();
      state.activeMode = mode;
      state.clarificationChoice = null;
      emit();
      return true;
    }

    function setEquipUsage(usage) {
      var normalized = usage === "2d" ? "2d" : "3d";
      if (state.equipUsage === normalized) return false;
      pushUndo();
      state.equipUsage = normalized;
      emit();
      return true;
    }

    function setCharacterRole(role) {
      var normalized = role === "customizable" ? "customizable" : "fixed";
      if (state.characterRole === normalized) return false;
      pushUndo();
      state.characterRole = normalized;
      emit();
      return true;
    }

    function hydrateSnapshot(saved) {
      if (!saved || typeof saved !== "object" || Array.isArray(saved)) return false;
      uploadSeq += 1;
      sessionCounter += 1;
      var fresh = createEmptySnapshot(sessionCounter);

      fresh.activeMode = ALLOWED_MODES.indexOf(saved.activeMode) !== -1 ? saved.activeMode : "auto";
      fresh.characterRole = saved.characterRole === "customizable" ? "customizable" : "fixed";
      fresh.equipUsage = saved.equipUsage === "2d" ? "2d" : "3d";
      fresh.currentInputText = typeof saved.currentInputText === "string" ? saved.currentInputText : "";
      fresh.originalDescription = typeof saved.originalDescription === "string" ? saved.originalDescription : "";
      if (saved.projectContext && typeof saved.projectContext === "object") {
        fresh.projectContext.viewpoint = typeof saved.projectContext.viewpoint === "string" ? saved.projectContext.viewpoint : "";
        fresh.projectContext.slotCount = typeof saved.projectContext.slotCount === "string" ? saved.projectContext.slotCount : "";
        fresh.projectContext.equipmentNote = typeof saved.projectContext.equipmentNote === "string" ? saved.projectContext.equipmentNote : "";
        fresh.projectContext.backgroundProvided = Boolean(saved.projectContext.backgroundProvided);
        fresh.projectContext.notes = typeof saved.projectContext.notes === "string" ? saved.projectContext.notes : "";
      }
      fresh.lastTask = saved.lastTask && typeof saved.lastTask === "object" ? deepClone(saved.lastTask) : null;
      fresh.defectFrameSpec = saved.defectFrameSpec && typeof saved.defectFrameSpec === "object" ? deepClone(saved.defectFrameSpec) : null;

      if (saved.assets && typeof saved.assets === "object" && Array.isArray(saved.assetOrder)) {
        var validAssets = {};
        var validOrder = [];
        for (var i = 0; i < saved.assetOrder.length; i++) {
          var id = saved.assetOrder[i];
          var rec = saved.assets[id];
          if (!rec || typeof rec !== "object" || typeof rec.previewUrl !== "string" || !rec.previewUrl) continue;
          validAssets[id] = deepClone(rec);
          validOrder.push(id);
        }
        fresh.assets = validAssets;
        fresh.assetOrder = validOrder;
        fresh.nextAssetNum = Math.max(Number(saved.nextAssetNum) || 1, validOrder.length + 1);
        fresh.originalAssetId = saved.originalAssetId && validAssets[saved.originalAssetId] ? saved.originalAssetId : null;
        fresh.approvedAssetId = saved.approvedAssetId && validAssets[saved.approvedAssetId] ? saved.approvedAssetId : null;
        fresh.defectTargetAssetId = saved.defectTargetAssetId && validAssets[saved.defectTargetAssetId] ? saved.defectTargetAssetId : null;
        fresh.candidateAssetIds = Array.isArray(saved.candidateAssetIds)
          ? saved.candidateAssetIds.filter(function (cid) { return Boolean(validAssets[cid]); })
          : [];
        fresh.clarificationChoice = saved.clarificationChoice && validAssets[saved.clarificationChoice] ? saved.clarificationChoice : null;
      }

      state = fresh;
      undoStack = [];
      emit();
      return true;
    }

    function setOriginalDescription(desc) {
      pushUndo();
      state.originalDescription = typeof desc === "string" ? desc.trim() : "";
      emit();
    }

    function updateProjectContext(patch) {
      if (!patch || typeof patch !== "object") return;
      pushUndo();
      var keys = ["viewpoint", "slotCount", "equipmentNote", "notes"];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (Object.prototype.hasOwnProperty.call(patch, k)) {
          state.projectContext[k] = typeof patch[k] === "string" ? patch[k].trim() : "";
        }
      }
      if (Object.prototype.hasOwnProperty.call(patch, "backgroundProvided")) {
        state.projectContext.backgroundProvided = Boolean(patch.backgroundProvided);
      }
      emit();
    }

    function setClarificationChoice(choice) {
      pushUndo();
      state.clarificationChoice = choice || null;
      emit();
    }

    function setDefectFrameSpec(spec) {
      pushUndo();
      state.defectFrameSpec = spec ? deepClone(spec) : null;
      emit();
    }

    function commitTask(summaryObj) {
      if (!summaryObj) return;
      state.lastTask = deepClone(summaryObj);
      if (
        !state.originalDescription &&
        summaryObj.initialDescription &&
        typeof summaryObj.initialDescription === "string"
      ) {
        state.originalDescription = summaryObj.initialDescription.trim();
      }
    }

    function undo() {
      if (undoStack.length === 0) return false;
      // Invalidate any pending async image decode so old work cannot overwrite undone state.
      uploadSeq += 1;
      state = undoStack.pop();
      emit();
      return true;
    }

    function resetCharacter() {
      uploadSeq += 1;
      sessionCounter += 1;
      state = createEmptySnapshot(sessionCounter);
      undoStack = [];
      emit();
      return state.sessionId;
    }

    return {
      ASSET_ROLES: ASSET_ROLES,
      getSnapshot: getSnapshot,
      getSessionId: getSessionId,
      nextUploadSeq: nextUploadSeq,
      isCurrentUpload: isCurrentUpload,
      canUndo: canUndo,
      subscribe: subscribe,
      addAsset: addAsset,
      setAssetRole: setAssetRole,
      approveAsset: approveAsset,
      removeAsset: removeAsset,
      setInputText: setInputText,
      setMode: setMode,
      setCharacterRole: setCharacterRole,
      setEquipUsage: setEquipUsage,
      hydrateSnapshot: hydrateSnapshot,
      setOriginalDescription: setOriginalDescription,
      updateProjectContext: updateProjectContext,
      setClarificationChoice: setClarificationChoice,
      setDefectFrameSpec: setDefectFrameSpec,
      commitTask: commitTask,
      undo: undo,
      resetCharacter: resetCharacter
    };
  }

  return {
    ASSET_ROLES: ASSET_ROLES,
    createStore: createStore
  };
});
