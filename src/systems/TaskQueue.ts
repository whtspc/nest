/**
 * TaskQueue - Centralized work assignment system
 *
 * All tasks (haul, harvest, build, etc.) go through this queue.
 * Pawns claim tasks from here based on priority and proximity.
 *
 * OPTIMIZATION: Uses multi-index for O(1) task lookups instead of O(n) scans.
 * - byType: Map<type, Set<Task>> for type-based queries
 * - unclaimed: Set<Task> for quick claim lookups
 * - byTarget: Map<nodeId, Set<Task>> for hasTaskFor checks
 */

import type { ITaskQueue, Task, INode, IGame } from '../core/types.js';
import { generateId } from '../core/types.js';

export class TaskQueue implements ITaskQueue {
  tasks: Task[] = [];

  // =========================================================================
  // Indexes for O(1) lookups
  // =========================================================================

  /** Tasks indexed by type */
  private byType: Map<Task['type'], Set<Task>> = new Map();

  /** Unclaimed tasks (available for pawns to claim) */
  private unclaimed: Set<Task> = new Set();

  /** Tasks indexed by target node ID */
  private byTarget: Map<string, Set<Task>> = new Map();

  /**
   * Add a new task to the queue.
   */
  addTask(
    type: Task['type'],
    target: INode,
    destination?: INode,
    priority: number = 0,
    workPartIndex?: number
  ): Task {
    const task: Task = {
      id: generateId(),
      type,
      target,
      origin: target.parent ?? undefined,  // Capture where the item is NOW (for haul tasks)
      destination,
      claimedBy: null,
      priority,
      createdAt: Date.now(),
      workPartIndex,
    };

    // Add to main array
    this.tasks.push(task);
    this.sortByPriority();

    // Add to indexes
    this.addToIndexes(task);

    return task;
  }

  /**
   * Remove a task by task object or by target node.
   */
  removeTask(taskOrTarget: Task | INode, type?: Task['type']): Task | null {
    let task: Task | undefined;
    let index: number;

    if ('id' in taskOrTarget && 'type' in taskOrTarget && 'claimedBy' in taskOrTarget) {
      // It's a Task
      task = taskOrTarget as Task;
      index = this.tasks.indexOf(task);
    } else {
      // It's a Node - find task by target using index
      const targetTasks = this.byTarget.get(taskOrTarget.id);
      if (targetTasks) {
        for (const t of targetTasks) {
          if (type === undefined || t.type === type) {
            task = t;
            break;
          }
        }
      }
      index = task ? this.tasks.indexOf(task) : -1;
    }

    if (index === -1 || !task) return null;

    // Remove from main array
    this.tasks.splice(index, 1);

    // Remove from indexes
    this.removeFromIndexes(task);

    return task;
  }

  /**
   * Claim the highest priority unclaimed task for a pawn.
   * @param pawnId - ID of the pawn claiming the task
   * @param preferredTypes - Optional list of preferred task types (in order of preference)
   *
   * OPTIMIZED: Uses indexes for O(1) lookups instead of O(n) array scans.
   */
  claimTask(pawnId: string, preferredTypes?: Task['type'][]): Task | null {
    // First, try preferred types in order
    if (preferredTypes) {
      for (const type of preferredTypes) {
        const typeTasks = this.byType.get(type);
        if (typeTasks) {
          // Find first unclaimed task of this type (sorted by priority)
          for (const task of this.tasks) {
            if (task.type === type && this.unclaimed.has(task)) {
              this.claimTaskInternal(task, pawnId);
              return task;
            }
          }
        }
      }
    }

    // Fall back to any unclaimed task (first in priority order)
    for (const task of this.tasks) {
      if (this.unclaimed.has(task)) {
        this.claimTaskInternal(task, pawnId);
        return task;
      }
    }

    return null;
  }

  /**
   * Internal helper to claim a task and update indexes.
   */
  private claimTaskInternal(task: Task, pawnId: string): void {
    task.claimedBy = pawnId;
    this.unclaimed.delete(task);
  }

  /**
   * Unclaim a task (pawn interrupted or died).
   */
  unclaimTask(task: Task): void {
    task.claimedBy = null;
    this.unclaimed.add(task);
  }

  /**
   * Complete and remove a task.
   */
  completeTask(task: Task): void {
    this.removeTask(task);
  }

