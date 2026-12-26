import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const colorMetrics = require("../src/color-metrics.js");
const analysisCache = require("../src/analysis-cache.js");
const stateMod = require("../src/state.js");
const parser = require("../src/parser.js");
const rules = require("../src/rules.js");
const assembler = require("../src/assembler.js");
const storageMod = require("../src/storage.js");
const assetProcessor = require("../src/asset-processor.js");
const assetHandoff = require("../src/asset-handoff.js");
const assetQuality = require("../src/asset-quality.js");
const model3dInspector = require("../src/model3d-inspector.js");
const coreManifest = require("../src/core-manifest.js");
const coreIntent = require("../src/core-intent.js");
const corePersistence = require("../src/core-persistence.js");
const stationVerifiers = require("../src/station-verifiers.js");
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

function makeMemoryStorage(throwOnLarge = false, maxBytes = 0) {
  const data = new Map();
  return {
    get length() { return data.size; },
    getItem(k) { return data.has(k) ? data.get(k) : null; },
    setItem(k, v) {
      const str = String(v);
      if (throwOnLarge && str.length > maxBytes) {
        const err = new Error("QuotaExceededError");
        err.name = "QuotaExceededError";
        throw err;
      }
      data.set(k, str);
    },
    removeItem(k) { data.delete(k); },
    clear() { data.clear(); },
    keys() { return Array.from(data.keys()); }
  };
}

function runPrompt(store, text, activeMode = "auto") {
  if (activeMode !== "auto") {
    store.setMode(activeMode);
  }
  store.setInputText(text, false);
  const snap = store.getSnapshot();
  const hasImage = snap.assetOrder.length > 0;
  const hasOrigDesc = Boolean(snap.originalDescription && snap.originalDescription.trim());
  const parsed = parser.parseRequest(snap.currentInputText, {
    hasImage,
    hasOriginalDesc: hasOrigDesc,
    activeMode: snap.activeMode
  });
  const plan = rules.resolvePlan(snap, parsed);
  const assembled = assembler.assemblePrompt(plan);
  if (plan.status === "READY" && plan.taskSummary) {
    store.commitTask(plan.taskSummary);
  }
  return { parsed, plan, assembled, snap };
}

function makeFakeAsset(overrides = {}) {
  return {
    displayName: "sample.png",
    contentHash: "hash-" + Math.random().toString(16).slice(2, 10),
    mime: "image/png",
    format: "PNG",
    byteSize: 1200,
    width: 128,
    height: 128,
    hasAlphaChannel: true,
    alpha: {
      status: "INSPECTED",
      totalPixels: 16384,
      fullyTransparentCount: 1000,
      semiTransparentCount: 0,
      opaqueCount: 15384,
      hasFullyTransparent: true,
      hasSemiTransparent: false,
      isAllOpaque: false
    },
    previewUrl: "data:image/png;base64,iVBORw0KGgo=",
    ...overrides
  };
}

test("T01: single image only produces prompt without mandatory tech settings or guessing appearance", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset({ displayName: "secret_hero_v3.png" }));
  const { plan, assembled } = runPrompt(store, "");
  assert.equal(plan.status, "READY");
  assert.equal(assembled.ready, true);
  assert.equal(assembled.requiredAttachmentCount, 1);
  assert.match(assembled.promptText, /바로 쓸 수 있는지 판단/);
  assert.match(assembled.promptText, /기존 원화를 그대로 유지/);
  assert.match(assembled.promptText, /원본은 덮어쓰지 마/);
  assert.doesNotMatch(assembled.promptText, /secret_hero_v3\.png/);
  assert.doesNotMatch(assembled.promptText, /은색|갑옷|소총|드론/);
  assert.doesNotMatch(assembled.promptText, /T01/);
});

test("T02: text-only description works without requesting an image upload", () => {
  const store = stateMod.createStore();
  const { plan, assembled } = runPrompt(store, "하얀 탐사복의 작은 로봇");
  assert.equal(plan.status, "READY");
  assert.equal(assembled.requiredAttachmentCount, 0);
  assert.match(assembled.promptText, /하얀 탐사복의 작은 로봇/);
  assert.doesNotMatch(assembled.promptText, /첨부한|이미지.*없다면.*요청/);
});

test("T03: scoped edit '머리만 은색으로' locks outfit and other colors", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { assembled } = runPrompt(store, "머리만 은색으로");
  assert.match(assembled.promptText, /머리/);
  assert.match(assembled.promptText, /은색으로/);
  assert.match(assembled.promptText, /의상/);
  assert.match(assembled.promptText, /나머지 색은 모두 그대로 고정/);
});

test("T04: asymmetric front view preserves left-right details and leaves unseen back unconfirmed", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { assembled } = runPrompt(store, "앞모습만 있는 비대칭 캐릭터");
  assert.match(assembled.promptText, /좌우 비대칭 장식의 위치/);
  assert.match(assembled.promptText, /뒷면/);
  assert.match(assembled.promptText, /미확인/);
});

test("T05: image-based prompts have missing-attachment abort clause; text-only prompts do not", () => {
  const storeImg = stateMod.createStore();
  storeImg.addAsset(makeFakeAsset());
  const rImg = runPrompt(storeImg, "걷기 만들어 줘");
  assert.match(rImg.assembled.promptText, /읽을 수 없다면.*멈춰/);

  const storeTxt = stateMod.createStore();
  const rTxt = runPrompt(storeTxt, "하얀 탐사복의 작은 로봇");
  assert.doesNotMatch(rTxt.assembled.promptText, /읽을 수 없다면|다시 요청/);
});

test("T06: biped side 6-frame walk specifies alternating contacts, horizontal row, and 6->1 loop", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { assembled } = runPrompt(store, "두 발로 걷는 측면 캐릭터 6장 보행 만들어 줘");
  assert.match(assembled.promptText, /1번 한 발 앞 착지/);
  assert.match(assembled.promptText, /4번 반대 발 앞 착지/);
  assert.match(assembled.promptText, /가로 한 줄/);
  assert.match(assembled.promptText, /6번에서 1번으로/);
  assert.match(assembled.promptText, /캐릭터 본인의 좌우, 진행 방향, 카메라에 가까운 쪽/);
  assert.match(assembled.promptText, /통째로 좌우 반전하지 마/);
  assert.match(assembled.promptText, /자유로운 팔은 반대쪽 다리와 함께 전진/);
});

test("T07: two-handed rifle walk keeps both grip points and removes free-arm swing instruction", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { assembled } = runPrompt(store, "양손으로 소총을 들고 걷는 측면 6장 시트 만들어 줘");
  assert.match(assembled.promptText, /양손 소총의 두 파지점 유지를 최우선/);
  assert.doesNotMatch(assembled.promptText, /자유로운 팔은 반대쪽 다리와 함께 전진/);
  assert.doesNotMatch(assembled.promptText, /자유로운 팔/);
});

test("T08: floating drone walk forbids creating legs or feet", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { assembled } = runPrompt(store, "떠다니는 구형 드론 걷기 만들어 줘");
  assert.match(assembled.promptText, /부유/);
  assert.match(assembled.promptText, /발이나 다리를 새로 만들지 말고/);
  assert.doesNotMatch(assembled.promptText, /한 발 앞 착지/);
});

test("T09: ALICE multi-direction + 6-slot swap method advice separates fixed vs swappable and compares 2D vs 3D-to-2D", () => {
  const store = stateMod.createStore();
  const { assembled } = runPrompt(store, "다방향 이동과 신체 교체 6슬롯, 고정 장비 1개와 교체형 팔 1개 캐릭터 제작법 비교해 줘");
  assert.match(assembled.promptText, /고정 장비/);
  assert.match(assembled.promptText, /교체형 팔/);
  assert.match(assembled.promptText, /2D 제작 방식/);
  assert.match(assembled.promptText, /3D 기반 2D 출력/);
  assert.match(assembled.promptText, /투명 PNG 스프라이트 시트/);
  assert.match(assembled.promptText, /기본 몸체 1개/);
  assert.match(assembled.promptText, /다른 캐릭터의 기본값으로 넘기지 마/);

  // New character reset isolates conditions completely
  store.resetCharacter();
  const afterReset = runPrompt(store, "하얀 탐사복의 작은 로봇");
  assert.doesNotMatch(afterReset.assembled.promptText, /6개 신체 슬롯|3D 기반/);
});

test("T10: game-only thigh clipping triggers occlusion/draw-order diagnosis with no image edit instruction", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { assembled } = runPrompt(store, "그림은 정상인데 게임에서만 허벅지가 잘려");
  assert.equal(assembled.intent, "game_diagnosis");
  assert.match(assembled.promptText, /그림을 재생성하거나 수정하지 마/);
  assert.match(assembled.promptText, /가림 처리/);
  assert.match(assembled.promptText, /표시 순서/);
  assert.doesNotMatch(assembled.promptText, /손목 경계|새로 그려/);
});

test("T11 & T18: 4th frame left hand edit separates baseline & target, locks wrist boundary, protects original", () => {
  const store = stateMod.createStore();
  const baseId = store.addAsset(makeFakeAsset({ displayName: "approved.png", contentHash: "aaa111" }));
  store.approveAsset(baseId);
  store.addAsset(makeFakeAsset({ displayName: "frame4_bad.png", contentHash: "bbb222" }), "defect");
  const { assembled, snap } = runPrompt(store, "4번 왼손만 고쳐 줘");
  assert.equal(assembled.requiredAttachmentCount, 2);
  assert.match(assembled.promptText, /첫 번째 첨부는 승인본 기준 그림/);
  assert.match(assembled.promptText, /두 번째 첨부는 수정할 4번 프레임/);
  assert.match(assembled.promptText, /왼쪽 어깨에서 팔꿈치와 손목까지/);
  assert.match(assembled.promptText, /손목 경계까지만 수정/);
  assert.match(assembled.promptText, /오른손을 반전해 붙이지 마/);
  assert.match(assembled.promptText, /원본은 덮어쓰지 마/);
  assert.match(assembled.promptText, /이 범위만 편집할 수 없다면 전체를 다시 그리지 말고/);
  assert.equal(snap.originalAssetId, baseId);
});

test("T11 sheet: wide sprite sheet uses left-to-right ordinal cell description without asking to crop", () => {
  const store = stateMod.createStore();
  const baseId = store.addAsset(makeFakeAsset({ contentHash: "base-hash", width: 128, height: 128 }));
  store.approveAsset(baseId);
  store.addAsset(makeFakeAsset({ contentHash: "sheet-hash", width: 768, height: 128 }), "defect");
  const { assembled } = runPrompt(store, "4번 왼손만 고쳐 줘");
  assert.match(assembled.promptText, /두 번째 첨부 시트의 왼쪽에서 네 번째 칸/);
  assert.match(assembled.promptText, /별도로 자르라고 요구하지 말고/);
});

test("T12: missing background keeps background contrast/visibility marked unverified", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { assembled } = runPrompt(store, "걷기 만들어 줘");
  assert.match(assembled.promptText, /미확인/);
  assert.doesNotMatch(assembled.promptText, /시인성.*통과|대비.*확인됨/);
});

test("T13: alpha stats distinguish fully transparent, semi-transparent, and opaque accurately", () => {
  // 2x2 image: 1 transparent, 1 semi, 2 opaque
  const rgba = new Uint8ClampedArray([
    255, 0, 0, 0,
    0, 255, 0, 128,
    0, 0, 255, 255,
    255, 255, 0, 255
  ]);
  const stats = colorMetrics.analyzeAlphaPixels(rgba, 2, 2);
  assert.equal(stats.status, "INSPECTED");
  assert.equal(stats.hasFullyTransparent, true);
  assert.equal(stats.hasSemiTransparent, true);
  assert.equal(stats.isAllOpaque, false);
  assert.equal(stats.fullyTransparentCount, 1);
  assert.equal(stats.semiTransparentCount, 1);

  const hsl = colorMetrics.rgbToHsl(255, 0, 0);
  assert.equal(hsl.h, 0);
  assert.equal(hsl.s, 100);
  assert.equal(hsl.l, 50);
});

test("T14: yellow background + yellow detail/antenna robot forbids global color deletion", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { assembled } = runPrompt(store, "노란 배경의 로봇인데 노란 장식과 가는 안테나가 있어");
  assert.match(assembled.promptText, /일괄 삭제하지 말고/);
  assert.match(assembled.promptText, /안테나/);
});

test("T15: non-humanoid / stylized illustration forbids inventing human face or joints", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { assembled } = runPrompt(store, "비인간형 크리처 기준 그림 만들어 줘");
  assert.match(assembled.promptText, /얼굴이나 전신 관절을 임의로 확정하지 마/);
});

test("T16: content-hash cache isolates same-filename replacement and dedupes in-flight work", async () => {
  const cache = analysisCache.createAnalysisCache();
  let calls = 0;
  const runner = () => new Promise((resolve) => {
    calls += 1;
    setTimeout(() => resolve({ n: calls }), 20);
  });

  const [a, b] = await Promise.all([
    cache.getOrRun("hash-A", "image-meta", "v1", runner),
    cache.getOrRun("hash-A", "image-meta", "v1", runner)
  ]);
  assert.equal(calls, 1);
  assert.equal(b.deduped, true);
  assert.deepEqual(a.value, b.value);

  const c = await cache.getOrRun("hash-B", "image-meta", "v1", runner);
  assert.equal(calls, 2);
  assert.notEqual(a.key, c.key);

  const seq1 = cache.nextRequestSeq();
  const seq2 = cache.nextRequestSeq();
  assert.equal(cache.isLatestSeq(seq1), false);
  assert.equal(cache.isLatestSeq(seq2), true);
});

test("Overrides: '소총 없이 8장' clears prior rifle and 6-frame rule completely", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const first = runPrompt(store, "양손으로 소총을 들고 걷는 측면 6장 시트 만들어 줘");
  assert.match(first.assembled.promptText, /양손 소총/);
  assert.match(first.assembled.promptText, /6장|6칸/);

  const second = runPrompt(store, "소총 없이 8장");
  assert.match(second.assembled.promptText, /8장|8칸/);
  assert.doesNotMatch(second.assembled.promptText, /양손 소총/);
  assert.doesNotMatch(second.assembled.promptText, /6칸|6장/);
});

test("Overrides: '다섯 번째 오른손만' replaces prior 4th-frame left-hand rules completely", () => {
  const store = stateMod.createStore();
  const baseId = store.addAsset(makeFakeAsset({ contentHash: "h1" }));
  store.approveAsset(baseId);
  store.addAsset(makeFakeAsset({ contentHash: "h2" }), "defect");

  runPrompt(store, "4번 왼손만 고쳐 줘");
  const follow = runPrompt(store, "왼손만 다시");
  assert.match(follow.assembled.promptText, /4번 프레임/);
  assert.match(follow.assembled.promptText, /왼손/);

  const replaced = runPrompt(store, "다섯 번째 오른손만");
  assert.match(replaced.assembled.promptText, /5번 프레임/);
  assert.match(replaced.assembled.promptText, /오른손/);
  assert.doesNotMatch(replaced.assembled.promptText, /4번 프레임/);
  assert.doesNotMatch(replaced.assembled.promptText, /왼쪽 어깨/);
  assert.doesNotMatch(replaced.assembled.promptText, /왼손과 맞닿은/);
});

