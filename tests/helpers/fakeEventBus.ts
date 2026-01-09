/**
 * Fake EventBus for testing event subscriptions and emissions.
 * Provides inspection methods for verifying event behavior.
 */
import type { IEventBus, EventHandler, Unsubscribe } from '../../src/core/types.js';
import { vi } from 'vitest';

interface EmittedEvent<T = unknown> {
  event: string;
  data: T;
  timestamp: number;
}

export class FakeEventBus implements IEventBus {
  private handlers = new Map<string, Set<EventHandler<unknown>>>();
  private emittedEvents: EmittedEvent[] = [];

  // Spies for verification
  onSpy = vi.fn();
  offSpy = vi.fn();
  emitSpy = vi.fn();

  on<T>(event: string, handler: EventHandler<T>): Unsubscribe {
    this.onSpy(event, handler);

    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler as EventHandler<unknown>);

    return () => this.off(event, handler);
  }

  off<T>(event: string, handler: EventHandler<T>): void {
    this.offSpy(event, handler);
    this.handlers.get(event)?.delete(handler as EventHandler<unknown>);
  }

  emit<T>(event: string, data: T): void {
    this.emitSpy(event, data);
    this.emittedEvents.push({ event, data, timestamp: Date.now() });

    const handlers = this.handlers.get(event);
    if (handlers) {
      for (const handler of handlers) {
        handler(data);
      }
    }
  }

  once<T>(event: string, handler: EventHandler<T>): Unsubscribe {
    const wrappedHandler: EventHandler<T> = (data) => {
      this.off(event, wrappedHandler);
      handler(data);
    };
    return this.on(event, wrappedHandler);
  }

  // Test inspection methods

  /**
   * Get all emitted events (optionally filtered by event name).
   */
  getEmittedEvents<T = unknown>(eventName?: string): EmittedEvent<T>[] {
    if (eventName) {
      return this.emittedEvents.filter((e) => e.event === eventName) as EmittedEvent<T>[];
    }
    return this.emittedEvents as EmittedEvent<T>[];
  }

  /**
   * Get the last emitted event of a given type.
   */
  getLastEvent<T = unknown>(eventName: string): EmittedEvent<T> | undefined {
    const events = this.getEmittedEvents<T>(eventName);
    return events[events.length - 1];
  }

  /**
   * Check if an event was emitted.
   */
  wasEmitted(eventName: string): boolean {
    return this.emittedEvents.some((e) => e.event === eventName);
  }

  /**
   * Get count of emissions for an event.
   */
  getEmitCount(eventName: string): number {
    return this.emittedEvents.filter((e) => e.event === eventName).length;
  }

  /**
   * Clear all recorded events and handlers.
   */
  clear(): void {
    this.handlers.clear();
    this.emittedEvents = [];
    this.onSpy.mockClear();
    this.offSpy.mockClear();
    this.emitSpy.mockClear();
  }
}
