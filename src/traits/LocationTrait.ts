/**
 * LocationTrait - Defines a node as a place in the world hierarchy
 *
 * CRITICAL PROPERTIES:
 * - scale: 1-7, enforced by Node.addChild() - determines what can contain what
 * - primaryAction: action triggered by X key when this node is selected
 *
 * NOTE: traversalCost and internalSize have been removed.
 * Use TraversableTrait for movement costs on containers.
 */

import { BaseTrait, TraitRegistry } from '../core/Trait.js';
import type { LocationTraitData } from '../core/types.js';
import { Scale } from '../core/types.js';
import { getLogger } from '../core/Logger.js';

export class LocationTrait extends BaseTrait {
  readonly type = 'location';

  /**
   * Scale level (1-7):
   * 7 = Region (Desert, Forest)
   * 6 = Zone (Settlement, Camp)
   * 5 = Building (House, Workshop)
   * 4 = Room (Kitchen, Bedroom)
   * 3 = Furniture (Cabinet, Desk)
   * 2 = Container (Drawer, Bag)
   * 1 = Item (Food, Tool)
   */
  scale: Scale;

  /**
   * The action triggered when user presses X on this node.
   * References an action definition ID.
   */
  primaryAction?: string;

  constructor(data: unknown) {
    super();
    const d = data as LocationTraitData;
    const logger = getLogger();

    // Validate scale (must be 1-7)
    if (typeof d.scale !== 'number' || d.scale < Scale.ITEM || d.scale > Scale.REGION) {
      logger.warn(`LocationTrait: scale must be 1-7, got ${d.scale}, using 1 (Item)`);
      this.scale = Scale.ITEM;
    } else {
      this.scale = d.scale;
    }

    this.primaryAction = d.primaryAction;
  }

  /**
   * No tick behavior for LocationTrait - it's purely descriptive.
   */
  // tick is not implemented - locations don't need per-tick processing

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      scale: this.scale,
      primaryAction: this.primaryAction,
    };
  }
}

// Register the trait
TraitRegistry.register('location', LocationTrait);
