/**
 * UIManager - Coordinates all UI operations
 *
 * Central class that manages rendering, input handling, and state updates.
 * Replaces the scattered UI code from main.ts with a cohesive module.
 */

import type { IGame, INode, ActionMenuItem, Task } from '../core/types.js';
import { isActionableTrait } from '../core/types.js';
import { SPEED_OPTIONS, SPEED_LABELS } from '../core/GameConstants.js';
import type { LocationTrait } from '../traits/LocationTrait.js';
import type { PhysicalTrait } from '../traits/PhysicalTrait.js';
import type { ContainerTrait } from '../traits/ContainerTrait.js';
import type { HarvestableTrait } from '../traits/HarvestableTrait.js';
import type { HaulableTrait } from '../traits/HaulableTrait.js';
import type { ActorTrait } from '../traits/ActorTrait.js';
import type { BlueprintTrait } from '../traits/BlueprintTrait.js';

import {
  type UIState,
  type LogEntry,
  UIStateContainer,
  createInitialState,
} from './state/UIState.js';

import {
  getNodeIcon,
  getNodeType,
  findAllPawns,
  getPawnStatusIcons,
  getPawnLocation,
  getPawnDetailItems,
  getPawnNeedsDisplay,
  isPawnInTrouble,
  getPanelElements,
  showMessage,
  updateTickDisplay,
  updateSpeedButtons,
} from './rendering/helpers.js';

import { LogList } from './lists/LogList.js';
import { ActionMenuList } from './lists/ActionMenuList.js';
import { PawnsList } from './lists/PawnsList.js';
import { PawnDetailList } from './lists/PawnDetailList.js';
import { PawnNeedsList } from './lists/PawnNeedsList.js';
import { WorldList } from './lists/WorldList.js';
import { TasksList } from './lists/TasksList.js';
import { BuildingCatalogList, type BuildingDefinition } from './lists/BuildingCatalogList.js';

export class UIManager {
  private game: IGame;
  private stateContainer: UIStateContainer;
  private unsubscribers: Array<() => void> = [];
  private boundHandleKeyDown: (e: KeyboardEvent) => void;

  // List components
  private logList: LogList;
  private actionMenuList: ActionMenuList;
  private pawnsList: PawnsList;
  private pawnDetailList: PawnDetailList;
  private pawnNeedsList: PawnNeedsList;
  private worldList: WorldList;
  private tasksList: TasksList;
  private buildingCatalogList: BuildingCatalogList;

  constructor(game: IGame) {
    this.game = game;
    this.stateContainer = new UIStateContainer();
    // Bind handler once so we can remove it later
    this.boundHandleKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);

    // Initialize list components
    this.logList = new LogList({
      onBack: () => {
        this.updateState({ viewMode: 'world' });
        this.render();
        this.updateDetailLine();
      },
    });

    this.actionMenuList = new ActionMenuList({
      onClose: () => this.closeActionMenu(),
      onExecute: (action, index) => this.executeActionMenuItem(index),
    });

    this.pawnsList = new PawnsList({
      onSelectPawn: (pawn, index) => this.openPawnDetail(index),
      onBack: () => {
        this.updateState({ viewMode: 'world' });
        this.render();
        this.updateDetailLine();
      },
    });

    this.pawnDetailList = new PawnDetailList({
      onBack: () => this.closePawnDetail(),
      onSelectItem: (item, index) => {
        if (item.id === 'needs') {
          this.updateState({ viewMode: 'pawn-needs' });
          this.render();
        } else {
          showMessage(`${item.name} - not yet implemented`);
        }
      },
    });

    this.pawnNeedsList = new PawnNeedsList({
      onBack: () => {
        this.updateState({ viewMode: 'pawn-detail' });
        this.render();
      },
    });

    this.worldList = new WorldList({
      onNavigate: (node) => this.navigateToNode(node),
      getSuffix: (node, isParent) => this.buildNodeSuffix(node, isParent),
    });

    this.tasksList = new TasksList({
      game: this.game,
      onBack: () => {
        this.updateState({ viewMode: 'world' });
        this.render();
        this.updateDetailLine();
      },
      onReorder: (tasks) => this.handleTasksReorder(tasks),
    });

