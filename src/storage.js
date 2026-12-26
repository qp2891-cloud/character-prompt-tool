(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.storage = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";

  var ENABLED_KEY = "cpt_v02_enabled";
  var DRAFT_KEY = "cpt_v02_draft";
  var MAX_SINGLE_PREVIEW_CHARS = 350000;
  var MAX_TOTAL_PREVIEW_CHARS = 900000;
  var SCHEMA_VERSION = 2;

  function resolveStorage(storageLike) {
    if (storageLike) return storageLike;
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage;
      }
      if (typeof globalThis !== "undefined" && globalThis.localStorage) {
        return globalThis.localStorage;
      }
    } catch (_err) {
      return null;
    }
    return null;
  }

  function isEnabled(storageLike) {
    var store = resolveStorage(storageLike);
    if (!store) return false;
    try {
      return store.getItem(ENABLED_KEY) === "1";
    } catch (_err) {
      return false;
    }
  }

  function clearDraft(storageLike) {
    var store = resolveStorage(storageLike);
    if (!store) return;
    try {
      store.removeItem(DRAFT_KEY);
    } catch (_err) {
      // Ignore storage removal errors in restricted environments.
    }
  }

  function disableAndClear(storageLike) {
    var store = resolveStorage(storageLike);
    if (!store) return;
    try {
      store.removeItem(DRAFT_KEY);
    } catch (_err) {
      // Ignore
    }
    try {
      store.removeItem(ENABLED_KEY);
    } catch (_err) {
      // Ignore
    }
  }

  function setEnabled(enabled, storageLike) {
    var store = resolveStorage(storageLike);
    if (!enabled) {
      disableAndClear(store);
      return { enabled: false, ok: true };
    }
    if (!store) {
      return { enabled: false, ok: false, reason: "UNAVAILABLE" };
    }
    try {
      store.setItem(ENABLED_KEY, "1");
      return { enabled: true, ok: true };
    } catch (_err) {
      return { enabled: false, ok: false, reason: "WRITE_FAILED" };
    }
  }

  function buildTextOnlyPayload(snapshot, imagesOmitted) {
    var ctx = snapshot && snapshot.projectContext ? snapshot.projectContext : {};
    return {
      schemaVersion: SCHEMA_VERSION,
      savedAt: Date.now(),
      imagesOmittedDueToQuota: Boolean(imagesOmitted),
      activeMode: snapshot.activeMode || "auto",
      characterRole: snapshot.characterRole === "customizable" ? "customizable" : "fixed",
      equipUsage: snapshot.equipUsage === "2d" ? "2d" : "3d",
      currentInputText: typeof snapshot.currentInputText === "string" ? snapshot.currentInputText : "",
      originalDescription: typeof snapshot.originalDescription === "string" ? snapshot.originalDescription : "",
      projectContext: {
        viewpoint: typeof ctx.viewpoint === "string" ? ctx.viewpoint : "",
        slotCount: typeof ctx.slotCount === "string" ? ctx.slotCount : "",
        equipmentNote: typeof ctx.equipmentNote === "string" ? ctx.equipmentNote : "",
        backgroundProvided: Boolean(ctx.backgroundProvided),
        notes: typeof ctx.notes === "string" ? ctx.notes : ""
      },
      lastTask: snapshot.lastTask || null,
      defectFrameSpec: snapshot.defectFrameSpec || null,
      clarificationChoice: null,
      nextAssetNum: 1,
      assetOrder: [],
      assets: {},
      originalAssetId: null,
      approvedAssetId: null,
      candidateAssetIds: [],
      defectTargetAssetId: null
    };
  }

  function buildFullPayload(snapshot) {
    var payload = buildTextOnlyPayload(snapshot, false);
    var srcOrder = Array.isArray(snapshot.assetOrder) ? snapshot.assetOrder : [];
    var srcAssets = snapshot.assets && typeof snapshot.assets === "object" ? snapshot.assets : {};
    var keptAssets = {};
    var keptOrder = [];
    var totalPreviewChars = 0;
    var imagesOmitted = false;

    for (var i = 0; i < srcOrder.length; i++) {
      var id = srcOrder[i];
      var a = srcAssets[id];
      if (!a || typeof a !== "object") continue;
      var preview = typeof a.previewUrl === "string" ? a.previewUrl : "";
      if (!preview) {
        imagesOmitted = true;
        continue;
      }
      if (preview.length > MAX_SINGLE_PREVIEW_CHARS || totalPreviewChars + preview.length > MAX_TOTAL_PREVIEW_CHARS) {
        imagesOmitted = true;
        continue;
      }
      totalPreviewChars += preview.length;
      keptAssets[id] = {
        id: id,
        displayName: a.displayName || "image",
        contentHash: a.contentHash || "",
        mime: a.mime || "image/png",
        format: a.format || "PNG",
        byteSize: Number(a.byteSize) || 0,
        width: Number(a.width) || 0,
        height: Number(a.height) || 0,
        hasAlphaChannel: typeof a.hasAlphaChannel === "boolean" ? a.hasAlphaChannel : null,
        alpha: a.alpha || { status: "UNINSPECTED", hasFullyTransparent: null, hasSemiTransparent: null, isAllOpaque: null },
        previewUrl: preview,
        addedAt: Number(a.addedAt) || Date.now()
      };
      keptOrder.push(id);
    }

    var filterId = function (id) {
      return id && keptAssets[id] ? id : null;
    };

    payload.assets = keptAssets;
    payload.assetOrder = keptOrder;
    payload.nextAssetNum = Math.max(Number(snapshot.nextAssetNum) || 1, keptOrder.length + 1);
    payload.originalAssetId = filterId(snapshot.originalAssetId);
    payload.approvedAssetId = filterId(snapshot.approvedAssetId);
    payload.defectTargetAssetId = filterId(snapshot.defectTargetAssetId);
    payload.candidateAssetIds = Array.isArray(snapshot.candidateAssetIds)
      ? snapshot.candidateAssetIds.filter(function (id) { return Boolean(keptAssets[id]); })
      : [];
    payload.clarificationChoice = filterId(snapshot.clarificationChoice);
    payload.imagesOmittedDueToQuota = imagesOmitted;

    return { payload: payload, imagesOmitted: imagesOmitted };
  }

  function saveSnapshot(snapshot, storageLike) {
    var store = resolveStorage(storageLike);
    if (!store || !isEnabled(store)) {
      return { saved: false, imagesOmitted: false, reason: "DISABLED" };
    }

    var built = buildFullPayload(snapshot || {});
    try {
      store.setItem(DRAFT_KEY, JSON.stringify(built.payload));
      return {
        saved: true,
        imagesOmitted: built.imagesOmitted,
        reason: built.imagesOmitted ? "IMAGE_SIZE_LIMIT" : "OK"
      };
    } catch (_quotaErr) {
      // Fallback: strip all images and persist text + settings only. Never throw.
      var fallbackPayload = buildTextOnlyPayload(snapshot || {}, true);
      try {
        store.setItem(DRAFT_KEY, JSON.stringify(fallbackPayload));
        return {
          saved: true,
          imagesOmitted: true,
          reason: "QUOTA_EXCEEDED"
        };
      } catch (_fatalErr) {
        return {
          saved: false,
          imagesOmitted: true,
          reason: "WRITE_FAILED"
        };
      }
    }
  }

  function loadSnapshot(storageLike) {
    var store = resolveStorage(storageLike);
    if (!store || !isEnabled(store)) return null;
    try {
      var raw = store.getItem(DRAFT_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        clearDraft(store);
        return null;
      }
      return parsed;
    } catch (_err) {
      clearDraft(store);
      return null;
    }
  }

  return {
    ENABLED_KEY: ENABLED_KEY,
    DRAFT_KEY: DRAFT_KEY,
    MAX_SINGLE_PREVIEW_CHARS: MAX_SINGLE_PREVIEW_CHARS,
    MAX_TOTAL_PREVIEW_CHARS: MAX_TOTAL_PREVIEW_CHARS,
    isEnabled: isEnabled,
    setEnabled: setEnabled,
    saveSnapshot: saveSnapshot,
    loadSnapshot: loadSnapshot,
    clearDraft: clearDraft,
    disableAndClear: disableAndClear
  };
});
