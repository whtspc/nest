/**
 * Trait System - Composition over inheritance
 *
 * Traits define capabilities that can be attached to any Node.
 * Each trait handles its own tick logic. The Node just iterates.
 */

import type { ITrait, INode, IGame, TraitConstructor, ITraitRegistry } from './types.js';
import { getLogger } from './Logger.js';

/**
 * Base class for all traits.
 * Extend this to create new trait types.
 */
export abstract class BaseTrait implements ITrait {
  abstract readonly type: string;

  /**
   * Called each game tick. Override in subclasses for time-based behavior.
   */
  tick?(node: INode, game: IGame): void;

  /**
   * Serialize trait data for saving/loading.
   */
  toJSON(): Record<string, unknown> {
    const result: Record<string, unknown> = { type: this.type };

    // Copy all own properties except 'type' (already added)
    for (const key of Object.keys(this)) {
      if (key !== 'type') {
        result[key] = (this as Record<string, unknown>)[key];
      }
    }

    return result;
  }
}

/**
 * Registry for dynamic trait creation.
 * All trait types must be registered here before they can be used.
 * This enables moddability - mods can register custom traits.
 *
 * Can be used as:
 * 1. Static methods (backwards compatible, uses default singleton)
 * 2. Instance methods (for dependency injection and testing)
 */
export class TraitRegistry implements ITraitRegistry {
  private traits = new Map<string, TraitConstructor>();

  /**
   * Register a trait class for a given type name.
   * @param type - The type string (e.g., 'location', 'physical', 'edible')
   * @param TraitClass - The trait class constructor
   */
  register<T extends ITrait>(type: string, TraitClass: TraitConstructor<T>): void {
    if (this.traits.has(type)) {
      getLogger().warn(`TraitRegistry: Overwriting existing trait type '${type}'`);
    }
    this.traits.set(type, TraitClass as TraitConstructor);
  }

  /**
   * Create a trait instance from a type name and data.
   * @param type - The registered type name
   * @param data - Data to pass to the trait constructor
   * @returns A new trait instance
   * @throws Error if trait type is not registered
   */
  create(type: string, data: unknown): ITrait {
    const TraitClass = this.traits.get(type);
    if (!TraitClass) {
      throw new Error(`TraitRegistry: Unknown trait type '${type}'. Did you forget to register it?`);
    }
    return new TraitClass(data);
  }

  /**
   * Check if a trait type is registered.
   */
  has(type: string): boolean {
    return this.traits.has(type);
  }

  /**
   * Get all registered trait type names.
   */
  getRegisteredTypes(): string[] {
    return Array.from(this.traits.keys());
  }

  /**
   * Unregister a trait type (mainly for testing).
   */
  unregister(type: string): boolean {
    return this.traits.delete(type);
  }

  /**
   * Clear all registered traits (mainly for testing).
   */
  clear(): void {
    this.traits.clear();
  }

  // ===========================================================================
  // Static API - Backwards compatible, delegates to default singleton
  // ===========================================================================

  private static defaultInstance: TraitRegistry | null = null;

  private static getDefault(): TraitRegistry {
    if (!TraitRegistry.defaultInstance) {
      TraitRegistry.defaultInstance = new TraitRegistry();
    }
    return TraitRegistry.defaultInstance;
  }

  /**
   * Register a trait class (static, uses default singleton).
   */
  static register<T extends ITrait>(type: string, TraitClass: TraitConstructor<T>): void {
    TraitRegistry.getDefault().register(type, TraitClass);
  }

  /**
   * Create a trait instance (static, uses default singleton).
   */
  static create(type: string, data: unknown): ITrait {
    return TraitRegistry.getDefault().create(type, data);
  }

  /**
   * Check if a trait type is registered (static, uses default singleton).
   */
  static has(type: string): boolean {
    return TraitRegistry.getDefault().has(type);
  }

  /**
   * Get all registered trait type names (static, uses default singleton).
   */
  static getRegisteredTypes(): string[] {
    return TraitRegistry.getDefault().getRegisteredTypes();
  }

  /**
   * Unregister a trait type (static, uses default singleton).
   */
  static unregister(type: string): boolean {
    return TraitRegistry.getDefault().unregister(type);
  }

  /**
   * Clear all registered traits (static, uses default singleton).
   */
  static clear(): void {
    TraitRegistry.getDefault().clear();
  }
}

// =============================================================================
// Current Registry - Used by Node for trait creation
// =============================================================================

/**
 * The currently active trait registry.
 * Node uses this when creating traits from data.
 * Defaults to the TraitRegistry singleton.
 */
let currentRegistry: ITraitRegistry | null = null;

/**
 * Get the current trait registry.
 * Returns the TraitRegistry singleton if no custom registry has been set.
 */
export function getCurrentTraitRegistry(): ITraitRegistry {
  if (!currentRegistry) {
    // Use the static default
    return {
      register: TraitRegistry.register.bind(TraitRegistry),
      create: TraitRegistry.create.bind(TraitRegistry),
      has: TraitRegistry.has.bind(TraitRegistry),
      getRegisteredTypes: TraitRegistry.getRegisteredTypes.bind(TraitRegistry),
    };
  }
  return currentRegistry;
}

/**
 * Set the current trait registry.
 * Call this before creating Nodes if you want them to use a custom registry.
 * Pass null to reset to the default singleton.
 */
export function setCurrentTraitRegistry(registry: ITraitRegistry | null): void {
  currentRegistry = registry;
}

/**
 * Get the default TraitRegistry singleton instance.
 * Useful when you need an actual TraitRegistry instance rather than the interface.
 */
export function getDefaultTraitRegistry(): TraitRegistry {
  return TraitRegistry['getDefault']();
}
