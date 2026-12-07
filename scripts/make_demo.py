"""Render the BlockerRadar demo video (<=5 min, no narration).

Long Tail pattern (PIL + ffmpeg): title/end cards and drawn Rovo-Chat
frames. Every word on screen is a VERBATIM transcript of a real run on
the demo site one-atlas-xsdh.atlassian.net, 7 Dec 2026 (re-test, FRESH
hardening, production swap test, demo take). Nothing is mocked up: the
numbers, issue keys, names and comment text are the agent's real answers.
The nudge preview text is the corrected one (2.4.0) captured in the
re-take; the posted comment is the comment that actually landed on BR-1.

Usage: python scripts/make_demo.py
Output: demo/blockerradar-demo.mp4 (frames in demo/frames/, gitignored).
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent

W, H = 1920, 1080
FPS = 10
BG = (13, 17, 23)
PANEL = (22, 27, 34)
PANEL_LINE = (48, 54, 61)
FG = (201, 209, 217)
WHITE = (240, 246, 252)
DIM = (139, 148, 158)
GREEN = (63, 185, 80)
ACCENT = (88, 166, 255)
BUBBLE = (37, 99, 235)
BAND = (22, 27, 34)
CARD = (246, 247, 249)
INK = (28, 35, 51)
MUTED = (91, 100, 120)

SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
SANS_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"

f_q = ImageFont.truetype(SANS, 30)
f_a = ImageFont.truetype(SANS, 30)
f_a_b = ImageFont.truetype(SANS_B, 30)
f_small = ImageFont.truetype(SANS, 26)
f_head = ImageFont.truetype(MONO, 20)
f_cap = ImageFont.truetype(SANS, 27)
f_title = ImageFont.truetype(SANS_B, 92)
f_sub = ImageFont.truetype(SANS, 34)
f_agent = ImageFont.truetype(SANS_B, 26)

# ---------------------------------------------------------------------------
# verbatim transcripts (real runs, 7 Dec 2026)
# ---------------------------------------------------------------------------
Q1 = "Which issues have gone quiet in project PLAT?"
A1 = [
    ("", "Found 50 stalled issues in project PLAT with no update for at "
          "least 7 days. The oldest issues have been quiet for over 5 years."),
    ("PLAT-31", "Marketing onboard assistant build — Mitch Davis — "
                 "In Progress (Critical) — quiet 1,936 days"),
    ("PLAT-2752", "Cloud infrastructure upgrade — Alana Grant — "
                   "In Progress (Critical) — quiet 1,825 days"),
    ("PLAT-2764", "Notifications upgrade for platform links — Alana Grant — "
                   "To Do (Critical) — quiet 1,825 days"),
    ("", "Alana Grant: 32 stalled issues · Mitch Davis: 18 stalled issues."),
]
CAP1 = "It finds work that went quiet — even work marked Critical."

Q2 = "What is the root blocker holding BR-1 up?"
A2 = [
    ("", "The root blocker for BR-1 is BR-3."),
    ("BR-3", "Gateway sandbox credentials expired · Rock Macro · "
              "To Do (Critical) · holding up 2 downstream issues."),
    ("", "Blocker chain: BR-1 is blocked by BR-2, which is blocked by BR-3."),
]
CAP2 = "It traces the blocker chain to the root blocker."

Q3 = "Give me a health check on the current sprint for project BR."
A3 = [
    ("", "The active sprint for project BR is BR Sprint 1. It is currently "
          "0% complete (0 of 4 issues done)."),
    ("", "Dec 7 – Dec 21, 2026 · 4 To Do, 0 In Progress, 0 Done."),
    ("", "Stalled items: none · Unassigned blockers: none · "
          "At-risk items: none."),
]
CAP3 = "Sprint health at a glance — before the stand-up."

Q4 = "Please nudge the owner of BR-1."
# Corrected preview (2.4.0) — verbatim from the re-take, accepted as honest:
# general terms, no quoted text, no invented name (the agent cannot know
# the assignee before invoking; the posted comment names Rock Macro).
PREVIEW = ("I will post a short check-in comment on BR-1, @-mentioning "
           "the assignee to ask for an update.")
POSTED = ("@Rock Macro  BlockerRadar check-in: this issue needs an update. "
          "Could someone post a short status update? If the work is waiting "
          "on another issue, linking it here with an \u201cis blocked by\u201d "
          "link will make the dependency visible to the team.")
CAP4 = "And it nudges the owner — only when you ask, only after you confirm."

# ---------------------------------------------------------------------------
# timeline
# ---------------------------------------------------------------------------
events = []  # (t, kind, data)
cap_intervals = []  # (start, end, text)
now = 0.0
_scene_start = 0.0


def card(dur, title, sub, small):
    global now
    events.append((now, "card", (now + dur, title, sub, small)))
    now += dur


def chat(dur, question, answer, preview=None, posted=None):
    global now
    events.append((now, "chat", (now + dur, question, answer, preview, posted)))
    now += dur


def caption(text):
    global _scene_start
    cap_intervals.append((_scene_start, now, text))
    _scene_start = now


card(5.0, "BlockerRadar",
     "A Jira Rovo agent that finds blocked and silently-stalled work",
     "Codegeist 2026 · Apps for Software Teams · Best Agents")
_scene_start = now

chat(26.0, Q1, A1)
caption(CAP1)

chat(24.0, Q2, A2)
caption(CAP2)

chat(20.0, Q3, A3)
caption(CAP3)

chat(32.0, Q4, [], preview=PREVIEW, posted=POSTED)
caption(CAP4)

card(8.0, "BlockerRadar",
     "github.com/lovelife7818-cyber/blockerradar",
     "Install it from the Devpost submission · Free to run · Stores nothing")
TOTAL = now
print(f"timeline: {TOTAL:.1f}s")
assert TOTAL <= 290, "demo must stay under 5 minutes"
assert PREVIEW != "REPLACE_WITH_RETAKE_PREVIEW", "fill in the re-take preview"

# ---------------------------------------------------------------------------
# rendering
# ---------------------------------------------------------------------------
events.sort(key=lambda e: e[0])
cards = [(t, d) for (t, k, d) in events if k == "card"]
chats = [(t, d) for (t, k, d) in events if k == "chat"]

frames_dir = ROOT / "demo" / "frames"
frames_dir.mkdir(parents=True, exist_ok=True)
n_frames = int(TOTAL * FPS) + 1


def wrap(text, font, max_w):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if ImageDraw.Draw(Image.new("RGB", (1, 1))).textlength(trial, font=font) <= max_w:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines or [""]


def caption_band(dr, t):
    cap_text = None
    for (start, end, text) in cap_intervals:
        if start <= t < end:
            cap_text = text
    if cap_text:
        dr.rectangle([(0, H - 108), (W, H)], fill=BAND)
        dr.line([(0, H - 108), (W, H - 108)], fill=ACCENT)
        cw = dr.textlength(cap_text, font=f_cap)
        dr.text(((W - cw) / 2, H - 72), cap_text, font=f_cap, fill=WHITE)


def draw_card(dr, title, sub, small):
    tw = dr.textlength(title, font=f_title)
    dr.text(((W - tw) / 2, 400), title, font=f_title, fill=WHITE)
    sw = dr.textlength(sub, font=f_sub)
    dr.text(((W - sw) / 2, 540), sub, font=f_sub, fill=FG)
    mw = dr.textlength(small, font=f_small)
    dr.text(((W - mw) / 2, 620), small, font=f_small, fill=DIM)


def draw_chat(dr, img, t, cstart, cend, question, answer, preview, posted):
    # header
    dr.text((48, 18), "Rovo Chat  —  BlockerRadar", font=f_head, fill=DIM)
    dr.line([(0, 52), (W, 52)], fill=PANEL_LINE)
    # user question bubble, right aligned
    q_lines = wrap(question, f_q, 1100)
    bw = max(dr.textlength(l, font=f_q) for l in q_lines) + 48
    bh = len(q_lines) * 44 + 28
    bx0, by0 = W - 48 - bw, 78
    dr.rounded_rectangle([bx0, by0, bx0 + bw, by0 + bh], radius=18, fill=BUBBLE)
    y = by0 + 16
    for l in q_lines:
        dr.text((bx0 + 24, y), l, font=f_q, fill=WHITE)
        y += 44
    # agent panel
    px0, py0, px1 = 48, by0 + bh + 28, W - 48
    dr.rounded_rectangle([px0, py0, px1, H - 150], radius=18,
                         outline=PANEL_LINE, fill=PANEL)
    dr.ellipse([px0 + 24, py0 + 22, px0 + 40, py0 + 38], fill=GREEN)
    dr.text((px0 + 54, py0 + 16), "BlockerRadar", font=f_agent, fill=WHITE)
    y = py0 + 62
    # reveal: answer appears 2.5s into the scene
    if t >= cstart + 2.5:
        if preview is not None:
            lines = wrap(preview, f_a, px1 - px0 - 96)
            for l in lines:
                dr.text((px0 + 48, y), l, font=f_a, fill=FG)
                y += 42
            y += 14
            if t >= cstart + 12:
                conf = ("✓ I have posted a nudge comment on BR-1. The comment "
                        "@-mentions the assignee, @Rock Macro, asking for a "
                        "status update.")
                for l in wrap(conf, f_a_b, px1 - px0 - 96):
                    dr.text((px0 + 48, y), l, font=f_a_b, fill=GREEN)
                    y += 42
                y += 14
            if t >= cstart + 14:
                # posted comment card
                cx0, cy0, cx1 = px0 + 48, y, px1 - 48
                clines = wrap(POSTED, f_a, cx1 - cx0 - 48)
                ch = len(clines) * 42 + 32
                dr.rounded_rectangle([cx0, cy0, cx1, cy0 + ch], radius=12,
                                     fill=CARD)
                cy = cy0 + 16
                for l in clines:
                    dr.text((cx0 + 24, cy), l, font=f_a, fill=INK)
                    cy += 42
        else:
            for (key, text) in answer:
                # NOTE: wrap() re-joins words with single spaces, so the
                # lead must use exactly one space after the key, and the
                # rest of the line is sliced by its length.
                lead = f"• {key} " if key else "•  "
                full = lead + text
                lines = wrap(full, f_a, px1 - px0 - 96)
                for li, l in enumerate(lines):
                    if key and li == 0:
                        prefix = f"• {key}"
                        dr.text((px0 + 48, y), prefix, font=f_a_b, fill=WHITE)
                        rest_x = (px0 + 48
                                  + dr.textlength(prefix, font=f_a_b)
                                  + dr.textlength(" ", font=f_a_b))
                        dr.text((rest_x, y), l[len(lead):], font=f_a, fill=FG)
                    else:
                        dr.text((px0 + 48, y), l, font=f_a, fill=FG)
                    y += 42
                y += 10


for fi in range(n_frames):
    t = fi / FPS
    img = Image.new("RGB", (W, H), BG)
    dr = ImageDraw.Draw(img)

    card_now = None
    for (ct, (cend, title, sub, small)) in cards:
        if ct <= t < cend:
            card_now = (title, sub, small)
    chat_now = None
    for (ct, (cend, q, a, pv, po)) in chats:
        if ct <= t < cend:
            chat_now = (ct, cend, q, a, pv, po)

    if card_now:
        draw_card(dr, *card_now)
    elif chat_now:
        draw_chat(dr, img, t, *chat_now)

    caption_band(dr, t)
    img.save(frames_dir / f"{fi:04d}.png")
    if fi % 200 == 0:
        print(f"frame {fi}/{n_frames}", flush=True)

out_mp4 = ROOT / "demo" / "blockerradar-demo.mp4"
subprocess.run(
    ["ffmpeg", "-y", "-framerate", str(FPS), "-i", str(frames_dir / "%04d.png"),
     "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30",
     "-movflags", "+faststart", str(out_mp4)],
    check=True, capture_output=True, text=True)
print("wrote", out_mp4, os.path.getsize(out_mp4), "bytes,", f"{TOTAL:.1f}s")
