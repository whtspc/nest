/**
 * SaveManager - Handles game save/load operations
 *
 * Saves the complete game state to JSON and restores it.
 * Uses browser localStorage for persistence (or injected storage for testing).
 */

import type { IGame, ISaveManager, SaveData, SaveLoadResult, NodeData, INode, IStorage, ILogger } from '../core/types.js';
import { Node } from '../core/Node.js';
import { ActorTrait } from '../traits/ActorTrait.js';
import { getLogger } from '../core/Logger.js';
import { SAVE_VERSION, SAVE_STORAGE_PREFIX } from '../core/GameConstants.js';

export class SaveManager implements ISaveManager {
  private readonly storage: IStorage;
  private readonly logger: ILogger;

  /**
   * Create a SaveManager.
   * @param storage - Optional storage implementation (defaults to localStorage)
   * @param logger - Optional logger (defaults to global logger)
   */
  constructor(storage?: IStorage, logger?: ILogger) {
    this.storage = storage ?? localStorage;
    this.logger = logger ?? getLogger();
  }
  /**
   * Create a save of the current game state.
   */
  save(game: IGame, name?: string): SaveData {
    // Pause game during save
    const wasPaused = game.paused;
    game.pause();

    try {
      // Prepare all actors for save (drop carried items, abandon tasks)
      this.prepareActorsForSave(game);

      // Clear task queue (tasks will be regenerated on load)
      game.taskQueue.clear();

      if (!game.world) {
        throw new Error('No world to save');
      }

      const saveData: SaveData = {
        version: SAVE_VERSION,
        savedAt: Date.now(),
        tick: game.tick,
        speed: game.speed,
        world: game.world.toJSON(),
        metadata: {
          name: name || `Save ${new Date().toLocaleString()}`,
          worldName: game.world.name,
        },
      };

      this.logger.info(`Game saved at tick ${game.tick}`);
      return saveData;
    } finally {
      // Restore pause state
      if (!wasPaused) {
        game.play();
      }
    }
  }

  /**
   * Load a save into the game.
   */
  load(game: IGame, data: SaveData): SaveLoadResult {
    try {
      // Validate save version
      if (data.version > SAVE_VERSION) {
        return {
          success: false,
          error: `Save version ${data.version} is newer than supported version ${SAVE_VERSION}`,
        };
      }

      // Stop game during load
      game.stop();

      // Clear existing state
      game.taskQueue.clear();

      // Rebuild world tree from save data
      const world = this.createNodeTree(data.world, game);
      game.world = world;

      // Restore game state
      game.tick = data.tick;
      game.speed = data.speed;

      // Emit load event
      game.eventBus.emit('game:loaded', { tick: game.tick, savedAt: data.savedAt });

      this.logger.info(`Game loaded from tick ${game.tick}`);

      // Start paused so player can review
      game.pause();

      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error('Failed to load save:', message);
      return {
        success: false,
        error: `Failed to load: ${message}`,
      };
    }
  }

  /**
   * Save to storage.
   */
  saveToStorage(game: IGame, slotName: string = 'quicksave'): SaveLoadResult {
    try {
      const saveData = this.save(game);
      const key = SAVE_STORAGE_PREFIX + slotName;
      const json = JSON.stringify(saveData);

      this.storage.setItem(key, json);

      this.logger.info(`Saved to slot '${slotName}'`);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: `Failed to save to storage: ${message}`,
      };
    }
  }

  /**
   * Load from storage.
   */
  loadFromStorage(game: IGame, slotName: string = 'quicksave'): SaveLoadResult {
    try {
      const key = SAVE_STORAGE_PREFIX + slotName;
      const json = this.storage.getItem(key);

      if (!json) {
        return {
          success: false,
          error: `No save found in slot '${slotName}'`,
        };
      }

      const saveData: SaveData = JSON.parse(json);
      return this.load(game, saveData);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: `Failed to load from storage: ${message}`,
      };
    }
  }

  /**
   * List available save slots in storage.
   */
  listSaves(): string[] {
    const saves: string[] = [];

    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key && key.startsWith(SAVE_STORAGE_PREFIX)) {
        saves.push(key.substring(SAVE_STORAGE_PREFIX.length));
      }
    }

    return saves.sort();
  }

  /**
   * Delete a save from storage.
   */
  deleteSave(slotName: string): boolean {
    const key = SAVE_STORAGE_PREFIX + slotName;
    if (this.storage.getItem(key)) {
      this.storage.removeItem(key);
      this.logger.info(`Deleted save '${slotName}'`);
      return true;
    }
    return false;
  }

  /**
   * Get save metadata without loading the full save.
   */
  getSaveInfo(slotName: string): { savedAt: number; tick: number; name?: string } | null {
    const key = SAVE_STORAGE_PREFIX + slotName;
    const json = this.storage.getItem(key);

    if (!json) return null;

    try {
      const data: SaveData = JSON.parse(json);
      return {
        savedAt: data.savedAt,
        tick: data.tick,
        name: data.metadata?.name,
      };
    } catch {
      return null;
    }
  }

  // ===========================================================================
  // Private Helpers
  // ===========================================================================

  /**
   * Prepare all actors for save by abandoning their tasks.
   * This ensures carried items are dropped back into the world.
   */
  private prepareActorsForSave(game: IGame): void {
    if (!game.world) return;

    this.walkNodes(game.world, (node) => {
      const actor = node.getTrait<ActorTrait>('actor');
      if (actor) {
        actor.prepareForSave(game, node);
      }
    });
  }

  /**
   * Recursively walk all nodes in the tree.
   */
  private walkNodes(node: INode, callback: (node: INode) => void): void {
    callback(node);
    for (const child of node.children) {
      this.walkNodes(child, callback);
    }
  }

  /**
   * Recursively create a node tree from data and register all nodes.
   */
  private createNodeTree(data: NodeData, game: IGame): INode {
    const node = new Node(data, game.tick);
    game.registerNode(node);

    if (data.children) {
      for (const childData of data.children) {
        const childNode = this.createNodeTree(childData, game);
        node.addChild(childNode);
      }
    }

    return node;
  }
}