test("Game diagnosis after 4th left-hand follow-up does NOT leak Flip/UV/bone hypotheses (Appendix 4)", () => {
  const store = stateMod.createStore();
  const baseId = store.addAsset(makeFakeAsset({ contentHash: "h1" }));
  store.approveAsset(baseId);
  store.addAsset(makeFakeAsset({ contentHash: "h2" }), "defect");
  runPrompt(store, "4번 왼손만 고쳐 줘");
  runPrompt(store, "왼손만 다시");
  const diag = runPrompt(store, "그림은 정상이고 게임에서만 그래");
  assert.equal(diag.assembled.intent, "game_diagnosis");
  assert.match(diag.assembled.promptText, /4번 프레임의 왼손은/);
  assert.match(diag.assembled.promptText, /그림을 재생성하거나 수정하지 마/);
  assert.match(diag.assembled.promptText, /어떤 순서로 무엇을 확인할지/);
  assert.match(diag.assembled.promptText, /확인하지 않은 설정값이나 원인을 단정하지 마/);
  assert.doesNotMatch(diag.assembled.promptText, /Flip|음수 스케일|UV|소켓|본·|본\/|본\s*회전|뼈대/i);
});

test("Appendix 4 D15 exact input preserves symptom '뒤집혀 보여' without leaking engine hypotheses", () => {
  const store = stateMod.createStore();
  const diag = runPrompt(store, "4번 프레임의 왼손은 그림에서 정상인데 게임에서만 뒤집혀 보여. 어떻게 처리해야 해?");
  assert.equal(diag.assembled.intent, "game_diagnosis");
  assert.equal(diag.assembled.requiredAttachmentCount, 0);
  assert.match(diag.assembled.promptText, /4번 프레임의 왼손은 그림에서 정상인데 게임에서만 뒤집혀 보여/);
  assert.match(diag.assembled.promptText, /그림을 재생성하거나 수정하지 마/);
  assert.match(diag.assembled.promptText, /확인하지 않은 설정값이나 원인을 단정하지 마/);
  assert.doesNotMatch(diag.assembled.promptText, /Flip|음수 스케일|UV|소켓|본·|본\/|본\s*회전|뼈대/i);
});

test("Bare action with no image and no description prompts for character design first", () => {
  const store = stateMod.createStore();
  const { plan, assembled } = runPrompt(store, "걷기 만들어 줘");
  assert.equal(plan.status, "NEEDS_DESIGN");
  assert.equal(assembled.ready, false);
  assert.match(assembled.summary, /캐릭터 원화를 넣거나/);
});

test("Local file paths are sanitized out of prompts and SHA-256 matches known vector", () => {
  assert.equal(
    colorMetrics.sha256Hex("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  );
  const store = stateMod.createStore();
  const { assembled } = runPrompt(store, "C:\\Users\\test\\secret\\hero.png 하얀 로봇");
  assert.doesNotMatch(assembled.promptText, /C:\\Users\\test/);
  assert.match(assembled.promptText, /로컬 경로 제외/);
});

// --- v0.2 Feature Tests ---

test("v0.2 3D front A-pose: text-only generates orthographic symmetric A-pose rules", () => {
  const store = stateMod.createStore();
  const { plan, assembled } = runPrompt(store, "은색 장갑의 소형 로봇", "pose_3d_front");
  assert.equal(plan.intent, "pose_3d_front");
  assert.equal(assembled.ready, true);
  assert.equal(assembled.requiredAttachmentCount, 0);
  assert.match(assembled.promptText, /3D 캐릭터 제작·에셋화/);
  assert.match(assembled.promptText, /직교\(Orthographic\)/);
  assert.match(assembled.promptText, /대칭 A-포즈/);
  assert.match(assembled.promptText, /약 40°/);
  assert.match(assembled.promptText, /손가락을 서로 분리/);
  assert.match(assembled.promptText, /어깨너비/);
  assert.match(assembled.promptText, /수평 바닥면/);
  assert.match(assembled.promptText, /무기, 망토, 느슨한 끈/);
  assert.match(assembled.promptText, /그림자 없는 단색/);
  assert.match(assembled.promptText, /매트 3D 또는 셀셰이딩/);
});

test("v0.2 3D front A-pose: with reference image preserves appearance and asks to repose only", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { plan, assembled } = runPrompt(store, "", "pose_3d_front");
  assert.equal(plan.intent, "pose_3d_front");
  assert.equal(assembled.requiredAttachmentCount, 1);
  assert.match(assembled.promptText, /기존 외형, 얼굴, 비율, 색감, 문양과 마커는 그대로 유지/);
  assert.match(assembled.promptText, /포즈와 배경만 3D 생성용/);
  assert.match(assembled.promptText, /읽을 수 없다면.*멈춰/);
});

test("v0.2 3D multiview: missing front reference explicitly warns in unknowns", () => {
  const store = stateMod.createStore();
  const { plan, assembled } = runPrompt(store, "", "pose_3d_multiview");
  assert.equal(plan.intent, "pose_3d_multiview");
  assert.equal(plan.missingFrontReference, true);
  assert.equal(assembled.ready, true);
  assert.ok(plan.facts.unknowns.includes("정면 A-포즈 기준 그림 미첨부(첨부 권장)"));
  assert.match(assembled.promptText, /정면 A-포즈 기준 그림을 함께 첨부한 뒤/);
  assert.match(assembled.promptText, /100% 일치/);
  assert.match(assembled.promptText, /측면\(Side\)/);
  assert.match(assembled.promptText, /후면\(Back\)/);
});

test("v0.2 3D multiview: attached front reference clears missing warning", () => {
  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset());
  const { plan, assembled } = runPrompt(store, "", "pose_3d_multiview");
  assert.equal(plan.intent, "pose_3d_multiview");
  assert.equal(plan.missingFrontReference, false);
  assert.equal(assembled.requiredAttachmentCount, 1);
  assert.ok(!plan.facts.unknowns.includes("정면 A-포즈 기준 그림 미첨부(첨부 권장)"));
  assert.match(assembled.promptText, /첨부한 정면 A-포즈 기준 그림을 먼저 확인/);
});

test("v0.2 standalone equip: reflects project slot/equipment context and toggles 3D .glb vs 2D overlay", () => {
  const store = stateMod.createStore();
  store.updateProjectContext({
    slotCount: "6개 신체 슬롯",
    equipmentNote: "오른팔 커터, 왼팔 문짝 방패"
  });
  const r3d = runPrompt(store, "오른팔 커터", "standalone_equip");
  assert.equal(r3d.plan.intent, "standalone_equip");
  assert.equal(r3d.plan.equipUsage, "3d");
  assert.match(r3d.assembled.promptText, /캐릭터 몸체, 팔, 손, 얼굴을 절대 그리지 말고/);
  assert.match(r3d.assembled.promptText, /그림자 없는 단색 배경/);
  assert.match(r3d.assembled.promptText, /결합면, 손잡이, 스트랩/);
  assert.match(r3d.assembled.promptText, /6개 신체 슬롯/);
  assert.match(r3d.assembled.promptText, /오른팔 커터, 왼팔 문짝 방패/);
  assert.match(r3d.assembled.promptText, /3D Image-to-3D \(\.glb\)/);

  store.setEquipUsage("2d");
  const r2d = runPrompt(store, "왼팔 문짝 방패", "standalone_equip");
  assert.equal(r2d.plan.equipUsage, "2d");
  assert.match(r2d.assembled.promptText, /2D 오버레이용/);
  assert.doesNotMatch(r2d.assembled.promptText, /3D Image-to-3D \(\.glb\)/);
});

test("v0.2 storage: OFF by default, ON saves/restores, QuotaExceeded falls back to text-only, OFF/clear cleans keys", () => {
  const mem = makeMemoryStorage();
  assert.equal(storageMod.isEnabled(mem), false);

  const store = stateMod.createStore();
  store.addAsset(makeFakeAsset({ displayName: "tiny.png" }));
  store.setInputText("오른팔 커터", false);
  store.updateProjectContext({ slotCount: "6개 신체 슬롯", equipmentNote: "등 EV팩" });
  store.setMode("standalone_equip");
  store.setEquipUsage("2d");

  // Save is no-op while disabled
  const disabledSave = storageMod.saveSnapshot(store.getSnapshot(), mem);
  assert.equal(disabledSave.saved, false);
  assert.equal(mem.length, 0);

  // Enable and save
  storageMod.setEnabled(true, mem);
  assert.equal(storageMod.isEnabled(mem), true);
  const okSave = storageMod.saveSnapshot(store.getSnapshot(), mem);
  assert.equal(okSave.saved, true);
  assert.equal(okSave.imagesOmitted, false);

  const loaded = storageMod.loadSnapshot(mem);
  const restored = stateMod.createStore();
  restored.hydrateSnapshot(loaded);
  const snap = restored.getSnapshot();
  assert.equal(snap.currentInputText, "오른팔 커터");
  assert.equal(snap.activeMode, "standalone_equip");
  assert.equal(snap.equipUsage, "2d");
  assert.equal(snap.projectContext.slotCount, "6개 신체 슬롯");
  assert.equal(snap.projectContext.equipmentNote, "등 EV팩");
  assert.equal(snap.assetOrder.length, 1);

  // QuotaExceededError fallback strips images and preserves text/settings
  const tightMem = makeMemoryStorage(true, 600);
  storageMod.setEnabled(true, tightMem);
  const bigAsset = makeFakeAsset({
    previewUrl: "data:image/png;base64," + "A".repeat(2000)
  });
  const sQuota = stateMod.createStore();
  sQuota.addAsset(bigAsset);
  sQuota.setInputText("문짝 방패", false);
  sQuota.updateProjectContext({ equipmentNote: "왼팔 문짝 방패" });
  const quotaRes = storageMod.saveSnapshot(sQuota.getSnapshot(), tightMem);
  assert.equal(quotaRes.saved, true);
  assert.equal(quotaRes.imagesOmitted, true);
  assert.equal(quotaRes.reason, "QUOTA_EXCEEDED");
  const qLoaded = storageMod.loadSnapshot(tightMem);
  assert.equal(qLoaded.imagesOmittedDueToQuota, true);
  assert.equal(qLoaded.currentInputText, "문짝 방패");
  assert.equal(qLoaded.projectContext.equipmentNote, "왼팔 문짝 방패");
  assert.equal(qLoaded.assetOrder.length, 0);

  // Corrupted JSON clears cleanly without throwing
  mem.setItem(storageMod.DRAFT_KEY, "{broken json");
  assert.equal(storageMod.loadSnapshot(mem), null);
  assert.equal(mem.getItem(storageMod.DRAFT_KEY), null);

  // clearDraft keeps toggle enabled; disableAndClear removes both
  storageMod.saveSnapshot(store.getSnapshot(), mem);
  storageMod.clearDraft(mem);
  assert.equal(mem.getItem(storageMod.DRAFT_KEY), null);
  assert.equal(storageMod.isEnabled(mem), true);
  storageMod.disableAndClear(mem);
  assert.equal(mem.length, 0);
});

// --- v0.3 Asset Processor Pure Logic Tests ---

test("v0.3 flood-fill removes outer background ONLY and preserves identical interior ivory/skin pixels", () => {
  const w = 20;
  const h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const ivory = [245, 245, 240, 255];
  const outline = [25, 25, 30, 255];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isBoxBorder =
        (x >= 5 && x <= 14 && (y === 5 || y === 14)) ||
        (y >= 5 && y <= 14 && (x === 5 || x === 14));
      const c = isBoxBorder ? outline : ivory;
      rgba[idx] = c[0];
      rgba[idx + 1] = c[1];
      rgba[idx + 2] = c[2];
      rgba[idx + 3] = c[3];
    }
  }

  const sampled = assetProcessor.sampleCornerBackgroundColor(rgba, w, h);
  assert.deepEqual(sampled, { r: 245, g: 245, b: 240, allTransparent: false });

  const res = assetProcessor.floodFillRemoveBackground(rgba, w, h, {
    enabled: true,
    targetColor: sampled,
    tolerance: 24,
    cleanEdge: true
  });

  // Outer corner is transparent
  assert.equal(res.data[3], 0);
  // All pixels strictly inside the dark outline box (6..13, 6..13) MUST stay opaque (alpha === 255)!
  for (let y = 6; y <= 13; y++) {
    for (let x = 6; x <= 13; x++) {
      const idx = (y * w + x) * 4;
      assert.equal(res.data[idx + 3], 255, `Interior ivory pixel at (${x},${y}) must be preserved`);
    }
  }
  // Dark outline pixels stay opaque
  assert.equal(res.data[(5 * w + 5) * 4 + 3], 255);
  assert.ok(res.removedCount > 0);
});

test("v0.3 edge halo cleanup clears semi-transparent background fringe touching removed background", () => {
  const w = 6;
  const h = 6;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      // White background
      rgba[idx] = 255;
      rgba[idx + 1] = 255;
      rgba[idx + 2] = 255;
      rgba[idx + 3] = 255;
    }
  }
  // Dark solid pixel at (3,3)
  const darkIdx = (3 * w + 3) * 4;
  rgba[darkIdx] = 20; rgba[darkIdx + 1] = 20; rgba[darkIdx + 2] = 25; rgba[darkIdx + 3] = 255;
  // Semi-transparent pale fringe at (2,3)
  const fringeIdx = (3 * w + 2) * 4;
  rgba[fringeIdx] = 240; rgba[fringeIdx + 1] = 240; rgba[fringeIdx + 2] = 240; rgba[fringeIdx + 3] = 180;

  const res = assetProcessor.floodFillRemoveBackground(rgba, w, h, {
    enabled: true,
    targetColor: { r: 255, g: 255, b: 255 },
    tolerance: 5,
    cleanEdge: true
  });
  assert.equal(res.data[fringeIdx + 3], 0);
  assert.equal(res.data[darkIdx + 3], 255);
});

