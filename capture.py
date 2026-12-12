#!/usr/bin/env python3
"""Playwright QA + screenshot capture for Hedgewick Clockgarden.
Serves game/ locally, asserts state progression via window.__gameState,
fails on any console/page error, writes screenshots/ from shots.json."""
import functools
import http.server
import json
import pathlib
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent
PORT = 8931


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT / "game"))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main():
    httpd = serve()
    errors = []
    shots = json.loads((ROOT / "shots.json").read_text())
    with sync_playwright() as pw:
        exe = pathlib.Path.home() / ".cache/ms-playwright/chromium-1259/chrome-linux64/chrome"
        browser = pw.chromium.launch(executable_path=str(exe) if exe.exists() else None)
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        # Playability: title -> playing -> movement changes state.
        page.goto(f"http://127.0.0.1:{PORT}/index.html?seed=7")
        page.wait_for_timeout(600)
        s0 = page.evaluate("window.__gameState()")
        assert s0["state"] == "title", s0
        page.keyboard.press("Enter")
        page.wait_for_timeout(300)
        s1 = page.evaluate("window.__gameState()")
        assert s1["state"] == "playing", s1
        for key in ["ArrowRight", "ArrowUp", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowUp"]:
            page.keyboard.down(key)
            page.wait_for_timeout(450)
            page.keyboard.up(key)
        page.keyboard.press("KeyC")
        page.wait_for_timeout(400)
        s2 = page.evaluate("window.__gameState()")
        print("state title->playing:", s1)
        print("state after keys:", s2)
        assert s2["steps"] > 0, "player did not move"
        assert s2["explored"] > 10, "map did not fill"
        # Screenshots: real renders of deterministic scenes.
        for shot in shots:
            page.goto(f"http://127.0.0.1:{PORT}/index.html{shot['query']}")
            page.wait_for_timeout(900)
            out = ROOT / "screenshots" / shot["name"]
            page.screenshot(path=str(out), type="jpeg", quality=82)
            print(shot["name"], out.stat().st_size, "bytes", page.evaluate("window.__gameState()"))
        browser.close()
    httpd.shutdown()
    assert not errors, f"console/page errors: {errors}"
    print("PLAYWRIGHT OK: 0 console errors, playable, 4 screenshots")


if __name__ == "__main__":
    main()
