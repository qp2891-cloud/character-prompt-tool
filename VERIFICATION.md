# 검증 기록 — 게임 캐릭터 프롬프트 도구

## v1.2 순수 JS 3D(`.glb`/`.gltf`) 역검증기 듀얼 모드 검증 (2026-12-26)

- 작업 브랜치: `feat/v1.2-glb-3d-verifier` (기준: `feat/v1.1-sharding-gates-continuity` `98c124d`, **`main` 병합·푸시 전 로컬 커밋 상태**)
- 주요 구현:
  - `src/model3d-inspector.js`: GLB **Chunk 0 타입(`0x4E4F534A` JSON)** 검증 추가, `nodeNames`·`imageCount`·`rootTransforms`(미적용 scale/rotation, matrix 분해 포함)·`animationClips`(클립별 `max[0]-min[0]` 길이 계산), `DEFAULT_3D_VERIFIER_CONFIG`, `verifyModel3dContract()`(5대 역검증), `build3dEvidenceObject()`(`mode: "3d-glb"`), `build3dContractFixPrompt()`(코딩 에이전트·Godot 4 등 임포트 스크립트 기준, 금지 외부 툴명 0건).
  - `src/core-manifest.js` / `src/station-verifiers.js` / `src/workbench-ui.js`: `SCHEMA_VERSION = "1.2"`(`1.0`/`1.1` 하위 호환), `stations.assets.verifier3d` 저장·복원, `stripLargeBinaryFields()`에 `ArrayBuffer`/`TypedArray` 차단 추가, `recordEvidence()`에서 `mode`·`filename`·`measured` 보존, `sync3dVerifierState()`로 `PASS` 시 2단계 증거 게이트 자동 연결.
  - `src/app.js` / `src/processor-ui.js` / `src/diagnostics-ui.js` / `index.html` / `styles.css`: `.glb`/`.gltf` 투입 시 어느 탭에서든 3D 검수 모드 자동 전환, `#qa-3d-contract-panel`(삼각형 예산 프리셋 `15,000`/`5,000`, 키 범위 `1.4~2.0m`, 소켓 강제 토글, 필수 소켓/클립 입력, 5항목 카드, 증거 기록, 원클릭 보정문, `evidence` JSON 미리보기), 캐시 버스팅 `?v=1.2.0`.
- 검증 결과:
  - 단위 테스트 (`node tests/run-unit-tests.mjs`): **76 PASS / 0 FAIL / 0 SKIP** *(기존 72건 회귀 + v1.2 정상 `.glb` 5대 PASS/증거 게이트, 결함 `.glb` 전 항목 검출/보정문, 손상 바이너리 4종 안전 오류, `project.json` 저장·`ArrayBuffer` 스트리핑 4건)*
  - 브라우저 E2E (`python tests/test-browser-e2e.py`): **68 PASS / 0 FAIL / 0 SKIP** *(`E2E-41`~`E2E-44` 추가: 프롬프트 탭 `.glb` 자동 전환→5대 PASS→2단계 `VERIFIED` 잠금 해제, 결함 `.glb` 검출+보정문+금지 툴명 0건, 손상 Chunk 0 안전 오류, 모바일 `375×812` 가로 넘침 `0px`, 외부 HTTP 요청 0건, 콘솔/페이지 오류 0건)*
  - 시각 검수: `v12_valid_glb_pass_1280.png`, `v12_defect_glb_fail_1280.png`, `v12_defect_glb_fix_1280.png`, `v12_mobile_375.png` 직접 열람 점검 완료(배지·카드·원클릭 보정문·모바일 `0px` 넘침 정상).
  - 개인정보·로컬 경로 및 금지 외부 툴명 감사: **0건**.
- 미검증 항목 (`NOT_VERIFIED`):
  - 실제 게임 엔진(Godot 4 등) 임포트 스크립트에서 보정 지시문 실행 결과 및 대용량(>50MB) 실사 `.glb` 메모리 성능
  - Edge·Firefox·Safari, 실제 터치 모바일 기기, 원격 GitHub Pages 배포(`main` 병합·푸시 전)

## v1.1 문서 샤딩 · 증거 기반 게이트 · 행별 프레임 연속성 검사 검증 (2026-12-26)

- 작업 브랜치: `feat/v1.1-sharding-gates-continuity` (기준: `feat/v1.0-game-dev-workbench` `f5f112e`, **`main` 병합·푸시 전 로컬 커밋 상태**)
- 주요 구현:
  - **문서 샤딩 컴파일러**: `src/core-manifest.js` (`SCHEMA_VERSION = "1.1"`, `1.0` 하위 호환, `sharding: { mode }`, `evidence` per station), `src/core-intent.js` (`compileShardedPrompt()` — 제외 스테이션·실측 절감 `%`·`shard_<stage>_<id>.md`), `src/workbench-ui.js` (`샤딩 모드` / `전체 스펙 모드` 토글·스테이션 프롬프트 연동·절감 `%` 배지·복사/내보내기).
  - **증거 기반 `VERIFIED` 게이트 & Non-Goal 충돌 감지기**: `src/station-verifiers.js` (`scanNonGoalConflicts()`, `recordEvidence()`, `evaluateVerificationGate()` — AI 결과 JSON 및 스테이션 스펙 입력 양쪽 스캔, `evidence` 0건·충돌 시 `VERIFIED`/`LOCKED` 차단, 사유 입력 기반 `강제 예외 승인(Override)` 감사 기록).
  - **행별 프레임 연속성 · 발바닥 편차 · 루프 연결 검사**: `src/asset-quality.js` (`CONTINUITY_THRESHOLDS`: 키 `8%` / `footY 3%` / 중심 `12%` / 중복 끝프레임 `1%` / 루프 위치 급점프 `25%`, `analyzeSheetContinuity()`, `buildContinuityFixPrompt()`), `src/asset-processor.js` (이상 셀 전용 빨간 테두리·편차 라벨), `src/diagnostics-ui.js` & `index.html` (전체 폭 `#qa-continuity-box`, 핀포인트 보정 복사, 2단계 증거 기록).
  - **시각 보정**: `.wb-st-tab` 색상 전환 트랜지션 제거(즉각 전환), `#qa-continuity-box`를 `.qa-sheet-grid-narrow` 하단 전체 폭으로 배치, 루프 급점프 지표를 픽셀 XOR 차이에서 중심·발바닥 위치 이동 거리(`loopPosJumpPct`)로 보정.
