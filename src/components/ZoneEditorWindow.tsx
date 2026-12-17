import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Eye,
  Maximize2,
  Move,
  Palette,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { AppConfig, Rect, TranslationZone } from "../types/config";
import { I18N } from "../i18n/translations";
import { TEXT_COLOR_PALETTE, VISUAL_PRESETS } from "../presets/visualPresets";
import { ToggleSwitch } from "./ToggleSwitch";
import { CustomSelect } from "./CustomSelect";

interface DragState {
  zoneId: string;
  target: "capture" | "output";
  mode: "move" | "resize";
  startX: number;
  startY: number;
  origRect: Rect;
}

const FONT_FAMILIES = [
  { label: "Plus Jakarta Sans", value: "'Plus Jakarta Sans', 'Segoe UI', sans-serif" },
  { label: "JetBrains Mono", value: "'JetBrains Mono', monospace" },
  { label: "Segoe UI", value: "'Segoe UI', sans-serif" },
  { label: "Georgia (Serif)", value: "Georgia, serif" },
  { label: "Impact (Bold)", value: "Impact, sans-serif" },
];

export function ZoneEditorWindow() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [statusDrag, setStatusDrag] = useState<{
    startX: number;
    startY: number;
    origXNorm: number;
    origYNorm: number;
  } | null>(null);
  const [showSample, setShowSample] = useState(true);
  const [editingStyleZoneId, setEditingStyleZoneId] = useState<string | null>(null);
  const [renamingZoneId, setRenamingZoneId] = useState<string | null>(null);

  useEffect(() => {
    const syncConfig = () => {
      invoke<AppConfig>("get_config").then(setConfig).catch(() => {});
    };
    syncConfig();
    const unlisten = listen<AppConfig>("config-updated", (e) => {
      setConfig(e.payload);
    });
    window.addEventListener("focus", syncConfig);
    return () => {
      unlisten.then((fn) => fn());
      window.removeEventListener("focus", syncConfig);
    };
  }, []);

  useEffect(() => {
    if (!statusDrag) return;
    const onMove = (e: MouseEvent) => {
      const dx = (e.clientX - statusDrag.startX) / Math.max(window.innerWidth, 1);
      const dy = (e.clientY - statusDrag.startY) / Math.max(window.innerHeight, 1);
      const nextX = Math.min(0.99, Math.max(0.02, statusDrag.origXNorm + dx));
      const nextY = Math.min(0.96, Math.max(0.02, statusDrag.origYNorm + dy));
      setConfig((prev) =>
        prev ? { ...prev, overlayStatusPos: { xNorm: nextX, yNorm: nextY } } : prev
      );
    };
    const onUp = () => {
      setStatusDrag(null);
      setConfig((prev) => {
        if (prev) {
          invoke("save_config", { newConfig: prev }).catch(() => {});
        }
        return prev;
      });
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [statusDrag]);

  useEffect(() => {
    if (!drag || !config) return;

    const onMove = (e: MouseEvent) => {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;

      setConfig((prev) => {
        if (!prev) return prev;
        const makeUpdated = (): Rect =>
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

        if (drag.zoneId === prev.fullScreenZone.id) {
          return {
            ...prev,
            fullScreenZone: { ...prev.fullScreenZone, outputRect: makeUpdated() },
          };
        }

        return {
          ...prev,
          zones: prev.zones.map((z) => {
            if (z.id !== drag.zoneId) return z;
            const updated = makeUpdated();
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
  const isRu = config.uiLanguage === "ru";

  const isFullScreenActive = config.fullScreenMode;

  const persistConfig = (next: AppConfig) => {
    setConfig(next);
    invoke("save_config", { newConfig: next }).catch(() => {});
  };

  const saveAndExit = async () => {
    await invoke("save_config", { newConfig: config });
    await invoke("close_zone_editor");
  };

  const updateZone = (id: string, patch: Partial<TranslationZone>) => {
    if (id === config.fullScreenZone.id) {
      const next: AppConfig = {
        ...config,
        fullScreenZone: { ...config.fullScreenZone, ...patch },
      };
      if (patch.enabled !== undefined || patch.outputMode !== undefined) {
        persistConfig(next);
      } else {
        setConfig(next);
      }
      return;
    }
    const next: AppConfig = {
      ...config,
      zones: config.zones.map((z) => (z.id === id ? { ...z, ...patch } : z)),
    };
    if (patch.enabled !== undefined || patch.outputMode !== undefined) {
      persistConfig(next);
    } else {
      setConfig(next);
    }
  };

  const toggleDedicatedFullScreen = () => {
    const next = !config.fullScreenMode;
    setRenamingZoneId(null);
    setEditingStyleZoneId(next ? config.fullScreenZone.id : null);
    persistConfig({ ...config, fullScreenMode: next });
  };

  const addNewZone = () => {
    if (config.fullScreenMode) return;
    const id = `zone-${Date.now()}`;
    const newZone: TranslationZone = {
      id,
      name: `Zone ${config.zones.filter((z) => !z.fullScreen).length + 1}`,
      enabled: true,
      fullScreen: false,
      preserveLayout: true,
      adaptiveFontSize: true,
      captureRect: { x: 240, y: 240, width: 520, height: 120 },
      outputMode: "separate",
      outputRect: { x: 240, y: 110, width: 520, height: 110 },
      visual: { ...VISUAL_PRESETS[0].style },
    };
    persistConfig({ ...config, zones: [...config.zones, newZone] });
  };

  const removeZone = (id: string) => {
    if (editingStyleZoneId === id) setEditingStyleZoneId(null);
    persistConfig({ ...config, zones: config.zones.filter((z) => z.id !== id) });
  };

  const visibleZones = config.fullScreenMode
    ? [{ ...config.fullScreenZone, fullScreen: true, enabled: true }]
    : config.zones.filter((z) => z.enabled && !z.fullScreen);
  const editingZone = visibleZones.find((z) => z.id === editingStyleZoneId) || null;

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] text-white select-none">
      {/* Top Floating Toolbar */}
      <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-white/15 shadow-2xl backdrop-blur-xl max-w-[96vw] flex-wrap justify-center">
        <div className="mr-1">
          <div className="text-xs font-bold text-cyan-300">{t.editor.title}</div>
          <div className="text-[11px] text-slate-300">{t.editor.hint}</div>
        </div>

        <button
          onClick={toggleDedicatedFullScreen}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
            isFullScreenActive
              ? "bg-cyan-500/25 border-cyan-400 text-cyan-200 shadow-[0_0_14px_rgba(0,240,255,0.25)]"
              : "bg-white/5 border-white/15 text-slate-200 hover:bg-white/10"
          }`}
        >
          <Maximize2 className="w-3.5 h-3.5" />
          {isRu ? "Весь экран" : "Full Screen"}
        </button>

        <label className="flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
          <ToggleSwitch checked={showSample} onChange={setShowSample} size="sm" />
          <span>{isRu ? "Пример текста" : "Sample Text"}</span>
        </label>

        {!isFullScreenActive && (
          <button
            onClick={addNewZone}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium transition"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.zones.addZone}
          </button>
        )}
        <button
          onClick={saveAndExit}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 hover:brightness-110 text-xs font-semibold text-white shadow-lg transition"
        >
          <Check className="w-3.5 h-3.5" />
          {t.editor.saveAndClose}
        </button>
        {!isFullScreenActive && config.zones.filter((z) => !z.fullScreen).length > 0 && (
          <div className="w-full flex items-center justify-center gap-1.5 flex-wrap pt-1 border-t border-white/10">
            {config.zones
              .filter((z) => !z.fullScreen)
              .map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => updateZone(z.id, { enabled: !z.enabled })}
                  title={
                    z.enabled
                      ? isRu ? "Нажмите, чтобы выключить зону" : "Click to disable zone"
                      : isRu ? "Нажмите, чтобы включить зону" : "Click to enable zone"
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                    z.enabled
                      ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-100 hover:bg-emerald-500/25"
                      : "bg-rose-500/10 border-rose-500/35 text-rose-200/80 hover:bg-rose-500/20"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      z.enabled
                        ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                        : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.85)]"
                    }`}
                  />
                  <span className="truncate max-w-[140px]">
                    {z.name || (isRu ? "Без названия" : "Untitled")}
                  </span>
                </button>
              ))}
          </div>
        )}
      </div>

      {/* No Active Zones Warning */}
      {visibleZones.length === 0 && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-medium shadow-lg backdrop-blur-xl">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          <span>
            {isRu
              ? "Внимание: у вас нет активных зон перевода. Нажмите «Добавить зону» или «Весь экран»."
              : "Warning: You have no active translation zones. Click Add Zone or Full Screen."}
          </span>
        </div>
      )}

      {/* Full In-Editor Style Inspector */}
      {editingZone && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[720px] max-w-[95vw] p-4 rounded-2xl bg-[#0C111E]/95 border border-cyan-400/40 shadow-2xl backdrop-blur-xl space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <Palette className="w-4 h-4 text-cyan-300 shrink-0" />
              {editingZone.fullScreen ? (
                <span className="text-xs font-bold text-cyan-300">
                  {isRu ? "Стиль: Весь экран" : "Style: Full Screen"}
                </span>
              ) : (
                <>
                  <span className="text-xs font-bold text-cyan-300 shrink-0">
                    {isRu ? "Зона:" : "Zone:"}
                  </span>
                  <input
                    type="text"
                    value={editingZone.name}
                    onChange={(e) => updateZone(editingZone.id, { name: e.target.value })}
                    placeholder={isRu ? "Название зоны" : "Zone name"}
                    className="bg-black/50 border border-white/20 focus:border-cyan-400 rounded-lg px-2.5 py-1 text-xs font-semibold text-white outline-none w-48 transition"
                  />
                </>
              )}
            </div>
            <button
              onClick={() => setEditingStyleZoneId(null)}
              className="text-[11px] px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 font-medium"
            >
              {isRu ? "Закрыть" : "Close"}
            </button>
          </div>

          {/* Row 1: Preset, Font Family, Weight, Alignment */}
          <div className="grid grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[10px] opacity-65 mb-1">
                {t.zones.visualPreset}
              </label>
              <CustomSelect
                theme={config.uiTheme}
                size="sm"
                direction="up"
                value={editingZone.visual.presetId}
                onChange={(val) => {
                  const found = VISUAL_PRESETS.find((p) => p.id === val);
                  if (found) updateZone(editingZone.id, { visual: { ...found.style } });
                }}
                options={VISUAL_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
              />
            </div>

            <div>
              <label className="block text-[10px] opacity-65 mb-1">
                {isRu ? "Шрифт" : "Font"}
              </label>
              <CustomSelect
                theme={config.uiTheme}
                size="sm"
                direction="up"
                value={editingZone.visual.fontFamily}
                onChange={(val) =>
                  updateZone(editingZone.id, {
                    visual: { ...editingZone.visual, fontFamily: val },
                  })
                }
                options={FONT_FAMILIES.map((f) => ({ value: f.value, label: f.label }))}
              />
            </div>

            <div>
              <label className="block text-[10px] opacity-65 mb-1">
                {isRu ? "Жирность" : "Weight"}
              </label>
              <CustomSelect
                theme={config.uiTheme}
                size="sm"
                direction="up"
                value={String(editingZone.visual.fontWeight)}
                onChange={(val) =>
                  updateZone(editingZone.id, {
                    visual: { ...editingZone.visual, fontWeight: Number(val) },
                  })
                }
                options={[
                  { value: "400", label: isRu ? "Обычный (400)" : "Regular (400)" },
                  { value: "600", label: isRu ? "Полужирный (600)" : "SemiBold (600)" },
                  { value: "700", label: isRu ? "Жирный (700)" : "Bold (700)" },
                  { value: "800", label: isRu ? "Сверхжирный (800)" : "ExtraBold (800)" },
                ]}
              />
            </div>

            <div className={editingZone.preserveLayout ? "opacity-40 pointer-events-none" : ""}>
              <label className="block text-[10px] opacity-65 mb-1">
                {isRu ? "Выравнивание" : "Align"}
              </label>
              <div className="flex gap-1">
                {(
                  [
                    { id: "left" as const, icon: <AlignLeft className="w-3.5 h-3.5" /> },
                    { id: "center" as const, icon: <AlignCenter className="w-3.5 h-3.5" /> },
                    { id: "right" as const, icon: <AlignRight className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() =>
                      updateZone(editingZone.id, {
                        visual: { ...editingZone.visual, textAlign: a.id },
                      })
                    }
                    className={`flex-1 py-1.5 rounded-lg flex items-center justify-center border transition ${
                      editingZone.visual.textAlign === a.id
                        ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                        : "border-white/10 bg-black/30 opacity-65 hover:opacity-100"
                    }`}
                  >
                    {a.icon}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 2: All Sliders (Font Size, Outline, Shadow, Glow, Backdrop Opacity, Border Radius) */}
          <div className="grid grid-cols-6 gap-2.5">
            <div
              className={
                editingZone.preserveLayout && (editingZone.adaptiveFontSize ?? true)
                  ? "opacity-40 pointer-events-none"
                  : ""
              }
            >
              <label className="block text-[10px] opacity-65 mb-1">
                {isRu ? "Размер" : "Size"}:{" "}
                {editingZone.preserveLayout && (editingZone.adaptiveFontSize ?? true)
                  ? isRu ? "Авто" : "Auto"
                  : `${editingZone.visual.fontSize}px`}
              </label>
              <input
                type="range"
                min={12}
                max={42}
                disabled={editingZone.preserveLayout && (editingZone.adaptiveFontSize ?? true)}
                value={editingZone.visual.fontSize}
                onChange={(e) =>
                  updateZone(editingZone.id, {
                    visual: { ...editingZone.visual, fontSize: Number(e.target.value) },
                  })
                }
                className="w-full accent-cyan-400 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-[10px] opacity-65 mb-1">
                {isRu ? "Обводка" : "Outline"}: {editingZone.visual.outlineWidth}px
              </label>
              <input
                type="range"
                min={0}
                max={4}
                step={0.2}
                value={editingZone.visual.outlineWidth}
                onChange={(e) =>
                  updateZone(editingZone.id, {
                    visual: { ...editingZone.visual, outlineWidth: Number(e.target.value) },
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[10px] opacity-65 mb-1">
                {isRu ? "Тень" : "Shadow"}: {editingZone.visual.shadowBlur}px
              </label>
              <input
                type="range"
                min={0}
                max={24}
                value={editingZone.visual.shadowBlur}
                onChange={(e) =>
                  updateZone(editingZone.id, {
                    visual: { ...editingZone.visual, shadowBlur: Number(e.target.value) },
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[10px] opacity-65 mb-1">
                {isRu ? "Свечение" : "Glow"}: {Math.round(editingZone.visual.glowIntensity * 100)}%
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={editingZone.visual.glowIntensity}
                onChange={(e) =>
                  updateZone(editingZone.id, {
                    visual: { ...editingZone.visual, glowIntensity: Number(e.target.value) },
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[10px] opacity-65 mb-1">
                {isRu ? "Фон" : "Backdrop"}: {Math.round(editingZone.visual.backdropOpacity * 100)}%
              </label>
              <input
                type="range"
                min={0}
                max={0.85}
                step={0.05}
                value={editingZone.visual.backdropOpacity}
                onChange={(e) =>
                  updateZone(editingZone.id, {
                    visual: { ...editingZone.visual, backdropOpacity: Number(e.target.value) },
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[10px] opacity-65 mb-1">
                {isRu ? "Скругление" : "Radius"}: {editingZone.visual.borderRadius}px
              </label>
              <input
                type="range"
                min={0}
                max={24}
                value={editingZone.visual.borderRadius}
                onChange={(e) =>
                  updateZone(editingZone.id, {
                    visual: { ...editingZone.visual, borderRadius: Number(e.target.value) },
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          {/* Row 3: Color Swatches & Toggles */}
          <div className="flex items-center justify-between gap-3 flex-wrap pt-1 border-t border-white/10">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] opacity-65 mr-1">
                {isRu ? "Цвет:" : "Color:"}
              </span>
              {TEXT_COLOR_PALETTE.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={isRu ? c.labelRu : c.labelEn}
                  onClick={() =>
                    updateZone(editingZone.id, {
                      visual: { ...editingZone.visual, textColor: c.hex },
                    })
                  }
                  style={{ backgroundColor: c.hex }}
                  className={`w-5 h-5 rounded-full border-2 transition ${
                    editingZone.visual.textColor.toLowerCase() === c.hex.toLowerCase()
                      ? "border-cyan-400 scale-110 shadow-[0_0_8px_rgba(0,240,255,0.6)]"
                      : "border-white/25 hover:scale-105"
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-4 text-[11px]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <ToggleSwitch
                  size="sm"
                  checked={editingZone.visual.animation === "none"}
                  onChange={(noAnim) =>
                    updateZone(editingZone.id, {
                      visual: {
                        ...editingZone.visual,
                        animation: noAnim ? "none" : "fade",
                      },
                    })
                  }
                />
                <span>{isRu ? "Без анимации" : "Instant"}</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer">
                <ToggleSwitch
                  size="sm"
                  checked={editingZone.preserveLayout}
                  onChange={(val) =>
                    updateZone(editingZone.id, { preserveLayout: val })
                  }
                />
                <span>{isRu ? "На своих местах" : "Spatial"}</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer">
                <ToggleSwitch
                  size="sm"
                  checked={editingZone.adaptiveFontSize ?? true}
                  onChange={(val) =>
                    updateZone(editingZone.id, { adaptiveFontSize: val })
                  }
                />
                <span>{isRu ? "Авто-размер" : "Auto-Size"}</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Only Enabled Zones are rendered */}
      {visibleZones.map((zone) => {
        const v = zone.visual;
        const glowShadow =
          v.glowIntensity > 0
            ? `0 0 ${Math.round(14 * v.glowIntensity)}px ${v.glowColor}`
            : "";
        const textShadow = [
          `0 2px ${v.shadowBlur}px rgba(0,0,0,0.92)`,
          glowShadow,
        ]
          .filter(Boolean)
          .join(", ");

        return (
          <div key={zone.id}>
            {/* Capture Box (Cyan) */}
            <div
              onMouseDown={(e) => {
                if (zone.fullScreen) return;
                setDrag({
                  zoneId: zone.id,
                  target: "capture",
                  mode: "move",
                  startX: e.clientX,
                  startY: e.clientY,
                  origRect: zone.captureRect,
                });
              }}
              style={{
                left: zone.fullScreen ? 8 : zone.captureRect.x,
                top: zone.fullScreen ? 8 : zone.captureRect.y,
                width: zone.fullScreen ? window.innerWidth - 16 : zone.captureRect.width,
                height: zone.fullScreen ? window.innerHeight - 16 : zone.captureRect.height,
              }}
              className={`fixed border-2 border-cyan-400 bg-cyan-400/10 rounded-lg shadow-[0_0_20px_rgba(0,240,255,0.2)] ${
                zone.fullScreen ? "cursor-default" : "cursor-move"
              }`}
            >
              <div className="flex items-center justify-between px-2.5 py-1 bg-cyan-500/90 text-slate-950 text-[11px] font-bold rounded-t-md gap-2">
                <span className="flex items-center gap-1.5 min-w-0">
                  <Move className="w-3 h-3 shrink-0" />
                  {renamingZoneId === zone.id ? (
                    <input
                      type="text"
                      autoFocus
                      value={zone.name}
                      onMouseDown={(e) => e.stopPropagation()}
                      onChange={(e) => updateZone(zone.id, { name: e.target.value })}
                      onBlur={() => setRenamingZoneId(null)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === "Escape") {
                          setRenamingZoneId(null);
                        }
                      }}
                      className="bg-white/90 text-slate-950 px-1.5 py-0.5 rounded text-[11px] font-bold outline-none w-36"
                    />
                  ) : (
                    <span
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setRenamingZoneId(zone.id);
                      }}
                      title={isRu ? "Двойной клик для переименования" : "Double-click to rename"}
                      className="truncate cursor-text"
                    >
                      {zone.name || (isRu ? "Без названия" : "Untitled")}
                    </span>
                  )}
                  <span className="shrink-0 opacity-80">
                    · {zone.fullScreen ? (isRu ? "Весь экран" : "Full Screen") : t.editor.captureBox}
                  </span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!zone.fullScreen && (
                    <button
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={() =>
                        setRenamingZoneId(renamingZoneId === zone.id ? null : zone.id)
                      }
                      title={isRu ? "Переименовать зону" : "Rename zone"}
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950/20 hover:bg-slate-950/35"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      setEditingStyleZoneId(editingStyleZoneId === zone.id ? null : zone.id)
                    }
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950/20 hover:bg-slate-950/35"
                  >
                    <Palette className="w-3 h-3" />
                    {isRu ? "Стиль" : "Style"}
                  </button>
                  {!zone.fullScreen && (
                    <button
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={() => removeZone(zone.id)}
                      className="hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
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
            {zone.outputMode === "separate" && (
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
                className="fixed z-20 border-2 border-violet-400 bg-violet-500/15 rounded-lg cursor-move shadow-[0_0_20px_rgba(157,78,221,0.25)] flex flex-col"
              >
                <div className="flex items-center justify-between px-2.5 py-1 bg-violet-500/90 text-white text-[11px] font-bold rounded-t-md shrink-0">
                  <span className="flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    {zone.name} · {t.editor.outputBox}
                  </span>
                  <button
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      setEditingStyleZoneId(editingStyleZoneId === zone.id ? null : zone.id)
                    }
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/25 hover:bg-black/40 text-[10px]"
                  >
                    <Palette className="w-3 h-3" />
                    {isRu ? "Стиль" : "Style"}
                  </button>
                </div>

                {showSample && (
                  <div className="flex-1 flex items-center justify-center px-3 overflow-hidden pointer-events-none">
                    <div
                      style={{
                        width: "100%",
                        padding: v.backdropOpacity > 0 ? "6px 12px" : "2px 4px",
                        borderRadius: v.borderRadius,
                        backgroundColor:
                          v.backdropOpacity > 0
                            ? `rgba(8, 11, 18, ${v.backdropOpacity})`
                            : "transparent",
                        fontFamily: v.fontFamily,
                        fontSize: `${v.fontSize}px`,
                        fontWeight: v.fontWeight,
                        color: v.textColor,
                        textAlign: v.textAlign,
                        WebkitTextStroke:
                          v.outlineWidth > 0
                            ? `${v.outlineWidth}px ${v.outlineColor}`
                            : undefined,
                        paintOrder: "stroke fill",
                        textShadow,
                      }}
                    >
                      {t.zones.previewText}
                    </div>
                  </div>
                )}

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
        );
      })}

      {/* Draggable Overlay Status Indicator */}
      {config.showOverlayStatus && (() => {
        const statusPos = config.overlayStatusPos ?? { xNorm: 0.985, yNorm: 0.935 };
        const statusTx = statusPos.xNorm > 0.65 ? "-100%" : statusPos.xNorm < 0.35 ? "0%" : "-50%";
        const statusTy = statusPos.yNorm > 0.65 ? "-100%" : statusPos.yNorm < 0.35 ? "0%" : "-50%";
        return (
          <div
            onMouseDown={(e) => {
              e.stopPropagation();
              setStatusDrag({
                startX: e.clientX,
                startY: e.clientY,
                origXNorm: statusPos.xNorm,
                origYNorm: statusPos.yNorm,
              });
            }}
            style={{
              left: `${(statusPos.xNorm * 100).toFixed(2)}%`,
              top: `${(statusPos.yNorm * 100).toFixed(2)}%`,
              transform: `translate(${statusTx}, ${statusTy})`,
            }}
            title={
              isRu
                ? "Перетащите, чтобы изменить позицию статус-бара"
                : "Drag to reposition the overlay status pill"
            }
            className="fixed z-40 flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/85 border border-emerald-400/50 hover:border-emerald-300 backdrop-blur-md shadow-[0_0_16px_rgba(16,185,129,0.25)] cursor-move select-none transition-colors"
          >
            <Move className="w-3 h-3 text-emerald-300 shrink-0" />
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <span className="text-[11px] font-medium text-white/95 tracking-wide whitespace-nowrap">
              {isRu ? "Статус перевода · перетащите" : "Translation status · drag"}
            </span>
          </div>
        );
      })()}
    </div>
  );
}
