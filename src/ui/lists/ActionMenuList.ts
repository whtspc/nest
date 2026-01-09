/**
 * ActionMenuList - Action menu list view
 *
 * Displays available actions for a selected node.
 * Has a back row at index 0 for closing the menu.
 */

import { BaseList } from './BaseList.js';
import type { ListConfig, ColumnDef, ListContext } from './types.js';
import type { ActionMenuItem } from '../../core/types.js';

export class ActionMenuList extends BaseList<ActionMenuItem> {
  readonly id = 'actionMenu';

  private _onClose: () => void;
  private _onExecute: (action: ActionMenuItem, index: number) => void;

  constructor(options: {
    onClose: () => void;
    onExecute: (action: ActionMenuItem, index: number) => void;
  }) {
    super();
    this._onClose = options.onClose;
    this._onExecute = options.onExecute;
  }

  get config(): ListConfig<ActionMenuItem> {
    return {
      columns: this.buildColumns(),
      hasBackRow: true,
      backRow: {
        icon: '<',
        name: '..',
        onActivate: () => this._onClose(),
      },
      selectable: true,
      getRowClass: (action) => action.enabled ? '' : 'disabled',
      onActivate: (action, index) => {
        if (action.enabled) {
          // Convert from row index (includes back row) to item index
          const itemIndex = this.config.hasBackRow ? index - 1 : index;
          this._onExecute(action, itemIndex);
        }
      },
      onBack: () => this._onClose(),
      emptyMessage: 'No actions available',
    };
  }

  private buildColumns(): ColumnDef<ActionMenuItem>[] {
    return [
      {
        className: 'prefix',
        getText: (_, index, context) => {
          const rowIndex = index;
          return context.selectedIndex === rowIndex ? '>' : ' ';
        },
      },
      {
        className: 'icon',
        getText: () => '-',
      },
      {
        className: 'name',
        getText: (action) => action.name,
        getClasses: (action) => action.enabled ? '' : 'dim',
      },
    ];
  }

  /**
   * Override renderRow to handle disabled action styling.
   */
  protected override renderRow(
    container: HTMLElement,
    item: ActionMenuItem,
    rowIndex: number,
    itemIndex: number,
    isSelected: boolean
  ): void {
    const row = document.createElement('div');

    // Build row class
    const baseClass = 'world-row';
    const disabledClass = item.enabled ? '' : ' disabled';
    const selectedClass = isSelected ? ' selected' : '';
    row.className = `${baseClass}${disabledClass}${selectedClass}`;

    const context: ListContext = {
      selectedIndex: this._selectedIndex,
      isBackRow: false,
      isParentRow: false,
    };

    // Render each column
    for (const colDef of this.config.columns) {
      const text = colDef.getText(item, rowIndex, context);
      const span = document.createElement('span');
      span.className = colDef.className;
      span.textContent = text;

      // Apply dim style for disabled actions on name column
      if (colDef.className === 'name' && !item.enabled) {
        span.style.color = 'var(--term-dim)';
      }

      row.appendChild(span);
    }

    container.appendChild(row);
  }
}
