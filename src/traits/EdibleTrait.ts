/**
 * EdibleTrait - Marks an item as edible food
 *
 * Items with this trait can be consumed by pawns to restore hunger.
 * Optionally tracks freshness that decays over time.
 */

import { BaseTrait, TraitRegistry } from '../core/Trait.js';
import type { EdibleTraitData, INode, IGame } from '../core/types.js';
import { getLogger } from '../core/Logger.js';
import type { NeedsTrait } from './NeedsTrait.js';

export class EdibleTrait extends BaseTrait {
  readonly type = 'edible';

  /** How much hunger is restored when consumed (0-100) */
  nutrition: number;

  /** Current freshness level (0-100, 100 = fresh) */
  freshness: number;

  /** Freshness decay per tick (0 = doesn't decay) */
  decayRate: number;

  constructor(data: unknown) {
    super();
    const d = data as EdibleTraitData;
    const logger = getLogger();

    // Validate and set nutrition
    if (typeof d.nutrition !== 'number' || d.nutrition <= 0) {
      logger.warn(`EdibleTrait: nutrition must be positive, got ${d.nutrition}, using 10`);
      this.nutrition = 10;
    } else {
      this.nutrition = d.nutrition;
    }

    // Set freshness (default 100 = fresh)
    this.freshness = d.freshness ?? 100;

    // Set decay rate (default 0 = doesn't decay)
    this.decayRate = d.decayRate ?? 0;
  }

  /**
   * Process freshness decay each tick.
   */
  tick(_node: INode, _game: IGame): void {
    if (this.decayRate > 0 && this.freshness > 0) {
      this.freshness = Math.max(0, this.freshness - this.decayRate);
    }
  }

  /**
   * Check if the food is spoiled.
   */
  isSpoiled(): boolean {
    return this.freshness <= 0;
  }

  /**
   * Consume this food item.
   * Restores hunger to the pawn and removes the item from the world.
   * @returns The nutrition value that was consumed
   */
  consume(foodNode: INode, pawn: INode, game: IGame): number {
    const needs = pawn.getTrait<NeedsTrait>('needs');
    if (!needs) {
      game.logger.warn(`EdibleTrait: ${pawn.name} has no NeedsTrait, cannot eat`);
      return 0;
    }

    // Calculate effective nutrition (reduced if spoiled)
    const effectiveNutrition = this.isSpoiled()
      ? Math.floor(this.nutrition * 0.5)  // Half nutrition if spoiled
      : this.nutrition;

    // Restore hunger
    needs.eat(effectiveNutrition);

    // Log the eating
    game.log(`${pawn.name} ate ${foodNode.name}`);

    // Remove food from world
    if (foodNode.parent) {
      foodNode.parent.removeChild(foodNode);
      game.unregisterNode(foodNode);
    }

    return effectiveNutrition;
  }

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      nutrition: this.nutrition,
      freshness: this.freshness,
      decayRate: this.decayRate,
    };
  }
}

// Register the trait
TraitRegistry.register('edible', EdibleTrait);
