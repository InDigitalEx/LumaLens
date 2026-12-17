import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  EyeOff,
  Globe,
  Keyboard,
  Layers,
  Maximize2,
  Settings2,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import {
  AppConfig,
  ModelDownloadProgress,
  ModelsStatus,
  OcrEngine,
  TranslatorEngine,
  UiTheme,
} from "../types/config";
import { TRANSLATION_LANGUAGES, UI_LANGUAGES } from "../i18n/translations";
import { UI_THEMES } from "../presets/visualPresets";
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
import { HotkeyInput } from "./HotkeyInput";
import { ModelDownloadModal } from "./ModelDownloadModal";
import { CustomSelect } from "./CustomSelect";
import { ToggleSwitch } from "./ToggleSwitch";

export interface TranslatorMeta {
  id: TranslatorEngine;
  name: string;
  isPaid: boolean;
  badgeRu: string;
  badgeEn: string;
  descRu: string;
  prosRu: string;
  descEn: string;
  prosEn: string;
  speed: number;
  quality: number;
  economy: number;
  stepsRu?: string[];
  stepsEn?: string[];
  guideUrl?: string;
  guideLabelRu?: string;
  guideLabelEn?: string;
  copyCmd?: string;
}

export const TRANSLATOR_INFO: TranslatorMeta[] = [
  {
    id: "google_free",
    name: "Google Translate (Free)",
    isPaid: false,
    badgeRu: "Бесплатно",
    badgeEn: "Free",
    descRu: "Быстрый базовый переводчик через публичный веб-сервис Google.",
    prosRu: "Работает сразу из коробки без регистрации и ключей.",
    descEn: "Fast standard translator via Google public endpoint.",
    prosEn: "Works out of the box with zero registration or keys.",
    speed: 5,
    quality: 3,
    economy: 5,
  },
  {
    id: "openrouter",
    name: "OpenRouter (Free AI)",
    isPaid: false,
    badgeRu: "Бесплатно · API",
    badgeEn: "Free · API",
    descRu: "Единый шлюз к десяткам бесплатных нейросетей (Gemma 4, Nemotron, авто-роутер).",
    prosRu: "Без карты! Модель openrouter/free сама выбирает доступную бесплатную нейросеть.",
    descEn: "Single gateway to free AI models (Gemma 4, Nemotron, auto-router).",
    prosEn: "No credit card needed! openrouter/free auto-picks an available free model.",
    speed: 4,
    quality: 5,
    economy: 5,
    stepsRu: [
      "Зарегистрируйтесь на openrouter.ai (карта не нужна).",
      "Откройте раздел «Keys» и создайте новый API-ключ (начинается с sk-or-).",
      "Вставьте ключ ниже и оставьте модель openrouter/free или выберите другую :free модель.",
    ],
    stepsEn: [
      "Sign up at openrouter.ai (no credit card required).",
      "Open Keys and create a new API key (starts with sk-or-).",
      "Paste the key below and keep openrouter/free or pick any :free model.",
    ],
    guideUrl: "https://openrouter.ai/keys",
    guideLabelRu: "Получить ключ OpenRouter",
    guideLabelEn: "Get OpenRouter Key",
  },
  {
    id: "groq",
    name: "Groq (Free · Ultra-Fast)",
    isPaid: false,
    badgeRu: "Бесплатно · Супербыстрый",
    badgeEn: "Free · Ultra-Fast",
    descRu: "Молниеносные облачные LPU-серверы с щедрым бесплатным тарифом (Llama, Qwen3).",
    prosRu: "500+ токенов/сек, без карты, отлично подходит для оверлея в реальном времени.",
    descEn: "Blazing-fast LPU cloud inference with a generous free tier (Llama, Qwen3).",
    prosEn: "500+ tok/s, no card needed, ideal for real-time game overlays.",
    speed: 5,
    quality: 4,
    economy: 5,
    stepsRu: [
      "Войдите на console.groq.com (карта не нужна).",
      "Перейдите в «API Keys» и нажмите «Create API Key».",
      "Вставьте ключ ниже — для максимального лимита (14 400 запросов/день) подходит llama-3.1-8b-instant.",
    ],
    stepsEn: [
      "Sign in at console.groq.com (no credit card required).",
      "Go to API Keys and click Create API Key.",
      "Paste the key below — llama-3.1-8b-instant offers 14,400 free requests/day.",
    ],
    guideUrl: "https://console.groq.com/keys",
    guideLabelRu: "Получить ключ Groq",
    guideLabelEn: "Get Groq Key",
  },
  {
    id: "ollama",
    name: "Ollama (Локальный ИИ)",
    isPaid: false,
    badgeRu: "Бесплатно · Оффлайн",
    badgeEn: "Free · Offline",
    descRu: "Запуск локальной нейросети прямо на вашем ПК без интернета.",
    prosRu: "100% приватность, без лимитов и оплаты.",
    descEn: "Runs a local LLM directly on your PC with zero internet.",
    prosEn: "100% private, unlimited, free forever.",
    speed: 3,
    quality: 4,
    economy: 5,
    stepsRu: [
      "Скачайте и установите Ollama с сайта ollama.com.",
      "Откройте терминал и выполните: ollama run qwen2.5:7b",
      "Оставьте Ollama запущенной в трее — LumaLens подключится автоматически.",
    ],
    stepsEn: [
      "Download and install Ollama from ollama.com.",
      "Open terminal and run: ollama run qwen2.5:7b",
      "Keep Ollama running in background — LumaLens connects automatically.",
    ],
    guideUrl: "https://ollama.com/download",
    guideLabelRu: "Скачать Ollama",
    guideLabelEn: "Download Ollama",
    copyCmd: "ollama run qwen2.5:7b",
  },
  {
    id: "gemini",
    name: "Google Gemini AI",
    isPaid: true,
    badgeRu: "API · Есть Free-лимит",
    badgeEn: "API · Free Tier",
    descRu: "ИИ-перевод с пониманием игрового сленга, лора и диалогов.",
    prosRu: "Живой, естественный перевод RPG и сюжетных игр.",
    descEn: "AI translation that understands game lore, slang, and dialogue.",
    prosEn: "Natural phrasing for RPGs and story-heavy games.",
    speed: 4,
    quality: 5,
    economy: 4,
    stepsRu: [
      "Откройте Google AI Studio: aistudio.google.com",
      "Войдите в Google-аккаунт и нажмите «Get API key» → «Create API key».",
      "Скопируйте ключ (есть бесплатный тариф для личного использования) и вставьте в поле.",
    ],
    stepsEn: [
      "Open Google AI Studio: aistudio.google.com",
      "Sign in and click 'Get API key' → 'Create API key'.",
      "Copy the key (includes a generous free tier) and paste it below.",
    ],
    guideUrl: "https://aistudio.google.com/app/apikey",
    guideLabelRu: "Открыть Google AI Studio",
    guideLabelEn: "Open Google AI Studio",
  },
  {
    id: "deepl",
    name: "DeepL API",
    isPaid: true,
    badgeRu: "Платный · 500k Free",
    badgeEn: "Paid · 500k Free",
    descRu: "Точный нейронный переводчик для европейских и азиатских языков.",
    prosRu: "Отличная грамматика и аккуратный перевод коротких фраз.",
    descEn: "Accurate neural translator for European and Asian languages.",
    prosEn: "Clean grammar for short UI strings and subtitles.",
    speed: 5,
    quality: 5,
    economy: 4,
    stepsRu: [
      "Зарегистрируйтесь на deepl.com/pro-api и выберите план DeepL API Free.",
      "Откройте настройки аккаунта (Account → API Keys).",
      "Скопируйте Authentication Key (заканчивается на :fx для бесплатного плана).",
    ],
    stepsEn: [
      "Sign up at deepl.com/pro-api and select the DeepL API Free plan.",
      "Open Account → API Keys in your DeepL profile.",
      "Copy your Authentication Key (ends with :fx for the free tier).",
    ],
    guideUrl: "https://www.deepl.com/pro-api",
    guideLabelRu: "Открыть DeepL API",
    guideLabelEn: "Open DeepL API",
  },
  {
    id: "google_cloud",
    name: "Google Cloud Translation",
    isPaid: true,
    badgeRu: "Платный · 500k Free",
    badgeEn: "Paid · 500k Free",
    descRu: "Официальный облачный API Google с гарантированной стабильностью.",
    prosRu: "Не блокируется при частых запросах в динамичных играх.",
    descEn: "Official Google Cloud API with guaranteed uptime.",
    prosEn: "No rate-limit blocks during fast gameplay.",
    speed: 5,
    quality: 4,
    economy: 3,
    stepsRu: [
      "Откройте console.cloud.google.com и создайте проект.",
      "Включите API: «Cloud Translation API».",
      "В разделе «APIs & Services → Credentials» создайте API Key и вставьте его сюда.",
    ],
    stepsEn: [
      "Open console.cloud.google.com and create a project.",
      "Enable 'Cloud Translation API'.",
      "Create an API Key under 'APIs & Services → Credentials' and paste it here.",
    ],
    guideUrl: "https://console.cloud.google.com/apis/credentials",
    guideLabelRu: "Открыть Google Cloud",
    guideLabelEn: "Open Google Cloud",
  },
  {
    id: "openai",
    name: "OpenAI / GPT API",
    isPaid: true,
    badgeRu: "Платный (по токенам)",
    badgeEn: "Paid (Pay-as-you-go)",
    descRu: "Универсальный ИИ-перевод через OpenAI или совместимый API.",
    prosRu: "Высокое качество художественного текста и гибкость моделей.",
    descEn: "Flexible AI translation via OpenAI or compatible endpoints.",
    prosEn: "High literary quality and custom endpoint support.",
    speed: 4,
    quality: 5,
    economy: 2,
    stepsRu: [
      "Откройте platform.openai.com/api-keys и войдите в аккаунт.",
      "Пополните баланс в разделе Billing (обычно от $5).",
      "Нажмите «Create new secret key» и вставьте ключ в поле ниже.",
    ],
    stepsEn: [
      "Open platform.openai.com/api-keys and sign in.",
      "Add credits in Billing (minimum $5).",
      "Click 'Create new secret key' and paste it below.",
    ],
    guideUrl: "https://platform.openai.com/api-keys",
    guideLabelRu: "Открыть OpenAI API Keys",
    guideLabelEn: "Open OpenAI API Keys",
  },
];