- 검증 결과:
  - 단위 테스트 (`node tests/run-unit-tests.mjs`): **72 PASS / 0 FAIL / 0 SKIP** *(최종 문서 갱신 후 재실행 결과 기준 — 아래 실행 결과와 동일)*
  - 브라우저 E2E (`python tests/test-browser-e2e.py`): **64 PASS / 0 FAIL / 0 SKIP** *(외부 HTTP 요청 0건, 콘솔/페이지 오류 0건, 모바일 `375×812` 가로 넘침 `0px`, 금지 외부 툴명 0건)*
  - 실제 `2000×1125` `8열×5행` JPG 로컬 scratch 시각·수치 검증(저장소 미커밋):
    - `Row 1`: 키 `0.5%`, `footY 0px(0%)`, 중심 `0.4%`, `loop: ok(pos 0.4%)`
    - `Row 2`: 키 `1.4%`, `footY 3px(1.3%)`, 중심 `2.2%`, `loop: ok(pos 1.8%)`
    - `Row 3`: 키 `2.5%`, `footY 2px(0.9%)`, 중심 `5.0%`, `loop: ok(pos 0.6%)`
    - `Row 4`: 키 `4.0%`, `footY 0px(0%)`, 중심 `7.8%`, `loop: ok(pos 2.4%)`
    - `Row 5`: 키 `2.4%`, `footY 1px(0.4%)`, 중심 `2.0%`, `loop: ok(pos 2.0%)`
    - 판정 `PASS` (이상 `0칸`), 모바일 `375×812` 가로 넘침 `0px`.
  - 합성 `2×4` 결함 시트 시각 점검: `Row 1 Col 3`(`키 16.7%`), `Row 1 Col 4`(`중복루프`), `Row 2 Col 3`(`키 11.1%`)에만 빨간 오버레이와 편차 라벨 정확 표시.
  - 개인정보·로컬 경로 및 금지 외부 툴명 감사: **0건**.
- 미검증 항목 (`NOT_VERIFIED`):
  - Edge·Firefox·Safari 및 실제 터치 모바일 기기 동작
  - 원격 GitHub Pages 배포(`main` 병합·푸시 전)

## v1.0 전 주기 AI 게임 제작 워크벤치 검증 (2026-12-26)

- 작업 브랜치: `feat/v1.0-game-dev-workbench` (`f5f112e`, 기준: `main` `e636813`, **`main` 병합·푸시 전 로컬 커밋 상태**)
- 주요 구현:
  - 공통 커널 5개 평탄 클래식 스크립트 모듈 추가: `src/core-manifest.js`, `src/core-intent.js`, `src/core-persistence.js`, `src/station-verifiers.js`, `src/workbench-ui.js`.
  - 6단계 스테이션 바(`1 기획/설계` · `2 에셋 제작` · `3 시스템/로직` · `4 레벨/콘텐츠` · `5 QA/밸런스` · `6 빌드/출고`), 저장 상태 배지·`Ctrl+S`·`beforeunload`·15개 체크포인트 순환 보관·덮어쓰기 직전 자동 백업·`QuotaExceededError` 바이너리 제외 폴백 저장 구현.
- 검증 결과:
  - 단위 테스트 (`node tests/run-unit-tests.mjs`): **66 PASS / 0 FAIL / 0 SKIP**
  - 브라우저 E2E (`python tests/test-browser-e2e.py`): **60 PASS / 0 FAIL / 0 SKIP** *(초기 `E2E-27m5` `hydrateIfEnabled` 덮어쓰기 경합 수정 후 재통과)*

## v0.7 사람-AI 의도 정렬(Intent-Lock · Echo Gate) · 좌표계 계약 · 소켓 스냅 · 피치 보존 검증 (2026-12-26)

