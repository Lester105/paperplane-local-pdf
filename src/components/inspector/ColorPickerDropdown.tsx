import { memo, useEffect, useRef, useState, type PointerEvent } from "react";
import { Plus } from "lucide-react";
import { QUICK_COLORS, THEME_PALETTE } from "../../lib/color-palette";

export type Hsv = { h: number; s: number; v: number };

export function hexToHsv(hex: string): Hsv {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${[f(5), f(3), f(1)]
    .map((channel) => Math.round(channel * 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

export const CustomColorPicker = memo(function CustomColorPicker({
  value,
  onChange,
  onBack,
}: {
  value: string;
  onChange: (value: string) => void;
  onBack: () => void;
}) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
  const [draft, setDraft] = useState(value.slice(1).toUpperCase());
  const hsvRef = useRef(hsv);
  const dragRef = useRef<"area" | "hue" | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const hex = hsvToHex(hsv);

  const apply = (next: Hsv) => {
    hsvRef.current = next;
    setHsv(next);
    setDraft(hsvToHex(next).slice(1).toUpperCase());
  };

  const pick = (kind: "area" | "hue", event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    apply(kind === "area" ? { ...hsvRef.current, s: x, v: 1 - y } : { ...hsvRef.current, h: x * 360 });
  };

  const startDrag = (kind: "area" | "hue") => (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = kind;
    pick(kind, event);
  };
  const moveDrag = (kind: "area" | "hue") => (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current === kind) pick(kind, event);
  };
  const endDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    onChange(hsvToHex(hsvRef.current));
  };

  const commitDraft = (text: string) => {
    const digits = text.replace("#", "");
    const full = digits.length === 3 ? digits.split("").map((c) => c + c).join("") : digits;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
    const color = `#${full.toLowerCase()}`;
    hsvRef.current = hexToHsv(color);
    setHsv(hsvRef.current);
    setDraft(full.toUpperCase());
    onChange(color);
    return true;
  };

  return (
    <div className="custom-picker">
      <div
        ref={areaRef}
        className="picker-area"
        style={{ backgroundColor: `hsl(${hsv.h}, 100%, 50%)` }}
        onPointerDown={startDrag("area")}
        onPointerMove={moveDrag("area")}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span className="picker-thumb" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
      </div>
      <div className="picker-controls">
        <span className="picker-preview" style={{ backgroundColor: hex }} />
        <div
          ref={hueRef}
          className="picker-hue"
          onPointerDown={startDrag("hue")}
          onPointerMove={moveDrag("hue")}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <span
            className="picker-thumb"
            style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: `hsl(${hsv.h}, 100%, 50%)` }}
          />
        </div>
      </div>
      <label className="picker-hex">
        <span>Hex</span>
        <b>#</b>
        <input
          type="text"
          aria-label="Hex color code"
          maxLength={7}
          spellCheck={false}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            const digits = event.target.value.replace("#", "");
            if (digits.length === 6) commitDraft(digits);
          }}
          onBlur={() => {
            if (!commitDraft(draft)) setDraft(hex.slice(1).toUpperCase());
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      </label>
      <button type="button" className="palette-more" onClick={onBack}>
        Back to palette
      </button>
    </div>
  );
});

export interface ColorPickerDropdownProps {
  value: string;
  onChange: (color: string) => void;
}

export const ColorPickerDropdown = memo(function ColorPickerDropdown({
  value,
  onChange,
}: ColorPickerDropdownProps) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (fieldRef.current && !fieldRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", closeOnOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("mousedown", closeOnOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const choose = (color: string) => {
    onChange(color);
    setOpen(false);
  };

  const swatch = (color: string, label: string) => (
    <button
      key={`${label}-${color}`}
      type="button"
      className={`palette-swatch${value.toLowerCase() === color.toLowerCase() ? " active" : ""}`}
      style={{ backgroundColor: color }}
      aria-label={`${label} ${color}`}
      title={label}
      onClick={() => choose(color)}
    />
  );

  return (
    <div className="color-field" ref={fieldRef}>
      <div className="color-row">
        <label className="field-label">Color</label>
        <div className="color-options">
          <button
            type="button"
            className="custom-color-control"
            title="More colors"
            aria-label="More colors"
            aria-expanded={open}
            onClick={() => {
              setCustom(false);
              setOpen((current) => !current);
            }}
          >
            <Plus size={13} />
          </button>
        </div>
      </div>
      <div className="quick-colors">
        {QUICK_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            className={`color-swatch${value.toLowerCase() === color ? " active" : ""}`}
            style={{ backgroundColor: color, borderColor: color }}
            aria-label={`Color ${color}`}
            aria-pressed={value.toLowerCase() === color}
            title={color}
            onClick={() => onChange(color)}
          />
        ))}
      </div>
      {open && (
        <div className="color-palette" role="dialog" aria-label="More colors">
          {custom ? (
            <CustomColorPicker value={value} onChange={onChange} onBack={() => setCustom(false)} />
          ) : (
            <>
              <div className="palette-title">Theme Colors</div>
              <div className="palette-grid">
                {THEME_PALETTE.map((row, rowIndex) =>
                  row.map((color, columnIndex) =>
                    swatch(
                      color,
                      `Theme color ${columnIndex + 1}${rowIndex === 0 ? "" : `, shade ${rowIndex}`}`,
                    ),
                  ),
                )}
              </div>
              <button type="button" className="palette-more" onClick={() => setCustom(true)}>
                More Colors…
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
});
