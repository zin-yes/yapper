# resources/

Native engines and model assets live here. They are **not** committed to git —
`npm run setup` downloads them. At runtime Yapper resolves these paths:

| Folder         | Contents                                                                 | Provided by            |
| -------------- | ------------------------------------------------------------------------ | ---------------------- |
| `tts/`         | `piper(.exe)` + default voice `en_US-amy-medium.onnx` / `.onnx.json`     | `scripts/setup.ps1`    |
| `tts-clone/`   | `yapper-clone(.exe)` zero-shot cloning sidecar (XTTS-v2 by default)       | `setup.ps1` / you build |
| `ffmpeg/`      | optional bundled `ffmpeg(.exe)` (otherwise the system `ffmpeg` is used)  | optional               |

In a packaged build these are copied next to the executable via
`extraResources` in `electron-builder.yml`, so the app stays self-contained and
offline. See the top-level `README.md` for how to build the cloning sidecar from
`scripts/clone_sidecar.py`.
