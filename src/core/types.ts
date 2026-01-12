/**
 * Core type definitions for Nested World v2
 * Everything is a Node with Traits. This file defines the contracts.
 */

// ============================================================================
// Node Types
// ============================================================================

export interface NodeMeta {
  createdAt: number;  // tick when created
  updatedAt: number;  // tick when last modified
}

export interface NodeData {
  id?: string;
  name: string;
  description?: string;
  traits?: Record<string, unknown>;
  children?: NodeData[];
}

export interface INode {
  id: string;
  name: string;
  description: string;
  parent: INode | null;
  children: INode[];
  traits: Map<string, ITrait>;
  meta: NodeMeta;

  addChild(node: INode): boolean;
  removeChild(node: INode): boolean;
  findById(id: string): INode | null;
  getPath(): INode[];
  addTrait(trait: ITrait): void;
  removeTrait(type: string): ITrait | undefined;
  getTrait<T extends ITrait>(type: string): T | undefined;
  hasTrait(type: string): boolean;
  tick(game: IGame): void;
  toJSON(): NodeData;
}

// ============================================================================
// Trait Types
// ============================================================================

export interface ITrait {
  readonly type: string;
  tick?(node: INode, game: IGame): void;
  toJSON(): Record<string, unknown>;
}

export type TraitConstructor<T extends ITrait = ITrait> = new (data: unknown) => T;

/**
 * Interface for trait registries.
 * Enables dependency injection for testing and modding.
 */
export interface ITraitRegistry {
  /**
   * Register a trait class for a given type name.
   */
  register<T extends ITrait>(type: string, TraitClass: TraitConstructor<T>): void;

  /**
   * Create a trait instance from a type name and data.
   */
  create(type: string, data: unknown): ITrait;

  /**
   * Check if a trait type is registered.
   */
  has(type: string): boolean;

  /**
   * Get all registered trait type names.
   */
  getRegisteredTypes(): string[];
}

/**
 * Action menu item returned by actionable traits.
 */
export interface ActionMenuItem {
  id: string;
  name: string;
  enabled: boolean;
}

/**
 * Interface for traits that provide player actions.
 * Traits implementing this can be queried for actions to show in the UI.
 */
export interface IActionableTrait extends ITrait {
  /**
   * Get available actions from this trait.
   * Called by UI to populate action menus.
   */
  getActions(): ActionMenuItem[];
}

/**
 * Type guard to check if a trait is actionable.
 */
export function isActionableTrait(trait: ITrait): trait is IActionableTrait {
  return 'getActions' in trait && typeof (trait as IActionableTrait).getActions === 'function';
}

// ============================================================================
// Validation Types
// ============================================================================

/**
 * Result of a validation check.
 */
export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Interface for validators that check if a child can be added to a parent.
 * Validators are composable - multiple validators can be chained together.
 */
export interface IAddChildValidator {
  /**
   * Validate if child can be added to parent.
   * @returns ValidationResult with valid=true if allowed, or valid=false with reason
   */
  validate(parent: INode, child: INode): ValidationResult;
}

// ============================================================================
// Scale Hierarchy (Critical - enforced in Node.addChild)
// ============================================================================

export enum Scale {
  ITEM = 1,
  CONTAINER = 2,
  FURNITURE = 3,
  ROOM = 4,
  BUILDING = 5,
  ZONE = 6,
  REGION = 7,
}

export const SCALE_NAMES: Record<Scale, string> = {
  [Scale.ITEM]: 'Item',
  [Scale.CONTAINER]: 'Container',
  [Scale.FURNITURE]: 'Furniture',
  [Scale.ROOM]: 'Room',
  [Scale.BUILDING]: 'Building',
  [Scale.ZONE]: 'Zone',
  [Scale.REGION]: 'Region',
};

// DEPRECATED: DEFAULT_TRAVERSAL_COSTS - use TraversableTrait.stepCost instead
// Kept temporarily for backward compatibility during migration
export const DEFAULT_TRAVERSAL_COSTS: Record<Scale, number> = {
  [Scale.ITEM]: 0,
  [Scale.CONTAINER]: 1,
  [Scale.FURNITURE]: 2,
  [Scale.ROOM]: 3,
  [Scale.BUILDING]: 5,
  [Scale.ZONE]: 10,
  [Scale.REGION]: 20,
};

