/**
 * Trait exports and registration
 *
 * Import this file to register all built-in traits with the TraitRegistry.
 */

// Import traits to trigger their registration
export { LocationTrait } from './LocationTrait.js';
export { PhysicalTrait } from './PhysicalTrait.js';
export { ContainerTrait } from './ContainerTrait.js';
export { TraversableTrait } from './TraversableTrait.js';
export { HarvestableTrait } from './HarvestableTrait.js';
export { HaulableTrait } from './HaulableTrait.js';
export { ActorTrait } from './ActorTrait.js';
export { NeedsTrait } from './NeedsTrait.js';
export { EdibleTrait } from './EdibleTrait.js';
export { BuildableTrait } from './BuildableTrait.js';
export { BlueprintTrait } from './BlueprintTrait.js';

// Re-export TraitRegistry for convenience
export { TraitRegistry } from '../core/Trait.js';
