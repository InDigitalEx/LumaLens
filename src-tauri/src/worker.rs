use crate::config::{AppConfig, Rect, TranslationZone};
use crate::{capture, ocr, translator, AppState};
use parking_lot::Mutex;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{atomic::Ordering, Arc};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::Semaphore;
use tokio::task::JoinSet;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslatedBlock {
    pub text: String,
    pub x_norm: f32,
    pub y_norm: f32,
    pub w_norm: f32,
    pub h_norm: f32,
    pub line_h_norm: f32,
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
    pub ocr_ms: u128,
}

#[derive(Default)]
struct ZoneFlightState {
    seq: u64,
    text_present: bool,
}

type FlightMap = Arc<Mutex<HashMap<String, ZoneFlightState>>>;

fn is_cjk_char(ch: char) -> bool {
    matches!(
        ch,
        '\u{3040}'..='\u{30FF}' // Hiragana & Katakana
            | '\u{3400}'..='\u{4DBF}' // CJK Ext A
            | '\u{4E00}'..='\u{9FFF}' // CJK Unified Ideographs
            | '\u{AC00}'..='\u{D7AF}' // Hangul
    )
}

fn is_technical_or_url(trimmed: &str) -> bool {
    let lower = trimmed.to_lowercase();
    let single_token = !trimmed.contains(char::is_whitespace);

    // URLs, protocols, browser address bar patterns
    if lower.starts_with("http://")
        || lower.starts_with("https://")
        || lower.starts_with("www.")
        || lower.starts_with("chrome://")
        || lower.starts_with("edge://")
        || lower.starts_with("about:")
        || lower.starts_with("file://")
        || lower.starts_with("localhost")
    {
        return true;
    }

    // Single-token domain names, emails, paths, versions, timestamps, resolutions, hashes
    if single_token {
        // Windows / Unix file paths
        if (trimmed.len() >= 3
            && trimmed.as_bytes()[0].is_ascii_alphabetic()
            && trimmed.as_bytes()[1] == b':'
            && (trimmed.as_bytes()[2] == b'\\' || trimmed.as_bytes()[2] == b'/'))
            || (trimmed.starts_with('/') && trimmed.len() >= 3 && trimmed[1..].contains('/'))
        {
            return true;
        }
        // Email address
        if let Some(at_pos) = trimmed.find('@') {
            if at_pos > 0 && trimmed[at_pos + 1..].contains('.') {
                return true;
            }
        }
        // Domain / URL without scheme (e.g. github.com/user/repo, docs.rs, example.ru:8080)
        if let Some(dot_pos) = lower.find('.') {
            let after_dot = &lower[dot_pos + 1..];
            let has_path = trimmed.contains('/') || trimmed.contains('?') || trimmed.contains('=');
            let known_tld = [
                "com", "org", "net", "io", "dev", "ai", "ru", "de", "uk", "app", "gg", "tv", "me",
                "co", "gov", "edu", "info", "xyz", "rs", "js", "ts", "tsx", "jsx", "json", "toml",
                "yaml", "yml", "exe", "dll", "zip", "pdf", "png", "jpg", "mp4", "bat", "ps1", "md",
                "html", "css", "py", "sql",
            ]
            .iter()
            .any(|tld| {
                after_dot == *tld
                    || after_dot.starts_with(&format!("{tld}/"))
                    || after_dot.starts_with(&format!("{tld}:"))
                    || after_dot.starts_with(&format!("{tld}?"))
            });
            if dot_pos > 0 && (known_tld || has_path) {
                return true;
            }
        }
        // Version strings (v1.2.0, 2.1.4.0)
        let ver_body = lower.strip_prefix('v').unwrap_or(&lower);
        if ver_body.contains('.')
            && ver_body
                .chars()
                .all(|c| c.is_ascii_digit() || c == '.' || c == '-' || c == '_')
        {
            return true;
        }
        // Timestamps (12:34, 03:08:20) & resolutions (1920x1080)
        if (trimmed.contains(':')
            && trimmed
                .chars()
                .all(|c| c.is_ascii_digit() || c == ':' || c == '.'))
            || (lower.contains('x')
                && lower
                    .split('x')
                    .filter(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()))
                    .count()
                    == 2
                && lower.chars().all(|c| c.is_ascii_digit() || c == 'x'))
        {
            return true;
        }
        // Long hex/hash/ID strings
        if trimmed.len() >= 10 && trimmed.chars().all(|c| c.is_ascii_hexdigit() || c == '-' || c == '_') {
            return true;
        }
    }

    false
}