- 작업 브랜치: `feat/v0.7-intent-lock-verifier` (기준: `feat/v0.6.3-human-visual-annotations` `4e13f23` — v0.6.2 `9eb9360` + v0.6.3 `4e13f23` 포함)
- 주요 구현:
  - `src/asset-quality.js`: `buildAiMetricsRequestPrompt()` (동적 `[의도 잠금 헤더 · Intent-Lock]` + `[실행 전 복창 게이트 · Echo-Before-Execute]`), `coordSpace: "cell" | "sheet"` 및 `referenceCell: [col, row]` 파싱·변환, `computeCellMeasuredTruth()`, `findNearestForegroundPixel()`(최근접 불투명/전경 실픽셀 스냅), `compareAiMetricsWithAsset()` 확장(셀 기준 대조·미기재 경고·허공 소켓 스냅·행 수 대조), `buildSampleAiMetricsJson()`(시트 `cell [0,0]` 실측 기반 생성), `buildDiscrepancyFixPrompt()`(`[의도 잠금 헤더]` + `[추천 소켓 실픽셀 스냅 좌표]` + 3줄 복창 지시).
  - `src/asset-handoff.js` / `src/model3d-inspector.js`: 4개 에셋화 모드 및 3D 수치 요청·수정 지시문에 `[의도 잠금 헤더 · Intent-Lock]` + `[실행 전 복창 게이트 · Echo-Before-Execute]` 통합(`고정 외형` 모드에서 `Base Body`/`anchors.json` 미포함 원칙 및 금지 외부 툴명 0건 유지).
  - `src/asset-processor.js`: `resolvedCell` 시안 박스, `socketSnaps` 초록 점선 화살표·스냅 마커, 셀 범위 한정 발바닥·중심 기준선 렌더링 추가.
  - `src/processor-ui.js` / `src/diagnostics-ui.js` / `index.html` / `styles.css`: 다중 프레임 시트 로드 시 `원본 비율 유지 · 트림 OFF(누끼 전용)` 자동 전환 및 `is-safe` 상태 안내, `#qa-grid-mismatch-banner` + 1클릭 `[C×R 자동 맞춤]`, `[검수 오버레이 PNG 저장]`(`overlay_<파일명>.png`), 캐시 버스팅 `?v=0.7.0`.
- 검증 결과:
  - 단위 테스트 (`node tests/run-unit-tests.mjs`): **62 PASS / 0 FAIL / 0 SKIP** *(기존 59건 회귀 + v0.7 Intent-Lock/Echo 게이트·`coordSpace` cell/sheet/미기재·최근접 실픽셀 스냅 3건)*
  - 브라우저 E2E (`CPT_SCREENSHOT_DIR=... python tests/test-browser-e2e.py`): **61 PASS / 0 FAIL / 0 SKIP** *(시트 피치 자동 보존·수동 트림 경고/복구·`8×5` 불일치 배너 1클릭 동기화·동적 Intent-Lock 요청·`coordSpace: "cell"` 11건 일치·허공 소켓 스냅 및 `460×460` 오버레이 PNG 내보내기·금지 외부 툴명 0건·외부 HTTP 요청 0건·콘솔/페이지 오류 0건·모바일 `375×812` 전 뷰 가로 넘침 `0px`)*
  - 실제 사용자 `2000×1125` `8열×5행` JPG 로컬 scratch 시각·성능 검증(저장소 미커밋):
    - `에셋 가공`: 자동 `원본 비율 · 트림 OFF(누끼 전용)` 전환(`712.4ms`), 투명 `2000×1125` PNG(`cornerAlpha: 0`) 보존.
    - `에셋 진단` 전송(`220.1ms`): `8×5` 자동 감지.
    - **Before**(`6칸` 오설정 + `coordSpace` 미기재 + 원본 `1344×756` 셀 수치): 배너 표시 + 불일치 6건 + 추천 스냅 3건(`217.4ms`).
    - **After**(`8×5` 1클릭 맞춤 + `coordSpace: "cell", referenceCell: [0,0]`): 배너 해제 + **10/10 일치, 불일치 0건, 미세 차이 0건**(`214.5ms`), 모바일 `375×812` 가로 넘침 `0px`.
  - 시각 점검: `real5x8_before_desktop.png`, `real5x8_after_desktop.png`, `real5x8_after_mobile.png` 직접 열람 점검 완료(발바닥 기준선 및 `AI 영역` 태그 셀 범위 정렬 보정 후 재확인 완료).
- 미검증 항목 (`NOT_VERIFIED`):
  - 실제 외부 AI가 `[의도 잠금 헤더]` + `[실행 전 복창 게이트]`를 받아 응답할 때의 복창 준수율 및 보정 정확도
  - Edge·Firefox·Safari, 실제 터치 모바일 기기 및 원격 GitHub Pages 실브라우저 렌더링

## v0.6.3 2D 캔버스 직접 표기(관절 14개 · 부위 점 · 부위 박스) 검증 (2026-12-26)

- 작업 브랜치: `feat/v0.6.3-human-visual-annotations` (기준: `fix/v0.6.2-multirow-sheet-preview` `9eb9360`, **`main` 병합·푸시 전 로컬 커밋 상태**)
- 주요 구현:
  - `src/asset-quality.js`: `HUMAN_PART_PRESETS`(8종), `HUMAN_JOINT_PRESETS`(14종 — 금지 외부 툴명 **0건**), `HUMAN_JOINT_LINKS`(13개 연결), `mapStagePointToAsset()`, `mapStageBoxToAsset()`, `buildStandardJointTemplate()` 신설 및 `buildDiscrepancyFixPrompt()` 확장(AI 수치 없는 단독 전달 모드 + AI 대조 결합 모드 + `[사람 표기 좌표 JSON]` + 경로 마스킹).
  - `src/asset-processor.js`: 4색 비파괴 오버레이 렌더링 확장(초록=실측, 주황/빨강=AI, **보라=사람 관절+연결선**, **파랑=사람 부위 점/박스** + 드래그 박스 실시간 미리보기).
  - `index.html` / `styles.css` / `src/diagnostics-ui.js`: `#qa-human-box`를 `#qa-compare-result` 밖으로 분리해 AI JSON 없이도 상시 사용 가능하게 개편, 4단 도구(`보기`/`관절 찍기`/`부위 점`/`부위 박스`), **`[표준 관절 14개 자동 배치]`**, 기존 관절·점 드래그 이동(동일 도구 `kind` 우선 히트테스트로 교차 오동작 방지), 개별 삭제·전체 지우기, **`[표기 이미지 PNG 저장]`**(`annotated_<파일명>.png`), 동적 복사 버튼 라벨(`표기 전달 지시문 복사` / `AI 불일치 수정 지시문 복사`), 캐시 버스팅 `?v=0.6.3`.
  - 정직한 측정 경계: 2D 클릭으로 가짜 3D 깊이(`z`)를 추정하지 않도록 직접 표기 패널은 2D 에셋 전용으로 제한.
