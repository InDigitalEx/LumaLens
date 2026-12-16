import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AnimatePresence, motion } from "framer-motion";
import { AppConfig, ZoneTranslationPayload } from "../types/config";

interface TimedTranslation extends ZoneTranslationPayload {
  updatedAt: number;
}

export function OverlayWindow() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [texts, setTexts] = useState<Record<string, TimedTranslation>>({});

  useEffect(() => {
    invoke<AppConfig>("get_config").then(setConfig).catch(() => {});

    const unlistenCfg = listen<AppConfig>("config-updated", (e) => {
      setConfig(e.payload);
    });

    const unlistenTr = listen<ZoneTranslationPayload>("translation-update", (e) => {
      setTexts((prev) => ({
        ...prev,
        [e.payload.zoneId]: { ...e.payload, updatedAt: Date.now() },
      }));
    });

    return () => {
      unlistenCfg.then((fn) => fn());
      unlistenTr.then((fn) => fn());
    };
  }, []);

  // Auto-hide stale subtitles after N seconds
  useEffect(() => {
    if (!config || config.autoHideSeconds <= 0) return;
    const timer = setInterval(() => {
      const now = Date.now();
      const ttlMs = config.autoHideSeconds * 1000;
      setTexts((prev) => {
        let changed = false;
        const next: Record<string, TimedTranslation> = {};
        for (const [k, val] of Object.entries(prev)) {
          if (val.translatedText && now - val.updatedAt > ttlMs) {
            changed = true;
            next[k] = { ...val, translatedText: "" };
          } else {
            next[k] = val;
          }
        }
        return changed ? next : prev;
      });
    }, 500);
    return () => clearInterval(timer);
  }, [config]);

  if (!config || !config.overlayVisible) {
    return null;
  }

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden">
      {config.zones
        .filter((z) => z.enabled)
        .map((zone) => {
          const payload = texts[zone.id];
          const translated = payload?.translatedText?.trim();
          const rect =
            zone.outputMode === "in_place" && !zone.fullScreen
              ? zone.captureRect
              : zone.outputRect;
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

          const variants =
            v.animation === "slide"
              ? {
                  initial: { opacity: 0, y: 10, scale: 0.98 },
                  animate: { opacity: 1, y: 0, scale: 1 },
                  exit: { opacity: 0, y: -6, scale: 0.98 },
                }
              : v.animation === "typeglow"
                ? {
                    initial: { opacity: 0, filter: "blur(4px)" },
                    animate: { opacity: 1, filter: "blur(0px)" },
                    exit: { opacity: 0, filter: "blur(4px)" },
                  }
                : v.animation === "none"
                  ? {
                      initial: { opacity: 1 },
                      animate: { opacity: 1 },
                      exit: { opacity: 0 },
                    }
                  : {
                      initial: { opacity: 0 },
                      animate: { opacity: 1 },
                      exit: { opacity: 0 },
                    };

          return (
            <div
              key={zone.id}
              style={{
                position: "fixed",
                left: rect.x,
                top: rect.y,
                width: rect.width,
                height: rect.height,
                display: "flex",
                alignItems: "center",
                justifyContent:
                  v.textAlign === "center"
                    ? "center"
                    : v.textAlign === "right"
                      ? "flex-end"
                      : "flex-start",
              }}
            >
              <AnimatePresence mode="wait">
                {translated && (
                  <motion.div
                    key={translated}
                    initial={variants.initial}
                    animate={variants.animate}
                    exit={variants.exit}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    style={{
                      width: "100%",
                      padding: v.backdropOpacity > 0 ? "8px 14px" : "2px 4px",
                      borderRadius: v.borderRadius,
                      backgroundColor:
                        v.backdropOpacity > 0
                          ? `rgba(8, 11, 18, ${v.backdropOpacity})`
                          : "transparent",
                      backdropFilter:
                        v.backdropBlur > 0 ? `blur(${v.backdropBlur}px)` : "none",
                      fontFamily: v.fontFamily,
                      fontSize: `${v.fontSize}px`,
                      fontWeight: v.fontWeight,
                      color: v.textColor,
                      textAlign: v.textAlign,
                      lineHeight: 1.32,
                      WebkitTextStroke:
                        v.outlineWidth > 0
                          ? `${v.outlineWidth}px ${v.outlineColor}`
                          : undefined,
                      paintOrder: "stroke fill",
                      textShadow,
                    }}
                  >
                    {translated}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
    </div>
  );
}
