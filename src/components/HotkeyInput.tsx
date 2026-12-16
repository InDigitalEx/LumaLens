import { useEffect, useRef, useState } from "react";
import { Keyboard, RotateCcw, X } from "lucide-react";

interface HotkeyInputProps {
  value: string;
  defaultValue: string;
  onChange: (next: string) => void;
  isRu: boolean;
  conflict?: boolean;
}

function normalizeCodeToKey(code: string, fallbackKey: string): string | null {
  if (
    code === "ControlLeft" ||
    code === "ControlRight" ||
    code === "ShiftLeft" ||
    code === "ShiftRight" ||
    code === "AltLeft" ||
    code === "AltRight" ||
    code === "MetaLeft" ||
    code === "MetaRight"
  ) {
    return null;
  }

  if (code.startsWith("Key") && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code.startsWith("Digit") && code.length === 6) {
    return code.slice(5);
  }
  if (code.startsWith("Numpad") && code.length === 7 && /\d/.test(code[6])) {
    return `Num${code[6]}`;
  }
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    return code;
  }

  const map: Record<string, string> = {
    Space: "Space",
    Tab: "Tab",
    Enter: "Enter",
    Backspace: "Backspace",
    Insert: "Insert",
    Delete: "Delete",
    Home: "Home",
    End: "End",
    PageUp: "PageUp",
    PageDown: "PageDown",
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    Backquote: "`",
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Backslash: "\\",
  };

  if (map[code]) return map[code];
  if (fallbackKey && fallbackKey.length === 1 && /[a-zA-Z0-9]/.test(fallbackKey)) {
    return fallbackKey.toUpperCase();
  }
  return null;
}

export function HotkeyInput({
  value,
  defaultValue,
  onChange,
  isRu,
  conflict = false,
}: HotkeyInputProps) {
  const [recording, setRecording] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!recording) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === "Escape" && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        setRecording(false);
        return;
      }

      const mainKey = normalizeCodeToKey(e.code, e.key);
      if (!mainKey) return;

      const parts: string[] = [];
      if (e.ctrlKey) parts.push("Ctrl");
      if (e.altKey) parts.push("Alt");
      if (e.shiftKey) parts.push("Shift");
      if (e.metaKey) parts.push("Super");
      parts.push(mainKey);

      onChange(parts.join("+"));
      setRecording(false);
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setRecording(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("mousedown", handleMouseDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("mousedown", handleMouseDown, true);
    };
  }, [recording, onChange]);

  const keys = value ? value.split("+").filter(Boolean) : [];

  return (
    <div ref={boxRef} className="space-y-1">
      <div
        onClick={() => setRecording(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setRecording(true);
          }
        }}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border cursor-pointer select-none transition ${
          recording
            ? "bg-cyan-500/15 border-cyan-400 shadow-[0_0_16px_rgba(0,240,255,0.2)]"
            : conflict
              ? "bg-amber-500/10 border-amber-400/50 hover:border-amber-300"
              : "bg-black/40 border-white/15 hover:border-cyan-400/50"
        }`}
      >
        <div className="flex items-center gap-1.5 flex-wrap min-h-[22px]">
          <Keyboard
            className={`w-3.5 h-3.5 shrink-0 ${
              recording ? "text-cyan-300 animate-pulse" : "opacity-55"
            }`}
          />
          {recording ? (
            <span className="text-[11px] text-cyan-200 font-medium">
              {isRu
                ? "Нажмите комбинацию... (Esc — отмена)"
                : "Press shortcut... (Esc to cancel)"}
            </span>
          ) : keys.length > 0 ? (
            keys.map((k, idx) => (
              <span key={`${k}-${idx}`} className="flex items-center gap-1">
                {idx > 0 && <span className="text-[10px] opacity-40">+</span>}
                <kbd className="px-1.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-[11px] font-mono font-semibold text-cyan-200 shadow-sm">
                  {k}
                </kbd>
              </span>
            ))
          ) : (
            <span className="text-[11px] opacity-45 italic">
              {isRu ? "Не назначено — нажмите для записи" : "Unassigned — click to record"}
            </span>
          )}
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {value !== defaultValue && (
            <button
              type="button"
              onClick={() => {
                setRecording(false);
                onChange(defaultValue);
              }}
              title={isRu ? `Сбросить (${defaultValue})` : `Reset (${defaultValue})`}
              className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-cyan-300 transition"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          {value && (
            <button
              type="button"
              onClick={() => {
                setRecording(false);
                onChange("");
              }}
              title={isRu ? "Очистить" : "Clear"}
              className="p-1 rounded-lg hover:bg-red-500/20 text-slate-400 hover:text-red-300 transition"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {conflict && !recording && (
        <div className="text-[10px] text-amber-300">
          {isRu
            ? "Внимание: эта комбинация уже используется другим действием."
            : "Warning: This shortcut is already assigned to another action."}
        </div>
      )}
    </div>
  );
}