test("v0.3 trim bounding box and placement coordinates (square 1024 center & 2D sprite bottom-center)", () => {
  const w = 20;
  const h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Put opaque pixels strictly in x:[4..11], y:[3..14] -> 8x12 box
  for (let y = 3; y <= 14; y++) {
    for (let x = 4; x <= 11; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = 40; rgba[idx + 1] = 90; rgba[idx + 2] = 120; rgba[idx + 3] = 255;
    }
  }
  const box = assetProcessor.computeAlphaBoundingBox(rgba, w, h, 8);
  assert.deepEqual(box, { minX: 4, minY: 3, maxX: 11, maxY: 14, width: 8, height: 12, empty: false });

  // Square 1024x1024: ~8% safe margin (>= 80px), centered
  const square = assetProcessor.computePlacementRect(box.width, box.height, "square_1024");
  assert.equal(square.canvasW, 1024);
  assert.equal(square.canvasH, 1024);
  assert.ok(square.dx >= 80 && square.dy >= 80);
  assert.ok(Math.abs((square.dx + square.drawW / 2) - 512) <= 1);
  assert.ok(Math.abs((square.dy + square.drawH / 2) - 512) <= 1);

  // 2D sprite 128x128 bottom-center: flush at bottom y=128, centered horizontally
  const spriteBottom = assetProcessor.computePlacementRect(box.width, box.height, "sprite_2d", {
    spriteSize: 128,
    align: "bottom-center"
  });
  assert.equal(spriteBottom.canvasW, 128);
  assert.equal(spriteBottom.canvasH, 128);
  assert.equal(spriteBottom.dy + spriteBottom.drawH, 128);
  assert.ok(Math.abs((spriteBottom.dx + spriteBottom.drawW / 2) - 64) <= 1);

  // 2D sprite 128x128 center
  const spriteCenter = assetProcessor.computePlacementRect(box.width, box.height, "sprite_2d", {
    spriteSize: 128,
    align: "center"
  });
  assert.ok(Math.abs((spriteCenter.dy + spriteCenter.drawH / 2) - 64) <= 1);

  // Output filenames
  assert.equal(assetProcessor.buildOutputFilename({ preset: "square_1024" }), "asset_square_1024.png");
  assert.equal(assetProcessor.buildOutputFilename({ preset: "sprite_2d", spriteSize: 128 }), "asset_sprite_128.png");
  assert.equal(
    assetProcessor.buildOutputFilename({ preset: "sprite_2d", spriteSize: 64, pixelateEnabled: true, savePixelated: true, pixelHeight: 64 }),
    "asset_sprite_64_pixel_64.png"
  );
  assert.equal(assetProcessor.buildOutputFilename({ preset: "original", trimEnabled: true }), "asset_trimmed.png");
  assert.equal(assetProcessor.buildOutputFilename({ preset: "sprite_2d", spriteSize: 512 }), "asset_sprite_512.png");
});

test("v0.3.1 progressive downscale steps never shrink >2x and support 512x512 sprite placement", () => {
  const steps = assetProcessor.computeDownscaleSteps(1728, 2304, 256, 256);
  assert.ok(steps.length >= 2);
  let prevW = 1728;
  let prevH = 2304;
  for (const s of steps) {
    assert.ok(s.width >= prevW / 2 - 1 && s.height >= prevH / 2 - 1);
    prevW = s.width;
    prevH = s.height;
  }
  assert.ok(prevW <= 512 && prevH <= 512);

  const sprite512 = assetProcessor.computePlacementRect(100, 200, "sprite_2d", {
    spriteSize: 512,
    align: "bottom-center"
  });
  assert.equal(sprite512.canvasW, 512);
  assert.equal(sprite512.canvasH, 512);
  assert.equal(sprite512.dy + sprite512.drawH, 512);
});

// --- v0.4 Universal 2D / 3D Standalone AI Handoff Tests ---

const FORBIDDEN_TOOL_RE = /(?:Meshy|Tripo|Rodin|PixelLab|TRELLIS|Mixamo|AccuRIG|Blender|Spine)/i;

test("v0.4 mode 1: 2D sprite sheet handoff covers 4 engines, multi-actions, frames, Flood-Fill, and frame hitch", () => {
  const res = assetHandoff.buildHandoffPrompt(
    {
      mode: "sprite_2d",
      engine2d: "phaser",
      actions2d: ["idle", "walk", "action"],
      frames2d: 8
    },
    {
      filename: "asset_sprite_128_pixel_64.png",
      outputWidth: 128,
      outputHeight: 128,
      preset: "sprite_2d",
      spriteSize: 128,
      pixelateEnabled: true,
      pixelHeight: 64,
      savePixelated: true
    },
    {
      viewpoint: "측면",
      slotCount: "6개 신체 슬롯",
      equipmentNote: "오른팔 커터 C:\\Users\\secret\\cutter.png"
    }
  );

  assert.equal(res.mode, "sprite_2d");
  assert.equal(res.isHeadSlot, false);
  assert.match(res.promptText, /asset_sprite_128_pixel_64\.png/);
  assert.match(res.promptText, /128×128px/);
  assert.match(res.promptText, /픽셀화 저장 \(64px\)/);
  assert.match(res.promptText, /Phaser/);
  assert.match(res.promptText, /대기\(Idle\), 걷기\(Walk\), 공격·채집\(Action\)/);
  assert.match(res.promptText, /3행 × 8열/);
  assert.match(res.promptText, /1단계 · 대화형 이미지 AI용/);
  assert.match(res.promptText, /머리 크기와 발바닥 기준선/);
  assert.match(res.promptText, /2단계 · 코딩 에이전트용/);
  assert.match(res.promptText, /Flood-Fill/);
  assert.match(res.promptText, /발바닥 중앙\(Bottom-Center\)/);
  assert.match(res.promptText, /sprite\.json/);
  assert.match(res.promptText, /최대 프레임 멈춤\(ms\)/);
  assert.match(res.promptText, /측면/);
  assert.match(res.promptText, /오른팔 커터/);
  assert.doesNotMatch(res.promptText, /C:\\Users\\secret/);
  assert.doesNotMatch(res.promptText, FORBIDDEN_TOOL_RE);

  assert.match(assetHandoff.buildHandoffPrompt({ mode: "sprite_2d", engine2d: "threejs" }, {}, {}).promptText, /2\.5D 빌보드\/스프라이트/);
  assert.match(assetHandoff.buildHandoffPrompt({ mode: "sprite_2d", engine2d: "godot4" }, {}, {}).promptText, /AnimatedSprite2D/);
  assert.match(assetHandoff.buildHandoffPrompt({ mode: "sprite_2d", engine2d: "canvas" }, {}, {}).promptText, /HTML5 Canvas/);
});

test("v0.4 mode 2: 2D multi-direction sheet enforces non-mirroring asymmetry and vector switching", () => {
  for (const [dirSet2d, labelRe] of [
    ["dir2", /좌·우 2방향/],
    ["dir3", /정면·측면·후면 3방향/],
    ["dir4", /상·하·좌·우 4방향/]
  ]) {
    const res = assetHandoff.buildHandoffPrompt(
      { mode: "multidir_2d", dirSet2d, engineDir2d: "godot4" },
      { filename: "asset_square_1024.png", outputWidth: 1024, outputHeight: 1024, preset: "square_1024" },
      { equipmentNote: "왼팔 문짝 방패" }
    );
    assert.equal(res.mode, "multidir_2d");
    assert.match(res.promptText, labelRe);
    assert.match(res.promptText, /단순 좌우 반전\(통째 미러링\)을 금지/);
    assert.match(res.promptText, /이동 입력 벡터/);
    assert.match(res.promptText, /왼팔 문짝 방패/);
    assert.doesNotMatch(res.promptText, FORBIDDEN_TOOL_RE);
  }
});

test("v0.4 mode 3: 3D character assetization supports standalone code mesh & generic .glb with 3 styles and 3 engines", () => {
  const codeMesh = assetHandoff.buildHandoffPrompt(
    {
      mode: "char_3d",
      buildMode3d: "code_mesh",
      engine3d: "threejs",
      style3d: "pixel_3d",
      motions3d: ["idle", "walk", "action"]
    },
    { filename: "asset_square_1024.png", outputWidth: 1024, outputHeight: 1024, preset: "square_1024" },
    { slotCount: "6개 신체 슬롯", equipmentNote: "등 EV팩" }
  );
  assert.equal(codeMesh.mode, "char_3d");
  assert.match(codeMesh.promptText, /측면\(Side\)·후면\(Back\) 기준본/);
  assert.match(codeMesh.promptText, /로우폴리·복셀 코드 메시/);
  assert.match(codeMesh.promptText, /프로시저럴 관절 애니메이션/);
  assert.match(codeMesh.promptText, /픽셀화 3D/);
  assert.match(codeMesh.promptText, /최대 프레임 멈춤\(ms\)/);
  assert.match(codeMesh.promptText, /별도 작업 브랜치/);
  assert.match(codeMesh.promptText, /등 EV팩/);
  assert.doesNotMatch(codeMesh.promptText, FORBIDDEN_TOOL_RE);

  const glbUnity = assetHandoff.buildHandoffPrompt(
    {
      mode: "char_3d",
      buildMode3d: "glb_ready",
      engine3d: "unity",
      style3d: "toon",
      motions3d: ["idle", "run"]
    },
    { filename: "asset_sprite_256.png", outputWidth: 256, outputHeight: 256, preset: "sprite_2d", spriteSize: 256 },
    {}
  );
  assert.match(glbUnity.promptText, /범용 `\.glb` 모델/);
  assert.match(glbUnity.promptText, /Unity/);
  assert.match(glbUnity.promptText, /Animator/);
  assert.match(glbUnity.promptText, /카툰·셀셰이딩/);
  assert.match(glbUnity.promptText, /asset_square_1024\.png/);
  assert.doesNotMatch(glbUnity.promptText, FORBIDDEN_TOOL_RE);

  const pbrGodot = assetHandoff.buildHandoffPrompt(
    { mode: "char_3d", buildMode3d: "glb_ready", engine3d: "godot4", style3d: "pbr", motions3d: ["walk"] },
    {},
    {}
  );
  assert.match(pbrGodot.promptText, /기본 PBR/);
  assert.match(pbrGodot.promptText, /AnimationPlayer/);
  assert.doesNotMatch(pbrGodot.promptText, FORBIDDEN_TOOL_RE);
});

test("v0.4 mode 4: universal 2D/3D equipment auto-includes Face-First in step 1 & 2 strictly for head slot", () => {
  const headRes = assetHandoff.buildHandoffPrompt(
    { mode: "equip_universal", equipMethod: "3d_socket", equipSlot: "head", engineEquip: "threejs" },
    { filename: "asset_square_1024.png", outputWidth: 1024, outputHeight: 1024, preset: "square_1024" },
    { slotCount: "6개 신체 슬롯", equipmentNote: "머리 바이저" }
  );
  assert.equal(headRes.isHeadSlot, true);
  const faceFirstMatches = headRes.promptText.match(/Face-First/g) || [];
  assert.equal(faceFirstMatches.length, 2, "Head slot must include Face-First in both Step 1 and Step 2");
  assert.match(headRes.promptText, /착용\/해제 UI 토글/);
  assert.match(headRes.promptText, /착용 전후 인게임 스크린샷/);
  assert.doesNotMatch(headRes.promptText, FORBIDDEN_TOOL_RE);

  const arm2d = assetHandoff.buildHandoffPrompt(
    { mode: "equip_universal", equipMethod: "2d_overlay", equipSlot: "rarm", engineEquip: "phaser" },
    { filename: "asset_sprite_128.png", outputWidth: 128, outputHeight: 128, preset: "sprite_2d", spriteSize: 128 },
    {}
  );
  assert.equal(arm2d.isHeadSlot, false);
  assert.match(arm2d.promptText, /2D 앵커·Draw Order JSON/);
  assert.match(arm2d.promptText, /오른팔\(rarm\)/);
  assert.doesNotMatch(arm2d.promptText, /Face-First/);
  assert.doesNotMatch(arm2d.promptText, FORBIDDEN_TOOL_RE);
});

test("v0.4 exhaustive external-tool audit: literal ZERO forbidden tool names across ALL prompts, UI, source, and docs", () => {
  // 1. All 4 handoff modes across all combinations (both fixed & customizable roles)
  for (const role of ["fixed", "customizable"]) {
    for (const e2 of assetHandoff.ENGINES_2D_SPRITE) {
      for (const fr of assetHandoff.FRAMES_2D) {
        const r = assetHandoff.buildHandoffPrompt(
          { characterRole: role, mode: "sprite_2d", engine2d: e2.id, actions2d: assetHandoff.ACTIONS_2D.map((a) => a.id), frames2d: fr },
          {},
          {}
        );
        assert.doesNotMatch(r.promptText, FORBIDDEN_TOOL_RE);
        assert.doesNotMatch(r.summary, FORBIDDEN_TOOL_RE);
        if (r.guardBanner) assert.doesNotMatch(r.guardBanner.text, FORBIDDEN_TOOL_RE);
      }
    }
    for (const ds of assetHandoff.DIR_SETS_2D) {
      for (const ed of assetHandoff.ENGINES_2D_DIR) {
        const r = assetHandoff.buildHandoffPrompt(
          { characterRole: role, mode: "multidir_2d", dirSet2d: ds.id, engineDir2d: ed.id },
          {},
          {}
        );
        assert.doesNotMatch(r.promptText, FORBIDDEN_TOOL_RE);
        assert.doesNotMatch(r.summary, FORBIDDEN_TOOL_RE);
        if (r.guardBanner) assert.doesNotMatch(r.guardBanner.text, FORBIDDEN_TOOL_RE);
      }
    }
    for (const bm of assetHandoff.BUILD_MODES_3D) {
      for (const e3 of assetHandoff.ENGINES_3D) {
        for (const st of assetHandoff.STYLES_3D) {
          const r = assetHandoff.buildHandoffPrompt(
            { characterRole: role, mode: "char_3d", buildMode3d: bm.id, engine3d: e3.id, style3d: st.id, motions3d: assetHandoff.MOTIONS_3D.map((m) => m.id) },
            {},
            {}
          );
          assert.doesNotMatch(r.promptText, FORBIDDEN_TOOL_RE);
          assert.doesNotMatch(r.summary, FORBIDDEN_TOOL_RE);
          if (r.guardBanner) assert.doesNotMatch(r.guardBanner.text, FORBIDDEN_TOOL_RE);
        }
      }
    }
    for (const method of assetHandoff.EQUIP_METHODS) {
      for (const slot of assetHandoff.EQUIP_SLOTS) {
        for (const ee of assetHandoff.ENGINES_EQUIP) {
          const r = assetHandoff.buildHandoffPrompt(
            { characterRole: role, mode: "equip_universal", equipMethod: method.id, equipSlot: slot.id, engineEquip: ee.id },
            {},
            {}
          );
          assert.doesNotMatch(r.promptText, FORBIDDEN_TOOL_RE);
          assert.doesNotMatch(r.summary, FORBIDDEN_TOOL_RE);
          if (r.guardBanner) assert.doesNotMatch(r.guardBanner.text, FORBIDDEN_TOOL_RE);
        }
      }
    }
  }

  // 2. All assembler prompt modes
  const modes = [
    ["하얀 로봇", "auto"],
    ["하얀 로봇", "idle"],
    ["하얀 로봇", "walk"],
    ["머리만 은색으로", "local_edit"],
    ["게임에서만 허벅지가 잘려", "game_diagnosis"],
    ["다방향 6슬롯 제작법 비교해 줘", "method_advice"],
    ["은색 로봇", "pose_3d_front"],
    ["", "pose_3d_multiview"],
    ["오른팔 커터", "standalone_equip"]
  ];
  for (const [text, mode] of modes) {
    const store = stateMod.createStore();
    if (mode !== "standalone_equip" && mode !== "pose_3d_multiview" && mode !== "pose_3d_front") {
      store.addAsset(makeFakeAsset());
    }
    const { assembled } = runPrompt(store, text, mode);
    assert.doesNotMatch(assembled.promptText, FORBIDDEN_TOOL_RE, `Forbidden tool in mode=${mode}`);
    assert.doesNotMatch(assembled.summary, FORBIDDEN_TOOL_RE, `Forbidden tool in summary mode=${mode}`);
  }

  // 3. Literal substring check across index.html, styles.css, README.md, VERIFICATION.md, and ALL src/*.js
  const filesToCheck = [
    path.join(PROJECT_ROOT, "index.html"),
    path.join(PROJECT_ROOT, "styles.css"),
    path.join(PROJECT_ROOT, "README.md"),
    path.join(PROJECT_ROOT, "VERIFICATION.md"),
    ...fs.readdirSync(path.join(PROJECT_ROOT, "src")).filter((f) => f.endsWith(".js")).map((f) => path.join(PROJECT_ROOT, "src", f))
  ];
  for (const filePath of filesToCheck) {
    const content = fs.readFileSync(filePath, "utf8");
    assert.doesNotMatch(content, FORBIDDEN_TOOL_RE, `Forbidden tool name found in ${path.basename(filePath)}`);
  }
});

