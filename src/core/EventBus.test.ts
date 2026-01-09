import { describe, it, expect, vi } from 'vitest';
import { EventBus } from './EventBus.js';

describe('EventBus', () => {
  describe('on/emit', () => {
    it('should call handler when event is emitted', () => {
      const eventBus = new EventBus();
      const handler = vi.fn();

      eventBus.on('test', handler);
      eventBus.emit('test', { value: 42 });

      expect(handler).toHaveBeenCalledWith({ value: 42 });
    });

    it('should call multiple handlers for same event', () => {
      const eventBus = new EventBus();
      const handler1 = vi.fn();
      const handler2 = vi.fn();

      eventBus.on('test', handler1);
      eventBus.on('test', handler2);
      eventBus.emit('test', 'data');

      expect(handler1).toHaveBeenCalledWith('data');
      expect(handler2).toHaveBeenCalledWith('data');
    });

    it('should not call handlers for different events', () => {
      const eventBus = new EventBus();
      const handler = vi.fn();

      eventBus.on('event1', handler);
      eventBus.emit('event2', 'data');

      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe('off', () => {
    it('should remove handler', () => {
      const eventBus = new EventBus();
      const handler = vi.fn();

      eventBus.on('test', handler);
      eventBus.off('test', handler);
      eventBus.emit('test', 'data');

      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe('unsubscribe function', () => {
    it('should return unsubscribe function from on()', () => {
      const eventBus = new EventBus();
      const handler = vi.fn();

      const unsubscribe = eventBus.on('test', handler);
      unsubscribe();
      eventBus.emit('test', 'data');

      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe('once', () => {
    it('should only call handler once', () => {
      const eventBus = new EventBus();
      const handler = vi.fn();

      eventBus.once('test', handler);
      eventBus.emit('test', 'first');
      eventBus.emit('test', 'second');

      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith('first');
    });
  });

  describe('error handling', () => {
    it('should continue calling handlers if one throws', () => {
      const eventBus = new EventBus();
      const errorHandler = vi.fn(() => {
        throw new Error('oops');
      });
      const normalHandler = vi.fn();

      eventBus.on('test', errorHandler);
      eventBus.on('test', normalHandler);
      eventBus.emit('test', 'data');

      expect(normalHandler).toHaveBeenCalled();
    });
  });

  describe('handlerCount', () => {
    it('should return correct count', () => {
      const eventBus = new EventBus();

      eventBus.on('test', () => {});
      eventBus.on('test', () => {});
      eventBus.on('other', () => {});

      expect(eventBus.handlerCount('test')).toBe(2);
      expect(eventBus.handlerCount('other')).toBe(1);
      expect(eventBus.handlerCount('none')).toBe(0);
    });
  });

  describe('clear', () => {
    it('should remove all handlers', () => {
      const eventBus = new EventBus();
      const handler = vi.fn();

      eventBus.on('test', handler);
      eventBus.clear();
      eventBus.emit('test', 'data');

      expect(handler).not.toHaveBeenCalled();
    });
  });
});
