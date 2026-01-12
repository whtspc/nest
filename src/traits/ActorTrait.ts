/**
 * ActorTrait - Makes a node an active agent that can perform tasks
 *
 * Composable with any node to make it a "pawn" that can:
 * - Claim tasks from the TaskQueue
 * - Move through the world to reach task targets
 * - Work on tasks over time
 * - Complete tasks and trigger effects
 *
 * Movement is REACTIVE - decided each tick based on current world state.
 * No pre-calculated paths, so dynamic changes (spawning items, etc.) are handled automatically.
 */

import { BaseTrait, TraitRegistry } from '../core/Trait.js';
import type { ActorTraitData, Task, INode, IGame } from '../core/types.js';
import { HarvestableTrait } from './HarvestableTrait.js';
import { TraversableTrait } from './TraversableTrait.js';
import { BlueprintTrait } from './BlueprintTrait.js';
import { findLCA, getChildOnPathTo, getPositionInParent, findClosestByPredicate } from '../systems/Pathfinding.js';
import { EdibleTrait } from './EdibleTrait.js';
import { getLogger } from '../core/Logger.js';
import type { NeedsTrait } from './NeedsTrait.js';
import { NEEDS_THRESHOLDS } from './NeedsTrait.js';

export type ActorState = 'idle' | 'moving' | 'working' | 'sleeping' | 'eating';
export type HaulPhase = 'going_to_item' | 'going_to_destination' | 'walking_to_drop_position';
export type MovementPhase = 'ascending' | 'descending' | 'walking_to_target';

export class ActorTrait extends BaseTrait {
  readonly type = 'actor';

  /**
   * Skills affect work speed. Skill value is a multiplier (1.0 = normal).
   */
  skills: Record<string, number>;

  /**
   * Current task being worked on.
   */
  currentTask: Task | null = null;

  /**
   * Progress on current task (ticks worked).
   */
  taskProgress: number = 0;

  /**
   * Current state for UI display.
   */
  state: ActorState = 'idle';

  // ============================================================================
  // Reactive Movement State
  // ============================================================================

  /**
   * Target node we're moving toward.
   */
  targetNode: INode | null = null;

  /**
   * Lowest Common Ancestor between pawn and target.
   * Calculated once when target is set.
   */
  lca: INode | null = null;

  /**
   * Current movement phase.
   * - 'ascending': Walking toward entrance (pos 0) and up to LCA
   * - 'descending': Walking from LCA down toward target's container
   * - 'walking_to_target': In target's container, walking to target's position
   */
  movementPhase: MovementPhase = 'ascending';

  /**
   * Progress on current position step (ticks spent).
   */
  movementProgress: number = 0;

  /**
   * Whether to enter the target node (for destinations like stockpiles) or just reach it.
   */
  enterTarget: boolean = false;

  // ============================================================================
  // Haul State
  // ============================================================================

  /**
   * Item currently being carried (for haul tasks).
   */
  carrying: INode | null = null;

  /**
   * Current phase of haul task.
   */
  haulPhase: HaulPhase = 'going_to_item';

  /**
   * Movement target node name for status display.
   */
  movementTargetName: string = '';

  // ============================================================================
  // Sleep State
  // ============================================================================

  /**
   * Target node where the pawn will sleep (e.g., Sleeping Area).
   */
  sleepTarget: INode | null = null;

  /**
   * Whether the pawn is currently going to sleep (not yet sleeping).
   */
  goingToSleep: boolean = false;

  // ============================================================================
  // Eat State
  // ============================================================================

  /**
   * Target food node the pawn is going to eat.
   */
  eatTarget: INode | null = null;

  /**
   * Whether the pawn is currently going to eat (moving to food).
   */
  goingToEat: boolean = false;

  /**
   * Progress on eating (ticks spent eating). Eating takes 5 ticks.
   */
  eatingProgress: number = 0;

  /**
   * Last game tick when this actor was processed.
   * Used to prevent duplicate processing when pawn moves in children array.
   */
  private lastTickedAt: number = -1;

  constructor(data: unknown) {
    super();
    const d = data as ActorTraitData;
    const logger = getLogger();

    // Validate and sanitize skills
    const rawSkills = d.skills ?? {};
    this.skills = {};

    for (const [skill, value] of Object.entries(rawSkills)) {
      if (typeof value !== 'number') {
        logger.warn(`ActorTrait: skill '${skill}' must be a number, got ${typeof value}, using 1.0`);
        this.skills[skill] = 1.0;
      } else if (value <= 0) {
        logger.warn(`ActorTrait: skill '${skill}' must be > 0, got ${value}, using 0.1`);
        this.skills[skill] = 0.1; // Minimum skill multiplier
      } else {
        this.skills[skill] = value;
      }
    }
  }

