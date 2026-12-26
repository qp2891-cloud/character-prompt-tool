# 검증 기록 — 게임 캐릭터 프롬프트 도구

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