fn clean_translated_output(src: &str, tr: &str) -> String {
    let mut s = tr.trim();
    // Strip markdown code fences if leaked
    if let Some(after) = s.strip_prefix("```") {
        let after_lang = after.find('\n').map(|idx| &after[idx + 1..]).unwrap_or(after);
        s = after_lang.strip_suffix("```").unwrap_or(after_lang).trim();
    }
    // Strip common LLM prefixes if leaked
    for prefix in ["Translation:", "Translated:", "Перевод:", "Output:"] {
        if let Some(rest) = s.strip_prefix(prefix) {
            s = rest.trim();
        }
    }
    // Strip accidental surrounding quotes when source wasn't wrapped in quotes
    let src_t = src.trim();
    let src_quoted = (src_t.starts_with('"') && src_t.ends_with('"'))
        || (src_t.starts_with('«') && src_t.ends_with('»'));
    if !src_quoted && s.chars().count() >= 2 {
        if let Some(inner) = s.strip_prefix('"').and_then(|v| v.strip_suffix('"')) {
            s = inner.trim();
        } else if let Some(inner) = s.strip_prefix('«').and_then(|v| v.strip_suffix('»')) {
            s = inner.trim();
        }
    }
    // Collapse accidental repeated spaces
    let normalized = s.split_whitespace().collect::<Vec<_>>().join(" ");
    if !normalized.chars().any(|c| c.is_alphanumeric()) {
        return String::new();
    }
    normalized
}

fn is_redundant_echo(src: &str, tr: &str, source_lang: &str, target_lang: &str) -> bool {
    if source_lang == target_lang {
        return false;
    }
    let norm = |s: &str| -> String {
        s.chars()
            .filter(|c| c.is_alphanumeric())
            .flat_map(|c| c.to_lowercase())
            .collect()
    };
    let n_src = norm(src);
    let n_tr = norm(tr);
    if n_tr.is_empty() {
        return true;
    }
    n_src == n_tr
}

/// Returns true when OCR text changed so drastically (e.g., window/scene switch)
/// that the old translated overlay should be cleared immediately without waiting
/// for the next translation, while avoiding flicker on minor OCR jitter or
/// dialogue lines that are still being typed out.
fn should_preclear_on_ocr_change(prev: &str, curr: &str) -> bool {
    let p_trim = prev.trim();
    let c_trim = curr.trim();
    if p_trim.is_empty() || c_trim.is_empty() {
        return false;
    }
    let p_low = p_trim.to_lowercase();
    let c_low = c_trim.to_lowercase();
    if p_low == c_low || c_low.contains(&p_low) || p_low.contains(&c_low) {
        return false;
    }

    let tokenize = |s: &str| -> Vec<String> {
        s.split_whitespace()
            .map(|w| {
                w.chars()
                    .filter(|c| c.is_alphanumeric())
                    .flat_map(|c| c.to_lowercase())
                    .collect::<String>()
            })
            .filter(|w| !w.is_empty())
            .collect()
    };

    let p_tokens = tokenize(p_trim);
    let c_tokens = tokenize(c_trim);
    if p_tokens.is_empty() || c_tokens.is_empty() {
        return false;
    }

    let mut shared = 0usize;
    for pt in &p_tokens {
        if c_tokens.iter().any(|ct| ct == pt) {
            shared += 1;
        }
    }
    if shared == 0 {
        return true;
    }
    let denom = p_tokens.len().min(c_tokens.len()).max(1);
    denom >= 3 && (shared as f32 / denom as f32) < 0.25
}

