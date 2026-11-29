"""Take C1: stack/Wispr proof — /api/flags JSON + offline KeyBadge close-up.

Run: python scripts/record-take-c1.py (prod :3999 must be up)
"""
import os
import re
import importlib.util

_spec = importlib.util.spec_from_file_location(
    "rt", os.path.join(os.path.dirname(os.path.abspath(__file__)), "record-takes.py"))
rt = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(rt)
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser, ctx, page = rt.new_context(p, "take-c1", [])
    rt.login_as(page, "u-meena")
    # flags JSON, slow scroll read
    page.goto(rt.BASE + "/api/flags", wait_until="networkidle")
    page.wait_for_timeout(5000)
    body = page.inner_text("body")
    assert "browser" in body, f"no flags: {body[:200]}"
    print("C1 flags ok")
    # KeyBadge close-up on a case page
    page.goto(f"{rt.BASE}/case/seed-case-1", wait_until="networkidle")
    page.wait_for_timeout(3000)
    badge = page.get_by_text(re.compile(r"Offline mode", re.I)).first
    badge.scroll_into_view_if_needed()
    page.wait_for_timeout(6000)  # beat: badge readable
    print("C1 badge ok")
    ctx.close()
    browser.close()

takes_dir = os.path.join(os.path.dirname(rt.HERE), "videos", "assets", "takes")
cands = [f for f in os.listdir(takes_dir) if f.startswith("page@")]
src = max((os.path.join(takes_dir, f) for f in cands), key=os.path.getmtime)
dst = os.path.join(takes_dir, "take-c1.webm")
if os.path.exists(dst):
    os.remove(dst)
os.rename(src, dst)
print("saved", dst)
