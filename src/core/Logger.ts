/**
 * Logger - Centralized logging system
 *
 * Replaces scattered console.log/warn/error with a configurable system.
 * Supports log levels for filtering output during development vs production.
 */

import { LogLevel, type ILogger } from './types.js';

/**
 * Default logger implementation using console.
 */
export class Logger implements ILogger {
  level: LogLevel;
  private prefix: string;

  /**
   * Create a new Logger.
   * @param level - Minimum log level to output (default: WARN in production, DEBUG in dev)
   * @param prefix - Optional prefix for all messages (e.g., 'Game', 'TaskQueue')
   */
  constructor(level?: LogLevel, prefix: string = '') {
    this.level = level ?? LogLevel.WARN;
    this.prefix = prefix;
  }

  /**
   * Create a child logger with a specific prefix.
   * Useful for subsystems to identify their log output.
   */
  child(prefix: string): Logger {
    const childPrefix = this.prefix ? `${this.prefix}:${prefix}` : prefix;
    return new Logger(this.level, childPrefix);
  }

  /**
   * Format the message with optional prefix.
   */
  private format(message: string): string {
    return this.prefix ? `[${this.prefix}] ${message}` : message;
  }

  debug(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.DEBUG) {
      console.log(this.format(message), ...args);
    }
  }

  info(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.INFO) {
      console.info(this.format(message), ...args);
    }
  }

  warn(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.WARN) {
      console.warn(this.format(message), ...args);
    }
  }

  error(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.ERROR) {
      console.error(this.format(message), ...args);
    }
  }
}

// =============================================================================
// Default Logger Instance
// =============================================================================

/**
 * Default global logger instance.
 * Use this for quick logging, or create child loggers for subsystems.
 */
let defaultLogger: Logger | null = null;

/**
 * Get the default logger instance.
 * Creates one if it doesn't exist.
 */
export function getLogger(): Logger {
  if (!defaultLogger) {
    defaultLogger = new Logger(LogLevel.WARN);
  }
  return defaultLogger;
}

/**
 * Set the default logger instance.
 * @param logger - The logger to use as default (or null to reset)
 */
export function setLogger(logger: Logger | null): void {
  defaultLogger = logger;
}

/**
 * Set the global log level.
 * Convenience function to adjust logging verbosity.
 */
export function setLogLevel(level: LogLevel): void {
  getLogger().level = level;
}
