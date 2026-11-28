/** Shared habit colour palette: one home for the form, the list, and the contrast fixture. */
export interface PaletteColor {
  value: string;
  label: string;
}

export const HABIT_PALETTE: PaletteColor[] = [
  { value: '#3b82f6', label: 'Blue' },
  { value: '#10b981', label: 'Green' },
  { value: '#ef4444', label: 'Red' },
  { value: '#f59e0b', label: 'Amber' },
  { value: '#8b5cf6', label: 'Purple' },
  { value: '#ec4899', label: 'Pink' },
];
