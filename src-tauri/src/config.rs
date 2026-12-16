use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextVisualStyle {
    pub preset_id: String,
    pub font_family: String,
    pub font_size: u32,
    pub font_weight: u32,
    pub text_color: String,
    pub outline_color: String,
    pub outline_width: f32,
    pub shadow_blur: u32,
    pub glow_color: String,
    pub glow_intensity: f32,
    pub backdrop_opacity: f32,
    pub backdrop_blur: u32,
    pub border_radius: u32,
    pub text_align: String, // "left" | "center" | "right"
    pub animation: String,  // "fade" | "slide" | "typeglow" | "none"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslationZone {
    pub id: String,
    pub name: String,
    pub enabled: bool,
    #[serde(default)]
    pub full_screen: bool,
    #[serde(default = "default_true")]
    pub preserve_layout: bool,
    #[serde(default = "default_true")]
    pub adaptive_font_size: bool,
    pub capture_rect: Rect,
    pub output_mode: String, // "separate" | "in_place"
    pub output_rect: Rect,
    pub visual: TextVisualStyle,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyConfig {
    pub toggle_overlay: String,
    pub translate_once: String,
    pub hold_to_peek: String,
    pub open_zone_editor: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiKeysConfig {
    pub google_cloud_key: String,
    pub gemini_key: String,
    pub gemini_model: String,
    pub openai_key: String,
    pub openai_model: String,
    pub openai_base_url: String,
    pub deepl_key: String,
    pub ollama_url: String,
    pub ollama_model: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    #[serde(default)]
    pub first_run_completed: bool,
    pub ui_language: String,        // "ru" | "en" | "uk" | "de" | "ja" | "zh"
    pub ui_theme: String,           // "glass" | "cyber" | "fluent"
    pub source_lang: String,        // "auto" | "en" | "ja" | "zh" | "ko" | ...
    pub target_lang: String,        // "ru" | "en" | ...
    pub capture_method: String,     // "dxgi" | "wgc" | "gdi"
    pub ocr_engine: String,         // "windows_ocr" | "onnx_directml"
    pub onnx_use_gpu: bool,         // true = DirectML GPU, false = CPU
    pub onnx_models_dir: String,    // folder containing det.onnx, rec.onnx, ppocr_keys.txt
    pub translator_engine: String,  // "google_free" | "google_cloud" | "gemini" | "openai" | "deepl" | "ollama"
    pub translation_mode: String,   // "auto" | "hotkey" | "hold"
    pub overlay_visible: bool,
    pub auto_translate_active: bool,
    pub scan_interval_ms: u64,
    #[serde(default = "default_auto_hide")]
    pub auto_hide_seconds: u64,
    pub diff_threshold: f32,
    pub upscale_factor: f32,
    pub contrast_boost: bool,
    pub minimize_to_tray: bool,
    pub start_minimized: bool,
    pub auto_start: bool,
    pub hotkeys: HotkeyConfig,
    pub api_keys: ApiKeysConfig,
    pub zones: Vec<TranslationZone>,
    #[serde(default)]
    pub full_screen_mode: bool,
    #[serde(default = "default_full_screen_zone")]
    pub full_screen_zone: TranslationZone,
}

fn default_auto_hide() -> u64 {
    0
}

fn default_true() -> bool {
    true
}

fn default_full_screen_zone() -> TranslationZone {
    TranslationZone {
        id: "fullscreen".into(),
        name: "Full Screen".into(),
        enabled: true,
        full_screen: true,
        preserve_layout: true,
        adaptive_font_size: true,
        capture_rect: Rect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
        },
        output_mode: "separate".into(),
        output_rect: Rect {
            x: 280,
            y: 780,
            width: 1360,
            height: 150,
        },
        visual: TextVisualStyle {
            preset_id: "cinema-clean".into(),
            font_family: "'Plus Jakarta Sans', 'Segoe UI', sans-serif".into(),
            font_size: 24,
            font_weight: 600,
            text_color: "#FFFFFF".into(),
            outline_color: "#000000".into(),
            outline_width: 1.8,
            shadow_blur: 12,
            glow_color: "#00F0FF".into(),
            glow_intensity: 0.0,
            backdrop_opacity: 0.0,
            backdrop_blur: 0,
            border_radius: 12,
            text_align: "center".into(),
            animation: "fade".into(),
        },
    }
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            first_run_completed: false,
            ui_language: "ru".into(),
            ui_theme: "glass".into(),
            source_lang: "en".into(),
            target_lang: "ru".into(),
            capture_method: "dxgi".into(),
            ocr_engine: "windows_ocr".into(),
            onnx_use_gpu: true,
            onnx_models_dir: default_models_dir(),
            translator_engine: "google_free".into(),
            translation_mode: "auto".into(),
            overlay_visible: true,
            auto_translate_active: true,
            scan_interval_ms: 250,
            auto_hide_seconds: 0,
            diff_threshold: 0.025,
            upscale_factor: 1.8,
            contrast_boost: true,
            minimize_to_tray: true,
            start_minimized: false,
            auto_start: false,
            hotkeys: HotkeyConfig {
                toggle_overlay: "Alt+Shift+O".into(),
                translate_once: "Alt+Shift+T".into(),
                hold_to_peek: "Alt+Shift+H".into(),
                open_zone_editor: "Alt+Shift+Z".into(),
            },
            api_keys: ApiKeysConfig {
                google_cloud_key: String::new(),
                gemini_key: String::new(),
                gemini_model: "gemini-2.5-flash".into(),
                openai_key: String::new(),
                openai_model: "gpt-4o-mini".into(),
                openai_base_url: "https://api.openai.com/v1".into(),
                deepl_key: String::new(),
                ollama_url: "http://localhost:11434".into(),
                ollama_model: "qwen2.5:7b".into(),
            },
            zones: vec![
                TranslationZone {
                    id: "zone-subtitles".into(),
                    name: "Subtitles".into(),
                    enabled: true,
                    full_screen: false,
                    preserve_layout: true,
        adaptive_font_size: true,
                    capture_rect: Rect {
                        x: 360,
                        y: 820,
                        width: 1200,
                        height: 150,
                    },
                    output_mode: "separate".into(),
                    output_rect: Rect {
                        x: 360,
                        y: 670,
                        width: 1200,
                        height: 130,
                    },
                    visual: TextVisualStyle {
                        preset_id: "cinema-clean".into(),
                        font_family: "Inter".into(),
                        font_size: 24,
                        font_weight: 600,
                        text_color: "#FFFFFF".into(),
                        outline_color: "#000000".into(),
                        outline_width: 1.5,
                        shadow_blur: 10,
                        glow_color: "#00F0FF".into(),
                        glow_intensity: 0.0,
                        backdrop_opacity: 0.0,
                        backdrop_blur: 0,
                        border_radius: 12,
                        text_align: "center".into(),
                        animation: "fade".into(),
                    },
                },
                TranslationZone {
                    id: "zone-stats".into(),
                    name: "HUD / Stats".into(),
                    enabled: false,
                    full_screen: false,
                    preserve_layout: true,
        adaptive_font_size: true,
                    capture_rect: Rect {
                        x: 40,
                        y: 40,
                        width: 420,
                        height: 200,
                    },
                    output_mode: "in_place".into(),
                    output_rect: Rect {
                        x: 40,
                        y: 40,
                        width: 420,
                        height: 200,
                    },
                    visual: TextVisualStyle {
                        preset_id: "cyber-neon".into(),
                        font_family: "JetBrains Mono".into(),
                        font_size: 16,
                        font_weight: 600,
                        text_color: "#00F0FF".into(),
                        outline_color: "#05070B".into(),
                        outline_width: 1.2,
                        shadow_blur: 8,
                        glow_color: "#00F0FF".into(),
                        glow_intensity: 0.55,
                        backdrop_opacity: 0.25,
                        backdrop_blur: 6,
                        border_radius: 8,
                        text_align: "left".into(),
                        animation: "slide".into(),
                    },
                },
            ],
            full_screen_mode: false,
            full_screen_zone: default_full_screen_zone(),
        }
    }
}

pub fn default_models_dir() -> String {
    if let Some(proj) = ProjectDirs::from("com", "LumaLens", "LumaLens") {
        let dir = proj.data_local_dir().join("models");
        let _ = fs::create_dir_all(&dir);
        return dir.to_string_lossy().to_string();
    }
    "models".into()
}

pub fn config_path() -> PathBuf {
    if let Some(proj) = ProjectDirs::from("com", "LumaLens", "LumaLens") {
        let dir = proj.config_dir();
        let _ = fs::create_dir_all(dir);
        return dir.join("lumalens_config.json");
    }
    PathBuf::from("lumalens_config.json")
}

pub fn load_config() -> AppConfig {
    let path = config_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(mut cfg) = serde_json::from_str::<AppConfig>(&raw) {
            cfg.zones.retain(|z| z.id != "zone-fullscreen");
            return cfg;
        }
    }
    let default_cfg = AppConfig::default();
    let _ = save_config(&default_cfg);
    default_cfg
}

pub fn save_config(cfg: &AppConfig) -> anyhow::Result<()> {
    let path = config_path();
    let json = serde_json::to_string_pretty(cfg)?;
    fs::write(path, json)?;
    Ok(())
}
