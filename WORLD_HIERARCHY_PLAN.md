# World Hierarchy Design Plan

## Executive Summary

This document defines the world hierarchy system for the Nested World colony simulation, using a **"middle focus"** approach that prioritizes gameplay-relevant scales while avoiding over-engineering.

## Core Philosophy: Middle Focus

The system focuses on **scales 4-6** (Room → Building → Zone) where most gameplay occurs:
- Pawns navigate and work at these scales
- Players make meaningful decisions
- Spatial relationships matter

We **avoid over-modeling** extreme scales:
- Too granular: "drawer → wallet → note → phone number" adds complexity without gameplay
- Too broad: "continent → nation → province" is rarely interacted with

## Scale Hierarchy (Revised)

### Scale 7: REGION - Biomes & Overworld
**Purpose**: Define climate, resources, travel connections

**Examples**:
- Greenwood Forest (hardwood, wildlife, mushrooms)
- Scorched Desert (cacti, sand, extreme heat)
- Golden Plains (fertile, grassland)

**Key Traits**:
- `BiomeTrait`: climate, resourceDensity, terrain modifiers
- `ConnectedRegionsTrait`: travel network, caravan routes

**Gameplay Impact**: LOW (world map, trade routes, expansion)

---

### Scale 6: ZONE - Settlements & Work Areas ⭐ CORE GAMEPLAY
**Purpose**: Where pawns live and work

**Settlement Types**:
- Village (10-50 pawns, mixed buildings)
- Outpost (5-10 pawns, survival focus)
- City (50+ pawns, specialized districts)

**Work Zone Types**:
- Farm Field (crop growing)
- Lumber Camp (tree harvesting)
- Quarry (stone extraction)
- Pasture (animal grazing)
- Training Yard (combat practice)

**Key Traits**:
- `SettlementTrait`: type, population, founded date
- `WorkZoneTrait`: zoneType, efficiency modifiers
- `ContainerTrait`: capacity for buildings/pawns
- `TraversableTrait`: movement within zone

**Gameplay Impact**: CRITICAL (settlement management, work assignment, defense)

---

### Scale 5: BUILDING - Structures & Large Features ⭐ CORE GAMEPLAY
**Purpose**: Physical architecture and major landmarks

**Building Types**:
- Residential: Cabin (1-2 rooms), House (3-6 rooms), Manor (10+ rooms)
- Industrial: Workshop, Smithy, Warehouse
- Agricultural: Barn, Silo, Chicken Coop
- Social: Tavern, Temple, Meeting Hall
- Defensive: Watchtower, Wall Section, Gate

**Outdoor Structures**:
- Animal Pen (fenced livestock area)
- Well (water source)
- Campfire Ring (cooking, warmth, social)
- Garden Plot (enclosed growing area)

**Natural Features** (also Scale 5):
- Oak Tree (harvestable wood)
- Boulder (harvestable stone)
- Berry Bush (harvestable food)

**Key Traits**:
- `StructureTrait`: construction material, floors, quality
- `EnclosureTrait`: fenced, roofed, defensive
- `HarvestableTrait`: for natural features (trees, rocks)

**Gameplay Impact**: CRITICAL (construction, multi-floor navigation, resource extraction)

---

### Scale 4: ROOM - Functional Spaces ⭐ CORE GAMEPLAY
**Purpose**: Where specific activities happen

**Interior Rooms**:
- Bedroom (sleep, privacy, mood)
- Kitchen (cooking, food storage)
- Workshop (crafting specific items)
- Storage (organized item management)
- Hallway (circulation between rooms)
- Closet (small storage)

**Outdoor Spaces**:
- Crop Row (organized planting strips)
- Animal Stall (individual housing)
- Smithy Yard (outdoor metalworking)

**Multi-Floor Support**:
- Rooms have `floorLevel` property (0=ground, 1=second, -1=basement)
- Stairs connect floors (see Scale 3)

**Key Traits**:
- `RoomTrait`: roomType, floorLevel, capacity
- `ContainerTrait`: storage capacity
- `TraversableTrait`: pathfinding, terrain
- `EnvironmentTrait`: cleanliness, lighting, temperature

**Gameplay Impact**: CRITICAL (task assignment, pathfinding, mood effects)