- 검증 결과:
  - 단위 테스트 (`node --test tests/run-unit-tests.mjs`): **59 PASS / 0 FAIL / 0 SKIP** *(기존 56건 회귀 + v0.6.3 좌표 매핑/클램프·14관절 템플릿·단독/결합 지시문/경로 마스킹 3건)*
  - 브라우저 E2E (`python tests/test-browser-e2e.py`): **59 PASS / 0 FAIL / 0 SKIP** *(AI JSON 입력 전 `#qa-human-box` 표시, 14관절 자동 배치·드래그, 부위 점 `머리(head)` 핀, 커스텀 `왼팔 커터` 박스 드래그, `460×460` 표기 PNG Blob 내보내기, 개별 삭제/전체 지우기, 금지 외부 툴명 0건, 외부 요청 0건, 콘솔/페이지 오류 0건, 모바일 `375×812` 가로 넘침 `0px`)*
  - 시각 점검: `v063_annot_desktop_1280.png`, `v063_annot_mobile_375.png` 직접 열람 점검 완료(모바일 `.qa-annot-list`/`.qa-annot-item` `min-width: 0`·`grid-template-columns: minmax(0, 1fr)` 보정 및 `부위 점` 도구 `kind` 필터 수정 후 재확인 완료).
  - 개인정보·로컬 경로 감사 및 금지 외부 툴명 리터럴 감사(19개 파일): **0건**.
- 미검증 항목 (`NOT_VERIFIED`):
  - 실제 터치 모바일 기기에서의 핀치·드래그 조작감
  - 실제 외부 AI가 `[사람 표기 좌표 JSON]` + `annotated_*.png`를 받아 소켓·관절을 보정한 결과 정확도
  - Edge·Firefox·Safari 및 원격 배포 상태(`main` 병합·푸시 전)

## v0.6.2 다중 행(`5×8` 등) · 불투명 단색 배경 스프라이트 시트 점검 보강 검증 (2026-12-26)

- 작업 브랜치: `fix/v0.6.2-multirow-sheet-preview` (기준: `main` `b30ebe4`, **`main` 병합·푸시 전 로컬 커밋 상태**)
- 해결한 원인 (실제 `2000×1125` `8열×5행` 불투명 회색 JPG 시트 기준):
  1. `suggestSheetGrid(w, h)`가 `w/h >= 1.8` 및 `rows=1`만 가정해 16:9(`1.778`) `5×8` 시트를 놓치던 문제 → 픽셀 투영 기반 `detectSpriteSheetGrid(rgba, w, h)` 신설(`2~16열 × 1~12행`).
  2. 세로 줄 선택기가 `1~4`행까지만 있던 문제 → `5`·`6` 버튼 및 가로/세로 직접 입력 숫자 필드(`2~16`, `1~12`) 추가.
  3. `analyzeSpriteSheet()`가 `alpha >= 16`만 검사해 불투명 JPG를 통째 단색 박스로 오판하던 문제 → 4모서리 불투명 단색 배경 감지 시 배경색 거리(`> 26`) 마스크로 실측하고 `usedColorMask: true` 및 누끼 권장 안내 추가.
  4. `에셋 진단` 왼쪽 캔버스에 `cols × rows` 절단선 격자·활성 행(초록)·현재 프레임(주황) 하이라이트와 미리보기 전용 `단색 배경 임시 제거` 토글 추가.
  5. `에셋 가공`에서 시트 감지 시 정사각형 `1024×1024`/자동 여백 자르기로 격자가 어긋나지 않도록 **`[원본 격자 유지 + 배경만 투명화]`** 1클릭 가드 배너 추가(`?v=0.6.2`).
- 검증 결과:
  - 단위 테스트 (`node --test tests/run-unit-tests.mjs`): **56 PASS / 0 FAIL / 0 SKIP** *(기존 54건 회귀 + v0.6.2 불투명 `5×8` 시트 감지·측정·단일 캐릭터 오탐 방지 2건)*
  - 브라우저 E2E (`python tests/test-browser-e2e.py`): **57 PASS / 0 FAIL / 0 SKIP** *(합성 불투명 `5×8` 시트 가공 가드·`400×250` 투명 PNG 보존·진단 `8×5` 자동 감지/전환/배경 임시 제거/3항목 적합·금지 외부 툴명 0건·외부 HTTP 요청 0건·콘솔/페이지 오류 0건·모바일 `375×812` 가로 넘침 `0px`)*
  - 실제 사용자 `2000×1125` `8열×5행` JPG 로컬 scratch 시각 점검(`v062_real_proc_1280.png`, `v062_real_diag_row1_1280.png`, `v062_real_diag_row3_1280.png`, `v062_real_diag_mobile_375.png` — 저장소 미커밋):
    - `에셋 가공`: `8열 × 5행` 감지 가드 배너 정상 표시.
    - `에셋 진단`: `8×5` 자동 감지 및 절단선 정렬 일치, 1행(`8/8`, 편차 `0%`, 흔들림 `0px`) / 3행 달리기(`8/8`, 편차 `3%`, 흔들림 `2px`) 정확 측정, 루프 플레이어 회색 배경 제거 정상, 모바일 가로 넘침 `0px`.
  - 개인정보·로컬 경로 감사 및 금지 외부 툴명 리터럴 감사(19개 파일): **0건**.
