(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CPT = root.CPT || {};
    root.CPT.analysisCache = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";

  var DEFAULT_MAX_ENTRIES = 64;
  var DEFAULT_SCHEMA_VERSION = "v1";

  /**
   * Builds a content-addressed cache key.
   * Deliberately excludes filename so same-name replacements never collide.
   */
  function buildCacheKey(contentHash, analysisKind, schemaVersion) {
    var hash = String(contentHash || "").trim();
    if (!hash) {
      throw new Error("Cache key requires non-empty contentHash");
    }
    var kind = String(analysisKind || "image-meta").trim();
    var version = String(schemaVersion || DEFAULT_SCHEMA_VERSION).trim();
    return hash + "::" + kind + "::" + version;
  }

  /**
   * Content-hash keyed cache with in-flight promise deduplication and monotonic request guard.
   * Design pattern inspired by photo-analysis-cache.js.
   */
  function createAnalysisCache(options) {
    var opts = options || {};
    var maxEntries = typeof opts.maxEntries === "number" && opts.maxEntries > 0 ? opts.maxEntries : DEFAULT_MAX_ENTRIES;
    var entries = new Map();
    var inFlight = new Map();
    var latestSeq = 0;

    function touch(key, value) {
      if (entries.has(key)) {
        entries.delete(key);
      }
      entries.set(key, value);
      prune(maxEntries);
    }

    function prune(limit) {
      var target = typeof limit === "number" && limit >= 0 ? limit : maxEntries;
      while (entries.size > target) {
        var oldestKey = entries.keys().next().value;
        entries.delete(oldestKey);
      }
    }

    function getOrRun(contentHash, analysisKind, schemaVersion, runnerFn) {
      var key = buildCacheKey(contentHash, analysisKind, schemaVersion);
      if (entries.has(key)) {
        var cached = entries.get(key);
        touch(key, cached);
        return Promise.resolve({ key: key, value: cached, fromCache: true, deduped: false });
      }
      if (inFlight.has(key)) {
        return inFlight.get(key).then(function (val) {
          return { key: key, value: val, fromCache: false, deduped: true };
        });
      }

      var promise = Promise.resolve()
        .then(function () {
          return runnerFn();
        })
        .then(
          function (result) {
            inFlight.delete(key);
            touch(key, result);
            return result;
          },
          function (err) {
            inFlight.delete(key);
            throw err;
          }
        );

      inFlight.set(key, promise);
      return promise.then(function (val) {
        return { key: key, value: val, fromCache: false, deduped: false };
      });
    }

    function invalidate(contentHash) {
      var prefix = String(contentHash || "") + "::";
      Array.from(entries.keys()).forEach(function (k) {
        if (k.indexOf(prefix) === 0) entries.delete(k);
      });
      Array.from(inFlight.keys()).forEach(function (k) {
        if (k.indexOf(prefix) === 0) inFlight.delete(k);
      });
    }

    function clear() {
      entries.clear();
      inFlight.clear();
    }

    function nextRequestSeq() {
      latestSeq += 1;
      return latestSeq;
    }

    function isLatestSeq(seq) {
      return seq === latestSeq;
    }

    function getLatestSeq() {
      return latestSeq;
    }

    function size() {
      return entries.size;
    }

    function inFlightSize() {
      return inFlight.size;
    }

    return {
      buildCacheKey: buildCacheKey,
      getOrRun: getOrRun,
      invalidate: invalidate,
      prune: prune,
      clear: clear,
      nextRequestSeq: nextRequestSeq,
      isLatestSeq: isLatestSeq,
      getLatestSeq: getLatestSeq,
      size: size,
      inFlightSize: inFlightSize
    };
  }

  return {
    DEFAULT_SCHEMA_VERSION: DEFAULT_SCHEMA_VERSION,
    buildCacheKey: buildCacheKey,
    createAnalysisCache: createAnalysisCache
  };
});