// ============================================================================
// Terrain Modifiers for Traversal
// ============================================================================

/**
 * Terrain type modifiers for travel cost calculation.
 * Multiplier applied to base stepCost.
 */
export const TERRAIN_MODIFIERS: Record<string, number> = {
  'open': 0.8,        // Open terrain, easy travel
  'road': 0.5,        // Roads are fastest
  'forest': 1.5,      // Forest slows you down
  'dense_forest': 2.0, // Dense forest is harder
  'mountain': 2.5,    // Mountains are difficult
  'swamp': 3.0,       // Swamps are very slow
};

// ============================================================================
// Trait Data Types (for JSON definitions)
// ============================================================================

export interface LocationTraitData {
  scale: Scale;
  primaryAction?: string;
  // NOTE: traversalCost and internalSize have been removed.
  // Use TraversableTrait for movement costs on containers.
}

export interface PhysicalTraitData {
  size: number;
  weight?: number;
}

export interface ContainerTraitData {
  capacity: number;
  filter?: string[];  // allowed categories, ['*'] for any
}

export interface HaulableTraitData {
  category: 'food' | 'resource' | 'tool' | 'misc';
  forbidden?: boolean;
}

export interface EdibleTraitData {
  nutrition: number;
  freshness?: number;  // 0-100, default 100
  decayRate?: number;  // per tick
  rawFood?: boolean;
}

export interface HarvestableTraitData {
  yields: Array<{ item: string; quantity: [number, number] }>;
  toolRequired?: string;
  duration: number;
  respawnTicks?: number;
}

export interface ToolTraitData {
  effectiveness: Record<string, number>;  // action type -> multiplier
  durability?: number;
}

export interface NeedsTraitData {
  hunger?: number;
  rest?: number;
  mood?: number;
  hungerDecay?: number;
  restDecay?: number;
}

export interface ActorTraitData {
  skills?: Record<string, number>;
}

export interface TraversableTraitData {
  stepCost: number;        // Base ticks per position step
  terrain?: string;        // Terrain type name (lookup in TERRAIN_MODIFIERS)
  terrainModifier?: number; // Direct override (default: lookup or 1.0)
}

export interface EmotionsTraitData {
  thoughts?: ThoughtInstance[];
  relationships?: Record<string, number>;
}

// ============================================================================
// Action System Types
// ============================================================================

export interface ActionRequirement {
  type: string;
  trait?: string;
  action?: string;
  optional?: boolean;
}

export interface ActionEffect {
  type: string;
  need?: string;
  source?: string;
  respawn?: boolean;
  at?: string;
  skill?: string;
  amount?: number;
  condition?: string;
  thought?: string;
}

export interface ActionModifier {
  type: string;
  action?: string;
  skill?: string;
}

export interface ActionDefinition {
  id: string;
  name: string;
  duration: number;
  requirements: ActionRequirement[];
  effects: ActionEffect[];
  modifiers?: ActionModifier[];
}

export interface IAction {
  definition: ActionDefinition;
  actor: INode;
  target: INode | null;
  location: INode;
  progress: number;

  canExecute(game: IGame): boolean;
  tick(game: IGame): boolean;  // returns true if complete
  execute(game: IGame): void;
}

// ============================================================================
// Task Queue Types
// ============================================================================

export interface Task {
  id: string;
  type: 'haul' | 'harvest' | 'build' | 'eat' | 'rest';
  target: INode;
  origin?: INode;  // For haul tasks: where the item was when task was created
  destination?: INode;
  claimedBy: string | null;  // pawn ID
  priority: number;
  createdAt: number;  // tick
  workPartIndex?: number;  // For build tasks: which work part to work on
}

