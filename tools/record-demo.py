#!/usr/bin/env python3
"""Seed a sealed scratch kernel through gw and capture its terminal screens."""

import argparse
import errno
import fcntl
import hashlib
import json
import os
from pathlib import Path
import pty
import select
import shutil
import struct
import subprocess
import tempfile
import termios
import time
from datetime import datetime, timezone

from PIL import Image, ImageDraw, ImageFont
import pyte
from pyte.graphics import FG_ANSI

COLUMNS, ROWS = 90, 26
BACKGROUND = "#0b121a"
FG_DEFAULT = "#e2e9f0"


def seed(gw, env):
    def request(*args, data=None):
        result = subprocess.run(
            [gw, *args, "--json"], input=data, capture_output=True, text=True,
            env=env, check=True, timeout=10,
        )
        return json.loads(result.stdout)

    health = request("kernel", "health")
    if not (health.get("ready") and health.get("sealed")):
        raise SystemExit("Capture requires a newly initialized, sealed scratch kernel.")
    subprocess.run(
        [gw, "kernel", "activate", "--cutover-id", "screen-demo",
         "--archive-manifest-sha256", hashlib.sha256(b"synthetic demo").hexdigest()],
        env=env, check=True, capture_output=True, timeout=10,
    )
    command_number = 0

    def submit(project_id, command_type, **fields):
        nonlocal command_number
        command_number += 1
        key = f"demo-{command_number:02}"
        envelope = {
            "command_id": key,
            "project_id": project_id,
            "command_type": command_type,
            "schema_version": 1,
            "issued_at": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
            "actor": {"kind": "kernel"},
            "origin": {"system": "gw"},
            "idempotency_key": key,
            "payload": {"type": command_type, **fields},
        }
        request("command", "submit", "--file", "-", data=json.dumps(envelope))

    for project, task, title, agent, role, state in (
        ("paper-lantern", "colors", "Review the map palette", "ink", "reviewer", "input_required"),
        ("paper-lantern", "legend", "Add the map legend", "reed", "builder", "working"),
        ("meadow-notes", "search", "Index field notes", "fern", "builder", "completed"),
    ):
        submit(project, "create_task", task_id=task, kind="execution", title=title, project=project)
        submit(project, "transition_task", task_id=task, to="working", expected_version=1)
        if state != "working":
            submit(project, "transition_task", task_id=task, to=state, expected_version=2)
        submit(project, "create_attempt", attempt_id=agent, task_id=task, engine="demo", role=role)
        submit(project, "register_dispatch_node", dispatch_node_id=f"node-{agent}",
               attempt_id=agent, kind="subagent", label=agent)
        if state != "input_required":
            for version, phase in enumerate(("leased", "starting", "running"), start=1):
                submit(project, "transition_attempt", attempt_id=agent, to=phase, expected_version=version)
        if state == "completed":
            submit(project, "transition_attempt", attempt_id=agent, to="succeeded", expected_version=4)

    def raise_attention():
        for project, item, title, subject in (
            ("paper-lantern", "palette-review", "Choose the map palette", "colors"),
            ("paper-lantern", "legend-review", "Review the map legend", "legend"),
            ("meadow-notes", "index-review", "Check the search index", "search"),
        ):
            submit(project, "raise_attention", attention_item_id=item, kind="review",
                   summary=title, subject_ref=f"task/{subject}", priority=1)

    def add_task():
        submit("paper-lantern", "create_task", task_id="map-labels", kind="execution",
               title="Proofread map labels", project="paper-lantern")

    return raise_attention, add_task


class Terminal:
    def __init__(self, argv, env):
        self.screen = pyte.Screen(COLUMNS, ROWS)
        self.stream = pyte.ByteStream(self.screen)
        self.pid, self.fd = pty.fork()
        if self.pid == 0:
            fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack("HHHH", ROWS, COLUMNS, 0, 0))
            os.execve(argv[0], argv, env)
        self.screen.write_process_input = self.send

    def collect(self, seconds=0.6):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            if not select.select([self.fd], [], [], max(0, end - time.monotonic()))[0]:
                return
            try:
                data = os.read(self.fd, 65536)
            except OSError as exc:
                if exc.errno == errno.EIO:
                    return
                raise
            if not data:
                return
            self.stream.feed(data)

    def send(self, keys):
        os.write(self.fd, keys.encode())

    def close(self):
        os.close(self.fd)
        _, status = os.waitpid(self.pid, 0)
        code = os.waitstatus_to_exitcode(status)
        if code != 0:
            raise RuntimeError(f"Captured process exited {code}")


def rgb(value, default):
    if value == "default":
        return default
    if len(value) == 6 and all(c in "0123456789abcdef" for c in value):
        return "#" + value
    if value in FG_ANSI.values():
        palette = dict(zip(FG_ANSI.values(), (
            "#101821", "#f07573", "#76d6a1", "#eed17c",
            "#82abf9", "#dba5e9", "#72d4e4", "#dae4ee",
        )))
        return palette[value]
    return default


