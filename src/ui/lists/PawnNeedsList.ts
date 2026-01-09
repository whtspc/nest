/**
 * PawnNeedsList - Pawn needs display view
 *
 * Read-only display of pawn needs (hunger, rest, mood).
 * Has a back row but items are not selectable.
 */

import { BaseList } from './BaseList.js';
import type { ListConfig, ColumnDef, ListContext } from './types.js';

/**
 * Need display data structure.
 */
export interface NeedDisplay {
  label: string;
  value: number;
  bar: string;
  colorClass: string;
}

export class PawnNeedsList extends BaseList<NeedDisplay> {
  readonly id = 'pawnNeeds';

  private _onBack: () => void;

  constructor(options: { onBack: () => void }) {
    super();
    this._onBack = options.onBack;
  }

  get config(): ListConfig<NeedDisplay> {
    return {
      columns: this.buildColumns(),
      hasBackRow: true,
      backRow: {
        icon: '<',
        name: '..',
        onActivate: () => this._onBack(),
      },
      selectable: false, // Read-only view
      onBack: () => this._onBack(),
      emptyMessage: 'No needs data',
    };
  }

  private buildColumns(): ColumnDef<NeedDisplay>[] {
    return [
      {
        className: 'prefix',
        getText: () => ' ', // Always unselected since not selectable
      },
      {
        className: 'icon',
        getText: () => '-',
      },
      {
        className: 'name',
        getText: (need) => need.label,
      },
      {
        className: 'suffix',
        getText: (need) => `${need.value}%`,
        getClasses: (need) => need.colorClass,
      },
    ];
  }

  /**
   * Override render to ensure back row is always shown as selected.
   */
  override render(container: HTMLElement): void {
    container.innerHTML = '';

    // Always render back row as selected (since this is read-only)
    if (this.config.backRow) {
      const row = document.createElement('div');
      row.className = 'world-row nav-up selected';

      this.appendColumn(row, 'prefix', '>');
      this.appendColumn(row, 'icon', this.config.backRow.icon);
      this.appendColumn(row, 'name', this.config.backRow.name);

      container.appendChild(row);
    }

    // Handle empty state
    if (this._items.length === 0) {
      const emptyRow = document.createElement('div');
      emptyRow.className = 'world-row';
      emptyRow.innerHTML = '<span class="prefix"> </span><span class="icon">-</span><span class="name dim">No needs data</span>';
      container.appendChild(emptyRow);
      return;
    }

    // Render items (not selectable)
    this._items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'world-row';

      const context: ListContext = {
        selectedIndex: 0, // Back row is always selected
        isBackRow: false,
        isParentRow: false,
      };

      for (const colDef of this.config.columns) {
        const text = colDef.getText(item, 0, context);
        const extraClasses = colDef.getClasses?.(item, 0, context) ?? '';
        this.appendColumn(row, colDef.className, text, extraClasses);
      }

      container.appendChild(row);
    });
  }

  /**
   * Override handleInput since this is a read-only view.
   * Any directional key returns to pawn detail.
   */
  override handleInput(key: string, event: KeyboardEvent): boolean {
    switch (key) {
      case 'ArrowUp':
      case 'ArrowDown':
      case 'ArrowRight':
      case 'ArrowLeft':
      case 'Escape':
        event.preventDefault();
        this._onBack();
        return true;
      default:
        return false;
    }
  }
}
