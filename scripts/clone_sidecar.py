#!/usr/bin/env python3
"""Reference implementation of Yapper's voice-cloning sidecar (XTTS-v2).

Build a self-contained `yapper-clone` binary from this with PyInstaller:

    pip install TTS torch torchaudio pyinstaller
    pyinstaller --onefile --name yapper-clone scripts/clone_sidecar.py
    # then copy dist/yapper-clone(.exe) into resources/tts-clone/

CLI contract used by src/main/tts/CloneEngine.ts:

    yapper-clone embed      --input <ref.wav> --out <speaker.json>
    yapper-clone synthesize --speaker <speaker.json> --speed <n> --pcm-out   (text on stdin)

`synthesize` streams raw little-endian signed 16-bit mono PCM @ 24kHz to stdout,
which is exactly what the Electron main process forwards to the renderer.

OpenVoice v2 or F5-TTS can be dropped in here instead — keep the same two
subcommands and the same stdout PCM format and nothing in the app changes.
"""
from __future__ import annotations

import argparse
import json
import sys


SAMPLE_RATE = 24000


def _load_model():
    import torch
    from TTS.tts.configs.xtts_config import XttsConfig
    from TTS.tts.models.xtts import Xtts
    from TTS.utils.manage import ModelManager

    # Download/cache the base weights once; offline afterwards.
    name = "tts_models/multilingual/multi-dataset/xtts_v2"
    model_path = ModelManager().download_model(name)[0]
    config = XttsConfig()
    config.load_json(f"{model_path}/config.json")
    model = Xtts.init_from_config(config)
    model.load_checkpoint(config, checkpoint_dir=model_path, eval=True)
    if torch.cuda.is_available():
        model.cuda()
    return model


def cmd_embed(args: argparse.Namespace) -> int:
    model = _load_model()
    gpt_cond_latent, speaker_embedding = model.get_conditioning_latents(
        audio_path=[args.input]
    )
    payload = {
        "language": "en",
        "gpt_cond_latent": gpt_cond_latent.cpu().tolist(),
        "speaker_embedding": speaker_embedding.cpu().tolist(),
    }
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(payload, f)
    return 0


def cmd_synthesize(args: argparse.Namespace) -> int:
    import torch

    with open(args.speaker, "r", encoding="utf-8") as f:
        spk = json.load(f)

    model = _load_model()
    text = sys.stdin.read().strip()
    if not text:
        return 0

    gpt_cond_latent = torch.tensor(spk["gpt_cond_latent"])
    speaker_embedding = torch.tensor(spk["speaker_embedding"])

    out = model.inference(
        text,
        spk.get("language", "en"),
        gpt_cond_latent,
        speaker_embedding,
        speed=args.speed,
    )
    import numpy as np

    wav = np.asarray(out["wav"], dtype=np.float32)
    pcm = np.clip(wav, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype("<i2")
    sys.stdout.buffer.write(pcm16.tobytes())
    sys.stdout.buffer.flush()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="yapper-clone")
    sub = parser.add_subparsers(dest="command", required=True)

    p_embed = sub.add_parser("embed")
    p_embed.add_argument("--input", required=True)
    p_embed.add_argument("--out", required=True)
    p_embed.set_defaults(func=cmd_embed)

    p_syn = sub.add_parser("synthesize")
    p_syn.add_argument("--speaker", required=True)
    p_syn.add_argument("--speed", type=float, default=1.0)
    p_syn.add_argument("--pcm-out", action="store_true")
    p_syn.set_defaults(func=cmd_synthesize)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
