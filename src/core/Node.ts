/**
 * Node - The universal data structure.
 * Everything in the game is a Node: locations, items, pawns, thoughts, stats.
 *
 * CRITICAL: addChild() enforces:
 * 1. Scale hierarchy - child scale must be <= parent scale
 * 2. Capacity limits - sum of children sizes must be <= parent capacity
 */

import type {
  INode,
  ITrait,
  IGame,
  NodeData,
  NodeMeta,
  ICoreContext,
} from './types.js';
import { generateId } from './types.js';
import { getRemainingCapacity as getRemaining } from './validators/index.js';
import { getDefaultContext } from './Context.js';

export class Node implements INode {
  id: string;
  name: string;
  description: string;
  parent: INode | null = null;
  children: INode[] = [];
  traits: Map<string, ITrait> = new Map();
  meta: NodeMeta;

  /** Context for dependency injection. Stored for use in addChild validation. */
  private readonly context: ICoreContext;

  /**
   * Create a new Node.
   * @param data - Node configuration data
   * @param currentTick - Current game tick for metadata
   * @param context - Optional context for dependency injection (uses default if not provided)
   */
  constructor(data: NodeData, currentTick: number = 0, context?: ICoreContext) {
    // Use provided context or fall back to default
    this.context = context ?? getDefaultContext();

    this.id = data.id || generateId();
    this.name = data.name;
    this.description = data.description || '';
    this.meta = {
      createdAt: currentTick,
      updatedAt: currentTick,
    };

    // Initialize traits from data using context's registry
    if (data.traits) {
      const registry = this.context.traitRegistry;
      for (const [type, traitData] of Object.entries(data.traits)) {
        if (registry.has(type)) {
          const trait = registry.create(type, traitData);
          this.traits.set(type, trait);
        } else {
          this.context.logger.warn(`Node '${this.name}': Unknown trait type '${type}', skipping`);
        }
      }
    }
  }

  /**
   * Add a child node with VALIDATION.
   *
   * Validates both scale hierarchy and capacity constraints.
   * Returns false (with console warning) on any validation failure.
   *
   * @returns true if added, false if rejected
   */
  addChild(node: INode): boolean {
    // Validate using context's validator (scale + capacity)
    const result = this.context.validator.validate(this, node);
    if (!result.valid) {
      this.context.logger.warn(`Node.addChild: ${result.reason}`);
      return false;
    }

    // Remove from old parent if any
    if (node.parent) {
      node.parent.removeChild(node);
    }

    // Add to this node
    node.parent = this;
    this.children.push(node);

    return true;
  }

  /**
   * Remove a child node.
   */
  removeChild(node: INode): boolean {
    const index = this.children.indexOf(node);
    if (index === -1) return false;

    this.children.splice(index, 1);
    node.parent = null;
    return true;
  }

  /**
   * Find a node by ID recursively.
   */
  findById(id: string): INode | null {
    if (this.id === id) return this;

    for (const child of this.children) {
      const found = child.findById(id);
      if (found) return found;
    }

    return null;
  }

  /**
   * Get the path from root to this node.
   */
  getPath(): INode[] {
    const path: INode[] = [];
    let current: INode | null = this;

    while (current) {
      path.unshift(current);
      current = current.parent;
    }

    return path;
  }

  /**
   * Add a trait to this node.
   * Emits 'trait:added' event if eventBus is available and trait is new.
   */
  addTrait(trait: ITrait): void {
    const isNew = !this.traits.has(trait.type);
    this.traits.set(trait.type, trait);

    // Emit event for dynamic trait additions (not during initial construction)
    if (isNew && this.context.eventBus) {
      this.context.eventBus.emit('trait:added', { node: this, trait });
    }
  }

  /**
   * Remove a trait from this node.
   * Emits 'trait:removed' event if eventBus is available.
   * @returns The removed trait, or undefined if not found
   */
  removeTrait(type: string): ITrait | undefined {
    const trait = this.traits.get(type);
    if (trait) {
      this.traits.delete(type);

      if (this.context.eventBus) {
        this.context.eventBus.emit('trait:removed', { node: this, traitType: type });
      }
    }
    return trait;
  }

  /**
   * Get a trait by type with type casting.
   */
  getTrait<T extends ITrait>(type: string): T | undefined {
    return this.traits.get(type) as T | undefined;
  }

  /**
   * Check if node has a specific trait.
   */
  hasTrait(type: string): boolean {
    return this.traits.has(type);
  }

  /**
   * Process one game tick.
   * Calls tick() on all traits, then recurses to children.
   */
  tick(game: IGame): void {
    // Update timestamp
    this.meta.updatedAt = game.tick;

    // Tick all traits (with error boundary to prevent one bad trait from crashing the game)
    for (const trait of this.traits.values()) {
      if (trait.tick) {
        try {
          trait.tick(this, game);
        } catch (error) {
          this.context.logger.error(`Error in trait '${trait.type}' on node '${this.name}':`, error);
        }
      }
    }

    // Tick all children
    for (const child of this.children) {
      child.tick(game);
    }
  }

  /**
   * Serialize node to JSON for saving.
   */
  toJSON(): NodeData {
    const traits: Record<string, unknown> = {};
    for (const [type, trait] of this.traits) {
      traits[type] = trait.toJSON();
    }

    return {
      id: this.id,
      name: this.name,
      description: this.description,
      traits,
      children: this.children.map(c => c.toJSON()),
    };
  }

  // =========================================================================
  // Capacity helper (delegates to validator utility)
  // =========================================================================

  /**
   * Get remaining capacity (if this node has ContainerTrait).
   */
  getRemainingCapacity(): number {
    return getRemaining(this);
  }

  /**
   * Check if this node can accept a child (without actually adding it).
   */
  canAddChild(node: INode): { allowed: boolean; reason?: string } {
    const result = this.context.validator.validate(this, node);
    if (!result.valid) {
      return { allowed: false, reason: result.reason };
    }
    return { allowed: true };
  }
}
