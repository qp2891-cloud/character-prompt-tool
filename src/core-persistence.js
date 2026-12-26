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
    root.CPT.core.persistence = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function (manifest) {
  "use strict";

  var WORKBENCH_KEY = "cpt_v10_workbench";
  var CHECKPOINTS_KEY = "cpt_v10_checkpoints";
  var MAX_CHECKPOINTS = 15;
  var DEFAULT_DEBOUNCE_MS = 1000;

  function resolveStorage(storageLike) {
    if (storageLike) return storageLike;
    try {
      if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
      if (typeof globalThis !== "undefined" && globalThis.localStorage) return globalThis.localStorage;
    } catch (_err) {
      return null;
    }
    return null;
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function formatTimeHHMMSS(dateOrMs) {
    var d = dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs || Date.now());
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }

  function isQuotaError(err) {
    if (!err) return false;
    var name = String(err.name || "");
    var code = Number(err.code);
    return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" || code === 22 || code === 1014;
  }

  function cloneProject(project, stripBinaries) {
    if (manifest && typeof manifest.normalizeProject === "function") {
      return manifest.normalizeProject(JSON.parse(JSON.stringify(project || {})), { stripBinaries: Boolean(stripBinaries) });
    }
    return JSON.parse(JSON.stringify(project || {}));
  }

  function buildAutoMemo(project) {
    var p = project || {};
    var stMeta = manifest && typeof manifest.getStationMeta === "function"
      ? manifest.getStationMeta(p.activeStation)
      : { shortLabel: p.activeStation || "작업" };
    var name = (p.meta && p.meta.name) ? p.meta.name : "프로젝트";
    return name + " · " + stMeta.shortLabel + " 스냅샷";
  }

  function createPersistenceManager(options) {
    var opts = options || {};
    var getStorage = function () { return resolveStorage(opts.storage); };
    var isAutoSaveEnabled = typeof opts.isAutoSaveEnabled === "function"
      ? opts.isAutoSaveEnabled
      : function () { return false; };
    var debounceMs = Number.isFinite(opts.debounceMs) ? opts.debounceMs : DEFAULT_DEBOUNCE_MS;
    var onStateChange = typeof opts.onStateChange === "function" ? opts.onStateChange : function () {};

    var dirty = false;
    var lastSavedAt = null;
    var quotaWarning = false;
    var timerId = null;
    var memoryCheckpoints = [];

    function emit() {
      onStateChange(getState());
    }

    function getState() {
      return {
        dirty: dirty,
        lastSavedAt: lastSavedAt,
        lastSavedText: lastSavedAt ? formatTimeHHMMSS(lastSavedAt) : "",
        quotaWarning: quotaWarning
      };
    }

    function writeWithFallback(store, key, project) {
      var fullPayload = cloneProject(project, false);
      try {
        store.setItem(key, JSON.stringify(fullPayload));
        return { ok: true, stripped: false };
      } catch (err) {
        if (!isQuotaError(err)) {
          return { ok: false, stripped: false, reason: "WRITE_FAILED" };
        }
        try {
          var metaOnly = cloneProject(project, true);
          store.setItem(key, JSON.stringify(metaOnly));
          return { ok: true, stripped: true };
        } catch (_err2) {
          return { ok: false, stripped: true, reason: "QUOTA_EXCEEDED" };
        }
      }
    }

    function readCheckpointsArray() {
      var store = getStorage();
      if (!store || !isAutoSaveEnabled()) {
        return memoryCheckpoints.slice();
      }
      try {
        var raw = store.getItem(CHECKPOINTS_KEY);
        if (!raw) return memoryCheckpoints.slice();
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          memoryCheckpoints = parsed;
          return parsed.slice();
        }
      } catch (_err) {
        // Fallback to in-memory copy
      }
      return memoryCheckpoints.slice();
    }

    function persistCheckpointsArray(list) {
      memoryCheckpoints = list.slice(0, MAX_CHECKPOINTS);
      var store = getStorage();
      if (!store || !isAutoSaveEnabled()) {
        return { ok: true, stored: "memory" };
      }
      try {
        store.setItem(CHECKPOINTS_KEY, JSON.stringify(memoryCheckpoints));
        return { ok: true, stored: "localStorage" };
      } catch (err) {
        if (isQuotaError(err)) {
          var stripped = memoryCheckpoints.map(function (cp) {
            return {
              id: cp.id,
              timestamp: cp.timestamp,
              timeText: cp.timeText,
              stationId: cp.stationId,
              memo: cp.memo,
              project: cloneProject(cp.project, true)
            };
          });
          memoryCheckpoints = stripped;
          quotaWarning = true;
          try {
            store.setItem(CHECKPOINTS_KEY, JSON.stringify(stripped));
            return { ok: true, stored: "localStorage", stripped: true };
          } catch (_err2) {
            return { ok: false, stored: "memory", stripped: true };
          }
        }
        return { ok: false, stored: "memory" };
      }
    }

    function saveNow(project, forceStorageWrite) {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      var shouldWriteStorage = Boolean(forceStorageWrite) || Boolean(isAutoSaveEnabled());
      var store = getStorage();
      var res = { ok: true, stripped: false, target: "session" };

      if (shouldWriteStorage && store) {
        res = writeWithFallback(store, WORKBENCH_KEY, project);
        res.target = "localStorage";
        quotaWarning = Boolean(res.stripped);
      } else {
        quotaWarning = false;
      }

      if (res.ok) {
        dirty = false;
        lastSavedAt = Date.now();
      }
      emit();
      return res;
    }

    function markDirty(project) {
      dirty = true;
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      emit();
      if (isAutoSaveEnabled() && project) {
        timerId = setTimeout(function () {
          timerId = null;
          saveNow(project, false);
        }, debounceMs);
      }
    }

    function loadFromStorage() {
      var store = getStorage();
      if (!store) return null;
      try {
        var raw = store.getItem(WORKBENCH_KEY);
        if (!raw) return null;
        var parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return null;
        var norm = manifest && typeof manifest.normalizeProject === "function"
          ? manifest.normalizeProject(parsed)
          : parsed;
        lastSavedAt = Date.now();
        dirty = false;
        return norm;
      } catch (_err) {
        return null;
      }
    }

    function clearStorage() {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      var store = getStorage();
      if (store) {
        try { store.removeItem(WORKBENCH_KEY); } catch (_e1) { /* ignore */ }
        try { store.removeItem(CHECKPOINTS_KEY); } catch (_e2) { /* ignore */ }
      }
      quotaWarning = false;
      emit();
    }

    function createCheckpoint(project, memo) {
      var now = Date.now();
      var trimmedMemo = typeof memo === "string" ? memo.trim() : "";
      var cp = {
        id: "cp_" + now + "_" + Math.floor(Math.random() * 10000),
        timestamp: now,
        timeText: formatTimeHHMMSS(now),
        stationId: (project && project.activeStation) || "assets",
        memo: trimmedMemo || buildAutoMemo(project),
        project: cloneProject(project, true)
      };
      var list = readCheckpointsArray();
      list.unshift(cp);
      if (list.length > MAX_CHECKPOINTS) {
        list = list.slice(0, MAX_CHECKPOINTS);
      }
      persistCheckpointsArray(list);
      emit();
      return cp;
    }

    function createAutoBackupBeforeOverwrite(project, reason) {
      var suffix = reason ? " · " + reason : "";
      return createCheckpoint(project, "자동 백업(덮어쓰기 직전)" + suffix);
    }

    function listCheckpoints() {
      return readCheckpointsArray();
    }

    function restoreCheckpoint(id) {
      var list = readCheckpointsArray();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          return cloneProject(list[i].project, false);
        }
      }
      return null;
    }

    function deleteCheckpoint(id) {
      var list = readCheckpointsArray();
      var next = list.filter(function (cp) { return cp.id !== id; });
      if (next.length === list.length) return false;
      persistCheckpointsArray(next);
      emit();
      return true;
    }

    function exportCheckpointJson(id) {
      var list = readCheckpointsArray();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          return JSON.stringify(list[i].project, null, 2);
        }
      }
      return null;
    }

    function flushCheckpointsToStorage() {
      return persistCheckpointsArray(memoryCheckpoints);
    }

    return {
      WORKBENCH_KEY: WORKBENCH_KEY,
      CHECKPOINTS_KEY: CHECKPOINTS_KEY,
      MAX_CHECKPOINTS: MAX_CHECKPOINTS,
      isDirty: function () { return dirty; },
      getLastSavedAt: function () { return lastSavedAt; },
      getQuotaWarning: function () { return quotaWarning; },
      getState: getState,
      markDirty: markDirty,
      saveNow: saveNow,
      loadFromStorage: loadFromStorage,
      clearStorage: clearStorage,
      createCheckpoint: createCheckpoint,
      createAutoBackupBeforeOverwrite: createAutoBackupBeforeOverwrite,
      listCheckpoints: listCheckpoints,
      restoreCheckpoint: restoreCheckpoint,
      deleteCheckpoint: deleteCheckpoint,
      exportCheckpointJson: exportCheckpointJson,
      flushCheckpointsToStorage: flushCheckpointsToStorage
    };
  }

  return {
    WORKBENCH_KEY: WORKBENCH_KEY,
    CHECKPOINTS_KEY: CHECKPOINTS_KEY,
    MAX_CHECKPOINTS: MAX_CHECKPOINTS,
    formatTimeHHMMSS: formatTimeHHMMSS,
    createPersistenceManager: createPersistenceManager
  };
});
