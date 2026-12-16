use crate::config::Rect;
use crate::{capture, ocr, translator, AppState};
use serde::Serialize;
use std::collections::HashMap;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ZoneTranslationPayload {
    pub zone_id: String,
    pub original_text: String,
    pub translated_text: String,
    pub latency_ms: u128,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineStatusPayload {
    pub ok: bool,
    pub message: String,
    pub ocr_text: String,
    pub translated_text: String,
    pub latency_ms: u128,
}

fn is_already_target_or_noise(text: &str, target_lang: &str) -> bool {
    let mut alpha_count = 0usize;
    let mut cyrillic_count = 0usize;
    for ch in text.chars() {
        if ch.is_alphabetic() {
            alpha_count += 1;
            if ('\u{0400}'..='\u{04FF}').contains(&ch) {
                cyrillic_count += 1;
            }
        }
    }
    if alpha_count == 0 {
        return true;
    }
    if (target_lang == "ru" || target_lang == "uk") && cyrillic_count * 2 >= alpha_count {
        return true;
    }
    false
}

fn get_physical_capture_rect(app: &AppHandle, zone_rect: &Rect, full_screen: bool) -> Rect {
    if let Some(win) = app.get_webview_window("overlay").or_else(|| app.get_webview_window("main")) {
        let scale = win.scale_factor().unwrap_or(1.0);
        if full_screen {
            if let Ok(Some(mon)) = win.current_monitor() {
                let pos = mon.position();
                let size = mon.size();
                return Rect {
                    x: pos.x,
                    y: pos.y,
                    width: size.width,
                    height: size.height,
                };
            }
        }
        return Rect {
            x: (zone_rect.x as f64 * scale).round() as i32,
            y: (zone_rect.y as f64 * scale).round() as i32,
            width: ((zone_rect.width as f64) * scale).round().max(1.0) as u32,
            height: ((zone_rect.height as f64) * scale).round().max(1.0) as u32,
        };
    }
    zone_rect.clone()
}

pub fn start_background_worker(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut prev_frames: HashMap<String, Vec<u8>> = HashMap::new();
        let mut prev_texts: HashMap<String, String> = HashMap::new();

        loop {
            let cfg = {
                let state = app.state::<AppState>();
                let cloned = state.config.read().clone();
                cloned
            };

            let interval = cfg.scan_interval_ms.max(80);
            tokio::time::sleep(Duration::from_millis(interval)).await;

            if cfg.translation_mode != "auto" || !cfg.auto_translate_active || !cfg.overlay_visible {
                continue;
            }

            for zone in cfg.zones.iter().filter(|z| z.enabled) {
                let phys_rect = get_physical_capture_rect(&app, &zone.capture_rect, zone.full_screen);
                let raw_img = match capture::capture_region(&phys_rect, &cfg.capture_method) {
                    Ok(img) => img,
                    Err(err) => {
                        let _ = app.emit(
                            "pipeline-status",
                            PipelineStatusPayload {
                                ok: false,
                                message: format!("Capture error: {err}"),
                                ocr_text: String::new(),
                                translated_text: String::new(),
                                latency_ms: 0,
                            },
                        );
                        continue;
                    }
                };

                let raw_bytes = raw_img.as_raw().clone();
                if let Some(prev) = prev_frames.get(&zone.id) {
                    let diff = capture::compute_frame_diff(prev, &raw_bytes);
                    if diff < cfg.diff_threshold {
                        continue;
                    }
                }
                prev_frames.insert(zone.id.clone(), raw_bytes);

                let started = std::time::Instant::now();
                let pre = capture::preprocess_for_ocr(raw_img, cfg.upscale_factor, cfg.contrast_boost);
                let ocr_text = match ocr::recognize_text(
                    &pre,
                    &cfg.ocr_engine,
                    &cfg.source_lang,
                    cfg.onnx_use_gpu,
                    &cfg.onnx_models_dir,
                )
                .await
                {
                    Ok(t) => t,
                    Err(err) => {
                        let _ = app.emit(
                            "pipeline-status",
                            PipelineStatusPayload {
                                ok: false,
                                message: format!("OCR error: {err}"),
                                ocr_text: String::new(),
                                translated_text: String::new(),
                                latency_ms: started.elapsed().as_millis(),
                            },
                        );
                        continue;
                    }
                };

                if ocr_text.is_empty() {
                    if prev_texts.get(&zone.id).map(|s| !s.is_empty()).unwrap_or(false) {
                        prev_texts.insert(zone.id.clone(), String::new());
                        let _ = app.emit(
                            "translation-update",
                            ZoneTranslationPayload {
                                zone_id: zone.id.clone(),
                                original_text: String::new(),
                                translated_text: String::new(),
                                latency_ms: started.elapsed().as_millis(),
                            },
                        );
                    }
                    continue;
                }

                if is_already_target_or_noise(&ocr_text, &cfg.target_lang) {
                    continue;
                }

                if prev_texts.get(&zone.id) == Some(&ocr_text) {
                    continue;
                }
                prev_texts.insert(zone.id.clone(), ocr_text.clone());

                match translator::translate_text(&ocr_text, &cfg).await {
                    Ok(translated) => {
                        let latency = started.elapsed().as_millis();
                        let _ = app.emit(
                            "translation-update",
                            ZoneTranslationPayload {
                                zone_id: zone.id.clone(),
                                original_text: ocr_text.clone(),
                                translated_text: translated.clone(),
                                latency_ms: latency,
                            },
                        );
                        let _ = app.emit(
                            "pipeline-status",
                            PipelineStatusPayload {
                                ok: true,
                                message: "OK".into(),
                                ocr_text,
                                translated_text: translated,
                                latency_ms: latency,
                            },
                        );
                    }
                    Err(err) => {
                        let _ = app.emit(
                            "pipeline-status",
                            PipelineStatusPayload {
                                ok: false,
                                message: format!("Translate error: {err}"),
                                ocr_text,
                                translated_text: String::new(),
                                latency_ms: started.elapsed().as_millis(),
                            },
                        );
                    }
                }
            }
        }
    });
}

pub async fn translate_all_zones_once(app: &AppHandle) {
    let cfg = {
        let state = app.state::<AppState>();
        let cloned = state.config.read().clone();
        cloned
    };

    for zone in cfg.zones.iter().filter(|z| z.enabled) {
        let phys_rect = get_physical_capture_rect(app, &zone.capture_rect, zone.full_screen);
        let Ok(raw_img) = capture::capture_region(&phys_rect, &cfg.capture_method) else {
            continue;
        };
        let started = std::time::Instant::now();
        let pre = capture::preprocess_for_ocr(raw_img, cfg.upscale_factor, cfg.contrast_boost);
        if let Ok(ocr_text) = ocr::recognize_text(
            &pre,
            &cfg.ocr_engine,
            &cfg.source_lang,
            cfg.onnx_use_gpu,
            &cfg.onnx_models_dir,
        )
        .await
        {
            if !ocr_text.is_empty() {
                if let Ok(translated) = translator::translate_text(&ocr_text, &cfg).await {
                    let latency = started.elapsed().as_millis();
                    let _ = app.emit(
                        "translation-update",
                        ZoneTranslationPayload {
                            zone_id: zone.id.clone(),
                            original_text: ocr_text.clone(),
                            translated_text: translated.clone(),
                            latency_ms: latency,
                        },
                    );
                    let _ = app.emit(
                        "pipeline-status",
                        PipelineStatusPayload {
                            ok: true,
                            message: "OK".into(),
                            ocr_text,
                            translated_text: translated,
                            latency_ms: latency,
                        },
                    );
                }
            }
        }
    }
}