- 미검증 항목 (`NOT_VERIFIED`):
  - 그라데이션·잡음이 심한 비단색 배경 시트 및 여백이 거의 없어 인접 프레임이 맞닿은 시트의 투영 분할 정확도
  - Edge·Firefox·Safari, 실제 모바일 기기 및 원격 배포 상태(`main` 병합·푸시 전)

## 캐릭터 역할별(고정 외형 vs 장비·복장 교체형) 자동 분기 및 가드레일 검증 (2026-12-26)

- 작업 브랜치: `feat/v0.5-customizable-character-guard` (기준: `feat/v0.6-diagnostics-tab-2d-3d` `6aa78d5`, **`main` 병합·푸시 전 로컬 커밋 상태**)
- 주요 변경:
  - `src/state.js` / `src/storage.js` / `src/app.js`: `characterRole`(`"fixed"` 기본값 / `"customizable"`) 상태 추가, `setCharacterRole()` 노출, `localStorage` 임시 저장(`ON` 시 일반 저장·`QuotaExceededError` 폴백 모두 복원, `새 캐릭터`·토글 `OFF` 시 초기화/삭제).
  - `src/rules.js`: 순수 감지 함수 `detectCustomizableCharacter()` 추가(`신체 슬롯 수` 입력 또는 `주인공`, `플레이어블`, `장비 교체`, `복장 변경`, `복장 교체`, `커스터마이징`, `교체형`, `갈아입`, `착탈식` 키워드 감지 시 `customizableSignal` 및 권장 제안 반환).
  - `src/asset-handoff.js`: `CHARACTER_ROLES` 추가 및 4개 모드 분기:
    - `고정 외형 (적군·NPC)`: 기존 v0.4 간결 양산 지시문 유지(`guardBanner: null`, `Base Body`·`anchors.json` 미포함).
    - `장비·복장 교체형 (플레이어블)` + **2D 동작/다방향 시트**: 조합 폭발 경고 배너(`warn`) + 1단계 `기본 몸체(Base Body)` 및 부착 지점 가림 방지 + 2단계 `anchors.json`(`x, y`, `rot`, `zOrder`) 오버레이 및 종이인형 UI 분리/3D 소켓 전환 대안 안내.
    - `장비·복장 교체형 (플레이어블)` + **3D 캐릭터 에셋화**: 긍정 추천 배너(`ok`) + `기본 몸체(Base Body) A-포즈` + 슬롯별 본/소켓 포인트 + 런타임 `attach`/`detach` + **장비 교체 전후 스크린샷 검수**.
    - `장비·복장 교체형 (플레이어블)` + **장비·파츠(2D/3D)**: 2D `결합 원점(손잡이·등판 마운트·이마 기준점)` 명시, 3D `소켓 원점 (0, 0, 0) 기준 정렬`.
  - `index.html` / `styles.css` / `src/processor-ui.js`: `게임 에셋화 지시문` 패널 상단에 2버튼 세그먼트 토글, 자동 감지 배지, 1클릭 전환 추천 힌트, 경고/추천 배너 추가(`word-break: keep-all`), 캐시 버스팅 `?v=0.6.1` 갱신.
- 검증 결과:
  - 단위 테스트 (`node --test tests/run-unit-tests.mjs`): **54 PASS / 0 FAIL / 0 SKIP** *(기존 49건 회귀 + 캐릭터 역할 감지·2D/3D/장비 분기·`localStorage` 저장/폴백 5건 + 양쪽 역할 전 조합 금지 외부 툴명 0건 감사)*
  - 브라우저 E2E (`python tests/test-browser-e2e.py`): **56 PASS / 0 FAIL / 0 SKIP** *(기본 고정 외형, 자동 감지 배지·힌트·1클릭 전환, 2D 경고 배너/`Base Body`/`anchors.json`, 3D 긍정 배너/`attach`/`detach`, 장비 원점 정렬, `localStorage` 새로고침 복원/초기화/OFF 삭제, 3개 탭 DOM 및 생성 지시문 금지 외부 툴명 0건, 외부 HTTP 요청 0건, 콘솔/페이지 오류 0건, 모바일 `375×812` 가로 넘침 `0px`)*
  - 시각 점검: `v05g_fixed_desktop_1280.png`, `v05g_custom_2d_desktop_1280.png`, `v05g_custom_3d_desktop_1280.png`, `v05g_custom_mobile_375.png` 직접 열람 점검 완료 — 토글·배너·한글 줄바꿈(`keep-all`)·레이아웃 이상 없음.
  - 개인정보·로컬 경로 감사 및 금지 외부 툴명 리터럴 감사(19개 파일): **0건**.
- 미검증 항목 (`NOT_VERIFIED`):
  - 실제 생성형 AI로 뽑은 기본 몸체 시트와 별도 장비 PNG의 `anchors.json` 실게임 오버레이 정합성
  - 실제 3D 엔진 런타임 `attach`/`detach` 장비 교체 결과 및 최대 프레임 멈춤(ms)
  - Edge·Firefox·Safari, 실제 모바일 기기 및 원격 배포 상태(`main` 병합·푸시 전)

