// Colours for what a tile or a card is about in the dashboards (not for data series, which keep
// KIND's colours): the dark steps of the validated chart palette, so a tile's curve reads on the
// windows' glass. Kept out of the client components so server pages can read the values too.
export const TONE = {
  accent: "var(--accent)",
  blue: "#338ced",
  pink: "#e24d8b",
  violet: "#9887ef",
  orange: "#e76624",
  aqua: "#00a888",
  yellow: "#d28e05",
  green: "#0aac23",
  red: "#eb6263",
} as const;
export type Tone = keyof typeof TONE;
