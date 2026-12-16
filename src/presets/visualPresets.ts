import { TextVisualStyle, UiTheme } from "../types/config";

export interface VisualPreset {
  id: string;
  label: string;
  style: TextVisualStyle;
}

export const VISUAL_PRESETS: VisualPreset[] = [
  {
    id: "cinema-clean",
    label: "Cinema Clean (Без рамок)",
    style: {
      presetId: "cinema-clean",
      fontFamily: "Inter",
      fontSize: 24,
      fontWeight: 600,
      textColor: "#FFFFFF",
      outlineColor: "#000000",
      outlineWidth: 1.8,
      shadowBlur: 12,
      glowColor: "#00F0FF",
      glowIntensity: 0,
      backdropOpacity: 0,
      backdropBlur: 0,
      borderRadius: 12,
      textAlign: "center",
      animation: "fade",
    },
  },
  {
    id: "cyber-neon",
    label: "Cyber-HUD Neon",
    style: {
      presetId: "cyber-neon",
      fontFamily: "JetBrains Mono",
      fontSize: 18,
      fontWeight: 600,
      textColor: "#00F0FF",
      outlineColor: "#05070B",
      outlineWidth: 1.4,
      shadowBlur: 10,
      glowColor: "#00F0FF",
      glowIntensity: 0.65,
      backdropOpacity: 0.18,
      backdropBlur: 6,
      borderRadius: 8,
      textAlign: "left",
      animation: "slide",
    },
  },
  {
    id: "glass-pill",
    label: "Glassmorphism",
    style: {
      presetId: "glass-pill",
      fontFamily: "Inter",
      fontSize: 21,
      fontWeight: 500,
      textColor: "#F8FAFC",
      outlineColor: "#0F172A",
      outlineWidth: 0.8,
      shadowBlur: 8,
      glowColor: "#9D4EDD",
      glowIntensity: 0.2,
      backdropOpacity: 0.42,
      backdropBlur: 14,
      borderRadius: 16,
      textAlign: "center",
      animation: "fade",
    },
  },
  {
    id: "stealth-minimal",
    label: "Stealth Minimal",
    style: {
      presetId: "stealth-minimal",
      fontFamily: "Inter",
      fontSize: 20,
      fontWeight: 700,
      textColor: "#F1F5F9",
      outlineColor: "#000000",
      outlineWidth: 2.2,
      shadowBlur: 4,
      glowColor: "#FFFFFF",
      glowIntensity: 0,
      backdropOpacity: 0,
      backdropBlur: 0,
      borderRadius: 0,
      textAlign: "left",
      animation: "none",
    },
  },
  {
    id: "gold-rpg",
    label: "Gold RPG Lore",
    style: {
      presetId: "gold-rpg",
      fontFamily: "Georgia",
      fontSize: 23,
      fontWeight: 600,
      textColor: "#FFE08A",
      outlineColor: "#1A1205",
      outlineWidth: 1.6,
      shadowBlur: 14,
      glowColor: "#FFB703",
      glowIntensity: 0.35,
      backdropOpacity: 0,
      backdropBlur: 0,
      borderRadius: 10,
      textAlign: "center",
      animation: "typeglow",
    },
  },
];

export const UI_THEMES: Record<
  UiTheme,
  {
    name: string;
    shell: string;
    panel: string;
    accent: string;
    accentBg: string;
    border: string;
  }
> = {
  glass: {
    name: "Glassmorphism",
    shell: "bg-[#090C14]/85 backdrop-blur-2xl text-slate-100",
    panel: "bg-white/[0.04] border border-white/10 backdrop-blur-xl rounded-2xl",
    accent: "text-cyan-300",
    accentBg: "bg-gradient-to-r from-cyan-500 to-violet-500",
    border: "border-white/10",
  },
  cyber: {
    name: "Cyber-HUD",
    shell: "bg-[#06080D]/95 text-cyan-50",
    panel:
      "bg-[#0D131F]/90 border border-cyan-500/30 rounded-lg shadow-[0_0_20px_rgba(0,240,255,0.08)]",
    accent: "text-[#00F0FF]",
    accentBg: "bg-[#00F0FF] text-slate-950 font-semibold",
    border: "border-cyan-500/30",
  },
  fluent: {
    name: "Fluent Minimal",
    shell: "bg-[#18181B]/95 text-zinc-100",
    panel: "bg-zinc-900/80 border border-zinc-800 rounded-xl",
    accent: "text-indigo-400",
    accentBg: "bg-indigo-500 text-white",
    border: "border-zinc-800",
  },
};