fn is_already_target_or_noise(text: &str, target_lang: &str) -> bool {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return true;
    }
    if is_technical_or_url(trimmed) {
        return true;
    }

    let mut alpha_count = 0usize;
    let mut cjk_count = 0usize;
    let mut cyrillic_count = 0usize;
    let mut non_space_count = 0usize;
    for ch in trimmed.chars() {
        if !ch.is_whitespace() {
            non_space_count += 1;
        }
        if ch.is_alphabetic() {
            alpha_count += 1;
            if is_cjk_char(ch) {
                cjk_count += 1;
            }
            if ('\u{0400}'..='\u{04FF}').contains(&ch) {
                cyrillic_count += 1;
            }
        }
    }
    if alpha_count == 0 {
        return true;
    }
    // Single isolated non-CJK letter (e.g. "O" on a slider knob, "V" arrow, "x" close icon)
    if alpha_count == 1 && cjk_count == 0 && non_space_count <= 3 {
        return true;
    }
    // Common 2-glyph geometric UI artifacts (double circles, arrows, vertical bars)
    if matches!(
        trimmed,
        "OO" | "oo" | "Oo" | "oO" | "0O" | "O0" | "0o" | "o0" | "II" | "ll" | "Il" | "lI" | "vv" | "VV"
    ) {
        return true;
    }
    if (target_lang == "ru" || target_lang == "uk") && cyrillic_count * 2 >= alpha_count {
        return true;
    }
    false
}

/// Merge wrapped consecutive lines belonging to the same paragraph before translating.
fn merge_wrapped_lines(mut blocks: Vec<ocr::OcrBlock>) -> Vec<ocr::OcrBlock> {
    if blocks.len() <= 1 {
        return blocks;
    }
    blocks.sort_by(|a, b| {
        a.y_norm
            .partial_cmp(&b.y_norm)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| {
                a.x_norm
                    .partial_cmp(&b.x_norm)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    });

    let mut merged: Vec<ocr::OcrBlock> = Vec::with_capacity(blocks.len());
    for blk in blocks {
        if let Some(prev) = merged.last_mut() {
            let prev_bottom = prev.y_norm + prev.h_norm;
            let gap_y = blk.y_norm - prev_bottom;
            let avg_h = (prev.line_h_norm + blk.line_h_norm) * 0.5;
            let height_ratio = prev.line_h_norm.max(blk.line_h_norm) / prev.line_h_norm.min(blk.line_h_norm).max(0.001);
            let prev_right = prev.x_norm + prev.w_norm;
            let blk_right = blk.x_norm + blk.w_norm;
            let overlap_x = (prev_right.min(blk_right) - prev.x_norm.max(blk.x_norm)).max(0.0);
            let min_w = prev.w_norm.min(blk.w_norm).max(0.01);

            let same_left = (prev.x_norm - blk.x_norm).abs() < 0.04;
            let same_center =
                ((prev.x_norm + prev.w_norm * 0.5) - (blk.x_norm + blk.w_norm * 0.5)).abs() < 0.05;
            let ends_sentence = prev.text.trim_end().ends_with(['.', '!', '?', ':']);

            if gap_y >= -avg_h * 0.25
                && gap_y <= avg_h * 0.85
                && height_ratio <= 1.45
                && overlap_x >= min_w * 0.4
                && (same_left || same_center)
                && !ends_sentence
            {
                let x0 = prev.x_norm.min(blk.x_norm);
                let y0 = prev.y_norm.min(blk.y_norm);
                let x1 = prev_right.max(blk_right);
                let y1 = prev_bottom.max(blk.y_norm + blk.h_norm);
                if prev.text.ends_with('-') && prev.text.len() > 1 {
                    prev.text.pop();
                    prev.text.push_str(blk.text.trim_start());
                } else {
                    prev.text.push(' ');
                    prev.text.push_str(blk.text.trim());
                }
                prev.x_norm = x0;
                prev.y_norm = y0;
                prev.w_norm = (x1 - x0).clamp(0.01, 1.0);
                prev.h_norm = (y1 - y0).clamp(0.005, 1.0);
                prev.line_h_norm = (prev.line_h_norm + blk.line_h_norm) * 0.5;
                continue;
            }
        }
        merged.push(blk);
    }
    merged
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

fn is_onnx_engine(engine: &str) -> bool {
    engine == "onnx_directml" || engine == "onnx_server"
}

fn schedule_late_clear(app: AppHandle, flights: FlightMap, zone_id: String, my_seq: u64) {
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(2500)).await;
        let should_clear = {
            let map = flights.lock();
            match map.get(&zone_id) {
                Some(st) => st.seq == my_seq && !st.text_present,
                None => false,
            }
        };
        if should_clear {
            let _ = app.emit(
                "translation-update",
                ZoneTranslationPayload {
                    zone_id,
                    original_text: String::new(),
                    translated_text: String::new(),
                    blocks: Vec::new(),
                    latency_ms: 0,
                },
            );
        }
    });
}