## v0.6 전용 `에셋 진단` 탭 (2D 스프라이트 · 3D `.glb`/`.gltf` 공용 점검) 검증 (2026-12-26)

- 작업 브랜치: `feat/v0.6-diagnostics-tab-2d-3d` (기준: `main` `e019776`, **`main` 병합·푸시 전 로컬 커밋 상태**)
- 신규 파일: `src/model3d-inspector.js`, `src/diagnostics-ui.js`
- 주요 구현:
  - 상단 탭을 **3개 탭(`프롬프트 만들기` | `에셋 가공` | `에셋 진단`)**으로 개편하고, 기존 `에셋 가공` 하단의 `#proc-quality-panel`을 제거해 전용 `에셋 진단` 탭으로 분리.
  - `에셋 가공`에서 **`[에셋 진단으로 보내기]`** 1클릭 전송 연동 + `에셋 진단` 내 직접 업로드(2D `PNG·JPEG·WebP`, 3D `.glb·.gltf`), 드래그 앤 드롭, 전역 이미지 붙여넣기 라우팅.
  - `window.CPT.tabs` (`switchTab`, `getActiveTab`)로 탭 상태 단일 소유권 정리 및 `src/processor-ui.js` 중복 리스너/진단 코드 제거.
  - **2D 진단**: 기존 v0.5 5개 픽셀 진단(`투명 격자`는 `미확인` 정직 표기, 어두운 배경 `13.05:1`), AI-실측 오버레이 및 불일치 수정 지시문, 2D 시트 자동 감지·루프 재생을 모두 `에셋 진단` 탭으로 이관.
  - **3D 모델 진단(`src/model3d-inspector.js`)**: 순수 glTF 2.0 / `.glb` 바이너리 파서, 노드 계층 TRS/행렬 월드 변환, Canvas 2D 직교 와이어프레임 턴테이블(`정면`·`측면`·`후면`·`입체` + 마우스 드래그 회전), 6개 구조·예산 진단(`형식 · 메시 구조`, `폴리곤 · 삼각형 예산`, `발바닥 원점(Y=0) 접지`, `스케일 · 높이 비율`, `관절 · 애니메이션 구성`, `파일 용량 · 텍스처`), 애니메이션·관절 태그 표시, 외부 `.bin` 누락 `.gltf` 정직 표기(단일 `.glb` 권장), 3D AI 수치 파싱·대조·3D 소켓 바운딩 박스 적중/허공 감지·수정 지시문 생성.
  - 시각 검수 중 발견·수정한 UX 개선 2건:
    1. 멀리 떨어진 AI 3D 소켓 좌표(`[5, 5, 5]`) 때문에 카메라가 과도하게 축소되던 문제 → 모델 중심 프레이밍을 유지하고 영역 밖 소켓은 캔버스 테두리에 점선 방향선 + `(영역 밖)` 마커로 표시, `Y=0 원점` 배지 하단 여백 이동.
    2. 대조표 항목 라벨의 리터럴 백틱(`소켓 \`rarm\`` / `3D 소켓 \`rarm\``) 제거.
  - `index.html` 캐시 버스팅 쿼리 `?v=0.6.0` 갱신.
- 검증 결과:
  - 단위 테스트 (`node --test tests/run-unit-tests.mjs`): **49 PASS / 0 FAIL / 0 SKIP** *(기존 44건 회귀 + v0.6 3D `.glb`/`.gltf`/손상 바이너리/AI 대조 5건 + 금지 외부 툴명 전수 감사 통과)*
  - 브라우저 E2E (`python tests/test-browser-e2e.py`): **51 PASS / 0 FAIL / 0 SKIP** *(3개 탭 구조, 2D/시트/3D `.glb` 진단, 카메라 프리셋, AI 3D 불일치·허공 소켓 감지, 3개 탭 DOM 및 생성 지시문 금지 외부 툴명 0건, 외부 요청 0건, 콘솔/페이지 오류 0건, 모바일 `375×812` 가로 넘침 `0px`)*
  - 시각 점검: `v06_diag_2d_desktop_1280.png`, `v06_diag_3d_desktop_1280.png`, `v06_diag_3d_mobile_375.png` 직접 열람 점검 완료(3D 프레이밍·`rarm (영역 밖)` 마커·백틱 제거 수정 후 재확인 완료).
  - 개인정보·로컬 경로 감사 및 금지 외부 툴명 리터럴 감사(19개 파일): **0건**.
- 미검증 항목 (`NOT_VERIFIED`):
  - 실제 제작된 대용량/복잡한 스키닝 `.glb`/`.gltf` 모델 및 텍스처가 포함된 외부 `.gltf` 세트 검증
  - 실제 외부 AI가 반환한 3D JSON 수치 답변 커버리지 및 실제 게임 엔진 배치 결과
  - Edge·Firefox·Safari, 실제 모바일 기기 및 원격 배포 상태(`main` 병합·푸시 전)

## v0.5 에셋 적합성 진단 · AI 수치 대조 · 2D 시트 루프 재생 검증 (2026-12-26)

