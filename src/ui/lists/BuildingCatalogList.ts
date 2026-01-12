/**
 * BuildingCatalogList - Building selection UI
 *
 * Displays available buildings that can be constructed.
 * Accessible via 'B' key when at a buildable location.
 */

import { BaseList } from './BaseList.js';
import type { ListConfig, ColumnDef } from './types.js';
import type { IGame } from '../../core/types.js';

export interface BuildingDefinition {
  id: string;
  name: string;
  description: string;
  buildingData: {
    requiredResources: Record<string, number>;
    workParts: Array<{ duration: number }>;
  };
  finalTraits: Record<string, unknown>;
}

export class BuildingCatalogList extends BaseList<BuildingDefinition> {
  readonly id = 'building-catalog';

  private _game: IGame;
  private _onBack: () => void;
  private _onSelect: (building: BuildingDefinition) => void;

  constructor(options: {
    game: IGame;
    onBack: () => void;
    onSelect: (building: BuildingDefinition) => void;
  }) {
    super();
    this._game = options.game;
    this._onBack = options.onBack;
    this._onSelect = options.onSelect;
  }

  get config(): ListConfig<BuildingDefinition> {
    return {
      columns: this.buildColumns(),
      hasBackRow: true,
      backRow: {
        icon: '↑',
        name: '< .. (back)',
        onActivate: () => this._onBack(),
      },
      selectable: true,
      reorderable: false,
      onBack: () => this._onBack(),
      onActivate: (building) => this._onSelect(building),
      emptyMessage: 'No buildings available',
    };
  }

  private buildColumns(): ColumnDef<BuildingDefinition>[] {
    return [
      {
        className: 'prefix',
        getText: (_, index, context) => {
          return context.selectedIndex === index ? '>' : ' ';
        },
      },
      {
        className: 'building-icon',
        getText: () => '▪',
      },
      {
        className: 'building-name',
        getText: (building) => building.name,
      },
      {
        className: 'building-resources',
        getText: (building) => {
          const resources = building.buildingData.requiredResources;
          const resourceList = Object.entries(resources)
            .map(([id, qty]) => {
              const def = this._game.definitions.get(id) as any;
              const name = def?.name || id.split(':')[1] || id;
              return `${qty}x ${name}`;
            })
            .join(', ');
          return `[${resourceList}]`;
        },
      },
    ];
  }

  /**
   * Refresh the building list from the game's definitions.
   */
  refresh(): void {
    const buildings: BuildingDefinition[] = [];

    // Get all building definitions from game.definitions
    for (const [id, def] of this._game.definitions) {
      if (id.startsWith('building:')) {
        buildings.push(def as BuildingDefinition);
      }
    }

    this.setItems(buildings);
  }
}
