/**
 * Global test setup
 * - Resets singletons before each test
 * - Mocks browser APIs (localStorage)
 */
import { beforeEach, afterEach, vi } from 'vitest';
import { TraitRegistry } from '../src/core/Trait.js';
import { resetDefaultContext } from '../src/core/Context.js';
import { setLogger } from '../src/core/Logger.js';

// Reset all singletons before each test
beforeEach(() => {
  // Clear trait registry
  TraitRegistry.clear();

  // Reset context singleton
  resetDefaultContext();

  // Reset logger singleton
  setLogger(null);
});

// Clear all mocks after each test
afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

// Mock localStorage
const localStorageMock = {
  store: {} as Record<string, string>,
  getItem: vi.fn((key: string) => localStorageMock.store[key] ?? null),
  setItem: vi.fn((key: string, value: string) => {
    localStorageMock.store[key] = value;
  }),
  removeItem: vi.fn((key: string) => {
    delete localStorageMock.store[key];
  }),
  clear: vi.fn(() => {
    localStorageMock.store = {};
  }),
  get length() {
    return Object.keys(localStorageMock.store).length;
  },
  key: vi.fn((index: number) => Object.keys(localStorageMock.store)[index] ?? null),
};

vi.stubGlobal('localStorage', localStorageMock);

// Reset localStorage mock before each test
beforeEach(() => {
  localStorageMock.store = {};
  localStorageMock.getItem.mockClear();
  localStorageMock.setItem.mockClear();
  localStorageMock.removeItem.mockClear();
  localStorageMock.clear.mockClear();
});
