/**
 * BaseList - Abstract base class for all list views
 *
 * Provides common functionality for selection, rendering, and input handling.
 * Subclasses only need to provide configuration and item management.
 */

import type { IListView, ListConfig, ListContext } from './types.js';

/**
 * Abstract base class implementing common list functionality.
 * Generic type T is the item type (INode, ActionMenuItem, LogEntry, etc.)
 */
export abstract class BaseList<T = unknown> implements IListView<T> {
  /** Unique identifier - must be provided by subclass */
  abstract readonly id: string;

  /** Configuration - must be provided by subclass */
  abstract readonly config: ListConfig<T>;

  protected _items: T[] = [];
  protected _selectedIndex: number = 0;
  protected _isActive: boolean = false;

  /** Whether drag mode is active (item is grabbed) */
  protected _isDragging: boolean = false;
  /** Original index of grabbed item before moving */
  protected _draggedOriginalIndex: number = -1;

  // ===========================================================================
  // IListView Implementation - Getters
  // ===========================================================================

  get items(): readonly T[] {
    return this._items;
  }

  get selectedIndex(): number {
    return this._selectedIndex;
  }

  get isActive(): boolean {
    return this._isActive;
  }

  /** Check if drag mode is currently active */
  get isDragging(): boolean {
    return this._isDragging;
  }

  // ===========================================================================
  // Item Management
  // ===========================================================================

  /**
   * Set the items in the list.
   * @param items - New items array
   * @param resetSelection - If true, reset selection to 0 (default: false)
   */
  setItems(items: T[], resetSelection: boolean = false): void {
    this._items = [...items];
    if (resetSelection) {
      this._selectedIndex = 0;
    }
    this.clampSelection();
  }

  /**
   * Get the currently selected item.
   * Returns null if back row is selected or list is empty.
   */
  getSelectedItem(): T | null {
    const effectiveIndex = this.config.hasBackRow
      ? this._selectedIndex - 1
      : this._selectedIndex;

    if (effectiveIndex < 0) return null; // Back row selected
    return this._items[effectiveIndex] ?? null;
  }

  // ===========================================================================
  // Selection Management
  // ===========================================================================

  /**
   * Move selection by delta (-1 for up, +1 for down).
   * If dragging, moves the grabbed item instead.
   * Respects list bounds and selectable config.
   */
  moveSelection(delta: number): void {
    if (!this.config.selectable) return;

    if (this._isDragging) {
      this.moveGrabbedItem(delta);
      return;
    }

    const maxIndex = this.getMaxIndex();
    const newIndex = Math.max(0, Math.min(maxIndex, this._selectedIndex + delta));

    if (newIndex !== this._selectedIndex) {
      this._selectedIndex = newIndex;
      this.config.onSelectionChange?.(this.getSelectedItem(), newIndex);
    }
  }

  /**
   * Set selection to specific index.
   */
  setSelection(index: number): void {
    if (!this.config.selectable) return;

    const maxIndex = this.getMaxIndex();
    this._selectedIndex = Math.max(0, Math.min(maxIndex, index));
  }

  /**
   * Activate this list (mark as focused).
   */
  activate(): void {
    this._isActive = true;
  }

  /**
   * Deactivate this list (mark as blurred).
   */
  deactivate(): void {
    this._isActive = false;
  }

  // ===========================================================================
  // Drag/Reorder Mode
  // ===========================================================================

  /**
   * Toggle drag mode for the selected item.
   * Called when 'X' is pressed on a reorderable list.
   */
  toggleDragMode(): void {
    if (!this.config.reorderable) return;

    // Can't drag the back row
    const effectiveIndex = this.config.hasBackRow
      ? this._selectedIndex - 1
      : this._selectedIndex;
    if (effectiveIndex < 0) return;

    if (this._isDragging) {
      this.dropItem();
    } else {
      this._isDragging = true;
      this._draggedOriginalIndex = effectiveIndex;
    }
  }

  /**
   * Cancel drag mode without committing changes.
   */
  cancelDrag(): void {
    this._isDragging = false;
    this._draggedOriginalIndex = -1;
  }

  /**
   * Drop the item at current position and notify via callback.
   */
  protected dropItem(): void {
    if (!this._isDragging) return;

    const originalIndex = this._draggedOriginalIndex;
    const effectiveIndex = this.config.hasBackRow
      ? this._selectedIndex - 1
      : this._selectedIndex;

    if (originalIndex !== effectiveIndex && this.config.onReorder) {
      const movedItem = this._items[effectiveIndex];
      this.config.onReorder(this._items, movedItem, originalIndex, effectiveIndex);
    }

    this._isDragging = false;
    this._draggedOriginalIndex = -1;
  }

  /**
   * Move the grabbed item up or down in the list.
   */
  protected moveGrabbedItem(delta: number): void {
    const effectiveIndex = this.config.hasBackRow
      ? this._selectedIndex - 1
      : this._selectedIndex;
    const newEffectiveIndex = effectiveIndex + delta;

    // Bounds check
    if (newEffectiveIndex < 0 || newEffectiveIndex >= this._items.length) return;

    // Swap items in array
    const temp = this._items[effectiveIndex];
    this._items[effectiveIndex] = this._items[newEffectiveIndex];
    this._items[newEffectiveIndex] = temp;

    // Move selection to follow the grabbed item
    this._selectedIndex += delta;
  }

  // ===========================================================================
  // Rendering
  // ===========================================================================

