/**
 * Shared heatmap renderer.
 *
 * BROWSER ONLY: this module builds DOM and is imported exclusively from client
 * <script> blocks. The pure layout math it consumes (heatmapWeeks,
 * monthLabelsFor) lives in habits.ts and is what the Node fixtures exercise.
 * Both /habits and /mood render through this one function.
 */
import { blendColor, deriveEdge } from './contrast.ts';
import { monthLabelsFor, toLocalDateKey } from './habits.ts';

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export interface HeatmapOptions {
  /** Columns from heatmapWeeks(): 7 day keys each, null after today. */
  columns: Array<Array<string | null>>;
  /** Fill colour for a day, or null when the day is empty. */
  fillFor(dateKey: string): string | null;
  /** Optional fill for unmarked days, e.g. a faint tint of the habit colour. */
  emptyFill?: string;
  /** Let a left-button drag mark/unmark cells (habits only; moods keep the picker). */
  paint?: boolean;
  /** Accessible name for a day's cell. */
  labelFor(dateKey: string): string;
  /** Prefix for data-focus-key, e.g. "habit-id:" or "mood:". */
  focusKeyPrefix?: string;
  disabled?: boolean;
  /**
   * What activating a day does. 'toggle' (habits) exposes aria-pressed;
   * 'dialog' (moods) opens a picker and exposes aria-haspopup instead.
   */
  action?: 'toggle' | 'dialog';
  /**
   * Scroll offset restored after a rebuild. Omit on first render so the grid
   * lands on the current week; pass the previous offset when re-rendering so a
   * click does not yank the user away from the week they were inspecting.
   */
  scrollLeft?: number;
  onSelect?(dateKey: string): void;
}

export interface HeatmapState {
  scrollLeft?: number;
  focusKey: string | null;
}

/**
 * Snapshot what a rebuild is about to destroy: where the grid was scrolled and
 * which cell held focus. Call before replacing the container's children.
 */
export function captureHeatmapState(container: Element | null): HeatmapState {
  const scroller = container?.querySelector<HTMLElement>('.heatmap-scroll');
  const active = document.activeElement as HTMLElement | null;
  // Only claim focus that is actually inside this container; a global lookup
  // would let one grid's state point at another grid's cell.
  return {
    scrollLeft: scroller?.scrollLeft,
    focusKey: active && container?.contains(active) ? active.dataset.focusKey ?? null : null,
  };
}

/**
 * Put focus back on a rebuilt cell and make it the one Tab stop of its grid.
 * Focusing an off-screen element would otherwise rely on the browser scrolling
 * it into view, which fights the restored scroll offset.
 */
export function restoreHeatmapFocus(container: Element | null, focusKey: string | null): void {
  if (!container || !focusKey) return;
  for (const node of container.querySelectorAll<HTMLElement>('[data-focus-key]')) {
    if (node.dataset.focusKey === focusKey) {
      node.closest('.heatmap-grid')
        ?.querySelectorAll<HTMLElement>('button')
        .forEach((cell) => {
          cell.tabIndex = cell === node ? 0 : -1;
        });
      node.focus();
      return;
    }
  }
}

/**
 * Styled hover/focus tooltip shared by every cell. A single floating element
 * lives on <body> so the heatmap's scroll container can't clip it. Content is
 * set with textContent (labels can include user-written notes); it is purely
 * visual — the cell's aria-label carries the same string to screen readers.
 */
let tooltipEl: HTMLDivElement | null = null;

function tooltip(): HTMLDivElement {
  if (!tooltipEl) {
    tooltipEl = document.createElement('div');
    tooltipEl.className = 'heatmap-tooltip';
    // Purely visual duplicate; the cell's aria-label carries it to assistive tech.
    tooltipEl.setAttribute('aria-hidden', 'true');
    document.body.append(tooltipEl);
  }
  return tooltipEl;
}

function hideTooltip(): void {
  tooltipEl?.classList.remove('is-visible');
}

