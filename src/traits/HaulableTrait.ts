/**
 * HaulableTrait - Makes an item haulable to stockpiles
 *
 * Composable with any item node. Items with this trait can be:
 * - Auto-hauled to matching stockpiles
 * - Forbidden/allowed by the player
 * - Filtered by category
 */

import { BaseTrait, TraitRegistry } from '../core/Trait.js';
import type { HaulableTraitData, IActionableTrait, ActionMenuItem } from '../core/types.js';
import { getLogger } from '../core/Logger.js';

export type HaulCategory = 'food' | 'resource' | 'tool' | 'misc';

const VALID_CATEGORIES: readonly HaulCategory[] = ['food', 'resource', 'tool', 'misc'];

export class HaulableTrait extends BaseTrait implements IActionableTrait {
  readonly type = 'haulable';

  /**
   * Category for stockpile filtering.
   * Stockpiles can filter by category to only accept certain items.
   */
  category: HaulCategory;

  /**
   * If true, pawns will not haul this item.
   * Player can toggle this via the action menu.
   */
  forbidden: boolean;

  constructor(data: unknown) {
    super();
    const d = data as HaulableTraitData;
    const logger = getLogger();

    // Validate category
    if (!d.category || !VALID_CATEGORIES.includes(d.category as HaulCategory)) {
      logger.warn(`HaulableTrait: category must be one of ${VALID_CATEGORIES.join(', ')}, got '${d.category}', using 'misc'`);
      this.category = 'misc';
    } else {
      this.category = d.category;
    }

    this.forbidden = d.forbidden ?? false;
  }

  /**
   * Toggle forbidden status.
   */
  toggleForbidden(): boolean {
    this.forbidden = !this.forbidden;
    return this.forbidden;
  }

  /**
   * Get available actions from this trait.
   */
  getActions(): ActionMenuItem[] {
    return [{
      id: 'toggle_forbidden',
      name: this.forbidden ? 'Allow' : 'Forbid',
      enabled: true,
    }];
  }

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      category: this.category,
      forbidden: this.forbidden,
    };
  }
}

TraitRegistry.register('haulable', HaulableTrait);