  /**
   * Main tick - claim tasks, move to targets, work on them, complete them.
   */
  tick(node: INode, game: IGame): void {
    // Prevent duplicate processing when pawn moves in children array during parent's iteration
    if (this.lastTickedAt === game.tick) {
      return;
    }
    this.lastTickedAt = game.tick;

    // If sleeping, process sleep and don't do anything else
    if (this.state === 'sleeping') {
      this.processSleeping(node, game);
      return;
    }

    // If going to sleep but still moving, continue movement
    if (this.goingToSleep) {
      if (this.state === 'moving') {
        this.processMovement(node, game);
      }
      // Check if we arrived at sleep location (processMovement may have set state to 'working')
      if (this.state === 'working' as ActorState) {
        // We've arrived, start sleeping
        this.state = 'sleeping';
        game.log(`${node.name} went to sleep`);
      }
      return;
    }

    // If eating, process eating and don't do anything else
    if (this.state === 'eating') {
      this.processEating(node, game);
      return;
    }

    // If going to eat but still moving, continue movement
    if (this.goingToEat) {
      // Validate eat target still exists and is edible
      if (!this.eatTarget || !this.eatTarget.parent) {
        logger.debug(`[Eat] ${node.name}: eat target no longer exists, searching for new food`);
        this.finishEating();
        this.startEating(node, game);
        return;
      }
      const edible = this.eatTarget.getTrait<EdibleTrait>('edible');
      if (!edible || edible.isSpoiled()) {
        logger.debug(`[Eat] ${node.name}: eat target spoiled or no longer edible, searching for new food`);
        this.finishEating();
        this.startEating(node, game);
        return;
      }

      if (this.state === 'moving') {
        this.processMovement(node, game);
      }
      // Check if we arrived at food (processMovement may have set state to 'working')
      if (this.state === 'working' as ActorState) {
        // We've arrived, start eating
        this.state = 'eating';
        this.eatingProgress = 0;
      }
      return;
    }

    // If no current task, try to claim one
    if (!this.currentTask) {
      this.tryClaimTask(node, game);
    }

    // If we have a task, process it
    if (this.currentTask) {
      this.processTask(node, game);
    }
  }

  /**
   * Try to claim a task from the queue.
   * First checks if the pawn needs to eat (hungry) or sleep (exhausted).
   * Hunger is checked before exhaustion - eating takes priority.
   */
  private tryClaimTask(node: INode, game: IGame): void {
    const logger = getLogger();
    const needs = node.getTrait<NeedsTrait>('needs');

    // Check hunger FIRST (higher priority than sleep)
    if (needs && needs.hunger < NEEDS_THRESHOLDS.HUNGRY) {
      logger.debug(`[Eat] ${node.name}: hunger=${needs.hunger}, hungry! Starting eat behavior.`);
      this.startEating(node, game);
      return;
    }

    // Then check if exhausted and needs to sleep
    if (needs && needs.rest < NEEDS_THRESHOLDS.EXHAUSTED) {
      logger.debug(`[Sleep] ${node.name}: rest=${needs.rest}, exhausted! Starting sleep behavior.`);
      this.startSleeping(node, game);
      return;
    }

    const pendingBefore = game.taskQueue.pendingCount;

    // Prefer build (high priority), then harvest, then haul
    const task = game.taskQueue.claimTask(node.id, ['build', 'harvest', 'haul']);

    // Debug: Log task claiming attempts
    if (pendingBefore > 0 || task) {
      logger.debug(`[TaskClaim] ${node.name}: pending=${pendingBefore}, claimed=${task ? `${task.type}:${task.target.name}` : 'none'}`);
    }

    if (task) {
      // Reset state before starting new task
      this.resetTaskState();
      this.currentTask = task;

      // Start by moving to the target
      this.startMovingToTarget(node, task.target);
    } else {
      this.state = 'idle';
    }
  }

  /**
   * Start moving to a target node using reactive movement.
   * @param enterTarget - If true, move INTO the target. If false, move to target's parent (where target is located).
   */
  private startMovingToTarget(pawn: INode, target: INode, enterTarget: boolean = false): void {
    const pawnParent = pawn.parent;
    // For items, we go to where they are (parent). For destinations like stockpiles, we enter them directly.
    const targetLocation = enterTarget ? target : (target.parent || target);

    if (!pawnParent) {
      this.state = 'idle';
      return;
    }

    // If already at target location, skip movement
    if (pawnParent === targetLocation) {
      // If we need to walk to a specific position in this container
      if (!enterTarget && target.parent === pawnParent) {
        // We're in the same container as the target, just need to walk to it
        this.targetNode = target;
        this.lca = pawnParent; // LCA is current container
        this.movementPhase = 'walking_to_target';
        this.movementProgress = 0;
        this.state = 'moving';
        this.enterTarget = enterTarget;
        this.movementTargetName = target.name;
        return;
      }
      this.state = 'working';
      this.targetNode = null;
      this.lca = null;
      return;
    }

    // Calculate LCA
    const lca = findLCA(pawnParent, targetLocation);
    if (!lca) {
      // No path exists
      this.state = 'idle';
      return;
    }

    this.targetNode = target;
    this.lca = lca;
    this.enterTarget = enterTarget;
    this.movementTargetName = target.name;

    // Determine starting phase
    if (pawnParent === lca) {
      // Already at LCA, start descending
      this.movementPhase = 'descending';
    } else {
      // Need to ascend first
      this.movementPhase = 'ascending';
    }

    this.movementProgress = 0;
    this.state = 'moving';
  }

