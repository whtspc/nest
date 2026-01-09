/**
 * HarvestableTrait - Makes a node harvestable for resources
 *
 * Composable with any node - trees, bushes, ore deposits, scrap piles, etc.
 * When harvested, yields items defined in the yields array.
 */

import { BaseTrait, TraitRegistry } from '../core/Trait.js';
import type { HarvestableTraitData, IActionableTrait, ActionMenuItem } from '../core/types.js';
import { getLogger } from '../core/Logger.js';

export class HarvestableTrait extends BaseTrait implements IActionableTrait {
  readonly type = 'harvestable';

  /**
   * What items this yields when harvested.
   * Each entry: { item: definitionId, quantity: [min, max] }
   */
  yields: Array<{ item: string; quantity: [number, number] }>;

  /**
   * Ticks required to complete one harvest cycle.
   */
  duration: number;

  /**
   * Ticks until this resource respawns after being depleted.
   * If undefined, never respawns.
   */
  respawnTicks?: number;

  /**
   * Whether this has been harvested and is waiting to respawn.
   */
  depleted: boolean = false;

  /**
   * Tick when this was last harvested (for respawn timing).
   */
  depletedAt?: number;

  /**
   * Whether a harvest task has been designated for this node.
   */
  designated: boolean = false;

  constructor(data: unknown) {
    super();
    const d = data as HarvestableTraitData;
    const logger = getLogger();

    // Validate yields
    if (!d.yields || !Array.isArray(d.yields) || d.yields.length === 0) {
      logger.warn('HarvestableTrait: yields must be a non-empty array, using default');
      this.yields = [{ item: 'item:unknown', quantity: [1, 1] }];
    } else {
      this.yields = d.yields;
    }

    // Validate duration (must be positive)
    if (typeof d.duration !== 'number' || d.duration <= 0) {
      logger.warn(`HarvestableTrait: duration must be > 0, got ${d.duration}, using 1`);
      this.duration = 1;
    } else {
      this.duration = d.duration;
    }

    // Validate respawnTicks (must be positive if provided)
    if (d.respawnTicks !== undefined && (typeof d.respawnTicks !== 'number' || d.respawnTicks <= 0)) {
      logger.warn(`HarvestableTrait: respawnTicks must be > 0, got ${d.respawnTicks}, ignoring`);
      this.respawnTicks = undefined;
    } else {
      this.respawnTicks = d.respawnTicks;
    }
  }

  /**
   * Handle respawning if applicable.
   */
  tick(node: unknown, game: { tick: number }): void {
    if (this.depleted && this.respawnTicks && this.depletedAt !== undefined) {
      if (game.tick - this.depletedAt >= this.respawnTicks) {
        this.depleted = false;
        this.depletedAt = undefined;
      }
    }
  }

  /**
   * Mark as depleted after harvest completes.
   */
  markDepleted(tick: number): void {
    this.depleted = true;
    this.depletedAt = tick;
    this.designated = false;
  }

  /**
   * Toggle harvest designation.
   */
  toggleDesignation(): boolean {
    if (this.depleted) return false;
    this.designated = !this.designated;
    return this.designated;
  }

  /**
   * Get available actions from this trait.
   * Returns actions that can be shown in the action menu.
   */
  getActions(): ActionMenuItem[] {
    if (this.depleted) {
      return [{ id: 'harvest', name: 'Harvest (depleted)', enabled: false }];
    }
    return [{
      id: 'harvest',
      name: this.designated ? 'Cancel harvest' : 'Harvest',
      enabled: true,
    }];
  }

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      yields: this.yields,
      duration: this.duration,
      respawnTicks: this.respawnTicks,
      depleted: this.depleted,
      depletedAt: this.depletedAt,
      designated: this.designated,
    };
  }
}

TraitRegistry.register('harvestable', HarvestableTrait);
