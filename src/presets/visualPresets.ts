import { TextVisualStyle, UiTheme } from "../types/config";

export interface VisualPreset {
  id: string;
  label: string;
  style: TextVisualStyle;
}

export const TEXT_COLOR_PALETTE: { labelRu: string; labelEn: string; hex: string }[] = [
  { labelRu: "Белый", labelEn: "White", hex: "#FFFFFF" },
  { labelRu: "Золотой", labelEn: "Gold", hex: "#FFE08A" },
  { labelRu: "Оранжевый", labelEn: "Orange", hex: "#FF9F43" },
  { labelRu: "Циан", labelEn: "Cyan", hex: "#00F0FF" },
  { labelRu: "Изумрудный", labelEn: "Emerald", hex: "#4ADE80" },
  { labelRu: "Розовый", labelEn: "Rose", hex: "#FB7185" },
  { labelRu: "Фиолетовый", labelEn: "Violet", hex: "#C084FC" },
  { labelRu: "Чёрный", labelEn: "Black", hex: "#0F172A" },
];

export const VISUAL_PRESETS: VisualPreset[] = [
  {
    id: "cinema-clean",
    label: "Cinema Clean (Без рамок)",
    style: {
      presetId: "cinema-clean",
      fontFamily: "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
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
      fontFamily: "'JetBrains Mono', monospace",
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
      fontFamily: "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
      fontSize: 21,
      fontWeight: 500,
      textColor: "#F8FAFC",
      outlineColor: "#0F172A",
      outlineWidth: 0.8,
      shadowBlur: 8,
      glowColor: "#9D4EDD",
      glowIntensity: 0.2,
      backdropOpacity: 0.48,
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
      fontFamily: "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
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
      fontFamily: "Georgia, serif",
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
  {
    id: "tactical-amber",
    label: "Tactical Amber HUD",
    style: {
      presetId: "tactical-amber",
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 19,
      fontWeight: 700,
      textColor: "#FF9F43",
      outlineColor: "#090602",
      outlineWidth: 1.6,
      shadowBlur: 8,
      glowColor: "#FF9F43",
      glowIntensity: 0.4,
      backdropOpacity: 0.3,
      backdropBlur: 4,
      borderRadius: 6,
      textAlign: "left",
      animation: "none",
    },
  },
  {
    id: "anime-sub",
    label: "Anime Subtitles",
    style: {
      presetId: "anime-sub",
      fontFamily: "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
      fontSize: 25,
      fontWeight: 700,
      textColor: "#FFFFFF",
      outlineColor: "#0B1120",
      outlineWidth: 2.6,
      shadowBlur: 12,
      glowColor: "#000000",
      glowIntensity: 0,
      backdropOpacity: 0,
      backdropBlur: 0,
      borderRadius: 8,
      textAlign: "center",
      animation: "none",
    },
  },
  {
    id: "emerald-matrix",
    label: "Emerald Terminal",
    style: {
      presetId: "emerald-matrix",
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 18,
      fontWeight: 600,
      textColor: "#4ADE80",
      outlineColor: "#031208",
      outlineWidth: 1.4,
      shadowBlur: 10,
      glowColor: "#4ADE80",
      glowIntensity: 0.5,
      backdropOpacity: 0.45,
      backdropBlur: 8,
      borderRadius: 10,
      textAlign: "left",
      animation: "fade",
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
    shell: "bg-[#0B0F1A]/95 backdrop-blur-2xl text-slate-100",
    panel: "bg-[#131A2A]/95 border border-white/15 backdrop-blur-xl rounded-2xl",
    accent: "text-cyan-300",
    accentBg: "bg-gradient-to-r from-cyan-500 to-violet-500",
    border: "border-white/15",
  },
  cyber: {
    name: "Cyber-HUD",
    shell: "bg-[#070A10] text-cyan-50",
    panel:
      "bg-[#0D131F] border border-cyan-500/35 rounded-lg shadow-[0_0_20px_rgba(0,240,255,0.08)]",
    accent: "text-[#00F0FF]",
    accentBg: "bg-[#00F0FF] text-slate-950 font-semibold",
    border: "border-cyan-500/35",
  },
  fluent: {
    name: "Fluent Minimal",
    shell: "bg-[#16161A] text-zinc-100",
    panel: "bg-[#202026] border border-zinc-700/80 rounded-xl",
    accent: "text-indigo-400",
    accentBg: "bg-indigo-500 text-white",
    border: "border-zinc-700/80",
  },
};
