import { UiLanguage } from "../types/config";

export const UI_LANGUAGES: { code: UiLanguage; label: string }[] = [
  { code: "ru", label: "Русский" },
  { code: "en", label: "English" },
  { code: "uk", label: "Українська" },
  { code: "de", label: "Deutsch" },
  { code: "ja", label: "日本語" },
  { code: "zh", label: "中文" },
];

export const TRANSLATION_LANGUAGES = [
  { code: "auto", label: "Auto-Detect" },
  { code: "en", label: "English" },
  { code: "ru", label: "Русский" },
  { code: "ja", label: "日本語 (Japanese)" },
  { code: "zh", label: "中文 (Chinese)" },
  { code: "ko", label: "한국어 (Korean)" },
  { code: "de", label: "Deutsch" },
  { code: "fr", label: "Français" },
  { code: "es", label: "Español" },
  { code: "uk", label: "Українська" },
  { code: "pl", label: "Polski" },
];

export interface Dictionary {
  appSubtitle: string;
  tabs: {
    general: string;
    captureOcr: string;
    translator: string;
    zones: string;
    hotkeys: string;
    system: string;
  };
  status: {
    active: string;
    paused: string;
    overlayOn: string;
    overlayOff: string;
    openZones: string;
    translateNow: string;
    hideToTray: string;
  };
  general: {
    uiLanguage: string;
    uiTheme: string;
    sourceLang: string;
    targetLang: string;
    mode: string;
    modeAuto: string;
    modeHotkey: string;
    modeHold: string;
    minimizeToTray: string;
    startMinimized: string;
  };
  captureOcr: {
    captureMethod: string;
    ocrEngine: string;
    scanInterval: string;
    diffThreshold: string;
    upscaleFactor: string;
    contrastBoost: string;
  };
  translator: {
    engine: string;
    testInput: string;
    testButton: string;
    apiKey: string;
    model: string;
    baseUrl: string;
  };
  zones: {
    addZone: string;
    openEditor: string;
    outputMode: string;
    modeSeparate: string;
    modeInPlace: string;
    visualPreset: string;
    fontSize: string;
    outlineWidth: string;
    glowIntensity: string;
    backdropOpacity: string;
    animation: string;
    previewText: string;
  };
  hotkeys: {
    toggleOverlay: string;
    translateOnce: string;
    holdToPeek: string;
    openZoneEditor: string;
  };
  editor: {
    title: string;
    hint: string;
    captureBox: string;
    outputBox: string;
    saveAndClose: string;
  };
}

