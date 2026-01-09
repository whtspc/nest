/**
 * CapacityValidator - Validates capacity limits when adding children.
 *
 * Rule: If parent has ContainerTrait, the sum of children sizes
 *       must not exceed the container's capacity.
 */

import type { INode, IAddChildValidator, ValidationResult, ITrait } from '../types.js';

// Local interfaces to avoid circular imports
interface PhysicalTrait extends ITrait {
  size: number;
  weight?: number;
}

interface ContainerTrait extends ITrait {
  capacity: number;
  filter?: string[];
}

/**
 * Get a node's size from its PhysicalTrait.
 * Returns 1 if no PhysicalTrait is present (default size).
 */
function getSize(node: INode): number {
  const physical = node.getTrait<PhysicalTrait>('physical');
  return physical?.size ?? 1;
}

/**
 * Calculate the total size of all children in a node.
 */
function getUsedCapacity(node: INode): number {
  return node.children.reduce((sum, child) => {
    return sum + getSize(child);
  }, 0);
}

export class CapacityValidator implements IAddChildValidator {
  /**
   * Validate that adding child won't exceed parent's capacity.
   * If parent has no ContainerTrait, validation passes (no limit).
   */
  validate(parent: INode, child: INode): ValidationResult {
    const container = parent.getTrait<ContainerTrait>('container');

    // No container trait = no capacity limit
    if (!container) {
      return { valid: true };
    }

    const childSize = getSize(child);
    const currentUsed = getUsedCapacity(parent);
    const wouldUse = currentUsed + childSize;

    if (wouldUse > container.capacity) {
      return {
        valid: false,
        reason: `Capacity exceeded: ${wouldUse}/${container.capacity} ` +
                `(adding ${childSize} to ${currentUsed} used)`,
      };
    }

    return { valid: true };
  }
}

/**
 * Utility function to get remaining capacity of a node.
 * Useful for UI display and task planning.
 */
export function getRemainingCapacity(node: INode): number {
  const container = node.getTrait<ContainerTrait>('container');
  if (!container) return 0;
  return container.capacity - getUsedCapacity(node);
}

/**
 * Utility function to get used capacity of a node.
 * Exported for reuse (e.g., in HaulTaskGenerator).
 */
export function getNodeUsedCapacity(node: INode): number {
  return getUsedCapacity(node);
}
