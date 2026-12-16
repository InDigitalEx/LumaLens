import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AnimatePresence, motion, MotionStyle } from "framer-motion";
import { AppConfig, ZoneTranslationPayload } from "../types/config";

interface TimedTranslation extends ZoneTranslationPayload {
  updatedAt: number;
}

export function OverlayWindow() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [texts, setTexts] = useState<Record<string, TimedTranslation>>({});
  const [peeking, setPeeking] = useState(false);

  useEffect(() => {
    invoke<AppConfig>("get_config").then(setConfig).catch(() => {});

    const unlistenCfg = listen<AppConfig>("config-updated", (e) => {
      setConfig(e.payload);
    });

    const unlistenPeek = listen<boolean>("overlay-peek", (e) => {
      setPeeking(e.payload);
    });

    const unlistenTr = listen<ZoneTranslationPayload>("translation-update", (e) => {
      setTexts((prev) => ({
        ...prev,
        [e.payload.zoneId]: { ...e.payload, updatedAt: Date.now() },
      }));
    });

    return () => {
      unlistenCfg.then((fn) => fn());
      unlistenPeek.then((fn) => fn());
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
            next[k] = { ...val, translatedText: "", blocks: [] };
          } else {
            next[k] = val;
          }
        }
        return changed ? next : prev;
      });
    }, 500);
    return () => clearInterval(timer);
  }, [config]);

  if (!config || (!config.overlayVisible && !peeking)) {
    return null;
  }

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden">
      {(config.fullScreenMode
        ? [config.fullScreenZone]
        : config.zones.filter((z) => z.enabled && !z.fullScreen)
      ).map((zone) => {
          const payload = texts[zone.id];
          const translated = payload?.translatedText?.trim();
          const blocks = payload?.blocks || [];
          const useSpatial = zone.preserveLayout && blocks.length > 0;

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

          const commonTextStyle: React.CSSProperties = {
            padding: v.backdropOpacity > 0 ? "6px 12px" : "2px 4px",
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
            lineHeight: 1.3,
            WebkitTextStroke:
              v.outlineWidth > 0
                ? `${v.outlineWidth}px ${v.outlineColor}`
                : undefined,
            paintOrder: "stroke fill",
            textShadow,
          };

          if (useSpatial) {
            const spatialBounds: React.CSSProperties = zone.fullScreen
              ? { position: "fixed", left: 0, top: 0, width: "100vw", height: "100vh", overflow: "hidden" }
              : {
                  position: "fixed",
                  left: rect.x,
                  top: rect.y,
                  width: rect.width,
                  height: rect.height,
                  overflow: "hidden",
                };

            return (
              <div key={zone.id} style={spatialBounds}>
                {blocks.map((blk, i) => {
                  const clampedX = Math.min(Math.max(blk.xNorm, 0), 0.95);
                  const clampedY = Math.min(Math.max(blk.yNorm, 0), 0.95);
                  const availW = Math.max(5, (1 - clampedX) * 100);
                  const containerH = zone.fullScreen ? window.innerHeight : rect.height;
                  const blockFontSize =
                    (zone.adaptiveFontSize ?? true) && blk.hNorm > 0
                      ? Math.min(54, Math.max(11, Math.round(blk.hNorm * containerH * 0.78)))
                      : v.fontSize;
                  return (
                    <div
                      key={`${clampedX.toFixed(2)}-${clampedY.toFixed(2)}-${i}`}
                      style={{
                        ...commonTextStyle,
                        fontSize: `${blockFontSize}px`,
                        position: "absolute",
                        left: `${(clampedX * 100).toFixed(1)}%`,
                        top: `${(clampedY * 100).toFixed(1)}%`,
                        maxWidth: `${availW.toFixed(1)}%`,
                        boxSizing: "border-box",
                        wordBreak: "break-word",
                        textAlign: "left",
                      }}
                    >
                      {blk.text}
                    </div>
                  );
                })}
              </div>
            );
          }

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
                overflow: "hidden",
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
              {v.animation === "none" ? (
                translated ? (
                  <div style={{ ...commonTextStyle, width: "100%" }}>
                    {translated}
                  </div>
                ) : null
              ) : (
                <AnimatePresence mode="wait">
                  {translated && (
                    <motion.div
                      key={translated}
                      initial={variants.initial}
                      animate={variants.animate}
                      exit={variants.exit}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      style={{ ...(commonTextStyle as MotionStyle), width: "100%" }}
                    >
                      {translated}
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </div>
          );
        })}
    </div>
  );
}
