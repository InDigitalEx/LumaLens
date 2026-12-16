use crate::config::{AppConfig, Rect, TranslationZone};
use crate::{capture, ocr, translator, AppState};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{atomic::Ordering, Arc};
use std::time::Duration;
use tokio::sync::Semaphore;
use tokio::task::JoinSet;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslatedBlock {
    pub text: String,
    pub x_norm: f32,
    pub y_norm: f32,
    pub w_norm: f32,
    pub h_norm: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ZoneTranslationPayload {
    pub zone_id: String,
    pub original_text: String,
    pub translated_text: String,
    pub blocks: Vec<TranslatedBlock>,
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
    if let Some(win) = app
        .get_webview_window("overlay")
        .or_else(|| app.get_webview_window("main"))
    {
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

async fn translate_and_emit_zone(
    app: &AppHandle,
    zone: &TranslationZone,
    cfg: &AppConfig,
    ocr_blocks: Vec<ocr::OcrBlock>,
    ocr_text: String,
    started: std::time::Instant,
) {
    if zone.preserve_layout && !ocr_blocks.is_empty() {
        let filtered: Vec<(usize, ocr::OcrBlock)> = ocr_blocks
            .into_iter()
            .filter(|b| !is_already_target_or_noise(&b.text, &cfg.target_lang))
            .enumerate()
            .collect();

        let sem = Arc::new(Semaphore::new(6));
        let cfg_arc = Arc::new(cfg.clone());
        let mut set = JoinSet::new();

        for (idx, blk) in filtered {
            let sem_c = sem.clone();
            let cfg_c = cfg_arc.clone();
            set.spawn(async move {
                let _permit = sem_c.acquire_owned().await.ok();
                let res = translator::translate_text(&blk.text, &cfg_c).await;
                (idx, blk, res)
            });
        }

        let mut results: Vec<(usize, TranslatedBlock)> = Vec::new();
        let mut last_err: Option<String> = None;
        while let Some(joined) = set.join_next().await {
            if let Ok((idx, blk, res)) = joined {
                match res {
                    Ok(tr) if !tr.trim().is_empty() => {
                        if cfg.source_lang != cfg.target_lang
                            && blk.text.split_whitespace().count() >= 2
                            && tr.trim().eq_ignore_ascii_case(blk.text.trim())
                        {
                            continue;
                        }
                        results.push((
                            idx,
                            TranslatedBlock {
                                text: tr,
                                x_norm: blk.x_norm,
                                y_norm: blk.y_norm,
                                w_norm: blk.w_norm,
                                h_norm: blk.h_norm,
                            },
                        ));
                    }
                    Ok(_) => {}
                    Err(err) => {
                        last_err = Some(err.to_string());
                    }
                }
            }
        }

        results.sort_by_key(|(idx, _)| *idx);
        if results.is_empty() {
            if let Some(err) = last_err {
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
                return;
            }
        }

        let out_blocks: Vec<TranslatedBlock> = results.into_iter().map(|(_, b)| b).collect();
        let translated = out_blocks
            .iter()
            .map(|b| b.text.as_str())
            .collect::<Vec<_>>()
            .join(" ");
        let latency = started.elapsed().as_millis();
        let _ = app.emit(
            "translation-update",
            ZoneTranslationPayload {
                zone_id: zone.id.clone(),
                original_text: ocr_text.clone(),
                translated_text: translated.clone(),
                blocks: out_blocks,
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
        return;
    }

    match translator::translate_text(&ocr_text, cfg).await {
        Ok(translated) => {
            let translated = if cfg.source_lang != cfg.target_lang
                && ocr_text.split_whitespace().count() >= 2
                && translated.trim().eq_ignore_ascii_case(ocr_text.trim())
            {
                String::new()
            } else {
                translated
            };
            let latency = started.elapsed().as_millis();
            let _ = app.emit(
                "translation-update",
                ZoneTranslationPayload {
                    zone_id: zone.id.clone(),
                    original_text: ocr_text.clone(),
                    translated_text: translated.clone(),
                    blocks: Vec::new(),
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

pub fn start_background_worker(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut prev_frames: HashMap<String, Vec<u8>> = HashMap::new();
        let mut prev_texts: HashMap<String, String> = HashMap::new();
        let mut last_gen: u64 = 0;

        loop {
            let (cfg, cur_gen) = {
                let state = app.state::<AppState>();
                let cloned = state.config.read().clone();
                let g = state.config_gen.load(Ordering::Relaxed);
                (cloned, g)
            };
            if cur_gen != last_gen {
                prev_frames.clear();
                prev_texts.clear();
                last_gen = cur_gen;
            }

            let interval = cfg.scan_interval_ms.max(80);
            tokio::time::sleep(Duration::from_millis(interval)).await;

            if cfg.translation_mode != "auto" || !cfg.auto_translate_active || !cfg.overlay_visible {
                continue;
            }

            let active_zones: Vec<&TranslationZone> = if cfg.full_screen_mode { vec![&cfg.full_screen_zone] } else { cfg.zones.iter().filter(|z| z.enabled && !z.full_screen).collect() };
            for zone in active_zones {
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
                let ocr_blocks = match ocr::recognize_blocks(
                    &pre,
                    &cfg.ocr_engine,
                    &cfg.source_lang,
                    &cfg.target_lang,
                    cfg.onnx_use_gpu,
                    &cfg.onnx_models_dir,
                )
                .await
                {
                    Ok(b) => b,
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

                let ocr_text = ocr_blocks
                    .iter()
                    .map(|b| b.text.as_str())
                    .collect::<Vec<_>>()
                    .join(" ");

                if ocr_text.trim().is_empty() {
                    if prev_texts.get(&zone.id).map(|s| !s.is_empty()).unwrap_or(false) {
                        prev_texts.insert(zone.id.clone(), String::new());
                        let _ = app.emit(
                            "translation-update",
                            ZoneTranslationPayload {
                                zone_id: zone.id.clone(),
                                original_text: String::new(),
                                translated_text: String::new(),
                                blocks: Vec::new(),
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

                translate_and_emit_zone(&app, zone, &cfg, ocr_blocks, ocr_text, started).await;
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

    let active_zones: Vec<&TranslationZone> = if cfg.full_screen_mode { vec![&cfg.full_screen_zone] } else { cfg.zones.iter().filter(|z| z.enabled && !z.full_screen).collect() };
    for zone in active_zones {
        let phys_rect = get_physical_capture_rect(app, &zone.capture_rect, zone.full_screen);
        let Ok(raw_img) = capture::capture_region(&phys_rect, &cfg.capture_method) else {
            continue;
        };
        let started = std::time::Instant::now();
        let pre = capture::preprocess_for_ocr(raw_img, cfg.upscale_factor, cfg.contrast_boost);
        if let Ok(ocr_blocks) = ocr::recognize_blocks(
            &pre,
            &cfg.ocr_engine,
            &cfg.source_lang,
            &cfg.target_lang,
            cfg.onnx_use_gpu,
            &cfg.onnx_models_dir,
        )
        .await
        {
            let ocr_text = ocr_blocks
                .iter()
                .map(|b| b.text.as_str())
                .collect::<Vec<_>>()
                .join(" ");
            if !ocr_text.trim().is_empty() && !is_already_target_or_noise(&ocr_text, &cfg.target_lang) {
                translate_and_emit_zone(app, zone, &cfg, ocr_blocks, ocr_text, started).await;
            }
        }
    }
}
