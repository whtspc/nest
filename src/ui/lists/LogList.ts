/**
 * LogList - Event log list view
 *
 * Displays game events in reverse chronological order.
 * Has a back row at index 0 for navigation.
 */

import { BaseList } from './BaseList.js';
import type { ListConfig, ColumnDef, ListContext } from './types.js';
import type { LogEntry } from '../state/UIState.js';

export class LogList extends BaseList<LogEntry> {
  readonly id = 'log';

  private _onBack: () => void;

  constructor(options: { onBack: () => void }) {
    super();
    this._onBack = options.onBack;
  }

  get config(): ListConfig<LogEntry> {
    return {
      columns: this.buildColumns(),
      hasBackRow: true,
      backRow: {
        icon: '<',
        name: '..',
        onActivate: () => this._onBack(),
      },
      selectable: true,
      onBack: () => this._onBack(),
      emptyMessage: 'No events recorded yet',
    };
  }

  private buildColumns(): ColumnDef<LogEntry>[] {
    return [
      {
        className: 'prefix',
        getText: (_, index, context) => {
          // rowIndex includes back row offset, so we add 1 to itemIndex
          const rowIndex = index;
          return context.selectedIndex === rowIndex ? '>' : ' ';
        },
      },
      {
        className: 'icon',
        getText: () => '*',
        getClasses: () => 'log-icon',
      },
      {
        className: 'log-tick',
        getText: (entry) => `[${entry.tick}]`,
      },
      {
        className: 'name',
        getText: (entry) => ` ${entry.message}`,
      },
    ];
  }

  /**
   * Override to handle empty state message rendering differently.
   * The original showed a row with icon and dim text.
   */
  protected override renderEmptyState(container: HTMLElement): void {
    const row = document.createElement('div');
    row.className = 'world-row';
    row.innerHTML = '<span class="prefix"> </span><span class="icon">-</span><span class="name dim">No events recorded yet</span>';
    container.appendChild(row);
  }

  /**
   * Override render to show empty state after back row if list is empty.
   */
  override render(container: HTMLElement): void {
    container.innerHTML = '';

    // Always render back row
    if (this.config.hasBackRow && this.config.backRow) {
      const isSelected = this._selectedIndex === 0;
      this.renderBackRow(container, isSelected);
    }

    // Show empty message or entries
    if (this._items.length === 0) {
      this.renderEmptyState(container);
      return;
    }

    // Render items
    const startIndex = 1; // After back row
    this._items.forEach((item, itemIndex) => {
      const rowIndex = startIndex + itemIndex;
      const isSelected = this._selectedIndex === rowIndex;
      this.renderRow(container, item, rowIndex, itemIndex, isSelected);
    });
  }
}
