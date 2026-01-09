/**
 * GameConstants - Central configuration for game parameters
 *
 * All magic numbers and tunable values should be defined here.
 * This makes the game easier to balance and configure.
 */

// =============================================================================
// Game Loop
// =============================================================================

/** Base tick interval in milliseconds at 1x speed */
export const BASE_TICK_MS = 500;

/** Minimum speed multiplier */
export const MIN_SPEED = 1;

/** Maximum speed multiplier */
export const MAX_SPEED = 10;

/** Available speed settings for UI cycling (0 = paused) */
export const SPEED_OPTIONS = [0, 1, 2, 4] as const;

/** Labels for speed options */
export const SPEED_LABELS = ['Paused', '1x', '2x', '4x'] as const;

// =============================================================================
// UI
// =============================================================================

/** Duration to show status messages (ms) */
export const MESSAGE_DURATION_MS = 3000;

// =============================================================================
// Systems
// =============================================================================

/** Default interval for HaulTaskGenerator (ticks between runs) */
export const HAUL_GENERATOR_INTERVAL = 10;

/** Priority for harvest tasks */
export const HARVEST_TASK_PRIORITY = 5;

/** Priority for haul tasks */
export const HAUL_TASK_PRIORITY = 3;

// =============================================================================
// Save/Load
// =============================================================================

/** Current save format version */
export const SAVE_VERSION = 1;

/** localStorage key prefix for saves */
export const SAVE_STORAGE_PREFIX = 'nested-world-save-';
