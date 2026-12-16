use anyhow::Result;
use image::RgbaImage;
use serde::Serialize;
use std::path::Path;
use tauri::{AppHandle, Emitter};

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

pub fn check_models(models_dir: &str) -> ModelsStatus {
    let dir = Path::new(models_dir);
    let required = ["det.onnx", "rec.onnx", "ppocr_keys.txt"];
    let mut missing = Vec::new();
    for f in required {
        if !dir.join(f).exists() {
            missing.push(f.to_string());
        }
    }
    ModelsStatus {
        installed: missing.is_empty(),
        models_dir: models_dir.to_string(),
        missing_files: missing,
    }
}

pub async fn download_ppocr_models(app: &AppHandle, models_dir: &str) -> Result<()> {
    let dir = Path::new(models_dir);
    std::fs::create_dir_all(dir)?;

    let files = [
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
    ];

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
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
            status: "PP-OCRv4 ready!".into(),
        },
    );

    Ok(())
}

/// Recognizes text using strictly the user-selected engine (no silent fallback).
pub async fn recognize_text(
    img: &RgbaImage,
    engine: &str,
    source_lang: &str,
    onnx_use_gpu: bool,
    onnx_models_dir: &str,
) -> Result<String> {
    match engine {
        "onnx_directml" => recognize_onnx_directml(img, onnx_use_gpu, onnx_models_dir).await,
        _ => recognize_windows_ocr(img, source_lang).await,
    }
}

async fn recognize_windows_ocr(img: &RgbaImage, source_lang: &str) -> Result<String> {
    #[cfg(target_os = "windows")]
    {
        let width = img.width();
        let height = img.height();
        let raw = img.as_raw().clone();
        let lang = source_lang.to_string();

        tokio::task::spawn_blocking(move || run_winrt_ocr(&raw, width, height, &lang)).await?
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (img, source_lang);
        Ok(String::new())
    }
}

#[cfg(target_os = "windows")]
fn run_winrt_ocr(rgba: &[u8], width: u32, height: u32, source_lang: &str) -> Result<String> {
    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::Streams::DataWriter;

    if width == 0 || height == 0 || rgba.len() != (width * height * 4) as usize {
        return Err(anyhow::anyhow!("Invalid capture dimensions: {}x{}", width, height));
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

    // Create standalone DataWriter (no stream) so DetachBuffer() returns the full pixel buffer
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
    let mut joined = String::new();
    if let Ok(lines) = result.Lines() {
        let count = lines.Size().unwrap_or(0);
        for i in 0..count {
            if let Ok(line) = lines.GetAt(i) {
                if let Ok(ltext) = line.Text() {
                    let s = ltext.to_string_lossy();
                    let trimmed = s.trim();
                    if !trimmed.is_empty() {
                        if !joined.is_empty() {
                            joined.push(' ');
                        }
                        joined.push_str(trimmed);
                    }
                }
            }
        }
    }
    if joined.is_empty() {
        joined = result.Text()?.to_string_lossy();
    }
    let normalized: String = joined.split_whitespace().collect::<Vec<_>>().join(" ");
    Ok(normalized)
}

async fn recognize_onnx_directml(
    img: &RgbaImage,
    use_gpu: bool,
    models_dir: &str,
) -> Result<String> {
    #[cfg(feature = "onnx-directml")]
    {
        let cloned = img.clone();
        let dir = models_dir.to_string();
        return tokio::task::spawn_blocking(move || run_ppocr_v4(&cloned, use_gpu, &dir)).await?;
    }

    #[cfg(not(feature = "onnx-directml"))]
    {
        let _ = (img, use_gpu, models_dir);
        Err(anyhow::anyhow!(
            "Binary compiled without `onnx-directml` feature"
        ))
    }
}

#[cfg(feature = "onnx-directml")]
mod ppocr {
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
    }

    static PIPELINE: OnceLock<Mutex<Option<PpOcrPipeline>>> = OnceLock::new();

    fn get_or_init_pipeline(
        use_gpu: bool,
        models_dir: &str,
    ) -> Result<&'static Mutex<Option<PpOcrPipeline>>> {
        let lock = PIPELINE.get_or_init(|| Mutex::new(None));
        let mut guard = lock.lock();
        let needs_init = match &*guard {
            Some(p) => p.use_gpu != use_gpu,
            None => true,
        };

        if needs_init {
            let det_path = Path::new(models_dir).join("det.onnx");
            let rec_path = Path::new(models_dir).join("rec.onnx");
            let keys_path = Path::new(models_dir).join("ppocr_keys.txt");

            if !det_path.exists() || !rec_path.exists() || !keys_path.exists() {
                return Err(anyhow::anyhow!(
                    "PP-OCRv4 models not installed. Click Download in Capture & OCR."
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
            });
        }
        drop(guard);
        Ok(lock)
    }

    pub fn run(img: &RgbaImage, use_gpu: bool, models_dir: &str) -> Result<String> {
        let lock = get_or_init_pipeline(use_gpu, models_dir)?;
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

        let mut bands: Vec<(usize, usize, usize, usize)> = Vec::new();
        let mut in_band = false;
        let mut band_top = 0usize;
        let mut band_left = map_w;
        let mut band_right = 0usize;

        for y in 0..map_h {
            let mut row_has_text = false;
            for x in 0..map_w {
                if prob_data[y * map_w + x] > 0.3 {
                    row_has_text = true;
                    band_left = band_left.min(x);
                    band_right = band_right.max(x);
                }
            }
            if row_has_text && !in_band {
                in_band = true;
                band_top = y;
            } else if !row_has_text && in_band {
                in_band = false;
                if y - band_top >= 6 && band_right > band_left + 6 {
                    bands.push((band_left, band_top, band_right, y));
                }
                band_left = map_w;
                band_right = 0;
            }
        }
        if in_band && map_h - band_top >= 6 && band_right > band_left + 6 {
            bands.push((band_left, band_top, band_right, map_h));
        }

        if bands.is_empty() {
            return Ok(String::new());
        }

        let mut lines = Vec::new();
        let scale_x = w as f32 / map_w as f32;
        let scale_y = h as f32 / map_h as f32;

        for (bx0, by0, bx1, by1) in bands {
            let x0 = ((bx0 as f32 * scale_x) - 4.0).max(0.0) as u32;
            let y0 = ((by0 as f32 * scale_y) - 4.0).max(0.0) as u32;
            let x1 = ((bx1 as f32 * scale_x) + 4.0).min(w as f32) as u32;
            let y1 = ((by1 as f32 * scale_y) + 4.0).min(h as f32) as u32;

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
                lines.push(clean.to_string());
            }
        }

        Ok(lines.join(" "))
    }
}

#[cfg(feature = "onnx-directml")]
fn run_ppocr_v4(img: &RgbaImage, use_gpu: bool, models_dir: &str) -> Result<String> {
    ppocr::run(img, use_gpu, models_dir)
}