---

### Scale 3: FURNITURE - Interactive Objects
**Purpose**: Objects pawns interact with directly

**Categories**:

**Storage**:
- Cabinet, Chest, Shelf (organized storage)
- Barrel (liquid/food storage)
- Crate (temporary bulk storage)

**Workstations**:
- Crafting Table (general crafting)
- Anvil (smithing)
- Loom (weaving)
- Research Desk (learning)

**Comfort**:
- Bed (sleep quality → rest recovery)
- Chair/Bench (sitting → reduced fatigue)
- Throne (prestige, leadership)

**Utility**:
- Door (room transition)
- Torch (light source)
- Heater (temperature control)
- Staircase (multi-floor connection)

**Key Traits**:
- `FurnitureTrait`: furnitureType, quality, durability
- `ContainerTrait`: for storage furniture
- `WorkstationTrait`: for crafting
- `TraversableTrait`: for doors/stairs (special `connectsFloors` property)

**Gameplay Impact**: MEDIUM (crafting, comfort, storage organization)

---

### Scale 2: CONTAINER - Portable Storage (OPTIONAL)
**Purpose**: Wearable/portable item storage

**Status**: ⚠️ **Consider Deprecating** - Mostly redundant with FURNITURE or ITEM+ContainerTrait

**If Kept, Use Only For**:
- Backpack (hauling capacity increase)
- Pouch (quick-access storage)
- Quiver (arrow/ammo storage)
- Toolbelt (tool organization)

**Alternative**: Make these SCALE 1 (ITEM) with `ContainerTrait`
- Simplifies hierarchy
- Reduces nesting depth
- Same functionality

**Recommendation**: **Merge into Scale 1 or 3**

**Gameplay Impact**: LOW (mostly equipment, not world structure)

---

### Scale 1: ITEM - Atomic Objects
**Purpose**: Leaf nodes - things pawns haul, use, consume

**Categories**:

**Resources**:
- Wood, Stone, Ore (building materials)
- Fiber, Leather (textiles)
- Clay, Sand (specialized materials)

**Food**:
- Raw Vegetables (carrot, potato)
- Raw Meat (venison, pork)
- Cooked Meals (prepared food)
- Fruit (apple, berries)

**Tools**:
- Axe (tree harvesting)
- Pickaxe (stone/ore extraction)
- Hammer (construction)
- Sickle (crop harvesting)

**Equipment**:
- Weapons (combat)
- Armor (protection)
- Clothing (weather, mood)

**Crafted Goods**:
- Furniture (before placement)
- Textiles (cloth, fabric)
- Medicine (healing)

**Key Traits**:
- `PhysicalTrait`: size, weight
- `HaulableTrait`: category, forbidden flag
- `EdibleTrait`: nutrition, freshness (for food)
- `EquippableTrait`: slot, bonuses (for equipment)

**Gameplay Impact**: HIGH (crafting inputs/outputs, trade, hauling tasks)

---

## Containment Rules Matrix

| Parent Scale | Can Contain | Typical Examples |
|--------------|-------------|------------------|
| **REGION (7)** | ZONE (6), BUILDING (5)*, PAWN | Forest → Village + Lumber Camp + Wild Animals |
| **ZONE (6)** | BUILDING (5), ROOM (4)*, ITEM (1), PAWN | Settlement → Houses + Barn + Stockpiles + Villagers |
| **BUILDING (5)** | ROOM (4), FURNITURE (3), BUILDING (5)** | House → Bedroom + Kitchen + Storage |
| **ROOM (4)** | FURNITURE (3), ITEM (1), PAWN | Kitchen → Stove + Counter + Food + Cook |
| **FURNITURE (3)** | ITEM (1), CONTAINER (2)* | Chest → Tools, Cabinet → Food |
| **CONTAINER (2)** | ITEM (1) only | Backpack → Coins, Pouch → Keys |
| **ITEM (1)** | ∅ (leaf nodes) | Apple, Wood, Sword - no children |

**Notes**:
- `*` = Uncommon but valid (e.g., Zone can contain open-air Rooms like crop rows)
- `**` = Only for small structures inside larger ones (e.g., Feed Shed inside Animal Pen)

