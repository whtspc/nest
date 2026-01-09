# Nested World v2 - Architecture & Design Notes

## Overview

Rimworld-style colony simulation where the world is navigated like a nested folder hierarchy instead of a 2D grid. Complete rewrite of `pamdolf-js` prototype with lessons learned.

## Core Principles (Non-Negotiable)

1. **Everything is a Tree** - World, pawns, inventory, thoughts, stats, weather, tasks, stockpiles, even menus. UI panels are just views into tree nodes.

2. **Time is Fundamental** - Game runs on ticks. Every node has `createdAt`/`updatedAt`. Food rots, wounds heal, actions take time.

3. **Traits over Inheritance** - Composition via traits (EdibleTrait, HaulableTrait, ActorTrait) instead of class hierarchies.

4. **Data-Driven Design** - All content in JSON. Adding items should NEVER require code changes.

5. **Moddability from Day One** - EventBus hooks, definition merging, trait registration.

6. **Scale Hierarchy** - Strict 7-level containment rules enforced in `Node.addChild()`.

---

## Scale Hierarchy

| Scale | Type | Traversal Cost | Can Contain |
|-------|------|----------------|-------------|
| 7 | Region | 20 ticks | Zones |
| 6 | Zone | 10 ticks | Buildings |
| 5 | Building | 5 ticks | Rooms |
| 4 | Room | 3 ticks | Furniture |
| 3 | Furniture | 2 ticks | Containers |
| 2 | Container | 1 tick | Items |
| 1 | Item | 0 ticks | Tiny Items |

**Rule:** Child scale must be <= parent scale. This is enforced as a hard constraint in `Node.addChild()` - violations throw errors.

---

## Capacity System

- **Hard limit** - `Node.addChild()` returns `false` if capacity exceeded
- Each node has `capacity` (from ContainerTrait) - how much it can hold
- Each node has `size` (from PhysicalTrait) - how much space it takes
- Validation: `sum(children.size) <= parent.capacity`

---

## Movement System

- **Between nodes:** Sum of `traversalCost` for each node in path
- **Within node:** Based on node's `internalSize`
- Strategic depth: Build things close to reduce travel time

---

## Action System (Planned)

- **X key** = Execute primary action (context-sensitive, defined in LocationTrait)
- **Z key** = Open action menu (all available actions)
- **B key** = Build menu
- Actions defined in JSON with requirements and effects

---

## File Structure

```
src/
├── core/
│   ├── types.ts      # All shared interfaces
│   ├── Node.ts       # Universal tree node with validation
│   ├── Trait.ts      # BaseTrait + TraitRegistry
│   ├── Game.ts       # Game loop, tick system
│   └── EventBus.ts   # Event system for moddability
├── traits/
│   ├── index.ts      # Exports + triggers registration
│   ├── LocationTrait.ts   # Scale, traversalCost, internalSize
│   ├── PhysicalTrait.ts   # Size, weight
│   └── ContainerTrait.ts  # Capacity, filter
├── systems/
│   └── TaskQueue.ts  # Centralized work assignment
└── main.ts           # Entry point
```

---

## Implementation Status

### Phase 1: Core Foundation ✅
- [x] TypeScript project setup (esbuild, tsconfig)
- [x] `types.ts` - All interfaces
- [x] `Node.ts` - With scale/capacity validation
- [x] `Trait.ts` - BaseTrait + TraitRegistry
- [x] `EventBus.ts` - Event system
- [x] `Game.ts` - Tick loop with speed control

### Phase 2: Essential Traits ✅
- [x] LocationTrait (scale, traversalCost, internalSize, primaryAction)
- [x] PhysicalTrait (size, weight)
- [x] ContainerTrait (capacity, filter)

### Phase 3: Basic UI ✅
- [x] Terminal CSS ported from prototype
- [x] index.html with panel layout
- [x] World panel navigation
- [x] Keyboard controls (arrows, enter, backspace, space)

### Phase 4: Remaining Work
- [x] HaulableTrait (category, forbidden)
- [ ] EdibleTrait (nutrition, freshness, decayRate) - type definitions only
- [x] HarvestableTrait (yields, duration, respawn)
- [ ] NeedsTrait (hunger, rest, mood + decay) - type definitions only
- [x] ActorTrait (currentAction, skills, movement, tasks)
- [ ] ActionSystem (data-driven actions) - types exist, execution not wired
- [ ] AISystem (pawn decision-making)
- [x] MovementSystem (integrated in ActorTrait + Pathfinding.ts)
- [x] DataLoader (JSON definitions)
- [x] NodeFactory (integrated in Game.createNode)
- [x] Pawns panel rendering
- [x] Log panel rendering (L key, status bar shows last 3)
- [x] Action menu (Z key) - UI works, some actions execute
- [ ] Build menu (B key) - placeholder only

---

## Key Design Decisions

### TraitRegistry
Traits self-register at module load time:
```typescript
// At end of LocationTrait.ts
TraitRegistry.register('location', LocationTrait);
```

This enables moddability - mods can register custom traits.

### Generic getTrait
```typescript
node.getTrait<LocationTrait>('location')
```
Returns typed trait or undefined. Generic must extend ITrait.

### Capacity is a Hard Limit
`addChild()` returns `false` if over capacity (doesn't throw). Scale violations DO throw errors because they indicate a bug.

### UI Panels as Tree Views
- Pawns panel = view of `world/_Pawns` directory
- Log panel = view of `world/_EventLog` directory
- World panel = view of `currentLocation.children`

This means pawns, logs, etc. are all nodes in the tree.

---

## Prototype Learnings (What Failed)

From `pamdolf-js`:
- Behaviors as string arrays - no contracts
- Properties bucket with no schema
- 645-line Pawn class - mixed concerns
- Actions scattered across files
- No timestamps on objects
- Not truly data-driven

All addressed by the trait system and data-driven approach.

---

## Testing the Build

```bash
cd nested-world-v2
npm run build      # Build with esbuild
npm run typecheck  # TypeScript validation
npm run dev        # Build + serve at localhost:8080
```

---

## Common Patterns

### Creating a Node with Traits
```typescript
const node = new Node({
  name: 'Storage Room',
  traits: {
    location: { scale: Scale.ROOM, traversalCost: 3 },
    container: { capacity: 50 },
  },
}, game.tick);
```

### Checking if Child Can Be Added
```typescript
const result = parent.canAddChild(child);
if (!result.allowed) {
  console.log(result.reason); // "Scale violation" or "Capacity exceeded"
}
```

### Subscribing to Events
```typescript
game.eventBus.on<{ tick: number }>('tick:after', (data) => {
  console.log('Tick:', data.tick);
});
```

---

## Future Considerations

1. **Serialization** - `toJSON()` methods exist on Node and traits. Need `loadWorld()` to deserialize.

2. **Definition Merging** - For mods to override/extend base definitions.

3. **Event Hooks** - Common events: `tick:before`, `tick:after`, `node:created`, `action:started`, `pawn:need_critical`

4. **Work Orders** - WorkstationTrait with bills queue (planned for later phase)

5. **Emotions** - EmotionsTrait with thoughts array and relationships map
