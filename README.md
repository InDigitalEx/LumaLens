<div align="center">
  <img src="docs/assets/lumalens-logo.png" alt="Логотип LumaLens" width="128" height="128" />
  <h1>LumaLens</h1>
  <p><strong>Игровой оверлей-переводчик экрана в реальном времени</strong></p>
  <p>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/Rust-2021-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust" />
    <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
    <img src="https://img.shields.io/badge/ONNX-DirectML-005CED?style=flat-square" alt="ONNX DirectML" />
    <img src="https://img.shields.io/badge/License-MIT-green?style=flat-square" alt="MIT License" />
  </p>
</div>

**LumaLens** — лёгкое и безопасное для античитов настольное приложение для Windows, предназначенное для перевода игровых субтитров, элементов интерфейса, диалогов и характеристик на экране в реальном времени. Построено на **Tauri v2 (Rust)** и **React + TypeScript + Tailwind CSS + Framer Motion**.

---

## Основные возможности

- **Безопасный внешний оверлей (Anti-Cheat Safe):** использует стандартное прозрачное, клик-сквозное окно Windows (`WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOACTIVATE`) и защиту от повторного захвата (`WDA_EXCLUDEFROMCAPTURE`) — без инъекций DLL, хуков DirectX и чтения памяти игры.
- **Выбираемый конвейер захвата экрана:** переключение между **DXGI Desktop Duplication**, **Windows Graphics Capture (WGC)** и **GDI BitBlt** с наглядными оценками скорости, нагрузки на ЦП и совместимости.
- **Три движка распознавания текста (OCR):**
  - **Windows.Media.Ocr (WinRT):** встроен в Windows 10/11, мгновенный запуск и минимальная нагрузка на систему.
  - **PP-OCRv4 Fast (ONNX + DirectML, ~15 МБ):** быстрая нейросетевая модель с GPU-ускорением через DirectML для стилизованных игровых шрифтов.
  - **PP-OCRv4 Server HD (ONNX + DirectML, ~203 МБ):** высокоточная нейросетевая модель для мелкого текста, сложных фонов и обводок.
  - **Загрузка моделей в 1 клик:** удобное модальное окно с описанием модели и анимированным прогресс-баром прямо внутри приложения и в мастере первичной настройки.
- **Умная фильтрация и экономия ресурсов:** быстрое сравнение кадров (Frame Diff) пропускает неизменившиеся области, а фильтр языка/шума отсеивает случайные символы и текст, уже написанный на целевом языке.
- **6 провайдеров перевода + кеширование в памяти:** Google Translate (без ключа), Google Cloud Translation API, Google Gemini AI, OpenAI / GPT, DeepL и локальный офлайн-перевод через **Ollama**.
- **Интерактивный редактор зон и выделенный режим «Весь экран»:**
  - Независимые рамки захвата и вывода (отдельное плавающее окно, вывод поверх оригинала или режим **«Весь экран»**, автоматически отключающий прочие зоны).
  - Режим **«На своих местах»** (Spatial Layout) — каждый блок переведённого текста отображается ровно в той позиции зоны, где он был найден в оригинале.
  - Переименование зон в реальном времени, скрытие выключенных зон, отображение примера текста прямо в зоне вывода и полный редактор стилей внутри редактора зон.
- **Тонкая настройка стиля текста и тем:** 5 готовых пресетов (*Cinema Clean*, *Cyber-HUD Neon*, *Glassmorphism*, *Stealth Minimal*, *Gold RPG Lore*), выбор шрифта, насыщенности, выравнивания, размера, обводки, тени, свечения, фона, скругления углов, палитра цветов текста, режим мгновенного переключения без анимации и 3 темы оформления (*Glassmorphism*, *Cyber-HUD*, *Fluent Minimal*).
- **Системный трей, горячие клавиши и автозапуск:** единый переключатель работы (ВКЛ/ВЫКЛ в шапке, по хоткею и в трее), стилизованные иконки меню трея, режимы `Авто` / `По кнопке` / `Удержание`, запись горячих клавиш и автозапуск Windows (`--minimized`).
- **Мультиязычный интерфейс:** Русский, English, Deutsch.

