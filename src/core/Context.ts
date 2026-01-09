/**
 * Context - Aggregates core services for dependency injection.
 *
 * Provides a clean way to inject dependencies without changing every
 * function signature. Components can receive a context or use the default.
 *
 * Usage:
 * - Production: Components use getDefaultContext() automatically
 * - Testing: Create isolated contexts with createContext({ logger: mockLogger })
 */

import type { ICoreContext, ILogger, ITraitRegistry, IAddChildValidator } from './types.js';
import { Logger } from './Logger.js';
import { TraitRegistry, getDefaultTraitRegistry } from './Trait.js';
import { createDefaultValidator } from './validators/index.js';

/**
 * Create a new context with default or custom services.
 * Use this in tests to create isolated contexts with mock dependencies.
 *
 * @param overrides - Optional services to override defaults
 * @returns A new context instance
 *
 * @example
 * // Test with mock logger
 * const testContext = createContext({ logger: mockLogger });
 * const node = new Node(data, 0, testContext);
 */
export function createContext(overrides?: Partial<ICoreContext>): ICoreContext {
  return {
    logger: overrides?.logger ?? new Logger(),
    traitRegistry: overrides?.traitRegistry ?? getDefaultTraitRegistry(),
    validator: overrides?.validator ?? createDefaultValidator(),
    eventBus: overrides?.eventBus,  // Optional - undefined if not provided
  };
}

// Default context singleton (lazy-initialized)
let defaultContext: ICoreContext | null = null;

/**
 * Get the default shared context.
 * Creates one on first call using default implementations.
 *
 * For testing, prefer createContext() to create isolated contexts.
 */
export function getDefaultContext(): ICoreContext {
  if (!defaultContext) {
    defaultContext = createContext();
  }
  return defaultContext;
}

/**
 * Set the default context.
 * Mainly for advanced use cases like custom game initialization.
 *
 * @param context - The context to use as default (or null to reset)
 */
export function setDefaultContext(context: ICoreContext | null): void {
  defaultContext = context;
}

/**
 * Reset the default context to null.
 * Called in test setup to ensure clean state between tests.
 */
export function resetDefaultContext(): void {
  defaultContext = null;
}
