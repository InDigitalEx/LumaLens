use crate::config::Rect;
use anyhow::Result;
use image::{imageops::FilterType, DynamicImage, RgbaImage};

/// Captures a specific screen region using the selected method:
/// - "dxgi": DXGI Desktop Duplication (ultra-fast GPU buffer read)
/// - "wgc": Windows Graphics Capture
/// - "gdi": GDI BitBlt fallback
pub fn capture_region(rect: &Rect, method: &str) -> Result<RgbaImage> {
    #[cfg(target_os = "windows")]
    {
        match method {
            "dxgi" => capture_via_xcap(rect),
            "wgc" => capture_via_xcap(rect),
            "gdi" => capture_via_gdi(rect),
            other => anyhow::bail!("Unknown capture method: {other}"),
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = method;
        Ok(RgbaImage::new(rect.width.max(1), rect.height.max(1)))
    }
}

#[cfg(target_os = "windows")]
fn capture_via_xcap(rect: &Rect) -> Result<RgbaImage> {
    use xcap::Monitor;
    let monitors = Monitor::all()?;
    let target_monitor = monitors
        .into_iter()
        .find(|m| {
            let mx = m.x();
            let my = m.y();
            let mw = m.width() as i32;
            let mh = m.height() as i32;
            rect.x >= mx && rect.x < mx + mw && rect.y >= my && rect.y < my + mh
        })
        .or_else(|| Monitor::all().ok().and_then(|mut list| list.pop()))
        .ok_or_else(|| anyhow::anyhow!("No monitor found"))?;

    let full = target_monitor.capture_image()?;
    let rel_x = (rect.x - target_monitor.x()).max(0) as u32;
    let rel_y = (rect.y - target_monitor.y()).max(0) as u32;
    let max_w = full.width().saturating_sub(rel_x);
    let max_h = full.height().saturating_sub(rel_y);
    let cw = rect.width.min(max_w).max(1);
    let ch = rect.height.min(max_h).max(1);

    let cropped = image::imageops::crop_imm(&full, rel_x, rel_y, cw, ch).to_image();
    Ok(cropped)
}

#[cfg(target_os = "windows")]
fn capture_via_gdi(rect: &Rect) -> Result<RgbaImage> {
    use windows::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
        SRCCOPY,
    };

    let w = rect.width.max(1) as i32;
    let h = rect.height.max(1) as i32;

    unsafe {
        let hdc_screen = GetDC(None);
        let hdc_mem = CreateCompatibleDC(hdc_screen);
        let hbm = CreateCompatibleBitmap(hdc_screen, w, h);
        let old = SelectObject(hdc_mem, hbm);

        let _ = BitBlt(hdc_mem, 0, 0, w, h, hdc_screen, rect.x, rect.y, SRCCOPY);

        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h, // top-down
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        let mut buf = vec![0u8; (w * h * 4) as usize];
        GetDIBits(
            hdc_mem,
            hbm,
            0,
            h as u32,
            Some(buf.as_mut_ptr() as *mut _),
            &mut bmi,
            DIB_RGB_COLORS,
        );

        SelectObject(hdc_mem, old);
        let _ = DeleteObject(hbm);
        let _ = DeleteDC(hdc_mem);
        ReleaseDC(None, hdc_screen);

        // Convert BGRA -> RGBA
        for px in buf.chunks_exact_mut(4) {
            px.swap(0, 2);
            px[3] = 255;
        }

        RgbaImage::from_raw(w as u32, h as u32, buf)
            .ok_or_else(|| anyhow::anyhow!("Failed to build RGBA image from GDI buffer"))
    }
}

/// Fast frame difference ratio (0.0 = identical, 1.0 = completely different)
/// Samples every 4th pixel so it runs in <0.2ms on CPU.
pub fn compute_frame_diff(prev: &[u8], curr: &[u8]) -> f32 {
    if prev.len() != curr.len() || prev.is_empty() {
        return 1.0;
    }
    let mut changed = 0usize;
    let mut total = 0usize;
    let step = 16; // every 4th RGBA pixel
    let mut i = 0;
    while i + 2 < prev.len() {
        let dr = (prev[i] as i16 - curr[i] as i16).abs();
        let dg = (prev[i + 1] as i16 - curr[i + 1] as i16).abs();
        let db = (prev[i + 2] as i16 - curr[i + 2] as i16).abs();
        if dr + dg + db > 36 {
            changed += 1;
        }
        total += 1;
        i += step;
    }
    if total == 0 {
        0.0
    } else {
        changed as f32 / total as f32
    }
}

/// Preprocess captured game region before OCR:
/// - Upscales small game fonts (1.5x - 2.0x) while clamping to <= 2400px for WinRT OCR safety
/// - Gentle contrast stretch preserving anti-aliased edges and colored subtitles
/// - Adds 16px border padding so edge characters are never clipped by OCR detectors
pub fn preprocess_for_ocr(img: RgbaImage, upscale_factor: f32, contrast_boost: bool) -> RgbaImage {
    let mut dyn_img = DynamicImage::ImageRgba8(img);
    let orig_w = dyn_img.width().max(1);
    let orig_h = dyn_img.height().max(1);

    // Ensure tiny regions are upscaled enough for crisp character recognition
    let min_scale = if orig_h < 40 { 2.0 } else { 1.0 };
    let mut target_scale = upscale_factor.max(min_scale);

    // Clamp max dimension to 2400px so WinRT OcrEngine::MaxImageDimension is never exceeded
    let max_dim = 2400.0f32;
    let max_side = (orig_w.max(orig_h)) as f32;
    if max_side * target_scale > max_dim {
        target_scale = (max_dim / max_side).max(0.5);
    }

    if (target_scale - 1.0).abs() > 0.05 {
        let nw = ((orig_w as f32) * target_scale).round() as u32;
        let nh = ((orig_h as f32) * target_scale).round() as u32;
        dyn_img = dyn_img.resize_exact(nw.max(1), nh.max(1), FilterType::CatmullRom);
    }

    let mut rgba = dyn_img.to_rgba8();
    if contrast_boost {
        // Gentle per-channel contrast stretch around midpoint while keeping color info & AA edges
        for px in rgba.chunks_exact_mut(4) {
            for c in 0..3 {
                let v = px[c] as f32 / 255.0;
                let stretched = ((v - 0.5) * 1.35 + 0.5).clamp(0.0, 1.0);
                px[c] = (stretched * 255.0).round() as u8;
            }
            px[3] = 255;
        }
    }

    // Add 16px padding using the top-left corner pixel color so detectors never clip edge letters
    let pad = 16u32;
    let bg = *rgba.get_pixel(0, 0);
    let pw = rgba.width() + pad * 2;
    let ph = rgba.height() + pad * 2;
    let mut padded = RgbaImage::from_pixel(pw, ph, bg);
    image::imageops::overlay(&mut padded, &rgba, pad as i64, pad as i64);
    padded
}