---

## Архитектура конвейера

```text
Область экрана (DXGI / WGC / GDI)
  └─▶ Проверка изменений кадра (Frame Diff)
        └─▶ Апскейл + усиление контраста
              └─▶ OCR (Windows WinRT / PP-OCRv4 Fast / PP-OCRv4 HD ONNX DirectML)
                    └─▶ Фильтр шума и целевого языка + LRU-кеш переводов
                          └─▶ Переводчик (Google / Gemini / OpenAI / DeepL / Ollama)
                                └─▶ Прозрачный клик-сквозной оверлей (с сохранением координат)
```

---

## Структура проекта

```text
LumaLens/
├── .github/workflows/
│   └── release.yml                # CI/CD: автоматическая сборка Windows-релиза и установщиков
├── docs/assets/
│   └── lumalens-logo.png          # Логотип приложения
├── scripts/
│   ├── build-release.ps1          # Скрипт оптимизированной релизной сборки и NSIS/MSI
│   └── build-release.bat          # Запуск сборки на Windows в один клик
├── src/                           # Фронтенд (React 18 + TypeScript + Tailwind + Framer Motion)
│   ├── components/
│   │   ├── SettingsWindow.tsx     # Главное окно настроек и монитор конвейера
│   │   ├── OnboardingWizard.tsx   # Мастер первичной настройки
│   │   ├── OverlayWindow.tsx      # Прозрачный клик-сквозной оверлей вывода перевода
│   │   ├── ZoneEditorWindow.tsx   # Визуальный редактор зон и стилей
│   │   ├── ModelDownloadModal.tsx # Модальное окно загрузки нейросетевых моделей OCR
│   │   ├── HotkeyInput.tsx        # Компонент записи глобальных горячих клавиш
│   │   ├── ToggleSwitch.tsx       # Стилизованный переключатель
│   │   └── InfoTooltip.tsx        # Контекстные подсказки
│   ├── i18n/translations.ts       # Локализация интерфейса (Русский, English, Deutsch)
│   ├── presets/visualPresets.ts   # Пресеты стилей текста, палитра и темы интерфейса
│   └── types/config.ts            # Общие TypeScript-интерфейсы конфигурации
├── src-tauri/                     # Бэкенд (Rust + Tauri v2 + Windows API)
│   ├── icons/                     # Иконки приложения, статуса трея и пунктов меню трея
│   ├── src/
│   │   ├── capture.rs             # Захват DXGI / WGC / GDI, Frame Diff и предобработка
│   │   ├── ocr.rs                 # Windows.Media.Ocr + PP-OCRv4 Fast/HD ONNX + загрузчик
│   │   ├── translator.rs          # Асинхронный переводчик для 6 провайдеров + кеш
│   │   ├── worker.rs              # Фоновый сканер зон и маппер координат с учётом DPI
│   │   ├── tray.rs                # Динамическое локализованное меню трея с иконками
│   │   ├── config.rs              # Сохранение JSON-конфигурации в AppData
│   │   └── lib.rs                 # Команды Tauri, Win32-флаги оверлея, хоткеи и автозапуск
│   ├── Cargo.toml                 # Зависимости и LTO-оптимизации релизной сборки
│   └── tauri.conf.json            # Настройки окон и установщиков NSIS/MSI
├── CONTRIBUTING.md
├── LICENSE
└── README.md
```

---

## Сборка из исходников (Windows)

### Требования
- [Node.js 20+](https://nodejs.org/)
- [Rust (rustup)](https://rustup.rs/)
- [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (*Разработка классических приложений на C++*)

### Режим разработки
```bash
npm install
npm run tauri dev
```

### Оптимизированная релизная сборка и установщики
Запустите `scripts\build-release.bat` или выполните в PowerShell:
```powershell
.\scripts\build-release.ps1
```

Готовые файлы сборки появятся в каталогах:
- **Исполняемый файл:** `src-tauri/target/release/lumalens.exe`
- **Установщики:** `src-tauri/target/release/bundle/nsis/` и `src-tauri/target/release/bundle/msi/`
