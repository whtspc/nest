/**
 * UIState - Centralized UI state management
 *
 * Contains all UI state types and the state container.
 * Uses a simple observable pattern for state updates.
 */

import type { INode, ActionMenuItem } from '../../core/types.js';

// Re-export ActionMenuItem for convenience
export type { ActionMenuItem };

// ============================================================================
// Types
// ============================================================================

export type ViewMode = 'world' | 'pawns' | 'pawn-detail' | 'pawn-needs' | 'log' | 'tasks' | 'building-catalog' | 'blueprint-placement';
export type PawnDetailSection = 'inventory' | 'needs' | 'physical' | 'history' | 'relationships';

export interface PawnDetailItem {
  id: PawnDetailSection | 'back';
  name: string;
  suffix: string;
  isBack?: boolean;
}

export interface LogEntry {
  message: string;
  tick: number;
  timestamp: number;  // Date.now() when logged
}

export interface UIState {
  // World navigation
  currentNode: INode | null;
  selectedIndex: number;
  viewItems: INode[];

  // Action menu
  actionMenuOpen: boolean;
  actionMenuTarget: INode | null;
  actionMenuItems: ActionMenuItem[];
  actionMenuIndex: number;

  // View mode
  viewMode: ViewMode;

  // Pawns view
  pawnsList: INode[];
  pawnsSelectedIndex: number;
  selectedPawn: INode | null;
  pawnDetailItems: PawnDetailItem[];
  pawnDetailIndex: number;
  pawnDetailReturnTo: 'world' | 'pawns';

  // Log view
  logEntries: LogEntry[];
  logSelectedIndex: number;

  // Tasks view
  tasksSelectedIndex: number;

  // Building system
  buildingCatalogIndex: number;
  selectedBuilding: any | null;  // BuildingDefinition
  blueprintPlacementNode: INode | null;
  blueprintPlacementIndex: number;

  // Auto-follow
  followingPawn: INode | null;  // Pawn being followed, null if not following
}

// ============================================================================
// Initial State
// ============================================================================

export function createInitialState(): UIState {
  return {
    currentNode: null,
    selectedIndex: 0,
    viewItems: [],
    actionMenuOpen: false,
    actionMenuTarget: null,
    actionMenuItems: [],
    actionMenuIndex: 0,
    viewMode: 'world',
    pawnsList: [],
    pawnsSelectedIndex: 0,
    selectedPawn: null,
    pawnDetailItems: [],
    pawnDetailIndex: 0,
    pawnDetailReturnTo: 'pawns',
    logEntries: [],
    logSelectedIndex: 0,
    tasksSelectedIndex: 0,
    buildingCatalogIndex: 0,
    selectedBuilding: null,
    blueprintPlacementNode: null,
    blueprintPlacementIndex: 0,
    followingPawn: null,
  };
}

// ============================================================================
// State Container (Simple Observable)
// ============================================================================

export type StateChangeListener = (state: UIState) => void;

export class UIStateContainer {
  private state: UIState;
  private listeners: Set<StateChangeListener> = new Set();

  constructor(initialState?: UIState) {
    this.state = initialState ?? createInitialState();
  }

  /**
   * Get current state (read-only reference).
   */
  getState(): Readonly<UIState> {
    return this.state;
  }

  /**
   * Update state with partial changes.
   * Notifies all listeners after update.
   */
  update(changes: Partial<UIState>): void {
    this.state = { ...this.state, ...changes };
    this.notifyListeners();
  }

  /**
   * Subscribe to state changes.
   * Returns unsubscribe function.
   */
  subscribe(listener: StateChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Notify all listeners of state change.
   */
  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  /**
   * Reset state to initial values.
   */
  reset(): void {
    this.state = createInitialState();
    this.notifyListeners();
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalStateContainer: UIStateContainer | null = null;

export function getUIStateContainer(): UIStateContainer {
  if (!globalStateContainer) {
    globalStateContainer = new UIStateContainer();
  }
  return globalStateContainer;
}

export function getUIState(): UIState {
  return getUIStateContainer().getState() as UIState;
}

export function updateUIState(changes: Partial<UIState>): void {
  getUIStateContainer().update(changes);
}
