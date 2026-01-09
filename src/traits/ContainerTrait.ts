/**
 * ContainerTrait - Defines a node that can hold other nodes
 *
 * - capacity: Maximum total size of children (HARD LIMIT - enforced by Node.addChild)
 * - filter: Optional category filter for what can be added
 */

import { BaseTrait, TraitRegistry } from '../core/Trait.js';
import type { ContainerTraitData } from '../core/types.js';

export class ContainerTrait extends BaseTrait {
  readonly type = 'container';

  /**
   * Maximum total size of children.
   * Sum of all children's PhysicalTrait.size must be <= capacity.
   * This is a HARD LIMIT - Node.addChild() will return false if exceeded.
   */
  capacity: number;

  /**
   * Category filter for allowed contents.
   * - ['*'] or undefined = accept anything
   * - ['food'] = only accept items with HaulableTrait.category === 'food'
   * - ['food', 'tool'] = accept food or tools
   */
  filter?: string[];

  constructor(data: unknown) {
    super();
    const d = data as ContainerTraitData;
    this.capacity = Math.max(1, d.capacity);  // Minimum capacity is 1
    this.filter = d.filter;
  }

  /**
   * Check if a category is allowed by this container's filter.
   * @param category - The category to check
   * @returns true if the category is allowed
   */
  allowsCategory(category: string): boolean {
    // No filter or ['*'] = accept anything
    if (!this.filter || this.filter.length === 0 || this.filter.includes('*')) {
      return true;
    }
    return this.filter.includes(category);
  }

  /**
   * No tick behavior for ContainerTrait - it's purely descriptive.
   */
  // tick is not implemented - container properties don't change over time

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      capacity: this.capacity,
      filter: this.filter,
    };
  }
}

// Register the trait
TraitRegistry.register('container', ContainerTrait);
