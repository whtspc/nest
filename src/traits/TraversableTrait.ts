/**
 * TraversableTrait - Defines traversal cost for containers
 *
 * Only containers (places you can enter/be inside) should have this trait.
 * The stepCost determines how many ticks it takes to walk past each child.
 * Terrain modifiers can adjust the base cost.
 *
 * Trees, beds, items do NOT have this trait - they're just obstacles to walk past.
 */

import { BaseTrait, TraitRegistry } from '../core/Trait.js';
import type { TraversableTraitData } from '../core/types.js';
import { TERRAIN_MODIFIERS } from '../core/types.js';
import { getLogger } from '../core/Logger.js';

export class TraversableTrait extends BaseTrait {
  readonly type = 'traversable';

  /**
   * Base ticks per position step.
   * Walking from position N to position M costs |N - M| × stepCost × terrainModifier
   */
  stepCost: number;

  /**
   * Terrain type name for modifier lookup.
   * Examples: 'open', 'road', 'forest', 'dense_forest', 'mountain', 'swamp'
   */
  terrain?: string;

  /**
   * Direct terrain modifier override.
   * If not set, uses TERRAIN_MODIFIERS[terrain] or defaults to 1.0
   */
  terrainModifier: number;

  constructor(data: unknown) {
    super();
    const d = data as TraversableTraitData;
    const logger = getLogger();

    // Validate stepCost (must be > 0)
    if (typeof d.stepCost !== 'number' || d.stepCost <= 0) {
      logger.warn(`TraversableTrait: stepCost must be > 0, got ${d.stepCost}, using 1`);
      this.stepCost = 1;
    } else {
      this.stepCost = d.stepCost;
    }

    this.terrain = d.terrain;

    // Determine terrain modifier: explicit override > terrain lookup > default 1.0
    if (d.terrainModifier !== undefined) {
      if (typeof d.terrainModifier !== 'number' || d.terrainModifier <= 0) {
        logger.warn(`TraversableTrait: terrainModifier must be > 0, got ${d.terrainModifier}, using 1.0`);
        this.terrainModifier = 1.0;
      } else {
        this.terrainModifier = d.terrainModifier;
      }
    } else if (d.terrain && TERRAIN_MODIFIERS[d.terrain] !== undefined) {
      this.terrainModifier = TERRAIN_MODIFIERS[d.terrain];
    } else {
      this.terrainModifier = 1.0;
    }
  }

  /**
   * Get the effective cost to move one position in this container.
   * Cost = stepCost × terrainModifier
   */
  getEffectiveStepCost(): number {
    return this.stepCost * this.terrainModifier;
  }

  /**
   * No tick behavior for TraversableTrait - it's purely descriptive.
   */
  // tick is not implemented - traversable properties don't change over time

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      stepCost: this.stepCost,
      terrain: this.terrain,
      terrainModifier: this.terrainModifier,
    };
  }
}

// Register the trait
TraitRegistry.register('traversable', TraversableTrait);
