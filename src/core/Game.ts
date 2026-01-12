/**
 * Game - Core game loop and state management
 *
 * Handles the tick system, speed control, and coordinates all game systems.
 */

import type { IGame, INode, ITaskQueue, IEventBus, ITraitRegistry, ILogger, ISaveManager, IGameConfig, ISystem, NodeData, ICoreContext } from './types.js';
import { Node } from './Node.js';
import { EventBus } from './EventBus.js';
import { TaskQueue } from '../systems/TaskQueue.js';
import { getDefaultTraitRegistry, setCurrentTraitRegistry } from './Trait.js';
import { Logger } from './Logger.js';
import { SaveManager } from '../systems/SaveManager.js';
import { BASE_TICK_MS, MIN_SPEED, MAX_SPEED } from './GameConstants.js';
import { createContext } from './Context.js';
import { createDefaultValidator } from './validators/index.js';

export class Game implements IGame {
  tick: number = 0;
  paused: boolean = true;
  speed: number = 1;
  world: INode | null = null;
  taskQueue: ITaskQueue;
  eventBus: IEventBus;
  traitRegistry: ITraitRegistry;
  logger: ILogger;
  saveManager: ISaveManager;
  definitions: Map<string, unknown> = new Map();

  private loopInterval: number | null = null;
  private nodeIndex: Map<string, INode> = new Map();
  private traitIndex: Map<string, Set<INode>> = new Map();
  private systems: ISystem[] = [];

  /** Context for dependency injection, passed to all created nodes. */
  private readonly context: ICoreContext;

  /**
   * Create a new Game instance.
   * @param config - Optional configuration for dependency injection.
   *                 If not provided, defaults are used.
   */
  constructor(config?: IGameConfig) {
    this.taskQueue = config?.taskQueue ?? new TaskQueue();
    this.eventBus = config?.eventBus ?? new EventBus();
    this.traitRegistry = config?.traitRegistry ?? getDefaultTraitRegistry();
    this.logger = config?.logger ?? new Logger();
    this.saveManager = config?.saveManager ?? new SaveManager();

    // Create context from config for node creation
    this.context = createContext({
      logger: this.logger,
      traitRegistry: this.traitRegistry,
      validator: config?.validator ?? createDefaultValidator(),
      eventBus: this.eventBus,
    });

    // Set this registry as the current one for backwards compatibility
    // (deprecated - context injection is preferred)
    setCurrentTraitRegistry(this.traitRegistry);

    // Setup listeners for dynamic trait changes
    this.setupTraitIndexListeners();
  }

  /**
   * Start the game loop.
   */
  start(): void {
    if (this.loopInterval !== null) return; // Already running

    this.paused = false;
    this.scheduleNextTick();
    this.eventBus.emit('game:started', { tick: this.tick });
  }

  /**
   * Stop the game loop completely.
   */
  stop(): void {
    if (this.loopInterval !== null) {
      clearTimeout(this.loopInterval);
      this.loopInterval = null;
    }
    this.paused = true;
    this.eventBus.emit('game:stopped', { tick: this.tick });
  }

  /**
   * Pause the game (keeps loop running but skips ticks).
   */
  pause(): void {
    this.paused = true;
    this.eventBus.emit('game:paused', { tick: this.tick });
  }

  /**
   * Resume the game from pause.
   */
  play(): void {
    const wasPaused = this.paused;
    this.paused = false;
    if (wasPaused) {
      this.eventBus.emit('game:resumed', { tick: this.tick });
    }
    // If loop isn't running, start it
    if (this.loopInterval === null) {
      this.scheduleNextTick();
    }
  }

  /**
   * Set game speed multiplier.
   * @param speed - Speed multiplier (0 = pause, 1 = normal, 2 = 2x, etc.)
   */
  setSpeed(speed: number): void {
    if (speed === 0) {
      this.pause();
    } else {
      this.speed = Math.max(MIN_SPEED, Math.min(speed, MAX_SPEED));
      if (this.paused) {
        this.play();
      }
    }
    this.eventBus.emit('game:speed_changed', { speed: this.speed, tick: this.tick });
  }

