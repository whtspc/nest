/**
 * HaulTaskGenerator - Automatically creates haul tasks for unhauled items
 *
 * Implements ISystem for automatic processing by Game.
 *
 * Optimizations:
 * - Throttled: Only runs every N ticks (configurable)
 * - Cached: Stockpile locations are cached by category
 * - Event-driven: Cache invalidates when stockpiles change
 *
 * Usage:
 *   game.registerSystem(new HaulTaskGenerator());
 */

import type { IGame, INode, ISystem } from '../core/types.js';
import type { HaulableTrait } from '../traits/HaulableTrait.js';
import type { ContainerTrait } from '../traits/ContainerTrait.js';
import type { PhysicalTrait } from '../traits/PhysicalTrait.js';
import type { BlueprintTrait } from '../traits/BlueprintTrait.js';
import { getNodeUsedCapacity } from '../core/validators/index.js';
import { HAUL_GENERATOR_INTERVAL, HAUL_TASK_PRIORITY } from '../core/GameConstants.js';
import { getLogger } from '../core/Logger.js';

export interface HaulTaskGeneratorConfig {
  /** How often to run (in ticks). Default: 10 */
  tickInterval?: number;
}

export class HaulTaskGenerator implements ISystem {
  readonly name = 'HaulTaskGenerator';

  private lastProcessedTick: number = -Infinity;
  private tickInterval: number;

  // Cache: category -> stockpiles that accept that category
  private stockpileCache: Map<string, INode[]> = new Map();
  private cacheValid: boolean = false;

  constructor(config?: HaulTaskGeneratorConfig) {
    this.tickInterval = config?.tickInterval ?? HAUL_GENERATOR_INTERVAL;
  }

  /**
   * Process haul task generation.
   * Respects throttling - will skip if not enough ticks have passed.
   */
  process(game: IGame): void {
    if (!game.world) return;

    // Throttle: only run every N ticks
    if (game.tick - this.lastProcessedTick < this.tickInterval) {
      return;
    }
    this.lastProcessedTick = game.tick;

    // Rebuild cache if invalid (uses trait index for O(1) container lookup)
    if (!this.cacheValid) {
      this.rebuildStockpileCache(game);
    }

    const logger = getLogger();

    // Find all haulable items that need hauling (uses trait index for O(1) lookup)
    const itemsToHaul = this.findItemsNeedingHaul(game);

    let tasksCreated = 0;
    for (const item of itemsToHaul) {
      // Skip if there's already a haul task for this item
      if (game.taskQueue.hasTaskFor(item, 'haul')) continue;

      const haulable = item.getTrait<HaulableTrait>('haulable');
      if (!haulable) continue;

      // Find a stockpile that accepts this category (from cache)
      const stockpile = this.findStockpileForCategory(haulable.category);
      if (!stockpile) continue;

      // Check if stockpile has capacity
      const container = stockpile.getTrait<ContainerTrait>('container');
      if (container) {
        const used = getNodeUsedCapacity(stockpile);
        const itemSize = item.getTrait<PhysicalTrait>('physical')?.size ?? 1;
        if (used + itemSize > container.capacity) continue;
      }

      // Create haul task
      game.taskQueue.addTask('haul', item, stockpile, HAUL_TASK_PRIORITY);
      tasksCreated++;
      logger.debug(`[HaulTask] Created haul task for ${item.name} -> ${stockpile.name}`);
    }

    if (tasksCreated > 0 || itemsToHaul.length > 0) {
      logger.debug(`[HaulTask] Tick ${game.tick}: found ${itemsToHaul.length} items, created ${tasksCreated} tasks, pending=${game.taskQueue.pendingCount}`);
    }
  }

  /**
   * Invalidate the stockpile cache.
   * Call this when stockpiles are created, destroyed, or their filters change.
   */
  invalidateCache(): void {
    this.cacheValid = false;
    this.stockpileCache.clear();
  }

  /**
   * Force immediate processing on next call (ignore throttle).
   */
  forceNextProcess(): void {
    this.lastProcessedTick = -Infinity;
  }

  /**
   * Get the current tick interval.
   */
  getTickInterval(): number {
    return this.tickInterval;
  }

  /**
   * Set a new tick interval.
   */
  setTickInterval(interval: number): void {
    this.tickInterval = Math.max(1, interval);
  }

  // ===========================================================================
  // Private methods
  // ===========================================================================

