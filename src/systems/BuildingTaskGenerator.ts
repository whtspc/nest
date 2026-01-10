/**
 * BuildingTaskGenerator - Manages building construction tasks
 *
 * Responsibilities:
 * 1. Find blueprints in the world
 * 2. Create haul tasks to deliver required resources to blueprints
 * 3. Create build tasks when resources are available
 * 4. Complete buildings when all work parts are done
 */

import type { IGame, ISystem, INode } from '../core/types.js';
import type { BlueprintTrait } from '../traits/BlueprintTrait.js';
import type { HaulableTrait } from '../traits/HaulableTrait.js';
import { getLogger } from '../core/Logger.js';

export class BuildingTaskGenerator implements ISystem {
  readonly name = 'BuildingTaskGenerator';

  process(game: IGame): void {
    // Find all blueprints in the world
    const blueprints = this.findBlueprints(game);

    for (const blueprint of blueprints) {
      const blueprintTrait = blueprint.getTrait<BlueprintTrait>('blueprint');
      if (!blueprintTrait) continue;

      // Check if blueprint needs resources
      if (!blueprintTrait.hasAllResources()) {
        this.createResourceHaulTasks(game, blueprint, blueprintTrait);
      }
      // Check if blueprint is ready for building
      else if (!blueprintTrait.isFullyBuilt()) {
        this.createBuildTask(game, blueprint, blueprintTrait);
      }
      // Check if blueprint is complete and should be finalized
      else {
        this.finalizeBuilding(game, blueprint, blueprintTrait);
      }
    }
  }

  /**
   * Find all blueprints in the world
   */
  private findBlueprints(game: IGame): INode[] {
    return game.getNodesByTrait('blueprint');
  }

  /**
   * Create haul tasks to deliver resources to a blueprint
   */
  private createResourceHaulTasks(game: IGame, blueprint: INode, blueprintTrait: BlueprintTrait): void {
    const missing = blueprintTrait.getMissingResources();

    for (const [resourceId, quantityNeeded] of missing) {
      // Find available resources of this type
      const availableResources = this.findAvailableResources(game, resourceId);

      let quantityAssigned = 0;
      for (const resource of availableResources) {
        if (quantityAssigned >= quantityNeeded) break;

        // Check if this resource already has a haul task to this blueprint
        const existingTask = game.taskQueue.tasks.find(
          task => task.type === 'haul' && task.target === resource && task.destination === blueprint
        );
        if (existingTask) {
          quantityAssigned++;
          continue;
        }

        // Create haul task to deliver resource to blueprint
        game.taskQueue.addTask('haul', resource, blueprint, 8); // Higher priority for building materials
        quantityAssigned++;
      }
    }
  }

  /**
   * Find available resources of a specific type
   */
  private findAvailableResources(game: IGame, definitionId: string): INode[] {
    const resources: INode[] = [];

    // Search through all haulable items
    for (const item of game.haulableItems) {
      const haulable = item.getTrait<HaulableTrait>('haulable');
      if (haulable?.forbidden) continue;

      // Match by name since we don't store definition ID on nodes
      const definition = game.definitions.get(definitionId) as any;
      if (definition && item.name === definition.name) {
        resources.push(item);
      }
    }

    return resources;
  }

  /**
   * Create a build task for the current work part
   */
  private createBuildTask(game: IGame, blueprint: INode, blueprintTrait: BlueprintTrait): void {
    // Check if there's already a build task for this blueprint
    const existingTask = game.taskQueue.tasks.find(
      task => task.type === 'build' && task.target === blueprint
    );
    if (existingTask) return;

    // Create build task
    game.taskQueue.addTask('build', blueprint, undefined, 9); // High priority
  }

  /**
   * Finalize building construction - transform blueprint into final building
   */
  private finalizeBuilding(game: IGame, blueprint: INode, blueprintTrait: BlueprintTrait): void {
    const parent = blueprint.parent;
    if (!parent) {
      getLogger().warn('BuildingTaskGenerator: Blueprint has no parent, cannot finalize');
      return;
    }

    const buildingDef = game.definitions.get(blueprintTrait.buildingId) as any;
    if (!buildingDef) {
      getLogger().warn(`BuildingTaskGenerator: Building definition not found: ${blueprintTrait.buildingId}`);
      return;
    }

    // Create the final building node
    const building = game.createNode(blueprintTrait.buildingId);

    // Add to parent at same position as blueprint
    const blueprintIndex = parent.children.indexOf(blueprint);
    parent.removeChild(blueprint);

    const children = [...parent.children];
    children.splice(blueprintIndex, 0, building);

    // Remove all children and re-add in new order
    for (const child of parent.children.slice()) {
      parent.removeChild(child);
    }
    for (const child of children) {
      parent.addChild(child);
    }

    // Destroy the blueprint node
    game.destroyNode(blueprint);

    game.log(`Construction complete: ${building.name}`);
    getLogger().info(`BuildingTaskGenerator: Finalized building ${building.name}`);
  }
}