// --- v0.5 Asset Quality Gate, AI Metric Alignment & 2D Sheet Loop Tests ---

function makeRgbaBuffer(w, h, fillFn) {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = fillFn(x, y);
      const o = (y * w + x) * 4;
      buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = a;
    }
  }
  return buf;
}

test("v0.5 quality gate: clean sprite passes, checker reports contrast info, dark/matching bg scores honestly", () => {
  const buf = makeRgbaBuffer(40, 40, (x, y) =>
    x >= 10 && x <= 29 && y >= 8 && y <= 31 ? [230, 232, 235, 255] : [0, 0, 0, 0]
  );
  const onChecker = assetQuality.analyzeProcessedAsset(buf, 40, 40, {
    preset: "square_1024",
    bgMode: "checker",
    bgColorRgb: null
  });
  const byId = (arr, id) => arr.find((c) => c.id === id);
  assert.equal(byId(onChecker.checks, "transparency").status, "pass");
  assert.equal(byId(onChecker.checks, "edge_clip").status, "pass");
  assert.equal(byId(onChecker.checks, "halo_fringe").status, "pass");
  assert.equal(byId(onChecker.checks, "interior_holes").status, "pass");
  assert.equal(byId(onChecker.checks, "bg_contrast").status, "info");
  assert.equal(byId(onChecker.checks, "bg_contrast").metric, "미확인");
  assert.equal(onChecker.overall.status, "pass");
  assert.equal(onChecker.measured.footY, 32);
  assert.equal(onChecker.measured.centerX, 20);

  const onDark = assetQuality.analyzeProcessedAsset(buf, 40, 40, {
    preset: "square_1024",
    bgMode: "dark",
    bgColorRgb: assetQuality.parseHexColor("#181D24")
  });
  assert.equal(byId(onDark.checks, "bg_contrast").status, "pass");
  assert.ok(onDark.measured.contrastRatio >= 10);

  const onMatching = assetQuality.analyzeProcessedAsset(buf, 40, 40, {
    preset: "square_1024",
    bgMode: "custom",
    bgColorRgb: { r: 228, g: 230, b: 232 }
  });
  assert.equal(byId(onMatching.checks, "bg_contrast").status, "fail");
});

test("v0.5 quality gate: catches opaque bg, edge clips, bottom-center exception, halo fringe, and interior holes", () => {
  const byId = (arr, id) => arr.find((c) => c.id === id);

  // Completely opaque image -> transparency fail
  const opaque = makeRgbaBuffer(20, 20, () => [100, 120, 140, 255]);
  const rOpaque = assetQuality.analyzeProcessedAsset(opaque, 20, 20, { preset: "square_1024" });
  assert.equal(byId(rOpaque.checks, "transparency").status, "fail");
  assert.equal(rOpaque.overall.status, "fail");

  // Bottom-center sprite touching bottom only -> edge_clip pass; touching top -> warn
  const bottomOk = makeRgbaBuffer(20, 20, (x, y) =>
    x >= 6 && x <= 13 && y >= 5 && y <= 19 ? [20, 40, 60, 255] : [0, 0, 0, 0]
  );
  const rBottom = assetQuality.analyzeProcessedAsset(bottomOk, 20, 20, {
    preset: "sprite_2d",
    align: "bottom-center"
  });
  assert.equal(byId(rBottom.checks, "edge_clip").status, "pass");
  assert.equal(byId(rBottom.checks, "transparency").status, "pass");

  const topClip = makeRgbaBuffer(20, 20, (x, y) =>
    x >= 6 && x <= 13 && y >= 0 && y <= 15 ? [20, 40, 60, 255] : [0, 0, 0, 0]
  );
  assert.equal(byId(assetQuality.analyzeProcessedAsset(topClip, 20, 20, { preset: "sprite_2d", align: "bottom-center" }).checks, "edge_clip").status, "warn");
  assert.equal(byId(assetQuality.analyzeProcessedAsset(topClip, 20, 20, { preset: "original", trimEnabled: true }).checks, "edge_clip").status, "info");

  // Heavy semi-transparent fringe -> halo fail
  const halo = makeRgbaBuffer(20, 20, (x, y) =>
    x >= 6 && x <= 13 && y >= 6 && y <= 13 ? [200, 200, 200, 120] : [0, 0, 0, 0]
  );
  assert.equal(byId(assetQuality.analyzeProcessedAsset(halo, 20, 20, { preset: "square_1024" }).checks, "halo_fringe").status, "fail");

  // Enclosed interior hole -> warn with significantComponentCount === 1
  const holed = makeRgbaBuffer(30, 30, (x, y) => {
    const insideOuter = x >= 6 && x <= 23 && y >= 6 && y <= 23;
    const insideHole = x >= 12 && x <= 16 && y >= 12 && y <= 16;
    return insideOuter && !insideHole ? [80, 90, 100, 255] : [0, 0, 0, 0];
  });
  const holeReport = assetQuality.analyzeProcessedAsset(holed, 30, 30, { preset: "square_1024" });
  assert.equal(byId(holeReport.checks, "interior_holes").status, "warn");
  assert.equal(holeReport.measured.holeCount, 1);
});

test("v0.5 AI metrics parser: supports raw JSON, markdown fenced JSON, free-form Korean text, and empty input", () => {
  const fenced = "분석 결과입니다:\n```json\n{\"width\":128,\"height\":128,\"cols\":6,\"pivot\":{\"x\":0.5,\"y\":1.0},\"footY\":1.0,\"bbox\":{\"x\":0.25,\"y\":0.1,\"w\":0.5,\"h\":0.85},\"sockets\":{\"head\":[0.5,0.2]},\"transparentBg\":true,\"contrastRatio\":4.5}\n```";
  const pJson = assetQuality.parseAiMetricsText(fenced, 128, 128);
  assert.equal(pJson.ok, true);
  assert.equal(pJson.sourceFormat, "json");
  assert.equal(pJson.metrics.width, 128);
  assert.equal(pJson.metrics.cols, 6);
  assert.equal(pJson.metrics.pivot.px.x, 64);
  assert.equal(pJson.metrics.pivot.px.y, 128);
  assert.equal(pJson.metrics.footY.px, 128);
  assert.equal(pJson.metrics.sockets.head.px.x, 64);
  assert.equal(pJson.metrics.transparentBg, true);
  assert.equal(pJson.metrics.contrastRatio, 4.5);

  const pText = assetQuality.parseAiMetricsText("크기 128x128, 6프레임, 피벗 (0.5, 1.0), 발바닥 y=120, 대비 5.2:1, 투명 배경, rarm=(0.75, 0.52)", 128, 128);
  assert.equal(pText.ok, true);
  assert.equal(pText.sourceFormat, "text");
  assert.equal(pText.metrics.width, 128);
  assert.equal(pText.metrics.cols, 6);
  assert.equal(pText.metrics.footY.px, 120);
  assert.equal(pText.metrics.contrastRatio, 5.2);
  assert.equal(pText.metrics.transparentBg, true);
  assert.equal(pText.metrics.sockets.rarm.px.x, 96);

  assert.equal(assetQuality.parseAiMetricsText("", 128, 128).ok, false);
  assert.equal(assetQuality.parseAiMetricsText("아무 숫자 없는 잡담", 128, 128).ok, false);
});

test("v0.5 AI vs measured comparison & discrepancy fix prompt detect floating sockets, IoU mismatch, and sanitize paths", () => {
  const buf = makeRgbaBuffer(100, 100, (x, y) =>
    x >= 30 && x <= 69 && y >= 10 && y <= 89 ? [220, 220, 220, 255] : [0, 0, 0, 0]
  );
  const qReport = assetQuality.analyzeProcessedAsset(buf, 100, 100, {
    preset: "square_1024",
    bgMode: "dark",
    bgColorRgb: { r: 24, g: 29, b: 36 }
  });

  // Matching AI judgment
  const matchingAi = assetQuality.parseAiMetricsText(
    JSON.stringify({
      width: 100,
      height: 100,
      transparentBg: true,
      pivot: [0.5, 0.9],
      footY: 90,
      bbox: { x: 30, y: 10, w: 40, h: 80 },
      sockets: { head: [50, 25] }
    }),
    100,
    100
  );
  const matchCmp = assetQuality.compareAiMetricsWithAsset(matchingAi, qReport, buf, 100, 100, null);
  assert.equal(matchCmp.summary.status, "match");
  assert.equal(matchCmp.summary.mismatchCount, 0);

  // Mismatched AI judgment (floating socket in empty space + bad size + shifted footY)
  const badAi = assetQuality.parseAiMetricsText(
    JSON.stringify({
      width: 64,
      height: 64,
      footY: 50,
      bbox: { x: 0, y: 0, w: 30, h: 30 },
      sockets: { rarm: [5, 5] }
    }),
    100,
    100
  );
  const badCmp = assetQuality.compareAiMetricsWithAsset(badAi, qReport, buf, 100, 100, null);
  assert.equal(badCmp.summary.status, "mismatch");
  assert.ok(badCmp.summary.mismatchCount >= 3);
  const sockItem = badCmp.items.find((it) => it.id === "socket:rarm");
  assert.equal(sockItem.status, "mismatch");
  assert.match(sockItem.deltaText, /허공/);

  const fixPrompt = assetQuality.buildDiscrepancyFixPrompt(badCmp, "mismatch", "오른팔 소켓이 허공에 있음 C:\\Users\\secret\\a.png", "asset_square_1024.png");
  assert.match(fixPrompt, /asset_square_1024\.png/);
  assert.match(fixPrompt, /AI 판단/);
  assert.match(fixPrompt, /실제 측정/);
  assert.match(fixPrompt, /오른팔 소켓이 허공에 있음/);
  assert.doesNotMatch(fixPrompt, /C:\\Users\\secret/);
  assert.match(fixPrompt, /로컬 경로 제외/);
});

test("v0.5 2D sprite sheet grid suggestion, uniform pass, and jitter/empty-cell detection", () => {
  assert.deepEqual(assetQuality.suggestSheetGrid(384, 64), { cols: 6, rows: 1, likelySheet: true });
  assert.equal(assetQuality.suggestSheetGrid(128, 128).likelySheet, false);

  // Uniform 6-frame sheet (384x64, each cell 64x64, char x:[16..47] y:[8..59])
  const uniform = makeRgbaBuffer(384, 64, (x, y) => {
    const lx = x % 64;
    return lx >= 16 && lx <= 47 && y >= 8 && y <= 59 ? [50, 100, 120, 255] : [0, 0, 0, 0];
  });
  const uRep = assetQuality.analyzeSpriteSheet(uniform, 384, 64, { cols: 6, rows: 1, rowIndex: 0 });
  assert.equal(uRep.overall.status, "pass");
  assert.equal(uRep.checks.find((c) => c.id === "cell_coverage").status, "pass");
  assert.equal(uRep.checks.find((c) => c.id === "height_consistency").status, "pass");
  assert.equal(uRep.checks.find((c) => c.id === "foot_jitter").status, "pass");

  // Jittery 4-frame sheet (256x64): frame 0 tall, frame 1 short & floating, frame 2 shifted, frame 3 empty
  const jittery = makeRgbaBuffer(256, 64, (x, y) => {
    const cell = Math.floor(x / 64);
    const lx = x % 64;
    if (cell === 0 && lx >= 16 && lx <= 47 && y >= 4 && y <= 60) return [50, 100, 120, 255];
    if (cell === 1 && lx >= 16 && lx <= 47 && y >= 10 && y <= 40) return [50, 100, 120, 255];
    if (cell === 2 && lx >= 16 && lx <= 47 && y >= 14 && y <= 58) return [50, 100, 120, 255];
    return [0, 0, 0, 0];
  });
  const jRep = assetQuality.analyzeSpriteSheet(jittery, 256, 64, { cols: 4, rows: 1, rowIndex: 0 });
  assert.equal(jRep.checks.find((c) => c.id === "cell_coverage").status, "warn");
  assert.equal(jRep.checks.find((c) => c.id === "height_consistency").status, "fail");
  assert.equal(jRep.checks.find((c) => c.id === "foot_jitter").status, "fail");
});

test("v0.5 corner sampling protects already-transparent sheets touching one edge", () => {
  const w = 128;
  const h = 32;
  const rgba = makeRgbaBuffer(w, h, (x) => ((x % 32) < 4 ? [0, 0, 0, 0] : [210, 120, 40, 255]));
  const sampled = assetProcessor.sampleCornerBackgroundColor(rgba, w, h);
  assert.equal(sampled.allTransparent, true);
});

// --- v0.6 3D Model (.glb / .gltf) Diagnostics & AI Comparison Tests ---

