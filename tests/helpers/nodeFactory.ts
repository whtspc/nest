/**
 * Factory functions for creating test nodes with common configurations.
 * Reduces boilerplate in tests and ensures consistent test data.
 */
import { Node } from '../../src/core/Node.js';
import { Scale, type ICoreContext } from '../../src/core/types.js';
import { createContext } from '../../src/core/Context.js';

// Ensure traits are registered
import '../../src/traits/LocationTrait.js';
import '../../src/traits/PhysicalTrait.js';
import '../../src/traits/ContainerTrait.js';

export interface TestNodeOptions {
  id?: string;
  name?: string;
  description?: string;
  scale?: Scale;
  size?: number;
  weight?: number;
  capacity?: number;
  context?: ICoreContext;
}

/**
 * Create a simple node with LocationTrait for testing hierarchy.
 */
export function createLocationNode(options: TestNodeOptions = {}): Node {
  const context = options.context ?? createContext();
  return new Node(
    {
      id: options.id,
      name: options.name ?? 'Test Node',
      description: options.description ?? '',
      traits: {
        location: { scale: options.scale ?? Scale.ROOM },
      },
    },
    0,
    context
  );
}

/**
 * Create a node with both LocationTrait and ContainerTrait.
 */
export function createContainerNode(options: TestNodeOptions = {}): Node {
  const context = options.context ?? createContext();
  return new Node(
    {
      id: options.id,
      name: options.name ?? 'Container',
      description: options.description ?? '',
      traits: {
        location: { scale: options.scale ?? Scale.FURNITURE },
        container: { capacity: options.capacity ?? 10 },
      },
    },
    0,
    context
  );
}

/**
 * Create an item node with PhysicalTrait.
 */
export function createItemNode(options: TestNodeOptions = {}): Node {
  const context = options.context ?? createContext();
  return new Node(
    {
      id: options.id,
      name: options.name ?? 'Item',
      description: options.description ?? '',
      traits: {
        location: { scale: options.scale ?? Scale.ITEM },
        physical: {
          size: options.size ?? 1,
          weight: options.weight ?? options.size ?? 1,
        },
      },
    },
    0,
    context
  );
}

/**
 * Create a complete test world tree.
 * Returns: region > zone > building > room > [items]
 */
export function createTestWorld(context?: ICoreContext): {
  region: Node;
  zone: Node;
  building: Node;
  room: Node;
  items: Node[];
} {
  const ctx = context ?? createContext();

  const region = createLocationNode({ name: 'Test Region', scale: Scale.REGION, context: ctx });
  const zone = createLocationNode({ name: 'Test Zone', scale: Scale.ZONE, context: ctx });
  const building = createLocationNode({ name: 'Test Building', scale: Scale.BUILDING, context: ctx });
  const room = createContainerNode({ name: 'Test Room', scale: Scale.ROOM, capacity: 100, context: ctx });

  const items = [
    createItemNode({ name: 'Item 1', size: 5, context: ctx }),
    createItemNode({ name: 'Item 2', size: 3, context: ctx }),
  ];

  // Build hierarchy
  region.addChild(zone);
  zone.addChild(building);
  building.addChild(room);
  items.forEach((item) => room.addChild(item));

  return { region, zone, building, room, items };
}