  /**
   * Process the current task - handle movement or work.
   */
  private processTask(node: INode, game: IGame): void {
    if (!this.currentTask) return;

    const task = this.currentTask;

    // Validate task target still exists in the world
    // For haul tasks, the target (item) must have a parent (still in world)
    // unless we're already carrying it
    if (task.type === 'haul' && this.haulPhase === 'going_to_item') {
      if (!task.target.parent && this.carrying !== task.target) {
        // Item was already picked up by another pawn or destroyed
        this.abandonTask(game, node);
        return;
      }

      // If item is already at the destination, haul is complete
      if (task.destination && task.target.parent === task.destination) {
        // Item already delivered by another pawn, complete/abandon this task
        game.taskQueue.completeTask(task);
        this.resetTaskState();
        return;
      }
    }

    // If moving, continue movement
    if (this.state === 'moving') {
      this.processMovement(node, game);
      return;
    }

    // If at destination, work on task
    if (this.state === 'working') {
      this.workOnTask(node, game);
      return;
    }

    // If we're idle but have a task, something went wrong - try to recover
    if (this.state === 'idle') {
      // Try to restart movement to target
      if (task.type === 'haul' && this.haulPhase === 'going_to_item') {
        if (task.target.parent) {
          this.startMovingToTarget(node, task.target);
        } else {
          this.abandonTask(game, node);
        }
      } else if (task.type === 'haul' && this.haulPhase === 'going_to_destination') {
        if (task.destination) {
          this.startMovingToTarget(node, task.destination, true);
        } else {
          this.abandonTask(game, node);
        }
      } else {
        // For other tasks, abandon if stuck in idle
        this.abandonTask(game, node);
      }
    }
  }

  /**
   * Process reactive movement - decide what to do THIS tick based on current state.
   */
  private processMovement(pawn: INode, game: IGame): void {
    const parent = pawn.parent;
    if (!parent) {
      this.state = 'working';
      return;
    }

    // Special case: walking to drop position in stockpile (no targetNode needed)
    if (this.haulPhase === 'walking_to_drop_position') {
      const traversable = parent.getTrait<TraversableTrait>('traversable');
      const stepCost = traversable?.getEffectiveStepCost() ?? 1;
      const myPosition = getPositionInParent(pawn);
      this.processWalkingToDropPosition(pawn, parent, myPosition, stepCost);
      return;
    }

    if (!this.targetNode) {
      this.state = 'working';
      return;
    }

    // Get step cost from parent's TraversableTrait
    const traversable = parent.getTrait<TraversableTrait>('traversable');
    const stepCost = traversable?.getEffectiveStepCost() ?? 1;

    const myPosition = getPositionInParent(pawn);

    switch (this.movementPhase) {
      case 'ascending':
        this.processAscending(pawn, parent, myPosition, stepCost, game);
        break;
      case 'descending':
        this.processDescending(pawn, parent, myPosition, stepCost, game);
        break;
      case 'walking_to_target':
        this.processWalkingToTarget(pawn, parent, myPosition, stepCost, game);
        break;
    }
  }

  /**
   * Ascending phase: Walk toward position 0, then exit to parent.
   */
  private processAscending(pawn: INode, parent: INode, myPosition: number, stepCost: number, game: IGame): void {
    const logger = getLogger();

    logger.debug(`[Movement] ${pawn.name}: ascending, myPos=${myPosition}, stepCost=${stepCost}, progress=${this.movementProgress}, parent=${parent.name}`);

    if (myPosition > 0) {
      // Need to walk toward entrance (position 0)
      this.movementProgress++;
      if (this.movementProgress >= stepCost) {
        // Move one position toward entrance
        logger.debug(`[Movement] ${pawn.name}: stepping toward entrance, ${myPosition} -> ${myPosition - 1}`);
        const moved = this.reorderPawnInParent(pawn, parent, myPosition - 1);
        if (moved) {
          this.movementProgress = 0;
        }
      }
    } else {
      // At position 0, exit to parent (FREE)
      const grandparent = parent.parent;
      logger.debug(`[Movement] ${pawn.name}: at position 0, trying to exit to grandparent=${grandparent?.name || 'null'}, lca=${this.lca?.name || 'null'}`);

      if (grandparent) {
        // Exit: appear at parent's position in grandparent
        const parentPosition = getPositionInParent(parent);
        logger.debug(`[Movement] ${pawn.name}: exiting ${parent.name} to ${grandparent.name} at position ${parentPosition}`);

        parent.removeChild(pawn);
        this.insertPawnAtPosition(pawn, grandparent, parentPosition);

        // Check if we've reached LCA
        if (grandparent === this.lca) {
          logger.debug(`[Movement] ${pawn.name}: reached LCA, switching to descending`);
          this.movementPhase = 'descending';
        }
        this.movementProgress = 0;
      } else {
        // Can't go higher, something is wrong
        logger.warn(`[Movement] ${pawn.name}: can't exit ${parent.name}, no grandparent! Abandoning task.`);
        this.abandonTask(game, pawn);
      }
    }
  }

