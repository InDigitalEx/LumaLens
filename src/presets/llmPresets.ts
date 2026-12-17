export const GEMINI_MODEL_OPTIONS = [
  { value: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (рекомендуется / fastest)" },
  { value: "gemini-2.5-flash-lite", label: "gemini-2.5-flash-lite" },
  { value: "gemini-2.5-flash", label: "gemini-2.5-flash" },
  { value: "gemini-2.5-pro", label: "gemini-2.5-pro" },
];

export const OPENAI_MODEL_OPTIONS = [
  { value: "gpt-4o-mini", label: "gpt-4o-mini (быстрая / fast)" },
  { value: "gpt-4o", label: "gpt-4o" },
  { value: "gpt-4.1-mini", label: "gpt-4.1-mini" },
  { value: "gpt-4.1", label: "gpt-4.1" },
  { value: "o3-mini", label: "o3-mini" },
];

export const OLLAMA_MODEL_OPTIONS = [
  { value: "qwen2.5:7b", label: "qwen2.5:7b (оптимально / balanced)" },
  { value: "qwen2.5:14b", label: "qwen2.5:14b (качественнее / better)" },
  { value: "qwen2.5:3b", label: "qwen2.5:3b (легкая / lightweight)" },
  { value: "llama3.1:8b", label: "llama3.1:8b" },
  { value: "gemma2:9b", label: "gemma2:9b" },
  { value: "mistral:7b", label: "mistral:7b" },
];

export const OPENROUTER_MODEL_OPTIONS = [
  { value: "openrouter/free", label: "openrouter/free (автовыбор бесплатной / auto)" },
  { value: "google/gemma-4-26b-a4b-it:free", label: "google/gemma-4-26b-a4b-it:free (быстрая / fast)" },
  { value: "google/gemma-4-31b-it:free", label: "google/gemma-4-31b-it:free (качественная / quality)" },
  { value: "nvidia/nemotron-3.5-lightning:free", label: "nvidia/nemotron-3.5-lightning:free" },
  { value: "nvidia/nemotron-3-ultra-550b-a55b:free", label: "nvidia/nemotron-3-ultra-550b-a55b:free" },
];

export const GROQ_MODEL_OPTIONS = [
  { value: "llama-3.1-8b-instant", label: "llama-3.1-8b-instant (сверхбыстрая / 14k req/day)" },
  { value: "qwen/qwen3-32b", label: "qwen/qwen3-32b (лучший баланс / 60 RPM)" },
  { value: "openai/gpt-oss-20b", label: "openai/gpt-oss-20b (быстрая / fast)" },
  { value: "openai/gpt-oss-120b", label: "openai/gpt-oss-120b (качественная / quality)" },
  { value: "llama-3.3-70b-versatile", label: "llama-3.3-70b-versatile" },
];

export function withCurrentModel(
  options: { value: string; label: string }[],
  current: string | undefined
) {
  const trimmed = (current || "").trim();
  if (trimmed && !options.some((o) => o.value === trimmed)) {
    return [{ value: trimmed, label: trimmed }, ...options];
  }
  return options;
}

export function supportsLlmPrompt(engine: string | undefined): boolean {
  return (
    engine === "gemini" ||
    engine === "openai" ||
    engine === "openrouter" ||
    engine === "groq" ||
    engine === "ollama"
  );
}

export const LLM_PROMPT_PRESETS = [
  {
    id: "gaming",
    shortRu: "Игровой",
    shortEn: "Gaming",
    labelRu: "Игровой (универсальный)",
    labelEn: "Gaming (General)",
    pillClass: "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-400/30",
    btnClass: "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/30",
    activeBtnClass: "bg-emerald-500/30 text-emerald-100 border-emerald-400/70 ring-1 ring-emerald-400/40",
    prompt:
      "You are an expert video game localization translator. Translate from '{source}' to '{target}'. Keep gaming terms, HUD labels, button prompts (e.g. [E], [Shift]), and proper names accurate and consistent. OCR often glues UI icons onto words as stray leading/trailing letters (e.g. \"APictures\" -> \"Pictures\", \"OHome\" -> \"Home\", \"lSettings\" -> \"Settings\") or causes minor typos — silently strip icon artifacts and fix unambiguous OCR typos before translating. Be concise so text fits cleanly on screen. Output ONLY the final translated text with no quotes, notes, or explanations.",
  },
  {
    id: "ui",
    shortRu: "UI",
    shortEn: "UI",
    labelRu: "Универсальный для интерфейса",
    labelEn: "Universal UI",
    pillClass: "bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-400/30",
    btnClass: "bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border-cyan-400/30",
    activeBtnClass: "bg-cyan-500/30 text-cyan-100 border-cyan-400/70 ring-1 ring-cyan-400/40",
    prompt:
      "You are a precise localization translator for compact software and game UI, menus, sidebars, tooltips, and descriptions. Translate from '{source}' to '{target}'. Keep interface labels, stats, keywords, and shortcuts accurate and concise. OCR often glues nearby icons onto labels as stray leading/trailing characters (e.g. \"APictures\" -> \"Pictures\", \"OHome\" -> \"Home\", \"•Downloads\" -> \"Downloads\") — silently strip those icon artifacts and fix obvious OCR typos before translating. Output ONLY the translation.",
  },
  {
    id: "mmorpg",
    shortRu: "MMORPG",
    shortEn: "MMORPG",
    labelRu: "MMORPG / RPG",
    labelEn: "MMORPG / RPG",
    pillClass: "bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-400/30",
    btnClass: "bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border-amber-400/30",
    activeBtnClass: "bg-amber-500/30 text-amber-100 border-amber-400/70 ring-1 ring-amber-400/40",
    prompt:
      "You are an expert MMORPG and RPG localization translator. Translate quests, skills, items, lore, guild UI, and player chat from '{source}' to '{target}'. Keep RPG/MMO terminology, stats, buffs/debuffs, class names, and common abbreviations accurate and natural. Silently fix minor OCR typos. Be concise. Output ONLY the translation.",
  },
  {
    id: "story",
    shortRu: "Сюжет",
    shortEn: "Story",
    labelRu: "Сюжет и диалоги",
    labelEn: "Story / Dialogue",
    pillClass: "bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 border-violet-400/30",
    btnClass: "bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 border-violet-400/30",
    activeBtnClass: "bg-violet-500/30 text-violet-100 border-violet-400/70 ring-1 ring-violet-400/40",
    prompt:
      "You are a narrative video game localization translator. Translate dialogue from '{source}' to '{target}' naturally, preserving character tone, slang, and gender consistency from previous lines. Fix minor OCR typos silently. Output ONLY the translation.",
  },
  {
    id: "goofy",
    shortRu: "Дурной",
    shortEn: "Goofy",
    labelRu: "Дурной",
    labelEn: "Goofy",
    pillClass: "bg-pink-500/15 hover:bg-pink-500/25 text-pink-300 border-pink-400/30",
    btnClass: "bg-pink-500/15 hover:bg-pink-500/25 text-pink-200 border-pink-400/30",
    activeBtnClass: "bg-pink-500/30 text-pink-100 border-pink-400/70 ring-1 ring-pink-400/40",
    prompt:
      "Translate from '{source}' to '{target}'. Переводи как дебил, но очень коротко: длина перевода (по количеству символов) не должна превышать исходный текст или может быть лишь чуть-чуть длиннее (до +15%). Не добавляй лишних слов, междометий и пояснений, чтобы текст помещался в ту же область на экране. Output ONLY the translation.",
  },
  {
    id: "literal",
    shortRu: "Дословно",
    shortEn: "Literal",
    labelRu: "Дословный (точный)",
    labelEn: "Literal (Exact)",
    pillClass: "bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border-teal-400/30",
    btnClass: "bg-teal-500/15 hover:bg-teal-500/25 text-teal-200 border-teal-400/30",
    activeBtnClass: "bg-teal-500/30 text-teal-100 border-teal-400/70 ring-1 ring-teal-400/40",
    prompt:
      "Translate from '{source}' to '{target}' as literally and accurately as possible without paraphrasing, embellishing, or omitting details. Preserve numbers, units, and formatting. Silently fix only obvious OCR typos. Output ONLY the translation.",
  },
  {
    id: "technical",
    shortRu: "IT / Тех.",
    shortEn: "Tech / IT",
    labelRu: "Технический / IT",
    labelEn: "Technical / IT",
    pillClass: "bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border-sky-400/30",
    btnClass: "bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border-sky-400/30",
    activeBtnClass: "bg-sky-500/30 text-sky-100 border-sky-400/70 ring-1 ring-sky-400/40",
    prompt:
      "You are a technical translator. Translate from '{source}' to '{target}' accurately and concisely. Keep programming terms, API names, flags, file extensions, and standard IT terminology intact when appropriate. Output ONLY the translation.",
  },
  {
    id: "literary",
    shortRu: "Лит.",
    shortEn: "Literary",
    labelRu: "Литературный",
    labelEn: "Literary",
    pillClass: "bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border-indigo-400/30",
    btnClass: "bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 border-indigo-400/30",
    activeBtnClass: "bg-indigo-500/30 text-indigo-100 border-indigo-400/70 ring-1 ring-indigo-400/40",
    prompt:
      "You are a literary translator. Translate from '{source}' to '{target}' richly and expressively, preserving imagery, atmosphere, and natural flow while staying faithful to the original meaning. Keep the translation roughly the same character length as the source (at most ~15-20% longer) so it fits cleanly on screen. Output ONLY the translation.",
  },
  {
    id: "pirate",
    shortRu: "Пират",
    shortEn: "Pirate",
    labelRu: "Пиратский",
    labelEn: "Pirate",
    pillClass: "bg-orange-500/15 hover:bg-orange-500/25 text-orange-300 border-orange-400/30",
    btnClass: "bg-orange-500/15 hover:bg-orange-500/25 text-orange-200 border-orange-400/30",
    activeBtnClass: "bg-orange-500/30 text-orange-100 border-orange-400/70 ring-1 ring-orange-400/40",
    prompt:
      "Translate from '{source}' to '{target}' like a cheerful old sea pirate captain using nautical slang, keeping the meaning understandable. STRICT length limit: stay around the original character length (no longer, or at most ~15% longer) — do not add extra exclamations or filler words so text fits on screen. Output ONLY the translation.",
  },
  {
    id: "goblin",
    shortRu: "Гоблин",
    shortEn: "Goblin",
    labelRu: "Гоблинский",
    labelEn: "Goblin",
    pillClass: "bg-lime-500/15 hover:bg-lime-500/25 text-lime-300 border-lime-400/30",
    btnClass: "bg-lime-500/15 hover:bg-lime-500/25 text-lime-200 border-lime-400/30",
    activeBtnClass: "bg-lime-500/30 text-lime-100 border-lime-400/70 ring-1 ring-lime-400/40",
    prompt:
      "Translate from '{source}' to '{target}' like a cheeky, greedy, funny fantasy goblin, keeping the meaning understandable. STRICT length limit: stay around the original character length (no longer, or at most ~15% longer) — do not add filler words or cackles so text fits on screen. Output ONLY the translation.",
  },
  {
    id: "aristocrat",
    shortRu: "Граф",
    shortEn: "Noble",
    labelRu: "Аристократ",
    labelEn: "Aristocrat",
    pillClass: "bg-fuchsia-500/15 hover:bg-fuchsia-500/25 text-fuchsia-300 border-fuchsia-400/30",
    btnClass: "bg-fuchsia-500/15 hover:bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/30",
    activeBtnClass: "bg-fuchsia-500/30 text-fuchsia-100 border-fuchsia-400/70 ring-1 ring-fuchsia-400/40",
    prompt:
      "Translate from '{source}' to '{target}' in a pompous 19th-century aristocrat style using noble wording, keeping the meaning clear. STRICT length limit: keep the translated text no longer (or at most ~15-20% longer) in character length than the source — no verbose flourishes or extra clauses so it fits on screen. Output ONLY the translation.",
  },
  {
    id: "street",
    shortRu: "Пацан",
    shortEn: "Bro",
    labelRu: "Пацанский",
    labelEn: "Street / Bro",
    pillClass: "bg-yellow-500/15 hover:bg-yellow-500/25 text-yellow-300 border-yellow-400/30",
    btnClass: "bg-yellow-500/15 hover:bg-yellow-500/25 text-yellow-200 border-yellow-400/30",
    activeBtnClass: "bg-yellow-500/30 text-yellow-100 border-yellow-400/70 ring-1 ring-yellow-400/40",
    prompt:
      "Translate from '{source}' to '{target}' in a casual, cheeky, everyday street-slang buddy style without heavy profanity, keeping the meaning clear. STRICT length limit: stay around the original character length (no longer, or at most ~15% longer) — no extra filler words so text fits on screen. Output ONLY the translation.",
  },
] as const;

export function detectActivePromptPreset(llmPrompt: string | undefined) {
  const trimmed = (llmPrompt || "").trim();
  if (!trimmed) return LLM_PROMPT_PRESETS[0];
  const found = LLM_PROMPT_PRESETS.find((p) => p.prompt.trim() === trimmed);
  if (found) return found;
  return {
    id: "custom",
    shortRu: "Свой",
    shortEn: "Custom",
    labelRu: "Свой",
    labelEn: "Custom",
    pillClass: "bg-slate-500/20 hover:bg-slate-500/30 text-slate-200 border-slate-400/30",
    btnClass: "bg-white/5 hover:bg-white/10 opacity-75 hover:opacity-100 border-white/10",
    activeBtnClass: "bg-slate-500/30 text-white border-slate-300/60 ring-1 ring-slate-300/40",
    prompt: trimmed,
  };
}
