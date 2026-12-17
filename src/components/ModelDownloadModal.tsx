import { AnimatePresence, motion } from "framer-motion";
import { Cpu, Download, Loader2, Sparkles, X } from "lucide-react";
import { ModelDownloadProgress, OcrEngine } from "../types/config";

interface ModelDownloadModalProps {
  open: boolean;
  engine: OcrEngine | null;
  isRu: boolean;
  downloading: boolean;
  progress: ModelDownloadProgress | null;
  error: string;
  onConfirmDownload: () => void;
  onClose: () => void;
}

export function ModelDownloadModal({
  open,
  engine,
  isRu,
  downloading,
  progress,
  error,
  onConfirmDownload,
  onClose,
}: ModelDownloadModalProps) {
  if (!open || !engine || engine === "windows_ocr") return null;

  const isServer = engine === "onnx_server";

  const title = isServer
    ? isRu
      ? "Установить нейросеть PP-OCRv6 Medium HD (Макс. точность)?"
      : "Install PP-OCRv6 Medium HD Neural OCR?"
    : isRu
      ? "Установить нейросеть PP-OCRv6 Small (Быстрая)?"
      : "Install PP-OCRv6 Small Neural OCR?";

  const sizeLabel = isServer ? "~132 МБ" : "~30 МБ";

  const description = isServer
    ? isRu
      ? "Эта модель создана для самых сложных игровых шрифтов: тонкой обводки, полупрозрачных диалогов, пиксельных и стилизованных букв. Она весит больше обычной, но работает на вашей видеокарте и заметно реже ошибается в английском и азиатском тексте."
      : "Built for the hardest game fonts: thin outlines, translucent dialogue boxes, and stylized UI text. Larger download, runs on your GPU, and dramatically reduces recognition errors."
    : isRu
      ? "Компактная и быстрая нейросеть для распознавания игровых субтитров. Отлично читает буквы с тенями и свечением, работает с ускорением на видеокарте и почти не занимает места на диске."
      : "Compact and fast neural OCR for game subtitles. Reads shadowed and glowing fonts cleanly with GPU acceleration.";

  const bullets = isServer
    ? isRu
      ? [
          "Максимальная чёткость на сложных игровых шрифтах и мелком тексте",
          "Ускорение на любой видеокарте (NVIDIA, AMD, Intel через DirectML)",
          "Файлы скачиваются один раз и хранятся внутри LumaLens",
        ]
      : [
          "Highest accuracy on stylized game fonts and small HUD text",
          "GPU-accelerated via DirectML (NVIDIA / AMD / Intel)",
          "Downloaded once and stored automatically inside LumaLens",
        ]
    : isRu
      ? [
          "Лёгкая загрузка (~30 МБ) и быстрый отклик",
          "Намного лучше встроенного OCR справляется с обводкой и фоном",
          "Скачивается в один клик — ничего настраивать вручную не нужно",
        ]
      : [
          "Lightweight ~30 MB download with fast response",
          "Much better than built-in OCR on outlined text and noisy scenes",
          "One-click setup with zero manual configuration",
        ];

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[9990] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        onClick={() => !downloading && onClose()}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 12 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-2xl bg-[#0D1322] border border-cyan-400/40 shadow-[0_24px_64px_rgba(0,0,0,0.85)] p-6 space-y-4 text-slate-100"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <motion.div
                animate={
                  downloading
                    ? {
                        scale: [1, 1.08, 1],
                        boxShadow: [
                          "0 0 0px rgba(0,240,255,0.2)",
                          "0 0 22px rgba(0,240,255,0.55)",
                          "0 0 0px rgba(0,240,255,0.2)",
                        ],
                      }
                    : {}
                }
                transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
                className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400/25 to-violet-500/25 border border-cyan-400/40 flex items-center justify-center shrink-0"
              >
                {downloading ? (
                  <motion.div
                    animate={{ y: [0, 2, 0] }}
                    transition={{ repeat: Infinity, duration: 0.8 }}
                  >
                    <Download className="w-5 h-5 text-cyan-300" />
                  </motion.div>
                ) : isServer ? (
                  <Sparkles className="w-5 h-5 text-cyan-300" />
                ) : (
                  <Cpu className="w-5 h-5 text-cyan-300" />
                )}
              </motion.div>
              <div>
                <h3 className="text-sm font-bold text-white leading-snug">{title}</h3>
                <span className="inline-flex items-center gap-1 mt-1 text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 font-semibold">
                  <Download className="w-2.5 h-2.5" />
                  {isRu ? `Размер загрузки: ${sizeLabel}` : `Download size: ${sizeLabel}`}
                </span>
              </div>
            </div>
            {!downloading && (
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-white/10 opacity-65 hover:opacity-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">{description}</p>

          <ul className="space-y-1.5 bg-black/40 border border-white/10 rounded-xl p-3.5 text-[11px] text-slate-200">
            {bullets.map((b, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-cyan-400 font-bold">•</span>
                <span>{b}</span>
              </li>
            ))}
          </ul>

          {downloading && (
            <div className="space-y-2 p-3 rounded-xl bg-cyan-500/10 border border-cyan-400/25">
              <div className="flex items-center justify-between text-[11px] text-cyan-200">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300" />
                  {progress?.status || (isRu ? "Подготовка загрузки..." : "Preparing download...")}
                </span>
                <span className="font-mono font-semibold">{progress?.percent ?? 0}%</span>
              </div>
              <div className="w-full h-2 bg-black/50 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-gradient-to-r from-cyan-400 via-violet-400 to-cyan-300"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress?.percent ?? 5}%` }}
                  transition={{ ease: "easeOut", duration: 0.25 }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-400/30 text-[11px] text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={downloading}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 text-xs transition"
            >
              {isRu ? "Позже" : "Later"}
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={onConfirmDownload}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 hover:brightness-110 disabled:opacity-60 text-xs font-semibold text-white shadow-lg transition"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {downloading
                ? isRu
                  ? "Загрузка..."
                  : "Downloading..."
                : isRu
                  ? "Скачать и включить"
                  : "Download & Enable"}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
