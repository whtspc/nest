/**
 * BuildingTaskGenerator - Manages building construction tasks
 *
 * Responsibilities:
 * 1. Find blueprints in the world
 * 2. Create haul tasks to deliver required resources NEAR blueprints (as siblings)
 * 3. Create build tasks when resources are nearby
 * 4. Complete buildings when all work parts are done
 */

import type { IGame, ISystem, INode } from '../core/types.js';
import type { BlueprintTrait } from '../traits/BlueprintTrait.js';
import type { HaulableTrait } from '../traits/HaulableTrait.js';
import { getLogger } from '../core/Logger.js';

interface BuildingDefinition {
  id: string;
  name: string;
  description: string;
  finalTraits: Record<string, unknown>;
}

export class BuildingTaskGenerator implements ISystem {
  readonly name = 'BuildingTaskGenerator';

  process(game: IGame): void {
    // Find all blueprints in the world
    const blueprints = this.findBlueprints(game);

    for (const blueprint of blueprints) {
      const blueprintTrait = blueprint.getTrait<BlueprintTrait>('blueprint');
      if (!blueprintTrait) continue;

      // Check if building is fully built - finalize it
      if (blueprintTrait.isFullyBuilt()) {
        this.finalizeBuilding(game, blueprint, blueprintTrait);
        continue;
      }

      // Create haul tasks for missing resources
      const missingResources = blueprintTrait.getMissingResources(blueprint, game);
      if (missingResources.size > 0) {
        this.createResourceHaulTasks(game, blueprint, blueprintTrait, missingResources);
      }

      // Cancel build tasks that can no longer start (resources consumed by other blueprints)
      this.cancelInvalidBuildTasks(game, blueprint, blueprintTrait);

      // Create build tasks for eligible work parts (can work in parallel with hauling)
      this.createBuildTasks(game, blueprint, blueprintTrait);
    }
  }

  /**
   * Find all blueprints in the world
   */
  private findBlueprints(game: IGame): INode[] {
    return game.getNodesByTrait('blueprint');
  }

  /**
   * Create haul tasks to deliver resources NEAR a blueprint (as siblings)
   */
  private createResourceHaulTasks(
    game: IGame,
    blueprint: INode,
    blueprintTrait: BlueprintTrait,
    missingResources: Map<string, number>
  ): void {
    const parent = blueprint.parent;
    if (!parent) return;

    for (const [resourceId, quantityNeeded] of missingResources) {
      // Find available resources of this type
      const availableResources = this.findAvailableResources(game, resourceId);

      let quantityAssigned = 0;
      for (const resource of availableResources) {
        if (quantityAssigned >= quantityNeeded) break;

        // Skip if resource already has ANY haul task (prevents back-and-forth between blueprints)
        const existingHaulTask = game.taskQueue.tasks.find(
          task => task.type === 'haul' && task.target === resource
        );
        if (existingHaulTask) {
          // Only count it if it's going to OUR blueprint's parent
          if (existingHaulTask.destination === parent) {
            quantityAssigned++;
          }
          continue;
        }

        // Skip if resource is already near ANOTHER blueprint that needs it
        if (this.isReservedForOtherBlueprint(resource, blueprint, game)) {
          continue;
        }

        // Create haul task to deliver resource NEAR blueprint (to parent, as sibling)
        game.taskQueue.addTask('haul', resource, parent, 8); // Higher priority for building materials
        quantityAssigned++;
      }
    }
  }

  /**
   * Check if a resource is already near another blueprint that needs it
   */
  private isReservedForOtherBlueprint(resource: INode, currentBlueprint: INode, game: IGame): boolean {
    const resourceParent = resource.parent;
    if (!resourceParent) return false;

    // Check siblings for other blueprints that need this resource
    for (const sibling of resourceParent.children) {
      if (sibling === resource) continue;
      if (sibling === currentBlueprint) continue; // Skip our own blueprint

      const otherBlueprint = sibling.getTrait<BlueprintTrait>('blueprint');
      if (!otherBlueprint) continue;

      // Check if this other blueprint needs this resource type
      for (const [resourceDefId] of otherBlueprint.requiredResources) {
        const def = game.definitions.get(resourceDefId) as { name: string } | undefined;
        if (def && resource.name === def.name) {
          // Check if blueprint still needs more of this resource
          const consumed = otherBlueprint.resourcesConsumed.get(resourceDefId) || 0;
          const required = otherBlueprint.requiredResources.get(resourceDefId) || 0;
          if (consumed < required) {
            return true; // Reserved for another blueprint
          }
        }
      }
    }
    return false;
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
      const definition = game.definitions.get(definitionId) as { name: string } | undefined;
      if (definition && item.name === definition.name) {
        resources.push(item);
      }
    }

    return resources;
  }

  /**
   * Cancel unclaimed build tasks that can no longer start
   * (e.g., resources were consumed by another blueprint in the same room)
   */
  private cancelInvalidBuildTasks(game: IGame, blueprint: INode, blueprintTrait: BlueprintTrait): void {
    const buildTasks = game.taskQueue.tasks.filter(
      task => task.type === 'build' && task.target === blueprint && !task.claimedBy
    );

    for (const task of buildTasks) {
      const partIndex = task.workPartIndex ?? 0;

      // Check if this work part can still start
      if (!blueprintTrait.canStartWorkPart(partIndex, blueprint, game)) {
        game.taskQueue.removeTask(task);
        getLogger().debug(
          `BuildingTaskGenerator: Cancelled build task for ${blueprint.name} part ${partIndex + 1} - resources no longer available`
        );
      }
    }
  }

  /**
   * Create build tasks for each eligible work part
   * Each work part becomes a separate task that can be worked on in parallel
   */
  private createBuildTasks(game: IGame, blueprint: INode, blueprintTrait: BlueprintTrait): void {
    const incompleteParts = blueprintTrait.getIncompleteWorkParts();

    for (const partIndex of incompleteParts) {
      // Skip if task already exists for this work part
      if (game.taskQueue.hasTaskForWorkPart(blueprint, partIndex)) {
        continue;
      }

      // Check if resources are available for this work part
      if (!blueprintTrait.canStartWorkPart(partIndex, blueprint, game)) {
        continue;
      }

      // Create build task for this work part
      game.taskQueue.addTask('build', blueprint, undefined, 9, partIndex);
    }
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

    const buildingDef = game.definitions.get(blueprintTrait.buildingId) as BuildingDefinition | undefined;
    if (!buildingDef) {
      getLogger().warn(`BuildingTaskGenerator: Building definition not found: ${blueprintTrait.buildingId}`);
      return;
    }

    // Create the final building node using finalTraits
    const building = game.createNodeFromData({
      name: buildingDef.name,
      description: buildingDef.description,
      traits: buildingDef.finalTraits,
    });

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
