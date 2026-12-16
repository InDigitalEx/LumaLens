mod capture;
mod config;
mod ocr;
mod translator;
mod tray;
mod worker;

use config::AppConfig;
use ocr::ModelsStatus;
use parking_lot::RwLock;
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

pub struct AppState {
    pub config: RwLock<AppConfig>,
    pub config_gen: AtomicU64,
}

#[tauri::command]
fn get_config(state: tauri::State<AppState>) -> AppConfig {
    state.config.read().clone()
}

#[tauri::command]
fn save_config(app: AppHandle, state: tauri::State<AppState>, new_config: AppConfig) -> Result<(), String> {
    let auto_active = new_config.auto_translate_active;
    let overlay_vis = new_config.overlay_visible;
    let auto_start = new_config.auto_start;
    {
        let mut guard = state.config.write();
        *guard = new_config.clone();
    }
    state.config_gen.fetch_add(1, Ordering::Relaxed);
    config::save_config(&new_config).map_err(|e| e.to_string())?;
    sync_autostart(&app, auto_start);
    tray::update_tray_state(&app, &new_config.ui_language, auto_active, overlay_vis);
    set_overlay_visibility(&app, overlay_vis);
    register_hotkeys(&app, &new_config);
    let _ = app.emit("config-updated", new_config);
    Ok(())
}

#[tauri::command]
fn toggle_overlay(app: AppHandle) -> bool {
    toggle_overlay_internal(&app)
}

#[tauri::command]
fn translate_now(app: AppHandle) {
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        worker::translate_all_zones_once(&handle).await;
    });
}

#[tauri::command]
fn test_overlay(app: AppHandle, state: tauri::State<AppState>) {
    set_overlay_visibility(&app, true);
    let cfg = state.config.read().clone();
    let active_zones: Vec<&config::TranslationZone> = if cfg.full_screen_mode { vec![&cfg.full_screen_zone] } else { cfg.zones.iter().filter(|z| z.enabled && !z.full_screen).collect() };
    for zone in active_zones {
        let _ = app.emit(
            "translation-update",
            worker::ZoneTranslationPayload {
                zone_id: zone.id.clone(),
                original_text: "LumaLens Overlay Test".into(),
                translated_text: format!("LumaLens: Оверлей работает ({})", zone.name),
                blocks: vec![],
                latency_ms: 1,
            },
        );
    }
}

#[tauri::command]
fn preview_zone_style(app: AppHandle, zone_id: String, sample_text: String) {
    set_overlay_visibility(&app, true);
    let _ = app.emit(
        "translation-update",
        worker::ZoneTranslationPayload {
            zone_id,
            original_text: "Preview".into(),
            translated_text: sample_text,
            blocks: vec![],
            latency_ms: 1,
        },
    );
}

#[tauri::command]
fn clear_translation_cache() {
    translator::clear_cache();
}

#[tauri::command]
fn reset_config(app: AppHandle, state: tauri::State<AppState>) -> Result<AppConfig, String> {
    let def = AppConfig::default();
    {
        let mut guard = state.config.write();
        *guard = def.clone();
    }
    state.config_gen.fetch_add(1, Ordering::Relaxed);
    config::save_config(&def).map_err(|e| e.to_string())?;
    sync_autostart(&app, def.auto_start);
    tray::update_tray_state(&app, &def.ui_language, def.auto_translate_active, def.overlay_visible);
    set_overlay_visibility(&app, def.overlay_visible);
    register_hotkeys(&app, &def);
    let _ = app.emit("config-updated", def.clone());
    Ok(def)
}

#[tauri::command]
fn check_ppocr_models(models_dir: String, variant: Option<String>) -> ModelsStatus {
    ocr::check_models(&models_dir, variant.as_deref())
}

#[tauri::command]
async fn download_ppocr_models(
    app: AppHandle,
    models_dir: String,
    variant: Option<String>,
) -> Result<ModelsStatus, String> {
    ocr::download_ppocr_models(&app, &models_dir, variant.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    Ok(ocr::check_models(&models_dir, variant.as_deref()))
}

#[tauri::command]
fn open_zone_editor(app: AppHandle) {
    open_zone_editor_internal(&app);
}

#[tauri::command]
fn close_zone_editor(app: AppHandle) {
    if let Some(editor) = app.get_webview_window("zone-editor") {
        let _ = editor.hide();
    }
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.show();
    }
}

