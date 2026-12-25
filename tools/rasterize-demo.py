#!/usr/bin/env python3
"""Rasterize the recorded SkyPop Booth demo frames and synthesize audio.

Reads video/frames.jsonl + video/tones.json produced by
tools/record-demo.js (which executes the real game code from
index.html against a recording Canvas stub), renders each frame with
PIL, burns English captions, writes raw RGB frames to stdout for
ffmpeg, and writes video/demo-audio.wav from the game's own tones.

This is an offline render of the real game code, not a screen
recording. Usage:
  python3 tools/rasterize-demo.py --frames | ffmpeg ... -i - ...
  python3 tools/rasterize-demo.py --audio
  python3 tools/rasterize-demo.py --stills   # PNG screenshots
"""
import colorsys
import json
import math
import os
import re
import struct
import sys
import wave

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), "..")
W, H = 960, 540
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
_font_cache = {}


def font(size, bold=True):
    key = (int(size), bold)
    if key not in _font_cache:
        _font_cache[key] = ImageFont.truetype(FONT_BOLD if bold else FONT_REG, int(size))
    return _font_cache[key]


def parse_color(value, alpha=1.0):
    if isinstance(value, dict):
        return None  # gradient, handled separately
    v = str(value).strip()
    if v.startswith("#"):
        h = v[1:]
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
        return (r, g, b, int(255 * alpha))
    m = re.match(r"rgba?\(([^)]+)\)", v)
    if m:
        parts = [p.strip() for p in m.group(1).split(",")]
        r, g, b = (int(float(parts[i])) for i in range(3))
        a = float(parts[3]) if len(parts) > 3 else 1.0
        return (r, g, b, int(255 * a * alpha))
    m = re.match(r"hsl\(([\d.]+)[ ,]+([\d.]+)%[ ,]+([\d.]+)%\)", v)
    if m:
        h, s, l = float(m.group(1)) / 360, float(m.group(2)) / 100, float(m.group(3)) / 100
        r, g, b = colorsys.hls_to_rgb(h, l, s)
        return (int(r * 255), int(g * 255), int(b * 255), int(255 * alpha))
    named = {"white": (255, 255, 255), "black": (0, 0, 0), "transparent": (0, 0, 0)}
    if v in named:
        r, g, b = named[v]
        return (r, g, b, 0 if v == "transparent" else int(255 * alpha))
    return (255, 0, 255, int(255 * alpha))


def lerp_color(c1, c2, t):
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(4))


def gradient_color_at(style, x, y, alpha):
    stops = [(o, parse_color(c, alpha)) for o, c in style["stops"]]
    if style["gradient"] == "linear":
        x0, y0, x1, y1 = style["coords"]
        dx, dy = x1 - x0, y1 - y0
        denom = dx * dx + dy * dy or 1
        t = ((x - x0) * dx + (y - y0) * dy) / denom
    else:
        x0, y0, r0, x1, y1, r1 = style["coords"]
        d = math.hypot(x - x1, y - y1)
        t = (d - r0) / max(1.0, r1 - r0)
    t = max(0.0, min(1.0, t))
    for i in range(len(stops) - 1):
        o1, c1 = stops[i]
        o2, c2 = stops[i + 1]
        if o1 <= t <= o2:
            return lerp_color(c1, c2, 0 if o2 == o1 else (t - o1) / (o2 - o1))
    return stops[-1][1]


