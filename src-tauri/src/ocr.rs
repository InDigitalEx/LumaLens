use anyhow::Result;
use image::RgbaImage;
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrBlock {
    pub text: String,
    pub x_norm: f32,
    pub y_norm: f32,
    pub w_norm: f32,
    pub h_norm: f32,
    pub line_h_norm: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelsStatus {
    pub installed: bool,
    pub models_dir: String,
    pub missing_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelDownloadProgress {
    pub file: String,
    pub percent: u8,
    pub status: String,
}

fn resolve_variant_dir(models_dir: &str, variant: Option<&str>) -> PathBuf {
    match variant {
        Some("server") | Some("medium") | Some("v6-medium") => {
            Path::new(models_dir).join("v6-medium")
        }
        _ => Path::new(models_dir).join("v6-small"),
    }
}

pub fn check_models(models_dir: &str, variant: Option<&str>) -> ModelsStatus {
    let dir = resolve_variant_dir(models_dir, variant);
    let required = ["det.onnx", "rec.onnx", "rec.yml"];
    let mut missing = Vec::new();
    for f in required {
        if !dir.join(f).exists() {
            missing.push(f.to_string());
        }
    }
    ModelsStatus {
        installed: missing.is_empty(),
        models_dir: dir.to_string_lossy().to_string(),
        missing_files: missing,
    }
}

pub fn unload_pipeline(variant: Option<&str>) {
    #[cfg(feature = "onnx-directml")]
    {
        let target = match variant {
            Some("server") | Some("medium") | Some("v6-medium") => Some("v6-medium"),
            Some("mobile") | Some("small") | Some("v6-small") => Some("v6-small"),
            _ => None,
        };
        ppocr::unload(target);
    }
    #[cfg(not(feature = "onnx-directml"))]
    {
        let _ = variant;
    }
}

pub fn delete_models(models_dir: &str, variant: Option<&str>) -> Result<ModelsStatus> {
    unload_pipeline(variant);
    let dir = resolve_variant_dir(models_dir, variant);
    if dir.exists() {
        for f in ["det.onnx", "rec.onnx", "rec.yml"] {
            let p = dir.join(f);
            if p.exists() {
                let _ = std::fs::remove_file(&p);
            }
        }
        // Remove directory if empty
        let _ = std::fs::remove_dir(&dir);
    }
    Ok(check_models(models_dir, variant))
}

pub async fn download_ppocr_models(
    app: &AppHandle,
    models_dir: &str,
    variant: Option<&str>,
) -> Result<()> {
    let _ = delete_models(models_dir, variant);
    let dir = resolve_variant_dir(models_dir, variant);
    std::fs::create_dir_all(&dir)?;

    let files: [(&str, &str); 3] = match variant {
        Some("server") | Some("medium") | Some("v6-medium") => [
            (
                "det.onnx",
                "https://huggingface.co/PaddlePaddle/PP-OCRv6_medium_det_onnx/resolve/main/inference.onnx",
            ),
            (
                "rec.onnx",
                "https://huggingface.co/PaddlePaddle/PP-OCRv6_medium_rec_onnx/resolve/main/inference.onnx",
            ),
            (
                "rec.yml",
                "https://huggingface.co/PaddlePaddle/PP-OCRv6_medium_rec_onnx/resolve/main/inference.yml",
            ),
        ],
        _ => [
            (
                "det.onnx",
                "https://huggingface.co/PaddlePaddle/PP-OCRv6_small_det_onnx/resolve/main/inference.onnx",
            ),
            (
                "rec.onnx",
                "https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx/resolve/main/inference.onnx",
            ),
            (
                "rec.yml",
                "https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx/resolve/main/inference.yml",
            ),
        ],
    };

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .build()?;

    for (idx, (filename, url)) in files.iter().enumerate() {
        let base_pct = (idx * 33) as u8;
        let _ = app.emit(
            "model-download-progress",
            ModelDownloadProgress {
                file: filename.to_string(),
                percent: base_pct + 5,
                status: format!("Downloading {filename}..."),
            },
        );

        let resp = client.get(*url).send().await?;
        if !resp.status().is_success() {
            return Err(anyhow::anyhow!(
                "Failed to download {}: HTTP {}",
                filename,
                resp.status()
            ));
        }

        let bytes = resp.bytes().await?;
        std::fs::write(dir.join(filename), &bytes)?;

        let _ = app.emit(
            "model-download-progress",
            ModelDownloadProgress {
                file: filename.to_string(),
                percent: ((idx + 1) * 33).min(99) as u8,
                status: format!("Saved {filename}"),
            },
        );
    }

    let _ = app.emit(
        "model-download-progress",
        ModelDownloadProgress {
            file: "done".into(),
            percent: 100,
            status: "Models ready!".into(),
        },
    );

    Ok(())
}

fn is_cyrillic_unique(ch: char) -> bool {
    matches!(
        ch,
        'Б' | 'Г'
            | 'Д'
            | 'Ё'
            | 'Ж'
            | 'З'
            | 'И'
            | 'Й'
            | 'Л'
            | 'П'
            | 'Ф'
            | 'Ц'
            | 'Ч'
            | 'Ш'
            | 'Щ'
            | 'Ъ'
            | 'Ы'
            | 'Ь'
            | 'Э'
            | 'Ю'
            | 'Я'
            | 'б'
            | 'в'
            | 'г'
            | 'д'
            | 'ё'
            | 'ж'
            | 'з'
            | 'и'
            | 'й'
            | 'к'
            | 'л'
            | 'м'
            | 'н'
            | 'п'
            | 'т'
            | 'ф'
            | 'ц'
            | 'ч'
            | 'ш'
            | 'щ'
            | 'ъ'
            | 'ы'
            | 'ь'
            | 'э'
            | 'ю'
            | 'я'
            | 'І'
            | 'Ї'
            | 'Є'
            | 'Ґ'
            | 'і'
            | 'ї'
            | 'є'
            | 'ґ'
    )
}

fn is_cyrillic_text(s: &str) -> bool {
    let mut alpha = 0usize;
    let mut cyr = 0usize;
    let mut has_unique = false;
    for ch in s.chars() {
        if ch.is_alphabetic() {
            alpha += 1;
            if ('\u{0400}'..='\u{04FF}').contains(&ch) {
                cyr += 1;
                if is_cyrillic_unique(ch) {
                    has_unique = true;
                }
            }
        }
    }
    cyr >= 2 && has_unique && cyr * 2 >= alpha
}

fn blocks_overlap(a: &OcrBlock, b: &OcrBlock) -> bool {
    let ax1 = a.x_norm + a.w_norm;
    let ay1 = a.y_norm + a.h_norm;
    let bx1 = b.x_norm + b.w_norm;
    let by1 = b.y_norm + b.h_norm;
    let ix = (ax1.min(bx1) - a.x_norm.max(b.x_norm)).max(0.0);
    let iy = (ay1.min(by1) - a.y_norm.max(b.y_norm)).max(0.0);
    let min_w = a.w_norm.min(b.w_norm).max(0.01);
    let min_h = a.h_norm.min(b.h_norm).max(0.01);
    ix > min_w * 0.25 && iy > min_h * 0.25
}

fn filter_out_cyrillic_overlaps(blocks: Vec<OcrBlock>, ru_blocks: &[OcrBlock]) -> Vec<OcrBlock> {
    if ru_blocks.is_empty() {
        return blocks;
    }
    blocks
        .into_iter()
        .filter(|b| {
            !ru_blocks
                .iter()
                .any(|rb| is_cyrillic_text(&rb.text) && blocks_overlap(b, rb))
        })
        .collect()
}

#[cfg(target_os = "windows")]
fn extract_winrt_blocks_from_result(
    result: &windows::Media::Ocr::OcrResult,
    fw: f32,
    fh: f32,
    pad_x: f32,
    pad_y: f32,
) -> Vec<OcrBlock> {
    let cw = (fw - 2.0 * pad_x).max(1.0);
    let ch = (fh - 2.0 * pad_y).max(1.0);
    let mut blocks = Vec::new();
    if let Ok(lines) = result.Lines() {
        let line_count = lines.Size().unwrap_or(0);
        for i in 0..line_count {
            if let Ok(line) = lines.GetAt(i) {
                if let Ok(words) = line.Words() {
                    let word_count = words.Size().unwrap_or(0);
                    let mut cur_text = String::new();
                    let mut min_x = f32::MAX;
                    let mut min_y = f32::MAX;
                    let mut max_x = 0.0f32;
                    let mut max_y = 0.0f32;
                    let mut prev_right = 0.0f32;

                    for w_idx in 0..word_count {
                        if let Ok(word) = words.GetAt(w_idx) {
                            let w_str = word
                                .Text()
                                .map(|s| s.to_string_lossy())
                                .unwrap_or_default();
                            let trimmed = w_str.trim();
                            if trimmed.is_empty() {
                                continue;
                            }
                            if let Ok(rect) = word.BoundingRect() {
                                let gap_limit = (rect.Height * 3.0).max(48.0);
                                if !cur_text.is_empty() && (rect.X - prev_right) > gap_limit {
                                    blocks.push(OcrBlock {
                                        text: cur_text.clone(),
                                        x_norm: ((min_x - pad_x) / cw).clamp(0.0, 0.98),
                                        y_norm: ((min_y - pad_y) / ch).clamp(0.0, 0.98),
                                        w_norm: ((max_x - min_x) / cw).clamp(0.01, 1.0),
                                        h_norm: ((max_y - min_y) / ch).clamp(0.005, 1.0),
                                        line_h_norm: ((max_y - min_y) / ch).clamp(0.005, 0.2),
                                    });
                                    cur_text.clear();
                                    min_x = f32::MAX;
                                    min_y = f32::MAX;
                                    max_x = 0.0;
                                    max_y = 0.0;
                                }
                                if !cur_text.is_empty() {
                                    cur_text.push(' ');
                                }
                                cur_text.push_str(trimmed);
                                min_x = min_x.min(rect.X);
                                min_y = min_y.min(rect.Y);
                                max_x = max_x.max(rect.X + rect.Width);
                                max_y = max_y.max(rect.Y + rect.Height);
                                prev_right = rect.X + rect.Width;
                            }
                        }
                    }
                    if !cur_text.is_empty() {
                        blocks.push(OcrBlock {
                            text: cur_text,
                            x_norm: ((min_x - pad_x) / cw).clamp(0.0, 0.98),
                            y_norm: ((min_y - pad_y) / ch).clamp(0.0, 0.98),
                            w_norm: ((max_x - min_x) / cw).clamp(0.01, 1.0),
                            h_norm: ((max_y - min_y) / ch).clamp(0.005, 1.0),
                            line_h_norm: ((max_y - min_y) / ch).clamp(0.005, 0.2),
                        });
                    }
                }
            }
        }
    }
    blocks
}

#[cfg(target_os = "windows")]
fn detect_winrt_cyrillic_blocks(
    rgba: &[u8],
    width: u32,
    height: u32,
    pad: f32,
) -> Vec<OcrBlock> {
    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::DataWriter;

    if width == 0 || height == 0 || rgba.len() != (width * height * 4) as usize {
        return Vec::new();
    }
    let Ok(ru_lang) = Language::CreateLanguage(&HSTRING::from("ru-RU")) else {
        return Vec::new();
    };
    let Ok(ru_engine) = OcrEngine::TryCreateFromLanguage(&ru_lang) else {
        return Vec::new();
    };
    let mut bgra = rgba.to_vec();
    for px in bgra.chunks_exact_mut(4) {
        px.swap(0, 2);
    }
    let Ok(writer) = DataWriter::new() else {
        return Vec::new();
    };
    if writer.WriteBytes(&bgra).is_err() {
        return Vec::new();
    }
    let Ok(buffer) = writer.DetachBuffer() else {
        return Vec::new();
    };
    let Ok(bitmap) = SoftwareBitmap::CreateCopyFromBuffer(
        &buffer,
        BitmapPixelFormat::Bgra8,
        width as i32,
        height as i32,
    ) else {
        return Vec::new();
    };
    let Ok(op) = ru_engine.RecognizeAsync(&bitmap) else {
        return Vec::new();
    };
    let Ok(res) = op.get() else {
        return Vec::new();
    };
    extract_winrt_blocks_from_result(&res, width.max(1) as f32, height.max(1) as f32, pad, pad)
        .into_iter()
        .filter(|b| is_cyrillic_text(&b.text))
        .collect()
}

/// Recognizes spatial text blocks using strictly the user-selected engine (no silent fallback).
pub async fn recognize_blocks(
    img: &RgbaImage,
    engine: &str,
    source_lang: &str,
    target_lang: &str,
    onnx_use_gpu: bool,
    onnx_models_dir: &str,
) -> Result<Vec<OcrBlock>> {
    let _is_onnx = engine == "onnx_directml" || engine == "onnx_server";
    let variant = if engine == "onnx_server" {
        "v6-medium"
    } else {
        "v6-small"
    };

    // Run PP-OCRv6 and WinRT Cyrillic overlap detector in parallel so mixed RU+EN filtering adds near-zero latency
    #[cfg(target_os = "windows")]
    if _is_onnx && target_lang == "ru" && source_lang != "ru" {
        let w = img.width();
        let h = img.height();
        let raw = img.as_raw().clone();
        let (onnx_res, ru_res) = tokio::join!(
            recognize_onnx_directml(img, onnx_use_gpu, onnx_models_dir, variant),
            tokio::task::spawn_blocking(move || detect_winrt_cyrillic_blocks(&raw, w, h, 0.0))
        );
        let mut blocks = onnx_res?;
        if !blocks.is_empty() {
            let ru_blocks = ru_res.unwrap_or_default();
            blocks = filter_out_cyrillic_overlaps(blocks, &ru_blocks);
        }
        return Ok(blocks);
    }

    let blocks = match engine {
        "onnx_directml" | "onnx_server" => {
            recognize_onnx_directml(img, onnx_use_gpu, onnx_models_dir, variant).await?
        }
        _ => recognize_windows_ocr(img, source_lang, target_lang).await?,
    };

    Ok(blocks)
}

#[allow(dead_code)]
pub async fn recognize_text(
    img: &RgbaImage,
    engine: &str,
    source_lang: &str,
    onnx_use_gpu: bool,
    onnx_models_dir: &str,
) -> Result<String> {
    let blocks = recognize_blocks(
        img,
        engine,
        source_lang,
        "ru",
        onnx_use_gpu,
        onnx_models_dir,
    )
    .await?;
    Ok(blocks
        .into_iter()
        .map(|b| b.text)
        .collect::<Vec<_>>()
        .join(" "))
}

async fn recognize_windows_ocr(
    img: &RgbaImage,
    source_lang: &str,
    target_lang: &str,
) -> Result<Vec<OcrBlock>> {
    #[cfg(target_os = "windows")]
    {
        let width = img.width();
        let height = img.height();
        let raw = img.as_raw().clone();
        let s_lang = source_lang.to_string();
        let t_lang = target_lang.to_string();

        tokio::task::spawn_blocking(move || {
            run_winrt_ocr_blocks(&raw, width, height, &s_lang, &t_lang)
        })
        .await?
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (img, source_lang, target_lang);
        Ok(Vec::new())
    }
}

#[cfg(target_os = "windows")]
fn run_winrt_ocr_blocks(
    rgba: &[u8],
    width: u32,
    height: u32,
    source_lang: &str,
    target_lang: &str,
) -> Result<Vec<OcrBlock>> {
    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::DataWriter;

    if width == 0 || height == 0 || rgba.len() != (width * height * 4) as usize {
        return Err(anyhow::anyhow!(
            "Invalid capture dimensions: {}x{}",
            width,
            height
        ));
    }

    let max_dim = OcrEngine::MaxImageDimension().unwrap_or(2600);
    let (final_w, final_h, mut bgra) = if width > max_dim || height > max_dim {
        let scale = (max_dim as f32 / width.max(height) as f32).min(1.0);
        let nw = ((width as f32 * scale).round() as u32).max(1);
        let nh = ((height as f32 * scale).round() as u32).max(1);
        let src_img = RgbaImage::from_raw(width, height, rgba.to_vec())
            .ok_or_else(|| anyhow::anyhow!("Invalid RGBA buffer"))?;
        let resized = image::DynamicImage::ImageRgba8(src_img)
            .resize_exact(nw, nh, image::imageops::FilterType::Triangle)
            .to_rgba8();
        (nw, nh, resized.into_raw())
    } else {
        (width, height, rgba.to_vec())
    };
    for px in bgra.chunks_exact_mut(4) {
        px.swap(0, 2);
    }

    let writer = DataWriter::new()?;
    writer.WriteBytes(&bgra)?;
    let buffer = writer.DetachBuffer()?;

    let bitmap = SoftwareBitmap::CreateCopyFromBuffer(
        &buffer,
        BitmapPixelFormat::Bgra8,
        final_w as i32,
        final_h as i32,
    )?;

    let engine = if source_lang == "auto" || source_lang.is_empty() {
        OcrEngine::TryCreateFromUserProfileLanguages()?
    } else {
        let bcp47 = match source_lang {
            "en" => "en-US",
            "ru" => "ru-RU",
            "ja" => "ja-JP",
            "zh" => "zh-Hans-CN",
            "ko" => "ko-KR",
            "de" => "de-DE",
            "fr" => "fr-FR",
            "es" => "es-ES",
            "uk" => "uk-UA",
            other => other,
        };
        let lang = Language::CreateLanguage(&HSTRING::from(bcp47))?;
        OcrEngine::TryCreateFromLanguage(&lang)
            .or_else(|_| OcrEngine::TryCreateFromUserProfileLanguages())?
    };

    let result = engine.RecognizeAsync(&bitmap)?.get()?;

    let fw = final_w.max(1) as f32;
    let fh = final_h.max(1) as f32;
    let pad_x = 16.0 * (fw / width.max(1) as f32);
    let pad_y = 16.0 * (fh / height.max(1) as f32);

    let mut ru_blocks: Vec<OcrBlock> = Vec::new();
    if target_lang == "ru" && source_lang != "ru" {
        if let Ok(ru_lang) = Language::CreateLanguage(&HSTRING::from("ru-RU")) {
            if let Ok(ru_engine) = OcrEngine::TryCreateFromLanguage(&ru_lang) {
                if let Ok(ru_op) = ru_engine.RecognizeAsync(&bitmap) {
                    if let Ok(ru_res) = ru_op.get() {
                        ru_blocks = extract_winrt_blocks_from_result(&ru_res, fw, fh, pad_x, pad_y)
                            .into_iter()
                            .filter(|b| is_cyrillic_text(&b.text))
                            .collect();
                    }
                }
            }
        }
    }

    let mut blocks = extract_winrt_blocks_from_result(&result, fw, fh, pad_x, pad_y);

    if blocks.is_empty() {
        let fallback = result.Text()?.to_string_lossy();
        let norm: String = fallback.split_whitespace().collect::<Vec<_>>().join(" ");
        if !norm.is_empty() {
            blocks.push(OcrBlock {
                text: norm,
                x_norm: 0.05,
                y_norm: 0.1,
                w_norm: 0.9,
                h_norm: 0.04,
                line_h_norm: 0.025,
            });
        }
    }

    if target_lang == "ru" && source_lang != "ru" {
        blocks = filter_out_cyrillic_overlaps(blocks, &ru_blocks);
        blocks.retain(|b| !is_cyrillic_text(&b.text));
    }

    Ok(blocks)
}

async fn recognize_onnx_directml(
    img: &RgbaImage,
    use_gpu: bool,
    models_dir: &str,
    variant: &str,
) -> Result<Vec<OcrBlock>> {
    #[cfg(feature = "onnx-directml")]
    {
        let cloned = img.clone();
        let dir = resolve_variant_dir(models_dir, Some(variant))
            .to_string_lossy()
            .to_string();
        let var_owned = variant.to_string();
        return tokio::task::spawn_blocking(move || {
            ppocr::run_blocks(&cloned, use_gpu, &dir, &var_owned)
        })
        .await?;
    }

    #[cfg(not(feature = "onnx-directml"))]
    {
        let _ = (img, use_gpu, models_dir, variant);
        Err(anyhow::anyhow!(
            "Binary compiled without `onnx-directml` feature"
        ))
    }
}

#[cfg(feature = "onnx-directml")]
mod ppocr {
    use super::OcrBlock;
    use anyhow::{Context, Result};
    use image::{imageops::FilterType, DynamicImage, RgbaImage};
    use ort::environment::Environment;
    use ort::ep;
    use ort::session::builder::GraphOptimizationLevel;
    use ort::session::Session;
    use ort::value::Tensor;
    use parking_lot::Mutex;
    use serde::Deserialize;
    use std::collections::{HashMap, VecDeque};
    use std::path::Path;
    use std::sync::OnceLock;
    use std::time::{Duration, Instant};

    #[derive(Debug, Deserialize)]
    struct RecYaml {
        #[serde(rename = "PostProcess")]
        post_process: Option<RecPostProcess>,
    }

    #[derive(Debug, Deserialize)]
    struct RecPostProcess {
        character_dict: Option<Vec<String>>,
    }

    struct PpOcrPipeline {
        det_session: Session,
        rec_session: Session,
        keys: Vec<String>,
        use_gpu: bool,
        variant: String,
        line_cache: HashMap<u64, String>,
    }

    struct PipelineState {
        pipe: Option<PpOcrPipeline>,
        last_failure: Option<(Instant, String, bool, String)>,
    }

    static ORT_ENV: OnceLock<std::result::Result<Environment, String>> = OnceLock::new();
    static PIPELINE: OnceLock<Mutex<PipelineState>> = OnceLock::new();

    const FAIL_COOLDOWN: Duration = Duration::from_secs(10);
    const MAX_LINE_CACHE: usize = 1024;

    pub fn unload(target_variant: Option<&str>) {
        if let Some(lock) = PIPELINE.get() {
            let mut guard = lock.lock();
            let should_drop = match (&guard.pipe, target_variant) {
                (Some(p), Some(tv)) => p.variant == tv,
                (Some(_), None) => true,
                _ => false,
            };
            if should_drop {
                guard.pipe = None;
            }
            if let Some((_, ref fv, _, _)) = guard.last_failure {
                if target_variant.is_none() || target_variant == Some(fv.as_str()) {
                    guard.last_failure = None;
                }
            }
        }
    }

    fn get_ort_env() -> Result<&'static Environment> {
        let res = ORT_ENV.get_or_init(|| {
            ort::init()
                .with_name("LumaLens")
                .build()
                .map_err(|e| e.to_string())
        });
        match res {
            Ok(env) => Ok(env),
            Err(err) => Err(anyhow::anyhow!("ONNX Runtime init error: {err}")),
        }
    }

    fn load_keys_from_yml(rec_yml_path: &Path) -> Result<Vec<String>> {
        let raw = std::fs::read_to_string(rec_yml_path).context("Read rec.yml")?;
        let parsed: RecYaml = serde_yaml::from_str(&raw).context("Parse rec.yml")?;
        let dict = parsed
            .post_process
            .and_then(|pp| pp.character_dict)
            .context("Missing PostProcess.character_dict in rec.yml")?;

        // Index 0 = CTC blank, then exact dictionary entries (never trim whitespace!), then trailing space
        let mut keys = Vec::with_capacity(dict.len() + 2);
        keys.push("blank".to_string());
        for entry in dict {
            keys.push(entry);
        }
        keys.push(" ".to_string());
        Ok(keys)
    }

    fn build_session(env: &Environment, path: &Path, use_gpu: bool) -> Result<Session> {
        let opt_level = if use_gpu {
            GraphOptimizationLevel::Level1
        } else {
            GraphOptimizationLevel::Level3
        };
        let builder = Session::builder(env)
            .map_err(|e| anyhow::anyhow!("{e}"))?
            .with_optimization_level(opt_level)
            .map_err(|e| anyhow::anyhow!("{e}"))?;
        let mut builder = if use_gpu {
            builder
                .with_execution_providers([
                    ep::DirectML::default().build(),
                    ep::CPU::default().build(),
                ])
                .map_err(|e| anyhow::anyhow!("{e}"))?
        } else {
            builder
                .with_execution_providers([ep::CPU::default().build()])
                .map_err(|e| anyhow::anyhow!("{e}"))?
        };
        builder
            .commit_from_file(path)
            .map_err(|e| anyhow::anyhow!("{e}"))
    }

    fn load_pipeline(use_gpu: bool, models_dir: &str, variant: &str) -> Result<PpOcrPipeline> {
        let det_path = Path::new(models_dir).join("det.onnx");
        let rec_path = Path::new(models_dir).join("rec.onnx");
        let yml_path = Path::new(models_dir).join("rec.yml");

        if !det_path.exists() || !rec_path.exists() || !yml_path.exists() {
            return Err(anyhow::anyhow!(
                "Neural OCR models ({variant}) not installed. Download them in Capture & OCR."
            ));
        }

        let env = get_ort_env()?;
        let keys = load_keys_from_yml(&yml_path)?;

        // Try GPU (DirectML) first if requested; fall back cleanly to CPU if it fails
        let (det_session, rec_session) = if use_gpu {
            match (
                build_session(env, &det_path, true),
                build_session(env, &rec_path, true),
            ) {
                (Ok(d), Ok(r)) => (d, r),
                _ => (
                    build_session(env, &det_path, false).context("Load det.onnx (CPU fallback)")?,
                    build_session(env, &rec_path, false).context("Load rec.onnx (CPU fallback)")?,
                ),
            }
        } else {
            (
                build_session(env, &det_path, false).context("Load det.onnx")?,
                build_session(env, &rec_path, false).context("Load rec.onnx")?,
            )
        };

        Ok(PpOcrPipeline {
            det_session,
            rec_session,
            keys,
            use_gpu,
            variant: variant.to_string(),
            line_cache: HashMap::new(),
        })
    }

    #[derive(Clone, Copy)]
    struct DetBox {
        // Unclipped crop box for rec.onnx
        x0: f32,
        y0: f32,
        x1: f32,
        y1: f32,
        // Tight pre-unclip text bounds for line merging & adaptive font height
        raw_y0: f32,
        raw_y1: f32,
        tight_h_sum: f32,
        tight_h_count: usize,
    }

    fn connected_component_boxes(
        prob: &[f32],
        map_w: usize,
        map_h: usize,
        thresh: f32,
        box_thresh: f32,
        unclip_ratio: f32,
    ) -> Vec<DetBox> {
        let total = map_w * map_h;
        let mut visited = vec![false; total];
        let mut queue = VecDeque::new();
        let mut raw_boxes: Vec<DetBox> = Vec::new();

        for y in 0..map_h {
            for x in 0..map_w {
                let start = y * map_w + x;
                if visited[start] || prob[start] <= thresh {
                    continue;
                }
                visited[start] = true;
                queue.clear();
                queue.push_back((x, y));

                let mut min_x = x;
                let mut max_x = x;
                let mut min_y = y;
                let mut max_y = y;
                let mut score_sum = 0.0f32;
                let mut count = 0usize;

                while let Some((cx, cy)) = queue.pop_front() {
                    let p = prob[cy * map_w + cx];
                    score_sum += p;
                    count += 1;
                    if cx < min_x {
                        min_x = cx;
                    }
                    if cx > max_x {
                        max_x = cx;
                    }
                    if cy < min_y {
                        min_y = cy;
                    }
                    if cy > max_y {
                        max_y = cy;
                    }

                    if cx > 0 {
                        let ni = cy * map_w + (cx - 1);
                        if !visited[ni] && prob[ni] > thresh {
                            visited[ni] = true;
                            queue.push_back((cx - 1, cy));
                        }
                    }
                    if cx + 1 < map_w {
                        let ni = cy * map_w + (cx + 1);
                        if !visited[ni] && prob[ni] > thresh {
                            visited[ni] = true;
                            queue.push_back((cx + 1, cy));
                        }
                    }
                    if cy > 0 {
                        let ni = (cy - 1) * map_w + cx;
                        if !visited[ni] && prob[ni] > thresh {
                            visited[ni] = true;
                            queue.push_back((cx, cy - 1));
                        }
                    }
                    if cy + 1 < map_h {
                        let ni = (cy + 1) * map_w + cx;
                        if !visited[ni] && prob[ni] > thresh {
                            visited[ni] = true;
                            queue.push_back((cx, cy + 1));
                        }
                    }
                }

                let bw = (max_x - min_x + 1) as f32;
                let bh = (max_y - min_y + 1) as f32;
                if count < 5 || bw < 2.0 || bh < 2.0 {
                    continue;
                }
                let avg_score = score_sum / count as f32;
                if avg_score < box_thresh {
                    continue;
                }

                // DBNet unclip expansion only for the recognizer crop; preserve tight height for font sizing
                let area = bw * bh;
                let perimeter = 2.0 * (bw + bh);
                let dist = (area * unclip_ratio / perimeter.max(1.0))
                    .min(bh * 0.95)
                    .max(1.5);
                let pad_y = (dist * 0.85).min(bh * 0.65).max(1.0);
                raw_boxes.push(DetBox {
                    x0: (min_x as f32 - dist).max(0.0),
                    y0: (min_y as f32 - pad_y).max(0.0),
                    x1: (max_x as f32 + 1.0 + dist).min(map_w as f32),
                    y1: (max_y as f32 + 1.0 + pad_y).min(map_h as f32),
                    raw_y0: min_y as f32,
                    raw_y1: (max_y + 1) as f32,
                    tight_h_sum: bh,
                    tight_h_count: 1,
                });
            }
        }

        // Merge horizontally adjacent word boxes on the same line
        raw_boxes.sort_by(|a, b| {
            let cy_a = (a.y0 + a.y1) * 0.5;
            let cy_b = (b.y0 + b.y1) * 0.5;
            cy_a.partial_cmp(&cy_b)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| a.x0.partial_cmp(&b.x0).unwrap_or(std::cmp::Ordering::Equal))
        });

        let mut merged: Vec<DetBox> = Vec::new();
        for b in raw_boxes {
            let bh = (b.raw_y1 - b.raw_y0).max(1.0);
            let mut did_merge = false;
            for m in merged.iter_mut().rev().take(8) {
                let mh = (m.raw_y1 - m.raw_y0).max(1.0);
                let overlap_y = (m.raw_y1.min(b.raw_y1) - m.raw_y0.max(b.raw_y0)).max(0.0);
                let min_h = bh.min(mh);
                let max_h = bh.max(mh);
                let gap_x = if b.x0 >= m.x1 {
                    b.x0 - m.x1
                } else if m.x0 >= b.x1 {
                    m.x0 - b.x1
                } else {
                    0.0
                };
                if overlap_y >= min_h * 0.55 && max_h <= min_h * 1.7 && gap_x <= min_h * 1.2 {
                    m.x0 = m.x0.min(b.x0);
                    m.y0 = m.y0.min(b.y0);
                    m.x1 = m.x1.max(b.x1);
                    m.y1 = m.y1.max(b.y1);
                    m.raw_y0 = m.raw_y0.min(b.raw_y0);
                    m.raw_y1 = m.raw_y1.max(b.raw_y1);
                    m.tight_h_sum += b.tight_h_sum;
                    m.tight_h_count += b.tight_h_count;
                    did_merge = true;
                    break;
                }
            }
            if !did_merge {
                merged.push(b);
            }
        }

        merged.sort_by(|a, b| {
            a.y0.partial_cmp(&b.y0)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| a.x0.partial_cmp(&b.x0).unwrap_or(std::cmp::Ordering::Equal))
        });
        merged
    }

    fn fast_crop_hash(img: &RgbaImage) -> u64 {
        let mut hash: u64 = 0xcbf29ce484222325;
        let w = img.width();
        let h = img.height();
        for v in [w, h] {
            hash ^= v as u64;
            hash = hash.wrapping_mul(0x100000001b3);
        }
        let raw = img.as_raw();
        let step = (raw.len() / 512).max(4) & !3;
        let mut i = 0;
        while i + 2 < raw.len() {
            // Quantize slightly so minor compression/video noise hits cache
            let r = (raw[i] >> 2) as u64;
            let g = (raw[i + 1] >> 2) as u64;
            let b = (raw[i + 2] >> 2) as u64;
            hash ^= (r << 12) | (g << 6) | b;
            hash = hash.wrapping_mul(0x100000001b3);
            i += step;
        }
        hash
    }

    pub fn run_blocks(
        img: &RgbaImage,
        use_gpu: bool,
        models_dir: &str,
        variant: &str,
    ) -> Result<Vec<OcrBlock>> {
        let lock = PIPELINE.get_or_init(|| {
            Mutex::new(PipelineState {
                pipe: None,
                last_failure: None,
            })
        });
        let mut guard = lock.lock();

        let needs_init = match &guard.pipe {
            Some(p) => p.use_gpu != use_gpu || p.variant != variant,
            None => true,
        };

        if needs_init {
            if let Some((when, ref fv, fg, ref msg)) = guard.last_failure {
                if fv == variant && fg == use_gpu && when.elapsed() < FAIL_COOLDOWN {
                    return Err(anyhow::anyhow!("{msg}"));
                }
            }
            match load_pipeline(use_gpu, models_dir, variant) {
                Ok(p) => {
                    guard.pipe = Some(p);
                    guard.last_failure = None;
                }
                Err(e) => {
                    let msg = e.to_string();
                    guard.last_failure = Some((Instant::now(), variant.to_string(), use_gpu, msg.clone()));
                    return Err(anyhow::anyhow!("{msg}"));
                }
            }
        }

        let pipe = guard.pipe.as_mut().context("Pipeline uninitialized")?;

        let w = img.width().max(1);
        let h = img.height().max(1);

        // Keep detector input bounded for DirectML stability on 1080p/1440p frames
        let max_side_limit = if w.max(h) >= 1280 {
            if variant == "v6-medium" { 1600.0 } else { 1280.0 }
        } else {
            960.0
        };
        let scale_limit = (max_side_limit / w.max(h) as f32).min(1.0);
        let det_w = (((w as f32 * scale_limit).round() as u32 + 31) / 32 * 32).max(32) as usize;
        let det_h = (((h as f32 * scale_limit).round() as u32 + 31) / 32 * 32).max(32) as usize;

        let resized = DynamicImage::ImageRgba8(img.clone())
            .resize_exact(det_w as u32, det_h as u32, FilterType::Triangle)
            .to_rgb8();

        // PP-OCRv6 detector expects BGR channel order normalized with ImageNet mean/std
        let mean = [0.485f32, 0.456, 0.406]; // B, G, R order matching PaddleX BGR input
        let std = [0.229f32, 0.224, 0.225];
        let plane = det_h * det_w;
        let mut det_vec = vec![0.0f32; 3 * plane];

        for y in 0..det_h {
            for x in 0..det_w {
                let p = resized.get_pixel(x as u32, y as u32);
                let idx = y * det_w + x;
                det_vec[idx] = (p[2] as f32 / 255.0 - mean[0]) / std[0]; // B
                det_vec[plane + idx] = (p[1] as f32 / 255.0 - mean[1]) / std[1]; // G
                det_vec[2 * plane + idx] = (p[0] as f32 / 255.0 - mean[2]) / std[2]; // R
            }
        }

        let det_tensor = Tensor::from_array(([1usize, 3, det_h, det_w], det_vec))
            .map_err(|e| anyhow::anyhow!("{e}"))?;
        let det_outputs = pipe
            .det_session
            .run(ort::inputs![det_tensor])
            .map_err(|e| anyhow::anyhow!("{e}"))?;
        let (shape, prob_data) = det_outputs[0]
            .try_extract_tensor::<f32>()
            .map_err(|e| anyhow::anyhow!("{e}"))?;
        if shape.len() < 4 {
            return Err(anyhow::anyhow!("Unexpected detector output shape: {shape:?}"));
        }
        let map_h = shape[2] as usize;
        let map_w = shape[3] as usize;
        if map_h == 0 || map_w == 0 || prob_data.len() < map_h * map_w {
            return Ok(Vec::new());
        }

        let boxes = connected_component_boxes(prob_data, map_w, map_h, 0.24, 0.28, 1.75);
        if boxes.is_empty() {
            return Ok(Vec::new());
        }

        let mut blocks = Vec::new();
        let scale_x = w as f32 / map_w as f32;
        let scale_y = h as f32 / map_h as f32;

        for b in boxes {
            let x0 = (b.x0 * scale_x).floor().max(0.0) as u32;
            let y0 = (b.y0 * scale_y).floor().max(0.0) as u32;
            let x1 = (b.x1 * scale_x).ceil().min(w as f32) as u32;
            let y1 = (b.y1 * scale_y).ceil().min(h as f32) as u32;

            let cw = x1.saturating_sub(x0).max(8);
            let ch = y1.saturating_sub(y0).max(8);
            // Skip extreme divider-line aspect ratios that waste GPU memory / trigger DirectML faults
            if cw > ch.saturating_mul(60) {
                continue;
            }
            let cropped = image::imageops::crop_imm(img, x0, y0, cw, ch).to_image();

            let cache_key = fast_crop_hash(&cropped);
            let clean = if let Some(cached) = pipe.line_cache.get(&cache_key) {
                cached.clone()
            } else {
                let rec_h = 48usize;
                let raw_rec_w = ((cw as f32 / ch as f32) * rec_h as f32).round() as usize;
                // Round recognizer width up to multiple of 160 for fast ORT shape reuse
                let rec_w = (((raw_rec_w.max(16) + 159) / 160) * 160).clamp(160, 1600);
                let content_w = raw_rec_w.clamp(1, rec_w);

                let rec_img = DynamicImage::ImageRgba8(cropped)
                    .resize_exact(content_w as u32, rec_h as u32, FilterType::Triangle)
                    .to_rgb8();

                let rec_plane = rec_h * rec_w;
                let mut rec_vec = vec![0.0f32; 3 * rec_plane];
                for y in 0..rec_h {
                    for x in 0..content_w {
                        let p = rec_img.get_pixel(x as u32, y as u32);
                        let idx = y * rec_w + x;
                        // BGR channel order normalized to [-1, 1]
                        rec_vec[idx] = (p[2] as f32 / 255.0 - 0.5) / 0.5; // B
                        rec_vec[rec_plane + idx] = (p[1] as f32 / 255.0 - 0.5) / 0.5; // G
                        rec_vec[2 * rec_plane + idx] = (p[0] as f32 / 255.0 - 0.5) / 0.5; // R
                    }
                }

                let rec_tensor = Tensor::from_array(([1usize, 3, rec_h, rec_w], rec_vec))
                    .map_err(|e| anyhow::anyhow!("{e}"))?;
                let rec_out = pipe
                    .rec_session
                    .run(ort::inputs![rec_tensor])
                    .map_err(|e| anyhow::anyhow!("{e}"))?;
                let (lshape, logits) = rec_out[0]
                    .try_extract_tensor::<f32>()
                    .map_err(|e| anyhow::anyhow!("{e}"))?;
                if lshape.len() < 3 {
                    continue;
                }
                let steps = lshape[1] as usize;
                let classes = lshape[2] as usize;

                let mut decoded = String::new();
                let mut prev_idx = 0usize;
                let mut conf_sum = 0.0f32;
                let mut conf_count = 0usize;
                let mut is_prob = true;
                for t in 0..steps {
                    let mut best_idx = 0usize;
                    let mut best_val = f32::NEG_INFINITY;
                    for c in 0..classes {
                        let v = logits[t * classes + c];
                        if v > best_val {
                            best_val = v;
                            best_idx = c;
                        }
                    }
                    if best_val < 0.0 || best_val > 1.01 {
                        is_prob = false;
                    }
                    if best_idx != 0 && best_idx != prev_idx {
                        if let Some(ch_str) = pipe.keys.get(best_idx) {
                            let is_junk = ch_str.chars().any(|c| c == '\u{FFFD}' || c.is_control());
                            if !is_junk {
                                decoded.push_str(ch_str);
                                if !ch_str.trim().is_empty() {
                                    conf_sum += best_val;
                                    conf_count += 1;
                                }
                            }
                        }
                    }
                    prev_idx = best_idx;
                }
                let trimmed = decoded.trim().to_string();
                let single_ui_glyph = matches!(
                    trimmed.as_str(),
                    "O" | "o" | "0" | "V" | "v" | "I" | "l" | "|" | "_" | "-" | "•" | "·" | "○" | "●" | "□" | "■" | "△" | "▽" | "◇"
                );
                let low_conf = is_prob
                    && conf_count > 0
                    && ((conf_sum / conf_count as f32) < 0.45
                        || (trimmed.chars().count() == 1 && (conf_sum / conf_count as f32) < 0.85));
                let result_text = if low_conf || single_ui_glyph {
                    String::new()
                } else {
                    trimmed
                };
                if pipe.line_cache.len() >= MAX_LINE_CACHE {
                    pipe.line_cache.clear();
                }
                pipe.line_cache.insert(cache_key, result_text.clone());
                result_text
            };

            if !clean.is_empty() {
                let tight_line_px = (b.tight_h_sum / b.tight_h_count.max(1) as f32) * scale_y;
                let tight_y0_px = b.raw_y0 * scale_y;
                let tight_h_norm = (tight_line_px / h as f32).clamp(0.005, 0.12);
                blocks.push(OcrBlock {
                    text: clean,
                    x_norm: (x0 as f32 / w as f32).clamp(0.0, 0.98),
                    y_norm: (tight_y0_px / h as f32).clamp(0.0, 0.98),
                    w_norm: (cw as f32 / w as f32).clamp(0.01, 1.0),
                    h_norm: tight_h_norm,
                    line_h_norm: tight_h_norm,
                });
            }
        }

        Ok(blocks)
    }
}