async fn translate_and_emit_zone(
    app: &AppHandle,
    zone: &TranslationZone,
    cfg: &AppConfig,
    ocr_blocks: Vec<ocr::OcrBlock>,
    ocr_text: String,
    started: std::time::Instant,
    ocr_ms: u128,
    flights: Option<FlightMap>,
    my_seq: u64,
    my_gen: u64,
) {
    let is_stale = || -> bool {
        if app.state::<AppState>().config_gen.load(Ordering::Relaxed) != my_gen {
            return true;
        }
        if let Some(ref fm) = flights {
            let map = fm.lock();
            if let Some(st) = map.get(&zone.id) {
                if st.seq != my_seq {
                    return true;
                }
                if cfg.instant_hide && !st.text_present {
                    return true;
                }
            }
        }
        false
    };

    if is_stale() {
        return;
    }
    let _ = app.emit("overlay-status", "translating");

    if zone.preserve_layout && !ocr_blocks.is_empty() {
        let filtered: Vec<(usize, ocr::OcrBlock)> = ocr_blocks
            .into_iter()
            .filter(|b| !is_already_target_or_noise(&b.text, &cfg.target_lang))
            .enumerate()
            .collect();

        let is_llm = matches!(
            cfg.translator_engine.as_str(),
            "gemini" | "openai" | "openrouter" | "groq" | "ollama"
        );
        let mut results: Vec<(usize, TranslatedBlock)> = Vec::new();
        let mut last_err: Option<String> = None;
        let mut failed_count = 0usize;

        if is_llm {
            let texts: Vec<String> = filtered.iter().map(|(_, b)| b.text.clone()).collect();
            let batch_res = translator::translate_batch(&texts, cfg).await;
            for ((idx, blk), res) in filtered.into_iter().zip(batch_res.into_iter()) {
                match res {
                    Ok(raw_tr) => {
                        let tr = clean_translated_output(&blk.text, &raw_tr);
                        if tr.is_empty()
                            || is_redundant_echo(&blk.text, &tr, &cfg.source_lang, &cfg.target_lang)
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
                                line_h_norm: blk.line_h_norm,
                            },
                        ));
                    }
                    Err(err) => {
                        failed_count += 1;
                        last_err = Some(err.to_string());
                    }
                }
            }
        } else {
            let sem = Arc::new(Semaphore::new(8));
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

            while let Some(joined) = set.join_next().await {
                if let Ok((idx, blk, res)) = joined {
                    match res {
                        Ok(raw_tr) => {
                            let tr = clean_translated_output(&blk.text, &raw_tr);
                            if tr.is_empty()
                                || is_redundant_echo(
                                    &blk.text,
                                    &tr,
                                    &cfg.source_lang,
                                    &cfg.target_lang,
                                )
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
                                    line_h_norm: blk.line_h_norm,
                                },
                            ));
                        }
                        Err(err) => {
                            failed_count += 1;
                            last_err = Some(err.to_string());
                        }
                    }
                }
            }
        }

        if is_stale() {
            return;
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
                        ocr_ms,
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
        let overlay_status = if failed_count > 0 && translated.is_empty() {
            classify_overlay_error(last_err.as_deref().unwrap_or(""))
        } else if translated.is_empty() {
            "waiting"
        } else {
            "active"
        };
        let status_msg = if failed_count > 0 {
            format!(
                "Partial ({} failed): {}",
                failed_count,
                last_err.unwrap_or_default()
            )
        } else {
            "OK".into()
        };
        let _ = app.emit("overlay-status", overlay_status);
        let _ = app.emit(
            "pipeline-status",
            PipelineStatusPayload {
                ok: failed_count == 0,
                message: status_msg,
                ocr_text,
                translated_text: translated,
                latency_ms: latency,
                ocr_ms,
            },
        );

        if let Some(fm) = flights {
            if !cfg.instant_hide {
                let disappeared = {
                    let map = fm.lock();
                    map.get(&zone.id)
                        .map(|st| st.seq == my_seq && !st.text_present)
                        .unwrap_or(false)
                };
                if disappeared {
                    schedule_late_clear(app.clone(), fm, zone.id.clone(), my_seq);
                }
            }
        }
        return;
    }

    match translator::translate_text(&ocr_text, cfg).await {
        Ok(translated) => {
            if is_stale() {
                return;
            }
            let cleaned = clean_translated_output(&ocr_text, &translated);
            let translated = if cleaned.is_empty()
                || is_redundant_echo(&ocr_text, &cleaned, &cfg.source_lang, &cfg.target_lang)
            {
                String::new()
            } else {
                cleaned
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
                "overlay-status",
                if translated.is_empty() { "waiting" } else { "active" },
            );
            let _ = app.emit(
                "pipeline-status",
                PipelineStatusPayload {
                    ok: true,
                    message: "OK".into(),
                    ocr_text,
                    translated_text: translated,
                    latency_ms: latency,
                    ocr_ms,
                },
            );
            if let Some(fm) = flights {
                if !cfg.instant_hide {
                    let disappeared = {
                        let map = fm.lock();
                        map.get(&zone.id)
                            .map(|st| st.seq == my_seq && !st.text_present)
                            .unwrap_or(false)
                    };
                    if disappeared {
                        schedule_late_clear(app.clone(), fm, zone.id.clone(), my_seq);
                    }
                }
            }
        }
        Err(err) => {
            if is_stale() {
                return;
            }
            let err_str = err.to_string();
            let _ = app.emit("overlay-status", classify_overlay_error(&err_str));
            let _ = app.emit(
                "pipeline-status",
                PipelineStatusPayload {
                    ok: false,
                    message: format!("Translate error: {err}"),
                    ocr_text,
                    translated_text: String::new(),
                    latency_ms: started.elapsed().as_millis(),
                    ocr_ms,
                },
            );
        }
    }
}