  /**
   * Render the list to a container element.
   * Clears existing content and renders all rows.
   */
  render(container: HTMLElement): void {
    container.innerHTML = '';

    // Render back row if configured
    if (this.config.hasBackRow && this.config.backRow) {
      const isSelected = this._selectedIndex === 0;
      this.renderBackRow(container, isSelected);
    }

    // Handle empty state
    if (this._items.length === 0 && !this.config.hasBackRow) {
      this.renderEmptyState(container);
      return;
    }

    // Render items
    const startIndex = this.config.hasBackRow ? 1 : 0;
    this._items.forEach((item, itemIndex) => {
      const rowIndex = startIndex + itemIndex;
      const isSelected = this._selectedIndex === rowIndex;
      this.renderRow(container, item, rowIndex, itemIndex, isSelected);
    });
  }

  /**
   * Render the back navigation row.
   */
  protected renderBackRow(container: HTMLElement, isSelected: boolean): void {
    const backConfig = this.config.backRow!;
    const row = document.createElement('div');
    row.className = `world-row nav-up${isSelected ? ' selected' : ''}`;

    // Standard back row structure: prefix, icon, name
    this.appendColumn(row, 'prefix', isSelected ? '>' : ' ');
    this.appendColumn(row, 'icon', backConfig.icon);
    this.appendColumn(row, 'name', backConfig.name);

    container.appendChild(row);
  }

  /**
   * Render a single item row.
   */
  protected renderRow(
    container: HTMLElement,
    item: T,
    rowIndex: number,
    itemIndex: number,
    isSelected: boolean
  ): void {
    const row = document.createElement('div');

    // Check if this item is being grabbed/dragged
    const isGrabbed = this._isDragging && isSelected;

    // Build row class
    const baseClass = 'world-row';
    const typeClass = this.config.getRowClass?.(item, itemIndex) ?? '';
    const selectedClass = isSelected ? ' selected' : '';
    const grabbedClass = isGrabbed ? ' grabbed' : '';
    row.className = `${baseClass}${typeClass ? ' ' + typeClass : ''}${selectedClass}${grabbedClass}`;

    const context: ListContext = {
      selectedIndex: this._selectedIndex,
      isBackRow: false,
      isParentRow: false,
      isGrabbed,
    };

    // Render each column
    for (const colDef of this.config.columns) {
      const text = colDef.getText(item, rowIndex, context);
      const extraClasses = colDef.getClasses?.(item, rowIndex, context) ?? '';
      this.appendColumn(row, colDef.className, text, extraClasses);
    }

    container.appendChild(row);
  }

  /**
   * Append a column span to a row.
   */
  protected appendColumn(
    row: HTMLElement,
    className: string,
    text: string,
    extraClasses: string = ''
  ): void {
    const span = document.createElement('span');
    span.className = extraClasses ? `${className} ${extraClasses}` : className;
    span.textContent = text;
    row.appendChild(span);
  }

  /**
   * Render empty state message.
   */
  protected renderEmptyState(container: HTMLElement): void {
    const msg = this.config.emptyMessage ?? 'Empty';
    const row = document.createElement('div');
    row.className = 'world-row dim';
    row.textContent = `  ${msg}`;
    container.appendChild(row);
  }

  // ===========================================================================
  // Input Handling
  // ===========================================================================

  /**
   * Handle keyboard input.
   * Returns true if input was handled, false otherwise.
   */
  handleInput(key: string, event: KeyboardEvent): boolean {
    switch (key) {
      case 'ArrowUp':
        event.preventDefault();
        this.moveSelection(-1);
        return true;

      case 'ArrowDown':
        event.preventDefault();
        this.moveSelection(1);
        return true;

      case 'x':
      case 'X':
        if (this.config.reorderable) {
          event.preventDefault();
          this.toggleDragMode();
          return true;
        }
        return false;

      case 'Enter':
        if (this._isDragging) {
          event.preventDefault();
          this.dropItem();
          return true;
        }
        event.preventDefault();
        this.handleActivate();
        return true;

      case 'ArrowRight':
        if (this._isDragging) return false;
        event.preventDefault();
        this.handleActivate();
        return true;

      case 'ArrowLeft':
      case 'Escape':
        if (this._isDragging) {
          event.preventDefault();
          this.cancelDrag();
          return true;
        }
        event.preventDefault();
        this.handleBack();
        return true;

      default:
        return false;
    }
  }

  /**
   * Handle activation (right arrow / enter on selected item).
   */
  protected handleActivate(): void {
    // If back row is selected, trigger back row action
    if (this.config.hasBackRow && this._selectedIndex === 0) {
      this.config.backRow?.onActivate();
      return;
    }

    // Otherwise activate the selected item
    const item = this.getSelectedItem();
    if (item && this.config.onActivate) {
      this.config.onActivate(item, this._selectedIndex);
    }
  }

  /**
   * Handle back navigation (left arrow / escape).
   */
  protected handleBack(): void {
    this.config.onBack?.();
  }

  // ===========================================================================
  // Helpers
  // ===========================================================================

  /**
   * Get maximum valid selection index.
   */
  protected getMaxIndex(): number {
    const backOffset = this.config.hasBackRow ? 1 : 0;
    return Math.max(0, backOffset + this._items.length - 1);
  }

  /**
   * Clamp selection to valid range.
   */
  protected clampSelection(): void {
    const maxIndex = this.getMaxIndex();
    if (maxIndex < 0) {
      this._selectedIndex = 0;
    } else if (this._selectedIndex > maxIndex) {
      this._selectedIndex = maxIndex;
    }
  }
}
