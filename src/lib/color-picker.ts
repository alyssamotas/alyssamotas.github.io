/**
 * BROWSER ONLY: a circular colour chip with a dropper badge. Clicking it opens
 * one panel with the native colour input and the default palette swatches.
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

const DROPPER_ICON =
  '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m14 6 4-4a2.828 2.828 0 0 1 4 4l-4 4"/><path d="m15 5 4 4"/></svg>';

export function buildColorPicker(initial: string, chipId?: string): ColorPicker {
  const element = make('div', 'relative inline-flex items-center');

  const chip = make('button', 'neu-button relative h-9 w-9 shrink-0 rounded-full p-0.5');
  chip.type = 'button';
  chip.setAttribute('aria-label', 'Choose habit colour');
  chip.setAttribute('aria-haspopup', 'dialog');
  chip.setAttribute('aria-expanded', 'false');
  if (chipId) chip.id = chipId;
  const chipColor = make('span', 'block h-full w-full rounded-full');
  const badge = make(
    'span',
    'ink-muted absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--surface-raised)]'
  );
  badge.innerHTML = DROPPER_ICON;
  chip.append(chipColor, badge);

  const panel = make(
    'div',
    'absolute left-0 top-full z-50 mt-2 hidden w-48 rounded-xl border border-[var(--hairline)] bg-[var(--surface-raised)] p-3 shadow-lg'
  );
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Habit colour options');

  const input = make('input', 'neu-input h-12 w-full cursor-pointer p-0.5');
  input.type = 'color';
  input.name = 'color';
  input.value = normalizeHex(initial, HABIT_PALETTE[0].value);
  input.setAttribute('value', input.value);
  input.setAttribute('aria-label', 'Custom habit colour');

  const swatchRow = make('div', 'mt-3 flex flex-wrap gap-2');
  const swatches = HABIT_PALETTE.map((option) => {
    const button = make('button', 'h-9 w-9 rounded-full border border-[var(--hairline)]');
    button.type = 'button';
    button.dataset.color = option.value;
    button.title = option.label;
    button.setAttribute('aria-label', `${option.label} swatch`);
    button.style.backgroundColor = option.value;
    return button;
  });
  swatchRow.append(...swatches);

  panel.append(input, swatchRow);
  element.append(chip, panel);

  function update(): void {
    const current = normalizeHex(input.value, HABIT_PALETTE[0].value);
    chipColor.style.backgroundColor = current;
    for (const button of swatches) {
      const selected = button.dataset.color === current;
      button.setAttribute('aria-pressed', String(selected));
      button.style.outline = selected ? '2px solid var(--accent)' : '';
      button.style.outlineOffset = selected ? '2px' : '';
    }
  }

  function close(restoreFocus = true): void {
    if (panel.classList.contains('hidden')) return;
    panel.classList.add('hidden');
    chip.setAttribute('aria-expanded', 'false');
    if (restoreFocus) chip.focus();
  }

  chip.addEventListener('click', () => {
    if (panel.classList.contains('hidden')) {
      panel.classList.remove('hidden');
      chip.setAttribute('aria-expanded', 'true');
      input.focus();
    } else {
      close();
    }
  });

  input.addEventListener('input', update);
  for (const button of swatches) {
    button.addEventListener('click', () => {
      input.value = normalizeHex(button.dataset.color ?? HABIT_PALETTE[0].value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  document.addEventListener('pointerdown', (event) => {
    const target = event.target;
    if (target instanceof Node && !element.contains(target)) close(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  update();
  return { element, input };
}
