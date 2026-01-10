import { BaseTrait, TraitRegistry } from '../core/Trait.js';

/**
 * BuildableTrait - Indicates a location where buildings can be constructed
 * Only nodes with this trait can have blueprints placed in them
 */
export class BuildableTrait extends BaseTrait {
  readonly type = 'buildable';

  constructor(data?: unknown) {
    super();
  }

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
    };
  }
}

// Register the trait
TraitRegistry.register('buildable', BuildableTrait);
