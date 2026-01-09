/**
 * NeedsTrait - Handles hunger, rest, and mood for pawns
 *
 * Needs decay over time and affect pawn behavior:
 * - Hungry (<30): Mood penalty, pawns seek food
 * - Starving (<10): Severe mood penalty, health risk
 * - Tired (<30): Work speed penalty, pawns seek rest
 * - Exhausted (<10): Collapse risk
 */

import { BaseTrait, TraitRegistry } from '../core/Trait.js';
import type { NeedsTraitData, INode, IGame } from '../core/types.js';
import { getLogger } from '../core/Logger.js';
import type { ActorTrait } from './ActorTrait.js';

// Threshold constants
export const NEEDS_THRESHOLDS = {
  HUNGRY: 30,
  STARVING: 10,
  TIRED: 30,
  EXHAUSTED: 10,
  UNHAPPY: 30,
  MISERABLE: 10,
};

// Default decay rates (per tick)
const DEFAULT_HUNGER_DECAY = 0.02;
const DEFAULT_REST_DECAY = 0.01;

export class NeedsTrait extends BaseTrait {
  readonly type = 'needs';

  /** Hunger level 0-100. 100 = full, 0 = starving */
  hunger: number;

  /** Rest level 0-100. 100 = well-rested, 0 = exhausted */
  rest: number;

  /** Mood level 0-100. Calculated from hunger + rest + thoughts */
  mood: number;

  /** Hunger decay per tick */
  hungerDecay: number;

  /** Rest decay per tick */
  restDecay: number;

  // Track when we last logged warnings (to avoid spam)
  private lastHungerWarning: 'none' | 'hungry' | 'starving' = 'none';
  private lastRestWarning: 'none' | 'tired' | 'exhausted' = 'none';

  constructor(data: unknown) {
    super();
    const d = data as NeedsTraitData;
    const logger = getLogger();

    // Initialize with defaults or provided values
    this.hunger = d.hunger ?? 80;
    this.rest = d.rest ?? 80;
    this.mood = d.mood ?? 50;
    this.hungerDecay = d.hungerDecay ?? DEFAULT_HUNGER_DECAY;
    this.restDecay = d.restDecay ?? DEFAULT_REST_DECAY;

    // Validate ranges
    if (this.hunger < 0 || this.hunger > 100) {
      logger.warn(`NeedsTrait: hunger must be 0-100, got ${this.hunger}, clamping`);
      this.hunger = Math.max(0, Math.min(100, this.hunger));
    }
    if (this.rest < 0 || this.rest > 100) {
      logger.warn(`NeedsTrait: rest must be 0-100, got ${this.rest}, clamping`);
      this.rest = Math.max(0, Math.min(100, this.rest));
    }
  }

  /**
   * Process one tick - decay hunger and rest, update mood
   */
  tick(node: INode, game: IGame): void {
    // Decay needs
    this.hunger = Math.max(0, this.hunger - this.hungerDecay);
    this.rest = Math.max(0, this.rest - this.restDecay);

    // Update mood based on needs
    this.updateMood();

    // Check thresholds and log warnings
    this.checkHungerThresholds(node, game);
    this.checkRestThresholds(node, game);
  }

  /**
   * Update mood based on hunger and rest levels
   */
  private updateMood(): void {
    // Base mood from needs (average of hunger and rest)
    let baseMood = (this.hunger + this.rest) / 2;

    // Apply penalties for critical needs
    if (this.hunger < NEEDS_THRESHOLDS.STARVING) {
      baseMood -= 20;
    } else if (this.hunger < NEEDS_THRESHOLDS.HUNGRY) {
      baseMood -= 10;
    }

    if (this.rest < NEEDS_THRESHOLDS.EXHAUSTED) {
      baseMood -= 20;
    } else if (this.rest < NEEDS_THRESHOLDS.TIRED) {
      baseMood -= 10;
    }

    this.mood = Math.max(0, Math.min(100, baseMood));
  }

  /**
   * Check hunger thresholds and emit warnings
   */
  private checkHungerThresholds(node: INode, game: IGame): void {
    if (this.hunger < NEEDS_THRESHOLDS.STARVING) {
      if (this.lastHungerWarning !== 'starving') {
        game.log(`${node.name} is starving!`);
        game.eventBus.emit('pawn:starving', { node, hunger: this.hunger });
        this.lastHungerWarning = 'starving';
      }
    } else if (this.hunger < NEEDS_THRESHOLDS.HUNGRY) {
      if (this.lastHungerWarning !== 'hungry') {
        game.log(`${node.name} is getting hungry`);
        game.eventBus.emit('pawn:hungry', { node, hunger: this.hunger });
        this.lastHungerWarning = 'hungry';
      }
    } else {
      this.lastHungerWarning = 'none';
    }
  }

  /**
   * Check rest thresholds and emit warnings
   * Skip warnings if pawn is currently sleeping (rest is being restored)
   */
  private checkRestThresholds(node: INode, game: IGame): void {
    // Don't log tiredness warnings while sleeping
    const actor = node.getTrait<ActorTrait>('actor');
    const isSleeping = actor?.state === 'sleeping';

    if (this.rest < NEEDS_THRESHOLDS.EXHAUSTED) {
      if (this.lastRestWarning !== 'exhausted' && !isSleeping) {
        game.log(`${node.name} is exhausted!`);
        game.eventBus.emit('pawn:exhausted', { node, rest: this.rest });
        this.lastRestWarning = 'exhausted';
      }
    } else if (this.rest < NEEDS_THRESHOLDS.TIRED) {
      if (this.lastRestWarning !== 'tired' && !isSleeping) {
        game.log(`${node.name} is getting tired`);
        game.eventBus.emit('pawn:tired', { node, rest: this.rest });
        this.lastRestWarning = 'tired';
      }
    } else {
      this.lastRestWarning = 'none';
    }
  }

  /**
   * Eat food and restore hunger
   */
  eat(nutrition: number): void {
    this.hunger = Math.min(100, this.hunger + nutrition);
    this.updateMood();
  }

  /**
   * Rest and restore energy
   */
  sleep(amount: number): void {
    this.rest = Math.min(100, this.rest + amount);
    this.updateMood();
  }

  /**
   * Check if pawn is in critical need state (for UI warning markers)
   */
  isInTrouble(): boolean {
    return this.hunger < NEEDS_THRESHOLDS.HUNGRY || this.rest < NEEDS_THRESHOLDS.TIRED;
  }

  /**
   * Check if pawn needs food urgently
   */
  needsFood(): boolean {
    return this.hunger < NEEDS_THRESHOLDS.HUNGRY;
  }

  /**
   * Check if pawn needs rest urgently
   */
  needsRest(): boolean {
    return this.rest < NEEDS_THRESHOLDS.TIRED;
  }

  toJSON(): Record<string, unknown> {
    return {
      type: this.type,
      hunger: this.hunger,
      rest: this.rest,
      mood: this.mood,
      hungerDecay: this.hungerDecay,
      restDecay: this.restDecay,
    };
  }
}

// Register the trait
TraitRegistry.register('needs', NeedsTrait);
