# Tilawa

Recite a Quran verse out loud and see, word by word, what the app heard. Speech recognition runs on your device; no audio leaves it.

![Home](docs/screenshots/home.png)

## What it does

You pick a surah and an ayah (or a range), press the microphone and recite. The app records the audio, runs an on-device speech recognition model (Tilawi FastConformer, CTC) through ONNX Runtime, aligns the recognised words with the verse text, and shows which words were heard, missed or different. An audio lab screen shows each processing step on your real recording.

It compares **text**, not Tajweed: it does not judge pronunciation, durations or recitation rules. A red word means the model did not hear that word; the error can come from the reciter or from the model.

## Features

- All 114 surahs, search by number or name, common passages, verse ranges
- On-device ASR: Android (onnxruntime-react-native) and browser (onnxruntime-web, WebAssembly)
- Word-by-word result with a match score per verse
- Audio lab: waveform, preprocessing, spectrum, spectrogram, Mel filter bank, frame-by-frame model output, alignment
- Import an audio file instead of recording
- Light and dark themes
- The interface is currently in French

## Screenshots

| Surah list | Recite |
|---|---|
| ![Surah list](docs/screenshots/surah-list.png) | ![Recite](docs/screenshots/recite.png) |

Mobile (390x844):

![Mobile home](docs/screenshots/home-mobile.png)

## Tech stack

Expo SDK 54, React Native 0.81, Expo Router 6, TypeScript, onnxruntime-react-native and onnxruntime-web, `@tilawi/*` ASR packages, Vitest.

## Architecture

```mermaid
flowchart LR
  Mic[Recorder / file import] --> Audio[core/audio: WAV, mono, resample]
  Audio --> DSP[core/dsp: FFT, STFT, Mel]
  Audio --> ASR[core/asr: FastConformer ONNX + CTC decode]
  ASR --> Align[core/alignment: Arabic normalisation + word alignment]
  Quran[core/quran: Tanzil text] --> Align
  Align --> UI[Expo Router screens]
  DSP --> UI
```

`src/core` is pure TypeScript tested in Node. `src/platform` has `.native.ts` / `.web.ts` adapters for microphone, model loading, file import and playback.

## Prerequisites

- Node.js 20+ (LTS) and npm
- Web: a recent Chrome or Edge, microphone permission
- Android: Android SDK + NDK, a phone with USB debugging (or an emulator). Expo Go does **not** work because of the native modules.
- Internet on first setup, to download the model (about 88 MB) from Hugging Face

## Install and run

```bash
cd app
npm ci
npm run fetch-assets     # downloads model + Quran data into app/assets/model, verifies SHA-256
```

`npm ci` runs `postinstall`, which applies a `patch-package` patch and copies the onnxruntime-web runtime into `app/public/ort/`. That runtime file, `ort-wasm-simd-threaded.wasm` (14.8 MB), is committed on purpose so the web build works out of the box.

Web:

```bash
npm run web              # expo start --web, then open the printed URL
```

Android (development build):

```bash
npm run android          # expo run:android
```

Tests, lint and type check:

```bash
npm test
npm run lint
npx tsc --noEmit
```

Some integration tests need audio clips that are not distributed (see below) and are skipped when absent.

## Project structure

| Path | Content |
|---|---|
| `app/app/` | Expo Router screens (home, surahs, verses, recite, results, lab, about, options) |
| `app/src/core/` | audio, dsp, quran, alignment, asr, pipeline (pure TypeScript, tested) |
| `app/src/platform/` | native and web adapters |
| `app/src/state/`, `app/src/ui/` | React state, components, charts |
| `app/assets/model/` | model and data files (git-ignored, fetched), `TANZIL-NOTICE.txt` |
| `app/public/ort/` | onnxruntime-web runtime for the browser |
| `app/scripts/` | `fetch-assets.mjs`, `copy-ort-wasm.mjs` |
| `docs/screenshots/` | README screenshots |
| `tools/spike/` | model benchmark script and results |

## Data and licences

| Item | Source | Licence |
|---|---|---|
| Quran text (`text_uthmani`) | [Tanzil Project](https://tanzil.net), Uthmani, riwayah Hafs | CC-BY-3.0, verbatim copy only |
| ASR model | [muhdur/tilawi-fastconformer-quran](https://huggingface.co/muhdur/tilawi-fastconformer-quran) | CC-BY-4.0 |
| Base model | NVIDIA `stt_ar_fastconformer_hybrid_large_pcd_v1.0` | CC-BY-4.0 |
| `@tilawi/*` packages | Muhammed Durakovic | MIT |
| Fonts Amiri Quran, Inter | `@expo-google-fonts` | SIL OFL |

The Quran text is shown unmodified and credited with a link in the About screen. The full Tanzil copyright notice is kept in [app/assets/model/TANZIL-NOTICE.txt](app/assets/model/TANZIL-NOTICE.txt) and must be shipped unchanged. Evaluation clips come from the Tadabur dataset (CC-BY-NC-4.0) and are not redistributed here.

## Roadmap

- Measure latency and memory on real phones
- English interface
- iOS build
- More reciting styles beyond Hafs murattal
- Tajweed-aware feedback

## Limits

Transcription-based only; the match score compares two texts and is not a model confidence. Results were measured on a PC with 8 studio clips.

## Author

Youssef Keskes