  /**
   * Descending phase: Walk toward the child that leads to target, then enter it.
   */
  private processDescending(pawn: INode, parent: INode, myPosition: number, stepCost: number, game: IGame): void {
    const logger = getLogger();

    if (!this.targetNode) {
      logger.debug(`[Movement] ${pawn.name}: descending but no target, switching to working`);
      this.state = 'working';
      return;
    }

    const targetLocation = this.enterTarget ? this.targetNode : (this.targetNode.parent || this.targetNode);

    logger.debug(`[Movement] ${pawn.name}: descending, myPos=${myPosition}, parent=${parent.name}, targetLocation=${targetLocation.name}`);

    // Check if we've reached the target's container
    if (parent === targetLocation) {
      if (this.enterTarget) {
        // We wanted to enter the target, and we're in it
        logger.debug(`[Movement] ${pawn.name}: reached target (enterTarget=true), switching to working`);
        this.state = 'working';
        this.targetNode = null;
        this.lca = null;
      } else {
        // We're in the same container as the target, now walk to it
        logger.debug(`[Movement] ${pawn.name}: reached target's container, switching to walking_to_target`);
        this.movementPhase = 'walking_to_target';
        this.movementProgress = 0;
      }
      return;
    }

    // Find which child leads to target
    const nextChild = getChildOnPathTo(parent, targetLocation);
    if (!nextChild) {
      // Can't find path, abort
      logger.warn(`[Movement] ${pawn.name}: can't find child leading to ${targetLocation.name} from ${parent.name}, abandoning`);
      this.abandonTask(game, pawn);
      return;
    }

    const childPosition = getPositionInParent(nextChild);
    const distance = Math.abs(myPosition - childPosition);

    logger.debug(`[Movement] ${pawn.name}: descending toward ${nextChild.name} at position ${childPosition}, distance=${distance}`);

    // Adjacent to child (next to it in array) - can enter!
    if (distance <= 1) {
      logger.debug(`[Movement] ${pawn.name}: adjacent to ${nextChild.name}, entering at position 0`);
      parent.removeChild(pawn);
      this.insertPawnAtPosition(pawn, nextChild, 0);
      this.movementProgress = 0;

      // Check if we've reached target's container
      if (nextChild === targetLocation) {
        if (this.enterTarget) {
          logger.debug(`[Movement] ${pawn.name}: entered target, switching to working`);
          this.state = 'working';
          this.targetNode = null;
          this.lca = null;
        } else {
          logger.debug(`[Movement] ${pawn.name}: entered target's container, switching to walking_to_target`);
          this.movementPhase = 'walking_to_target';
        }
      }
      return;
    }

    // Need to walk toward child
    this.movementProgress++;
    if (this.movementProgress >= stepCost) {
      let moved = false;
      if (myPosition < childPosition) {
        logger.debug(`[Movement] ${pawn.name}: stepping forward, ${myPosition} -> ${myPosition + 1}`);
        moved = this.reorderPawnInParent(pawn, parent, myPosition + 1);
      } else {
        logger.debug(`[Movement] ${pawn.name}: stepping back, ${myPosition} -> ${myPosition - 1}`);
        moved = this.reorderPawnInParent(pawn, parent, myPosition - 1);
      }
      if (moved) {
        this.movementProgress = 0;
      }
    }
  }

  /**
   * Walking to target phase: Walk to the target's position within the current container.
   * Pawn is "at" the target when ADJACENT (positions differ by 1 or less).
   */
  private processWalkingToTarget(pawn: INode, parent: INode, myPosition: number, stepCost: number, _game: IGame): void {
    const logger = getLogger();

    if (!this.targetNode || this.targetNode.parent !== parent) {
      // Target moved or invalid
      logger.debug(`[Movement] ${pawn.name}: target invalid or moved, switching to working`);
      this.state = 'working';
      this.targetNode = null;
      this.lca = null;
      return;
    }

    const targetPosition = getPositionInParent(this.targetNode);
    const distance = Math.abs(myPosition - targetPosition);

    logger.debug(`[Movement] ${pawn.name}: walking_to_target, myPos=${myPosition}, targetPos=${targetPosition}, distance=${distance}`);

    // Adjacent to target (next to it in array) - we've arrived!
    if (distance <= 1) {
      logger.debug(`[Movement] ${pawn.name}: adjacent to ${this.targetNode.name}, switching to working`);
      this.state = 'working';
      this.targetNode = null;
      this.lca = null;
      return;
    }

    // Need to walk toward target
    this.movementProgress++;
    if (this.movementProgress >= stepCost) {
      let moved = false;
      if (myPosition < targetPosition) {
        // Walk forward
        moved = this.reorderPawnInParent(pawn, parent, myPosition + 1);
      } else {
        // Walk backward
        moved = this.reorderPawnInParent(pawn, parent, myPosition - 1);
      }
      if (moved) {
        this.movementProgress = 0;
      }
    }
  }

  /**
   * Walking to drop position phase: Walk to the end of the stockpile before dropping item.
   * This adds a time penalty for crowded stockpiles.
   */
  private processWalkingToDropPosition(pawn: INode, parent: INode, myPosition: number, stepCost: number): void {
    const logger = getLogger();

    // Target is the last position in the stockpile (end of the array)
    const lastPosition = parent.children.length - 1;

    logger.debug(`[Haul] ${pawn.name}: walking to drop position, myPos=${myPosition}, lastPos=${lastPosition}`);

    // If we're at the end, switch to working (will complete haul on next tick)
    if (myPosition >= lastPosition) {
      logger.debug(`[Haul] ${pawn.name}: reached end of stockpile, ready to drop`);
      this.state = 'working';
      this.movementProgress = 0;
      return;
    }

    // Walk toward the end (higher positions)
    this.movementProgress++;
    if (this.movementProgress >= stepCost) {
      const moved = this.reorderPawnInParent(pawn, parent, myPosition + 1);
      if (moved) {
        this.movementProgress = 0;
      }
    }
  }

