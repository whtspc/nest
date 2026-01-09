/**
 * ScaleValidator - Validates scale hierarchy when adding children.
 *
 * Rule: A child's scale must be <= parent's scale.
 * Example: An Item (scale 1) can go inside a Container (scale 2),
 *          but a Room (scale 4) cannot go inside a Container (scale 2).
 */

import type { INode, IAddChildValidator, ValidationResult, ITrait } from '../types.js';
import { SCALE_NAMES } from '../types.js';

// Local interface for LocationTrait (to avoid circular imports)
interface LocationTrait extends ITrait {
  scale: number;
}

/**
 * Get a node's scale from its LocationTrait.
 * Returns 0 if no LocationTrait is present.
 */
function getScale(node: INode): number {
  const location = node.getTrait<LocationTrait>('location');
  return location?.scale ?? 0;
}

/**
 * Get human-readable name for a scale value.
 */
function getScaleName(scale: number): string {
  return SCALE_NAMES[scale as keyof typeof SCALE_NAMES] || `Scale ${scale}`;
}

export class ScaleValidator implements IAddChildValidator {
  /**
   * Validate that child's scale is <= parent's scale.
   */
  validate(parent: INode, child: INode): ValidationResult {
    const parentScale = getScale(parent);
    const childScale = getScale(child);

    if (childScale > parentScale) {
      return {
        valid: false,
        reason: `Scale violation: ${getScaleName(childScale)} (scale ${childScale}) ` +
                `cannot go inside ${getScaleName(parentScale)} (scale ${parentScale}). ` +
                `Child scale must be <= parent scale.`,
      };
    }

    return { valid: true };
  }
}