#[tauri::command]
async fn test_translation(state: tauri::State<'_, AppState>, text: String) -> Result<String, String> {
    let cfg = state.config.read().clone();
    translator::translate_text(&text, &cfg)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn hide_to_tray(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

fn sync_autostart(app: &AppHandle, enabled: bool) {
    let manager = app.autolaunch();
    if enabled {
        let _ = manager.enable();
    } else {
        let _ = manager.disable();
    }
}

pub fn toggle_overlay_internal(app: &AppHandle) -> bool {
    let state = app.state::<AppState>();
    let (next_state, lang) = {
        let mut cfg = state.config.write();
        let next = !cfg.auto_translate_active;
        cfg.auto_translate_active = next;
        cfg.overlay_visible = next;
        let _ = config::save_config(&cfg);
        (next, cfg.ui_language.clone())
    };
    set_overlay_visibility(app, next_state);
    tray::update_tray_state(app, &lang, next_state, next_state);
    let _ = app.emit("config-updated", state.config.read().clone());
    next_state
}

fn configure_overlay_window(win: &tauri::WebviewWindow) {
    if let Ok(Some(mon)) = win.current_monitor() {
        let pos = mon.position();
        let size = mon.size();
        let _ = win.set_position(PhysicalPosition::new(pos.x, pos.y));
        // Subtract 1px height on Windows so DWM doesn't promote the transparent window to exclusive fullscreen
        let _ = win.set_size(PhysicalSize::new(size.width, size.height.saturating_sub(1)));
    }
    let _ = win.set_ignore_cursor_events(true);

    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{
            GetWindowLongPtrW, SetWindowDisplayAffinity, SetWindowLongPtrW, GWL_EXSTYLE,
            WDA_EXCLUDEFROMCAPTURE, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
            WS_EX_TOPMOST, WS_EX_TRANSPARENT,
        };
        if let Ok(hwnd) = win.hwnd() {
            unsafe {
                let raw = HWND(hwnd.0 as _);
                let ex = GetWindowLongPtrW(raw, GWL_EXSTYLE);
                let flags = (WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE).0 as isize;
                SetWindowLongPtrW(raw, GWL_EXSTYLE, ex | flags);
                // Prevent screen capture (DXGI/WGC/GDI) from capturing LumaLens's own overlay text
                let _ = SetWindowDisplayAffinity(raw, WDA_EXCLUDEFROMCAPTURE);
            }
        }
    }
}

pub fn set_overlay_visibility(app: &AppHandle, visible: bool) {
    if let Some(overlay) = app.get_webview_window("overlay") {
        if visible {
            let _ = overlay.show();
            configure_overlay_window(&overlay);
        } else {
            let _ = overlay.hide();
        }
    }
}

pub fn open_zone_editor_internal(app: &AppHandle) {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.hide();
    }
    if let Some(editor) = app.get_webview_window("zone-editor") {
        let target_mon = app
            .get_webview_window("overlay")
            .and_then(|ov| ov.current_monitor().ok().flatten())
            .or_else(|| editor.current_monitor().ok().flatten());
        if let Some(mon) = target_mon {
            let pos = mon.position();
            let size = mon.size();
            let _ = editor.set_position(PhysicalPosition::new(pos.x, pos.y));
            let _ = editor.set_size(PhysicalSize::new(size.width, size.height.saturating_sub(1)));
        }
        let _ = editor.show();
        let _ = editor.set_focus();
    }
}

fn register_hotkeys(app: &AppHandle, cfg: &AppConfig) {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    let toggle_key = cfg.hotkeys.toggle_overlay.clone();
    let once_key = cfg.hotkeys.translate_once.clone();
    let hold_key = cfg.hotkeys.hold_to_peek.clone();
    let editor_key = cfg.hotkeys.open_zone_editor.clone();

    if !toggle_key.is_empty() {
        let _ = gs.on_shortcut(toggle_key.as_str(), |app, _, event| {
            if event.state == ShortcutState::Pressed {
                toggle_overlay_internal(app);
            }
        });
    }

    if !once_key.is_empty() {
        let _ = gs.on_shortcut(once_key.as_str(), |app, _, event| {
            if event.state == ShortcutState::Pressed {
                let handle = app.clone();
                tauri::async_runtime::spawn(async move {
                    worker::translate_all_zones_once(&handle).await;
                });
            }
        });
    }

    if !hold_key.is_empty() {
        let _ = gs.on_shortcut(hold_key.as_str(), |app, _, event| {
            match event.state {
                ShortcutState::Pressed => {
                    let _ = app.emit("overlay-peek", true);
                    set_overlay_visibility(app, true);
                    let handle = app.clone();
                    tauri::async_runtime::spawn(async move {
                        worker::translate_all_zones_once(&handle).await;
                    });
                }
                ShortcutState::Released => {
                    let _ = app.emit("overlay-peek", false);
                    let should_stay_visible = app.state::<AppState>().config.read().overlay_visible;
                    set_overlay_visibility(app, should_stay_visible);
                }
            }
        });
    }

    if !editor_key.is_empty() {
        let _ = gs.on_shortcut(editor_key.as_str(), |app, _, event| {
            if event.state == ShortcutState::Pressed {
                open_zone_editor_internal(app);
            }
        });
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_config = config::load_config();
    let launched_minimized = std::env::args().any(|a| a == "--minimized");

    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .manage(AppState {
            config: RwLock::new(initial_config.clone()),
            config_gen: AtomicU64::new(0),
        })
        .setup(move |app| {
            let handle = app.handle();
            tray::setup_tray(handle)?;
            sync_autostart(handle, initial_config.auto_start);

            if let Some(overlay) = handle.get_webview_window("overlay") {
                configure_overlay_window(&overlay);
                if !initial_config.overlay_visible {
                    let _ = overlay.hide();
                }
            }

            if initial_config.start_minimized || launched_minimized {
                if let Some(main_win) = handle.get_webview_window("main") {
                    let _ = main_win.hide();
                }
            }

            register_hotkeys(handle, &initial_config);
            worker::start_background_worker(handle.clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    let state = window.state::<AppState>();
                    if state.config.read().minimize_to_tray {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                } else if window.label() == "zone-editor" {
                    api.prevent_close();
                    let _ = window.hide();
                    if let Some(main_win) = window.app_handle().get_webview_window("main") {
                        let _ = main_win.show();
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            save_config,
            toggle_overlay,
            translate_now,
            test_overlay,
            preview_zone_style,
            clear_translation_cache,
            reset_config,
            check_ppocr_models,
            download_ppocr_models,
            open_zone_editor,
            close_zone_editor,
            test_translation,
            hide_to_tray,
            quit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LumaLens");
}
