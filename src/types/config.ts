export type UiLanguage = "ru" | "en" | "de";
export type UiTheme = "glass" | "cyber" | "fluent";
export type CaptureMethod = "dxgi" | "wgc" | "gdi";
export type OcrEngine = "windows_ocr" | "onnx_directml" | "onnx_server";
export type TranslatorEngine =
  | "google_free"
  | "google_cloud"
  | "gemini"
  | "openai"
  | "openrouter"
  | "groq"
  | "deepl"
  | "ollama";
export type TranslationMode = "auto" | "hotkey" | "hold";
export type OutputMode = "separate" | "in_place";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextVisualStyle {
  presetId: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  textColor: string;
  outlineColor: string;
  outlineWidth: number;
  shadowBlur: number;
  glowColor: string;
  glowIntensity: number;
  backdropOpacity: number;
  backdropBlur: number;
  borderRadius: number;
  textAlign: "left" | "center" | "right";
  animation: "fade" | "slide" | "typeglow" | "none";
}

export interface TranslationZone {
  id: string;
  name: string;
  enabled: boolean;
  fullScreen: boolean;
  preserveLayout: boolean;
  adaptiveFontSize: boolean;
  captureRect: Rect;
  outputMode: OutputMode;
  outputRect: Rect;
  visual: TextVisualStyle;
}

export interface HotkeyConfig {
  toggleOverlay: string;
  translateOnce: string;
  holdToPeek: string;
  openZoneEditor: string;
}

export interface ApiKeysConfig {
  googleCloudKey: string;
  geminiKey: string;
  geminiModel: string;
  openaiKey: string;
  openaiModel: string;
  openaiBaseUrl: string;
  openrouterKey: string;
  openrouterModel: string;
  groqKey: string;
  groqModel: string;
  deeplKey: string;
  ollamaUrl: string;
  ollamaModel: string;
}

export interface AppConfig {
  firstRunCompleted: boolean;
  uiLanguage: UiLanguage;
  uiTheme: UiTheme;
  sourceLang: string;
  targetLang: string;
  captureMethod: CaptureMethod;
  ocrEngine: OcrEngine;
  onnxUseGpu: boolean;
  onnxModelsDir: string;
  translatorEngine: TranslatorEngine;
  llmPrompt?: string;
  translationMode: TranslationMode;
  overlayVisible: boolean;
  autoTranslateActive: boolean;
  scanIntervalMs: number;
  autoHideSeconds: number;
  instantHide: boolean;
  showOverlayStatus?: boolean;
  overlayStatusPos?: { xNorm: number; yNorm: number };
  diffThreshold: number;
  upscaleFactor: number;
  contrastBoost: boolean;
  minimizeToTray: boolean;
  startMinimized: boolean;
  autoStart: boolean;
  hotkeys: HotkeyConfig;
  apiKeys: ApiKeysConfig;
  zones: TranslationZone[];
  fullScreenMode: boolean;
  fullScreenZone: TranslationZone;
}

export interface TranslatedBlock {
  text: string;
  xNorm: number;
  yNorm: number;
  wNorm: number;
  hNorm: number;
  lineHNorm?: number;
}

export interface ZoneTranslationPayload {
  zoneId: string;
  originalText: string;
  translatedText: string;
  blocks?: TranslatedBlock[];
  latencyMs: number;
}

export interface PipelineStatusPayload {
  ok: boolean;
  message: string;
  ocrText: string;
  translatedText: string;
  latencyMs: number;
  ocrMs?: number;
}

export interface ModelsStatus {
  installed: boolean;
  modelsDir: string;
  missingFiles: string[];
}

export interface ModelDownloadProgress {
  file: string;
  percent: number;
  status: string;
}
