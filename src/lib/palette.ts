/** Shared habit colour palette: one home for the form, the list, and the contrast fixture. */
export interface PaletteColor {
  value: string;
  label: string;
}

export const HABIT_PALETTE: PaletteColor[] = [
  { value: '#93c5fd', label: 'Blue' },
  { value: '#6ee7b7', label: 'Green' },
  { value: '#fca5a5', label: 'Red' },
  { value: '#fcd34d', label: 'Amber' },
  { value: '#c4b5fd', label: 'Purple' },
  { value: '#f9a8d4', label: 'Pink' },
];