fn classify_overlay_error(err: &str) -> &'static str {
    let lower = err.to_lowercase();
    if lower.contains("429")
        || lower.contains("rate limit")
        || lower.contains("quota")
        || lower.contains("token")
        || lower.contains("too many requests")
        || lower.contains("resource_exhausted")
        || lower.contains("limit exceeded")
        || lower.contains("exceeded your")
    {
        "rate_limit"
    } else if lower.contains("timed out")
        || lower.contains("timeout")
        || lower.contains("connect")
        || lower.contains("connection refused")
        || lower.contains("unreachable")
        || lower.contains("dns")
        || lower.contains("failed to send")
        || lower.contains("network")
    {
        "timeout"
    } else {
        "error"
    }
}

pub fn start_background_worker(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut prev_frames: HashMap<String, Vec<u8>> = HashMap::new();
        let mut prev_texts: HashMap<String, String> = HashMap::new();
        let mut clear_streaks: HashMap<String, u8> = HashMap::new();
        let mut last_gen: u64 = 0;
        let flights: FlightMap = Arc::new(Mutex::new(HashMap::new()));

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
                clear_streaks.clear();
                last_gen = cur_gen;
            }

            let any_pending_clear = cfg.instant_hide
                && clear_streaks.values().any(|&c| c > 0);
            let interval = if any_pending_clear {
                cfg.scan_interval_ms.clamp(40, 80)
            } else {
                cfg.scan_interval_ms.max(40)
            };
            tokio::time::sleep(Duration::from_millis(interval)).await;

            if cfg.translation_mode != "auto" || !cfg.auto_translate_active || !cfg.overlay_visible
            {
                continue;
            }

            let active_zones: Vec<&TranslationZone> = if cfg.full_screen_mode {
                vec![&cfg.full_screen_zone]
            } else {
                cfg.zones
                    .iter()
                    .filter(|z| z.enabled && !z.full_screen)
                    .collect()
            };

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
                                ocr_ms: 0,
                            },
                        );
                        continue;
                    }
                };

                let raw_bytes = raw_img.as_raw().clone();
                let threshold = if zone.full_screen {
                    (cfg.diff_threshold / 8.0).max(0.0015)
                } else {
                    cfg.diff_threshold
                };
                // Never skip diff when a zone is awaiting its confirmation empty frame —
                // otherwise a static screen after text disappears freezes clear_streaks at 1 forever.
                let pending_clear = clear_streaks.get(&zone.id).copied().unwrap_or(0) > 0;
                if !pending_clear {
                    if let Some(prev) = prev_frames.get(&zone.id) {
                        let diff = capture::compute_frame_diff(prev, &raw_bytes);
                        if diff < threshold {
                            continue;
                        }
                    }
                }
                prev_frames.insert(zone.id.clone(), raw_bytes);

                let started = std::time::Instant::now();
                let pre = if is_onnx_engine(&cfg.ocr_engine) {
                    raw_img
                } else {
                    capture::preprocess_for_ocr(raw_img, cfg.upscale_factor, cfg.contrast_boost)
                };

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
                                ocr_ms: started.elapsed().as_millis(),
                            },
                        );
                        continue;
                    }
                };
                let ocr_ms = started.elapsed().as_millis();
                let ocr_blocks = merge_wrapped_lines(ocr_blocks);

                let ocr_text = ocr_blocks
                    .iter()
                    .map(|b| b.text.as_str())
                    .collect::<Vec<_>>()
                    .join(" ");

                if ocr_text.trim().is_empty() {
                    let had_text = prev_texts
                        .get(&zone.id)
                        .map(|s| !s.is_empty())
                        .unwrap_or(false);
                    if had_text {
                        let streak = clear_streaks.entry(zone.id.clone()).or_insert(0);
                        *streak = streak.saturating_add(1);
                        // Require 2 consecutive empty frames in instant-hide mode to prevent single-frame flicker.
                        if !cfg.instant_hide || *streak >= 2 {
                            clear_streaks.insert(zone.id.clone(), 0);
                            prev_texts.insert(zone.id.clone(), String::new());
                            {
                                let mut map = flights.lock();
                                let entry = map.entry(zone.id.clone()).or_default();
                                entry.text_present = false;
                                if cfg.instant_hide {
                                    entry.seq += 1;
                                }
                            }
                            let _ = app.emit(
                                "translation-update",
                                ZoneTranslationPayload {
                                    zone_id: zone.id.clone(),
                                    original_text: String::new(),
                                    translated_text: String::new(),
                                    blocks: Vec::new(),
                                    latency_ms: ocr_ms,
                                },
                            );
                            let _ = app.emit("overlay-status", "waiting");
                        }
                    } else {
                        clear_streaks.insert(zone.id.clone(), 0);
                    }
                    continue;
                }

                if is_already_target_or_noise(&ocr_text, &cfg.target_lang) {
                    if cfg.instant_hide {
                        let had_text = prev_texts
                            .get(&zone.id)
                            .map(|s| !s.is_empty())
                            .unwrap_or(false);
                        if had_text {
                            let streak = clear_streaks.entry(zone.id.clone()).or_insert(0);
                            *streak = streak.saturating_add(1);
                            if *streak >= 2 {
                                clear_streaks.insert(zone.id.clone(), 0);
                                prev_texts.insert(zone.id.clone(), String::new());
                                {
                                    let mut map = flights.lock();
                                    let entry = map.entry(zone.id.clone()).or_default();
                                    entry.text_present = false;
                                    entry.seq += 1;
                                }
                                let _ = app.emit(
                                    "translation-update",
                                    ZoneTranslationPayload {
                                        zone_id: zone.id.clone(),
                                        original_text: String::new(),
                                        translated_text: String::new(),
                                        blocks: Vec::new(),
                                        latency_ms: ocr_ms,
                                    },
                                );
                                let _ = app.emit("overlay-status", "waiting");
                            }
                        }
                    }
                    continue;
                }

                clear_streaks.insert(zone.id.clone(), 0);
                if prev_texts.get(&zone.id) == Some(&ocr_text) {
                    continue;
                }
                if cfg.instant_hide {
                    let scene_changed = prev_texts
                        .get(&zone.id)
                        .map(|p| should_preclear_on_ocr_change(p, &ocr_text))
                        .unwrap_or(false);
                    if scene_changed {
                        let _ = app.emit(
                            "translation-update",
                            ZoneTranslationPayload {
                                zone_id: zone.id.clone(),
                                original_text: String::new(),
                                translated_text: String::new(),
                                blocks: Vec::new(),
                                latency_ms: ocr_ms,
                            },
                        );
                        let _ = app.emit("overlay-status", "translating");
                    }
                }
                prev_texts.insert(zone.id.clone(), ocr_text.clone());

                let my_seq = {
                    let mut map = flights.lock();
                    let entry = map.entry(zone.id.clone()).or_default();
                    entry.seq += 1;
                    entry.text_present = true;
                    entry.seq
                };

                // Spawn translation in background so OCR loop never stalls on HTTP
                let app_c = app.clone();
                let zone_c = zone.clone();
                let cfg_c = cfg.clone();
                let flights_c = flights.clone();
                tauri::async_runtime::spawn(async move {
                    translate_and_emit_zone(
                        &app_c,
                        &zone_c,
                        &cfg_c,
                        ocr_blocks,
                        ocr_text,
                        started,
                        ocr_ms,
                        Some(flights_c),
                        my_seq,
                        cur_gen,
                    )
                    .await;
                });
            }
        }
    });
}