function makeTestGlb({
  minY = 0,
  height = 1.8,
  width = 0.6,
  depth = 0.4,
  jointNames = [],
  animationNames = [],
  nodeTranslation = null
} = {}) {
  const hw = width / 2;
  const hd = depth / 2;
  const y0 = minY;
  const y1 = minY + height;
  // Simple box (8 vertices, 12 triangles = 36 indices)
  const positions = new Float32Array([
    -hw, y0, -hd,  hw, y0, -hd,  hw, y1, -hd, -hw, y1, -hd,
    -hw, y0,  hd,  hw, y0,  hd,  hw, y1,  hd, -hw, y1,  hd
  ]);
  const indices = new Uint16Array([
    0, 2, 1, 0, 3, 2,
    4, 5, 6, 4, 6, 7,
    0, 1, 5, 0, 5, 4,
    2, 3, 7, 2, 7, 6,
    0, 4, 7, 0, 7, 3,
    1, 2, 6, 1, 6, 5
  ]);
  const timeData = new Float32Array([0, 1.0]);

  const posBytes = Buffer.from(positions.buffer);
  const idxBytes = Buffer.from(indices.buffer);
  const timeBytes = Buffer.from(timeData.buffer);

  const binChunks = [posBytes, idxBytes];
  let idxOffset = posBytes.length;
  let totalBin = posBytes.length + idxBytes.length;
  let timeOffset = totalBin;
  if (animationNames.length > 0) {
    binChunks.push(timeBytes);
    totalBin += timeBytes.length;
  }
  const padBin = (4 - (totalBin % 4)) % 4;
  if (padBin > 0) binChunks.push(Buffer.alloc(padBin));
  const binBuf = Buffer.concat(binChunks);

  const bufferViews = [
    { buffer: 0, byteOffset: 0, byteLength: posBytes.length, target: 34962 },
    { buffer: 0, byteOffset: idxOffset, byteLength: idxBytes.length, target: 34963 }
  ];
  const accessors = [
    {
      bufferView: 0,
      componentType: 5126,
      count: 8,
      type: "VEC3",
      min: [-hw, y0, -hd],
      max: [hw, y1, hd]
    },
    {
      bufferView: 1,
      componentType: 5123,
      count: 36,
      type: "SCALAR"
    }
  ];
  if (animationNames.length > 0) {
    bufferViews.push({ buffer: 0, byteOffset: timeOffset, byteLength: timeBytes.length });
    accessors.push({ bufferView: 2, componentType: 5126, count: 2, type: "SCALAR", min: [0], max: [1.0] });
  }

  const meshNode = { name: "BodyMesh", mesh: 0 };
  if (nodeTranslation) meshNode.translation = nodeTranslation;
  const nodes = [meshNode];
  const jointIndices = [];
  for (const jn of jointNames) {
    jointIndices.push(nodes.length);
    nodes.push({ name: jn });
  }

  const gltf = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: totalBin }],
    bufferViews,
    accessors,
    materials: [{ name: "DefaultMat" }],
    meshes: [{ name: "Body", primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    nodes,
    scenes: [{ nodes: [0] }],
    scene: 0
  };
  if (jointIndices.length > 0) {
    gltf.skins = [{ name: "Armature", joints: jointIndices }];
  }
  if (animationNames.length > 0) {
    gltf.animations = animationNames.map((name) => ({
      name,
      samplers: [{ input: 2, output: 0, interpolation: "LINEAR" }],
      channels: [{ sampler: 0, target: { node: 0, path: "translation" } }]
    }));
  }

  const jsonRaw = Buffer.from(JSON.stringify(gltf), "utf8");
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
  const jsonBuf = jsonPad > 0 ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]) : jsonRaw;

  const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(0x46546c67, 0); // "glTF"
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLen, 8);
  out.writeUInt32LE(jsonBuf.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16); // "JSON"
  jsonBuf.copy(out, 20);
  const binChunkStart = 20 + jsonBuf.length;
  out.writeUInt32LE(binBuf.length, binChunkStart);
  out.writeUInt32LE(0x004e4942, binChunkStart + 4); // "BIN\0"
  binBuf.copy(out, binChunkStart + 8);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

test("v0.6 model3d: grounded 1.8m .glb with joints and animations passes all 6 checks", () => {
  const buf = makeTestGlb({
    minY: 0,
    height: 1.8,
    width: 0.6,
    depth: 0.4,
    jointNames: ["Root", "Head", "RightHand"],
    animationNames: ["Idle", "Walk"]
  });
  const parsed = model3dInspector.parseModelFileData(buf, "hero_lowpoly.glb");
  assert.equal(parsed.ok, true);
  assert.equal(parsed.format, "GLB");
  assert.equal(parsed.triangleCount, 12);
  assert.equal(parsed.jointCount, 3);
  assert.equal(parsed.animationCount, 2);
  assert.deepEqual(parsed.animationNames, ["Idle", "Walk"]);
  assert.equal(parsed.hasMissingExternalBuffers, false);
  assert.equal(parsed.previewGeometry.hasGeometry, true);
  assert.equal(parsed.bbox3d.minY, 0);
  assert.equal(parsed.bbox3d.height, 1.8);

  const report = model3dInspector.analyzeModel3d(parsed);
  assert.equal(report.checks.length, 6);
  for (const ch of report.checks) {
    assert.equal(ch.status, "pass", `Expected pass for ${ch.id}, got ${ch.status}: ${ch.metric}`);
  }
  assert.equal(report.overall.status, "pass");
});

test("v0.6 model3d: floating huge .glb flags grounding fail, scale warn, rig_anim info", () => {
  const buf = makeTestGlb({
    minY: 50,
    height: 180,
    width: 60,
    depth: 40,
    jointNames: [],
    animationNames: []
  });
  const parsed = model3dInspector.parseModelFileData(buf, "giant_floating.glb");
  assert.equal(parsed.ok, true);
  const report = model3dInspector.analyzeModel3d(parsed);
  const byId = (id) => report.checks.find((c) => c.id === id);
  assert.equal(byId("grounding").status, "fail");
  assert.equal(byId("scale").status, "warn");
  assert.equal(byId("rig_anim").status, "info");
  assert.equal(report.overall.status, "fail");
});

test("v0.6 model3d: corrupt binary fails cleanly without throwing", () => {
  const bad = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).buffer;
  const parsed = model3dInspector.parseModelFileData(bad, "broken.glb");
  assert.equal(parsed.ok, false);
  assert.ok(parsed.error && parsed.error.length > 0);
});

