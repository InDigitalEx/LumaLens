import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  Download,
  Globe,
  Keyboard,
  Layers,
  Sparkles,
  X,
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
import { HotkeyInput } from "./HotkeyInput";
import { ModelDownloadModal } from "./ModelDownloadModal";
import { CustomSelect } from "./CustomSelect";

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
            {[0, 1, 2, 3, 4, 5].map((i) => (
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
      <div className="px-6 py-2 bg-black/25 border-b border-white/10 flex items-center justify-between text-[11px] text-slate-300">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="opacity-60">{isRu ? "Текущий режим:" : "Current setup:"}</span>
          <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 font-semibold">
            {config.translationMode === "auto"
              ? isRu ? "Авто (Реалтайм)" : "Auto"
              : config.translationMode === "hotkey"
                ? isRu ? "По кнопке" : "Hotkey"
                : isRu ? "Удержание" : "Hold"}
          </span>
          <span className="opacity-40">•</span>
          <span className="font-mono text-white/90">{config.sourceLang.toUpperCase()} → {config.targetLang.toUpperCase()}</span>
          <span className="opacity-40">•</span>
          <span className="text-violet-300 font-medium">
            {config.ocrEngine === "onnx_server" ? "PP-OCRv4 HD" : config.ocrEngine === "onnx_directml" ? "PP-OCRv4" : "Windows OCR"}
          </span>
          <span className="opacity-40">•</span>
          <span className="text-emerald-300 font-medium">
            {selectedTr?.name || config.translatorEngine}
          </span>
        </div>
        <span className="text-[10px] opacity-55">
          {isRu ? `Шаг ${step + 1} из 6` : `Step ${step + 1} of 6`}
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
                    title: "PP-OCRv4 Fast",
                    badge: mobileStatus?.installed
                      ? isRu ? "Установлен" : "Installed"
                      : "~15 MB",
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
                    title: "PP-OCRv4 HD",
                    badge: serverStatus?.installed
                      ? isRu ? "Установлен" : "Installed"
                      : "~203 MB",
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
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" />
                      {isRu
                        ? `Как подключить ${selectedTr.name}:`
                        : `How to set up ${selectedTr.name}:`}
                    </span>
                  </div>
                  <ol className="list-decimal list-inside text-[11px] opacity-80 space-y-0.5">
                    {(isRu ? selectedTr.stepsRu : selectedTr.stepsEn)?.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                  {config.translatorEngine === "gemini" && (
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
                  )}
                  {config.translatorEngine === "openai" && (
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
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="step4-hotkeys"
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

          {step === 5 && (
            <motion.div
              key="step5"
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
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => finishWizard(true)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-500/25 hover:bg-violet-500/35 border border-violet-400/40 text-xs font-semibold text-violet-100 transition"
                >
                  <Layers className="w-4 h-4" />
                  {isRu ? "Выделить зоны на экране" : "Open Zone Editor"}
                </button>
                <button
                  onClick={() => finishWizard(false)}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs ${theme.accentBg}`}
                >
                  {isRu ? "Открыть настройки LumaLens" : "Go to LumaLens"}
                </button>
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
      {step < 5 && (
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
            onClick={() => setStep((s) => Math.min(5, s + 1))}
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