pub async fn translate_all_zones_once(app: &AppHandle) {
    let (cfg, cur_gen) = {
        let state = app.state::<AppState>();
        let cloned = state.config.read().clone();
        let g = state.config_gen.load(Ordering::Relaxed);
        (cloned, g)
    };

    let active_zones: Vec<&TranslationZone> = if cfg.full_screen_mode {
        vec![&cfg.full_screen_zone]
    } else {
        cfg.zones
            .iter()
            .filter(|z| z.enabled && !z.full_screen)
            .collect()
    };
    for zone in active_zones {
        let phys_rect = get_physical_capture_rect(app, &zone.capture_rect, zone.full_screen);
        let Ok(raw_img) = capture::capture_region(&phys_rect, &cfg.capture_method) else {
            continue;
        };
        let started = std::time::Instant::now();
        let pre = if is_onnx_engine(&cfg.ocr_engine) {
            raw_img
        } else {
            capture::preprocess_for_ocr(raw_img, cfg.upscale_factor, cfg.contrast_boost)
        };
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
            let ocr_ms = started.elapsed().as_millis();
            let ocr_blocks = merge_wrapped_lines(ocr_blocks);
            let ocr_text = ocr_blocks
                .iter()
                .map(|b| b.text.as_str())
                .collect::<Vec<_>>()
                .join(" ");
            if !ocr_text.trim().is_empty()
                && !is_already_target_or_noise(&ocr_text, &cfg.target_lang)
            {
                translate_and_emit_zone(
                    app,
                    zone,
                    &cfg,
                    ocr_blocks,
                    ocr_text,
                    started,
                    ocr_ms,
                    None,
                    0,
                    cur_gen,
                )
                .await;
            }
        }
    }
}