test("v0.6 model3d: .gltf with external .bin reports missing buffer honestly", () => {
  const gltfText = JSON.stringify({
    asset: { version: "2.0" },
    buffers: [{ uri: "external_mesh.bin", byteLength: 1024 }],
    accessors: [
      { componentType: 5126, count: 8, type: "VEC3", min: [-0.3, 0, -0.2], max: [0.3, 1.7, 0.2] },
      { componentType: 5123, count: 36, type: "SCALAR" }
    ],
    materials: [{ name: "Mat" }],
    meshes: [{ name: "Hero", primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    nodes: [{ name: "HeroNode", mesh: 0 }],
    scenes: [{ nodes: [0] }],
    scene: 0
  });
  const parsed = model3dInspector.parseGltfJsonText(gltfText, "hero.gltf", gltfText.length);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.format, "GLTF");
  assert.equal(parsed.hasMissingExternalBuffers, true);
  assert.equal(parsed.previewGeometry.hasGeometry, false);
  assert.equal(parsed.bbox3d.height, 1.7);
  const report = model3dInspector.analyzeModel3d(parsed);
  assert.equal(report.checks.find((c) => c.id === "format").status, "warn");
});

test("v0.6 model3d: AI metrics compare detects match, floating socket mismatch, and sanitizes paths", () => {
  const buf = makeTestGlb({
    minY: 0,
    height: 1.8,
    width: 0.6,
    depth: 0.4,
    jointNames: ["Root", "Head"],
    animationNames: ["Idle", "Walk"]
  });
  const parsed = model3dInspector.parseModelFileData(buf, "hero.glb");
  const report = model3dInspector.analyzeModel3d(parsed);

  const sampleJson = model3dInspector.buildSampleAi3dMetricsJson(report);
  const okAi = model3dInspector.parseAi3dMetricsText(sampleJson);
  assert.equal(okAi.ok, true);
  const okCmp = model3dInspector.compareAiMetricsWithModel3d(okAi, report);
  assert.equal(okCmp.summary.status, "match");
  assert.equal(okCmp.summary.mismatchCount, 0);

  const badAi = model3dInspector.parseAi3dMetricsText(JSON.stringify({
    triangles: 9999,
    minY: 0.8,
    animations: ["Idle", "Run"],
    sockets: { rarm: [5, 5, 5] }
  }));
  const badCmp = model3dInspector.compareAiMetricsWithModel3d(badAi, report);
  assert.equal(badCmp.summary.status, "mismatch");
  assert.ok(badCmp.summary.mismatchCount >= 4);
  const rarmItem = badCmp.items.find((it) => it.id === "socket:rarm");
  assert.equal(rarmItem.status, "mismatch");
  assert.match(rarmItem.deltaText, /허공/);

  const fixPrompt = model3dInspector.build3dDiscrepancyFixPrompt(
    badCmp,
    "mismatch",
    "파일 C:\\Users\\secret\\hero.glb 오른팔 소켓 확인",
    "hero.glb"
  );
  assert.match(fixPrompt, /hero\.glb/);
  assert.match(fixPrompt, /허공/);
  assert.doesNotMatch(fixPrompt, /C:\\Users\\secret/);
  assert.match(fixPrompt, /로컬 경로 제외/);
});

// --- v0.5 Character Role Branching & Guardrail Tests ---

test("character role detector: detects slotCount and customizable keywords, ignores plain fixed NPC/enemy", () => {
  const sSlot = rules.detectCustomizableCharacter({ projectContext: { slotCount: "6개 신체 슬롯" }, currentInputText: "" });
  assert.equal(sSlot.detected, true);
  assert.match(sSlot.summary, /신체 슬롯 수 입력됨/);

  for (const kw of ["주인공 로봇", "플레이어블 캐릭터", "장비 교체 가능", "복장 변경 지원", "커스터마이징 유닛"]) {
    const sig = rules.detectCustomizableCharacter({ projectContext: {}, currentInputText: kw });
    assert.equal(sig.detected, true, `Expected detection for: ${kw}`);
    assert.match(sig.summary, /교체형 키워드 감지/);
  }

  const fixedNpc = rules.detectCustomizableCharacter({ projectContext: {}, currentInputText: "경비 드론 적군 NPC" });
  assert.equal(fixedNpc.detected, false);
  assert.equal(fixedNpc.reasons.length, 0);
});

test("character role branching: 2D sprite & multidir enforce Base Body + anchors.json ONLY in customizable mode", () => {
  for (const mode of ["sprite_2d", "multidir_2d"]) {
    const fixedRes = assetHandoff.buildHandoffPrompt(
      { characterRole: "fixed", mode, engine2d: "threejs", engineDir2d: "threejs" },
      { filename: "asset_sprite_128.png" },
      { equipmentNote: "오른팔 커터" }
    );
    assert.equal(fixedRes.characterRole, "fixed");
    assert.equal(fixedRes.guardBanner, null);
    assert.doesNotMatch(fixedRes.promptText, /Base Body/);
    assert.doesNotMatch(fixedRes.promptText, /anchors\.json/);

    const customRes = assetHandoff.buildHandoffPrompt(
      { characterRole: "customizable", mode, engine2d: "threejs", engineDir2d: "threejs" },
      { filename: "asset_sprite_128.png" },
      { equipmentNote: "오른팔 커터" }
    );
    assert.equal(customRes.characterRole, "customizable");
    assert.equal(customRes.guardBanner.kind, "warn");
    assert.match(customRes.guardBanner.text, /조합 수가 폭발/);
    assert.match(customRes.promptText, /기본 몸체\(Base Body\)/);
    assert.match(customRes.promptText, /anchors\.json/);
    assert.match(customRes.promptText, /x, y/);
    assert.match(customRes.promptText, /rot/);
    assert.match(customRes.promptText, /zOrder/);
    assert.match(customRes.promptText, /머리카락이나 망토에 과하게 가려지지 않도록/);
    assert.match(customRes.promptText, /종이인형 분리/);
    assert.doesNotMatch(customRes.promptText, FORBIDDEN_TOOL_RE);
  }
});

test("character role branching: 3D mode adds ok banner, base body A-pose, attach/detach, and swap verification", () => {
  const res = assetHandoff.buildHandoffPrompt(
    { characterRole: "customizable", mode: "char_3d", buildMode3d: "code_mesh", engine3d: "threejs", style3d: "pixel_3d", motions3d: ["idle", "walk"] },
    { filename: "asset_square_1024.png" },
    { slotCount: "6개 신체 슬롯" }
  );
  assert.equal(res.guardBanner.kind, "ok");
  assert.match(res.guardBanner.text, /가장 유리한 구조/);
  assert.match(res.promptText, /기본 몸체\(Base Body\) A-포즈/);
  assert.match(res.promptText, /6개 신체 슬롯/);
  assert.match(res.promptText, /attach/);
  assert.match(res.promptText, /detach/);
  assert.match(res.promptText, /장비 교체 전후 스크린샷 검수/);
  assert.doesNotMatch(res.promptText, FORBIDDEN_TOOL_RE);
});

test("character role branching: equip_universal adds 2D attachment origin or 3D (0, 0, 0) socket alignment", () => {
  const eq2d = assetHandoff.buildHandoffPrompt(
    { characterRole: "customizable", mode: "equip_universal", equipMethod: "2d_overlay", equipSlot: "rarm", engineEquip: "phaser" },
    { filename: "asset_sprite_128.png" },
    {}
  );
  assert.equal(eq2d.guardBanner.kind, "ok");
  assert.match(eq2d.promptText, /결합 원점\(손잡이·등판 마운트·이마 기준점\)/);
  assert.match(eq2d.promptText, /anchors\.json/);

  const eq3d = assetHandoff.buildHandoffPrompt(
    { characterRole: "customizable", mode: "equip_universal", equipMethod: "3d_socket", equipSlot: "core", engineEquip: "threejs" },
    { filename: "asset_square_1024.png" },
    {}
  );
  assert.equal(eq3d.guardBanner.kind, "ok");
  assert.match(eq3d.promptText, /소켓 원점 \(0, 0, 0\) 기준 정렬/);
  assert.match(eq3d.promptText, /attach/);
});

test("character role persistence: saved & restored in normal and QuotaExceeded fallback, cleared on reset/off", () => {
  const mem = makeMemoryStorage();
  storageMod.setEnabled(true, mem);
  const store = stateMod.createStore();
  assert.equal(store.getSnapshot().characterRole, "fixed");
  store.setCharacterRole("customizable");
  assert.equal(store.getSnapshot().characterRole, "customizable");

  const saveRes = storageMod.saveSnapshot(store.getSnapshot(), mem);
  assert.equal(saveRes.saved, true);
  const restored = stateMod.createStore();
  restored.hydrateSnapshot(storageMod.loadSnapshot(mem));
  assert.equal(restored.getSnapshot().characterRole, "customizable");

  // QuotaExceededError fallback still preserves characterRole
  const tightMem = makeMemoryStorage(true, 650);
  storageMod.setEnabled(true, tightMem);
  store.addAsset(makeFakeAsset({ previewUrl: "data:image/png;base64," + "A".repeat(2000) }));
  const qRes = storageMod.saveSnapshot(store.getSnapshot(), tightMem);
  assert.equal(qRes.imagesOmitted, true);
  const qRestored = stateMod.createStore();
  qRestored.hydrateSnapshot(storageMod.loadSnapshot(tightMem));
  assert.equal(qRestored.getSnapshot().characterRole, "customizable");

  // Reset character reverts to fixed; disableAndClear removes keys
  store.resetCharacter();
  assert.equal(store.getSnapshot().characterRole, "fixed");
  storageMod.disableAndClear(mem);
  assert.equal(mem.length, 0);
});

// --- v0.6.2 Multi-row & Opaque-Background Sprite Sheet Tests ---

test("v0.6.2 detectSpriteSheetGrid detects opaque solid-bg 5x8 sheet accurately", () => {
  const w = 400;
  const h = 250;
  const cw = 50;
  const ch = 50;
  const bg = [230, 231, 235, 255];
  const fg = [52, 58, 66, 255];
  const buf = makeRgbaBuffer(w, h, (x, y) => {
    const lx = x % cw;
    const ly = y % ch;
    return lx >= 12 && lx <= 37 && ly >= 6 && ly <= 45 ? fg : bg;
  });

  const det = assetQuality.detectSpriteSheetGrid(buf, w, h);
  assert.equal(det.likelySheet, true);
  assert.equal(det.method, "projection");
  assert.equal(det.isOpaqueSolidBg, true);
  assert.equal(det.cols, 8);
  assert.equal(det.rows, 5);

  const rep = assetQuality.analyzeSpriteSheet(buf, w, h, { cols: det.cols, rows: det.rows, rowIndex: 2 });
  assert.equal(rep.usedColorMask, true);
  assert.equal(rep.checks.length, 3);
  const byId = (id) => rep.checks.find((c) => c.id === id);
  assert.equal(byId("cell_coverage").status, "pass");
  assert.match(byId("cell_coverage").detail, /불투명 단색/);
  assert.equal(byId("height_consistency").status, "pass");
  assert.equal(byId("foot_jitter").status, "pass");
});

test("v0.6.2 detectSpriteSheetGrid ignores single character with small floating overhead speck", () => {
  const w = 128;
  const h = 128;
  const buf = makeRgbaBuffer(w, h, (x, y) => {
    const inBody = x >= 44 && x <= 84 && y >= 24 && y <= 116;
    const inSpeck = x >= 60 && x <= 66 && y >= 6 && y <= 10;
    return inBody || inSpeck ? [30, 40, 50, 255] : [0, 0, 0, 0];
  });
  const det = assetQuality.detectSpriteSheetGrid(buf, w, h);
  assert.equal(det.likelySheet, false);
  assert.equal(det.isOpaqueSolidBg, false);
});

// --- v0.6.3 Human Visual Annotation (Joints, Part Points, Region Boxes) Tests ---

test("v0.6.3 mapStagePointToAsset and mapStageBoxToAsset map, clamp, and reject tiny clicks", () => {
  const rect = { dx: 30, dy: 20, drawW: 400, drawH: 400 };
  const pCenter = assetQuality.mapStagePointToAsset(230, 220, rect, 128, 128);
  assert.deepEqual(pCenter, { x: 64, y: 64, nx: 0.5, ny: 0.5 });

  // Outside fitted stage clamps cleanly to [0..assetW/H]
  const pClamp = assetQuality.mapStagePointToAsset(-50, 999, rect, 128, 128);
  assert.deepEqual(pClamp, { x: 0, y: 128, nx: 0, ny: 1 });

  // Valid box
  const box = assetQuality.mapStageBoxToAsset(130, 120, 330, 320, rect, 128, 128);
  assert.deepEqual(box, { x: 32, y: 32, w: 64, h: 64, nx: 0.25, ny: 0.25, nw: 0.5, nh: 0.5 });

  // Tiny accidental click (<2px) returns null
  assert.equal(assetQuality.mapStageBoxToAsset(200, 200, 202, 201, rect, 128, 128), null);
});

test("v0.6.3 buildStandardJointTemplate creates 14 joints inside bbox with zero forbidden tool names", () => {
  const tmpl = assetQuality.buildStandardJointTemplate(
    { minX: 28, minY: 4, w: 70, h: 124, empty: false },
    128,
    128
  );
  assert.equal(tmpl.length, 14);
  for (const j of tmpl) {
    assert.equal(j.kind, "joint");
    assert.ok(j.x >= 28 && j.x <= 98, `joint ${j.jointId} x out of bbox: ${j.x}`);
    assert.ok(j.y >= 4 && j.y <= 128, `joint ${j.jointId} y out of bbox: ${j.y}`);
    assert.doesNotMatch(j.jointId, FORBIDDEN_TOOL_RE);
    assert.doesNotMatch(j.label, FORBIDDEN_TOOL_RE);
  }
  assert.equal(assetQuality.HUMAN_JOINT_LINKS.length, 13);
});

test("v0.6.3 buildDiscrepancyFixPrompt formats standalone & combined joints/points/boxes and sanitizes paths", () => {
  const annots = [
    { kind: "joint", jointId: "r_wrist", label: "오른손목", x: 32, y: 74, nx: 0.25, ny: 0.578 },
    { kind: "joint", jointId: "r_elbow", label: "오른팔꿈치", x: 40, y: 58, nx: 0.313, ny: 0.453 },
    { kind: "point", label: "머리(head)", x: 64, y: 18, nx: 0.5, ny: 0.141 },
    { kind: "box", label: "방패 C:\\Users\\secret\\s.png", x: 10, y: 40, w: 30, h: 40, nx: 0.078, ny: 0.313, nw: 0.234, nh: 0.313 }
  ];

  // Standalone (no AI comparison)
  const standalone = assetQuality.buildDiscrepancyFixPrompt(null, null, "", "hero.png", annots, { width: 128, height: 128 });
  assert.match(standalone, /사람 부위·관절 표기 전달 요청/);
  assert.match(standalone, /128×128px/);
  assert.match(standalone, /사람이 직접 표시한 관절 위치/);
  assert.match(standalone, /오른손목\(r_wrist\)/);
  assert.match(standalone, /사람이 직접 찍은 부위·영역 표기/);
  assert.match(standalone, /\[점\] 머리\(head\)/);
  assert.match(standalone, /\[박스\] 방패/);
  assert.match(standalone, /사람 표기 좌표 JSON/);
  assert.match(standalone, /"jointLinks":\[\["r_elbow","r_wrist"\]\]/);
  assert.doesNotMatch(standalone, /C:\\Users\\secret/);
  assert.match(standalone, /로컬 경로 제외/);
  assert.doesNotMatch(standalone, FORBIDDEN_TOOL_RE);

  // Combined with AI comparison
  const mockCmp = {
    summary: { status: "mismatch", mismatchCount: 1, closeCount: 0 },
    items: [{ label: "발바닥 기준선 Y", aiText: "50px", measuredText: "128px", status: "mismatch", deltaText: "차이 78px" }]
  };
  const combined = assetQuality.buildDiscrepancyFixPrompt(mockCmp, "mismatch", "손목 위치 수정", "hero.png", annots, { width: 128, height: 128 });
  assert.match(combined, /AI 수치 판단 vs 실제 픽셀 대조 수정 요청/);
  assert.match(combined, /발바닥 기준선 Y/);
  assert.match(combined, /오른손목\(r_wrist\)/);
  assert.match(combined, /손목 위치 수정/);
});

// --- v0.7 Intent-Lock Header, Echo Gate, coordSpace & Nearest-Pixel Snap Tests ---

test("v0.7 Intent-Lock Header & Echo-Before-Execute appear in 2D/3D metric requests and all 4 handoff modes", () => {
  const req2d = assetQuality.buildAiMetricsRequestPrompt({
    filename: "asset_5x8.png",
    width: 400,
    height: 250,
    isTransparent: true,
    cols: 8,
    rows: 5,
    likelySheet: true,
    characterRole: "customizable"
  });
  assert.match(req2d, /\[의도 잠금 헤더 · Intent-Lock\]/);
  assert.match(req2d, /\[실행 전 복창 게이트 · Echo-Before-Execute\]/);
  assert.match(req2d, /asset_5x8\.png/);
  assert.match(req2d, /400×250px/);
  assert.match(req2d, /8열 × 5행/);
  assert.match(req2d, /"coordSpace": "cell"/);
  assert.match(req2d, /"referenceCell": \[\s*0,\s*0\s*\]/);
  assert.match(req2d, /장비·복장 교체형/);
  assert.doesNotMatch(req2d, FORBIDDEN_TOOL_RE);

  const req3d = model3dInspector.build3dAiMetricsRequestPrompt({
    measured: {
      filename: "hero.glb",
      format: "GLB",
      fileSizeKB: 120,
      triangleCount: 512,
      jointCount: 12,
      animationCount: 2,
      animationNames: ["Idle", "Walk"],
      materialCount: 1,
      bbox3d: { width: 0.6, height: 1.8, depth: 0.4, minY: 0, minX: -0.3, centerX: 0, centerZ: 0 }
    }
  }, "fixed");
  assert.match(req3d, /\[의도 잠금 헤더 · Intent-Lock\]/);
  assert.match(req3d, /\[실행 전 복창 게이트 · Echo-Before-Execute\]/);
  assert.match(req3d, /hero\.glb/);
  assert.match(req3d, /512 tris/);
  assert.doesNotMatch(req3d, FORBIDDEN_TOOL_RE);

  for (const mode of ["sprite_2d", "multidir_2d", "char_3d", "equip_universal"]) {
    const fixedHo = assetHandoff.buildHandoffPrompt(
      { characterRole: "fixed", mode },
      { hasSource: true, isTransparent: true, likelySheet: mode === "sprite_2d", detectedCols: mode === "sprite_2d" ? 8 : 1, detectedRows: mode === "sprite_2d" ? 5 : 1, filename: "a.png", outputWidth: 400, outputHeight: 250 },
      {}
    );
    assert.match(fixedHo.promptText, /\[의도 잠금 헤더 · Intent-Lock\]/);
    assert.match(fixedHo.promptText, /\[실행 전 복창 게이트 · Echo-Before-Execute\]/);
    assert.match(fixedHo.promptText, /고정 외형 \(적군·NPC\)/);
    assert.doesNotMatch(fixedHo.promptText, /Base Body/);
    assert.doesNotMatch(fixedHo.promptText, /anchors\.json/);
    assert.doesNotMatch(fixedHo.promptText, FORBIDDEN_TOOL_RE);
  }
});

test("v0.7 coordSpace cell vs sheet both pass with 0 mismatches on 5x8 sheet; omitted coordSpace warns only on multi-sheet", () => {
  const w = 400;
  const h = 250;
  const cw = 50;
  const ch = 50;
  const buf = makeRgbaBuffer(w, h, (x, y) => {
    const lx = x % cw;
    const ly = y % ch;
    return lx >= 10 && lx <= 39 && ly >= 6 && ly <= 45 ? [60, 120, 140, 255] : [0, 0, 0, 0];
  });
  const qRep = assetQuality.analyzeProcessedAsset(buf, w, h, { preset: "original", trimEnabled: false });
  const sheetRep = assetQuality.analyzeSpriteSheet(buf, w, h, { cols: 8, rows: 5, rowIndex: 0 });
  sheetRep.likelySheet = true;
  sheetRep.detectedCols = 8;
  sheetRep.detectedRows = 5;

  // 1. coordSpace: "cell", referenceCell: [0, 0] (0-normalized inside 50x50 cell)
  const cellAi = assetQuality.parseAiMetricsText(JSON.stringify({
    width: w,
    height: h,
    cols: 8,
    rows: 5,
    transparentBg: true,
    coordSpace: "cell",
    referenceCell: [0, 0],
    pivot: { x: 0.5, y: 0.92 },
    footY: 0.92,
    bbox: { x: 0.2, y: 0.12, w: 0.6, h: 0.8 },
    sockets: { head: [0.5, 0.25], rarm: [0.68, 0.5] }
  }), w, h, { cols: 8, rows: 5 });
  assert.equal(cellAi.ok, true);
  assert.equal(cellAi.metrics.coordSpace, "cell");
  assert.equal(cellAi.metrics.sockets.head.px.x, 25);
  assert.equal(cellAi.metrics.sockets.head.px.y, 12.5);
  const cellCmp = assetQuality.compareAiMetricsWithAsset(cellAi, qRep, buf, w, h, sheetRep);
  assert.equal(cellCmp.summary.mismatchCount, 0, JSON.stringify(cellCmp.items));
  assert.equal(cellCmp.summary.closeCount, 0, JSON.stringify(cellCmp.items));
  assert.ok(cellCmp.resolvedCell && cellCmp.resolvedCell.w === 50);

  // 2. coordSpace: "sheet", referenceCell: [0, 0]
  const sheetAi = assetQuality.parseAiMetricsText(JSON.stringify({
    width: w,
    height: h,
    cols: 8,
    rows: 5,
    transparentBg: true,
    coordSpace: "sheet",
    referenceCell: [0, 0],
    bbox: { x: 10 / w, y: 6 / h, w: 380 / w, h: 240 / h },
    sockets: { head: [25 / w, 15 / h], rarm: [35 / w, 25 / h] }
  }), w, h, { cols: 8, rows: 5 });
  const sheetCmp = assetQuality.compareAiMetricsWithAsset(sheetAi, qRep, buf, w, h, sheetRep);
  assert.equal(sheetCmp.summary.mismatchCount, 0, JSON.stringify(sheetCmp.items));
  assert.equal(sheetCmp.summary.closeCount, 0, JSON.stringify(sheetCmp.items));

  // 3. Omitted coordSpace on 5x8 sheet emits warning ("close")
  const omitSheetAi = assetQuality.parseAiMetricsText(JSON.stringify({ width: w, height: h, cols: 8, rows: 5 }), w, h, { cols: 8, rows: 5 });
  const omitSheetCmp = assetQuality.compareAiMetricsWithAsset(omitSheetAi, qRep, buf, w, h, sheetRep);
  const csWarn = omitSheetCmp.items.find((it) => it.id === "coordSpace");
  assert.ok(csWarn && csWarn.status === "close");

  // 4. Omitted coordSpace on 1x1 single sprite does NOT emit false warning
  const singleBuf = makeRgbaBuffer(64, 64, (x, y) => (x >= 16 && x <= 47 && y >= 8 && y <= 55 ? [200, 200, 200, 255] : [0, 0, 0, 0]));
  const singleQ = assetQuality.analyzeProcessedAsset(singleBuf, 64, 64, { preset: "square_1024" });
  const singleAi = assetQuality.parseAiMetricsText(JSON.stringify({ width: 64, height: 64 }), 64, 64);
  const singleCmp = assetQuality.compareAiMetricsWithAsset(singleAi, singleQ, singleBuf, 64, 64, null);
  assert.equal(singleCmp.items.find((it) => it.id === "coordSpace"), undefined);
});

test("v0.7 nearest-opaque-pixel snap warns on floating socket and injects snap JSON + Intent-Lock into fix prompt", () => {
  const buf = makeRgbaBuffer(100, 100, (x, y) => (x >= 35 && x <= 64 && y >= 15 && y <= 84 ? [220, 180, 120, 255] : [0, 0, 0, 0]));
  const qRep = assetQuality.analyzeProcessedAsset(buf, 100, 100, { preset: "square_1024" });

  // Floating socket at (10, 50) -> nearest foreground pixel must be (35, 50), dist=25
  const near = assetQuality.findNearestForegroundPixel(buf, 100, 100, 10, 50);
  assert.ok(near);
  assert.equal(near.x, 35);
  assert.equal(near.y, 50);
  assert.equal(near.distPx, 25);

  const ai = assetQuality.parseAiMetricsText(JSON.stringify({
    width: 100,
    height: 100,
    coordSpace: "sheet",
    sockets: { rarm: [10, 50] }
  }), 100, 100);
  const cmp = assetQuality.compareAiMetricsWithAsset(ai, qRep, buf, 100, 100, null);
  const sock = cmp.items.find((it) => it.id === "socket:rarm");
  assert.equal(sock.status, "mismatch");
  assert.match(sock.deltaText, /허공/);
  assert.match(sock.deltaText, /추천 스냅 \(35, 50\)px/);
  assert.equal(cmp.socketSnaps.length, 1);
  assert.equal(cmp.socketSnaps[0].to.x, 35);
  assert.equal(cmp.socketSnaps[0].to.y, 50);

  const fixPrompt = assetQuality.buildDiscrepancyFixPrompt(
    cmp,
    "mismatch",
    "오른팔 허공 이탈",
    "asset_square_1024.png",
    [],
    { width: 100, height: 100 },
    { isTransparent: true, cols: 1, rows: 1, coordSpace: "sheet", characterRole: "fixed" }
  );
  assert.match(fixPrompt, /\[의도 잠금 헤더 · Intent-Lock\]/);
  assert.match(fixPrompt, /\[추천 소켓 실픽셀 스냅 좌표\]/);
  assert.match(fixPrompt, /"rarm":\[0\.35,0\.5\]/);
  assert.match(fixPrompt, /3줄로 복창/);
  assert.doesNotMatch(fixPrompt, FORBIDDEN_TOOL_RE);
});

// --- v1.0 Game Dev Workbench Tests ---

test("v1.0 project.json export/import round-trip preserves all 6 stations and rejects malformed JSON", () => {
  const proj = coreManifest.createDefaultProject();
  proj.meta.name = "폐허 탐사 프로토타입";
  proj.meta.dimension = "3d";
  proj.meta.engine = "godot4";
  proj.stationStatus.design = "VERIFIED";
  proj.stations.assets.registry.push({ id: "ruins_pillar", label: "폐허 기둥", category: "prop_tile", animKeys: [] });
  proj.stations.qa.maxHitchMs = 14.2;

  const json = coreManifest.exportProjectJson(proj);
  const res = coreManifest.importProjectJson(json);
  assert.equal(res.ok, true);
  assert.equal(res.project.meta.name, "폐허 탐사 프로토타입");
  assert.equal(res.project.meta.engine, "godot4");
  assert.equal(res.project.meta.dimension, "3d");
  assert.equal(res.project.stationStatus.design, "VERIFIED");
  assert.ok(res.project.stations.assets.registry.some((r) => r.id === "ruins_pillar"));
  assert.equal(res.project.stations.qa.maxHitchMs, 14.2);

  assert.equal(coreManifest.importProjectJson("{bad json").ok, false);
  assert.equal(coreManifest.importProjectJson("[]").ok, false);
});

test("v1.0 Intent-Lock Header & Echo-Before-Execute inject cleanly into all lifecycle prompts", () => {
  const proj = coreManifest.createDefaultProject();
  const bundle = stationVerifiers.buildReleaseBundle(proj);
  const prompts = [
    coreIntent.buildDesignPrompt(proj),
    coreIntent.buildLogicPrompt(proj),
    coreIntent.buildWorldPrompt(proj),
    coreIntent.buildQaFixPrompt(proj, { issues: [{ severity: "warn", message: "테스트 이슈" }] }),
    coreIntent.buildReleasePrompt(proj, bundle)
  ];
  for (const p of prompts) {
    assert.match(p, /\[INTENT-LOCK HEADER — 절대 변경 금지\]/);
    assert.match(p, /\[실행 전 복창 게이트 \(Echo-Before-Execute\)\]/);
    assert.doesNotMatch(p, FORBIDDEN_TOOL_RE);
  }
});

test("v1.0 verifiers catch Design contradiction, Logic orphan/prob sum/impure, World isolated/unregistered/dialogue, and QA cross-checks", () => {
  const proj = coreManifest.createDefaultProject();

  // Stage 1 contradiction: 3d + canvas2d
  const dRep = stationVerifiers.verifyDesignJson({
    projectName: "Test", genre: "Action", dimension: "3d", engine: "canvas2d", coreLoop: "loop", entities: ["hero"], nonGoals: ["none"]
  }, proj);
  assert.equal(dRep.ok, false);
  assert.ok(dRep.issues.some((i) => i.code === "DIM_ENGINE_CONFLICT"));

  // Stage 3: orphan state + negative formula + prob sum error + DOM usage
  const lRep = stationVerifiers.verifyLogicJson({
    initialState: "idle",
    states: ["idle", "walk", "ghost_state"],
    transitions: [{ from: "idle", to: "walk" }],
    formulas: [{ name: "dmg", min: -5, max: 10 }],
    dropTable: [{ id: "a", probability: 0.4 }, { id: "b", probability: 0.2 }],
    usesDomOrRenderer: true
  });
  assert.equal(lRep.ok, false);
  assert.ok(lRep.issues.some((i) => i.code === "ORPHAN_STATE"));
  assert.ok(lRep.issues.some((i) => i.code === "NEGATIVE_FORMULA"));
  assert.ok(lRep.issues.some((i) => i.code === "PROB_SUM_ERROR"));
  assert.ok(lRep.issues.some((i) => i.code === "IMPURE_LOGIC"));

  // Stage 4: isolated zone + unregistered asset ID + missing dialogue transition key
  const wRep = stationVerifiers.verifyWorldJson({
    startZone: "hub_village",
    zones: [
      { id: "hub_village", exits: ["forest_gate"], spawns: [{ assetId: "missing_dragon", rate: 1 }] },
      { id: "forest_gate", exits: [], spawns: [{ assetId: "slime_enemy", rate: 1 }] },
      { id: "secret_island", exits: [], spawns: [] }
    ],
    dialogues: {
      dlg_start: { text: "안녕", next: "dlg_missing" }
    }
  }, proj);
  assert.equal(wRep.ok, false);
  assert.ok(wRep.issues.some((i) => i.code === "ISOLATED_ZONE"));
  assert.ok(wRep.issues.some((i) => i.code === "UNREGISTERED_ASSET"));
  assert.ok(wRep.issues.some((i) => i.code === "MISSING_DIALOGUE_KEY"));

  // Stage 5: cross-stage integrity finds missing anim key & world issues
  proj.stations.logic.fsmStates = ["idle", "glide_unregistered"];
  proj.stations.world.aiResultText = JSON.stringify({
    startZone: "hub_village",
    zones: [{ id: "hub_village", exits: [], spawns: [{ assetId: "ghost_npc", rate: 1 }] }]
  });
  const qRep = stationVerifiers.verifyCrossStageIntegrity(proj);
  assert.equal(qRep.ok, false);
  assert.ok(qRep.issues.some((i) => i.code === "MISSING_ANIM_KEY"));
  assert.ok(qRep.issues.some((i) => i.code === "WORLD_UNREGISTERED_ASSET"));

  // Stage 6: release bundle includes ONLY VERIFIED/LOCKED
  proj.stationStatus.design = "VERIFIED";
  proj.stationStatus.assets = "LOCKED";
  proj.stationStatus.logic = "DRAFT";
  const bundle = stationVerifiers.buildReleaseBundle(proj);
  assert.deepEqual(bundle.includedStations, ["design", "assets"]);
  assert.ok(bundle.unverifiedStations.includes("logic"));
  assert.equal(bundle.hasWarnings, true);
});

test("v1.0 persistence handles dirty flags, 15-slot checkpoints, restore, auto-backup, and QuotaExceeded binary stripping", () => {
  const mem = makeMemoryStorage(false);
  const pm = corePersistence.createPersistenceManager({
    storage: mem,
    isAutoSaveEnabled: () => true,
    debounceMs: 50
  });

  const proj = coreManifest.createDefaultProject();
  proj.meta.name = "원본 상태";
  pm.markDirty(proj);
  assert.equal(pm.isDirty(), true);

  pm.saveNow(proj, false);
  assert.equal(pm.isDirty(), false);
  assert.ok(pm.getLastSavedAt() > 0);

  // Create checkpoint -> mutate -> restore 100%
  const cp = pm.createCheckpoint(proj, "초기 설계");
  proj.meta.name = "변경된 상태";
  proj.stationStatus.logic = "VERIFIED";
  pm.createAutoBackupBeforeOverwrite(proj, "파일 불러오기");
  assert.equal(pm.listCheckpoints().length, 2);

  const restored = pm.restoreCheckpoint(cp.id);
  assert.equal(restored.meta.name, "원본 상태");
  assert.equal(restored.stationStatus.logic, "DRAFT");

  // 15-slot circular limit
  for (let i = 0; i < 20; i++) {
    pm.createCheckpoint(proj, `snap_${i}`);
  }
  assert.equal(pm.listCheckpoints().length, 15);
  assert.equal(pm.listCheckpoints()[0].memo, "snap_19");

  // QuotaExceededError strips data:image/ binaries without crashing
  const tinyStore = makeMemoryStorage(true, 2600);
  const pmQuota = corePersistence.createPersistenceManager({
    storage: tinyStore,
    isAutoSaveEnabled: () => true,
    debounceMs: 10
  });
  const bigProj = coreManifest.createDefaultProject();
  bigProj.stations.assets.studioSnapshot = {
    previewUrl: "data:image/png;base64," + "A".repeat(4000),
    activeMode: "walk"
  };
  const saveRes = pmQuota.saveNow(bigProj, true);
  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.stripped, true);
  assert.equal(pmQuota.getQuotaWarning(), true);
  const loaded = pmQuota.loadFromStorage();
  assert.equal(loaded.stations.assets.studioSnapshot.previewUrl, "");
  assert.equal(loaded.stations.assets.studioSnapshot.activeMode, "walk");
});

