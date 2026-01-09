/**
 * DefinitionValidator - Validates JSON definitions before they're used.
 *
 * Catches invalid data early with clear error messages instead of
 * cryptic runtime failures.
 */

import { Scale } from './types.js';
import type { Definition, NodeData } from './types.js';

export interface ValidationError {
  path: string;
  message: string;
}

export interface DefinitionValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

// Valid haul categories
const VALID_HAUL_CATEGORIES = ['food', 'resource', 'tool', 'misc'];

// Valid scale values (1-7)
const MIN_SCALE = Scale.ITEM;
const MAX_SCALE = Scale.REGION;

/**
 * Validate a complete definition.
 */
export function validateDefinition(def: Definition): DefinitionValidationResult {
  const errors: ValidationError[] = [];

  // Required: id
  if (!def.id || typeof def.id !== 'string') {
    errors.push({ path: 'id', message: 'Definition must have a string id' });
  }

  // Required: name
  if (!def.name || typeof def.name !== 'string') {
    errors.push({ path: 'name', message: 'Definition must have a string name' });
  }

  // Validate traits if present
  if (def.traits) {
    const traitErrors = validateTraits(def.traits, 'traits');
    errors.push(...traitErrors);
  }

  // Validate root node for world definitions
  if (def.type === 'world' && def.root) {
    const rootErrors = validateNodeData(def.root, 'root');
    errors.push(...rootErrors);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate a NodeData structure (recursive for children).
 */
export function validateNodeData(node: NodeData, path: string): ValidationError[] {
  const errors: ValidationError[] = [];

  // Required: name
  if (!node.name || typeof node.name !== 'string') {
    errors.push({ path: `${path}.name`, message: 'Node must have a string name' });
  }

  // Validate traits
  if (node.traits) {
    const traitErrors = validateTraits(node.traits, `${path}.traits`);
    errors.push(...traitErrors);
  }

  // Validate children recursively
  if (node.children) {
    if (!Array.isArray(node.children)) {
      errors.push({ path: `${path}.children`, message: 'Children must be an array' });
    } else {
      node.children.forEach((child, index) => {
        const childErrors = validateNodeData(child, `${path}.children[${index}]`);
        errors.push(...childErrors);
      });
    }
  }

  return errors;
}

/**
 * Validate traits object.
 */
export function validateTraits(
  traits: Record<string, unknown>,
  path: string
): ValidationError[] {
  const errors: ValidationError[] = [];

  for (const [traitType, traitData] of Object.entries(traits)) {
    const traitPath = `${path}.${traitType}`;

    switch (traitType) {
      case 'location':
        errors.push(...validateLocationTrait(traitData, traitPath));
        break;
      case 'physical':
        errors.push(...validatePhysicalTrait(traitData, traitPath));
        break;
      case 'container':
        errors.push(...validateContainerTrait(traitData, traitPath));
        break;
      case 'haulable':
        errors.push(...validateHaulableTrait(traitData, traitPath));
        break;
      case 'harvestable':
        errors.push(...validateHarvestableTrait(traitData, traitPath));
        break;
      case 'actor':
        errors.push(...validateActorTrait(traitData, traitPath));
        break;
      // Unknown traits are allowed (future extensibility)
    }
  }

  return errors;
}

// =============================================================================
// Individual Trait Validators
// =============================================================================

function validateLocationTrait(data: unknown, path: string): ValidationError[] {
  const errors: ValidationError[] = [];
  const d = data as Record<string, unknown>;

  // Required: scale
  if (d.scale === undefined) {
    errors.push({ path: `${path}.scale`, message: 'Location trait requires scale' });
  } else if (typeof d.scale !== 'number') {
    errors.push({ path: `${path}.scale`, message: 'Scale must be a number' });
  } else if (d.scale < MIN_SCALE || d.scale > MAX_SCALE) {
    errors.push({
      path: `${path}.scale`,
      message: `Scale must be between ${MIN_SCALE} and ${MAX_SCALE}, got ${d.scale}`,
    });
  }

  // Optional: traversalCost (must be non-negative)
  if (d.traversalCost !== undefined) {
    if (typeof d.traversalCost !== 'number' || d.traversalCost < 0) {
      errors.push({ path: `${path}.traversalCost`, message: 'traversalCost must be a non-negative number' });
    }
  }

  // Optional: internalSize (must be positive)
  if (d.internalSize !== undefined) {
    if (typeof d.internalSize !== 'number' || d.internalSize <= 0) {
      errors.push({ path: `${path}.internalSize`, message: 'internalSize must be a positive number' });
    }
  }

  return errors;
}

function validatePhysicalTrait(data: unknown, path: string): ValidationError[] {
  const errors: ValidationError[] = [];
  const d = data as Record<string, unknown>;

  // Required: size
  if (d.size === undefined) {
    errors.push({ path: `${path}.size`, message: 'Physical trait requires size' });
  } else if (typeof d.size !== 'number' || d.size <= 0) {
    errors.push({ path: `${path}.size`, message: 'Size must be a positive number' });
  }

  // Optional: weight (must be non-negative)
  if (d.weight !== undefined) {
    if (typeof d.weight !== 'number' || d.weight < 0) {
      errors.push({ path: `${path}.weight`, message: 'Weight must be a non-negative number' });
    }
  }

  return errors;
}

function validateContainerTrait(data: unknown, path: string): ValidationError[] {
  const errors: ValidationError[] = [];
  const d = data as Record<string, unknown>;

  // Required: capacity
  if (d.capacity === undefined) {
    errors.push({ path: `${path}.capacity`, message: 'Container trait requires capacity' });
  } else if (typeof d.capacity !== 'number' || d.capacity <= 0) {
    errors.push({ path: `${path}.capacity`, message: 'Capacity must be a positive number' });
  }

  // Optional: filter (must be array of strings)
  if (d.filter !== undefined) {
    if (!Array.isArray(d.filter)) {
      errors.push({ path: `${path}.filter`, message: 'Filter must be an array' });
    } else {
      for (let i = 0; i < d.filter.length; i++) {
        const f = d.filter[i];
        if (typeof f !== 'string') {
          errors.push({ path: `${path}.filter[${i}]`, message: 'Filter entries must be strings' });
        } else if (f !== '*' && !VALID_HAUL_CATEGORIES.includes(f)) {
          errors.push({
            path: `${path}.filter[${i}]`,
            message: `Invalid filter category '${f}'. Valid: ${VALID_HAUL_CATEGORIES.join(', ')}, *`,
          });
        }
      }
    }
  }

  return errors;
}

function validateHaulableTrait(data: unknown, path: string): ValidationError[] {
  const errors: ValidationError[] = [];
  const d = data as Record<string, unknown>;

  // Required: category
  if (d.category === undefined) {
    errors.push({ path: `${path}.category`, message: 'Haulable trait requires category' });
  } else if (typeof d.category !== 'string') {
    errors.push({ path: `${path}.category`, message: 'Category must be a string' });
  } else if (!VALID_HAUL_CATEGORIES.includes(d.category)) {
    errors.push({
      path: `${path}.category`,
      message: `Invalid category '${d.category}'. Valid: ${VALID_HAUL_CATEGORIES.join(', ')}`,
    });
  }

  // Optional: forbidden (must be boolean)
  if (d.forbidden !== undefined && typeof d.forbidden !== 'boolean') {
    errors.push({ path: `${path}.forbidden`, message: 'Forbidden must be a boolean' });
  }

  return errors;
}

function validateHarvestableTrait(data: unknown, path: string): ValidationError[] {
  const errors: ValidationError[] = [];
  const d = data as Record<string, unknown>;

  // Required: yields
  if (d.yields === undefined) {
    errors.push({ path: `${path}.yields`, message: 'Harvestable trait requires yields' });
  } else if (!Array.isArray(d.yields)) {
    errors.push({ path: `${path}.yields`, message: 'Yields must be an array' });
  } else {
    for (let i = 0; i < d.yields.length; i++) {
      const y = d.yields[i] as Record<string, unknown>;
      if (!y.item || typeof y.item !== 'string') {
        errors.push({ path: `${path}.yields[${i}].item`, message: 'Yield must have string item' });
      }
      if (!Array.isArray(y.quantity) || y.quantity.length !== 2) {
        errors.push({ path: `${path}.yields[${i}].quantity`, message: 'Yield quantity must be [min, max] array' });
      } else {
        const [min, max] = y.quantity as number[];
        if (typeof min !== 'number' || typeof max !== 'number' || min < 0 || max < min) {
          errors.push({ path: `${path}.yields[${i}].quantity`, message: 'Invalid quantity range' });
        }
      }
    }
  }

  // Required: duration
  if (d.duration === undefined) {
    errors.push({ path: `${path}.duration`, message: 'Harvestable trait requires duration' });
  } else if (typeof d.duration !== 'number' || d.duration <= 0) {
    errors.push({ path: `${path}.duration`, message: 'Duration must be a positive number' });
  }

  // Optional: respawnTicks (must be positive)
  if (d.respawnTicks !== undefined) {
    if (typeof d.respawnTicks !== 'number' || d.respawnTicks <= 0) {
      errors.push({ path: `${path}.respawnTicks`, message: 'respawnTicks must be a positive number' });
    }
  }

  return errors;
}

function validateActorTrait(data: unknown, path: string): ValidationError[] {
  const errors: ValidationError[] = [];
  const d = data as Record<string, unknown>;

  // Optional: skills (must be object with number values)
  if (d.skills !== undefined) {
    if (typeof d.skills !== 'object' || d.skills === null || Array.isArray(d.skills)) {
      errors.push({ path: `${path}.skills`, message: 'Skills must be an object' });
    } else {
      const skills = d.skills as Record<string, unknown>;
      for (const [skill, value] of Object.entries(skills)) {
        if (typeof value !== 'number' || value < 0) {
          errors.push({ path: `${path}.skills.${skill}`, message: 'Skill value must be a non-negative number' });
        }
      }
    }
  }

  return errors;
}
