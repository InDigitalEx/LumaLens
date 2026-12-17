import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookOpen,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Keyboard,
  Layers,
  Loader2,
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
  Zap,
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
import { TEXT_COLOR_PALETTE, UI_THEMES, VISUAL_PRESETS } from "../presets/visualPresets";
import { ToggleSwitch } from "./ToggleSwitch";
import { ModelDownloadModal } from "./ModelDownloadModal";
import { InfoTooltip } from "./InfoTooltip";
import { OnboardingWizard, TRANSLATOR_INFO } from "./OnboardingWizard";
import { HotkeyInput } from "./HotkeyInput";
import { CustomSelect } from "./CustomSelect";
import {
  GEMINI_MODEL_OPTIONS,
  GROQ_MODEL_OPTIONS,
  LLM_PROMPT_PRESETS,
  OLLAMA_MODEL_OPTIONS,
  OPENAI_MODEL_OPTIONS,
  OPENROUTER_MODEL_OPTIONS,
  detectActivePromptPreset,
  supportsLlmPrompt,
  withCurrentModel,
} from "../presets/llmPresets";

type TabId = "general" | "captureOcr" | "translator" | "zones" | "hotkeys" | "system";

const FONT_FAMILIES = [
  { label: "Plus Jakarta Sans", value: "'Plus Jakarta Sans', 'Segoe UI', sans-serif" },
  { label: "JetBrains Mono", value: "'JetBrains Mono', monospace" },
  { label: "Segoe UI", value: "'Segoe UI', sans-serif" },
  { label: "Georgia (Serif)", value: "Georgia, serif" },
  { label: "Impact (Bold)", value: "Impact, sans-serif" },
];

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
    title: "PP-OCRv6 Small (ONNX DirectML)",
    descRu:
      "Нейросетевой OCR с ускорением на любой видеокарте (NVIDIA/AMD/Intel). Лучше всех читает игровые шрифты и обводку.",
    descEn:
      "Neural OCR accelerated on any GPU via DirectML. Best accuracy for stylized game fonts, outlines, and noisy scenes.",
    speed: 4,
    lightweight: 3,
    gameQuality: 4,
  },
  {
    id: "onnx_server",
    title: "PP-OCRv6 Medium HD (DirectML)",
    descRu:
      "Тяжеловесная HD-нейросеть (~132 МБ) с максимальной точностью. Лучше всего читает сложные игровые шрифты и мелкий текст.",
    descEn:
      "Heavyweight HD neural OCR (~132 MB) for peak accuracy on stylized game fonts and tiny UI text.",
    speed: 3,
    lightweight: 2,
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
  const [copiedCmd, setCopiedCmd] = useState(false);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [testing, setTesting] = useState(false);
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatusPayload | null>(null);
  const [mobileStatus, setMobileStatus] = useState<ModelsStatus | null>(null);
  const [serverStatus, setServerStatus] = useState<ModelsStatus | null>(null);
  const [modalEngine, setModalEngine] = useState<OcrEngine | null>(null);
  const [downloadingModels, setDownloadingModels] = useState(false);
  const [dlProgress, setDlProgress] = useState<ModelDownloadProgress | null>(null);
  const [dlError, setDlError] = useState("");
  const [cacheCleared, setCacheCleared] = useState(false);

  useEffect(() => {
    invoke<AppConfig>("get_config")
      .then((cfg) => {
        setConfig(cfg);
        if (!cfg.firstRunCompleted) setShowWizard(true);
        if (cfg.zones.length > 0) setSelectedZoneId(cfg.zones[0].id);
        invoke<ModelsStatus>("check_ppocr_models", {
          modelsDir: cfg.onnxModelsDir,
          variant: "mobile",
        })
          .then(setMobileStatus)
          .catch(() => {});
        invoke<ModelsStatus>("check_ppocr_models", {
          modelsDir: cfg.onnxModelsDir,
          variant: "server",
        })
          .then(setServerStatus)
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
          invoke<ModelsStatus>("check_ppocr_models", {
            modelsDir: config.onnxModelsDir,
            variant: "mobile",
          })
            .then(setMobileStatus)
            .catch(() => {});
          invoke<ModelsStatus>("check_ppocr_models", {
            modelsDir: config.onnxModelsDir,
            variant: "server",
          })
            .then(setServerStatus)
            .catch(() => {});
          if (openZones) invoke("open_zone_editor");
        }}
      />
    );
  }

  const t = I18N[config.uiLanguage] || I18N.ru;
  const isRu = config.uiLanguage === "ru";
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

  const handleSelectOcr = (eng: OcrEngine) => {
    if (eng === "onnx_directml" && !mobileStatus?.installed) {
      setDlError("");
      setModalEngine("onnx_directml");
      return;
    }
    if (eng === "onnx_server" && !serverStatus?.installed) {
      setDlError("");
      setModalEngine("onnx_server");
      return;
    }
    updateAndSave({ ...config, ocrEngine: eng });
  };

  const handleDownloadModels = async (targetEngine?: OcrEngine) => {
    const eng = targetEngine || (config.ocrEngine === "onnx_server" ? "onnx_server" : "onnx_directml");
    const variant = eng === "onnx_server" ? "server" : "mobile";
    setDownloadingModels(true);
    setDlError("");
    const pausedCfg = config.autoTranslateActive
      ? { ...config, autoTranslateActive: false }
      : config;
    if (config.autoTranslateActive) {
      await updateAndSave(pausedCfg);
    }
    try {
      const status = await invoke<ModelsStatus>("download_ppocr_models", {
        modelsDir: config.onnxModelsDir,
        variant,
      });
      if (variant === "server") setServerStatus(status);
      else setMobileStatus(status);
      await updateAndSave({ ...pausedCfg, ocrEngine: eng });
      setModalEngine(null);
    } catch (err) {
      setDlError(String(err));
    } finally {
      setDownloadingModels(false);
    }
  };

  const handleDeleteModels = async (targetEngine: OcrEngine) => {
    const variant = targetEngine === "onnx_server" ? "server" : "mobile";
    setDlError("");
    try {
      const status = await invoke<ModelsStatus>("delete_ppocr_models", {
        modelsDir: config.onnxModelsDir,
        variant,
      });
      if (variant === "server") setServerStatus(status);
      else setMobileStatus(status);
      const nextEngine = config.ocrEngine === targetEngine ? "windows_ocr" : config.ocrEngine;
      setConfig({ ...config, ocrEngine: nextEngine, autoTranslateActive: false });
    } catch (err) {
      setDlError(String(err));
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
      <ModelDownloadModal
        open={modalEngine !== null}
        engine={modalEngine}
        isRu={isRu}
        downloading={downloadingModels}
        progress={dlProgress}
        error={dlError}
        onConfirmDownload={() => modalEngine && handleDownloadModels(modalEngine)}
        onClose={() => setModalEngine(null)}
      />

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
                  <span className="opacity-75 font-mono text-[10px]">
                    {typeof pipelineStatus.ocrMs === "number" && pipelineStatus.ocrMs > 0
                      ? `OCR ${pipelineStatus.ocrMs} / ${pipelineStatus.latencyMs} ms`
                      : `${pipelineStatus.latencyMs} ms`}
                  </span>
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
                {config.ocrEngine === "onnx_server" ? "PP-OCRv6 Medium HD" : config.ocrEngine === "onnx_directml" ? "PP-OCRv6" : "WinOCR"}
              </button>
              <span className="opacity-35">→</span>
              <button
                onClick={() => setActiveTab("translator")}
                className="px-2 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-medium transition"
              >
                {TRANSLATOR_INFO.find((x) => x.id === config.translatorEngine)?.name ||
                  config.translatorEngine}
              </button>
              {supportsLlmPrompt(config.translatorEngine) && (() => {
                const activePreset = detectActivePromptPreset(config.llmPrompt);
                return (
                  <button
                    onClick={() => setActiveTab("translator")}
                    title={isRu ? `Промпт: ${activePreset.labelRu}` : `Prompt: ${activePreset.labelEn}`}
                    className={`px-1.5 py-0.5 rounded-md border text-[10px] font-medium transition ${activePreset.pillClass}`}
                  >
                    {isRu ? activePreset.shortRu : activePreset.shortEn}
                  </button>
                );
              })()}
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

          <div key={activeTab} className="space-y-5">
              {activeTab === "general" && (
                <>
                  <div className={`${theme.panel} p-5 grid grid-cols-2 gap-4`}>
                    <div>
                      <label className="block text-xs opacity-70 mb-1.5">
                        {t.general.uiLanguage}
                      </label>
                      <CustomSelect
                        theme={config.uiTheme}
                        value={config.uiLanguage}
                        onChange={(val) =>
                          updateAndSave({
                            ...config,
                            uiLanguage: val as AppConfig["uiLanguage"],
                          })
                        }
                        options={UI_LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
                      />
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
                              ? "Язык текста внутри самой игры. Для Windows OCR убедитесь, что этот языковой пакет установлен в Windows, либо выберите PP-OCRv6."
                              : "Language of the text inside the game."
                          }
                        />
                      </label>
                      <CustomSelect
                        theme={config.uiTheme}
                        value={config.sourceLang}
                        onChange={(val) => updateAndSave({ ...config, sourceLang: val })}
                        options={TRANSLATION_LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
                      />
                    </div>

                    <div>
                      <label className="block text-xs opacity-70 mb-1.5">
                        {t.general.targetLang}
                      </label>
                      <CustomSelect
                        theme={config.uiTheme}
                        value={config.targetLang}
                        onChange={(val) => updateAndSave({ ...config, targetLang: val })}
                        options={TRANSLATION_LANGUAGES.filter((l) => l.code !== "auto").map((l) => ({
                          value: l.code,
                          label: l.label,
                        }))}
                      />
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

                    <div className="pt-3 mt-1 border-t border-white/10 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold opacity-90 flex items-center gap-1.5">
                          <Zap className="w-4 h-4 text-emerald-300" />
                          {isRu
                            ? "Моментальное скрытие при исчезновении текста"
                            : "Instant hide when text disappears"}
                          <InfoTooltip
                            text={
                              isRu
                                ? "Скрывает перевод сразу после смены окна или исчезновения текста (например, при переключении из игры в браузер или YouTube) и отменяет запоздалые ответы. Встроена защита от мерцания (2 кадра подтверждения)."
                                : "Clears translations right away when you switch windows or text disappears, cancelling stale in-flight replies. Uses a 2-frame debounce to prevent flicker."
                            }
                          />
                        </div>
                        <div className="text-[11px] opacity-65 mt-0.5">
                          {config.instantHide
                            ? isRu
                              ? "Включено: перевод пропадает сразу, без задержки в 2.5 сек."
                              : "Enabled: clears immediately with no 2.5s linger"
                            : isRu
                              ? "Выключено: быстрые всплывающие фразы могут доотображаться до 2.5 сек."
                              : "Disabled: brief popups may linger up to 2.5s"}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={config.instantHide}
                        onChange={(v) =>
                          updateAndSave({ ...config, instantHide: v })
                        }
                      />
                    </div>
                    <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold opacity-90 flex items-center gap-1.5">
                          {isRu
                            ? "Показывать статус перевода в оверлее"
                            : "Show translation status on overlay"}
                          <InfoTooltip
                            text={
                              isRu
                                ? "Отображает компактную строку состояния прямо в оверлее (например, «Ожидание перевода», «Перевод активен», «Смена переводчика») — без технических кодов, названий моделей и логов."
                                : "Displays a compact status pill on the overlay (e.g. 'Translating…', 'Translation active', 'Switching translator…') with no technical details."
                            }
                          />
                        </div>
                        <div className="text-[11px] opacity-65 mt-0.5">
                          {config.showOverlayStatus
                            ? isRu
                              ? "Включено: вверху оверлея видно текущее состояние перевода."
                              : "Enabled: shows a compact status pill at the top of the overlay"
                            : isRu
                              ? "Выключено: на оверлее отображается только сам перевод."
                              : "Disabled: only translated text is shown on the overlay"}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={Boolean(config.showOverlayStatus)}
                        onChange={(v) =>
                          updateAndSave({ ...config, showOverlayStatus: v })
                        }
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
                            ? "Движок, который превращает картинку с экрана в текст. Windows OCR встроен в ОС, а PP-OCRv6 — нейросеть для сложных игровых шрифтов."
                            : "Engine that converts screen pixels to text."
                        }
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {OCR_OPTIONS.map((opt) => {
                        const selected = config.ocrEngine === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() => handleSelectOcr(opt.id)}
                            className={`p-4 rounded-xl border text-left transition flex flex-col gap-2.5 ${
                              selected
                                ? "border-cyan-400 bg-cyan-500/15 shadow-[0_0_16px_rgba(0,240,255,0.12)]"
                                : "border-white/10 bg-black/25 opacity-75 hover:opacity-100"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                                <Cpu className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                                <span>{opt.title}</span>
                              </div>
                              {opt.id !== "windows_ocr" ? (
                                (opt.id === "onnx_server" ? serverStatus?.installed : mobileStatus?.installed) ? (
                                  <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-semibold shrink-0">
                                    <CheckCircle2 className="w-2.5 h-2.5" />
                                    {isRu ? "Готов" : "Ready"}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-200 border border-cyan-400/30 font-semibold shrink-0">
                                    <Download className="w-2.5 h-2.5" />
                                    {opt.id === "onnx_server" ? "~132 MB" : "~30 MB"}
                                  </span>
                                )
                              ) : (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/10 text-slate-300 shrink-0">
                                  {isRu ? "Встроен" : "Built-in"}
                                </span>
                              )}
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
                    {(config.ocrEngine === "onnx_directml" || config.ocrEngine === "onnx_server") && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mt-3 p-4 rounded-2xl bg-black/40 border border-cyan-500/30 space-y-3.5"
                      >
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          <div>
                            <div className="text-xs font-semibold text-cyan-200 flex items-center gap-1.5">
                              <Zap className="w-3.5 h-3.5 text-cyan-300" />
                              {isRu ? "Ускоритель нейросети ONNX" : "ONNX Execution Accelerator"}
                              <InfoTooltip
                                text={
                                  isRu
                                    ? "DirectML переносит вычисления нейросети на вашу видеокарту (NVIDIA, AMD или Intel) — распознавание работает в 3–4 раза быстрее."
                                    : "DirectML runs neural OCR on your GPU (NVIDIA, AMD, or Intel) for 3-4x faster inference."
                                }
                              />
                            </div>
                            <div className="text-[11px] opacity-65 mt-0.5">
                              {isRu
                                ? "Выберите, где запускать нейросеть: на видеокарте (рекомендуется) или процессоре."
                                : "Choose whether to run neural OCR on GPU (recommended) or CPU."}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 bg-black/40 p-1 rounded-xl border border-white/10">
                            <button
                              onClick={() => updateAndSave({ ...config, onnxUseGpu: true })}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                                config.onnxUseGpu
                                  ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50 shadow-sm"
                                  : "opacity-60 hover:opacity-100"
                              }`}
                            >
                              <Zap className="w-3 h-3" />
                              DirectML (GPU)
                            </button>
                            <button
                              onClick={() => updateAndSave({ ...config, onnxUseGpu: false })}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                                !config.onnxUseGpu
                                  ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50 shadow-sm"
                                  : "opacity-60 hover:opacity-100"
                              }`}
                            >
                              <Cpu className="w-3 h-3" />
                              CPU
                            </button>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-4">
                          <div className="text-[11px] flex-1">
                            {(config.ocrEngine === "onnx_server" ? serverStatus?.installed : mobileStatus?.installed) ? (
                              <span className="text-emerald-300 flex items-center gap-1.5 font-medium">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                {config.ocrEngine === "onnx_server"
                                  ? isRu
                                    ? "Модель PP-OCRv6 Medium HD установлена и готова к работе"
                                    : "PP-OCRv6 Medium HD model installed and ready"
                                  : isRu
                                    ? "Модель PP-OCRv6 Small установлена и готова к работе"
                                    : "PP-OCRv6 Small model installed and ready"}
                              </span>
                            ) : (
                              <span className="text-amber-200/90">
                                {isRu
                                  ? "Модель ещё не загружена — нажмите кнопку справа для установки."
                                  : "Model not installed yet — click Download on the right."}
                              </span>
                            )}
                            {dlProgress && downloadingModels && (
                              <div className="mt-2 space-y-1">
                                <div className="flex items-center justify-between text-[10px] text-cyan-300">
                                  <span className="flex items-center gap-1">
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                    {dlProgress.status}
                                  </span>
                                  <span>{dlProgress.percent}%</span>
                                </div>
                                <div className="w-full max-w-xs h-1.5 bg-white/10 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-all"
                                    style={{ width: `${dlProgress.percent}%` }}
                                  />
                                </div>
                              </div>
                            )}
                            {dlError && <div className="text-red-400 mt-1">{dlError}</div>}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {(config.ocrEngine === "onnx_server" ? serverStatus?.installed : mobileStatus?.installed) && (
                              <button
                                onClick={() => handleDeleteModels(config.ocrEngine)}
                                disabled={downloadingModels}
                                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-red-200 disabled:opacity-40 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                {isRu ? "Удалить" : "Delete"}
                              </button>
                            )}
                            <button
                              onClick={() => handleDownloadModels(config.ocrEngine)}
                              disabled={downloadingModels}
                              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs shrink-0 ${theme.accentBg}`}
                            >
                              {downloadingModels ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                              {downloadingModels
                                ? isRu
                                  ? "Скачивание..."
                                  : "Downloading..."
                                : (config.ocrEngine === "onnx_server" ? serverStatus?.installed : mobileStatus?.installed)
                                  ? isRu
                                    ? "Переустановить"
                                    : "Reinstall"
                                  : isRu
                                    ? "Скачать модель"
                                    : "Download Model"}
                            </button>
                          </div>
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
                              ? "Как часто проверять экран на появление новых субтитров. 60–120 мс — для динамичных игр и коротких всплывающих подсказок, 200–300 мс — экономия ЦП."
                              : "How often to check the zone for text changes."
                          }
                        />
                      </label>
                      <input
                        type="range"
                        min={40}
                        max={1000}
                        step={20}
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

                    <div className="flex items-center gap-2.5 pt-4">
                      <ToggleSwitch
                        size="sm"
                        checked={config.contrastBoost}
                        onChange={(val) =>
                          updateAndSave({
                            ...config,
                            contrastBoost: val,
                          })
                        }
                      />
                      <span className="text-xs">
                        {t.captureOcr.contrastBoost}
                        <InfoTooltip
                          text={
                            isRu
                              ? "Отделяет яркие буквы субтитров от пёстрого фона игры перед подачей в OCR."
                              : "Separates bright subtitle text from noisy game backgrounds."
                          }
                        />
                      </span>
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
                        <div className="p-3.5 rounded-xl bg-black/35 border border-cyan-500/25 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                              <BookOpen className="w-3.5 h-3.5" />
                              {isRu
                                ? `Пошаговый гайд: ${activeTr?.name}`
                                : `Step-by-step setup: ${activeTr?.name}`}
                            </div>
                            {activeTr?.guideUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  invoke("open_external_url", { url: activeTr.guideUrl }).catch(
                                    () => {}
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[11px] font-semibold text-cyan-100 transition"
                              >
                                <span>
                                  {isRu ? activeTr.guideLabelRu : activeTr.guideLabelEn}
                                </span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <ol className="space-y-1.5 text-[11px] text-slate-200/90">
                            {steps.map((step, idx) => (
                              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                                <span className="shrink-0 w-4 h-4 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[10px] font-bold flex items-center justify-center mt-0.5">
                                  {idx + 1}
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ol>
                          {activeTr?.copyCmd && (
                            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-black/50 border border-white/15">
                              <code className="text-[11px] font-mono text-cyan-300 truncate">
                                {activeTr.copyCmd}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard
                                    ?.writeText(activeTr.copyCmd || "")
                                    .catch(() => {});
                                  setCopiedCmd(true);
                                  setTimeout(() => setCopiedCmd(false), 1800);
                                }}
                                className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-[10px] font-medium text-white transition"
                              >
                                {copiedCmd ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                                    <span>{isRu ? "Скопировано" : "Copied"}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>{isRu ? "Копировать" : "Copy"}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}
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
                        <CustomSelect
                          value={config.apiKeys.geminiModel || "gemini-3.5-flash-lite"}
                          onChange={(val) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, geminiModel: val },
                            })
                          }
                          options={withCurrentModel(GEMINI_MODEL_OPTIONS, config.apiKeys.geminiModel)}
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
                        <CustomSelect
                          value={config.apiKeys.openaiModel || "gpt-4o-mini"}
                          onChange={(val) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, openaiModel: val },
                            })
                          }
                          options={withCurrentModel(OPENAI_MODEL_OPTIONS, config.apiKeys.openaiModel)}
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

                    {config.translatorEngine === "openrouter" && (
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="password"
                          placeholder="OpenRouter API Key (sk-or-...)"
                          value={config.apiKeys.openrouterKey || ""}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, openrouterKey: e.target.value },
                            })
                          }
                          className="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                        />
                        <CustomSelect
                          value={config.apiKeys.openrouterModel || "openrouter/free"}
                          onChange={(val) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, openrouterModel: val },
                            })
                          }
                          options={withCurrentModel(OPENROUTER_MODEL_OPTIONS, config.apiKeys.openrouterModel)}
                        />
                      </div>
                    )}

                    {config.translatorEngine === "groq" && (
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="password"
                          placeholder="Groq API Key (gsk_...)"
                          value={config.apiKeys.groqKey || ""}
                          onChange={(e) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, groqKey: e.target.value },
                            })
                          }
                          className="bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs"
                        />
                        <CustomSelect
                          value={config.apiKeys.groqModel || "llama-3.1-8b-instant"}
                          onChange={(val) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, groqModel: val },
                            })
                          }
                          options={withCurrentModel(GROQ_MODEL_OPTIONS, config.apiKeys.groqModel)}
                        />
                      </div>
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
                        <CustomSelect
                          value={config.apiKeys.ollamaModel || "qwen2.5:7b"}
                          onChange={(val) =>
                            updateAndSave({
                              ...config,
                              apiKeys: { ...config.apiKeys, ollamaModel: val },
                            })
                          }
                          options={withCurrentModel(OLLAMA_MODEL_OPTIONS, config.apiKeys.ollamaModel)}
                        />
                      </div>
                    )}

                    {supportsLlmPrompt(config.translatorEngine) && (() => {
                      const activePreset = detectActivePromptPreset(config.llmPrompt);
                      return (
                        <div className="space-y-2.5 pt-3 border-t border-white/10">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <label className="text-xs font-semibold text-white/90">
                              {isRu
                                ? "Пресет и промпт для нейросетей"
                                : "LLM Prompt & Presets"}
                            </label>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-md border font-medium ${activePreset.pillClass}`}
                            >
                              {isRu ? activePreset.labelRu : activePreset.labelEn}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {LLM_PROMPT_PRESETS.map((preset) => {
                              const isActive = activePreset.id === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() =>
                                    updateAndSave({
                                      ...config,
                                      llmPrompt: preset.prompt,
                                    })
                                  }
                                  className={`text-[11px] px-2.5 py-1.5 rounded-lg border font-medium transition ${
                                    isActive ? preset.activeBtnClass : preset.btnClass
                                  }`}
                                >
                                  {isRu ? preset.labelRu : preset.labelEn}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => promptTextareaRef.current?.focus()}
                              className={`text-[11px] px-2.5 py-1.5 rounded-lg border font-medium transition ${
                                activePreset.id === "custom"
                                  ? "bg-slate-500/30 text-white border-slate-300/60 ring-1 ring-slate-300/40"
                                  : "bg-white/5 hover:bg-white/10 opacity-75 hover:opacity-100 border-white/10"
                              }`}
                            >
                              {isRu ? "Свой" : "Custom"}
                            </button>
                          </div>
                          <textarea
                            ref={promptTextareaRef}
                            rows={3}
                            value={config.llmPrompt || ""}
                            onChange={(e) =>
                              updateAndSave({ ...config, llmPrompt: e.target.value })
                            }
                            placeholder={
                              isRu
                                ? "Оставьте пустым — используется «Игровой (универсальный)». Доступны переменные {source} и {target}. Последние 5 реплик передаются как контекст автоматически."
                                : "Leave empty to use Gaming (General). Supports {source} and {target}. Up to 5 previous lines are sent as context automatically."
                            }
                            className="w-full bg-black/40 border border-white/15 focus:border-cyan-400/60 rounded-xl px-3 py-2 text-xs leading-relaxed outline-none resize-y transition"
                          />
                        </div>
                      );
                    })()}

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

              {activeTab === "zones" && (() => {
                const targetZone = config.fullScreenMode ? config.fullScreenZone : activeZone;
                const updateTarget = (patch: Partial<TranslationZone>) => {
                  if (config.fullScreenMode) {
                    updateAndSave({
                      ...config,
                      fullScreenZone: { ...config.fullScreenZone, ...patch },
                    });
                  } else {
                    updateZone(patch);
                  }
                };
                return (
                <div className="space-y-4">
                  {/* Dedicated Mode Switcher: Separate Zones vs Full Screen */}
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="inline-flex p-1 rounded-xl bg-black/40 border border-white/10 gap-1">
                      <button
                        type="button"
                        onClick={() => updateAndSave({ ...config, fullScreenMode: false })}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                          !config.fullScreenMode
                            ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        {isRu ? "Отдельные зоны" : "Separate Zones"}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAndSave({ ...config, fullScreenMode: true })}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                          config.fullScreenMode
                            ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50 shadow-[0_0_12px_rgba(0,240,255,0.2)]"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        {isRu ? "Весь экран" : "Full Screen"}
                      </button>
                    </div>

                    <button
                      onClick={() => invoke("open_zone_editor")}
                      className={`px-3.5 py-1.5 rounded-xl text-xs ${theme.accentBg}`}
                    >
                      {t.zones.openEditor}
                    </button>
                  </div>

                  {/* Regular Zone Pills (only when NOT in Full Screen Mode) */}
                  {!config.fullScreenMode && (
                    <>
                      <div className="flex items-center gap-2 flex-wrap">
                        {config.zones.map((z) => (
                          <button
                            key={z.id}
                            onClick={() => setSelectedZoneId(z.id)}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                              z.id === activeZone?.id
                                ? "border-cyan-400 bg-cyan-500/20 text-white"
                                : z.enabled
                                  ? "border-white/10 bg-black/25 opacity-80 hover:opacity-100"
                                  : "border-rose-500/25 bg-rose-500/10 text-rose-200/80 opacity-85 hover:opacity-100"
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                z.enabled
                                  ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                                  : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.85)]"
                              }`}
                            />
                            <span>{z.name}</span>
                          </button>
                        ))}
                        <button
                          onClick={() => {
                            const newZone: TranslationZone = {
                              id: `zone-${Date.now()}`,
                              name: `Zone ${config.zones.length + 1}`,
                              enabled: true,
                              fullScreen: false,
                              preserveLayout: true,
                              adaptiveFontSize: true,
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
                    </>
                  )}

                  {targetZone && (
                  <div className={`${theme.panel} p-5 space-y-4`}>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        {config.fullScreenMode ? (
                          <div className="h-full flex flex-col justify-center">
                            <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                              <Maximize2 className="w-3.5 h-3.5" />
                              {isRu ? "Режим: Весь экран" : "Full Screen Mode"}
                            </div>
                            <div className="text-[11px] opacity-65 mt-0.5">
                              {isRu ? "Отдельные зоны временно отключены" : "Separate zones paused"}
                            </div>
                          </div>
                        ) : (
                          <>
                            <label className="block text-xs opacity-70 mb-1">{isRu ? "Зона" : "Zone"}</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={targetZone.name}
                                onChange={(e) => updateTarget({ name: e.target.value })}
                                className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-1.5 text-xs"
                              />
                              <ToggleSwitch
                                size="sm"
                                checked={targetZone.enabled}
                                onChange={(val) => updateTarget({ enabled: val })}
                              />
                              <button
                                onClick={() => {
                                  const nextZones = config.zones.filter((z) => z.id !== targetZone.id);
                                  updateAndSave({ ...config, zones: nextZones });
                                  setSelectedZoneId(nextZones[0]?.id || "");
                                }}
                                title={isRu ? "Удалить зону" : "Delete zone"}
                                className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.outputMode}
                        </label>
                        <CustomSelect
                          theme={config.uiTheme}
                          size="sm"
                          value={targetZone.outputMode}
                          onChange={(val) =>
                            updateTarget({
                              outputMode: val as TranslationZone["outputMode"],
                            })
                          }
                          options={[
                            { value: "separate", label: t.zones.modeSeparate },
                            { value: "in_place", label: t.zones.modeInPlace },
                          ]}
                        />
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.visualPreset}
                        </label>
                        <CustomSelect
                          theme={config.uiTheme}
                          size="sm"
                          value={targetZone.visual.presetId}
                          onChange={(val) => {
                            const found = VISUAL_PRESETS.find((p) => p.id === val);
                            if (found) updateTarget({ visual: { ...found.style } });
                          }}
                          options={VISUAL_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
                        />
                      </div>
                    </div>

                    {/* Spatial Layout, Adaptive Font Size & Instant Text */}
                    <div className="grid grid-cols-3 gap-3 py-2.5 px-3 rounded-xl bg-black/30 border border-white/10 text-xs">
                      <div className="flex items-center gap-2">
                        <ToggleSwitch
                          size="sm"
                          checked={targetZone.preserveLayout}
                          onChange={(val) => updateTarget({ preserveLayout: val })}
                        />
                        <span>
                          {isRu ? "На своих местах" : "Spatial Layout"}
                          <InfoTooltip
                            text={
                              isRu
                                ? "Выводит каждый переведённый блок в том же месте зоны, где он был найден (вкл. по умолчанию)."
                                : "Places each translated text block at its original relative position inside the zone."
                            }
                          />
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <ToggleSwitch
                          size="sm"
                          checked={targetZone.adaptiveFontSize ?? true}
                          onChange={(val) => updateTarget({ adaptiveFontSize: val })}
                        />
                        <span>
                          {isRu ? "Авто-размер" : "Adaptive Font"}
                          <InfoTooltip
                            text={
                              isRu
                                ? "Автоматически подстраивает размер шрифта перевода под высоту исходного текста (вкл. по умолчанию)."
                                : "Automatically scales translated font size to match the original text height."
                            }
                          />
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <ToggleSwitch
                          size="sm"
                          checked={targetZone.visual.animation === "none"}
                          onChange={(noAnim) =>
                            updateTarget({
                              visual: {
                                ...targetZone.visual,
                                animation: noAnim ? "none" : "fade",
                              },
                            })
                          }
                        />
                        <span>{isRu ? "Без анимации" : "Instant Switch"}</span>
                      </div>
                    </div>

                    {/* Curated Color Swatches + On-Screen Zone Preview */}
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-xl bg-black/25 border border-white/10">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs opacity-70 mr-1">
                          {isRu ? "Цвет текста:" : "Text color:"}
                        </span>
                        {TEXT_COLOR_PALETTE.map((c) => (
                          <button
                            key={c.hex}
                            type="button"
                            title={isRu ? c.labelRu : c.labelEn}
                            onClick={() => {
                              updateTarget({
                                visual: { ...targetZone.visual, textColor: c.hex },
                              });
                              invoke("preview_zone_style", {
                                zoneId: targetZone.id,
                                sampleText: t.zones.previewText,
                              }).catch(() => {});
                            }}
                            style={{ backgroundColor: c.hex }}
                            className={`w-5 h-5 rounded-full border-2 transition ${
                              targetZone.visual.textColor.toLowerCase() === c.hex.toLowerCase()
                                ? "border-cyan-400 scale-115 shadow-[0_0_8px_rgba(0,240,255,0.65)]"
                                : "border-white/25 hover:scale-105"
                            }`}
                          />
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          invoke("preview_zone_style", {
                            zoneId: targetZone.id,
                            sampleText: t.zones.previewText,
                          }).catch(() => {})
                        }
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[11px] font-medium text-cyan-200 shrink-0 transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {isRu ? "Показать в зоне" : "Preview in Zone"}
                      </button>
                    </div>

                    {/* Font Family, Weight & Alignment */}
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {isRu ? "Шрифт" : "Font Family"}
                        </label>
                        <CustomSelect
                          theme={config.uiTheme}
                          size="sm"
                          value={targetZone.visual.fontFamily}
                          onChange={(val) =>
                            updateTarget({
                              visual: { ...targetZone.visual, fontFamily: val },
                            })
                          }
                          options={FONT_FAMILIES.map((f) => ({ value: f.value, label: f.label }))}
                        />
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {isRu ? "Насыщенность" : "Font Weight"}
                        </label>
                        <div className="grid grid-cols-4 gap-1">
                          {[400, 600, 700, 800].map((w) => (
                            <button
                              key={w}
                              type="button"
                              onClick={() =>
                                updateTarget({
                                  visual: { ...targetZone.visual, fontWeight: w },
                                })
                              }
                              className={`py-1.5 rounded-lg text-[11px] font-medium border transition ${
                                targetZone.visual.fontWeight === w
                                  ? "border-cyan-400 bg-cyan-500/20 text-white"
                                  : "border-white/10 bg-black/25 opacity-70 hover:opacity-100"
                              }`}
                            >
                              {w}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className={targetZone.preserveLayout ? "opacity-40 pointer-events-none" : ""}>
                        <label className="block text-xs opacity-70 mb-1">
                          {isRu ? "Выравнивание" : "Alignment"}
                        </label>
                        <div className="grid grid-cols-3 gap-1">
                          {(["left", "center", "right"] as const).map((align) => (
                            <button
                              key={align}
                              type="button"
                              disabled={targetZone.preserveLayout}
                              onClick={() =>
                                updateTarget({
                                  visual: { ...targetZone.visual, textAlign: align },
                                })
                              }
                              className={`py-1.5 rounded-lg flex items-center justify-center border transition ${
                                targetZone.visual.textAlign === align
                                  ? "border-cyan-400 bg-cyan-500/20 text-white"
                                  : "border-white/10 bg-black/25 opacity-70 hover:opacity-100"
                              }`}
                            >
                              {align === "left" ? (
                                <AlignLeft className="w-3.5 h-3.5" />
                              ) : align === "center" ? (
                                <AlignCenter className="w-3.5 h-3.5" />
                              ) : (
                                <AlignRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      <div
                        className={
                          targetZone.preserveLayout && (targetZone.adaptiveFontSize ?? true)
                            ? "opacity-40 pointer-events-none"
                            : ""
                        }
                      >
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.fontSize}:{" "}
                          {targetZone.preserveLayout && (targetZone.adaptiveFontSize ?? true)
                            ? isRu ? "Авто" : "Auto"
                            : `${targetZone.visual.fontSize}px`}
                        </label>
                        <input
                          type="range"
                          min={12}
                          max={42}
                          disabled={targetZone.preserveLayout && (targetZone.adaptiveFontSize ?? true)}
                          value={targetZone.visual.fontSize}
                          onChange={(e) =>
                            updateTarget({
                              visual: {
                                ...targetZone.visual,
                                fontSize: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-cyan-400 disabled:cursor-not-allowed"
                        />
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.outlineWidth}: {targetZone.visual.outlineWidth}px
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={4}
                          step={0.2}
                          value={targetZone.visual.outlineWidth}
                          onChange={(e) =>
                            updateTarget({
                              visual: {
                                ...targetZone.visual,
                                outlineWidth: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {isRu ? "Тень" : "Shadow"}: {targetZone.visual.shadowBlur}px
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          step={1}
                          value={targetZone.visual.shadowBlur}
                          onChange={(e) =>
                            updateTarget({
                              visual: {
                                ...targetZone.visual,
                                shadowBlur: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {t.zones.glowIntensity}:{" "}
                          {Math.round(targetZone.visual.glowIntensity * 100)}%
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={targetZone.visual.glowIntensity}
                          onChange={(e) =>
                            updateTarget({
                              visual: {
                                ...targetZone.visual,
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
                          {Math.round(targetZone.visual.backdropOpacity * 100)}%
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={0.85}
                          step={0.05}
                          value={targetZone.visual.backdropOpacity}
                          onChange={(e) =>
                            updateTarget({
                              visual: {
                                ...targetZone.visual,
                                backdropOpacity: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs opacity-70 mb-1">
                          {isRu ? "Скругление фона" : "Corner Radius"}: {targetZone.visual.borderRadius}px
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          step={1}
                          value={targetZone.visual.borderRadius}
                          onChange={(e) =>
                            updateTarget({
                              visual: {
                                ...targetZone.visual,
                                borderRadius: Number(e.target.value),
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
                          width: "100%",
                          padding:
                            targetZone.visual.backdropOpacity > 0 ? "8px 14px" : "2px 4px",
                          borderRadius: targetZone.visual.borderRadius,
                          backgroundColor:
                            targetZone.visual.backdropOpacity > 0
                              ? `rgba(8, 11, 18, ${targetZone.visual.backdropOpacity})`
                              : "transparent",
                          fontFamily: targetZone.visual.fontFamily,
                          fontSize: `${targetZone.visual.fontSize}px`,
                          fontWeight: targetZone.visual.fontWeight,
                          color: targetZone.visual.textColor,
                          textAlign: targetZone.visual.textAlign,
                          WebkitTextStroke:
                            targetZone.visual.outlineWidth > 0
                              ? `${targetZone.visual.outlineWidth}px ${targetZone.visual.outlineColor}`
                              : undefined,
                          paintOrder: "stroke fill",
                          textShadow:
                            targetZone.visual.glowIntensity > 0
                              ? `0 2px ${targetZone.visual.shadowBlur}px rgba(0,0,0,0.9), 0 0 ${Math.round(
                                  18 * targetZone.visual.glowIntensity
                                )}px ${targetZone.visual.glowColor}`
                              : `0 2px ${targetZone.visual.shadowBlur}px rgba(0,0,0,0.9)`,
                        }}
                      >
                        {t.zones.previewText}
                      </div>
                    </div>
                  </div>
                )}
                </div>
                );
              })()}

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
                          ? "Включает и выключает перевод и оверлей одновременно."
                          : "Turns translation and overlay on or off together.",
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
                  <div className={`${theme.panel} p-5 space-y-3`}>
                    <div className="text-xs font-semibold opacity-90 flex items-center gap-1.5">
                      <Settings2 className="w-4 h-4 text-cyan-300" />
                      {isRu ? "Поведение окна и системный трей" : "Window & System Tray"}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      <div className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 text-xs">
                        <span>{t.general.minimizeToTray}</span>
                        <ToggleSwitch
                          checked={config.minimizeToTray}
                          onChange={(val) => updateAndSave({ ...config, minimizeToTray: val })}
                        />
                      </div>

                      <div className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 text-xs">
                        <span>{t.general.startMinimized}</span>
                        <ToggleSwitch
                          checked={config.startMinimized}
                          onChange={(val) => updateAndSave({ ...config, startMinimized: val })}
                        />
                      </div>

                      <div className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 text-xs">
                        <span>
                          {isRu ? "Запускать вместе с Windows" : "Launch on Windows startup"}
                        </span>
                        <ToggleSwitch
                          checked={config.autoStart}
                          onChange={(val) => updateAndSave({ ...config, autoStart: val })}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Performance & Maintenance */}
                  <div className={`${theme.panel} p-5 space-y-4`}>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        {isRu
                          ? `Экономия ЦП (порог изменения кадра): ${(config.diffThreshold * 100).toFixed(1)}%`
                          : `CPU Saver (Frame Diff Threshold): ${(config.diffThreshold * 100).toFixed(1)}%`}
                        <InfoTooltip
                          text={
                            isRu
                              ? "Если картинка в зоне изменилась меньше этого порога, OCR не запускается. 2–3% идеально экономят ресурсы."
                              : "Skips OCR when pixels inside the zone change less than this threshold."
                          }
                        />
                      </label>
                      <input
                        type="range"
                        min={0.005}
                        max={0.1}
                        step={0.005}
                        value={config.diffThreshold}
                        onChange={(e) =>
                          updateAndSave({ ...config, diffThreshold: Number(e.target.value) })
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10 flex-wrap">
                      <button
                        onClick={async () => {
                          await invoke("clear_translation_cache").catch(() => {});
                          setCacheCleared(true);
                          setTimeout(() => setCacheCleared(false), 2000);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs transition"
                      >
                        {cacheCleared
                          ? isRu ? "Кэш очищен!" : "Cache Cleared!"
                          : isRu ? "Очистить кэш перевода" : "Clear Translation Cache"}
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={async () => {
                            const def = await invoke<AppConfig>("reset_config").catch(() => null);
                            if (def) setConfig(def);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-xs text-red-200 transition"
                        >
                          {isRu ? "Сбросить настройки" : "Reset All Settings"}
                        </button>

                        <button
                          onClick={() => setShowWizard(true)}
                          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs shrink-0 ${theme.accentBg}`}
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          {isRu ? "Запустить мастер" : "Run Wizard"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
          </div>
        </main>
      </div>
    </div>
  );
}