export interface ITaskQueue {
  tasks: Task[];
  addTask(type: Task['type'], target: INode, destination?: INode, priority?: number, workPartIndex?: number): Task;
  removeTask(taskOrTarget: Task | INode, type?: Task['type']): Task | null;
  removeAllTasksForTarget(target: INode): number;
  claimTask(pawnId: string, preferredTypes?: Task['type'][]): Task | null;
  unclaimTask(task: Task): void;
  completeTask(task: Task): void;
  hasTaskFor(target: INode, type?: Task['type']): boolean;
  hasTaskForWorkPart(target: INode, workPartIndex: number): boolean;
  process?(game: IGame): void;
  clear(): void;
  get pendingCount(): number;
}

// ============================================================================
// Thought / Emotion Types
// ============================================================================

export interface ThoughtDefinition {
  id: string;
  label: string;
  description: string;
  moodEffect: number;
  duration: number;  // ticks
}

export interface ThoughtInstance {
  definitionId: string;
  expiresAt: number;  // tick
}

// ============================================================================
// Event System Types
// ============================================================================

export type EventHandler<T = unknown> = (data: T) => void;

/**
 * Unsubscribe function returned by event subscriptions.
 * Call this to remove the event handler and prevent memory leaks.
 */
export type Unsubscribe = () => void;

export interface IEventBus {
  /**
   * Subscribe to an event.
   * @returns Unsubscribe function - call it to remove the handler
   */
  on<T>(event: string, handler: EventHandler<T>): Unsubscribe;
  off<T>(event: string, handler: EventHandler<T>): void;
  emit<T>(event: string, data: T): void;
  /**
   * Subscribe to an event for a single emission.
   * @returns Unsubscribe function - call it to cancel before the event fires
   */
  once<T>(event: string, handler: EventHandler<T>): Unsubscribe;
}

// Common events
export interface TickEvent {
  tick: number;
}

export interface NodeEvent {
  node: INode;
  tick: number;
}

export interface ActionEvent {
  action: IAction;
  tick: number;
}

// ============================================================================
// System Types
// ============================================================================

/**
 * Interface for game systems that run each tick.
 * Systems are registered with Game and processed automatically.
 *
 * Examples: HaulTaskGenerator, WeatherSystem, AIDirector, AutosaveSystem
 */
export interface ISystem {
  /**
   * Unique identifier for this system (used for logging/debugging).
   */
  readonly name: string;

  /**
   * Process one game tick.
   * Called by Game after world tick and before 'tick:after' event.
   */
  process(game: IGame): void;
}

// ============================================================================
// Browser API Abstractions (for testability)
// ============================================================================

/**
 * Storage interface - abstraction over localStorage/sessionStorage.
 * Enables testing without browser environment.
 */
export interface IStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
}

// ============================================================================
// Core Context (Dependency Injection)
// ============================================================================

/**
 * Core context containing shared services for dependency injection.
 * Components can receive a context or fall back to the default.
 * This enables test isolation without global state pollution.
 */
export interface ICoreContext {
  readonly logger: ILogger;
  readonly traitRegistry: ITraitRegistry;
  readonly validator: IAddChildValidator;
  readonly eventBus?: IEventBus;  // Optional - for trait change events
}

// ============================================================================
// Game State Types
// ============================================================================

/**
 * Configuration for Game constructor.
 * All properties are optional - defaults will be used if not provided.
 * This enables dependency injection for testing and flexibility.
 */
export interface IGameConfig {
  taskQueue?: ITaskQueue;
  eventBus?: IEventBus;
  traitRegistry?: ITraitRegistry;
  logger?: ILogger;
  saveManager?: ISaveManager;
  validator?: IAddChildValidator;
}

export interface IGame {
  tick: number;
  paused: boolean;
  speed: number;
  world: INode | null;
  taskQueue: ITaskQueue;
  eventBus: IEventBus;
  traitRegistry: ITraitRegistry;
  logger: ILogger;
  saveManager: ISaveManager;
  definitions: Map<string, unknown>;

  start(): void;
  stop(): void;
  pause(): void;
  play(): void;
  setSpeed(speed: number): void;
  log(message: string): void;
  createNode(definitionId: string, overrides?: Partial<NodeData>): INode;
  createNodeFromData(data: NodeData): INode;
  hasDefinition(definitionId: string): boolean;

  // Node registry for O(1) lookups
  findNodeById(id: string): INode | null;
  registerNode(node: INode): void;
  unregisterNode(node: INode): void;
  destroyNode(node: INode): void;