  /**
   * Reorder pawn within parent's children array to new position.
   * Returns true if movement succeeded, false if blocked.
   *
   * Movement rules:
   * - Pawns heading toward exit (position 0) have priority
   * - Among pawns going same direction: lower ID goes first (deterministic tie-breaker)
   * - This prevents deadlocks with any number of pawns
   */
  private reorderPawnInParent(pawn: INode, parent: INode, newPosition: number): boolean {
    const logger = getLogger();
    const currentIndex = parent.children.indexOf(pawn);
    if (currentIndex === -1) return false;

    const movingTowardExit = newPosition < currentIndex;

    // Check if target position has another pawn that's also moving
    const targetNode = parent.children[newPosition];
    if (targetNode) {
      const otherActor = targetNode.getTrait<ActorTrait>('actor');
      if (otherActor && otherActor.state === 'moving') {
        // To know other pawn's direction, we check if they're at a position
        // where they'd be moving toward or away from exit
        // They're at newPosition. If they want to go to a lower position, they're heading to exit.
        // We can infer: if I'm moving toward them (my newPosition = their currentPosition),
        // they must be moving opposite to me OR same direction.

        // Simple robust rule: pawns moving toward exit have priority.
        // Among same direction: use ID as tie-breaker.

        if (movingTowardExit) {
          // I'm heading toward exit (lower positions)
          // If other pawn has lower ID, they go first
          if (pawn.id > targetNode.id) {
            logger.debug(`[Movement] ${pawn.name}: yielding to ${targetNode.name} (they have ID priority)`);
            return false;
          }
          // I have priority (lower ID or heading to exit), swap positions
          logger.debug(`[Movement] ${pawn.name}: passing ${targetNode.name} (I have priority)`);
        } else {
          // I'm heading away from exit (higher positions)
          // Yield to anyone heading toward exit, or to lower ID
          if (pawn.id > targetNode.id) {
            logger.debug(`[Movement] ${pawn.name}: yielding to ${targetNode.name} (they have ID priority)`);
            return false;
          }
          // I have lower ID, swap positions
          logger.debug(`[Movement] ${pawn.name}: passing ${targetNode.name} (I have ID priority)`);
        }
      }
    }

    // Remove from current position
    parent.children.splice(currentIndex, 1);
    // Insert at new position
    parent.children.splice(newPosition, 0, pawn);
    return true;
  }

  /**
   * Insert pawn at specific position in a container's children array.
   */
  private insertPawnAtPosition(pawn: INode, container: INode, position: number): void {
    // Set parent reference
    (pawn as { parent: INode | null }).parent = container;
    // Insert at position
    container.children.splice(position, 0, pawn);
  }

  /**
   * Work on the current task.
   */
  private workOnTask(node: INode, game: IGame): void {
    if (!this.currentTask) return;

    const task = this.currentTask;

    switch (task.type) {
      case 'harvest':
        this.workOnHarvest(node, game, task);
        break;
      case 'haul':
        this.workOnHaul(node, game, task);
        break;
      case 'build':
        this.workOnBuild(node, game, task);
        break;
      default:
        // Unknown task type, abandon it
        this.abandonTask(game, node);
    }
  }

  /**
   * Work on a harvest task.
   */
  private workOnHarvest(node: INode, game: IGame, task: Task): void {
    const harvestable = task.target.getTrait<HarvestableTrait>('harvestable');
    if (!harvestable || harvestable.depleted) {
      this.abandonTask(game, node);
      return;
    }

    this.taskProgress++;

    const duration = harvestable.duration;
    const skillMultiplier = this.skills['harvesting'] ?? 1.0;
    const adjustedDuration = Math.ceil(duration / skillMultiplier);

    if (this.taskProgress >= adjustedDuration) {
      this.completeHarvest(node, game, task, harvestable);
    }
  }

  /**
   * Complete a harvest task - spawn yield items.
   */
  private completeHarvest(
    node: INode,
    game: IGame,
    task: Task,
    harvestable: HarvestableTrait
  ): void {
    const logger = getLogger();

    // Spawn yielded items at the target's parent location
    const spawnLocation = task.target.parent || task.target;

    let totalSpawned = 0;
    for (const yieldDef of harvestable.yields) {
      const [minQty, maxQty] = yieldDef.quantity;
      const quantity = Math.floor(Math.random() * (maxQty - minQty + 1)) + minQty;

      for (let i = 0; i < quantity; i++) {
        // Create item from definition (data-driven) or fallback
        const itemNode = this.createHarvestedItem(game, yieldDef.item);

        spawnLocation.addChild(itemNode);
        game.eventBus.emit('item:spawned', { item: itemNode, source: task.target, tick: game.tick });
        totalSpawned++;
      }
    }

    logger.debug(`[Harvest] ${node.name} completed harvest of ${task.target.name}, spawned ${totalSpawned} items at ${spawnLocation.name}`);

    // Log to game event log
    game.log(`${node.name} harvested ${task.target.name}`);

    // Mark as depleted
    harvestable.markDepleted(game.tick);

    // Complete the task
    game.taskQueue.completeTask(task);
    this.resetTaskState();

    game.eventBus.emit('task:completed', { task, actor: node, tick: game.tick });
  }

  /**
   * Create a harvested item from its definition ID.
   */
  private createHarvestedItem(game: IGame, itemDefId: string): INode {
    return game.createNode(itemDefId);
  }

