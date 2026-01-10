/**
 * Nested World v2 - Main Entry Point
 *
 * Initializes the game and UI systems.
 */

// Import core systems
import { Game } from './core/Game.js';
import { DataLoader } from './core/DataLoader.js';
import { HaulTaskGenerator } from './systems/HaulTaskGenerator.js';
import { BuildingTaskGenerator } from './systems/BuildingTaskGenerator.js';
import { LogLevel } from './core/types.js';
import { setLogLevel } from './core/Logger.js';

// Import UI module
import { UIManager } from './ui/index.js';

// Import traits (triggers registration)
import './traits/index.js';

// ============================================================================
// Initialization
// ============================================================================

const game = new Game();
let uiManager: UIManager;

async function init(): Promise<void> {
  // Set log level (DEBUG for troubleshooting, INFO for normal operation)
  game.logger.level = LogLevel.DEBUG;
  setLogLevel(LogLevel.DEBUG);  // Also set global logger used by getLogger()

  game.logger.info('Nested World v2 initializing...');

  // Load definitions from JSON
  const loader = new DataLoader('data/definitions');
  const result = await loader.loadAll();

  if (!result.success) {
    game.logger.error('Failed to load definitions:', result.errors);
    return;
  }
  game.logger.info(`Loaded ${result.loaded} definitions`);

  // Transfer definitions to game for createNode() to use
  game.loadDefinitions(loader.getAll());

  // Load starting world
  const worldDef = loader.get('world:desert_start');
  if (!worldDef || !worldDef.root) {
    game.logger.error('Starting world not found: world:desert_start');
    return;
  }

  game.loadWorld(worldDef.root);

  // Register game systems
  game.registerSystem(new HaulTaskGenerator({ tickInterval: 10 }));
  game.registerSystem(new BuildingTaskGenerator());

  // Initialize UI Manager
  uiManager = new UIManager(game);
  uiManager.init();

  // Start paused
  game.pause();

  game.logger.info('Nested World v2 ready!');
  game.logger.info('Controls: Arrows=navigate, Space=speed, X=action, Z=menu, P=pawns, F5=save, F9=load');
}

// Run on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
