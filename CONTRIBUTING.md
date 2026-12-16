# Contributing to LumaLens

Thank you for your interest in contributing to **LumaLens**!

## Development Setup
1. Install **Node.js 20+**, **Rust (stable)**, and **Microsoft C++ Build Tools** (Windows).
2. Clone the repository and run:
   ```bash
   npm install
   npm run tauri dev
   ```
3. Before opening a Pull Request, ensure:
   - TypeScript compiles cleanly (`npm run build`).
   - Rust compiles cleanly (`cargo check` inside `src-tauri/`).
   - No hardcoded API keys or local model binaries are committed.
