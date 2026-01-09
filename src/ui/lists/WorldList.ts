/**
 * WorldList - Main world navigation list view
 *
 * Displays the current node's children with optional parent navigation.
 * The most complex list due to:
 * - Parent row included in items (not a separate back row)
 * - Type-specific CSS classes (type-region, type-zone, etc.)
 * - Dynamic suffix building
 */

import { BaseList } from './BaseList.js';
import type { ListConfig, ColumnDef, ListContext } from './types.js';
import type { INode } from '../../core/types.js';
import { getNodeIcon, getNodeType } from '../rendering/helpers.js';

export class WorldList extends BaseList<INode> {
  readonly id = 'world';

  private _currentNode: INode | null = null;
  private _onNavigate: (node: INode) => void;
  private _getSuffix: (node: INode, isParent: boolean) => string;

  constructor(options: {
    onNavigate: (node: INode) => void;
    getSuffix: (node: INode, isParent: boolean) => string;
  }) {
    super();
    this._onNavigate = options.onNavigate;
    this._getSuffix = options.getSuffix;
  }

  get config(): ListConfig<INode> {
    return {
      columns: this.buildColumns(),
      hasBackRow: false, // Parent row is part of items
      selectable: true,
      getRowClass: (node) => {
        const isParent = this.isParentNode(node);
        const typeClass = `type-${getNodeType(node)}`;
        const navClass = isParent ? ' nav-up' : '';
        return `${typeClass}${navClass}`;
      },
      onActivate: (node) => this._onNavigate(node),
      onBack: () => {
        // Navigate to parent if available
        if (this._currentNode?.parent) {
          this._onNavigate(this._currentNode.parent);
        }
      },
      emptyMessage: 'Empty',
    };
  }

  private buildColumns(): ColumnDef<INode>[] {
    return [
      {
        className: 'prefix',
        getText: (_, index, context) => {
          return context.selectedIndex === index ? '>' : ' ';
        },
      },
      {
        className: 'icon',
        getText: (node) => {
          const isParent = this.isParentNode(node);
          return isParent ? '<' : getNodeIcon(node);
        },
      },
      {
        className: 'name',
        getText: (node) => {
          const isParent = this.isParentNode(node);
          return isParent ? '..' : node.name;
        },
      },
      {
        className: 'suffix',
        getText: (node) => {
          const isParent = this.isParentNode(node);
          return this._getSuffix(node, isParent);
        },
      },
    ];
  }

  /**
   * Set the current node and rebuild the items list.
   */
  setCurrentNode(node: INode | null): void {
    this._currentNode = node;
    this.rebuildItems();
  }

  /**
   * Get the current node.
   */
  get currentNode(): INode | null {
    return this._currentNode;
  }

  /**
   * Check if a node is the parent node (for styling and icon).
   */
  private isParentNode(node: INode): boolean {
    return node === this._currentNode?.parent;
  }

  /**
   * Rebuild the items list from the current node.
   */
  private rebuildItems(): void {
    const items: INode[] = [];

    if (this._currentNode?.parent) {
      items.push(this._currentNode.parent);
    }

    for (const child of this._currentNode?.children ?? []) {
      items.push(child);
    }

    this.setItems(items);
  }

  /**
   * Get the view items (for state sync).
   */
  getViewItems(): INode[] {
    return [...this._items];
  }
}