function MiniBars({ label, val, color }: { label: string; val: number; color: string }) {
  return (
    <div className="flex items-center gap-2 text-[10px]">
      <span className="opacity-65 w-16 truncate">{label}</span>
      <div className="flex gap-0.5 flex-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full ${i <= val ? color : "bg-white/10"}`}
          />
        ))}
      </div>
    </div>
  );
}

export function OnboardingWizard({
  config,
  onSave,
  onFinish,
}: {
  config: AppConfig;
  onSave: (next: AppConfig) => Promise<void>;
  onFinish: (openZones: boolean) => void;
}) {
  const [step, setStep] = useState(0);
  const [mobileStatus, setMobileStatus] = useState<ModelsStatus | null>(null);
  const [serverStatus, setServerStatus] = useState<ModelsStatus | null>(null);
  const [modalEngine, setModalEngine] = useState<OcrEngine | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [dlProgress, setDlProgress] = useState<ModelDownloadProgress | null>(null);
  const [dlError, setDlError] = useState("");
  const [copiedCmd, setCopiedCmd] = useState(false);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const TOTAL_STEPS = 8;

  const isRu = config.uiLanguage === "ru";
  const theme = UI_THEMES[config.uiTheme] || UI_THEMES.glass;

  useEffect(() => {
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

    const unlisten = listen<ModelDownloadProgress>(
      "model-download-progress",
      (e) => {
        setDlProgress(e.payload);
      }
    );
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [config.onnxModelsDir]);

  const selectOcrEngine = (eng: OcrEngine) => {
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
    onSave({ ...config, ocrEngine: eng });
  };

  const handleDownloadModels = async (targetEngine: OcrEngine) => {
    const variant = targetEngine === "onnx_server" ? "server" : "mobile";
    setDownloading(true);
    setDlError("");
    try {
      const status = await invoke<ModelsStatus>("download_ppocr_models", {
        modelsDir: config.onnxModelsDir,
        variant,
      });
      if (variant === "server") setServerStatus(status);
      else setMobileStatus(status);
      await onSave({ ...config, ocrEngine: targetEngine });
      setModalEngine(null);
    } catch (err) {
      setDlError(String(err));
    } finally {
      setDownloading(false);
    }
  };

  const finishWizard = async (openZones: boolean) => {
    await onSave({ ...config, firstRunCompleted: true });
    onFinish(openZones);
  };

  const selectedTr = TRANSLATOR_INFO.find((t) => t.id === config.translatorEngine);

  return (
    <div
      className={`w-full h-full flex flex-col rounded-2xl border ${theme.border} ${theme.shell} overflow-hidden`}
    >
      {/* Top Bar */}
      <div
        data-tauri-drag-region
        className={`flex items-center justify-between px-6 py-4 border-b ${theme.border}`}
      >
        <div className="flex items-center gap-3 pointer-events-none">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-400 to-violet-500 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-slate-950" />
          </div>
          <div>
            <div className="text-sm font-bold">LumaLens</div>
            <div className="text-[11px] opacity-65">
              {isRu ? "Мастер первоначальной настройки" : "Initial Setup Wizard"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === step
                    ? "w-7 bg-cyan-400"
                    : i < step
                      ? "w-3 bg-cyan-400/50"
                      : "w-3 bg-white/15"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => invoke("quit_app")}
            title={isRu ? "Закрыть приложение" : "Close Application"}
            className="w-7 h-7 rounded-lg flex items-center justify-center bg-white/5 hover:bg-red-500/80 text-slate-300 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Current Mode & Pipeline Bar */}
      <div className="px-6 py-2 bg-black/30 border-b border-white/10 flex items-center justify-between gap-2 text-[11px] text-slate-300 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="opacity-55 mr-0.5">{isRu ? "Текущий режим:" : "Current setup:"}</span>
          <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 font-semibold">
            {config.translationMode === "auto"
              ? isRu ? "Авто (Реалтайм)" : "Auto"
              : config.translationMode === "hotkey"
                ? isRu ? "По кнопке" : "Hotkey"
                : isRu ? "Удержание" : "Hold"}
          </span>
          <span className="opacity-35">•</span>
          <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/15 font-mono text-white/90 font-medium">
            {config.sourceLang.toUpperCase()} → {config.targetLang.toUpperCase()}
          </span>
          <span className="opacity-35">→</span>
          <span className="px-2 py-0.5 rounded-md bg-violet-500/15 border border-violet-400/30 text-violet-300 font-medium">
            {config.ocrEngine === "onnx_server" ? "PP-OCRv6 Medium HD" : config.ocrEngine === "onnx_directml" ? "PP-OCRv6 Small" : "Windows OCR"}
          </span>
          <span className="opacity-35">→</span>
          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-medium">
            {selectedTr?.name || config.translatorEngine}
          </span>
          {supportsLlmPrompt(config.translatorEngine) && (() => {
            const activePreset = detectActivePromptPreset(config.llmPrompt);
            return (
              <span
                title={isRu ? `Промпт: ${activePreset.labelRu}` : `Prompt: ${activePreset.labelEn}`}
                className={`px-2 py-0.5 rounded-md border text-[10px] font-medium ${activePreset.pillClass}`}
              >
                {isRu ? activePreset.shortRu : activePreset.shortEn}
              </span>
            );
          })()}
        </div>
        <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[10px] text-slate-300/80 font-medium shrink-0">
          {isRu ? `Шаг ${step + 1} из ${TOTAL_STEPS}` : `Step ${step + 1} of ${TOTAL_STEPS}`}
        </span>
      </div>

      {/* Step Content */}
      <div className="flex-1 p-7 overflow-y-auto flex flex-col justify-center">
        <AnimatePresence mode="wait">
          {step === 0 && (
            <motion.div
              key="step0"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              className="max-w-2xl mx-auto w-full space-y-6"
            >
              <div>
                <h1 className="text-2xl font-bold text-white mb-2">
                  {isRu ? "Давайте начнём с LumaLens!" : "Welcome to LumaLens!"}
                </h1>
                <p className="text-sm opacity-75">
                  {isRu
                    ? "За минуту настроим язык, способ распознавания текста и переводчик под ваши игры."
                    : "Let's configure language, OCR engine, and translator for your games in one minute."}
                </p>
              </div>

              <div className={`${theme.panel} p-5 space-y-4`}>
                <div>
                  <label className="block text-xs opacity-70 mb-2">
                    <Globe className="w-3.5 h-3.5 inline mr-1.5" />
                    {isRu ? "Язык интерфейса" : "Interface Language"}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {UI_LANGUAGES.map((l) => (
                      <button
                        key={l.code}
                        onClick={() => onSave({ ...config, uiLanguage: l.code })}
                        className={`py-2 px-3 rounded-xl text-xs border transition ${
                          config.uiLanguage === l.code
                            ? "!border-cyan-400 ring-2 ring-cyan-400/35 !bg-cyan-500/20 text-white font-semibold"
                            : "border-white/10 bg-black/25 opacity-75 hover:opacity-100"
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs opacity-70 mb-2">
                    {isRu ? "Тема оформления" : "Visual Theme"}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["glass", "cyber", "fluent"] as UiTheme[]).map((th) => (
                      <button
                        key={th}
                        onClick={() => onSave({ ...config, uiTheme: th })}
                        className={`py-2.5 px-3 rounded-xl text-xs border transition ${
                          config.uiTheme === th
                            ? "!border-cyan-400 ring-2 ring-cyan-400/35 !bg-cyan-500/20 text-white font-semibold"
                            : "border-white/10 bg-black/25 opacity-75 hover:opacity-100"
                        }`}
                      >
                        {UI_THEMES[th].name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              className="max-w-2xl mx-auto w-full space-y-5"
            >
              <h2 className="text-xl font-bold">
                {isRu ? "Языки перевода и режим" : "Languages & Mode"}
              </h2>
              <div className={`${theme.panel} p-5 grid grid-cols-2 gap-4`}>
                <div>
                  <label className="block text-xs opacity-70 mb-1.5">
                    {isRu ? "Язык в игре" : "Game Language"}
                  </label>
                  <CustomSelect
                    theme={config.uiTheme}
                    value={config.sourceLang}
                    onChange={(val) => onSave({ ...config, sourceLang: val })}
                    options={TRANSLATION_LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
                  />
                </div>
                <div>
                  <label className="block text-xs opacity-70 mb-1.5">
                    {isRu ? "Переводить на" : "Translate To"}
                  </label>
                  <CustomSelect
                    theme={config.uiTheme}
                    value={config.targetLang}
                    onChange={(val) => onSave({ ...config, targetLang: val })}
                    options={TRANSLATION_LANGUAGES.filter((l) => l.code !== "auto").map((l) => ({
                      value: l.code,
                      label: l.label,
                    }))}
                  />
                </div>
              </div>

              <div className={`${theme.panel} p-5 space-y-2`}>
                <div className="text-xs font-semibold opacity-80 mb-2">
                  {isRu ? "Как переводить?" : "How should it translate?"}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    {
                      id: "auto" as const,
                      title: isRu ? "Авто (Реалтайм)" : "Auto Real-Time",
                      desc: isRu
                        ? "Сам переводит при смене субтитров"
                        : "Translates automatically when text changes",
                    },
                    {
                      id: "hotkey" as const,
                      title: isRu ? "По кнопке" : "On-Demand Hotkey",
                      desc: isRu
                        ? `Перевод только по нажатию ${config.hotkeys.translateOnce || "Alt+Shift+T"}`
                        : `Translates only when pressing ${config.hotkeys.translateOnce || "Alt+Shift+T"}`,
                    },
                    {
                      id: "hold" as const,
                      title: isRu ? "Удержание" : "Hold-to-Peek",
                      desc: isRu
                        ? `Видно, пока держишь ${config.hotkeys.holdToPeek || "Alt+Shift+H"}`
                        : `Visible while holding ${config.hotkeys.holdToPeek || "Alt+Shift+H"}`,
                    },
                  ].map((m) => (
                    <button
                      key={m.id}
                      onClick={() =>
                        onSave({ ...config, translationMode: m.id })
                      }
                      className={`p-3 rounded-xl border text-left transition ${
                        config.translationMode === m.id
                          ? "!border-cyan-400 ring-2 ring-cyan-400/35 !bg-cyan-500/15"
                          : "border-white/10 bg-black/25 opacity-75 hover:opacity-100"
                      }`}
                    >
                      <div className="text-xs font-semibold mb-1">{m.title}</div>
                      <div className="text-[11px] opacity-70">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className={`${theme.panel} p-5 space-y-3`}>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-emerald-300" />
                      {isRu
                        ? "Моментальное скрытие при исчезновении текста"
                        : "Instant hide when text disappears"}
                    </div>
                    <div className="text-[11px] opacity-65 mt-0.5">
                      {isRu
                        ? "Сразу убирает перевод при смене окна или закрытии игры (с защитой от мерцания в 2 кадра)."
                        : "Clears translations right away when switching windows (with 2-frame anti-flicker)."}
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={config.instantHide ?? true}
                    onChange={(v) => onSave({ ...config, instantHide: v })}
                  />
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-semibold opacity-85">
                    <EyeOff className="w-4 h-4 text-cyan-300" />
                    {isRu ? "Автоскрытие по таймеру:" : "Auto-hide timer:"}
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
                        type="button"
                        onClick={() => onSave({ ...config, autoHideSeconds: preset.val })}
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
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              className="max-w-3xl mx-auto w-full space-y-4"
            >
              <div>
                <h2 className="text-xl font-bold">
                  {isRu ? "Движок распознавания текста (OCR)" : "OCR Engine"}
                </h2>
                <p className="text-xs opacity-70 mt-1">
                  {isRu
                    ? "Выберите встроенный движок Windows или скачайте нейросеть для сложных игровых шрифтов."
                    : "Choose built-in Windows OCR or download a neural model for stylized game fonts."}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  {
                    id: "windows_ocr" as OcrEngine,
                    title: "Windows OCR",
                    badge: isRu ? "Встроен" : "Built-in",
                    desc: isRu
                      ? "0% нагрузки на видеокарту, мгновенный старт, поддержка всех языков Windows."
                      : "0% GPU load, instant start, supports all Windows languages.",
                    speed: 5,
                    load: 5,
                    fonts: 3,
                    installed: true,
                  },
                  {
                    id: "onnx_directml" as OcrEngine,
                    title: "PP-OCRv6 Small",
                    badge: mobileStatus?.installed
                      ? isRu ? "Установлен" : "Installed"
                      : "~30 MB",
                    desc: isRu
                      ? "Быстрая нейросеть для игр. Хорошо читает обводку, тени и субтитры на GPU."
                      : "Fast neural OCR for games. Great with outlines, shadows, and subtitles.",
                    speed: 4,
                    load: 3,
                    fonts: 4,
                    installed: !!mobileStatus?.installed,
                  },
                  {
                    id: "onnx_server" as OcrEngine,
                    title: "PP-OCRv6 Medium HD",
                    badge: serverStatus?.installed
                      ? isRu ? "Установлен" : "Installed"
                      : "~132 MB",
                    desc: isRu
                      ? "Тяжеловесная HD-нейросеть: максимальная точность для сложных шрифтов и мелкого HUD."
                      : "Heavyweight HD neural model: peak accuracy on tough fonts and tiny HUD.",
                    speed: 3,
                    load: 2,
                    fonts: 5,
                    installed: !!serverStatus?.installed,
                  },
                ].map((opt) => {
                  const selected = config.ocrEngine === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => selectOcrEngine(opt.id)}
                      className={`${theme.panel} p-3.5 text-left transition flex flex-col gap-2 ${
                        selected
                          ? "!border-cyan-400 ring-2 ring-cyan-400/40 !bg-cyan-500/15 shadow-[0_0_18px_rgba(0,240,255,0.18)]"
                          : "opacity-80 hover:opacity-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                          {opt.title}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 ${
                            opt.installed
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                              : "bg-cyan-500/15 text-cyan-200 border border-cyan-400/30"
                          }`}
                        >
                          {opt.id !== "windows_ocr" &&
                            (opt.installed ? (
                              <CheckCircle2 className="w-2.5 h-2.5" />
                            ) : (
                              <Download className="w-2.5 h-2.5" />
                            ))}
                          {opt.badge}
                        </span>
                      </div>
                      <p className="text-[11px] opacity-75 leading-snug flex-1">{opt.desc}</p>
                      <div className="space-y-1 pt-1.5 border-t border-white/10">
                        <MiniBars label={isRu ? "Скорость" : "Speed"} val={opt.speed} color="bg-cyan-400" />
                        <MiniBars label={isRu ? "Лёгкость" : "Light"} val={opt.load} color="bg-emerald-400" />
                        <MiniBars label={isRu ? "Шрифты" : "Fonts"} val={opt.fonts} color="bg-violet-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              className="max-w-3xl mx-auto w-full space-y-3"
            >
              <h2 className="text-xl font-bold">
                {isRu ? "Выберите переводчик" : "Choose Translator"}
              </h2>
              <div className="grid grid-cols-3 gap-2.5">
                {TRANSLATOR_INFO.map((tr) => {
                  const selected = config.translatorEngine === tr.id;
                  return (
                    <button
                      key={tr.id}
                      onClick={() =>
                        onSave({ ...config, translatorEngine: tr.id })
                      }
                      className={`p-3 rounded-xl border text-left transition flex flex-col gap-1.5 ${
                        selected
                          ? "!border-cyan-400 ring-2 ring-cyan-400/35 !bg-cyan-500/15"
                          : "border-white/10 bg-black/25 opacity-80 hover:opacity-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold truncate">{tr.name}</span>
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded-full shrink-0 font-semibold ${
                            tr.isPaid
                              ? "bg-amber-500/20 text-amber-300 border border-amber-400/30"
                              : "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                          }`}
                        >
                          {isRu ? tr.badgeRu : tr.badgeEn}
                        </span>
                      </div>
                      <div className="text-[10px] opacity-75 leading-snug">
                        {isRu ? tr.descRu : tr.descEn}
                      </div>
                      <div className="space-y-1 pt-1 border-t border-white/10 mt-auto">
                        <MiniBars
                          label={isRu ? "Скорость" : "Speed"}
                          val={tr.speed}
                          color="bg-cyan-400"
                        />
                        <MiniBars
                          label={isRu ? "Качество" : "Quality"}
                          val={tr.quality}
                          color="bg-violet-400"
                        />
                        <MiniBars
                          label={isRu ? "Выгода" : "Economy"}
                          val={tr.economy}
                          color="bg-emerald-400"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Step-by-Step API Guide inside Wizard when API/Ollama provider is selected */}
              {selectedTr && selectedTr.stepsRu && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`${theme.panel} p-3.5 space-y-2 border-amber-400/30`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" />
                      {isRu
                        ? `Как подключить ${selectedTr.name}`
                        : `How to set up ${selectedTr.name}`}
                    </span>
                    {selectedTr.guideUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          invoke("open_external_url", { url: selectedTr.guideUrl }).catch(() => {})
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[11px] font-semibold text-amber-100 transition"
                      >
                        <span>{isRu ? selectedTr.guideLabelRu : selectedTr.guideLabelEn}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <ol className="space-y-1.5 text-[11px] text-slate-200/90">
                    {(isRu ? selectedTr.stepsRu : selectedTr.stepsEn)?.map((s, idx) => (
                      <li key={idx} className="flex items-start gap-2 leading-relaxed">
                        <span className="shrink-0 w-4 h-4 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold flex items-center justify-center mt-0.5">
                          {idx + 1}
                        </span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ol>
                  {selectedTr.copyCmd && (
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-black/50 border border-white/15">
                      <code className="text-[11px] font-mono text-cyan-300 truncate">
                        {selectedTr.copyCmd}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(selectedTr.copyCmd || "").catch(() => {});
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
                  {config.translatorEngine === "gemini" && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="password"
                        placeholder="Gemini API Key"
                        value={config.apiKeys.geminiKey}
                        onChange={(e) =>
                          onSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, geminiKey: e.target.value },
                          })
                        }
                        className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-1.5 text-xs"
                      />
                      <CustomSelect
                        theme={config.uiTheme}
                        size="sm"
                        value={config.apiKeys.geminiModel || "gemini-3.5-flash-lite"}
                        onChange={(val) =>
                          onSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, geminiModel: val },
                          })
                        }
                        options={withCurrentModel(GEMINI_MODEL_OPTIONS, config.apiKeys.geminiModel)}
                      />
                    </div>
                  )}
                  {config.translatorEngine === "openai" && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="password"
                        placeholder="OpenAI API Key"
                        value={config.apiKeys.openaiKey}
                        onChange={(e) =>
                          onSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, openaiKey: e.target.value },
                          })
                        }
                        className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-1.5 text-xs"
                      />
                      <CustomSelect
                        theme={config.uiTheme}
                        size="sm"
                        value={config.apiKeys.openaiModel || "gpt-4o-mini"}
                        onChange={(val) =>
                          onSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, openaiModel: val },
                          })
                        }
                        options={withCurrentModel(OPENAI_MODEL_OPTIONS, config.apiKeys.openaiModel)}
                      />
                    </div>
                  )}
                  {config.translatorEngine === "openrouter" && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="password"
                        placeholder="OpenRouter API Key (sk-or-...)"
                        value={config.apiKeys.openrouterKey || ""}
                        onChange={(e) =>
                          onSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, openrouterKey: e.target.value },
                          })
                        }
                        className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-1.5 text-xs"
                      />
                      <CustomSelect
                        theme={config.uiTheme}
                        size="sm"
                        value={config.apiKeys.openrouterModel || "openrouter/free"}
                        onChange={(val) =>
                          onSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, openrouterModel: val },
                          })
                        }
                        options={withCurrentModel(OPENROUTER_MODEL_OPTIONS, config.apiKeys.openrouterModel)}
                      />
                    </div>
                  )}
                  {config.translatorEngine === "groq" && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="password"
                        placeholder="Groq API Key (gsk_...)"
                        value={config.apiKeys.groqKey || ""}
                        onChange={(e) =>
                          onSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, groqKey: e.target.value },
                          })
                        }
                        className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-1.5 text-xs"
                      />
                      <CustomSelect
                        theme={config.uiTheme}
                        size="sm"
                        value={config.apiKeys.groqModel || "llama-3.1-8b-instant"}
                        onChange={(val) =>
                          onSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, groqModel: val },
                          })
                        }
                        options={withCurrentModel(GROQ_MODEL_OPTIONS, config.apiKeys.groqModel)}
                      />
                    </div>
                  )}
                  {config.translatorEngine === "ollama" && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="http://localhost:11434"
                        value={config.apiKeys.ollamaUrl}
                        onChange={(e) =>
                          onSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, ollamaUrl: e.target.value },
                          })
                        }
                        className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-1.5 text-xs"
                      />
                      <CustomSelect
                        theme={config.uiTheme}
                        size="sm"
                        value={config.apiKeys.ollamaModel || "qwen2.5:7b"}
                        onChange={(val) =>
                          onSave({
                            ...config,
                            apiKeys: { ...config.apiKeys, ollamaModel: val },
                          })
                        }
                        options={withCurrentModel(OLLAMA_MODEL_OPTIONS, config.apiKeys.ollamaModel)}
                      />
                    </div>
                  )}
                  {config.translatorEngine === "deepl" && (
                    <input
                      type="password"
                      placeholder="DeepL Auth Key"
                      value={config.apiKeys.deeplKey}
                      onChange={(e) =>
                        onSave({
                          ...config,
                          apiKeys: { ...config.apiKeys, deeplKey: e.target.value },
                        })
                      }
                      className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-1.5 text-xs"
                    />
                  )}
                  {config.translatorEngine === "google_cloud" && (
                    <input
                      type="password"
                      placeholder="Google Cloud API Key"
                      value={config.apiKeys.googleCloudKey}
                      onChange={(e) =>
                        onSave({
                          ...config,
                          apiKeys: {
                            ...config.apiKeys,
                            googleCloudKey: e.target.value,
                          },
                        })
                      }
                      className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-1.5 text-xs"
                    />
                  )}
                </motion.div>
              )}

              {/* LLM Prompt Presets (only for Gemini / OpenAI / Ollama) */}
              {supportsLlmPrompt(config.translatorEngine) && (() => {
                const activePreset = detectActivePromptPreset(config.llmPrompt);
                return (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`${theme.panel} p-3.5 space-y-2.5 border-cyan-400/25`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-white/90">
                        {isRu ? "Стиль / промпт перевода" : "Translation Prompt Preset"}
                      </span>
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
                            onClick={() => onSave({ ...config, llmPrompt: preset.prompt })}
                            className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium transition ${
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
                        className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium transition ${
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
                      rows={2}
                      value={config.llmPrompt || ""}
                      onChange={(e) => onSave({ ...config, llmPrompt: e.target.value })}
                      placeholder={
                        isRu
                          ? "Оставьте пустым — используется «Игровой (универсальный)»."
                          : "Leave empty to use Gaming (General)."
                      }
                      className="w-full bg-black/40 border border-white/15 focus:border-cyan-400/60 rounded-lg px-3 py-1.5 text-[11px] leading-relaxed outline-none resize-y transition"
                    />
                  </motion.div>
                );
              })()}
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="step4-display"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              className="max-w-2xl mx-auto w-full space-y-4"
            >
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Maximize2 className="w-5 h-5 text-cyan-300" />
                  {isRu ? "Режим отображения и области экрана" : "Display Mode & Layout"}
                </h2>
                <p className="text-xs opacity-70 mt-1">
                  {isRu
                    ? "Выберите, переводить ли весь экран сразу или только выделенные области (субтитры, диалоги, интерфейс)."
                    : "Choose between translating the whole screen or dedicated zones."}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onSave({ ...config, fullScreenMode: false })}
                  className={`p-4 rounded-xl border text-left transition space-y-1.5 ${
                    !config.fullScreenMode
                      ? "!border-cyan-400 ring-2 ring-cyan-400/35 !bg-cyan-500/15"
                      : "border-white/10 bg-black/25 opacity-75 hover:opacity-100"
                  }`}
                >
                  <div className="text-xs font-bold flex items-center gap-2">
                    <Layers className="w-4 h-4 text-cyan-300" />
                    {isRu ? "Отдельные зоны" : "Separate Zones"}
                  </div>
                  <div className="text-[11px] opacity-70 leading-relaxed">
                    {isRu
                      ? "Максимальная скорость и точность: OCR сканирует только нужные прямоугольники на экране."
                      : "Fastest & most accurate: OCR scans only selected regions."}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onSave({ ...config, fullScreenMode: true })}
                  className={`p-4 rounded-xl border text-left transition space-y-1.5 ${
                    config.fullScreenMode
                      ? "!border-cyan-400 ring-2 ring-cyan-400/35 !bg-cyan-500/15"
                      : "border-white/10 bg-black/25 opacity-75 hover:opacity-100"
                  }`}
                >
                  <div className="text-xs font-bold flex items-center gap-2">
                    <Maximize2 className="w-4 h-4 text-violet-300" />
                    {isRu ? "Весь экран (поверх текста)" : "Full Screen (In-Place)"}
                  </div>
                  <div className="text-[11px] opacity-70 leading-relaxed">
                    {isRu
                      ? "Автоматически находит и переводит весь текст на экране прямо поверх оригинала."
                      : "Automatically detects and translates text across the entire screen."}
                  </div>
                </button>
              </div>

              {(() => {
                const targetZone = config.fullScreenMode ? config.fullScreenZone : config.zones[0];
                if (!targetZone) return null;
                const updateTarget = (patch: Partial<typeof targetZone>) => {
                  if (config.fullScreenMode) {
                    onSave({ ...config, fullScreenZone: { ...config.fullScreenZone, ...patch } });
                  } else {
                    onSave({
                      ...config,
                      zones: config.zones.map((z, idx) => (idx === 0 ? { ...z, ...patch } : z)),
                    });
                  }
                };
                return (
                  <div className={`${theme.panel} p-4 space-y-3`}>
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold">
                          {isRu ? "Сохранять расположение строк" : "Preserve text positions"}
                        </div>
                        <div className="text-[11px] opacity-65">
                          {isRu
                            ? "Выводит каждую переведённую строку на месте оригинала."
                            : "Places each translated line where the original appears."}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={targetZone.preserveLayout ?? true}
                        onChange={(v) => updateTarget({ preserveLayout: v })}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 text-xs pt-2.5 border-t border-white/10">
                      <div>
                        <div className="font-semibold">
                          {isRu ? "Адаптивный размер шрифта" : "Adaptive font size"}
                        </div>
                        <div className="text-[11px] opacity-65">
                          {isRu
                            ? "Автоматически подбирает кегль под высоту исходного текста."
                            : "Matches translated font size to original text height."}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={targetZone.adaptiveFontSize ?? true}
                        onChange={(v) => updateTarget({ adaptiveFontSize: v })}
                      />
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          )}

          {step === 5 && (
            <motion.div
              key="step5-hotkeys"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              className="max-w-2xl mx-auto w-full space-y-4"
            >
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Keyboard className="w-5 h-5 text-cyan-300" />
                  {isRu ? "Горячие клавиши" : "Hotkeys"}
                </h2>
                <p className="text-xs opacity-70 mt-1">
                  {isRu
                    ? "Нажмите на любое поле и нажмите нужную комбинацию клавиш на клавиатуре (например, Alt+Shift+T или F8)."
                    : "Click any field and press your desired key combination (e.g. Alt+Shift+T or F8)."}
                </p>
              </div>

              <div className={`${theme.panel} p-5 grid grid-cols-2 gap-4`}>
                {(
                  [
                    {
                      key: "toggleOverlay" as const,
                      defaultVal: "Alt+Shift+O",
                      label: isRu ? "Включение и выключение" : "Power On / Off",
                    },
                    {
                      key: "translateOnce" as const,
                      defaultVal: "Alt+Shift+T",
                      label: isRu ? "Перевести сейчас (1 раз)" : "Translate Once",
                    },
                    {
                      key: "holdToPeek" as const,
                      defaultVal: "Alt+Shift+H",
                      label: isRu ? "Удерживать для перевода" : "Hold to Peek",
                    },
                    {
                      key: "openZoneEditor" as const,
                      defaultVal: "Alt+Shift+Z",
                      label: isRu ? "Открыть редактор зон" : "Open Zone Editor",
                    },
                  ] as const
                ).map((item) => {
                  const val = config.hotkeys[item.key];
                  const allVals = Object.entries(config.hotkeys)
                    .filter(([k, v]) => k !== item.key && v && v === val);
                  return (
                    <div key={item.key}>
                      <label className="block text-xs opacity-75 mb-1.5">
                        {item.label}
                      </label>
                      <HotkeyInput
                        value={val}
                        defaultValue={item.defaultVal}
                        isRu={isRu}
                        conflict={allVals.length > 0}
                        onChange={(nextVal) =>
                          onSave({
                            ...config,
                            hotkeys: {
                              ...config.hotkeys,
                              [item.key]: nextVal,
                            },
                          })
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {step === 6 && (
            <motion.div
              key="step6-system"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              className="max-w-2xl mx-auto w-full space-y-4"
            >
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Settings2 className="w-5 h-5 text-cyan-300" />
                  {isRu ? "Система и производительность" : "System & Performance"}
                </h2>
                <p className="text-xs opacity-70 mt-1">
                  {isRu
                    ? "Настройте автозапуск вместе с Windows, поведение окна и баланс скорости/нагрузки."
                    : "Configure startup with Windows, window behavior, and speed/CPU balance."}
                </p>
              </div>

              <div className={`${theme.panel} p-5 space-y-2.5`}>
                <div className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 text-xs">
                  <div>
                    <div className="font-semibold">
                      {isRu ? "Запускать вместе с Windows" : "Launch on Windows startup"}
                    </div>
                    <div className="text-[11px] opacity-60">
                      {isRu
                        ? "LumaLens автоматически стартует при входе в систему."
                        : "Starts LumaLens automatically when you sign in."}
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={config.autoStart}
                    onChange={(val) => onSave({ ...config, autoStart: val })}
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 text-xs">
                  <div>
                    <div className="font-semibold">
                      {isRu ? "Сворачивать в системный трей" : "Minimize to system tray"}
                    </div>
                    <div className="text-[11px] opacity-60">
                      {isRu
                        ? "При закрытии окно прячется в трей, а перевод продолжает работать."
                        : "Closing the window keeps LumaLens running in the tray."}
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={config.minimizeToTray}
                    onChange={(val) => onSave({ ...config, minimizeToTray: val })}
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/10 text-xs">
                  <div>
                    <div className="font-semibold">
                      {isRu ? "Запускать свёрнутым" : "Start minimized"}
                    </div>
                    <div className="text-[11px] opacity-60">
                      {isRu
                        ? "Не открывать окно настроек поверх экрана при запуске ПК."
                        : "Keeps the settings window hidden on startup."}
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={config.startMinimized}
                    onChange={(val) => onSave({ ...config, startMinimized: val })}
                  />
                </div>
              </div>

              <div className={`${theme.panel} p-5 grid grid-cols-2 gap-4`}>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    {isRu
                      ? `Интервал сканирования: ${config.scanIntervalMs} мс`
                      : `Scan Interval: ${config.scanIntervalMs} ms`}
                  </label>
                  <input
                    type="range"
                    min={40}
                    max={500}
                    step={10}
                    value={config.scanIntervalMs}
                    onChange={(e) =>
                      onSave({ ...config, scanIntervalMs: Number(e.target.value) })
                    }
                    className="w-full accent-cyan-400"
                  />
                  <div className="text-[10px] opacity-60 mt-1">
                    {isRu ? "Меньше — быстрее реакция в динамичных играх." : "Lower reacts faster in dynamic games."}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    {isRu
                      ? `Порог изменения кадра: ${(config.diffThreshold * 100).toFixed(1)}%`
                      : `Frame Diff Threshold: ${(config.diffThreshold * 100).toFixed(1)}%`}
                  </label>
                  <input
                    type="range"
                    min={0.005}
                    max={0.1}
                    step={0.005}
                    value={config.diffThreshold}
                    onChange={(e) =>
                      onSave({ ...config, diffThreshold: Number(e.target.value) })
                    }
                    className="w-full accent-cyan-400"
                  />
                  <div className="text-[10px] opacity-60 mt-1">
                    {isRu ? "1.5–3% оптимально экономят процессор." : "1.5–3% balances speed and CPU load."}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 7 && (
            <motion.div
              key="step7-done"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="max-w-xl mx-auto text-center space-y-5"
            >
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-cyan-400 to-violet-500 flex items-center justify-center shadow-[0_0_30px_rgba(0,240,255,0.4)]">
                <CheckCircle2 className="w-8 h-8 text-slate-950" />
              </div>
              <h2 className="text-2xl font-bold">
                {isRu ? "Всё готово к запуску!" : "You're All Set!"}
              </h2>
              <p className="text-xs opacity-75 leading-relaxed">
                {isRu
                  ? "Вы всегда сможете изменить любые параметры, скачать модели или навести курсор на значок (i) для подсказки."
                  : "You can change any settings later or hover (i) icons for helpful tips."}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 font-medium">
                  {config.fullScreenMode
                    ? isRu ? "Весь экран" : "Full Screen"
                    : isRu ? "Отдельные зоны" : "Separate Zones"}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 font-medium">
                  {isRu ? "Моментальное скрытие: " : "Instant hide: "}
                  {config.instantHide ? (isRu ? "Вкл" : "On") : (isRu ? "Выкл" : "Off")}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/15 text-slate-200 font-medium">
                  {isRu ? "Автозапуск: " : "Autostart: "}
                  {config.autoStart ? (isRu ? "Вкл" : "On") : (isRu ? "Выкл" : "Off")}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/15 text-slate-200 font-mono">
                  {config.scanIntervalMs} ms
                </span>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => finishWizard(true)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/40 text-xs font-semibold text-violet-100 transition"
                >
                  <Layers className="w-4 h-4" />
                  {isRu ? "Выделить зоны на экране" : "Open Zone Editor"}
                </button>
                <motion.button
                  whileHover={{ scale: 1.04, boxShadow: "0 0 24px rgba(34,211,238,0.45)" }}
                  whileTap={{ scale: 0.96 }}
                  animate={{
                    boxShadow: [
                      "0 0 0px rgba(34,211,238,0.0)",
                      "0 0 18px rgba(34,211,238,0.35)",
                      "0 0 0px rgba(34,211,238,0.0)",
                    ],
                  }}
                  transition={{
                    boxShadow: { repeat: Infinity, duration: 2.2, ease: "easeInOut" },
                    scale: { type: "spring", stiffness: 420, damping: 24 },
                  }}
                  onClick={() => finishWizard(false)}
                  className={`relative overflow-hidden flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold ${theme.accentBg}`}
                >
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-[-20deg]"
                    animate={{ x: ["0%", "340%"] }}
                    transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut", repeatDelay: 0.8 }}
                  />
                  <span className="relative z-10">
                    {isRu ? "Открыть настройки LumaLens" : "Go to LumaLens"}
                  </span>
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <ModelDownloadModal
        open={modalEngine !== null}
        engine={modalEngine}
        isRu={isRu}
        downloading={downloading}
        progress={dlProgress}
        error={dlError}
        onConfirmDownload={() => modalEngine && handleDownloadModels(modalEngine)}
        onClose={() => setModalEngine(null)}
      />

      {/* Footer Navigation */}
      {step < TOTAL_STEPS - 1 && (
        <div
          className={`flex items-center justify-between px-6 py-4 border-t ${theme.border}`}
        >
          <button
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 text-xs transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {isRu ? "Назад" : "Back"}
          </button>

          <button
            onClick={() => finishWizard(false)}
            className="text-xs opacity-60 hover:opacity-100 transition"
          >
            {isRu ? "Пропустить мастер" : "Skip Wizard"}
          </button>

          <button
            disabled={
              step === 2 &&
              ((config.ocrEngine === "onnx_directml" && !mobileStatus?.installed) ||
                (config.ocrEngine === "onnx_server" && !serverStatus?.installed))
            }
            onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
            className={`flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs disabled:opacity-40 disabled:cursor-not-allowed ${theme.accentBg}`}
          >
            {isRu ? "Далее" : "Next"}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
