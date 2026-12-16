import { UiLanguage } from "../types/config";

export const UI_LANGUAGES: { code: UiLanguage; label: string }[] = [
  { code: "ru", label: "Русский" },
  { code: "en", label: "English" },
  { code: "de", label: "Deutsch" },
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
      toggleOverlay: "Включение и выключение",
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
      toggleOverlay: "Power On / Off",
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
      toggleOverlay: "Ein- / Ausschalten",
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
};
