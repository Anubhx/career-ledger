#!/usr/bin/env python3
"""Capture portfolio screenshots and a Loom-style zoom-on-click demo GIF."""

from __future__ import annotations

import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import Page, sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[1]
MEDIA_DIR = REPO_ROOT / "docs" / "media"
BASE_URL = "http://127.0.0.1:3000"

VW, VH = 1440, 900
OUT_W, OUT_H = 1280, 800


def _ease_in_out(t: float) -> float:
    return t * t * (3.0 - 2.0 * t)


def _draw_cursor(img: Image.Image, x: float, y: float, ripple: float = 0.0) -> Image.Image:
    frame = img.copy().convert("RGBA")
    overlay = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    if ripple > 0.0:
        r = 10 + ripple * 28
        alpha = int(200 * (1.0 - ripple))
        draw.ellipse(
            [x - r, y - r, x + r, y + r],
            outline=(44, 74, 86, alpha),
            width=4,
        )

    # Clean dark pointer with white border
    pts = [
        (x, y),
        (x, y + 22),
        (x + 6, y + 17),
        (x + 11, y + 27),
        (x + 15, y + 25),
        (x + 10, y + 15),
        (x + 17, y + 14),
    ]
    draw.polygon(pts, fill=(27, 30, 28, 255), outline=(255, 255, 255, 255))
    return Image.alpha_composite(frame, overlay).convert("RGB")


def _render_zoom_frame(
    base_img: Image.Image,
    cx: float,
    cy: float,
    zoom: float,
    cursor_x: float,
    cursor_y: float,
    ripple: float = 0.0,
) -> Image.Image:
    with_cursor = _draw_cursor(base_img, cursor_x, cursor_y, ripple=ripple)
    if zoom <= 1.001:
        return with_cursor.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)

    crop_w = VW / zoom
    crop_h = VH / zoom
    left = max(0.0, min(VW - crop_w, cx - crop_w / 2.0))
    top = max(0.0, min(VH - crop_h, cy - crop_h / 2.0))
    cropped = with_cursor.crop((left, top, left + crop_w, top + crop_h))
    return cropped.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)


def _click_center(page: Page, selector: str) -> tuple[float, float]:
    box = page.locator(selector).first.bounding_box()
    if box is None:
        return (VW / 2.0, VH / 2.0)
    return (box["x"] + box["width"] / 2.0, box["y"] + box["height"] / 2.0)


