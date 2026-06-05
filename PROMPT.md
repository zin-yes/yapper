# Build Prompt — "Yapper": Local, Offline, Voice‑Cloning TTS Desktop App

> Paste everything below this line into your coding assistant / prompt editor. It is the complete spec.

---

You are an expert software engineer and UX designer specializing in local, privacy‑focused speech technologies. Build a small, fast, fully **offline** Electron desktop application called **Yapper** that turns text into natural‑sounding speech, and can **record the user's voice, build a voice profile, and clone that voice as the default TTS voice**.

Yapper is the text‑to‑speech counterpart to **local‑whisper** (https://github.com/zin-yes/local-whisper). You MUST reuse local‑whisper's tech stack, project structure, build tooling, and UI/UX patterns as the base. Where local‑whisper spawns native `whisper.cpp` binaries to do speech‑to‑text, Yapper spawns native TTS binaries to do speech synthesis — the pipeline is reversed, plus a voice‑cloning capability is added. Do not introduce npm dependencies beyond what local‑whisper already uses plus Electron's own ecosystem; native AI binaries and ffmpeg are shipped in `resources/` and downloaded by a setup script, exactly like local‑whisper handles `whisper.cpp`.

## 0. Hard requirements & constraints

- **Local & offline first.** No cloud APIs. No network calls at runtime except optional, explicit, user‑initiated model/voice downloads. "No data leaves the machine."
- **Fast, efficient, natural.** Prioritize low time‑to‑first‑audio and natural prosody. Stream audio out as it is produced.
- **Voice cloning is the headline feature.** The user records a short sample of their own voice; Yapper builds a reusable voice profile and uses it as the **default** TTS voice.
- **Match local‑whisper's stack and UX exactly** (versions and patterns listed below). Reuse its `cn()` utility, Tailwind v4 + Framer Motion styling, multi‑window architecture, `electron-store` persistence, `uiohook-napi` global hotkey, electron‑vite config, and `src/{main,renderer,preload,shared}` layout.
- **Do not add external dependencies** beyond those implied by local‑whisper and Electron. Native engines (TTS, ffmpeg) live in `resources/`, not in `package.json`.
- Primary target is **Windows** (matching local‑whisper), with the code structured so macOS/Linux support is a packaging change, not a rewrite.

---

## 1. Architecture overview

Yapper is a multi‑window Electron app split across three processes, identical in shape to local‑whisper:

```
┌──────────────────────────────────────────────────────────────────────┐
│  MAIN PROCESS  (Node, src/main)                                        │
│  • App lifecycle, windows, tray, global hotkey (uiohook-napi)          │
│  • TTSManager  → spawns native TTS engine binaries (child_process)     │
│  • CloneManager→ builds/stores voice profiles (embeddings + ref wav)   │
│  • AudioService→ ffmpeg normalize/convert; PCM stream fan-out          │
│  • Store (electron-store): settings, profiles index, history           │
│  • IPC handlers (typed) ↔ preload                                      │
└───────────────▲───────────────────────────▲──────────────────────────┘
                │ contextBridge (IPC)         │ contextBridge (IPC)
        ┌───────┴────────┐           ┌────────┴─────────┐      ┌──────────────┐
        │ PRELOAD         │           │ PRELOAD          │      │ PRELOAD      │
        │ (src/preload)   │           │ (src/preload)    │      │ (src/preload)│
        └───────▲────────┘           └────────▲─────────┘      └──────▲───────┘
                │                              │                        │
   ┌────────────┴───────────┐   ┌─────────────┴──────────┐   ┌─────────┴─────────┐
   │ MAIN WINDOW            │   │ CAPTURE WINDOW (hidden) │   │ OVERLAY WINDOW    │
   │ index.html (React)     │   │ capture.html (React)    │   │ overlay.html      │
   │ • Composer / Speak     │   │ • getUserMedia +        │   │ • mini "Speaking" │
   │ • Voice Studio (clone) │   │   MediaRecorder mic     │   │   status + bars   │
   │ • Library / History    │   │ • streams PCM → main    │   │ • global-hotkey   │
   │ • Settings             │   │   (recording only)      │   │   "speak clipbd"  │
   └────────────────────────┘   └────────────────────────┘   └───────────────────┘
```

Why three windows (same rationale as local‑whisper):
- **Main window** — the primary UI (compose text, manage voices, settings).
- **Capture window** — a hidden renderer used only to access the microphone. In Electron, mic access lives in a renderer (Chromium) context, so recording the cloning sample happens here via `getUserMedia` + `MediaRecorder`, and raw audio is forwarded to the main process. (local‑whisper uses the same hidden `capture.html` trick for recording.)
- **Overlay window** — a small always‑on‑top, frameless, click‑through‑capable HUD that appears while Yapper is speaking (and is the surface for the global "speak clipboard" hotkey), mirroring local‑whisper's floating transcription overlay.

### Engine strategy (the local‑whisper analog)

local‑whisper ships two `whisper.cpp` executables (`whisper-cli` for accurate batch, `whisper-stream` for fast real‑time preview). Yapper mirrors this with a **two‑tier TTS engine abstraction** behind one interface:

| Tier | Engine | Role | local‑whisper analog |
|------|--------|------|----------------------|
| **Fast / default voices** | **Piper** (`piper` / `piper.exe`, ONNX voices) | Low‑latency, very natural, streaming synthesis for built‑in voices | `whisper-cli` ecosystem (rhasspy/piper ↔ whisper.cpp: same "native binary + model file + stdin/stdout" pattern) |
| **Cloned voice** | **Zero‑shot cloning engine** (default recommendation: **XTTS‑v2**; alternatives: OpenVoice v2, F5‑TTS) shipped as a self‑contained sidecar | Synthesize in the user's cloned voice from a reference sample / speaker embedding | the heavier "accurate" model pass |

Both are spawned as native processes from the main process via `child_process.spawn`, fed text on stdin or argv, and produce a WAV file or a raw PCM stream on stdout. They are downloaded into `resources/tts/` and `resources/tts-clone/` by `scripts/setup.ps1` (exactly how local‑whisper's `setup.ps1` downloads `whisper.cpp` binaries). `ffmpeg` (system dependency, same as local‑whisper) handles all format conversion and resampling.

> Design note: keep the engine behind a single `TTSEngine` interface so the cloning backend is swappable. XTTS‑v2 gives the best zero‑shot clone from ~6–15 s of audio and is multilingual; if you prefer a lighter footprint, OpenVoice v2 (tone‑color conversion over a base voice) or F5‑TTS are drop‑in alternatives that implement the same interface.

---

## 2. Tech stack (pin to local‑whisper's versions)

Use the **same** stack and versions local‑whisper uses. Do not add packages beyond these.

- **Desktop shell:** Electron `^41`, electron‑vite `^5`, Vite `^7`, packaged with electron‑builder `^26`.
- **Language:** TypeScript `^6`.
- **UI:** React `^19` + React‑DOM `^19`, react‑router‑dom `^7` (multi‑window routing), Tailwind CSS `^4` via `@tailwindcss/vite`, Framer Motion `^12`, lucide‑react for icons, `clsx` + `tailwind-merge` for the `cn()` helper.
- **Persistence:** `electron-store` `^8` (settings, voice‑profile index, history).
- **Global hotkey:** `uiohook-napi` `^1.5` (system‑level "speak clipboard/selection" hotkey).
- **Icon build:** `sharp` + `to-ico` (dev only, for generating app/tray icons — same as local‑whisper).
- **Native engines (NOT npm deps — shipped in `resources/`):** Piper (TTS), the cloning sidecar (XTTS‑v2 by default), and `ffmpeg`. Fetched by `scripts/setup.ps1`. `ffmpeg` is a system prerequisite (`winget install Gyan.FFmpeg`), matching local‑whisper.

---

## 3. UI/UX design (base it on local‑whisper)

Reuse local‑whisper's visual language: clean, minimal, dark/light themed, Tailwind v4 utility styling, Framer Motion micro‑interactions, lucide icons, rounded cards, soft shadows, an accent color, and an animated audio‑level visualizer (local‑whisper shows live transcription bars; Yapper shows live synthesis/recording bars).

### 3.1 Main window — sidebar + content layout

A left rail (icon + label nav) and a content pane, like a settings‑forward utility app. Four routes (react‑router‑dom):

1. **Speak (Composer)** — the home screen.
   - Large multiline text area ("Type something and Yapper will say it…").
   - Voice selector dropdown (shows the active default = the user's cloned voice when one exists, plus built‑in Piper voices).
   - Controls: **Speak** (primary), **Stop**, **Pause/Resume**, **Save to WAV**.
   - Speed / pitch / volume sliders.
   - Live **waveform / level meter** (Framer Motion bars) animating while speaking; a progress caret highlighting the spoken word/sentence if the engine emits timing.
   - Keyboard: `Ctrl/Cmd+Enter` = Speak, `Esc` = Stop.

2. **Voice Studio (cloning)** — record & manage cloned voices.
   - **Record flow:** a guided card shows 3–5 short sentences (provided script) to read. A big circular **Record** button with a live mic level ring (Framer Motion). Target 30–60 s total; show a progress ring and a quality hint ("good signal", "too quiet", "too noisy").
   - After recording: **Preview** the raw sample, **Re‑record**, or **Create Voice Profile** (kicks off embedding extraction; show an indeterminate→determinate progress state).
   - **Voice list:** cards for each saved profile (name, created date, sample length, a "Set as default" toggle, "Test" play button, rename, delete).
   - Empty state explains the privacy guarantee ("Your recording never leaves this device").

3. **Library / History** — every synthesized clip (text snippet, voice used, timestamp). Replay, re‑export to WAV, copy text, delete. Backed by `electron-store`, like local‑whisper's transcription history.

4. **Settings**
   - Engine & model management (download/delete Piper voices and the cloning model; show sizes and disk usage) — mirrors local‑whisper's built‑in model manager.
   - Default voice, default speed/pitch.
   - Global hotkey config for "speak clipboard/selection" (toggle vs push‑to‑talk style trigger), output device, theme (system/light/dark), launch‑at‑login, tray behavior.
   - Storage location & "open data folder".

### 3.2 Overlay window (HUD)

Frameless, transparent, always‑on‑top, small. Appears bottom‑right while speaking or when triggered by the global hotkey to read the clipboard/selection. Shows the voice name, an animated speaking indicator, and Stop. Fades in/out with Framer Motion. Mirrors local‑whisper's floating overlay.

### 3.3 Capture window

Hidden, no chrome. Pure audio plumbing: requests mic permission, records via `MediaRecorder`, streams chunks to main. Never shown to the user.

### 3.4 Interaction principles

- Instant feedback: button press → audio within a few hundred ms (stream first chunk ASAP).
- Always‑cancelable: Stop must kill the engine process immediately and flush audio.
- Progressive disclosure: advanced controls (pitch, model picker) are tucked away; the default path is "type → Speak in my voice".
- Accessible: full keyboard nav, ARIA labels on transport controls, visible focus rings, respects `prefers-reduced-motion` (disable Framer animations).

---

## 4. Data flow & state management

State is deliberately lightweight (no Redux — match local‑whisper). Source of truth split by concern:

- **Persistent state** → `electron-store` in the **main** process: `settings`, `profiles` (index of voice profiles), `history`. Renderer reads/writes via IPC.
- **Renderer UI state** → React state + a small set of React Contexts/hooks: `useSettings()`, `useVoices()`, `usePlayback()`, `useRecorder()`. Each hook wraps the typed `window.yapper.*` preload API and subscribes to push events.
- **Transient audio** → never stored in the store; streamed as PCM over IPC / played via Web Audio.

### 4.1 Synthesis (text → speech) data flow

```
Renderer (Composer)
  → window.yapper.tts.speak({ text, voiceId, speed, pitch })   [IPC invoke]
Main: TTSManager
  → resolve voiceId → profile → engine (Piper | Clone)
  → spawn engine: text on stdin/argv → raw PCM (or wav) on stdout
  → (ffmpeg if resample needed)
  → stream PCM chunks back to renderer via IPC event 'tts:chunk'
  → also show Overlay "speaking"
Renderer
  → AudioWorklet/Web Audio plays chunks as they arrive (low latency)
  → on 'tts:done', persist to history (+ optional WAV export)
```

### 4.2 Voice cloning (record → profile) data flow

```
Renderer (Voice Studio) → window.yapper.recorder.start()
Main → shows hidden Capture window → getUserMedia + MediaRecorder
Capture → streams audio chunks → Main (AudioService buffers)
User stops → Main:
  → ffmpeg: normalize to mono 24kHz/16-bit WAV (engine's expected SR)
  → CloneManager: run cloning engine in "embed" mode on the WAV
       → produces speaker embedding / latents  (e.g. speaker.json/.npy)
  → save profile: userData/profiles/<id>/{reference.wav, speaker.json, meta.json}
  → write profile to electron-store 'profiles', mark as default
Renderer → voice list refreshes; new cloned voice becomes the default
```

At synthesis time a cloned voice is just a `voiceId` whose profile points at the stored embedding; `TTSManager` routes it to the cloning engine with `--speaker <speaker.json>`.

---

## 5. Folder / file structure

Mirror local‑whisper's `src/{main,renderer,preload,shared}` and `resources/` + `scripts/`.

```
yapper/
├─ electron.vite.config.ts
├─ electron-builder.yml
├─ package.json
├─ tsconfig.json
├─ tsconfig.node.json
├─ scripts/
│  ├─ setup.ps1                # downloads Piper + cloning sidecar + (optional) ffmpeg into resources/
│  └─ make-icons.ts            # sharp + to-ico, like local-whisper
├─ resources/
│  ├─ tts/                     # piper binary + bundled default voice(s) (.onnx + .onnx.json)
│  ├─ tts-clone/               # cloning sidecar binary + base model weights
│  └─ ffmpeg/                  # optional bundled ffmpeg
├─ src/
│  ├─ main/
│  │  ├─ index.ts              # app bootstrap, windows, tray, hotkey wiring
│  │  ├─ windows.ts            # create main/overlay/capture BrowserWindows
│  │  ├─ ipc.ts                # registers all ipcMain handlers (typed)
│  │  ├─ store.ts              # electron-store schema + accessors
│  │  ├─ hotkey.ts            # uiohook-napi → "speak clipboard/selection"
│  │  ├─ tts/
│  │  │  ├─ TTSManager.ts      # picks engine, manages lifecycle, streaming
│  │  │  ├─ TTSEngine.ts       # interface
│  │  │  ├─ PiperEngine.ts     # fast default engine adapter
│  │  │  └─ CloneEngine.ts     # zero-shot cloning adapter (XTTS-v2/OpenVoice/F5)
│  │  ├─ clone/
│  │  │  └─ CloneManager.ts    # build/store/load voice profiles + embeddings
│  │  └─ audio/
│  │     └─ AudioService.ts    # ffmpeg convert/normalize; PCM stream helpers
│  ├─ preload/
│  │  └─ index.ts              # contextBridge: window.yapper.* typed API
│  ├─ renderer/
│  │  ├─ index.html            # main window
│  │  ├─ overlay.html          # speaking HUD
│  │  ├─ capture.html          # hidden mic recorder
│  │  ├─ main.tsx              # main window React root + router
│  │  ├─ overlay.tsx
│  │  ├─ capture.tsx
│  │  ├─ routes/
│  │  │  ├─ Composer.tsx
│  │  │  ├─ VoiceStudio.tsx
│  │  │  ├─ Library.tsx
│  │  │  └─ Settings.tsx
│  │  ├─ components/           # Button, Slider, Card, LevelMeter, VoicePicker…
│  │  ├─ hooks/                # useSettings, useVoices, usePlayback, useRecorder
│  │  ├─ audio/
│  │  │  └─ pcm-player.ts      # AudioWorklet-based streaming PCM player
│  │  ├─ lib/cn.ts             # clsx + tailwind-merge (copied from local-whisper)
│  │  └─ styles.css            # tailwind v4 entry
│  └─ shared/
│     ├─ types.ts              # VoiceProfile, Settings, IPC payloads, channels
│     └─ constants.ts          # channel names, default voices, sample script
└─ README.md
```

---

## 6. package.json

Match local‑whisper's manifest, renamed for Yapper. Do not add dependencies beyond these.

```json
{
  "name": "yapper",
  "version": "1.0.0",
  "description": "Local, offline text-to-speech with voice cloning, powered by Piper + a zero-shot cloning engine",
  "main": "./out/main/index.js",
  "scripts": {
    "dev": "electron-vite dev",
    "build": "electron-vite build",
    "preview": "electron-vite preview",
    "package": "electron-builder --win --publish never",
    "setup": "pwsh -ExecutionPolicy Bypass -File scripts/setup.ps1",
    "icons": "tsx scripts/make-icons.ts",
    "typecheck": "tsc --noEmit",
    "postinstall": "electron-builder install-app-deps"
  },
  "keywords": ["tts", "text-to-speech", "voice-cloning", "piper", "electron", "offline"],
  "license": "ISC",
  "dependencies": {
    "@tailwindcss/vite": "^4.2.2",
    "clsx": "^2.1.1",
    "electron-store": "^8.2.0",
    "framer-motion": "^12.38.0",
    "lucide-react": "^1.8.0",
    "tailwind-merge": "^3.5.0",
    "tailwindcss": "^4.2.2",
    "uiohook-napi": "^1.5.5"
  },
  "devDependencies": {
    "@types/react": "^19.2.14",
    "@types/react-dom": "^19.2.3",
    "@vitejs/plugin-react": "^4.7.0",
    "electron": "^41.2.0",
    "electron-builder": "^26.8.1",
    "electron-vite": "^5.0.0",
    "react": "^19.2.5",
    "react-dom": "^19.2.5",
    "react-router-dom": "^7.14.0",
    "sharp": "^0.34.5",
    "to-ico": "^1.1.5",
    "typescript": "^6.0.2",
    "vite": "^7.3.2"
  }
}
```

### electron.vite.config.ts (mirror local‑whisper; three renderer entries)

```ts
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import { resolve } from 'path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: { rollupOptions: { input: { index: resolve(__dirname, 'src/main/index.ts') } } }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: { rollupOptions: { input: { index: resolve(__dirname, 'src/preload/index.ts') } } }
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer'),
        '@shared': resolve('src/shared')
      }
    },
    plugins: [react(), tailwindcss()],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          overlay: resolve(__dirname, 'src/renderer/overlay.html'),
          capture: resolve(__dirname, 'src/renderer/capture.html')
        }
      }
    }
  }
})
```

---

## 7. Shared types & constants (`src/shared`)

```ts
// src/shared/types.ts
export type EngineKind = 'piper' | 'clone'

export interface VoiceProfile {
  id: string
  name: string
  kind: EngineKind
  createdAt: number
  isDefault?: boolean
  // piper built-in voice:
  piperModel?: string            // e.g. 'en_US-amy-medium'
  // cloned voice:
  referenceWav?: string          // abs path in userData/profiles/<id>
  speakerEmbedding?: string      // abs path to speaker.json/.npy
  sampleDurationSec?: number
  language?: string
}

export interface Settings {
  defaultVoiceId: string | null
  speed: number                  // 0.5–2.0
  pitch: number                  // -12..12 semitones (engine-dependent)
  volume: number                 // 0–1
  theme: 'system' | 'light' | 'dark'
  outputDeviceId: string | null
  hotkey: string                 // e.g. 'Ctrl+Shift+Y'
  hotkeyMode: 'toggle' | 'push'
  launchAtLogin: boolean
}

export interface SpeakRequest {
  text: string
  voiceId?: string               // defaults to settings.defaultVoiceId
  speed?: number
  pitch?: number
}

export interface HistoryItem {
  id: string
  text: string
  voiceId: string
  voiceName: string
  createdAt: number
  wavPath?: string
}

// PCM chunk pushed renderer-side during streaming synthesis
export interface TTSChunk { requestId: string; pcm: ArrayBuffer; sampleRate: number; done: boolean }
```

```ts
// src/shared/constants.ts
export const IPC = {
  TTS_SPEAK: 'tts:speak',
  TTS_STOP: 'tts:stop',
  TTS_CHUNK: 'tts:chunk',        // main → renderer (stream)
  TTS_DONE: 'tts:done',
  REC_START: 'rec:start',
  REC_STOP: 'rec:stop',
  REC_CHUNK: 'rec:chunk',        // capture → main
  CLONE_CREATE: 'clone:create',
  CLONE_PROGRESS: 'clone:progress',
  VOICES_LIST: 'voices:list',
  VOICE_SET_DEFAULT: 'voice:set-default',
  VOICE_DELETE: 'voice:delete',
  VOICE_TEST: 'voice:test',
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
  HISTORY_LIST: 'history:list',
  MODELS_LIST: 'models:list',
  MODELS_DOWNLOAD: 'models:download'
} as const

export const CLONE_SCRIPT: string[] = [
  'The quick brown fox jumps over the lazy dog.',
  'I would like a cup of coffee with two sugars, please.',
  'Yapper turns my words into natural sounding speech.',
  'Numbers like one, two, three, and forty-two are easy to read.',
  'On a calm evening, the city lights reflect on the river.'
]

export const MIN_SAMPLE_SECONDS = 30
```

---

## 8. Main process scaffolding (`src/main`)

### 8.1 Bootstrap (`src/main/index.ts`)

```ts
import { app, BrowserWindow } from 'electron'
import { createMainWindow, createOverlayWindow, ensureCaptureWindow } from './windows'
import { registerIpc } from './ipc'
import { registerHotkey } from './hotkey'
import { TTSManager } from './tts/TTSManager'
import { CloneManager } from './clone/CloneManager'
import { Store } from './store'

app.whenReady().then(async () => {
  const store = new Store()
  const tts = new TTSManager(store)
  const clone = new CloneManager(store)
  await tts.init()                 // resolve engine binaries in resources/, warm up Piper

  const main = createMainWindow()
  ensureCaptureWindow()            // hidden mic recorder
  registerIpc({ store, tts, clone })
  registerHotkey(store, tts)       // global "speak clipboard/selection"

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
```

### 8.2 Windows (`src/main/windows.ts`)

```ts
import { app, BrowserWindow, shell } from 'electron'
import { join } from 'path'

const isDev = !!process.env.ELECTRON_RENDERER_URL
const preload = join(__dirname, '../preload/index.js')

function load(win: BrowserWindow, entry: 'index' | 'overlay' | 'capture') {
  if (isDev) win.loadURL(`${process.env.ELECTRON_RENDERER_URL}/${entry}.html`)
  else win.loadFile(join(__dirname, `../renderer/${entry}.html`))
}

export function createMainWindow() {
  const win = new BrowserWindow({
    width: 1040, height: 720, minWidth: 880, minHeight: 600,
    show: false, autoHideMenuBar: true, backgroundColor: '#0b0b0f',
    webPreferences: { preload, sandbox: false }
  })
  win.on('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' } })
  load(win, 'index')
  return win
}

export function createOverlayWindow() {
  const win = new BrowserWindow({
    width: 320, height: 96, show: false, frame: false, transparent: true,
    resizable: false, alwaysOnTop: true, skipTaskbar: true, focusable: false,
    webPreferences: { preload, sandbox: false }
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  load(win, 'overlay')
  return win
}

let captureWin: BrowserWindow | null = null
export function ensureCaptureWindow() {
  if (captureWin && !captureWin.isDestroyed()) return captureWin
  captureWin = new BrowserWindow({
    width: 1, height: 1, show: false, // hidden: only used for mic access
    webPreferences: { preload, sandbox: false }
  })
  load(captureWin, 'capture')
  return captureWin
}
```

### 8.3 Persistence (`src/main/store.ts`)

```ts
import ElectronStore from 'electron-store'
import type { Settings, VoiceProfile, HistoryItem } from '@shared/types'

const defaults: { settings: Settings; profiles: VoiceProfile[]; history: HistoryItem[] } = {
  settings: {
    defaultVoiceId: null, speed: 1, pitch: 0, volume: 1, theme: 'system',
    outputDeviceId: null, hotkey: 'Ctrl+Shift+Y', hotkeyMode: 'toggle', launchAtLogin: false
  },
  profiles: [],
  history: []
}

export class Store {
  private s = new ElectronStore({ defaults })
  getSettings() { return this.s.get('settings') }
  setSettings(p: Partial<Settings>) { this.s.set('settings', { ...this.getSettings(), ...p }) }
  listProfiles() { return this.s.get('profiles') }
  upsertProfile(v: VoiceProfile) {
    const all = this.listProfiles().filter(p => p.id !== v.id)
    if (v.isDefault) all.forEach(p => (p.isDefault = false))
    this.s.set('profiles', [...all, v])
  }
  deleteProfile(id: string) { this.s.set('profiles', this.listProfiles().filter(p => p.id !== id)) }
  addHistory(h: HistoryItem) { this.s.set('history', [h, ...this.s.get('history')].slice(0, 500)) }
  listHistory() { return this.s.get('history') }
}
```

### 8.4 Engine interface & manager (`src/main/tts`)

```ts
// TTSEngine.ts
export interface SynthesizeOptions {
  text: string
  speakerEmbedding?: string  // for cloned voices
  piperModel?: string        // for built-in voices
  speed?: number
  pitch?: number
  onPcm: (chunk: Buffer, sampleRate: number) => void
  signal: AbortSignal
}

export interface TTSEngine {
  readonly id: 'piper' | 'clone'
  readonly supportsCloning: boolean
  init(): Promise<void>
  synthesize(opts: SynthesizeOptions): Promise<void> // resolves when done; streams via onPcm
}
```

```ts
// TTSManager.ts
import { Store } from '../store'
import { PiperEngine } from './PiperEngine'
import { CloneEngine } from './CloneEngine'
import type { SpeakRequest } from '@shared/types'

export class TTSManager {
  private piper = new PiperEngine()
  private clone = new CloneEngine()
  private current?: AbortController
  constructor(private store: Store) {}

  async init() { await Promise.all([this.piper.init(), this.clone.init()]) }

  stop() { this.current?.abort(); this.current = undefined }

  async speak(req: SpeakRequest, onPcm: (b: Buffer, sr: number) => void) {
    this.stop()
    this.current = new AbortController()
    const s = this.store.getSettings()
    const voiceId = req.voiceId ?? s.defaultVoiceId
    const profile = this.store.listProfiles().find(p => p.id === voiceId)

    const engine = profile?.kind === 'clone' ? this.clone : this.piper
    await engine.synthesize({
      text: req.text,
      speed: req.speed ?? s.speed,
      pitch: req.pitch ?? s.pitch,
      piperModel: profile?.piperModel ?? 'en_US-amy-medium',
      speakerEmbedding: profile?.speakerEmbedding,
      onPcm, signal: this.current.signal
    })
  }
}
```

```ts
// PiperEngine.ts  — fast default voices (the whisper.cpp analog)
import { spawn } from 'child_process'
import { join } from 'path'
import { app } from 'electron'
import type { TTSEngine, SynthesizeOptions } from './TTSEngine'

const RES = app.isPackaged
  ? join(process.resourcesPath, 'tts')
  : join(app.getAppPath(), 'resources/tts')

export class PiperEngine implements TTSEngine {
  readonly id = 'piper' as const
  readonly supportsCloning = false
  async init() {/* verify binary + at least one voice exists */}

  synthesize(o: SynthesizeOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      const bin = join(RES, process.platform === 'win32' ? 'piper.exe' : 'piper')
      const model = join(RES, `${o.piperModel}.onnx`)
      // Piper: text on stdin → raw 16-bit PCM on stdout (low latency streaming)
      const ps = spawn(bin, ['--model', model, '--output-raw', '--length_scale', String(1 / (o.speed ?? 1))])
      o.signal.addEventListener('abort', () => ps.kill('SIGKILL'))
      ps.stdout.on('data', (buf: Buffer) => o.onPcm(buf, 22050)) // Piper voices are 22.05kHz
      ps.on('error', reject)
      ps.on('close', () => resolve())
      ps.stdin.write(o.text); ps.stdin.end()
    })
  }
}
```

```ts
// CloneEngine.ts  — zero-shot cloning (XTTS-v2 default; OpenVoice/F5 swappable)
import { spawn } from 'child_process'
import { join } from 'path'
import { app } from 'electron'
import type { TTSEngine, SynthesizeOptions } from './TTSEngine'

const RES = app.isPackaged
  ? join(process.resourcesPath, 'tts-clone')
  : join(app.getAppPath(), 'resources/tts-clone')

export class CloneEngine implements TTSEngine {
  readonly id = 'clone' as const
  readonly supportsCloning = true
  async init() {/* verify cloning sidecar + base weights present */}

  synthesize(o: SynthesizeOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      const bin = join(RES, process.platform === 'win32' ? 'yapper-clone.exe' : 'yapper-clone')
      const args = ['synthesize', '--speaker', o.speakerEmbedding!, '--speed', String(o.speed ?? 1), '--pcm-out']
      const ps = spawn(bin, args)
      o.signal.addEventListener('abort', () => ps.kill('SIGKILL'))
      ps.stdout.on('data', (buf: Buffer) => o.onPcm(buf, 24000)) // 24kHz typical for XTTS
      ps.on('error', reject)
      ps.on('close', () => resolve())
      ps.stdin.write(o.text); ps.stdin.end()
    })
  }

  // build the reusable speaker embedding from a normalized reference wav
  embed(referenceWav: string, outPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const bin = join(RES, process.platform === 'win32' ? 'yapper-clone.exe' : 'yapper-clone')
      const ps = spawn(bin, ['embed', '--input', referenceWav, '--out', outPath])
      ps.on('error', reject)
      ps.on('close', code => (code === 0 ? resolve() : reject(new Error('embed failed'))))
    })
  }
}
```

### 8.5 Clone manager + audio service (`src/main/clone`, `src/main/audio`)

```ts
// CloneManager.ts
import { app } from 'electron'
import { join } from 'path'
import { mkdir, writeFile } from 'fs/promises'
import { randomUUID } from 'crypto'
import { AudioService } from '../audio/AudioService'
import { CloneEngine } from '../tts/CloneEngine'
import { Store } from '../store'
import type { VoiceProfile } from '@shared/types'

export class CloneManager {
  private engine = new CloneEngine()
  private audio = new AudioService()
  constructor(private store: Store) {}

  async createFromRecording(rawAudio: Buffer, name: string, onProgress: (p: number) => void) {
    const id = randomUUID()
    const dir = join(app.getPath('userData'), 'profiles', id)
    await mkdir(dir, { recursive: true })

    onProgress(0.2)
    const ref = join(dir, 'reference.wav')
    await this.audio.toMono24kWav(rawAudio, ref)          // ffmpeg normalize

    onProgress(0.5)
    const emb = join(dir, 'speaker.json')
    await this.engine.embed(ref, emb)                     // extract speaker latents

    onProgress(0.9)
    const profile: VoiceProfile = {
      id, name, kind: 'clone', createdAt: Date.now(), isDefault: true,
      referenceWav: ref, speakerEmbedding: emb, language: 'en'
    }
    this.store.upsertProfile(profile)
    this.store.setSettings({ defaultVoiceId: id })
    onProgress(1)
    return profile
  }
}
```

```ts
// AudioService.ts — all ffmpeg work (resample/convert), same dependency as local-whisper
import { spawn } from 'child_process'
import { writeFile, rm } from 'fs/promises'
import { join, dirname } from 'path'
import { randomUUID } from 'crypto'

export class AudioService {
  private ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'

  async toMono24kWav(input: Buffer, outPath: string) {
    const tmp = join(dirname(outPath), `${randomUUID()}.webm`)
    await writeFile(tmp, input)
    await this.run(['-y', '-i', tmp, '-ac', '1', '-ar', '24000', '-sample_fmt', 's16', outPath])
    await rm(tmp, { force: true })
  }

  private run(args: string[]) {
    return new Promise<void>((resolve, reject) => {
      const ps = spawn(this.ffmpeg, args)
      ps.on('error', reject)
      ps.on('close', c => (c === 0 ? resolve() : reject(new Error('ffmpeg failed'))))
    })
  }
}
```

### 8.6 IPC wiring (`src/main/ipc.ts`)

```ts
import { ipcMain, BrowserWindow, clipboard } from 'electron'
import { IPC } from '@shared/constants'
import { Store } from './store'
import { TTSManager } from './tts/TTSManager'
import { CloneManager } from './clone/CloneManager'

export function registerIpc(ctx: { store: Store; tts: TTSManager; clone: CloneManager }) {
  const { store, tts, clone } = ctx
  const send = (ch: string, payload: unknown) =>
    BrowserWindow.getAllWindows().forEach(w => w.webContents.send(ch, payload))

  ipcMain.handle(IPC.SETTINGS_GET, () => store.getSettings())
  ipcMain.handle(IPC.SETTINGS_SET, (_e, p) => (store.setSettings(p), store.getSettings()))
  ipcMain.handle(IPC.VOICES_LIST, () => store.listProfiles())
  ipcMain.handle(IPC.VOICE_SET_DEFAULT, (_e, id) => (store.setSettings({ defaultVoiceId: id }), store.listProfiles()))
  ipcMain.handle(IPC.VOICE_DELETE, (_e, id) => (store.deleteProfile(id), store.listProfiles()))
  ipcMain.handle(IPC.HISTORY_LIST, () => store.listHistory())

  ipcMain.handle(IPC.TTS_SPEAK, async (e, req) => {
    const requestId = crypto.randomUUID()
    await tts.speak(req, (pcm, sampleRate) =>
      e.sender.send(IPC.TTS_CHUNK, { requestId, pcm: pcm.buffer, sampleRate, done: false }))
    e.sender.send(IPC.TTS_DONE, { requestId })
    return requestId
  })
  ipcMain.handle(IPC.TTS_STOP, () => tts.stop())

  // capture window streams recorded chunks here; renderer triggers create
  ipcMain.handle(IPC.CLONE_CREATE, async (_e, { audio, name }) => {
    return clone.createFromRecording(Buffer.from(audio), name, p => send(IPC.CLONE_PROGRESS, p))
  })
}
```

### 8.7 Global hotkey (`src/main/hotkey.ts`) — uiohook‑napi, like local‑whisper

```ts
import { uIOhook, UiohookKey } from 'uiohook-napi'
import { clipboard } from 'electron'
import { Store } from './store'
import { TTSManager } from './tts/TTSManager'

export function registerHotkey(store: Store, tts: TTSManager) {
  uIOhook.on('keydown', (e) => {
    // Ctrl+Shift+Y → speak whatever text is on the clipboard (offline quick-read)
    if (e.ctrlKey && e.shiftKey && e.keycode === UiohookKey.Y) {
      const text = clipboard.readText().trim()
      if (text) tts.speak({ text }, () => {/* overlay shows speaking; play in overlay */})
    }
  })
  uIOhook.start()
}
```

---

## 9. Preload scaffolding (`src/preload/index.ts`)

Expose a single typed `window.yapper` API via `contextBridge` (sandboxed, no `nodeIntegration`), mirroring local‑whisper.

```ts
import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '@shared/constants'
import type { Settings, SpeakRequest, VoiceProfile, HistoryItem, TTSChunk } from '@shared/types'

const api = {
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke(IPC.SETTINGS_GET),
    set: (p: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke(IPC.SETTINGS_SET, p)
  },
  voices: {
    list: (): Promise<VoiceProfile[]> => ipcRenderer.invoke(IPC.VOICES_LIST),
    setDefault: (id: string) => ipcRenderer.invoke(IPC.VOICE_SET_DEFAULT, id),
    remove: (id: string) => ipcRenderer.invoke(IPC.VOICE_DELETE, id)
  },
  tts: {
    speak: (req: SpeakRequest): Promise<string> => ipcRenderer.invoke(IPC.TTS_SPEAK, req),
    stop: () => ipcRenderer.invoke(IPC.TTS_STOP),
    onChunk: (cb: (c: TTSChunk) => void) => {
      const h = (_: unknown, c: TTSChunk) => cb(c)
      ipcRenderer.on(IPC.TTS_CHUNK, h)
      return () => ipcRenderer.removeListener(IPC.TTS_CHUNK, h)
    },
    onDone: (cb: (id: string) => void) => {
      const h = (_: unknown, p: { requestId: string }) => cb(p.requestId)
      ipcRenderer.on(IPC.TTS_DONE, h)
      return () => ipcRenderer.removeListener(IPC.TTS_DONE, h)
    }
  },
  clone: {
    create: (audio: ArrayBuffer, name: string): Promise<VoiceProfile> =>
      ipcRenderer.invoke(IPC.CLONE_CREATE, { audio, name }),
    onProgress: (cb: (p: number) => void) => {
      const h = (_: unknown, p: number) => cb(p)
      ipcRenderer.on(IPC.CLONE_PROGRESS, h)
      return () => ipcRenderer.removeListener(IPC.CLONE_PROGRESS, h)
    }
  },
  history: { list: (): Promise<HistoryItem[]> => ipcRenderer.invoke(IPC.HISTORY_LIST) }
}

contextBridge.exposeInMainWorld('yapper', api)
export type YapperApi = typeof api
// In renderer: declare global { interface Window { yapper: YapperApi } }
```

---

## 10. Renderer scaffolding (`src/renderer`)

Reuse local‑whisper's `cn()`, Tailwind v4 entry, Framer Motion transitions, lucide icons.

```ts
// src/renderer/lib/cn.ts  (identical to local-whisper)
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
export const cn = (...i: ClassValue[]) => twMerge(clsx(i))
```

```css
/* src/renderer/styles.css — Tailwind v4 single-line entry */
@import "tailwindcss";
```

### 10.1 Main window root + router (`src/renderer/main.tsx`)

```tsx
import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Routes, Route, NavLink } from 'react-router-dom'
import { Mic, MessageSquare, Library, Settings as Cog } from 'lucide-react'
import { Composer } from './routes/Composer'
import { VoiceStudio } from './routes/VoiceStudio'
import { Library as History } from './routes/Library'
import { Settings } from './routes/Settings'
import { cn } from './lib/cn'
import './styles.css'

const Nav = () => (
  <nav className="w-56 shrink-0 border-r border-white/10 p-3 space-y-1">
    {[
      { to: '/', icon: MessageSquare, label: 'Speak' },
      { to: '/studio', icon: Mic, label: 'Voice Studio' },
      { to: '/library', icon: Library, label: 'Library' },
      { to: '/settings', icon: Cog, label: 'Settings' }
    ].map(({ to, icon: Icon, label }) => (
      <NavLink key={to} to={to} end className={({ isActive }) =>
        cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm',
           isActive ? 'bg-white/10 text-white' : 'text-white/60 hover:bg-white/5')}>
        <Icon size={18} /> {label}
      </NavLink>
    ))}
  </nav>
)

createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <div className="flex h-screen bg-[#0b0b0f] text-white">
      <Nav />
      <main className="flex-1 overflow-auto p-6">
        <Routes>
          <Route path="/" element={<Composer />} />
          <Route path="/studio" element={<VoiceStudio />} />
          <Route path="/library" element={<History />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  </HashRouter>
)
```

### 10.2 Streaming PCM player (`src/renderer/audio/pcm-player.ts`)

Low‑latency playback of the PCM chunks streamed from the engine.

```ts
// Plays signed 16-bit PCM chunks via Web Audio with minimal latency.
export class PcmPlayer {
  private ctx = new AudioContext()
  private queueTime = 0

  reset() { this.queueTime = this.ctx.currentTime }

  enqueue(pcm: ArrayBuffer, sampleRate: number) {
    const i16 = new Int16Array(pcm)
    const f32 = new Float32Array(i16.length)
    for (let i = 0; i < i16.length; i++) f32[i] = i16[i] / 32768
    const buf = this.ctx.createBuffer(1, f32.length, sampleRate)
    buf.copyToChannel(f32, 0)
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.connect(this.ctx.destination)
    const start = Math.max(this.ctx.currentTime, this.queueTime)
    src.start(start)
    this.queueTime = start + buf.duration
  }

  stop() { this.ctx.close(); this.ctx = new AudioContext(); this.queueTime = 0 }
}
```

### 10.3 Composer route — TTS playback (`src/renderer/routes/Composer.tsx`)

```tsx
import React, { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Play, Square } from 'lucide-react'
import { PcmPlayer } from '../audio/pcm-player'
import { useVoices } from '../hooks/useVoices'

export function Composer() {
  const { voices, defaultId } = useVoices()
  const [text, setText] = useState('')
  const [voiceId, setVoiceId] = useState<string | undefined>(undefined)
  const [speaking, setSpeaking] = useState(false)
  const player = useRef(new PcmPlayer())

  useEffect(() => {
    const off1 = window.yapper.tts.onChunk(c => player.current.enqueue(c.pcm, c.sampleRate))
    const off2 = window.yapper.tts.onDone(() => setSpeaking(false))
    return () => { off1(); off2() }
  }, [])

  const speak = async () => {
    if (!text.trim()) return
    player.current.reset(); setSpeaking(true)
    await window.yapper.tts.speak({ text, voiceId: voiceId ?? defaultId ?? undefined })
  }
  const stop = () => { window.yapper.tts.stop(); player.current.stop(); setSpeaking(false) }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <textarea
        value={text} onChange={e => setText(e.target.value)}
        onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') speak() }}
        placeholder="Type something and Yapper will say it…"
        className="h-48 w-full resize-none rounded-xl bg-white/5 p-4 outline-none ring-1 ring-white/10 focus:ring-white/30" />

      <div className="flex items-center gap-3">
        <select value={voiceId ?? defaultId ?? ''} onChange={e => setVoiceId(e.target.value)}
          className="rounded-lg bg-white/5 px-3 py-2 ring-1 ring-white/10">
          {voices.map(v => <option key={v.id} value={v.id}>{v.name}{v.kind === 'clone' ? ' (your voice)' : ''}</option>)}
        </select>

        {!speaking ? (
          <motion.button whileTap={{ scale: 0.96 }} onClick={speak}
            className="flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 font-medium text-black">
            <Play size={18} /> Speak
          </motion.button>
        ) : (
          <motion.button whileTap={{ scale: 0.96 }} onClick={stop}
            className="flex items-center gap-2 rounded-lg bg-rose-500 px-4 py-2 font-medium text-black">
            <Square size={18} /> Stop
          </motion.button>
        )}
      </div>
    </div>
  )
}
```

### 10.4 Capture window — voice recording (`src/renderer/capture.tsx`)

Records the mic via `MediaRecorder` and ships the audio to main when stopped. The Voice Studio UI orchestrates start/stop over IPC; this window is hidden.

```tsx
import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'

function Capture() {
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])

  useEffect(() => {
    const startHandler = async () => {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }
      })
      chunks.current = []
      const mr = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' })
      mr.ondataavailable = e => e.data.size && chunks.current.push(e.data)
      mr.start(250) // emit every 250ms for a live level meter
      rec.current = mr
    }

    const stopHandler = async (_: unknown, name: string) => {
      const mr = rec.current; if (!mr) return
      await new Promise<void>(res => { mr.onstop = () => res(); mr.stop() })
      mr.stream.getTracks().forEach(t => t.stop())
      const blob = new Blob(chunks.current, { type: 'audio/webm' })
      const buf = await blob.arrayBuffer()
      await window.yapper.clone.create(buf, name) // → CloneManager builds profile
    }

    window.electron?.ipcRenderer.on('rec:start', startHandler)
    window.electron?.ipcRenderer.on('rec:stop', stopHandler)
  }, [])
  return null
}
createRoot(document.getElementById('root')!).render(<Capture />)
```

### 10.5 Voice Studio — recording UX (`src/renderer/routes/VoiceStudio.tsx`) — sketch

```tsx
// Shows CLONE_SCRIPT lines to read, a circular Record button with a live mic
// level ring (Framer Motion), a progress ring toward MIN_SAMPLE_SECONDS, then
// "Create Voice Profile" → window.yapper.clone.create(...) with a progress bar
// fed by window.yapper.clone.onProgress(...). On success the new cloned voice
// is set as default and appears first in the voice list.
```

---

## 11. Setup script (`scripts/setup.ps1`) — mirror local‑whisper

PowerShell, like local‑whisper. Downloads engine binaries + default assets into `resources/` so the app stays offline at runtime.

```powershell
# scripts/setup.ps1 — fetch native engines into resources/ (run once, like local-whisper)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path resources/tts, resources/tts-clone | Out-Null

# 1) Piper (fast default TTS) — analogous to local-whisper downloading whisper.cpp
#    Download piper for the platform + one default English voice (.onnx + .onnx.json)
#    e.g. https://github.com/rhasspy/piper/releases  and a voice from rhasspy/piper-voices
Write-Host "Downloading Piper TTS binary and default voice..."
# Invoke-WebRequest <piper-windows.zip> -OutFile resources/tts/piper.zip ; Expand-Archive ...
# Invoke-WebRequest <en_US-amy-medium.onnx>     -OutFile resources/tts/en_US-amy-medium.onnx
# Invoke-WebRequest <en_US-amy-medium.onnx.json>-OutFile resources/tts/en_US-amy-medium.onnx.json

# 2) Cloning sidecar (XTTS-v2 by default) — self-contained, no system Python required
Write-Host "Downloading voice-cloning engine and base weights..."
# Invoke-WebRequest <yapper-clone-win.zip> -OutFile resources/tts-clone/clone.zip ; Expand-Archive ...

Write-Host "Setup complete. Run: npm run dev"
# Prereq (system, same as local-whisper):  winget install Gyan.FFmpeg
```

---

## 12. Testing & validation plan

- **Unit (engine adapters):** mock `child_process.spawn`; assert correct argv, stdin text, abort kills the process, PCM bytes flow to `onPcm`, and sample rates are correct.
- **Unit (Store/CloneManager):** profile create/upsert/delete, "set default" exclusivity, history capping, file layout under `userData/profiles/<id>/`.
- **IPC contract tests:** every `IPC.*` channel has a handler; preload `window.yapper.*` shapes match `@shared/types`; round‑trip a `speak` and a `clone.create`.
- **Audio pipeline:** golden test — feed a known WAV through `AudioService.toMono24kWav`, assert 24 kHz / mono / s16 output; verify `PcmPlayer` schedules buffers contiguously (no gaps/overlaps) given fixed chunks.
- **Cloning quality (manual + semi‑automated):** record a fixed reference, synthesize a holdout sentence, and (a) listen, (b) optionally run a speaker‑similarity check by re‑embedding the output and comparing cosine similarity to the reference embedding (regression threshold).
- **Latency budget:** measure time‑to‑first‑PCM‑chunk for Piper (< ~300 ms) and the clone engine; fail CI if it regresses past a set ceiling on the reference machine.
- **E2E (smoke):** launch the packaged app headless‑ish, type text, Speak, assert `TTS_DONE` fires and a WAV export is produced; run the record→clone→speak loop end‑to‑end.
- **Offline guarantee:** run the full suite with network disabled after `npm run setup`; assert zero outbound connections at runtime (block in test harness / inspect with a network mock).
- **Cross‑cutting:** `npm run typecheck` clean; ESLint; `prefers-reduced-motion` disables animations; keyboard‑only nav works.

## 13. Deployment & packaging

- **Packaging:** electron‑builder (`npm run package`) → Windows NSIS installer, matching local‑whisper. Provide `electron-builder.yml` with `extraResources` mapping `resources/tts`, `resources/tts-clone`, and (if bundled) `resources/ffmpeg` so engines ship inside the app. `asarUnpack` native binaries so they're executable at runtime.
- **First‑run / model management:** to keep the installer small, ship one default Piper voice + the clone base, and let the in‑app **Settings → Models** download additional voices on demand (explicit, user‑initiated) — exactly local‑whisper's model‑manager pattern. Cache to `userData`.
- **Offline operation:** after `npm run setup` (or first‑run download), the app makes **no** network calls during normal use. State for the "offline" guarantee in the README and verify in CI (§12).
- **Native deps:** `postinstall` runs `electron-builder install-app-deps` to rebuild `uiohook-napi`/`sharp` for the Electron ABI (same as local‑whisper).
- **Auto‑update (optional):** electron‑builder + GitHub Releases via a GitHub Action on push to the default branch, mirroring local‑whisper's release automation. Keep it optional and off by default to honor the offline ethos.
- **Cross‑platform (optional):** because all OS‑specific behavior is isolated in `windows.ts`, `hotkey.ts`, and the `resources/` binaries, add macOS (`--mac`, `.dmg`) / Linux (`--linux`, AppImage) targets by supplying the platform engine binaries and signing config — no app‑logic changes.

---

## 14. Acceptance criteria (definition of done)

- [ ] App boots to the Speak screen; typing text + **Speak** produces audio within a few hundred ms using a built‑in Piper voice, fully offline.
- [ ] **Voice Studio** records a 30–60 s sample, builds a voice profile, and sets the **cloned voice as the default**.
- [ ] Speaking with the cloned voice audibly resembles the user; Stop is instant; clips appear in **Library** and can be re‑exported to WAV.
- [ ] Global hotkey reads the clipboard aloud via the overlay HUD.
- [ ] Stack, structure, build tooling, and UI/UX match local‑whisper (electron‑vite, React 19, Tailwind v4, Framer Motion, lucide, `cn()`, electron‑store, uiohook‑napi, `src/{main,renderer,preload,shared}`, three windows), and **no npm dependencies were added beyond local‑whisper's set** (native engines + ffmpeg live in `resources/`).
- [ ] `npm run typecheck` passes; tests in §12 pass; `npm run package` produces a working Windows installer that runs offline.

Deliver the full project: all files in §5, the complete `package.json`/config, working main/preload/renderer scaffolding, the engine adapters and clone pipeline, the `setup.ps1`, and a `README.md` documenting setup (`npm install` → `npm run setup` → `npm run dev`), the ffmpeg prerequisite, model management, and the offline guarantee.