// --- v1.1 Spec Sharding, Evidence Gate / Non-Goal Guard, Frame Continuity Tests ---

test("v1.1 schema v1.1 backward-compatibly imports v1.0 project.json with default sharding & evidence", () => {
  const v10 = coreManifest.createDefaultProject();
  v10.schemaVersion = "1.0";
  delete v10.sharding;
  delete v10.evidence;
  const imported = coreManifest.importProjectJson(JSON.stringify(v10));
  assert.equal(imported.ok, true);
  assert.equal(imported.project.schemaVersion, coreManifest.SCHEMA_VERSION);
  assert.equal(imported.project.sharding.mode, "sharded");
  assert.deepEqual(imported.project.evidence.design, []);
  assert.deepEqual(imported.project.evidence.assets, []);
});

test("v1.1 spec sharding compiler excludes unrelated stations, computes exact savings %, and builds shard filename", () => {
  const proj = coreManifest.createDefaultProject();
  proj.stations.world.spawnSummary = "EXTRA_WORLD_DATA ".repeat(60);
  proj.stations.logic.formulas = "EXTRA_LOGIC_FORMULA ".repeat(40);

  const shard = coreIntent.compileShardedPrompt(proj, {
    stationId: "design",
    entityId: "player_hero",
    mode: "sharded"
  });
  assert.equal(shard.mode, "sharded");
  assert.ok(shard.savedPercent > 40, `expected >40% savings, got ${shard.savedPercent}%`);
  assert.equal(shard.savedChars, shard.fullChars - shard.shardChars);
  assert.equal(shard.shardFilename, "shard_design_player_hero.md");
  assert.ok(!shard.promptText.includes("EXTRA_WORLD_DATA"));
  assert.ok(!shard.promptText.includes("EXTRA_LOGIC_FORMULA"));
  assert.ok(shard.excludedStations.includes("world"));
  assert.ok(shard.excludedStations.includes("logic"));
  assert.doesNotMatch(shard.promptText, FORBIDDEN_TOOL_RE);

  const full = coreIntent.compileShardedPrompt(proj, { stationId: "design", mode: "full" });
  assert.equal(full.savedPercent, 0);
  assert.ok(full.promptText.includes("EXTRA_WORLD_DATA"));
});

test("v1.1 evidence gate blocks VERIFIED without evidence, passes after recording, and supports explicit override", () => {
  const proj = coreManifest.createDefaultProject();
  const blocked = stationVerifiers.evaluateVerificationGate(proj, "logic", {});
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.some((r) => r.includes("증거")));

  const overridden = stationVerifiers.evaluateVerificationGate(proj, "logic", { overrideReason: "수동 검증 완료" });
  assert.equal(overridden.allowed, true);
  assert.equal(overridden.overridden, true);

  stationVerifiers.recordEvidence(proj, "logic", { type: "logic_verify", summary: "3단계 검증 PASS", result: "PASS" });
  const passed = stationVerifiers.evaluateVerificationGate(proj, "logic", {});
  assert.equal(passed.allowed, true);
  assert.equal(passed.overridden, false);
  assert.equal(passed.passEvidenceCount, 1);
});

test("v1.1 Non-Goal conflict detector scans pasted JSON and blocks VERIFIED on violations", () => {
  const proj = coreManifest.createDefaultProject();
  proj.stations.design.nonGoals = ["멀티플레이 서버 구현 제외", "과금 상점 제외"];
  proj.stations.world.aiResultText = JSON.stringify({
    startZone: "hub_village",
    zones: [{ id: "hub_village", exits: [], note: "여기에 멀티플레이 서버와 과금 상점 NPC 배치" }]
  });
  stationVerifiers.recordEvidence(proj, "world", { type: "world_verify", summary: "월드 PASS", result: "PASS" });

  const scan = stationVerifiers.scanNonGoalConflicts(proj.stations.world.aiResultText, proj.stations.design.nonGoals);
  assert.equal(scan.ok, false);
  assert.ok(scan.conflicts.some((c) => c.keyword.includes("멀티플레이")));
  assert.ok(scan.conflicts.some((c) => c.keyword.includes("과금")));

  const gate = stationVerifiers.evaluateVerificationGate(proj, "world", {});
  assert.equal(gate.allowed, false);
  assert.ok(gate.reasons.some((r) => r.includes("Non-Goals")));

  // Also detects Non-Goal conflict inside station SPEC inputs (even without pasted AI JSON)
  const specProj = coreManifest.createDefaultProject();
  specProj.stations.design.nonGoals = ["멀티플레이 서버 구현 제외"];
  specProj.stations.world.spawnSummary = "여기에 멀티플레이 서버 로비 스폰";
  specProj.stations.world.aiResultText = "";
  stationVerifiers.recordEvidence(specProj, "world", { type: "world_verify", summary: "월드 PASS", result: "PASS" });
  const specGate = stationVerifiers.evaluateVerificationGate(specProj, "world", {});
  assert.equal(specGate.allowed, false);
  assert.ok(specGate.conflicts.some((c) => c.path === "world.spec"));
});

test("v1.1 analyzeSheetContinuity flags positional loop jump (>25%) as anomaly while normal pose shift stays ok", () => {
  const cols = 4;
  const rows = 2;
  const cellW = 60;
  const cellH = 60;
  const w = cols * cellW;
  const h = rows * cellH;
  const buf = makeRgbaBuffer(w, h, (x, y) => {
    const col = Math.floor(x / cellW);
    const row = Math.floor(y / cellH);
    const lx = x % cellW;
    const ly = y % cellH;
    // Row 0: normal animation (col 3 shifts horizontally by 3px = 5% < 25%, arm pixel differs >1%)
    if (row === 0) {
      const sx = col === 3 ? 3 : 0;
      const arm = col === 3 ? (lx >= 36 && lx <= 42 && ly >= 20 && ly <= 32) : false;
      const body = lx >= 20 + sx && lx <= 35 + sx && ly >= 10 && ly <= 50;
      return (body || arm) ? [50, 140, 110, 255] : [0, 0, 0, 0];
    }
    // Row 1: col 3 teleports horizontally by +20px (33.3% > 25%) -> loopStatus === "jump" anomaly!
    const sx = col === 3 ? 20 : 0;
    const body = lx >= 10 + sx && lx <= 25 + sx && ly >= 10 && ly <= 50;
    return body ? [180, 90, 60, 255] : [0, 0, 0, 0];
  });
  const rep = assetQuality.analyzeSheetContinuity(buf, w, h, { cols, rows });
  assert.equal(rep.rowReports[0].loopStatus, "ok");
  assert.equal(rep.rowReports[1].loopStatus, "jump");
  assert.ok(rep.rowReports[1].loopPosJumpPct > 25);
  const jumpAn = rep.anomalies.find((a) => a.row === 1 && a.col === 3);
  assert.ok(jumpAn && jumpAn.reasons.some((r) => r.includes("위치 급점프")));
});

