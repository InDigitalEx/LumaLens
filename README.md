<div align="center">
  <img src="docs/assets/lumalens-logo.png" alt="LumaLens Logo" width="128" height="128" />
  <h1>LumaLens</h1>
  <p><strong>Real-Time Gaming Screen Translator Overlay</strong></p>
  <p>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/Rust-2021-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust" />
    <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
    <img src="https://img.shields.io/badge/ONNX-DirectML-005CED?style=flat-square" alt="ONNX DirectML" />
    <img src="https://img.shields.io/badge/License-MIT-green?style=flat-square" alt="MIT License" />
  </p>
</div>

**LumaLens** is a lightweight, anti-cheat-safe Windows desktop application for real-time translation of game subtitles, HUD elements, and on-screen stats. Built with **Tauri v2 (Rust)** and **React + TypeScript + Framer Motion**.

---

## Key Features

- **Anti-Cheat Safe External Overlay:** Uses a standard transparent, click-through OS window (`WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOACTIVATE`) with zero DLL injection, DirectX hooking, or game memory reading.
- **Selectable Capture Pipeline:** Switch between **DXGI Desktop Duplication**, **Windows Graphics Capture (WGC)**, and **GDI BitBlt** with live performance & resource ratings.
- **Dual OCR Architecture:**
  - **Windows.Media.Ocr (WinRT):** Zero GPU load, instant startup, built into Windows 10/11.
  - **PP-OCRv4 (ONNX Runtime + DirectML):** GPU-accelerated neural OCR for stylized game fonts, outlines, and noisy scenes — downloadable in 1 click directly inside the app.
- **Frame Diff CPU/GPU Saver:** Fast pixel-diff detection skips OCR and translation completely whenever on-screen text has not changed.
- **6 Translation Providers + In-Memory Cache:** Google Translate (no key), Google Cloud Translation API, Google Gemini AI, OpenAI / GPT, DeepL, and local offline **Ollama**.
- **Multi-Zone & Full-Screen Support:** Interactive on-screen zone editor for independent capture and output regions (overlay in-place, separate floating zone, or full-screen capture).
- **Borderless Text Presets & Themes:** 5 customizable text presets (*Cinema Clean*, *Cyber-HUD Neon*, *Glassmorphism*, *Stealth Minimal*, *Gold RPG Lore*), 3 studio themes, auto-hide timer, and smooth animations.
- **System Tray, Hotkeys & Autostart:** Localized tray menu, `Auto` / `On-Demand` / `Hold-to-Peek` modes, global shortcuts, and Windows autostart (`--minimized`).
- **Multilingual UI:** Русский, English, Українська, Deutsch, 日本語, 中文.

---

## Architecture Pipeline

```text
Screen Region (DXGI / WGC / GDI)
  └─▶ Frame Diff Check (skip unchanged frames)
        └─▶ Upscale + Contrast Boost
              └─▶ OCR (Windows WinRT OCR / PP-OCRv4 ONNX DirectML)
                    └─▶ LRU Translation Cache
                          └─▶ Translator (Google / Gemini / OpenAI / DeepL / Ollama)
                                └─▶ Transparent Click-Through Overlay
```

---

## Project Structure

```text
LumaLens/
├── .github/workflows/
│   └── release.yml              # CI/CD: automated Windows release & installer builds
├── docs/assets/
│   └── lumalens-logo.png        # Application icon asset
├── scripts/
│   ├── build-release.ps1        # Optimized release & NSIS/MSI installer builder
│   └── build-release.bat        # One-click Windows build launcher
├── src/                         # Frontend (React 18 + TypeScript + Tailwind + Framer Motion)
│   ├── components/
│   │   ├── SettingsWindow.tsx   # Main settings studio & live pipeline monitor
│   │   ├── OnboardingWizard.tsx # First-run interactive setup wizard
│   │   ├── OverlayWindow.tsx    # Borderless click-through translation overlay
│   │   ├── ZoneEditorWindow.tsx # Visual multi-zone & full-screen editor
│   │   └── InfoTooltip.tsx      # Contextual hover tooltips
│   ├── i18n/translations.ts     # 6-language UI localization
│   ├── presets/visualPresets.ts # Text presets & UI themes
│   └── types/config.ts          # Shared TypeScript interfaces
├── src-tauri/                   # Backend (Rust + Tauri v2 + Windows API)
│   ├── src/
│   │   ├── capture.rs           # DXGI / WGC / GDI capture, frame diff & preprocessing
│   │   ├── ocr.rs               # Windows.Media.Ocr + PP-OCRv4 ONNX DirectML + model downloader
│   │   ├── translator.rs        # Multi-provider async translator with caching
│   │   ├── worker.rs            # Background zone scanner & DPI-aware coordinate mapper
│   │   ├── tray.rs              # Dynamic localized system tray menu & status icon
│   │   ├── config.rs            # Persistent JSON configuration in AppData
│   │   └── lib.rs               # Tauri commands, Win32 overlay flags, hotkeys & autostart
│   ├── Cargo.toml               # Dependencies & LTO release optimizations
│   └── tauri.conf.json          # Window & NSIS/MSI installer configuration
├── CONTRIBUTING.md
├── LICENSE
└── README.md
```

---

## Building from Source (Windows)

### Prerequisites
- [Node.js 20+](https://nodejs.org/)
- [Rust (rustup)](https://rustup.rs/)
- [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (*Desktop development with C++*)

### Development
```bash
npm install
npm run tauri dev
```

### Optimized Release & Installers
Run `scripts\build-release.bat` or:
```powershell
.\scripts\build-release.ps1
```
Release artifacts are generated in:
- **Executable:** `src-tauri/target/release/lumalens.exe`
- **Installers:** `src-tauri/target/release/bundle/nsis/` and `src-tauri/target/release/bundle/msi/`
