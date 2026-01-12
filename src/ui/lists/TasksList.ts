/**
 * TasksList - Task queue list view
 *
 * Displays all tasks in priority order with reordering support.
 * Accessible via 'T' key. Tasks can be reordered to change priority.
 */

import { BaseList } from './BaseList.js';
import type { ListConfig, ColumnDef } from './types.js';
import type { Task, IGame } from '../../core/types.js';

export class TasksList extends BaseList<Task> {
  readonly id = 'tasks';

  private _game: IGame;
  private _onBack: () => void;
  private _onReorder: (tasks: Task[]) => void;

  constructor(options: {
    game: IGame;
    onBack: () => void;
    onReorder: (tasks: Task[]) => void;
  }) {
    super();
    this._game = options.game;
    this._onBack = options.onBack;
    this._onReorder = options.onReorder;
  }

  get config(): ListConfig<Task> {
    return {
      columns: this.buildColumns(),
      hasBackRow: false,
      selectable: true,
      reorderable: true,
      getRowClass: (task) => this.getTaskRowClass(task),
      onBack: () => this._onBack(),
      onReorder: (items) => {
        this._onReorder(items);
      },
      emptyMessage: 'No tasks in queue',
    };
  }

  private buildColumns(): ColumnDef<Task>[] {
    return [
      {
        className: 'prefix',
        getText: (_, index, context) => {
          if (context.isGrabbed) return '#';
          return context.selectedIndex === index ? '>' : ' ';
        },
      },
      {
        className: 'task-type',
        getText: (task) => task.type.toUpperCase(),
      },
      {
        className: 'task-target',
        getText: (task) => {
          // For haul tasks, show source -> destination
          if (task.type === 'haul' && task.destination) {
            const sourceName = task.origin?.name || '?';
            return `${task.target.name} (${sourceName} -> ${task.destination.name})`;
          }
          // For build tasks, show which work part
          if (task.type === 'build' && task.workPartIndex !== undefined) {
            return `${task.target.name} (part ${task.workPartIndex + 1})`;
          }
          return task.target.name;
        },
      },
      {
        className: 'task-assignee',
        getText: (task) => {
          if (!task.claimedBy) return '';
          const pawn = this._game.findNodeById(task.claimedBy);
          return pawn ? `[${pawn.name}]` : '[?]';
        },
        getClasses: (task) => (task.claimedBy ? 'claimed' : 'unclaimed'),
      },
    ];
  }

  private getTaskRowClass(task: Task): string {
    return task.claimedBy ? 'task-claimed' : 'task-unclaimed';
  }

  /**
   * Refresh the task list from the game's task queue.
   */
  refresh(): void {
    // Tasks are already sorted by priority in TaskQueue
    this.setItems([...this._game.taskQueue.tasks]);
  }
}