  /**
   * Check if a definition exists.
   * @param definitionId - ID of the definition to check
   */
  hasDefinition(definitionId: string): boolean {
    return this.definitions.has(definitionId);
  }

  /**
   * Load definitions into the game.
   * @param definitions - Map of definition ID to definition data
   */
  loadDefinitions(definitions: Map<string, unknown>): void {
    for (const [id, def] of definitions) {
      this.definitions.set(id, def);
    }
    this.logger.info(`Loaded ${definitions.size} definitions into game`);
  }

  /**
   * Create a node from a definition ID.
   * @param definitionId - ID of the definition in the definitions map
   * @param overrides - Optional overrides for node data
   */
  createNode(definitionId: string, overrides?: Partial<NodeData>): INode {
    const definition = this.definitions.get(definitionId) as NodeData | undefined;
    if (!definition) {
      throw new Error(`Game.createNode: Unknown definition '${definitionId}'`);
    }

    const nodeData: NodeData = {
      ...definition,
      id: undefined,  // Force unique ID generation (don't reuse definition's id)
      ...overrides,
      traits: {
        ...(definition.traits || {}),
        ...(overrides?.traits || {}),
      },
    };

    const node = new Node(nodeData, this.tick, this.context);
    this.registerNode(node);  // Add to index for O(1) lookups
    this.eventBus.emit('node:created', { node, tick: this.tick });
    return node;
  }

  /**
   * Create a node directly from inline data (without a definition).
   * Useful for dynamically generated nodes like blueprints.
   */
  createNodeFromData(data: NodeData): INode {
    const node = new Node(data, this.tick, this.context);
    this.registerNode(node);
    this.eventBus.emit('node:created', { node, tick: this.tick });
    return node;
  }

  /**
   * Load a world from node data.
   */
  loadWorld(worldData: NodeData): void {
    this.world = this.createNodeTree(worldData);
    this.eventBus.emit('world:loaded', { world: this.world, tick: this.tick });
  }

  /**
   * Recursively create a node tree from data.
   * Automatically registers all created nodes in the index.
   */
  private createNodeTree(data: NodeData): INode {
    const node = new Node(data, this.tick, this.context);
    this.registerNode(node);  // Add to index for O(1) lookups

    if (data.children) {
      for (const childData of data.children) {
        const childNode = this.createNodeTree(childData);
        node.addChild(childNode);
      }
    }

    return node;
  }

  /**
   * Schedule the next tick based on current speed.
   */
  private scheduleNextTick(): void {
    const interval = BASE_TICK_MS / this.speed;
    this.loopInterval = window.setTimeout(() => {
      this.gameLoop();
    }, interval);
  }

  /**
   * Main game loop - called each tick.
   */
  private gameLoop(): void {
    if (!this.paused && this.world) {
      this.tick++;

      // Emit pre-tick event (for mods/systems to prepare)
      this.eventBus.emit('tick:before', { tick: this.tick });

      // Tick the world tree (recursive through all nodes)
      try {
        this.world.tick(this);
      } catch (error) {
        this.logger.error('Error in world tick:', error);
        this.eventBus.emit('error:tick', { error, tick: this.tick });
      }

      // Process task queue
      this.taskQueue.process?.(this);

      // Process all registered systems
      for (const system of this.systems) {
        try {
          system.process(this);
        } catch (error) {
          this.logger.error(`Error in system '${system.name}':`, error);
        }
      }

      // Emit post-tick event (for mods/systems to react)
      this.eventBus.emit('tick:after', { tick: this.tick });
    }

    // Schedule next tick
    this.scheduleNextTick();
  }

  /**
   * Find a node by ID using the index (O(1) lookup).
   * Falls back to tree traversal if node not in index.
   */
  findNodeById(id: string): INode | null {
    // O(1) lookup from index
    const indexed = this.nodeIndex.get(id);
    if (indexed) return indexed;

    // Fallback to tree traversal (for backwards compatibility)
    if (this.world) {
      const found = this.world.findById(id);
      if (found) {
        // Add to index if found
        this.nodeIndex.set(id, found);
      }
      return found;
    }
    return null;
  }

