/**
 * Validators - Composable validation for Node operations.
 *
 * This module provides validators for the addChild operation.
 * Validators can be composed together using CompositeValidator.
 */

import type { INode, IAddChildValidator, ValidationResult } from '../types.js';

// Export individual validators
export { ScaleValidator } from './ScaleValidator.js';
export { CapacityValidator, getRemainingCapacity, getNodeUsedCapacity } from './CapacityValidator.js';

/**
 * CompositeValidator - Chains multiple validators together.
 *
 * Runs validators in order and returns the first failure,
 * or success if all validators pass.
 */
export class CompositeValidator implements IAddChildValidator {
  private validators: IAddChildValidator[];

  constructor(validators: IAddChildValidator[]) {
    this.validators = validators;
  }

  validate(parent: INode, child: INode): ValidationResult {
    for (const validator of this.validators) {
      const result = validator.validate(parent, child);
      if (!result.valid) {
        return result;
      }
    }
    return { valid: true };
  }

  /**
   * Add a validator to the chain.
   */
  add(validator: IAddChildValidator): this {
    this.validators.push(validator);
    return this;
  }
}

// Import for creating default validator
import { ScaleValidator } from './ScaleValidator.js';
import { CapacityValidator } from './CapacityValidator.js';

/**
 * Create the default validator chain used by Node.addChild().
 * Order matters: Scale is checked first (throws), then Capacity (soft fail).
 */
export function createDefaultValidator(): CompositeValidator {
  return new CompositeValidator([
    new ScaleValidator(),
    new CapacityValidator(),
  ]);
}

/**
 * Singleton instance of the default validator.
 * Can be replaced for testing or modding.
 */
let defaultValidator: IAddChildValidator | null = null;

export function getDefaultValidator(): IAddChildValidator {
  if (!defaultValidator) {
    defaultValidator = createDefaultValidator();
  }
  return defaultValidator;
}

export function setDefaultValidator(validator: IAddChildValidator): void {
  defaultValidator = validator;
}