def main() -> None:
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    frames: list[Image.Image] = []

    def add_scene(
        before_img: Image.Image,
        after_img: Image.Image,
        start_xy: tuple[float, float],
        target_xy: tuple[float, float],
        zoom_level: float = 1.45,
    ) -> None:
        # 1. Move cursor smoothly to target (8 frames)
        for i in range(8):
            t = _ease_in_out(i / 7.0)
            cx = start_xy[0] + (target_xy[0] - start_xy[0]) * t
            cy = start_xy[1] + (target_xy[1] - start_xy[1]) * t
            frames.append(_render_zoom_frame(before_img, target_xy[0], target_xy[1], 1.0, cx, cy))

        # 2. Click ripple + zoom in (10 frames)
        for i in range(10):
            t = _ease_in_out(i / 9.0)
            z = 1.0 + (zoom_level - 1.0) * t
            rip = min(1.0, i / 5.0)
            img = before_img if i < 2 else after_img
            frames.append(
                _render_zoom_frame(img, target_xy[0], target_xy[1], z, target_xy[0], target_xy[1], ripple=rip)
            )

        # 3. Hold zoomed-in view so viewer can read details (16 frames)
        for _ in range(16):
            frames.append(
                _render_zoom_frame(after_img, target_xy[0], target_xy[1], zoom_level, target_xy[0], target_xy[1])
            )

        # 4. Smooth zoom back out (8 frames)
        for i in range(8):
            t = _ease_in_out(i / 7.0)
            z = zoom_level - (zoom_level - 1.0) * t
            frames.append(
                _render_zoom_frame(after_img, target_xy[0], target_xy[1], z, target_xy[0], target_xy[1])
            )

    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                viewport={"width": VW, "height": VH},
                color_scheme="light",
            )
            page = context.new_page()

            # Scene 1: Career Library
            page.goto(f"{BASE_URL}/career", wait_until="networkidle")
            page.wait_for_timeout(400)
            p1_before = tmp / "s1_before.png"
            page.screenshot(path=str(p1_before))
            row_sel = "tbody tr"
            tx, ty = _click_center(page, row_sel)
            page.locator(row_sel).first.click()
            page.wait_for_timeout(400)
            p1_after = MEDIA_DIR / "01-career-library.png"
            page.screenshot(path=str(p1_after))
            add_scene(
                Image.open(p1_before),
                Image.open(p1_after),
                (720, 120),
                (tx, ty),
                zoom_level=1.42,
            )

            # Scene 2: Role Profiles
            page.goto(f"{BASE_URL}/profiles", wait_until="networkidle")
            page.wait_for_timeout(400)
            p2_before = tmp / "s2_before.png"
            page.screenshot(path=str(p2_before))
            ai_btn = 'aside[aria-label="Role variants"] button:has-text("AI & FDE")'
            tx2, ty2 = _click_center(page, ai_btn)
            page.locator(ai_btn).click()
            page.wait_for_timeout(400)
            p2_after = MEDIA_DIR / "02-role-profiles.png"
            page.screenshot(path=str(p2_after))
            add_scene(
                Image.open(p2_before),
                Image.open(p2_after),
                (tx, ty),
                (tx2, ty2),
                zoom_level=1.42,
            )

            # Scene 3: Resume Studio
            page.goto(f"{BASE_URL}/resumes", wait_until="networkidle")
            page.wait_for_timeout(400)
            page.locator("#jd-input").fill(
                "Role: AI Product Engineer\nLocation: Remote\nRequirements:\n- Python\n- FastAPI\n- TypeScript\n- React\n- SQLite\n- Playwright"
            )
            p3_before = tmp / "s3_before.png"
            page.screenshot(path=str(p3_before))
            gen_btn = 'button:has-text("Generate resume")'
            tx3, ty3 = _click_center(page, gen_btn)
            page.locator(gen_btn).click()
            page.wait_for_selector("text=Claim validator", timeout=20000)
            page.wait_for_timeout(500)
            p3_after = MEDIA_DIR / "03-resume-studio.png"
            page.screenshot(path=str(p3_after))
            add_scene(
                Image.open(p3_before),
                Image.open(p3_after),
                (tx2, ty2),
                (1120, 260),
                zoom_level=1.45,
            )

            # Scene 4: Job Inbox + Explainable Match
            page.goto(f"{BASE_URL}/jobs", wait_until="networkidle")
            page.wait_for_timeout(400)
            p4_before = tmp / "s4_before.png"
            page.screenshot(path=str(p4_before))
            job_row = "tbody tr"
            tx4, ty4 = _click_center(page, job_row)
            page.locator(job_row).first.click()
            page.wait_for_selector("text=Matched evidence", timeout=10000)
            page.wait_for_timeout(400)
            p4_after = MEDIA_DIR / "04-job-inbox.png"
            page.screenshot(path=str(p4_after))
            add_scene(
                Image.open(p4_before),
                Image.open(p4_after),
                (tx3, ty3),
                (1200, 420),
                zoom_level=1.45,
            )

            # Scene 5: Application Desk + Approval Gate
            page.goto(f"{BASE_URL}/apps", wait_until="networkidle")
            page.wait_for_timeout(400)
            p5_before = tmp / "s5_before.png"
            page.screenshot(path=str(p5_before))
            app_btn = 'button:has-text("Approve answer")'
            tx5, ty5 = _click_center(page, app_btn)
            page.locator(app_btn).first.click()
            page.wait_for_timeout(400)
            p5_after = MEDIA_DIR / "05-application-desk.png"
            page.screenshot(path=str(p5_after))
            add_scene(
                Image.open(p5_before),
                Image.open(p5_after),
                (tx4, ty4),
                (1220, 320),
                zoom_level=1.45,
            )

            browser.close()

        # Save PNG frames and encode high-quality Loom-like GIF via ffmpeg palettegen/paletteuse
        frames_dir = tmp / "frames"
        frames_dir.mkdir(parents=True, exist_ok=True)
        for idx, frame in enumerate(frames):
            frame.save(frames_dir / f"frame_{idx:04d}.png")

        gif_out = MEDIA_DIR / "career-ledger-demo.gif"
        ffmpeg_bin = shutil.which("ffmpeg")
        if ffmpeg_bin:
            palette_path = tmp / "palette.png"
            subprocess.run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-framerate",
                    "14",
                    "-i",
                    str(frames_dir / "frame_%04d.png"),
                    "-vf",
                    "palettegen=stats_mode=diff",
                    str(palette_path),
                ],
                check=True,
                capture_output=True,
            )
            subprocess.run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-framerate",
                    "14",
                    "-i",
                    str(frames_dir / "frame_%04d.png"),
                    "-i",
                    str(palette_path),
                    "-lavfi",
                    "paletteuse=dither=bayer:bayer_scale=3",
                    str(gif_out),
                ],
                check=True,
                capture_output=True,
            )
        else:
            frames[0].save(
                gif_out,
                save_all=True,
                append_images=frames[1:],
                duration=70,
                loop=0,
            )
        print(f"Captured 5 screenshots and {len(frames)}-frame GIF at {gif_out}")


if __name__ == "__main__":
    main()