class Rasterizer:
    def __init__(self):
        self.img = Image.new("RGBA", (W, H), (0, 0, 0, 255))
        self.path = []          # list of subpaths, each a list of points
        self.current = None
        self.transform = (0.0, 0.0, 1.0, 1.0)  # tx, ty, sx, sy
        self.stack = []

    def pt(self, x, y):
        tx, ty, sx, sy = self.transform
        return (x * sx + tx, y * sy + ty)

    def overlay(self):
        return Image.new("RGBA", (W, H), (0, 0, 0, 0))

    def composite(self, layer):
        self.img = Image.alpha_composite(self.img, layer)

    def fill_path(self, style, alpha):
        polys = [p for p in self.path if len(p) >= 3]
        if not polys:
            return
        if isinstance(style, dict):
            import numpy as np
            mask = Image.new("L", (W, H), 0)
            md = ImageDraw.Draw(mask)
            for poly in polys:
                md.polygon(poly, fill=255)
            xs = [p[0] for poly in polys for p in poly]
            ys = [p[1] for poly in polys for p in poly]
            x0, x1 = max(0, int(min(xs))), min(W, int(max(xs)) + 1)
            y0, y1 = max(0, int(min(ys))), min(H, int(max(ys)) + 1)
            if x1 <= x0 or y1 <= y0:
                return
            gx, gy = np.meshgrid(np.arange(x0, x1, dtype=np.float32),
                                 np.arange(y0, y1, dtype=np.float32))
            if style["gradient"] == "linear":
                cx0, cy0, cx1, cy1 = style["coords"]
                dx, dy = cx1 - cx0, cy1 - cy0
                t = ((gx - cx0) * dx + (gy - cy0) * dy) / (dx * dx + dy * dy or 1)
            else:
                cx0, cy0, r0, cx1, cy1, r1 = style["coords"]
                t = (np.hypot(gx - cx1, gy - cy1) - r0) / max(1.0, r1 - r0)
            t = np.clip(t, 0.0, 1.0)
            stops = [(o, parse_color(c, alpha)) for o, c in style["stops"]]
            offsets = np.array([o for o, _ in stops], dtype=np.float32)
            rgba = np.zeros((y1 - y0, x1 - x0, 4), dtype=np.uint8)
            for ch in range(4):
                vals = np.array([c[ch] for _, c in stops], dtype=np.float32)
                rgba[..., ch] = np.interp(t, offsets, vals).astype(np.uint8)
            m = np.asarray(mask)[y0:y1, x0:x1] > 0
            rgba[~m] = 0
            layer = self.overlay()
            layer.paste(Image.fromarray(rgba, "RGBA"), (x0, y0))
            self.composite(layer)
        else:
            layer = self.overlay()
            d = ImageDraw.Draw(layer)
            color = parse_color(style, alpha)
            for poly in polys:
                d.polygon(poly, fill=color)
            self.composite(layer)

    def stroke_path(self, style, width, alpha):
        layer = self.overlay()
        d = ImageDraw.Draw(layer)
        color = parse_color(style, alpha) if not isinstance(style, dict) else (255, 255, 255, 255)
        for poly in self.path:
            if len(poly) >= 2:
                d.line(poly + [poly[0]], fill=color, width=max(1, int(width)), joint="curve")
        self.composite(layer)

    def apply(self, op):
        name, args = op["op"], op["args"]
        if name == "save":
            self.stack.append(self.transform)
        elif name == "restore":
            if self.stack:
                self.transform = self.stack.pop()
        elif name == "translate":
            tx, ty, sx, sy = self.transform
            self.transform = (tx + args[0] * sx, ty + args[1] * sy, sx, sy)
        elif name == "scale":
            tx, ty, sx, sy = self.transform
            self.transform = (tx, ty, sx * args[0], sy * args[1])
        elif name == "beginPath":
            self.path = []
            self.current = None
        elif name == "moveTo":
            self.current = [self.pt(args[0], args[1])]
            self.path.append(self.current)
        elif name == "lineTo":
            if self.current is None:
                self.current = []
                self.path.append(self.current)
            self.current.append(self.pt(args[0], args[1]))
        elif name == "arcTo":
            # Proper tangent-arc construction in untransformed space.
            x1, y1, x2, y2, r = args
            tx, ty, sx, sy = self.transform
            start = self.current[-1] if self.current else self.pt(x1, y1)
            p0 = ((start[0] - tx) / sx, (start[1] - ty) / sy)
            if self.current is None:
                self.current = []
                self.path.append(self.current)
            v1 = (p0[0] - x1, p0[1] - y1)
            v2 = (x2 - x1, y2 - y1)
            l1 = math.hypot(*v1) or 1
            l2 = math.hypot(*v2) or 1
            u1 = (v1[0] / l1, v1[1] / l1)
            u2 = (v2[0] / l2, v2[1] / l2)
            cosang = max(-1.0, min(1.0, u1[0] * u2[0] + u1[1] * u2[1]))
            ang = math.acos(cosang)
            if ang < 1e-6 or r <= 0:
                self.current.append(self.pt(x1, y1))
            else:
                dist = r / math.tan(ang / 2)
                t1 = (x1 + u1[0] * dist, y1 + u1[1] * dist)
                t2 = (x1 + u2[0] * dist, y1 + u2[1] * dist)
                # Centre lies along the angle bisector.
                bis = (u1[0] + u2[0], u1[1] + u2[1])
                bl = math.hypot(*bis) or 1
                cdist = r / math.sin(ang / 2)
                centre = (x1 + bis[0] / bl * cdist, y1 + bis[1] / bl * cdist)
                a1 = math.atan2(t1[1] - centre[1], t1[0] - centre[0])
                a2 = math.atan2(t2[1] - centre[1], t2[0] - centre[0])
                # Sweep the short way from a1 to a2.
                while a2 - a1 > math.pi:
                    a2 -= 2 * math.pi
                while a2 - a1 < -math.pi:
                    a2 += 2 * math.pi
                self.current.append(self.pt(*t1))
                for i in range(1, 13):
                    a = a1 + (a2 - a1) * i / 12
                    self.current.append(self.pt(centre[0] + r * math.cos(a),
                                                centre[1] + r * math.sin(a)))
        elif name in ("arc", "ellipse"):
            if name == "arc":
                cx, cy, r, a0, a1 = args[:5]
                rx = ry = r
                rot = 0.0
            else:
                cx, cy, rx, ry, rot, a0, a1 = args[:7]
            pts = []
            steps = 48
            for i in range(steps + 1):
                a = a0 + (a1 - a0) * i / steps
                ex, ey = rx * math.cos(a), ry * math.sin(a)
                x = cx + ex * math.cos(rot) - ey * math.sin(rot)
                y = cy + ex * math.sin(rot) + ey * math.cos(rot)
                pts.append(self.pt(x, y))
            self.path.append(pts)
            self.current = pts
        elif name == "closePath":
            pass
        elif name == "fill":
            self.fill_path(op.get("fillStyle"), op.get("alpha", 1))
        elif name == "stroke":
            self.stroke_path(op.get("strokeStyle"), op.get("lineWidth", 1), op.get("alpha", 1))
        elif name == "fillRect":
            x, y, w, h = args
            p1, p2 = self.pt(x, y), self.pt(x + w, y + h)
            saved = self.path
            self.path = [[p1, (p2[0], p1[1]), p2, (p1[0], p2[1])]]
            self.fill_path(op.get("fillStyle"), op.get("alpha", 1))
            self.path = saved
        elif name == "fillText":
            text, x, y = args[0], args[1], args[2]
            m = re.search(r"(\d+(?:\.\d+)?)px", op.get("font", ""))
            size = float(m.group(1)) if m else 16
            weight = op.get("font", "").split()[0]
            bold = weight.isdigit() and int(weight) >= 600
            f = font(size, bold)
            layer = self.overlay()
            d = ImageDraw.Draw(layer)
            anchor_x = {"center": "m", "right": "r", "left": "l"}.get(op.get("textAlign"), "l")
            anchor = anchor_x + "m"  # textBaseline is middle in this game
            d.text(self.pt(x, y), str(text), font=f,
                   fill=parse_color(op.get("fillStyle"), op.get("alpha", 1)),
                   anchor=anchor)
            self.composite(layer)


