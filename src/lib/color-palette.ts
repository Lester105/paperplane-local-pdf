export const STANDARD_COLORS = [
  "#c00000",
  "#ff0000",
  "#ffc000",
  "#ffff00",
  "#92d050",
  "#00b050",
  "#00b0f0",
  "#0070c0",
  "#002060",
  "#7030a0",
];

export const QUICK_COLORS = ["#000000", ...STANDARD_COLORS];

export const THEME_BASE_COLORS = [
  "#ffffff",
  "#000000",
  "#e7e6e6",
  "#44546a",
  "#4472c4",
  "#ed7d31",
  "#a5a5a5",
  "#ffc000",
  "#5b9bd5",
  "#70ad47",
];

export function mixHex(hex: string, target: number, amount: number): string {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  return `#${channels
    .map((channel) => Math.round(channel + (target - channel) * amount).toString(16).padStart(2, "0"))
    .join("")}`;
}

// Row 0 is the base color; rows 1-5 are lighter-to-darker shades of each column.
export const THEME_PALETTE: string[][] = [
  THEME_BASE_COLORS,
  ...[0, 1, 2, 3, 4].map((row) =>
    THEME_BASE_COLORS.map((color) => {
      if (color === "#ffffff") return mixHex(color, 0, [0.05, 0.15, 0.25, 0.35, 0.5][row]);
      if (color === "#000000") return mixHex(color, 255, [0.5, 0.35, 0.25, 0.15, 0.05][row]);
      return row < 3 ? mixHex(color, 255, [0.8, 0.6, 0.4][row]) : mixHex(color, 0, [0.25, 0.5][row - 3]);
    }),
  ),
];

export function hexToRgba(hex: string, alpha = 1): string {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
