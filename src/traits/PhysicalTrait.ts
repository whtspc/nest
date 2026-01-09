/**
 * PhysicalTrait - Defines physical properties of a node
 *
 * - size: How much space this node takes up (used for capacity checks)
 * - weight: How heavy this node is (used for carrying/hauling)
 */

import { BaseTrait, TraitRegistry } from '../core/Trait.js';
import type { PhysicalTraitData } from '../core/types.js';

export class PhysicalTrait extends BaseTrait {
  readonly type = 'physical';

  /**
   * How much space this node takes up.
   * Used when checking if it can fit in a container.
   * Must be > 0.
   */
  size: number;

  /**
   * How heavy this node is.
   * Used for carrying capacity and hauling speed.
   * Optional - defaults to size if not specified.
   */
  weight: number;

  constructor(data: unknown) {
    super();
    const d = data as PhysicalTraitData;
    this.size = Math.max(1, d.size);  // Minimum size is 1
    this.weight = d.weight ?? this.size;
  }

  /**
   * No tick behavior for PhysicalTrait - it's purely descriptive.
   */
  // tick is not implemented - physical properties don't change over time

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      size: this.size,
      weight: this.weight,
    };
  }
}

// Register the trait
TraitRegistry.register('physical', PhysicalTrait);