def capture(gw, env, font_path, out, raise_attention, add_task):
    font = ImageFont.truetype(font_path, 20)
    cell_width = round(font.getlength("M"))
    cell_height = 25
    margin = 20
    width = COLUMNS * cell_width + 2 * margin
    height = ROWS * cell_height + 4 * margin
    frames = []

    def shot(terminal, name, caption, seconds, expected, still=False):
        terminal.collect()
        screen_text = "\n".join(terminal.screen.display)
        if expected.lower() not in screen_text.lower():
            raise RuntimeError(f"{name} did not show {expected!r}\n{screen_text}")
        frame = Image.new("RGB", (width, height), BACKGROUND)
        draw = ImageDraw.Draw(frame)
        draw.text((margin, 12), caption, font=font, fill="#a5c4dd")
        for y in range(ROWS):
            for x in range(COLUMNS):
                cell = terminal.screen.buffer[y][x]
                left, top = margin + x * cell_width, 3 * margin + y * cell_height
                foreground = rgb(cell.fg, FG_DEFAULT)
                background = rgb(cell.bg, BACKGROUND)
                if cell.reverse:
                    foreground, background = background, foreground
                if background != BACKGROUND:
                    draw.rectangle((left, top, left + cell_width - 1, top + cell_height - 1), fill=background)
                if cell.data.strip():
                    draw.text((left, top), cell.data, font=font, fill=foreground)
        frames.append((frame, seconds))
        if still:
            frame.save(out / f"{name}.png", optimize=True)

    tui = Terminal([gw, "tui", "--motion", "off"], env)
    try:
        tui.collect()
        tui.send(":tasks\r")
        shot(tui, "work", "Work  /  Tasks and recorded attempts", 5, "map palette", True)
        save_social_card(frames[0][0], font_path, out)

        raise_attention()
        tui.send(":queue\r")
        shot(tui, "attention", "Queue  /  Work waiting for a person", 5,
             "choose the map palette", True)

        tui.send(":events\r")
        shot(tui, "flow", "Flow  /  Events from the kernel", 3, "attention_raised")
        add_task()
        shot(tui, "events", "Flow  /  A new task arrives", 5, "map-labels", True)

        tui.send(":fleet\r")
        shot(tui, "fleet", "Fleet  /  Recorded agent attempts", 5, "reed")
    finally:
        tui.send("\x03")
        tui.collect()
        tui.close()

    return frames


def save_social_card(screen, font_path, out):
    card = Image.new("RGB", (1280, 640), BACKGROUND)
    draw = ImageDraw.Draw(card)
    draw.text((60, 40), "GridWork", font=ImageFont.truetype(font_path, 54), fill=FG_DEFAULT)
    draw.text((64, 109), "Archived terminal experiment",
              font=ImageFont.truetype(font_path, 24), fill="#a5c4dd")
    left, top = 64, 168
    panel = screen.crop((0, 50, screen.width, 460))
    draw.rounded_rectangle((left - 1, top - 1, left + panel.width, top + panel.height),
                           radius=3, outline="#34495c")
    card.paste(panel, (left, top))
    card.save(out / "og.png", optimize=True)


def encode(frames, out):
    images, durations = zip(*frames)
    images[0].save(out / "demo.gif", save_all=True, append_images=images[1:],
                   duration=[round(sec * 1000) for sec in durations], loop=0, optimize=True)
    width, height = images[0].size
    with subprocess.Popen(
        ["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "rawvideo", "-pixel_format", "rgb24",
         "-video_size", f"{width}x{height}", "-framerate", "24", "-i", "pipe:0",
         "-map_metadata", "-1", "-map_chapters", "-1", "-fflags", "+bitexact",
         "-threads", "4",
         "-flags:v", "+bitexact", "-c:v", "libx264", "-pix_fmt", "yuv420p",
         "-movflags", "+faststart", out / "demo.mp4"],
        stdin=subprocess.PIPE,
    ) as encoder:
        for frame, duration in frames:
            pixels = frame.tobytes()
            for _ in range(round(duration * 24)):
                encoder.stdin.write(pixels)
        encoder.stdin.close()
        if encoder.wait(timeout=60) != 0:
            raise RuntimeError("FFmpeg could not encode the clip")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gw", type=Path, required=True, help="path to the locally built gw binary")
    parser.add_argument("--socket", type=Path, required=True, help="socket of a disposable, sealed kernel")
    parser.add_argument("--font", type=Path, required=True, help="DejaVu Sans Mono TTF file")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    gw = args.gw.resolve(strict=True)
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    socket = args.socket.resolve(strict=True)
    args.font = args.font.resolve(strict=True)
    with tempfile.TemporaryDirectory(prefix="capture-", dir=socket.parent) as private_home:
        env = {
            "HOME": private_home,
            "GWK_SOCKET_PATH": str(socket),
            "PATH": f"{gw.parent}{os.pathsep}{os.defpath}",
            "TERM": "xterm-256color",
            "COLORTERM": "truecolor",
            "LC_ALL": "C.UTF-8",
            "GWK_NO_DEGRADE_NOTICE": "1",
        }
        if shutil.which("gw", path=env["PATH"]) != str(gw):
            raise SystemExit("--gw must point to an executable named gw")
        os.chdir(private_home)
        raise_attention, add_task = seed(gw, env)
        encode(capture(gw, env, args.font, out, raise_attention, add_task), out)


if __name__ == "__main__":
    main()