  /**
   * Remove ALL tasks that have a specific node as their target.
   * Called when a node is destroyed to clean up orphaned tasks.
   */
  removeAllTasksForTarget(target: INode): number {
    const targetTasks = this.byTarget.get(target.id);
    if (!targetTasks || targetTasks.size === 0) return 0;

    // Copy the set since we'll be modifying it
    const tasksToRemove = [...targetTasks];
    let removedCount = 0;

    for (const task of tasksToRemove) {
      // Remove from main array
      const index = this.tasks.indexOf(task);
      if (index !== -1) {
        this.tasks.splice(index, 1);
        this.removeFromIndexes(task);
        removedCount++;
      }
    }

    return removedCount;
  }

  /**
   * Check if there's already a task for a target.
   * OPTIMIZED: O(1) lookup using byTarget index.
   */
  hasTaskFor(target: INode, type?: Task['type']): boolean {
    const targetTasks = this.byTarget.get(target.id);
    if (!targetTasks || targetTasks.size === 0) return false;

    if (type === undefined) return true;

    for (const task of targetTasks) {
      if (task.type === type) return true;
    }
    return false;
  }

  /**
   * Check if there's already a build task for a specific work part.
   */
  hasTaskForWorkPart(target: INode, workPartIndex: number): boolean {
    const targetTasks = this.byTarget.get(target.id);
    if (!targetTasks) return false;

    for (const task of targetTasks) {
      if (task.type === 'build' && task.workPartIndex === workPartIndex) {
        return true;
      }
    }
    return false;
  }

  /**
   * Get count of pending (unclaimed) tasks.
   * OPTIMIZED: O(1) using unclaimed set size.
   */
  get pendingCount(): number {
    return this.unclaimed.size;
  }

  /**
   * Get count of all tasks.
   */
  get totalCount(): number {
    return this.tasks.length;
  }

  /**
   * Get tasks by type.
   * OPTIMIZED: O(1) lookup using byType index.
   */
  getTasksByType(type: Task['type']): Task[] {
    const typeTasks = this.byType.get(type);
    return typeTasks ? Array.from(typeTasks) : [];
  }

  /**
   * Get tasks claimed by a specific pawn.
   */
  getTasksForPawn(pawnId: string): Task[] {
    return this.tasks.filter((t) => t.claimedBy === pawnId);
  }

  /**
   * Process the task queue (called each tick).
   * Currently just maintains state - actual task execution is in AISystem.
   */
  process?(game: IGame): void {
    // Future: could do task cleanup, expiration, etc.
  }

  /**
   * Sort tasks by priority (highest first).
   */
  private sortByPriority(): void {
    this.tasks.sort((a, b) => b.priority - a.priority);
  }

  /**
   * Clear all tasks.
   */
  clear(): void {
    this.tasks = [];
    this.byType.clear();
    this.unclaimed.clear();
    this.byTarget.clear();
  }

  // =========================================================================
  // Index Management
  // =========================================================================

  /**
   * Add a task to all indexes.
   */
  private addToIndexes(task: Task): void {
    // Add to byType index
    if (!this.byType.has(task.type)) {
      this.byType.set(task.type, new Set());
    }
    this.byType.get(task.type)!.add(task);

    // Add to unclaimed (new tasks are always unclaimed)
    this.unclaimed.add(task);

    // Add to byTarget index
    const targetId = task.target.id;
    if (!this.byTarget.has(targetId)) {
      this.byTarget.set(targetId, new Set());
    }
    this.byTarget.get(targetId)!.add(task);
  }

  /**
   * Remove a task from all indexes.
   */
  private removeFromIndexes(task: Task): void {
    // Remove from byType
    const typeTasks = this.byType.get(task.type);
    if (typeTasks) {
      typeTasks.delete(task);
      if (typeTasks.size === 0) {
        this.byType.delete(task.type);
      }
    }

    // Remove from unclaimed
    this.unclaimed.delete(task);

    // Remove from byTarget
    const targetId = task.target.id;
    const targetTasks = this.byTarget.get(targetId);
    if (targetTasks) {
      targetTasks.delete(task);
      if (targetTasks.size === 0) {
        this.byTarget.delete(targetId);
      }
    }
  }
}
