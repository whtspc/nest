/**
 * PawnsList - Pawns list view
 *
 * Displays all pawns in the game world with their status, location, and task.
 * No back row - uses P key to toggle back to world view.
 */

import { BaseList } from './BaseList.js';
import type { ListConfig, ColumnDef, ListContext } from './types.js';
import type { INode } from '../../core/types.js';
import type { ActorTrait } from '../../traits/ActorTrait.js';
import { getPawnStatusIcons, getPawnLocation } from '../rendering/helpers.js';

export class PawnsList extends BaseList<INode> {
  readonly id = 'pawns';

  private _onSelectPawn: (pawn: INode, index: number) => void;
  private _onBack: () => void;

  constructor(options: {
    onSelectPawn: (pawn: INode, index: number) => void;
    onBack: () => void;
  }) {
    super();
    this._onSelectPawn = options.onSelectPawn;
    this._onBack = options.onBack;
  }

  get config(): ListConfig<INode> {
    return {
      columns: this.buildColumns(),
      hasBackRow: false,
      selectable: true,
      getRowClass: () => 'type-item',
      onActivate: (pawn, index) => this._onSelectPawn(pawn, index),
      onBack: () => this._onBack(),
      emptyMessage: 'No pawns found',
    };
  }

  private buildColumns(): ColumnDef<INode>[] {
    return [
      {
        className: 'prefix',
        getText: (_, index, context) => {
          return context.selectedIndex === index ? '>' : ' ';
        },
      },
      {
        className: 'icon',
        getText: () => '+',
      },
      {
        className: 'pawn-name',
        getText: (pawn) => pawn.name,
      },
      {
        className: 'pawn-status',
        getText: (pawn) => getPawnStatusIcons(pawn),
      },
      {
        className: 'pawn-location',
        getText: (pawn) => getPawnLocation(pawn),
      },
      {
        className: 'pawn-task',
        getText: (pawn) => {
          const actor = pawn.getTrait<ActorTrait>('actor');
          return actor?.getStatusText() || 'Idle';
        },
      },
    ];
  }
}