export const I18N: Record<UiLanguage, Dictionary> = {
  ru: {
    appSubtitle: "Игровой оверлей перевода в реальном времени",
    tabs: {
      general: "Общие и Языки",
      captureOcr: "Захват и OCR",
      translator: "Переводчик",
      zones: "Зоны и Дизайн",
      hotkeys: "Горячие клавиши",
      system: "Система и Трей",
    },
    status: {
      active: "Автоперевод активен",
      paused: "На паузе",
      overlayOn: "Оверлей показан",
      overlayOff: "Оверлей скрыт",
      openZones: "Редактор зон",
      translateNow: "Перевести сейчас",
      hideToTray: "Свернуть в трей",
    },
    general: {
      uiLanguage: "Язык интерфейса",
      uiTheme: "Стиль оформления приложения",
      sourceLang: "Язык в игре (источник)",
      targetLang: "Переводить на",
      mode: "Режим работы",
      modeAuto: "Авто в реальном времени (по смене кадра)",
      modeHotkey: "По горячей клавише (On-Demand)",
      modeHold: "Удержание клавиши (Hold-to-Peek)",
      minimizeToTray: "Сворачивать в системный трей при закрытии",
      startMinimized: "Запускать свёрнутым в трей",
    },
    captureOcr: {
      captureMethod: "Метод захвата экрана",
      ocrEngine: "Движок распознавания текста (OCR)",
      scanInterval: "Интервал проверки зоны (мс)",
      diffThreshold: "Порог изменения кадра (экономия ЦП)",
      upscaleFactor: "Апскейл мелкого шрифта (1.0x – 2.5x)",
      contrastBoost: "Усиление контраста субтитров",
    },
    translator: {
      engine: "Сервис / модель перевода",
      testInput: "Тестовая фраза из игры...",
      testButton: "Проверить перевод",
      apiKey: "API ключ",
      model: "Модель",
      baseUrl: "URL сервера / API",
    },
    zones: {
      addZone: "Добавить зону",
      openEditor: "Выделить зоны на экране",
      outputMode: "Где выводить перевод",
      modeSeparate: "Отдельная зона вывода",
      modeInPlace: "Поверх зоны захвата",
      visualPreset: "Пресет стиля текста (без рамок)",
      fontSize: "Размер шрифта",
      outlineWidth: "Обводка текста",
      glowIntensity: "Свечение (Glow)",
      backdropOpacity: "Прозрачность подложки",
      animation: "Анимация текста",
      previewText: "Вы обнаружили древний артефакт. Нажмите [E], чтобы забрать.",
    },
    hotkeys: {
      toggleOverlay: "Показать / скрыть оверлей",
      translateOnce: "Разовый перевод по кнопке",
      holdToPeek: "Показать перевод при удержании",
      openZoneEditor: "Открыть редактор зон",
    },
    editor: {
      title: "Редактор зон LumaLens",
      hint: "Перетаскивайте и растягивайте синие зоны (захват) и фиолетовые зоны (вывод). Нажмите «Сохранить» для возврата.",
      captureBox: "Захват",
      outputBox: "Вывод",
      saveAndClose: "Сохранить и закрыть",
    },
  },
  en: {
    appSubtitle: "Real-Time Gaming Translation Overlay",
    tabs: {
      general: "General & Languages",
      captureOcr: "Capture & OCR",
      translator: "Translator",
      zones: "Zones & Visuals",
      hotkeys: "Hotkeys",
      system: "System & Tray",
    },
    status: {
      active: "Auto-Translate Active",
      paused: "Paused",
      overlayOn: "Overlay Visible",
      overlayOff: "Overlay Hidden",
      openZones: "Zone Editor",
      translateNow: "Translate Now",
      hideToTray: "Minimize to Tray",
    },
    general: {
      uiLanguage: "Interface Language",
      uiTheme: "Studio Visual Theme",
      sourceLang: "Game Language (Source)",
      targetLang: "Translate To",
      mode: "Translation Mode",
      modeAuto: "Real-Time Auto (on frame change)",
      modeHotkey: "On-Demand Hotkey",
      modeHold: "Hold-to-Peek Key",
      minimizeToTray: "Minimize to system tray on close",
      startMinimized: "Start minimized to tray",
    },
    captureOcr: {
      captureMethod: "Screen Capture Method",
      ocrEngine: "OCR Recognition Engine",
      scanInterval: "Zone Scan Interval (ms)",
      diffThreshold: "Frame Diff Threshold (CPU saver)",
      upscaleFactor: "Small Font Upscale (1.0x – 2.5x)",
      contrastBoost: "Subtitle Contrast Boost",
    },
    translator: {
      engine: "Translation Provider",
      testInput: "Test game subtitle...",
      testButton: "Test Translate",
      apiKey: "API Key",
      model: "Model",
      baseUrl: "Endpoint / Base URL",
    },
    zones: {
      addZone: "Add Zone",
      openEditor: "Edit Zones on Screen",
      outputMode: "Translation Placement",
      modeSeparate: "Separate Output Zone",
      modeInPlace: "Overlay Over Capture Zone",
      visualPreset: "Text Visual Preset (Borderless)",
      fontSize: "Font Size",
      outlineWidth: "Text Outline",
      glowIntensity: "Neon Glow",
      backdropOpacity: "Backdrop Opacity",
      animation: "Text Animation",
      previewText: "You discovered an ancient relic. Press [E] to collect.",
    },
    hotkeys: {
      toggleOverlay: "Toggle Overlay Show / Hide",
      translateOnce: "Translate Once (On-Demand)",
      holdToPeek: "Hold-to-Peek Translation",
      openZoneEditor: "Open Zone Editor",
    },
    editor: {
      title: "LumaLens Zone Editor",
      hint: "Drag and resize cyan boxes (Capture) and violet boxes (Output). Click Save when done.",
      captureBox: "Capture",
      outputBox: "Output",
      saveAndClose: "Save & Close",
    },
  },
  uk: {
    appSubtitle: "Ігровий оверлей перекладу в реальному часі",
    tabs: {
      general: "Загальні та Мови",
      captureOcr: "Захоплення та OCR",
      translator: "Перекладач",
      zones: "Зони та Дизайн",
      hotkeys: "Гарячі клавіші",
      system: "Система та Трей",
    },
    status: {
      active: "Автопереклад активний",
      paused: "На паузі",
      overlayOn: "Оверлей увімкнено",
      overlayOff: "Оверлей приховано",
      openZones: "Редактор зон",
      translateNow: "Перекласти зараз",
      hideToTray: "Згорнути в трей",
    },
    general: {
      uiLanguage: "Мова інтерфейсу",
      uiTheme: "Стиль оформлення",
      sourceLang: "Мова у грі",
      targetLang: "Перекладати на",
      mode: "Режим роботи",
      modeAuto: "Авто в реальному часі",
      modeHotkey: "За гарячою клавішею",
      modeHold: "Утримання клавіші",
      minimizeToTray: "Згортати в трей при закритті",
      startMinimized: "Запускати згорнутим у трей",
    },
    captureOcr: {
      captureMethod: "Метод захоплення екрана",
      ocrEngine: "Рушій розпізнавання (OCR)",
      scanInterval: "Інтервал сканування (мс)",
      diffThreshold: "Поріг зміни кадру",
      upscaleFactor: "Апскейл шрифту",
      contrastBoost: "Підсилення контрасту",
    },
    translator: {
      engine: "Сервіс перекладу",
      testInput: "Тестовий текст з гри...",
      testButton: "Перевірити",
      apiKey: "API ключ",
      model: "Модель",
      baseUrl: "URL сервера",
    },
    zones: {
      addZone: "Додати зону",
      openEditor: "Виділити зони на екрані",
      outputMode: "Розташування перекладу",
      modeSeparate: "Окрема зона виводу",
      modeInPlace: "Поверх зони захоплення",
      visualPreset: "Пресет стилю тексту",
      fontSize: "Розмір шрифту",
      outlineWidth: "Обведення",
      glowIntensity: "Світіння",
      backdropOpacity: "Прозорість фону",
      animation: "Анімація тексту",
      previewText: "Ви знайшли стародавній артефакт. Натисніть [E].",
    },
    hotkeys: {
      toggleOverlay: "Показати / приховати оверлей",
      translateOnce: "Разовий переклад",
      holdToPeek: "Показ при утриманні",
      openZoneEditor: "Відкрити редактор зон",
    },
    editor: {
      title: "Редактор зон LumaLens",
      hint: "Перетягуйте зони захоплення та виводу на екрані.",
      captureBox: "Захоплення",
      outputBox: "Вивід",
      saveAndClose: "Зберегти та закрити",
    },
  },
  de: {
    appSubtitle: "Echtzeit-Übersetzungs-Overlay für Spiele",
    tabs: {
      general: "Allgemein & Sprachen",
      captureOcr: "Aufnahme & OCR",
      translator: "Übersetzer",
      zones: "Zonen & Design",
      hotkeys: "Hotkeys",
      system: "System & Tray",
    },
    status: {
      active: "Auto-Übersetzung aktiv",
      paused: "Pausiert",
      overlayOn: "Overlay sichtbar",
      overlayOff: "Overlay ausgeblendet",
      openZones: "Zonen-Editor",
      translateNow: "Jetzt übersetzen",
      hideToTray: "In Tray minimieren",
    },
    general: {
      uiLanguage: "Oberflächensprache",
      uiTheme: "Design-Stil",
      sourceLang: "Spielsprache",
      targetLang: "Übersetzen in",
      mode: "Modus",
      modeAuto: "Echtzeit-Auto",
      modeHotkey: "Per Hotkey",
      modeHold: "Gedrückt halten",
      minimizeToTray: "Beim Schließen in Tray minimieren",
      startMinimized: "Minimiert starten",
    },
    captureOcr: {
      captureMethod: "Aufnahmemethode",
      ocrEngine: "OCR-Engine",
      scanInterval: "Scan-Intervall (ms)",
      diffThreshold: "Bildänderungsschwelle",
      upscaleFactor: "Schrift-Skalierung",
      contrastBoost: "Kontrastverstärkung",
    },
    translator: {
      engine: "Übersetzungsdienst",
      testInput: "Test-Untertitel...",
      testButton: "Testen",
      apiKey: "API-Schlüssel",
      model: "Modell",
      baseUrl: "Server-URL",
    },
    zones: {
      addZone: "Zone hinzufügen",
      openEditor: "Zonen am Bildschirm wählen",
      outputMode: "Textposition",
      modeSeparate: "Separate Ausgabezone",
      modeInPlace: "Über der Aufnahmezone",
      visualPreset: "Text-Preset",
      fontSize: "Schriftgröße",
      outlineWidth: "Kontur",
      glowIntensity: "Leuchten",
      backdropOpacity: "Hintergrund-Transparenz",
      animation: "Animation",
      previewText: "Du hast ein altes Relikt entdeckt. Drücke [E].",
    },
    hotkeys: {
      toggleOverlay: "Overlay ein-/ausblenden",
      translateOnce: "Einmal übersetzen",
      holdToPeek: "Halten zum Anzeigen",
      openZoneEditor: "Zonen-Editor öffnen",
    },
    editor: {
      title: "LumaLens Zonen-Editor",
      hint: "Ziehe Aufnahme- und Ausgabezonen an die gewünschte Stelle.",
      captureBox: "Aufnahme",
      outputBox: "Ausgabe",
      saveAndClose: "Speichern & Schließen",
    },
  },
  ja: {
    appSubtitle: "リアルタイムゲーム翻訳オーバーレイ",
    tabs: {
      general: "一般・言語",
      captureOcr: "キャプチャ・OCR",
      translator: "翻訳エンジン",
      zones: "ゾーン・デザイン",
      hotkeys: "ホットキー",
      system: "システム・トレイ",
    },
    status: {
      active: "自動翻訳オン",
      paused: "一時停止",
      overlayOn: "オーバーレイ表示中",
      overlayOff: "非表示",
      openZones: "ゾーン編集",
      translateNow: "今すぐ翻訳",
      hideToTray: "トレイに格納",
    },
    general: {
      uiLanguage: "UI言語",
      uiTheme: "テーマ",
      sourceLang: "ゲームの言語",
      targetLang: "翻訳先の言語",
      mode: "翻訳モード",
      modeAuto: "リアルタイム自動",
      modeHotkey: "ホットキー押下時",
      modeHold: "キー長押し表示",
      minimizeToTray: "閉じる時にトレイへ格納",
      startMinimized: "トレイ格納状態で起動",
    },
    captureOcr: {
      captureMethod: "キャプチャ方式",
      ocrEngine: "OCRエンジン",
      scanInterval: "スキャン間隔 (ms)",
      diffThreshold: "変化検出閾値",
      upscaleFactor: "文字拡大倍率",
      contrastBoost: "コントラスト強調",
    },
    translator: {
      engine: "翻訳プロバイダー",
      testInput: "テスト字幕...",
      testButton: "翻訳テスト",
      apiKey: "APIキー",
      model: "モデル",
      baseUrl: "URL",
    },
    zones: {
      addZone: "ゾーン追加",
      openEditor: "画面でゾーン選択",
      outputMode: "出力位置",
      modeSeparate: "別の出力ゾーン",
      modeInPlace: "キャプチャ領域に重ねる",
      visualPreset: "テキストプリセット",
      fontSize: "フォントサイズ",
      outlineWidth: "縁取り",
      glowIntensity: "発光",
      backdropOpacity: "背景の不透明度",
      animation: "アニメーション",
      previewText: "古代の遺物を発見しました。[E]を押して取得。",
    },
    hotkeys: {
      toggleOverlay: "オーバーレイ表示切替",
      translateOnce: "1回翻訳",
      holdToPeek: "長押し表示",
      openZoneEditor: "ゾーン編集を開く",
    },
    editor: {
      title: "LumaLens ゾーンエディタ",
      hint: "キャプチャ範囲と出力範囲をドラッグで調整してください。",
      captureBox: "キャプチャ",
      outputBox: "出力",
      saveAndClose: "保存して閉じる",
    },
  },
  zh: {
    appSubtitle: "实时游戏画面翻译悬浮窗",
    tabs: {
      general: "常规与语言",
      captureOcr: "捕获与 OCR",
      translator: "翻译引擎",
      zones: "区域与外观",
      hotkeys: "快捷键",
      system: "系统与托盘",
    },
    status: {
      active: "实时翻译中",
      paused: "已暂停",
      overlayOn: "悬浮窗已显示",
      overlayOff: "悬浮窗已隐藏",
      openZones: "区域编辑",
      translateNow: "立即翻译",
      hideToTray: "最小化到托盘",
    },
    general: {
      uiLanguage: "界面语言",
      uiTheme: "界面风格",
      sourceLang: "游戏源语言",
      targetLang: "目标语言",
      mode: "翻译模式",
      modeAuto: "实时自动翻译",
      modeHotkey: "快捷键单次翻译",
      modeHold: "按住显示翻译",
      minimizeToTray: "关闭时最小化到托盘",
      startMinimized: "启动时最小化",
    },
    captureOcr: {
      captureMethod: "屏幕捕获方式",
      ocrEngine: "OCR 识别引擎",
      scanInterval: "扫描间隔 (ms)",
      diffThreshold: "画面变化阈值",
      upscaleFactor: "小字体放大倍率",
      contrastBoost: "字幕对比度增强",
    },
    translator: {
      engine: "翻译服务",
      testInput: "输入测试字幕...",
      testButton: "测试翻译",
      apiKey: "API 密钥",
      model: "模型",
      baseUrl: "接口地址",
    },
    zones: {
      addZone: "添加区域",
      openEditor: "在屏幕上框选区域",
      outputMode: "译文显示位置",
      modeSeparate: "独立输出区域",
      modeInPlace: "覆盖原文字区域",
      visualPreset: "文字样式预设",
      fontSize: "字体大小",
      outlineWidth: "描边宽度",
      glowIntensity: "霓虹发光",
      backdropOpacity: "背景透明度",
      animation: "文字动画",
      previewText: "你发现了一件远古遗物，按 [E] 拾取。",
    },
    hotkeys: {
      toggleOverlay: "显示 / 隐藏悬浮窗",
      translateOnce: "单次翻译",
      holdToPeek: "按住显示",
      openZoneEditor: "打开区域编辑器",
    },
    editor: {
      title: "LumaLens 区域编辑器",
      hint: "拖动并调整捕获框与输出框位置，完成后点击保存。",
      captureBox: "捕获区",
      outputBox: "输出区",
      saveAndClose: "保存并关闭",
    },
  },
};