function showTooltip(cell: HTMLElement, label: string): void {
  const el = tooltip();
  el.textContent = label;
  // Make it measurable before placing; CSS keeps it invisible until .is-visible.
  el.classList.add('is-visible');

  const rect = cell.getBoundingClientRect();
  const pad = 8;
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  let left = rect.left + rect.width / 2 - width / 2;
  left = Math.max(pad, Math.min(left, window.innerWidth - width - pad));
  // Prefer above the cell; flip below when there isn't room; clamp vertically.
  let top = rect.top - height - pad;
  if (top < pad) top = rect.bottom + pad;
  top = Math.max(pad, Math.min(top, window.innerHeight - height - pad));
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

// Cells rebuild on refresh; never leave a tooltip pointing at a removed cell.
document.addEventListener('scroll', hideTooltip, true);
window.addEventListener('resize', hideTooltip);

export function buildHeatmap(options: HeatmapOptions): HTMLElement {
  const todayKey = toLocalDateKey();
  const prefix = options.focusKeyPrefix ?? '';
  const dialog = options.action === 'dialog';
  hideTooltip();

  // Arbitrary habit colours need a per-cell edge that stays legible against
  // the empty cell in the active theme. Tokens are read at render time; the
  // pages re-render when the theme toggles so the edge follows the theme.
  const styles = getComputedStyle(document.documentElement);
  const edgeToken = styles.getPropertyValue('--heat-edge').trim() || 'rgb(0 0 0 / 0.45)';
  const emptyToken = styles.getPropertyValue('--heat-empty').trim() || '#d9dcde';
  const raisedToken = styles.getPropertyValue('--surface-raised').trim() || '#e9eaeb';
  const softFills = !document.documentElement.classList.contains('dark');

  const wrapper = document.createElement('div');
  wrapper.className = 'heatmap';

  const gutter = document.createElement('div');
  gutter.className = 'heatmap-gutter';
  gutter.setAttribute('aria-hidden', 'true');
  for (const label of WEEKDAY_LABELS) {
    const span = document.createElement('span');
    span.textContent = label;
    gutter.append(span);
  }

  const scroll = document.createElement('div');
  scroll.className = 'heatmap-scroll';

  // Middle-button drag pans the 52-week strip, like a canvas application.
  let pan: { startX: number; startScroll: number } | null = null;
  scroll.addEventListener('mousedown', (event) => {
    if (event.button === 1) event.preventDefault();
  });
  scroll.addEventListener('auxclick', (event) => {
    if (event.button === 1) event.preventDefault();
  });
  scroll.addEventListener('pointerdown', (event) => {
    if (event.button !== 1) return;
    event.preventDefault();
    pan = { startX: event.clientX, startScroll: scroll.scrollLeft };
    scroll.setPointerCapture(event.pointerId);
    scroll.classList.add('is-panning');
  });
  scroll.addEventListener('pointermove', (event) => {
    if (!pan) return;
    scroll.scrollLeft = pan.startScroll - (event.clientX - pan.startX);
  });
  function endPan(event: PointerEvent): void {
    if (!pan) return;
    pan = null;
    if (scroll.hasPointerCapture(event.pointerId)) scroll.releasePointerCapture(event.pointerId);
    scroll.classList.remove('is-panning');
  }
  scroll.addEventListener('pointerup', endPan);
  scroll.addEventListener('pointercancel', endPan);

  // The strip is horizontal; let a vertical wheel scroll it instead of the page.
  scroll.addEventListener(
    'wheel',
    (event) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      if (scroll.scrollWidth <= scroll.clientWidth) return;
      event.preventDefault();
      scroll.scrollLeft += event.deltaY;
    },
    { passive: false }
  );

  const inner = document.createElement('div');
  inner.className = 'heatmap-inner';

  const monthRow = document.createElement('div');
  monthRow.className = 'heatmap-months';
  monthRow.setAttribute('aria-hidden', 'true');
  for (const label of monthLabelsFor(options.columns)) {
    const span = document.createElement('span');
    span.textContent = label;
    monthRow.append(span);
  }

  const grid = document.createElement('div');
  grid.className = 'heatmap-grid';

  // Drag-painting: the first cell decides whether the stroke marks or clears.
  // Each cell is visited once, then the click that follows pointerup is ignored.
  let painting: { mark: boolean; painted: Set<string> } | null = null;
  let suppressClick = false;

  function applyPaintAt(cell: HTMLButtonElement): void {
    if (!painting || !options.onSelect) return;
    const key = cell.dataset.dateKey;
    if (!key || painting.painted.has(key)) return;
    if ((cell.dataset.filled === 'true') === painting.mark) return;
    painting.painted.add(key);
    options.onSelect(key);
  }

  if (options.paint && !options.disabled) {
    grid.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const target = event.target;
      const cell = target instanceof Element ? target.closest<HTMLButtonElement>('button.heatmap-cell[data-date-key]') : null;
      if (!cell || !grid.contains(cell)) return;
      painting = { mark: cell.dataset.filled !== 'true', painted: new Set() };
      suppressClick = true;
      document.body.classList.add('heatmap-painting');
      applyPaintAt(cell);
    });
    document.addEventListener('pointermove', (event) => {
      if (!painting) return;
      const under = document.elementFromPoint(event.clientX, event.clientY);
      const cell = under instanceof Element ? under.closest<HTMLButtonElement>('button.heatmap-cell[data-date-key]') : null;
      // render() rebuilds the grid on each toggle, so match by prefix in the
      // live document rather than against the detached original grid.
      if (cell && document.contains(cell) && cell.dataset.focusKey?.startsWith(prefix)) {
        applyPaintAt(cell);
      }
    });
    function endPaint(): void {
      if (!painting) return;
      painting = null;
      document.body.classList.remove('heatmap-painting');
      setTimeout(() => { suppressClick = false; }, 0);
    }
    document.addEventListener('pointerup', endPaint);
    document.addEventListener('pointercancel', endPaint);
  }

  // Roving tabindex: one Tab stop per grid, arrow keys move between days.
  // Without this a single habit contributes 364 tab stops.
  const cells = new Map<string, HTMLButtonElement>();
  const order: HTMLButtonElement[] = [];
  let todayCell: HTMLButtonElement | null = null;

  function focusElement(target: HTMLButtonElement): void {
    // Reset the whole grid rather than tracking a pointer, so a Tab stop
    // installed by restoreHeatmapFocus() cannot survive as a second one.
    for (const cell of cells.values()) cell.tabIndex = cell === target ? 0 : -1;
    target.focus();
  }

  function focusCell(column: number, row: number): boolean {
    const target = cells.get(`${column}:${row}`);
    if (!target) return false;
    focusElement(target);
    return true;
  }

  function handleKey(event: KeyboardEvent, column: number, row: number): void {
    let moved = false;
    switch (event.key) {
      case 'ArrowLeft':
        for (let c = column - 1; c >= 0; c -= 1) if ((moved = focusCell(c, row))) break;
        break;
      case 'ArrowRight':
        for (let c = column + 1; c < options.columns.length; c += 1) {
          if ((moved = focusCell(c, row))) break;
        }
        break;
      case 'ArrowUp':
        for (let r = row - 1; r >= 0; r -= 1) if ((moved = focusCell(column, r))) break;
        break;
      case 'ArrowDown':
        for (let r = row + 1; r < 7; r += 1) if ((moved = focusCell(column, r))) break;
        break;
      case 'Home':
        // Home means "jump to today" here, not the first cell of the grid.
        if (todayCell) {
          focusElement(todayCell);
          moved = true;
        }
        break;
      default:
        return;
    }
    // Only swallow the key when focus actually moved, so an edge press can
    // still scroll the page.
    if (moved) event.preventDefault();
  }

  options.columns.forEach((column, columnIndex) => {
    column.forEach((dateKey, rowIndex) => {
      if (dateKey === null) {
        // Keep the 7-row column shape without offering a clickable future day.
        const placeholder = document.createElement('span');
        placeholder.className = 'heatmap-cell is-future';
        placeholder.setAttribute('aria-hidden', 'true');
        grid.append(placeholder);
        return;
      }

      const fill = options.fillFor(dateKey);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'heatmap-cell';
      cell.dataset.filled = fill ? 'true' : 'false';
      cell.dataset.focusKey = `${prefix}${dateKey}`;
      cell.dataset.dateKey = dateKey;
      const cellLabel = options.labelFor(dateKey);
      cell.setAttribute('aria-label', cellLabel);
      // Styled tooltip on hover and keyboard focus; mirrors the accessible name.
      cell.addEventListener('mouseenter', () => showTooltip(cell, cellLabel));
      cell.addEventListener('mouseleave', hideTooltip);
      cell.addEventListener('focus', () => showTooltip(cell, cellLabel));
      cell.addEventListener('blur', hideTooltip);
      if (dialog) {
        cell.setAttribute('aria-haspopup', 'dialog');
      } else {
        cell.setAttribute('aria-pressed', fill ? 'true' : 'false');
      }
      if (fill) {
        // Bright pastels glare in light mode; blend them slightly toward the card.
        const paintedFill = softFills ? blendColor(fill, raisedToken, 0.85) : fill;
        cell.style.backgroundColor = paintedFill;
        cell.style.boxShadow = `inset 0 0 0 1px ${deriveEdge(paintedFill, edgeToken, emptyToken)}`;
      } else if (options.emptyFill) {
        cell.style.backgroundColor = options.emptyFill;
      }
      if (dateKey === todayKey) {
        cell.classList.add('is-today');
        todayCell = cell;
      }
      cell.tabIndex = -1;
      cell.disabled = options.disabled ?? false;
      cell.addEventListener('keydown', (event) => handleKey(event, columnIndex, rowIndex));
      if (options.onSelect) {
        cell.addEventListener('click', () => {
          if (suppressClick) return;
          options.onSelect?.(dateKey);
        });
      }
      cells.set(`${columnIndex}:${rowIndex}`, cell);
      order.push(cell);
      grid.append(cell);
    });
  });

  // Tab lands on today, or on the newest day when today is outside the grid.
  const tabbableCell: HTMLButtonElement | null = todayCell ?? order.at(-1) ?? null;
  if (tabbableCell) tabbableCell.tabIndex = 0;

  inner.append(monthRow, grid);
  scroll.append(inner);
  wrapper.append(gutter, scroll);

  // Land on the current week on first render; on rebuilds keep the offset the
  // caller captured so the cell the user clicked stays where it was.
  requestAnimationFrame(() => {
    scroll.scrollLeft = options.scrollLeft ?? scroll.scrollWidth;
  });

  return wrapper;
}
