import json
import os
import shutil
import struct
import sys
import tempfile
import urllib.parse
import zipfile
import zlib
from pathlib import Path

from playwright.sync_api import sync_playwright

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ZIP_PATH = PROJECT_ROOT.parent / "CharacterPromptTool-v0.1.zip"
SCRATCH_CAPTURE_ENV = os.environ.get("CPT_CAPTURE_JSON", "").strip()
SCRATCH_CAPTURE = Path(SCRATCH_CAPTURE_ENV) if SCRATCH_CAPTURE_ENV else None
SCREENSHOT_DIR_ENV = os.environ.get("CPT_SCREENSHOT_DIR", "").strip()
SCREENSHOT_DIR = Path(SCREENSHOT_DIR_ENV) if SCREENSHOT_DIR_ENV else None


def make_png_bytes(width: int, height: int, pixel_fn) -> bytes:
    """Create a valid RGBA PNG (color type 6) using stdlib only."""
    raw = bytearray()
    for y in range(height):
        raw.append(0)  # filter type 0 (None)
        for x in range(width):
            r, g, b, a = pixel_fn(x, y)
            raw.extend((r, g, b, a))

    def chunk(ctype: bytes, data: bytes) -> bytes:
        c = ctype + data
        crc = zlib.crc32(c) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + c + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=6)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def make_glb_bytes() -> bytes:
    """Create a valid grounded 1.8m glTF 2.0 binary (.glb) with joints & Idle/Walk animations."""
    hw, hd, y0, y1 = 0.3, 0.2, 0.0, 1.8
    positions = struct.pack(
        "<24f",
        -hw, y0, -hd,  hw, y0, -hd,  hw, y1, -hd, -hw, y1, -hd,
        -hw, y0,  hd,  hw, y0,  hd,  hw, y1,  hd, -hw, y1,  hd,
    )
    indices = struct.pack(
        "<36H",
        0, 2, 1, 0, 3, 2,
        4, 5, 6, 4, 6, 7,
        0, 1, 5, 0, 5, 4,
        2, 3, 7, 2, 7, 6,
        0, 4, 7, 0, 7, 3,
        1, 2, 6, 1, 6, 5,
    )
    times = struct.pack("<2f", 0.0, 1.2)
    raw_bin = positions + indices + times
    bin_pad = (4 - (len(raw_bin) % 4)) % 4
    bin_chunk = raw_bin + (b"\x00" * bin_pad)

    gltf = {
        "asset": {"version": "2.0"},
        "buffers": [{"byteLength": len(raw_bin)}],
        "bufferViews": [
            {"buffer": 0, "byteOffset": 0, "byteLength": len(positions), "target": 34962},
            {"buffer": 0, "byteOffset": len(positions), "byteLength": len(indices), "target": 34963},
            {"buffer": 0, "byteOffset": len(positions) + len(indices), "byteLength": len(times)},
        ],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": 8, "type": "VEC3", "min": [-hw, y0, -hd], "max": [hw, y1, hd]},
            {"bufferView": 1, "componentType": 5123, "count": 36, "type": "SCALAR"},
            {"bufferView": 2, "componentType": 5126, "count": 2, "type": "SCALAR", "min": [0.0], "max": [1.2]},
        ],
        "materials": [{"name": "Mat0"}],
        "meshes": [{"name": "HeroBody", "primitives": [{"attributes": {"POSITION": 0}, "indices": 1, "material": 0}]}],
        "nodes": [
            {"name": "HeroNode", "mesh": 0},
            {"name": "Root"},
            {"name": "Head"},
            {"name": "RightHand"},
        ],
        "skins": [{"name": "Rig", "joints": [1, 2, 3]}],
        "animations": [
            {"name": "Idle", "samplers": [{"input": 2, "output": 0, "interpolation": "LINEAR"}], "channels": [{"sampler": 0, "target": {"node": 0, "path": "translation"}}]},
            {"name": "Walk", "samplers": [{"input": 2, "output": 0, "interpolation": "LINEAR"}], "channels": [{"sampler": 0, "target": {"node": 0, "path": "translation"}}]},
        ],
        "scenes": [{"nodes": [0]}],
        "scene": 0,
    }
    raw_json = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_pad = (4 - (len(raw_json) % 4)) % 4
    json_chunk = raw_json + (b" " * json_pad)

    total_len = 12 + 8 + len(json_chunk) + 8 + len(bin_chunk)
    header = struct.pack("<III", 0x46546C67, 2, total_len)
    c0 = struct.pack("<II", len(json_chunk), 0x4E4F534A) + json_chunk
    c1 = struct.pack("<II", len(bin_chunk), 0x004E4942) + bin_chunk
    return header + c0 + c1


def file_url(path: Path) -> str:
    posix = path.resolve().as_posix()
    return "file:///" + urllib.parse.quote(posix, safe="/:")


def launch_browser(p):
    candidates = [
        None,
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    ]
    last_err = None
    for exe in candidates:
        try:
            kwargs = {"headless": True}
            if exe:
                if not os.path.exists(exe):
                    continue
                kwargs["executable_path"] = exe
            browser = p.chromium.launch(**kwargs)
            return browser, exe or "playwright-bundled-chromium"
        except Exception as exc:
            last_err = exc
    raise RuntimeError(f"Could not launch any Chromium browser: {last_err}")


