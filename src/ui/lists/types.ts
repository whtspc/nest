/**
 * List Architecture Types
 *
 * Defines interfaces for the BaseList system that provides
 * consistent list behavior across all UI panels.
 */

/**
 * Context passed to column renderers during row rendering.
 */
export interface ListContext {
  /** Currently selected index in the list */
  selectedIndex: number;
  /** Whether this row is the back navigation row */
  isBackRow: boolean;
  /** Whether this row represents parent navigation (World list's ".." row) */
  isParentRow: boolean;
  /** Whether the current item is being dragged/grabbed for reordering */
  isGrabbed?: boolean;
}

/**
 * Column definition for list rendering.
 * Each column renders a span element within a row.
 */
export interface ColumnDef<T> {
  /** CSS class for the column span (e.g., 'prefix', 'icon', 'name', 'suffix') */
  className: string;

  /** Extract text content from item for this column */
  getText: (item: T, index: number, context: ListContext) => string;

  /** Optional: Get additional CSS classes for the span */
  getClasses?: (item: T, index: number, context: ListContext) => string;
}

/**
 * Configuration for back row behavior.
 */
export interface BackRowConfig {
  /** Icon to display (typically '<' or similar) */
  icon: string;
  /** Text to display (typically '..') */
  name: string;
  /** Callback when back row is activated */
  onActivate: () => void;
}

/**
 * Configuration for list behavior and rendering.
 * Generic type T is the item type (INode, ActionMenuItem, LogEntry, etc.)
 */
export interface ListConfig<T> {
  /** Column definitions in render order */
  columns: ColumnDef<T>[];

  /** Whether to show a back row at index 0 */
  hasBackRow: boolean;

  /** Back row configuration (required if hasBackRow is true) */
  backRow?: BackRowConfig;

  /** Whether selection/navigation is allowed (false for read-only lists like PawnNeeds) */
  selectable: boolean;

  /** Get CSS class(es) for the row based on item (e.g., 'type-region', 'disabled') */
  getRowClass?: (item: T, index: number) => string;

  /** Callback when item is activated (right arrow or enter) */
  onActivate?: (item: T, index: number) => void;

  /** Callback when back is triggered (left arrow or escape) */
  onBack?: () => void;

  /** Callback when selection changes */
  onSelectionChange?: (item: T | null, index: number) => void;

  /** Message to show when list is empty */
  emptyMessage?: string;

  /** Whether items can be reordered with X key (default: false) */
  reorderable?: boolean;

  /** Callback when items are reordered. Receives the new items array. */
  onReorder?: (items: T[], movedItem: T, fromIndex: number, toIndex: number) => void;
}

/**
 * Generic interface for list view components.
 * Implementations handle their own state, rendering, and input.
 */
export interface IListView<T = unknown> {
  /** Unique identifier for this list (e.g., 'world', 'pawns', 'log') */
  readonly id: string;

  /** Current items in the list */
  readonly items: readonly T[];

  /** Currently selected index (includes back row offset if applicable) */
  readonly selectedIndex: number;

  /** Whether this list is currently active/focused */
  readonly isActive: boolean;

  /** Configuration for this list */
  readonly config: ListConfig<T>;

  /** Update the items and optionally reset selection */
  setItems(items: T[], resetSelection?: boolean): void;

  /** Move selection by delta (-1 for up, +1 for down) */
  moveSelection(delta: number): void;

  /** Set selection to specific index */
  setSelection(index: number): void;

  /** Render the list to a container element */
  render(container: HTMLElement): void;

  /** Handle keyboard input, returns true if handled */
  handleInput(key: string, event: KeyboardEvent): boolean;

  /** Get the currently selected item (null if back row selected or empty) */
  getSelectedItem(): T | null;

  /** Activate/focus this list */
  activate(): void;

  /** Deactivate/blur this list */
  deactivate(): void;
}
