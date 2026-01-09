/**
 * UI Rendering Helpers
 *
 * Common utility functions for rendering UI elements.
 */

import type { INode } from '../../core/types.js';
import { Scale } from '../../core/types.js';
import type { LocationTrait } from '../../traits/LocationTrait.js';
import type { ActorTrait } from '../../traits/ActorTrait.js';
import type { NeedsTrait } from '../../traits/NeedsTrait.js';
import { NEEDS_THRESHOLDS } from '../../traits/NeedsTrait.js';
import type { PawnDetailItem, PawnDetailSection } from '../state/UIState.js';
import { MESSAGE_DURATION_MS } from '../../core/GameConstants.js';

// ============================================================================
// ASCII Bar Helpers
// ============================================================================

/**
 * Create an ASCII progress bar using block characters.
 * @param value Current value (0-100)
 * @param width Total bar width in characters
 * @param showLabel Whether to prefix with a label character
 * @param label Single character label (e.g., 'H' for hunger)
 */
export function createAsciiBar(value: number, width: number = 5, showLabel: boolean = false, label: string = ''): string {
  const clamped = Math.max(0, Math.min(100, value));
  const filled = Math.round((clamped / 100) * width);
  const empty = width - filled;

  const bar = '█'.repeat(filled) + '░'.repeat(empty);

  if (showLabel && label) {
    return `${label}${bar}`;
  }
  return bar;
}

/**
 * Get CSS class for a need value (for coloring).
 */
export function getNeedColorClass(value: number): string {
  if (value < 10) return 'need-critical';
  if (value < 30) return 'need-warning';
  if (value < 50) return 'need-caution';
  return 'need-good';
}

// ============================================================================
// Node Display Helpers
// ============================================================================

/**
 * Get the icon character for a node based on its scale.
 */
export function getNodeIcon(node: INode): string {
  const location = node.getTrait<LocationTrait>('location');
  if (!location) return '-';

  switch (location.scale) {
    case Scale.REGION:
    case Scale.ZONE:
    case Scale.BUILDING:
    case Scale.ROOM:
    case Scale.FURNITURE:
    case Scale.CONTAINER:
      return '+';
    case Scale.ITEM:
    default:
      return '-';
  }
}

/**
 * Get the CSS class type for a node based on its scale.
 */
export function getNodeType(node: INode): string {
  const location = node.getTrait<LocationTrait>('location');
  if (!location) return 'item';

  switch (location.scale) {
    case Scale.REGION: return 'region';
    case Scale.ZONE: return 'zone';
    case Scale.BUILDING: return 'building';
    case Scale.ROOM: return 'room';
    case Scale.FURNITURE: return 'furniture';
    case Scale.CONTAINER: return 'container';
    case Scale.ITEM:
    default:
      return 'item';
  }
}

// ============================================================================
// Pawn Helpers
// ============================================================================

/**
 * Find all pawns (nodes with ActorTrait) in the world tree.
 *
 * @deprecated Prefer using `game.pawns` for O(1) indexed access when game is available.
 * This function performs O(n) tree traversal and is kept for backward compatibility
 * in contexts where the game object isn't accessible.
 */
export function findAllPawns(root: INode | null): INode[] {
  if (!root) return [];

  const pawns: INode[] = [];

  function traverse(node: INode): void {
    if (node.hasTrait('actor')) {
      pawns.push(node);
    }
    for (const child of node.children) {
      traverse(child);
    }
  }

  traverse(root);
  return pawns;
}

/**
 * Get status indicator for a pawn (shown in pawns list).
 * Shows [!] if in trouble, [.] otherwise.
 */
export function getPawnStatusIcons(pawn: INode): string {
  const needs = pawn.getTrait<NeedsTrait>('needs');
  if (needs?.isInTrouble()) {
    return '[!]';
  }
  return '[.]';
}

/**
 * Check if a pawn is in trouble (needs critical attention).
 */
export function isPawnInTrouble(pawn: INode): boolean {
  const needs = pawn.getTrait<NeedsTrait>('needs');
  return needs?.isInTrouble() ?? false;
}

/**
 * Get the location name for a pawn.
 */
export function getPawnLocation(pawn: INode): string {
  return pawn.parent?.name || 'Unknown';
}