def main():
    results = []
    captures = {}
    external_requests = []
    console_errors = []
    page_errors = []

    def record(name: str, passed: bool, detail: str = ""):
        results.append({"name": name, "passed": passed, "detail": detail})
        status = "PASS" if passed else "FAIL"
        print(f"[{status}] {name}" + (f" :: {detail}" if detail else ""))
        if not passed:
            raise AssertionError(f"Failed check: {name} :: {detail}")

    with tempfile.TemporaryDirectory(prefix="cpt_e2e_") as tmp_str:
        tmp = Path(tmp_str)
        # Create valid PNG fixtures outside the ZIP
        hero_png = tmp / "hero_semi.png"
        hero_png.write_bytes(
            make_png_bytes(
                64,
                64,
                lambda x, y: (
                    (0, 0, 0, 0)
                    if x < 10
                    else (40, 120, 100, 128)
                    if x < 20
                    else (22, 58, 53, 255)
                ),
            )
        )
        sheet_png = tmp / "walk_sheet_6f.png"
        sheet_png.write_bytes(
            make_png_bytes(
                384,
                64,
                lambda x, y: (0, 0, 0, 0) if (x % 64) < 8 else (210, 120, 40, 255),
            )
        )
        # Same filename, different bytes for T16 race test
        race_dir1 = tmp / "old_dir"
        race_dir2 = tmp / "new_dir"
        race_dir1.mkdir()
        race_dir2.mkdir()
        same_v1 = race_dir1 / "character.png"
        same_v2 = race_dir2 / "character.png"
        same_v1.write_bytes(make_png_bytes(32, 32, lambda x, y: (200, 40, 40, 255)))
        same_v2.write_bytes(make_png_bytes(48, 48, lambda x, y: (40, 80, 220, 255)))

        corrupt_png = tmp / "corrupt.png"
        corrupt_png.write_bytes(b"NOT_A_REAL_PNG_FILE_CONTENT_12345")

        # Opaque ivory background PNG with dark outline and identical ivory interior armor for v0.3 Flood-Fill test
        ivory_char_png = tmp / "ivory_char.png"
        ivory_char_png.write_bytes(
            make_png_bytes(
                80,
                100,
                lambda x, y: (
                    (25, 28, 35, 255)
                    if (
                        (20 <= x <= 59 and y in (15, 84))
                        or (15 <= y <= 84 and x in (20, 59))
                    )
                    else (246, 245, 238, 255)
                ),
            )
        )
        # Custom dark game background screenshot fixture
        game_bg_png = tmp / "game_bg.png"
        game_bg_png.write_bytes(
            make_png_bytes(
                160,
                120,
                lambda x, y: (20 + (y // 4), 28, 42, 255),
            )
        )
        # Grounded 1.8m glTF 2.0 binary (.glb) fixture for v0.6 3D diagnostics
        hero_glb = tmp / "hero_lowpoly.glb"
        hero_glb.write_bytes(make_glb_bytes())
        # Synthetic opaque solid-gray 5x8 sprite sheet (400x250, 50x50 cells) for v0.6.2 tests
        sheet_5x8_png = tmp / "sheet_5x8_opaque.png"
        sheet_5x8_png.write_bytes(
            make_png_bytes(
                400,
                250,
                lambda x, y: (
                    (52, 58, 66, 255)
                    if (12 <= (x % 50) <= 37 and 6 <= (y % 50) <= 45)
                    else (230, 231, 235, 255)
                ),
            )
        )

        # Extract ZIP to a folder with Korean characters and spaces (build temp ZIP if missing)
        effective_zip = ZIP_PATH
        if not effective_zip.exists():
            effective_zip = tmp / "CharacterPromptTool-temp.zip"
            runtime_files = ["index.html", "styles.css", "README.md"] + sorted(
                f"src/{p.name}" for p in (PROJECT_ROOT / "src").glob("*.js")
            )
            with zipfile.ZipFile(effective_zip, "w", zipfile.ZIP_DEFLATED) as zf_build:
                for rel in runtime_files:
                    zf_build.write(PROJECT_ROOT / rel, f"CharacterPromptTool/{rel}")

        korean_dir = tmp / "한글 경로 테스트"
        korean_dir.mkdir()
        with zipfile.ZipFile(effective_zip, "r") as zf:
            zf.extractall(korean_dir)
        zip_index = korean_dir / "CharacterPromptTool" / "index.html"
        assert zip_index.exists(), f"Extracted index.html missing: {zip_index}"

        with sync_playwright() as p:
            browser, browser_id = launch_browser(p)
            print(f"BROWSER_ENGINE: {browser_id}")

            context = browser.new_context(viewport={"width": 1280, "height": 900})
            page = context.new_page()

            def on_request(req):
                if req.url.startswith("http://") or req.url.startswith("https://"):
                    external_requests.append(req.url)

            page.on("request", on_request)
            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            # --- 1. Main app sequential workflow ---
            page.goto(file_url(PROJECT_ROOT / "index.html"))
            page.wait_for_selector("#request-input")

            # Verify app title updated to universal 2D/3D name
            record(
                "E2E-00 App title updated to '게임 캐릭터 프롬프트 도구'",
                page.title() == "게임 캐릭터 프롬프트 도구"
                and page.inner_text("h1.app-title").strip() == "게임 캐릭터 프롬프트 도구",
                f"title={page.title()!r}",
            )

            # Initial empty state (no fake character pre-filled, no mandatory settings visible)
            step1_cur = "is-current" in (page.get_attribute("#step-ind-1", "class") or "")
            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(SCREENSHOT_DIR / "v021_empty_desktop_1280.png"), full_page=True)
            record(
                "E2E-01 Initial empty state & step 1 active with zero fake character",
                page.is_visible("#empty-result") and not page.is_visible("#result-content") and step1_cur,
            )

            # Bare action without design prompts for design input
            page.fill("#request-input", "걷기 만들어 줘")
            page.wait_for_selector("#needs-design-box:not([hidden])")
            record(
                "E2E-02 Bare walk without design asks for design first",
                "캐릭터 원화를 넣거나" in page.inner_text("#needs-design-text"),
            )
            page.fill("#request-input", "")

            # Upload original semi-transparent PNG (T13)
            page.set_input_files("#file-input", str(hero_png))
            page.wait_for_selector("#result-content:not([hidden])")
            page.wait_for_selector("#asset-tray:not([hidden])")
            # Inspect metadata inside facts disclosure
            page.click("#facts-details > summary")
            facts_text = page.inner_text("#facts-content")
            p_base = page.input_value("#prompt-output")
            captures["single_image_base"] = p_base
            record(
                "E2E-03 Single image auto-generates prompt & distinguishes semi-transparent alpha (T01, T13)",
                ("캔버스 64×64px" in facts_text)
                and ("완전 투명 픽셀 있음" in facts_text)
                and ("반투명 픽셀 있음" in facts_text)
                and ("바로 쓸 수 있는지 판단" in p_base)
                and ("hero_semi.png" not in p_base),
                facts_text[:120].replace("\n", " "),
            )

            # Confirm baseline
            page.click("#act-approve")
            approve_notice = page.inner_text("#upload-status")
            record(
                "E2E-04 Approve baseline locks original as approved",
                "기준으로 확정했어요" in approve_notice,
            )

            # "걷기 만들어 줘"
            page.fill("#request-input", "걷기 만들어 줘")
            page.press("#request-input", "Enter")
            p_walk = page.input_value("#prompt-output")
            captures["walk_generic"] = p_walk
            record(
                "E2E-05 Walk prompt shows 1 attachment and observation-first rules",
                ("보이는 몸의 구조와 이동 방식" in p_walk)
                and ("1장" in page.inner_text("#attachment-heading"))
                and ("글만 복사돼요" in page.inner_text("#attachment-panel")),
            )

            # Switch to local edit & upload 6-frame sheet as defect target
            page.click("#act-edit")
            page.set_input_files("#file-input", str(sheet_png))
            page.wait_for_function("() => document.querySelectorAll('#asset-list .asset-item').length === 2")

            # "4번 왼손만"
            page.fill("#request-input", "4번 왼손만")
            page.press("#request-input", "Enter")
            p_edit4 = page.input_value("#prompt-output")
            captures["edit_4th_left_hand_sheet"] = p_edit4
            att_count = page.locator("#attachment-list .attachment-item").count()
            record(
                "E2E-06 '4번 왼손만' uses 2 attachments and sheet ordinal cell without crop demand",
                att_count == 2
                and ("두 번째 첨부 시트의 왼쪽에서 네 번째 칸" in p_edit4)
                and ("별도로 자르라고 요구하지 말고" in p_edit4)
                and ("손목 경계까지만 수정" in p_edit4),
                f"attachments={att_count}",
            )

            # "왼손만 다시"
            page.fill("#request-input", "왼손만 다시")
            page.press("#request-input", "Enter")
            p_repeat = page.input_value("#prompt-output")
            record(
                "E2E-07 '왼손만 다시' keeps 4th frame & left hand context",
                ("왼쪽에서 네 번째 칸" in p_repeat) and ("왼손" in p_repeat),
            )

            # "그림은 정상이고 게임에서만 그래"
            page.fill("#request-input", "그림은 정상이고 게임에서만 그래")
            page.press("#request-input", "Enter")
            p_diag = page.input_value("#prompt-output")
            captures["game_diagnosis_followup"] = p_diag
            record(
                "E2E-08 '그림은 정상이고 게임에서만 그래' switches to diagnosis with zero edit instructions",
                ("4번 프레임의 왼손은" in p_diag)
                and ("그림을 재생성하거나 수정하지 마" in p_diag)
                and ("손목 경계" not in p_diag)
                and ("Flip" not in p_diag)
                and ("음수 스케일" not in p_diag),
            )

            # Undo restores previous step
            page.click("#undo-btn")
            undone_text = page.input_value("#request-input")
            # Verify undo actually leaves diagnosis mode and restores previous editing state
            p_after_undo = page.input_value("#prompt-output")
            record(
                "E2E-09 Undo restores prior step cleanly",
                ("그림을 재생성하거나 수정하지 마" not in p_after_undo)
                and (undone_text != "그림은 정상이고 게임에서만 그래"),
                f"restored_input={undone_text!r}",
            )

            # New character clears everything
            page.click("#reset-btn")
            record(
                "E2E-10 New character clears assets, request, and result",
                page.is_visible("#empty-result")
                and page.locator("#asset-list .asset-item").count() == 0
                and page.input_value("#request-input") == "",
            )

            # --- 2. Overrides: "소총 없이 8장" & "다섯 번째 오른손만" ---
            page.set_input_files("#file-input", str(hero_png))
            page.wait_for_selector("#result-content:not([hidden])")
            page.fill("#request-input", "양손으로 소총을 들고 걷는 측면 6장 시트 만들어 줘")
            page.press("#request-input", "Enter")
            p_rifle = page.input_value("#prompt-output")
            captures["rifle_side_6f"] = p_rifle
            page.fill("#request-input", "소총 없이 8장")
            page.press("#request-input", "Enter")
            p_override_walk = page.input_value("#prompt-output")
            record(
                "E2E-11 '소총 없이 8장' removes prior rifle and 6-frame constraints",
                ("양손 소총" in p_rifle)
                and ("8장" in p_override_walk or "8칸" in p_override_walk)
                and ("양손 소총" not in p_override_walk)
                and ("6칸" not in p_override_walk and "6장" not in p_override_walk),
            )

            page.fill("#request-input", "4번 왼손만 고쳐 줘")
            page.press("#request-input", "Enter")
            page.fill("#request-input", "다섯 번째 오른손만")
            page.press("#request-input", "Enter")
            p_fifth_right = page.input_value("#prompt-output")
            record(
                "E2E-12 '다섯 번째 오른손만' replaces 4th frame & left hand completely",
                ("5번 프레임" in p_fifth_right)
                and ("오른손" in p_fifth_right)
                and ("오른쪽 어깨" in p_fifth_right)
                and ("오른손과 맞닿은" in p_fifth_right)
                and ("4번 프레임" not in p_fifth_right)
                and ("왼쪽 어깨" not in p_fifth_right)
                and ("왼손과 맞닿은" not in p_fifth_right),
                p_fifth_right.replace("\n", " / ")[:160],
            )

            # --- 3. Corrupt file upload keeps existing baseline ---
            prev_asset_count = page.locator("#asset-list .asset-item").count()
            page.set_input_files("#file-input", str(corrupt_png))
            page.wait_for_function(
                "() => document.querySelector('#upload-status').classList.contains('is-error')"
            )
            err_msg = page.inner_text("#upload-status")
            record(
                "E2E-13 Corrupt file shows error and preserves existing baseline",
                ("기존 기준은 그대로 유지했어요" in err_msg)
                and page.locator("#asset-list .asset-item").count() == prev_asset_count,
                err_msg,
            )

            # --- 4. Clipboard denial fallback (never claims false success) ---
            page.evaluate(
                """() => {
                    window.__CPT_TEST_HOOKS__ = { forceClipboardDeny: true };
                    Object.defineProperty(navigator, 'clipboard', {
                        configurable: true,
                        value: { writeText: () => Promise.reject(new Error('Denied')) }
                    });
                    document.execCommand = () => false;
                }"""
            )
            page.click("#copy-btn")
            page.wait_for_timeout(150)
            fb = page.inner_text("#copy-feedback")
            details_open = page.evaluate("() => document.getElementById('prompt-details').open")
            record(
                "E2E-14 Denied clipboard expands raw text & warns without false success",
                details_open and ("Ctrl+C" in fb) and ("복사했어요" not in fb),
                fb,
            )

            # --- 5. Text paste is NOT hijacked ---
            page.fill("#request-input", "")
            page.focus("#request-input")
            page.evaluate(
                """() => {
                    const el = document.getElementById('request-input');
                    const dt = new DataTransfer();
                    dt.setData('text/plain', '하얀 탐사복의 작은 로봇');
                    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
                    const notCanceled = el.dispatchEvent(ev);
                    window.__pasteNotCanceled = notCanceled;
                }"""
            )
            not_canceled = page.evaluate("() => window.__pasteNotCanceled")
            record(
                "E2E-15 Plain text paste event is NOT hijacked/prevented",
                not_canceled is True,
            )

            # --- 6. Narrow viewport (375x812) has zero horizontal overflow ---
            page.set_viewport_size({"width": 375, "height": 812})
            page.wait_for_timeout(100)
            overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
            record(
                "E2E-16 Narrow viewport (375px) has no horizontal overflow",
                overflow <= 1,
                f"overflow={overflow}px",
            )
            page.set_viewport_size({"width": 1280, "height": 900})

            # --- 7. Keyboard navigation check ---
            page.focus("#drop-zone")
            focused_id = page.evaluate("() => document.activeElement.id")
            record("E2E-17 Drop zone is keyboard focusable", focused_id == "drop-zone")

            # --- 8. T16 delayed same-filename replacement race condition ---
            page.goto(file_url(PROJECT_ROOT / "index.html"))
            page.wait_for_selector("#request-input")
            page.evaluate(
                """() => {
                    window.__CPT_TEST_HOOKS__ = {
                        getDelayMs: (name, hash) => {
                            if (!window.__seenHashes) window.__seenHashes = [];
                            window.__seenHashes.push(hash);
                            return window.__seenHashes.length === 1 ? 450 : 10;
                        }
                    };
                }"""
            )
            # Trigger first slow upload (32x32), then immediately trigger fast upload (48x48) with same filename "character.png"
            page.set_input_files("#file-input", str(same_v1))
            page.wait_for_timeout(40)
            page.set_input_files("#file-input", str(same_v2))
            page.wait_for_timeout(700)
            final_dims = page.evaluate(
                """() => {
                    const st = window.CPT.app.getState();
                    return st.assetOrder.map(id => st.assets[id].width + 'x' + st.assets[id].height);
                }"""
            )
            record(
                "E2E-18 T16 delayed same-filename upload discards stale result",
                final_dims == ["48x48"],
                f"final_dims={final_dims}",
            )

            # --- 9. Reload resets tab state (no localStorage persistence) ---
            ls_len = page.evaluate("() => localStorage.length")
            page.reload()
            page.wait_for_selector("#empty-result")
            reloaded_assets = page.locator("#asset-list .asset-item").count()
            record(
                "E2E-19 Reload clears state & localStorage stays empty",
                ls_len == 0 and reloaded_assets == 0 and page.is_visible("#empty-result"),
                f"localStorage_len={ls_len}",
            )

            # --- 10. v0.2 Feature Tests ---
            # 10a. 3D front A-pose (text + image)
            page.goto(file_url(PROJECT_ROOT / "index.html"))
            page.wait_for_selector("#request-input")
            page.fill("#request-input", "푸른 바이저의 소형 탐사 로봇")
            page.click("#act-3d-front")
            p_3d_front = page.input_value("#prompt-output")
            captures["v02_3d_front"] = p_3d_front
            record(
                "E2E-20 v0.2 3D front A-pose preset generates orthographic symmetric rules",
                ("직교(Orthographic)" in p_3d_front)
                and ("대칭 A-포즈" in p_3d_front)
                and ("약 40°" in p_3d_front)
                and ("손가락을 서로 분리" in p_3d_front)
                and ("매트 3D 또는 셀셰이딩" in p_3d_front),
            )

            # 10b. Multiview side & back WITHOUT front image warns in banner and facts
            page.click("#act-3d-multiview")
            page.click("#facts-details > summary")
            mv_facts = page.inner_text("#facts-content")
            p_mv_no_img = page.input_value("#prompt-output")
            mv_warn_vis = page.is_visible("#multiview-warn")
            record(
                "E2E-21 v0.2 Multiview without front image warns in UI and facts disclosure",
                mv_warn_vis
                and ("정면 A-포즈 기준 그림 미첨부(첨부 권장)" in mv_facts)
                and ("측면(Side)" in p_mv_no_img)
                and ("후면(Back)" in p_mv_no_img),
            )

            # Attach image -> warning disappears
            page.set_input_files("#file-input", str(hero_png))
            page.wait_for_selector("#asset-tray:not([hidden])")
            mv_warn_after = page.is_visible("#multiview-warn")
            record(
                "E2E-22 v0.2 Multiview clears missing-reference warning once image is attached",
                not mv_warn_after,
            )

            # 10c. Standalone equipment mode + project slot/equipment context + 3D/2D toggle + final CTA
            page.click("#project-details > summary")
            page.fill("#ctx-slots", "6개 신체 슬롯")
            page.fill("#ctx-equipment", "오른팔 커터, 왼팔 문짝 방패")
            page.click("#act-equip")
            page.fill("#request-input", "오른팔 커터")
            page.click("#apply-btn")
            badge_confirmed = page.inner_text("#result-badge")
            step2_done = "is-done" in (page.get_attribute("#step-ind-2", "class") or "")
            p_eq_3d = page.input_value("#prompt-output")
            page.click("#equip-usage-2d")
            p_eq_2d = page.input_value("#prompt-output")
            captures["v02_equip_3d"] = p_eq_3d
            captures["v02_equip_2d"] = p_eq_2d
            record(
                "E2E-23 v0.2 Standalone equipment reflects slot/memo, confirms CTA, & switches 3D/2D",
                ("캐릭터 몸체, 팔, 손, 얼굴을 절대 그리지 말고" in p_eq_3d)
                and ("6개 신체 슬롯" in p_eq_3d)
                and ("3D Image-to-3D (.glb)" in p_eq_3d)
                and ("2D 오버레이용" in p_eq_2d)
                and (badge_confirmed == "지시문 확정됨")
                and step2_done,
                f"badge={badge_confirmed!r}",
            )

            # Auto button resets manual mode back to automatic detection
            page.click("#act-auto")
            auto_active = "is-active" in (page.get_attribute("#act-auto", "class") or "")
            auto_mode = page.evaluate("() => window.CPT.app.getState().activeMode")
            record(
                "E2E-23b v0.2.1 '#act-auto' resets manual preset back to automatic mode",
                auto_active and auto_mode == "auto",
            )
            # Re-enable standalone_equip for screenshot capture
            page.click("#act-equip")
            page.click("#equip-usage-2d")
            page.click("#apply-btn")

            # Capture AFTER screenshots in active v0.2.1 state (desktop + mobile)
            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                page.set_viewport_size({"width": 1280, "height": 900})
                page.wait_for_timeout(120)
                page.screenshot(path=str(SCREENSHOT_DIR / "v021_active_desktop_1280.png"), full_page=True)
                page.set_viewport_size({"width": 375, "height": 812})
                page.wait_for_timeout(120)
                overflow_v02 = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                page.screenshot(path=str(SCREENSHOT_DIR / "v021_active_mobile_375.png"), full_page=True)
                record(
                    "E2E-24 v0.2 Mobile viewport (375px) has zero horizontal overflow",
                    overflow_v02 <= 1,
                    f"overflow={overflow_v02}px",
                )
                page.set_viewport_size({"width": 1280, "height": 900})

            # 10d. Optional localStorage toggle ON -> reload restore -> New Character clear -> OFF clear
            header_note_off = page.inner_text("#session-note")
            page.check("#storage-toggle", force=True)
            header_note_on = page.inner_text("#session-note")
            page.reload()
            page.wait_for_selector("#request-input")
            restored_text = page.input_value("#request-input")
            restored_note = page.inner_text("#session-note")
            restored_checked = page.is_checked("#storage-toggle")
            record(
                "E2E-25 v0.2 localStorage toggle ON persists and restores state across reload",
                ("이 탭 안에서만 보관돼요" in header_note_off)
                and ("이 브라우저에 임시 저장 중" in header_note_on)
                and restored_checked
                and ("이 브라우저에 임시 저장 중" in restored_note)
                and (restored_text == "오른팔 커터"),
                f"restored_text={restored_text!r}",
            )

            # New character clears draft from localStorage
            page.click("#reset-btn")
            draft_after_reset = page.evaluate("() => localStorage.getItem('cpt_v02_draft')")
            record(
                "E2E-26 v0.2 '새 캐릭터' deletes stored draft cleanly",
                draft_after_reset is None,
            )

            # Toggle OFF removes enabled & draft keys completely
            page.fill("#request-input", "테스트 문장")
            page.wait_for_timeout(50)
            page.uncheck("#storage-toggle", force=True)
            ls_after_off = page.evaluate("() => localStorage.length")
            record(
                "E2E-27 v0.2 Turning storage toggle OFF removes all localStorage keys",
                ls_after_off == 0 and ("이 탭 안에서만 보관돼요" in page.inner_text("#session-note")),
                f"localStorage_len={ls_after_off}",
            )

            # --- 10e. v0.3 Asset Processor Tab E2E Tests ---
            page.click("#tab-processor")
            page.wait_for_timeout(180)
            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(SCREENSHOT_DIR / "v03_proc_empty_desktop_1280.png"), full_page=True)
            proc_empty_vis = page.is_visible("#panel-processor") and page.is_visible("#proc-empty-stage")
            record("E2E-27b v0.3 Tab switches cleanly to empty asset processor", proc_empty_vis)

            # Switch back to prompt tab, upload ivory_char.png, click '에셋 가공으로 보내기'
            page.click("#tab-prompt")
            page.set_input_files("#file-input", str(ivory_char_png))
            page.wait_for_selector("#send-to-processor-btn:not([hidden])")
            page.click("#send-to-processor-btn")
            page.wait_for_selector("#proc-preview-canvas:not([hidden])")
            page.wait_for_timeout(120)

            # Verify exported PNG Blob for high-res square 1024x1024 preset:
            # valid PNG header, 1024x1024 IHDR, transparent corner (alpha=0), opaque interior ivory preserved (alpha=255)
            square_check = page.evaluate(
                """async () => {
                    const blob = await window.CPT.processor.exportPngBlob();
                    const buf = new Uint8Array(await blob.arrayBuffer());
                    const isPng = buf[0]===137 && buf[1]===80 && buf[2]===78 && buf[3]===71;
                    const view = new DataView(buf.buffer);
                    const ihdrW = view.getUint32(16, false);
                    const ihdrH = view.getUint32(20, false);
                    // Decode onto canvas to inspect corner & center alpha
                    const url = URL.createObjectURL(blob);
                    const img = await new Promise((res, rej) => {
                        const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url;
                    });
                    const c = document.createElement('canvas'); c.width = ihdrW; c.height = ihdrH;
                    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
                    URL.revokeObjectURL(url);
                    const cornerAlpha = ctx.getImageData(0, 0, 1, 1).data[3];
                    const centerAlpha = ctx.getImageData(512, 512, 1, 1).data[3];
                    return { isPng, ihdrW, ihdrH, cornerAlpha, centerAlpha, filename: window.CPT.processor.getState().filename };
                }"""
            )
            record(
                "E2E-27c v0.3/v0.4 Flood-Fill + Square 1024x1024 exports asset_square_1024.png preserving ivory interior",
                square_check["isPng"]
                and square_check["ihdrW"] == 1024
                and square_check["ihdrH"] == 1024
                and square_check["cornerAlpha"] == 0
                and square_check["centerAlpha"] == 255
                and square_check["filename"] == "asset_square_1024.png",
                str(square_check),
            )

            # Switch to dark test background + custom background + scale 85% -> exported PNG STILL stays transparent!
            page.click("#proc-bg-dark")
            page.set_input_files("#proc-custom-bg-input", str(game_bg_png))
            page.wait_for_function("() => window.CPT.processor.getState().hasCustomBg === true")
            page.evaluate(
                """() => {
                    const s = document.getElementById('proc-preview-scale');
                    s.value = '85';
                    s.dispatchEvent(new Event('input', { bubbles: true }));
                }"""
            )
            # Switch to 2D sprite 128x128 bottom-center
            page.click("#proc-preset-sprite")
            page.click("#proc-size-128")
            page.click("#proc-align-bottom")
            sprite_check = page.evaluate(
                """async () => {
                    const blob = await window.CPT.processor.exportPngBlob();
                    const buf = new Uint8Array(await blob.arrayBuffer());
                    const view = new DataView(buf.buffer);
                    const ihdrW = view.getUint32(16, false);
                    const ihdrH = view.getUint32(20, false);
                    const url = URL.createObjectURL(blob);
                    const img = await new Promise((res, rej) => {
                        const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url;
                    });
                    const c = document.createElement('canvas'); c.width = ihdrW; c.height = ihdrH;
                    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
                    URL.revokeObjectURL(url);
                    const cornerAlpha = ctx.getImageData(0, 0, 1, 1).data[3];
                    return { ihdrW, ihdrH, cornerAlpha, filename: window.CPT.processor.getState().filename };
                }"""
            )
            record(
                "E2E-27d v0.3 2D Sprite 128x128 exports transparent PNG excluding custom test background",
                sprite_check["ihdrW"] == 128
                and sprite_check["ihdrH"] == 128
                and sprite_check["cornerAlpha"] == 0
                and sprite_check["filename"] == "asset_sprite_128.png",
                str(sprite_check),
            )

            # Verify crisp nearest-neighbor upscale preview flag on 256x256 sprite & 512x512 export support
            page.click("#proc-size-256")
            st_256 = page.evaluate("() => window.CPT.processor.getState()")
            page.click("#proc-size-512")
            check_512 = page.evaluate(
                """async () => {
                    const blob = await window.CPT.processor.exportPngBlob();
                    const buf = new Uint8Array(await blob.arrayBuffer());
                    const view = new DataView(buf.buffer);
                    return { ihdrW: view.getUint32(16, false), ihdrH: view.getUint32(20, false), filename: window.CPT.processor.getState().filename };
                }"""
            )
            record(
                "E2E-27d2 v0.3.1 256px preview uses crisp nearest scaling & 512px preset exports 512x512 PNG",
                st_256["lastPreviewCrispNearest"] is True
                and check_512["ihdrW"] == 512
                and check_512["ihdrH"] == 512
                and check_512["filename"] == "asset_sprite_512.png",
                f"256_crisp={st_256['lastPreviewCrispNearest']}, 512={check_512}",
            )
            page.click("#proc-size-128")

            # Toggle pixelation preview ON (64px) + save pixelated
            page.check("#proc-pixelate", force=True)
            page.click("#proc-px-64")
            page.check("#proc-save-pixelated", force=True)
            px_state = page.evaluate("() => window.CPT.processor.getState()")
            record(
                "E2E-27e v0.3 Pixelation preview and save toggle updates export filename",
                px_state["pixelateEnabled"] and px_state["savePixelated"] and px_state["filename"] == "asset_sprite_128_pixel_64.png",
                str(px_state["filename"]),
            )

            # Capture active desktop & mobile screenshots of Asset Processor tab
            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                page.set_viewport_size({"width": 1280, "height": 900})
                page.wait_for_timeout(120)
                page.screenshot(path=str(SCREENSHOT_DIR / "v03_proc_active_desktop_1280.png"), full_page=True)
                page.set_viewport_size({"width": 375, "height": 812})
                page.wait_for_timeout(120)
                proc_overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                page.screenshot(path=str(SCREENSHOT_DIR / "v03_proc_active_mobile_375.png"), full_page=True)
                record(
                    "E2E-27f v0.3 Asset Processor mobile viewport (375px) has zero horizontal overflow",
                    proc_overflow <= 1,
                    f"overflow={proc_overflow}px",
                )
                page.set_viewport_size({"width": 1280, "height": 900})

            # --- 10e1b. v0.6 Dedicated '에셋 진단' Tab: 2D Sprite + Sheet + 3D .glb ---
            # Verify 3 top tabs exist and embedded #proc-quality-panel was removed from #panel-processor
            tab_count = page.locator(".app-tabs [role='tab']").count()
            embedded_qa_exists = page.locator("#panel-processor #proc-quality-panel").count()
            record(
                "E2E-27f1 v0.6 Top bar has 3 tabs and quality panel moved out of processor",
                tab_count == 3 and embedded_qa_exists == 0,
                f"tab_count={tab_count}, embedded_qa={embedded_qa_exists}",
            )

            # Click '에셋 진단으로 보내기' from processor tab -> switches to Diagnostics tab (2D)
            page.click("#send-to-diag-btn")
            page.wait_for_selector("#panel-diagnostics:not([hidden])")
            page.wait_for_timeout(150)
            diag_kind_2d = page.inner_text("#diag-kind-badge")

            # 1) 1st-pass pixel diagnostics on ivory_char.png inside Diagnostics tab
            page.click("#diag-bg-checker")
            qa_checker = page.evaluate("() => window.CPT.diagnostics.getQualityReport()")
            checker_contrast = next(c for c in qa_checker["checks"] if c["id"] == "bg_contrast")
            page.click("#diag-bg-dark")
            qa_dark = page.evaluate("() => window.CPT.diagnostics.getQualityReport()")
            dark_contrast = next(c for c in qa_dark["checks"] if c["id"] == "bg_contrast")
            record(
                "E2E-27f2 v0.6 Diagnostics tab 2D quality gate checks 5 rules honestly (checker info -> dark ratio)",
                ("2D 스프라이트" in diag_kind_2d)
                and len(qa_checker["checks"]) == 5
                and checker_contrast["status"] == "info"
                and checker_contrast["metric"] == "미확인"
                and dark_contrast["status"] == "pass"
                and (":1" in dark_contrast["metric"]),
                f"kind={diag_kind_2d}, checker={checker_contrast['metric']}, dark={dark_contrast['metric']}",
            )

            # 2) AI metric paste & comparison + overlay + human mismatch fix prompt
            page.click("#qa-tab-compare")

            # 2a) v0.6.3 Interactive human visual annotation (BEFORE pasting any AI JSON!)
            human_box_before_ai = page.is_visible("#qa-human-box")
            page.click("#qa-annot-joint")
            page.click("#qa-joint-template-btn")
            page.wait_for_timeout(120)
            after_tmpl = page.evaluate("() => window.CPT.diagnostics.getHumanAnnotations()")
            # Drag the 'head' joint slightly right/down on #diag-2d-canvas
            head_before = next(a for a in after_tmpl if a["kind"] == "joint" and a["jointId"] == "head")
            canvas_box = page.locator("#diag-2d-canvas").bounding_box()
            hx = canvas_box["x"] + (head_before["nx"] * (canvas_box["width"] - 32) + 16)
            hy = canvas_box["y"] + (head_before["ny"] * (canvas_box["height"] - 32) + 16)
            page.mouse.move(hx, hy)
            page.mouse.down()
            page.mouse.move(hx + 24, hy + 18, steps=4)
            page.mouse.up()
            page.wait_for_timeout(100)
            after_drag = page.evaluate("() => window.CPT.diagnostics.getHumanAnnotations()")
            head_after = next(a for a in after_drag if a["kind"] == "joint" and a["jointId"] == "head")

            # Pin a body part point ('머리(head)')
            page.click("#qa-annot-point")
            page.click("#qa-part-head")
            page.mouse.click(canvas_box["x"] + canvas_box["width"] * 0.5, canvas_box["y"] + canvas_box["height"] * 0.25)

            # Draw a custom-labeled box ('왼팔 커터')
            page.click("#qa-annot-box")
            page.fill("#qa-part-custom", "왼팔 커터")
            page.mouse.move(canvas_box["x"] + canvas_box["width"] * 0.58, canvas_box["y"] + canvas_box["height"] * 0.38)
            page.mouse.down()
            page.mouse.move(canvas_box["x"] + canvas_box["width"] * 0.84, canvas_box["y"] + canvas_box["height"] * 0.66, steps=5)
            page.mouse.up()
            page.wait_for_timeout(120)

            all_annots = page.evaluate("() => window.CPT.diagnostics.getHumanAnnotations()")
            standalone_prompt = page.input_value("#qa-fix-output")
            annot_png = page.evaluate(
                """async () => {
                    const blob = await window.CPT.diagnostics.exportAnnotatedPngBlob();
                    const buf = new Uint8Array(await blob.arrayBuffer());
                    const view = new DataView(buf.buffer);
                    return { isPng: buf[0]===137 && buf[1]===80, w: view.getUint32(16, false), h: view.getUint32(20, false) };
                }"""
            )

            # Capture desktop & mobile screenshots of the 14 joints + part point + custom box!
            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                page.set_viewport_size({"width": 1280, "height": 900})
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(150)
                page.screenshot(path=str(SCREENSHOT_DIR / "v063_annot_desktop_1280.png"), full_page=True)
                page.set_viewport_size({"width": 375, "height": 812})
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(150)
                annot_ov = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                page.screenshot(path=str(SCREENSHOT_DIR / "v063_annot_mobile_375.png"), full_page=True)
                record(
                    "E2E-27f3a v0.6.3 Mobile annotation viewport (375px) has zero horizontal overflow",
                    annot_ov <= 1,
                    f"overflow={annot_ov}px",
                )
                page.set_viewport_size({"width": 1280, "height": 900})

            joint_count = sum(1 for a in all_annots if a["kind"] == "joint")
            point_count = sum(1 for a in all_annots if a["kind"] == "point")
            box_count = sum(1 for a in all_annots if a["kind"] == "box")
            record(
                "E2E-27f3b v0.6.3 Human annotation places/drags 14 joints, pins part, draws box, exports PNG without AI JSON",
                human_box_before_ai is True
                and joint_count == 14
                and (head_after["x"] != head_before["x"] or head_after["y"] != head_before["y"])
                and point_count == 1
                and box_count == 1
                and ("사람이 직접 표시한 관절 위치" in standalone_prompt)
                and ("[점] 머리(head)" in standalone_prompt)
                and ("[박스] 왼팔 커터" in standalone_prompt)
                and annot_png["isPng"] is True
                and annot_png["w"] == 460
                and annot_png["h"] == 460,
                f"j={joint_count}, p={point_count}, b={box_count}, head={head_before['x']}->{head_after['x']}, png={annot_png}",
            )

            # Test delete 1 & clear all before existing v0.5 AI compare check
            page.locator("#qa-annot-list .qa-annot-del").first.click()
            after_del_len = page.evaluate("() => window.CPT.diagnostics.getHumanAnnotations().length")
            page.click("#qa-annot-clear")
            after_clear_len = page.evaluate("() => window.CPT.diagnostics.getHumanAnnotations().length")
            page.fill("#qa-part-custom", "")
            page.click("#qa-annot-off")
            assert after_del_len == 15 and after_clear_len == 0, f"del={after_del_len}, clear={after_clear_len}"

            page.click("#qa-ai-sample-btn")
            cmp_sample = page.evaluate("() => window.CPT.diagnostics.getAiComparison()")
            bad_ai_json = json.dumps({
                "width": 128,
                "height": 128,
                "transparentBg": True,
                "pivot": {"x": 0.5, "y": 1.0},
                "footY": 0.45,
                "bbox": {"x": 0.05, "y": 0.05, "w": 0.35, "h": 0.35},
                "sockets": {"head": [0.5, 0.25], "rarm": [0.02, 0.02]},
            })
            page.fill("#qa-ai-input", bad_ai_json)
            page.wait_for_timeout(120)
            cmp_bad = page.evaluate("() => window.CPT.diagnostics.getAiComparison()")
            diff_text = page.inner_text("#qa-diff-tbody")
            page.click("#qa-human-mismatch")
            page.fill("#qa-human-note", "오른팔 소켓이 허공에 찍혀 있어요")
            fix_txt = page.input_value("#qa-fix-output")
            page.evaluate(
                """() => {
                    window.__CPT_TEST_HOOKS__ = {};
                    Object.defineProperty(navigator, 'clipboard', {
                        configurable: true,
                        value: {
                            writeText: (t) => {
                                window.__lastQaFix = t;
                                return Promise.resolve();
                            }
                        }
                    });
                }"""
            )
            page.click("#qa-copy-fix-btn")
            page.wait_for_timeout(100)
            fix_fb = page.inner_text("#qa-fix-fb")
            record(
                "E2E-27f3 v0.6 2D AI-vs-measured comparison catches floating socket & builds fix prompt",
                cmp_sample["summary"]["status"] == "match"
                and cmp_bad["summary"]["status"] == "mismatch"
                and cmp_bad["summary"]["mismatchCount"] >= 2
                and ("허공" in diff_text)
                and ("오른팔 소켓이 허공에 찍혀 있어요" in fix_txt)
                and ("수정 지시문을 복사했어요" in fix_fb),
                f"sample={cmp_sample['summary']['status']}, bad_mismatches={cmp_bad['summary']['mismatchCount']}",
            )

            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                page.set_viewport_size({"width": 1280, "height": 900})
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(150)
                page.screenshot(path=str(SCREENSHOT_DIR / "v06_diag_2d_desktop_1280.png"), full_page=True)

            # 3) 2D sprite sheet auto-detect & loop preview inside Diagnostics tab
            page.set_input_files("#diag-file-input", str(sheet_png))
            page.wait_for_timeout(200)
            sheet_badge_vis = page.is_visible("#qa-sheet-badge")
            page.click("#qa-tab-sheet")
            page.click("#qa-cols-auto")
            page.check("#qa-anim-onion", force=True)
            before_lbl = page.inner_text("#qa-anim-frame-label")
            page.click("#qa-anim-next")
            after_lbl = page.inner_text("#qa-anim-frame-label")
            sheet_rep = page.evaluate("() => window.CPT.diagnostics.getSheetReport()")
            by_id = {c["id"]: c for c in sheet_rep["checks"]}
            record(
                "E2E-27f5 v0.6 2D sheet auto-detects 6 frames, detects right-edge bleed, and steps loop preview",
                sheet_badge_vis
                and sheet_rep["cols"] == 6
                and len(sheet_rep["checks"]) == 3
                and by_id["cell_coverage"]["status"] == "pass"
                and by_id["height_consistency"]["status"] == "pass"
                and by_id["foot_jitter"]["status"] == "warn"
                and before_lbl != after_lbl
                and after_lbl.endswith("/ 6"),
                f"cols={sheet_rep['cols']}, bleed={by_id['foot_jitter']['metric']}, frame={before_lbl}->{after_lbl}",
            )

            # 4) 3D .glb upload, 6 checks, clips/joints details, camera presets, and AI 3D comparison
            page.click("#qa-tab-compare")
            page.click("#qa-ai-clear-btn")
            page.click("#qa-tab-auto")
            page.set_input_files("#diag-file-input", str(hero_glb))
            page.wait_for_function("() => window.CPT.diagnostics.getAssetKind() === 'model3d'")
            page.wait_for_timeout(150)
            kind_3d = page.inner_text("#diag-kind-badge")
            stage_3d_vis = page.is_visible("#diag-3d-stage")
            sheet_tab_hidden = page.evaluate("() => document.getElementById('qa-tab-sheet').hidden")
            rep_3d = page.evaluate("() => window.CPT.diagnostics.getModel3dReport()")
            details_3d_txt = page.inner_text("#qa-3d-details")

            page.click("#diag-3d-front")
            page.click("#diag-3d-side")
            page.click("#diag-3d-iso")

            page.click("#qa-tab-compare")
            page.click("#qa-ai-sample-btn")
            cmp_3d_sample = page.evaluate("() => window.CPT.diagnostics.getAiComparison()")
            bad_3d_json = json.dumps({
                "triangles": 9999,
                "minY": 0.8,
                "animations": ["Idle", "Run"],
                "sockets": {"rarm": [5, 5, 5]},
            })
            page.fill("#qa-ai-input", bad_3d_json)
            page.wait_for_timeout(120)
            cmp_3d_bad = page.evaluate("() => window.CPT.diagnostics.getAiComparison()")
            diff_3d_txt = page.inner_text("#qa-diff-tbody")
            fix_3d_txt = page.input_value("#qa-fix-output")
            record(
                "E2E-27f6 v0.6 3D .glb diagnostics passes 6 checks, shows Idle/Walk, switches cameras, catches AI 3D mismatch",
                ("3D 모델 (.glb)" in kind_3d)
                and stage_3d_vis
                and sheet_tab_hidden is True
                and rep_3d["overall"]["status"] == "pass"
                and len(rep_3d["checks"]) == 6
                and ("Idle" in details_3d_txt and "Walk" in details_3d_txt)
                and cmp_3d_sample["summary"]["status"] == "match"
                and cmp_3d_bad["summary"]["status"] == "mismatch"
                and ("허공" in diff_3d_txt)
                and ("hero_lowpoly.glb" in fix_3d_txt),
                f"kind={kind_3d}, overall={rep_3d['overall']['status']}, bad_mismatches={cmp_3d_bad['summary']['mismatchCount']}",
            )

            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                page.set_viewport_size({"width": 1280, "height": 900})
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(150)
                page.screenshot(path=str(SCREENSHOT_DIR / "v06_diag_3d_desktop_1280.png"), full_page=True)
                page.set_viewport_size({"width": 375, "height": 812})
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(150)
                diag_overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                page.screenshot(path=str(SCREENSHOT_DIR / "v06_diag_3d_mobile_375.png"), full_page=True)
                record(
                    "E2E-27f4 v0.6 Diagnostics 3D tab mobile viewport (375px) has zero horizontal overflow",
                    diag_overflow <= 1,
                    f"overflow={diag_overflow}px",
                )
                page.set_viewport_size({"width": 1280, "height": 900})

            diag_body_txt = page.inner_text("body")
            # 5) v0.6.2 + v0.7 Multi-row opaque solid-bg 5x8 sprite sheet auto-safe guard & auto-detection
            page.click("#tab-processor")
            page.set_input_files("#proc-file-input", str(sheet_5x8_png))
            page.wait_for_timeout(160)
            guard_vis = page.is_visible("#proc-sheet-guard")
            guard_safe_cls = "is-safe" in (page.get_attribute("#proc-sheet-guard", "class") or "")
            guard_safe_txt = page.inner_text("#proc-sheet-guard-text")
            auto_preserved = page.evaluate("() => window.CPT.processor.getState()")
            # Manually enable trim -> warning appears with preserve button, clicking it restores safe mode
            page.check("#proc-trim", force=True)
            page.wait_for_timeout(100)
            guard_warn_vis = page.is_visible("#proc-sheet-preserve-btn")
            guard_txt = page.inner_text("#proc-sheet-guard-text")
            page.click("#proc-sheet-preserve-btn")
            page.wait_for_timeout(160)
            preserved_check = page.evaluate(
                """async () => {
                    const st = window.CPT.processor.getState();
                    const blob = await window.CPT.processor.exportPngBlob();
                    const buf = new Uint8Array(await blob.arrayBuffer());
                    const view = new DataView(buf.buffer);
                    const ihdrW = view.getUint32(16, false);
                    const ihdrH = view.getUint32(20, false);
                    const url = URL.createObjectURL(blob);
                    const img = await new Promise((res, rej) => {
                        const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url;
                    });
                    const c = document.createElement('canvas'); c.width = ihdrW; c.height = ihdrH;
                    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
                    URL.revokeObjectURL(url);
                    const cornerAlpha = ctx.getImageData(0, 0, 1, 1).data[3];
                    return { preset: st.preset, trim: st.trimEnabled, ihdrW, ihdrH, cornerAlpha };
                }"""
            )
            page.click("#tab-diagnostics")
            page.set_input_files("#diag-file-input", str(sheet_5x8_png))
            page.wait_for_timeout(200)
            s58_state = page.evaluate("() => window.CPT.diagnostics.getSheetState()")
            s58_rep = page.evaluate("() => window.CPT.diagnostics.getSheetReport()")
            strip_bg_vis = page.is_visible("#qa-anim-strip-bg-wrap")
            sheet_pane_vis = page.is_visible("#qa-pane-sheet")
            row_opts = page.evaluate("() => Array.from(document.querySelectorAll('#qa-row-select option')).map(o => o.textContent)")
            s58_by_id = {c["id"]: c for c in s58_rep["checks"]}
            record(
                "E2E-27f7 v0.6.2/v0.7 Opaque 5x8 sheet auto-preserves pitch, guards manual trim, and auto-detects 8x5 in diagnostics",
                guard_vis
                and guard_safe_cls
                and ("8열 × 5행" in guard_safe_txt)
                and auto_preserved["preset"] == "original"
                and auto_preserved["trimEnabled"] is False
                and guard_warn_vis
                and ("8열 × 5행" in guard_txt)
                and preserved_check["preset"] == "original"
                and preserved_check["trim"] is False
                and preserved_check["ihdrW"] == 400
                and preserved_check["ihdrH"] == 250
                and preserved_check["cornerAlpha"] == 0
                and sheet_pane_vis
                and strip_bg_vis
                and s58_state["cols"] == 8
                and s58_state["rows"] == 5
                and "5행" in row_opts
                and s58_by_id["cell_coverage"]["status"] == "pass"
                and s58_by_id["height_consistency"]["status"] == "pass"
                and s58_by_id["foot_jitter"]["status"] == "pass",
                f"auto={auto_preserved['preset']}/{auto_preserved['trimEnabled']}, guard_warn={guard_warn_vis}, preserved={preserved_check}, s58={s58_state}",
            )

            # 6) v0.7 Intent-Lock, Echo-Before-Execute, grid mismatch banner + 1-click sync, coordSpace cell & snap overlay PNG
            page.click("#qa-tab-compare")
            page.click("#qa-ai-clear-btn")
            page.click("#qa-tab-sheet")
            page.click("#qa-cols-6")
            page.wait_for_timeout(120)
            gm_vis = page.is_visible("#qa-grid-mismatch-banner")
            gm_txt = page.inner_text("#qa-grid-mismatch-text")
            gm_btn = page.inner_text("#qa-grid-sync-btn")
            page.click("#qa-grid-sync-btn")
            page.wait_for_timeout(120)
            gm_hidden_after = not page.is_visible("#qa-grid-mismatch-banner")
            synced_state = page.evaluate("() => window.CPT.diagnostics.getSheetState()")

            # Verify dynamic Intent-Lock + Echo-Before-Execute request prompt
            page.click("#qa-tab-compare")
            page.evaluate(
                """() => {
                    window.__CPT_TEST_HOOKS__ = {};
                    Object.defineProperty(navigator, 'clipboard', {
                        configurable: true,
                        value: {
                            writeText: (t) => {
                                window.__lastAiReq = t;
                                return Promise.resolve();
                            }
                        }
                    });
                }"""
            )
            page.click("#qa-ai-req-copy-btn")
            page.wait_for_timeout(100)
            req_txt = page.evaluate("() => window.__lastAiReq || ''")
            # Also check sample button produces 0-mismatch coordSpace:"cell" JSON on 5x8 sheet
            page.click("#qa-ai-sample-btn")
            page.wait_for_timeout(120)
            cmp_cell_ok = page.evaluate("() => window.CPT.diagnostics.getAiComparison()")

            # Inject floating socket in cell (0,0) corner -> triggers nearest-pixel snap + overlay PNG export
            float_json = json.dumps({
                "width": 400,
                "height": 250,
                "cols": 8,
                "rows": 5,
                "transparentBg": False,
                "coordSpace": "cell",
                "referenceCell": [0, 0],
                "sockets": {"rarm": [0.02, 0.5]}
            })
            page.fill("#qa-ai-input", float_json)
            page.wait_for_timeout(140)
            cmp_snap = page.evaluate("() => window.CPT.diagnostics.getAiComparison()")
            snap_diff_txt = page.inner_text("#qa-diff-tbody")
            snap_fix_txt = page.input_value("#qa-fix-output")
            ov_png = page.evaluate(
                """async () => {
                    const blob = await window.CPT.diagnostics.exportAnnotatedPngBlob();
                    const buf = new Uint8Array(await blob.arrayBuffer());
                    const view = new DataView(buf.buffer);
                    return { isPng: buf[0]===137 && buf[1]===80, w: view.getUint32(16, false), h: view.getUint32(20, false) };
                }"""
            )
            record(
                "E2E-27f8 v0.7 Grid mismatch 1-click sync, dynamic Intent-Lock request, coordSpace:cell pass & snap overlay PNG",
                gm_vis
                and ("8열 × 5행 감지됨" in gm_txt)
                and ("8×5 자동 맞춤" in gm_btn)
                and gm_hidden_after
                and synced_state["cols"] == 8
                and synced_state["rows"] == 5
                and ("[의도 잠금 헤더 · Intent-Lock]" in req_txt)
                and ("[실행 전 복창 게이트 · Echo-Before-Execute]" in req_txt)
                and ("400×250px" in req_txt)
                and ('"coordSpace": "cell"' in req_txt)
                and cmp_cell_ok["summary"]["mismatchCount"] == 0
                and len(cmp_snap["socketSnaps"]) == 1
                and ("추천 스냅" in snap_diff_txt)
                and ("[추천 소켓 실픽셀 스냅 좌표]" in snap_fix_txt)
                and ov_png["isPng"] is True
                and ov_png["w"] == 460
                and ov_png["h"] == 460,
                f"gm={gm_vis}/{gm_hidden_after}, cell_ok={cmp_cell_ok['summary']}, snaps={len(cmp_snap['socketSnaps'])}, png={ov_png}",
            )

            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                # Show grid mismatch banner + snap arrow together for visual layout check
                page.click("#qa-tab-sheet")
                page.click("#qa-cols-6")
                page.click("#qa-tab-compare")
                page.wait_for_timeout(120)
                page.set_viewport_size({"width": 1280, "height": 900})
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(140)
                page.screenshot(path=str(SCREENSHOT_DIR / "v07_diag_desktop_1280.png"), full_page=True)
                page.set_viewport_size({"width": 375, "height": 812})
                page.evaluate("() => window.scrollTo(0, 0)")
                page.wait_for_timeout(140)
                v07_ov = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                page.screenshot(path=str(SCREENSHOT_DIR / "v07_diag_mobile_375.png"), full_page=True)
                record(
                    "E2E-27f9 v0.7 Diagnostics mobile viewport (375px) with grid banner & snap has zero horizontal overflow",
                    v07_ov <= 1,
                    f"overflow={v07_ov}px",
                )
                page.set_viewport_size({"width": 1280, "height": 900})

            # Switch back to processor tab for v0.4 handoff checks below
            page.set_input_files("#proc-file-input", str(ivory_char_png))
            page.click("#tab-processor")
            page.click("#proc-preset-sprite")
            page.click("#proc-size-128")
            page.check("#proc-trim", force=True)
            page.check("#proc-pixelate", force=True)
            page.click("#proc-px-64")
            page.check("#proc-save-pixelated", force=True)
            page.wait_for_timeout(120)

            # --- 10e2. v0.4 Universal 2D/3D Standalone AI Handoff Generator E2E Tests ---
            # Sync project context from prompt tab first
            page.click("#tab-prompt")
            page.click("#project-details > summary")
            page.fill("#ctx-viewpoint", "측면")
            page.fill("#ctx-slots", "6개 신체 슬롯")
            page.fill("#ctx-equipment", "오른팔 커터, 머리 바이저")
            page.click("#tab-processor")
            page.wait_for_selector("#proc-handoff-panel:not([hidden])")

            # 1) 2D sprite sheet mode live sync + option changes
            ho_2d_init = page.input_value("#handoff-output")
            page.click("#ho-2d-eng-canvas")
            page.click("#ho-2d-act-action")
            page.click("#ho-2d-fr-8")
            ho_2d_updated = page.input_value("#handoff-output")
            record(
                "E2E-27g v0.4 Mode 1 (2D sprite sheet) syncs filename/project context & updates live",
                ("asset_sprite_128_pixel_64.png" in ho_2d_init)
                and ("HTML5 Canvas" in ho_2d_updated)
                and ("공격·채집(Action)" in ho_2d_updated)
                and ("3행 × 8열" in ho_2d_updated)
                and ("Flood-Fill" in ho_2d_updated)
                and ("최대 프레임 멈춤(ms)" in ho_2d_updated)
                and ("측면" in ho_2d_updated)
                and ("오른팔 커터" in ho_2d_updated),
            )

            # 2) 2D multi-direction sheet mode
            page.click("#handoff-mode-2d-dir")
            page.click("#ho-dir-3")
            page.click("#ho-dir-eng-godot4")
            ho_dir = page.input_value("#handoff-output")
            record(
                "E2E-27h1 v0.4 Mode 2 (2D multi-direction) updates direction set & engine live",
                ("정면·측면·후면 3방향" in ho_dir)
                and ("단순 좌우 반전(통째 미러링)을 금지" in ho_dir)
                and ("Godot 4" in ho_dir)
                and ("이동 입력 벡터" in ho_dir),
            )

            # 3) 3D character assetization mode (code mesh vs .glb, style, engine, motions)
            page.click("#handoff-mode-3d-char")
            ho_3d_code = page.input_value("#handoff-output")
            page.click("#ho-3d-build-glb")
            page.click("#ho-3d-eng-unity")
            page.click("#ho-3d-style-toon")
            page.click("#ho-3d-mot-action")
            ho_3d_glb = page.input_value("#handoff-output")
            record(
                "E2E-27h2 v0.4 Mode 3 (3D char) switches code mesh/.glb, engine, style, & motions live",
                ("로우폴리·복셀 코드 메시" in ho_3d_code)
                and ("프로시저럴 관절 애니메이션" in ho_3d_code)
                and ("픽셀화 3D" in ho_3d_code)
                and ("범용 `.glb` 모델" in ho_3d_glb)
                and ("Unity" in ho_3d_glb)
                and ("Animator" in ho_3d_glb)
                and ("카툰·셀셰이딩" in ho_3d_glb)
                and ("공격·채집(Action)" in ho_3d_glb),
            )

            # 4) Universal 2D/3D equipment mode + head slot Face-First auto rule
            page.click("#handoff-mode-equip")
            page.click("#ho-eq-slot-head")
            head_note_vis = page.is_visible("#handoff-head-note")
            ho_head = page.input_value("#handoff-output")
            page.click("#ho-eq-slot-rarm")
            page.click("#ho-eq-method-2d")
            head_note_after = page.is_visible("#handoff-head-note")
            ho_arm = page.input_value("#handoff-output")
            record(
                "E2E-27i v0.4 Mode 4 (equipment) toggles head Face-First (step 1 & 2) and 2D overlay",
                head_note_vis
                and ho_head.count("Face-First") == 2
                and (not head_note_after)
                and ("오른팔(rarm)" in ho_arm)
                and ("2D 앵커·Draw Order JSON" in ho_arm)
                and ("Face-First" not in ho_arm),
            )

            # 5) Copy button success and denied fallback
            page.evaluate(
                """() => {
                    window.__CPT_TEST_HOOKS__ = {};
                    Object.defineProperty(navigator, 'clipboard', {
                        configurable: true,
                        value: {
                            writeText: (t) => {
                                window.__lastHandoffCopied = t;
                                return Promise.resolve();
                            }
                        }
                    });
                }"""
            )
            page.click("#handoff-copy-btn")
            page.wait_for_timeout(120)
            copy_ok_fb = page.inner_text("#handoff-copy-feedback")
            copied_len = page.evaluate("() => (window.__lastHandoffCopied || '').length")

            page.evaluate(
                """() => {
                    window.__CPT_TEST_HOOKS__ = { forceClipboardDeny: true };
                    Object.defineProperty(navigator, 'clipboard', {
                        configurable: true,
                        value: { writeText: () => Promise.reject(new Error('Denied')) }
                    });
                    document.execCommand = () => false;
                }"""
            )
            page.click("#handoff-copy-btn")
            page.wait_for_timeout(120)
            copy_deny_fb = page.inner_text("#handoff-copy-feedback")
            record(
                "E2E-27j v0.4 Handoff copy button handles success and clipboard-denial fallback honestly",
                ("지시문을 복사했어요" in copy_ok_fb)
                and copied_len > 100
                and ("Ctrl+C" in copy_deny_fb)
                and ("복사했어요" not in copy_deny_fb),
                f"ok={copy_ok_fb!r}, len={copied_len}, deny={copy_deny_fb!r}",
            )

            # 6) Forbidden external tool 0-match audit across all 3 tabs DOM and all 4 handoff prompts
            proc_body = page.inner_text("body")
            page.click("#tab-prompt")
            prompt_body = page.inner_text("body")
            page.click("#tab-diagnostics")
            diag_live_body = page.inner_text("body")
            page.click("#tab-processor")
            forbidden_kws = ("meshy", "tripo", "rodin", "pixellab", "trellis", "mixamo", "accurig", "blender", "spine")
            forbidden_hits = []
            for label, txt in [
                ("prompt_dom", prompt_body),
                ("proc_dom", proc_body),
                ("diag_dom", diag_body_txt + "\n" + diag_live_body),
                ("ho_2d", ho_2d_updated),
                ("ho_dir", ho_dir),
                ("ho_3d_code", ho_3d_code),
                ("ho_3d_glb", ho_3d_glb),
                ("ho_head", ho_head),
                ("ho_arm", ho_arm),
            ]:
                low = txt.lower()
                for kw in forbidden_kws:
                    if kw in low:
                        forbidden_hits.append(f"{label}:{kw}")
            record(
                "E2E-27k v0.6 Zero forbidden external tool names across all 3 tabs DOM and all 4 handoff prompts",
                len(forbidden_hits) == 0,
                f"forbidden_hits={forbidden_hits}",
            )

            # 6b) Character Role Branching & Guardrails (고정 외형 vs 장비·복장 교체형)
            # Clear prompt tab context first to check pure fixed default
            page.click("#reset-btn")
            page.click("#tab-processor")
            page.click("#handoff-mode-2d-sprite")
            page.wait_for_timeout(120)
            banner_hidden_default = page.evaluate("() => document.getElementById('handoff-guard-banner').hidden")
            fixed_prompt_txt = page.input_value("#handoff-output")
            record(
                "E2E-27m1 Character role defaults to fixed with no guard banner or anchors.json",
                banner_hidden_default is True
                and ("anchors.json" not in fixed_prompt_txt)
                and ("Base Body" not in fixed_prompt_txt),
            )

            # Capture BEFORE screenshot (fixed mode)
            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                page.set_viewport_size({"width": 1280, "height": 900})
                page.locator("#proc-handoff-panel").scroll_into_view_if_needed()
                page.wait_for_timeout(120)
                page.screenshot(path=str(SCREENSHOT_DIR / "v05g_fixed_desktop_1280.png"), full_page=False)

            # Enter slotCount + customizable keyword in prompt tab -> auto-detection badge & hint appear
            page.click("#tab-prompt")
            if not page.is_visible("#ctx-slots"):
                page.click("#project-details > summary")
            page.fill("#ctx-slots", "6개 신체 슬롯")
            page.fill("#request-input", "플레이어블 주인공 장비 교체")
            page.click("#tab-processor")
            page.wait_for_timeout(120)
            auto_badge_vis = page.is_visible("#handoff-role-auto-badge")
            hint_vis = page.is_visible("#handoff-role-hint")
            page.click("#handoff-role-apply-hint")
            page.wait_for_timeout(120)
            hint_after_vis = page.is_visible("#handoff-role-hint")
            custom_2d_banner = page.inner_text("#handoff-guard-banner")
            custom_2d_txt = page.input_value("#handoff-output")
            record(
                "E2E-27m2 Auto-detect shows hint, switches to customizable, warns on 2D & injects Base Body + anchors.json",
                auto_badge_vis
                and hint_vis
                and (not hint_after_vis)
                and ("조합 수가 폭발" in custom_2d_banner)
                and ("기본 몸체(Base Body)" in custom_2d_txt)
                and ("anchors.json" in custom_2d_txt),
            )

            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                page.set_viewport_size({"width": 1280, "height": 900})
                page.locator("#proc-handoff-panel").scroll_into_view_if_needed()
                page.wait_for_timeout(120)
                page.screenshot(path=str(SCREENSHOT_DIR / "v05g_custom_2d_desktop_1280.png"), full_page=False)
                page.set_viewport_size({"width": 375, "height": 812})
                page.locator("#proc-handoff-panel").scroll_into_view_if_needed()
                page.wait_for_timeout(120)
                cg_overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                page.screenshot(path=str(SCREENSHOT_DIR / "v05g_custom_mobile_375.png"), full_page=False)
                record(
                    "E2E-27m3 Customizable guard banner/toggle mobile viewport (375px) has zero horizontal overflow",
                    cg_overflow <= 1,
                    f"overflow={cg_overflow}px",
                )
                page.set_viewport_size({"width": 1280, "height": 900})

            # Verify 3D customizable positive banner & attach/detach + equip_universal origins
            page.click("#handoff-mode-3d-char")
            custom_3d_banner = page.inner_text("#handoff-guard-banner")
            custom_3d_txt = page.input_value("#handoff-output")
            if SCREENSHOT_DIR is not None:
                page.locator("#proc-handoff-panel").scroll_into_view_if_needed()
                page.wait_for_timeout(120)
                page.screenshot(path=str(SCREENSHOT_DIR / "v05g_custom_3d_desktop_1280.png"), full_page=False)

            page.click("#handoff-mode-equip")
            page.click("#ho-eq-method-2d")
            custom_eq_2d = page.input_value("#handoff-output")
            page.click("#ho-eq-method-3d")
            custom_eq_3d = page.input_value("#handoff-output")
            custom_dom_txt = page.inner_text("#proc-handoff-panel")
            cg_forbidden = [
                f"{lbl}:{kw}"
                for lbl, txt in [
                    ("custom_dom", custom_dom_txt),
                    ("custom_2d", custom_2d_txt),
                    ("custom_3d", custom_3d_txt),
                    ("custom_eq_2d", custom_eq_2d),
                    ("custom_eq_3d", custom_eq_3d),
                ]
                for kw in forbidden_kws
                if kw in txt.lower()
            ]
            record(
                "E2E-27m4 3D ok banner, attach/detach, equip origins & zero forbidden tools in customizable mode",
                ("가장 유리한 구조" in custom_3d_banner)
                and ("attach" in custom_3d_txt and "detach" in custom_3d_txt)
                and ("결합 원점(손잡이·등판 마운트·이마 기준점)" in custom_eq_2d)
                and ("소켓 원점 (0, 0, 0) 기준 정렬" in custom_eq_3d)
                and len(cg_forbidden) == 0,
                f"forbidden={cg_forbidden}",
            )

            # Verify localStorage persists characterRole across reload, resets on 새 캐릭터, clears on OFF
            page.check("#storage-toggle", force=True)
            page.wait_for_timeout(80)
            page.reload()
            page.wait_for_selector("#request-input")
            restored_role = page.evaluate("() => window.CPT.app.getState().characterRole")
            page.click("#tab-processor")
            restored_btn_active = page.evaluate("() => document.getElementById('ho-role-customizable').classList.contains('is-active')")
            page.click("#reset-btn")
            role_after_reset = page.evaluate("() => window.CPT.app.getState().characterRole")
            page.uncheck("#storage-toggle", force=True)
            ls_after_cg = page.evaluate("() => localStorage.length")
            record(
                "E2E-27m5 localStorage persists characterRole across reload, resets on 새 캐릭터, clears on OFF",
                restored_role == "customizable"
                and restored_btn_active is True
                and role_after_reset == "fixed"
                and ls_after_cg == 0,
                f"restored={restored_role}, active={restored_btn_active}, reset={role_after_reset}, ls={ls_after_cg}",
            )

            # 7) Switch to 3D mode (longest labels) & clean clipboard feedback for desktop/mobile screenshots
            page.click("#handoff-mode-3d-char")
            page.click("#ho-3d-build-code")
            page.evaluate("() => { document.getElementById('handoff-copy-feedback').textContent = ''; document.getElementById('handoff-output').scrollTop = 0; }")
            if SCREENSHOT_DIR is not None:
                SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
                page.set_viewport_size({"width": 1280, "height": 900})
                page.locator("#proc-handoff-panel").scroll_into_view_if_needed()
                page.wait_for_timeout(120)
                page.screenshot(path=str(SCREENSHOT_DIR / "v04u_handoff_desktop_1280.png"), full_page=False)
                page.set_viewport_size({"width": 375, "height": 812})
                page.locator("#proc-handoff-panel").scroll_into_view_if_needed()
                page.wait_for_timeout(120)
                ho_overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
                page.screenshot(path=str(SCREENSHOT_DIR / "v04u_handoff_mobile_375.png"), full_page=False)
                record(
                    "E2E-27l v0.4 Handoff 3D mode mobile viewport (375px) has zero horizontal overflow",
                    ho_overflow <= 1,
                    f"overflow={ho_overflow}px",
                )
                page.set_viewport_size({"width": 1280, "height": 900})

            # Reset prompt tab storage clean before v1.0 workbench check
            page.click("#tab-prompt")

            # --- 10e. v1.0 Workbench 6-station, save/checkpoint, verifiers ---
            station_count = page.locator("#wb-station-nav [role='tab']").count()
            record("E2E-31 v1.0 Workbench exposes 6 station tabs while keeping 3 asset-studio tabs", station_count == 6 and page.locator(".app-tabs [role='tab']").count() == 3)

            # Switch to Stage 1 Design, mutate project name, verify dirty badge & Ctrl+S
            page.click("#wb-st-design")
            page.fill("#wb-d-name", "워크벤치 테스트 프로젝트")
            dirty_txt = page.locator("#wb-save-status").inner_text()
            page.keyboard.press("Control+s")
            page.wait_for_timeout(80)
            saved_txt = page.locator("#wb-save-status").inner_text()
            record("E2E-32 v1.0 Dirty badge turns dirty on edit and clears on Ctrl+S", ("저장 안 됨" in dirty_txt) and ("저장됨" in saved_txt), f"dirty={dirty_txt}, saved={saved_txt}")

            # Checkpoint create -> mutate -> restore 100%
            page.click("#wb-checkpoint-drawer-btn")
            page.fill("#wb-cp-memo", "테스트 기준점")
            page.click("#wb-cp-create-btn")
            page.fill("#wb-d-name", "덮어쓴 이름")
            page.locator("#wb-cp-list .wb-cp-item button:has-text('복원')").first.click()
            restored_name = page.input_value("#wb-d-name")
            record("E2E-33 v1.0 Checkpoint create -> mutate -> restore recovers exact state", restored_name == "워크벤치 테스트 프로젝트", f"restored={restored_name}")
            page.click("#wb-cp-close-btn")

            # Stage 3 Logic verifier detects orphan state & prob sum error
            page.click("#wb-st-logic")
            page.fill("#wb-l-ai-input", '{"initialState":"idle","states":["idle","walk","orphan"],"transitions":[{"from":"idle","to":"walk"}],"dropTable":[{"id":"a","probability":0.4}]}')
            page.click("#wb-l-verify-btn")
            l_report = page.locator("#wb-l-report").inner_text()
            l_fix_vis = page.locator("#wb-l-fix-box").is_visible()
            record("E2E-34 v1.0 Stage 3 verifier flags orphan state + prob sum and builds diff fix prompt", ("도달 불가" in l_report) and ("확률 합계" in l_report) and l_fix_vis, l_report[:120])

            # Stage 4 World verifier detects isolated zone & unregistered asset ID
            page.click("#wb-st-world")
            page.fill("#wb-w-ai-input", '{"startZone":"hub_village","zones":[{"id":"hub_village","exits":[],"spawns":[{"assetId":"unreg_boss","rate":1}]},{"id":"lost_isle","exits":[],"spawns":[]}],"dialogues":{}}')
            page.click("#wb-w-verify-btn")
            w_report = page.locator("#wb-w-report").inner_text()
            record("E2E-35 v1.0 Stage 4 verifier flags isolated zone & unregistered asset ID", ("고립된 존" in w_report) and ("미등록 에셋" in w_report), w_report[:120])

            # Stage 5 QA & Stage 6 Release view render cleanly & mobile 0px overflow
            page.click("#wb-st-qa")
            page.click("#wb-q-run-btn")
            page.click("#wb-st-release")
            r_warn_vis = page.locator("#wb-r-warn").is_visible()
            page.set_viewport_size({"width": 375, "height": 812})
            page.wait_for_timeout(120)
            wb_overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
            page.set_viewport_size({"width": 1280, "height": 900})
            record("E2E-36 v1.0 Stage 6 warns on unverified stations and mobile has 0px overflow", r_warn_vis and wb_overflow <= 1, f"warn={r_warn_vis}, overflow={wb_overflow}px")

            # --- 10e2. v1.1 Spec Sharding, Evidence Gate / Non-Goal Guard, Continuity ---
            page.click("#wb-st-design")
            shard_badge = page.locator("#wb-shard-badge").inner_text()
            page.click("#wb-shard-mode-full")
            full_badge = page.locator("#wb-shard-badge").inner_text()
            page.click("#wb-shard-mode-sharded")
            record("E2E-37 v1.1 Spec sharding toggle updates savings % badge", ("절감" in shard_badge) and ("전체" in full_badge), f"shard={shard_badge}, full={full_badge}")

            # Evidence Gate blocks VERIFIED without evidence, passes after valid Stage 3 JSON verification
            page.click("#wb-st-logic")
            page.select_option("#wb-l-status", "VERIFIED")
            gate_vis = page.locator("#wb-gate-banner").is_visible()
            status_after_block = page.input_value("#wb-l-status")
            page.fill("#wb-l-ai-input", '{"initialState":"idle","states":["idle","walk"],"transitions":[{"from":"idle","to":"walk"}],"dropTable":[{"id":"a","probability":1.0}],"pureLogicOnly":true}')
            page.click("#wb-l-verify-btn")
            page.select_option("#wb-l-status", "VERIFIED")
            status_after_pass = page.input_value("#wb-l-status")
            record("E2E-38 v1.1 Evidence gate blocks VERIFIED without evidence and passes after verify", gate_vis and status_after_block == "DRAFT" and status_after_pass == "VERIFIED", f"gate={gate_vis}, before={status_after_block}, after={status_after_pass}")

            # Non-Goal conflict warning & block in Stage 4
            page.click("#wb-st-world")
            page.fill("#wb-w-ai-input", '{"startZone":"hub_village","zones":[{"id":"hub_village","exits":[],"spawns":[],"note":"멀티플레이 서버 추가"}],"dialogues":{}}')
            page.click("#wb-w-verify-btn")
            ng_report = page.locator("#wb-w-report").inner_text()
            page.select_option("#wb-w-status", "VERIFIED")
            ng_gate_vis = page.locator("#wb-gate-banner").is_visible()
            record("E2E-39 v1.1 Non-Goal conflict flags report and blocks VERIFIED", ("Non-Goals" in ng_report) and ng_gate_vis, ng_report[:120])

            # Continuity analyzer on synthetic 2x4 defective sheet in Diagnostics
            page.click("#wb-st-assets")
            page.click("#tab-diagnostics")
            page.evaluate("""() => {
                const cols = 4, rows = 2, cw = 50, ch = 60, w = cols*cw, h = rows*ch;
                const c = document.createElement('canvas'); c.width = w; c.height = h;
                const ctx = c.getContext('2d');
                for (let r = 0; r < rows; r++) {
                    for (let col = 0; col < cols; col++) {
                        const lift = (r === 1 && col === 2) ? -10 : 0;
                        const sx = (r === 0 && col === 1) ? 2 : (r === 0 && col === 2) ? -2 : (r === 1 && col === 3 ? 1 : 0);
                        ctx.fillStyle = r === 0 ? '#2878b4' : '#b45a3c';
                        ctx.fillRect(col*cw + 16 + sx, r*ch + 10 + lift, 18, 43);
                    }
                }
                c.toBlob((blob) => {
                    const f = new File([blob], 'defect_2x4.png', { type: 'image/png' });
                    window.CPT.diagnostics.loadFile(f);
                }, 'image/png');
            }""")
            page.wait_for_timeout(450)
            page.click("#qa-tab-sheet")
            page.fill("#qa-cols-input", "4")
            page.fill("#qa-rows-input", "2")
            page.wait_for_timeout(120)
            cont_vis = page.locator("#qa-continuity-box").is_visible()
            cont_badge = page.locator("#qa-continuity-badge").inner_text()
            cont_fix = page.input_value("#qa-continuity-fix")
            record("E2E-40 v1.1 Continuity analyzer flags 2x4 lifted footY & duplicate loop with pinpoint prompt", cont_vis and ("이상" in cont_badge) and ("Row 2 Col 3" in cont_fix) and ("Row 1 Col 4" in cont_fix), f"vis={cont_vis}, badge={cont_badge}")

            # --- 10e3. v1.2 Pure JS 3D (.glb/.gltf) 5-pillar contract verifier ---
            def make_v12_glb(tri_count=4200, min_y=0.0, height=1.72, root_scale=None, node_names=None, clips=None, magic=0x46546C67, chunk0_type=0x4E4F534A):
                if node_names is None:
                    node_names = ["Socket_Head", "rarm", "larm", "core", "legs", "shell"]
                if clips is None:
                    clips = [("Idle", 1.5), ("Walk", 1.0), ("Run", 0.7), ("Action", 0.8), ("Hit", 0.4)]
                hw, hd = 0.3, 0.2
                verts = struct.pack(
                    "<24f",
                    -hw, min_y, -hd, hw, min_y, -hd, hw, min_y, hd, -hw, min_y, hd,
                    -hw, min_y + height, -hd, hw, min_y + height, -hd, hw, min_y + height, hd, -hw, min_y + height, hd,
                )
                tris = struct.pack("<36I", 0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 2, 6, 7, 2, 7, 3, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2)
                bin_bytes = verts + tris
                accessors = [
                    {"bufferView": 0, "componentType": 5126, "count": 8, "type": "VEC3", "min": [-hw, min_y, -hd], "max": [hw, min_y + height, hd]},
                    {"bufferView": 1, "componentType": 5125, "count": tri_count * 3, "type": "SCALAR"},
                ]
                root_node = {"name": "HeroRoot", "mesh": 0, "children": list(range(1, 1 + len(node_names)))}
                if root_scale is not None:
                    root_node["scale"] = root_scale
                nodes = [root_node] + [{"name": nm} for nm in node_names]
                anims = []
                for nm, dur in clips:
                    aidx = len(accessors)
                    accessors.append({"componentType": 5126, "count": 2, "type": "SCALAR", "min": [0], "max": [dur]})
                    anims.append({"name": nm, "samplers": [{"input": aidx, "output": 0}], "channels": [{"sampler": 0, "target": {"node": 0, "path": "translation"}}]})
                gltf = {
                    "asset": {"version": "2.0"},
                    "buffers": [{"byteLength": len(bin_bytes)}],
                    "bufferViews": [
                        {"buffer": 0, "byteOffset": 0, "byteLength": len(verts)},
                        {"buffer": 0, "byteOffset": len(verts), "byteLength": len(tris)},
                    ],
                    "accessors": accessors,
                    "materials": [{"name": "Mat0"}],
                    "textures": [{"source": 0}],
                    "images": [{"name": "Tex0", "mimeType": "image/png"}],
                    "meshes": [{"name": "HeroMesh", "primitives": [{"attributes": {"POSITION": 0}, "indices": 1, "material": 0}]}],
                    "nodes": nodes,
                    "scenes": [{"nodes": [0]}],
                    "scene": 0,
                    "animations": anims,
                }
                jb = json.dumps(gltf).encode("utf-8")
                jb += b" " * ((4 - (len(jb) % 4)) % 4)
                total = 12 + 8 + len(jb) + 8 + len(bin_bytes)
                return struct.pack("<III", magic, 2, total) + struct.pack("<II", len(jb), chunk0_type) + jb + struct.pack("<II", len(bin_bytes), 0x004E4942) + bin_bytes

            glb_valid_path = tmp / "v12_valid.glb"
            glb_bad_path = tmp / "v12_bad.glb"
            glb_corrupt_path = tmp / "v12_corrupt.glb"
            glb_valid_path.write_bytes(make_v12_glb())
            glb_bad_path.write_bytes(make_v12_glb(
                tri_count=28400, min_y=0.35, height=2.2, root_scale=[2, 2, 2],
                node_names=["Socket_Head", "larm", "core", "legs", "shell"],
                clips=[("Idle", 1.2), ("Run", 0.6), ("Action", 0.8), ("Hit", 0)],
            ))
            glb_corrupt_path.write_bytes(make_v12_glb(chunk0_type=0x004E4942))

            # E2E-41: Upload valid .glb on Prompt tab (#file-input) -> auto-switch to Diagnostics 3D & unlock Stage 2 Evidence Gate
            page.click("#tab-prompt")
            page.set_input_files("#file-input", str(glb_valid_path))
            page.wait_for_timeout(260)
            page.click("#qa-tab-auto")
            page.wait_for_timeout(120)
            diag_active = page.evaluate("() => window.CPT.diagnostics.isActiveTab()")
            c3d_panel_vis = page.is_visible("#qa-3d-contract-panel")
            c3d_badge = page.inner_text("#qa-3d-contract-badge")
            c3d_ev = page.evaluate("() => window.CPT.diagnostics.getModel3dEvidence()")
            page.select_option("#wb-a-status", "VERIFIED")
            st2_status = page.input_value("#wb-a-status")
            record(
                "E2E-41 v1.2 Valid .glb auto-switches to 3D verifier, passes 5 checks, and unlocks Stage 2 VERIFIED gate",
                diag_active and c3d_panel_vis and ("PASS" in c3d_badge) and c3d_ev["mode"] == "3d-glb" and st2_status == "VERIFIED",
                f"diag={diag_active}, badge={c3d_badge}, st2={st2_status}",
            )

            # E2E-42: Defective .glb detects all 4 defects & emits clean 3D fix prompt
            page.check("#qa-3d-enforce-sockets")
            page.set_input_files("#diag-file-input", str(glb_bad_path))
            page.wait_for_timeout(220)
            bad_badge = page.inner_text("#qa-3d-contract-badge")
            bad_list_txt = page.inner_text("#qa-3d-contract-list")
            bad_fix_vis = page.is_visible("#qa-3d-contract-fix-box")
            bad_fix_txt = page.input_value("#qa-3d-contract-fix-out")
            bad_forb = [kw for kw in forbidden_kws if kw in bad_fix_txt.lower()]
            record(
                "E2E-42 v1.2 Defective .glb catches tri/minY/scale/socket/clip defects & builds clean 3D fix prompt",
                ("FAIL" in bad_badge)
                and bad_fix_vis
                and ("28,400" in bad_list_txt)
                and ("발바닥 들림" in bad_fix_txt)
                and ("rarm" in bad_fix_txt)
                and ("Walk" in bad_fix_txt)
                and ("Hit" in bad_fix_txt)
                and len(bad_forb) == 0,
                f"badge={bad_badge}, forb={bad_forb}",
            )

            # E2E-44: Mobile 375x812 horizontal overflow == 0px on 3D contract verifier panel
            page.set_viewport_size({"width": 375, "height": 812})
            page.wait_for_timeout(150)
            v12_overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
            page.set_viewport_size({"width": 1280, "height": 900})
            record("E2E-44 v1.2 3D contract verifier mobile viewport (375px) has zero horizontal overflow", v12_overflow <= 1, f"overflow={v12_overflow}px")

            # E2E-43: Corrupt GLB (Chunk 0 != JSON) shows safe error without crashing
            page.set_input_files("#diag-file-input", str(glb_corrupt_path))
            page.wait_for_timeout(180)
            err_txt = page.inner_text("#diag-status")
            record("E2E-43 v1.2 Corrupt .glb (non-JSON Chunk 0) displays safe error without crashing", "Chunk 0" in err_txt, err_txt)

            # Reset Stage 2 status back to DRAFT & return to prompt tab cleanly
            page.select_option("#wb-a-status", "DRAFT")
            page.click("#tab-prompt")

            # --- 10f. Extracted ZIP smoke test in Korean + space path ---
            page_zip = context.new_page()
            page_zip.on("request", on_request)
            page_zip.on("pageerror", lambda err: page_errors.append(str(err)))
            page_zip.goto(file_url(zip_index))
            page_zip.wait_for_selector("#request-input")
            page_zip.fill("#request-input", "하얀 탐사복의 작은 로봇")
            page_zip.wait_for_selector("#result-content:not([hidden])")
            p_zip_txt = page_zip.input_value("#prompt-output")
            captures["text_only_robot"] = p_zip_txt
            att_hidden = page_zip.evaluate("() => document.getElementById('attachment-panel').hidden")
            record(
                "E2E-28 Extracted ZIP runs under Korean+space file:// path (text-only hides attachment panel)",
                ("하얀 탐사복의 작은 로봇" in p_zip_txt) and att_hidden is True,
            )

            # --- 11. Zero external requests & zero page/console errors ---
            record(
                "E2E-29 Zero external network requests (T17 offline guarantee)",
                len(external_requests) == 0,
                f"external={external_requests}",
            )
            record(
                "E2E-30 Zero uncaught page errors or console errors",
                len(page_errors) == 0 and len(console_errors) == 0,
                f"page_errors={page_errors}, console_errors={console_errors}",
            )

            browser.close()

    if SCRATCH_CAPTURE is not None:
        SCRATCH_CAPTURE.parent.mkdir(parents=True, exist_ok=True)
        SCRATCH_CAPTURE.write_text(json.dumps(captures, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"SUMMARY: {sum(1 for r in results if r['passed'])}/{len(results)} PASS")


if __name__ == "__main__":
    main()
