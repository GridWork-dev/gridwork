# Reproduce the terminal demo

The camera is a pseudo-terminal. The top line of each picture is a caption added by the script. The script submits synthetic commands to an actual `gw` kernel, sends navigation keys to `gw tui`, draws cells from the terminal stream, and encodes the frames. The capture includes no provider login, real session, or external service. Live attachment and provider work are outside this demo.

1. Follow the [disposable kernel walkthrough](quickstart.md). Replace its last `"$gw_bin" tui --motion off` line with the capture commands below, while the sealed kernel is still running. Use a fresh database per capture because the recorder activates it and writes the sample events.
2. Install FFmpeg with the H.264 encoder. Get `JuliaMono-Regular.ttf` from [JuliaMono v0.63.2](https://github.com/cormullion/juliamono/releases/tag/v0.63.2) and set `DEMO_FONT` to its full path before running the walkthrough. Set `DEMO_OUTPUT` to an absolute output folder outside the walkthrough's temporary directory. Set `DEMO_PYTHON` to the full path of a virtual environment's Python with `Pillow==12.2.0` and `pyte==0.8.2` installed.

```sh
"$DEMO_PYTHON" tools/record-demo.py --gw "$gw_bin" --socket "$GWK_SOCKET_PATH" \
  --font "$DEMO_FONT" --out "$DEMO_OUTPUT"
```

The GIF and three PNGs in [media/](media/) are original captures of GridWork (Apache-2.0). The 23-second clip shows Tasks, Queue, Flow receiving a new event, and Fleet. JuliaMono Regular renders the captions and all terminal glyphs, including Fleet’s Braille state marks. The font is by cormullion under the [SIL Open Font License 1.1](https://github.com/cormullion/juliamono/blob/v0.63.2/LICENSE). Supply the font file locally. FFmpeg and the Python libraries are capture tools. Running the script also writes an MP4 with the same frames as the GIF.
