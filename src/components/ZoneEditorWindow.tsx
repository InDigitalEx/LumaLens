import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AlertTriangle, Check, Eye, Maximize2, Move, Plus, Trash2 } from "lucide-react";
import { AppConfig, Rect, TranslationZone } from "../types/config";
import { I18N } from "../i18n/translations";
import { VISUAL_PRESETS } from "../presets/visualPresets";

interface DragState {
  zoneId: string;
  target: "capture" | "output";
  mode: "move" | "resize";
  startX: number;
  startY: number;
  origRect: Rect;
}

export function ZoneEditorWindow() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  useEffect(() => {
    invoke<AppConfig>("get_config").then(setConfig).catch(() => {});
    const unlisten = listen<AppConfig>("config-updated", (e) => {
      setConfig(e.payload);
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    if (!drag || !config) return;

    const onMove = (e: MouseEvent) => {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;

      setConfig((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          zones: prev.zones.map((z) => {
            if (z.id !== drag.zoneId) return z;
            const updated: Rect =
              drag.mode === "move"
                ? {
                    ...drag.origRect,
                    x: Math.max(0, drag.origRect.x + dx),
                    y: Math.max(0, drag.origRect.y + dy),
                  }
                : {
                    ...drag.origRect,
                    width: Math.max(120, drag.origRect.width + dx),
                    height: Math.max(48, drag.origRect.height + dy),
                  };

            return drag.target === "capture"
              ? { ...z, fullScreen: false, captureRect: updated }
              : { ...z, outputRect: updated };
          }),
        };
      });
    };

    const onUp = () => setDrag(null);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [drag, config]);

  if (!config) return null;
  const t = I18N[config.uiLanguage] || I18N.ru;
  const isRu = config.uiLanguage === "ru" || config.uiLanguage === "uk";

  const saveAndExit = async () => {
    await invoke("save_config", { newConfig: config });
    await invoke("close_zone_editor");
  };

  const addNewZone = () => {
    const id = `zone-${Date.now()}`;
    const newZone: TranslationZone = {
      id,
      name: `Zone ${config.zones.length + 1}`,
      enabled: true,
      fullScreen: false,
      captureRect: { x: 240, y: 240, width: 520, height: 120 },
      outputMode: "separate",
      outputRect: { x: 240, y: 110, width: 520, height: 110 },
      visual: { ...VISUAL_PRESETS[0].style },
    };
    setConfig({ ...config, zones: [...config.zones, newZone] });
  };

  const toggleFullScreenZone = (id: string) => {
    setConfig({
      ...config,
      zones: config.zones.map((z) =>
        z.id === id
          ? {
              ...z,
              fullScreen: !z.fullScreen,
              captureRect: !z.fullScreen
                ? { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }
                : { x: 360, y: 820, width: 1200, height: 150 },
            }
          : z
      ),
    });
  };

  const removeZone = (id: string) => {
    setConfig({ ...config, zones: config.zones.filter((z) => z.id !== id) });
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] text-white select-none">
      {/* Top Floating Toolbar */}
      <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 px-5 py-3 rounded-2xl bg-slate-900/90 border border-white/15 shadow-2xl backdrop-blur-xl">
        <div>
          <div className="text-sm font-semibold text-cyan-300">{t.editor.title}</div>
          <div className="text-xs text-slate-300">{t.editor.hint}</div>
        </div>
        <button
          onClick={addNewZone}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium transition"
        >
          <Plus className="w-3.5 h-3.5" />
          {t.zones.addZone}
        </button>
        <button
          onClick={saveAndExit}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 hover:brightness-110 text-xs font-semibold text-white shadow-lg transition"
        >
          <Check className="w-3.5 h-3.5" />
          {t.editor.saveAndClose}
        </button>
      </div>

      {/* No Active Zones Warning */}
      {config.zones.filter((z) => z.enabled).length === 0 && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-medium shadow-lg backdrop-blur-xl">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          <span>
            {isRu
              ? "Внимание: у вас нет активных зон перевода. Нажмите «Добавить зону», чтобы создать новую."
              : "Warning: You have no active translation zones. Click Add Zone to create one."}
          </span>
        </div>
      )}

      {/* Zones */}
      {config.zones.map((zone) => (
        <div key={zone.id}>
          {/* Capture Box (Cyan) */}
          <div
            onMouseDown={(e) =>
              setDrag({
                zoneId: zone.id,
                target: "capture",
                mode: "move",
                startX: e.clientX,
                startY: e.clientY,
                origRect: zone.captureRect,
              })
            }
            style={{
              left: zone.fullScreen ? 8 : zone.captureRect.x,
              top: zone.fullScreen ? 8 : zone.captureRect.y,
              width: zone.fullScreen ? window.innerWidth - 16 : zone.captureRect.width,
              height: zone.fullScreen ? window.innerHeight - 16 : zone.captureRect.height,
            }}
            className="fixed border-2 border-cyan-400 bg-cyan-400/10 rounded-lg cursor-move shadow-[0_0_20px_rgba(0,240,255,0.2)]"
          >
            <div className="flex items-center justify-between px-2.5 py-1 bg-cyan-500/90 text-slate-950 text-[11px] font-bold rounded-t-md">
              <span className="flex items-center gap-1.5">
                <Move className="w-3 h-3" />
                {zone.name} · {zone.fullScreen ? (isRu ? "Весь экран" : "Full Screen") : t.editor.captureBox}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => toggleFullScreenZone(zone.id)}
                  title={isRu ? "Переключить на весь экран" : "Toggle Full Screen"}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950/20 hover:bg-slate-950/35"
                >
                  <Maximize2 className="w-3 h-3" />
                  {isRu ? "Весь экран" : "Full"}
                </button>
                <button
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => removeZone(zone.id)}
                  className="hover:text-red-700"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {!zone.fullScreen && (
              <div
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDrag({
                    zoneId: zone.id,
                    target: "capture",
                    mode: "resize",
                    startX: e.clientX,
                    startY: e.clientY,
                    origRect: zone.captureRect,
                  });
                }}
                className="absolute right-0 bottom-0 w-4 h-4 bg-cyan-400 rounded-tl cursor-nwse-resize"
              />
            )}
          </div>

          {/* Output Box (Violet) */}
          {(zone.outputMode === "separate" || zone.fullScreen) && (
            <div
              onMouseDown={(e) =>
                setDrag({
                  zoneId: zone.id,
                  target: "output",
                  mode: "move",
                  startX: e.clientX,
                  startY: e.clientY,
                  origRect: zone.outputRect,
                })
              }
              style={{
                left: zone.outputRect.x,
                top: zone.outputRect.y,
                width: zone.outputRect.width,
                height: zone.outputRect.height,
              }}
              className="fixed z-20 border-2 border-violet-400 bg-violet-500/15 rounded-lg cursor-move shadow-[0_0_20px_rgba(157,78,221,0.25)]"
            >
              <div className="flex items-center gap-1 px-2.5 py-1 bg-violet-500/90 text-white text-[11px] font-bold rounded-t-md">
                <Eye className="w-3 h-3" />
                {zone.name} · {t.editor.outputBox}
              </div>
              <div
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDrag({
                    zoneId: zone.id,
                    target: "output",
                    mode: "resize",
                    startX: e.clientX,
                    startY: e.clientY,
                    origRect: zone.outputRect,
                  });
                }}
                className="absolute right-0 bottom-0 w-4 h-4 bg-violet-400 rounded-tl cursor-nwse-resize"
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
