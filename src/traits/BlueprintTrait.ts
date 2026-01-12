import { BaseTrait, TraitRegistry } from '../core/Trait.js';
import type { INode, IGame } from '../core/types.js';

/**
 * Work part definition for a building
 */
export interface WorkPart {
  duration: number;  // ticks required to complete this part
  completed: boolean;
}

/**
 * BlueprintTrait - Represents a building under construction
 *
 * Features:
 * - Stores the building definition ID
 * - Tracks required resources and consumed quantities
 * - Detects nearby sibling resources for construction
 * - Tracks work progress across multiple work parts
 * - Transitions to final building when all work parts complete
 */
export class BlueprintTrait extends BaseTrait {
  readonly type = 'blueprint';

  /** The definition ID of the building being constructed */
  buildingId: string;

  /** Required resources: item definition ID -> quantity needed */
  requiredResources: Map<string, number>;

  /** Consumed resources: item definition ID -> quantity consumed during building */
  resourcesConsumed: Map<string, number>;

  /** Work parts that must be completed */
  workParts: WorkPart[];

  constructor(data: unknown) {
    super();
    const d = data as BlueprintTraitData;

    this.buildingId = d.buildingId;

    // Initialize resource maps
    this.requiredResources = new Map(Object.entries(d.requiredResources || {}));
    this.resourcesConsumed = new Map();

    // Load saved resourcesConsumed if available
    if (d.resourcesConsumed) {
      this.resourcesConsumed = new Map(Object.entries(d.resourcesConsumed));
    }

    // Initialize work parts (with saved completion state if available)
    this.workParts = (d.workParts || []).map((wp, index) => ({
      duration: wp.duration,
      completed: (d.workPartsCompleted && d.workPartsCompleted[index]) || false,
    }));
  }

  /**
   * Get total number of resources required across all types
   */
  getTotalResourcesRequired(): number {
    let total = 0;
    for (const count of this.requiredResources.values()) {
      total += count;
    }
    return total;
  }

  /**
   * Get total number of resources consumed so far
   */
  getTotalResourcesConsumed(): number {
    let total = 0;
    for (const count of this.resourcesConsumed.values()) {
      total += count;
    }
    return total;
  }

  /**
   * Get number of resources needed for a specific work part
   */
  getResourcesForPart(_partIndex: number): number {
    const totalParts = this.workParts.length;
    return Math.ceil(this.getTotalResourcesRequired() / totalParts);
  }

  /**
   * Get indices of all incomplete work parts
   */
  getIncompleteWorkParts(): number[] {
    return this.workParts
      .map((part, index) => ({ part, index }))
      .filter(({ part }) => !part.completed)
      .map(({ index }) => index);
  }

  /**
   * Count total nearby sibling resources
   */
  countNearbyResources(blueprintNode: INode, game: IGame): number {
    const nearby = this.findNearbyResources(blueprintNode, game);
    let count = 0;
    for (const nodes of nearby.values()) {
      count += nodes.length;
    }
    return count;
  }

  /**
   * Check if a specific work part can be started (has enough resources)
   */
  canStartWorkPart(partIndex: number, blueprintNode: INode, game: IGame): boolean {
    if (partIndex < 0 || partIndex >= this.workParts.length) return false;
    if (this.workParts[partIndex].completed) return false;

    const resourcesNeeded = this.getResourcesForPart(partIndex);
    const nearbyCount = this.countNearbyResources(blueprintNode, game);
    const alreadyConsumed = this.getTotalResourcesConsumed();

    // How many resources should be consumed before this part ends
    const resourcesPerPart = this.getResourcesForPart(0);
    const targetConsumed = Math.min(
      this.getTotalResourcesRequired(),
      (partIndex + 1) * resourcesPerPart
    );

    // Can start if: consumed + nearby >= target for this part
    return alreadyConsumed + nearbyCount >= targetConsumed;
  }

  /**
   * Complete a specific work part by index
   */
  completeWorkPart(partIndex: number): void {
    if (partIndex >= 0 && partIndex < this.workParts.length) {
      this.workParts[partIndex].completed = true;
    }
  }

