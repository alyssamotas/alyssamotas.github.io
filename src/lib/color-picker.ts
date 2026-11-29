/**
 * BROWSER ONLY: native colour input plus the existing palette as quick picks.
 * Shared by the create form and the inline editor so both flows stay identical.
 */
import { normalizeHex } from './contrast.ts';
import { HABIT_PALETTE } from './palette.ts';

export interface ColorPicker {
  element: HTMLElement;
  input: HTMLInputElement;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

export function buildColorPicker(initial: string, inputId?: string): ColorPicker {
  const element = make('div', 'flex flex-wrap items-center gap-1.5');

  const input = make('input', 'neu-input h-9 w-9 cursor-pointer p-0.5');
  input.type = 'color';
  input.name = 'color';
  input.value = normalizeHex(initial, HABIT_PALETTE[0].value);
  input.setAttribute('aria-label', 'Habit color');
  if (inputId) input.id = inputId;

  const swatches = HABIT_PALETTE.map((option) => {
    const button = make('button', 'h-6 w-6 rounded-full border border-[var(--hairline)]');
    button.type = 'button';
    button.dataset.color = option.value;
    button.title = option.label;
    button.setAttribute('aria-label', `${option.label} swatch`);
    button.style.backgroundColor = option.value;
    return button;
  });

  function updateSwatches(): void {
    const current = normalizeHex(input.value, HABIT_PALETTE[0].value);
    for (const button of swatches) {
      const selected = button.dataset.color === current;
      button.setAttribute('aria-pressed', String(selected));
      button.style.outline = selected ? '2px solid var(--accent)' : '';
      button.style.outlineOffset = selected ? '2px' : '';
    }
  }

  input.addEventListener('input', updateSwatches);
  for (const button of swatches) {
    button.addEventListener('click', () => {
      input.value = normalizeHex(button.dataset.color ?? HABIT_PALETTE[0].value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  element.append(input, ...swatches);
  updateSwatches();
  return { element, input };
}