- 작업 브랜치: `feat/v0.5-asset-quality-gate` (기준: `main` `b216057`, **`main` 병합·푸시 전 로컬 커밋 상태**)
- 신규 파일: `src/asset-quality.js`
- 주요 구현:
  - `에셋 가공` 탭 내 **에셋 적합성 진단 · AI 수치 대조** 패널 추가(3개 내부 탭: `1차 픽셀 진단` / `AI 수치 대조 · 인간 검수` / `2D 시트 루프 재생`)
  - 5개 정적 픽셀 진단(`투명 배경 분리`, `가장자리 잘림`, `외곽 반투명 헤일로`, `내부 투명 구멍`, `인게임 배경 명도 대비` — 투명 격자는 `미확인` 정직 표기, 어두운 외곽선 주의 안내 포함)
  - AI 수치 붙여넣기(JSON·코드블록·자유 문장 파서) → 미리보기 캔버스 **실측(초록) vs AI(주황/빨강)** 오버레이 → 항목별 대조표(`IoU`, 피벗/발바닥 오차, 소켓 **실루엣 적중/허공 감지**) → 사람 육안 판정/메모 → **`[AI 불일치 수정 지시문 복사]`**
  - 2D 스프라이트 시트 자동 감지(`w/h >= 1.8`), `bgRemovedCanvas` 기준 정확한 칸 슬라이스·루프 재생(`6~12 FPS`, 수동 스텝, 기준선, 어니언 스킨), `칸 채움`/`키 일관성`/`발바닥 흔들림·칸 침범` 측정
  - 검수 중 발견·수정한 버그 2건:
    1. 이미 투명 배경인 시트가 오른쪽 테두리에 닿을 때 `sampleCornerBackgroundColor`가 우측 캐릭터 색을 배경으로 오인해 전 프레임을 지우던 버그(`transparentCount >= 2` 시 자동 누끼 건너뛰기로 해결).
    2. `ivory_char.png`처럼 어두운 외곽선으로 둘러싸인 밝은 캐릭터의 `bg_contrast`가 1px 외곽선 기준 `1.01:1`로 나오던 문제(전체 실루엣 평균 대비 `13.05:1` 산출 + 외곽선 대비 `< 1.5`일 때 주의 문구 병기로 해결).
  - `index.html` 캐시 버스팅 쿼리 `?v=0.5.0` 갱신.
- 검증 결과:
  - 단위 테스트 (`node --test tests/run-unit-tests.mjs`): **44 PASS / 0 FAIL / 0 SKIP**
  - 브라우저 E2E (`python tests/test-browser-e2e.py`): **49 PASS / 0 FAIL / 0 SKIP** *(외부 요청 0건, 콘솔/페이지 오류 0건, 모바일 `375×812` 가로 넘침 `0px`)*
  - 시각 점검: `v05_overlay_preview_1280.png`, `v05_compare_desktop_1280.png`, `v05_compare_mobile_375.png`, `v05_sheet_desktop_1280.png` 직접 열람 점검 완료(모바일 대조표 `min-width: 480px`·`word-break: keep-all;` 보정 반영).
  - 개인정보·로컬 경로 감사 및 금지 외부 툴명 리터럴 감사: **0건**.
- 미검증 항목 (`NOT_VERIFIED`):
  - 실제 외부 AI가 생성한 JSON 답변을 반복 투입했을 때의 파싱 커버리지 및 실제 게임 엔진 적용 결과
  - OS 네이티브 파일 다운로드 대화상자, Chrome 외 브라우저(Edge·Firefox·Safari), 실제 모바일 기기 및 원격 배포 상태(`main` 병합·푸시 전)

## v0.4 2D · 3D 공용 단독 AI 게임 에셋화 도구 검증 (2026-12-26)

- 작업 브랜치: `feat/v0.4-universal-2d-3d-handoff` (기준: `main` `33256de`)
- 대상: 독립 정적 웹 저장소 루트 (`./`, 외부 라이브러리·빌드 도구·백엔드 없음, 오프라인 `file://` 실행 유지)
- 주요 변경:
  - 앱 제목 및 범위를 **`게임 캐릭터 프롬프트 도구`**(2D · 3D 공용)로 확장 (`index.html`, `README.md`, `VERIFICATION.md`).
  - 기존 `1024×1024` 프리셋 라벨·파일명을 범용 이름 **`고해상도 정사각형 기준본 (1024×1024)`** / **`asset_square_1024.png`**(`square_1024`)로 변경 (`src/asset-processor.js`, `src/processor-ui.js`, `index.html`).
  - `src/assembler.js`, `src/parser.js`, `src/asset-handoff.js` 등 전체 코드·UI·문서에서 외부 특정 툴 이름을 완전히 제거 (**0건**).
  - `src/asset-handoff.js` 및 `src/processor-ui.js`를 **4가지 단독 AI 에셋화 모드**로 개편:
    1. `2D 동작 스프라이트 시트 → 엔진 연동` (`Three.js 2.5D 빌보드/스프라이트` / `Godot 4` / `Phaser` / `HTML5 Canvas`, 동작 복수 선택, `4`/`6`/`8프레임`)
    2. `2D 다방향 시트 → 이동 방향 연동` (`좌·우 2방향` / `정면·측면·후면 3방향` / `상·하·좌·우 4방향`, 4개 엔진)
    3. `3D 캐릭터 에셋화 → 엔진 연동` (`코딩 에이전트 단독 3D 조립 (로우폴리·복셀 코드 메시)` / `범용 3D 모델(.glb) 연동 준비`, `Three.js` / `Godot 4` / `Unity`, `픽셀화 3D` / `카툰·셀셰이딩` / `기본 PBR`, 모션 복수 선택)
    4. `장비·파츠(2D / 3D 공용) → 슬롯 장착 연동` (`2D 레이어 오버레이 (.png)` / `3D 소켓·본 부착 (코드 메시 / .glb)`, 6슬롯, `Three.js` / `Godot 4` / `Unity` / `Phaser`, `머리(head)` 선택 시 **1·2단계 모두 Face-First 규칙 자동 포함**)
  - `[지시문 복사]` 원클릭 복사 + 클립보드 차단 시 `Ctrl+C` 폴백 안내.
  - `index.html` 캐시 버스팅 쿼리 `?v=0.4.1` 갱신.

