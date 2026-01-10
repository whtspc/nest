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
 * - Tracks required resources and delivered quantities
 * - Tracks work progress across multiple work parts
 * - Transitions to final building when all work parts complete
 */
export class BlueprintTrait extends BaseTrait {
  readonly type = 'blueprint';

  /** The definition ID of the building being constructed */
  buildingId: string;

  /** Required resources: item definition ID -> quantity needed */
  requiredResources: Map<string, number>;

  /** Delivered resources: item definition ID -> quantity delivered */
  resourcesDelivered: Map<string, number>;

  /** Work parts that must be completed */
  workParts: WorkPart[];

  /** Index of the current work part being worked on */
  currentWorkPart: number;

  constructor(data: unknown) {
    super();
    const d = data as BlueprintTraitData;

    this.buildingId = d.buildingId;

    // Initialize resource maps
    this.requiredResources = new Map(Object.entries(d.requiredResources || {}));
    this.resourcesDelivered = new Map();

    // Initialize work parts
    this.workParts = (d.workParts || []).map(wp => ({
      duration: wp.duration,
      completed: false,
    }));
    this.currentWorkPart = 0;
  }

  /**
   * Check if all required resources have been delivered
   */
  hasAllResources(): boolean {
    for (const [resourceId, required] of this.requiredResources) {
      const delivered = this.resourcesDelivered.get(resourceId) || 0;
      if (delivered < required) {
        return false;
      }
    }
    return true;
  }

  /**
   * Get the current work part being worked on, or null if all complete
   */
  getCurrentWorkPart(): WorkPart | null {
    if (this.currentWorkPart >= this.workParts.length) {
      return null;
    }
    return this.workParts[this.currentWorkPart];
  }

  /**
   * Mark the current work part as complete and advance to next
   */
  completeCurrentWorkPart(): void {
    if (this.currentWorkPart < this.workParts.length) {
      this.workParts[this.currentWorkPart].completed = true;
      this.currentWorkPart++;
    }
  }

  /**
   * Check if all work parts are complete
   */
  isFullyBuilt(): boolean {
    return this.currentWorkPart >= this.workParts.length;
  }

  /**
   * Get a summary of missing resources
   */
  getMissingResources(): Map<string, number> {
    const missing = new Map<string, number>();
    for (const [resourceId, required] of this.requiredResources) {
      const delivered = this.resourcesDelivered.get(resourceId) || 0;
      if (delivered < required) {
        missing.set(resourceId, required - delivered);
      }
    }
    return missing;
  }

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      buildingId: this.buildingId,
      requiredResources: Object.fromEntries(this.requiredResources),
      resourcesDelivered: Object.fromEntries(this.resourcesDelivered),
      workParts: this.workParts,
      currentWorkPart: this.currentWorkPart,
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
}

// Register the trait
TraitRegistry.register('blueprint', BlueprintTrait);
