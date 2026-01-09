/**
 * PawnDetailList - Pawn detail menu list view
 *
 * Displays menu items for pawn details (inventory, needs, physical, history, relationships).
 * First item is always the back navigation row.
 */

import { BaseList } from './BaseList.js';
import type { ListConfig, ColumnDef, ListContext } from './types.js';
import type { PawnDetailItem } from '../state/UIState.js';

export class PawnDetailList extends BaseList<PawnDetailItem> {
  readonly id = 'pawnDetail';

  private _onBack: () => void;
  private _onSelectItem: (item: PawnDetailItem, index: number) => void;

  constructor(options: {
    onBack: () => void;
    onSelectItem: (item: PawnDetailItem, index: number) => void;
  }) {
    super();
    this._onBack = options.onBack;
    this._onSelectItem = options.onSelectItem;
  }

  get config(): ListConfig<PawnDetailItem> {
    return {
      columns: this.buildColumns(),
      hasBackRow: false, // Back row is part of items from getPawnDetailItems
      selectable: true,
      getRowClass: (item) => item.isBack ? 'nav-up' : '',
      onActivate: (item, index) => {
        if (item.isBack) {
          this._onBack();
        } else {
          this._onSelectItem(item, index);
        }
      },
      onBack: () => this._onBack(),
      emptyMessage: 'No details available',
    };
  }

  private buildColumns(): ColumnDef<PawnDetailItem>[] {
    return [
      {
        className: 'prefix',
        getText: (_, index, context) => {
          return context.selectedIndex === index ? '>' : ' ';
        },
      },
      {
        className: 'icon',
        getText: (item) => item.isBack ? '<' : '+',
      },
      {
        className: 'name',
        getText: (item) => item.name,
      },
      {
        className: 'suffix',
        getText: (item) => item.suffix,
      },
    ];
  }
}