test("v1.1 analyzeSheetContinuity detects lifted footY (+10px) and duplicate end frame on synthetic 2x4 sheet", () => {
  const cols = 4;
  const rows = 2;
  const cellW = 50;
  const cellH = 60;
  const w = cols * cellW;
  const h = rows * cellH;

  const buf = makeRgbaBuffer(w, h, (x, y) => {
    const col = Math.floor(x / cellW);
    const row = Math.floor(y / cellH);
    const lx = x % cellW;
    const ly = y % cellH;

    // Row 0: cols 0 and 3 are IDENTICAL (duplicate loop end frame); cols 1 and 2 shift slightly
    if (row === 0) {
      const shiftX = (col === 1) ? 2 : (col === 2) ? -2 : 0;
      const inBody = lx >= 16 + shiftX && lx <= 33 + shiftX && ly >= 10 && ly <= 52;
      return inBody ? [40, 120, 180, 255] : [0, 0, 0, 0];
    }

    // Row 1: col 2 is lifted UP by 10px (footY 42 vs ref 52 -> 16.7% > 3% threshold)
    const liftY = (col === 2) ? -10 : 0;
    const shiftX = (col === 3) ? 1 : 0; // make loop non-duplicate on row 1
    const inBody = lx >= 16 + shiftX && lx <= 33 + shiftX && ly >= 10 + liftY && ly <= 52 + liftY;
    return inBody ? [180, 90, 60, 255] : [0, 0, 0, 0];
  });

  const rep = assetQuality.analyzeSheetContinuity(buf, w, h, { cols, rows });
  assert.equal(rep.status, "WARN");
  // Row 0 Col 3 (0-indexed) should be flagged as duplicate loop end frame
  const dup = rep.anomalies.find((a) => a.row === 0 && a.col === 3);
  assert.ok(dup, `expected duplicate loop anomaly on (0,3), got ${JSON.stringify(rep.anomalies)}`);
  assert.ok(dup.reasons.some((r) => r.includes("중복 끝프레임")));
  // Row 1 Col 2 (0-indexed) should be flagged for footY lift 10px
  const lifted = rep.anomalies.find((a) => a.row === 1 && a.col === 2);
  assert.ok(lifted, `expected footY anomaly on (1,2), got ${JSON.stringify(rep.anomalies)}`);
  assert.ok(lifted.reasons.some((r) => r.includes("10px")));

  const fix = assetQuality.buildContinuityFixPrompt(rep, "hero_2x4.png", { characterRole: "fixed" });
  assert.match(fix, /Row 2 Col 3/);
  assert.match(fix, /Row 1 Col 4/);
  assert.match(fix, /전체 시트를 다시 그리지 마세요/);
  assert.doesNotMatch(fix, FORBIDDEN_TOOL_RE);
});

// --- v1.2 Pure JS 3D (.glb/.gltf) Reverse-Verifier Tests ---

function makeV12Glb(opts = {}) {
  const minY = opts.minY ?? 0;
  const height = opts.height ?? 1.72;
  const width = opts.width ?? 0.6;
  const depth = opts.depth ?? 0.4;
  const triangleCount = opts.triangleCount ?? 4200;
  const indexCount = triangleCount * 3;
  const rootScale = opts.rootScale ?? null;
  const rootRotation = opts.rootRotation ?? null;
  const nodeNames = opts.nodeNames ?? ["Socket_Head", "rarm", "larm", "core", "legs", "shell"];
  const jointNames = opts.jointNames ?? [];
  const animationClips = opts.animationClips ?? [
    { name: "Idle", duration: 1.5 },
    { name: "Walk", duration: 1.0 },
    { name: "Run", duration: 0.7 },
    { name: "Action", duration: 0.8 },
    { name: "Hit", duration: 0.4 }
  ];
  const materialCount = opts.materialCount ?? 1;
  const textureCount = opts.textureCount ?? 1;
  const chunk0Type = opts.chunk0Type ?? 0x4e4f534a; // "JSON"
  const magic = opts.magic ?? 0x46546c67; // "glTF"
  const version = opts.version ?? 2;

  const accessors = [
    {
      bufferView: 0,
      componentType: 5126,
      count: 8,
      type: "VEC3",
      min: [-width / 2, minY, -depth / 2],
      max: [width / 2, minY + height, depth / 2]
    },
    {
      bufferView: 1,
      componentType: 5125,
      count: indexCount,
      type: "SCALAR"
    }
  ];

  const nodes = [];
  const rootNode = { name: "HeroRoot", mesh: 0, children: [] };
  if (rootScale) rootNode.scale = rootScale;
  if (rootRotation) rootNode.rotation = rootRotation;
  nodes.push(rootNode);

  for (const nm of nodeNames) {
    const idx = nodes.length;
    nodes.push({ name: nm });
    rootNode.children.push(idx);
  }
  const jointIndices = [];
  for (const jn of jointNames) {
    const idx = nodes.length;
    nodes.push({ name: jn });
    jointIndices.push(idx);
    rootNode.children.push(idx);
  }

  const animations = animationClips.map((cl, i) => {
    const accIdx = accessors.length;
    accessors.push({
      componentType: 5126,
      count: 2,
      type: "SCALAR",
      min: [0],
      max: [cl.duration]
    });
    return {
      name: cl.name,
      samplers: [{ input: accIdx, output: 0 }],
      channels: [{ sampler: 0, target: { node: 0, path: "translation" } }]
    };
  });

  // Only include 8 vertex floats + 36 index bytes in binary buffer for tiny fast synthetic test
  const hw = width / 2, hd = depth / 2;
  const verts = new Float32Array([
    -hw, minY, -hd, hw, minY, -hd, hw, minY, hd, -hw, minY, hd,
    -hw, minY + height, -hd, hw, minY + height, -hd, hw, minY + height, hd, -hw, minY + height, hd
  ]);
  const tris = new Uint32Array([
    0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6,
    0, 4, 5, 0, 5, 1, 2, 6, 7, 2, 7, 3,
    0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2
  ]);
  const binLen = verts.byteLength + tris.byteLength;
  const gltf = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: binLen }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: verts.byteLength },
      { buffer: 0, byteOffset: verts.byteLength, byteLength: tris.byteLength }
    ],
    accessors,
    materials: Array.from({ length: materialCount }, (_, i) => ({ name: `Mat_${i}` })),
    textures: Array.from({ length: textureCount }, (_, i) => ({ source: i })),
    images: Array.from({ length: textureCount }, (_, i) => ({ name: `Tex_${i}`, mimeType: "image/png" })),
    meshes: [{ name: "HeroMesh", primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    skins: jointIndices.length > 0 ? [{ joints: jointIndices }] : [],
    nodes,
    scenes: [{ nodes: [0] }],
    scene: 0,
    animations
  };

  let jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonPad = (4 - (jsonBytes.byteLength % 4)) % 4;
  const jsonPadded = new Uint8Array(jsonBytes.byteLength + jsonPad);
  jsonPadded.fill(0x20);
  jsonPadded.set(jsonBytes);

  const totalLen = 12 + 8 + jsonPadded.byteLength + 8 + binLen;
  const ab = new ArrayBuffer(totalLen);
  const view = new DataView(ab);
  view.setUint32(0, magic, true);
  view.setUint32(4, version, true);
  view.setUint32(8, totalLen, true);
  view.setUint32(12, jsonPadded.byteLength, true);
  view.setUint32(16, chunk0Type, true);
  new Uint8Array(ab, 20, jsonPadded.byteLength).set(jsonPadded);
  const binOff = 20 + jsonPadded.byteLength;
  view.setUint32(binOff, binLen, true);
  view.setUint32(binOff + 4, 0x004e4942, true);
  new Uint8Array(ab, binOff + 8, verts.byteLength).set(new Uint8Array(verts.buffer));
  new Uint8Array(ab, binOff + 8 + verts.byteLength, tris.byteLength).set(new Uint8Array(tris.buffer));
  return ab;
}

test("v1.2 valid synthetic .glb passes all 5 contract checks and unlocks Stage 2 Evidence Gate", () => {
  const ab = makeV12Glb({
    triangleCount: 4200,
    minY: 0,
    height: 1.72,
    nodeNames: ["Socket_Head", "socket-rarm", "larm_socket", "Bip01_Core", "legs", "shell"],
    animationClips: [
      { name: "Idle", duration: 1.6 },
      { name: "Walk", duration: 1.0 },
      { name: "Run", duration: 0.7 },
      { name: "Action", duration: 0.9 },
      { name: "Hit", duration: 0.4 }
    ]
  });
  const parsed = model3dInspector.parseModelFileData(ab, "hero_valid.glb");
  assert.equal(parsed.ok, true);
  assert.equal(parsed.triangleCount, 4200);
  assert.equal(parsed.animationClips.length, 5);
  assert.equal(parsed.rootTransforms.hasUnappliedScale, false);

  const cRep = model3dInspector.verifyModel3dContract(parsed, {
    triBudget: 15000,
    characterRole: "customizable",
    enforceSockets: true
  });
  assert.equal(cRep.status, "PASS", JSON.stringify(cRep.issues));
  assert.equal(cRep.checks.length, 5);
  assert.equal(cRep.errorCount, 0);
  assert.equal(cRep.warnCount, 0);

  const ev = model3dInspector.build3dEvidenceObject(cRep);
  assert.equal(ev.mode, "3d-glb");
  assert.equal(ev.result, "PASS");
  assert.equal(ev.measured.minY, 0);
  assert.equal(ev.measured.height, 1.72);

  const proj = coreManifest.createDefaultProject();
  stationVerifiers.recordEvidence(proj, "assets", ev);
  assert.equal(proj.evidence.assets[0].mode, "3d-glb");
  const gate = stationVerifiers.evaluateVerificationGate(proj, "assets", {});
  assert.equal(gate.allowed, true);
  assert.equal(gate.passEvidenceCount, 1);
});

test("v1.2 defective synthetic .glb detects all 4+ defects and emits clean 3D fix prompt", () => {
  const ab = makeV12Glb({
    triangleCount: 28400,
    minY: 0.35,
    height: 2.3,
    rootScale: [2, 2, 2],
    nodeNames: ["Socket_Head", "larm", "core", "legs", "shell"], // missing rarm
    animationClips: [
      { name: "Idle", duration: 1.2 },
      { name: "Run", duration: 0.6 },
      { name: "Action", duration: 0.8 },
      { name: "Hit", duration: 0 } // zero-duration clip & missing Walk
    ]
  });
  const parsed = model3dInspector.parseModelFileData(ab, "hero_bad.glb");
  assert.equal(parsed.ok, true);
  // World-space minY after rootScale=[2,2,2] is 0.7m, height is 4.6m (both clearly out of spec!)
  const cRep = model3dInspector.verifyModel3dContract(parsed, {
    triBudget: 15000,
    characterRole: "customizable",
    enforceSockets: true
  });
  assert.equal(cRep.status, "FAIL");
  assert.equal(cRep.ok, false);
  const byId = (id) => cRep.checks.find((c) => c.id === id);
  assert.equal(byId("poly_material").status, "fail");
  assert.equal(byId("ground_scale_root").status, "fail");
  assert.equal(byId("sockets").status, "fail");
  assert.equal(byId("animations").status, "fail");
  assert.ok(cRep.summaryMeta.missingSockets.includes("rarm"));
  assert.ok(cRep.summaryMeta.missingClips.includes("Walk"));
  assert.ok(cRep.summaryMeta.zeroDurationClips.includes("Hit"));
  assert.equal(cRep.summaryMeta.rootUnappliedScale, true);

  const fixPrompt = model3dInspector.build3dContractFixPrompt(cRep, coreManifest.createDefaultProject());
  assert.match(fixPrompt, /28,400 > 예산 15,000/);
  assert.match(fixPrompt, /발바닥 들림/);
  assert.match(fixPrompt, /미적용 스케일/);
  assert.match(fixPrompt, /rarm/);
  assert.match(fixPrompt, /Walk/);
  assert.match(fixPrompt, /Hit/);
  assert.doesNotMatch(fixPrompt, FORBIDDEN_TOOL_RE);
});

test("v1.2 corrupt GLB binaries (bad magic, version 1, non-JSON Chunk 0, truncated) fail safely", () => {
  const badMagic = makeV12Glb({ magic: 0xdeadbeef });
  assert.equal(model3dInspector.parseModelFileData(badMagic, "bad_magic.glb").ok, false);

  const badVer = makeV12Glb({ version: 1 });
  assert.equal(model3dInspector.parseModelFileData(badVer, "bad_ver.glb").ok, false);

  const badChunk0 = makeV12Glb({ chunk0Type: 0x004e4942 });
  const c0Res = model3dInspector.parseModelFileData(badChunk0, "bad_chunk0.glb");
  assert.equal(c0Res.ok, false);
  assert.match(c0Res.error, /Chunk 0/);

  const truncated = makeV12Glb().slice(0, 24);
  assert.equal(model3dInspector.parseModelFileData(truncated, "trunc.glb").ok, false);
});

test("v1.2 project.json & checkpoint preserve verifier3d config/evidence and strip ArrayBuffer binaries", () => {
  const proj = coreManifest.createDefaultProject();
  assert.equal(proj.schemaVersion, "1.2");
  proj.stations.assets.verifier3d.config.triBudget = 5000;
  proj.stations.assets.verifier3d.config.enforceSockets = true;
  proj.stations.assets.verifier3d.lastEvidence = {
    mode: "3d-glb",
    result: "PASS",
    filename: "mob.glb",
    rawBin: new Uint8Array([1, 2, 3, 4]).buffer
  };
  const exported = coreManifest.exportProjectJson(proj);
  const reimp = coreManifest.importProjectJson(exported);
  assert.equal(reimp.ok, true);
  assert.equal(reimp.project.stations.assets.verifier3d.config.triBudget, 5000);
  assert.equal(reimp.project.stations.assets.verifier3d.config.enforceSockets, true);
  assert.equal(reimp.project.stations.assets.verifier3d.lastEvidence.rawBin, null);

  // Backward compatibility: v1.0 & v1.1 imports succeed cleanly
  const v11 = coreManifest.createDefaultProject();
  v11.schemaVersion = "1.1";
  delete v11.stations.assets.verifier3d;
  const r11 = coreManifest.importProjectJson(JSON.stringify(v11));
  assert.equal(r11.ok, true);
  assert.equal(r11.project.schemaVersion, "1.2");
  assert.equal(r11.project.stations.assets.verifier3d.config.triBudget, 15000);
});