---

## Design Decisions & Rationale

### Why "Middle Focus" Works

**The Problem with Deep Hierarchies**:
```
❌ BAD: Region → Zone → Building → Room → Furniture → Container → Wallet → Note → Text
   - 9 levels of nesting
   - No gameplay value below "Wallet"
   - Performance overhead
   - Confusing for modders
```

**The Middle Focus Solution**:
```
✅ GOOD: Region → Zone → Building → Room → Furniture → Item
   - 6 levels maximum
   - Focus on scales 4-6 (Room/Building/Zone)
   - Stop at "Wallet" as an Item
   - Text is item description, not a child node
```

### Scale Assignment Guidelines

**Ask These Questions**:
1. **Do pawns walk TO it or THROUGH it?**
   - TO it → Probably FURNITURE or ITEM
   - THROUGH it → Probably ROOM or ZONE

2. **Can it contain what?**
   - Other buildings → ZONE
   - Rooms → BUILDING
   - Furniture → ROOM
   - Items → FURNITURE or CONTAINER

3. **How many typically exist?**
   - 1-5 in world → REGION or ZONE
   - 5-20 → BUILDING
   - 20-100 → ROOM or FURNITURE
   - 100+ → ITEM

4. **Is it load-bearing for gameplay?**
   - Yes → Use it (e.g., Rooms for task assignment)
   - No → Skip it (e.g., "drawer inside cabinet" just use cabinet)

### Examples: Correct Scale Assignment

| Thing | Scale | Reasoning |
|-------|-------|-----------|
| Oak Tree | 5 (BUILDING) | Large landmark, pawns walk TO it, harvestable |
| Crop Row | 4 (ROOM) or just plant items in Zone | Optional organization, not critical |
| Wheat Plant | 1 (ITEM) | Individual plants are leaf nodes |
| Animal Pen | 5 (BUILDING) | Structure that contains animals (pawns) |
| Cow | PAWN (special) | Living creature, not a static node |
| Feed Trough | 3 (FURNITURE) or 4 (ROOM) | If small → furniture, if large → room-sized |
| Farm Field | 6 (ZONE) or 5 (BUILDING) | If large work area → zone, if single plot → building |
| Staircase | 3 (FURNITURE) | Interactive object with special traversal |
| Wallet | 1 (ITEM) | Leaf node, contents are abstracted |
| Letter | 1 (ITEM) | Text is item description, not child node |

---

## Practical Examples

### Example 1: Small Settlement

```
Region (S7: Greenwood Forest)
└─ Zone (S6: Settler's Outpost)
   ├─ Building (S5: Main Cabin)
   │  └─ Room (S4: Common Room)
   │     ├─ Furniture (S3: Bed)
   │     ├─ Furniture (S3: Cooking Pot)
   │     └─ Furniture (S3: Storage Chest)
   │        └─ Item (S1: Dried Meat)
   │        └─ Item (S1: Tool Bundle)
   │
   ├─ Building (S5: Campfire Ring)
   │
   └─ Building (S5: Berry Bushes) × 5
      └─ Item (S1: Berries) - harvestable
```

**Scale Breakdown**:
- **S7 (Region)**: Forest biome defines resource types
- **S6 (Zone)**: Settlement boundary, where pawns live
- **S5 (Building)**: Cabin (structure) + Campfire (outdoor feature) + Bushes (harvestable)
- **S4 (Room)**: Single common room (all-purpose)
- **S3 (Furniture)**: Bed, cooking pot, chest
- **S1 (Item)**: Food, tools

---

### Example 2: Established Village