  /**
   * Work on a build task.
   * Each task is for a specific work part (task.workPartIndex).
   */
  private workOnBuild(node: INode, game: IGame, task: Task): void {
    const blueprint = task.target.getTrait<BlueprintTrait>('blueprint');

    if (!blueprint) {
      this.abandonTask(game, node);
      return;
    }

    // Get the work part this task is assigned to
    const partIndex = task.workPartIndex ?? 0;
    const workPart = blueprint.workParts[partIndex];

    if (!workPart || workPart.completed) {
      // Work part already done (possibly by another pawn), complete this task
      game.taskQueue.completeTask(task);
      this.resetTaskState();
      return;
    }

    // At the start, consume resources for this work part
    if (this.taskProgress === 0) {
      const resourcesForPart = blueprint.getResourcesForPart(partIndex);
      let consumed = 0;

      for (let i = 0; i < resourcesForPart; i++) {
        if (!blueprint.consumeOneResource(task.target, game)) {
          if (consumed === 0) {
            // No resources available, go idle and wait
            this.state = 'idle';
            return;
          }
          // Consumed some but not all, continue with partial resources
          break;
        }
        consumed++;
      }

      if (consumed > 0) {
        game.log(`${node.name} used ${consumed} resource(s) for ${task.target.name}`);
      }
    }

    this.taskProgress++;

    const duration = workPart.duration;
    const skillMultiplier = this.skills['construction'] ?? 1.0;
    const adjustedDuration = Math.ceil(duration / skillMultiplier);

    if (this.taskProgress >= adjustedDuration) {
      // Complete THIS work part
      blueprint.completeWorkPart(partIndex);

      const logger = getLogger();
      logger.debug(`[Build] ${node.name} completed work part ${partIndex + 1} on ${task.target.name}`);
      game.log(`${node.name} completed part ${partIndex + 1} of ${task.target.name}`);

      // Complete this task (each work part is a separate task)
      game.taskQueue.completeTask(task);
      this.resetTaskState();
      game.eventBus.emit('task:completed', { task, actor: node, tick: game.tick });
    }
  }

  /**
   * Work on a haul task.
   */
  private workOnHaul(node: INode, game: IGame, task: Task): void {
    const logger = getLogger();

    if (!task.destination) {
      this.abandonTask(game, node);
      return;
    }

    if (this.haulPhase === 'going_to_item') {
      // Pick up the item - remove from current location
      this.carrying = task.target;
      if (task.target.parent) {
        task.target.parent.removeChild(task.target);
      }

      // Now go to destination - enter the stockpile itself
      this.haulPhase = 'going_to_destination';
      this.startMovingToTarget(node, task.destination, true);

      // If already at destination, start walking to drop position
      if (this.state === 'working') {
        this.startWalkingToDropPosition(node, task.destination, logger);
      }
    } else if (this.haulPhase === 'going_to_destination') {
      // We've arrived at destination stockpile, now walk to the end before dropping
      this.startWalkingToDropPosition(node, task.destination, logger);
    } else if (this.haulPhase === 'walking_to_drop_position') {
      // We're at the drop position, complete the haul
      this.completeHaul(node, game, task);
    }
  }

  /**
   * Start walking to the end of the stockpile before dropping item.
   * This adds a time penalty for crowded stockpiles.
   */
  private startWalkingToDropPosition(pawn: INode, destination: INode, logger: ReturnType<typeof getLogger>): void {
    const parent = pawn.parent;
    if (!parent || parent !== destination) {
      // Not in the stockpile yet, shouldn't happen but handle gracefully
      logger.warn(`[Haul] ${pawn.name}: tried to walk to drop position but not in destination`);
      return;
    }

    const existingItems = parent.children.filter(child => child !== pawn);
    const lastPosition = parent.children.length - 1;
    const myPosition = getPositionInParent(pawn);

    logger.debug(`[Haul] ${pawn.name}: entered stockpile with ${existingItems.length} items, walking to end (pos ${lastPosition})`);

    // If already at the end or stockpile is empty, complete immediately
    if (myPosition >= lastPosition || existingItems.length === 0) {
      logger.debug(`[Haul] ${pawn.name}: already at end of stockpile, dropping item`);
      this.haulPhase = 'walking_to_drop_position';
      this.state = 'working';
      return;
    }

    // Start walking to the end
    this.haulPhase = 'walking_to_drop_position';
    this.state = 'moving';
    this.movementProgress = 0;
    this.movementTargetName = `end of ${destination.name}`;
  }

  /**
   * Complete a haul task - move item to destination.
   * Resources for blueprints are now hauled to the blueprint's parent (as siblings).
   */
  private completeHaul(node: INode, game: IGame, task: Task): void {
    const item = task.target;
    const destination = task.destination;

    if (!destination) {
      this.abandonTask(game, node);
      return;
    }

    // Normal haul - add item to destination container
    const success = destination.addChild(item);
    if (!success) {
      // Destination full or rejected, abandon task
      this.abandonTask(game, node);
      return;
    }

    game.log(`${node.name} hauled ${item.name} to ${destination.name}`);

    game.taskQueue.completeTask(task);
    this.resetTaskState();

    game.eventBus.emit('task:completed', { task, actor: node, tick: game.tick });
  }

  /**
   * Reset all task-related state to idle defaults.
   * Call this when completing, abandoning, or before starting a new task.
   */
  private resetTaskState(): void {
    this.currentTask = null;
    this.taskProgress = 0;
    this.targetNode = null;
    this.lca = null;
    this.movementPhase = 'ascending';
    this.movementProgress = 0;
    this.enterTarget = false;
    this.carrying = null;
    this.haulPhase = 'going_to_item';
    this.movementTargetName = '';
    this.state = 'idle';
    this.sleepTarget = null;
    this.goingToSleep = false;
    // Eating state
    this.eatTarget = null;
    this.goingToEat = false;
    this.eatingProgress = 0;
  }

