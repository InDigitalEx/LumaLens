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
        Some("server") => Path::new(models_dir).join("server"),
        _ => Path::new(models_dir).to_path_buf(),
    }
}

pub fn check_models(models_dir: &str, variant: Option<&str>) -> ModelsStatus {
    let dir = resolve_variant_dir(models_dir, variant);
    let required = ["det.onnx", "rec.onnx", "ppocr_keys.txt"];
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

pub async fn download_ppocr_models(
    app: &AppHandle,
    models_dir: &str,
    variant: Option<&str>,
) -> Result<()> {
    let dir = resolve_variant_dir(models_dir, variant);
    std::fs::create_dir_all(&dir)?;

    let files: [(&str, &str); 3] = match variant {
        Some("server") => [
            (
                "det.onnx",
                "https://huggingface.co/SWHL/RapidOCR/resolve/main/PP-OCRv4/ch_PP-OCRv4_det_server_infer.onnx",
            ),
            (
                "rec.onnx",
                "https://huggingface.co/SWHL/RapidOCR/resolve/main/PP-OCRv4/ch_PP-OCRv4_rec_server_infer.onnx",
            ),
            (
                "ppocr_keys.txt",
                "https://raw.githubusercontent.com/PaddlePaddle/PaddleOCR/main/ppocr/utils/ppocr_keys_v1.txt",
            ),
        ],
        _ => [
            (
                "det.onnx",
                "https://huggingface.co/SWHL/RapidOCR/resolve/main/PP-OCRv4/ch_PP-OCRv4_det_infer.onnx",
            ),
            (
                "rec.onnx",
                "https://huggingface.co/SWHL/RapidOCR/resolve/main/PP-OCRv4/ch_PP-OCRv4_rec_infer.onnx",
            ),
            (
                "ppocr_keys.txt",
                "https://raw.githubusercontent.com/PaddlePaddle/PaddleOCR/main/ppocr/utils/ppocr_keys_v1.txt",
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

/// Recognizes spatial text blocks using strictly the user-selected engine (no silent fallback).
fn is_cyrillic_text(s: &str) -> bool {
    let mut alpha = 0usize;
    let mut cyr = 0usize;
    for ch in s.chars() {
        if ch.is_alphabetic() {
            alpha += 1;
            if ('\u{0400}'..='\u{04FF}').contains(&ch) {
                cyr += 1;
            }
        }
    }
    cyr >= 2 && cyr * 2 >= alpha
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
        .filter(|b| !ru_blocks.iter().any(|rb| is_cyrillic_text(&rb.text) && blocks_overlap(b, rb)))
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
                        });
                    }
                }
            }
        }
    }
    blocks
}

#[cfg(target_os = "windows")]
fn detect_winrt_cyrillic_blocks(rgba: &[u8], width: u32, height: u32) -> Vec<OcrBlock> {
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
    extract_winrt_blocks_from_result(&res, width.max(1) as f32, height.max(1) as f32, 16.0, 16.0)
        .into_iter()
        .filter(|b| is_cyrillic_text(&b.text))
        .collect()
}

