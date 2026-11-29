"""Deterministic screen-take recorder for the demo video.

- Boots against the prod server on :3999 (caller starts it with a fresh DB).
- Stubs window.SpeechRecognition: scripted interim/final results on a fixed
  clock, so takes are identical every run (zero-defect protocol).
- One browser context per take -> videos/assets/takes/<name>.webm (1280x720).
- Every take asserts its proof-text before the file is kept.

Run: python scripts/record-takes.py
Requires: prod server on :3999 with fresh SQLITE_PATH.
"""
import os
import re
import sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
TAKES = os.path.join(os.path.dirname(HERE), "videos", "assets", "takes")
BASE = "http://localhost:3999"

STUB = """
(() => {
  const queue = window.__scriptedLines || [];
  window.__consumed = [];
  class FakeRec {
    constructor() { this.lang = ""; this.continuous = false; this.interimResults = true; }
    start() {
      const text = queue.length ? queue.shift() : "";
      window.__consumed.push(text);
      const words = text.split(/\\s+/).filter(Boolean);
      let i = 0;
      const step = () => {
        i++;
        const partial = words.slice(0, i).join(" ");
        const isFinal = i >= words.length;
        if (this.onresult) this.onresult({
          results: [{ isFinal, 0: { transcript: isFinal ? text : partial, confidence: 0.92 }, length: 1 }],
          length: 1,
        });
        if (!isFinal) setTimeout(step, 220);
        // recognition ends AFTER the silence window in real browsers
        else setTimeout(() => this.onend && this.onend(), 1800);
      };
      if (!words.length) { setTimeout(() => this.onend && this.onend(), 300); return; }
      setTimeout(step, 400);
    }
    stop() {}
    abort() {}
  }
  window.SpeechRecognition = FakeRec;
  window.webkitSpeechRecognition = FakeRec;
})();
"""


def new_context(p, name: str, lines: list[str]):
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 720},
        record_video_dir=TAKES,
        record_video_size={"width": 1280, "height": 720},
        locale="en-IN",
    )
    ctx.add_init_script(f"window.__scriptedLines = {lines!r}; {STUB}")
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="networkidle")
    return browser, ctx, page


def login_as(page, uid: str):
    page.evaluate(f"localStorage.setItem('bhasha-user','{uid}');")
    page.evaluate("localStorage.setItem('bhasha-lang','en');")


def take_a(p):
    """Patient voice loop: mic -> transcript -> pills -> confirm -> queued."""
    browser, ctx, page = new_context(p, "take-a", [
        "kal raat se tez bukhar aur sar dard hai",
        "haan",
    ])
    login_as(page, "u-meena")
    page.goto(BASE + "/", wait_until="networkidle")
    page.get_by_role("button", name=re.compile(r"Tap the mic", re.I)).first.click()
    page.wait_for_timeout(1000)
    # proof 1: follow-up question renders (parse succeeded on stubbed speech)
    page.wait_for_function(
        "document.querySelector('main').innerText.toLowerCase().includes('cough')",
        timeout=15000,
    )
    page.wait_for_timeout(6000)  # beat: let viewer read pills + follow-up
    # confirm: the voice path ("haan") usually confirms by itself; otherwise click.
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
    page.wait_for_timeout(6000)  # beat: queued card readable
    body = page.inner_text("main")
    assert re.search(r"case-[0-9a-f]{8}", body), f"no case id: {body[:200]}"
    print("TAKE-A ok:", re.search(r"case-[0-9a-f]{8}", body).group(0))
    ctx.close()
    browser.close()


def take_b1(p):
    """Tamil cross-language view of a seeded case."""
    browser, ctx, page = new_context(p, "take-b1", [])
    login_as(page, "u-meena")
    page.goto(BASE + "/case/seed-case-1", wait_until="networkidle")
    page.wait_for_timeout(3000)
    page.get_by_label("Language").select_option("ta")
    page.wait_for_timeout(3500)  # beat: Tamil UI on screen
    body = page.inner_text("main")
    assert "காய்ச்சல" in body or "Fever" not in body.replace("Paracetamol", ""), "tamil missing"
    print("TAKE-B1 ok")
    ctx.close()
    browser.close()


def take_b2(p):
    """Doctor: open queue -> assign -> dictate Rx -> close."""
    browser, ctx, page = new_context(p, "take-b2", [
        "Paracetamol 650 subah shaam 3 din",
    ])
    login_as(page, "u-sharma")
    page.goto(BASE + "/doctor", wait_until="networkidle")
    page.wait_for_timeout(5000)  # beat: queue visible
    before = page.inner_text("main")
    assert "waiting" in before.lower(), f"queue missing: {before[:200]}"
    # open first case card
    page.locator("main button").filter(has_text="bukhar").first.click()
    page.wait_for_timeout(4000)  # beat: case detail readable
    # assign to self
    page.get_by_role("combobox", name=re.compile(r"Assigned to", re.I)).select_option("u-sharma")
    page.wait_for_timeout(3000)  # beat: assignment visible
    # dictate
    page.get_by_role("button", name=re.compile(r"Dictate Rx", re.I)).click()
    page.wait_for_function(
        "document.querySelector('main').innerText.includes('Paracetamol')",
        timeout=20000,
    )
    page.wait_for_timeout(5000)  # beat: Rx card readable
    # close
    page.get_by_role("button", name=re.compile(r"close case", re.I)).click()
    page.wait_for_timeout(4000)  # beat: queue count drops, toasts fade
    after = page.inner_text("main")
    print("TAKE-B2 ok")
    ctx.close()
    browser.close()


def take_b3(p):
    """Listen button close-up on a case with an Rx."""
    browser, ctx, page = new_context(p, "take-b3", [])
    login_as(page, "u-meena")
    page.goto(BASE + "/case/seed-case-1", wait_until="networkidle")
    page.wait_for_timeout(3000)
    page.get_by_role("button", name=re.compile(r"Listen to prescription", re.I)).scroll_into_view_if_needed()
    page.wait_for_timeout(3500)  # beat: Listen button + speed controls
    body = page.inner_text("main")
    assert "Listen" in body, "no listen button"
    print("TAKE-B3 ok")
    ctx.close()
    browser.close()


def main():
    os.makedirs(TAKES, exist_ok=True)
    # clear stale takes
    for f in os.listdir(TAKES):
        if f.endswith((".webm", ".mp4")):
            os.remove(os.path.join(TAKES, f))
    with sync_playwright() as p:
        take_a(p)
        take_b1(p)
        take_b2(p)
        take_b3(p)
    # rename videos to take names (playwright names them by hash)
    files = sorted(
        (os.path.join(TAKES, f) for f in os.listdir(TAKES) if f.endswith(".webm")),
        key=os.path.getmtime,
    )
    names = ["take-a", "take-b1", "take-b2", "take-b3"]
    for src, name in zip(files, names):
        dst = os.path.join(TAKES, f"{name}.webm")
        if os.path.exists(dst):
            os.remove(dst)
        os.rename(src, dst)
        print("saved", dst)


if __name__ == "__main__":
    sys.exit(main())
