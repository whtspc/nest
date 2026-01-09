/**
 * Pathfinding - Navigation helpers for the world tree
 *
 * Movement is now reactive (decided each tick), not pre-calculated.
 * This module provides helpers for finding LCA and navigating the tree.
 */

import type { INode } from '../core/types.js';

/**
 * Find the Lowest Common Ancestor (LCA) of two nodes.
 * Returns null if nodes are not in the same tree.
 */
export function findLCA(nodeA: INode, nodeB: INode): INode | null {
  if (nodeA === nodeB) {
    return nodeA;
  }

  const ancestorsA = getAncestorChain(nodeA);
  const ancestorsB = getAncestorChain(nodeB);

  const setA = new Set(ancestorsA.map((n) => n.id));

  for (const ancestor of ancestorsB) {
    if (setA.has(ancestor.id)) {
      return ancestor;
    }
  }

  return null; // Not in same tree
}

/**
 * Check if 'ancestor' is an ancestor of 'descendant'.
 * A node is NOT considered its own ancestor.
 */
export function isAncestorOf(ancestor: INode, descendant: INode): boolean {
  let current = descendant.parent;
  while (current) {
    if (current === ancestor) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

/**
 * Find which direct child of 'current' leads toward 'target'.
 * Returns null if target is not a descendant of current.
 *
 * Used during descending phase to know which child to walk toward.
 */
export function getChildOnPathTo(current: INode, target: INode): INode | null {
  // If target is a direct child
  if (target.parent === current) {
    return target;
  }

  // Find which child contains target as a descendant
  for (const child of current.children) {
    if (child === target || isAncestorOf(child, target)) {
      return child;
    }
  }

  return null;
}

/**
 * Get the chain of ancestors from node up to root (inclusive).
 * Returns [node, parent, grandparent, ..., root]
 */
export function getAncestorChain(node: INode): INode[] {
  const chain: INode[] = [];
  let current: INode | null = node;

  while (current) {
    chain.push(current);
    current = current.parent;
  }

  return chain;
}

/**
 * Get the node containing an entity (its parent location).
 * For items/pawns, this is where they physically are.
 */
export function getLocation(entity: INode): INode | null {
  return entity.parent;
}

/**
 * Get the position (index) of a node within its parent's children array.
 * Returns -1 if node has no parent.
 */
export function getPositionInParent(node: INode): number {
  if (!node.parent) {
    return -1;
  }
  return node.parent.children.indexOf(node);
}

/**
 * Calculate depth from a node to an ancestor.
 * Returns the number of parent hops to reach ancestor.
 * Returns -1 if ancestor is not actually an ancestor of node.
 */
export function getDepthTo(node: INode, ancestor: INode): number {
  let depth = 0;
  let current: INode | null = node;

  while (current && current !== ancestor) {
    depth++;
    current = current.parent;
  }

  // If we didn't find the ancestor, return -1
  if (current !== ancestor) {
    return -1;
  }

  return depth;
}

/**
 * Options for findClosestByPredicate.
 */
export interface FindClosestOptions {
  /** Source node to measure distance from */
  source: INode;
  /** Candidate nodes to search through (pre-filtered by caller) */
  candidates: INode[];
  /** Optional predicate to further filter candidates */
  predicate?: (node: INode) => boolean;
}

/**
 * Result from findClosestByPredicate.
 */
export interface FindClosestResult {
  /** The closest matching node */
  node: INode;
  /** Tree distance (depth to LCA + depth from LCA) */
  distance: number;
  /** Lowest common ancestor between source and node */
  lca: INode;
}

/**
 * Find the closest node from a list of candidates.
 * Distance is measured as tree distance through LCA (ascending + descending depth).
 *
 * @param options - Source node, candidates array, and optional predicate
 * @returns The closest node with its distance and LCA, or null if no candidates pass
 */
export function findClosestByPredicate(options: FindClosestOptions): FindClosestResult | null {
  const { source, candidates, predicate } = options;

  let closest: FindClosestResult | null = null;

  for (const candidate of candidates) {
    // Apply optional predicate filter
    if (predicate && !predicate(candidate)) {
      continue;
    }

    // Skip if same node
    if (candidate === source) {
      continue;
    }

    // Calculate distance through LCA
    const lca = findLCA(source, candidate);
    if (!lca) {
      continue; // Not in same tree
    }

    const sourceDepth = getDepthTo(source, lca);
    const targetDepth = getDepthTo(candidate, lca);

    // Safety check - if either depth is -1, skip
    if (sourceDepth < 0 || targetDepth < 0) {
      continue;
    }

    const distance = sourceDepth + targetDepth;

    if (!closest || distance < closest.distance) {
      closest = { node: candidate, distance, lca };
    }
  }

  return closest;
}