  /**
   * Register a node in the index for O(1) lookups.
   * Called automatically when nodes are created via createNodeTree.
   * Also indexes the node by its traits for fast trait-based queries.
   */
  registerNode(node: INode): void {
    this.nodeIndex.set(node.id, node);

    // Index by traits for O(1) trait-based queries
    for (const traitType of node.traits.keys()) {
      if (!this.traitIndex.has(traitType)) {
        this.traitIndex.set(traitType, new Set());
      }
      this.traitIndex.get(traitType)!.add(node);
    }
  }

  /**
   * Remove a node from all indexes.
   * Should be called when a node is removed from the world.
   */
  unregisterNode(node: INode): void {
    this.nodeIndex.delete(node.id);

    // Remove from trait indexes
    for (const traitType of node.traits.keys()) {
      this.traitIndex.get(traitType)?.delete(node);
    }
  }

  /**
   * Destroy a node and all its children, removing them from all indexes.
   * This is the proper way to remove nodes from the game world.
   */
  destroyNode(node: INode): void {
    // Destroy children first (copy array since we're modifying it)
    for (const child of [...node.children]) {
      this.destroyNode(child);
    }

    // Remove any tasks targeting this node (prevents orphaned tasks)
    this.taskQueue.removeAllTasksForTarget(node);

    // Remove from parent
    if (node.parent) {
      node.parent.removeChild(node);
    }

    // Remove from all indexes
    this.unregisterNode(node);

    this.eventBus.emit('node:destroyed', { node, tick: this.tick });
  }

  /**
   * Get all nodes that have a specific trait type.
   * O(1) lookup via trait index.
   */
  getNodesByTrait(traitType: string): INode[] {
    return [...(this.traitIndex.get(traitType) ?? [])];
  }

  /**
   * Get all pawns (nodes with actor trait).
   */
  get pawns(): INode[] {
    return this.getNodesByTrait('actor');
  }

  /**
   * Get all haulable items.
   */
  get haulableItems(): INode[] {
    return this.getNodesByTrait('haulable');
  }

  /**
   * Get all containers.
   */
  get containers(): INode[] {
    return this.getNodesByTrait('container');
  }

  /**
   * Setup event listeners for dynamic trait changes.
   * When traits are added/removed during gameplay, indexes stay in sync.
   */
  private setupTraitIndexListeners(): void {
    this.eventBus.on('trait:added', ({ node, trait }: { node: INode; trait: { type: string } }) => {
      // Only index if node is registered (in the game)
      if (!this.nodeIndex.has(node.id)) return;

      if (!this.traitIndex.has(trait.type)) {
        this.traitIndex.set(trait.type, new Set());
      }
      this.traitIndex.get(trait.type)!.add(node);
    });

    this.eventBus.on('trait:removed', ({ node, traitType }: { node: INode; traitType: string }) => {
      this.traitIndex.get(traitType)?.delete(node);
    });
  }

  /**
   * Log a message to the event bus (for UI log panel).
   */
  log(message: string): void {
    this.eventBus.emit('log:message', { message, tick: this.tick });
  }

  // ===========================================================================
  // System Management
  // ===========================================================================

  /**
   * Register a system to be processed each tick.
   * Systems are processed in the order they are registered.
   */
  registerSystem(system: ISystem): void {
    if (this.systems.some(s => s.name === system.name)) {
      this.logger.warn(`System '${system.name}' is already registered`);
      return;
    }
    this.systems.push(system);
    this.eventBus.emit('system:registered', { system: system.name, tick: this.tick });
  }

  /**
   * Remove a system from the game loop.
   */
  unregisterSystem(system: ISystem): void {
    const index = this.systems.indexOf(system);
    if (index !== -1) {
      this.systems.splice(index, 1);
      this.eventBus.emit('system:unregistered', { system: system.name, tick: this.tick });
    }
  }

  /**
   * Get a registered system by name.
   */
  getSystem<T extends ISystem>(name: string): T | undefined {
    return this.systems.find(s => s.name === name) as T | undefined;
  }
}