```
Region (S7: Golden Plains)
└─ Zone (S6: Harvest Town)
   ├─ Building (S5: Farmhouse #1)
   │  ├─ Room (S4: Bedroom) - floorLevel: 0
   │  │  ├─ Furniture (S3: Double Bed)
   │  │  └─ Furniture (S3: Wardrobe)
   │  ├─ Room (S4: Kitchen) - floorLevel: 0
   │  │  ├─ Furniture (S3: Stove)
   │  │  ├─ Furniture (S3: Counter)
   │  │  └─ Furniture (S3: Food Cabinet)
   │  │     └─ Item (S1: Bread) × 5
   │  │     └─ Item (S1: Cheese)
   │  └─ Room (S4: Storage) - floorLevel: 0
   │
   ├─ Building (S5: Barn)
   │  ├─ Room (S4: Animal Stalls)
   │  │  ├─ Pawn (Cow) × 3
   │  │  └─ Furniture (S3: Feed Trough)
   │  └─ Room (S4: Feed Storage)
   │     └─ Item (S1: Hay Bale) × 10
   │
   ├─ Building (S5: Workshop)
   │  └─ Room (S4: Crafting Area)
   │     ├─ Furniture (S3: Workbench)
   │     ├─ Furniture (S3: Tool Rack)
   │     └─ Furniture (S3: Material Bin)
   │
   └─ Zone (S6: Wheat Field) - connected work zone
      ├─ Building (S5: Scarecrow)
      └─ Item (S1: Wheat Plant) × 50 - growing crops
```

**Key Features**:
- **Multiple Zones**: Settlement + adjacent farm field
- **Specialized Buildings**: Farmhouse, Barn, Workshop
- **Room Types**: Bedroom, Kitchen, Storage, Stalls
- **Work Zones**: Wheat Field is separate zone for farming

---

### Example 3: Multi-Story Manor

```
Zone (S6: Noble Quarter)
└─ Building (S5: Stone Manor)
   ├─ Room (S4: Grand Foyer) - floorLevel: 0
   │  ├─ Furniture (S3: Chandelier)
   │  └─ Furniture (S3: Staircase) ← connects floors 0 & 1
   │
   ├─ Room (S4: Dining Hall) - floorLevel: 0
   │  ├─ Furniture (S3: Long Table)
   │  └─ Furniture (S3: Chairs) × 8
   │
   ├─ Room (S4: Kitchen) - floorLevel: 0
   │  ├─ Furniture (S3: Stone Oven)
   │  └─ Furniture (S3: Prep Counter)
   │
   ├─ Room (S4: Master Bedroom) - floorLevel: 1
   │  ├─ Furniture (S3: Luxury Bed)
   │  ├─ Furniture (S3: Dresser)
   │  └─ Furniture (S3: Private Chest)
   │
   ├─ Room (S4: Guest Bedroom) - floorLevel: 1
   │  └─ Furniture (S3: Simple Bed)
   │
   ├─ Room (S4: Study) - floorLevel: 1
   │  ├─ Furniture (S3: Writing Desk)
   │  └─ Furniture (S3: Bookshelf)
   │     └─ Item (S1: Book) × 20
   │
   └─ Room (S4: Cellar) - floorLevel: -1
      ├─ Furniture (S3: Wine Rack)
      └─ Furniture (S3: Storage Crate) × 5
```

**Multi-Floor Implementation**:
- `floorLevel: 0` = Ground floor
- `floorLevel: 1` = Second floor
- `floorLevel: -1` = Basement/Cellar
- Staircase furniture has `connectsFloors: [0, 1]`
- Pawns pathfind between floors via stairs

---

### Example 4: Outdoor Work Zone

```
Region (S7: Pine Forest)
└─ Zone (S6: Logging Camp)
   ├─ Building (S5: Logger's Cabin)
   │  └─ Room (S4: Bunkroom)
   │     └─ Furniture (S3: Bunk Beds) × 4
   │
   ├─ Building (S5: Tool Shed)
   │  └─ Furniture (S3: Tool Rack)
   │     └─ Item (S1: Axe) × 3
   │
   ├─ Building (S5: Log Pile) - processed wood storage
   │  └─ Item (S1: Wood Log) × 100
   │
   └─ Building (S5: Pine Tree) × 50 - harvestable
      └─ yields: Item (S1: Wood Log) × [5-10]
```

**Work Zone Features**:
- Zone dedicated to resource extraction
- Trees are BUILDING-scale harvestable features
- Minimal shelter (cabin for rest)
- Tool storage for work equipment
- Stockpile (Log Pile) for output

---

## Proposed Changes to Codebase

### 1. Add Named Scale Constants

**File**: `src/core/config/scales.ts` (NEW)