  // ============================================================================
  // Sleep Behavior
  // ============================================================================

  /**
   * Find the Sleeping Area and start moving toward it.
   */
  private startSleeping(pawn: INode, game: IGame): void {
    const logger = getLogger();

    // Find the Sleeping Area by traversing the world tree
    const sleepingArea = this.findSleepingArea(game.world);

    if (!sleepingArea) {
      logger.warn(`[Sleep] ${pawn.name}: No Sleeping Area found, sleeping in place`);
      // Sleep in place if no sleeping area
      this.state = 'sleeping';
      this.goingToSleep = false;
      game.log(`${pawn.name} collapsed from exhaustion`);
      return;
    }

    logger.debug(`[Sleep] ${pawn.name}: Found Sleeping Area, starting movement`);

    // Reset any current task state
    this.resetTaskState();

    // Set up sleep target and start moving
    this.sleepTarget = sleepingArea;
    this.goingToSleep = true;

    // Start moving to sleeping area (enter it)
    this.startMovingToTarget(pawn, sleepingArea, true);

    // If already at the sleeping area, start sleeping immediately
    if (this.state === 'working') {
      this.state = 'sleeping';
      this.goingToSleep = false;
      game.log(`${pawn.name} went to sleep`);
    }
  }

  /**
   * Find the Sleeping Area node in the world tree.
   */
  private findSleepingArea(root: INode | null): INode | null {
    if (!root) return null;

    const queue: INode[] = [root];

    while (queue.length > 0) {
      const node = queue.shift()!;

      if (node.name === 'Sleeping Area') {
        return node;
      }

      for (const child of node.children) {
        queue.push(child);
      }
    }

    return null;
  }

  /**
   * Process sleeping - restore rest over time and wake up when rested.
   */
  private processSleeping(pawn: INode, game: IGame): void {
    const logger = getLogger();
    const needs = pawn.getTrait<NeedsTrait>('needs');

    if (!needs) {
      // No needs trait, just wake up
      this.wakeUp(pawn, game);
      return;
    }

    // Restore rest (0.5 per tick = faster recovery while sleeping)
    needs.sleep(0.5);

    // Check if rested enough (80% is well-rested)
    if (needs.rest >= 80) {
      logger.debug(`[Sleep] ${pawn.name}: rest=${needs.rest}, waking up`);
      this.wakeUp(pawn, game);
    }
  }

  /**
   * Wake up from sleeping and return to idle state.
   */
  private wakeUp(pawn: INode, game: IGame): void {
    this.state = 'idle';
    this.goingToSleep = false;
    this.sleepTarget = null;
    game.log(`${pawn.name} woke up rested`);
  }

  // ============================================================================
  // Eat Behavior
  // ============================================================================

  /**
   * Find closest food and start moving toward it.
   */
  private startEating(pawn: INode, game: IGame): void {
    const logger = getLogger();

    // Find closest non-spoiled food
    const food = this.findClosestFood(pawn, game);

    if (!food) {
      logger.debug(`[Eat] ${pawn.name}: No food found, continuing with tasks`);
      // No food available - don't block the pawn, let them work
      return;
    }

    logger.debug(`[Eat] ${pawn.name}: Found food ${food.name}, starting movement`);

    // Reset any current task state
    this.resetTaskState();

    // Set up eat target and start moving
    this.eatTarget = food;
    this.goingToEat = true;
    this.movementTargetName = food.name;

    // Start moving to food (don't enter it, just reach it)
    this.startMovingToTarget(pawn, food, false);

    // If already adjacent to food, start eating immediately
    if (this.state === 'working') {
      this.state = 'eating';
      this.eatingProgress = 0;
    }
  }

  /**
   * Find the closest edible, non-spoiled food item.
   */
  private findClosestFood(pawn: INode, game: IGame): INode | null {
    const pawnLocation = pawn.parent || pawn;

    // Get all edible items via O(1) trait index
    const edibles = game.getNodesByTrait('edible');

    const result = findClosestByPredicate({
      source: pawnLocation,
      candidates: edibles,
      predicate: (node) => {
        const edible = node.getTrait<EdibleTrait>('edible');
        return edible !== undefined && !edible.isSpoiled();
      },
    });

    return result?.node ?? null;
  }

  /**
   * Process eating - increment progress and consume when done.
   */
  private processEating(pawn: INode, game: IGame): void {
    const logger = getLogger();

    // Check if food is still valid
    if (!this.eatTarget) {
      logger.warn(`[Eat] ${pawn.name}: No eat target, returning to idle`);
      this.finishEating();
      return;
    }

    // Check if food was eaten by another pawn or moved
    const edible = this.eatTarget.getTrait<EdibleTrait>('edible');
    if (!edible) {
      logger.debug(`[Eat] ${pawn.name}: Food ${this.eatTarget.name} is no longer edible, searching for new food`);
      this.finishEating();
      this.startEating(pawn, game);
      return;
    }

    // Increment eating progress
    this.eatingProgress++;

    // Eating takes 5 ticks
    if (this.eatingProgress >= 5) {
      this.consumeFood(pawn, game);
    }
  }

