"""Bonus take B4: red-flag safety demo (HIGH severity urgent banner).

Run: python scripts/record-take-b4.py (prod :3999 must be up)
"""
import os
import re
import sys
import importlib.util

_spec = importlib.util.spec_from_file_location(
    "rt", os.path.join(os.path.dirname(os.path.abspath(__file__)), "record-takes.py"))
rt = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(rt)

from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser, ctx, page = rt.new_context(p, "take-b4", [
        "seene mein dard hai aur saans nahi aa rahi",
        "haan",
    ])
    rt.login_as(page, "u-meena")
    page.goto(rt.BASE + "/", wait_until="networkidle")
    page.get_by_role("button", name=re.compile(r"Tap the mic", re.I)).first.click()
    # the urgent banner lives on the case page; here we just queue the HIGH case
    try:
        page.wait_for_function(
            "document.querySelector('main').innerText.toLowerCase().includes('queued')",
            timeout=9000,
        )
    except Exception:
        page.get_by_role("button", name=re.compile(r"Yes, correct", re.I)).click()
        page.wait_for_function(
            "document.querySelector('main').innerText.toLowerCase().includes('queued')",
            timeout=15000,
        )
    page.wait_for_timeout(3000)
    body = page.inner_text("main")
    m = re.search(r"case-[0-9a-f]{8}", body)
    assert m, "no case id"
    print("TAKE-B4 queued:", m.group(0))
    # the urgent banner lives on the case page — go show it
    page.goto(f"{rt.BASE}/case/{m.group(0)}", wait_until="networkidle")
    page.wait_for_timeout(2500)
    page.wait_for_function(
        "document.querySelector('main').innerText.includes('Serious symptoms')",
        timeout=15000,
    )
    page.wait_for_timeout(4000)  # beat: red banner readable
    print("TAKE-B4 ok")
    ctx.close()
    browser.close()

# rename newest playwright webm -> take-b4.webm
takes_dir = os.path.join(os.path.dirname(rt.HERE), "videos", "assets", "takes")
cands = [f for f in os.listdir(takes_dir) if f.startswith("page@")]
src = max((os.path.join(takes_dir, f) for f in cands), key=os.path.getmtime)
dst = os.path.join(takes_dir, "take-b4.webm")
if os.path.exists(dst):
    os.remove(dst)
os.rename(src, dst)
print("saved", dst)
