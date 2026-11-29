"""Take D: one-tap role sign-in — login as doctor, land in queue.

Run: python scripts/record-take-d.py (prod :3999 must be up)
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
    browser, ctx, page = rt.new_context(p, "take-d", [])
    page.goto(rt.BASE + "/login", wait_until="networkidle")
    page.wait_for_timeout(3500)  # beat: role cards visible
    page.get_by_role("button", name="Continue", exact=True).first.click()
    page.wait_for_timeout(5000)  # beat: queue lands
    body = page.inner_text("main")
    assert "waiting" in body.lower() or "Queue" in body, f"no queue: {body[:200]}"
    print("TAKE-D ok")
    ctx.close()
    browser.close()

takes_dir = os.path.join(os.path.dirname(rt.HERE), "videos", "assets", "takes")
cands = [f for f in os.listdir(takes_dir) if f.startswith("page@")]
src = max((os.path.join(takes_dir, f) for f in cands), key=os.path.getmtime)
dst = os.path.join(takes_dir, "take-d.webm")
if os.path.exists(dst):
    os.remove(dst)
os.rename(src, dst)
print("saved", dst)
