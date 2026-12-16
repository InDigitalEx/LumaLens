use crate::AppState;
use tauri::{
    image::Image,
    menu::{IconMenuItem, Menu},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};

struct TrayLabels {
    auto_on: &'static str,
    auto_off: &'static str,
    zone_editor: &'static str,
    settings: &'static str,
    quit: &'static str,
}

fn labels_for(lang: &str) -> TrayLabels {
    match lang {
        "ru" => TrayLabels {
            auto_on: "Автоперевод: ВКЛ",
            auto_off: "Автоперевод: ВЫКЛ",
            zone_editor: "Редактор зон",
            settings: "Настройки",
            quit: "Выйти из LumaLens",
        },
        "de" => TrayLabels {
            auto_on: "Auto-Übersetzung: EIN",
            auto_off: "Auto-Übersetzung: AUS",
            zone_editor: "Zonen-Editor",
            settings: "Einstellungen",
            quit: "LumaLens beenden",
        },
        _ => TrayLabels {
            auto_on: "Auto-Translate: ON",
            auto_off: "Auto-Translate: OFF",
            zone_editor: "Zone Editor",
            settings: "Settings",
            quit: "Quit LumaLens",
        },
    }
}

fn build_tray_menu(
    app: &AppHandle,
    lang: &str,
    auto_active: bool,
    _overlay_visible: bool,
) -> tauri::Result<Menu<tauri::Wry>> {
    let l = labels_for(lang);
    let icon_power = Image::from_bytes(include_bytes!("../icons/tray-menu-power.png")).ok();
    let icon_zones = Image::from_bytes(include_bytes!("../icons/tray-menu-zones.png")).ok();
    let icon_settings = Image::from_bytes(include_bytes!("../icons/tray-menu-settings.png")).ok();
    let icon_quit = Image::from_bytes(include_bytes!("../icons/tray-menu-quit.png")).ok();

    let toggle_auto = IconMenuItem::with_id(
        app,
        "toggle_auto",
        if auto_active { l.auto_on } else { l.auto_off },
        true,
        icon_power,
        None::<&str>,
    )?;
    let zone_editor = IconMenuItem::with_id(
        app,
        "zone_editor",
        l.zone_editor,
        true,
        icon_zones,
        None::<&str>,
    )?;
    let open_settings = IconMenuItem::with_id(
        app,
        "open_settings",
        l.settings,
        true,
        icon_settings,
        None::<&str>,
    )?;
    let quit = IconMenuItem::with_id(
        app,
        "quit",
        l.quit,
        true,
        icon_quit,
        None::<&str>,
    )?;

    Menu::with_items(
        app,
        &[
            &toggle_auto,
            &zone_editor,
            &open_settings,
            &quit,
        ],
    )
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let state = app.state::<AppState>();
    let (lang, auto_active, overlay_vis) = {
        let cfg = state.config.read();
        (
            cfg.ui_language.clone(),
            cfg.auto_translate_active,
            cfg.overlay_visible,
        )
    };

    let menu = build_tray_menu(app, &lang, auto_active, overlay_vis)?;

    let icon_bytes: &[u8] = if auto_active {
        include_bytes!("../icons/tray-active.png")
    } else {
        include_bytes!("../icons/tray-paused.png")
    };
    let icon = Image::from_bytes(icon_bytes)?;

    TrayIconBuilder::with_id("main-tray")
        .icon(icon)
        .tooltip("LumaLens")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "toggle_auto" => {
                let state = app.state::<AppState>();
                let (new_val, lang) = {
                    let mut cfg = state.config.write();
                    let next = !cfg.auto_translate_active;
                    cfg.auto_translate_active = next;
                    cfg.overlay_visible = next;
                    let _ = crate::config::save_config(&cfg);
                    (next, cfg.ui_language.clone())
                };
                crate::set_overlay_visibility(app, new_val);
                update_tray_state(app, &lang, new_val, new_val);
                let _ = app.emit("config-updated", state.config.read().clone());
            }
            "zone_editor" => {
                crate::open_zone_editor_internal(app);
            }
            "open_settings" => {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("main") {
                    if win.is_visible().unwrap_or(false) {
                        let _ = win.hide();
                    } else {
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                }
            }
        })
        .build(app)?;

    Ok(())
}

pub fn update_tray_state(app: &AppHandle, lang: &str, active: bool, overlay_visible: bool) {
    if let Some(tray) = app.tray_by_id("main-tray") {
        let bytes: &[u8] = if active {
            include_bytes!("../icons/tray-active.png")
        } else {
            include_bytes!("../icons/tray-paused.png")
        };
        if let Ok(img) = Image::from_bytes(bytes) {
            let _ = tray.set_icon(Some(img));
        }
        if let Ok(menu) = build_tray_menu(app, lang, active, overlay_visible) {
            let _ = tray.set_menu(Some(menu));
        }
    }
}