CAPTIONS = [
    (0.0, 5.0, "SkyPop Booth — attract mode: it explains itself to passers-by"),
    (5.0, 10.0, "One click starts. No tutorial, targets already on screen"),
    (10.0, 24.0, "Pop orbs, build the combo — golden orbs are worth triple"),
    (24.0, 30.0, "A miss breaks the combo"),
    (30.0, 50.0, "Orbs spawn faster, move faster, and shrink as time runs down"),
    (50.0, 65.0, "Last seconds: full speed, combo bonus on every pop"),
    (65.0, 72.0, "Score screen + local leaderboard (top 10, no backend)"),
    (72.0, 78.0, "One click = clean reset for the next player"),
    (78.0, 82.1, "Reset booth returns to attract mode. One HTML file, works offline"),
]


def draw_caption(img, t):
    text = next((c for a, b, c in CAPTIONS if a <= t < b), None)
    if not text:
        return img
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    f = font(21, True)
    bbox = d.textbbox((0, 0), text, font=f)
    tw = bbox[2] - bbox[0]
    x0 = (W - tw) // 2 - 16
    d.rounded_rectangle([x0, H - 52, x0 + tw + 32, H - 12], radius=12,
                        fill=(4, 20, 38, 205))
    d.text((W // 2, H - 32), text, font=f, fill=(255, 255, 255, 255), anchor="mm")
    return Image.alpha_composite(img, layer)


def draw_cursor(img, cursor):
    if not cursor:
        return img
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x, y, age = cursor["x"], cursor["y"], cursor["age"]
    r = 10 + age * 46
    a = max(0, int(220 * (1 - age)))
    d.ellipse([x - r, y - r, x + r, y + r], outline=(255, 255, 255, a), width=3)
    d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(255, 255, 255, 235),
              outline=(4, 20, 38, 255), width=2)
    return Image.alpha_composite(img, layer)


def load_frames():
    path = os.path.join(ROOT, "video", "frames.jsonl")
    with open(path) as fh:
        for line in fh:
            yield json.loads(line)


def render_frame(frame):
    r = Rasterizer()
    for op in frame["ops"]:
        r.apply(op)
    img = draw_cursor(r.img, frame.get("cursor"))
    img = draw_caption(img, frame["frame"] / 30)
    return img.convert("RGB")


def cmd_frames():
    out = sys.stdout.buffer
    for frame in load_frames():
        out.write(render_frame(frame).tobytes())
    out.flush()


def cmd_stills():
    wanted = {2.5: "screenshot-attract.png", 14.0: "screenshot-gameplay.png",
              45.0: "screenshot-combo.png", 62.0: "screenshot-final-seconds.png",
              68.0: "screenshot-score-leaderboard.png", 80.0: "screenshot-reset-attract.png"}
    for frame in load_frames():
        t = frame["frame"] / 30
        for when, name in list(wanted.items()):
            if t >= when:
                path = os.path.join(ROOT, "video", name)
                render_frame(frame).save(path)
                print("wrote", path)
                del wanted[when]
        if not wanted:
            break


def cmd_audio():
    with open(os.path.join(ROOT, "video", "tones.json")) as fh:
        tones = json.load(fh)
    with open(os.path.join(ROOT, "video", "events.json")) as fh:
        duration = json.load(fh)["durationSeconds"]
    sr = 44100
    n = int(duration * sr)
    samples = [0.0] * n
    for tone in tones:
        start = int(tone["start"] * sr)
        stop = min(n, int(tone["stop"] * sr))
        f0 = tone["freqStart"] or 440
        f1 = tone["freqEnd"] or f0
        peak = min(0.5, (tone["volume"] or 0.1) * 1.6)
        phase = 0.0
        for i in range(start, stop):
            t = (i - start) / sr
            dur = max(0.01, (stop - start) / sr)
            frac = t / dur
            freq = f0 * ((f1 / f0) ** frac) if f0 > 0 else f0
            phase += 2 * math.pi * freq / sr
            if tone["type"] == "triangle":
                s = 2 * abs(2 * (phase / (2 * math.pi) % 1) - 1) - 1
            elif tone["type"] == "sawtooth":
                s = 2 * (phase / (2 * math.pi) % 1) - 1
            else:
                s = math.sin(phase)
            env = min(1.0, t / 0.012) * math.exp(-3.2 * frac)
            samples[i] += s * peak * env
    path = os.path.join(ROOT, "video", "demo-audio.wav")
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = b"".join(
            struct.pack("<h", int(max(-1.0, min(1.0, s)) * 32767)) for s in samples)
        wf.writeframes(frames)
    print("wrote", path, f"{duration:.1f}s, {len(tones)} tones")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "--frames"
    {"--frames": cmd_frames, "--audio": cmd_audio, "--stills": cmd_stills}[cmd]()