    this.buildingCatalogList = new BuildingCatalogList({
      game: this.game,
      onBack: () => {
        this.updateState({ viewMode: 'world' });
        this.render();
        this.updateDetailLine();
      },
      onSelect: (building) => this.handleBuildingSelected(building),
    });
  }

  // ===========================================================================
  // State Access
  // ===========================================================================

  get state(): UIState {
    return this.stateContainer.getState() as UIState;
  }

  updateState(changes: Partial<UIState>): void {
    this.stateContainer.update(changes);
  }

  // ===========================================================================
  // Initialization
  // ===========================================================================

  /**
   * Initialize the UI manager.
   * Sets up event listeners and initial state.
   */
  init(): void {
    // Set initial world node
    this.updateState({ currentNode: this.game.world });
    this.worldList.setCurrentNode(this.game.world);

    // Subscribe to game events (store unsubscribe for cleanup)
    const unsubTick = this.game.eventBus.on<{ tick: number }>('tick:after', (data) => {
      updateTickDisplay(data.tick);
      // Auto-follow pawn: update view to pawn's location
      if (this.state.followingPawn) {
        const pawnLocation = this.state.followingPawn.parent;
        if (pawnLocation && pawnLocation !== this.state.currentNode) {
          this.updateState({ currentNode: pawnLocation, selectedIndex: 0 });
        }
      }
      this.render();
      this.updateDetailLine();
    });
    this.unsubscribers.push(unsubTick);

    // Subscribe to log events
    const unsubLog = this.game.eventBus.on<{ message: string; tick: number }>('log:message', (data) => {
      this.addLogEntry(data.message, data.tick);
    });
    this.unsubscribers.push(unsubLog);

    // Setup keyboard input
    this.setupInput();

    // Initial render
    this.render();
    this.updateDetailLine();
    this.renderLogStatusBar();
    updateSpeedButtons(this.game.paused, this.game.speed);
  }

  /**
   * Clean up event listeners.
   */
  destroy(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
  }

  // ===========================================================================
  // Log Management
  // ===========================================================================

  private addLogEntry(message: string, tick: number): void {
    const entry: LogEntry = {
      message,
      tick,
      timestamp: Date.now(),
    };

    // Add to beginning (newest first) and limit to 100 entries
    const logEntries = [entry, ...this.state.logEntries].slice(0, 100);
    this.updateState({ logEntries });

    // Sync to LogList component
    this.logList.setItems(logEntries);

    // Update log status bar immediately
    this.renderLogStatusBar();
  }

  private renderLogStatusBar(): void {
    const logContent = document.getElementById('log-content');
    if (!logContent) return;

    logContent.innerHTML = '';

    // Show last 3 entries (newest first, so first 3 in array)
    const recentLogs = this.state.logEntries.slice(0, 3);

    if (recentLogs.length === 0) {
      const emptyRow = document.createElement('div');
      emptyRow.className = 'log-row dim';
      emptyRow.textContent = '  No events yet... (L to view log)';
      logContent.appendChild(emptyRow);
      return;
    }

    recentLogs.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'log-row';

      const tick = document.createElement('span');
      tick.className = 'log-tick';
      tick.textContent = `[${entry.tick}]`;

      const message = document.createElement('span');
      message.className = 'log-message';
      message.textContent = ` ${entry.message}`;

      row.appendChild(tick);
      row.appendChild(message);
      logContent.appendChild(row);
    });
  }

  // ===========================================================================
  // Rendering
  // ===========================================================================

  /**
   * Main render dispatcher based on current view mode.
   */
  render(): void {
    const elements = getPanelElements();
    if (!elements) return;

    const { content, title } = elements;
    content.innerHTML = '';

    switch (this.state.viewMode) {
      case 'pawns':
        this.renderPawnsPanel(content, title);
        break;
      case 'pawn-detail':
        this.renderPawnDetailPanel(content, title);
        break;
      case 'pawn-needs':
        this.renderPawnNeedsPanel(content, title);
        break;
      case 'log':
        this.renderLogPanel(content, title);
        break;
      case 'tasks':
        this.renderTasksPanel(content, title);
        break;
      case 'building-catalog':
        this.renderBuildingCatalogPanel(content, title);
        break;
      case 'blueprint-placement':
        this.renderBlueprintPlacementPanel(content, title);
        break;
      case 'world':
      default:
        this.renderWorldPanel(content, title);
        break;
    }
  }

  private renderWorldPanel(content: HTMLElement, title: HTMLElement): void {
    // Render action menu if open
    if (this.state.actionMenuOpen && this.state.actionMenuTarget) {
      this.renderActionMenu(content, title);
      return;
    }

    if (!this.state.currentNode) {
      content.innerHTML = '<div class="empty-message">No world loaded</div>';
      return;
    }

    // Show follow indicator in title if following a pawn
    if (this.state.followingPawn) {
      title.textContent = `${this.state.currentNode.name} [Following: ${this.state.followingPawn.name}]`;
    } else {
      title.textContent = this.state.currentNode.name;
    }

    // Sync current node and selection to WorldList
    this.worldList.setCurrentNode(this.state.currentNode);
    this.worldList.setSelection(this.state.selectedIndex);

    // Sync viewItems state from WorldList
    this.updateState({ viewItems: this.worldList.getViewItems() });

    // Delegate rendering to WorldList component
    this.worldList.render(content);
  }

  private buildNodeSuffix(node: INode, isParent: boolean): string {
    if (isParent) return '';

    const indicators: string[] = [];

    // Show warning marker for pawns in trouble (critical needs)
    if (isPawnInTrouble(node)) {
      indicators.push('!');
    }

    // Show blueprint progress percentage
    const blueprint = node.getTrait<BlueprintTrait>('blueprint');
    if (blueprint) {
      indicators.push(`${blueprint.getProgressPercent()}%`);
    }

    // Show child count for containers
    if (node.children.length > 0) {
      indicators.push(`${node.children.length}`);
    }

    // Show harvest indicator [H]
    const harvestable = node.getTrait<HarvestableTrait>('harvestable');
    if (harvestable?.designated) indicators.push('H');
    if (harvestable?.depleted) indicators.push('D');

    // Show forbidden indicator [F]
    const haulable = node.getTrait<HaulableTrait>('haulable');
    if (haulable?.forbidden) indicators.push('F');

    // Show actor activity status
    const actor = node.getTrait<ActorTrait>('actor');
    if (actor) {
      indicators.push(actor.getStatusText());
    }

    return indicators.length > 0 ? `[${indicators.join(' ')}]` : '';
  }

  private renderActionMenu(content: HTMLElement, title: HTMLElement): void {
    title.textContent = `Actions: ${this.state.actionMenuTarget?.name}`;

    // Sync selection state to ActionMenuList
    this.actionMenuList.setSelection(this.state.actionMenuIndex);

    // Delegate rendering to ActionMenuList component
    this.actionMenuList.render(content);
  }

  private renderPawnsPanel(content: HTMLElement, title: HTMLElement): void {
    title.textContent = 'PAWNS (P to return to world)';

    // Refresh pawns list
    const pawnsData = findAllPawns(this.game.world);
    this.updateState({ pawnsList: pawnsData });

    // Sync items and selection to PawnsList component
    this.pawnsList.setItems(pawnsData);
    this.pawnsList.setSelection(this.state.pawnsSelectedIndex);

    // Delegate rendering to PawnsList component
    this.pawnsList.render(content);
  }

  private renderPawnDetailPanel(content: HTMLElement, title: HTMLElement): void {
    if (!this.state.selectedPawn) {
      this.updateState({ viewMode: 'pawns' });
      this.render();
      return;
    }

    const pawn = this.state.selectedPawn;
    const actor = pawn.getTrait<ActorTrait>('actor');

    title.textContent = pawn.name;

    const pawnDetailItems = getPawnDetailItems(pawn);
    this.updateState({ pawnDetailItems });

    // Sync items and selection to PawnDetailList component
    this.pawnDetailList.setItems(pawnDetailItems);
    this.pawnDetailList.setSelection(this.state.pawnDetailIndex);

    // Delegate rendering to PawnDetailList component
    this.pawnDetailList.render(content);

    // Add separator and status info (not part of the list)
    const separator = document.createElement('div');
    separator.className = 'pawn-detail-separator';
    separator.textContent = '─────────────';
    content.appendChild(separator);

    const locationInfo = document.createElement('div');
    locationInfo.className = 'pawn-detail-info';
    locationInfo.textContent = `Location: ${getPawnLocation(pawn)}`;
    content.appendChild(locationInfo);

    const taskInfo = document.createElement('div');
    taskInfo.className = 'pawn-detail-info';
    taskInfo.textContent = `Task: ${actor?.getStatusText() || 'Idle'}`;
    content.appendChild(taskInfo);
  }

  private renderPawnNeedsPanel(content: HTMLElement, title: HTMLElement): void {
    if (!this.state.selectedPawn) {
      this.updateState({ viewMode: 'pawn-detail' });
      this.render();
      return;
    }

    const pawn = this.state.selectedPawn;
    title.textContent = `${pawn.name} > Needs`;

    // Get needs display data and sync to PawnNeedsList component
    const needsData = getPawnNeedsDisplay(pawn);
    this.pawnNeedsList.setItems(needsData);

    // Delegate rendering to PawnNeedsList component
    this.pawnNeedsList.render(content);
  }

  private renderLogPanel(content: HTMLElement, title: HTMLElement): void {
    title.textContent = 'EVENT LOG (L to return to world)';

    // Sync selection state to LogList
    this.logList.setSelection(this.state.logSelectedIndex);

    // Delegate rendering to LogList component
    this.logList.render(content);
  }

  private renderTasksPanel(content: HTMLElement, title: HTMLElement): void {
    const dragHint = this.tasksList.isDragging ? ' (X to drop)' : ' (X to grab/reorder)';
    title.textContent = `TASKS (T to return to world)${dragHint}`;

    // Only refresh from queue when not dragging (preserve reordered state during drag)
    if (!this.tasksList.isDragging) {
      this.tasksList.refresh();
    }
    this.tasksList.setSelection(this.state.tasksSelectedIndex);

    // Delegate rendering to TasksList component
    this.tasksList.render(content);
  }

  updateDetailLine(): void {
    const detail = document.getElementById('detail-content');
    if (!detail) return;

    // Show following indicator prominently in detail line
    if (this.state.followingPawn) {
      detail.textContent = `>>> Following: ${this.state.followingPawn.name} (press any key to stop) <<<`;
      return;
    }

    const selected = this.state.viewItems[this.state.selectedIndex];
    if (!selected) {
      detail.textContent = 'Select an item to see details';
      return;
    }

    const isParent = selected === this.state.currentNode?.parent;
    if (isParent) {
      detail.textContent = `Go up to: ${selected.name}`;
      return;
    }

    let text = selected.description || selected.name;

    // Add capacity info
    const container = selected.getTrait<ContainerTrait>('container');
    if (container) {
      const used = selected.children.reduce((sum, c) => {
        const phys = c.getTrait<PhysicalTrait>('physical');
        return sum + (phys?.size ?? 1);
      }, 0);
      text += ` [${used}/${container.capacity}]`;
    }

    // Add primary action hint
    const location = selected.getTrait<LocationTrait>('location');
    if (location?.primaryAction) {
      text += ` (X: ${location.primaryAction})`;
    }

    detail.textContent = text;
  }

  // ===========================================================================
  // Input Handling
  // ===========================================================================

  private setupInput(): void {
    document.addEventListener('keydown', this.boundHandleKeyDown);
    // Store cleanup function
    this.unsubscribers.push(() => {
      document.removeEventListener('keydown', this.boundHandleKeyDown);
    });
  }

  private handleKeyDown(e: KeyboardEvent): void {
    // Cancel follow mode on any keypress
    if (this.state.followingPawn) {
      this.updateState({ followingPawn: null });
      // Don't return - still process the key normally
    }

    // Global save/load keys (F5/F9)
    if (e.key === 'F5') {
      e.preventDefault();
      this.quickSave();
      return;
    }
    if (e.key === 'F9') {
      e.preventDefault();
      this.quickLoad();
      return;
    }

    // P key toggles to pawns view from anywhere
    if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      this.togglePawnsView();
      return;
    }

    // L key toggles to log view from anywhere
    if (e.key === 'l' || e.key === 'L') {
      e.preventDefault();
      this.toggleLogView();
      return;
    }

    // T key toggles to tasks view from anywhere
    if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      this.toggleTasksView();
      return;
    }

    // Action menu mode
    if (this.state.actionMenuOpen) {
      this.handleActionMenuInput(e);
      return;
    }

    // Handle based on current view mode
    switch (this.state.viewMode) {
      case 'pawns':
        this.handlePawnsInput(e);
        break;
      case 'pawn-detail':
        this.handlePawnDetailInput(e);
        break;
      case 'pawn-needs':
        this.handlePawnNeedsInput(e);
        break;
      case 'log':
        this.handleLogInput(e);
        break;
      case 'tasks':
        this.handleTasksInput(e);
        break;
      case 'building-catalog':
        this.handleBuildingCatalogInput(e);
        break;
      case 'blueprint-placement':
        this.handleBlueprintPlacementInput(e);
        break;
      case 'world':
      default:
        this.handleWorldInput(e);
        break;
    }
  }

  private handleWorldInput(e: KeyboardEvent): void {
    // Handle special keys not handled by WorldList
    switch (e.key) {
      case 'x':
      case 'X':
        e.preventDefault();
        this.executePrimaryAction();
        return;
      case 'z':
      case 'Z':
        e.preventDefault();
        this.openActionMenu();
        return;
      case 'b':
      case 'B':
        e.preventDefault();
        this.openBuildingCatalog();
        return;
      case ' ':
        e.preventDefault();
        this.cycleSpeed();
        return;
    }

    // Delegate navigation keys to WorldList component
    if (this.worldList.handleInput(e.key, e)) {
      // Sync selection state back from WorldList
      this.updateState({ selectedIndex: this.worldList.selectedIndex });
      this.render();
      this.updateDetailLine();
    }
  }

  private handlePawnsInput(e: KeyboardEvent): void {
    // Handle space key for speed cycling (not handled by PawnsList)
    if (e.key === ' ') {
      e.preventDefault();
      this.cycleSpeed();
      return;
    }

    // Delegate to PawnsList component
    if (this.pawnsList.handleInput(e.key, e)) {
      // Sync selection state back from PawnsList
      this.updateState({ pawnsSelectedIndex: this.pawnsList.selectedIndex });
      this.render();
    }
  }

  private handlePawnDetailInput(e: KeyboardEvent): void {
    // Handle space key for speed cycling (not handled by PawnDetailList)
    if (e.key === ' ') {
      e.preventDefault();
      this.cycleSpeed();
      return;
    }

    // Delegate to PawnDetailList component
    if (this.pawnDetailList.handleInput(e.key, e)) {
      // Sync selection state back from PawnDetailList
      this.updateState({ pawnDetailIndex: this.pawnDetailList.selectedIndex });
      this.render();
    }
  }

  private handlePawnNeedsInput(e: KeyboardEvent): void {
    // Handle space key for speed cycling (not handled by PawnNeedsList)
    if (e.key === ' ') {
      e.preventDefault();
      this.cycleSpeed();
      return;
    }

    // Delegate to PawnNeedsList component (read-only, all keys go back)
    if (this.pawnNeedsList.handleInput(e.key, e)) {
      this.render();
    }
  }

  private handleLogInput(e: KeyboardEvent): void {
    // Handle space key for speed cycling (not handled by LogList)
    if (e.key === ' ') {
      e.preventDefault();
      this.cycleSpeed();
      return;
    }

    // Delegate to LogList component
    if (this.logList.handleInput(e.key, e)) {
      // Sync selection state back from LogList
      this.updateState({ logSelectedIndex: this.logList.selectedIndex });
      this.render();
    }
  }

  private handleTasksInput(e: KeyboardEvent): void {
    // Handle space key for speed cycling (not handled by TasksList)
    if (e.key === ' ') {
      e.preventDefault();
      this.cycleSpeed();
      return;
    }

    // Delegate to TasksList component
    if (this.tasksList.handleInput(e.key, e)) {
      // Sync selection state back from TasksList
      this.updateState({ tasksSelectedIndex: this.tasksList.selectedIndex });
      this.render();
    }
  }

  private handleActionMenuInput(e: KeyboardEvent): void {
    // Delegate to ActionMenuList component
    if (this.actionMenuList.handleInput(e.key, e)) {
      // Sync selection state back from ActionMenuList
      this.updateState({ actionMenuIndex: this.actionMenuList.selectedIndex });
      this.render();
    }
  }

  // ===========================================================================
  // Navigation
  // ===========================================================================

  private moveSelection(delta: number): void {
    const maxIndex = this.state.viewItems.length - 1;
    if (maxIndex < 0) return;

    const newIndex = Math.max(0, Math.min(maxIndex, this.state.selectedIndex + delta));
    this.updateState({ selectedIndex: newIndex });
    this.render();
    this.updateDetailLine();
  }

  private enterNode(index: number): void {
    const node = this.state.viewItems[index];
    if (!node) return;
    this.navigateToNode(node);
  }

  /**
   * Navigate to a specific node (used by WorldList).
   */
  private navigateToNode(node: INode): void {
    const isParent = node === this.state.currentNode?.parent;

    if (isParent) {
      // Going up: position selection on the previous node
      const oldNode = this.state.currentNode;
      const newIndex = oldNode ? node.children.indexOf(oldNode) + 1 : 0;
      this.updateState({
        currentNode: node,
        selectedIndex: Math.max(0, newIndex),
      });
      this.worldList.setCurrentNode(node);
      this.worldList.setSelection(Math.max(0, newIndex));
    } else if (node.hasTrait('actor')) {
      // Actor: open pawn detail
      this.updateState({
        selectedPawn: node,
        pawnDetailItems: getPawnDetailItems(node),
        pawnDetailIndex: 0,
        pawnDetailReturnTo: 'world',
        viewMode: 'pawn-detail',
      });
      this.render();
      return;
    } else if (node.children.length > 0 || node.hasTrait('container')) {
      // Enter child node
      this.updateState({
        currentNode: node,
        selectedIndex: 0,
      });
      this.worldList.setCurrentNode(node);
      this.worldList.setSelection(0);
    }

    // Sync viewItems from worldList
    this.updateState({ viewItems: this.worldList.getViewItems() });

    this.render();
    this.updateDetailLine();
  }

  private togglePawnsView(): void {
    if (this.state.viewMode === 'world') {
      this.updateState({
        viewMode: 'pawns',
        pawnsSelectedIndex: 0,
        pawnsList: findAllPawns(this.game.world),
      });
    } else {
      this.updateState({
        viewMode: 'world',
        selectedPawn: null,
      });
    }
    this.render();
    this.updateDetailLine();
  }

  private toggleLogView(): void {
    if (this.state.viewMode === 'world') {
      // Sync items to LogList and reset selection
      this.logList.setItems(this.state.logEntries, true);
      this.updateState({
        viewMode: 'log',
        logSelectedIndex: 0,
      });
    } else {
      this.updateState({
        viewMode: 'world',
      });
    }
    this.render();
    this.updateDetailLine();
  }

  private toggleTasksView(): void {
    if (this.state.viewMode === 'world') {
      this.updateState({
        viewMode: 'tasks',
        tasksSelectedIndex: 0,
      });
    } else {
      this.updateState({
        viewMode: 'world',
      });
    }
    this.render();
    this.updateDetailLine();
  }

  private openPawnDetail(index: number): void {
    const pawn = this.state.pawnsList[index];
    if (!pawn) return;

    this.updateState({
      selectedPawn: pawn,
      pawnDetailItems: getPawnDetailItems(pawn),
      pawnDetailIndex: 0,
      pawnDetailReturnTo: 'pawns',
      viewMode: 'pawn-detail',
    });

    this.render();
  }

  private closePawnDetail(): void {
    this.updateState({
      selectedPawn: null,
      pawnDetailItems: [],
      pawnDetailIndex: 0,
      viewMode: this.state.pawnDetailReturnTo,
    });

    this.render();
    if (this.state.pawnDetailReturnTo === 'world') {
      this.updateDetailLine();
    }
  }

  // ===========================================================================
  // Actions
  // ===========================================================================

  private openActionMenu(): void {
    const selected = this.state.viewItems[this.state.selectedIndex];
    if (!selected || selected === this.state.currentNode?.parent) {
      return;
    }

    // Collect actions from all actionable traits
    const actions: ActionMenuItem[] = [];
    for (const trait of selected.traits.values()) {
      if (isActionableTrait(trait)) {
        actions.push(...trait.getActions());
      }
    }

    // Add pawn-specific actions
    if (selected.hasTrait('actor')) {
      actions.push({ id: 'follow', name: 'Follow', enabled: true });
    }

    if (actions.length === 0) {
      showMessage('No actions available');
      return;
    }

    // Sync items to ActionMenuList
    this.actionMenuList.setItems(actions, true);

    this.updateState({
      actionMenuOpen: true,
      actionMenuTarget: selected,
      actionMenuItems: actions,
      actionMenuIndex: 0,
    });

    this.render();
  }

  private closeActionMenu(): void {
    this.updateState({
      actionMenuOpen: false,
      actionMenuTarget: null,
      actionMenuItems: [],
      actionMenuIndex: 0,
    });

    this.render();
  }

  private executeActionMenuItem(index: number): void {
    const action = this.state.actionMenuItems[index];
    if (!action || !action.enabled || !this.state.actionMenuTarget) {
      return;
    }

    const target = this.state.actionMenuTarget;

    switch (action.id) {
      case 'harvest': {
        const harvestable = target.getTrait<HarvestableTrait>('harvestable');
        if (harvestable) {
          if (harvestable.designated) {
            harvestable.designated = false;
            const removedTask = this.game.taskQueue.removeTask(target, 'harvest');
            // Notify pawn if task was claimed
            if (removedTask?.claimedBy) {
              const pawn = this.game.findNodeById(removedTask.claimedBy);
              if (pawn) {
                const actor = pawn.getTrait<ActorTrait>('actor');
                actor?.cancelCurrentTask(pawn);
              }
            }
            showMessage(`Cancelled harvest: ${target.name}`);
          } else {
            harvestable.designated = true;
            this.game.taskQueue.addTask('harvest', target, undefined, 5);
            showMessage(`Designated for harvest: ${target.name}`);
          }
        }
        break;
      }
      case 'toggle_forbidden': {
        const haulable = target.getTrait<HaulableTrait>('haulable');
        if (haulable) {
          const nowForbidden = haulable.toggleForbidden();
          if (nowForbidden) {
            this.game.taskQueue.removeTask(target, 'haul');
          }
          showMessage(`${target.name}: ${nowForbidden ? 'Forbidden' : 'Allowed'}`);
        }
        break;
      }
      case 'follow': {
        this.updateState({ followingPawn: target });
        // Navigate to pawn's current location
        if (target.parent) {
          this.updateState({ currentNode: target.parent, selectedIndex: 0 });
        }
        showMessage(`Following ${target.name}`);
        break;
      }
      default:
        showMessage(`Unknown action: ${action.id}`);
    }

    this.closeActionMenu();
  }

  private executePrimaryAction(): void {
    const selected = this.state.viewItems[this.state.selectedIndex];
    if (!selected || selected === this.state.currentNode?.parent) {
      return;
    }

    const harvestable = selected.getTrait<HarvestableTrait>('harvestable');
    if (harvestable && !harvestable.depleted) {
      if (harvestable.designated) {
        harvestable.designated = false;
        const removedTask = this.game.taskQueue.removeTask(selected, 'harvest');
        // Notify pawn if task was claimed
        if (removedTask?.claimedBy) {
          const pawn = this.game.findNodeById(removedTask.claimedBy);
          if (pawn) {
            const actor = pawn.getTrait<ActorTrait>('actor');
            actor?.cancelCurrentTask(pawn);
          }
        }
        showMessage(`Cancelled harvest: ${selected.name}`);
      } else {
        harvestable.designated = true;
        this.game.taskQueue.addTask('harvest', selected, undefined, 5);
        showMessage(`Designated for harvest: ${selected.name}`);
      }
      this.render();
      return;
    }

    const haulable = selected.getTrait<HaulableTrait>('haulable');
    if (haulable) {
      const nowForbidden = haulable.toggleForbidden();
      if (nowForbidden) {
        this.game.taskQueue.removeTask(selected, 'haul');
      }
      showMessage(`${selected.name}: ${nowForbidden ? 'Forbidden' : 'Allowed'}`);
      this.render();
      return;
    }

    const location = selected.getTrait<LocationTrait>('location');
    if (location?.primaryAction) {
      showMessage(`Action "${location.primaryAction}" - not yet implemented`);
      return;
    }

    showMessage('No action available');
  }

  private cycleSpeed(): void {
    const currentSpeed = this.game.paused ? 0 : this.game.speed;
    const currentIndex = SPEED_OPTIONS.indexOf(currentSpeed as typeof SPEED_OPTIONS[number]);
    const nextIndex = (currentIndex + 1) % SPEED_OPTIONS.length;
    const nextSpeed = SPEED_OPTIONS[nextIndex];

    this.game.setSpeed(nextSpeed);
    updateSpeedButtons(this.game.paused, this.game.speed);

    showMessage(SPEED_LABELS[nextIndex]);
  }

  private handleTasksReorder(tasks: Task[]): void {
    // Recalculate priorities based on new order
    // First item (top) gets highest priority, decreasing from there
    const basePriority = 100;
    tasks.forEach((task, index) => {
      task.priority = basePriority - index;
    });

    // Update the task queue's tasks array
    this.game.taskQueue.tasks = tasks;

    showMessage('Task order updated');
  }

  // ===========================================================================
  // Save/Load
  // ===========================================================================

  private quickSave(): void {
    showMessage('Saving...');

    const result = this.game.saveManager.saveToStorage(this.game, 'quicksave');

    if (result.success) {
      showMessage('Game saved (F9 to load)');
    } else {
      showMessage(`Save failed: ${result.error}`);
    }
  }

  private quickLoad(): void {
    const result = this.game.saveManager.loadFromStorage(this.game, 'quicksave');

    if (result.success) {
      // Reset UI state after load
      this.updateState({
        currentNode: this.game.world,
        selectedIndex: 0,
        viewMode: 'world',
        actionMenuOpen: false,
        selectedPawn: null,
      });

      this.render();
      this.updateDetailLine();
      updateSpeedButtons(this.game.paused, this.game.speed);

      showMessage('Game loaded');
    } else {
      showMessage(`Load failed: ${result.error}`);
    }
  }

  // ===========================================================================
  // Building System
  // ===========================================================================

  private openBuildingCatalog(): void {
    const currentNode = this.state.currentNode;
    if (!currentNode) return;

    // Check if current node has buildable trait
    if (!currentNode.hasTrait('buildable')) {
      showMessage('Cannot build here - location is not buildable');
      return;
    }

    // Switch to building catalog view
    this.updateState({ viewMode: 'building-catalog' });
    this.buildingCatalogList.refresh();
    this.render();
    this.updateDetailLine();
  }

  private handleBuildingSelected(building: BuildingDefinition): void {
    // Store selected building and switch to placement mode
    this.updateState({
      selectedBuilding: building,
      viewMode: 'blueprint-placement',
      blueprintPlacementNode: this.state.currentNode,
      blueprintPlacementIndex: 0,
    });
    this.render();
    this.updateDetailLine();
  }

  private renderBuildingCatalogPanel(content: HTMLElement, title: HTMLElement): void {
    title.textContent = `BUILDING CATALOG (B to close)`;
    this.buildingCatalogList.render(content);
  }

  private renderBlueprintPlacementPanel(content: HTMLElement, title: HTMLElement): void {
    const building = this.state.selectedBuilding;
    if (!building) {
      content.innerHTML = '<div class="empty-message">No building selected</div>';
      return;
    }

    title.textContent = `PLACE: ${building.name} (X to confirm, Escape to cancel)`;

    // Show parent node (back option)
    const parent = this.state.blueprintPlacementNode?.parent;
    if (parent) {
      const backRow = document.createElement('div');
      backRow.className = 'world-row';
      backRow.innerHTML = `<span class="prefix"> </span><span class="icon">↑</span><span class="name">< .. (parent - go up)</span>`;
      content.appendChild(backRow);
    }

    // Build list of children with blueprint inserted at selected position
    const placementNode = this.state.blueprintPlacementNode;
    const children = placementNode?.children ?? [];
    const placementIndex = this.state.blueprintPlacementIndex;

    // Render children with blueprint row inserted at the correct position
    let childIndex = 0;
    for (let i = 0; i <= children.length; i++) {
      // Insert blueprint row at the placement position
      if (i === placementIndex) {
        const blueprintRow = document.createElement('div');
        blueprintRow.className = 'world-row blueprint selected';
        blueprintRow.innerHTML = `<span class="prefix">►</span><span class="icon">▪</span><span class="name">[BLUEPRINT: ${building.name}]</span>`;
        content.appendChild(blueprintRow);
      }

      // Render child if we haven't reached the end
      if (childIndex < children.length) {
        const child = children[childIndex];
        const row = document.createElement('div');
        row.className = 'world-row';

        const icon = getNodeIcon(child);
        row.innerHTML = `<span class="prefix"> </span><span class="icon">${icon}</span><span class="name">${child.name}</span>`;
        content.appendChild(row);
        childIndex++;
      }
    }
  }

  private handleBuildingCatalogInput(e: KeyboardEvent): void {
    // Handle escape/left to go back
    if (e.key === 'Escape' || e.key === 'ArrowLeft') {
      e.preventDefault();
      this.updateState({ viewMode: 'world' });
      this.render();
      this.updateDetailLine();
      return;
    }

    // Handle 'b' or 'B' to close catalog
    if (e.key === 'b' || e.key === 'B') {
      e.preventDefault();
      this.updateState({ viewMode: 'world' });
      this.render();
      this.updateDetailLine();
      return;
    }

    // Handle 'X' to select building (same as Enter/ArrowRight)
    if (e.key === 'x' || e.key === 'X') {
      e.preventDefault();
      const building = this.buildingCatalogList.getSelectedItem();
      if (building) {
        this.handleBuildingSelected(building);
      }
      return;
    }

    // Delegate to BuildingCatalogList
    if (this.buildingCatalogList.handleInput(e.key, e)) {
      this.render();
    }
  }

  private handleBlueprintPlacementInput(e: KeyboardEvent): void {
    const placementNode = this.state.blueprintPlacementNode;
    if (!placementNode) return;

    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        this.updateState({
          viewMode: 'world',
          selectedBuilding: null,
          blueprintPlacementNode: null,
        });
        this.render();
        this.updateDetailLine();
        return;

      case 'ArrowUp':
        e.preventDefault();
        this.moveBlueprintPlacement(-1);
        return;

      case 'ArrowDown':
        e.preventDefault();
        this.moveBlueprintPlacement(1);
        return;

      case 'x':
      case 'X':
        e.preventDefault();
        this.confirmBlueprintPlacement();
        return;
    }
  }

  private moveBlueprintPlacement(delta: number): void {
    const placementNode = this.state.blueprintPlacementNode;
    if (!placementNode) return;

    const maxIndex = placementNode.children.length;
    let newIndex = this.state.blueprintPlacementIndex + delta;
    newIndex = Math.max(0, Math.min(maxIndex, newIndex));

    this.updateState({ blueprintPlacementIndex: newIndex });
    this.render();
  }

  private confirmBlueprintPlacement(): void {
    const building = this.state.selectedBuilding;
    const placementNode = this.state.blueprintPlacementNode;

    if (!building || !placementNode) return;

    // Create blueprint node
    const locationTrait = building.finalTraits.location as { scale: number } | undefined;
    const blueprintNode = this.game.createNodeFromData({
      name: `[Blueprint: ${building.name}]`,
      description: `A blueprint for a ${building.name}`,
      traits: {
        location: { scale: locationTrait?.scale ?? 3 },
        physical: { size: 1, weight: 0 },
        blueprint: {
          buildingId: building.id,
          requiredResources: building.buildingData.requiredResources,
          workParts: building.buildingData.workParts,
        },
      },
    });

    // Add blueprint at the selected position
    const children = [...placementNode.children];
    children.splice(this.state.blueprintPlacementIndex, 0, blueprintNode);

    // Remove all children and re-add in new order
    for (const child of placementNode.children.slice()) {
      placementNode.removeChild(child);
    }
    for (const child of children) {
      placementNode.addChild(child);
    }

    showMessage(`Placed blueprint for ${building.name}`);
    this.game.log(`Blueprint placed: ${building.name}`);

    // Return to world view
    this.updateState({
      viewMode: 'world',
      selectedBuilding: null,
      blueprintPlacementNode: null,
    });
    this.render();
    this.updateDetailLine();
  }
}