```typescript
export const WorldScales = {
  ITEM: { value: 1, name: 'Item', description: '...' },
  CONTAINER: { value: 2, name: 'Container', description: '...' },
  FURNITURE: { value: 3, name: 'Furniture', description: '...' },
  ROOM: { value: 4, name: 'Room/Space', description: '...' },
  BUILDING: { value: 5, name: 'Building/Structure', description: '...' },
  ZONE: { value: 6, name: 'Zone/Settlement', description: '...' },
  REGION: { value: 7, name: 'Region/Biome', description: '...' }
} as const;
```

### 2. Support Nested Children in World Definitions

**File**: `src/services/DataLoader.ts` (MODIFY)

Add recursive loader for nested `children` arrays:

```typescript
loadWorldRecursive(nodeData: any, context: ICoreContext): INode {
  const node = this.createNode(nodeData, context);

  if (nodeData.children) {
    for (const childData of nodeData.children) {
      const child = this.loadWorldRecursive(childData, context);
      node.addChild(child);
    }
  }

  return node;
}
```

### 3. Add Template System

**Files**:
- `data/templates/buildings.json` (NEW)
- `data/templates/rooms.json` (NEW)
- `src/services/TemplateLoader.ts` (NEW)

Allow spawning pre-configured structures:

```typescript
game.createFromTemplate('building:farmhouse', {
  position: 50,
  overrides: { construction: 'stone' }
});
```

### 4. Add nodeType Property

**File**: `src/core/Node.ts` (MODIFY)

```typescript
class Node implements INode {
  public nodeType?: string;  // NEW: Optional type hint

  constructor(context: ICoreContext, nodeType?: string) {
    this.nodeType = nodeType;
    // ...
  }
}
```

### 5. Improved Error Messages

**File**: `src/core/validators/ScaleValidator.ts` (MODIFY)

```typescript
validate(parent: INode, child: INode): boolean {
  if (child.scale > parent.scale) {
    const childScale = WorldScales[child.scale];
    const parentScale = WorldScales[parent.scale];

    logger.warn(
      `Scale violation: Cannot add ${childScale.name} (${child.name}) ` +
      `to ${parentScale.name} (${parent.name}). ` +
      `${childScale.name} typically belongs in: ${childScale.typicalParents.join(', ')}`
    );

    return false;
  }
  return true;
}
```

### 6. Optional: Deprecate Scale 2 (CONTAINER)

**Decision Point**: Should we remove CONTAINER (Scale 2)?

**Option A**: Keep it for portable containers (backpack, pouch)
**Option B**: Remove it, use ITEM with ContainerTrait instead

**Recommendation**: **Option B** - Simplifies hierarchy, reduces confusion

---

## Migration Guide (If Deprecating Scale 2)

### Before (with CONTAINER scale):
```typescript
{
  id: 'item:backpack',
  traits: {
    location: { scale: 2 },  // CONTAINER
    container: { capacity: 20 }
  }
}
```

### After (ITEM with container trait):
```typescript
{
  id: 'item:backpack',
  traits: {
    location: { scale: 1 },  // ITEM
    physical: { size: 2 },
    container: { capacity: 20 },
    equippable: { slot: 'back', carryBonus: 20 }
  }
}
```

**Benefits**:
- Simpler mental model
- One less scale to worry about
- Same functionality (items can still contain items)

---

## Next Steps

### Immediate Actions:
1. ✅ Document current hierarchy (this document)
2. Review proposed changes with team
3. Decide on Scale 2 (CONTAINER) - keep or deprecate?
4. Implement named scale constants
5. Add nested children support to DataLoader

### Phase 2:
6. Create template system for buildings/rooms
7. Add example world definitions (starter, established, large)
8. Update existing world definitions to use new format
9. Write migration guide for existing worlds

### Phase 3:
10. Add `nodeType` hints for better clarity
11. Implement improved error messages
12. Add optional 2D layout system for visualization

---

## Conclusion

This "middle focus" approach:
- Prioritizes scales 4-6 (Room/Building/Zone) where gameplay happens
- Avoids over-engineering (no "note inside wallet" modeling)
- Maintains flexibility through composition (traits)
- Provides clear guidelines for modders

The system is **gameplay-driven**, not **reality-driven**. We model what matters for colony simulation, not perfect physical accuracy.
