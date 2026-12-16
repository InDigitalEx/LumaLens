import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Globe,
  Keyboard,
  Layers,
  Maximize2,
  Minus,
  Play,
  Plus,
  Power,
  RotateCcw,
  Scan,
  Settings2,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import {
  AppConfig,
  CaptureMethod,
  ModelDownloadProgress,
  ModelsStatus,
  OcrEngine,
  PipelineStatusPayload,
  TranslationZone,
  UiTheme,
} from "../types/config";
import { I18N, TRANSLATION_LANGUAGES, UI_LANGUAGES } from "../i18n/translations";
import { UI_THEMES, VISUAL_PRESETS } from "../presets/visualPresets";
import { InfoTooltip } from "./InfoTooltip";
import { OnboardingWizard, TRANSLATOR_INFO } from "./OnboardingWizard";
import { HotkeyInput } from "./HotkeyInput";

type TabId = "general" | "captureOcr" | "translator" | "zones" | "hotkeys" | "system";

function MetricBar({
  label,
  value,
  color = "bg-cyan-400",
}: {
  label: string;
  value: number;
  color?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 text-[10px]">
      <span className="opacity-65 w-24 truncate">{label}</span>
      <div className="flex gap-1 flex-1">
        {[1, 2, 3, 4, 5].map((step) => (
          <motion.div
            key={step}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.25, delay: step * 0.03 }}
            className={`h-1.5 flex-1 rounded-full ${
              step <= value ? color : "bg-white/10"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

const CAPTURE_OPTIONS: {
  id: CaptureMethod;
  title: string;
  descRu: string;
  descEn: string;
  speed: number;
  efficiency: number;
  compat: number;
}[] = [
  {
    id: "dxgi",
    title: "DXGI Desktop Duplication",
    descRu:
      "Читает нужную зону прямо из буфера видеокарты. Минимальная задержка и почти нулевая нагрузка на ЦП.",
    descEn:
      "Reads the target region directly from the GPU frame buffer. Lowest latency and near-zero CPU overhead.",
    speed: 5,
    efficiency: 5,
    compat: 4,
  },
  {
    id: "wgc",
    title: "Windows Graphics Capture (WGC)",
    descRu:
      "Современный API Windows 10/11. Отлично работает с отдельными окнами игр, даже если поверх открыты другие окна.",
    descEn:
      "Modern Windows 10/11 capture API. Cleanly captures game windows even when other windows overlap.",
    speed: 4,
    efficiency: 4,
    compat: 5,
  },
  {
    id: "gdi",
    title: "GDI BitBlt",
    descRu:
      "Классический программный захват через ЦП. Надёжный запасной вариант для любых систем и драйверов.",
    descEn:
      "Classic CPU-based screen copy. Reliable fallback for any system or older drivers.",
    speed: 3,
    efficiency: 2,
    compat: 5,
  },
];

const OCR_OPTIONS: {
  id: OcrEngine;
  title: string;
  descRu: string;
  descEn: string;
  speed: number;
  lightweight: number;
  gameQuality: number;
}[] = [
  {
    id: "windows_ocr",
    title: "Windows OCR (WinRT)",
    descRu:
      "Встроенный движок Windows 10/11. Мгновенный отклик, 0% нагрузки на видеокарту, идеален для чёткого интерфейса.",
    descEn:
      "Built-in Windows 10/11 engine. Instant response, 0% GPU load, ideal for crisp UI and clean subtitles.",
    speed: 5,
    lightweight: 5,
    gameQuality: 3,
  },
  {
    id: "onnx_directml",
    title: "PP-OCRv4 (ONNX DirectML)",
    descRu:
      "Нейросетевой OCR с ускорением на любой видеокарте (NVIDIA/AMD/Intel). Лучше всех читает игровые шрифты и обводку.",
    descEn:
      "Neural OCR accelerated on any GPU via DirectML. Best accuracy for stylized game fonts, outlines, and noisy scenes.",
    speed: 4,
    lightweight: 3,
    gameQuality: 5,
  },
];

export function SettingsWindow() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("general");
  const [selectedZoneId, setSelectedZoneId] = useState<string>("");
  const [testInput, setTestInput] = useState("Hold [E] to breach the security door.");
  const [testResult, setTestResult] = useState("");
  const [testing, setTesting] = useState(false);
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatusPayload | null>(null);
  const [modelsStatus, setModelsStatus] = useState<ModelsStatus | null>(null);
  const [downloadingModels, setDownloadingModels] = useState(false);
  const [dlProgress, setDlProgress] = useState<ModelDownloadProgress | null>(null);
  const [dlError, setDlError] = useState("");

  useEffect(() => {
    invoke<AppConfig>("get_config")
      .then((cfg) => {
        setConfig(cfg);
        if (!cfg.firstRunCompleted) setShowWizard(true);
        if (cfg.zones.length > 0) setSelectedZoneId(cfg.zones[0].id);
        invoke<ModelsStatus>("check_ppocr_models", {
          modelsDir: cfg.onnxModelsDir,
        })
          .then(setModelsStatus)
          .catch(() => {});
      })
      .catch(() => {});

    const unlistenCfg = listen<AppConfig>("config-updated", (e) => {
      setConfig(e.payload);
    });
    const unlistenStatus = listen<PipelineStatusPayload>("pipeline-status", (e) => {
      setPipelineStatus(e.payload);
    });
    const unlistenDl = listen<ModelDownloadProgress>("model-download-progress", (e) => {
      setDlProgress(e.payload);
    });
    return () => {
      unlistenCfg.then((fn) => fn());
      unlistenStatus.then((fn) => fn());
      unlistenDl.then((fn) => fn());
    };
  }, []);

  if (!config) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#090C14] text-cyan-300 text-sm rounded-2xl">
        Loading LumaLens...
      </div>
    );
  }

  const updateAndSave = async (next: AppConfig) => {
    setConfig(next);
    await invoke("save_config", { newConfig: next }).catch(() => {});
  };

  if (showWizard) {
    return (
      <OnboardingWizard
        config={config}
        onSave={updateAndSave}
        onFinish={(openZones) => {
          setShowWizard(false);
          if (openZones) invoke("open_zone_editor");
        }}
      />
    );
  }

  const t = I18N[config.uiLanguage] || I18N.ru;
  const isRu = config.uiLanguage === "ru" || config.uiLanguage === "uk";
  const theme = UI_THEMES[config.uiTheme] || UI_THEMES.glass;
  const activeZone =
    config.zones.find((z) => z.id === selectedZoneId) || config.zones[0];

  const updateZone = (patch: Partial<TranslationZone>) => {
    if (!activeZone) return;
    const nextZones = config.zones.map((z) =>
      z.id === activeZone.id ? { ...z, ...patch } : z
    );
    updateAndSave({ ...config, zones: nextZones });
  };

  const runTestTranslation = async () => {
    setTesting(true);
    try {
      const out = await invoke<string>("test_translation", { text: testInput });
      setTestResult(out);
    } catch (err) {
      setTestResult(String(err));
    } finally {
      setTesting(false);
    }
  };

  const handleDownloadModels = async () => {
    setDownloadingModels(true);
    setDlError("");
    try {
      const status = await invoke<ModelsStatus>("download_ppocr_models", {
        modelsDir: config.onnxModelsDir,
      });
      setModelsStatus(status);
    } catch (err) {
      setDlError(String(err));
    } finally {
      setDownloadingModels(false);
    }
  };

  const tabs: { id: TabId; label: string; icon: JSX.Element }[] = [
    { id: "general", label: t.tabs.general, icon: <Globe className="w-4 h-4" /> },
    { id: "captureOcr", label: t.tabs.captureOcr, icon: <Scan className="w-4 h-4" /> },
    { id: "translator", label: t.tabs.translator, icon: <Sparkles className="w-4 h-4" /> },
    { id: "zones", label: t.tabs.zones, icon: <Layers className="w-4 h-4" /> },
    { id: "hotkeys", label: t.tabs.hotkeys, icon: <Keyboard className="w-4 h-4" /> },
    { id: "system", label: t.tabs.system, icon: <Settings2 className="w-4 h-4" /> },
  ];

  return (
    <div
      className={`w-full h-full flex flex-col rounded-2xl border ${theme.border} ${theme.shell} overflow-hidden`}
    >
      {/* Custom Titlebar */}
      <div
        data-tauri-drag-region
        className={`flex items-center justify-between px-5 py-3.5 border-b ${theme.border}`}
      >
        <div className="flex items-center gap-3 pointer-events-none">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-400 to-violet-500 flex items-center justify-center shadow-[0_0_15px_rgba(0,240,255,0.4)]">
            <Sliders className="w-4 h-4 text-slate-950" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide flex items-center gap-2">
              LumaLens
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  config.autoTranslateActive
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400/30"
                    : "bg-amber-500/20 text-amber-300 border border-amber-400/30"
                }`}
              >
                {config.autoTranslateActive ? t.status.active : t.status.paused}
              </span>
            </div>
            <div className="text-[11px] opacity-60">{t.appSubtitle}</div>
          </div>
        </div>

        {/* Quick Actions & Window Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const nextActive = !config.autoTranslateActive;
              updateAndSave({
                ...config,
                autoTranslateActive: nextActive,
                overlayVisible: nextActive,
              });
            }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition border ${
              config.autoTranslateActive
                ? "bg-cyan-500/20 border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30"
                : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {config.autoTranslateActive ? (isRu ? "ВКЛ" : "ON") : (isRu ? "ВЫКЛ" : "OFF")}
          </button>

          <button
            onClick={() => invoke("hide_to_tray")}
            title={t.status.hideToTray}
            className="p-1.5 rounded-lg hover:bg-white/10 opacity-70 hover:opacity-100 transition"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            onClick={() => invoke("hide_to_tray")}
            title={t.status.hideToTray}
            className="p-1.5 rounded-lg hover:bg-red-500/20 hover:text-red-300 opacity-70 hover:opacity-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <aside className={`w-60 p-3 border-r ${theme.border} flex flex-col gap-1.5`}>
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium transition text-left ${
                  active
                    ? "text-white bg-white/10 shadow-sm"
                    : "opacity-65 hover:opacity-100 hover:bg-white/5"
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="active-tab-pill"
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-cyan-400"
                  />
                )}
                <span className={active ? theme.accent : ""}>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}

          {/* Live Pipeline Status Monitor */}
          <div className="mt-auto space-y-2 pt-3 border-t border-white/10">
            <div className="p-2.5 rounded-xl bg-black/30 border border-white/10 text-[10px] space-y-1">
              <div className="flex items-center justify-between font-semibold text-cyan-300">
                <span className="flex items-center gap-1">
                  <Activity className="w-3 h-3" />
                  {isRu ? "Монитор" : "Live Status"}
                </span>
                {pipelineStatus && (
                  <span className="opacity-75">{pipelineStatus.latencyMs} ms</span>
                )}
              </div>
              <div className="opacity-70 truncate">
                {config.zones.filter((z) => z.enabled).length === 0
                  ? isRu
                    ? "Нет активных зон перевода"
                    : "No active translation zones"
                  : pipelineStatus
                    ? pipelineStatus.ok
                      ? pipelineStatus.translatedText || "OK"
                      : pipelineStatus.message
                    : isRu
                      ? "Ожидание текста в зоне..."
                      : "Waiting for text in zone..."}
              </div>
            </div>

            <button
              onClick={() => invoke("test_overlay")}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-[11px] font-medium text-cyan-200 transition"
            >
              <Eye className="w-3.5 h-3.5" />
              {isRu ? "Тест оверлея на экране" : "Test Overlay on Screen"}
            </button>

            <button
              onClick={() => invoke("open_zone_editor")}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-xs font-semibold text-violet-200 transition"
            >
              <Layers className="w-4 h-4" />
              {t.status.openZones}
            </button>
          </div>
        </aside>

        {/* Tab Body */}
        <main className="flex-1 p-6 overflow-y-auto space-y-4">
          {/* Always-Visible Current Mode & Active Pipeline Strip */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-black/35 border border-white/10 text-[11px] flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="opacity-55 mr-0.5">{isRu ? "Режим:" : "Mode:"}</span>
              <button
                onClick={() => setActiveTab("general")}
                className="px-2 py-0.5 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 font-semibold transition"
              >
                {config.translationMode === "auto"
                  ? isRu ? "Авто" : "Auto"
                  : config.translationMode === "hotkey"
                    ? isRu ? "По кнопке" : "Hotkey"
                    : isRu ? "Удержание" : "Hold"}
              </button>
              <span className="opacity-35">•</span>
              <button
                onClick={() => setActiveTab("captureOcr")}
                className="px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-white/90 font-medium transition"
              >
                {config.captureMethod.toUpperCase()}
              </button>
              <span className="opacity-35">→</span>
              <button
                onClick={() => setActiveTab("captureOcr")}
                className="px-2 py-0.5 rounded-md bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 font-medium transition"
              >
                {config.ocrEngine === "onnx_directml" ? "PP-OCRv4" : "WinOCR"}
              </button>
              <span className="opacity-35">→</span>
              <button
                onClick={() => setActiveTab("translator")}
                className="px-2 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-medium transition"
              >
                {TRANSLATOR_INFO.find((x) => x.id === config.translatorEngine)?.name ||
                  config.translatorEngine}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setActiveTab("general")}
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition ${
                  config.autoHideSeconds === 0
                    ? "bg-white/5 hover:bg-white/10 text-slate-300"
                    : "bg-amber-500/15 hover:bg-amber-500/25 text-amber-200"
                }`}
              >
                {isRu ? "Автоскрытие:" : "Auto-hide:"}{" "}
                {config.autoHideSeconds === 0
                  ? isRu ? "Выкл" : "Off"
                  : `${config.autoHideSeconds}s`}
              </button>
              <button
                onClick={() => setActiveTab("general")}
                className="px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 font-mono text-[10px] text-slate-300 transition"
              >
                {config.sourceLang.toUpperCase()} → {config.targetLang.toUpperCase()}
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              {activeTab === "general" && (
                <>
                  <div className={`${theme.panel} p-5 grid grid-cols-2 gap-4`}>
                    <div>
                      <label className="block text-xs opacity-70 mb-1.5">
                        {t.general.uiLanguage}
                      </label>
                      <select
                        value={config.uiLanguage}
                        onChange={(e) =>
                          updateAndSave({
                            ...config,
                            uiLanguage: e.target.value as AppConfig["uiLanguage"],
                          })
                        }
                        className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs outline-none"
                      >
                        {UI_LANGUAGES.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs opacity-70 mb-1.5">
                        {t.general.uiTheme}
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(["glass", "cyber", "fluent"] as UiTheme[]).map((th) => (
                          <button
                            key={th}
                            onClick={() => updateAndSave({ ...config, uiTheme: th })}
                            className={`px-2 py-2 rounded-xl text-[11px] font-medium border transition ${
                              config.uiTheme === th
                                ? "border-cyan-400 bg-cyan-400/15 text-cyan-200"
                                : "border-white/10 bg-black/25 opacity-70 hover:opacity-100"
                            }`}
                          >
                            {UI_THEMES[th].name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs opacity-70 mb-1.5">
                        {t.general.sourceLang}
                        <InfoTooltip
                          text={
                            isRu
                              ? "Язык текста внутри самой игры. Для Windows OCR убедитесь, что этот языковой пакет установлен в Windows, либо выберите PP-OCRv4."
                              : "Language of the text inside the game."
                          }
                        />
                      </label>
                      <select
                        value={config.sourceLang}
                        onChange={(e) =>
                          updateAndSave({ ...config, sourceLang: e.target.value })
                        }
                        className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs outline-none"
                      >
                        {TRANSLATION_LANGUAGES.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs opacity-70 mb-1.5">
                        {t.general.targetLang}
                      </label>
                      <select
                        value={config.targetLang}
                        onChange={(e) =>
                          updateAndSave({ ...config, targetLang: e.target.value })
                        }
                        className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs outline-none"
                      >
                        {TRANSLATION_LANGUAGES.filter((l) => l.code !== "auto").map(
                          (l) => (
                            <option key={l.code} value={l.code}>
                              {l.label}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  </div>

                  <div className={`${theme.panel} p-5 space-y-3`}>
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-semibold opacity-80">
                        {t.general.mode}
                      </div>
                      <button
                        onClick={() => setShowWizard(true)}
                        className="flex items-center gap-1.5 text-[11px] text-cyan-300 hover:underline"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        {isRu ? "Запустить мастер настройки" : "Run Setup Wizard"}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { id: "auto", label: t.general.modeAuto },
                        { id: "hotkey", label: t.general.modeHotkey },
                        { id: "hold", label: t.general.modeHold },
                      ].map((m) => (
                        <button
                          key={m.id}
                          onClick={() =>
                            updateAndSave({
                              ...config,
                              translationMode: m.id as AppConfig["translationMode"],
                            })
                          }
                          className={`p-3 rounded-xl border text-xs text-left transition ${
                            config.translationMode === m.id
                              ? "border-cyan-400 bg-cyan-500/15 text-white"
                              : "border-white/10 bg-black/20 opacity-70 hover:opacity-100"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Prominent Auto-Hide Mode Card */}
                  <div className={`${theme.panel} p-5 space-y-3`}>
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold opacity-90 flex items-center gap-1.5">
                          <EyeOff className="w-4 h-4 text-cyan-300" />
                          {isRu ? "Режим автоскрытия перевода" : "Overlay Auto-Hide Mode"}
                          <InfoTooltip
                            text={
                              isRu
                                ? "Если включено, переведённый текст автоматически исчезает с экрана через заданное число секунд. «Выкл» — текст остаётся на экране, пока не изменится."
                                : "Automatically hides translated text after a set delay. 'Off' keeps text visible until it changes."
                            }
                          />
                        </div>
                        <div className="text-[11px] opacity-65 mt-0.5">
                          {config.autoHideSeconds === 0
                            ? isRu
                              ? "Сейчас: Выкл (перевод остаётся на экране постоянно)"
                              : "Current: Off (translation stays visible)"
                            : isRu
                              ? `Сейчас: скрывать через ${config.autoHideSeconds} сек.`
                              : `Current: hide after ${config.autoHideSeconds}s`}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {[
                          { val: 0, label: isRu ? "Выкл" : "Off" },
                          { val: 3, label: "3s" },
                          { val: 6, label: "6s" },
                          { val: 10, label: "10s" },
                          { val: 15, label: "15s" },
                        ].map((preset) => (
                          <button
                            key={preset.val}
                            onClick={() =>
                              updateAndSave({ ...config, autoHideSeconds: preset.val })
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                              config.autoHideSeconds === preset.val
                                ? "border-cyan-400 bg-cyan-500/20 text-white"
                                : "border-white/10 bg-black/25 opacity-70 hover:opacity-100"
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 pt-1">
                      <span className="text-[11px] opacity-60 w-12">
                        {config.autoHideSeconds === 0 ? (isRu ? "Выкл" : "Off") : `${config.autoHideSeconds}s`}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={20}
                        value={config.autoHideSeconds}
                        onChange={(e) =>
                          updateAndSave({
                            ...config,
                            autoHideSeconds: Number(e.target.value),
                          })
                        }
                        className="flex-1 accent-cyan-400"
                      />
                    </div>
                  </div>
                </>
              )}

              {activeTab === "captureOcr" && (
                <div className="space-y-4">
                  {/* Capture Method Cards */}
                  <div className={`${theme.panel} p-5 space-y-3`}>
                    <div className="text-xs font-semibold opacity-85">
                      {t.captureOcr.captureMethod}
                      <InfoTooltip
                        text={
                          isRu
                            ? "Способ получения картинки с экрана. DXGI — самый быстрый и лёгкий; WGC — лучше при перекрытии окон; GDI — запасной."
                            : "How LumaLens captures screen regions. DXGI is fastest."
                        }
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {CAPTURE_OPTIONS.map((opt) => {
                        const selected = config.captureMethod === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() =>
                              updateAndSave({ ...config, captureMethod: opt.id })
                            }
                            className={`p-3.5 rounded-xl border text-left transition flex flex-col gap-2.5 ${
                              selected
                                ? "border-cyan-400 bg-cyan-500/15 shadow-[0_0_16px_rgba(0,240,255,0.12)]"
                                : "border-white/10 bg-black/25 opacity-75 hover:opacity-100"
                            }`}
                          >
                            <div className="text-xs font-semibold text-white">
                              {opt.title}
                            </div>
                            <div className="text-[11px] opacity-70 leading-relaxed flex-1">
                              {isRu ? opt.descRu : opt.descEn}
                            </div>
                            <div className="space-y-1.5 pt-1 border-t border-white/10">
                              <MetricBar
                                label={isRu ? "Скорость" : "Speed"}
                                value={opt.speed}
                                color="bg-cyan-400"
                              />
                              <MetricBar
                                label={isRu ? "Лёгкость ЦП" : "CPU Lightness"}
                                value={opt.efficiency}
                                color="bg-emerald-400"
                              />
                              <MetricBar
                                label={isRu ? "Совместимость" : "Compatibility"}
                                value={opt.compat}
                                color="bg-violet-400"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* OCR Engine Cards */}
                  <div className={`${theme.panel} p-5 space-y-3`}>
                    <div className="text-xs font-semibold opacity-85">
                      {t.captureOcr.ocrEngine}
                      <InfoTooltip
                        text={
                          isRu
                            ? "Движок, который превращает картинку с экрана в текст. Windows OCR встроен в ОС, а PP-OCRv4 — нейросеть для сложных игровых шрифтов."
                            : "Engine that converts screen pixels to text."
                        }
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {OCR_OPTIONS.map((opt) => {
                        const selected = config.ocrEngine === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() =>
                              updateAndSave({ ...config, ocrEngine: opt.id })
                            }
                            className={`p-4 rounded-xl border text-left transition flex flex-col gap-2.5 ${
                              selected
                                ? "border-cyan-400 bg-cyan-500/15 shadow-[0_0_16px_rgba(0,240,255,0.12)]"
                                : "border-white/10 bg-black/25 opacity-75 hover:opacity-100"
                            }`}
                          >
                            <div className="text-xs font-semibold text-white flex items-center gap-2">
                              <Cpu className="w-3.5 h-3.5 text-cyan-300" />
                              {opt.title}
                            </div>
                            <div className="text-[11px] opacity-70 leading-relaxed flex-1">
                              {isRu ? opt.descRu : opt.descEn}
                            </div>
                            <div className="space-y-1.5 pt-1 border-t border-white/10">
                              <MetricBar
                                label={isRu ? "Скорость" : "Speed"}
                                value={opt.speed}
                                color="bg-cyan-400"
                              />
                              <MetricBar
                                label={isRu ? "Экономия ГП/ЦП" : "Low Load"}
                                value={opt.lightweight}
                                color="bg-emerald-400"
                              />
                              <MetricBar
                                label={isRu ? "Шрифты игр" : "Game Fonts"}
                                value={opt.gameQuality}
                                color="bg-violet-400"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* ONNX DirectML Sub-Settings & 1-Click Model Downloader */}
                    {config.ocrEngine === "onnx_directml" && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="mt-2 p-4 rounded-xl bg-black/35 border border-cyan-500/25 space-y-3"
                      >
                        <div className="grid grid-cols-2 gap-4 items-center">
                          <div>
                            <div className="text-[11px] font-medium text-cyan-200 mb-1.5">
                              {isRu ? "Ускоритель ONNX" : "ONNX Execution Provider"}
                              <InfoTooltip
                                text={
                                  isRu
                                    ? "DirectML переносит вычисления нейросети на видеокарту (NVIDIA/AMD/Intel) — распознавание становится в 3–4 раза быстрее."
                                    : "DirectML runs neural OCR on your GPU for 3-4x faster speed."
                                }
                              />
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={() =>
                                  updateAndSave({ ...config, onnxUseGpu: true })
                                }
                                className={`flex-1 py-1.5 rounded-lg text-[11px] font-medium border transition ${
                                  config.onnxUseGpu
                                    ? "border-cyan-400 bg-cyan-500/20 text-white"
                                    : "border-white/10 bg-white/5 opacity-65"
                                }`}
                              >
                                DirectML (GPU)
                              </button>
                              <button
                                onClick={() =>
                                  updateAndSave({ ...config, onnxUseGpu: false })
                                }
                                className={`flex-1 py-1.5 rounded-lg text-[11px] font-medium border transition ${
                                  !config.onnxUseGpu
                                    ? "border-cyan-400 bg-cyan-500/20 text-white"
                                    : "border-white/10 bg-white/5 opacity-65"
                                }`}
                              >
                                CPU
                              </button>
                            </div>
                          </div>

                          <div className="text-[11px] opacity-80 leading-relaxed">
                            {isRu
                              ? "Модели скачиваются и хранятся автоматически внутри приложения — ничего искать и распаковывать вручную не нужно."
                              : "Models are downloaded and managed automatically by LumaLens."}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-4">
                          <div className="text-[11px]">
                            {modelsStatus?.installed ? (
                              <span className="text-emerald-300 flex items-center gap-1.5 font-medium">
                                <CheckCircle2 className="w-4 h-4" />
                                {isRu
                                  ? "Модели PP-OCRv4 установлены и готовы к работе"
                                  : "PP-OCRv4 models installed and ready"}
                              </span>
                            ) : (
                              <span className="text-amber-200/90">
                                {isRu
                                  ? "Модели не установлены — нажмите «Скачать», чтобы активировать нейросетевой OCR (~15 МБ)."
                                  : "Models not installed yet. Click Download (~15 MB) to enable."}
                              </span>
                            )}
                            {dlProgress && downloadingModels && (
                              <div className="mt-1.5">
                                <div className="text-[10px] text-cyan-300 mb-1">
                                  {dlProgress.status} ({dlProgress.percent}%)
                                </div>
                                <div className="w-64 h-1.5 bg-white/10 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-cyan-400 transition-all"
                                    style={{ width: `${dlProgress.percent}%` }}
                                  />
                                </div>
                              </div>
                            )}
                            {dlError && (
                              <div className="text-red-400 mt-1">{dlError}</div>
                            )}
                          </div>

                          <button
                            onClick={handleDownloadModels}
                            disabled={downloadingModels}
                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs shrink-0 ${theme.accentBg}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                            {downloadingModels
                              ? isRu
                                ? "Скачивание..."
                                : "Downloading..."
                              : modelsStatus?.installed
                                ? isRu
                                  ? "Переустановить модели"
                                  : "Reinstall Models"
                                : isRu
                                  ? "Скачать PP-OCRv4"
                                  : "Download PP-OCRv4"}
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </div>

                  {/* Preprocessing Sliders */}
                  <div className={`${theme.panel} p-5 grid grid-cols-3 gap-4`}>
                    <div>
                      <label className="block text-xs opacity-70 mb-1">
                        {t.captureOcr.scanInterval}: {config.scanIntervalMs} ms
                        <InfoTooltip
                          text={
                            isRu
                              ? "Как часто проверять экран на появление новых субтитров. 200–300 мс — идеальный баланс скорости и нагрузки."
                              : "How often to check the zone for text changes."
                          }
                        />
                      </label>
                      <input
                        type="range"
                        min={100}
                        max={1000}
                        step={50}
                        value={config.scanIntervalMs}
                        onChange={(e) =>
                          updateAndSave({
                            ...config,
                            scanIntervalMs: Number(e.target.value),
                          })
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs opacity-70 mb-1">
                        {t.captureOcr.upscaleFactor}: {config.upscaleFactor.toFixed(1)}x
                        <InfoTooltip
                          text={
                            isRu
                              ? "Увеличивает мелкий игровой шрифт перед распознаванием. 1.5x–2.0x резко повышает точность чтения."
                              : "Upscales small game text before OCR for higher accuracy."
                          }
                        />
                      </label>
                      <input
                        type="range"
                        min={1.0}
                        max={2.5}
                        step={0.1}
                        value={config.upscaleFactor}
                        onChange={(e) =>
                          updateAndSave({
                            ...config,
                            upscaleFactor: Number(e.target.value),
                          })
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-4">
                      <input
                        id="contrastBoost"
                        type="checkbox"
                        checked={config.contrastBoost}
                        onChange={(e) =>
                          updateAndSave({
                            ...config,
                            contrastBoost: e.target.checked,
                          })
                        }
                        className="accent-cyan-400 w-4 h-4"
                      />
                      <label htmlFor="contrastBoost" className="text-xs">
                        {t.captureOcr.contrastBoost}
                        <InfoTooltip
                          text={
                            isRu
                              ? "Отделяет яркие буквы субтитров от пёстрого фона игры перед подачей в OCR."
                              : "Separates bright subtitle text from noisy game backgrounds."
                          }
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "translator" && (
                <div className="space-y-4">
                  {/* Detailed Translator Cards */}
                  <div className={`${theme.panel} p-5 space-y-3`}>
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-semibold opacity-85">
                        {t.translator.engine}
                      </div>
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                          {isRu ? "Бесплатно" : "Free"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/25">
                          {isRu ? "Требуется API / Платный" : "API Key / Paid"}
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {TRANSLATOR_INFO.map((tr) => {
                        const selected = config.translatorEngine === tr.id;
                        return (
                          <button
                            key={tr.id}
                            onClick={() =>
                              updateAndSave({ ...config, translatorEngine: tr.id })
                            }
                            className={`p-3.5 rounded-xl border text-left transition flex flex-col gap-2 ${
                              selected
                                ? "border-cyan-400 bg-cyan-500/15 shadow-[0_0_14px_rgba(0,240,255,0.12)]"
                                : "border-white/10 bg-black/25 opacity-75 hover:opacity-100"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-white">
                                {tr.name}
                              </span>
                              <span
                                className={`text-[9px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                                  tr.isPaid
                                    ? "bg-amber-500/20 text-amber-200 border border-amber-400/30"
                                    : "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                                }`}
                              >
                                {isRu ? tr.badgeRu : tr.badgeEn}
                              </span>
                            </div>
                            <div className="text-[11px] opacity-75 leading-relaxed">
                              {isRu ? tr.descRu : tr.descEn}
                            </div>
                            <div className="text-[10px] text-cyan-300/90 flex-1">
                              + {isRu ? tr.prosRu : tr.prosEn}
                            </div>
                            <div className="space-y-1 pt-2 border-t border-white/10">
                              <MetricBar
                                label={isRu ? "Скорость" : "Speed"}
                                value={tr.speed}
                                color="bg-cyan-400"
                              />
                              <MetricBar
                                label={isRu ? "Качество" : "Quality"}
                                value={tr.quality}
                                color="bg-violet-400"
                              />
                              <MetricBar
                                label={isRu ? "Выгода" : "Economy"}
                                value={tr.economy}
                                color="bg-emerald-400"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Provider API Keys, Step-by-Step Guide & Live Test */}
                  <div className={`${theme.panel} p-5 space-y-4`}>
                    {(() => {
                      const activeTr = TRANSLATOR_INFO.find(
                        (x) => x.id === config.translatorEngine
                      );
                      const steps = isRu ? activeTr?.stepsRu : activeTr?.stepsEn;
                      if (!steps || steps.length === 0) return null;
                      return (
                        <div className="p-3.5 rounded-xl bg-black/35 border border-cyan-500/25 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                            <BookOpen className="w-3.5 h-3.5" />
                            {isRu
                              ? `Пошаговый гайд: ${activeTr?.name}`
                              : `Step-by-step setup: ${activeTr?.name}`}
                          </div>
                          <ol className="space-y-1 text-[11px] text-slate-300 list-decimal list-inside">
                            {steps.map((step, idx) => (
                              <li key={idx} className="leading-relaxed">
                                {step}
                              </li>
                            ))}
                          </ol>
                        </div>
                      );
                    })()}
                    {config.translatorEngine === "google_cloud" && (
                      <input
                        type="password"
                        placeholder={t.translator.apiKey}
                        value={config.apiKeys.googleCloudKey}
                        onChange={(e) =>
                          updateAndSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, googleCloudKey: e.target.value },
                          })
                        }
                        className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                      />
                    )}

                    {config.translatorEngine === "gemini" && (
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="password"
                          placeholder={t.translator.apiKey}
                          value={config.apiKeys.geminiKey}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, geminiKey: e.target.value },
                            })
                          }
                          className="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder={t.translator.model}
                          value={config.apiKeys.geminiModel}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, geminiModel: e.target.value },
                            })
                          }
                          className="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                    )}

                    {config.translatorEngine === "openai" && (
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="password"
                          placeholder={t.translator.apiKey}
                          value={config.apiKeys.openaiKey}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, openaiKey: e.target.value },
                            })
                          }
                          className="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder={t.translator.model}
                          value={config.apiKeys.openaiModel}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, openaiModel: e.target.value },
                            })
                          }
                          className="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                    )}

                    {config.translatorEngine === "deepl" && (
                      <input
                        type="password"
                        placeholder={t.translator.apiKey}
                        value={config.apiKeys.deeplKey}
                        onChange={(e) =>
                          updateAndSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, deeplKey: e.target.value },
                          })
                        }
                        className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                      />
                    )}

                    {config.translatorEngine === "ollama" && (
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder={t.translator.baseUrl}
                          value={config.apiKeys.ollamaUrl}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, ollamaUrl: e.target.value },
                            })
                          }
                          className="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder={t.translator.model}
                          value={config.apiKeys.ollamaModel}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, ollamaModel: e.target.value },
                            })
                          }
                          className="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={testInput}
                        onChange={(e) => setTestInput(e.target.value)}
                        placeholder={t.translator.testInput}
                        className="flex-1 bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                      />
                      <button
                        onClick={runTestTranslation}
                        disabled={testing}
                        className={`px-4 py-2 rounded-xl text-xs transition ${theme.accentBg}`}
                      >
                        {testing ? "..." : t.translator.testButton}
                      </button>
                    </div>
                    {testResult && (
                      <div className="p-3 rounded-xl bg-black/40 border border-cyan-500/20 text-xs text-cyan-200">
                        {testResult}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === "zones" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 flex-wrap">
                      {config.zones.map((z) => (
                        <button
                          key={z.id}
                          onClick={() => setSelectedZoneId(z.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                            z.id === activeZone.id
                              ? "border-cyan-400 bg-cyan-500/20 text-white"
                              : "border-white/10 bg-black/25 opacity-65 hover:opacity-100"
                          }`}
                        >
                          {z.name} {z.enabled ? "●" : "○"}
                        </button>
                      ))}
                      <button
                        onClick={() => {
                          const newZone: TranslationZone = {
                            id: `zone-${Date.now()}`,
                            name: `Zone ${config.zones.length + 1}`,
                            enabled: true,
                            fullScreen: false,
                            captureRect: { x: 200, y: 200, width: 500, height: 120 },
                            outputMode: "separate",
                            outputRect: { x: 200, y: 80, width: 500, height: 110 },
                            visual: { ...VISUAL_PRESETS[0].style },
                          };
                          updateAndSave({
                            ...config,
                            zones: [...config.zones, newZone],
                          });
                          setSelectedZoneId(newZone.id);
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t.zones.addZone}
                      </button>
                    </div>

                    <button
                      onClick={() => invoke("open_zone_editor")}
                      className={`px-3.5 py-1.5 rounded-xl text-xs ${theme.accentBg}`}
                    >
                      {t.zones.openEditor}
                    </button>
                  </div>

                  {config.zones.filter((z) => z.enabled).length === 0 && (
                    <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-between gap-3 text-xs text-amber-200">
                      <div className="flex items-center gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>
                          {isRu
                            ? "Внимание: у вас нет активных зон перевода. Создайте или включите хотя бы одну зону."
                            : "Warning: You have no active translation zones. Create or enable at least one zone."}
                        </span>
                      </div>
                    </div>
                  )}

                  {activeZone && (
                  <div className={`${theme.panel} p-5 space-y-4`}>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs opacity-70 mb-1">{isRu ? "Зона" : "Zone"}</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={activeZone.name}
                            onChange={(e) => updateZone({ name: e.target.value })}
                            className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-1.5 text-xs"
                          />
                          <input
                            type="checkbox"
                            checked={activeZone.enabled}
                            onChange={(e) => updateZone({ enabled: e.target.checked })}
                            className="accent-cyan-400 w-4 h-4"
                          />
                          <button
                            onClick={() => {
                              const nextZones = config.zones.filter((z) => z.id !== activeZone.id);
                              updateAndSave({ ...config, zones: nextZones });
                              setSelectedZoneId(nextZones[0]?.id || "");
                            }}
                            title={isRu ? "Удалить зону" : "Delete zone"}
                            className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.outputMode}
                        </label>
                        <select
                          value={activeZone.outputMode}
                          onChange={(e) =>
                            updateZone({
                              outputMode: e.target.value as TranslationZone["outputMode"],
                            })
                          }
                          className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-1.5 text-xs"
                        >
                          <option value="separate">{t.zones.modeSeparate}</option>
                          <option value="in_place">{t.zones.modeInPlace}</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.visualPreset}
                        </label>
                        <select
                          value={activeZone.visual.presetId}
                          onChange={(e) => {
                            const found = VISUAL_PRESETS.find(
                              (p) => p.id === e.target.value
                            );
                            if (found) updateZone({ visual: { ...found.style } });
                          }}
                          className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-1.5 text-xs"
                        >
                          {VISUAL_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Full Screen Mode & Auto-Hide */}
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-xl bg-black/30 border border-white/10">
                      <label className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeZone.fullScreen}
                          onChange={(e) =>
                            updateZone({ fullScreen: e.target.checked })
                          }
                          className="accent-cyan-400 w-4 h-4"
                        />
                        <Maximize2 className="w-3.5 h-3.5 text-cyan-300" />
                        <span>
                          {isRu
                            ? "Режим перевода всего экрана"
                            : "Full-Screen Capture Mode"}
                        </span>
                        <InfoTooltip
                          text={
                            isRu
                              ? "Захватывает весь экран целиком и переводит весь найденный текст в выбранную область вывода."
                              : "Captures the entire monitor and outputs translated text to your output zone."
                          }
                        />
                      </label>

                      <div className="flex items-center gap-2 text-xs">
                        <span className="opacity-70">
                          {isRu ? "Автоскрытие:" : "Auto-hide:"}{" "}
                          {config.autoHideSeconds === 0
                            ? isRu
                              ? "Выкл"
                              : "Off"
                            : `${config.autoHideSeconds}s`}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={20}
                          value={config.autoHideSeconds}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              autoHideSeconds: Number(e.target.value),
                            })
                          }
                          className="w-28 accent-cyan-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.fontSize}: {activeZone.visual.fontSize}px
                        </label>
                        <input
                          type="range"
                          min={12}
                          max={42}
                          value={activeZone.visual.fontSize}
                          onChange={(e) =>
                            updateZone({
                              visual: {
                                ...activeZone.visual,
                                fontSize: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.outlineWidth}: {activeZone.visual.outlineWidth}px
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={4}
                          step={0.2}
                          value={activeZone.visual.outlineWidth}
                          onChange={(e) =>
                            updateZone({
                              visual: {
                                ...activeZone.visual,
                                outlineWidth: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.glowIntensity}:{" "}
                          {Math.round(activeZone.visual.glowIntensity * 100)}%
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={activeZone.visual.glowIntensity}
                          onChange={(e) =>
                            updateZone({
                              visual: {
                                ...activeZone.visual,
                                glowIntensity: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.backdropOpacity}:{" "}
                          {Math.round(activeZone.visual.backdropOpacity * 100)}%
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={0.85}
                          step={0.05}
                          value={activeZone.visual.backdropOpacity}
                          onChange={(e) =>
                            updateZone({
                              visual: {
                                ...activeZone.visual,
                                backdropOpacity: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-cyan-400"
                        />
                      </div>
                    </div>

                    {/* Live Subtitle Preview */}
                    <div className="relative h-28 rounded-xl overflow-hidden bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 flex items-center justify-center px-6 border border-white/10">
                      <div
                        style={{
                          padding:
                            activeZone.visual.backdropOpacity > 0 ? "8px 14px" : "2px 4px",
                          borderRadius: activeZone.visual.borderRadius,
                          backgroundColor:
                            activeZone.visual.backdropOpacity > 0
                              ? `rgba(8, 11, 18, ${activeZone.visual.backdropOpacity})`
                              : "transparent",
                          fontFamily: activeZone.visual.fontFamily,
                          fontSize: `${activeZone.visual.fontSize}px`,
                          fontWeight: activeZone.visual.fontWeight,
                          color: activeZone.visual.textColor,
                          textAlign: activeZone.visual.textAlign,
                          WebkitTextStroke:
                            activeZone.visual.outlineWidth > 0
                              ? `${activeZone.visual.outlineWidth}px ${activeZone.visual.outlineColor}`
                              : undefined,
                          paintOrder: "stroke fill",
                          textShadow: `0 2px ${activeZone.visual.shadowBlur}px rgba(0,0,0,0.9)`,
                        }}
                      >
                        {t.zones.previewText}
                      </div>
                    </div>
                  </div>
                )}
                </div>
              )}

              {activeTab === "hotkeys" && (
                <div className={`${theme.panel} p-5 space-y-4`}>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-semibold opacity-90 flex items-center gap-1.5">
                        <Keyboard className="w-4 h-4 text-cyan-300" />
                        {t.tabs.hotkeys}
                      </div>
                      <div className="text-[11px] opacity-65 mt-0.5">
                        {isRu
                          ? "Нажмите на поле и введите нужную комбинацию клавиш. Произвольный текст вводить нельзя — поддерживаются только реальные хоткеи."
                          : "Click any field and press your desired key combination. Only valid shortcuts are recorded."}
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        updateAndSave({
                          ...config,
                          hotkeys: {
                            toggleOverlay: "Alt+Shift+O",
                            translateOnce: "Alt+Shift+T",
                            holdToPeek: "Alt+Shift+H",
                            openZoneEditor: "Alt+Shift+Z",
                          },
                        })
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[11px] shrink-0 transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {isRu ? "Сбросить все" : "Reset All"}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    {[
                      {
                        key: "toggleOverlay" as const,
                        defaultVal: "Alt+Shift+O",
                        label: t.hotkeys.toggleOverlay,
                        hint: isRu
                          ? "Быстро скрывает или показывает перевод поверх игры."
                          : "Quickly hides or shows the overlay.",
                      },
                      {
                        key: "translateOnce" as const,
                        defaultVal: "Alt+Shift+T",
                        label: t.hotkeys.translateOnce,
                        hint: isRu
                          ? "Разовый перевод текущих зон (удобно в режиме «По кнопке»)."
                          : "Translates all active zones once.",
                      },
                      {
                        key: "holdToPeek" as const,
                        defaultVal: "Alt+Shift+H",
                        label: t.hotkeys.holdToPeek,
                        hint: isRu
                          ? "Показывает перевод только пока клавиши зажаты."
                          : "Shows translation only while held.",
                      },
                      {
                        key: "openZoneEditor" as const,
                        defaultVal: "Alt+Shift+Z",
                        label: t.hotkeys.openZoneEditor,
                        hint: isRu
                          ? "Открывает интерактивный редактор зон прямо поверх игры."
                          : "Opens the interactive zone editor.",
                      },
                    ].map((hk) => {
                      const val = config.hotkeys[hk.key];
                      const hasConflict = Object.entries(config.hotkeys).some(
                        ([k, v]) => k !== hk.key && v && v === val
                      );
                      return (
                        <div key={hk.key} className="p-3.5 rounded-xl bg-black/25 border border-white/10 space-y-2">
                          <div>
                            <label className="block text-xs font-medium text-white">
                              {hk.label}
                            </label>
                            <div className="text-[10px] opacity-60 mt-0.5">{hk.hint}</div>
                          </div>
                          <HotkeyInput
                            value={val}
                            defaultValue={hk.defaultVal}
                            isRu={isRu}
                            conflict={hasConflict}
                            onChange={(nextVal) =>
                              updateAndSave({
                                ...config,
                                hotkeys: {
                                  ...config.hotkeys,
                                  [hk.key]: nextVal,
                                },
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === "system" && (
                <div className="space-y-4">
                  <div className={`${theme.panel} p-5 space-y-4`}>
                    <div className="text-xs font-semibold opacity-90 flex items-center gap-1.5">
                      <Settings2 className="w-4 h-4 text-cyan-300" />
                      {isRu ? "Поведение окна и системный трей" : "Window & System Tray"}
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                      <label className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 text-xs cursor-pointer">
                        <span>{t.general.minimizeToTray}</span>
                        <input
                          type="checkbox"
                          checked={config.minimizeToTray}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              minimizeToTray: e.target.checked,
                            })
                          }
                          className="accent-cyan-400 w-4 h-4"
                        />
                      </label>

                      <label className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 text-xs cursor-pointer">
                        <span>{t.general.startMinimized}</span>
                        <input
                          type="checkbox"
                          checked={config.startMinimized}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              startMinimized: e.target.checked,
                            })
                          }
                          className="accent-cyan-400 w-4 h-4"
                        />
                      </label>

                      <label className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 text-xs cursor-pointer">
                        <span>
                          {isRu ? "Запускать вместе с Windows" : "Launch on Windows startup"}
                        </span>
                        <input
                          type="checkbox"
                          checked={config.autoStart}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              autoStart: e.target.checked,
                            })
                          }
                          className="accent-cyan-400 w-4 h-4"
                        />
                      </label>
                    </div>
                  </div>

                  <div className={`${theme.panel} p-5 flex items-center justify-between gap-4`}>
                    <div>
                      <div className="text-xs font-semibold">
                        {isRu ? "Мастер первоначальной настройки" : "Initial Setup Wizard"}
                      </div>
                      <div className="text-[11px] opacity-65 mt-0.5">
                        {isRu
                          ? "Пройдите пошаговую настройку языка, OCR, переводчика и горячих клавиш заново."
                          : "Re-run the guided setup for language, OCR, translator, and hotkeys."}
                      </div>
                    </div>
                    <button
                      onClick={() => setShowWizard(true)}
                      className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs shrink-0 ${theme.accentBg}`}
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      {isRu ? "Запустить мастер" : "Run Wizard"}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