  /**
   * Consume the food at eatTarget.
   */
  private consumeFood(pawn: INode, game: IGame): void {
    const logger = getLogger();

    if (!this.eatTarget) {
      logger.warn(`[Eat] ${pawn.name}: No eat target to consume`);
      this.finishEating();
      return;
    }

    const edible = this.eatTarget.getTrait<EdibleTrait>('edible');
    if (!edible) {
      logger.warn(`[Eat] ${pawn.name}: Target ${this.eatTarget.name} has no edible trait`);
      this.finishEating();
      return;
    }

    // Consume the food (this also removes it from the world)
    edible.consume(this.eatTarget, pawn, game);

    // Emit event for UI/logging
    game.eventBus.emit('pawn:ate', {
      pawn,
      food: this.eatTarget,
      tick: game.tick,
    });

    logger.debug(`[Eat] ${pawn.name}: Finished eating ${this.eatTarget.name}`);
    this.finishEating();
  }

  /**
   * Clean up eating state and return to idle.
   */
  private finishEating(): void {
    this.eatTarget = null;
    this.goingToEat = false;
    this.eatingProgress = 0;
    this.state = 'idle';
    this.targetNode = null;
    this.lca = null;
    this.movementTargetName = '';
  }

  /**
   * Abandon current task and return it to the queue.
   * If carrying an item, drops it at the pawn's current location.
   */
  private abandonTask(game: IGame, pawn?: INode): void {
    if (this.currentTask) {
      // If carrying an item, drop it at pawn's location
      if (this.carrying && pawn?.parent) {
        pawn.parent.addChild(this.carrying);
      }

      game.taskQueue.unclaimTask(this.currentTask);
      this.resetTaskState();
    }
  }

  /**
   * Cancel current task without returning it to the queue.
   * Called when the task has been externally removed (e.g., user cancelled designation).
   * If carrying an item, drops it at the pawn's current location.
   */
  cancelCurrentTask(pawn?: INode): void {
    if (this.currentTask) {
      // If carrying an item, drop it at pawn's location
      if (this.carrying && pawn?.parent) {
        pawn.parent.addChild(this.carrying);
      }

      // Don't unclaim - task is already removed from queue
      this.resetTaskState();
    }
  }

  /**
   * Get a description of what the actor is doing.
   */
  getStatusText(): string {
    // Handle sleeping states
    if (this.state === 'sleeping') {
      return 'Sleeping...';
    }

    if (this.goingToSleep && this.state === 'moving') {
      const phaseText = this.movementPhase === 'ascending' ? '↑' :
                       this.movementPhase === 'descending' ? '↓' : '→';
      return `Going to sleep ${phaseText}`;
    }

    // Handle eating states
    if (this.state === 'eating') {
      const progress = Math.floor((this.eatingProgress / 5) * 100);
      return `Eating ${this.eatTarget?.name || 'food'} (${progress}%)`;
    }

    if (this.goingToEat && this.state === 'moving') {
      const phaseText = this.movementPhase === 'ascending' ? '↑' :
                       this.movementPhase === 'descending' ? '↓' : '→';
      return `Going to eat ${phaseText}`;
    }

    if (!this.currentTask) return 'Idle';

    const task = this.currentTask;

    if (this.state === 'moving') {
      const phaseText = this.movementPhase === 'ascending' ? '↑' :
                       this.movementPhase === 'descending' ? '↓' : '→';
      return `Moving ${phaseText} to ${this.movementTargetName}`;
    }

    const progress = this.getProgressPercent();

    switch (task.type) {
      case 'harvest':
        return `Harvesting ${task.target.name} (${progress}%)`;
      case 'haul':
        if (this.haulPhase === 'going_to_item') {
          return `Going to pick up ${task.target.name}`;
        }
        if (this.haulPhase === 'walking_to_drop_position') {
          return `Walking to drop ${task.target.name}`;
        }
        return `Hauling ${task.target.name}`;
      case 'build':
        return `Building ${task.target.name} (${progress}%)`;
      default:
        return `Working (${progress}%)`;
    }
  }

  /**
   * Get task progress as percentage.
   */
  getProgressPercent(): number {
    if (!this.currentTask) return 0;

    let duration = 10; // Default
    if (this.currentTask.type === 'harvest') {
      const harvestable = this.currentTask.target.getTrait<HarvestableTrait>('harvestable');
      if (harvestable) {
        const skillMultiplier = this.skills['harvesting'] ?? 1.0;
        duration = Math.ceil(harvestable.duration / skillMultiplier);
      }
    } else if (this.currentTask.type === 'haul') {
      duration = 1; // Instant when at destination
    }

    return Math.min(100, Math.floor((this.taskProgress / duration) * 100));
  }

  /**
   * Serialize for save/load.
   * Only persistent state is saved - runtime task state is not serialized.
   * On load, actors start idle and will claim new tasks from the queue.
   */
  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      skills: this.skills,
      // Runtime state (state, taskProgress, currentTask, carrying, etc.) is NOT saved.
      // Actors will start idle on load and reclaim tasks from the regenerated queue.
    };
  }

  /**
   * Prepare actor for save by abandoning any in-progress task.
   * This ensures carried items are dropped back into the world.
   */
  prepareForSave(game: IGame, pawn: INode): void {
    if (this.currentTask || this.carrying) {
      this.abandonTask(game, pawn);
    }
  }
}

TraitRegistry.register('actor', ActorTrait);
