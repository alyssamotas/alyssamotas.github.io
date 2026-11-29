/**
 * BROWSER ONLY: a colour chip that opens one panel with the native colour
 * input, the default palette, and the current hex. Shared by create and edit.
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

export function buildColorPicker(initial: string, chipId?: string): ColorPicker {
  const element = make('div', 'relative inline-flex items-center');

  const chip = make('button', 'neu-button h-10 w-10 shrink-0 rounded-lg p-1');
  chip.type = 'button';
  chip.setAttribute('aria-label', 'Choose habit colour');
  chip.setAttribute('aria-haspopup', 'dialog');
  chip.setAttribute('aria-expanded', 'false');
  if (chipId) chip.id = chipId;
  const chipColor = make('span', 'block h-full w-full rounded-md');
  chip.append(chipColor);

  const panel = make(
    'div',
    'absolute left-0 top-full z-50 mt-2 hidden w-52 rounded-xl border border-[var(--hairline)] bg-[var(--surface-raised)] p-3 shadow-lg'
  );
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Habit colour options');

  const customLabel = make('label', 'block text-xs font-medium ink-muted uppercase tracking-wider');
  customLabel.textContent = 'Custom';
  const input = make('input', 'neu-input mt-2 h-12 w-full cursor-pointer p-0.5');
  input.type = 'color';
  input.name = 'color';
  input.value = normalizeHex(initial, HABIT_PALETTE[0].value);
  input.setAttribute('aria-label', 'Custom habit colour');

  const defaultLabel = make('p', 'mt-3 text-xs font-medium ink-muted uppercase tracking-wider');
  defaultLabel.textContent = 'Defaults';
  const swatchRow = make('div', 'mt-2 flex flex-wrap gap-2');
  const swatches = HABIT_PALETTE.map((option) => {
    const button = make('button', 'h-8 w-8 rounded-full border border-[var(--hairline)]');
    button.type = 'button';
    button.dataset.color = option.value;
    button.title = option.label;
    button.setAttribute('aria-label', `${option.label} swatch`);
    button.style.backgroundColor = option.value;
    return button;
  });
  swatchRow.append(...swatches);

  const hexLabel = make('p', 'mt-3 text-xs ink-muted');
  panel.append(customLabel, input, defaultLabel, swatchRow, hexLabel);
  element.append(chip, panel);

  function update(): void {
    const current = normalizeHex(input.value, HABIT_PALETTE[0].value);
    chipColor.style.backgroundColor = current;
    hexLabel.textContent = current;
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