  /**
   * Find nearby sibling resources that match required resource types.
   * Returns a map of resource definition ID -> array of matching sibling nodes.
   */
  findNearbyResources(blueprintNode: INode, game: IGame): Map<string, INode[]> {
    const nearby = new Map<string, INode[]>();
    const parent = blueprintNode.parent;
    if (!parent) return nearby;

    // Check each sibling for matching resources
    for (const sibling of parent.children) {
      if (sibling === blueprintNode) continue; // Skip self

      // Check if sibling matches any required resource type
      for (const resourceId of this.requiredResources.keys()) {
        const definition = game.definitions.get(resourceId) as { name: string } | undefined;
        if (definition && sibling.name === definition.name) {
          if (!nearby.has(resourceId)) {
            nearby.set(resourceId, []);
          }
          nearby.get(resourceId)!.push(sibling);
        }
      }
    }

    return nearby;
  }

  /**
   * Check if at least one required resource is nearby as a sibling
   */
  hasAnyResourceNearby(blueprintNode: INode, game: IGame): boolean {
    const nearby = this.findNearbyResources(blueprintNode, game);
    for (const nodes of nearby.values()) {
      if (nodes.length > 0) {
        return true;
      }
    }
    return false;
  }

  /**
   * Check if all required resources are available (consumed + nearby >= required)
   */
  hasAllResourcesAvailable(blueprintNode: INode, game: IGame): boolean {
    const nearby = this.findNearbyResources(blueprintNode, game);

    for (const [resourceId, required] of this.requiredResources) {
      const consumed = this.resourcesConsumed.get(resourceId) || 0;
      const nearbyCount = nearby.get(resourceId)?.length || 0;
      if (consumed + nearbyCount < required) {
        return false;
      }
    }
    return true;
  }

  /**
   * Consume one nearby sibling resource.
   * Returns true if a resource was consumed, false if none available.
   */
  consumeOneResource(blueprintNode: INode, game: IGame): boolean {
    // Check if we've already consumed all required resources
    if (this.getTotalResourcesConsumed() >= this.getTotalResourcesRequired()) {
      return true; // All resources already consumed, work can continue
    }

    const nearby = this.findNearbyResources(blueprintNode, game);

    // Find a resource type that still needs more consumed
    for (const [resourceId, required] of this.requiredResources) {
      const consumed = this.resourcesConsumed.get(resourceId) || 0;
      if (consumed < required) {
        // Check if there's a nearby resource of this type
        const nearbyNodes = nearby.get(resourceId);
        if (nearbyNodes && nearbyNodes.length > 0) {
          // Consume the first available resource
          const resourceNode = nearbyNodes[0];
          game.destroyNode(resourceNode);

          // Track consumption
          this.resourcesConsumed.set(resourceId, consumed + 1);
          return true;
        }
      }
    }

    return false; // No resource available to consume
  }

  /**
   * Check if all work parts are complete
   */
  isFullyBuilt(): boolean {
    return this.workParts.every(part => part.completed);
  }

  /**
   * Get construction progress as a percentage (0-100)
   */
  getProgressPercent(): number {
    if (this.workParts.length === 0) return 0;
    const completedCount = this.workParts.filter(part => part.completed).length;
    return Math.round((completedCount / this.workParts.length) * 100);
  }

  /**
   * Get a summary of missing resources (required - consumed - nearby)
   */
  getMissingResources(blueprintNode: INode, game: IGame): Map<string, number> {
    const missing = new Map<string, number>();
    const nearby = this.findNearbyResources(blueprintNode, game);

    for (const [resourceId, required] of this.requiredResources) {
      const consumed = this.resourcesConsumed.get(resourceId) || 0;
      const nearbyCount = nearby.get(resourceId)?.length || 0;
      const stillNeeded = required - consumed - nearbyCount;
      if (stillNeeded > 0) {
        missing.set(resourceId, stillNeeded);
      }
    }
    return missing;
  }

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      buildingId: this.buildingId,
      requiredResources: Object.fromEntries(this.requiredResources),
      resourcesConsumed: Object.fromEntries(this.resourcesConsumed),
      workParts: this.workParts.map(wp => ({ duration: wp.duration })),
      workPartsCompleted: this.workParts.map(wp => wp.completed),
    };
  }
}

/**
 * Data format for BlueprintTrait
 */
export interface BlueprintTraitData {
  buildingId: string;
  requiredResources: Record<string, number>;
  workParts: Array<{ duration: number }>;
  resourcesConsumed?: Record<string, number>; // For loading saved state
  workPartsCompleted?: boolean[]; // For loading saved state
}

// Register the trait
TraitRegistry.register('blueprint', BlueprintTrait);