pub async fn recognize_blocks(
    img: &RgbaImage,
    engine: &str,
    source_lang: &str,
    target_lang: &str,
    onnx_use_gpu: bool,
    onnx_models_dir: &str,
) -> Result<Vec<OcrBlock>> {
    let mut blocks = match engine {
        "onnx_directml" => {
            recognize_onnx_directml(img, onnx_use_gpu, onnx_models_dir, "mobile").await?
        }
        "onnx_server" => {
            recognize_onnx_directml(img, onnx_use_gpu, onnx_models_dir, "server").await?
        }
        _ => recognize_windows_ocr(img, source_lang, target_lang).await?,
    };

    // For PP-OCRv4 (which lacks Cyrillic keys), filter out ONLY the blocks that overlap with Russian Cyrillic
    #[cfg(target_os = "windows")]
    if (engine == "onnx_directml" || engine == "onnx_server")
        && target_lang == "ru"
        && source_lang != "ru"
        && !blocks.is_empty()
    {
        let w = img.width();
        let h = img.height();
        let raw = img.as_raw().clone();
        let ru_blocks = tokio::task::spawn_blocking(move || detect_winrt_cyrillic_blocks(&raw, w, h))
            .await
            .unwrap_or_default();
        blocks = filter_out_cyrillic_overlaps(blocks, &ru_blocks);
    }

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
    let blocks = recognize_blocks(img, engine, source_lang, "ru", onnx_use_gpu, onnx_models_dir).await?;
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

        tokio::task::spawn_blocking(move || run_winrt_ocr_blocks(&raw, width, height, &s_lang, &t_lang)).await?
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

    let mut ru_blocks: Vec<OcrBlock> = Vec::new();
    if target_lang == "ru" && source_lang != "ru" {
        if let Ok(ru_lang) = Language::CreateLanguage(&HSTRING::from("ru-RU")) {
            if let Ok(ru_engine) = OcrEngine::TryCreateFromLanguage(&ru_lang) {
                if let Ok(ru_op) = ru_engine.RecognizeAsync(&bitmap) {
                    if let Ok(ru_res) = ru_op.get() {
                        let fw = final_w.max(1) as f32;
                        let fh = final_h.max(1) as f32;
                        let px = 16.0 * (fw / width.max(1) as f32);
                        let py = 16.0 * (fh / height.max(1) as f32);
                        ru_blocks = extract_winrt_blocks_from_result(&ru_res, fw, fh, px, py)
                            .into_iter()
                            .filter(|b| is_cyrillic_text(&b.text))
                            .collect();
                    }
                }
            }
        }
    }

    let fw = final_w.max(1) as f32;
    let fh = final_h.max(1) as f32;
    let pad_x = 16.0 * (fw / width.max(1) as f32);
    let pad_y = 16.0 * (fh / height.max(1) as f32);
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
    use ort::ep;
    use ort::session::Session;
    use ort::value::Tensor;
    use parking_lot::Mutex;
    use std::path::Path;
    use std::sync::OnceLock;

    struct PpOcrPipeline {
        det_session: Session,
        rec_session: Session,
        keys: Vec<String>,
        use_gpu: bool,
        variant: String,
    }

    static PIPELINE: OnceLock<Mutex<Option<PpOcrPipeline>>> = OnceLock::new();

    fn get_or_init_pipeline(
        use_gpu: bool,
        models_dir: &str,
        variant: &str,
    ) -> Result<&'static Mutex<Option<PpOcrPipeline>>> {
        let lock = PIPELINE.get_or_init(|| Mutex::new(None));
        let mut guard = lock.lock();
        let needs_init = match &*guard {
            Some(p) => p.use_gpu != use_gpu || p.variant != variant,
            None => true,
        };

        if needs_init {
            let det_path = Path::new(models_dir).join("det.onnx");
            let rec_path = Path::new(models_dir).join("rec.onnx");
            let keys_path = Path::new(models_dir).join("ppocr_keys.txt");

            if !det_path.exists() || !rec_path.exists() || !keys_path.exists() {
                return Err(anyhow::anyhow!(
                    "Neural OCR models ({variant}) not installed. Download them in Capture & OCR."
                ));
            }

            let env = ort::init().build().map_err(|e| anyhow::anyhow!("{e}"))?;

            let build_session = |path: &Path| -> Result<Session> {
                let builder = Session::builder(&env).map_err(|e| anyhow::anyhow!("{e}"))?;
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
            };

            let det_session = build_session(&det_path).context("Load det.onnx")?;
            let rec_session = build_session(&rec_path).context("Load rec.onnx")?;
            let keys_raw = std::fs::read_to_string(&keys_path).context("Read ppocr_keys.txt")?;
            let mut keys = vec!["blank".to_string()];
            for line in keys_raw.lines() {
                keys.push(line.to_string());
            }
            keys.push(" ".to_string());

            *guard = Some(PpOcrPipeline {
                det_session,
                rec_session,
                keys,
                use_gpu,
                variant: variant.to_string(),
            });
        }
        drop(guard);
        Ok(lock)
    }

    pub fn run_blocks(
        img: &RgbaImage,
        use_gpu: bool,
        models_dir: &str,
        variant: &str,
    ) -> Result<Vec<OcrBlock>> {
        let lock = get_or_init_pipeline(use_gpu, models_dir, variant)?;
        let mut guard = lock.lock();
        let pipe = guard.as_mut().context("Pipeline uninitialized")?;

        let w = img.width();
        let h = img.height();
        let det_w = ((w + 31) / 32 * 32).max(32) as usize;
        let det_h = ((h + 31) / 32 * 32).max(32) as usize;

        let resized = DynamicImage::ImageRgba8(img.clone())
            .resize_exact(det_w as u32, det_h as u32, FilterType::Triangle)
            .to_rgb8();

        let mean = [0.485f32, 0.456, 0.406];
        let std = [0.229f32, 0.224, 0.225];
        let plane = det_h * det_w;
        let mut det_vec = vec![0.0f32; 3 * plane];

        for y in 0..det_h {
            for x in 0..det_w {
                let p = resized.get_pixel(x as u32, y as u32);
                let idx = y * det_w + x;
                det_vec[idx] = (p[0] as f32 / 255.0 - mean[0]) / std[0];
                det_vec[plane + idx] = (p[1] as f32 / 255.0 - mean[1]) / std[1];
                det_vec[2 * plane + idx] = (p[2] as f32 / 255.0 - mean[2]) / std[2];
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
        let map_h = shape[2] as usize;
        let map_w = shape[3] as usize;

        let mut bands: Vec<(usize, usize)> = Vec::new();
        let mut in_band = false;
        let mut band_top = 0usize;

        for y in 0..map_h {
            let mut row_has_text = false;
            for x in 0..map_w {
                if prob_data[y * map_w + x] > 0.3 {
                    row_has_text = true;
                    break;
                }
            }
            if row_has_text && !in_band {
                in_band = true;
                band_top = y;
            } else if !row_has_text && in_band {
                in_band = false;
                if y - band_top >= 6 {
                    bands.push((band_top, y));
                }
            }
        }
        if in_band && map_h - band_top >= 6 {
            bands.push((band_top, map_h));
        }

        if bands.is_empty() {
            return Ok(Vec::new());
        }

        // Split each horizontal band into X-clusters and refine Y-lines inside each cluster
        let mut boxes: Vec<(usize, usize, usize, usize)> = Vec::new();
        let mut push_refined_cluster = |xs: usize, xe: usize, by0: usize, by1: usize| {
            let mut y_start: Option<usize> = None;
            let mut empty_y = 0usize;
            let mut last_y = by0;
            for y in by0..by1 {
                let mut has_px = false;
                for x in xs..=xe.min(map_w - 1) {
                    if prob_data[y * map_w + x] > 0.3 {
                        has_px = true;
                        break;
                    }
                }
                if has_px {
                    if y_start.is_none() {
                        y_start = Some(y);
                    }
                    last_y = y + 1;
                    empty_y = 0;
                } else if let Some(ys) = y_start {
                    empty_y += 1;
                    if empty_y >= 4 {
                        if last_y > ys + 5 {
                            boxes.push((xs, ys, xe, last_y));
                        }
                        y_start = None;
                        empty_y = 0;
                    }
                }
            }
            if let Some(ys) = y_start {
                if last_y > ys + 5 {
                    boxes.push((xs, ys, xe, last_y));
                }
            }
        };

        for (by0, by1) in bands {
            let bh = (by1 - by0).max(8);
            let x_gap_limit = (bh * 2).clamp(24, 72);
            let mut x_start: Option<usize> = None;
            let mut empty_run = 0usize;
            let mut last_active_x = 0usize;

            for x in 0..map_w {
                let mut col_has_text = false;
                for y in by0..by1 {
                    if prob_data[y * map_w + x] > 0.3 {
                        col_has_text = true;
                        break;
                    }
                }
                if col_has_text {
                    if x_start.is_none() {
                        x_start = Some(x);
                    }
                    last_active_x = x;
                    empty_run = 0;
                } else if let Some(xs) = x_start {
                    empty_run += 1;
                    if empty_run >= x_gap_limit {
                        if last_active_x > xs + 6 {
                            push_refined_cluster(xs, last_active_x, by0, by1);
                        }
                        x_start = None;
                        empty_run = 0;
                    }
                }
            }
            if let Some(xs) = x_start {
                if last_active_x > xs + 6 {
                    push_refined_cluster(xs, last_active_x, by0, by1);
                }
            }
        }

        let mut blocks = Vec::new();
        let scale_x = w as f32 / map_w as f32;
        let scale_y = h as f32 / map_h as f32;

        for (bx0, by0, bx1, by1) in boxes {
            let x0 = ((bx0 as f32 * scale_x) - 5.0).max(0.0) as u32;
            let y0 = ((by0 as f32 * scale_y) - 5.0).max(0.0) as u32;
            let x1 = ((bx1 as f32 * scale_x) + 5.0).min(w as f32) as u32;
            let y1 = ((by1 as f32 * scale_y) + 5.0).min(h as f32) as u32;

            let cw = x1.saturating_sub(x0).max(8);
            let ch = y1.saturating_sub(y0).max(8);
            let cropped = image::imageops::crop_imm(img, x0, y0, cw, ch).to_image();

            let rec_h = 48usize;
            let rec_w = (((cw as f32 / ch as f32) * rec_h as f32).round() as usize).clamp(16, 1600);
            let rec_img = DynamicImage::ImageRgba8(cropped)
                .resize_exact(rec_w as u32, rec_h as u32, FilterType::Triangle)
                .to_rgb8();

            let rec_plane = rec_h * rec_w;
            let mut rec_vec = vec![0.0f32; 3 * rec_plane];
            for y in 0..rec_h {
                for x in 0..rec_w {
                    let p = rec_img.get_pixel(x as u32, y as u32);
                    let idx = y * rec_w + x;
                    rec_vec[idx] = (p[0] as f32 / 255.0 - 0.5) / 0.5;
                    rec_vec[rec_plane + idx] = (p[1] as f32 / 255.0 - 0.5) / 0.5;
                    rec_vec[2 * rec_plane + idx] = (p[2] as f32 / 255.0 - 0.5) / 0.5;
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
            let steps = lshape[1] as usize;
            let classes = lshape[2] as usize;

            let mut decoded = String::new();
            let mut prev_idx = 0usize;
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
                if best_idx != 0 && best_idx != prev_idx {
                    if let Some(ch_str) = pipe.keys.get(best_idx) {
                        decoded.push_str(ch_str);
                    }
                }
                prev_idx = best_idx;
            }
            let clean = decoded.trim();
            if !clean.is_empty() {
                let content_w = (w as f32 - 32.0).max(1.0);
                let content_h = (h as f32 - 32.0).max(1.0);
                blocks.push(OcrBlock {
                    text: clean.to_string(),
                    x_norm: ((x0 as f32 - 16.0) / content_w).clamp(0.0, 0.98),
                    y_norm: ((y0 as f32 - 16.0) / content_h).clamp(0.0, 0.98),
                    w_norm: (cw as f32 / content_w).clamp(0.01, 1.0),
                    h_norm: (ch as f32 / content_h).clamp(0.005, 1.0),
                });
            }
        }

        Ok(blocks)
    }
}
