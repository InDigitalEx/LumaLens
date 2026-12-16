import { motion } from "framer-motion";

export function ToggleSwitch({
  checked,
  onChange,
  size = "md",
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  size?: "sm" | "md";
}) {
  const dims =
    size === "sm"
      ? { track: "w-8 h-4", knob: "w-3 h-3", x: 16 }
      : { track: "w-10 h-5", knob: "w-3.5 h-3.5", x: 20 };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex items-center rounded-full p-0.5 transition-colors border shrink-0 ${
        dims.track
      } ${
        checked
          ? "bg-cyan-500/35 border-cyan-400 shadow-[0_0_10px_rgba(0,240,255,0.28)]"
          : "bg-white/10 border-white/15 hover:border-white/30"
      }`}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
        animate={{ x: checked ? dims.x : 0 }}
        className={`rounded-full shadow-sm ${dims.knob} ${
          checked ? "bg-cyan-300" : "bg-slate-400"
        }`}
      />
    </button>
  );
}