  /**
   * Rebuild the stockpile cache using trait index for O(1) container lookup.
   */
  private rebuildStockpileCache(game: IGame): void {
    this.stockpileCache.clear();

    // Use trait index for O(1) access to all containers
    for (const node of game.containers) {
      const container = node.getTrait<ContainerTrait>('container');

      if (container?.filter) {
        // This is a filtered container (stockpile)
        for (const category of container.filter) {
          if (category === '*') {
            // Accepts all categories - add to common categories
            this.addToCache('food', node);
            this.addToCache('resource', node);
            this.addToCache('tool', node);
            this.addToCache('misc', node);
          } else {
            this.addToCache(category, node);
          }
        }
      }
    }

    this.cacheValid = true;
  }

  private addToCache(category: string, node: INode): void {
    if (!this.stockpileCache.has(category)) {
      this.stockpileCache.set(category, []);
    }
    this.stockpileCache.get(category)!.push(node);
  }

  /**
   * Find all items that need hauling.
   * Uses game.haulableItems for O(1) indexed access instead of tree traversal.
   */
  private findItemsNeedingHaul(game: IGame): INode[] {
    const items: INode[] = [];

    // Use trait index for O(1) access to all haulable items
    for (const node of game.haulableItems) {
      const haulable = node.getTrait<HaulableTrait>('haulable');

      if (haulable && !haulable.forbidden) {
        // Skip items reserved for blueprint construction
        if (this.isReservedForBlueprint(node, game)) {
          continue;
        }

        // Check if already in a valid stockpile
        if (!this.isInValidStockpile(node, haulable.category)) {
          items.push(node);
        }
      }
    }

    return items;
  }

  /**
   * Check if an item is already in a stockpile that accepts its category.
   */
  private isInValidStockpile(item: INode, category: string): boolean {
    let parent = item.parent;

    while (parent) {
      const container = parent.getTrait<ContainerTrait>('container');
      if (container?.filter && container.allowsCategory(category)) {
        return true;
      }
      parent = parent.parent;
    }

    return false;
  }

  /**
   * Check if an item is reserved for a nearby blueprint that needs it.
   * Items that are siblings of blueprints needing that resource type should not be hauled away.
   */
  private isReservedForBlueprint(item: INode, game: IGame): boolean {
    const parent = item.parent;
    if (!parent) return false;

    // Check siblings for blueprints that need this resource
    for (const sibling of parent.children) {
      if (sibling === item) continue;

      const blueprint = sibling.getTrait<BlueprintTrait>('blueprint');
      if (!blueprint) continue;

      // Check if blueprint needs this resource type
      for (const [resourceId] of blueprint.requiredResources) {
        const def = game.definitions.get(resourceId) as { name: string } | undefined;
        if (def && item.name === def.name) {
          // Check if blueprint still needs more of this resource
          const consumed = blueprint.resourcesConsumed.get(resourceId) || 0;
          const required = blueprint.requiredResources.get(resourceId) || 0;
          if (consumed < required) {
            return true; // This item is reserved for construction
          }
        }
      }
    }
    return false;
  }

  /**
   * Find a stockpile that accepts a given category (from cache).
   * Returns the first stockpile with available capacity.
   */
  private findStockpileForCategory(category: string): INode | null {
    const stockpiles = this.stockpileCache.get(category);
    if (!stockpiles || stockpiles.length === 0) {
      return null;
    }

    // Return first stockpile (could add capacity/distance heuristics)
    return stockpiles[0];
  }
}

// ===========================================================================
// Legacy function for backward compatibility
// ===========================================================================

// Singleton instance for legacy usage
let legacyGenerator: HaulTaskGenerator | null = null;

/**
 * @deprecated Use HaulTaskGenerator class instead for better performance.
 * This function is kept for backward compatibility.
 */
export function generateHaulTasks(game: IGame): void {
  if (!legacyGenerator) {
    // Create with interval of 1 to match legacy behavior (every tick)
    // In practice, main.ts should switch to the class and use throttling
    legacyGenerator = new HaulTaskGenerator({ tickInterval: 1 });
  }
  legacyGenerator.process(game);
}

/**
 * Get or create the singleton HaulTaskGenerator instance.
 * Useful for accessing cache invalidation from other systems.
 */
export function getHaulTaskGenerator(): HaulTaskGenerator {
  if (!legacyGenerator) {
    legacyGenerator = new HaulTaskGenerator({ tickInterval: HAUL_GENERATOR_INTERVAL });
  }
  return legacyGenerator;
}
