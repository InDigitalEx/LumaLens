import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Info } from "lucide-react";

export function InfoTooltip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; flip: boolean }>({
    top: 0,
    left: 0,
    flip: false,
  });
  const ref = useRef<HTMLSpanElement | null>(null);

  const handleEnter = () => {
    if (ref.current) {
      const r = ref.current.getBoundingClientRect();
      const flip = r.top < 150;
      const halfWidth = 136; // w-64 (256px) + safe margin
      const clampedLeft = Math.min(
        Math.max(r.left + r.width / 2, halfWidth),
        window.innerWidth - halfWidth
      );
      const safeTop = flip
        ? Math.min(r.bottom + 8, window.innerHeight - 130)
        : Math.max(r.top - 8, 120);
      setCoords({
        top: safeTop,
        left: clampedLeft,
        flip,
      });
    }
    setOpen(true);
  };

  return (
    <span
      ref={ref}
      className="relative inline-flex items-center ml-1.5 align-middle"
      onMouseEnter={handleEnter}
      onMouseLeave={() => setOpen(false)}
    >
      <span className="w-4 h-4 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 inline-flex items-center justify-center cursor-help hover:bg-cyan-500/30 transition">
        <Info className="w-2.5 h-2.5" />
      </span>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: coords.flip ? -4 : 4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: coords.flip ? -4 : 4, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              style={{
                position: "fixed",
                top: coords.top,
                left: coords.left,
                transform: coords.flip ? "translate(-50%, 0)" : "translate(-50%, -100%)",
                zIndex: 9999,
              }}
              className="w-64 p-3 rounded-xl bg-[#0D1320]/95 border border-cyan-400/40 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-xl text-[11px] leading-relaxed text-slate-200 pointer-events-none"
            >
              {text}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </span>
  );
}