  // Trait-based indexes for O(1) queries
  getNodesByTrait(traitType: string): INode[];
  readonly pawns: INode[];
  readonly haulableItems: INode[];
  readonly containers: INode[];

  // System management
  registerSystem(system: ISystem): void;
  unregisterSystem(system: ISystem): void;
  getSystem<T extends ISystem>(name: string): T | undefined;
}

// ============================================================================
// Definition Types (for JSON loading)
// ============================================================================

export interface ItemDefinition {
  id: string;
  name: string;
  description?: string;
  traits: Record<string, unknown>;
}

export interface LocationDefinition {
  id: string;
  name: string;
  description?: string;
  traits: Record<string, unknown>;
  children?: string[];  // IDs of child definitions to spawn
}

export interface PawnDefinition {
  id: string;
  name: string;
  description?: string;
  traits: Record<string, unknown>;
}

export interface WorldDefinition {
  id: string;
  name: string;
  root: NodeData;
}

// ============================================================================
// DataLoader Types
// ============================================================================

export interface LoaderManifest {
  version: string;
  definitionFiles: string[];
}

export interface LoadResult {
  success: boolean;
  loaded: number;
  errors: string[];
}

export interface Definition {
  id: string;
  type: 'item' | 'location' | 'pawn' | 'world';
  name: string;
  description?: string;
  traits?: Record<string, unknown>;
  children?: string[];  // For locations: IDs of children to spawn
  root?: NodeData;      // For worlds: the root node data
}

export interface DefinitionFile {
  type: 'items' | 'locations' | 'pawns' | 'worlds';
  definitions: Definition[];
}

// ============================================================================
// Save/Load Types
// ============================================================================

/**
 * Complete save data structure.
 */
export interface SaveData {
  /** Save format version for migration support */
  version: number;
  /** Timestamp when save was created */
  savedAt: number;
  /** Current game tick */
  tick: number;
  /** Game speed at time of save */
  speed: number;
  /** Serialized world tree */
  world: NodeData;
  /** Optional metadata (play time, save name, etc.) */
  metadata?: SaveMetadata;
}

/**
 * Optional save metadata.
 */
export interface SaveMetadata {
  name?: string;
  playTime?: number;
  worldName?: string;
}

/**
 * Result of a save or load operation.
 */
export interface SaveLoadResult {
  success: boolean;
  error?: string;
}

/**
 * Interface for save/load management.
 */
export interface ISaveManager {
  /**
   * Create a save of the current game state.
   */
  save(game: IGame, name?: string): SaveData;

  /**
   * Load a save into the game.
   * Returns success/failure with optional error message.
   */
  load(game: IGame, data: SaveData): SaveLoadResult;

  /**
   * Save to browser localStorage.
   */
  saveToStorage(game: IGame, slotName?: string): SaveLoadResult;

  /**
   * Load from browser localStorage.
   */
  loadFromStorage(game: IGame, slotName?: string): SaveLoadResult;

  /**
   * List available save slots in localStorage.
   */
  listSaves(): string[];

  /**
   * Delete a save from localStorage.
   */
  deleteSave(slotName: string): boolean;
}

// ============================================================================
// Logging Types
// ============================================================================

/**
 * Log levels for the centralized logging system.
 * Lower values = more verbose output.
 */
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  NONE = 4,  // Disable all logging
}

/**
 * Interface for the centralized logging system.
 * Replaces scattered console.log/warn/error calls.
 */
export interface ILogger {
  /**
   * Current log level. Messages below this level are ignored.
   */
  level: LogLevel;

  /**
   * Log a debug message (development/troubleshooting).
   */
  debug(message: string, ...args: unknown[]): void;

  /**
   * Log an informational message (normal operation events).
   */
  info(message: string, ...args: unknown[]): void;

  /**
   * Log a warning message (potential problems, non-fatal).
   */
  warn(message: string, ...args: unknown[]): void;

  /**
   * Log an error message (failures, exceptions).
   */
  error(message: string, ...args: unknown[]): void;
}

// ============================================================================
// Utility Types
// ============================================================================

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}
