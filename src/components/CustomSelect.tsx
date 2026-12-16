import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { UiTheme } from "../types/config";

export interface SelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  theme?: UiTheme;
  size?: "sm" | "md";
  direction?: "down" | "up";
  className?: string;
}

const THEME_STYLES: Record<
  UiTheme,
  {
    trigger: string;
    triggerOpen: string;
    menu: string;
    itemHover: string;
    itemActive: string;
    check: string;
  }
> = {
  glass: {
    trigger:
      "bg-[#0B101D]/90 border-white/15 hover:border-cyan-400/45 text-slate-100 rounded-xl",
    triggerOpen: "border-cyan-400/70 ring-1 ring-cyan-400/30",
    menu: "bg-[#0B101D] border border-white/20 rounded-xl shadow-[0_16px_44px_rgba(0,0,0,0.8)]",
    itemHover: "hover:bg-white/10 text-slate-200",
    itemActive: "bg-cyan-500/20 text-cyan-200 font-semibold",
    check: "text-cyan-300",
  },
  cyber: {
    trigger:
      "bg-[#070B13] border-cyan-500/35 hover:border-cyan-400 text-cyan-50 rounded-lg",
    triggerOpen:
      "border-[#00F0FF] shadow-[0_0_14px_rgba(0,240,255,0.2)]",
    menu: "bg-[#070B13] border border-cyan-500/50 rounded-lg shadow-[0_16px_44px_rgba(0,240,255,0.18)]",
    itemHover: "hover:bg-cyan-500/15 text-cyan-100",
    itemActive: "bg-[#00F0FF]/20 text-[#00F0FF] font-semibold",
    check: "text-[#00F0FF]",
  },
  fluent: {
    trigger:
      "bg-[#18181D] border-zinc-700/80 hover:border-indigo-400/60 text-zinc-100 rounded-xl",
    triggerOpen: "border-indigo-400 ring-1 ring-indigo-500/30",
    menu: "bg-[#1A1A20] border border-zinc-600 rounded-xl shadow-[0_16px_40px_rgba(0,0,0,0.75)]",
    itemHover: "hover:bg-zinc-800 text-zinc-200",
    itemActive: "bg-indigo-500/25 text-indigo-200 font-semibold",
    check: "text-indigo-400",
  },
};

export function CustomSelect({
  value,
  options,
  onChange,
  theme = "glass",
  size = "md",
  direction = "down",
  className = "",
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    openUp: boolean;
  }>({ left: 0, width: 200, top: 0, openUp: false });

  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const st = THEME_STYLES[theme] || THEME_STYLES.glass;
  const selected = options.find((o) => o.value === value) || options[0];

  const updatePosition = () => {
    if (!rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = direction === "up" || (spaceBelow < 220 && rect.top > spaceBelow);
    setCoords({
      left: rect.left,
      width: rect.width,
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      openUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTrigger = rootRef.current?.contains(target);
      const inMenu = menuRef.current?.contains(target);
      if (!inTrigger && !inMenu) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScrollOrResize = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      updatePosition();
    };

    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, direction]);

  const pad = size === "sm" ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs";

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => {
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
        className={`w-full flex items-center justify-between gap-2 border outline-none transition text-left ${pad} ${
          st.trigger
        } ${open ? st.triggerOpen : ""}`}
      >
        <span className="truncate">{selected?.label ?? value}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                initial={{ opacity: 0, y: coords.openUp ? 6 : -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUp ? 6 : -6, scale: 0.98 }}
                transition={{ duration: 0.12 }}
                style={{
                  position: "fixed",
                  left: coords.left,
                  width: coords.width,
                  top: coords.top,
                  bottom: coords.bottom,
                  zIndex: 9999,
                }}
                className={`p-1 max-h-60 overflow-y-auto ${st.menu}`}
              >
                {options.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition ${
                        size === "sm" ? "text-[11px]" : "text-xs"
                      } ${isSelected ? st.itemActive : st.itemHover}`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <Check className={`w-3.5 h-3.5 shrink-0 ${st.check}`} />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
