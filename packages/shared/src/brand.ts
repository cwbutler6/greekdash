/** GreekDash colors. Orange is the brand color, never a money status. Only petrol text goes on orange. */
export const brandColors = {
  light: {
    background: "#f3f7f8",
    foreground: "#0b3038",
    card: "#ffffff",
    primary: "#0b3038",
    primaryForeground: "#ffffff",
    secondary: "#c9e0e5",
    muted: "#e6eef0",
    mutedForeground: "#486066",
    destructive: "#a9431a",
    border: "#c3d2d6",
    input: "#7f979e",
    brand: "#f4732a",
    brandForeground: "#0b3038",
  },
  dark: {
    background: "#071f25",
    foreground: "#f3f7f8",
    card: "#0b3038",
    primary: "#c9e0e5",
    primaryForeground: "#0b3038",
    secondary: "#17444e",
    muted: "#17444e",
    mutedForeground: "#a9c0c6",
    destructive: "#ff9a70",
    border: "#2a5661",
    input: "#5f858f",
    brand: "#f4732a",
    brandForeground: "#0b3038",
  },
} as const;

/** How round things are, in pixels. A button's only round corner is its bottom left, as in the symbol. */
export const radii = { field: 2, tabs: 4, card: 8, button: 10 } as const;

/** The small labels for an event's status or someone's answer. The same in light and dark. */
export const badgeColors = {
  brand: { fill: "#c9e0e5", text: "#0b3038" },
  green: { fill: "#dcfce7", text: "#166534" },
  yellow: { fill: "#fef9c2", text: "#894b00" },
  red: { fill: "#ffe2e2", text: "#9f0712" },
  gray: { fill: "#e6eef0", text: "#153a43" },
} as const;
export type BadgeColor = keyof typeof badgeColors;

/** The two pieces of the symbol, in a 64 by 64 box: the outgoing officer and the incoming one */
export const logoPaths = {
  outgoing: "M4 12H20V24A12 12 0 0 0 32 36H40V60H4Z",
  incoming: "M24 4H60V52H44V32H32A8 8 0 0 1 24 24Z",
};
