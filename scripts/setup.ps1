# scripts/setup.ps1 — fetch native engines into resources/ (run once, like local-whisper)
#
# Downloads:
#   1) Piper (fast default TTS) + the default English voice (en_US-amy-medium)
#   2) The voice-cloning sidecar (yapper-clone), if a URL is provided
#
# After this, Yapper runs fully offline. ffmpeg is a system prerequisite:
#   winget install Gyan.FFmpeg

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = Split-Path -Parent $PSScriptRoot
$ttsDir = Join-Path $root 'resources/tts'
$cloneDir = Join-Path $root 'resources/tts-clone'
New-Item -ItemType Directory -Force -Path $ttsDir, $cloneDir | Out-Null

# --- 1) Piper binary -------------------------------------------------------
$piperVersion = '2023.11.14-2'
$piperUrl = "https://github.com/rhasspy/piper/releases/download/$piperVersion/piper_windows_amd64.zip"
$piperExe = Join-Path $ttsDir 'piper.exe'

if (Test-Path $piperExe) {
  Write-Host "Piper already present, skipping binary download."
} else {
  Write-Host "Downloading Piper $piperVersion ..."
  $tmpZip = Join-Path $env:TEMP 'piper.zip'
  $tmpDir = Join-Path $env:TEMP 'piper_extract'
  Invoke-WebRequest -Uri $piperUrl -OutFile $tmpZip
  if (Test-Path $tmpDir) { Remove-Item -Recurse -Force $tmpDir }
  Expand-Archive -Path $tmpZip -DestinationPath $tmpDir -Force
  # The archive contains a top-level `piper/` folder (exe + dlls + espeak-ng-data).
  $inner = Join-Path $tmpDir 'piper'
  $src = if (Test-Path $inner) { $inner } else { $tmpDir }
  Copy-Item -Path (Join-Path $src '*') -Destination $ttsDir -Recurse -Force
  Remove-Item -Force $tmpZip
  Remove-Item -Recurse -Force $tmpDir
  Write-Host "Piper installed to $ttsDir"
}

# --- 2) Default Piper voice (en_US-amy-medium) -----------------------------
$voiceBase = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/amy/medium'
$voiceOnnx = Join-Path $ttsDir 'en_US-amy-medium.onnx'
$voiceJson = Join-Path $ttsDir 'en_US-amy-medium.onnx.json'

if (-not (Test-Path $voiceOnnx)) {
  Write-Host "Downloading default voice en_US-amy-medium ..."
  Invoke-WebRequest -Uri "$voiceBase/en_US-amy-medium.onnx" -OutFile $voiceOnnx
  Invoke-WebRequest -Uri "$voiceBase/en_US-amy-medium.onnx.json" -OutFile $voiceJson
  Write-Host "Default voice installed."
} else {
  Write-Host "Default voice already present."
}

# --- 3) Voice-cloning sidecar ---------------------------------------------
# The cloning engine (XTTS-v2 by default) ships as a self-contained binary named
# `yapper-clone.exe` that implements:
#     yapper-clone embed      --input <ref.wav> --out <speaker.json>
#     yapper-clone synthesize --speaker <speaker.json> --speed <n> --pcm-out   (text on stdin)
#
# Provide a prebuilt sidecar URL via $env:YAPPER_CLONE_URL to auto-install it,
# or build one from scripts/clone_sidecar.py (see README "Voice cloning engine").
$cloneExe = Join-Path $cloneDir 'yapper-clone.exe'
if (Test-Path $cloneExe) {
  Write-Host "Cloning sidecar already present."
} elseif ($env:YAPPER_CLONE_URL) {
  Write-Host "Downloading cloning sidecar from `$env:YAPPER_CLONE_URL ..."
  $tmpZip = Join-Path $env:TEMP 'yapper-clone.zip'
  Invoke-WebRequest -Uri $env:YAPPER_CLONE_URL -OutFile $tmpZip
  Expand-Archive -Path $tmpZip -DestinationPath $cloneDir -Force
  Remove-Item -Force $tmpZip
  Write-Host "Cloning sidecar installed to $cloneDir"
} else {
  Write-Warning "No cloning sidecar installed. Piper TTS works now; voice cloning needs `yapper-clone`."
  Write-Host "  See README → 'Voice cloning engine' to build it from scripts/clone_sidecar.py,"
  Write-Host "  or re-run with: `$env:YAPPER_CLONE_URL='<zip url>'; npm run setup"
}

Write-Host ""
Write-Host "Setup complete. Prerequisite: winget install Gyan.FFmpeg"
Write-Host "Next: npm run dev"