/**
 * Get the detail items for a pawn's detail directory.
 */
export function getPawnDetailItems(pawn: INode): PawnDetailItem[] {
  const items: PawnDetailItem[] = [
    { id: 'back', name: '..', suffix: '', isBack: true },
    { id: 'inventory', name: 'Inventory', suffix: '[0 items]' },
    { id: 'needs', name: 'Needs', suffix: '[.]' },
    { id: 'physical', name: 'Physical', suffix: '[healthy]' },
    { id: 'history', name: 'History', suffix: '[0 events]' },
    { id: 'relationships', name: 'Relationships', suffix: '[0]' },
  ];

  // Update inventory count if pawn is carrying something
  const actor = pawn.getTrait<ActorTrait>('actor');
  if (actor?.carrying) {
    items[1].suffix = '[1 item]';
  }

  // Update needs summary - show warning if in trouble
  const needs = pawn.getTrait<NeedsTrait>('needs');
  if (needs) {
    if (needs.isInTrouble()) {
      items[2].suffix = '[!]';
    } else {
      items[2].suffix = '[ok]';
    }
  }

  return items;
}

/**
 * Get expanded needs display for pawn detail view.
 * Returns array of { label, value, bar, colorClass }
 */
export function getPawnNeedsDisplay(pawn: INode): Array<{ label: string; value: number; bar: string; colorClass: string }> {
  const needs = pawn.getTrait<NeedsTrait>('needs');
  if (!needs) return [];

  return [
    {
      label: 'Hunger',
      value: Math.round(needs.hunger),
      bar: createAsciiBar(needs.hunger, 10),
      colorClass: getNeedColorClass(needs.hunger),
    },
    {
      label: 'Rest',
      value: Math.round(needs.rest),
      bar: createAsciiBar(needs.rest, 10),
      colorClass: getNeedColorClass(needs.rest),
    },
    {
      label: 'Mood',
      value: Math.round(needs.mood),
      bar: createAsciiBar(needs.mood, 10),
      colorClass: getNeedColorClass(needs.mood),
    },
  ];
}

// ============================================================================
// DOM Helpers
// ============================================================================

/**
 * Create a row element for the world panel.
 */
export function createRow(
  className: string,
  prefix: string,
  icon: string,
  name: string,
  suffix?: string
): HTMLDivElement {
  const row = document.createElement('div');
  row.className = className;

  const prefixSpan = document.createElement('span');
  prefixSpan.className = 'prefix';
  prefixSpan.textContent = prefix;

  const iconSpan = document.createElement('span');
  iconSpan.className = 'icon';
  iconSpan.textContent = icon;

  const nameSpan = document.createElement('span');
  nameSpan.className = 'name';
  nameSpan.textContent = name;

  row.appendChild(prefixSpan);
  row.appendChild(iconSpan);
  row.appendChild(nameSpan);

  if (suffix !== undefined) {
    const suffixSpan = document.createElement('span');
    suffixSpan.className = 'suffix';
    suffixSpan.textContent = suffix;
    row.appendChild(suffixSpan);
  }

  return row;
}

/**
 * Clear and get content/title elements.
 */
export function getPanelElements(): { content: HTMLElement; title: HTMLElement } | null {
  const content = document.getElementById('world-content');
  const title = document.getElementById('world-title');
  if (!content || !title) return null;
  return { content, title };
}

/**
 * Show a temporary message.
 */
export function showMessage(msg: string, durationMs: number = MESSAGE_DURATION_MS): void {
  const display = document.getElementById('message-display');
  if (display) {
    display.textContent = msg;
    setTimeout(() => {
      display.textContent = '';
    }, durationMs);
  }
}

/**
 * Update the tick display.
 */
export function updateTickDisplay(tick: number): void {
  const tickCount = document.getElementById('tick-count');
  if (tickCount) {
    tickCount.textContent = tick.toString();
  }
}

/**
 * Update speed button states.
 */
export function updateSpeedButtons(paused: boolean, currentSpeed: number): void {
  const buttons = document.querySelectorAll('.time-btn');
  buttons.forEach((btn) => {
    const speed = parseInt(btn.getAttribute('data-speed') || '1', 10);
    btn.classList.toggle('active', paused ? speed === 0 : speed === currentSpeed);
  });
}