### 검증 환경

- OS: Windows (PowerShell 5.1)
- Node.js: `v26.15.1` (`node:test`)
- Python: `3.10.10` (`playwright.sync_api`)
- 브라우저: Google Chrome (headless, `file://` 오프라인 실행)

### 실행 명령 및 결과 (최종 재검증 기준)

1. 단위/규칙 및 전수 감사 테스트:
   - 명령: `node --test tests/run-unit-tests.mjs`
   - 결과: **38 PASS / 0 FAIL / 0 SKIP**
   - 범위: v0.1~v0.3.1 전수 회귀(33건) + v0.4 4개 모드 조립(4건) + `index.html`/`styles.css`/`src/*.js`/`README.md`/`VERIFICATION.md` 및 전 조합 지시문 대상 금지 외부 툴명 **0건** 리터럴 전수 감사(1건).
2. 브라우저 E2E 및 시각 점검:
   - 명령: `python tests/test-browser-e2e.py`
   - 결과: **45 PASS / 0 FAIL / 0 SKIP**
   - 범위: 앱 제목 변경(`게임 캐릭터 프롬프트 도구`), `asset_square_1024.png` IHDR `1024×1024` 투명 PNG 내보내기, 4가지 에셋화 모드 전환·옵션 실시간 반영, `head` Face-First 1·2단계 자동 포함, `[지시문 복사]` 성공/차단 폴백, 양쪽 탭 DOM 및 모든 생성 지시문 금지 외부 툴명 **0건**, 외부 HTTP/HTTPS 요청 **0건**, 콘솔/페이지 오류 **0건**, 모바일(`375×812`) 가로 넘침 **`0px`**.
   - 시각 점검: 데스크톱(`1280×900`)·모바일(`375×812`) 3D 모드(가장 긴 버튼 라벨 기준) 스크린샷 직접 열람 완료 — 겹침·잘림·과밀 없음.
3. 개인정보·로컬 경로 및 금지 외부 툴명 감사:
   - 개인정보·로컬 경로 패턴: **0건**
   - 금지 외부 툴명 리터럴 검색(`index.html`, `styles.css`, `src/*.js`, `README.md`, `VERIFICATION.md`): **0건**

## 이전 버전 검증 요약

- **v0.3.1 (스프라이트 흐림·캐시 버스팅 수정)**: `computeDownscaleSteps`/`drawDownscaledProgressive` 단계적 축소, 확대 미리보기 Nearest-Neighbor 자동 적용, `512×512` 프리셋 추가, 캐시 버스팅 쿼리 도입.
- **v0.3 (`에셋 가공` 탭)**: 4면 테두리 출발 BFS Flood-Fill 단색 배경 제거(내부 유사색 보호), 자동 Trim, `1024×1024` 중앙 / 2D 스프라이트 발바닥 중앙 정렬, 인게임 배경 시인성 테스트(미리보기 전용), 실시간 픽셀화 미리보기 및 선택 저장.
- **v0.2.1 (UI/UX 정돈)**: 상단 1→2→3 진행 표시줄, 왼쪽 패널 단계 통합 + `[자동 판단]` + 하단 대형 `[제작 지시문 만들기]` CTA, 오른쪽 `sticky` 지시문 패널.
- **v0.2 (3D 기준 프리셋·단독 장비·선택 저장)**: `3D용 정면 A-포즈`, `멀티뷰 옆·뒷모습`(미첨부 경고), `단독 장비 파츠`(3D/2D 구분), 선택형 `localStorage` 임시 저장 토글(기본 `OFF`, 용량 초과 폴백, 초기화 삭제).
- **v0.1 (기본 지시문 생성기)**: T01~T18 규칙·해시 캐시·알파 통계·경로 마스킹·조건부 재작성·게임 진단 가설 비노출·한글+공백 경로 `file://` 실행 검증.

## 미검증 항목 (솔직한 경계)

- **외부 대화형 AI 생성 품질**: `2D 동작 시트`, `2D 다방향 시트`, `3D 측면·후면 기준본`, `단독 장비 파츠` 지시문으로 실제 이미지 생성 AI를 실행했을 때의 품질·비율·격자 정확도는 **미검증**입니다.
- **코딩 에이전트 2D/3D 실게임 연동**: 생성 지시문을 실제 `Three.js`·`Godot 4`·`Unity`·`Phaser`·`HTML5 Canvas` 프로젝트에 투입했을 때의 코드 메시 외형 품질, `.glb` 호환, 최대 프레임 멈춤(ms), 착용 전후 인게임 결과는 **미검증**입니다.
- **OS 네이티브 다운로드 대화상자**: 자동화는 Blob/PNG 바이너리·파일명·IHDR·알파 값으로 검증했습니다.
- **브라우저 다양성 및 원격 실브라우저**: headless Chrome `file://` 기준으로 확인했으며, Edge·Firefox·Safari·실제 모바일 기기·스크린 리더 및 원격 GitHub Pages 실브라우저 렌더링은 **미검증**입니다.
