# Yapper

**Local, offline text-to-speech with voice cloning.** Yapper turns text into
natural-sounding speech and can record your voice, build a reusable voice
profile, and use that clone as your default voice — all on your machine. No
cloud, no accounts, no data leaving the device.

Yapper is the text-to-speech counterpart to
[local-whisper](https://github.com/zin-yes/local-whisper) and reuses its stack,
structure, and UI/UX patterns. Where local-whisper spawns native `whisper.cpp`
binaries for speech-to-text, Yapper spawns native TTS binaries for speech
synthesis — the same "native binary + model file + stdin/stdout streaming"
pattern, in reverse, plus voice cloning.

![Yapper](build/icon.png)

## Features

- 🗣️ **Speak** — type text, pick a voice, stream audio out within a few hundred ms.
- 🎙️ **Voice Studio** — record a 30–60 s sample and clone your voice; it becomes the default.
- 📚 **Library** — every clip is saved locally; replay, re-export to WAV, copy, delete.
- ⌨️ **Global hotkey** — read the clipboard aloud through a floating overlay HUD.
- 🔒 **Offline** — after setup, zero network calls except explicit, user-initiated voice downloads.

## Architecture

Three Electron windows over one main process, mirroring local-whisper:

- **Main window** — Composer / Voice Studio / Library / Settings (React + Tailwind v4 + Framer Motion).
- **Capture window** — hidden; the only surface with microphone access (`getUserMedia` + `MediaRecorder`).
- **Overlay window** — frameless always-on-top HUD shown while speaking and for the clipboard hotkey.

The main process hosts a two-tier TTS engine behind one `TTSEngine` interface:

| Tier            | Engine                         | Role                                            |
| --------------- | ------------------------------ | ----------------------------------------------- |
| Fast / default  | **Piper** (ONNX voices)        | Low-latency streaming synthesis for built-ins   |
| Cloned voice    | **XTTS-v2** sidecar (swappable)| Zero-shot synthesis from your speaker embedding |

Both run as native child processes fed text on stdin, streaming raw 16-bit PCM
on stdout, which is forwarded over IPC to a Web Audio `AudioWorklet`-style
streaming player. `ffmpeg` handles recording normalization and WAV export.

```
src/
  main/      app lifecycle, windows, IPC, store, hotkey, tts/, clone/, audio/, models/
  preload/   contextBridge → window.yapper.* (typed)
  renderer/  React UI: routes/, components/, hooks/, audio/pcm-player.ts
  shared/    types.ts, constants.ts (IPC channels, clone script, voice catalog)
```

## Getting started

### Prerequisites

- Node 22+ and npm
- **ffmpeg** on your PATH (Windows: `winget install Gyan.FFmpeg`)
- PowerShell 7 (`pwsh`) to run the setup script on Windows

### Install & run

```bash
npm install         # installs deps; postinstall rebuilds native modules for Electron
npm run setup       # downloads Piper + the default voice into resources/ (PowerShell)
npm run dev         # launches Yapper
```

`npm run setup` fetches the Piper binary and the `en_US-amy-medium` voice. The
cloning sidecar is optional for first run — Piper TTS works immediately; voice
cloning lights up once `yapper-clone` is installed (see below).

### Voice cloning engine

The cloning tier expects a self-contained `yapper-clone(.exe)` in
`resources/tts-clone/` implementing this CLI contract (also documented in
`src/main/tts/CloneEngine.ts`):

```
yapper-clone embed      --input <ref.wav> --out <speaker.json>
yapper-clone synthesize --speaker <speaker.json> --speed <n> --pcm-out   # text on stdin → s16le PCM @ 24kHz on stdout
```

A reference implementation (Coqui XTTS-v2) ships in `scripts/clone_sidecar.py`.
Build it into a binary with PyInstaller:

```bash
pip install TTS torch torchaudio pyinstaller
pyinstaller --onefile --name yapper-clone scripts/clone_sidecar.py
# copy dist/yapper-clone(.exe) → resources/tts-clone/
```

Or point setup at a prebuilt zip: `$env:YAPPER_CLONE_URL='<url>'; npm run setup`.
OpenVoice v2 or F5-TTS are drop-in alternatives — keep the same two subcommands
and the same stdout PCM format and nothing in the app changes.

## Model management

**Settings → Engines & models** shows which engines are installed and lets you
download or remove extra Piper voices on demand (explicit and user-initiated).
Downloads come from the `rhasspy/piper-voices` repository and are cached under
your user-data folder. Everything else runs offline.

## Scripts

| Command             | Description                                            |
| ------------------- | ----------------------------------------------------- |
| `npm run dev`       | Run in development with HMR                            |
| `npm run build`     | Type-aware build of main/preload/renderer             |
| `npm run typecheck` | `tsc --noEmit`                                         |
| `npm test`          | Pure-logic unit tests via Node's built-in test runner |
| `npm run icons`     | Generate `build/icon.png` / `build/icon.ico`          |
| `npm run package`   | Build a Windows NSIS installer (electron-builder)     |
| `npm run setup`     | Download native engines into `resources/`             |

## Offline guarantee

After `npm run setup` (or a first-run voice download), Yapper makes **no**
network calls during normal use. Recordings are normalized and embedded locally;
profiles live in `userData/profiles/<id>/` as `reference.wav`, `speaker.json`,
and `meta.json`. Synthesis, playback, and history never touch the network.

## Packaging

`npm run package` produces a Windows NSIS installer via `electron-builder.yml`.
Native `.node` addons are unpacked from the asar (`asarUnpack`) and the engines
in `resources/{tts,tts-clone,ffmpeg}` ship via `extraResources`. macOS/Linux are
a packaging change (supply platform engine binaries + targets), not a rewrite —
all OS-specific code is isolated to `windows.ts`, `hotkey.ts`, and `resources/`.

## License

ISC
