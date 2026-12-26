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
    root.CPT.model3dInspector = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function (parser) {
  "use strict";

  var GLB_MAGIC = 0x46546c67; // "glTF"
  var CHUNK_JSON = 0x4e4f534a; // "JSON"
  var CHUNK_BIN = 0x004e4942; // "BIN\0"
  var MAX_PREVIEW_VERTS = 4500;
  var MAX_PREVIEW_EDGES = 6500;

  var WINDOWS_PATH_RE = /[A-Za-z]:\\(?:[^\\/:*?"<>|\r\n]+\\?)+/g;
  var UNIX_PATH_RE = /(?:^|[\s"'(\[])\/(?:Users|home|tmp|var|mnt|opt|etc)\/[^\s"')\]\r\n]+/g;

  var AI_3D_METRICS_REQUEST_PROMPT = [
    "[실행 전 복창 게이트 · Echo-Before-Execute]",
    "수치를 계산하기 전에 대상 모델 파일명·포맷·높이(m)·바닥 기준(minY)·좌표계(3D 로컬 m 단위)를 5줄로 먼저 복창하고, 다르면 바로 멈춰 줘.",
    "",
    "방금 제작하거나 분석한 3D 캐릭터/장비 모델(.glb/.gltf)에 대해 아래 형식의 JSON 수치만 정확하게 정리해 줘. 추정 값은 표시하고 모르면 null로 남겨 줘.",
    "```json",
    "{",
    '  "triangles": 4200,',
    '  "height": 1.8,',
    '  "width": 0.9,',
    '  "depth": 0.5,',
    '  "minY": 0.0,',
    '  "animations": ["Idle", "Walk"],',
    '  "joints": 18,',
    '  "materials": 2,',
    '  "fileSizeKB": 420,',
    '  "sockets": {',
    '    "head": [0.0, 1.6, 0.0],',
    '    "rarm": [0.42, 1.1, 0.0]',
    "  },",
    '  "notes": "관찰 요약 한 줄"',
    "}",
    "```"
  ].join("\n");

  function build3dAiMetricsRequestPrompt(report, characterRole) {
    if (!report || !report.measured) return AI_3D_METRICS_REQUEST_PROMPT;
    var m = report.measured;
    var b = m.bbox3d || { width: 0, height: 0, depth: 0, minY: 0, minX: 0, centerX: 0, centerZ: 0 };
    var safeFile = sanitizeText(m.filename || "model.glb") || "model.glb";
    var roleText = characterRole === "customizable"
      ? "장비·복장 교체형 (플레이어블)"
      : "고정 외형 (적군·NPC)";
    var sample = {
      triangles: m.triangleCount,
      height: b.height,
      width: b.width,
      depth: b.depth,
      minY: b.minY,
      animations: Array.isArray(m.animationNames) ? m.animationNames : [],
      joints: m.jointCount,
      materials: m.materialCount,
      fileSizeKB: m.fileSizeKB,
      sockets: {
        head: [roundNum(b.centerX, 2), roundNum(b.minY + b.height * 0.85, 2), roundNum(b.centerZ, 2)],
        rarm: [roundNum(b.minX + b.width * 0.85, 2), roundNum(b.minY + b.height * 0.55, 2), roundNum(b.centerZ, 2)]
      },
      notes: "관찰 요약 한 줄"
    };
    return [
      "[의도 잠금 헤더 · Intent-Lock]",
      "- 대상 파일: " + safeFile,
      "- 모델 포맷: ." + String(m.format || "GLB").toLowerCase() + " (" + m.fileSizeKB + " KB)",
      "- 실측 삼각형/크기: " + m.triangleCount + " tris / " + b.width + "×" + b.height + "×" + b.depth + " (minY: " + b.minY + ")",
      "- 본·모션 수: 본 " + m.jointCount + "개 · 모션 " + m.animationCount + "개",
      "- 좌표계 기준: 3D 로컬 원점 (0, 0, 0), Y-Up",
      "- 캐릭터 유형: " + roleText,
      "- 금지 사항: 다른 모델 파일로 추정 응답 금지, 확인 못 한 값은 null 유지",
      "",
      "[실행 전 복창 게이트 · Echo-Before-Execute]",
      "수치를 계산하기 전에 위 5대 전제(대상 파일·포맷·삼각형/크기·minY·좌표계)를 5줄로 먼저 복창하고, 다르면 즉시 멈춰 줘.",
      "",
      "복창 후 아래 JSON 형식으로 실제 측정 수치만 정리해 줘.",
      "```json",
      JSON.stringify(sample, null, 2),
      "```"
    ].join("\n");
  }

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

  function roundNum(num, digits) {
    var factor = Math.pow(10, typeof digits === "number" ? digits : 2);
    return Math.round((Number(num) || 0) * factor) / factor;
  }

  function mat4Identity() {
    return [
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1
    ];
  }

  function mat4Multiply(a, b) {
    var out = new Array(16);
    for (var col = 0; col < 4; col++) {
      var b0 = b[col * 4];
      var b1 = b[col * 4 + 1];
      var b2 = b[col * 4 + 2];
      var b3 = b[col * 4 + 3];
      out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function mat4FromTRS(t, q, s) {
    var tx = t ? t[0] : 0;
    var ty = t ? t[1] : 0;
    var tz = t ? t[2] : 0;
    var qx = q ? q[0] : 0;
    var qy = q ? q[1] : 0;
    var qz = q ? q[2] : 0;
    var qw = q ? q[3] : 1;
    var sx = s ? s[0] : 1;
    var sy = s ? s[1] : 1;
    var sz = s ? s[2] : 1;

    var x2 = qx + qx;
    var y2 = qy + qy;
    var z2 = qz + qz;
    var xx = qx * x2;
    var xy = qx * y2;
    var xz = qx * z2;
    var yy = qy * y2;
    var yz = qy * z2;
    var zz = qz * z2;
    var wx = qw * x2;
    var wy = qw * y2;
    var wz = qw * z2;

    return [
      (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
      (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
      (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
      tx, ty, tz, 1
    ];
  }

  function transformPoint(m, x, y, z) {
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14]
    ];
  }

  function decodeBase64DataUri(uri) {
    if (typeof uri !== "string" || uri.indexOf("data:") !== 0) return null;
    var comma = uri.indexOf(",");
    if (comma === -1) return null;
    var meta = uri.slice(0, comma);
    if (meta.indexOf(";base64") === -1) return null;
    var b64 = uri.slice(comma + 1);
    try {
      if (typeof atob === "function") {
        var binStr = atob(b64);
        var bytes = new Uint8Array(binStr.length);
        for (var i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        return bytes;
      }
      if (typeof Buffer !== "undefined") {
        var buf = Buffer.from(b64, "base64");
        return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
      }
    } catch (_err) {
      return null;
    }
    return null;
  }

  function decodeUtf8(bytes) {
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8").decode(bytes);
    }
    var out = "";
    for (var i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
    return out;
  }

  function componentByteSize(componentType) {
    if (componentType === 5120 || componentType === 5121) return 1;
    if (componentType === 5122 || componentType === 5123) return 2;
    if (componentType === 5125 || componentType === 5126) return 4;
    return 0;
  }

  function typeComponentCount(typeStr) {
    if (typeStr === "SCALAR") return 1;
    if (typeStr === "VEC2") return 2;
    if (typeStr === "VEC3") return 3;
    if (typeStr === "VEC4" || typeStr === "MAT2") return 4;
    if (typeStr === "MAT3") return 9;
    if (typeStr === "MAT4") return 16;
    return 0;
  }

  function readComponent(view, byteOffset, componentType) {
    if (componentType === 5126) return view.getFloat32(byteOffset, true);
    if (componentType === 5123) return view.getUint16(byteOffset, true);
    if (componentType === 5125) return view.getUint32(byteOffset, true);
    if (componentType === 5121) return view.getUint8(byteOffset);
    if (componentType === 5120) return view.getInt8(byteOffset);
    if (componentType === 5122) return view.getInt16(byteOffset, true);
    return 0;
  }

  function resolveAccessorView(gltf, buffers, accessorIndex) {
    if (!gltf.accessors || accessorIndex == null || accessorIndex < 0 || accessorIndex >= gltf.accessors.length) {
      return null;
    }
    var acc = gltf.accessors[accessorIndex];
    if (acc.bufferView == null || !gltf.bufferViews || acc.bufferView >= gltf.bufferViews.length) {
      return { accessor: acc, view: null, offset: 0, stride: 0 };
    }
    var bv = gltf.bufferViews[acc.bufferView];
    var bufBytes = buffers[bv.buffer || 0];
    if (!bufBytes) {
      return { accessor: acc, view: null, offset: 0, stride: 0, missingBuffer: true };
    }
    var compSize = componentByteSize(acc.componentType);
    var compCount = typeComponentCount(acc.type);
    var stride = bv.byteStride || compSize * compCount;
    var baseOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    var view = new DataView(bufBytes.buffer, bufBytes.byteOffset, bufBytes.byteLength);
    if (baseOffset < 0 || baseOffset >= bufBytes.byteLength || stride <= 0) {
      return { accessor: acc, view: null, offset: 0, stride: 0 };
    }
    return {
      accessor: acc,
      view: view,
      byteLength: bufBytes.byteLength,
      offset: baseOffset,
      stride: stride,
      compSize: compSize,
      compCount: compCount
    };
  }

  function buildParsedModel(gltf, buffers, fileSizeBytes, format, filename) {
    var assetInfo = gltf.asset || {};
    var gltfVersion = String(assetInfo.version || "2.0");
    var meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
    var nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];
    var skins = Array.isArray(gltf.skins) ? gltf.skins : [];
    var animations = Array.isArray(gltf.animations) ? gltf.animations : [];
    var materials = Array.isArray(gltf.materials) ? gltf.materials : [];
    var textures = Array.isArray(gltf.textures) ? gltf.textures : [];
    var hasMissingExternalBuffers = false;

    if (Array.isArray(gltf.buffers)) {
      for (var bi = 0; bi < gltf.buffers.length; bi++) {
        if (!buffers[bi]) hasMissingExternalBuffers = true;
      }
    }

    // Compute world transforms for all scene nodes
    var worldMatrices = new Array(nodes.length);
    for (var ni = 0; ni < nodes.length; ni++) worldMatrices[ni] = mat4Identity();

    var hasParent = new Array(nodes.length);
    for (var pi = 0; pi < nodes.length; pi++) hasParent[pi] = false;
    for (var ci = 0; ci < nodes.length; ci++) {
      var kids = nodes[ci].children;
      if (Array.isArray(kids)) {
        for (var ki = 0; ki < kids.length; ki++) {
          if (kids[ki] >= 0 && kids[ki] < nodes.length) hasParent[kids[ki]] = true;
        }
      }
    }

    function computeWorld(idx, parentMat, depth) {
      if (depth > 64 || idx < 0 || idx >= nodes.length) return;
      var node = nodes[idx];
      var local = Array.isArray(node.matrix) && node.matrix.length === 16
        ? node.matrix.slice()
        : mat4FromTRS(node.translation, node.rotation, node.scale);
      var wm = mat4Multiply(parentMat, local);
      worldMatrices[idx] = wm;
      if (Array.isArray(node.children)) {
        for (var k = 0; k < node.children.length; k++) {
          computeWorld(node.children[k], wm, depth + 1);
        }
      }
    }

    var rootIndices = [];
    if (Array.isArray(gltf.scenes) && gltf.scenes.length > 0) {
      var sceneIdx = typeof gltf.scene === "number" ? gltf.scene : 0;
      var scene = gltf.scenes[sceneIdx] || gltf.scenes[0];
      if (scene && Array.isArray(scene.nodes)) rootIndices = scene.nodes;
    }
    if (rootIndices.length === 0) {
      for (var ri = 0; ri < nodes.length; ri++) {
        if (!hasParent[ri]) rootIndices.push(ri);
      }
    }
    for (var r = 0; r < rootIndices.length; r++) {
      computeWorld(rootIndices[r], mat4Identity(), 0);
    }

    // Collect mesh stats, bbox3d, and decimated wireframe geometry
    var primitiveCount = 0;
    var vertexCount = 0;
    var triangleCount = 0;
    var minX = Infinity;
    var minY = Infinity;
    var minZ = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    var maxZ = -Infinity;

    var rawVerts = [];
    var rawEdges = [];

    function pushBboxPoint(pt) {
      if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1]) || !Number.isFinite(pt[2])) return;
      if (pt[0] < minX) minX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[2] < minZ) minZ = pt[2];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] > maxY) maxY = pt[1];
      if (pt[2] > maxZ) maxZ = pt[2];
    }

    // Pair mesh indices with node world matrices (fallback to identity if mesh unreferenced)
    var meshInstances = [];
    for (var mni = 0; mni < nodes.length; mni++) {
      if (typeof nodes[mni].mesh === "number" && nodes[mni].mesh >= 0 && nodes[mni].mesh < meshes.length) {
        meshInstances.push({ meshIndex: nodes[mni].mesh, matrix: worldMatrices[mni] });
      }
    }
    if (meshInstances.length === 0 && meshes.length > 0) {
      for (var mi = 0; mi < meshes.length; mi++) {
        meshInstances.push({ meshIndex: mi, matrix: mat4Identity() });
      }
    }

    for (var instIdx = 0; instIdx < meshInstances.length; instIdx++) {
      var inst = meshInstances[instIdx];
      var mesh = meshes[inst.meshIndex];
      var prims = Array.isArray(mesh.primitives) ? mesh.primitives : [];
      for (var pri = 0; pri < prims.length; pri++) {
        var prim = prims[pri];
        primitiveCount += 1;
        var mode = prim.mode === undefined ? 4 : prim.mode; // 4 = TRIANGLES
        var posIdx = prim.attributes && prim.attributes.POSITION;
        var posInfo = resolveAccessorView(gltf, buffers, posIdx);
        var idxInfo = prim.indices != null ? resolveAccessorView(gltf, buffers, prim.indices) : null;

        var vCount = posInfo && posInfo.accessor ? Number(posInfo.accessor.count) || 0 : 0;
        vertexCount += vCount;

        var iCount = idxInfo && idxInfo.accessor ? Number(idxInfo.accessor.count) || 0 : 0;
        if (mode === 4) {
          triangleCount += Math.floor((iCount > 0 ? iCount : vCount) / 3);
        } else if (mode === 5 || mode === 6) {
          var stripCnt = iCount > 0 ? iCount : vCount;
          if (stripCnt >= 3) triangleCount += stripCnt - 2;
        }

        if (posInfo && posInfo.missingBuffer) hasMissingExternalBuffers = true;

        // If binary buffer available, read positions & sample edges for 3D preview
        if (posInfo && posInfo.view && posInfo.accessor.type === "VEC3" && posInfo.accessor.componentType === 5126 && vCount > 0) {
          var baseVertOffset = Math.floor(rawVerts.length / 3);
          var stepV = Math.max(1, Math.ceil(vCount / Math.max(1, Math.floor((MAX_PREVIEW_VERTS - baseVertOffset) / Math.max(1, meshInstances.length - instIdx)))));
          var sampledMap = {};
          var canAddVerts = baseVertOffset < MAX_PREVIEW_VERTS;

          for (var vi = 0; vi < vCount; vi++) {
            var vo = posInfo.offset + vi * posInfo.stride;
            if (vo + 12 > posInfo.byteLength) break;
            var lx = posInfo.view.getFloat32(vo, true);
            var ly = posInfo.view.getFloat32(vo + 4, true);
            var lz = posInfo.view.getFloat32(vo + 8, true);
            var wp = transformPoint(inst.matrix, lx, ly, lz);
            pushBboxPoint(wp);
            if (canAddVerts && (vi % stepV === 0 || vCount <= 800) && Math.floor(rawVerts.length / 3) < MAX_PREVIEW_VERTS) {
              sampledMap[vi] = Math.floor(rawVerts.length / 3);
              rawVerts.push(wp[0], wp[1], wp[2]);
            }
          }

          if (mode === 4 && Math.floor(rawEdges.length / 2) < MAX_PREVIEW_EDGES) {
            var triTotal = Math.floor((iCount > 0 ? iCount : vCount) / 3);
            var triStep = Math.max(1, Math.ceil(triTotal / 2000));
            var readIdx = function (k) {
              if (!idxInfo || !idxInfo.view) return k;
              var io = idxInfo.offset + k * idxInfo.stride;
              if (io + idxInfo.compSize > idxInfo.byteLength) return -1;
              return readComponent(idxInfo.view, io, idxInfo.accessor.componentType);
            };
            for (var ti = 0; ti < triTotal && Math.floor(rawEdges.length / 2) < MAX_PREVIEW_EDGES; ti += triStep) {
              var i0 = readIdx(ti * 3);
              var i1 = readIdx(ti * 3 + 1);
              var i2 = readIdx(ti * 3 + 2);
              var m0 = sampledMap[i0];
              var m1 = sampledMap[i1];
              var m2 = sampledMap[i2];
              if (m0 !== undefined && m1 !== undefined) rawEdges.push(m0, m1);
              if (m1 !== undefined && m2 !== undefined) rawEdges.push(m1, m2);
              if (m2 !== undefined && m0 !== undefined) rawEdges.push(m2, m0);
            }
          }
        } else if (posInfo && posInfo.accessor && Array.isArray(posInfo.accessor.min) && Array.isArray(posInfo.accessor.max)) {
          // Honest fallback: use transformed accessor min/max corners when external .bin is unavailable
          var mn = posInfo.accessor.min;
          var mx = posInfo.accessor.max;
          var corners = [
            [mn[0], mn[1], mn[2]], [mx[0], mn[1], mn[2]],
            [mn[0], mx[1], mn[2]], [mx[0], mx[1], mn[2]],
            [mn[0], mn[1], mx[2]], [mx[0], mn[1], mx[2]],
            [mn[0], mx[1], mx[2]], [mx[0], mx[1], mx[2]]
          ];
          for (var c = 0; c < corners.length; c++) {
            pushBboxPoint(transformPoint(inst.matrix, corners[c][0], corners[c][1], corners[c][2]));
          }
        }
      }
    }

    var emptyBox = !Number.isFinite(minX) || !Number.isFinite(maxX);
    var bbox3d = emptyBox
      ? { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0, width: 0, height: 0, depth: 0, centerX: 0, centerY: 0, centerZ: 0, empty: true }
      : {
          minX: roundNum(minX, 3),
          maxX: roundNum(maxX, 3),
          minY: roundNum(minY, 3),
          maxY: roundNum(maxY, 3),
          minZ: roundNum(minZ, 3),
          maxZ: roundNum(maxZ, 3),
          width: roundNum(maxX - minX, 3),
          height: roundNum(maxY - minY, 3),
          depth: roundNum(maxZ - minZ, 3),
          centerX: roundNum((minX + maxX) / 2, 3),
          centerY: roundNum((minY + maxY) / 2, 3),
          centerZ: roundNum((minZ + maxZ) / 2, 3),
          empty: false
        };

    // Skins & joints
    var jointIdSet = {};
    var jointNames = [];
    for (var si = 0; si < skins.length; si++) {
      var js = skins[si].joints;
      if (Array.isArray(js)) {
        for (var ji = 0; ji < js.length; ji++) {
          var jNodeIdx = js[ji];
          if (!jointIdSet[jNodeIdx]) {
            jointIdSet[jNodeIdx] = true;
            var jName = nodes[jNodeIdx] && nodes[jNodeIdx].name
              ? sanitizeText(nodes[jNodeIdx].name).slice(0, 32)
              : "joint_" + jNodeIdx;
            if (jointNames.length < 64) jointNames.push(jName);
          }
        }
      }
    }

    // Animation clip names, exact per-clip durations, & max duration
    var animationNames = [];
    var animationClips = [];
    var animationMaxDurationSec = 0;
    for (var ai = 0; ai < animations.length; ai++) {
      var anim = animations[ai];
      var clipName = anim.name ? sanitizeText(anim.name).slice(0, 40) : "clip_" + (ai + 1);
      animationNames.push(clipName);
      var clipDur = 0;
      if (Array.isArray(anim.samplers)) {
        for (var asi = 0; asi < anim.samplers.length; asi++) {
          var inAcc = gltf.accessors && gltf.accessors[anim.samplers[asi].input];
          if (inAcc && Array.isArray(inAcc.max) && typeof inAcc.max[0] === "number") {
            var minT = Array.isArray(inAcc.min) && typeof inAcc.min[0] === "number" ? inAcc.min[0] : 0;
            var dur = Math.max(0, inAcc.max[0] - minT);
            if (dur > clipDur) clipDur = dur;
            if (inAcc.max[0] > animationMaxDurationSec) animationMaxDurationSec = inAcc.max[0];
          }
        }
      }
      animationClips.push({ name: clipName, durationSec: roundNum(clipDur, 3) });
    }

    // Node names (for socket / bone convention check)
    var nodeNames = [];
    for (var nni = 0; nni < nodes.length && nodeNames.length < 128; nni++) {
      if (nodes[nni] && typeof nodes[nni].name === "string" && nodes[nni].name.trim()) {
        nodeNames.push(sanitizeText(nodes[nni].name).slice(0, 48));
      }
    }

    // Root node unapplied scale / rotation check
    var rootUnappliedScale = false;
    var rootUnappliedRotation = false;
    var rootIssues = [];
    for (var rti = 0; rti < rootIndices.length; rti++) {
      var rIdx = rootIndices[rti];
      var rNode = nodes[rIdx];
      if (!rNode) continue;
      var rLabel = rNode.name ? sanitizeText(rNode.name).slice(0, 32) : ("root_" + rIdx);
      if (Array.isArray(rNode.matrix) && rNode.matrix.length === 16) {
        var m = rNode.matrix;
        var sx = Math.hypot(m[0], m[1], m[2]);
        var sy = Math.hypot(m[4], m[5], m[6]);
        var sz = Math.hypot(m[8], m[9], m[10]);
        if (Math.abs(sx - 1) > 0.001 || Math.abs(sy - 1) > 0.001 || Math.abs(sz - 1) > 0.001) {
          rootUnappliedScale = true;
          rootIssues.push(rLabel + " scale=[" + roundNum(sx, 2) + "," + roundNum(sy, 2) + "," + roundNum(sz, 2) + "]");
        }
        var nx0 = sx > 0 ? m[0] / sx : 1, ny0 = sx > 0 ? m[1] / sx : 0, nz0 = sx > 0 ? m[2] / sx : 0;
        var nx1 = sy > 0 ? m[4] / sy : 0, ny1 = sy > 0 ? m[5] / sy : 1, nz1 = sy > 0 ? m[6] / sy : 0;
        var nx2 = sz > 0 ? m[8] / sz : 0, ny2 = sz > 0 ? m[9] / sz : 0, nz2 = sz > 0 ? m[10] / sz : 1;
        if (Math.abs(nx0 - 1) > 0.001 || Math.abs(ny1 - 1) > 0.001 || Math.abs(nz2 - 1) > 0.001 ||
            Math.abs(ny0) > 0.001 || Math.abs(nz0) > 0.001 || Math.abs(nx1) > 0.001 ||
            Math.abs(nz1) > 0.001 || Math.abs(nx2) > 0.001 || Math.abs(ny2) > 0.001) {
          rootUnappliedRotation = true;
          rootIssues.push(rLabel + " 미적용 회전(matrix)");
        }
      } else {
        if (Array.isArray(rNode.scale) && rNode.scale.length >= 3) {
          if (Math.abs(rNode.scale[0] - 1) > 0.001 || Math.abs(rNode.scale[1] - 1) > 0.001 || Math.abs(rNode.scale[2] - 1) > 0.001) {
            rootUnappliedScale = true;
            rootIssues.push(rLabel + " scale=[" + roundNum(rNode.scale[0], 2) + "," + roundNum(rNode.scale[1], 2) + "," + roundNum(rNode.scale[2], 2) + "]");
          }
        }
        if (Array.isArray(rNode.rotation) && rNode.rotation.length >= 4) {
          if (Math.abs(rNode.rotation[0]) > 0.001 || Math.abs(rNode.rotation[1]) > 0.001 ||
              Math.abs(rNode.rotation[2]) > 0.001 || Math.abs(Math.abs(rNode.rotation[3]) - 1) > 0.001) {
            rootUnappliedRotation = true;
            rootIssues.push(rLabel + " 미적용 회전(quaternion)");
          }
        }
      }
    }

    var images = Array.isArray(gltf.images) ? gltf.images : [];

    return {
      ok: true,
      format: format,
      filename: sanitizeText(filename || "model.glb") || "model.glb",
      gltfVersion: gltfVersion,
      fileSizeBytes: Number(fileSizeBytes) || 0,
      fileSizeKB: roundNum((Number(fileSizeBytes) || 0) / 1024, 1),
      meshCount: meshes.length,
      primitiveCount: primitiveCount,
      vertexCount: vertexCount,
      triangleCount: triangleCount,
      bbox3d: bbox3d,
      nodeNames: nodeNames,
      rootTransforms: {
        hasUnappliedScale: rootUnappliedScale,
        hasUnappliedRotation: rootUnappliedRotation,
        issues: rootIssues
      },
      skinCount: skins.length,
      jointCount: Object.keys(jointIdSet).length,
      jointNames: jointNames,
      animationCount: animations.length,
      animationNames: animationNames,
      animationClips: animationClips,
      animationMaxDurationSec: roundNum(animationMaxDurationSec, 2),
      materialCount: materials.length,
      textureCount: textures.length,
      imageCount: images.length,
      hasMissingExternalBuffers: hasMissingExternalBuffers,
      previewGeometry: {
        vertices: new Float32Array(rawVerts),
        edges: new Uint16Array(rawEdges),
        hasGeometry: rawVerts.length >= 9 && rawEdges.length >= 2
      }
    };
  }

  function parseGltfJsonText(jsonText, byteLength, filename) {
    if (typeof jsonText !== "string" || !jsonText.trim()) {
      return { ok: false, error: "glTF 파일 내용이 비어 있어요." };
    }
    var gltf;
    try {
      gltf = JSON.parse(jsonText);
    } catch (_err) {
      return { ok: false, error: "glTF JSON 형식을 해석할 수 없어요." };
    }
    if (!gltf || typeof gltf !== "object" || !gltf.asset) {
      return { ok: false, error: "유효한 glTF 2.0 구조(asset 필드)가 아니에요." };
    }
    var ver = String(gltf.asset.version || "");
    if (ver && ver[0] !== "2") {
      return { ok: false, error: "glTF 2.0 버전만 점검할 수 있어요 (현재 " + ver + ")." };
    }
    var buffers = [];
    if (Array.isArray(gltf.buffers)) {
      for (var i = 0; i < gltf.buffers.length; i++) {
        var b = gltf.buffers[i];
        buffers.push(b && b.uri ? decodeBase64DataUri(b.uri) : null);
      }
    }
    return buildParsedModel(gltf, buffers, byteLength || jsonText.length, "GLTF", filename);
  }

  function parseGlbArrayBuffer(arrayBuffer, filename) {
    if (!arrayBuffer || arrayBuffer.byteLength < 12) {
      return { ok: false, error: "GLB 파일이 너무 작거나 손상되었어요." };
    }
    var view = new DataView(arrayBuffer);
    var magic = view.getUint32(0, true);
    if (magic !== GLB_MAGIC) {
      return { ok: false, error: "올바른 GLB 바이너리 헤더(glTF)가 아니에요." };
    }
    var version = view.getUint32(4, true);
    if (version !== 2) {
      return { ok: false, error: "glTF 2.0 기반 GLB 파일만 점검할 수 있어요 (현재 v" + version + ")." };
    }
    var totalLen = view.getUint32(8, true);
    if (totalLen > arrayBuffer.byteLength || totalLen < 12) {
      return { ok: false, error: "GLB 파일 길이가 헤더와 맞지 않아요 (파일 잘림 의심)." };
    }

    var offset = 12;
    var chunkIndex = 0;
    var jsonText = null;
    var binBytes = null;

    while (offset + 8 <= totalLen) {
      var chunkLen = view.getUint32(offset, true);
      var chunkType = view.getUint32(offset + 4, true);
      offset += 8;
      if (offset + chunkLen > totalLen) {
        return { ok: false, error: "GLB 청크 데이터가 손상되었거나 잘렸어요." };
      }
      if (chunkIndex === 0 && chunkType !== CHUNK_JSON) {
        return { ok: false, error: "GLB Chunk 0 타입이 JSON(0x4E4F534A)이 아니에요." };
      }
      var slice = new Uint8Array(arrayBuffer, offset, chunkLen);
      if (chunkType === CHUNK_JSON && jsonText === null) {
        jsonText = decodeUtf8(slice).replace(/\u0000+$/g, "");
      } else if (chunkType === CHUNK_BIN && binBytes === null) {
        binBytes = slice;
      }
      chunkIndex += 1;
      offset += chunkLen;
    }

    if (!jsonText) {
      return { ok: false, error: "GLB 파일 안에서 JSON 청크를 찾지 못했어요." };
    }
    var gltf;
    try {
      gltf = JSON.parse(jsonText);
    } catch (_err) {
      return { ok: false, error: "GLB 내부 JSON 청크를 해석할 수 없어요." };
    }
    var buffers = [];
    if (Array.isArray(gltf.buffers) && gltf.buffers.length > 0) {
      for (var i = 0; i < gltf.buffers.length; i++) {
        var b = gltf.buffers[i];
        if (i === 0 && (!b || !b.uri)) buffers.push(binBytes);
        else if (b && b.uri) buffers.push(decodeBase64DataUri(b.uri));
        else buffers.push(null);
      }
    } else if (binBytes) {
      buffers.push(binBytes);
    }
    return buildParsedModel(gltf, buffers, arrayBuffer.byteLength, "GLB", filename);
  }

  function parseModelFileData(arrayBuffer, filename) {
    var name = String(filename || "");
    var isGlbExt = /\.glb$/i.test(name);
    var isGltfExt = /\.gltf$/i.test(name);

    if (arrayBuffer && arrayBuffer.byteLength >= 4) {
      var magic = new DataView(arrayBuffer).getUint32(0, true);
      if (magic === GLB_MAGIC) {
        return parseGlbArrayBuffer(arrayBuffer, name);
      }
    }
    if (isGlbExt) {
      return parseGlbArrayBuffer(arrayBuffer, name);
    }
    if (isGltfExt) {
      var text = decodeUtf8(new Uint8Array(arrayBuffer || new ArrayBuffer(0)));
      return parseGltfJsonText(text, arrayBuffer ? arrayBuffer.byteLength : 0, name);
    }
    return { ok: false, error: "지원하지 않는 3D 형식이에요. .glb 또는 .gltf 파일을 넣어 주세요." };
  }

  function summarizeOverall(checks) {
    var passCount = 0;
    var warnCount = 0;
    var failCount = 0;
    var infoCount = 0;
    for (var i = 0; i < checks.length; i++) {
      var st = checks[i].status;
      if (st === "pass") passCount += 1;
      else if (st === "warn") warnCount += 1;
      else if (st === "fail") failCount += 1;
      else infoCount += 1;
    }
    var status = failCount > 0 ? "fail" : warnCount > 0 ? "warn" : passCount > 0 ? "pass" : "info";
    var label = failCount > 0
      ? "보정 필요 (" + failCount + "건 주의)"
      : warnCount > 0
        ? "확인 권장 (" + warnCount + "건)"
        : passCount > 0
          ? "1차 3D 구조 검사 통과"
          : "검토 대기";
    return { status: status, label: label, passCount: passCount, warnCount: warnCount, failCount: failCount, infoCount: infoCount };
  }

  function analyzeModel3d(parsed) {
    if (!parsed || !parsed.ok) {
      return null;
    }
    var b = parsed.bbox3d;
    var mb = parsed.fileSizeBytes / (1024 * 1024);

    // 1. Format & mesh structure
    var fmtCheck;
    if (parsed.meshCount === 0 || parsed.triangleCount === 0) {
      fmtCheck = {
        id: "format",
        title: "형식 · 메시 구조",
        status: "fail",
        metric: "메시 " + parsed.meshCount + "개 · 삼각형 0",
        detail: "표시할 3D 메시나 삼각형이 없어요."
      };
    } else if (parsed.hasMissingExternalBuffers) {
      fmtCheck = {
        id: "format",
        title: "형식 · 메시 구조",
        status: "warn",
        metric: parsed.format + " · 외부 .bin 미포함",
        detail: "메타데이터는 읽었지만 외부 .bin 파일이 없어 와이어프레임 미리보기를 표시할 수 없어요. 단일 .glb 저장을 권장합니다."
      };
    } else {
      fmtCheck = {
        id: "format",
        title: "형식 · 메시 구조",
        status: "pass",
        metric: parsed.format + " v" + parsed.gltfVersion + " · 메시 " + parsed.meshCount + "개",
        detail: "표준 glTF 2.0 메시와 바이너리 버퍼가 정상 포함되어 있어요."
      };
    }

    // 2. Polycount budget
    var polyCheck;
    if (parsed.triangleCount <= 15000) {
      polyCheck = {
        id: "polycount",
        title: "폴리곤 · 삼각형 예산",
        status: "pass",
        metric: parsed.triangleCount.toLocaleString() + " tris",
        detail: "웹·인디 게임 실시간 렌더링에 적합한 가벼운 수치예요."
      };
    } else if (parsed.triangleCount <= 50000) {
      polyCheck = {
        id: "polycount",
        title: "폴리곤 · 삼각형 예산",
        status: "warn",
        metric: parsed.triangleCount.toLocaleString() + " tris",
        detail: "다소 무거울 수 있어요. 다수 캐릭터가 동시에 나오면 경량화를 권장합니다."
      };
    } else {
      polyCheck = {
        id: "polycount",
        title: "폴리곤 · 삼각형 예산",
        status: "fail",
        metric: parsed.triangleCount.toLocaleString() + " tris",
        detail: "실시간 웹 게임에 과부하 위험이 높아요 (5만 삼각형 초과)."
      };
    }

    // 3. Grounding at Y=0
    var groundCheck;
    if (b.empty) {
      groundCheck = { id: "grounding", title: "발바닥 원점(Y=0) 접지", status: "info", metric: "미확인", detail: "바운딩 박스를 계산할 정점 정보가 없어요." };
    } else {
      var absMinY = Math.abs(b.minY);
      var tolPass = Math.max(0.03 * b.height, 0.02);
      var tolWarn = Math.max(0.12 * b.height, 0.08);
      if (absMinY <= tolPass) {
        groundCheck = {
          id: "grounding",
          title: "발바닥 원점(Y=0) 접지",
          status: "pass",
          metric: "minY " + b.minY,
          detail: "발바닥이 Y=0 바닥선에 잘 맞춰져 있어요."
        };
      } else if (absMinY <= tolWarn) {
        groundCheck = {
          id: "grounding",
          title: "발바닥 원점(Y=0) 접지",
          status: "warn",
          metric: "minY " + b.minY,
          detail: "발바닥이 Y=0에서 약간 떠 있거나 파묻혀 있어요. 엔진 배치 전 원점 오프셋을 확인하세요."
        };
      } else {
        groundCheck = {
          id: "grounding",
          title: "발바닥 원점(Y=0) 접지",
          status: "fail",
          metric: "minY " + b.minY,
          detail: "발바닥 원점이 크게 어긋나 있어요 (minY=" + b.minY + ")."
        };
      }
    }

    // 4. Scale / height
    var scaleCheck;
    if (b.empty) {
      scaleCheck = { id: "scale", title: "스케일 · 높이 비율", status: "info", metric: "미확인", detail: "크기 정보를 읽을 수 없어요." };
    } else if (b.height >= 0.4 && b.height <= 3.5) {
      scaleCheck = {
        id: "scale",
        title: "스케일 · 높이 비율",
        status: "pass",
        metric: "높이 " + b.height,
        detail: "표준 게임 캐릭터 높이 범위(0.4~3.5m)예요."
      };
    } else if (b.height > 20 || b.height < 0.05) {
      scaleCheck = {
        id: "scale",
        title: "스케일 · 높이 비율",
        status: "warn",
        metric: "높이 " + b.height,
        detail: "단위(cm/mm vs m)가 어긋났을 가능성이 있어요 (높이 " + b.height + ")."
      };
    } else {
      scaleCheck = {
        id: "scale",
        title: "스케일 · 높이 비율",
        status: "info",
        metric: "높이 " + b.height,
        detail: "높이 " + b.height + " 단위 — 소품·특수 크기라면 정상입니다."
      };
    }

    // 5. Rig & Animations
    var rigCheck;
    if (parsed.animationCount > 0) {
      rigCheck = {
        id: "rig_anim",
        title: "관절 · 애니메이션 구성",
        status: "pass",
        metric: "모션 " + parsed.animationCount + "개 · 본 " + parsed.jointCount + "개",
        detail: "애니메이션 클립 " + parsed.animationCount + "개(" + parsed.animationNames.slice(0, 4).join(", ") + ")를 확인했어요."
      };
    } else if (parsed.jointCount > 0) {
      rigCheck = {
        id: "rig_anim",
        title: "관절 · 애니메이션 구성",
        status: "warn",
        metric: "모션 0개 · 본 " + parsed.jointCount + "개",
        detail: "관절 본은 있지만 애니메이션 클립이 0개예요."
      };
    } else {
      rigCheck = {
        id: "rig_anim",
        title: "관절 · 애니메이션 구성",
        status: "info",
        metric: "정적 메시",
        detail: "정적 3D 메시예요. 장비·소품이면 정상이고, 움직이는 캐릭터면 코드 관절이나 모션 연동이 필요해요."
      };
    }

    // 6. File weight
    var weightCheck;
    if (mb <= 5) {
      weightCheck = {
        id: "weight",
        title: "파일 용량 · 텍스처",
        status: "pass",
        metric: parsed.fileSizeKB + " KB",
        detail: "재질 " + parsed.materialCount + "개 · 텍스처 " + parsed.textureCount + "개 — 로딩 부담이 작아요."
      };
    } else if (mb <= 15) {
      weightCheck = {
        id: "weight",
        title: "파일 용량 · 텍스처",
        status: "warn",
        metric: roundNum(mb, 1) + " MB",
        detail: "재질 " + parsed.materialCount + "개 · 텍스처 " + parsed.textureCount + "개 — 모바일·웹 초기 로딩 시 지연을 점검하세요."
      };
    } else {
      weightCheck = {
        id: "weight",
        title: "파일 용량 · 텍스처",
        status: "fail",
        metric: roundNum(mb, 1) + " MB",
        detail: "용량이 15MB를 초과했어요. 텍스처 해상도와 메시 최적화를 권장합니다."
      };
    }

    var checks = [fmtCheck, polyCheck, groundCheck, scaleCheck, rigCheck, weightCheck];
    return {
      overall: summarizeOverall(checks),
      checks: checks,
      measured: parsed
    };
  }

  function extractJsonCandidate(text) {
    var fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
    if (fenced && fenced[1]) {
      try { return JSON.parse(fenced[1].trim()); } catch (_e1) { /* fall through */ }
    }
    var trimmed = text.trim();
    if (trimmed[0] === "{") {
      try { return JSON.parse(trimmed); } catch (_e2) { /* fall through */ }
    }
    var firstBrace = text.indexOf("{");
    var lastBrace = text.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try { return JSON.parse(text.slice(firstBrace, lastBrace + 1)); } catch (_e3) { return null; }
    }
    return null;
  }

  function buildEmptyAi3d() {
    return {
      triangles: null,
      height: null,
      width: null,
      depth: null,
      minY: null,
      animations: null,
      joints: null,
      materials: null,
      fileSizeKB: null,
      sockets: {},
      notes: ""
    };
  }

  function countAi3dFields(m) {
    var c = 0;
    if (m.triangles !== null) c += 1;
    if (m.height !== null) c += 1;
    if (m.width !== null) c += 1;
    if (m.depth !== null) c += 1;
    if (m.minY !== null) c += 1;
    if (m.animations !== null) c += 1;
    if (m.joints !== null) c += 1;
    if (m.materials !== null) c += 1;
    if (m.fileSizeKB !== null) c += 1;
    c += Object.keys(m.sockets || {}).length;
    return c;
  }

  function toVec3(raw) {
    if (Array.isArray(raw) && raw.length >= 3) {
      var x = Number(raw[0]);
      var y = Number(raw[1]);
      var z = Number(raw[2]);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) return { x: x, y: y, z: z };
    } else if (raw && typeof raw === "object") {
      var ox = Number(raw.x);
      var oy = Number(raw.y);
      var oz = Number(raw.z);
      if (Number.isFinite(ox) && Number.isFinite(oy) && Number.isFinite(oz)) return { x: ox, y: oy, z: oz };
    }
    return null;
  }

  function parseAi3dMetricsText(rawText) {
    var text = typeof rawText === "string" ? rawText.trim() : "";
    var metrics = buildEmptyAi3d();
    if (!text) {
      return { ok: false, sourceFormat: "empty", parsedFieldCount: 0, metrics: metrics, parseNote: "" };
    }

    var obj = extractJsonCandidate(text);
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      var tris = Number(obj.triangles != null ? obj.triangles : obj.tris);
      if (Number.isFinite(tris) && tris >= 0) metrics.triangles = Math.round(tris);
      var h = Number(obj.height);
      if (Number.isFinite(h) && h > 0) metrics.height = roundNum(h, 3);
      var w = Number(obj.width);
      if (Number.isFinite(w) && w > 0) metrics.width = roundNum(w, 3);
      var d = Number(obj.depth);
      if (Number.isFinite(d) && d > 0) metrics.depth = roundNum(d, 3);
      var my = Number(obj.minY != null ? obj.minY : obj.groundY);
      if (Number.isFinite(my)) metrics.minY = roundNum(my, 3);
      var j = Number(obj.joints != null ? obj.joints : obj.bones);
      if (Number.isFinite(j) && j >= 0) metrics.joints = Math.round(j);
      var mat = Number(obj.materials);
      if (Number.isFinite(mat) && mat >= 0) metrics.materials = Math.round(mat);
      var kb = Number(obj.fileSizeKB != null ? obj.fileSizeKB : obj.sizeKB);
      if (Number.isFinite(kb) && kb > 0) metrics.fileSizeKB = roundNum(kb, 1);

      if (Array.isArray(obj.animations)) {
        metrics.animations = obj.animations.map(function (a) { return sanitizeText(String(a)).slice(0, 32); }).filter(Boolean);
      } else if (typeof obj.animations === "number" && Number.isFinite(obj.animations)) {
        metrics.animations = { countOnly: Math.round(obj.animations) };
      }

      if (obj.sockets && typeof obj.sockets === "object" && !Array.isArray(obj.sockets)) {
        var keys = Object.keys(obj.sockets).slice(0, 16);
        for (var i = 0; i < keys.length; i++) {
          var ck = keys[i].replace(/[^\w가-힣-]/g, "").slice(0, 20);
          var v = toVec3(obj.sockets[keys[i]]);
          if (ck && v) metrics.sockets[ck] = v;
        }
      }
      if (typeof obj.notes === "string") metrics.notes = sanitizeText(obj.notes).slice(0, 240);

      var jCnt = countAi3dFields(metrics);
      return {
        ok: jCnt > 0,
        sourceFormat: "json",
        parsedFieldCount: jCnt,
        metrics: metrics,
        parseNote: jCnt > 0 ? "JSON에서 3D 수치 " + jCnt + "개 항목을 읽었어요." : "비교할 수 있는 3D 수치 필드가 없어요."
      };
    }

    // Free-form Korean/English fallback
    var triM = /(?:삼각형|triangles?|tris)\s*[:=]?\s*([0-9,]+)/i.exec(text);
    if (triM) metrics.triangles = parseInt(triM[1].replace(/,/g, ""), 10);
    var hM = /(?:높이|height)\s*[:=]?\s*([0-9.]+)/i.exec(text);
    if (hM) metrics.height = roundNum(Number(hM[1]), 3);
    var minYM = /(?:minY|발바닥\s*y?|groundY)\s*[:=]?\s*(-?[0-9.]+)/i.exec(text);
    if (minYM) metrics.minY = roundNum(Number(minYM[1]), 3);
    var jM = /(?:관절|본|joints?|bones?)\s*[:=]?\s*(\d+)/i.exec(text);
    if (jM) metrics.joints = parseInt(jM[1], 10);
    var matM = /(?:머티리얼|재질|materials?)\s*[:=]?\s*(\d+)/i.exec(text);
    if (matM) metrics.materials = parseInt(matM[1], 10);
    var kbM = /(?:용량|sizeKB|fileSizeKB)\s*[:=]?\s*([0-9.]+)/i.exec(text);
    if (kbM) metrics.fileSizeKB = roundNum(Number(kbM[1]), 1);
    var aM = /(?:애니메이션|모션|animations?)\s*[:=]?\s*(\d+)\s*개?/i.exec(text);
    if (aM) metrics.animations = { countOnly: parseInt(aM[1], 10) };

    var sRe = /\b(head|rarm|larm|core|legs|shell|hand|weapon)\s*[:=]\s*[\[(]\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*[\])]/gi;
    var sm;
    while ((sm = sRe.exec(text)) !== null) {
      metrics.sockets[sm[1].toLowerCase()] = { x: Number(sm[2]), y: Number(sm[3]), z: Number(sm[4]) };
    }

    var tCnt = countAi3dFields(metrics);
    return {
      ok: tCnt > 0,
      sourceFormat: "text",
      parsedFieldCount: tCnt,
      metrics: metrics,
      parseNote: tCnt > 0 ? "답변 문구에서 3D 수치 " + tCnt + "개 항목을 추출했어요." : "비교할 수 있는 3D 수치를 찾지 못했어요. [AI에게 수치 요청 복사]를 사용해 보세요."
    };
  }

  function compareAiMetricsWithModel3d(parsedAi, modelReport) {
    if (!parsedAi || !parsedAi.ok || !modelReport || !modelReport.measured) {
      return {
        summary: { status: "empty", label: "대조 대기 중", matchCount: 0, closeCount: 0, mismatchCount: 0, infoCount: 0 },
        items: []
      };
    }

    var ai = parsedAi.metrics;
    var real = modelReport.measured;
    var b = real.bbox3d;
    var items = [];

    if (ai.triangles !== null) {
      var refT = Math.max(1, real.triangleCount);
      var tDiffPct = roundNum((Math.abs(ai.triangles - real.triangleCount) / refT) * 100, 1);
      var tSt = tDiffPct <= 10 ? "match" : tDiffPct <= 25 ? "close" : "mismatch";
      items.push({
        id: "triangles",
        label: "삼각형 수",
        aiText: ai.triangles.toLocaleString() + " tris",
        measuredText: real.triangleCount.toLocaleString() + " tris",
        status: tSt,
        deltaText: tDiffPct === 0 ? "일치" : "편차 " + tDiffPct + "%"
      });
    }

    if (ai.height !== null && !b.empty) {
      var hDiffPct = b.height > 0 ? roundNum((Math.abs(ai.height - b.height) / b.height) * 100, 1) : 100;
      var hSt = hDiffPct <= 5 ? "match" : hDiffPct <= 15 ? "close" : "mismatch";
      items.push({
        id: "height",
        label: "캐릭터 높이",
        aiText: String(ai.height),
        measuredText: String(b.height),
        status: hSt,
        deltaText: "편차 " + hDiffPct + "%"
      });
    }

    if (ai.minY !== null && !b.empty) {
      var mDiff = roundNum(Math.abs(ai.minY - b.minY), 3);
      var mSt = mDiff <= 0.05 ? "match" : mDiff <= 0.15 ? "close" : "mismatch";
      items.push({
        id: "minY",
        label: "발바닥 기준선(minY)",
        aiText: String(ai.minY),
        measuredText: String(b.minY),
        status: mSt,
        deltaText: "차이 " + mDiff
      });
    }

    if (ai.animations !== null) {
      if (Array.isArray(ai.animations)) {
        var realLow = real.animationNames.map(function (n) { return n.toLowerCase(); });
        var missing = ai.animations.filter(function (n) { return realLow.indexOf(n.toLowerCase()) === -1; });
        var aSt = missing.length === 0 && ai.animations.length === real.animationCount
          ? "match"
          : missing.length === 0
            ? "close"
            : "mismatch";
        items.push({
          id: "animations",
          label: "애니메이션 클립",
          aiText: ai.animations.length + "개 (" + (ai.animations.join(", ") || "없음") + ")",
          measuredText: real.animationCount + "개 (" + (real.animationNames.join(", ") || "없음") + ")",
          status: aSt,
          deltaText: missing.length > 0 ? "누락: " + missing.join(", ") : "클립명 확인됨"
        });
      } else {
        var cnt = ai.animations.countOnly;
        var acSt = cnt === real.animationCount ? "match" : "mismatch";
        items.push({
          id: "animations",
          label: "애니메이션 수",
          aiText: cnt + "개",
          measuredText: real.animationCount + "개",
          status: acSt,
          deltaText: acSt === "match" ? "일치" : "개수 불일치"
        });
      }
    }

    if (ai.joints !== null) {
      var jSt = ai.joints === real.jointCount ? "match" : Math.abs(ai.joints - real.jointCount) <= 2 ? "close" : "mismatch";
      items.push({
        id: "joints",
        label: "관절(본) 수",
        aiText: ai.joints + "개",
        measuredText: real.jointCount + "개",
        status: jSt,
        deltaText: jSt === "match" ? "일치" : "차이 " + Math.abs(ai.joints - real.jointCount) + "개"
      });
    }

    if (ai.materials !== null) {
      var matSt = ai.materials === real.materialCount ? "match" : "close";
      items.push({
        id: "materials",
        label: "재질(머티리얼) 수",
        aiText: ai.materials + "개",
        measuredText: real.materialCount + "개",
        status: matSt,
        deltaText: matSt === "match" ? "일치" : "개수 차이"
      });
    }

    if (ai.fileSizeKB !== null) {
      var fDiffPct = real.fileSizeKB > 0 ? roundNum((Math.abs(ai.fileSizeKB - real.fileSizeKB) / real.fileSizeKB) * 100, 1) : 100;
      var fSt = fDiffPct <= 15 ? "match" : fDiffPct <= 35 ? "close" : "mismatch";
      items.push({
        id: "fileSizeKB",
        label: "파일 용량",
        aiText: ai.fileSizeKB + " KB",
        measuredText: real.fileSizeKB + " KB",
        status: fSt,
        deltaText: "편차 " + fDiffPct + "%"
      });
    }

    // 3D socket coordinate check against actual bbox3d
    if (!b.empty && ai.sockets) {
      var sKeys = Object.keys(ai.sockets);
      var margin = Math.max(0.15 * b.height, 0.08);
      for (var i = 0; i < sKeys.length; i++) {
        var sk = sKeys[i];
        var v = ai.sockets[sk];
        var inside =
          v.x >= b.minX && v.x <= b.maxX &&
          v.y >= b.minY && v.y <= b.maxY &&
          v.z >= b.minZ && v.z <= b.maxZ;
        var near = !inside &&
          v.x >= b.minX - margin && v.x <= b.maxX + margin &&
          v.y >= b.minY - margin && v.y <= b.maxY + margin &&
          v.z >= b.minZ - margin && v.z <= b.maxZ + margin;

        items.push({
          id: "socket:" + sk,
          label: "3D 소켓 " + sk,
          aiText: "(" + roundNum(v.x, 2) + ", " + roundNum(v.y, 2) + ", " + roundNum(v.z, 2) + ")",
          measuredText: inside ? "3D 영역 내부" : near ? "표면 근처" : "영역 밖(허공)",
          status: inside ? "match" : near ? "close" : "mismatch",
          deltaText: inside ? "바운딩 박스 적중" : near ? "경계 근접 — 미세 보정 권장" : "허공에 찍혀 있음 — 좌표 보정 필요"
        });
      }
    }

    var matchCount = 0;
    var closeCount = 0;
    var mismatchCount = 0;
    var infoCount = 0;
    for (var k = 0; k < items.length; k++) {
      if (items[k].status === "match") matchCount += 1;
      else if (items[k].status === "close") closeCount += 1;
      else if (items[k].status === "mismatch") mismatchCount += 1;
      else infoCount += 1;
    }

    var status = mismatchCount > 0 ? "mismatch" : closeCount > 0 ? "close" : matchCount > 0 ? "match" : "empty";
    var label = mismatchCount > 0
      ? "불일치 " + mismatchCount + "건 (수정 권장)"
      : closeCount > 0
        ? "미세 차이 " + closeCount + "건 (육안 확인)"
        : matchCount > 0
          ? "AI 판단 · 3D 실측 일치 (" + matchCount + "건)"
          : "비교할 항목 없음";

    return {
      summary: { status: status, label: label, matchCount: matchCount, closeCount: closeCount, mismatchCount: mismatchCount, infoCount: infoCount },
      items: items
    };
  }

  function buildSampleAi3dMetricsJson(modelReport) {
    var m = modelReport && modelReport.measured ? modelReport.measured : null;
    if (!m) return JSON.stringify({ triangles: 1200, height: 1.8, minY: 0, animations: ["Idle", "Walk"], joints: 12, materials: 1, fileSizeKB: 120, sockets: { head: [0, 1.6, 0] } }, null, 2);
    var b = m.bbox3d;
    return JSON.stringify({
      triangles: m.triangleCount,
      height: b.height,
      width: b.width,
      depth: b.depth,
      minY: b.minY,
      animations: m.animationNames,
      joints: m.jointCount,
      materials: m.materialCount,
      fileSizeKB: m.fileSizeKB,
      sockets: {
        head: [roundNum(b.centerX, 2), roundNum(b.minY + b.height * 0.85, 2), roundNum(b.centerZ, 2)],
        rarm: [roundNum(b.minX + b.width * 0.85, 2), roundNum(b.minY + b.height * 0.55, 2), roundNum(b.centerZ, 2)]
      },
      notes: "실측 기준 예시 수치 (AI 답변으로 덮어써서 대조하세요)"
    }, null, 2);
  }

  function build3dDiscrepancyFixPrompt(comparison, humanVerdict, humanNote, filename) {
    var safeFile = sanitizeText(filename || "model.glb") || "model.glb";
    var safeNote = sanitizeText(humanNote || "");
    var diffs = (comparison && Array.isArray(comparison.items) ? comparison.items : []).filter(function (it) {
      return it.status === "mismatch" || it.status === "close";
    });
    var verdict = humanVerdict === "pass"
      ? "일치함 (참고 기록)"
      : humanVerdict === "mismatch"
        ? "어긋남 · 수정 필요"
        : diffs.some(function (it) { return it.status === "mismatch"; })
          ? "3D 자동 대조 불일치 감지"
          : "미세 차이 보정 권장";

    var lines = [
      "[3D 모델 AI 수치 판단 vs 실측 대조 수정 요청]",
      "",
      "[의도 잠금 헤더 · Intent-Lock]",
      "- 대상 파일: " + safeFile,
      "- 좌표계 기준: 3D 로컬 원점 (0, 0, 0), Y-Up",
      "- 검수 판정: " + verdict,
      ""
    ];
    if (diffs.length > 0) {
      lines.push("[보정이 필요한 항목]");
      for (var i = 0; i < diffs.length; i++) {
        lines.push("- " + diffs[i].label + ": AI 판단 `" + diffs[i].aiText + "` vs 실제 측정 `" + diffs[i].measuredText + "` (" + diffs[i].deltaText + ")");
      }
      lines.push("");
    }
    if (safeNote) {
      lines.push("[사람 육안 메모]", safeNote, "");
    }
    lines.push(
      "[수정 지시]",
      "1. 적용 전 대상 파일·포맷·좌표계(Y-Up 로컬 원점)를 3줄로 복창하고, 다르면 멈추고 확인을 요청해 줘.",
      "2. 위 불일치 항목을 실제 .glb/.gltf 바운딩 박스·폴리곤·애니메이션·소켓 좌표 기준으로 다시 보정해 줘.",
      "3. 추정치 대신 실제 측정 JSON 수치를 다시 보고해 줘.",
      "4. 적용 후 정면·측면·후면 스크린샷을 비교해 보고해 줘."
    );
    return lines.join("\n");
  }

  function drawTag3d(ctx, text, x, y, bg, fg, cw, ch) {
    ctx.save();
    ctx.font = "bold 11px sans-serif";
    var padX = 5;
    var w = Math.ceil(ctx.measureText(text).width) + padX * 2;
    var h = 17;
    var bx = Math.max(2, Math.min(cw - w - 2, Math.round(x)));
    var by = Math.max(2, Math.min(ch - h - 2, Math.round(y)));
    ctx.fillStyle = bg;
    ctx.fillRect(bx, by, w, h);
    ctx.fillStyle = fg;
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + padX, by + h / 2 + 0.5);
    ctx.restore();
  }

  /**
   * Pure Canvas 2D orthographic 3D projection renderer for .glb/.gltf inspection.
   */
  function renderModel3dCanvas(canvas, parsed, opts) {
    if (!canvas) return;
    var o = opts || {};
    var ctx = canvas.getContext("2d");
    var cw = canvas.width;
    var ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    // Calm studio backdrop
    var grad = ctx.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0, "#f0f4f2");
    grad.addColorStop(1, "#dde4e0");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    if (!parsed || !parsed.ok) return;

    if (!parsed.previewGeometry || !parsed.previewGeometry.hasGeometry) {
      ctx.save();
      ctx.fillStyle = "#4b5563";
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("와이어프레임 미리보기 미확인", cw / 2, ch / 2 - 10);
      ctx.font = "12px sans-serif";
      ctx.fillText(
        parsed.hasMissingExternalBuffers
          ? "외부 .bin 파일이 없어 메타데이터만 점검했습니다 (.glb 단일 파일 권장)."
          : "표시할 삼각형 정점 버퍼가 없습니다.",
        cw / 2,
        ch / 2 + 14
      );
      ctx.restore();
      return;
    }

    var b = parsed.bbox3d;
    var yaw = typeof o.yawRad === "number" ? o.yawRad : 0.65;
    var pitch = typeof o.pitchRad === "number" ? o.pitchRad : 0.3;
    var cy = Math.cos(yaw);
    var sy = Math.sin(yaw);
    var cp = Math.cos(pitch);
    var sp = Math.sin(pitch);

    var targetX = b.centerX;
    var targetY = b.centerY;
    var targetZ = b.centerZ;
    var maxSpan = Math.max(b.width, b.height, b.depth, 0.25);

    // Keep the camera framed around the model itself; nearby sockets expand slightly, far outliers clamp to edge markers.
    var showOverlay = Boolean(o.showOverlay);
    var aiSockets = showOverlay && o.aiMetrics && o.aiMetrics.sockets ? o.aiMetrics.sockets : {};
    var aiKeys = Object.keys(aiSockets);
    var baseSpan = maxSpan;
    for (var ski = 0; ski < aiKeys.length; ski++) {
      var sv = aiSockets[aiKeys[ski]];
      var sDist = Math.max(Math.abs(sv.x - targetX), Math.abs(sv.y - targetY), Math.abs(sv.z - targetZ)) * 2;
      if (sDist > maxSpan && sDist <= baseSpan * 2.2) maxSpan = sDist;
    }

    var scale = (Math.min(cw, ch) * 0.66) / maxSpan;
    var cxScreen = cw / 2;
    var cyScreen = ch / 2 - 4;

    function project(x, y, z) {
      var rx = x - targetX;
      var ry = y - targetY;
      var rz = z - targetZ;
      var x1 = rx * cy - rz * sy;
      var z1 = rx * sy + rz * cy;
      var y2 = ry * cp - z1 * sp;
      var z2 = ry * sp + z1 * cp;
      return {
        x: cxScreen + x1 * scale,
        y: cyScreen - y2 * scale,
        z: z2
      };
    }

    // Ground plane Y=0 grid
    var gridHalf = Math.max(0.5, Math.ceil(Math.max(b.width, b.depth, 0.8) * 1.2) / 2);
    var steps = 4;
    ctx.save();
    ctx.strokeStyle = "rgba(22, 58, 53, 0.16)";
    ctx.lineWidth = 1;
    for (var g = -steps; g <= steps; g++) {
      var coord = (g / steps) * gridHalf;
      var p1 = project(b.centerX + coord, 0, b.centerZ - gridHalf);
      var p2 = project(b.centerX + coord, 0, b.centerZ + gridHalf);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      var p3 = project(b.centerX - gridHalf, 0, b.centerZ + coord);
      var p4 = project(b.centerX + gridHalf, 0, b.centerZ + coord);
      ctx.beginPath(); ctx.moveTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.stroke();
    }
    ctx.restore();

    // Wireframe edges
    var verts = parsed.previewGeometry.vertices;
    var edges = parsed.previewGeometry.edges;
    var projVerts = new Array(verts.length / 3);
    for (var vi = 0; vi < projVerts.length; vi++) {
      projVerts[vi] = project(verts[vi * 3], verts[vi * 3 + 1], verts[vi * 3 + 2]);
    }
    ctx.save();
    ctx.strokeStyle = "rgba(22, 58, 53, 0.72)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var ei = 0; ei < edges.length; ei += 2) {
      var a = projVerts[edges[ei]];
      var c = projVerts[edges[ei + 1]];
      if (!a || !c) continue;
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
    }
    ctx.stroke();
    ctx.restore();

    // Measured bbox3d & floor origin overlay
    if (showOverlay && !b.empty) {
      var boxCorners = [
        project(b.minX, b.minY, b.minZ), project(b.maxX, b.minY, b.minZ),
        project(b.maxX, b.minY, b.maxZ), project(b.minX, b.minY, b.maxZ),
        project(b.minX, b.maxY, b.minZ), project(b.maxX, b.maxY, b.minZ),
        project(b.maxX, b.maxY, b.maxZ), project(b.minX, b.maxY, b.maxZ)
      ];
      var bEdges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
      ctx.save();
      ctx.strokeStyle = "rgba(16, 185, 129, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (var bi = 0; bi < bEdges.length; bi++) {
        var bc1 = boxCorners[bEdges[bi][0]];
        var bc2 = boxCorners[bEdges[bi][1]];
        ctx.moveTo(bc1.x, bc1.y);
        ctx.lineTo(bc2.x, bc2.y);
      }
      ctx.stroke();
      ctx.restore();

      // Origin (0,0,0) marker
      var orig = project(0, 0, 0);
      ctx.save();
      ctx.fillStyle = "#10b981";
      ctx.beginPath();
      ctx.arc(orig.x, orig.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawTag3d(ctx, "Y=0 원점", orig.x - 28, orig.y + 10, "rgba(16, 185, 129, 0.92)", "#ffffff", cw, ch);
    }

    // AI 3D socket pins (clamp far off-screen outliers to canvas edge with dashed guide line)
    if (showOverlay && aiKeys.length > 0) {
      var edgePad = 18;
      for (var ak = 0; ak < aiKeys.length; ak++) {
        var name = aiKeys[ak];
        var vec = aiSockets[name];
        var pt = project(vec.x, vec.y, vec.z);
        var isOff = pt.x < edgePad || pt.x > cw - edgePad || pt.y < edgePad || pt.y > ch - edgePad;
        var drawX = Math.max(edgePad, Math.min(cw - edgePad, pt.x));
        var drawY = Math.max(edgePad, Math.min(ch - edgePad, pt.y));
        if (isOff) {
          ctx.save();
          ctx.strokeStyle = "rgba(225, 29, 72, 0.55)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(cxScreen, cyScreen);
          ctx.lineTo(drawX, drawY);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.fillStyle = "#e11d48";
        ctx.beginPath();
        ctx.arc(drawX, drawY, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        ctx.restore();
        var pinLabel = isOff ? name + " (영역 밖)" : name;
        var labelX = drawX > cw * 0.62 ? drawX - (pinLabel.length * 7 + 16) : drawX + 8;
        drawTag3d(ctx, pinLabel, labelX, drawY - 8, "rgba(225, 29, 72, 0.92)", "#ffffff", cw, ch);
      }
    }
  }

  var DEFAULT_3D_VERIFIER_CONFIG = {
    triBudget: 15000,
    groundTolM: 0.02,
    minHeightM: 1.4,
    maxHeightM: 2.0,
    characterRole: "fixed",
    enforceSockets: false,
    requiredSockets: ["head", "rarm", "larm", "core", "legs", "shell"],
    requiredClips: ["Idle", "Walk", "Run", "Action", "Hit"]
  };

  function normalizeListParam(val, fallback) {
    if (Array.isArray(val)) {
      return val.map(function (v) { return String(v || "").trim(); }).filter(Boolean);
    }
    if (typeof val === "string") {
      return val.split(/[\r\n,;]+/).map(function (v) { return v.trim(); }).filter(Boolean);
    }
    return fallback.slice();
  }

  function normalizeContractConfig(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var triBudget = Number(src.triBudget);
    var groundTolM = Number(src.groundTolM);
    var minHeightM = Number(src.minHeightM);
    var maxHeightM = Number(src.maxHeightM);
    return {
      triBudget: Number.isFinite(triBudget) && triBudget > 0 ? Math.round(triBudget) : DEFAULT_3D_VERIFIER_CONFIG.triBudget,
      groundTolM: Number.isFinite(groundTolM) && groundTolM >= 0 ? groundTolM : DEFAULT_3D_VERIFIER_CONFIG.groundTolM,
      minHeightM: Number.isFinite(minHeightM) && minHeightM >= 0 ? minHeightM : DEFAULT_3D_VERIFIER_CONFIG.minHeightM,
      maxHeightM: Number.isFinite(maxHeightM) && maxHeightM > 0 ? maxHeightM : DEFAULT_3D_VERIFIER_CONFIG.maxHeightM,
      characterRole: src.characterRole === "customizable" ? "customizable" : "fixed",
      enforceSockets: Boolean(src.enforceSockets),
      requiredSockets: normalizeListParam(src.requiredSockets, DEFAULT_3D_VERIFIER_CONFIG.requiredSockets),
      requiredClips: normalizeListParam(src.requiredClips, DEFAULT_3D_VERIFIER_CONFIG.requiredClips)
    };
  }

  function matchesNamedToken(haystackName, targetName) {
    var raw = String(haystackName || "");
    var tgt = String(targetName || "").trim().toLowerCase();
    if (!raw || !tgt) return false;
    var low = raw.toLowerCase();
    if (low === tgt) return true;
    var escaped = tgt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    var re = new RegExp("(^|[^a-z0-9])" + escaped + "([^a-z0-9]|$)");
    if (re.test(low)) return true;
    // Handle camelCase boundaries such as SocketHead or Bip01Rarm
    var splitCamel = raw.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
    return re.test(splitCamel);
  }

  function verifyModel3dContract(parsed, config) {
    var cfg = normalizeContractConfig(config);
    if (!parsed || !parsed.ok) {
      var errMsg = (parsed && parsed.error) || "유효하지 않은 3D 파일이에요.";
      return {
        ok: false,
        status: "FAIL",
        errorCount: 1,
        warnCount: 0,
        checks: [{ id: "format", title: "1. 포맷 무결성", status: "fail", metric: "오류", detail: errMsg }],
        issues: [{ checkId: "format", severity: "error", message: errMsg }],
        summaryMeta: {
          missingSockets: [],
          matchedSockets: [],
          missingClips: [],
          zeroDurationClips: [],
          rootUnappliedScale: false,
          rootUnappliedRotation: false
        },
        measured: null,
        config: cfg
      };
    }

    var issues = [];
    var b = parsed.bbox3d || { minY: 0, height: 0, width: 0, depth: 0, empty: true };
    var rt = parsed.rootTransforms || { hasUnappliedScale: false, hasUnappliedRotation: false, issues: [] };
    var imgCount = typeof parsed.imageCount === "number" ? parsed.imageCount : 0;

    // 1. Format integrity
    var fmtStatus = "pass";
    var fmtDetail = parsed.format + " v" + parsed.gltfVersion + " 정상 (메시 " + parsed.meshCount + "개 · 프리머티브 " + parsed.primitiveCount + "개)";
    if (parsed.meshCount === 0 || parsed.triangleCount === 0) {
      fmtStatus = "fail";
      fmtDetail = "표시할 3D 메시나 삼각형 데이터가 없어요.";
      issues.push({ checkId: "format", severity: "error", message: "메시 또는 삼각형 수 0개 (유효한 지오메트리 누락)" });
    } else if (parsed.hasMissingExternalBuffers) {
      fmtStatus = "warn";
      fmtDetail = "외부 .bin 버퍼가 누락되어 메타데이터만 확인했습니다. 단일 .glb 패킹을 권장합니다.";
      issues.push({ checkId: "format", severity: "warn", message: "외부 .bin 파일 누락 (.glb 단일 파일 권장)" });
    }
    var chFormat = {
      id: "format",
      title: "1. 포맷 무결성",
      status: fmtStatus,
      metric: parsed.format + " v" + parsed.gltfVersion,
      detail: fmtDetail
    };

    // 2. Polycount / vertex / material / texture
    var polyStatus = "pass";
    var polyNotes = [];
    if (parsed.triangleCount > cfg.triBudget) {
      polyStatus = "fail";
      var overMsg = "삼각형 수 " + parsed.triangleCount.toLocaleString() + " > 예산 " + cfg.triBudget.toLocaleString();
      polyNotes.push(overMsg);
      issues.push({ checkId: "poly_material", severity: "error", message: overMsg });
    } else {
      polyNotes.push("삼각형 " + parsed.triangleCount.toLocaleString() + " / 예산 " + cfg.triBudget.toLocaleString());
    }
    polyNotes.push("버텍스 " + parsed.vertexCount.toLocaleString());
    if (parsed.materialCount === 0) {
      if (polyStatus === "pass") polyStatus = "warn";
      polyNotes.push("머티리얼 누락");
      issues.push({ checkId: "poly_material", severity: "warn", message: "머티리얼(materials)이 비어 있음" });
    } else {
      polyNotes.push("재질 " + parsed.materialCount);
    }
    if (parsed.textureCount === 0 && imgCount === 0) {
      if (polyStatus === "pass") polyStatus = "warn";
      polyNotes.push("텍스처/이미지 0개");
      issues.push({ checkId: "poly_material", severity: "warn", message: "텍스처/이미지 미포함 (단색 머티리얼 또는 누락 확인 필요)" });
    } else {
      polyNotes.push("텍스처 " + parsed.textureCount + "/이미지 " + imgCount);
    }
    var chPoly = {
      id: "poly_material",
      title: "2. 폴리곤 · 버텍스 · 머티리얼",
      status: polyStatus,
      metric: parsed.triangleCount.toLocaleString() + " / " + cfg.triBudget.toLocaleString() + " tris",
      detail: polyNotes.join(" · ")
    };

    // 3. Grounding (minY) / Height scale / Root transform
    var grStatus = "pass";
    var grNotes = [];
    if (b.empty) {
      grStatus = "warn";
      grNotes.push("바운딩 박스 미확인");
      issues.push({ checkId: "ground_scale_root", severity: "warn", message: "POSITION min/max 부재로 minY·키 미확인" });
    } else {
      var absMinY = Math.abs(b.minY);
      if (absMinY > cfg.groundTolM) {
        grStatus = "fail";
        var groundMsg = b.minY > 0
          ? ("발바닥 들림 (minY = +" + b.minY + "m)")
          : ("발바닥 묻힘 (minY = " + b.minY + "m)");
        grNotes.push(groundMsg);
        issues.push({ checkId: "ground_scale_root", severity: "error", message: groundMsg });
      } else {
        grNotes.push("접지 정상 (minY = " + b.minY + "m)");
      }
      if (b.height < cfg.minHeightM || b.height > cfg.maxHeightM) {
        if (grStatus === "pass") grStatus = "warn";
        var scaleMsg = "캐릭터 키 범위 이탈 (" + b.height + "m, 기준 " + cfg.minHeightM + "~" + cfg.maxHeightM + "m)";
        grNotes.push(scaleMsg);
        issues.push({ checkId: "ground_scale_root", severity: "warn", message: scaleMsg });
      } else {
        grNotes.push("키 " + b.height + "m");
      }
    }
    if (rt.hasUnappliedScale || rt.hasUnappliedRotation) {
      grStatus = "fail";
      var rtKinds = [];
      if (rt.hasUnappliedScale) rtKinds.push("스케일");
      if (rt.hasUnappliedRotation) rtKinds.push("회전");
      var rtMsg = "루트 노드 미적용 " + rtKinds.join("·") + " 감지" + (rt.issues.length ? " (" + rt.issues.slice(0, 2).join(", ") + ")" : "");
      grNotes.push(rtMsg);
      issues.push({ checkId: "ground_scale_root", severity: "error", message: rtMsg });
    } else {
      grNotes.push("루트 트랜스폼 단위 정상");
    }
    var chGround = {
      id: "ground_scale_root",
      title: "3. 접지(minY) · 키 · 루트 트랜스폼",
      status: grStatus,
      metric: b.empty ? "미확인" : ("minY " + b.minY + "m · " + b.height + "m"),
      detail: grNotes.join(" · ")
    };

    // 4. Bones / socket naming convention
    var allNames = []
      .concat(Array.isArray(parsed.nodeNames) ? parsed.nodeNames : [])
      .concat(Array.isArray(parsed.jointNames) ? parsed.jointNames : []);
    var matchedSockets = [];
    var missingSockets = [];
    cfg.requiredSockets.forEach(function (reqSock) {
      var found = allNames.some(function (nm) { return matchesNamedToken(nm, reqSock); });
      if (found) matchedSockets.push(reqSock);
      else missingSockets.push(reqSock);
    });
    var shouldEnforceSockets = cfg.characterRole === "customizable" || cfg.enforceSockets;
    var sockStatus;
    var sockDetail;
    if (cfg.requiredSockets.length === 0) {
      sockStatus = "info";
      sockDetail = "필수 소켓 목록이 비어 있어요.";
    } else if (missingSockets.length === 0) {
      sockStatus = "pass";
      sockDetail = "필수 소켓 " + matchedSockets.length + "개 전부 확인 (" + matchedSockets.join(", ") + ").";
    } else if (shouldEnforceSockets) {
      sockStatus = "fail";
      var sockMsg = "필수 소켓 누락: " + missingSockets.join(", ");
      sockDetail = sockMsg + (matchedSockets.length ? " (확인됨: " + matchedSockets.join(", ") + ")" : "");
      issues.push({ checkId: "sockets", severity: "error", message: sockMsg });
    } else {
      sockStatus = "info";
      sockDetail = "고정 외형 모드(미강제) — 미발견 소켓: " + missingSockets.join(", ");
    }
    var chSockets = {
      id: "sockets",
      title: "4. 본 · 소켓 이름 규약",
      status: sockStatus,
      metric: matchedSockets.length + " / " + cfg.requiredSockets.length + "개",
      detail: sockDetail
    };

    // 5. Animation clips & zero-duration check
    var clips = Array.isArray(parsed.animationClips) ? parsed.animationClips : [];
    var missingClips = [];
    var zeroDurationClips = [];
    clips.forEach(function (cl) {
      if (!cl || typeof cl.durationSec !== "number" || cl.durationSec <= 0) {
        zeroDurationClips.push((cl && cl.name) || "unnamed");
      }
    });
    cfg.requiredClips.forEach(function (reqClip) {
      var foundClip = clips.some(function (cl) { return matchesNamedToken(cl && cl.name, reqClip); });
      if (!foundClip) missingClips.push(reqClip);
    });
    var animStatus = "pass";
    var animNotes = [];
    if (cfg.requiredClips.length > 0 && missingClips.length > 0) {
      animStatus = "fail";
      var mcMsg = "누락 클립: " + missingClips.join(", ");
      animNotes.push(mcMsg);
      issues.push({ checkId: "animations", severity: "error", message: mcMsg });
    }
    if (zeroDurationClips.length > 0) {
      animStatus = "fail";
      var zcMsg = "길이 0초 클립: " + zeroDurationClips.join(", ");
      animNotes.push(zcMsg);
      issues.push({ checkId: "animations", severity: "error", message: zcMsg });
    }
    if (animNotes.length === 0) {
      animNotes.push(clips.length > 0
        ? ("클립 " + clips.length + "개 정상 (" + clips.slice(0, 6).map(function (c) { return c.name + " " + c.durationSec + "s"; }).join(", ") + ")")
        : "필수 클립 없음 (정적 메시)");
    }
    var chAnims = {
      id: "animations",
      title: "5. 애니메이션 클립",
      status: animStatus,
      metric: clips.length + "개 (요구 " + cfg.requiredClips.length + ")",
      detail: animNotes.join(" · ")
    };

    var checks = [chFormat, chPoly, chGround, chSockets, chAnims];
    var errorCount = 0;
    var warnCount = 0;
    for (var ii = 0; ii < issues.length; ii++) {
      if (issues[ii].severity === "error") errorCount += 1;
      else warnCount += 1;
    }
    var overallStatus = errorCount > 0 ? "FAIL" : (warnCount > 0 ? "WARN" : "PASS");

    return {
      ok: errorCount === 0,
      status: overallStatus,
      errorCount: errorCount,
      warnCount: warnCount,
      checks: checks,
      issues: issues,
      summaryMeta: {
        missingSockets: missingSockets,
        matchedSockets: matchedSockets,
        missingClips: missingClips,
        zeroDurationClips: zeroDurationClips,
        rootUnappliedScale: Boolean(rt.hasUnappliedScale),
        rootUnappliedRotation: Boolean(rt.hasUnappliedRotation)
      },
      measured: parsed,
      config: cfg
    };
  }

  function build3dEvidenceObject(contractReport) {
    var rep = contractReport || {};
    var p = rep.measured;
    var b = (p && p.bbox3d) || { minY: 0, height: 0, width: 0, depth: 0 };
    var meta = rep.summaryMeta || {};
    var filename = p ? p.filename : "invalid.glb";
    var status = rep.status || "FAIL";
    var summary = filename + " · 3D 5대 역검증 " + status +
      " (오류 " + (rep.errorCount || 0) + " · 경고 " + (rep.warnCount || 0) + ")";
    return {
      mode: "3d-glb",
      type: "3d_glb_verify",
      filename: filename,
      result: status,
      summary: summary,
      measured: p ? {
        format: p.format,
        triangleCount: p.triangleCount,
        vertexCount: p.vertexCount,
        materialCount: p.materialCount,
        textureCount: p.textureCount,
        imageCount: typeof p.imageCount === "number" ? p.imageCount : 0,
        minY: b.minY,
        height: b.height,
        width: b.width,
        depth: b.depth,
        rootUnappliedScale: Boolean(meta.rootUnappliedScale),
        rootUnappliedRotation: Boolean(meta.rootUnappliedRotation),
        missingSockets: meta.missingSockets || [],
        missingClips: meta.missingClips || [],
        zeroDurationClips: meta.zeroDurationClips || []
      } : null,
      issues: Array.isArray(rep.issues) ? rep.issues.slice() : [],
      timestamp: new Date().toISOString()
    };
  }

  function build3dContractFixPrompt(contractReport, project) {
    var rep = contractReport || { issues: [], checks: [], status: "FAIL" };
    var p = rep.measured;
    var safeFile = sanitizeText((p && p.filename) || "model.glb") || "model.glb";
    var engine = (project && project.meta && project.meta.engine) || "godot4";
    var engineName = engine === "threejs" ? "Web / Three.js" : (engine === "canvas2d" ? "Web / Canvas2D" : "Godot 4");
    var issues = Array.isArray(rep.issues) ? rep.issues : [];

    var lines = [
      "[의도 잠금 헤더 · Intent-Lock]",
      "- 대상 파일: " + safeFile + " (3D .glb/.gltf)",
      "- 대상 엔진: " + engineName + " (코딩 에이전트 스크립트 / 엔진 임포트 기준)",
      "- 좌표계 기준: Y-Up, 1 unit = 1m, 발바닥 원점 minY = 0.0m, 루트 scale = [1, 1, 1]",
      "- 절대 금지: 통과한 정상 항목은 건드리지 말고 아래 검출된 불일치 항목만 수정하세요.",
      "",
      "[실행 전 복창 게이트 · Echo-Before-Execute]",
      "보정 전 아래 5대 항목(대상 파일·엔진·수정 대상 결함·유지 항목·검증 방법)을 5줄로 먼저 복창하고, 불일치 시 즉시 중단하세요.",
      "",
      "[3D 모델 불일치 항목 원클릭 보정 지시문]"
    ];
    if (issues.length === 0) {
      lines.push("- 검출된 불일치 항목이 없습니다 (모든 5대 역검증 항목 PASS).");
    } else {
      for (var i = 0; i < issues.length; i++) {
        var it = issues[i];
        lines.push((i + 1) + ". [" + (it.severity === "error" ? "오류" : "경고") + "] " + it.message);
      }
      lines.push(
        "",
        "[엔진·스크립트 보정 지침]",
        "- 발바닥 들림/묻힘(minY) 오차는 모델 하위 메시 오프셋을 이동해 minY = 0.0m로 맞추세요.",
        "- 루트 스케일/회전은 단위 행렬(scale=[1,1,1], rotation=[0,0,0,1])로 베이크·적용하세요.",
        "- 삼각형 예산 초과 시 단순화(LOD/데시메이션) 스크립트로 예산 이하로 줄이고 실측 tris를 다시 보고하세요.",
        "- 누락 소켓(head/rarm/larm/core/legs/shell)과 누락/0초 애니메이션 클립은 엔진 임포트 후처리 스크립트나 에셋 생성 단계에서 보완한 뒤, 재검수 JSON과 정면·측면·후면 스크린샷을 보고하세요."
      );
    }
    return lines.join("\n");
  }

  return {
    AI_3D_METRICS_REQUEST_PROMPT: AI_3D_METRICS_REQUEST_PROMPT,
    DEFAULT_3D_VERIFIER_CONFIG: DEFAULT_3D_VERIFIER_CONFIG,
    build3dAiMetricsRequestPrompt: build3dAiMetricsRequestPrompt,
    parseGlbArrayBuffer: parseGlbArrayBuffer,
    parseGltfJsonText: parseGltfJsonText,
    parseModelFileData: parseModelFileData,
    analyzeModel3d: analyzeModel3d,
    verifyModel3dContract: verifyModel3dContract,
    build3dEvidenceObject: build3dEvidenceObject,
    build3dContractFixPrompt: build3dContractFixPrompt,
    parseAi3dMetricsText: parseAi3dMetricsText,
    compareAiMetricsWithModel3d: compareAiMetricsWithModel3d,
    buildSampleAi3dMetricsJson: buildSampleAi3dMetricsJson,
    build3dDiscrepancyFixPrompt: build3dDiscrepancyFixPrompt,
    renderModel3dCanvas: renderModel3dCanvas
  };
});
