/**
 * EventBus - Central event system for moddability
 *
 * All significant game events are emitted through the EventBus.
 * Mods can hook into these events to extend game behavior.
 *
 * Common events:
 * - 'tick:before', 'tick:after' - Game loop events
 * - 'node:created', 'node:destroyed' - Node lifecycle
 * - 'action:started', 'action:completed' - Action events
 * - 'pawn:need_critical', 'pawn:died' - Pawn events
 */

import type { IEventBus, EventHandler, Unsubscribe } from './types.js';
import { getLogger } from './Logger.js';

export class EventBus implements IEventBus {
  private handlers: Map<string, Set<EventHandler<unknown>>> = new Map();

  /**
   * Subscribe to an event.
   * @param event - Event name
   * @param handler - Function to call when event is emitted
   * @returns Unsubscribe function to remove the handler
   */
  on<T>(event: string, handler: EventHandler<T>): Unsubscribe {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler as EventHandler<unknown>);

    // Return unsubscribe function
    return () => this.off(event, handler);
  }

  /**
   * Unsubscribe from an event.
   * @param event - Event name
   * @param handler - The handler to remove
   */
  off<T>(event: string, handler: EventHandler<T>): void {
    const eventHandlers = this.handlers.get(event);
    if (eventHandlers) {
      eventHandlers.delete(handler as EventHandler<unknown>);
    }
  }

  /**
   * Emit an event to all subscribers.
   * @param event - Event name
   * @param data - Data to pass to handlers
   */
  emit<T>(event: string, data: T): void {
    const eventHandlers = this.handlers.get(event);
    if (eventHandlers) {
      for (const handler of eventHandlers) {
        try {
          handler(data);
        } catch (error) {
          getLogger().error(`EventBus: Error in handler for '${event}':`, error);
        }
      }
    }
  }

  /**
   * Subscribe to an event for a single emission.
   * Handler is automatically removed after first call.
   * @returns Unsubscribe function to cancel before the event fires
   */
  once<T>(event: string, handler: EventHandler<T>): Unsubscribe {
    const wrappedHandler: EventHandler<T> = (data) => {
      this.off(event, wrappedHandler);
      handler(data);
    };
    return this.on(event, wrappedHandler);
  }

  /**
   * Get the count of handlers for an event.
   */
  handlerCount(event: string): number {
    return this.handlers.get(event)?.size ?? 0;
  }

  /**
   * Remove all handlers for a specific event.
   */
  removeAllHandlers(event: string): void {
    this.handlers.delete(event);
  }

  /**
   * Remove all handlers for all events.
   */
  clear(): void {
    this.handlers.clear();
  }

  /**
   * Get all event names that have handlers.
   */
  getEventNames(): string[] {
    return Array.from(this.handlers.keys());
  }
}
